// Covers how the sign-up request reports its failures. A captcha failure
// stays in the form's alert and touches no field. A rejected address marks
// the email field and moves focus there. Any other error marks the email
// field and leaves focus where it is.
import { useForm } from "@avandar/ui/hooks";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthClient } from "@/clients/AuthClient/AuthClient";
import { CaptchaUnavailableError } from "@/lib/captcha/CaptchaUnavailableError";
import {
  act,
  render,
  renderHook,
  screen,
  TestProviders,
  waitFor,
} from "@/test-utils";
import { useRegistrationRequest } from "@/views/RegisterView/useRegistrationRequest/useRegistrationRequest";
import type { RegistrationFormValues } from "@/views/RegisterView/RegisterView.types";
import type { RegistrationRequestController } from "@/views/RegisterView/useRegistrationRequest/useRegistrationRequest";
import type { FormType } from "@avandar/ui/hooks";

type RegistrationRequestHarness = {
  registrationForm: FormType<RegistrationFormValues>;
  request: RegistrationRequestController;
};

type HarnessResult = { current: RegistrationRequestHarness };

/** Renders the sign-up request against a real registration form. */
function _renderRegistrationRequest(): HarnessResult {
  const queryClient = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  });
  const { result } = renderHook(
    () => {
      const registrationForm = useForm<RegistrationFormValues>({
        initialValues: { email: "", password: "", confirmPassword: "" },
      });
      return {
        registrationForm,
        request: useRegistrationRequest({
          registrationForm,
          desktopAuthorizePath: undefined,
          onContinueToDesktop: () => {},
        }),
      };
    },
    {
      wrapper: ({ children }) => {
        return (
          <QueryClientProvider client={queryClient}>
            <TestProviders>{children}</TestProviders>
          </QueryClientProvider>
        );
      },
    },
  );
  return result;
}

/** Submits a sign-up through the hook. The caller waits for the outcome. */
async function _submitRegistration(
  result: Readonly<HarnessResult>,
): Promise<void> {
  await act(async () => {
    result.current.request.sendRegistrationRequest({
      email: "person@example.test",
      password: "new-password-1",
    });
  });
}

/** Renders the form's email input, and returns that input. */
function _renderEmailInput(result: Readonly<HarnessResult>): HTMLElement {
  render(
    <input
      aria-label="Email"
      {...result.current.registrationForm.getInputProps("email")}
    />,
  );
  return screen.getByLabelText("Email");
}

describe("useRegistrationRequest", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("shows a captcha failure as a form message, with no field error and no focus change", async () => {
    vi.spyOn(AuthClient, "register").mockRejectedValue(
      new CaptchaUnavailableError(),
    );
    const result = _renderRegistrationRequest();
    const emailInput = _renderEmailInput(result);

    await _submitRegistration(result);

    await waitFor(() => {
      expect(result.current.request.captchaErrorMessage).toBe(
        "We could not verify your browser. Please try again. If this keeps happening, turn off content blockers for this site.",
      );
    });
    expect(result.current.registrationForm.errors.email).toBeUndefined();
    expect(document.activeElement).not.toBe(emailInput);
  });

  it("sets a rejected address on the email field and moves focus there", async () => {
    vi.spyOn(AuthClient, "register").mockRejectedValue(
      new Error("disposable_email_not_allowed"),
    );
    const result = _renderRegistrationRequest();
    const emailInput = _renderEmailInput(result);

    await _submitRegistration(result);

    await waitFor(() => {
      expect(result.current.registrationForm.errors.email).toBe(
        "Please use a permanent email address. Temporary email services are not supported.",
      );
    });
    expect(document.activeElement).toBe(emailInput);
  });

  it("sets any other error on the email field without moving focus", async () => {
    vi.spyOn(AuthClient, "register").mockRejectedValue(
      new Error("Email rate limit exceeded"),
    );
    const result = _renderRegistrationRequest();
    const emailInput = _renderEmailInput(result);

    await _submitRegistration(result);

    await waitFor(() => {
      expect(result.current.registrationForm.errors.email).toBe(
        "Email rate limit exceeded",
      );
    });
    expect(document.activeElement).not.toBe(emailInput);
  });
});
