# PPMS — Agent Guide

Project: Poultry Production Management System (vertically integrated broiler integrator: parent flocks → hatchery → farms → slaughterhouse + sales).

## Repository layout
- `docs/plan/` — implementation plan (read `00-overview.md` first).
- `backend/` — Spring Boot 3.3 / Java 21 multi-module Maven project.
- `frontend/` — Vite + React + TypeScript + MUI (`pnpm dev`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`).
- `infra/` — Docker Compose, k8s Helm, observability, scripts.

## Build & test commands
Run all commands from the repo root unless noted.

```bash
# Build everything (skip tests for speed during dev)
cd backend && ./mvnw -T1C clean package -DskipTests

# Run unit + integration tests (requires Docker for Testcontainers)
cd backend && ./mvnw -T1C verify -Pintegration

# Start local infrastructure (Postgres, Kafka, Mailpit, MinIO)
make infra-up

# Start infrastructure + all backend services + gateway
make up

# Stop everything
make down

# Generate JWT signing keys (one-time)
make keys

# Seed demo data (after services are up)
make seed

# Verify every service boots (Flyway + Hibernate ddl-auto=validate) against scratch DBs
# on the Docker Postgres (needs `make infra-up`, `make keys`, and packaged jars)
bash infra/scripts/validate-service-startup.sh            # all services
bash infra/scripts/validate-service-startup.sh admin farm # subset
```

Build caveats:
- Use a sequential `./mvnw clean install -DskipTests` whenever `shared-kernel` changed. A parallel
  `-T1C` build has been observed to compile services against a stale `~/.m2` shared-kernel and emit
  broken bytecode (`NoClassDefFoundError: OutboxPublisher` at runtime).
- All services run `spring.jpa.hibernate.ddl-auto=validate`; any entity/migration drift fails startup.
  Never edit an already-applied Flyway migration — add a new `V<prefix>NNN__*.sql` instead.
- If Maven runs on JDK 25 (newer than the project's Java 21), Mockito/Byte Buddy cannot mock *concrete* classes
  (interfaces are fine): unit tests pass `null` for unused collaborators or use a real `ScopeGuard`. Alternatives:
  run Maven with JDK 21, or add `-Dnet.bytebuddy.experimental=true` to the surefire `argLine`.
- An IDE can leave "Unresolved compilation problems" classes in `target/`; always run Maven tests with `clean`.
- `*ApplicationTests.contextLoads` need Docker/Postgres; without them they fail for environmental reasons only.
  Fast unit-test run for the authorization code:
  `cd backend && ./mvnw -pl shared-kernel,identity-service,admin-service,farm-service -am clean test -Dtest='ScopeGuardTest,JwtTokenValidatorTest,PasswordPolicyServiceTest,EffectiveAccessServiceTest,UserServiceListUsersTest,FarmServiceListTest' -Dsurefire.failIfNoSpecifiedTests=false`
- Frontend gates: `cd frontend && npx tsc -b && npx eslint . --max-warnings 0 && npx vitest run && npx vite build`.

## Key conventions
- Package layout per service: `domain/`, `application/`, `infrastructure/`, `api/`, `config/`.
- Cross-context references are UUID columns only; no JPA `@ManyToOne` across contexts.
- Business rules live in the domain/application layer; controllers are thin.
- Every endpoint has its own method-level `@PreAuthorize` (see "Authorization model"); controllers stay thin and delegate.
- Every write is `@Audited` and every domain state change goes through the outbox → Kafka.
- Migrations: Flyway, prefix per service (`VID`, `VAD`, `VPF`, `VHA`, `VFA`, `VSL`, `VNO`, `VRP`).

## Local development database
Postgres 16 (Docker Compose container `ppms-postgres`) on `localhost:${POSTGRES_PORT}` from `infra/compose/.env`
(default 5432) with one database per service:
`ppms_identity`, `ppms_admin`, `ppms_parent_flock`, `ppms_hatchery`, `ppms_farm`, `ppms_slaughterhouse`, `ppms_notification`, `ppms_reporting`.
On the maintainer's Windows machine a native PostgreSQL 17 service already owns 5432, so `.env` sets `POSTGRES_PORT=5433`;
`localhost:5432` is then the wrong server. Inside the compose network services always use `postgres:5432`.

## Security
- JWT RS256 keys in `infra/compose/secrets/` (gitignored); generate with `make keys`.
- Never commit `.env`, `application-local.yml`, or `*.pem`.
- Gateway is the single origin for the SPA at `http://localhost:8080`.

## Authorization model
- Permission keys are `module:resource:action` (e.g. `farm:daily-sheet:write`), seeded with the role → permission
  mapping in `admin-service/src/main/resources/db/migration/R__seed_roles_permissions.sql` (26 roles, 58 keys; repeatable,
  every insert `ON CONFLICT`, ids stable). `SYSTEM_ADMIN` (GLOBAL) has everything, `MANAGER` (GLOBAL) every `*:read`;
  all other roles get exactly their mapped keys. Custom roles/keys can be added in the UI (Roles & permissions).
- At login/refresh identity calls admin `GET /internal/users/{id}/effective-access` (HMAC, `PPMS_INTERNAL_SECRET`) and
  mints the JWT with `roles` (role + scope) and `grants`: one `{scopeType, scopeId, perms}` per assignment scope
  (union of that scope's roles). `SYSTEM_ADMIN` gets `[{GLOBAL, null, ["*"]}]`. Assignment changes take effect at
  the next login/refresh (access tokens live 15 min).
- Backend checks — `ScopeGuard` (bean `@scope`, shared-kernel), mirrored by the UI:
  - `@scope.can('farm:site:read')` — held in any scope; list endpoints then filter rows with
    `scope.sites(perm, ScopeType.FARM)` → `SiteFilter`.
  - `@scope.canAt('farm:house:write', 'FARM', #farmId)` — this exact site, or a GLOBAL grant.
  - `@scope.canGlobally('admin:user:write')` — GLOBAL grants only: every `admin:*` key and site creation
    (`POST .../sites` needs `<module>:site:write` globally).
  - Child resources resolve their site inside the SpEL: `@farmScope.ofLot(#lotId)`, `@pfScope.ofFlock(#flockId)`,
    `#request.hatcheryId()`; an unknown id answers 404 before the permission is checked.
  - Class-level `@PreAuthorize("@scope.hasModule('farm')")` is only a safety net: a method-level annotation replaces
    it (Spring Security does not combine them), so every endpoint needs its own method-level check.
  - `@Valid` request bodies are validated before `@PreAuthorize` runs: an unauthorized caller sending an invalid
    body gets 400, not 403 (smoke tests must send valid bodies).
  - Do not use the legacy role helpers (`canRead`, `canWrite`, `canManageScope`, `has`, `anyRoleIn`, `require`);
    they are kept only because other branches may still call them.
- Adding a permission: (1) key + role mapping rows in `R__seed_roles_permissions.sql`; (2) method-level
  `@PreAuthorize` on the endpoint; (3) UI check through `useAccess()` (`can` / `canAt` / `canGlobally`);
  (4) RO + EN labels `perm.resource.<module>.<resource>` and `perm.resourceHelp.<module>.<resource>` in
  `frontend/src/shared/i18n/locales/{ro,en}/admin.json`.
- Frontend: `shared/auth/access.ts` mirrors `ScopeGuard`; `AreaPerms` gates menus, dashboard tiles and routes
  (`RequirePerm`); `RequireSite` gates `/:siteId` routes; `modules/sites/useSiteTabs` shows (and fetches) only the
  workspace tabs readable on that site. "View as" (SYSTEM_ADMIN only) is UI-only: it is kept in sessionStorage
  `ppms.viewAs`, the API still sees the administrator, and route guards wait (`useAccess().loading`) until the
  previewed role's permissions are loaded.
- User filters: `GET /api/identity/users?roleCode=&scopeType=&scopeId=&county=&withoutRoles=` — identity resolves
  user ids through admin `GET /internal/assignments/user-ids` (HMAC); county comes from the Kafka-fed site directory.
- QA: `infra/scripts/authz-smoke.ps1` (self-checking, exits 1 on any failure) and `infra/scripts/access-smoke.ps1`.

## Implementation status snapshot
- Backend reactor compiles and packages (`./mvnw -T1C clean package -DskipTests`).
- Identity, admin, parent-flock, hatchery, farm, slaughterhouse, notification, reporting, gateway all package.
- Identity has JWT, sessions, MFA/PIN, lockout, password policy + tests.
- Admin has roles/permissions, settings, catalogues, site-directory consumer, workforce core.
- Domain services publish `ppms.site.directory` events on site creation.
- Notification has email outbox (Thymeleaf + Mailpit), SSE stream, and identity event consumer.
- Reporting has SiteOverview/LotFact/KpiDaily read models and site-directory consumer.
- Gateway has OAuth2 JWT resource-server, CORS, and env-var based routes.
- Frontend foundation (React 18, Vite, MUI, i18n, auth, offline queue, PWA) builds and tests pass.
- Authorization: per-scope permission grants in the JWT, enforced on every domain/admin endpoint (see above);
  verified end-to-end by `authz-smoke.ps1` against Docker Compose.
- Admin UI: users with filters (role, no role, scope, site, county, status, search), roles table + permission
  catalogue + per-module permission matrix, guided "new permission" (module → resource → action), "View as" dialog.
- Site lists with county / capacity / status / search filters (cards or table) and site workspaces with filtered tabs
  and create dialogs for farm, parent flock, hatchery and slaughterhouse, plus the Sales page; RO + EN complete.
- CI workflow and basic Helm chart added.
- Prometheus + Grafana provisioning added.

## Kafka topics
- `ppms.site.directory` — site creation/updates (consumed by admin, reporting).
- `ppms.identity.user` — identity events (consumed by notification).
- `ppms.alerts` — operational alerts (consumed by notification).

## Remaining major work
- Full domain workflows: flocks, daily sheets, hatchery cycle, farm treatments/FCI/dispatch, slaughterhouse sessions/sales/invoicing.
- Additional reporting projections and dashboards (and a reporting UI).
- Frontend screens for the full domain workflows (treatments, FCI, hatch records, slaughter results, invoicing).
- End-to-end integration tests with Testcontainers.
- Full Kubernetes production manifests and runbooks.

## Known issues / follow-ups
- `shared-kernel/.../settings/SettingsClient` calls admin `/api/v1/settings/{key}` without authentication → always
  401 → domain services always fall back to default thresholds (per-site settings are never applied). Needs an
  HMAC `/internal/**` settings endpoint.
- Reporting `GET /sites` and `/lots` are not site-filtered: any holder of `reporting:dashboard:read` (e.g. a
  FARM_MANAGER of one farm) sees every site. Filter with `scope.sites(...)` per site type.
- `SettingService.setValue(key, scopeType, scopeId, SettingUpdateRequest, changedBy)` is not `@Transactional` and
  self-invokes the `@Transactional` overload, so the value and its outbox event are saved in separate transactions.
- Settings writes need a GLOBAL `admin:setting:write` (D18): site managers can no longer set site overrides.
- MUI component texts (e.g. `TablePagination` "Rows per page") are not localized: no MUI locale in the theme.
