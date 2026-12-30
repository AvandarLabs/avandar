/**
 * Behavioral, contract, and text-layout coverage for actor-attribution-split.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { propEq, prop } from "@avandar/utils";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { registerStockPresetAssertions } from "../../../../tests/helpers/registerStockPresetAssertions";
import { registerStockTextLayoutAssertions } from "../../../../tests/helpers/registerStockTextLayoutAssertions/registerStockTextLayoutAssertions";
import { SvgAttributes } from "../../../../tests/helpers/SvgAttributes";
import { ActorAttributionSplit } from "./ActorAttributionSplit";
import { actorAttributionSplitContract } from "./ActorAttributionSplit.contract";
import {
  DEFAULT_INPUT,
  fixtures,
  invalidInputs,
} from "./ActorAttributionSplit.fixtures";
import { inputSchema, type Input } from "./ActorAttributionSplit.schema";
import type { PresetAssertions } from "../../../../tests/helpers/registerStockPresetAssertions";

function _render({
  frame,
  input = DEFAULT_INPUT,
}: Readonly<{ frame: number; input?: Input }>): string {
  return renderToStaticMarkup(
    createElement(ActorAttributionSplit, {
      frame,
      input,
      accent: "#65d6ad",
      id: "packet22",
    }),
  );
}
const options = {
  inputSchema,
  fixtures,
  render: _render,
  excludedTextFields: [
    "id",
    "individualAccountId",
    "sharedAccountId",
    "collaboratorId",
    "phase",
  ],
  getVisibleTexts: ({ input }: Readonly<{ input: Input }>) => {
    return [
      ...input.collaborators.map(prop("label")),
      ...input.accounts.map(prop("label")),
      ...input.events.map(prop("label")),
      ...Object.values(input.copy),
    ];
  },
} satisfies Pick<
  PresetAssertions<Input>,
  | "inputSchema"
  | "fixtures"
  | "render"
  | "excludedTextFields"
  | "getVisibleTexts"
>;
registerStockPresetAssertions({
  ...options,
  defaultInput: DEFAULT_INPUT,
  invalidInputs,
  contract: actorAttributionSplitContract,
});
registerStockTextLayoutAssertions({
  ...options,
  getVisibleTexts: ({
    input,
    frame,
  }: Readonly<{ input: Input; frame: number }>) => {
    return frame >= 141 ? options.getVisibleTexts({ input: input }) : [];
  },
});

test("historical shared attribution survives separation and later accounts", () => {
  [DEFAULT_INPUT, fixtures[3].input].forEach((input) => {
    [60, 95, 140, 150, 167].forEach((frame) => {
      const markup = _render({ frame: frame, input: input });
      input.events.forEach((event) => {
        const account =
          event.phase === "shared"
            ? input.sharedAccountId
            : input.collaborators.find(propEq("id", event.collaboratorId))
                ?.individualAccountId;
        assert.match(
          markup,
          new RegExp(`data-event="${event.id}" data-account="${account}"`),
        );
      });
    });
  });
  assert.doesNotMatch(_render({ frame: 150 }), /data-action-guide=/);
  assert.doesNotMatch(
    _render({ frame: 25, input: fixtures[3].input }),
    /data-action-guide=/,
  );
});
test("marks travel from a stamp into an initially empty record", () => {
  assert.match(_render({ frame: 0 }), /data-event="event-1"[^>]*opacity="0"/);
  assert.doesNotMatch(_render({ frame: 19 }), /data-record-mark=/);
  const [start, held] = [20, 60].map((frame) => {
    const markup = _render({ frame });
    return SvgAttributes.fromMarker({ markup, marker: "record-mark" });
  });
  assert.notEqual(start, held);
  const row = SvgAttributes.getNumberFromMarkup({
    attributes: held,
    name: "cy",
  });
  assert.equal(row, 188);
  assert.match(_render({ frame: 70 }), /data-shared-stamp="true" opacity="0\./);
});

test("marks travel even when optional action guides are hidden", () => {
  const input = { ...DEFAULT_INPUT, showActionGuides: false };
  [25, 50, 102, 124].forEach((frame, index) => {
    const markup = _render({ frame, input });
    const { id } = input.events[index];
    assert.ok(markup.includes(`data-record-mark="${id}"`));
    assert.match(markup, new RegExp(`data-event="${id}"[^>]*opacity="0"`));
    assert.doesNotMatch(markup, /data-action-guide=/);
  });
});

test("historical accounts retain the actual shared label under reordered actions", () => {
  const input = {
    ...DEFAULT_INPUT,
    events: [
      DEFAULT_INPUT.events[1],
      DEFAULT_INPUT.events[0],
      DEFAULT_INPUT.events[3],
      DEFAULT_INPUT.events[2],
    ],
    accounts: DEFAULT_INPUT.accounts.map((account) => {
      return {
        ...account,
        label: ` ${account.label} `,
      };
    }),
    showActionGuides: false,
  };
  assert.equal(inputSchema.safeParse(input).success, true);
  [60, 95, 140, 150].forEach((frame) => {
    const markup = _render({ frame: frame, input: input });
    input.events.slice(0, 2).forEach((event) => {
      const record = markup
        .slice(markup.indexOf(`data-event="${event.id}"`) + 11)
        .split("data-event=")[0];
      assert.ok(record.includes('aria-label=" Shared demo account "'));
      assert.ok(!record.includes('aria-label=" Demo account A "'));
      assert.ok(!record.includes('aria-label=" Demo account B "'));
    });
  });
});
