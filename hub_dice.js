/**
 * Hub Dice Roller Engine (3D Physics, Pool, Custom Formula & Dice Drawer)
 * Joyful-Fermi D&D 3.5e Cockpit
 */

// Shared State
window.activeDicePool = { 4: 0, 6: 0, 8: 0, 10: 0, 12: 0, 20: 0, 100: 0 };
window.diceRollHistory = [];

// ====================================================
// 1. D&D 3.5e Vektör SVG Zar İkonları
// ====================================================
function getDiceIconSvg(die, cls = "w-4 h-4 inline-block align-middle") {
  const d = String(die || '20').toLowerCase().replace('d', '').trim();
  switch (d) {
    case '4':
      return `<svg class="${cls}" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
        <polygon points="50,10 92,78 12,86" fill="currentColor" fill-opacity="0.14" stroke="currentColor" stroke-width="5" stroke-linejoin="round"/>
        <polygon points="50,10 54,54 12,86" fill="currentColor" fill-opacity="0.28" stroke="currentColor" stroke-width="4" stroke-linejoin="round"/>
        <polygon points="50,10 92,78 54,54" fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="4" stroke-linejoin="round"/>
        <polygon points="12,86 54,54 92,78" fill="currentColor" fill-opacity="0.34" stroke="currentColor" stroke-width="4" stroke-linejoin="round"/>
        <text x="53" y="49" text-anchor="middle" fill="currentColor" font-size="22" font-weight="900" font-family="system-ui, sans-serif">4</text>
      </svg>`;
    case '6':
      return `<svg class="${cls}" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
        <polygon points="50,12 85,31 85,69 50,88 15,69 15,31" fill="currentColor" fill-opacity="0.15" stroke="currentColor" stroke-width="5" stroke-linejoin="round"/>
        <polygon points="50,12 85,31 50,50 15,31" fill="currentColor" fill-opacity="0.25" stroke="currentColor" stroke-width="4" stroke-linejoin="round"/>
        <polygon points="15,31 50,50 50,88 15,69" fill="currentColor" fill-opacity="0.35" stroke="currentColor" stroke-width="4" stroke-linejoin="round"/>
        <line x1="50" y1="50" x2="85" y2="69" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
        <line x1="50" y1="50" x2="50" y2="88" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
        <line x1="50" y1="50" x2="15" y2="31" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
        <text x="32" y="66" text-anchor="middle" fill="currentColor" font-size="24" font-weight="900" font-family="system-ui, sans-serif">6</text>
      </svg>`;
    case '8':
      return `<svg class="${cls}" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
        <polygon points="50,8 86,32 86,68 50,92 14,68 14,32" fill="currentColor" fill-opacity="0.15" stroke="currentColor" stroke-width="5" stroke-linejoin="round"/>
        <polygon points="50,14 82,65 18,65" fill="currentColor" fill-opacity="0.3" stroke="currentColor" stroke-width="4.5" stroke-linejoin="round"/>
        <line x1="50" y1="14" x2="50" y2="8" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
        <line x1="18" y1="65" x2="14" y2="68" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
        <line x1="82" y1="65" x2="86" y2="68" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
        <line x1="18" y1="65" x2="14" y2="32" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
        <line x1="82" y1="65" x2="86" y2="32" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
        <line x1="18" y1="65" x2="50" y2="92" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
        <line x1="82" y1="65" x2="50" y2="92" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
        <text x="50" y="54" text-anchor="middle" fill="currentColor" font-size="24" font-weight="900" font-family="system-ui, sans-serif">8</text>
      </svg>`;
    case '10':
      return `<svg class="${cls}" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
        <polygon points="50,6 86,34 76,76 50,94 24,76 14,34" fill="currentColor" fill-opacity="0.15" stroke="currentColor" stroke-width="5" stroke-linejoin="round"/>
        <polygon points="50,14 74,44 50,70 26,44" fill="currentColor" fill-opacity="0.3" stroke="currentColor" stroke-width="4.5" stroke-linejoin="round"/>
        <line x1="50" y1="14" x2="50" y2="6" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
        <line x1="26" y1="44" x2="14" y2="34" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
        <line x1="74" y1="44" x2="86" y2="34" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
        <line x1="26" y1="44" x2="24" y2="76" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
        <line x1="74" y1="44" x2="76" y2="76" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
        <line x1="50" y1="70" x2="50" y2="94" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
        <line x1="50" y1="70" x2="24" y2="76" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
        <line x1="50" y1="70" x2="76" y2="76" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
        <text x="50" y="49" text-anchor="middle" fill="currentColor" font-size="20" font-weight="900" font-family="system-ui, sans-serif" letter-spacing="-0.5">10</text>
      </svg>`;
    case '12':
      return `<svg class="${cls}" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
        <polygon points="50,6 78,16 94,40 90,70 68,92 32,92 10,70 6,40 22,16" fill="currentColor" fill-opacity="0.15" stroke="currentColor" stroke-width="5" stroke-linejoin="round"/>
        <polygon points="50,28 73,45 64,72 36,72 27,45" fill="currentColor" fill-opacity="0.3" stroke="currentColor" stroke-width="4.5" stroke-linejoin="round"/>
        <line x1="50" y1="28" x2="50" y2="6" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
        <line x1="73" y1="45" x2="94" y2="40" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
        <line x1="64" y1="72" x2="68" y2="92" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
        <line x1="36" y1="72" x2="32" y2="92" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
        <line x1="27" y1="45" x2="6" y2="40" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
        <text x="50" y="58" text-anchor="middle" fill="currentColor" font-size="22" font-weight="900" font-family="system-ui, sans-serif" letter-spacing="-0.5">12</text>
      </svg>`;
    case '100':
      return `<svg class="${cls}" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="50" cy="50" r="44" stroke="currentColor" stroke-width="4.5" fill="currentColor" fill-opacity="0.12"/>
        <circle cx="50" cy="50" r="33" stroke="currentColor" stroke-width="2.5" stroke-dasharray="5 2.5" fill="none" opacity="0.6"/>
        <circle cx="50" cy="50" r="21" stroke="currentColor" stroke-width="3.5" fill="currentColor" fill-opacity="0.3"/>
        <line x1="50" y1="29" x2="50" y2="6" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>
        <line x1="60.5" y1="31.8" x2="72" y2="11.9" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>
        <line x1="68.2" y1="39.5" x2="88.1" y2="28" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>
        <line x1="71" y1="50" x2="94" y2="50" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>
        <line x1="68.2" y1="60.5" x2="88.1" y2="72" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>
        <line x1="60.5" y1="68.2" x2="72" y2="88.1" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>
        <line x1="50" y1="71" x2="50" y2="94" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>
        <line x1="39.5" y1="68.2" x2="28" y2="88.1" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>
        <line x1="31.8" y1="60.5" x2="11.9" y2="72" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>
        <line x1="29" y1="50" x2="6" y2="50" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>
        <line x1="31.8" y1="39.5" x2="11.9" y2="28" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>
        <line x1="39.5" y1="31.8" x2="28" y2="11.9" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>
        <text x="50" y="56" text-anchor="middle" fill="currentColor" font-size="16" font-weight="900" font-family="system-ui, sans-serif" letter-spacing="-0.8">100</text>
      </svg>`;
    case '20':
    default:
      return `<svg class="${cls}" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
        <polygon points="50,4 90,27 90,73 50,96 10,73 10,27" fill="currentColor" fill-opacity="0.15" stroke="currentColor" stroke-width="5" stroke-linejoin="round"/>
        <polygon points="28,33 72,33 50,73" fill="currentColor" fill-opacity="0.3" stroke="currentColor" stroke-width="4.5" stroke-linejoin="round"/>
        <line x1="28" y1="33" x2="50" y2="4" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
        <line x1="72" y1="33" x2="50" y2="4" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
        <line x1="28" y1="33" x2="10" y2="27" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
        <line x1="72" y1="33" x2="90" y2="27" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
        <line x1="28" y1="33" x2="10" y2="73" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
        <line x1="72" y1="33" x2="90" y2="73" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
        <line x1="50" y1="73" x2="10" y2="73" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
        <line x1="50" y1="73" x2="90" y2="73" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
        <line x1="50" y1="73" x2="50" y2="96" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
        <text x="50" y="58" text-anchor="middle" fill="currentColor" font-size="22" font-weight="900" font-family="system-ui, sans-serif" letter-spacing="-0.5">20</text>
      </svg>`;
  }
}
window.getDiceIconSvg = getDiceIconSvg;

