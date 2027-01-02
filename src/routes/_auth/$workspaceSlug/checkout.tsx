import { useQuery } from "@avandar/query-hooks";
import { Center, Container, Paper, Stack } from "@mantine/core";
import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { z } from "zod";
import { APIClient } from "@/clients/APIClient";
import { WorkspaceClient } from "@/clients/WorkspaceClient";
import { CheckoutSuccessContent } from "@/components/CheckoutSuccessContent";
import { AppSlate } from "@/components/layouts/AppSlate/AppSlate";
import { AppLinks } from "@/config/AppLinks/AppLinks";
import { useCurrentUser } from "@/hooks/users/useCurrentUser";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";

const searchSchema = z.object({
  success: z.boolean().optional(),
  checkout_id: z.uuid().optional(),
});

function useSyncWorkspaceSubscription(): void {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const user = useCurrentUser();
  const workspace = useCurrentWorkspace();

  const [subscriptions] = useQuery({
    queryKey: ["subscriptions", "fetch-and-sync", user?.id],
    queryFn: async () => {
      if (!user?.id) {
        return undefined;
      }
      // TODO(jpsyx): this should be a POST request and should be
      // done with the useMutation hook.
      const data = await APIClient.get({
        route: "subscriptions/fetch-and-sync",
        queryParams: {
          userId: user.id,
        },
      });
      return data.subscriptions;
    },
    enabled: !!user,
  });

  useEffect(
    function navigateAfterCheckout() {
      if (!subscriptions) {
        return;
      }
      const hasWorkspaceSubscription = subscriptions.some((sub) => {
        return sub.workspace_id === workspace.id;
      });
      if (hasWorkspaceSubscription) {
        queryClient.invalidateQueries({
          queryKey: [WorkspaceClient.getClientName()],
        });
        navigate(AppLinks.workspaceHome(workspace.slug));
      }
    },
    [subscriptions, workspace.id, workspace.slug, navigate, queryClient],
  );
}

/**
 * Registers the `_auth/$workspaceSlug/checkout` route and its page component.
 */
export const Route = createFileRoute("/_auth/$workspaceSlug/checkout")({
  validateSearch: searchSchema,
  beforeLoad: ({ search }) => {
    if (!search.success) {
      throw redirect({ to: "/" });
    }
  },
  component: CheckoutPage,
});

function CheckoutPage() {
  const navigate = useNavigate();
  const { success } = Route.useSearch();
  useSyncWorkspaceSubscription();

  // This shouldn't be reached due to beforeLoad redirect
  return (
    <AppSlate>
      <Container size="sm" py="xl">
        <Center h="100%">
          <Paper
            p="xl"
            radius="md"
            shadow="sm"
            withBorder
            bg="white"
            w="100%"
            maw={500}
          >
            <Stack gap="lg" align="center" ta="center">
              {success === true ? (
                <CheckoutSuccessContent
                  onContinue={() => {
                    navigate({ to: "/" });
                  }}
                />
              ) : null}
            </Stack>
          </Paper>
        </Center>
      </Container>
    </AppSlate>
  );
}
