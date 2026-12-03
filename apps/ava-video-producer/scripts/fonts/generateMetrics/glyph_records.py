"""Assemble and validate per-instance JSON font metric records."""

from .font_metrics import glyph_record, numeric_variants, vertical_metrics
from .io_utils import GENERATOR_VERSION, digest, require


def create_record_metadata(family, source, cmap):
    """Describe per-record coverage and the bundled source/license identity."""
    return dict(
        coverage=dict(
            repertoireVersion=source["repertoireVersion"],
            codepoints=sorted(cmap),
            excludedCodepoints=family["excludedCodepoints"],
            legacyOnlyCodepoints=source["legacyOnlyCodepoints"],
        ),
        license=dict(
            identifier=family.get("licenseIdentifier", "OFL-1.1"),
            noticePath="public/fonts/"
            + family["fontId"]
            + "/"
            + family.get("licenseOutputFile", "OFL.txt"),
            sourceSha256=family["licenseSha256"],
        ),
        provenance=dict(
            revision=family["revision"],
            sourceUrl=family["sourceUrl"],
            familyName=family["familyName"],
        ),
    )


def _build_record_features(tags):
    """Build the fixed shaping feature contract for a measured record."""
    return dict(
        kerning=False,
        ligatures=False,
        contextualAlternates=False,
        opticalSizing=False,
        tabular=True,
        gsub=tags,
    )


def _validate_record_metrics(record):
    """Reject records with non-positive vertical or underline metrics."""
    require(
        record["unitsPerEm"] > 0
        and record["ascender"] > 0
        and record["descender"] >= 0
        and record["capHeight"] > 0
        and record["xHeight"] > 0,
        "Invalid vertical metrics",
    )
    require(record["underline"]["thickness"] > 0, "Invalid underline thickness")


def create_record(font, family, weight, asset_bytes, source):
    """Bind the inspected asset, explicit cmap and numeric modes to provenance."""
    cmap = font.getBestCmap()
    glyphs = {
        str(point): glyph_record(font, cmap[point]) for point in sorted(cmap)
    }
    numeric, tags = numeric_variants(font, cmap)
    record = dict(
        role=family.get("role", "primary"),
        schemaVersion=1,
        algorithmVersion="glyph-advances-v1",
        generatorVersion=GENERATOR_VERSION,
        fontId=family["fontId"],
        instanceId=str(weight),
        assetSha256=digest(asset_bytes),
        sourceSha256=family["sourceSha256"],
        weight=weight,
        style="normal",
        axes=dict(wght=weight, **family["fixedAxes"]),
        underline=dict(
            position=font["post"].underlinePosition,
            thickness=font["post"].underlineThickness,
        ),
        features=_build_record_features(tags),
        glyphs=glyphs,
        numericVariants=numeric,
        **create_record_metadata(family, source, cmap),
    )
    record.update(vertical_metrics(font))
    _validate_record_metrics(record)
    return record
