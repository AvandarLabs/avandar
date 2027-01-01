import { Paper } from "@avandar/ui";
import { notFound } from "@tanstack/react-router";
import { useMemo } from "react";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { useDataPageDraft } from "@/clients/dataPages/drafts/dataPageDraftQueries";
import { useCurrentUser } from "@/hooks/users/useCurrentUser";
import { isGadgetReadable } from "@/views/DataPageView/gadgets/isGadgetReadable";
import { BrokenPageNotice } from "@/views/DataPageView/notices/BrokenPageNotice/BrokenPageNotice";
import { ReloadNotice } from "@/views/DataPageView/notices/ReloadNotice/ReloadNotice";
import { DataPageProblem } from "@/views/DataPageView/page/DataPageProblem/DataPageProblem";
import { DataPageSkeleton } from "@/views/DataPageView/page/DataPageSkeleton/DataPageSkeleton";
import { DraftReaderPage } from "./DraftReaderPage";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";
import type { ReactNode } from "react";

type Props = {
  dataPageId: DataPage.Id;
  accountId: User.Id;
  name?: string;
  workspaceSlug: string;
  tileId?: string;
  renderFallback: (canEdit: boolean) => ReactNode;
};

/** Opens the saved draft for the account that reached the page's view address. */
export function DraftReaderView({
  dataPageId,
  accountId,
  name,
  workspaceSlug,
  tileId,
  renderFallback,
}: Readonly<Props>): ReactNode {
  const user = useCurrentUser();
  const query = useDataPageDraft({ dataPageId, expectedAccountId: accountId });
  const canRender =
    user?.id === accountId && query.isSuccess && query.isFetchedAfterMount;
  const preview = canRender ? query.data : undefined;
  const draft = preview?.kind === "draft" ? preview.draft : undefined;
  const read = useMemo(() => {
    return draft
      ? DataPageDocument.fromJson(draft.document, { isGadgetReadable })
      : undefined;
  }, [draft]);

  if (user?.id !== accountId) {
    return null;
  }
  if (query.isPending || !query.isFetchedAfterMount) {
    return <DataPageSkeleton withToolbar={false} />;
  }
  if (query.isError) {
    return (
      <Paper maw={720} mx="auto" p={0}>
        <DataPageProblem
          onRetry={() => {
            void query.refetch();
          }}
        />
      </Paper>
    );
  }
  if (preview?.kind === "not-found") {
    throw notFound();
  }
  if (preview?.kind === "no-draft") {
    return renderFallback(preview.canEdit);
  }
  if (preview?.kind !== "draft" || read === undefined) {
    return null;
  }
  if (read.status === "newer") {
    return <ReloadNotice dataPageId={dataPageId} withPaper />;
  }
  if (read.status === "invalid") {
    return (
      <Paper maw={720} mx="auto" p={0}>
        <BrokenPageNotice name={name} workspaceSlug={workspaceSlug} />
      </Paper>
    );
  }

  return (
    <DraftReaderPage
      accountId={accountId}
      canEdit={preview.canEdit}
      dataPageId={dataPageId}
      document={read.document}
      tileId={tileId}
      workspaceSlug={workspaceSlug}
    />
  );
}
