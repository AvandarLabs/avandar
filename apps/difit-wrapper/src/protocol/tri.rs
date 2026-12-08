//! Tri-state optional fields: absent, `null`, or a value, each kept exactly as
//! read so a rewrite never adds or drops a key another tool wrote.
//!
//! Use with
//! `#[serde(default, skip_serializing_if = "Option::is_none", with = "crate::protocol::tri")]`.

use serde::{Deserialize, Deserializer, Serialize, Serializer};

/// `None` is an absent key, `Some(None)` an explicit `null`, and
/// `Some(Some(value))` a value.
pub type Tri<T> = Option<Option<T>>;

/// Read a present key: `null` becomes `Some(None)`.
pub fn deserialize<'de, D, T>(deserializer: D) -> Result<Tri<T>, D::Error>
where
    D: Deserializer<'de>,
    T: Deserialize<'de>,
{
    Option::<T>::deserialize(deserializer).map(Some)
}

/// Write a present key. Absent keys never reach here (`skip_serializing_if`).
#[allow(clippy::ref_option, reason = "serde `with` fixes this signature")]
pub fn serialize<S, T>(value: &Tri<T>, serializer: S) -> Result<S::Ok, S::Error>
where
    S: Serializer,
    T: Serialize,
{
    match value {
        Some(Some(inner)) => inner.serialize(serializer),
        _ => serializer.serialize_none(),
    }
}

#[cfg(test)]
mod tests {
    use serde::{Deserialize, Serialize};

    use super::Tri;

    #[derive(Debug, PartialEq, Serialize, Deserialize)]
    struct Holder {
        #[serde(default, skip_serializing_if = "Option::is_none", with = "super")]
        field: Tri<u64>,
    }

    #[test]
    fn absent_null_and_value_each_round_trip() {
        for text in [r"{}", r#"{"field":null}"#, r#"{"field":3}"#] {
            let holder: Holder = serde_json::from_str(text).unwrap();
            assert_eq!(serde_json::to_string(&holder).unwrap(), text);
        }
    }
}
