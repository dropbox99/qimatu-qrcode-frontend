"use client";

import {
  CheckCircle2,
  Clock,
  Coffee,
  ShoppingBag,
  Sparkles,
  Utensils,
} from "lucide-react";
import type { DraftOrder } from "@/model/types";
import { formatBpsPercent, formatMoney } from "@/utils/common";

interface OrderThankYouViewProps {
  cafeName: string;
  draft: DraftOrder;
}

export default function OrderThankYouView({ cafeName, draft }: OrderThankYouViewProps) {
  const isPaid = draft.status === "CONVERTED";
  const totalItems = draft.items.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-b from-amber-50/90 via-white to-emerald-50/40 px-4 py-8">
      <div className="w-full max-w-md overflow-hidden rounded-3xl border border-amber-100 bg-white shadow-xl">
        {/* Hero Header */}
        <div
          className={`relative px-6 pb-7 pt-8 text-center transition-colors ${
            isPaid
              ? "bg-gradient-to-br from-emerald-600 to-teal-700 text-white"
              : "bg-gradient-to-br from-amber-600 to-amber-800 text-white"
          }`}
        >
          {/* Decorative Icon Badge */}
          <div className="relative mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-full bg-white/15 ring-4 ring-white/25 backdrop-blur-sm">
            <Coffee className="h-10 w-10 text-white" />
            <span
              className={`absolute -bottom-1 -right-1 flex h-8 w-8 items-center justify-center rounded-full shadow-md ${
                isPaid ? "bg-white text-emerald-600" : "bg-amber-300 text-amber-950"
              }`}
            >
              {isPaid ? (
                <CheckCircle2 className="h-5 w-5" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
            </span>
          </div>

          {/* Status Pill */}
          <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-white backdrop-blur-sm">
            {isPaid ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5" />
                Payment Confirmed
              </>
            ) : (
              <>
                <Clock className="h-3.5 w-3.5" />
                Order Scanned at Cashier
              </>
            )}
          </div>

          <h1 className="text-2xl font-extrabold tracking-tight">Thank you for ordering!</h1>
          <p className="mx-auto mt-2 max-w-xs text-sm leading-relaxed text-white/90">
            {isPaid
              ? "Please wait a moment for your order to be prepared. We'll call you as soon as it's ready!"
              : "Your order is with the cashier. Please complete payment and wait a moment for your order to be prepared..."}
          </p>
        </div>

        {/* Order Ticket Summary */}
        <div className="px-5 py-5">
          {/* Order Code + Badges */}
          <div className="flex flex-col items-center rounded-2xl border border-slate-100 bg-slate-50 px-4 py-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              {cafeName} · Order Code
            </p>
            <div className="mt-1.5 rounded-xl bg-slate-900 px-5 py-1.5">
              <span className="font-mono text-2xl font-extrabold tracking-widest text-white">
                {draft.code}
              </span>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900">
                {draft.orderType === "DINE_IN" ? (
                  <>
                    <Utensils className="h-3.5 w-3.5" /> Dine-In
                  </>
                ) : (
                  <>
                    <ShoppingBag className="h-3.5 w-3.5" /> Take-Away
                  </>
                )}
              </span>
              {draft.customerName && (
                <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-700 ring-1 ring-slate-200">
                  {draft.customerName}
                </span>
              )}
            </div>
          </div>

          {/* Items List */}
          <div className="mt-4">
            <h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">
              Order Summary ({totalItems} {totalItems === 1 ? "item" : "items"})
            </h2>
            <div className="max-h-56 divide-y divide-slate-100 overflow-y-auto rounded-2xl border border-slate-100 bg-slate-50/70 px-4 py-1">
              {draft.items.map((item, idx) => (
                <div key={`${item.menuItemId}-${idx}`} className="py-2.5">
                  <div className="flex items-start justify-between gap-2 text-sm">
                    <span className="font-semibold text-slate-900">
                      {item.quantity}x {item.name}
                    </span>
                    <span className="shrink-0 font-semibold text-slate-700">
                      {formatMoney(item.lineTotal, draft.currencyCode)}
                    </span>
                  </div>
                  {item.modifiers.length > 0 && (
                    <p className="mt-0.5 text-xs text-slate-500">
                      {item.modifiers.map((m) => m.optionName).join(" · ")}
                    </p>
                  )}
                  {item.specialInstructions && (
                    <p className="mt-0.5 text-xs italic text-amber-700">
                      Note: {item.specialInstructions}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Totals */}
          <div className="mt-3 space-y-1 rounded-2xl border border-slate-100 bg-white px-4 py-3 text-sm">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span>{formatMoney(draft.subtotalAmount, draft.currencyCode)}</span>
            </div>
            {draft.serviceChargeAmount > 0 && (
              <div className="flex justify-between text-slate-600">
                <span>Service ({formatBpsPercent(draft.serviceChargeBps)})</span>
                <span>{formatMoney(draft.serviceChargeAmount, draft.currencyCode)}</span>
              </div>
            )}
            {draft.taxAmount > 0 && (
              <div className="flex justify-between text-slate-600">
                <span>Tax ({formatBpsPercent(draft.taxRateBps)})</span>
                <span>{formatMoney(draft.taxAmount, draft.currencyCode)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-slate-100 pt-2 text-base font-extrabold text-slate-900">
              <span>{isPaid ? "Total Paid" : "Total"}</span>
              <span className={isPaid ? "text-emerald-700" : "text-amber-700"}>
                {formatMoney(draft.totalAmount, draft.currencyCode)}
              </span>
            </div>
          </div>

          {/* Footer Status Note */}
          <p className="mt-5 text-center text-xs font-medium text-slate-400">
            {isPaid
              ? "Please have a seat — your order will be called when it's ready."
              : "Waiting for payment confirmation at the cashier..."}
          </p>
        </div>
      </div>
    </div>
  );
}
