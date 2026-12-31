use std::sync::{Arc, Barrier};

use super::*;

const BURSTS: usize = 8;
const CONNECTIONS_PER_BURST: usize = 8;

/// Connects from one thread per connection, so that the host has several
/// connections to accept at the same moment.
fn open_connections_at_once(port: u16) -> Vec<TcpStream> {
    let barrier = Arc::new(Barrier::new(CONNECTIONS_PER_BURST));
    let mut connecting = Vec::with_capacity(CONNECTIONS_PER_BURST);
    for _ in 0..CONNECTIONS_PER_BURST {
        let barrier = Arc::clone(&barrier);
        connecting.push(thread::spawn(move || {
            barrier.wait();
            TcpStream::connect((Ipv4Addr::LOCALHOST, port)).expect("connect to host")
        }));
    }
    connecting
        .into_iter()
        .map(|handle| handle.join().expect("join connecting thread"))
        .collect()
}

/// Asks for the status without `Connection: close`, so the connection stays
/// open after the answer, as a browser's does.
fn send_kept_open_status_request(host: &SpawnedHost, stream: &mut TcpStream) {
    write!(
        stream,
        "GET /status HTTP/1.1\r\nHost: 127.0.0.1:{}\r\nX-Sync-Host-Token: {}\r\n\r\n",
        host.port, host.page_token,
    )
    .expect("send status request");
}

fn is_answered_before(stream: &mut TcpStream, deadline: Instant) -> bool {
    let remaining = deadline
        .saturating_duration_since(Instant::now())
        .max(Duration::from_millis(1));
    stream
        .set_read_timeout(Some(remaining))
        .expect("bound response read");
    let mut status_line = [0_u8; 12];
    stream.read_exact(&mut status_line).is_ok() && &status_line == b"HTTP/1.1 200"
}

/// Each burst uses a new host. Connections can only end up waiting for the same
/// thread while the host has idle threads, and kept-open connections occupy
/// those.
#[test]
fn every_connection_opened_at_once_is_answered_while_the_others_stay_open() {
    for burst in 1..=BURSTS {
        let dir = TempDir::new().expect("tempdir");
        let host = spawn_disconnected_host(&dir, 0);
        let mut streams = open_connections_at_once(host.port);
        for stream in &mut streams {
            send_kept_open_status_request(&host, stream);
        }

        let deadline = Instant::now() + Duration::from_secs(5);
        let mut unanswered = 0;
        for stream in &mut streams {
            if !is_answered_before(stream, deadline) {
                unanswered += 1;
            }
        }
        assert_eq!(
            unanswered, 0,
            "burst {burst}: {unanswered} of {CONNECTIONS_PER_BURST} connections got no answer"
        );

        drop(streams);
        host.shutdown();
    }
}
