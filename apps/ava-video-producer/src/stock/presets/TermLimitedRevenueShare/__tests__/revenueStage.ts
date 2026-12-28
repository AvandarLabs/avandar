import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { getMarkedInk } from "../../ComponentMaterialReturn/__tests__/materialStage";
import { makeCardStage } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { getPaintedInkFromMarkup } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { TermLimitedRevenueShare } from "../TermLimitedRevenueShare";
import { DEFAULT_INPUT, fixtures } from "../TermLimitedRevenueShare.fixtures";
import { inputSchema, type Input } from "../TermLimitedRevenueShare.schema";
import type { Box } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";

/** Draws the preset under every theme its tests use. */
export const revenueStage = makeCardStage<Input>({
  presetId: "term-limited-revenue-share",
  Preset: TermLimitedRevenueShare,
  inputSchema,
  typeSteps: ["3xs", "xs", "xl"],
});

/** The width of a bar that stands for all receipts of a period. */
export const FULL_WIDTH = 340;

function _makeWithRate(rateBasisPoints: number): Input {
  const { arrangement } = DEFAULT_INPUT;
  return { ...DEFAULT_INPUT, arrangement: { ...arrangement, rateBasisPoints } };
}

function _makeStacked(input: Input): Input {
  return { ...input, arrangementLayout: "stacked" };
}

/** Inputs by what each one shows. */
export const REVENUE_INPUTS = {
  default: DEFAULT_INPUT,
  /** One bar above the other, with every amount. */
  stacked: _makeStacked(DEFAULT_INPUT),
  /** One bar above the other, without amounts. */
  changed: fixtures[3].input,
  /** A fifth of the receipts is shared out. */
  higherRate: _makeWithRate(2000),
  /** One minor unit in ten thousand is shared out. */
  tinyRate: _makeWithRate(1),
  /** Nothing stays in the first period. */
  nothingStays: _makeWithRate(4000),
  /** All of the receipts are shared out, and every name is long. */
  dense: fixtures[2].input,
  denseStacked: _makeStacked(fixtures[2].input),
} satisfies Record<string, Input>;

/** One frame, of the default input under Classic unless named. */
export type Shot = {
  frame: number;
  input?: Input;
  themeName?: string;
};

/** Draws one frame. */
export function drawRevenue({
  input = DEFAULT_INPUT,
  ...shot
}: Readonly<Shot>): string {
  return revenueStage.draw({ input, ...shot });
}

/** The three amounts of a period, worked out from the input alone. */
export function getExpectedAmounts({
  input,
  index,
}: Readonly<{ input: Input; index: number }>): number[] {
  const { receiptsMinor, operatingOutflowMinor } = input.periods[index];
  const shared =
    index === 0 ? (receiptsMinor * input.arrangement.rateBasisPoints) / 1e4 : 0;
  return [
    operatingOutflowMinor,
    shared,
    receiptsMinor - operatingOutflowMinor - shared,
  ];
}

/** The filled parts of one period as they are painted, from the left. */
export function listFilledParts({
  index,
  ...shot
}: Readonly<Shot & Readonly<{ index: number }>>): Array<
  Box & { portion: number }
> {
  const { id } = (shot.input ?? DEFAULT_INPUT).periods[index];
  const ink = getPaintedInkFromMarkup(drawRevenue(shot));
  return getMarkedInk({ ink, name: "data-period", value: id })
    .flatMap((box) => {
      const portion = box.data["data-portion"];
      return portion === undefined || box.right - box.left < 1e-9
        ? []
        : [{ ...box, portion: Number(portion) }];
    })
    .sort((first, second) => {
      return first.left - second.left;
    });
}

/** Every text of a frame, with how strongly it is painted. */
export function listTexts(
  shot: Readonly<Shot>,
): Array<{ label: string; opacity: number }> {
  return getDrawnStockPaintFromMarkup(drawRevenue(shot)).texts.map(
    ({ label, lines }) => {
      return { label, opacity: lines[0].opacity ?? 1 };
    },
  );
}

/** How strongly a frame paints a text, 0 where it is not painted. */
export function getTextOpacity({
  text,
  ...shot
}: Readonly<Shot & Readonly<{ text: string }>>): number {
  return Math.max(
    0,
    ...listTexts(shot).flatMap(({ label, opacity }) => {
      return label === text ? [opacity] : [];
    }),
  );
}

/** An amount as a frame writes it. */
type ShownAmount = {
  text: string;
  y: number;
  size: number;
  fill: string;
  opacity: number;
};

/** The amounts a period shows, from the left, as they are written. */
export function listShownAmounts({
  index,
  ...shot
}: Readonly<Shot & Readonly<{ index: number }>>): ShownAmount[] {
  const isStacked = shot.input?.arrangementLayout === "stacked";
  return getDrawnStockPaintFromMarkup(drawRevenue(shot))
    .texts.filter(({ label, x, y }) => {
      const isSecond = isStacked ? y > 330 : x > 540;
      return /^\d+\.\d\d$/u.test(label) && isSecond === (index === 1);
    })
    .sort((first, second) => {
      return first.x - second.x;
    })
    .map(({ label, y, lines: [{ fontSize = 0, fill, opacity }] }) => {
      return { text: label, y, size: fontSize, fill, opacity };
    });
}
