import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  transpilePackages: ["@mizan/shared"],
  // Lint runs as its own CI step (`pnpm lint`); avoid running it twice during build.
  eslint: { ignoreDuringBuilds: true },
};

export default nextConfig;
