/** Tests add and remove mutations for `ngrok-url` routes. */

import { rename, writeFile } from "node:fs/promises";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AUTH_HEADER,
  AUTH_SECRET,
  createNgrokUrlTestServer,
  expectIsISOTimestamp,
  expectIsISOTimestampOrNull,
  mockNgrokDevUrlsJson,
  resetFsWriteMocks,
  TARGET_A,
  TARGET_B,
} from "./ngrok-url.fixtures";
import type { UnknownTargetDates } from "./ngrok-url.fixtures";
import type { FastifyInstance } from "fastify";

vi.mock("node:fs/promises", () => {
  return {
    mkdir: vi.fn(),
    readFile: vi.fn(),
    rename: vi.fn(),
    writeFile: vi.fn(),
  };
});

describe("registerNgrokUrlRoutes (mutations)", () => {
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

  it("adds a URL and persists it", async () => {
    mockNgrokDevUrlsJson({ targets: [TARGET_A] });
    server = await createNgrokUrlTestServer();

    const res = await server.inject({
      method: "POST",
      url: "/ngrok-url/add",
      headers: { authorization: AUTH_HEADER },
      payload: { url: "https://b.example" },
    });

    expect(res.statusCode).toBe(200);
    const body: unknown = res.json();
    expect(body).toMatchObject({
      targets: [{ url: "https://b.example", lastAccessedDate: null }],
    });

    const targets = (body as { targets: readonly unknown[] }).targets;
    const added = targets[0] as UnknownTargetDates;
    expectIsISOTimestamp(added.dateAdded);
    expect(added.lastAccessedDate).toBeNull();
    expect(writeFile).toHaveBeenCalledTimes(1);
    expect(rename).toHaveBeenCalledTimes(1);
  });

  it("strips trailing slashes when adding a URL", async () => {
    mockNgrokDevUrlsJson({ targets: [TARGET_A] });
    server = await createNgrokUrlTestServer();

    const res = await server.inject({
      method: "POST",
      url: "/ngrok-url/add",
      headers: { authorization: AUTH_HEADER },
      payload: { url: "https://b.example/base/" },
    });

    expect(res.statusCode).toBe(200);
    const body: unknown = res.json();
    expect(body).toMatchObject({
      targets: [{ url: "https://b.example/base", lastAccessedDate: null }],
    });

    const targets = (body as { targets: readonly unknown[] }).targets;
    const added = targets[0] as UnknownTargetDates;
    expectIsISOTimestamp(added.dateAdded);
    expect(added.lastAccessedDate).toBeNull();
    expect(writeFile).toHaveBeenCalledTimes(1);
    expect(rename).toHaveBeenCalledTimes(1);
  });

  it("returns 409 when adding a duplicate URL", async () => {
    mockNgrokDevUrlsJson({ targets: [TARGET_A] });
    server = await createNgrokUrlTestServer();

    const res = await server.inject({
      method: "POST",
      url: "/ngrok-url/add",
      headers: { authorization: AUTH_HEADER },
      payload: { url: "https://a.example" },
    });

    expect(res.statusCode).toBe(409);
    const body: unknown = res.json();
    expect(body).toMatchObject({
      ok: false,
      error: "URL already exists.",
      targets: [{ url: "https://a.example", lastAccessedDate: null }],
    });

    const targets = (body as { targets: readonly unknown[] }).targets;
    const existing = targets[0] as UnknownTargetDates;
    expectIsISOTimestamp(existing.dateAdded);
    expectIsISOTimestampOrNull(existing.lastAccessedDate);
  });

  it("returns 401 for `remove` when the bearer token does not match", async () => {
    mockNgrokDevUrlsJson({
      targets: [TARGET_A, { ...TARGET_B, url: "https://b.example" }],
    });
    server = await createNgrokUrlTestServer();

    const res = await server.inject({
      method: "POST",
      url: "/ngrok-url/remove",
      headers: { authorization: "Bearer wrong-secret" },
      payload: { url: "https://a.example" },
    });

    expect(res.statusCode).toBe(401);
    expect(writeFile).not.toHaveBeenCalled();
    expect(rename).not.toHaveBeenCalled();
  });

  it("removes a URL and persists it", async () => {
    mockNgrokDevUrlsJson({
      targets: [TARGET_A, { ...TARGET_B, url: "https://b.example" }],
    });
    server = await createNgrokUrlTestServer();

    const res = await server.inject({
      method: "POST",
      url: "/ngrok-url/remove",
      headers: { authorization: AUTH_HEADER },
      payload: { url: "https://a.example" },
    });

    expect(res.statusCode).toBe(200);
    const body: unknown = res.json();
    expect(body).toMatchObject({
      targets: [{ url: "https://b.example" }],
    });

    const targets = (body as { targets: readonly unknown[] }).targets;
    const remaining = targets[0] as UnknownTargetDates;
    expectIsISOTimestamp(remaining.dateAdded);
    expectIsISOTimestampOrNull(remaining.lastAccessedDate);
    expect(writeFile).toHaveBeenCalledTimes(1);
    expect(rename).toHaveBeenCalledTimes(1);
  });

  it("returns 404 when removing a URL that does not exist", async () => {
    mockNgrokDevUrlsJson({ targets: [TARGET_A] });
    server = await createNgrokUrlTestServer();

    const res = await server.inject({
      method: "POST",
      url: "/ngrok-url/remove",
      headers: { authorization: AUTH_HEADER },
      payload: { url: "https://b.example" },
    });

    expect(res.statusCode).toBe(404);
    const body: unknown = res.json();
    expect(body).toMatchObject({
      ok: false,
      error: "URL not found.",
      targets: [{ url: "https://a.example", lastAccessedDate: null }],
    });

    const targets = (body as { targets: readonly unknown[] }).targets;
    const existing = targets[0] as UnknownTargetDates;
    expectIsISOTimestamp(existing.dateAdded);
    expectIsISOTimestampOrNull(existing.lastAccessedDate);
  });

  it("returns 400 for an invalid URL body", async () => {
    mockNgrokDevUrlsJson({ targets: [] });
    server = await createNgrokUrlTestServer();

    const res = await server.inject({
      method: "POST",
      url: "/ngrok-url/add",
      headers: { authorization: AUTH_HEADER },
      payload: { url: "not-a-url" },
    });

    expect(res.statusCode).toBe(400);
  });
});
