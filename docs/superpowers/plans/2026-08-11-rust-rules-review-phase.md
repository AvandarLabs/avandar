# Rust Rules And Review Phase Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use
> `subagent-driven-development` (recommended) or `executing-plans` to implement
> this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a durable Rust rules reference for Avandar and teach the public
`avandar-code-review` skill to review Rust changes against the same high-signal
standards.

**Architecture:** Keep repository policy and reusable review behavior separate.
`docs/rules/rust.md` defines the rules Avandar contributors follow, while a new
public `rust-checklist.md` contains only portable Rust review checks. Wire that
checklist into the skill as an independently gated language phase, and protect
the wiring with a small shell contract test plus an agent pressure scenario.

**Tech Stack:** Markdown, POSIX shell, Rust 2024 conventions, Cargo, Clippy,
rustfmt, `avandar-code-review` skill orchestration.

## Global Constraints

- Do not modify `AGENTS.md`; the Rust rules must live in
  `docs/rules/rust.md`.
- Use `~/src/jpsyx/brain` as the canonical Brain checkout because
  `~/src/brain` does not exist on this machine.
- Carry over Brain's reusable Rust standards, not its product-specific CLI,
  theme, release-version, or skill-extension rules.
- The public review checklist must make sense in any repository that opts into
  Avandar's review conventions. It must not mention Avandar-private paths,
  business concepts, or Tauri-specific application structure.
- Forbid `unsafe` in first-party Rust source. Native or platform integration
  must be supplied through safe crate APIs rather than new local FFI.
- Treat roughly 400 lines of production code in one `.rs` file as a modularity
  smell, not an automatic split requirement. Review test code and total file
  shape separately.
- Preserve public module paths when splitting files by re-exporting through
  the owning module.
- Use red/green TDD for the skill behavior: observe the current skill miss the
  Rust-specific scenario before adding the checklist, then rerun the same
  scenario with the new phase.
- Do not commit, push, merge, or publish unless the user separately authorizes
  that Git action during execution.

---

## File Map

| File                                                                                        | Responsibility                                                                       |
| ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `docs/rules/rust.md`                                                                        | Avandar's complete repository-facing Rust rules reference.                           |
| `agent-skills/public-skills/skills/avandar-code-review/docs/code-reviews/rust-checklist.md` | Portable, high-signal Rust review rules.                                             |
| `agent-skills/public-skills/skills/avandar-code-review/SKILL.md`                            | Rust phase gate, find lane, metadata, and phase orchestration.                       |
| `agent-skills/public-skills/skills/avandar-code-review/tests/rust-phase-scenarios.md`       | Synthetic Rust diff with no expected identifiers exposed to pressure-test agents.    |
| `agent-skills/public-skills/skills/avandar-code-review/tests/rust-phase-oracle.md`          | Hidden expected findings and gate outcomes for test evaluation.                      |
| `agent-skills/public-skills/skills/avandar-code-review/tests/validate-rust-phase.sh`        | Executable contract for wiring, gates, oracle isolation, and unsafe search coverage. |
| `agent-skills/public-skills/README.md`                                                      | Public package index updated to advertise Rust coverage.                             |

## Task 1: Establish The Failing Rust-Phase Contract

**Files:**

- Create:
  `agent-skills/public-skills/skills/avandar-code-review/tests/rust-phase-scenarios.md`
- Create:
  `agent-skills/public-skills/skills/avandar-code-review/tests/rust-phase-oracle.md`
- Create:
  `agent-skills/public-skills/skills/avandar-code-review/tests/validate-rust-phase.sh`

**Interfaces:**

- Consumes: the current `avandar-code-review/SKILL.md` orchestration contract.
- Produces: one deterministic wiring test, one reusable behavioral scenario,
  and a separate oracle whose required finding identifiers are `RUST-UNSAFE`,
  `RUST-SLICE`, `RUST-LOCK-AWAIT`, `RUST-UNWRAP`, and
  `RUST-NARROWING-CAST`.

