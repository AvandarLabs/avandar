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
  return !/line-height|font-step|muted|tracking/.test(name);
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

/** One unit on one frame of its way. */
type Step = {
  frame: number;
  /** How far it is from where it ends up. */
  distance: number;
  /** Whether the frame already counts it as being in its well. */
  isCounted: boolean;
};
type Way = { kind: string; steps: Step[] };

const WAYS = new Map<string, Way[]>();

/** Every unit from its cue to the final hold, as one input shows them. */
function _getWays({
  name,
  themeName,
}: Readonly<{ name: InputName; themeName: string }>): Way[] {
  const frames = Array.from({ length: 77 }, (_, index) => {
    const frame = 36 + index;
    const drawn = readFrame({ frame, input: INPUTS[name], themeName });
    const wells = drawn.payments.flatMap(prop("wells"));
    return { frame, wells, isReceiptCounted: drawn.totals[1] !== undefined };
  });
  const { wells: settled } = frames[frames.length - 1];
  return settled.flatMap(({ token: last }, unit) => {
    if (!last) {
      return [];
    }
    const steps = frames.flatMap(({ frame, wells, isReceiptCounted }) => {
      const { token, isMissing } = wells[unit];
      return token
        ? [
            {
              frame,
              // The envelope hides the lower edge at first.
              distance: Math.abs(token.box.top - last.box.top),
              isCounted: isReceiptCounted && !isMissing,
            },
          ]
        : [];
    });
    return [{ kind: last.kind, steps }];
  });
}

/** The same, drawn once for all the rules that follow a unit on its way. */
function _getCachedWays(
  drawing: Readonly<{ name: InputName; themeName: string }>,
): Way[] {
  const key = `${drawing.name} ${drawing.themeName}`;
  const ways = WAYS.get(key) ?? _getWays(drawing);
  WAYS.set(key, ways);
  return ways;
}

/** One pixel of the finished video, in canvas units. */
const PIXEL = 960 / 1280;

/** Checks that a unit is on the move until the frame it is counted on. */
function _assertCountedOnArrival({
  way: { kind, steps },
  message,
}: Readonly<{ way: Way; message: string }>): void {
  const landing = steps.findIndex(({ distance }) => {
    return distance < 1e-6;
  });
  const { frame, isCounted } = steps[landing];
  const place = `${message}: ${kind} at f${frame}`;
  assert.ok(isCounted, `${place} is in, but does not count yet`);
  assert.ok(!steps[landing - 1].isCounted, `${place} counts too early`);
  // Creeping in would look settled while the mark is still there.
  const average = steps[0].distance / landing;
  const lastStep = steps[landing - 1].distance;
  const least = Math.max(PIXEL, 0.75 * average);
  assert.ok(lastStep >= least, `${place} only moves ${lastStep} of ${least}`);
}

CUE_THEMES.forEach((themeName) => {
  test(`no unit waits on its way into its well under ${themeName}`, () => {
    (["default", "packed"] as const).forEach((name) => {
      const ways = _getCachedWays({ name, themeName });
      assert.ok(ways.length >= 4);
      ways.forEach(({ steps }) => {
        steps.slice(1).forEach(({ frame, distance }, index) => {
          const before = steps[index].distance;
          const hasMoved = distance < before || before < 1e-6;
          assert.ok(hasMoved, `${name} f${frame}`);
        });
      });
    });
  });

  (["original", "correction"] as const).forEach((kind) => {
    test(`each ${kind} unit moves until the frame it is counted on under ${themeName}`, () => {
      (["default", "packed"] as const).forEach((name) => {
        const ways = _getCachedWays({ name, themeName }).filter((way) => {
          return way.kind === kind;
        });
        assert.ok(ways.length > 0, `${name}: no units`);
        ways.forEach((way) => {
          _assertCountedOnArrival({ way, message: name });
        });
      });
    });
  });
});

test("the theme's curve still shapes a unit's way into its well", () => {
  // One curve sets out slowly, and the other one fast.
  const [slow, fast] = ["classic", "reversing-travel"].map((themeName) => {
    const way = _getCachedWays({ name: "default", themeName }).find(
      ({ kind }) => {
        return kind === "correction";
      },
    )!;
    const early = way.steps.find(({ frame }) => {
      return frame === 74;
    })!;
    return early.distance;
  });
  assert.ok(slow - fast > 2 * PIXEL, `${slow} against ${fast}`);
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
