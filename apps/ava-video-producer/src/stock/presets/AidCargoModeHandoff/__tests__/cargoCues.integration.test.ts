/** When everything happens, from the parked load to the stop at the mark. */
import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { INPUTS } from "./cargoInputs";
import {
  getFrames,
  getInkByData,
  getLoopFadeStart,
  readFrame,
  type CargoFrame,
  type DrawnCarrier,
  type DrawnParcel,
} from "./cargoStage";
import {
  DRIVES,
  getStrongest,
  SEAT_Y,
  TIMED_CASES,
  TRANSFERS,
  VISIBLE,
  type TimedCase,
} from "./cargoTimes";

/** Everything stands from here to the end of the loop on every theme. */
const LATEST_ARRIVAL = 140;

function _getPlaces(
  items: ReadonlyArray<DrawnCarrier | DrawnParcel>,
): Array<{ id: string; x: number; y: number }> {
  return items.map(({ id, x, y }) => {
    return { id, x, y };
  });
}

/** Which carrier holds the whole load once everything has been set down. */
function _assertAllOn({
  drawn,
  id,
  at,
}: Readonly<{ drawn: CargoFrame; id: string; at: string }>): void {
  drawn.parcels.forEach((parcel) => {
    assert.equal(parcel.owner, id, `parcel ${parcel.id} ${at}`);
    assert.equal(parcel.y, SEAT_Y, `parcel ${parcel.id} is off its deck ${at}`);
  });
}

/** Everything is there and stands still before the first transfer. */
function _assertParked({ themeName, input }: Readonly<TimedCase>): void {
  const read = (frame: number): CargoFrame => {
    return readFrame({ frame, themeName, input });
  };
  const parked = read(12);
  assert.equal(parked.carriers.length, input.carriers.length);
  [12, 12.25, 16, 20, 24, 28, 31, 32].forEach((frame) => {
    const drawn = read(frame);
    _assertAllOn({ drawn, id: input.carriers[0].id, at: `on f${frame}` });
    assert.deepEqual(
      _getPlaces([...drawn.carriers, ...drawn.parcels]),
      _getPlaces([...parked.carriers, ...parked.parcels]),
      `something moves on f${frame}`,
    );
    assert.equal(getStrongest(drawn), 0, `equipment on f${frame}`);
    input.carriers.forEach(({ id }) => {
      const own = getInkByData({
        ink: drawn.ink,
        name: "data-carrier",
        value: id,
      });
      const strongest = Math.max(0, ...own.map(prop("opacity")));
      assert.ok(strongest >= VISIBLE, `${id} is not there on f${frame}`);
    });
  });
}

/** Equipment shows on its cue and is gone when the transfer is over. */
function _assertEquipmentOnCue({
  themeName,
  input,
}: Readonly<TimedCase>): void {
  const read = (frame: number): CargoFrame => {
    return readFrame({ frame, themeName, input });
  };
  TRANSFERS.slice(0, input.carriers.length - 1).forEach(({ from, to }) => {
    [from - 1, from - 0.5, from - 0.25, to + 0.5, to + 1].forEach((frame) => {
      assert.equal(getStrongest(read(frame)), 0, `equipment on f${frame}`);
    });
    const strongest = getStrongest(read(from));
    assert.ok(strongest >= VISIBLE, `f${from} shows ${strongest} of it`);
  });
  const [, second] = TRANSFERS;
  if (input.carriers.length === 2) {
    getFrames({ from: second.from, to: 150, step: 5 }).forEach((frame) => {
      assert.equal(getStrongest(read(frame)), 0, `equipment on f${frame}`);
    });
  }
}

/** No carrier moves during a transfer, and the next one leaves right after. */
function _assertDepartures({ themeName, input }: Readonly<TimedCase>): void {
  const read = (frame: number): CargoFrame => {
    return readFrame({ frame, themeName, input });
  };
  DRIVES.slice(0, input.carriers.length - 1).forEach(({ from }, index) => {
    const { id } = input.carriers[index + 1];
    const seated = read(from - 1);
    _assertAllOn({ drawn: seated, id, at: `on f${from - 1}` });
    assert.deepEqual(
      _getPlaces(seated.carriers),
      _getPlaces(read(TRANSFERS[index].from).carriers),
      "a carrier moved during the transfer",
    );
    const [before, after] = [seated, read(from)].map(({ carriers }) => {
      return carriers[index + 1].x;
    });
    assert.ok(after > before, `${id} does not leave on f${from}`);
  });
}

/** The mark says on every frame whether the last carrier stands there. */
function _assertArrival({ themeName, input }: Readonly<TimedCase>): void {
  const numDrives = input.carriers.length - 1;
  const fade = getLoopFadeStart(themeName);
  const latest = numDrives === 1 ? 84 : LATEST_ARRIVAL;
  const settled = Math.min(latest, fade - 12);
  const hold = readFrame({ frame: settled, themeName, input });
  _assertAllOn({ drawn: hold, id: input.carriers.at(-1)!.id, at: "at rest" });
  [settled + 1, settled + 6, settled + 12, fade - 1, 165]
    .filter((frame) => {
      return frame < fade;
    })
    .forEach((frame) => {
      const { markup } = readFrame({ frame, themeName, input });
      assert.equal(markup, hold.markup, `f${frame} still changes`);
    });
  const stop = hold.carriers[numDrives].x;
  getFrames({ from: settled - 24, to: settled + 1, step: 0.5 }).forEach(
    (frame) => {
      const { ink, carriers } = readFrame({ frame, themeName, input });
      const isThere = Math.abs(carriers[numDrives].x - stop) < 1e-6;
      const marks = getInkByData({ ink, name: "data-stop-mark" });
      assert.ok(marks.length > 0, `no mark to stop at on f${frame}`);
      marks.forEach(({ data }) => {
        const expected = isThere ? "reached" : "ahead";
        assert.equal(data["data-stop-mark"], expected, `f${frame}`);
      });
    },
  );
}

