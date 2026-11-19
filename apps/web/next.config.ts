import type { NextConfig } from "next";
const gateway = process.env.API_GATEWAY_URL || "http://127.0.0.1:18080";
const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  async rewrites() {
    return [
      { source: "/api/v1/:path*", destination: gateway + "/api/v1/:path*" },
    ];
  },
};
export default nextConfig;
