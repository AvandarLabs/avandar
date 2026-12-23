/** The order of events and their stillness hold however a theme moves. */
import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { assertClearSediment } from "./assertClearSediment";
import { assertStewardInView } from "./assertStewardInView";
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
  return /classic|tempo|stagger|reversing|overshooting|loop-fade|everything|widest-(default|strokes)/u.test(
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
        clip.forEach((facts) => {
          const at = `${context} f${facts.frame}`;
          assertStewardInView({ facts, context: at });
          assertClearSediment({ facts, context: at });
        });
        _assertStill({ clip: clip.slice(balance), context });
      },
    );
  });
});

test("the theme's tempo sets the pace of the whole clip", () => {
  const input = INPUTS.default;
  const [fast, normal, slow] = ["fast-tempo", "classic", "slow-tempo"].map(
    (themeName) => {
      const clip = getFrames({ from: 0, to: 150 }).map((frame) => {
        return getSedimentFacts({ frame, input, themeName });
      });
      return getSedimentCuesFromClip({ clip, input });
    },
  );
  (["seated", "settled", "arrow", "cleared", "balance"] as const).forEach(
    (cue) => {
      const frames = [fast[cue], normal[cue], slow[cue]].map(Number);
      assert.ok(
        frames[0] < frames[1] && frames[1] < frames[2],
        `${cue} at ${frames}`,
      );
    },
  );
});

[
  "classic",
  "slow-tempo",
  "reversing-travel",
  "overshooting-travel",
  "slowest-everything",
  "live-tempo-0.5",
  "live-tempo-100",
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
