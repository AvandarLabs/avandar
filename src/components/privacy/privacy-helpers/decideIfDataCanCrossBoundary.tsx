import { i18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { modals } from "@mantine/modals";
import { ConsentAuditEntryClient } from "@/clients/privacy/ConsentAuditEntryClient/ConsentAuditEntryClient";
import { ConsentModal } from "@/components/privacy/ConsentModal/ConsentModal";
import { detectBias } from "@/components/privacy/privacy-helpers/detectBias/detectBias";
import { detectPii } from "@/components/privacy/privacy-helpers/detectPii/detectPii";
import { PendingAcks } from "@/components/privacy/privacy-helpers/PendingAcks";
import { SessionSecret } from "@/components/privacy/privacy-helpers/SessionSecret";
import type { Workspace } from "$/models/Workspace/Workspace";
import type {
  ConsentDecision,
  ConsentModalMode,
} from "@/components/privacy/ConsentModal/ConsentModal";
import type { BiasHit } from "@/components/privacy/privacy-helpers/detectBias/detectBias";
import type { PiiDetectionResult } from "@/components/privacy/privacy-helpers/detectPii/detectPii";
import type { ReactNode } from "react";

/** Public type for cross boundary context. */
export type CrossBoundaryContext =
  | "discovery_clarification"
  | "generated_sql_assumptions"
  | "user_message_text"
  | "clarification_answer"
  | "dictionary_suggestions";

/** Public type for cross boundary request. */
export type CrossBoundaryRequest = {
  /**
   * For value-shaped requests, the actual values being sent. Required
   * for `discovery_clarification` and `clarification_answer`.
   */
  values?: readonly unknown[];

  /**
   * For text-shaped requests (the user's typed message), the raw text.
   * Required for `user_message_text` and `clarification_answer`.
   */
  text?: string;

  /** Optional source column name to inform PII detection. */
  sourceColumn?: string;

  /** The DuckDB SQL that produced `values`, if applicable. */
  sourceQuery?: string;

  context: CrossBoundaryContext;
  workspaceId: Workspace.Id;
  userId: string;
  threadId?: string;
  /**
   * When true, show the consent modal even if detectors are clean. Used
   * for assumed SQL filter values after the clarification cap.
   */
  explicitConsentRequired?: boolean;
  /**
   * Aborts when the send is no longer wanted, for example because the user
   * stopped the run that asked. The consent modal then closes and the
   * request resolves as cancelled.
   */
  signal?: AbortSignal;
};

/** Public type for approved payload. */
export type ApprovedPayload = {
  ackToken: string;
  /** Final values after any user edits. */
  values: readonly unknown[];
  /** Final text after any "use suggestion" rewrite. */
  text?: string;
  context: CrossBoundaryContext;
  detected: { pii: string[]; bias: string[] };
  acknowledgedAt: number;
};

/** Result returned by cross boundary. */
export type CrossBoundaryResult =
  | { approved: true; payload: ApprovedPayload }
  | { approved: false; reason: "cancelled" | "edited_to_empty" };

/**
 * Mint an HMAC-signed ack token covering `text`, and register it in the
 * pending-acks queue so the next outgoing chat request picks it up.
 * Value-shaped row-data consent uses the same ack queue once the caller
 * provides a concrete value payload to hash.
 */
async function _mintAckFor(
  req: CrossBoundaryRequest,
  text: string,
): Promise<string> {
  const payloadHash = await SessionSecret.hashTextPayload(text);
  const ackToken = await SessionSecret.issueAckToken({
    workspaceId: req.workspaceId,
    userId: req.userId,
    payloadHash,
  });
  if (text) {
    await PendingAcks.registerAck({ text, ackToken });
  }
  return ackToken;
}

function _chooseMode(args: {
  pii: PiiDetectionResult;
  biasHits: BiasHit[];
}): ConsentModalMode | undefined {
  const hasPii = args.pii.severity !== "clean";
  const hasBias = args.biasHits.length > 0;

  // Medical-strict tier wins regardless of other detections; the
  // typed-confirmation gate is the highest-friction modal we ship.
  if (args.pii.isMedical) {
    return "medical_strict";
  }
  // Composite: both PII and bias fired. The composite modal lets the
  // user satisfy both gates in one step (ack PII + decide on bias
  // suggestion or send-as-is).
  if (hasPii && hasBias) {
    return "composite";
  }
  if (hasPii) {
    return "pii_warning";
  }
  if (hasBias) {
    return "bias_nudge";
  }
  return undefined;
}

function _getModalTitle(mode: ConsentModalMode): string {
  switch (mode) {
    case "clean":
      return i18n._(msg`Send to AI?`);
    case "pii_warning":
      return i18n._(msg`Personal data detected`);
    case "medical_strict":
      return i18n._(msg`Health information detected`);
    case "composite":
      return i18n._(msg`Review before sending`);
    case "bias_nudge":
      return i18n._(msg`Consider rephrasing`);
  }
}

type OpenModalArgs = {
  mode: ConsentModalMode;
  pii: PiiDetectionResult;
  biasHits: BiasHit[];
  userText: string | undefined;
  sampleValues: readonly unknown[] | undefined;
  totalCount: number | undefined;
  columnName: string | undefined;
  signal: AbortSignal | undefined;
};

function _renderConsentModal(
  args: Readonly<OpenModalArgs>,
  onClose: (decision: ConsentDecision) => void,
): ReactNode {
  return (
    <ConsentModal
      mode={args.mode}
      title={_getModalTitle(args.mode)}
      pii={args.pii}
      bias={args.biasHits}
      userText={args.userText}
      sampleValues={args.sampleValues}
      totalCount={args.totalCount}
      columnName={args.columnName}
      onClose={onClose}
    />
  );
}

function _openModal(args: Readonly<OpenModalArgs>): Promise<ConsentDecision> {
  const { signal } = args;
  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve({ action: "cancel" });
      return;
    }
    let settled = false;
    const settle = (decision: ConsentDecision): void => {
      if (settled) {
        return;
      }
      settled = true;
      signal?.removeEventListener("abort", cancel);
      modals.close(modalId);
      resolve(decision);
    };
    const cancel = (): void => {
      settle({ action: "cancel" });
    };

    const modalId = modals.open({
      title: _getModalTitle(args.mode),
      size: "md",
      onClose: cancel,
      children: _renderConsentModal(args, settle),
    });
    signal?.addEventListener("abort", cancel, { once: true });
  });
}

