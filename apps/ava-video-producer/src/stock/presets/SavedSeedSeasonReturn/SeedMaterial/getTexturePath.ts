/** The pattern that a part of the seed carries besides its color. */
export type SeedTexture = "stripes" | "ticks";

type Box = { x: number; y: number; width: number; height: number };

/** The pattern keeps this far from the edges, so its lines stay inside. */
const INSET = 2.5;
/** From one line to the next, as shares of the height. */
const STRIPE_STEP = 0.6;
const TICK_STEP = 0.5;
/** The shortest piece of a cut stripe that is still drawn, as a share. */
const SHORTEST = 0.2;

/** Slanted lines from the lower to the upper edge, cut off at both ends. */
function _getStripes({ x, y, width, height }: Readonly<Box>): string {
  const [left, right] = [x + INSET, x + width - INSET];
  const [top, bottom] = [y + INSET, y + height - INSET];
  const rise = bottom - top;
  const step = height * STRIPE_STEP;
  const first = left - rise + step / 2;
  const numStripes = Math.max(0, Math.ceil((right - first) / step));
  return Array.from({ length: numStripes }, (_, index) => {
    const start = first + index * step;
    const from = Math.max(0, (left - start) / rise);
    const to = Math.min(1, (right - start) / rise);
    return to - from < SHORTEST
      ? ""
      : [
          `M${start + from * rise} ${bottom - from * rise}`,
          `L${start + to * rise} ${bottom - to * rise}`,
        ].join(" ");
  })
    .filter(Boolean)
    .join(" ");
}

/** Short upright lines in a row, like seeds in a furrow. */
function _getTicks({ x, y, width, height }: Readonly<Box>): string {
  const step = height * TICK_STEP;
  const numTicks = Math.floor(width / step);
  const start = x + (width - (numTicks - 1) * step) / 2;
  return Array.from({ length: numTicks }, (_, index) => {
    const [from, to] = [y + height / 4, y + (height * 3) / 4];
    return `M${start + index * step} ${from} V${to}`;
  }).join(" ");
}

/**
 * The lines of a pattern inside a box, or an empty path where the box is too
 * narrow for one. Parts of the seed can then be told apart without color.
 */
export function getTexturePath({
  texture,
  ...box
}: Readonly<Box & { texture: SeedTexture }>): string {
  if (box.width <= 2 * INSET) {
    return "";
  }
  return texture === "stripes" ? _getStripes(box) : _getTicks(box);
}
