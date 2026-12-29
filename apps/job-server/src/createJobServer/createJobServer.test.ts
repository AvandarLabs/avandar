import { createJobServer } from "@job-server/createJobServer/createJobServer";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";
import { prop } from "@avandar/utils";

const SECRET = "example-shared-secret-0001";

function _createServer(onWake: () => boolean | void): FastifyInstance {
  return createJobServer({
    jobServerSecret: SECRET,
    isLoggingEnabled: false,
    onWake,
  });
}

function _createLogCapture(): {
  lines: string[];
  destination: { write: (message: string) => void };
} {
  const lines: string[] = [];
  return {
    lines,
    destination: {
      write: (message) => {
        lines.push(message);
      },
    },
  };
}

async function _injectSensitiveRequests(server: FastifyInstance): Promise<{
  unauthorizedWake: Awaited<ReturnType<FastifyInstance["inject"]>>;
  healthCheck: Awaited<ReturnType<FastifyInstance["inject"]>>;
  missingRoute: Awaited<ReturnType<FastifyInstance["inject"]>>;
  badJsonWake: Awaited<ReturnType<FastifyInstance["inject"]>>;
}> {
  const unauthorizedWake = await server.inject({
    method: "POST",
    url: "/wake?token=SYNTHETIC_QUERY_MARKER_01",
    headers: { authorization: "Bearer SYNTHETIC_AUTH_MARKER_03" },
  });
  const healthCheck = await server.inject({
    method: "GET",
    url: "/healthz?q=SYNTHETIC_QUERY_MARKER_02",
  });
  const missingRoute = await server.inject({
    method: "GET",
    url: "/missing/SYNTHETIC_PATH_MARKER_04?addr=SYNTHETIC_QUERY_MARKER_05",
  });
  const badJsonWake = await server.inject({
    method: "POST",
    url: "/wake",
    headers: {
      authorization: `Bearer ${SECRET}`,
      "content-type": "application/json",
    },
    payload: '{"addr":"SYNTHETIC_BODY_MARKER_06"',
  });
  return { unauthorizedWake, healthCheck, missingRoute, badJsonWake };
}

function _expectNoSensitiveEcho(
  options: Readonly<{
    logLines: readonly string[];
    responses: ReadonlyArray<{ body: string }>;
  }>,
): void {
  const allCapturedText = [
    ...options.logLines,
    ...options.responses.map(prop("body")),
  ].join("\n");
  const markers = [
    "SYNTHETIC_QUERY_MARKER_01",
    "SYNTHETIC_QUERY_MARKER_02",
    "SYNTHETIC_AUTH_MARKER_03",
    "SYNTHETIC_PATH_MARKER_04",
    "SYNTHETIC_QUERY_MARKER_05",
    "SYNTHETIC_BODY_MARKER_06",
    SECRET,
  ];
  markers.forEach((marker) => {
    expect(allCapturedText).not.toContain(marker);
  });
}

