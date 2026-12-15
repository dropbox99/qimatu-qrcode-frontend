"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Edit2, KeyRound, Lock, Plus, Trash2, X, XCircle } from "lucide-react";
import { useCmsAuth } from "@/components/cms/CmsShell";
import type { CashierPinRecord } from "@/model/cms.types";
import {
  createCashierPin,
  deleteCashierPin,
  fetchCashierPins,
  updateCashierPin,
} from "@/services/cms.service";

interface PinFormState {
  label: string;
  pin: string;
  isActive: boolean;
}

const EMPTY_FORM: PinFormState = {
  label: "",
  pin: "",
  isActive: true,
};

export default function CmsCashierPinsPage() {
  const { canManage } = useCmsAuth();
  const canEditPins = canManage("cashierPins");
  const [pins, setPins] = useState<CashierPinRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingPin, setEditingPin] = useState<CashierPinRecord | null>(null);
  const [form, setForm] = useState<PinFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const loadPins = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchCashierPins();
      setPins(res.pins);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load cashier PINs.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPins();
  }, [loadPins]);

  function openCreateModal() {
    setEditingPin(null);
    setForm(EMPTY_FORM);
    setError(null);
    setModalOpen(true);
  }

  function openEditModal(target: CashierPinRecord) {
    setEditingPin(target);
    setForm({
      label: target.label,
      pin: "",
      isActive: target.isActive,
    });
    setError(null);
    setModalOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingPin && !/^\d{4}$/.test(form.pin.trim())) {
      setError("Cashier PIN must be exactly 4 numeric digits.");
      return;
    }
    if (editingPin && form.pin.trim().length > 0 && !/^\d{4}$/.test(form.pin.trim())) {
      setError("New Cashier PIN must be exactly 4 numeric digits.");
      return;
    }

    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      if (editingPin) {
        const payload: Parameters<typeof updateCashierPin>[1] = {
          label: form.label.trim(),
          isActive: form.isActive,
        };
        if (form.pin.trim().length > 0) {
          payload.pin = form.pin.trim();
        }
        await updateCashierPin(editingPin.id, payload);
        setNotice(`Updated cashier PIN "${form.label.trim()}".`);
      } else {
        await createCashierPin({
          label: form.label.trim(),
          pin: form.pin.trim(),
          isActive: form.isActive,
        });
        setNotice(`Created cashier PIN "${form.label.trim()}".`);
      }
      setModalOpen(false);
      await loadPins();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save cashier PIN.");
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(target: CashierPinRecord) {
    setError(null);
    setNotice(null);
    try {
      await updateCashierPin(target.id, { isActive: !target.isActive });
      setNotice(
        `"${target.label}" is now ${!target.isActive ? "active" : "disabled (sessions signed out)"}.`
      );
      await loadPins();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to toggle cashier PIN.");
    }
  }

  async function handleDelete(target: CashierPinRecord) {
    if (
      !window.confirm(
        `Delete cashier PIN "${target.label}"? Any active cashier session using this PIN will be signed out.`
      )
    ) {
      return;
    }
    setError(null);
    setNotice(null);
    try {
      await deleteCashierPin(target.id);
      setNotice(`Deleted cashier PIN "${target.label}".`);
      await loadPins();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete cashier PIN.");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Cashier PINs</h1>
          <p className="text-sm text-slate-500">
            Manage 4-digit numeric PINs used by cashiers to sign in without a password
          </p>
        </div>
        {canEditPins && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 rounded-xl bg-amber-700 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-amber-800"
          >
            <Plus className="h-4 w-4" />
            Add Cashier PIN
          </button>
        )}
      </div>

      {!canEditPins && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900">
          <Lock className="h-4 w-4 shrink-0 text-amber-700" />
          View-only mode: your role does not have permission to create, edit, or delete cashier PINs.
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
          {notice}
        </div>
      )}

      {loading ? (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="divide-y divide-slate-100">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex items-center justify-between px-5 py-4">
                <div className="h-4 w-36 animate-pulse rounded bg-slate-200" />
                <div className="h-4 w-24 animate-pulse rounded bg-slate-100" />
                <div className="h-5 w-16 animate-pulse rounded-full bg-slate-100" />
                <div className="h-4 w-28 animate-pulse rounded bg-slate-100" />
                <div className="h-7 w-24 animate-pulse rounded-lg bg-slate-100" />
              </div>
            ))}
          </div>
        </div>
      ) : pins.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <KeyRound className="mx-auto h-8 w-8 text-slate-400" />
          <p className="mt-2 text-sm font-bold text-slate-700">No Cashier PINs Configured</p>
          <p className="mt-1 text-xs text-slate-500">
            Add at least one active PIN so cashiers can access the Cashier Monitor.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Cashier Label</th>
                  <th className="px-4 py-3">PIN</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Last Used</th>
                  {canEditPins && <th className="px-4 py-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pins.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/80">
                    <td className="whitespace-nowrap px-4 py-3.5">
                      <div className="flex items-center gap-2.5">
                        <div
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                            item.isActive
                              ? "bg-amber-50 text-amber-700"
                              : "bg-slate-100 text-slate-400"
                          }`}
                        >
                          <KeyRound className="h-4 w-4" />
                        </div>
                        <span className="text-sm font-extrabold text-slate-900">{item.label}</span>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-base tracking-[0.25em] text-slate-700">
                          {item.maskedPin}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          ({item.pinLength} digits)
                        </span>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                          item.isActive
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {item.isActive ? (
                          <CheckCircle2 className="h-3 w-3" />
                        ) : (
                          <XCircle className="h-3 w-3" />
                        )}
                        {item.isActive ? "Active" : "Disabled"}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-slate-500">
                      {item.lastUsedAt
                        ? new Date(item.lastUsedAt).toLocaleString("id-ID", {
                            dateStyle: "short",
                            timeStyle: "short",
                          })
                        : "Never used yet"}
                    </td>
                    {canEditPins && (
                      <td className="whitespace-nowrap px-4 py-3.5 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleToggleActive(item)}
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                          >
                            {item.isActive ? "Disable" : "Enable"}
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50"
                            title="Edit label or change PIN"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(item)}
                            className="rounded-lg border border-rose-200 bg-white p-1.5 text-rose-600 hover:bg-rose-50"
                            title="Delete PIN"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleSubmit}
            className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-extrabold text-slate-900">
                {editingPin ? "Edit Cashier PIN" : "New Cashier PIN"}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Cashier Label / Name *
                </label>
                <input
                  type="text"
                  required
                  value={form.label}
                  onChange={(e) => setForm((p) => ({ ...p, label: e.target.value }))}
                  placeholder="e.g. Main Cashier, Shift Pagi"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  {editingPin
                    ? "New PIN (4 digits, leave blank to keep current)"
                    : "PIN Number (4 digits) *"}
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  pattern="\d{4}"
                  minLength={4}
                  maxLength={4}
                  required={!editingPin}
                  value={form.pin}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, "").slice(0, 4);
                    setForm((p) => ({ ...p, pin: digits }));
                  }}
                  placeholder={editingPin ? "Leave blank to keep PIN" : "e.g. 1234"}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-base tracking-[0.3em] text-slate-900 placeholder:font-sans placeholder:text-xs placeholder:tracking-normal focus:border-amber-600 focus:outline-none"
                />
              </div>

              <label className="flex items-center gap-2 pt-1 text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => setForm((p) => ({ ...p, isActive: e.target.checked }))}
                  className="h-4 w-4 rounded border-slate-300 text-amber-700 focus:ring-amber-600"
                />
                PIN is active
              </label>
            </div>

            {error && (
              <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                {error}
              </p>
            )}

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-amber-700 px-4 py-2 text-xs font-bold text-white hover:bg-amber-800 disabled:opacity-50"
              >
                {saving ? "Saving..." : editingPin ? "Save Changes" : "Create PIN"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
