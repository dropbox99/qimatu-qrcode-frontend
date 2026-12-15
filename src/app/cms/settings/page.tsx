"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Lock, Plus, Save, ShieldCheck, Wifi, X } from "lucide-react";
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
    ipWhitelistEnabled: false,
    ipWhitelistCms: false,
    allowedStaffIps: [] as string[],
  });
  const [newIpInput, setNewIpInput] = useState("");
  const [currentClientIp, setCurrentClientIp] = useState("");
  const [envAllowedStaffIps, setEnvAllowedStaffIps] = useState<string[]>([]);
  const [ipWhitelistBypass, setIpWhitelistBypass] = useState(false);

  useEffect(() => {
    fetchCmsSettings()
      .then((res) => {
        const { settings } = res;
        setForm({
          cafeName: settings.cafeName,
          address: settings.address ?? "",
          phone: settings.phone ?? "",
          currencyCode: settings.currencyCode,
          taxRatePercent: String(settings.taxRateBps / 100),
          serviceChargePercent: String(settings.serviceChargeBps / 100),
          receiptFooterText: settings.receiptFooterText ?? "",
          ipWhitelistEnabled: Boolean(settings.ipWhitelistEnabled),
          ipWhitelistCms: Boolean(settings.ipWhitelistCms),
          allowedStaffIps: Array.isArray(settings.allowedStaffIps) ? settings.allowedStaffIps : [],
        });
        setCurrentClientIp(res.currentClientIp ?? "");
        setEnvAllowedStaffIps(res.envAllowedStaffIps ?? []);
        setIpWhitelistBypass(Boolean(res.ipWhitelistBypass));
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load settings."))
      .finally(() => setLoading(false));
  }, []);

  function handleAddIp(ipToAdd?: string) {
    const candidate = (ipToAdd ?? newIpInput).trim();
    if (!candidate) return;
    setError(null);
    setForm((prev) => {
      if (prev.allowedStaffIps.includes(candidate)) return prev;
      return { ...prev, allowedStaffIps: [...prev.allowedStaffIps, candidate] };
    });
    if (!ipToAdd) setNewIpInput("");
  }

  function handleRemoveIp(ip: string) {
    setForm((prev) => ({
      ...prev,
      allowedStaffIps: prev.allowedStaffIps.filter((item) => item !== ip),
    }));
  }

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

      const res = await updateCmsSettings({
        cafeName: form.cafeName.trim(),
        address: form.address.trim() || null,
        phone: form.phone.trim() || null,
        currencyCode: form.currencyCode.trim().toUpperCase(),
        taxRateBps,
        serviceChargeBps,
        receiptFooterText: form.receiptFooterText.trim() || null,
        ipWhitelistEnabled: form.ipWhitelistEnabled,
        ipWhitelistCms: form.ipWhitelistCms,
        allowedStaffIps: form.allowedStaffIps,
      });
      setForm((prev) => ({
        ...prev,
        ipWhitelistEnabled: Boolean(res.settings.ipWhitelistEnabled),
        ipWhitelistCms: Boolean(res.settings.ipWhitelistCms),
        allowedStaffIps: Array.isArray(res.settings.allowedStaffIps)
          ? res.settings.allowedStaffIps
          : prev.allowedStaffIps,
      }));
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

          {/* Staff Wi-Fi IP Whitelist */}
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
                  <Wifi className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">
                    Staff Wi-Fi IP Whitelist
                  </h3>
                  <p className="text-xs text-slate-500">
                    Restrict <strong>Cashier POS (/cashier)</strong> to your cafe&apos;s staff Wi-Fi
                    IP(s). Guests on 4G/5G can still order at <code>/menu</code>.
                  </p>
                </div>
              </div>

              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-slate-700">
                <input
                  type="checkbox"
                  disabled={!canEditSettings}
                  checked={form.ipWhitelistEnabled}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, ipWhitelistEnabled: e.target.checked }))
                  }
                  className="h-4 w-4 rounded border-slate-300 text-amber-700 focus:ring-amber-600"
                />
                <span>{form.ipWhitelistEnabled ? "Enabled" : "Disabled"}</span>
              </label>
            </div>

            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs">
              <input
                type="checkbox"
                disabled={!canEditSettings || !form.ipWhitelistEnabled}
                checked={form.ipWhitelistCms}
                onChange={(e) =>
                  setForm((p) => ({ ...p, ipWhitelistCms: e.target.checked }))
                }
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-amber-700 focus:ring-amber-600 disabled:opacity-50"
              />
              <div>
                <span className="font-bold text-slate-800">
                  Also restrict CMS (<code>/cms</code>) to staff Wi-Fi
                </span>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Leave unchecked if your cafe uses a dynamic ISP IP — that way the Owner can still
                  log in and click <strong>+ Add My Current IP</strong> if the router restarts.
                </p>
              </div>
            </label>

            {ipWhitelistBypass && (
              <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
                <span>
                  <code>IP_WHITELIST_BYPASS=true</code> is active on the server. IP checks are
                  currently bypassed.
                </span>
              </div>
            )}

            {currentClientIp && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs">
                <div className="flex items-center gap-2 text-slate-600">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                  <span>
                    Your current IP:{" "}
                    <strong className="font-mono text-slate-900">{currentClientIp}</strong>
                  </span>
                </div>
                <button
                  type="button"
                  disabled={
                    !canEditSettings || form.allowedStaffIps.includes(currentClientIp)
                  }
                  onClick={() => handleAddIp(currentClientIp)}
                  className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-900 hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {form.allowedStaffIps.includes(currentClientIp)
                    ? "Already Whitelisted"
                    : "+ Add My Current IP"}
                </button>
              </div>
            )}

            {form.ipWhitelistEnabled &&
              form.ipWhitelistCms &&
              currentClientIp &&
              !form.allowedStaffIps.includes(currentClientIp) &&
              !envAllowedStaffIps.includes(currentClientIp) && (
                <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <span>
                    Warning: Your current IP (<code>{currentClientIp}</code>) is not in the
                    whitelist and CMS restriction is checked. Click{" "}
                    <strong>+ Add My Current IP</strong> before saving or you will be locked out of
                    CMS on this network.
                  </span>
                </div>
              )}

            <div className="flex gap-2">
              <input
                type="text"
                disabled={!canEditSettings}
                value={newIpInput}
                onChange={(e) => setNewIpInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddIp();
                  }
                }}
                placeholder="e.g. 103.45.67.89 or 103.45.67.0/24"
                className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-amber-600 focus:outline-none disabled:opacity-50"
              />
              <button
                type="button"
                disabled={!canEditSettings || !newIpInput.trim()}
                onClick={() => handleAddIp()}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" />
                Add IP
              </button>
            </div>

            {form.allowedStaffIps.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {form.allowedStaffIps.map((ip) => (
                  <span
                    key={ip}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-mono text-xs font-semibold text-slate-800"
                  >
                    {ip}
                    {canEditSettings && (
                      <button
                        type="button"
                        onClick={() => handleRemoveIp(ip)}
                        className="text-slate-400 hover:text-rose-600"
                        aria-label={`Remove ${ip}`}
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400">
                No staff Wi-Fi IPs added yet. Add your cafe&apos;s public IP before enabling.
              </p>
            )}

            {envAllowedStaffIps.length > 0 && (
              <div className="text-[11px] text-slate-500">
                Always allowed via server env (<code>ALLOWED_STAFF_IPS</code>):{" "}
                <span className="font-mono font-semibold text-slate-700">
                  {envAllowedStaffIps.join(", ")}
                </span>
              </div>
            )}
          </div>

          <div className="space-y-3 pt-2">
            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700">
                {error}
              </div>
            )}
            {savedNotice && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
                {savedNotice}
              </div>
            )}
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
