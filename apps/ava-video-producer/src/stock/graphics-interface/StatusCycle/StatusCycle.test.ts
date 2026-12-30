import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { z } from "zod";
import {
  BUILT_IN_VIDEO_THEMES,
  BUILT_IN_VIDEO_THEME_IDS,
} from "../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeProvider } from "../../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { stockRequestSchema } from "../../contracts/stockRequestSchema/stockRequestSchema";
import { statusCycleContract } from "../../presets/StatusCycle/StatusCycle.contract";
import {
  STATUS_CYCLE_DEFAULT_INPUT,
  statusCycleChangedInput,
  statusCycleDenseInput,
} from "../../presets/StatusCycle/StatusCycle.fixtures";
import { StockGraphic } from "../../StockGraphic/StockGraphic";
import { getRenderedTextFitReport } from "../../textFit/getRenderedTextFitReport/getRenderedTextFitReport";
import type { VideoThemeSource } from "../../../videoTheme/videoTheme.types";
import type { StockRequest } from "../../contracts/StockContract.types";
import type { StatusCycleInput } from "../../presets/StatusCycle/StatusCycle.schema";

const LEGACY_INPUT = {
  states: STATUS_CYCLE_DEFAULT_INPUT.states,
  showProgress: true,
};

const SUCCESS_AT_120 = {
  ...LEGACY_INPUT,
  states: [
    ...LEGACY_INPUT.states.slice(0, 2),
    { ...LEGACY_INPUT.states[2], at: 120 },
  ],
  terminalOutcome: "success" as const,
};

const FAILED_INPUT = {
  ...LEGACY_INPUT,
  states: [
    ...LEGACY_INPUT.states.slice(0, 2),
    { ...LEGACY_INPUT.states[2], label: "Failed" },
  ],
};

const EXPLICIT_NEUTRAL_INPUT: StatusCycleInput = {
  ...FAILED_INPUT,
  terminalOutcome: "neutral",
};

const CHECK_PATH_START = 'd="M252 281 l';

const LINEAR_TRAVEL: VideoThemeSource = {
  library: BUILT_IN_VIDEO_THEMES,
  themeId: "classic",
  scope: {
    patches: [
      {
        other: {
          video: { semantic: { motion: { travel: { easing: [0, 0, 1, 1] } } } },
        },
      },
    ],
  },
};

const SLOW_CLASSIC: VideoThemeSource = {
  library: BUILT_IN_VIDEO_THEMES,
  themeId: "classic",
  scope: {
    patches: [{ other: { video: { atomic: { tempo: { md: 0.8 } } } } }],
  },
};

function _render({
  frame,
  input,
  source,
}: Readonly<{
  frame: number;
  input?: StatusCycleInput;
  source?: VideoThemeSource;
}>): string {
  const graphic = createElement(StockGraphic, {
    preset: "status-cycle",
    input,
    frame,
  });
  if (!source) {
    return renderToStaticMarkup(graphic);
  }
  return renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source,
      element: "none",
      children: graphic,
    }),
  );
}

function _readProgress(svg: string) {
  const widths = Array.from(
    svg.matchAll(/<rect x="212" y="363" width="([^"]+)"/g),
    (rect) => {
      return Number(rect[1]);
    },
  );
  const percent = svg.match(/(?:>|aria-label=")(\d+)%[<"]/);
  return { widths, percent: percent ? Number(percent[1]) : undefined };
}

function _assertTrackMatchesPercent(
  progress: ReturnType<typeof _readProgress>,
): number {
  const {
    widths: [track, fill],
    percent,
  } = progress;
  assert.equal(track, 536);
  assert.ok(percent !== undefined && percent >= 0);
  assert.ok(Math.abs(fill - (track * percent) / 100) <= 1);
  return percent;
}

function _assertState({
  svg,
  state,
  index,
  icon,
}: Readonly<{
  svg: string;
  state: StatusCycleInput["states"][number];
  index: number;
  icon: "busy" | "check" | "dot";
}>): void {
  const fragment = JSDOM.fragment(svg);
  const activeText = fragment.querySelectorAll(
    'g[opacity]:not([opacity="0"]) > text:is([x="338"], [data-text-slot^="states."])',
  );
  const visibleCopy = Array.from(activeText, (text) => {
    assert.equal(text.parentElement?.getAttribute("opacity"), "1");
    return text.textContent;
  });
  assert.deepEqual(visibleCopy, [state.label, state.detail]);
  const x = 252 + 230 * index;
  const diamonds = Array.from(
    fragment.querySelectorAll("polygon"),
    (marker) => {
      return marker.getAttribute("points");
    },
  );
  assert.deepEqual(diamonds, [`${x},505 ${x + 6},511 ${x},517 ${x - 6},511`]);
  const timelineLabels = fragment.querySelectorAll(
    'text[y="516"], text[data-text-slot^="timeline."]',
  );
  assert.equal(
    fragment.querySelectorAll('circle[cy="511"]').length,
    timelineLabels.length - 1,
  );
  assert.equal(svg.includes('pathLength="1"'), icon === "busy");
  assert.equal(svg.includes(CHECK_PATH_START), icon === "check");
  assert.equal(svg.includes('<circle cx="267" cy="281" r="7"'), icon === "dot");
}

