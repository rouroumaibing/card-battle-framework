// framework/ui/shell/stores/settingsStore.mjs — 引擎建局选项。字段对齐源仓，本切片只存不消费。
export const DEFAULT_SETTINGS = {
  turnTimeout: 30, baseHealth: 20, startPower: 1, maxPower: 10, maxTurns: 50,
  startHandSize: 3, aiDelay: 800, aiDifficulty: 'medium', aiAnimSpeed: 'normal',
};
export function createSettingsStore(ns) {
  const KEY = `${ns}_settings`;
  function loadSettings() {
    if (typeof localStorage === 'undefined') return { ...DEFAULT_SETTINGS };
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return { ...DEFAULT_SETTINGS };
      return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
    } catch (e) { return { ...DEFAULT_SETTINGS }; }
  }
  function saveSettings(settings) {
    if (typeof localStorage === 'undefined') return;
    try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch (e) {}
  }
  return { loadSettings, saveSettings, DEFAULT_SETTINGS, KEY };
}
