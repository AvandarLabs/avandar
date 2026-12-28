import { createGeoapifyGeocoder } from "@sbfn/geocode/createGeoapifyGeocoder/createGeoapifyGeocoder.ts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const ADDRESS = "synthetic-private-address";
const API_KEY = "synthetic-private-key";
const SUCCESS_BODY = {
  results: [
    { formatted: "Test building", lat: 0, lon: 0, result_type: "building" },
  ],
};

function _stallRequest(
  signal: AbortSignal | null | undefined,
): Promise<Response> {
  return new Promise((_resolve, reject) => {
    signal?.addEventListener(
      "abort",
      () => {
        reject(signal.reason);
      },
      { once: true },
    );
  });
}

function _createStalledBody(signal: AbortSignal | null | undefined): Response {
  const body = new ReadableStream({
    start: (controller) => {
      signal?.addEventListener(
        "abort",
        () => {
          controller.error(new Error(`${ADDRESS} ${API_KEY}`));
        },
        { once: true },
      );
    },
  });
  return new Response(body);
}

function _search({
  fetchFn,
  signal,
}: {
  fetchFn: typeof fetch;
  signal?: AbortSignal;
}) {
  return createGeoapifyGeocoder({ apiKey: API_KEY, fetchFn }).search({
    text: ADDRESS,
    signal,
  });
}

