/** Every frame of the busiest route, at every pace a theme can give it. */
import test from "node:test";
import {
  assertFactsFollowArrivals,
  MOTION_THEMES,
  readSweep,
  testEveryFrame,
} from "./custodySweep";

testEveryFrame(MOTION_THEMES);

["classic", "reversing-travel", "overshooting-travel", "fast-tempo"].forEach(
  (themeName) => {
    test(`facts wait for their container between frames: ${themeName}`, () => {
      assertFactsFollowArrivals(
        readSweep({ themeName, inputName: "changed", step: 0.25 }),
      );
    });
  },
);
