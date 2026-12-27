import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { registerStockPresetAssertions } from "../../../../tests/helpers/registerStockPresetAssertions";
import { RevisionRestore } from "./RevisionRestore";
import { revisionRestoreContract } from "./RevisionRestore.contract";
import { DEFAULT_INPUT, FIXTURES } from "./RevisionRestore.fixtures";
import { inputSchema, type Input } from "./RevisionRestore.schema";

function _render({
  frame,
  input,
}: Readonly<{ frame: number; input: Input }>): string {
  return renderToStaticMarkup(
    createElement(
      "svg",
      {},
      createElement(RevisionRestore, {
        frame,
        input,
        id: "test",
        accent: "#65e2bf",
      }),
    ),
  );
}
function _texts({
  input,
  frame,
}: Readonly<{ input: Input; frame: number }>): string[] {
  return [
    input.artifactLabel,
    input.statusLabels.history,
    frame < 91 ? input.statusLabels.current : input.statusLabels.restored,
    ...input.revisions.flatMap((revision) => {
      return [
        ...revision.content,
        ...(input.showVersionLabels ? [revision.label] : []),
      ];
    }),
  ];
}
registerStockPresetAssertions({
  inputSchema,
  defaultInput: DEFAULT_INPUT,
  fixtures: FIXTURES,
  contract: revisionRestoreContract,
  render: _render,
  excludedTextFields: ["id", "restoreRevisionId", "surface"],
  getVisibleTexts: _texts,
  textFrames: [36, 150],
  invalidInputs: [
    {},
    { ...DEFAULT_INPUT, extra: true },
    { ...DEFAULT_INPUT, restoreRevisionId: "missing" },
    { ...DEFAULT_INPUT, restoreRevisionId: "v3" },
    {
      ...DEFAULT_INPUT,
      revisions: DEFAULT_INPUT.revisions.map((revision) => {
        return {
          ...revision,
          id: "same",
        };
      }),
    },
    {
      ...DEFAULT_INPUT,
      revisions: DEFAULT_INPUT.revisions.map((revision) => {
        return {
          ...revision,
          content: ["same"],
        };
      }),
    },
  ],
});
test("restored current contents equal the selected earlier snapshot while every historical snapshot stays", () => {
  const before = _render({ frame: 36, input: DEFAULT_INPUT });
  const after = _render({ frame: 150, input: DEFAULT_INPUT });
  assert.match(before, /data-current-content="Field summary\|Next steps"/);
  assert.match(after, /data-current-content="Field notes\|Open questions"/);
  assert.equal([...after.matchAll(/data-history-id=/g)].length, 3);
  assert.match(after, /data-history-id="v3"/);
  assert.doesNotMatch(before, /data-change-notch=/);
  assert.equal([...after.matchAll(/data-change-notch=/g)].length, 2);
  assert.equal(
    [...before.matchAll(/<rect[^>]*data-history-id=[^>]*>/g)]
      .map(([value]) => {
        return value;
      })
      .join(),
    [...after.matchAll(/<rect[^>]*data-history-id=[^>]*>/g)]
      .map(([value]) => {
        return value;
      })
      .join(),
  );
});
test("an empty earlier ID can replace three lines with one without deleting later versions", () => {
  (["page", "slate"] as const).forEach((surface) => {
    const input: Input = {
      ...DEFAULT_INPUT,
      surface,
      showStorageDrawer: false,
      restoreRevisionId: "",
      revisions: [
        { id: "", label: "Old", content: ["Only line"] },
        { id: "空 間", label: "Later", content: ["One", "Two", "Three"] },
      ],
    };
    const after = _render({ frame: 150, input: input });
    assert.match(after, /data-current-content="Only line"/);
    assert.match(after, /data-history-id="空 間"/);
    assert.match(after, /data-storage-recess="true"/);
    assert.equal([...after.matchAll(/data-change-notch=/g)].length, 3);
  });
});
test("removing absent restored lines keeps every current line in its own slot until all of them are replaced", () => {
  const input: Input = {
    ...DEFAULT_INPUT,
    revisions: [
      { id: "", label: "Old", content: ["Only line"] },
      { id: "later", label: "Later", content: ["One", "Two", "Three"] },
    ],
    restoreRevisionId: "",
  };
  const before = _render({ frame: 90, input: input });
  assert.match(before, /data-current-content="One\|Two\|Three"/);
  assert.match(before, /aria-label="One" x="294" y="176"/);
  assert.match(before, /aria-label="Two" x="294" y="229"/);
  assert.match(before, /aria-label="Three" x="294" y="282"/);
  const after = _render({ frame: 91, input: input });
  assert.match(after, /data-current-content="Only line"/);
  assert.match(after, /aria-label="Only line" x="294" y="176"/);
  assert.doesNotMatch(after, /x="294" y="(?:229|282)"/);
});
test("version and change toggles hide captions and notches without removing saved contents", () => {
  [36, 91, 150].forEach((frame) => {
    const markup = _render({
      frame,
      input: {
        ...DEFAULT_INPUT,
        showVersionLabels: false,
        showChangedLines: false,
      },
    });
    assert.doesNotMatch(markup, /aria-label="Draft A"|data-change-notch=/);
    assert.equal([...markup.matchAll(/data-history-id=/g)].length, 3);
    assert.match(markup, /aria-label="Open questions"/);
  });
});
