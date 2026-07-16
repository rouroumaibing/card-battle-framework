// framework/ui/shell/fx/defaultFxPresenter.mjs — 外壳默认 FX（游戏不注入即用）
// v2 契约：presenter 自持完整演出序列。方法收 { ..., applyFn, computeFacts, render }：
//   applyFn()      施加引擎命令
//   computeFacts() 返回富化 facts（BattleScreen 已在调用前捕获 before 快照）
//   render()       重绘棋盘
// 序列：windup → applyFn → f=computeFacts() → 在未重绘的旧 DOM 上放粒子（死亡随从爆点位置正确）→ render()
import { playAttackAnimation } from './attackAnimator.mjs';

export function createDefaultFxPresenter(services) {
  const { particles, getRects, reducedMotion } = services;

  // 富化 facts → 在旧 DOM 上放伤害数字 / 治疗粒子；返回是否有伤害（供震屏决策）。
  function placeResolution(facts) {
    for (const d of facts.damages) {
      const r = getRects(d.target);
      if (r) particles.damageNumber(r.x, r.y, d.amount, { color: 'var(--danger)' });
    }
    for (const h of facts.heals) {
      const r = getRects(h.target);
      if (r) particles.heal(r.x, r.y, { color: 'var(--accent)' });
    }
    return facts.damages.length > 0;
  }

  return {
    async playAttack({ attackerEl, targetEl, applyFn, computeFacts, render }) {
      await playAttackAnimation({ attackerEl, targetEl, reducedMotion, onHit: applyFn });
      const facts = computeFacts();
      const hasDamage = placeResolution(facts);
      if (!reducedMotion && hasDamage) particles.screenShakeTier(1);
      render();
    },
    async playSpell({ applyFn, computeFacts, render }) {
      applyFn();
      const facts = computeFacts();
      const hasDamage = placeResolution(facts);
      if (!reducedMotion && hasDamage) particles.screenShakeTier(1);
      render();
    },
    sfxFor() {},
  };
}