function getD20IconSvg(cls = "w-4 h-4 inline-block align-middle") {
  return getDiceIconSvg(20, cls);
}
window.getD20IconSvg = getD20IconSvg;

function getFormulaDiceIconSvg(formula, cls = "w-4 h-4 inline-block align-middle") {
  const str = String(formula || '').toLowerCase();
  let die = '20';
  if (str.includes('d100') || str.includes('d%')) die = '100';
  else if (str.includes('d12')) die = '12';
  else if (str.includes('d10')) die = '10';
  else if (str.includes('d8')) die = '8';
  else if (str.includes('d6')) die = '6';
  else if (str.includes('d4') || str.includes('d3') || str.includes('d2')) die = '4';
  else if (str.includes('d20')) die = '20';
  return getDiceIconSvg(die, cls);
}
window.getFormulaDiceIconSvg = getFormulaDiceIconSvg;

// ====================================================
// 3. Zar Havuzu ve Serbest Zar Masası
// ====================================================
function handleDieClick(sides) {
  const instant = document.getElementById('dice-instant-mode')?.checked;
  if (instant) {
    rollSingleDie(sides);
    return;
  }
  window.activeDicePool[sides] = (window.activeDicePool[sides] || 0) + 1;
  updateDicePoolDisplay();
}
window.handleDieClick = handleDieClick;

let _hubDicePoolSyncedValue = '';

function clearDicePoolCountsOnly() {
  const pool = window.activeDicePool;
  if (pool) {
    [4, 6, 8, 10, 12, 20, 100].forEach(s => { pool[s] = 0; });
  } else {
    window.activeDicePool = { 4: 0, 6: 0, 8: 0, 10: 0, 12: 0, 20: 0, 100: 0 };
  }
  [4, 6, 8, 10, 12, 20, 100].forEach(s => {
    const countBadge = document.getElementById('die-count-' + s);
    if (countBadge) countBadge.textContent = '';
  });
  const modEl = document.getElementById('dice-pool-mod');
  if (modEl) modEl.value = 0;
  const summaryEl = document.getElementById('dice-pool-summary');
  if (summaryEl) summaryEl.textContent = 'No dice selected';
  _hubDicePoolSyncedValue = '';
}

function updateDicePoolDisplay() {
  const summaryEl = document.getElementById('dice-pool-summary');
  const inputEl = document.getElementById('dice-custom-formula-input');
  const mod = parseInt(document.getElementById('dice-pool-mod')?.value) || 0;

  const activeParts = [];
  [4, 6, 8, 10, 12, 20, 100].forEach(s => {
    const count = window.activeDicePool[s] || 0;
    const countBadge = document.getElementById('die-count-' + s);
    if (countBadge) {
      countBadge.textContent = count > 0 ? `×${count}` : '';
    }
    if (count > 0) {
      activeParts.push(`${count}d${s}`);
    }
  });

  const formula = activeParts.length > 0
    ? activeParts.join(' + ') + (mod !== 0 ? ` ${mod >= 0 ? '+' : '-'} ${Math.abs(mod)}` : '')
    : '';

  if (summaryEl) {
    summaryEl.textContent = formula || 'No dice selected';
  }

  if (inputEl) {
    if (activeParts.length > 0) {
      inputEl.value = formula;
      _hubDicePoolSyncedValue = formula;
    } else if (inputEl.value.trim() === _hubDicePoolSyncedValue) {
      inputEl.value = '';
      _hubDicePoolSyncedValue = '';
    }
  }
}
window.updateDicePoolDisplay = updateDicePoolDisplay;

function resetDicePool() {
  clearDicePoolCountsOnly();
  const inputEl = document.getElementById('dice-custom-formula-input');
  if (inputEl) inputEl.value = '';
  updateDicePoolDisplay();
}
window.resetDicePool = resetDicePool;
window.clearDicePool = resetDicePool;

function adjustDicePoolMod(delta, event) {
  const modEl = document.getElementById('dice-pool-mod');
  if (!modEl) return;
  const step = (event && event.shiftKey) ? 5 : 1;
  const current = parseInt(modEl.value) || 0;
  modEl.value = current + (delta * step);
  updateDicePoolDisplay();
}
window.adjustDicePoolMod = adjustDicePoolMod;

function handlePoolModWheel(event) {
  if (!event) return;
  event.preventDefault();
  const delta = event.deltaY < 0 ? 1 : -1;
  const step = event.shiftKey ? 5 : 1;
  const modEl = document.getElementById('dice-pool-mod');
  if (!modEl) return;
  const current = parseInt(modEl.value) || 0;
  modEl.value = current + (delta * step);
  updateDicePoolDisplay();
}
window.handlePoolModWheel = handlePoolModWheel;

function rollSingleDie(sides) {
  const r = Math.floor(Math.random() * sides) + 1;
  const isCrit = (sides === 20 && r === 20) || (sides === 100 && r === 100);

  const onDone = () => {
    addDiceHistoryEntry({
      title: `Custom 1d${sides}`,
      formula: `1d${sides}`,
      breakdown: `d${sides}: [${r}]`,
      total: r,
      isCrit: isCrit,
      critInfo: (sides === 20 && r === 20) ? '• Natural 20!' : ((sides === 100 && r === 100) ? '• Perfect 100!' : '')
    });
  };

  if (window.Dice3D && typeof Dice3D.roll === 'function' && [4, 6, 8, 10, 12, 20, 100].includes(sides)) {
    try {
      Dice3D.roll([{ type: 'd' + sides, value: r }], onDone);
    } catch (e) {
      onDone();
    }
  } else {
    onDone();
  }
}
window.rollSingleDie = rollSingleDie;

function rollDicePool() {
  const inputVal = (document.getElementById('dice-custom-formula-input')?.value || '').trim();
  const hasPoolDice = [4, 6, 8, 10, 12, 20, 100].some(s => (window.activeDicePool[s] || 0) > 0);
  if (inputVal && (!hasPoolDice || inputVal !== _hubDicePoolSyncedValue)) {
    rollCustomFormula();
    return;
  }

  const mod = parseInt(document.getElementById('dice-pool-mod')?.value) || 0;
  const parts = [];
  const dice3dList = [];
  const rollBreakdown = [];
  let sumOfDice = 0;
  let hasD20Crit = false;

  [4, 6, 8, 10, 12, 20, 100].forEach(s => {
    const count = window.activeDicePool[s] || 0;
    if (count > 0) {
      parts.push(`${count}d${s}`);
      const rolls = [];
      for (let i = 0; i < count; i++) {
        const r = Math.floor(Math.random() * s) + 1;
        rolls.push(r);
        sumOfDice += r;
        if (s === 20 && r === 20) hasD20Crit = true;
        if ([4, 6, 8, 10, 12, 20, 100].includes(s) && dice3dList.length < 6) {
          dice3dList.push({ type: 'd' + s, value: r });
        }
      }
      rollBreakdown.push(`${count}d${s} [${rolls.join(', ')}]`);
    }
  });

  if (parts.length === 0) {
    rollSingleDie(20);
    return;
  }

  let formulaStr = parts.join(' + ');
  if (mod !== 0) formulaStr += ` ${mod >= 0 ? '+' : '-'} ${Math.abs(mod)}`;
  const grandTotal = sumOfDice + mod;

  let breakdownStr = rollBreakdown.join(' + ');
  if (mod !== 0) breakdownStr += ` ${mod >= 0 ? '+' : '-'} ${Math.abs(mod)}`;

  const onDone = () => {
    addDiceHistoryEntry({
      title: `Dice Pool (${parts.join('+')})`,
      formula: formulaStr,
      breakdown: breakdownStr,
      total: grandTotal,
      isCrit: hasD20Crit,
      critInfo: hasD20Crit ? '• Natural 20!' : ''
    });
  };

  if (window.Dice3D && typeof Dice3D.roll === 'function' && dice3dList.length > 0) {
    try {
      Dice3D.roll(dice3dList, onDone);
    } catch (e) {
      onDone();
    }
  } else {
    onDone();
  }
}
window.rollDicePool = rollDicePool;

