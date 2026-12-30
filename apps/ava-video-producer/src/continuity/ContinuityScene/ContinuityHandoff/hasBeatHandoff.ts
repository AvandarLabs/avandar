import type { ContinuityBeat } from "../../continuitySchema/continuitySchema";
/** Whether a beat's transition draws anything above the beats it joins. */
export function hasBeatHandoff({
  transition: { scope, band, focus },
}: Readonly<Pick<ContinuityBeat, "transition">>): boolean {
  return Boolean(scope ?? band ?? focus?.ring);
}
