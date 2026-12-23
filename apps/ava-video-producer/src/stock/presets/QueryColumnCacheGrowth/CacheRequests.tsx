import { MeasuredSvgText } from "../../graphics-common/MeasuredSvgText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CacheRequestCards } from "./CacheRequestCards";
import type { CacheScene } from "./getCacheSceneFromFrame";
import type { Input } from "./QueryColumnCacheGrowth.schema";
import type { ReactNode } from "react";

const SET_NOTATIONS = ["R₁ ⊆ C", "R₂ ∖ C", "C ∪ R₂"] as const;

/** Where the set notation stands, over the first request. */
const NOTATION = { x: 60, y: 32 };
/**
 * The largest type with room for its tallest letter under the canvas edge.
 * It is a distance on the canvas, not a step of the type scale.
 */
const MAX_NOTATION_SIZE = 27;

type Props = { input: Input; scene: CacheScene; accent: string };

/** The set relation the picture shows: subset, difference, then union. */
function _getSetNotation(scene: CacheScene): (typeof SET_NOTATIONS)[number] {
  if (scene.isCommitted) {
    return SET_NOTATIONS[2];
  }
  return SET_NOTATIONS[scene.missingProgress === undefined ? 0 : 1];
}

/** The two requests and the set notation over them. */
export function CacheRequests({
  input,
  scene,
  accent,
}: Readonly<Props>): ReactNode {
  const { text } = GraphicThemeHooks.useGraphicTokens();
  return (
    <g>
      <CacheRequestCards input={input} scene={scene} accent={accent} />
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
            x={NOTATION.x}
            y={NOTATION.y}
            fill={accent}
            fontSize={Math.min(text.graphic.label.fontSize, MAX_NOTATION_SIZE)}
            fontFamily={text.graphic.label.fontFamily}
            fontWeight={text.graphic.label.fontWeight}
          >
            {_getSetNotation(scene)}
          </text>
        </MeasuredSvgText>
      ) : undefined}
    </g>
  );
}
