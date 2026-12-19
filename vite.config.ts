import { defineConfig } from "vite";

// Keep session cookies on the same browser origin in local development.
const target = "http://127.0.0.1:8000";
const proxy = {
  "/api/": { target, changeOrigin: true },
  "/sanctum/": { target, changeOrigin: true },
};
export default defineConfig({
  server: { host: "localhost", port: 5174, strictPort: true, proxy },
  preview: { host: "localhost", proxy },
});
