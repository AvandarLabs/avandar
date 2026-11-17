# Tauri Packaging, Updates, and Acceptance Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Produce signed installers for both macOS architectures and Windows x64, publish mandatory-signature updater artifacts through GitHub Releases, and complete clean-machine parity acceptance.

**Architecture:** Tauri builds DMG and NSIS bundles in native GitHub Actions runners. Apple Developer ID signing/notarization and the user-approved Windows signing provider run only in a protected release environment. Tauri updater signatures use a separate protected private key. The app checks GitHub Releases only after local startup, exposes progress through a narrow native update service, and installs only after user confirmation.

**Tech Stack:** Tauri bundler/updater/process plugins, GitHub Actions, Apple Developer ID/notarization, Windows Authenticode, NSIS

## Global Constraints

- Complete Plans 00 through 04 first.
- Do not add Linux, MSI, Mac App Store, or Microsoft Store packaging.
- Update signatures are mandatory. Platform signing and updater signing are separate controls and both must pass.
- Updater/network failure never blocks local startup.
- Do not expose a general process, shell, HTTP, or filesystem API to the renderer.
- Do not place private keys, certificates, passwords, or signing-provider credentials in the repository or CI artifacts.
- Writing workflows does not authorize triggering a release. Stop for explicit user authorization before pushing a tag, publishing a GitHub Release, or otherwise publishing artifacts.
- Creating or changing GitHub environments, environment rules, variables, or secrets is operator-owned. Show the exact required names and values that can be determined, then stop for the user to configure them.
- The Windows signing provider is an explicit user decision because it creates an external account, cost, and credential model. Do not select or configure a provider without that approval.
- Do not commit or push unless separately authorized.

## File Map

Create:

- `apps/desktop/src-tauri/tauri.release.conf.json`
- `apps/desktop/src-tauri/src/updates/mod.rs`
- `apps/desktop/src-tauri/src/updates/service.rs`
- `apps/desktop/src-tauri/src/updates/state.rs`
- `apps/desktop/src-tauri/src/commands/updates.rs`
- `apps/desktop/src-tauri/tests/update_policy.rs`
- `apps/desktop/src-tauri/tests/release_configuration.rs`
- `src/components/DesktopUpdater/DesktopUpdater.tsx`
- `src/components/DesktopUpdater/DesktopUpdater.module.css`
- `src/components/DesktopUpdater/DesktopUpdater.test.tsx`
- `apps/desktop/scripts/verify-release-artifacts/main.ts`
- `apps/desktop/scripts/verify-release-artifacts/main.test.ts`
- `apps/desktop/scripts/packaged-smoke/main.ts`
- `scripts/validate-desktop-workflows/main.ts`
- `scripts/validate-desktop-workflows/main.test.ts`
- `.github/workflows/desktop-release.yaml`
- `docs/desktop-release-acceptance.md`

Modify:

- `apps/desktop/src-tauri/Cargo.toml`
- `apps/desktop/src-tauri/tauri.conf.json`
- `apps/desktop/src-tauri/capabilities/main.json`
- `apps/desktop/src-tauri/src/app/setup.rs`
- `apps/desktop/src-tauri/src/app/state.rs`
- `apps/desktop/src-tauri/src/commands/mod.rs`
- `apps/desktop/src-tauri/src/lib.rs`
- `apps/desktop/package.json`
- `src/lib/offline/registerServiceWorker.ts`
- `.github/workflows/pr-develop.yaml`
- `apps/desktop/README.md`
- `package.json`

Delete:

- `.github/workflows/desktop-tauri-spike.yaml` after its permanent checks move into PR CI

## Final Target Matrix

| Runner           | Rust target              | Artifact                                                    |
| ---------------- | ------------------------ | ----------------------------------------------------------- |
| `macos-15`       | `aarch64-apple-darwin`   | Signed, notarized DMG plus updater `.app.tar.gz` and `.sig` |
| `macos-15-intel` | `x86_64-apple-darwin`    | Signed, notarized DMG plus updater `.app.tar.gz` and `.sig` |
| `windows-latest` | `x86_64-pc-windows-msvc` | Signed NSIS setup executable plus updater bundle and `.sig` |

Use the listed native GitHub runners. If GitHub deprecates a label before implementation, replace it only with the official same-architecture successor and update the workflow test. Do not report an architecture as proven from `cargo check` alone; its actual installer must be produced and inspected.

