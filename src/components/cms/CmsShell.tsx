"use client";

import { createContext, useContext, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Coffee,
  FileSpreadsheet,
  KeyRound,
  Lock,
  LogOut,
  Menu as MenuIcon,
  QrCode,
  ReceiptText,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Tag,
  Users,
  UtensilsCrossed,
  WifiOff,
  X,
} from "lucide-react";
import type { CmsAuthUser, CmsRole, PermissionModule, RolePermissions } from "@/model/cms.types";
import { checkAdminAuth, IpBlockedError, loginAdmin, logoutAdmin } from "@/services/cms.service";
import EntranceQrModal from "@/components/cashier/EntranceQrModal";

const FULL_PERMISSIONS: RolePermissions = {
  analytics: { view: true },
  orders: { view: true },
  menuKitchen: { view: true, manage: true },
  menuBarista: { view: true, manage: true },
  modifiersKitchen: { view: true, manage: true },
  modifiersBarista: { view: true, manage: true },
  discounts: { view: true, manage: true },
  cashierPins: { view: true, manage: true },
  settings: { view: true, manage: true },
};

interface CmsAuthContextValue {
  user: CmsAuthUser | null;
  permissions: RolePermissions;
  canView: (module: PermissionModule) => boolean;
  canManage: (
    module:
      | "menuKitchen"
      | "menuBarista"
      | "modifiersKitchen"
      | "modifiersBarista"
      | "discounts"
      | "cashierPins"
      | "settings"
  ) => boolean;
}

const CmsAuthContext = createContext<CmsAuthContextValue>({
  user: null,
  permissions: FULL_PERMISSIONS,
  canView: () => true,
  canManage: () => true,
});

export function useCmsAuth(): CmsAuthContextValue {
  return useContext(CmsAuthContext);
}

const NAV_ITEMS: Array<{
  href: string;
  label: string;
  icon: typeof BarChart3;
  exact: boolean;
  roles?: CmsRole[];
  permissionModule?: PermissionModule;
  permissionAny?: PermissionModule[];
}> = [
  { href: "/cms", label: "Sales & Analytics", icon: BarChart3, exact: true, permissionModule: "analytics" },
  { href: "/cms/reports", label: "Sales Report", icon: FileSpreadsheet, exact: false, permissionModule: "analytics" },
  { href: "/cms/orders", label: "Orders & History", icon: ReceiptText, exact: false, permissionModule: "orders" },
  {
    href: "/cms/menu",
    label: "Menus & Categories",
    icon: UtensilsCrossed,
    exact: false,
    permissionAny: ["menuKitchen", "menuBarista"],
  },
  {
    href: "/cms/modifiers",
    label: "Modifiers",
    icon: SlidersHorizontal,
    exact: false,
    permissionAny: ["modifiersKitchen", "modifiersBarista"],
  },
  {
    href: "/cms/discounts",
    label: "Discounts & Promos",
    icon: Tag,
    exact: false,
    permissionModule: "discounts",
  },
  { href: "/cms/cashier-pins", label: "Cashier PINs", icon: KeyRound, exact: false, permissionModule: "cashierPins" },
  { href: "/cms/users", label: "Staff & Roles", icon: Users, exact: false, roles: ["OWNER"] },
  { href: "/cms/settings", label: "Cafe Settings", icon: Settings, exact: false, permissionModule: "settings" },
];

