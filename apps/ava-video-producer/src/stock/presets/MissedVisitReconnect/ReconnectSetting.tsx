import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ReconnectPlaceLabels } from "./ReconnectPlaceLabels";
import type { Input } from "./MissedVisitReconnect.schema";
import type { ReactNode } from "react";

type Props = { input: Input };
/**
 * Homes, booking calendar and clinic doorway keep distinct physical regions.
 */
export function ReconnectSetting({ input }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <g>
      <ReconnectPlaceLabels input={input} />
      <g data-clinic-door="760">
        <SketchedShape
          shape={{
            kind: "path",
            d: "M760 130 V450 H925 V130 Z M760 130 L925 105 V450",
          }}
          profile={tokens.sketch.shape}
          fill={tokens.color.surface}
          stroke={tokens.color.line}
        />
      </g>
      <SketchedShape
        shape={{
          kind: "path",
          d: "M500 130 H700 V450 H500 Z M500 155 H700 M530 120 V143 M670 120 V143",
        }}
        profile={tokens.sketch.shape}
        fill="none"
        stroke={tokens.color.line}
      />
    </g>
  );
}
