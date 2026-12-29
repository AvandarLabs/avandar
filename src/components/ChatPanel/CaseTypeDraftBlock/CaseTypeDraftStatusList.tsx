import { Trans, useLingui } from "@lingui/react/macro";
import { Badge, Text } from "@mantine/core";
import { StatusBadge } from "@/components/caseStatuses/StatusBadge/StatusBadge";
import css from "./CaseTypeDraftCard.module.css";
import type { ConceptStatus } from "$/models/ontology/ConceptStatus/ConceptStatus";

type Props = {
  statusSet: ConceptStatus.SetValue;
};

/** Read-only preview list of proposed case statuses and their descriptions. */
export function CaseTypeDraftStatusList({
  statusSet,
}: Readonly<Props>): React.ReactNode {
  const { t } = useLingui();

  return (
    <ul className={css.statusList} aria-label={t`Proposed statuses`}>
      {statusSet.statuses.map((status) => {
        return (
          <li key={status.id} className={css.statusRow}>
            <div className={css.statusRowName}>
              {/* The description shows below, so no tooltip repeats it. */}
              <StatusBadge
                name={status.name}
                color={status.color}
                withTooltip={false}
              />
              {status.id === statusSet.defaultStatusId ? (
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
              <Text size="xs" c="dimmed">
                {status.description}
              </Text>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
