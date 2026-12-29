import assert from "node:assert/strict";
import test from "node:test";
import { prop, propEq } from "@avandar/utils";
import { createElement } from "react";
import { mountInDom } from "../../../../../tests/helpers/mountInDom/mountInDom";
import { StockGraphic } from "../../../StockGraphic/StockGraphic";
import {
  DECISION_FORK_DEFAULT_INPUT,
  DECISION_FORK_DENSE_INPUT,
} from "../DecisionFork.fixtures";
import {
  getBranchChunkFromMarkup,
  getContrastOverGround,
  getGateOpacityFromMarkup,
  getGroundHexFromMarkup,
  getMarkerPositionFromMarkup,
  getOutcomeAccentOpacityFromChunk,
  getOutcomeOutlineFromChunk,
  getSelectionLabelOpacityFromMarkup,
  renderForkFrame,
} from "./forkMarkupHelpers";
import type { DecisionForkInput } from "../DecisionFork.schema";

const BRANCH_IDS = DECISION_FORK_DEFAULT_INPUT.branches.map(prop("id"));

function _contrastOfOutcome({
  markup,
  branchId,
  groundHex,
}: Readonly<{ markup: string; branchId: string; groundHex: string }>): number {
  const chunk = getBranchChunkFromMarkup({
    markup,
    branchId,
    branchIds: BRANCH_IDS,
  });
  const outline = getOutcomeOutlineFromChunk(chunk);
  return getContrastOverGround({
    hex: outline.stroke,
    opacity: outline.strokeOpacity,
    groundHex,
  });
}

function _outcomeWordAt({
  markup,
  branchId,
  themeId,
}: Readonly<{ markup: string; branchId: string; themeId: string }>): string {
  const chunk = getBranchChunkFromMarkup({
    markup,
    branchId,
    branchIds: BRANCH_IDS,
  });
  const outcome = DECISION_FORK_DEFAULT_INPUT.branches.find(
    propEq("id", branchId),
  )?.outcome;
  const word = chunk.match(
    new RegExp(
      `aria-label="${outcome}"[\\s\\S]*?(<text[\\s\\S]*?</text>)`,
      "u",
    ),
  );
  assert.ok(word, `${themeId} ${branchId} outcome words`);
  return word[1];
}

function _assertMutedUnderTheme(themeId: string): void {
  const render = (frame: number) => {
    return renderForkFrame({
      input: DECISION_FORK_DEFAULT_INPUT,
      frame,
      themeId,
    });
  };
  const before = render(112);
  const after = render(150);
  const groundHex = getGroundHexFromMarkup(before);
  ["rough", "archive"].forEach((branchId) => {
    const at = (markup: string) => {
      return _contrastOfOutcome({ markup, branchId, groundHex });
    };
    assert.ok(
      at(after) < at(before),
      `${themeId} ${branchId}: ${at(before)} to ${at(after)}`,
    );
    assert.equal(
      _outcomeWordAt({ markup: after, branchId, themeId }),
      _outcomeWordAt({ markup: before, branchId, themeId }),
      `${themeId} ${branchId} words unchanged`,
    );
  });
  const chosenOpacityAt = (markup: string) => {
    return getOutcomeOutlineFromChunk(
      getBranchChunkFromMarkup({
        markup,
        branchId: "ready",
        branchIds: BRANCH_IDS,
      }),
    ).strokeOpacity;
  };
  assert.equal(chosenOpacityAt(after), chosenOpacityAt(before), themeId);
}

test("unchosen outcome shapes mute at f113 in every theme while their words keep contrast", () => {
  ["classic", "avandar", "figtree-studio", "inter-studio"].forEach(
    _assertMutedUnderTheme,
  );
});

