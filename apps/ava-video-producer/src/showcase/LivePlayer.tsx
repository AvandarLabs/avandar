import { createRoot } from "react-dom/client";
import { HelperPlayer } from "../gallery/HelperGallery/HelperPlayer/HelperPlayer";
import { FontHostProvider } from "../textMetrics/loading/FontHostProvider";
import { LIVE_FILM_ID } from "./liveFilmId";
import { LiveFilmPlayer } from "./LiveFilmPlayer";
import { loadFilm } from "./loadFilm/loadFilm";
import "../theme.css";
import "./player.css";
import type { FontHostConfig } from "../textMetrics/loading/fontReadiness.types";

const BROWSER_PLAYER_FONT_HOST: Readonly<FontHostConfig> = {
  mode: "browser",
  urlForAsset: (asset) => {
    return `/${asset.publicPath}`;
  },
  loadBundledLegacyFonts: true,
  waitForProductFonts: true,
};

async function _start(): Promise<void> {
  const film = await loadFilm(LIVE_FILM_ID);
  createRoot(document.getElementById("root")!).render(
    <FontHostProvider config={BROWSER_PLAYER_FONT_HOST}>
      {film.kind === "helper" ? (
        <HelperPlayer film={film} />
      ) : (
        <LiveFilmPlayer film={film} />
      )}
    </FontHostProvider>,
  );
}
_start().catch(() => {
  document.getElementById("load-error")!.hidden = false;
});
