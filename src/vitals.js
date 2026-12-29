// 체력과 에너지 보호막. 플레이어와 과녁이 같은 규칙을 쓴다.
export const V = {
  hp: 100, shield: 100, over: 150,      // over: 중앙 강화 셀을 먹었을 때의 보호막. 저절로는 100까지만 찬다
  regenDelay: 5,      // 마지막 교전 뒤 보호막이 차기 시작할 때까지(초)
  regenRate: 12,      // 1초에 차는 보호막
  respawn: 2.5, protect: 1.5,
};

export const createVitals = () => ({ hp: V.hp, shield: V.shield, calm: V.regenDelay, dead: 0, protect: 0 });

// 보호막이 먼저 깎이고 남은 피해가 체력으로 간다.
export function damage(v, amount) {
  if (v.hp <= 0 || v.protect > 0) return null;
  const toShield = Math.min(v.shield, amount), toHp = Math.min(v.hp, amount - toShield);
  v.shield -= toShield; v.hp -= toHp; v.calm = 0;
  return { toShield, toHp, broke: toShield > 0 && v.shield === 0, down: v.hp <= 0 };
}

// 체력은 여기서 절대 차지 않는다. 부활하거나 붕대를 써야만 찬다. 부활한 순간 true
// 라운드 대결에서는 respawn을 끄고, 다음 라운드가 시작될 때 새로 채운다.
export function stepVitals(v, dt, respawn = true) {
  v.protect = Math.max(0, v.protect - dt);
  if (v.hp <= 0) {
    v.dead += dt;
    if (!respawn || v.dead < V.respawn) return false;
    Object.assign(v, createVitals(), { protect: V.protect });
    return true;
  }
  v.calm += dt;
  if (v.calm >= V.regenDelay && v.shield < V.shield) v.shield = Math.min(V.shield, v.shield + V.regenRate * dt);
  return false;
}
