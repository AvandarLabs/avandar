import assert from "node:assert/strict";
import test from "node:test";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import {
  getPaintedInkFromMarkup,
  isOverlapping,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { SNAPSHOT_INPUTS, snapshotStage } from "./snapshotStage";

const { draw } = snapshotStage;

test("a line never touches a cell that was not chosen, a word or the card's words", () => {
  // A line only ever grows, so a frame shows everything it passed so far.
  const frames = getQuarterFrames({ from: 44, to: 88 }).filter((frame) => {
    return frame % 2.75 === 0 || [64.75, 86.75].includes(frame);
  });
  (["default", "dense", "changed", "oneCell", "apart"] as const).forEach(
    (name) => {
      const input = SNAPSHOT_INPUTS[name];
      ["classic", "inter-studio", "wildest-lines", "thickest-lines"].forEach(
        (themeName) => {
          frames.forEach((frame) => {
            const markup = draw({ frame, input, themeName });
            const ink = getPaintedInkFromMarkup(markup);
            const lines = ink.filter(({ data }) => {
              return data["data-copy-source-row"] !== undefined;
            });
            const others = ink.filter(({ data }) => {
              const [rowId, columnId] = (data["data-live-cell"] ?? "").split(
                ":",
              );
              return (
                data["data-live-cell"] !== undefined &&
                !(
                  input.selection.rowIds.includes(rowId) &&
                  input.selection.columnIds.includes(columnId)
                )
              );
            });
            const words = getWordsFromMarkup(markup);
            lines.forEach((line) => {
              [...others, ...words].forEach((other) => {
                assert.ok(
                  !isOverlapping(line, other),
                  `${name} ${themeName} f${frame} ${JSON.stringify(line)}`,
                );
              });
            });
          });
        },
      );
    },
  );
});
