import { join } from "node:path";

const config = {
  plugins: {
    "@tailwindcss/postcss": {},
    // After Tailwind: it reads the stylesheet Tailwind wrote. Turbopack resolves a
    // plugin from inside `.next`, so a file of our own is named by its full path.
    [join(process.cwd(), "scripts", "postcss-legacy-alpha.cjs")]: {},
  },
};

export default config;
