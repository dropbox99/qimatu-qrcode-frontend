import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Qimatu Coffee & Eatery — QR Menu & Cashier POS",
  description: "Scan entrance QR to order, generate Order QR for cashier checkout and kitchen note.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
