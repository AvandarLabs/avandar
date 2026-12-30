import { ChangedOnDiskBanner } from "../../videoThemeEditor/ThemeBar/ChangedOnDiskBanner/ChangedOnDiskBanner";
import { ThemeBar } from "../../videoThemeEditor/ThemeBar/ThemeBar";
import type { useGalleryVideoTheme } from "../GalleryVideoTheme/useGalleryVideoTheme";
import type { ReactNode, RefObject } from "react";

type HeaderProps = Readonly<{
  gallery: ReturnType<typeof useGalleryVideoTheme>;
  barRef: RefObject<HTMLDivElement | null>;
  onReloadTheme: () => void;
}>;

/** The theme bar and changed-on-disk banner pinned above the editor toolbar. */
export function ThemePanelHeader({
  gallery,
  barRef,
  onReloadTheme,
}: HeaderProps): ReactNode {
  return (
    <>
      <ThemeBar
        {...gallery}
        barRef={barRef}
        onSelectTheme={gallery.selectTheme}
        onSave={() => {
          return void gallery.save();
        }}
        onSaveAsNew={gallery.saveAsNew}
        onDiscard={gallery.discard}
        onReloadTheme={onReloadTheme}
        onCopyJson={() => {
          return void gallery.copyThemeJson();
        }}
      />
      {gallery.isChangedOnDisk ? (
        <ChangedOnDiskBanner
          onKeep={gallery.keepDraft}
          onDiscard={gallery.discard}
          onReload={onReloadTheme}
        />
      ) : null}
    </>
  );
}
