import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { appRoot } from "../ShowcaseFilms/ShowcaseFilms";
import type { VideoThemeDocument } from "../../../src/videoTheme/videoTheme.types";

/**
 * Runs `action` with a temporary copy of the app's `themes/` folder that also
 * holds `document` as a saved theme, then removes the copy whether `action`
 * passes or fails. Use it when a test needs a saved theme without writing into
 * the real folder, which other test files list and fingerprint while it runs,
 * for example to load a film in that theme.
 */
export async function withThemesDirectoryCopy({
  document,
  action,
}: Readonly<{
  document: VideoThemeDocument;
  action: (themesDirectory: string) => Promise<void>;
}>): Promise<void> {
  const themesDirectory = await fs.mkdtemp(
    path.join(os.tmpdir(), "themes-directory-copy-"),
  );
  try {
    await fs.cp(path.join(appRoot, "themes"), themesDirectory, {
      recursive: true,
    });
    await fs.writeFile(
      path.join(themesDirectory, `${document.id}.theme.json`),
      `${JSON.stringify(document, null, 2)}\n`,
    );
    await action(themesDirectory);
  } finally {
    await fs.rm(themesDirectory, { recursive: true, force: true });
  }
}
