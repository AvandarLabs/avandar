import { match } from "ts-pattern";
import { createDashboardToolReply } from "@/lib/agent/dataAgent/createDataAgentTools/createDashboardToolReply";
import type { ChatGeneratedDashboardBlock } from "$/types/chat.types";
import type { DashboardToolResult } from "@/lib/agent/dataAgent/createDataAgentTools/createDashboardToolReply";
import type { QueryToolContext } from "@/lib/agent/dataAgent/createDataAgentTools/runQueryTool";
import type { DataAgentDashboardBlockOutcome } from "@/lib/agent/dataAgent/DataAgentHost";

/**
 * What the model reads once a block is placed. A chart adds the shape of
 * its result, so a chart with no rows reads as "0 rows".
 */
function _describePlacement({
  kind,
  fallback,
  shape,
}: Readonly<{
  kind: "added_to_editor" | "card_shown";
  fallback?: boolean;
  shape: string | undefined;
}>): string {
  const placement =
    kind === "added_to_editor"
      ? fallback
        ? "Could not find that anchor, so the block was appended at the bottom of the open dashboard (unsaved)."
        : "Added to the open dashboard (unsaved)."
      : "The card is on the user's screen. Nothing changes until they confirm.";
  return shape ? `${placement} The chart has ${shape}.` : placement;
}

type NonAppliedOutcome = Exclude<
  DataAgentDashboardBlockOutcome,
  { kind: "added_to_editor" | "card_shown" }
>;

type FailedOutcome = Extract<
  DataAgentDashboardBlockOutcome,
  { kind: "map_unavailable" | "network_error" | "stale" }
>;

const FAILED_OUTCOME_TEXT: Record<FailedOutcome["kind"], string> = {
  stale: "The dashboard view changed before the edit could be applied.",
  network_error:
    "Could not verify map or dashboard access right now due to a connection error. Tell the user to check their connection and try again.",
  map_unavailable:
    "That map is no longer available in this workspace. Tell the user.",
};

/**
 * The reply for an edit the model must not retry in this answer. Used for an
 * edit that just failed, and for a later one in the same answer.
 */
export function createFailedEditReply(
  kind: FailedOutcome["kind"],
): DashboardToolResult {
  return createDashboardToolReply({
    text: FAILED_OUTCOME_TEXT[kind],
    outcome: kind,
    flags:
      kind === "stale"
        ? { terminate: true }
        : { isError: true, terminate: true },
  });
}

type ToToolResultOptions = {
  outcome: DataAgentDashboardBlockOutcome;
  params: Readonly<{ dashboard: string; summary: string }>;
  blockKind: ChatGeneratedDashboardBlock["kind"];
  context: QueryToolContext;
  shape?: string;
};

/**
 * Records in the run state why the edit failed, so the answer ends and the
 * browser can tell the user what happened.
 */
function _toFailedToolResult(options: {
  outcome: FailedOutcome;
  blockKind: ChatGeneratedDashboardBlock["kind"];
  state: QueryToolContext["state"];
}): DashboardToolResult {
  const { outcome, blockKind, state } = options;
  state.shouldEndRun = true;
  match(outcome)
    .with({ kind: "stale" }, (stale) => {
      state.isStaleRun = true;
      state.hasTerminatedTurn = true;
      state.dashboardAction = { kind: "insert", outcome: stale };
    })
    .with({ kind: "network_error" }, () => {
      if (blockKind === "Map") {
        state.mapNetworkError = true;
      }
    })
    .with({ kind: "map_unavailable" }, () => {
      state.mapUnavailable = true;
    })
    .exhaustive();
  return createFailedEditReply(outcome.kind);
}

/** Records the placed block, which ends the answer. */
function _toPlacedToolResult(
  options: Readonly<
    Omit<ToToolResultOptions, "outcome"> & {
      outcome: Exclude<DataAgentDashboardBlockOutcome, NonAppliedOutcome>;
    }
  >,
): DashboardToolResult {
  const { outcome, params, blockKind, context, shape } = options;
  const { state } = context;
  state.shouldEndRun = true;
  state.hasTerminatedTurn = true;
  state.dashboardAction = { kind: "insert", outcome };
  state.dashboardBlock =
    blockKind === "Map"
      ? { summary: "", mapPlacement: outcome.kind }
      : { summary: params.summary };
  return createDashboardToolReply({
    text: _describePlacement({
      kind: outcome.kind,
      fallback: outcome.kind === "added_to_editor" && outcome.fallback,
      shape,
    }),
    outcome: outcome.kind,
    flags: { terminate: true },
  });
}

/** What the model reads when it may try again or must ask the user. */
function _toRecoverableToolResult(options: {
  outcome: Exclude<NonAppliedOutcome, FailedOutcome | { kind: "unchanged" }>;
  dashboard: string;
}): DashboardToolResult {
  const { outcome, dashboard } = options;
  const textByKind: Record<typeof outcome.kind, string> = {
    open_dashboard:
      "Ask the user to open that dashboard first to place a block relative to its content.",
    no_current:
      "No dashboard is on this page. Ask the user which dashboard they mean.",
    not_found: `No dashboard named "${dashboard}" that the user can edit. Tell the user, and ask which dashboard they mean.`,
    unavailable:
      "That dashboard is currently unavailable to edit. Tell the user.",
    invalid: "The dashboard edit contained invalid or unresolved values.",
  };
  return createDashboardToolReply({
    text: textByKind[outcome.kind],
    outcome: outcome.kind,
    flags: outcome.kind === "invalid" ? { isError: true } : {},
  });
}

/**
 * What the model reads once the host has placed the block, or could not. It
 * also records the outcome in the run state. Called by the tool that adds
 * dashboard blocks.
 */
export function makeToolResultFromBlockOutcome({
  outcome,
  params,
  blockKind,
  context,
  shape,
}: Readonly<ToToolResultOptions>): DashboardToolResult {
  return match(outcome)
    .with({ kind: "added_to_editor" }, { kind: "card_shown" }, (placed) => {
      return _toPlacedToolResult({
        outcome: placed,
        params,
        blockKind,
        context,
        shape,
      });
    })
    .with({ kind: "unchanged" }, (unchanged) => {
      context.state.hasTerminatedTurn = true;
      context.state.dashboardAction = { kind: "insert", outcome: unchanged };
      return createDashboardToolReply({
        text: "That block is already on the dashboard.",
        outcome: unchanged.kind,
        flags: { terminate: true },
      });
    })
    .with(
      { kind: "map_unavailable" },
      { kind: "network_error" },
      { kind: "stale" },
      (failed) => {
        return _toFailedToolResult({
          outcome: failed,
          blockKind,
          state: context.state,
        });
      },
    )
    .otherwise((recoverable) => {
      return _toRecoverableToolResult({
        outcome: recoverable,
        dashboard: params.dashboard,
      });
    });
}
