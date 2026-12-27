import { BlockMoves } from "@/views/DataPageView/layout/BlockMoves/BlockMoves";
import type { Transaction } from "@tiptap/pm/state";

/**
 * Takes the block that starts at `position` off the page, along with the
 * column it leaves empty. The last block of a page or a box leaves a blank
 * line in its place.
 */
export function removeDataPageBlock(tr: Transaction, position: number): void {
  BlockMoves.removeBlock(tr, position);
}
