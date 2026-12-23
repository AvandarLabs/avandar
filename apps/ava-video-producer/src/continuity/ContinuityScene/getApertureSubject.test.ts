/*
 * How far an aperture opens for its pause: as wide as its diagram shows the
 * authored radius, but never so far that the outgoing diagram is gone.
 */
import assert from "node:assert/strict";
import test from "node:test";
import mergeStudy from "../../../storyboards/explainers/study-graphic-match.json";
import { MotionSettings } from "../../motion-components/MotionSettings/MotionSettings";
import { continuitySchema } from "../continuitySchema/continuitySchema";
import { getApertureSubject } from "./getApertureSubject";

/** The area classic leaves for the diagrams, and one that is much lower. */
const CLASSIC = { x: 60, top: 192, bottom: 70 };
const LOW = { x: 60, top: 400, bottom: 70 };

/** An aperture of a radius on the middle of a diagram seen at a zoom. */
function _getSubject({
  radius,
  zoom,
  graphicInset,
}: Readonly<{
  radius: number;
  zoom: number;
  graphicInset: typeof CLASSIC;
}>): NonNullable<ReturnType<typeof getApertureSubject>> {
  const props = structuredClone(mergeStudy.shots[0].props);
  const [first, second] = props.beats;
  const camera = [0, 24].map((at) => {
    return { at, x: 480, y: 300, zoom, ease: "glide" };
  });
  const plan = continuitySchema.parse({
    ...props,
    beats: [
      { ...first, content: { ...first.content, camera }, titleClearBefore: 0 },
      {
        ...second,
        transition: {
          kind: "aperture",
          frames: 24,
          scope: "body",
          focus: {
            on: { x: 480, y: 300 },
            radius,
            from: 0.2,
            until: 0.5,
            ring: { radius, before: 18 },
          },
        },
      },
    ],
  });
  const subject = getApertureSubject({
    index: 1,
    plan,
    settings: MotionSettings.getClassicMotionSettingsTheme(),
    graphicInset,
  });
  assert.ok(subject, "the aperture has no subject");
  return subject;
}

[
  { name: "classic", graphicInset: CLASSIC, height: 578 },
  { name: "a low area", graphicInset: LOW, height: 370 },
].forEach(({ name, graphicInset, height }) => {
  test(`a pause is as wide as its diagram shows it in ${name}`, () => {
    const { dwell, ring } = _getSubject({
      radius: 150,
      zoom: 1.5,
      graphicInset,
    });
    const expected = (150 * 1.5 * height) / 600;
    assert.ok(Math.abs(dwell.radius - expected) < 1e-6, `${dwell.radius}`);
    assert.equal(ring!.radius, dwell.radius);
  });

  [1, 1.5, 3].forEach((zoom) => {
    test(`the widest pause is a partial opening at ${zoom} in ${name}`, () => {
      const { origin, dwell, ring } = _getSubject({
        radius: 300,
        zoom,
        graphicInset,
      });
      assert.ok(Math.abs(dwell.radius - height / 2) < 1e-6, `${dwell.radius}`);
      assert.ok(ring!.radius <= dwell.radius);
      // The nearest edges of the diagrams' area are at most touched.
      assert.ok(origin.y - dwell.radius >= graphicInset.top - 1e-6);
      assert.ok(origin.y + dwell.radius <= 840 - graphicInset.bottom + 1e-6);
    });
  });
});
