// DOM overlay: inventory bar, parchment cards (clue/story/completion/hint),
// toasts, alignment progress ring, HUD chrome. No three.js here.
import { tryImageURL } from '../assets.js';

const $ = (s) => document.querySelector(s);

export class UI {
  constructor() {
    this.hud = $('#hud');
    this.toastEl = $('#toast');
    this.invEl = $('#inventory');
    this.itemNameEl = $('#item-name');
    this.cardLayer = $('#card-layer');
    this.ring = $('#align-ring');
    this.ringFill = this.ring.querySelector('.fill');
    this.titleEl = $('#box-title');
    this._toastTimer = null;
  }

  setBoxTitle(t) {
    this.titleEl.textContent = t;
  }

  setMode(mode) {
    // 'shelf' | 'box'
    this.hud.classList.remove('hidden');
    $('#btn-shelf').classList.toggle('hidden', mode !== 'box');
    $('#hint-fab').classList.toggle('hidden', mode !== 'box');
    this.invEl.classList.toggle('hidden', mode !== 'box');
  }

  toast(text, ms = 2600) {
    this.toastEl.textContent = text;
    this.toastEl.style.opacity = '1';
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => (this.toastEl.style.opacity = '0'), ms);
  }

  alignProgress(p, near) {
    this.ring.style.opacity = near || p > 0 ? '0.9' : '0';
    this.ringFill.style.strokeDashoffset = String(176 * (1 - p));
  }

  renderInventory(inv, def, onTap) {
    this.invEl.innerHTML = '';
    const names = new Map(def.nodes.map((n) => [n.id, n.name]));
    for (let i = 0; i < inv.slots; i++) {
      const id = inv.items[i];
      const slot = document.createElement('div');
      slot.className = 'slot' + (id ? ' filled' : '') + (id && inv.selected === id ? ' selected' : '');
      if (id) {
        const g = document.createElement('span');
        g.className = 'glyph';
        g.textContent = (names.get(id) ?? id)
          .split(/\s+/)
          .slice(0, 2)
          .map((w) => w[0].toUpperCase())
          .join('');
        slot.appendChild(g);
        slot.addEventListener('pointerup', (e) => {
          e.stopPropagation();
          onTap(id);
        });
      }
      this.invEl.appendChild(slot);
    }
    this.itemNameEl.textContent = inv.selected ? names.get(inv.selected) ?? '' : '';
  }

  _card(html) {
    const wrap = document.createElement('div');
    wrap.className = 'card-wrap';
    wrap.innerHTML = `<div class="card">${html}</div>`;
    this.cardLayer.appendChild(wrap);
    return wrap;
  }

  showClueCard(node, onClose) {
    const wrap = this._card(
      `<h2>${node.name}</h2><p>${node.desc}</p><button class="hud-btn">Step back</button>`
    );
    wrap.querySelector('button').addEventListener('click', () => {
      wrap.remove();
      onClose?.();
    });
  }

  showHint({ node, tier, text }) {
    const labels = ['A nudge', 'A direction', 'The answer'];
    const wrap = this._card(
      `<h2>${labels[tier]}</h2><p style="text-align:center">${text}</p><button class="hud-btn">Back to it</button>`
    );
    wrap.querySelector('button').addEventListener('click', () => wrap.remove());
  }

  async showStoryCard(def, onContinue) {
    const wrap = this._card(
      `<img class="illo hidden" alt="" />
       <canvas class="illo" width="600" height="400"></canvas>
       <h2>${def.story.title}</h2><p>${def.story.text}</p>
       <button class="hud-btn">Place it on the shelf</button>`
    );
    const img = wrap.querySelector('img');
    const canvas = wrap.querySelector('canvas');
    drawStoryFlourish(canvas, def.seed ?? 1);
    tryImageURL(`${def.id}-card.png`).then((url) => {
      if (url) {
        img.src = url;
        img.classList.remove('hidden');
        canvas.classList.add('hidden');
      }
    });
    wrap.querySelector('button').addEventListener('click', () => {
      wrap.remove();
      onContinue?.();
    });
  }

  showCompletionCard({ def, timeMs, hintsUsed }, onClose) {
    const mins = Math.floor(timeMs / 60000);
    const secs = Math.floor((timeMs % 60000) / 1000);
    const time = `${mins}:${String(secs).padStart(2, '0')}`;
    const noHints = hintsUsed === 0;
    const wrap = this._card(
      `<h2>${def.title} — opened</h2>
       <div class="stats">Time · ${time}<br/>Hints · ${hintsUsed}</div>
       ${noHints ? '<div class="badge">✦ Untouched — solved without hints</div>' : ''}
       <hr class="rule"/>
       <button class="hud-btn" data-a="share">Copy completion card</button>
       <button class="hud-btn" data-a="close">To the shelf</button>`
    );
    wrap.querySelector('[data-a="share"]').addEventListener('click', async (e) => {
      const text = `CURIO — ${def.title} opened ✦ time ${time} ✦ hints ${hintsUsed}${noHints ? ' ✦ UNTOUCHED' : ''}\nThe Clockmaker's boxes are opening.`;
      try {
        await navigator.clipboard.writeText(text);
        e.target.textContent = 'Copied';
      } catch {
        e.target.textContent = text;
      }
    });
    wrap.querySelector('[data-a="close"]').addEventListener('click', () => {
      wrap.remove();
      onClose?.();
    });
  }
}

// Procedural story-card art: engraved starburst flourish on near-black.
function drawStoryFlourish(canvas, seed) {
  const g = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height;
  g.fillStyle = '#0c0905';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(220, 180, 110, 0.8)';
  g.lineWidth = 1.4;
  let s = seed;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  const cx = w / 2, cy = h / 2;
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2;
    const r1 = 40 + rnd() * 30;
    const r2 = 120 + rnd() * 60;
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    g.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
    g.stroke();
  }
  for (const r of [34, 38, 150]) {
    g.beginPath();
    g.arc(cx, cy, r, 0, Math.PI * 2);
    g.stroke();
  }
  g.font = 'italic 20px Georgia';
  g.fillStyle = 'rgba(220, 180, 110, 0.9)';
  g.textAlign = 'center';
  g.fillText('✦', cx, cy + 7);
}
