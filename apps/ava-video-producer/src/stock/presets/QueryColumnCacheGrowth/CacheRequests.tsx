import { MeasuredSvgText } from "../../graphics-common/MeasuredSvgText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CacheRequestCards } from "./CacheRequestCards";
import { CacheRequestRoutes } from "./CacheRequestRoutes/CacheRequestRoutes";
import { MissingCacheColumns } from "./MissingCacheColumns";
import type { getCacheSceneFromFrame } from "./getCacheSceneFromFrame";
import type { Input } from "./QueryColumnCacheGrowth.schema";
import type { ReactNode } from "react";

const SET_NOTATIONS = ["R₁ ⊆ C", "R₂ ∖ C", "C ∪ R₂"] as const;

type Props = {
  input: Input;
  scene: ReturnType<typeof getCacheSceneFromFrame>;
  frame: number;
  accent: string;
};
/**
 * Covered and missing-column cues retain their exact reference associations.
 */
export function CacheRequests({
  input,
  scene,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const { text } = GraphicThemeHooks.useGraphicTokens();
  return (
    <g>
      <CacheRequestCards input={input} frame={frame} accent={accent} />
      <CacheRequestRoutes
        input={input}
        scene={scene}
        frame={frame}
        accent={accent}
      />
      {frame >= 61 && frame < 139 ? (
        <MissingCacheColumns input={input} missingIds={scene.missingIds} />
      ) : undefined}
      {input.showSetNotation ? (
        <MeasuredSvgText
          role="label"
          fit={{
            slotId: "requests.setNotation",
            fieldPath: ["requests"],
            envelopeTexts: SET_NOTATIONS,
          }}
        >
          <text
            data-set-notation="true"
            x={60}
            y={32}
            fill={accent}
            fontSize={text.graphic.label.fontSize}
            fontFamily={text.graphic.label.fontFamily}
            fontWeight={text.graphic.label.fontWeight}
          >
            {SET_NOTATIONS[frame < 61 ? 0 : frame < 106 ? 1 : 2]}
          </text>
        </MeasuredSvgText>
      ) : undefined}
    </g>
  );
}
