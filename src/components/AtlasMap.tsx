import { Html, Line, MapControls } from '@react-three/drei';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { useReducedMotion } from 'framer-motion';
import { Component, Fragment, Suspense, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ErrorInfo, type ReactNode } from 'react';
import * as THREE from 'three';
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import type { MapControls as MapControlsImpl } from 'three-stdlib';
import type { FolklorRecord, RegionId } from '../types/folklore';
import type { MapPin } from '../types/map-pin';
import { regions } from '../data/regions';
import regionalGeo from '../data/geo/regions.geo.json';
import { createRegionBoundaryPaths, createRegionGlowGeometries, createTurkeyBorderGeometries, terrainHeightAt } from '../map/buildTurkeyGeometry';
import { clampBoundaryLineWidth, createAmbientParticleGeometry, createLandBorderFogTexture, createRegionalFogTexture, createRiverPaths, getAmbientLayerState, getFogAnimationTime, GLOBAL_TERRAIN_FOG_STRENGTH, LAND_BORDER_FOG_LAYER_Z, LAND_BORDER_FOG_PROFILE, REGIONAL_FOG_PROFILE } from '../map/mapAmbience';
import { toGeo, toWorld } from '../map/projection';
import { fitRegionBounds, getMapCameraBounds } from '../map/camera-bounds';
import { buildMapPins, getPinFanoutOffsets } from '../map/entity-pins';
import { getSurfaceAnchorHeight } from '../map/world-anchors';
import { findMotifRecords } from '../map/motif-links';
import { TerrainFromTextures } from '../map/TerrainFromTextures';
import { terrainGrid, type TerrainHeightSampler } from '../map/terrain-sampler';
import { loadCoastDistanceTexture } from '../map/coast-distance';
import { CAMERA_MIN_DISTANCE, CAMERA_TILT_DEGREES, CAMERA_TWEEN_SECONDS, clampCameraTarget, easeInOutCubic, getCameraPosition, zoomCameraPoseAroundPoint, type CameraPose, type CameraTarget } from '../map/camera-rig';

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

