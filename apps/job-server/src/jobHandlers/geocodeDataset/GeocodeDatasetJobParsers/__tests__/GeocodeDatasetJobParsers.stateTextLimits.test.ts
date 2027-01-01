/**
 * Unit tests for `GeocodeDatasetJobParsers.parseState` lookup text UTF-8 byte
 * limits across active batch records and cached `resultsByText` entries.
 */
import {
  makeValidState,
  SUBMISSION_ID_1,
} from "@job-server/jobHandlers/geocodeDataset/GeocodeDatasetJobParsers/__tests__/GeocodeDatasetJobParsers.fixtures";
import { GeocodeDatasetJobParsers } from "@job-server/jobHandlers/geocodeDataset/GeocodeDatasetJobParsers/GeocodeDatasetJobParsers";
import { describe, expect, it } from "vitest";

describe("GeocodeDatasetJobParsers.parseState text byte limits", () => {
  it("accepts 2,500-byte UTF-8 texts in batches and resultsByText", () => {
    const exactMaxText = "é".repeat(1_250);
    expect(new TextEncoder().encode(exactMaxText).byteLength).toBe(2_500);

    const state = makeValidState({
      batches: [
        {
          submissionId: SUBMISSION_ID_1,
          batchId: "batch_exact_2500",
          texts: [exactMaxText],
          deadlineAt: "2026-12-29T05:30:00.123456Z",
          retryUsed: false,
        },
      ],
      resultsByText: {
        [exactMaxText]: {
          text: exactMaxText,
          isFound: false,
          latitude: undefined,
          longitude: undefined,
          label: undefined,
          confidence: undefined,
          resultType: undefined,
        },
      },
    });

    const parsed = GeocodeDatasetJobParsers.parseState(state);

    expect(parsed.batches[0]?.texts).toEqual([exactMaxText]);
    expect(parsed.resultsByText[exactMaxText]?.text).toBe(exactMaxText);
  });

  it("rejects a batch text exceeding 2,500 UTF-8 bytes", () => {
    const oversizedText = `${"é".repeat(1_250)}a`;
    expect(new TextEncoder().encode(oversizedText).byteLength).toBe(2_501);

    expect(() => {
      GeocodeDatasetJobParsers.parseState(
        makeValidState({
          batches: [
            {
              submissionId: SUBMISSION_ID_1,
              batchId: "batch_over_2500",
              texts: [oversizedText],
              deadlineAt: "2026-12-29T05:30:00.123456Z",
              retryUsed: false,
            },
          ],
        }),
      );
    }).toThrow();
  });

  it("rejects a resultsByText entry whose text exceeds 2,500 UTF-8 bytes", () => {
    const oversizedText = `${"é".repeat(1_250)}a`;
    expect(new TextEncoder().encode(oversizedText).byteLength).toBe(2_501);

    expect(() => {
      GeocodeDatasetJobParsers.parseState(
        makeValidState({
          batches: [],
          resultsByText: {
            [oversizedText]: {
              text: oversizedText,
              isFound: false,
              latitude: undefined,
              longitude: undefined,
              label: undefined,
              confidence: undefined,
              resultType: undefined,
            },
          },
        }),
      );
    }).toThrow();
  });
});
