import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import {
  drawFrame,
  drawFrames,
  getFrameRange,
  getTheme,
  makeSource,
} from "../../TiltedWindowScene/__tests__/windowFilm.fixtures";
import { getGap, type Ink } from "./graphInk.fixtures";
import {
  getArrivals,
  getArrowheads,
  getCards,
  getLabels,
  getLines,
  getPackets,
} from "./graphPicture.fixtures";
import { GRAPH_THEME_ROWS } from "./graphThemeRows.fixtures";
import {
  ALL_FORWARD_PLAN,
  CLOSE_LINES_PLAN,
  makeGraphPlan,
  mapEdges,
  REVERSED_CARDS_PLAN,
  STACKED_CARDS_PLAN,
} from "./ringedGraphPlans.fixtures";
import type { VideoThemeSource } from "../../../videoTheme/videoTheme.types";
import type { GraphSceneProps } from "../../scenes.types";

const FRAME: Readonly<Ink> = { left: 0, top: 0, right: 1920, bottom: 1080 };
/** Where the content of a scene with a heading starts. */
const HEADING_BOTTOM = 214;

const LONG_LABEL_PLAN = makeGraphPlan(
  mapEdges(({ label }) => {
    return { label: label && "publishes reviewed cases" };
  }),
);

/** Large type and letters far apart, one at a time and both together. */
const TYPE_ROWS = [
  { name: "classic", source: makeSource() },
  ...[36, 40, 96].flatMap((xl) => {
    return [0, 0.125, 0.24, 0.4].map((letterSpacing) => {
      return {
        name: `${xl} px, letters ${letterSpacing}em`,
        source: makeSource({
          semantic: { text: { stage: { sceneBody: { letterSpacing } } } },
          patches: [{ fontSizes: { xl: `${xl}px` } }],
        }),
      };
    });
  }),
  ...["figtree-studio", "inter-studio"].map((themeId) => {
    return {
      name: `${themeId} at 40 px`,
      source: makeSource({
        themeId,
        patches: [{ fontSizes: { xl: "40px" } }],
        semantic: { text: { stage: { sceneBody: { letterSpacing: 0.24 } } } },
      }),
    };
  }),
];

/** The room the packets of a line take, from one card to the other. */
function _getLineRooms(root: Element): Ink[] {
  return getLines(root).map(({ start, end }) => {
    return {
      left: Math.min(start.x, end.x) - (start.x === end.x ? 9 : 0),
      right: Math.max(start.x, end.x) + (start.x === end.x ? 9 : 0),
      top: Math.min(start.y, end.y) - (start.y === end.y ? 9 : 0),
      bottom: Math.max(start.y, end.y) + (start.y === end.y ? 9 : 0),
    };
  });
}

function _assertLabelsClear({
  plan,
  name,
  source,
}: Readonly<{
  plan: Parameters<typeof drawFrame>[0]["plan"];
  name: string;
  source: VideoThemeSource;
}>): void {
  const root = drawFrame({ plan, frame: 150, source });
  const labels = getLabels({ root, theme: getTheme(source) });
  labels.forEach(({ text, pill, words }, index) => {
    const others = [
      ...getCards(root).values(),
      ..._getLineRooms(root),
      ...getArrowheads(root),
      ...labels.slice(index + 1).map(prop("pill")),
    ];
    others.forEach((other) => {
      [pill, words].forEach((ink) => {
        const gap = getGap({ a: ink, b: other });
        const at = `${name}: ${text} ${JSON.stringify({ ink, other })}`;
        assert.ok(gap >= 0, `${gap} ${at}`);
      });
    });
    assert.ok(words.left >= pill.left && words.right <= pill.right, name);
    assert.ok(words.top >= pill.top && words.bottom <= pill.bottom, name);
    assert.ok(pill.left >= FRAME.left && pill.right <= FRAME.right, name);
    assert.ok(pill.top >= HEADING_BOTTOM && pill.bottom <= 1080, name);
  });
}

test("a label of 24 letters stands clear of cards, lines and arrowheads in any type", () => {
  [...TYPE_ROWS, ...GRAPH_THEME_ROWS].forEach(({ name, source }) => {
    _assertLabelsClear({ plan: LONG_LABEL_PLAN, name, source });
  });
});

test("the labels of three close lines keep off each other and off every line", () => {
  const plan = makeGraphPlan(
    mapEdges(({ id, label, offset }) => {
      const labels: Record<string, string> = {
        "rows-a": "sends rows",
        "rows-b": "sends more rows",
        query: "asks for rows",
      };
      return { offset: (offset ?? 0) / 2, label: labels[id] ?? label };
    }),
  );
  TYPE_ROWS.forEach(({ name, source }) => {
    _assertLabelsClear({ plan, name, source });
  });
});

