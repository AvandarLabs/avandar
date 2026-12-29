import test from "node:test";
import { makeSignalStudy } from "./causalSignal.fixtures";
import { assertSeeksLikeFreshDraws } from "./mountedFilm.fixtures";

const CUES = [
  329, 330, 339, 397, 406, 407, 429, 430, 434, 443, 444, 445, 452, 459, 460,
  466, 467, 480, 520, 526, 528, 529,
];
const HAND_DRAWN = {
  sketch: { shape: { roughness: 2, bowing: 2, seed: 7, randomness: 1 } },
};

[
  { name: "smooth", patches: [] },
  {
    name: "hand-drawn",
    patches: [{ other: { video: { semantic: HAND_DRAWN } } }],
  },
].forEach(({ name, patches }) => {
  test(`a player that seeks shows the ${name} signal as a fresh draw does`, async (context) => {
    const handoff = makeSignalStudy({ patches });
    await assertSeeksLikeFreshDraws({ context, handoff, cues: CUES });
  });
});
