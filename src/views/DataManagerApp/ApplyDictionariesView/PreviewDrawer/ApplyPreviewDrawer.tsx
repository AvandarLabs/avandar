import { useEffect, useId, useMemo, useRef, useState } from "react";
import css from "@/views/DataManagerApp/ApplyDictionariesView/PreviewDrawer/ApplyPreviewDrawer.module.css";
import { buildPreviewColumns } from "@/views/DataManagerApp/ApplyDictionariesView/PreviewDrawer/previewColumns";
import { PreviewDrawerBody } from "@/views/DataManagerApp/ApplyDictionariesView/PreviewDrawer/PreviewDrawerBody";
import { PreviewDrawerHeader } from "@/views/DataManagerApp/ApplyDictionariesView/PreviewDrawer/PreviewDrawerHeader";
import { usePreviewRows } from "@/views/DataManagerApp/ApplyDictionariesView/usePreviewRows";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { ApplyLookups } from "@/views/DataManagerApp/ApplyDictionariesView/applyLookups";
import type { PreviewColumnPlan } from "@/views/DataManagerApp/ApplyDictionariesView/PreviewDrawer/previewColumns";
import type { ApplyFlow } from "@/views/DataManagerApp/ApplyDictionariesView/useApplyFlow";
import type { ReactNode, RefObject } from "react";

/** The drawer's id, for the Preview data button's `aria-controls`. */
export const PREVIEW_DRAWER_ID = "apply-dictionaries-preview";

type Props = {
  dataset: Dataset.T;
  columns: readonly DatasetColumn.T[];
  flow: ApplyFlow;
  lookups: ApplyLookups;
  onClose: () => void;
  /**
   * Whether the drawer takes focus as it mounts: true only when Preview
   * data has just opened it, so a remount on a step change leaves focus on
   * the step's heading.
   */
  takesFocusOnOpen: boolean;
  /** Called once the drawer has taken focus. */
  onFocused: () => void;
};

/** Every column's plan, from the picks, resolutions, and unmatched values. */
function usePreviewPlans(props: Readonly<Props>): PreviewColumnPlan[] {
  const { columns, flow, lookups } = props;
  const { picks, resolutions } = flow.state;
  const { unmatched } = flow;
  return useMemo(() => {
    return buildPreviewColumns({
      columns,
      picks,
      codeLists: lookups.codeLists,
      resolutions,
      unmatchedByColumnId:
        unmatched.status === "ready" ? unmatched.result : new Map(),
    });
  }, [columns, picks, resolutions, unmatched, lookups.codeLists]);
}

function useFocusRegionOnOpen({
  regionRef,
  takesFocusOnOpen,
  onFocused,
}: {
  regionRef: RefObject<HTMLElement | null>;
  takesFocusOnOpen: boolean;
  onFocused: () => void;
}): void {
  useEffect(
    function focusOpenedPreview() {
      if (takesFocusOnOpen) {
        regionRef.current?.focus();
        onFocused();
      }
    },
    [regionRef, takesFocusOnOpen, onFocused],
  );
}

/**
 * The preview drawer: the dataset's first rows as they would look if saved
 * now, open at any step. It takes focus when Preview data opens it and
 * closes on Escape; the flow returns focus to Preview data.
 */
export function ApplyPreviewDrawer(props: Readonly<Props>): ReactNode {
  const headingId = useId();
  const regionRef = useRef<HTMLElement>(null);
  const [isOnlyTouched, setIsOnlyTouched] = useState(false);
  const plans = usePreviewPlans(props);
  const rows = usePreviewRows({
    dataset: props.dataset,
    columns: plans,
    isEnabled: true,
  });
  useFocusRegionOnOpen({
    regionRef,
    takesFocusOnOpen: props.takesFocusOnOpen,
    onFocused: props.onFocused,
  });
  const shown = plans.flatMap((plan, index) => {
    return !isOnlyTouched || plan.isTouched ? [{ index, plan }] : [];
  });
  return (
    <section
      id={PREVIEW_DRAWER_ID}
      ref={regionRef}
      tabIndex={-1}
      aria-labelledby={headingId}
      className={css.applyPreviewDrawer}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          props.onClose();
        }
      }}
    >
      <PreviewDrawerHeader
        headingId={headingId}
        isOnlyTouched={isOnlyTouched}
        onOnlyTouchedChange={setIsOnlyTouched}
        onClose={props.onClose}
      />
      <div className={css.applyPreviewBody}>
        <PreviewDrawerBody rows={rows} shown={shown} />
      </div>
    </section>
  );
}
