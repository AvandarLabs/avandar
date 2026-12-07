//! Deterministic ports for a review.
//!
//! Deterministic ports for one review: 32-bit FNV-1a over
//! `<repo-key>/<branch-key>/<scope-key>` plus a role suffix (`""` for difit,
//! `-shell` for the web shell) into `4500..5000`. [`crate::difit::server::pick_port`]
//! still falls back to a free port when the preferred one is taken.

use crate::protocol::addressing::{ReviewPaths, fnv1a_32};

const PORT_BASE: u16 = 4500;
const PORT_SPAN: u32 = 500;

/// The preferred port for `role_suffix` in this review.
#[must_use]
pub fn port_for(paths: &ReviewPaths, role_suffix: &str) -> u16 {
    let key = format!(
        "{}/{}/{}{role_suffix}",
        paths.repo_key, paths.branch_key, paths.scope_key
    );
    let offset = u16::try_from(fnv1a_32(key.as_bytes()) % PORT_SPAN).unwrap_or_default();
    PORT_BASE + offset
}

#[cfg(test)]
mod tests {
    use std::path::Path;

    use super::*;
    use crate::protocol::addressing::{AddressInputs, create_review_paths_from_inputs};

    #[test]
    fn ports_hash_the_repo_branch_and_scope_keys() {
        let paths = create_review_paths_from_inputs(&AddressInputs {
            xdg_state_home: Some("/x/state"),
            home: Path::new("/home/u"),
            origin_url: Some("git@github.com:AvandarLabs/avandar.git"),
            common_git_dir: Path::new("/work/avandar/.git"),
            branch: "feat/share",
            comparison: "develop",
        })
        .unwrap();
        assert_eq!(port_for(&paths, ""), 4925);
        assert_eq!(port_for(&paths, "-shell"), 4630);
    }
}
