import assert from "node:assert/strict";
import test from "node:test";
import { isOverlapping } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { getScene, isNumberOfKey, listTouchingKeys } from "./triageScene";
import {
  getLanding,
  TRIAGE_INPUTS,
  TRIAGE_NAMES,
  triageStage,
} from "./triageStage";

const { paintThemes, timingThemes } = triageStage;

TRIAGE_NAMES.forEach((name) => {
  test(`a traveling key touches no word, no number and no other key: ${name}`, () => {
    const input = TRIAGE_INPUTS[name];
    const last = getLanding(input.rows.length - 1);
    const check = ({
      themeName,
      frames,
    }: Readonly<{ themeName: string; frames: readonly number[] }>): void => {
      frames.forEach((frame) => {
        const { words, keys, sources } = getScene({ frame, input, themeName });
        const where = `${name} ${themeName} f${frame}`;
        const others = sources.filter(({ box, row }) => {
          // A copy sets out from the key of its own row.
          return !keys.some((key) => {
            return key.row === row && key.box.right > box.left - 1;
          });
        });
        assert.deepEqual(listTouchingKeys([keys, keys]), [], where);
        assert.deepEqual(listTouchingKeys([keys, others]), [], where);
        const struck = words.filter((word) => {
          const isNumber = isNumberOfKey({ word, keys: [...keys, ...sources] });
          return (
            !isNumber &&
            keys.some(({ box }) => {
              return isOverlapping(word, box);
            })
          );
        });
        assert.deepEqual(struck, [], where);
      });
    };
    // How keys pass each other on quarter frames under every curve is tested
    // on their routes. This looks at what is painted.
    const frames = getQuarterFrames({ from: 51, to: last + 1 });
    const getEvery = (step: number): number[] => {
      return frames.filter((frame) => {
        return frame % step === 0;
      });
    };
    check({ themeName: "classic", frames: getEvery(1) });
    timingThemes.forEach((themeName) => {
      check({ themeName, frames: getEvery(8) });
    });
    paintThemes.forEach((themeName) => {
      check({ themeName, frames: getEvery(12) });
    });
  });
});
