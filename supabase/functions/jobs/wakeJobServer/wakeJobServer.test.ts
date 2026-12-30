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
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe("*");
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
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe("*");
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
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe("*");
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("answers 503 without leaking the value when the trimmed secret is shorter than 16 characters", async () => {
    const fetchImpl = vi.fn<typeof fetch>();

    const response = await wakeJobServer({
      getEnv: _env({
        AVA_JOB_SERVER_URL: "https://jobs.example",
        AVA_JOB_SERVER_SECRET: "     too-short     ",
      }),
      fetchImpl,
    });

    expect(response.status).toBe(503);
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe("*");
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(await response.text()).not.toContain("too-short");
  });

  it("trims surrounding whitespace on the shared secret before sending the wake header", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => {
      return new Response(null, { status: 202 });
    });

    const response = await wakeJobServer({
      getEnv: _env({
        AVA_JOB_SERVER_URL: "  https://jobs.example/  ",
        AVA_JOB_SERVER_SECRET: `  ${SECRET}  `,
      }),
      fetchImpl,
    });

    expect(response.status).toBe(204);
    const firstCall = fetchImpl.mock.calls[0];
    if (firstCall === undefined) {
      throw new Error("expected a wake fetch");
    }
    const [url, init] = firstCall;
    expect(url).toBe("https://jobs.example/wake");
    expect(init?.headers).toEqual(
      expect.objectContaining({ authorization: `Bearer ${SECRET}` }),
    );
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
    const firstCall = fetchImpl.mock.calls[0];
    if (firstCall === undefined) {
      throw new Error("expected a wake fetch");
    }
    const [url, init] = firstCall;
    expect(url).toBe("https://jobs.example/wake");
    expect(init?.method).toBe("POST");
    expect(init?.headers).toEqual(
      expect.objectContaining({ authorization: `Bearer ${SECRET}` }),
    );
    expect(init?.redirect).toBe("manual");
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it("answers 502 without the redirect target or secret when the job server redirects", async () => {
    const redirectLocation = "https://redirect.example/capture";
    const cancelSpy = vi.fn();
    const upstreamBody = new ReadableStream({
      start: (controller) => {
        controller.enqueue(
          new TextEncoder().encode(
            `Redirecting to ${redirectLocation} (${SECRET})`,
          ),
        );
      },
      cancel: cancelSpy,
    });
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const fetchImpl = vi.fn<typeof fetch>(async () => {
        return new Response(upstreamBody, {
          status: 307,
          headers: { location: redirectLocation },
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
      expect(response.headers.get("Access-Control-Allow-Origin")).toBe("*");
      expect(cancelSpy).toHaveBeenCalledTimes(1);
      const [, init] = fetchImpl.mock.calls[0] ?? [];
      expect(init?.redirect).toBe("manual");
      const bodyText = await response.text();
      expect(bodyText).not.toContain(redirectLocation);
      expect(bodyText).not.toContain(SECRET);
      expect(errorSpy).toHaveBeenCalledTimes(1);
      expect(errorSpy).toHaveBeenCalledWith("The job server refused a wake", {
        status: 307,
      });
      const loggedText = JSON.stringify(errorSpy.mock.calls);
      expect(loggedText).not.toContain(redirectLocation);
      expect(loggedText).not.toContain(SECRET);
    } finally {
      errorSpy.mockRestore();
    }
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
      expect(response.headers.get("Access-Control-Allow-Origin")).toBe("*");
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
      expect(response.headers.get("Access-Control-Allow-Origin")).toBe("*");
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

  it("answers 502 and calls nothing when the server URL contains credentials", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const fetchImpl = vi.fn<typeof fetch>(async () => {
        return new Response(null, { status: 202 });
      });

      const response = await wakeJobServer({
        getEnv: _env({
          AVA_JOB_SERVER_URL: "https://user:pass@jobs.example",
          AVA_JOB_SERVER_SECRET: SECRET,
        }),
        fetchImpl,
      });

      expect(response.status).toBe(502);
      expect(response.headers.get("Access-Control-Allow-Origin")).toBe("*");
      expect(fetchImpl).not.toHaveBeenCalled();
      const bodyText = await response.text();
      expect(bodyText).not.toContain("user");
      expect(bodyText).not.toContain("pass");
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
