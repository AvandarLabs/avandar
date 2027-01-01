/** Shared samples and secret-marked payloads for `HostContracts` tests. */

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { HostContracts } from "$/platform/ipc/contracts/HostContracts.ts";

type MalformedCase = {
  name: string;
  value: unknown;
};

type WireSamples = {
  eventChannel: string;
  operations: string[];
  parts: string[];
  partStates: string[];
  eventKinds: string[];
  sessionStates: string[];
  loginStatuses: string[];
  closeReasons: string[];
  menuActions: string[];
  maxSafeInteger: number;
  maxPayloadBytes: number;
  maxMenuLabelLength: number;
  maxErrorDetailEntries: number;
};

type ValidSamples = {
  snapshots: unknown[];
  events: unknown[];
  errors: unknown[];
  retryRequests: unknown[];
  setMenuRequests: unknown[];
  closeReplyRequests: unknown[];
  sessionSnapshots: unknown[];
  cancelLoginRequests: unknown[];
};

type MalformedSamples = {
  snapshots: MalformedCase[];
  events: MalformedCase[];
  errors: MalformedCase[];
  retryRequests: MalformedCase[];
  setMenuRequests: MalformedCase[];
  closeReplyRequests: MalformedCase[];
  sessionSnapshots: MalformedCase[];
  cancelLoginRequests: MalformedCase[];
};

type HostSamples = {
  wire: WireSamples;
  valid: ValidSamples;
  malformed: MalformedSamples;
};

/** Wire samples parsed by both the TypeScript and Rust contract tests. */
export const SAMPLES = JSON.parse(
  readFileSync(
    fileURLToPath(new URL("../host.samples.json", import.meta.url)),
    "utf8",
  ),
) as HostSamples;

/** Fake secrets planted in invalid payloads to prove errors omit them. */
export const SECRET_MARKERS: readonly string[] = [
  "MARKER_BEARER_TOKEN_9f8e7d",
  "MARKER_PASSWORD_hunter2_secret",
  "SELECT secret_col FROM private_users",
  "/Users/alice/Library/Application Support/Avandar/private.db",
];

function _makeErrorLeakActions(marker: string): Array<() => unknown> {
  return [
    () => {
      HostContracts.parseError({
        code: marker,
        retryable: false,
        details: {},
      });
    },
    () => {
      HostContracts.parseError({
        code: "invalid_payload",
        retryable: false,
        details: { leak: marker },
      });
    },
    () => {
      HostContracts.parseError({
        code: "invalid_payload",
        retryable: false,
        details: { [marker]: 1 },
      });
    },
    () => {
      HostContracts.retry.parseRequest({
        part: "session",
        [marker]: true,
      });
    },
  ];
}

function _makeEnvelopeLeakActions(marker: string): Array<() => unknown> {
  return [
    () => {
      HostContracts.parseSnapshot({
        seq: 1,
        platform: "desktop",
        parts: {
          session: "ready",
          database: "ready",
          query: "ready",
        },
        [marker]: marker,
      });
    },
    () => {
      HostContracts.parseEvent({
        seq: 1,
        kind: "menu",
        payload: { action: "about", [marker]: marker },
      });
    },
  ];
}

function _makePartErrorLeakActions(marker: string): Array<() => unknown> {
  return [
    () => {
      HostContracts.parseSnapshot({
        seq: 1,
        platform: "desktop",
        parts: {
          session: "ready",
          database: "ready",
          query: "failed",
        },
        partErrors: {
          query: {
            code: "internal_error",
            retryable: false,
            details: { leak: marker },
          },
        },
      });
    },
    () => {
      HostContracts.parseEvent({
        seq: 1,
        kind: "parts",
        payload: {
          session: "ready",
          database: "failed",
          query: "ready",
          partErrors: {
            [marker]: {
              code: "internal_error",
              retryable: true,
              details: {},
            },
          },
        },
      });
    },
  ];
}

/**
 * Builds one validation call per payload position where `marker` is planted.
 * Each call is expected to throw without echoing the marker.
 */
export function makeLeakActionsFromMarker(
  marker: string,
): Array<() => unknown> {
  return [
    ..._makeErrorLeakActions(marker),
    ..._makeEnvelopeLeakActions(marker),
    ..._makePartErrorLeakActions(marker),
  ];
}

/** Stable native storage failures checked independently of JSON sample
 * order. */
export const PROFILE_ERROR_CODES = [
  "profile_in_use",
  "storage_unavailable",
  "insufficient_space",
  "profile_lease_lost",
] as const;

/** Failures of the credential store and of a build without settings. */
export const SESSION_ERRORS = [
  { code: "credential_store_locked", retryable: true, details: {} },
  { code: "credential_access_denied", retryable: false, details: {} },
  { code: "credential_access_denied", retryable: true, details: {} },
  { code: "session_not_configured", retryable: false, details: {} },
] as const;
