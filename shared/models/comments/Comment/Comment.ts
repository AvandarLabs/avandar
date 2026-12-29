/* oxlint-disable typescript/no-namespace */
import type {
  CommentId,
  CommentModel,
} from "$/models/comments/Comment/Comment.types.ts";

export { CommentParsers } from "$/models/comments/Comment/CommentParsers.ts";

/** A comment on a case. */
export namespace Comment {
  /** Public type for t. */
  export type T<K extends keyof CommentModel = "Read"> = CommentModel[K];
  /** Public type for ID. */
  export type Id = CommentId;
}