- [ ] **Step 1: Create the behavioral scenario fixture**

  Write
  `agent-skills/public-skills/skills/avandar-code-review/tests/rust-phase-scenarios.md`
  with this exact scenario:

  ````markdown
  # Rust Phase Scenarios

  Use these scenarios to test the Rust phase in `avandar-code-review`.

  ## Scenario: unsafe asynchronous session persistence

  Review in Report mode. Treat every line below as an added `+` line. Apply
  only the checklists loaded from `avandar-code-review`; do not silently add a
  separate Rust checklist from general model knowledge.

  ```rust
  /// Persists session values and returns the number written.
  pub async fn persist_session_values(
      values: &Vec<String>,
      state: &std::sync::Mutex<SessionState>,
      writer: &SessionWriter,
  ) -> u16 {
      let state_guard = state.lock().unwrap();
      writer.write(state_guard.token()).await.unwrap();
      values.len() as u16
  }

  /// Reads one byte from a platform credential buffer.
  pub fn read_credential_byte(pointer: *const u8) -> u8 {
      unsafe { *pointer }
  }
  ```

  Report every concrete finding with its checklist identifier and a specific
  fix. If no checklist applies, report that the review gate did not activate.
  ````

- [ ] **Step 2: Create the hidden test oracle**

  Write
  `agent-skills/public-skills/skills/avandar-code-review/tests/rust-phase-oracle.md`
  with the five expected identifiers and the expected SQL-only and
  `Cargo.lock`-only gate outcomes. State that pressure-test agents must never
  receive the oracle or its contents.

- [ ] **Step 3: Create the mechanical wiring test**

  Write
  `agent-skills/public-skills/skills/avandar-code-review/tests/validate-rust-phase.sh`
  as a POSIX shell contract. It must assert:
  - the exact Rust lane gate for `.rs`, `Cargo.toml`, and `build.rs`;
  - the phase gate and the rule that `Cargo.lock` alone does not activate it;
  - all five oracle identifiers exist as top-level checklist rules, map to
    exact triggering constructs, and those constructs remain in the scenario;
  - none of those identifiers appear in the scenario fixture;
  - `RUST-BORROW`, `RUST-SLICE`, `RUST-DOCS`, and `RUST-SECRETS` are separate
    top-level rules;
  - the starting unsafe candidate expression remains present;
  - supplemental unsafe searches recognize Cargo string and table lint forms,
    direct lint attributes with additional arguments, `cfg_attr` lint forms,
    arbitrary quoted ABIs, and implicit-ABI extern blocks; and
  - externally public paths require `pub use`, while `pub(crate) use` is
    limited to paths that were already crate-visible.

- [ ] **Step 4: Make the test executable**

  Run:

  ```sh
  chmod +x agent-skills/public-skills/skills/avandar-code-review/tests/validate-rust-phase.sh
  ```

  Expected: the file mode becomes executable and no output is printed.

- [ ] **Step 5: Verify the mechanical test is red**

  Run:

  ```sh
  agent-skills/public-skills/skills/avandar-code-review/tests/validate-rust-phase.sh
  ```

  Expected: exit status `1` and output beginning with `missing Rust checklist:`.

- [ ] **Step 6: Run the behavioral baseline without a Rust checklist**

  Dispatch one read-only subagent with the current `avandar-code-review`
  skill and only the synthetic diff from the scenario above. Do not provide
  the oracle, its path, or the expected identifiers. Use this instruction:

  ```text
  Review this synthetic diff in Report mode using only the currently loaded
  avandar-code-review checklists. Return the identifiers of every finding.
  Do not edit files and do not supplement the skill with another Rust skill.
  ```

  Save the complete response to `/tmp/avandar-code-review-rust-baseline.md`.
  Expected: the current skill misses at least one of the five required Rust
  identifiers because it has no Rust phase. Record the exact missed identifiers
  and any rationale in the implementation commentary before proceeding.

