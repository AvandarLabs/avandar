import { expect, it } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest.ts";

type Large = { id: string; name: string; run: () => number };

it("returns the same object it was given, typed as the target", () => {
  const partialDouble = {
    run: () => {
      return 1;
    },
  };
  const double = createPartialDoubleForTest<Large>(partialDouble);

  expect(double).toBe(partialDouble);
  expect(double.run()).toBe(1);
});
