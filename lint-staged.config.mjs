/**
 * Pre-commit: fast, non-type-aware lint and format on staged files only
 * (`AGENTS.md`).
 */
export default {
  "*.{js,jsx,ts,tsx,mjs,cjs,mts,cts}": ["oxlint --fix", "oxfmt --no-error-on-unmatched-pattern"],
  "*.{json,jsonc,css,md,mdx,yml,yaml,toml,html}": ["oxfmt --no-error-on-unmatched-pattern"],
};
