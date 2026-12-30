import assert from "node:assert/strict";
import type { ChartFrame } from "./chartStage";

/** The opacity each bar is softened to, in the order of the rows. */
export function getBarOpacities({ markup }: Readonly<ChartFrame>): number[] {
  return [
    ...markup.matchAll(/data-bar-emphasis="[^"]*" opacity="([^"]*)"/g),
  ].map(([, opacity]) => {
    return Number(opacity);
  });
}

/** How strongly a heading is painted, or 0 when it is not on the picture. */
export function getHeadingOpacity({
  drawn,
  heading,
}: Readonly<{ drawn: ChartFrame; heading: string }>): number {
  const found = drawn.texts.filter(({ label }) => {
    return label === heading;
  });
  assert.equal(drawn.markup.includes(heading), found.length === 1, heading);
  return found[0]?.lines[0].opacity ?? 0;
}

/** How strongly the pointer is painted, or 0 when it is not on the picture. */
export function getPointerOpacity({ ink }: Readonly<ChartFrame>): number {
  return Math.max(
    0,
    ...ink
      .filter(({ data }) => {
        return "data-context" in data;
      })
      .map(({ opacity }) => {
        return opacity;
      }),
  );
}
