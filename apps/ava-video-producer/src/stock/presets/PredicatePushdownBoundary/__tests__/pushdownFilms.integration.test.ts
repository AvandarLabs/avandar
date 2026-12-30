import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { ContinuityTimeline } from "../../../../continuity/ContinuityTimeline/ContinuityTimeline";
import { CameraTrack } from "../../../../motion-components/CameraTrack/CameraTrack";
import { MotionSettings } from "../../../../motion-components/MotionSettings/MotionSettings";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import {
  getPaintedInkFromMarkup,
  getUnion,
  isOverlapping,
  type Box,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { pushdownStage } from "./pushdownStage";
import type { Input } from "../PredicatePushdownBoundary.schema";

type CameraKey = { at: number; x: number; y: number; zoom: number };
type Anchor = { x: number; y: number; width: number; height: number };
type Beat = {
  duration: number;
  token?: { anchor: Anchor };
  content: {
    request?: { preset: string; input: Input };
    camera: CameraKey[];
    settleFrame: number;
    clock?: { holdFrame: number; releaseAt: number };
  };
};
type Shot = {
  /** From a place in the graphic to one on the film's stage. */
  toStage: (box: Box) => Box;
  /** The part of the film's stage that shows the graphic. */
  view: Box;
  markup: string;
  where: string;
};

const { draw, getTheme } = pushdownStage;
/** The films that show the preset, and how often their camera rests on part. */
const FILMS = [
  { film: "film-qetl-motion", closeUps: 2 },
  { film: "study-shared-object-handoff", closeUps: 2 },
  { film: "study-spatial-continuation", closeUps: 1 },
];
const THEMES = ["classic", "avandar", "figtree-studio", "inter-studio"];
const STAGE = { width: 1600, height: 840 };
const GRAPHIC = { width: 960, height: 600 };
/** Room between the button and what stands next to it, in stage pixels. */
const LEAST_GAP = 6;
/** The height of an evidence line, as a multiple of its type size. */
const EVIDENCE_LINE_HEIGHT = 1.5;

/** All beats of a film. */
function _getBeats(film: string): Beat[] {
  const file = readFileSync(`storyboards/explainers/${film}.json`, "utf8");
  return JSON.parse(file).shots[0].props.beats;
}

/** The beat of a film that shows the preset. */
function _getBeat(film: string): Beat {
  const beat = _getBeats(film).find(({ content }) => {
    return content.request?.preset === "predicate-pushdown-boundary";
  });
  assert.ok(beat, film);
  return beat;
}

/** The upper edge of the evidence line, which is painted over the button. */
function _getEvidenceTop(themeName: string): number {
  const { semantic, components } = getTheme(themeName);
  const { bottom } = semantic.layout.stage.evidenceRow;
  const { y } = components.EvidenceChip.padding;
  assert.ok(bottom !== undefined && y !== undefined);
  const line = EVIDENCE_LINE_HEIGHT * semantic.text.stage.evidence.fontSize;
  return STAGE.height - bottom - 2 * y - line;
}

function _makeBox({ x, y, width, height }: Readonly<Anchor>): Box {
  return { left: x, top: y, right: x + width, bottom: y + height };
}

/** One frame of a beat, with the camera where the film has it. */
function _getShot({
  film,
  beat: { content },
  frame,
  themeName,
}: Readonly<{
  film: string;
  beat: Beat;
  frame: number;
  themeName: string;
}>): Shot {
  assert.ok(content.request);
  const { x, top, bottom } =
    getTheme(themeName).semantic.layout.stage.graphicInset;
  assert.ok(x !== undefined && top !== undefined && bottom !== undefined);
  const width = STAGE.width - 2 * x;
  const height = STAGE.height - top - bottom;
  const pose = CameraTrack.getPose({
    ...{ keys: content.camera, frame, enabled: true, viewport: GRAPHIC },
    theme: MotionSettings.getClassicMotionSettingsTheme(),
  });
  const fit = Math.min(width / GRAPHIC.width, height / GRAPHIC.height);
  const scale = pose.zoom * fit;
  return {
    toStage: (box) => {
      return {
        left: x + width / 2 + scale * (box.left - pose.x),
        right: x + width / 2 + scale * (box.right - pose.x),
        top: top + height / 2 + scale * (box.top - pose.y),
        bottom: top + height / 2 + scale * (box.bottom - pose.y),
      };
    },
    view: { left: x, right: x + width, top, bottom: top + height },
    markup: draw({
      frame: ContinuityTimeline.sampleStockFrame({
        frame,
        settleFrame: content.settleFrame,
        clock: content.clock,
      }),
      input: content.request.input,
      themeName,
    }),
    where: `${film} ${themeName} f${frame}`,
  };
}

FILMS.forEach(({ film }) => {
  test(`the shared button stands whole above the evidence line: ${film}`, () => {
    const anchors = _getBeats(film).flatMap(({ token }) => {
      return token ? [token.anchor] : [];
    });
    assert.ok(anchors.length > 0, film);
    THEMES.forEach((themeName) => {
      const lowest = _getEvidenceTop(themeName) - LEAST_GAP;
      anchors.map(_makeBox).forEach(({ bottom }) => {
        assert.ok(bottom <= lowest, `${themeName}: ${bottom} > ${lowest}`);
      });
    });
  });

  test(`the shared button covers no word of the graphic: ${film}`, () => {
    const beat = _getBeat(film);
    assert.ok(beat.token);
    const { left, top, right, bottom } = _makeBox(beat.token.anchor);
    const button = {
      left: left - LEAST_GAP,
      top: top - LEAST_GAP,
      right: right + LEAST_GAP,
      bottom: bottom + LEAST_GAP,
    };
    THEMES.forEach((themeName) => {
      for (let frame = 24; frame < beat.duration; frame += 3) {
        const shot = _getShot({ film, beat, frame, themeName });
        getWordsFromMarkup(shot.markup).forEach((word) => {
          const isCovered = isOverlapping(shot.toStage(word), button);
          assert.ok(!isCovered, `${shot.where} ${word.label}`);
        });
      }
    });
  });
});

FILMS.forEach(({ film, closeUps }) => {
  test(`the docked condition is clear of the edge of the view: ${film}`, () => {
    const beat = _getBeat(film);
    const holds = beat.content.camera.filter((key, index, keys) => {
      const followingKey = keys[index + 1];
      return (
        key.zoom > 1 &&
        followingKey?.x === key.x &&
        followingKey.zoom === key.zoom
      );
    });
    assert.equal(holds.length, closeUps, film);
    THEMES.forEach((themeName) => {
      holds.forEach(({ at }) => {
        const shot = _getShot({ film, beat, frame: at, themeName });
        const badge = getUnion(
          getPaintedInkFromMarkup(shot.markup).filter(({ data }) => {
            return data["data-predicate"] !== undefined;
          }),
        );
        assert.ok(badge);
        const { left, top, right } = shot.toStage(badge);
        assert.ok(top >= shot.view.top + LEAST_GAP, `${shot.where} ${top}`);
        assert.ok(left >= shot.view.left + LEAST_GAP, `${shot.where} ${left}`);
        assert.ok(
          right <= shot.view.right - LEAST_GAP,
          `${shot.where} ${right}`,
        );
      });
    });
  });
});
