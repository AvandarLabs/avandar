import { Trans } from "@lingui/react/macro";
import { Loader, Text, Title } from "@mantine/core";
import { CaseTypeGrid } from "@/views/OntologyDesignerApp/CaseTypeHome/CaseTypeGrid/CaseTypeGrid";
import css from "@/views/OntologyDesignerApp/CaseTypeHome/CaseTypeHome.module.css";
import type { ReactNode } from "react";

/** Public type for case type home item. */
export type CaseTypeHomeItem = {
  id: string;
  name: string;
  description: string | undefined;
};

type Props = {
  caseTypes: readonly CaseTypeHomeItem[];
  /** Omitted when the user cannot create case types. */
  onCreate?: () => void;
  /** Set while a case type cannot be created yet, to disable the card. */
  isCreateDisabled?: boolean;
  onOpenCaseType: (caseType: CaseTypeHomeItem) => void;
  /** Omitted when the caller does not support deleting case types. */
  onDeleteCaseType?: (caseType: CaseTypeHomeItem) => void;
  isLoading?: boolean;
};

/**
 * Case Manager home: a card grid of case types, plus a dashed create card
 * when the caller handles creation.
 */
export function CaseTypeHome({
  caseTypes,
  onCreate,
  isCreateDisabled = false,
  onOpenCaseType,
  onDeleteCaseType,
  isLoading = false,
}: Readonly<Props>): ReactNode {
  return (
    <div className={css.page}>
      <header className={css.header}>
        <Title order={2} fw={650}>
          <Trans>Case types</Trans>
        </Title>
        <Text c="dimmed" maw={560}>
          <Trans>Each case type is a kind of record you manage.</Trans>
        </Text>
      </header>
      {isLoading ? (
        <Loader m="md" size="sm" />
      ) : (
        <CaseTypeGrid
          caseTypes={caseTypes}
          onCreate={onCreate}
          isCreateDisabled={isCreateDisabled}
          onOpenCaseType={onOpenCaseType}
          onDeleteCaseType={onDeleteCaseType}
        />
      )}
    </div>
  );
}
