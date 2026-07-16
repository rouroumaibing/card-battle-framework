// framework/ui/shell/screens/placeholderScreen.js — 可复用占位屏，供尚未落地的 tab（当前仅 match）。
export class PlaceholderScreen {
  constructor(app, label) {
    this.app = app;
    this.label = label || '';
    this.container = null;
  }

  mount(container) {
    this.container = container;
    container.innerHTML = `
      <div class="screen placeholder-screen">
        <h2>${this.label}</h2>
        <p class="placeholder">此页将在后续切片实现</p>
      </div>`;
  }

  unmount() { this.container = null; }
}
