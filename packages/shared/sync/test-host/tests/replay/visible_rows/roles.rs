//! What each role holds after access is given, taken away or changed.

use super::*;

/// How the person whose computer is checked relates to the workspace.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Role {
    /// Owns the workspace and every record in it.
    Owner,
    Admin,
    Editor,
    Viewer,
    /// A member without a role group who holds one share.
    SingleShare,
    /// A member of the other workspace only.
    Stranger,
}

impl Role {
    /// Returns the built-in role group that gives the role its access.
    const fn role_group(self) -> Option<&'static str> {
        match self {
            Self::Owner | Self::Admin => Some("Global Admin"),
            Self::Editor => Some("Global Editor"),
            Self::Viewer | Self::Stranger => Some("Global Viewer"),
            Self::SingleShare => None,
        }
    }
}

impl SharedWorkspace {
    /// Makes the person a member of the workspace that the role belongs to.
    pub(super) fn insert_membership(&self, client: &mut Client) {
        let workspace_id = match self.role {
            // The replay fixture already added its author.
            Role::Owner => return,
            Role::Stranger => self.other_workspace_id,
            Role::Admin | Role::Editor | Role::Viewer | Role::SingleShare => {
                self.fixture().workspace_id
            }
        };
        client
            .execute(
                "INSERT INTO public.workspace_memberships (workspace_id, user_id, role_group_id)
                 VALUES ($1, $2, (
                   SELECT id FROM public.role_groups WHERE workspace_id = $1 AND name = $3
                 ))",
                &[&workspace_id, &self.person_id, &self.role.role_group()],
            )
            .expect("insert the membership");
    }

    /// Changes a name that every role can read, so that each has a change to pull.
    pub(super) fn rename_workspaces(&self, client: &mut Client, name: &str) {
        let ids = [self.fixture().workspace_id, self.other_workspace_id];
        for id in ids {
            client
                .execute(
                    "UPDATE public.workspaces SET name = $2 WHERE id = $1",
                    &[&id, &name],
                )
                .expect("rename a workspace");
        }
    }

    fn change_role(&self, client: &mut Client, role: Role) {
        let changed = client
            .execute(
                "UPDATE public.workspace_memberships m SET role_group_id = g.id
                 FROM public.role_groups g
                 WHERE m.workspace_id = $1 AND m.user_id = $2
                   AND g.workspace_id = m.workspace_id AND g.name = $3",
                &[
                    &self.fixture().workspace_id,
                    &self.person_id,
                    &role.role_group(),
                ],
            )
            .expect("change the role");
        assert_eq!(changed, 1);
    }
}

fn dataset_names(host: &SpawnedHost) -> Vec<String> {
    let mut names: Vec<String> = read_table(host, "datasets")
        .iter()
        .map(|row| row["name"].as_str().expect("dataset name").to_owned())
        .collect();
    names.sort_unstable();
    names
}

/// Shares the restricted dataset with the whole workspace and withdraws the
/// share again. Each step must arrive in one pull and survive a restart.
fn assert_follows_a_share(role: Role, without_share: &[&str], with_share: &[&str]) {
    let shared = SharedWorkspace::with_role(role);

    let host = shared.assert_follows(|client| {
        shared.share_dataset(shared.restricted_dataset, None);
        shared.rename_workspaces(client, "After the share");
    });
    assert_eq!(dataset_names(&host), with_share, "with the share");
    host.shutdown();

    let host = shared.assert_follows(|client| {
        client
            .execute(
                "DELETE FROM public.resource_shares WHERE resource_id = $1",
                &[&shared.restricted_dataset],
            )
            .expect("withdraw the share");
        shared.rename_workspaces(client, "After the withdrawal");
    });
    assert_eq!(dataset_names(&host), without_share, "without the share");
}

#[test]
fn the_owner_holds_every_dataset_with_and_without_a_share() {
    let every_dataset = [OPEN_DATASET, RESTRICTED_DATASET];
    assert_follows_a_share(Role::Owner, &every_dataset, &every_dataset);
}

#[test]
fn an_admin_holds_a_restricted_dataset_only_while_it_is_shared() {
    assert_follows_a_share(
        Role::Admin,
        &[OPEN_DATASET],
        &[OPEN_DATASET, RESTRICTED_DATASET],
    );
}

#[test]
fn an_editor_holds_only_the_shared_dataset_of_another_owner() {
    assert_follows_a_share(Role::Editor, &[], &[RESTRICTED_DATASET]);
}

#[test]
fn a_viewer_holds_a_restricted_dataset_only_while_it_is_shared() {
    assert_follows_a_share(
        Role::Viewer,
        &[OPEN_DATASET],
        &[OPEN_DATASET, RESTRICTED_DATASET],
    );
}

#[test]
fn a_member_with_a_single_share_holds_only_shared_datasets() {
    assert_follows_a_share(
        Role::SingleShare,
        &[OPEN_DATASET],
        &[OPEN_DATASET, RESTRICTED_DATASET],
    );
}

#[test]
fn a_stranger_holds_no_dataset_even_when_the_workspace_shares_one() {
    assert_follows_a_share(Role::Stranger, &[], &[]);
}

/// Changes only the person's role and returns the datasets held afterwards.
fn datasets_after_role_change(from: Role, to: Role) -> Vec<String> {
    let shared = SharedWorkspace::with_role(from);
    let host = shared.assert_follows(|client| shared.change_role(client, to));
    dataset_names(&host)
}

#[test]
fn a_viewer_who_becomes_an_editor_loses_unshared_datasets_in_one_pull() {
    let datasets = datasets_after_role_change(Role::Viewer, Role::Editor);
    assert_eq!(datasets, Vec::<String>::new());
}

#[test]
fn an_editor_who_becomes_a_viewer_gains_open_datasets_in_one_pull() {
    let datasets = datasets_after_role_change(Role::Editor, Role::Viewer);
    assert_eq!(datasets, [OPEN_DATASET]);
}

#[test]
fn an_editor_who_becomes_an_admin_gains_open_datasets_in_one_pull() {
    let datasets = datasets_after_role_change(Role::Editor, Role::Admin);
    assert_eq!(datasets, [OPEN_DATASET]);
}
