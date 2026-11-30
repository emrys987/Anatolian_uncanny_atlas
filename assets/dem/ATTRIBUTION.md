# DEM source attribution

No external DEM tiles are currently included in this folder. `npm run geo:heightmap` therefore uses the approximate deterministic fallback unless a DEM source is added.

When adding source tiles, keep their original files and any provider license/notice alongside them. Fill in this record for every product used:

- **Provider and product:**
- **Product version or release:**
- **Source URL / catalogue identifier:**
- **Tile names and geographic coverage:**
- **Retrieval date:**
- **Source CRS and resolution:**
- **License and redistribution terms:**
- **Required attribution text, verbatim:**
- **Files or notices retained with the tiles:**

The generated `public/terrain/turkey-heightmap.png` is derived from these inputs. Keep attribution and license terms with distributed derivatives where the provider requires it. Do not label the procedural fallback as measured terrain.
