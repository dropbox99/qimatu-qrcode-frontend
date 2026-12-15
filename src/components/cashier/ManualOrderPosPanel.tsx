"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  ChefHat,
  Coffee,
  ImageIcon,
  Loader2,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  ShoppingCart,
  Trash2,
  Utensils,
} from "lucide-react";
import type { MenuCatalog, MenuItem, MenuStation, OrderType } from "@/model/types";
import { createDraftOrder, fetchMenuCatalog } from "@/services/api.service";
import { formatBpsPercent, formatMoney } from "@/utils/common";
import ModifierModal from "@/components/menu/ModifierModal";

interface ManualCartLine {
  lineKey: string;
  item: MenuItem;
  quantity: number;
  selectedOptionIds: string[];
  modifierLabels: string[];
  unitPrice: number;
  specialInstructions: string;
}

interface ManualOrderPosPanelProps {
  onDraftCreated: (draftCode: string) => void | Promise<void>;
}

export default function ManualOrderPosPanel({ onDraftCreated }: ManualOrderPosPanelProps) {
  const [catalog, setCatalog] = useState<MenuCatalog | null>(null);
  const [loadingMenu, setLoadingMenu] = useState(true);
  const [menuError, setMenuError] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState<string>("ALL");
  const [stationFilter, setStationFilter] = useState<"ALL" | MenuStation>("ALL");

  // Order cart state
  const [orderType, setOrderType] = useState<OrderType>("DINE_IN");
  const [customerName, setCustomerName] = useState("");
  const [customerNotes, setCustomerNotes] = useState("");
  const [cart, setCart] = useState<ManualCartLine[]>([]);
  const [modifierItem, setModifierItem] = useState<MenuItem | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoadingMenu(true);
    setMenuError(null);
    fetchMenuCatalog()
      .then((data) => {
        if (active) setCatalog(data);
      })
      .catch((err) => {
        if (active) {
          setMenuError(err instanceof Error ? err.message : "Failed to load menu catalog.");
        }
      })
      .finally(() => {
        if (active) setLoadingMenu(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const allItems = useMemo(() => {
    if (!catalog) return [];
    return catalog.categories.flatMap((cat) =>
      cat.items.map((item) => ({ ...item, categoryName: cat.name }))
    );
  }, [catalog]);

  const filteredItems = useMemo(() => {
    return allItems.filter((item) => {
      if (categoryId !== "ALL" && item.categoryId !== categoryId) return false;
      if (stationFilter !== "ALL" && item.station !== stationFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const hay = `${item.name} ${item.sku ?? ""} ${item.description ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allItems, categoryId, stationFilter, search]);

  function isItemOrderable(item: MenuItem): { ok: boolean; reason?: string } {
    if (!item.isAvailable) return { ok: false, reason: "Sold Out" };
    if (orderType === "DINE_IN" && !item.availableForDineIn) {
      return { ok: false, reason: "Take-Away Only" };
    }
    if (orderType === "TAKEAWAY" && !item.availableForTakeaway) {
      return { ok: false, reason: "Dine-In Only" };
    }
    return { ok: true };
  }

  function addItemToCart(
    item: MenuItem,
    selectedOptionIds: string[],
    quantity: number,
    specialInstructions: string
  ) {
    setSubmitError(null);
    const sortedOpts = [...selectedOptionIds].sort();
    const trimmedNote = specialInstructions.trim();
    const lineKey = `${item.id}::${sortedOpts.join(",")}::${trimmedNote}`;

    const allOptions = item.modifierGroups.flatMap((g) => g.options);
    const modifierLabels: string[] = [];
    let delta = 0;
    for (const optId of sortedOpts) {
      const found = allOptions.find((o) => o.id === optId);
      if (found) {
        modifierLabels.push(found.name);
        delta += found.priceDelta;
      }
    }
    const unitPrice = item.basePrice + delta;

    setCart((prev) => {
      const existing = prev.find((l) => l.lineKey === lineKey);
      if (existing) {
        return prev.map((l) =>
          l.lineKey === lineKey ? { ...l, quantity: Math.min(50, l.quantity + quantity) } : l
        );
      }
      return [
        ...prev,
        {
          lineKey,
          item,
          quantity,
          selectedOptionIds: sortedOpts,
          modifierLabels,
          unitPrice,
          specialInstructions: trimmedNote,
        },
      ];
    });
  }

  function handleSelectMenuItem(item: MenuItem) {
    const check = isItemOrderable(item);
    if (!check.ok) return;
    if (item.modifierGroups.length > 0) {
      setModifierItem(item);
    } else {
      addItemToCart(item, [], 1, "");
    }
  }

  function handleUpdateQty(lineKey: string, delta: number) {
    setCart((prev) =>
      prev
        .map((line) =>
          line.lineKey === lineKey
            ? { ...line, quantity: Math.min(50, line.quantity + delta) }
            : line
        )
        .filter((line) => line.quantity > 0)
    );
  }

  function handleRemoveLine(lineKey: string) {
    setCart((prev) => prev.filter((line) => line.lineKey !== lineKey));
  }

  function handleSwitchOrderType(nextType: OrderType) {
    setOrderType(nextType);
    setSubmitError(null);
    // Remove any cart items incompatible with the newly selected order type
    setCart((prev) =>
      prev.filter((line) =>
        nextType === "DINE_IN" ? line.item.availableForDineIn : line.item.availableForTakeaway
      )
    );
  }

  const currencyCode = catalog?.settings.currencyCode ?? "IDR";
  const serviceChargeBps = catalog?.settings.serviceChargeBps ?? 500;
  const taxRateBps = catalog?.settings.taxRateBps ?? 1000;

  const subtotalAmount = useMemo(
    () => cart.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0),
    [cart]
  );
  const serviceChargeAmount = Math.round((subtotalAmount * serviceChargeBps) / 10000);
  const taxAmount = Math.round(((subtotalAmount + serviceChargeAmount) * taxRateBps) / 10000);
  const totalAmount = subtotalAmount + serviceChargeAmount + taxAmount;
  const totalItemCount = cart.reduce((sum, l) => sum + l.quantity, 0);

  async function handleProceedToPayment() {
    if (cart.length === 0) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = await createDraftOrder({
        orderType,
        customerName: customerName.trim() || null,
        customerNotes: customerNotes.trim() || null,
        items: cart.map((line) => ({
          menuItemId: line.item.id,
          quantity: line.quantity,
          selectedOptionIds: line.selectedOptionIds,
          specialInstructions: line.specialInstructions || null,
        })),
      });
      setCart([]);
      setCustomerName("");
      setCustomerNotes("");
      await onDraftCreated(res.draft.code);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Failed to create order.");
    } finally {
      setSubmitting(false);
    }
  }

  if (loadingMenu) {
    return (
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="space-y-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-7">
          <div className="h-10 w-full animate-pulse rounded-xl bg-slate-100" />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-36 animate-pulse rounded-2xl bg-slate-100" />
            ))}
          </div>
        </div>
        <div className="h-96 animate-pulse rounded-3xl border border-slate-200 bg-white lg:col-span-5" />
      </div>
    );
  }

  if (menuError || !catalog) {
    return (
      <div className="rounded-3xl border border-rose-200 bg-rose-50 p-6 text-center text-sm font-semibold text-rose-700">
        {menuError || "Unable to load menu catalog."}
      </div>
    );
  }

  return (
    <>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: Menu Picker */}
        <section className="flex flex-col rounded-3xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-7">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[180px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search menu item or SKU..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs text-slate-900 focus:border-amber-600 focus:bg-white focus:outline-none"
              />
            </div>
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-bold">
              {(
                [
                  { id: "ALL", label: "All" },
                  { id: "KITCHEN", label: "Kitchen" },
                  { id: "BARISTA", label: "Barista" },
                ] as const
              ).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setStationFilter(st.id)}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 transition ${
                    stationFilter === st.id
                      ? st.id === "BARISTA"
                        ? "bg-sky-700 text-white"
                        : st.id === "KITCHEN"
                          ? "bg-orange-600 text-white"
                          : "bg-slate-900 text-white"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {st.id === "KITCHEN" && <ChefHat className="h-3 w-3" />}
                  {st.id === "BARISTA" && <Coffee className="h-3 w-3" />}
                  {st.label}
                </button>
              ))}
            </div>
          </div>

          {/* Category Pills */}
          <div className="mt-3 flex flex-wrap gap-1.5 border-b border-slate-100 pb-3">
            <button
              type="button"
              onClick={() => setCategoryId("ALL")}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                categoryId === "ALL"
                  ? "bg-amber-700 text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              All ({allItems.length})
            </button>
            {catalog.categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategoryId(cat.id)}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                  categoryId === cat.id
                    ? "bg-amber-700 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>

          {/* Menu Grid */}
          {filteredItems.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">
              No menu items match your filter.
            </div>
          ) : (
            <div className="mt-4 grid max-h-[62vh] grid-cols-1 gap-3 overflow-y-auto pr-1 sm:grid-cols-2">
              {filteredItems.map((item) => {
                const status = isItemOrderable(item);
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={!status.ok}
                    onClick={() => handleSelectMenuItem(item)}
                    className={`flex items-start gap-3 rounded-2xl border p-3 text-left transition ${
                      status.ok
                        ? "border-slate-200 bg-white hover:border-amber-400 hover:bg-amber-50/30 active:scale-[0.99]"
                        : "cursor-not-allowed border-slate-100 bg-slate-50 opacity-55"
                    }`}
                  >
                    {item.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={item.imageUrl}
                        alt={item.name}
                        className="h-14 w-14 shrink-0 rounded-xl border border-slate-100 object-cover"
                      />
                    ) : (
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-400">
                        <ImageIcon className="h-5 w-5" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-extrabold text-slate-900">{item.name}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-1">
                        <span
                          className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[9px] font-bold ${
                            item.station === "BARISTA"
                              ? "bg-sky-100 text-sky-800"
                              : "bg-orange-100 text-orange-800"
                          }`}
                        >
                          {item.station === "BARISTA" ? "Barista" : "Kitchen"}
                        </span>
                        {item.modifierGroups.length > 0 && (
                          <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[9px] font-semibold text-slate-500">
                            Customizable
                          </span>
                        )}
                        {item.activeDiscount && (
                          <span className="rounded-full bg-rose-100 px-1.5 py-0.5 text-[9px] font-bold text-rose-700">
                            {item.activeDiscount.discountType === "PERCENTAGE"
                              ? `${item.activeDiscount.discountValue}% OFF`
                              : `-${formatMoney(item.activeDiscount.discountAmount, currencyCode)}`}
                          </span>
                        )}
                        {!status.ok && (
                          <span className="rounded-full bg-rose-100 px-1.5 py-0.5 text-[9px] font-bold text-rose-700">
                            {status.reason}
                          </span>
                        )}
                      </div>
                      <div className="mt-1.5 flex items-baseline gap-1.5">
                        <p className="text-xs font-extrabold text-amber-800">
                          {formatMoney(item.basePrice, currencyCode)}
                        </p>
                        {item.activeDiscount && item.originalBasePrice && (
                          <span className="text-[10px] text-slate-400 line-through">
                            {formatMoney(item.originalBasePrice, currencyCode)}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Right: Current Manual Order Cart */}
        <section className="flex flex-col rounded-3xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <ShoppingCart className="h-4 w-4 text-amber-700" />
              <h2 className="text-sm font-extrabold text-slate-900">
                Walk-In Order ({totalItemCount})
              </h2>
            </div>
            {cart.length > 0 && (
              <button
                type="button"
                onClick={() => setCart([])}
                className="text-xs font-semibold text-rose-600 hover:underline"
              >
                Clear Cart
              </button>
            )}
          </div>

          {/* Dine-In / Take-Away Toggle */}
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => handleSwitchOrderType("DINE_IN")}
              className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-bold transition ${
                orderType === "DINE_IN"
                  ? "border-amber-600 bg-amber-50 text-amber-900"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              <Utensils className="h-3.5 w-3.5" />
              Dine-In
            </button>
            <button
              type="button"
              onClick={() => handleSwitchOrderType("TAKEAWAY")}
              className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-bold transition ${
                orderType === "TAKEAWAY"
                  ? "border-amber-600 bg-amber-50 text-amber-900"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              Take-Away
            </button>
          </div>

          {/* Optional Guest Name & Notes */}
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <input
              type="text"
              maxLength={80}
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Guest name (optional)"
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-amber-600 focus:outline-none"
            />
            <input
              type="text"
              maxLength={200}
              value={customerNotes}
              onChange={(e) => setCustomerNotes(e.target.value)}
              placeholder="Order note (optional)"
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-amber-600 focus:outline-none"
            />
          </div>

          {/* Cart Items */}
          <div className="mt-3 flex-1 divide-y divide-slate-100 overflow-y-auto rounded-2xl border border-slate-100 bg-slate-50/50 px-3 py-1">
            {cart.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">
                Tap menu items on the left to build the guest&apos;s order.
              </div>
            ) : (
              cart.map((line) => (
                <div key={line.lineKey} className="flex items-start justify-between gap-2 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-extrabold text-slate-900">{line.item.name}</p>
                    {line.modifierLabels.length > 0 && (
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {line.modifierLabels.join(", ")}
                      </p>
                    )}
                    {line.specialInstructions && (
                      <p className="mt-0.5 text-[11px] italic text-amber-800">
                        Note: {line.specialInstructions}
                      </p>
                    )}
                    <p className="mt-1 text-[11px] font-bold text-slate-700">
                      {formatMoney(line.unitPrice * line.quantity, currencyCode)}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleUpdateQty(line.lineKey, -1)}
                      className="rounded-lg border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-100"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <span className="w-6 text-center text-xs font-extrabold text-slate-900">
                      {line.quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleUpdateQty(line.lineKey, 1)}
                      className="rounded-lg border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-100"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveLine(line.lineKey)}
                      className="ml-1 rounded-lg p-1 text-rose-500 hover:bg-rose-50"
                      title="Remove"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Totals */}
          <div className="mt-3 space-y-1.5 rounded-2xl bg-slate-50 p-3.5 text-xs">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span className="font-semibold">{formatMoney(subtotalAmount, currencyCode)}</span>
            </div>
            {serviceChargeAmount > 0 && (
              <div className="flex justify-between text-slate-500">
                <span>Service ({formatBpsPercent(serviceChargeBps)})</span>
                <span>{formatMoney(serviceChargeAmount, currencyCode)}</span>
              </div>
            )}
            {taxAmount > 0 && (
              <div className="flex justify-between text-slate-500">
                <span>Tax ({formatBpsPercent(taxRateBps)})</span>
                <span>{formatMoney(taxAmount, currencyCode)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-extrabold text-slate-900">
              <span>Total</span>
              <span>{formatMoney(totalAmount, currencyCode)}</span>
            </div>
          </div>

          {submitError && (
            <div className="mt-3 flex items-center gap-2 rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{submitError}</span>
            </div>
          )}

          <button
            type="button"
            disabled={cart.length === 0 || submitting}
            onClick={handleProceedToPayment}
            className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-amber-700 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-amber-800 disabled:opacity-50"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Preparing Order...
              </>
            ) : (
              <>
                Proceed to Payment
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </section>
      </div>

      {modifierItem && (
        <ModifierModal
          item={modifierItem}
          currencyCode={currencyCode}
          onClose={() => setModifierItem(null)}
          onConfirm={(optionIds, qty, instructions) => {
            addItemToCart(modifierItem, optionIds, qty, instructions);
            setModifierItem(null);
          }}
        />
      )}
    </>
  );
}
