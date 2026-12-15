"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Printer, QrCode, X } from "lucide-react";
import { fetchCmsEntranceQr } from "@/services/cms.service";

interface EntranceQrModalProps {
  onClose: () => void;
}

export default function EntranceQrModal({ onClose }: EntranceQrModalProps) {
  const [data, setData] = useState<{ menuUrl: string; qrDataUrl: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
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

  useEffect(() => {
    const originMenuUrl =
      typeof window !== "undefined" ? `${window.location.origin}/menu` : undefined;
    fetchCmsEntranceQr(originMenuUrl)
      .then((res) => setData({ menuUrl: res.menuUrl, qrDataUrl: res.qrDataUrl }))
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load QR"));
  }, []);

  return (
    <div
      onClick={requestClose}
      className={`${
        closing ? "animate-modal-backdrop-out" : "animate-modal-backdrop"
      } print-container fixed inset-0 z-50 !mt-0 flex items-center justify-center bg-slate-950/70 p-4`}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`${
          closing ? "animate-modal-fade-out" : "animate-modal-fade-in"
        } print-container w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-2xl`}
      >
        <div className="no-print flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2">
            <QrCode className="h-5 w-5 text-amber-700" />
            <h2 className="text-base font-extrabold text-slate-900">Entrance Menu QR</h2>
          </div>
          <button
            type="button"
            onClick={requestClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="print-container p-6 text-center">
          <p className="text-xs font-bold uppercase tracking-widest text-amber-700">
            Qimatu Coffee &amp; Eatery
          </p>
          <h3 className="mt-1 text-xl font-black text-slate-900">Scan to View Menu &amp; Order</h3>
          <p className="mt-1 text-xs text-slate-500">
            Pick your items on your phone, then show your Order QR at the cashier.
          </p>

          {error && (
            <p className="mt-4 rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</p>
          )}

          {data ? (
            <div className="mt-5 flex flex-col items-center">
              <img
                src={data.qrDataUrl}
                alt="Entrance Menu QR"
                className="h-64 w-64 rounded-2xl border-2 border-slate-200 p-2"
              />
              <p className="mt-3 break-all rounded-lg bg-slate-100 px-3 py-1.5 font-mono text-[11px] text-slate-600">
                {data.menuUrl}
              </p>
            </div>
          ) : (
            !error && <p className="py-16 text-sm text-slate-400">Generating QR...</p>
          )}
        </div>

        <div className="no-print flex gap-2 border-t border-slate-100 bg-slate-50 px-5 py-4">
          {data && (
            <a
              href={data.qrDataUrl}
              download="qimatu-entrance-menu-qr.png"
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
            >
              <Download className="h-4 w-4" />
              Download PNG
            </a>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-amber-700 px-3 py-2.5 text-xs font-bold text-white hover:bg-amber-800"
          >
            <Printer className="h-4 w-4" />
            Print Poster
          </button>
        </div>
      </div>
    </div>
  );
}
