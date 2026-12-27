import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import {
  getWordsFromMarkup,
  listWordClashes,
} from "../../GroupedValuePicker/__tests__/listWordClashes";
import { isOverlapping } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  BOUNDARY_INPUTS,
  boundaryStage,
  drawBoundary,
  makeEdgeInput,
  readFrame,
} from "./boundaryStage";
import type { Word } from "../../GroupedValuePicker/__tests__/listWordClashes";
import type { Box } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import type { Input } from "../ProtectedWorkBoundary.schema";

const THEMES = [
  ...new Set([
    ...["classic", "avandar", "figtree-studio", "inter-studio"],
    ...boundaryStage.paintThemes,
  ]),
];
const ORDINARY = [
  "Protected time",
  "Time kept for rest",
  "Protected learning time",
  "Protected time for the team",
];
const LABELS = [...ORDINARY, "Weiterbildungszeit", "W".repeat(32)];
/** One protected block at an end of the plan, right beside the free one. */
const EDGES = [3, 4, 5, 6, 7, 8].flatMap((numBlocks) => {
  return (["left", "right"] as const).map((side) => {
    return { numBlocks, side };
  });
});

function _getLabel({
  input,
  themeName,
  frame,
}: Readonly<{ input: Input; themeName: string; frame: number }>): Word {
  const label = getWordsFromMarkup(
    drawBoundary({ frame, input, themeName }),
  ).find(propEq("label", input.labels.protected));
  assert.ok(label, `${themeName} shows its label`);
  return label;
}

/** Everywhere the request is, from its first frame until it rests. */
function _getCardPath(input: Input): Box[] {
  return Array.from({ length: 81 }, (_, step) => {
    const { get } = readFrame({ frame: 39 + step, input });
    return get("data-request-body")!;
  });
}

test("no card covers the label of a protected block at the edge", () => {
  EDGES.forEach((edge) => {
    const path = _getCardPath(makeEdgeInput(edge));
    THEMES.forEach((themeName) => {
      LABELS.forEach((label) => {
        const input = makeEdgeInput({ ...edge, label });
        const word = _getLabel({ input, themeName, frame: 100 });
        const covering = path.filter((card) => {
          return isOverlapping(word, card);
        });
        const where = `${themeName} ${edge.numBlocks} ${edge.side} ${label}`;
        assert.deepEqual(covering, [], where);
      });
    });
  });
});

test("an ordinary label stays over its narrow block, in whole words", () => {
  ["classic", "avandar", "figtree-studio", "inter-studio"].forEach(
    (themeName) => {
      [7, 8].forEach((numBlocks) => {
        (["left", "right"] as const).forEach((side) => {
          ORDINARY.forEach((label) => {
            const input = makeEdgeInput({ numBlocks, side, label });
            const word = _getLabel({ input, themeName, frame: 37 });
            const id = input.request.requestedSlotId;
            const { get } = readFrame({ frame: 37, input, themeName });
            const block = get("data-slot-body", id)!;
            const where = `${themeName} ${numBlocks} ${side} ${label}`;
            assert.ok(word.left >= block.left, where);
            assert.ok(word.right <= block.right, where);
          });
        });
      });
    },
  );
});

test("the label at the edge runs into nothing else", () => {
  THEMES.forEach((themeName) => {
    LABELS.forEach((label) => {
      (["left", "right"] as const).forEach((side) => {
        const input = makeEdgeInput({ numBlocks: 8, side, label });
        const markup = drawBoundary({ frame: 150, input, themeName });
        const where = `${themeName} ${side} ${label}`;
        assert.deepEqual(listWordClashes({ markup }), [], where);
      });
    });
  });
});

test("a label that has room beside its block keeps one line", () => {
  const { default: usual, eightRescheduled } = BOUNDARY_INPUTS;
  [usual, eightRescheduled].forEach((input) => {
    const { top, bottom } = _getLabel({
      input,
      themeName: "classic",
      frame: 37,
    });
    assert.ok(bottom - top < 16);
  });
});
