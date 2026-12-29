import { Trans } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import { RichTextView } from "@/components/RichText/RichTextView/RichTextView";
import classes from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CommentCard/CommentCard.module.css";
import { CommentCardEditor } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CommentCard/CommentCardEditor";
import { CommentReactions } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CommentReactions/CommentReactions";
import type { Comment } from "$/models/comments/Comment/Comment";
import type { CommentReaction } from "$/models/comments/CommentReaction/CommentReaction";
import type { RichTextDocument } from "$/models/RichTextDocument/RichTextDocument";
import type { User } from "$/models/User/User";
import type { MentionCandidate } from "@/components/RichText/UserMention/filterMentionCandidates";
import type { ReactNode } from "react";

type Props = {
  comment: Comment.T;
  reactions: readonly CommentReaction.T[];
  currentUserId: User.Id | undefined;
  getMemberName: (userId: string) => string | undefined;
  mentionCandidates: readonly MentionCandidate[];
  isEditing: boolean;
  isSaving: boolean;
  onSaveEdit: (body: RichTextDocument.T, plainText: string) => Promise<boolean>;
  onCancelEdit: () => void;
};

/**
 * A comment's content: the deleted placeholder, the editor while editing,
 * or the rendered text with its reactions.
 */
export function CommentCardBody({
  comment,
  reactions,
  currentUserId,
  getMemberName,
  mentionCandidates,
  isEditing,
  isSaving,
  onSaveEdit,
  onCancelEdit,
}: Props): ReactNode {
  if (comment.deletedAt !== undefined || !comment.body) {
    return (
      <Text size="sm" c="dimmed" className={classes.deleted}>
        <Trans>This comment was deleted.</Trans>
      </Text>
    );
  }
  if (isEditing) {
    return (
      <CommentCardEditor
        comment={comment}
        initialContent={comment.body}
        mentionCandidates={mentionCandidates}
        isSaving={isSaving}
        onSaveEdit={onSaveEdit}
        onCancelEdit={onCancelEdit}
      />
    );
  }
  return (
    <>
      <RichTextView document={comment.body} />
      <CommentReactions
        comment={comment}
        reactions={reactions}
        currentUserId={currentUserId}
        getMemberName={getMemberName}
      />
    </>
  );
}
