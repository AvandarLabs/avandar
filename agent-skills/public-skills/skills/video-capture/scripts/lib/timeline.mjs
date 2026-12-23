// Pure timeline math: frame-aligned segment plans, SRT cues, the ffmpeg
// concat filter, and review frame times. All functions derive segment offsets
// from `makeFramePlanFromSegments`, so video frames, SRT cues, and review
// grabs stay on one exact clock across arbitrary segment counts.

const FRAME_EPSILON = 1e-9;

function _padNumber(value) {
  return String(value).padStart(2, "0");
}

/**
 * Ends each segment's trim no later than its recording does, given the
 * recordings' `durations` in seconds, in segment order. A capture's own trims
 * can overshoot by a few milliseconds, and hand-edited ones by any amount.
 * Throws when a trim starts after its recording has ended, or when a duration
 * is not a finite number, because no trim could be checked against it.
 */
export function clampSegmentsToDurations({ segments, durations }) {
  return segments.map((segment, index) => {
    const duration = durations[index];
    if (!Number.isFinite(duration)) {
      throw new Error(
        `The length of the recording "${segment.file}" could not be read. If it plays, copying it with "ffmpeg -i <recording> -c copy <new file>" writes the length.`,
      );
    }
    if (segment.trimStart >= duration) {
      throw new Error(
        `Segment "${segment.file}" starts its trim at ${segment.trimStart} s, but the recording is only ${duration} s long.`,
      );
    }
    return { ...segment, trimEnd: Math.min(segment.trimEnd, duration) };
  });
}

/**
 * Returns where each segment's trimmed window falls in whole frames at `fps`,
 * and where it starts in the joined video. The encode, the SRT cues and the
 * review frames all read their times from this one plan, so they never drift
 * apart. Setup frames recorded before `start()` are never included.
 */
export function makeFramePlanFromSegments(segments, fps = 25) {
  const entries = [];
  let offsetFrames = 0;
  segments.forEach((segment, index) => {
    // Rounds up, so a partly pre-start frame is cut rather than kept.
    const startFrame = Math.max(
      0,
      Math.ceil(segment.trimStart * fps - FRAME_EPSILON),
    );
    const endFrame = Math.max(startFrame, Math.round(segment.trimEnd * fps));
    const frameCount = endFrame - startFrame;
    entries.push({
      index,
      segment,
      startFrame,
      endFrame,
      frameCount,
      effectiveStart: startFrame / fps,
      effectiveEnd: endFrame / fps,
      effectiveDuration: frameCount / fps,
      offsetFrames,
      offsetSeconds: offsetFrames / fps,
    });
    offsetFrames += frameCount;
  });
  return entries;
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
 * Clips each segment's captions to its frame-aligned trim window and shifts
 * them onto the joined video's clock, so cue times match the final mp4.
 */
export function createCuesFromSegments(segments, fps = 25) {
  return makeFramePlanFromSegments(segments, fps).flatMap((entry) => {
    if (entry.frameCount === 0) {
      return [];
    }
    return entry.segment.captions
      .map((caption) => {
        return {
          start: Math.max(caption.start, entry.effectiveStart),
          end: Math.min(caption.end, entry.effectiveEnd),
          text: caption.text,
        };
      })
      .filter((clipped) => clipped.end > clipped.start)
      .map((clipped) => {
        return {
          start: clipped.start - entry.effectiveStart + entry.offsetSeconds,
          end: clipped.end - entry.effectiveStart + entry.offsetSeconds,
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

/** Returns the size to pad segments to, or null when they already match. */
function _getConcatTargetViewport(active) {
  const viewports = active
    .map((entry) => entry.segment.viewport)
    .filter((viewport) => viewport?.width > 0 && viewport.height > 0);
  if (viewports.length < 2) {
    return null;
  }
  const [firstViewport] = viewports;
  const hasMismatch = viewports.some((viewport) => {
    return (
      viewport.width !== firstViewport.width ||
      viewport.height !== firstViewport.height
    );
  });
  if (!hasMismatch) {
    return null;
  }
  const maxWidth = Math.max(...viewports.map((viewport) => viewport.width));
  const maxHeight = Math.max(...viewports.map((viewport) => viewport.height));
  return {
    width: Math.ceil(maxWidth / 2) * 2,
    height: Math.ceil(maxHeight / 2) * 2,
  };
}

/** Builds the filter that fits every segment into one size, letterboxed. */
function _buildSizeFilter({ width, height }) {
  return [
    `scale=${width}:${height}:force_original_aspect_ratio=decrease`,
    `pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:color=black`,
    "setsar=1",
  ].join(",");
}

/**
 * Builds the ffmpeg `-filter_complex` value that trims the segments and joins
 * them into one stream, `[v]`, for the encode. Segments of different sizes are
 * letterboxed to a common one. Throws when no segment has anything to encode.
 */
export function buildConcatFilter(segments, fps = 25) {
  const active = makeFramePlanFromSegments(segments, fps).filter(
    (entry) => entry.frameCount > 0,
  );
  if (!active.length) {
    throw new Error("No segment has a positive trimmed duration to encode.");
  }
  const targetViewport = _getConcatTargetViewport(active);
  const sizeFilter = targetViewport
    ? `,${_buildSizeFilter(targetViewport)}`
    : "";
  const chains = active.map((entry, outputIndex) => {
    // Repeats the last frame once, so rounding never leaves the plan a frame
    // short. More would show footage that was never recorded.
    const pad = "tpad=stop=1:stop_mode=clone";
    const trim = `trim=start_frame=${entry.startFrame}:end_frame=${entry.endFrame}`;
    return `[${entry.index}:v]fps=${fps},${pad},${trim},setpts=PTS-STARTPTS${sizeFilter}[v${outputIndex}]`;
  });
  const labels = active
    .map((_entry, outputIndex) => `[v${outputIndex}]`)
    .join("");
  return `${chains.join(";")};${labels}concat=n=${active.length}:v=1:a=0[v]`;
}

/**
 * Returns when to grab a review frame for each click that survived the trims,
 * on the joined video's clock. `peakSeconds` shifts each time to when the
 * click effect is largest, without running into the next segment.
 */
export function getClickFrameTimes(segments, peakSeconds, fps = 25) {
  return makeFramePlanFromSegments(segments, fps).flatMap((entry) => {
    if (entry.frameCount === 0) {
      return [];
    }
    const maxLocalTime = Math.max(0, entry.effectiveDuration - 1 / fps);
    return (entry.segment.clicks ?? [])
      .filter((click) => {
        return (
          click.seconds >= entry.effectiveStart &&
          click.seconds < entry.effectiveEnd &&
          click.seconds < entry.segment.trimEnd
        );
      })
      .map((click) => {
        const localTime = Math.min(
          click.seconds - entry.effectiveStart + peakSeconds,
          maxLocalTime,
        );
        return entry.offsetSeconds + localTime;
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
