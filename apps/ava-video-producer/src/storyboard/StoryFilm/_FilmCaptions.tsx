import { CaptionOverlay } from "../../scenes/CaptionOverlay";
import { type Storyboard } from "../schema/schema";
import { StoryboardTimeline } from "../schema/StoryboardTimeline";
import type { StoryFilmCaptionOptions } from "./StoryFilmShared/StoryFilmShared.types";
import type { ReactNode } from "react";

type Props = {
  plan: Storyboard;
  frame: number;
  captionOptions?: Readonly<StoryFilmCaptionOptions>;
};

/** Shows the active storyboard caption for `FilmFrame` at a film frame. */
export function _FilmCaptions({
  plan,
  frame,
  captionOptions,
}: Readonly<Props>): ReactNode {
  return (
    <CaptionOverlay
      frame={frame}
      cues={StoryboardTimeline.absoluteCues(plan)}
      width={plan.width}
      height={plan.height}
      fontSize={captionOptions?.fontSize}
      bottom={captionOptions?.bottom}
      borderWidth={captionOptions?.borderWidth}
    />
  );
}
