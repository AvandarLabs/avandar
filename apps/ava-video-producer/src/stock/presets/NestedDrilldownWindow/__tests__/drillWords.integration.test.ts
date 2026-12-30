import assert from "node:assert/strict";
import test from "node:test";
import { toRgba } from "@mantine/core";
import {
  getWordContrastsFromMarkup,
  listFaintWords,
} from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import { listWordClashes } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { assertFollowsSentinelTheme } from "../../PrivateCaseConversation/__tests__/assertFollowsSentinelTheme";
import { getPaintedContrast } from "../../PrivateCaseConversation/__tests__/getPaintedContrast";
import { isInside } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  DRILL_INPUT_NAMES,
  DRILL_INPUTS,
  drillStage,
  getCards,
  getInkOf,
} from "./drillStage";
import { getTextsFromMarkup } from "./getTextsFromMarkup";

const { draw, getTheme, paintThemes } = drillStage;
const SETTLED_FRAMES = [38, 66, 90, 124];

DRILL_INPUT_NAMES.forEach((name) => {
  test(`no words run into words, lines or edges: ${name}`, () => {
    const input = DRILL_INPUTS[name];
    paintThemes.forEach((themeName) => {
      SETTLED_FRAMES.forEach((frame) => {
        const markup = draw({ frame, input, themeName });
        const where = `${themeName} f${frame}`;
        assert.deepEqual(listWordClashes({ markup }), [], where);
        const cards = getCards(markup);
        getTextsFromMarkup(markup).forEach((text) => {
          const id = text.data["data-record-card"];
          if (id !== undefined) {
            assert.ok(
              isInside(text, cards.get(id)!),
              `${where} "${text.label}" leaves its card`,
            );
          }
        });
      });
    });
  });
});

/** The word of a group over its compartment or in the row of parents. */
function _getGroupWords({
  frame,
  themeName,
}: Readonly<{ frame: number; themeName: string }>) {
  const input = DRILL_INPUTS.default;
  const markup = draw({ frame, input, themeName });
  return getTextsFromMarkup(markup).filter(({ data }) => {
    return data["data-parent-group"] !== undefined;
  });
}

test("every word can be read on what it stands on", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    (["default", "changed", "dense"] as const).forEach((name) => {
      SETTLED_FRAMES.forEach((frame) => {
        const markup = draw({ frame, input: DRILL_INPUTS[name], themeName });
        assert.deepEqual(
          listFaintWords({ markup, ground }),
          [],
          `${name} ${themeName} f${frame}`,
        );
      });
    });
  });
});

/** How far the edge or the word of a group stands out from the stage. */
function _getContrast({
  color,
  opacity,
  themeName,
}: Readonly<{ color: string; opacity: number; themeName: string }>): number {
  const { ground } = getTheme(themeName).semantic.color;
  return getPaintedContrast({ fill: color, opacity, ground });
}

test("a group that was not chosen never stands out more than the chosen one", () => {
  INK_THEMES.forEach((themeName) => {
    [46, 66, 90, 124, 165].forEach((frame) => {
      const markup = draw({ frame, input: DRILL_INPUTS.default, themeName });
      const edges = getInkOf({ markup, attribute: "data-parent-group" });
      const getEdge = (group: string): number => {
        return Math.max(
          ...edges
            .filter(({ data, top, bottom }) => {
              return data["data-parent-group"] === group && bottom - top < 9;
            })
            .map((ink) => {
              return _getContrast({ ...ink, themeName });
            }),
        );
      };
      const where = `${themeName} f${frame}`;
      assert.ok(getEdge("South") <= getEdge("North") + 0.05, where);
    });
    assert.deepEqual(
      _getGroupWords({ frame: 124, themeName }).map(({ label }) => {
        return label;
      }),
      ["North", "South"],
      themeName,
    );
  });
});

test("the name of a group that was not chosen steps back", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    const markup = draw({ frame: 72, input: DRILL_INPUTS.default, themeName });
    const words = getWordContrastsFromMarkup({ markup, ground });
    const [chosen, other] = ["North", "South"].map((name) => {
      return Math.min(
        ...words.flatMap(({ label, contrast }) => {
          return label === name ? [contrast] : [];
        }),
      );
    });
    assert.ok(other <= chosen + 0.05, `${themeName} ${other} ${chosen}`);
    assert.ok(themeName !== "classic" || other < chosen - 1, `${other}`);
  });
});

