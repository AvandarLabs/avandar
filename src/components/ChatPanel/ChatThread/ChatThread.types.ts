import type { ThreadMessageLike } from "@assistant-ui/react";

/**
 * What the transcript's rules read from a live thread message, such as
 * whether a reply is hidden or what its opening words are.
 */
export type TranscriptMessage = Readonly<{
  role: ThreadMessageLike["role"];
  content: Exclude<ThreadMessageLike["content"], string>;
  metadata?: Readonly<{ custom?: Record<string, unknown> }>;
  status?: Readonly<{ type: string }>;
}>;
