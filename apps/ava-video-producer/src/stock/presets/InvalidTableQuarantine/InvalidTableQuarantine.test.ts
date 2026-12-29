import assert from "node:assert/strict";
import test from "node:test";
import { prop, propEq } from "@avandar/utils";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { registerStockPresetAssertions } from "../../../../tests/helpers/registerStockPresetAssertions";
import { SvgAttributes } from "../../../../tests/helpers/SvgAttributes";
import { InvalidTableQuarantine } from "./InvalidTableQuarantine";
import {
  DEFAULT_INPUT,
  FIXTURES,
  INVALID_INPUTS,
} from "./InvalidTableQuarantine.fixtures";
import type { PresetAssertions } from "../../../../tests/helpers/registerStockPresetAssertions";
import type { Input } from "./InvalidTableQuarantine.schema";

/**
 * The shape a marker names: the marked element itself, or the sketch-aware
 * shape inside a marked group.
 */
function _markedShape({
  markup,
  marker,
}: Readonly<{ markup: string; marker: string }>): string {
  const wrapped = markup.match(
    new RegExp(
      `<g [^>]*data-${marker}="[^"]*"[^>]*><(?:line|path|circle|rect|ellipse)\\b[^>]*>`,
    ),
  );
  return wrapped ? wrapped[0] : SvgAttributes.fromMarker({ markup, marker });
}

/** Every height a mark's relative path passes through. */
function _getMarkHeights(mark: string): number[] {
  const [start, ...steps] = [
    ...mark.match(/ d="([^"]*)"/)![1].matchAll(/[Mlm]\s?(\S+) (\S+)/g),
  ].map((match) => {
    return Number(match[2]);
  });
  return steps.reduce<number[]>(
    (heights, step) => {
      return [...heights, heights.at(-1)! + step];
    },
    [start],
  );
}

function _getMarkTop(mark: string): number {
  return Math.min(..._getMarkHeights(mark));
}

function _getMarkBottom(mark: string): number {
  return Math.max(..._getMarkHeights(mark));
}

function _render({
  frame,
  input,
}: Readonly<{ frame: number; input: Input }>): string {
  return renderToStaticMarkup(
    createElement(InvalidTableQuarantine, {
      frame,
      input,
      accent: "#6ee7c4",
      id: "test",
    }),
  );
}
test("completed or failed attempts keep the full shutter closed without a reload", () => {
  (["failed", "completed"] as const).forEach((outcome) => {
    const input = {
      ...DEFAULT_INPUT,
      attempt: { ...DEFAULT_INPUT.attempt, outcome },
      reload: { performed: false, rows: [] },
    };
    const shutter = _markedShape({
      markup: _render({ frame: 150, input: input }),
      marker: "read-shutter",
    });
    assert.equal(
      SvgAttributes.getNumberFromMarkup({
        attributes: shutter,
        name: "height",
      }),
      300,
    );
    assert.match(
      _render({ frame: 150, input: { ...input, showAttempt: false } }),
      /data-readable="false"/,
    );
  });
});
test("every literal displayed row is replaced before the shutter first opens", () => {
  const input = FIXTURES[3].input;
  [112, 113, 120, 150].forEach((frame) => {
    const markup = _render({ frame: frame, input: input });
    const rows = [
      ...markup.matchAll(/data-table-row="(\d+)" data-raw-value="([^"]*)"/g),
    ].map(([, index, value]) => {
      return [Number(index), value];
    });
    assert.deepEqual(rows, [
      [0, ""],
      [1, "X: 0"],
      [2, " "],
      [3, "Z: 8"],
    ]);
  });
  assert.equal(
    SvgAttributes.getNumberFromMarkup({
      attributes: _markedShape({
        markup: _render({ frame: 112, input: input }),
        marker: "read-shutter",
      }),
      name: "height",
    }),
    300,
  );
  assert.doesNotMatch(
    _render({ frame: 145, input: input }),
    /data-read-shutter/,
    "nothing of the shutter is left",
  );
});

import { registerStockDefaultTextAssertions } from "../../../../tests/helpers/registerStockDefaultTextAssertions";
import { registerStockTextLayoutAssertions } from "../../../../tests/helpers/registerStockTextLayoutAssertions/registerStockTextLayoutAssertions";
import { invalidTableQuarantineContract } from "./InvalidTableQuarantine.contract";
import { inputSchema } from "./InvalidTableQuarantine.schema";

