import assert from "node:assert/strict";
import test from "node:test";
import { prop, propEq } from "@avandar/utils";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { registerStockDefaultTextAssertions } from "../../../../tests/helpers/registerStockDefaultTextAssertions";
import {
  registerStockPresetAssertions,
  type PresetAssertions,
} from "../../../../tests/helpers/registerStockPresetAssertions";
import { registerStockTextLayoutAssertions } from "../../../../tests/helpers/registerStockTextLayoutAssertions/registerStockTextLayoutAssertions";
import { SvgAttributes } from "../../../../tests/helpers/SvgAttributes";
import { EntitySpineAssembly } from "./EntitySpineAssembly";
import { entitySpineAssemblyContract } from "./EntitySpineAssembly.contract";
import { DEFAULT_INPUT, FIXTURES } from "./EntitySpineAssembly.fixtures";
import { type Input, inputSchema } from "./EntitySpineAssembly.schema";
import { INVALID_INPUTS } from "./rejectedInputs.constants";

function _render({
  frame,
  input,
}: Readonly<{ frame: number; input: Input }>): string {
  return renderToStaticMarkup(
    createElement(EntitySpineAssembly, {
      frame,
      input,
      accent: "#6ee7c4",
      id: "test",
    }),
  );
}

test("one spine row per entity receives sum or null without source fan-out", () => {
  const getRows = (input: Input) => {
    return [
      ..._render({ frame: 150, input: input }).matchAll(
        /data-entity-row="([^"]*)" data-value="([^"]*)"/g,
      ),
    ].map(([, id, value]) => {
      return [id, value];
    });
  };
  assert.deepEqual(getRows(DEFAULT_INPUT), [
    ["a", "5"],
    ["b", "4"],
    ["c", "null"],
  ]);
  assert.deepEqual(getRows(FIXTURES[3].input), [
    ["a", "12"],
    ["b", "4"],
    ["c", "null"],
  ]);
  assert.deepEqual(getRows(FIXTURES[1].input), [
    ["a", "0"],
    ["b", "null"],
  ]);
  assert.deepEqual(getRows(FIXTURES[2].input), [
    ["aaaaaaaaaa", "700"],
    ["bbbbbbbbbb", "null"],
    ["cccccccccc", "null"],
    ["dddddddddd", "null"],
  ]);
  assert.match(
    _render({ frame: 150, input: FIXTURES[1].input }),
    />0<\/tspan>/,
  );
  assert.doesNotMatch(
    _render({ frame: 150, input: FIXTURES[1].input }),
    /data-observation-row=/,
  );
});

function _getVisibleTexts({
  input,
  frame,
}: Readonly<{ input: Input; frame: number }>): string[] {
  return [
    input.copy.context,
    frame >= 140 ? input.copy.after : input.copy.before,
    input.field.label,
    input.field.unit,
    ...input.entities.map(prop("label")),
    ...(frame >= 135 &&
    input.entities.some((entity) => {
      return !input.observations.some(propEq("entityId", entity.id));
    })
      ? [input.field.missingLabel]
      : []),
  ];
}

const options = {
  inputSchema,
  defaultInput: DEFAULT_INPUT,
  fixtures: FIXTURES,
  invalidInputs: INVALID_INPUTS,
  contract: entitySpineAssemblyContract,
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

registerStockTextLayoutAssertions(options);

registerStockDefaultTextAssertions({
  contract: options.contract,
  expectedTextPaths: [
    ["entities", 0, "label"],
    ["entities", 1, "label"],
    ["entities", 2, "label"],
    ["field", "label"],
    ["field", "unit"],
    ["field", "missingLabel"],
    ["copy", "context"],
    ["copy", "before"],
    ["copy", "after"],
  ],
  suppliedInputs: FIXTURES.map(prop("input")),
});

test("observation IDs preserve the accepted empty, Unicode, whitespace and 12-character boundary", () => {
  ["", " ", "雪", "界".repeat(12)].forEach((id) => {
    const input = inputSchema.parse({
      ...DEFAULT_INPUT,
      observations: [{ id, entityId: "a", value: 0 }],
    });
    const markup = _render({ frame: 150, input: input });
    assert.ok(markup.includes(`data-observation-row="${id}"`));
    assert.ok(markup.includes(`data-literal-value="${id}"`));
    assert.match(markup, /aria-label="0"/);
    assert.match(markup, /aria-label="No observation"/);
  });
  assert.equal(
    inputSchema.safeParse({
      ...DEFAULT_INPUT,
      observations: [{ id: "界".repeat(13), entityId: "a", value: 0 }],
    }).success,
    false,
  );
  assert.equal(
    inputSchema.safeParse({
      ...DEFAULT_INPUT,
      observations: [
        { id: "", entityId: "a", value: 0 },
        { id: "", entityId: "b", value: 1 },
      ],
    }).success,
    false,
  );
});

test("every literal entity key stays on the same four-row spine through a seven-row concentration", () => {
  const input = FIXTURES[2].input;
  [48, 72, 105, 120, 150].forEach((frame) => {
    const markup = _render({ frame: frame, input: input });
    assert.equal((markup.match(/data-entity-row=/g) || []).length, 4);
    assert.equal((markup.match(/data-observation-row=/g) || []).length, 7);
    const bodies = [
      ...markup.matchAll(/<rect data-spine-body="([^"]*)"([^>]*)>/g),
    ].map(([, id, attrs]) => {
      return [
        id,
        SvgAttributes.getNumberFromMarkup({ attributes: attrs, name: "x" }),
        SvgAttributes.getNumberFromMarkup({ attributes: attrs, name: "y" }),
      ];
    });
    assert.deepEqual(bodies, [
      ["aaaaaaaaaa", 460, 120],
      ["bbbbbbbbbb", 460, 220],
      ["cccccccccc", 460, 320],
      ["dddddddddd", 460, 420],
    ]);
  });
  const hold = _render({ frame: 150, input: input });
  assert.match(hold, /aria-label="700"/);
  assert.equal((hold.match(/aria-label="界{24}"/g) || []).length >= 3, true);
});

