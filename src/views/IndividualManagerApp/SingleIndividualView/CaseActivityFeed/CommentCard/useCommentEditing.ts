import { useLingui } from "@lingui/react/macro";
import { useState } from "react";
import { isRichTextDocument } from "$/models/RichTextDocument/RichTextDocument";
import { notifyError } from "@/utils/notifications/notify";
import { useCommentMutations } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CommentCard/useCommentMutations";
import type { Comment } from "$/models/comments/Comment/Comment";
import type { RichTextDocument } from "$/models/RichTextDocument/RichTextDocument";
import type { RefObject } from "react";

type CommentEditing = {
  isEditing: boolean;
  isSaving: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onSaveEdit: (body: RichTextDocument.T, plainText: string) => Promise<boolean>;
  onCancelEdit: () => void;
};

/**
 * Edit and delete handlers for a comment card. Focus moves to the card
 * after a delete, a saved edit, or a cancelled one, so it never falls back
 * to the page.
 */
export function useCommentEditing(
  comment: Comment.T,
  cardRef: RefObject<HTMLElement | null>,
): CommentEditing {
  const { t } = useLingui();
  // The feed can refresh while the editor is open, so the edit keeps the
  // comment that the person started from.
  const [editedComment, setEditedComment] = useState<Comment.T>();
  const { saveEdit, deleteComment, isSaving } = useCommentMutations(comment);
  const focusCard = () => {
    cardRef.current?.focus();
  };

  return {
    isEditing: editedComment !== undefined,
    isSaving,
    onEdit: () => {
      if (!isRichTextDocument(comment.body)) {
        notifyError(
          t`This comment has content this version of Avandar cannot edit.`,
        );
        return;
      }
      setEditedComment(comment);
    },
    onDelete: () => {
      focusCard();
      void deleteComment().then(focusCard);
    },
    onSaveEdit: async (body, plainText) => {
      if (editedComment === undefined) {
        return false;
      }
      const didSave = await saveEdit({ from: editedComment, body, plainText });
      if (didSave) {
        focusCard();
        setEditedComment(undefined);
      }
      return didSave;
    },
    onCancelEdit: () => {
      focusCard();
      setEditedComment(undefined);
    },
  };
}
