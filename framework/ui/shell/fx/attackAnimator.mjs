// framework/ui/shell/fx/attackAnimator.mjs — 4 拍攻击位移（游戏无关）
// 时序：windup-retreat 120ms → accelerate 150ms →(命中拍 onHit)→ 80ms pause → 250ms return
export function playAttackAnimation({ attackerEl, targetEl, onHit, reducedMotion }) {
  return new Promise((resolve) => {
    if (reducedMotion || !attackerEl || !targetEl) { onHit && onHit(); resolve(); return; }
    const a = attackerEl.getBoundingClientRect();
    const t = targetEl.getBoundingClientRect();
    const dx = t.left - a.left, dy = t.top - a.top;
    attackerEl.style.transition = 'transform 120ms ease-in';
    attackerEl.style.transform = `translate(${-dx * 0.08}px, ${-dy * 0.08}px)`;
    setTimeout(() => {
      attackerEl.style.transition = 'transform 150ms cubic-bezier(.4,0,1,1)';
      attackerEl.style.transform = `translate(${dx * 0.92}px, ${dy * 0.92}px)`;
      setTimeout(() => {
        onHit && onHit();
        setTimeout(() => {
          attackerEl.style.transition = 'transform 250ms ease-out';
          attackerEl.style.transform = 'translate(0,0)';
          setTimeout(() => { attackerEl.style.transition = ''; resolve(); }, 250);
        }, 80);
      }, 150);
    }, 120);
  });
}
