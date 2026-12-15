"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Edit2,
  Lock,
  Percent,
  Plus,
  Sparkles,
  Tag,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import { useCmsAuth } from "@/components/cms/CmsShell";
import type { CmsCategory, CmsDiscountRecord, CmsMenuItem } from "@/model/cms.types";
import type { DiscountScope, DiscountType } from "@/model/types";
import {
  createCmsDiscount,
  deleteCmsDiscount,
  fetchCmsCategories,
  fetchCmsDiscounts,
  fetchCmsMenuItems,
  fetchCmsSettings,
  updateCmsDiscount,
} from "@/services/cms.service";
import { formatMoney } from "@/utils/common";

function toLocalDateTimeInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

interface DiscountFormState {
  name: string;
  description: string;
  discountType: DiscountType;
  discountValue: string;
  scope: DiscountScope;
  categoryIds: string[];
  menuItemIds: string[];
  startsAt: string;
  endsAt: string;
  isActive: boolean;
}

function makeEmptyForm(): DiscountFormState {
  const now = new Date();
  const nextWeek = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  return {
    name: "",
    description: "",
    discountType: "PERCENTAGE",
    discountValue: "15",
    scope: "ALL_MENU",
    categoryIds: [],
    menuItemIds: [],
    startsAt: toLocalDateTimeInput(now),
    endsAt: toLocalDateTimeInput(nextWeek),
    isActive: true,
  };
}

