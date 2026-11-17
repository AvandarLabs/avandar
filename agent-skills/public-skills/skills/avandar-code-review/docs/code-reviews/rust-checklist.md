# Rust Checklist

Use this checklist only when the diff includes Rust source, `Cargo.toml`, or
`build.rs`. Candidate searches are triage aids only: verify every match against
the diff and documented exceptions before reporting a finding.

- **RUST-UNSAFE:** Reject first-party `unsafe`, raw-pointer dereferences, local
  FFI, manual `Send` or `Sync` implementations, and lint overrides that weaken
  `unsafe_code = "forbid"`. These escape Rust's safety guarantees, so prefer a
  maintained dependency that exposes a safe crate boundary. Exception: code
  wholly inside a third-party dependency is outside the reviewed first-party
  diff.

  **Find candidates:**

  ```sh
  rg -n '\bunsafe\b|extern\s+"[A-Za-z]+"|unsafe_code\s*=\s*"(allow|warn)"' <rust-files>
  ```

  Retain the starting expression above for contract compatibility. Also search
  Cargo lint configuration for string and table forms that replace `forbid`
  with an overridable level:

  ```sh
  rg -n 'unsafe_code\s*=\s*"(allow|warn|deny)"|unsafe_code\s*=\s*\{[^}]*level\s*=\s*"(allow|warn|deny)"[^}]*\}' <cargo-files>
  ```

  Search Rust source for crate-level or item-level lint attributes that weaken
  the policy, including attributes with a `reason` or other arguments:

  ```sh
  rg -n '#!?\[(allow|warn|deny)\s*\([^]]*\bunsafe_code\b[^]]*\)\]' <rust-files>
  ```

  Search conditional lint attributes separately because `cfg_attr` wraps the
  lint level:

  ```sh
  rg -n '#!?\[cfg_attr\s*\([^]]*,\s*(allow|warn|deny)\s*\([^]]*\bunsafe_code\b[^]]*\)\s*\)\]' <rust-files>
  ```

  Search arbitrary quoted ABIs separately so values such as `C-unwind` are not
  missed by the narrower starting expression:

  ```sh
  rg -n 'extern\s+"[^"]+"' <rust-files>
  ```

  Search implicit-ABI extern blocks, which contain no quoted ABI:

  ```sh
  rg -n 'extern\s*\{' <rust-files>
  ```

  Textual matches are insufficient: inspect lint inheritance, attribute scope,
  extern declarations, and whether the changed code is first-party before
  reporting a finding.

- **RUST-BORROW:** Prefer borrowing to cloning when the callee does not need
  ownership, and accept `&str` instead of `&String`. These signatures avoid
  unnecessary allocation and make ownership requirements clear. Exception:
  clone or take ownership when the returned value, task, or data lifetime
  genuinely requires an independently owned value.

  **Find candidates:**

  ```sh
  rg -n '&String|\.clone\(\)' <rust-files>
  ```

- **RUST-SLICE:** Prefer `&[T]` to `&Vec<T>` when a caller only needs to pass a
  borrowed sequence. A slice accepts arrays and other contiguous storage in
  addition to vectors, which keeps the API from requiring an irrelevant
  container type. Exception: accept `&Vec<T>` only when the vector's capacity
  or another vector-specific API is part of the contract.

  **Find candidates:**

  ```sh
  rg -n '&Vec<' <rust-files>
  ```

- **RUST-TYPES:** Use enums for mutually exclusive domain states and newtypes
  for semantically distinct identifiers or validated values. Match owned enums
  exhaustively, and use `From`, `TryFrom`, or `FromStr` for conversions so new
  variants and fallible boundaries remain explicit. Exception: a wildcard arm
  is appropriate only when the enum is non-exhaustive or intentionally forwards
  unknown values without making a local decision.

- **RUST-NARROWING-CAST:** Reject unchecked narrowing integer casts. Require an
  explicit `TryFrom`, checked conversion, or saturating policy because `as` can
  silently truncate or change sign. Exception: a widening cast, or a narrowing
  cast proven safe by an adjacent checked bound, may remain when the proof is
  clear in the changed scope.

  **Find candidates:**

  ```sh
  rg -n '\bas\s+(u|i)(8|16|32|64|size)\b' <rust-files>
  ```

- **RUST-UNWRAP:** Reject `unwrap()` and recoverable panics in production code.
  Permit `expect()` only for a documented programming invariant whose violation
  is a defect, not input, I/O, or another recoverable failure. Exception:
  `unwrap()` or `panic!` in focused tests may be valid when it makes a failed
  test explicit.

  **Find candidates:**

  ```sh
  rg -n '\.(unwrap|expect)\(\)|panic!\(' <rust-files>
  ```

  The required starting expression is retained for contract compatibility and
  covers `unwrap()` and `panic!` candidates. Run this supplemental expression
  to find valid `expect()` calls with invariant messages:

  ```sh
  rg -n '\.expect\s*\(' <rust-files>
  ```

