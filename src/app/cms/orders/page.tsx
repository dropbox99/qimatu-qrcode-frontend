"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Printer,
  RefreshCw,
  Search,
} from "lucide-react";
import type { CmsOrdersResponse } from "@/model/cms.types";
import type { DualOrderOutputs, OrderType, PaymentMethod, PaymentStatus } from "@/model/types";
import { fetchCmsOrderOutputs, fetchCmsOrders } from "@/services/cms.service";
import { formatMoney } from "@/utils/common";
import DualOutputPrintModal from "@/components/cashier/DualOutputPrintModal";

export default function CmsOrdersPage() {
  const [search, setSearch] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus | "ALL">("ALL");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | "ALL">("ALL");
  const [orderType, setOrderType] = useState<OrderType | "ALL">("ALL");
  const [page, setPage] = useState(1);

  const [data, setData] = useState<CmsOrdersResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [activeOutputs, setActiveOutputs] = useState<DualOrderOutputs | null>(null);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchCmsOrders({
        from: from || undefined,
        to: to || undefined,
        paymentStatus,
        paymentMethod,
        orderType,
        search: search.trim() || undefined,
        page,
        limit: 20,
      });
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load orders.");
    } finally {
      setLoading(false);
    }
  }, [from, to, paymentStatus, paymentMethod, orderType, search, page]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  async function handleViewOutputs(orderNumber: string) {
    try {
      const outputs = await fetchCmsOrderOutputs(orderNumber);
      setActiveOutputs(outputs);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load receipt.");
    }
  }

  const currency = data?.currencyCode ?? "IDR";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Orders & History</h1>
          <p className="text-sm text-slate-500">
            Search, filter, inspect items, and reprint bills or kitchen notes
          </p>
        </div>
        <button
          type="button"
          onClick={loadOrders}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {/* Filters */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setPage(1);
                setSearch(e.target.value);
              }}
              placeholder="Order #, draft code, or customer..."
              className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-xs text-slate-900 focus:border-amber-600 focus:outline-none"
            />
          </div>
          <input
            type="date"
            value={from}
            onChange={(e) => {
              setPage(1);
              setFrom(e.target.value);
            }}
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800"
            title="From date"
          />
          <input
            type="date"
            value={to}
            onChange={(e) => {
              setPage(1);
              setTo(e.target.value);
            }}
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800"
            title="To date"
          />
          <select
            value={paymentStatus}
            onChange={(e) => {
              setPage(1);
              setPaymentStatus(e.target.value as PaymentStatus | "ALL");
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800"
          >
            <option value="ALL">All Statuses</option>
            <option value="PAID">Paid</option>
            <option value="PENDING">Pending</option>
            <option value="FAILED">Failed</option>
            <option value="EXPIRED">Expired</option>
          </select>
          <div className="flex gap-2">
            <select
              value={paymentMethod}
              onChange={(e) => {
                setPage(1);
                setPaymentMethod(e.target.value as PaymentMethod | "ALL");
              }}
              className="w-1/2 rounded-xl border border-slate-200 bg-white px-2 py-2 text-xs text-slate-800"
            >
              <option value="ALL">Pay: All</option>
              <option value="CASH">Cash</option>
              <option value="QRIS">QRIS</option>
            </select>
            <select
              value={orderType}
              onChange={(e) => {
                setPage(1);
                setOrderType(e.target.value as OrderType | "ALL");
              }}
              className="w-1/2 rounded-xl border border-slate-200 bg-white px-2 py-2 text-xs text-slate-800"
            >
              <option value="ALL">Type: All</option>
              <option value="DINE_IN">Dine-In</option>
              <option value="TAKEAWAY">Take-Away</option>
            </select>
          </div>
        </div>
      </section>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}

      {/* Summary Bar */}
      {loading && !data ? (
        <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-5 py-3">
          <div className="h-3.5 w-36 animate-pulse rounded bg-slate-200" />
          <div className="h-3.5 w-44 animate-pulse rounded bg-slate-200" />
        </div>
      ) : (
        data && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-5 py-3 text-xs">
            <span className="font-semibold text-slate-600">
              Showing <strong>{data.orders.length}</strong> of <strong>{data.totalCount}</strong>{" "}
              orders
            </span>
            <span className="font-bold text-emerald-700">
              Filtered Paid Revenue: {formatMoney(data.paidRevenue, currency)}
            </span>
          </div>
        )
      )}

      {/* Orders List */}
      <div className="space-y-3">
        {loading && !data ? (
          [0, 1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm"
            >
              <div className="flex items-center gap-3">
                <div className="h-7 w-12 animate-pulse rounded-xl bg-amber-100/80" />
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <div className="h-4 w-36 animate-pulse rounded bg-slate-200" />
                    <div className="h-4 w-12 animate-pulse rounded-full bg-slate-100" />
                    <div className="h-4 w-14 animate-pulse rounded-full bg-slate-100" />
                  </div>
                  <div className="h-3 w-52 animate-pulse rounded bg-slate-100" />
                </div>
              </div>
              <div className="flex items-center gap-3">
                <div className="h-4 w-20 animate-pulse rounded bg-slate-200" />
                <div className="h-8 w-20 animate-pulse rounded-lg bg-slate-100" />
              </div>
            </div>
          ))
        ) : data?.orders.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white py-12 text-center text-sm text-slate-400">
            No orders match your filters.
          </div>
        ) : (
          data?.orders.map((order) => {
            const expanded = expandedId === order.id;
            return (
              <div
                key={order.id}
                className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
              >
                <div
                  onClick={() => setExpandedId(expanded ? null : order.id)}
                  className="flex cursor-pointer flex-wrap items-center justify-between gap-3 px-5 py-4 hover:bg-slate-50/70"
                >
                  <div className="flex items-center gap-3">
                    <span className="rounded-xl bg-amber-100 px-2.5 py-1 text-xs font-extrabold text-amber-900">
                      {order.queueLabel}
                    </span>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-extrabold text-slate-900">
                          {order.orderNumber}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            order.paymentStatus === "PAID"
                              ? "bg-emerald-100 text-emerald-800"
                              : order.paymentStatus === "PENDING"
                                ? "bg-amber-100 text-amber-800"
                                : "bg-rose-100 text-rose-700"
                          }`}
                        >
                          {order.paymentStatus}
                        </span>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                          {order.paymentMethod}
                        </span>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                          {order.orderType === "DINE_IN" ? "Dine-In" : "Take-Away"}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {order.customerName || "Walk-in Guest"} ·{" "}
                        {new Date(order.createdAt).toLocaleString()} · {order.items.length} line(s)
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="text-sm font-extrabold text-slate-900">
                      {formatMoney(order.totalAmount, currency)}
                    </span>
                    {order.paymentStatus === "PAID" && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleViewOutputs(order.orderNumber);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        Bill / Note
                      </button>
                    )}
                    {expanded ? (
                      <ChevronUp className="h-4 w-4 text-slate-400" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-slate-400" />
                    )}
                  </div>
                </div>

                {expanded && (
                  <div className="border-t border-slate-100 bg-slate-50/60 px-5 py-4">
                    <div className="space-y-2">
                      {order.items.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-start justify-between gap-3 rounded-xl bg-white px-3.5 py-2.5 text-xs"
                        >
                          <div>
                            <p className="font-bold text-slate-900">
                              {item.quantity}× {item.name}
                            </p>
                            {item.modifiers.length > 0 && (
                              <p className="mt-0.5 text-[11px] text-slate-500">
                                {item.modifiers
                                  .map((m) =>
                                    m.priceDelta > 0
                                      ? `${m.optionName} (+${formatMoney(m.priceDelta, currency)})`
                                      : m.optionName
                                  )
                                  .join(", ")}
                              </p>
                            )}
                            {item.specialInstructions && (
                              <p className="mt-0.5 text-[11px] italic text-amber-800">
                                Note: {item.specialInstructions}
                              </p>
                            )}
                          </div>
                          <span className="shrink-0 font-bold text-slate-800">
                            {formatMoney(item.lineTotal, currency)}
                          </span>
                        </div>
                      ))}
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 text-xs text-slate-600">
                      <div>
                        <span>Draft: {order.draftCode}</span>
                        {order.customerNotes && (
                          <span className="ml-3 italic text-amber-800">
                            Order Note: {order.customerNotes}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-3 font-medium">
                        <span>Subtotal: {formatMoney(order.subtotalAmount, currency)}</span>
                        <span>Service: {formatMoney(order.serviceChargeAmount, currency)}</span>
                        <span>Tax: {formatMoney(order.taxAmount, currency)}</span>
                        <span className="font-extrabold text-slate-900">
                          Total: {formatMoney(order.totalAmount, currency)}
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Pagination */}
      {data && data.totalPages > 1 && (
        <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Previous
          </button>
          <span className="font-semibold text-slate-600">
            Page {data.page} of {data.totalPages}
          </span>
          <button
            type="button"
            disabled={page >= data.totalPages}
            onClick={() => setPage((p) => Math.min(data.totalPages, p + 1))}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            Next
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {activeOutputs && (
        <DualOutputPrintModal
          outputs={activeOutputs}
          readOnly
          onClose={() => setActiveOutputs(null)}
        />
      )}
    </div>
  );
}
