import { useLingui } from "@lingui/react/macro";
import { AppViewBody } from "@/components/layouts/AppView/AppViewBody/AppViewBody";
import { CaseActivityFeed } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CaseActivityFeed";
import { CaseDetailsRail } from "@/views/IndividualManagerApp/SingleIndividualView/CaseDetailsRail";
import { RecordFactsGroup } from "@/views/IndividualManagerApp/SingleIndividualView/RecordFactsGroup/RecordFactsGroup";
import css from "@/views/IndividualManagerApp/SingleIndividualView/SingleIndividualView.module.css";
import type { Individual } from "$/models/ontology/Individual/Individual";
import type { UserProfile } from "$/models/User/UserProfile";
import type {
  CaseDetailsLoadError,
  CaseDetailsRow,
} from "@/views/IndividualManagerApp/SingleIndividualView/CaseDetailsRail";
import type { ReactNode } from "react";

type Props = {
  individual: Individual.T;
  rows: readonly CaseDetailsRow[] | undefined;
  loadError: CaseDetailsLoadError | undefined;
  members: readonly UserProfile.WithRole[] | undefined;
  highlightedCommentId: string | undefined;
};

/**
 * Details band and scrolling activity feed rendered inside
 * `SingleIndividualView`.
 */
export function SingleIndividualViewBody({
  individual,
  rows,
  loadError,
  members,
  highlightedCommentId,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();

  return (
    <AppViewBody noPadding isFillHeight>
      <div className={css.column}>
        <section className={css.detailsBand} aria-label={t`Details`}>
          <CaseDetailsRail attributes={rows} loadError={loadError}>
            <RecordFactsGroup individual={individual} />
          </CaseDetailsRail>
        </section>
        <section className={css.activityPane} aria-label={t`Activity`}>
          <CaseActivityFeed
            workspaceId={individual.workspaceId}
            individualId={individual.id}
            members={members}
            highlightedCommentId={highlightedCommentId}
          />
        </section>
      </div>
    </AppViewBody>
  );
}
