import { act, render, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CaptchaUnavailableError } from "@/lib/captcha/CaptchaUnavailableError";
import { useCaptcha } from "@/lib/captcha/useCaptcha";
import type { CaptchaController } from "@/lib/captcha/captcha.types";
import type { TurnstileProps } from "@marsidev/react-turnstile";

/**
 * Records the props of the last widget rendered. The Turnstile component is
 * mocked because the real one loads Cloudflare's script and draws a
 * cross-origin frame, which a test cannot drive.
 */
const turnstileState = vi.hoisted(() => {
  return { latestProps: undefined as TurnstileProps | undefined };
});

vi.mock("@marsidev/react-turnstile", () => {
  return {
    Turnstile: (props: TurnstileProps) => {
      turnstileState.latestProps = props;
      return null;
    },
  };
});

vi.mock("$/platform/isDesktop", () => {
  return {
    isDesktop: () => {
      return false;
    },
  };
});

type SubmitOutcome = { isPending: boolean; error: unknown };

/** The props the captcha widget was last rendered with. */
function getWidgetProps(): TurnstileProps {
  if (turnstileState.latestProps === undefined) {
    throw new Error("The captcha widget was not rendered.");
  }
  return turnstileState.latestProps;
}

/** Renders the hook and its widget, and returns the hook's result. */
function renderCaptcha(): { readonly current: CaptchaController } {
  const { result } = renderHook(() => {
    return useCaptcha();
  });
  render(<>{result.current.captchaWidget}</>);
  return result;
}

/** Starts a submit and records how it settles, without waiting for it. */
function startSubmit(
  captcha: CaptchaController,
  run: () => Promise<string>,
): SubmitOutcome {
  const outcome: SubmitOutcome = { isPending: true, error: undefined };
  void captcha
    .runWithCaptchaToken(run)
    .catch((error: unknown) => {
      outcome.error = error;
    })
    .finally(() => {
      outcome.isPending = false;
    });
  return outcome;
}

describe("useCaptcha when the captcha widget cannot load", () => {
  const run = vi.fn(async () => {
    return "submitted";
  });

  beforeEach(() => {
    vi.stubEnv("VITE_TURNSTILE_SITE_KEY", "site-key-1");
    vi.useFakeTimers();
    vi.spyOn(console, "warn").mockImplementation(() => {
      return undefined;
    });
    turnstileState.latestProps = undefined;
    run.mockClear();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("rejects a submit at once when the captcha script fails to load", async () => {
    const captcha = renderCaptcha();
    act(() => {
      getWidgetProps().scriptOptions?.onError?.();
    });

    const submit = startSubmit(captcha.current, run);
    await vi.advanceTimersByTimeAsync(0);

    expect(submit.isPending).toBe(false);
    expect(submit.error).toBeInstanceOf(CaptchaUnavailableError);
    expect(run).not.toHaveBeenCalled();
  });

  it("rejects a submit at once when this browser does not support the captcha", async () => {
    const captcha = renderCaptcha();
    act(() => {
      getWidgetProps().onUnsupported?.();
    });

    const submit = startSubmit(captcha.current, run);
    await vi.advanceTimersByTimeAsync(0);

    expect(submit.isPending).toBe(false);
    expect(submit.error).toBeInstanceOf(CaptchaUnavailableError);
    expect(run).not.toHaveBeenCalled();
  });

  it("keeps rejecting later submits at once after the script has failed", async () => {
    const captcha = renderCaptcha();
    act(() => {
      getWidgetProps().scriptOptions?.onError?.();
    });

    const firstSubmit = startSubmit(captcha.current, run);
    await vi.advanceTimersByTimeAsync(0);
    const secondSubmit = startSubmit(captcha.current, run);
    await vi.advanceTimersByTimeAsync(0);

    expect(firstSubmit.error).toBeInstanceOf(CaptchaUnavailableError);
    expect(secondSubmit.isPending).toBe(false);
    expect(secondSubmit.error).toBeInstanceOf(CaptchaUnavailableError);
    expect(run).not.toHaveBeenCalled();
  });

  it("logs the widget's error code as a warning when the widget reports an error", () => {
    renderCaptcha();
    act(() => {
      getWidgetProps().onError?.("110600");
    });

    expect(console.warn).toHaveBeenCalledWith(
      expect.stringContaining("Turnstile"),
      "110600",
    );
  });

  it("keeps the invisible widget out of the keyboard tab order", () => {
    renderCaptcha();

    expect(getWidgetProps().options).toMatchObject({
      size: "invisible",
      tabIndex: -1,
    });
  });
});
