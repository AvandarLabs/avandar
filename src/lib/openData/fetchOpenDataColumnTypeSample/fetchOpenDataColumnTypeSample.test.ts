import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearOpenDataColumnTypeSampleCache,
  fetchOpenDataColumnTypeSample,
  readRememberedCompleteSample,
} from "@/lib/openData/fetchOpenDataColumnTypeSample/fetchOpenDataColumnTypeSample";
import type { DataCatalogListing } from "$/models/data-catalog-listings/DataCatalogListing/DataCatalogListing";

const LISTING_ID =
  "66666666-6666-4666-8666-666666666666" as DataCatalogListing.Id;
const OTHER_LISTING_ID =
  "77777777-7777-4777-8777-777777777777" as DataCatalogListing.Id;
const SAMPLE_URL =
  "https://functions.example/open-data/data-catalog-listings/" +
  `${LISTING_ID}/column-type-sample`;

vi.mock("$/db/supabase/AvaSupabase", () => {
  return {
    AvaSupabase: {
      getEdgeFunctionsURL: () => {
        return "https://functions.example";
      },
    },
  };
});

function _sampleResponse({
  csvText,
  token,
  isComplete = false,
}: {
  csvText: string;
  token: string;
  isComplete?: boolean;
}): Response {
  return new Response(csvText, {
    status: 200,
    headers: {
      "X-Ava-Column-Type-Token": token,
      "X-Ava-Column-Type-Sample-Complete": String(isComplete),
    },
  });
}

function _rejectedResponse({
  status,
  code,
}: {
  status: number;
  code?: string;
}): Response {
  return new Response(
    JSON.stringify({ error: code === undefined ? {} : { code } }),
    { status, headers: { "Content-Type": "application/json" } },
  );
}

