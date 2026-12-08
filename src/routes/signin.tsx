import { useMutation } from "@avandar/query-hooks";
import { Link } from "@avandar/ui";
import { Trans, useLingui } from "@lingui/react/macro";
import { useForm } from "@mantine/form";
import {
  createFileRoute,
  redirect,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";
import { AuthClient } from "@/clients/AuthClient/AuthClient";
import { getAuthErrorKindFromError } from "@/clients/AuthClient/getAuthErrorKindFromError/getAuthErrorKindFromError";
import { SignInForm } from "@/components/forms/SignInForm";
import { AuthLayout } from "@/components/layouts/AuthLayout";
import { AuthFooter } from "@/components/layouts/AuthLayout/AuthFooter";
import { useCaptcha } from "@/lib/captcha/useCaptcha";
import { useAuthErrorMessage } from "@/lib/hooks/auth/useAuthErrorMessage/useAuthErrorMessage";
import { isValidRedirectPath } from "@/utils/isValidRedirectPath/isValidRedirectPath";
import type { CaptchaController } from "@/lib/captcha/captcha.types";
import type { UseFormReturnType } from "@mantine/form";

// TODO(jpsyx): move this to some shared utility file.
export const Route = createFileRoute("/signin")({
  component: SignInPage,
  validateSearch: z.object({
    redirect: z.string().optional().catch("/"),
  }),
  beforeLoad: async ({ search }) => {
    const session = await AuthClient.getCurrentSession();
    if (session?.user) {
      // if we're already authenticated and there's a valid redirect,
      // let's go to it
      if (search.redirect && isValidRedirectPath(search.redirect)) {
        throw redirect({ to: search.redirect });
      }
      throw redirect({ to: "/" });
    }
  },
});

/**
 * The sign-in request's mutation state, plus the captcha widget and any captcha
 * failure.
 */
type SignInRequestController = {
  sendSignInRequest: (values: { email: string; password: string }) => void;
  isSignInPending: boolean;
  captchaWidget: CaptchaController["captchaWidget"];
  captchaErrorMessage: string | undefined;
};

/**
 * Sends the sign-in request through the captcha check, and calls `onSignedIn`
 * on success. A captcha failure is returned as a message for the form to show
 * above its fields. Any other failure is set as the error on the password
 * field of `form`. Called only by `useSignInForm`, which renders the returned
 * `captchaWidget`.
 */
function useSignInRequest(
  options: Readonly<{
    form: UseFormReturnType<{ email: string; password: string }>;
    onSignedIn: () => void;
  }>,
): SignInRequestController {
  const { form, onSignedIn } = options;
  const { captchaWidget, runWithCaptchaToken } = useCaptcha();
  const authErrorToMessage = useAuthErrorMessage();
  const [captchaErrorMessage, setCaptchaErrorMessage] = useState<string>();

  const [sendSignInRequest, isSignInPending] = useMutation({
    mutationFn: (values: { email: string; password: string }) => {
      return runWithCaptchaToken((captchaToken) => {
        return AuthClient.signIn({
          email: values.email,
          password: values.password,
          captchaToken,
        });
      });
    },
    onSuccess: onSignedIn,
    onError: (error) => {
      if (getAuthErrorKindFromError(error) === "captcha-failed") {
        setCaptchaErrorMessage(authErrorToMessage(error));
        return;
      }
      form.setFieldError("password", authErrorToMessage(error));
    },
  });

  return {
    sendSignInRequest: (values) => {
      setCaptchaErrorMessage(undefined);
      sendSignInRequest(values);
    },
    isSignInPending,
    captchaWidget,
    captchaErrorMessage,
  };
}

function useSignInForm(redirectTarget: string | undefined) {
  const router = useRouter();
  const navigate = useNavigate();
  const form = useForm({
    mode: "uncontrolled",
    initialValues: {
      email: "",
      password: "",
    },
  });
  const {
    sendSignInRequest,
    isSignInPending,
    captchaWidget,
    captchaErrorMessage,
  } = useSignInRequest({
    form,
    onSignedIn: () => {
      if (redirectTarget) {
        navigate({ to: redirectTarget });
      } else {
        router.invalidate();
      }
    },
  });

  const onFormSubmit = form.onSubmit(async (values) => {
    if (isSignInPending) {
      return;
    }
    sendSignInRequest(values);
  });

  return {
    form,
    onFormSubmit,
    isSignInPending,
    captchaWidget,
    captchaErrorMessage,
  };
}

function SignInPage() {
  const searchParams = Route.useSearch();
  const { t } = useLingui();
  const {
    form,
    onFormSubmit,
    isSignInPending,
    captchaWidget,
    captchaErrorMessage,
  } = useSignInForm(searchParams.redirect);

  return (
    <AuthLayout
      title={t`Welcome back!`}
      subtitle={
        <>
          <span>
            <Trans>Don&apos;t have an account yet?</Trans>
          </span>
          <Link to="/register">
            <Trans>Create account</Trans>
          </Link>
        </>
      }
      footer={<AuthFooter />}
    >
      <SignInForm
        form={form}
        isSignInPending={isSignInPending}
        onSubmit={onFormSubmit}
        captchaWidget={captchaWidget}
        captchaErrorMessage={captchaErrorMessage}
      />
    </AuthLayout>
  );
}
