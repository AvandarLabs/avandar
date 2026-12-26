import { Trans } from "@lingui/react/macro";
import { Button } from "@mantine/core";
import { IconArrowLeft } from "@tabler/icons-react";
import css from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogListingDetail/DataCatalogListingDetail.module.css";
import type { ReactNode } from "react";

type Props = {
  onBack: () => void;
};

/** Back button shown on narrow viewports where detail replaces the list. */
export function DataCatalogListingDetailBackButton({
  onBack,
}: Props): ReactNode {
  return (
    <Button
      variant="subtle"
      color="neutral"
      size="compact-sm"
      className={css.dataCatalogListingDetailBack}
      leftSection={
        <IconArrowLeft
          size={14}
          aria-hidden
          className={css.dataCatalogListingDetailBackIcon}
        />
      }
      onClick={onBack}
    >
      <Trans>All results</Trans>
    </Button>
  );
}
