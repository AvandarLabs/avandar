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
