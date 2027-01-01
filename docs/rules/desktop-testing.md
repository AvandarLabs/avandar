# Desktop testing rules

How to build, launch, inspect, and verify the packaged Tauri desktop app on a
macOS development machine. For unit/integration rules see
[`testing.md`](testing.md); for Playwright web rules see
[`e2e-testing.md`](e2e-testing.md).

## Tool matrix

| What you are verifying | Tool | Entry command |
| --- | --- | --- |
| Packaged desktop launch and DOM interaction | WebdriverIO + `@wdio/tauri-service` embedded WebDriver provider | `pnpm --filter @avandar/desktop driver:run -- --target <triple> --spec tests/launch.spec.ts` |
| Interactive packaged app check (open, click, type, read text, screenshot) | Same embedded WebDriver session via `tests/inspect.spec.ts` | `pnpm --filter @avandar/desktop driver:inspect` |
| Local full desktop gate (tests, Rust, Windows compile, both Mac launches, release guard) | `apps/desktop/scripts/checkDesktop.ts` | `pnpm --filter @avandar/desktop desktop:check` |
| Web layer (frontend routes, forms, browser behavior) | Playwright headless, one spec at a time | `pnpm test:e2e <spec>.spec.ts` |
| Native macOS menu bar items and OS system dialogs | Direct macOS interaction (menu bar / keyboard shortcuts) | Launch the built `.app` and interact directly on macOS |

## Prerequisites on a fresh macOS checkout

Install these tools once on a fresh Mac before building or launching desktop
bundles:

1. **Xcode Command Line Tools:**

   ```sh
   xcode-select --install
   ```

2. **Rosetta 2 (on Apple Silicon, required to launch `x86_64-apple-darwin` bundles locally):**

   ```sh
   softwareupdate --install-rosetta --agree-to-license
   ```

3. **Rust toolchain (`1.95.0` via `rustup`), components, and cross-compilation targets:**

   Install the tested Rust `1.95.0` toolchain with `rustfmt`, `clippy`, and the
   Intel macOS and Windows GNU targets:

   ```sh
   rustup toolchain install 1.95.0 --component rustfmt --component clippy --target x86_64-apple-darwin --target x86_64-pc-windows-gnu
   rustup default 1.95.0
   ```

4. **MinGW-w64 C/C++ cross-compiler (required to compile bundled DuckDB with Parquet and SQLite for Windows):**

   ```sh
   brew install mingw-w64
   ```

   This installs `x86_64-w64-mingw32-gcc`, `x86_64-w64-mingw32-g++`, and
   `x86_64-w64-mingw32-ar`.

5. **Bun (`>=1.1.0`, required for `test:integration`):**

   Install Bun `>=1.1.0` so `pnpm --filter @avandar/desktop test:integration`
   can run the `*.integration.test.ts` suite.

6. **Deno (required for `type-check:deno` during full and `--mechanical-only` checks):**

   Install Deno so `pnpm type-check` can verify `shared/`, `supabase/functions/`,
   and `packages/shared/`.

7. **Workspace JavaScript dependencies (Node 24 and pnpm):**

   ```sh
   pnpm install --frozen-lockfile
   ```

8. **Playwright's headless browser (for the specs that sign in and for the
   unit tests of that sign-in):**

   ```sh
   pnpm exec playwright install chromium
   ```

## Core commands

Run commands serially from the repository root. Close every running copy of
Avandar and the staged test app before a driver run or release probe. macOS
forwards a second launch to its existing window. If a command reports an
already running copy, quit that copy before repeating the command. An
unexpected early exit still needs investigation.

Keep the staged app visible and uncovered until content appears. macOS may
pause drawing when the window is hidden or covered. A startup failure reports
the last sampled document visibility. A late frame with a visible sample does
not establish why drawing was delayed.

### Build the staged driver `.app`

Builds a disposable instrumented debug `.app` from a staged copy of
`apps/desktop/src-tauri` without modifying any checked-in source file, verifies
its architecture with `lipo -archs`, and prints the executable path:

```sh
pnpm --filter @avandar/desktop driver:build -- --target aarch64-apple-darwin
pnpm --filter @avandar/desktop driver:build -- --target x86_64-apple-darwin
```

Force a cold rebuild bypassing the cache with `--no-cache`:

```sh
pnpm --filter @avandar/desktop driver:build -- --target aarch64-apple-darwin --no-cache
```

