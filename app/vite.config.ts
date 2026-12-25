import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const dir = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  base: "./", // the packaged window loads from file://
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": dir("./src"), "@shared": dir("./shared") } },
  server: { port: 17391, strictPort: true },
});
