import type {
  CafeSettings,
  ModifierSnapshot,
  OrderType,
  PaymentMethod,
  PaymentStatus,
} from "./types";

export interface CmsCategory {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  sortOrder: number;
  isActive: boolean;
  itemCount: number;
  createdAt: string;
}

export interface CmsMenuItem {
  id: string;
  categoryId: string;
  categoryName: string;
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
  createdAt: string;
}

export interface CmsModifierOption {
  id: string;
  groupId: string;
  name: string;
  priceDelta: number;
  isDefault: boolean;
  isAvailable: boolean;
  sortOrder: number;
}

export interface CmsModifierGroup {
  id: string;
  name: string;
  selectionType: "SINGLE" | "MULTIPLE";
  isRequired: boolean;
  minSelections: number;
  maxSelections: number;
  attachedItemsCount: number;
  options: CmsModifierOption[];
  createdAt: string;
}

export interface CmsOrderItem {
  id: string;
  menuItemId: string;
  name: string;
  unitBasePrice: number;
  quantity: number;
  modifiers: ModifierSnapshot[];
  lineTotal: number;
  specialInstructions: string | null;
}

export interface CmsOrderRecord {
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
  subtotalAmount: number;
  serviceChargeAmount: number;
  taxAmount: number;
  totalAmount: number;
  cashReceivedAmount: number | null;
  changeAmount: number | null;
  paidAt: string | null;
  createdAt: string;
  items: CmsOrderItem[];
}

export interface CmsOrdersResponse {
  currencyCode: string;
  page: number;
  limit: number;
  totalCount: number;
  totalPages: number;
  paidRevenue: number;
  orders: CmsOrderRecord[];
}

export interface CmsSalesAnalyticsResponse {
  currencyCode: string;
  range: {
    from: string;
    to: string;
  };
  summary: {
    totalRevenue: number;
    subtotalRevenue: number;
    taxRevenue: number;
    serviceChargeRevenue: number;
    totalOrders: number;
    paidOrders: number;
    pendingOrders: number;
    failedOrders: number;
    avgOrderValue: number;
    totalItemsSold: number;
  };
  revenueSeries: Array<{
    date: string;
    revenue: number;
    orders: number;
    itemsSold: number;
  }>;
  hourlySeries: Array<{
    hour: number;
    label: string;
    revenue: number;
    orders: number;
  }>;
  paymentBreakdown: Array<{
    method: PaymentMethod;
    orders: number;
    revenue: number;
  }>;
  orderTypeBreakdown: Array<{
    orderType: OrderType;
    orders: number;
    revenue: number;
  }>;
  topItems: Array<{
    menuItemId: string;
    name: string;
    quantitySold: number;
    revenue: number;
  }>;
  categoryBreakdown: Array<{
    categoryName: string;
    quantitySold: number;
    revenue: number;
  }>;
  inquiryRows: Array<{
    orderNumber: string;
    queueLabel: string;
    orderType: OrderType;
    customerName: string | null;
    paymentMethod: PaymentMethod;
    itemCount: number;
    subtotalAmount: number;
    serviceChargeAmount: number;
    taxAmount: number;
    totalAmount: number;
    paidAt: string;
  }>;
}

export type CmsSettings = CafeSettings;