- **RUST-ERROR-CONTEXT:** Preserve error sources, use typed errors when callers
  branch on failure kinds, and add context at I/O boundaries without replacing
  the source chain. Textual matches are insufficient: trace the error type and
  propagation path before deciding whether a source is lost. Exception:
  application-level orchestration may use an opaque error type when callers do
  not branch on it and its source chain remains available.

- **RUST-LOCK-AWAIT:** Reject a synchronous lock guard held across `.await`.
  Release the guard after copying the minimum required data, then await, because
  a suspended task can block every other contender. Textual matches are
  insufficient: trace each guard's lexical scope and call path before reporting
  a finding. Exception: an async-aware synchronization primitive whose guard is
  deliberately designed to cross awaits needs an API-specific review instead.

  **Find candidates:**

  ```sh
  rg -n '(Mutex|RwLock).*lock\(|\.await' <rust-files>
  ```

- **RUST-BLOCKING-ASYNC:** Reject blocking work on async executor threads and
  unowned detached tasks. Use the runtime's blocking facility where needed and
  retain structured ownership, cancellation, and error handling for spawned
  work. Textual matches are insufficient: trace the relevant call path and task
  lifetime before reporting a finding. Exception: a task may be detached only
  when an owning runtime or supervisor explicitly manages its lifetime and
  failures.

  **Find candidates:**

  ```sh
  rg -n 'tokio::spawn|spawn\(|std::(fs|thread)::|Command::new' <rust-files>
  ```

- **RUST-PURE-BOUNDARY:** Move parsing, validation, state transitions,
  matching, and command decisions into deterministic functions. Keep command,
  filesystem, database, keychain, and process shells thin adapters that acquire
  data, call the decision logic, and translate results. Exception: a small
  boundary-specific translation belongs in the adapter when it does not encode
  a reusable decision.

- **RUST-MODULE-SHAPE:** Treat roughly 400 production lines in a `.rs` file as
  a smell threshold, not an automatic split. Review production code, inline
  tests, and total file shape separately; split only at cohesive ownership
  seams. Use `pub use` when the original path was externally public.
  Use `pub(crate) use` only when the original path was already crate-visible.
  Textual matches are insufficient: trace module ownership and call paths before
  recommending a split. Exception: a long but cohesive module may remain whole.

  **Find candidates:**

  ```sh
  rg -n '^\s*(pub|pub\([^)]*\))\s+(async\s+)?(fn|struct|enum|trait|const|static)' <rust-files>
  ```

- **RUST-CARGO:** Require a declared edition and MSRV, workspace lint
  inheritance where a workspace defines shared lints, justified dependencies,
  additive features, and deterministic `build.rs` scripts. Textual matches are
  insufficient: inspect the manifest, dependency value, feature interactions,
  and build-script behavior. Exception: a standalone crate without a workspace
  cannot inherit workspace lints.

- **RUST-TESTS:** Require behavioral red/green coverage, deterministic
  concurrency tests, focused fixtures, and explicit error-path coverage.
  Prefer channels, barriers, fake clocks, or injected signals to timing sleeps.
  Exception: an integration test may use a broader fixture only when the public
  boundary cannot be exercised through a focused setup.

- **RUST-DOCS:** Document public APIs with Rust doc comments, including error
  or panic behavior when material to callers. Public contracts without this
  context force callers to infer behavior from implementation details.
  Exception: inherited trait implementations need not repeat documentation
  that is complete and accurate on the trait method.

  **Find candidates:**

  ```sh
  rg -n '^\s*(pub|pub\([^)]*\))\s+(async\s+)?(fn|struct|enum|trait|const|static)' <rust-files>
  ```

- **RUST-SECRETS:** Never log credentials, tokens, secret material, or
  sensitive user data. Diagnostics commonly outlive the failing request and
  may be accessible to people or systems that must not receive those values.
  Exception: public values intentionally designed for logs may be recorded
  after confirming that they contain no sensitive data.

  **Find candidates:**

  ```sh
  rg -n '\b(trace|debug|info|warn|error)!\s*|e?println!\s*|dbg!\s*' <rust-files>
  ```

  Textual matches are insufficient: inspect logged values semantically before
  reporting a finding, because macro syntax cannot show whether a value contains
  secret or sensitive user data.
