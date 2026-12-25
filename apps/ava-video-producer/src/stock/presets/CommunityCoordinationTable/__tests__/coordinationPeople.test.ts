import assert from "node:assert/strict";
import test from "node:test";
import {
  getDistance,
  getUnion,
  isOverlapping,
  type Box,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  CONTACT_FRAME,
  COORDINATION_INPUTS,
  COORDINATION_STAGE,
} from "./coordinationStage";
import { drawAction, type DrawnAction } from "./drawAction";
import {
  getInkOf,
  getMove,
  getStretchesOnPaths,
  readCoordinationFrame,
  type Point,
} from "./readCoordinationFrame";

const { draw } = COORDINATION_STAGE;

/** The table's near edge, where both people stand. */
const TABLE_BOTTOM = 490;

test("the handler walks along the near edge without a jump", () => {
  COORDINATION_INPUTS.forEach(({ id, input }) => {
    const drawn = drawAction(input);
    drawn.forEach(({ frame, people }) => {
      assert.equal(people.length, 2, `${id} f${frame}`);
      people.forEach(({ x, y }) => {
        // The feet stand below the edge and the head above it.
        assert.ok(y < TABLE_BOTTOM && y + 25 > TABLE_BOTTOM, `${id} f${frame}`);
        assert.ok(x > 330 && x < 630, `${id} f${frame}`);
      });
      assert.ok(people[1].x - people[0].x >= 24, `${id} f${frame}: apart`);
    });
    const handler = drawn.map(({ people }) => {
      return people[1];
    });
    assert.equal(
      new Set(
        handler.map(({ y }) => {
          return y;
        }),
      ).size,
      1,
      `${id}: the handler stays at the edge`,
    );
    _assertNoJump({ points: handler, most: 6, at: id });
  });
});

/** What one person covers, with the arm, the rod and both of its ends. */
function _getPersonBoxes({
  drawn: { ink, markup },
  person,
  part,
}: Readonly<{ drawn: DrawnAction; person: Point; part: string }>): Box[] {
  // A leaning rod is far from most of the box around it.
  const rod = getStretchesOnPaths({ markup, name: `data-${part}-rod` });
  const others = ink.filter(({ data, left, right, top }) => {
    const names = Object.keys(data);
    const isOwnPart = names.some((name) => {
      return name.startsWith(`data-${part}-`) && !name.endsWith("-rod");
    });
    // A glyph has no names, but it is all within reach of its shoulder.
    const isGlyph =
      names.length === 0 &&
      top > person.y - 20 &&
      left > person.x - 11 &&
      right < person.x + 23;
    return isOwnPart || isGlyph;
  });
  return [...rod, ...others];
}

[undefined, "wildest-lines"].forEach((themeName) => {
  test(`the two people never touch each other or what the other one holds under ${themeName ?? "classic"}`, () => {
    COORDINATION_INPUTS.filter(({ id }) => {
      return !themeName || ["dense", "corner-0.15-0.85"].includes(id);
    }).forEach(({ id, input }) => {
      drawAction(input, themeName).forEach((drawn) => {
        const { frame, people } = drawn;
        const [near, far] = ["community", "team"].map((part, index) => {
          return _getPersonBoxes({ drawn, part, person: people[index] });
        });
        assert.ok(near.length > 8 && far.length > 8, `${id} f${frame}`);
        near.forEach((part) => {
          far.forEach((other) => {
            assert.ok(
              !isOverlapping(part, other),
              `${id} f${frame}: ${JSON.stringify([part, other])}`,
            );
          });
        });
      });
    });
  });
});

test("the hand holds the marker from the lift to the contact", () => {
  COORDINATION_INPUTS.forEach(({ id, input }) => {
    const { index } = getMove(input);
    drawAction(input)
      .filter(({ frame }) => {
        return frame >= 48 && frame <= CONTACT_FRAME;
      })
      .forEach(({ frame, markers, ink }) => {
        const hand = getUnion(getInkOf(ink, "data-team-hand"));
        assert.ok(hand);
        const gap = getDistance(hand, markers[index].box);
        assert.ok(gap <= 2, `${id} f${frame}: ${gap}`);
      });
  });
});

/** Checks that a track has no jump: no step far above the one before it. */
function _assertNoJump({
  points,
  most,
  at,
}: Readonly<{ points: readonly Point[]; most: number; at: string }>): void {
  points.slice(1).forEach(({ x, y }, index) => {
    const step = Math.hypot(x - points[index].x, y - points[index].y);
    assert.ok(step <= most, `${at} step ${index}: ${step}`);
  });
}

test("the carried marker sets off and lands without a jump", () => {
  COORDINATION_INPUTS.forEach(({ id, input }) => {
    const { index } = getMove(input);
    const points = drawAction(input).map(({ markers }) => {
      return markers[index];
    });
    _assertNoJump({ points, most: 8, at: id });
    const steps = points.slice(1).map(({ x, y }, step) => {
      return Math.hypot(x - points[step].x, y - points[step].y);
    });
    const [before, last] = steps
      .filter((step) => {
        return step > 0;
      })
      .slice(-2);
    assert.ok(last <= before * 1.5 + 1e-9, `${id}: ${last} after ${before}`);
  });
});

test("the representative's pointer touches the card of the chosen request", () => {
  COORDINATION_INPUTS.forEach(({ id, input }) => {
    const { team } = getMove(input);
    const { ink } = readCoordinationFrame(draw({ input, frame: 33 }));
    const card = getUnion(
      ink.filter(({ data }) => {
        return data["data-request-card"] === team.agreedPlaceId;
      }),
    );
    const tip = getUnion(getInkOf(ink, "data-community-hand"));
    assert.ok(card && tip, id);
    assert.ok(getDistance(tip, card) <= 1, `${id}: ${getDistance(tip, card)}`);
    [28, 48, 150].forEach((frame) => {
      const { communityHand } = readCoordinationFrame(draw({ input, frame }));
      assert.ok(
        Math.hypot(
          communityHand.x - (tip.left + tip.right) / 2,
          communityHand.y - (tip.top + tip.bottom) / 2,
        ) > 4,
        `${id} f${frame}: the pointer is back`,
      );
    });
  });
});
