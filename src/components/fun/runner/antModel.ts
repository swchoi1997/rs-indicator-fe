// 차트 러너 개미 (TODO 064): 코드로 만든 저폴리 개미. 머리(큰 눈·턱·꺾인 더듬이) · 가슴 · 잘록한 허리 · 큰 배,
// 두 마디 다리 6개(삼각 보행). 로컬 앞 = +x, 발바닥 = y 0, 키 ≈ 0.42.
import * as THREE from 'three';

export interface AntPose {
  speed: number; // 0~1 (걷는 빠르기)
  charging: number; // 0~1 (점프 모으는 정도)
  airborne: boolean;
  vy: number;
}

export interface Ant {
  root: THREE.Group;
  setColor: (body: number, leg: number) => void;
  animate: (dt: number, pose: AntPose) => void;
  dispose: () => void;
}

const UP = new THREE.Vector3(0, 1, 0);

export function createAnt(): Ant {
  const root = new THREE.Group(); // 위치·방향 (씬이 움직임)
  const body = new THREE.Group(); // 웅크림·기울임
  root.add(body);

  const sphere = new THREE.SphereGeometry(1, 20, 14);
  const limb = new THREE.CylinderGeometry(1, 1, 1, 6);
  const shell = new THREE.MeshStandardMaterial({ roughness: 0.32, metalness: 0.15 });
  const legMat = new THREE.MeshStandardMaterial({ roughness: 0.6 });
  const eyeWhite = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 });
  const pupil = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.2 });
  const owned: { dispose: () => void }[] = [sphere, limb, shell, legMat, eyeWhite, pupil];

  const blob = (parent: THREE.Object3D, mat: THREE.Material, x: number, y: number, z: number, sx: number, sy: number, sz: number) => {
    const m = new THREE.Mesh(sphere, mat);
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    m.castShadow = true;
    parent.add(m);
    return m;
  };
  // 두 점 사이 원기둥 (다리·더듬이 마디)
  const segment = (parent: THREE.Object3D, mat: THREE.Material, a: THREE.Vector3, b: THREE.Vector3, r: number) => {
    const m = new THREE.Mesh(limb, mat);
    const d = new THREE.Vector3().subVectors(b, a);
    m.position.copy(a).addScaledVector(d, 0.5);
    m.scale.set(r, d.length(), r);
    m.quaternion.setFromUnitVectors(UP, d.normalize());
    parent.add(m);
    return m;
  };

  // 몸: 배(뒤) · 허리 · 가슴 · 머리(앞)
  blob(body, shell, -0.3, 0.26, 0, 0.2, 0.15, 0.15); // 배
  blob(body, shell, -0.14, 0.23, 0, 0.04, 0.035, 0.035); // 허리 마디
  blob(body, shell, 0, 0.24, 0, 0.13, 0.08, 0.08); // 가슴
  const head = new THREE.Group();
  head.position.set(0.19, 0.29, 0);
  body.add(head);
  blob(head, shell, 0, 0, 0, 0.11, 0.1, 0.1);
  for (const s of [1, -1]) {
    blob(head, eyeWhite, 0.06, 0.035, s * 0.065, 0.045, 0.05, 0.04);
    blob(head, pupil, 0.09, 0.035, s * 0.075, 0.022, 0.028, 0.02);
    // 턱
    segment(head, legMat, new THREE.Vector3(0.08, -0.05, s * 0.035), new THREE.Vector3(0.14, -0.06, s * 0.005), 0.012);
  }

  // 더듬이: 머리 위 → 팔꿈치 → 끝
  const antennae: THREE.Group[] = [];
  for (const s of [1, -1]) {
    const g = new THREE.Group();
    g.position.set(0.05, 0.08, s * 0.04);
    head.add(g);
    const elbow = new THREE.Vector3(0.02, 0.14, s * 0.05);
    segment(g, legMat, new THREE.Vector3(0, 0, 0), elbow, 0.01);
    segment(g, legMat, elbow, new THREE.Vector3(0.14, 0.2, s * 0.1), 0.009);
    blob(g, shell, 0.14, 0.2, s * 0.1, 0.018, 0.018, 0.018);
    antennae.push(g);
  }

  // 다리 6개: 가슴 옆(앞·가운데·뒤) → 무릎(위로 꺾임) → 발(바닥)
  const legs: { g: THREE.Group; phase: number; base: number }[] = [];
  const hipX = [0.07, 0, -0.07];
  const spread = [0.55, 0, -0.55]; // 앞다리는 앞으로, 뒷다리는 뒤로 벌림
  hipX.forEach((hx, k) => {
    for (const s of [1, -1]) {
      const g = new THREE.Group();
      g.position.set(hx, 0.21, s * 0.05);
      body.add(g);
      const knee = new THREE.Vector3(0, 0.07, s * 0.16);
      const foot = new THREE.Vector3(0, -0.21, s * 0.27);
      segment(g, legMat, new THREE.Vector3(0, 0, 0), knee, 0.014);
      segment(g, legMat, knee, foot, 0.011);
      const base = s * spread[k];
      g.rotation.y = base;
      // 삼각 보행: 왼앞·오른가운데·왼뒤 한 조
      const tripodA = (k === 1) === (s === -1);
      legs.push({ g, phase: tripodA ? 0 : Math.PI, base });
    }
  });

  let t = 0;
  let squash = 1;
  const animate = (dt: number, pose: AntPose) => {
    t += dt * (6 + 10 * pose.speed);
    const swing = pose.airborne ? 0 : 0.45 * pose.speed;
    legs.forEach(({ g, phase, base }) => {
      g.rotation.y = base + Math.sin(t + phase) * swing;
      g.rotation.x = pose.airborne ? 0.25 * Math.sign(g.position.z) : Math.max(0, Math.cos(t + phase)) * 0.35 * pose.speed * Math.sign(g.position.z);
    });
    antennae.forEach((a, i) => {
      a.rotation.z = Math.sin(t * 0.5 + i) * 0.15 - (pose.airborne ? 0.3 : 0);
    });
    // 모으는 동안 웅크림, 점프 중엔 살짝 늘어남
    const target = pose.charging > 0 ? 1 - 0.3 * pose.charging : pose.airborne ? 1.08 : 1;
    squash += (target - squash) * Math.min(1, dt * 14);
    body.scale.set(1 + (1 - squash) * 0.4, squash, 1 + (1 - squash) * 0.4);
    body.rotation.z = pose.airborne ? Math.max(-0.4, Math.min(0.4, pose.vy * 0.03)) : 0;
    body.position.y = pose.speed > 0.05 && !pose.airborne ? Math.abs(Math.sin(t)) * 0.01 : 0;
  };

  const setColor = (bodyHex: number, legHex: number) => {
    shell.color.setHex(bodyHex);
    legMat.color.setHex(legHex);
  };

  return { root, setColor, animate, dispose: () => owned.forEach((o) => o.dispose()) };
}
