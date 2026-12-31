import { useMutation } from "@avandar/query-hooks";
import { useForm } from "@avandar/ui/hooks";
import { Trans, useLingui } from "@lingui/react/macro";
import { Button, Loader, Stack, TextInput } from "@mantine/core";
import { matchesField } from "@mantine/form";
import { notifications } from "@mantine/notifications";
import { createFileRoute, redirect, useRouter } from "@tanstack/react-router";
import { z } from "zod";
import { AuthClient } from "@/clients/AuthClient/AuthClient";
import { getDesktopAuthorizePath } from "@/lib/auth/getDesktopAuthorizePath/getDesktopAuthorizePath";
import { updatePasswordAndSignIn } from "@/lib/auth/updatePasswordAndSignIn/updatePasswordAndSignIn";
import { useCaptcha } from "@/lib/captcha/useCaptcha";
import { useAuthErrorMessage } from "@/lib/hooks/auth/useAuthErrorMessage/useAuthErrorMessage";
import { isValidRedirectPath } from "@/utils/isValidRedirectPath/isValidRedirectPath";
import type { RunWithCaptchaToken } from "@/lib/captcha/captcha.types";

function useUpdatePasswordMutation(
  options: Readonly<{
    redirectTarget: string | undefined;
    runWithCaptchaToken: RunWithCaptchaToken;
  }>,
) {
  const { redirectTarget, runWithCaptchaToken } = options;
  const router = useRouter();
  const { t } = useLingui();
  const authErrorToMessage = useAuthErrorMessage();
  return useMutation({
    mutationFn: async (values: {
      password: string;
      confirmPassword: string;
    }) => {
      await updatePasswordAndSignIn({
        password: values.password,
        updatePassword: AuthClient.updatePassword,
        signIn: AuthClient.signIn,
        runWithCaptchaToken,
      });
    },
    onSuccess: () => {
      if (redirectTarget && isValidRedirectPath(redirectTarget)) {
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
        message: authErrorToMessage(error),
        color: "danger",
      });
    },
  });
}

function useUpdatePasswordForm(redirectTarget: string | undefined) {
  const { t } = useLingui();
  const { captchaWidget, runWithCaptchaToken } = useCaptcha();
  const [sendUpdatedPassword, isPasswordUpdatePending] =
    useUpdatePasswordMutation({ redirectTarget, runWithCaptchaToken });

  const form = useForm({
    initialValues: {
      password: "",
      confirmPassword: "",
    },
    validate: {
      confirmPassword: matchesField("password", t`Passwords do not match`),
    },
  });

  const onFormSubmit = form.onSubmit(async (values) => {
    if (isPasswordUpdatePending) {
      return;
    }
    sendUpdatedPassword(values);
  });

  return { form, onFormSubmit, isPasswordUpdatePending, captchaWidget };
}

/** Shows the password update form for eligible sessions. */
export const Route = createFileRoute("/update-password")({
  component: UpdatePasswordPage,
  validateSearch: z.object({
    redirect: z.string().optional().catch("/"),
  }),
  beforeLoad: async ({ search }) => {
    const session = await AuthClient.getCurrentSession();
    if (!session?.user) {
      throw redirect({
        to: "/signin",
        search: { redirect: getDesktopAuthorizePath(search.redirect) },
      });
    }
  },
});

function UpdatePasswordPage() {
  const { user } = Route.useRouteContext();
  const searchParams = Route.useSearch();
  const { t } = useLingui();
  const { form, onFormSubmit, isPasswordUpdatePending, captchaWidget } =
    useUpdatePasswordForm(searchParams.redirect);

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
          {...form.getInputProps("password")}
        />
        <TextInput
          required
          label={t`Confirm Password`}
          name="confirmPassword"
          type="password"
          {...form.getInputProps("confirmPassword")}
        />
        <Button type="submit" disabled={isPasswordUpdatePending}>
          <Trans>Update password</Trans>
          {isPasswordUpdatePending ? <Loader /> : null}
        </Button>
      </Stack>
      {captchaWidget}
    </form>
  );
}
