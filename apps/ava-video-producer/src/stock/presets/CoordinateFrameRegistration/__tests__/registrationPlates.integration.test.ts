import assert from "node:assert/strict";
import test from "node:test";
import {
  isInside,
  isOverlapping,
  type Box,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  getInks,
  getMarkBoxes,
  getPoints,
  getTaggedTexts,
  GRID_BOXES,
  makeCrowds,
  REGISTRATION_INPUTS,
  registrationStage,
} from "./registrationStage";

const { draw } = registrationStage;

/** The marks of a grid whose number stands beside them. */
function _getPlates(markup: string): Ink[] {
  return getInks({ markup, name: "data-key-plate" });
}

test("a number beside its mark covers no mark, no number and no leader", () => {
  (
    ["changed", "closeTogether", "crowdedCorner", "allOnOneSpot"] as const
  ).forEach((name) => {
    const input = REGISTRATION_INPUTS[name];
    ["classic", "avandar", "thickest-lines"].forEach((themeName) => {
      const markup = draw({ input, frame: 110, themeName });
      const plates = _getPlates(markup);
      const where = `${name} ${themeName}`;
      assert.ok(plates.length > 0, where);
      const marks = [
        ...getInks({ markup, name: "data-source-mark" }),
        ...getInks({ markup, name: "data-target-mark" }),
      ];
      plates.forEach((plate, index) => {
        plates.slice(index + 1).forEach((other) => {
          assert.ok(!isOverlapping(plate, other), `${where} two plates`);
        });
        marks.forEach((mark) => {
          assert.ok(!isOverlapping(plate, mark), `${where} plate on a mark`);
        });
        const isHome = Object.values(GRID_BOXES).some((box) => {
          return isInside(plate, box);
        });
        assert.ok(isHome, `${where} ${JSON.stringify(plate)}`);
      });
    });
  });
});

/** The room between a plate and a round or a slanted mark. */
function _getRoom({
  plate,
  mark,
  grid,
}: Readonly<{ plate: Box; mark: Box; grid: keyof typeof GRID_BOXES }>): number {
  const x = (mark.left + mark.right) / 2;
  const y = (mark.top + mark.bottom) / 2;
  const reach = (mark.right - mark.left) / 2;
  const across = Math.max(0, plate.left - x, x - plate.right);
  const down = Math.max(0, plate.top - y, y - plate.bottom);
  return grid === "target"
    ? (across + down - reach) / Math.SQRT2
    : Math.hypot(across, down) - reach;
}

test("numbers keep apart in any crowd, also at an edge and in a corner", () => {
  makeCrowds(250).forEach((input) => {
    const markup = draw({ input, frame: 110 });
    const where = JSON.stringify(getPoints({ input, grid: "source" }));
    const plates = _getPlates(markup);
    (["source", "target"] as const).forEach((grid) => {
      const labels = getTaggedTexts({ markup, name: `data-${grid}-key` });
      assert.equal(labels.length, input.landmarks.length, where);
      labels.forEach((label, index) => {
        labels.slice(index + 1).forEach((other) => {
          const [across, down] = [label.x - other.x, label.y - other.y];
          assert.ok(
            Math.abs(across) >= 10 || Math.abs(down) >= 12,
            `${where} ${label.label} and ${other.label} in ${grid}`,
          );
        });
      });
      getMarkBoxes({ markup, grid }).forEach((mark) => {
        plates.forEach((plate) => {
          assert.ok(_getRoom({ plate, mark, grid }) >= 0.5, where);
        });
      });
    });
    plates.forEach((plate, index) => {
      assert.ok(
        Object.values(GRID_BOXES).some((box) => {
          return isInside(plate, box);
        }),
        `${where} leaves the grid`,
      );
      plates.slice(index + 1).forEach((other) => {
        const isApart =
          plate.right <= other.left + 1e-6 ||
          other.right <= plate.left + 1e-6 ||
          plate.bottom <= other.top + 1e-6 ||
          other.bottom <= plate.top + 1e-6;
        assert.ok(isApart, `${where} two numbers on one spot`);
      });
    });
  });
});

test("the line to a number never runs over a mark", () => {
  const input = REGISTRATION_INPUTS.crowdedCorner;
  const markup = draw({ input, frame: 110 });
  (["source", "target"] as const).forEach((grid, index) => {
    const marks = [...markup.matchAll(new RegExp(`data-${grid}-mark="`, "g"))];
    const leaders = [...markup.matchAll(/data-key-leader=""/g)].slice(
      index * 3,
      index * 3 + 3,
    );
    assert.equal(leaders.length, 3, grid);
    assert.ok(leaders[2].index < marks[0].index, grid);
  });
});

test("a mark never covers one that was found before it", () => {
  const input = REGISTRATION_INPUTS.closeTogether;
  (["source", "target"] as const).forEach((grid) => {
    const markup = draw({ input, frame: 110 });
    const painted = [
      ...markup.matchAll(new RegExp(`data-${grid}-mark="([^"]*)"`, "g")),
    ].map(([, place]) => {
      return place;
    });
    const found = input.landmarks.map(({ x, y }) => {
      const { scaleX, scaleY, offsetX, offsetY } = input.transform;
      return grid === "source"
        ? `${x},${y}`
        : `${x * scaleX + offsetX},${y * scaleY + offsetY}`;
    });
    // The last one painted is on top.
    assert.deepEqual(painted, found.reverse());
  });
});

test("marks beside each other can be told apart", () => {
  (["closeTogether", "crowdedCorner"] as const).forEach((name) => {
    const input = REGISTRATION_INPUTS[name];
    const markup = draw({ input, frame: 110 });
    (["source", "target"] as const).forEach((grid) => {
      const spots = new Set(
        getPoints({ input, grid }).map(({ x, y }) => {
          return `${x} ${y}`;
        }),
      );
      const marks = new Set(
        getInks({ markup, name: `data-${grid}-mark` }).map(({ data }) => {
          return data[`data-${grid}-mark`];
        }),
      );
      assert.equal(marks.size, spots.size, `${name} ${grid}`);
    });
  });
});
