import { Alert } from "@mantine/core";
import type { ReactNode } from "react";

type Props = {
  /** The message to show, or undefined to render nothing. */
  message: string | undefined;
};

/**
 * Shows a failure that concerns the whole auth form, such as a captcha check
 * that did not pass, above the form's fields. It is an alert rather than a
 * field error, because no field is at fault. For example, a sign-in form passes
 * in the translated message for a captcha failure. Mantine's alert has the
 * alert role, so screen readers announce it.
 */
export function AuthFormErrorAlert({ message }: Readonly<Props>): ReactNode {
  return message === undefined ? null : (
    <Alert color="danger" variant="light">
      {message}
    </Alert>
  );
}
