/*
 * Unit tests for how `BackgroundJobClient.startGeocodeDataset` refuses: limits
 * checked before anything is sent, and the database's known refusals.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GEOCODE_START_REFUSAL_HINTS } from "$/platform/ipc/contracts/BackgroundJobStartHelpers";
import {
  catchRejection,
  expectClientErrorKind,
  initJobTestSession,
  makeStartOptions,
  PRIVATE_SENTINEL,
  resetJobTestState,
  USER_B_ID,
} from "@/clients/jobs/BackgroundJobClient/__tests__/BackgroundJobClient.fixtures";
import { BackgroundJobClient } from "@/clients/jobs/BackgroundJobClient/BackgroundJobClient";
import { GeocodeStartRefusedError } from "@/clients/jobs/BackgroundJobClient/GeocodeStartRefusedError";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { GeocodeChain } from "$/utils/geocoding/geocoding.types";

const { chains } = makeStartOptions();

describe("BackgroundJobClient.startGeocodeDataset refusals", () => {
  beforeEach(() => {
    resetJobTestState();
  });

  afterEach(() => {
    resetJobTestState();
    vi.restoreAllMocks();
  });

  it.each([
    { label: "zero chains", invalid: [], kind: "chains_invalid" },
    {
      label: "duplicate keys",
      invalid: [chains[0]!, chains[0]!],
      kind: "chains_invalid",
    },
    {
      label: "empty levels",
      invalid: [chains[0]!, { ...chains[1]!, levels: [] }],
      kind: "chains_invalid",
    },
    {
      label: "a key over 2,000 bytes",
      invalid: [
        chains[0]!,
        { ...chains[1]!, addressKey: `${"é".repeat(1_000)}a` },
      ],
      kind: "chains_invalid",
    },
    {
      label: "a text holding a NUL character",
      invalid: [chains[0]!, { ...chains[1]!, addressText: "a\0b" }],
      kind: "chains_invalid",
    },
    {
      label: "10,001 chains",
      invalid: Array.from({ length: 10_001 }, (_unused, index) => {
        return { ...chains[0]!, addressKey: `key ${index}` };
      }),
      kind: "too_many_addresses",
    },
  ] satisfies ReadonlyArray<{
    label: string;
    invalid: readonly GeocodeChain[];
    kind: string;
  }>)("refuses $label without sending", async ({ invalid, kind }) => {
    const fetchImpl = vi.fn<typeof fetch>();
    await initJobTestSession({ fetchImpl });

    const caught = await catchRejection(
      BackgroundJobClient.startGeocodeDataset(
        makeStartOptions({ chains: invalid }),
      ),
    );

    expect(caught).toBeInstanceOf(GeocodeStartRefusedError);
    expect(caught).toMatchObject({ refusal: { kind } });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it.each([
    {
      label: "a malformed dataset ID",
      overrides: { datasetId: "not-a-uuid" as Dataset.Id },
    },
    {
      label: "settings saved for another dataset",
      overrides: { datasetId: USER_B_ID as Dataset.Id },
    },
  ])("rejects $label without sending", async ({ overrides }) => {
    const fetchImpl = vi.fn<typeof fetch>();
    await initJobTestSession({ fetchImpl });

    expect(
      await expectClientErrorKind(
        BackgroundJobClient.startGeocodeDataset(makeStartOptions(overrides)),
      ),
    ).toBe("transient");
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it.each(GEOCODE_START_REFUSAL_HINTS)(
    "throws the %s refusal without the server's text",
    async (hint) => {
      const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(
        Response.json(
          {
            hint,
            message: PRIVATE_SENTINEL,
            details:
              hint === "allowance_exceeded"
                ? '{"remaining": 12}'
                : PRIVATE_SENTINEL,
          },
          { status: hint === "dataset_editor_required" ? 403 : 400 },
        ),
      );
      await initJobTestSession({ fetchImpl });

      const caught = await catchRejection(
        BackgroundJobClient.startGeocodeDataset(makeStartOptions()),
      );

      expect(caught).toBeInstanceOf(GeocodeStartRefusedError);
      expect((caught as GeocodeStartRefusedError).refusal).toStrictEqual(
        hint === "allowance_exceeded"
          ? { kind: hint, remainingLookups: 12 }
          : { kind: hint },
      );
      expect(`${String(caught)}${JSON.stringify(caught)}`).not.toContain(
        PRIVATE_SENTINEL,
      );
      expect(caught).not.toHaveProperty("cause");
      expect(fetchImpl).toHaveBeenCalledTimes(1);
    },
  );

  it("keeps an allowance refusal whose remaining count is unusable", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        Response.json(
          { hint: "allowance_exceeded", details: '{"remaining": -4}' },
          { status: 400 },
        ),
      );
    await initJobTestSession({ fetchImpl });

    expect(
      await catchRejection(
        BackgroundJobClient.startGeocodeDataset(makeStartOptions()),
      ),
    ).toMatchObject({
      refusal: { kind: "allowance_exceeded", remainingLookups: undefined },
    });
  });
});
