"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Edit2,
  GripVertical,
  Lock,
  Plus,
  Shield,
  ShieldCheck,
  Sliders,
  Trash2,
  UserCheck,
  UserX,
  X,
} from "lucide-react";
import { useCmsAuth } from "@/components/cms/CmsShell";
import type { CmsRole, CmsRoleRecord, CmsUser, RolePermissions } from "@/model/cms.types";
import {
  createCmsRole,
  createCmsUser,
  deleteCmsRole,
  deleteCmsUser,
  fetchCmsUsers,
  reorderCmsRoles,
  updateCmsRole,
  updateCmsUser,
} from "@/services/cms.service";

interface UserFormState {
  username: string;
  fullName: string;
  password: string;
  role: CmsRole;
  isActive: boolean;
}

const DEFAULT_NEW_ROLE_PERMISSIONS: RolePermissions = {
  analytics: { view: false },
  orders: { view: true },
  menuKitchen: { view: true, manage: false },
  menuBarista: { view: true, manage: false },
  modifiersKitchen: { view: true, manage: false },
  modifiersBarista: { view: true, manage: false },
  discounts: { view: false, manage: false },
  cashierPins: { view: false, manage: false },
  settings: { view: false, manage: false },
};

const PERMISSION_ROWS = [
  {
    key: "analytics",
    label: "Sales & Analytics",
    desc: "Revenue KPIs, charts, top items, and sales inquiry table",
    viewOnly: true,
  },
  {
    key: "orders",
    label: "Orders & History",
    desc: "Browse orders, filter payments, and view receipts/kitchen notes",
    viewOnly: true,
  },
  {
    key: "menuKitchen",
    label: "Menu — Kitchen",
    desc: "View and manage Kitchen menu items (food & pastry)",
    viewOnly: false,
  },
  {
    key: "menuBarista",
    label: "Menu — Barista",
    desc: "View and manage Barista menu items (coffee & drinks)",
    viewOnly: false,
  },
  {
    key: "modifiersKitchen",
    label: "Modifiers — Kitchen",
    desc: "View and manage Kitchen modifier groups & options",
    viewOnly: false,
  },
  {
    key: "modifiersBarista",
    label: "Modifiers — Barista",
    desc: "View and manage Barista modifier groups & options",
    viewOnly: false,
  },
  {
    key: "discounts",
    label: "Discounts & Promos",
    desc: "Periodic seasonal discounts (Christmas, New Year, etc.)",
    viewOnly: false,
  },
  {
    key: "cashierPins",
    label: "Cashier PINs",
    desc: "Numeric PINs used to access the Cashier Monitor",
    viewOnly: false,
  },
  {
    key: "settings",
    label: "Cafe Settings",
    desc: "Cafe profile, tax rate, service charge, and receipt footer",
    viewOnly: false,
  },
] as const;

function slugifyRoleCode(name: string): string {
  return name
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40);
}

