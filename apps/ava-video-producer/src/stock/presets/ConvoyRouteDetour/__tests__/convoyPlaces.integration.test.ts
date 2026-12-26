import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { getLetterBoxFromDrawnText } from "../../PrivateCaseConversation/__tests__/getLetterBoxFromDrawnText";
import {
  getDistance,
  getPaintedInkFromMarkup,
  isOverlapping,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { CONVOY_INPUTS, convoyStage, PAINT_THEMES } from "./convoyStage";

const { draw } = convoyStage;
const VEHICLES = ["truck", "cargo-bike"] as const;

test("the parked vehicle touches neither the gate nor its keeper", () => {
  const { stationary: _stationary, ...journeys } = CONVOY_INPUTS;
  VEHICLES.forEach((vehicle) => {
    Object.entries(journeys).forEach(([name, input]) => {
      PAINT_THEMES.forEach((themeName) => {
        const ink = getPaintedInkFromMarkup(
          draw({ frame: 150, input: { ...input, vehicle }, themeName }),
        );
        const [parked, gate] = ["data-vehicle", "data-gate"].map((part) => {
          return ink.filter(({ data }) => {
            return data[part] !== undefined;
          });
        });
        assert.ok(parked.length > 0 && gate.length > 0);
        parked.forEach((part) => {
          gate.forEach((other) => {
            const gap = getDistance(part, other);
            assert.ok(gap >= 4, `${name} ${vehicle} ${themeName}: ${gap}`);
          });
        });
      });
    });
  });
});

test("pins and legend count the places in the order of the journey", () => {
  [28, 85, 150].forEach((frame) => {
    const { texts } = getDrawnStockPaintFromMarkup(
      draw({ frame, input: CONVOY_INPUTS.default }),
    );
    const getAt = (y: number) => {
      return texts
        .filter((text) => {
          return Math.abs(text.y - y) < 0.5;
        })
        .sort((first, second) => {
          return first.x - second.x;
        })
        .map(({ text }) => {
          return text;
        });
    };
    assert.deepEqual(getAt(95), [
      "1",
      "Example depot",
      "2",
      "Route choice",
      "3",
      "Willow reception",
    ]);
    assert.deepEqual(getAt(364), ["1", "2", "3"]);
  });
});

test("each number in the legend stands on the line of its name", () => {
  PAINT_THEMES.forEach((themeName) => {
    const { texts } = getDrawnStockPaintFromMarkup(
      draw({ frame: 150, input: CONVOY_INPUTS.default, themeName }),
    );
    const { depotLabel, junctionLabel, destinationLabel } =
      CONVOY_INPUTS.default.locations;
    [depotLabel, junctionLabel, destinationLabel].forEach((label, index) => {
      const name = texts.find(propEq("label", label));
      assert.ok(name, `${themeName}: ${label}`);
      assert.ok(
        texts.some(({ text, x, y }) => {
          return (
            text === String(index + 1) &&
            x < name.x &&
            Math.abs(y - name.y) < 0.01
          );
        }),
        `${themeName}: ${index + 1} beside ${label}`,
      );
    });
  });
});

test("the closure is the same on every frame after the opening", () => {
  const getClosure = (frame: number) => {
    const markup = draw({ frame, input: CONVOY_INPUTS.default });
    const start = markup.indexOf('data-obstruction="bridge-closure"');
    return markup.slice(start, markup.indexOf("</g>", start));
  };
  const closure = getClosure(28);
  Array.from({ length: 140 }, (_, index) => {
    return 28 + index;
  }).forEach((frame) => {
    assert.equal(getClosure(frame), closure, `f${frame}`);
  });
});

test("words run into nothing under any theme", () => {
  ["default", "cargoBike", "dense", "crossing", "mirrored", "falling"].forEach(
    (name) => {
      const input = CONVOY_INPUTS[name as keyof typeof CONVOY_INPUTS];
      PAINT_THEMES.forEach((themeName) => {
        [28, 60, 150].forEach((frame) => {
          const markup = draw({ frame, input, themeName });
          const letters = getDrawnStockPaintFromMarkup(markup)
            .texts.map(getLetterBoxFromDrawnText)
            .filter(({ left, right }) => {
              return right > left;
            });
          const ink = getPaintedInkFromMarkup(markup).filter(({ data }) => {
            // A road's box covers far more than its line.
            return data["data-road"] === undefined;
          });
          letters.forEach((box, index) => {
            const where = `${name} ${themeName} f${frame} ${JSON.stringify(box)}`;
            [...letters.slice(index + 1), ...ink].forEach((other) => {
              assert.ok(
                !isOverlapping(box, other),
                `${where} / ${JSON.stringify(other)}`,
              );
            });
          });
        });
      });
    },
  );
});
