//! Thin Tauri command handlers, managed host state, and navigation/window guard plugin.

use std::io::{self, Write};
use std::sync::Mutex;

use tauri::{Emitter, EventTarget, Manager, Url};

use super::error::HostError;
use super::policy::{CallerContext, OriginTuple, TrustedOriginPolicy};
use super::protocol::{
    HOST_EVENT_CHANNEL, HostEvent, HostSnapshot, MAIN_WEBVIEW_LABEL, MAIN_WINDOW_LABEL,
    MAX_PAYLOAD_BYTES,
};
use super::state::{HostResponse, HostState};

/// Thread-safe Tauri-managed wrapper around [`HostState`].
pub struct ManagedHost {
    state: Mutex<HostState>,
}

impl ManagedHost {
    /// Creates a managed host instance wrapping `state`.
    #[must_use]
    pub const fn new(state: HostState) -> Self {
        Self {
            state: Mutex::new(state),
        }
    }

    /// Executes `operation` against the locked [`HostState`].
    ///
    /// # Errors
    ///
    /// Returns [`super::HostErrorCode::InternalError`] if the mutex is poisoned.
    pub fn with_state<T, F>(&self, operation: F) -> Result<T, HostError>
    where
        F: FnOnce(&mut HostState) -> Result<T, HostError>,
    {
        let mut guard = self.state.lock().map_err(|_| HostError::internal())?;
        operation(&mut guard)
    }

    /// Drains queued events and emits them synchronously in strict monotonic order while serialized.
    ///
    /// Records a redacted diagnostic entry on [`HostState`] for each emission error without
    /// releasing the lock across `.await` points.
    ///
    /// # Errors
    ///
    /// Returns [`super::HostErrorCode::InternalError`] if the mutex is poisoned.
    pub fn flush_events_with<E, F>(&self, mut emit: F) -> Result<(), HostError>
    where
        F: FnMut(&HostEvent) -> Result<(), E>,
    {
        self.with_state(|state| {
            let events = state.drain_events();
            for event in &events {
                if emit(event).is_err() {
                    state.record_emit_failure(event.seq);
                }
            }
            Ok(())
        })
    }
}

/// Native caller identity and unparsed IPC body extracted from a Tauri command invocation.
///
/// Body validation and bounded serialization happen only after caller authorization inside
/// [`HostState::dispatch_invoke_body`], so unauthorized callers always receive caller-denial errors.
pub struct HostCommandInput {
    caller: CallerContext,
    body: tauri::ipc::InvokeBody,
    app_handle: tauri::AppHandle,
}

impl<'de> tauri::ipc::CommandArg<'de, tauri::Wry> for HostCommandInput {
    fn from_command(
        command: tauri::ipc::CommandItem<'de, tauri::Wry>,
    ) -> Result<Self, tauri::ipc::InvokeError> {
        let webview = command.message.webview();
        let app_handle = webview.app_handle().clone();
        let webview_url = webview.url().ok().map(|url| url.to_string());
        let caller = caller_context_from_parts(
            webview.window().label(),
            webview.label(),
            webview_url.as_deref(),
            command.message.headers(),
        );
        let body = command.message.payload().clone();
        Ok(Self {
            caller,
            body,
            app_handle,
        })
    }
}

