import { z } from "zod";
import { defineIpcContract } from "$/platform/ipc/contracts/defineIpcContract.ts";
import type { IpcContract } from "$/platform/ipc/contracts/defineIpcContract.ts";

const MAX_SAFE_INTEGER = 9_007_199_254_740_991;
const MAX_PAYLOAD_BYTES = 16_384;
const UTF8_ENCODER = new TextEncoder();

function _assertWithinPayloadBytes(raw: unknown): void {
  const encoded = JSON.stringify(raw);
  if (encoded === undefined) {
    return;
  }
  const byteLength = UTF8_ENCODER.encode(encoded).byteLength;
  if (byteLength > MAX_PAYLOAD_BYTES) {
    const budget = `${byteLength} > ${MAX_PAYLOAD_BYTES}`;
    throw new RangeError(
      `Host payload exceeds maximum byte budget (${budget})`,
    );
  }
}

function _parseWithSchema<T>(options: {
  schema: z.ZodType<T>;
  raw: unknown;
}): T {
  _assertWithinPayloadBytes(options.raw);
  const parsed = options.schema.safeParse(options.raw);
  if (!parsed.success) {
    throw new TypeError("Invalid host IPC payload");
  }
  return parsed.data;
}

function _parseVoidAck(raw: unknown): undefined {
  if (raw === null || raw === undefined) {
    return undefined;
  }
  throw new TypeError("Expected empty host acknowledgement response");
}

function _define<TRequest, TResponse>(options: {
  name: string;
  requestSchema: z.ZodType<TRequest>;
  parseResponse: (raw: unknown) => TResponse;
}): IpcContract<TRequest, TResponse> {
  const base = defineIpcContract<TRequest, TResponse>(options.name);
  return {
    ...base,
    parseRequest: (raw: unknown): TRequest => {
      return _parseWithSchema({ schema: options.requestSchema, raw });
    },
    parseResponse: options.parseResponse,
  };
}

/**
 * Strict building blocks for the commands of the desktop window, so that every
 * payload has the same byte limit and no error repeats what it refused. Used
 * by `HostContracts` and `SessionContracts`.
 */
export const ValidatedIpcContracts = {
  /** Largest integer that JavaScript and Rust both represent exactly. */
  MAX_SAFE_INTEGER,

  /** Largest encoded payload in either direction, in UTF-8 bytes. */
  MAX_PAYLOAD_BYTES,

  /** A sequence number or a time, from zero to `MAX_SAFE_INTEGER`. */
  NonNegativeSafeIntSchema: z.int().min(0).max(MAX_SAFE_INTEGER),

  /** Defines one command whose request and response are validated. */
  define: _define,

  /** Parses a payload, and throws without repeating any of its content. */
  parseWithSchema: _parseWithSchema,

  /** Parses the response of a command that returns nothing. */
  parseVoidAck: _parseVoidAck,
} as const;
