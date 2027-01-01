//! Proves that nothing stays of a session, however its helper arranged its
//! scratch folder.

use super::{
    misbehaving_helper::{Step, sent},
    *,
};

/// Asserts that nothing is left of a session whose helper ran `statements`.
fn assert_nothing_left(statements: &'static str) {
    let fixture = Fixture::with_steps(&[
        Step::Receive,
        Step::Run(statements),
        sent(&Reply::Ready),
        Step::Hang,
    ]);
    let session = fixture.open(Limits::default());

    fixture.broker.close(session.id);

    let left: Vec<_> = fs::read_dir(fixture.root.path().join("scratch"))
        .unwrap()
        .map(|entry| entry.unwrap().path())
        .collect();
    assert!(left.is_empty(), "{left:?}");
}

#[test]
fn nothing_stays_of_a_file_with_a_flag() {
    assert_nothing_left(r#"close(open("file", O_CREAT, 0600)); chflags("file", UF_IMMUTABLE);"#);
}

#[test]
fn nothing_stays_of_a_file_in_a_folder_without_rights() {
    assert_nothing_left(
        r#"mkdir("folder", 0700); close(open("folder/file", O_CREAT, 0600)); chmod("folder", 0);"#,
    );
}

#[test]
fn nothing_stays_of_a_file_in_a_folder_that_cannot_be_listed() {
    assert_nothing_left(r#"mkdir("folder", 0300); close(open("folder/file", O_CREAT, 0600));"#);
}

#[test]
fn nothing_stays_of_a_file_in_the_place_of_the_scratch_folder() {
    assert_nothing_left(
        r"char folder[1024]; getcwd(folder, 1024); rmdir(folder);
           close(open(folder, O_CREAT, 0600));",
    );
}

/// Each of the entries gets its list in another way.
#[test]
fn nothing_stays_of_files_and_folders_with_an_access_list() {
    assert_nothing_left(
        r#"acl_t list = acl_init(1); acl_entry_t entry; acl_permset_t rights;
           unsigned char everyone[16] = {0xAB, 0xCD, 0xEF, 0xAB, 0xCD, 0xEF, 0xAB, 0xCD,
                                         0xEF, 0xAB, 0xCD, 0xEF, 0, 0, 0, 0x0C};
           acl_create_entry(&list, &entry); acl_set_tag_type(entry, ACL_EXTENDED_DENY);
           acl_set_qualifier(entry, everyone); acl_get_permset(entry, &rights);
           acl_add_perm(rights, ACL_DELETE); acl_set_permset(entry, rights);
           filesec_t security = filesec_init(); mode_t mode = 0700;
           filesec_set_property(security, FILESEC_ACL, &list);
           filesec_set_property(security, FILESEC_MODE, &mode);
           close(openx_np("file", O_CREAT, security)); mkdirx_np("folder", security);
           mkfifox_np("pipe", security);
           close(open("later", O_CREAT, 0600)); acl_set_file("later", ACL_TYPE_EXTENDED, list);
           struct { attrreference_t place; char bytes[512]; } value;
           value.place.attr_dataoffset = sizeof value.place;
           value.place.attr_length = acl_copy_ext_native(value.bytes, list, sizeof value.bytes);
           struct attrlist attributes = {ATTR_BIT_MAP_COUNT, 0, ATTR_CMN_EXTENDED_SECURITY};
           close(open("attribute", O_CREAT, 0600));
           setattrlist("attribute", &attributes, &value, sizeof value, 0);"#,
    );
}
