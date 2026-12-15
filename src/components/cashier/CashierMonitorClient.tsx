"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Banknote,
  Camera,
  CheckCircle2,
  ClipboardList,
  Coffee,
  CreditCard,
  Delete,
  History,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Printer,
  QrCode,
  RefreshCw,
  ScanLine,
  ShoppingBag,
  Utensils,
  WifiOff,
  X,
} from "lucide-react";
import type {
  DraftOrder,
  DualOrderOutputs,
  EdcCardType,
  EdcTerminalChargeData,
  OrderSummary,
  PaymentMethod,
  QrisChargeData,
  TodayPaidOrderRecord,
} from "@/model/types";
import {
  cancelPendingEdc,
  checkCashierAuth,
  confirmSandboxEdc,
  confirmSandboxQris,
  fetchTodayPaidOrders,
  initiateOrderEdc,
  initiateOrderQris,
  loginCashier,
  logoutCashier,
  payOrderCash,
  payOrderEdc,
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
import ManualOrderPosPanel from "./ManualOrderPosPanel";

const CASHIER_ACTIVE_ORDER_KEY = "qimatu_cashier_active_order";

interface PersistedCashierOrder {
  draftCode: string;
  orderMode?: "SCAN" | "MANUAL";
  paymentMethod: PaymentMethod;
  pendingQrisOrder: OrderSummary | null;
  qrisCharge: QrisChargeData | null;
  midtransConfigured: boolean;
  pendingEdcOrder?: OrderSummary | null;
  edcCharge?: EdcTerminalChargeData | null;
  edcConfigured?: boolean;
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
      orderMode: parsed.orderMode === "MANUAL" ? "MANUAL" : "SCAN",
      paymentMethod:
        parsed.paymentMethod === "QRIS"
          ? "QRIS"
          : parsed.paymentMethod === "EDC"
            ? "EDC"
            : "CASH",
      pendingQrisOrder: parsed.pendingQrisOrder ?? null,
      qrisCharge: parsed.qrisCharge ?? null,
      midtransConfigured: Boolean(parsed.midtransConfigured),
      pendingEdcOrder: parsed.pendingEdcOrder ?? null,
      edcCharge: parsed.edcCharge ?? null,
      edcConfigured: Boolean(parsed.edcConfigured),
    };
  } catch {
    return null;
  }
}