test("no later base rail paints over the accent trace for any selection", () => {
  const minimum: DecisionForkInput = {
    prompt: "Q",
    branches: [
      { id: "a", condition: "First condition", outcome: "First outcome" },
      { id: "b", condition: "Second condition", outcome: "Second outcome" },
    ],
    selectedBranchId: "a",
    scenarioLabel: "S",
    selectionLabel: "Picked",
    showUnchosenOutcomes: true,
  };
  const cases: DecisionForkInput[] = [
    minimum,
    { ...minimum, selectedBranchId: "b" },
    ...DECISION_FORK_DEFAULT_INPUT.branches.map((branch) => {
      return { ...DECISION_FORK_DEFAULT_INPUT, selectedBranchId: branch.id };
    }),
    ...DECISION_FORK_DENSE_INPUT.branches.map((branch) => {
      return { ...DECISION_FORK_DENSE_INPUT, selectedBranchId: branch.id };
    }),
  ];
  cases.forEach((input) => {
    const markup = renderForkFrame({ input, frame: 90 });
    const traceAt = markup.indexOf('data-route-trace="selected"');
    assert.ok(traceAt >= 0, `trace for ${input.selectedBranchId}`);
    const lastRailAt = markup.lastIndexOf("data-branch-route=");
    assert.ok(
      traceAt > lastRailAt,
      `${input.selectedBranchId} of ${input.branches.length}: rail ${lastRailAt} trace ${traceAt}`,
    );
  });
});

test("the chosen accent and selection label appear only at disclosure", () => {
  const accentAt = (frame: number) => {
    return getOutcomeAccentOpacityFromChunk(
      getBranchChunkFromMarkup({
        markup: renderForkFrame({ input: DECISION_FORK_DEFAULT_INPUT, frame }),
        branchId: "ready",
        branchIds: BRANCH_IDS,
      }),
    );
  };
  assert.equal(accentAt(95), 0, "no accent before contact");
  assert.equal(accentAt(112), 0, "no accent at contact");
  assert.ok(accentAt(115) > 0, "accent rising after disclosure");
  assert.equal(accentAt(119), 1, "accent settled into the hold");
  assert.equal(accentAt(150), 1, "accent held");
  const labelAt = (frame: number) => {
    return getSelectionLabelOpacityFromMarkup(
      renderForkFrame({ input: DECISION_FORK_DEFAULT_INPUT, frame }),
    );
  };
  assert.equal(labelAt(60), 0, "no label during the opening");
  assert.equal(labelAt(112), 0, "no label at contact");
  assert.ok(labelAt(115) > 0, "label rising after disclosure");
  assert.equal(labelAt(119), 1, "label settled into the hold");
});

test("the whole picture holds identical from the settled frame to the loop fade", () => {
  const settled = renderForkFrame({
    input: DECISION_FORK_DEFAULT_INPUT,
    frame: 119,
  });
  [130, 150, 167].forEach((frame) => {
    assert.equal(
      renderForkFrame({ input: DECISION_FORK_DEFAULT_INPUT, frame }),
      settled,
      `f${frame}`,
    );
  });
});

test("consumer crop frames show settled cues, never a half-finished result", () => {
  const at = (frame: number) => {
    return renderForkFrame({ input: DECISION_FORK_DEFAULT_INPUT, frame });
  };
  const mid = at(80.85);
  assert.equal(getGateOpacityFromMarkup({ markup: mid, branchId: "rough" }), 1);
  assert.doesNotMatch(at(99.55), /NaN|Infinity/u);
  assert.equal(getSelectionLabelOpacityFromMarkup(at(99.55)), 0);
  [127.6, 139.5].forEach((frame) => {
    assert.deepEqual(
      getMarkerPositionFromMarkup(at(frame)),
      [480, 400.5],
      `f${frame}`,
    );
    assert.equal(getSelectionLabelOpacityFromMarkup(at(frame)), 1, `f${frame}`);
  });
});

test("seeks inside one mounted tree match fresh draws", async (context) => {
  const mounted = mountInDom(context);
  const elementAt = (frame: number) => {
    return createElement(StockGraphic, {
      preset: "decision-fork",
      frame,
      input: DECISION_FORK_DEFAULT_INPUT,
    });
  };
  const frames = [150, 40, 112, 63, 113, 90.5, 72];
  for (const frame of frames) {
    const sought = await mounted.draw(elementAt(frame));
    const fresh = await mounted.drawFresh(elementAt(frame));
    assert.equal(sought, fresh, `seek to f${frame}`);
  }
});
