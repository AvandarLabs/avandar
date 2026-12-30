import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { mountInDom } from "../../../../../tests/helpers/mountInDom/mountInDom";
import { SvgFrames } from "../../../../../tests/helpers/SvgPaintAssertions/SvgFrames";
import { listWordOpacities } from "../../BoundaryRegroupingEffect/__tests__/listWordOpacities";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { getTravelCostsFromInput } from "../getTravelCostsFromInput";
import {
  NETWORK_INPUT_NAMES,
  NETWORK_INPUTS,
  networkStage,
} from "./networkStage";
import type { Input } from "../TravelTimeNetworkFrontier.schema";

const { draw, makeElement, timingThemes } = networkStage;
type Shot = { input?: Input; frame: number; themeName?: string };
type Tag = Record<string, string>;

function _draw({
  input = NETWORK_INPUTS.default,
  ...shot
}: Readonly<Shot>): string {
  return draw({ input, ...shot });
}

/** The attributes of every element that carries a `data-*` name. */
function _listTags({
  name,
  ...shot
}: Readonly<Shot & { name: string }>): Tag[] {
  return [..._draw(shot).matchAll(/<\w[^>]*>/g)].flatMap(([tag]) => {
    const attributes = SvgFrames.getSvgAttributes(tag);
    return attributes[name] === undefined ? [] : [attributes];
  });
}

function _listLabels(shot: Readonly<Shot>): string[] {
  return listWordOpacities(_draw(shot)).map(({ label }) => {
    return label.replaceAll("&gt;", ">");
  });
}

/** The colored stretches of every road, as shares of its length. */
function _listStretches(shot: Readonly<Shot>): string[][] {
  const { nodes, roads } = shot.input ?? NETWORK_INPUTS.default;
  const markup = _draw(shot);
  return roads.map(({ id, fromId, toId }) => {
    const [from, to] = [fromId, toId].map((nodeId) => {
      const { x, y } = nodes.find(propEq("id", nodeId))!;
      return { x: 48 + x * 4, y: 150 + y * 3.4 };
    });
    const [across, down] = [to.x - from.x, to.y - from.y];
    const getShare = ([x, y]: readonly string[]): string => {
      const along = (Number(x) - from.x) * across + (Number(y) - from.y) * down;
      return (along / (across ** 2 + down ** 2)).toFixed(6);
    };
    const pattern = new RegExp(
      `<g data-frontier-road="${id}">\\s*(<line[^>]*>)`,
      "g",
    );
    return [...markup.matchAll(pattern)].map(([, line]) => {
      const { x1, y1, x2, y2 } = SvgFrames.getSvgAttributes(line);
      return `${getShare([x1, y1])} ${getShare([x2, y2])}`;
    });
  });
}

/** What has been traveled on a road from both of its ends, worked out here. */
function _getExpectedStretches({
  input,
  time,
}: Readonly<{ input: Input; time: number }>): string[][] {
  const costs = getTravelCostsFromInput(input);
  return input.roads.map(({ fromId, toId, minutes }) => {
    const [first, second] = [fromId, toId].map((nodeId) => {
      const { cost } = costs.find(({ id }) => {
        return id === nodeId;
      })!;
      return Math.min(1, Math.max(0, (time - cost) / minutes));
    });
    const getText = ([start, end]: readonly [number, number]): string => {
      return `${start.toFixed(6)} ${end.toFixed(6)}`;
    };
    return first + second >= 1
      ? [getText([0, 1])]
      : [getText([0, first]), ...(second ? [getText([1 - second, 1])] : [])];
  });
}

test("one clock runs evenly from f40 to f119 over all roads", () => {
  timingThemes.forEach((themeName) => {
    (["default", "twoFronts", "closing", "dense"] as const).forEach((name) => {
      const input = NETWORK_INPUTS[name];
      [38, 40, 47.25, 60, 79.5, 97, 111.75, 119, 119.75, 150].forEach(
        (frame) => {
          const share = Math.min(1, Math.max(0, (frame - 40) / 79));
          const time = input.budgetMinutes * share;
          assert.deepEqual(
            _listStretches({ input, frame, themeName }),
            _getExpectedStretches({ input, time }),
            `${name} ${themeName} f${frame}`,
          );
        },
      );
    });
  });
});

