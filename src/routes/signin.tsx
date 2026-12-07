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
import { z } from "zod";
import { AuthClient } from "@/clients/AuthClient/AuthClient";
import { SignInForm } from "@/components/forms/SignInForm";
import { AuthLayout } from "@/components/layouts/AuthLayout";
import { AuthFooter } from "@/components/layouts/AuthLayout/AuthFooter";
import { useCaptcha } from "@/lib/captcha/useCaptcha";
import { useAuthErrorMessage } from "@/lib/hooks/auth/useAuthErrorMessage";
import { isValidRedirectPath } from "@/utils/isValidRedirectPath/isValidRedirectPath";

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

function useSignInForm(redirectTarget: string | undefined) {
  const router = useRouter();
  const navigate = useNavigate();
  const { captchaWidget, runWithCaptchaToken } = useCaptcha();
  const authErrorToMessage = useAuthErrorMessage();
  const form = useForm({
    mode: "uncontrolled",
    initialValues: {
      email: "",
      password: "",
    },
  });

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
    onSuccess: () => {
      if (redirectTarget) {
        navigate({ to: redirectTarget });
      } else {
        router.invalidate();
      }
    },
    onError: (error) => {
      form.setFieldError("password", authErrorToMessage(error));
    },
  });

  const onFormSubmit = form.onSubmit(async (values) => {
    if (isSignInPending) {
      return;
    }
    sendSignInRequest(values);
  });

  return { form, onFormSubmit, isSignInPending, captchaWidget };
}

function SignInPage() {
  const searchParams = Route.useSearch();
  const { t } = useLingui();
  const { form, onFormSubmit, isSignInPending, captchaWidget } = useSignInForm(
    searchParams.redirect,
  );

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
      />
    </AuthLayout>
  );
}
