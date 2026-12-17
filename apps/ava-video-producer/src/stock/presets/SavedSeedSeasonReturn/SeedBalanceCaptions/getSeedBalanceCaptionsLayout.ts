import type { getSeedSceneFromFrame } from "../getSeedSceneFromFrame";

/** Layout and appearance values returned for the current frame. */
type Presentation = {
  values: number[];
  activeNameIndexes: number[];
};

/**
 * Returns active seed balance name indexes and values for the current frame for
 * `SeedBalanceCaptions`.
 */
export function getSeedBalanceCaptionsLayout({
  scene,
  frame,
}: Readonly<{
  scene: ReturnType<typeof getSeedSceneFromFrame>;
  frame: number;
}>): Presentation {
  const values = [
    frame < 12 ? scene.harvest : scene.current,
    frame < 12
      ? 0
      : !scene.hasCompletedSowing
        ? scene.reserve - (frame >= 100 ? scene.loss : 0)
        : scene.remaining,
    frame < 100 ? 0 : scene.loss,
    scene.hasCompletedSowing ? scene.sown : 0,
  ];
  const activeNameIndexes = [
    frame < 12 ? 0 : 1,
    scene.hasCompletedSowing ? 1 : 0,
    0,
    0,
  ];
  return { values, activeNameIndexes };
}
