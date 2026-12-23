import {
  getDrawnStockPaintFromMarkup,
  type DrawnText,
} from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { makeStockTextExtremes } from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import {
  getPaintedInkFromMarkup,
  getUnion,
  type Box,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  makeClassicTheme,
  makePresetStage,
  type StageOptions,
} from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { BenefitShortfallCorrection } from "../BenefitShortfallCorrection";
import {
  DEFAULT_INPUT,
  fixtures,
} from "../BenefitShortfallCorrection.fixtures";
import { inputSchema, type Input } from "../BenefitShortfallCorrection.schema";

const [PAYMENT] = DEFAULT_INPUT.payments;

/** Words that only just fail to share a line, so labels take every line. */
const LOOSE: Input = {
  ...DEFAULT_INPUT,
  people: {
    participant: "WWWWWW WWWWWWWWWW WWWWWWWW",
    worker: "WWWWWW WWWWWWWWWW WWWWWWWW",
  },
  payments: [
    {
      id: "a",
      label: "WWWWWW WWWWWWWWWW WWWWWW",
      statedUnits: 8,
      receivedUnits: 1,
      correctionUnits: 5,
    },
    {
      id: "b",
      label: "WWWWWW WWWWWWWWWW WWWWWW",
      statedUnits: 4,
      receivedUnits: 0,
      correctionUnits: 4,
    },
  ],
  unitLabel: "@@@ @@@@@@@@@@@@@@@@ @@@",
  labels: {
    stated: "WWWWWW WWWWWWWWWW WWWWWWWW",
    received: "WWWWWW WWWWWWWWWW WWWWWWWW",
    correction: "WWWWWW WWWWWWWWWW WWWWWWWW",
    unresolved: "WWWWWW WWWWWWWWWW WWWWWWWW",
  },
};

/** Inputs every rule is checked on, by name. */
export const INPUTS = {
  default: DEFAULT_INPUT,
  full: {
    ...DEFAULT_INPUT,
    payments: [{ ...PAYMENT, correctionUnits: 2 }],
  },
  packed: fixtures[2].input,
  loose: LOOSE,
  uncorrected: {
    ...DEFAULT_INPUT,
    payments: [
      { ...PAYMENT, id: "a", correctionUnits: 0 },
      { ...PAYMENT, id: "b", correctionUnits: 2 },
    ],
  },
  "gap-free-row": {
    ...DEFAULT_INPUT,
    payments: [
      { ...PAYMENT, id: "a", receivedUnits: 5, correctionUnits: 0 },
      { ...PAYMENT, id: "b", receivedUnits: 1, correctionUnits: 3 },
    ],
  },
  uncounted: { ...DEFAULT_INPUT, showTotals: false },
} satisfies Record<string, Input>;

/** Names one of the inputs above. */
export type InputName = keyof typeof INPUTS;

const STAGE = makePresetStage<Input>({
  presetId: "benefit-shortfall-correction",
  Preset: BenefitShortfallCorrection,
  inputSchema,
  themes: [
    // Below the tempo's own range, where only the order has to hold.
    makeClassicTheme({
      name: "tempo-0.75",
      semantic: { motion: { tempo: 0.75 } },
    }),
    // A hand that is gone at once, and one that takes longer than there is.
    ...[0, 2, 60].map((duration) => {
      return makeClassicTheme({
        name: `depart-in-${duration}`,
        semantic: { motion: { depart: { duration } } },
      });
    }),
    ...[2, 60].map((duration) => {
      return makeClassicTheme({
        name: `reveal-in-${duration}`,
        semantic: { motion: { reveal: { duration } } },
      });
    }),
    // Further apart than three lines have room for beside a payment.
    makeClassicTheme({
      name: "data-line-height-5.2",
      semantic: { text: { graphic: { data: { lineHeight: 5.2 } } } },
    }),
    ...makeStockTextExtremes({ fontSizeSteps: ["2xl"], textRoles: ["body"] }),
  ],
});

