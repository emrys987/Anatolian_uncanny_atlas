import { MapControls } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useReducedMotion } from 'framer-motion';
import { Lock } from 'lucide-react';
import { Component, Suspense, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ErrorInfo, type ReactNode } from 'react';
import * as THREE from 'three';
import type { MapControls as MapControlsImpl } from 'three-stdlib';
import type { FolklorRecord, RegionId } from '../types/folklore';
import type { MapPin } from '../types/map-pin';
import { regions } from '../data/regions';
import regionalGeo from '../data/geo/regions.geo.json';
import { TERRAIN_VERTEX_COUNT, terrainHeightAt } from '../map/buildTurkeyGeometry';
import { CLOUD_SHADOW_LAYER_Z, createAmbientParticleGeometry, createLandBorderFogTexture, createRegionalFogTexture, getAmbientLayerState, getFogAnimationTime, GLOBAL_TERRAIN_FOG_STRENGTH, LAND_BORDER_FOG_LAYER_Z, LAND_BORDER_FOG_PROFILE, REGIONAL_FOG_PROFILE, SEA_PLANE_Z } from '../map/mapAmbience';
import { toGeo, toWorld } from '../map/projection';
import { fitRegionBounds, getMapCameraBounds, getRegionFocusDistance, getRegionFocusProfile, getRegionFocusTarget } from '../map/camera-bounds';
import { buildMapPins, getPinFanoutOffsets, isMapPinUnlocked } from '../map/entity-pins';
import { getSurfaceAnchorHeight } from '../map/world-anchors';
import { findMotifRecords } from '../map/motif-links';
import { TerrainFromTextures } from '../map/TerrainFromTextures';
import { RegionDetailLayer } from '../map/region-detail/RegionDetailLayer';
import { MapContextLayer } from '../map/MapContextLayer';
import { isRegionDetailEnabled } from '../map/region-detail/region-detail-config';
import { terrainGrid, type TerrainHeightSampler } from '../map/terrain-sampler';
import { loadCoastDistanceTexture } from '../map/coast-distance';
import { CAMERA_MIN_DISTANCE, CAMERA_TWEEN_SECONDS, clampCameraDistance, clampCameraTarget, easeInOutCubic, get3DTransitionProgress, getCameraPosition, getReliefLightingProgress, OVERVIEW_RELIEF_FLOOR, zoomCameraPoseAroundPoint, type CameraPose, type CameraTarget } from '../map/camera-rig';
import { getAnchorScreenPoint } from '../map/pin-projection';
import { isTerrainDebugEnabled } from '../map/terrain-debug';
import { getP95FrameTimeMs, shouldLowerTerrainDpr, TERRAIN_MAX_DPR, TERRAIN_SLOW_FRAME_MS } from '../map/terrain-performance';
import { RELIEF_MAX } from '../map/terrain-height';

interface AtlasMapProps {
  records: readonly FolklorRecord[];
  activeRegion: RegionId | null;
  selectedRecordId: string | null;
  motifFilter: string | null;
  enabled: boolean;
  introReveal: boolean;
  onSelectRegion: (region: RegionId) => void;
  onSelectPin?: (pin: MapPin) => void;
  onReady: () => void;
  onMapUnavailable?: () => void;
}

function getCoastTextureUvTransform() {
  const planeWidth = 80;
  const planeHeight = 60;
  const scale = new THREE.Vector2(planeWidth / terrainGrid.plane.width, planeHeight / terrainGrid.plane.height);
  const offset = new THREE.Vector2(
    (planeWidth / 2 - terrainGrid.plane.centerX) / terrainGrid.plane.width + 0.5 - scale.x / 2,
    (planeHeight / 2 - terrainGrid.plane.centerY) / terrainGrid.plane.height + 0.5 - scale.y / 2,
  );
  return { scale, offset };
}

