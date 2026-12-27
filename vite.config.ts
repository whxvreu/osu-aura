import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ command }) => ({
  plugins: [react()],
  resolve: {
    // In production builds swap the browser-preview fixtures for a tiny stub;
    // dev (`vite`) keeps the real mock for the browser preview.
    alias:
      command === "build"
        ? [
            {
              find: /^\.\/mock$/,
              replacement: fileURLToPath(new URL("./src/mock.prod.ts", import.meta.url)),
            },
          ]
        : [],
  },
  clearScreen: false,
  server: {
    host: "127.0.0.1",
    port: 1420,
    strictPort: true,
    watch: {
      ignored: ["**/src-tauri/**"],
    },
  },
  build: {
    target: "es2022",
    outDir: "dist",
  },
}));
