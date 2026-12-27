import { makeCardStage } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { PersonLedSupportCalendar } from "../PersonLedSupportCalendar";
import { DEFAULT_INPUT, fixtures } from "../PersonLedSupportCalendar.fixtures";
import { inputSchema, type Input } from "../PersonLedSupportCalendar.schema";

/** Draws the preset under every theme its tests use. */
export const calendarStage = makeCardStage<Input>({
  presetId: "person-led-support-calendar",
  Preset: PersonLedSupportCalendar,
  inputSchema,
  typeSteps: ["3xs", "xs", "md"],
});

const dense = fixtures[2].input;
const changed = fixtures[3].input;

/** Inputs by the story each one tells. */
export const CALENDAR_INPUTS = {
  default: DEFAULT_INPUT,
  minimum: fixtures[1].input,
  dense,
  changed,
  unicode: fixtures[4].input,
  /** To Wednesday afternoon, with the outline of the first proposal. */
  afternoonGhost: { ...changed, showOriginalAppointment: true },
  /** From the first cell of the largest calendar to the opposite corner. */
  farCorner: {
    ...dense,
    commitments: dense.commitments.map((commitment) => {
      return commitment.kind === "support"
        ? { ...commitment, agreedDayId: "3", agreedBandId: "2" }
        : commitment;
    }),
  },
  /** Up from the last band and past two others that are taken. */
  climbing: {
    ...dense,
    commitments: dense.commitments.map((commitment, index) => {
      return commitment.kind === "support"
        ? {
            ...commitment,
            initialDayId: "1",
            initialBandId: "2",
            agreedDayId: "2",
            agreedBandId: "0",
          }
        : {
            ...commitment,
            initialDayId: "1",
            agreedDayId: "1",
            initialBandId: String(index),
            agreedBandId: String(index),
            ...(index === 3
              ? {
                  initialDayId: "2",
                  agreedDayId: "2",
                  initialBandId: "1",
                  agreedBandId: "1",
                }
              : {}),
          };
    }),
  },
} satisfies Record<string, Input>;
