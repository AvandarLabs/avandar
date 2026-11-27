import { getTextStyleFromTypeStyle } from "../../textMetrics/theme/getTextStyleFromTypeStyle/getTextStyleFromTypeStyle";
import type { TextStyle } from "../../textMetrics/textMetrics.types";
import type { ResolvedTypeStyle } from "../../videoTheme/videoTheme.types";

type GenericStageStyleOptions = {
  role: Readonly<ResolvedTypeStyle> | undefined;
  sizePx: number;
  defaultLineHeight: number;
  fixedTrackingPx?: number;
};

/** Converts a stage role to a curated `TextStyle`, or undefined for Classic. */
export function getGenericStageStyleFromRole({
  role,
  sizePx,
  defaultLineHeight,
  fixedTrackingPx,
}: Readonly<GenericStageStyleOptions>): TextStyle | undefined {
  if (!role) {
    return undefined;
  }
  const resolved = getTextStyleFromTypeStyle({
    role,
    sizePx,
    defaultLineHeight,
  });
  if (!resolved.ok) {
    const issue = resolved.issues[0];
    throw new Error(
      `Unsupported stage text style (${issue?.reason ?? "invalid-input"}: ${issue?.fontId ?? role.fontId})`,
    );
  }
  if (resolved.value.profile === "classic") {
    return undefined;
  }
  return fixedTrackingPx === undefined
    ? resolved.value
    : { ...resolved.value, tracking: fixedTrackingPx };
}
