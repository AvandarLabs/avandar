import { useState } from "react";
import { FilmDownloads } from "../../../../showcase/FilmDownloads/FilmDownloads";
import {
  ThemeDrafts,
  type ThemeDraft,
} from "../../../videoThemeEditor/ThemeDrafts/ThemeDrafts";
import { useGalleryVideoTheme } from "../../GalleryVideoTheme/useGalleryVideoTheme";
import type { VideoThemeLibrary } from "../../../videoTheme/videoTheme.types";
import type { Props as PreviewProps } from "./PreviewDialogContent/PreviewDialogContent";

type RunStockDownloadOptions = {
  preset: PreviewProps["preset"];
  contentState: PreviewProps["contentState"];
  library: VideoThemeLibrary;
  themeId: string;
  validDraft: ThemeDraft;
  onStatus: (message: string) => void;
};

type UsePreviewDownloadOptions = Pick<
  PreviewProps,
  "preset" | "contentState"
> & {
  isFitReady?: boolean;
};

type PreviewDownloadState = {
  exporting: boolean;
  exportStatus: string;
  canExport: boolean;
  download: () => Promise<void>;
};

async function _runStockDownload(
  options: Readonly<RunStockDownloadOptions>,
): Promise<void> {
  await FilmDownloads.downloadFilm({
    id: `stock-${options.preset.id}`,
    options: {
      schemaVersion: 1,
      input: options.contentState.resolvedInput,
      theme: ThemeDrafts.toExportTheme({
        library: options.library,
        themeId: options.themeId,
        draft: options.validDraft,
        itemId: options.preset.id,
      }),
    },
    onStatus: (status) => {
      options.onStatus(status.message);
    },
  });
}

/**
 * Tracks an MP4 download of the previewed motion with the theme the preview
 * shows, unsaved edits included, and surfaces progress and failures. An
 * invalid or overflowing draft cannot be exported.
 */
export function usePreviewDownload({
  preset,
  contentState,
  isFitReady = true,
}: Readonly<UsePreviewDownloadOptions>): PreviewDownloadState {
  const { library, themeId, validDraft, hasIssues } = useGalleryVideoTheme();
  const [exporting, setExporting] = useState(false);
  const [exportStatus, setExportStatus] = useState("");
  const download = async () => {
    setExporting(true);
    try {
      await _runStockDownload({
        preset,
        contentState,
        library,
        themeId,
        validDraft,
        onStatus: setExportStatus,
      });
    } catch (error) {
      setExportStatus(
        error instanceof Error ? error.message : "Export failed. Try again.",
      );
    } finally {
      setExporting(false);
    }
  };
  return {
    exporting,
    exportStatus,
    canExport: !hasIssues && isFitReady,
    download,
  };
}