describe("Geoapify attempt deadlines", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    // Use the same fake clock for a native timeout signal and setTimeout.
    vi.spyOn(AbortSignal, "timeout").mockImplementation((ms) => {
      const controller = new AbortController();
      setTimeout(() => {
        controller.abort(new DOMException("Timed out", "TimeoutError"));
      }, ms);
      return controller.signal;
    });
  });

  afterEach(() => {
    try {
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.clearAllTimers();
      vi.useRealTimers();
      vi.restoreAllMocks();
    }
  });

  it("accepts a building after nine seconds on the first attempt", async () => {
    const fetchFn = vi.fn<typeof fetch>((_url, init) => {
      return new Promise((resolve, reject) => {
        const signal = init?.signal;
        const abort = () => {
          clearTimeout(timer);
          reject(signal?.reason);
        };
        const timer = setTimeout(() => {
          signal?.removeEventListener("abort", abort);
          resolve(Response.json(SUCCESS_BODY));
        }, 9000);
        signal?.addEventListener("abort", abort, { once: true });
      });
    });
    const result = _search({ fetchFn }).catch((caught: unknown) => {
      return caught;
    });
    await vi.advanceTimersByTimeAsync(9000);
    expect(await result).toMatchObject([{ precision: "building" }]);
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it("retries a stalled response body only at its 12-second deadline", async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockImplementationOnce(async (_url, init) => {
        return _createStalledBody(init?.signal);
      })
      .mockImplementationOnce(async () => {
        return Response.json(SUCCESS_BODY);
      });
    const search = _search({ fetchFn }).catch((caught: unknown) => {
      return caught;
    });
    await vi.advanceTimersByTimeAsync(11999);
    expect(fetchFn).toHaveBeenCalledTimes(1);
    const firstSignal = fetchFn.mock.calls[0]![1]?.signal;
    expect(firstSignal?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(fetchFn).toHaveBeenCalledTimes(2);
    const secondSignal = fetchFn.mock.calls[1]![1]?.signal;
    expect(firstSignal?.aborted).toBe(true);
    expect(secondSignal).not.toBe(firstSignal);
    expect(secondSignal?.aborted).toBe(false);
    expect(String(fetchFn.mock.calls[1]![0])).toBe(
      String(fetchFn.mock.calls[0]![0]),
    );
    expect(await search).toMatchObject([{ precision: "building" }]);
  });

  it.each([12000, 15000])(
    "exhausts the 24-second budget with the first continuation at %i ms",
    async (firstElapsedMs) => {
      const fetchFn = vi.fn<typeof fetch>((_url, init) => {
        return _stallRequest(init?.signal);
      });
      const settled = vi.fn();
      const failure = _search({ fetchFn })
        .catch((caught: unknown) => {
          return caught;
        })
        .then((result) => {
          settled();
          return result;
        });
      // Delay the first timeout's continuation until the new clock time.
      vi.advanceTimersByTime(firstElapsedMs);
      await vi.advanceTimersByTimeAsync(0);
      expect(fetchFn).toHaveBeenCalledTimes(2);
      await vi.advanceTimersByTimeAsync(24000 - firstElapsedMs - 1);
      expect(settled).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);
      expect(settled).toHaveBeenCalledTimes(1);
      expect(await failure).toMatchObject({
        httpCode: 504,
        message: "The address search provider timed out.",
      });
      expect(fetchFn).toHaveBeenCalledTimes(2);
    },
  );

  it.each([24000, 28000])(
    "skips a replay if its first continuation is delayed to %i ms",
    async (elapsedMs) => {
      const fetchFn = vi.fn<typeof fetch>((_url, init) => {
        return _stallRequest(init?.signal);
      });
      const failure = _search({ fetchFn }).catch((caught: unknown) => {
        return caught;
      });
      vi.advanceTimersByTime(elapsedMs);
      await vi.advanceTimersByTimeAsync(0);
      expect(fetchFn).toHaveBeenCalledTimes(1);
      expect(await failure).toMatchObject({ httpCode: 504 });
    },
  );

  it("discards a completion at the attempt deadline before the timer callback runs", async () => {
    const firstFetch = Promise.withResolvers<Response>();
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockReturnValueOnce(firstFetch.promise)
      .mockResolvedValueOnce(Response.json({ results: [] }));
    const startedAt = performance.now();
    const search = _search({ fetchFn });
    vi.spyOn(performance, "now").mockReturnValue(startedAt + 12000);
    firstFetch.resolve(Response.json(SUCCESS_BODY));
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(await search).toEqual([]);
  });

  it("replays on time even when the first fetch ignores cancellation", async () => {
    const firstFetch = Promise.withResolvers<Response>();
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockReturnValueOnce(firstFetch.promise)
      .mockResolvedValueOnce(Response.json(SUCCESS_BODY));
    const search = _search({ fetchFn });
    await vi.advanceTimersByTimeAsync(12000);
    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(await search).toMatchObject([{ precision: "building" }]);
    const cancelLateBody = vi.fn();
    firstFetch.resolve(
      new Response(new ReadableStream({ cancel: cancelLateBody })),
    );
    await vi.advanceTimersByTimeAsync(0);
    expect(cancelLateBody).toHaveBeenCalledTimes(1);
  });

  it("cancels and unlocks a stalled body at the deadline even if its transport ignores abort", async () => {
    const cancel = vi.fn(() => {
      return new Promise<void>(() => {});
    });
    const body = new ReadableStream({ cancel });
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(body))
      .mockResolvedValueOnce(Response.json(SUCCESS_BODY));
    const search = _search({ fetchFn });
    await vi.advanceTimersByTimeAsync(11999);
    expect(body.locked).toBe(true);
    expect(cancel).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(await search).toMatchObject([{ precision: "building" }]);
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(body.locked).toBe(false);
  });

  it("cancels and unlocks a stalled body when the caller disconnects", async () => {
    const caller = new AbortController();
    const cancel = vi.fn(() => {
      return new Promise<void>(() => {});
    });
    const body = new ReadableStream({ cancel });
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(body));
    const result = _search({ fetchFn, signal: caller.signal }).catch(
      (caught: unknown) => {
        return caught;
      },
    );
    await vi.advanceTimersByTimeAsync(100);
    expect(body.locked).toBe(true);
    caller.abort();
    await vi.advanceTimersByTimeAsync(0);
    expect(await result).toMatchObject({
      message: "Address search was cancelled.",
    });
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(body.locked).toBe(false);
  });

  it("preserves UTF-8 address text split across response body chunks", async () => {
    const label = "Parque de Perú";
    const json = JSON.stringify({
      results: [{ ...SUCCESS_BODY.results[0], formatted: label }],
    });
    const bytes = new TextEncoder().encode(`\uFEFF${json}`);
    const splitPoint = bytes.indexOf(0xc3) + 1;
    const body = new ReadableStream({
      start: (controller) => {
        controller.enqueue(bytes.subarray(0, splitPoint));
        controller.enqueue(bytes.subarray(splitPoint));
        controller.close();
      },
    });
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(body));
    expect(await _search({ fetchFn })).toMatchObject([{ label }]);
    expect(body.locked).toBe(false);
  });

  it("maps an ordinary body failure to a sanitized 502 without replay", async () => {
    const fetchFn = vi.fn<typeof fetch>(async () => {
      const body = new ReadableStream({
        start: (controller) => {
          controller.error(new Error(`${ADDRESS} ${API_KEY}`));
        },
      });
      return new Response(body);
    });
    const failure = await _search({ fetchFn }).catch((caught: unknown) => {
      return caught;
    });
    expect(failure).toMatchObject({ httpCode: 502 });
    const serialized = `${String(failure)} ${JSON.stringify(failure)}`;
    expect(serialized).not.toContain(ADDRESS);
    expect(serialized).not.toContain(API_KEY);
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it("cancels failed response streams before replaying a 504 and returning a 429", async () => {
    const cancelFirst = vi.fn();
    const cancelSecond = vi.fn();
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(new ReadableStream({ cancel: cancelFirst }), {
          status: 504,
        }),
      )
      .mockResolvedValueOnce(
        new Response(new ReadableStream({ cancel: cancelSecond }), {
          status: 429,
          headers: { "Retry-After": "15" },
        }),
      );
    await expect(_search({ fetchFn })).rejects.toMatchObject({
      httpCode: 429,
      retryAfterSeconds: 15,
    });
    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(cancelFirst).toHaveBeenCalledTimes(1);
    expect(cancelSecond).toHaveBeenCalledTimes(1);
  });

  it("returns a 504 when both attempts receive an upstream 504", async () => {
    const fetchFn = vi.fn<typeof fetch>(async () => {
      return new Response(null, { status: 504 });
    });
    await expect(_search({ fetchFn })).rejects.toMatchObject({ httpCode: 504 });
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it("skips an attempt when the caller already cancelled", async () => {
    const caller = new AbortController();
    caller.abort(new Error(ADDRESS));
    const fetchFn = vi.fn<typeof fetch>(async () => {
      return Response.json(SUCCESS_BODY);
    });
    await expect(
      _search({ fetchFn, signal: caller.signal }),
    ).rejects.toMatchObject({
      message: "Address search was cancelled.",
    });
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("stops on caller cancellation while consuming the response body", async () => {
    const caller = new AbortController();
    const removeListener = vi.spyOn(caller.signal, "removeEventListener");
    const fetchFn = vi.fn<typeof fetch>(async (_url, init) => {
      return _createStalledBody(init?.signal);
    });
    const settled = vi.fn();
    const result = _search({ fetchFn, signal: caller.signal }).catch(
      (caught: unknown) => {
        settled();
        return caught;
      },
    );
    await vi.advanceTimersByTimeAsync(100);
    caller.abort(new Error(`${ADDRESS} ${API_KEY}`));
    await vi.advanceTimersByTimeAsync(0);
    expect(settled).toHaveBeenCalledTimes(1);
    const failure = await result;
    expect(failure).toMatchObject({ message: "Address search was cancelled." });
    expect(String(failure)).not.toContain(ADDRESS);
    expect(String(failure)).not.toContain(API_KEY);
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(fetchFn.mock.calls[0]![1]?.signal?.aborted).toBe(true);
    expect(removeListener).toHaveBeenCalledWith("abort", expect.any(Function));
  });

  it("skips the replay if the caller cancels after a 504", async () => {
    const caller = new AbortController();
    const body = new ReadableStream({
      cancel: () => {
        caller.abort(new Error(ADDRESS));
      },
    });
    const fetchFn = vi.fn<typeof fetch>(async () => {
      return new Response(body, { status: 504 });
    });
    await expect(
      _search({ fetchFn, signal: caller.signal }),
    ).rejects.toMatchObject({
      message: "Address search was cancelled.",
    });
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });
});
