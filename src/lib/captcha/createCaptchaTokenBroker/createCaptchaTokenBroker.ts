import { CaptchaUnavailableError } from "@/lib/captcha/CaptchaUnavailableError";

/**
 * Sits between the captcha widget, which produces tokens whenever it likes,
 * and a form, which needs one token at the moment it submits.
 */
export type CaptchaTokenBroker = {
  /** The widget produced a token. Answers every waiting request. */
  provideToken: (token: string) => void;
  /** The widget reported an error. Rejects every waiting request. */
  reportFailure: () => void;
  /**
   * Forgets the current token and any failure. Call it when a token expires,
   * and after every submit, because a token can be verified only once.
   */
  clearToken: () => void;
  /**
   * Resolves with the current token, or with the next one to arrive. Rejects
   * with `CaptchaUnavailableError` when the widget has failed or when no
   * token arrives within the timeout.
   */
  requestToken: () => Promise<string>;
};

/** A token request waiting for the widget. Its timer rejects it on timeout. */
type TokenWaiter = {
  resolve: (token: string) => void;
  reject: (error: CaptchaUnavailableError) => void;
  timeoutId: ReturnType<typeof setTimeout>;
};

/**
 * Holds the token requests that are waiting for the widget. A request that
 * waits longer than `timeoutMs` is rejected, and its timer is cleared as soon
 * as the request settles.
 */
function _createTokenWaiterQueue(timeoutMs: number): {
  /** Waits for the next token, or rejects when none arrives in time. */
  wait: () => Promise<string>;
  /** Resolves every waiting request with the token. */
  resolveAll: (token: string) => void;
  /** Rejects every waiting request with the error. */
  rejectAll: (error: CaptchaUnavailableError) => void;
} {
  let tokenWaiters: TokenWaiter[] = [];

  const takeTokenWaiters = () => {
    const takenWaiters = tokenWaiters;
    tokenWaiters = [];
    takenWaiters.forEach((tokenWaiter) => {
      clearTimeout(tokenWaiter.timeoutId);
    });
    return takenWaiters;
  };

  return {
    wait: () => {
      return new Promise<string>((resolve, reject) => {
        const tokenWaiter: TokenWaiter = {
          resolve,
          reject,
          timeoutId: setTimeout(() => {
            tokenWaiters = tokenWaiters.filter((waiter) => {
              return waiter !== tokenWaiter;
            });
            reject(new CaptchaUnavailableError());
          }, timeoutMs),
        };
        tokenWaiters = [...tokenWaiters, tokenWaiter];
      });
    },
    resolveAll: (token) => {
      takeTokenWaiters().forEach((tokenWaiter) => {
        tokenWaiter.resolve(token);
      });
    },
    rejectAll: (error) => {
      takeTokenWaiters().forEach((tokenWaiter) => {
        tokenWaiter.reject(error);
      });
    },
  };
}

/**
 * Creates a broker that gives each token request up to `timeoutMs` to receive
 * a token. For example, a form hook creates one broker for its widget, then
 * asks it for a token on submit.
 */
export function createCaptchaTokenBroker(
  timeoutMs: number,
): CaptchaTokenBroker {
  let currentToken: string | undefined;
  let hasFailed = false;
  const tokenWaiterQueue = _createTokenWaiterQueue(timeoutMs);

  return {
    provideToken: (token) => {
      currentToken = token;
      hasFailed = false;
      tokenWaiterQueue.resolveAll(token);
    },
    reportFailure: () => {
      currentToken = undefined;
      hasFailed = true;
      tokenWaiterQueue.rejectAll(new CaptchaUnavailableError());
    },
    clearToken: () => {
      currentToken = undefined;
      hasFailed = false;
    },
    requestToken: () => {
      if (currentToken !== undefined) {
        return Promise.resolve(currentToken);
      }
      if (hasFailed) {
        return Promise.reject(new CaptchaUnavailableError());
      }
      return tokenWaiterQueue.wait();
    },
  };
}
