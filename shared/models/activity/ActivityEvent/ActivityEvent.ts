/* oxlint-disable typescript/no-namespace */
import type {
  ActivityEventId,
  ActivityEventKind,
  ActivityEventModel,
  ActivityEventPayload,
  ActivityEventSource,
} from "$/models/activity/ActivityEvent/ActivityEvent.types.ts";

export { ActivityEventParsers } from "$/models/activity/ActivityEvent/ActivityEventParsers.ts";

/** One entry in a case's append-only activity log. */
export namespace ActivityEvent {
  /** Public type for t. */
  export type T<K extends keyof ActivityEventModel = "Read"> =
    ActivityEventModel[K];
  /** Public type for ID. */
  export type Id = ActivityEventId;
  /** Public type for kind. */
  export type Kind = ActivityEventKind;
  /** Public type for source. */
  export type Source = ActivityEventSource;
  /** Public type for payload. */
  export type Payload = ActivityEventPayload;
}
