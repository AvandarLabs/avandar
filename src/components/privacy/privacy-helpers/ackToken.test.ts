import { uint8ToBase64 } from "@avandar/utils/encoding";
import { afterEach, describe, expect, it, vi } from "vitest";
import { toHex } from "$/utils/privacy/sessionSecretUtils";
import { SessionSecret } from "@/components/privacy/privacy-helpers/SessionSecret";
import type { Workspace } from "$/models/Workspace/Workspace";

/** Verifies payload hashing and signatures using Web Crypto. */

const getSecretMock = vi.hoisted(() => {
  return vi.fn();
});

vi.mock("@/clients/APIClient", () => {
  return { APIClient: { get: getSecretMock } };
});

afterEach(() => {
  SessionSecret.clearAll();
  getSecretMock.mockReset();
});

describe("hashTextPayload", () => {
  it("returns a 64-char hex digest", async () => {
    const hex = await SessionSecret.hashTextPayload("hello");
    expect(hex).toMatch(/^[a-f0-9]{64}$/);
  });

  it("hashes the same input to the same digest", async () => {
    const a = await SessionSecret.hashTextPayload("show me revenue by month");
    const b = await SessionSecret.hashTextPayload("show me revenue by month");
    expect(a).toBe(b);
  });

  it("hashes different inputs to different digests", async () => {
    const a = await SessionSecret.hashTextPayload("show me revenue by month");
    const b = await SessionSecret.hashTextPayload("show me revenue by year");
    expect(a).not.toBe(b);
  });

  it("matches the known SHA-256 of an empty string", async () => {
    // sha256("") = e3b0c442...
    const hex = await SessionSecret.hashTextPayload("");
    expect(hex).toBe(
      "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    );
  });
});

describe("issueAckToken", () => {
  it("signs acknowledgements with the current account's secret after a same-workspace account switch", async () => {
    const workspaceId = "workspace-1" as Workspace.Id;
    const payloadHash = await SessionSecret.hashTextPayload("Approved text");
    const firstSecret = new Uint8Array(32).fill(1);
    const secondSecret = new Uint8Array(32).fill(2);
    getSecretMock
      .mockResolvedValueOnce({
        sessionSecret: uint8ToBase64(firstSecret),
        issuedAt: 1,
      })
      .mockResolvedValueOnce({
        sessionSecret: uint8ToBase64(secondSecret),
        issuedAt: 2,
      });

    await SessionSecret.issueAckToken({
      workspaceId,
      userId: "user-a",
      payloadHash,
    });
    await SessionSecret.issueAckToken({
      workspaceId,
      userId: "user-a",
      payloadHash,
    });
    const secondToken = await SessionSecret.issueAckToken({
      workspaceId,
      userId: "user-b",
      payloadHash,
    });
    const [header, signature] = secondToken.split(".");
    const secondKey = await crypto.subtle.importKey(
      "raw",
      secondSecret,
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"],
    );
    const expectedSignature = await crypto.subtle.sign(
      "HMAC",
      secondKey,
      new TextEncoder().encode(header),
    );
    expect(signature).toBe(toHex(new Uint8Array(expectedSignature)));
    expect(getSecretMock).toHaveBeenCalledTimes(2);
  });
});
