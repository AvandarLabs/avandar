/** No theme can change the order of the transfer or cut its reading hold. */
import assert from "node:assert/strict";
import test from "node:test";
import { getTransferSceneFromFrame } from "../getTransferSceneFromFrame";
import { getTransferScheduleFromMotion } from "../getTransferScheduleFromMotion";
import { inputSchema } from "../PortableWorkTransfer.schema";
import {
  drawTransfer,
  getMotionFromThemeName,
  getQuarterFrames,
  INPUTS,
  THEME_SOURCES,
} from "./transferStage";
import type { TransferScene } from "../getTransferSceneFromFrame";
import type { InputName } from "./transferStage";
import { prop } from "@avandar/utils";

const THEME_NAMES = Object.keys(THEME_SOURCES);
const SCENE_INPUTS: InputName[] = ["dense", "dense-awaiting", "one"];
/** Reading time the finished picture keeps before the loop fade. */
const HOLD = 12;

function _getScenes({
  themeName,
  name,
}: Readonly<{ themeName: string; name: InputName }>): TransferScene[] {
  const motion = getMotionFromThemeName(themeName);
  const input = inputSchema.parse(INPUTS[name]);
  return getQuarterFrames({ from: 0, to: 180 }).map((frame) => {
    return getTransferSceneFromFrame({ frame, input, motion });
  });
}

/** Values only rise, and stay in the range they are allowed. */
function _assertNeverFalls({
  values,
  range: [least, most],
  label,
}: Readonly<{
  values: readonly number[];
  range: readonly [number, number];
  label: string;
}>): void {
  values.forEach((value, index) => {
    assert.ok(value >= least && value <= most, `${label}: ${value}`);
    assert.ok(
      index === 0 || value >= values[index - 1],
      `${label} runs back at f${index / 4}`,
    );
  });
}

/** Every artifact's packing or unloading only advances, and finishes. */
function _assertCopiesAdvance({
  scenes,
  stage,
  end,
}: Readonly<{
  scenes: readonly TransferScene[];
  stage: "packing" | "unloading";
  end: 0 | 1;
}>): void {
  scenes[0].copies.forEach(({ artifact }, index) => {
    const values = scenes.map(({ copies }) => {
      return copies[index][stage];
    });
    _assertNeverFalls({
      values,
      range: [0, 1],
      label: `${artifact.id} ${stage}`,
    });
    assert.equal(values[values.length - 1], end, `${artifact.id} ${stage}`);
  });
}

/** One frame keeps every effect behind its cause and the hand on its copy. */
function _assertSceneInOrder({
  scene: { folioX, coverage, copies, hand },
  label,
}: Readonly<{ scene: TransferScene; label: string }>): void {
  const isTravelling = folioX > 300 && folioX < 492;
  assert.ok(!isTravelling || coverage === 1, `${label}: open on its way`);
  const moving = copies.filter(({ packing, unloading }) => {
    return packing > 0 && unloading < 1 && packing + unloading !== 1;
  });
  assert.ok(moving.length <= 1, `${label}: two copies move at once`);
  copies.forEach((copy) => {
    assert.ok(coverage === 0 || copy.packing === 1, `${label}: unpacked`);
    assert.ok(coverage === 0 || copy.unloading === 0, `${label}: early`);
    if (hand.contactId === copy.artifact.id) {
      assert.equal(hand.x, copy.x + 120, label);
      assert.equal(hand.y, copy.y, label);
    }
  });
}

test("the steps keep their cues under classic", () => {
  assert.deepEqual(
    getTransferScheduleFromMotion(getMotionFromThemeName("classic")),
    {
      pack: { from: 32, to: 75 },
      close: { from: 76, to: 84 },
      travel: { from: 85, to: 108 },
      open: { from: 114, to: 123 },
      unload: { from: 124, to: 144 },
      release: { from: 145, to: 147 },
    },
  );
});

THEME_NAMES.forEach((themeName) => {
  test(`every step waits for the last and the end holds under ${themeName}`, () => {
    const motion = getMotionFromThemeName(themeName);
    const { pack, close, travel, open, unload, release } =
      getTransferScheduleFromMotion(motion);
    const cues = [pack, close, travel, open, unload, release].flatMap(
      ({ from, to }) => {
        return [from, to];
      },
    );
    cues.forEach((cue, index) => {
      assert.ok(index === 0 || cue >= cues[index - 1], cues.join(" "));
    });
    const loopFade = 180 - motion.loopFade.graphic;
    assert.ok(release.to + HOLD <= loopFade, `${release.to} of ${loopFade}`);
  });
});

THEME_NAMES.forEach((themeName) => {
  test(`nothing runs back, past its place or ahead of its cause under ${themeName}`, () => {
    SCENE_INPUTS.forEach((name) => {
      const scenes = _getScenes({ themeName, name });
      const isAccepted = INPUTS[name].transferState === "accepted";
      _assertNeverFalls({
        values: scenes.map(prop("folioX")),
        range: [300, 492],
        label: "folio",
      });
      _assertCopiesAdvance({ scenes, stage: "packing", end: 1 });
      _assertCopiesAdvance({
        scenes,
        stage: "unloading",
        end: isAccepted ? 1 : 0,
      });
      scenes.forEach((scene, index) => {
        _assertSceneInOrder({ scene, label: `${name} f${index / 4}` });
      });
    });
  });
});

THEME_NAMES.forEach((themeName) => {
  test(`every move lands on its last frame, not before, under ${themeName}`, () => {
    const motion = getMotionFromThemeName(themeName);
    const { pack, close, travel, open, unload } =
      getTransferScheduleFromMotion(motion);
    assert.ok(travel.to <= 113, `in Tool B at f${travel.to}`);
    const input = inputSchema.parse(INPUTS.dense);
    const lastId = input.artifacts.at(-1)!.id;
    const at = (frame: number) => {
      const scene = getTransferSceneFromFrame({ frame, input, motion });
      return { ...scene, last: scene.copies.at(-1)! };
    };
    assert.ok(at(pack.to - 0.05).last.packing < 1);
    assert.equal(at(pack.to).last.packing, 1);
    assert.ok(at(close.to - 0.05).coverage < 1);
    assert.equal(at(close.to).coverage, 1);
    assert.ok(at(travel.to - 0.05).folioX < 492);
    assert.equal(at(travel.to).folioX, 492);
    assert.ok(at(open.to - 0.05).coverage > 0);
    assert.equal(at(open.to).coverage, 0);
    assert.ok(at(unload.to - 0.05).last.unloading < 1);
    assert.equal(at(unload.to).last.unloading, 1);
    [pack.to, unload.to].forEach((landing) => {
      assert.equal(at(landing).hand.contactId, lastId, `f${landing}`);
      assert.equal(at(landing + 0.05).hand.contactId, undefined);
    });
  });
});

THEME_NAMES.forEach((themeName) => {
  test(`the finished picture stays still until the loop fade under ${themeName}`, () => {
    const motion = getMotionFromThemeName(themeName);
    const { release } = getTransferScheduleFromMotion(motion);
    const last = 180 - motion.loopFade.graphic - 1;
    (["default", "dense-awaiting"] as const).forEach((name) => {
      const input = INPUTS[name];
      const finished = drawTransfer({ frame: release.to, input, themeName });
      [release.to + 0.25, release.to + 6, last].forEach((frame) => {
        assert.equal(
          drawTransfer({ frame, input, themeName }),
          finished,
          `${name} f${frame}`,
        );
      });
    });
  });
});
