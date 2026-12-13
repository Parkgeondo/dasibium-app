import * as THREE from 'three';
import { evalClip, type CamClip, type CamValue } from './clip';

/** 카메라 자세 — 바라보는 점 T 와 카메라 자리 P */
export interface Pose {
  T: THREE.Vector3;
  P: THREE.Vector3;
}

const DEG = Math.PI / 180;
/* 정확히 수직·수평이면 lookAt 이 화면 위쪽을 못 정해 도는 수가 있다 — 아주 조금 남긴다 */
const PHI_MIN = 0.01;
const PHI_MAX = Math.PI - 0.01;

const sph = new THREE.Spherical();
const off = new THREE.Vector3();

/** 출발·도착 자세 사이의 값 v 자리 — 곧게 이은 자리에 회전·높이각·거리 값을 얹는다 */
export function poseOf(v: CamValue, from: Pose, to: Pose, out: Pose = { T: new THREE.Vector3(), P: new THREE.Vector3() }): Pose {
  out.T.lerpVectors(from.T, to.T, v.k);
  out.P.lerpVectors(from.P, to.P, v.k);
  if (v.yaw === 0 && v.pitch === 0 && v.dist === 1) return out;
  sph.setFromVector3(off.subVectors(out.P, out.T));
  sph.theta += v.yaw * DEG;
  sph.phi = Math.min(PHI_MAX, Math.max(PHI_MIN, sph.phi - v.pitch * DEG));
  sph.radius *= v.dist;
  out.P.copy(out.T).add(off.setFromSpherical(sph));
  return out;
}

/** 클립의 시점 t(0~1) 자리 */
export function poseAt(clip: CamClip, t: number, from: Pose, to: Pose, out?: Pose): Pose {
  return poseOf(evalClip(clip, t), from, to, out);
}

/**
 * 거꾸로 — 카메라가 P 에 있으려면 진행 k 자리에 어떤 회전·높이각·거리를 얹어야 하는지.
 * 에디터에서 카메라를 손으로 돌려 놓고 키프레임을 찍을 때 쓴다.
 */
export function offsetsFor(P: THREE.Vector3, k: number, from: Pose, to: Pose): Omit<CamValue, 'k'> {
  const base = poseOf({ k, yaw: 0, pitch: 0, dist: 1 }, from, to);
  const a = new THREE.Spherical().setFromVector3(base.P.clone().sub(base.T));
  const b = new THREE.Spherical().setFromVector3(P.clone().sub(base.T));
  let yaw = (b.theta - a.theta) / DEG;
  /* 가까운 쪽으로 — 180° 를 넘겨 반대로 한 바퀴 도는 값이 나오지 않게 */
  yaw = ((((yaw + 180) % 360) + 360) % 360) - 180;
  const round = (n: number, d: number) => Math.round(n * d) / d;
  return {
    yaw: round(yaw, 10),
    pitch: round((a.phi - b.phi) / DEG, 10),
    dist: round(a.radius > 0 ? b.radius / a.radius : 1, 1000),
  };
}
