//! A workbook that is broken, protected or too large is refused for its own
//! reason, and nothing of it stays.

#[cfg(unix)]
use std::io::{Cursor, Write};

#[cfg(unix)]
use super::workbook_files::Archive;
use super::{
    workbook_files::{
        Part, SHEET_END, Sheet, archive, numbers, parts, sheet_start, uncompressed, unpacked_bytes,
        workbook,
    },
    *,
};

#[cfg(unix)]
const MEBIBYTE: u64 = 1024 * 1024;

fn admit(importer: &Fixture, bytes: &[u8]) -> FileHandle {
    importer.admit(&importer.store("book.xlsx", bytes)).unwrap()
}

/// A workbook whose only sheet has these bytes.
fn with_sheet(xml: &str) -> Vec<u8> {
    let mut parts = parts(&[numbers(1, 1)]);
    parts.last_mut().unwrap().1 = xml.as_bytes().to_vec();
    archive(&parts)
}

fn with_rows(rows: &str) -> Vec<u8> {
    with_sheet(&format!("{}{rows}{SHEET_END}", sheet_start()))
}

/// Returns where the list of the parts of an archive starts.
fn list_start(archive: &[u8]) -> usize {
    let mut places = archive.windows(4);
    places.position(|start| start == b"PK\x01\x02").unwrap()
}

/// A workbook with a part that claims to be compressed in a way that Excel does
/// not know.
fn with_another_compression() -> Vec<u8> {
    const BZIP2: u8 = 12;
    let mut bytes = workbook(&[numbers(1, 1)]);
    // The number stands in front of the part and again in the list at the end.
    let list = list_start(&bytes);
    bytes[8] = BZIP2;
    bytes[list + 10] = BZIP2;
    bytes
}

#[test]
fn a_broken_workbook_is_refused_and_leaves_nothing() {
    let whole = workbook(&[numbers(500, 5)]);
    let mut damaged = whole.clone();
    // Inside the compressed sheet, which then unpacks to something else or not
    // at all.
    let middle = whole.len() / 2;
    damaged[middle] ^= 0xff;
    let mut without_sheet = parts(&[numbers(1, 1)]);
    without_sheet.pop();
    let row = "<row><c><v>1</v></c></row>";
    let files = [
        ("cut off", whole[..whole.len() * 3 / 4].to_vec()),
        ("damaged", damaged),
        ("empty", Vec::new()),
        ("text", b"id,name\n1,Ana\n".to_vec()),
        ("no workbook", archive(&[("a.txt".into(), b"a".to_vec())])),
        ("no sheet part", archive(&without_sheet)),
        (
            "cut sheet",
            with_sheet(&format!("{}{row}{row}<row><c>", sheet_start())),
        ),
        ("not a sheet", with_sheet("<chartsheet/>")),
        (
            "columns out of order",
            with_rows("<row><c r=\"B1\"><v>1</v></c><c r=\"A1\"><v>2</v></c></row>"),
        ),
        (
            "rows out of order",
            with_rows("<row><c r=\"A2\"><v>1</v></c></row><row><c r=\"A1\"><v>2</v></c></row>"),
        ),
        (
            "a cell twice",
            with_rows("<row><c r=\"A1\"><v>1</v></c><c r=\"A1\"><v>2</v></c></row>"),
        ),
        (
            "too many rows",
            with_rows("<row><c r=\"A1048577\"><v>1</v></c></row>"),
        ),
        (
            "too many columns",
            with_rows("<row><c r=\"XFE1\"><v>1</v></c></row>"),
        ),
        (
            "an unknown text",
            with_rows("<row><c t=\"s\"><v>7</v></c></row>"),
        ),
        (
            "a number that is none",
            with_rows("<row><c><v>1</v></c></row><row><c t=\"n\"><v>abc</v></c></row>"),
        ),
        (
            "true or false with another value",
            with_rows("<row><c t=\"b\"><v>2</v></c></row>"),
        ),
        (
            "an unknown type",
            with_rows("<row><c t=\"x\"><v>2</v></c></row>"),
        ),
        (
            "an extension of a cell",
            with_rows("<row><c><v>1</v><extLst/></c></row>"),
        ),
        (
            "a dimension without rows",
            with_sheet(&sheet_start().replace(
                "<sheetData>",
                &format!("<dimension ref=\"A:B\"/><sheetData>{row}{SHEET_END}"),
            )),
        ),
        (
            "a dimension without a reference",
            with_sheet(&sheet_start().replace(
                "<sheetData>",
                &format!("<dimension/><sheetData>{row}{SHEET_END}"),
            )),
        ),
        ("another compression", with_another_compression()),
        (
            "a fault below the table",
            with_rows("<row><c><v>1</v></c></row><row></row><row><c t=\"n\"><v>abc</v></c></row>"),
        ),
    ];
    let importer = importer();
    for (name, bytes) in files {
        let file = admit(&importer, &bytes);
        assert_eq!(
            both(&importer, file),
            [Err(ImportError::BrokenFile); 2],
            "{name}"
        );
    }
    importer.assert_nothing_left();
}

