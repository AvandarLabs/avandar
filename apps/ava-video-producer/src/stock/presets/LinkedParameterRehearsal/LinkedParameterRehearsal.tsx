import { isDefined } from "@avandar/utils";
import { Motion } from "../../../motion";
import { VIDEO_FONT_REGISTRY } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import { normalizeFiniteRange } from "../../numeric/normalizeFiniteRange/normalizeFiniteRange";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getRehearsalStateFromInputAndFrame } from "./getRehearsalStateFromInputAndFrame";
import { RehearsalContext } from "./RehearsalContext";
import { RehearsalOutputs } from "./RehearsalOutputs";
import { SourceRulerAndBaseline } from "./SourceRulerAndBaseline";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./LinkedParameterRehearsal.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & {
  input: Input;
};

/** Frames the source lane takes to fade in. */
const INTRO_FRAMES = 20;

function _getPointerPositions({
  input,
  value,
}: Readonly<{ input: Input; value: number }>) {
  const sourceX =
    380 +
    270 *
      normalizeFiniteRange({
        value,
        min: input.source.min,
        max: input.source.max,
      });
  const baselineX =
    380 +
    270 *
      normalizeFiniteRange({
        value: input.source.baseline,
        min: input.source.min,
        max: input.source.max,
      });
  return { sourceX, baselineX };
}

function _getSourceValues({
  input,
  motion,
}: Readonly<{
  input: Input;
  motion: ReturnType<typeof GraphicThemeHooks.useGraphicMotion>;
}>): readonly number[] {
  return [
    ...new Set(
      Array.from({ length: 180 }, (_, frame) => {
        return getRehearsalStateFromInputAndFrame({
          frame,
          input,
          motion,
          skipUnsupportedProgress: true,
        }).value;
      }).filter(isDefined),
    ),
  ];
}

function useRehearsalDrawing({ frame, input, accent }: Readonly<Props>) {
  const collector = useTextFitCollector();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { value, phaseField } = getRehearsalStateFromInputAndFrame({
    frame,
    input,
    motion,
    // An invalid travel pose has no text paint to measure. Live drawing
    // still uses the interpolation guard at that frame.
    skipUnsupportedProgress: Boolean(collector),
  });
  if (value === undefined) {
    return undefined;
  }
  const isCurated =
    /* oxlint-disable-next-line video-theme/no-preset-profile-branches --
       Classic checks only the value on screen, so it lists no extremes. */
    VIDEO_FONT_REGISTRY[tokens.text.graphic.data.fontId].source === "curated";
  return {
    ..._getPointerPositions({ input, value }),
    sourceValues: isCurated ? _getSourceValues({ input, motion }) : [],
    input,
    accent,
    tokens,
    phaseField,
    value,
    frame,
    introOpacity: Motion.ramp({
      frame,
      at: 12,
      dur: motion.scale(INTRO_FRAMES),
      easing: motion.reveal.easing,
    }),
  };
}

/**
 * Direct dependent pointers rehearse a source change and restore its baseline.
 */
export function LinkedParameterRehearsal(props: Readonly<Props>): ReactNode {
  const drawing = useRehearsalDrawing(props);
  if (!drawing) {
    return null;
  }
  const { value, sourceX, accent, introOpacity } = drawing;
  return (
    <g>
      <g opacity={introOpacity}>
        <RehearsalContext {...drawing} />
        <SourceRulerAndBaseline {...drawing} />
        <circle
          data-source-pointer="true"
          data-value={value}
          cx={sourceX}
          cy={170}
          r={6}
          fill={accent}
        />
      </g>
      <RehearsalOutputs {...drawing} />
    </g>
  );
}
