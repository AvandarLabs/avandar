import assert from "node:assert/strict";
import test from "node:test";
import { BUILT_IN_VIDEO_THEMES } from "../../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeSnapshots } from "../../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import {
  drawStock,
  getPresetSourceFromThemeId,
} from "../../../textFit/__tests__/ownBoxStockTextFitTestHelpers";
import { getRenderedTextFitReport } from "../../../textFit/getRenderedTextFitReport/getRenderedTextFitReport";
import { listLineStrikes } from "../../GeometryDetailBudget/__tests__/listLineStrikes";
import { listFaintWords } from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import {
  getWordsFromMarkup,
  listWordClashes,
} from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { getPaintedContrast } from "../../PrivateCaseConversation/__tests__/getPaintedContrast";
import {
  getPaintedInkFromMarkup,
  getUnion,
  isOverlapping,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  NETWORK_INPUT_NAMES,
  NETWORK_INPUTS,
  networkStage,
} from "./networkStage";
import type { Input } from "../TravelTimeNetworkFrontier.schema";

const { draw, getTheme, paintThemes } = networkStage;

function _isNamed(name: string): (ink: Ink) => boolean {
  return ({ data }) => {
    return data[name] !== undefined;
  };
}

NETWORK_INPUT_NAMES.forEach((name) => {
  test(`no words run into words, marks or lines in any theme: ${name}`, () => {
    const input = NETWORK_INPUTS[name];
    paintThemes.forEach((themeName) => {
      [39, 90, 150].forEach((frame) => {
        const markup = draw({ frame, input, themeName });
        const where = `${name} ${themeName} f${frame}`;
        assert.deepEqual(listWordClashes({ markup }), [], where);
        assert.deepEqual(listLineStrikes(markup), [], where);
      });
    });
  });
});

test("every word can be read on the ground in any theme", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    [39, 80, 150].forEach((frame) => {
      const input = NETWORK_INPUTS.default;
      const markup = draw({ frame, input, themeName });
      const where = `${themeName} f${frame}`;
      assert.deepEqual(listFaintWords({ markup, ground }), [], where);
    });
  });
});

/** The middle of every road on the stage. */
function _listMiddles({ nodes, roads }: Input): Array<[number, number]> {
  return roads.map(({ fromId, toId }) => {
    const [from, to] = [fromId, toId].map((nodeId) => {
      return nodes.find(({ id }) => {
        return id === nodeId;
      })!;
    });
    return [48 + (from.x + to.x) * 2, 150 + (from.y + to.y) * 1.7];
  });
}

test("a cost stands within 24 units of the middle of its road, or has a key", () => {
  paintThemes.forEach((themeName) => {
    NETWORK_INPUT_NAMES.filter((name) => {
      return NETWORK_INPUTS[name].showCosts;
    }).forEach((name) => {
      const input = NETWORK_INPUTS[name];
      const ink = getPaintedInkFromMarkup(
        draw({ frame: 150, input, themeName }),
      );
      const middles = _listMiddles(input);
      const numKeys = middles.filter(([x, y], index) => {
        const where = `${name} ${themeName} road ${index}`;
        const listOf = (attribute: string): Ink[] => {
          return ink.filter(({ data }) => {
            return data[attribute] === String(index);
          });
        };
        const cost = getUnion(listOf("data-road-cost"));
        if (!cost) {
          assert.ok(listOf("data-road-key").length > 0, where);
          assert.ok(listOf("data-key-row").length > 0, where);
          return true;
        }
        const distance = Math.hypot(
          (cost.left + cost.right) / 2 - x,
          (cost.top + cost.bottom) / 2 - y,
        );
        assert.ok(distance <= 24.5, `${where} ${distance}`);
        return false;
      }).length;
      const isPlain = ["default", "equality", "twoFronts"].includes(name);
      assert.ok(!isPlain || numKeys === 0, `${name} ${themeName}`);
    });
  });
});

test("no cost and no key stands at a stop on its road like a label of it", () => {
  const input = NETWORK_INPUTS.dense;
  const ink = getPaintedInkFromMarkup(draw({ frame: 150, input }));
  const signs = ink.filter(_isNamed("data-stop-hollow"));
  const labels = ink.filter((part) => {
    return _isNamed("data-road-cost")(part) || _isNamed("data-road-key")(part);
  });
  assert.ok(signs.length > 0 && labels.length > 0);
  labels.forEach((label) => {
    signs.forEach((sign) => {
      const isOverOrUnder = label.left < sign.right && label.right > sign.left;
      const gap = Math.max(sign.top - label.bottom, label.top - sign.bottom);
      assert.ok(!isOverOrUnder || gap > 8, JSON.stringify({ label, sign }));
    });
  });
});