/** The payments under each of their themes. */
export const { themeNames, makeElement, draw, getMotion, getTheme } = STAGE;

/** One stated position as it is painted. */
export type DrawnWell = {
  /** The middle of the well. */
  x: number;
  y: number;
  /** The mark that says no unit has reached it. */
  isMissing: boolean;
  /** The unit that belongs here, wherever it is right now. */
  token: { kind: string; box: Box; ink: Ink[] } | undefined;
};

/** One payment with everything drawn for it. */
export type DrawnPayment = {
  id: string;
  ink: Ink[];
  wells: DrawnWell[];
  hand: Ink[];
};

/** The parts of one drawn frame the payments are read from. */
export type PaymentFrame = {
  markup: string;
  ink: Ink[];
  texts: DrawnText[];
  payments: DrawnPayment[];
  /** Printed amounts: stated, received, corrected, missing. */
  totals: Array<number | undefined>;
};

/** Ink with one `data-*` name around it, and one value if any is given. */
export function getInkByData({
  ink,
  name,
  value,
}: Readonly<{ ink: readonly Ink[]; name: string; value?: string }>): Ink[] {
  return ink.filter(({ data }) => {
    return value === undefined ? name in data : data[name] === value;
  });
}

function _readWells({
  ink,
  statedUnits,
}: Readonly<{ ink: readonly Ink[]; statedUnits: number }>): DrawnWell[] {
  const missing = getInkByData({ ink, name: "data-unit-kind", value: "gap" });
  return Array.from({ length: statedUnits }, (_, unit) => {
    const well = getUnion(
      getInkByData({ ink, name: "data-stated-slot", value: String(unit) }),
    )!;
    const [x, y] = [(well.left + well.right) / 2, (well.top + well.bottom) / 2];
    const own = getInkByData({ ink, name: "data-unit", value: String(unit) });
    const discs = own.filter(({ data }) => {
      return "data-payment-token" in data;
    });
    return {
      x,
      y,
      isMissing: missing.some(({ left, right }) => {
        return left < x && right > x - 30 && Math.abs(left - x) < 30;
      }),
      token:
        discs.length > 0
          ? {
              kind: discs[0].data["data-unit-kind"],
              box: getUnion(discs)!,
              ink: own,
            }
          : undefined,
    };
  });
}

function _readMarkup({
  markup,
  input,
}: Readonly<{ markup: string; input: Input }>): PaymentFrame {
  const ink = getPaintedInkFromMarkup(markup);
  return {
    markup,
    ink,
    texts: getDrawnStockPaintFromMarkup(markup).texts,
    payments: input.payments.map(({ id, statedUnits }) => {
      const own = getInkByData({ ink, name: "data-payment", value: id });
      return {
        id,
        ink: own,
        wells: _readWells({ ink: own, statedUnits }),
        hand: getInkByData({ ink: own, name: "data-correction-hand" }),
      };
    }),
    totals: [0, 1, 2, 3].map((index) => {
      const total = markup.match(
        new RegExp(`data-quantity-total="${index}"[^>]*>(?:<[^>]*>)*(\\d+)`),
      );
      return total ? Number(total[1]) : undefined;
    }),
  };
}

/** The last frame read. Many frames of a sweep look like the one before. */
const LAST_READ = new Map<Input, PaymentFrame>();

/** Draws one frame and finds every well, token, hand and amount in it. */
export function readFrame(
  options: Readonly<StageOptions<Input>>,
): PaymentFrame {
  const { input } = options;
  const markup = draw(options);
  const last = LAST_READ.get(input);
  if (last?.markup === markup) {
    return last;
  }
  const read = _readMarkup({ markup, input });
  LAST_READ.set(input, read);
  return read;
}

/** Whether a unit lies at rest in its own well. */
export function isInWell({ x, y, token }: Readonly<DrawnWell>): boolean {
  return (
    token !== undefined &&
    Math.abs((token.box.left + token.box.right) / 2 - x) < 1e-6 &&
    Math.abs((token.box.top + token.box.bottom) / 2 - y) < 1e-6
  );
}
