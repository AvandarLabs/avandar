import { useStackWidth } from "../../../primitives/useLabelStacks/useStackWidth";
import type { LabelStackRoom } from "../../../primitives/useLabelStacks/getLabelStackRooms/getLabelStackRooms";

/** The space for the sample, and after the name and the amount. */
const SPACE = { key: 22, name: 9, amount: 6 };

/**
 * Where the name, the amount and the unit of one kind of area start. They
 * follow each other closely, so that an amount is read with its own name.
 */
export function useAreaPlaces({
  x,
  name,
  amount,
  rooms,
}: Readonly<{
  /** Where the sample stands. */
  x: number;
  name: string;
  amount: string;
  rooms: Record<"name" | "amount", LabelStackRoom>;
}>): { nameX: number; amountX: number; unitX: number } {
  const getWidth = useStackWidth();
  const nameX = x + SPACE.key;
  const amountX =
    nameX + getWidth({ text: name, room: rooms.name }) + SPACE.name;
  const unitX =
    amountX + getWidth({ text: amount, room: rooms.amount }) + SPACE.amount;
  return { nameX, amountX, unitX };
}
