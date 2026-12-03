import fs from "node:fs/promises";
import path from "node:path";
import { assertTextFitReport } from "../../../src/showcase/textFit/assertTextFitReport";
import { getStoryboardTextFitReport } from "../../../src/showcase/textFit/getStoryboardTextFitReport";
import { StoryboardTimeline } from "../../../src/storyboard/schema/StoryboardTimeline";
import { MediaHelpers } from "../../lib/MediaHelpers/MediaHelpers";
import { productRequirements } from "../../lib/productRequirements/productRequirements";
import { ROOT } from "../video.constants";
import type { Storyboard } from "../../../src/storyboard/schema/schema";
import type { VideoThemeSnapshot } from "../../../src/videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";

type PictureRenderOptions = {
  plan: Storyboard;
  directory: string;
  props: string;
  publicDir: string;
  theme?: VideoThemeSnapshot;
  revision?: string;
};

async function _readThemeFromPropsFile(
  propsPath: string,
): Promise<VideoThemeSnapshot | undefined> {
  try {
    const parsed = JSON.parse(await fs.readFile(propsPath, "utf8")) as {
      theme?: VideoThemeSnapshot;
    };
    return parsed.theme;
  } catch {
    return undefined;
  }
}

/**
 * Preflights themed text fit, then runs the shared render script, which
 * renders, encodes, and gates the picture.
 */
export async function runPictureRender({
  plan,
  directory,
  props,
  publicDir,
  theme,
  revision,
}: Readonly<PictureRenderOptions>): Promise<void> {
  const effectiveTheme = theme ?? (await _readThemeFromPropsFile(props));
  assertTextFitReport(
    getStoryboardTextFitReport({
      plan,
      theme: effectiveTheme,
      revision: revision ?? props,
    }),
  );
  const last = StoryboardTimeline.timeline(plan).at(-1)!;
  const poster = last.startFrame + Math.floor(last.durationInFrames * 0.65);
  await MediaHelpers.run({
    command: "sh",
    args: [path.join(ROOT, "scripts/render.sh"), "story-film", String(poster)],
    options: {
      cwd: ROOT,
      env: {
        ...process.env,
        RENDER_OUT_DIR: directory,
        RENDER_OUTPUT_ID: plan.id,
        RENDER_ENTRY_POINT: productRequirements(plan).needsProduct
          ? "src/avandar-entry.tsx"
          : "src/index.ts",
        RENDER_PUBLIC_DIR: publicDir,
        RENDER_GL: productRequirements(plan).needsMap ? "angle" : "",
        REMOTION_PROPS_FILE: props,
        DELIVER: `${plan.delivery.width}:${plan.delivery.height}`,
        STANDALONE: plan.purpose === "standalone" ? "1" : "0",
        // Always set, even empty, so an exported value never leaks in.
        DECLARED_CUTS: StoryboardTimeline.declaredCutFrames(plan).join(","),
        KEEP_RENDER_FRAMES: "1",
      },
    },
  });
}
