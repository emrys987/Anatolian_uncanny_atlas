import { Html, Line, MapControls } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useReducedMotion } from 'framer-motion';
import { Component, Suspense, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ErrorInfo, type ReactNode } from 'react';
import * as THREE from 'three';
import type { MapControls as MapControlsImpl } from 'three-stdlib';
import type { FolklorRecord, RegionId } from '../types/folklore';
import { regions } from '../data/regions';
import { createRegionBoundaryPaths, createRegionGlowGeometries, createTurkeyBorderGeometries, terrainHeightAt } from '../map/buildTurkeyGeometry';
import { clampBoundaryLineWidth, createAmbientParticleGeometry, createLakeSurfaces, createRiverPaths, getAmbientLayerState } from '../map/mapAmbience';
import { toWorld } from '../map/projection';
import { getMapCameraBounds } from '../map/camera-bounds';
import { projectNdcToOverlay } from '../map/overlay-projection';
import { findMotifRecords } from '../map/motif-links';
import { TerrainFromTextures } from '../map/TerrainFromTextures';
import type { TerrainHeightSampler } from '../map/terrain-sampler';

interface AtlasMapProps {
  records: readonly FolklorRecord[];
  activeRegion: RegionId | null;
  selectedRecordId: string | null;
  motifFilter: string | null;
  discoveredIds: readonly string[];
  enabled: boolean;
  introReveal: boolean;
  onSelectRegion: (region: RegionId) => void;
  onSelectRecord: (record: FolklorRecord) => void;
}

function createWaterMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      varying vec2 vUv; uniform float uTime;
      void main(){
        vec2 p=vUv*vec2(80.0,60.0);
        float drift=sin(p.x*0.23+sin(p.y*0.17+uTime*0.035))*0.5+0.5;
        float contour=sin(p.x*0.9+sin(p.y*0.43)*2.0+uTime*0.018);
        float shelf=smoothstep(0.965,0.99,abs(contour));
        float glint=smoothstep(0.965,1.0,sin(p.x*1.8+p.y*0.7+uTime*0.07))*0.025;
        vec3 deep=mix(vec3(0.018,0.052,0.062),vec3(0.031,0.095,0.105),drift*0.52);
        vec3 color=deep+vec3(0.09,0.16,0.14)*shelf*0.15+vec3(0.12,0.19,0.16)*glint;
        gl_FragColor=vec4(color,1.0);
      }`,
    depthWrite: false,
  });
}

function createCloudShadowMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      varying vec2 vUv; uniform float uTime;
      float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(hash(i),hash(i+vec2(1.0,0.0)),f.x),mix(hash(i+vec2(0.0,1.0)),hash(i+vec2(1.0)),f.x),f.y); }
      void main(){
        vec2 drift=vUv*vec2(4.0,3.0)+vec2(uTime*0.0025,-uTime*0.0017);
        float cloud=noise(drift)+noise(drift*2.1+4.0)*0.28;
        float alpha=smoothstep(0.57,0.78,cloud)*0.105;
        gl_FragColor=vec4(0.015,0.025,0.024,alpha);
      }`,
    transparent: true,
    depthWrite: false,
    depthTest: false,
  });
}

function createParticleMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: `
      attribute float aKind; attribute float aSeed; uniform float uTime; varying vec3 vColor; varying float vAlpha;
      void main(){
        vec3 p=position;
        float drift=uTime*0.18+aSeed;
        p.x+=sin(drift)*0.035; p.y+=cos(drift*0.83)*0.035; p.z+=sin(drift*0.65)*0.06;
        vec4 mv=modelViewMatrix*vec4(p,1.0);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=(aKind<0.5?3.4:2.2)*(1.0+0.18*sin(drift*1.7));
        vColor=aKind<0.5?vec3(0.76,0.66,0.35):vec3(0.64,0.48,0.31);
        vAlpha=aKind<0.5?(0.18+0.28*(0.5+0.5*sin(drift*2.0))):0.2;
      }`,
    fragmentShader: `
      varying vec3 vColor; varying float vAlpha;
      void main(){ float d=length(gl_PointCoord-vec2(0.5)); float glow=1.0-smoothstep(0.12,0.5,d); if(glow<0.01) discard; gl_FragColor=vec4(vColor,glow*vAlpha); }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

function FocusRig({ focusKey, activeRegion, selectedRecord, reducedMotion, heightAtGeo }: {
  focusKey: string;
  activeRegion: RegionId | null;
  selectedRecord?: FolklorRecord;
  reducedMotion: boolean;
  heightAtGeo: (lat: number, lng: number) => number;
}) {
  const { camera, invalidate, size } = useThree();
  const controls = useRef<MapControlsImpl>(null);
  const initialized = useRef(false);
  const movement = useRef<{ fromCamera: THREE.Vector3; toCamera: THREE.Vector3; fromTarget: THREE.Vector3; toTarget: THREE.Vector3; elapsed: number } | null>(null);
  const aspect = Math.max(0.5, size.width / Math.max(1, size.height));
  const cameraBounds = getMapCameraBounds(aspect);

  useEffect(() => {
    const targetGeo = selectedRecord?.geo ?? regions.find((region) => region.id === activeRegion)?.mapPosition ?? { lat: 39, lng: 35.8 };
    const targetPoint = toWorld(targetGeo.lat, targetGeo.lng);
    const targetHeight = heightAtGeo(targetGeo.lat, targetGeo.lng);
    const destinationTarget = new THREE.Vector3(targetPoint[0], targetPoint[1], targetHeight);
    const distance = selectedRecord ? 13.5 : activeRegion ? 17 : cameraBounds.overviewDistance;
    if (!initialized.current || reducedMotion) {
      camera.position.set(targetPoint[0], targetPoint[1] - distance * 0.18, distance + targetHeight);
      camera.lookAt(destinationTarget);
      if (controls.current) {
        controls.current.target.copy(destinationTarget);
        controls.current.update();
      }
      initialized.current = true;
      movement.current = null;
      invalidate();
      return;
    }
    movement.current = {
      fromCamera: camera.position.clone(),
      toCamera: new THREE.Vector3(targetPoint[0], targetPoint[1] - distance * 0.18, distance + targetHeight),
      fromTarget: controls.current?.target.clone() ?? new THREE.Vector3(0, 0, 0),
      toTarget: destinationTarget,
      elapsed: 0,
    };
    invalidate();
  }, [camera, focusKey, activeRegion, selectedRecord, reducedMotion, heightAtGeo, invalidate, size.width, size.height, cameraBounds.overviewDistance]);

  useFrame((_, delta) => {
    const motion = movement.current;
    if (!motion) return;
    motion.elapsed += delta;
    const progress = Math.min(1, motion.elapsed / 0.65);
    const eased = 1 - (1 - progress) ** 3;
    camera.position.lerpVectors(motion.fromCamera, motion.toCamera, eased);
    controls.current?.target.lerpVectors(motion.fromTarget, motion.toTarget, eased);
    camera.lookAt(controls.current?.target ?? motion.toTarget);
    controls.current?.update();
    if (progress === 1) movement.current = null;
    else invalidate();
  });

  return <MapControls ref={controls} makeDefault enableRotate={false} enableDamping dampingFactor={0.09} minDistance={9} maxDistance={cameraBounds.maxDistance} screenSpacePanning />;
}

interface PinGroup {
  key: string;
  records: FolklorRecord[];
  position: [number, number];
  latitude: number;
  longitude: number;
}

export function buildPins(records: readonly FolklorRecord[], activeRegion: RegionId | null): PinGroup[] {
  if (!activeRegion) return [];
  const groups = new Map<string, PinGroup>();
  for (const record of records.filter((entry) => entry.region === activeRegion)) {
    const key = `${record.geo.lat.toFixed(2)}:${record.geo.lng.toFixed(2)}`;
    const group = groups.get(key);
    if (group) group.records.push(record);
    else groups.set(key, {
      key,
      records: [record],
      position: toWorld(record.geo.lat, record.geo.lng),
      latitude: record.geo.lat,
      longitude: record.geo.lng,
    });
  }
  return [...groups.values()];
}

function RecordPin({ pin, staggerIndex, animateIn, selectedRecordId, discoveredIds, matchingRecordIds, motifSelected, onSelectRecord }: {
  pin: PinGroup;
  staggerIndex: number;
  animateIn: boolean;
  selectedRecordId: string | null;
  discoveredIds: readonly string[];
  matchingRecordIds: ReadonlySet<string>;
  motifSelected: boolean;
  onSelectRecord: (record: FolklorRecord) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const firstRecord = pin.records[0];
  if (!firstRecord) return null;
  const isSelected = pin.records.some((record) => record.id === selectedRecordId);
  const isLowConfidence = pin.records.every((record) => record.lowConfidence || record.confidence === 'Düşük');
  const isDiscovered = pin.records.every((record) => discoveredIds.includes(record.id));
  const isMotifMatch = pin.records.some((record) => matchingRecordIds.has(record.id));
  const accessibleNames = pin.records.map((record) => record.name).join(', ');
  const stagger = `${Math.min(staggerIndex, 32) * 28}ms`;

  return (
      <div className="record-pin-wrap">
        <button
          className={`record-pin ${pin.records.length > 1 ? 'is-cluster' : ''} ${isSelected ? 'is-selected' : ''} ${isLowConfidence ? 'is-low-confidence' : ''} ${isDiscovered ? 'is-discovered' : ''} ${motifSelected ? (isMotifMatch ? 'is-motif-match' : 'is-motif-muted') : ''} ${pin.records.length > 1 ? '' : 'has-rollover'} ${animateIn ? 'intro-enter' : ''}`}
          style={{ '--intro-delay': stagger } as CSSProperties}
          onClick={() => pin.records.length > 1 ? setExpanded((value) => !value) : onSelectRecord(firstRecord)}
          aria-label={pin.records.length > 1 ? `Kayıt kümesini aç: ${accessibleNames}` : accessibleNames}
          aria-expanded={pin.records.length > 1 ? expanded : undefined}
          data-motif-match={motifSelected ? isMotifMatch : undefined}
          title={accessibleNames}
        >
          <span />{pin.records.length > 1 && <small>{pin.records.length}</small>}
        </button>
        {pin.records.length === 1 && <div className="pin-rollover" role="tooltip">
          <strong>{firstRecord.name}</strong>
          <span>{firstRecord.narrativeType}</span>
          <small>{firstRecord.confidence} güven · {firstRecord.geo.label}</small>
        </div>}
        {expanded && pin.records.length > 1 && (
          <div className="pin-record-menu" role="group" aria-label="Bu konumdaki folklor kayıtları">
            <span className="pin-menu-kicker">BU KONUMDA · {pin.records.length}</span>
            {pin.records.map((record) => <button key={record.id} onClick={() => { setExpanded(false); onSelectRecord(record); }}>{record.name}<small>{record.lowConfidence || record.confidence === 'Düşük' ? 'Düşük güven' : record.confidence}</small></button>)}
          </div>
        )}
      </div>
  );
}

function ReliefMap({ records, activeRegion, selectedRecordId, motifFilter, discoveredIds, onSelectRegion, onSelectRecord, reducedMotion, introReveal, overlayTarget }: AtlasMapProps & { reducedMotion: boolean; overlayTarget: { current: HTMLDivElement } }) {
  const { camera, gl } = useThree();
  const [heightSampler, setHeightSampler] = useState<TerrainHeightSampler | null>(null);
  const onHeightSamplerReady = useCallback((sampler: TerrainHeightSampler | null) => setHeightSampler(() => sampler), []);
  const heightAtGeo = useCallback((lat: number, lng: number) => {
    if (heightSampler) return heightSampler(lat, lng);
    const [x, y] = toWorld(lat, lng);
    return terrainHeightAt(x, y);
  }, [heightSampler]);
  const borders = useMemo(() => createTurkeyBorderGeometries(heightAtGeo), [heightAtGeo]);
  const regionBoundaries = useMemo(() => createRegionBoundaryPaths(heightAtGeo), [heightAtGeo]);
  const regionGlowGeometries = useMemo(() => createRegionGlowGeometries(heightAtGeo), [heightAtGeo]);
  const regionBoundaryGeometries = useMemo(() => regionBoundaries.map((boundary) => new THREE.BufferGeometry().setFromPoints(boundary.points)), [regionBoundaries]);
  const activeBoundaryGeometries = useMemo(() => regionBoundaries.map((boundary) => new THREE.BufferGeometry().setFromPoints(boundary.points)), [regionBoundaries]);
  const coastLines = useMemo(() => borders.map((geometry) => new THREE.Line(geometry, new THREE.LineBasicMaterial({ color: '#d8c18c', transparent: true, opacity: 0.88 }))), [borders]);
  const regionLines = useMemo(() => regionBoundaries.map((_boundary, index) => new THREE.Line(regionBoundaryGeometries[index]!, new THREE.LineBasicMaterial({ color: '#d2bc83', transparent: true, opacity: 0.86, depthWrite: false }))), [regionBoundaries, regionBoundaryGeometries]);
  const activeRegionLines = useMemo(() => regionBoundaries.map((_boundary, index) => new THREE.Line(activeBoundaryGeometries[index]!, new THREE.LineBasicMaterial({ color: '#fff0c0', transparent: true, opacity: 0, depthWrite: false }))), [regionBoundaries, activeBoundaryGeometries]);
  const regionGlowMeshes = useMemo(() => regionGlowGeometries.map(({ geometry }) => new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: '#e8d5a8', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }))), [regionGlowGeometries]);
  const lakes = useMemo(createLakeSurfaces, []);
  const rivers = useMemo(() => createRiverPaths(heightAtGeo), [heightAtGeo]);
  const particles = useMemo(() => createAmbientParticleGeometry(heightAtGeo), [heightAtGeo]);
  const ambient = getAmbientLayerState(reducedMotion);
  const waterMaterial = useMemo(createWaterMaterial, []);
  const cloudMaterial = useMemo(createCloudShadowMaterial, []);
  const particleMaterial = useMemo(createParticleMaterial, []);
  const revealProgress = useRef(reducedMotion || !introReveal ? 1 : 0);
  const boundaryProgress = useRef(new Float32Array(activeBoundaryGeometries.length));
  const overlayElements = useRef(new Map<string, HTMLDivElement>());
  const overlayVector = useRef(new THREE.Vector3());
  const [hoveredRegion, setHoveredRegion] = useState<string | null>(null);
  const pins = useMemo(() => buildPins(records, activeRegion), [records, activeRegion]);
  const matchingRecordIds = useMemo(() => new Set(findMotifRecords(records, motifFilter).map((record) => record.id)), [motifFilter, records]);
  const overlayAnchors = useMemo(() => [
    ...regions.map((region) => {
      const [x, y] = toWorld(region.mapPosition.lat, region.mapPosition.lng);
      return { key: `region-${region.id}`, kind: 'region' as const, regionId: region.id, x, y, baseHeight: heightAtGeo(region.mapPosition.lat, region.mapPosition.lng), offset: 0.31 };
    }),
    ...pins.map((pin) => {
      const [x, y] = pin.position;
      return { key: `pin-${pin.key}`, kind: 'pin' as const, regionId: null, x, y, baseHeight: heightAtGeo(pin.latitude, pin.longitude), offset: 0.19 };
    }),
  ], [heightAtGeo, pins]);
  const selectedRecord = records.find((record) => record.id === selectedRecordId);
  const focusKey = `${activeRegion ?? 'overview'}:${selectedRecordId ?? ''}`;
  const leyLineGeometry = useMemo(() => {
    if (!motifFilter) return null;
    const withMotif = findMotifRecords(records, motifFilter);
    if (withMotif.length < 2) return null;
    const points: THREE.Vector3[] = [];
    for (let index = 0; index < withMotif.length - 1; index += 1) {
      const first = withMotif[index]; const next = withMotif[index + 1];
      if (!first || !next) continue;
      const start = toWorld(first.geo.lat, first.geo.lng); const end = toWorld(next.geo.lat, next.geo.lng);
      points.push(new THREE.Vector3(start[0], start[1], heightAtGeo(first.geo.lat, first.geo.lng) + 0.16), new THREE.Vector3(end[0], end[1], heightAtGeo(next.geo.lat, next.geo.lng) + 0.16));
    }
    return new THREE.BufferGeometry().setFromPoints(points);
  }, [heightAtGeo, records, motifFilter]);

  useEffect(() => { revealProgress.current = reducedMotion || !introReveal ? 1 : 0; }, [introReveal, reducedMotion]);
  useEffect(() => () => {
    borders.forEach((geometry) => geometry.dispose());
    regionBoundaryGeometries.forEach((geometry) => geometry.dispose()); activeBoundaryGeometries.forEach((geometry) => geometry.dispose());
    coastLines.forEach((line) => line.material.dispose()); regionLines.forEach((line) => line.material.dispose()); activeRegionLines.forEach((line) => line.material.dispose());
    regionGlowMeshes.forEach((mesh) => { mesh.geometry.dispose(); mesh.material.dispose(); });
    lakes.forEach((lake) => lake.geometry.dispose()); particles.dispose(); waterMaterial.dispose(); cloudMaterial.dispose(); particleMaterial.dispose(); leyLineGeometry?.dispose();
  }, [borders, regionBoundaryGeometries, activeBoundaryGeometries, coastLines, regionLines, activeRegionLines, regionGlowMeshes, lakes, particles, waterMaterial, cloudMaterial, particleMaterial, leyLineGeometry]);

  useFrame((state, delta) => {
    const time = state.clock.elapsedTime;
    if (ambient.water) waterMaterial.uniforms['uTime']!.value = time;
    if (ambient.cloudShadows) cloudMaterial.uniforms['uTime']!.value = time;
    if (ambient.particles) particleMaterial.uniforms['uTime']!.value = time;
    if (!reducedMotion && introReveal) revealProgress.current = Math.min(1, revealProgress.current + delta / 2.6);
    else revealProgress.current = 1;
    const progress = revealProgress.current;
    const canvasRect = gl.domElement.getBoundingClientRect();
    const overlayRect = overlayTarget.current.getBoundingClientRect();
    for (const anchor of overlayAnchors) {
      const element = overlayElements.current.get(anchor.key);
      if (!element) continue;
      const point = overlayVector.current.set(anchor.x, anchor.y, anchor.baseHeight * progress + anchor.offset).project(camera);
      const visibleAtZoom = anchor.kind === 'region' ? camera.position.z >= 15 || activeRegion === null : activeRegion !== null;
      const onScreen = point.z >= -1 && point.z <= 1 && point.x >= -1.12 && point.x <= 1.12 && point.y >= -1.12 && point.y <= 1.12;
      element.style.display = visibleAtZoom && onScreen ? 'block' : 'none';
      const screenPoint = projectNdcToOverlay(point.x, point.y, canvasRect, overlayRect);
      element.style.transform = `translate3d(${screenPoint.x}px,${screenPoint.y}px,0) translate(-50%,-50%)`;
    }
    for (const geometry of borders) geometry.setDrawRange(0, Math.max(0, Math.floor((geometry.getAttribute('position')?.count ?? 0) * progress)));
    const strokeWidth = clampBoundaryLineWidth(camera.position.length());
    for (let index = 0; index < regionBoundaries.length; index += 1) {
      const boundary = regionBoundaries[index];
      const activeGeometry = activeBoundaryGeometries[index];
      if (!boundary || !activeGeometry) continue;
      const focused = boundary.regionId === activeRegion || boundary.regionId === hoveredRegion;
      const previous = boundaryProgress.current[index] ?? 0;
      const next = ambient.boundaryPulse ? THREE.MathUtils.damp(previous, focused ? 1 : 0, 3.2, delta) : (focused ? 1 : 0);
      boundaryProgress.current[index] = next;
      const activeVertexCount = activeGeometry.getAttribute('position')?.count ?? 0;
      activeGeometry.setDrawRange(0, Math.floor(activeVertexCount * next));
      const baseGeometry = regionBoundaryGeometries[index];
      const baseVertexCount = baseGeometry?.getAttribute('position')?.count ?? 0;
      baseGeometry?.setDrawRange(0, Math.floor(baseVertexCount * progress));
      const activeLine = activeRegionLines[index];
      if (activeLine) {
        const material = activeLine.material as THREE.LineBasicMaterial;
        material.opacity = focused ? 0.96 + (ambient.boundaryPulse ? Math.sin(time * 1.1) * 0.04 : 0) : 0;
        material.linewidth = strokeWidth;
      }
      const baseLine = regionLines[index];
      if (baseLine) (baseLine.material as THREE.LineBasicMaterial).linewidth = strokeWidth;
    }
    for (let index = 0; index < regionGlowMeshes.length; index += 1) {
      const mesh = regionGlowMeshes[index];
      const geometry = regionGlowGeometries[index];
      if (!mesh || !geometry) continue;
      const focused = geometry.regionId === activeRegion || geometry.regionId === hoveredRegion;
      mesh.visible = focused;
      (mesh.material as THREE.MeshBasicMaterial).opacity = focused ? (reducedMotion ? 0.16 : 0.12 + 0.035 * Math.sin(time * 0.55 + index * 0.8)) : 0;
    }
  });

  return (
    <>
      <color attach="background" args={['#091619']} />
      <ambientLight intensity={2.1} color="#c7d6c4" />
      <directionalLight position={[-5, 7, 11]} intensity={3.1} color="#d7bb7d" />
      <pointLight position={[5, -3, 5]} intensity={1.6} color="#317f7e" />
      <mesh position={[0, 0, -0.7]}>
        <planeGeometry args={[80, 60]} />
        <primitive object={waterMaterial} attach="material" />
      </mesh>
      {ambient.cloudShadows && <mesh position={[0, 0, 1.08]}>
        <planeGeometry args={[80, 60]} />
        <primitive object={cloudMaterial} attach="material" />
      </mesh>}
      <Suspense fallback={null}>
        <TerrainFromTextures revealProgress={revealProgress} onHeightSamplerReady={onHeightSamplerReady} />
      </Suspense>
      <group>
        {regionGlowMeshes.map((mesh, index) => <primitive key={`region-glow-${index}`} object={mesh} />)}
        {coastLines.map((line, index) => <primitive key={`coast-${index}`} object={line} />)}
        {regionLines.map((line, index) => <primitive key={`region-boundary-${index}`} object={line} />)}
        {activeRegionLines.map((line, index) => <primitive key={`region-highlight-${index}`} object={line} />)}
        {lakes.map((lake) => <group key={lake.id}>
          <mesh geometry={lake.geometry}><meshStandardMaterial color={lake.color} emissive={lake.id === 'tuz' ? '#645438' : '#153b3b'} emissiveIntensity={lake.id === 'tuz' ? 0.12 : 0.1} roughness={0.34} metalness={0.14} /></mesh>
          <Line points={lake.shoreline} color={lake.id === 'tuz' ? '#e0d1a8' : '#9dc1b8'} lineWidth={1.25} transparent opacity={0.68} />
        </group>)}
        {rivers.map((river) => <Line key={river.id} points={river.points} color="#8bb7b2" lineWidth={1.35} transparent opacity={0.72} />)}
        {ambient.particles && <points geometry={particles} material={particleMaterial} frustumCulled={false} />}
      </group>

      <Html fullscreen portal={overlayTarget} zIndexRange={[80, 10]} style={{ pointerEvents: 'none' }}>
        <div className="map-entity-overlay">
          {regions.map((region, index) => <div key={region.id} className="map-overlay-anchor" ref={(element) => {
            const key = `region-${region.id}`;
            if (element) overlayElements.current.set(key, element); else overlayElements.current.delete(key);
          }}>
            <button className={`map-crest ${activeRegion === region.id ? 'is-active' : ''} ${introReveal ? 'intro-enter' : ''}`} style={{ '--crest-color': region.color, '--intro-delay': `${index * 125}ms` } as CSSProperties} onPointerEnter={() => setHoveredRegion(region.id)} onPointerLeave={() => setHoveredRegion(null)} onFocus={() => setHoveredRegion(region.id)} onBlur={() => setHoveredRegion(null)} onClick={() => onSelectRegion(region.id)} aria-label={`Bölgeye odaklan: ${region.name}`} title={region.subtitle}>
              <span className="crest-sigil" aria-hidden="true">{['✦', '⌘', '☼', '◇', '〰', '✣', '◉'][index]}</span>
              <span className="crest-caption">{region.shortName}</span>
            </button>
          </div>)}
          {pins.map((pin, index) => <div key={`${activeRegion}:${pin.key}`} className="map-overlay-anchor" ref={(element) => {
            const key = `pin-${pin.key}`;
            if (element) overlayElements.current.set(key, element); else overlayElements.current.delete(key);
          }}>
            <RecordPin pin={pin} staggerIndex={index} animateIn selectedRecordId={selectedRecordId} discoveredIds={discoveredIds} matchingRecordIds={matchingRecordIds} motifSelected={motifFilter !== null} onSelectRecord={onSelectRecord} />
          </div>)}
        </div>
      </Html>

      {leyLineGeometry && <lineSegments geometry={leyLineGeometry}><lineBasicMaterial color="#d0b372" transparent opacity={0.54} /></lineSegments>}
      <FocusRig focusKey={focusKey} activeRegion={activeRegion} selectedRecord={selectedRecord} reducedMotion={reducedMotion} heightAtGeo={heightAtGeo} />
    </>
  );
}

interface ErrorBoundaryState { hasError: boolean }

export class WebGLErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState { return { hasError: true }; }
  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('3D harita görünümü hatası:', error, info.componentStack);
  }
  override render() {
    if (this.state.hasError) return <div className="map-fallback"><span className="fallback-mark">✦</span><strong>Harita görünümü açılamadı</strong><p>Kayıt defteri ve bölge listesi kullanıma açık.</p></div>;
    return this.props.children;
  }
}

export function AtlasMap(props: AtlasMapProps) {
  const reducedMotion = useReducedMotion() ?? false;
  const overlayTarget = useRef<HTMLDivElement>(null!);
  return (
    <WebGLErrorBoundary>
      <>
        <div ref={overlayTarget} className="map-html-target" />
        <Canvas className="atlas-canvas" fallback={<div className="map-fallback"><span className="fallback-mark">✦</span><strong>3D görünüm kullanılamıyor</strong><p>Harita görünümü kullanılamıyor.</p></div>} frameloop={props.enabled ? (reducedMotion ? 'demand' : 'always') : 'demand'} dpr={[1, 1.5]} camera={{ position: [0, 0, 21], fov: 34, near: 0.1, far: 100 }} gl={{ antialias: true, alpha: false, powerPreference: 'high-performance' }}>
          <ReliefMap {...props} reducedMotion={reducedMotion} overlayTarget={overlayTarget} />
        </Canvas>
      </>
    </WebGLErrorBoundary>
  );
}
