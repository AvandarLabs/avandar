import { useLingui } from "@lingui/react/macro";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CommentClient } from "@/clients/comments/CommentClient";
import { Logger } from "@/utils/Logger";
import { notifyError } from "@/utils/notifications/notify";
import { PostedCaseActivity } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CaseActivityComposer/PostedCaseActivity/PostedCaseActivity";
import { buildCaseActivityFeedQueryKey } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/useCaseActivityFeed";
import type { Individual } from "$/models/ontology/Individual/Individual";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { CaseActivityAttempt } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CaseActivityComposer/caseActivityDraftStorage";

type PostCaseCommentOptions = {
  workspaceId: Workspace.Id;
  individualId: Individual.Id;
  /** Called as soon as an attempt is posted, before the feed is refreshed. */
  onPosted: (attempt: CaseActivityAttempt) => void;
};

/**
 * What became of an attempt. It is `deleted` when an earlier send stored the
 * comment and the member deleted it since: the text then needs a new attempt.
 */
type PostOutcome = "posted" | "deleted" | "failed";

type PostCaseComment = {
  /**
   * Sends exactly what the attempt holds. The outcome is `posted` also when
   * another send of the same attempt succeeded. On a failure it tells the
   * member that the update was not posted.
   */
  postComment: (attempt: CaseActivityAttempt) => Promise<PostOutcome>;
  isPosting: boolean;
};

/** Posts a comment to a case and refreshes only that case's feed. */
export function usePostCaseComment(
  options: Readonly<PostCaseCommentOptions>,
): PostCaseComment {
  const { t } = useLingui();
  const queryClient = useQueryClient();
  const { mutateAsync, isPending } = useMutation({
    // The member can open another case before the update is sent, and a
    // mutation runs with the newest render. So the case comes with each call.
    mutationFn: async ({
      attempt,
      workspaceId,
      individualId,
      onPosted,
    }: PostCaseCommentOptions & {
      attempt: CaseActivityAttempt;
    }): Promise<PostOutcome> => {
      const { intention, body, bodyText, bodySchemaVersion } = attempt;
      const { deletedAt } = await CommentClient.insert({
        data: { body, bodyText, bodySchemaVersion, individualId, workspaceId },
        intention,
      });
      // If another box of this page already posted the update, the member
      // deleted it on purpose, or that box posted it again as a new comment.
      if (deletedAt !== undefined && !PostedCaseActivity.has(attempt)) {
        return "deleted";
      }
      onPosted(attempt);
      return "posted";
    },
    onSettled: (_outcome, _error, { individualId }) => {
      return queryClient.invalidateQueries({
        queryKey: buildCaseActivityFeedQueryKey(individualId),
      });
    },
  });

  return {
    postComment: async (attempt) => {
      try {
        return await mutateAsync({ ...options, attempt });
      } catch (error) {
        Logger.error(error, { devMsg: "Posting a case comment failed" });
        if (PostedCaseActivity.has(attempt)) {
          return "posted";
        }
        notifyError(
          t`Your update was not posted. It is still in the box, so you can try again.`,
        );
        return "failed";
      }
    },
    isPosting: isPending,
  };
}
