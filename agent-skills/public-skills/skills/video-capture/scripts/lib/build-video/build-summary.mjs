/** Shortest time a caption should stay on screen to be read. */
export const MIN_CAPTION_SECONDS = 3;

/** Prints where the outputs are, and warns about captions too short to read. */
export function printBuildSummary(mode, result) {
  const sizeMb = (result.sizeBytes / 1_048_576).toFixed(1);
  const seconds = result.durationSeconds.toFixed(1);
  console.log(`\nVideo:   ${result.videoPath}`);
  console.log(
    `Mode:    ${mode}, ${seconds} s, ${sizeMb} MB, ${result.cueCount} captions`,
  );
  console.log(`SRT:     ${result.srtPath}`);
  if (result.review) {
    console.log(`Review:  ${result.review.contactSheet}`);
    if (result.review.clicksSheet) {
      const { clicksSheet, clickCount } = result.review;
      console.log(`Clicks:  ${clicksSheet} (${clickCount})`);
    }
  }
  result.shortCues.forEach((cue) => {
    const shown = (cue.end - cue.start).toFixed(1);
    console.warn(
      `Warning: caption on screen ${shown} s, under ${MIN_CAPTION_SECONDS} s: "${cue.text}"`,
    );
  });
  result.cleanupWarnings?.forEach(({ dir, message }) => {
    console.warn(
      `Warning: new outputs were written, but temporary staging directory "${dir}" could not be removed (${message}). Remove it manually.`,
    );
  });
}
