import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    target: "es2023",
    cssCodeSplit: true,
    sourcemap: false,
    assetsInlineLimit: 4096,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: "react-vendor",
              test: /node_modules\/(react|react-dom|scheduler)\//,
            },
            {
              name: "router-vendor",
              test: /node_modules\/react-router|react-router-dom\//,
            },
            {
              name: "charts-vendor",
              test: /node_modules\/recharts|d3-|victory-vendor\//,
            },
            {
              name: "icons-vendor",
              test: /node_modules\/lucide-react\//,
            },
          ],
        },
      },
    },
  },
});
