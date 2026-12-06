import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.js"],
    // Read by authMiddleware / user routes at require-time
    env: { JWT_SECRET: "test-secret" },
    restoreMocks: true,
  },
});
