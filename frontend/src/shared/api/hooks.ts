import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from './client';
import type {
  Assignment, AssignmentRequest, Breed, BreederSite, ChickBatch, ChickBatchRequest, CreateUserRequest, Customer, CustomerRequest,
  DailySheet, DailySheetRequest, DispatchOrder, DispatchOrderRequest, Farm, FarmDelivery, FarmDeliveryRequest, Flock, FlockRequest,
  HaEggBatch, HaEggBatchRequest, Hatchery, House, HouseRequest, IncubationBatch, IncubationBatchRequest, Incubator, IncubatorRequest,
  Line, LineRequest, Lot, LotRequest, PageResponse, Permission, PermissionRequest, PfDailySheet, PfDailySheetRequest, PfEggBatch,
  PfEggBatchRequest, PfHouse, PfHouseRequest, Role, RoleRequest, SalesOrder, SalesOrderRequest, ScopeType, Silo, SiloRequest, Site,
  SlaughterSession, SlaughterSessionRequest, Slaughterhouse, SpringPage, User, UserStatus,
} from './types';

const get = async <T,>(url: string, params?: Record<string, unknown>) => (await apiClient.get<T>(url, { params })).data;
const post = async <T,>(url: string, body?: unknown) => (await apiClient.post<T>(url, body)).data;
const put = async <T,>(url: string, body?: unknown) => (await apiClient.put<T>(url, body)).data;
const del = async (url: string) => { await apiClient.delete(url); };

const useInvalidate = () => {
  const qc = useQueryClient();
  return (...keys: unknown[][]) => Promise.all(keys.map((queryKey) => qc.invalidateQueries({ queryKey })));
};

/** GET list hook, disabled until every id in the key is known. */
const useList = <T,>(queryKey: unknown[], url: string, enabled = true) =>
  useQuery({ queryKey, queryFn: () => get<T[]>(url), enabled: enabled && queryKey.every((k) => k !== undefined && k !== '') });
/** POST hook that refreshes the given query keys on success. */
const useCreate = <B, R>(url: string, ...invalidates: unknown[][]) => {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: (body: B) => post<R>(url, body), onSuccess: () => invalidate(...invalidates) });
};

// ------------------------------------------------------------------ identity users
export interface UserListParams {
  page: number; size: number; q?: string; status?: UserStatus | '';
  roleCode?: string; scopeType?: ScopeType | ''; scopeId?: string; county?: string; withoutRoles?: boolean;
}
export const useUsers = (params: UserListParams, enabled = true) =>
  useQuery({
    enabled,
    queryKey: ['identity', 'users', params],
    queryFn: () => get<SpringPage<User>>('/api/identity/users', {
      page: params.page, size: params.size, sort: 'createdAt,desc', q: params.q || undefined, status: params.status || undefined,
      roleCode: params.roleCode || undefined, scopeType: params.scopeType || undefined, scopeId: params.scopeId || undefined,
      county: params.county || undefined, withoutRoles: params.withoutRoles || undefined,
    }),
  });
export const useUser = (id?: string) =>
  useQuery({ queryKey: ['identity', 'users', id], queryFn: () => get<User>(`/api/identity/users/${id}`), enabled: Boolean(id) });
export const useCreateUser = () => useCreate<CreateUserRequest, User>('/api/identity/users', ['identity', 'users']);
export type UserAction = 'enable' | 'disable' | 'unlock' | 'reset-password' | 'force-password-change' | 'mfa/reset';
export const useUserAction = (id: string) => {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: (action: UserAction) => post<void>(`/api/identity/users/${id}/${action}`), onSuccess: () => invalidate(['identity', 'users']) });
};

