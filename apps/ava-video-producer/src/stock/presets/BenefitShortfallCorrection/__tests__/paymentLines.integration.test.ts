/** However thick a theme draws, the parts of a payment stay apart. */
import assert from "node:assert/strict";
import test from "node:test";
import {
  isOverlapping,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getSegmentsFromPath } from "../../PrivateCaseConversation/__tests__/getSegmentsFromPath";
import { getInkByData, INPUTS, readFrame } from "./paymentStage";

const LINE_THEMES = [
  "classic",
  "heavy-lines",
  "wildest-lines",
  "thickest-lines",
];
/** What stands around the units of a payment. */
const PARTS = [
  "data-receiving-tray",
  "data-stated-slot",
  "data-gap-brace",
  "data-correction-envelope",
];
/** The size of a unit. */
const UNIT_RADIUS = 18;
/** The frames a hand is out on, whichever unit is the first one. */
const HAND_FRAMES = Array.from({ length: 46 }, (_, index) => {
  return 66 + index;
});

/** How close the painted edge of a hand comes to a point. */
function _getCupDistance({
  markup,
  x,
  y,
}: Readonly<{ markup: string; x: number; y: number }>): number {
  const [, hand] = markup.split("data-correction-hand=");
  const width = Number(hand.match(/stroke-width="([\d.]+)"/)![1]);
  const curve = getSegmentsFromPath(hand.match(/ d="([^"]+)"/)![1]).find(
    ({ isStraight }) => {
      return !isStraight;
    },
  )!;
  const [start, pull, end] = curve.points;
  const distances = Array.from({ length: 41 }, (_, step) => {
    const t = step / 40;
    const [a, b, c] = [(1 - t) ** 2, 2 * t * (1 - t), t ** 2];
    return Math.hypot(
      a * start.x + b * pull.x + c * end.x - x,
      a * start.y + b * pull.y + c * end.y - y,
    );
  });
  return Math.min(...distances) - width / 2;
}

function _assertPartsApart({
  ink,
  message,
}: Readonly<{ ink: readonly Ink[]; message: string }>): void {
  const parts = PARTS.map((name) => {
    return getInkByData({ ink, name });
  });
  parts.forEach((part, index) => {
    assert.ok(part.length > 0, `${message}: no ${PARTS[index]}`);
    const isTouching = part.some((one) => {
      return parts
        .slice(index + 1)
        .flat()
        .some((other) => {
          return isOverlapping(one, other);
        });
    });
    assert.ok(!isTouching, `${message}: ${PARTS[index]}`);
  });
}

LINE_THEMES.forEach((themeName) => {
  test(`tray, wells, brace and envelope never touch under ${themeName}`, () => {
    (["default", "packed"] as const).forEach((name) => {
      [60, 150].forEach((frame) => {
        const input = INPUTS[name];
        readFrame({ frame, input, themeName }).payments.forEach(({ ink }) => {
          _assertPartsApart({ ink, message: `${name} f${frame}` });
        });
      });
    });
  });

  test(`a hand passes the wells beside its own under ${themeName}`, () => {
    HAND_FRAMES.forEach((frame) => {
      const input = INPUTS.packed;
      const { payments } = readFrame({ frame, input, themeName });
      payments.forEach(({ hand, ink }, row) => {
        const own = String(input.payments[row].receivedUnits);
        const others = getInkByData({ ink, name: "data-stated-slot" }).filter(
          ({ data }) => {
            return data["data-stated-slot"] !== own;
          },
        );
        assert.ok(others.length > 0);
        hand.forEach((part) => {
          others.forEach((well) => {
            assert.ok(!isOverlapping(part, well), `f${frame}`);
          });
        });
      });
    });
  });
});

["classic", "heavy-lines", "thickest-lines"].forEach((themeName) => {
  test(`a hand goes all the way around its unit under ${themeName}`, () => {
    const { markup, payments } = readFrame({
      frame: 98,
      input: INPUTS.default,
      themeName,
    });
    const { x, y } = payments[0].wells[3];
    const distance = _getCupDistance({ markup, x, y });
    assert.ok(distance >= UNIT_RADIUS, `${distance}`);
  });
});

LINE_THEMES.forEach((themeName) => {
  test(`a hand never covers the unit it brings under ${themeName}`, () => {
    (["default", "packed"] as const).forEach((name) => {
      const carrying = Array.from({ length: 46 }, (_, index) => {
        return 66 + index;
      }).flatMap((frame) => {
        const { payments } = readFrame({
          frame,
          input: INPUTS[name],
          themeName,
        });
        return payments.map((payment) => {
          return { ...payment, frame };
        });
      });
      const covered = carrying.flatMap(({ frame, ink, hand, wells }) => {
        const units = wells.flatMap(({ token }) => {
          return token ? token.ink : [];
        });
        return hand.some((part) => {
          return units.some((unit) => {
            return (
              ink.indexOf(part) > ink.indexOf(unit) && isOverlapping(part, unit)
            );
          });
        })
          ? [frame]
          : [];
      });
      assert.ok(
        carrying.some(({ hand }) => {
          return hand.length > 0;
        }),
        "no hand",
      );
      assert.deepEqual(covered, [], name);
    });
  });
});

test("the trays are drawn in the theme's finest line", () => {
  const [usual, heavy] = ["classic", "heavy-lines"].map((themeName) => {
    const { ink } = readFrame({ frame: 0, input: INPUTS.default, themeName });
    const [{ top, bottom }] = getInkByData({
      ink,
      name: "data-receiving-tray",
    }).filter((part) => {
      return part.right - part.left > 200;
    });
    return bottom - top;
  });
  assert.equal(usual, 1);
  assert.equal(heavy, 3);
});