/// Such a sheet can still be read, but not every number in it is the one that
/// was written.
#[test]
fn a_workbook_with_one_wrong_digit_is_refused() {
    const DIGIT: &[u8] = b"<v>123</v>";
    let importer = importer();
    let mut bytes = uncompressed(&parts(&[numbers(500, 1)]));
    assert_eq!(both(&importer, admit(&importer, &bytes)), [Ok(()); 2]);
    let place = bytes.windows(DIGIT.len()).position(|part| part == DIGIT);
    bytes[place.unwrap() + 4] = b'7';

    let file = admit(&importer, &bytes);

    assert_eq!(both(&importer, file), [Err(ImportError::BrokenFile); 2]);
    importer.assert_nothing_left();
}

/// No import needs the picture, but the workbook is damaged all the same.
#[test]
fn a_workbook_with_a_wrong_checksum_in_a_picture_is_refused() {
    const PICTURE: &[u8] = b"a picture";
    let importer = importer();
    let mut parts = parts(&[numbers(500, 1)]);
    parts.push(("xl/media/image1.png".into(), PICTURE.to_vec()));
    let mut bytes = uncompressed(&parts);
    assert_eq!(both(&importer, admit(&importer, &bytes)), [Ok(()); 2]);
    let mut places = bytes.windows(PICTURE.len());
    let place = places.position(|part| part == PICTURE).unwrap();
    bytes[place] ^= 0xff;

    let file = admit(&importer, &bytes);

    assert_eq!(both(&importer, file), [Err(ImportError::BrokenFile); 2]);
    importer.assert_nothing_left();
}

