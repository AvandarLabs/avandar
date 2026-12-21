// Pure timeline math: segment trims, SRT cues, the ffmpeg concat filter and
// the review frame times. Times are seconds in each segment's own video
// clock unless a name says otherwise.

function _padNumber(value) {
  return String(value).padStart(2, "0");
}

/** Returns where each segment starts on the joined video's clock. */
function _getSegmentOffsets(segments) {
  return segments.map((_segment, index) => {
    return segments
      .slice(0, index)
      .reduce(
        (total, earlier) => total + earlier.trimEnd - earlier.trimStart,
        0,
      );
  });
}

/** Formats seconds as an SRT timestamp, `HH:MM:SS,mmm`. */
export function buildSrtTimestamp(seconds) {
  const totalMs = Math.max(0, Math.round(seconds * 1000));
  const hours = Math.floor(totalMs / 3_600_000);
  const minutes = Math.floor(totalMs / 60_000) % 60;
  const wholeSeconds = Math.floor(totalMs / 1000) % 60;
  const milliseconds = String(totalMs % 1000).padStart(3, "0");
  return `${_padNumber(hours)}:${_padNumber(minutes)}:${_padNumber(wholeSeconds)},${milliseconds}`;
}

/**
 * Clips each segment's captions to its trim window and shifts them onto the
 * joined video's clock, so cue times match the final mp4.
 */
export function createCuesFromSegments(segments) {
  const offsets = _getSegmentOffsets(segments);
  return segments.flatMap((segment, index) => {
    return segment.captions
      .map((caption) => {
        return {
          start: Math.max(caption.start, segment.trimStart),
          end: Math.min(caption.end, segment.trimEnd),
          text: caption.text,
        };
      })
      .filter((clipped) => clipped.end > clipped.start)
      .map((clipped) => {
        return {
          start: clipped.start - segment.trimStart + offsets[index],
          end: clipped.end - segment.trimStart + offsets[index],
          text: clipped.text,
        };
      });
  });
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
 * Maps every click inside a segment's `[trimStart, trimEnd)` window onto the
 * joined video's clock, shifted by `peakSeconds` and clamped to the segment's
 * last available frame at `fps`.
 */
export function getClickFrameTimes(segments, peakSeconds, fps = 25) {
  const offsets = _getSegmentOffsets(segments);
  return segments.flatMap((segment, index) => {
    const duration = segment.trimEnd - segment.trimStart;
    if (duration <= 0) {
      return [];
    }
    const maxLocalTime = Math.max(0, duration - 1 / fps);
    return (segment.clicks ?? [])
      .filter((click) => {
        return (
          click.seconds >= segment.trimStart && click.seconds < segment.trimEnd
        );
      })
      .map((click) => {
        const localTime = Math.min(
          click.seconds - segment.trimStart + peakSeconds,
          maxLocalTime,
        );
        return offsets[index] + localTime;
      });
  });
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
