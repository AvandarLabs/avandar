import { useLingui } from "@lingui/react/macro";
import { clsx } from "clsx";
import { useRef } from "react";
import classes from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CommentCard/CommentCard.module.css";
import { CommentCardBody } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CommentCard/CommentCardBody";
import { CommentCardHeader } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CommentCard/CommentCardHeader";
import { useBriefHighlight } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CommentCard/useBriefHighlight";
import { useCommentEditing } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CommentCard/useCommentEditing";
import type { Comment } from "$/models/comments/Comment/Comment";
import type { CommentReaction } from "$/models/comments/CommentReaction/CommentReaction";
import type { User } from "$/models/User/User";
import type { MentionCandidate } from "@/components/RichText/UserMention/filterMentionCandidates";
import type { ReactNode, RefObject } from "react";

type Props = {
  comment: Comment.T;
  reactions: readonly CommentReaction.T[];
  currentUserId: User.Id | undefined;
  getMemberName: (userId: string) => string | undefined;

  /**
   * True while the workspace members load. The author then shows a
   * placeholder instead of "Former member".
   */
  isLoadingMembers?: boolean;
  mentionCandidates: readonly MentionCandidate[];
  isHighlighted: boolean;
};

/** Two-letter initials for the author's avatar. */
function _buildInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => {
      return part[0]?.toUpperCase() ?? "";
    })
    .join("");
}

type CommentAuthorMeta = {
  authorName: string | undefined;
  isOwnLiveComment: boolean;
};

type CommentCardState = {
  articleRef: RefObject<HTMLElement | null>;
  editing: ReturnType<typeof useCommentEditing>;
  isHighlightVisible: boolean;
  authorName: string | undefined;
  isOwnLiveComment: boolean;
  authorLabelId: string;
};

type GetCommentAuthorMetaOptions = {
  comment: Comment.T;
  currentUserId: User.Id | undefined;
  getMemberName: (userId: string) => string | undefined;
  isLoadingMembers: boolean;
  formerMemberLabel: string;
};

function _getCommentAuthorMeta(
  options: GetCommentAuthorMetaOptions,
): CommentAuthorMeta {
  const {
    comment,
    currentUserId,
    getMemberName,
    isLoadingMembers,
    formerMemberLabel,
  } = options;
  const memberName = comment.authorUserId
    ? getMemberName(comment.authorUserId)
    : undefined;
  const isAuthorPending =
    memberName === undefined &&
    isLoadingMembers &&
    comment.authorUserId !== undefined;
  const authorName = isAuthorPending
    ? undefined
    : (memberName ?? formerMemberLabel);
  const isOwnLiveComment =
    comment.deletedAt === undefined &&
    comment.authorUserId !== undefined &&
    comment.authorUserId === currentUserId;
  return { authorName, isOwnLiveComment };
}

function useCommentCardState(props: Readonly<Props>): CommentCardState {
  const { t } = useLingui();
  const articleRef = useRef<HTMLElement>(null);
  const editing = useCommentEditing(props.comment, articleRef);
  const isHighlightVisible = useBriefHighlight(props.isHighlighted);
  const { authorName, isOwnLiveComment } = _getCommentAuthorMeta({
    comment: props.comment,
    currentUserId: props.currentUserId,
    getMemberName: props.getMemberName,
    isLoadingMembers: props.isLoadingMembers ?? false,
    formerMemberLabel: t`Former member`,
  });

  return {
    articleRef,
    editing,
    isHighlightVisible,
    authorName,
    isOwnLiveComment,
    authorLabelId: `comment-${props.comment.id}-author`,
  };
}

/**
 * One comment in a case feed: author, time, body, reactions, and, for the
 * author, edit and delete. Focus returns to the card after either.
 */
export function CommentCard(props: Props): ReactNode {
  const state = useCommentCardState(props);

  return (
    <article
      ref={state.articleRef}
      id={`comment-${props.comment.id}`}
      tabIndex={-1}
      className={clsx(
        classes.card,
        state.isHighlightVisible && classes.highlighted,
      )}
      aria-labelledby={state.authorLabelId}
    >
      <span className={classes.avatar} aria-hidden>
        {state.authorName === undefined
          ? null
          : _buildInitials(state.authorName)}
      </span>
      <div>
        <CommentCardHeader
          comment={props.comment}
          authorName={state.authorName}
          authorLabelId={state.authorLabelId}
          hasActions={state.isOwnLiveComment && !state.editing.isEditing}
          onEdit={state.editing.onEdit}
          onDelete={state.editing.onDelete}
        />
        <CommentCardBody
          comment={props.comment}
          reactions={props.reactions}
          currentUserId={props.currentUserId}
          getMemberName={props.getMemberName}
          mentionCandidates={props.mentionCandidates}
          isEditing={state.isOwnLiveComment && state.editing.isEditing}
          isSaving={state.editing.isSaving}
          onSaveEdit={state.editing.onSaveEdit}
          onCancelEdit={state.editing.onCancelEdit}
        />
      </div>
    </article>
  );
}
