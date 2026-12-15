"use client";

import { useEffect, useState } from "react";
import { Lock, Save } from "lucide-react";
import { useCmsAuth } from "@/components/cms/CmsShell";
import { fetchCmsSettings, updateCmsSettings } from "@/services/cms.service";

export default function CmsSettingsPage() {
  const { canManage } = useCmsAuth();
  const canEditSettings = canManage("settings");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const [form, setForm] = useState({
    cafeName: "",
    address: "",
    phone: "",
    currencyCode: "IDR",
    taxRatePercent: "10",
    serviceChargePercent: "5",
    receiptFooterText: "",
  });

  useEffect(() => {
    fetchCmsSettings()
      .then(({ settings }) => {
        setForm({
          cafeName: settings.cafeName,
          address: settings.address ?? "",
          phone: settings.phone ?? "",
          currencyCode: settings.currencyCode,
          taxRatePercent: String(settings.taxRateBps / 100),
          serviceChargePercent: String(settings.serviceChargeBps / 100),
          receiptFooterText: settings.receiptFooterText ?? "",
        });
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load settings."))
      .finally(() => setLoading(false));
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSavedNotice(null);
    try {
      const taxRateBps = Math.max(0, Math.min(5000, Math.round((Number(form.taxRatePercent) || 0) * 100)));
      const serviceChargeBps = Math.max(
        0,
        Math.min(5000, Math.round((Number(form.serviceChargePercent) || 0) * 100))
      );

      await updateCmsSettings({
        cafeName: form.cafeName.trim(),
        address: form.address.trim() || null,
        phone: form.phone.trim() || null,
        currencyCode: form.currencyCode.trim().toUpperCase(),
        taxRateBps,
        serviceChargeBps,
        receiptFooterText: form.receiptFooterText.trim() || null,
      });
      setSavedNotice("Cafe settings updated successfully.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save settings.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="space-y-1.5">
          <div className="h-7 w-40 animate-pulse rounded-lg bg-slate-200" />
          <div className="h-4 w-80 animate-pulse rounded bg-slate-200/70" />
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2">
            <div className="space-y-1.5">
              <div className="h-3 w-20 animate-pulse rounded bg-slate-200" />
              <div className="h-10 w-full animate-pulse rounded-xl bg-slate-100" />
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <div className="h-3 w-16 animate-pulse rounded bg-slate-200" />
                <div className="h-10 w-full animate-pulse rounded-xl bg-slate-100" />
              </div>
              <div className="space-y-1.5">
                <div className="h-3 w-28 animate-pulse rounded bg-slate-200" />
                <div className="h-10 w-full animate-pulse rounded-xl bg-slate-100" />
              </div>
            </div>
            <div className="space-y-1.5">
              <div className="h-3 w-20 animate-pulse rounded bg-slate-200" />
              <div className="h-16 w-full animate-pulse rounded-xl bg-slate-100" />
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <div className="h-3 w-28 animate-pulse rounded bg-slate-200" />
                <div className="h-10 w-full animate-pulse rounded-xl bg-slate-100" />
              </div>
              <div className="space-y-1.5">
                <div className="h-3 w-28 animate-pulse rounded bg-slate-200" />
                <div className="h-10 w-full animate-pulse rounded-xl bg-slate-100" />
              </div>
            </div>
            <div className="space-y-1.5">
              <div className="h-3 w-32 animate-pulse rounded bg-slate-200" />
              <div className="h-20 w-full animate-pulse rounded-xl bg-slate-100" />
            </div>
            <div className="h-10 w-36 animate-pulse rounded-xl bg-slate-200" />
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="h-3.5 w-28 animate-pulse rounded bg-slate-200" />
            <div className="mt-4 h-64 animate-pulse rounded-xl border border-dashed border-slate-200 bg-slate-50" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">Cafe Settings</h1>
        <p className="text-sm text-slate-500">
          Configure cafe identity, currency, tax & service charge rates, and printed bill footer
        </p>
      </div>

      {!canEditSettings && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900">
          <Lock className="h-4 w-4 shrink-0 text-amber-700" />
          View-only mode: your role does not have permission to update cafe settings.
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
          {error}
        </div>
      )}
      {savedNotice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
          {savedNotice}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <form
          onSubmit={handleSave}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2"
        >
          <div>
            <label className="block text-xs font-semibold text-slate-700">Cafe Name *</label>
            <input
              type="text"
              required
              value={form.cafeName}
              onChange={(e) => setForm((p) => ({ ...p, cafeName: e.target.value }))}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Phone</label>
              <input
                type="text"
                value={form.phone}
                onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                placeholder="+62 21 555 0199"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Currency Code (3 letters) *
              </label>
              <input
                type="text"
                required
                maxLength={3}
                value={form.currencyCode}
                onChange={(e) =>
                  setForm((p) => ({ ...p, currencyCode: e.target.value.toUpperCase() }))
                }
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 font-mono text-sm uppercase text-slate-900 focus:border-amber-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Address</label>
            <textarea
              rows={2}
              value={form.address}
              onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Tax Rate (% PB1 / VAT)
              </label>
              <input
                type="number"
                step="0.5"
                min={0}
                max={50}
                value={form.taxRatePercent}
                onChange={(e) => setForm((p) => ({ ...p, taxRatePercent: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Service Charge (%)
              </label>
              <input
                type="number"
                step="0.5"
                min={0}
                max={50}
                value={form.serviceChargePercent}
                onChange={(e) => setForm((p) => ({ ...p, serviceChargePercent: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Receipt Footer Text
            </label>
            <textarea
              rows={3}
              value={form.receiptFooterText}
              onChange={(e) => setForm((p) => ({ ...p, receiptFooterText: e.target.value }))}
              placeholder="Thank you for visiting!"
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
            />
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={saving || !canEditSettings}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-700 px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-amber-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {saving ? "Saving..." : "Save Settings"}
            </button>
          </div>
        </form>

        {/* Live Receipt Preview */}
        <aside className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
            Receipt Preview
          </h2>
          <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 font-mono text-xs text-slate-800">
            <div className="text-center">
              <p className="text-sm font-bold">{form.cafeName || "Cafe Name"}</p>
              {form.address && <p className="mt-0.5 text-[11px] text-slate-600">{form.address}</p>}
              {form.phone && <p className="text-[11px] text-slate-600">{form.phone}</p>}
            </div>
            <div className="my-3 border-t border-dashed border-slate-300" />
            <div className="space-y-1 text-[11px]">
              <div className="flex justify-between">
                <span>1x Spanish Latte</span>
                <span>38.000</span>
              </div>
              <div className="flex justify-between text-slate-500">
                <span>Service ({form.serviceChargePercent || 0}%)</span>
                <span>{Math.round(38000 * ((Number(form.serviceChargePercent) || 0) / 100)).toLocaleString()}</span>
              </div>
              <div className="flex justify-between text-slate-500">
                <span>Tax ({form.taxRatePercent || 0}%)</span>
                <span>
                  {Math.round(
                    (38000 + 38000 * ((Number(form.serviceChargePercent) || 0) / 100)) *
                      ((Number(form.taxRatePercent) || 0) / 100)
                  ).toLocaleString()}
                </span>
              </div>
            </div>
            <div className="my-3 border-t border-dashed border-slate-300" />
            <p className="whitespace-pre-line text-center text-[11px] text-slate-600">
              {form.receiptFooterText || "Receipt footer text..."}
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