### Run an automated packaged app spec

Builds or reuses the staged `.app`, allocates an ephemeral loopback WebDriver
port and isolated temporary user data directory, runs a validated spec under
`apps/desktop/tests/`, saves redacted evidence, and terminates only its own
process tree:

```sh
pnpm --filter @avandar/desktop driver:run -- --target aarch64-apple-darwin --spec tests/launch.spec.ts
pnpm --filter @avandar/desktop driver:run -- --target x86_64-apple-darwin --spec tests/launch.spec.ts
```

### Verify profiles, app signals and responsiveness

Build the standalone signal host for the machine running the tests. If using
a custom Cargo target directory, point `AVANDAR_SIGNAL_HOST` at that target's
`debug/sync-test-host` executable. Each command below uses a fresh app process.

```sh
cargo build --locked --manifest-path packages/shared/sync/test-host/Cargo.toml
pnpm --filter @avandar/desktop driver:run --target aarch64-apple-darwin --spec tests/profile.spec.ts
AVANDAR_DRIVER_SCENARIO=slow-start pnpm --filter @avandar/desktop driver:run --target aarch64-apple-darwin --spec tests/profile.spec.ts
AVANDAR_DRIVER_SCENARIO=slow-retry pnpm --filter @avandar/desktop driver:run --target aarch64-apple-darwin --spec tests/profile.spec.ts
```

Repeat with `x86_64-apple-darwin` for the Intel app. The two delay checks
start or retry a native part with a ten-second delay. Other parts must remain
usable, with visible content within two seconds and a working Quit command.
The negative control below must **fail** with a failed-part alert.

```sh
AVANDAR_DRIVER_SCENARIO=failed pnpm --filter @avandar/desktop driver:run --target aarch64-apple-darwin --spec tests/launch.spec.ts
```

For a supervised physical wake check, use the following command. After
the signed-out action appears and local storage shows Ready, put the Mac to
sleep and wake it once within two minutes. The active lease must receive
exactly one OS wake notification. This mode injects no wake events.

```sh
AVANDAR_DRIVER_SCENARIO=wake pnpm --filter @avandar/desktop driver:run --target aarch64-apple-darwin --spec tests/profile.spec.ts --timeout-ms 180000
```

### Sign in through the browser

Two specs sign in to the packaged app over the real web pages, in a headless
browser, with the local Supabase stack. A driver build opens no browser itself:
it writes the address to `opened-address` in its run folder.

- `tests/session.spec.ts` signs in, quits, reopens without a network,
  reconnects and signs out.
- `tests/browser-login.spec.ts` takes the link of **Open Avandar** with the app
  open and closed. It covers a minimized window, a second use of a link, a
  restart during a sign-in, **Cancel**, a sign-out in the app and in the
  browser, a password reset and an offline restart.

Both take the network away from the app alone. The API address of the build is
a relay on a free local port, which the spec opens and closes.

Prepare the run:

1. On your branch's own stack (`ava supabase switch`), start Supabase with
   `SUPABASE_AUTH_SITE_URL` set to the origin of the web app, for example
   `http://localhost:6273`. The sign-in server sends the browser there.
2. Start the web app on that origin and a free port with
   `pnpm exec vite --port 6273 --strictPort`. Do not use `pnpm dev` for this:
   it ends whatever holds its port.
3. Register a public OAuth client in the local stack with the return address
   `avandar-test://auth` and the grants `authorization_code` and
   `refresh_token`. Pass its ID as `--oauth-client-id`.
4. Set these variables. They stay with the spec, and the app never gets them.

   | Variable | Value |
   | --- | --- |
   | `AVANDAR_DRIVER_UPSTREAM_URL` | The API address of the local stack, with its port |
   | `AVANDAR_DRIVER_SEED_EMAIL` | The email address of the local seed user |
   | `AVANDAR_DRIVER_SEED_PASSWORD` | The password of the local seed user |
   | `AVANDAR_DRIVER_MAILBOX_URL` | The address of the local mailbox, with its port. Only `browser-login.spec.ts` needs it |
   | `AVANDAR_DRIVER_EXPECT_CAPTCHA` | Optional. Any value makes `browser-login.spec.ts` fail when the local stack requires no captcha |

   `browser-login.spec.ts` records in `isCaptchaRequired` of `evidence.json`
   whether the stack required one. To turn it on, see "Verifying captcha
   locally" in [`signup-protection.md`](../signup-protection.md).

   The specs fail when an app log contains the password. The app prints its own
   paths, so give the local seed user a password that is part of no path. A
   failed step on a web page names only the step, because the error of the
   browser repeats typed texts and whole addresses.

