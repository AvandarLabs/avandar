import { useLingui } from "@lingui/react/macro";
import { RichTextComposer } from "@/components/RichText/RichTextComposer/RichTextComposer";
import type { Comment } from "$/models/comments/Comment/Comment";
import type { RichTextDocument } from "$/models/RichTextDocument/RichTextDocument";
import type { MentionCandidate } from "@/components/RichText/UserMention/filterMentionCandidates";
import type { ReactNode } from "react";

type Props = {
  comment: Comment.T;
  initialContent: RichTextDocument.T;
  mentionCandidates: readonly MentionCandidate[];
  isSaving: boolean;
  onSaveEdit: (body: RichTextDocument.T, plainText: string) => Promise<boolean>;
  onCancelEdit: () => void;
};

/** Inline rich-text editor rendered by `CommentCardBody` while editing. */
export function CommentCardEditor({
  comment,
  initialContent,
  mentionCandidates,
  isSaving,
  onSaveEdit,
  onCancelEdit,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();

  return (
    <RichTextComposer
      label={t`Edit comment`}
      placeholder={t`Write an update`}
      initialContent={initialContent}
      mentionCandidates={mentionCandidates}
      workspaceId={comment.workspaceId}
      submitLabel={t`Save`}
      isSubmitting={isSaving}
      onSubmit={onSaveEdit}
      onCancel={onCancelEdit}
    />
  );
}