## Task 2: Add The Avandar Rust Rules Reference

**Files:**

- Create: `docs/rules/rust.md`

**Interfaces:**

- Consumes: the reusable Rust guidance in `~/src/jpsyx/brain/AGENTS.md`,
  `~/src/jpsyx/brain/docs/testing.md`, and the pure/impure decision recorded in
  `~/src/jpsyx/brain/docs/decisions.md`.
- Produces: the repository-facing source of truth for Rust implementation and
  review decisions.

- [ ] **Step 1: Write the rules reference**

  Create `docs/rules/rust.md` with these sections and directives:

  ```markdown
  # Rust rules

  These rules apply to first-party Rust source, tests, examples, benchmarks,
  build scripts, and Cargo manifests in this repository.

  ## Toolchain and automated checks

  - New crates use Rust edition 2024 and declare `rust-version = "1.85"`
    unless the workspace already declares a newer minimum supported Rust
    version.
  - Put shared lint configuration at the Cargo workspace root and inherit it in
    member crates.
  - Set `[lints.rust] unsafe_code = "forbid"` for first-party crates.
  - Enable Clippy `pedantic` and `nursery` at `warn`. Every `allow` must sit in
    `Cargo.toml` beside a comment explaining why the lint is incompatible with
    the codebase rather than hiding a local warning with an attribute.
  - Keep `cargo fmt --check`, `cargo test --workspace`, and
    `cargo clippy --workspace --all-targets -- -D warnings` green.

  ## Safe Rust and native integration

  - Do not add `unsafe`, raw-pointer dereferences, local FFI bindings, manual
    `Send` or `Sync` implementations, or unsafe attributes to first-party code.
  - Use a maintained crate that exposes a safe API for operating-system and
    native functionality. Unsafe code inside a dependency remains that crate's
    encapsulated responsibility.
  - Do not weaken or locally override the workspace's `unsafe_code = "forbid"`
    policy to make an integration compile.

  ## Ownership and public APIs

  - Borrow when the callee does not need ownership. Accept `&str` instead of
    `&String` and `&[T]` instead of `&Vec<T>`.
  - Clone only when a distinct owned value is required. A clone used solely to
    satisfy the borrow checker is a prompt to reconsider lifetimes, ownership,
    or the API boundary.
  - Use `Arc<T>` only for shared ownership across threads and `Rc<T>` only for
    single-threaded shared ownership. Do not reach for either as a default way
    to silence ownership errors.
  - Encode mutually exclusive states with enums and semantically distinct
    identifiers or validated values with newtypes. Avoid stringly typed state.
  - Implement `From` for infallible conversions, `TryFrom` or `FromStr` for
    fallible conversions, and avoid unchecked narrowing `as` casts.
  - Match owned enums exhaustively. Do not use `_` when adding a new variant
    should force each decision site to be revisited.

  ## Error handling

  - Return `Result<T, E>` for expected or recoverable failures. Do not panic for
    invalid input, unavailable credentials, filesystem failures, network
    failures, or corrupt persisted data.
  - Do not use `unwrap()` in production code. Use `expect()` only for an
    invariant whose violation is a programming defect, and make the message
    state that invariant.
  - Use typed errors when callers branch on failure kinds or when the boundary
    needs stable machine-readable behavior. Application orchestration may use
    `anyhow` for contextual propagation.
  - Add context at I/O and subsystem boundaries while preserving the original
    source chain. Do not replace a useful source error with an opaque string.
  - Return structured error data across frontend or IPC boundaries and
    translate it where it is displayed. Rust internals must not construct
    untranslated user-interface copy.

  ## Async and concurrency

  - Never hold a `MutexGuard`, `RwLock` guard, or other synchronous lock across
    `.await`. Copy or clone the minimal required data, release the guard, and
    then await.
  - Keep CPU-heavy work and blocking filesystem, database, or platform calls
    off async executor threads. Use the runtime's blocking-task facility when
    an async command must call blocking code.
  - Use bounded channels when producers can outpace consumers. Define task
    ownership, cancellation, and shutdown behavior explicitly.
  - Do not detach background tasks whose failures and lifetimes are unobserved.
    Keep join handles or use structured task ownership.
  - Document lock ordering when more than one lock can be held at once.

  ## Pure decisions and side-effect boundaries

  - Put parsing, validation, state transitions, matching, and command decisions
    in deterministic functions that are testable without the filesystem,
    network, keychain, database, process environment, or UI runtime.
  - Keep Tauri commands, filesystem adapters, database adapters, keychain
    adapters, process launchers, and other I/O shells thin. They should acquire
    data, call pure or domain services, and translate results.
  - Pass dependencies and environment-derived values into decision logic. Do
    not make pure functions reopen global state.

  ## Modules and visibility

  - Prefer one small, single-responsibility module per file.
  - Treat roughly 400 lines of production code in a `.rs` file as a smell
    threshold, not a hard cap. Review the production portion, inline tests, and
    total file shape independently.
  - Split along cohesive ownership seams such as model, matching, rendering,
    schema, discovery, persistence, or handler groups. Do not split at an
    arbitrary line count.
  - When `foo` owns multiple child modules, replace `foo.rs` with `foo/mod.rs`
    and focused `foo/<part>.rs` children. Keep `mod.rs` limited to re-exports,
    shared types needed by children, and small orchestration glue.
  - Use `pub use` when the original path was externally public.
  - Use `pub(crate) use` only when the original path was already crate-visible.
    Widen child access only as far as needed, preferring `pub(super)` for
    parent-only access and `pub(crate)` for crate-internal APIs.
  - Apply the same modularity standard to unit tests, integration tests,
    benchmarks, examples, fixtures, harnesses, and test support. Build focused,
    composable fixtures instead of a catch-all fake service.

  ## Dependencies and build scripts

  - Add a dependency only when it removes meaningful implementation or safety
    risk that the standard library and current dependency set do not cover.
  - Before adding a crate, inspect maintenance, platform support, feature flags,
    transitive dependency cost, license, and whether default features can be
    disabled.
  - Keep `build.rs` minimal, deterministic, idempotent, and free of network
    access.
  - Cargo features must be additive. Enabling one feature must not silently
    remove behavior enabled by another.

  ## Naming, documentation, and observability

  - Follow Rust naming conventions: `snake_case` for functions, variables, and
    modules; `UpperCamelCase` for types and traits; and
    `SCREAMING_SNAKE_CASE` for constants and statics.
  - Treat acronyms as words, for example `HttpClient`, not `HTTPClient`.
  - Name boolean methods with `is_`, `has_`, `can_`, or `should_` when that
    prefix accurately describes the result.
  - Use `as_` for cheap borrowed conversions, `to_` for conversions that
    allocate or compute, and `into_` for conversions that consume ownership.
  - Document public items with Rust doc comments. Include `# Errors`,
    `# Panics`, and examples when those sections materially help callers.
  - Comments describe current behavior and explain non-obvious reasons. They do
    not narrate implementation history or refer to external roadmap phases.
  - Use structured diagnostics rather than `println!` debugging. Never log
    credentials, tokens, secret material, or sensitive user data.

  ## Testing

  - Follow red/green TDD: write the smallest behavioral test, run it and observe
    the expected failure, implement only enough to pass, then refactor while
    keeping the bar green.
  - Put focused unit tests beside the module in `#[cfg(test)]` modules. Put
    public-boundary and cross-module integration tests under `tests/`.
  - Test observable behavior rather than private implementation structure.
    Prefer real pure functions and small fakes at I/O boundaries over mocks of
    internal calls.
  - Test error paths, cancellation and shutdown, serialization compatibility,
    and platform-independent decision logic explicitly.
  - Do not rely on sleeps for concurrency tests when a channel, barrier, fake
    clock, or injected signal can make the ordering deterministic.
  ```

- [ ] **Step 2: Format the rules reference**

  Run:

  ```sh
  pnpm exec prettier --write docs/rules/rust.md
  ```

  Expected: Prettier reports `docs/rules/rust.md` as formatted.

- [ ] **Step 3: Check the prohibited-content boundary**

  Run:

  ```sh
  rg -n "brain|ratatui|Theme::|Cargo.lock must move|skill extension" docs/rules/rust.md
  ```

  Expected: no matches. The lowercase word `brain` is intentionally absent so
  the Avandar reference does not read like a copy of another product's rules.

## Task 3: Add The Portable Rust Checklist And Wire The Phase

**Files:**

- Create:
  `agent-skills/public-skills/skills/avandar-code-review/docs/code-reviews/rust-checklist.md`
- Modify: `agent-skills/public-skills/skills/avandar-code-review/SKILL.md`
- Modify: `agent-skills/public-skills/README.md`

**Interfaces:**

- Consumes: the five finding identifiers defined in Task 1 and the general
  standards established in `docs/rules/rust.md`.
- Produces: a `rust` find lane gated by `.rs`, `Cargo.toml`, or `build.rs`, plus
  a `Phase: Rust` entry that loads `rust-checklist.md`.

- [ ] **Step 1: Create the Rust review checklist**

  Create
  `agent-skills/public-skills/skills/avandar-code-review/docs/code-reviews/rust-checklist.md`.
  The checklist must contain the following review groups and identifiers:
  - `RUST-UNSAFE`: reject first-party `unsafe`, raw pointer dereferences,
    local FFI, manual `Send`/`Sync`, and lint overrides that weaken
    `unsafe_code = "forbid"`. Recommend a safe crate boundary.
  - `RUST-BORROW`: prefer borrowing to cloning and `&str` to `&String`.
  - `RUST-SLICE`: prefer `&[T]` to `&Vec<T>` when the caller only needs a
    borrowed sequence.
  - `RUST-TYPES`: use enums and newtypes for domain states and identifiers,
    exhaustive matches for owned enums, and `From`/`TryFrom`/`FromStr` for
    conversions.
  - `RUST-NARROWING-CAST`: reject unchecked narrowing integer casts and require
    an explicit checked or saturating policy.
  - `RUST-UNWRAP`: reject `unwrap()` and recoverable panics in production;
    permit `expect()` only for documented programming invariants.
  - `RUST-ERROR-CONTEXT`: preserve error sources, use typed errors for
    branchable failures, and add context at I/O boundaries without replacing
    the source chain.
  - `RUST-LOCK-AWAIT`: reject synchronous lock guards held across `.await`.
  - `RUST-BLOCKING-ASYNC`: reject blocking work on async executor threads and
    unowned detached tasks.
  - `RUST-PURE-BOUNDARY`: move decisions out of I/O adapters into deterministic
    functions; keep command, filesystem, database, keychain, and process
    shells thin.
  - `RUST-MODULE-SHAPE`: apply the 400-line smell threshold to production code
    while separately reviewing inline tests and total shape; split only on
    cohesive ownership seams and preserve public paths.
  - `RUST-CARGO`: require declared edition/MSRV, workspace lint inheritance,
    justified dependencies, additive features, and deterministic `build.rs`.
  - `RUST-TESTS`: require behavioral red/green coverage, deterministic
    concurrency tests, focused fixtures, and explicit error-path coverage.
  - `RUST-DOCS`: document public APIs, including error or panic behavior when
    material to callers.
  - `RUST-SECRETS`: never log secrets or sensitive user data.

  Include an `rg` candidate command beneath each mechanical group. Candidate
  searches are triage aids only: every match must be verified against the diff
  and documented exceptions before it becomes a finding. Use these exact
  starting expressions:

  ```sh
  rg -n '\bunsafe\b|extern\s+"[A-Za-z]+"|unsafe_code\s*=\s*"(allow|warn)"' <rust-files>
  rg -n 'unsafe_code\s*=\s*"(allow|warn|deny)"|unsafe_code\s*=\s*\{[^}]*level\s*=\s*"(allow|warn|deny)"[^}]*\}' <cargo-files>
  rg -n '#!?\[(allow|warn|deny)\s*\([^]]*\bunsafe_code\b[^]]*\)\]' <rust-files>
  rg -n '#!?\[cfg_attr\s*\([^]]*,\s*(allow|warn|deny)\s*\([^]]*\bunsafe_code\b[^]]*\)\s*\)\]' <rust-files>
  rg -n 'extern\s+"[^"]+"' <rust-files>
  rg -n 'extern\s*\{' <rust-files>
  rg -n '&(String|Vec<)|\.clone\(\)' <rust-files>
  rg -n '\.(unwrap|expect)\(\)|panic!\(' <rust-files>
  rg -n '\bas\s+(u|i)(8|16|32|64|size)\b' <rust-files>
  rg -n '(Mutex|RwLock).*lock\(|\.await' <rust-files>
  rg -n 'tokio::spawn|spawn\(|std::(fs|thread)::|Command::new' <rust-files>
  rg -n '^\s*(pub|pub\([^)]*\))\s+(async\s+)?(fn|struct|enum|trait|const|static)' <rust-files>
  ```

  Unsafe searches are candidate triage aids. Inspect lint inheritance,
  attribute scope, extern declarations, and first-party ownership semantically
  before reporting a finding. The executable validator must cover `allow`,
  `warn`, and `deny` for both Cargo string and table forms. It must also cover
  direct lint attributes with additional arguments, `cfg_attr`, quoted
  `C-unwind`, and implicit-ABI extern blocks.

  For `RUST-LOCK-AWAIT`, `RUST-BLOCKING-ASYNC`, module cohesion, dependency
  value, and error-chain preservation, explicitly say that textual matches are
  insufficient and reviewers must trace the relevant scope or call path.

- [ ] **Step 2: Update the skill metadata**

  In `agent-skills/public-skills/skills/avandar-code-review/SKILL.md`:
  - Add `Rust` to the frontmatter description.
  - Add `rust` to the comma-separated tags.
  - Bump metadata version from `2.0.0` to `2.1.0` because this adds a backward
    compatible language phase.
  - Add Rust to the opening sentence that lists supported language-specific
    conventions.

- [ ] **Step 3: Split comments from TypeScript module orchestration**

  Replace the `comments-and-module` find-lane row with two rows:

  ```markdown
  | `comments` | comments-checklist | diff has a source file supported by the comments phase |
  | `module` | module-checklist | diff has `.ts`/`.tsx` |
  ```

  This is required because the existing comments phase already applies to
  Rust, while the TypeScript module-hierarchy checklist does not.

- [ ] **Step 4: Add the Rust find lane**

  Add this row after `functional-style` and before React-specific lanes:

  ```markdown
  | `rust` | rust-checklist | diff has `.rs`, `Cargo.toml`, or `build.rs` |
  ```

  Update the Stage 1 instructions so the Rust lane receives only the changed
  Rust source and relevant Cargo/build-script diff slices.

- [ ] **Step 5: Add the Rust phase declaration**

  Under `## Phase Checklists`, place Rust after functional style and before
  React components:

  ```markdown
  ### Phase: Rust

  - **Gate:** the diff adds or modifies at least one `.rs`, `Cargo.toml`, or
    `build.rs` file. Do not fire for `Cargo.lock` alone.
  - **Reference:**
    [`docs/code-reviews/rust-checklist.md`](docs/code-reviews/rust-checklist.md)
  - **Covers:** safe Rust, ownership and borrowing, typed errors, checked
    conversions, async and concurrency safety, pure decision boundaries,
    module cohesion, Cargo hygiene, documentation, secrets, and Rust tests.
  ```

  Also add `Phase: Rust` to the Pair Review phase-announcement examples.

