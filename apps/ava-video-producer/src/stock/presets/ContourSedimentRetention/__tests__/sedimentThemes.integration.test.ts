/** The order of events and their stillness hold however a theme moves. */
import assert from "node:assert/strict";
import test from "node:test";
import { prop, propEq } from "@avandar/utils";
import {
  assertCauseBeforeAmount,
  getSedimentCuesFromClip,
} from "./sedimentCues";
import {
  getFrames,
  getSedimentFacts,
  getTheme,
  INPUTS,
  THEME_NAMES,
  type SedimentFacts,
} from "./sedimentStage";

const LOOP_FRAMES = 180;
/** Reading time every theme must leave on the finished picture. */
const HOLD_FRAMES = 12;

const MOTION_THEMES = THEME_NAMES.filter((name) => {
  return /classic|tempo|stagger|reversing|overshooting|loop-fade|everything/u.test(
    name,
  );
});

/** What a frame shows apart from its number, for comparing two frames. */
function _getPicture({ drawn }: SedimentFacts): string {
  return JSON.stringify(drawn);
}

function _assertStill({
  clip,
  context,
}: Readonly<{ clip: readonly SedimentFacts[]; context: string }>): void {
  const rest = _getPicture(clip[clip.length - 1]);
  clip.forEach((facts) => {
    assert.equal(
      _getPicture(facts),
      rest,
      `${context}: not still at f${facts.frame}`,
    );
  });
}

function _assertStewardInView({
  clip,
  context,
}: Readonly<{ clip: readonly SedimentFacts[]; context: string }>): void {
  clip.forEach(({ frame, steward }) => {
    assert.ok(
      steward.length > 0 && steward.every(propEq("opacity", 1)),
      `${context}: the steward is not in full view at f${frame}`,
    );
  });
}

MOTION_THEMES.forEach((themeName) => {
  test(`cause comes before effect and the end is held: ${themeName}`, () => {
    const { loopFade } = getTheme(themeName).semantic.motion;
    const fadeStart = LOOP_FRAMES - loopFade.graphic;
    ["default", "stone-bund-0-false", "vegetated-strip-8-true"].forEach(
      (name) => {
        const input = INPUTS[name];
        const context = `${name} under ${themeName}`;
        const clip = getFrames({ from: 0, to: fadeStart }).map((frame) => {
          return getSedimentFacts({ frame, input, themeName });
        });
        const cues = getSedimentCuesFromClip({ clip, input });
        assertCauseBeforeAmount({ cues, input, context });
        const { seated, moving, balance, cleared, settled } = cues;
        assert.ok(seated !== undefined && moving !== undefined, context);
        assert.ok(balance !== undefined, `${context}: no balance`);
        assert.ok(seated < moving, `${context}: ${seated}, ${moving}`);
        assert.ok(
          balance >= Math.max(cleared ?? 0, settled ?? 0),
          `${context}: balance first`,
        );
        assert.ok(
          balance + HOLD_FRAMES <= fadeStart,
          `${context}: balance at f${balance}, fade at f${fadeStart}`,
        );
        _assertStewardInView({ clip: clip.slice(0, seated + 1), context });
        _assertStewardInView({ clip: clip.slice(balance), context });
        _assertStill({ clip: clip.slice(balance), context });
      },
    );
  });
});

[
  "classic",
  "slow-tempo",
  "reversing-travel",
  "overshooting-travel",
  "slowest-everything",
].forEach((themeName) => {
  test(`nothing runs backward or past its place, quarter frames: ${themeName}`, () => {
    ["default", "stone-bund-0-false"].forEach((name) => {
      const input = INPUTS[name];
      const clip = getFrames({ from: 26, to: 146, step: 0.25 }).map((frame) => {
        return getSedimentFacts({ frame, input, themeName });
      });
      const rest = clip[clip.length - 1];
      clip.slice(1).forEach((facts, index) => {
        const before = clip[index];
        const context = `${name} f${facts.frame}`;
        const getEdges = ({ treatment, sediment }: SedimentFacts) => {
          return [
            treatment.left,
            Math.max(...sediment.map(prop("right"))),
            Math.min(...sediment.map(prop("left"))),
          ];
        };
        getEdges(facts).forEach((edge, edgeIndex) => {
          assert.ok(
            edge >= getEdges(before)[edgeIndex] - 1e-9,
            `${context}: edge ${edgeIndex} runs back to ${edge}`,
          );
          assert.ok(
            edge <= getEdges(rest)[edgeIndex] + 1e-9,
            `${context}: edge ${edgeIndex} passes its place at ${edge}`,
          );
        });
      });
    });
  });
});
