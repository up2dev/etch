import { defineConfig } from "vite"
import vue from "@vitejs/plugin-vue"

// Publiée sur GitHub Pages, sous /etch/
export default defineConfig({
  root: import.meta.dirname,
  base: "./",
  plugins: [vue()],
  build: { outDir: "dist", emptyOutDir: true, chunkSizeWarningLimit: 1000 },
})
