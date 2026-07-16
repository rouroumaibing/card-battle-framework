// framework/ui/shell/stores/recordStore.mjs — 对局战绩（本切片只读，写入属 battle 切片）+ 聚合。
export const MAX_RECORDS = 100;
export function createRecordStore(ns) {
  const KEY = `${ns}_records`;
  function loadRecords() {
    if (typeof localStorage === 'undefined') return [];
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return [];
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr : [];
    } catch (e) { return []; }
  }
  function addRecord(record) {
    const records = loadRecords();
    records.push(record);
    while (records.length > MAX_RECORDS) records.shift();
    if (typeof localStorage !== 'undefined') {
      try { localStorage.setItem(KEY, JSON.stringify(records)); } catch (e) {}
    }
    return records;
  }
  function clearRecords() {
    if (typeof localStorage === 'undefined') return;
    try { localStorage.removeItem(KEY); } catch (e) {}
  }
  return { loadRecords, addRecord, clearRecords, KEY, MAX_RECORDS };
}

function _rate(wins, total) { return total === 0 ? 0 : Math.round((wins / total) * 100); }

export function computeStats(records) {
  const total = { wins: 0, losses: 0, draws: 0 };
  const byDeckMap = {};
  const byDiffMap = {};
  const _bump = (bucket, res) => {
    if (res === 'win') bucket.wins++;
    else if (res === 'loss') bucket.losses++;
    else bucket.draws++;
  };
  for (const r of records || []) {
    const res = r.result;
    _bump(total, res);
    const deckName = r.playerDeckName || '未知';
    if (!byDeckMap[deckName]) byDeckMap[deckName] = { name: deckName, wins: 0, losses: 0, draws: 0 };
    _bump(byDeckMap[deckName], res);
    const diff = r.difficulty || 'medium';
    if (!byDiffMap[diff]) byDiffMap[diff] = { difficulty: diff, wins: 0, losses: 0, draws: 0 };
    _bump(byDiffMap[diff], res);
  }
  const _finish = (d) => {
    const games = d.wins + d.losses + d.draws;
    return { ...d, games, winRate: _rate(d.wins, games) };
  };
  const totalGames = total.wins + total.losses + total.draws;
  const byDeck = Object.values(byDeckMap).map(_finish).sort((a, b) => b.wins - a.wins);
  const byDifficulty = Object.values(byDiffMap).map(_finish);
  return { total: { ...total, games: totalGames, winRate: _rate(total.wins, totalGames) }, byDeck, byDifficulty };
}
