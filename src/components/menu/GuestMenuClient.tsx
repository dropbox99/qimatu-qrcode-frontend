"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Clock,
  Coffee,
  Minus,
  Plus,
  QrCode,
  ShoppingBag,
  SlidersHorizontal,
  Trash2,
  Utensils,
  X,
} from "lucide-react";
import type {
  CartEntry,
  DraftOrder,
  DraftQrResponse,
  MenuCatalog,
  MenuItem,
  OrderType,
} from "@/model/types";
import {
  cancelPublicDraft,
  createDraftOrder,
  fetchPublicDraft,
  updateDraftOrder,
} from "@/services/api.service";
import { buildCartKey, formatBpsPercent, formatMoney } from "@/utils/common";
import ModifierModal from "./ModifierModal";
import OrderQrTicketModal from "./OrderQrTicketModal";
import OrderThankYouView from "./OrderThankYouView";

const ACTIVE_DRAFT_KEY = "qimatu_active_draft_code";
const ORDER_QUERY_PARAM = "order";

function syncOrderCodeToUrl(code: string | null) {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  if (code) {
    url.searchParams.set(ORDER_QUERY_PARAM, code);
  } else {
    url.searchParams.delete(ORDER_QUERY_PARAM);
  }
  window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
}

function persistActiveDraftCode(code: string | null) {
  syncOrderCodeToUrl(code);
  try {
    if (code) {
      window.localStorage.setItem(ACTIVE_DRAFT_KEY, code);
    } else {
      window.localStorage.removeItem(ACTIVE_DRAFT_KEY);
    }
  } catch {
    // ignore storage errors (e.g. private browsing / wiped storage)
  }
}

function hydrateCartFromDraft(draft: DraftOrder, catalog: MenuCatalog): CartEntry[] {
  const itemMap = new Map<string, MenuItem>();
  for (const cat of catalog.categories) {
    for (const item of cat.items) {
      itemMap.set(item.id, item);
    }
  }

  const entries: CartEntry[] = [];
  for (const line of draft.items) {
    const menuItem = itemMap.get(line.menuItemId);
    if (!menuItem) continue;
    const optionIds = line.modifiers.map((m) => m.optionId);
    const optionLabels = line.modifiers.map((m) => m.optionName);
    const modifiersDelta = line.modifiers.reduce((sum, m) => sum + m.priceDelta, 0);
    const specialInstructions = line.specialInstructions ?? "";
    entries.push({
      key: buildCartKey(menuItem.id, optionIds, specialInstructions),
      item: menuItem,
      selectedOptionIds: optionIds,
      selectedOptionLabels: optionLabels,
      unitPrice: menuItem.basePrice + modifiersDelta,
      quantity: line.quantity,
      specialInstructions,
    });
  }
  return entries;
}

interface GuestMenuClientProps {
  catalog: MenuCatalog;
}

