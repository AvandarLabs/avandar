import { base64ToUint8 } from "@avandar/utils/encoding";
import {
  base64UrlEncode,
  hashTextPayload,
  toHex,
} from "$/utils/privacy/sessionSecretUtils";
import { APIClient } from "@/clients/APIClient";
import type { Workspace } from "$/models/Workspace/Workspace";

type CachedSecret = {
  key: CryptoKey;
  /** Wall-clock ms when the secret was issued by the server. */
  issuedAt: number;
};

const CACHE = new Map<string, Promise<CachedSecret>>();

const TEXT_ENCODER = new TextEncoder();

async function _fetchAndImport(
  workspaceId: Workspace.Id,
): Promise<CachedSecret> {
  const response = await APIClient.get({
    route: "chat/:workspaceId/session-secret",
    pathParams: { workspaceId },
  });
  const bytes = base64ToUint8(response.sessionSecret);
  // Re-pack into a fresh ArrayBuffer (not SharedArrayBuffer-backed) so
  // strict-mode TS recognises it as `BufferSource` for `importKey`.
  const bytesBuf = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(bytesBuf).set(bytes);
  const key = await crypto.subtle.importKey(
    "raw",
    bytesBuf,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return { key, issuedAt: response.issuedAt };
}

function _getSessionSecret(
  owner: Readonly<{ workspaceId: Workspace.Id; userId: string }>,
): Promise<CachedSecret> {
  const cacheKey = JSON.stringify([owner.workspaceId, owner.userId]);
  const cached = CACHE.get(cacheKey);
  if (cached) {
    return cached;
  }
  const promise = _fetchAndImport(owner.workspaceId).catch((err) => {
    if (CACHE.get(cacheKey) === promise) {
      CACHE.delete(cacheKey);
    }
    throw err;
  });
  CACHE.set(cacheKey, promise);
  return promise;
}

/**
 * Client side of the privacy consent ack-token protocol, and the browser
 * counterpart to `supabase/functions/_shared/privacy/verifyAckToken.ts` (the
 * Deno edge verifier). It proves that the user approved a payload before
 * private data is forwarded to the LLM. It does two jobs: (1) caches the
 * per-workspace, per-user HMAC session secret
 * fetched from `GET /chat/:workspaceId/session-secret`, held only in memory as
 * a non-extractable `CryptoKey`, and
 * (2) issues signed ack tokens (`issueAckToken`) and hashes payloads
 * (`hashTextPayload`) with that key. The hashing/encoding must match the server
 * byte-for-byte (shared via `sessionSecretUtils`; guarded by
 * `ackTokenRoundtrip.test.ts`). Call `clearAll()` on logout / workspace switch.
 */
export const SessionSecret = {
  /** Returns the HMAC secret for the given workspace and user. */
  getSessionSecret: _getSessionSecret,

  /** Clears all. */
  clearAll: (): void => {
    CACHE.clear();
  },

  // Re-exposes the shared `hashTextPayload` (from `sessionSecretUtils`) so
  // this module stays the single client entry point for the `payloadHash`.
  /** Hashes text before binding its payload to an acknowledgement. */
  hashTextPayload,

  // Issue a signed ack token. Header is base64url-encoded JSON; signature
  // is hex-encoded HMAC-SHA256 over the encoded header. The two are joined
  // by a `.`.
  /** Signs a five-minute acknowledgement for a user, workspace and payload. */
  issueAckToken: async (options: {
    workspaceId: Workspace.Id;
    userId: string;
    payloadHash: string;
  }): Promise<string> => {
    const { key } = await _getSessionSecret(options);

    const now = Date.now();
    const header = {
      nonce: crypto.randomUUID(),
      workspaceId: options.workspaceId,
      userId: options.userId,
      issuedAt: now,
      expiresAt: now + 5 * 60 * 1000,
      payloadHash: options.payloadHash,
    };
    const headerJson = JSON.stringify(header);
    const headerB64 = base64UrlEncode(TEXT_ENCODER.encode(headerJson));
    const sigBuf = await crypto.subtle.sign(
      "HMAC",
      key,
      TEXT_ENCODER.encode(headerB64),
    );
    const sigHex = toHex(new Uint8Array(sigBuf));
    return `${headerB64}.${sigHex}`;
  },
};
