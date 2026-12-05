const $ = (sel) => document.querySelector(sel);

/** DOM overlay layer: HUD, banners and menus. Kept separate from the canvas renderer. */
export class UI {
  constructor() {
    this.el = {
      hud: $('#hud'),
      score: $('#score'),
      best: $('#hud-best'),
      wave: $('#wave'),
      combo: $('#combo'),
      hull: $('#hull'),
      dash: $('#dash-fill'),
      banner: $('#banner'),
      title: $('#title'),
      titleBest: $('#title-best'),
      upgrade: $('#upgrade'),
      upgradeWave: $('#upgrade-wave'),
      cards: $('#cards'),
      pause: $('#pause'),
      over: $('#over'),
      overStats: $('#over-stats'),
      overNew: $('#over-new'),
      mute: $('#btn-mute'),
      auto: $('#btn-auto'),
      damage: $('#damage'),
    };
    this.cache = {};
    this.bannerTimer = null;
  }

  setText(key, value) {
    if (this.cache[key] === value) return;
    this.cache[key] = value;
    this.el[key].textContent = value;
  }

  updateHud(game) {
    const show = game.state !== 'title';
    this.el.hud.classList.toggle('hidden', !show);
    if (!show) return;
    const p = game.player;
    this.setText('score', game.score.toLocaleString());
    this.setText('best', `Best ${Math.max(game.highScore, game.score).toLocaleString()}`);
    this.setText('wave', `Wave ${game.wave}`);
    this.setText('combo', game.combo > 1 ? `x${game.combo}` : '');
    const hullKey = `${p.hp}/${p.maxHp}`;
    if (this.cache.hull !== hullKey) {
      this.cache.hull = hullKey;
      this.el.hull.innerHTML = Array.from({ length: p.maxHp }, (_, i) => `<i class="${i < p.hp ? 'on' : ''}"></i>`).join('');
    }
    const ready = 1 - p.dashCd / p.stats.dashCooldown;
    this.el.dash.style.transform = `scaleX(${Math.max(0, Math.min(1, ready))})`;
    this.el.dash.parentElement.classList.toggle('ready', ready >= 1);
  }

  banner(title, sub = '') {
    const b = this.el.banner;
    b.innerHTML = `<strong>${title}</strong>${sub ? `<span>${sub}</span>` : ''}`;
    b.classList.remove('show');
    void b.offsetWidth; // restart animation
    b.classList.add('show');
  }

  showTitle(best) {
    this.el.titleBest.textContent = best ? `Best score: ${best.toLocaleString()}` : '';
    this.el.title.classList.remove('hidden');
  }

  showUpgrades(choices, wave, onPick) {
    this.el.upgradeWave.textContent = `Wave ${wave} cleared`;
    this.el.cards.innerHTML = '';
    choices.forEach((u, i) => {
      const btn = document.createElement('button');
      btn.className = `card ${u.tag}`;
      btn.innerHTML = `
        <span class="key">${i + 1}</span>
        <span class="icon">${u.icon}</span>
        <span class="name">${u.name}</span>
        <span class="desc">${u.desc}</span>
        <span class="tag">${u.tag}</span>`;
      btn.addEventListener('click', () => onPick(i));
      btn.style.animationDelay = `${i * 70}ms`;
      this.el.cards.appendChild(btn);
    });
    this.el.upgrade.classList.remove('hidden');
  }

  highlightCard(index) {
    [...this.el.cards.children].forEach((c, i) => c.classList.toggle('selected', i === index));
  }

  hideUpgrades() { this.el.upgrade.classList.add('hidden'); }
  showPause(on) { this.el.pause.classList.toggle('hidden', !on); }

  showGameOver({ score, wave, kills, best, isNew }) {
    this.hideAll();
    $('#btn-share').textContent = 'Share score';
    this.el.overStats.innerHTML = `
      <div><b>${score.toLocaleString()}</b><span>Score</span></div>
      <div><b>${wave}</b><span>Wave</span></div>
      <div><b>${kills}</b><span>Kills</span></div>
      <div><b>${best.toLocaleString()}</b><span>Best</span></div>`;
    this.el.overNew.classList.toggle('hidden', !isNew);
    this.lastRun = { score, wave };
    this.el.over.classList.remove('hidden');
  }

  gameOverVisible() { return !this.el.over.classList.contains('hidden'); }

  hideAll() {
    ['title', 'upgrade', 'pause', 'over'].forEach((k) => this.el[k].classList.add('hidden'));
  }

  setMuted(muted) {
    this.el.mute.textContent = muted ? '🔇' : '🔊';
    this.el.mute.setAttribute('aria-pressed', String(muted));
  }

  setAutofire(on) {
    this.el.auto.classList.toggle('active', on);
    this.el.auto.setAttribute('aria-pressed', String(on));
  }

  flashDamage() {
    const d = this.el.damage;
    d.classList.remove('hit');
    void d.offsetWidth;
    d.classList.add('hit');
  }
}
