import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier/flat";
import { defineConfig, globalIgnores } from "eslint/config";

export default defineConfig([
  ...nextVitals,
  ...nextTypescript,
  prettier,
  {
    // Money is whole paise. These turn it into decimal numbers or round it silently.
    files: ["src/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-globals": [
        "error",
        { name: "parseFloat", message: "Use parseRupees from src/domain/money.ts." },
      ],
      "no-restricted-properties": [
        "error",
        { object: "Number", property: "parseFloat", message: "Use parseRupees instead." },
        { property: "toFixed", message: "Use formatPaise from src/domain/money.ts." },
      ],
    },
  },
  {
    // Domain code is plain values in, plain values out. It may import only its own files.
    files: ["src/domain/**/*.ts"],
    ignores: ["src/domain/**/*.test.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: [{ regex: "^(?!\\./)", message: "Domain code must not have dependencies." }] },
      ],
    },
  },
  {
    // fast-check 5 reports failures through a promise. Without await, a failing test passes.
    files: ["src/**/*.test.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "ExpressionStatement > CallExpression[callee.object.name='fc'][callee.property.name='assert']",
          message: "Write `await fc.assert(...)`, or a failing property will go unnoticed.",
        },
      ],
    },
  },
  globalIgnores([".next/**", "out/**", "build/**", "drizzle/**", "next-env.d.ts"]),
]);
