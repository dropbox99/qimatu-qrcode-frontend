"use client";

import { CheckCircle2, Edit3, PlusCircle, QrCode, ShoppingBag, Utensils } from "lucide-react";
import type { DraftQrResponse } from "@/model/types";
import { formatBpsPercent, formatMoney } from "@/utils/common";

interface OrderQrTicketModalProps {
  ticket: DraftQrResponse;
  onEditOrder: () => void;
  onStartNewOrder: () => void;
}

export default function OrderQrTicketModal({
  ticket,
  onEditOrder,
  onStartNewOrder,
}: OrderQrTicketModalProps) {
  const { draft, qrDataUrl } = ticket;
  const isConverted = draft.status === "CONVERTED";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-3 sm:p-6">
      <div className="flex max-h-[95vh] w-full max-w-md flex-col overflow-hidden rounded-3xl bg-white shadow-2xl">
        {/* Top Banner */}
        <div className="bg-amber-700 px-6 py-4 text-center text-white">
          <div className="mx-auto mb-1 flex items-center justify-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-100">
            <QrCode className="h-4 w-4" />
            <span>Qimatu Order Ticket</span>
          </div>
          <h2 className="text-xl font-extrabold">
            {isConverted ? "Order Paid!" : "Show QR to Cashier"}
          </h2>
          <p className="mt-0.5 text-xs text-amber-100">
            {isConverted
              ? "This order has already been scanned and paid."
              : "Walk to the cashier counter to scan & pay via Cash or QRIS."}
          </p>
        </div>

        {/* Scrollable Ticket Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {/* QR Box */}
          <div className="flex flex-col items-center rounded-2xl border-2 border-dashed border-slate-200 bg-white p-4">
            {isConverted ? (
              <div className="flex flex-col items-center py-6 text-emerald-600">
                <CheckCircle2 className="h-16 w-16" />
                <p className="mt-2 text-sm font-bold">Already Paid at Cashier</p>
              </div>
            ) : (
              <>
                <img
                  src={qrDataUrl}
                  alt={`Order QR ${draft.code}`}
                  className="h-56 w-56 rounded-xl bg-white p-2 shadow-sm"
                />
                <p className="mt-2 text-[11px] font-medium text-slate-400">
                  Tip: Increase screen brightness for faster scanning
                </p>
              </>
            )}

            <div className="mt-3 rounded-xl bg-slate-900 px-5 py-2 text-center">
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
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                  {draft.customerName}
                </span>
              )}
            </div>
          </div>

          {/* Order Summary */}
          <div className="mt-5 space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Your Order ({draft.items.reduce((s, i) => s + i.quantity, 0)} items)
            </h3>
            <div className="divide-y divide-slate-100 rounded-2xl border border-slate-100 bg-slate-50 px-4 py-2">
              {draft.items.map((item, idx) => (
                <div key={`${item.menuItemId}-${idx}`} className="py-2.5">
                  <div className="flex items-start justify-between gap-2 text-sm">
                    <span className="font-semibold text-slate-900">
                      {item.quantity}x {item.name}
                    </span>
                    <span className="shrink-0 font-semibold text-slate-800">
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

            {draft.customerNotes && (
              <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">
                <strong>Order Note:</strong> {draft.customerNotes}
              </p>
            )}

            <div className="space-y-1 rounded-2xl border border-slate-100 bg-white px-4 py-3 text-sm">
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
                <span>Total to Pay</span>
                <span className="text-amber-700">
                  {formatMoney(draft.totalAmount, draft.currencyCode)}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Actions */}
        <div className="flex gap-2 border-t border-slate-100 bg-slate-50 px-5 py-4">
          {!isConverted && (
            <button
              type="button"
              onClick={onEditOrder}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100"
            >
              <Edit3 className="h-4 w-4" />
              Edit Order
            </button>
          )}
          <button
            type="button"
            onClick={onStartNewOrder}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
          >
            <PlusCircle className="h-4 w-4" />
            New Order
          </button>
        </div>
      </div>
    </div>
  );
}
