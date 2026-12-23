import assert from "node:assert/strict";
import test from "node:test";
import film from "../../../storyboards/explainers/film-qetl-motion.json";
import { continuitySchema } from "./continuitySchema";

/** Parses the QETL film with a clock on its first overlapped stock beat. */
function _parseHeldDiagram({
  clock,
  transition = {},
  ...changes
}: Readonly<{
  clock: Record<string, unknown>;
  transition?: Record<string, unknown>;
  camera?: readonly object[];
}>) {
  const plan = structuredClone(film.shots[0].props);
  const [first, second, ...rest] = plan.beats;
  return continuitySchema.safeParse({
    ...plan,
    beats: [
      first,
      {
        ...second,
        content: { ...second.content, ...changes, clock },
        transition: { ...second.transition, ...transition },
      },
      ...rest,
    ],
  });
}

test("a stock beat keeps its authored clock and leaves it unset when omitted", () => {
  const clock = { holdFrame: 39, releaseAt: 24 };
  const held = _parseHeldDiagram({ clock });
  assert.ok(held.success, held.error?.message);
  const [, second, third] = held.data.beats;
  assert.ok(second.content.kind === "stock" && third.content.kind === "stock");
  assert.deepEqual(second.content.clock, clock);
  assert.equal("clock" in third.content, false);
});

[
  {
    name: "a hold past the settled frame is rejected",
    patch: { clock: { holdFrame: 151, releaseAt: 24 } },
    message: /settled frame/,
  },
  {
    name: "a release that leaves no time to settle is rejected",
    patch: { clock: { holdFrame: 39, releaseAt: 210 } },
    message: /settle within its beat/,
  },
  {
    name: "a camera that a long overlap pushes past its beat is rejected",
    patch: {
      clock: { holdFrame: 140, releaseAt: 0 },
      transition: { frames: 100 },
      camera: [
        { at: 0, x: 480, y: 300, zoom: 1, ease: "glide" },
        { at: 240, x: 480, y: 300, zoom: 1.1, ease: "glide" },
      ],
    },
    message: /camera must stay within its beat/,
  },
  {
    name: "an invalid overlap speed is reported instead of thrown on a held diagram",
    patch: {
      clock: { holdFrame: 39, releaseAt: 24 },
      transition: { motion: { speed: 0 } },
    },
    message: /./,
  },
].forEach(({ name, patch, message }) => {
  test(name, () => {
    const result = _parseHeldDiagram(patch);
    assert.equal(result.success, false);
    assert.match(
      result.error.issues
        .map((issue) => {
          return issue.message;
        })
        .join("; "),
      message,
    );
  });
});
