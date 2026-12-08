import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { useCallback } from "react";
import { getAuthErrorKindFromError } from "@/clients/AuthClient/getAuthErrorKindFromError/getAuthErrorKindFromError";
import type { AuthErrorKind } from "@/clients/AuthClient/getAuthErrorKindFromError/getAuthErrorKindFromError";
import type { MessageDescriptor } from "@lingui/core";

const AUTH_ERROR_KIND_MESSAGES: Readonly<
  Record<AuthErrorKind, MessageDescriptor>
> = {
  "disposable-email": msg`Please use a permanent email address. Temporary email services are not supported.`,
  "captcha-failed": msg`We could not verify your browser. Please try again. If this keeps happening, turn off content blockers for this site.`,
};

/**
 * Gets a function that turns an auth error into the text a form shows. For
 * example, a sign-up form shows a rejected address under its email field, and a
 * sign-in form shows a failed captcha check in an alert above its fields. The
 * form decides where the text goes.
 *
 * An error the app classifies gets the app's own translated sentence. Any other
 * error keeps the message Supabase gave it.
 */
export function useAuthErrorMessage(): (error: Error) => string {
  const { i18n } = useLingui();

  return useCallback(
    (error: Error): string => {
      const authErrorKind = getAuthErrorKindFromError(error);
      return authErrorKind === undefined
        ? error.message
        : i18n._(AUTH_ERROR_KIND_MESSAGES[authErrorKind]);
    },
    [i18n],
  );
}
