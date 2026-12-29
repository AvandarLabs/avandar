import assert from "node:assert/strict";

/** The start of the group that holds everything of the participant. */
const START = "<g data-participant-position";

/**
 * The participant's own part of a drawn scene. Use it where a test measures
 * the person apart from the entrances and the staff member around them.
 */
export function getParticipantMarkup(markup: string): string {
  const start = markup.indexOf(START);
  assert.notEqual(start, -1, "the scene has no participant");
  const rest = markup.slice(start);
  const { end } = [...rest.matchAll(/<(\/?)g\b[^>]*?(\/?)>/g)].reduce(
    ({ depth, end: found }, tag) => {
      if (found > 0 || tag[2]) {
        return { depth, end: found };
      }
      const newDepth = depth + (tag[1] ? -1 : 1);
      return {
        depth: newDepth,
        end: newDepth === 0 ? tag.index + tag[0].length : 0,
      };
    },
    { depth: 0, end: 0 },
  );
  assert.ok(end > 0, "the participant's group is not closed");
  return rest.slice(0, end);
}
