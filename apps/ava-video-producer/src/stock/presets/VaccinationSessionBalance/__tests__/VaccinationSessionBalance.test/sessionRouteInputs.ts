import { fixtures } from "../../VaccinationSessionBalance.fixtures";
import {
  inputSchema,
  type Input,
} from "../../VaccinationSessionBalance.schema";

type Outcome = Input["units"][number]["outcome"];

const PEOPLE = ["Ana", "Ben", "Chloe", "Dmitri", "Esperanza", "Fatoumata"];

/**
 * Builds a session from the outcome of each unit. A used unit is written as
 * its person's index in `PEOPLE`.
 */
function _makeInput(
  outcomes: ReadonlyArray<Exclude<Outcome, "administered"> | number>,
): Input {
  return inputSchema.parse({
    ...fixtures[0].input,
    units: outcomes.map((outcome, index) => {
      return typeof outcome === "number"
        ? {
            id: `u${index}`,
            outcome: "administered",
            recipientId: `p${outcome}`,
          }
        : { id: `u${index}`, outcome, recipientId: null };
    }),
    recipients: PEOPLE.map((label, index) => {
      return { id: `p${index}`, label };
    }).filter((_, index) => {
      return outcomes.includes(index);
    }),
  });
}

function _repeat<Item>(item: Item): Item[] {
  return Array.from({ length: 12 }, () => {
    return item;
  });
}

/** Every authored fixture plus the densest legal use of each destination. */
export const sessionRouteInputs: Record<string, Input> = {
  ...Object.fromEntries(
    fixtures.map(({ id, input }) => {
      return [id, input];
    }),
  ),
  "one-recipient-12": _makeInput(_repeat(0)),
  "six-recipients-12": _makeInput([0, 1, 2, 3, 4, 5, 0, 1, 2, 3, 4, 5]),
  "uneven-recipients-12": _makeInput([5, 4, 0, 0, 0, 1, 0, 2, 0, 3, 0, 0]),
  "all-remaining-12": _makeInput(_repeat("remaining")),
  "all-lost-12": _makeInput(_repeat("discarded")),
  "mixed-12": _makeInput([
    "discarded",
    0,
    "remaining",
    1,
    "discarded",
    2,
    "remaining",
    0,
    "remaining",
    3,
    "discarded",
    1,
  ]),
  "lost-first": _makeInput(["discarded", "remaining", 0]),
};