TIMED_CASES.forEach((timed) => {
  const { name } = timed;
  test(`everything is parked from f12 to f32: ${name}`, () => {
    _assertParked(timed);
  });
  test(`equipment is there for the transfers and only then: ${name}`, () => {
    _assertEquipmentOnCue(timed);
  });
  test(`a carrier only leaves with its whole load on it: ${name}`, () => {
    _assertDepartures(timed);
  });
  test(`the last carrier stops at its mark and stays there: ${name}`, () => {
    _assertArrival(timed);
  });
});

/** Themes whose moves take exactly the frames the clip was planned with. */
const UNHURRIED = [
  "classic",
  "slow-tempo",
  "tempo-0.5",
  "tempo-0",
  "reversing-travel",
  "overshooting-travel",
  "anticipating-travel",
];

type Poses = { ys: number[]; xs: number[]; carriers: number[] };

/** Reads where the parcels and carriers of the default input are. */
function _getPoses({
  themeName,
  frame,
}: Readonly<{ themeName: string; frame: number }>): Poses {
  const drawn = readFrame({ frame, themeName, input: INPUTS.default });
  return {
    ys: drawn.parcels.map(prop("y")),
    xs: drawn.parcels.map(prop("x")),
    carriers: drawn.carriers.map(prop("x")),
  };
}

UNHURRIED.forEach((themeName) => {
  const read = (frame: number): Poses => {
    return _getPoses({ themeName, frame });
  };

  test(`every step takes its own frames: ${themeName}`, () => {
    const [lifted] = read(42).ys;
    assert.ok(lifted < SEAT_Y - 40, `${lifted} is not in the air`);
    assert.deepEqual(read(42).ys, [lifted, lifted]);
    assert.deepEqual(read(53).ys, [lifted, lifted]);
    assert.deepEqual(read(42).xs, read(32).xs, "lifted straight up");
    assert.deepEqual(read(53).xs, read(62).xs, "set down straight");

    const [low] = read(94).ys;
    assert.ok(low > SEAT_Y + 20, `${low} is not down on the cart`);
    getFrames({ from: 94, to: 105, step: 0.25 }).forEach((frame) => {
      assert.deepEqual(read(frame).ys, [low, low], `f${frame}`);
    });
    assert.deepEqual(read(94).xs, read(84).xs, "loaded straight down");
    assert.deepEqual(read(105).xs, read(117).xs, "lifted straight up");

    [84, 140].forEach((frame, index) => {
      const [before, at, after] = [-1, 0, 1].map((offset) => {
        return read(frame + offset).carriers[index + 1];
      });
      assert.ok(before < at, `f${frame - 1} has already arrived`);
      assert.equal(at, after, `f${frame} has not arrived`);
    });
  });

  test(`no parcel jumps to where it is going: ${themeName}`, () => {
    [
      { from: 36, to: 41, away: 42 },
      { from: 55, to: 58, away: 53 },
      { from: 89, to: 92, away: 94 },
      { from: 107, to: 112, away: 105 },
    ].forEach(({ from, to, away }) => {
      const [end] = read(away).ys;
      const isOnTheWay = getFrames({ from, to }).some((frame) => {
        return read(frame).ys.every((y) => {
          return Math.min(Math.abs(y - SEAT_Y), Math.abs(y - end)) > 4;
        });
      });
      assert.ok(isOnTheWay, `no parcel is on its way from f${from} to f${to}`);
    });
  });
});

test("a theme's stagger sets apart what hangs on lines of its own", () => {
  const getSpread = (
    options: Readonly<{ themeName: string; frame: number }>,
  ): number => {
    const { themeName, frame } = options;
    const { parcels } = readFrame({
      frame,
      themeName,
      input: INPUTS["full load"],
    });
    const heights = parcels.map(prop("y"));
    return Math.max(...heights) - Math.min(...heights);
  };
  const frames = getFrames({ from: 36, to: 42, step: 0.5 });
  const widest = (themeName: string): number => {
    return Math.max(
      ...frames.map((frame) => {
        return getSpread({ themeName, frame });
      }),
    );
  };
  assert.equal(widest("together-stagger"), 0);
  assert.ok(widest("classic") > 4, `${widest("classic")}`);
  assert.ok(widest("wide-stagger") >= widest("classic"));
  // The cart has one deck, so its load stays level whatever the theme says.
  getFrames({ from: 85, to: 117 }).forEach((frame) => {
    assert.equal(
      getSpread({ themeName: "wide-stagger", frame }),
      0,
      `f${frame}`,
    );
  });
});
