//! The review protocol v1, implemented for `dif` and free of any difit or
//! GitHub knowledge: addressing, the lock and atomic-write contract, the
//! closed v1 models, and their validation.

pub mod addressing;
pub mod git_inputs;
pub mod origin;

// Python string and regular expression whitespace includes these controls.
pub(crate) const fn is_python_whitespace(character: char) -> bool {
    character.is_whitespace() || matches!(character, '\u{1c}'..='\u{1f}')
}
