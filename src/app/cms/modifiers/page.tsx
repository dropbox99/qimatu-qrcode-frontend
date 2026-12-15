"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChefHat, Coffee, Lock, Pencil, Plus, Trash2, X } from "lucide-react";
import { useCmsAuth } from "@/components/cms/CmsShell";
import type { CmsModifierGroup, CmsModifierOption } from "@/model/cms.types";
import type { MenuStation } from "@/model/types";
import {
  createCmsModifierGroup,
  createCmsModifierOption,
  deleteCmsModifierGroup,
  deleteCmsModifierOption,
  fetchCmsModifiers,
  fetchCmsSettings,
  updateCmsModifierGroup,
  updateCmsModifierOption,
} from "@/services/cms.service";
import { formatMoney } from "@/utils/common";

export default function CmsModifiersPage() {
  const { canView, canManage } = useCmsAuth();
  const canViewKitchen = canView("modifiersKitchen");
  const canViewBarista = canView("modifiersBarista");
  const canManageKitchen = canManage("modifiersKitchen");
  const canManageBarista = canManage("modifiersBarista");
  const canEditModifiers = canManageKitchen || canManageBarista;
  const canViewStation = (station: MenuStation) =>
    station === "KITCHEN" ? canViewKitchen : canViewBarista;
  const canManageStation = (station: MenuStation) =>
    station === "KITCHEN" ? canManageKitchen : canManageBarista;
  const defaultAllowedStation: MenuStation = canManageKitchen
    ? "KITCHEN"
    : canManageBarista
      ? "BARISTA"
      : canViewKitchen
        ? "KITCHEN"
        : "BARISTA";
  const [groups, setGroups] = useState<CmsModifierGroup[]>([]);
  const [stationFilter, setStationFilter] = useState<"ALL" | MenuStation>("ALL");
  const [currency, setCurrency] = useState("IDR");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Group Modal
  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [groupModalClosing, setGroupModalClosing] = useState(false);
  const groupCloseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [editingGroup, setEditingGroup] = useState<CmsModifierGroup | null>(null);
  const [groupForm, setGroupForm] = useState({
    name: "",
    station: "KITCHEN" as MenuStation,
    selectionType: "SINGLE" as "SINGLE" | "MULTIPLE",
    isRequired: false,
    minSelections: "0",
    maxSelections: "1",
  });
  const [savingGroup, setSavingGroup] = useState(false);

  // Option Modal
  const [optModalOpen, setOptModalOpen] = useState(false);
  const [optModalClosing, setOptModalClosing] = useState(false);
  const optCloseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [targetGroupId, setTargetGroupId] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (groupCloseTimerRef.current) clearTimeout(groupCloseTimerRef.current);
      if (optCloseTimerRef.current) clearTimeout(optCloseTimerRef.current);
    };
  }, []);

  function closeGroupModal() {
    if (groupModalClosing) return;
    setGroupModalClosing(true);
    groupCloseTimerRef.current = setTimeout(() => {
      setGroupModalOpen(false);
      setGroupModalClosing(false);
    }, 200);
  }

  function closeOptModal() {
    if (optModalClosing) return;
    setOptModalClosing(true);
    optCloseTimerRef.current = setTimeout(() => {
      setOptModalOpen(false);
      setOptModalClosing(false);
    }, 200);
  }
  const [editingOpt, setEditingOpt] = useState<CmsModifierOption | null>(null);
  const [optForm, setOptForm] = useState({
    name: "",
    priceDelta: "0",
    isDefault: false,
    isAvailable: true,
    sortOrder: "0",
  });
  const [savingOpt, setSavingOpt] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [modRes, setRes] = await Promise.all([
        fetchCmsModifiers(),
        fetchCmsSettings().catch(() => ({ settings: { currencyCode: "IDR" } })),
      ]);
      setGroups(modRes.groups);
      setCurrency(setRes.settings.currencyCode);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load modifiers.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  function openNewGroupModal(defaultStation?: MenuStation) {
    setEditingGroup(null);
    const initialStation: MenuStation =
      defaultStation && canManageStation(defaultStation)
        ? defaultStation
        : stationFilter === "BARISTA" && canManageBarista
          ? "BARISTA"
          : stationFilter === "KITCHEN" && canManageKitchen
            ? "KITCHEN"
            : defaultAllowedStation;
    setGroupForm({
      name: "",
      station: initialStation,
      selectionType: "SINGLE",
      isRequired: true,
      minSelections: "1",
      maxSelections: "1",
    });
    setGroupModalOpen(true);
  }

  function openEditGroupModal(g: CmsModifierGroup) {
    setEditingGroup(g);
    setGroupForm({
      name: g.name,
      station: g.station,
      selectionType: g.selectionType,
      isRequired: g.isRequired,
      minSelections: String(g.minSelections),
      maxSelections: String(g.maxSelections),
    });
    setGroupModalOpen(true);
  }

  async function handleSaveGroup(e: React.FormEvent) {
    e.preventDefault();
    setSavingGroup(true);
    setError(null);
    setNotice(null);
    try {
      const payload = {
        name: groupForm.name.trim(),
        station: groupForm.station,
        selectionType: groupForm.selectionType,
        isRequired: groupForm.isRequired,
        minSelections: Math.max(0, Number(groupForm.minSelections) || 0),
        maxSelections: Math.max(1, Number(groupForm.maxSelections) || 1),
      };
      if (editingGroup) {
        await updateCmsModifierGroup(editingGroup.id, payload);
        setNotice(`Updated modifier group "${payload.name}".`);
      } else {
        await createCmsModifierGroup(payload);
        setNotice(`Created modifier group "${payload.name}".`);
      }
      closeGroupModal();
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save modifier group.");
    } finally {
      setSavingGroup(false);
    }
  }

  async function handleDeleteGroup(g: CmsModifierGroup) {
    if (
      !window.confirm(
        `Delete modifier group "${g.name}" and all its options? (Attached to ${g.attachedItemsCount} menu item(s))`
      )
    ) {
      return;
    }
    setError(null);
    setNotice(null);
    try {
      await deleteCmsModifierGroup(g.id);
      setNotice(`Deleted modifier group "${g.name}".`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete modifier group.");
    }
  }

  function openNewOptModal(group: CmsModifierGroup) {
    setTargetGroupId(group.id);
    setEditingOpt(null);
    setOptForm({
      name: "",
      priceDelta: "0",
      isDefault: false,
      isAvailable: true,
      sortOrder: String(group.options.length + 1),
    });
    setOptModalOpen(true);
  }

  function openEditOptModal(opt: CmsModifierOption) {
    setTargetGroupId(opt.groupId);
    setEditingOpt(opt);
    setOptForm({
      name: opt.name,
      priceDelta: String(opt.priceDelta),
      isDefault: opt.isDefault,
      isAvailable: opt.isAvailable,
      sortOrder: String(opt.sortOrder),
    });
    setOptModalOpen(true);
  }

  async function handleSaveOpt(e: React.FormEvent) {
    e.preventDefault();
    if (!targetGroupId) return;
    setSavingOpt(true);
    setError(null);
    setNotice(null);
    try {
      const payload = {
        name: optForm.name.trim(),
        priceDelta: Math.round(Number(optForm.priceDelta) || 0),
        isDefault: optForm.isDefault,
        isAvailable: optForm.isAvailable,
        sortOrder: Math.max(0, Math.round(Number(optForm.sortOrder) || 0)),
      };
      if (editingOpt) {
        await updateCmsModifierOption(editingOpt.id, payload);
        setNotice(`Updated option "${payload.name}".`);
      } else {
        await createCmsModifierOption(targetGroupId, payload);
        setNotice(`Added option "${payload.name}".`);
      }
      closeOptModal();
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save option.");
    } finally {
      setSavingOpt(false);
    }
  }

  async function handleDeleteOpt(opt: CmsModifierOption) {
    if (!window.confirm(`Delete option "${opt.name}"?`)) return;
    setError(null);
    setNotice(null);
    try {
      await deleteCmsModifierOption(opt.id);
      setNotice(`Deleted option "${opt.name}".`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete option.");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Modifiers</h1>
          <p className="text-sm text-slate-500">
            Manage customization groups (e.g. Temperature, Milk Choice, Add-Ons) and option pricing
          </p>
        </div>
        {canEditModifiers && (
          <button
            type="button"
            onClick={() => openNewGroupModal()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-700 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-amber-800"
          >
            <Plus className="h-4 w-4" />
            Add Modifier Group
          </button>
        )}
      </div>

      {/* Station Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
        {canViewKitchen && canViewBarista ? (
          (
            [
              { id: "ALL", label: `All Modifiers (${groups.length})` },
              {
                id: "KITCHEN",
                label: `Kitchen Modifiers (${groups.filter((g) => g.station === "KITCHEN").length})`,
              },
              {
                id: "BARISTA",
                label: `Barista Modifiers (${groups.filter((g) => g.station === "BARISTA").length})`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStationFilter(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition ${
                stationFilter === tab.id
                  ? tab.id === "BARISTA"
                    ? "bg-sky-700 text-white shadow-sm"
                    : tab.id === "KITCHEN"
                      ? "bg-orange-600 text-white shadow-sm"
                      : "bg-slate-900 text-white shadow-sm"
                  : "bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              {tab.id === "KITCHEN" && <ChefHat className="h-3.5 w-3.5" />}
              {tab.id === "BARISTA" && <Coffee className="h-3.5 w-3.5" />}
              {tab.label}
            </button>
          ))
        ) : (
          <span
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold ${
              canViewBarista ? "bg-sky-100 text-sky-900" : "bg-orange-100 text-orange-900"
            }`}
          >
            {canViewBarista ? (
              <>
                <Coffee className="h-3.5 w-3.5" />
                Barista Modifiers Only
              </>
            ) : (
              <>
                <ChefHat className="h-3.5 w-3.5" />
                Kitchen Modifiers Only
              </>
            )}
          </span>
        )}
      </div>

      {!canEditModifiers && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900">
          <Lock className="h-4 w-4 shrink-0 text-amber-700" />
          View-only mode: your role does not have permission to create, edit, or delete modifiers.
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
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="flex flex-col rounded-2xl border border-slate-200 bg-white shadow-sm"
            >
              <div className="flex items-start justify-between border-b border-slate-100 px-5 py-4">
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <div className="h-4 w-32 animate-pulse rounded bg-slate-200" />
                    <div className="h-4 w-14 animate-pulse rounded-full bg-slate-100" />
                    <div className="h-4 w-16 animate-pulse rounded-full bg-amber-100/70" />
                  </div>
                  <div className="h-3 w-48 animate-pulse rounded bg-slate-100" />
                </div>
                <div className="flex gap-1">
                  <div className="h-7 w-7 animate-pulse rounded-lg bg-slate-100" />
                  <div className="h-7 w-7 animate-pulse rounded-lg bg-slate-100" />
                </div>
              </div>
              <div className="divide-y divide-slate-100 px-5 py-2">
                {[0, 1, 2].map((r) => (
                  <div key={r} className="flex items-center justify-between py-3">
                    <div className="h-3.5 w-28 animate-pulse rounded bg-slate-200" />
                    <div className="h-3.5 w-16 animate-pulse rounded bg-slate-100" />
                  </div>
                ))}
              </div>
              <div className="border-t border-slate-100 bg-slate-50/70 px-5 py-3">
                <div className="h-3.5 w-36 animate-pulse rounded bg-slate-200" />
              </div>
            </div>
          ))}
        </div>
      ) : groups.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white py-12 text-center text-sm text-slate-400">
          No modifier groups yet.
        </div>
      ) : (
        <div className="space-y-8">
          {(
            [
              {
                station: "KITCHEN" as const,
                title: "Kitchen Modifiers",
                subtitle: "Food & pastry customizations (e.g. Spice Level, Doneness, Side Dish)",
                icon: ChefHat,
                badgeClass: "bg-orange-100 text-orange-800",
                headerBg: "border-orange-200/80 bg-orange-50/50",
                iconBg: "bg-orange-100 text-orange-700",
              },
              {
                station: "BARISTA" as const,
                title: "Barista Modifiers",
                subtitle: "Coffee & drink customizations (e.g. Temperature, Ice, Sugar, Milk, Add-Ons)",
                icon: Coffee,
                badgeClass: "bg-sky-100 text-sky-800",
                headerBg: "border-sky-200/80 bg-sky-50/50",
                iconBg: "bg-sky-100 text-sky-700",
              },
            ] as const
          )
            .filter(
              (sec) =>
                canViewStation(sec.station) &&
                (stationFilter === "ALL" || stationFilter === sec.station)
            )
            .map((sec) => {
              const Icon = sec.icon;
              const sectionGroups = groups.filter((g) => g.station === sec.station);
              const canEditSection = canManageStation(sec.station);
              return (
                <section key={sec.station} className="space-y-3">
                  <div
                    className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 ${sec.headerBg}`}
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className={`flex h-9 w-9 items-center justify-center rounded-xl ${sec.iconBg}`}
                      >
                        <Icon className="h-4 w-4" />
                      </div>
                      <div>
                        <h2 className="text-sm font-extrabold text-slate-900">
                          {sec.title}{" "}
                          <span className="font-semibold text-slate-500">
                            ({sectionGroups.length})
                          </span>
                        </h2>
                        <p className="text-[11px] text-slate-500">{sec.subtitle}</p>
                      </div>
                    </div>
                    {canEditSection && (
                      <button
                        type="button"
                        onClick={() => openNewGroupModal(sec.station)}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 shadow-sm hover:bg-slate-50"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add {sec.station === "BARISTA" ? "Barista" : "Kitchen"} Modifier
                      </button>
                    )}
                  </div>

                  {sectionGroups.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-200 bg-white py-8 text-center text-xs text-slate-400">
                      No {sec.station.toLowerCase()} modifier groups yet.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                      {sectionGroups.map((group) => (
                        <div
                          key={group.id}
                          className="flex flex-col rounded-2xl border border-slate-200 bg-white shadow-sm"
                        >
                          <div className="flex items-start justify-between gap-2 border-b border-slate-100 px-5 py-4">
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <h3 className="text-base font-extrabold text-slate-900">
                                  {group.name}
                                </h3>
                                <span
                                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${sec.badgeClass}`}
                                >
                                  <Icon className="h-2.5 w-2.5" />
                                  {sec.station === "BARISTA" ? "Barista" : "Kitchen"}
                                </span>
                                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                                  {group.selectionType}
                                </span>
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                    group.isRequired
                                      ? "bg-amber-100 text-amber-800"
                                      : "bg-slate-100 text-slate-500"
                                  }`}
                                >
                                  {group.isRequired ? "Required" : "Optional"}
                                </span>
                              </div>
                              <p className="mt-0.5 text-[11px] text-slate-500">
                                Min {group.minSelections} · Max {group.maxSelections} · Attached to{" "}
                                {group.attachedItemsCount} menu item(s)
                              </p>
                            </div>
                            {canEditSection && (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => openEditGroupModal(group)}
                                  className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                                  title="Edit group"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteGroup(group)}
                                  className="rounded-lg border border-slate-200 p-1.5 text-rose-600 hover:bg-rose-50"
                                  title="Delete group"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            )}
                          </div>

                          <div className="flex-1 divide-y divide-slate-100 px-5 py-2">
                            {group.options.length === 0 ? (
                              <p className="py-4 text-center text-xs text-slate-400">
                                No options yet.
                              </p>
                            ) : (
                              group.options.map((opt) => (
                                <div
                                  key={opt.id}
                                  className="flex items-center justify-between gap-2 py-2.5 text-xs"
                                >
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span
                                      className={`font-semibold ${
                                        opt.isAvailable
                                          ? "text-slate-800"
                                          : "text-slate-400 line-through"
                                      }`}
                                    >
                                      {opt.name}
                                    </span>
                                    {opt.isDefault && (
                                      <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-700">
                                        Default
                                      </span>
                                    )}
                                    {!opt.isAvailable && (
                                      <span className="rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-600">
                                        Unavailable
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <span className="font-bold text-slate-700">
                                      {opt.priceDelta > 0
                                        ? `+${formatMoney(opt.priceDelta, currency)}`
                                        : opt.priceDelta < 0
                                          ? formatMoney(opt.priceDelta, currency)
                                          : "Free"}
                                    </span>
                                    {canEditSection && (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() => openEditOptModal(opt)}
                                          className="rounded p-1 text-slate-500 hover:bg-slate-100"
                                        >
                                          <Pencil className="h-3 w-3" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleDeleteOpt(opt)}
                                          className="rounded p-1 text-rose-500 hover:bg-rose-50"
                                        >
                                          <Trash2 className="h-3 w-3" />
                                        </button>
                                      </>
                                    )}
                                  </div>
                                </div>
                              ))
                            )}
                          </div>

                          {canEditSection && (
                            <div className="border-t border-slate-100 bg-slate-50/70 px-5 py-2.5">
                              <button
                                type="button"
                                onClick={() => openNewOptModal(group)}
                                className="inline-flex items-center gap-1 text-xs font-bold text-amber-800 hover:text-amber-900"
                              >
                                <Plus className="h-3.5 w-3.5" />
                                Add Option to {group.name}
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              );
            })}
        </div>
      )}

      {/* Group Modal */}
      {groupModalOpen && (
        <div
          onClick={closeGroupModal}
          className={`${
            groupModalClosing ? "animate-modal-backdrop-out" : "animate-modal-backdrop"
          } fixed inset-0 z-50 !mt-0 flex items-center justify-center bg-slate-900/50 p-4`}
        >
          <form
            onSubmit={handleSaveGroup}
            onClick={(e) => e.stopPropagation()}
            className={`${
              groupModalClosing ? "animate-modal-fade-out" : "animate-modal-fade-in"
            } w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl`}
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <h2 className="text-base font-extrabold text-slate-900">
                {editingGroup ? "Edit Modifier Group" : "New Modifier Group"}
              </h2>
              <button
                type="button"
                onClick={closeGroupModal}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-3 px-5 py-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700">Station *</label>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={!canManageKitchen}
                    onClick={() => setGroupForm((p) => ({ ...p, station: "KITCHEN" }))}
                    className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-40 ${
                      groupForm.station === "KITCHEN"
                        ? "border-orange-500 bg-orange-50 text-orange-900 ring-1 ring-orange-200"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    <ChefHat className="h-3.5 w-3.5" />
                    Kitchen
                  </button>
                  <button
                    type="button"
                    disabled={!canManageBarista}
                    onClick={() => setGroupForm((p) => ({ ...p, station: "BARISTA" }))}
                    className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-40 ${
                      groupForm.station === "BARISTA"
                        ? "border-sky-500 bg-sky-50 text-sky-900 ring-1 ring-sky-200"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    <Coffee className="h-3.5 w-3.5" />
                    Barista
                  </button>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700">Group Name *</label>
                <input
                  type="text"
                  required
                  value={groupForm.name}
                  onChange={(e) => setGroupForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="e.g. Milk Choice"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-slate-900"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700">Selection</label>
                  <select
                    value={groupForm.selectionType}
                    onChange={(e) =>
                      setGroupForm((p) => ({
                        ...p,
                        selectionType: e.target.value as "SINGLE" | "MULTIPLE",
                      }))
                    }
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-slate-900"
                  >
                    <option value="SINGLE">Single</option>
                    <option value="MULTIPLE">Multiple</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700">Min</label>
                  <input
                    type="number"
                    min={0}
                    value={groupForm.minSelections}
                    onChange={(e) => setGroupForm((p) => ({ ...p, minSelections: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700">Max</label>
                  <input
                    type="number"
                    min={1}
                    value={groupForm.maxSelections}
                    onChange={(e) => setGroupForm((p) => ({ ...p, maxSelections: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-slate-900"
                  />
                </div>
              </div>
              <label className="inline-flex items-center gap-2 font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={groupForm.isRequired}
                  onChange={(e) => setGroupForm((p) => ({ ...p, isRequired: e.target.checked }))}
                />
                Required selection
              </label>
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-100 bg-slate-50 px-5 py-3.5">
              <button
                type="button"
                onClick={closeGroupModal}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingGroup}
                className="rounded-xl bg-amber-700 px-5 py-2 text-xs font-bold text-white hover:bg-amber-800 disabled:opacity-50"
              >
                {savingGroup ? "Saving..." : "Save Group"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Option Modal */}
      {optModalOpen && (
        <div
          onClick={closeOptModal}
          className={`${
            optModalClosing ? "animate-modal-backdrop-out" : "animate-modal-backdrop"
          } fixed inset-0 z-50 !mt-0 flex items-center justify-center bg-slate-900/50 p-4`}
        >
          <form
            onSubmit={handleSaveOpt}
            onClick={(e) => e.stopPropagation()}
            className={`${
              optModalClosing ? "animate-modal-fade-out" : "animate-modal-fade-in"
            } w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl`}
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <h2 className="text-base font-extrabold text-slate-900">
                {editingOpt ? "Edit Option" : "New Option"}
              </h2>
              <button
                type="button"
                onClick={closeOptModal}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-3 px-5 py-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700">Option Name *</label>
                <input
                  type="text"
                  required
                  value={optForm.name}
                  onChange={(e) => setOptForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="e.g. Oat Milk"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-slate-900"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700">
                    Price Delta ({currency})
                  </label>
                  <input
                    type="number"
                    value={optForm.priceDelta}
                    onChange={(e) => setOptForm((p) => ({ ...p, priceDelta: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700">Sort Order</label>
                  <input
                    type="number"
                    min={0}
                    value={optForm.sortOrder}
                    onChange={(e) => setOptForm((p) => ({ ...p, sortOrder: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-slate-900"
                  />
                </div>
              </div>
              <div className="flex gap-5 pt-1">
                <label className="inline-flex items-center gap-2 font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={optForm.isDefault}
                    onChange={(e) => setOptForm((p) => ({ ...p, isDefault: e.target.checked }))}
                  />
                  Default option
                </label>
                <label className="inline-flex items-center gap-2 font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={optForm.isAvailable}
                    onChange={(e) => setOptForm((p) => ({ ...p, isAvailable: e.target.checked }))}
                  />
                  Available
                </label>
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-100 bg-slate-50 px-5 py-3.5">
              <button
                type="button"
                onClick={closeOptModal}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingOpt}
                className="rounded-xl bg-amber-700 px-5 py-2 text-xs font-bold text-white hover:bg-amber-800 disabled:opacity-50"
              >
                {savingOpt ? "Saving..." : "Save Option"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
