import { useMutation } from "@avandar/query-hooks";
import { Link } from "@avandar/ui";
import { useForm } from "@avandar/ui/hooks";
import { Trans, useLingui } from "@lingui/react/macro";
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
import { useDesktopAuthorizePath } from "@/lib/auth/useDesktopAuthorizePath";
import { useCaptchaAuthRequest } from "@/lib/captcha/useCaptchaAuthRequest/useCaptchaAuthRequest";
import { isValidRedirectPath } from "@/utils/isValidRedirectPath/isValidRedirectPath";
import type { SignInFormValues } from "@/components/forms/SignInForm";
import type { CaptchaController } from "@/lib/captcha/captcha.types";
import type { FormType } from "@avandar/ui/hooks";

/**
 * The sign-in request's mutation state, plus the captcha widget and any captcha
 * failure.
 */
type SignInRequestController = {
  sendSignInRequest: (values: SignInFormValues) => void;
  isSignInPending: boolean;
  captchaWidget: CaptchaController["captchaWidget"];
  captchaErrorMessage: string | undefined;
};

/**
 * Sends the sign-in request through the captcha check, and calls `onSignedIn`
 * on success. A captcha failure is returned as a message for the form to show
 * above its fields. Any other failure is set as the error on the password
 * field of `form`. Called only by `useSignInForm`. The returned `captchaWidget`
 * is rendered by `SignInForm`.
 */
function useSignInRequest(
  options: Readonly<{
    form: FormType<SignInFormValues>;
    onSignedIn: () => void;
  }>,
): SignInRequestController {
  const { form, onSignedIn } = options;
  const {
    captchaWidget,
    runWithCaptchaToken,
    captchaErrorMessage,
    clearCaptchaErrorMessage,
    onAuthError,
  } = useCaptchaAuthRequest((failure) => {
    form.setFieldError("password", failure.message);
  });

  const [sendSignInRequest, isSignInPending] = useMutation({
    mutationFn: (values: SignInFormValues) => {
      return runWithCaptchaToken((captchaToken) => {
        return AuthClient.signIn({
          email: values.email,
          password: values.password,
          captchaToken,
        });
      });
    },
    onSuccess: onSignedIn,
    onError: onAuthError,
  });

  return {
    sendSignInRequest: (values) => {
      clearCaptchaErrorMessage();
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
      if (redirectTarget && isValidRedirectPath(redirectTarget)) {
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

// TODO(jpsyx): move this to some shared utility file.
/** Loads the sign-in form and its route checks. */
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

function SignInPage() {
  const searchParams = Route.useSearch();
  const desktopAuthorizePath = useDesktopAuthorizePath();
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
          <Link to="/register" search={{ redirect: desktopAuthorizePath }}>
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
