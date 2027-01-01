import { describe, expect, it } from "vitest";
import { GEOCODE_START_REFUSAL_HINTS } from "$/platform/ipc/contracts/BackgroundJobStartHelpers";
import { JobWakeError, SessionExpiredError } from "$/ServerApiClient";
import { BackgroundJobClientError } from "@/clients/jobs/BackgroundJobClient/BackgroundJobClientError";
import { GeocodeStartRefusedError } from "@/clients/jobs/BackgroundJobClient/GeocodeStartRefusedError";
import { getRunFailureFromError } from "@/views/DataManagerApp/FindLocationsModal/RunStep/getRunFailureFromError/getRunFailureFromError";

const HINTS_WITHOUT_COUNT = GEOCODE_START_REFUSAL_HINTS.filter((hint) => {
  return hint !== "allowance_exceeded";
});

describe("getRunFailureFromError", () => {
  it.each([...HINTS_WITHOUT_COUNT, "session_refreshed" as const])(
    "keeps the %s refusal as the reason",
    (kind) => {
      expect(
        getRunFailureFromError(new GeocodeStartRefusedError({ kind })),
      ).toStrictEqual({ kind });
    },
  );

  it.each([12, 0, undefined])(
    "keeps %s as the lookups left when the allowance refuses",
    (remainingLookups) => {
      const failure = { kind: "allowance_exceeded", remainingLookups } as const;

      expect(
        getRunFailureFromError(new GeocodeStartRefusedError(failure)),
      ).toStrictEqual(failure);
    },
  );

  it.each([
    {
      label: "an untyped error that carries a known hint",
      error: Object.assign(new Error("refused"), { hint: "already_running" }),
    },
    {
      label: "a plain object shaped like a refusal",
      error: {
        name: "GeocodeStartRefusedError",
        refusal: { kind: "already_running" },
      },
    },
    { label: "an expired session", error: new SessionExpiredError("start") },
    { label: "a lost reply", error: new BackgroundJobClientError("transient") },
    { label: "a dropped connection", error: new TypeError("Failed to fetch") },
    { label: "a wake refused with 503", error: new JobWakeError(503) },
    {
      label: "an untyped 503",
      error: Object.assign(new Error("unavailable"), { status: 503 }),
    },
    { label: "no error at all", error: undefined },
  ])("does not claim to know why after $label", ({ error }) => {
    expect(getRunFailureFromError(error)).toStrictEqual({
      kind: "unknown",
      didRefreshRunningJobs: false,
    });
  });
});