test("a stop fills on the frame the clock reaches it, on the map and in the list", () => {
  timingThemes.forEach((themeName) => {
    NETWORK_INPUT_NAMES.forEach((name) => {
      const input = NETWORK_INPUTS[name];
      const costs = getTravelCostsFromInput(input);
      const frames = costs.flatMap(({ cost }) => {
        const arrival = 40 + (79 * cost) / input.budgetMinutes;
        return [arrival - 0.25, arrival + 0.001].filter((frame) => {
          return frame >= 12 && frame < 167;
        });
      });
      [39, ...frames, 119, 150].forEach((frame) => {
        const share = Math.min(1, Math.max(0, (frame - 40) / 79));
        const expected = costs.map(({ cost }) => {
          return String(input.budgetMinutes * share >= cost);
        });
        ["data-stop-reached", "data-row-reached"].forEach((attribute) => {
          assert.deepEqual(
            _listTags({ input, frame, themeName, name: attribute }).map(
              (tag) => {
                return tag[attribute];
              },
            ),
            expected,
            `${name} ${themeName} ${attribute} f${frame}`,
          );
        });
      });
    });
  });
});

test("before a stop is reached nothing tells whether it will be", () => {
  timingThemes.forEach((themeName) => {
    const accents = (frame: number): number => {
      const { accent } = networkStage.getTheme(themeName).semantic.color;
      return _draw({ frame, themeName }).split(`"${accent}"`).length - 1;
    };
    const fills = accents(39.75);
    assert.equal(accents(20), fills);
    const labels = _listLabels({ frame: 73.75, themeName });
    assert.ok(!labels.join(" ").includes(">"), themeName);
    assert.ok(!labels.join(" ").includes("="), themeName);
    assert.equal(
      _listTags({ frame: 119.75, themeName, name: "data-end-tick" }).length,
      0,
    );
    // Stops that are not reached look alike, whatever comes later.
    ["data-stop-hollow=", "data-row-reached="].forEach((name) => {
      const [first, ...others] = _draw({ frame: 60, themeName })
        .split(name)
        .slice(2, 5)
        .map((part) => {
          const [circle] = part.match(/<circle[^>]*>/)!;
          return circle.replace(/ (cx|cy)="[^"]*"/g, "");
        });
      assert.deepEqual(others, [first, first], `${themeName} ${name}`);
    });
  });
});

test("each time appears with its stop, the one too long for the budget at f120", () => {
  timingThemes.forEach((themeName) => {
    const times = (frame: number): string[] => {
      return _listTags({ frame, themeName, name: "data-cost-label" }).map(
        (tag) => {
          return tag["data-cost-label"];
        },
      );
    };
    assert.deepEqual(times(39), ["o"], themeName);
    assert.deepEqual(times(73.75), ["o"], themeName);
    assert.deepEqual(times(74), ["o", "a"], themeName);
    assert.deepEqual(times(107.5), ["o", "a"], themeName);
    assert.deepEqual(times(107.75), ["o", "a", "b"], themeName);
    assert.deepEqual(times(119.75), ["o", "a", "b"], themeName);
    assert.deepEqual(times(120), ["o", "a", "b", "c"], themeName);
    [39, 74, 107.75, 120, 150].forEach((frame) => {
      listWordOpacities(_draw({ frame, themeName })).forEach(
        ({ label, opacity }) => {
          assert.ok(opacity >= 0.9, `${themeName} f${frame} ${label}`);
        },
      );
    });
    assert.ok(_listLabels({ frame: 120, themeName }).includes("10 > 7"));
  });
});

test("from f120 a tick closes every road that is not complete", () => {
  timingThemes.forEach((themeName) => {
    const listTicks = (input: Input): string[] => {
      const name = "data-end-tick";
      return _listTags({ input, frame: 120, themeName, name }).map((tag) => {
        return tag[name];
      });
    };
    assert.deepEqual(listTicks(NETWORK_INPUTS.default), ["oc"], themeName);
    assert.deepEqual(listTicks(NETWORK_INPUTS.changed), [], themeName);
    assert.deepEqual(listTicks(NETWORK_INPUTS.equality), ["oc"], themeName);
    assert.deepEqual(
      listTicks(NETWORK_INPUTS.twoFronts),
      ["oc", "oc"],
      themeName,
    );
    assert.deepEqual(listTicks(NETWORK_INPUTS.closing), [], themeName);
  });
});

