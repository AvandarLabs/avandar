import { useLingui } from "@lingui/react/macro";
import { Table } from "@mantine/core";
import type { RunSummary } from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";

type Props = Readonly<{ summary: RunSummary }>;

/** The five counts a person agrees to: rows, addresses, and lookups. */
export function RunSummaryFacts({ summary }: Props): JSX.Element {
  const { t, i18n } = useLingui();
  const facts = [
    { label: t`Rows`, value: summary.rowCount },
    { label: t`Distinct addresses`, value: summary.distinctAddressCount },
    // Includes addresses that were looked up and had no match.
    { label: t`Already looked up`, value: summary.alreadyFoundCount },
    { label: t`Lookups this run needs`, value: summary.lookupsNeededCount },
    { label: t`Lookups left this month`, value: summary.remainingLookups },
  ];
  return (
    <Table
      aria-label={t`What this run covers`}
      withRowBorders={false}
      verticalSpacing={4}
    >
      <Table.Tbody>
        {facts.map((fact) => {
          return (
            <Table.Tr key={fact.label}>
              <Table.Th scope="row" fw={400} c="dimmed">
                {fact.label}
              </Table.Th>
              <Table.Td ta="right">{i18n.number(fact.value)}</Table.Td>
            </Table.Tr>
          );
        })}
      </Table.Tbody>
    </Table>
  );
}
