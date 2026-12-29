import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import {
  getPaintedInkFromMarkup,
  getUnion,
  type Box,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import type { Word } from "../../GroupedValuePicker/__tests__/listWordClashes";
import type { Input } from "../SavedSeedSeasonReturn.schema";
import { propGt } from "@avandar/utils";

/** The four places a kilogram can lie in, and the hand that carries it. */
export const SEED_PLACES = ["used", "stored", "lost", "sown"] as const;
/** One of these places. */
export type SeedPlace = (typeof SEED_PLACES)[number];
/** The hundredths a frame writes, by where they are. */
export type SeedReading = Partial<Record<SeedPlace | "onTheWay", number>>;

/** The markers of the drawn shares, by the place each one ends in. */
export const SHARE_MARKERS: Record<SeedPlace, string> = {
  used: "data-seed-current",
  stored: "data-seed-remaining",
  lost: "data-seed-loss",
  sown: "data-seed-sown",
};

/** Every amount written over this line is on its way. */
const OVER_PLACES = 330;
/** A name and its amount stand in one column, one of them maybe indented. */
const MOST_INDENT = 30;

type Frame = { markup: string; input: Input };

/** The hundredths a text says, or undefined when it is no amount. */
function _getHundredths({
  label,
  unit,
}: Readonly<{ label: string; unit: string }>): number | undefined {
  const [number, ...rest] = label.split(" ");
  const isAmount = rest.join(" ") === unit && /^\d+(\.\d{1,2})?$/.test(number);
  return isAmount ? Math.round(Number(number) * 100) : undefined;
}

type Amount = Word & { hundredths: number };

/** Every amount a frame writes, from the top down. */
export function listAmounts({ markup, input }: Readonly<Frame>): Amount[] {
  return getWordsFromMarkup(markup)
    .flatMap((word) => {
      const hundredths = _getHundredths({
        label: word.label,
        unit: input.crop.unitLabel,
      });
      return hundredths === undefined ? [] : [{ ...word, hundredths }];
    })
    .sort((one, other) => {
      return one.top - other.top;
    });
}

/** The words that name a place now or later. */
function _getPlaceNames({ balanceLabels }: Input): Record<SeedPlace, string[]> {
  return {
    used: [balanceLabels.currentUse],
    stored: [balanceLabels.reserved, balanceLabels.remaining],
    lost: [balanceLabels.storageLoss],
    sown: [balanceLabels.sown],
  };
}

/** The highest amount in the column of a name, or undefined without one. */
function _getAmountInColumn({
  words,
  amounts,
  names,
}: Readonly<{
  words: readonly Word[];
  amounts: readonly Amount[];
  names: readonly string[];
}>): Amount | undefined {
  const columns = words.filter(({ label }) => {
    return names.includes(label);
  });
  return amounts.find(({ left }) => {
    return columns.some((name) => {
      return Math.abs(name.left - left) <= MOST_INDENT;
    });
  });
}

/**
 * The amounts a frame writes, by the place each one stands at. An amount over
 * the places is on its way. The total of the kept seed at the end is left out.
 */
export function readSeedAmounts({
  markup,
  input,
}: Readonly<Frame>): SeedReading {
  const words = getWordsFromMarkup(markup);
  const amounts = listAmounts({ markup, input });
  const placed = amounts.filter(propGt("top", OVER_PLACES));
  const onTheWay = amounts.find((amount) => {
    return !placed.includes(amount);
  });
  const names = _getPlaceNames(input);
  const reading = SEED_PLACES.flatMap((place) => {
    const amount = _getAmountInColumn({
      words,
      amounts: placed,
      names: names[place],
    });
    return amount ? [[place, amount.hundredths] as const] : [];
  });
  // The whole harvest lies on the mat before that place has its name.
  const first = placed[0];
  const isUnnamed = placed.length === 1 && reading.length === 0;
  return {
    ...Object.fromEntries(reading),
    ...(isUnnamed ? { used: first.hundredths } : {}),
    ...(onTheWay ? { onTheWay: onTheWay.hundredths } : {}),
  };
}

/** Everything a frame paints under one mark, or under one value of it. */
export function getMarkedInk({
  markup,
  name,
  value,
}: Readonly<{ markup: string; name: string; value?: string }>): Ink[] {
  return getPaintedInkFromMarkup(markup).filter(({ data }) => {
    return value === undefined
      ? data[name] !== undefined
      : data[name] === value;
  });
}

/** The box around everything a frame paints under one mark. */
export function getMarkedBox(
  options: Parameters<typeof getMarkedInk>[0],
): Box | undefined {
  return getUnion(getMarkedInk(options));
}

/** The drawn share that ends in a place, or undefined while it has no width. */
export function getShare({
  markup,
  place,
}: Readonly<{ markup: string; place: SeedPlace }>): Box | undefined {
  const [tag] =
    markup.match(new RegExp(`<rect[^>]* ${SHARE_MARKERS[place]}="[^>]*>`)) ??
    [];
  if (!tag) {
    return undefined;
  }
  const [x, y, width, height] = ["x", "y", "width", "height"].map((name) => {
    return Number(tag.match(new RegExp(` ${name}="([^"]*)"`))![1]);
  });
  return width > 0
    ? { left: x, top: y, right: x + width, bottom: y + height }
    : undefined;
}
