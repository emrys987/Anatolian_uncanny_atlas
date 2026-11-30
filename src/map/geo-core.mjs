
export const MAP_CENTER = Object.freeze({ lat: 39, lng: 35.8 });
const COS_LAT = Math.cos(39 * Math.PI / 180);
export const toWorld = (lat, lng) => [(lng - MAP_CENTER.lng) * COS_LAT, lat - MAP_CENTER.lat];
export const toGeo = (x, y) => [y + MAP_CENTER.lat, x / COS_LAT + MAP_CENTER.lng];

function pointLineDistance(point, start, end) {
  const dx=end[0]-start[0], dy=end[1]-start[1];
  if (dx===0 && dy===0) return Math.hypot(point[0]-start[0],point[1]-start[1]);
  const t=Math.max(0,Math.min(1,((point[0]-start[0])*dx+(point[1]-start[1])*dy)/(dx*dx+dy*dy)));
  return Math.hypot(point[0]-(start[0]+t*dx),point[1]-(start[1]+t*dy));
}
function simplifyOpen(points, epsilon) {
  if(points.length<3) return points;
  let max=0,index=0;
  for(let i=1;i<points.length-1;i++){const d=pointLineDistance(points[i],points[0],points.at(-1));if(d>max){max=d;index=i;}}
  if(max<=epsilon) return [points[0],points.at(-1)];
  const left=simplifyOpen(points.slice(0,index+1),epsilon),right=simplifyOpen(points.slice(index),epsilon);
  return [...left.slice(0,-1),...right];
}
export function simplifyRing(ring, epsilon) {
  const pts=ring.slice(0,-1);
  if(pts.length<=4) return ring;
  let farthest=1,max=-1;
  for(let i=1;i<pts.length;i++){const d=Math.hypot(pts[i][0]-pts[0][0],pts[i][1]-pts[0][1]);if(d>max){max=d;farthest=i;}}
  const a=simplifyOpen(pts.slice(0,farthest+1),epsilon),b=simplifyOpen([...pts.slice(farthest),pts[0]],epsilon);
  const result=[...a.slice(0,-1),...b.slice(0,-1)];
  return result.length>=3?[...result,result[0]]:ring;
}
function transformFeature(feature, epsilon) {
  const projectRing=(r)=>simplifyRing(r.map(([lng,lat])=>toWorld(lat,lng)),epsilon).map(([x,y])=>toGeo(x,y).reverse());
  const g=feature.geometry;
  if(g.type==='Polygon') return {...feature,geometry:{...g,coordinates:g.coordinates.map(projectRing)}};
  return {...feature,geometry:{...g,coordinates:g.coordinates.map(poly=>poly.map(projectRing))}};
}
function polygons(feature){return feature.geometry.type==='Polygon'?[feature.geometry.coordinates]:feature.geometry.coordinates;}
function pointInRing(x,y,ring){let inside=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const a=ring[i],b=ring[j];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])inside=!inside;}return inside;}
function contains(feature,lng,lat){return polygons(feature).some(poly=>pointInRing(lng,lat,poly[0])&&!poly.slice(1).some(r=>pointInRing(lng,lat,r)));}
export function containsPoint(feature,lng,lat){return contains(feature,lng,lat);}
function raster(feature,bounds,w=512,h=256){const mask=new Uint8Array(w*h);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const lng=bounds.minLng+(x+.5)/w*(bounds.maxLng-bounds.minLng),lat=bounds.minLat+(y+.5)/h*(bounds.maxLat-bounds.minLat);if(contains(feature,lng,lat))mask[y*w+x]=1;}return mask;}
function metrics(a,b){let intersection=0,union=0;for(let i=0;i<a.length;i++){if(a[i]&&b[i])intersection++;if(a[i]||b[i])union++;}return union?intersection/union:1;}
function coastlineLength(feature){let total=0;for(const polygon of polygons(feature))for(const ring of polygon)for(let i=1;i<ring.length;i++){const a=toWorld(ring[i-1][1],ring[i-1][0]),b=toWorld(ring[i][1],ring[i][0]);total+=Math.hypot(b[0]-a[0],b[1]-a[1]);}return total;}
export function verifyTurkeyMap(collection){
  const source=collection.features[0];
  const all=polygons(source).flat(2);const bounds={minLng:Math.min(...all.map(p=>p[0])),maxLng:Math.max(...all.map(p=>p[0])),minLat:Math.min(...all.map(p=>p[1])),maxLat:Math.max(...all.map(p=>p[1]))};
  const reference=raster(source,bounds);const tolerances=[.5,.25,.125,.0625,.03125,.015625,.0078125,.00390625,0];const cities={İzmir:[27.142,38.423],İstanbul:[28.978,41.008],Antalya:[30.713,36.896],Trabzon:[39.717,41.002],Van:[43.38,38.501],Mardin:[40.743,37.312],Samsun:[36.336,41.286]};
  const candidates=[];
  const referenceAspect=(bounds.maxLng-bounds.minLng)/(bounds.maxLat-bounds.minLat);
  for(const epsilon of tolerances){
    const candidate=transformFeature(source,epsilon),iou=metrics(reference,raster(candidate,bounds)),vertices=polygons(candidate).flat(2).length;
    const points=polygons(candidate).flat(2),candidateAspect=(Math.max(...points.map(p=>p[0]))-Math.min(...points.map(p=>p[0])))/(Math.max(...points.map(p=>p[1]))-Math.min(...points.map(p=>p[1])));
    candidates.push({epsilon,feature:candidate,iou,vertices,coastlineRatio:coastlineLength(candidate)/coastlineLength(source),bboxAspectDeviation:Math.abs(candidateAspect/referenceAspect-1)});
  }
  const chosen=candidates.filter(c=>c.iou>=.97&&c.coastlineRatio>=.95&&c.bboxAspectDeviation<=.01).sort((a,b)=>a.vertices-b.vertices)[0]??candidates.at(-1);
  const outsideReferenceCities=Object.entries(cities).filter(([,p])=>!contains(source,p[0],p[1])).map(([name])=>name);
  const simplifiedPoints=polygons(chosen.feature).flat(2);
  const reducedBounds={minLng:Math.min(...simplifiedPoints.map(p=>p[0])),maxLng:Math.max(...simplifiedPoints.map(p=>p[0])),minLat:Math.min(...simplifiedPoints.map(p=>p[1])),maxLat:Math.max(...simplifiedPoints.map(p=>p[1]))};
  return {iou:chosen.iou,epsilon:chosen.epsilon,vertices:chosen.vertices,outsideReferenceCities,coastlineRatio:chosen.coastlineRatio,bboxAspectDeviation:chosen.bboxAspectDeviation,bounds,chosen};
}
export function verifyRegionCoverage(regionCollection,countryCollection,width=256,height=128){
  const country=countryCollection.features[0];
  const all=polygons(country).flat(2);
  const bounds={minLng:Math.min(...all.map(p=>p[0])),maxLng:Math.max(...all.map(p=>p[0])),minLat:Math.min(...all.map(p=>p[1])),maxLat:Math.max(...all.map(p=>p[1]))};
  const countryMask=raster(country,bounds,width,height);
  let landCells=0,coveredCells=0,unionCells=0,overlapCells=0;
  const regionMasks=regionCollection.features.map(feature=>raster(feature,bounds,width,height));
  for(let index=0;index<countryMask.length;index++){
    let count=0;
    for(const mask of regionMasks) if(mask[index]) count++;
    const inCountry=countryMask[index]===1;
    if(inCountry) landCells++;
    if(count>0) unionCells++;
    if(inCountry&&count>0) coveredCells++;
    if(count>1) overlapCells++;
  }
  const union=landCells+unionCells-coveredCells;
  return {iou:union?coveredCells/union:1,overlapRatio:landCells?overlapCells/landCells:0,landCells,coveredCells,overlapCells,regionCount:regionCollection.features.length};
}