test("identifiers are not painted, so any of them can be drawn", () => {
  const input = NETWORK_INPUTS.minimum;
  assert.equal(input.roads[1].id, "界界界界界界界界界界界界");
  const presetId = "travel-time-network-frontier";
  const request = { preset: presetId, schemaVersion: 1, input } as const;
  BUILT_IN_VIDEO_THEMES.forEach((_theme, themeId) => {
    const theme = VideoThemeSnapshots.fromLibrary({
      library: BUILT_IN_VIDEO_THEMES,
      themeId,
    });
    const report = getRenderedTextFitReport({ request, theme });
    assert.ok(report.ok, `${themeId} ${JSON.stringify(report.issues)}`);
    const source = getPresetSourceFromThemeId({ themeId, presetId });
    [0, 39, 90, 150, 179].forEach((frame) => {
      const words = getWordsFromMarkup(drawStock(request, source, frame));
      const isIdPainted = words.some(({ label }) => {
        return /界|a b/.test(label);
      });
      assert.ok(!isIdPainted, `${themeId} f${frame}`);
    });
  });
});

test("the costs of the roads and the numbers of the stops are all there", () => {
  NETWORK_INPUT_NAMES.forEach((name) => {
    const input = NETWORK_INPUTS[name];
    const words = getWordsFromMarkup(draw({ frame: 150, input }));
    const onMap = words.filter(({ left, top }) => {
      return left < 500 && top > 130;
    });
    input.nodes.forEach((_node, index) => {
      assert.ok(
        onMap.some(({ label }) => {
          return label === String(index + 1);
        }),
        `${name} stop ${index + 1}`,
      );
    });
    const numCosts = words.length - onMap.length;
    assert.ok(numCosts > 0);
  });
});

test("no label covers a stop, a road or an end tick in the heaviest lines", () => {
  paintThemes.forEach((themeName) => {
    NETWORK_INPUT_NAMES.forEach((name) => {
      const input = NETWORK_INPUTS[name];
      const ink = getPaintedInkFromMarkup(
        draw({ frame: 150, input, themeName }),
      );
      const labels = ink.filter((part) => {
        return (
          _isNamed("data-road-cost")(part) || _isNamed("data-road-key")(part)
        );
      });
      const marks = ink.filter((part) => {
        return (
          _isNamed("data-stop-reached")(part) || _isNamed("data-end-tick")(part)
        );
      });
      assert.ok(marks.length > 0);
      labels.forEach((label) => {
        marks.forEach((mark) => {
          assert.ok(
            !isOverlapping(label, mark),
            `${name} ${themeName} ${JSON.stringify([label, mark])}`,
          );
        });
      });
    });
  });
});

test("the network stays left of the list and on the stage", () => {
  paintThemes.forEach((themeName) => {
    (["edges", "dense", "minimum"] as const).forEach((name) => {
      const ink = getPaintedInkFromMarkup(
        draw({ frame: 150, input: NETWORK_INPUTS[name], themeName }),
      );
      const box = getUnion(ink.filter(_isNamed("data-network-plot")))!;
      const where = `${name} ${themeName} ${JSON.stringify(box)}`;
      assert.ok(box.left > 16 && box.right < 520, where);
      assert.ok(box.top > 120 && box.bottom < 560, where);
    });
  });
});

test("reached and not reached differ in shape, not only in color", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    const ink = getPaintedInkFromMarkup(
      draw({ frame: 150, input: NETWORK_INPUTS.default, themeName }),
    );
    [
      { name: "data-stop-reached", hollow: "data-stop-hollow" },
      { name: "data-row-reached", hollow: "data-row-reached" },
    ].forEach(({ name, hollow }) => {
      const getFills = (value: string): string[] => {
        return ink.flatMap((part) => {
          const isFill = part.right - part.left > 9;
          return part.data[name] === value && isFill ? [part.color] : [];
        });
      };
      assert.ok(
        getFills("true").some((color) => {
          return color !== ground;
        }),
        `${themeName} ${name}`,
      );
      const outline = ink.filter(({ data, color }) => {
        const isHollow =
          name === hollow ? data[name] === "false" : data[hollow] !== undefined;
        return isHollow && color !== ground;
      });
      assert.ok(outline.length > 0, `${themeName} ${name}`);
      outline.forEach(({ color: fill, opacity }) => {
        const contrast = getPaintedContrast({ fill, opacity, ground });
        assert.ok(contrast >= 1.4, `${themeName} ${name} ${contrast}`);
      });
    });
  });
});
