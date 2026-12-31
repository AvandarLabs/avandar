/**
 * Auxiliary chat types not yet promoted to dedicated models under
 * `shared/models/chat/`. These cover clarifications, dashboard-block
 * generation, retry context, voice hints, session secrets, and consent acks.
 *
 * Shared by both the frontend (`src/`) and the edge function
 * (`supabase/functions/chat/`). The frontend imports through the `$/` alias
 * and the edge function through Deno's path alias of the same name.
 */

import type { ConceptAttribute } from "$/models/ontology/ConceptAttribute/ConceptAttribute.ts";
import type { Expect, IsEqual } from "@avandar/utils";

/** Public type for chat dashboard viz type. */
export type ChatDashboardVizType =
  | "table"
  | "bar"
  | "line"
  | "area"
  | "scatter"
  | "pie";

/** Public type for chat dashboard block align. */
export type ChatDashboardBlockAlign = "left" | "center" | "right";

/** Public type for chat dashboard heading level. */
export type ChatDashboardHeadingLevel = 1 | 2 | 3 | 4;

/** Public type for chat dashboard callout tone. */
export type ChatDashboardCalloutTone = "info" | "warning" | "neutral";

/** Public type for chat dashboard list type. */
export type ChatDashboardListType = "ordered" | "unordered";

/** Public type for chat dashboard table delimiter. */
export type ChatDashboardTableDelimiter = "comma" | "tab" | "pipe";

/**
 * Optional top-level placement for a chat-generated dashboard block.
 * Relative anchors carry turn-local `bN` tokens resolved on the device.
 */
export type ChatDashboardPosition =
  | "top"
  | "bottom"
  | { readonly before: string }
  | { readonly after: string };

/**
 * A P-block the LLM produced for the dashboard editor. The client converts
 * this to a Puck content item before inserting it into the dashboard.
 */
export type ChatGeneratedDashboardBlock = (
  | {
      kind: "DataViz";
      prompt: string;
      sql: string;
      vizType: ChatDashboardVizType;
    }
  | {
      kind: "HeadingBlock";
      text: string;
      level?: ChatDashboardHeadingLevel;
      align?: ChatDashboardBlockAlign;
    }
  | {
      kind: "ParagraphBlock";
      text: string;
      align?: ChatDashboardBlockAlign;
    }
  | {
      kind: "QuoteBlock";
      quote: string;
      cite?: string;
    }
  | { kind: "DividerBlock" }
  | {
      kind: "CalloutBlock";
      title: string;
      body: string;
      tone?: ChatDashboardCalloutTone;
    }
  | {
      kind: "ListBlock";
      items: string[];
      listType?: ChatDashboardListType;
    }
  | {
      kind: "CodeBlock";
      code: string;
      language?: string;
    }
  | {
      kind: "TableBlock";
      data: string;
      delimiter?: ChatDashboardTableDelimiter;
      hasHeader?: boolean;
    }
  | {
      kind: "Card";
      title: string;
    }
  | {
      kind: "Map";
      mapId: string;
    }
) & {
  position?: ChatDashboardPosition;
};

/**
 * The shape of a clarification request the LLM may emit instead of, or
 * before, generating SQL.
 */
export type ChatClarifyResponseShape =
  | { kind: "free_text"; placeholder?: string }
  | {
      kind: "fixed_options";
      options: string[];
      /**
       * What the screen shows for each option, in the same order. The
       * option itself is what an answer posts. Absent when every option
       * shows as it is.
       */
      optionLabels?: string[];
      multi: boolean;
    }
  /**
   * Discovery clarifications. The LLM emits a DuckDB SELECT
   * (typically a `SELECT DISTINCT col FROM ...`) whose result populates a
   * dropdown in the follow-up question. The query is run client-side in
   * DuckDB-WASM; its result is NOT rendered on the canvas. The user's
   * selection routes through `decideIfDataCanCrossBoundary` with context
   * `discovery_clarification` before crossing the LLM boundary again.
   */
  | {
      kind: "discovery";
      query: string;
      column: string;
      multi: boolean;
      /** Prompt-derived values to test against local discovery results. */
      candidateValues: string[];
      /**
       * For a multi-value discovery, one group per value the user named, each
       * listing that value's prompt-derived stored forms. When every group
       * matches exactly one stored value, the client answers on its own.
       */
      candidateGroups?: string[][];
    };