/** An opaque color for what stands inside a window. */
function _getWindowColor(themeName: string): string {
  const { surface, ground } = getTheme(themeName).semantic.color;
  const [front, back] = [toRgba(surface), toRgba(ground)];
  const channels = (["r", "g", "b"] as const).map((channel) => {
    return Math.round(front.a * front[channel] + (1 - front.a) * back[channel]);
  });
  return `rgb(${channels.join(", ")})`;
}

test("the lines around what was not chosen never stand out more either", () => {
  INK_THEMES.forEach((themeName) => {
    const input = DRILL_INPUTS.default;
    const ground = _getWindowColor(themeName);
    const markup = draw({ frame: 90, input, themeName });
    const getLine = ({
      attribute,
      value,
    }: Readonly<{ attribute: string; value: string }>): number => {
      return Math.max(
        ...getInkOf({ markup, attribute })
          .filter(({ data, top, bottom }) => {
            return data[attribute] === value && bottom - top < 9;
          })
          .map(({ color, opacity }) => {
            return getPaintedContrast({ fill: color, opacity, ground });
          }),
      );
    };
    const [stored, review] = ["Stored", "Review"].map((subgroup) => {
      return getLine({ attribute: "data-subgroup", value: subgroup });
    });
    const [paper, ink] = ["a", "b"].map((id) => {
      return getLine({ attribute: "data-record-id", value: id });
    });
    assert.ok(review <= stored + 0.05, `${themeName} ${review} ${stored}`);
    assert.ok(ink <= paper + 0.05, `${themeName} ${ink} ${paper}`);
  });
});

test("Classic keeps its type sizes, and no word is set smaller than 12", () => {
  const { records, labels, dimensions } = DRILL_INPUTS.default;
  const sizes = new Map(
    SETTLED_FRAMES.flatMap((frame) => {
      return getTextsFromMarkup(draw({ frame, input: DRILL_INPUTS.default }));
    }).map(({ label, fontSize }) => {
      return [label, fontSize];
    }),
  );
  assert.equal(sizes.get(labels.title), 24);
  [
    ...records.map(({ label }) => {
      return label;
    }),
    ...dimensions,
    labels.root,
    labels.detail,
    labels.context,
  ].forEach((label) => {
    assert.equal(sizes.get(label), 14, label);
  });
  ["North", "South", "Stored", "Review"].forEach((group) => {
    assert.equal(sizes.get(group), 12, group);
  });
  DRILL_INPUT_NAMES.forEach((name) => {
    SETTLED_FRAMES.forEach((frame) => {
      const markup = draw({ frame, input: DRILL_INPUTS[name] });
      getTextsFromMarkup(markup).forEach(({ label, fontSize }) => {
        assert.ok(fontSize >= 12, `${name} f${frame} ${label} ${fontSize}`);
      });
    });
  });
});

test("a name keeps its size and its line breaks from the first frame to the last", () => {
  DRILL_INPUT_NAMES.forEach((name) => {
    const input = DRILL_INPUTS[name];
    const seen = new Map<string, string>();
    [38, 42, 50, 57, 66, 90, 104, 113, 124, 165].forEach((frame) => {
      const markup = draw({ frame, input });
      const cards = getCards(markup);
      getTextsFromMarkup(markup)
        .filter(({ data, label }) => {
          return (
            data["data-record-card"] !== undefined &&
            label !== input.selectionPath[1]
          );
        })
        .forEach(({ data, fontSize, left, top, bottom }) => {
          const id = data["data-record-card"];
          const card = cards.get(id)!;
          const look = [
            fontSize,
            left - card.left,
            top - card.top,
            bottom - top,
          ]
            .map((value) => {
              return value.toFixed(3);
            })
            .join(" ");
          assert.equal(look, seen.get(id) ?? look, `${name} f${frame} ${id}`);
          seen.set(id, look);
        });
    });
  });
});

test("groups that only differ in the space at their end keep it", () => {
  const input = DRILL_INPUTS.spacedNames;
  const getGroups = (frame: number): string[] => {
    return getTextsFromMarkup(draw({ frame, input }))
      .filter(({ data }) => {
        return data["data-parent-group"] !== undefined;
      })
      .map(({ label }) => {
        return label;
      });
  };
  assert.deepEqual(getGroups(38), ["North", "North "]);
  assert.deepEqual(getGroups(165), ["North", "North "]);
  assert.match(draw({ frame: 165, input }), />·<\/tspan>/);
});

test("every value of the theme is followed", () => {
  assertFollowsSentinelTheme({
    request: {
      preset: "nested-drilldown-window",
      schemaVersion: 1,
      input: DRILL_INPUTS.default,
    },
    frames: [38, 50, 66, 85, 95, 124, 150],
    marks: ["data-first-selection", "data-second-selection"],
  });
});
