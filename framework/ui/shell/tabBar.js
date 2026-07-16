// framework/ui/shell/tabBar.js — game-agnostic top tab bar. tabs 由 App 从 theme.tabs 注入。
export class TabBar {
  constructor(app, tabs, logo = '') {
    this.app = app;
    this.tabs = tabs; // [{id,label,icon}]
    this.logo = logo;
    this.active = tabs[0] ? tabs[0].id : null;
    this.floating = false;
    this.host = null;
  }

  mount(host) {
    this.host = host;
    this.render();
  }

  render() {
    if (!this.host) return;
    this.host.innerHTML = `
      <nav class="tab-bar ${this.floating ? 'floating' : ''}">
        ${this.logo ? `<span class="tab-bar-logo">${this.logo}</span>` : ''}
        ${this.tabs.map((t) => `
          <div class="tab-item ${t.id === this.active ? 'active' : ''}" data-tab="${t.id}" role="button">
            <span class="tab-icon">${t.icon}</span>
            <span>${t.label}</span>
          </div>`).join('')}
      </nav>`;
    this.host.querySelectorAll('.tab-item').forEach((el) => {
      el.addEventListener('click', () => this.app.navigate(el.dataset.tab));
    });
  }

  setActive(id) { this.active = id; this.render(); }
  setVisible(visible) { if (this.host) this.host.style.display = visible ? '' : 'none'; }
  setFloating(isFloating) { this.floating = isFloating; this.render(); }
  unmount() { this.host = null; }
}
