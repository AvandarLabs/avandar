import { readFileSync } from "node:fs";
import { match } from "ts-pattern";
import type { DriverBuildFlavor } from "./driverStageHelpers";

/** Single builder expression replaced in the staged `src/lib.rs` copy. */
export const DRIVER_BUILDER_ANCHOR = "tauri::Builder::default()";

const RUST_TOKEN_PATTERN =
  /\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|tauri::Builder::default\(\)/g;

function _buildDriverAnchorSnippet(
  options: Readonly<{
    flavor: DriverBuildFlavor;
    builderSource: string;
  }>,
): string {
  if (options.flavor === "driver-crash") {
    return [
      "{",
      `    let builder = ${options.builderSource}`,
      "        .plugin(tauri_plugin_wdio_webdriver::init());",
      "    if std::process::id() != 0 {",
      '        eprintln!("avandar-driver: injected startup crash");',
      "        std::process::exit(42);",
      "    }",
      "    builder",
      "}",
    ].join("\n");
  }
  return [
    "{",
    `    let builder = ${options.builderSource};`,
    '    if std::env::var_os("TAURI_WEBDRIVER_PORT").is_some() {',
    "        builder.plugin(tauri_plugin_wdio_webdriver::init()).plugin(profile_driver::observer())",
    "    } else {",
    "        builder",
    "    }",
    "}",
  ].join("\n");
}

function _getSingleInstanceRegistrationEndFromLibRsSource(
  options: Readonly<{
    source: string;
    builderEnd: number;
  }>,
): number {
  const tail = options.source.slice(options.builderEnd);
  const prefix = /^\s*\.plugin\(tauri_plugin_single_instance::init\(/.exec(
    tail,
  );
  const registrations = options.source.match(
    /tauri_plugin_single_instance::init\(/g,
  );
  if (prefix === null || registrations?.length !== 1) {
    throw new Error(
      "Expected exactly one single-instance registration first in the builder",
    );
  }
  const pluginOpen = tail.indexOf("(");
  const tokens = tail
    .slice(pluginOpen)
    .matchAll(/\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|[()]/g);
  let depth = 0;
  const closing = Array.from(tokens).find((token) => {
    if (token[0] === "(") {
      depth += 1;
    }
    if (token[0] === ")") {
      depth -= 1;
      return depth === 0;
    }
    return false;
  });
  if (closing !== undefined) {
    return options.builderEnd + pluginOpen + (closing.index ?? 0) + 1;
  }
  throw new Error("Unclosed single-instance registration in staged src/lib.rs");
}

function _getBuilderStartIndexFromLibRsSource(libRsSource: string): number {
  const matches = Array.from(libRsSource.matchAll(RUST_TOKEN_PATTERN)).filter(
    (tokenMatch) => {
      return tokenMatch[0] === DRIVER_BUILDER_ANCHOR;
    },
  );
  if (matches.length === 0) {
    throw new Error(
      `Failed to locate ${DRIVER_BUILDER_ANCHOR} anchor in staged src/lib.rs`,
    );
  }
  if (matches.length > 1) {
    throw new Error(
      `Expected one ${DRIVER_BUILDER_ANCHOR} anchor in staged src/lib.rs, found ${matches.length}`,
    );
  }
  const startIndex = matches[0]?.index;
  if (startIndex === undefined) {
    throw new Error(
      `Unable to compute offset for ${DRIVER_BUILDER_ANCHOR} in staged src/lib.rs`,
    );
  }
  return startIndex;
}

function _stageDriverLibRs(
  options: Readonly<{
    libRsSource: string;
    flavor: DriverBuildFlavor;
    startIndex: number;
  }>,
): string {
  const endIndex = _getSingleInstanceRegistrationEndFromLibRsSource({
    source: options.libRsSource,
    builderEnd: options.startIndex + DRIVER_BUILDER_ANCHOR.length,
  });
  const replacement = _buildDriverAnchorSnippet({
    flavor: options.flavor,
    builderSource: options.libRsSource.slice(options.startIndex, endIndex),
  });
  return `${options.libRsSource.slice(0, options.startIndex)}${replacement}${options.libRsSource.slice(endIndex)}`;
}

function _inlineDriverFixtures(staged: string): string {
  const launcher = "Arc::new(session::launcher(app.handle()))";
  if (staged.split(launcher).length !== 2) {
    throw new Error(
      "Expected exactly one desktop part launcher in the staged host",
    );
  }
  // Inline the source so the existing overlay digest covers every fixture byte.
  const fixtures = [
    "profile_driver.rs",
    "file_session_store.rs",
    "session_sign_in.rs",
  ].map((fileName) => {
    return readFileSync(
      new URL(`./fixtures/${fileName}`, import.meta.url),
      "utf8",
    );
  });
  return [
    staged.replace(launcher, "Arc::new(profile_driver::launcher(app))"),
    ...fixtures,
  ].join("\n");
}

/**
 * Returns flavor-specific staged Rust with single-instance registered before
 * WebDriver. The normal flavor includes the profile launcher, which runs the
 * real session part, the file credential store and the seed user's sign-in.
 * Used by _applyStagedPatches to write and makeStagingOverlayHash to hash it.
 */
export function makeDriverLibRsFromSource(
  options: Readonly<{
    libRsSource: string;
    flavor: DriverBuildFlavor;
  }>,
): string {
  const startIndex = _getBuilderStartIndexFromLibRsSource(options.libRsSource);
  const staged = _stageDriverLibRs({
    libRsSource: options.libRsSource,
    flavor: options.flavor,
    startIndex,
  });
  return match(options.flavor)
    .with("driver", () => {
      return _inlineDriverFixtures(staged);
    })
    .with("driver-crash", () => {
      return staged;
    })
    .exhaustive();
}
