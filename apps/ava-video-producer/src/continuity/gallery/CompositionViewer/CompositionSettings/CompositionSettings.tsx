import { useMemo, type ReactNode, type RefObject } from "react";
import {
  AtlasPanelTabs,
  type AtlasPanelTab,
} from "../../../../gallery/AtlasLayout/AtlasPanelTabs/AtlasPanelTabs";
import { useGalleryVideoTheme } from "../../../../gallery/GalleryVideoTheme/useGalleryVideoTheme";
import { VideoThemePanel } from "../../../../gallery/VideoThemePanel/VideoThemePanel";
import { ThemeDrafts } from "../../../../videoThemeEditor/ThemeDrafts/ThemeDrafts";
import { isSceneEntry } from "../../../isSceneEntry";
import { useCompositionTheme } from "../useCompositionTheme/useCompositionTheme";
import { CompositionSettingsDetails } from "./CompositionSettingsDetails";
import type { ContinuityCatalogEntry } from "../../../isSceneEntry";
import type { useCompositionAppearance } from "../useCompositionAppearance/useCompositionAppearance";

type Props = Readonly<{
  selected: ContinuityCatalogEntry;
  captions: boolean | undefined;
  player: RefObject<HTMLIFrameElement | null>;
  appearance: ReturnType<typeof useCompositionAppearance>;
  tab: AtlasPanelTab;
  onTabChange: (tab: AtlasPanelTab) => void;
}>;

/**
 * The draft's theme for one composition: what its player shows and what its
 * export sends.
 */
function useCompositionDraftTheme({
  selected,
  player,
}: Readonly<{
  selected: ContinuityCatalogEntry;
  player: RefObject<HTMLIFrameElement | null>;
}>) {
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
  const theme = useCompositionTheme({
    id: selected.id,
    player,
    snapshot,
    isScene,
    hasDraftIssues: hasIssues,
  });
  return { isScene, exportTheme, theme };
}

function _renderCompositionTokens(
  options: Readonly<{
    isScene: boolean;
    id: string;
    theme: ReturnType<typeof useCompositionTheme>;
  }>,
): ReactNode {
  if (options.isScene) {
    return undefined;
  }
  return (
    <VideoThemePanel
      key={options.id}
      item={{
        id: options.id,
        scopeLabel: "This composition only",
        name: "This composition",
      }}
      usedTokens={options.theme.usedTokens}
      currentFitIssues={options.theme.fitIssues}
    />
  );
}

/**
 * The settings column: appearance and downloads, plus the design tokens for the
 * composition.
 */
export function CompositionSettings(props: Props): ReactNode {
  const { selected, captions, player, appearance, tab, onTabChange } = props;
  const { isScene, exportTheme, theme } = useCompositionDraftTheme({
    selected,
    player,
  });
  const identity = theme.acknowledgedIdentity;
  return (
    <div
      data-acknowledged-theme-hash={identity?.hash ?? ""}
      data-acknowledged-font-signature={identity?.filmFontSignature ?? ""}
      data-acknowledged-request-key={identity?.requestKey ?? ""}
      data-preview-stale={theme.isPreviewStale ? "true" : "false"}
    >
      <AtlasPanelTabs
        tab={tab}
        onTabChange={onTabChange}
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
        tokens={_renderCompositionTokens({ isScene, id: selected.id, theme })}
      />
    </div>
  );
}
