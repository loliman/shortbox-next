import nextCoreWebVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";
import boundaries from "eslint-plugin-boundaries";

const eslintConfig = [
  ...nextCoreWebVitals,
  ...nextTypescript,
  {
    ignores: [
      ".next/**",
      "dist/**",
      "coverage/**",
      "node_modules/**",
      "next-env.d.ts",
      "scratch/**",
    ],
  },
  {
    plugins: { boundaries },
    settings: {
      "import/resolver": {
        typescript: {
          alwaysTryTypes: true,
          project: "./tsconfig.json",
        },
      },
      "boundaries/elements": [
        { type: "components", pattern: "src/app/**", partialMatch: false },
        { type: "app", pattern: "app/**", partialMatch: false },
        { type: "components", pattern: "src/components/**" },
        { type: "worker", pattern: "src/worker/**" },
        { type: "services", pattern: "src/services/**" },
        { type: "lib", pattern: "src/lib/**" },
        { type: "util", pattern: "src/util/**" },
        { type: "types", pattern: "src/types/**" }
      ]
    }
  },
  {
    rules: {
      "boundaries/dependencies": [2, {
        default: "allow",
        policies: [
          {
            from: { element: { type: "app" } },
            disallow: { to: { element: { type: ["worker"] } } },
          },
          {
            from: { element: { type: "components" } },
            disallow: { to: { element: { type: ["app", "worker"] } } },
          },
          {
            from: { element: { type: "worker" } },
            disallow: { to: { element: { type: ["app", "components"] } } },
          },
          {
            from: { element: { type: "services" } },
            disallow: { to: { element: { type: ["app", "components", "worker"] } } },
          },
          {
            from: { element: { type: "lib" } },
            disallow: { to: { element: { type: ["app", "components", "services", "worker"] } } },
          },
          {
            from: { element: { type: "util" } },
            disallow: { to: { element: { type: ["app", "components", "services", "lib", "worker"] } } },
          },
          {
            from: { element: { type: "types" } },
            disallow: { to: { element: { type: ["app", "components", "services", "lib", "util", "worker"] } } },
          },
        ]
      }]
    }
  },
  {
    files: [
      "app/**/*.ts",
      "app/**/*.tsx",
      "src/components/**/*.ts",
      "src/components/**/*.tsx",
      "src/services/**/*.ts",
      "src/services/**/*.tsx",
      "src/util/**/*.ts",
      "src/util/**/*.tsx",
      "src/worker/**/*.ts",
      "src/types/**/*.ts",
    ],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "@prisma/client",
              message: "Prisma access is restricted to src/lib/ (see AGENTS.md).",
            },
          ],
          patterns: [
            {
              group: ["@/src/lib/prisma/client", "*/lib/prisma/client", "./lib/prisma/client"],
              message: "Direct Prisma client access is restricted to src/lib/ (see AGENTS.md).",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["**/*.test.ts", "**/*.test.tsx"],
    rules: {
      "@typescript-eslint/no-explicit-any": "off",
      "@typescript-eslint/no-unused-vars": "off",
      "react-hooks/globals": "off",
    },
  },
];

export default eslintConfig;
