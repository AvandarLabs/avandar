// Pure timeline math: frame-aligned segment plans, SRT cues, the ffmpeg
// concat filter, and review frame times. All functions derive segment offsets
// from `createFramePlan` so video frames, SRT cues, and review grabs stay on
// one exact clock across arbitrary segment counts.

const FRAME_EPSILON = 1e-9;

function _padNumber(value) {
  return String(value).padStart(2, "0");
}

/**
 * Quantizes each segment's `[trimStart, trimEnd]` window to exact integer
 * frame bounds at `fps` and computes cumulative joined-video offsets.
 * `startFrame` rounds up (ceiling) so setup frames recorded before `start()`
 * never leak into the cut.
 */
export function createFramePlan(segments, fps = 25) {
  const entries = [];
  let offsetFrames = 0;
  segments.forEach((segment, index) => {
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
  return createFramePlan(segments, fps).flatMap((entry) => {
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

function _getConcatTargetViewport(active) {
  const viewports = active
    .map((entry) => entry.segment.viewport)
    .filter((vp) => vp && vp.width > 0 && vp.height > 0);
  if (viewports.length < 2) {
    return null;
  }
  const first = viewports[0];
  const hasMismatch = viewports.some(
    (vp) => vp.width !== first.width || vp.height !== first.height,
  );
  if (!hasMismatch) {
    return null;
  }
  return {
    width: Math.ceil(Math.max(...viewports.map((vp) => vp.width)) / 2) * 2,
    height: Math.ceil(Math.max(...viewports.map((vp) => vp.height)) / 2) * 2,
  };
}

/**
 * Builds the ffmpeg `-filter_complex` value that normalizes each input to
 * `fps`, trims by exact frame bounds, resets timestamps, normalizes differing
 * segment dimensions with aspect-preserving pad when needed, and joins them
 * into `[v]`.
 */
export function buildConcatFilter(segments, fps = 25) {
  const active = createFramePlan(segments, fps).filter(
    (entry) => entry.frameCount > 0,
  );
  if (!active.length) {
    throw new Error("No segment has a positive trimmed duration to encode.");
  }
  const targetViewport = _getConcatTargetViewport(active);
  const sizeFilter = targetViewport
    ? `,scale=${targetViewport.width}:${targetViewport.height}:force_original_aspect_ratio=decrease,` +
      `pad=${targetViewport.width}:${targetViewport.height}:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1`
    : "";
  const chains = active.map((entry, outputIndex) => {
    const trim = `trim=start_frame=${entry.startFrame}:end_frame=${entry.endFrame}`;
    return `[${entry.index}:v]fps=${fps},${trim},setpts=PTS-STARTPTS${sizeFilter}[v${outputIndex}]`;
  });
  const labels = active
    .map((_entry, outputIndex) => `[v${outputIndex}]`)
    .join("");
  return `${chains.join(";")};${labels}concat=n=${active.length}:v=1:a=0[v]`;
}

/**
 * Maps every click inside a segment's half-open `[effectiveStart, effectiveEnd)`
 * window onto the joined video's clock, shifted by `peakSeconds` and clamped
 * to the segment's last available frame at `fps`.
 */
export function getClickFrameTimes(segments, peakSeconds, fps = 25) {
  return createFramePlan(segments, fps).flatMap((entry) => {
    if (entry.frameCount === 0) {
      return [];
    }
    const maxLocalTime = Math.max(0, entry.effectiveDuration - 1 / fps);
    return (entry.segment.clicks ?? [])
      .filter((click) => {
        return (
          click.seconds >= entry.effectiveStart &&
          click.seconds < entry.effectiveEnd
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
