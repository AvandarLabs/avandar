/*
 * Tests of a body-only study at the edges of what a theme may set: one title
 * at a time, a boundary that never turns back, and a diagram that finishes.
 * Import it after the Remotion test hooks.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { STOCK_THEME_EXTREMES } from "../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import { makeVideoCssVariablesFromTheme } from "../../../videoTheme/makeVideoCssVariablesFromTheme/makeVideoCssVariablesFromTheme";
import { listFrames } from "../../ContinuityToken/ContinuityToken.fixtures";
import {
  drawDiagram,
  getBodyBounds,
  getStudyTransition,
  makeStudyScene,
} from "./bodyTransitionStudies.fixtures";
import { drawScene } from "./drawnStudyScene.fixtures";
import type { VideoThemePatch } from "../../../videoTheme/videoTheme.types";
import type { StudyScene } from "./bodyTransitionStudies.fixtures";

/** A study's storyboard, as its file holds it. */
type Study = Parameters<typeof makeStudyScene>[0]["study"] & { id: string };
/** The ring's own curve, run backward and past its end. */
const RING_EXTREMES = [
  { name: "reversing-drawOn", easing: [0.25, 2, 0.75, -1] },
  { name: "overshooting-drawOn", easing: [0.34, 1.56, 0.64, 1] },
].map(({ name, easing }) => {
  const patch: VideoThemePatch = {
    other: {
      video: {
        semantic: {
          motion: {
            drawOn: { easing: easing as [number, number, number, number] },
          },
        },
      },
    },
  };
  return { name, patches: [patch] };
});

/** What a frame draws above its two beats. */
function _getHandoff({
  scene,
  frame,
}: Readonly<{ scene: StudyScene; frame: number }>): {
  titles: number;
  ringShare?: number;
} {
  const { document } = drawScene({ scene, frame });
  const ring = document.querySelector("[data-aperture-ring] [stroke]");
  return {
    titles: Array.from(document.querySelectorAll("header")).filter((header) => {
      return Number(header.style.opacity || 1) > 0;
    }).length,
    ringShare: ring
      ? 1 - Number(ring.getAttribute("stroke-dashoffset"))
      : undefined,
  };
}

/** The other built-in themes, and classic at the edges of its settings. */
const THEMES: ReadonlyArray<{
  name: string;
  themeId?: string;
  patches: readonly VideoThemePatch[];
}> = [
  ...["avandar", "figtree-studio", "inter-studio"].map((themeId) => {
    return { name: themeId, themeId, patches: [] };
  }),
  ...STOCK_THEME_EXTREMES,
  ...RING_EXTREMES,
];

/** One title at a time, no turning back, and a finished diagram. */
function _testHandoffs(studies: readonly Study[]): void {
  THEMES.forEach(({ name, themeId, patches }) => {
    studies.forEach((study) => {
      test(`${study.id} hands over and finishes under ${name}`, () => {
        const scene = makeStudyScene({ study, themeId, patches });
        const { start, overlap } = scene;
        const { getProgress } = getStudyTransition(scene);
        listFrames({ from: 0, until: overlap }).forEach((frame) => {
          const step = getProgress(frame + 1) - getProgress(frame);
          assert.ok(step >= 0, `turns back at f${frame}`);
        });
        assert.equal(getProgress(overlap), 1);
        const handoffs = listFrames({
          from: start - 18,
          until: start + overlap + 2,
        }).map((frame) => {
          return _getHandoff({ scene, frame });
        });
        handoffs.reduce((drawn, { titles, ringShare = drawn }) => {
          assert.ok(titles <= 1);
          assert.ok(ringShare >= drawn, `${ringShare} after ${drawn}`);
          return ringShare;
        }, 0);
        const beat = { scene, beatIndex: 1 };
        assert.equal(
          drawDiagram({ ...beat, beatFrame: 200 }),
          drawDiagram({ ...beat, beatFrame: 239 }),
        );
      });
    });
  });
}

/** The type a title and its subtitle take when a theme makes them larger. */
const LARGE_TITLE: VideoThemePatch = {
  other: {
    video: {
      semantic: { text: { stage: { heading: { size: 72 } } } },
    },
  },
};
/** Themes that move the diagrams' area up over the title, or down from it. */
const TITLE_THEMES: ReadonlyArray<{
  name: string;
  themeId?: string;
  graphicInset: Readonly<Record<string, number>>;
  patches?: readonly VideoThemePatch[];
}> = [
  { name: "raised diagrams", graphicInset: { top: 102 } },
  { name: "diagrams on the whole stage", graphicInset: { top: 0, bottom: 0 } },
  { name: "lowered diagrams", graphicInset: { top: 260, bottom: 0 } },
  { name: "a larger title", graphicInset: {}, patches: [LARGE_TITLE] },
  ...["avandar", "figtree-studio", "inter-studio"].map((themeId) => {
    return { name: `${themeId} raised`, themeId, graphicInset: { top: 102 } };
  }),
];

/** Where one line of title over one of subtitle ends, as the CSS sets them. */
function _getTitleBottom({ theme }: StudyScene): number {
  const variables: Record<string, string> =
    makeVideoCssVariablesFromTheme(theme);
  const read = (name: string) => {
    const value = Number.parseFloat(variables[`--video-${name}`]);
    assert.ok(Number.isFinite(value), name);
    return value;
  };
  const [title, subtitle] = ["heading", "subtitle"].map((role) => {
    const name = `text-stage-${role}`;
    return read(`${name}-font-size`) * read(`${name}-line-height`);
  });
  return (
    read("layout-stage-heading-inset-top") +
    title +
    read("component-subtitle-gap") +
    subtitle
  );
}

/** Diagrams that start under the titles, wherever a theme puts either. */
function _testTitleRoom(studies: readonly Study[]): void {
  TITLE_THEMES.forEach(({ name, themeId, graphicInset, patches = [] }) => {
    studies.forEach((study) => {
      test(`${study.id} keeps its diagrams under its titles with ${name}`, () => {
        const inset: VideoThemePatch = {
          other: {
            video: { semantic: { layout: { stage: { graphicInset } } } },
          },
        };
        const scene = makeStudyScene({
          study,
          themeId,
          patches: [inset, ...patches],
        });
        const { top } = getBodyBounds(scene);
        const bottom = _getTitleBottom(scene);
        assert.ok(top >= bottom, `diagrams from ${top}, title to ${bottom}`);
        // A theme that leaves the title more room keeps it, and no other gives
        // up more of the diagrams than the title needs.
        const authored =
          scene.theme.semantic.layout.stage.graphicInset.top ?? 0;
        assert.equal(top, Math.max(authored, Math.ceil(bottom)));
      });
    });
  });
}

/**
 * Tests studies under every theme extreme. Give a test file two at most: each
 * takes some thirty themes, and their frames share the file's memory.
 */
export function testStudiesUnderThemeExtremes(studies: readonly Study[]): void {
  _testHandoffs(studies);
  _testTitleRoom(studies);
}
