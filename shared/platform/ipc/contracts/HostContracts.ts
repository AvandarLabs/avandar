import { z } from "zod";
import { defineIpcContract } from "$/platform/ipc/contracts/defineIpcContract.ts";
import type { IpcContract } from "$/platform/ipc/contracts/defineIpcContract.ts";

/** Native desktop subsystem whose startup readiness is reported to the UI. */
export type Part = "session" | "database" | "query";

/** Lifecycle state reported for a native desktop subsystem. */
export type PartState = "starting" | "ready" | "failed" | "inactive";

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
export type CloseReason = "window" | "quit" | "restart" | "update";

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

/** Discriminator tag identifying a validated host event payload kind. */
export type HostEventKind = "parts" | "close" | "menu";

/** Ordered event emitted from the desktop host to the main window. */
export type HostEvent =
  | { seq: number; kind: "parts"; payload: HostPartsPayload }
  | { seq: number; kind: "close"; payload: HostClosePayload }
  | { seq: number; kind: "menu"; payload: HostMenuPayload };

/** Safe scalar value allowed inside a `HostError` details map. */
export type HostErrorDetailValue = number | boolean;

/** Machine-readable error code returned across the desktop host boundary. */
export type HostErrorCode =
  | "unauthorized_origin"
  | "unauthorized_webview"
  | "subframe_denied"
  | "unknown_operation"
  | "invalid_payload"
  | "payload_too_large"
  | "part_not_retryable"
  | "close_reply_unknown"
  | "internal_error";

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

const MAX_SAFE_INTEGER = 9_007_199_254_740_991;
const MAX_PAYLOAD_BYTES = 16_384;
const MAX_MENU_LABEL_LENGTH = 128;
const MAX_ERROR_DETAIL_ENTRIES = 8;
const MAX_ERROR_DETAIL_KEY_LENGTH = 32;
const ERROR_DETAIL_KEY_PATTERN = /^[a-z][a-z0-9_]{0,31}$/;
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

const NonNegativeSafeIntSchema = z.int().min(0).max(MAX_SAFE_INTEGER);
const PositiveSafeIntSchema = z.int().min(1).max(MAX_SAFE_INTEGER);

const PartSchema: z.ZodType<Part> = z.enum(["session", "database", "query"]);
const PartStateSchema: z.ZodType<PartState> = z.enum([
  "starting",
  "ready",
  "failed",
  "inactive",
]);

const HostErrorCodeSchema: z.ZodType<HostErrorCode> = z.enum([
  "unauthorized_origin",
  "unauthorized_webview",
  "subframe_denied",
  "unknown_operation",
  "invalid_payload",
  "payload_too_large",
  "part_not_retryable",
  "close_reply_unknown",
  "internal_error",
]);

const HostErrorDetailValueSchema: z.ZodType<HostErrorDetailValue> = z.union([
  z.number().finite().min(-MAX_SAFE_INTEGER).max(MAX_SAFE_INTEGER),
  z.boolean(),
]);

const HostErrorDetailsSchema = z
  .record(
    z.string().regex(ERROR_DETAIL_KEY_PATTERN),
    HostErrorDetailValueSchema,
  )
  .refine(
    (details) => {
      return Object.keys(details).length <= MAX_ERROR_DETAIL_ENTRIES;
    },
    { message: "Host error details exceed entry budget" },
  );

const HostErrorSchema: z.ZodType<HostError> = z.strictObject({
  code: HostErrorCodeSchema,
  retryable: z.boolean(),
  details: HostErrorDetailsSchema,
});

const HostPartErrorsSchema: z.ZodType<HostPartErrors> = z.strictObject({
  session: HostErrorSchema.optional(),
  database: HostErrorSchema.optional(),
  query: HostErrorSchema.optional(),
});

const ALL_PARTS: readonly Part[] = ["session", "database", "query"];

function _arePartErrorsConsistentWithParts(options: {
  parts: HostParts;
  partErrors?: HostPartErrors;
}): boolean {
  const { parts, partErrors } = options;
  if (!partErrors) {
    return true;
  }
  return ALL_PARTS.every((part) => {
    return partErrors[part] === undefined || parts[part] === "failed";
  });
}

const HostPartsSchema: z.ZodType<HostParts> = z.strictObject({
  session: PartStateSchema,
  database: PartStateSchema,
  query: PartStateSchema,
});

const HostSnapshotSchema: z.ZodType<HostSnapshot> = z
  .strictObject({
    seq: NonNegativeSafeIntSchema,
    platform: z.literal("desktop"),
    parts: HostPartsSchema,
    partErrors: HostPartErrorsSchema.optional(),
  })
  .refine(
    (snapshot) => {
      return _arePartErrorsConsistentWithParts({
        parts: snapshot.parts,
        partErrors: snapshot.partErrors,
      });
    },
    { message: "Host partErrors entries require matching failed parts" },
  );

const HostPartsPayloadSchema: z.ZodType<HostPartsPayload> = z
  .strictObject({
    session: PartStateSchema,
    database: PartStateSchema,
    query: PartStateSchema,
    partErrors: HostPartErrorsSchema.optional(),
  })
  .refine(
    (payload) => {
      return _arePartErrorsConsistentWithParts({
        parts: payload,
        partErrors: payload.partErrors,
      });
    },
    { message: "Host partErrors entries require matching failed parts" },
  );

const CloseReasonSchema: z.ZodType<CloseReason> = z.enum([
  "window",
  "quit",
  "restart",
  "update",
]);

const MenuActionSchema: z.ZodType<MenuAction> = z.enum(["about"]);

