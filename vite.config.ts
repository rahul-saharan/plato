import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "path";
import { viteStaticCopy } from "vite-plugin-static-copy";

export default defineConfig({
    plugins: [
        react(),
        viteStaticCopy({
            targets: [
                { src: "apps/extension/manifest.json",       dest: "." },
                { src: "apps/extension/ui/styles/theme.css", dest: "assets" },
                { src: "apps/extension/icons/*",             dest: "apps/extension/icons" },
            ],
        }),
    ],

    resolve: {
        alias: { "@": resolve(__dirname, "apps/extension") },
    },

    build: {
        outDir:     "dist",
        emptyOutDir: true,
        rollupOptions: {
            input: {
                popup:      resolve(__dirname, "apps/extension/index.html"),
                tab:        resolve(__dirname, "apps/extension/tab.html"),
                background: resolve(__dirname, "apps/extension/background/index.ts"),
                inpage:     resolve(__dirname, "apps/extension/content/inpage.ts"),
                bridge:     resolve(__dirname, "apps/extension/content/bridge.ts"),
            },
            output: {
                entryFileNames: "assets/[name].js",
                chunkFileNames: "assets/[name].js",
                assetFileNames: "assets/[name][extname]",
            },
        },
    },
});
