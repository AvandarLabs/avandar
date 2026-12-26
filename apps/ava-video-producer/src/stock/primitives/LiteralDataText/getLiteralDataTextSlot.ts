import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";

/**
 * Declares exact data with actual authored geometry for pure stock preflight.
 * Producers own their available rectangle. Classic raw literal painting had
 * no fit gate. Generic checks the complete marker and underline paint bounds.
 */
export function getLiteralDataTextSlot({
  theme,
  ...slot
}: Readonly<{
  theme: ResolvedVideoTheme;
}> &
  Omit<
    SingleLineTextSlot,
    | "role"
    | "fontSize"
    | "policy"
    | "displayPolicy"
    | "tokenPath"
    | "classicValidation"
  >): SingleLineTextSlot {
  const role = theme.semantic.text.graphic.data;
  return {
    ...slot,
    role,
    fontSize: role.fontSize,
    policy: "single-line",
    displayPolicy: "literal-data",
    tokenPath: "text.graphic.data",
    classicValidation: { policy: "unbounded" },
  };
}
