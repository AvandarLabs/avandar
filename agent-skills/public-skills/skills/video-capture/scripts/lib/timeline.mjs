// Pure timeline math: segment trims, SRT cues, the ffmpeg concat filter and
// the review frame times. Times are seconds in each segment's own video
// clock unless a name says otherwise.

function padNumber(value, width = 2) {
  return String(value).padStart(width, "0");
}

/** Formats seconds as an SRT timestamp, `HH:MM:SS,mmm`. */
export function buildSrtTimestamp(seconds) {
  const totalMs = Math.max(0, Math.round(seconds * 1000));
  const hours = Math.floor(totalMs / 3_600_000);
  const minutes = Math.floor(totalMs / 60_000) % 60;
  const wholeSeconds = Math.floor(totalMs / 1000) % 60;
  return `${padNumber(hours)}:${padNumber(minutes)}:${padNumber(wholeSeconds)},${padNumber(totalMs % 1000, 3)}`;
}

/**
 * Clips each segment's captions to its trim window and shifts them onto the
 * joined video's clock, so cue times match the final mp4.
 */
export function createCuesFromSegments(segments) {
  const cues = [];
  let offsetSeconds = 0;
  for (const segment of segments) {
    for (const caption of segment.captions) {
      const start = Math.max(caption.start, segment.trimStart);
      const end = Math.min(caption.end, segment.trimEnd);
      if (end > start) {
        cues.push({
          start: start - segment.trimStart + offsetSeconds,
          end: end - segment.trimStart + offsetSeconds,
          text: caption.text,
        });
      }
    }
    offsetSeconds += segment.trimEnd - segment.trimStart;
  }
  return cues;
}

/** Renders cues as an SRT document. */
export function buildSrt(cues) {
  return cues
    .map((cue, index) => {
      const times = `${buildSrtTimestamp(cue.start)} --> ${buildSrtTimestamp(cue.end)}`;
      return `${index + 1}\n${times}\n${cue.text}\n`;
    })
    .join("\n");
}

/**
 * Builds the ffmpeg `-filter_complex` value that trims every input to its
 * window, resets its timestamps, and joins them in order into `[v]`.
 */
export function buildConcatFilter(segments, fps) {
  const chains = segments.map((segment, index) => {
    const trim = `trim=start=${segment.trimStart.toFixed(3)}:end=${segment.trimEnd.toFixed(3)}`;
    return `[${index}:v]${trim},setpts=PTS-STARTPTS,fps=${fps}[v${index}]`;
  });
  const labels = segments.map((_segment, index) => `[v${index}]`).join("");
  return `${chains.join(";")};${labels}concat=n=${segments.length}:v=1:a=0[v]`;
}

/**
 * Maps every click inside a trim window onto the joined video's clock, plus
 * `peakSeconds` so the frame shows the click effect at its largest.
 */
export function getClickFrameTimes(segments, peakSeconds) {
  const times = [];
  let offsetSeconds = 0;
  for (const segment of segments) {
    for (const click of segment.clicks ?? []) {
      if (click.t >= segment.trimStart && click.t <= segment.trimEnd) {
        times.push(click.t - segment.trimStart + offsetSeconds + peakSeconds);
      }
    }
    offsetSeconds += segment.trimEnd - segment.trimStart;
  }
  return times;
}

/** Returns the cues on screen for less than `minSeconds`: too quick to read. */
export function findShortCues(cues, minSeconds) {
  return cues.filter((cue) => cue.end - cue.start < minSeconds);
}

/**
 * Returns the times to grab review frames at: the middle of every caption,
 * plus one frame 1.5 s before the end so the closing card is checked too.
 */
export function getReviewFrameTimes(cues, durationSeconds) {
  const midpoints = cues.map((cue) => (cue.start + cue.end) / 2);
  return [...midpoints, Math.max(0, durationSeconds - 1.5)];
}