Then run one spec at a time:

```sh
pnpm --filter @avandar/desktop driver:run --target aarch64-apple-darwin \
  --spec tests/browser-login.spec.ts --timeout-ms 240000 \
  --supabase-api-url http://127.0.0.1:55499 \
  --supabase-anon-key "<anon key of the local stack>" \
  --app-url http://localhost:6273 \
  --oauth-client-id "<ID of the public client>"
```

| Flag | Value |
| --- | --- |
| `--supabase-api-url` | The address of the relay: a free port on this computer, not the port of the stack |
| `--supabase-anon-key` | The anon key of the local stack |
| `--app-url` | The origin of the running web app |
| `--oauth-client-id` | The public client from step 3 |
| `--timeout-ms` | `240000`, because the specs start the app several times |

Keep the app window visible and uncovered during the run, also after each
restart. `browser-login.spec.ts` changes the password of the seed user and
restores it at the end. If a run is cut short, restore it by hand.

### Run the local desktop gate (`desktop:check`)

`desktop:check` executes every stage serially and stops on the first failure,
returning that stage's nonzero exit code:

```sh
# Full gate: mechanical checks, then all behavior stages
pnpm --filter @avandar/desktop desktop:check

# Behavior stages only (tests, Rust workspace, Windows compile, both Mac launches, release guard)
pnpm --filter @avandar/desktop desktop:check -- --behavior-only

# Mechanical stages only (format, type-check, lint, type-check:desktop)
pnpm --filter @avandar/desktop desktop:check -- --mechanical-only
```

Behavior stages run in this exact order:

1. `unit-tests`: `pnpm --filter @avandar/desktop test` (Vitest)
2. `integration-tests`: `pnpm --filter @avandar/desktop test:integration` (Bun integration suite)
3. `rust-test`: `pnpm --filter @avandar/desktop cargo:test`
4. `rust-fmt`: `pnpm --filter @avandar/desktop cargo:fmt`
5. `rust-clippy`: `pnpm --filter @avandar/desktop cargo:clippy`
6. `windows-check`: `cargo check --manifest-path src-tauri/Cargo.toml --all-targets --target x86_64-pc-windows-gnu` (compile only)
7. `mac-arm64-launch`: `runApp("aarch64-apple-darwin", "tests/launch.spec.ts")`
8. `mac-x86_64-launch`: `runApp("x86_64-apple-darwin", "tests/launch.spec.ts")`
9. `release-guard`: pristine release build, Cargo graph/ACL/binary audit, and no-driver-listener probe

## Step-by-step interactive check: open, click, read, and use a native menu

Follow these steps to open the real packaged app, click a control, read the
resulting UI state, and exercise a native macOS menu.

### 1. Open the app, click a safe control, and read the result with `driver:inspect`

Run `driver:inspect` from the repository root. Pass `$(pwd)` in
`--evidence-dir` so evidence writes under the repository root even though
`pnpm --filter @avandar/desktop` executes inside `apps/desktop/`. By default
`driver:inspect` targets the host Mac architecture, opens the packaged `.app`,
waits for **Continue in your browser**, clicks it, reads what the window shows
while it waits for the browser, and selects **Cancel**. No browser opens. Use
the following command to inspect the same action explicitly.

```sh
pnpm --filter @avandar/desktop driver:inspect -- \
  --read-selector "body" \
  --click '[data-testid="browser-login-continue"]' \
  --screenshot-name "inspect.png" \
  --evidence-dir "$(pwd)/.temp/desktop-driver/manual-check"
```

The window must show “Waiting for the browser” until the check cancels the
sign-in. Then **Continue in your browser** must be back and **Cancel** gone. A
failed part alert fails the check. The launch check also minimizes the window,
opens a second copy, verifies native focus and uses the original WebDriver
session.
The trace in the launch report records the first visible frame and any
handshake recovery before the signed-out action appears.

Use `tests/web-signin.spec.ts` only for an explicit web sign-in smoke check on
a bundle that serves that route. The packaged desktop checks require the
desktop action. Custom inspection accepts `--click`, `--type-selector` and
`--type-text` for disposable inputs.

Read the printed CLI summary or inspect the redacted evidence directory at the
repository root:

