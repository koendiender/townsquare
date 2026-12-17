const js = require("@eslint/js");
const globals = require("globals");
const pluginVue = require("eslint-plugin-vue");
const prettierRecommended = require("@vue/eslint-config-prettier");

const isProduction = process.env.NODE_ENV === "production";

module.exports = [
  {
    ignores: ["dist/**", "node_modules/**"]
  },
  js.configs.recommended,
  ...pluginVue.configs["flat/essential"],
  prettierRecommended,
  {
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "module",
      globals: {
        ...globals.browser,
        ...globals.node
      }
    },
    rules: {
      "no-console": isProduction ? "warn" : "off",
      "no-debugger": isProduction ? "warn" : "off",
      "vue/multi-word-component-names": "off",
      "vue/no-reserved-component-names": "off"
    }
  }
];
