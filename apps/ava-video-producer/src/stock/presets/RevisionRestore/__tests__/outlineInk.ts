import assert from "node:assert/strict";
import { propEq } from "@avandar/utils";
import { getRevisionInk, INPUTS } from "./revisionStage";
import {
  getMarkedShapes,
  hasStrokeInBox,
  type Box,
  type InkShape,
} from "./SvgInk";

type Options = Parameters<typeof getRevisionInk>[0];

/** The document that the outline closes around. */
export const DOCUMENT: Box = { left: 270, top: 140, right: 690, bottom: 340 };
/** How far a hand-drawn line may stray from the edge it follows. */
export const STRAY = 1.5;

/** The traveling outline at one frame, or nothing before it leaves. */
export function getOutline(options: Options): InkShape[] {
  return getMarkedShapes({
    ink: getRevisionInk(options),
    marker: "restoring-id",
  });
}

/** The box around some painted shapes. */
export function getBounds(shapes: readonly InkShape[]): Box {
  return {
    left: Math.min(
      ...shapes.map(({ left }) => {
        return left;
      }),
    ),
    top: Math.min(
      ...shapes.map(({ top }) => {
        return top;
      }),
    ),
    right: Math.max(
      ...shapes.map(({ right }) => {
        return right;
      }),
    ),
    bottom: Math.max(
      ...shapes.map(({ bottom }) => {
        return bottom;
      }),
    ),
  };
}

/** The card of the version that a named input restores. */
export function getSelectedCard(inputName: string): Box {
  const { revisions, restoreRevisionId } = INPUTS[inputName];
  const left = 40 + revisions.findIndex(propEq("id", restoreRevisionId)) * 225;
  return { left, top: 382, right: left + 205, bottom: 572 };
}

/** Asserts that two boxes match within a hand-drawn line's stray. */
export function assertSameBox({
  actual,
  expected,
  context,
}: Readonly<{ actual: Box; expected: Box; context: string }>): void {
  (["left", "top", "right", "bottom"] as const).forEach((side) => {
    assert.ok(
      Math.abs(actual[side] - expected[side]) <= STRAY + 1e-6,
      `${context}: ${side} ${actual[side]} instead of ${expected[side]}`,
    );
  });
}

/** Whether a theme draws its lines by hand, so none is exactly in place. */
export function isHandDrawn(themeName: string): boolean {
  return ["rough-lines", "wildest-lines"].includes(themeName);
}

/** Length of outline above and below the gap between document and cards. */
export function getOutlineLengths(options: Options): {
  document: number;
  card: number;
} {
  const stray = isHandDrawn(options.themeName ?? "classic") ? STRAY : 0;
  return getOutline(options)
    .flatMap(({ lines }) => {
      return lines;
    })
    .reduce(
      (lengths, [from, to]) => {
        const length = Math.hypot(to.x - from.x, to.y - from.y);
        const middle = (from.y + to.y) / 2;
        return {
          document:
            lengths.document + (middle <= DOCUMENT.bottom + stray ? length : 0),
          card: lengths.card + (middle >= 382 - stray ? length : 0),
        };
      },
      { document: 0, card: 0 },
    );
}

/**
 * Asserts that no part of the outline touches a letter on any given frame.
 * The copy is read once on each side of the commit, the only frame on which
 * it changes.
 */
export function assertClearOfCopy({
  frames,
  ...options
}: Readonly<Omit<Options, "frame"> & { frames: readonly number[] }>): void {
  const context = JSON.stringify(options);
  const draft = getRevisionInk({ ...options, frame: 90 }).texts;
  const restored = getRevisionInk({ ...options, frame: 91 }).texts;
  frames.forEach((frame) => {
    getOutline({ ...options, frame }).forEach((shape) => {
      (frame < 91 ? draft : restored).forEach((text) => {
        assert.equal(
          hasStrokeInBox({ shape, box: text }),
          false,
          `${context} f${frame}: the outline crosses "${text.label}"`,
        );
      });
    });
  });
}
