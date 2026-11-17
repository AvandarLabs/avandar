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
