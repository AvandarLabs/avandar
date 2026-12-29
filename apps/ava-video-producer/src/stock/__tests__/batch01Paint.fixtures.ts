import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { getStockRequestTextFitReport } from "../../showcase/textFit/getStockRequestTextFitReport";
import { BUILT_IN_VIDEO_THEMES } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { VideoThemeSnapshots } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { StockGraphic } from "../StockGraphic/StockGraphic";
import type {
  VideoThemePatch,
  VideoThemeSource,
} from "../../videoTheme/videoTheme.types";
import type { StockRequest } from "../contracts/StockContract.types";
import { propEq } from "@avandar/utils";

type BatchPaint = {
  report: ReturnType<typeof getStockRequestTextFitReport>;
  draw: () => string;
  source: VideoThemeSource;
};
type ThemeId = "classic" | "inter-studio" | "figtree-studio";

/** Runs publication and makes the corresponding themed SVG draw available. */
export function exerciseBatch01Paint(
  request: StockRequest,
  patches: VideoThemePatch[],
  frame: number,
  themeId: ThemeId = "inter-studio",
): BatchPaint {
  const theme = VideoThemeSnapshots.fromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId,
    patches,
  });
  const overrideIds = [request.preset];
  const source = VideoThemeSnapshots.toSource({ snapshot: theme, overrideIds });
  return {
    source,
    report: getStockRequestTextFitReport({ request, theme, overrideIds }),
    draw(): string {
      return renderToStaticMarkup(
        createElement(VideoThemeProvider, {
          source,
          element: "none",
          children: createElement(StockGraphic, { ...request, frame }),
        }),
      );
    },
  };
}

/** Asserts the same authored field is rejected in preflight and drawing. */
export function assertBatch01Rejected(
  result: ReturnType<typeof exerciseBatch01Paint>,
  field: string,
): void {
  assert.equal(result.report.ok, false, JSON.stringify(result.report.issues));
  const inputPath = `input.${field}`;
  assert.ok(
    result.report.issues.some(propEq("field", inputPath)),
    JSON.stringify(result.report.issues),
  );
  assert.throws(result.draw, (error) => {
    return error instanceof Error && error.message.includes(field);
  });
}
