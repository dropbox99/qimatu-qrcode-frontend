import type {
  CmsCategory,
  CmsMenuItem,
  CmsModifierGroup,
  CmsModifierOption,
  CmsOrdersResponse,
  CmsSalesAnalyticsResponse,
  CmsSettings,
} from "@/model/cms.types";
import type { DualOrderOutputs, OrderType, PaymentMethod, PaymentStatus } from "@/model/types";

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
    const message = (data as { error?: string }).error || `Request failed (${res.status})`;
    throw new Error(message);
  }
  return data as T;
}

// Auth
export async function checkAdminAuth(): Promise<{ authenticated: boolean; username?: string }> {
  return cmsFetch("/api/cms/me", { cache: "no-store" });
}

export async function loginAdmin(
  username: string,
  password: string
): Promise<{ authenticated: boolean; username: string }> {
  return cmsFetch("/api/cms/login", {
    method: "POST",
    body: JSON.stringify({ username, password }),
  });
}

export async function logoutAdmin(): Promise<void> {
  await cmsFetch("/api/cms/logout", { method: "POST" });
}

// Cafe Settings
export async function fetchCmsSettings(): Promise<{ settings: CmsSettings }> {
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
}): Promise<{ settings: CmsSettings }> {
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