test("the default switches panel copy, icon and marker on each cue", () => {
  const frames = [
    54, 55, 56, 57, 58, 109, 110, 111, 112, 113, 114, 115, 116, 117,
  ];
  frames.forEach((frame) => {
    const index = frame < 55 ? 0 : frame < 113 ? 1 : 2;
    const icon = frame < 55 ? "dot" : frame < 113 ? "busy" : "check";
    _assertState({
      svg: _render({ frame }),
      state: LEGACY_INPUT.states[index],
      index,
      icon,
    });
  });
});

test("the alternate explicit success first shows its check and full track at f120", () => {
  const before = _render({ frame: 119, input: SUCCESS_AT_120 });
  assert.deepEqual(_readProgress(before), {
    widths: [536, 530.64],
    percent: 99,
  });
  const terminal = _render({ frame: 120, input: SUCCESS_AT_120 });
  _assertState({
    svg: terminal,
    state: SUCCESS_AT_120.states[2],
    index: 2,
    icon: "check",
  });
  assert.deepEqual(_readProgress(terminal), {
    widths: [536, 536],
    percent: 100,
  });
});

test("the painted track matches the bounded integer at every frame", () => {
  for (let frame = 0; frame < 180; frame++) {
    const progress = _readProgress(_render({ frame }));
    const percent = _assertTrackMatchesPercent(progress);
    assert.ok(
      frame < 113 ? percent <= 99 : percent === 100,
      `percent at frame ${frame} was ${percent}`,
    );
  }
  assert.equal(_readProgress(_render({ frame: 58 })).percent, 0);
  assert.equal(
    _readProgress(_render({ frame: 59, source: LINEAR_TRAVEL })).percent,
    2,
  );
  assert.equal(_readProgress(_render({ frame: 112 })).percent, 99);
});

test("explicit neutral paints a dot and retains 99% on f113", () => {
  const svg = _render({ frame: 113, input: EXPLICIT_NEUTRAL_INPUT });
  assert.deepEqual(
    { ..._readProgress(svg), hasCheck: svg.includes(CHECK_PATH_START) },
    { widths: [536, 530.64], percent: 99, hasCheck: false },
  );
  assert.match(svg, /<circle cx="267" cy="281" r="7"/);
});

test("neutral inputs match paint to percent on every frame and hold 99% after processing", () => {
  [FAILED_INPUT, LEGACY_INPUT, EXPLICIT_NEUTRAL_INPUT].forEach((input) => {
    for (let frame = 0; frame < 180; frame++) {
      const svg = _render({ frame, input });
      const progress = _readProgress(svg);
      const percent = _assertTrackMatchesPercent(progress);
      assert.ok(percent <= 99, `neutral percent at frame ${frame}`);
      assert.equal(
        svg.includes(CHECK_PATH_START),
        false,
        `check at frame ${frame}`,
      );
      if (frame >= 112) {
        assert.deepEqual(progress, { widths: [536, 530.64], percent: 99 });
      }
      if ([113, 124, 150].includes(frame)) {
        _assertState({ svg, state: input.states[2], index: 2, icon: "dot" });
      }
    }
  });
});

test("the two-state variant switches on f100 without a spinner or progress paint", () => {
  [99, 100, 101].forEach((frame) => {
    const svg = _render({ frame, input: statusCycleChangedInput });
    const index = frame < 100 ? 0 : 1;
    _assertState({
      svg,
      state: statusCycleChangedInput.states[index],
      index,
      icon: "dot",
    });
    assert.deepEqual(_readProgress(svg), { widths: [], percent: undefined });
    assert.match(svg, />SAMPLE TASK</);
  });
});

test("the two-state neutral terminal retains zero with progress enabled", () => {
  const svg = _render({
    frame: 150,
    input: { ...statusCycleChangedInput, showProgress: true },
  });
  assert.deepEqual(_readProgress(svg), { widths: [536, 0], percent: 0 });
});

