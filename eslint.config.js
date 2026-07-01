import tseslint from "typescript-eslint";
import security from "eslint-plugin-security";

export default tseslint.config(
    {
        ignores: ["dist/**", "node_modules/**", "*.config.js", "*.config.ts"],
    },
    {
        files: ["apps/**/*.{ts,tsx}"],
        languageOptions: {
            parser: tseslint.parser,
            parserOptions: { sourceType: "module", ecmaFeatures: { jsx: true } },
        },
        plugins: { security },
        rules: {
            ...security.configs.recommended.rules,
            "security/detect-object-injection": "off",
            "no-eval": "error",
            "no-implied-eval": "error",
            "no-new-func": "error",
        },
    },
);
