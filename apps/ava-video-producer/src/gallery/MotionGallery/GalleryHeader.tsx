import { ThemePicker } from "../../videoThemeEditor/ThemeBar/ThemePicker";
import { AtlasChromeProvider } from "../AtlasLayout/AtlasChromeProvider";
import { atlasThemeHref, useAtlasTheme } from "../atlasThemeHref";
import { useGalleryVideoTheme } from "../GalleryVideoTheme/useGalleryVideoTheme";
import { Icon } from "./Icon";
import type { ReactNode } from "react";

/** The Atlas theme choice and navigation to other showcases. */
export function GalleryHeader(): ReactNode {
  const explicitTheme = useAtlasTheme();
  const { themes, themeId, selectTheme, status } = useGalleryVideoTheme();
  return (
    <header className="site-header">
      <a
        href={atlasThemeHref("motion.html", explicitTheme)}
        className="brand"
        aria-label="Avandar Motion Atlas home"
      >
        <img
          className="brand-mark"
          src="/brand/avandar-logo.png"
          alt=""
          width={40}
          height={40}
        />
        <span>
          Avandar
          <span className="brand-divider">/</span>
          <span className="brand-room">Motion Atlas</span>
        </span>
      </a>
      <nav aria-label="Showcase">
        <a href="index.html">Starter showcase</a>
        <a href="productions.html">
          Productions
          <Icon name="arrow" size={15} />
        </a>
      </nav>
      <div className="header-theme">
        <AtlasChromeProvider>
          <ThemePicker
            label="Atlas theme"
            themes={themes}
            themeId={themeId}
            isDisabled={status.kind === "saving"}
            onSelectTheme={selectTheme}
          />
        </AtlasChromeProvider>
      </div>
    </header>
  );
}
