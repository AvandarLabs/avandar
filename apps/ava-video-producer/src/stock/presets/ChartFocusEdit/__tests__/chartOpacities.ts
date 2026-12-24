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

/** How strongly a heading is painted, or 0 when it is not mounted. */
export function getHeadingOpacity({
  drawn,
  heading,
}: Readonly<{ drawn: ChartFrame; heading: string }>): number {
  const found = drawn.markup.match(
    new RegExp(
      `<g data-state-heading="[^"]*" opacity="([^"]*)"><text[^>]*aria-label="${heading}"`,
    ),
  );
  assert.equal(drawn.markup.includes(heading), Boolean(found), heading);
  return Number(found?.[1] ?? 0);
}

/** How strongly the pointer is painted, or 0 when it is not mounted. */
export function getPointerOpacity({ markup }: Readonly<ChartFrame>): number {
  return Number(
    markup.match(/data-context="[^"]*" opacity="([^"]*)"/)?.[1] ?? 0,
  );
}
