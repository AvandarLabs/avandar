//! Windows profile permissions and held-file recovery.

use super::*;

#[test]
fn windows_locked_file_deletion_finishes_after_the_handle_is_released() {
    use std::os::windows::fs::OpenOptionsExt;
    let temp = TempDir::new().expect("fixture");
    let root = temp.path().canonicalize().expect("canonical root");
    let (project, person) = ids();
    let lease = Profile::open(&root, project, person).expect("open");
    let path = lease.root().join("held");
    let held = fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .share_mode(0)
        .open(&path)
        .expect("held file");
    assert_eq!(
        lease
            .request_delete()
            .expect_err("locked contents defer removal")
            .code,
        HostErrorCode::StorageUnavailable
    );
    assert!(
        root.join(project.to_string())
            .join(format!(".{person}.delete"))
            .exists()
    );
    drop(held);
    Profile::open(&root, project, person)
        .expect("finish pending removal")
        .close();
    assert!(!path.exists());
}

#[cfg(windows)]
#[test]
fn windows_profile_has_only_the_current_account_access_and_no_indexing() {
    let temp = TempDir::new().expect("fixture");
    let root = temp.path().canonicalize().expect("canonical root");
    let (project, person) = ids();
    let lease = Profile::open(&root, project, person).expect("open");
    let script = "$a=Get-Acl -LiteralPath $env:AVANDAR_PROFILE_TEST_ROOT; $sid=[System.Security.Principal.WindowsIdentity]::GetCurrent().User; $rules=$a.GetAccessRules($true,$true,[System.Security.Principal.SecurityIdentifier]); $ok=$a.AreAccessRulesProtected -and $rules.Count -eq 1 -and $rules[0].IdentityReference -eq $sid -and $rules[0].AccessControlType -eq 'Allow' -and (($rules[0].FileSystemRights -band [System.Security.AccessControl.FileSystemRights]::FullControl) -eq [System.Security.AccessControl.FileSystemRights]::FullControl) -and (([System.IO.File]::GetAttributes($env:AVANDAR_PROFILE_TEST_ROOT) -band [System.IO.FileAttributes]::NotContentIndexed) -ne 0); if($ok){exit 0}else{exit 1}";
    let result = Command::new("powershell.exe")
        .args(["-NoProfile", "-NonInteractive", "-Command", script])
        .env("AVANDAR_PROFILE_TEST_ROOT", lease.root())
        .output()
        .expect("query ACL");
    assert!(
        result.status.success(),
        "only the current account may access the profile"
    );
}
