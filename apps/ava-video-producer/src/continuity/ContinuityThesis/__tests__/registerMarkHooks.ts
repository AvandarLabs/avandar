import { register } from "node:module";

/**
 * A hand-drawn mark that writes the settings it was given into the markup, so
 * a test can work out the line it paints. The shared hooks keep only the
 * mark's color and stroke width.
 */
const MARK_STUB = `
import React from ${JSON.stringify(import.meta.resolve("react"))};
export * from ${JSON.stringify(import.meta.resolve("@remotion/rough-notation"))};
export const Underline = ({ children, ...settings }) =>
  React.createElement(
    React.Fragment,
    null,
    React.createElement("svg", { "data-mark": JSON.stringify(settings) }),
    children,
  );
`;
const HOOKS = `
const STUB_URL = ${JSON.stringify(
  `data:text/javascript,${encodeURIComponent(MARK_STUB)}`,
)};
export async function resolve(specifier, context, nextResolve) {
  const parent = context.parentURL ?? "";
  return specifier === "@remotion/rough-notation" &&
    !parent.includes("/node_modules/")
    ? { url: STUB_URL, shortCircuit: true }
    : nextResolve(specifier, context);
}`;
/**
 * Registers the hook. Import this module right after
 * `registerRemotionTestHooks` and before any composition, because the hook
 * registered last answers first.
 */
register(`data:text/javascript,${encodeURIComponent(HOOKS)}`);
