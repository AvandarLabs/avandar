import { Trans } from "@lingui/react/macro";
import { Button, Container, Group, Stack, Text, Title } from "@mantine/core";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { match } from "ts-pattern";
import { z } from "zod";
import { AppSlate } from "@/components/layouts/AppSlate/AppSlate";
import { AppLinks } from "@/config/AppLinks/AppLinks";
import { Logger } from "@/utils/Logger";
import type { ReactElement } from "react";

const searchSchema = z.object({
  redirectReason: z.string().optional(),
});

// Shared by the "not found / access revoked" case and the default case, so
// a copy edit only has to happen in one place.
const NOT_FOUND_OR_ACCESS_REVOKED_MESSAGE: ReactElement = (
  <Trans>
    This workspace no longer exists or your access has been revoked. If you
    think this is a mistake, contact your workspace owner.
  </Trans>
);

/**
 * Registers the `_auth/(no-workspace)/invalid-workspace` route and its page
 * component.
 */
export const Route = createFileRoute("/_auth/(no-workspace)/invalid-workspace")(
  {
    validateSearch: searchSchema,
    component: InvalidWorkspacePage,
  },
);

function InvalidWorkspacePage() {
  const { redirectReason } = Route.useSearch();
  const navigate = useNavigate();

  useEffect(function logInvalidWorkspace() {
    Logger.log("Invalid workspace", {
      redirectReason,
    });
  }, [redirectReason]);

  return (
    <AppSlate>
      <Container ta="center" fluid py="xxxl">
        <Stack gap="md">
          <Title order={1}>
            <Trans>No workspace was found</Trans>
          </Title>
          <Text size="xl">
            {match(redirectReason)
              .with("NOT_FOUND_OR_ACCESS_REVOKED", () => {
                return NOT_FOUND_OR_ACCESS_REVOKED_MESSAGE;
              })
              .with("NO_SUBSCRIPTION", () => {
                return (
                  <Trans>
                    This workspace does not have a valid subscription.
                  </Trans>
                );
              })
              .otherwise(() => {
                return NOT_FOUND_OR_ACCESS_REVOKED_MESSAGE;
              })}
          </Text>
          <Group justify="center">
            <Button
              onClick={() => {
                void navigate({ to: AppLinks.home.to });
              }}
            >
              <Trans>Go to home</Trans>
            </Button>
          </Group>
        </Stack>
      </Container>
    </AppSlate>
  );
}
