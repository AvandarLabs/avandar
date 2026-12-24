import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildConcatFilter,
  buildSrt,
  buildSrtTimestamp,
  clampSegmentsToDurations,
  createCuesFromSegments,
  makeFramePlanFromSegments,
  findShortCues,
  getClickFrameTimes,
  getReviewFrameTimes,
} from "../lib/timeline.mjs";

const segments = [
  {
    file: "a.webm",
    trimStart: 2,
    trimEnd: 12,
    captions: [
      { start: 1, end: 4, text: "Starts before the trim" },
      { start: 4, end: 12.5, text: "Ends after the trim" },
    ],
  },
  {
    file: "b.webm",
    trimStart: 1,
    trimEnd: 6,
    captions: [
      { start: 1.5, end: 3, text: "Second segment" },
      { start: 7, end: 8, text: "Entirely after the trim" },
    ],
  },
];

describe("buildSrtTimestamp", () => {
  it("formats hours, minutes, seconds and milliseconds", () => {
    assert.equal(buildSrtTimestamp(3723.456), "01:02:03,456");
  });

  it("clamps negative times to zero", () => {
    assert.equal(buildSrtTimestamp(-1), "00:00:00,000");
  });
});

describe("makeFramePlanFromSegments", () => {
  it("rounds trimStart up so pre-start setup frames never leak while keeping exact multiples intact", () => {
    const [cutAt130ms, cutAt120ms, cutAt280ms] = makeFramePlanFromSegments(
      [
        { file: "a.webm", trimStart: 0.13, trimEnd: 1 },
        { file: "b.webm", trimStart: 0.12, trimEnd: 1 },
        { file: "c.webm", trimStart: 0.28, trimEnd: 1 },
      ],
      25,
    );
    assert.equal(cutAt130ms.startFrame, 4);
    assert.equal(cutAt130ms.effectiveStart, 0.16);
    assert.equal(cutAt120ms.startFrame, 3);
    assert.equal(cutAt120ms.effectiveStart, 0.12);
    assert.equal(cutAt280ms.startFrame, 7);
    assert.equal(cutAt280ms.effectiveStart, 0.28);
  });

  it("keeps frame counts, offsets, and cues aligned across fractional trims", () => {
    const fractionalSegments = Array.from({ length: 10 }, (_unused, index) => {
      return {
        file: `seg-${index}.webm`,
        trimStart: 0.13,
        trimEnd: 3.94,
        captions: [{ start: 0, end: 5, text: `Beat ${index}` }],
      };
    });
    const plan = makeFramePlanFromSegments(fractionalSegments, 25);
    const totalFrames = plan.reduce((sum, entry) => sum + entry.frameCount, 0);
    const cues = createCuesFromSegments(fractionalSegments, 25);

    assert.equal(totalFrames, 950);
    assert.equal(plan[9].offsetFrames, 855);
    assert.equal(plan[9].offsetSeconds, 34.2);
    assert.equal(cues[9].start, 34.2);
    assert.ok(Math.abs(cues[9].end - 38) < 1e-9);
    assert.equal(buildSrtTimestamp(cues[9].end), "00:00:38,000");
  });
});

describe("createCuesFromSegments", () => {
  it("clips cues to each trim window and offsets later segments", () => {
    const cues = createCuesFromSegments(segments);
    assert.deepEqual(cues, [
      { start: 0, end: 2, text: "Starts before the trim" },
      { start: 2, end: 10, text: "Ends after the trim" },
      { start: 10.5, end: 12, text: "Second segment" },
    ]);
  });
});

describe("buildSrt", () => {
  it("numbers cues and separates them with blank lines", () => {
    const srt = buildSrt([
      { start: 0, end: 1.5, text: "One" },
      { start: 1.5, end: 3, text: "Two" },
    ]);
    assert.equal(
      srt,
      "1\n00:00:00,000 --> 00:00:01,500\nOne\n\n2\n00:00:01,500 --> 00:00:03,000\nTwo\n",
    );
  });
});

