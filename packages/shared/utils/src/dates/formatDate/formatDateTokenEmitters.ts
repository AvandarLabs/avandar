import type { FormatToken as Token } from "@utils/dates/date-utils/formatPatternConstants.ts";

/** Calendar, clock, and offset fields read once per formatted date. */
export type ZonedFieldBag = {
  dayPeriodLower: string;
  dayPeriodUpper: string;
  dayOfMonth: number;
  hour12: number;
  hour24: number;
  millisecond: number;
  minute: number;
  month: number;
  monthLong: string;
  monthShort: string;
  offsetIso: string;
  second: number;
  weekdayIndex: number;
  weekdayLong: string;
  weekdayShort: string;
  year: number;
};

/** Emits one format token's text from the zoned field bag. */
export const TOKEN_EMITTERS: Record<
  Token,
  (bag: ZonedFieldBag, msPadded: string) => string
> = {
  M: (bag) => {
    return String(bag.month);
  },
  MM: (bag) => {
    return String(bag.month).padStart(2, "0");
  },
  MMM: (bag) => {
    return bag.monthShort;
  },
  MMMM: (bag) => {
    return bag.monthLong;
  },
  YY: (bag) => {
    return String(bag.year).slice(-2);
  },
  YYYY: (bag) => {
    return String(bag.year).padStart(4, "0");
  },
  D: (bag) => {
    return String(bag.dayOfMonth);
  },
  DD: (bag) => {
    return String(bag.dayOfMonth).padStart(2, "0");
  },
  d: (bag) => {
    return String(bag.weekdayIndex);
  },
  dd: (bag) => {
    return String(bag.weekdayIndex).padStart(2, "0");
  },
  ddd: (bag) => {
    return bag.weekdayShort;
  },
  dddd: (bag) => {
    return bag.weekdayLong;
  },
  H: (bag) => {
    return String(bag.hour24);
  },
  HH: (bag) => {
    return String(bag.hour24).padStart(2, "0");
  },
  h: (bag) => {
    return String(bag.hour12);
  },
  hh: (bag) => {
    return String(bag.hour12).padStart(2, "0");
  },
  m: (bag) => {
    return String(bag.minute);
  },
  mm: (bag) => {
    return String(bag.minute).padStart(2, "0");
  },
  s: (bag) => {
    return String(bag.second);
  },
  ss: (bag) => {
    return String(bag.second).padStart(2, "0");
  },
  S: (_bag, msPadded) => {
    return msPadded.slice(0, 1);
  },
  SS: (_bag, msPadded) => {
    return msPadded.slice(0, 2);
  },
  SSS: (_bag, msPadded) => {
    return msPadded;
  },
  A: (bag) => {
    return bag.dayPeriodUpper;
  },
  a: (bag) => {
    return bag.dayPeriodLower;
  },
  Z: (bag) => {
    return bag.offsetIso;
  },
};
