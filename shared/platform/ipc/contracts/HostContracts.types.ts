/**
 * Wire types for the desktop host IPC boundary. `HostContracts` validates
 * payloads against these shapes and re-exports them to its callers.
 */

import type {
  CLOSE_REASONS,
  HOST_ERROR_CODES,
  HOST_EVENT_KINDS,
  PART_STATES,
  PARTS,
} from "$/platform/ipc/contracts/HostContracts.ts";
import type { SessionState } from "$/platform/ipc/contracts/SessionContracts/SessionContracts.ts";

/** Native desktop subsystem whose startup readiness is reported to the UI. */
export type Part = (typeof PARTS)[number];

/** Lifecycle state reported for a native desktop subsystem. */
export type PartState = (typeof PART_STATES)[number];

/** Readiness map for every native desktop subsystem. */
export type HostParts = Record<Part, PartState>;

/** Optional map of typed errors explaining why failed subsystems failed. */
export type HostPartErrors = Partial<Record<Part, HostError>>;

/** Ordered snapshot of desktop host readiness returned by `host_snapshot`. */
export type HostSnapshot = {
  seq: number;
  platform: "desktop";
  parts: HostParts;
  partErrors?: HostPartErrors;
};

/** Payload for a host `parts` readiness update event. */
export type HostPartsPayload = {
  session: PartState;
  database: PartState;
  query: PartState;
  partErrors?: HostPartErrors;
};

/** Trigger that caused the desktop host to ask before closing. */
export type CloseReason = (typeof CLOSE_REASONS)[number];

/** Native menu action forwarded from the desktop host to the renderer. */
export type MenuAction = "about";

/** Fixed localized labels applied to the native desktop menu bar. */
export type MenuLabels = {
  app: string;
  file: string;
  edit: string;
  window: string;
  help: string;
  about: string;
  close: string;
  quit: string;
  undo: string;
  redo: string;
  cut: string;
  copy: string;
  paste: string;
  selectAll: string;
  minimize: string;
  zoom: string;
};

/** Payload for a host-initiated close confirmation event. */
export type HostClosePayload = {
  id: number;
  reason: CloseReason;
};

/** Payload for a host-initiated menu action event. */
export type HostMenuPayload = {
  action: MenuAction;
};

/**
 * Payload for a host `session` event. The person is only in the session
 * snapshot, never in an event.
 */
export type HostSessionPayload = {
  state: SessionState;
};

/** Discriminator tag identifying a validated host event payload kind. */
export type HostEventKind = (typeof HOST_EVENT_KINDS)[number];

/** Ordered event emitted from the desktop host to the main window. */
export type HostEvent =
  | { seq: number; kind: "parts"; payload: HostPartsPayload }
  | { seq: number; kind: "close"; payload: HostClosePayload }
  | { seq: number; kind: "menu"; payload: HostMenuPayload }
  | { seq: number; kind: "session"; payload: HostSessionPayload };

/** Safe scalar value allowed inside a `HostError` details map. */
export type HostErrorDetailValue = number | boolean;

/**
 * Machine-readable desktop failure. Each storage, credential store and build
 * failure that a person resolves in its own way has its own code.
 */
export type HostErrorCode = (typeof HOST_ERROR_CODES)[number];

/** Structured host IPC error carrying only safe scalar metadata. */
export type HostError = {
  code: HostErrorCode;
  retryable: boolean;
  details: Record<string, HostErrorDetailValue>;
};

/** Sequence reconciliation outcome when comparing incoming event order. */
export type HostSequenceAction = "ignore" | "apply" | "resnapshot";

/** Empty request body for `host_snapshot`. */
export type HostSnapshotRequest = Record<string, never>;

/** Request body for `host_retry`. */
export type HostRetryRequest = {
  part: Part;
};

/** Request body for `host_set_menu`. */
export type HostSetMenuRequest = {
  labels: MenuLabels;
};

/** Request body for `host_close_reply`. */
export type HostCloseReplyRequest = {
  id: number;
  allow: boolean;
};
