import { Trans } from "@lingui/react/macro";
import { Button } from "@mantine/core";
import {
  FEATUREBASE_FEATURE_REQUEST_BOARD,
  openFeaturebaseFeedbackWidget,
} from "@/components/buttons/FeedbackButton/openFeaturebaseFeedbackWidget";
import type { ReactNode } from "react";

/** Button that opens the feature-request board to ask for a catalog dataset. */
export function DataCatalogRequestButton(): ReactNode {
  return (
    <Button
      variant="default"
      onClick={() => {
        openFeaturebaseFeedbackWidget({
          boardName: FEATUREBASE_FEATURE_REQUEST_BOARD,
        });
      }}
    >
      <Trans>Request a dataset</Trans>
    </Button>
  );
}
