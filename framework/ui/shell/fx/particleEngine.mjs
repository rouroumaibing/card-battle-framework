// framework/ui/shell/fx/particleEngine.mjs — 游戏无关粒子引擎（合并自两款游戏的 particleEngine）
// 颜色策略：不硬编码颜色，图元方法接收可选 { color }；若提供则在元素上设 --fx-color，
// 由 fx.css 通过 var(--fx-color, <默认色变量>) 取色。唯一例外是 SVG beam 的 stroke（用 currentColor）。

const SHAKE_TIERS = {
  1: { px: 4, ms: 150 },
  2: { px: 8, ms: 200 },
  3: { px: 15, ms: 300 },
  4: { px: 24, ms: 400 },
  light: { px: 4, ms: 150 },
  medium: { px: 8, ms: 200 },
  strong: { px: 15, ms: 300 },
  extreme: { px: 24, ms: 400 },
};

export class ParticleEngine {
  constructor(container) {
    this.container = container;
  }

  _applyColor(el, color) {
    if (color) el.style.setProperty('--fx-color', color);
  }

  _delay(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }

  damageNumber(x, y, amount, { color, kind = 'normal' } = {}) {
    if (!this.container) return;
    const div = document.createElement('div');
    div.className = `fx-damage-number fx-dmg-${kind}`;
    div.textContent = kind === 'shield' ? `🛡${amount}` : `${amount}`;
    div.style.left = `${x}px`;
    div.style.top = `${y}px`;
    this._applyColor(div, color);
    this.container.appendChild(div);
    setTimeout(() => div.remove(), 1000);
  }

  async bombTrajectory(fromX, fromY, toX, toY, { color } = {}) {
    if (!this.container) return;
    const bomb = document.createElement('div');
    bomb.className = 'fx-bomb';
    bomb.style.left = `${fromX}px`;
    bomb.style.top = `${fromY}px`;
    this._applyColor(bomb, color);
    this.container.appendChild(bomb);
    requestAnimationFrame(() => {
      bomb.style.transform = `translate(${toX - fromX}px, ${toY - fromY}px)`;
    });
    await this._delay(500);
    bomb.remove();
    await this.aoeExplosion(toX, toY, 80, { color });
  }

  async aoeExplosion(x, y, radius = 70, { color } = {}) {
    if (!this.container) return;
    const explosion = document.createElement('div');
    explosion.className = 'fx-explosion';
    explosion.style.left = `${x - radius}px`;
    explosion.style.top = `${y - radius}px`;
    explosion.style.width = `${radius * 2}px`;
    explosion.style.height = `${radius * 2}px`;
    this._applyColor(explosion, color);
    this.container.appendChild(explosion);
    await this._delay(600);
    explosion.remove();
  }

  async arcLightning(fromX, fromY, toX, toY, { color } = {}) {
    if (!this.container) return;
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.classList.add('fx-lightning-svg');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', this.generateLightningPath(fromX, fromY, toX, toY));
    path.classList.add('fx-lightning-path');
    svg.appendChild(path);
    this._applyColor(svg, color);
    this.container.appendChild(svg);
    await this._delay(320);
    svg.remove();
  }

  async mindControlWave(fromX, fromY, _toX, _toY, { color } = {}) {
    if (!this.container) return;
    const wave = document.createElement('div');
    wave.className = 'fx-mind-wave';
    wave.style.left = `${fromX}px`;
    wave.style.top = `${fromY}px`;
    this._applyColor(wave, color);
    this.container.appendChild(wave);
    await this._delay(800);
    wave.remove();
  }

  heal(x, y, { color } = {}) {
    if (!this.container) return;
    for (let i = 0; i < 5; i++) {
      const particle = document.createElement('div');
      particle.className = 'fx-heal-particle';
      particle.style.left = `${x + (Math.random() - 0.5) * 30}px`;
      particle.style.top = `${y + (Math.random() - 0.5) * 20}px`;
      particle.style.animationDelay = `${i * 0.1}s`;
      this._applyColor(particle, color);
      this.container.appendChild(particle);
      setTimeout(() => particle.remove(), 900);
    }
  }

  armor(x, y, { color } = {}) {
    if (!this.container) return;
    for (let i = 0; i < 4; i++) {
      const shard = document.createElement('div');
      shard.className = 'fx-armor-shard';
      shard.style.left = `${x}px`;
      shard.style.top = `${y}px`;
      shard.style.setProperty('--dx', `${(Math.random() - 0.5) * 40}px`);
      shard.style.setProperty('--dy', `${-Math.random() * 30}px`);
      this._applyColor(shard, color);
      this.container.appendChild(shard);
      setTimeout(() => shard.remove(), 700);
    }
  }

  freeze(x, y, { color } = {}) {
    if (!this.container) return;
    for (let i = 0; i < 6; i++) {
      const crystal = document.createElement('div');
      crystal.className = 'fx-freeze-crystal';
      crystal.style.left = `${x + (Math.random() - 0.5) * 40}px`;
      crystal.style.top = `${y + (Math.random() - 0.5) * 40}px`;
      crystal.style.animationDelay = `${i * 0.08}s`;
      this._applyColor(crystal, color);
      this.container.appendChild(crystal);
      setTimeout(() => crystal.remove(), 1100);
    }
  }

  beam(fromX, fromY, toX, toY, { color } = {}) {
    if (!this.container) return;
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.classList.add('fx-lightning-svg');
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    line.setAttribute('x1', fromX);
    line.setAttribute('y1', fromY);
    line.setAttribute('x2', toX);
    line.setAttribute('y2', toY);
    line.setAttribute('class', 'fx-beam-line');
    line.setAttribute('stroke', color || 'currentColor');
    svg.appendChild(line);
    this.container.appendChild(svg);
    setTimeout(() => svg.remove(), 400);
  }

  screenShake(intensity = 8, duration = 200, shakeEl = null) {
    const el = shakeEl || this.container;
    if (!el) return;
    el.classList.add('screen-shake');
    el.style.setProperty('--shake-intensity', `${intensity}px`);
    el.style.setProperty('--shake-duration', `${duration}ms`);
    setTimeout(() => el.classList.remove('screen-shake'), duration);
  }

  screenShakeTier(tier) {
    const { px, ms } = SHAKE_TIERS[tier] || { px: 0, ms: 0 };
    if (px > 0) this.screenShake(px, ms);
  }

  generateLightningPath(x1, y1, x2, y2) {
    const segments = 8;
    let path = `M ${x1} ${y1}`;
    for (let i = 1; i <= segments; i++) {
      const t = i / segments;
      const x = x1 + (x2 - x1) * t + (Math.random() - 0.5) * 20;
      const y = y1 + (y2 - y1) * t + (Math.random() - 0.5) * 20;
      path += ` L ${x} ${y}`;
    }
    return path;
  }
}
