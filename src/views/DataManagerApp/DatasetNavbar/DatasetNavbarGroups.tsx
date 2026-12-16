import { NavLinkList } from "@avandar/ui";
import { useLingui } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import { useMemo } from "react";
import css from "@/views/DataManagerApp/DatasetNavbar/DatasetNavbar.module.css";
import type { DatasetSource } from "$/models/datasets/DatasetSource/DatasetSource";
import type {
  DatasetGroup,
  DatasetNavbarLink,
} from "@/views/DataManagerApp/DatasetNavbar/datasetNavbarLinkHelpers";
import type { ReactNode } from "react";

type Props = {
  datasetGroups: readonly DatasetGroup[];
  dictionaryLinks: readonly DatasetNavbarLink[];
  crosswalkLinks: readonly DatasetNavbarLink[];
  isGrouped: boolean;
};

type NavbarSection = {
  key: string;
  title: string;
  links: readonly DatasetNavbarLink[];
};

function useSourceGroupLabels(): Record<DatasetSource.SourceType, string> {
  const { t } = useLingui();
  // The short form that heads a run of datasets from the same source. A
  // heading sits over a list, so it drops the singular noun a fact line
  // carries: "CSV" over three files rather than "CSV file".
  return useMemo(() => {
    return {
      csv_file: t`CSV`,
      google_sheets: t`Google Sheets`,
      open_data: t`Open data`,
      pdf_file: t`PDF`,
      postgres_table: t`Database`,
      virtual: t`Derived`,
      xlsx_file: t`Excel`,
    };
  }, [t]);
}

function useNavbarSections(
  options: Readonly<Omit<Props, "isGrouped">>,
): NavbarSection[] {
  const { t } = useLingui();
  const sourceGroupLabels = useSourceGroupLabels();
  const { datasetGroups, dictionaryLinks, crosswalkLinks } = options;
  return [
    ...datasetGroups.map((group) => {
      return {
        key: group.sourceType,
        title: sourceGroupLabels[group.sourceType],
        links: group.links,
      };
    }),
    ...(dictionaryLinks.length > 0
      ? [
          {
            key: "dictionaries",
            title: t`Dictionaries`,
            links: dictionaryLinks,
          },
        ]
      : []),
    ...(crosswalkLinks.length > 0
      ? [{ key: "crosswalks", title: t`Crosswalks`, links: crosswalkLinks }]
      : []),
  ];
}

/**
 * Renders the grouped lists of datasets, dictionaries, and crosswalks inside
 * `DatasetNavbarBody`.
 */
export function DatasetNavbarGroups({
  datasetGroups,
  dictionaryLinks,
  crosswalkLinks,
  isGrouped,
}: Readonly<Props>): ReactNode {
  const sections = useNavbarSections({
    datasetGroups,
    dictionaryLinks,
    crosswalkLinks,
  });

  return (
    <>
      {sections.map((section) => {
        return (
          <div key={section.key} className={css.datasetNavbarGroup}>
            {isGrouped ? (
              <Text component="h4" className={css.datasetNavbarGroupTitle}>
                {section.title}
              </Text>
            ) : null}
            <NavLinkList
              links={section.links}
              gap={6}
              inactiveHoverColor="neutral.1"
            />
          </div>
        );
      })}
    </>
  );
}
