"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Banknote,
  BarChart3,
  Download,
  QrCode,
  RefreshCw,
  ShoppingBag,
  TrendingUp,
  Utensils,
} from "lucide-react";
import type { CmsSalesAnalyticsResponse } from "@/model/cms.types";
import type { OrderType, PaymentMethod } from "@/model/types";
import { fetchCmsSalesAnalytics } from "@/services/cms.service";
import { formatMoney } from "@/utils/common";

function toDateInput(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function getDefaultRange(days: number): { from: string; to: string } {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (days - 1));
  return { from: toDateInput(start), to: toDateInput(now) };
}

export default function CmsSalesAnalyticsPage() {
  const initial = useMemo(() => getDefaultRange(30), []);
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | "ALL">("ALL");
  const [orderType, setOrderType] = useState<OrderType | "ALL">("ALL");

  const [data, setData] = useState<CmsSalesAnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hoveredDay, setHoveredDay] = useState<number | null>(null);
  const [hoveredHour, setHoveredHour] = useState<number | null>(null);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchCmsSalesAnalytics({ from, to, paymentMethod, orderType });
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load sales analytics.");
    } finally {
      setLoading(false);
    }
  }, [from, to, paymentMethod, orderType]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  function applyPreset(preset: "today" | "7d" | "30d" | "month") {
    const now = new Date();
    if (preset === "today") {
      const t = toDateInput(now);
      setFrom(t);
      setTo(t);
    } else if (preset === "7d") {
      const r = getDefaultRange(7);
      setFrom(r.from);
      setTo(r.to);
    } else if (preset === "30d") {
      const r = getDefaultRange(30);
      setFrom(r.from);
      setTo(r.to);
    } else {
      const first = new Date(now.getFullYear(), now.getMonth(), 1);
      setFrom(toDateInput(first));
      setTo(toDateInput(now));
    }
  }

  function handleExportCsv() {
    if (!data || data.inquiryRows.length === 0) return;
    const headers = [
      "Order Number",
      "Queue",
      "Paid At",
      "Order Type",
      "Customer",
      "Payment Method",
      "Items",
      "Subtotal",
      "Service Charge",
      "Tax",
      "Total",
    ];
    const rows = data.inquiryRows.map((r) => [
      r.orderNumber,
      r.queueLabel,
      new Date(r.paidAt).toLocaleString(),
      r.orderType,
      r.customerName ?? "",
      r.paymentMethod,
      String(r.itemCount),
      String(r.subtotalAmount),
      String(r.serviceChargeAmount),
      String(r.taxAmount),
      String(r.totalAmount),
    ]);
    const csv = [headers, ...rows]
      .map((line) => line.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `qimatu-sales-${from}-to-${to}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const currency = data?.currencyCode ?? "IDR";
  const maxDailyRevenue = useMemo(
    () => Math.max(1, ...(data?.revenueSeries.map((d) => d.revenue) ?? [0])),
    [data]
  );
  const maxHourlyRevenue = useMemo(
    () => Math.max(1, ...(data?.hourlySeries.map((h) => h.revenue) ?? [0])),
    [data]
  );
  const maxTopItemRev = useMemo(
    () => Math.max(1, ...(data?.topItems.map((i) => i.revenue) ?? [0])),
    [data]
  );
  const maxCategoryRev = useMemo(
    () => Math.max(1, ...(data?.categoryBreakdown.map((c) => c.revenue) ?? [0])),
    [data]
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Sales & Analytics</h1>
          <p className="text-sm text-slate-500">
            Revenue trends, peak hours, top-selling items, and exportable sales inquiry
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadAnalytics}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={!data || data.inquiryRows.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-700 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-amber-800 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Filters */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: "today", label: "Today" },
                { id: "7d", label: "7 Days" },
                { id: "30d", label: "30 Days" },
                { id: "month", label: "This Month" },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => applyPreset(p.id)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-amber-300 hover:bg-amber-50 hover:text-amber-900"
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-end gap-3 sm:ml-auto">
            <div>
              <label className="block text-[11px] font-semibold text-slate-500">From</label>
              <input
                type="date"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
                className="mt-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-800"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500">To</label>
              <input
                type="date"
                value={to}
                onChange={(e) => setTo(e.target.value)}
                className="mt-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-800"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500">Payment</label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod | "ALL")}
                className="mt-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800"
              >
                <option value="ALL">All Methods</option>
                <option value="CASH">Cash</option>
                <option value="QRIS">QRIS</option>
                <option value="EDC">EDC</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500">Order Type</label>
              <select
                value={orderType}
                onChange={(e) => setOrderType(e.target.value as OrderType | "ALL")}
                className="mt-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800"
              >
                <option value="ALL">All Types</option>
                <option value="DINE_IN">Dine-In</option>
                <option value="TAKEAWAY">Take-Away</option>
              </select>
            </div>
          </div>
        </div>
      </section>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}

      {loading && !data && (
        <div className="space-y-6">
          {/* KPI Skeleton */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <div className="h-3.5 w-28 animate-pulse rounded bg-slate-200" />
                  <div className="h-4 w-4 animate-pulse rounded bg-slate-100" />
                </div>
                <div className="mt-3 h-7 w-32 animate-pulse rounded-md bg-slate-200" />
                <div className="mt-2 h-3 w-40 animate-pulse rounded bg-slate-100" />
              </div>
            ))}
          </div>

          {/* Daily Revenue Chart Skeleton */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4 space-y-1.5">
              <div className="h-4 w-40 animate-pulse rounded bg-slate-200" />
              <div className="h-3 w-56 animate-pulse rounded bg-slate-100" />
            </div>
            <div className="flex h-52 items-end gap-2 border-b border-slate-200 pb-1 pt-4">
              {[35, 60, 45, 80, 50, 70, 90, 55, 65, 40, 75, 50].map((h, i) => (
                <div
                  key={i}
                  style={{ height: `${h}%` }}
                  className="flex-1 animate-pulse rounded-t-md bg-slate-200/80"
                />
              ))}
            </div>
          </div>

          {/* Peak Hours + Split Skeleton */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
              <div className="mb-4 h-4 w-36 animate-pulse rounded bg-slate-200" />
              <div className="flex h-40 items-end gap-1.5 border-b border-slate-200 pb-1">
                {[15, 25, 40, 65, 85, 70, 55, 45, 75, 90, 60, 30].map((h, i) => (
                  <div
                    key={i}
                    style={{ height: `${h}%` }}
                    className="flex-1 animate-pulse rounded-t bg-slate-200/70"
                  />
                ))}
              </div>
            </div>
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              {[0, 1].map((s) => (
                <div key={s} className="space-y-3">
                  <div className="h-4 w-28 animate-pulse rounded bg-slate-200" />
                  <div className="h-2 w-full animate-pulse rounded-full bg-slate-100" />
                  <div className="h-2 w-3/4 animate-pulse rounded-full bg-slate-100" />
                </div>
              ))}
            </div>
          </div>

          {/* Ledger Table Skeleton */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4 h-4 w-40 animate-pulse rounded bg-slate-200" />
            <div className="space-y-3">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-8 animate-pulse rounded-lg bg-slate-100" />
              ))}
            </div>
          </div>
        </div>
      )}

      {data && (
        <>
          {/* KPI Summary Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span>Total Paid Revenue</span>
                <TrendingUp className="h-4 w-4 text-emerald-600" />
              </div>
              <p className="mt-2 text-2xl font-extrabold text-slate-900">
                {formatMoney(data.summary.totalRevenue, currency)}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                Net {formatMoney(data.summary.subtotalRevenue, currency)} · Tax{" "}
                {formatMoney(data.summary.taxRevenue, currency)} · Svc{" "}
                {formatMoney(data.summary.serviceChargeRevenue, currency)}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span>Paid Orders</span>
                <BarChart3 className="h-4 w-4 text-amber-700" />
              </div>
              <p className="mt-2 text-2xl font-extrabold text-slate-900">
                {data.summary.paidOrders}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                {data.summary.pendingOrders} pending · {data.summary.failedOrders} failed/expired
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span>Average Order Value</span>
                <Banknote className="h-4 w-4 text-indigo-600" />
              </div>
              <p className="mt-2 text-2xl font-extrabold text-slate-900">
                {formatMoney(data.summary.avgOrderValue, currency)}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">Across paid orders in range</p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span>Total Items Sold</span>
                <ShoppingBag className="h-4 w-4 text-amber-600" />
              </div>
              <p className="mt-2 text-2xl font-extrabold text-slate-900">
                {data.summary.totalItemsSold}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                {data.summary.paidOrders > 0
                  ? `${(data.summary.totalItemsSold / data.summary.paidOrders).toFixed(1)} items / order`
                  : "No paid orders yet"}
              </p>
            </div>
          </div>

          {/* Daily Revenue Chart */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">Daily Revenue Trend</h2>
                <p className="text-xs text-slate-500">
                  {data.range.from} to {data.range.to} · Hover any bar for daily breakdown
                </p>
              </div>
              {hoveredDay !== null && data.revenueSeries[hoveredDay] && (
                <div className="rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white">
                  {data.revenueSeries[hoveredDay].date}:{" "}
                  {formatMoney(data.revenueSeries[hoveredDay].revenue, currency)} (
                  {data.revenueSeries[hoveredDay].orders} orders ·{" "}
                  {data.revenueSeries[hoveredDay].itemsSold} items)
                </div>
              )}
            </div>

            {data.revenueSeries.length === 0 ? (
              <p className="py-12 text-center text-sm text-slate-400">No data in range.</p>
            ) : (
              <div className="overflow-x-auto">
                <div className="min-w-[520px]">
                  <div className="flex h-52 items-end gap-1.5 border-b border-slate-200 pb-1 pt-4">
                    {data.revenueSeries.map((point, idx) => {
                      const heightPct =
                        point.revenue > 0 ? Math.max(4, (point.revenue / maxDailyRevenue) * 100) : 0;
                      const isHovered = hoveredDay === idx;
                      return (
                        <div
                          key={point.date}
                          onMouseEnter={() => setHoveredDay(idx)}
                          onMouseLeave={() => setHoveredDay(null)}
                          className="group relative flex h-full flex-1 flex-col items-center justify-end"
                        >
                          <div
                            style={{ height: `${heightPct}%` }}
                            className={`w-full max-w-[36px] rounded-t-md transition-all ${
                              point.revenue === 0
                                ? "h-[2px] bg-slate-100"
                                : isHovered
                                  ? "bg-amber-600"
                                  : "bg-amber-700/85 hover:bg-amber-600"
                            }`}
                          />
                        </div>
                      );
                    })}
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[10px] font-medium text-slate-400">
                    <span>{data.revenueSeries[0]?.date}</span>
                    {data.revenueSeries.length > 2 && (
                      <span>
                        {data.revenueSeries[Math.floor(data.revenueSeries.length / 2)]?.date}
                      </span>
                    )}
                    <span>{data.revenueSeries[data.revenueSeries.length - 1]?.date}</span>
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Hourly Sales + Payment/OrderType Breakdown */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {/* Hourly Peak Hours */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-extrabold text-slate-900">Peak Hours (24h)</h2>
                  <p className="text-xs text-slate-500">Revenue distribution by hour of day</p>
                </div>
                {hoveredHour !== null && data.hourlySeries[hoveredHour] && (
                  <div className="rounded-xl bg-slate-900 px-3 py-1 text-xs font-semibold text-white">
                    {data.hourlySeries[hoveredHour].label}:{" "}
                    {formatMoney(data.hourlySeries[hoveredHour].revenue, currency)} (
                    {data.hourlySeries[hoveredHour].orders} orders)
                  </div>
                )}
              </div>
              <div className="flex h-40 items-end gap-1 border-b border-slate-200 pb-1">
                {data.hourlySeries.map((h, idx) => {
                  const pct = h.revenue > 0 ? Math.max(5, (h.revenue / maxHourlyRevenue) * 100) : 0;
                  return (
                    <div
                      key={h.hour}
                      onMouseEnter={() => setHoveredHour(idx)}
                      onMouseLeave={() => setHoveredHour(null)}
                      className="flex h-full flex-1 flex-col items-center justify-end"
                    >
                      <div
                        style={{ height: `${pct}%` }}
                        className={`w-full rounded-t transition-all ${
                          h.revenue === 0
                            ? "h-[2px] bg-slate-100"
                            : hoveredHour === idx
                              ? "bg-indigo-600"
                              : "bg-indigo-500/80"
                        }`}
                      />
                    </div>
                  );
                })}
              </div>
              <div className="mt-2 flex justify-between text-[10px] font-medium text-slate-400">
                <span>00:00</span>
                <span>06:00</span>
                <span>12:00</span>
                <span>18:00</span>
                <span>23:00</span>
              </div>
            </section>

            {/* Split Cards */}
            <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div>
                <h2 className="text-sm font-extrabold text-slate-900">Payment Methods</h2>
                <div className="mt-3 space-y-2.5">
                  {data.paymentBreakdown.map((p) => {
                    const pct =
                      data.summary.totalRevenue > 0
                        ? Math.round((p.revenue / data.summary.totalRevenue) * 100)
                        : 0;
                    return (
                      <div key={p.method}>
                        <div className="flex items-center justify-between text-xs">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700">
                            {p.method === "CASH" ? (
                              <Banknote className="h-3.5 w-3.5 text-emerald-600" />
                            ) : (
                              <QrCode className="h-3.5 w-3.5 text-indigo-600" />
                            )}
                            {p.method} ({p.orders})
                          </span>
                          <span className="font-bold text-slate-900">
                            {formatMoney(p.revenue, currency)} ({pct}%)
                          </span>
                        </div>
                        <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100">
                          <div
                            style={{ width: `${pct}%` }}
                            className={`h-full rounded-full ${
                              p.method === "CASH" ? "bg-emerald-500" : "bg-indigo-500"
                            }`}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="border-t border-slate-100 pt-4">
                <h2 className="text-sm font-extrabold text-slate-900">Order Types</h2>
                <div className="mt-3 space-y-2.5">
                  {data.orderTypeBreakdown.map((t) => {
                    const pct =
                      data.summary.totalRevenue > 0
                        ? Math.round((t.revenue / data.summary.totalRevenue) * 100)
                        : 0;
                    return (
                      <div key={t.orderType}>
                        <div className="flex items-center justify-between text-xs">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700">
                            {t.orderType === "DINE_IN" ? (
                              <Utensils className="h-3.5 w-3.5 text-amber-700" />
                            ) : (
                              <ShoppingBag className="h-3.5 w-3.5 text-sky-600" />
                            )}
                            {t.orderType === "DINE_IN" ? "Dine-In" : "Take-Away"} ({t.orders})
                          </span>
                          <span className="font-bold text-slate-900">
                            {formatMoney(t.revenue, currency)} ({pct}%)
                          </span>
                        </div>
                        <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100">
                          <div
                            style={{ width: `${pct}%` }}
                            className={`h-full rounded-full ${
                              t.orderType === "DINE_IN" ? "bg-amber-600" : "bg-sky-500"
                            }`}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
          </div>

          {/* Top Items & Category Breakdown */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-base font-extrabold text-slate-900">Top Selling Menu Items</h2>
              <p className="text-xs text-slate-500">Ranked by paid revenue</p>
              {data.topItems.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-400">
                  No paid items in this period.
                </p>
              ) : (
                <div className="mt-4 space-y-3">
                  {data.topItems.map((item, idx) => {
                    const pct = Math.max(4, Math.round((item.revenue / maxTopItemRev) * 100));
                    return (
                      <div key={item.menuItemId}>
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="truncate font-semibold text-slate-800">
                            {idx + 1}. {item.name}
                          </span>
                          <span className="shrink-0 font-bold text-slate-900">
                            {item.quantitySold} sold · {formatMoney(item.revenue, currency)}
                          </span>
                        </div>
                        <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100">
                          <div
                            style={{ width: `${pct}%` }}
                            className="h-full rounded-full bg-amber-700"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-base font-extrabold text-slate-900">Sales by Category</h2>
              <p className="text-xs text-slate-500">Revenue and units per menu category</p>
              {data.categoryBreakdown.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-400">
                  No category sales in this period.
                </p>
              ) : (
                <div className="mt-4 space-y-3">
                  {data.categoryBreakdown.map((cat) => {
                    const pct = Math.max(4, Math.round((cat.revenue / maxCategoryRev) * 100));
                    return (
                      <div key={cat.categoryName}>
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-slate-800">{cat.categoryName}</span>
                          <span className="font-bold text-slate-900">
                            {cat.quantitySold} items · {formatMoney(cat.revenue, currency)}
                          </span>
                        </div>
                        <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100">
                          <div
                            style={{ width: `${pct}%` }}
                            className="h-full rounded-full bg-emerald-600"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          {/* Sales Inquiry Table */}
          <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-4">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">Sales Inquiry Ledger</h2>
                <p className="text-xs text-slate-500">
                  {data.inquiryRows.length} paid transactions matching your filter
                </p>
              </div>
              <button
                type="button"
                onClick={handleExportCsv}
                disabled={data.inquiryRows.length === 0}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                <Download className="h-3.5 w-3.5" />
                Download CSV
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Order</th>
                    <th className="px-4 py-3 font-semibold">Paid At</th>
                    <th className="px-4 py-3 font-semibold">Customer</th>
                    <th className="px-4 py-3 font-semibold">Type</th>
                    <th className="px-4 py-3 font-semibold">Method</th>
                    <th className="px-4 py-3 text-right font-semibold">Items</th>
                    <th className="px-4 py-3 text-right font-semibold">Subtotal</th>
                    <th className="px-4 py-3 text-right font-semibold">Svc + Tax</th>
                    <th className="px-4 py-3 text-right font-semibold">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.inquiryRows.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-10 text-center text-slate-400">
                        No paid transactions found for this filter.
                      </td>
                    </tr>
                  ) : (
                    data.inquiryRows.map((row) => (
                      <tr key={row.orderNumber} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-bold text-slate-900">
                          {row.orderNumber}{" "}
                          <span className="ml-1 text-[11px] font-medium text-amber-700">
                            {row.queueLabel}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                          {new Date(row.paidAt).toLocaleString()}
                        </td>
                        <td className="px-4 py-3 text-slate-700">{row.customerName || "Guest"}</td>
                        <td className="px-4 py-3">
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                            {row.orderType === "DINE_IN" ? "Dine-In" : "Take-Away"}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              row.paymentMethod === "CASH"
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-indigo-50 text-indigo-700"
                            }`}
                          >
                            {row.paymentMethod}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right text-slate-700">{row.itemCount}</td>
                        <td className="px-4 py-3 text-right text-slate-700">
                          {formatMoney(row.subtotalAmount, currency)}
                        </td>
                        <td className="px-4 py-3 text-right text-slate-500">
                          {formatMoney(row.serviceChargeAmount + row.taxAmount, currency)}
                        </td>
                        <td className="px-4 py-3 text-right font-extrabold text-slate-900">
                          {formatMoney(row.totalAmount, currency)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
