import path from "path";

import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// In Docker the frontend container reaches the backend by service name, so the
// proxy target is configurable; locally it defaults to localhost:8000.
const proxyTarget = process.env.VITE_PROXY_TARGET ?? "http://localhost:8000";
const wsTarget = proxyTarget.replace(/^http/, "ws");

const proxy = {
  "/api": {
    target: proxyTarget,
    changeOrigin: true,
  },
  "/ws": {
    target: wsTarget,
    ws: true,
    changeOrigin: true,
  },
};

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  server: {
    host: "0.0.0.0",
    port: 5173,
    proxy,
  },
  preview: {
    host: "0.0.0.0",
    port: 5173,
    proxy,
  },
});
