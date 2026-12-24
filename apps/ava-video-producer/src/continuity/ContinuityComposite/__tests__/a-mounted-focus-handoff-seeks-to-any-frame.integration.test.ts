import test from "node:test";
import { makeHandoff } from "./focusHandoff.fixtures";
import { assertSeeksLikeFreshDraws } from "./mountedFilm.fixtures";

const CUES = [
  309, 310, 322, 332, 350, 357, 358, 443, 444, 454, 464, 513, 523, 524,
];

[true, false].forEach((motionBlur) => {
  test(`a player that seeks shows what a fresh draw does, blur ${motionBlur ? "on" : "off"}`, async (context) => {
    const handoff = makeHandoff({
      change: (_content, props) => {
        props.motionBlur = motionBlur;
      },
    });
    await assertSeeksLikeFreshDraws({ context, handoff, cues: CUES });
  });
});
