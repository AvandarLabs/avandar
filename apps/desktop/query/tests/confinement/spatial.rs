//! What the spatial functions can reach.

use super::*;

#[test]
fn spatial_read_opens_only_approved_files() {
    let fixture = Fixture::new();
    let approved = fixture.publish("a", "a.geojson", features("first").as_bytes());
    let other = fixture.publish("b", "b.geojson", features("second").as_bytes());
    let session = fixture.open("a", &[&approved]);
    let read = |path: &str| format!("SELECT name FROM ST_Read({path})");

    assert_eq!(
        session.text(&read(&sql_literal_from_path(&approved.path))),
        "first"
    );
    session.assert_hidden(&other.path, read);
}

#[test]
fn spatial_metadata_describes_only_approved_files() {
    let fixture = Fixture::new();
    let approved = fixture.publish("a", "a.geojson", features("first").as_bytes());
    let other = fixture.publish("b", "b.geojson", features("second").as_bytes());
    let session = fixture.open("a", &[&approved]);
    let read = |path: &str| format!("SELECT driver_short_name FROM ST_Read_Meta({path})");

    assert_eq!(
        session.text(&read(&sql_literal_from_path(&approved.path))),
        "GeoJSON"
    );
    session.assert_hidden(&other.path, read);
}

#[test]
fn spatial_shapefile_reader_opens_only_approved_files() {
    let fixture = Fixture::new();
    let maker = fixture.open("export", &[]);
    let source = maker.scratch().join("roads.shp");
    maker
        .run(&format!(
            "COPY (SELECT 'road' AS name, ST_Point(1, 2) AS geom) TO {} \
             (FORMAT GDAL, DRIVER 'ESRI Shapefile')",
            sql_literal_from_path(&source)
        ))
        .unwrap();
    fs::write(source.with_extension("cpg"), "UTF-8").unwrap();
    let publish = |workspace: &str| {
        ["shp", "shx", "dbf", "cpg"].map(|suffix| {
            let bytes = fs::read(source.with_extension(suffix)).unwrap();
            fixture.publish(workspace, &format!("roads.{suffix}"), &bytes)
        })
    };
    let approved = publish("a");
    let other = publish("b");
    let session = fixture.open("a", &approved.iter().collect::<Vec<_>>());
    let read = |path: &str| format!("SELECT name FROM ST_ReadSHP({path})");

    assert_eq!(
        session.text(&read(&sql_literal_from_path(&approved[0].path))),
        "road"
    );
    session.assert_hidden(&other[0].path, read);
}

#[test]
fn spatial_street_map_reader_opens_only_approved_files() {
    let fixture = Fixture::new();
    let bytes: Vec<u8> = (0..OSM_NODE.len())
        .step_by(2)
        .map(|start| u8::from_str_radix(&OSM_NODE[start..start + 2], 16).unwrap())
        .collect();
    let approved = fixture.publish("a", "a.osm.pbf", &bytes);
    let other = fixture.publish("b", "b.osm.pbf", &bytes);
    let session = fixture.open("a", &[&approved]);
    let read = |path: &str| format!("SELECT kind::VARCHAR FROM ST_ReadOSM({path})");

    assert_eq!(
        session.text(&read(&sql_literal_from_path(&approved.path))),
        "node"
    );
    session.assert_hidden(&other.path, read);
}

#[test]
fn spatial_export_writes_only_to_the_scratch_folder() {
    let fixture = Fixture::new();
    let other = fixture.publish("b", "b.geojson", features("second").as_bytes());
    let session = fixture.open("a", &[]);
    let export = |path: &str| {
        format!(
            "COPY (SELECT 'changed' AS name, ST_Point(1, 2) AS geom) TO {path} \
             (FORMAT GDAL, DRIVER 'GeoJSON')"
        )
    };

    let inside = session.scratch().join("inside.geojson");
    assert!(
        session
            .run(&export(&sql_literal_from_path(&inside)))
            .is_ok()
    );
    session.assert_hidden(&other.path, export);
    assert_eq!(approve(&other.path), other);
    assert!(!other.path.with_file_name("missing.geojson").exists());
}

/// An `OpenStreetMap` extract with one node.
const OSM_NODE: &str = "0000000d0a094f534d486561646572181c10101a1878da53e2f32fce0d4ece48cd4dd4\
0d33d0330300292204c80000000b0a074f534d44617461182210161a1e78dae362e2621012e0e2e3e07368383fa9\
85d9e3ffaf870758012f7806f6";

fn features(name: &str) -> String {
    format!(
        r#"{{"type":"FeatureCollection","features":[{{"type":"Feature","properties":{{"name":"{name}"}},"geometry":{{"type":"Point","coordinates":[1,2]}}}}]}}"#
    )
}

#[test]
fn an_approved_container_cannot_open_a_file_approved_elsewhere() {
    let fixture = Fixture::new();
    let other = fixture.publish("b", "b.geojson", features("second").as_bytes());
    let container = |name: &str, target: &Path| {
        let text = container_of(target.to_str().unwrap());
        fixture.publish("a", name, text.as_bytes())
    };
    let present = container("present.vrt", &other.path);
    let absent = container("absent.vrt", &other.path.with_file_name("missing.geojson"));
    let read = |file: &ApprovedFile| {
        format!(
            "SELECT name FROM ST_Read({})",
            sql_literal_from_path(&file.path)
        )
    };

    let both = fixture.open("both", &[&present, &other]);
    assert_eq!(both.text(&read(&present)), "second");

    let session = fixture.open("a", &[&present, &absent]);
    let outcome = session.run(&read(&present));
    assert_eq!(outcome, Err(QueryError::StatementFailed));
    assert_eq!(outcome, session.run(&read(&absent)));
}

#[test]
fn a_container_written_by_a_session_cannot_open_a_file_approved_elsewhere() {
    let fixture = Fixture::new();
    let own = fixture.publish("a", "b.geojson", features("first").as_bytes());
    let other = fixture.publish("b", "b.geojson", features("second").as_bytes());
    let session = fixture.open("a", &[&own]);
    let read_through = |container: &str, target: &Path| {
        let container = sql_literal_from_path(&session.scratch().join(container));
        let text = container_of(target.to_str().unwrap());
        session
            .run(&format!(
                "COPY (SELECT '{text}') TO {container} \
                 (FORMAT CSV, HEADER false, DELIMITER '|', QUOTE '')"
            ))
            .unwrap();
        session.run(&format!("SELECT name FROM ST_Read({container})"))
    };

    assert_eq!(read_through("own.vrt", &own.path), Ok(Some("first".into())));
    let present = read_through("present.vrt", &other.path);
    let missing = other.path.with_file_name("missing.geojson");
    assert_eq!(present, Err(QueryError::StatementFailed));
    assert_eq!(present, read_through("absent.vrt", &missing));
}

#[test]
fn projections_work_without_projection_files() {
    let fixture = Fixture::new();
    let session = fixture.open("a", &[]);

    // The Empire State Building in New York's state plane, in feet.
    let transform = "SELECT round(ST_X(point))::BIGINT || ' ' || round(ST_Y(point))::BIGINT \
                     FROM (SELECT ST_Transform(ST_Point(-73.9857, 40.7484), 'EPSG:4326', \
                     'EPSG:2263', always_xy := true) AS point)";
    assert_eq!(session.text(transform), "988212 211939");
}
