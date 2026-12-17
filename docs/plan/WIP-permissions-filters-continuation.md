# WIP: simpler permissions, scoped admin access, filters everywhere — continuation plan

Status: **done** — session 3 (2026-10-26) finished QA, docs and the commit (see "DONE — session 3"). Do NOT touch
`.claude/worktrees/parent-flock-pf1-foundation`, it is unrelated. Previous transcripts:
`C:\Users\alinv\AppData\Roaming\devin\cli\summaries\history_7b19c9e547f24a73.md` (session 1),
`C:\Users\alinv\AppData\Roaming\devin\cli\summaries\history_eea464f177e34e50.md` (session 2).
Session 2 (2026-10-25) finished TODO 1–6 of the old list; session 3 did the remaining QA, docs and commit.

## User requests (the goal)
1. Permissions must be easier: catalogue `module:resource:action` with RO/EN labels, guided "add permission"
   (Module → Resource → Action), role matrix editor.
2. "View as" role selector covered the combo → replaced by a button + dialog (role + optional site).
3. Users page filters: by farm/site, by scope, by role (+ county, "no role").
4. Admin must have access everywhere, incl. a specific farm/site → SYSTEM_ADMIN bypass in ScopeGuard + `canAt` in UI.
5. Filters by county, capacity, status, search in every administrative list **and inside every site**.
Process requested: plan → implement → code review → test → Q&A. User approved the plan.

## DONE — session 1 (see transcript)
Backend permission model (shared-kernel `PermissionGrant`/`Permissions`/`SiteFilter`/`ScopeGuard`, JWT `grants`
claim, admin seed 26 roles / 58 perms, `EffectiveAccessService`, `/internal/assignments/user-ids`, identity user
filters, every domain endpoint `@PreAuthorize` with permission + exact site, site DTO aggregates, `PUT /sites/{id}`),
frontend access layer, ViewAsDialog, RolesPage/permissionCatalog, UsersPage filters, sites module, site workspaces.

## DONE — session 2
- Frontend
  - `modules/shared/HomePage.tsx` rewritten (`useSiteList` per module, `useAccess` from `shared/auth/useAccess`,
    new Sales tile, count caption per tile); Forbidden/NotFound use `t('dashboard')`.
  - `shared/auth/access.ts`: new `writesIn(subject, module)` (+ test) exposed by `useAccess().writesIn` ("Manage" vs "View").
  - i18n complete: NEW `parentFlock.json`, `hatchery.json`, `slaughterhouse.json` (RO+EN) registered in
    `shared/i18n/index.ts`; keys added to common/admin (incl. full `perm.*` catalogue labels)/sites/farm/errors
    (backend error codes NOT_FOUND, VALIDATION_FAILED, FORBIDDEN_SCOPE, ...). Verified with throwaway checker
    `node C:/Users/alinv/AppData/Local/Temp/i18n-check.mjs <repo>/frontend` → 0 missing keys, RO/EN parity exact.
  - Review fix: site workspaces showed every tab and fetched every list → 403 toasts for roles like FARM_WEIGHER
    (no silo:read), FLOCK_WORKER (no egg-batch:read), SALES/SLAUGHTER_SALES/COLD_CHAIN (no line/session read).
    NEW `modules/sites/useSiteTabs.ts` (tabs limited to perms readable on the site); per-site list hooks in
    `shared/api/hooks.ts` take `enabled`; used in FarmDetailPage, BreederSitePage, HatcheryPage, SlaughterhousePage;
    FlockPage and LotDetailPage gate sheets/deliveries/houses the same way.
  - `npx tsc -b`, `npx eslint . --max-warnings 0`, `npx vitest run` (10 tests) pass. `vite build` passed BEFORE the
    useSiteTabs change → re-run it.
