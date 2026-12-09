"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Banknote,
  Camera,
  CheckCircle2,
  Coffee,
  History,
  Loader2,
  Lock,
  LogOut,
  Printer,
  QrCode,
  RefreshCw,
  ScanLine,
  ShoppingBag,
  Utensils,
  X,
} from "lucide-react";
import type {
  DraftOrder,
  DualOrderOutputs,
  OrderSummary,
  PaymentMethod,
  QrisChargeData,
  TodayPaidOrderRecord,
} from "@/model/types";
import {
  checkCashierAuth,
  confirmSandboxQris,
  fetchTodayPaidOrders,
  initiateOrderQris,
  loginCashier,
  logoutCashier,
  payOrderCash,
  pollOrderStatus,
  scanDraftOrder,
} from "@/services/api.service";
import {
  formatBpsPercent,
  formatMoney,
  formatTimeShort,
  normalizeDraftCode,
} from "@/utils/common";
import CameraQrScannerModal from "./CameraQrScannerModal";
import DualOutputPrintModal from "./DualOutputPrintModal";
import EntranceQrModal from "./EntranceQrModal";

const CASHIER_ACTIVE_ORDER_KEY = "qimatu_cashier_active_order";

interface PersistedCashierOrder {
  draftCode: string;
  paymentMethod: PaymentMethod;
  pendingQrisOrder: OrderSummary | null;
  qrisCharge: QrisChargeData | null;
  midtransConfigured: boolean;
}

function savePersistedCashierOrder(data: PersistedCashierOrder) {
  try {
    window.localStorage.setItem(CASHIER_ACTIVE_ORDER_KEY, JSON.stringify(data));
  } catch {
    // ignore storage errors
  }
}

function clearPersistedCashierOrder() {
  try {
    window.localStorage.removeItem(CASHIER_ACTIVE_ORDER_KEY);
  } catch {
    // ignore storage errors
  }
}

