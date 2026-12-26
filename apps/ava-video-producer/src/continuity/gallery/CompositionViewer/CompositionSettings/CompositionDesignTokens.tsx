import { VideoThemePanel } from "../../../../gallery/VideoThemePanel/VideoThemePanel";
import type { useCompositionTheme } from "../useCompositionTheme/useCompositionTheme";
import type { ReactNode } from "react";

type Props = {
  id: string;
  theme: ReturnType<typeof useCompositionTheme>;
};

/**
 * The design tokens tab of one composition, edited as an item of its own so
 * its overrides apply to that composition only.
 */
export function CompositionDesignTokens({
  id,
  theme,
}: Readonly<Props>): ReactNode {
  return (
    <VideoThemePanel
      item={{
        id,
        scopeLabel: "This composition only",
        name: "This composition",
        surface: "composition",
      }}
      usedTokens={theme.usedTokens}
      currentFitIssues={theme.fitIssues}
    />
  );
}
