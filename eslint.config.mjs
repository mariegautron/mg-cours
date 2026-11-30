import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import jsxA11y from "eslint-plugin-jsx-a11y";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Accessibilité : règles recommandées, en avertissement le temps de tout corriger. Le module est
  // déjà déclaré par la config Next ; on n'ajoute que les règles.
  {
    files: ["src/**/*.tsx"],
    rules: {
      ...Object.fromEntries(
        Object.entries(jsxA11y.flatConfigs.recommended.rules).map(([rule, setting]) => {
          const [level, ...options] = Array.isArray(setting) ? setting : [setting];
          return [rule, [level === "off" || level === 0 ? "off" : "warn", ...options]];
        }),
      ),
      // Nos libellés de cases contiennent le texte deux ou trois niveaux plus bas.
      "jsx-a11y/label-has-associated-control": ["warn", { assert: "either", depth: 5 }],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "**/.next/**",
    ".claude/**",
    ".vercel/**",
    ".next-*/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