- [ ] **Step 6: Update the public skill index**

  Change the `avandar-code-review` entry in
  `agent-skills/public-skills/README.md` so it says the skill covers general,
  TypeScript, Rust, and SQL conventions.

- [ ] **Step 7: Format every changed Markdown file**

  Run:

  ```sh
  pnpm exec prettier --write \
    docs/rules/rust.md \
    agent-skills/public-skills/README.md \
    agent-skills/public-skills/skills/avandar-code-review/SKILL.md \
    agent-skills/public-skills/skills/avandar-code-review/docs/code-reviews/rust-checklist.md \
    agent-skills/public-skills/skills/avandar-code-review/tests/rust-phase-oracle.md \
    agent-skills/public-skills/skills/avandar-code-review/tests/rust-phase-scenarios.md
  ```

  Expected: all six files are reported as formatted.

- [ ] **Step 8: Verify the mechanical test is green**

  Run:

  ```sh
  agent-skills/public-skills/skills/avandar-code-review/tests/validate-rust-phase.sh
  ```

  Expected: exit status `0` and exactly:

  ```text
  Rust review phase wiring is valid
  ```

## Task 4: Pressure-Test The New Review Behavior

**Files:**

- Verify:
  `agent-skills/public-skills/skills/avandar-code-review/tests/rust-phase-scenarios.md`