function loadPersistedCashierOrder(): PersistedCashierOrder | null {
  try {
    const raw = window.localStorage.getItem(CASHIER_ACTIVE_ORDER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedCashierOrder>;
    if (!parsed.draftCode) return null;
    return {
      draftCode: parsed.draftCode,
      paymentMethod: parsed.paymentMethod === "QRIS" ? "QRIS" : "CASH",
      pendingQrisOrder: parsed.pendingQrisOrder ?? null,
      qrisCharge: parsed.qrisCharge ?? null,
      midtransConfigured: Boolean(parsed.midtransConfigured),
    };
  } catch {
    return null;
  }
}

export default function CashierMonitorClient() {
  // Auth state
  const [authChecked, setAuthChecked] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [cashierName, setCashierName] = useState("");
  const [loginUser, setLoginUser] = useState("cashier");
  const [loginPass, setLoginPass] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);

  // Scanner & active draft state
  const [manualCode, setManualCode] = useState("");
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [activeDraft, setActiveDraft] = useState<DraftOrder | null>(null);

  // Payment state
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("CASH");
  const [cashReceivedInput, setCashReceivedInput] = useState("");
  const [processingPayment, setProcessingPayment] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);

  // Active QRIS state
  const [pendingQrisOrder, setPendingQrisOrder] = useState<OrderSummary | null>(null);
  const [qrisCharge, setQrisCharge] = useState<QrisChargeData | null>(null);
  const [midtransConfigured, setMidtransConfigured] = useState(false);

  // Dual outputs modal (Bill + Kitchen Note)
  const [activeOutputs, setActiveOutputs] = useState<DualOrderOutputs | null>(null);

  // Today's orders & entrance QR modals
  const [todaySummary, setTodaySummary] = useState<{
    currencyCode: string;
    totalRevenue: number;
    orderCount: number;
    orders: TodayPaidOrderRecord[];
  }>({ currencyCode: "IDR", totalRevenue: 0, orderCount: 0, orders: [] });
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyClosing, setHistoryClosing] = useState(false);
  const historyCloseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [entranceQrOpen, setEntranceQrOpen] = useState(false);
  const [cameraScannerOpen, setCameraScannerOpen] = useState(false);

  useEffect(() => {
    return () => {
      if (historyCloseTimerRef.current) clearTimeout(historyCloseTimerRef.current);
    };
  }, []);

  function closeHistoryModal(afterClose?: () => void) {
    if (historyClosing) return;
    setHistoryClosing(true);
    historyCloseTimerRef.current = setTimeout(() => {
      setHistoryOpen(false);
      setHistoryClosing(false);
      afterClose?.();
    }, 200);
  }

  // Hardware keyboard-wedge scanner buffer
  const scanBufferRef = useRef("");
  const lastKeyTimeRef = useRef(0);

  const loadTodayOrders = useCallback(async () => {
    try {
      const data = await fetchTodayPaidOrders();
      setTodaySummary(data);
    } catch {
      // ignore background refresh error
    }
  }, []);

  // Persist active scanned order across page refreshes until completed or cleared
  useEffect(() => {
    if (!authenticated || !activeDraft) return;
    savePersistedCashierOrder({
      draftCode: activeDraft.code,
      paymentMethod,
      pendingQrisOrder,
      qrisCharge,
      midtransConfigured,
    });
  }, [authenticated, activeDraft, paymentMethod, pendingQrisOrder, qrisCharge, midtransConfigured]);

  const restorePersistedOrder = useCallback(async () => {
    const saved = loadPersistedCashierOrder();
    if (!saved) return;

    setScanning(true);
    try {
      const { draft } = await scanDraftOrder(saved.draftCode);
      if (draft.status !== "PENDING") {
        clearPersistedCashierOrder();
        return;
      }

      setActiveDraft(draft);
      setPaymentMethod(saved.paymentMethod);
      setCashReceivedInput(String(draft.totalAmount));

      if (saved.pendingQrisOrder) {
        try {
          const statusRes = await pollOrderStatus(saved.pendingQrisOrder.orderNumber);
          if (statusRes.order.paymentStatus === "PAID" && statusRes.outputs) {
            clearPersistedCashierOrder();
            setActiveDraft(null);
            setPendingQrisOrder(null);
            setQrisCharge(null);
            setActiveOutputs(statusRes.outputs);
            loadTodayOrders();
            return;
          }
          if (statusRes.order.paymentStatus === "PENDING") {
            setPendingQrisOrder(statusRes.order);
            setQrisCharge(saved.qrisCharge);
            setMidtransConfigured(saved.midtransConfigured);
          }
        } catch {
          // Keep draft loaded even if QRIS status check fails
        }
      }
    } catch {
      clearPersistedCashierOrder();
    } finally {
      setScanning(false);
    }
  }, [loadTodayOrders]);

  useEffect(() => {
    checkCashierAuth()
      .then((res) => {
        setAuthenticated(res.authenticated);
        setCashierName(res.username ?? "");
        if (res.authenticated) {
          loadTodayOrders();
          restorePersistedOrder();
        }
      })
      .catch(() => setAuthenticated(false))
      .finally(() => setAuthChecked(true));
  }, [loadTodayOrders, restorePersistedOrder]);

  const handleLoadDraftCode = useCallback(async (rawInput: string) => {
    const code = normalizeDraftCode(rawInput);
    if (!code || code.length < 4) return;

    setScanning(true);
    setScanError(null);
    setPaymentError(null);
    setPendingQrisOrder(null);
    setQrisCharge(null);

    try {
      const { draft } = await scanDraftOrder(code);
      if (draft.status === "CONVERTED") {
        setScanError(`Order ${draft.code} has already been paid.`);
        setActiveDraft(null);
        return;
      }
      if (draft.status === "EXPIRED") {
        setScanError(`Order ${draft.code} has expired. Ask guest to re-submit.`);
        setActiveDraft(null);
        return;
      }
      if (draft.status === "CANCELLED") {
        setScanError(`Order ${draft.code} was cancelled.`);
        setActiveDraft(null);
        return;
      }

      setActiveDraft(draft);
      setManualCode("");
      setPaymentMethod("CASH");
      setCashReceivedInput(String(draft.totalAmount));
    } catch (err) {
      setScanError(err instanceof Error ? err.message : "Failed to load Order QR.");
    } finally {
      setScanning(false);
    }
  }, []);

  // Global Hardware QR Scanner Listener (USB/Bluetooth HID keyboard wedge)
  useEffect(() => {
    if (!authenticated || activeOutputs || historyOpen || entranceQrOpen || cameraScannerOpen) return;

    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      const isTypingInInput =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable);

      // If cashier is typing in cash amount or manual code box, let normal input handle it
      if (isTypingInInput) return;

      const now = Date.now();
      // Hardware scanners emit characters very fast (< 80ms apart); reset buffer if slow gap
      if (now - lastKeyTimeRef.current > 120) {
        scanBufferRef.current = "";
      }
      lastKeyTimeRef.current = now;

      if (e.key === "Enter") {
        const scanned = scanBufferRef.current.trim();
        scanBufferRef.current = "";
        if (scanned.length >= 6) {
          e.preventDefault();
          handleLoadDraftCode(scanned);
        }
        return;
      }

      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        scanBufferRef.current += e.key;
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [authenticated, activeOutputs, historyOpen, entranceQrOpen, cameraScannerOpen, handleLoadDraftCode]);

  // Poll Midtrans QRIS status every 2.5s while waiting for guest QRIS payment
  useEffect(() => {
    if (!pendingQrisOrder || pendingQrisOrder.paymentStatus !== "PENDING") return;

    const interval = setInterval(async () => {
      try {
        const res = await pollOrderStatus(pendingQrisOrder.orderNumber);
        if (res.order.paymentStatus === "PAID" && res.outputs) {
          clearPersistedCashierOrder();
          setPendingQrisOrder(null);
          setQrisCharge(null);
          setActiveDraft(null);
          setActiveOutputs(res.outputs);
          loadTodayOrders();
        } else if (
          res.order.paymentStatus === "EXPIRED" ||
          res.order.paymentStatus === "FAILED"
        ) {
          setPendingQrisOrder(null);
          setQrisCharge(null);
          setPaymentError(`QRIS payment ${res.order.paymentStatus.toLowerCase()}. Please retry.`);
        }
      } catch {
        // retry on next tick
      }
    }, 2500);

    return () => clearInterval(interval);
  }, [pendingQrisOrder, loadTodayOrders]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoggingIn(true);
    setLoginError(null);
    try {
      const res = await loginCashier(loginUser, loginPass);
      setAuthenticated(res.authenticated);
      setCashierName(res.username);
      setLoginPass("");
      loadTodayOrders();
      restorePersistedOrder();
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : "Login failed.");
    } finally {
      setLoggingIn(false);
    }
  }

  async function handleLogout() {
    await logoutCashier();
    clearPersistedCashierOrder();
    setAuthenticated(false);
    setActiveDraft(null);
    setPendingQrisOrder(null);
    setQrisCharge(null);
  }

  async function handlePayCash() {
    if (!activeDraft) return;
    const cashReceived = Number(cashReceivedInput);
    if (!Number.isFinite(cashReceived) || cashReceived < activeDraft.totalAmount) {
      setPaymentError("Cash received must be at least the order total.");
      return;
    }

    setProcessingPayment(true);
    setPaymentError(null);
    try {
      const res = await payOrderCash(activeDraft.code, cashReceived);
      clearPersistedCashierOrder();
      setActiveDraft(null);
      setCashReceivedInput("");
      setActiveOutputs(res.outputs);
      loadTodayOrders();
    } catch (err) {
      setPaymentError(err instanceof Error ? err.message : "Cash payment failed.");
    } finally {
      setProcessingPayment(false);
    }
  }

  async function handleStartQris() {
    if (!activeDraft) return;
    setProcessingPayment(true);
    setPaymentError(null);
    try {
      const res = await initiateOrderQris(activeDraft.code);
      setPendingQrisOrder(res.order);
      setQrisCharge(res.qris);
      setMidtransConfigured(res.midtransConfigured);
    } catch (err) {
      setPaymentError(err instanceof Error ? err.message : "Failed to generate QRIS.");
    } finally {
      setProcessingPayment(false);
    }
  }

  async function handleConfirmSandboxQris() {
    if (!pendingQrisOrder) return;
    setProcessingPayment(true);
    setPaymentError(null);
    try {
      const res = await confirmSandboxQris(pendingQrisOrder.orderNumber);
      clearPersistedCashierOrder();
      setPendingQrisOrder(null);
      setQrisCharge(null);
      setActiveDraft(null);
      setActiveOutputs(res.outputs);
      loadTodayOrders();
    } catch (err) {
      setPaymentError(err instanceof Error ? err.message : "Failed to confirm QRIS.");
    } finally {
      setProcessingPayment(false);
    }
  }

  function handleClearScan() {
    clearPersistedCashierOrder();
    setActiveDraft(null);
    setPendingQrisOrder(null);
    setQrisCharge(null);
    setScanError(null);
    setPaymentError(null);
    setCashReceivedInput("");
  }

  if (!authChecked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
        Checking cashier session...
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-900 p-4">
        <form
          onSubmit={handleLogin}
          className="w-full max-w-sm rounded-3xl bg-white p-7 shadow-2xl"
        >
          <div className="mb-6 flex flex-col items-center text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-700 text-white shadow">
              <Coffee className="h-6 w-6" />
            </div>
            <h1 className="mt-3 text-xl font-extrabold text-slate-900">Qimatu Cashier POS</h1>
            <p className="mt-1 text-xs text-slate-500">
              Sign in to scan guest order QR codes and process payments.
            </p>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-bold text-slate-700">Username</label>
              <input
                type="text"
                required
                value={loginUser}
                onChange={(e) => setLoginUser(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700">Passcode / Password</label>
              <input
                type="password"
                required
                value={loginPass}
                onChange={(e) => setLoginPass(e.target.value)}
                placeholder="Enter cashier password"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
              />
            </div>
          </div>

          {loginError && (
            <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              {loginError}
            </p>
          )}

          <button
            type="submit"
            disabled={loggingIn}
            className="mt-5 w-full rounded-xl bg-amber-700 py-3 text-sm font-extrabold text-white shadow-sm hover:bg-amber-800 disabled:opacity-50"
          >
            {loggingIn ? "Signing in..." : "Open Cashier Monitor"}
          </button>

          <div className="mt-4 text-center">
            <Link href="/menu" className="text-xs font-semibold text-slate-500 hover:text-amber-700">
              ← Back to Guest Menu
            </Link>
          </div>
        </form>
      </div>
    );
  }

  const cashReceivedNum = Number(cashReceivedInput) || 0;
  const changeAmount = activeDraft ? Math.max(0, cashReceivedNum - activeDraft.totalAmount) : 0;

  return (
    <div className="min-h-screen bg-slate-100">
      {/* Top Navbar */}
      <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-700 text-white">
              <Coffee className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-extrabold text-slate-900">Qimatu Cashier Monitor</h1>
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  Scanner Ready
                </span>
                <span>·</span>
                <span>Operator: {cashierName}</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                loadTodayOrders();
                setHistoryOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
            >
              <History className="h-4 w-4 text-amber-700" />
              Today ({todaySummary.orderCount}) ·{" "}
              {formatMoney(todaySummary.totalRevenue, todaySummary.currencyCode)}
            </button>

            <button
              type="button"
              onClick={() => setEntranceQrOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100"
            >
              <QrCode className="h-4 w-4" />
              Entrance QR
            </button>

            {/* <Link
              href="/cms"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-slate-800"
            >
              CMS Admin
            </Link> */}

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-rose-50 hover:text-rose-700"
            >
              <LogOut className="h-4 w-4" />
              Logout
            </button>
          </div>
        </div>
      </header>

      <main className="no-print mx-auto max-w-6xl space-y-5 px-4 py-6">
        {/* Hardware QR Scanner Bar */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleLoadDraftCode(manualCode);
            }}
            className="flex flex-col gap-3 sm:flex-row sm:items-center"
          >
            <div className="relative flex-1">
              <ScanLine className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-amber-700" />
              <input
                type="text"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value.toUpperCase())}
                placeholder="Scan guest Order QR with hardware scanner (or type code e.g. QMT-A7K9X2)..."
                className="w-full rounded-xl border border-slate-300 bg-slate-50 py-3 pl-11 pr-4 font-mono text-sm font-bold text-slate-900 placeholder:font-sans placeholder:font-normal placeholder:text-slate-400 focus:border-amber-600 focus:bg-white focus:outline-none"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={scanning || !manualCode.trim()}
                className="flex-1 rounded-xl bg-slate-900 px-5 py-3 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-50 sm:flex-none"
              >
                {scanning ? "Loading..." : "Load Order"}
              </button>
              <button
                type="button"
                onClick={() => setCameraScannerOpen(true)}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-bold text-amber-900 hover:bg-amber-100"
              >
                <Camera className="h-4 w-4" />
                Scan Camera
              </button>
            </div>
          </form>

          {scanError && (
            <div className="mt-3 flex items-center gap-2 rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{scanError}</span>
            </div>
          )}
        </section>

        {/* Main Workspace: Loading Skeleton, Empty State, OR Active Read-Only Order + Payment */}
        {scanning ? (
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              {/* Order Card Skeleton */}
              <section className="flex flex-col rounded-3xl border border-slate-200 bg-white shadow-sm lg:col-span-7">
                <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <div className="h-7 w-28 animate-pulse rounded-lg bg-slate-200" />
                      <div className="h-6 w-20 animate-pulse rounded-full bg-amber-100/80" />
                      <div className="h-6 w-20 animate-pulse rounded-full bg-slate-100" />
                    </div>
                    <div className="h-4 w-36 animate-pulse rounded bg-slate-100" />
                  </div>
                  <div className="h-8 w-16 animate-pulse rounded-xl bg-slate-100" />
                </div>

                <div className="divide-y divide-slate-100 px-5 py-2">
                  {[0, 1, 2].map((idx) => (
                    <div key={idx} className="flex items-start justify-between gap-3 py-4">
                      <div className="flex-1 space-y-2">
                        <div className="flex items-center gap-2">
                          <div className="h-6 w-7 animate-pulse rounded-md bg-amber-100/80" />
                          <div className="h-4 w-48 animate-pulse rounded bg-slate-200" />
                        </div>
                        <div className="flex gap-1.5 pl-9">
                          <div className="h-5 w-16 animate-pulse rounded-md bg-slate-100" />
                          <div className="h-5 w-24 animate-pulse rounded-md bg-slate-100" />
                        </div>
                      </div>
                      <div className="h-4 w-20 animate-pulse rounded bg-slate-200" />
                    </div>
                  ))}
                </div>
              </section>

              {/* Payment Panel Skeleton */}
              <section className="flex flex-col rounded-3xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-5">
                <div className="h-5 w-32 animate-pulse rounded bg-slate-200" />
                <div className="mt-3 space-y-2.5 rounded-2xl bg-slate-50 p-4">
                  <div className="flex justify-between">
                    <div className="h-3.5 w-16 animate-pulse rounded bg-slate-200" />
                    <div className="h-3.5 w-20 animate-pulse rounded bg-slate-200" />
                  </div>
                  <div className="flex justify-between">
                    <div className="h-3.5 w-20 animate-pulse rounded bg-slate-100" />
                    <div className="h-3.5 w-16 animate-pulse rounded bg-slate-100" />
                  </div>
                  <div className="flex justify-between border-t border-slate-200 pt-2.5">
                    <div className="h-5 w-14 animate-pulse rounded bg-slate-200" />
                    <div className="h-5 w-24 animate-pulse rounded bg-slate-200" />
                  </div>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-2">
                  <div className="h-11 animate-pulse rounded-xl bg-slate-100" />
                  <div className="h-11 animate-pulse rounded-xl bg-slate-100" />
                </div>
                <div className="mt-4 h-12 w-full animate-pulse rounded-xl bg-slate-200" />
              </section>
            </div>

            <div className="flex items-center justify-center gap-2.5 py-2 text-sm font-semibold text-slate-600">
              <Loader2 className="h-5 w-5 animate-spin text-amber-700" />
              <span>Loading order, please wait...</span>
            </div>
          </div>
        ) : !activeDraft ? (
          <div className="flex flex-col items-center justify-center rounded-3xl border-2 border-dashed border-slate-300 bg-white/70 px-6 py-20 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-100 text-amber-800">
              <ScanLine className="h-8 w-8" />
            </div>
            <h2 className="mt-4 text-lg font-extrabold text-slate-900">
              Waiting for Guest Order QR
            </h2>
            <p className="mt-1 max-w-md text-sm text-slate-500">
              Point the hardware QR scanner at the guest&apos;s phone screen — the order will load
              automatically here with no clicking needed.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* LEFT: Read-Only Ordered Menu List (7 cols) */}
            <section className="flex flex-col rounded-3xl border border-slate-200 bg-white shadow-sm lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-lg bg-slate-900 px-2.5 py-1 font-mono text-sm font-extrabold text-white">
                      {activeDraft.code}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900">
                      {activeDraft.orderType === "DINE_IN" ? (
                        <>
                          <Utensils className="h-3.5 w-3.5" /> DINE-IN
                        </>
                      ) : (
                        <>
                          <ShoppingBag className="h-3.5 w-3.5" /> TAKE-AWAY
                        </>
                      )}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
                      <Lock className="h-3 w-3" /> Read-Only
                    </span>
                  </div>
                  {activeDraft.customerName && (
                    <p className="mt-1.5 text-sm font-bold text-slate-700">
                      Guest: {activeDraft.customerName}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleClearScan}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                >
                  <X className="h-4 w-4" />
                  Clear
                </button>
              </div>

              <div className="flex-1 divide-y divide-slate-100 px-5 py-2">
                {activeDraft.items.map((item, idx) => (
                  <div key={`${item.menuItemId}-${idx}`} className="py-3.5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-base font-extrabold text-slate-900">
                          <span className="mr-2 inline-flex h-6 min-w-6 items-center justify-center rounded-md bg-amber-100 px-1.5 text-xs font-black text-amber-900">
                            {item.quantity}x
                          </span>
                          {item.name}
                        </p>
                        {item.modifiers.length > 0 && (
                          <div className="mt-1 flex flex-wrap gap-1.5 pl-8">
                            {item.modifiers.map((m, mi) => (
                              <span
                                key={mi}
                                className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700"
                              >
                                {m.optionName}
                                {m.priceDelta > 0
                                  ? ` (+${formatMoney(m.priceDelta, activeDraft.currencyCode)})`
                                  : ""}
                              </span>
                            ))}
                          </div>
                        )}
                        {item.specialInstructions && (
                          <p className="mt-1 pl-8 text-xs font-semibold italic text-amber-800">
                            Note: {item.specialInstructions}
                          </p>
                        )}
                      </div>
                      <span className="shrink-0 text-sm font-bold text-slate-900">
                        {formatMoney(item.lineTotal, activeDraft.currencyCode)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {activeDraft.customerNotes && (
                <div className="mx-5 mb-4 rounded-xl bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-900">
                  Order Note: {activeDraft.customerNotes}
                </div>
              )}
            </section>

            {/* RIGHT: Payment Panel (5 cols) */}
            <section className="flex flex-col rounded-3xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-5">
              <h2 className="text-base font-extrabold text-slate-900">Bill &amp; Payment</h2>

              {/* Totals Breakdown */}
              <div className="mt-3 space-y-1.5 rounded-2xl bg-slate-50 p-4 text-sm">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal</span>
                  <span>{formatMoney(activeDraft.subtotalAmount, activeDraft.currencyCode)}</span>
                </div>
                {activeDraft.serviceChargeAmount > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>Service ({formatBpsPercent(activeDraft.serviceChargeBps)})</span>
                    <span>
                      {formatMoney(activeDraft.serviceChargeAmount, activeDraft.currencyCode)}
                    </span>
                  </div>
                )}
                {activeDraft.taxAmount > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>Tax ({formatBpsPercent(activeDraft.taxRateBps)})</span>
                    <span>{formatMoney(activeDraft.taxAmount, activeDraft.currencyCode)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-slate-200 pt-2.5 text-xl font-black text-slate-900">
                  <span>Total</span>
                  <span className="text-amber-700">
                    {formatMoney(activeDraft.totalAmount, activeDraft.currencyCode)}
                  </span>
                </div>
              </div>

              {/* Payment Method Tabs */}
              <div className="mt-4 grid grid-cols-2 gap-2 rounded-2xl bg-slate-100 p-1">
                <button
                  type="button"
                  disabled={Boolean(pendingQrisOrder)}
                  onClick={() => {
                    setPaymentMethod("CASH");
                    setPaymentError(null);
                  }}
                  className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold transition ${paymentMethod === "CASH"
                      ? "bg-white text-slate-900 shadow-sm"
                      : "text-slate-500 hover:text-slate-700"
                    }`}
                >
                  <Banknote className="h-4 w-4 text-emerald-600" />
                  Cash
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPaymentMethod("QRIS");
                    setPaymentError(null);
                  }}
                  className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold transition ${paymentMethod === "QRIS"
                      ? "bg-white text-slate-900 shadow-sm"
                      : "text-slate-500 hover:text-slate-700"
                    }`}
                >
                  <QrCode className="h-4 w-4 text-indigo-600" />
                  QRIS
                </button>
              </div>

              {/* CASH PANEL */}
              {paymentMethod === "CASH" && (
                <div className="mt-4 space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700">
                      Cash Received ({activeDraft.currencyCode})
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={1000}
                      value={cashReceivedInput}
                      onChange={(e) => setCashReceivedInput(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-lg font-extrabold text-slate-900 focus:border-amber-600 focus:outline-none"
                    />
                  </div>

                  {/* Quick Cash Buttons */}
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { label: "Exact", value: activeDraft.totalAmount },
                      { label: "50k", value: 50000 },
                      { label: "100k", value: 100000 },
                      { label: "150k", value: 150000 },
                      { label: "200k", value: 200000 },
                    ].map((btn) => (
                      <button
                        key={btn.label}
                        type="button"
                        onClick={() => setCashReceivedInput(String(btn.value))}
                        className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-amber-50 hover:border-amber-300"
                      >
                        {btn.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center justify-between rounded-xl bg-emerald-50 px-4 py-3 text-sm">
                    <span className="font-semibold text-emerald-900">Change</span>
                    <span className="text-lg font-black text-emerald-700">
                      {formatMoney(changeAmount, activeDraft.currencyCode)}
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={processingPayment || cashReceivedNum < activeDraft.totalAmount}
                    onClick={handlePayCash}
                    className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 py-3.5 text-sm font-extrabold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-5 w-5" />
                    {processingPayment ? "Processing..." : "Confirm Cash Paid & Generate Outputs"}
                  </button>
                </div>
              )}

              {/* QRIS PANEL */}
              {paymentMethod === "QRIS" && (
                <div className="mt-4 space-y-3">
                  {!qrisCharge ? (
                    <button
                      type="button"
                      disabled={processingPayment}
                      onClick={handleStartQris}
                      className="flex w-full items-center justify-center gap-2 rounded-2xl bg-indigo-600 py-3.5 text-sm font-extrabold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50"
                    >
                      <QrCode className="h-5 w-5" />
                      {processingPayment ? "Generating QRIS..." : "Generate Midtrans QRIS"}
                    </button>
                  ) : (
                    <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4 text-center">
                      <div className="flex items-center justify-center gap-2 text-xs font-bold text-indigo-800">
                        <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                        <span>Waiting for Guest QRIS Payment...</span>
                      </div>

                      {qrisCharge.qrSvg ? (
                        <div
                          className="mx-auto mt-3 inline-block rounded-2xl bg-white p-3 shadow-sm"
                          dangerouslySetInnerHTML={{ __html: qrisCharge.qrSvg }}
                        />
                      ) : qrisCharge.qrUrl ? (
                        <img
                          src={qrisCharge.qrUrl}
                          alt="Midtrans QRIS"
                          className="mx-auto mt-3 h-56 w-56 rounded-2xl bg-white p-2 shadow-sm"
                        />
                      ) : null}

                      <p className="mt-2 font-mono text-xs text-slate-600">
                        {pendingQrisOrder?.orderNumber}
                      </p>

                      {(!midtransConfigured || qrisCharge.isSimulated) && (
                        <p className="mt-2 rounded-lg bg-amber-100 px-3 py-1.5 text-[11px] font-semibold text-amber-900">
                          Sandbox / Demo QRIS Mode (MIDTRANS_SERVER_KEY not set)
                        </p>
                      )}

                      <div className="mt-3 flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setPendingQrisOrder(null);
                            setQrisCharge(null);
                          }}
                          className="flex-1 rounded-xl border border-slate-300 bg-white py-2 text-xs font-bold text-slate-600 hover:bg-slate-100"
                        >
                          Cancel QRIS
                        </button>
                        <button
                          type="button"
                          disabled={processingPayment}
                          onClick={handleConfirmSandboxQris}
                          className="flex-1 rounded-xl bg-emerald-600 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                        >
                          Confirm QRIS Paid
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {paymentError && (
                <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                  {paymentError}
                </p>
              )}
            </section>
          </div>
        )}
      </main>

      {/* Dual Output Print Modal (Customer Bill + Kitchen Prep Note) */}
      {activeOutputs && (
        <DualOutputPrintModal
          outputs={activeOutputs}
          onClose={() => setActiveOutputs(null)}
        />
      )}

      {/* Entrance QR Poster Modal */}
      {entranceQrOpen && <EntranceQrModal onClose={() => setEntranceQrOpen(false)} />}

      {/* Live Camera QR Scanner Modal */}
      {cameraScannerOpen && (
        <CameraQrScannerModal
          onClose={() => setCameraScannerOpen(false)}
          onScan={(decodedText) => {
            setCameraScannerOpen(false);
            handleLoadDraftCode(decodedText);
          }}
        />
      )}

      {/* Today's Paid Orders History Modal */}
      {historyOpen && (
        <div
          onClick={() => closeHistoryModal()}
          className={`${
            historyClosing ? "animate-modal-backdrop-out" : "animate-modal-backdrop"
          } fixed inset-0 z-40 flex items-center justify-center bg-slate-950/60 p-4`}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`${
              historyClosing ? "animate-modal-fade-out" : "animate-modal-fade-in"
            } flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl`}
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900">Today&apos;s Paid Orders</h2>
                <p className="text-xs text-slate-500">
                  {todaySummary.orderCount} paid orders · Total{" "}
                  {formatMoney(todaySummary.totalRevenue, todaySummary.currencyCode)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => closeHistoryModal()}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 divide-y divide-slate-100 overflow-y-auto px-6 py-2">
              {todaySummary.orders.length === 0 ? (
                <p className="py-12 text-center text-sm text-slate-400">
                  No paid orders yet today.
                </p>
              ) : (
                todaySummary.orders.map((ord) => (
                  <div
                    key={ord.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3.5"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="rounded-md bg-slate-900 px-2 py-0.5 font-mono text-xs font-extrabold text-white">
                          {ord.queueLabel}
                        </span>
                        <span className="font-mono text-xs font-bold text-slate-700">
                          {ord.orderNumber}
                        </span>
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                          {ord.orderType === "DINE_IN" ? "Dine-In" : "Take-Away"}
                        </span>
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                          {ord.paymentMethod}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        {ord.customerName ? `${ord.customerName} · ` : ""}
                        {ord.itemCount} items ·{" "}
                        {ord.paidAt ? formatTimeShort(ord.paidAt) : ""}
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="text-sm font-extrabold text-slate-900">
                        {formatMoney(ord.totalAmount, ord.currencyCode)}
                      </span>
                      <button
                        type="button"
                        onClick={() => closeHistoryModal(() => setActiveOutputs(ord.outputs))}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        Reprint
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