## Required Protected Configuration

The user or repository operator creates a GitHub environment named `desktop-release` with required reviewers and tag protection. The implementation agent must not mutate GitHub settings or secrets without separate authorization.

Tauri updater secrets:

- `TAURI_SIGNING_PRIVATE_KEY`
- `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`

macOS secrets and variables:

- `APPLE_CERTIFICATE`: base64 Developer ID Application `.p12`
- `APPLE_CERTIFICATE_PASSWORD`: `.p12` export password
- `KEYCHAIN_PASSWORD`: ephemeral CI keychain password
- `APPLE_SIGNING_IDENTITY`: exact Developer ID Application identity
- `APPLE_API_ISSUER`: App Store Connect issuer ID
- `APPLE_API_KEY`: App Store Connect key ID
- `APPLE_API_PRIVATE_KEY`: downloaded App Store Connect `.p8` contents

The workflow writes `APPLE_API_PRIVATE_KEY` to a temporary `.p8`, masks its path, exports that path as `APPLE_API_KEY_PATH`, and deletes it in an always-run cleanup step.

Windows configuration remains provider-neutral until the user approves one of Tauri's supported Authenticode approaches. The approved provider must supply either Tauri's certificate settings or one exact `bundle.windows.signCommand` whose only artifact substitution is `%1`. Record the provider-specific secret and variable names in this section before implementation. Never insert illustrative account, certificate, or endpoint values into release configuration.

The repository stores only the updater public key and non-secret, user-approved signing configuration. The updater private key and all platform-signing credentials remain in the protected environment.

## Task 1: Freeze Version and Release Configuration

- [ ] Write release-configuration tests first. Assert:
  - product name `Avandar`
  - identifier `com.avandarlabs.desktop`
  - version resolves from root `package.json`
  - ordinary development configuration accepts the current `0.10.2-dev` version
  - the separate release validator accepts only stable SemVer and rejects `-dev`
  - bundles are DMG on macOS and NSIS on Windows
  - updater artifacts are enabled
  - endpoint is `https://github.com/AvandarLabs/avandar/releases/latest/download/latest.json`
  - updater public key is non-placeholder
  - Windows WebView2 install mode is explicit

- [ ] Run and confirm RED.
- [ ] Keep shared development values in `tauri.conf.json`. Put signing and release-only overrides in `tauri.release.conf.json` so local debug builds do not require credentials.
- [ ] Add a release-only version validator that accepts an explicit tag/version input. Do not require the parity branch itself to carry a stable release version. The user selects N and N+1 before an authorized release exercise.
- [ ] Select NSIS `downloadBootstrapper` unless clean-machine offline installer acceptance proves an embedded/offline WebView2 runtime is required. Record the selected mode and tradeoff in the acceptance doc.
- [ ] Generate final icons from `public/logo.png`:

```bash
pnpm --filter @avandar/desktop tauri icon ../../public/logo.png
```

- [ ] Confirm configuration tests GREEN.

## Task 2: Implement a Narrow Native Update Service

- [ ] Write Rust tests first for no update, update available, offline check failure, invalid signature, progress state, download failure, installed-pending-restart, and relaunch authorization.
- [ ] Add frontend tests first for check-after-readiness, offline silence, translated available/download/restart UI, visible progress, user confirmation, and failure recovery.
- [ ] Confirm RED.
- [ ] Initialize the pinned Rust updater and process plugins. Do not add their JavaScript packages or renderer permissions. Expose only:

```text
desktop_update_status
desktop_update_check
desktop_update_download_and_install
desktop_update_relaunch
```

- [ ] The renderer must not receive generic updater or process plugin access. Commands call plugin APIs in Rust.
- [ ] Check only after local startup reaches a terminal readiness state. Do not check during DB migration or auth restore.
- [ ] Download/install requires explicit user action. Relaunch requires a second explicit action after installation is ready.
- [ ] Update errors use stable structured codes and translated renderer copy.
- [ ] Confirm GREEN.

## Task 3: Verify Updater Metadata and Signatures

- [ ] Write validator tests first with valid and invalid artifact directories. Cover missing signature, wrong signature, missing target in `latest.json`, duplicate target, incorrect URL, mismatched version, tampered artifact/signature rejection, and accidental private-key artifact.
- [ ] Confirm RED.
- [ ] Implement `verify-release-artifacts` to inspect:
  - both macOS DMGs
  - both `.app.tar.gz` updater bundles and signatures
  - Windows NSIS setup and updater signature
  - `latest.json` platform entries including `darwin-aarch64`, `darwin-x86_64`, and `windows-x86_64`
  - version equality with the release tag and root package version

