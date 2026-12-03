import GuestMenuClient from "@/components/menu/GuestMenuClient";
import type { MenuCatalog } from "@/model/types";

export const dynamic = "force-dynamic";

async function loadMenuCatalog(): Promise<MenuCatalog | null> {
  const backendUrl = (process.env.BACKEND_URL || "http://localhost:4000").replace(/\/+$/, "");
  try {
    const res = await fetch(`${backendUrl}/api/menu`, { cache: "no-store" });
    if (!res.ok) return null;
    return (await res.json()) as MenuCatalog;
  } catch {
    return null;
  }
}

export default async function MenuPage() {
  const catalog = await loadMenuCatalog();

  if (!catalog) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
          <h1 className="text-lg font-bold text-slate-900">Unable to load menu</h1>
          <p className="mt-2 text-sm text-slate-500">
            Could not connect to the Qimatu backend server. Please verify that{" "}
            <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">BACKEND_URL</code> is
            running and refresh the page.
          </p>
        </div>
      </div>
    );
  }

  return <GuestMenuClient catalog={catalog} />;
}