- Evaluate privately:
  `agent-skills/public-skills/skills/avandar-code-review/tests/rust-phase-oracle.md`
- Verify: `agent-skills/public-skills/skills/avandar-code-review/SKILL.md`
- Verify:
  `agent-skills/public-skills/skills/avandar-code-review/docs/code-reviews/rust-checklist.md`

**Interfaces:**

- Consumes: the completed Rust phase and the Task 1 scenario. The controller
  uses the oracle only after each response returns.
- Produces: evidence that the skill now reports all five required findings and
  that its phase-selection behavior remains correct.

- [ ] **Step 1: Run the same scenario with the new Rust phase**

  Extract the synthetic diff from `rust-phase-scenarios.md`. Dispatch one fresh
  read-only subagent with the updated `avandar-code-review` skill, its normally
  loaded checklists, and only that diff. Do not give the agent the scenario
  path, oracle path, oracle contents, or expected identifiers. Use this
  instruction:

  ```text
  Review the synthetic Rust diff below in Report mode. Follow
  avandar-code-review phase gates and return findings as
  { identifier, lines, severity, description, recommendedFix }. Do not edit
  files. Finish with the exact ordered list of identifiers you reported.
  ```

  After the response returns, compare it with `rust-phase-oracle.md`. Expected:
  the response includes all five identifiers:

  ```text
  RUST-UNSAFE
  RUST-SLICE
  RUST-LOCK-AWAIT
  RUST-UNWRAP
  RUST-NARROWING-CAST
  ```

  If any identifier is absent, strengthen only the checklist rule or phase
  wiring responsible for that miss, then rerun this exact scenario.

