import { CLEARANCE, CONTACT_STRIP, PAPER_INSET } from "./reportScene.constants";

/**
 * Bottom of a page's own room, from the page's origin. The strip below it may
 * be covered, so the page's accent line and its number end above it.
 */
export function getPageRoomBottom(pageHeight: number): number {
  return pageHeight - PAPER_INSET.y - CONTACT_STRIP - CLEARANCE;
}
