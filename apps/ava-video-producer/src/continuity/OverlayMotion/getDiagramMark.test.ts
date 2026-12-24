import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { getOverlayPose } from "../../motion-components/getOverlayPose";
import { continuitySchema } from "../continuitySchema/continuitySchema";
import { getDiagramMark } from "./getDiagramMark";

function _readComposites() {
  return ["film-ontology-composite", "study-causal-signal"].flatMap((name) => {
    const url = new URL(
      `../../../storyboards/explainers/${name}.json`,
      import.meta.url,
    );
    const { shots } = JSON.parse(readFileSync(url, "utf8"));
    return continuitySchema
      .parse(shots[0].props)
      .beats.flatMap(({ content }) => {
        return content.kind === "composite" ? [content] : [];
      });
  });
}

function _easing(progress: number): number {
  return progress;
}

test("a traveling picture's mark is as strong as the picture itself", () => {
  const composites = _readComposites();
  assert.equal(composites.length, 2);
  composites.forEach((content) => {
    const { source, diagrams } = content;
    const [{ overlay }] = diagrams;
    const frames = Array.from(
      { length: overlay.until - overlay.at },
      (_, i) => {
        return overlay.at + i;
      },
    );
    const strengths = frames.map((frame) => {
      const mark = getDiagramMark({ content, frame, easing: _easing })!;
      const pose = getOverlayPose({ frame, cue: overlay, source });
      assert.equal(mark.opacity, pose.opacity, `beat frame ${frame}`);
      assert.deepEqual(mark.source, source);
      return mark.opacity;
    });
    assert.ok(new Set(strengths).size > 2);
    const after = { content, frame: overlay.until, easing: _easing };
    const followingMark = getDiagramMark(after);
    assert.notEqual(followingMark?.diagram, diagrams[0]);
  });
});
