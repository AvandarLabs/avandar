import { getTextLinesFromLayout } from "../../primitives/FitText/wrapTextToLines";
import { getTextFitInsideOwnBounds } from "../../textFit/getTextFitInsideOwnBounds";
import { getWrappedSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./SchoolCostSatchel.schema";

/** Values needed to derive this visual's layout and appearance. */
type Options = GraphicProps & { input: Input };

type ExpensePresentation = {
  id: string;
  label: string;
  object: "book" | "ticket" | "clothing" | "meal" | "fee-slip";
  amount: number;
  columnX: number;
  columnWidth: number;
  departAt: number;
  landAt: number;
};

type Layout = {
  nameBaseline: number;
  nameFontSize: 14;
  amountBaseline: number;
  shareBarY: number;
  shareTextY: number;
  braceY: number;
  totalY: number;
  nameMaxLines: number;
};

type CueSchedule = {
  braceAt: number;
  braceEndAt: number;
  totalAt: number;
};

type TextRole = ReturnType<
  typeof GraphicThemeHooks.useGraphicTokens
>["text"]["graphic"]["data"];

type Motion = ReturnType<typeof GraphicThemeHooks.useGraphicMotion>;

/** Layout and appearance values returned for the current frame. */
type Presentation = {
  frame: Options["frame"];
  input: Options["input"];
  accent: Options["accent"];
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  expenses: ExpensePresentation[];
  total: number;
  braceAt: number;
  braceEndAt: number;
  totalAt: number;
  brace: { left: number; right: number };
  layout: Layout;
};

const FIRST_COLUMN_X = 380;
const COLUMN_SPAN = 490;
const DEPART_AT = 36;
const TRAVEL_FRAMES = 18;
const STAGGER_FRAMES = 12;
const BRACE_FRAMES = 8;
const BRACE_FLOOR = 103;
const TOTAL_FLOOR = 112;
const LOOP_FRAMES = 180;
const READING_HOLD_FRAMES = 18;
const NAME_BASELINE = 326;
const NAME_FONT_SIZE = 14;
const NAME_MAX_LINES = 5;

function _getColumnWidth(numExpenses: number): number {
  if (numExpenses <= 1) {
    return 112;
  }
  return Math.min(112, COLUMN_SPAN / (numExpenses - 1) - 8);
}

function _getNameLineCount({
  label,
  columnX,
  columnWidth,
  role,
}: Readonly<{
  label: string;
  columnX: number;
  columnWidth: number;
  role: TextRole;
}>): number {
  const measured = getTextFitInsideOwnBounds(
    getWrappedSlotFromHint({
      item: "school-cost-satchel",
      tokenPath: "text.graphic.data",
      text: label,
      x: columnX,
      y: NAME_BASELINE,
      width: columnWidth,
      fontSize: NAME_FONT_SIZE,
      maxLines: NAME_MAX_LINES,
      role,
      anchor: "middle",
      hint: {
        slotId: "expenses.measure.label",
        fieldPath: ["expenses"],
      },
      breakLongWords: true,
      normalizeWhitespace: true,
    }),
  );
  if (!measured.ok) {
    return NAME_MAX_LINES;
  }
  return Math.max(1, getTextLinesFromLayout(measured.value).length);
}

function _getOrderedExpenses(input: Input): Input["expenses"] {
  if (input.unpackOrder === "largest-first") {
    return [...input.expenses].sort((left, right) => {
      return right.amount - left.amount;
    });
  }
  return input.expenses;
}

function _getTravel(motion: Motion): number {
  return Math.max(1, motion.scale(TRAVEL_FRAMES));
}

function _getLoopFadeAt(motion: Motion): number {
  return LOOP_FRAMES - motion.loopFade.graphic;
}

function _getBraceDuration({
  motion,
  fadeAt,
}: Readonly<{ motion: Motion; fadeAt: number }>): number {
  const authored = Math.max(1, motion.scale(BRACE_FRAMES));
  const latest = fadeAt - READING_HOLD_FRAMES - BRACE_FLOOR - 1;
  return Math.min(authored, Math.max(1, latest));
}

type GetCappedStaggerOptions = {
  motion: Motion;
  travel: number;
  braceDuration: number;
  expenseCount: number;
  fadeAt: number;
};

function _getCappedStagger({
  motion,
  travel,
  braceDuration,
  expenseCount,
  fadeAt,
}: Readonly<GetCappedStaggerOptions>): number {
  const authored = motion.scaleStagger(STAGGER_FRAMES);
  const gaps = expenseCount - 1;
  if (gaps <= 0) {
    return authored;
  }
  const latestLastLand = fadeAt - READING_HOLD_FRAMES - braceDuration - 2;
  const maxStagger = (latestLastLand - DEPART_AT - travel) / gaps;
  return Math.min(authored, Math.max(0, maxStagger));
}

function _getExpensePresentations({
  expenses,
  travel,
  stagger,
}: Readonly<{
  expenses: Input["expenses"];
  travel: number;
  stagger: number;
}>): ExpensePresentation[] {
  const columnWidth = _getColumnWidth(expenses.length);
  return expenses.map((expense, index) => {
    const departAt = DEPART_AT + index * stagger;
    return {
      ...expense,
      columnX:
        FIRST_COLUMN_X +
        index * (COLUMN_SPAN / Math.max(1, expenses.length - 1)),
      columnWidth,
      departAt,
      landAt: departAt + travel,
    };
  });
}

function _getCueSchedule({
  expenses,
  travel,
  braceDuration,
}: Readonly<{
  expenses: ExpensePresentation[];
  travel: number;
  braceDuration: number;
}>): CueSchedule {
  const lastLandAt =
    expenses[expenses.length - 1]?.landAt ?? DEPART_AT + travel;
  const braceAt = Math.max(BRACE_FLOOR, lastLandAt + 1);
  const braceEndAt = braceAt + braceDuration;
  return {
    braceAt,
    braceEndAt,
    totalAt: Math.max(TOTAL_FLOOR, braceEndAt + 1),
  };
}

function _getNameMaxLines({
  expenses,
  role,
}: Readonly<{
  expenses: ExpensePresentation[];
  role: TextRole;
}>): number {
  return expenses.reduce((maxLines, expense) => {
    return Math.max(
      maxLines,
      _getNameLineCount({
        label: expense.label,
        columnX: expense.columnX,
        columnWidth: expense.columnWidth,
        role,
      }),
    );
  }, 1);
}

function _getLayout({
  expenses,
  role,
}: Readonly<{
  expenses: ExpensePresentation[];
  role: TextRole;
}>): Layout {
  const nameMaxLines = _getNameMaxLines({ expenses, role });
  const lineStep = NAME_FONT_SIZE * (role.lineHeight ?? 1.3);
  const amountBaseline = NAME_BASELINE + (nameMaxLines - 1) * lineStep + 26;
  const shareBarY = amountBaseline + 18;
  const shareTextY = shareBarY + 22;
  const braceY = shareTextY + 18;
  return {
    nameBaseline: NAME_BASELINE,
    nameFontSize: NAME_FONT_SIZE,
    amountBaseline,
    shareBarY,
    shareTextY,
    braceY,
    totalY: braceY + 56,
    nameMaxLines,
  };
}

function _getBraceSpan(expenses: ExpensePresentation[]): {
  left: number;
  right: number;
} {
  const first = expenses[0];
  const last = expenses[expenses.length - 1];
  return {
    left: (first?.columnX ?? FIRST_COLUMN_X) - 24,
    right: (last?.columnX ?? FIRST_COLUMN_X + COLUMN_SPAN) + 24,
  };
}

/**
 * Returns ordered expenses, column boxes, contact cues, brace span, and
 * stacked label geometry for `SchoolCostSatchel`, `SatchelWorksurface`,
 * `SatchelExpense`, and `SatchelTotal`.
 */
export function useSchoolCostSatchelPresentation({
  frame,
  input,
  accent,
}: Readonly<Options>): Presentation {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const ordered = _getOrderedExpenses(input);
  const fadeAt = _getLoopFadeAt(motion);
  const travel = _getTravel(motion);
  const braceDuration = _getBraceDuration({ motion, fadeAt });
  const stagger = _getCappedStagger({
    motion,
    travel,
    braceDuration,
    expenseCount: ordered.length,
    fadeAt,
  });
  const expenses = _getExpensePresentations({
    expenses: ordered,
    travel,
    stagger,
  });
  return {
    frame,
    input,
    accent,
    tokens,
    expenses,
    total: ordered.reduce((sum, expense) => {
      return sum + expense.amount;
    }, 0),
    ..._getCueSchedule({ expenses, travel, braceDuration }),
    brace: _getBraceSpan(expenses),
    layout: _getLayout({
      expenses,
      role: tokens.text.graphic.data,
    }),
  };
}
