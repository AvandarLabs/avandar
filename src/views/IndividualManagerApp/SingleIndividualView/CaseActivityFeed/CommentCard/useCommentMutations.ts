import { useLingui } from "@lingui/react/macro";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { RICH_TEXT_SCHEMA_VERSION } from "$/models/RichTextDocument/RichTextDocument";
import { CommentClient } from "@/clients/comments/CommentClient";
import { notifyError } from "@/utils/notifications/notify";
import { buildCaseActivityFeedQueryKey } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/useCaseActivityFeed";
import type { Comment } from "$/models/comments/Comment/Comment";
import type { RichTextDocument } from "$/models/RichTextDocument/RichTextDocument";

/** An update of a comment that the person saw as `from`. */
type CommentChange = {
  from: Comment.T;
  data: Comment.T<"Update">;
};

type CommentMutations = {
  /**
   * Saves new text for a comment. `from` is the comment as it was when the
   * person opened the editor. Resolves `true` once the edit is saved.
   */
  saveEdit: (
    edit: Readonly<{
      from: Comment.T;
      body: RichTextDocument.T;
      plainText: string;
    }>,
  ) => Promise<boolean>;
  /** Resolves `true` once the comment is deleted. */
  deleteComment: () => Promise<boolean>;
  isSaving: boolean;
};

/**
 * Sends one update through `mutateAsync`. Resolves `false` and shows
 * `errorMessage` when the update fails.
 */
async function _runUpdate({
  mutateAsync,
  change,
  errorMessage,
}: {
  mutateAsync: (change: CommentChange) => Promise<unknown>;
  change: CommentChange;
  errorMessage: string;
}): Promise<boolean> {
  try {
    await mutateAsync(change);
    return true;
  } catch {
    notifyError(errorMessage);
    return false;
  }
}

/** Edits and deletes one comment, then refreshes only its case's feed. */
export function useCommentMutations(comment: Comment.T): CommentMutations {
  const { t } = useLingui();
  const queryClient = useQueryClient();
  const { mutateAsync, isPending } = useMutation({
    mutationFn: (change: CommentChange) => {
      return CommentClient.update(change);
    },
    onSettled: () => {
      return queryClient.invalidateQueries({
        queryKey: buildCaseActivityFeedQueryKey(comment.individualId),
      });
    },
  });

  return {
    saveEdit: ({ from, body, plainText }) => {
      return _runUpdate({
        mutateAsync,
        change: {
          from,
          data: {
            body,
            bodyText: plainText,
            bodySchemaVersion: RICH_TEXT_SCHEMA_VERSION,
          },
        },
        errorMessage: t`Your changes could not be saved. Try again.`,
      });
    },
    deleteComment: () => {
      return _runUpdate({
        mutateAsync,
        change: {
          from: comment,
          data: { deletedAt: new Date().toISOString() },
        },
        errorMessage: t`The comment could not be deleted. Try again.`,
      });
    },
    isSaving: isPending,
  };
}
