import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SCHEME_CARDS } from "../classBreakPlaces.constants";
import { ClassLegend } from "./ClassLegend";
import type { Input } from "../ChoroplethClassBreaks.schema";
import type { ClassBreak } from "../useClassBreak";
import type { ReactNode } from "react";

type Props = { input: Input; accent: string; classBreak: ClassBreak };

const { top, pitch, height, markLeft, markWidth } = SCHEME_CARDS;

/** Both schemes, and a mark that goes over from one to the other. */
export function ClassLegends({
  input,
  accent,
  classBreak: { currentScheme, progress },
}: Readonly<Props>): ReactNode {
  const { highlight } = GraphicThemeHooks.useGraphicTokens().color;
  return (
    <>
      {([0, 1] as const).map((index) => {
        return (
          <ClassLegend
            key={index}
            {...{ input, index, accent }}
            isCurrent={index === currentScheme}
          />
        );
      })}
      <rect
        data-scheme-mark="true"
        data-current-scheme={currentScheme}
        x={markLeft}
        y={top + progress * pitch}
        width={markWidth}
        height={height}
        rx={markWidth / 2}
        fill={highlight}
      />
    </>
  );
}
