/*
 * Films one stock graphic of an explainer film: every word and stroke of a
 * frame, placed on the film's stage where the authored camera shows it.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CameraTrack } from "../../../motion-components/CameraTrack/CameraTrack";
import { MotionSettings } from "../../../motion-components/MotionSettings/MotionSettings";
import { getWordsFromMarkup } from "../../../stock/presets/GroupedValuePicker/__tests__/listWordClashes";
import {
  getPaintedInkFromMarkup,
  type Box,
} from "../../../stock/presets/PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { makePresetStage } from "../../../stock/presets/PrivateCaseConversation/__tests__/makePresetStage";
import { CONTINUITY_STAGE } from "../../continuityStage";
import { ContinuityTimeline } from "../../ContinuityTimeline/ContinuityTimeline";
import type { CameraKeyframe } from "../../../motion-components/CameraTrack/CameraTrack";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";

/** A painted word or stroke of a graphic, on the film's stage. */
export type Part = Box & {
  /** The word, or undefined for a stroke or an area. */
  word: string | undefined;
};
/** One frame of a beat, as far as its graphic is concerned. */
export type Shot = {
  parts: Part[];
  /** The part of the stage that shows the graphic. */
  view: Box;
  where: string;
};
/** One beat of a film and what its camera shows. */
export type FilmCamera = Readonly<{
  duration: number;
  keys: readonly CameraKeyframe[];
  getShot: (options: Readonly<{ frame: number; themeName: string }>) => Shot;
}>;
type StockBeat<Input> = {
  duration: number;
  content: {
    request: { preset: string; input: Input };
    camera: CameraKeyframe[];
    settleFrame: number;
  };
};

/** The size of a stock graphic, in its own units. */
export const GRAPHIC = {
  /** Units from its left edge to its right one. */
  width: 960,
  /** Units from its top edge to its bottom one. */
  height: 600,
};

/** The beat of a film that shows a preset. */
function _readBeat<Input>({
  film,
  presetId,
}: Readonly<{ film: string; presetId: string }>): StockBeat<Input> {
  const file = readFileSync(`storyboards/explainers/${film}.json`, "utf8");
  const beats: Array<StockBeat<Input>> = JSON.parse(file).shots[0].props.beats;
  const beat = beats.find(({ content }) => {
    return content.request?.preset === presetId;
  });
  assert.ok(beat, `${film} has no ${presetId}`);
  return beat;
}

/** The part of the stage a theme leaves for the graphic. */
function _getView({ semantic }: ResolvedVideoTheme): Box {
  const { x, top, bottom } = semantic.layout.stage.graphicInset;
  assert.ok(x !== undefined && top !== undefined && bottom !== undefined);
  return {
    left: x,
    top,
    right: CONTINUITY_STAGE.width - x,
    bottom: CONTINUITY_STAGE.height - bottom,
  };
}

/** Places a graphic's boxes on the stage the way its camera shows them. */
function _makeProjection({
  keys,
  frame,
  theme,
}: Readonly<{
  keys: readonly CameraKeyframe[];
  frame: number;
  theme: ResolvedVideoTheme;
}>): (box: Box) => Box {
  const { left, top, right, bottom } = _getView(theme);
  const pose = CameraTrack.getPose({
    keys,
    frame,
    viewport: GRAPHIC,
    theme: MotionSettings.makeMotionSettingsThemeFromVideoTheme({ theme }),
  });
  const fit = Math.min(
    (right - left) / GRAPHIC.width,
    (bottom - top) / GRAPHIC.height,
  );
  const scale = pose.zoom * fit;
  const originX = (left + right) / 2 - scale * pose.x;
  const originY = (top + bottom) / 2 - scale * pose.y;
  return (box) => {
    return {
      left: originX + scale * box.left,
      right: originX + scale * box.right,
      top: originY + scale * box.top,
      bottom: originY + scale * box.bottom,
    };
  };
}

/** Films the beat of a film that shows a preset. */
export function makeFilmCamera<Input>({
  film,
  ...preset
}: Readonly<
  { film: string } & Pick<
    Parameters<typeof makePresetStage<Input>>[0],
    "presetId" | "Preset" | "inputSchema"
  >
>): FilmCamera {
  const { duration, content } = _readBeat<Input>({
    film,
    presetId: preset.presetId,
  });
  const { request, camera: keys, settleFrame } = content;
  const { draw, getTheme } = makePresetStage<Input>(preset);
  return {
    duration,
    keys,
    getShot: ({ frame, themeName }) => {
      const theme = getTheme(themeName);
      const toStage = _makeProjection({ keys, frame, theme });
      const markup = draw({
        frame: ContinuityTimeline.sampleStockFrame({ frame, settleFrame }),
        input: request.input,
        themeName,
      });
      const words = getWordsFromMarkup(markup).map((word) => {
        return { ...toStage(word), word: word.label };
      });
      const strokes = getPaintedInkFromMarkup(markup).map((ink) => {
        return { ...toStage(ink), word: undefined };
      });
      return {
        parts: [...words, ...strokes],
        view: _getView(theme),
        where: `${film} ${themeName} f${frame}`,
      };
    },
  };
}