test("a label stands above its line, or below where another line is above", () => {
  const theme = getTheme(makeSource());
  const label = ({ edgeId, text }: { edgeId: string; text: string }) => {
    const plan = makeGraphPlan(
      mapEdges(({ id }) => {
        return { label: id === edgeId ? text : undefined };
      }),
    );
    const root = drawFrame({ plan, frame: 150 });
    return { pill: getLabels({ root, theme })[0].pill, lines: getLines(root) };
  };
  const above = label({ edgeId: "publish", text: "publishes" });
  assert.ok(above.pill.bottom < above.lines[3].start.y - 9);
  assert.ok(above.pill.bottom > above.lines[3].start.y - 30, "stays near");
  const below = label({ edgeId: "query", text: "asks" });
  assert.ok(below.pill.top > below.lines[2].start.y + 9);
  assert.ok(below.pill.top < below.lines[2].start.y + 30, "stays near");
});

test("the label of an upright line stands beside it", () => {
  [...TYPE_ROWS, ...GRAPH_THEME_ROWS].forEach(({ name, source }) => {
    _assertLabelsClear({ plan: STACKED_CARDS_PLAN, name, source });
  });
  // A label wider than the room beside the line may not slide back over it.
  const long = makeGraphPlan(() => {
    const { nodes, edges } = STACKED_CARDS_PLAN.shots[0]
      .props as GraphSceneProps;
    return {
      nodes,
      edges: edges.map((edge) => {
        return { ...edge, label: "publishes reviewed cases" };
      }),
    };
  });
  TYPE_ROWS.forEach(({ name, source }) => {
    _assertLabelsClear({ plan: long, name, source });
  });
  const root = drawFrame({ plan: STACKED_CARDS_PLAN, frame: 150 });
  const [{ pill }] = getLabels({ root, theme: getTheme(makeSource()) });
  const [{ start, end }] = getLines(root);
  assert.equal(start.x, end.x);
  assert.ok(pill.left > start.x + 9);
  const middle = (pill.top + pill.bottom) / 2;
  assert.ok(Math.abs(middle - (start.y + end.y) / 2) < 1);
});

test("a packet rides down an upright line and lights the top of the lower card", () => {
  const frames = getFrameRange({ from: 144, to: 166 });
  const drawn = drawFrames({ plan: STACKED_CARDS_PLAN, frames });
  const places = frames.slice(0, -1).map((frame) => {
    return getPackets(drawn.get(frame)!)[0].middle;
  });
  places.slice(1).forEach(({ x, y }, index) => {
    assert.ok(y > places[index].y && Math.abs(x - places[0].x) < 0.01);
  });
  const { ink } = getArrivals(drawn.get(166)!).get("publish-0")!;
  const card = getCards(drawn.get(166)!).get("Dashboard")!;
  assert.ok(ink.top >= card.top && ink.bottom <= card.top + 20);
  assert.ok(ink.right - ink.left > ink.bottom - ink.top);
});

test("packets on neighboring lines never touch, however close the lines are set", () => {
  [0, 0.1, 0.15].forEach((offset) => {
    const offsets: Record<string, number> = {
      "rows-a": -offset,
      query: offset,
    };
    // All three set out together, one of them the other way.
    const plan = makeGraphPlan(
      mapEdges(({ id, packets = [], ...edge }) => {
        return {
          offset: offsets[id] ?? edge.offset,
          packets: packets.map((packet) => {
            return { ...packet, atFrame: 60, durationInFrames: 24 };
          }),
        };
      }),
    );
    GRAPH_THEME_ROWS.filter(({ name }) => {
      return /classic|avandar|studio|lines/.test(name);
    }).forEach(({ name, source }) => {
      const frames = getFrameRange({ from: 60.5, to: 83.5, step: 1 });
      drawFrames({ plan, frames, source }).forEach((root, frame) => {
        const packets = getPackets(root);
        assert.equal(packets.length, 4);
        packets.forEach(({ ink, key }, index) => {
          packets.slice(index + 1).forEach((other) => {
            const gap = getGap({ a: ink, b: other.ink });
            const at = `${name} ${offset} f${frame}: ${key}, ${other.key}`;
            assert.ok(gap > 0, `${at} ${gap}`);
          });
        });
      });
      const marks = [
        ...getArrivals(drawFrame({ plan, frame: 84, source })).values(),
      ];
      assert.equal(marks.length, 4);
      marks.forEach(({ ink }, index) => {
        marks.slice(index + 1).forEach((other) => {
          assert.ok(getGap({ a: ink, b: other.ink }) >= 0, `${name} marks`);
        });
      });
    });
  });
});

