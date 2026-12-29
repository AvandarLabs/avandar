import { Trans } from "@lingui/react/macro";
import { SimpleGrid, Stack, Title } from "@mantine/core";
import { IconDatabase, IconTable } from "@tabler/icons-react";
import { useNavigate } from "@tanstack/react-router";
import { AppLinks } from "@/config/AppLinks/AppLinks";
import { WorkspaceHomeStepCard } from "./WorkspaceHomeStepCard";

type Props = {
  workspaceSlug: string;
};

/** Renders the grid of onboarding action cards in `WorkspaceHomeView`. */
export function WorkspaceHomeNextSteps({
  workspaceSlug,
}: Readonly<Props>): JSX.Element {
  const navigate = useNavigate();

  return (
    <Stack gap="md">
      <Title order={2} size="h3" fw={600}>
        <Trans>Recommended next steps</Trans>
      </Title>
      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="lg">
        <WorkspaceHomeStepCard
          Icon={IconDatabase}
          title={<Trans>Upload a dataset</Trans>}
          description={
            <Trans>
              Import spreadsheets, connect to Google Sheets, or add data from
              other sources to start analyzing your information.
            </Trans>
          }
          buttonLabel={<Trans>Upload dataset</Trans>}
          onAction={() => {
            navigate(AppLinks.dataImport(workspaceSlug));
          }}
        />
        <WorkspaceHomeStepCard
          Icon={IconTable}
          title={<Trans>Explore your data</Trans>}
          description={
            <Trans>
              Use the Data Explorer to analyze your datasets, create
              visualizations, and discover insights from your data.
            </Trans>
          }
          buttonLabel={<Trans>Go to Data Explorer</Trans>}
          onAction={() => {
            navigate(AppLinks.dataExplorer(workspaceSlug));
          }}
        />
      </SimpleGrid>
    </Stack>
  );
}
