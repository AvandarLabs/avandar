//! Books with pages, on one computer and a server that the test answers for.

use super::*;

pub const WORKSPACE: Uuid = id(1);
pub const PERSON: Uuid = id(2);
pub const SERVER: Uuid = id(3);
pub const BOOK: Uuid = id(10);
pub const OTHER_BOOK: Uuid = id(11);
pub const THIRD_BOOK: Uuid = id(12);
pub const PAGE: Uuid = id(20);
pub const VERSION: Uuid = id(30);

/// Stable ID, so that a failure names the same row in every run.
pub const fn id(number: u128) -> Uuid {
    Uuid::from_u128(0x4000_0000_0000_0000_8000_0000_0000_0000 | number)
}

pub fn object(data: Value) -> Row {
    serde_json::from_value(data).expect("column values")
}

pub fn column(name: &str, column_type: &str, write_policy: &str) -> Value {
    json!({"name": name, "columnType": column_type, "nullable": false,
        "writePolicy": write_policy})
}

pub fn table(name: &str, foreign_keys: &Value, columns: Vec<Value>) -> Value {
    let mut all = vec![
        column("id", "uuid", "insert_optional"),
        column("workspace_id", "uuid", "insert_optional"),
    ];
    all.extend(columns);
    json!({"name": name, "primaryKey": "id", "writable": true, "deletable": true,
        "scope": {"column": "workspace_id"}, "foreignKeys": foreign_keys, "columns": all})
}

/// Books with pages, and the kept versions of both.
pub fn catalog() -> Catalog {
    let text = |name| column(name, "text", "insert_required_updatable");
    let to_book = json!([{"columns": ["book_id"], "schema": "public", "table": "books",
        "references": ["id"], "onDelete": "cascade"}]);
    let mut reviewed_at = column("reviewed_at", "timestamp", "update_only");
    reviewed_at["nullable"] = json!(true);
    let mut versions = table(
        "versions",
        &json!([]),
        vec![column("value", "json", "read_only"), reviewed_at],
    );
    versions["deletable"] = json!(false);
    // The server also keeps versions of records that belong to no workspace.
    versions["columns"][1]["nullable"] = json!(true);
    let tables = [
        table("books", &json!([]), vec![text("title"), text("author")]),
        table(
            "pages",
            &to_book,
            vec![column("book_id", "uuid", "insert_required"), text("text")],
        ),
        versions,
    ];
    let json = json!({"contract": 1, "tables": tables}).to_string();
    Catalog::parse(json.as_bytes(), WORKSPACE, PERSON).expect("valid catalog")
}

pub fn book(key: Uuid, title: &str) -> Value {
    json!({"id": key, "workspace_id": WORKSPACE, "title": title, "author": "Ben"})
}

pub fn page() -> Value {
    json!({"id": PAGE, "workspace_id": WORKSPACE, "book_id": BOOK, "text": "One"})
}

/// Answers every request from its content.
pub struct Answers<F>(pub F);

impl<F: Fn(&Value) -> Value> Transport for Answers<F> {
    fn request(&self, _: Route, bytes: &[u8]) -> Result<Vec<u8>, DeliveryError> {
        let request = serde_json::from_slice(bytes).expect("request JSON");
        Ok((self.0)(&request).to_string().into_bytes())
    }
}

/// One computer's store, reopened as often as a test needs.
pub struct Computer {
    pub dir: TempDir,
    pub core: Option<Core>,
    pub version: u32,
}

impl Computer {
    /// Downloads three books and a page.
    pub fn with_books() -> Self {
        let dir = TempDir::new().expect("tempdir");
        let mut computer = Self {
            dir,
            core: None,
            version: 0,
        };
        computer.restart();
        let books = [BOOK, OTHER_BOOK, THIRD_BOOK].map(|key| book(key, "Old title"));
        computer.download(&[("books", books.to_vec()), ("pages", vec![page()])], &[]);
        computer
    }

    pub fn path(&self) -> PathBuf {
        self.dir.path().join("data.sqlite")
    }

    pub fn restart(&mut self) {
        drop(self.core.take());
        self.core = Some(Core::open(&self.path(), catalog()).expect("open store"));
    }

