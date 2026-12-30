import assert from "node:assert/strict";
import test from "node:test";
import { toRgba } from "@mantine/core";
import { TextContrast } from "../../../videoTheme/TextContrast/TextContrast";
import {
  BUILT_IN_THEME_IDS,
  drawFrames,
  getStyle,
  makeSource,
} from "../../TiltedWindowScene/__tests__/windowFilm.fixtures";
import { COLOR_ROWS } from "../../TiltedWindowScene/__tests__/windowThemeRows.fixtures";
import { makeGraphPlan } from "./ringedGraphPlans.fixtures";
import type { VideoThemeSource } from "../../../videoTheme/videoTheme.types";

type Row = {
  name: string;
  source: VideoThemeSource;
  theme?: Record<string, string> | null;
};

const LIGHT = {
  ground: "#f8fafc",
  foreground: "#0f172a",
  "muted-foreground": "#64748b",
  muted: "#cbd5e1",
  border: "#cbd5e1",
  card: "#ffffff",
};
const DARK = {
  ground: "#0b1219",
  foreground: "#f8fafc",
  "muted-foreground": "#99a6b8",
  muted: "#212937",
  border: "#2a404e",
  card: "#142632",
};

/** Themes and authored colors, also ones that are lost on their ground. */
const ROWS: ReadonlyArray<Readonly<Row>> = [
  ...BUILT_IN_THEME_IDS.flatMap((themeId) => {
    const source = makeSource({ themeId });
    return [
      { name: themeId, source },
      { name: `${themeId} without shot colors`, source, theme: null },
    ];
  }),
  ...COLOR_ROWS.map((row) => {
    return { ...row, theme: null };
  }),
  ...[
    {
      name: "light, brand like its ground",
      theme: { ...LIGHT, brand: "#f1f5f9" },
    },
    {
      name: "dark, brand like its ground",
      theme: { ...DARK, brand: "#111c26" },
    },
    {
      name: "light, white muted words",
      theme: { ...LIGHT, "muted-foreground": "#ffffff" },
    },
    {
      name: "dark, white muted words and lines",
      theme: { ...DARK, "muted-foreground": "#ffffff", border: "#ffffff" },
    },
    { name: "light, black lines", theme: { ...LIGHT, border: "#000000" } },
    {
      name: "clear lines and cards",
      theme: { ...LIGHT, border: "#ffffff00", card: "#ffffff00" },
    },
    { name: "dark ground, white cards", theme: { ...DARK, card: "#ffffff" } },
    { name: "light ground, dark cards", theme: { ...LIGHT, card: "#0f172a" } },
  ].map((row) => {
    return { ...row, source: makeSource() };
  }),
];

type Painted = { color: string; surface: string };

/** A color over an opaque one, with everything that lets some through. */
function _paint({ color, surface }: Readonly<Painted>): string {
  // A card mixes in none of its highlight unless a traversal lights it.
  const [, plain = color] =
    /^color-mix\(in oklab, .+ 0%, (.+)\)$/.exec(color) ?? [];
  const [ink, behind] = [toRgba(plain), toRgba(surface)];
  const channels = (["r", "g", "b"] as const).map((channel) => {
    return Math.round(ink.a * ink[channel] + (1 - ink.a) * behind[channel])
      .toString(16)
      .padStart(2, "0");
  });
  return `#${channels.join("")}`;
}

function _getContrast({ color, surface }: Readonly<Painted>): number {
  return TextContrast.getContrastRatioFromColors({
    foreground: _paint({ color, surface }),
    background: surface,
  });
}

/** How strongly the words and the frame of a card stand out from it. */
function _readCard({
  card,
  ground,
}: Readonly<{ card: Element; ground: string }>) {
  const { background, color, border } = getStyle(card);
  const surface =
    background === "transparent"
      ? ground
      : _paint({ color: background, surface: ground });
  const tick = card.querySelector("span[aria-hidden]");
  // A card with ticks has no border: they are its frame.
  const frame = tick
    ? Object.entries(getStyle(tick)).find(([name]) => {
        return name.startsWith("border-");
      })![1]
    : border;
  const words = Array.from(card.querySelectorAll("li, div[style*='color']"));
  return {
    surface,
    title: _getContrast({ color, surface }),
    words: words.map((element) => {
      return _getContrast({ color: getStyle(element).color ?? color, surface });
    }),
    frame: _getContrast({ color: frame.split(/solid /)[1], surface }),
  };
}

/** How strongly a line, a label, a packet and an arrival stand out. */
function _readContrasts({ source, theme }: Readonly<Row>) {
  const plan = makeGraphPlan(() => {
    return {};
  }, theme);
  const drawn = drawFrames({ plan, frames: [150, 200], source });
  const [root, later] = [drawn.get(150)!, drawn.get(200)!];
  const shell = Array.from(root.querySelectorAll("div")).find((element) => {
    return getStyle(element).overflow || getStyle(element).background;
  })!;
  const surface = _paint({
    color: getStyle(shell).background,
    surface: "#000000",
  });
  const cards = Array.from(root.querySelectorAll("article")).map((card) => {
    return _readCard({ card, ground: surface });
  });
  const read = ({
    selector,
    name,
    from = root,
    behind = surface,
  }: Readonly<{
    selector: string;
    name: string;
    from?: Element;
    behind?: string;
  }>) => {
    const color = from.querySelector(selector)!.getAttribute(name)!;
    return _getContrast({ color, surface: behind });
  };
  return {
    cards,
    line: read({ selector: "svg > g path", name: "stroke" }),
    label: read({ selector: "svg text", name: "fill" }),
    rim: read({ selector: "[data-graph-packet-body] circle", name: "stroke" }),
    mark: read({
      selector: "[data-graph-arrival] line",
      name: "stroke",
      from: later,
      behind: cards[2].surface,
    }),
  };
}

test("words, packets and arrivals stand out from what is behind them", () => {
  ROWS.forEach((row) => {
    const { cards, label, rim, mark } = _readContrasts(row);
    assert.ok(label >= 4.5, `${row.name}: label ${label}`);
    assert.ok(rim >= 4.5, `${row.name}: rim ${rim}`);
    assert.ok(mark >= 4.5, `${row.name}: mark ${mark}`);
    cards.forEach(({ title, words }, index) => {
      const ratios = [title, ...words];
      const least = Math.min(...ratios);
      assert.ok(ratios.length >= 2);
      assert.ok(least >= 4.5, `${row.name}: card ${index} ${ratios}`);
    });
  });
});

test("lines and waiting cards stay quieter than cards, words and packets", () => {
  ROWS.forEach((row) => {
    const { cards, line, label, rim } = _readContrasts(row);
    const [sources, workspace, dashboard] = cards;
    assert.ok(line >= 1.15, `${row.name}: line ${line} is lost`);
    assert.ok(line <= sources.frame, `${row.name}: line ${line}`);
    assert.ok(line <= label && label <= rim, `${row.name}: label ${label}`);
    [sources, workspace, dashboard].forEach(({ frame, title }) => {
      assert.ok(frame >= 1.15, `${row.name}: frame ${frame} is lost`);
      assert.ok(frame <= title, `${row.name}: frame ${frame}`);
    });
  });
});

test("the frames of the cards that talk are clearly stronger than their lines", () => {
  BUILT_IN_THEME_IDS.forEach((themeId) => {
    const row = { name: themeId, source: makeSource({ themeId }) };
    const { cards, line } = _readContrasts(row);
    assert.ok(cards[0].frame >= 2 * line, `${themeId}: ${line}`);
    assert.ok(cards[2].frame < cards[0].frame, `${themeId}: Dashboard`);
  });
});
