/** Which way a page reads: `rtl` for Arabic, `ltr` for the others. */
export type PageDirection = "ltr" | "rtl";

type HorizontalBox = { left: number; width: number };

/**
 * Converts between screen x positions and distances from a box's start edge,
 * the edge reading begins at. Page layout is stored as "before" and "after",
 * so every pointer position goes through here and one set of rules covers
 * both left-to-right and right-to-left pages.
 */
export const LogicalAxis = {
  /** How far a pointer is from the box's start edge, in pixels. */
  getInlineOffset: (
    options: Readonly<{
      box: HorizontalBox;
      clientX: number;
      direction: PageDirection;
    }>,
  ): number => {
    const { box, clientX, direction } = options;
    return direction === "ltr"
      ? clientX - box.left
      : box.left + box.width - clientX;
  },

  /** The screen x position a given distance from the box's start edge. */
  getClientX: (
    options: Readonly<{
      box: HorizontalBox;
      inlineOffset: number;
      direction: PageDirection;
    }>,
  ): number => {
    const { box, inlineOffset, direction } = options;
    return direction === "ltr"
      ? box.left + inlineOffset
      : box.left + box.width - inlineOffset;
  },
};