export default function CashierMonitorClient() {
  // Auth state
  const [authChecked, setAuthChecked] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [ipBlocked, setIpBlocked] = useState<{ message: string; clientIp: string } | null>(null);
  const [cashierName, setCashierName] = useState("");
  const [loginPin, setLoginPin] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);

  // Scanner & active draft state
  const [orderMode, setOrderMode] = useState<"SCAN" | "MANUAL">("SCAN");
  const [manualCode, setManualCode] = useState("");
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [activeDraft, setActiveDraft] = useState<DraftOrder | null>(null);

  // Payment state
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("CASH");
  const [cashReceivedInput, setCashReceivedInput] = useState("");
  const [edcBank, setEdcBank] = useState("BCA");
  const [edcCardType, setEdcCardType] = useState<EdcCardType>("DEBIT");
  const [edcApprovalCode, setEdcApprovalCode] = useState("");
  const [edcCardLast4, setEdcCardLast4] = useState("");
  const [processingPayment, setProcessingPayment] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);

  // Active QRIS state
  const [pendingQrisOrder, setPendingQrisOrder] = useState<OrderSummary | null>(null);
  const [qrisCharge, setQrisCharge] = useState<QrisChargeData | null>(null);
  const [midtransConfigured, setMidtransConfigured] = useState(false);

  // Active Integrated EDC state
  const [edcMode, setEdcMode] = useState<"INTEGRATED" | "MANUAL">("INTEGRATED");
  const [pendingEdcOrder, setPendingEdcOrder] = useState<OrderSummary | null>(null);
  const [edcCharge, setEdcCharge] = useState<EdcTerminalChargeData | null>(null);
  const [edcConfigured, setEdcConfigured] = useState(false);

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
      orderMode,
      paymentMethod,
      pendingQrisOrder,
      qrisCharge,
      midtransConfigured,
      pendingEdcOrder,
      edcCharge,
      edcConfigured,
    });
  }, [
    authenticated,
    activeDraft,
    orderMode,
    paymentMethod,
    pendingQrisOrder,
    qrisCharge,
    midtransConfigured,
    pendingEdcOrder,
    edcCharge,
    edcConfigured,
  ]);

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
      if (saved.orderMode) setOrderMode(saved.orderMode);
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

      if (saved.pendingEdcOrder) {
        try {
          const statusRes = await pollOrderStatus(saved.pendingEdcOrder.orderNumber);
          if (statusRes.order.paymentStatus === "PAID" && statusRes.outputs) {
            clearPersistedCashierOrder();
            setActiveDraft(null);
            setPendingEdcOrder(null);
            setEdcCharge(null);
            setActiveOutputs(statusRes.outputs);
            loadTodayOrders();
            return;
          }
          if (statusRes.order.paymentStatus === "PENDING") {
            setEdcMode("INTEGRATED");
            setPendingEdcOrder(statusRes.order);
            setEdcCharge(saved.edcCharge ?? null);
            setEdcConfigured(Boolean(saved.edcConfigured));
          }
        } catch {
          // Keep draft loaded even if EDC status check fails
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
      .catch((err) => {
        const typed = err as Error & { code?: string; clientIp?: string };
        if (typed?.code === "IP_NOT_ALLOWED") {
          setIpBlocked({
            message: typed.message || "Access restricted to authorized cafe staff Wi-Fi network.",
            clientIp: typed.clientIp || "",
          });
        }
        setAuthenticated(false);
      })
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
    setPendingEdcOrder(null);
    setEdcCharge(null);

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
    if (!authenticated || activeOutputs || historyOpen || cameraScannerOpen) return;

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
  }, [authenticated, activeOutputs, historyOpen, cameraScannerOpen, handleLoadDraftCode]);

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

  // Poll Integrated EDC terminal status every 2.5s while waiting for card tap/approval
  useEffect(() => {
    if (!pendingEdcOrder || pendingEdcOrder.paymentStatus !== "PENDING") return;

    const interval = setInterval(async () => {
      try {
        const res = await pollOrderStatus(pendingEdcOrder.orderNumber);
        if (res.order.paymentStatus === "PAID" && res.outputs) {
          clearPersistedCashierOrder();
          setPendingEdcOrder(null);
          setEdcCharge(null);
          setActiveDraft(null);
          setActiveOutputs(res.outputs);
          loadTodayOrders();
        } else if (
          res.order.paymentStatus === "EXPIRED" ||
          res.order.paymentStatus === "FAILED"
        ) {
          setPendingEdcOrder(null);
          setEdcCharge(null);
          setPaymentError(
            `EDC payment ${res.order.paymentStatus.toLowerCase()}. Please retry on the terminal.`
          );
        }
      } catch {
        // retry on next tick
      }
    }, 2500);

    return () => clearInterval(interval);
  }, [pendingEdcOrder, loadTodayOrders]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    if (!/^\d{4}$/.test(loginPin.trim())) {
      setLoginError("Please enter a valid 4-digit PIN.");
      return;
    }
    setLoggingIn(true);
    setLoginError(null);
    try {
      const res = await loginCashier(loginPin.trim());
      setAuthenticated(res.authenticated);
      setCashierName(res.cashier?.label ?? res.username);
      setLoginPin("");
      loadTodayOrders();
      restorePersistedOrder();
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : "Invalid cashier PIN.");
      setLoginPin("");
    } finally {
      setLoggingIn(false);
    }
  }

  function handlePinDigit(digit: string) {
    setLoginError(null);
    setLoginPin((prev) => (prev.length < 4 ? `${prev}${digit}` : prev));
  }

  function handlePinBackspace() {
    setLoginError(null);
    setLoginPin((prev) => prev.slice(0, -1));
  }

  function handlePinClear() {
    setLoginError(null);
    setLoginPin("");
  }

  async function handleLogout() {
    await logoutCashier();
    clearPersistedCashierOrder();
    setAuthenticated(false);
    setActiveDraft(null);
    setPendingQrisOrder(null);
    setQrisCharge(null);
    setPendingEdcOrder(null);
    setEdcCharge(null);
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

  async function handlePayEdc() {
    if (!activeDraft) return;
    if (edcCardLast4.trim().length > 0 && !/^\d{4}$/.test(edcCardLast4.trim())) {
      setPaymentError("Last 4 card digits must be exactly 4 numbers (or leave blank).");
      return;
    }

    setProcessingPayment(true);
    setPaymentError(null);
    try {
      const res = await payOrderEdc({
        draftCode: activeDraft.code,
        edcBank: edcBank.trim() || null,
        edcCardType,
        edcApprovalCode: edcApprovalCode.trim() || null,
        edcCardLast4: edcCardLast4.trim() || null,
      });
      clearPersistedCashierOrder();
      setActiveDraft(null);
      setCashReceivedInput("");
      setEdcApprovalCode("");
      setEdcCardLast4("");
      setActiveOutputs(res.outputs);
      loadTodayOrders();
    } catch (err) {
      setPaymentError(err instanceof Error ? err.message : "EDC payment failed.");
    } finally {
      setProcessingPayment(false);
    }
  }

  async function handleStartEdc() {
    if (!activeDraft) return;
    setProcessingPayment(true);
    setPaymentError(null);
    try {
      const res = await initiateOrderEdc(activeDraft.code);
      setPendingEdcOrder(res.order);
      setEdcCharge(res.edc);
      setEdcConfigured(res.edcConfigured);
    } catch (err) {
      setPaymentError(err instanceof Error ? err.message : "Failed to send order to EDC terminal.");
    } finally {
      setProcessingPayment(false);
    }
  }

  async function handleConfirmSandboxEdc() {
    if (!pendingEdcOrder) return;
    setProcessingPayment(true);
    setPaymentError(null);
    try {
      const res = await confirmSandboxEdc(pendingEdcOrder.orderNumber, {
        edcBank: edcBank.trim() || "BCA",
        edcCardType,
      });
      clearPersistedCashierOrder();
      setPendingEdcOrder(null);
      setEdcCharge(null);
      setActiveDraft(null);
      setActiveOutputs(res.outputs);
      loadTodayOrders();
    } catch (err) {
      setPaymentError(err instanceof Error ? err.message : "Failed to simulate EDC approval.");
    } finally {
      setProcessingPayment(false);
    }
  }

  async function handleCancelPendingEdc() {
    if (!pendingEdcOrder) return;
    setProcessingPayment(true);
    setPaymentError(null);
    try {
      await cancelPendingEdc(pendingEdcOrder.orderNumber);
      setPendingEdcOrder(null);
      setEdcCharge(null);
    } catch (err) {
      setPaymentError(err instanceof Error ? err.message : "Failed to cancel EDC request.");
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
    setPendingEdcOrder(null);
    setEdcCharge(null);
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

  if (ipBlocked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-900 p-4">
        <div className="w-full max-w-sm rounded-3xl bg-white p-7 text-center shadow-2xl">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-100 text-rose-700">
            <WifiOff className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-lg font-extrabold text-slate-900">
            Staff Wi-Fi Network Required
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-slate-600">{ipBlocked.message}</p>
          {ipBlocked.clientIp && (
            <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
              Detected IP:{" "}
              <strong className="font-mono text-slate-900">{ipBlocked.clientIp}</strong>
            </div>
          )}
          <p className="mt-3 text-[11px] text-slate-400">
            Connect to the cafe&apos;s staff Wi-Fi and reload this page.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-5 w-full rounded-xl bg-amber-700 py-2.5 text-xs font-extrabold text-white hover:bg-amber-800"
          >
            Retry Connection
          </button>
        </div>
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
          <div className="mb-5 flex flex-col items-center text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-700 text-white shadow">
              <Coffee className="h-6 w-6" />
            </div>
            <h1 className="mt-3 text-xl font-extrabold text-slate-900">Qimatu Cashier POS</h1>
            <p className="mt-1 text-xs text-slate-500">
              Enter your cashier PIN to scan guest order QR codes and process payments.
            </p>
          </div>

          <div className="space-y-3">
            <div>
              <label className="mb-1.5 flex items-center justify-between text-xs font-bold text-slate-700">
                <span className="inline-flex items-center gap-1.5">
                  <KeyRound className="h-3.5 w-3.5 text-amber-700" />
                  Cashier PIN
                </span>
                <span className="font-normal text-slate-400">4 digits</span>
              </label>
              <input
                type="password"
                inputMode="numeric"
                pattern="\d{4}"
                autoComplete="one-time-code"
                autoFocus
                minLength={4}
                maxLength={4}
                required
                value={loginPin}
                onChange={(e) => {
                  const digits = e.target.value.replace(/\D/g, "").slice(0, 4);
                  setLoginError(null);
                  setLoginPin(digits);
                }}
                placeholder="••••"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-center font-mono text-2xl font-bold tracking-[0.45em] text-slate-900 placeholder:tracking-[0.35em] placeholder:text-slate-300 focus:border-amber-600 focus:bg-white focus:outline-none"
              />
            </div>

            {/* Touch-friendly numeric keypad */}
            <div className="grid grid-cols-3 gap-2 pt-1">
              {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((digit) => (
                <button
                  key={digit}
                  type="button"
                  disabled={loggingIn}
                  onClick={() => handlePinDigit(digit)}
                  className="rounded-xl border border-slate-200 bg-slate-50 py-3 text-lg font-bold text-slate-800 transition hover:bg-slate-100 active:scale-95 disabled:opacity-50"
                >
                  {digit}
                </button>
              ))}
              <button
                type="button"
                disabled={loggingIn || loginPin.length === 0}
                onClick={handlePinClear}
                className="rounded-xl border border-slate-200 bg-slate-50 py-3 text-xs font-bold uppercase tracking-wide text-slate-500 transition hover:bg-slate-100 active:scale-95 disabled:opacity-40"
              >
                Clear
              </button>
              <button
                type="button"
                disabled={loggingIn}
                onClick={() => handlePinDigit("0")}
                className="rounded-xl border border-slate-200 bg-slate-50 py-3 text-lg font-bold text-slate-800 transition hover:bg-slate-100 active:scale-95 disabled:opacity-50"
              >
                0
              </button>
              <button
                type="button"
                disabled={loggingIn || loginPin.length === 0}
                onClick={handlePinBackspace}
                aria-label="Backspace"
                className="flex items-center justify-center rounded-xl border border-slate-200 bg-slate-50 py-3 text-slate-600 transition hover:bg-slate-100 active:scale-95 disabled:opacity-40"
              >
                <Delete className="h-5 w-5" />
              </button>
            </div>
          </div>

          {loginError && (
            <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-center text-xs font-medium text-rose-700">
              {loginError}
            </p>
          )}

          <button
            type="submit"
            disabled={loggingIn || loginPin.length !== 4}
            className="mt-5 w-full rounded-xl bg-amber-700 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-amber-800 disabled:opacity-50"
          >
            {loggingIn ? "Verifying PIN..." : "Open Cashier Monitor"}
          </button>

          {/* <div className="mt-4 text-center">
            <Link href="/menu" className="text-xs font-semibold text-slate-500 hover:text-amber-700">
              ← Back to Guest Menu
            </Link>
          </div> */}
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
        {/* Order Entry Mode Switcher (Scan Guest QR vs Manual Walk-In POS) */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-2xl border border-slate-200 bg-white p-1 shadow-sm">
            <button
              type="button"
              onClick={() => setOrderMode("SCAN")}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold transition ${
                orderMode === "SCAN"
                  ? "bg-slate-900 text-white shadow-sm"
                  : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              }`}
            >
              <ScanLine className="h-4 w-4" />
              Scan Guest QR
            </button>
            <button
              type="button"
              onClick={() => setOrderMode("MANUAL")}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold transition ${
                orderMode === "MANUAL"
                  ? "bg-amber-700 text-white shadow-sm"
                  : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              }`}
            >
              <ClipboardList className="h-4 w-4" />
              Manual POS Order
            </button>
          </div>
          {orderMode === "MANUAL" && !activeDraft && (
            <p className="text-xs font-medium text-slate-500">
              Pick items directly for walk-in guests, then proceed to Cash or QRIS payment.
            </p>
          )}
        </div>

        {/* Hardware QR Scanner Bar (shown only in Scan Guest QR mode) */}
        {orderMode === "SCAN" && (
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
        )}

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
        ) : !activeDraft && orderMode === "MANUAL" ? (
          <ManualOrderPosPanel
            onDraftCreated={async (draftCode) => {
              await handleLoadDraftCode(draftCode);
            }}
          />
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
            <button
              type="button"
              onClick={() => setOrderMode("MANUAL")}
              className="mt-5 inline-flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-extrabold text-amber-900 transition hover:bg-amber-100"
            >
              <ClipboardList className="h-4 w-4" />
              Or Take Manual Walk-In Order
            </button>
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
              <div className="mt-4 grid grid-cols-3 gap-1.5 rounded-2xl bg-slate-100 p-1">
                <button
                  type="button"
                  disabled={Boolean(pendingQrisOrder || pendingEdcOrder)}
                  onClick={() => {
                    setPaymentMethod("CASH");
                    setPaymentError(null);
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition sm:text-sm ${paymentMethod === "CASH"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-500 hover:text-slate-700"
                    }`}
                >
                  <Banknote className="h-4 w-4 text-emerald-600" />
                  Cash
                </button>
                <button
                  type="button"
                  disabled={Boolean(pendingEdcOrder)}
                  onClick={() => {
                    setPaymentMethod("QRIS");
                    setPaymentError(null);
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition sm:text-sm ${paymentMethod === "QRIS"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-500 hover:text-slate-700"
                    }`}
                >
                  <QrCode className="h-4 w-4 text-indigo-600" />
                  QRIS
                </button>
                <button
                  type="button"
                  disabled={Boolean(pendingQrisOrder)}
                  onClick={() => {
                    setPaymentMethod("EDC");
                    setPaymentError(null);
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition sm:text-sm ${paymentMethod === "EDC"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-500 hover:text-slate-700"
                    }`}
                >
                  <CreditCard className="h-4 w-4 text-sky-600" />
                  EDC
                </button>
              </div>

              {/* EDC PANEL (Integrated Terminal + Standalone Manual Fallback) */}
              {paymentMethod === "EDC" && (
                <div className="mt-4 space-y-3">
                  {edcMode === "INTEGRATED" ? (
                    <>
                      {!edcCharge ? (
                        <>
                          <div className="rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-xs text-sky-900">
                            Send{" "}
                            <strong className="font-extrabold">
                              {formatMoney(activeDraft.totalAmount, activeDraft.currencyCode)}
                            </strong>{" "}
                            directly to the connected EDC terminal. Once the guest taps/inserts
                            their card and the bank approves, receipts print automatically.
                          </div>

                          {paymentError && (
                            <div className="flex items-center gap-2 rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                              <AlertCircle className="h-4 w-4 shrink-0" />
                              <span>{paymentError}</span>
                            </div>
                          )}

                          <button
                            type="button"
                            disabled={processingPayment}
                            onClick={handleStartEdc}
                            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-sky-600 py-3.5 text-sm font-extrabold text-white shadow-sm hover:bg-sky-700 disabled:opacity-50"
                          >
                            {processingPayment ? (
                              <>
                                <Loader2 className="h-4 w-4 animate-spin" />
                                Sending to EDC Terminal...
                              </>
                            ) : (
                              <>
                                <CreditCard className="h-5 w-5" />
                                Send to EDC Terminal
                              </>
                            )}
                          </button>

                          <div className="text-center">
                            <button
                              type="button"
                              onClick={() => {
                                setEdcMode("MANUAL");
                                setPaymentError(null);
                              }}
                              className="text-xs font-semibold text-slate-500 underline-offset-2 hover:text-slate-800 hover:underline"
                            >
                              Switch to Standalone / Manual EDC
                            </button>
                          </div>
                        </>
                      ) : (
                        <div className="rounded-2xl border border-sky-200 bg-sky-50/60 p-4 text-center">
                          <div className="flex items-center justify-center gap-2 text-xs font-bold text-sky-800">
                            <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                            <span>Waiting for Card Tap on EDC Terminal...</span>
                          </div>

                          <div className="mx-auto mt-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-white text-sky-600 shadow-sm">
                            <CreditCard className="h-7 w-7 animate-pulse" />
                          </div>

                          <p className="mt-2.5 text-lg font-black text-slate-900">
                            {formatMoney(edcCharge.amount, activeDraft.currencyCode)}
                          </p>
                          <p className="mt-1 font-mono text-[11px] text-slate-500">
                            Terminal: {edcCharge.terminalId} · Ref: {edcCharge.edcReferenceId}
                          </p>
                          <p className="mt-1 text-[11px] text-sky-700">
                            Auto-confirming once the EDC machine approves the card.
                          </p>

                          {paymentError && (
                            <div className="mt-3 flex items-center gap-2 rounded-xl bg-rose-50 px-3 py-2 text-left text-xs font-semibold text-rose-700">
                              <AlertCircle className="h-4 w-4 shrink-0" />
                              <span>{paymentError}</span>
                            </div>
                          )}

                          {(!edcConfigured || edcCharge.isSimulated) && (
                            <div className="mt-3 space-y-2 rounded-xl border border-amber-200 bg-amber-50/80 p-3">
                              <p className="text-[11px] font-semibold text-amber-800">
                                Sandbox Mode (EDC provider credentials not yet configured)
                              </p>
                              <button
                                type="button"
                                disabled={processingPayment}
                                onClick={handleConfirmSandboxEdc}
                                className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"
                              >
                                <CheckCircle2 className="h-4 w-4" />
                                {processingPayment
                                  ? "Confirming..."
                                  : "Simulate EDC Approved (Sandbox)"}
                              </button>
                            </div>
                          )}

                          <button
                            type="button"
                            disabled={processingPayment}
                            onClick={handleCancelPendingEdc}
                            className="mt-3 w-full rounded-xl border border-slate-200 bg-white py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 hover:text-rose-700 disabled:opacity-50"
                          >
                            Cancel EDC Request
                          </button>
                        </div>
                      )}
                    </>
                  ) : (
                    <>
                      <div className="rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-xs text-sky-900">
                        Enter{" "}
                        <strong className="font-extrabold">
                          {formatMoney(activeDraft.totalAmount, activeDraft.currencyCode)}
                        </strong>{" "}
                        on your standalone EDC machine, wait for the <strong>APPROVED</strong> slip,
                        then confirm below.
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700">
                          EDC Bank / Machine
                        </label>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {["BCA", "Mandiri", "BRI", "BNI", "CIMB", "Other"].map((bank) => (
                            <button
                              key={bank}
                              type="button"
                              onClick={() => setEdcBank(bank)}
                              className={`rounded-lg border px-2.5 py-1.5 text-xs font-bold transition ${
                                edcBank === bank
                                  ? "border-sky-600 bg-sky-50 text-sky-900"
                                  : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                              }`}
                            >
                              {bank}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700">Card Type</label>
                        <div className="mt-1.5 grid grid-cols-2 gap-2">
                          {(["DEBIT", "CREDIT"] as const).map((ct) => (
                            <button
                              key={ct}
                              type="button"
                              onClick={() => setEdcCardType(ct)}
                              className={`rounded-xl border py-2 text-xs font-bold transition ${
                                edcCardType === ct
                                  ? "border-sky-600 bg-sky-50 text-sky-900"
                                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                              }`}
                            >
                              {ct === "DEBIT" ? "Debit Card" : "Credit Card"}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-xs font-bold text-slate-700">
                            Approval / Ref Code{" "}
                            <span className="font-normal text-slate-400">(opt.)</span>
                          </label>
                          <input
                            type="text"
                            maxLength={64}
                            value={edcApprovalCode}
                            onChange={(e) => setEdcApprovalCode(e.target.value.toUpperCase())}
                            placeholder="e.g. 123456"
                            className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs font-bold text-slate-900 focus:border-sky-600 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-slate-700">
                            Last 4 Digits{" "}
                            <span className="font-normal text-slate-400">(opt.)</span>
                          </label>
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={4}
                            value={edcCardLast4}
                            onChange={(e) =>
                              setEdcCardLast4(e.target.value.replace(/\D/g, "").slice(0, 4))
                            }
                            placeholder="e.g. 4321"
                            className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs font-bold text-slate-900 focus:border-sky-600 focus:outline-none"
                          />
                        </div>
                      </div>

                      {paymentError && (
                        <div className="flex items-center gap-2 rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                          <AlertCircle className="h-4 w-4 shrink-0" />
                          <span>{paymentError}</span>
                        </div>
                      )}

                      <button
                        type="button"
                        disabled={processingPayment}
                        onClick={handlePayEdc}
                        className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3.5 text-sm font-extrabold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"
                      >
                        {processingPayment ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            Processing...
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="h-4 w-4" />
                            Confirm EDC Paid &amp; Generate Outputs
                          </>
                        )}
                      </button>

                      <div className="text-center">
                        <button
                          type="button"
                          onClick={() => {
                            setEdcMode("INTEGRATED");
                            setPaymentError(null);
                          }}
                          className="text-xs font-semibold text-slate-500 underline-offset-2 hover:text-slate-800 hover:underline"
                        >
                          Back to Integrated EDC Terminal
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}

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
          className={`${historyClosing ? "animate-modal-backdrop-out" : "animate-modal-backdrop"
            } fixed inset-0 z-40 flex items-center justify-center bg-slate-950/60 p-4`}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`${historyClosing ? "animate-modal-fade-out" : "animate-modal-fade-in"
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
