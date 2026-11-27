import { assertTextFitReport } from "../../src/showcase/textFit/assertTextFitReport";
import { getStoryboardTextFitReport } from "../../src/showcase/textFit/getStoryboardTextFitReport";
import { MediaHelpers } from "../lib/MediaHelpers/MediaHelpers";
import {
  getAssetReferencesFromPlan,
  getPublicAssetPathFromAsset,
} from "../lib/planHelpers/planHelpers";
import type { FilmTextFitReport } from "../../src/showcase/textFit/filmTextFit.types";
import type { Storyboard } from "../../src/storyboard/schema/schema";
import type { StoryboardCaptionOptions } from "../../src/storyboard/schema/storyboardSchema/storyboardSchema";
import type { VideoThemeSnapshot } from "../../src/videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";

type ValidatePlanOptions = {
  plan: Storyboard;
  workspace: string;
  theme?: VideoThemeSnapshot;
  revision?: string;
  showCaptions?: boolean;
  captionOptions?: Readonly<StoryboardCaptionOptions>;
};

/**
 * Preflights themed text fit before checking that a plan's assets exist and
 * its media timing fits its cues. Defaults to `classic` when `theme` is
 * omitted.
 */
export async function validate({
  plan,
  workspace,
  theme,
  revision = "0",
  showCaptions,
  captionOptions,
}: Readonly<ValidatePlanOptions>): Promise<FilmTextFitReport> {
  const report = assertTextFitReport(
    getStoryboardTextFitReport({
      plan,
      theme,
      revision,
      showCaptions,
      captionOptions,
    }),
  );
  // Reject the first unsafe asset before probing any media.
  await getAssetReferencesFromPlan(plan).reduce<Promise<void>>(
    async (previous, asset) => {
      // Each asset check must wait for the previous one so the first unsafe
      // path rejects before probing later files.
      // react-doctor-disable-next-line async-await-in-loop
      await previous;
      await getPublicAssetPathFromAsset({
        root: workspace,
        asset,
      });
    },
    Promise.resolve(),
  );
  await MediaHelpers.validateMedia({
    plan,
    root: workspace,
  });
  return report;
}
