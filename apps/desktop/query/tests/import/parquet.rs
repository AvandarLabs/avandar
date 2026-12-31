//! What a Parquet file becomes.

use super::*;

#[test]
fn a_preview_has_the_columns_and_the_first_rows_in_order() {
    let importer = importer();
    let file = importer.admit(&importer.store_parquet(
        "ordered.parquet",
        "SELECT i AS id, (i / 2.0)::DECIMAL(9, 1) AS half, DATE '2026-01-01' AS day, \
         'é' || i AS label FROM range(100000) numbers(i)",
        ", ROW_GROUP_SIZE 2048",
    ));

    let preview = inspect(&importer, file.unwrap()).unwrap();

    assert_eq!(
        columns(&preview.columns),
        [
            ("id", "BIGINT"),
            ("half", "DECIMAL(9,1)"),
            ("day", "DATE"),
            ("label", "VARCHAR")
        ]
    );
    assert!(matches!(preview.details, Details::Parquet));
    let ids: Vec<_> = preview_batches(preview)
        .iter()
        .flat_map(|batch| {
            batch
                .column(0)
                .as_primitive::<Int64Type>()
                .values()
                .to_vec()
        })
        .collect();
    assert_eq!(ids, (0..200).collect::<Vec<_>>());
}

/// Proves something only where the computer's zone is not UTC.
#[test]
fn a_moment_is_shown_in_utc() {
    let importer = importer();
    let file = importer.admit_parquet(
        "moments.parquet",
        "SELECT TIMESTAMPTZ '2026-07-05 04:30:00+00' AS moment",
    );

    let batches = preview_batches(inspect(&importer, file).unwrap());

    let schema = batches[0].schema();
    assert_eq!(
        schema.field(0).data_type(),
        &DataType::Timestamp(TimeUnit::Microsecond, Some("UTC".into()))
    );
}

#[test]
fn the_rows_of_several_row_groups_keep_their_order() {
    let importer = importer();
    let path = importer.store_parquet(
        "groups.parquet",
        "SELECT i, hash(i)::VARCHAR AS label FROM range(1000000) numbers(i)",
        ", ROW_GROUP_SIZE 10000",
    );

    let staged = convert(&importer, importer.admit(&path).unwrap()).unwrap();

    assert_eq!(staged.rows(), 1_000_000);
    let in_place = query_staged(
        &importer,
        &staged,
        "SELECT count(*) FILTER (i = place AND label = hash(i)::VARCHAR)::VARCHAR \
         FROM (SELECT i, label, row_number() OVER () - 1 AS place FROM staged)",
    );
    assert_eq!(in_place, Some("1000000".into()));
}

/// The engine keeps the rows that it writes together in memory. Here all of them
/// take 100 MB.
#[test]
fn rows_with_long_texts_do_not_fill_the_memory() {
    let importer = importer_with(Limits {
        memory_bytes: 128 * 1024 * 1024,
        ..Limits::for_import()
    });
    let path = importer.store_parquet(
        "long.parquet",
        "SELECT repeat(lpad(hash(i)::VARCHAR, 20, '0'), 100) AS note FROM range(50000) numbers(i)",
        ", ROW_GROUP_SIZE 2048",
    );

    let staged = convert(&importer, importer.admit(&path).unwrap());

    assert_eq!(staged.map(|staged| staged.rows()), Ok(50_000));
}

#[test]
fn the_metadata_of_the_chosen_file_is_not_in_the_result() {
    const MARKER: &[u8] = b"marker-of-another-program";
    let importer = importer();
    let path = importer.store_parquet(
        "marked.parquet",
        "SELECT 1 AS id",
        ", KV_METADATA {origin: 'marker-of-another-program'}",
    );
    let contains = |bytes: &[u8]| bytes.windows(MARKER.len()).any(|part| part == MARKER);
    assert!(contains(&fs::read(&path).unwrap()));

    let staged = convert(&importer, importer.admit(&path).unwrap()).unwrap();

    assert!(!contains(&bytes_of(&staged)));
}

