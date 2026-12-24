import assert from "node:assert/strict";
import test from "node:test";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  getTokensFromMarkup,
  GRID_INPUT_NAMES,
  GRID_INPUTS,
  gridStage,
  type Token,
} from "./gridStage";
import { getTokenRadius, listCoveredWords } from "./listCoveredWords";

const { draw, getTheme, timingThemes } = gridStage;

/** One theme for every way tokens can set out and travel. */
const travelThemes = timingThemes.filter((name, index) => {
  const read = (themeName: string): string => {
    const { travel, staggerScale } = getTheme(themeName).semantic.motion;
    return JSON.stringify([travel, staggerScale]);
  };
  return timingThemes.map(read).indexOf(read(name)) === index;
});

type Step = { frame: number; x: number; y: number };

/** Every token on every quarter frame up to the last landing. */
function _getTokensByFrame({
  name,
  themeName,
}: Readonly<{ name: keyof typeof GRID_INPUTS; themeName: string }>): Array<{
  frame: number;
  tokens: Token[];
}> {
  const input = GRID_INPUTS[name];
  const to = 77 + 4 * (input.points.length - 1);
  return getQuarterFrames({ from: 47, to }).map((frame) => {
    const markup = draw({ frame, input, themeName });
    return { frame, tokens: getTokensFromMarkup(markup) };
  });
}

/** The way of one token up to the frame it lands on. */
function _getPath({
  drawn,
  id,
  landing,
}: Readonly<{
  drawn: ReturnType<typeof _getTokensByFrame>;
  id: string;
  landing: number;
}>): Step[] {
  return drawn.flatMap(({ frame, tokens }) => {
    const token = tokens.find((other) => {
      return other.id === id;
    });
    return token && frame <= landing ? [{ frame, x: token.x, y: token.y }] : [];
  });
}

/** How far a token gets with each quarter frame of its path. */
function _getStepLengths(path: readonly Step[]): number[] {
  return path.slice(1).map(({ x, y }, index) => {
    return Math.hypot(x - path[index].x, y - path[index].y);
  });
}

(["default", "dense", "spread"] as const).forEach((name) => {
  test(`tokens leave their true place and land on their frame: ${name}`, () => {
    const { points } = GRID_INPUTS[name];
    travelThemes.forEach((themeName) => {
      const drawn = _getTokensByFrame({ name, themeName });
      points.forEach(({ id, x, y }, index) => {
        const where = `${themeName} ${index}`;
        const landing = 77 + 4 * index;
        const path = _getPath({ drawn, id, landing });
        const source = { x: 48 + x * 3.3, y: 164 + y * 3.3 };
        assert.deepEqual(path[0], { frame: 47, ...source }, where);
        assert.equal(path.at(-1)!.frame, landing, where);
        const lengths = _getStepLengths(path);
        const first = lengths.findIndex((length) => {
          return length > 0;
        });
        const leaving = path[first + 1].frame;
        assert.ok(leaving >= 48 && leaving <= 76.25, `${where} ${leaving}`);
        // It never stands still on the way, and does not leap to its place.
        assert.ok(Math.min(...lengths.slice(first)) > 0, where);
        const [before, atEnd] = lengths.slice(-2);
        assert.ok(atEnd <= 1.5 * before + 0.5, `${where} ${atEnd}`);
      });
    });
  });
});

GRID_INPUT_NAMES.forEach((name) => {
  test(`tokens on their way pass no word and no seated token: ${name}`, () => {
    const input = GRID_INPUTS[name];
    const last = 77 + 4 * (input.points.length - 1);
    ["classic", "inter-studio", "classic-type-96-spaced-0.4"].forEach(
      (themeName) => {
        const quarters = getQuarterFrames({ from: 47, to: last + 1 });
        const frames = quarters.filter((frame) => {
          return themeName === "classic" || Number.isInteger(frame);
        });
        frames.forEach((frame) => {
          const where = `${themeName} ${name} f${frame}`;
          const markup = draw({ frame, input, themeName });
          assert.deepEqual(listCoveredWords(markup), [], where);
          const radius = getTokenRadius(markup);
          const seated = getTokensFromMarkup(markup).filter((token) => {
            const index = input.points.findIndex(({ id }) => {
              return id === token.id;
            });
            return frame >= 77 + 4 * index;
          });
          const moving = getTokensFromMarkup(markup).filter((token) => {
            return !seated.includes(token);
          });
          seated.forEach((seat) => {
            moving.forEach((token) => {
              const distance = Math.hypot(seat.x - token.x, seat.y - token.y);
              // In a full box the next token takes the place of the last.
              const isReplacing = seat.cell === token.cell;
              assert.ok(
                distance > 2 * radius || isReplacing,
                `${where} ${seat.id} ${token.id}`,
              );
            });
          });
        });
      },
    );
  });
});