// ------------------------------------------------------------------ admin / access
export const useRoles = (enabled = true) => useQuery({ queryKey: ['access', 'roles'], queryFn: () => get<Role[]>('/api/admin/access/roles'), enabled });
export const usePermissions = (enabled = true) => useQuery({ queryKey: ['access', 'permissions'], queryFn: () => get<Permission[]>('/api/admin/access/permissions'), enabled });
export const useSites = (scopeType?: ScopeType | '', enabled = true) =>
  useQuery({ queryKey: ['access', 'sites', scopeType || 'ALL'], queryFn: () => get<Site[]>('/api/admin/access/sites', { scopeType: scopeType || undefined }), enabled: enabled && scopeType !== 'GLOBAL' });
export const useSaveRole = () => {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ id, body }: { id?: string; body: RoleRequest }) => (id ? put<Role>(`/api/admin/access/roles/${id}`, body) : post<Role>('/api/admin/access/roles', body)),
    onSuccess: () => invalidate(['access', 'roles']),
  });
};
export const useCreatePermission = () => useCreate<PermissionRequest, Permission>('/api/admin/access/permissions', ['access', 'permissions']);
export const useAssignments = (userId?: string, includeInactive = false) =>
  useQuery({ queryKey: ['access', 'assignments', userId, includeInactive], queryFn: () => get<Assignment[]>('/api/admin/access/assignments', { userId, includeInactive }), enabled: Boolean(userId) });
export const useAssignmentsByUsers = (userIds: string[]) =>
  useQuery({
    queryKey: ['access', 'assignments', 'by-users', userIds],
    queryFn: () => get<Record<string, Assignment[]>>('/api/admin/access/assignments/by-users', { userIds: userIds.join(',') }),
    enabled: userIds.length > 0,
  });
export const useAssignRole = () => useCreate<AssignmentRequest, Assignment>('/api/admin/access/assignments', ['access', 'assignments'], ['access', 'roles'], ['identity', 'users']);
export const useRevokeAssignment = () => {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: (id: string) => del(`/api/admin/access/assignments/${id}`), onSuccess: () => invalidate(['access', 'assignments'], ['access', 'roles'], ['identity', 'users']) });
};

// ------------------------------------------------------------------ catalog
export const useBreeds = () =>
  useQuery({ queryKey: ['catalog', 'breeds'], queryFn: async () => (await get<PageResponse<Breed>>('/api/admin/breeds', { size: 200, activeOnly: true })).content });

// ------------------------------------------------------------------ sites (farm, parent-flock, hatchery, slaughterhouse)
export type SiteModule = 'farm' | 'parent-flock' | 'hatchery' | 'slaughterhouse';
export interface SiteByModule { farm: Farm; 'parent-flock': BreederSite; hatchery: Hatchery; slaughterhouse: Slaughterhouse }
const sitesUrl = (module: SiteModule) => (module === 'farm' ? '/api/farm/farms' : `/api/${module}/sites`);
export const useSiteList = <M extends SiteModule>(module: M, enabled = true) =>
  useQuery({ queryKey: [module, 'sites'], queryFn: () => get<SiteByModule[M][]>(sitesUrl(module)), enabled });
export const useSite = <M extends SiteModule>(module: M, id?: string) =>
  useQuery({ queryKey: [module, 'sites', id], queryFn: () => get<SiteByModule[M]>(`${sitesUrl(module)}/${id}`), enabled: Boolean(id) });
export const useSaveSite = (module: SiteModule) => {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ id, body }: { id?: string; body: Record<string, unknown> }) => (id ? put<unknown>(`${sitesUrl(module)}/${id}`, body) : post<unknown>(sitesUrl(module), body)),
    onSuccess: () => invalidate([module, 'sites'], ['access', 'sites']),
  });
};

