"use client";

import { Fragment, useCallback, useEffect, useState } from "react";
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
              <option value="EDC">EDC</option>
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

      {/* Orders Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">Queue</th>
                <th className="px-4 py-3">Order #</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Date & Time</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Payment</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-center">Items</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && !data ? (
                [0, 1, 2, 3, 4].map((idx) => (
                  <tr key={idx}>
                    <td className="px-4 py-3.5">
                      <div className="h-6 w-12 animate-pulse rounded-lg bg-amber-100/80" />
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="h-4 w-32 animate-pulse rounded bg-slate-200" />
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="h-4 w-24 animate-pulse rounded bg-slate-100" />
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="h-4 w-28 animate-pulse rounded bg-slate-100" />
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="h-5 w-14 animate-pulse rounded-full bg-slate-100" />
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="h-5 w-12 animate-pulse rounded-full bg-slate-100" />
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="h-5 w-12 animate-pulse rounded-full bg-slate-100" />
                    </td>
                    <td className="px-4 py-3.5 text-center">
                      <div className="mx-auto h-4 w-6 animate-pulse rounded bg-slate-100" />
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="ml-auto h-4 w-20 animate-pulse rounded bg-slate-200" />
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="ml-auto h-7 w-20 animate-pulse rounded-lg bg-slate-100" />
                    </td>
                  </tr>
                ))
              ) : data?.orders.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-12 text-center text-sm text-slate-400">
                    No orders match your filters.
                  </td>
                </tr>
              ) : (
                data?.orders.map((order) => {
                  const expanded = expandedId === order.id;
                  return (
                    <Fragment key={order.id}>
                      <tr
                        onClick={() => setExpandedId(expanded ? null : order.id)}
                        className={`cursor-pointer transition hover:bg-slate-50/80 ${
                          expanded ? "bg-amber-50/30" : ""
                        }`}
                      >
                        <td className="whitespace-nowrap px-4 py-3.5">
                          <span className="rounded-lg bg-amber-100 px-2 py-1 text-[11px] font-extrabold text-amber-900">
                            {order.queueLabel}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs font-extrabold text-slate-900">
                          {order.orderNumber}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 font-medium text-slate-700">
                          {order.customerName || "Walk-in Guest"}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 text-slate-500">
                          {new Date(order.createdAt).toLocaleString()}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5">
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                            {order.orderType === "DINE_IN" ? "Dine-In" : "Take-Away"}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5">
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                            {order.paymentMethod}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5">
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
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 text-center font-semibold text-slate-600">
                          {order.items.length}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 text-right font-extrabold text-slate-900">
                          {formatMoney(order.totalAmount, currency)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 text-right">
                          <div className="inline-flex items-center justify-end gap-2">
                            {order.paymentStatus === "PAID" && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleViewOutputs(order.orderNumber);
                                }}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                              >
                                <Printer className="h-3 w-3" />
                                Bill / Note
                              </button>
                            )}
                            <span className="inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-400">
                              {expanded ? (
                                <ChevronUp className="h-4 w-4" />
                              ) : (
                                <ChevronDown className="h-4 w-4" />
                              )}
                            </span>
                          </div>
                        </td>
                      </tr>

                      {expanded && (
                        <tr className="bg-slate-50/70">
                          <td colSpan={10} className="px-5 py-4">
                            <div className="space-y-2">
                              {order.items.map((item) => (
                                <div
                                  key={item.id}
                                  className="flex items-start justify-between gap-3 rounded-xl border border-slate-100 bg-white px-3.5 py-2.5 text-xs"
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
                                <span>
                                  Draft: <strong className="font-mono">{order.draftCode}</strong>
                                </span>
                                {order.customerNotes && (
                                  <span className="ml-3 italic text-amber-800">
                                    Order Note: {order.customerNotes}
                                  </span>
                                )}
                              </div>
                              <div className="flex flex-wrap gap-3 font-medium">
                                <span>Subtotal: {formatMoney(order.subtotalAmount, currency)}</span>
                                <span>
                                  Service: {formatMoney(order.serviceChargeAmount, currency)}
                                </span>
                                <span>Tax: {formatMoney(order.taxAmount, currency)}</span>
                                <span className="font-extrabold text-slate-900">
                                  Total: {formatMoney(order.totalAmount, currency)}
                                </span>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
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
