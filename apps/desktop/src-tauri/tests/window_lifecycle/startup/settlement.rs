//! Host waits scoped to the expected launcher transitions.

use super::*;

pub(super) struct SettledHost(avandar_desktop::host::ManagedHost);

pub(super) fn settled_host<L: PartLauncher>(
    launcher: Arc<L>,
    policy: TrustedOriginPolicy,
    expected: HostParts,
) -> SettledHost {
    let (ready_tx, ready_rx) = std::sync::mpsc::sync_channel(1);
    let host = SettledHost(avandar_desktop::host::ManagedHost::with_event_sink(
        build_host_state(launcher, policy),
        move |event| {
            if let avandar_desktop::host::HostEventPayload::Parts(parts) = &event.payload {
                if parts.parts() == expected {
                    let _ = ready_tx.try_send(());
                }
            }
            Ok(())
        },
    ));
    ready_rx
        .recv_timeout(Duration::from_secs(2))
        .expect("expected initial readiness");
    host
}

impl SettledHost {
    pub(super) fn snapshot(&self) -> avandar_desktop::host::HostSnapshot {
        self.0
            .with_state(|state| Ok(state.snapshot()))
            .expect("snapshot")
    }

    pub(super) fn dispatch(
        &self,
        caller: &avandar_desktop::host::CallerContext,
        request: HostRequest,
    ) -> Result<HostResponse, HostError> {
        let part = match &request {
            HostRequest::Retry(retry) => Some(retry.part),
            _ => None,
        };
        let result = self.0.with_state(|state| state.dispatch(caller, request));
        if result.is_ok() {
            if let Some(part) = part {
                let deadline = std::time::Instant::now() + Duration::from_secs(2);
                while self.snapshot().parts.state_of(part) == PartState::Starting {
                    assert!(std::time::Instant::now() < deadline, "retry must complete");
                    std::thread::yield_now();
                }
            }
        }
        result
    }

    pub(super) fn enqueue_menu_action(
        &self,
        action: MenuAction,
    ) -> Result<avandar_desktop::host::HostEvent, HostError> {
        self.0.with_state(|state| state.enqueue_menu_action(action))
    }
}