describe("buildConcatFilter", () => {
  it("normalizes fps, trims each input by exact frames, and joins them in order", () => {
    const filter = buildConcatFilter(segments, 25);
    assert.equal(
      filter,
      [
        "[0:v]fps=25,tpad=stop=1:stop_mode=clone,trim=start_frame=50:end_frame=300,setpts=PTS-STARTPTS[v0]",
        "[1:v]fps=25,tpad=stop=1:stop_mode=clone,trim=start_frame=25:end_frame=150,setpts=PTS-STARTPTS[v1]",
        "[v0][v1]concat=n=2:v=1:a=0[v]",
      ].join(";"),
    );
  });

  it("scales and pads segments to one common size when segment viewports differ", () => {
    const filter = buildConcatFilter(
      [
        {
          file: "a.webm",
          viewport: { width: 32, height: 32 },
          trimStart: 0,
          trimEnd: 1,
        },
        {
          file: "b.webm",
          viewport: { width: 64, height: 64 },
          trimStart: 0,
          trimEnd: 1,
        },
      ],
      25,
    );
    const sizeFilter =
      "scale=64:64:force_original_aspect_ratio=decrease,pad=64:64:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1";
    assert.equal(
      filter,
      [
        `[0:v]fps=25,tpad=stop=1:stop_mode=clone,trim=start_frame=0:end_frame=25,setpts=PTS-STARTPTS,${sizeFilter}[v0]`,
        `[1:v]fps=25,tpad=stop=1:stop_mode=clone,trim=start_frame=0:end_frame=25,setpts=PTS-STARTPTS,${sizeFilter}[v1]`,
        "[v0][v1]concat=n=2:v=1:a=0[v]",
      ].join(";"),
    );
  });

  it("throws when every segment has zero trimmed duration", () => {
    assert.throws(
      () =>
        buildConcatFilter([{ file: "a.webm", trimStart: 2, trimEnd: 2 }], 25),
      /positive trimmed duration/,
    );
  });
});

describe("getClickFrameTimes", () => {
  it("maps clicks inside each trim onto the joined clock, shifted to the effect's peak", () => {
    const times = getClickFrameTimes(
      [
        { trimStart: 2, trimEnd: 12, clicks: [{ seconds: 1 }, { seconds: 5 }] },
        {
          trimStart: 1,
          trimEnd: 6,
          clicks: [{ seconds: 3 }, { seconds: 6.5 }],
        },
      ],
      0.2,
    );
    assert.deepEqual(times, [3.2, 12.2]);
  });

  it("treats a segment without clicks as having none", () => {
    assert.deepEqual(
      getClickFrameTimes([{ trimStart: 0, trimEnd: 4 }], 0.2),
      [],
    );
  });

  it("treats trimEnd as exclusive and clamps peak offsets within the originating segment", () => {
    const times = getClickFrameTimes(
      [
        {
          trimStart: 0,
          trimEnd: 5,
          clicks: [{ seconds: 4.9 }, { seconds: 5 }],
        },
        {
          trimStart: 1,
          trimEnd: 1.02,
          clicks: [{ seconds: 1.01 }],
        },
      ],
      0.2,
      25,
    );
    assert.deepEqual(times, [4.96, 5]);
  });
});

describe("getClickFrameTimes at a trim between two frames", () => {
  it("drops clicks at or after trimEnd when its last frame is rounded up", () => {
    const times = getClickFrameTimes(
      [
        {
          trimStart: 0,
          trimEnd: 1.02,
          clicks: [{ seconds: 1.01 }, { seconds: 1.02 }, { seconds: 1.03 }],
        },
      ],
      0.2,
      25,
    );
    assert.deepEqual(times, [1]);
  });
});

describe("clampSegmentsToDurations", () => {
  it("ends a trim that runs past the recording where the recording ends", () => {
    const clamped = clampSegmentsToDurations({
      segments: [
        { name: "natural", trimStart: 0, trimEnd: 1.2218 },
        { name: "inside", trimStart: 0.5, trimEnd: 1 },
      ],
      durations: [1.2, 1.2],
    });
    assert.deepEqual(clamped, [
      { name: "natural", trimStart: 0, trimEnd: 1.2 },
      { name: "inside", trimStart: 0.5, trimEnd: 1 },
    ]);
  });

  it("rejects a recording whose length is unknown, since its trims cannot be checked", () => {
    assert.throws(
      () =>
        clampSegmentsToDurations({
          segments: [{ file: "one.webm", trimStart: 0, trimEnd: 3 }],
          durations: [Number.NaN],
        }),
      /length of the recording "one\.webm" could not be read/,
    );
  });

  it("rejects a trim that starts where the recording has already ended", () => {
    assert.throws(
      () =>
        clampSegmentsToDurations({
          segments: [{ file: "one.webm", trimStart: 1, trimEnd: 3 }],
          durations: [1],
        }),
      /"one\.webm" starts its trim at 1 s, but the recording is only 1 s long/,
    );
  });
});

describe("findShortCues", () => {
  it("returns every cue shown for less than the minimum", () => {
    const short = findShortCues(
      [
        { start: 0, end: 1.4, text: "Too quick" },
        { start: 1.4, end: 5, text: "Long enough" },
      ],
      3,
    );
    assert.deepEqual(short, [{ start: 0, end: 1.4, text: "Too quick" }]);
  });
});

describe("getReviewFrameTimes", () => {
  it("returns each cue midpoint and a frame near the end", () => {
    const times = getReviewFrameTimes(
      [
        { start: 0, end: 2, text: "One" },
        { start: 2, end: 10, text: "Two" },
      ],
      20,
    );
    assert.deepEqual(times, [1, 6, 18.5]);
  });
});
