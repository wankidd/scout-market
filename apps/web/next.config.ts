import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@scout/shared", "@scout/data", "@scout/chain", "@scout/agents"],
  reactStrictMode: true,
  // Workspace TS sources use NodeNext `.js` import specifiers; map them for webpack.
  webpack: (config) => {
    config.resolve.extensionAlias = {
      ".js": [".ts", ".tsx", ".js"],
      ".mjs": [".mts", ".mjs"],
    };
    return config;
  },
};

export default nextConfig;
