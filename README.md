# Qimatu QR-Code Frontend

Next.js 15 + React 19 + Tailwind CSS frontend for Qimatu's Entrance-QR → Guest Order QR → Hardware Scanner Cashier POS → Dual Print Output (Customer Bill + Kitchen Prep Note).

## Pages
- `/menu` (`/` redirects here): Guest menu with Dine-In / Take-Away selector, modifiers, cart, and Order QR Ticket generation.
- `/cashier`: Single-cashier POS monitor with always-ready hardware QR scanner listener, read-only order review, Cash & Midtrans QRIS checkout, Dual Output Print Modal (Customer Bill + Kitchen Prep Note), Today's Paid Orders reprint list, and Entrance QR Poster generator.

## Quick Start (Local)

```bash
npm install
cp .env.example .env.local
npm run dev
```

## Deploy to Vercel

1. Import `qimatu-qrcode-frontend` in Vercel.
2. Set environment variable:
   - `BACKEND_URL` = your Railway backend URL (e.g., `https://qimatu-qrcode-backend.up.railway.app`)
3. Deploy — `/api/*` requests are automatically proxied via `next.config.ts` rewrites so cashier session cookies work seamlessly.
# qimatu-qrcode-frontend
