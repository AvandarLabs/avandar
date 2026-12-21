import { createJobServer } from "@job-server/createJobServer/createJobServer";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";

const SECRET = "example-shared-secret-0001";

function _createServer(onWake: () => void): FastifyInstance {
  return createJobServer({
    jobServerSecret: SECRET,
    isLoggingEnabled: false,
    onWake,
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
});