/// Builds a fail-closed [`CallerContext`] from native webview metadata and request headers.
///
/// Tauri 2's `InvokeMessage` exposes the originating `Webview` (`window_label`, `webview_label`,
/// and current document `url`) plus `headers`. Custom-protocol IPC carries the WebView-supplied
/// `Origin` header, whereas `postMessage` IPC carries only JS-supplied `options.headers` and
/// relies on Tauri's main-frame invoke key plus CSP frame restrictions rather than `Sec-Fetch-Dest`.
///
/// Rules enforced here:
/// - If `webview_url` is missing, unparseable, or has no valid origin, `origin_url` fails closed
///   to an empty string regardless of any `Origin` header.
/// - If any `Origin` header is duplicated, non-UTF-8, empty, `"null"`, unparseable, or disagrees
///   with `webview_url`'s origin, the caller fails closed (with `is_main_frame = false` for opaque
///   `"null"` origins). An `Origin` header is never promoted over `webview_url`.
#[must_use]
pub fn caller_context_from_parts(
    window_label: &str,
    webview_label: &str,
    webview_url: Option<&str>,
    headers: &tauri::http::HeaderMap,
) -> CallerContext {
    let parsed_webview_origin = webview_url
        .and_then(|raw| Url::parse(raw).ok())
        .and_then(|parsed| OriginTuple::from_url(&parsed));

    let mut origin_headers = headers.get_all("origin").iter();
    let (origin_url, is_main_frame) = if let Some(header_value) = origin_headers.next() {
        if origin_headers.next().is_some() {
            // Duplicated Origin headers are ambiguous and always fail closed.
            (String::new(), true)
        } else {
            header_value.to_str().map_or_else(
                |_| (String::new(), true),
                |raw_origin| {
                    let trimmed = raw_origin.trim();
                    if trimmed.eq_ignore_ascii_case("null") {
                        (String::new(), false)
                    } else if trimmed.is_empty() {
                        (String::new(), true)
                    } else {
                        let parsed_header_origin = Url::parse(trimmed)
                            .ok()
                            .and_then(|parsed| OriginTuple::from_url(&parsed));
                        match (webview_url, &parsed_webview_origin, &parsed_header_origin) {
                            (Some(url), Some(webview_origin), Some(header_origin))
                                if webview_origin == header_origin =>
                            {
                                (url.to_owned(), true)
                            }
                            _ => (String::new(), true),
                        }
                    }
                },
            )
        }
    } else {
        match (webview_url, parsed_webview_origin) {
            (Some(url), Some(_)) => (url.to_owned(), true),
            _ => (String::new(), true),
        }
    };

    CallerContext {
        window_label: window_label.to_owned(),
        webview_label: webview_label.to_owned(),
        origin_url,
        is_main_frame,
    }
}

/// Serializes an [`tauri::ipc::InvokeBody`] JSON value into a UTF-8 string bounded by
/// [`MAX_PAYLOAD_BYTES`] without allocating past the cap.
///
/// # Errors
///
/// Returns [`super::HostErrorCode::InvalidPayload`] for raw binary bodies or serialization errors,
/// and [`super::HostErrorCode::PayloadTooLarge`] when serialized bytes exceed [`MAX_PAYLOAD_BYTES`].
pub fn serialize_bounded_json_body(body: &tauri::ipc::InvokeBody) -> Result<String, HostError> {
    match body {
        tauri::ipc::InvokeBody::Json(value) => {
            let mut writer = BoundedJsonWriter::new(MAX_PAYLOAD_BYTES);
            if let Err(error) = serde_json::to_writer(&mut writer, value) {
                if writer.exceeded {
                    return Err(HostError::payload_too_large(
                        writer.attempted_bytes,
                        MAX_PAYLOAD_BYTES,
                    ));
                }
                let _ = error;
                return Err(HostError::invalid_payload());
            }
            String::from_utf8(writer.buffer).map_err(|_| HostError::invalid_payload())
        }
        tauri::ipc::InvokeBody::Raw(_) => Err(HostError::invalid_payload()),
    }
}

/// Builds the Tauri runtime origin policy from the compiled app configuration.
#[must_use]
pub fn policy_from_config(config: &tauri::Config) -> TrustedOriginPolicy {
    let dev_url = config.build.dev_url.as_ref().map(Url::as_str);
    let use_https_scheme = config
        .app
        .windows
        .iter()
        .find(|window| window.label == MAIN_WINDOW_LABEL)
        .is_some_and(|window| window.use_https_scheme);
    TrustedOriginPolicy::for_runtime(dev_url, tauri::is_dev(), use_https_scheme)
}

/// Builds the host security guard plugin that denies remote navigation and secondary windows.
#[must_use]
pub fn guard_plugin() -> tauri::plugin::TauriPlugin<tauri::Wry> {
    tauri::plugin::Builder::new("avandar-host-guard")
        .on_navigation(|webview, url| {
            let policy = policy_from_config(webview.app_handle().config());
            policy.is_navigation_allowed(webview.label(), url.as_str())
        })
        .on_window_ready(|window| {
            if window.label() != MAIN_WINDOW_LABEL {
                let _ = window.close();
            }
        })
        .on_webview_ready(|webview| {
            if webview.label() != MAIN_WEBVIEW_LABEL
                || webview.window().label() != MAIN_WINDOW_LABEL
            {
                let _ = webview.close();
            }
        })
        .build()
}

