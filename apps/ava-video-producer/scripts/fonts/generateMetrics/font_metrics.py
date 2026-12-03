"""Extract glyph advances, control bounds, numeric variants and vertical metrics."""

import math

from .io_utils import require


def glyph_record(font, name):
    """Read advances and conservative control bounds from the emitted font."""
    from fontTools.pens.boundsPen import ControlBoundsPen

    glyphs = font.getGlyphSet()
    pen = ControlBoundsPen(glyphs)
    glyphs[name].draw(pen)
    bounds = None
    if pen.bounds:
        left, bottom, right, top = pen.bounds
        bounds = dict(
            xMin=math.floor(left),
            yMin=math.floor(bottom),
            xMax=math.ceil(right),
            yMax=math.ceil(top),
        )
    require(
        font.getGlyphID(name) > 0, "Required glyph maps to .notdef: " + name
    )
    return dict(
        glyphId=font.getGlyphID(name),
        advance=font["hmtx"][name][0],
        bounds=bounds,
    )


def _collect_tnum_mapping(font):
    """Collect single-substitution tnum glyph mappings and GSUB feature tags."""
    mapping = {}
    tags = []
    if "GSUB" not in font:
        return mapping, tags
    table = font["GSUB"].table
    tags = sorted(
        {record.FeatureTag for record in table.FeatureList.FeatureRecord}
    )
    for record in table.FeatureList.FeatureRecord:
        if record.FeatureTag != "tnum":
            continue
        for index in record.Feature.LookupListIndex:
            lookup = table.LookupList.Lookup[index]
            for subtable in lookup.SubTable:
                if lookup.LookupType == 7:
                    subtable = subtable.ExtSubTable
                require(
                    hasattr(subtable, "mapping"),
                    "tnum requires supported single substitutions",
                )
                mapping.update(subtable.mapping)
    return mapping, tags


def numeric_variants(font, cmap):
    """Resolve digits and every emitted cmap tnum substitution."""
    normal = {
        str(point): glyph_record(font, cmap[point]) for point in range(48, 58)
    }
    mapping, tags = _collect_tnum_mapping(font)
    tabular = {
        str(point): glyph_record(font, mapping.get(name, name))
        for point, name in cmap.items()
        if 48 <= point <= 57 or name in mapping
    }
    widths = {tabular[str(point)]["advance"] for point in range(48, 58)}
    require(len(widths) == 1, "tabular digits do not have a single advance")
    return (
        dict(
            normal=dict(glyphs=normal),
            tabular=dict(
                mode="tnum" if mapping else "inherent", glyphs=tabular
            ),
        ),
        tags,
    )


def vertical_metrics(font):
    """Select OS/2 typographic metrics only when USE_TYPO_METRICS is set."""
    os2, hhea = font["OS/2"], font["hhea"]
    typo = dict(
        ascender=os2.sTypoAscender,
        descender=os2.sTypoDescender,
        lineGap=os2.sTypoLineGap,
    )
    horizontal = dict(
        ascender=hhea.ascent, descender=hhea.descent, lineGap=hhea.lineGap
    )
    use_typo = bool(os2.fsSelection & 128)
    selected = typo if use_typo else horizontal
    cmap = font.getBestCmap()
    cap = (
        getattr(os2, "sCapHeight", 0)
        or glyph_record(font, cmap[72])["bounds"]["yMax"]
    )
    xheight = (
        getattr(os2, "sxHeight", 0)
        or glyph_record(font, cmap[120])["bounds"]["yMax"]
    )
    return dict(
        unitsPerEm=font["head"].unitsPerEm,
        ascender=selected["ascender"],
        descender=-selected["descender"],
        lineGap=selected["lineGap"],
        capHeight=cap,
        xHeight=xheight,
        verticalMetricSource="OS/2" if use_typo else "hhea",
        verticalTables=dict(
            os2=dict(
                **typo,
                useTypoMetrics=use_typo,
                winAscent=os2.usWinAscent,
                winDescent=os2.usWinDescent,
            ),
            hhea=horizontal,
        ),
    )
