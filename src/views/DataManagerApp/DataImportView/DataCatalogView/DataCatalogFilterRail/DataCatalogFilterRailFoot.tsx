import { Trans } from "@lingui/react/macro";
import { Text, UnstyledButton } from "@mantine/core";
import { BetaBadge } from "@/components/badges/BetaBadge/BetaBadge";
import {
  FEATUREBASE_FEATURE_REQUEST_BOARD,
  openFeaturebaseFeedbackWidget,
} from "@/components/buttons/FeedbackButton/openFeaturebaseFeedbackWidget";
import css from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogFilterRail/DataCatalogFilterRail.module.css";
import type { ReactNode } from "react";

/** Beta notice and dataset request link at the foot of the filter rail. */
export function DataCatalogFilterRailFoot(): ReactNode {
  return (
    <Text size="xs" c="dimmed" className={css.dataCatalogFilterRailFoot}>
      <Trans>
        The catalog is in <BetaBadge size="xs" withTooltip={false} /> and grows
        from what people ask for. Missing a dataset?{" "}
        <UnstyledButton
          type="button"
          className={css.dataCatalogFilterRailRequestLink}
          onClick={() => {
            openFeaturebaseFeedbackWidget({
              boardName: FEATUREBASE_FEATURE_REQUEST_BOARD,
            });
          }}
        >
          Request one
        </UnstyledButton>
      </Trans>
    </Text>
  );
}
