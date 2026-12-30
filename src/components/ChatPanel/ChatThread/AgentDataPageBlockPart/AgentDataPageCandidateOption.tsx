import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { Radio } from "@mantine/core";
import type { AgentDataPageCandidate } from "@/lib/agent/dataAgent/dataPages/resolveAgentDataPageTarget";
import type { ReactNode } from "react";

/** One data page choice: its name, with chart count and last edit. */
export function AgentDataPageCandidateOption({
  candidate,
}: {
  candidate: AgentDataPageCandidate;
}): ReactNode {
  const { t, i18n } = useLingui();
  const { chartCount, updatedAt } = candidate;
  const updatedDate = updatedAt ? new Date(updatedAt) : undefined;
  const editedDate =
    updatedDate === undefined || Number.isNaN(updatedDate.getTime())
      ? undefined
      : i18n.date(updatedDate, { dateStyle: "medium" });
  const facts = [
    chartCount === undefined
      ? undefined
      : plural(chartCount, { one: "# chart", other: "# charts" }),
    editedDate === undefined ? undefined : t`edited ${editedDate}`,
  ].filter((fact) => {
    return fact !== undefined;
  });
  return (
    <Radio
      value={candidate.id}
      label={candidate.name}
      description={facts.length > 0 ? facts.join(" · ") : undefined}
    />
  );
}
