import { Trans } from "@lingui/react/macro";
import { Button } from "@mantine/core";
import { IconChevronDown } from "@tabler/icons-react";
import css from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogListingDetail/DataCatalogListingDetail.module.css";
import type { ReactNode } from "react";

type Props = {
  isOpen: boolean;
  onToggle: () => void;
};

/** The disclosure's button, its chevron turning as it opens. */
export function DataCatalogTechnicalDetailsToggle({
  isOpen,
  onToggle,
}: Props): ReactNode {
  return (
    <Button
      variant="subtle"
      color="neutral"
      size="compact-xs"
      rightSection={
        <IconChevronDown
          size={14}
          aria-hidden
          className={
            isOpen
              ? css.dataCatalogListingDetailChevronOpen
              : css.dataCatalogListingDetailChevronClosed
          }
        />
      }
      aria-expanded={isOpen}
      onClick={onToggle}
    >
      <Trans>Technical details</Trans>
    </Button>
  );
}