test("hidden progress enrolls no numeric text fit slot", () => {
  const slots = new Set<string>();
  getRenderedTextFitReport({
    request: { preset: "status-cycle", input: statusCycleChangedInput },
    outerSource: { library: BUILT_IN_VIDEO_THEMES, themeId: "inter-studio" },
    frames: [99, 100, 101],
    onSlot: ({ slotId }) => {
      slots.add(slotId);
    },
  });
  assert.equal(slots.has("progress"), false);
  assert.equal(slots.has("displayCopy.sampleTask"), true);
});

test("dense cues remain readable from f135 through f166 at the slowest tempo", () => {
  const options = { input: statusCycleDenseInput, source: SLOW_CLASSIC };
  const settled = _render({ ...options, frame: 150 });
  for (let frame = 110; frame <= 166; frame++) {
    const svg = _render({ ...options, frame });
    if (frame === 110) {
      assert.doesNotMatch(svg, /<g opacity="1"[^>]*><text x="338"/);
      continue;
    }
    const index = frame < 123 ? 0 : frame < 135 ? 1 : 2;
    const icon = frame < 123 ? "dot" : frame < 135 ? "busy" : "check";
    _assertState({
      svg,
      state: statusCycleDenseInput.states[index],
      index,
      icon,
    });
    if (frame >= 150) {
      assert.equal(svg, settled, `pose at frame ${frame}`);
    }
    if (frame === 126 || frame === 134) {
      assert.equal(_readProgress(svg).percent, frame === 126 ? 0 : 99);
    }
  }
});

test("backward and shuffled seeks reproduce direct poses for each authored input", () => {
  const inputs = [
    undefined,
    statusCycleDenseInput,
    statusCycleChangedInput,
    FAILED_INPUT,
    LEGACY_INPUT,
    SUCCESS_AT_120,
    EXPLICIT_NEUTRAL_INPUT,
  ];
  const shuffled = [
    113, 54, 150, 55, 135, 56, 120, 57, 123, 58, 124, 99, 134, 100, 119, 101,
    117, 109, 116, 110, 115, 111, 114, 112, 166,
  ];
  const frames = [...shuffled].sort((a, b) => {
    return a - b;
  });
  inputs.forEach((input) => {
    const direct = new Map(
      frames.map((frame) => {
        return [frame, _render({ frame, input })];
      }),
    );
    [frames, [...frames].reverse(), shuffled].forEach((order) => {
      order.forEach((frame) => {
        assert.equal(
          _render({ frame, input }),
          direct.get(frame),
          `pose at frame ${frame}`,
        );
      });
    });
  });
});

BUILT_IN_VIDEO_THEME_IDS.forEach((themeId) => {
  test(`dense success under ${themeId} paints final copy, check, current marker and 100%`, () => {
    const source = { library: BUILT_IN_VIDEO_THEMES, themeId };
    [135, 150].forEach((frame) => {
      const svg = _render({ frame, input: statusCycleDenseInput, source });
      _assertState({
        svg,
        state: statusCycleDenseInput.states[2],
        index: 2,
        icon: "check",
      });
      assert.deepEqual(_readProgress(svg), {
        widths: [536, 536],
        percent: 100,
      });
    });
  });
});

test("runtime requests and exported JSON Schema preserve an optional explicit outcome", () => {
  const jsonSchema = z.fromJSONSchema(statusCycleContract.jsonSchema);
  [LEGACY_INPUT, SUCCESS_AT_120, EXPLICIT_NEUTRAL_INPUT].forEach((input) => {
    const request = JSON.parse(
      JSON.stringify({ preset: "status-cycle", input }),
    ) as StockRequest;
    assert.deepEqual(stockRequestSchema.parse(request).input, input);
    assert.deepEqual(jsonSchema.parse(request.input), input);
  });
  const invalid = { ...LEGACY_INPUT, terminalOutcome: "Complete" };
  assert.equal(
    stockRequestSchema.safeParse({ preset: "status-cycle", input: invalid })
      .success,
    false,
  );
  assert.equal(jsonSchema.safeParse(invalid).success, false);
});

test("the editor offers both explicit terminal outcomes", () => {
  const control = statusCycleContract.controls.find(({ path }) => {
    return path === "terminalOutcome";
  });
  assert.ok(control?.kind === "select" && "options" in control);
  assert.deepEqual(
    control.options.map(({ value }) => {
      return value;
    }),
    ["success", "neutral"],
  );
});
