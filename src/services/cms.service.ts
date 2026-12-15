import type {
  CashierPinRecord,
  CmsAuthUser,
  CmsCategory,
  CmsDiscountRecord,
  CmsMenuItem,
  CmsModifierGroup,
  CmsModifierOption,
  CmsOrderArchiveRecord,
  CmsOrderArchivesResponse,
  CmsOrdersResponse,
  CmsRole,
  CmsRoleRecord,
  CmsSalesAnalyticsResponse,
  CmsSalesReportResponse,
  CmsSettings,
  CmsUser,
  RolePermissions,
  RolePermissionsMap,
} from "@/model/cms.types";
import type {
  DiscountScope,
  DiscountType,
  DualOrderOutputs,
  MenuStation,
  OrderType,
  PaymentMethod,
  PaymentStatus,
} from "@/model/types";

export class IpBlockedError extends Error {
  code = "IP_NOT_ALLOWED" as const;
  clientIp: string;
  constructor(message: string, clientIp: string) {
    super(message);
    this.name = "IpBlockedError";
    this.clientIp = clientIp;
  }
}

async function cmsFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    ...init,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const parsed = data as { error?: string; code?: string; clientIp?: string };
    const message = parsed.error || `Request failed (${res.status})`;
    if (res.status === 403 && parsed.code === "IP_NOT_ALLOWED") {
      throw new IpBlockedError(message, parsed.clientIp || "");
    }
    throw new Error(message);
  }
  return data as T;
}

// Auth
export async function checkAdminAuth(): Promise<{
  authenticated: boolean;
  username?: string;
  fullName?: string;
  role?: CmsRole;
  user?: CmsAuthUser;
  permissions?: RolePermissions;
}> {
  return cmsFetch("/api/cms/me", { cache: "no-store" });
}

export async function loginAdmin(
  username: string,
  password: string
): Promise<{
  authenticated: boolean;
  username: string;
  fullName: string;
  role: CmsRole;
  user: CmsAuthUser;
  permissions: RolePermissions;
}> {
  return cmsFetch("/api/cms/login", {
    method: "POST",
    body: JSON.stringify({ username, password }),
  });
}

export async function logoutAdmin(): Promise<void> {
  await cmsFetch("/api/cms/logout", { method: "POST" });
}

// Cafe Settings
export interface CmsSettingsResponse {
  settings: CmsSettings;
  currentClientIp?: string;
  envAllowedStaffIps?: string[];
  ipWhitelistBypass?: boolean;
}

export async function fetchCmsSettings(): Promise<CmsSettingsResponse> {
  return cmsFetch("/api/cms/settings", { cache: "no-store" });
}

