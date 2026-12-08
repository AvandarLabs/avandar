/* oxlint-disable typescript/no-namespace */
import type {
  CommentReactionId,
  CommentReactionKind,
  CommentReactionModel,
} from "$/models/comments/CommentReaction/CommentReaction.types.ts";

export { CommentReactionParsers } from "$/models/comments/CommentReaction/CommentReactionParsers.ts";

/** A member's reaction to a comment. */
export namespace CommentReaction {
  /** Public type for t. */
  export type T<K extends keyof CommentReactionModel = "Read"> =
    CommentReactionModel[K];
  /** Public type for ID. */
  export type Id = CommentReactionId;
  /** Public type for kind. */
  export type Kind = CommentReactionKind;
}
