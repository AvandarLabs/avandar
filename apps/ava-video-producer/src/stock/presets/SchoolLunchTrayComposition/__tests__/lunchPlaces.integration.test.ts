import assert from "node:assert/strict";
import test from "node:test";
import { toRgba } from "@mantine/core";
import { listFaintWords } from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { getPaintedContrast } from "../../PrivateCaseConversation/__tests__/getPaintedContrast";
import {
  getDistance,
  getPaintedInkFromMarkup,
  getUnion,
  isInside,
  isOverlapping,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  drawLunch,
  getMarkedInk,
  getPaintThemesForInput,
  getSlotInk,
  listSlots,
  LUNCH_INPUT_NAMES,
  LUNCH_INPUTS,
  lunchStage,
} from "./lunchStage";

const { getTheme, paintThemes } = lunchStage;
const { default: usual, changed, dense, longNames } = LUNCH_INPUTS;
const STAGE = { left: 0, top: 0, right: 960, bottom: 600 };

/** The color of a slot, which a theme may let the ground shine through. */
function _getSurface({
  ground,
  surface,
}: Readonly<{ ground: string; surface: string }>): string {
  const [card, behind] = [toRgba(surface), toRgba(ground)];
  const channels = (["r", "g", "b"] as const).map((channel) => {
    const mixed = card.a * card[channel] + (1 - card.a) * behind[channel];
    return Math.round(mixed).toString(16).padStart(2, "0");
  });
  return `#${channels.join("")}`;
}

test("everything painted is on the stage", () => {
  LUNCH_INPUT_NAMES.forEach((name) => {
    getPaintThemesForInput(name).forEach((themeName) => {
      [14, 37, 48, 84, 150].forEach((frame) => {
        const input = LUNCH_INPUTS[name];
        const markup = drawLunch({ frame, input, themeName });
        getPaintedInkFromMarkup(markup).forEach((box) => {
          assert.ok(isInside(box, STAGE), `${themeName} ${name} f${frame}`);
        });
      });
    });
  });
});

test("spoons and food touch no other food, learner, tray or name", () => {
  ["classic", "thickest-lines"].forEach((themeName) => {
    [longNames, dense].forEach((input) => {
      getQuarterFrames({ from: 36, to: 96 }).forEach((frame) => {
        const markup = drawLunch({ frame, input, themeName });
        const ink = getPaintedInkFromMarkup(markup);
        const words = getWordsFromMarkup(markup);
        const moving = ink.filter(({ data }) => {
          const index = input.plannedComponents.findIndex(({ id }) => {
            return id === data["data-compartment"];
          });
          return (
            data["data-serving-utensil"] !== undefined ||
            (data["data-served-component"] !== undefined &&
              frame < 48 + 12 * index)
          );
        });
        const others = ink.filter(({ data }) => {
          return (
            data["data-served-component"] !== undefined ||
            data["data-learner-figure"] !== undefined ||
            data["data-tray"] !== undefined
          );
        });
        moving.forEach((part) => {
          const { data } = part;
          const [learnerId, componentId] = [
            data["data-tray-for"],
            data["data-compartment"],
          ];
          const where = `${themeName} f${frame} ${learnerId} ${componentId}`;
          words.forEach((word) => {
            assert.ok(!isOverlapping(part, word), `${where} ${word.label}`);
          });
          others.forEach((other) => {
            const isOwnTray = other.data["data-tray-for"] === learnerId;
            const isOwn =
              isOwnTray &&
              (other.data["data-compartment"] === componentId ||
                other.data["data-tray"] !== undefined);
            assert.ok(isOwn || !isOverlapping(part, other), where);
          });
        });
      });
    });
  });
});

test("the spoon is behind the food it brings", () => {
  getQuarterFrames({ from: 36, to: 90 }).forEach((frame) => {
    const markup = drawLunch({ frame });
    listSlots(usual).forEach(({ learnerId, componentId }) => {
      const ink = getPaintedInkFromMarkup(markup).filter(({ data }) => {
        return (
          data["data-tray-for"] === learnerId &&
          data["data-compartment"] === componentId
        );
      });
      const names = ink.map(({ data }) => {
        return data["data-serving-utensil"] === undefined ? "other" : "spoon";
      });
      const food = ink.findIndex(({ data }) => {
        return data["data-served-component"] !== undefined;
      });
      const spoon = names.lastIndexOf("spoon");
      assert.ok(spoon === -1 || spoon < food, `f${frame} ${componentId}`);
    });
  });
});