function _extractLabels(
  pii: PiiDetectionResult,
  biasHits: readonly BiasHit[],
): { pii: string[]; bias: string[] } {
  return {
    pii: pii.hits.map((hit) => {
      return hit.label;
    }),
    bias: biasHits.map((hit) => {
      return hit.label;
    }),
  };
}

async function _approveCleanSend(
  req: CrossBoundaryRequest,
): Promise<CrossBoundaryResult> {
  const ackToken = await _mintAckFor(req, req.text ?? "");
  await ConsentAuditEntryClient.recordConsentDecision({
    workspaceId: req.workspaceId,
    userId: req.userId,
    context: req.context,
    decision: "approved",
    mode: "clean",
    detectedPii: [],
    detectedBias: [],
    sourceColumn: req.sourceColumn,
    isMedical: false,
    typedConfirmationCorrect: undefined,
  });
  return {
    approved: true,
    payload: {
      ackToken,
      values: req.values ?? [],
      text: req.text,
      context: req.context,
      detected: { pii: [], bias: [] },
      acknowledgedAt: Date.now(),
    },
  };
}

async function _recordCancelledDecision(args: {
  req: CrossBoundaryRequest;
  mode: ConsentModalMode;
  isMedical: boolean;
  detected: { pii: string[]; bias: string[] };
}): Promise<CrossBoundaryResult> {
  const { req, mode, isMedical, detected } = args;
  await ConsentAuditEntryClient.recordConsentDecision({
    workspaceId: req.workspaceId,
    userId: req.userId,
    context: req.context,
    decision: "cancelled",
    mode,
    detectedPii: detected.pii,
    detectedBias: detected.bias,
    sourceColumn: req.sourceColumn,
    isMedical,
    typedConfirmationCorrect: mode === "medical_strict" ? false : undefined,
  });
  return { approved: false, reason: "cancelled" };
}

