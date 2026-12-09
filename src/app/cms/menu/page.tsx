"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ImageIcon,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type { CmsCategory, CmsMenuItem, CmsModifierGroup } from "@/model/cms.types";
import {
  createCmsCategory,
  createCmsMenuItem,
  deleteCmsCategory,
  deleteCmsMenuItem,
  fetchCmsCategories,
  fetchCmsMenuItems,
  fetchCmsModifiers,
  fetchCmsSettings,
  updateCmsCategory,
  updateCmsMenuItem,
} from "@/services/cms.service";
import { formatMoney } from "@/utils/common";

async function compressImageToDataUrl(file: File, maxDimension = 800, quality = 0.8): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Failed to read image file."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Invalid image file."));
      img.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas not supported."));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export default function CmsMenuPage() {
  const [tab, setTab] = useState<"items" | "categories">("items");
  const [currency, setCurrency] = useState("IDR");
  const [categories, setCategories] = useState<CmsCategory[]>([]);
  const [items, setItems] = useState<CmsMenuItem[]>([]);
  const [modifierGroups, setModifierGroups] = useState<CmsModifierGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");

  // Item Modal state
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [itemModalClosing, setItemModalClosing] = useState(false);
  const itemCloseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [editingItem, setEditingItem] = useState<CmsMenuItem | null>(null);
  const [itemForm, setItemForm] = useState({
    categoryId: "",
    sku: "",
    name: "",
    description: "",
    imageUrl: "",
    basePrice: "0",
    prepTimeMinutes: "5",
    sortOrder: "0",
    isAvailable: true,
    availableForDineIn: true,
    availableForTakeaway: true,
    modifierGroupIds: [] as string[],
  });
  const [uploadingImg, setUploadingImg] = useState(false);
  const [savingItem, setSavingItem] = useState(false);

  // Category Modal state
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [catModalClosing, setCatModalClosing] = useState(false);
  const catCloseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [editingCat, setEditingCat] = useState<CmsCategory | null>(null);

  useEffect(() => {
    return () => {
      if (itemCloseTimerRef.current) clearTimeout(itemCloseTimerRef.current);
      if (catCloseTimerRef.current) clearTimeout(catCloseTimerRef.current);
    };
  }, []);

  function closeItemModal() {
    if (itemModalClosing) return;
    setItemModalClosing(true);
    itemCloseTimerRef.current = setTimeout(() => {
      setItemModalOpen(false);
      setItemModalClosing(false);
    }, 200);
  }

  function closeCatModal() {
    if (catModalClosing) return;
    setCatModalClosing(true);
    catCloseTimerRef.current = setTimeout(() => {
      setCatModalOpen(false);
      setCatModalClosing(false);
    }, 200);
  }
  const [catForm, setCatForm] = useState({
    name: "",
    slug: "",
    description: "",
    sortOrder: "0",
    isActive: true,
  });
  const [savingCat, setSavingCat] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [catRes, itemRes, modRes, setRes] = await Promise.all([
        fetchCmsCategories(),
        fetchCmsMenuItems(),
        fetchCmsModifiers(),
        fetchCmsSettings(),
      ]);
      setCategories(catRes.categories);
      setItems(itemRes.items);
      setModifierGroups(modRes.groups);
      setCurrency(setRes.settings.currencyCode);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load menu data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (categoryFilter !== "ALL" && item.categoryId !== categoryFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const hay = `${item.name} ${item.sku ?? ""} ${item.description ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, categoryFilter, search]);

  function openNewItemModal() {
    setEditingItem(null);
    setItemForm({
      categoryId: categories[0]?.id ?? "",
      sku: "",
      name: "",
      description: "",
      imageUrl: "",
      basePrice: "30000",
      prepTimeMinutes: "5",
      sortOrder: "0",
      isAvailable: true,
      availableForDineIn: true,
      availableForTakeaway: true,
      modifierGroupIds: [],
    });
    setItemModalOpen(true);
  }

  function openEditItemModal(item: CmsMenuItem) {
    setEditingItem(item);
    setItemForm({
      categoryId: item.categoryId,
      sku: item.sku ?? "",
      name: item.name,
      description: item.description ?? "",
      imageUrl: item.imageUrl ?? "",
      basePrice: String(item.basePrice),
      prepTimeMinutes: String(item.prepTimeMinutes),
      sortOrder: String(item.sortOrder),
      isAvailable: item.isAvailable,
      availableForDineIn: item.availableForDineIn,
      availableForTakeaway: item.availableForTakeaway,
      modifierGroupIds: [...item.modifierGroupIds],
    });
    setItemModalOpen(true);
  }

  async function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImg(true);
    setError(null);
    try {
      const dataUrl = await compressImageToDataUrl(file, 800, 0.8);
      setItemForm((prev) => ({ ...prev, imageUrl: dataUrl }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to process image.");
    } finally {
      setUploadingImg(false);
      e.target.value = "";
    }
  }

  async function handleSaveItem(e: React.FormEvent) {
    e.preventDefault();
    setSavingItem(true);
    setError(null);
    setNotice(null);
    try {
      const payload = {
        categoryId: itemForm.categoryId,
        sku: itemForm.sku.trim() || null,
        name: itemForm.name.trim(),
        description: itemForm.description.trim() || null,
        imageUrl: itemForm.imageUrl.trim() || null,
        basePrice: Math.max(0, Math.round(Number(itemForm.basePrice) || 0)),
        prepTimeMinutes: Math.max(1, Math.round(Number(itemForm.prepTimeMinutes) || 5)),
        sortOrder: Math.max(0, Math.round(Number(itemForm.sortOrder) || 0)),
        isAvailable: itemForm.isAvailable,
        availableForDineIn: itemForm.availableForDineIn,
        availableForTakeaway: itemForm.availableForTakeaway,
        modifierGroupIds: itemForm.modifierGroupIds,
      };
      if (editingItem) {
        await updateCmsMenuItem(editingItem.id, payload);
        setNotice(`Updated "${payload.name}".`);
      } else {
        await createCmsMenuItem(payload);
        setNotice(`Created "${payload.name}".`);
      }
      closeItemModal();
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save menu item.");
    } finally {
      setSavingItem(false);
    }
  }

  async function handleToggleAvailability(item: CmsMenuItem) {
    setError(null);
    try {
      await updateCmsMenuItem(item.id, { isAvailable: !item.isAvailable });
      setItems((prev) =>
        prev.map((it) => (it.id === item.id ? { ...it, isAvailable: !item.isAvailable } : it))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update availability.");
    }
  }

  async function handleDeleteItem(item: CmsMenuItem) {
    if (!window.confirm(`Delete menu item "${item.name}"?`)) return;
    setError(null);
    setNotice(null);
    try {
      await deleteCmsMenuItem(item.id);
      setNotice(`Deleted "${item.name}".`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete menu item.");
    }
  }

  function openNewCatModal() {
    setEditingCat(null);
    setCatForm({
      name: "",
      slug: "",
      description: "",
      sortOrder: String(categories.length + 1),
      isActive: true,
    });
    setCatModalOpen(true);
  }

  function openEditCatModal(cat: CmsCategory) {
    setEditingCat(cat);
    setCatForm({
      name: cat.name,
      slug: cat.slug,
      description: cat.description ?? "",
      sortOrder: String(cat.sortOrder),
      isActive: cat.isActive,
    });
    setCatModalOpen(true);
  }

  async function handleSaveCat(e: React.FormEvent) {
    e.preventDefault();
    setSavingCat(true);
    setError(null);
    setNotice(null);
    try {
      const payload = {
        name: catForm.name.trim(),
        slug: catForm.slug.trim() || undefined,
        description: catForm.description.trim() || null,
        sortOrder: Math.max(0, Math.round(Number(catForm.sortOrder) || 0)),
        isActive: catForm.isActive,
      };
      if (editingCat) {
        await updateCmsCategory(editingCat.id, payload);
        setNotice(`Updated category "${payload.name}".`);
      } else {
        await createCmsCategory(payload);
        setNotice(`Created category "${payload.name}".`);
      }
      closeCatModal();
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save category.");
    } finally {
      setSavingCat(false);
    }
  }

  async function handleDeleteCat(cat: CmsCategory) {
    if (!window.confirm(`Delete category "${cat.name}"?`)) return;
    setError(null);
    setNotice(null);
    try {
      await deleteCmsCategory(cat.id);
      setNotice(`Deleted category "${cat.name}".`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete category.");
    }
  }

  function toggleModifierGroupId(groupId: string) {
    setItemForm((prev) => ({
      ...prev,
      modifierGroupIds: prev.modifierGroupIds.includes(groupId)
        ? prev.modifierGroupIds.filter((id) => id !== groupId)
        : [...prev.modifierGroupIds, groupId],
    }));
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Menus & Categories</h1>
          <p className="text-sm text-slate-500">
            Create, edit, upload photos, and manage availability for guest menu items
          </p>
        </div>
        <div className="flex items-center gap-2">
          {tab === "items" ? (
            <button
              type="button"
              onClick={openNewItemModal}
              disabled={categories.length === 0}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-700 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-amber-800 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              Add Menu Item
            </button>
          ) : (
            <button
              type="button"
              onClick={openNewCatModal}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-700 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-amber-800"
            >
              <Plus className="h-4 w-4" />
              Add Category
            </button>
          )}
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="flex gap-2 border-b border-slate-200 pb-2">
        <button
          type="button"
          onClick={() => setTab("items")}
          className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
            tab === "items"
              ? "bg-slate-900 text-white"
              : "bg-white text-slate-600 hover:bg-slate-50"
          }`}
        >
          Menu Items ({items.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("categories")}
          className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
            tab === "categories"
              ? "bg-slate-900 text-white"
              : "bg-white text-slate-600 hover:bg-slate-50"
          }`}
        >
          Categories ({categories.length})
        </button>
      </div>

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

      {tab === "items" ? (
        <div className="space-y-4">
          {/* Filters */}
          <div className="flex flex-wrap gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search item name, SKU, or description..."
                className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-xs text-slate-900 focus:border-amber-600 focus:outline-none"
              />
            </div>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800"
            >
              <option value="ALL">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {/* Items Grid */}
          {loading ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {[0, 1, 2, 3, 4, 5].map((idx) => (
                <div
                  key={idx}
                  className="flex gap-3.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
                >
                  <div className="h-20 w-20 shrink-0 animate-pulse rounded-xl bg-slate-100" />
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex justify-between gap-2">
                      <div className="h-4 w-36 animate-pulse rounded bg-slate-200" />
                      <div className="h-4 w-16 animate-pulse rounded bg-slate-200" />
                    </div>
                    <div className="h-3 w-28 animate-pulse rounded bg-slate-100" />
                    <div className="h-3 w-full animate-pulse rounded bg-slate-100" />
                    <div className="flex items-center justify-between pt-1">
                      <div className="h-5 w-16 animate-pulse rounded-full bg-slate-100" />
                      <div className="flex gap-1.5">
                        <div className="h-7 w-7 animate-pulse rounded-lg bg-slate-100" />
                        <div className="h-7 w-7 animate-pulse rounded-lg bg-slate-100" />
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white py-12 text-center text-sm text-slate-400">
              No menu items found.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {filteredItems.map((item) => (
                <div
                  key={item.id}
                  className="flex gap-3.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
                >
                  {item.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.imageUrl}
                      alt={item.name}
                      className="h-20 w-20 shrink-0 rounded-xl border border-slate-100 object-cover"
                    />
                  ) : (
                    <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-400">
                      <ImageIcon className="h-6 w-6" />
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="truncate text-sm font-extrabold text-slate-900">
                          {item.name}
                        </h3>
                        <p className="text-[11px] font-medium text-slate-500">
                          {item.categoryName} {item.sku ? `· ${item.sku}` : ""} ·{" "}
                          {item.prepTimeMinutes}m
                        </p>
                      </div>
                      <span className="shrink-0 text-sm font-extrabold text-amber-700">
                        {formatMoney(item.basePrice, currency)}
                      </span>
                    </div>

                    {item.description && (
                      <p className="mt-1 line-clamp-2 text-xs text-slate-500">
                        {item.description}
                      </p>
                    )}

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleToggleAvailability(item)}
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold transition ${
                            item.isAvailable
                              ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
                              : "bg-rose-100 text-rose-700 hover:bg-rose-200"
                          }`}
                        >
                          {item.isAvailable ? "Available" : "Sold Out"}
                        </button>
                        {item.modifierGroupIds.length > 0 && (
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                            {item.modifierGroupIds.length} modifier(s)
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditItemModal(item)}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                          aria-label={`Edit ${item.name}`}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteItem(item)}
                          className="rounded-lg border border-slate-200 p-1.5 text-rose-600 hover:bg-rose-50"
                          aria-label={`Delete ${item.name}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        /* Categories List */
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Sort</th>
                <th className="px-4 py-3 font-semibold">Category</th>
                <th className="px-4 py-3 font-semibold">Slug</th>
                <th className="px-4 py-3 font-semibold">Items</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {categories.map((cat) => (
                <tr key={cat.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 font-mono text-slate-500">{cat.sortOrder}</td>
                  <td className="px-4 py-3">
                    <p className="font-bold text-slate-900">{cat.name}</p>
                    {cat.description && (
                      <p className="text-[11px] text-slate-500">{cat.description}</p>
                    )}
                  </td>
                  <td className="px-4 py-3 font-mono text-slate-500">{cat.slug}</td>
                  <td className="px-4 py-3 font-semibold text-slate-700">{cat.itemCount}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        cat.isActive
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      {cat.isActive ? "Active" : "Hidden"}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditCatModal(cat)}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteCat(cat)}
                        className="rounded-lg border border-slate-200 p-1.5 text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Menu Item Modal */}
      {itemModalOpen && (
        <div
          onClick={closeItemModal}
          className={`${
            itemModalClosing ? "animate-modal-backdrop-out" : "animate-modal-backdrop"
          } fixed inset-0 z-50 !mt-0 flex items-center justify-center bg-slate-900/50 p-4`}
        >
          <form
            onSubmit={handleSaveItem}
            onClick={(e) => e.stopPropagation()}
            className={`${
              itemModalClosing ? "animate-modal-fade-out" : "animate-modal-fade-in"
            } flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl`}
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <h2 className="text-base font-extrabold text-slate-900">
                {editingItem ? "Edit Menu Item" : "New Menu Item"}
              </h2>
              <button
                type="button"
                onClick={closeItemModal}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 text-xs">
              {/* Photo Preview + URL + Upload */}
              <div>
                <label className="block font-semibold text-slate-700">Item Photo</label>
                <div className="mt-1.5 overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                  <div className="relative aspect-[16/9] w-full bg-slate-100">
                    {itemForm.imageUrl ? (
                      <>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={itemForm.imageUrl}
                          alt="Preview"
                          className="h-full w-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => setItemForm((p) => ({ ...p, imageUrl: "" }))}
                          className="absolute right-2 top-2 rounded-full bg-slate-900/70 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-slate-900"
                        >
                          Remove
                        </button>
                      </>
                    ) : (
                      <div className="flex h-full flex-col items-center justify-center gap-1 text-slate-400">
                        <ImageIcon className="h-7 w-7" />
                        <span>No photo set</span>
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 p-2.5">
                    <input
                      type="text"
                      value={itemForm.imageUrl.startsWith("data:") ? "" : itemForm.imageUrl}
                      onChange={(e) => setItemForm((p) => ({ ...p, imageUrl: e.target.value }))}
                      placeholder={
                        itemForm.imageUrl.startsWith("data:")
                          ? "Uploaded image (paste URL to replace)"
                          : "Paste image URL (https://...)"
                      }
                      className="min-w-[180px] flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800"
                    />
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800">
                      <Upload className="h-3.5 w-3.5" />
                      {uploadingImg ? "Processing..." : "Upload File"}
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleImageUpload}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block font-semibold text-slate-700">Name *</label>
                  <input
                    type="text"
                    required
                    value={itemForm.name}
                    onChange={(e) => setItemForm((p) => ({ ...p, name: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700">Category *</label>
                  <select
                    required
                    value={itemForm.categoryId}
                    onChange={(e) => setItemForm((p) => ({ ...p, categoryId: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-900"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div>
                  <label className="block font-semibold text-slate-700">Price ({currency}) *</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={itemForm.basePrice}
                    onChange={(e) => setItemForm((p) => ({ ...p, basePrice: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700">SKU</label>
                  <input
                    type="text"
                    value={itemForm.sku}
                    onChange={(e) => setItemForm((p) => ({ ...p, sku: e.target.value }))}
                    placeholder="ESP-04"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700">Prep (min)</label>
                  <input
                    type="number"
                    min={1}
                    value={itemForm.prepTimeMinutes}
                    onChange={(e) =>
                      setItemForm((p) => ({ ...p, prepTimeMinutes: e.target.value }))
                    }
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700">Sort Order</label>
                  <input
                    type="number"
                    min={0}
                    value={itemForm.sortOrder}
                    onChange={(e) => setItemForm((p) => ({ ...p, sortOrder: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700">Description</label>
                <textarea
                  rows={2}
                  value={itemForm.description}
                  onChange={(e) => setItemForm((p) => ({ ...p, description: e.target.value }))}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-slate-900"
                />
              </div>

              <div className="flex flex-wrap gap-4 pt-1">
                <label className="inline-flex items-center gap-2 font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={itemForm.isAvailable}
                    onChange={(e) => setItemForm((p) => ({ ...p, isAvailable: e.target.checked }))}
                  />
                  Available
                </label>
                <label className="inline-flex items-center gap-2 font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={itemForm.availableForDineIn}
                    onChange={(e) =>
                      setItemForm((p) => ({ ...p, availableForDineIn: e.target.checked }))
                    }
                  />
                  Dine-In
                </label>
                <label className="inline-flex items-center gap-2 font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={itemForm.availableForTakeaway}
                    onChange={(e) =>
                      setItemForm((p) => ({ ...p, availableForTakeaway: e.target.checked }))
                    }
                  />
                  Take-Away
                </label>
              </div>

              {/* Modifier Groups Assignment */}
              <div>
                <label className="block font-semibold text-slate-700">Modifier Groups</label>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {modifierGroups.map((g) => {
                    const checked = itemForm.modifierGroupIds.includes(g.id);
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => toggleModifierGroupId(g.id)}
                        className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                          checked
                            ? "border-amber-600 bg-amber-50 text-amber-900"
                            : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        {checked && <Check className="h-3.5 w-3.5 text-amber-700" />}
                        {g.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-100 bg-slate-50 px-5 py-3.5">
              <button
                type="button"
                onClick={closeItemModal}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingItem}
                className="rounded-xl bg-amber-700 px-5 py-2 text-xs font-bold text-white hover:bg-amber-800 disabled:opacity-50"
              >
                {savingItem ? "Saving..." : editingItem ? "Save Changes" : "Create Item"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Category Modal */}
      {catModalOpen && (
        <div
          onClick={closeCatModal}
          className={`${
            catModalClosing ? "animate-modal-backdrop-out" : "animate-modal-backdrop"
          } fixed inset-0 z-50 !mt-0 flex items-center justify-center bg-slate-900/50 p-4`}
        >
          <form
            onSubmit={handleSaveCat}
            onClick={(e) => e.stopPropagation()}
            className={`${
              catModalClosing ? "animate-modal-fade-out" : "animate-modal-fade-in"
            } w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl`}
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <h2 className="text-base font-extrabold text-slate-900">
                {editingCat ? "Edit Category" : "New Category"}
              </h2>
              <button
                type="button"
                onClick={closeCatModal}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-3 px-5 py-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700">Name *</label>
                <input
                  type="text"
                  required
                  value={catForm.name}
                  onChange={(e) => setCatForm((p) => ({ ...p, name: e.target.value }))}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-slate-900"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700">Slug (auto if blank)</label>
                  <input
                    type="text"
                    value={catForm.slug}
                    onChange={(e) => setCatForm((p) => ({ ...p, slug: e.target.value }))}
                    placeholder="espresso-bar"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700">Sort Order</label>
                  <input
                    type="number"
                    min={0}
                    value={catForm.sortOrder}
                    onChange={(e) => setCatForm((p) => ({ ...p, sortOrder: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-slate-900"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700">Description</label>
                <input
                  type="text"
                  value={catForm.description}
                  onChange={(e) => setCatForm((p) => ({ ...p, description: e.target.value }))}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-slate-900"
                />
              </div>
              <label className="inline-flex items-center gap-2 font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={catForm.isActive}
                  onChange={(e) => setCatForm((p) => ({ ...p, isActive: e.target.checked }))}
                />
                Active (visible on guest menu)
              </label>
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-100 bg-slate-50 px-5 py-3.5">
              <button
                type="button"
                onClick={closeCatModal}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingCat}
                className="rounded-xl bg-amber-700 px-5 py-2 text-xs font-bold text-white hover:bg-amber-800 disabled:opacity-50"
              >
                {savingCat ? "Saving..." : "Save Category"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
