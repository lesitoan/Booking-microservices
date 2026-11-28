import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import { NextResponse, type NextRequest } from "next/server";

export function proxy(request: NextRequest) {
  const headers = new Headers(request.headers);
  for (const name of [
    "x-booking-client-ip",
    "x-booking-client-time",
    "x-booking-client-proto",
    "x-booking-client-signature",
  ]) {
    headers.delete(name);
  }
  const secret = process.env.WEB_IP_FORWARDING_SECRET;
  if (secret && secret.length < 32) {
    return NextResponse.json(
      { error: { code: "PROXY_CONFIGURATION_ERROR" } },
      { status: 503 },
    );
  }
  if (process.env.VERCEL === "1" && !secret) {
    return NextResponse.json(
      { error: { code: "PROXY_CONFIGURATION_ERROR" } },
      { status: 503 },
    );
  }
  if (secret) {
    // Vercel overwrites this header at ingress. Local development uses loopback.
    const ip =
      process.env.VERCEL === "1"
        ? (request.headers.get("x-forwarded-for")?.trim() ?? "")
        : "127.0.0.1";
    if (!isIP(ip) || ip.includes("%")) {
      return NextResponse.json(
        { error: { code: "INVALID_CLIENT_IP" } },
        { status: 400 },
      );
    }
    const timestamp = String(Date.now());
    const protocol = request.nextUrl.protocol === "https:" ? "https" : "http";
    const path = request.nextUrl.pathname + request.nextUrl.search;
    const payload = ["v1", ip, timestamp, request.method, path, protocol].join(
      "\n",
    );
    headers.set("x-booking-client-ip", ip);
    headers.set("x-booking-client-time", timestamp);
    headers.set("x-booking-client-proto", protocol);
    headers.set(
      "x-booking-client-signature",
      createHmac("sha256", secret).update(payload).digest("hex"),
    );
  }
  return NextResponse.next({ request: { headers } });
}

export const config = { matcher: "/api/v1/:path*" };
