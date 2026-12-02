import { useLingui } from "@lingui/react/macro";
import { Spoiler, Stack, Text } from "@mantine/core";
import css from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogListingDetail/DataCatalogListingDetail.module.css";
import type { ReactNode } from "react";

/**
 * How tall the description runs before "Show more": about six lines of
 * small text, enough to read what a dataset is without pushing its facts
 * below the fold.
 */
const DESCRIPTION_MAX_HEIGHT = 130;

type Props = {
  description: string;
  isExpanded: boolean;
};

/**
 * The listing's description. In the pane it folds after a few lines so the
 * facts stay above the fold. Full screen has the room to show all of it.
 */
export function DataCatalogListingDescription({
  description,
  isExpanded,
}: Props): ReactNode {
  const { t } = useLingui();
  const text = (
    <Text size="sm" className={css.dataCatalogListingDetailDescription}>
      {description}
    </Text>
  );
  if (isExpanded) {
    return <Stack maw="70ch">{text}</Stack>;
  }
  return (
    <Spoiler
      maxHeight={DESCRIPTION_MAX_HEIGHT}
      showLabel={t`Show more`}
      hideLabel={t`Show less`}
      maw="70ch"
      classNames={{ control: css.dataCatalogListingDetailSpoilerControl }}
    >
      {text}
    </Spoiler>
  );
}
