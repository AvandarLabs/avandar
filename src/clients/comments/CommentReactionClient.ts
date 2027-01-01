import { CommentReactionParsers } from "$/models/comments/CommentReaction/CommentReaction";
import { createRdbCrudClient } from "$/RdbCrudClient/createRdbCrudClient";
import { createUsableServiceClient } from "@/utils/createUsableServiceClient";

/**
 * CRUD for comment reactions. A member has at most one reaction to a comment,
 * so setting one starts with a read: `update` the reaction they already have,
 * or `insert` their first one. Clearing it is a `delete`.
 */
export const CommentReactionClient = createUsableServiceClient(
  createRdbCrudClient({
    modelName: "CommentReaction",
    tableName: "comment_reactions",
    dbTablePrimaryKey: "id",
    parsers: CommentReactionParsers,
  }),
);
