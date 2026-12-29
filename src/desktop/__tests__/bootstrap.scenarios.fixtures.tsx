/**
 * Reusable scenario helpers for `bootstrap.test.tsx` covering rejecting
 * component retry props, rendered style nonces, and retry error redaction.
 */

import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { expect, vi } from "vitest";
import { DesktopAppFrame } from "../DesktopAppFrame";
import { getDesktopDiagnostics } from "../desktopDiagnostics";
import { DesktopHandshakeRecovery } from "../DesktopHandshakeRecovery";
import { DesktopStart } from "../DesktopStart";
import { expectNoVisibleErrorCodes } from "./bootstrap.copy.fixtures";
import {
  makeDeferred,
  makeHostSnapshot,
  makeRetryablePartError,
  makeSinglePartState,
} from "./bootstrap.fixtures";
import type {
  HostPartErrors,
  HostParts,
  Part,
} from "$/platform/ipc/contracts/HostContracts";
import type { Deferred, MockDesktopHost } from "./bootstrap.fixtures";

type EmitParts = (params: {
  seq: number;
  parts: HostParts;
  partErrors?: HostPartErrors;
}) => Promise<void>;

/** Exercises rejecting `retry` and `onRetry` props on desktop UI components. */
export async function triggerRejectingComponentRetries(): Promise<void> {
  const failingRetry = vi.fn(() => {
    return Promise.reject(new Error("prop_reject"));
  });
  const failedSnap = makeHostSnapshot({
    parts: makeSinglePartState({ part: "query", state: "failed" }),
    partErrors: { query: makeRetryablePartError() },
  });

  const startView = render(
    <DesktopAppFrame>
      <DesktopStart snapshot={failedSnap} retry={failingRetry} />
    </DesktopAppFrame>,
  );
  await waitFor(() => {
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
  });
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  startView.unmount();

  const recoveryView = render(
    <DesktopAppFrame>
      <DesktopHandshakeRecovery
        failureReason="temporary"
        canRetry
        onRetry={failingRetry}
      />
    </DesktopAppFrame>,
  );
  await waitFor(() => {
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
  });
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  recoveryView.unmount();
}

/** Asserts every rendered `<style>` beyond the placeholder carries `nonce`. */
export function expectAllRenderedStylesHaveNonce(expectedNonce: string): void {
  const renderedStyles = Array.from(document.querySelectorAll("style")).filter(
    (styleElement) => {
      return !styleElement.hasAttribute("data-ava-style-nonce");
    },
  );
  const hasMantineStyle = renderedStyles.some((styleElement) => {
    return styleElement.hasAttribute("data-mantine-styles");
  });
  expect(hasMantineStyle).toBe(true);
  renderedStyles.forEach((styleElement) => {
    expect(styleElement.getAttribute("nonce")).toBe(expectedNonce);
  });
}

async function _expectLateRetryRejectionDropped(options: {
  hostController: MockDesktopHost;
  lateRetry: Deferred<undefined>;
  emitParts: EmitParts;
}): Promise<void> {
  const { hostController, lateRetry, emitParts } = options;
  await emitParts({
    seq: 2,
    parts: makeSinglePartState({ part: "query", state: "failed" }),
    partErrors: {
      query: {
        code: "internal_error",
        retryable: true,
        details: { attempt: 2 },
      },
    },
  });
  fireEvent.click(await screen.findByRole("button", { name: "Retry" }));
  await waitFor(() => {
    expect(hostController.retried).toHaveLength(3);
  });
  await emitParts({
    seq: 3,
    parts: makeSinglePartState({ part: "query", state: "ready" }),
  });
  await waitFor(() => {
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
  await act(async () => {
    lateRetry.reject(new Error("late_failure"));
  });
  await emitParts({
    seq: 4,
    parts: makeSinglePartState({ part: "query", state: "failed" }),
  });
  await waitFor(() => {
    expect(getDesktopDiagnostics().parts.query).toBe("desktop_query_failed");
  });
  expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
}

async function _expectRawRetryErrorRedacted(): Promise<void> {
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  await waitFor(() => {
    expect(getDesktopDiagnostics().parts.query).toBe("retry_failed");
  });
  expectNoVisibleErrorCodes(screen.getByRole("alert"));
  expect(document.body.textContent).not.toContain("MARKER_RETRY_SECRET_99");
  expect(JSON.stringify(getDesktopDiagnostics())).not.toContain(
    "MARKER_RETRY_SECRET_99",
  );
}

async function _expectNonRetryableDowngrade(): Promise<void> {
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  await waitFor(() => {
    expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
  });
  expect(getDesktopDiagnostics().parts.query).toBe("part_not_retryable");
}

/** Verifies retry error redaction, non-retryable downgrade, and late drops. */
export async function expectRetryRedactionAndLateRejection(options: {
  hostController: MockDesktopHost;
  startWithFailure: (
    part: Part,
    opts?: { retryable?: boolean },
  ) => Promise<void>;
  emitParts: EmitParts;
}): Promise<void> {
  const { hostController, startWithFailure, emitParts } = options;
  const lateRetry = makeDeferred<undefined>();
  let mode: "raw" | "host" | "late" = "raw";
  hostController.setRetryHandler(async () => {
    if (mode === "raw") {
      throw new Error("MARKER_RETRY_SECRET_99");
    }
    if (mode === "host") {
      throw {
        code: "part_not_retryable",
        retryable: false,
        details: { is_failed: true },
      };
    }
    return await lateRetry.promise;
  });
  await startWithFailure("query", { retryable: true });
  await _expectRawRetryErrorRedacted();
  mode = "host";
  await _expectNonRetryableDowngrade();
  mode = "late";
  await _expectLateRetryRejectionDropped({
    hostController,
    lateRetry,
    emitParts,
  });
}
