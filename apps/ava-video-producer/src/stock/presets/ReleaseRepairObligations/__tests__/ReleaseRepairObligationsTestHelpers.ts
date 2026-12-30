import { prop, propEq } from "@avandar/utils";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ReleaseRepairObligations } from "../ReleaseRepairObligations";
import { releaseRepairObligationsContract } from "../ReleaseRepairObligations.contract";
import {
  DEFAULT_INPUT,
  fixtures,
  invalidInputs,
} from "../ReleaseRepairObligations.fixtures";
import { inputSchema, type Input } from "../ReleaseRepairObligations.schema";
import type { PresetAssertions } from "../../../../../tests/helpers/registerStockPresetAssertions";

/** Render available to release repair obligations tests. */
function _render({
  frame,
  input,
}: Readonly<{ frame: number; input: Input }>): string {
  return renderToStaticMarkup(
    createElement(ReleaseRepairObligations, {
      frame,
      input,
      accent: "#6ee7c4",
      id: "test",
    }),
  );
}

/** Render available to release repair obligations tests. */
const render: ({
  frame,
  input,
}: Readonly<{ frame: number; input: Input }>) => string = _render;

/** The words that tell whether the page may go. */
function _getDecision({ issues, labels }: Readonly<Input>): string {
  const open = issues.filter(propEq("state", "open"));
  if (open.some(propEq("releaseRole", "blocking"))) {
    return labels.held;
  }
  return open.length > 0 && labels.ready === DEFAULT_INPUT.labels.ready
    ? "Ready to share with follow-up"
    : labels.ready;
}

/** Returns visible texts. */
function _getVisibleTexts({
  input,
  frame,
}: Readonly<{ input: Input; frame: number }>): string[] {
  const { artifact, labels, recipientLabel } = input;
  const shown = input.issues.filter(({ state }) => {
    return state === "open" || input.showResolvedIssues;
  });
  const followUps = shown.filter(({ state, releaseRole }) => {
    return state === "open" && releaseRole === "follow-up";
  });
  return [
    artifact.label,
    recipientLabel,
    labels.limitations,
    labels.register,
    labels.example,
    ...(["resolved", "open"] as const).flatMap((state) => {
      return shown.some(propEq("state", state)) ? [labels[state]] : [];
    }),
    ...shown.map(prop("label")),
    ...(frame >= 66
      ? followUps.flatMap(({ label, owner, dueLabel }) => {
          return [label, owner, dueLabel];
        })
      : []),
    ...(frame >= 94 ? [_getDecision(input)] : []),
  ];
}

/** Excluded text fields available to release repair obligations tests. */
const EXCLUDED_TEXT_FIELDS: string[] = [
  "id",
  "expertId",
  "focusedContributionId",
  "demonstration",
  "tableArrangement",
  "artifact",
  "kind",
  "form",
  "state",
  "gesture",
  "retest",
  "releaseRole",
  "issueMarks",
];

/** Options available to release repair obligations tests. */
const options = {
  inputSchema,
  defaultInput: DEFAULT_INPUT,
  fixtures,
  invalidInputs,
  contract: releaseRepairObligationsContract,
  render,
  excludedTextFields: EXCLUDED_TEXT_FIELDS,
  getVisibleTexts: _getVisibleTexts,
  textFrames: [35, 66, 94, 150],
} satisfies PresetAssertions<Input>;
export { _render, render, _getVisibleTexts, EXCLUDED_TEXT_FIELDS, options };
