import assert from "node:assert/strict";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { getMarkedInk } from "../../ComponentMaterialReturn/__tests__/materialStage";
import { makeCardStage } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { getPaintedInkFromMarkup } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { ActorAttributionSplit } from "../ActorAttributionSplit";
import { DEFAULT_INPUT, fixtures } from "../ActorAttributionSplit.fixtures";
import { inputSchema, type Input } from "../ActorAttributionSplit.schema";

/** Draws the preset under every theme its tests use. */
export const attributionStage = makeCardStage<Input>({
  presetId: "actor-attribution-split",
  Preset: ActorAttributionSplit,
  inputSchema,
  typeSteps: ["3xs", "xs"],
});

/** The frames of each entry: it leaves, it lands, and its words are written. */
export const ENTRY_CUES = [
  { leave: 20, land: 32, write: 33 },
  { leave: 44, land: 56, write: 57 },
  { leave: 96, land: 109, write: 110 },
  { leave: 117, land: 131, write: 132 },
];

const [first, second, third, fourth] = DEFAULT_INPUT.events;

/** Inputs by what each one shows. */
export const ATTRIBUTION_INPUTS = {
  default: DEFAULT_INPUT,
  /** The people in the other order, and no guides. */
  changed: fixtures[3].input,
  /** The other person acts first in both phases. */
  swapped: { ...DEFAULT_INPUT, events: [second, first, fourth, third] },
  /** The longest names there are. */
  dense: fixtures[2].input,
} satisfies Record<string, Input>;

/** One frame, of the default input under Classic unless named. */
export type Shot = {
  frame: number;
  input?: Input;
  themeName?: string;
};

/** Draws one frame. */
export function drawAttribution({
  input = DEFAULT_INPUT,
  ...shot
}: Readonly<Shot>): string {
  return attributionStage.draw({ input, ...shot });
}

/** The account an entry was made with, by its phase and its person. */
export function getExpectedAccount({
  input,
  event,
}: Readonly<{ input: Input; event: Input["events"][number] }>): string {
  const person = input.collaborators.find(({ id }) => {
    return id === event.collaboratorId;
  });
  const accountId =
    event.phase === "shared"
      ? input.sharedAccountId
      : person?.individualAccountId;
  const account = input.accounts.find(({ id }) => {
    return id === accountId;
  });
  assert.ok(account);
  return account.label;
}

/** Every text of a frame, with how strongly it is painted. */
export function listTextOpacities(
  shot: Readonly<Shot>,
): Array<{ label: string; opacity: number }> {
  return getDrawnStockPaintFromMarkup(drawAttribution(shot)).texts.map(
    ({ label, lines }) => {
      return { label, opacity: lines[0].opacity ?? 1 };
    },
  );
}

/** How strongly a frame paints a mark, 0 where it is not painted. */
export function getMarkOpacity({
  name,
  value,
  ...shot
}: Readonly<Shot & Readonly<{ name: string; value?: string }>>): number {
  const ink = getPaintedInkFromMarkup(drawAttribution(shot));
  return Math.max(
    0,
    ...getMarkedInk({ ink, name, value }).map(({ opacity }) => {
      return opacity;
    }),
  );
}
