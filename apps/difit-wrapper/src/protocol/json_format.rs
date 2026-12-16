//! The protocol's JSON text form: UTF-8, two-space indentation, keys in
//! struct order, raw non-ASCII, and exactly one trailing newline.

use serde::Serialize;

/// `value` as protocol JSON bytes.
pub fn to_pretty_bytes<T: Serialize>(value: &T) -> serde_json::Result<Vec<u8>> {
    let mut bytes = serde_json::to_vec_pretty(value)?;
    bytes.push(b'\n');
    Ok(bytes)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn two_space_indent_raw_utf8_and_one_trailing_newline() {
        let bytes = to_pretty_bytes(&serde_json::json!({"a": [1], "b": "\u{e9}"})).unwrap();
        assert_eq!(
            String::from_utf8(bytes).unwrap(),
            "{\n  \"a\": [\n    1\n  ],\n  \"b\": \"\u{e9}\"\n}\n"
        );
    }
}
