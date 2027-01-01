//! Chooses the records and values of a change.

use serde_json::{Value, json};
use sync_core::{Change, Row};
use uuid::Uuid;

use super::World;
use crate::simulation::records::{RecordKey, TABLES, columns_of};

impl World {
    pub(super) fn choose_change(&mut self, known: &[RecordKey], hidden: &[RecordKey]) -> Change {
        // A person can still have a record on the screen whose create was refused.
        let candidates = if self.random.one_in(4) && !hidden.is_empty() {
            hidden
        } else {
            known
        };
        if !self.random.one_in(3)
            && let Some((table, key)) = self.random.pick(candidates)
        {
            let columns = columns_of(&table);
            let only = self.random.pick(columns).expect("a column").0;
            let data = if self.random.one_in(4) {
                self.choose_values(columns.iter().map(|(name, _)| *name), &table, known)
            } else {
                self.choose_values([only], &table, known)
            };
            return Change::update(table, parse_key(&key), data);
        }
        // A person can also try once more to create a record that was refused.
        let again = if self.random.one_in(6) {
            self.random.pick(hidden)
        } else {
            None
        };
        let (table, key) = again.map_or_else(
            || {
                let table = self.random.pick(&TABLES).expect("a table").0;
                (table.to_owned(), self.next_id())
            },
            |(table, key)| (table, parse_key(&key)),
        );
        let columns = columns_of(&table).iter().map(|(name, _)| *name);
        let data = self.choose_values(columns, &table, known);
        Change::insert(table, key, data)
    }

    pub(super) fn choose_values<'a>(
        &mut self,
        columns: impl IntoIterator<Item = &'a str>,
        table: &str,
        known: &[RecordKey],
    ) -> Row {
        let values = columns.into_iter().map(|column| {
            let mut all = columns_of(table).iter();
            let target = all.find(|(name, _)| *name == column).expect("a column").1;
            let value = target.map_or_else(
                || {
                    self.last_number += 1;
                    json!(format!("text {}", self.last_number))
                },
                |target| {
                    let targets: Vec<_> =
                        known.iter().filter(|(table, _)| table == target).collect();
                    let is_empty = self.random.one_in(6);
                    let chosen = self.random.pick(&targets).filter(|_| !is_empty);
                    chosen.map_or(Value::Null, |(_, key)| json!(key))
                },
            );
            (column.to_owned(), value)
        });
        values.collect()
    }

    pub(super) fn choose_create(&mut self, table: &str) -> Change {
        let known = self.server_records();
        let columns = columns_of(table).iter().map(|(name, _)| *name);
        let data = self.choose_values(columns, table, &known);
        Change::insert(table, self.next_id(), data)
    }
}

pub(super) fn parse_key(key: &str) -> Uuid {
    Uuid::parse_str(key).expect("a record key")
}
