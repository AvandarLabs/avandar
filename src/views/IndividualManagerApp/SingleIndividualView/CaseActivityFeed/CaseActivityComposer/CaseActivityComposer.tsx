import { useLingui } from "@lingui/react/macro";
import { Skeleton } from "@mantine/core";
import { RichTextComposer } from "@/components/RichText/RichTextComposer/RichTextComposer";
import { useCurrentUser } from "@/hooks/users/useCurrentUser";
import { useIsOnline } from "@/lib/hooks/browser/useIsOnline/useIsOnline";
import { CaseActivityDraftLoadError } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CaseActivityComposer/CaseActivityDraftLoadError/CaseActivityDraftLoadError";
import { OfflineNotice } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CaseActivityComposer/OfflineNotice";
import { PostedCaseActivity } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CaseActivityComposer/PostedCaseActivity/PostedCaseActivity";
import { useCaseActivityDraft } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CaseActivityComposer/useCaseActivityDraft/useCaseActivityDraft";
import { usePostCaseComment } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CaseActivityComposer/usePostCaseComment";
import type { Individual } from "$/models/ontology/Individual/Individual";
import type { RichTextDocument } from "$/models/RichTextDocument/RichTextDocument";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { MentionCandidate } from "@/components/RichText/UserMention/filterMentionCandidates";
import type { ReactNode } from "react";

type Props = {
  workspaceId: Workspace.Id;
  individualId: Individual.Id;
  mentionCandidates: readonly MentionCandidate[];
};

/**
 * Posts what is in the box, as a new comment when the earlier one was deleted
 * or refused. Returns whether the update is posted.
 */
async function _postUpdate({
  draft,
  postComment,
  document,
  plainText,
}: Readonly<{
  draft: ReturnType<typeof useCaseActivityDraft>;
  postComment: ReturnType<typeof usePostCaseComment>["postComment"];
  document: RichTextDocument.T;
  plainText: string;
}>): Promise<boolean> {
  const attempt = await draft.beginAttempt({ document, plainText });
  const outcome = await postComment({ attempt, isReplacement: false });
  if (outcome !== "needs_new_attempt") {
    return outcome === "posted";
  }
  // Another box can have posted the update again while the feed was refreshed.
  if (PostedCaseActivity.has(attempt)) {
    return true;
  }
  const newAttempt = await draft.replaceAttempt({
    replaced: attempt,
    plainText,
  });
  const newOutcome = await postComment({
    attempt: newAttempt,
    isReplacement: true,
  });
  return newOutcome === "posted";
}

/**
 * The composer docked under a case's feed. Keeps a draft per person and case
 * on this device, and while offline keeps the text editable but blocks
 * posting. It offers no box until the stored draft is read, so nothing can
 * replace it.
 *
 * The draft remembers what was sent, so an update whose answer was lost is
 * posted once, also when it is posted again after a reload. If its comment was
 * deleted or refused in the meantime, the text is posted as a new comment.
 */
export function CaseActivityComposer({
  workspaceId,
  individualId,
  mentionCandidates,
}: Props): ReactNode {
  const { t } = useLingui();
  const userId = useCurrentUser()?.id;
  const isOnline = useIsOnline();
  const draft = useCaseActivityDraft(workspaceId, individualId);
  const { postComment, isPosting } = usePostCaseComment({
    workspaceId,
    individualId,
    authorUserId: userId,
    onPosted: draft.clearPostedDraft,
  });

  if (draft.status === "loading") {
    return <Skeleton h={96} aria-hidden />;
  }
  if (draft.status === "failed") {
    return <CaseActivityDraftLoadError onRetry={draft.retry} />;
  }
  return (
    <RichTextComposer
      // The box keeps its own text, so each person gets a box of their own.
      key={JSON.stringify([workspaceId, individualId, userId])}
      label={t`Write an update`}
      placeholder={t`Write an update. Type @ to mention a teammate or link a dashboard, dataset, or case.`}
      initialContent={draft.initialDraft}
      mentionCandidates={mentionCandidates}
      workspaceId={workspaceId}
      submitLabel={t`Post`}
      isSubmitting={isPosting}
      isSubmitBlocked={!isOnline}
      notice={<OfflineNotice isOnline={isOnline} />}
      onChange={draft.saveDraft}
      subscribeToSaved={draft.subscribeToPosted}
      onSubmit={(document, plainText) => {
        return _postUpdate({ draft, postComment, document, plainText });
      }}
    />
  );
}
