import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { DECISION_FORK_DEFAULT_INPUT } from "../DecisionFork.fixtures";
import { GATE_Y } from "../decisionRouteHelpers/decisionRouteHelpers";
import {
  getBranchChunkFromMarkup,
  getDrawnPathPointsFromD,
  getMarkerPositionFromMarkup,
  renderForkFrame,
} from "./forkMarkupHelpers";
import type { VideoThemePatch } from "../../../../videoTheme/videoTheme.types";

const _PORT_ROWS: Array<{ name: string; patches: VideoThemePatch[] }> = [
  {
    name: "heavy lines",
    patches: [{ other: { video: { semantic: { stroke: { scale: 3 } } } } }],
  },
  {
    name: "rough",
    patches: [
      {
        other: {
          video: {
            semantic: {
              sketch: {
                shape: "$sketch.profile.rough",
                box: "$sketch.profile.rough",
              },
            },
          },
        },
      },
    ],
  },
  {
    name: "rough bowed",
    patches: [
      {
        other: {
          video: {
            semantic: {
              sketch: {
                shape: { roughness: 3, bowing: 2.5, seed: 5, randomness: 10 },
                box: { roughness: 3, bowing: 2.5, seed: 5, randomness: 10 },
              },
            },
          },
        },
      },
    ],
  },
  {
    name: "rough wildest",
    patches: [
      {
        other: {
          video: {
            semantic: {
              stroke: { scale: 3 },
              sketch: {
                shape: { roughness: 3, bowing: 10, seed: 5, randomness: 10 },
                box: { roughness: 3, bowing: 10, seed: 5, randomness: 10 },
              },
            },
          },
        },
      },
    ],
  },
];

/**
 * The painted top of the outcome card under one column: the highest ink of
 * its smooth rect or rough box, stroke included, read off the markup.
 */
function _getPaintedOutcomeTopFromMarkup({
  markup,
  columnX,
}: Readonly<{ markup: string; columnX: number }>): number {
  const rects = [
    ...markup.matchAll(
      /<rect x="([^"]+)" y="424"[^>]*stroke-width="([^"]+)"/gu,
    ),
  ].filter((rect) => {
    return Math.abs(Number(rect[1]) + 104 - columnX) < 1;
  });
  if (rects.length > 0) {
    return 424 - Number(rects[0][2]) / 2;
  }
  const tops = _getRoughOutcomeTopsFromMarkup({ markup, columnX });
  assert.ok(tops.length > 0, `painted outcome card at x ${columnX}`);
  return Math.min(...tops);
}

function _getRoughOutcomeTopsFromMarkup({
  markup,
  columnX,
}: Readonly<{ markup: string; columnX: number }>): number[] {
  // Only the chosen branch's post-gate paint holds its outcome card; a
  // wild condition sketch can otherwise reach into the outcome row.
  const chunk = getBranchChunkFromMarkup({
    markup,
    branchId: "ready",
    branchIds: DECISION_FORK_DEFAULT_INPUT.branches.map(prop("id")),
  });
  const afterGate = chunk.slice(chunk.indexOf("data-closed-gate"));
  const groups = [
    ...afterGate.matchAll(/data-rough-box="[^"]*">([\s\S]*?)<\/g>/gu),
  ];
  return groups.flatMap((group) => {
    const paths = [...group[1].matchAll(/\bd="([^"]+)"/gu)].map((path) => {
      return getDrawnPathPointsFromD(path[1]);
    });
    const points = paths.flat();
    const xs = points.map((point) => {
      return point[0];
    });
    const ys = points.map((point) => {
      return point[1];
    });
    const centerX = (Math.min(...xs) + Math.max(...xs)) / 2;
    const top = Math.min(...ys);
    const bottom = Math.max(...ys);
    return Math.abs(centerX - columnX) < 30 && bottom - top > 60 && bottom > 460
      ? [top]
      : [];
  });
}

test("the port clears the drawn outcome top and stays at or below the gate line on rough rows", () => {
  _PORT_ROWS.forEach(({ name, patches }) => {
    [112, 112.25, 150].forEach((frame) => {
      const markup = renderForkFrame({
        input: DECISION_FORK_DEFAULT_INPUT,
        frame,
        patches,
      });
      const [, markerY] = getMarkerPositionFromMarkup(markup);
      const paintedTop = _getPaintedOutcomeTopFromMarkup({
        markup,
        columnX: 480,
      });
      assert.ok(
        markerY >= GATE_Y - 1e-9,
        `${name} f${frame}: port ${markerY} above the gate line ${GATE_Y}`,
      );
      // Where a wild sketch bows the card top itself up to the gate line,
      // radius plus ten and the gate line cannot both hold; the port then
      // sits on the gate line instead of chasing the bow upward.
      assert.ok(
        paintedTop - markerY >= 23 - 1e-9 || Math.abs(markerY - GATE_Y) <= 1e-9,
        `${name} f${frame}: top ${paintedTop} marker ${markerY}`,
      );
      if (name === "rough bowed") {
        // The drawn top leaves room above the gate line here; reading
        // Bezier control points instead would clamp the port onto it.
        assert.ok(
          markerY > GATE_Y + 0.5,
          `${name} f${frame}: port ${markerY} follows the drawn curve`,
        );
      }
    });
  });
});
