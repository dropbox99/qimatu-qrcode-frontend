import type {
  DraftOrder,
  DraftQrResponse,
  DualOrderOutputs,
  EdcCardType,
  EdcTerminalChargeData,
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
    const parsed = data as { error?: string; code?: string; clientIp?: string };
    const message = parsed.error || `Request failed (${res.status})`;
    if (res.status === 403 && parsed.code === "IP_NOT_ALLOWED") {
      const err = new Error(message) as Error & { code?: string; clientIp?: string };
      err.code = "IP_NOT_ALLOWED";
      err.clientIp = parsed.clientIp || "";
      throw err;
    }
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
export async function checkCashierAuth(): Promise<{
  authenticated: boolean;
  username?: string;
  cashier?: { id: string; label: string };
}> {
  return apiFetch("/api/cashier/me", {
    cache: "no-store",
  });
}

export async function loginCashier(pin: string): Promise<{
  authenticated: boolean;
  username: string;
  cashier: { id: string; label: string };
}> {
  return apiFetch("/api/cashier/login", {
    method: "POST",
    body: JSON.stringify({ pin }),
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
  printerStatus: { cashierPrinter: string; kitchenPrinter: string; baristaPrinter?: string };
}> {
  return apiFetch("/api/cashier/orders/cash", {
    method: "POST",
    body: JSON.stringify({ draftCode, cashReceivedAmount }),
  });
}

export async function payOrderEdc(payload: {
  draftCode: string;
  edcBank?: string | null;
  edcCardType?: EdcCardType | null;
  edcApprovalCode?: string | null;
  edcCardLast4?: string | null;
}): Promise<{
  order: OrderSummary;
  outputs: DualOrderOutputs;
  printerStatus: { cashierPrinter: string; kitchenPrinter: string; baristaPrinter?: string };
}> {
  return apiFetch("/api/cashier/orders/edc", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function initiateOrderEdc(
  draftCode: string,
  terminalId?: string
): Promise<{
  order: OrderSummary;
  edc: EdcTerminalChargeData;
  edcConfigured: boolean;
}> {
  return apiFetch("/api/cashier/orders/edc/initiate", {
    method: "POST",
    body: JSON.stringify(terminalId ? { draftCode, terminalId } : { draftCode }),
  });
}

export async function confirmSandboxEdc(
  orderNumber: string,
  payload?: {
    edcBank?: string;
    edcCardType?: EdcCardType;
    edcApprovalCode?: string;
    edcCardLast4?: string;
  }
): Promise<{
  order: OrderSummary;
  outputs: DualOrderOutputs;
  printerStatus: { cashierPrinter: string; kitchenPrinter: string; baristaPrinter?: string };
}> {
  return apiFetch(`/api/cashier/orders/${encodeURIComponent(orderNumber)}/confirm-edc`, {
    method: "POST",
    body: JSON.stringify(payload ?? {}),
  });
}

export async function cancelPendingEdc(orderNumber: string): Promise<{
  ok: boolean;
  orderNumber: string;
}> {
  return apiFetch(`/api/cashier/orders/${encodeURIComponent(orderNumber)}/cancel-edc`, {
    method: "POST",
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
  target: "CUSTOMER_BILL" | "KITCHEN_NOTE" | "BARISTA_NOTE" | "BOTH" | "ALL"
): Promise<{
  ok: boolean;
  printerStatus: {
    cashierPrinter: string;
    kitchenPrinter: string;
    baristaPrinter: string;
  };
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