// ====================================================
// 4. Zar Rengi ve Palet Yönetimi (Calm Honeycomb + Material)
// ====================================================
let _activeHubDiceRole = 'body';
let _hubDiceHexOpen = false;
let _hubDiceHexTab = 'standard';
const HUB_DICE_MATERIAL_SHORT_LABELS = {
  metal: 'Forged Metal · Ultra Heavy',
  obsidian: 'Polished Obsidian · Heavy',
  crystal: 'Arcane Crystal · Medium-Heavy',
  bone: 'Ancient Ivory Bone · Medium',
  resin: 'Liquid Resin · Light',
  wood: 'Carved Hardwood · Ultra Light'
};

function _closeHubDiceMaterialMenu() {
  const menu = document.getElementById('calm-dice-material-menu');
  const btn = document.getElementById('calm-dice-material-btn');
  if (menu) menu.setAttribute('hidden', '');
  if (btn) btn.setAttribute('aria-expanded', 'false');
}

function _hubDiceHslToHex(h, s, l) {
  const sn = s / 100;
  const ln = l / 100;
  const a = sn * Math.min(ln, 1 - ln);
  const f = (n) => {
    const k = (n + h / 30) % 12;
    const c = ln - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(255 * c).toString(16).padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

function _hubDiceHexPts(cx, cy, r) {
  const pts = [];
  for (let i = 0; i < 6; i++) {
    const ang = (Math.PI / 180) * (60 * i - 30);
    pts.push(`${(cx + r * Math.cos(ang)).toFixed(2)},${(cy + r * Math.sin(ang)).toFixed(2)}`);
  }
  return pts.join(' ');
}

function _renderHubDiceHexHoneycomb(activeColor) {
  const host = document.getElementById('calm-dice-hex-standard');
  if (!host) return;
  const s = 8.4;
  const dx = Math.sqrt(3) * s;
  const dy = 1.5 * s;
  const cx0 = 112;
  const cy0 = 98;
  const maxR = 6;
  const cells = [];

  for (let r = -maxR; r <= maxR; r++) {
    const q1 = Math.max(-maxR, -r - maxR);
    const q2 = Math.min(maxR, -r + maxR);
    for (let q = q1; q <= q2; q++) {
      const dist = Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r));
      const x = cx0 + dx * (q + r / 2);
      const y = cy0 + dy * r;
      let hex = '#ffffff';
      if (dist > 0) {
        const px = x - cx0;
        const py = y - cy0;
        const hue = ((Math.atan2(py, px) * 180) / Math.PI + 300) % 360;
        const lightMap = [100, 88, 78, 67, 55, 42, 29];
        const satMap = [0, 90, 93, 95, 96, 92, 86];
        hex = _hubDiceHslToHex(hue, satMap[dist] || 90, lightMap[dist] || 50);
      }
      cells.push({ x, y, r: s * 0.98, hex });
    }
  }

  cells.push({ x: 30, y: 218, r: 15.5, hex: '#ffffff' });
  const topGrays = ['#ededed', '#d4d4d4', '#bababa', '#9e9e9e', '#828282', '#666666'];
  const botGrays = ['#e0e0e0', '#c7c7c7', '#adadad', '#919191', '#757575', '#525252', '#262626'];
  const gStart = 66;
  const gStep = dx * 0.98;
  topGrays.forEach((hex, idx) => {
    cells.push({ x: gStart + gStep * (idx + 0.5), y: 211, r: s * 0.96, hex });
  });
  botGrays.forEach((hex, idx) => {
    cells.push({ x: gStart + gStep * idx, y: 211 + dy * 0.96, r: s * 0.96, hex });
  });
  cells.push({ x: 194, y: 218, r: 15.5, hex: '#000000' });

  const actNorm = String(activeColor || '').toLowerCase().trim();
  let selectedCell = null;
  const polyHtml = cells.map(c => {
    const pts = _hubDiceHexPts(c.x, c.y, c.r);
    if (!selectedCell && c.hex.toLowerCase() === actNorm) selectedCell = c;
    return `<polygon class="calm-hex-cell" points="${pts}" fill="${c.hex}" data-action="dice:pick-palette-color" data-color="${c.hex}" data-color-name="${c.hex.toUpperCase()}"><title>${c.hex.toUpperCase()}</title></polygon>`;
  }).join('');
  const selOverlay = selectedCell
    ? `<polygon class="calm-hex-ring" points="${_hubDiceHexPts(selectedCell.x, selectedCell.y, selectedCell.r)}" /><polygon class="calm-hex-ring-inner" points="${_hubDiceHexPts(selectedCell.x, selectedCell.y, Math.max(2, selectedCell.r - 1.2))}" />`
    : '';
  host.innerHTML = `<svg class="calm-hex-svg" viewBox="0 0 224 242" role="img" aria-label="Hexagonal color palette">${polyHtml}${selOverlay}</svg>`;
}

function _applyHubRoleColorValue(color) {
  const clean = String(color || '').trim();
  if (!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(clean)) return false;
  const role = _activeHubDiceRole || 'body';
  if (role === 'body') {
    try { localStorage.setItem('dnd_dice_color', clean); } catch (e) {}
    if (window.Dice3D && typeof window.Dice3D.setDiceColor === 'function') window.Dice3D.setDiceColor(clean);
    updateDiceColorUI(clean);
  } else if (role === 'edge' && window.Dice3D && typeof window.Dice3D.setEdgeColor === 'function') {
    window.Dice3D.setEdgeColor(clean);
    const cfg = typeof window.Dice3D.getConfig === 'function' ? window.Dice3D.getConfig() : null;
    updateDiceColorUI((cfg && cfg.bodyColor) || '#851316');
  } else if (role === 'text' && window.Dice3D && typeof window.Dice3D.setTextColor === 'function') {
    window.Dice3D.setTextColor(clean);
    const cfg = typeof window.Dice3D.getConfig === 'function' ? window.Dice3D.getConfig() : null;
    updateDiceColorUI((cfg && cfg.bodyColor) || '#851316');
  } else if (role === 'swirl' && window.Dice3D && typeof window.Dice3D.setSwirlColor === 'function') {
    window.Dice3D.setSwirlColor(clean);
  }
  syncDiceCustomPopoverUI();
  return true;
}

function _syncHubDiceCardAutoExpand(isOpen) {
  const card = document.getElementById('hub-inline-dice-card');
  if (!card) return;
  if (isOpen) {
    card.classList.add('is-color-open');
    card.style.height = 'auto';
  } else {
    card.classList.remove('is-color-open');
    card.style.height = '';
    if (typeof window.syncHubEqualCardHeights === 'function') {
      window.syncHubEqualCardHeights();
    }
  }
}

function toggleDiceColorPopover(event) {
  if (event) event.stopPropagation();
  const popover = document.getElementById('dice-color-popover');
  if (popover) {
    const isHiddenNow = popover.classList.toggle('hidden');
    if (isHiddenNow) {
      _closeHubDiceMaterialMenu();
      _hubDiceHexOpen = false;
      _syncHubDiceCardAutoExpand(false);
    } else {
      syncDiceCustomPopoverUI();
      _syncHubDiceCardAutoExpand(true);
    }
  }
}
window.toggleDiceColorPopover = toggleDiceColorPopover;

function selectDiceColor(color, colorName) {
  if (!color) return;
  color = color.trim();
  if (!color.startsWith('#')) color = '#' + color;

  try {
    localStorage.setItem('dnd_dice_color', color);
  } catch (e) {}

  if (window.Dice3D && typeof window.Dice3D.setDiceColor === 'function') {
    window.Dice3D.setDiceColor(color);
  }

  updateDiceColorUI(color);
  syncDiceCustomPopoverUI();
}
window.selectDiceColor = selectDiceColor;
window.setDiceColor = selectDiceColor;

