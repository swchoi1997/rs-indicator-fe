/**
 * 주식 기도원 개미 (TODO 084): 몸 기하의 부품 번호·삼각형 예산·크기, 셰이더 끼우기, 움직임 값
 */

import * as THREE from 'three';
import { describe, it, expect } from './harness.ts';
import {
  LIMB,
  LIMB_MAX,
  antBodyGeometry,
  cheerAmount,
  patchAntShader,
  shadowSize,
  triangleCount,
  writeAntPose,
} from '../src/components/fun/temple/templeAnt.ts';

// 바꾸기 전 개미 몸은 삼각형 772개 (2026-12-11). 계획: 약 2~3배, 64마리여도 작게
const BASELINE_TRIANGLES = 772;
const TRIANGLE_BUDGET = 2400;

describe('개미 몸 기하', () => {
  const geo = antBodyGeometry();
  const pos = geo.getAttribute('position');
  const limb = geo.getAttribute('limb');

  it(`삼각형이 예산(${TRIANGLE_BUDGET}) 안이고 예전(${BASELINE_TRIANGLES})보다 많음`, () => {
    const tris = triangleCount(geo);
    expect(tris).toBeLessThanOrEqual(TRIANGLE_BUDGET);
    expect(tris).toBeGreaterThan(BASELINE_TRIANGLES);
  });

  it('모든 점에 부품 번호·색이 있고 번호는 0~LIMB_MAX 정수', () => {
    expect(limb.count).toBe(pos.count);
    expect(geo.getAttribute('color').count).toBe(pos.count);
    for (let i = 0; i < limb.count; i++) {
      const id = limb.getX(i);
      expect(Number.isInteger(id) && id >= 0 && id <= LIMB_MAX).toBe(true);
    }
  });

  it('부품 번호가 모두 쓰이고 왼쪽(+x)·오른쪽(−x)이 맞음', () => {
    const seen = new Set<number>();
    for (let i = 0; i < limb.count; i++) {
      const id = limb.getX(i);
      seen.add(id);
      if (id === LIMB.armL || id === LIMB.legL || id === LIMB.antennaL) expect(pos.getX(i)).toBeGreaterThan(0);
      if (id === LIMB.armR || id === LIMB.legR || id === LIMB.antennaR) expect(pos.getX(i)).toBeLessThan(0);
    }
    for (const id of Object.values(LIMB)) expect(seen.has(id)).toBe(true);
  });

  it('크기는 예전과 비슷 (누르기 기둥 반지름 0.55·높이 2.1 안, 발은 땅에)', () => {
    geo.computeBoundingBox();
    const b = geo.boundingBox as THREE.Box3;
    expect(Math.abs(b.min.y)).toBeLessThan(0.02);
    expect(b.max.y).toBeLessThan(2.05);
    expect(b.max.y).toBeGreaterThan(1.8);
    expect(Math.max(b.max.x, -b.min.x)).toBeLessThan(0.55);
    expect(Math.max(b.max.z, -b.min.z)).toBeLessThan(0.8);
  });
});

describe('개미 셰이더 끼우기', () => {
  it('three Lambert 셰이더에 움직임 조각이 들어감', () => {
    const shader = { vertexShader: THREE.ShaderLib.lambert.vertexShader, uniforms: {} as Record<string, THREE.IUniform> };
    const time = { value: 0 };
    patchAntShader(shader, time);
    expect(shader.uniforms.uAntTime).toBe(time);
    for (const s of ['attribute vec2 antPose', 'objectNormal = antHeadR', 'transformed = antPivot']) expect(shader.vertexShader).toContain(s);
    // 위치 조각은 법선 조각 뒤 (같은 main 안의 변수를 씀)
    expect(shader.vertexShader.indexOf('transformed = antPivot')).toBeGreaterThan(shader.vertexShader.indexOf('mat3 antR'));
  });

  it('넣을 자리가 없으면 에러', () => {
    expect(() => patchAntShader({ vertexShader: 'void main() {}', uniforms: {} }, { value: 0 })).toThrow();
  });
});

describe('개미 움직임 값', () => {
  it('서 있으면 흔들기 0, 걸으면 sin(걸음)', () => {
    const out = new Float32Array(4);
    writeAntPose(out, 1, 1.2, 0, 0, 0.45, 0, 0.6);
    expect(out[2]).toBe(0);
    expect(out[3]).toBe(0);
    writeAntPose(out, 1, Math.PI / 2, 1, 0, 0.45, 0, 0.6);
    expect(out[2]).toBeCloseTo(1, 5);
  });

  it('영차: 처음·끝 0, 가운데 1로 버팀', () => {
    expect(cheerAmount(0, 0.45)).toBe(0);
    expect(cheerAmount(0.45, 0.45)).toBe(0);
    expect(cheerAmount(0.45 * 0.5, 0.45)).toBe(1);
  });

  it('점프 중엔 팔을 조금 듦, 그림자는 높을수록 작음', () => {
    const out = new Float32Array(2);
    writeAntPose(out, 0, 0, 0, 0, 0.45, 0.3, 0.6);
    expect(out[1]).toBeCloseTo(0.45, 5);
    expect(shadowSize(0.8)).toBeLessThan(shadowSize(0));
    expect(shadowSize(-1)).toBe(shadowSize(0));
  });
});