#[test]
fn a_geometry_keeps_its_type_its_values_and_its_coordinate_system() {
    let importer = importer();
    let file = importer.admit_parquet(
        "places.parquet",
        "SELECT ST_SetCRS(ST_GeomFromText(text), 'EPSG:2263') AS place FROM (VALUES \
         ('POINT (987654.25 210987.5)'), (NULL), \
         ('POLYGON ((0 0, 0 1, 1 1, 0 0))')) places(text)",
    );

    let preview = inspect(&importer, file).unwrap();
    let staged = convert(&importer, file).unwrap();

    let expected = [("place", "GEOMETRY('EPSG:2263')")];
    assert_eq!(columns(&preview.columns), expected);
    assert_eq!(columns(staged.columns()), expected);
    let values = query_staged(
        &importer,
        &staged,
        "SELECT string_agg(coalesce(ST_CRS(place) || ' ' || ST_AsText(place), 'none'), '; ') \
         FROM staged",
    );
    assert_eq!(
        values.as_deref(),
        Some(
            "EPSG:2263 POINT (987654.25 210987.5); none; \
             EPSG:2263 POLYGON ((0 0, 0 1, 1 1, 0 0))"
        )
    );
}

#[test]
fn a_file_that_is_not_parquet_is_broken() {
    let importer = importer();
    let whole = importer.parquet(
        "COPY (SELECT i, md5(i::VARCHAR) AS label FROM range(50000) numbers(i))",
        "",
    );
    let middle = whole.len() / 2;
    let cut_off = whole[..middle].to_vec();
    let without_middle = [&whole[..100], &whole[middle..]].concat();
    let mut scrambled = whole;
    scrambled[1000..middle].reverse();
    let footer_of_nothing = [b"PAR1".as_slice(), &[0xff; 64], &[64, 0, 0, 0], b"PAR1"].concat();
    let encrypted = [b"PARE".as_slice(), &[0; 64], &[8, 0, 0, 0], b"PARE"].concat();

    for (name, bytes) in [
        ("text", b"id,label\n1,one\n".to_vec()),
        ("empty", Vec::new()),
        ("only the marks", b"PAR1PAR1".to_vec()),
        ("cut off", cut_off),
        ("without its middle", without_middle),
        ("scrambled", scrambled),
        ("a footer of nothing", footer_of_nothing),
        ("encrypted", encrypted),
    ] {
        let path = importer.store("broken.parquet", &bytes);
        let file = importer.admit(&path).unwrap();
        let staged = convert(&importer, file);
        assert_eq!(staged.err(), Some(ImportError::BrokenFile), "{name}");
        importer.assert_nothing_left();
    }
}

#[test]
fn a_preview_of_a_file_that_is_not_parquet_fails() {
    let importer = importer();
    let file = importer
        .admit(&importer.store("text.parquet", b"id,label\n1,one\n"))
        .unwrap();

    assert_eq!(
        inspect(&importer, file).err(),
        Some(ImportError::BrokenFile)
    );
    importer.assert_nothing_left();
}

#[test]
fn a_file_without_rows_has_a_preview_and_no_result() {
    let importer = importer();
    let file = importer.admit_parquet("empty.parquet", "SELECT 1::BIGINT AS id WHERE false");

    let preview = inspect(&importer, file).unwrap();
    let staged = convert(&importer, file);

    assert_eq!(columns(&preview.columns), [("id", "BIGINT")]);
    assert_eq!(staged.err(), Some(ImportError::NoRows));
    importer.assert_nothing_left();
}

/// The names of the columns travel in one message.
#[test]
fn a_file_with_too_much_text_in_its_column_names_is_broken() {
    let importer = importer();
    let names = (0..11).map(|index| format!("{index}{}", "x".repeat(100_000)));
    let session = importer
        .broker
        .open(scope("samples"), &[], Limits::default())
        .unwrap();
    let run = |sql: &str| common::run(&importer.broker, session, sql).unwrap();
    run("CREATE TABLE wide (id BIGINT)");
    for name in names {
        run(&format!("ALTER TABLE wide ADD COLUMN \"{name}\" BIGINT"));
    }
    let written = common::scratch_folder(&importer.broker, session).join("wide");
    run("INSERT INTO wide (id) VALUES (1)");
    run(&format!(
        "COPY wide TO {} (FORMAT PARQUET)",
        sql_literal_from_path(&written)
    ));
    let path = importer.store("wide.parquet", &fs::read(written).unwrap());
    importer.broker.close(session);
    let file = importer.admit(&path).unwrap();

    assert_eq!(both(&importer, file), [Err(ImportError::BrokenFile); 2]);
    importer.assert_nothing_left();
}
