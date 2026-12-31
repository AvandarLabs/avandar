//! Windows directory access and indexing controls.

use std::path::Path;
use std::process::{Command, Stdio};

// A fixed script receives the path as data and creates a protected DACL
// containing only the current account. No localized account-name parsing.
const DIRECTORY_SCRIPT: &str = r"try {
$ErrorActionPreference = 'Stop'
$p = $env:AVANDAR_PRIVATE_DIRECTORY
$sid = [System.Security.Principal.WindowsIdentity]::GetCurrent().User
$acl = New-Object System.Security.AccessControl.DirectorySecurity
$acl.SetOwner($sid)
$acl.SetAccessRuleProtection($true, $false)
$rule = New-Object System.Security.AccessControl.FileSystemAccessRule($sid, 'FullControl', 'ContainerInherit,ObjectInherit', 'None', 'Allow')
$acl.AddAccessRule($rule)
Set-Acl -LiteralPath $p -AclObject $acl
[System.IO.File]::SetAttributes($p, ([System.IO.File]::GetAttributes($p) -bor [System.IO.FileAttributes]::NotContentIndexed))
exit 0
} catch { exit 1 }
";

fn directory_command(path: &Path) -> Command {
    let mut command = Command::new("powershell.exe");
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x0800_0000);
    }
    // -Command accepts the complete script as one string. Stdin's statement
    // mode can leave a multiline block unexecuted at EOF in PowerShell 5.1.
    command
        .args([
            "-NoProfile",
            "-NonInteractive",
            "-Command",
            DIRECTORY_SCRIPT,
        ])
        .env("AVANDAR_PRIVATE_DIRECTORY", path)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    command
}

#[cfg(windows)]
pub(super) fn restrict_directory(path: &Path) -> Result<(), super::HostError> {
    use super::{HostError, HostErrorCode, storage_error};

    if directory_command(path)
        .status()
        .map_err(storage_error)?
        .success()
    {
        Ok(())
    } else {
        Err(HostError::simple(HostErrorCode::StorageUnavailable, false))
    }
}

#[cfg(test)]
mod tests {
    use std::ffi::OsStr;

    use super::*;

    #[test]
    fn command_supplies_the_complete_script_in_one_argument() {
        let command = directory_command(Path::new(r"C:\profiles\person"));
        assert_eq!(command.get_program(), "powershell.exe");
        assert_eq!(
            command.get_args().collect::<Vec<_>>(),
            [
                "-NoProfile",
                "-NonInteractive",
                "-Command",
                DIRECTORY_SCRIPT
            ]
        );
    }

    #[test]
    fn command_passes_unicode_and_punctuation_in_the_path_as_environment_data() {
        let ordinary = directory_command(Path::new(r"C:\profiles\person"));
        let path = Path::new(r"C:\José's profiles\[personal] $data & notes");
        let command = directory_command(path);
        assert_eq!(
            command.get_args().collect::<Vec<_>>(),
            ordinary.get_args().collect::<Vec<_>>()
        );
        assert_eq!(
            command.get_envs().collect::<Vec<_>>(),
            [(
                OsStr::new("AVANDAR_PRIVATE_DIRECTORY"),
                Some(path.as_os_str())
            )]
        );
    }
}
