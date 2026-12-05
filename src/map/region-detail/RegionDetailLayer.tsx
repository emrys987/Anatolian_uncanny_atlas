import { MapControls } from '@react-three/drei';
import { useFrame, useLoader, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { MapControls as MapControlsImpl } from 'three-stdlib';
import {
  REGION_DETAIL_BACKDROP_Z,
  REGION_DETAIL_MAX_DISTANCE_SCALE,
  REGION_DETAIL_MAX_TILT_DEGREES,
  REGION_DETAIL_MAX_YAW_DEGREES,
  REGION_DETAIL_MIN_DISTANCE_SCALE,
  REGION_DETAIL_MIN_TILT_DEGREES,
  REGION_DETAIL_SKIRT_FLOOR,
  REGION_DETAIL_TILT_DEGREES,
} from './region-detail-config';
import { buildRegionDetailGeometry } from './build-region-detail-geometry';
import { clampDetailPose, fitDetailDistance, getDetailCameraPosition, getDetailPoseFromCamera, type DetailPose, type DetailTargetBounds } from './region-detail-camera';
import { getRegionDetailSceneLayout, type RegionDetailSceneLayout } from './region-detail-scene';
import { zoomCameraPoseAroundPoint } from '../camera-rig';
import type { RegionId } from '../../types/folklore';
import { RegionDetailMesh } from './RegionDetailMesh';

const DETAIL_TARGET_Z = 0.16;
const WHEEL_SENSITIVITY = 0.001;

function applyPose(camera: THREE.Camera, controls: MapControlsImpl, pose: DetailPose): void {
  controls.target.set(pose.target[0], pose.target[1], pose.target[2]);
  const [x, y, z] = getDetailCameraPosition(pose);
  camera.position.set(x, y, z);
  camera.lookAt(controls.target);
}

function RegionDetailRig({ layout, reducedMotion }: { layout: RegionDetailSceneLayout; reducedMotion: boolean }) {
  const { camera, gl, invalidate, size } = useThree();
  const controlsRef = useRef<MapControlsImpl>(null);
  const aspect = Math.max(0.5, size.width / Math.max(1, size.height));
  const fitDistance = useMemo(() => fitDetailDistance(layout.scene, aspect), [aspect, layout.scene]);
  const bounds = useMemo<DetailTargetBounds>(() => ({
    minX: -layout.scene.width / 2,
    maxX: layout.scene.width / 2,
    minY: -layout.scene.height / 2,
    maxY: layout.scene.height / 2,
  }), [layout.scene.height, layout.scene.width]);
  const initialPose = useMemo(() => clampDetailPose({
    target: [0, 0, DETAIL_TARGET_Z],
    distance: fitDistance * 1.02,
    yawDegrees: 0,
    tiltDegrees: REGION_DETAIL_TILT_DEGREES,
  }, bounds, fitDistance), [bounds, fitDistance]);

  useLayoutEffect(() => {
    camera.up.set(0, 0, 1);
    const controls = controlsRef.current;
    if (controls) {
      applyPose(camera, controls, initialPose);
      controls.update();
    }
    invalidate();
    return () => {
      camera.up.set(0, 1, 0);
    };
  }, [camera, initialPose, invalidate]);

  useEffect(() => {
    const element = gl.domElement;
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const ground = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    const hit = new THREE.Vector3();
    const onWheel = (event: WheelEvent) => {
      const controls = controlsRef.current;
      if (!controls?.enabled) return;
      event.preventDefault();
      const rect = element.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      pointer.set(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1,
      );
      raycaster.setFromCamera(pointer, camera);
      if (!raycaster.ray.intersectPlane(ground, hit)) return;
      const pose = getDetailPoseFromCamera(
        [camera.position.x, camera.position.y, camera.position.z],
        [controls.target.x, controls.target.y, controls.target.z],
      );
      const zoomed = zoomCameraPoseAroundPoint(
        pose,
        [hit.x, hit.y, 0],
        event.deltaY,
        fitDistance * REGION_DETAIL_MIN_DISTANCE_SCALE,
        fitDistance * REGION_DETAIL_MAX_DISTANCE_SCALE,
        WHEEL_SENSITIVITY,
      );
      const nextPose = clampDetailPose({
        ...pose,
        target: [zoomed.target[0], zoomed.target[1], zoomed.target[2]],
        distance: zoomed.distance,
      }, bounds, fitDistance);
      applyPose(camera, controls, nextPose);
      controls.update();
      invalidate();
    };
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => element.removeEventListener('wheel', onWheel);
  }, [bounds, camera, fitDistance, gl, invalidate]);

  useEffect(() => {
    const controls = controlsRef.current;
    if (!controls) return;
    controls.target.set(initialPose.target[0], initialPose.target[1], initialPose.target[2]);
    controls.update();
    invalidate();
  }, [fitDistance, initialPose, invalidate]);

  useFrame(() => {
    if (controlsRef.current) controlsRef.current.update();
  });

  return (
    <MapControls
      ref={controlsRef}
      makeDefault
      enableRotate
      enablePan={false}
      enableZoom={false}
      enableDamping={!reducedMotion}
      dampingFactor={0.09}
      minDistance={fitDistance * REGION_DETAIL_MIN_DISTANCE_SCALE}
      maxDistance={fitDistance * REGION_DETAIL_MAX_DISTANCE_SCALE}
      minPolarAngle={THREE.MathUtils.degToRad(90 - REGION_DETAIL_MAX_TILT_DEGREES)}
      maxPolarAngle={THREE.MathUtils.degToRad(90 - REGION_DETAIL_MIN_TILT_DEGREES)}
      minAzimuthAngle={THREE.MathUtils.degToRad(-REGION_DETAIL_MAX_YAW_DEGREES)}
      maxAzimuthAngle={THREE.MathUtils.degToRad(REGION_DETAIL_MAX_YAW_DEGREES)}
      onChange={() => invalidate()}
    />
  );
}

export function RegionDetailLayer({ regionId, reducedMotion }: { regionId: RegionId; reducedMotion: boolean }) {
  const layout = useMemo(() => getRegionDetailSceneLayout(regionId), [regionId]);
  const mask = useLoader(THREE.TextureLoader, `${import.meta.env.BASE_URL}terrain/regions/${regionId}/mask.png`);
  const detail = useMemo(() => buildRegionDetailGeometry({
    scene: layout.scene,
    skirtRings: layout.rings,
    skirtFloor: REGION_DETAIL_SKIRT_FLOOR,
  }), [layout]);

  useEffect(() => {
    mask.colorSpace = THREE.NoColorSpace;
    mask.anisotropy = 4;
    mask.needsUpdate = true;
  }, [mask]);
  useEffect(() => () => detail.geometry.dispose(), [detail.geometry]);

  return (
    <>
      <mesh position={[0, 0, REGION_DETAIL_BACKDROP_Z]}>
        <planeGeometry args={[layout.scene.width * 3, layout.scene.height * 3]} />
        <meshBasicMaterial color="#081416" />
      </mesh>
      <RegionDetailMesh geometry={detail.geometry} mask={mask} />
      <RegionDetailRig layout={layout} reducedMotion={reducedMotion} />
    </>
  );
}
