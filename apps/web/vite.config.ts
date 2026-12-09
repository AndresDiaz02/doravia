import{stagingBuildPolicy}from"../../scripts/staging/build-policy.mjs";
import{fileURLToPath}from"node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({mode})=>{stagingBuildPolicy(mode,process.env,fileURLToPath(new URL("../../",import.meta.url)));return {
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          "vendor-react": ["react", "react-dom", "react-router-dom"],
          "vendor-icons": ["lucide-react"],
        },
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      "/api": "http://localhost:3001",
    },
  },
};});
