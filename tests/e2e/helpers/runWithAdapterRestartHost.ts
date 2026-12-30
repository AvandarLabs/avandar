import type { TestHost } from "./syncTestHostTypes";

/**
 * Gives `expectCommentAdapterRestartOutcomes` a host ready for browser checks
 * and disposes it after caller cleanup, even if the initial pull fails.
 */
export async function runWithAdapterRestartHost<
  THost extends Pick<TestHost, "pull" | "dispose">,
  TResult,
>(options: {
  startHost: () => Promise<THost>;
  run: (host: THost) => Promise<TResult>;
  cleanup?: () => Promise<void>;
}): Promise<TResult> {
  let host: THost | undefined;
  try {
    host = await options.startHost();
    await host.pull();
    return await options.run(host);
  } finally {
    try {
      await options.cleanup?.();
    } finally {
      await host?.dispose().catch(() => {});
    }
  }
}