function _getVisibleTexts({
  input,
  frame,
}: Readonly<{ input: Input; frame: number }>): string[] {
  const isReadable = frame < 15 || (frame >= 145 && input.reload.performed);
  return [
    isReadable ? input.labels.readable : input.labels.blocked,
    isReadable ? input.labels.readable : input.labels.invalid,
    ...(frame >= 112 && input.reload.performed ? [input.labels.reload] : []),
  ];
}
const options = {
  inputSchema,
  defaultInput: DEFAULT_INPUT,
  fixtures: FIXTURES,
  invalidInputs: INVALID_INPUTS,
  contract: invalidTableQuarantineContract,
  render: _render,
  excludedTextFields: [
    "id",
    "entityId",
    "requestedIds",
    "firstOperationId",
    "outcome",
    "rule",
    "nullPolicy",
    "replacement",
    "originalRows",
    "rows",
  ],
  getVisibleTexts: _getVisibleTexts,
  textFrames: [30, 90, 150],
} satisfies PresetAssertions<Input>;
registerStockPresetAssertions(options);
registerStockTextLayoutAssertions({
  ...options,
  // A clip only takes paint away, so the whole text is the stricter check.
  render: (stage) => {
    return _render(stage).replaceAll(/ clip-path="[^"]*"/g, "");
  },
});
registerStockDefaultTextAssertions({
  contract: options.contract,
  expectedTextPaths: [
    ["labels", "readable"],
    ["labels", "invalid"],
    ["labels", "blocked"],
    ["labels", "reload"],
  ],
  suppliedInputs: FIXTURES.map(prop("input")),
});

test("the shutter is fully closed before the attempted value shows", () => {
  const closed = _render({ frame: 28, input: DEFAULT_INPUT }),
    mutated = _render({ frame: 29, input: DEFAULT_INPUT });
  assert.equal(
    SvgAttributes.getNumberFromMarkup({
      attributes: _markedShape({
        markup: closed,
        marker: "read-shutter",
      }),
      name: "height",
    }),
    300,
  );
  assert.match(closed, /data-raw-value="B: 4"/);
  assert.doesNotMatch(closed, /data-raw-value="B: 9"/);
  assert.match(mutated, /data-raw-value="B: 9"/);
  assert.equal(
    SvgAttributes.getNumberFromMarkup({
      attributes: _markedShape({
        markup: mutated,
        marker: "read-shutter",
      }),
      name: "height",
    }),
    300,
  );
  const replacement = _render({ frame: 112, input: FIXTURES[3].input });
  assert.doesNotMatch(replacement, /data-raw-value="B: 9"/);
  const reopened = _render({ frame: 145, input: FIXTURES[3].input });
  // The attempted value is painted as well, but outside of the table.
  const [covered] = replacement.split("<g data-attempted-row=");
  ["", "X: 0", " ", "Z: 8"].forEach((value) => {
    assert.ok(covered.includes(`data-raw-value="${value}"`));
    assert.ok(!covered.includes(`data-literal-value="${value}"`));
    assert.ok(reopened.includes(`data-literal-value="${value}"`));
  });
});

test("both validity captions agree at closure and reopening boundaries", () => {
  [14, 15, 28, 29, 111, 112, 122, 143, 144, 145].forEach((frame) => {
    const markup = _render({ frame: frame, input: DEFAULT_INPUT });
    const readable = frame === 14 || frame === 145;
    assert.equal(
      (markup.match(/aria-label="Readable"/g) || []).length,
      readable ? 2 : 0,
    );
    assert.equal(
      (markup.match(/aria-label="Read blocked"/g) || []).length,
      readable ? 0 : 1,
    );
    assert.equal(
      (markup.match(/aria-label="Invalid until complete reload"/g) || [])
        .length,
      readable ? 0 : 1,
    );
    assert.match(markup, new RegExp(`data-readable="${readable}"`));
  });
});

test("hidden completed attempts remain visibly invalid across all non-reload boundaries", () => {
  const input = {
    ...DEFAULT_INPUT,
    attempt: { ...DEFAULT_INPUT.attempt, outcome: "completed" as const },
    reload: { performed: false, rows: [] },
    showAttempt: false,
  };
  [15, 28, 29, 111, 112, 122, 144, 145, 150, 179].forEach((frame) => {
    const markup = _render({ frame: frame, input: input });
    assert.doesNotMatch(markup, /aria-label="Readable"/);
    assert.match(markup, /aria-label="Read blocked"/);
    assert.match(markup, /aria-label="Invalid until complete reload"/);
  });
});

test("the attempt keeps its own fainter mark beside the completed reload", async () => {
  const { invalidTableQuarantineContract: correctionContract } =
    await import("./InvalidTableQuarantine.contract");
  const { InvalidTableQuarantine: Component } =
    await import("./InvalidTableQuarantine");
  Array.from([
    correctionContract.defaultInput,
    correctionContract.fixtures.find(propEq("id", "dense"))!.input,
  ]).forEach((source) => {
    const input = {
      ...source,
      reload: { ...source.reload, performed: true },
      showAttempt: true,
    };
    const markup = renderToStaticMarkup(
      createElement(Component, {
        input,
        frame: 150,
        accent: "#9fefca",
        id: "correction",
      }),
    );
    const [attempt, reload] = ["attempt-outcome", "reload-outcome"].map(
      (marker) => {
        return _markedShape({ markup, marker });
      },
    );
    assert.match(attempt, / opacity="0\.4"/, "the attempt is in the past");
    assert.doesNotMatch(reload, /opacity=/, "the reload is not");
    assert.ok(
      _getMarkBottom(attempt) < _getMarkTop(reload),
      "neither outcome is drawn over the other",
    );
    assert.match(markup, /data-readable="true"/);
  });
});
