// framework/ui/shell/fx/resolutionFacts.mjs — 纯函数：diff 前后引擎 state → 富化演出事实
// 消费真实引擎 state：players[side].baseHealth（数字）+ players[side].field（随从数组，含 id/attack/health）+ players[side].hand（数组）
// 用全局 id Map 跨阵营比对，以正确区分「死亡/召唤」与「换主（控制转移）」。
export function computeResolutionFacts(before, after) {
  const damages = [], heals = [], deaths = [], summons = [], controlSwitched = [], buffs = [], draws = [];

  before.players.forEach((bp, side) => {
    const ap = after.players[side];
    // 基地血量差
    const dh = bp.baseHealth - ap.baseHealth;
    if (dh > 0) damages.push({ target: `base:${side}`, amount: dh });
    else if (dh < 0) heals.push({ target: `base:${side}`, amount: -dh });
    // 手牌数差（抽牌）
    const handDelta = (ap.hand ? ap.hand.length : 0) - (bp.hand ? bp.hand.length : 0);
    if (handDelta > 0) draws.push({ side, count: handDelta });
  });

  const globalMap = (state) => {
    const map = new Map();
    state.players.forEach((p, side) => { for (const m of p.field) map.set(m.id, { m, side }); });
    return map;
  };
  const beforeMap = globalMap(before), afterMap = globalMap(after);

  for (const [id, b] of beforeMap) {
    const a = afterMap.get(id);
    if (!a) { deaths.push({ id, side: b.side }); continue; }
    if (a.side !== b.side) controlSwitched.push({ id, fromIndex: b.side, toIndex: a.side });
    const dHealth = b.m.health - a.m.health;
    if (dHealth > 0) damages.push({ target: id, amount: dHealth });
    else if (dHealth < 0) heals.push({ target: id, amount: -dHealth });
    if (a.m.attack > b.m.attack || a.m.health > b.m.health) buffs.push({ id, side: a.side });
  }
  for (const [id, a] of afterMap) if (!beforeMap.has(id)) summons.push({ id, side: a.side });

  return { damages, heals, deaths, summons, controlSwitched, buffs, draws };
}
