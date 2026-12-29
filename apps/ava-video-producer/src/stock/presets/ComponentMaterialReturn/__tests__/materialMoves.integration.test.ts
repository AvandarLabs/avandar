import assert from "node:assert/strict";
import test from "node:test";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  DEFAULT_CUES,
  DENSE_CUES,
  drawMaterial,
  listParts,
  MATERIAL_INPUTS,
} from "./materialStage";
import type { Input } from "../ComponentMaterialReturn.schema";
import type { DrawnPart } from "./materialStage";

const { allRecycled, allRepaired, allResidue, dense } = MATERIAL_INPUTS;
/** The themes with the heaviest lines and the most unusual curves. */
const MOVE_THEMES = [
  "classic",
  "wildest-lines",
  "thickest-lines",
  "reversing-travel",
  "overshooting-travel",
  "anticipating-travel",
];

/** Reads every part on each of some frames. */
function _listStates({
  frames,
  input,
  themeName,
}: Readonly<{
  frames: readonly number[];
  input: Input;
  themeName?: string;
}>) {
  return frames.map((frame) => {
    return { parts: listParts(drawMaterial({ frame, input, themeName })) };
  });
}

function _getStep({
  from,
  to,
}: Readonly<{ from: DrawnPart; to: DrawnPart }>): number {
  return Math.hypot(to.left - from.left, to.top - from.top);
}

test("the default part for repair rests in the cradle from f50 to f52", () => {
  const input = MATERIAL_INPUTS.default;
  const states = _listStates({ frames: [44, 49, 50, 51, 52, 53, 56], input });
  const motor = states.map(({ parts }) => {
    return parts[1];
  });
  const [atSource, before, rests, during, leaves, after, atOutput] = motor;
  assert.ok(_getStep({ from: rests, to: during }) < 0.01);
  assert.ok(_getStep({ from: during, to: leaves }) < 0.01);
  assert.ok(_getStep({ from: before, to: rests }) > 1);
  assert.ok(_getStep({ from: leaves, to: after }) > 1);
  assert.ok(rests.left > atSource.right, "the cradle is off the tray");
  assert.ok(rests.right < atOutput.left + 40, "the cradle is off the output");
});

test("default parts set out and have landed on the frames of the record", () => {
  const input = MATERIAL_INPUTS.default;
  DEFAULT_CUES.forEach(({ grip, landsBy }, index) => {
    const [first, atGrip, leaving, landed, later] = _listStates({
      frames: [0, grip, grip + 1, landsBy, 150],
      input,
    }).map(({ parts }) => {
      return parts[index];
    });
    assert.ok(_getStep({ from: first, to: atGrip }) < 0.01, `${index + 1}`);
    assert.ok(_getStep({ from: atGrip, to: leaving }) > 1, `${index + 1}`);
    assert.ok(_getStep({ from: landed, to: later }) < 0.01, `${index + 1}`);
  });
});

test("nine parts keep every stop of the dense schedule under every curve", () => {
  MOVE_THEMES.forEach((themeName) => {
    DENSE_CUES.forEach(({ grip, lift, rest, land }, index) => {
      const read = (frame: number): DrawnPart => {
        return listParts(
          drawMaterial({ frame, input: allRepaired, themeName }),
        )[index];
      };
      const where = `${themeName} part ${index + 1}`;
      const [source, target] = [read(24), read(150)];
      assert.ok(_getStep({ from: source, to: read(grip) }) < 0.01, where);
      const lifted = read(lift);
      assert.ok(lifted.bottom < target.top, `${where} is lifted`);
      assert.ok(Math.abs(lifted.left - source.left) < 0.01, `${where} is up`);
      if (rest) {
        const inCradle = read(rest.from);
        assert.ok(_getStep({ from: inCradle, to: read(rest.to) }) < 0.01);
        assert.ok(_getStep({ from: inCradle, to: target }) > 40, where);
        assert.ok(_getStep({ from: inCradle, to: source }) > 40, where);
      }
      assert.ok(_getStep({ from: read(land), to: target }) < 0.01, where);
      assert.ok(_getStep({ from: read(land - 0.5), to: target }) > 0.1, where);
    });
  });
});

test("a dense part never crosses more than a short stretch in two frames", () => {
  const states = _listStates({ frames: [24, 150], input: allRepaired });
  DENSE_CUES.forEach(({ rest }, index) => {
    const [source, target] = states.map(({ parts }) => {
      return parts[index];
    });
    if (!rest) {
      assert.ok(Math.abs(target.left - source.left) <= 125, `${index + 1}`);
      return;
    }
    const inCradle = listParts(
      drawMaterial({ frame: rest.from, input: allRepaired }),
    )[index];
    [source, target].forEach((end) => {
      assert.ok(Math.abs(inCradle.left - end.left) <= 125, `${index + 1}`);
    });
  });
});

test("a dense part goes no farther than the zones lie apart", () => {
  [
    { input: dense, longest: 150 },
    { input: allResidue, longest: 120 },
    { input: allRecycled, longest: 240 },
  ].forEach(({ input, longest }) => {
    const [first, last] = _listStates({ frames: [24, 150], input });
    const ways = first.parts.map(({ left }, index) => {
      return Math.abs(last.parts[index].left - left);
    });
    assert.ok(Math.max(...ways) <= longest + 0.01, `${longest}: ${ways}`);
  });
});

test("no part jumps into its place with its last step", () => {
  MOVE_THEMES.concat("avandar").forEach((themeName) => {
    DENSE_CUES.forEach(({ lift, rest, land }, index) => {
      const from = rest?.to ?? lift;
      const path = getQuarterFrames({ from, to: land }).map((frame) => {
        const shot = { frame, input: allRepaired, themeName };
        return listParts(drawMaterial(shot))[index];
      });
      const steps = path.slice(1).map((part, step) => {
        return _getStep({ from: path[step], to: part });
      });
      const last = steps[steps.length - 1];
      const longest = Math.max(...steps.slice(0, -1));
      const where = `${themeName} part ${index + 1}: ${last} after ${longest}`;
      assert.ok(last <= 1.5 * longest, where);
    });
  });
});
