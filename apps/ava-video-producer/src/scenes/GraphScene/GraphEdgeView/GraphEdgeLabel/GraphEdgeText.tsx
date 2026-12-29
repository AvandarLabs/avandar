import { TextLayout } from "../../../layout/TextLayout";
import { StageTheme } from "../../../StageTheme/StageTheme";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type { ReactNode } from "react";

type Props = {
  label: string | undefined;
  run: ReturnType<typeof TextLayout.measureTextRun>;
  role: Readonly<ResolvedTypeStyle>;
  fontSizePx: number;
  fontSizeToken: string;
  color: string;
  /** Whether the letters stand as far apart as the role says. */
  isSpaced: boolean;
};

/** Renders cap-centered curated text or classic-central SVG text on an edge. */
export function GraphEdgeText({
  label,
  run,
  role,
  fontSizePx,
  fontSizeToken,
  color,
  isSpaced,
}: Readonly<Props>): ReactNode {
  if (!run) {
    return (
      <text
        fill={color}
        fontSize={fontSizeToken}
        textAnchor="middle"
        dominantBaseline="central"
        style={
          isSpaced && role.letterSpacing
            ? { letterSpacing: `${role.letterSpacing}em` }
            : undefined
        }
      >
        {label}
      </text>
    );
  }
  return (
    <text
      y={TextLayout.getBaselineOffset(run)}
      fill={color}
      fontSize={fontSizePx}
      textAnchor="middle"
      style={StageTheme.getStageTextStyle({
        role,
        fields: isSpaced
          ? ["fontFamily", "fontWeight", "letterSpacing"]
          : ["fontFamily", "fontWeight"],
        sizePx: fontSizePx,
      })}
    >
      {label}
    </text>
  );
}
