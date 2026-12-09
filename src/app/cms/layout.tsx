import type { Metadata } from "next";
import CmsShell from "@/components/cms/CmsShell";

export const metadata: Metadata = {
  title: "Qimatu CMS · Admin Dashboard",
  description: "Manage cafe settings, menus, modifiers, order history, and sales analytics",
};

export default function CmsLayout({ children }: { children: React.ReactNode }) {
  return <CmsShell>{children}</CmsShell>;
}
