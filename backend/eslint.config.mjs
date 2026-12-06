import js from "@eslint/js";
import globals from "globals";
import { defineConfig } from "eslint/config";

export default defineConfig([
  {
    files: ["**/*.js"],
    plugins: { js },
    extends: ["js/recommended"],
    languageOptions: { sourceType: "commonjs", globals: globals.node },
  },
  {
    // tests are ES modules (Vitest), the rest of the backend is CommonJS
    files: ["tests/**/*.js"],
    languageOptions: { sourceType: "module", globals: globals.node },
  },
  { ignores: ["node_modules/"] },
]);
