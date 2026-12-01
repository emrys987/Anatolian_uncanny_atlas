# DEM source attribution

`turkey-srtm-source.tif` is a compact, map-aligned derivative generated from the SRTM 1 Arc-Second Global product, version 3. The original 1° HGT tiles are fetched from the public Tilezen Skadi mirror by `npm run geo:dem:srtm`; raw tiles are processed in memory and are not stored in the repository. `srtm-manifest.json` records the exact tile names, response identifiers, retrieval time, and coverage.

- **Provider/product:** NASA/NGA Shuttle Radar Topography Mission, distributed by USGS
- **Product version:** SRTM 1 Arc-Second Global v3 (`SRTMGL1`), approximately 30 m postings
- **Product DOI:** https://doi.org/10.5066/F7PR7TFT
- **Mirror:** https://registry.opendata.aws/terrain-tiles/ (`skadi` HGT path)
- **Source CRS/vertical reference:** WGS 84; elevation meters referenced to EGM96
- **Derivative:** Float32 GeoTIFF aligned to the application’s 2048-pixel Turkey map grid
- **Required attribution:** “SRTM data courtesy of the U.S. Geological Survey.”
- **Usage:** USGS identifies the SRTM product as public domain; attribution is retained with this derivative.

The generated `public/terrain/turkey-heightmap.png` uses a fixed 0–5200 m elevation range so regional elevations remain comparable and are not normalized against each tile’s local maximum. Do not label the procedural fallback as measured terrain.