const MenuLabelSchema = z.string().refine(
  (label) => {
    const hasControlChar = Array.from(label).some((character) => {
      const codePoint = character.codePointAt(0);
      return (
        codePoint !== undefined && (codePoint < 0x20 || codePoint === 0x7f)
      );
    });
    return (
      label.trim().length > 0 &&
      Array.from(label).length <= MAX_MENU_LABEL_LENGTH &&
      !hasControlChar
    );
  },
  { message: "Menu label must be non-empty, bounded, and control-free" },
);

const MenuLabelsSchema: z.ZodType<MenuLabels> = z.strictObject({
  app: MenuLabelSchema,
  file: MenuLabelSchema,
  edit: MenuLabelSchema,
  window: MenuLabelSchema,
  help: MenuLabelSchema,
  about: MenuLabelSchema,
  close: MenuLabelSchema,
  quit: MenuLabelSchema,
  undo: MenuLabelSchema,
  redo: MenuLabelSchema,
  cut: MenuLabelSchema,
  copy: MenuLabelSchema,
  paste: MenuLabelSchema,
  selectAll: MenuLabelSchema,
  minimize: MenuLabelSchema,
  zoom: MenuLabelSchema,
});

const HostEventSchema: z.ZodType<HostEvent> = z.discriminatedUnion("kind", [
  z.strictObject({
    seq: PositiveSafeIntSchema,
    kind: z.literal("parts"),
    payload: HostPartsPayloadSchema,
  }),
  z.strictObject({
    seq: PositiveSafeIntSchema,
    kind: z.literal("close"),
    payload: z.strictObject({
      id: PositiveSafeIntSchema,
      reason: CloseReasonSchema,
    }),
  }),
  z.strictObject({
    seq: PositiveSafeIntSchema,
    kind: z.literal("menu"),
    payload: z.strictObject({
      action: MenuActionSchema,
    }),
  }),
]);

const HostSnapshotRequestSchema: z.ZodType<HostSnapshotRequest> =
  z.strictObject({});

const HostRetryRequestSchema: z.ZodType<HostRetryRequest> = z.strictObject({
  part: PartSchema,
});

const HostSetMenuRequestSchema: z.ZodType<HostSetMenuRequest> = z.strictObject({
  labels: MenuLabelsSchema,
});

const HostCloseReplyRequestSchema: z.ZodType<HostCloseReplyRequest> =
  z.strictObject({
    id: PositiveSafeIntSchema,
    allow: z.boolean(),
  });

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

function _defineValidatedContract<TRequest, TResponse>(options: {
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
 * Typed IPC contracts for the desktop host boundary. Consumed by desktop boot
 * and window lifecycle callers to validate requests, responses, ordered
 * events, and structured host errors against the shared wire schema.
 */
export const HostContracts = {
  /** Event channel name used for ordered host-to-window events. */
  EVENT_CHANNEL: "host:event",

  /** Wire validation limits shared between TypeScript and Rust. */
  LIMITS: {
    MAX_SAFE_INTEGER,
    MAX_PAYLOAD_BYTES,
    MAX_MENU_LABEL_LENGTH,
    MAX_ERROR_DETAIL_ENTRIES,
    MAX_ERROR_DETAIL_KEY_LENGTH,
  },

  /** Reads the current ordered host readiness snapshot. */
  snapshot: _defineValidatedContract<HostSnapshotRequest, HostSnapshot>({
    name: "host_snapshot",
    requestSchema: HostSnapshotRequestSchema,
    parseResponse: (raw: unknown): HostSnapshot => {
      return _parseWithSchema({ schema: HostSnapshotSchema, raw });
    },
  }),

  /** Requests a retry for one failed native subsystem. */
  retry: _defineValidatedContract<HostRetryRequest, undefined>({
    name: "host_retry",
    requestSchema: HostRetryRequestSchema,
    parseResponse: _parseVoidAck,
  }),

  /** Sends localized menu labels to the native desktop host. */
  setMenu: _defineValidatedContract<HostSetMenuRequest, undefined>({
    name: "host_set_menu",
    requestSchema: HostSetMenuRequestSchema,
    parseResponse: _parseVoidAck,
  }),

  /** Answers a pending close confirmation request by numeric id. */
  closeReply: _defineValidatedContract<HostCloseReplyRequest, undefined>({
    name: "host_close_reply",
    requestSchema: HostCloseReplyRequestSchema,
    parseResponse: _parseVoidAck,
  }),

  /** Parses and validates a host snapshot received across IPC. */
  parseSnapshot: (raw: unknown): HostSnapshot => {
    return _parseWithSchema({ schema: HostSnapshotSchema, raw });
  },

  /** Parses and validates an ordered host event received across IPC. */
  parseEvent: (raw: unknown): HostEvent => {
    return _parseWithSchema({ schema: HostEventSchema, raw });
  },

  /** Parses and validates a structured host error received across IPC. */
  parseError: (raw: unknown): HostError => {
    return _parseWithSchema({ schema: HostErrorSchema, raw });
  },

  /**
   * Decides whether an incoming host event applies immediately, is a duplicate
   * to ignore, or indicates a sequence gap requiring a fresh snapshot first.
   */
  getSequenceAction: (
    options: Readonly<{ lastSeq: number; incomingSeq: number }>,
  ): HostSequenceAction => {
    const { lastSeq, incomingSeq } = options;
    if (incomingSeq <= lastSeq) {
      return "ignore";
    }
    if (incomingSeq === lastSeq + 1) {
      return "apply";
    }
    return "resnapshot";
  },
} as const;