- [ ] Use Tauri's signer verification rather than reimplementing signature cryptography.
- [ ] Confirm GREEN using Plan 00's protected test-only updater key fixture.

## Task 4: Add Unsigned Desktop PR CI

- [ ] Add failing workflow structure tests in `scripts/validate-desktop-workflows/main.test.ts` before editing `.github/workflows/pr-develop.yaml`. Implement the parser and assertions in `scripts/validate-desktop-workflows/main.ts` only after the tests are RED.
- [ ] Add an independent `desktop-native` matrix that runs only when relevant paths change. It installs pnpm, Node, Rust, and platform prerequisites, then runs:

```bash
pnpm install --frozen-lockfile
pnpm test:desktop
pnpm type-check:desktop
pnpm --filter @avandar/desktop exec cargo fmt --manifest-path src-tauri/Cargo.toml --check
pnpm --filter @avandar/desktop cargo:test
pnpm --filter @avandar/desktop cargo:clippy
pnpm desktop:check-runtime
pnpm --filter @avandar/desktop tauri build --debug
```

- [ ] Build unsigned artifacts for both macOS architectures and Windows x64. Upload them as CI artifacts; never create a release from a pull request.
- [ ] Keep Supabase production credentials out of this job. Native network tests use local mocks.
- [ ] Delete `.github/workflows/desktop-tauri-spike.yaml` after every reusable spike check is represented in `desktop-native`. This prevents duplicate three-target builds on later pull requests. Update the workflow structure tests to require its absence.

## Task 5: Add Protected GitHub Release Workflow

- [ ] Extend `scripts/validate-desktop-workflows/main.test.ts` first with release-workflow tests for trigger, permissions, environment, target matrix, version guard, secrets, artifact verification, and no release execution on pull requests.
- [ ] Create `.github/workflows/desktop-release.yaml` with:
  - `v*` tag push
  - manual dispatch with a required `tag` input
  - concurrency keyed by tag with cancellation disabled
  - a prepare job that validates exact `vX.Y.Z`, resolves manual input versus pushed tag, confirms the tag exists, checks out that exact tag, and verifies it matches the root package version
  - Corepack plus the repo's pinned Node version
  - stable Rust and Rust cache
  - native target setup
  - three build/sign jobs with `contents: read`, the `desktop-release` protected environment, updater signing variables, and `--config src-tauri/tauri.release.conf.json`
  - Apple signing and Tauri-managed notarization only in macOS jobs
  - the approved Authenticode configuration only in the Windows job
  - private workflow-artifact upload from each build job, not GitHub Release upload
  - one fan-in verification job that downloads all three workflow artifacts, verifies platform signatures plus updater signatures, assembles and validates one `latest.json`, and produces a release payload
  - one publication job that alone has `contents: write`, depends on the complete fan-in job, creates a draft GitHub Release, uploads the already-verified payload, verifies every remote asset, and makes the release public only after the complete payload is present

- [ ] The three build jobs may use Tauri Action to build, but must omit release identifiers and release-upload options. Set `projectPath: apps/desktop` and pass `args: --config src-tauri/tauri.release.conf.json --target <target>`.
- [ ] The publication job checks out the validated tag and uses the verified workflow payload. It must never rebuild or sign.
- [ ] Use current supported major versions from official Tauri workflow documentation when implementing. Pin third-party actions by immutable SHA if repository policy requires it.
- [ ] The workflow must fail rather than publish unsigned or partially signed artifacts.

## Task 6: Add Packaged Smoke Testing

- [ ] Write the smoke protocol test first. The packaged app must write a readiness marker only after the window and startup registry are available, accept a test-only clean-shutdown request, and produce redacted logs.
- [ ] Gate test-only control behind debug/test configuration that cannot be enabled by the production release config.
- [ ] On macOS and Windows CI, launch the built app, wait for readiness with a bounded timeout, request shutdown, assert exit 0, and scan logs for sentinel secrets.
- [ ] Do not use a long sleep as readiness detection.

## Task 7: Verify Platform Signatures Before Release

