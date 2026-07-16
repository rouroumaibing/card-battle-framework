// framework/ui/shell/deckRules.mjs — 声明式卡组规则校验器。纯函数，不 import 配置层。
// 谓词三形态（YAGNI）：{field,eq} / {all:[...]} / {any:[...]}。规则来自 theme.deck.rules。
export function cardMatches(card, m) {
  if (!card || !m) return false;
  if (m.all) return m.all.every((sub) => cardMatches(card, sub));
  if (m.any) return m.any.some((sub) => cardMatches(card, sub));
  return card[m.field] === m.eq;
}

export function createDeckRules(rules) {
  const size = rules.size;
  const maxCopies = rules.maxCopies;
  const groups = rules.groups || [];

  function _counts(cardIds, cardIndex) {
    const byName = {};
    const groupCounts = {};
    for (const g of groups) groupCounts[g.key] = 0;
    let unknown = 0;
    for (const id of cardIds) {
      const card = cardIndex.get(id);
      if (!card) { unknown++; continue; }
      byName[card.name] = (byName[card.name] || 0) + 1;
      for (const g of groups) if (cardMatches(card, g.match)) groupCounts[g.key]++;
    }
    return { total: cardIds.length, byName, groups: groupCounts, unknown };
  }

  function validate(cardIds, cardIndex) {
    const counts = _counts(cardIds, cardIndex);
    const errors = [];
    if (counts.total !== size) errors.push(`卡组必须为 ${size} 张（当前 ${counts.total} 张）`);
    for (const [name, n] of Object.entries(counts.byName)) {
      if (n > maxCopies) errors.push(`同名卡牌不能超过 ${maxCopies} 张：${name}（${n} 张）`);
    }
    for (const g of groups) {
      const n = counts.groups[g.key];
      if (n > g.max) errors.push(`${g.label}卡不能超过 ${g.max} 张（当前 ${n} 张）`);
    }
    if (counts.unknown > 0) errors.push(`存在未知卡牌（${counts.unknown} 张）`);
    return { valid: errors.length === 0, errors, counts };
  }

  function canAdd(cardId, currentIds, cardIndex) {
    if (currentIds.length >= size) return false;
    const card = cardIndex.get(cardId);
    if (!card) return false;
    const sameName = currentIds.filter((id) => {
      const c = cardIndex.get(id);
      return c && c.name === card.name;
    }).length;
    if (sameName >= maxCopies) return false;
    for (const g of groups) {
      if (!cardMatches(card, g.match)) continue;
      const groupCount = currentIds.filter((id) => {
        const c = cardIndex.get(id);
        return c && cardMatches(c, g.match);
      }).length;
      if (groupCount >= g.max) return false;
    }
    return true;
  }

  function manaCurve(cardIds, cardIndex) {
    const buckets = [0, 0, 0, 0, 0, 0, 0, 0];
    for (const id of cardIds) {
      const c = cardIndex.get(id);
      if (!c) continue;
      buckets[Math.min(Number(c.cost) || 0, 7)]++;
    }
    return buckets;
  }

  return { validate, canAdd, manaCurve, size, maxCopies, groups };
}
