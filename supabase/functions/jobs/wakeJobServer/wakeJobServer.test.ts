import { wakeJobServer } from "@sbfn/jobs/wakeJobServer/wakeJobServer.ts";
import { describe, expect, it, vi } from "vitest";

const SECRET = "example-shared-secret-0001";

function _env(
  values: Record<string, string>,
): (name: string) => string | undefined {
  return (name: string): string | undefined => {
    return values[name];
  };
}

describe("wakeJobServer", () => {
  it("answers 503 and calls nothing when no job server is configured", async () => {
    const fetchImpl = vi.fn<typeof fetch>();

    const response = await wakeJobServer({ getEnv: _env({}), fetchImpl });

    expect(response.status).toBe(503);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("treats blank settings as missing", async () => {
    const fetchImpl = vi.fn<typeof fetch>();

    const response = await wakeJobServer({
      getEnv: _env({
        AVA_JOB_SERVER_URL: "https://jobs.example",
        AVA_JOB_SERVER_SECRET: "   ",
      }),
      fetchImpl,
    });

    expect(response.status).toBe(503);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("answers 503 and calls nothing when the server URL is blank", async () => {
    const fetchImpl = vi.fn<typeof fetch>();

    const response = await wakeJobServer({
      getEnv: _env({
        AVA_JOB_SERVER_URL: "   ",
        AVA_JOB_SERVER_SECRET: SECRET,
      }),
      fetchImpl,
    });

    expect(response.status).toBe(503);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("forwards the wake with the shared secret and answers 204", async () => {
    const cancelSpy = vi.fn();
    const upstreamBody = new ReadableStream({
      start: (controller) => {
        controller.enqueue(
          new TextEncoder().encode(JSON.stringify({ status: "accepted" })),
        );
      },
      cancel: cancelSpy,
    });
    const fetchImpl = vi.fn<typeof fetch>(async () => {
      return new Response(upstreamBody, {
        status: 202,
      });
    });

    const response = await wakeJobServer({
      getEnv: _env({
        AVA_JOB_SERVER_URL: "https://jobs.example/",
        AVA_JOB_SERVER_SECRET: SECRET,
      }),
      fetchImpl,
    });

    expect(response.status).toBe(204);
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe("*");
    expect(cancelSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0] as [
      string,
      RequestInit & { headers: Record<string, string> },
    ];
    expect(url).toBe("https://jobs.example/wake");
    expect(init.method).toBe("POST");
    expect(init.headers.authorization).toBe(`Bearer ${SECRET}`);
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("answers 502 without the secret when the job server refuses", async () => {
    const upstreamDetail = `upstream-refusal-${SECRET}`;
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const fetchImpl = vi.fn<typeof fetch>(async () => {
        return new Response(JSON.stringify({ error: upstreamDetail }), {
          status: 401,
        });
      });

      const response = await wakeJobServer({
        getEnv: _env({
          AVA_JOB_SERVER_URL: "https://jobs.example",
          AVA_JOB_SERVER_SECRET: SECRET,
        }),
        fetchImpl,
      });

      expect(response.status).toBe(502);
      const bodyText = await response.text();
      expect(bodyText).not.toContain(SECRET);
      expect(bodyText).not.toContain(upstreamDetail);
      expect(errorSpy).toHaveBeenCalledTimes(1);
      expect(errorSpy).toHaveBeenCalledWith("The job server refused a wake", {
        status: 401,
      });
    } finally {
      errorSpy.mockRestore();
    }
  });

  it("answers 502 when the job server cannot be reached", async () => {
    const rawErrorMessage = `fetch failed with ${SECRET}`;
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const fetchImpl = vi.fn<typeof fetch>(async () => {
        throw new TypeError(rawErrorMessage);
      });

      const response = await wakeJobServer({
        getEnv: _env({
          AVA_JOB_SERVER_URL: "https://jobs.example",
          AVA_JOB_SERVER_SECRET: SECRET,
        }),
        fetchImpl,
      });

      expect(response.status).toBe(502);
      const bodyText = await response.text();
      expect(bodyText).not.toContain(SECRET);
      expect(bodyText).not.toContain(rawErrorMessage);
      expect(errorSpy).toHaveBeenCalledTimes(1);
      expect(errorSpy).toHaveBeenCalledWith(
        "The job server could not be reached",
        { errorName: "TypeError" },
      );
    } finally {
      errorSpy.mockRestore();
    }
  });

  it("answers 502 and calls nothing when the server URL uses a non-HTTP protocol", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const fetchImpl = vi.fn<typeof fetch>();

      const response = await wakeJobServer({
        getEnv: _env({
          AVA_JOB_SERVER_URL: "file:///etc/passwd",
          AVA_JOB_SERVER_SECRET: SECRET,
        }),
        fetchImpl,
      });

      expect(response.status).toBe(502);
      expect(fetchImpl).not.toHaveBeenCalled();
      const bodyText = await response.text();
      expect(bodyText).not.toContain("file://");
      expect(bodyText).not.toContain(SECRET);
      expect(errorSpy).toHaveBeenCalledTimes(1);
      expect(errorSpy).toHaveBeenCalledWith(
        "The job server could not be reached",
        { errorName: "TypeError" },
      );
    } finally {
      errorSpy.mockRestore();
    }
  });

  it("answers 502 and calls nothing when the server URL is malformed", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const fetchImpl = vi.fn<typeof fetch>();

      const response = await wakeJobServer({
        getEnv: _env({
          AVA_JOB_SERVER_URL: "not-a-valid-url",
          AVA_JOB_SERVER_SECRET: SECRET,
        }),
        fetchImpl,
      });

      expect(response.status).toBe(502);
      expect(fetchImpl).not.toHaveBeenCalled();
      const bodyText = await response.text();
      expect(bodyText).not.toContain("not-a-valid-url");
      expect(bodyText).not.toContain(SECRET);
      expect(errorSpy).toHaveBeenCalledTimes(1);
      expect(errorSpy).toHaveBeenCalledWith(
        "The job server could not be reached",
        { errorName: "TypeError" },
      );
    } finally {
      errorSpy.mockRestore();
    }
  });
});
