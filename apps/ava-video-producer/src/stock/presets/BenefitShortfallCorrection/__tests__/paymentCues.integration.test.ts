/** Units and the hand can be seen from their cues on, and not before. */
import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { getUnion } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  INPUTS,
  isInWell,
  readFrame,
  themeNames,
  type DrawnWell,
  type InputName,
} from "./paymentStage";

/** The least of a unit that can be told from an empty well. */
const VISIBLE = { opacity: 0.15, height: 4 };
const NAMES = ["default", "packed", "loose"] as const satisfies InputName[];
/** Themes that change when or how anything moves, or how thick it is. */
const CUE_THEMES = themeNames.filter((name) => {
  return !/line-height|font-step|muted/.test(name);
});

type Unit = NonNullable<DrawnWell["token"]>;

/** Every unit of one kind that has any paint on a frame. */
function _getUnits({
  frame,
  kind,
  ...drawing
}: Readonly<{
  frame: number;
  kind: "original" | "correction";
  name: InputName;
  themeName: string;
}>): Unit[] {
  const { name, themeName } = drawing;
  return readFrame({ frame, input: INPUTS[name], themeName })
    .payments.flatMap(prop("wells"))
    .map(prop("token"))
    .filter((token): token is Unit => {
      return token?.kind === kind;
    });
}

function _assertVisible({
  unit,
  message,
}: Readonly<{ unit: Unit; message: string }>): void {
  const { top, bottom } = getUnion(unit.ink)!;
  const opacity = Math.max(...unit.ink.map(prop("opacity")));
  assert.ok(opacity >= VISIBLE.opacity, `${message}: opacity ${opacity}`);
  assert.ok(bottom - top >= VISIBLE.height, `${message}: ${bottom - top} high`);
}

CUE_THEMES.forEach((themeName) => {
  test(`units received first can be seen from f36 on under ${themeName}`, () => {
    NAMES.forEach((name) => {
      const drawing = { name, themeName, kind: "original" as const };
      assert.deepEqual(_getUnits({ ...drawing, frame: 35 }), []);
      const units = _getUnits({ ...drawing, frame: 36 });
      const received = INPUTS[name].payments.reduce((total, payment) => {
        return total + payment.receivedUnits;
      }, 0);
      assert.equal(units.length, received, `${name}: units at f36`);
      units.forEach((unit) => {
        _assertVisible({ unit, message: `${name} f36` });
      });
    });
  });

  test(`the first correction unit comes out of its envelope at f66 under ${themeName}`, () => {
    NAMES.forEach((name) => {
      const drawing = { name, themeName, kind: "correction" as const };
      assert.deepEqual(_getUnits({ ...drawing, frame: 65 }), []);
      const [unit] = _getUnits({ ...drawing, frame: 66 });
      assert.ok(unit, `${name}: no unit at f66`);
      _assertVisible({ unit, message: `${name} f66` });
      const [later] = _getUnits({ ...drawing, frame: 70 });
      const message = `${name}: still at f70`;
      assert.ok(later.box.top < unit.box.top, message);
    });
  });
});

/** Where every unit is on each frame from its cue until it is in its well. */
function _getWays({
  name,
  themeName,
}: Readonly<{ name: InputName; themeName: string }>): Array<
  Array<{ frame: number; distance: number }>
> {
  const frames = Array.from({ length: 77 }, (_, index) => {
    const frame = 36 + index;
    const drawn = readFrame({ frame, input: INPUTS[name], themeName });
    return { frame, wells: drawn.payments.flatMap(prop("wells")) };
  });
  return frames[0].wells.map((_, unit) => {
    const way = frames.flatMap(({ frame, wells }) => {
      const { token, y } = wells[unit];
      const middle = token && (token.box.top + token.box.bottom) / 2;
      return middle === undefined
        ? []
        : [{ frame, distance: Math.abs(middle - y) }];
    });
    const landing = way.findIndex(({ distance }) => {
      return distance < 1e-6;
    });
    return way.slice(0, landing + 1);
  });
}

CUE_THEMES.filter((name) => {
  // The middle of a hand-drawn well is not where its unit lands.
  return !/lines/.test(name);
}).forEach((themeName) => {
  test(`no unit waits on its way into its well under ${themeName}`, () => {
    (["default", "packed"] as const).forEach((name) => {
      const ways = _getWays({ name, themeName }).filter(({ length }) => {
        return length > 0;
      });
      assert.ok(ways.length >= 4);
      ways.forEach((way) => {
        way.slice(1).forEach(({ frame, distance }, index) => {
          assert.ok(distance < way[index].distance, `${name} f${frame}`);
        });
      });
    });
  });
});

test("units received first fade in for as long as the theme reveals things", () => {
  const [quick, usual, slow] = ["reveal-in-2", "classic", "reveal-in-60"].map(
    (themeName) => {
      return getQuarterFrames({ from: 36, to: 66 }).find((frame) => {
        const units = _getUnits({
          name: "default",
          themeName,
          kind: "original",
          frame,
        });
        return units.every(({ ink }) => {
          return Math.max(...ink.map(prop("opacity"))) === 1;
        });
      });
    },
  );
  // They are whole when they land, however slow that is.
  assert.deepEqual([quick, usual, slow], [37, 47, 60]);
});

/** How many frames the first hand is still there after its unit is in. */
function _getWithdrawal(themeName: string): number {
  const frames = getQuarterFrames({ from: 90, to: 112 }).map((frame) => {
    const [payment] = readFrame({
      frame,
      input: INPUTS.default,
      themeName,
    }).payments;
    return { frame, ...payment };
  });
  const landing = frames.find(({ wells }) => {
    return isInWell(wells[3]);
  })!;
  const gone = frames.find(({ frame, hand }) => {
    return frame > landing.frame && hand.length === 0;
  })!;
  assert.ok(landing.hand.length > 0, "the hand lets go too early");
  return gone.frame - landing.frame;
}

test("the hand goes back as fast as the theme lets things depart", () => {
  const [atOnce, quick, usual, slow] = [
    "depart-in-0",
    "depart-in-2",
    "classic",
    "depart-in-60",
  ].map(_getWithdrawal);
  // It drops out of sight behind the envelope shortly before it is back.
  assert.ok(atOnce <= 1, `${atOnce}`);
  assert.ok(quick > atOnce && quick <= 2, `${quick}`);
  assert.ok(usual > 4 && usual <= 8, `${usual}`);
  assert.ok(slow > usual && slow <= 13, `${slow}`);
});
