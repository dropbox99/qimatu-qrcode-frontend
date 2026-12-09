"use client";

import { useEffect, useRef, useState } from "react";
import { CheckCircle2, ChefHat, Printer, Receipt, X } from "lucide-react";
import type { DualOrderOutputs } from "@/model/types";
import { triggerEscPosPrint } from "@/services/api.service";
import { formatBpsPercent, formatMoney, formatTimeShort } from "@/utils/common";

interface DualOutputPrintModalProps {
  outputs: DualOrderOutputs;
  onClose: () => void;
  readOnly?: boolean;
}

type PrintTarget = "BOTH" | "BILL" | "KITCHEN";

export default function DualOutputPrintModal({
  outputs,
  onClose,
  readOnly = false,
}: DualOutputPrintModalProps) {
  const { bill, kitchenNote } = outputs;
  const [printTarget, setPrintTarget] = useState<PrintTarget>("BOTH");
  const [escPosStatus, setEscPosStatus] = useState<string | null>(null);
  const [sendingEscPos, setSendingEscPos] = useState(false);
  const [closing, setClosing] = useState(false);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

  function requestClose() {
    if (closing) return;
    setClosing(true);
    closeTimerRef.current = setTimeout(() => {
      onClose();
    }, 200);
  }

  function handleBrowserPrint(target: PrintTarget) {
    setPrintTarget(target);
    // Allow React to flush printTarget className before invoking print dialog
    setTimeout(() => {
      window.print();
    }, 60);
  }

  async function handleEscPosPrint(target: "CUSTOMER_BILL" | "KITCHEN_NOTE" | "BOTH") {
    setSendingEscPos(true);
    setEscPosStatus(null);
    try {
      const res = await triggerEscPosPrint(bill.orderNumber, target);
      const { cashierPrinter, kitchenPrinter } = res.printerStatus;
      if (cashierPrinter === "not_configured" && kitchenPrinter === "not_configured") {
        setEscPosStatus("Network ESC/POS printers not configured — use Browser Print buttons.");
      } else {
        setEscPosStatus(`Cashier: ${cashierPrinter} · Kitchen: ${kitchenPrinter}`);
      }
    } catch (err) {
      setEscPosStatus(err instanceof Error ? err.message : "Failed to send to printer.");
    } finally {
      setSendingEscPos(false);
    }
  }

  return (
    <div
      onClick={requestClose}
      className={`${
        closing ? "animate-modal-backdrop-out" : "animate-modal-backdrop"
      } print-container fixed inset-0 z-50 !mt-0 flex items-center justify-center bg-slate-950/70 p-3 sm:p-6`}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`${
          closing ? "animate-modal-fade-out" : "animate-modal-fade-in"
        } print-container flex max-h-[94vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl`}
      >
        {/* Header */}
        <div className="no-print flex items-center justify-between border-b border-slate-200 bg-emerald-600 px-6 py-4 text-white">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="h-7 w-7 shrink-0" />
            <div>
              <h2 className="text-lg font-extrabold">
                Payment Confirmed — Queue {bill.queueLabel}
              </h2>
              <p className="text-xs text-emerald-100">
                Order {bill.orderNumber} split into Customer Bill &amp; Kitchen Prep Note
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={requestClose}
            className="rounded-xl bg-white/15 p-2 text-white hover:bg-white/25"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Action Toolbar */}
        {!readOnly && (
          <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-6 py-3">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handleBrowserPrint("BOTH")}
                className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-slate-800"
              >
                <Printer className="h-4 w-4" />
                Print Both (Bill + Kitchen)
              </button>
              <button
                type="button"
                onClick={() => handleBrowserPrint("BILL")}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100"
              >
                <Receipt className="h-4 w-4" />
                Print Bill Only
              </button>
              <button
                type="button"
                onClick={() => handleBrowserPrint("KITCHEN")}
                className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-300 bg-indigo-50 px-3.5 py-2 text-xs font-bold text-indigo-900 hover:bg-indigo-100"
              >
                <ChefHat className="h-4 w-4" />
                Print Kitchen Note Only
              </button>
            </div>

            <button
              type="button"
              disabled={sendingEscPos}
              onClick={() => handleEscPosPrint("BOTH")}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-50"
            >
              {sendingEscPos ? "Sending..." : "Send ESC/POS"}
            </button>
          </div>
        )}

        {escPosStatus && (
          <div className="no-print border-b border-slate-200 bg-amber-50 px-6 py-2 text-xs font-medium text-amber-900">
            {escPosStatus}
          </div>
        )}

        {/* Dual Ticket Preview + Print Area */}
        <div className="print-container flex-1 overflow-y-auto bg-slate-100 p-6">
          <div className="print-container grid grid-cols-1 gap-6 md:grid-cols-2">
            {/* OUTPUT 1: CUSTOMER BILL */}
            <div
              className={`print-ticket ${
                printTarget === "KITCHEN" ? "no-print" : ""
              } ${printTarget === "BOTH" ? "print-page-break" : ""} mx-auto w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 font-mono text-xs text-slate-900 shadow-sm`}
            >
              <div className="no-print mb-3 flex items-center justify-between border-b border-slate-100 pb-2 font-sans">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-800">
                  <Receipt className="h-4 w-4" /> Output 1: Customer Bill
                </span>
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                  PAID / LUNAS
                </span>
              </div>

              <div className="text-center">
                <p className="text-sm font-extrabold uppercase">{bill.cafeName}</p>
                {bill.address && <p className="mt-0.5 text-[11px] text-slate-600">{bill.address}</p>}
                {bill.phone && <p className="text-[11px] text-slate-600">{bill.phone}</p>}
                <p className="my-2 border-y border-dashed border-slate-300 py-1 font-bold">
                  STRUK PEMBAYARAN · {bill.queueLabel}
                </p>
              </div>

              <div className="space-y-0.5 text-[11px]">
                <div className="flex justify-between">
                  <span>Order:</span>
                  <span className="font-bold">{bill.orderNumber}</span>
                </div>
                <div className="flex justify-between">
                  <span>Type:</span>
                  <span className="font-bold">
                    {bill.orderType === "DINE_IN" ? "DINE-IN" : "TAKE-AWAY"}
                  </span>
                </div>
                {bill.customerName && (
                  <div className="flex justify-between">
                    <span>Guest:</span>
                    <span className="font-bold">{bill.customerName}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>Time:</span>
                  <span>{formatTimeShort(bill.paidAt)}</span>
                </div>
              </div>

              <div className="my-3 border-t border-dashed border-slate-300 pt-2">
                {bill.items.map((item, idx) => (
                  <div key={idx} className="mb-2">
                    <div className="flex items-start justify-between gap-3 font-bold">
                      <span>
                        {item.quantity}x {item.name}
                      </span>
                      <span className="shrink-0 whitespace-nowrap">
                        {formatMoney(item.lineTotal, bill.currencyCode)}
                      </span>
                    </div>
                    {item.modifiers.map((m, mi) => (
                      <div key={mi} className="flex items-start justify-between gap-2 pl-3 text-[11px] text-slate-600">
                        <span>+ {m.optionName}</span>
                        {m.priceDelta > 0 && (
                          <span className="shrink-0 whitespace-nowrap">
                            +{formatMoney(m.priceDelta * item.quantity, bill.currencyCode)}
                          </span>
                        )}
                      </div>
                    ))}
                    {item.specialInstructions && (
                      <p className="pl-3 text-[11px] italic text-slate-600">
                        Note: {item.specialInstructions}
                      </p>
                    )}
                  </div>
                ))}
              </div>

              <div className="space-y-1 border-t border-dashed border-slate-300 pt-2 text-[11px]">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span>{formatMoney(bill.subtotalAmount, bill.currencyCode)}</span>
                </div>
                {bill.serviceChargeAmount > 0 && (
                  <div className="flex justify-between">
                    <span>Service ({formatBpsPercent(bill.serviceChargeBps)})</span>
                    <span>{formatMoney(bill.serviceChargeAmount, bill.currencyCode)}</span>
                  </div>
                )}
                {bill.taxAmount > 0 && (
                  <div className="flex justify-between">
                    <span>Tax ({formatBpsPercent(bill.taxRateBps)})</span>
                    <span>{formatMoney(bill.taxAmount, bill.currencyCode)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-slate-300 pt-1 text-sm font-extrabold">
                  <span>TOTAL</span>
                  <span>{formatMoney(bill.totalAmount, bill.currencyCode)}</span>
                </div>
                <div className="flex justify-between pt-1">
                  <span>Payment</span>
                  <span className="font-bold">{bill.paymentMethod}</span>
                </div>
                {bill.paymentMethod === "CASH" && bill.cashReceivedAmount != null && (
                  <>
                    <div className="flex justify-between">
                      <span>Cash Received</span>
                      <span>{formatMoney(bill.cashReceivedAmount, bill.currencyCode)}</span>
                    </div>
                    <div className="flex justify-between font-bold">
                      <span>Change</span>
                      <span>{formatMoney(bill.changeAmount ?? 0, bill.currencyCode)}</span>
                    </div>
                  </>
                )}
              </div>

              {bill.footerText && (
                <p className="mt-3 whitespace-pre-line border-t border-dashed border-slate-300 pt-2 text-center text-[11px] text-slate-600">
                  {bill.footerText}
                </p>
              )}
            </div>

            {/* OUTPUT 2: KITCHEN PREP NOTE */}
            <div
              className={`print-ticket ${
                printTarget === "BILL" ? "no-print" : ""
              } mx-auto w-full max-w-sm rounded-2xl border-2 border-slate-900 bg-white p-5 font-mono text-xs text-slate-900 shadow-sm`}
            >
              <div className="no-print mb-3 flex items-center justify-between border-b border-slate-100 pb-2 font-sans">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-800">
                  <ChefHat className="h-4 w-4" /> Output 2: Kitchen Prep Note
                </span>
                <span className="rounded-full bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-white">
                  NO PRICES
                </span>
              </div>

              <div className="border-b-2 border-slate-900 pb-3 text-center">
                <p className="text-xs font-bold uppercase tracking-widest">KITCHEN ORDER NOTE</p>
                <p className="mt-1 text-3xl font-black tracking-tight">{kitchenNote.queueLabel}</p>
                <p className="mt-1 inline-block rounded bg-slate-900 px-3 py-0.5 text-xs font-extrabold text-white">
                  {kitchenNote.orderType === "DINE_IN" ? "DINE-IN" : "TAKE-AWAY"}
                </p>
              </div>

              <div className="my-2.5 space-y-0.5 border-b border-dashed border-slate-400 pb-2.5 text-[11px]">
                <div className="flex justify-between">
                  <span>Order:</span>
                  <span className="font-bold">{kitchenNote.orderNumber}</span>
                </div>
                {kitchenNote.customerName && (
                  <div className="flex justify-between">
                    <span>Guest:</span>
                    <span className="font-bold uppercase">{kitchenNote.customerName}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>Time:</span>
                  <span>{formatTimeShort(kitchenNote.paidAt)}</span>
                </div>
              </div>

              <div className="space-y-3 py-1">
                {kitchenNote.items.map((item, idx) => (
                  <div key={idx} className="border-b border-dotted border-slate-300 pb-2 last:border-b-0">
                    <p className="text-sm font-black leading-snug">
                      {item.quantity}x {item.name}
                    </p>
                    {item.modifiers.length > 0 && (
                      <ul className="mt-1 space-y-0.5 pl-4 text-xs font-semibold text-slate-800">
                        {item.modifiers.map((mod, mi) => (
                          <li key={mi}>+ {mod}</li>
                        ))}
                      </ul>
                    )}
                    {item.specialInstructions && (
                      <p className="mt-1 rounded bg-slate-100 px-2 py-1 text-xs font-bold text-slate-900">
                        * {item.specialInstructions}
                      </p>
                    )}
                  </div>
                ))}
              </div>

              {kitchenNote.customerNotes && (
                <div className="mt-2 rounded border border-slate-900 p-2 text-xs font-bold">
                  ORDER NOTE: {kitchenNote.customerNotes}
                </div>
              )}

              <div className="mt-3 flex justify-between border-t-2 border-slate-900 pt-2 text-xs font-extrabold">
                <span>TOTAL ITEMS</span>
                <span>{kitchenNote.totalItemCount}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        {!readOnly && (
          <div className="no-print flex justify-end border-t border-slate-200 bg-white px-6 py-3">
            <button
              type="button"
              onClick={requestClose}
              className="rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-700"
            >
              Done · Next Customer
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
