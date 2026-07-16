// framework/ui/shell/fx/soundFX.mjs — 游戏无关 WebAudio 合成引擎
// 只提供合成原语 + play(descriptor) 声明式分发；"哪个事件放哪个声音" 的目录由各游戏 presenter 提供。
export class SoundFX {
  constructor() {
    this.ctx = null;
    this.enabled = true;
  }

  init() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) { this.enabled = false; return; }
      this.ctx = new AC();
    }
    // 若被自动播放策略挂起，在用户手势里 resume
    if (this.ctx && this.ctx.state === 'suspended' && typeof this.ctx.resume === 'function') {
      this.ctx.resume();
    }
  }

  // 声明式分发：descriptor = { kind: 'tone' | 'noise' | 'vibrato' | 'sequence', ... }
  play(descriptor) {
    if (!this.enabled || !this.ctx || !descriptor) return;
    switch (descriptor.kind) {
      case 'tone': this.tone(descriptor); break;
      case 'noise': this.noiseBurst(descriptor); break;
      case 'vibrato': this.vibrato(descriptor); break;
      case 'sequence': this.sequence(descriptor.steps); break;
      default: break;
    }
  }

  // 基础振荡器音；sweepTo 指定终频做指数扫频，或 sweep:true 表示扫到 freq*2
  tone({ freq, duration, wave = 'sine', gain = 0.3, sweep = false, sweepTo = null } = {}) {
    if (!this.enabled || !this.ctx || freq == null || duration == null) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = wave;
    osc.frequency.value = freq;
    const target = sweepTo != null ? sweepTo : (sweep ? freq * 2 : null);
    if (target != null) osc.frequency.exponentialRampToValueAtTime(target, t + duration);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.01, t + duration);
    osc.connect(g).connect(this.ctx.destination);
    osc.start();
    osc.stop(t + duration);
  }

  // 白噪声 buffer + 滤波，幂次衰减包络（爆炸 / 噪爆类）
  noiseBurst({ duration = 0.5, filterType = 'lowpass', filterFreq = 400, gain = 0.5, decayPow = 2 } = {}) {
    if (!this.enabled || !this.ctx) return;
    const bufferSize = Math.floor(this.ctx.sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufferSize, decayPow);
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = filterFreq;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    noise.connect(filter).connect(g).connect(this.ctx.destination);
    noise.start();
  }

  // LFO 调制频率的颤音（冰冻 / 低语类）
  vibrato({ freq, lfoFreq, lfoDepth, duration, wave = 'sine', gain = 0.2 } = {}) {
    if (!this.enabled || !this.ctx || freq == null || duration == null) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    osc.type = wave;
    osc.frequency.value = freq;
    lfo.frequency.value = lfoFreq;
    lfoGain.gain.value = lfoDepth;
    lfo.connect(lfoGain).connect(osc.frequency);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.01, t + duration);
    osc.connect(g).connect(this.ctx.destination);
    lfo.start();
    osc.start();
    osc.stop(t + duration);
    lfo.stop(t + duration);
  }

  // 序列：每个 step 是一个带 delay(ms) 的 descriptor，按 delay 定时递归 play（胜利/失败音阶、闪电两拍、心跳等）
  sequence(steps = []) {
    if (!this.enabled || !this.ctx) return;
    for (const step of steps) {
      setTimeout(() => this.play(step), step.delay || 0);
    }
  }
}
