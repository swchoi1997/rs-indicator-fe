/**
 * 주식 기도원 롱·숏 동작 효과 (TODO 101 F): 화살표·먼지 움직임, 돌려 쓰는 자리, 셰이더 끼우기
 */

import * as THREE from 'three';
import { describe, it, expect } from './harness.ts';
import {
  ARROW_LIFE,
  FX_POOL,
  SHORT_LAND_S,
  TempleActionFx,
  patchFxShader,
  arrowState,
  dustState,
  type ArrowState,
} from '../src/components/fun/temple/templeActionFx.ts';

const st = (): ArrowState => ({ y: 0, scale: 0, alpha: 0 });

describe('동작 효과 움직임', () => {
  it('롱 ▲: 머리 위에서 솟아오르며 옅어짐', () => {
    const a = arrowState('long', 0.1, st()).y;
    const b = arrowState('long', 0.6, st());
    expect(a).toBeGreaterThan(2);
    expect(b.y).toBeGreaterThan(a);
    expect(b.alpha).toBeLessThan(1);
    expect(arrowState('long', ARROW_LIFE.long, st()).alpha).toBe(0);
  });

  it('숏 ▼: 위에서 떨어져 바닥(0)에 닿은 뒤 사라짐, 그때 먼지 고리가 퍼짐', () => {
    expect(arrowState('short', 0, st()).y).toBeGreaterThan(3);
    expect(arrowState('short', SHORT_LAND_S - 1e-6, st()).y).toBeLessThan(0.01);
    expect(arrowState('short', SHORT_LAND_S + 0.2, st()).y).toBeLessThan(0);
    expect(dustState(SHORT_LAND_S - 0.01, st()).alpha).toBe(0);
    const d1 = dustState(SHORT_LAND_S + 0.05, st());
    const d2 = dustState(SHORT_LAND_S + 0.3, st());
    expect(d2.scale).toBeGreaterThan(d1.scale);
    expect(d2.alpha).toBeLessThan(d1.alpha);
  });
});

describe('동작 효과 묶음', () => {
  it('쉴 땐 안 그리고, 누르면 보이고, 끝나면 다시 숨음', () => {
    const fx = new TempleActionFx();
    expect(fx.group.children.every((c) => !c.visible)).toBe(true);
    fx.spawn('long', 1, 2);
    fx.spawn('short', -1, 0);
    expect(fx.active).toBe(2);
    fx.step(0.1);
    expect(fx.group.children.every((c) => c.visible)).toBe(true);
    for (let i = 0; i < 20; i++) fx.step(0.1);
    expect(fx.active).toBe(0);
    expect(fx.group.children.every((c) => !c.visible)).toBe(true);
    fx.dispose();
  });

  it('자리보다 많이 눌러도 가장 오래된 것을 덮어씀 (살아 있는 수 ≤ FX_POOL)', () => {
    const fx = new TempleActionFx();
    for (let i = 0; i < FX_POOL * 3; i++) fx.spawn(i % 2 ? 'long' : 'short', i, 0);
    expect(fx.active).toBe(FX_POOL);
    expect(fx.spawned).toBe(FX_POOL * 3);
    fx.step(0.05);
    fx.dispose();
  });

  it('셰이더에 인스턴스 투명도가 들어감, 자리가 없으면 에러', () => {
    const shader = { vertexShader: THREE.ShaderLib.basic.vertexShader, fragmentShader: THREE.ShaderLib.basic.fragmentShader };
    patchFxShader(shader);
    expect(shader.vertexShader).toContain('attribute float fxAlpha');
    expect(shader.fragmentShader).toContain('diffuseColor.a *= vFxAlpha');
    expect(() => patchFxShader({ vertexShader: 'void main() {}', fragmentShader: 'void main() {}' })).toThrow();
    const fx = new TempleActionFx();
    const mesh = fx.group.children[0] as THREE.InstancedMesh;
    expect(mesh.geometry.getAttribute('fxAlpha').count).toBe(FX_POOL);
    fx.dispose();
  });
});
