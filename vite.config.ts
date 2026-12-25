import { defineConfig } from "vite-plus";

export default defineConfig({
  base: "/buff-card-analyzer/",
  fmt: {
    semi: true,
    singleQuote: false,
    printWidth: 80,
    sortPackageJson: false,
  },
  lint: {
    plugins: ["oxc"],
    categories: {
      correctness: "error",
    },
    rules: {
      "no-unused-vars": "error",
    },
    options: {
      typeAware: true,
      typeCheck: true,
    },
  },
  test: {
    environment: "happy-dom",
    include: ["src/tests/**/*.test.ts"],
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
  },
});
