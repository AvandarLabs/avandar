import { useMutation } from "@avandar/query-hooks";
import { Trans, useLingui } from "@lingui/react/macro";
import { Button, Loader, Stack, TextInput } from "@mantine/core";
import { useForm } from "@mantine/form";
import { notifications } from "@mantine/notifications";
import { createFileRoute, redirect, useRouter } from "@tanstack/react-router";
import { z } from "zod";
import { AuthClient } from "@/clients/AuthClient/AuthClient";

function useUpdatePasswordMutation(redirectTarget: string | undefined) {
  const router = useRouter();
  const { t } = useLingui();
  return useMutation({
    mutationFn: async (values: {
      password: string;
      confirmPassword: string;
    }) => {
      const { user: updatedUser } = await AuthClient.updatePassword(
        values.password,
      );
      if (updatedUser?.email) {
        // After updating password, sign in with the new password
        await AuthClient.signIn({
          email: updatedUser.email,
          password: values.password,
        });
      }
    },
    onSuccess: () => {
      if (redirectTarget) {
        router.history.push(redirectTarget);
      } else {
        router.navigate({ to: "/" });
      }
      notifications.show({
        title: t`Password updated successfully`,
        message: t`You can start using your new password now`,
        color: "success",
      });
    },
    onError: (error) => {
      notifications.show({
        title: t`Password update failed`,
        message: error.message,
        color: "danger",
      });
    },
  });
}

function useUpdatePasswordForm(redirectTarget: string | undefined) {
  const { t } = useLingui();
  const [sendUpdatedPassword, isPasswordUpdatePending] =
    useUpdatePasswordMutation(redirectTarget);

  const form = useForm({
    mode: "uncontrolled",
    initialValues: {
      password: "",
      confirmPassword: "",
    },
    validate: {
      confirmPassword: (value: string, formValues: { password: string }) => {
        return value !== formValues.password
          ? t`Passwords do not match`
          : undefined;
      },
    },
  });

  const onFormSubmit = form.onSubmit(async (values) => {
    if (isPasswordUpdatePending) {
      return;
    }
    sendUpdatedPassword(values);
  });

  return { form, onFormSubmit, isPasswordUpdatePending };
}

/** Shows the password update form for eligible sessions. */
export const Route = createFileRoute("/update-password")({
  component: UpdatePasswordPage,
  validateSearch: z.object({
    redirect: z.string().optional().catch("/"),
  }),
  beforeLoad: async () => {
    const session = await AuthClient.getCurrentSession();
    if (!session?.user) {
      throw redirect({ to: "/signin" });
    }
  },
});

function UpdatePasswordPage() {
  const { user } = Route.useRouteContext();
  const searchParams = Route.useSearch();
  const { t } = useLingui();
  const { form, onFormSubmit, isPasswordUpdatePending } = useUpdatePasswordForm(
    searchParams.redirect,
  );

  if (!user) {
    return <Loader />;
  }

  return (
    <form onSubmit={onFormSubmit}>
      <Trans>Updating password for {user.email}</Trans>
      <Stack>
        <TextInput
          required
          label={t`Password`}
          name="password"
          type="password"
          key={form.key("password")}
          {...form.getInputProps("password")}
        />
        <TextInput
          required
          label={t`Confirm Password`}
          name="confirmPassword"
          type="password"
          key={form.key("confirmPassword")}
          {...form.getInputProps("confirmPassword")}
        />
        <Button type="submit" disabled={isPasswordUpdatePending}>
          <Trans>Update password</Trans>
          {isPasswordUpdatePending ? <Loader /> : null}
        </Button>
      </Stack>
    </form>
  );
}
