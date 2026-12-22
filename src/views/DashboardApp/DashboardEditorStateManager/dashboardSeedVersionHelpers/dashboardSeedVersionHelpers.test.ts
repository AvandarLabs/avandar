import { describe, expect, it } from "vitest";
import {
  areDashboardSeedVersionsEqual,
  compareDashboardSeedVersions,
} from "./dashboardSeedVersionHelpers";
import type { DashboardEditorSeedVersion } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";

const BASE_VERSION: DashboardEditorSeedVersion = {
  updatedAt: "2026-12-21T00:00:00.000001Z",
  snapshotRevision: undefined,
  snapshotTransitionKind: undefined,
  snapshotTransitionRevision: undefined,
};

describe("dashboard seed version comparisons", () => {
  it.each([
    { version: { ...BASE_VERSION }, matches: true },
    {
      version: {
        ...BASE_VERSION,
        updatedAt: "2026-12-20T19:00:00.000001-05:00",
      },
      matches: false,
    },
    {
      version: { ...BASE_VERSION, updatedAt: "2026-12-21T00:00:00.000002Z" },
      matches: false,
    },
    {
      version: { ...BASE_VERSION, snapshotRevision: "other-snapshot" },
      matches: false,
    },
    {
      version: { ...BASE_VERSION, snapshotTransitionKind: "publish" as const },
      matches: false,
    },
    {
      version: {
        ...BASE_VERSION,
        snapshotTransitionRevision: "other-transition",
      },
      matches: false,
    },
  ])(
    "requires exact four-field save acknowledgment equality: %j",
    ({ version, matches }) => {
      expect(
        areDashboardSeedVersionsEqual({ left: BASE_VERSION, right: version }),
      ).toBe(matches);
    },
  );

  it("normalizes equivalent offset/fraction spellings only for seed ordering", () => {
    const sameInstant = {
      ...BASE_VERSION,
      updatedAt: "2026-12-20T19:00:00.0000010-05:00",
    };
    expect(
      compareDashboardSeedVersions({
        incoming: sameInstant,
        current: BASE_VERSION,
      }),
    ).toBe(0);
    expect(
      areDashboardSeedVersionsEqual({ left: sameInstant, right: BASE_VERSION }),
    ).toBe(false);
  });

  it("recognizes each equal-instant snapshot change as a proposed newer row", () => {
    const changed = { ...BASE_VERSION, snapshotRevision: "other-snapshot" };
    expect(
      compareDashboardSeedVersions({
        incoming: changed,
        current: BASE_VERSION,
      }),
    ).toBe(1);
    expect(
      compareDashboardSeedVersions({
        incoming: BASE_VERSION,
        current: changed,
      }),
    ).toBe(1);
    expect(
      compareDashboardSeedVersions({
        incoming: { ...BASE_VERSION },
        current: BASE_VERSION,
      }),
    ).toBe(0);
  });
});
