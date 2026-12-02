import { Container, Stack } from "@mantine/core";
import { AppSlate } from "@/components/layouts/AppSlate/AppSlate";
import type { Workspace } from "$/models/Workspace/Workspace";
import { WorkspaceHomeHeader } from "./WorkspaceHomeHeader";
import { WorkspaceHomeNextSteps } from "./WorkspaceHomeNextSteps";

type Props = {
  workspace: Workspace.WithSubscription;
};

/** Landing view for a workspace, showing greeting and next-step links. */
export function WorkspaceHomeView({ workspace }: Readonly<Props>): JSX.Element {
  return (
    <AppSlate title={workspace.name}>
      <Container ta="left" py={{ base: "xl", md: "xxl", xl: "xxxl" }} size="lg">
        <Stack gap="xl">
          <WorkspaceHomeHeader />
          <WorkspaceHomeNextSteps workspaceSlug={workspace.slug} />
        </Stack>
      </Container>
    </AppSlate>
  );
}
