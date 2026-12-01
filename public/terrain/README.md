# Terrain assets

This folder contains the textures consumed by the 3D atlas:

- `turkey-color.png` — cropped and resampled from `assets/turkey-color-source.png`; visual artwork only, not an elevation source.
- `turkey-heightmap.png` — 8-bit grayscale displacement texture. Black is sea/outside land and white is the highest land elevation in the selected input.
- `turkey-silhouette.png` — 8-bit grayscale land mask generated from `src/data/geo/turkey.geo.json`.
- `turkey-biomes.png` — low-strength RGBA color multipliers rasterized from the seven polygons in `src/data/geo/regions.geo.json`; linear texture filtering softly blends adjacent region colors.
- `turkey-normal.png` — optional Sobel normal texture, written only by `--normal`.
- `turkey-heightmap-16bit.png` — optional high precision output, written only by `--16bit`; the current Three.js scene uses the 8-bit texture.

## Build

Run `npm run geo:heightmap`. This builds the height, silhouette, registered color, and biome textures from `assets/dem/turkey-srtm-source.tif`. `npm run geo:dem:srtm` fetches the source’s 1° HGT tiles from the public SRTM mirror and produces that compact georeferenced raster; use `npm run geo:dem:srtm -- --force` to rebuild it. The raw tiles are processed in memory and are not added to the repository. If no real source is available, the builder retains its deterministic approximate fallback and prints a warning. `npm run geo:biomes` rebuilds only the regional tint texture.

Use `npm run geo:heightmap -- --input <file-or-directory>` to choose a source explicitly. A directory can contain one or more `.hgt` tiles, or supported `.tif/.tiff`, `.asc`, and `.bil` rasters. BIL inputs need their sibling `.hdr` file with dimensions, sample format, and `ULXMAP`, `ULYMAP`, `XDIM`, `YDIM`; an optional `.prj` supplies the source CRS. ASCII grids use their header georeferencing and an optional `.prj`. GeoTIFF CRS metadata is read from its GeoKeys. Geographic coordinates are transformed from EPSG:4326 into projected raster CRS before sampling. DEM elevation values are mapped from sea level to 5200 m on a shared scale, and the build fails if less than 99.9% of land pixels are covered. `--16bit` writes an additional 16-bit PNG; `--normal` writes a normal map.

An unreferenced grayscale PNG has no coordinates for reprojection. It must already cover the app's Turkey bbox, use north-up orientation, and have no extra map margins; its pixel dimensions may differ because the builder resamples it. Tangram Heightmapper's standard export is a grayscale image, while a GeoTIFF export with metadata is listed as a future feature, so its PNG needs to be pre-aligned before use ([Heightmapper README](https://github.com/tangrams/heightmapper/blob/main/README.md)).

## Alignment

All output textures use `src/data/geo/turkey.geo.json` and the exact `toWorld` projection in `src/map/geo-core.mjs` (equirectangular with the app's `cos(39°)` longitude scale). The image is north-up, 2048 pixels wide, uses a 2% border, and derives its height from the projected Turkey bbox. The silhouette, color artwork, and heightmap are resampled to that same canvas; the silhouette controls the visible coastline. DEM reprojection and height sampling use bilinear interpolation. Pixels outside the silhouette are set to zero.

## Suggested elevation sources and attribution

- **SRTM 1 arc-second HGT:** USGS distributes global 1 arc-second tiles in 1-degree files and identifies the source as public domain. The project fetches SRTMGL1-compatible HGT tiles from the public Tilezen Skadi mirror and keeps the USGS citation with the compact derived raster. [USGS SRTM archive](https://www.usgs.gov/centers/eros/science/usgs-eros-archive-digital-elevation-shuttle-radar-topography-mission-srtm-1), [USGS global elevation formats](https://www.usgs.gov/faqs/where-can-i-get-global-elevation-data), [AWS Terrain Tiles registry](https://registry.opendata.aws/terrain-tiles/).
- **Copernicus DEM GLO-30:** the GLO-30 product is free to eligible users, but current access is restricted to authorized user categories. If using it, retain its required source notice when redistributing adapted data: “produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved”. Check current access and usage terms before downloading or distributing. [Copernicus DEM collection and attribution](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM), [30m access update](https://dataspace.copernicus.eu/news/2026-8-25-copernicus-dem-30m-view-service-update).

Keep the source manifest, compact raster, and attribution in `assets/dem/`; they are not copied into this public output directory. Record the exact source, product/version, retrieval date, terms, and required notice in [`assets/dem/ATTRIBUTION.md`](../../assets/dem/ATTRIBUTION.md).
