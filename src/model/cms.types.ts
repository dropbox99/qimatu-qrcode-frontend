import type {
  CafeSettings,
  DiscountScope,
  DiscountType,
  MenuStation,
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
  station: MenuStation;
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
  station: MenuStation;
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

export type CmsRole = string;

export interface ModulePermission {
  view: boolean;
  manage: boolean;
}

export interface RolePermissions {
  analytics: { view: boolean };
  orders: { view: boolean };
  menuKitchen: ModulePermission;
  menuBarista: ModulePermission;
  modifiersKitchen: ModulePermission;
  modifiersBarista: ModulePermission;
  discounts: ModulePermission;
  cashierPins: ModulePermission;
  settings: ModulePermission;
}

export type PermissionModule = keyof RolePermissions;

export interface CmsRoleRecord {
  role: string;
  displayName: string;
  description: string | null;
  isSystem: boolean;
  sortOrder: number;
  permissions: RolePermissions;
  userCount: number;
  createdAt: string;
  updatedAt: string;
}

export type RolePermissionsMap = Record<string, RolePermissions>;

export interface CmsAuthUser {
  id: string;
  username: string;
  fullName: string;
  role: CmsRole;
}

export interface CmsUser {
  id: string;
  username: string;
  fullName: string;
  role: CmsRole;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CashierPinRecord {
  id: string;
  label: string;
  pinLength: number;
  maskedPin: string;
  isActive: boolean;
  lastUsedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export type DiscountStatus = "ACTIVE" | "SCHEDULED" | "EXPIRED" | "INACTIVE";

export interface CmsDiscountRecord {
  id: string;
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
  status: DiscountStatus;
  createdAt: string;
  updatedAt: string;
}

export interface CmsSalesReportResponse {
  cafe: {
    cafeName: string;
    address: string | null;
    phone: string | null;
    currencyCode: string;
  };
  range: {
    from: string;
    to: string;
  };
  generatedAt: string;
  summary: {
    totalOrders: number;
    paidOrders: number;
    pendingOrders: number;
    failedOrders: number;
    grossSubtotal: number;
    serviceChargeTotal: number;
    taxTotal: number;
    netRevenue: number;
    avgOrderValue: number;
    totalItemsSold: number;
  };
  stationBreakdown: Array<{
    station: MenuStation;
    quantitySold: number;
    revenue: number;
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
  dailySummary: Array<{
    date: string;
    paidOrders: number;
    itemsSold: number;
    subtotal: number;
    serviceCharge: number;
    tax: number;
    totalRevenue: number;
  }>;
  itemSales: Array<{
    menuItemId: string;
    name: string;
    station: MenuStation;
    categoryName: string;
    quantitySold: number;
    revenue: number;
  }>;
  transactions: Array<{
    orderNumber: string;
    queueLabel: string;
    paidAt: string;
    customerName: string | null;
    orderType: OrderType;
    paymentMethod: PaymentMethod;
    itemCount: number;
    subtotalAmount: number;
    serviceChargeAmount: number;
    taxAmount: number;
    totalAmount: number;
  }>;
}

export interface CmsOrderArchiveRecord {
  id: string;
  fileName: string;
  periodStart: string;
  periodEnd: string;
  orderCount: number;
  itemCount: number;
  totalPaidRevenue: number;
  fileSizeBytes: number;
  triggerType: "SCHEDULED" | "MANUAL" | string;
  triggeredBy: string | null;
  createdAt: string;
}

export interface CmsOrderArchivesResponse {
  scheduler: {
    retentionMonths: number;
    intervalHours: number;
    cutoffDate: string;
    eligibleOrderCount: number;
    lastCheckAt: string | null;
    nextCheckAt: string | null;
    isRunning: boolean;
  };
  archives: CmsOrderArchiveRecord[];
}
