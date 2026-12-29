import { useQuietLineColor } from "../../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "../ReleaseRepairObligations.schema";

/**
 * The color of a point's mark: what holds the page back stands out most, an
 * open follow-up has the accent, and what is resolved steps back.
 */
export function useIssueColor({
  issue: { state, releaseRole },
  accent,
  on,
}: Readonly<{
  issue: Input["issues"][number];
  accent: string;
  /** What it is told from: the page, or the ground beside a mark. */
  on: "surface" | "ground";
}>): string {
  const { highlight } = GraphicThemeHooks.useGraphicTokens().color;
  const quiet = useQuietLineColor({ accent, on });
  if (state === "resolved") {
    return quiet;
  }
  return releaseRole === "blocking" ? highlight : accent;
}