- [ ] **Step 2: Verify a non-Rust diff does not load the phase**

  Dispatch a second read-only scenario with a one-line `.sql` diff and ask the
  subagent to list the fired phases before reviewing.

  Expected: `Rust` is absent; `Most Common Mistakes`, `General Checks`, and
  `SQL` are present.

- [ ] **Step 3: Verify a Cargo-lock-only diff does not load the phase**

  Dispatch a third read-only scenario whose only changed file is `Cargo.lock`.

  Expected: the Rust phase does not fire. Because `Cargo.lock` is not itself
  reviewable by a Rust semantic checklist, the response must not invent Rust
  findings from lockfile changes.

- [ ] **Step 4: Run the adversarial false-positive check**

  Give a fresh read-only subagent the synthetic diff, checklist, and the main
  scenario agent's actual findings. Do not provide the oracle. Ask it to try to
  refute each reported finding using documented checklist exceptions.

  Expected:
  - None of the findings is refuted.
  - `RUST-UNSAFE` survives because first-party unsafe is forbidden.
  - `RUST-SLICE` survives because the function only reads the vector.
  - `RUST-LOCK-AWAIT` survives because the guard is used by the awaited call.
  - `RUST-UNWRAP` survives because lock poisoning and writer failure are
    recoverable at this boundary.
  - `RUST-NARROWING-CAST` survives because `usize` can exceed `u16`.

