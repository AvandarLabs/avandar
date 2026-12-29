import assert from "node:assert/strict";
import test from "node:test";
import {
  getPaintedInkFromMarkup,
  isOverlapping,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { drawService, getServiceInk, SERVICE_INPUTS } from "./serviceStage";

/** The largest letters and the widest lines, where things come closest. */
const LINE_THEMES = [
  "classic",
  "avandar",
  "heavy-lines",
  "thickest-lines",
  "wildest-lines",
];

type Thing =
  | "old"
  | "new"
  | "neighbor"
  | "wall"
  | "latch"
  | "tray"
  | "body"
  | "arm";

/** What a piece of ink belongs to. */
function _getThing({ data }: Ink): Thing | undefined {
  const names: Array<[string, Thing]> = [
    ["data-worker-body", "body"],
    ["data-service-arm", "arm"],
    ["data-case-wall", "wall"],
    ["data-service-latch", "latch"],
    ["data-retained-tray", "tray"],
  ];
  return (
    names.find(([name]) => {
      return data[name] !== undefined;
    })?.[1] ?? (data["data-service-part"] as Thing | undefined)
  );
}

/** Pairs that never touch, and those that do so only while one is held. */
const APART: Array<[Thing, Thing]> = [
  ["old", "new"],
  ["old", "neighbor"],
  ["old", "wall"],
  ["old", "latch"],
  ["old", "tray"],
  ["old", "body"],
  ["new", "neighbor"],
  ["new", "wall"],
  ["new", "tray"],
  ["new", "body"],
  ["body", "wall"],
  ["body", "latch"],
  ["body", "neighbor"],
  ["body", "tray"],
  ["arm", "wall"],
  ["arm", "neighbor"],
  ["arm", "tray"],
];

const { noGuide: _noGuide, ...MOVES } = SERVICE_INPUTS;

Object.entries(MOVES).forEach(([name, input]) => {
  test(`nothing that moves runs into anything: ${name}`, () => {
    LINE_THEMES.forEach((themeName) => {
      getQuarterFrames({ from: 30, to: 146 }).forEach((frame) => {
        const ink = getPaintedInkFromMarkup(
          drawService({ input, frame, themeName }),
        );
        const getThings = (thing: Thing): Ink[] => {
          return ink.filter((piece) => {
            return _getThing(piece) === thing;
          });
        };
        const clashes = APART.flatMap(([one, other]) => {
          const others = getThings(other);
          return getThings(one).some((piece) => {
            return others.some((obstacle) => {
              return isOverlapping(piece, obstacle);
            });
          })
            ? [`${one} / ${other}`]
            : [];
        });
        assert.deepEqual(clashes, [], `${name} ${themeName} f${frame}`);
      });
    });
  });
});

test("no leaf of the latch slides into an arm that reaches through", () => {
  LINE_THEMES.concat("slow-tempo", "reversing-travel").forEach((themeName) => {
    (["default", "fourLast"] as const).forEach((name) => {
      const isStruck = ({
        frame,
        side,
      }: Readonly<{ frame: number; side: string }>): boolean => {
        const shot = { input: SERVICE_INPUTS[name], frame, themeName };
        const leaves = getServiceInk({ ...shot, name: "data-service-latch" });
        return getServiceInk({
          ...shot,
          name: "data-service-arm",
          value: side,
        }).some((piece) => {
          return leaves.some((leaf) => {
            return isOverlapping(piece, leaf);
          });
        });
      };
      getQuarterFrames({ from: 62, to: 90 }).forEach((frame) => {
        assert.ok(
          !isStruck({ frame, side: "left" }),
          `${themeName} ${name} f${frame}`,
        );
      });
      getQuarterFrames({ from: 97, to: 146 }).forEach((frame) => {
        assert.ok(
          !isStruck({ frame, side: "right" }),
          `${themeName} ${name} f${frame}`,
        );
      });
    });
  });
});
