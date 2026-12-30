import {
  type BuildContext,
  type BuildOptions,
  type BuildResult,
  context,
  type Plugin,
} from "esbuild";

/** A plugin that settles `firstBuild` with the first finished build. */
function _createFirstBuildReport(): {
  plugin: Plugin;
  firstBuild: Promise<Readonly<BuildResult>>;
} {
  let onFirstBuild: (result: Readonly<BuildResult>) => void = () => {};
  const firstBuild = new Promise<Readonly<BuildResult>>((resolve) => {
    onFirstBuild = resolve;
  });
  return {
    firstBuild,
    plugin: {
      name: "report-first-build",
      setup: (builder) => {
        builder.onEnd((result) => {
          onFirstBuild(result);
        });
      },
    },
  };
}

/** The error message lines esbuild reports for a failed build. */
function _getErrorTextFromResult(result: Readonly<BuildResult>): string {
  return result.errors
    .map(({ location, text }) => {
      return location
        ? `${location.file}:${location.line}:${location.column}: ERROR: ${text}`
        : `ERROR: ${text}`;
    })
    .join("\n");
}

/**
 * Builds once, keeps rebuilding when a source changes, and returns the
 * running context once the first output is on disk. A failed first build
 * disposes the context and throws its errors.
 *
 * Use it for a watched bundle whose first output something else waits for,
 * for example the product bundle the showcase pages import.
 */
export async function startWatchedEsbuild(
  options: Readonly<BuildOptions>,
): Promise<BuildContext> {
  const { plugin, firstBuild } = _createFirstBuildReport();
  const builder = await context({
    ...options,
    plugins: [
      ...(options.plugins ?? []),
      // Last, so it runs after every other plugin has finished the build.
      plugin,
    ],
  });
  // Watching starts with a build of its own. Do not call `rebuild()` first:
  // that compiles the same sources twice.
  await builder.watch();
  const result = await firstBuild;
  if (result.errors.length > 0) {
    await builder.dispose();
    throw new Error(`Build failed:\n${_getErrorTextFromResult(result)}`);
  }
  return builder;
}
