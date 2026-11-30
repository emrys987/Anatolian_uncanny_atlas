export const MAP_CENTER: Readonly<{lat:number;lng:number}>;
export function toWorld(lat:number,lng:number):[number,number];
export function toGeo(x:number,y:number):[number,number];
export function simplifyRing(ring:[number,number][],epsilon:number):[number,number][];
export function containsPoint(feature:unknown,lng:number,lat:number):boolean;
export function verifyRegionCoverage(regionCollection:unknown,countryCollection:unknown,width?:number,height?:number):{iou:number;overlapRatio:number;landCells:number;coveredCells:number;overlapCells:number;regionCount:number};
export function verifyTurkeyMap(collection:unknown): {iou:number;epsilon:number;vertices:number;outsideReferenceCities:string[];coastlineRatio:number;bboxAspectDeviation:number;bounds:unknown;chosen:unknown};