export default function CmsShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [authChecked, setAuthChecked] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [ipBlocked, setIpBlocked] = useState<{ message: string; clientIp: string } | null>(null);
  const [cmsUser, setCmsUser] = useState<CmsAuthUser | null>(null);
  const [permissions, setPermissions] = useState<RolePermissions>(FULL_PERMISSIONS);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [entranceQrOpen, setEntranceQrOpen] = useState(false);

  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);

  useEffect(() => {
    checkAdminAuth()
      .then((res) => {
        setAuthenticated(res.authenticated);
        if (res.user) {
          setCmsUser(res.user);
        } else if (res.authenticated && res.username) {
          setCmsUser({
            id: "",
            username: res.username,
            fullName: res.fullName ?? res.username,
            role: res.role ?? "SUPERVISOR",
          });
        }
        if (res.permissions) {
          setPermissions(res.permissions);
        }
      })
      .catch((err) => {
        if (err instanceof IpBlockedError) {
          setIpBlocked({ message: err.message, clientIp: err.clientIp });
        }
        setAuthenticated(false);
      })
      .finally(() => setAuthChecked(true));
  }, []);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoggingIn(true);
    setLoginError(null);
    try {
      const res = await loginAdmin(username, password);
      setAuthenticated(res.authenticated);
      setCmsUser(res.user);
      if (res.permissions) {
        setPermissions(res.permissions);
      }
      setPassword("");
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : "Invalid credentials.");
    } finally {
      setLoggingIn(false);
    }
  }

  async function handleLogout() {
    await logoutAdmin().catch(() => {});
    setAuthenticated(false);
    setCmsUser(null);
    setPermissions(FULL_PERMISSIONS);
  }

  const canView = (mod: PermissionModule) => {
    if (cmsUser?.role === "OWNER") return true;
    return Boolean(permissions[mod]?.view);
  };

  const canManage = (
    mod:
      | "menuKitchen"
      | "menuBarista"
      | "modifiersKitchen"
      | "modifiersBarista"
      | "discounts"
      | "cashierPins"
      | "settings"
  ) => {
    if (cmsUser?.role === "OWNER") return true;
    return Boolean(permissions[mod]?.view && permissions[mod]?.manage);
  };

  const visibleNavItems = NAV_ITEMS.filter((item) => {
    if (item.roles && (!cmsUser || !item.roles.includes(cmsUser.role))) return false;
    if (item.permissionModule && !canView(item.permissionModule)) return false;
    if (item.permissionAny && !item.permissionAny.some((m) => canView(m))) return false;
    return true;
  });

  // Route-level access guard based on UI visibility / access permissions
  const activeNav = NAV_ITEMS.find((item) =>
    item.exact
      ? pathname === item.href
      : pathname === item.href || pathname.startsWith(`${item.href}/`)
  );
  const hasPageAccess =
    !activeNav ||
    ((!activeNav.roles || (cmsUser && activeNav.roles.includes(cmsUser.role))) &&
      (!activeNav.permissionModule || canView(activeNav.permissionModule)) &&
      (!activeNav.permissionAny || activeNav.permissionAny.some((m) => canView(m))));

  if (!authChecked) {
    const isOrders = pathname.startsWith("/cms/orders");
    const isMenu = pathname.startsWith("/cms/menu");
    const isModifiers = pathname.startsWith("/cms/modifiers");
    const isSettings = pathname.startsWith("/cms/settings");

    return (
      <div className="min-h-screen bg-slate-100 lg:flex">
        <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
          <div className="flex items-center gap-2.5 border-b border-slate-100 px-5 py-4">
            <div className="h-9 w-9 animate-pulse rounded-xl bg-slate-200" />
            <div className="space-y-1.5">
              <div className="h-3.5 w-24 animate-pulse rounded bg-slate-200" />
              <div className="h-2.5 w-28 animate-pulse rounded bg-slate-100" />
            </div>
          </div>
          <div className="space-y-2 p-3">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="h-10 animate-pulse rounded-xl bg-slate-100" />
            ))}
          </div>
        </aside>
        <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-6xl space-y-6">
            <div className="flex items-center justify-between">
              <div className="space-y-2">
                <div className="h-7 w-48 animate-pulse rounded-lg bg-slate-200" />
                <div className="h-4 w-72 animate-pulse rounded bg-slate-200/70" />
              </div>
              {!isSettings && <div className="h-9 w-28 animate-pulse rounded-xl bg-slate-200" />}
            </div>

            {isOrders ? (
              <>
                <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-6">
                  <div className="h-9 animate-pulse rounded-xl bg-slate-100 lg:col-span-2" />
                  <div className="h-9 animate-pulse rounded-xl bg-slate-100" />
                  <div className="h-9 animate-pulse rounded-xl bg-slate-100" />
                  <div className="h-9 animate-pulse rounded-xl bg-slate-100" />
                  <div className="h-9 animate-pulse rounded-xl bg-slate-100" />
                </div>
                <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-5 py-3">
                  <div className="h-3.5 w-36 animate-pulse rounded bg-slate-200" />
                  <div className="h-3.5 w-44 animate-pulse rounded bg-slate-200" />
                </div>
                <div className="space-y-3">
                  {[0, 1, 2, 3, 4].map((i) => (
                    <div
                      key={i}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm"
                    >
                      <div className="flex items-center gap-3">
                        <div className="h-7 w-12 animate-pulse rounded-xl bg-amber-100/80" />
                        <div className="space-y-1.5">
                          <div className="flex items-center gap-2">
                            <div className="h-4 w-36 animate-pulse rounded bg-slate-200" />
                            <div className="h-4 w-12 animate-pulse rounded-full bg-slate-100" />
                            <div className="h-4 w-14 animate-pulse rounded-full bg-slate-100" />
                          </div>
                          <div className="h-3 w-52 animate-pulse rounded bg-slate-100" />
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="h-4 w-20 animate-pulse rounded bg-slate-200" />
                        <div className="h-8 w-20 animate-pulse rounded-lg bg-slate-100" />
                      </div>
                    </div>
                  ))}
                </div>
              </>
            ) : isMenu ? (
              <>
                <div className="flex gap-2 border-b border-slate-200 pb-2">
                  <div className="h-8 w-28 animate-pulse rounded-xl bg-slate-200" />
                  <div className="h-8 w-28 animate-pulse rounded-xl bg-slate-100" />
                </div>
                <div className="flex gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
                  <div className="h-9 flex-1 animate-pulse rounded-xl bg-slate-100" />
                  <div className="h-9 w-36 animate-pulse rounded-xl bg-slate-100" />
                </div>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {[0, 1, 2, 3, 4, 5].map((i) => (
                    <div
                      key={i}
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
              </>
            ) : isModifiers ? (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {[0, 1, 2, 3].map((i) => (
                  <div
                    key={i}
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
            ) : isSettings ? (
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
                  <div className="h-10 w-36 animate-pulse rounded-xl bg-slate-200" />
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="h-3.5 w-28 animate-pulse rounded bg-slate-200" />
                  <div className="mt-4 space-y-3 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-4">
                    <div className="mx-auto h-4 w-32 animate-pulse rounded bg-slate-200" />
                    <div className="mx-auto h-3 w-44 animate-pulse rounded bg-slate-100" />
                    <div className="my-2 border-t border-dashed border-slate-200" />
                    <div className="flex justify-between">
                      <div className="h-3 w-24 animate-pulse rounded bg-slate-200" />
                      <div className="h-3 w-12 animate-pulse rounded bg-slate-200" />
                    </div>
                    <div className="flex justify-between">
                      <div className="h-3 w-20 animate-pulse rounded bg-slate-100" />
                      <div className="h-3 w-10 animate-pulse rounded bg-slate-100" />
                    </div>
                    <div className="flex justify-between">
                      <div className="h-3 w-16 animate-pulse rounded bg-slate-100" />
                      <div className="h-3 w-10 animate-pulse rounded bg-slate-100" />
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                  <div className="flex gap-1.5">
                    {[0, 1, 2, 3].map((i) => (
                      <div key={i} className="h-7 w-16 animate-pulse rounded-lg bg-slate-100" />
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <div className="h-8 w-28 animate-pulse rounded-xl bg-slate-100" />
                    <div className="h-8 w-28 animate-pulse rounded-xl bg-slate-100" />
                    <div className="h-8 w-24 animate-pulse rounded-xl bg-slate-100" />
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {[0, 1, 2, 3].map((i) => (
                    <div
                      key={i}
                      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                    >
                      <div className="flex items-center justify-between">
                        <div className="h-3.5 w-28 animate-pulse rounded bg-slate-200" />
                        <div className="h-4 w-4 animate-pulse rounded bg-slate-100" />
                      </div>
                      <div className="mt-3 h-7 w-32 animate-pulse rounded-md bg-slate-200" />
                      <div className="mt-2 h-3 w-40 animate-pulse rounded bg-slate-100" />
                    </div>
                  ))}
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="mb-4 space-y-1.5">
                    <div className="h-4 w-40 animate-pulse rounded bg-slate-200" />
                    <div className="h-3 w-56 animate-pulse rounded bg-slate-100" />
                  </div>
                  <div className="flex h-52 items-end gap-2 border-b border-slate-200 pb-1 pt-4">
                    {[35, 60, 45, 80, 50, 70, 90, 55, 65, 40, 75, 50].map((h, i) => (
                      <div
                        key={i}
                        style={{ height: `${h}%` }}
                        className="flex-1 animate-pulse rounded-t-md bg-slate-200/80"
                      />
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </main>
      </div>
    );
  }

  if (ipBlocked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-900 p-4">
        <div className="w-full max-w-sm rounded-3xl bg-white p-7 text-center shadow-2xl">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-100 text-rose-700">
            <WifiOff className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-lg font-extrabold text-slate-900">
            Staff Wi-Fi Network Required
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-slate-600">{ipBlocked.message}</p>
          {ipBlocked.clientIp && (
            <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
              Detected IP:{" "}
              <strong className="font-mono text-slate-900">{ipBlocked.clientIp}</strong>
            </div>
          )}
          <p className="mt-3 text-[11px] text-slate-400">
            Connect to the cafe&apos;s staff Wi-Fi and reload, or update{" "}
            <code>ALLOWED_STAFF_IPS</code> in server settings if your router IP changed.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-5 w-full rounded-xl bg-amber-700 py-2.5 text-xs font-extrabold text-white hover:bg-amber-800"
          >
            Retry Connection
          </button>
        </div>
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 p-4">
        <form
          onSubmit={handleLogin}
          className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-7 shadow-xl"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-900 text-white">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-extrabold text-slate-900">Qimatu CMS</h1>
              <p className="text-xs text-slate-500">Admin login for menu, orders & analytics</p>
            </div>
          </div>

          <div className="mt-6 space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Admin Username</label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                autoComplete="username"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Admin Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="current-password"
                placeholder="Enter admin password"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
              />
            </div>
          </div>

          {loginError && (
            <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              {loginError}
            </p>
          )}

          <button
            type="submit"
            disabled={loggingIn}
            className="mt-5 w-full rounded-xl bg-slate-900 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-slate-800 disabled:opacity-50"
          >
            {loggingIn ? "Signing in..." : "Sign In to CMS"}
          </button>

          <div className="mt-4 flex items-center justify-center gap-4 text-xs font-semibold text-slate-500">
            <Link href="/menu" className="hover:text-amber-700">
              Guest Menu
            </Link>
            <span>·</span>
            <Link href="/cashier" className="hover:text-amber-700">
              Cashier Monitor
            </Link>
          </div>
        </form>
      </div>
    );
  }

  return (
    <CmsAuthContext.Provider value={{ user: cmsUser, permissions, canView, canManage }}>
    <div className="min-h-screen bg-slate-100 lg:flex">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="flex items-center gap-2.5 border-b border-slate-100 px-5 py-4">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-700 text-white">
            <Coffee className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-extrabold leading-tight text-slate-900">Qimatu CMS</p>
            <div className="mt-0.5 flex items-center gap-1.5">
              <p className="truncate text-[11px] text-slate-500">
                {cmsUser?.fullName || cmsUser?.username || "admin"}
              </p>
              {cmsUser?.role && (
                <span
                  className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide ${
                    cmsUser.role === "OWNER"
                      ? "bg-amber-100 text-amber-800"
                      : "bg-sky-100 text-sky-800"
                  }`}
                >
                  {cmsUser.role}
                </span>
              )}
            </div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const active = item.exact
              ? pathname === item.href
              : pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${active
                    ? "bg-amber-50 text-amber-900 ring-1 ring-amber-200"
                    : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                  }`}
              >
                <Icon className={`h-4 w-4 ${active ? "text-amber-700" : "text-slate-400"}`} />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="space-y-1.5 border-t border-slate-100 p-3">
          <button
            type="button"
            onClick={() => setEntranceQrOpen(true)}
            className="flex w-full items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900 transition hover:bg-amber-100"
          >
            <QrCode className="h-3.5 w-3.5 text-amber-700" />
            Entrance QR
          </button>
          {/* <Link
            href="/cashier"
            className="flex items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 hover:text-slate-900"
          >
            <span>Cashier Monitor</span>
            <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
          </Link>
          <Link
            href="/menu"
            className="flex items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 hover:text-slate-900"
          >
            <span>Guest Menu</span>
            <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
          </Link> */}
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Topbar */}
      <div className="no-print sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 lg:hidden">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-700 text-white">
            <Coffee className="h-4 w-4" />
          </div>
          <span className="text-sm font-extrabold text-slate-900">Qimatu CMS</span>
        </div>
        <button
          type="button"
          onClick={() => setMobileNavOpen((v) => !v)}
          className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"
          aria-label="Toggle navigation"
        >
          {mobileNavOpen ? <X className="h-4 w-4" /> : <MenuIcon className="h-4 w-4" />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="no-print border-b border-slate-200 bg-white px-4 py-3 lg:hidden">
          <div className="space-y-1">
            {visibleNavItems.map((item) => {
              const Icon = item.icon;
              const active = item.exact
                ? pathname === item.href
                : pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileNavOpen(false)}
                  className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold ${active ? "bg-amber-50 text-amber-900" : "text-slate-600 hover:bg-slate-50"
                    }`}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </Link>
              );
            })}
            <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-2">
              <div className="flex items-center gap-3 text-xs font-semibold text-slate-600">
                <button
                  type="button"
                  onClick={() => {
                    setMobileNavOpen(false);
                    setEntranceQrOpen(true);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-900 hover:bg-amber-100"
                >
                  <QrCode className="h-3.5 w-3.5 text-amber-700" />
                  Entrance QR
                </button>
                <Link href="/cashier" onClick={() => setMobileNavOpen(false)}>
                  Cashier
                </Link>
                <Link href="/menu" onClick={() => setMobileNavOpen(false)}>
                  Menu
                </Link>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">
        <div className="mx-auto max-w-6xl">
          {hasPageAccess ? (
            children
          ) : (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-8 text-center">
              <Lock className="mx-auto h-8 w-8 text-amber-700" />
              <h1 className="mt-3 text-lg font-extrabold text-slate-900">Access Restricted</h1>
              <p className="mt-1 text-sm text-slate-600">
                Your role (<strong>{cmsUser?.role}</strong>) does not have permission to view this page.
              </p>
              {visibleNavItems[0] && (
                <Link
                  href={visibleNavItems[0].href}
                  className="mt-4 inline-flex items-center rounded-xl bg-amber-700 px-4 py-2 text-xs font-bold text-white hover:bg-amber-800"
                >
                  Go to {visibleNavItems[0].label}
                </Link>
              )}
            </div>
          )}
        </div>
      </main>
      {/* Entrance QR Poster Modal */}
      {entranceQrOpen && <EntranceQrModal onClose={() => setEntranceQrOpen(false)} />}
    </div>
    </CmsAuthContext.Provider>
  );
}
