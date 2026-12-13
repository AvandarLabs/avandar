import { ContinuityThemePlans } from "../../src/continuity/ContinuityThemePlans/ContinuityThemePlans";
import { preview } from "./preview/preview";
import { render } from "./render/render";
import type { Storyboard } from "../../src/storyboard/schema/schema";
import type { VideoThemeSnapshot } from "../../src/videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import type { Options } from "./video.types";

type PictureCommandOptions = {
  options: Options;
  plan: Storyboard;
  theme: VideoThemeSnapshot;
  workspace: string;
};

/**
 * Runs `preview` or `render`, the two commands that draw a picture, under the
 * theme snapshot `runVideoCommand` validated the plan in, so the entry text
 * fit check in `validate()` and the picture share a theme. Its camera preset
 * can lengthen beats, so the stills, the audio mix, and the gates use the
 * themed plan. The composition themes it again, which changes nothing.
 */
export async function runPictureCommand({
  options,
  plan,
  theme,
  workspace,
}: Readonly<PictureCommandOptions>): Promise<void> {
  const themedPlan = ContinuityThemePlans.fromVideoThemeSnapshot({
    plan,
    snapshot: theme,
    overrideIds: [plan.id],
  });
  if (options.command === "preview") {
    console.log(
      "Inspect preview:",
      await preview({
        plan: themedPlan,
        filename: options.filename,
        workspace,
        theme,
      }),
    );
  } else {
    console.log(
      "Finished video:",
      await render({
        plan: themedPlan,
        filename: options.filename,
        workspace,
        theme,
      }),
    );
  }
}
