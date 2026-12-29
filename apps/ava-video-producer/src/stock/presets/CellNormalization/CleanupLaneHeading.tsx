import { FitText } from "../../primitives/FitText/FitText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  text: string;
  labelRole: "original" | "result" | "change";
  placement: "primary" | "retained" | "edit";
  x: number;
  y: number;
  opacity?: number;
  color?: string;
  /** A smaller sublabel inside a row, rather than a lane heading. */
  isSublabel?: boolean;
  fit?: TextFitHint;
};

function _getLaneFit({
  fit,
  labelRole,
  placement,
  hasRoughBox,
}: Readonly<
  Pick<Props, "fit" | "labelRole" | "placement"> & { hasRoughBox: boolean }
>): TextFitHint {
  return fit
    ? {
        ...fit,
        unsupportedGeometry: hasRoughBox
          ? "rough-box"
          : fit.unsupportedGeometry,
      }
    : {
        slotId:
          placement === "primary"
            ? `headings.primary.${labelRole}`
            : "headings.comparison",
        fieldPath: ["columnLabels", labelRole],
      };
}

/** A supplied label stays attached to the value lane it actually describes. */
export function CleanupLaneHeading({
  text,
  labelRole,
  placement,
  x,
  y,
  opacity = 1,
  color,
  isSublabel = false,
  fit,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <g
      data-cleanup-label={labelRole}
      data-label-placement={placement}
      opacity={opacity}
    >
      <FitText
        text={text}
        fit={_getLaneFit({
          fit,
          labelRole,
          placement,
          hasRoughBox: Boolean(tokens.sketch.box.roughness),
        })}
        x={x}
        y={y}
        width={352}
        fontSize={isSublabel ? 12 : 14}
        maxLines={1}
        breakLongWords
        normalizeWhitespace
        color={color ?? tokens.color.textMuted}
      />
    </g>
  );
}
