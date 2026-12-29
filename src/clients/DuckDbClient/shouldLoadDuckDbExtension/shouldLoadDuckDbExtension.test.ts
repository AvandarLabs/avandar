import { describe, expect, it } from "vitest";
import { shouldLoadDuckDbExtension } from "./shouldLoadDuckDbExtension";

describe("shouldLoadDuckDbExtension", () => {
  it.each([
    ["spatial", false],
    ["excel", true],
  ] as const)(
    "with the disable-duckdb-spatial flag on, loads %s: %s",
    (extensionName, expected) => {
      expect(
        shouldLoadDuckDbExtension({
          extensionName,
          isDisableDuckDbSpatialFlagEnabled: true,
          hasPthreadWorker: false,
        }),
      ).toBe(expected);
    },
  );

  it.each(["spatial", "excel"] as const)(
    "loads %s only in a bundle without a pthread worker",
    (extensionName) => {
      const load = (hasPthreadWorker: boolean) => {
        return shouldLoadDuckDbExtension({
          extensionName,
          isDisableDuckDbSpatialFlagEnabled: false,
          hasPthreadWorker,
        });
      };
      expect(load(false)).toBe(true);
      expect(load(true)).toBe(false);
    },
  );
});
