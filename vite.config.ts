import { cloudflare } from "@cloudflare/vite-plugin";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [
    cloudflare({ viteEnvironment: { name: "ssr" } }),
    // Server functions are HTTP endpoints. Under /app they sit behind Cloudflare Access.
    tanstackStart({ serverFns: { base: "/app/_fn" } }),
    react(),
  ],
});