- [ ] Configure each macOS Tauri build to perform Developer ID signing, notarization, and stapling exactly once through the documented Tauri environment variables. Do not submit the artifact a second time in a later verification step.
- [ ] After Tauri completes signing, notarization, and stapling, macOS jobs run `codesign --verify --deep --strict`, inspect the signing authority, run `spctl --assess`, and verify the stapled ticket on the final DMG.
- [ ] Windows jobs run `Get-AuthenticodeSignature` on the application executable and NSIS installer. Assert `Status` is `Valid` and the signer subject matches the configured certificate profile.
- [ ] Run the updater-artifact validator only after platform signature verification succeeds.
- [ ] Upload diagnostic logs without certificates, tokens, private keys, or full environment dumps.

## Task 8: Complete Update-from-Previous Acceptance

- [ ] After explicit user approval for a release exercise, update the root `package.json` to stable version N, refresh `pnpm-lock.yaml`, create the N artifact from that exact reviewed revision, then repeat from a separately reviewed revision for N+1. Do not make the parity branch stable merely to satisfy a test, and do not create tags or releases without the separate Git authorization required by this plan.
- [ ] Prepare two stable test versions, N and N+1, with updater-compatible version numbers and the same embedded public key.
- [ ] Install signed N on clean macOS Apple Silicon, macOS Intel, and Windows x64 machines.
- [ ] Publish N+1 to a controlled GitHub Release only after the user explicitly authorizes the GitHub publication action.
- [ ] Confirm N detects N+1 after local startup, shows translated availability and progress, verifies signature, installs, requests explicit relaunch, starts N+1, and preserves local data plus keychain session.
- [ ] Tamper with one fixture and confirm installation is rejected.
- [ ] Disable connectivity and confirm the app starts locally without an update error blocking the UI.

## Task 9: Run Clean-Machine Acceptance

- [ ] Complete `docs/desktop-release-acceptance.md` for each target:
  1. Install signed artifact.
  2. Launch without developer tools or Bun installed.
  3. Sign in.
  4. Quit and relaunch offline.
  5. Use the currently reachable SQLite and DuckDB functionality offline.
  6. Reconnect and refresh.
  7. Run RPC and Edge Function parity flows.
  8. Sign out.
  9. Install the signed update from N to N+1.
  10. Uninstall.

- [ ] Record exact OS version, architecture, installer filename, application version, signature result, updater result, and any residual app-data behavior.
- [ ] Record separate Rust integration and desktop-adapter evidence for CSV, XLSX, and Parquet import on each target. The current renderer has no production import UI call site, so clean-machine acceptance must not add or claim a new visible import flow.
- [ ] Do not record email addresses, tokens, dataset contents, or keychain payloads.

## Task 10: Final Parity Verification

- [ ] Run:

```bash
pnpm install --frozen-lockfile
pnpm test:desktop
pnpm type-check:desktop
pnpm --filter @avandar/desktop exec cargo fmt --manifest-path src-tauri/Cargo.toml --check
pnpm --filter @avandar/desktop cargo:test
pnpm --filter @avandar/desktop cargo:clippy
pnpm desktop:check-runtime
pnpm test:e2e tests/e2e/desktop-tauri-parity.spec.ts
pnpm vite-script apps/desktop/scripts/verify-release-artifacts/main.ts -- <artifact-dir>
git diff --check
```

- [ ] Confirm all three native CI targets and packaged smoke jobs are green.
- [ ] Confirm signed clean-machine acceptance is complete for all three targets.
- [ ] Confirm the future Electrobun sync roadmap has not been implemented or converted in this worktree.
- [ ] Request a final Avandar code review including the Rust phase before asking for merge or publication authorization.

## Exit Gate

This plan is complete only when all target installers are validly platform-signed, macOS artifacts are notarized and stapled, updater artifacts have mandatory valid signatures, N-to-N+1 updates work from GitHub Releases on all targets, clean-machine acceptance is recorded, and offline startup remains independent of GitHub availability.

## Official References

- [Tauri updater](https://v2.tauri.app/plugin/updater/)
- [Tauri process plugin](https://v2.tauri.app/plugin/process/)
- [Tauri GitHub Actions pipeline](https://v2.tauri.app/distribute/pipelines/github/)
- [Tauri macOS signing](https://v2.tauri.app/distribute/sign/macos/)
- [Tauri Windows signing](https://v2.tauri.app/distribute/sign/windows/)
- [Tauri Windows installer](https://v2.tauri.app/distribute/windows-installer/)
