import { PersonLedSupportCalendarTestState } from "./PersonLedSupportCalendarTestState";

const { render: _render } = PersonLedSupportCalendarTestState;

import { propEq } from "@avandar/utils";
import { assertHandOnTab } from "./assertHandOnTab";
import type {
  DEFAULT_INPUT,
  fixtures,
  changedInput,
} from "../../PersonLedSupportCalendar.fixtures";

/**
 * Asserts worker contact places the proposal; participant contact carries it
 * to the agreed cell.
 */
export function assertWorkerContactPlacesProposalInput(
  input: Readonly<
    | typeof DEFAULT_INPUT
    | NonNullable<typeof fixtures>[number]["input"]
    | typeof changedInput
  >,
): void {
  return Array.from({ length: 193 }, (_, index) => {
    return 52 + index * 0.25;
  }).forEach((frame) => {
    const markup = _render({ frame: frame, input: input }),
      support = input.commitments.find(propEq("kind", "support"))!;
    assertHandOnTab({ markup, bookingId: support.id, person: "participant" });
  });
}