test("lines that run opposite ways keep apart where their offsets meet", () => {
  // An offset is to the right of a line's own way, so these two coincide.
  const plan = makeGraphPlan(({ edges }) => {
    const [first] = edges;
    const { from, to } = first;
    return {
      edges: [
        { ...first, id: "there", offset: 0.1 },
        { ...first, id: "back", from: to, to: from, offset: -0.1 },
      ],
    };
  });
  const drawn = drawFrames({ plan, frames: [59, 70] });
  const [there, back] = getPackets(drawn.get(59)!);
  assert.ok(getGap({ a: there.ink, b: back.ink }) > 0);
  const [first, second] = getArrivals(drawn.get(70)!).values();
  assert.ok(first.ink.left > second.ink.right, "each at its own card");
});

test("packets on the thinnest lines are still 18 px wide", () => {
  const source = makeSource({
    semantic: { stroke: { emphasis: 1, default: 1 } },
  });
  const root = drawFrame({
    plan: makeGraphPlan(() => {
      return {};
    }),
    frame: 155,
    source,
  });
  const [{ diameter }] = getPackets(root);
  assert.ok(diameter >= 17.999, `${diameter}`);
});

test("lines with room for their packets stay where the author set them", () => {
  const plain = makeGraphPlan(() => {
    return { packetStyle: "dot" };
  });
  const ringed = makeGraphPlan(() => {
    return {};
  });
  const [before, after] = [plain, ringed].map((plan) => {
    return getLines(drawFrame({ plan, frame: 150 }));
  });
  after.forEach(({ start, end }, index) => {
    const authored = before[index];
    [
      [start.x, authored.start.x],
      [start.y, authored.start.y],
      [end.x, authored.end.x],
      [end.y, authored.end.y],
    ].forEach(([drawn, expected]) => {
      assert.ok(Math.abs(drawn - expected) < 0.001, `line ${index}`);
    });
  });
});

test("listing the cards in another order moves no line and no arrival", () => {
  const frames = [70, 90, 103, 133, 150, 166, 200];
  const [first, second] = [
    makeGraphPlan(() => {
      return {};
    }),
    REVERSED_CARDS_PLAN,
  ].map((plan) => {
    return Array.from(drawFrames({ plan, frames }).values()).map((root) => {
      return {
        lines: getLines(root),
        packets: getPackets(root),
        arrivals: [...getArrivals(root)].map(([key, { ink }]) => {
          return { key, ink };
        }),
      };
    });
  });
  assert.deepEqual(second, first);
});

test("two packets on one line at once each arrive on their own frame", () => {
  const drawn = drawFrames({
    plan: ALL_FORWARD_PLAN,
    frames: [95, 102, 103, 112, 113],
  });
  const read = (frame: number) => {
    const root = drawn.get(frame)!;
    const packets = getPackets(root).map(({ key }) => {
      return key;
    });
    return { packets, arrivals: [...getArrivals(root).keys()] };
  };
  assert.deepEqual(read(95).packets, ["query-0", "query-1"]);
  assert.deepEqual(read(102).arrivals, []);
  assert.deepEqual(read(103).packets, ["query-1"]);
  assert.deepEqual(read(103).arrivals, ["query-0"]);
  assert.ok(!read(112).arrivals.includes("query-1"));
  assert.ok(read(113).arrivals.includes("query-1"));
  const { ink } = getArrivals(drawn.get(103)!).get("query-0")!;
  const card = getCards(drawn.get(103)!).get("Workspace")!;
  assert.ok(ink.left >= card.left && ink.right < card.left + 20);
});

test("close lines leave the words of the largest type and all packets apart", () => {
  TYPE_ROWS.forEach(({ name, source }) => {
    _assertLabelsClear({ plan: CLOSE_LINES_PLAN, name, source });
  });
});

test("cards with eight lines stay between the heading and the bottom of the frame", () => {
  const items = Array.from({ length: 8 }, (_, index) => {
    return `Line ${index + 1} of a long list`;
  });
  const plan = makeGraphPlan(({ nodes }) => {
    return {
      nodes: nodes.map((node) => {
        return node.items ? { ...node, items } : node;
      }),
    };
  });
  GRAPH_THEME_ROWS.forEach(({ name, source }) => {
    const root = drawFrame({ plan, frame: 47, source });
    getCards(root).forEach(({ top, bottom }, card) => {
      assert.ok(top >= HEADING_BOTTOM - 0.01, `${name}: ${card} at ${top}`);
      assert.ok(bottom <= 1080, `${name}: ${card} ends at ${bottom}`);
    });
    _assertLabelsClear({ plan, name, source });
  });
});
