export type ScopeType = 'GLOBAL' | 'BREEDER_SITE' | 'HATCHERY' | 'FARM' | 'SLAUGHTERHOUSE';
export const SCOPE_TYPES: ScopeType[] = ['GLOBAL', 'BREEDER_SITE', 'HATCHERY', 'FARM', 'SLAUGHTERHOUSE'];

export interface SpringPage<T> { content: T[]; totalElements: number; totalPages: number; number: number; size: number }
export interface PageResponse<T> { content: T[]; page: number; size: number; totalElements: number; totalPages: number }

// identity
export type UserStatus = 'PENDING_ACTIVATION' | 'ACTIVE' | 'LOCKED' | 'DISABLED';
export interface User {
  id: string; email: string; username?: string; displayName?: string; phone?: string; locale?: string;
  status: UserStatus; employeeId?: string; lastLoginAt?: string; createdAt: string;
}
export interface CreateUserRequest {
  email: string; username?: string; displayName?: string; locale?: string; sendActivationEmail: boolean; initialPassword?: string;
}

// admin / access
/** ALL = SYSTEM_ADMIN (every permission), ALL_READ = MANAGER (every read), CUSTOM = the role's own list. */
export type PermissionMode = 'ALL' | 'ALL_READ' | 'CUSTOM';
export interface Role {
  id: string; code: string; nameRo: string; nameEn?: string; description?: string; module?: string;
  allowedScopeTypes: ScopeType[]; systemDefined: boolean; active: boolean; permissionMode: PermissionMode;
  permissions: string[]; activeAssignments: number;
}
export interface RoleRequest {
  code: string; nameRo: string; nameEn?: string; description?: string; module?: string;
  allowedScopeTypes: ScopeType[]; permissions?: string[]; active?: boolean;
}
export interface Permission { id: string; key: string; module?: string; resource?: string; action?: string; description?: string; systemDefined: boolean }
export interface PermissionRequest { key: string; module?: string; description?: string }
export interface Assignment {
  id: string; userId: string; roleCode: string; roleName?: string; scopeType: ScopeType; scopeId?: string; scopeName?: string;
  assignedBy?: string; assignedAt: string; validFrom?: string; validTo?: string; revokedAt?: string; reason?: string; active: boolean;
}
export interface AssignmentRequest { userId: string; roleCode: string; scopeType: ScopeType; scopeId?: string; reason?: string }
export interface Site { siteId: string; siteType: string; code: string; name?: string; county?: string; active: boolean }

// sites (common shape of farms, breeder sites, hatcheries and slaughterhouses)
export interface SiteBase { id: string; code: string; name?: string | null; address?: string | null; county?: string | null; active: boolean; createdAt?: string; updatedAt?: string }

// farm
export interface Farm extends SiteBase {
  name: string; houseCount: number; totalCapacity: number; totalAreaM2: number; activeLots: number; birdsPlaced: number; liveBirds: number;
}
export interface FarmRequest { code: string; name: string; address?: string; county?: string; active?: boolean }
export interface House { id: string; farmId: string; code: string; name: string; capacity: number; areaM2: number; active: boolean }
export interface HouseRequest { code: string; name: string; capacity: number; areaM2: number; active?: boolean }
export interface Silo { id: string; farmId: string; code: string; name: string; capacityKg: number }
export interface SiloRequest { code: string; name: string; capacityKg: number }
export type LotStatus = 'ACTIVE' | 'CLOSED' | string;
export interface Lot {
  id: string; farmId: string; houseId: string; breedCode: string; chickBatchId?: string; arrivalDate: string;
  femaleCount: number; maleCount: number; status: LotStatus; expectedCatchDate?: string;
}
export interface LotRequest { houseId: string; breedCode: string; arrivalDate: string; femaleCount: number; maleCount: number; expectedCatchDate?: string }
export interface DailySheet {
  id: string; lotId: string; date: string; mortality: number; feedKg?: number; waterLiters?: number; avgWeightG?: number;
  temperatureMin?: number; temperatureMax?: number; humidityPct?: number; comments?: string;
}
export interface DailySheetRequest {
  date: string; mortality: number; feedKg?: number; waterLiters?: number; avgWeightG?: number;
  temperatureMin?: number; temperatureMax?: number; humidityPct?: number; comments?: string;
}
export interface FarmDelivery { id: string; lotId: string; dispatchDate: string; quantity: number; avgWeightKg: number; fciRef?: string }
export interface FarmDeliveryRequest { dispatchDate: string; quantity: number; avgWeightKg: number; fciRef?: string }

