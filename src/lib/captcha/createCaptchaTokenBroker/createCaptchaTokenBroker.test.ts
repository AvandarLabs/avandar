import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CaptchaUnavailableError } from "@/lib/captcha/CaptchaUnavailableError";
import { createCaptchaTokenBroker } from "./createCaptchaTokenBroker";

describe("createCaptchaTokenBroker", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("answers a request with the token that already arrived", async () => {
    const broker = createCaptchaTokenBroker(10_000);
    broker.provideToken("token-1");

    await expect(broker.requestToken()).resolves.toBe("token-1");
  });

  it("answers a waiting request once a token arrives", async () => {
    const broker = createCaptchaTokenBroker(10_000);
    const tokenRequest = broker.requestToken();

    broker.provideToken("token-1");

    await expect(tokenRequest).resolves.toBe("token-1");
  });

  it("rejects a waiting request when no token arrives in time", async () => {
    const broker = createCaptchaTokenBroker(10_000);
    const rejection = expect(broker.requestToken()).rejects.toBeInstanceOf(
      CaptchaUnavailableError,
    );

    await vi.advanceTimersByTimeAsync(10_000);

    await rejection;
  });

  it("rejects a waiting request when the widget reports a failure", async () => {
    const broker = createCaptchaTokenBroker(10_000);
    const rejection = expect(broker.requestToken()).rejects.toBeInstanceOf(
      CaptchaUnavailableError,
    );

    broker.reportFailure();

    await rejection;
  });

  it("rejects at once when the widget has already failed", async () => {
    const broker = createCaptchaTokenBroker(10_000);
    broker.reportFailure();

    await expect(broker.requestToken()).rejects.toBeInstanceOf(
      CaptchaUnavailableError,
    );
  });

  it("waits for a fresh token after the current one is cleared", async () => {
    const broker = createCaptchaTokenBroker(10_000);
    broker.provideToken("token-1");
    broker.clearToken();
    const tokenRequest = broker.requestToken();

    broker.provideToken("token-2");

    await expect(tokenRequest).resolves.toBe("token-2");
  });

  it("recovers from a failure once it is cleared and a token arrives", async () => {
    const broker = createCaptchaTokenBroker(10_000);
    broker.reportFailure();
    broker.clearToken();
    const tokenRequest = broker.requestToken();

    broker.provideToken("token-2");

    await expect(tokenRequest).resolves.toBe("token-2");
  });

  it("makes a second request wait once a held token has been handed out", async () => {
    const broker = createCaptchaTokenBroker(10_000);
    broker.provideToken("token-1");
    const firstRequest = broker.requestToken();
    const secondRequest = broker.requestToken();

    await expect(firstRequest).resolves.toBe("token-1");

    broker.provideToken("token-2");

    await expect(secondRequest).resolves.toBe("token-2");
  });

  it("gives each newly provided token to the earliest waiting request", async () => {
    const broker = createCaptchaTokenBroker(10_000);
    const firstRequest = broker.requestToken();
    const secondRequest = broker.requestToken();
    const thirdRequest = broker.requestToken();

    broker.provideToken("token-1");
    broker.provideToken("token-2");
    broker.provideToken("token-3");

    await expect(firstRequest).resolves.toBe("token-1");
    await expect(secondRequest).resolves.toBe("token-2");
    await expect(thirdRequest).resolves.toBe("token-3");
  });

  it("clears each request's timer as soon as a token settles it", async () => {
    const broker = createCaptchaTokenBroker(10_000);
    const firstRequest = broker.requestToken();
    const secondRequest = broker.requestToken();
    expect(vi.getTimerCount()).toBe(2);

    broker.provideToken("token-1");

    await expect(firstRequest).resolves.toBe("token-1");
    expect(vi.getTimerCount()).toBe(1);

    broker.provideToken("token-2");

    await expect(secondRequest).resolves.toBe("token-2");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("clears the timer of every waiting request on a widget failure", async () => {
    const broker = createCaptchaTokenBroker(10_000);
    const firstRejection = expect(broker.requestToken()).rejects.toBeInstanceOf(
      CaptchaUnavailableError,
    );
    const secondRejection = expect(
      broker.requestToken(),
    ).rejects.toBeInstanceOf(CaptchaUnavailableError);

    broker.reportFailure();

    await firstRejection;
    await secondRejection;
    expect(vi.getTimerCount()).toBe(0);
  });

  it("holds a token that arrives after a request timed out for the next request", async () => {
    const broker = createCaptchaTokenBroker(10_000);
    const timedOutRequest = expect(
      broker.requestToken(),
    ).rejects.toBeInstanceOf(CaptchaUnavailableError);

    await vi.advanceTimersByTimeAsync(10_000);
    await timedOutRequest;

    broker.provideToken("token-1");

    await expect(broker.requestToken()).resolves.toBe("token-1");
  });

  it("answers a request with a token that arrives after a failure", async () => {
    const broker = createCaptchaTokenBroker(10_000);
    broker.reportFailure();

    broker.provideToken("token-1");

    await expect(broker.requestToken()).resolves.toBe("token-1");
  });

  it("answers a request made after a handed-out token is cleared", async () => {
    const broker = createCaptchaTokenBroker(10_000);
    broker.provideToken("token-1");
    await expect(broker.requestToken()).resolves.toBe("token-1");
    broker.clearToken();
    const nextRequest = broker.requestToken();

    broker.provideToken("token-2");

    await expect(nextRequest).resolves.toBe("token-2");
  });
});
