// framework/ui/shell/boot.js — 单一入口：应用主题、构造 router、落地 home。
import { applyTheme } from './themeLoader.mjs';
import { App } from './app.js';

export function bootShell(theme, cards, presets, runtime = {}) {
  applyTheme(theme);
  const app = new App(theme, cards, presets, runtime);
  app.navigate('home');
  // 断线重连：若 localStorage 存有未过期的对局票据，尝试恢复
  if (app.net && typeof app.net.resumeFromStorage === 'function') {
    app.net.resumeFromStorage();
  }
  window.app = app;
  return app;
}