// parent flock
export interface BreederSite extends SiteBase {
  name: string; capacityHouses: number; houseCount: number; totalCapacity: number; activeFlocks: number;
  birdsPlaced: number; liveBirds: number; eggsLast7Days: number;
}
export interface PfHouse { id: string; siteId: string; code: string; name: string; capacity: number; areaM2?: number | null; active: boolean }
export interface PfHouseRequest { code: string; name: string; capacity: number; areaM2?: number }
export type FlockStatus = 'ACTIVE' | 'CLOSED';
export interface Flock {
  id: string; siteId: string; houseId: string; breedCode: string; arrivalDate: string; expectedEndDate?: string | null;
  status: FlockStatus; femaleCount: number; maleCount: number;
}
export interface FlockRequest { houseId: string; breedCode: string; arrivalDate: string; expectedEndDate?: string; femaleCount: number; maleCount: number }
export interface PfDailySheet {
  id: string; flockId: string; date: string; eggsTotal: number; eggsCracked: number; eggsDirty: number; eggsSmall: number;
  eggsDoubleYolk: number; feedKg?: number | null; waterLiters?: number | null; mortality: number;
}
export type PfDailySheetRequest = Omit<PfDailySheet, 'id' | 'flockId'>;
export interface PfEggBatch {
  id: string; flockId: string; batchCode: string; laidDate: string; storageDays: number; qualityGrade?: string | null;
  quantity: number; reservedFor?: string | null; status: string;
}
export type PfEggBatchRequest = Omit<PfEggBatch, 'id' | 'status'>;

// hatchery
export interface Hatchery extends SiteBase {
  weeklySetCapacity?: number | null; incubatorCount: number; totalEggCapacity: number; eggsInStore: number;
  activeIncubations: number; eggsInIncubation: number; chicksAvailable: number;
}
export type IncubatorType = 'SETTER' | 'HATCHER' | 'COMBI';
export interface Incubator {
  id: string; hatcheryId: string; code: string; type?: IncubatorType | null; manufacturer?: string | null; model?: string | null;
  capacityEggs?: number | null; status: string;
}
export interface IncubatorRequest { code: string; type: IncubatorType; manufacturer?: string; model?: string; capacityEggs?: number }
export interface HaEggBatch {
  id: string; batchCode: string; hatcheryId: string; originFlockId?: string | null; originSiteId?: string | null; breedCode?: string | null;
  collectionDate?: string | null; qtyAccepted?: number | null; qtyAvailable?: number | null; qtySet?: number | null; status: string;
}
export interface HaEggBatchRequest { hatcheryId: string; batchCode: string; originSiteId?: string; breedCode?: string; collectionDate?: string; qtyAccepted: number }
export interface IncubationBatch {
  id: string; batchCode: string; hatcheryId: string; setterId?: string | null; hatcherId?: string | null; setAt?: string | null;
  expectedHatchDate?: string | null; qtySet?: number | null; status: string;
}
export interface IncubationBatchRequest { hatcheryId: string; batchCode: string; setterId?: string; setAt?: string; expectedHatchDate?: string; qtySet: number }
export interface ChickBatch {
  id: string; batchCode: string; hatcheryId: string; hatchDate?: string | null; grade?: string | null;
  qtyAvailable?: number | null; qtyBoxed?: number | null; status: string;
}
export interface ChickBatchRequest { hatcheryId: string; batchCode: string; hatchDate?: string; grade?: string; qtyAvailable: number }

// slaughterhouse
export interface Slaughterhouse extends SiteBase {
  dailyCapacityBirds?: number | null; lineCount: number; lineSpeedBph: number; openSessions: number; birdsPlannedOpen: number;
}
export interface Line { id: string; slaughterhouseId: string; code: string; name?: string | null; speedBph?: number | null; active: boolean }
export interface LineRequest { code: string; name?: string; speedBph?: number }
export interface SlaughterSession {
  id: string; slaughterhouseId: string; lineId?: string | null; sessionCode: string; startedAt?: string | null; endedAt?: string | null;
  birdsPlanned?: number | null; birdsProcessed?: number | null; status: string;
}
export interface SlaughterSessionRequest { slaughterhouseId: string; lineId?: string; sessionCode: string; startedAt?: string; expectedEndAt?: string; birdsPlanned?: number }
export interface Customer { id: string; code: string; name?: string | null; vatNo?: string | null; address?: string | null; active: boolean }
export interface CustomerRequest { code: string; name?: string; vatNo?: string; address?: string }
export interface SalesOrder { id: string; orderNo: string; customerId: string; orderDate?: string | null; requestedDate?: string | null; status: string }
export interface SalesOrderRequest { orderNo: string; customerId: string; orderDate?: string; requestedDate?: string }
export interface DispatchOrder {
  id: string; orderNo: string; salesOrderId?: string | null; customerId: string; dispatchDate?: string | null; quantity?: number | null; status: string;
}
export interface DispatchOrderRequest { orderNo: string; salesOrderId?: string; customerId: string; dispatchDate?: string; quantity?: number }

// catalog
export interface Breed { id: string; code: string; name: string; kind: string; active: boolean }