export default function CmsDiscountsPage() {
  const { canManage } = useCmsAuth();
  const canEditDiscounts = canManage("discounts");

  const [discounts, setDiscounts] = useState<CmsDiscountRecord[]>([]);
  const [categories, setCategories] = useState<CmsCategory[]>([]);
  const [menuItems, setMenuItems] = useState<CmsMenuItem[]>([]);
  const [currency, setCurrency] = useState("IDR");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CmsDiscountRecord | null>(null);
  const [form, setForm] = useState<DiscountFormState>(makeEmptyForm);
  const [saving, setSaving] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [discRes, catRes, itemRes, setRes] = await Promise.all([
        fetchCmsDiscounts(),
        fetchCmsCategories().catch(() => ({ categories: [] as CmsCategory[] })),
        fetchCmsMenuItems().catch(() => ({ items: [] as CmsMenuItem[] })),
        fetchCmsSettings().catch(() => ({ settings: { currencyCode: "IDR" } })),
      ]);
      setDiscounts(discRes.discounts);
      setCategories(catRes.categories);
      setMenuItems(itemRes.items);
      setCurrency(setRes.settings.currencyCode);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load discounts.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const categoryNameMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c.name])),
    [categories]
  );
  const itemNameMap = useMemo(() => new Map(menuItems.map((i) => [i.id, i.name])), [menuItems]);

  function openCreateModal() {
    setEditing(null);
    setForm(makeEmptyForm());
    setError(null);
    setModalOpen(true);
  }

  function openEditModal(target: CmsDiscountRecord) {
    setEditing(target);
    setForm({
      name: target.name,
      description: target.description ?? "",
      discountType: target.discountType,
      discountValue: String(target.discountValue),
      scope: target.scope,
      categoryIds: [...target.categoryIds],
      menuItemIds: [...target.menuItemIds],
      startsAt: toLocalDateTimeInput(new Date(target.startsAt)),
      endsAt: toLocalDateTimeInput(new Date(target.endsAt)),
      isActive: target.isActive,
    });
    setError(null);
    setModalOpen(true);
  }

  function applyPreset(preset: "CHRISTMAS" | "NEW_YEAR" | "TODAY" | "WEEK") {
    const now = new Date();
    const year = now.getFullYear();
    if (preset === "CHRISTMAS") {
      setForm((p) => ({
        ...p,
        name: p.name || "Christmas Special",
        startsAt: `${year}-12-20T00:00`,
        endsAt: `${year}-12-26T23:59`,
      }));
    } else if (preset === "NEW_YEAR") {
      setForm((p) => ({
        ...p,
        name: p.name || "New Year Celebration",
        startsAt: `${year}-12-30T00:00`,
        endsAt: `${year + 1}-01-03T23:59`,
      }));
    } else if (preset === "TODAY") {
      const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0);
      const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59);
      setForm((p) => ({
        ...p,
        startsAt: toLocalDateTimeInput(start),
        endsAt: toLocalDateTimeInput(end),
      }));
    } else {
      const end = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
      setForm((p) => ({
        ...p,
        startsAt: toLocalDateTimeInput(now),
        endsAt: toLocalDateTimeInput(end),
      }));
    }
  }

  function toggleCategoryId(id: string) {
    setForm((p) => ({
      ...p,
      categoryIds: p.categoryIds.includes(id)
        ? p.categoryIds.filter((x) => x !== id)
        : [...p.categoryIds, id],
    }));
  }

  function toggleMenuItemId(id: string) {
    setForm((p) => ({
      ...p,
      menuItemIds: p.menuItemIds.includes(id)
        ? p.menuItemIds.filter((x) => x !== id)
        : [...p.menuItemIds, id],
    }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const payload = {
        name: form.name.trim(),
        description: form.description.trim() || null,
        discountType: form.discountType,
        discountValue: Math.max(1, Math.round(Number(form.discountValue) || 0)),
        scope: form.scope,
        categoryIds: form.scope === "CATEGORIES" ? form.categoryIds : [],
        menuItemIds: form.scope === "ITEMS" ? form.menuItemIds : [],
        startsAt: new Date(form.startsAt).toISOString(),
        endsAt: new Date(form.endsAt).toISOString(),
        isActive: form.isActive,
      };

      if (editing) {
        await updateCmsDiscount(editing.id, payload);
        setNotice(`Updated promo "${payload.name}".`);
      } else {
        await createCmsDiscount(payload);
        setNotice(`Created promo "${payload.name}".`);
      }
      setModalOpen(false);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save discount.");
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(target: CmsDiscountRecord) {
    setError(null);
    setNotice(null);
    try {
      await updateCmsDiscount(target.id, { isActive: !target.isActive });
      setNotice(`"${target.name}" is now ${!target.isActive ? "enabled" : "disabled"}.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update discount.");
    }
  }

  async function handleDelete(target: CmsDiscountRecord) {
    if (!window.confirm(`Delete discount "${target.name}"?`)) return;
    setError(null);
    setNotice(null);
    try {
      await deleteCmsDiscount(target.id);
      setNotice(`Deleted promo "${target.name}".`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete discount.");
    }
  }

  function renderScopeLabel(d: CmsDiscountRecord) {
    if (d.scope === "ALL_MENU") return "All Menu Items";
    if (d.scope === "CATEGORIES") {
      const names = d.categoryIds
        .map((id) => categoryNameMap.get(id))
        .filter((n): n is string => Boolean(n));
      return names.length > 0 ? names.join(", ") : `${d.categoryIds.length} Category(ies)`;
    }
    const names = d.menuItemIds
      .map((id) => itemNameMap.get(id))
      .filter((n): n is string => Boolean(n));
    if (names.length <= 2) {
      return names.length > 0 ? names.join(", ") : `${d.menuItemIds.length} Item(s)`;
    }
    return `${names.slice(0, 2).join(", ")} +${names.length - 2} more`;
  }

  function renderStatusBadge(status: CmsDiscountRecord["status"]) {
    if (status === "ACTIVE") {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold uppercase text-emerald-800">
          <CheckCircle2 className="h-3 w-3" />
          Active Now
        </span>
      );
    }
    if (status === "SCHEDULED") {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2.5 py-0.5 text-[10px] font-bold uppercase text-sky-800">
          <Clock className="h-3 w-3" />
          Scheduled
        </span>
      );
    }
    if (status === "EXPIRED") {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold uppercase text-slate-500">
          <Calendar className="h-3 w-3" />
          Expired
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-[10px] font-bold uppercase text-rose-700">
        <XCircle className="h-3 w-3" />
        Disabled
      </span>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Discounts &amp; Promos</h1>
          <p className="text-sm text-slate-500">
            Schedule periodic discounts (Christmas, New Year, Weekend promos) for all or selected menus
          </p>
        </div>
        {canEditDiscounts && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 rounded-xl bg-amber-700 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-amber-800"
          >
            <Plus className="h-4 w-4" />
            Add Periodic Discount
          </button>
        )}
      </div>

      {!canEditDiscounts && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900">
          <Lock className="h-4 w-4 shrink-0 text-amber-700" />
          View-only mode: your role does not have permission to create, edit, or delete discounts.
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
                <div className="h-4 w-44 animate-pulse rounded bg-slate-200" />
                <div className="h-5 w-20 animate-pulse rounded-full bg-slate-100" />
                <div className="h-4 w-32 animate-pulse rounded bg-slate-100" />
                <div className="h-4 w-36 animate-pulse rounded bg-slate-100" />
                <div className="h-6 w-20 animate-pulse rounded-full bg-slate-100" />
              </div>
            ))}
          </div>
        </div>
      ) : discounts.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <Tag className="mx-auto h-8 w-8 text-slate-400" />
          <p className="mt-2 text-sm font-bold text-slate-700">No Discounts Scheduled Yet</p>
          <p className="mt-1 text-xs text-slate-500">
            Create seasonal promos (like Christmas or New Year discounts) that activate and expire automatically.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Promo Name</th>
                  <th className="px-4 py-3">Discount</th>
                  <th className="px-4 py-3">Applies To</th>
                  <th className="px-4 py-3">Active Period</th>
                  <th className="px-4 py-3">Status</th>
                  {canEditDiscounts && <th className="px-4 py-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {discounts.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3.5">
                      <p className="text-sm font-extrabold text-slate-900">{d.name}</p>
                      {d.description && (
                        <p className="mt-0.5 text-[11px] text-slate-500">{d.description}</p>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5">
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-1 text-xs font-extrabold text-rose-800">
                        <Percent className="h-3 w-3" />
                        {d.discountType === "PERCENTAGE"
                          ? `${d.discountValue}% OFF`
                          : `${formatMoney(d.discountValue, currency)} OFF`}
                      </span>
                    </td>
                    <td className="max-w-[220px] px-4 py-3.5 text-slate-700">
                      <span className="font-semibold">{renderScopeLabel(d)}</span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-[11px] text-slate-600">
                      <div>
                        {new Date(d.startsAt).toLocaleString("id-ID", {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })}
                      </div>
                      <div className="text-slate-400">
                        to{" "}
                        {new Date(d.endsAt).toLocaleString("id-ID", {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5">{renderStatusBadge(d.status)}</td>
                    {canEditDiscounts && (
                      <td className="whitespace-nowrap px-4 py-3.5 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleToggleActive(d)}
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                          >
                            {d.isActive ? "Disable" : "Enable"}
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(d)}
                            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50"
                            title="Edit promo"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(d)}
                            className="rounded-lg border border-rose-200 bg-white p-1.5 text-rose-600 hover:bg-rose-50"
                            title="Delete promo"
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

      {/* Create / Edit Discount Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleSubmit}
            className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  {editing ? "Edit Periodic Discount" : "New Periodic Discount"}
                </h2>
                <p className="text-xs text-slate-500">
                  Discounts apply automatically on Guest Menu and Cashier POS during the scheduled period
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto px-6 py-4 text-xs">
              {/* Quick Presets */}
              <div>
                <span className="mb-1.5 inline-flex items-center gap-1 font-bold text-slate-600">
                  <Sparkles className="h-3.5 w-3.5 text-amber-600" />
                  Quick Period Presets
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: "CHRISTMAS", label: "Christmas (Dec 20–26)" },
                      { id: "NEW_YEAR", label: "New Year (Dec 30–Jan 3)" },
                      { id: "TODAY", label: "Today Only" },
                      { id: "WEEK", label: "Next 7 Days" },
                    ] as const
                  ).map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyPreset(preset.id)}
                      className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-900 hover:bg-amber-100"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700">Promo Name *</label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="e.g. Christmas Special 20%"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700">Description</label>
                <input
                  type="text"
                  value={form.description}
                  onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                  placeholder="Optional note shown in CMS"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block font-semibold text-slate-700">Discount Type *</label>
                  <select
                    value={form.discountType}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, discountType: e.target.value as DiscountType }))
                    }
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-900"
                  >
                    <option value="PERCENTAGE">Percentage (%)</option>
                    <option value="FIXED_AMOUNT">Fixed Amount ({currency})</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700">
                    {form.discountType === "PERCENTAGE"
                      ? "Discount Percent (1–100%) *"
                      : `Discount Amount (${currency}) *`}
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={form.discountType === "PERCENTAGE" ? 100 : undefined}
                    value={form.discountValue}
                    onChange={(e) => setForm((p) => ({ ...p, discountValue: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block font-semibold text-slate-700">Starts At *</label>
                  <input
                    type="datetime-local"
                    required
                    value={form.startsAt}
                    onChange={(e) => setForm((p) => ({ ...p, startsAt: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700">Ends At *</label>
                  <input
                    type="datetime-local"
                    required
                    value={form.endsAt}
                    onChange={(e) => setForm((p) => ({ ...p, endsAt: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
                  />
                </div>
              </div>

              {/* Scope */}
              <div>
                <label className="block font-semibold text-slate-700">Applies To *</label>
                <div className="mt-1.5 grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: "ALL_MENU", label: "All Menus" },
                      { id: "CATEGORIES", label: "Categories" },
                      { id: "ITEMS", label: "Specific Items" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setForm((p) => ({ ...p, scope: opt.id }))}
                      className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
                        form.scope === opt.id
                          ? "border-amber-600 bg-amber-50 text-amber-900"
                          : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {form.scope === "CATEGORIES" && (
                <div>
                  <label className="block font-semibold text-slate-700">
                    Select Categories ({form.categoryIds.length} selected)
                  </label>
                  <div className="mt-1.5 flex flex-wrap gap-2">
                    {categories.map((cat) => {
                      const selected = form.categoryIds.includes(cat.id);
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => toggleCategoryId(cat.id)}
                          className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                            selected
                              ? "border-amber-600 bg-amber-50 text-amber-900"
                              : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                          }`}
                        >
                          {selected && <Check className="h-3.5 w-3.5 text-amber-700" />}
                          {cat.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {form.scope === "ITEMS" && (
                <div>
                  <label className="block font-semibold text-slate-700">
                    Select Menu Items ({form.menuItemIds.length} selected)
                  </label>
                  <div className="mt-1.5 flex max-h-44 flex-wrap gap-2 overflow-y-auto rounded-xl border border-slate-100 bg-slate-50/70 p-2.5">
                    {menuItems.map((item) => {
                      const selected = form.menuItemIds.includes(item.id);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => toggleMenuItemId(item.id)}
                          className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                            selected
                              ? "border-amber-600 bg-amber-50 text-amber-900"
                              : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                          }`}
                        >
                          {selected && <Check className="h-3.5 w-3.5 text-amber-700" />}
                          {item.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <label className="inline-flex items-center gap-2 pt-1 font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => setForm((p) => ({ ...p, isActive: e.target.checked }))}
                  className="h-4 w-4 rounded border-slate-300 text-amber-700"
                />
                Promo is active (will apply automatically within the scheduled period)
              </label>

              {error && (
                <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                  {error}
                </p>
              )}
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-100 bg-slate-50 px-6 py-3.5">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-amber-700 px-4 py-2 text-xs font-bold text-white hover:bg-amber-800 disabled:opacity-50"
              >
                {saving ? "Saving..." : editing ? "Save Changes" : "Create Discount"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