/// Tauri command returning the current ordered desktop [`HostSnapshot`].
///
/// Marks the renderer ready, flushes any buffered pre-mount About event, and
/// re-emits any active pending close confirmation only after releasing the
/// [`ManagedHost`] lock so synchronous main-thread execution never deadlocks.
///
/// # Errors
///
/// Returns a redacted [`HostError`] when caller verification or payload validation fails.
#[tauri::command]
pub fn host_snapshot(input: HostCommandInput) -> Result<HostSnapshot, HostError> {
    let HostCommandInput {
        caller,
        body,
        app_handle,
    } = input;
    let snapshot = {
        let host = app_handle.state::<ManagedHost>();
        match host
            .with_state(|state| state.dispatch_invoke_body(&caller, "host_snapshot", &body))?
        {
            HostResponse::Snapshot(snapshot) => snapshot,
            HostResponse::Ack => return Err(HostError::internal()),
        }
    };
    crate::window::finish_renderer_snapshot(&app_handle, snapshot.seq);
    Ok(snapshot)
}

/// Tauri command retrying one failed native subsystem and emitting an ordered `parts` event.
///
/// # Errors
///
/// Returns a redacted [`HostError`] when caller verification, payload validation, or part state fails.
#[tauri::command]
pub fn host_retry(input: HostCommandInput) -> Result<(), HostError> {
    let HostCommandInput {
        caller,
        body,
        app_handle,
    } = input;
    app_handle.state::<ManagedHost>().with_state(|state| {
        let _ = state.dispatch_invoke_body(&caller, "host_retry", &body)?;
        let events = state.drain_events();
        for event in &events {
            if app_handle
                .emit_to(
                    EventTarget::webview(MAIN_WEBVIEW_LABEL),
                    HOST_EVENT_CHANNEL,
                    event,
                )
                .is_err()
            {
                state.record_emit_failure(event.seq);
            }
        }
        Ok(())
    })
}

/// Tauri command updating localized native menu labels.
///
/// # Errors
///
/// Returns a redacted [`HostError`] when caller verification or label validation fails.
#[tauri::command]
pub fn host_set_menu(input: HostCommandInput) -> Result<(), HostError> {
    let HostCommandInput {
        caller,
        body,
        app_handle,
    } = input;
    let _ = app_handle
        .state::<ManagedHost>()
        .with_state(|state| state.dispatch_invoke_body(&caller, "host_set_menu", &body))?;
    Ok(())
}

/// Tauri command answering an active close confirmation request.
///
/// Starts bounded shutdown only after [`HostState`] clears `pending_close_id` and
/// releases the [`ManagedHost`] lock.
///
/// # Errors
///
/// Returns a redacted [`HostError`] when caller verification, payload validation, or close id fails.
#[tauri::command]
pub fn host_close_reply(input: HostCommandInput) -> Result<(), HostError> {
    let HostCommandInput {
        caller,
        body,
        app_handle,
    } = input;
    let _ = app_handle
        .state::<ManagedHost>()
        .with_state(|state| state.dispatch_invoke_body(&caller, "host_close_reply", &body))?;
    crate::window::finish_close_reply(&app_handle);
    Ok(())
}

struct BoundedJsonWriter {
    max_bytes: usize,
    attempted_bytes: usize,
    exceeded: bool,
    buffer: Vec<u8>,
}

impl BoundedJsonWriter {
    const fn new(max_bytes: usize) -> Self {
        Self {
            max_bytes,
            attempted_bytes: 0,
            exceeded: false,
            buffer: Vec::new(),
        }
    }
}

impl Write for BoundedJsonWriter {
    fn write(&mut self, chunk: &[u8]) -> io::Result<usize> {
        let next_len = self.buffer.len().saturating_add(chunk.len());
        if next_len > self.max_bytes {
            self.attempted_bytes = next_len;
            self.exceeded = true;
            return Err(io::Error::new(
                io::ErrorKind::WriteZero,
                "payload exceeds maximum byte budget",
            ));
        }
        self.buffer.extend_from_slice(chunk);
        Ok(chunk.len())
    }

    fn flush(&mut self) -> io::Result<()> {
        Ok(())
    }
}
