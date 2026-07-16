// framework/ui/shell/stores/profileStore.mjs — 用户名。DEFAULT_PROFILE.username 留空，未保存时由 theme.profile.defaultUsername 提供每游戏默认名。
export const DEFAULT_PROFILE = { username: '' };
export function createProfileStore(ns) {
  const KEY = `${ns}_profile`;
  function loadProfile() {
    if (typeof localStorage === 'undefined') return { ...DEFAULT_PROFILE };
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return { ...DEFAULT_PROFILE };
      return { ...DEFAULT_PROFILE, ...JSON.parse(raw) };
    } catch (e) { return { ...DEFAULT_PROFILE }; }
  }
  function saveProfile(profile) {
    if (typeof localStorage === 'undefined') return;
    try { localStorage.setItem(KEY, JSON.stringify(profile)); } catch (e) {}
  }
  return { loadProfile, saveProfile, DEFAULT_PROFILE, KEY };
}
