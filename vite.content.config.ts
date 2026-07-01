import { defineConfig } from "vite";
import { resolve } from "path";

// Separate build for content scripts — outputs a self-contained IIFE with
// webextension-polyfill bundled inline so no `import` statement appears in the
// final file. Classic content scripts cannot use ES module imports.
export default defineConfig({
    build: {
        outDir:      "dist",
        emptyOutDir: false,
        lib: {
            entry:   resolve(__dirname, "apps/extension/content/bridge.ts"),
            name:    "__PlatoBridge",
            formats: ["iife"],
            fileName: () => "assets/bridge.js",
        },
        minify: true,
    },
});
