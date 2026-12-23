import { CameraTrack } from "../../motion-components/CameraTrack/CameraTrack";
import { CONTINUITY_STAGE } from "../continuityStage";
import type { MotionSettingsTheme } from "../../motion-components/MotionSettings/MotionSettings";
import type { ResolvedVideoSemantic } from "../../videoTheme/videoTheme.types";
import type {
  ContinuityAnchor,
  ContinuityBeat,
} from "../continuitySchema/continuitySchema";

type Options = {
  beat: ContinuityBeat;
  /** Beat frame whose camera view to use. */
  beatFrame: number;
  cameraMotion: boolean;
  /** Where the theme places a stock diagram on the stage. */
  graphicInset: ResolvedVideoSemantic["layout"]["stage"]["graphicInset"];
  settings: MotionSettingsTheme;
};
/** The diagram a stock beat's camera frames. */
const DIAGRAM = { width: 960, height: 600 };
/**
 * Stage bounds of a beat's shared object on one of its frames, or undefined
 * for a beat without one. Bounds that follow the camera were measured in the
 * wide view, so they are scaled around the graphic's centre and shifted by the
 * camera's distance from the diagram's centre.
 */
export function getContinuityTokenAnchor({
  beat: { token, content },
  beatFrame,
  cameraMotion,
  graphicInset,
  settings,
}: Readonly<Options>): ContinuityAnchor | undefined {
  if (!token?.followsCamera || content.kind !== "stock") {
    return token?.anchor;
  }
  const { anchor } = token;
  const pose = CameraTrack.getPose({
    keys: content.camera,
    frame: beatFrame,
    enabled: cameraMotion,
    options: content.cameraOptions,
    viewport: DIAGRAM,
    theme: settings,
  });
  const { x: side = 0, top = 0, bottom = 0 } = graphicInset;
  const width = CONTINUITY_STAGE.width - 2 * side;
  const height = CONTINUITY_STAGE.height - top - bottom;
  const scale =
    pose.zoom * Math.min(width / DIAGRAM.width, height / DIAGRAM.height);
  const centre = { x: side + width / 2, y: top + height / 2 };
  return {
    x:
      centre.x +
      pose.zoom * (anchor.x - centre.x) +
      scale * (DIAGRAM.width / 2 - pose.x),
    y:
      centre.y +
      pose.zoom * (anchor.y - centre.y) +
      scale * (DIAGRAM.height / 2 - pose.y),
    width: anchor.width * pose.zoom,
    height: anchor.height * pose.zoom,
  };
}