type FinalizeDecisionArgs = {
  req: CrossBoundaryRequest;
  mode: ConsentModalMode;
  pii: PiiDetectionResult;
  biasHits: readonly BiasHit[];
  decision: ConsentDecision;
};

async function _recordAndFinalizeModalDecision(
  args: FinalizeDecisionArgs,
): Promise<CrossBoundaryResult> {
  const { req, mode, pii, biasHits, decision } = args;
  const detected = _extractLabels(pii, biasHits);

  if (decision.action === "cancel") {
    return _recordCancelledDecision({
      req,
      mode,
      isMedical: pii.isMedical,
      detected,
    });
  }

  // When the user picked "Use suggestion" on a bias nudge, swap the
  // suggestion into the outgoing text. The ack token must cover the
  // FINAL text the model will see, so we hash post-swap.
  const finalText =
    decision.useSuggestion && biasHits[0]?.suggestion
      ? biasHits[0].suggestion
      : req.text;
  const ackToken = await _mintAckFor(req, finalText ?? "");

  await ConsentAuditEntryClient.recordConsentDecision({
    workspaceId: req.workspaceId,
    userId: req.userId,
    context: req.context,
    decision: decision.useSuggestion ? "used_suggestion" : "approved",
    mode,
    detectedPii: detected.pii,
    detectedBias: detected.bias,
    sourceColumn: req.sourceColumn,
    isMedical: pii.isMedical,
    typedConfirmationCorrect: mode === "medical_strict" ? true : undefined,
  });
  return {
    approved: true,
    payload: {
      ackToken,
      values: req.values ?? [],
      text: finalText,
      context: req.context,
      detected,
      acknowledgedAt: Date.now(),
    },
  };
}

/**
 * The privacy chokepoint for anything leaving the browser for the LLM. Avandar
 * keeps row-level data in DuckDB on the client; the boundary is browser to
 * model/API, and `decideIfDataCanCrossBoundary` is the only supported way to
 * move user-typed text or concrete cell values across it (chat messages,
 * clarification answers,
 * discovery dropdown picks, assumed SQL literals). It runs the local PII + bias
 * detectors, opens `ConsentModal` when approval is needed, and on approval
 * mints
 * an HMAC ack token queued in `PendingAcks` for `useAvandarChatRuntime` to
 * attach to the next chat POST (which the edge function verifies, else returns
 * `UNAPPROVED_DATA_TRANSFER`). Resolves with an approved payload or a rejection
 * reason.
 */
export async function decideIfDataCanCrossBoundary(
  req: CrossBoundaryRequest,
): Promise<CrossBoundaryResult> {
  const pii: PiiDetectionResult = detectPii({
    columnName: req.sourceColumn,
    values: req.values,
  });
  const biasInput =
    typeof req.text === "string" && req.text.trim().length > 0
      ? req.text
      : undefined;
  const biasHits: BiasHit[] = biasInput ? detectBias(biasInput).hits : [];
  let mode = _chooseMode({ pii, biasHits });
  const hasPayload =
    biasInput !== undefined ||
    (req.values !== undefined && req.values.length > 0);
  if (mode === undefined && req.explicitConsentRequired && hasPayload) {
    mode = "clean";
  }

  // Clean send when there is nothing to flag.
  if (mode === undefined) {
    return _approveCleanSend(req);
  }

  const decision = await _openModal({
    mode,
    pii,
    biasHits,
    userText: req.text,
    sampleValues: req.values,
    totalCount: req.values?.length,
    columnName: req.sourceColumn,
    signal: req.signal,
  });
  return _recordAndFinalizeModalDecision({
    req,
    mode,
    pii,
    biasHits,
    decision,
  });
}
