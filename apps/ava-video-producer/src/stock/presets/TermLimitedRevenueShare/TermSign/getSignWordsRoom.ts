import type { RevenueLayout } from "../revenueLayout.constants";

type SignWordsRoom = {
  x: number;
  y: number;
  width: number;
  bottom: number;
  maxLines: number;
  anchor: "start" | "end";
};

/** From the middle of the sign to its words. */
const SIGN_ROOM = 22;

/**
 * The room for the words of the sign: beside it, on the side that has more.
 * It never has less than half of the row.
 */
export function getSignWordsRoom({
  x,
  sign: { left, right, wordsY, bottom },
}: Readonly<{ x: number; sign: RevenueLayout["sign"] }>): SignWordsRoom {
  const [before, after] = [x - SIGN_ROOM - left, right - x - SIGN_ROOM];
  const room = { y: wordsY, bottom, maxLines: 4 };
  return after >= before
    ? { ...room, x: x + SIGN_ROOM, width: after, anchor: "start" }
    : { ...room, x: x - SIGN_ROOM, width: before, anchor: "end" };
}