describe("createJobServer", () => {
  const servers: FastifyInstance[] = [];

  afterEach(async () => {
    await Promise.all(
      servers.splice(0).map((server) => {
        return server.close();
      }),
    );
  });

  it("answers health checks without a secret", async () => {
    const server = _createServer(vi.fn());
    servers.push(server);

    const response = await server.inject({ method: "GET", url: "/healthz" });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: "ok" });
  });

  it("accepts a wake with the shared secret and wakes the loop once", async () => {
    const onWake = vi.fn();
    const server = _createServer(onWake);
    servers.push(server);

    const response = await server.inject({
      method: "POST",
      url: "/wake",
      headers: { authorization: `Bearer ${SECRET}` },
    });

    expect(response.statusCode).toBe(202);
    expect(response.json()).toEqual({ status: "accepted" });
    expect(onWake).toHaveBeenCalledTimes(1);
  });

  it("answers 202 when onWake returns true", async () => {
    const onWake = vi.fn(() => {
      return true;
    });
    const server = _createServer(onWake);
    servers.push(server);

    const response = await server.inject({
      method: "POST",
      url: "/wake",
      headers: { authorization: `Bearer ${SECRET}` },
    });

    expect(response.statusCode).toBe(202);
    expect(response.json()).toEqual({ status: "accepted" });
    expect(onWake).toHaveBeenCalledTimes(1);
  });

  it("answers 503 when onWake reports that the server is shutting down", async () => {
    const onWake = vi.fn(() => {
      return false;
    });
    const server = _createServer(onWake);
    servers.push(server);

    const response = await server.inject({
      method: "POST",
      url: "/wake",
      headers: { authorization: `Bearer ${SECRET}` },
    });

    expect(response.statusCode).toBe(503);
    expect(response.json()).toEqual({ error: "Server is shutting down." });
    expect(onWake).toHaveBeenCalledTimes(1);
  });

  it.each<[string, string | undefined]>([
    ["no authorization header", undefined],
    ["a wrong secret", "Bearer another-shared-secret-0001"],
    ["the secret without the Bearer prefix", SECRET],
    ["a prefix of the secret", `Bearer ${SECRET.slice(0, 10)}`],
    ["the secret with extra characters", `Bearer ${SECRET}x`],
  ])("refuses a wake with %s", async (_caseName, authorization) => {
    const onWake = vi.fn();
    const server = _createServer(onWake);
    servers.push(server);

    const response = await server.inject({
      method: "POST",
      url: "/wake",
      headers: authorization === undefined ? {} : { authorization },
    });

    expect(response.statusCode).toBe(401);
    expect(response.json()).toEqual({ error: "Unauthorized." });
    expect(onWake).not.toHaveBeenCalled();
  });

  it("never logs or echoes query strings, unmatched paths, auth headers, or malformed bodies", async () => {
    const logCapture = _createLogCapture();
    const server = createJobServer({
      jobServerSecret: SECRET,
      isLoggingEnabled: true,
      logDestination: logCapture.destination,
      onWake: vi.fn(),
    });
    servers.push(server);

    const { unauthorizedWake, healthCheck, missingRoute, badJsonWake } =
      await _injectSensitiveRequests(server);

    expect(unauthorizedWake.statusCode).toBe(401);
    expect(healthCheck.statusCode).toBe(200);
    expect(missingRoute.statusCode).toBe(404);
    expect(missingRoute.json()).toEqual({ error: "Not found." });
    expect(badJsonWake.statusCode).toBe(400);
    expect(badJsonWake.json()).toEqual({ error: "Bad request." });
    _expectNoSensitiveEcho({
      logLines: logCapture.lines,
      responses: [unauthorizedWake, healthCheck, missingRoute, badJsonWake],
    });

    const parsedLogs = logCapture.lines.map((line) => {
      return JSON.parse(line);
    });
    expect(parsedLogs).not.toContainEqual(
      expect.objectContaining({ msg: "incoming request" }),
    );
    expect(parsedLogs).toContainEqual(
      expect.objectContaining({
        route: "not_found",
        statusCode: 404,
        msg: "Route not found.",
      }),
    );
    expect(parsedLogs).toContainEqual(
      expect.objectContaining({
        statusCode: 400,
        msg: "Request handling failed.",
      }),
    );
  });

  it("answers 500 safely and strips sensitive fields in logger serializers", async () => {
    const logCapture = _createLogCapture();
    const server = createJobServer({
      jobServerSecret: SECRET,
      isLoggingEnabled: true,
      logDestination: logCapture.destination,
      onWake: () => {
        throw new Error("Wake failed for SYNTHETIC_ERR_MARKER_07");
      },
    });
    servers.push(server);

    const response = await server.inject({
      method: "POST",
      url: "/wake",
      headers: { authorization: `Bearer ${SECRET}` },
    });

    expect(response.statusCode).toBe(500);
    expect(response.json()).toEqual({ error: "Internal server error." });

    server.log.error(
      {
        err: new Error("Leak SYNTHETIC_SERIALIZER_ERR_08"),
        req: {
          method: "POST",
          url: "/wake?q=SYNTHETIC_SERIALIZER_URL_09",
          headers: { authorization: "Bearer SYNTHETIC_SERIALIZER_AUTH_10" },
        },
        res: { statusCode: 500 },
      },
      "Serializer check.",
    );

    const allCapturedText = [...logCapture.lines, response.body].join("\n");
    const markers = [
      "SYNTHETIC_ERR_MARKER_07",
      "SYNTHETIC_SERIALIZER_ERR_08",
      "SYNTHETIC_SERIALIZER_URL_09",
      "SYNTHETIC_SERIALIZER_AUTH_10",
    ];
    markers.forEach((marker) => {
      expect(allCapturedText).not.toContain(marker);
    });

    const parsedLogs = logCapture.lines.map((line) => {
      return JSON.parse(line);
    });
    expect(parsedLogs).toContainEqual(
      expect.objectContaining({
        msg: "Serializer check.",
        req: { method: "POST" },
        res: { statusCode: 500 },
        err: { errorName: "Error" },
      }),
    );
  });

  it("answers 400 safely and logs only safe fields for malformed URLs", async () => {
    const logCapture = _createLogCapture();
    const server = createJobServer({
      jobServerSecret: SECRET,
      isLoggingEnabled: true,
      logDestination: logCapture.destination,
      onWake: vi.fn(),
    });
    servers.push(server);

    const invalidUtf8Path = await server.inject({
      method: "GET",
      url: "/%E0%A4%A/SYNTHETIC_BAD_URL_MARKER_11",
    });
    const invalidHexPath = await server.inject({
      method: "POST",
      url: "/%ZZ/SYNTHETIC_BAD_URL_MARKER_12?addr=SYNTHETIC_BAD_URL_QUERY_13",
      headers: { authorization: "Bearer SYNTHETIC_BAD_URL_AUTH_14" },
    });

    expect(invalidUtf8Path.statusCode).toBe(400);
    expect(invalidUtf8Path.json()).toEqual({ error: "Bad request." });
    expect(invalidHexPath.statusCode).toBe(400);
    expect(invalidHexPath.json()).toEqual({ error: "Bad request." });

    const allCapturedText = [
      ...logCapture.lines,
      invalidUtf8Path.body,
      invalidHexPath.body,
    ].join("\n");
    const markers = [
      "SYNTHETIC_BAD_URL_MARKER_11",
      "SYNTHETIC_BAD_URL_MARKER_12",
      "SYNTHETIC_BAD_URL_QUERY_13",
      "SYNTHETIC_BAD_URL_AUTH_14",
      SECRET,
    ];
    markers.forEach((marker) => {
      expect(allCapturedText).not.toContain(marker);
    });

    const parsedLogs = logCapture.lines.map((line) => {
      return JSON.parse(line);
    });
    const frameworkErrorLogs = parsedLogs.filter((entry) => {
      return (
        entry.errorCode === "FST_ERR_BAD_URL" &&
        entry.statusCode === 400 &&
        entry.msg === "Framework request handling failed."
      );
    });
    expect(frameworkErrorLogs).toHaveLength(2);
    expect(parsedLogs).not.toContainEqual(
      expect.objectContaining({ msg: "incoming request" }),
    );
  });
});