function createLandFallbackCoastTexture() {
  const texture = new THREE.DataTexture(new Uint8Array([0, 255]), 1, 1, THREE.RGFormat, THREE.UnsignedByteType);
  texture.minFilter = THREE.NearestFilter;
  texture.magFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

export function createWaterMaterial(coastTexture: THREE.DataTexture) {
  const planeWidth = 80;
  const planeHeight = 60;
  const { scale: coastUvScale, offset: coastUvOffset } = getCoastTextureUvTransform();
  const horizonRadius = Math.hypot(terrainGrid.plane.width / (2 * planeWidth), terrainGrid.plane.height / (2 * planeHeight));
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 }, uCoast: { value: coastTexture },
      uBg: { value: new THREE.Color('#091619') }, uDeep: { value: new THREE.Color('#0b1a1d') },
      uShelf: { value: new THREE.Color('#213131') }, uLine: { value: new THREE.Color('#718a7f') },
      uCoastUvScale: { value: coastUvScale }, uCoastUvOffset: { value: coastUvOffset }, uHorizonRadius: { value: horizonRadius },
      uCoastDistanceRange: { value: 8 },
    },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      varying vec2 vUv; uniform float uTime; uniform sampler2D uCoast;
      uniform vec3 uBg; uniform vec3 uDeep; uniform vec3 uShelf; uniform vec3 uLine;
      uniform vec2 uCoastUvScale; uniform vec2 uCoastUvOffset; uniform float uHorizonRadius; uniform float uCoastDistanceRange;
      float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(hash(i),hash(i+vec2(1.0,0.0)),f.x),mix(hash(i+vec2(0.0,1.0)),hash(i+vec2(1.0)),f.x),f.y); }
      float fbm(vec2 p){ float value=0.0; float amplitude=0.5; for(int octave=0;octave<3;octave++){ value+=noise(p)*amplitude; p*=2.0; amplitude*=0.5; } return value; }
      void main(){
        vec2 coastUv=(vUv-0.5)*uCoastUvScale+uCoastUvOffset;
        vec4 coast=texture2D(uCoast,coastUv);
        float land=smoothstep(0.35,0.65,coast.g);
        float sea=1.0-land;
        float signedDistance=(coast.b*2.0-1.0)*uCoastDistanceRange;
        float offshoreDistance=max(0.0,-signedDistance);
        float jitter=(fbm(vUv*34.0)-0.5)*0.24;
        float bathymetry=fract(offshoreDistance*0.72+jitter);
        float line=smoothstep(0.93,1.0,bathymetry)*sea*(1.0-smoothstep(4.5,7.5,offshoreDistance));
        float major=smoothstep(0.96,1.0,fract(offshoreDistance*0.22+jitter*0.25))*sea*(1.0-smoothstep(5.0,8.0,offshoreDistance));
        line=max(line*0.5,major*0.72);
        float shelf=(1.0-smoothstep(0.2,5.5,offshoreDistance))*sea;
        vec3 color=mix(uDeep,uShelf,shelf);
        float breath=0.5+0.5*sin(uTime*0.05);
        color*=0.96+0.06*breath*fbm(vUv*3.2);
        color+=uLine*line*0.14;
        color*=1.0+(fbm(vUv*220.0)-0.5)*0.05;
        float r=length(vUv-0.5);
        color=mix(color,uBg,smoothstep(uHorizonRadius*0.72,uHorizonRadius,r));
        gl_FragColor=vec4(color,1.0);
      }`,
    depthWrite: false,
  });
}

export function createCloudShadowMaterial() {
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
      attribute float aKind; attribute float aSeed; attribute float aTerrainHeight; attribute float aSurfaceOffset;
      uniform float uTime; varying vec3 vColor; varying float vAlpha;
      void main(){
        vec3 p=position;
        float drift=uTime*0.18+aSeed;
        p.z=aTerrainHeight+aSurfaceOffset+sin(drift*0.65)*0.06;
        p.x+=sin(drift)*0.035; p.y+=cos(drift*0.83)*0.035;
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

export function createLandBorderFogMaterial() {
  const mask = createLandBorderFogTexture();
  const regionalMask = createRegionalFogTexture();
  const fallbackCoastTexture = createLandFallbackCoastTexture();
  const { scale: coastUvScale, offset: coastUvOffset } = getCoastTextureUvTransform();
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uBorderFogMask: { value: mask },
      uRegionalFogMask: { value: regionalMask },
      uCoast: { value: fallbackCoastTexture },
      uCoastUvScale: { value: coastUvScale },
      uCoastUvOffset: { value: coastUvOffset },
      uCoreFogStrength: { value: LAND_BORDER_FOG_PROFILE.coreStrength },
      uMiddleFogStrength: { value: LAND_BORDER_FOG_PROFILE.middleStrength },
      uOuterFogStrength: { value: LAND_BORDER_FOG_PROFILE.outerStrength },
      uEasternFogStrength: { value: REGIONAL_FOG_PROFILE.easternStrength },
      uCoastalFogStrength: { value: REGIONAL_FOG_PROFILE.coastalStrength },
      uFocusProgress: { value: 0 },
      uFogColor: { value: new THREE.Color('#737a69') },
      uCoastalFogColor: { value: new THREE.Color('#647977') },
    },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; vec4 world=modelMatrix*vec4(position,1.0); gl_Position=projectionMatrix*viewMatrix*world; }',
    fragmentShader: `
      varying vec2 vUv; uniform float uTime; uniform float uCoreFogStrength; uniform float uMiddleFogStrength; uniform float uOuterFogStrength; uniform float uEasternFogStrength; uniform float uCoastalFogStrength; uniform float uFocusProgress;
      uniform sampler2D uBorderFogMask; uniform sampler2D uRegionalFogMask; uniform sampler2D uCoast;
      uniform vec2 uCoastUvScale; uniform vec2 uCoastUvOffset; uniform vec3 uFogColor; uniform vec3 uCoastalFogColor;
      float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(hash(i),hash(i+vec2(1.0,0.0)),f.x),mix(hash(i+vec2(0.0,1.0)),hash(i+vec2(1.0)),f.x),f.y); }
      void main(){
        vec3 borderFogBands=texture2D(uBorderFogMask,vUv).rgb;
        vec4 regionalFog=texture2D(uRegionalFogMask,vUv);
        vec2 broadDrift=vUv*vec2(24.0,18.0)+vec2(uTime*0.055,-uTime*0.041);
        vec2 middleDrift=vUv*vec2(58.0,44.0)+vec2(-uTime*0.037,uTime*0.031);
        vec2 fineDrift=vUv*vec2(148.0,116.0)+vec2(uTime*0.12,-uTime*0.087);
        float broadCloud=noise(broadDrift);
        float middleCloud=noise(middleDrift+5.0);
        float filaments=noise(fineDrift+vec2(2.0,-uTime*0.013));
        float cloud=broadCloud*0.66+middleCloud*0.34;
        float wisps=smoothstep(0.25,0.84,cloud*0.76+filaments*0.24);
        vec2 coastUv=(vUv-0.5)*uCoastUvScale+uCoastUvOffset;
        vec2 coastState=texture2D(uCoast,coastUv).rg;
        float land=smoothstep(0.35,0.65,coastState.g);
        float sea=1.0-land;
        float nearShore=1.0-smoothstep(0.008,0.075,coastState.r);
        float seaCloud=noise(vUv*vec2(12.0,9.0)+vec2(-uTime*0.026,uTime*0.019)+vec2(11.0,-5.0))+
          noise(vUv*vec2(28.0,21.0)+vec2(uTime*0.044,-uTime*0.033)+vec2(4.0,7.0))*0.38;
        float seaWisps=smoothstep(0.34,0.82,seaCloud*0.76+filaments*0.24);
        vec3 outsideBorderBands=borderFogBands;
        float outside=1.0-land;
        float coreAlpha=outsideBorderBands.r*outside*wisps*uCoreFogStrength;
        float middleAlpha=outsideBorderBands.g*outside*wisps*uMiddleFogStrength;
        float outerAlpha=outsideBorderBands.b*outside*wisps*uOuterFogStrength;
        float baseAlpha=coreAlpha+middleAlpha*(1.0-coreAlpha)+outerAlpha*(1.0-coreAlpha)*(1.0-middleAlpha);
        float easternAlpha=regionalFog.r*outside*wisps*uEasternFogStrength;
        float seaMask=max(regionalFog.g,regionalFog.b)*sea;
        float seaAlpha=seaMask*seaWisps*uCoastalFogStrength*mix(0.56,1.0,nearShore);
        float regionalAlpha=easternAlpha+seaAlpha*(1.0-easternAlpha);
        float focusFogVisibility=mix(1.0, 0.10, clamp(uFocusProgress, 0.0, 1.0));
        float alpha=(baseAlpha+regionalAlpha*(1.0-baseAlpha))*focusFogVisibility;
        vec3 regionalColor=(uFogColor*easternAlpha+uCoastalFogColor*seaAlpha*(1.0-easternAlpha))/max(regionalAlpha,0.0001);
        vec3 color=(uFogColor*baseAlpha+regionalColor*regionalAlpha*(1.0-baseAlpha))/max(alpha,0.0001);
        gl_FragColor=vec4(color,alpha);
      }`,
    transparent: true,
    depthWrite: false,
    depthTest: false,
  });
  return { material, mask, regionalMask, fallbackCoastTexture };
}

function FocusRig({ focusKey, activeRegion, selectedRecord, pinFocusPoints, reducedMotion, heightAtGeo, reliefLighting, regionFocusProgress, controlsRef }: {
  focusKey: string;
  activeRegion: RegionId | null;
  selectedRecord?: FolklorRecord;
  pinFocusPoints: readonly [number, number][];
  reducedMotion: boolean;
  heightAtGeo: (lat: number, lng: number) => number;
  reliefLighting: { value: number };
  regionFocusProgress: { value: number };
  controlsRef: { current: MapControlsImpl | null };
}) {
  const { camera, gl, invalidate, size } = useThree();
  const controls = controlsRef;
  const focusProfile = getRegionFocusProfile(activeRegion);
  const initialized = useRef(false);
  const movement = useRef<{ fromTarget: THREE.Vector3; toTarget: THREE.Vector3; fromDistance: number; toDistance: number; fromTilt: number; toTilt: number; elapsed: number } | null>(null);
  const transitionGeneration = useRef(0);
  const aspect = Math.max(0.5, size.width / Math.max(1, size.height));
  const tiltDegrees = activeRegion ? focusProfile.tiltDegrees : 0;
  const minimumDistance = activeRegion ? focusProfile.minDistance : CAMERA_MIN_DISTANCE;
  const cameraBounds = getMapCameraBounds(aspect, terrainGrid.plane.width, terrainGrid.plane.height, tiltDegrees);
  const maxDistance = Math.max(cameraBounds.maxDistance, cameraBounds.overviewDistance * 1.08);
  const targetBounds = useMemo(() => ({
    minX: terrainGrid.plane.centerX - terrainGrid.plane.width / 2,
    maxX: terrainGrid.plane.centerX + terrainGrid.plane.width / 2,
    minY: terrainGrid.plane.centerY - terrainGrid.plane.height / 2,
    maxY: terrainGrid.plane.centerY + terrainGrid.plane.height / 2,
  }), []);
  const focusedFeature = activeRegion ? regionalGeo.features.find((feature) => feature.properties.id === activeRegion) : null;
  const focusedCoordinates = useMemo(() => {
    if (!focusedFeature) return [] as [number, number][];
    const result: [number, number][] = [];
    const visit = (value: unknown) => {
      if (!Array.isArray(value)) return;
      if (typeof value[0] === 'number' && typeof value[1] === 'number') {
        const [x, y] = toWorld(value[1], value[0]); result.push([x, y]); return;
      }
      value.forEach(visit);
    };
    visit(focusedFeature.geometry.coordinates);
    return result;
  }, [focusedFeature]);
  const regionFit = useMemo(() => activeRegion ? fitRegionBounds(focusedCoordinates, aspect, undefined, tiltDegrees) : null, [activeRegion, aspect, focusedCoordinates, tiltDegrees]);
  const akdenizPinFit = useMemo(() => activeRegion === 'akdeniz' && !selectedRecord && pinFocusPoints.length > 0
    ? fitRegionBounds(pinFocusPoints, aspect, undefined, tiltDegrees)
    : null, [activeRegion, aspect, pinFocusPoints, selectedRecord, tiltDegrees]);

  useEffect(() => {
    const targetGeo = selectedRecord?.geo ?? regions.find((region) => region.id === activeRegion)?.mapPosition ?? { lat: 39, lng: 35.8 };
    const fallbackTargetPoint: [number, number] = regionFit
      ? [regionFit.centerX, regionFit.centerY]
      : [terrainGrid.plane.centerX, terrainGrid.plane.centerY];
    const targetPoint = selectedRecord
      ? toWorld(targetGeo.lat, targetGeo.lng)
      : getRegionFocusTarget(activeRegion, pinFocusPoints, fallbackTargetPoint);
    const [targetLatitude, targetLongitude] = toGeo(targetPoint[0], targetPoint[1]);
    const targetHeight = heightAtGeo(targetLatitude, targetLongitude);
    const destinationCoordinates = clampCameraTarget([targetPoint[0], targetPoint[1], targetHeight], targetBounds);
    const destinationTarget = new THREE.Vector3(...destinationCoordinates);
    const focusDistance = regionFit
      ? getRegionFocusDistance(regionFit.distance, minimumDistance, focusProfile.distanceScale)
      : cameraBounds.overviewDistance * 1.08;
    const distance = selectedRecord
      ? Math.max(minimumDistance, (regionFit?.distance ?? 8.5) * 0.62)
      : regionFit
        ? Math.max(focusDistance, akdenizPinFit?.distance ?? 0)
        : focusDistance;
    const boundedDistance = clampCameraDistance(distance, minimumDistance, maxDistance);
    const control = controls.current;
    const setPose = (target: THREE.Vector3, nextDistance: number, nextTilt: number) => {
      const [x, y, z] = getCameraPosition({ target: [target.x, target.y, target.z], distance: nextDistance, tiltDegrees: nextTilt });
      camera.position.set(x, y, z);
      camera.lookAt(target);
    };

    transitionGeneration.current += 1;
    const generation = transitionGeneration.current;
    if (!control) return;
    if (!initialized.current || reducedMotion) {
      movement.current = null;
      control.enabled = false;
      control.enableDamping = false;
      control.target.copy(destinationTarget);
      setPose(destinationTarget, boundedDistance, tiltDegrees);
      reliefLighting.value = getReliefLightingProgress(tiltDegrees);
      regionFocusProgress.value = get3DTransitionProgress(tiltDegrees);
      control.update();
      control.enableDamping = true;
      control.enabled = true;
      initialized.current = true;
      invalidate();
      return;
    }

    control.enabled = false;
    control.enableDamping = false;
    const currentTarget = control.target;
    const currentDistance = clampCameraDistance(camera.position.distanceTo(currentTarget), minimumDistance, maxDistance);
    const verticalOffset = camera.position.z - currentTarget.z;
    const currentTilt = currentDistance > 0
      ? (Math.acos(THREE.MathUtils.clamp(verticalOffset / currentDistance, -1, 1)) * 180) / Math.PI
      : 0;
    movement.current = {
      fromTarget: currentTarget.clone(),
      toTarget: destinationTarget,
      fromDistance: currentDistance,
      toDistance: boundedDistance,
      fromTilt: currentTilt,
      toTilt: tiltDegrees,
      elapsed: 0,
    };
    invalidate();

    return () => {
      if (transitionGeneration.current === generation) transitionGeneration.current += 1;
    };
  }, [camera, focusKey, activeRegion, selectedRecord, pinFocusPoints, reducedMotion, heightAtGeo, invalidate, cameraBounds.overviewDistance, maxDistance, minimumDistance, regionFit, akdenizPinFit, targetBounds, reliefLighting, regionFocusProgress, tiltDegrees, focusProfile.distanceScale]);

  useEffect(() => {
    const element = gl.domElement;
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const ground = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    const hit = new THREE.Vector3();
    const rayPoint = new THREE.Vector3();
    const panCorrection = new THREE.Vector3();
    const xPadding = (targetBounds.maxX - targetBounds.minX) * 0.08;
    const yPadding = (targetBounds.maxY - targetBounds.minY) * 0.08;
    const minX = targetBounds.minX - xPadding;
    const maxX = targetBounds.maxX + xPadding;
    const minY = targetBounds.minY - yPadding;
    const maxY = targetBounds.maxY + yPadding;
    const onControlsChange = () => {
      const control = controls.current;
      if (!control) return;
      const x = THREE.MathUtils.clamp(control.target.x, minX, maxX);
      const y = THREE.MathUtils.clamp(control.target.y, minY, maxY);
      panCorrection.set(x - control.target.x, y - control.target.y, 0);
      if (panCorrection.lengthSq() < 1e-12) return;
      control.target.x = x;
      control.target.y = y;
      camera.position.add(panCorrection);
      camera.lookAt(control.target);
      invalidate();
    };
    const attachedControls = controls.current;
    attachedControls?.addEventListener('change', onControlsChange);
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const control = controls.current;
      if (!control?.enabled || movement.current) return;
      const rect = element.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(pointer, camera);
      if (!raycaster.ray.intersectPlane(ground, hit)) return;
      const direction = raycaster.ray.direction;
      for (let iteration = 0; iteration < 3; iteration += 1) {
        const [latitude, longitude] = toGeo(hit.x, hit.y);
        hit.z = heightAtGeo(latitude, longitude);
        if (Math.abs(direction.z) < 1e-5) break;
        const rayDistance = (hit.z - raycaster.ray.origin.z) / direction.z;
        rayPoint.copy(raycaster.ray.at(rayDistance, rayPoint));
        hit.copy(rayPoint);
      }

      const target = control.target;
      const distance = camera.position.distanceTo(target);
      const offsetZ = camera.position.z - target.z;
      const pose: CameraPose = {
        target: [target.x, target.y, target.z],
        distance,
        tiltDegrees: distance > 0 ? (Math.acos(THREE.MathUtils.clamp(offsetZ / distance, -1, 1)) * 180) / Math.PI : 0,
      };
      const zoomed = zoomCameraPoseAroundPoint(pose, [hit.x, hit.y, hit.z] as CameraTarget, event.deltaY, minimumDistance, maxDistance);
      const clampedTarget = clampCameraTarget(zoomed.target, targetBounds);
      const nextPose: CameraPose = { ...zoomed, target: clampedTarget };
      const [x, y, z] = getCameraPosition(nextPose);
      target.set(...clampedTarget);
      camera.position.set(x, y, z);
      camera.lookAt(target);
      invalidate();
    };

    element.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      element.removeEventListener('wheel', onWheel);
      attachedControls?.removeEventListener('change', onControlsChange);
    };
  }, [camera, gl, heightAtGeo, invalidate, maxDistance, minimumDistance, targetBounds]);

  useFrame((_, delta) => {
    const motion = movement.current;
    if (motion && controls.current) {
      motion.elapsed += delta;
      const progress = Math.min(1, motion.elapsed / CAMERA_TWEEN_SECONDS);
      const eased = easeInOutCubic(progress);
      const movingTarget = controls.current.target;
      movingTarget.set(
        motion.fromTarget.x + (motion.toTarget.x - motion.fromTarget.x) * eased,
        motion.fromTarget.y + (motion.toTarget.y - motion.fromTarget.y) * eased,
        motion.fromTarget.z + (motion.toTarget.z - motion.fromTarget.z) * eased,
      );
      const distance = Math.exp(Math.log(motion.fromDistance) + (Math.log(motion.toDistance) - Math.log(motion.fromDistance)) * eased);
      const tilt = motion.fromTilt + (motion.toTilt - motion.fromTilt) * eased;
      reliefLighting.value = getReliefLightingProgress(tilt);
      regionFocusProgress.value = get3DTransitionProgress(tilt);
      const angle = (tilt * Math.PI) / 180;
      camera.position.set(
        movingTarget.x,
        movingTarget.y - distance * Math.sin(angle),
        movingTarget.z + distance * Math.cos(angle),
      );
      camera.lookAt(movingTarget);
      if (progress === 1) {
        const finalTarget = motion.toTarget;
        const finalDistance = motion.toDistance;
        const finalTilt = motion.toTilt;
        const generation = transitionGeneration.current;
        movement.current = null;
        requestAnimationFrame(() => {
          if (generation !== transitionGeneration.current) return;
          const control = controls.current;
          if (!control) return;
          control.target.copy(finalTarget);
          const [finalX, finalY, finalZ] = getCameraPosition({ target: [finalTarget.x, finalTarget.y, finalTarget.z], distance: finalDistance, tiltDegrees: finalTilt });
          camera.position.set(finalX, finalY, finalZ);
          camera.lookAt(finalTarget);
          control.enableDamping = false;
          control.update();
          control.enableDamping = true;
          control.enabled = true;
          invalidate();
        });
      } else {
        invalidate();
      }
    }
  });

  return <MapControls ref={controls} makeDefault enableRotate={false} enableDamping dampingFactor={0.09} enablePan enableZoom={false} minDistance={minimumDistance} maxDistance={maxDistance} screenSpacePanning />;
}

interface PositionedMapPin extends MapPin {
  position: [number, number];
  origin: [number, number];
  latitude: number;
  longitude: number;
}

export function buildPins(records: readonly FolklorRecord[], activeRegion: RegionId | null): PositionedMapPin[] {
  if (!activeRegion) return [];
  const pins = buildMapPins(records).filter((pin) => pin.region === activeRegion);
  const fanoutOffsets = getPinFanoutOffsets(pins);
  return pins.map((pin) => {
    const origin = toWorld(pin.anchor.lat, pin.anchor.lng);
    const fanout = fanoutOffsets.get(pin.id) ?? { x: 0, y: 0 };
    const position: [number, number] = [origin[0] + fanout.x, origin[1] + fanout.y];
    const [latitude, longitude] = toGeo(position[0], position[1]);
    return {
      ...pin,
      origin,
      position,
      latitude,
      longitude,
    };
  });
}

function PinEmblem() {
  return (
    <svg
      aria-hidden="true"
      className="record-pin__emblem"
      data-pin-emblem="true"
      viewBox="0 0 72 100"
    >
      <path
        className="record-pin__emblem-outer"
        d="M36 2 C36 26 39 34 43 39 C50 45 61 48 70 50 C61 52 50 55 43 61 C39 66 36 74 36 98 C36 74 33 66 29 61 C22 55 11 52 2 50 C11 48 22 45 29 39 C33 34 36 26 36 2Z"
      />
      <path
        className="record-pin__emblem-inner"
        d="M36 15 C36 29 38 39 41 43 C46 46 55 49 60 50 C55 51 46 54 41 57 C38 61 36 68 36 85 C36 68 34 61 31 57 C26 54 17 51 12 50 C17 49 26 46 31 43 C34 39 36 29 36 15Z"
      />
      <path className="record-pin__emblem-glint" d="m36 40 6 10-6 10-6-10 6-10Z" />
    </svg>
  );
}

export function RecordPin({ pin, staggerIndex, animateIn, selectedRecordId, matchingRecordIds, motifSelected, onSelectPin }: {
  pin: MapPin;
  staggerIndex: number;
  animateIn: boolean;
  selectedRecordId: string | null;
  matchingRecordIds: ReadonlySet<string>;
  motifSelected: boolean;
  onSelectPin?: (pin: MapPin) => void;
}) {
  const firstRecord = pin.records[0];
  if (!firstRecord) return null;
  const isSelected = pin.records.some((record) => record.id === selectedRecordId);
  const isLowConfidence = pin.records.every((record) => record.lowConfidence || record.confidence === 'Düşük');
  const isMotifMatch = pin.records.some((record) => matchingRecordIds.has(record.id));
  const isLocked = !isMapPinUnlocked(pin.id);
  const canSelectPin = !isLocked && onSelectPin !== undefined;
  const accessibleNames = pin.name;
  const stagger = `${Math.min(staggerIndex, 32) * 28}ms`;

  return (
      <div className="record-pin-wrap">
        <button
          type="button"
          className={`record-pin ${onSelectPin ? '' : 'is-pending'} ${isLocked ? 'is-locked' : ''} ${pin.records.length > 1 ? 'is-cluster' : ''} ${isSelected ? 'is-selected' : ''} ${isLowConfidence ? 'is-low-confidence' : ''} ${motifSelected ? (isMotifMatch ? 'is-motif-match' : 'is-motif-muted') : ''} ${animateIn ? 'intro-enter' : ''}`}
          style={{ '--intro-delay': stagger } as CSSProperties}
          onClick={canSelectPin ? () => onSelectPin(pin) : undefined}
          aria-disabled={canSelectPin ? undefined : 'true'}
          aria-label={`${isLocked ? 'Kilitli hikâye pini' : 'Hikâye pini'}: ${accessibleNames}`}
          data-record-id={pin.id}
          data-motif-match={motifSelected ? isMotifMatch : undefined}
          title={accessibleNames}
        >
          <PinEmblem />
          {isLocked && <Lock className="record-pin__lock" data-pin-lock="true" size={11} strokeWidth={2} aria-hidden="true" />}
        </button>
        <div className="pin-rollover" role="tooltip">
          <strong>{pin.name}</strong>
          <small>{firstRecord.geo.label}</small>
        </div>
      </div>
  );
}

interface MapOverlayAnchor {
  key: string;
  position: [number, number, number];
  zIndex: number;
  content: ReactNode;
}

function PinLayer({ anchors, overlayTarget, anchorElements }: {
  anchors: readonly MapOverlayAnchor[];
  overlayTarget: { current: HTMLDivElement };
  anchorElements: ReadonlyMap<string, HTMLDivElement>;
}) {
  const { camera } = useThree();
  const projected = useMemo(() => new THREE.Vector3(), []);
  const screenPoint = useMemo(() => ({ x: 0, y: 0, visible: false }), []);
  const cameraCache = useRef({
    anchors: null as readonly MapOverlayAnchor[] | null,
    x: Number.NaN, y: Number.NaN, z: Number.NaN,
    qx: Number.NaN, qy: Number.NaN, qz: Number.NaN, qw: Number.NaN,
    width: -1, height: -1,
  });

  useFrame(() => {
    const element = overlayTarget.current;
    const width = element.clientWidth;
    const height = element.clientHeight;
    if (width <= 0 || height <= 0) return;
    const { position, quaternion } = camera;
    const cache = cameraCache.current;
    if (cache.anchors === anchors
      && cache.x === position.x && cache.y === position.y && cache.z === position.z
      && cache.qx === quaternion.x && cache.qy === quaternion.y && cache.qz === quaternion.z && cache.qw === quaternion.w
      && cache.width === width && cache.height === height) return;
    cache.anchors = anchors;
    cache.x = position.x; cache.y = position.y; cache.z = position.z;
    cache.qx = quaternion.x; cache.qy = quaternion.y; cache.qz = quaternion.z; cache.qw = quaternion.w;
    cache.width = width; cache.height = height;

    for (let index = 0; index < anchors.length; index += 1) {
      const anchor = anchors[index];
      if (!anchor) continue;
      const marker = anchorElements.get(anchor.key);
      if (!marker) continue;
      projected.set(anchor.position[0], anchor.position[1], anchor.position[2]).project(camera);
      getAnchorScreenPoint(projected.x, projected.y, projected.z, width, height, screenPoint);
      marker.style.transform = `translate3d(${screenPoint.x}px,${screenPoint.y}px,0) translate(-50%,-50%)`;
      marker.style.zIndex = String(anchor.zIndex + Math.round((1 - projected.z) * 10));
      marker.style.visibility = screenPoint.visible ? 'visible' : 'hidden';
    }
  });

  return null;
}

function ReliefMap({ records, activeRegion, selectedRecordId, motifFilter, enabled, onSelectRegion, onSelectPin, onReady, reducedMotion, introReveal, overlayTarget, anchorElements, onAnchorsChange, debugEnabled, debugElement, regionDetailEnabled }: AtlasMapProps & { reducedMotion: boolean; overlayTarget: { current: HTMLDivElement }; anchorElements: ReadonlyMap<string, HTMLDivElement>; onAnchorsChange: (anchors: readonly MapOverlayAnchor[]) => void; debugEnabled: boolean; debugElement: { current: HTMLPreElement | null }; regionDetailEnabled: boolean }) {
  const { camera, gl, scene, invalidate, setDpr } = useThree();
  const controlsRef = useRef<MapControlsImpl>(null);
  const detailActive = regionDetailEnabled && activeRegion !== null;
  const focusProfile = getRegionFocusProfile(activeRegion);
  const [heightSampler, setHeightSampler] = useState<TerrainHeightSampler | null>(null);
  const reliefLighting = useRef({ value: OVERVIEW_RELIEF_FLOOR }).current;
  const regionFocusProgress = useRef({ value: 0 }).current;
  const maxCpuGpuError = useRef<number | null>(null);
  const readySent = useRef(false);
  const onHeightSamplerReady = useCallback((sampler: TerrainHeightSampler | null) => setHeightSampler(() => sampler), []);
  const onHeightParityMeasured = useCallback((error: number) => {
    maxCpuGpuError.current = error;
    invalidate();
  }, [invalidate]);
  useEffect(() => {
    if (!heightSampler || readySent.current) return;
    gl.compile(scene, camera);
    readySent.current = true;
    onReady();
  }, [heightSampler, gl, scene, camera, onReady]);
  const heightAtGeo = useCallback((lat: number, lng: number) => {
    if (heightSampler) return heightSampler(lat, lng);
    const [x, y] = toWorld(lat, lng);
    return terrainHeightAt(x, y);
  }, [heightSampler]);
  const particles = useMemo(() => createAmbientParticleGeometry(heightAtGeo), [heightAtGeo]);
  const ambient = getAmbientLayerState(reducedMotion);
  const [coastTexture, setCoastTexture] = useState<THREE.DataTexture | null>(null);
  useEffect(() => {
    let cancelled = false;
    let loadedTexture: THREE.DataTexture | null = null;
    void loadCoastDistanceTexture().then((texture) => {
      loadedTexture = texture;
      if (cancelled) texture.dispose();
      else setCoastTexture(texture);
    }).catch((error: unknown) => {
      if (!cancelled) console.error('Could not prepare the coast engraving texture.', error);
    });
    return () => {
      cancelled = true;
      loadedTexture?.dispose();
    };
  }, []);
  const waterMaterial = useMemo(() => coastTexture ? createWaterMaterial(coastTexture) : null, [coastTexture]);
  const cloudMaterial = useMemo(createCloudShadowMaterial, []);
  const particleMaterial = useMemo(createParticleMaterial, []);
  const landBorderFog = useMemo(createLandBorderFogMaterial, []);
  const landBorderFogMaterial = landBorderFog.material;
  useEffect(() => {
    landBorderFogMaterial.uniforms['uCoast']!.value = coastTexture ?? landBorderFog.fallbackCoastTexture;
  }, [coastTexture, landBorderFog.fallbackCoastTexture, landBorderFogMaterial]);
  useEffect(() => {
    if (!waterMaterial) return;
    const background = waterMaterial.uniforms['uBg']?.value;
    const deep = waterMaterial.uniforms['uDeep']?.value;
    const shelf = waterMaterial.uniforms['uShelf']?.value;
    if (background instanceof THREE.Color) background.set(focusProfile.sea.background);
    if (deep instanceof THREE.Color) deep.set(focusProfile.sea.deep);
    if (shelf instanceof THREE.Color) shelf.set(focusProfile.sea.shelf);
    invalidate();
  }, [focusProfile, invalidate, waterMaterial]);
  const [hoveredRegion, setHoveredRegion] = useState<string | null>(null);
  const pins = useMemo(() => buildPins(records, activeRegion), [records, activeRegion]);
  const pinFocusPoints = useMemo(() => pins.map((pin) => pin.position), [pins]);
  const matchingRecordIds = useMemo(() => new Set(findMotifRecords(records, motifFilter).map((record) => record.id)), [motifFilter, records]);
  const selectedRecord = records.find((record) => record.id === selectedRecordId);
  const focusKey = `${activeRegion ?? 'overview'}:${selectedRecordId ?? ''}`;
  const anchors = useMemo<MapOverlayAnchor[]>(() => {
    if (detailActive) return [];
    if (activeRegion === null) return regions.map((region, index) => {
      const [x, y] = toWorld(region.mapPosition.lat, region.mapPosition.lng);
      const height = heightAtGeo(region.mapPosition.lat, region.mapPosition.lng);
      return {
        key: `region-${region.id}`,
        position: [x, y, getSurfaceAnchorHeight(height, 0.31)],
        zIndex: 80,
        content: <button className={`map-crest ${introReveal ? 'intro-enter' : ''}`} data-region-id={region.id} style={{ '--crest-color': region.color, '--intro-delay': `${index * 125}ms` } as CSSProperties} onPointerEnter={() => setHoveredRegion(region.id)} onPointerLeave={() => setHoveredRegion(null)} onFocus={() => setHoveredRegion(region.id)} onBlur={() => setHoveredRegion(null)} onClick={() => onSelectRegion(region.id)} aria-label={`Bölgeye odaklan: ${region.name}`} title={region.subtitle}>
          <span className="crest-sigil" aria-hidden="true">{['✦', '⌘', '☼', '◇', '〰', '✣', '◉'][index]}</span>
          <span className="crest-caption">{region.shortName}</span>
        </button>,
      };
    });
    return pins.map((pin, index) => ({
      key: `pin-${activeRegion}-${pin.id}`,
      position: [pin.position[0], pin.position[1], getSurfaceAnchorHeight(heightAtGeo(pin.latitude, pin.longitude), 0.19)],
      zIndex: 90,
      content: <RecordPin pin={pin} staggerIndex={index} animateIn selectedRecordId={selectedRecordId} matchingRecordIds={matchingRecordIds} motifSelected={motifFilter !== null} onSelectPin={onSelectPin} />,
    }));
  }, [activeRegion, detailActive, heightAtGeo, introReveal, matchingRecordIds, motifFilter, onSelectPin, onSelectRegion, pins, selectedRecordId]);
  useEffect(() => {
    onAnchorsChange(anchors);
  }, [anchors, onAnchorsChange]);
  const fanoutGeometry = useMemo(() => {
    const fanoutPins = pins.filter((pin) => Math.hypot(pin.position[0] - pin.origin[0], pin.position[1] - pin.origin[1]) > 0.01);
    if (fanoutPins.length === 0) return null;
    const positions = new Float32Array(fanoutPins.length * 6);
    fanoutPins.forEach((pin, index) => {
      const [originLat, originLng] = toGeo(pin.origin[0], pin.origin[1]);
      const originHeight = getSurfaceAnchorHeight(heightAtGeo(originLat, originLng), 0.08);
      const destinationHeight = getSurfaceAnchorHeight(heightAtGeo(pin.latitude, pin.longitude), 0.08);
      const offset = index * 6;
      positions[offset] = pin.origin[0]; positions[offset + 1] = pin.origin[1]; positions[offset + 2] = originHeight;
      positions[offset + 3] = pin.position[0]; positions[offset + 4] = pin.position[1]; positions[offset + 5] = destinationHeight;
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return geometry;
  }, [heightAtGeo, pins]);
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

  useEffect(() => () => {
    particles.dispose(); waterMaterial?.dispose(); cloudMaterial.dispose(); particleMaterial.dispose(); landBorderFogMaterial.dispose(); landBorderFog.mask.dispose(); landBorderFog.regionalMask.dispose(); landBorderFog.fallbackCoastTexture.dispose(); leyLineGeometry?.dispose(); fanoutGeometry?.dispose();
  }, [particles, waterMaterial, cloudMaterial, particleMaterial, landBorderFog, landBorderFogMaterial, leyLineGeometry, fanoutGeometry]);

  const direction = useMemo(() => new THREE.Vector3(), []);
  const frameTimeBuckets = useMemo(() => new Uint16Array(100), []);
  const frameTimeRing = useMemo(() => new Uint8Array(120), []);
  const frameMetrics = useRef({ ringIndex: 0, frameCount: 0, reportElapsed: 0, slowElapsedMs: 0, dprChangeScheduled: false, dprChangeFrame: 0 });
  useEffect(() => () => {
    if (frameMetrics.current.dprChangeFrame) cancelAnimationFrame(frameMetrics.current.dprChangeFrame);
  }, []);

  useFrame((state, delta) => {
    const time = state.clock.elapsedTime;
    if (waterMaterial) waterMaterial.uniforms['uTime']!.value = ambient.water && !reducedMotion ? time : 0;
    if (ambient.cloudShadows) cloudMaterial.uniforms['uTime']!.value = time;
    if (ambient.particles) {
      particleMaterial.uniforms['uTime']!.value = time;
    }
    landBorderFogMaterial.uniforms['uTime']!.value = ambient.fog ? getFogAnimationTime(time, reducedMotion) : 0;
    landBorderFogMaterial.uniforms['uFocusProgress']!.value = regionFocusProgress.value;

    if (enabled && !detailActive && (debugEnabled || (!reducedMotion && (ambient.water || ambient.cloudShadows || ambient.particles)))) state.invalidate();

    const frame = frameMetrics.current;
    const frameMilliseconds = delta * 1000;
    if (frameMilliseconds > TERRAIN_SLOW_FRAME_MS) frame.slowElapsedMs += Math.min(frameMilliseconds, 100);
    else frame.slowElapsedMs = 0;
    if (!frame.dprChangeScheduled && shouldLowerTerrainDpr(gl.getPixelRatio(), frame.slowElapsedMs)) {
      frame.dprChangeScheduled = true;
      frame.dprChangeFrame = requestAnimationFrame(() => {
        frame.dprChangeFrame = 0;
        setDpr(1);
      });
    }

    if (!enabled || !debugEnabled || !debugElement.current) return;
    const bucket = Math.max(0, Math.min(frameTimeBuckets.length - 1, Math.floor(frameMilliseconds)));
    if (frame.frameCount === frameTimeRing.length) {
      const oldBucket = frameTimeRing[frame.ringIndex] ?? 0;
      frameTimeBuckets[oldBucket] = Math.max(0, (frameTimeBuckets[oldBucket] ?? 0) - 1);
    } else frame.frameCount += 1;
    frameTimeRing[frame.ringIndex] = bucket;
    frameTimeBuckets[bucket] = (frameTimeBuckets[bucket] ?? 0) + 1;
    frame.ringIndex = (frame.ringIndex + 1) % frameTimeRing.length;
    frame.reportElapsed += delta;
    if (frame.reportElapsed < 0.5) return;
    frame.reportElapsed = 0;
    const p95Ms = getP95FrameTimeMs(frameTimeBuckets, frame.frameCount);
    const p95Fps = p95Ms > 0 ? (1000 / p95Ms).toFixed(1) : '—';
    camera.getWorldDirection(direction);
    const tilt = (Math.acos(THREE.MathUtils.clamp(-direction.z, -1, 1)) * 180) / Math.PI;
    const control = controlsRef.current;
    const target = control?.target;
    const distance = target ? camera.position.distanceTo(target) : 0;
    const error = maxCpuGpuError.current;
    debugElement.current.textContent = [
      `TERRAIN · p95 FPS ${p95Fps} · ${p95Ms.toFixed(1)} ms`,
      `Çizim ${gl.info.render.calls} · tepe ${TERRAIN_VERTEX_COUNT.toLocaleString('tr-TR')} · DPR ${gl.getPixelRatio().toFixed(2)}`,
      `Eğim ${tilt.toFixed(1)}° · mesafe ${distance.toFixed(2)} · hedef ${target ? `${target.x.toFixed(2)}, ${target.y.toFixed(2)}, ${target.z.toFixed(2)}` : '—'}`,
      `CPU/GPU model max (10k) ${error === null ? 'yükleniyor' : error.toExponential(2)} · RELIEF_MAX ${RELIEF_MAX.toFixed(2)}`,
    ].join('\n');
  });

  return (
    <>
      <color attach="background" args={[focusProfile.sea.background]} />
      <ambientLight intensity={2.1} color="#c7d6c4" />
      <directionalLight position={[-5, 7, 11]} intensity={3.1} color="#d7bb7d" />
      <pointLight position={[5, -3, 5]} intensity={1.6} color="#317f7e" />
      {!detailActive && <>
        {waterMaterial && <mesh position={[0, 0, SEA_PLANE_Z]}>
          <planeGeometry args={[80, 60]} />
          <primitive object={waterMaterial} attach="material" />
        </mesh>}
        <Suspense fallback={null}><MapContextLayer /></Suspense>
        {ambient.cloudShadows && <mesh position={[0, 0, CLOUD_SHADOW_LAYER_Z]}>
          <planeGeometry args={[80, 60]} />
          <primitive object={cloudMaterial} attach="material" />
        </mesh>}
        <mesh position={[0, 0, LAND_BORDER_FOG_LAYER_Z]}>
          <planeGeometry args={[80, 60]} />
          <primitive object={landBorderFogMaterial} attach="material" />
        </mesh>
        <Suspense fallback={null}>
          <TerrainFromTextures
            globalFogStrength={GLOBAL_TERRAIN_FOG_STRENGTH}
            reducedMotion={reducedMotion}
            onHeightSamplerReady={onHeightSamplerReady}
            onSelectRegion={onSelectRegion}
            onHoverRegion={setHoveredRegion}
            activeRegion={activeRegion}
            hoveredRegion={hoveredRegion}
            coastTexture={coastTexture}
            reliefLighting={reliefLighting}
            regionFocusProgress={regionFocusProgress}
            focusSkirtColor={focusProfile.skirtColor}
            debugHeightParity={debugEnabled}
            onHeightParityMeasured={onHeightParityMeasured}
          />
        </Suspense>
        {ambient.particles && <points geometry={particles} material={particleMaterial} frustumCulled={false} />}
        {leyLineGeometry && <lineSegments geometry={leyLineGeometry}><lineBasicMaterial color="#d0b372" transparent opacity={0.54} /></lineSegments>}
        {fanoutGeometry && <lineSegments geometry={fanoutGeometry}><lineBasicMaterial color="#c8b27a" transparent opacity={0.68} /></lineSegments>}
        <PinLayer anchors={anchors} overlayTarget={overlayTarget} anchorElements={anchorElements} />
      </>}

      {detailActive && activeRegion
        ? <Suspense fallback={null}><RegionDetailLayer key={activeRegion} regionId={activeRegion} reducedMotion={reducedMotion} /></Suspense>
        : <FocusRig focusKey={focusKey} activeRegion={activeRegion} selectedRecord={selectedRecord} pinFocusPoints={pinFocusPoints} reducedMotion={reducedMotion} heightAtGeo={heightAtGeo} reliefLighting={reliefLighting} regionFocusProgress={regionFocusProgress} controlsRef={controlsRef} />}
    </>
  );
}

export function AtlasMapFallback({ records, activeRegion, onSelectRegion, onSelectPin, onReady, onMapUnavailable }: Pick<AtlasMapProps, 'records' | 'activeRegion' | 'onSelectRegion' | 'onSelectPin' | 'onReady' | 'onMapUnavailable'>) {
  const pins = useMemo(() => buildPins(records, activeRegion), [activeRegion, records]);
  useEffect(() => {
    onMapUnavailable?.();
    onReady();
  }, [onMapUnavailable, onReady]);

  return (
    <div className="map-fallback" role="region" aria-label="Harita yedek görünümü">
      <span className="fallback-mark" aria-hidden="true">✦</span>
      <strong>3D harita görünümü kullanılamıyor</strong>
      <p>Bölge ve hikâyeleri listeden açabilirsiniz.</p>
      {!activeRegion ? (
        <div className="map-fallback__list" aria-label="Anadolu bölgeleri">
          {regions.map((region) => <button className="map-fallback__item" data-region-id={region.id} key={region.id} type="button" onClick={() => onSelectRegion(region.id)}>{region.name}<small>Bölgeyi aç</small></button>)}
        </div>
      ) : (
        <div className="map-fallback__list" aria-label={`${regions.find((region) => region.id === activeRegion)?.name ?? activeRegion} hikâyeleri`}>
          {pins.map((pin) => {
            const isUnlocked = isMapPinUnlocked(pin.id);
            return <button
              className={`map-fallback__item ${isUnlocked ? '' : 'is-locked'}`}
              key={pin.id}
              type="button"
              disabled={!isUnlocked}
              aria-disabled={isUnlocked ? undefined : 'true'}
              onClick={isUnlocked && onSelectPin ? () => onSelectPin(pin) : undefined}
              aria-label={`${isUnlocked ? 'Hikâye pini' : 'Kilitli hikâye pini'}: ${pin.name}`}
              data-record-id={pin.id}
            >
              {pin.name}<small>{isUnlocked ? '' : 'Kilitli · '}{pin.records[0]?.geo.label ?? 'Bölge'}</small>
            </button>;
          })}
        </div>
      )}
    </div>
  );
}

interface ErrorBoundaryState { hasError: boolean }

export class WebGLErrorBoundary extends Component<{ children: ReactNode; fallback?: ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: ReactNode; fallback?: ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState { return { hasError: true }; }
  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('3D harita görünümü hatası:', error, info.componentStack);
  }
  override render() {
    if (this.state.hasError) return this.props.fallback ?? <div className="map-fallback"><span className="fallback-mark">✦</span><strong>Harita görünümü açılamadı</strong><p>Kayıt defteri ve bölge listesi kullanıma açık.</p></div>;
    return this.props.children;
  }
}

export function AtlasMap(props: AtlasMapProps) {
  const reducedMotion = useReducedMotion() ?? false;
  const overlayTarget = useRef<HTMLDivElement>(null!);
  const [anchors, setAnchors] = useState<readonly MapOverlayAnchor[]>([]);
  const anchorElements = useRef(new Map<string, HTMLDivElement>());
  const debugElement = useRef<HTMLPreElement | null>(null);
  const debugEnabled = typeof window !== 'undefined' && isTerrainDebugEnabled(window.location.search);
  const regionDetailEnabled = typeof window !== 'undefined' && isRegionDetailEnabled(window.location.search);
  const onAnchorsChange = useCallback((nextAnchors: readonly MapOverlayAnchor[]) => setAnchors(nextAnchors), []);
  const registerAnchor = useCallback((key: string, element: HTMLDivElement | null) => {
    if (element) anchorElements.current.set(key, element);
    else anchorElements.current.delete(key);
  }, []);
  return (
    <WebGLErrorBoundary fallback={<AtlasMapFallback {...props} />}>
      <>
        <div ref={overlayTarget} className="map-html-target">
          {anchors.map((anchor) => <div
            ref={(element) => registerAnchor(anchor.key, element)}
            className="terrain-map-anchor"
            style={{ transform: 'translate3d(-10000px,-10000px,0)', visibility: 'hidden' }}
            key={anchor.key}
            data-terrain-anchor={anchor.key}
          >
            {anchor.content}
          </div>)}
        </div>
        {regionDetailEnabled && <div
          key={props.activeRegion ?? 'overview'}
          className={`region-transition-veil ${props.activeRegion ? 'is-veiling' : ''}`}
          aria-hidden="true"
        />}
        <Canvas className="atlas-canvas" fallback={<AtlasMapFallback {...props} />} frameloop="demand" dpr={[1, TERRAIN_MAX_DPR]} camera={{ position: [0, 0, 21], fov: 34, near: 0.1, far: 100 }} gl={{ antialias: true, alpha: false, powerPreference: 'high-performance' }}>
          <ReliefMap {...props} reducedMotion={reducedMotion} overlayTarget={overlayTarget} anchorElements={anchorElements.current} onAnchorsChange={onAnchorsChange} debugEnabled={debugEnabled} debugElement={debugElement} regionDetailEnabled={regionDetailEnabled} />
        </Canvas>
        {debugEnabled && <pre ref={debugElement} className="terrain-debug" aria-live="off">Arazi ölçümleri hazırlanıyor…</pre>}
      </>
    </WebGLErrorBoundary>
  );
}