- `.temp/desktop-driver/manual-check/evidence.json`: phases reached (`launch`,
  `connect`, `ready`, `interact`, `complete`), `activeState`, truncated
  `observedText`, and screenshot metadata.
- `.temp/desktop-driver/manual-check/process.log`: sanitized stdout/stderr from
  the app and driver (tokens, cookies, SQL statements, and home paths are
  redacted).
- `.temp/desktop-driver/manual-check/inspect.png`: PNG screenshot captured from
  the active WebView window.

Never submit real credentials during automated or interactive driver checks.
The specs that sign in use only the seed user of a local stack.

### 2. Exercise a native macOS menu by direct interaction

The embedded WebDriver plugin drives only the WebView DOM; it cannot click
AppKit menu bar items or native macOS sheets. Verify native menus directly on
macOS:

1. Obtain the built app executable path (or bundle path):

   ```sh
   APP_EXEC="$(pnpm --filter @avandar/desktop driver:build -- --target aarch64-apple-darwin | tail -n 1)"
   APP_BUNDLE="$(dirname "$(dirname "$(dirname "$APP_EXEC")")")"
   ```

2. Open the packaged `.app` directly without setting `TAURI_WEBDRIVER_PORT` so
   the embedded WebDriver server stays inactive:

   ```sh
   open -n "$APP_BUNDLE"
   ```

3. With **Avandar** focused in the macOS menu bar at the top of the screen:
   - Open **Avandar > About Avandar** to verify the native About panel opens,
     then close the panel (`Cmd+W` or click the red close button).
   - Open **Window > Minimize** (or press `Cmd+M`) to confirm the window
     minimizes to the Dock, then click its Dock icon to restore it.
   - Open **Avandar > Quit Avandar** (or press `Cmd+Q`) to confirm clean exit.

## Caching, cold vs warm builds, and cache invalidation

Driver builds are staged and cached in gitignored directories under
`apps/desktop/build/`:

- **Staged sources and cache metadata:**
  `apps/desktop/build/driver-stage/<flavor>/<target>/` (contains the patched
  staged `src-tauri/` tree and `cache-meta.json`).
- **Cargo build artifacts and `.app` bundle:**
  `apps/desktop/build/driver-target/<flavor>/<target>/`.
- **Release guard build artifacts:**
  `apps/desktop/build/release-guard-target/<target>/`.

Each driver cache entry is keyed by a SHA-256 digest over:

- target triple (`aarch64-apple-darwin` or `x86_64-apple-darwin`) and build
  flavor (`driver` or `driver-crash`),
- `rustc --version`,
- `apps/desktop/src-tauri/Cargo.lock`,
- root `pnpm-lock.yaml`,
- `apps/desktop/src-tauri/tauri.conf.json`,
- the external JSON version file referenced by `tauri.conf.json`
  (`apps/desktop/package.json`),
- the effective driver staging overlay (patched `Cargo.toml`, `src/lib.rs`,
  `capabilities/*.json`, `tauri.conf.json`, and `buildDriver.ts` with its
  password check, `assertNoPasswordSignIn.ts` and `passwordSignInHelpers.ts`),
- host `apps/desktop/src-tauri/` source files (excluding `target/` and `gen/`),
- resolved `frontendDist` built assets.

Resolved staged `Cargo.lock` files are also cached under
`apps/desktop/build/driver-stage/resolved-locks/` keyed by host `Cargo.toml`,
host `Cargo.lock`, and the pinned driver crate version so rebuilds and sibling
architectures reuse the same resolved lockfile without re-querying crates.io.

Before reusing a cached executable, `buildDriver` verifies that the path stays
confined inside its `driver-target` directory and that `lipo -archs` matches
the requested CPU architecture. A cache entry from one architecture can never
be launched for another.

**Cold vs warm expectations:**

- **Cold build:** the first compile for an architecture builds Tauri, bundled
  SQLite, and bundled DuckDB (with Parquet) from scratch and typically takes
  several minutes per architecture.
- **Warm build:** when inputs match the cache key, `driver:build` skips Cargo
  compilation while still running the frontend build (typically ~1 to 2
  minutes). Inside `desktop:check`, the driver frontend build is deduplicated
  in-process across both Mac architectures (`aarch64-apple-darwin` and
  `x86_64-apple-darwin`), and invalidated whenever the release guard writes
  release assets or `--no-cache` is passed.
