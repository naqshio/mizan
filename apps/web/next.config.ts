import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  transpilePackages: ["@mizan/shared"],
  // Lint runs as its own CI step (`pnpm lint`); avoid running it twice during build.
  eslint: { ignoreDuringBuilds: true },
  // nodemailer uses Node built-ins (net, tls); load it at runtime instead of bundling it.
  serverExternalPackages: ["nodemailer"],
  experimental: {
    // Client router cache: visited and prefetched pages render instantly from memory, then
    // lib/console-cache.tsx revalidates them in the background (stale-while-revalidate).
    staleTimes: { dynamic: 120, static: 300 },
  },
  async headers() {
    // CSP is set per request in middleware (it needs a nonce); these apply to every response.
    const security = [
      { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
      { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
    ];
    return [
      { source: "/:path*", headers: security },
      // Pages may not be framed; the public API and widget are meant to be used cross-origin.
      { source: "/((?!api/|widget\\.js).*)", headers: [{ key: "X-Frame-Options", value: "DENY" }] },
    ];
  },
};

export default nextConfig;
