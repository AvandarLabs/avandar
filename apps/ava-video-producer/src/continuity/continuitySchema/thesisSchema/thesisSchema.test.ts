import assert from "node:assert/strict";
import test from "node:test";
import study from "../../../../storyboards/explainers/study-teaching-underline.json";
import { continuitySchema } from "../continuitySchema";
import type { ContinuityPlan } from "../continuitySchema";

const STATEMENT = {
  kind: "thesis",
  lines: ["One supporting line.", "Another supporting line."],
  emphasis: "One thing to remember.",
};

type Change = {
  content?: object;
  transition?: object;
  duration?: number;
};

/** The two statements of the study, with the second one changed. */
function _parseSecond({
  content,
  transition,
  duration = 210,
}: Readonly<Change> = {}) {
  const [shot] = structuredClone(study.shots);
  const [first, second] = shot.props.beats;
  return continuitySchema.safeParse({
    ...shot.props,
    beats: [
      { ...first, content: STATEMENT },
      {
        ...second,
        duration,
        content: { ...STATEMENT, ...content },
        transition: { ...second.transition, ...transition },
      },
    ],
  });
}

function _getSecondContent(
  change: Readonly<Change> = {},
): ContinuityPlan["beats"][number]["content"] {
  const parsed = _parseSecond(change);
  assert.ok(parsed.success, parsed.error?.message);
  return parsed.data.beats[1].content;
}

test("a statement without options gains no field", () => {
  assert.deepEqual(_getSecondContent(), STATEMENT);
});

test("a statement keeps the options it is given", () => {
  const options = {
    settled: true,
    leads: "emphasis",
    underline: { drawFrames: 21 },
  };
  assert.deepEqual(_getSecondContent({ content: options }), {
    ...STATEMENT,
    ...options,
  });
});

test("a line may be drawn in one frame", () => {
  _getSecondContent({ content: { underline: { drawFrames: 1 } } });
});

[
  { leads: "lines" },
  { underline: {} },
  { underline: { drawFrames: 0 } },
  { underline: { drawFrames: 2.5 } },
  { underline: { drawFrames: 21, strokeWidth: 4 } },
  { settled: "yes" },
].forEach((content) => {
  test(`a statement refuses ${JSON.stringify(content)}`, () => {
    const parsed = _parseSecond({ content });
    assert.equal(parsed.success, false);
    assert.ok(
      parsed.error.issues.every(({ path }) => {
        return path.includes("content");
      }),
    );
  });
});

test("a line that is still drawn as its beat leaves is refused", () => {
  const underline = { drawFrames: 40 };
  // The slowest theme takes 50 frames for them.
  const shortest = 95 + 50 + 12;
  _getSecondContent({ content: { underline }, duration: shortest });
  const parsed = _parseSecond({
    content: { underline },
    duration: shortest - 1,
  });
  assert.equal(parsed.success, false);
  assert.match(parsed.error.message, /An underline needs a reading hold/u);
});

test("a settled statement refuses a title that appears later", () => {
  const change = { transition: { titleFrom: 0.5 } };
  _getSecondContent(change);
  const parsed = _parseSecond({ ...change, content: { settled: true } });
  assert.equal(parsed.success, false);
  assert.match(
    parsed.error.message,
    /A settled statement has its title from the first frame/u,
  );
});
