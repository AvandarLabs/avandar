//! Thin Tauri command handlers, managed host state, and navigation/window guard plugin.

use std::sync::Mutex;

use tauri::{Emitter, Manager, Url, Webview};

use super::error::HostError;
use super::policy::{CallerContext, OriginTuple, TrustedOriginPolicy};
use super::protocol::{
    HOST_EVENT_CHANNEL, HostEvent, HostSnapshot, MAIN_WEBVIEW_LABEL, MAIN_WINDOW_LABEL,
    ensure_payload_size,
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
}

/// Native caller identity and raw JSON body extracted from a Tauri command invocation.
pub struct HostCommandInput {
    caller: CallerContext,
    payload_json: String,
    app_handle: tauri::AppHandle,
}

impl<'de> tauri::ipc::CommandArg<'de, tauri::Wry> for HostCommandInput {
    fn from_command(
        command: tauri::ipc::CommandItem<'de, tauri::Wry>,
    ) -> Result<Self, tauri::ipc::InvokeError> {
        let webview = command.message.webview();
        let app_handle = webview.app_handle().clone();
        let caller = caller_from_webview(&webview, command.message.headers());
        let payload_json = extract_json_body(command.message.payload())?;
        Ok(Self {
            caller,
            payload_json,
            app_handle,
        })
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
/// # Errors
///
/// Returns a redacted [`HostError`] when caller verification or payload validation fails.
#[tauri::command]
pub fn host_snapshot(input: HostCommandInput) -> Result<HostSnapshot, HostError> {
    let HostCommandInput {
        caller,
        payload_json,
        app_handle,
    } = input;
    let host = app_handle.state::<ManagedHost>();
    match host.with_state(|state| state.dispatch_raw(&caller, "host_snapshot", &payload_json))? {
        HostResponse::Snapshot(snapshot) => Ok(snapshot),
        HostResponse::Ack => Err(HostError::internal()),
    }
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
        payload_json,
        app_handle,
    } = input;
    let events = app_handle.state::<ManagedHost>().with_state(|state| {
        let _ = state.dispatch_raw(&caller, "host_retry", &payload_json)?;
        Ok(state.drain_events())
    })?;
    emit_events_to_main(&app_handle, &events);
    Ok(())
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
        payload_json,
        app_handle,
    } = input;
    let _ = app_handle
        .state::<ManagedHost>()
        .with_state(|state| state.dispatch_raw(&caller, "host_set_menu", &payload_json))?;
    Ok(())
}

/// Tauri command answering an active close confirmation request.
///
/// # Errors
///
/// Returns a redacted [`HostError`] when caller verification, payload validation, or close id fails.
#[tauri::command]
pub fn host_close_reply(input: HostCommandInput) -> Result<(), HostError> {
    let HostCommandInput {
        caller,
        payload_json,
        app_handle,
    } = input;
    let _ = app_handle
        .state::<ManagedHost>()
        .with_state(|state| state.dispatch_raw(&caller, "host_close_reply", &payload_json))?;
    Ok(())
}

fn emit_events_to_main<R: tauri::Runtime>(app_handle: &tauri::AppHandle<R>, events: &[HostEvent]) {
    for event in events {
        let _ = app_handle.emit_to(MAIN_WEBVIEW_LABEL, HOST_EVENT_CHANNEL, event);
    }
}

fn caller_from_webview<R: tauri::Runtime>(
    webview: &Webview<R>,
    headers: &tauri::http::HeaderMap,
) -> CallerContext {
    let header_origin = headers
        .get("origin")
        .and_then(|value| value.to_str().ok())
        .map(str::trim);
    let sec_fetch_dest = headers
        .get("sec-fetch-dest")
        .and_then(|value| value.to_str().ok())
        .map(str::to_ascii_lowercase);

    let is_subframe_dest = matches!(
        sec_fetch_dest.as_deref(),
        Some("iframe" | "frame" | "fencedframe" | "embed" | "object")
    );
    let is_opaque_origin = header_origin.is_some_and(|origin| origin.eq_ignore_ascii_case("null"));
    let is_main_frame = !is_subframe_dest && !is_opaque_origin;

    let webview_url = webview
        .url()
        .map_or_else(|_| String::new(), |url| url.to_string());

    let origin_url = match header_origin {
        Some(origin) if !origin.is_empty() => {
            let webview_origin = Url::parse(&webview_url)
                .ok()
                .and_then(|parsed| OriginTuple::from_url(&parsed));
            let request_origin = Url::parse(origin)
                .ok()
                .and_then(|parsed| OriginTuple::from_url(&parsed));
            if webview_origin.is_some() && webview_origin == request_origin {
                webview_url
            } else {
                origin.to_owned()
            }
        }
        _ => webview_url,
    };

    CallerContext {
        window_label: webview.window().label().to_owned(),
        webview_label: webview.label().to_owned(),
        origin_url,
        is_main_frame,
    }
}

fn extract_json_body(body: &tauri::ipc::InvokeBody) -> Result<String, HostError> {
    let encoded = match body {
        tauri::ipc::InvokeBody::Json(value) => {
            serde_json::to_string(value).map_err(|_| HostError::invalid_payload())?
        }
        tauri::ipc::InvokeBody::Raw(_) => return Err(HostError::invalid_payload()),
    };
    ensure_payload_size(encoded.len())?;
    Ok(encoded)
}
