import type {
  DraftOrder,
  DraftQrResponse,
  DualOrderOutputs,
  MenuCatalog,
  OrderSummary,
  OrderType,
  QrisChargeData,
  TodayPaidOrderRecord,
} from "@/model/types";

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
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
    const message =
      (data as { error?: string }).error || `Request failed (${res.status})`;
    throw new Error(message);
  }
  return data as T;
}

export async function fetchMenuCatalog(): Promise<MenuCatalog> {
  return apiFetch<MenuCatalog>("/api/menu", { cache: "no-store" });
}

export interface CreateDraftPayload {
  orderType: OrderType;
  customerName?: string | null;
  customerNotes?: string | null;
  items: Array<{
    menuItemId: string;
    quantity: number;
    selectedOptionIds: string[];
    specialInstructions?: string | null;
  }>;
}

export async function createDraftOrder(payload: CreateDraftPayload): Promise<DraftQrResponse> {
  return apiFetch<DraftQrResponse>("/api/drafts", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateDraftOrder(
  code: string,
  payload: CreateDraftPayload
): Promise<DraftQrResponse> {
  return apiFetch<DraftQrResponse>(`/api/drafts/${encodeURIComponent(code)}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function fetchPublicDraft(code: string): Promise<DraftQrResponse> {
  return apiFetch<DraftQrResponse>(`/api/drafts/${encodeURIComponent(code)}`, {
    cache: "no-store",
  });
}

export async function cancelPublicDraft(code: string): Promise<{ cancelled: boolean; code: string }> {
  return apiFetch<{ cancelled: boolean; code: string }>(
    `/api/drafts/${encodeURIComponent(code)}/cancel`,
    {
      method: "POST",
    }
  );
}

// Cashier APIs
export async function checkCashierAuth(): Promise<{ authenticated: boolean; username?: string }> {
  return apiFetch<{ authenticated: boolean; username?: string }>("/api/cashier/me", {
    cache: "no-store",
  });
}

export async function loginCashier(
  username: string,
  password: string
): Promise<{ authenticated: boolean; username: string }> {
  return apiFetch<{ authenticated: boolean; username: string }>("/api/cashier/login", {
    method: "POST",
    body: JSON.stringify({ username, password }),
  });
}

export async function logoutCashier(): Promise<void> {
  await apiFetch("/api/cashier/logout", { method: "POST" });
}

export async function scanDraftOrder(code: string): Promise<{ draft: DraftOrder }> {
  return apiFetch<{ draft: DraftOrder }>(`/api/cashier/drafts/${encodeURIComponent(code)}`, {
    cache: "no-store",
  });
}

export async function payOrderCash(
  draftCode: string,
  cashReceivedAmount: number
): Promise<{
  order: OrderSummary;
  outputs: DualOrderOutputs;
  printerStatus: { cashierPrinter: string; kitchenPrinter: string };
}> {
  return apiFetch("/api/cashier/orders/cash", {
    method: "POST",
    body: JSON.stringify({ draftCode, cashReceivedAmount }),
  });
}

export async function initiateOrderQris(draftCode: string): Promise<{
  order: OrderSummary;
  qris: QrisChargeData;
  midtransConfigured: boolean;
}> {
  return apiFetch("/api/cashier/orders/qris", {
    method: "POST",
    body: JSON.stringify({ draftCode }),
  });
}

export async function pollOrderStatus(orderNumber: string): Promise<{
  order: OrderSummary;
  outputs: DualOrderOutputs | null;
  printerStatus: { cashierPrinter: string; kitchenPrinter: string } | null;
}> {
  return apiFetch(`/api/cashier/orders/${encodeURIComponent(orderNumber)}/status`, {
    cache: "no-store",
  });
}

export async function confirmSandboxQris(orderNumber: string): Promise<{
  order: OrderSummary;
  outputs: DualOrderOutputs;
  printerStatus: { cashierPrinter: string; kitchenPrinter: string };
}> {
  return apiFetch(`/api/cashier/orders/${encodeURIComponent(orderNumber)}/confirm-qris`, {
    method: "POST",
  });
}

export async function fetchTodayPaidOrders(): Promise<{
  currencyCode: string;
  totalRevenue: number;
  orderCount: number;
  orders: TodayPaidOrderRecord[];
}> {
  return apiFetch("/api/cashier/orders/today", { cache: "no-store" });
}

export async function triggerEscPosPrint(
  orderNumber: string,
  target: "CUSTOMER_BILL" | "KITCHEN_NOTE" | "BOTH"
): Promise<{
  ok: boolean;
  printerStatus: { cashierPrinter: string; kitchenPrinter: string };
}> {
  return apiFetch(`/api/cashier/orders/${encodeURIComponent(orderNumber)}/print`, {
    method: "POST",
    body: JSON.stringify({ target }),
  });
}

export async function fetchEntranceQr(menuUrl?: string): Promise<{
  menuUrl: string;
  qrSvg: string;
  qrDataUrl: string;
}> {
  const qs = menuUrl ? `?url=${encodeURIComponent(menuUrl)}` : "";
  return apiFetch(`/api/cashier/entrance-qr${qs}`, { cache: "no-store" });
}
