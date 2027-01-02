import { Button } from "@mantine/core";
import { Link } from "@tanstack/react-router";
import { PageViewLine } from "@/views/DataPageView/page/PageView/PageViewLine";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { ReactNode } from "react";

type Props = {
  canEdit: boolean;
  workspaceSlug: string;
  dataPageId: DataPage.Id;
  notice: string;
  editLabel: string;
};

/** Shows DraftReaderPage's notice and the link to edit the draft. */
export function DraftNotice({
  canEdit,
  workspaceSlug,
  dataPageId,
  notice,
  editLabel,
}: Readonly<Props>): ReactNode {
  return (
    <PageViewLine variant="draft" text={notice}>
      {canEdit ? (
        <Button
          renderRoot={(props) => {
            return (
              <Link
                {...props}
                to="/$workspaceSlug/dashboards/edit/$dataPageId"
                params={{ workspaceSlug, dataPageId }}
              />
            );
          }}
          color="neutral"
          variant="outline"
          size="compact-sm"
        >
          {editLabel}
        </Button>
      ) : null}
    </PageViewLine>
  );
}