function updateDiceColorUI(hexColor) {
  if (!hexColor) return;
  if (!hexColor.startsWith('#')) hexColor = '#' + hexColor;

  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.style.setProperty('--calm-dice-color', hexColor);
  }

  const dot = document.getElementById('dice-color-preview-dot');
  if (dot) dot.style.backgroundColor = hexColor;

  const customInput = document.getElementById('dice-custom-color-input');
  if (customInput) customInput.value = hexColor;

  const rollBtn = document.getElementById('dice-roll-pool-btn');
  if (rollBtn) {
    const cfg = (window.Dice3D && typeof window.Dice3D.getConfig === 'function')
      ? window.Dice3D.getConfig()
      : null;
    let r = 133, g = 19, b = 22;
    if (hexColor.length >= 7) {
      r = parseInt(hexColor.slice(1, 3), 16) || 0;
      g = parseInt(hexColor.slice(3, 5), 16) || 0;
      b = parseInt(hexColor.slice(5, 7), 16) || 0;
    }
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    const isLight = lum > 0.62;
    const lighter = `rgb(${Math.min(255, Math.round(r * 1.35 + 25))}, ${Math.min(255, Math.round(g * 1.35 + 25))}, ${Math.min(255, Math.round(b * 1.35 + 25))})`;
    const darker = `rgb(${Math.max(0, Math.round(r * 0.7 - 20))}, ${Math.max(0, Math.round(g * 0.7 - 20))}, ${Math.max(0, Math.round(b * 0.7 - 20))})`;

    rollBtn.style.background = `linear-gradient(135deg, ${lighter}, ${hexColor} 50%, ${darker})`;
    rollBtn.style.borderColor = (cfg && cfg.edgeColor) ? cfg.edgeColor : lighter;
    rollBtn.style.boxShadow = 'none';

    if (isLight) {
      rollBtn.style.color = '#0f172a';
      rollBtn.style.textShadow = 'none';
    } else {
      rollBtn.style.color = '#ffffff';
      rollBtn.style.textShadow = '0 1px 2px rgba(0,0,0,0.45)';
    }
  }
}
window.updateDiceColorUI = updateDiceColorUI;

