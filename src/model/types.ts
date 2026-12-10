export type OrderType = "DINE_IN" | "TAKEAWAY";
export type PaymentMethod = "CASH" | "QRIS";
export type PaymentStatus = "PENDING" | "PAID" | "FAILED" | "EXPIRED";
export type DraftStatus = "PENDING" | "CONVERTED" | "CANCELLED" | "EXPIRED";

export interface CafeSettings {
  id: number;
  cafeName: string;
  address: string | null;
  phone: string | null;
  currencyCode: string;
  taxRateBps: number;
  serviceChargeBps: number;
  receiptFooterText: string | null;
}

export interface ModifierOption {
  id: string;
  name: string;
  priceDelta: number;
  isDefault: boolean;
}

export interface ModifierGroup {
  id: string;
  name: string;
  selectionType: "SINGLE" | "MULTIPLE";
  isRequired: boolean;
  minSelections: number;
  maxSelections: number;
  options: ModifierOption[];
}

export interface MenuItem {
  id: string;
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
  modifierGroups: ModifierGroup[];
}

export interface MenuCategory {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  items: MenuItem[];
}

export interface MenuCatalog {
  settings: CafeSettings;
  categories: MenuCategory[];
}

export interface CartEntry {
  key: string;
  item: MenuItem;
  selectedOptionIds: string[];
  selectedOptionLabels: string[];
  unitPrice: number;
  quantity: number;
  specialInstructions: string;
}

export interface ModifierSnapshot {
  optionId: string;
  groupName: string;
  optionName: string;
  priceDelta: number;
}

export interface DraftOrderItem {
  menuItemId: string;
  name: string;
  unitBasePrice: number;
  quantity: number;
  modifiers: ModifierSnapshot[];
  lineTotal: number;
  specialInstructions: string | null;
}

export interface DraftOrder {
  id: string;
  code: string;
  orderType: OrderType;
  customerName: string | null;
  customerNotes: string | null;
  status: DraftStatus;
  currencyCode: string;
  taxRateBps: number;
  serviceChargeBps: number;
  subtotalAmount: number;
  serviceChargeAmount: number;
  taxAmount: number;
  totalAmount: number;
  expiresAt: string;
  scannedAt: string | null;
  createdAt: string;
  items: DraftOrderItem[];
}

export interface DraftQrResponse {
  draft: DraftOrder;
  qrSvg: string;
  qrDataUrl: string;
}

export interface OrderSummary {
  id: string;
  orderNumber: string;
  queueNumber: number;
  queueLabel: string;
  draftCode: string;
  orderType: OrderType;
  customerName: string | null;
  customerNotes: string | null;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  currencyCode: string;
  subtotalAmount: number;
  serviceChargeAmount: number;
  taxAmount: number;
  totalAmount: number;
  cashReceivedAmount: number | null;
  changeAmount: number | null;
  paidAt: string | null;
  createdAt: string;
}

export interface CustomerBillOutput {
  outputType: "CUSTOMER_BILL";
  cafeName: string;
  address: string | null;
  phone: string | null;
  currencyCode: string;
  orderNumber: string;
  queueNumber: number;
  queueLabel: string;
  draftCode: string;
  orderType: OrderType;
  customerName: string | null;
  customerNotes: string | null;
  paidAt: string;
  paymentMethod: PaymentMethod;
  subtotalAmount: number;
  serviceChargeBps: number;
  serviceChargeAmount: number;
  taxRateBps: number;
  taxAmount: number;
  totalAmount: number;
  cashReceivedAmount: number | null;
  changeAmount: number | null;
  items: Array<{
    name: string;
    quantity: number;
    unitBasePrice: number;
    lineTotal: number;
    modifiers: ModifierSnapshot[];
    specialInstructions: string | null;
  }>;
  footerText: string | null;
}

export interface KitchenNoteOutput {
  outputType: "KITCHEN_NOTE";
  cafeName: string;
  orderNumber: string;
  queueNumber: number;
  queueLabel: string;
  orderType: OrderType;
  customerName: string | null;
  customerNotes: string | null;
  paidAt: string;
  totalItemCount: number;
  items: Array<{
    name: string;
    quantity: number;
    modifiers: string[];
    specialInstructions: string | null;
  }>;
}

export interface DualOrderOutputs {
  bill: CustomerBillOutput;
  kitchenNote: KitchenNoteOutput;
}

export interface QrisChargeData {
  midtransOrderId: string;
  transactionId: string | null;
  qrString: string | null;
  qrUrl: string | null;
  qrSvg: string | null;
  amount: number;
  expiryTime: string | null;
  isSimulated: boolean;
}

export interface TodayPaidOrderRecord extends OrderSummary {
  itemCount: number;
  outputs: DualOrderOutputs;
}
