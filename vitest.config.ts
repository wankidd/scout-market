import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  test: {
    include: ["packages/*/src/**/*.test.ts", "scripts/**/*.test.ts"],
    environment: "node",
  },
  resolve: {
    alias: {
      "@scout/shared": path.resolve(__dirname, "packages/shared/src/index.ts"),
      "@scout/data": path.resolve(__dirname, "packages/data/src/index.ts"),
      "@scout/agents": path.resolve(__dirname, "packages/agents/src/index.ts"),
      "@scout/chain": path.resolve(__dirname, "packages/chain/src/index.ts"),
    },
  },
});
