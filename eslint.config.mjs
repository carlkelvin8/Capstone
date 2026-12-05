import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const eslintRequire = createRequire(require.resolve("eslint"));
const { FlatCompat } = eslintRequire("@eslint/eslintrc");
const compat = new FlatCompat({
  baseDirectory: fileURLToPath(new URL(".", import.meta.url)),
});

export default [
  { ignores: [".next/**", ".next-dev/**", "next-env.d.ts"] },
  ...compat.config(require("./.eslintrc.json")),
];
