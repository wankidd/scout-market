import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@scout/shared", "@scout/data", "@scout/chain"],
  reactStrictMode: true,
};

export default nextConfig;