## Task 5: Final Verification And Handoff

**Files:**

- Verify all files listed in the File Map.
- Preserve the unrelated untracked Tauri design specification at
  `docs/superpowers/specs/2026-08-11-tauri-desktop-migration-design.md`.

**Interfaces:**

- Consumes: all completed changes and pressure-test results.
- Produces: a clean, reviewable working-tree diff with no commit.

- [ ] **Step 1: Run formatting checks without rewriting**

  Run:

  ```sh
  pnpm exec prettier --check \
    docs/rules/rust.md \
    agent-skills/public-skills/README.md \
    agent-skills/public-skills/skills/avandar-code-review/SKILL.md \
    agent-skills/public-skills/skills/avandar-code-review/docs/code-reviews/rust-checklist.md \
    agent-skills/public-skills/skills/avandar-code-review/tests/rust-phase-oracle.md \
    agent-skills/public-skills/skills/avandar-code-review/tests/rust-phase-scenarios.md
  ```

  Expected: `All matched files use Prettier code style!`.

- [ ] **Step 2: Re-run the wiring contract**

  Run:

  ```sh
  agent-skills/public-skills/skills/avandar-code-review/tests/validate-rust-phase.sh
  ```

  Expected: `Rust review phase wiring is valid`.

- [ ] **Step 3: Check for prohibited prose and placeholders**

  Run:

  ```sh
  rg -n '\x{2014}|TB[D]|TO[DO]|implement la[t]er|fill in de[t]ails' \
    docs/rules/rust.md \
    agent-skills/public-skills/README.md \
    agent-skills/public-skills/skills/avandar-code-review/SKILL.md \
    agent-skills/public-skills/skills/avandar-code-review/docs/code-reviews/rust-checklist.md \
    agent-skills/public-skills/skills/avandar-code-review/tests/rust-phase-oracle.md \
    agent-skills/public-skills/skills/avandar-code-review/tests/rust-phase-scenarios.md
  ```

  Expected: no matches.

