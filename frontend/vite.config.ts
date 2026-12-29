import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // Another port would not be the one the AppHost and the docs point to.
    strictPort: true,
    proxy: {
      // The API serves HTTPS with the development certificate, which Node does not trust.
      "/api": { target: "https://localhost:7243", secure: false },
    },
  },
  test: {
    environment: "jsdom",
    // Testing Library only unmounts the screen after each test when `afterEach` is global.
    globals: true,
    setupFiles: "./src/testing/setup.ts",
    unstubGlobals: true,
  },
});
