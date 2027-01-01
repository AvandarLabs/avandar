import { isSyncBindError } from "@avandar/sync";
import { useLingui } from "@lingui/react/macro";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CommentClient } from "@/clients/comments/CommentClient";
import { Logger } from "@/utils/Logger";
import { notifyError } from "@/utils/notifications/notify";
import { PostedCaseActivity } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CaseActivityComposer/PostedCaseActivity/PostedCaseActivity";
import { buildCaseActivityFeedQueryKey } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/useCaseActivityFeed";
import type { Individual } from "$/models/ontology/Individual/Individual";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { CaseActivityAttempt } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CaseActivityComposer/CaseActivityDraftStorage/CaseActivityDraftStorage";

type PostCaseCommentOptions = {
  workspaceId: Workspace.Id;
  individualId: Individual.Id;
  /**
   * Whose box it is. The server stores the comment only while this person is
   * signed in. Undefined while nobody is known.
   */
  authorUserId: User.Id | undefined;
  /** Called as soon as an attempt is posted, before the feed is refreshed. */
  onPosted: (attempt: CaseActivityAttempt) => void;
};

/**
 * What became of an attempt. It is `needs_new_attempt` when the server refused
 * it, or when an earlier send stored the comment and the member deleted it
 * since. Repeating the same attempt can then never post the text.
 */
type PostOutcome = "posted" | "needs_new_attempt" | "failed";

type PostCommentOptions = {
  attempt: CaseActivityAttempt;
  /**
   * Whether the attempt replaces one that can never post the text. If this one
   * cannot either, a third one would end the same way, so it has `failed`.
   */
  isReplacement: boolean;
};

type PostCaseComment = {
  /**
   * Sends exactly what the attempt holds. The outcome is `posted` also when
   * another send of the same attempt succeeded. On a failure it tells the
   * member that the update was not posted, or that nobody knows if it was.
   */
  postComment: (options: PostCommentOptions) => Promise<PostOutcome>;
  isPosting: boolean;
};

/** The codes of Postgres and PostgREST, which answer after undoing a save. */
const DATABASE_ERROR_CODE = /^(?:[0-9A-Z]{5}|PGRST\w+)$/;

/**
 * Whether the server can have stored the comment of a failed post, because its
 * answer was lost or did not hold the comment.
 */
function _isOutcomeUnknown(error: unknown): boolean {
  if (isSyncBindError(error)) {
    return (
      error.code === "host_protocol_error" || error.code === "transport_error"
    );
  }
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? error.code
      : undefined;
  return !(typeof code === "string" && DATABASE_ERROR_CODE.test(code));
}

/**
 * Inserts the comment of an attempt. Returns nothing if that comment is there.
 * Otherwise returns why it is not: the member deleted it after an earlier send,
 * or the server refused it, which can be the answer to the first send.
 */
async function _insertComment(
  params: Parameters<typeof CommentClient.insert>[0],
): Promise<Error | undefined> {
  try {
    const { deletedAt } = await CommentClient.insert(params);
    return deletedAt === undefined
      ? undefined
      : new Error("The comment was deleted after an earlier send");
  } catch (error) {
    if (isSyncBindError(error) && error.code === "operation_refused") {
      return error;
    }
    throw error;
  }
}

/** Sends one attempt as its author, to the case that it was written for. */
async function _postAttempt({
  attempt,
  isReplacement,
  workspaceId,
  individualId,
  authorUserId,
  onPosted,
}: PostCaseCommentOptions & PostCommentOptions): Promise<PostOutcome> {
  const { intention, body, bodyText, bodySchemaVersion } = attempt;
  const missingCommentError = await _insertComment({
    data: {
      body,
      bodyText,
      bodySchemaVersion,
      individualId,
      workspaceId,
      authorUserId,
    },
    intention,
  });
  // If another box of this page already posted the update, the post is over:
  // the member deleted it on purpose, the server refused it afterwards, or
  // that box posted it again as a new comment.
  if (missingCommentError && !PostedCaseActivity.has(attempt)) {
    if (isReplacement) {
      throw missingCommentError;
    }
    return "needs_new_attempt";
  }
  onPosted(attempt);
  return "posted";
}

/** Posts a comment to a case and refreshes only that case's feed. */
export function usePostCaseComment(
  options: Readonly<PostCaseCommentOptions>,
): PostCaseComment {
  const { t } = useLingui();
  const queryClient = useQueryClient();
  const { mutateAsync, isPending } = useMutation({
    // The member can open another case or sign out before the update is sent,
    // and a mutation runs with the newest render. So the case and the author
    // come with each call.
    mutationFn: _postAttempt,
    onSettled: (_outcome, _error, { individualId }) => {
      return queryClient.invalidateQueries({
        queryKey: buildCaseActivityFeedQueryKey(individualId),
      });
    },
  });

  return {
    postComment: async ({ attempt, isReplacement }) => {
      try {
        return await mutateAsync({ ...options, attempt, isReplacement });
      } catch (error) {
        Logger.error(error, { devMsg: "Posting a case comment failed" });
        if (PostedCaseActivity.has(attempt)) {
          return "posted";
        }
        notifyError(
          _isOutcomeUnknown(error)
            ? t`We could not confirm that your update was posted. It is still in the box. Check your internet connection, then post it again. If you do not change it, it is posted only once.`
            : t`Your update was not posted. It is still in the box, so you can try again.`,
        );
        return "failed";
      }
    },
    isPosting: isPending,
  };
}
