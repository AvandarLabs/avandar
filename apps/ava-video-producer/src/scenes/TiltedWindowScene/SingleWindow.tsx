import { PrimaryWindow } from "./PrimaryWindow/PrimaryWindow";
import { SecondaryWindow } from "./SecondaryWindow";
import type { SizedProps as Props } from "./TiltedWindowSceneShared/TiltedWindowSceneShared.types";
import type { ReactNode } from "react";

/**
 * Draws the primary window and its optional secondary window. The second one
 * is not mounted before its cue: waiting beside the frame, its blur would
 * reach into the picture.
 */
export function SingleWindow({
  secondary,
  ...windowProps
}: Readonly<Props>): ReactNode {
  return (
    <>
      <PrimaryWindow {...windowProps} />
      {secondary && windowProps.frame >= secondary.atFrame ? (
        <SecondaryWindow {...windowProps} secondary={secondary} />
      ) : undefined}
    </>
  );
}
