// eslint.config.js without the type-aware rules: 8-10 s for one file instead of 13-39 s.
// Used after every edit; the end-of-turn hook, pre-commit and CI run the full config.
import tseslint from "typescript-eslint";
import base from "../../eslint.config.js";

export default [
  ...base,
  {
    ...tseslint.configs.disableTypeChecked,
    languageOptions: { parserOptions: { projectService: false, project: null, program: null } },
  },
];
