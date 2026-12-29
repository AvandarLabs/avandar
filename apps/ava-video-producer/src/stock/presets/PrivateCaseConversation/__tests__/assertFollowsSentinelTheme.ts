import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SentinelVideoTheme } from "../../../../../tests/helpers/SentinelVideoTheme/SentinelVideoTheme";
import { VideoThemeScope } from "../../../../videoTheme/VideoThemeScope/VideoThemeScope";
import { StockGraphic } from "../../../StockGraphic/StockGraphic";
import type { StockRequest } from "../../../contracts/StockContract.types";

/**
 * Checks that nothing on some frames keeps a value of Classic when the theme
 * replaces every one of them.
 *
 * @param options.marks Text of the markup that each has to turn up on one of
 * the frames, for marks that are only there for a part of the clip.
 */
export function assertFollowsSentinelTheme({
  request,
  frames,
  marks,
}: Readonly<{
  request: StockRequest;
  frames: readonly number[];
  marks: readonly string[];
}>): void {
  const render = (frame: number): string => {
    return renderToStaticMarkup(
      createElement(VideoThemeScope, {
        patches: [SentinelVideoTheme.SENTINEL_THEME],
        children: createElement(StockGraphic, { ...request, frame }),
      }),
    );
  };
  const drawn = frames.map(render).join("");
  marks.forEach((mark) => {
    assert.ok(drawn.includes(mark), `${mark} is on none of the frames`);
  });
  assert.deepEqual(
    SentinelVideoTheme.findClassicValuesAcrossFrames({ frames, render }),
    [],
  );
}
