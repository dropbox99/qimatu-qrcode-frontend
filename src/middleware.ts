import { NextResponse, type NextRequest } from "next/server";

/**
 * Forward the real visitor IP detected at Vercel's edge to the Railway backend
 * so Railway's reverse proxy doesn't mask it with Vercel's proxy IP.
 */
export function middleware(request: NextRequest) {
  const headers = new Headers(request.headers);
  const realIp =
    request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip")?.trim() ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "";

  if (realIp) {
    headers.set("x-qimatu-client-ip", realIp);
  }

  return NextResponse.next({
    request: { headers },
  });
}

export const config = {
  matcher: ["/api/:path*"],
};
