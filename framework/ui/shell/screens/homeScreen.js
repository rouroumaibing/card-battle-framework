// framework/ui/shell/screens/homeScreen.js — 落地页，由 theme.home + theme.meta 渲染。
// buttons 为空数组 → 不渲染按钮、不崩。theme.home.background 可选背景图（无则 CSS 渐变回退）。
// overlay/glow/ember/parallax 均主题无关（颜色走 var(--accent) 等注入的 CSS 变量）。
const EMBER_COUNT = 18;

export class HomeScreen {
  constructor(app, home, meta) {
    this.app = app;
    this.home = home || {};
    this.meta = meta || {};
    this._onMouseMove = null;
    this._parallaxRaf = 0;
  }

  mount(container) {
    this.container = container;
    const buttons = this.home.buttons || [];
    const bgStyle = this.home.background
      ? ` style="background-image:url('${this.home.background}')"`
      : '';
    container.innerHTML = `
      <div class="home-screen">
        <div class="home-bg"${bgStyle}></div>
        <div class="home-overlay"></div>
        <div class="home-glow"></div>
        <div class="home-vignette"></div>
        <div class="home-embers"></div>
        <div class="home-content">
          <h1 class="home-logo home-enter home-enter-1">${this.home.logo || ''}</h1>
          <p class="home-subtitle home-enter home-enter-2">${this.home.subtitle || ''}</p>
          <div class="home-menu home-enter home-enter-3">
            ${buttons.map((b, i) => `
              <button class="btn home-btn ${i === 0 ? '' : 'secondary'}" id="${b.id}" data-idx="${i}">${b.label}</button>
            `).join('')}
          </div>
        </div>
        <div class="home-version home-enter home-enter-4">${this.meta.version || ''}</div>
      </div>
    `;
    this._spawnEmbers();
    this._initParallax();
    this.container.querySelectorAll('.home-btn').forEach((el) => {
      el.addEventListener('click', () => {
        const b = buttons[Number(el.dataset.idx)];
        this.app.navigate(b.route, b.params);
      });
    });
  }

  _spawnEmbers() {
    const layer = this.container.querySelector('.home-embers');
    if (!layer) return;
    for (let i = 0; i < EMBER_COUNT; i++) {
      const e = document.createElement('span');
      e.className = 'ember';
      const size = 2 + Math.random() * 3;
      const dur = 8 + Math.random() * 8;
      const delay = -Math.random() * dur;
      const drift = (Math.random() - 0.5) * 120;
      e.style.setProperty('--x', `${Math.random() * 100}%`);
      e.style.setProperty('--size', `${size}px`);
      e.style.setProperty('--dur', `${dur}s`);
      e.style.setProperty('--delay', `${delay}s`);
      e.style.setProperty('--drift', `${drift}px`);
      layer.appendChild(e);
    }
  }

  _initParallax() {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const bg = this.container.querySelector('.home-bg');
    if (!bg) return;
    this._onMouseMove = (ev) => {
      if (this._parallaxRaf) return;
      this._parallaxRaf = requestAnimationFrame(() => {
        this._parallaxRaf = 0;
        const dx = (ev.clientX / window.innerWidth - 0.5) * -16;
        const dy = (ev.clientY / window.innerHeight - 0.5) * -16;
        bg.style.backgroundPosition = `calc(50% + ${dx}px) calc(50% + ${dy}px)`;
      });
    };
    window.addEventListener('mousemove', this._onMouseMove);
  }

  unmount() {
    if (this._onMouseMove) {
      window.removeEventListener('mousemove', this._onMouseMove);
      this._onMouseMove = null;
    }
    if (this._parallaxRaf) {
      cancelAnimationFrame(this._parallaxRaf);
      this._parallaxRaf = 0;
    }
    this.container = null;
  }
}
