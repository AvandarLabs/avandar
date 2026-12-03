import { Plural, Trans } from "@lingui/react/macro";
import { Badge, Text } from "@mantine/core";
import { StatusBadge } from "@/components/caseStatuses/StatusBadge/StatusBadge";
import css from "@/views/OntologyDesignerApp/ConceptMetaView/CaseTypeStatusList/CaseTypeStatusList.module.css";
import type { ConceptStatus } from "$/models/ontology/ConceptStatus/ConceptStatus";
import type { ReactNode } from "react";

type Props = {
  status: ConceptStatus.T;
  isDefault: boolean;
  recordCount: number | undefined;
};

/** Single status row rendered by `CaseTypeStatusList`. */
export function CaseTypeStatusListRow(props: Readonly<Props>): ReactNode {
  const { status, isDefault } = props;
  return (
    <li className={css.caseTypeStatusListRow}>
      <div className={css.caseTypeStatusListName}>
        <StatusBadge
          name={status.name}
          color={status.color}
          withTooltip={false}
        />
        {isDefault ? (
          <Badge
            variant="outline"
            color="neutral"
            radius="sm"
            size="sm"
            tt="none"
            fw={500}
          >
            <Trans>Default</Trans>
          </Badge>
        ) : null}
      </div>
      {status.description ? (
        <Text size="sm" c="dimmed">
          {status.description}
        </Text>
      ) : null}
      {props.recordCount === undefined ? null : (
        <Text size="sm" c="dimmed" className={css.caseTypeStatusListCount}>
          <Plural value={props.recordCount} one="# record" other="# records" />
        </Text>
      )}
    </li>
  );
}
