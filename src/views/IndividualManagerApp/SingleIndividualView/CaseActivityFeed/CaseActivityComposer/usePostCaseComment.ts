import { useLingui } from "@lingui/react/macro";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CommentClient } from "@/clients/comments/CommentClient";
import { Logger } from "@/utils/Logger";
import { notifyError } from "@/utils/notifications/notify";
import { buildCaseActivityFeedQueryKey } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/useCaseActivityFeed";
import type { Individual } from "$/models/ontology/Individual/Individual";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { CaseActivityAttempt } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CaseActivityComposer/caseActivityDraftStorage";

type PostCaseComment = {
  /**
   * Sends exactly what the attempt holds. Resolves `true` once posted, also
   * by an earlier send of the same attempt. On failure it says so and resolves
   * `false`.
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
        notifyError(
          t`Your update was not posted. It is still in the box, so you can try again.`,
        );
        return false;
      }
    },
    isPosting: isPending,
  };
}