test("two fronts end at 0.70 and 0.80 at seven minutes and meet at seven and a half", () => {
  const { twoFronts, closing, equality } = NETWORK_INPUTS;
  assert.deepEqual(_listStretches({ input: twoFronts, frame: 150 })[2], [
    "0.000000 0.700000",
    "0.800000 1.000000",
  ]);
  const meeting = 40 + (79 * 7.5) / 8;
  const listAt = (frame: number): string[] => {
    return _listStretches({ input: closing, frame })[2];
  };
  assert.equal(listAt(meeting - 0.25).length, 2);
  assert.deepEqual(listAt(meeting + 0.001), ["0.000000 1.000000"]);
  assert.deepEqual(_listStretches({ input: equality, frame: 150 })[2], [
    "0.000000 0.700000",
  ]);
  const labels = _listLabels({ input: equality, frame: 150 });
  assert.ok(labels.includes("7") && !labels.join(" ").includes(">"));
});

test("a road written the other way round is colored on the same places", () => {
  const { twoFronts } = NETWORK_INPUTS;
  const turned: Input = {
    ...twoFronts,
    roads: twoFronts.roads.map((road) => {
      return { ...road, fromId: road.toId, toId: road.fromId };
    }),
  };
  const listEnds = ({
    input,
    frame,
  }: Readonly<{ input: Input; frame: number }>): string[] => {
    const pattern = /<g data-frontier-road="oc">\s*(<line[^>]*>)/g;
    return [..._draw({ input, frame }).matchAll(pattern)]
      .flatMap(([, line]) => {
        const { x1, y1, x2, y2 } = SvgFrames.getSvgAttributes(line);
        return [
          [x1, y1],
          [x2, y2],
        ].map((point) => {
          return point
            .map((value) => {
              return Number(value).toFixed(4);
            })
            .join(" ");
        });
      })
      .sort();
  };
  [100, 119, 150].forEach((frame) => {
    assert.deepEqual(
      listEnds({ input: turned, frame }),
      listEnds({ input: twoFronts, frame }),
    );
  });
});

test("without costs no time is written, only the budget", () => {
  timingThemes.forEach((themeName) => {
    [39, 80, 150].forEach((frame) => {
      const labels = _listLabels({
        input: { ...NETWORK_INPUTS.default, showCosts: false },
        frame,
        themeName,
      });
      const figures = labels.filter((label) => {
        return /\d/.test(label);
      });
      // The number of every stop, on the map and in the list, and the budget.
      const expected = ["1", "2", "3", "4", "1", "2", "3", "4", "≤ 7 minutes"];
      assert.deepEqual(
        figures.sort(),
        expected.sort(),
        `${themeName} ${frame}`,
      );
    });
  });
});

test("the network comes on its cue and rests from f120 on", () => {
  timingThemes.forEach((themeName) => {
    NETWORK_INPUT_NAMES.forEach((name) => {
      const input = NETWORK_INPUTS[name];
      const count = (frame: number): number => {
        const attribute = "data-stop-reached";
        return _listTags({ input, frame, themeName, name: attribute }).length;
      };
      assert.equal(count(11.75), 0, `${name} ${themeName}`);
      assert.equal(count(12), input.nodes.length, `${name} ${themeName}`);
      const settled = _draw({ input, frame: 120, themeName });
      [135.5, 150, 167].forEach((frame) => {
        assert.equal(_draw({ input, frame, themeName }), settled, name);
      });
    });
  });
});

test("before the network comes, only its title and the names of the stops stand", () => {
  const input = NETWORK_INPUTS.default;
  [0, 1, 11.75].forEach((frame) => {
    const markup = _draw({ input, frame });
    const words = getWordsFromMarkup(markup).map(({ label }) => {
      return label;
    });
    const names = input.nodes.flatMap(({ label }, index) => {
      return [String(index + 1), label];
    });
    assert.deepEqual(words, [input.modeLabel, ...names], `f${frame}`);
    assert.doesNotMatch(markup, /<circle|<line/, `f${frame}`);
  });
});

test("seeking one mounted tree draws what a new tree draws", async (context) => {
  const tree = mountInDom(context);
  const order = [150, 60, 120, 119, 12, 74, 73.75, 179, 0, 108, 98];
  await order.reduce<Promise<void>>(async (previous, frame) => {
    await previous;
    const element = makeElement({ frame, input: NETWORK_INPUTS.twoFronts });
    assert.equal(await tree.draw(element), await tree.drawFresh(element));
  }, Promise.resolve());
});
