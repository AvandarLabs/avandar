/** Tests listing and authentication checks for `ngrok-url` routes. */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AUTH_HEADER,
  AUTH_SECRET,
  createNgrokUrlTestServer,
  expectIsISOTimestamp,
  expectIsISOTimestampOrNull,
  mockNgrokDevUrlsJson,
  mockNgrokDevUrlsJsonMissing,
  resetFsWriteMocks,
  TARGET_A,
  TARGET_B,
} from "./ngrok-url.fixtures";
import type { FastifyInstance } from "fastify";

vi.mock("node:fs/promises", () => {
  return {
    mkdir: vi.fn(),
    readFile: vi.fn(),
    rename: vi.fn(),
    writeFile: vi.fn(),
  };
});

describe("registerNgrokUrlRoutes (list)", () => {
  let server: FastifyInstance | undefined = undefined;

  beforeEach(async () => {
    vi.clearAllMocks();
    process.env.AVA_DEV_FANOUT_ADMIN_SERVER_SECRET = AUTH_SECRET;
    vi.useRealTimers();
    resetFsWriteMocks();
  });

  afterEach(async () => {
    delete process.env.AVA_DEV_FANOUT_ADMIN_SERVER_SECRET;

    if (server) {
      await server.close();
      server = undefined;
    }
  });

  it("returns 401 when `list` is missing auth", async () => {
    mockNgrokDevUrlsJson({ targets: [] });
    server = await createNgrokUrlTestServer();

    const res = await server.inject({
      method: "GET",
      url: "/ngrok-url/list",
    });

    expect(res.statusCode).toBe(401);
  });

  it("returns 401 when `list` is called with an incorrect bearer token", async () => {
    mockNgrokDevUrlsJson({ targets: [] });
    server = await createNgrokUrlTestServer();

    const res = await server.inject({
      method: "GET",
      url: "/ngrok-url/list",
      headers: {
        authorization: "Bearer wrong-secret",
      },
    });

    expect(res.statusCode).toBe(401);
  });

  it("lists all targets", async () => {
    mockNgrokDevUrlsJson({
      targets: [TARGET_A, TARGET_B],
    });
    server = await createNgrokUrlTestServer();

    const res = await server.inject({
      method: "GET",
      url: "/ngrok-url/list",
      headers: {
        authorization: AUTH_HEADER,
      },
    });

    expect(res.statusCode).toBe(200);
    const body: unknown = res.json();
    expect(body).toMatchObject({
      targets: [
        {
          url: "https://a.example",
          lastAccessedDate: null,
        },
        {
          url: "https://b.example/base",
        },
      ],
    });

    const targets = (body as { targets: readonly unknown[] }).targets;
    const targetA = targets[0] as {
      dateAdded?: unknown;
      lastAccessedDate?: unknown;
    };
    const targetB = targets[1] as {
      dateAdded?: unknown;
      lastAccessedDate?: unknown;
    };
    expectIsISOTimestamp(targetA.dateAdded);
    expectIsISOTimestamp(targetB.dateAdded);
    expectIsISOTimestampOrNull(targetA.lastAccessedDate);
    expectIsISOTimestampOrNull(targetB.lastAccessedDate);
  });

  it("lists empty when the file does not exist", async () => {
    mockNgrokDevUrlsJsonMissing();
    server = await createNgrokUrlTestServer();

    const res = await server.inject({
      method: "GET",
      url: "/ngrok-url/list",
      headers: {
        authorization: AUTH_HEADER,
      },
    });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ targets: [] });
  });
});
