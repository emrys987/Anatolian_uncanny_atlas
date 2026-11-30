import { useMemo } from 'react';
import turkeyGeo from '../../data/geo/turkey.geo.json';
import { regions } from '../../data/regions';
import { simplifyRing } from '../../map/geo-core.mjs';
import { toGeo, toWorld } from '../../map/projection';

type Ring = [number, number][];
type Coordinates = Ring[] | Ring[][];

export function InkOutline() {
  const paths = useMemo(() => {
    const feature = turkeyGeo.features[0] as unknown as { geometry: { type: 'Polygon' | 'MultiPolygon'; coordinates: Coordinates } };
    const polygons = feature.geometry.type === 'Polygon' ? [feature.geometry.coordinates as Ring[]] : feature.geometry.coordinates as Ring[][];
    const simplify = (ring: Ring) => simplifyRing(ring.map(([lng, lat]) => toWorld(lat, lng)), 0.015625).map(([x, y]) => { const [lat, lng] = toGeo(x, y); return [lng, lat] as [number, number]; });
    const simplified = polygons.map((polygon) => polygon.map(simplify));
    const all = simplified.flat(2).map(([lng, lat]) => toWorld(lat, lng));
    const minX = Math.min(...all.map(([x]) => x)); const maxX = Math.max(...all.map(([x]) => x));
    const minY = Math.min(...all.map(([, y]) => y)); const maxY = Math.max(...all.map(([, y]) => y));
    const crests = regions.map((region) => { const [x, y] = toWorld(region.mapPosition.lat, region.mapPosition.lng); return { id: region.id, x, y: -y }; });
    return { viewBox: `${minX} ${-maxY} ${maxX-minX} ${maxY-minY}`, paths: simplified.map((polygon) => polygon.map((ring) => ring.map(([lng, lat]) => { const [x,y]=toWorld(lat,lng); return `${x},${-y}`; }).join(' '))), crests };
  }, []);
  return <svg className="intro-ink-map" viewBox={paths.viewBox} role="img" aria-label="Mürekkeple çizilen Türkiye kıyı hattı">
    <defs><filter id="ink-edge"><feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="2" seed="8"/><feDisplacementMap in="SourceGraphic" scale="1.1"/></filter></defs>
    {paths.paths.flatMap((rings, polygon) => rings.map((points, ring) => <polyline key={`${polygon}-${ring}`} points={points} fill="none" pathLength={1} className="ink-coastline" filter="url(#ink-edge)" />))}
    {paths.crests.map((crest) => <circle key={crest.id} cx={crest.x} cy={crest.y} r=".09" className="ink-crest" />)}
  </svg>;
}
