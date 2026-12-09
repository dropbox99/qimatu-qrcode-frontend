"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { Camera, ImageUp, RefreshCw, X } from "lucide-react";

interface DetectedBarcode {
  rawValue?: string;
}

interface NativeBarcodeDetector {
  detect(source: HTMLVideoElement | HTMLCanvasElement): Promise<DetectedBarcode[]>;
}

declare global {
  interface Window {
    BarcodeDetector?: new (options?: { formats?: string[] }) => NativeBarcodeDetector;
  }
}

interface CameraQrScannerModalProps {
  onScan: (decodedText: string) => void;
  onClose: () => void;
}

export default function CameraQrScannerModal({ onScan, onClose }: CameraQrScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scannedRef = useRef(false);

  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
  const [cameraReady, setCameraReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [closing, setClosing] = useState(false);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
  }, []);

  const requestClose = useCallback(
    (afterClose?: () => void) => {
      if (closing) return;
      stopCamera();
      setClosing(true);
      closeTimerRef.current = setTimeout(() => {
        if (afterClose) {
          afterClose();
        } else {
          onClose();
        }
      }, 200);
    },
    [closing, onClose, stopCamera]
  );

  useEffect(() => {
    return () => {
      stopCamera();
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, [stopCamera]);

  useEffect(() => {
    let cancelled = false;
    scannedRef.current = false;
    setCameraReady(false);
    setError(null);
    stopCamera();

    async function startCamera() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError(
          "Camera API is unavailable in this browser/context. Use HTTPS or localhost, or upload a QR image below."
        );
        return;
      }

      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: facingMode },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
            audio: false,
          });
        } catch {
          // Fallback to any available camera
          stream = await navigator.mediaDevices.getUserMedia({
            video: { width: { ideal: 1280 }, height: { ideal: 720 } },
            audio: false,
          });
        }

        if (cancelled) {
          for (const track of stream.getTracks()) track.stop();
          return;
        }

        streamRef.current = stream;
        const video = videoRef.current;
        if (!video) return;

        video.srcObject = stream;
        await video.play();
        setCameraReady(true);

        // Prefer native hardware-accelerated BarcodeDetector when available (Chrome/Brave/Edge/Android)
        let nativeDetector: NativeBarcodeDetector | null = null;
        if (typeof window !== "undefined" && typeof window.BarcodeDetector === "function") {
          try {
            nativeDetector = new window.BarcodeDetector({ formats: ["qr_code"] });
          } catch {
            nativeDetector = null;
          }
        }

        let lastScanAt = 0;
        let inFlight = false;
        let toggleCrop = false;

        const scanTick = async (now: number) => {
          if (cancelled || scannedRef.current) return;
          rafRef.current = requestAnimationFrame(scanTick);

          if (inFlight || now - lastScanAt < 75) return;
          const v = videoRef.current;
          if (!v || v.readyState < v.HAVE_CURRENT_DATA || v.videoWidth === 0 || v.videoHeight === 0) {
            return;
          }

          lastScanAt = now;
          inFlight = true;

          try {
            let decoded: string | null = null;

            if (nativeDetector) {
              try {
                const hits = await nativeDetector.detect(v);
                const val = hits[0]?.rawValue?.trim();
                if (val) decoded = val;
              } catch {
                // Fall through to jsQR if native detect throws
              }
            }

            if (!decoded) {
              const canvas = canvasRef.current;
              if (canvas) {
                const ctx = canvas.getContext("2d", { willReadFrequently: true });
                if (ctx) {
                  // Alternate between center-cropped high-detail region and full frame
                  toggleCrop = !toggleCrop;
                  if (toggleCrop) {
                    const cropSize = Math.round(Math.min(v.videoWidth, v.videoHeight) * 0.72);
                    const sx = Math.round((v.videoWidth - cropSize) / 2);
                    const sy = Math.round((v.videoHeight - cropSize) / 2);
                    const target = Math.min(640, cropSize);
                    canvas.width = target;
                    canvas.height = target;
                    ctx.drawImage(v, sx, sy, cropSize, cropSize, 0, 0, target, target);
                  } else {
                    const scale = Math.min(1, 720 / Math.max(v.videoWidth, v.videoHeight));
                    canvas.width = Math.max(1, Math.round(v.videoWidth * scale));
                    canvas.height = Math.max(1, Math.round(v.videoHeight * scale));
                    ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
                  }
                  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
                  const code = jsQR(imageData.data, imageData.width, imageData.height, {
                    inversionAttempts: "attemptBoth",
                  });
                  if (code?.data) decoded = code.data.trim();
                }
              }
            }

            if (decoded && !scannedRef.current) {
              scannedRef.current = true;
              requestClose(() => onScan(decoded!));
            }
          } finally {
            inFlight = false;
          }
        };

        rafRef.current = requestAnimationFrame(scanTick);
      } catch (err) {
        if (cancelled) return;
        const msg =
          err instanceof Error && err.name === "NotAllowedError"
            ? "Camera permission denied. Allow camera access in your browser, or upload a QR image below."
            : "Could not access camera. Make sure no other app is using it, or upload a QR image below.";
        setError(msg);
      }
    }

    startCamera();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [facingMode, onScan, requestClose, stopCamera]);

  function handleQrImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          setError("Could not decode image.");
          return;
        }
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(imageData.data, imageData.width, imageData.height);
        if (code?.data) {
          scannedRef.current = true;
          const decoded = code.data.trim();
          requestClose(() => onScan(decoded));
        } else {
          setError("No QR code detected in that image. Try a clearer crop of the Order QR.");
        }
      };
      img.onerror = () => setError("Invalid image file.");
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      onClick={() => requestClose()}
      className={`${
        closing ? "animate-modal-backdrop-out" : "animate-modal-backdrop"
      } fixed inset-0 z-50 !mt-0 flex items-center justify-center bg-slate-950/75 p-4`}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`${
          closing ? "animate-modal-fade-out" : "animate-modal-fade-in"
        } w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-2xl`}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2">
            <Camera className="h-5 w-5 text-amber-700" />
            <div>
              <h2 className="text-base font-extrabold text-slate-900">Scan Guest Order QR</h2>
              <p className="text-[11px] text-slate-500">
                Hold the guest&apos;s QR code in front of the camera
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => requestClose()}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
            aria-label="Close scanner"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5">
          {/* Live Camera Viewport */}
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-slate-900">
            <video
              ref={videoRef}
              playsInline
              muted
              className="h-full w-full object-cover"
            />
            <canvas ref={canvasRef} className="hidden" />

            {/* Viewfinder Corners */}
            {cameraReady && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="relative h-48 w-48">
                  <span className="absolute left-0 top-0 h-7 w-7 rounded-tl-xl border-l-4 border-t-4 border-amber-400" />
                  <span className="absolute right-0 top-0 h-7 w-7 rounded-tr-xl border-r-4 border-t-4 border-amber-400" />
                  <span className="absolute bottom-0 left-0 h-7 w-7 rounded-bl-xl border-b-4 border-l-4 border-amber-400" />
                  <span className="absolute bottom-0 right-0 h-7 w-7 rounded-br-xl border-b-4 border-r-4 border-amber-400" />
                </div>
              </div>
            )}

            {!cameraReady && !error && (
              <div className="absolute inset-0 flex items-center justify-center text-xs font-semibold text-slate-300">
                Starting camera...
              </div>
            )}
          </div>

          {error && (
            <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              {error}
            </p>
          )}

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setFacingMode((m) => (m === "environment" ? "user" : "environment"))}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Switch Camera
            </button>

            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100">
              <ImageUp className="h-3.5 w-3.5" />
              Upload QR Image
              <input
                type="file"
                accept="image/*"
                onChange={handleQrImageUpload}
                className="hidden"
              />
            </label>
          </div>
        </div>
      </div>
    </div>
  );
}