/**
 * Which value a dataset-column attribute keeps when the grain of the dataset
 * yields several rows per case. Mirrors the
 * `attribute_mappings__value_picker_rule_type` database enum.
 */
export type ChatCaseValuePickerRuleType =
  | "most_frequent"
  | "first"
  | "sum"
  | "avg"
  | "count"
  | "max"
  | "min";

/**
 * How many values a chat-drafted field keeps for one case: `single` reduces
 * the dataset's rows with a value picker, `list` keeps every value, and
 * `bucketed_list` keeps one picked value per period of a date column.
 * Mirrors `ConceptAttribute.ValueShape`.
 */
export type ChatCaseValueShape = "single" | "list" | "bucketed_list";

/**
 * The period a per-period attribute keeps one value for. Mirrors
 * `ConceptAttribute.BucketGrain`.
 */
export type ChatCaseBucketGrain = "day" | "week" | "month" | "quarter" | "year";

/** Do not remove these tests! */
// oxlint-disable-next-line typescript/ban-ts-comment
// @ts-ignore Type tests - this variable is intentionally not used
type ChatCaseBucketGrainTests = [
  Expect<IsEqual<ChatCaseBucketGrain, ConceptAttribute.BucketGrain>>,
];

/** One attribute the case-manager model wants stored on a new concept. */
export type ChatCreatedCaseAttribute =
  | {
      name: string;
      description?: string;
      kind: "dataset_column";
      datasetId: string;
      columnId: string;
      isLabel?: boolean;
      /** Absent means `single`. A join key or the label is always `single`. */
      valueShape?: ChatCaseValueShape;
      /**
       * Absent for a list, and whenever chat named none. The default rule then
       * applies.
       */
      valuePickerRuleType?: ChatCaseValuePickerRuleType;
      /** The period, exactly when `valueShape` is `"bucketed_list"`. */
      bucketGrain?: ChatCaseBucketGrain;
      /** The date column, exactly when `valueShape` is `"bucketed_list"`. */
      bucketColumnId?: string;
    }
  | {
      name: string;
      description?: string;
      kind: "manual_entry";
    };

/**
 * One dataset contributing to a case type, and the column carrying its entity
 * key.
 *
 * Every contributing dataset needs an entry: the concept's spine is the union
 * of these columns' values, and each attribute is read by matching its own
 * dataset's key column against that spine. A dataset that contributes a column
 * without an entry here makes the concept unqueryable.
 */
export type ChatCaseSourceDataset = {
  datasetId: string;
  primaryKeyColumnId: string;
};

/**
 * One status a chat-drafted case type starts with. `color` is always a palette
 * hex: the edge function fills one when the model leaves it out.
 */
export type ChatCaseStatus = {
  name: string;
  /** One sentence telling the people working the cases what it means. */
  description: string;
  color: string;
};

/**
 * A case type the model asked the client to persist. Attribute values are
 * later read through the Query mediator; source file type does not matter.
 *
 * `identities` holds one entry per contributing dataset, so a case type can be
 * assembled from columns spread across several datasets rather than being
 * confined to one.
 */
export type ChatCreatedCaseType = {
  name: string;
  description?: string;
  allowManualCreation: boolean;
  identities: ChatCaseSourceDataset[];
  attributes: ChatCreatedCaseAttribute[];
  /**
   * The case type's statuses, in order. Absent when chat proposed none, in
   * which case the client starts the case type with its default set.
   */
  statuses?: ChatCaseStatus[];
  /** The status a new case starts in, naming one of `statuses`. */
  defaultStatusName?: string;
};

/**
 * One dataset column the model proposes mapping onto a draft case type.
 * `isIncluded` drives the checkbox preselection in the draft card, so the
 * model can offer columns it thinks are marginal without forcing them in.
 */
