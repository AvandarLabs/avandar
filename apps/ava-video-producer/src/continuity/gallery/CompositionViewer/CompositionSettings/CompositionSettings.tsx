import { useMemo, type ReactNode, type RefObject } from "react";
import {
  AtlasPanelTabs,
  type AtlasPanelTab,
} from "../../../../gallery/AtlasLayout/AtlasPanelTabs/AtlasPanelTabs";
import { useGalleryVideoTheme } from "../../../../gallery/GalleryVideoTheme/useGalleryVideoTheme";
import { VideoThemePanel } from "../../../../gallery/VideoThemePanel/VideoThemePanel";
import {
  ThemeDrafts,
  type ExportTheme,
} from "../../../../videoThemeEditor/ThemeDrafts/ThemeDrafts";
import { isSceneEntry } from "../../../isSceneEntry";
import { useCompositionTheme } from "../useCompositionTheme/useCompositionTheme";
import { CompositionSettingsDetails } from "./CompositionSettingsDetails";
import type { ContinuityCatalogEntry } from "../../../isSceneEntry";
import type { useCompositionAppearance } from "../useCompositionAppearance/useCompositionAppearance";

type Props = {
  selected: ContinuityCatalogEntry;
  captions: boolean | undefined;
  player: RefObject<HTMLIFrameElement | null>;
  appearance: ReturnType<typeof useCompositionAppearance>;
  tab: AtlasPanelTab;
  onTabChange: (tab: AtlasPanelTab) => void;
};

type CompositionDraftTheme = {
  isScene: boolean;
  exportTheme: ExportTheme;
  theme: ReturnType<typeof useCompositionTheme>;
};

/**
 * The draft's theme for one composition: what its player shows and what its
 * export sends.
 */
function useCompositionDraftTheme({
  selected,
  player,
  appearance,
}: Readonly<{
  selected: ContinuityCatalogEntry;
  player: RefObject<HTMLIFrameElement | null>;
  appearance: ReturnType<typeof useCompositionAppearance>;
}>): CompositionDraftTheme {
  const { library, themeId, validDraft, hasIssues } = useGalleryVideoTheme();
  const isScene = isSceneEntry(selected);
  const snapshot = useMemo(() => {
    return isScene
      ? undefined
      : ThemeDrafts.toSnapshot({
          library,
          themeId,
          draft: validDraft,
          itemId: selected.id,
        });
  }, [isScene, library, themeId, validDraft, selected.id]);
  const exportTheme = useMemo(() => {
    return ThemeDrafts.toExportTheme({
      library,
      themeId,
      draft: validDraft,
      itemId: selected.id,
    });
  }, [library, themeId, validDraft, selected.id]);
  const appearanceKey = isScene ? "" : JSON.stringify(appearance.draft);
  const theme = useCompositionTheme({
    id: selected.id,
    player,
    snapshot,
    appearanceKey,
    isScene,
    hasDraftIssues: hasIssues,
  });
  return { isScene, exportTheme, theme };
}

function _makeCompositionDataAttributes(
  theme: Readonly<ReturnType<typeof useCompositionTheme>>,
): Record<string, string> {
  const identity = theme.acknowledgedIdentity;
  return {
    "data-acknowledged-theme-hash": identity?.hash ?? "",
    "data-acknowledged-font-signature": identity?.filmFontSignature ?? "",
    "data-acknowledged-request-key": identity?.requestKey ?? "",
    "data-preview-stale": theme.isPreviewStale ? "true" : "false",
  };
}

/**
 * The settings column: appearance and downloads, plus the design tokens for the
 * composition.
 */
export function CompositionSettings({
  selected,
  captions,
  player,
  appearance,
  tab,
  onTabChange,
}: Readonly<Props>): ReactNode {
  const { hasIssues, draftIssueCount } = useGalleryVideoTheme();
  const { isScene, exportTheme, theme } = useCompositionDraftTheme({
    selected,
    player,
    appearance,
  });
  const capabilityCount = draftIssueCount ?? (hasIssues ? 1 : 0);
  const tokenIssueCount = theme.fitIssues.length + capabilityCount;
  return (
    <div {..._makeCompositionDataAttributes(theme)}>
      <AtlasPanelTabs
        tab={tab}
        onTabChange={onTabChange}
        tokenIssueCount={isScene ? 0 : tokenIssueCount}
        details={
          <CompositionSettingsDetails
            id={selected.id}
            captions={captions}
            appearance={appearance}
            isScene={isScene}
            exportTheme={exportTheme}
            theme={theme}
          />
        }
        tokens={
          isScene ? undefined : (
            <VideoThemePanel
              key={selected.id}
              item={{
                id: selected.id,
                scopeLabel: "This composition only",
                name: "This composition",
                surface: "composition",
              }}
              usedTokens={theme.usedTokens}
              currentFitIssues={theme.fitIssues}
            />
          )
        }
      />
    </div>
  );
}
