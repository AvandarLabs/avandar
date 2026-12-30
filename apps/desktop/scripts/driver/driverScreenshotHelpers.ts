/*
 * PNG screenshot filename normalization, magic-byte validation, file writing,
 * and bounded fallback WebDriver capture shared across driver modules.
 */

import { mkdir, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import {
  DEFAULT_SCREENSHOT_FILENAME,
  readEvidenceReport,
  sanitizeDriverText,
} from "./driverEvidenceHelpers";
import type { SavedScreenshotResult } from "./driverEvidenceHelpers";

type ReadSessionScreenshotOptions = {
  baseUrl: string;
  sessionId: string;
  evidenceDir: string;
  filename: string;
  timeoutMs: number;
};

const PNG_MAGIC_BYTES = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
const DEFAULT_FALLBACK_TIMEOUT_MS = 2500;

function _isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function _extractWebDriverErrorMessage(payload: unknown): string | undefined {
  if (!_isRecord(payload) || !_isRecord(payload.value)) {
    return undefined;
  }
  const record = payload.value;
  const message =
    typeof record.message === "string" ? record.message : undefined;
  const errorCode = typeof record.error === "string" ? record.error : undefined;
  if (message !== undefined && errorCode !== undefined) {
    return `${errorCode}: ${message}`;
  }
  return message ?? errorCode;
}

async function _fetchJson(
  options: Readonly<{
    url: string;
    method: "GET" | "POST" | "DELETE";
    body?: string;
    timeoutMs: number;
  }>,
): Promise<{ ok: boolean; status: number; payload: unknown }> {
  const response = await fetch(options.url, {
    method: options.method,
    headers:
      options.body !== undefined
        ? { "content-type": "application/json" }
        : undefined,
    body: options.body,
    signal: AbortSignal.timeout(options.timeoutMs),
  });
  const payload: unknown = await response.json().catch(() => {
    return undefined;
  });
  return { ok: response.ok, status: response.status, payload };
}

function _extractSessionId(payload: unknown): unknown {
  if (!_isRecord(payload)) {
    return undefined;
  }
  const nestedSessionId = _isRecord(payload.value)
    ? payload.value.sessionId
    : undefined;
  return nestedSessionId ?? payload.sessionId;
}

async function _openFallbackSession(
  options: Readonly<{ baseUrl: string; timeoutMs: number }>,
): Promise<{ sessionId?: string; reason?: string }> {
  const statusRes = await _fetchJson({
    url: `${options.baseUrl}/status`,
    method: "GET",
    timeoutMs: options.timeoutMs,
  });
  const ready =
    _isRecord(statusRes.payload) && _isRecord(statusRes.payload.value)
      ? statusRes.payload.value.ready
      : undefined;
  if (!statusRes.ok || ready !== true) {
    return {
      reason:
        "Embedded WebDriver server was not ready on loopback port; no renderer frame existed.",
    };
  }
  const sessionRes = await _fetchJson({
    url: `${options.baseUrl}/session`,
    method: "POST",
    body: JSON.stringify({ capabilities: { alwaysMatch: {} } }),
    timeoutMs: options.timeoutMs,
  });
  const sessionId = _extractSessionId(sessionRes.payload);
  if (
    !sessionRes.ok ||
    typeof sessionId !== "string" ||
    sessionId.length === 0
  ) {
    const detail =
      _extractWebDriverErrorMessage(sessionRes.payload) ??
      `HTTP ${sessionRes.status}`;
    return {
      reason: sanitizeDriverText(
        `Unable to open fallback WebDriver session for screenshot: ${detail}`,
      ),
    };
  }
  return { sessionId };
}

async function _readSessionScreenshot(
  options: Readonly<ReadSessionScreenshotOptions>,
): Promise<SavedScreenshotResult> {
  const shotRes = await _fetchJson({
    url: `${options.baseUrl}/session/${encodeURIComponent(options.sessionId)}/screenshot`,
    method: "GET",
    timeoutMs: options.timeoutMs,
  });
  const base64Value = _isRecord(shotRes.payload)
    ? shotRes.payload.value
    : undefined;
  if (
    !shotRes.ok ||
    typeof base64Value !== "string" ||
    base64Value.length === 0
  ) {
    const detail =
      _extractWebDriverErrorMessage(shotRes.payload) ??
      `HTTP ${shotRes.status}`;
    return {
      screenshotBytes: 0,
      screenshotReason: sanitizeDriverText(
        `Fallback screenshot unavailable (no active frame): ${detail}`,
      ),
    };
  }
  return decodeAndSavePngScreenshot({
    base64Png: base64Value,
    evidenceDir: options.evidenceDir,
    filename: options.filename,
  });
}

/** Normalizes a screenshot filename and falls back on empty or dots stems. */
export function sanitizeScreenshotFilename(
  filename: string | undefined,
  fallback: string = DEFAULT_SCREENSHOT_FILENAME,
): string {
  const base = basename(filename ?? "").trim();
  const stem = base.replace(/\.png$/i, "").trim();
  return stem.length === 0 || /^\.+$/.test(stem) ? fallback : `${stem}.png`;
}

/** Decodes base64 PNG data, validates the PNG header, and saves when valid. */
export async function decodeAndSavePngScreenshot(
  options: Readonly<{
    base64Png: string;
    evidenceDir?: string;
    filename?: string;
    fallbackFilename?: string;
  }>,
): Promise<SavedScreenshotResult> {
  const trimmed = options.base64Png.trim();
  if (trimmed.length === 0) {
    return {
      screenshotBytes: 0,
      screenshotReason: "WebDriver returned empty screenshot data.",
    };
  }
  const pngBytes = Buffer.from(trimmed, "base64");
  if (
    pngBytes.length < PNG_MAGIC_BYTES.length ||
    !pngBytes.subarray(0, PNG_MAGIC_BYTES.length).equals(PNG_MAGIC_BYTES)
  ) {
    return {
      screenshotBytes: 0,
      screenshotReason: "WebDriver returned invalid non-PNG screenshot bytes.",
    };
  }
  const safeName = sanitizeScreenshotFilename(
    options.filename,
    options.fallbackFilename ?? DEFAULT_SCREENSHOT_FILENAME,
  );
  if (options.evidenceDir !== undefined && options.evidenceDir.length > 0) {
    await mkdir(options.evidenceDir, { recursive: true });
    await writeFile(join(options.evidenceDir, safeName), pngBytes);
  }
  return { screenshotFile: safeName, screenshotBytes: pngBytes.length };
}

/** Captures a fallback timeout screenshot only when none was saved yet. */
export async function captureTimeoutShotIfMissing(
  options: Readonly<{ port: number; evidenceDir: string }>,
): Promise<SavedScreenshotResult | undefined> {
  const current = await readEvidenceReport(options.evidenceDir);
  if ((current?.screenshotBytes ?? 0) > 0) {
    return undefined;
  }
  return tryCaptureFallbackScreenshot({
    port: options.port,
    evidenceDir: options.evidenceDir,
  });
}

/** Attempts a bounded direct WebDriver screenshot capture on a live port. */
export async function tryCaptureFallbackScreenshot(
  options: Readonly<{
    port: number;
    evidenceDir: string;
    filename?: string;
    timeoutMs?: number;
  }>,
): Promise<SavedScreenshotResult> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_FALLBACK_TIMEOUT_MS;
  const filename = options.filename ?? DEFAULT_SCREENSHOT_FILENAME;
  const baseUrl = `http://127.0.0.1:${options.port}`;
  let sessionId: string | undefined;
  try {
    const opened = await _openFallbackSession({ baseUrl, timeoutMs });
    if (opened.sessionId === undefined) {
      return { screenshotBytes: 0, screenshotReason: opened.reason };
    }
    sessionId = opened.sessionId;
    return await _readSessionScreenshot({
      baseUrl,
      sessionId,
      evidenceDir: options.evidenceDir,
      filename,
      timeoutMs,
    });
  } catch (error: unknown) {
    const detail = error instanceof Error ? error.message : String(error);
    return {
      screenshotBytes: 0,
      screenshotReason: sanitizeDriverText(
        `Unable to capture fallback screenshot: ${detail}`,
      ),
    };
  } finally {
    if (sessionId !== undefined) {
      await _fetchJson({
        url: `${baseUrl}/session/${encodeURIComponent(sessionId)}`,
        method: "DELETE",
        timeoutMs: 800,
      }).catch(() => {
        return undefined;
      });
    }
  }
}