export type ChatProposedCaseAttribute = {
  /** The contributing dataset this column belongs to. */
  datasetId: string;
  columnId: string;
  /** Attribute name, defaulted from the column name and user-editable. */
  name: string;
  description?: string;
  isIncluded: boolean;
  /** Whether the field keeps one value, every value, or one per period. */
  valueShape: ChatCaseValueShape;
  /**
   * The period this attribute keeps one value for. Present when
   * `valueShape` is `"bucketed_list"`, and only then.
   */
  bucketGrain?: ChatCaseBucketGrain;
  /**
   * The date or timestamp column of `datasetId` that places each row in a
   * period. Present when `valueShape` is `"bucketed_list"`, and only then,
   * except in a card whose dataset has no date column, which refuses to
   * create it.
   */
  bucketColumnId?: string;
  /**
   * The rule that picks one value. Kept for a list too, so the card can
   * switch the field back to one value without asking for a rule.
   */
  valuePickerRuleType: ChatCaseValuePickerRuleType;
};

/** A manual-entry attribute the model proposes on a draft case type. */
export type ChatProposedManualEntryAttribute = {
  name: string;
  description?: string;
  isIncluded: boolean;
};

/**
 * A fully prefilled case-type draft the model produced via `proposeCaseType`.
 * The client renders it as an editable card so the user tweaks the prefills
 * instead of answering one question per field. Nothing is persisted until the
 * user confirms the card, at which point the edited draft is converted to a
 * `ChatCreatedCaseType` and inserted through the concept creator path.
 */
export type ChatProposedCaseType = {
  name: string;
  description?: string;
  allowManualCreation: boolean;
  /**
   * Every dataset the draft pulls columns from, each with the column holding
   * its join key. More than one entry is the normal case: the point of a case
   * type is to assemble one record from pieces of several datasets.
   */
  sourceDatasets: ChatCaseSourceDataset[];
  /**
   * Column whose value labels each case in the UI. When set it should name one
   * of `attributes`; the client falls back to a join key when it does not.
   */
  labelColumnId?: string;
  attributes: ChatProposedCaseAttribute[];
  manualEntryAttributes: ChatProposedManualEntryAttribute[];
  /**
   * The case type's statuses, in order. Absent when chat proposed none, in
   * which case the client starts the case type with its default set.
   */
  statuses?: ChatCaseStatus[];
  /** The status a new case starts in, naming one of `statuses`. */
  defaultStatusName?: string;
};

/** Public type for chat clarify request. */
export type ChatClarifyRequest = {
  /** ≤ 25 words, neutrally phrased. */
  question: string;
  /** Optional one-sentence "why I'm asking". */
  rationale?: string;
  responseShape: ChatClarifyResponseShape;
  /** Which clarification turn this is within the current analytic question. */
  turnNumber: 1 | 2 | 3;
};

/**
 * Sent on the next turn when the user clicks "Try Again" on a prior
 * assistant message. The backend uses these fields to inject a system
 * note telling the model NOT to repeat the same output. Only the field
 * that matches what the prior turn produced is set; the rest are
 * omitted.
 */
export type ChatRetryContext = {
  /** Plain-text assistant body from the prior turn, if any. */
  priorAssistantText?: string;
  /** SQL the prior turn emitted via `generateSql`, if any. */
  priorGeneratedSql?: string;
  /** Question the prior turn asked via `clarify`, if any. */
  priorClarificationQuestion?: string;
  /** Kind of dashboard block the prior turn appended, if any. */
  priorDashboardBlockKind?: string;
  /** Model-safe marker of the prior dashboard edit action and outcome. */
  priorDashboardAction?: string;
};

/**
 * Response shape for `GET /chat/:workspaceId/session-secret`. The
 * returned secret is base64-encoded; the client stores it in memory
 * (never localStorage) and uses it to HMAC-sign `ackToken`s via
 * `decideIfDataCanCrossBoundary`.
 */
export type ChatSessionSecretResponse = {
  /** Base64-encoded HMAC key. Treat as sensitive material in memory. */
  sessionSecret: string;
  issuedAt: number;
};

/**
 * Client-side proof that the user consented to send a specific
 * payload to the LLM. The backend verifies the HMAC + payload hash
 * before forwarding any flagged content. See
 * `supabase/functions/_shared/privacy/verifyAckToken.ts`.
 */
export type ConsentAck = {
  ackToken: string;
  /** What the token covers: used by the backend to look up the payload. */
  scope:
    | { kind: "message_index"; index: number }
    | { kind: "values"; sourceColumn?: string };
};