    pub fn core(&mut self) -> &mut Core {
        self.core.as_mut().expect("an open store")
    }

    /// Installs changed rows and removes the records that the server hides.
    pub fn download(&mut self, changed: &[(&str, Vec<Value>)], gone: &[(&str, Uuid)]) {
        self.version += 1;
        let version = self.version.to_string();
        let changes: BTreeMap<_, Vec<_>> = changed
            .iter()
            .map(|(table, rows)| {
                let rows = rows.iter();
                let rows =
                    rows.map(|row| json!({"key": row["id"], "version": version, "row": row}));
                (*table, rows.collect())
            })
            .collect();
        let mut gone_keys = BTreeMap::<_, Vec<_>>::new();
        for (table, key) in gone {
            gone_keys.entry(*table).or_default().push(key);
        }
        let server = Answers(|request: &Value| {
            let is_known = request["serverId"] == json!(SERVER);
            let (changes, gone) = if is_known {
                (json!(changes), json!(gone_keys))
            } else {
                (json!({}), json!({}))
            };
            json!({"serverId": SERVER, "changes": changes, "gone": gone, "more": {},
                "complete": is_known})
        });
        pull(self.core(), &server).expect("download the workspace");
    }

    pub fn save(&mut self, changes: Vec<Change>) -> Uuid {
        let edit = Operation::new(Uuid::new_v4(), Some(WORKSPACE), changes);
        self.core().submit(edit).expect("save").operation_id
    }

    /// Answers the next edit that the server stored it.
    pub fn accept_next(&mut self) {
        let server = Answers(
            |request: &Value| json!({"operationId": request["operationId"], "status": "accepted", "rows": {}}),
        );
        send_next(self.core(), &server).expect("settle the edit");
    }

    /// Answers the next edit with a refusal that has these extra fields.
    pub fn refuse_next(&mut self, reason: &str, more: &Value) {
        let server = Answers(|request: &Value| {
            let mut reply = json!({"operationId": request["operationId"], "status": "refused",
                "reason": reason});
            for (name, value) in more.as_object().expect("fields") {
                reply[name] = value.clone();
            }
            reply
        });
        send_next(self.core(), &server).expect("settle the refusal");
    }

    /// Answers the next edit, of one record, that the record was deleted.
    pub fn refuse_next_as_deleted(&mut self) {
        let missing = json!([{"change": 0, "reason": "deleted"}]);
        self.refuse_next("deleted", &json!({"change": 0, "missing": missing}));
    }

    pub fn drafts(&mut self, edit: Uuid) -> Vec<RefusedDraft> {
        self.core().refused_drafts(edit).expect("drafts")
    }

    pub fn operation(&mut self, edit: Uuid) -> OperationRecord {
        let operations = self.core().operations().expect("operations");
        let mut found = operations
            .into_iter()
            .filter(|saved| saved.operation_id == edit);
        found.next().expect("an edit in the line")
    }

    /// Counts the copies of records that the store holds beside the visible rows.
    pub fn num_kept_records(&self) -> u32 {
        let store = rusqlite::Connection::open(self.path()).expect("open the store");
        store
            .query_row(
                "SELECT (SELECT count(*) FROM base_rows)
                      + (SELECT count(*) FROM operation_keys WHERE deleted_record IS NOT NULL)",
                [],
                |row| row.get(0),
            )
            .expect("count the kept records")
    }
}

pub fn insert_book(key: Uuid) -> Change {
    Change::insert(
        "books",
        key,
        object(json!({"title": "Mine", "author": "Ana"})),
    )
}

pub fn insert_page(key: Uuid, book: Uuid) -> Change {
    Change::insert(
        "pages",
        key,
        object(json!({"book_id": book, "text": "One"})),
    )
}

pub fn rename(key: Uuid, title: &str) -> Change {
    edit_book(key, json!({"title": title}), json!({"title": "Old title"}))
}

pub fn edit_book(key: Uuid, data: Value, from: Value) -> Change {
    Change::update("books", key, object(data)).with_from(object(from))
}

/// The whole record that a copy of a book would start from.
pub fn copy_of(draft: &RefusedDraft) -> Value {
    json!(draft.deleted_record.as_ref().expect("a deleted record"))
}
