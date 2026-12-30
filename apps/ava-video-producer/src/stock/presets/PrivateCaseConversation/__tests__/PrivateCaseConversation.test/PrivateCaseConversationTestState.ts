import { prop } from "@avandar/utils";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PrivateCaseConversation } from "../../PrivateCaseConversation";
import { DEFAULT_INPUT } from "../../PrivateCaseConversation.fixtures";
import { type Input } from "../../PrivateCaseConversation.schema";

function _render({
  frame,
  input = DEFAULT_INPUT,
}: Readonly<{ frame: number; input?: Input }>): string {
  return renderToStaticMarkup(
    createElement(PrivateCaseConversation, {
      frame,
      input,
      accent: "#67e8c2",
      id: "test",
    }),
  );
}

const EXCLUDED_TEXT_FIELDS: string[] = [
  "id",
  "permissionId",
  "projectId",
  "role",
  "kind",
  "before",
  "after",
  "participantResponse",
  "partition",
  "symbol",
  "tallyArrangement",
];

/** A supporter who is not to be shown has faded once the room is closed. */
const CLOSED_AT = 109;

function _visible({
  input,
  frame,
}: Readonly<{ input: Input; frame: number }>): string[] {
  return [
    input.copy.example,
    input.roomLabels.meeting,
    ...(frame > 13 ? [input.requestLabel] : []),
    ...(frame > 24 ? [input.copy.acknowledgement] : []),
    ...(frame > 111 ? [input.copy.hold] : []),
    ...input.people
      .filter((person) => {
        return (
          person.role !== "supporter" ||
          input.showWaitingSupporter ||
          frame < CLOSED_AT
        );
      })
      .map(prop("label")),
    ...(input.showWaitingSupporter || frame < CLOSED_AT
      ? [input.roomLabels.waiting]
      : []),
  ];
}

function _escape(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#x27;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}
/** Shared authored fixtures and renderers for this preset's assertions. */
export const PrivateCaseConversationTestState = {
  /** Render used by the private case conversation test assertions. */
  render: _render,
  /**
   * Excluded text fields used by the private case conversation test assertions.
   */
  EXCLUDED_TEXT_FIELDS,
  /** Visible used by the private case conversation test assertions. */
  visible: _visible,
  /** Escape used by the private case conversation test assertions. */
  escape: _escape,
};
