//! What one pull cost.

use super::*;

/// What one pull cost.
#[derive(Debug, Default)]
pub struct Measurements {
    pub request_count: usize,
    pub changed_rows: usize,
    pub prepare: Duration,
    pub longest_connect: Duration,
    pub longest_request: Duration,
    pub largest_request: usize,
    pub sent_bytes: usize,
    pub received_bytes: usize,
    /// Most column keys that one request listed.
    pub listed_columns: usize,
    pub longest_install: Duration,
    /// Whether to read and save while the last reply is installed.
    pub is_used_during_install: bool,
    pub read_wait: Duration,
    pub save_wait: Duration,
}

impl Measurements {
    pub fn send(&mut self, server: &Server, state: &PullRequestState) -> PullResponse {
        let request = std::str::from_utf8(state.request_bytes()).expect("UTF-8");
        let (rows, time) =
            server.query_as_person("SELECT public.sync_pull($1::text::jsonb)::text", request);
        let elapsed = time.request;
        assert!(elapsed < MAX_REQUEST_TIME, "one request took {elapsed:?}");
        assert!(request.len() <= 16 * MEBIBYTE, "{} bytes", request.len());
        let reply: &str = rows[0].get(0);
        self.request_count += 1;
        self.longest_connect = self.longest_connect.max(time.connect);
        self.longest_request = self.longest_request.max(elapsed);
        self.largest_request = self.largest_request.max(request.len());
        self.sent_bytes += request.len();
        self.received_bytes += reply.len();
        let request: Value = serde_json::from_str(request).expect("request JSON");
        let listed = request["keys"]["dataset_columns"].as_object();
        self.listed_columns = self
            .listed_columns
            .max(listed.map_or(0, serde_json::Map::len));
        let reply = PullResponse::parse(reply.as_bytes()).expect("reply");
        if let PullResponse::Page(page) = &reply {
            self.changed_rows += page.changes.values().map(Vec::len).sum::<usize>();
        }
        reply
    }

    pub fn report(&self, label: &str) {
        println!(
            "{label}: prepare {} ms, {} requests, longest connect {} ms, longest request {} ms, \
             largest {} bytes, sent {} bytes, received {} bytes, {} rows, longest install {} ms",
            self.prepare.as_millis(),
            self.request_count,
            self.longest_connect.as_millis(),
            self.longest_request.as_millis(),
            self.largest_request,
            self.sent_bytes,
            self.received_bytes,
            self.changed_rows,
            self.longest_install.as_millis(),
        );
    }
}
