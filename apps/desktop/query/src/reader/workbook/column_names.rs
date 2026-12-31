//! Names the columns of a sheet's table.

use std::collections::{HashMap, HashSet};

/// Names every column after its header, which is empty where there is none.
/// Follows `makeXlsxColumnNamesFromHeaders`.
///
/// A column without a header becomes `column_` and its position in the table. A
/// name that is taken gets a number that no other header has. Upper and lower
/// case count as the same, because the engine ignores it too.
pub(super) fn from_headers(headers: &[String]) -> Vec<String> {
    let reserved: HashSet<_> = headers
        .iter()
        .filter(|header| !header.is_empty())
        .map(|header| header.to_lowercase())
        .collect();
    let mut used = HashSet::new();
    let mut next_numbers = HashMap::new();
    let columns = headers.iter().enumerate();
    columns
        .map(|(index, header)| {
            let base = if header.is_empty() {
                format!("column_{}", index + 1)
            } else {
                header.clone()
            };
            let next_number = next_numbers.entry(base.to_lowercase()).or_insert(2_u32);
            let mut name = base.clone();
            // Only the header itself can have a name that a header has.
            while used.contains(&name.to_lowercase())
                || ((header.is_empty() || name != base) && reserved.contains(&name.to_lowercase()))
            {
                name = format!("{base}_{next_number}");
                *next_number += 1;
            }
            used.insert(name.to_lowercase());
            name
        })
        .collect()
}

/// Returns the letters that Excel shows above a column, which is counted from
/// 0.
pub(super) fn letters(column: usize) -> String {
    let mut letters = Vec::new();
    let mut rest = column + 1;
    while rest > 0 {
        rest -= 1;
        letters.push(char::from(b"ABCDEFGHIJKLMNOPQRSTUVWXYZ"[rest % 26]));
        rest /= 26;
    }
    letters.iter().rev().collect()
}
