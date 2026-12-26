import { prop } from "@avandar/utils";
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

/** Returns visible texts. */
function _getVisibleTexts({
  input,
  frame,
}: Readonly<{ input: Input; frame: number }>): string[] {
  return [
    input.artifact.label,
    input.recipientLabel,
    input.labels.limitations,
    input.labels.register,
    input.labels.resolved,
    input.labels.example,
    ...input.issues
      .filter((issue) => {
        return issue.state === "open" || input.showResolvedIssues;
      })
      .map(prop("label")),
    ...(frame >= 91 ? [input.labels.open] : []),
    ...(frame >= 103
      ? [
          input.issues.some((issue) => {
            return issue.state === "open" && issue.releaseRole === "blocking";
          })
            ? input.labels.held
            : input.labels.ready,
        ]
      : []),
    ...(frame >= 90
      ? input.issues
          .filter((issue) => {
            return issue.state === "open" && issue.releaseRole === "follow-up";
          })
          .flatMap((issue) => {
            return [issue.label, issue.owner, issue.dueLabel];
          })
      : []),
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
  textFrames: [50, 90, 150],
} satisfies PresetAssertions<Input>;
export { _render, render, _getVisibleTexts, EXCLUDED_TEXT_FIELDS, options };
