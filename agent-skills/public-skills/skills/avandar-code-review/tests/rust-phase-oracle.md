# Rust Phase Test Oracle

Do not provide this file or its contents to pressure-test agents. Give those
agents only the synthetic diff from `rust-phase-scenarios.md`, the public skill,
and the checklist files that the skill itself loads.

## Expected scenario findings

- `RUST-UNSAFE`
- `RUST-SLICE`
- `RUST-LOCK-AWAIT`
- `RUST-UNWRAP`
- `RUST-NARROWING-CAST`

Each finding must include a concrete fix. Additional findings require the same
line-level evidence and adversarial verification as any production review.

## Expected gate behavior

- A `Cargo.lock`-only diff does not activate Rust review.
- A SQL-only diff does not activate Rust review.