// ------------------------------------------------------------------ farm
// Site-level lists take `enabled` so pages only fetch what the user may read on that site.
export const useHouses = (farmId?: string, enabled = true) => useList<House>(['farm', farmId, 'houses'], `/api/farm/farms/${farmId}/houses`, enabled);
export const useCreateHouse = (farmId: string) => useCreate<HouseRequest, House>(`/api/farm/farms/${farmId}/houses`, ['farm', farmId, 'houses'], ['farm', 'sites']);
export const useSilos = (farmId?: string, enabled = true) => useList<Silo>(['farm', farmId, 'silos'], `/api/farm/farms/${farmId}/silos`, enabled);
export const useCreateSilo = (farmId: string) => useCreate<SiloRequest, Silo>(`/api/farm/farms/${farmId}/silos`, ['farm', farmId, 'silos']);
export const useLots = (farmId?: string, enabled = true) => useList<Lot>(['farm', farmId, 'lots'], `/api/farm/farms/${farmId}/lots`, enabled);
export const useCreateLot = (farmId: string) => useCreate<LotRequest, Lot>(`/api/farm/farms/${farmId}/lots`, ['farm', farmId, 'lots'], ['farm', 'sites']);
export const useCloseLot = (farmId: string) => {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: (lotId: string) => post<Lot>(`/api/farm/lots/${lotId}/close`), onSuccess: () => invalidate(['farm', farmId, 'lots'], ['farm', 'sites']) });
};
export const useDailySheets = (lotId?: string, enabled = true) => useList<DailySheet>(['farm', 'lots', lotId, 'sheets'], `/api/farm/lots/${lotId}/daily-sheets`, enabled);
export const useRecordDailySheet = (lotId: string) => useCreate<DailySheetRequest, DailySheet>(`/api/farm/lots/${lotId}/daily-sheets`, ['farm', 'lots', lotId, 'sheets'], ['farm', 'sites']);
export const useDeliveries = (lotId?: string, enabled = true) => useList<FarmDelivery>(['farm', 'lots', lotId, 'deliveries'], `/api/farm/lots/${lotId}/deliveries`, enabled);
export const useRecordDelivery = (lotId: string) => useCreate<FarmDeliveryRequest, FarmDelivery>(`/api/farm/lots/${lotId}/deliveries`, ['farm', 'lots', lotId, 'deliveries'], ['farm', 'sites']);

// ------------------------------------------------------------------ parent flock
const pf = '/api/parent-flock';
export const usePfHouses = (siteId?: string, enabled = true) => useList<PfHouse>(['parent-flock', siteId, 'houses'], `${pf}/sites/${siteId}/houses`, enabled);
export const useCreatePfHouse = (siteId: string) => useCreate<PfHouseRequest, PfHouse>(`${pf}/sites/${siteId}/houses`, ['parent-flock', siteId, 'houses'], ['parent-flock', 'sites']);
export const useFlocks = (siteId?: string, enabled = true) => useList<Flock>(['parent-flock', siteId, 'flocks'], `${pf}/sites/${siteId}/flocks`, enabled);
export const useCreateFlock = (siteId: string) => useCreate<FlockRequest, Flock>(`${pf}/sites/${siteId}/flocks`, ['parent-flock', siteId, 'flocks'], ['parent-flock', 'sites']);
export const useCloseFlock = (siteId: string) => {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: (flockId: string) => post<Flock>(`${pf}/flocks/${flockId}/close`), onSuccess: () => invalidate(['parent-flock', siteId, 'flocks'], ['parent-flock', 'sites']) });
};
export const usePfSheets = (flockId?: string, enabled = true) => useList<PfDailySheet>(['parent-flock', 'flocks', flockId, 'sheets'], `${pf}/flocks/${flockId}/daily-sheets`, enabled);
export const useRecordPfSheet = (flockId: string) => useCreate<PfDailySheetRequest, PfDailySheet>(`${pf}/flocks/${flockId}/daily-sheets`, ['parent-flock', 'flocks', flockId, 'sheets'], ['parent-flock', 'sites']);
export const usePfEggBatches = (siteId?: string, enabled = true) => useList<PfEggBatch>(['parent-flock', siteId, 'egg-batches'], `${pf}/sites/${siteId}/egg-batches`, enabled);
export const useCreatePfEggBatch = (siteId: string) => useCreate<PfEggBatchRequest, PfEggBatch>(`${pf}/egg-batches`, ['parent-flock', siteId, 'egg-batches']);

