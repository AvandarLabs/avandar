import { useLingui } from "@lingui/react/macro";
import { useState } from "react";
import { uuid } from "$/lib/uuid";
import { CrosswalkDraft } from "@/lib/crosswalks/CrosswalkDraft/CrosswalkDraft";
import { CrosswalkFlowView } from "@/views/DataManagerApp/CrosswalkView/CrosswalkFlowView/CrosswalkFlowView";
import type { Crosswalk } from "$/models/crosswalks/Crosswalk/Crosswalk";
import type { ReactNode } from "react";

/**
 * A crosswalk that does not exist yet, saved for the first time from Choose
 * datasets.
 */
export function NewCrosswalkView(): ReactNode {
  const { t } = useLingui();
  const [initialDraft] = useState(() => {
    return CrosswalkDraft.makeEmpty({
      crosswalkId: uuid<Crosswalk.Id>(),
      name: t`Untitled crosswalk`,
    });
  });
  return (
    <CrosswalkFlowView
      crosswalk={undefined}
      initialDraft={initialDraft}
      isSaved={false}
    />
  );
}