function createWaterMaterial(coastTexture: THREE.DataTexture) {
  const planeWidth = 80;
  const planeHeight = 60;
  const { scale: coastUvScale, offset: coastUvOffset } = getCoastTextureUvTransform();
  const horizonRadius = Math.hypot(terrainGrid.plane.width / (2 * planeWidth), terrainGrid.plane.height / (2 * planeHeight));
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 }, uCoast: { value: coastTexture },
      uBg: { value: new THREE.Color('#091619') }, uDeep: { value: new THREE.Color('#081a1e') },
      uShelf: { value: new THREE.Color('#1f3a3c') }, uLine: { value: new THREE.Color('#cfc9bb') },
      uCoastUvScale: { value: coastUvScale }, uCoastUvOffset: { value: coastUvOffset }, uHorizonRadius: { value: horizonRadius },
    },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      varying vec2 vUv; uniform float uTime; uniform sampler2D uCoast;
      uniform vec3 uBg; uniform vec3 uDeep; uniform vec3 uShelf; uniform vec3 uLine;
      uniform vec2 uCoastUvScale; uniform vec2 uCoastUvOffset; uniform float uHorizonRadius;
      float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(hash(i),hash(i+vec2(1.0,0.0)),f.x),mix(hash(i+vec2(0.0,1.0)),hash(i+vec2(1.0)),f.x),f.y); }
      float fbm(vec2 p){ float value=0.0; float amplitude=0.5; for(int octave=0;octave<3;octave++){ value+=noise(p)*amplitude; p*=2.0; amplitude*=0.5; } return value; }
      void main(){
        vec2 coastUv=(vUv-0.5)*uCoastUvScale+uCoastUvOffset;
        coastUv.y=1.0-coastUv.y;
        float d=texture2D(uCoast,coastUv).r;
        float jitter=(fbm(vUv*34.0)-0.5)*0.010;
        float dd=d+jitter;
        float band=fract(dd*38.0);
        float line=smoothstep(0.93,1.0,band);
        float major=smoothstep(0.96,1.0,fract(dd*7.6));
        line=max(line*0.55,major*0.9);
        line*=smoothstep(0.010,0.045,d)*(1.0-smoothstep(0.58,0.92,d));
        vec3 color=mix(uShelf,uDeep,smoothstep(0.0,0.62,d));
        float breath=0.5+0.5*sin(uTime*0.05);
        color*=0.96+0.06*breath*fbm(vUv*3.2);
        color+=uLine*line*0.22;
        color*=1.0+(fbm(vUv*220.0)-0.5)*0.05;
        float r=length(vUv-0.5);
        color=mix(color,uBg,smoothstep(uHorizonRadius*0.72,uHorizonRadius,r));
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

function createLandBorderFogMaterial() {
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
      uFogColor: { value: new THREE.Color('#858b8c') },
      uCoastalFogColor: { value: new THREE.Color('#647977') },
    },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; vec4 world=modelMatrix*vec4(position,1.0); gl_Position=projectionMatrix*viewMatrix*world; }',
    fragmentShader: `
      varying vec2 vUv; uniform float uTime; uniform float uCoreFogStrength; uniform float uMiddleFogStrength; uniform float uOuterFogStrength; uniform float uEasternFogStrength; uniform float uCoastalFogStrength;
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
        coastUv.y=1.0-coastUv.y;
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
        float alpha=baseAlpha+regionalAlpha*(1.0-baseAlpha);
        vec3 regionalColor=(uFogColor*easternAlpha+uCoastalFogColor*seaAlpha*(1.0-easternAlpha))/max(regionalAlpha,0.0001);
        vec3 color=(uFogColor*baseAlpha+regionalColor*regionalAlpha*(1.0-baseAlpha))/max(alpha,0.0001);
        gl_FragColor=vec4(color,alpha);
      }`,
    transparent: true,
    depthWrite: false,
    depthTest: true,
  });
  return { material, mask, regionalMask, fallbackCoastTexture };
}

function createWideBoundaryGeometry(points: readonly THREE.Vector3[]) {
  const geometry = new LineGeometry();
  geometry.setPositions(points.flatMap((point) => [point.x, point.y, point.z]));
  return geometry;
}

function createBoundaryLine(geometry: LineGeometry, material: LineMaterial) {
  const line = new Line2(geometry, material);
  line.computeLineDistances();
  return line;
}

