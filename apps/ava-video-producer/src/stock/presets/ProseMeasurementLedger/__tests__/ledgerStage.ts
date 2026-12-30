import { propEq } from "@avandar/utils";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import {
  makeMarkedStage,
  type Shot,
} from "../../GrievanceRemedyRetest/__tests__/makeMarkedStage";
import { getLetterBoxFromDrawnText } from "../../PrivateCaseConversation/__tests__/getLetterBoxFromDrawnText";
import { ProseMeasurementLedger } from "../ProseMeasurementLedger";
import { DEFAULT_INPUT, fixtures } from "../ProseMeasurementLedger.fixtures";
import { inputSchema, type Input } from "../ProseMeasurementLedger.schema";
import {
  type ProseSemanticRole,
  ProseSemanticRoles,
} from "../ProseSemanticRoles";
import type { Box } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";

/** Draws the preset and finds its parts under every theme its tests use. */
export const ledgerStage = makeMarkedStage<Input>({
  presetId: "prose-measurement-ledger",
  Preset: ProseMeasurementLedger,
  inputSchema,
  defaultInput: DEFAULT_INPUT,
  typeSteps: ["3xs", "xs", "md", "xl", "2xl"],
});

function _getFixture(id: string): Input {
  return fixtures.find(propEq("id", id))!.input;
}

type Fragment = Input["fragments"][number];

/** A part of a sentence whose content starts at its first letter. */
function _makePart({
  role,
  text,
  content = "",
}: Readonly<{
  role: Fragment["role"];
  text: string;
  content?: string;
}>): Fragment {
  const contentStart = text.indexOf(content);
  return {
    id: `${role}-${text.length}`,
    ...{ role, text, contentStart },
    contentEnd: contentStart + content.length,
  };
}

/** A sentence of only the six values, with a blank between them. */
export function makeValuesInput(
  values: Readonly<Record<ProseSemanticRole, string>>,
): Input {
  return {
    ...DEFAULT_INPUT,
    fragments: ProseSemanticRoles.values.map((role) => {
      const content = values[role];
      return _makePart({ role, text: `${content} `, content });
    }),
  };
}

/** Inputs by the order of the parts and by how long they are. */
export const LEDGER_INPUTS = {
  default: DEFAULT_INPUT,
  minimum: _getFixture("minimum"),
  dense: _getFixture("dense"),
  /** "West" out of "West site", and no marks. */
  changed: _getFixture("changed"),
  /** The number and its unit come before the subject. */
  reordered: {
    ...DEFAULT_INPUT,
    fragments: [
      _makePart({ role: "value", text: "12 ", content: "12" }),
      _makePart({ role: "unit", text: "crates ", content: "crates" }),
      _makePart({ role: "qualifier", text: "or so ", content: "or so" }),
      _makePart({ role: "connector", text: "reached " }),
      _makePart({ role: "subject", text: "West site, ", content: "West site" }),
      _makePart({ role: "metric", text: "received ", content: "received" }),
      _makePart({ role: "period", text: "in week 2.", content: "week 2" }),
    ],
  },
  /** Nine parts, connectors between the number and its unit. */
  connected: {
    ...DEFAULT_INPUT,
    fragments: [
      _makePart({ role: "period", text: "In week 2 ", content: "week 2" }),
      _makePart({ role: "connector", text: "the " }),
      _makePart({ role: "subject", text: "West site ", content: "West site" }),
      _makePart({ role: "metric", text: "received ", content: "received" }),
      _makePart({ role: "qualifier", text: "about ", content: "about" }),
      _makePart({ role: "value", text: "12 ", content: "12" }),
      _makePart({ role: "connector", text: "heavy " }),
      _makePart({ role: "unit", text: "crates ", content: "crates" }),
      _makePart({ role: "connector", text: "on pallets." }),
    ],
  },
  /** Every value as long as one may be. */
  longest: {
    ...DEFAULT_INPUT,
    fragments: ProseSemanticRoles.values.map((role) => {
      const word = role === "unit" || role === "period" ? "WWWW" : "wide load";
      const content =
        role === "value"
          ? "-123456789.0123456789".slice(0, 20)
          : `${word} ${word}`.slice(0, 20);
      return _makePart({ role, text: `${content}`, content });
    }),
  },
  /** Long words in every field at once. */
  longWords: makeValuesInput({
    subject: "Telecommunications",
    metric: "disproportionately",
    qualifier: "approximately",
    value: "1250.75",
    unit: "kilowatt-hours",
    period: "mid-September",
  }),
} satisfies Record<string, Input>;

/** The names of the inputs. */
export const LEDGER_NAMES = Object.keys(LEDGER_INPUTS) as Array<
  keyof typeof LEDGER_INPUTS
>;

/** The name every field has in the result. */
export const ROLE_NAMES: Record<ProseSemanticRole, string> = {
  subject: "Subject",
  metric: "Metric",
  value: "Value",
  unit: "Unit",
  period: "Period",
  qualifier: "Qualifier",
};

/** The part of the sentence a field takes. */
export function getContent({
  input,
  role,
}: Readonly<{ input: Input; role: ProseSemanticRole }>): string {
  const { text, contentStart, contentEnd } = input.fragments.find(
    propEq("role", role),
  )!;
  return text.slice(contentStart, contentEnd).trim();
}

/** A text on one frame: how solid it is and where it is. */
export type SeenText = Box & { label: string; opacity: number; size: number };

/** Every text of a frame. */
export function getTexts(shot: Readonly<Shot<Input>>): SeenText[] {
  return getDrawnStockPaintFromMarkup(ledgerStage.drawShot(shot)).texts.map(
    (drawn) => {
      const { left, top, right, bottom } = getLetterBoxFromDrawnText(drawn);
      const { opacity = 1 } = drawn.lines[0] ?? {};
      const { label, fontSize: size } = drawn;
      return { left, top, right, bottom, opacity, label, size };
    },
  );
}

/** The card of a field on one frame. */
export function getCard({
  role,
  ...shot
}: Readonly<Shot<Input> & Readonly<{ role: ProseSemanticRole }>>):
  | Box
  | undefined {
  return ledgerStage.getMarkedBox({
    ...shot,
    name: "data-transfer-role",
    value: role,
  });
}

/** What is written on the card of a field. */
export function getCardTexts(
  shot: Readonly<Shot<Input> & Readonly<{ role: ProseSemanticRole }>>,
): SeenText[] {
  const card = getCard(shot);
  return card
    ? getTexts(shot).filter(({ left, top, right, bottom }) => {
        const [x, y] = [(left + right) / 2, (top + bottom) / 2];
        return (
          x > card.left && x < card.right && y > card.top && y < card.bottom
        );
      })
    : [];
}
