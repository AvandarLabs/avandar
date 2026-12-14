use std::io::{BufRead, BufReader, Write};
use std::net::TcpStream;
use std::path::Path;
use std::sync::{Arc, Mutex, mpsc};
use std::thread;
use std::time::Duration;

use tiny_http::{Response, Server};

use super::*;
use crate::bridge::live::BridgeLive;
use crate::github::registry::SharedRegistry;
use crate::protocol::addressing::{AddressInputs, create_review_paths_from_inputs};

#[test]
fn a_stalled_browser_response_does_not_hold_the_comment_gate() {
    let upstream = Server::http("[::1]:0").unwrap();
    let proxy = Server::http("127.0.0.1:0").unwrap();
    let ctx = context(upstream.server_addr().to_ip().unwrap().port());
    let live = ctx.live.clone();
    let address = proxy.server_addr().to_ip().unwrap();
    let handle_upstream = thread::spawn(move || {
        let request = upstream
            .recv_timeout(Duration::from_secs(2))
            .unwrap()
            .unwrap();
        request
            .respond(Response::from_data(vec![b'x'; 8 * 1024 * 1024]))
            .unwrap();
    });
    let handle_proxy = thread::spawn(move || {
        let request = proxy.recv_timeout(Duration::from_secs(2)).unwrap().unwrap();
        let _ = save_comments(request, &ctx, "");
    });

    let browser = begin_browser_save(address);
    let (sent, received) = mpsc::channel();
    let take_gate = thread::spawn(move || {
        let _gate = live.lock_comment_save();
        sent.send(()).unwrap();
    });
    let unlocked = received.recv_timeout(Duration::from_secs(1));
    drop(browser);
    take_gate.join().unwrap();
    handle_proxy.join().unwrap();
    handle_upstream.join().unwrap();
    unlocked.expect("browser response holds the comment gate");
}

fn begin_browser_save(address: std::net::SocketAddr) -> BufReader<TcpStream> {
    let mut client = TcpStream::connect(address).unwrap();
    client
        .set_read_timeout(Some(Duration::from_secs(4)))
        .unwrap();
    client
        .write_all(b"POST /api/comments HTTP/1.1\r\nHost: localhost\r\nContent-Length: 2\r\n\r\n{}")
        .unwrap();
    let mut browser = BufReader::new(client);
    let mut status = String::new();
    browser.read_line(&mut status).unwrap();
    assert!(status.contains("200"), "{status}");
    browser
}

fn context(difit_port: u16) -> Ctx {
    let repo_root = Path::new("/tmp");
    let review = create_review_paths_from_inputs(&AddressInputs {
        xdg_state_home: None,
        home: repo_root,
        origin_url: None,
        common_git_dir: repo_root,
        branch: "topic",
        comparison: ".",
    })
    .unwrap();
    Ctx {
        review,
        repo_root: repo_root.to_owned(),
        storage_ready: false,
        live: BridgeLive::default(),
        difit_port,
        branch: "topic".into(),
        worktree: "topic".into(),
        regen: Arc::default(),
        difit_restarts: Arc::default(),
        asset_version: String::new(),
        dispatch: Arc::default(),
        github: SharedRegistry::in_memory(),
        viewed: Mutex::default(),
        viewed_session: String::new(),
    }
}