// ------------------------------------------------------------------ hatchery
const ha = '/api/hatchery';
export const useIncubators = (hatcheryId?: string, enabled = true) => useList<Incubator>(['hatchery', hatcheryId, 'incubators'], `${ha}/sites/${hatcheryId}/incubators`, enabled);
export const useCreateIncubator = (hatcheryId: string) => useCreate<IncubatorRequest, Incubator>(`${ha}/sites/${hatcheryId}/incubators`, ['hatchery', hatcheryId, 'incubators'], ['hatchery', 'sites']);
export const useHaEggBatches = (hatcheryId?: string, enabled = true) => useList<HaEggBatch>(['hatchery', hatcheryId, 'egg-batches'], `${ha}/sites/${hatcheryId}/egg-batches`, enabled);
export const useReceiveEggBatch = (hatcheryId: string) => useCreate<HaEggBatchRequest, HaEggBatch>(`${ha}/egg-batches`, ['hatchery', hatcheryId, 'egg-batches'], ['hatchery', 'sites']);
export const useIncubationBatches = (hatcheryId?: string, enabled = true) => useList<IncubationBatch>(['hatchery', hatcheryId, 'incubation-batches'], `${ha}/sites/${hatcheryId}/incubation-batches`, enabled);
export const useCreateIncubationBatch = (hatcheryId: string) => useCreate<IncubationBatchRequest, IncubationBatch>(`${ha}/incubation-batches`, ['hatchery', hatcheryId, 'incubation-batches'], ['hatchery', 'sites']);
export const useChickBatches = (hatcheryId?: string, enabled = true) => useList<ChickBatch>(['hatchery', hatcheryId, 'chick-batches'], `${ha}/sites/${hatcheryId}/chick-batches`, enabled);
export const useCreateChickBatch = (hatcheryId: string) => useCreate<ChickBatchRequest, ChickBatch>(`${ha}/chick-batches`, ['hatchery', hatcheryId, 'chick-batches'], ['hatchery', 'sites']);

// ------------------------------------------------------------------ slaughterhouse
const sl = '/api/slaughterhouse';
export const useLines = (siteId?: string, enabled = true) => useList<Line>(['slaughterhouse', siteId, 'lines'], `${sl}/sites/${siteId}/lines`, enabled);
export const useCreateLine = (siteId: string) => useCreate<LineRequest, Line>(`${sl}/sites/${siteId}/lines`, ['slaughterhouse', siteId, 'lines'], ['slaughterhouse', 'sites']);
export const useSessions = (siteId?: string, enabled = true) => useList<SlaughterSession>(['slaughterhouse', siteId, 'sessions'], `${sl}/sites/${siteId}/sessions`, enabled);
export const useCreateSession = (siteId: string) => useCreate<SlaughterSessionRequest, SlaughterSession>(`${sl}/sessions`, ['slaughterhouse', siteId, 'sessions'], ['slaughterhouse', 'sites']);
export const useCustomers = (enabled = true) => useList<Customer>(['slaughterhouse', 'customers'], `${sl}/customers`, enabled);
export const useCreateCustomer = () => useCreate<CustomerRequest, Customer>(`${sl}/customers`, ['slaughterhouse', 'customers']);
export const useSalesOrders = (enabled = true) => useList<SalesOrder>(['slaughterhouse', 'sales-orders'], `${sl}/sales-orders`, enabled);
export const useCreateSalesOrder = () => useCreate<SalesOrderRequest, SalesOrder>(`${sl}/sales-orders`, ['slaughterhouse', 'sales-orders']);
export const useDispatchOrders = (enabled = true) => useList<DispatchOrder>(['slaughterhouse', 'dispatch-orders'], `${sl}/dispatch-orders`, enabled);
export const useCreateDispatchOrder = () => useCreate<DispatchOrderRequest, DispatchOrder>(`${sl}/dispatch-orders`, ['slaughterhouse', 'dispatch-orders']);
