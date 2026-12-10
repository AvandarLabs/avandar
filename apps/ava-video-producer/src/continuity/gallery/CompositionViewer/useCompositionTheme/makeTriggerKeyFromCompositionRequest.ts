import type { VideoThemeSnapshot } from "../../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";

type Options = {
  id: string;
  snapshot: VideoThemeSnapshot | undefined;
  appearanceKey: string;
  attempt: number;
};

/**
 * The key whose change advances a composition's request revision: the film
 * id, the whole posted snapshot, the appearance options and the retry
 * attempt. It carries the whole snapshot, so a saved per-item override that
 * leaves the root theme hash unchanged still makes a new request.
 */
export function makeTriggerKeyFromCompositionRequest(
  options: Readonly<Options>,
): string {
  const { id, snapshot, appearanceKey, attempt } = options;
  const snapshotKey = snapshot ? JSON.stringify(snapshot) : "";
  return JSON.stringify([id, snapshotKey, appearanceKey, attempt]);
}
