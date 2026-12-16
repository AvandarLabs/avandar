import { Trans } from "@lingui/react/macro";
import { Text, Title } from "@mantine/core";
import css from "@/views/OntologyDesignerApp/ConceptCreatorView/ConceptCreatorView.module.css";

/** Page header rendered at the top of `ConceptCreatorView`. */
export function ConceptCreatorHeader(): JSX.Element {
  return (
    <header className={css.header}>
      <Title order={2} fw={650}>
        <Trans>New case type</Trans>
      </Title>
      <Text c="dimmed" size="sm" maw={520}>
        <Trans>
          Name this case type and say where its fields come from. Map columns
          from existing datasets, or add fields to fill in by hand.
        </Trans>
      </Text>
    </header>
  );
}