- Backend
  - Review fix (security): `admin-service/.../service/SettingService.java` used legacy role check
    `@scope.canManageScope` (any non-MANAGER site role could change its site's settings) → now
    `@scope.canGlobally('admin:setting:write')` for writes and `admin:setting:read` for `history`
    (effective values / definitions stay readable by any authenticated user: modules need thresholds).
  - NEW unit tests (all green): `admin-service/src/test/.../service/EffectiveAccessServiceTest.java`,
    `identity-service/src/test/.../services/UserServiceListUsersTest.java`, `farm-service/src/test/.../services/FarmServiceListTest.java`.
    Run: `cd backend && ./mvnw -pl shared-kernel,identity-service,admin-service,farm-service -am clean test -Dtest='ScopeGuardTest,JwtTokenValidatorTest,PasswordPolicyServiceTest,EffectiveAccessServiceTest,UserServiceListUsersTest,FarmServiceListTest' -Dsurefire.failIfNoSpecifiedTests=false`
  - Test environment facts (put in docs): Maven runs on **JDK 25** → Mockito/Byte Buddy cannot mock concrete classes
    (interfaces OK) → tests pass `null` for unused collaborators / use a real `ScopeGuard`. An IDE writes broken
    "Unresolved compilation problems" classes into `target/` → always use `clean`. `*ApplicationTests.contextLoads`
    fail without Docker/DB (environmental). A native **PostgreSQL 17 Windows service** listens on 5432; the compose
    Postgres is on **5433** (`infra/compose/.env` POSTGRES_PORT=5433).
- Code review checklist: `/internal/assignments/user-ids` is covered by SecurityDefaults `/internal/**` (HMAC) and the
  gateway denies `/internal/**` ✓; `@farmScope/@pfScope` throw RuntimeExceptions that SpEL rethrows unwrapped →
  GlobalExceptionHandler 404 (verify at runtime, below) ✓; repeatable seed idempotent (role/permission ids↔codes
  unchanged vs HEAD, all `ON CONFLICT`) ✓; MANAGER read-only ✓; frontend/back DTO field names match ✓.
- QA started: Docker Desktop started, stack up and ALL services healthy
  (`cd infra/compose && docker compose -f docker-compose.yml -f docker-compose.services.yml --profile services up -d --build`;
  stop with `... --profile services down`). `access-smoke.ps1` all as expected (roles 28, perms 59, filters work).
  `authz-smoke.ps1`: FARM_MGR 200 farms, 403 hatchery/parent-flock/slaughterhouse/employees ✓; but the POST rows send
  `{}` → 400 for both users because `@Valid` body validation runs before `@PreAuthorize` → script must send valid bodies.

## DONE — session 3
- Frontend gates after the useSiteTabs change: `tsc -b`, `eslint --max-warnings 0`, `vitest run` (10), `vite build` ✓.
- API QA: `infra/scripts/authz-smoke.ps1` rewritten as a self-checking, idempotent script (fixtures SMOKE-OWN /
  SMOKE-OTHER / SMOKE-HATCH / SMOKE-BREED + FARM_MANAGER@SMOKE-OWN; valid bodies; expected vs actual; exit 1 on
  failure). 53/53 checks pass on first and repeated runs; `access-smoke.ps1` as expected. Verified at runtime:
  method-level `@PreAuthorize` replaces the class-level `hasModule` (farm manager closing a random flock → 404).
- Browser QA (headless Chromium via the cached playwright-core, throwaway scripts in `%TEMP%\ppms-ui-qa`, plus a
  `browser_preview` for the user): View-as dialog (role menu not covered, desktop + phone), banner, Roles
  table/catalogue/matrix, guided new permission, Users filters, site lists (filters, cards/table) and every
  workspace tab + create/edit dialogs, farm manager restricted to his farm, RO/EN. No API 4xx/5xx or console errors.
- Fixes from QA:
  - View-as + full page load (F5, typed URL) redirected to `/forbidden` because the previewed role's permissions
    were not loaded yet → `useAccess().loading` + `RequirePerm` shows a loader until they are.
  - RO range-filter labels were truncated ("Capacitate (păsări) d…") → range fields are as wide as their label.
- Docs: AGENTS.md (Authorization model, status, build caveats, DB port, known issues), RUNNING-ON-WINDOWS.md
  (smoke expectations, UI section 10, troubleshooting), DECISIONS-LOG D16–D18. Follow-ups below moved to AGENTS.md.

## TODO (all done in session 3) — kept for reference
1. `cd frontend && npx vite build` (after useSiteTabs change); fix anything.
2. API QA against the running stack (update `infra/scripts/authz-smoke.ps1` accordingly):
   - POSTs with valid bodies → ADMIN 201, FARM_MGR 403 (farms, hatchery sites, breeds).
   - FARM_MGR `GET /api/farm/farms` returns only his farm; `GET /api/farm/farms/<other farm id>` → 403.
   - `GET /api/farm/lots/<random uuid>/daily-sheets` and `POST /api/parent-flock/flocks/<random>/close` → 404 (scope resolver).
   - `PUT /api/admin/settings/<key>` (key from `/api/admin/settings/definitions`): FARM_MGR 403, ADMIN 204.
   - Users filters: `/api/identity/users?roleCode=SYSTEM_ADMIN`, `?withoutRoles=true`, `?scopeType=FARM&scopeId=<id>`, `?county=<county>`.
   - Decode admin JWT: `grants` = `[{scopeType:GLOBAL, perms:["*"]}]`; farm manager: FARM grant with his farm id.
3. Browser QA: `cd frontend && pnpm dev`, open http://localhost:5173 (use `browser_preview` so the user can click):
   View-as dialog (no overlay, role + optional site, banner/exit), Roles: catalogue tab + matrix + guided add
   permission, Users filters, admin opening any farm/site, site list filters (county/capacity/status/search, cards/table),
   edit/deactivate site, each workspace tab + create dialogs, View as FARM_WEIGHER (no Silos tab) / SALES (no
   lines/sessions tabs, Sales page works), RO/EN switch.
4. Docs:
   - AGENTS.md: add "Authorization model" section — keys `module:resource:action` seeded in
     `R__seed_roles_permissions.sql`; SYSTEM_ADMIN = all, MANAGER = all `*:read`; JWT `roles` + `grants` (one per
     assignment scope, refreshed at login/refresh); ScopeGuard API `can` / `canAt(perm,'FARM',#id)` / `canGlobally`
     (admin:* and site creation) / `sites(perm,type)` for lists / `@farmScope.ofLot` `@pfScope.ofFlock` resolvers /
     class-level `hasModule`; legacy role helpers (`canRead`, `canWrite`, `canManageScope`, `has`…) must not be used
     (kept only because other branches may use them); how to add a permission (seed row → `@PreAuthorize` → UI
     `useAccess()` check → RO/EN label `admin.perm.resource.<module>.<resource>`); frontend `AreaPerms`,
     `RequireSite`, `useSiteTabs`, View-as is UI-only; user filters via `/internal/assignments/user-ids`.
     Update status snapshot + build caveats (JDK 25 Mockito, IDE classes → `clean`).
   - docs/RUNNING-ON-WINDOWS.md: smoke expectations, UI section 10 (View-as dialog, catalogue/matrix, filters,
     workspaces), troubleshooting (native PG on 5432 → POSTGRES_PORT=5433; JDK 25 Mockito; contextLoads need Docker).
   - docs/plan/DECISIONS-LOG.md: D16 permission grants per scope in JWT replace role checks; D17 admin permissions
     are global-only; D18 settings writes need global `admin:setting:write` (site managers no longer edit site
     settings — revisit if they should own site overrides).
5. Commit: `git status`; exclude `.claude/worktrees/...`, check `frontend/dist` is ignored, no secrets/.env/*.pem;
   message focused on why; Devin co-author trailer. Do not push.

## Follow-ups to report to the user (out of scope; tracked in AGENTS.md "Known issues / follow-ups")
- `shared-kernel/.../settings/SettingsClient.java` calls admin `/api/v1/settings/{key}` without any auth → always 401
  → domain services always use default thresholds (per-site settings never applied). Needs HMAC internal endpoint.
- Mockito on JDK 25: use JDK 21 for Maven or add `-Dnet.bytebuddy.experimental=true` to surefire argLine.
- Reporting `/sites` and `/lots` are not site-filtered (any `reporting:dashboard:read` holder sees every site).
- `SettingService.setValue(..., SettingUpdateRequest, ...)` self-invokes the `@Transactional` overload → value and
  outbox event in separate transactions.
- MUI component texts (TablePagination "Rows per page") are not localized.
