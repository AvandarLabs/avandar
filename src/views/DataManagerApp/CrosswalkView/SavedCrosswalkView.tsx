import { useLingui } from "@lingui/react/macro";
import { useMemo } from "react";
import { CrosswalkDraft } from "@/lib/crosswalks/CrosswalkDraft/CrosswalkDraft";
import { CrosswalkFlowView } from "@/views/DataManagerApp/CrosswalkView/CrosswalkFlowView/CrosswalkFlowView";
import { CrosswalkLoadingView } from "@/views/DataManagerApp/CrosswalkView/CrosswalkLoadingView";
import { CrosswalkUnavailableView } from "@/views/DataManagerApp/CrosswalkView/CrosswalkUnavailableView";
import { useCrosswalkCatalog } from "@/views/DataManagerApp/CrosswalkView/useCrosswalkCatalog/useCrosswalkCatalog";
import { useCrosswalkContents } from "@/views/DataManagerApp/CrosswalkView/useCrosswalkContents/useCrosswalkContents";
import type { Crosswalk } from "$/models/crosswalks/Crosswalk/Crosswalk";
import type { ReactNode } from "react";

type Props = {
  crosswalkId: Crosswalk.Id;
};

/**
 * A saved crosswalk, opened once its tables and the datasets it maps have
 * loaded.
 */
export function SavedCrosswalkView({
  crosswalkId,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const { status, contents } = useCrosswalkContents(crosswalkId);
  const datasetIds = useMemo(() => {
    return (contents?.datasets ?? []).map((membership) => {
      return membership.datasetId;
    });
  }, [contents]);
  const catalog = useCrosswalkCatalog(datasetIds);
  const { datasetsById } = catalog.context;
  const initialDraft = useMemo(() => {
    return contents && !catalog.isLoading
      ? CrosswalkDraft.fromContents(contents, { datasetsById })
      : undefined;
  }, [contents, catalog.isLoading, datasetsById]);
  if (status === "failed") {
    return (
      <CrosswalkUnavailableView
        title={t`Crosswalk failed to load`}
        message={t`The crosswalk failed to load. Please try again later or reach out to support.`}
      />
    );
  }
  if (status === "missing") {
    return (
      <CrosswalkUnavailableView
        title={t`This crosswalk no longer exists`}
        message={t`It may have been deleted. Open another one from Data Sources.`}
      />
    );
  }
  if (!contents || !initialDraft) {
    return <CrosswalkLoadingView label={t`Loading the crosswalk`} />;
  }
  return (
    <CrosswalkFlowView
      crosswalk={contents.crosswalk}
      initialDraft={initialDraft}
      isSaved
    />
  );
}