#[test]
fn a_workbook_with_a_password_says_so() {
    let importer = importer();
    let mut bytes = vec![0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
    bytes.resize(4096, 0);
    let file = admit(&importer, &bytes);
    assert_eq!(
        both(&importer, file),
        [Err(ImportError::ProtectedWorkbook); 2]
    );
}

#[test]
fn a_workbook_may_unpack_to_the_limit_and_no_further() {
    let parts = parts(&[numbers(500, 5)]);
    for (room, expected) in [(0, Ok(())), (1, Err(ImportError::UnpackedLimit))] {
        let importer = importer_with(Limits {
            workbook_bytes: unpacked_bytes(&parts) - room,
            ..Limits::for_import()
        });
        let file = admit(&importer, &archive(&parts));
        assert_eq!(both(&importer, file), [expected; 2]);
        importer.assert_nothing_left();
    }
}

/// Gaps count, because the table has a value or an empty one for each of them.
#[test]
fn a_table_may_have_as_many_cells_as_the_limit_and_no_more() {
    let importer = importer_with(Limits {
        workbook_cells: 40,
        ..Limits::for_import()
    });
    let mut gaps = Sheet::new("Gaps");
    gaps.row(&["<c t=\"str\"><v>id</v></c>"]);
    gaps.row(&["<c><v>1</v></c>", "<c r=\"T2\"><v>1</v></c>"]);
    gaps.row(&["<c><v>2</v></c>"]);
    let mut wide = Sheet::new("Wide");
    wide.row(&["<c t=\"str\"><v>id</v></c>"]);
    wide.row(&["<c><v>1</v></c>"]);
    wide.row(&["<c><v>2</v></c>", "<c r=\"U3\"><v>1</v></c>"]);

    for (name, sheet, expected) in [
        ("10 x 4", numbers(10, 4), Ok(())),
        ("2 x 20 with gaps", gaps, Ok(())),
        ("41 x 1", numbers(41, 1), Err(ImportError::CellLimit)),
        ("2 x 21 with gaps", wide, Err(ImportError::CellLimit)),
    ] {
        let file = admit(&importer, &workbook(&[sheet]));
        assert_eq!(both(&importer, file), [expected; 2], "{name}");
    }
    importer.assert_nothing_left();
}

#[test]
fn a_workbook_with_too_many_parts_is_refused() {
    let importer = importer();
    let with_parts = |num_parts: usize| {
        let mut parts = parts(&[numbers(1, 1)]);
        let rest = parts.len()..num_parts;
        parts.extend(rest.map(|index| -> Part { (format!("{index}"), Vec::new()) }));
        admit(&importer, &archive(&parts))
    };
    assert_eq!(both(&importer, with_parts(10_000)), [Ok(()); 2]);
    assert_eq!(
        both(&importer, with_parts(10_001)),
        [Err(ImportError::UnpackedLimit); 2]
    );
    assert_eq!(
        convert(&importer, with_parts(1_000_000)).err(),
        Some(ImportError::UnpackedLimit)
    );
}

/// The shared texts of a workbook stay in memory while it is read.
#[cfg(unix)]
#[test]
fn a_workbook_whose_shared_texts_need_too_much_memory_names_the_limit() {
    let importer = importer_with(Limits {
        memory_bytes: 64 * MEBIBYTE,
        helper_memory_bytes: 300 * MEBIBYTE,
        ..Limits::for_import()
    });
    let mut archive = Archive::new(Cursor::new(Vec::new()));
    for (name, bytes) in parts(&[numbers(1, 1)]) {
        archive.add(&name, &bytes);
    }
    archive.start("xl/sharedStrings.xml");
    archive.write_all(b"<sst>").unwrap();
    let text = format!("<si><t>{}</t></si>", "a".repeat(8 * 1024));
    for _ in 0..40_000 {
        archive.write_all(text.as_bytes()).unwrap();
    }
    archive.write_all(b"</sst>").unwrap();
    let file = admit(&importer, &archive.finish().into_inner());

    assert_eq!(
        convert(&importer, file).err(),
        Some(ImportError::MemoryLimit)
    );
    importer.assert_nothing_left();
}

/// Every value fits its column, so the engine can only run out of room while it
/// keeps the rows.
#[test]
fn a_sheet_whose_rows_need_too_much_memory_names_the_limit() {
    let importer = importer_with(Limits {
        memory_bytes: 64 * 1024 * 1024,
        ..Limits::for_import()
    });
    let file = admit(&importer, &workbook(&[numbers(2_500, 500)]));

    assert_eq!(
        convert(&importer, file).err(),
        Some(ImportError::MemoryLimit)
    );
    importer.assert_nothing_left();
}

/// 1 GiB of zeros in one part that claims to be 1 KiB.
#[cfg(target_os = "macos")]
fn oversized_workbook() -> Vec<u8> {
    const CLAIMED: [u8; 4] = 1024_u32.to_le_bytes();
    let mut archive = Archive::new(Cursor::new(Vec::new()));
    archive.start("xl/media/image1.png");
    archive.write_zeros(1024 * MEBIBYTE);
    for (name, bytes) in parts(&[numbers(1, 1)]) {
        archive.add(&name, &bytes);
    }
    let mut bytes = archive.finish().into_inner();
    // The size stands in front of the part and again in the list at the end.
    let list = list_start(&bytes);
    bytes[22..26].copy_from_slice(&CLAIMED);
    bytes[list + 24..list + 28].copy_from_slice(&CLAIMED);
    bytes
}

#[cfg(target_os = "macos")]
#[test]
fn a_workbook_that_unpacks_beyond_the_limit_is_refused_in_bounded_memory() {
    let limits = Limits {
        workbook_bytes: 64 * MEBIBYTE,
        ..Limits::for_import()
    };
    let importer = importer_with(limits);
    let path = importer.store("oversized.xlsx", &oversized_workbook());
    let mut helper = Helper::open(&path, limits);

    helper.start_import();

    let (outcome, _) = helper.outcome();
    assert_eq!(outcome.err(), Some(ImportError::UnpackedLimit));
    let peak = helper.peak_mebibytes();
    assert!(peak < 256, "{peak} MiB");
    let file = importer.admit(&path).unwrap();
    assert_eq!(both(&importer, file), [Err(ImportError::UnpackedLimit); 2]);
}