export default function GuestMenuClient({ catalog }: GuestMenuClientProps) {
  const { settings, categories } = catalog;

  const [orderType, setOrderType] = useState<OrderType>("DINE_IN");
  const [activeCategorySlug, setActiveCategorySlug] = useState<string>(
    categories[0]?.slug ?? ""
  );
  const [cart, setCart] = useState<CartEntry[]>([]);
  const [customizingItem, setCustomizingItem] = useState<MenuItem | null>(null);
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);

  const [customerName, setCustomerName] = useState("");
  const [customerNotes, setCustomerNotes] = useState("");

  const [activeDraftCode, setActiveDraftCode] = useState<string | null>(null);
  const [qrTicket, setQrTicket] = useState<DraftQrResponse | null>(null);
  const [lockedDraft, setLockedDraft] = useState<DraftOrder | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [cancellingDraft, setCancellingDraft] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const clearDraftAndCart = useCallback(() => {
    setActiveDraftCode(null);
    setQrTicket(null);
    setLockedDraft(null);
    setCart([]);
    setCustomerName("");
    setCustomerNotes("");
    setError(null);
    persistActiveDraftCode(null);
  }, []);

  const enterPostScanThankYou = useCallback((draft: DraftOrder) => {
    setLockedDraft(draft);
    setActiveDraftCode(draft.code);
    setQrTicket(null);
    setCartDrawerOpen(false);
    setCustomizingItem(null);
    setCart([]);
    setCustomerName("");
    setCustomerNotes("");
    setError(null);
    if (draft.status === "CONVERTED") {
      // Keep ?order= in the current tab URL, but clear localStorage so scanning the Entrance QR later opens a fresh menu
      syncOrderCodeToUrl(draft.code);
      try {
        window.localStorage.removeItem(ACTIVE_DRAFT_KEY);
      } catch {
        // ignore storage errors
      }
    } else {
      persistActiveDraftCode(draft.code);
    }
  }, []);

  // Restore active order from URL (?order=...) or localStorage if guest reloads or browser wipes storage
  useEffect(() => {
    let savedCode: string | null = null;
    try {
      savedCode = new URLSearchParams(window.location.search).get(ORDER_QUERY_PARAM);
      if (!savedCode) {
        savedCode = window.localStorage.getItem(ACTIVE_DRAFT_KEY);
      }
    } catch {
      // ignore storage errors
    }

    if (!savedCode) return;

    fetchPublicDraft(savedCode)
      .then((res) => {
        const { draft } = res;
        if (draft.status === "CONVERTED" || (draft.status === "PENDING" && draft.scannedAt)) {
          enterPostScanThankYou(draft);
        } else if (draft.status === "PENDING") {
          setActiveDraftCode(draft.code);
          setOrderType(draft.orderType);
          setCustomerName(draft.customerName ?? "");
          setCustomerNotes(draft.customerNotes ?? "");
          setCart(hydrateCartFromDraft(draft, catalog));
          setQrTicket(res);
          persistActiveDraftCode(draft.code);
        } else {
          persistActiveDraftCode(null);
        }
      })
      .catch(() => {
        persistActiveDraftCode(null);
      });
  }, [catalog, enterPostScanThankYou]);

  // Poll draft status while an active draft exists until payment is confirmed
  const isAlreadyPaid = lockedDraft?.status === "CONVERTED";

  useEffect(() => {
    if (!activeDraftCode || isAlreadyPaid) return;

    let stopped = false;
    let inFlight = false;

    const checkStatus = async () => {
      if (stopped || inFlight || document.hidden) return;
      inFlight = true;
      try {
        const res = await fetchPublicDraft(activeDraftCode);
        if (stopped) return;
        const { draft } = res;
        if (draft.status === "CONVERTED" || (draft.status === "PENDING" && draft.scannedAt)) {
          enterPostScanThankYou(draft);
        } else if (draft.status === "CANCELLED" || draft.status === "EXPIRED") {
          clearDraftAndCart();
        }
      } catch {
        // Ignore transient network errors while polling
      } finally {
        inFlight = false;
      }
    };

    const intervalId = window.setInterval(checkStatus, 2500);
    const onVisibilityChange = () => {
      if (!document.hidden) {
        void checkStatus();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      stopped = true;
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [activeDraftCode, isAlreadyPaid, clearDraftAndCart, enterPostScanThankYou]);

  // Lock background page scrolling while any modal or drawer is open
  // Only lock <html> (not <body>) so sticky headers stay pinned to the viewport
  const isAnyModalOpen = Boolean(customizingItem || cartDrawerOpen || qrTicket);
  useEffect(() => {
    if (!isAnyModalOpen) return;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = prevHtmlOverflow;
    };
  }, [isAnyModalOpen]);

  const totalCount = useMemo(
    () => cart.reduce((sum, entry) => sum + entry.quantity, 0),
    [cart]
  );

  const subtotalAmount = useMemo(
    () => cart.reduce((sum, entry) => sum + entry.unitPrice * entry.quantity, 0),
    [cart]
  );

  const serviceChargeAmount = useMemo(
    () => Math.round((subtotalAmount * settings.serviceChargeBps) / 10000),
    [subtotalAmount, settings.serviceChargeBps]
  );

  const taxAmount = useMemo(
    () => Math.round(((subtotalAmount + serviceChargeAmount) * settings.taxRateBps) / 10000),
    [subtotalAmount, serviceChargeAmount, settings.taxRateBps]
  );

  const estimatedTotal = subtotalAmount + serviceChargeAmount + taxAmount;

  function handleOrderTypeChange(nextType: OrderType) {
    if (nextType === orderType) return;
    setOrderType(nextType);
    setError(null);
    // Drop any items incompatible with the newly selected orderType
    setCart((prev) =>
      prev.filter((entry) =>
        nextType === "DINE_IN"
          ? entry.item.availableForDineIn
          : entry.item.availableForTakeaway
      )
    );
  }

  function addEntryToCart(
    item: MenuItem,
    optionIds: string[],
    qtyToAdd: number,
    specialInstructions = ""
  ) {
    const key = buildCartKey(item.id, optionIds, specialInstructions);
    const allOptions = item.modifierGroups.flatMap((g) => g.options);
    const chosen = optionIds
      .map((id) => allOptions.find((o) => o.id === id))
      .filter((o): o is NonNullable<typeof o> => Boolean(o));

    const modifiersDelta = chosen.reduce((sum, o) => sum + o.priceDelta, 0);
    const unitPrice = item.basePrice + modifiersDelta;
    const labels = chosen.map((o) => o.name);

    setCart((prev) => {
      const idx = prev.findIndex((e) => e.key === key);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + qtyToAdd };
        return next;
      }
      return [
        ...prev,
        {
          key,
          item,
          selectedOptionIds: [...optionIds],
          selectedOptionLabels: labels,
          unitPrice,
          quantity: qtyToAdd,
          specialInstructions,
        },
      ];
    });
  }

  function updateEntryQty(key: string, delta: number) {
    setCart((prev) =>
      prev
        .map((e) => (e.key === key ? { ...e, quantity: e.quantity + delta } : e))
        .filter((e) => e.quantity > 0)
    );
  }

  function handleQuickAdd(item: MenuItem) {
    setCustomizingItem(item);
  }

  async function handleGenerateOrderQr() {
    if (cart.length === 0) return;
    setSubmitting(true);
    setError(null);

    const payload = {
      orderType,
      customerName: customerName.trim() || null,
      customerNotes: customerNotes.trim() || null,
      items: cart.map((entry) => ({
        menuItemId: entry.item.id,
        quantity: entry.quantity,
        selectedOptionIds: entry.selectedOptionIds,
        specialInstructions: entry.specialInstructions || null,
      })),
    };

    try {
      let result: DraftQrResponse;
      if (activeDraftCode) {
        try {
          result = await updateDraftOrder(activeDraftCode, payload);
        } catch {
          // Check whether the draft was already scanned/paid at the cashier before creating a new one
          const existing = await fetchPublicDraft(activeDraftCode).catch(() => null);
          if (
            existing &&
            (existing.draft.status === "CONVERTED" ||
              (existing.draft.status === "PENDING" && existing.draft.scannedAt))
          ) {
            enterPostScanThankYou(existing.draft);
            return;
          }
          // Otherwise (expired or cancelled), create a fresh draft
          result = await createDraftOrder(payload);
        }
      } else {
        result = await createDraftOrder(payload);
      }

      setActiveDraftCode(result.draft.code);
      setQrTicket(result);
      setCartDrawerOpen(false);
      persistActiveDraftCode(result.draft.code);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate Order QR.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCancelOrder() {
    if (cancellingDraft) return;
    setCancellingDraft(true);
    try {
      if (activeDraftCode && qrTicket?.draft.status === "PENDING") {
        await cancelPublicDraft(activeDraftCode).catch(() => {});
      }
    } finally {
      setCancellingDraft(false);
      clearDraftAndCart();
    }
  }

  function handleEditOrderFromTicket() {
    setQrTicket(null);
    setCartDrawerOpen(true);
  }

  function scrollToCategory(slug: string) {
    setActiveCategorySlug(slug);
    const el = document.getElementById(`cat-${slug}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  // Once the cashier scans the guest's QR, close the menu & ticket and show the Thank You landing page
  if (lockedDraft) {
    return <OrderThankYouView cafeName={settings.cafeName} draft={lockedDraft} />;
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-28">
      {/* Top Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-700 text-white shadow-sm">
              <Coffee className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-extrabold leading-tight text-slate-900">
                {settings.cafeName}
              </h1>
              <p className="text-xs text-slate-500">
                Choose your menu · Get QR · Scan & pay at cashier
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {activeDraftCode && !qrTicket && (
              <button
                type="button"
                onClick={() => {
                  fetchPublicDraft(activeDraftCode)
                    .then((res) => {
                      if (
                        res.draft.status === "CONVERTED" ||
                        (res.draft.status === "PENDING" && res.draft.scannedAt)
                      ) {
                        enterPostScanThankYou(res.draft);
                      } else if (res.draft.status === "PENDING") {
                        setQrTicket(res);
                      } else {
                        clearDraftAndCart();
                      }
                    })
                    .catch(() => clearDraftAndCart());
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-100 px-3 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-200"
              >
                <QrCode className="h-3.5 w-3.5" />
                My QR
              </button>
            )}
          </div>
        </div>

        {/* Order Type Selector + Category Pills */}
        <div className="mx-auto max-w-4xl space-y-2.5 px-4 pb-3">
          <div className="grid grid-cols-2 gap-2 rounded-2xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => handleOrderTypeChange("DINE_IN")}
              className={`flex items-center justify-center gap-2 rounded-xl py-2 text-sm font-bold transition ${orderType === "DINE_IN"
                  ? "bg-white text-amber-800 shadow-sm"
                  : "text-slate-500 hover:text-slate-700"
                }`}
            >
              <Utensils className="h-4 w-4" />
              Dine-In
            </button>
            <button
              type="button"
              onClick={() => handleOrderTypeChange("TAKEAWAY")}
              className={`flex items-center justify-center gap-2 rounded-xl py-2 text-sm font-bold transition ${orderType === "TAKEAWAY"
                  ? "bg-white text-amber-800 shadow-sm"
                  : "text-slate-500 hover:text-slate-700"
                }`}
            >
              <ShoppingBag className="h-4 w-4" />
              Take-Away
            </button>
          </div>

          <div className="flex gap-2 overflow-x-auto pb-0.5">
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => scrollToCategory(cat.slug)}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${activeCategorySlug === cat.slug
                    ? "bg-slate-900 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* Menu Sections */}
      <main className="mx-auto max-w-4xl space-y-8 px-4 pt-6">
        {categories.map((cat) => (
          <section key={cat.id} id={`cat-${cat.slug}`} className="scroll-mt-40">
            <div className="mb-3">
              <h2 className="text-lg font-extrabold text-slate-900">{cat.name}</h2>
              {cat.description && (
                <p className="text-xs text-slate-500">{cat.description}</p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {cat.items.map((item) => {
                const modeAllowed =
                  orderType === "DINE_IN"
                    ? item.availableForDineIn
                    : item.availableForTakeaway;
                const canOrder = item.isAvailable && modeAllowed;
                const itemCountInCart = cart
                  .filter((e) => e.item.id === item.id)
                  .reduce((sum, e) => sum + e.quantity, 0);

                return (
                  <div
                    key={item.id}
                    onClick={() => canOrder && setCustomizingItem(item)}
                    className={`flex flex-col justify-between rounded-2xl border bg-white p-4 shadow-sm transition ${canOrder
                        ? "cursor-pointer border-slate-200 hover:border-amber-300"
                        : "border-slate-100 opacity-60"
                      }`}
                  >
                    <div className="flex items-start gap-3">
                      {item.imageUrl && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={item.imageUrl}
                          alt={item.name}
                          className="h-16 w-16 shrink-0 rounded-xl border border-slate-100 object-cover"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-bold text-slate-900">{item.name}</h3>
                          {itemCountInCart > 0 && (
                            <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800">
                              {itemCountInCart}x
                            </span>
                          )}
                        </div>
                        {item.description && (
                          <p className="mt-1 text-xs leading-relaxed text-slate-500">
                            {item.description}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-baseline gap-1.5">
                          <p className="text-sm font-extrabold text-amber-700">
                            {formatMoney(item.basePrice, settings.currencyCode)}
                          </p>
                          {item.activeDiscount && item.originalBasePrice && (
                            <span className="text-xs font-medium text-slate-400 line-through">
                              {formatMoney(item.originalBasePrice, settings.currencyCode)}
                            </span>
                          )}
                        </div>
                        {item.activeDiscount && (
                          <span className="mt-1 inline-block rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                            {item.activeDiscount.name} ·{" "}
                            {item.activeDiscount.discountType === "PERCENTAGE"
                              ? `${item.activeDiscount.discountValue}% OFF`
                              : `${formatMoney(item.activeDiscount.discountAmount, settings.currencyCode)} OFF`}
                          </span>
                        )}
                        <div className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-400">
                          <span className="inline-flex items-center gap-0.5">
                            <Clock className="h-3 w-3" /> {item.prepTimeMinutes}m
                          </span>
                          {!item.availableForTakeaway && (
                            <span className="rounded bg-amber-50 px-1.5 py-0.5 font-medium text-amber-700">
                              Dine-in only
                            </span>
                          )}
                        </div>
                      </div>

                      {canOrder ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleQuickAdd(item);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-amber-700 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-amber-800"
                        >
                          {item.modifierGroups.length > 0 ? (
                            <>
                              <SlidersHorizontal className="h-3.5 w-3.5" />
                              Customize
                            </>
                          ) : (
                            <>
                              <Plus className="h-3.5 w-3.5" />
                              Add
                            </>
                          )}
                        </button>
                      ) : (
                        <span className="rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-500">
                          {!item.isAvailable ? "Sold Out" : "Dine-In Only"}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </main>

      {/* Sticky Bottom Cart Bar */}
      {totalCount > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 p-3 backdrop-blur">
          <div className="mx-auto max-w-4xl">
            <button
              type="button"
              onClick={() => setCartDrawerOpen(true)}
              className="flex w-full items-center justify-between gap-4 rounded-2xl bg-amber-700 px-4 py-3.5 text-white shadow-lg transition hover:bg-amber-800 sm:px-5"
            >
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/20 text-sm font-extrabold">
                  {totalCount}
                </span>
                <div className="min-w-0 text-left">
                  <p className="truncate text-[13px] font-bold leading-tight sm:text-sm">
                    Review Order & Generate QR
                  </p>
                  <p className="truncate text-[11px] text-amber-100">
                    {orderType === "DINE_IN" ? "Dine-In" : "Take-Away"} · Est. incl. tax & service
                  </p>
                </div>
              </div>
              <span className="shrink-0 whitespace-nowrap text-sm font-extrabold sm:text-base">
                {formatMoney(estimatedTotal, settings.currencyCode)}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Cart Review Drawer */}
      {cartDrawerOpen && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-slate-900/50 sm:items-center sm:p-4">
          <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900">Your Order</h2>
                <p className="text-xs text-slate-500">
                  {orderType === "DINE_IN" ? "Dine-In" : "Take-Away"} · Double-check before generating QR
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCartDrawerOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
              {cart.length === 0 ? (
                <p className="py-10 text-center text-sm text-slate-400">Your order is empty.</p>
              ) : (
                <>
                  <div className="divide-y divide-slate-100 rounded-2xl border border-slate-100 bg-slate-50 px-4">
                    {cart.map((entry) => (
                      <div key={entry.key} className="flex items-start justify-between gap-3 py-3">
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-bold text-slate-900">{entry.item.name}</p>
                          {entry.selectedOptionLabels.length > 0 && (
                            <p className="mt-0.5 text-xs text-slate-500">
                              {entry.selectedOptionLabels.join(" · ")}
                            </p>
                          )}
                          {entry.specialInstructions && (
                            <p className="mt-0.5 text-xs italic text-amber-700">
                              Note: {entry.specialInstructions}
                            </p>
                          )}
                          <p className="mt-1 text-xs font-semibold text-amber-700">
                            {formatMoney(entry.unitPrice * entry.quantity, settings.currencyCode)}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-1.5 py-1">
                          <button
                            type="button"
                            onClick={() => updateEntryQty(entry.key, -1)}
                            className="rounded-lg p-1 text-slate-600 hover:bg-slate-100"
                          >
                            {entry.quantity === 1 ? (
                              <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                            ) : (
                              <Minus className="h-3.5 w-3.5" />
                            )}
                          </button>
                          <span className="w-6 text-center text-xs font-bold text-slate-900">
                            {entry.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateEntryQty(entry.key, 1)}
                            className="rounded-lg p-1 text-slate-600 hover:bg-slate-100"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Guest Name & Notes */}
                  <div className="grid grid-cols-1 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700">
                        Your Name <span className="font-normal text-slate-400">(optional, for calling order)</span>
                      </label>
                      <input
                        type="text"
                        maxLength={80}
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder="e.g. Andre"
                        className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700">
                        Order Notes <span className="font-normal text-slate-400">(optional)</span>
                      </label>
                      <input
                        type="text"
                        maxLength={300}
                        value={customerNotes}
                        onChange={(e) => setCustomerNotes(e.target.value)}
                        placeholder="e.g. Extra napkins, straw..."
                        className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Totals */}
                  <div className="space-y-1 rounded-2xl border border-slate-100 bg-white px-4 py-3 text-sm">
                    <div className="flex justify-between text-slate-600">
                      <span>Subtotal</span>
                      <span>{formatMoney(subtotalAmount, settings.currencyCode)}</span>
                    </div>
                    {serviceChargeAmount > 0 && (
                      <div className="flex justify-between text-slate-600">
                        <span>Service ({formatBpsPercent(settings.serviceChargeBps)})</span>
                        <span>{formatMoney(serviceChargeAmount, settings.currencyCode)}</span>
                      </div>
                    )}
                    {taxAmount > 0 && (
                      <div className="flex justify-between text-slate-600">
                        <span>Tax ({formatBpsPercent(settings.taxRateBps)})</span>
                        <span>{formatMoney(taxAmount, settings.currencyCode)}</span>
                      </div>
                    )}
                    <div className="flex justify-between border-t border-slate-100 pt-2 text-base font-extrabold text-slate-900">
                      <span>Total</span>
                      <span className="text-amber-700">
                        {formatMoney(estimatedTotal, settings.currencyCode)}
                      </span>
                    </div>
                  </div>
                </>
              )}

              {error && (
                <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                  {error}
                </p>
              )}
            </div>

            <div className="border-t border-slate-100 bg-slate-50 px-5 py-4">
              <button
                type="button"
                disabled={cart.length === 0 || submitting}
                onClick={handleGenerateOrderQr}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-amber-700 px-4 py-3.5 text-sm font-extrabold text-white shadow-sm transition hover:bg-amber-800 disabled:opacity-50"
              >
                <QrCode className="h-5 w-5" />
                {submitting
                  ? "Generating Order QR..."
                  : activeDraftCode
                    ? "Update & Show Order QR"
                    : "Order & Generate QR"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modifier Modal */}
      {customizingItem && (
        <ModifierModal
          item={customizingItem}
          currencyCode={settings.currencyCode}
          onClose={() => setCustomizingItem(null)}
          onConfirm={(optionIds, qty, instructions) => {
            addEntryToCart(customizingItem, optionIds, qty, instructions);
            setCustomizingItem(null);
          }}
        />
      )}

      {/* Order QR Ticket Modal */}
      {qrTicket && (
        <OrderQrTicketModal
          ticket={qrTicket}
          cancelling={cancellingDraft}
          onEditOrder={handleEditOrderFromTicket}
          onClose={() => setQrTicket(null)}
          onCancelOrder={handleCancelOrder}
        />
      )}
    </div>
  );
}