export async function updateCmsSettings(payload: {
  cafeName: string;
  address?: string | null;
  phone?: string | null;
  currencyCode: string;
  taxRateBps: number;
  serviceChargeBps: number;
  receiptFooterText?: string | null;
  ipWhitelistEnabled?: boolean;
  ipWhitelistCms?: boolean;
  allowedStaffIps?: string[];
}): Promise<CmsSettingsResponse> {
  return cmsFetch("/api/cms/settings", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

// Categories
export async function fetchCmsCategories(): Promise<{ categories: CmsCategory[] }> {
  return cmsFetch("/api/cms/categories", { cache: "no-store" });
}

export async function createCmsCategory(payload: {
  name: string;
  slug?: string;
  description?: string | null;
  sortOrder?: number;
  isActive?: boolean;
}): Promise<{ category: CmsCategory }> {
  return cmsFetch("/api/cms/categories", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateCmsCategory(
  id: string,
  payload: Partial<{
    name: string;
    slug: string;
    description: string | null;
    sortOrder: number;
    isActive: boolean;
  }>
): Promise<{ category: CmsCategory }> {
  return cmsFetch(`/api/cms/categories/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function deleteCmsCategory(id: string): Promise<{ deleted: boolean; id: string }> {
  return cmsFetch(`/api/cms/categories/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

// Menu Items
export async function fetchCmsMenuItems(): Promise<{ items: CmsMenuItem[] }> {
  return cmsFetch("/api/cms/menu-items", { cache: "no-store" });
}

export async function createCmsMenuItem(payload: {
  categoryId: string;
  sku?: string | null;
  name: string;
  description?: string | null;
  imageUrl?: string | null;
  basePrice: number;
  station: MenuStation;
  prepTimeMinutes?: number;
  isAvailable?: boolean;
  availableForDineIn?: boolean;
  availableForTakeaway?: boolean;
  sortOrder?: number;
  modifierGroupIds?: string[];
}): Promise<{ item: CmsMenuItem }> {
  return cmsFetch("/api/cms/menu-items", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateCmsMenuItem(
  id: string,
  payload: Partial<{
    categoryId: string;
    sku: string | null;
    name: string;
    description: string | null;
    imageUrl: string | null;
    basePrice: number;
    station: MenuStation;
    prepTimeMinutes: number;
    isAvailable: boolean;
    availableForDineIn: boolean;
    availableForTakeaway: boolean;
    sortOrder: number;
    modifierGroupIds: string[];
  }>
): Promise<{ item: CmsMenuItem }> {
  return cmsFetch(`/api/cms/menu-items/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function deleteCmsMenuItem(id: string): Promise<{ deleted: boolean; id: string }> {
  return cmsFetch(`/api/cms/menu-items/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

// Modifiers
export async function fetchCmsModifiers(): Promise<{ groups: CmsModifierGroup[] }> {
  return cmsFetch("/api/cms/modifiers", { cache: "no-store" });
}

export async function createCmsModifierGroup(payload: {
  name: string;
  station: MenuStation;
  selectionType: "SINGLE" | "MULTIPLE";
  isRequired: boolean;
  minSelections: number;
  maxSelections: number;
}): Promise<{ group: CmsModifierGroup }> {
  return cmsFetch("/api/cms/modifiers/groups", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateCmsModifierGroup(
  id: string,
  payload: Partial<{
    name: string;
    station: MenuStation;
    selectionType: "SINGLE" | "MULTIPLE";
    isRequired: boolean;
    minSelections: number;
    maxSelections: number;
  }>
): Promise<{ group: CmsModifierGroup }> {
  return cmsFetch(`/api/cms/modifiers/groups/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function deleteCmsModifierGroup(id: string): Promise<{ deleted: boolean; id: string }> {
  return cmsFetch(`/api/cms/modifiers/groups/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export async function createCmsModifierOption(
  groupId: string,
  payload: {
    name: string;
    priceDelta?: number;
    isDefault?: boolean;
    isAvailable?: boolean;
    sortOrder?: number;
  }
): Promise<{ option: CmsModifierOption }> {
  return cmsFetch(`/api/cms/modifiers/groups/${encodeURIComponent(groupId)}/options`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateCmsModifierOption(
  id: string,
  payload: Partial<{
    name: string;
    priceDelta: number;
    isDefault: boolean;
    isAvailable: boolean;
    sortOrder: number;
  }>
): Promise<{ option: CmsModifierOption }> {
  return cmsFetch(`/api/cms/modifiers/options/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function deleteCmsModifierOption(id: string): Promise<{ deleted: boolean; id: string }> {
  return cmsFetch(`/api/cms/modifiers/options/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

// Orders & History
export async function fetchCmsOrders(params: {
  from?: string;
  to?: string;
  paymentStatus?: PaymentStatus | "ALL";
  paymentMethod?: PaymentMethod | "ALL";
  orderType?: OrderType | "ALL";
  search?: string;
  page?: number;
  limit?: number;
}): Promise<CmsOrdersResponse> {
  const sp = new URLSearchParams();
  if (params.from) sp.set("from", params.from);
  if (params.to) sp.set("to", params.to);
  if (params.paymentStatus) sp.set("paymentStatus", params.paymentStatus);
  if (params.paymentMethod) sp.set("paymentMethod", params.paymentMethod);
  if (params.orderType) sp.set("orderType", params.orderType);
  if (params.search) sp.set("search", params.search);
  if (params.page) sp.set("page", String(params.page));
  if (params.limit) sp.set("limit", String(params.limit));
  const qs = sp.toString();
  return cmsFetch(`/api/cms/orders${qs ? `?${qs}` : ""}`, { cache: "no-store" });
}

export async function fetchCmsOrderOutputs(orderNumber: string): Promise<DualOrderOutputs> {
  const res = await cmsFetch<{ outputs: DualOrderOutputs }>(
    `/api/cms/orders/${encodeURIComponent(orderNumber)}/outputs`,
    {
      cache: "no-store",
    }
  );
  return res.outputs;
}

// Sales Inquiry & Analytics
export async function fetchCmsSalesAnalytics(params: {
  from?: string;
  to?: string;
  paymentMethod?: PaymentMethod | "ALL";
  orderType?: OrderType | "ALL";
}): Promise<CmsSalesAnalyticsResponse> {
  const sp = new URLSearchParams();
  if (params.from) sp.set("from", params.from);
  if (params.to) sp.set("to", params.to);
  if (params.paymentMethod) sp.set("paymentMethod", params.paymentMethod);
  if (params.orderType) sp.set("orderType", params.orderType);
  const qs = sp.toString();
  return cmsFetch(`/api/cms/analytics/sales${qs ? `?${qs}` : ""}`, { cache: "no-store" });
}

export async function fetchCmsSalesReport(params: {
  from?: string;
  to?: string;
  paymentMethod?: PaymentMethod | "ALL";
  orderType?: OrderType | "ALL";
}): Promise<CmsSalesReportResponse> {
  const sp = new URLSearchParams();
  if (params.from) sp.set("from", params.from);
  if (params.to) sp.set("to", params.to);
  if (params.paymentMethod) sp.set("paymentMethod", params.paymentMethod);
  if (params.orderType) sp.set("orderType", params.orderType);
  const qs = sp.toString();
  return cmsFetch(`/api/cms/reports/sales${qs ? `?${qs}` : ""}`, { cache: "no-store" });
}

// CMS Users & Role Management (OWNER only)
export async function fetchCmsUsers(): Promise<{ users: CmsUser[]; roles: CmsRoleRecord[] }> {
  return cmsFetch("/api/cms/users", { cache: "no-store" });
}

export async function createCmsUser(payload: {
  username: string;
  fullName: string;
  password: string;
  role: CmsRole;
  isActive?: boolean;
}): Promise<{ user: CmsUser }> {
  return cmsFetch("/api/cms/users", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateCmsUser(
  id: string,
  payload: Partial<{
    username: string;
    fullName: string;
    password: string;
    role: CmsRole;
    isActive: boolean;
  }>
): Promise<{ user: CmsUser }> {
  return cmsFetch(`/api/cms/users/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function deleteCmsUser(id: string): Promise<{ deleted: boolean; id: string }> {
  return cmsFetch(`/api/cms/users/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

// Cashier PINs CRUD (OWNER & SUPERVISOR)
export async function fetchCashierPins(): Promise<{ pins: CashierPinRecord[] }> {
  return cmsFetch("/api/cms/cashier-pins", { cache: "no-store" });
}

export async function createCashierPin(payload: {
  label: string;
  pin: string;
  isActive?: boolean;
}): Promise<{ pin: CashierPinRecord }> {
  return cmsFetch("/api/cms/cashier-pins", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateCashierPin(
  id: string,
  payload: Partial<{
    label: string;
    pin: string;
    isActive: boolean;
  }>
): Promise<{ pin: CashierPinRecord }> {
  return cmsFetch(`/api/cms/cashier-pins/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function deleteCashierPin(id: string): Promise<{ deleted: boolean; id: string }> {
  return cmsFetch(`/api/cms/cashier-pins/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

// Role Management & Permissions Config (OWNER only)
export async function fetchCmsRoles(): Promise<{ roles: CmsRoleRecord[] }> {
  return cmsFetch("/api/cms/roles", { cache: "no-store" });
}

export async function createCmsRole(payload: {
  role?: string;
  displayName: string;
  description?: string | null;
  permissions?: RolePermissions;
}): Promise<{ role: CmsRoleRecord }> {
  return cmsFetch("/api/cms/roles", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateCmsRole(
  roleCode: string,
  payload: {
    displayName?: string;
    description?: string | null;
    permissions?: RolePermissions;
  }
): Promise<{ role: CmsRoleRecord }> {
  return cmsFetch(`/api/cms/roles/${encodeURIComponent(roleCode)}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function deleteCmsRole(
  roleCode: string
): Promise<{ deleted: boolean; role: string }> {
  return cmsFetch(`/api/cms/roles/${encodeURIComponent(roleCode)}`, {
    method: "DELETE",
  });
}

export async function reorderCmsRoles(
  orderedRoles: string[]
): Promise<{ roles: CmsRoleRecord[] }> {
  return cmsFetch("/api/cms/roles/reorder", {
    method: "PUT",
    body: JSON.stringify({ orderedRoles }),
  });
}

export async function fetchCmsRolePermissions(): Promise<{ permissions: RolePermissionsMap }> {
  return cmsFetch("/api/cms/role-permissions", { cache: "no-store" });
}

export async function updateSupervisorRolePermissions(
  payload: RolePermissions
): Promise<{ permissions: RolePermissionsMap }> {
  return cmsFetch("/api/cms/role-permissions/SUPERVISOR", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

// Periodic Menu Discounts & Promos CRUD
export async function fetchCmsDiscounts(): Promise<{ discounts: CmsDiscountRecord[] }> {
  return cmsFetch("/api/cms/discounts", { cache: "no-store" });
}

export async function createCmsDiscount(payload: {
  name: string;
  description?: string | null;
  discountType: DiscountType;
  discountValue: number;
  scope: DiscountScope;
  categoryIds?: string[];
  menuItemIds?: string[];
  startsAt: string;
  endsAt: string;
  isActive?: boolean;
}): Promise<{ discount: CmsDiscountRecord }> {
  return cmsFetch("/api/cms/discounts", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateCmsDiscount(
  id: string,
  payload: Partial<{
    name: string;
    description: string | null;
    discountType: DiscountType;
    discountValue: number;
    scope: DiscountScope;
    categoryIds: string[];
    menuItemIds: string[];
    startsAt: string;
    endsAt: string;
    isActive: boolean;
  }>
): Promise<{ discount: CmsDiscountRecord }> {
  return cmsFetch(`/api/cms/discounts/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function deleteCmsDiscount(id: string): Promise<{ deleted: boolean; id: string }> {
  return cmsFetch(`/api/cms/discounts/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

// Periodic Order CSV Archives
export async function fetchCmsOrderArchives(): Promise<CmsOrderArchivesResponse> {
  return cmsFetch("/api/cms/archives", { cache: "no-store" });
}

export async function runCmsOrderArchiveNow(retentionMonths?: number): Promise<{
  archived: boolean;
  reason?: string;
  cutoffDate: string;
  prunedDraftCount: number;
  archive?: CmsOrderArchiveRecord;
}> {
  return cmsFetch("/api/cms/archives/run", {
    method: "POST",
    body: JSON.stringify(retentionMonths ? { retentionMonths } : {}),
  });
}

export async function deleteCmsOrderArchive(
  id: string
): Promise<{ deleted: boolean; id: string }> {
  return cmsFetch(`/api/cms/archives/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export function getCmsOrderArchiveDownloadUrl(id: string): string {
  return `/api/cms/archives/${encodeURIComponent(id)}/download`;
}

export async function fetchCmsEntranceQr(menuUrl?: string): Promise<{
  menuUrl: string;
  qrSvg: string;
  qrDataUrl: string;
}> {
  const qs = menuUrl ? `?url=${encodeURIComponent(menuUrl)}` : "";
  return cmsFetch(`/api/cms/entrance-qr${qs}`, { cache: "no-store" });
}
