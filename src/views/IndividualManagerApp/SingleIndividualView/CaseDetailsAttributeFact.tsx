import { useLingui } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import { AppViewRail } from "@/components/layouts/AppView/AppViewRail/AppViewRail";
import css from "@/views/IndividualManagerApp/SingleIndividualView/CaseDetailsRail.module.css";
import { RecordFieldValue } from "@/views/IndividualManagerApp/SingleIndividualView/RecordFieldValue/RecordFieldValue";
import type { CaseDetailsRow } from "@/views/IndividualManagerApp/SingleIndividualView/CaseDetailsRail";
import type { ReactNode } from "react";

type Props = {
  attribute: CaseDetailsRow;
};

/**
 * Renders one case field fact and its dataset source list in
 * `CaseDetailsRail`.
 */
export function CaseDetailsAttributeFact({
  attribute,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();

  return (
    <AppViewRail.Fact label={attribute.name}>
      <RecordFieldValue
        fieldName={attribute.name}
        valueShape={attribute.valueShape}
        bucketGrain={attribute.bucketGrain}
        dataType={attribute.dataType}
        value={attribute.value}
      />
      {attribute.sourceNames.length > 0 ? (
        <ul
          role="list"
          aria-label={t`Sources of ${attribute.name}`}
          className={css.sourceList}
        >
          {attribute.sourceNames.map((sourceName, index) => {
            return (
              <Text
                component="li"
                key={`${index}-${sourceName}`}
                size="xs"
                c="dimmed"
              >
                {sourceName}
              </Text>
            );
          })}
        </ul>
      ) : null}
    </AppViewRail.Fact>
  );
}
