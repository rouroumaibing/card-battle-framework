// framework/ui/shell/themeLoader.mjs — game-agnostic theme application.
// 把规范 CSS 自定义属性画到 :root，并按 meta.title set 文档标题。
// 纯 DOM、无框架耦合 → 可单测。缺可选组（fonts/factions）跳过、不抛。
export function applyTheme(theme) {
  const root = document.documentElement.style;
  for (const [name, value] of Object.entries(theme.tokens || {})) {
    root.setProperty(name, value);
  }
  for (const [name, value] of Object.entries(theme.fonts || {})) {
    root.setProperty(name, value);
  }
  for (const [id, color] of Object.entries(theme.factions || {})) {
    root.setProperty(`--faction-${id}`, color);
  }
  if (theme.meta && theme.meta.title) {
    document.title = theme.meta.title;
  }
}