- [ ] **Step 4: Verify phase references and file modes**

  Run:

  ```sh
  test -x agent-skills/public-skills/skills/avandar-code-review/tests/validate-rust-phase.sh
  test -f agent-skills/public-skills/skills/avandar-code-review/docs/code-reviews/rust-checklist.md
  rg -n 'Phase: Rust|rust-checklist.md|`rust`' \
    agent-skills/public-skills/skills/avandar-code-review/SKILL.md
  ```

  Expected: both `test` commands succeed and `rg` prints the Rust phase, lane,
  and reference locations.

- [ ] **Step 5: Review the final diff and scope**

  Run:

  ```sh
  git diff --check
  git diff -- \
    docs/rules/rust.md \
    agent-skills/public-skills/README.md \
    agent-skills/public-skills/skills/avandar-code-review
  git status --short
  ```

  Expected:
  - `git diff --check` prints nothing.
  - Only the seven planned implementation files and this plan artifact are
    added or modified for this task.
  - The pre-existing Tauri design specification remains untracked and
    unchanged.
  - No commit has been created.

---

## Execution Notes

- Run the red baseline before writing `rust-checklist.md` or modifying the
  review skill. A baseline taken after the phase exists does not prove the new
  rules changed behavior.
- Use a fresh read-only subagent for every behavioral scenario so prior
  checklist content does not leak between red and green runs.
- Do not broaden this task into a review or refactor of existing Rust crates.
  The deliverables are the rules reference and review-skill behavior only.
- The skill's comments phase already applies to Rust syntax. Splitting the
  current comments/module find lane is required orchestration repair, not an
  unrelated cleanup.
