"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ImageIcon, Minus, Plus, X } from "lucide-react";
import type { MenuItem } from "@/model/types";
import { formatMoney } from "@/utils/common";

interface ModifierModalProps {
  item: MenuItem;
  currencyCode: string;
  onClose: () => void;
  onConfirm: (optionIds: string[], quantity: number, specialInstructions: string) => void;
}

export default function ModifierModal({
  item,
  currencyCode,
  onClose,
  onConfirm,
}: ModifierModalProps) {
  const [selectedByGroup, setSelectedByGroup] = useState<Record<string, string[]>>(() => {
    const initial: Record<string, string[]> = {};
    for (const grp of item.modifierGroups) {
      const defaults = grp.options.filter((o) => o.isDefault).map((o) => o.id);
      if (defaults.length > 0) {
        initial[grp.id] = grp.selectionType === "SINGLE" ? [defaults[0]] : defaults;
      } else if (grp.isRequired && grp.options.length > 0) {
        initial[grp.id] = [grp.options[0].id];
      } else {
        initial[grp.id] = [];
      }
    }
    return initial;
  });

  const [quantity, setQuantity] = useState(1);
  const [specialInstructions, setSpecialInstructions] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [closing, setClosing] = useState(false);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

  function requestClose(afterClose?: () => void) {
    if (closing) return;
    setClosing(true);
    closeTimerRef.current = setTimeout(() => {
      if (afterClose) {
        afterClose();
      } else {
        onClose();
      }
    }, 220);
  }

  const selectedOptionIds = useMemo(
    () => Object.values(selectedByGroup).flat(),
    [selectedByGroup]
  );

  const unitPrice = useMemo(() => {
    const allOptions = item.modifierGroups.flatMap((g) => g.options);
    const delta = selectedOptionIds.reduce((sum, id) => {
      const found = allOptions.find((o) => o.id === id);
      return sum + (found?.priceDelta ?? 0);
    }, 0);
    return item.basePrice + delta;
  }, [item, selectedOptionIds]);

  function toggleOption(groupId: string, optionId: string, selectionType: "SINGLE" | "MULTIPLE", maxSelections: number) {
    setError(null);
    setSelectedByGroup((prev) => {
      const current = prev[groupId] ?? [];
      if (selectionType === "SINGLE") {
        return { ...prev, [groupId]: [optionId] };
      }
      if (current.includes(optionId)) {
        return { ...prev, [groupId]: current.filter((id) => id !== optionId) };
      }
      if (maxSelections > 0 && current.length >= maxSelections) {
        setError(`You can select at most ${maxSelections} options for this group.`);
        return prev;
      }
      return { ...prev, [groupId]: [...current, optionId] };
    });
  }

  function handleConfirm() {
    for (const grp of item.modifierGroups) {
      const chosen = selectedByGroup[grp.id] ?? [];
      const minReq = grp.isRequired ? Math.max(1, grp.minSelections) : grp.minSelections;
      if (chosen.length < minReq) {
        setError(`Please select ${grp.name}.`);
        return;
      }
    }
    requestClose(() => onConfirm(selectedOptionIds, quantity, specialInstructions.trim()));
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      onClick={() => requestClose()}
      className={`${
        closing ? "animate-modal-backdrop-out" : "animate-modal-backdrop"
      } fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 sm:items-center sm:p-4`}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`${
          closing ? "animate-modal-slide-down" : "animate-modal-slide-up"
        } flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl`}
      >
        {/* Scrollable Preview + Details + Modifiers */}
        <div className="flex-1 overflow-y-auto overscroll-contain">
          {/* Menu Item Image Space */}
          <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-100">
            {item.imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={item.imageUrl}
                alt={item.name}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-gradient-to-br from-slate-100 to-slate-200/70 text-slate-400">
                <ImageIcon className="h-9 w-9" />
                <span className="text-xs font-medium">No photo available</span>
              </div>
            )}

            <button
              type="button"
              onClick={() => requestClose()}
              className="absolute right-3 top-3 rounded-full bg-white/90 p-1.5 text-slate-700 shadow-sm backdrop-blur hover:bg-white"
              aria-label="Close"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Item Header */}
          <div className="border-b border-slate-100 px-5 py-4">
            <div className="flex items-start justify-between gap-3">
              <h3 className="text-lg font-bold text-slate-900">{item.name}</h3>
              <span className="shrink-0 text-base font-extrabold text-amber-700">
                {formatMoney(item.basePrice, currencyCode)}
              </span>
            </div>
            {item.description && (
              <p className="mt-1 text-sm leading-relaxed text-slate-500">{item.description}</p>
            )}
          </div>

          {/* Body */}
          <div className="space-y-5 px-5 py-4">
          {item.modifierGroups.map((grp) => {
            const chosen = selectedByGroup[grp.id] ?? [];
            return (
              <div key={grp.id} className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-slate-800">{grp.name}</span>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                    {grp.isRequired ? "Required" : "Optional"}
                    {grp.selectionType === "MULTIPLE" && grp.maxSelections > 0
                      ? ` · Max ${grp.maxSelections}`
                      : ""}
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {grp.options.map((opt) => {
                    const isSelected = chosen.includes(opt.id);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          toggleOption(grp.id, opt.id, grp.selectionType, grp.maxSelections)
                        }
                        className={`flex items-center justify-between rounded-xl border px-3 py-2.5 text-left text-sm transition ${
                          isSelected
                            ? "border-amber-600 bg-amber-50 font-semibold text-amber-900"
                            : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
                        }`}
                      >
                        <span>{opt.name}</span>
                        {opt.priceDelta > 0 && (
                          <span className="ml-2 text-xs font-medium text-amber-700">
                            +{formatMoney(opt.priceDelta, currencyCode)}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}

          <div>
            <label className="block text-sm font-semibold text-slate-800">
              Special Instructions <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <input
              type="text"
              maxLength={200}
              value={specialInstructions}
              onChange={(e) => setSpecialInstructions(e.target.value)}
              placeholder="e.g. No peanuts, separate sauce..."
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none"
            />
          </div>

          {error && (
            <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              {error}
            </p>
          )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-slate-100 bg-slate-50 px-5 py-4">
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-2 py-1">
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
              aria-label="Decrease quantity"
            >
              <Minus className="h-4 w-4" />
            </button>
            <span className="w-7 text-center text-sm font-bold text-slate-900">{quantity}</span>
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.min(50, q + 1))}
              className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
              aria-label="Increase quantity"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleConfirm}
            className="flex-1 rounded-xl bg-amber-700 px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-amber-800"
          >
            Add to Order · {formatMoney(unitPrice * quantity, currencyCode)}
          </button>
        </div>
      </div>
    </div>
  );
}
