"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Archive,
  Banknote,
  ChefHat,
  Clock,
  Coffee,
  CreditCard,
  Download,
  FileSpreadsheet,
  Play,
  Printer,
  QrCode,
  RefreshCw,
  ShoppingBag,
  Trash2,
  Utensils,
} from "lucide-react";
import { useCmsAuth } from "@/components/cms/CmsShell";
import type { CmsOrderArchivesResponse, CmsSalesReportResponse } from "@/model/cms.types";
import type { MenuStation, OrderType, PaymentMethod } from "@/model/types";
import {
  deleteCmsOrderArchive,
  fetchCmsOrderArchives,
  fetchCmsSalesReport,
  getCmsOrderArchiveDownloadUrl,
  runCmsOrderArchiveNow,
} from "@/services/cms.service";
import { formatMoney } from "@/utils/common";

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function toDateInput(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function getMonthRange(offsetMonths = 0): { from: string; to: string } {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth() + offsetMonths, 1);
  const end =
    offsetMonths === 0
      ? now
      : new Date(now.getFullYear(), now.getMonth() + offsetMonths + 1, 0);
  return { from: toDateInput(start), to: toDateInput(end) };
}

export default function CmsSalesReportPage() {
  const { user } = useCmsAuth();
  const isOwner = user?.role === "OWNER";
  const [activeTab, setActiveTab] = useState<"report" | "archives">("report");

  const initial = useMemo(() => getMonthRange(0), []);
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | "ALL">("ALL");
  const [orderType, setOrderType] = useState<OrderType | "ALL">("ALL");
  const [itemStationFilter, setItemStationFilter] = useState<"ALL" | MenuStation>("ALL");

  const [report, setReport] = useState<CmsSalesReportResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Order Archives state
  const [archivesData, setArchivesData] = useState<CmsOrderArchivesResponse | null>(null);
  const [loadingArchives, setLoadingArchives] = useState(false);
  const [runningArchive, setRunningArchive] = useState(false);
  const [archiveNotice, setArchiveNotice] = useState<string | null>(null);

  const loadReport = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchCmsSalesReport({ from, to, paymentMethod, orderType });
      setReport(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load sales report.");
    } finally {
      setLoading(false);
    }
  }, [from, to, paymentMethod, orderType]);

  const loadArchives = useCallback(async () => {
    setLoadingArchives(true);
    setError(null);
    try {
      const res = await fetchCmsOrderArchives();
      setArchivesData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load order archives.");
    } finally {
      setLoadingArchives(false);
    }
  }, []);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  useEffect(() => {
    if (activeTab === "archives") {
      loadArchives();
    }
  }, [activeTab, loadArchives]);

  async function handleRunArchiveNow() {
    if (
      !window.confirm(
        "Dump all orders older than 3 months into a CSV archive file and purge them from live tables now?"
      )
    ) {
      return;
    }
    setRunningArchive(true);
    setError(null);
    setArchiveNotice(null);
    try {
      const res = await runCmsOrderArchiveNow();
      if (res.archived && res.archive) {
        setArchiveNotice(
          `Archived ${res.archive.orderCount} order(s) (${res.archive.itemCount} items) into ${res.archive.fileName}.`
        );
      } else {
        setArchiveNotice(
          `No orders older than ${new Date(res.cutoffDate).toLocaleDateString()} were found to archive.${
            res.prunedDraftCount > 0 ? ` Pruned ${res.prunedDraftCount} old draft(s).` : ""
          }`
        );
      }
      await loadArchives();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to run order archive.");
    } finally {
      setRunningArchive(false);
    }
  }

  async function handleDeleteArchive(id: string, fileName: string) {
    if (
      !window.confirm(
        `Delete archive file "${fileName}" permanently? Make sure you have downloaded a backup first.`
      )
    ) {
      return;
    }
    setError(null);
    setArchiveNotice(null);
    try {
      await deleteCmsOrderArchive(id);
      setArchiveNotice(`Deleted archive "${fileName}".`);
      await loadArchives();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete archive.");
    }
  }

  function applyPreset(preset: "today" | "yesterday" | "7d" | "thisMonth" | "lastMonth") {
    const now = new Date();
    if (preset === "today") {
      const t = toDateInput(now);
      setFrom(t);
      setTo(t);
    } else if (preset === "yesterday") {
      const y = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
      const s = toDateInput(y);
      setFrom(s);
      setTo(s);
    } else if (preset === "7d") {
      const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
      setFrom(toDateInput(start));
      setTo(toDateInput(now));
    } else if (preset === "thisMonth") {
      const r = getMonthRange(0);
      setFrom(r.from);
      setTo(r.to);
    } else {
      const r = getMonthRange(-1);
      setFrom(r.from);
      setTo(r.to);
    }
  }

  function handleExportCsv() {
    if (!report) return;
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const lines: string[] = [];

    lines.push([esc("SALES REPORT"), esc(report.cafe.cafeName)].join(","));
    lines.push([esc("Period"), esc(`${report.range.from} to ${report.range.to}`)].join(","));
    lines.push([esc("Generated At"), esc(new Date(report.generatedAt).toLocaleString())].join(","));
    lines.push("");

    lines.push([esc("SUMMARY"), esc("VALUE")].join(","));
    lines.push([esc("Paid Orders"), esc(report.summary.paidOrders)].join(","));
    lines.push([esc("Items Sold"), esc(report.summary.totalItemsSold)].join(","));
    lines.push([esc("Gross Subtotal"), esc(report.summary.grossSubtotal)].join(","));
    lines.push([esc("Service Charge"), esc(report.summary.serviceChargeTotal)].join(","));
    lines.push([esc("Tax"), esc(report.summary.taxTotal)].join(","));
    lines.push([esc("Net Revenue"), esc(report.summary.netRevenue)].join(","));
    lines.push([esc("Average Order Value"), esc(report.summary.avgOrderValue)].join(","));
    lines.push("");

    lines.push([esc("STATION BREAKDOWN"), esc("QTY SOLD"), esc("REVENUE")].join(","));
    for (const s of report.stationBreakdown) {
      lines.push([esc(s.station), esc(s.quantitySold), esc(s.revenue)].join(","));
    }
    lines.push("");

    lines.push([esc("PAYMENT METHOD"), esc("ORDERS"), esc("REVENUE")].join(","));
    for (const p of report.paymentBreakdown) {
      lines.push([esc(p.method), esc(p.orders), esc(p.revenue)].join(","));
    }
    lines.push("");

    lines.push(
      [
        esc("DAILY DATE"),
        esc("PAID ORDERS"),
        esc("ITEMS SOLD"),
        esc("SUBTOTAL"),
        esc("SERVICE"),
        esc("TAX"),
        esc("TOTAL REVENUE"),
      ].join(",")
    );
    for (const d of report.dailySummary) {
      lines.push(
        [
          esc(d.date),
          esc(d.paidOrders),
          esc(d.itemsSold),
          esc(d.subtotal),
          esc(d.serviceCharge),
          esc(d.tax),
          esc(d.totalRevenue),
        ].join(",")
      );
    }
    lines.push("");

    lines.push(
      [esc("ITEM NAME"), esc("STATION"), esc("CATEGORY"), esc("QTY SOLD"), esc("REVENUE")].join(",")
    );
    for (const item of report.itemSales) {
      lines.push(
        [
          esc(item.name),
          esc(item.station),
          esc(item.categoryName),
          esc(item.quantitySold),
          esc(item.revenue),
        ].join(",")
      );
    }
    lines.push("");

    lines.push(
      [
        esc("ORDER NUMBER"),
        esc("QUEUE"),
        esc("PAID AT"),
        esc("CUSTOMER"),
        esc("TYPE"),
        esc("PAYMENT"),
        esc("ITEMS"),
        esc("SUBTOTAL"),
        esc("SERVICE"),
        esc("TAX"),
        esc("TOTAL"),
      ].join(",")
    );
    for (const tx of report.transactions) {
      lines.push(
        [
          esc(tx.orderNumber),
          esc(tx.queueLabel),
          esc(new Date(tx.paidAt).toLocaleString()),
          esc(tx.customerName ?? "Walk-in Guest"),
          esc(tx.orderType),
          esc(tx.paymentMethod),
          esc(tx.itemCount),
          esc(tx.subtotalAmount),
          esc(tx.serviceChargeAmount),
          esc(tx.taxAmount),
          esc(tx.totalAmount),
        ].join(",")
      );
    }

    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `qimatu-sales-report-${report.range.from}-to-${report.range.to}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const currency = report?.cafe.currencyCode ?? "IDR";
  const filteredItemSales = useMemo(() => {
    if (!report) return [];
    if (itemStationFilter === "ALL") return report.itemSales;
    return report.itemSales.filter((i) => i.station === itemStationFilter);
  }, [report, itemStationFilter]);

  return (
    <div className="space-y-6">
      {/* Page Header (Hidden on Print) */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Sales Report &amp; Archives</h1>
          <p className="text-sm text-slate-500">
            Financial summary, Kitchen vs Barista breakdown, and 3-month automatic CSV order archives
          </p>
        </div>
        {activeTab === "report" ? (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={loadReport}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
            <button
              type="button"
              disabled={!report}
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
            <button
              type="button"
              disabled={!report}
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-slate-800 disabled:opacity-50"
            >
              <Printer className="h-3.5 w-3.5" />
              Print / Save PDF
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={loadArchives}
              disabled={loadingArchives}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingArchives ? "animate-spin" : ""}`} />
              Refresh
            </button>
            {isOwner && (
              <button
                type="button"
                disabled={runningArchive}
                onClick={handleRunArchiveNow}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-700 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-amber-800 disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5" />
                {runningArchive ? "Archiving..." : "Run Archive Now"}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Sub-tabs (Hidden on Print) */}
      <div className="no-print flex gap-2 border-b border-slate-200 pb-2">
        <button
          type="button"
          onClick={() => setActiveTab("report")}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition ${
            activeTab === "report"
              ? "bg-slate-900 text-white"
              : "bg-white text-slate-600 hover:bg-slate-50"
          }`}
        >
          <FileSpreadsheet className="h-3.5 w-3.5" />
          Sales Report
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("archives")}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition ${
            activeTab === "archives"
              ? "bg-slate-900 text-white"
              : "bg-white text-slate-600 hover:bg-slate-50"
          }`}
        >
          <Archive className="h-3.5 w-3.5" />
          Order Archives (3-Month CSV)
        </button>
      </div>

      {activeTab === "archives" ? (
        <div className="space-y-5">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}
          {archiveNotice && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
              {archiveNotice}
            </div>
          )}

          {/* Background Scheduler Status */}
          {archivesData && (
            <section className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:grid-cols-3">
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                  <Clock className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Background Job
                  </p>
                  <p className="mt-0.5 text-sm font-extrabold text-slate-900">
                    Every {archivesData.scheduler.intervalHours}h · {archivesData.scheduler.retentionMonths}-Month Retention
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    Cutoff: before {new Date(archivesData.scheduler.cutoffDate).toLocaleDateString()}
                  </p>
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 px-4 py-2.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Eligible Orders (&gt;{archivesData.scheduler.retentionMonths} mo)
                </p>
                <p className="mt-0.5 text-lg font-extrabold text-slate-900">
                  {archivesData.scheduler.eligibleOrderCount} order(s)
                </p>
                <p className="text-[11px] text-slate-500">
                  Will auto-dump to CSV &amp; purge from live tables
                </p>
              </div>

              <div className="rounded-xl bg-slate-50 px-4 py-2.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Last / Next Check
                </p>
                <p className="mt-0.5 text-xs font-semibold text-slate-700">
                  Last:{" "}
                  {archivesData.scheduler.lastCheckAt
                    ? new Date(archivesData.scheduler.lastCheckAt).toLocaleString("id-ID")
                    : "Pending startup check"}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Next:{" "}
                  {archivesData.scheduler.nextCheckAt
                    ? new Date(archivesData.scheduler.nextCheckAt).toLocaleString("id-ID")
                    : "—"}
                </p>
              </div>
            </section>
          )}

          {/* Archived CSV Table */}
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 px-5 py-3.5">
              <h2 className="text-sm font-extrabold text-slate-900">
                Archived Order CSV Files ({archivesData?.archives.length ?? 0})
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Archive File</th>
                    <th className="px-4 py-2.5">Order Period</th>
                    <th className="px-4 py-2.5 text-center">Orders / Items</th>
                    <th className="px-4 py-2.5 text-right">Paid Revenue</th>
                    <th className="px-4 py-2.5">Size &amp; Trigger</th>
                    <th className="px-4 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loadingArchives && !archivesData ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                        Loading archives...
                      </td>
                    </tr>
                  ) : !archivesData || archivesData.archives.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                        No order archives generated yet. Orders older than 3 months are automatically dumped to CSV here.
                      </td>
                    </tr>
                  ) : (
                    archivesData.archives.map((arch) => (
                      <tr key={arch.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <p className="font-mono text-xs font-bold text-slate-900">
                            {arch.fileName}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            Created {new Date(arch.createdAt).toLocaleString("id-ID")}
                          </p>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                          {new Date(arch.periodStart).toLocaleDateString()} –{" "}
                          {new Date(arch.periodEnd).toLocaleDateString()}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-center font-semibold text-slate-700">
                          {arch.orderCount} / {arch.itemCount}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right font-extrabold text-slate-900">
                          {formatMoney(arch.totalPaidRevenue, currency)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-slate-500">
                          <span>{formatBytes(arch.fileSizeBytes)}</span>
                          <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                            {arch.triggerType}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <a
                              href={getCmsOrderArchiveDownloadUrl(arch.id)}
                              className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100"
                            >
                              <Download className="h-3 w-3" />
                              Download CSV
                            </a>
                            {isOwner && (
                              <button
                                type="button"
                                onClick={() => handleDeleteArchive(arch.id, arch.fileName)}
                                className="rounded-lg border border-rose-200 bg-white p-1 text-rose-600 hover:bg-rose-50"
                                title="Delete archive"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      ) : (
      <>
      {/* Filters Bar (Hidden on Print) */}
      <section className="no-print flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: "today", label: "Today" },
              { id: "yesterday", label: "Yesterday" },
              { id: "7d", label: "Last 7 Days" },
              { id: "thisMonth", label: "This Month" },
              { id: "lastMonth", label: "Last Month" },
            ] as const
          ).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => applyPreset(p.id)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-amber-50 hover:text-amber-900"
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs text-slate-800"
          />
          <span className="text-xs text-slate-400">to</span>
          <input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs text-slate-800"
          />
          <select
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod | "ALL")}
            className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800"
          >
            <option value="ALL">Pay: All</option>
            <option value="CASH">Cash</option>
            <option value="QRIS">QRIS</option>
            <option value="EDC">EDC</option>
          </select>
          <select
            value={orderType}
            onChange={(e) => setOrderType(e.target.value as OrderType | "ALL")}
            className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800"
          >
            <option value="ALL">Type: All</option>
            <option value="DINE_IN">Dine-In</option>
            <option value="TAKEAWAY">Take-Away</option>
          </select>
        </div>
      </section>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
          {error}
        </div>
      )}

      {loading && !report ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-28 animate-pulse rounded-2xl border border-slate-200 bg-white"
              />
            ))}
          </div>
          <div className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white" />
        </div>
      ) : report ? (
        <div className="space-y-6">
          {/* Printable Report Header */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
                  <FileSpreadsheet className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-extrabold text-slate-900">
                    {report.cafe.cafeName} — Sales Report
                  </h2>
                  <p className="text-xs text-slate-500">
                    Period: <strong>{report.range.from}</strong> to{" "}
                    <strong>{report.range.to}</strong>
                    {paymentMethod !== "ALL" ? ` · Payment: ${paymentMethod}` : ""}
                    {orderType !== "ALL" ? ` · Type: ${orderType}` : ""}
                  </p>
                </div>
              </div>
              <p className="text-[11px] text-slate-400">
                Generated {new Date(report.generatedAt).toLocaleString("id-ID")}
              </p>
            </div>

            {/* Executive Financial Summary */}
            <div className="mt-5 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-4">
              <div className="rounded-xl bg-emerald-50/70 p-3.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                  Net Paid Revenue
                </p>
                <p className="mt-1 text-xl font-black text-emerald-900">
                  {formatMoney(report.summary.netRevenue, currency)}
                </p>
                <p className="mt-0.5 text-[11px] text-emerald-700">
                  {report.summary.paidOrders} paid orders
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Gross Subtotal
                </p>
                <p className="mt-1 text-lg font-extrabold text-slate-900">
                  {formatMoney(report.summary.grossSubtotal, currency)}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  {report.summary.totalItemsSold} items sold
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Service + Tax
                </p>
                <p className="mt-1 text-lg font-extrabold text-slate-900">
                  {formatMoney(
                    report.summary.serviceChargeTotal + report.summary.taxTotal,
                    currency
                  )}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Svc {formatMoney(report.summary.serviceChargeTotal, currency)} · Tax{" "}
                  {formatMoney(report.summary.taxTotal, currency)}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Avg Order Value
                </p>
                <p className="mt-1 text-lg font-extrabold text-slate-900">
                  {formatMoney(report.summary.avgOrderValue, currency)}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  {report.summary.pendingOrders} pending · {report.summary.failedOrders} failed
                </p>
              </div>
            </div>
          </div>

          {/* 3-Column Breakdowns: Station (Kitchen vs Barista), Payment, Order Type */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {/* Station Breakdown */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                Kitchen vs Barista Breakdown
              </h3>
              <div className="mt-3 space-y-2.5">
                {report.stationBreakdown.map((st) => {
                  const isBarista = st.station === "BARISTA";
                  return (
                    <div
                      key={st.station}
                      className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5 text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className={`flex h-7 w-7 items-center justify-center rounded-lg ${
                            isBarista
                              ? "bg-sky-100 text-sky-700"
                              : "bg-orange-100 text-orange-700"
                          }`}
                        >
                          {isBarista ? (
                            <Coffee className="h-4 w-4" />
                          ) : (
                            <ChefHat className="h-4 w-4" />
                          )}
                        </span>
                        <div>
                          <p className="font-bold text-slate-900">
                            {isBarista ? "Barista" : "Kitchen"}
                          </p>
                          <p className="text-[11px] text-slate-500">{st.quantitySold} items sold</p>
                        </div>
                      </div>
                      <span className="font-extrabold text-slate-900">
                        {formatMoney(st.revenue, currency)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Payment Method Breakdown */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                Payment Reconciliation
              </h3>
              <div className="mt-3 space-y-2.5">
                {report.paymentBreakdown.length === 0 ? (
                  <p className="py-4 text-center text-xs text-slate-400">No paid orders.</p>
                ) : (
                  report.paymentBreakdown.map((pm) => (
                    <div
                      key={pm.method}
                      className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5 text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
                          {pm.method === "CASH" ? (
                            <Banknote className="h-4 w-4" />
                          ) : pm.method === "EDC" ? (
                            <CreditCard className="h-4 w-4" />
                          ) : (
                            <QrCode className="h-4 w-4" />
                          )}
                        </span>
                        <div>
                          <p className="font-bold text-slate-900">{pm.method}</p>
                          <p className="text-[11px] text-slate-500">{pm.orders} order(s)</p>
                        </div>
                      </div>
                      <span className="font-extrabold text-slate-900">
                        {formatMoney(pm.revenue, currency)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </section>

            {/* Order Type Breakdown */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                Order Type Breakdown
              </h3>
              <div className="mt-3 space-y-2.5">
                {report.orderTypeBreakdown.length === 0 ? (
                  <p className="py-4 text-center text-xs text-slate-400">No paid orders.</p>
                ) : (
                  report.orderTypeBreakdown.map((ot) => (
                    <div
                      key={ot.orderType}
                      className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5 text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-100 text-amber-800">
                          {ot.orderType === "DINE_IN" ? (
                            <Utensils className="h-4 w-4" />
                          ) : (
                            <ShoppingBag className="h-4 w-4" />
                          )}
                        </span>
                        <div>
                          <p className="font-bold text-slate-900">
                            {ot.orderType === "DINE_IN" ? "Dine-In" : "Take-Away"}
                          </p>
                          <p className="text-[11px] text-slate-500">{ot.orders} order(s)</p>
                        </div>
                      </div>
                      <span className="font-extrabold text-slate-900">
                        {formatMoney(ot.revenue, currency)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>

          {/* Daily Sales Summary Table */}
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 px-5 py-3.5">
              <h3 className="text-sm font-extrabold text-slate-900">
                Daily Sales Summary ({report.dailySummary.length} day(s) with sales)
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Date</th>
                    <th className="px-4 py-2.5 text-center">Paid Orders</th>
                    <th className="px-4 py-2.5 text-center">Items Sold</th>
                    <th className="px-4 py-2.5 text-right">Subtotal</th>
                    <th className="px-4 py-2.5 text-right">Service</th>
                    <th className="px-4 py-2.5 text-right">Tax</th>
                    <th className="px-4 py-2.5 text-right">Total Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.dailySummary.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                        No paid sales recorded in this period.
                      </td>
                    </tr>
                  ) : (
                    report.dailySummary.map((row) => (
                      <tr key={row.date} className="hover:bg-slate-50/70">
                        <td className="whitespace-nowrap px-4 py-3 font-mono font-bold text-slate-900">
                          {row.date}
                        </td>
                        <td className="px-4 py-3 text-center font-semibold text-slate-700">
                          {row.paidOrders}
                        </td>
                        <td className="px-4 py-3 text-center text-slate-600">{row.itemsSold}</td>
                        <td className="whitespace-nowrap px-4 py-3 text-right text-slate-700">
                          {formatMoney(row.subtotal, currency)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right text-slate-500">
                          {formatMoney(row.serviceCharge, currency)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right text-slate-500">
                          {formatMoney(row.tax, currency)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right font-extrabold text-slate-900">
                          {formatMoney(row.totalRevenue, currency)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* Item Sales Breakdown Table */}
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5">
              <h3 className="text-sm font-extrabold text-slate-900">
                Item Sales Breakdown ({filteredItemSales.length})
              </h3>
              <div className="no-print inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-bold">
                {(["ALL", "KITCHEN", "BARISTA"] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setItemStationFilter(st)}
                    className={`rounded-lg px-2.5 py-1 transition ${
                      itemStationFilter === st
                        ? st === "BARISTA"
                          ? "bg-sky-700 text-white"
                          : st === "KITCHEN"
                            ? "bg-orange-600 text-white"
                            : "bg-slate-900 text-white"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {st === "ALL" ? "All" : st === "KITCHEN" ? "Kitchen" : "Barista"}
                  </button>
                ))}
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Menu Item</th>
                    <th className="px-4 py-2.5">Station</th>
                    <th className="px-4 py-2.5">Category</th>
                    <th className="px-4 py-2.5 text-center">Qty Sold</th>
                    <th className="px-4 py-2.5 text-right">Item Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredItemSales.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                        No items sold in this selection.
                      </td>
                    </tr>
                  ) : (
                    filteredItemSales.map((item) => (
                      <tr key={item.menuItemId} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-bold text-slate-900">{item.name}</td>
                        <td className="px-4 py-3">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              item.station === "BARISTA"
                                ? "bg-sky-100 text-sky-800"
                                : "bg-orange-100 text-orange-800"
                            }`}
                          >
                            {item.station === "BARISTA" ? "Barista" : "Kitchen"}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-600">{item.categoryName}</td>
                        <td className="px-4 py-3 text-center font-bold text-slate-800">
                          {item.quantitySold}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right font-extrabold text-slate-900">
                          {formatMoney(item.revenue, currency)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* Paid Transactions Log */}
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 px-5 py-3.5">
              <h3 className="text-sm font-extrabold text-slate-900">
                Paid Transactions ({report.transactions.length})
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Order #</th>
                    <th className="px-4 py-2.5">Paid At</th>
                    <th className="px-4 py-2.5">Customer</th>
                    <th className="px-4 py-2.5">Type</th>
                    <th className="px-4 py-2.5">Payment</th>
                    <th className="px-4 py-2.5 text-center">Items</th>
                    <th className="px-4 py-2.5 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.transactions.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                        No paid transactions in this period.
                      </td>
                    </tr>
                  ) : (
                    report.transactions.map((tx) => (
                      <tr key={tx.orderNumber} className="hover:bg-slate-50/70">
                        <td className="whitespace-nowrap px-4 py-3 font-mono font-bold text-slate-900">
                          {tx.orderNumber}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-slate-500">
                          {new Date(tx.paidAt).toLocaleString("id-ID", {
                            dateStyle: "short",
                            timeStyle: "short",
                          })}
                        </td>
                        <td className="px-4 py-3 text-slate-700">
                          {tx.customerName || "Walk-in Guest"}
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {tx.orderType === "DINE_IN" ? "Dine-In" : "Take-Away"}
                        </td>
                        <td className="px-4 py-3 font-bold text-slate-700">{tx.paymentMethod}</td>
                        <td className="px-4 py-3 text-center font-semibold text-slate-700">
                          {tx.itemCount}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right font-extrabold text-slate-900">
                          {formatMoney(tx.totalAmount, currency)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      ) : null}
      </>
      )}
    </div>
  );
}
