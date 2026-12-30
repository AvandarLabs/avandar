/** That parcels, carriers and equipment stand where they are held. */
import assert from "node:assert/strict";
import test from "node:test";
import {
  getDistance,
  getOverlap,
  getUnion,
  isInside,
  isOverlapping,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { PLACED_CASES } from "./cargoCases";
import { INPUTS } from "./cargoInputs";
import {
  getFrames,
  getInkByData,
  getNumberBoxes,
  readFrame,
  type CargoFrame,
} from "./cargoStage";

/** The line everything stands and rolls on. */
const GROUND_Y = 380;
/** The least room between two parcels. */
const PARCEL_GAP = 4;
/** How far a parcel may sink into the line it stands on or hangs from. */
const SEAT_DEPTH = { classic: 0.01, themed: 4.2 };

/** Every frame of both transfers, and some of everything around them. */
const FRAMES = [
  ...getFrames({ from: 12, to: 32, step: 10 }),
  ...getFrames({ from: 33, to: 63 }),
  ...getFrames({ from: 66, to: 84, step: 3 }),
  ...getFrames({ from: 85, to: 118 }),
  ...getFrames({ from: 121, to: 141, step: 2 }),
  150,
];

function _assertNumbersReadable({
  drawn,
  at,
}: Readonly<{ drawn: CargoFrame; at: string }>): void {
  const { markup, parcels } = drawn;
  getNumberBoxes(drawn).forEach((number, index) => {
    const { box, id } = parcels[index];
    assert.ok(isInside(number, box), `number of ${id} leaves its box ${at}`);
  });
  // Later paint covers earlier paint. Parcels are the last thing drawn.
  const firstParcel = markup.indexOf("data-parcel=");
  ["data-mechanism=", "data-carrier=", "data-stop-mark="].forEach((name) => {
    const last = markup.lastIndexOf(name);
    assert.ok(last < firstParcel, `${name} is painted over a parcel ${at}`);
  });
}

function _assertParcelsApart({
  drawn: { parcels },
  at,
}: Readonly<{ drawn: CargoFrame; at: string }>): void {
  parcels.slice(1).forEach((parcel, index) => {
    const left = parcels[index];
    const gap = parcel.box.left - left.box.right;
    assert.ok(
      gap >= PARCEL_GAP - 1e-6,
      `${gap} between ${left.id} and ${parcel.id} ${at}`,
    );
  });
}

/** Equipment holds a parcel by its upper or its lower edge. */
function _assertEquipmentClear({
  drawn: { parcels, equipment },
  most,
  at,
}: Readonly<{ drawn: CargoFrame; most: number; at: string }>): void {
  parcels.forEach(({ id, box }) => {
    equipment.forEach((part) => {
      const covered = getOverlap(part, box);
      const depth = covered ? covered.bottom - covered.top : 0;
      const width = covered ? covered.right - covered.left : 0;
      assert.ok(
        Math.min(depth, width) <= most,
        `equipment crosses parcel ${id} by ${depth} ${at}`,
      );
    });
  });
}

PLACED_CASES.forEach(({ name, themeName, input }) => {
  test(`every number can be read and every parcel stands free: ${name}`, () => {
    const isClassic = themeName === "classic";
    const most = isClassic ? SEAT_DEPTH.classic : SEAT_DEPTH.themed;
    FRAMES.forEach((frame) => {
      const at = `on f${frame}`;
      const drawn = readFrame({ frame, themeName, input });
      _assertNumbersReadable({ drawn, at });
      _assertParcelsApart({ drawn, at });
      _assertEquipmentClear({ drawn, most, at });
    });
  });
});

const CARTS = [
  {
    input: INPUTS.changed,
    name: "changed",
    rolls: [
      [43, 53],
      [95, 105],
    ],
  },
  { input: INPUTS.default, name: "default", rolls: [[95, 105]] },
  { input: INPUTS["full load"], name: "full load", rolls: [[95, 105]] },
  {
    input: INPUTS["road carriers, no labels"],
    name: "road carriers",
    rolls: [[43, 53]],
  },
];

CARTS.forEach(({ input, name, rolls }) => {
  test(`the cart rolls with the whole load on its deck: ${name}`, () => {
    rolls.forEach(([from, to]) => {
      getFrames({ from, to, step: 0.25 }).forEach((frame) => {
        const at = `on f${frame}`;
        const { equipment, parcels } = readFrame({ frame, input });
        const [wheels, deck] = ["data-cart-wheel", "data-cart-deck"].map(
          (part) => {
            return getInkByData({ ink: equipment, name: part });
          },
        );
        assert.ok(wheels.length >= 2, `no wheels ${at}`);
        assert.ok(
          Math.abs(getUnion(wheels)!.bottom - GROUND_Y) <= 1,
          `the wheels are at ${getUnion(wheels)!.bottom} ${at}`,
        );
        const top = getUnion(deck)!;
        parcels.forEach(({ id, owner, box }) => {
          assert.equal(owner, "transfer", at);
          assert.ok(
            Math.abs(box.bottom - top.top) <= 1,
            `parcel ${id} is not on the deck ${at}`,
          );
          assert.ok(box.left >= top.left && box.right <= top.right, at);
        });
      });
    });
  });
});

["thinnest-lines", "classic", "avandar", "thickest-lines"].forEach(
  (themeName) => {
    test(`the load stands right on the deck of the cart: ${themeName}`, () => {
      const input = INPUTS["full load"];
      getFrames({ from: 90, to: 110, step: 0.5 }).forEach((frame) => {
        const { equipment, parcels } = readFrame({ frame, themeName, input });
        const deck = getInkByData({ ink: equipment, name: "data-cart-deck" });
        const { top } = getUnion(deck)!;
        parcels
          .filter(({ owner }) => {
            return owner === "transfer";
          })
          .forEach(({ id, box }) => {
            const gap = top - box.bottom;
            assert.ok(Math.abs(gap) < 0.01, `${gap} under ${id} on f${frame}`);
          });
      });
    });
  },
);

const HOISTS = Object.entries(INPUTS).filter(([, { transferMethod }]) => {
  return transferMethod === "hoist-and-cart";
});

HOISTS.forEach(([name, input]) => {
  test(`each parcel hangs from its own line, once: ${name}`, () => {
    getFrames({ from: 38, to: 57 }).forEach((frame) => {
      const at = `on f${frame}`;
      const { equipment, parcels } = readFrame({ frame, input });
      parcels.forEach(({ id, x, box }) => {
        const line = getUnion(
          getInkByData({ ink: equipment, name: "data-hoist-line", value: id }),
        );
        assert.ok(line, `parcel ${id} has no line ${at}`);
        const middle = (line.left + line.right) / 2;
        assert.ok(Math.abs(middle - x) <= 0.01, `line of ${id} is aside ${at}`);
        assert.ok(Math.abs(line.bottom - box.top) <= 1, `line of ${id} ${at}`);
        parcels.forEach((other) => {
          assert.ok(!isOverlapping(line, other.box), `line of ${id} ${at}`);
        });
      });
    });
    // The second boundary has no dock, so it gets the cart.
    getFrames({ from: 85, to: 117 }).forEach((frame) => {
      const { markup } = readFrame({ frame, input });
      assert.ok(!markup.includes('data-mechanism="hoist"'), `f${frame}`);
    });
  });
});

Object.entries(INPUTS)
  .filter(([, { transferMethod }]) => {
    return transferMethod === "handcart";
  })
  .forEach(([name, input]) => {
    test(`no hoist without its method: ${name}`, () => {
      getFrames({ from: 32, to: 118 }).forEach((frame) => {
        const { markup } = readFrame({ frame, input });
        assert.ok(!markup.includes('data-mechanism="hoist"'), `f${frame}`);
      });
    });
  });

test("the load stands on the decks, away from cabins and cabs", () => {
  Object.entries(INPUTS).forEach(([name, input]) => {
    [12, 73, 129, 150].forEach((frame) => {
      const drawn = readFrame({ frame, input });
      const carrier = drawn.carriers.find(({ id }) => {
        return id === drawn.parcels[0].owner;
      })!;
      const own = getInkByData({
        ink: drawn.ink,
        name: "data-carrier",
        value: carrier.id,
      });
      drawn.parcels.forEach(({ id, box }) => {
        assert.ok(isInside({ ...box, top: 319 }, carrier.box), `${name} ${id}`);
        own
          .filter(({ bottom }) => {
            // Whatever rises over the deck: a cabin, a cab or a handlebar.
            return bottom < box.bottom - 1;
          })
          .forEach((part) => {
            const gap = getDistance(part, box);
            assert.ok(
              gap >= 4,
              `${name}: parcel ${id} is ${gap} off on f${frame}`,
            );
          });
      });
    });
  });
});

test("road carriers stand on the road", () => {
  const { carriers } = readFrame({
    frame: 12,
    input: INPUTS["road carriers, no labels"],
  });
  carriers.forEach(({ id, box }) => {
    assert.ok(Math.abs(box.bottom - GROUND_Y) <= 1, `${id} at ${box.bottom}`);
  });
});
