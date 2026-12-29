import type { ReactNode } from "react";

/**
 * Joins stock labels' scalar React children, retaining their exact sequence.
 * React ignores booleans and nullish children. Rich content requires its own
 * measured styled-run contract and fails explicitly instead of losing style.
 */
export function getScalarTextFromChildren(children: ReactNode): string {
  if (
    typeof children === "string" ||
    typeof children === "number" ||
    typeof children === "bigint"
  ) {
    return String(children);
  }
  if (children == null || typeof children === "boolean") {
    return "";
  }
  if (Array.isArray(children)) {
    return children.map(getScalarTextFromChildren).join("");
  }
  throw new Error(
    "Generic stock Text requires scalar children. Rich children need explicit measured styling.",
  );
}