- **Force rebuild:** pass `--no-cache` to `driver:build` to re-stage and
  recompile even on a cache hit.

## Release isolation guard

The checked-in `apps/desktop/src-tauri/` crate never depends on the WebDriver
plugin or its capability ACL. Only the disposable staged copy under
`apps/desktop/build/driver-stage/` receives `tauri-plugin-wdio-webdriver` and
the `wdio-webdriver:default` permission. The staged driver also embeds its
render observer and native profile fixtures. The release has no fixture controls.

`buildAndVerifyRelease` (invoked by the `release-guard` stage) enforces this
boundary fail-closed:

1. Builds an unmodified release `.app` directly from `apps/desktop/src-tauri/`
   with `devUrl: null` and non-routable RFC 2606 stand-in Vite URLs.
2. Runs `verifyRelease` over the bundle and locked Cargo dependency graph
   (`cargo metadata --locked`): rejects any test driver crate, test ACL
   permission, test bundle identifier, development/localhost address, missing
   evidence, or driver strings embedded in the binary (even if renamed or
   stripped). It also rejects a password field or a password sign-in request in
   the web bundle or the binary, and a permission that names a password or
   credentials.
3. Launches the release binary in an isolated temporary user home (`HOME` and
   `CFFIXED_USER_HOME`) with `TAURI_WEBDRIVER_PORT` and
   `WDIO_EMBEDDED_SERVER=true` set and asserts that no TCP listener binds the
   requested loopback port before terminating only that spawned process.

A person signs in to the desktop app only in the browser. `buildDriver` applies
the same password check to every driver build: to the web bundle and the
capabilities before the native build, and to the binary and the compiled
permissions after it. A test build therefore cannot have a way to sign in that a
release does not have.

## Windows cross-compilation check (compile only)

Local macOS verification checks Windows compilation without executing Windows
binaries:

```sh
CC_x86_64_pc_windows_gnu=x86_64-w64-mingw32-gcc \
CXX_x86_64_pc_windows_gnu=x86_64-w64-mingw32-g++ \
AR_x86_64_pc_windows_gnu=x86_64-w64-mingw32-ar \
CARGO_TARGET_X86_64_PC_WINDOWS_GNU_LINKER=x86_64-w64-mingw32-gcc \
cargo check --manifest-path apps/desktop/src-tauri/Cargo.toml --all-targets --target x86_64-pc-windows-gnu
```

This verifies the Windows-gated crate code, bundled DuckDB with Parquet, and
the updater plugin using Homebrew `mingw-w64` (`x86_64-w64-mingw32-gcc`). Never
attempt to run a compiled `.exe` locally on macOS.

## TypeScript and Vitest boundaries

`pnpm type-check:desktop` runs three TypeScript projects under `apps/desktop/`:

- `apps/desktop/tsconfig.json`: covers `main/`, `preload/`, `sync/`, `types/`,
  and `electrobun.config.ts` (including desktop tests, excluding only
  `main/ipc/registerServerApiHandlers/registerServerApiHandlers.test.ts` where
  Bun's `fetch.preconnect` conflicts with Vitest's `vi.fn()`) with Bun ambient
  types.
- `apps/desktop/tsconfig.node.json`: covers `scripts/` (including the SQLite
  migration generator/checker, scaffold validator, driver scripts, and
  `checkDesktop.ts`), `sync/`, and `vitest.config.ts` with Node ambient types
  and `ES2022` lib only (no DOM, Mocha, or WebdriverIO globals).
- `apps/desktop/tsconfig.wdio.json`: covers `tests/` and `wdio.conf.ts` with
  Node, `@wdio/globals/types`, and `@wdio/mocha-framework` ambient types plus
  `DOM` lib.

`apps/desktop/vitest.config.ts` includes only `main/**/*.test.ts`,
`preload/**/*.test.ts`, `sync/**/*.test.ts`, `scripts/**/*.test.ts`, and
`tests/driverSessionHelpers/**/*.test.ts` (excluding `*.integration.test.ts`),
keeping WebdriverIO `tests/*.spec.ts` files out of Vitest.

## Headless web layer check

For web-only UI or route behavior outside the native shell, run Playwright
headless one spec at a time from the repository root:

```sh
pnpm test:e2e <spec-name>.spec.ts
```

Never run the full E2E suite locally. Save manual browser screenshots under
`.temp/<branch-name-in-kebab-case>/`.