export default function CmsUsersPage() {
  const { user: currentUser } = useCmsAuth();
  const isOwner = currentUser?.role === "OWNER";

  const [users, setUsers] = useState<CmsUser[]>([]);
  const [roles, setRoles] = useState<CmsRoleRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Create / Edit Role modal
  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<CmsRoleRecord | null>(null);
  const [roleDisplayName, setRoleDisplayName] = useState("");
  const [roleCode, setRoleCode] = useState("");
  const [roleCodeTouched, setRoleCodeTouched] = useState(false);
  const [roleDesc, setRoleDesc] = useState("");
  const [rolePerms, setRolePerms] = useState<RolePermissions>(DEFAULT_NEW_ROLE_PERMISSIONS);
  const [savingRole, setSavingRole] = useState(false);
  const [reorderingRoles, setReorderingRoles] = useState(false);
  const [draggedRoleCode, setDraggedRoleCode] = useState<string | null>(null);

  // Staff Account modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<CmsUser | null>(null);
  const [form, setForm] = useState<UserFormState>({
    username: "",
    fullName: "",
    password: "",
    role: "SUPERVISOR",
    isActive: true,
  });
  const [saving, setSaving] = useState(false);

  const hasOwner = users.some((u) => u.role === "OWNER");
  const isEditingOwner = editingUser?.role === "OWNER";
  const editableRoles = roles.filter((r) => r.role !== "OWNER");

  const loadData = useCallback(async () => {
    if (!isOwner) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetchCmsUsers();
      setUsers(res.users);
      setRoles(res.roles);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load CMS users and roles.");
    } finally {
      setLoading(false);
    }
  }, [isOwner]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function toggleRoleModalPerm(
    key: (typeof PERMISSION_ROWS)[number]["key"],
    field: "view" | "manage"
  ) {
    setRolePerms((prev) => {
      if (key === "analytics" || key === "orders") {
        return { ...prev, [key]: { view: !prev[key].view } };
      }
      const current = prev[key];
      if (field === "view") {
        const nextView = !current.view;
        return {
          ...prev,
          [key]: { view: nextView, manage: nextView ? current.manage : false },
        };
      }
      const nextManage = !current.manage;
      return {
        ...prev,
        [key]: { view: nextManage ? true : current.view, manage: nextManage },
      };
    });
  }

  function openNewRoleModal() {
    setEditingRole(null);
    setRoleDisplayName("");
    setRoleCode("");
    setRoleCodeTouched(false);
    setRoleDesc("");
    setRolePerms(DEFAULT_NEW_ROLE_PERMISSIONS);
    setError(null);
    setRoleModalOpen(true);
  }

  function openEditRoleModal(target: CmsRoleRecord) {
    setEditingRole(target);
    setRoleDisplayName(target.displayName);
    setRoleCode(target.role);
    setRoleCodeTouched(true);
    setRoleDesc(target.description ?? "");
    setRolePerms(target.permissions);
    setError(null);
    setRoleModalOpen(true);
  }

  async function handleSaveRoleModal(e: React.FormEvent) {
    e.preventDefault();
    setSavingRole(true);
    setError(null);
    setNotice(null);
    try {
      if (editingRole) {
        await updateCmsRole(editingRole.role, {
          displayName: roleDisplayName.trim(),
          description: roleDesc.trim() || null,
          permissions: rolePerms,
        });
        setNotice(`Updated role "${roleDisplayName.trim()}" (${editingRole.role}).`);
      } else {
        const res = await createCmsRole({
          role: roleCode.trim() || undefined,
          displayName: roleDisplayName.trim(),
          description: roleDesc.trim() || null,
          permissions: rolePerms,
        });
        setNotice(`Created role "${res.role.displayName}" (${res.role.role}).`);
      }
      setRoleModalOpen(false);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save role.");
    } finally {
      setSavingRole(false);
    }
  }

  async function persistRoleOrder(nextRoles: CmsRoleRecord[]) {
    const prevRoles = roles;
    setRoles(nextRoles);
    setReorderingRoles(true);
    setError(null);
    try {
      const res = await reorderCmsRoles(nextRoles.map((r) => r.role));
      setRoles(res.roles);
      setNotice("Role hierarchy order updated.");
    } catch (err) {
      setRoles(prevRoles);
      setError(err instanceof Error ? err.message : "Failed to reorder roles.");
    } finally {
      setReorderingRoles(false);
    }
  }

  function handleMoveRole(roleCodeToMove: string, direction: "up" | "down") {
    const ownerRow = roles.find((r) => r.role === "OWNER");
    const nonOwners = roles.filter((r) => r.role !== "OWNER");
    const idx = nonOwners.findIndex((r) => r.role === roleCodeToMove);
    if (idx === -1) return;
    const swapIdx = direction === "up" ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= nonOwners.length) return;
    const nextNonOwners = [...nonOwners];
    [nextNonOwners[idx], nextNonOwners[swapIdx]] = [nextNonOwners[swapIdx], nextNonOwners[idx]];
    const nextRoles = ownerRow ? [ownerRow, ...nextNonOwners] : nextNonOwners;
    void persistRoleOrder(nextRoles);
  }

  function handleDropRole(targetRoleCode: string) {
    if (!draggedRoleCode || draggedRoleCode === targetRoleCode || targetRoleCode === "OWNER") {
      setDraggedRoleCode(null);
      return;
    }
    const ownerRow = roles.find((r) => r.role === "OWNER");
    const nonOwners = roles.filter((r) => r.role !== "OWNER");
    const fromIdx = nonOwners.findIndex((r) => r.role === draggedRoleCode);
    const toIdx = nonOwners.findIndex((r) => r.role === targetRoleCode);
    setDraggedRoleCode(null);
    if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return;

    const nextNonOwners = [...nonOwners];
    const [moved] = nextNonOwners.splice(fromIdx, 1);
    nextNonOwners.splice(toIdx, 0, moved);
    const nextRoles = ownerRow ? [ownerRow, ...nextNonOwners] : nextNonOwners;
    void persistRoleOrder(nextRoles);
  }

  async function handleDeleteRole(target: CmsRoleRecord) {
    if (
      !window.confirm(
        `Delete role "${target.displayName}" (${target.role})? This cannot be undone.`
      )
    ) {
      return;
    }
    setError(null);
    setNotice(null);
    try {
      await deleteCmsRole(target.role);
      setNotice(`Deleted role "${target.displayName}" (${target.role}).`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete role.");
    }
  }

  function openCreateModal() {
    setEditingUser(null);
    setForm({
      username: "",
      fullName: "",
      password: "",
      role: editableRoles[0]?.role ?? "SUPERVISOR",
      isActive: true,
    });
    setError(null);
    setModalOpen(true);
  }

  function openEditModal(target: CmsUser) {
    setEditingUser(target);
    setForm({
      username: target.username,
      fullName: target.fullName,
      password: "",
      role: target.role,
      isActive: target.isActive,
    });
    setError(null);
    setModalOpen(true);
  }

  async function handleSubmitUser(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      if (editingUser) {
        const payload: Parameters<typeof updateCmsUser>[1] = {
          username: form.username.trim(),
          fullName: form.fullName.trim(),
          role: form.role,
          isActive: form.isActive,
        };
        if (form.password.trim().length > 0) {
          payload.password = form.password;
        }
        await updateCmsUser(editingUser.id, payload);
        setNotice(`Updated "${form.fullName.trim()}" (${form.role}).`);
      } else {
        await createCmsUser({
          username: form.username.trim(),
          fullName: form.fullName.trim(),
          password: form.password,
          role: form.role,
          isActive: form.isActive,
        });
        setNotice(`Created ${form.role} account "${form.username.trim()}".`);
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save user.");
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(target: CmsUser) {
    setError(null);
    setNotice(null);
    try {
      await updateCmsUser(target.id, { isActive: !target.isActive });
      setNotice(`${target.fullName} is now ${!target.isActive ? "active" : "inactive"}.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update status.");
    }
  }

  async function handleDeleteUser(target: CmsUser) {
    if (!window.confirm(`Delete CMS user "${target.fullName}" (@${target.username})?`)) return;
    setError(null);
    setNotice(null);
    try {
      await deleteCmsUser(target.id);
      setNotice(`Deleted "${target.fullName}".`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete user.");
    }
  }

  if (!isOwner) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-center">
        <Lock className="mx-auto h-8 w-8 text-amber-700" />
        <h1 className="mt-3 text-lg font-extrabold text-slate-900">Owner Access Required</h1>
        <p className="mt-1 text-sm text-slate-600">
          Only users with the <strong>OWNER</strong> role can manage CMS staff accounts and roles.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Staff &amp; Roles</h1>
          <p className="text-sm text-slate-500">
            Manage CMS staff accounts, create custom roles, and configure UI visibility, access &amp; actions
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {/* <button
            type="button"
            onClick={openNewRoleModal}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-800 shadow-sm hover:bg-slate-50"
          >
            <Shield className="h-4 w-4 text-sky-700" />
            Add New Role
          </button> */}
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 rounded-xl bg-amber-700 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-amber-800"
          >
            <Plus className="h-4 w-4" />
            Add Staff Account
          </button>
        </div>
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

      {/* Staff Accounts List */}
      {loading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="h-20 animate-pulse rounded-2xl border border-slate-200 bg-white"
            />
          ))}
        </div>
      ) : (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-5 py-3">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
              CMS Staff Accounts ({users.length})
            </h2>
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800">
              <ShieldCheck className="h-3.5 w-3.5" />
              Max 1 Owner (Admin) account
            </span>
          </div>
          <div className="divide-y divide-slate-100">
            {users.map((item) => {
              const isSelf = item.id === currentUser?.id;
              const roleMeta = roles.find((r) => r.role === item.role);
              return (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-4 px-5 py-4"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-extrabold text-slate-900">
                        {item.fullName}
                      </span>
                      <span className="font-mono text-xs text-slate-500">@{item.username}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${item.role === "OWNER"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-sky-100 text-sky-800"
                          }`}
                      >
                        {roleMeta?.displayName || item.role}
                      </span>
                      {!item.isActive && (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-500">
                          Inactive
                        </span>
                      )}
                      {isSelf && (
                        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                          You
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-400">
                      {item.lastLoginAt
                        ? `Last login: ${new Date(item.lastLoginAt).toLocaleString("id-ID", {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })}`
                        : "Never signed in yet"}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isSelf}
                      onClick={() => handleToggleActive(item)}
                      title={item.isActive ? "Deactivate" : "Activate"}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {item.isActive ? (
                        <>
                          <UserX className="h-3.5 w-3.5" />
                          Disable
                        </>
                      ) : (
                        <>
                          <UserCheck className="h-3.5 w-3.5" />
                          Enable
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditModal(item)}
                      className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
                      title="Edit"
                    >
                      <Edit2 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      disabled={isSelf}
                      onClick={() => handleDeleteUser(item)}
                      className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-40"
                      title="Delete"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Roles List Table */}
      {!loading && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-700">
                <Sliders className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  Roles List ({roles.length})
                </h2>
                <p className="text-xs text-slate-500">
                  Drag rows or use the arrows to customize role hierarchy. Only{" "}
                  <strong>OWNER (Admin)</strong> can manage roles and permissions.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={openNewRoleModal}
              className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2 text-xs font-bold text-sky-800 hover:bg-sky-100"
            >
              <Plus className="h-3.5 w-3.5" />
              New Role
            </button>
          </div>

          <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="w-28 px-4 py-2.5">Hierarchy</th>
                  <th className="px-4 py-2.5">Role</th>
                  <th className="px-4 py-2.5">Code</th>
                  <th className="px-4 py-2.5">Description</th>
                  <th className="px-4 py-2.5 text-center">Staff</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {roles.map((r, index) => {
                  const isOwnerRole = r.role === "OWNER";
                  const nonOwnerIdx = editableRoles.findIndex((er) => er.role === r.role);
                  const canMoveUp = !isOwnerRole && nonOwnerIdx > 0;
                  const canMoveDown =
                    !isOwnerRole && nonOwnerIdx >= 0 && nonOwnerIdx < editableRoles.length - 1;
                  return (
                    <tr
                      key={r.role}
                      draggable={!isOwnerRole && !reorderingRoles}
                      onDragStart={() => !isOwnerRole && setDraggedRoleCode(r.role)}
                      onDragOver={(e) => {
                        if (!isOwnerRole) e.preventDefault();
                      }}
                      onDrop={() => handleDropRole(r.role)}
                      onDragEnd={() => setDraggedRoleCode(null)}
                      className={`transition ${
                        isOwnerRole
                          ? "bg-amber-50/30"
                          : draggedRoleCode === r.role
                            ? "bg-sky-50 opacity-60"
                            : "hover:bg-slate-50/80"
                      }`}
                    >
                      <td className="whitespace-nowrap px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          {isOwnerRole ? (
                            <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-amber-100 font-mono text-[11px] font-extrabold text-amber-900">
                              #1
                            </span>
                          ) : (
                            <>
                              <GripVertical
                                className="h-3.5 w-3.5 cursor-grab text-slate-300 active:cursor-grabbing"
                                aria-hidden="true"
                              />
                              <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-md bg-slate-100 px-1.5 font-mono text-[11px] font-bold text-slate-700">
                                #{index + 1}
                              </span>
                              <div className="inline-flex items-center gap-0.5">
                                <button
                                  type="button"
                                  disabled={!canMoveUp || reorderingRoles}
                                  onClick={() => handleMoveRole(r.role, "up")}
                                  title="Move up in hierarchy"
                                  className="rounded p-0.5 text-slate-500 hover:bg-slate-200/70 disabled:cursor-not-allowed disabled:opacity-30"
                                >
                                  <ArrowUp className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={!canMoveDown || reorderingRoles}
                                  onClick={() => handleMoveRole(r.role, "down")}
                                  title="Move down in hierarchy"
                                  className="rounded p-0.5 text-slate-500 hover:bg-slate-200/70 disabled:cursor-not-allowed disabled:opacity-30"
                                >
                                  <ArrowDown className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                            isOwnerRole
                              ? "bg-amber-100 text-amber-800"
                              : "bg-sky-100 text-sky-800"
                          }`}
                        >
                          {r.displayName}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] font-semibold text-slate-600">
                        {r.role}
                      </td>
                      <td className="px-4 py-3 text-slate-500">{r.description || "—"}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-center font-bold text-slate-700">
                        {r.userCount}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        {isOwnerRole ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                            <Lock className="h-3 w-3" />
                            Full Access (Locked)
                          </span>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditRoleModal(r)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
                            >
                              <Edit2 className="h-3 w-3" />
                              Edit
                            </button>
                            {!r.isSystem && r.role !== "SUPERVISOR" && (
                              <button
                                type="button"
                                onClick={() => handleDeleteRole(r)}
                                className="rounded-lg border border-rose-200 p-1 text-rose-600 hover:bg-rose-50"
                                title={`Delete ${r.displayName}`}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Create / Edit Role Modal */}
      {roleModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleSaveRoleModal}
            className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  {editingRole ? `Edit Role — ${editingRole.displayName}` : "Create New Role"}
                </h2>
                <p className="text-xs text-slate-500">
                  Configure role details, UI visibility, page access &amp; action permissions
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRoleModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto px-6 py-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Role Name *</label>
                  <input
                    type="text"
                    required
                    value={roleDisplayName}
                    onChange={(e) => {
                      const val = e.target.value;
                      setRoleDisplayName(val);
                      if (!editingRole && !roleCodeTouched) {
                        setRoleCode(slugifyRoleCode(val));
                      }
                    }}
                    placeholder="e.g. Store Manager, Finance"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Role Code *</label>
                  <input
                    type="text"
                    required
                    disabled={Boolean(editingRole)}
                    value={roleCode}
                    onChange={(e) => {
                      setRoleCodeTouched(true);
                      setRoleCode(slugifyRoleCode(e.target.value));
                    }}
                    placeholder="e.g. STORE_MANAGER"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-sm uppercase text-slate-900 focus:border-amber-600 focus:outline-none disabled:bg-slate-50 disabled:text-slate-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">Description</label>
                <input
                  type="text"
                  value={roleDesc}
                  onChange={(e) => setRoleDesc(e.target.value)}
                  placeholder="Optional description of what this role handles"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
                />
              </div>

              <div>
                <p className="mb-2 text-xs font-bold text-slate-700">
                  Permissions (UI Visibility, Access &amp; Actions)
                </p>
                <div className="overflow-hidden rounded-xl border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-100 bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      <tr>
                        <th className="px-3 py-2">Module</th>
                        <th className="px-3 py-2 text-center">View / Access</th>
                        <th className="px-3 py-2 text-center">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {PERMISSION_ROWS.map((row) => {
                        const isViewOn = rolePerms[row.key].view;
                        const isManageOn = !row.viewOnly && rolePerms[row.key].manage;
                        return (
                          <tr key={row.key}>
                            <td className="px-3 py-2.5 font-semibold text-slate-800">
                              {row.label}
                            </td>
                            <td className="px-3 py-2.5 text-center">
                              <button
                                type="button"
                                role="switch"
                                aria-checked={isViewOn}
                                onClick={() => toggleRoleModalPerm(row.key, "view")}
                                className={`relative inline-flex h-5 w-9 items-center rounded-full transition ${isViewOn ? "bg-amber-700" : "bg-slate-200"
                                  }`}
                              >
                                <span
                                  className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition ${isViewOn ? "translate-x-4" : "translate-x-1"
                                    }`}
                                />
                              </button>
                            </td>
                            <td className="px-3 py-2.5 text-center">
                              {row.viewOnly ? (
                                <span className="text-[10px] italic text-slate-400">Read-only</span>
                              ) : (
                                <button
                                  type="button"
                                  role="switch"
                                  aria-checked={isManageOn}
                                  onClick={() => toggleRoleModalPerm(row.key, "manage")}
                                  className={`relative inline-flex h-5 w-9 items-center rounded-full transition ${isManageOn ? "bg-emerald-600" : "bg-slate-200"
                                    }`}
                                >
                                  <span
                                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition ${isManageOn ? "translate-x-4" : "translate-x-1"
                                      }`}
                                  />
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                      <tr className="bg-slate-50/70">
                        <td className="px-3 py-2.5 font-semibold text-slate-600">
                          Staff &amp; Role Settings
                        </td>
                        <td colSpan={2} className="px-3 py-2.5 text-center">
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                            <Lock className="h-2.5 w-2.5" />
                            Admin (OWNER) Only
                          </span>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {error && (
                <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                  {error}
                </p>
              )}
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-100 bg-slate-50 px-6 py-3.5">
              <button
                type="button"
                onClick={() => setRoleModalOpen(false)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingRole}
                className="rounded-xl bg-amber-700 px-4 py-2 text-xs font-bold text-white hover:bg-amber-800 disabled:opacity-50"
              >
                {savingRole ? "Saving..." : editingRole ? "Save Changes" : "Create Role"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Create / Edit Staff Account Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleSubmitUser}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-extrabold text-slate-900">
                {editingUser ? "Edit Staff Account" : "New Staff Account"}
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
                <label className="block text-xs font-semibold text-slate-700">Full Name *</label>
                <input
                  type="text"
                  required
                  value={form.fullName}
                  onChange={(e) => setForm((p) => ({ ...p, fullName: e.target.value }))}
                  placeholder="e.g. Budi Santoso"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">Username *</label>
                <input
                  type="text"
                  required
                  value={form.username}
                  onChange={(e) => setForm((p) => ({ ...p, username: e.target.value }))}
                  placeholder="e.g. budi.spv"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">Role *</label>
                <select
                  value={form.role}
                  disabled={isEditingOwner}
                  onChange={(e) => setForm((p) => ({ ...p, role: e.target.value }))}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-900 focus:border-amber-600 focus:outline-none disabled:bg-slate-50 disabled:text-slate-500"
                >
                  {roles.map((r) => {
                    const isOwnerOption = r.role === "OWNER";
                    const disabled =
                      (isOwnerOption && hasOwner && !isEditingOwner) ||
                      (!isOwnerOption && isEditingOwner);
                    return (
                      <option key={r.role} value={r.role} disabled={disabled}>
                        {r.displayName} ({r.role}
                        {isOwnerOption && hasOwner && !isEditingOwner ? " — Only 1 allowed" : ""})
                      </option>
                    );
                  })}
                </select>
                {hasOwner && !isEditingOwner && (
                  <p className="mt-1 text-[11px] text-slate-400">
                    Only one OWNER (admin) account is allowed. Assign Supervisor or any custom role.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  {editingUser ? "New Password (leave blank to keep current)" : "Password *"}
                </label>
                <input
                  type="password"
                  required={!editingUser}
                  minLength={6}
                  value={form.password}
                  onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))}
                  placeholder={editingUser ? "••••••••" : "Minimum 6 characters"}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
                />
              </div>

              <label className="flex items-center gap-2 pt-1 text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => setForm((p) => ({ ...p, isActive: e.target.checked }))}
                  className="h-4 w-4 rounded border-slate-300 text-amber-700 focus:ring-amber-600"
                />
                Account is active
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
                {saving ? "Saving..." : editingUser ? "Save Changes" : "Create Account"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
