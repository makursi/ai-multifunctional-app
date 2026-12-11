/**
 * The class-merge helper, at the alias `components.json` gives the generator: the registry
 * writes `@/lib/utils` in a Primitive, so this re-exports the `cn` package rather than
 * reimplementing it.
 */
export { cn } from "cn";