describe("fetchOpenDataColumnTypeSample", () => {
  const sleep = vi.fn(() => {
    return Promise.resolve();
  });

  beforeEach(() => {
    clearOpenDataColumnTypeSampleCache();
    sleep.mockClear();
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns the sample after a gateway rejection is followed by a successful read", async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(
        _rejectedResponse({ status: 502, code: "socrata-unreachable" }),
      )
      .mockResolvedValueOnce(
        _sampleResponse({ csvText: "borough,count\n", token: "token-1" }),
      );

    const sample = await fetchOpenDataColumnTypeSample(LISTING_ID, {
      accessToken: "session-token",
      sleep,
    });

    expect(sample).toEqual({
      csvText: "borough,count\n",
      token: "token-1",
      isComplete: false,
    });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch).toHaveBeenNthCalledWith(1, SAMPLE_URL, {
      headers: { Authorization: "Bearer session-token" },
    });
    expect(sleep).toHaveBeenCalledTimes(1);
  });

  it("does not retry a sample the server refused", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      _rejectedResponse({ status: 409, code: "resource-empty" }),
    );

    await expect(
      fetchOpenDataColumnTypeSample(LISTING_ID, {
        accessToken: "session-token",
        sleep,
      }),
    ).rejects.toThrow("Column type sample fetch failed: 409 (resource-empty)");
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it("throws after three gateway rejections", async () => {
    vi.mocked(fetch).mockImplementation(() => {
      return Promise.resolve(
        _rejectedResponse({ status: 503, code: "socrata-unreachable" }),
      );
    });

    await expect(
      fetchOpenDataColumnTypeSample(LISTING_ID, {
        accessToken: "session-token",
        sleep,
      }),
    ).rejects.toThrow(
      "Column type sample fetch failed: 503 (socrata-unreachable)",
    );
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(sleep).toHaveBeenCalledTimes(2);
  });

  it("uses one read for two overlapping requests for the same listing", async () => {
    let resolveFetch: ((response: Response) => void) | undefined;
    vi.mocked(fetch).mockImplementation(() => {
      return new Promise((resolve) => {
        resolveFetch = resolve;
      });
    });

    const first = fetchOpenDataColumnTypeSample(LISTING_ID, {
      accessToken: "session-token",
      sleep,
    });
    const second = fetchOpenDataColumnTypeSample(LISTING_ID, {
      accessToken: "session-token",
      sleep,
    });

    expect(fetch).toHaveBeenCalledTimes(1);
    resolveFetch?.(
      _sampleResponse({ csvText: "a\n1\n", token: "token-shared" }),
    );

    await expect(Promise.all([first, second])).resolves.toEqual([
      { csvText: "a\n1\n", token: "token-shared", isComplete: false },
      { csvText: "a\n1\n", token: "token-shared", isComplete: false },
    ]);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("reuses a sample it already read for the same listing", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      _sampleResponse({ csvText: "a\n1\n", token: "token-kept" }),
    );

    const first = await fetchOpenDataColumnTypeSample(LISTING_ID, {
      accessToken: "session-token",
      sleep,
    });
    const second = await fetchOpenDataColumnTypeSample(LISTING_ID, {
      accessToken: "session-token",
      sleep,
    });

    expect(second).toEqual(first);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("reads again after the server refuses the sample", async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(
        _rejectedResponse({ status: 409, code: "resource-empty" }),
      )
      .mockResolvedValueOnce(
        _sampleResponse({ csvText: "a\n1\n", token: "token-2" }),
      );

    await expect(
      fetchOpenDataColumnTypeSample(LISTING_ID, {
        accessToken: "session-token",
        sleep,
      }),
    ).rejects.toThrow("Column type sample fetch failed: 409 (resource-empty)");

    const sample = await fetchOpenDataColumnTypeSample(LISTING_ID, {
      accessToken: "session-token",
      sleep,
    });

    expect(sample).toEqual({
      csvText: "a\n1\n",
      token: "token-2",
      isComplete: false,
    });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("reads each listing on its own", async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(
        _sampleResponse({ csvText: "a\n1\n", token: "token-a" }),
      )
      .mockResolvedValueOnce(
        _sampleResponse({ csvText: "b\n2\n", token: "token-b" }),
      );

    const [first, second] = await Promise.all([
      fetchOpenDataColumnTypeSample(LISTING_ID, {
        accessToken: "session-token",
        sleep,
      }),
      fetchOpenDataColumnTypeSample(OTHER_LISTING_ID, {
        accessToken: "session-token",
        sleep,
      }),
    ]);

    expect(first).toEqual({
      csvText: "a\n1\n",
      token: "token-a",
      isComplete: false,
    });
    expect(second).toEqual({
      csvText: "b\n2\n",
      token: "token-b",
      isComplete: false,
    });
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});

describe("complete samples", () => {
  beforeEach(() => {
    clearOpenDataColumnTypeSampleCache();
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("says when the server served the whole source", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      _sampleResponse({
        csvText: "borocode\n1\n",
        token: "token-1",
        isComplete: true,
      }),
    );

    const sample = await fetchOpenDataColumnTypeSample(LISTING_ID, {
      accessToken: "session-token",
    });

    expect(sample.isComplete).toBe(true);
  });

  it("hands back a complete sample this page already read", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      _sampleResponse({
        csvText: "borocode\n1\n",
        token: "token-1",
        isComplete: true,
      }),
    );
    await fetchOpenDataColumnTypeSample(LISTING_ID, {
      accessToken: "session-token",
    });

    expect(readRememberedCompleteSample(LISTING_ID)).toEqual({
      csvText: "borocode\n1\n",
      token: "token-1",
    });
    expect(readRememberedCompleteSample(OTHER_LISTING_ID)).toBeUndefined();
  });

  it("hands back nothing for a sample that is only the start of the source", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      _sampleResponse({
        csvText: "borocode\n1\n",
        token: "token-1",
        isComplete: false,
      }),
    );
    await fetchOpenDataColumnTypeSample(LISTING_ID, {
      accessToken: "session-token",
    });

    expect(readRememberedCompleteSample(LISTING_ID)).toBeUndefined();
  });
});
