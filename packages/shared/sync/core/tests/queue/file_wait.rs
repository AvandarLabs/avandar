use OperationState::{Blocked, Waiting};

use super::*;

fn save_waiting_for_file(core: &mut Core, edit: Operation) -> Uuid {
    let receipt = core.submit_waiting_for_file(edit).expect("save");
    assert_eq!(receipt.state, Waiting);
    receipt.operation_id
}

#[test]
fn a_waiting_upload_does_not_block_an_unrelated_comment() {
    let (mut core, _computer) = downloaded_core();
    save_waiting_for_file(&mut core, edit_title(NOTE, "with file"));
    save(&mut core, edit_title(NOTE, "later"));
    save(&mut core, insert_comment(COMMENT));
    assert_eq!(claim_id(&mut core), Some(COMMENT_OPERATION));
}

#[test]
fn only_what_uses_a_record_of_an_edit_with_a_file_waits_with_it() {
    let (mut core, computer) = downloaded_core();
    let comment = save_waiting_for_file(&mut core, insert_comment(COMMENT));
    let reaction = save(&mut core, insert_reaction(REACTION, COMMENT));
    // This edit uses only the reaction, which waits because of the comment.
    let love = update("comment_reactions", REACTION, json!({"kind": "love"}));
    let love = save(&mut core, love);
    // The comment refers to this record and does not change it.
    let other = save(&mut core, edit_individual(OTHER));
    assert!(row(&core, "comments", COMMENT).is_some(), "shown at once");

    drop(core);
    let mut core = computer.open();
    assert_eq!(send_all(&mut core), [other]);
    assert_eq!(core.next_pending_bytes().expect("next bytes"), None);

    core.file_ready(comment).expect("the file arrived");
    assert_eq!(send_all(&mut core), [comment, reaction, love]);
}

#[test]
fn a_blocked_edit_still_waits_for_its_file_after_the_correction() {
    let (mut core, _computer) = downloaded_core();
    save(&mut core, insert_comment(COMMENT));
    refuse_next(&mut core, "forbidden");
    let reaction = insert_reaction(REACTION, COMMENT);
    let receipt = core.submit_waiting_for_file(reaction).expect("save");
    assert_eq!(receipt.state, Blocked);

    let retry = insert_comment_with(FIXED, COMMENT, "shorter");
    fix(&mut core, REFUSED, retry).expect("fix");

    assert_eq!(send_all(&mut core), [FIXED]);
    core.file_ready(REACTION_OPERATION)
        .expect("the file arrived");
    assert_eq!(send_all(&mut core), [REACTION_OPERATION]);
}

#[test]
fn undoing_an_edit_that_waits_for_a_file_lets_the_later_ones_pass() {
    let (mut core, _computer) = downloaded_core();
    let with_file = save_waiting_for_file(&mut core, edit_title(NOTE, "with file"));
    let later = save(&mut core, edit_title(NOTE, "later"));
    core.undo(with_file, &[]).expect("undo");
    core.file_ready(with_file)
        .expect("the file of an undone edit");
    assert_eq!(send_all(&mut core), [later]);
}