function syncDiceCustomPopoverUI() {
  const cfg = (window.Dice3D && typeof window.Dice3D.getConfig === 'function')
    ? window.Dice3D.getConfig()
    : { material: 'obsidian', bodyColor: '#851316', swirlColor: '#072a36', edgeColor: '#f5a623', textColor: '#f5a623' };

  const matKey = cfg.material || 'obsidian';
  const matSel = document.getElementById('dice-material-select');
  if (matSel) matSel.value = matKey;
  const matLbl = document.getElementById('calm-dice-material-label');
  if (matLbl) matLbl.textContent = HUB_DICE_MATERIAL_SHORT_LABELS[matKey] || matKey;
  document.querySelectorAll('#calm-dice-material-menu .calm-dice-mat-opt').forEach(btn => {
    btn.classList.toggle('is-active', btn.getAttribute('data-material') === matKey);
  });

  const bodyIn = document.getElementById('dice-custom-color-input');
  if (bodyIn && cfg.bodyColor) bodyIn.value = cfg.bodyColor;
  const edgeIn = document.getElementById('dice-edge-color-input');
  if (edgeIn && cfg.edgeColor) edgeIn.value = cfg.edgeColor;
  const textIn = document.getElementById('dice-text-color-input');
  if (textIn && cfg.textColor) textIn.value = cfg.textColor;
  const swirlIn = document.getElementById('dice-swirl-color-input');
  if (swirlIn && cfg.swirlColor) swirlIn.value = cfg.swirlColor;

  const dotMap = { body: cfg.bodyColor, edge: cfg.edgeColor, text: cfg.textColor, swirl: cfg.swirlColor };
  Object.entries(dotMap).forEach(([role, col]) => {
    const dot = document.getElementById(`dice-role-dot-${role}`);
    if (dot && col) dot.style.backgroundColor = col;
  });
  if (_activeHubDiceRole === 'swirl' && matKey !== 'resin') _activeHubDiceRole = 'body';
  document.querySelectorAll('#dice-color-popover .calm-dice-role-btn').forEach(btn => {
    const isAct = btn.getAttribute('data-role') === _activeHubDiceRole;
    btn.classList.toggle('is-active', isAct);
    btn.setAttribute('aria-selected', isAct ? 'true' : 'false');
  });

  const swirlWrap = document.getElementById('dice-swirl-color-wrap');
  if (swirlWrap) {
    swirlWrap.classList.toggle('hidden', matKey !== 'resin');
  }

  const activeCol = String(dotMap[_activeHubDiceRole] || '#851316');
  const hexPanel = document.getElementById('calm-dice-hex-panel');
  if (hexPanel) {
    if (_hubDiceHexOpen) hexPanel.removeAttribute('hidden');
    else hexPanel.setAttribute('hidden', '');
  }
  document.querySelectorAll('#calm-dice-hex-panel .calm-dice-hex-tab').forEach(tBtn => {
    const isAct = tBtn.getAttribute('data-tab') === _hubDiceHexTab;
    tBtn.classList.toggle('is-active', isAct);
    tBtn.setAttribute('aria-selected', isAct ? 'true' : 'false');
  });
  const stdPane = document.getElementById('calm-dice-hex-standard');
  const cusPane = document.getElementById('calm-dice-hex-custom');
  if (stdPane) {
    if (_hubDiceHexTab === 'standard') stdPane.removeAttribute('hidden');
    else stdPane.setAttribute('hidden', '');
  }
  if (cusPane) {
    if (_hubDiceHexTab === 'custom') cusPane.removeAttribute('hidden');
    else cusPane.setAttribute('hidden', '');
  }
  if (_hubDiceHexOpen && _hubDiceHexTab === 'standard') {
    _renderHubDiceHexHoneycomb(activeCol);
  }
  const natCol = document.getElementById('calm-dice-native-color');
  const hexTxt = document.getElementById('calm-dice-hex-input');
  const custPrev = document.getElementById('calm-dice-custom-preview');
  if (natCol && /^#[0-9a-f]{6}$/i.test(activeCol)) natCol.value = activeCol;
  if (hexTxt) hexTxt.value = activeCol.toUpperCase();
  if (custPrev) custPrev.style.backgroundColor = activeCol;
}

function selectDiceMaterial(materialId) {
  if (!materialId || !window.Dice3D || typeof window.Dice3D.setMaterial !== 'function') return;
  window.Dice3D.setMaterial(materialId);
  const matDef = window.DICE_V2_MATERIALS && window.DICE_V2_MATERIALS[materialId];
  if (matDef) {
    if (typeof window.Dice3D.setBodyColor === 'function') window.Dice3D.setBodyColor(matDef.defaultBody);
    if (matDef.defaultSwirl && typeof window.Dice3D.setSwirlColor === 'function') window.Dice3D.setSwirlColor(matDef.defaultSwirl);
    if (typeof window.Dice3D.setEdgeColor === 'function') window.Dice3D.setEdgeColor(matDef.defaultEdge);
    if (typeof window.Dice3D.setTextColor === 'function') window.Dice3D.setTextColor(matDef.defaultText || matDef.defaultEdge);
    updateDiceColorUI(matDef.defaultBody);
  }
  syncDiceCustomPopoverUI();
}

function initDiceColor() {
  let savedColor = '#851316';
  try {
    if (typeof localStorage !== 'undefined') {
      savedColor = localStorage.getItem('dnd_dice_color') || (window.Dice3D && typeof window.Dice3D.getDiceColor === 'function' ? window.Dice3D.getDiceColor() : '#851316');
    }
  } catch (e) {}
  if (window.Dice3D && typeof window.Dice3D.setDiceColor === 'function') {
    window.Dice3D.setDiceColor(savedColor);
  }
  updateDiceColorUI(savedColor);
  syncDiceCustomPopoverUI();
}
window.initDiceColor = initDiceColor;

document.addEventListener('click', function(e) {
  const matMenu = document.getElementById('calm-dice-material-menu');
  if (matMenu && !matMenu.hasAttribute('hidden')) {
    if (!e.target || !e.target.closest || !e.target.closest('.calm-dice-mat-wrap')) {
      _closeHubDiceMaterialMenu();
    }
  }
  const popover = document.getElementById('dice-color-popover');
  const btn = document.getElementById('dice-color-btn');
  if (popover && !popover.classList.contains('hidden')) {
    if (!popover.contains(e.target) && (!btn || !btn.contains(e.target))) {
      popover.classList.add('hidden');
      _closeHubDiceMaterialMenu();
      _hubDiceHexOpen = false;
      _syncHubDiceCardAutoExpand(false);
    }
  }
});

document.addEventListener('keydown', function(e) {
  if (!e || e.key !== 'Escape') return;
  const matMenu = document.getElementById('calm-dice-material-menu');
  if (matMenu && !matMenu.hasAttribute('hidden')) {
    _closeHubDiceMaterialMenu();
    return;
  }
  if (_hubDiceHexOpen) {
    _hubDiceHexOpen = false;
    syncDiceCustomPopoverUI();
    return;
  }
  const popover = document.getElementById('dice-color-popover');
  if (popover && !popover.classList.contains('hidden')) {
    popover.classList.add('hidden');
    _syncHubDiceCardAutoExpand(false);
  }
});

// ====================================================
// 5. Zar Geçmişi (History) ve Son Sonuç Kartı
// ====================================================
function loadDiceHistory() {
  try {
    const saved = localStorage.getItem('dnd_dice_history');
    if (saved) {
      window.diceRollHistory = JSON.parse(saved);
    }
  } catch (e) {
    window.diceRollHistory = [];
  }
}
window.loadDiceHistory = loadDiceHistory;

function addDiceHistoryEntry(entry, triggerToast = true) {
  if (!entry) return;
  const now = new Date();
  const timeStr = now.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

  const record = {
    id: 'roll_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
    title: entry.title || 'Dice Roll',
    formula: entry.formula || '',
    breakdown: entry.breakdown || '',
    total: entry.total !== undefined ? entry.total : 0,
    timestamp: timeStr,
    isCrit: !!entry.isCrit,
    critDamage: entry.critDamage || null,
    critInfo: entry.critInfo || '',
    icon: entry.icon || '⚡'
  };

  window.diceRollHistory.unshift(record);
  if (window.diceRollHistory.length > 100) {
    window.diceRollHistory = window.diceRollHistory.slice(0, 100);
  }
  try {
    localStorage.setItem('dnd_dice_history', JSON.stringify(window.diceRollHistory));
  } catch (e) {}

  updateLastResultCard(record);
  renderDiceHistory();

  if (triggerToast && typeof showHubDiceToast === 'function') {
    showHubDiceToast({
      charName: record.title,
      checkLabel: record.formula || 'Dice Roll',
      icon: record.icon || '⚡',
      iconBg: record.isCrit ? 'bg-amber-900/60 text-amber-300 border border-amber-500/40' : 'bg-indigo-900/40 text-indigo-300 border border-indigo-500/40',
      badgeBg: record.isCrit ? 'bg-amber-950/90 text-amber-300 border border-amber-500/40' : 'bg-slate-700/80 text-slate-200 border border-slate-600/50',
      d20: record.total,
      mod: 0,
      modStr: '',
      total: record.total,
      isNat20: record.isCrit,
      isNat1: false
    });
  }
}
window.addDiceHistoryEntry = addDiceHistoryEntry;

async function clearDiceHistory() {
  const ok = await DnDUI.confirm('Are you sure you want to clear the entire roll history?', { title: 'Clear Roll History', confirmLabel: 'Clear', cancelLabel: 'Cancel', tone: 'danger' });
  if (!ok) return;
  window.diceRollHistory = [];
  try {
    localStorage.removeItem('dnd_dice_history');
  } catch (e) {}
  renderDiceHistory();
}
window.clearDiceHistory = clearDiceHistory;

function updateLastResultCard(record) {
  const labelEl = document.getElementById('dice-last-label');
  const breakdownEl = document.getElementById('dice-last-breakdown');
  const totalEl = document.getElementById('dice-last-total');
  const critBadge = document.getElementById('dice-last-crit-badge');
  const iconEl = document.getElementById('dice-last-icon');

  if (labelEl) labelEl.textContent = `${record.title} [${record.timestamp}]`;
  if (breakdownEl) breakdownEl.textContent = `${record.formula ? record.formula + ': ' : ''}${record.breakdown} ${record.critInfo || ''}`;
  if (totalEl) totalEl.textContent = record.total;

  if (iconEl) {
    const str = ((record.formula || '') + ' ' + (record.title || '') + ' ' + (record.breakdown || '')).toLowerCase();
    let dieType = '20';
    if (str.includes('d4')) dieType = '4';
    else if (str.includes('d6')) dieType = '6';
    else if (str.includes('d8')) dieType = '8';
    else if (str.includes('d100')) dieType = '100';
    else if (str.includes('d10')) dieType = '10';
    else if (str.includes('d12')) dieType = '12';
    else if (str.includes('d20')) dieType = '20';

    const dieColor = { '4': 'text-emerald-300', '6': 'text-sky-300', '8': 'text-indigo-300', '10': 'text-purple-300', '12': 'text-rose-300', '20': 'text-amber-300', '100': 'text-teal-300' }[dieType];
    iconEl.innerHTML = getDiceIconSvg(dieType, `w-7 h-7 inline-block ${dieColor}`);
  }

  if (critBadge) {
    if (record.isCrit) {
      critBadge.classList.remove('hidden');
      critBadge.textContent = record.critDamage ? `⚡ CRITICAL! (${record.critDamage} Damage)` : '⚡ CRITICAL THREAT!';
    } else {
      critBadge.classList.add('hidden');
    }
  }
}
window.updateLastResultCard = updateLastResultCard;

function renderDiceHistory() {
  const listEl = document.getElementById('dice-history-list');
  const countEl = document.getElementById('dice-history-count');
  if (!listEl) return;

  if (!Array.isArray(window.diceRollHistory) || window.diceRollHistory.length === 0) {
    loadDiceHistory();
  }

  const list = window.diceRollHistory || [];
  if (countEl) countEl.textContent = `${list.length} Rolls`;

  if (list.length === 0) {
    listEl.innerHTML = `
      <div class="text-center py-8 text-slate-500 text-xs font-medium">
        No dice rolls recorded yet. Use the roller above to roll custom dice.
      </div>
    `;
    return;
  }

  // Same row layout as the character sheet's Dice tab; every stored string is escaped, the reroll button is
  // handled by the delegated [data-hub-dice] click listener below (no inline handler).
  listEl.innerHTML = list.map(item => {
    const critClass = item.isCrit ? 'is-crit' : '';
    const critBadge = item.isCrit
      ? `<span class="inline-flex items-center rounded px-1.5 py-0.5 bg-rose-600 text-white font-black text-[10px] uppercase leading-tight">⚡ CRITICAL ${item.critDamage ? '(' + escapeFormulaHtml(item.critDamage) + ' Dmg)' : ''}</span>`
      : '';

    return `
      <div class="hub-dice-hist-row ${critClass}">
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-2 flex-wrap">
            <span class="text-xs font-bold text-slate-100">${escapeFormulaHtml(item.title)}</span>
            <span class="text-[10px] text-slate-400 calm-num">${escapeFormulaHtml(item.timestamp)}</span>
            ${critBadge}
          </div>
          <div class="text-[11px] text-slate-300 calm-num mt-0.5 break-words">
            ${item.formula ? `<span class="text-indigo-300 font-bold">${escapeFormulaHtml(item.formula)}</span> ➔ ` : ''}${escapeFormulaHtml(item.breakdown)}
          </div>
        </div>
        <div class="flex items-center gap-2 shrink-0">
          <div class="text-right">
            <div class="text-lg font-black ${item.isCrit ? 'text-rose-400' : 'text-slate-100'} calm-num leading-none">
              ${escapeFormulaHtml(item.total)}
            </div>
          </div>
          ${item.formula ? `
            <button type="button" data-hub-dice="reroll" data-formula="${escapeFormulaHtml(item.formula)}"
                    title="Reroll this formula" aria-label="Reroll this formula"
                    class="hub-icon-btn">
              🔄
            </button>
          ` : ''}
        </div>
      </div>
    `;
  }).join('');
}
window.renderDiceHistory = renderDiceHistory;

// ====================================================
// 6. Serbest Formül & Hedefli Zar Motoru
// ====================================================
const DEFAULT_FORMULA_TEMPLATES = [
  { name: 'Target:21 B:+4 (1d6+3 19-20x2)', formula: 'Target:21 Bonus:4 Dice:1d6+3 19-20x2' },
  { name: 'Fireball (8d6)', formula: '8d6' },
  { name: 'd20 Check (+8)', formula: '1d20+8' },
  { name: 'Percentile Roll (1d100)', formula: '1d100' }
];

function escapeFormulaHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function loadFormulaTemplates() {
  try {
    const saved = localStorage.getItem('dnd_custom_dice_templates');
    if (saved !== null) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (e) { if (typeof reportError === 'function') reportError('Dice formula templates load', e); }
  const initial = [...DEFAULT_FORMULA_TEMPLATES];
  try {
    localStorage.setItem('dnd_custom_dice_templates', JSON.stringify(initial));
  } catch (e) {}
  return initial;
}

function saveFormulaTemplates(templates) {
  try {
    localStorage.setItem('dnd_custom_dice_templates', JSON.stringify(templates));
  } catch (e) {}
  renderCustomTemplates();
}

function resetFormulaTemplates() {
  saveFormulaTemplates([...DEFAULT_FORMULA_TEMPLATES]);
}
window.resetFormulaTemplates = resetFormulaTemplates;

function renderCustomTemplates() {
  const container = document.getElementById('dice-custom-templates-container');
  if (!container) return;

  const templates = loadFormulaTemplates();
  if (templates.length === 0) {
    container.innerHTML = `
      <div class="text-xs text-slate-500 py-1 flex items-center gap-2">
        <span>No saved templates.</span>
        <button type="button" data-hub-dice="reset-templates" class="text-indigo-400 hover:text-indigo-200 underline cursor-pointer text-xs font-medium">Restore Defaults</button>
      </div>
    `;
    return;
  }

  container.innerHTML = templates.map((t, idx) => {
    const lowerFormula = (t.formula || '').toLowerCase();
    const isTarget = lowerFormula.includes('target') || lowerFormula.includes('hedef');
    const targetCls = isTarget ? 'is-target' : '';

    return `
      <div class="hub-dice-tpl-chip ${targetCls} calm-num group">
        <button type="button" data-hub-dice="apply-template" data-formula="${escapeFormulaHtml(t.formula)}" class="min-w-0 px-2 py-1 text-left truncate hover:underline cursor-pointer" title="${escapeFormulaHtml(t.formula)}">
          ${escapeFormulaHtml(t.name || t.formula)}
        </button>
        <button type="button" data-hub-dice="delete-template" data-tpl-idx="${idx}" aria-label="Delete Template" class="shrink-0 px-1.5 py-1 text-slate-500 hover:text-rose-400 opacity-60 group-hover:opacity-100 transition cursor-pointer text-xs font-bold" title="Delete Template">
          &times;
        </button>
      </div>
    `;
  }).join('');
}
window.renderCustomTemplates = renderCustomTemplates;

function applyFormulaTemplate(str) {
  clearDicePoolCountsOnly();
  const input = document.getElementById('dice-custom-formula-input');
  if (input) {
    input.value = str;
    input.focus();
  }
}
window.applyFormulaTemplate = applyFormulaTemplate;

async function saveCurrentFormulaTemplate() {
  const input = document.getElementById('dice-custom-formula-input');
  const formula = (input?.value || '').trim();
  if (!formula) {
    notify('Please enter a dice expression in the formula field first.\ne.g. Target:21 Bonus:4 Dice:1d6+3 19-20x2', 'warning');
    return;
  }

  const defaultName = formula.length > 28 ? formula.slice(0, 25) + '...' : formula;
  const name = await DnDUI.prompt('Enter a name for this dice template:', defaultName, { title: 'Save Dice Template', confirmLabel: 'Save' });
  if (!name || !name.trim()) return;

  const templates = loadFormulaTemplates();
  templates.push({
    name: name.trim(),
    formula: formula,
    isCustom: true
  });
  saveFormulaTemplates(templates);
}
window.saveCurrentFormulaTemplate = saveCurrentFormulaTemplate;

function deleteFormulaTemplate(index) {
  const templates = loadFormulaTemplates();
  if (index >= 0 && index < templates.length) {
    templates.splice(index, 1);
    saveFormulaTemplates(templates);
  }
}
window.deleteFormulaTemplate = deleteFormulaTemplate;

function parseAndRollDiceFormula(inputStr) {
  const raw = (inputStr || '').trim();
  if (!raw) return null;

  let critThreatStart = 20;
  let critThreatEnd = 20;
  let critMultiplier = 2;
  let hasCritNotation = false;

  let cleanStr = raw;
  const critRangeMatch = cleanStr.match(/(\d+)\s*-\s*(\d+)\s*(?:[xX*\/]\s*(\d+))?/);
  if (critRangeMatch) {
    hasCritNotation = true;
    critThreatStart = parseInt(critRangeMatch[1]);
    critThreatEnd = parseInt(critRangeMatch[2]);
    if (critRangeMatch[3]) critMultiplier = parseInt(critRangeMatch[3]);
    cleanStr = cleanStr.replace(critRangeMatch[0], '');
  } else {
    const critMultMatch = cleanStr.match(/(?:[xX*\/]\s*(\d+))/);
    if (critMultMatch) {
      hasCritNotation = true;
      critMultiplier = parseInt(critMultMatch[1]);
      cleanStr = cleanStr.replace(critMultMatch[0], '');
    }
  }

  cleanStr = cleanStr.trim() || '1d20';

  const regex = /([+-]?\s*\d*d\d+|[+-]?\s*\d+)/gi;
  const matches = cleanStr.match(regex);
  if (!matches || matches.length === 0) return null;

  let grandTotal = 0;
  const diceGroups = [];
  const modifiers = [];
  let primaryCheckVal = null;

  matches.forEach(token => {
    const cleanToken = token.replace(/\s+/g, '');
    const sign = cleanToken.startsWith('-') ? -1 : 1;
    const unsigned = cleanToken.replace(/^[+-]/, '');

    if (unsigned.includes('d') || unsigned.includes('D')) {
      const parts = unsigned.toLowerCase().split('d');
      const count = parts[0] === '' ? 1 : Math.min(100, Math.max(1, parseInt(parts[0]) || 1));
      const sides = Math.max(1, parseInt(parts[1]) || 6);

      const rolls = [];
      let groupSum = 0;
      for (let i = 0; i < count; i++) {
        const r = Math.floor(Math.random() * sides) + 1;
        rolls.push(r);
        groupSum += r;
        if (sides === 20 && primaryCheckVal === null) {
          primaryCheckVal = r;
        }
      }
      if (primaryCheckVal === null && rolls.length > 0) {
        primaryCheckVal = rolls[0];
      }

      grandTotal += groupSum * sign;
      diceGroups.push({
        notation: `${sign < 0 ? '-' : ''}${count}d${sides}`,
        count,
        sides,
        rolls,
        sum: groupSum,
        sign
      });
    } else {
      const val = parseInt(unsigned) || 0;
      grandTotal += val * sign;
      modifiers.push(val * sign);
    }
  });

  let isCrit = false;
  if (hasCritNotation && primaryCheckVal !== null) {
    if (primaryCheckVal >= critThreatStart && primaryCheckVal <= critThreatEnd) {
      isCrit = true;
    }
  }

  return {
    rawInput: raw,
    cleanStr,
    diceGroups,
    modifiers,
    grandTotal,
    hasCritNotation,
    critThreatStart,
    critThreatEnd,
    critMultiplier,
    isCrit,
    critDamage: isCrit ? grandTotal * critMultiplier : null,
    timestamp: new Date().toLocaleTimeString('tr-TR')
  };
}

function executeTargetAttackRoll(rawInput, hedefMatch) {
  const hedef = parseInt(hedefMatch[1]);
  const bonusMatch = rawInput.match(/(?:bonus|atk|mod)\s*[:=]\s*([+-]?\s*\d+)/i);
  const bonusVal = bonusMatch ? parseInt(bonusMatch[1].replace(/\s+/g, '')) : 0;

  const zarMatch = rawInput.match(/(?:zar|dice|dmg|hasar)\s*[:=]\s*([^;,\n]+)/i);
  let rawDamageStr = '';
  if (zarMatch) {
    rawDamageStr = zarMatch[1]
      .replace(/(?:hedef|target|dc|ac)\s*[:=]\s*\d+/ig, '')
      .replace(/(?:bonus|atk|mod)\s*[:=]\s*[+-]?\s*\d+/ig, '')
      .trim();
  } else {
    rawDamageStr = rawInput
      .replace(/(?:hedef|target|dc|ac)\s*[:=]\s*\d+/ig, '')
      .replace(/(?:bonus|atk|mod)\s*[:=]\s*[+-]?\s*\d+/ig, '')
      .trim();
  }
  if (!rawDamageStr) rawDamageStr = '1d6';

  let threatMin = 20, threatMax = 20, critMult = 2;
  let damageDiceStr = rawDamageStr;

  const critRangeMatch = damageDiceStr.match(/(\d+)\s*-\s*(\d+)\s*(?:[xX*\/]\s*(\d+))?/);
  if (critRangeMatch) {
    threatMin = parseInt(critRangeMatch[1]);
    threatMax = parseInt(critRangeMatch[2]);
    if (critRangeMatch[3]) critMult = parseInt(critRangeMatch[3]);
    damageDiceStr = damageDiceStr.replace(critRangeMatch[0], '').trim();
  } else {
    const critMultMatch = damageDiceStr.match(/(?:[xX*\/]\s*(\d+))/);
    if (critMultMatch) {
      critMult = parseInt(critMultMatch[1]);
      damageDiceStr = damageDiceStr.replace(critMultMatch[0], '').trim();
    }
  }
  if (!damageDiceStr) damageDiceStr = '1d6';

  const d20 = Math.floor(Math.random() * 20) + 1;
  const attackTotal = d20 + bonusVal;
  const isNat1 = (d20 === 1);
  const isNat20 = (d20 === 20);

  let isHit = false;
  if (isNat1) isHit = false;
  else if (isNat20) isHit = true;
  else isHit = (attackTotal >= hedef);

  const isThreat = isHit && (d20 >= threatMin && d20 <= threatMax);
  let isCritConfirmed = false;
  let confirmD20 = null;
  let confirmTotal = null;
  let confirmDetails = '';

  if (isThreat) {
    confirmD20 = Math.floor(Math.random() * 20) + 1;
    confirmTotal = confirmD20 + bonusVal;
    if (confirmD20 === 20 || confirmTotal >= hedef) {
      isCritConfirmed = true;
      confirmDetails = ` • Confirm: d20 [${confirmD20}] ${bonusVal >= 0 ? '+' : ''}${bonusVal} = ${confirmTotal} >= ${hedef} (CONFIRMED!)`;
    } else {
      isCritConfirmed = false;
      confirmDetails = ` • Confirm: d20 [${confirmD20}] ${bonusVal >= 0 ? '+' : ''}${bonusVal} = ${confirmTotal} < ${hedef} (Not Confirmed, Normal Hit)`;
    }
  }

  const dmgRegex = /([+-]?\s*\d*d\d+|[+-]?\s*\d+)/gi;
  const dmgMatches = damageDiceStr.match(dmgRegex) || ['1d6'];
  let baseDmgTotal = 0;
  const dmgBreakdownList = [];
  const dmg3dDice = [];

  dmgMatches.forEach(token => {
    const cleanToken = token.replace(/\s+/g, '');
    const sign = cleanToken.startsWith('-') ? -1 : 1;
    const unsigned = cleanToken.replace(/^[+-]/, '');
    if (unsigned.includes('d') || unsigned.includes('D')) {
      const parts = unsigned.toLowerCase().split('d');
      const count = parts[0] === '' ? 1 : Math.min(50, Math.max(1, parseInt(parts[0]) || 1));
      const sides = Math.max(1, parseInt(parts[1]) || 6);
      const rolls = [];
      let gSum = 0;
      for (let i = 0; i < count; i++) {
        const r = Math.floor(Math.random() * sides) + 1;
        rolls.push(r);
        gSum += r;
        if (isHit && [4, 6, 8, 10, 12, 20].includes(sides) && dmg3dDice.length < 5) {
          dmg3dDice.push({ type: 'd' + sides, value: r });
        }
      }
      baseDmgTotal += gSum * sign;
      dmgBreakdownList.push(`${sign < 0 ? '-' : ''}${count}d${sides} [${rolls.join(', ')}]`);
    } else {
      const val = parseInt(unsigned) || 0;
      baseDmgTotal += val * sign;
      dmgBreakdownList.push(`${val * sign >= 0 ? '+' : ''}${val * sign}`);
    }
  });

  const baseDmgBreakdown = dmgBreakdownList.join(' ');
  let finalDamage = 0;
  if (!isHit) finalDamage = 0;
  else if (isHit && !isCritConfirmed) finalDamage = Math.max(0, baseDmgTotal);
  else if (isHit && isCritConfirmed) finalDamage = Math.max(0, baseDmgTotal) * critMult;

  const dice3dList = [{ type: 'd20', value: d20 }];
  if (confirmD20 !== null) dice3dList.push({ type: 'd20', value: confirmD20 });
  if (isHit && dmg3dDice.length > 0) dice3dList.push(...dmg3dDice);

  const bonusStr = (bonusVal >= 0 ? '+' : '') + bonusVal;

  const onDone = () => {
    if (!isHit) {
      addDiceHistoryEntry({
        title: `Targeted Attack: Miss (vs AC/DC ${hedef})`,
        formula: `d20${bonusStr} vs Target ${hedef} (${rawDamageStr})`,
        breakdown: `Attack: d20 [${d20}] ${bonusStr} = ${attackTotal} vs AC/DC ${hedef} ❌ MISS${isNat1 ? ' (Natural 1!)' : ''}`,
        total: 0,
        isCrit: false,
        critInfo: '• Miss (0 Damage)'
      });
    } else if (isHit && !isCritConfirmed) {
      addDiceHistoryEntry({
        title: `Targeted Attack: Hit (${finalDamage} Damage)`,
        formula: `d20${bonusStr} vs Target ${hedef} (${rawDamageStr})`,
        breakdown: `Attack: d20 [${d20}] ${bonusStr} = ${attackTotal} vs AC/DC ${hedef} (Hit)${confirmDetails} • Damage: ${baseDmgBreakdown} = ${finalDamage} Damage`,
        total: finalDamage,
        isCrit: false,
        critInfo: '• Hit'
      });
    } else {
      addDiceHistoryEntry({
        title: `⚡ CRITICAL HIT! (${finalDamage} Damage)`,
        formula: `d20${bonusStr} vs Target ${hedef} (${rawDamageStr})`,
        breakdown: `Attack: d20 [${d20}] ${bonusStr} = ${attackTotal} vs AC/DC ${hedef} (Threat: ${threatMin}-${threatMax})${confirmDetails} • Damage: (${baseDmgBreakdown}) x ${critMult} = ${finalDamage} Damage!`,
        total: finalDamage,
        isCrit: true,
        critDamage: finalDamage,
        critInfo: `• ⚡ Critical (${threatMin}-${threatMax}x${critMult}): ${finalDamage} Damage!`
      });
    }
  };

  if (window.Dice3D && typeof Dice3D.roll === 'function' && dice3dList.length > 0) {
    try {
      Dice3D.roll(dice3dList, onDone);
    } catch (e) {
      onDone();
    }
  } else {
    onDone();
  }
}

function executeStandardCustomFormula(val) {
  const parsed = parseAndRollDiceFormula(val);
  if (!parsed) {
    notify('Invalid dice formula. Valid format examples:\n• Target:21 Bonus:4 Dice:1d6+3 19-20x2\n• 12d6+45 18-20x2\n• 3d6+5\n• 8d6', 'warning');
    return;
  }

  const breakdownParts = parsed.diceGroups.map(g => `${g.notation}: [${g.rolls.join(', ')}]`);
  if (parsed.modifiers.length > 0) {
    const modSum = parsed.modifiers.reduce((a, b) => a + b, 0);
    if (modSum !== 0) {
      breakdownParts.push(`${modSum >= 0 ? '+' : ''}${modSum}`);
    }
  }

  const dice3dList = [];
  parsed.diceGroups.forEach(g => {
    if ([4, 6, 8, 10, 12, 20, 100].includes(g.sides)) {
      g.rolls.forEach(r => {
        if (dice3dList.length < 6) {
          dice3dList.push({ type: 'd' + g.sides, value: r });
        }
      });
    }
  });

  const onDone = () => {
    let critInfo = '';
    if (parsed.hasCritNotation) {
      if (parsed.isCrit) {
        critInfo = `• ⚡ Critical (${parsed.critThreatStart}-${parsed.critThreatEnd}x${parsed.critMultiplier}): ${parsed.critDamage} Damage!`;
      } else {
        critInfo = `• Threat (${parsed.critThreatStart}-${parsed.critThreatEnd}) not triggered`;
      }
    }

    addDiceHistoryEntry({
      title: `Custom Formula (${val})`,
      formula: val,
      breakdown: breakdownParts.join(' • '),
      total: parsed.grandTotal,
      isCrit: parsed.isCrit,
      critDamage: parsed.critDamage,
      critInfo: critInfo
    });
  };

  if (window.Dice3D && typeof Dice3D.roll === 'function' && dice3dList.length > 0) {
    try {
      Dice3D.roll(dice3dList, onDone);
    } catch (e) {
      onDone();
    }
  } else {
    onDone();
  }
}

function rollCustomFormula() {
  const input = document.getElementById('dice-custom-formula-input');
  const val = (input?.value || '').trim();
  if (!val) {
    notify('Please enter a dice formula (e.g. Target:21 Bonus:4 Dice:1d6+3 19-20x2 or 3d6+5)', 'warning');
    return;
  }

  const hedefMatch = val.match(/(?:hedef|target|dc|ac)\s*[:=]\s*(\d+)/i);
  if (hedefMatch) {
    executeTargetAttackRoll(val, hedefMatch);
    return;
  }

  executeStandardCustomFormula(val);
}
window.rollCustomFormula = rollCustomFormula;

// Sayfa yüklendiğinde inline panel bileşenlerini ve renk seçiciyi ilklendir
window.addEventListener('DOMContentLoaded', () => {
  if (typeof initDiceColor === 'function') initDiceColor();
  if (typeof updateDicePoolDisplay === 'function') updateDicePoolDisplay();
  if (typeof renderDiceHistory === 'function') renderDiceHistory();
  if (typeof renderCustomTemplates === 'function') renderCustomTemplates();
  const poolModEl = document.getElementById('dice-pool-mod');
  if (poolModEl && !poolModEl.dataset.wheelWired) {
    poolModEl.dataset.wheelWired = '1';
    poolModEl.addEventListener('wheel', handlePoolModWheel, { passive: false });
  }
  // Restore persisted open/closed state for the collapsible Custom Formula & Targeted Roll drawer (default: closed).
  try {
    localStorage.removeItem('hub_dice_adv_open');
    setHubFormulaDrawerOpen(localStorage.getItem('hub_dice_formula_open') === '1', false);
  } catch (e) {}
});

function setHubFormulaDrawerOpen(isOpen, persist = true) {
  const body = document.getElementById('hub-formula-drawer-body');
  const toggle = document.getElementById('hub-formula-drawer-toggle');
  const icon = document.getElementById('hub-formula-drawer-icon');
  if (!body) return;
  body.classList.toggle('hidden', !isOpen);
  if (toggle) toggle.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
  if (icon) icon.style.transform = isOpen ? 'rotate(180deg)' : 'rotate(0deg)';
  if (persist) {
    try { localStorage.setItem('hub_dice_formula_open', isOpen ? '1' : '0'); } catch (e) {}
  }
}

function toggleHubFormulaDrawer() {
  const body = document.getElementById('hub-formula-drawer-body');
  if (!body) return;
  setHubFormulaDrawerOpen(body.classList.contains('hidden'), true);
}

if (window.Actions && typeof window.Actions.register === 'function') {
  const actionsApi = window.Actions;
  actionsApi.register('dice:toggle-formula-drawer', () => toggleHubFormulaDrawer());
  actionsApi.register('dice:die-click', (el, data) => handleDieClick(Number(data.sides)));
  actionsApi.register('dice:adjust-mod', (el, data, event) => adjustDicePoolMod(Number(data.delta), event));
  actionsApi.register('dice:mod-input', () => updateDicePoolDisplay());
  actionsApi.register('dice:roll-pool', () => rollDicePool());
  actionsApi.register('dice:toggle-color-popover', (el, data, event) => toggleDiceColorPopover(event));
  actionsApi.register('dice:reset-pool', () => resetDicePool());
  actionsApi.register('dice:select-color', (el, data) => selectDiceColor(data.color, data.colorName));
  actionsApi.register('dice:custom-color', (el) => selectDiceColor(el.value, 'Custom Color'));
  actionsApi.register('dice:select-material', (el) => selectDiceMaterial(el.value));
  actionsApi.register('dice:edge-color', (el) => {
    if (el && el.value && window.Dice3D && typeof window.Dice3D.setEdgeColor === 'function') {
      window.Dice3D.setEdgeColor(el.value);
      syncDiceCustomPopoverUI();
    }
  });
  actionsApi.register('dice:text-color', (el) => {
    if (el && el.value && window.Dice3D && typeof window.Dice3D.setTextColor === 'function') {
      window.Dice3D.setTextColor(el.value);
      syncDiceCustomPopoverUI();
    }
  });
  actionsApi.register('dice:swirl-color', (el) => {
    if (el && el.value && window.Dice3D && typeof window.Dice3D.setSwirlColor === 'function') {
      window.Dice3D.setSwirlColor(el.value);
      syncDiceCustomPopoverUI();
    }
  });
  actionsApi.register('dice:toggle-material-menu', () => {
    const menu = document.getElementById('calm-dice-material-menu');
    const btn = document.getElementById('calm-dice-material-btn');
    if (!menu) return;
    const willShow = menu.hasAttribute('hidden');
    if (willShow) menu.removeAttribute('hidden');
    else menu.setAttribute('hidden', '');
    if (btn) btn.setAttribute('aria-expanded', willShow ? 'true' : 'false');
  });
  actionsApi.register('dice:pick-material', (el, data) => {
    const mat = data && data.material;
    if (mat) selectDiceMaterial(mat);
    _closeHubDiceMaterialMenu();
  });
  actionsApi.register('dice:color-role', (el, data) => {
    const role = data && data.role;
    if (role && ['body', 'edge', 'text', 'swirl'].includes(role)) {
      if (_hubDiceHexOpen && _activeHubDiceRole === role) {
        _hubDiceHexOpen = false;
      } else {
        _activeHubDiceRole = role;
        _hubDiceHexOpen = true;
      }
      syncDiceCustomPopoverUI();
    }
  });
  actionsApi.register('dice:picker-tab', (el, data) => {
    const tab = data && data.tab;
    if (tab === 'standard' || tab === 'custom') {
      _hubDiceHexTab = tab;
      syncDiceCustomPopoverUI();
    }
  });
  actionsApi.register('dice:close-hex-panel', () => {
    _hubDiceHexOpen = false;
    syncDiceCustomPopoverUI();
  });
  actionsApi.register('dice:custom-color-input', (el) => {
    if (el && el.value) _applyHubRoleColorValue(el.value);
  });
  actionsApi.register('dice:apply-custom-hex', () => {
    const inp = document.getElementById('calm-dice-hex-input');
    let val = inp ? String(inp.value || '').trim() : '';
    if (val && !val.startsWith('#')) val = `#${val}`;
    if (!_applyHubRoleColorValue(val) && typeof showToast === 'function') {
      showToast('Enter a valid hex color (e.g. #851316).', 'error');
    }
  });
  actionsApi.register('dice:pick-palette-color', (el, data) => {
    const color = (data && data.color) || (el && el.getAttribute && el.getAttribute('data-color')) || '#851316';
    _applyHubRoleColorValue(color);
  });
  actionsApi.register('dice:formula-input', (el) => {
    const v = ((el && el.value) || '').trim();
    if (v !== _hubDicePoolSyncedValue) clearDicePoolCountsOnly();
  });
  actionsApi.register('dice:formula-keydown', (el, data, event) => {
    if (event && event.key === 'Enter') {
      const v = ((el && el.value) || '').trim();
      if (v) rollDicePool();
      else rollCustomFormula();
    }
  });
  actionsApi.register('dice:roll-formula', () => rollCustomFormula());
  actionsApi.register('dice:clear-history', () => clearDiceHistory());
}

// Delegated clicks for rendered template chips and history rows (data-hub-dice="..."): the formula travels in an
// escaped data attribute, so quotes or apostrophes in a saved formula cannot break an inline handler.
document.addEventListener('click', (e) => {
  const el = e.target && e.target.closest ? e.target.closest('[data-hub-dice]') : null;
  if (!el) return;
  const action = el.dataset.hubDice;
  if (action === 'apply-template') {
    applyFormulaTemplate(el.dataset.formula || '');
  } else if (action === 'delete-template') {
    deleteFormulaTemplate(parseInt(el.dataset.tplIdx, 10));
  } else if (action === 'reset-templates') {
    resetFormulaTemplates();
  } else if (action === 'reroll') {
    applyFormulaTemplate(el.dataset.formula || '');
    rollCustomFormula();
  }
});

// "Save Template" button of the Custom Formula card (wired here to stay within the inline-handler ratchet).
(function wireSaveTemplateButton() {
  const wire = () => {
    const b = document.getElementById('dice-save-template-btn');
    if (b && !b.dataset.wired) { b.dataset.wired = '1'; b.addEventListener('click', () => saveCurrentFormulaTemplate()); }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire); else wire();
})();
