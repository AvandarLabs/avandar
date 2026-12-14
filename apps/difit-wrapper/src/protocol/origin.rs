//! Parsing `(owner, repo)` out of a git `origin` URL: the SCP-like SSH form
//! (`[user@]host:owner/repo[.git][/]`) and the URL form
//! (`(ssh|https|http|git)://[user@]host[:port]/owner/repo[.git][/]`).

const URL_SCHEMES: [&str; 4] = ["ssh://", "https://", "http://", "git://"];

/// The lowercased `(owner, repo)` pair an `origin` URL names, or `None` when
/// it does not name exactly two safe path segments.
#[must_use]
pub fn parse_origin_owner_repo(origin_url: &str) -> Option<(String, String)> {
    let trimmed = origin_url.trim_matches(super::is_python_whitespace);
    if trimmed.is_empty() {
        return None;
    }
    let raw_path = url_form_path(trimmed).or_else(|| scp_form_path(trimmed))?;
    owner_repo_from_path(raw_path)
}

fn url_form_path(url: &str) -> Option<&str> {
    let rest = URL_SCHEMES
        .iter()
        .find_map(|scheme| url.strip_prefix(scheme))?;
    let (authority, path) = rest.split_once('/')?;
    let authority_ok = after_user(authority).is_some_and(is_host_port) || is_host_port(authority);
    (authority_ok && !path.is_empty() && !path.contains('\n')).then_some(path)
}

fn scp_form_path(url: &str) -> Option<&str> {
    let (user_host, path) = url.split_once(':')?;
    let host_ok = after_user(user_host).is_some_and(is_host) || is_host(user_host);
    let first = path.chars().next()?;
    let path_ok = first != '/' && !super::is_python_whitespace(first) && !path.contains('\n');
    (host_ok && path_ok).then_some(path)
}

/// The text after a non-empty, whitespace-free `user@` prefix.
fn after_user(text: &str) -> Option<&str> {
    let (user, host) = text.split_once('@')?;
    (!user.is_empty() && !user.chars().any(super::is_python_whitespace)).then_some(host)
}

fn is_host(host: &str) -> bool {
    !host.is_empty() && !host.contains('/') && !host.chars().any(super::is_python_whitespace)
}

fn is_host_port(text: &str) -> bool {
    match text.split_once(':') {
        None => is_host(text),
        Some((host, port)) => is_host(host) && !port.is_empty() && is_decimal_port(port),
    }
}

fn is_decimal_port(port: &str) -> bool {
    // Pin compatibility to Unicode 17 decimal digits. The regex tables cover
    // Unicode 16; update the supplement when that dependency advances.
    static DECIMAL_PORT: std::sync::OnceLock<regex::Regex> = std::sync::OnceLock::new();
    let decimal =
        DECIMAL_PORT.get_or_init(|| regex::Regex::new(r"^\d$").expect("valid decimal regex"));
    port.chars().all(|character| {
        ('\u{11de0}'..='\u{11de9}').contains(&character)
            || decimal.is_match(character.encode_utf8(&mut [0; 4]))
    })
}

fn owner_repo_from_path(raw_path: &str) -> Option<(String, String)> {
    let without_slash = raw_path.strip_suffix('/').unwrap_or(raw_path);
    let without_git = strip_git_suffix(without_slash);
    let (owner, repo) = without_git.split_once('/')?;
    if !is_valid_segment(owner) || !is_valid_segment(repo) {
        return None;
    }
    Some((owner.to_ascii_lowercase(), repo.to_ascii_lowercase()))
}

fn strip_git_suffix(path: &str) -> &str {
    let cut = path.len().saturating_sub(4);
    match path.get(cut..) {
        Some(suffix) if path.len() >= 4 && suffix.eq_ignore_ascii_case(".git") => &path[..cut],
        _ => path,
    }
}

fn is_valid_segment(segment: &str) -> bool {
    !matches!(segment, "" | "." | "..")
        && !segment.contains(['/', '\\'])
        && segment.bytes().all(|byte| (33..=126).contains(&byte))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn matches_python_unicode_port_and_whitespace_rules() {
        assert_eq!(
            parse_origin_owner_repo("ssh://git@host:２２/Owner/Repo.git"),
            Some(("owner".into(), "repo".into()))
        );
        assert_eq!(parse_origin_owner_repo("ssh://ho\u{1c}st/owner/repo"), None);
        assert_eq!(
            parse_origin_owner_repo("\u{1c}https://host/owner/repo\u{1c}"),
            Some(("owner".into(), "repo".into()))
        );
    }

    #[test]
    fn accepts_unicode_17_decimal_port() {
        assert_eq!(
            parse_origin_owner_repo("ssh://host:\u{11de0}/owner/repo"),
            Some(("owner".into(), "repo".into()))
        );
    }

    #[test]
    fn rejects_a_third_segment_and_backslashes() {
        assert_eq!(parse_origin_owner_repo("git@host:a/b/c.git"), None);
        assert_eq!(parse_origin_owner_repo("https://host/a\\b/c"), None);
    }

    #[test]
    fn rejects_a_non_numeric_port() {
        assert_eq!(parse_origin_owner_repo("ssh://git@host:22x/a/b"), None);
    }

    #[test]
    fn strips_only_one_trailing_slash_then_one_git_suffix() {
        assert_eq!(
            parse_origin_owner_repo("https://host/Owner/Repo.git/"),
            Some(("owner".to_owned(), "repo".to_owned()))
        );
        assert_eq!(parse_origin_owner_repo("https://host/owner/repo//"), None);
    }
}