function FocusRig({ focusKey, activeRegion, selectedRecord, reducedMotion, heightAtGeo }: {
  focusKey: string;
  activeRegion: RegionId | null;
  selectedRecord?: FolklorRecord;
  reducedMotion: boolean;
  heightAtGeo: (lat: number, lng: number) => number;
}) {
  const { camera, gl, invalidate, size } = useThree();
  const controls = useRef<MapControlsImpl>(null);
  const initialized = useRef(false);
  const movement = useRef<{ fromTarget: THREE.Vector3; toTarget: THREE.Vector3; fromDistance: number; toDistance: number; fromTilt: number; toTilt: number; elapsed: number } | null>(null);
  const transitionGeneration = useRef(0);
  const aspect = Math.max(0.5, size.width / Math.max(1, size.height));
  const tiltDegrees = activeRegion ? CAMERA_TILT_DEGREES : 0;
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

  useEffect(() => {
    const targetGeo = selectedRecord?.geo ?? regions.find((region) => region.id === activeRegion)?.mapPosition ?? { lat: 39, lng: 35.8 };
    const targetPoint = selectedRecord
      ? toWorld(targetGeo.lat, targetGeo.lng)
      : regionFit
        ? [regionFit.centerX, regionFit.centerY] as [number, number]
        : [terrainGrid.plane.centerX, terrainGrid.plane.centerY] as [number, number];
    const [targetLatitude, targetLongitude] = toGeo(targetPoint[0], targetPoint[1]);
    const targetHeight = heightAtGeo(targetLatitude, targetLongitude);
    const destinationCoordinates = clampCameraTarget([targetPoint[0], targetPoint[1], targetHeight], targetBounds);
    const destinationTarget = new THREE.Vector3(...destinationCoordinates);
    const distance = selectedRecord
      ? Math.max(CAMERA_MIN_DISTANCE, (regionFit?.distance ?? 8.5) * 0.62)
      : regionFit
        ? Math.max(CAMERA_MIN_DISTANCE, regionFit.distance * 1.14)
        : cameraBounds.overviewDistance * 1.08;
    const boundedDistance = Math.max(CAMERA_MIN_DISTANCE, Math.min(maxDistance, distance));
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
    const currentDistance = Math.max(CAMERA_MIN_DISTANCE, camera.position.distanceTo(currentTarget));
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
  }, [camera, focusKey, activeRegion, selectedRecord, reducedMotion, heightAtGeo, invalidate, cameraBounds.overviewDistance, maxDistance, regionFit, targetBounds, tiltDegrees]);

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
      const zoomed = zoomCameraPoseAroundPoint(pose, [hit.x, hit.y, hit.z] as CameraTarget, event.deltaY, CAMERA_MIN_DISTANCE, maxDistance);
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
  }, [camera, gl, heightAtGeo, invalidate, maxDistance, targetBounds]);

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

  return <MapControls ref={controls} makeDefault enableRotate={false} enableDamping dampingFactor={0.09} enablePan enableZoom={false} minDistance={CAMERA_MIN_DISTANCE} maxDistance={maxDistance} screenSpacePanning />;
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