function _getContribution({
  markup,
  id,
}: Readonly<{ markup: string; id: string }>) {
  const body = markup.match(
    new RegExp(`<g data-spine-contribution="${id}"[^>]*>([\\s\\S]*?</text>)`),
  )?.[1];
  assert.ok(body, `Numeric contribution ${id} is drawn.`);
  const rectangle = SvgAttributes.fromMarker({
    markup: body,
    marker: "contribution-body",
  });
  return {
    x: SvgAttributes.getNumberFromMarkup({ attributes: rectangle, name: "x" }),
    y: SvgAttributes.getNumberFromMarkup({ attributes: rectangle, name: "y" }),
    height: SvgAttributes.getNumberFromMarkup({
      attributes: rectangle,
      name: "height",
    }),
    body,
  };
}

/** The upper left corner of one copy of the default input. */
function _getCorner(shot: Readonly<{ id: string; frame: number }>): number[] {
  const markup = _render({ frame: shot.frame, input: DEFAULT_INPUT });
  const { x, y } = _getContribution({ markup, id: shot.id });
  return [Math.round(x), y];
}

test("numeric values go from their record into their row and close up to its sum", () => {
  assert.deepEqual(_getCorner({ id: "o2", frame: 33 }), [286, 182]);
  assert.deepEqual(_getCorner({ id: "o2", frame: 75 }), [431, 168]);
  const [firstY, secondY] = ["o1", "o2"].map((id) => {
    return _getCorner({ id, frame: 95 })[1];
  });
  assert.equal(secondY - firstY, 22.5);
  assert.equal((firstY + secondY) / 2 + 9, 173);
  const held = _render({ frame: 75, input: DEFAULT_INPUT });
  const { body } = _getContribution({ markup: held, id: "o2" });
  assert.match(body, />3<\/tspan>/);
  assert.ok(
    held.lastIndexOf("data-spine-body=") <
      held.indexOf("data-spine-contribution="),
  );
  const collapsed = _render({ frame: 105, input: DEFAULT_INPUT });
  assert.match(collapsed, /<g data-spine-sum="a"[^>]*>[\s\S]*?aria-label="5"/);
});

test("all seven concentrated numeric values count one after the other, each whole", () => {
  const { input } = FIXTURES[2];
  input.observations.forEach(({ id }, index) => {
    const markup = _render({ frame: 38 + 10 * index, input });
    const { x, y, height, body } = _getContribution({ markup, id });
    assert.deepEqual([Math.round(x), y, height], [417, 130, 18]);
    assert.match(body, />100<\/tspan>/);
    assert.equal((markup.match(/data-spine-contribution=/g) || []).length, 1);
    assert.equal((markup.match(/data-entity-row=/g) || []).length, 4);
    assert.equal((markup.match(/data-observation-row=/g) || []).length, 7);
    const [, sum] = markup.split('data-spine-sum="aaaaaaaaaa"');
    assert.ok(sum.includes(`aria-label="${100 * (index + 1)}"`));
  });
});

test("foreground copies remain disjoint until one sum takes their place", () => {
  Array.from({ length: 252 }, (_, index) => {
    return 33 + index / 4;
  }).forEach((frame) => {
    const markup = _render({ frame, input: DEFAULT_INPUT });
    const copies = DEFAULT_INPUT.observations.map(({ id }) => {
      return _getContribution({ markup, id });
    });
    copies.slice(1).forEach(({ y }, index) => {
      assert.ok(copies[index].y + copies[index].height < y, `f${frame}`);
    });
  });
  const collapsed = _render({ frame: 96, input: DEFAULT_INPUT });
  assert.doesNotMatch(collapsed, /data-contribution-body=/);
  assert.match(collapsed, /data-spine-sum=/);
});
