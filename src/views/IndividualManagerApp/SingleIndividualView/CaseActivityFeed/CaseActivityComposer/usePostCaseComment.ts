import { useLingui } from "@lingui/react/macro";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CommentClient } from "@/clients/comments/CommentClient";
import { Logger } from "@/utils/Logger";
import { notifyError } from "@/utils/notifications/notify";
import { buildCaseActivityFeedQueryKey } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/useCaseActivityFeed";
import type { Individual } from "$/models/ontology/Individual/Individual";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { CaseActivityAttempt } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CaseActivityComposer/caseActivityDraftStorage";

/**
 * The operation IDs of the attempts that succeeded since the page was loaded.
 * They tell a box that was closed during its post that a later box already
 * posted the same attempt.
 */
const POSTED_OPERATION_IDS = new Set<string>();

type PostCaseComment = {
  /**
   * Sends exactly what the attempt holds. Resolves `true` once posted, also
   * by an earlier send of the same attempt. On failure it resolves `false` and
   * says so, unless another send of the same attempt succeeded meanwhile.
   */
  postComment: (attempt: CaseActivityAttempt) => Promise<boolean>;
  isPosting: boolean;
};

/** Posts a comment to a case and refreshes only that case's feed. */
export function usePostCaseComment(options: {
  workspaceId: Workspace.Id;
  individualId: Individual.Id;
}): PostCaseComment {
  const { workspaceId, individualId } = options;
  const { t } = useLingui();
  const queryClient = useQueryClient();
  const { mutateAsync, isPending } = useMutation({
    mutationFn: ({ intention, ...comment }: CaseActivityAttempt) => {
      return CommentClient.insert({
        data: { ...comment, individualId, workspaceId },
        intention,
      });
    },
    onSuccess: (_comment, { intention }) => {
      POSTED_OPERATION_IDS.add(intention.operationId);
    },
    onSettled: () => {
      return queryClient.invalidateQueries({
        queryKey: buildCaseActivityFeedQueryKey(individualId),
      });
    },
  });

  return {
    postComment: async (attempt) => {
      try {
        await mutateAsync(attempt);
        return true;
      } catch (error) {
        Logger.error(error, { devMsg: "Posting a case comment failed" });
        if (!POSTED_OPERATION_IDS.has(attempt.intention.operationId)) {
          notifyError(
            t`Your update was not posted. It is still in the box, so you can try again.`,
          );
        }
        return false;
      }
    },
    isPosting: isPending,
  };
}
