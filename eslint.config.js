import eslint from "@eslint/js";
import stylistic from "@stylistic/eslint-plugin";
import globals from "globals";
import tseslint from "typescript-eslint";

const lintTargets = ["**/*.{js,ts}"];

export default tseslint.config(
    {
        ignores: ["**/node_modules/**", "**/vendor/**", "public/build/**"],
    },
    eslint.configs.recommended,
    ...tseslint.configs.recommended,
    {
        files: ["resources/js/**/*.js"],
        languageOptions: {
            globals: globals.browser,
        },
    },
    {
        files: [
            "tests/**/*.{js,ts}",
            "playwright.config.ts",
            "vite.config.js",
            "eslint.config.js",
        ],
        languageOptions: {
            globals: globals.node,
        },
    },
    {
        files: ["public/sw.js"],
        languageOptions: {
            globals: globals.serviceworker,
        },
    },
    {
        files: lintTargets,
        plugins: {
            "@stylistic": stylistic,
        },
        rules: {
            "@stylistic/comma-dangle": ["error", "always-multiline"],
            "@stylistic/indent": ["error", 4, { SwitchCase: 1 }],
            "@stylistic/quotes": ["error", "double", { avoidEscape: true }],
            "@stylistic/semi": ["error", "always"],
        },
    },
);
