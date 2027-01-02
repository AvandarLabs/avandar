import { isSyncBindError } from "@avandar/sync";
import { useLingui } from "@lingui/react/macro";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { CommentReactionClient } from "@/clients/comments/CommentReactionClient";
import { Logger } from "@/utils/Logger";
import { notifyError } from "@/utils/notifications/notify";
import { getNextReactionKind } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CommentReactions/commentReactionKinds";
import { buildCaseActivityFeedQueryKey } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/useCaseActivityFeed";
import type { Comment } from "$/models/comments/Comment/Comment";
import type { CommentReaction } from "$/models/comments/CommentReaction/CommentReaction";
import type { User } from "$/models/User/User";
import type { CaseActivityFeedData } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/useCaseActivityFeed";
import type { QueryClient, QueryKey } from "@tanstack/react-query";

/** One member's reaction change on one comment. */
type ReactionChange = {
  comment: Comment.T;
  userId: User.Id;
  myReaction: CommentReaction.T | undefined;
  nextKind: CommentReaction.Kind | undefined;
};

type ToggleReaction = {
  pickReaction: (pickedKind: CommentReaction.Kind) => void;
  isSaving: boolean;
};

/** The feed with one member's reaction on one comment set, or removed. */
function _buildFeedDataWithReaction({
  data,
  commentId,
  userId,
  reaction,
}: {
  data: CaseActivityFeedData | undefined;
  commentId: Comment.Id;
  userId: User.Id;
  reaction: CommentReaction.T | undefined;
}): CaseActivityFeedData | undefined {
  if (!data) {
    return undefined;
  }
  return {
    ...data,
    pages: data.pages.map((page) => {
      return {
        ...page,
        entries: page.entries.map((entry) => {
          if (entry.comment?.id !== commentId) {
            return entry;
          }
          const otherReactions = entry.reactions.filter((existingReaction) => {
            return existingReaction.userId !== userId;
          });
          return {
            ...entry,
            reactions: reaction
              ? [...otherReactions, reaction]
              : otherReactions,
          };
        }),
      };
    }),
  };
}

/** The reaction to show while the save is in flight, if any. */
function _buildOptimisticReaction(
  change: ReactionChange,
): CommentReaction.T | undefined {
  const { comment, userId, myReaction, nextKind } = change;
  if (nextKind === undefined) {
    return undefined;
  }
  const now = new Date().toISOString();
  return {
    commentId: comment.id,
    createdAt: myReaction?.createdAt ?? now,
    id: myReaction?.id ?? (crypto.randomUUID() as CommentReaction.Id),
    kind: nextKind,
    updatedAt: now,
    userId,
    workspaceId: comment.workspaceId,
  };
}

/** Sets one member's reaction on one comment in every cached feed copy. */
function _setCachedReaction({
  queryClient,
  queryKey,
  change,
  reaction,
}: {
  queryClient: QueryClient;
  queryKey: QueryKey;
  change: ReactionChange;
  reaction: CommentReaction.T | undefined;
}): void {
  queryClient.setQueriesData<CaseActivityFeedData>({ queryKey }, (data) => {
    return _buildFeedDataWithReaction({
      data,
      commentId: change.comment.id,
      userId: change.userId,
      reaction,
    });
  });
}

/**
 * Reads the member's reaction on the comment from the server. The cached one
 * can carry an ID that the server never saw, because it is shown before its
 * insert returns.
 */
function _getSavedReactions({
  comment,
  userId,
}: Pick<ReactionChange, "comment" | "userId">): Promise<CommentReaction.T[]> {
  return CommentReactionClient.getAll({
    where: { comment_id: { eq: comment.id }, user_id: { eq: userId } },
  });
}

/** Changes the member's saved reaction, or adds one if there is none. */
async function _setReaction({
  comment,
  userId,
  kind,
}: Pick<ReactionChange, "comment" | "userId"> & {
  kind: CommentReaction.Kind;
}): Promise<CommentReaction.T> {
  const [savedReaction] = await _getSavedReactions({ comment, userId });
  return savedReaction
    ? CommentReactionClient.update({ from: savedReaction, data: { kind } })
    : CommentReactionClient.insert({
        data: {
          commentId: comment.id,
          kind,
          userId,
          workspaceId: comment.workspaceId,
        },
      });
}

/** Writes the member's next reaction and returns the saved row. */
async function _saveReaction(
  change: ReactionChange,
): Promise<CommentReaction.T | undefined> {
  const { comment, userId, nextKind } = change;
  if (nextKind === undefined) {
    const savedReactions = await _getSavedReactions(change);
    if (savedReactions.length > 0) {
      await CommentReactionClient.bulkDelete({ from: savedReactions });
    }
    return undefined;
  }
  const reaction = { comment, userId, kind: nextKind };
  try {
    return await _setReaction(reaction);
  } catch (error) {
    if (isSyncBindError(error) && error.code === "row_already_exists") {
      // Another page saved a reaction after the read, so this finds it.
      return _setReaction(reaction);
    }
    throw error;
  }
}

async function _commitReactionToggle(options: {
  queryClient: QueryClient;
  change: ReactionChange;
  getErrorMessage: () => string;
}): Promise<void> {
  const { queryClient, change, getErrorMessage } = options;
  const queryKey = buildCaseActivityFeedQueryKey(change.comment.individualId);
  await queryClient.cancelQueries({ queryKey });
  _setCachedReaction({
    queryClient,
    queryKey,
    change,
    reaction: _buildOptimisticReaction(change),
  });
  try {
    _setCachedReaction({
      queryClient,
      queryKey,
      change,
      reaction: await _saveReaction(change),
    });
  } catch (error) {
    Logger.error(error, { devMsg: "Saving a reaction failed" });
    _setCachedReaction({
      queryClient,
      queryKey,
      change,
      reaction: change.myReaction,
    });
    notifyError(getErrorMessage());
  }
  // Settle on the server's state before another toggle is allowed.
  await queryClient.invalidateQueries({ queryKey });
}

/**
 * Sets, swaps, or clears the current member's reaction on a comment. The
 * case feed shows the change at once; if saving fails only that comment's
 * reaction is put back.
 */
export function useToggleReaction(options: {
  comment: Comment.T;
  myReaction: CommentReaction.T | undefined;
  currentUserId: User.Id | undefined;
}): ToggleReaction {
  const { comment, myReaction, currentUserId } = options;
  const { t } = useLingui();
  const queryClient = useQueryClient();
  const [isSaving, setIsSaving] = useState(false);

  const pickReaction = async (pickedKind: CommentReaction.Kind) => {
    if (!currentUserId || isSaving) {
      return;
    }
    setIsSaving(true);
    await _commitReactionToggle({
      queryClient,
      change: {
        comment,
        userId: currentUserId,
        myReaction,
        nextKind: getNextReactionKind(myReaction?.kind, pickedKind),
      },
      getErrorMessage: () => {
        return t`Your reaction could not be saved. Try again.`;
      },
    });
    setIsSaving(false);
  };

  return {
    pickReaction: (pickedKind) => {
      void pickReaction(pickedKind);
    },
    isSaving,
  };
}
