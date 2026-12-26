import { useLingui } from "@lingui/react/macro";
import { AppViewRail } from "@/components/layouts/AppView/AppViewRail/AppViewRail";
import { DataCatalogMetadataChips } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogMetadataChips/DataCatalogMetadataChips";
import type { ReactNode } from "react";

/** How many keywords show before "+{n} more" reveals the rest. */
const NUM_KEYWORDS_SHOWN = 8;

type Props = {
  topics: readonly string[];
  keywords: readonly string[];
  onSelectTopic: (domain: string) => void;
  onAddKeyword: (tag: string) => void;
};

/**
 * The topics and keywords facts, each a run of chips that narrow the catalog
 * to the clicked value. A fact with no values is not rendered.
 */
export function DataCatalogAboutChipFacts({
  topics,
  keywords,
  onSelectTopic,
  onAddKeyword,
}: Props): ReactNode {
  const { t } = useLingui();
  return (
    <>
      {topics.length > 0 ? (
        <AppViewRail.Fact label={t`Topics`}>
          <DataCatalogMetadataChips
            values={topics}
            getActionLabel={(topic) => {
              return t`Show datasets in ${topic}`;
            }}
            onSelect={onSelectTopic}
          />
        </AppViewRail.Fact>
      ) : null}
      {keywords.length > 0 ? (
        <AppViewRail.Fact label={t`Keywords`}>
          <DataCatalogMetadataChips
            values={keywords}
            numVisible={NUM_KEYWORDS_SHOWN}
            getActionLabel={(keyword) => {
              return t`Show datasets tagged ${keyword}`;
            }}
            onSelect={onAddKeyword}
          />
        </AppViewRail.Fact>
      ) : null}
    </>
  );
}