function RecordPin({ pin, staggerIndex, animateIn, selectedRecordId, matchingRecordIds, motifSelected, onSelectPin }: {
  pin: PositionedMapPin;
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
  const accessibleNames = pin.name;
  const stagger = `${Math.min(staggerIndex, 32) * 28}ms`;

  return (
      <div className="record-pin-wrap">
        <button
          type="button"
          className={`record-pin ${onSelectPin ? '' : 'is-pending'} ${pin.records.length > 1 ? 'is-cluster' : ''} ${isSelected ? 'is-selected' : ''} ${isLowConfidence ? 'is-low-confidence' : ''} ${motifSelected ? (isMotifMatch ? 'is-motif-match' : 'is-motif-muted') : ''} ${animateIn ? 'intro-enter' : ''}`}
          style={{ '--intro-delay': stagger } as CSSProperties}
          onClick={onSelectPin ? () => onSelectPin(pin) : undefined}
          aria-disabled={onSelectPin ? undefined : 'true'}
          aria-label={`Hikâye pini: ${accessibleNames}`}
          data-record-id={pin.id}
          data-motif-match={motifSelected ? isMotifMatch : undefined}
          title={accessibleNames}
        >
          <span />
        </button>
        <div className="pin-rollover" role="tooltip">
          <strong>{pin.name}</strong>
          <small>{firstRecord.geo.label}</small>
        </div>
      </div>
  );
}

function TerrainHtmlAnchor({ position, baseHeight, offset, revealProgress, portal, zIndexRange, children }: {
  position: [number, number];
  baseHeight: number;
  offset: number;
  revealProgress: { current: number };
  portal: { current: HTMLDivElement };
  zIndexRange: [number, number];
  children: ReactNode;
}) {
  const anchor = useRef<THREE.Group>(null);
  const [x, y] = position;
  useFrame(() => {
    if (anchor.current) anchor.current.position.z = getSurfaceAnchorHeight(baseHeight, offset, revealProgress.current);
  });

  return (
    <group ref={anchor} position={[x, y, getSurfaceAnchorHeight(baseHeight, offset, revealProgress.current)]}>
      <Html center position={[0, 0, 0]} portal={portal} zIndexRange={zIndexRange} style={{ pointerEvents: 'auto' }}>
        {children}
      </Html>
    </group>
  );
}

function TerrainFanoutLeader({ origin, destination, baseHeight, revealProgress }: {
  origin: [number, number];
  destination: [number, number];
  baseHeight: number;
  revealProgress: { current: number };
}) {
  const anchor = useRef<THREE.Group>(null);
  const [x, y] = destination;
  useFrame(() => {
    if (anchor.current) anchor.current.position.z = getSurfaceAnchorHeight(baseHeight, 0.08, revealProgress.current);
  });

  return (
    <group ref={anchor} position={[x, y, getSurfaceAnchorHeight(baseHeight, 0.08, revealProgress.current)]}>
      <Line
        points={[new THREE.Vector3(origin[0] - x, origin[1] - y, 0), new THREE.Vector3(0, 0, 0)]}
        color="#c8b27a"
        lineWidth={1}
        transparent
        opacity={0.68}
      />
    </group>
  );
}

function ReliefMap({ records, activeRegion, selectedRecordId, motifFilter, onSelectRegion, onSelectPin, onReady, reducedMotion, introReveal, overlayTarget }: AtlasMapProps & { reducedMotion: boolean; overlayTarget: { current: HTMLDivElement } }) {
  const { camera, gl, scene, size } = useThree();
  const [heightSampler, setHeightSampler] = useState<TerrainHeightSampler | null>(null);
  const readySent = useRef(false);
  const onHeightSamplerReady = useCallback((sampler: TerrainHeightSampler | null) => setHeightSampler(() => sampler), []);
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
  const borders = useMemo(() => createTurkeyBorderGeometries(heightAtGeo), [heightAtGeo]);
  const regionBoundaries = useMemo(() => createRegionBoundaryPaths(heightAtGeo), [heightAtGeo]);
  const regionGlowGeometries = useMemo(() => createRegionGlowGeometries(heightAtGeo), [heightAtGeo]);
  const regionBoundaryGeometries = useMemo(() => regionBoundaries.map((boundary) => createWideBoundaryGeometry(boundary.points)), [regionBoundaries]);
  const activeBoundaryGeometries = useMemo(() => regionBoundaries.map((boundary) => createWideBoundaryGeometry(boundary.points)), [regionBoundaries]);
  const coastLines = useMemo(() => borders.map((geometry) => new THREE.Line(geometry, new THREE.LineBasicMaterial({ color: '#d8c18c', transparent: true, opacity: 0.88 }))), [borders]);
  const regionLines = useMemo(() => regionBoundaryGeometries.map((geometry) => createBoundaryLine(geometry, new LineMaterial({ color: '#b9aa80', transparent: true, opacity: 0.52, linewidth: 1.2, depthWrite: false }))), [regionBoundaryGeometries]);
  const activeRegionLines = useMemo(() => activeBoundaryGeometries.map((geometry) => createBoundaryLine(geometry, new LineMaterial({ color: '#fff0c0', transparent: true, opacity: 0, linewidth: 3.2, depthWrite: false }))), [activeBoundaryGeometries]);
  const regionGlowMeshes = useMemo(() => regionGlowGeometries.map(({ geometry }) => new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: '#e8d5a8', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }))), [regionGlowGeometries]);
  const dimRegionMeshes = useMemo(() => regionGlowGeometries.map(({ geometry }) => new THREE.Mesh(geometry.clone(), new THREE.MeshBasicMaterial({ color: '#020709', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }))), [regionGlowGeometries]);
  const rivers = useMemo(() => createRiverPaths(heightAtGeo), [heightAtGeo]);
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
  const revealProgress = useRef(reducedMotion || !introReveal ? 1 : 0);
  const boundaryProgress = useRef(new Float32Array(activeBoundaryGeometries.length));
  const highlightProgress = useRef(new Float32Array(activeBoundaryGeometries.length));
  const dimProgress = useRef(new Float32Array(activeBoundaryGeometries.length));
  const [hoveredRegion, setHoveredRegion] = useState<string | null>(null);
  const pins = useMemo(() => buildPins(records, activeRegion), [records, activeRegion]);
  const matchingRecordIds = useMemo(() => new Set(findMotifRecords(records, motifFilter).map((record) => record.id)), [motifFilter, records]);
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
  useEffect(() => { boundaryProgress.current.fill(0); }, [activeRegion]);
  useEffect(() => () => {
    borders.forEach((geometry) => geometry.dispose());
    regionBoundaryGeometries.forEach((geometry) => geometry.dispose()); activeBoundaryGeometries.forEach((geometry) => geometry.dispose());
    coastLines.forEach((line) => line.material.dispose()); regionLines.forEach((line) => line.material.dispose()); activeRegionLines.forEach((line) => line.material.dispose());
    regionGlowMeshes.forEach((mesh) => { mesh.geometry.dispose(); mesh.material.dispose(); });
    dimRegionMeshes.forEach((mesh) => { mesh.geometry.dispose(); mesh.material.dispose(); });
    particles.dispose(); waterMaterial?.dispose(); cloudMaterial.dispose(); particleMaterial.dispose(); landBorderFogMaterial.dispose(); landBorderFog.mask.dispose(); landBorderFog.regionalMask.dispose(); landBorderFog.fallbackCoastTexture.dispose(); leyLineGeometry?.dispose();
  }, [borders, regionBoundaryGeometries, activeBoundaryGeometries, coastLines, regionLines, activeRegionLines, regionGlowMeshes, dimRegionMeshes, particles, waterMaterial, cloudMaterial, particleMaterial, landBorderFog, landBorderFogMaterial, leyLineGeometry]);

  useFrame((state, delta) => {
    const time = state.clock.elapsedTime;
    if (waterMaterial) waterMaterial.uniforms['uTime']!.value = ambient.water && !reducedMotion ? time : 0;
    if (ambient.cloudShadows) cloudMaterial.uniforms['uTime']!.value = time;
    if (ambient.particles) {
      particleMaterial.uniforms['uTime']!.value = time;
    }
    landBorderFogMaterial.uniforms['uTime']!.value = ambient.fog ? getFogAnimationTime(time, reducedMotion) : 0;
    if (!reducedMotion && introReveal) revealProgress.current = Math.min(1, revealProgress.current + delta / 2.6);
    else revealProgress.current = 1;
    const progress = revealProgress.current;
    for (const geometry of borders) geometry.setDrawRange(0, Math.max(0, Math.floor((geometry.getAttribute('position')?.count ?? 0) * progress)));
    const strokeWidth = clampBoundaryLineWidth(camera.position.length());
    for (let index = 0; index < regionBoundaries.length; index += 1) {
      const boundary = regionBoundaries[index];
      const activeGeometry = activeBoundaryGeometries[index];
      if (!boundary || !activeGeometry) continue;
      const focused = boundary.regionId === activeRegion || boundary.regionId === hoveredRegion;
      const previous = boundaryProgress.current[index] ?? 0;
      const next = ambient.boundaryPulse ? THREE.MathUtils.damp(previous, focused ? 1 : 0, 1.9, delta) : (focused ? 1 : 0);
      boundaryProgress.current[index] = next;
      const activeVertexCount = activeGeometry.getAttribute('instanceStart')?.count ?? 0;
      activeGeometry.setDrawRange(0, Math.floor(activeVertexCount * next));
      const baseGeometry = regionBoundaryGeometries[index];
      const baseVertexCount = baseGeometry?.getAttribute('instanceStart')?.count ?? 0;
      baseGeometry?.setDrawRange(0, Math.floor(baseVertexCount * progress));
      const activeLine = activeRegionLines[index];
      if (activeLine) {
        const material = activeLine.material as LineMaterial;
        material.opacity = next * (0.88 + (ambient.boundaryPulse ? Math.sin(time * 0.45) * 0.025 : 0));
        material.linewidth = strokeWidth * 1.65;
        material.resolution.set(size.width, size.height);
      }
      const baseLine = regionLines[index];
      if (baseLine) (baseLine.material as LineMaterial).resolution.set(size.width, size.height);
    }
    for (let index = 0; index < regionGlowMeshes.length; index += 1) {
      const mesh = regionGlowMeshes[index];
      const geometry = regionGlowGeometries[index];
      if (!mesh || !geometry) continue;
      const focused = geometry.regionId === activeRegion || geometry.regionId === hoveredRegion;
      const highlight = THREE.MathUtils.damp(highlightProgress.current[index] ?? 0, focused ? 1 : 0, 1.65, delta);
      const dimmed = activeRegion !== null || hoveredRegion !== null;
      const dim = THREE.MathUtils.damp(dimProgress.current[index] ?? 0, dimmed && !focused ? 1 : 0, 1.45, delta);
      highlightProgress.current[index] = highlight;
      dimProgress.current[index] = dim;
      mesh.visible = true;
      (mesh.material as THREE.MeshBasicMaterial).opacity = highlight * (reducedMotion ? 0.17 : 0.16 + 0.015 * Math.sin(time * 0.28 + index * 0.8));
      const dimMesh = dimRegionMeshes[index];
      if (dimMesh) {
        dimMesh.visible = dim > 0.006;
        (dimMesh.material as THREE.MeshBasicMaterial).opacity = dim * 0.28;
      }
    }
  });

  return (
    <>
      <color attach="background" args={['#091619']} />
      <ambientLight intensity={2.1} color="#c7d6c4" />
      <directionalLight position={[-5, 7, 11]} intensity={3.1} color="#d7bb7d" />
      <pointLight position={[5, -3, 5]} intensity={1.6} color="#317f7e" />
      {waterMaterial && <mesh position={[0, 0, -0.7]}>
        <planeGeometry args={[80, 60]} />
        <primitive object={waterMaterial} attach="material" />
      </mesh>}
      {ambient.cloudShadows && <mesh position={[0, 0, 1.08]}>
        <planeGeometry args={[80, 60]} />
        <primitive object={cloudMaterial} attach="material" />
      </mesh>}
      <mesh position={[0, 0, LAND_BORDER_FOG_LAYER_Z]}>
        <planeGeometry args={[80, 60]} />
        <primitive object={landBorderFogMaterial} attach="material" />
      </mesh>
      <Suspense fallback={null}>
        <TerrainFromTextures revealProgress={revealProgress} globalFogStrength={GLOBAL_TERRAIN_FOG_STRENGTH} reducedMotion={reducedMotion} onHeightSamplerReady={onHeightSamplerReady} coastDistanceTexture={coastTexture} />
      </Suspense>
      <group>
        {regionGlowMeshes.map((mesh, index) => <primitive
          key={`region-glow-${index}`}
          object={mesh}
          onClick={(event: ThreeEvent<MouseEvent>) => {
            event.stopPropagation();
            const region = regions.find((candidate) => candidate.id === regionGlowGeometries[index]?.regionId);
            if (region) onSelectRegion(region.id);
          }}
          onPointerOver={(event: ThreeEvent<PointerEvent>) => { event.stopPropagation(); setHoveredRegion(regionGlowGeometries[index]?.regionId ?? null); }}
          onPointerOut={() => setHoveredRegion(null)}
        />)}
        {dimRegionMeshes.map((mesh, index) => <primitive key={`region-dim-${index}`} object={mesh} />)}
      </group>
      <group>
        {coastLines.map((line, index) => <primitive key={`coast-${index}`} object={line} />)}
        {regionLines.map((line, index) => <primitive key={`region-boundary-${index}`} object={line} />)}
        {activeRegionLines.map((line, index) => <primitive key={`region-highlight-${index}`} object={line} />)}
      </group>
      <group>
        {rivers.map((river) => <Line key={river.id} points={river.points} color="#8bb7b2" lineWidth={1.35} transparent opacity={0.72} />)}
      </group>
      {ambient.particles && <points geometry={particles} material={particleMaterial} frustumCulled={false} />}
      <group>
        {leyLineGeometry && <lineSegments geometry={leyLineGeometry}><lineBasicMaterial color="#d0b372" transparent opacity={0.54} /></lineSegments>}
      </group>

      {activeRegion === null && regions.map((region, index) => {
        const [x, y] = toWorld(region.mapPosition.lat, region.mapPosition.lng);
        return <TerrainHtmlAnchor
          key={`region-${region.id}`}
          position={[x, y]}
          baseHeight={heightAtGeo(region.mapPosition.lat, region.mapPosition.lng)}
          offset={0.31}
          revealProgress={revealProgress}
          portal={overlayTarget}
          zIndexRange={[80, 10]}
        >
          <button className={`map-crest ${introReveal ? 'intro-enter' : ''}`} data-region-id={region.id} style={{ '--crest-color': region.color, '--intro-delay': `${index * 125}ms` } as CSSProperties} onPointerEnter={() => setHoveredRegion(region.id)} onPointerLeave={() => setHoveredRegion(null)} onFocus={() => setHoveredRegion(region.id)} onBlur={() => setHoveredRegion(null)} onClick={() => onSelectRegion(region.id)} aria-label={`Bölgeye odaklan: ${region.name}`} title={region.subtitle}>
            <span className="crest-sigil" aria-hidden="true">{['✦', '⌘', '☼', '◇', '〰', '✣', '◉'][index]}</span>
            <span className="crest-caption">{region.shortName}</span>
          </button>
        </TerrainHtmlAnchor>;
      })}
      {pins.map((pin, index) => {
        const [x, y] = pin.position;
        const [originX, originY] = pin.origin;
        const baseHeight = heightAtGeo(pin.latitude, pin.longitude);
        const hasFanout = Math.hypot(x - originX, y - originY) > 0.01;
        return <Fragment key={`${activeRegion}:${pin.id}`}>
          {hasFanout && <TerrainFanoutLeader origin={[originX, originY]} destination={[x, y]} baseHeight={baseHeight} revealProgress={revealProgress} />}
          <TerrainHtmlAnchor
            position={[x, y]}
            baseHeight={baseHeight}
            offset={0.19}
            revealProgress={revealProgress}
            portal={overlayTarget}
            zIndexRange={[90, 20]}
          >
            <RecordPin pin={pin} staggerIndex={index} animateIn selectedRecordId={selectedRecordId} matchingRecordIds={matchingRecordIds} motifSelected={motifFilter !== null} onSelectPin={onSelectPin} />
          </TerrainHtmlAnchor>
        </Fragment>;
      })}

      <FocusRig focusKey={focusKey} activeRegion={activeRegion} selectedRecord={selectedRecord} reducedMotion={reducedMotion} heightAtGeo={heightAtGeo} />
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
          {pins.map((pin) => <button className="map-fallback__item" key={pin.id} type="button" onClick={() => onSelectPin?.(pin)} aria-label={`Hikâye pini: ${pin.name}`}>
            {pin.name}<small>{pin.records[0]?.geo.label ?? 'Bölge'}</small>
          </button>)}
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
  return (
    <WebGLErrorBoundary fallback={<AtlasMapFallback {...props} />}>
      <>
        <div ref={overlayTarget} className="map-html-target" />
        <Canvas className="atlas-canvas" fallback={<AtlasMapFallback {...props} />} frameloop={props.enabled ? (reducedMotion ? 'demand' : 'always') : 'demand'} dpr={[1, 1.5]} camera={{ position: [0, 0, 21], fov: 34, near: 0.1, far: 100 }} gl={{ antialias: true, alpha: false, powerPreference: 'high-performance' }}>
          <ReliefMap {...props} reducedMotion={reducedMotion} overlayTarget={overlayTarget} />
        </Canvas>
      </>
    </WebGLErrorBoundary>
  );
}
