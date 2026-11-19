import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypes from "eslint-config-next/typescript";
export default defineConfig([
  ...nextVitals,
  ...nextTypes,
  globalIgnores([
    ".next/**",
    ".agents/**",
    "src/types/api.generated.d.ts",
    "next-env.d.ts",
  ]),
]);