test("served food stands in the middle of the slot that waited for it", () => {
  LUNCH_INPUT_NAMES.forEach((name) => {
    const input = LUNCH_INPUTS[name];
    listSlots(input)
      .filter(({ isServed }) => {
        return isServed;
      })
      .forEach(({ learnerId, componentId }) => {
        const [well, food] = [
          { frame: 14, name: "data-empty-slot" },
          { frame: 87, name: "data-served-component" },
        ].map(({ frame, name: mark }) => {
          const markup = drawLunch({ frame, input });
          return getUnion(
            getSlotInk({ markup, name: mark, learnerId, componentId }),
          )!;
        });
        const where = `${name} ${learnerId} ${componentId}`;
        assert.ok(
          Math.abs(well.left + well.right - food.left - food.right) <= 8,
          where,
        );
        assert.ok(
          Math.abs(well.top + well.bottom - food.top - food.bottom) <= 8,
          where,
        );
      });
  });
});

test("an empty slot is quieter than food, and a missing one is not", () => {
  paintThemes.forEach((themeName) => {
    const { color } = getTheme(themeName).semantic;
    const surface = _getSurface(color);
    const markup = drawLunch({ frame: 87, themeName });
    const getContrast = (
      slot: Readonly<{ name: string; componentId: string }>,
    ): number => {
      const ink = getSlotInk({ markup, learnerId: "d", ...slot });
      return Math.max(
        ...ink.map(({ color: fill, opacity }) => {
          return getPaintedContrast({ fill, opacity, ground: surface });
        }),
      );
    };
    assert.ok(
      getContrast({ name: "data-empty-slot", componentId: "fruit" }) <=
        getContrast({ name: "data-served-component", componentId: "grain" }) +
          1e-6,
      themeName,
    );
  });
});

test("the key shows the outline that the missing slot has", () => {
  paintThemes.forEach((themeName) => {
    const markup = drawLunch({ frame: 150, themeName });
    const [sample, slot] = ["data-missing-sample", "data-missing-slot"].map(
      (name) => {
        return new Set(
          getMarkedInk({ markup, name }).map(({ color }) => {
            return color;
          }),
        );
      },
    );
    assert.ok(sample.size > 0, themeName);
    assert.deepEqual(sample, slot, themeName);
    const word = getWordsFromMarkup(markup).find(({ label }) => {
      return label === usual.labels.missing;
    })!;
    const box = getUnion(
      getMarkedInk({ markup, name: "data-missing-sample" }),
    )!;
    assert.ok(getDistance(word, box) <= 18, themeName);
  });
});

test("the tally stands as one block with its two words", () => {
  LUNCH_INPUT_NAMES.forEach((name) => {
    getPaintThemesForInput(name).forEach((themeName) => {
      const input = LUNCH_INPUTS[name];
      const markup = drawLunch({ frame: 150, input, themeName });
      const { matchesPlan, plannedTrays } = input.labels;
      const words = getWordsFromMarkup(markup).filter(({ top }) => {
        return top > 505;
      });
      const number = words.find(({ label }) => {
        return /^\d \/ \d$/.test(label);
      })!;
      [matchesPlan, plannedTrays].forEach((text) => {
        const word = words.find(({ label }) => {
          return label.replaceAll(" ", "") === text.replaceAll(" ", "");
        });
        const where = `${themeName} ${name} ${text}`;
        assert.ok(word, where);
        assert.ok(getDistance(word, number) <= 60, where);
      });
    });
  });
});

test("without names in the slots, the plan still names every symbol", () => {
  const input = { ...usual, showComponentNames: false };
  const words = getWordsFromMarkup(drawLunch({ frame: 150, input }));
  usual.plannedComponents.forEach(({ label }, index) => {
    const named = words.filter((word) => {
      return word.label === label;
    });
    assert.equal(named.length, 1, label);
    const numbers = words.filter((word) => {
      return word.label === String(index + 1);
    });
    assert.equal(numbers.length, 1 + usual.learners.length, label);
  });
});

test("the learners look the same, whatever is on their trays", () => {
  const people = getMarkedInk({
    markup: drawLunch({ frame: 150 }),
    name: "data-learner-figure",
  });
  const looks = usual.learners.map(({ id }) => {
    return people
      .filter(({ data }) => {
        return data["data-learner-figure"] === id;
      })
      .map(({ color, opacity }) => {
        return `${color} ${opacity}`;
      });
  });
  assert.ok(looks[0].length > 0);
  looks.forEach((look) => {
    assert.deepEqual(look, looks[0]);
  });
});

test("words can be read on what they stand on, in light themes too", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    [usual, changed].forEach((input) => {
      [14, 41, 72, 108].forEach((frame) => {
        const markup = drawLunch({ frame, input, themeName });
        const where = `${themeName} f${frame}`;
        assert.deepEqual(listFaintWords({ markup, ground }), [], where);
      });
    });
  });
});
