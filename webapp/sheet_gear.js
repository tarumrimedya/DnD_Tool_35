/**
 * ============================================================================
 * Joyful-Fermi D&D 3.5e — Calm Gear Lens (`sheet_gear.js`, Phase 3 Stage 2)
 * Owns `#tab-inventory` on Calm Desktop (`>= 1024px`) via `Sheet.regions.claim('inventory', 'sheet_gear')`.
 *
 * Architecture:
 *  - Top Command Bar (`Encumbrance pill` · `Currency pill` | `Search gear` | `+ Add Item` + `⚙️ Layout`).
 *  - Modular Stacked Card Grid (`bodySlots` | `pool` | `consumables`) backed by `UI.Calm.Layout`.
 *  - Block 1 (`bodySlots`): Interactive Paper-Doll Silhouette (`6 Left | SVG Figure | 6 Right` + Hands Dock),
 *    `Silhouette | List` & `Hero | Companion` modes, canonical Item Detail Popover + `🛠️ Open in Rule Crafter`.
 *  - Block 2 (`pool`): `All | Weapons | Armor | Wondrous | Misc` filter + Calm rows with `UI.Calm.summarizeBlocks`.
 *  - Block 3 (`consumables`): Categorized Consumables & Daily Charged Items with `Use` CTA.
 *  - ZERO `window.<name> =` assignments (exposes `Sheet.gear` only).
 *  - ZERO inline `on*=` attributes (`Actions.register` delegation only).
 *  - ZERO `U+1F3B2` die emoji (uses thematic icons / SVG helpers).
 *  - Escapes all dynamic HTML & attribute interpolations at sink.
 * ============================================================================
 */
(function (root) {
  'use strict';

  const STORAGE_GEAR_LAYOUT_KEY = 'dnd35_calm_gear_layout_v1';
  const STORAGE_GEAR_COLLAPSED_KEY = 'dnd35_calm_gear_collapsed_v1';

  const CARD_DEFS = [
    { key: 'bodySlots', icon: '🛡️', label: 'Equipped Gear & Body Slots', short: 'Equipped Gear', tone: 'cyan' },
    { key: 'pool', icon: '🎒', label: 'Backpack & Gear Pool', short: 'Backpack', tone: 'accent' },
    { key: 'consumables', icon: '🧪', label: 'Consumables & Charged Items', short: 'Consumables', tone: 'emerald' }
  ];
  const DEFAULT_GEAR_ORDER = CARD_DEFS.map(c => c.key);
  const CARD_META = {};
  CARD_DEFS.forEach(c => { CARD_META[c.key] = c; });

  const HERO_SLOT_DEFS = [
    { key: 'head',      label: 'Head',       fullLabel: 'Head / Helm',        icon: '👑', col: 'left' },
    { key: 'eyes',      label: 'Eyes',       fullLabel: 'Eyes / Goggles',     icon: '👓', col: 'left' },
    { key: 'shoulders', label: 'Shoulders',  fullLabel: 'Shoulders / Cloak',  icon: '🧥', col: 'left' },
    { key: 'torso',     label: 'Torso',      fullLabel: 'Torso / Vest',       icon: '👕', col: 'left' },
    { key: 'ring1',     label: 'Left Ring',  fullLabel: 'Ring Slot 1 (Left)', icon: '💍', col: 'left' },
    { key: 'belt',      label: 'Belt',       fullLabel: 'Belt / Waist',       icon: '🎗️', col: 'left' },
    { key: 'neck',      label: 'Neck',       fullLabel: 'Neck / Amulet',      icon: '📿', col: 'right' },
    { key: 'armor',     label: 'Armor',      fullLabel: 'Body Armor',         icon: '🛡️', col: 'right' },
    { key: 'bracers',   label: 'Wrists',     fullLabel: 'Arms / Bracers',     icon: '🦾', col: 'right' },
    { key: 'gloves',    label: 'Hands',      fullLabel: 'Hands / Gloves',     icon: '🧤', col: 'right' },
    { key: 'ring2',     label: 'Right Ring', fullLabel: 'Ring Slot 2 (Right)',icon: '💍', col: 'right' },
    { key: 'boots',     label: 'Feet',       fullLabel: 'Feet / Boots',       icon: '🥾', col: 'right' },
    { key: 'mainHand',  label: 'Main Hand',  fullLabel: 'Main Hand Weapon',   icon: '⚔️', col: 'hands' },
    { key: 'offHand',   label: 'Off-Hand',   fullLabel: 'Off-Hand / Shield',  icon: '🛡️', col: 'hands' }
  ];
  const SLOT_DEF_BY_KEY = {};
  HERO_SLOT_DEFS.forEach(d => { SLOT_DEF_BY_KEY[d.key] = d; });

  const DEFAULT_SIL_NODES = {
    head:      { cx: 224, cy: 48,  label: 'Head / Helm' },
    eyes:      { cx: 226, cy: 82,  label: 'Eyes / Goggles' },
    shoulders: { cx: 175, cy: 145, label: 'Shoulders / Cloak' },
    torso:     { cx: 210, cy: 205, label: 'Torso / Vest' },
    ring1:     { cx: 126, cy: 265, label: 'Left Ring' },
    belt:      { cx: 180, cy: 285, label: 'Belt / Waist' },
    neck:      { cx: 245, cy: 115, label: 'Neck / Amulet' },
    armor:     { cx: 255, cy: 170, label: 'Body Armor' },
    bracers:   { cx: 328, cy: 225, label: 'Arms / Bracers' },
    gloves:    { cx: 338, cy: 270, label: 'Hands / Gloves' },
    ring2:     { cx: 345, cy: 300, label: 'Right Ring' },
    boots:     { cx: 285, cy: 475, label: 'Feet / Boots' }
  };

  const COMPANION_SLOTS = [
    { key: 'armor',    name: 'Armor / Barding',    icon: '🛡️', hint: 'Light, Medium, or Heavy barding' },
    { key: 'neck',     name: 'Neck / Collar',      icon: '📿', hint: 'Amulet of Mighty Fists, Collar' },
    { key: 'feet',     name: 'Feet / Horseshoes',  icon: '🐾', hint: 'Horseshoes of Speed / Zephyr, Boots' },
    { key: 'saddle',   name: 'Saddle / Tack',      icon: '🏇', hint: 'Military or Exotic Saddle, Bridle' },
    { key: 'slotless', name: 'Slotless / Pack',    icon: '🎒', hint: 'Saddlebags, Ioun Stones' }
  ];

  const CONSUMABLE_GROUP_META = [
    { key: 'healing',      label: 'Healing & Potions',      icon: '💚' },
    { key: 'wand_damage',  label: 'Wands & Offensive',      icon: '⚡' },
    { key: 'buff',         label: 'Buff & Utility',         icon: '🧪' },
    { key: 'daily_charge', label: 'Daily Charged Items',    icon: '💍' },
    { key: 'other',        label: 'Other Consumables',      icon: '📦' }
  ];

  const _dirtyCards = new Set(['command', ...DEFAULT_GEAR_ORDER]);
  let _rafId = 0;
  let _booted = false;
  let _layoutPopoverAnchor = null;

  const _state = {
    charSig: '',
    search: '',
    slotsView: 'silhouette', // 'silhouette' | 'list'
    entityView: 'hero',      // 'hero' | 'companion'
    poolCategory: 'all',     // 'all' | 'weapons' | 'armor' | 'wondrous' | 'misc'
    collapsed: {}
  };

  try {
    if (typeof localStorage !== 'undefined') {
      const savedCol = localStorage.getItem(STORAGE_GEAR_COLLAPSED_KEY);
      if (savedCol) {
        const parsed = JSON.parse(savedCol);
        if (parsed && typeof parsed === 'object') Object.assign(_state.collapsed, parsed);
      }
    }
  } catch (err) {
    if (typeof root.reportError === 'function') root.reportError('sheet_gear:loadCollapsed', err);
  }

  function _saveCollapsed() {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_GEAR_COLLAPSED_KEY, JSON.stringify(_state.collapsed));
      }
    } catch (err) {
      if (typeof root.reportError === 'function') root.reportError('sheet_gear:saveCollapsed', err);
    }
  }

  function _escHtml(val) {
    if (root.UI && typeof root.UI.escapeHtml === 'function') return root.UI.escapeHtml(val);
    return String(val == null ? '' : val)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function _escAttr(val) {
    if (root.UI && typeof root.UI.escapeAttr === 'function') return root.UI.escapeAttr(val);
    return _escHtml(val);
  }

  function _fmtSigned(n) {
    const num = Number(n) || 0;
    return num >= 0 ? `+${num}` : String(num);
  }

  function _fn(name) {
    return typeof root[name] === 'function' ? root[name] : null;
  }

  function _getDoc() {
    if (root.CharStore && typeof root.CharStore.getDoc === 'function') {
      const d = root.CharStore.getDoc();
      if (d) return d;
    }
    return root.character || null;
  }

  function _getDerived(doc) {
    if (root.CharStore) {
      if (typeof root.CharStore.getSheet === 'function') {
        const s = root.CharStore.getSheet();
        if (s) return s;
      }
      if (typeof root.CharStore.getState === 'function') {
        const st = root.CharStore.getState();
        if (st && st.sheet) return st.sheet;
      }
    }
    if (doc && root.RuleEngine && typeof root.RuleEngine.deriveSheet === 'function') {
      return root.RuleEngine.deriveSheet(doc, Array.isArray(root.masterDb) ? root.masterDb : []);
    }
    return null;
  }

  function _getInvView(doc, derived) {
    if (derived && derived.inventory) return derived.inventory;
    if (doc && root.RuleEngine && typeof root.RuleEngine.deriveInventoryView === 'function') {
      return root.RuleEngine.deriveInventoryView(doc);
    }
    return {
      encumbranceView: { equippedWeight: 0, poolWeight: 0, totalWeight: 0, capacities: { light: 33, medium: 66, heavy: 100, ground: 200, drag: 500 }, loadStatus: { status: 'Light Load', color: 'emerald' }, barPct: 0 },
      wealthView: { pp: 0, gp: 0, sp: 0, cp: 0, totalGpEquivalent: 0, gearGpValue: 0 },
      bodySlotsView: { slotsByKey: {}, slotList: [] },
      poolRows: [],
      consumablesGrouped: { allItems: [], byGroup: {} }
    };
  }

  function _isCalmDesktop() {
    return Boolean(
      root.Sheet &&
      root.Sheet.shell &&
      root.Sheet.shell.isCalm() &&
      typeof window !== 'undefined' &&
      window.innerWidth >= 1024
    );
  }

  function _isGearLensActive() {
    if (typeof document === 'undefined' || !document.documentElement) return false;
    if (document.documentElement.dataset.calmLens === 'gear') return true;
    const tab = document.getElementById('tab-inventory');
    return Boolean(tab && !tab.classList.contains('hidden'));
  }

  function _syncOwnership() {
    if (!root.Sheet || !root.Sheet.regions) return false;
    const isCalm = _isCalmDesktop();
    const wasOwned = root.Sheet.regions.owns('inventory');
    if (isCalm) {
      root.Sheet.regions.claim('inventory', 'sheet_gear');
      if (typeof document !== 'undefined' && document.documentElement) {
        document.documentElement.dataset.calmInventoryOwned = '1';
      }
    } else {
      root.Sheet.regions.release('inventory', 'sheet_gear');
      if (typeof document !== 'undefined' && document.documentElement) {
        delete document.documentElement.dataset.calmInventoryOwned;
      }
      if (wasOwned) {
        const mount = typeof document !== 'undefined' ? document.getElementById('calm-gear-root') : null;
        if (mount) mount.innerHTML = '';
        _dirtyCards.add('command');
        DEFAULT_GEAR_ORDER.forEach(id => _dirtyCards.add(id));
        _closePopover();
        if (typeof root.renderInventory === 'function') {
          try {
            root.renderInventory();
          } catch (err) {
            if (typeof root.reportError === 'function') root.reportError('sheet_gear:releaseSync', err);
          }
        }
      }
    }
    return isCalm;
  }

  function _getCharSignature(doc) {
    if (!doc) return '';
    return `${doc.id || ''}|${doc.name || ''}`;
  }

  function _getCardLayout(doc) {
    if (root.UI && root.UI.Calm && root.UI.Calm.Layout) {
      return root.UI.Calm.Layout.load(STORAGE_GEAR_LAYOUT_KEY, doc, DEFAULT_GEAR_ORDER);
    }
    return { order: DEFAULT_GEAR_ORDER.slice(), spans: {}, hidden: [], preview: [] };
  }

  function _saveCardLayout(doc, cfg) {
    if (root.UI && root.UI.Calm && root.UI.Calm.Layout) {
      root.UI.Calm.Layout.save(STORAGE_GEAR_LAYOUT_KEY, doc, cfg, DEFAULT_GEAR_ORDER);
    }
  }

  function _matchesSearch(item, extraText = '') {
    const q = _state.search.trim().toLowerCase();
    if (!q) return true;
    const hay = [
      item?.name,
      item?.category,
      item?.slot,
      item?.material,
      item?.shortDescription,
      item?.desc,
      item?.benefit,
      item?.effect,
      extraText
    ].filter(Boolean).join(' ').toLowerCase();
    return hay.includes(q);
  }

  function _hydrateItem(item, doc) {
    if (!item || typeof item !== 'object') return item;
    if (root.UI && root.UI.Calm && typeof root.UI.Calm.hydrateEntry === 'function') {
      return root.UI.Calm.hydrateEntry(item, doc, 'Item') || item;
    }
    return item;
  }

  function _summarizeItem(item, doc) {
    if (!item || typeof item !== 'object') return '';
    const hydrated = _hydrateItem(item, doc);
    if (root.UI && root.UI.Calm && typeof root.UI.Calm.summarizeBlocks === 'function') {
      const res = root.UI.Calm.summarizeBlocks(hydrated, { doc, kind: 'Item' });
      if (res && res.text && res.text !== 'See details' && res.text !== 'Mechanical rule entry.') {
        return res.text;
      }
    }
    const raw = String(hydrated.shortDescription || hydrated.benefit || hydrated.effect || hydrated.desc || '').replace(/\s+/g, ' ').trim();
    return raw.length > 72 ? `${raw.slice(0, 69)}…` : raw;
  }

  function _canForgeItem(item) {
    if (!item || !item.name || item.name === '-') return false;
    const fn = _fn('isForgeEditableItem');
    if (fn) return Boolean(fn(item));
    return true;
  }

  function _isConsumablePoolRow(row) {
    if (!row) return false;
    if (typeof row.isConsumable === 'boolean') return row.isConsumable;
    if (root.RuleEngine && typeof root.RuleEngine.isConsumableOrSlotlessItem === 'function') {
      return root.RuleEngine.isConsumableOrSlotlessItem(row, Array.isArray(root.masterDb) ? root.masterDb : null);
    }
    return false;
  }

  function _isPackOnlyPoolRow(row) {
    if (!row || _isConsumablePoolRow(row)) return false;
    if (typeof row.isPackOnly === 'boolean') return row.isPackOnly;
    if (typeof row.isEquippable === 'boolean') return !row.isEquippable;
    const cat = String(row.category || '').toLowerCase().trim();
    const slot = String(row.slot || '').toLowerCase().trim();
    return ['tool', 'gear', 'other'].includes(cat) || ['none', 'slotless', 'gear'].includes(slot);
  }

  function _poolMatchesCategory(row, catKey) {
    if (catKey === 'all') return true;
    const cat = String(row?.category || '').toLowerCase();
    if (catKey === 'weapons') return cat === 'weapon' || cat === 'ammo';
    if (catKey === 'armor') return cat === 'armor' || cat === 'shield';
    if (catKey === 'wondrous') {
      return ['wondrous', 'ring', 'head', 'eyes', 'neck', 'shoulders', 'torso', 'belt', 'bracers', 'gloves', 'boots', 'crystal', 'rod', 'staff'].includes(cat);
    }
    // 'misc'
    return !['weapon', 'ammo', 'armor', 'shield', 'wondrous', 'ring', 'head', 'eyes', 'neck', 'shoulders', 'torso', 'belt', 'bracers', 'gloves', 'boots', 'crystal', 'rod', 'staff'].includes(cat);
  }

  // ---------------------------------------------------------------------------
  // Popovers (`#calm-gear-popover` via shared UI.Calm.createPopover)
  // ---------------------------------------------------------------------------
  const _popover = root.UI && root.UI.Calm && typeof root.UI.Calm.createPopover === 'function'
    ? root.UI.Calm.createPopover({ id: 'calm-gear-popover', ariaLabel: 'Gear details', closeAction: 'gear:close-popover' })
    : null;

  function _getPopover() {
    return _popover ? _popover.getEl() : null;
  }

  function _closePopover() {
    if (_popover) _popover.close();
  }

  function _isPopoverOpenKind(kind) {
    return _popover ? _popover.isOpenKind(kind) : false;
  }

  function _showPopover(anchorEl, title, bodyHtml, widthPx = 330, kind = 'info') {
    if (_popover) _popover.show(anchorEl, title, bodyHtml, widthPx, kind);
  }

  function _openEncumbrancePopover(anchorEl) {
    const doc = _getDoc();
    const derived = _getDerived(doc);
    const enc = _getInvView(doc, derived).encumbranceView;
    const caps = enc.capacities || {};
    const ls = enc.loadStatus || {};
    const acPen = ls.checkPenalty ? `Max Dex ${ls.maxDex ?? '—'} · ACP ${ls.checkPenalty}` : 'No Armor Check Penalty';
    const body = `
      <div class="calm-pop-meta-grid">
        <span class="calm-pop-meta-lbl">Equipped Weight</span><span class="calm-pop-meta-val calm-num">${_escHtml(enc.equippedWeight ?? 0)} lb</span>
        <span class="calm-pop-meta-lbl">Backpack Weight</span><span class="calm-pop-meta-val calm-num">${_escHtml(enc.poolWeight ?? 0)} lb</span>
        <span class="calm-pop-meta-lbl">Total Carried</span><span class="calm-pop-meta-val calm-num">${_escHtml(enc.totalWeight ?? 0)} lb (${_escHtml(ls.status || 'Light Load')})</span>
        <span class="calm-pop-meta-lbl">Light Load</span><span class="calm-pop-meta-val calm-num">≤ ${_escHtml(caps.light ?? 0)} lb</span>
        <span class="calm-pop-meta-lbl">Medium Load</span><span class="calm-pop-meta-val calm-num">≤ ${_escHtml(caps.medium ?? 0)} lb</span>
        <span class="calm-pop-meta-lbl">Heavy Load</span><span class="calm-pop-meta-val calm-num">≤ ${_escHtml(caps.heavy ?? 0)} lb</span>
        <span class="calm-pop-meta-lbl">Lift / Drag</span><span class="calm-pop-meta-val calm-num">${_escHtml(caps.ground ?? 0)} / ${_escHtml(caps.drag ?? 0)} lb</span>
        <span class="calm-pop-meta-lbl">STR Score</span><span class="calm-pop-meta-val calm-num">${_escHtml(enc.strScore ?? 10)}</span>
      </div>
      <div class="calm-pop-desc">${_escHtml(acPen)}</div>
    `;
    _showPopover(anchorEl, '⚖️ Carrying Capacity & Encumbrance', body, 320, 'encumbrance');
  }

  function _openCurrencyPopover(anchorEl) {
    const doc = _getDoc();
    const derived = _getDerived(doc);
    const wv = _getInvView(doc, derived).wealthView || { pp: 0, gp: 0, sp: 0, cp: 0, totalGpEquivalent: 0, gearGpValue: 0 };
    const coins = [
      { key: 'pp', label: 'PP', name: 'Platinum', val: wv.pp || 0 },
      { key: 'gp', label: 'GP', name: 'Gold',     val: wv.gp || 0 },
      { key: 'sp', label: 'SP', name: 'Silver',   val: wv.sp || 0 },
      { key: 'cp', label: 'CP', name: 'Copper',   val: wv.cp || 0 }
    ];
    const body = `
      <div class="calm-curr-grid">
        ${coins.map(c => `
          <div class="calm-curr-row">
            <span class="calm-curr-lbl">${_escHtml(c.label)} <small>${_escHtml(c.name)}</small></span>
            <div class="calm-curr-ctrl">
              <button type="button" class="calm-mini-btn" data-action="gear:nudge-coin" data-field="${_escAttr(c.key)}" data-delta="-10" data-keep-open="1">-10</button>
              <button type="button" class="calm-mini-btn" data-action="gear:nudge-coin" data-field="${_escAttr(c.key)}" data-delta="-1" data-keep-open="1">-1</button>
              <input type="number" min="0" step="1" class="calm-curr-input calm-num" value="${_escAttr(c.val)}" data-change-action="gear:set-coin" data-field="${_escAttr(c.key)}" aria-label="${_escAttr(c.name)} coins" />
              <button type="button" class="calm-mini-btn" data-action="gear:nudge-coin" data-field="${_escAttr(c.key)}" data-delta="1" data-keep-open="1">+1</button>
              <button type="button" class="calm-mini-btn" data-action="gear:nudge-coin" data-field="${_escAttr(c.key)}" data-delta="10" data-keep-open="1">+10</button>
            </div>
          </div>
        `).join('')}
      </div>
      <div class="calm-curr-totals">
        <span>Total Coin: <strong class="calm-num">${_escHtml(wv.totalGpEquivalent ?? 0)} GP</strong></span>
        <span>Gear Value: <strong class="calm-num">${_escHtml(wv.gearGpValue ?? 0)} GP</strong></span>
      </div>
    `;
    _showPopover(anchorEl, '🪙 Coinage & Wealth', body, 336, 'currency');
  }

  function _renderInlineChoiceHtml(itemObj, locationKind, refKey, doc) {
    if (root.UI && root.UI.Calm && typeof root.UI.Calm.renderItemChoiceSelect === 'function') {
      return root.UI.Calm.renderItemChoiceSelect(itemObj, locationKind, refKey, { doc, variant: 'calm' });
    }
    return '';
  }

  function _openItemInfoPopover(anchorEl, rawItem, opts = {}) {
    if (!rawItem || typeof rawItem !== 'object') return;
    const doc = _getDoc();
    const item = _hydrateItem(rawItem, doc);
    const metaRows = [];
    const slotDisp = opts.slotLabel || item.slot || item.category || '';
    if (slotDisp) metaRows.push({ label: 'Slot / Category', value: slotDisp });
    const wt = Number(item.weight ?? item.weightLb) || 0;
    const gp = Number(item.cost ?? item.priceGp) || 0;
    metaRows.push({ label: 'Weight / Cost', value: `${wt} lb · ${gp} GP` });
    const enh = Number(item.enhancementBonus ?? item.armor?.enhancementBonus ?? 0) || 0;
    if (enh > 0 || item.material) {
      metaRows.push({ label: 'Craft / Material', value: [enh > 0 ? `+${enh}` : '', item.material || ''].filter(Boolean).join(' · ') });
    }
    const acVal = item.acBonus ?? item.armor?.armorBonus;
    if (acVal !== undefined && acVal !== null && Number(acVal) !== 0) {
      metaRows.push({ label: 'Armor / Shield', value: `${_fmtSigned(Number(acVal))} AC${item.maxDex !== undefined ? ` · Max Dex ${item.maxDex}` : ''}${item.checkPenalty ? ` · ACP ${item.checkPenalty}` : ''}` });
    }
    if (item.damage || item.dice) {
      let critStr = '';
      if (item.critRange || item.critMin) {
        const rawCrit = String(item.critRange || item.critMin).trim();
        const rangePart = rawCrit.includes('-') ? rawCrit : `${rawCrit}-20`;
        const multPart = /[/×x]\s*\d/i.test(rawCrit) ? '' : `/×${item.critMult || 2}`;
        critStr = ` (${rangePart}${multPart})`;
      }
      metaRows.push({ label: 'Damage / Crit', value: `${item.damage || item.dice}${critStr}` });
    }
    if (item.dailyCharges && typeof item.dailyCharges.max === 'number') {
      metaRows.push({ label: 'Daily Uses', value: `${item.dailyCharges.current}/${item.dailyCharges.max} ${item.dailyCharges.unit || 'charges'}` });
    }
    if (item.meldState && item.meldState !== 'active') {
      const meldLabel = item.meldState === 'wild_ac'
        ? 'Wild Armor/Shield (AC Preserved)'
        : (item.meldState === 'clasp' ? 'Wilding Clasp Attached (Active in Wild Shape)' : 'Melded into Form');
      metaRows.push({ label: 'Wild Shape', value: meldLabel });
    }

    const summary = _summarizeItem(item, doc);
    const effectsArr = Array.isArray(item.effects) ? item.effects : [];
    const blockLines = effectsArr.slice(0, 6).map(ef => {
      if (!ef || typeof ef !== 'object') return '';
      if (ef.type === 'stat') return `${_fmtSigned(ef.value ?? 0)} ${ef.bonusType ? ef.bonusType + ' ' : ''}${ef.target || ''}`;
      if (ef.type === 'defense') return `${ef.mode || 'Defense'}: ${ef.what || ef.value || ''}`;
      if (ef.type === 'roll') return `${ef.kind || 'Roll'}: ${ef.count || 1}${ef.die || 'd6'}${ef.flat ? _fmtSigned(ef.flat) : ''} ${ef.dmgType || ''}`.trim();
      if (ef.type === 'effect' && ef.label) return ef.label;
      return '';
    }).filter(Boolean);

    const blocksHtml = blockLines.length > 0
      ? `<div class="calm-pop-blocks">${blockLines.map(b => `<span class="calm-pop-block-chip">${_escHtml(b)}</span>`).join('')}</div>`
      : (summary ? `<div class="calm-pop-blocks"><span class="calm-pop-block-chip">${_escHtml(summary)}</span></div>` : '');

    const descText = String(item.desc || item.benefit || item.effect || item.shortDescription || 'No detailed description.').trim();

    const footerButtons = [];
    if (opts.slotKey && _canForgeItem(item)) {
      footerButtons.push(`<button type="button" class="calm-tool-btn" data-action="inventory:forge-slot-item" data-slot-key="${_escAttr(opts.slotKey)}">🛠️ Open in Rule Crafter</button>`);
    } else if (opts.poolId !== undefined && _canForgeItem(item)) {
      footerButtons.push(`<button type="button" class="calm-tool-btn" data-action="inventory:forge-pool-item" data-item-id="${_escAttr(opts.poolId)}">🛠️ Open in Rule Crafter</button>`);
    }
    if (opts.slotKey) {
      footerButtons.push(`<button type="button" class="calm-tool-btn" data-action="inventory:open-slot-equip" data-slot-key="${_escAttr(opts.slotKey)}">⇄ Swap</button>`);
      footerButtons.push(`<button type="button" class="calm-tool-btn" data-action="inventory:unequip-slot" data-slot-key="${_escAttr(opts.slotKey)}">Unequip</button>`);
    } else if (opts.poolId !== undefined && !opts.isConsumable) {
      footerButtons.push(`<button type="button" class="calm-tool-btn" data-action="inventory:equip-pool-item" data-item-id="${_escAttr(opts.poolId)}">⚡ Equip</button>`);
    }

    const inlineChoiceHtml = opts.slotKey ? _renderInlineChoiceHtml(item, 'slot', opts.slotKey, doc) : '';

    const body = `
      <div class="calm-pop-meta-grid">
        ${metaRows.map(r => `<span class="calm-pop-meta-lbl">${_escHtml(r.label)}</span><span class="calm-pop-meta-val">${_escHtml(r.value)}</span>`).join('')}
      </div>
      ${inlineChoiceHtml ? `<div class="calm-pop-blocks">${inlineChoiceHtml}</div>` : ''}
      ${blocksHtml}
      <div class="calm-pop-desc">${_escHtml(descText)}</div>
      ${footerButtons.length > 0 ? `<div class="calm-pop-footer">${footerButtons.join('')}</div>` : ''}
    `;
    _showPopover(anchorEl, `${opts.icon || '🎒'} ${item.name || 'Item'}`, body, 340, 'item');
  }

  // ---------------------------------------------------------------------------
  // Slot 1: Command Bar (`Encumbrance · Currency | Search gear | + Add · Layout`)
  // ---------------------------------------------------------------------------
  function _renderCommandBarHtml(doc, derived) {
    const inv = _getInvView(doc, derived);
    const enc = inv.encumbranceView || {};
    const ls = enc.loadStatus || {};
    const wv = inv.wealthView || { pp: 0, gp: 0, sp: 0, cp: 0, totalGpEquivalent: 0 };
    const statusLow = String(ls.status || 'Light Load').toLowerCase();
    const encTone = statusLow.includes('heavy') || statusLow.includes('over')
      ? 'is-heavy'
      : (statusLow.includes('med') ? 'is-medium' : 'is-light');
    const shortLoad = statusLow.includes('over') ? 'Overloaded'
      : (statusLow.includes('heavy') ? 'Heavy' : (statusLow.includes('med') ? 'Medium' : 'Light'));
    const barPct = Math.max(0, Math.min(100, Number(enc.barPct) || 0));

    const coinSummary = wv.pp > 0
      ? `${wv.pp} PP · ${wv.gp} GP`
      : `${wv.totalGpEquivalent ?? 0} GP`;

    return `
      <div class="calm-turn-bar calm-gear-command-bar">
        <div class="calm-gear-cmd-left">
          <button type="button" class="calm-tool-btn calm-enc-pill ${encTone}" data-action="gear:encumbrance-info" data-calm-pop-toggle="encumbrance" title="View Carrying Capacity &amp; Encumbrance breakdown">
            <span class="calm-enc-label">${_escHtml(shortLoad)}</span>
            <span class="calm-enc-val calm-num">${_escHtml(enc.totalWeight ?? 0)}/${_escHtml(enc.capacities?.heavy ?? enc.capacities?.light ?? 0)} lb</span>
            <span class="calm-enc-bar"><span class="calm-enc-fill" style="width:${barPct}%"></span></span>
          </button>
          <button type="button" class="calm-tool-btn calm-curr-pill" data-action="gear:currency-popover" data-calm-pop-toggle="currency" title="Edit Currency (PP / GP / SP / CP)">
            <span>🪙</span>
            <span class="calm-num">${_escHtml(coinSummary)}</span>
          </button>
        </div>
        <div class="calm-gear-cmd-center">
          <input type="search" id="calm-gear-search" class="calm-search-input calm-gear-global-search" placeholder="Search equipped gear, pack, consumables…" value="${_escAttr(_state.search)}" data-input-action="gear:search" aria-label="Search gear" />
        </div>
        <div class="calm-gear-cmd-right">
          <button type="button" class="calm-tool-btn calm-gear-add-btn" data-action="inventory:open-compendium-drawer" title="Add Equipment, Magic Item, or Consumable">+ Add Item</button>
          <button type="button" class="calm-utility-btn calm-layout-trigger" data-action="gear:layout-menu" data-calm-pop-toggle="layout" title="Customize Gear layout">⚙️ Layout</button>
        </div>
      </div>
    `;
  }

  // ---------------------------------------------------------------------------
  // Card 1: Body Slots (Hero Silhouette | Hero List | Companion Gear)
  // ---------------------------------------------------------------------------
  function _getSilCoords(doc) {
    let local = null;
    try {
      if (typeof localStorage !== 'undefined') {
        const raw = localStorage.getItem('dnd35_silhouette_custom_coords');
        if (raw) local = JSON.parse(raw);
      }
    } catch (err) {
      if (typeof root.reportError === 'function') root.reportError('sheet_gear:loadSilCoords', err);
    }
    const custom = doc?.customSilhouetteCoords || local || {};
    const out = {};
    Object.keys(DEFAULT_SIL_NODES).forEach(k => {
      const def = DEFAULT_SIL_NODES[k];
      out[k] = {
        cx: custom[k]?.cx !== undefined && !isNaN(custom[k].cx) ? Number(custom[k].cx) : def.cx,
        cy: custom[k]?.cy !== undefined && !isNaN(custom[k].cy) ? Number(custom[k].cy) : def.cy,
        label: def.label
      };
    });
    return out;
  }

  function _getSilTransform(doc) {
    let local = null;
    try {
      if (typeof localStorage !== 'undefined') {
        const raw = localStorage.getItem('dnd35_silhouette_transform');
        if (raw) local = JSON.parse(raw);
      }
    } catch (err) {
      if (typeof root.reportError === 'function') root.reportError('sheet_gear:loadSilTransform', err);
    }
    const t = doc?.silhouetteTransform || local || {};
    return {
      scale: Number(t.scale) > 0 ? Number(t.scale) : 1.0,
      offsetX: Number(t.offsetX) || 0,
      offsetY: Number(t.offsetY) || 0
    };
  }

  function _getSilImageSrc(doc) {
    if (doc && typeof doc.customSilhouetteImg === 'string' && doc.customSilhouetteImg.trim()) {
      return doc.customSilhouetteImg.trim();
    }
    try {
      if (typeof localStorage !== 'undefined') {
        const saved = localStorage.getItem('dnd35_silhouette_custom_img');
        if (saved && saved.trim()) return saved.trim();
      }
    } catch (err) {
      if (typeof root.reportError === 'function') root.reportError('sheet_gear:loadSilImg', err);
    }
    if (!root.HERO_SILHOUETTE_DATA_URI && root.Sheet && typeof root.Sheet.ensureHeroSilhouetteLoaded === 'function') {
      root.Sheet.ensureHeroSilhouetteLoaded();
    }
    return typeof root.HERO_SILHOUETTE_DATA_URI === 'string' ? root.HERO_SILHOUETTE_DATA_URI : '';
  }

  function _buildSilSlotCardHtml(def, slotEntry, doc, isTwoHandConflict) {
    const isOccupied = Boolean(slotEntry && slotEntry.isOccupied);
    if (!isOccupied) {
      return `
        <button type="button" class="calm-slot-card is-empty" data-action="inventory:open-slot-equip" data-slot-key="${_escAttr(def.key)}" title="Equip item in ${_escAttr(def.fullLabel)}">
          <div class="calm-slot-card-head">
            <span class="calm-slot-ico">${def.icon}</span>
            <span class="calm-slot-lbl">${_escHtml(def.label)}</span>
          </div>
          <div class="calm-slot-empty-txt">+ Empty slot</div>
        </button>
      `;
    }

    const isActive = Boolean(slotEntry.isActive) && !(def.key === 'offHand' && isTwoHandConflict);
    const summary = _summarizeItem(slotEntry, doc) || `${slotEntry.weight || 0} lb`;
    const dc = slotEntry.dailyCharges;
    const isFilteredOut = !_matchesSearch(slotEntry, def.fullLabel);

    const statusTags = [
      slotEntry.hasWildingClasp ? `<span class="calm-slot-flag is-clasp" title="Wilding Clasp">🔗 Clasp</span>` : '',
      slotEntry.meldState === 'melded' ? `<span class="calm-slot-flag is-melded" title="Melded during Wild Shape">Melded</span>` : '',
      slotEntry.meldState === 'wild_ac' ? `<span class="calm-slot-flag is-wild" title="Wild AC preserved">Wild AC</span>` : '',
      (def.key === 'offHand' && isTwoHandConflict) ? `<span class="calm-slot-flag is-melded">2H Lock</span>` : ''
    ].filter(Boolean).join('');

    const rightControls = `
      <div class="calm-slot-card-acts">
        ${dc && typeof dc.max === 'number'
          ? `<button type="button" class="calm-slot-act-btn calm-num" data-action="inventory:spend-slot-charge" data-slot-key="${_escAttr(def.key)}" data-amount="1" title="Use 1 daily charge (${_escAttr(dc.current)}/${_escAttr(dc.max)})">⚡${_escHtml(dc.current)}/${_escHtml(dc.max)}</button>`
          : `<button type="button" class="calm-slot-act-btn${isActive ? ' is-on' : ''}" data-action="inventory:toggle-slot-active" data-slot-key="${_escAttr(def.key)}" title="${isActive ? 'Active (click to deactivate)' : 'Inactive (click to activate)'}">${isActive ? 'On' : 'Off'}</button>`
        }
        <button type="button" class="calm-row-more" data-action="gear:slot-more" data-slot-key="${_escAttr(def.key)}" title="Slot options" aria-label="Slot options">⋯</button>
      </div>
    `;

    return `
      <div class="calm-slot-card${isActive ? ' is-active' : ' is-inactive'}${isFilteredOut ? ' is-dim' : ''}">
        <div class="calm-slot-card-body" role="button" tabindex="0" data-action="gear:slot-info" data-slot-key="${_escAttr(def.key)}">
          <div class="calm-slot-card-head">
            <span class="calm-slot-ico">${def.icon}</span>
            <span class="calm-slot-lbl">${_escHtml(def.label)}</span>
            ${statusTags}
          </div>
          <div class="calm-slot-name">${_escHtml(slotEntry.name)}</div>
          <div class="calm-slot-sub">${_escHtml(summary)}</div>
        </div>
        ${rightControls}
      </div>
    `;
  }

  function _renderSilhouetteFigureHtml(doc, slotsByKey) {
    const coords = _getSilCoords(doc);
    const tf = _getSilTransform(doc);
    const imgSrc = _getSilImageSrc(doc);
    const imgW = 460 * tf.scale;
    const imgH = 520 * tf.scale;
    const imgX = (460 - imgW) / 2 + tf.offsetX;
    const imgY = (520 - imgH) / 2 + tf.offsetY;

    const nodesSvg = Object.keys(coords).map(sk => {
      const pt = coords[sk];
      const s = slotsByKey[sk];
      const occ = Boolean(s && s.isOccupied);
      const act = Boolean(s && s.isActive);
      const isFilteredOut = Boolean(_state.search.trim()) && (occ ? !_matchesSearch(s, pt.label) : !pt.label.toLowerCase().includes(_state.search.trim().toLowerCase()));
      const fillCol = act ? 'var(--calm-cyan)' : (occ ? 'var(--calm-accent)' : 'var(--calm-text-muted)');
      const opAttr = isFilteredOut ? ' opacity="0.28"' : '';
      return `
        <g class="calm-sil-node" data-action="gear:slot-pin-click" data-slot-key="${_escAttr(sk)}"${opAttr}>
          <circle cx="${pt.cx}" cy="${pt.cy}" r="18" fill="transparent" />
          <circle cx="${pt.cx}" cy="${pt.cy}" r="12" fill="${fillCol}" fill-opacity="0.20" stroke="${fillCol}" stroke-opacity="0.6" stroke-width="1.2" />
          <circle cx="${pt.cx}" cy="${pt.cy}" r="6.5" fill="${fillCol}" stroke="var(--calm-inset)" stroke-width="2" />
          <title>${_escAttr(pt.label)}: ${_escAttr(occ ? s.name : 'Empty (click to equip)')}</title>
        </g>
      `;
    }).join('');

    return `
      <div class="calm-sil-stage">
        <button type="button" class="calm-tool-btn calm-tool-btn-sm calm-sil-cfg-btn" data-action="gear:sil-menu" title="Silhouette image options">⚙️ Portrait</button>
        <svg viewBox="0 0 460 520" preserveAspectRatio="xMidYMid meet" class="calm-sil-svg" aria-label="Paper-doll equipment silhouette">
          ${imgSrc ? `<image href="${_escAttr(imgSrc)}" x="${imgX}" y="${imgY}" width="${imgW}" height="${imgH}" preserveAspectRatio="none" />` : ''}
          <g>${nodesSvg}</g>
        </svg>
      </div>
    `;
  }

  function _renderHeroListViewHtml(doc, slotsByKey, isTwoHandConflict) {
    const rows = HERO_SLOT_DEFS.map(def => {
      const s = slotsByKey[def.key] || { slotKey: def.key, name: '-', isOccupied: false, isActive: false, weight: 0, cost: 0 };
      const occ = Boolean(s.isOccupied);
      if (_state.search.trim() && occ && !_matchesSearch(s, def.fullLabel)) return '';
      if (_state.search.trim() && !occ && !def.fullLabel.toLowerCase().includes(_state.search.trim().toLowerCase())) return '';

      if (!occ) {
        return `
          <div class="calm-play-row calm-row-clean is-empty">
            <div class="calm-play-row-main" role="button" tabindex="0" data-action="inventory:open-slot-equip" data-slot-key="${_escAttr(def.key)}">
              <div class="calm-play-row-top">
                <span class="calm-src-tag">${def.icon} ${_escHtml(def.label)}</span>
                <span class="calm-row-name" style="opacity:0.6;">Empty Slot</span>
              </div>
              <div class="calm-row-sub">Click to equip an item in ${_escHtml(def.fullLabel)}.</div>
            </div>
            <span class="calm-row-tag">—</span>
            <button type="button" class="calm-cast-btn calm-cast-support" data-action="inventory:open-slot-equip" data-slot-key="${_escAttr(def.key)}">+ Equip</button>
            <span class="calm-row-more-spacer"></span>
          </div>
        `;
      }

      const isAct = Boolean(s.isActive) && !(def.key === 'offHand' && isTwoHandConflict);
      const summary = _summarizeItem(s, doc) || String(s.desc || s.benefit || 'Equipped item.');
      const dc = s.dailyCharges;
      const tags = [{ label: `${def.icon} ${def.label}`, cls: 'calm-src-tag' }];
      if (s.hasWildingClasp) tags.push({ label: '🔗 Clasp', cls: 'calm-meta-tag' });
      if (s.meldState === 'melded') tags.push({ label: 'Melded', cls: 'calm-meta-tag' });

      return root.UI.Calm.buildSpellRowHtml({
        name: s.name,
        summary,
        metaTag: `${s.weight || 0} lb`,
        spent: !isAct,
        selected: isAct,
        tags,
        rowAction: 'gear:slot-info',
        rowData: { slotKey: def.key },
        castLabel: dc ? `⚡ ${dc.current}/${dc.max}` : (isAct ? 'Active' : 'Off'),
        castClass: isAct ? 'calm-cast-control' : 'calm-cast-support',
        castAction: dc ? 'inventory:spend-slot-charge' : 'inventory:toggle-slot-active',
        castData: { slotKey: def.key, amount: dc ? '1' : '' },
        moreAction: 'gear:slot-more',
        moreTitle: 'Slot options',
        moreData: { slotKey: def.key }
      });
    }).filter(Boolean).join('');

    return `<div class="calm-spell-rows">${rows || '<div class="calm-empty-note">No slots match your search.</div>'}</div>`;
  }

  function _renderCompanionGearHtml(doc, derived) {
    const activeComp = (root.CharStore && typeof root.CharStore.getActiveCompanion === 'function')
      ? root.CharStore.getActiveCompanion(doc)
      : ((Array.isArray(doc?.companions) ? doc.companions : []).find(c => c && c.baseMonsterId && String(c.id) === String(doc.activeCompanionId))
        || (Array.isArray(doc?.companions) ? doc.companions.find(c => c && c.baseMonsterId) : null));

    if (!activeComp || !activeComp.baseMonsterId) {
      const eligible = _fn('isCharacterCompanionEligible') ? Boolean(root.isCharacterCompanionEligible(doc)) : false;
      return `
        <div class="calm-comp-empty">
          <div class="calm-empty-note">${eligible ? 'No active companion summoned or bound yet.' : 'Companion Gear requires Animal Companion, Familiar, Special Mount, or Fiendish Servant.'}</div>
          ${eligible ? `<button type="button" class="calm-tool-btn" data-action="inventory:open-companion-modal">+ Select / Summon Companion</button>` : ''}
        </div>
      `;
    }

    const compList = Array.isArray(derived?.companions?.list)
      ? derived.companions.list
      : (root.RuleEngine && typeof root.RuleEngine.deriveCompanions === 'function' ? (root.RuleEngine.deriveCompanions(doc).list || []) : []);
    const stats = compList.find(c => String(c.id) === String(activeComp.id))
      || (root.RuleEngine && typeof root.RuleEngine.calculateCompanionStats === 'function' ? root.RuleEngine.calculateCompanionStats(doc, activeComp) : null);

    if (!stats) {
      if (root.RuleEngine && typeof root.RuleEngine.ensureBestiaryHydrated === 'function') {
        root.RuleEngine.ensureBestiaryHydrated();
      }
      return '<div class="calm-empty-note">Loading companion data…</div>';
    }

    const allComps = Array.isArray(doc?.companions) ? doc.companions.filter(c => c && c.baseMonsterId) : [];
    const switcher = allComps.length > 1
      ? `<div class="calm-comp-switcher">${allComps.map(c => `<button type="button" class="calm-stance-pill${String(c.id) === String(activeComp.id) ? ' active' : ''}" data-action="inventory:select-companion" data-comp-id="${_escAttr(c.id)}">🐾 ${_escHtml(c.name || c.baseMonsterId)}</button>`).join('')}</div>`
      : '';

    const gear = activeComp.gear || {};
    const slotsHtml = COMPANION_SLOTS.map(sd => {
      const item = gear[sd.key];
      const occ = Boolean(item && item.name && item.name !== '-');
      if (!occ) {
        return `
          <div class="calm-slot-card is-empty">
            <div class="calm-slot-card-body" role="button" tabindex="0" data-action="inventory:open-companion-equip" data-slot-key="${_escAttr(sd.key)}">
              <div class="calm-slot-card-head">
                <span class="calm-slot-ico">${sd.icon}</span>
                <span class="calm-slot-lbl">${_escHtml(sd.name)}</span>
              </div>
              <div class="calm-slot-empty-txt">${_escHtml(sd.hint)}</div>
            </div>
            <div class="calm-slot-card-acts">
              <button type="button" class="calm-slot-act-btn" data-action="inventory:open-companion-equip" data-slot-key="${_escAttr(sd.key)}">+ Equip</button>
            </div>
          </div>
        `;
      }
      const desc = String(item.desc || item.benefit || _summarizeItem(item, doc) || sd.hint);
      return `
        <div class="calm-slot-card is-active">
          <div class="calm-slot-card-body">
            <div class="calm-slot-card-head">
              <span class="calm-slot-ico">${sd.icon}</span>
              <span class="calm-slot-lbl">${_escHtml(sd.name)}</span>
            </div>
            <div class="calm-slot-name">${_escHtml(item.name)}</div>
            <div class="calm-slot-sub">${_escHtml(desc)}</div>
          </div>
          <div class="calm-slot-card-acts">
            <button type="button" class="calm-slot-act-btn" data-action="inventory:open-companion-equip" data-slot-key="${_escAttr(sd.key)}" title="Swap item">⇄</button>
            <button type="button" class="calm-slot-act-btn" data-action="inventory:unequip-companion-slot" data-slot-key="${_escAttr(sd.key)}" title="Unequip item">✕</button>
          </div>
        </div>
      `;
    }).join('');

    return `
      ${switcher}
      <div class="calm-comp-gear-banner">
        <div class="calm-comp-gear-meta">
          <strong>🐾 ${_escHtml(stats.customName)}</strong>
          <span class="calm-num">${_escHtml(stats.totalHd)} HD · HP ${_escHtml(stats.hp?.current ?? 0)}/${_escHtml(stats.hp?.max ?? 0)} · AC ${_escHtml(stats.ac?.total ?? 10)} · Spd ${_escHtml(stats.speed?.land ?? 30)} ft · BAB ${_escHtml(_fmtSigned(stats.bab || 0))}</span>
        </div>
        <button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="inventory:open-companion-modal">⚙️ Manage</button>
      </div>
      <div class="calm-comp-slots-grid">${slotsHtml}</div>
    `;
  }

  function _renderBodySlotsCard(doc, derived, isFirst) {
    const inv = _getInvView(doc, derived);
    const bsv = inv.bodySlotsView || { slotsByKey: {}, slotList: [] };
    const slotsByKey = bsv.slotsByKey || {};
    const occCount = HERO_SLOT_DEFS.filter(d => slotsByKey[d.key]?.isOccupied).length;
    const actCount = HERO_SLOT_DEFS.filter(d => slotsByKey[d.key]?.isOccupied && slotsByKey[d.key]?.isActive).length;
    const isCollapsed = Boolean(_state.collapsed.bodySlots);
    const colLbl = isFirst ? (isCollapsed ? 'Expand ▾' : 'Collapse ▴') : (isCollapsed ? '▾' : '▴');
    const isTwoHandConflict = Boolean(doc?.twoHandedConflict);

    let bodyHtml = '';
    if (!isCollapsed) {
      if (_state.entityView === 'companion') {
        bodyHtml = `<div class="calm-gear-card-body">${_renderCompanionGearHtml(doc, derived)}</div>`;
      } else if (_state.slotsView === 'list') {
        bodyHtml = `<div class="calm-gear-card-body">${_renderHeroListViewHtml(doc, slotsByKey, isTwoHandConflict)}</div>`;
      } else {
        const leftHtml = HERO_SLOT_DEFS.filter(d => d.col === 'left').map(d => _buildSilSlotCardHtml(d, slotsByKey[d.key], doc, isTwoHandConflict)).join('');
        const rightHtml = HERO_SLOT_DEFS.filter(d => d.col === 'right').map(d => _buildSilSlotCardHtml(d, slotsByKey[d.key], doc, isTwoHandConflict)).join('');
        const handsHtml = HERO_SLOT_DEFS.filter(d => d.col === 'hands').map(d => _buildSilSlotCardHtml(d, slotsByKey[d.key], doc, isTwoHandConflict)).join('');
        bodyHtml = `
          <div class="calm-gear-card-body">
            <div class="calm-sil-grid">
              <div class="calm-sil-col">${leftHtml}</div>
              <div class="calm-sil-center">${_renderSilhouetteFigureHtml(doc, slotsByKey)}</div>
              <div class="calm-sil-col">${rightHtml}</div>
            </div>
            <div class="calm-sil-hands-row">${handsHtml}</div>
          </div>
        `;
      }
    }

    return `
      <section class="calm-stacked-card calm-prep-card tone-cyan">
        <div class="calm-prep-card-head">
          <div class="calm-prep-head-left">
            <span class="calm-card-title">🛡️ Equipped Gear &amp; Body Slots</span>
            <span class="calm-prep-vital calm-num">${_escHtml(actCount)}/${_escHtml(occCount)} active</span>
          </div>
          <div class="calm-prep-head-right">
            ${_state.entityView === 'hero' ? `
              <div class="calm-seg-track" role="group" aria-label="Slots view">
                <button type="button" class="calm-seg-btn${_state.slotsView === 'silhouette' ? ' active' : ''}" data-action="gear:slots-view" data-view="silhouette">Silhouette</button>
                <button type="button" class="calm-seg-btn${_state.slotsView === 'list' ? ' active' : ''}" data-action="gear:slots-view" data-view="list">List</button>
              </div>
            ` : ''}
            <div class="calm-seg-track" role="group" aria-label="Entity gear">
              <button type="button" class="calm-seg-btn${_state.entityView === 'hero' ? ' active' : ''}" data-action="gear:entity-view" data-entity="hero">Hero</button>
              <button type="button" class="calm-seg-btn${_state.entityView === 'companion' ? ' active' : ''}" data-action="gear:entity-view" data-entity="companion">Companion</button>
            </div>
            <button type="button" class="calm-collapse-btn" data-action="gear:toggle-collapse" data-card="bodySlots" aria-expanded="${isCollapsed ? 'false' : 'true'}">${_escHtml(colLbl)}</button>
          </div>
        </div>
        ${bodyHtml}
      </section>
    `;
  }

  // ---------------------------------------------------------------------------
  // Card 2: Backpack & Gear Pool
  // ---------------------------------------------------------------------------
  function _renderPoolCard(doc, derived, isFirst) {
    const inv = _getInvView(doc, derived);
    const rawPoolRows = Array.isArray(inv.poolRows) ? inv.poolRows : [];
    const unequipped = rawPoolRows.filter(r => {
      if (!r || r.isEquipped) return false;
      if (root.RuleEngine && typeof root.RuleEngine.isOffHandWeaponHead === 'function' && root.RuleEngine.isOffHandWeaponHead(r)) return false;
      return true;
    });
    const filtered = unequipped.filter(r => _poolMatchesCategory(r, _state.poolCategory) && _matchesSearch(r));
    const totalPoolWeight = Math.round(unequipped.reduce((acc, r) => acc + (Number(r.totalWeight) || ((Number(r.weight) || 0) * Math.max(0, Number(r.qty) || 1))), 0) * 100) / 100;

    const isCollapsed = Boolean(_state.collapsed.pool);
    const colLbl = isFirst ? (isCollapsed ? 'Expand ▾' : 'Collapse ▴') : (isCollapsed ? '▾' : '▴');

    const catTabs = [
      { id: 'all', label: 'All' },
      { id: 'weapons', label: 'Weapons' },
      { id: 'armor', label: 'Armor' },
      { id: 'wondrous', label: 'Wondrous' },
      { id: 'misc', label: 'Misc' }
    ].map(c => `<button type="button" class="calm-seg-btn${_state.poolCategory === c.id ? ' active' : ''}" data-action="gear:pool-cat" data-cat="${_escAttr(c.id)}">${_escHtml(c.label)}</button>`).join('');

    let bodyHtml = '';
    if (!isCollapsed) {
      const rowsHtml = filtered.map(r => {
        const pid = String(r.id ?? '');
        const qty = r.qty !== undefined && r.qty !== null ? Number(r.qty) : 1;
        const summary = _summarizeItem(r, doc) || String(r.desc || r.benefit || 'Backpack item');
        const inlineChoice = _renderInlineChoiceHtml(r, 'pool', pid, doc);
        const isConsumable = _isConsumablePoolRow(r);
        const isPackOnly = _isPackOnlyPoolRow(r);
        const profFn = _fn('getEquipmentProficiencyWarning');
        const profWarn = profFn ? profFn(r) : null;

        const tags = [
          { label: r.category || 'Gear', cls: 'calm-src-tag' },
          qty !== 1 ? { label: `×${qty}`, cls: 'calm-meta-tag' } : null,
          r.isBelt ? { label: 'Belt', cls: 'calm-meta-tag' } : null,
          profWarn ? { label: '⚠ Non-Prof', cls: 'calm-meta-tag' } : null
        ].filter(Boolean);

        const ctaHtml = isConsumable
          ? `<button type="button" class="calm-cast-btn calm-cast-control" data-action="gear:use-pool-item" data-item-id="${_escAttr(pid)}" ${qty <= 0 ? 'disabled' : ''}>Use</button>`
          : (isPackOnly
            ? `<span class="calm-row-tag">${r.isBelt ? 'Belt Pack' : 'Pack'}</span>`
            : `<button type="button" class="calm-cast-btn calm-cast-support" data-action="inventory:equip-pool-item" data-item-id="${_escAttr(pid)}">Equip</button>`);

        return root.UI.Calm.buildSpellRowHtml({
          name: r.name,
          summary,
          metaTag: `${r.weight || 0} lb · ${r.cost || 0} GP`,
          spent: qty <= 0,
          tags,
          inlineActionHtml: inlineChoice,
          rowAction: 'gear:pool-info',
          rowData: { itemId: pid },
          ctaHtml,
          moreAction: 'gear:pool-more',
          moreTitle: 'Item options',
          moreData: { itemId: pid }
        });
      }).join('');

      bodyHtml = `
        <div class="calm-gear-card-body">
          <div class="calm-seg-track calm-gear-pool-cats">${catTabs}</div>
          <div class="calm-spell-rows">${rowsHtml || '<div class="calm-empty-note">No items match this filter. Click + Add Item above to browse SRD &amp; MIC gear.</div>'}</div>
        </div>
      `;
    }

    return `
      <section class="calm-stacked-card calm-prep-card tone-accent">
        <div class="calm-prep-card-head">
          <div class="calm-prep-head-left">
            <span class="calm-card-title">🎒 Backpack &amp; Gear Pool</span>
            <span class="calm-prep-vital calm-num">${_escHtml(unequipped.length)} items · ${_escHtml(totalPoolWeight)} lb</span>
          </div>
          <div class="calm-prep-head-right">
            <button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="inventory:open-compendium-drawer">+ Add Item</button>
            <button type="button" class="calm-collapse-btn" data-action="gear:toggle-collapse" data-card="pool" aria-expanded="${isCollapsed ? 'false' : 'true'}">${_escHtml(colLbl)}</button>
          </div>
        </div>
        ${bodyHtml}
      </section>
    `;
  }

  // ---------------------------------------------------------------------------
  // Card 3: Consumables & Daily Charged Items
  // ---------------------------------------------------------------------------
  function _renderConsumablesCard(doc, derived, isFirst) {
    const inv = _getInvView(doc, derived);
    const cg = inv.consumablesGrouped || { allItems: [], byGroup: {} };
    const allItems = Array.isArray(cg.allItems) ? cg.allItems : [];
    const isCollapsed = Boolean(_state.collapsed.consumables);
    const colLbl = isFirst ? (isCollapsed ? 'Expand ▾' : 'Collapse ▴') : (isCollapsed ? '▾' : '▴');

    let bodyHtml = '';
    if (!isCollapsed) {
      const groupsHtml = CONSUMABLE_GROUP_META.map(g => {
        const list = (cg.byGroup && Array.isArray(cg.byGroup[g.key])) ? cg.byGroup[g.key] : [];
        const matched = list.filter(item => _matchesSearch(item, g.label));
        if (matched.length === 0) return '';

        const headHtml = root.UI.Calm.buildLevelHeadHtml({
          title: `${g.icon} ${g.label}`,
          slotPills: [`<span class="calm-slot-pill calm-num">${_escHtml(matched.length)}</span>`],
          rightHtml: ''
        });

        const rowsHtml = matched.map(item => {
          const isDaily = item.isDaily !== undefined
            ? Boolean(item.isDaily)
            : Boolean(item.dailyCharges && typeof item.dailyCharges.max === 'number');
          const curQty = isDaily ? (item.dailyCharges?.current ?? 0) : (item.qty ?? 0);
          const maxQty = isDaily ? (item.dailyCharges?.max ?? 0) : null;
          const isExhausted = curQty <= 0;
          const targetId = item.sourceType === 'pool'
            ? String(item.poolId ?? '')
            : (item.sourceType === 'slot' ? String(item.slotKey ?? '') : String(item.idx ?? ''));
          const qtyTag = isDaily ? `${curQty}/${maxQty}/day` : `×${curQty}`;
          const tags = [
            item.isBelt ? { label: 'On Belt', cls: 'calm-src-tag' } : null,
            item.fromSlot ? { label: 'Equipped', cls: 'calm-src-tag' } : null
          ].filter(Boolean);

          return root.UI.Calm.buildSpellRowHtml({
            name: item.name,
            summary: String(item.fullEffect || item.shortEffect || item.effect || 'Consumable item'),
            metaTag: qtyTag,
            spent: isExhausted,
            tags,
            rowAction: 'gear:consumable-info',
            rowData: { sourceType: item.sourceType || 'pool', id: targetId },
            castLabel: g.key === 'daily_charge' ? 'Trigger' : 'Use',
            castClass: 'calm-cast-support',
            disabled: isExhausted,
            castAction: 'gear:use-consumable',
            castData: { sourceType: item.sourceType || 'pool', id: targetId }
          });
        }).join('');

        return `<div class="calm-spell-lvl-group">${headHtml}<div class="calm-spell-rows">${rowsHtml}</div></div>`;
      }).filter(Boolean).join('');

      bodyHtml = `
        <div class="calm-gear-card-body">
          ${groupsHtml || '<div class="calm-empty-note">No consumables or daily charged magic items found.</div>'}
        </div>
      `;
    }

    return `
      <section class="calm-stacked-card calm-prep-card tone-emerald">
        <div class="calm-prep-card-head">
          <div class="calm-prep-head-left">
            <span class="calm-card-title">🧪 Consumables &amp; Charged Items</span>
            <span class="calm-prep-vital calm-num">${_escHtml(allItems.length)} active</span>
          </div>
          <div class="calm-prep-head-right">
            <button type="button" class="calm-collapse-btn" data-action="gear:toggle-collapse" data-card="consumables" aria-expanded="${isCollapsed ? 'false' : 'true'}">${_escHtml(colLbl)}</button>
          </div>
        </div>
        ${bodyHtml}
      </section>
    `;
  }

  // ---------------------------------------------------------------------------
  // Persistent Shell & Granular Render
  // ---------------------------------------------------------------------------
  function _ensureGearShell(mount) {
    let commandSlot = mount.querySelector('#calm-gear-command-slot');
    let cardsGrid = mount.querySelector('#calm-gear-cards-grid');
    if (commandSlot && cardsGrid) {
      const cardSlots = {};
      DEFAULT_GEAR_ORDER.forEach(id => { cardSlots[id] = cardsGrid.querySelector(`#calm-gear-card-slot-${id}`); });
      const emptySlot = cardsGrid.querySelector('#calm-gear-empty-slot');
      return { commandSlot, cardsGrid, cardSlots, emptySlot };
    }

    mount.innerHTML = [
      '<div id="calm-gear-command-slot"></div>',
      '<div id="calm-gear-cards-grid" class="calm-gear-cards-grid">',
      ...DEFAULT_GEAR_ORDER.map(id => `<div id="calm-gear-card-slot-${id}" class="calm-card-slot"></div>`),
      '<div id="calm-gear-empty-slot" class="calm-card-slot"></div>',
      '</div>'
    ].join('');

    commandSlot = mount.querySelector('#calm-gear-command-slot');
    cardsGrid = mount.querySelector('#calm-gear-cards-grid');
    const cardSlots = {};
    DEFAULT_GEAR_ORDER.forEach(id => { cardSlots[id] = cardsGrid.querySelector(`#calm-gear-card-slot-${id}`); });
    const emptySlot = cardsGrid.querySelector('#calm-gear-empty-slot');
    return { commandSlot, cardsGrid, cardSlots, emptySlot };
  }

  function _applyCardLayout(doc, shell) {
    const cfg = _getCardLayout(doc);
    const hiddenSet = new Set(Array.isArray(cfg.hidden) ? cfg.hidden : []);
    const visList = cfg.order.filter(id => !hiddenSet.has(id));

    cfg.order.forEach(id => {
      const slot = shell.cardSlots[id];
      if (!slot) return;
      const isVis = !hiddenSet.has(id);
      slot.hidden = !isVis;
      slot.classList.toggle('calm-span-half', isVis && cfg.spans[id] === 'half');
      if (isVis) shell.cardsGrid.appendChild(slot);
    });
    shell.emptySlot.hidden = visList.length > 0;
    if (visList.length === 0) {
      shell.emptySlot.innerHTML = `
        <div class="calm-stacked-card calm-prep-card">
          <div class="calm-empty-note" style="padding:18px;text-align:center;">
            All Gear cards are currently hidden via ⚙️ Layout. Click <strong>⚙️ Layout</strong> above to restore cards.
          </div>
        </div>
      `;
    }
    return visList;
  }

  function _withFocusRestore(ids, fn) {
    const active = typeof document !== 'undefined' ? document.activeElement : null;
    const activeId = active && active.id && ids.includes(active.id) ? active.id : null;
    const selStart = activeId && typeof active.selectionStart === 'number' ? active.selectionStart : null;
    const selEnd = activeId && typeof active.selectionEnd === 'number' ? active.selectionEnd : null;
    fn();
    if (activeId) {
      const next = document.getElementById(activeId);
      if (next) {
        next.focus();
        if (selStart !== null && selEnd !== null && typeof next.setSelectionRange === 'function') {
          try {
            next.setSelectionRange(selStart, selEnd);
          } catch (err) {
            if (typeof root.reportError === 'function') root.reportError('sheet_gear:restoreSelection', err);
          }
        }
      }
    }
  }

  function _renderCardById(cardId, doc, derived, isFirst) {
    if (cardId === 'bodySlots') return _renderBodySlotsCard(doc, derived, isFirst);
    if (cardId === 'pool') return _renderPoolCard(doc, derived, isFirst);
    if (cardId === 'consumables') return _renderConsumablesCard(doc, derived, isFirst);
    return '';
  }

  function render(onlySlots) {
    if (typeof document === 'undefined') return;
    const mount = document.getElementById('calm-gear-root');
    if (!mount) return;
    if (!_syncOwnership()) return;

    if (Array.isArray(onlySlots) && onlySlots.length > 0) {
      onlySlots.forEach(s => _dirtyCards.add(s));
    } else {
      _dirtyCards.add('command');
      DEFAULT_GEAR_ORDER.forEach(id => _dirtyCards.add(id));
    }
    if (!_isGearLensActive()) return;

    const savedScrollY = (typeof window !== 'undefined' && Array.isArray(onlySlots) && onlySlots.length > 0)
      ? window.scrollY
      : null;

    const doc = _getDoc();
    if (!doc) return;
    const sig = _getCharSignature(doc);
    if (sig !== _state.charSig) {
      _closePopover();
      _state.charSig = sig;
      _state.search = '';
      _state.poolCategory = 'all';
      _dirtyCards.add('command');
      DEFAULT_GEAR_ORDER.forEach(id => _dirtyCards.add(id));
    }

    const derived = _getDerived(doc);
    const shell = _ensureGearShell(mount);
    const visList = _applyCardLayout(doc, shell);
    const firstId = visList[0] || null;

    if (_dirtyCards.has('command') && shell.commandSlot) {
      _withFocusRestore(['calm-gear-search'], () => {
        shell.commandSlot.innerHTML = _renderCommandBarHtml(doc, derived);
      });
      _dirtyCards.delete('command');
    }

    visList.forEach(id => {
      if (!_dirtyCards.has(id)) return;
      const slot = shell.cardSlots[id];
      if (!slot) return;
      slot.innerHTML = _renderCardById(id, doc, derived, id === firstId);
      _dirtyCards.delete(id);
    });

    if (savedScrollY !== null && typeof window !== 'undefined' && typeof window.scrollTo === 'function' && Math.abs(window.scrollY - savedScrollY) > 2) {
      window.scrollTo(window.scrollX || 0, savedScrollY);
    }
  }

  function scheduleRender(opts) {
    const list = Array.isArray(opts) ? opts : (opts && Array.isArray(opts.dirty) ? opts.dirty : null);
    if (list && list.length > 0) {
      list.forEach(s => _dirtyCards.add(s));
    } else {
      _dirtyCards.add('command');
      DEFAULT_GEAR_ORDER.forEach(id => _dirtyCards.add(id));
    }
    if (_rafId) return;
    const raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (fn => setTimeout(fn, 0));
    _rafId = raf(() => {
      _rafId = 0;
      const pending = Array.from(_dirtyCards);
      render(pending.length > 0 ? pending : null);
    });
  }

  // ---------------------------------------------------------------------------
  // Delegated Actions (`gear:*`)
  // ---------------------------------------------------------------------------
  function _refreshLayoutPopover(doc, anchorEl) {
    const anchor = anchorEl || _layoutPopoverAnchor || document.querySelector('[data-action="gear:layout-menu"]');
    if (!anchor) return;
    _layoutPopoverAnchor = anchor;
    const cfg = _getCardLayout(doc);
    const grid = document.getElementById('calm-gear-cards-grid');
    const disableHalf = Boolean(grid && grid.clientWidth > 0 && grid.clientWidth < 860);
    const html = (root.UI && root.UI.Calm && root.UI.Calm.Layout)
      ? root.UI.Calm.Layout.buildPopoverHtml({
          prefix: 'gear',
          visibleOrder: cfg.order,
          spans: cfg.spans,
          hidden: cfg.hidden,
          cardMeta: CARD_META,
          allowHide: true,
          disableHalf
        })
      : '';
    _showPopover(anchor, '⚙️ Gear Layout', html, 336, 'layout');
  }

  function _setCoinValue(field, rawVal, keepOpenAnchor, opts = {}) {
    if (!['pp', 'gp', 'sp', 'cp'].includes(field)) return;
    const val = Math.max(0, Math.floor(Number(rawVal) || 0));
    if (root.CharStore && typeof root.CharStore.dispatch === 'function') {
      root.CharStore.dispatch({
        type: 'inventory/updateWealth',
        payload: { field, value: val },
        meta: { label: `Update ${field.toUpperCase()}` }
      });
    } else {
      if (typeof root.reportError === 'function') {
        root.reportError('sheet_gear:setCoinValue', new Error('CharStore.dispatch unavailable for inventory/updateWealth'));
      }
      const doc = _getDoc();
      if (doc) {
        if (!doc.wealth || typeof doc.wealth !== 'object') doc.wealth = { pp: 0, gp: 0, sp: 0, cp: 0 };
        doc.wealth[field] = val;
      }
    }
    render(['command']);
    if (opts && opts.preserveInputs) {
      const pop = _getPopover();
      const totalsEl = pop && !pop.hidden && pop.querySelector ? pop.querySelector('.calm-curr-totals') : null;
      if (totalsEl) {
        const doc = _getDoc();
        const wv = _getInvView(doc, _getDerived(doc)).wealthView || { totalGpEquivalent: 0, gearGpValue: 0 };
        totalsEl.innerHTML = `
          <span>Total Coin: <strong class="calm-num">${_escHtml(wv.totalGpEquivalent ?? 0)} GP</strong></span>
          <span>Gear Value: <strong class="calm-num">${_escHtml(wv.gearGpValue ?? 0)} GP</strong></span>
        `;
      }
    } else if (keepOpenAnchor) {
      _openCurrencyPopover(keepOpenAnchor);
    }
  }

  function _registerActions() {
    if (!root.Actions || typeof root.Actions.register !== 'function') return;

    root.Actions.register('gear:close-popover', () => _closePopover());

    root.Actions.register('gear:search', (el) => {
      _state.search = el ? String(el.value || '') : '';
      DEFAULT_GEAR_ORDER.forEach(id => _dirtyCards.add(id));
      render(DEFAULT_GEAR_ORDER);
    });

    root.Actions.register('gear:slots-view', (_el, data) => {
      _state.slotsView = data && data.view === 'list' ? 'list' : 'silhouette';
      render(['bodySlots']);
    });

    root.Actions.register('gear:entity-view', (_el, data) => {
      _state.entityView = data && data.entity === 'companion' ? 'companion' : 'hero';
      render(['bodySlots']);
    });

    root.Actions.register('gear:pool-cat', (_el, data) => {
      _state.poolCategory = (data && data.cat) || 'all';
      render(['pool']);
    });

    root.Actions.register('gear:toggle-collapse', (_el, data) => {
      const card = data && data.card;
      if (!card || !DEFAULT_GEAR_ORDER.includes(card)) return;
      _state.collapsed[card] = !_state.collapsed[card];
      _saveCollapsed();
      render([card]);
    });

    root.Actions.register('gear:encumbrance-info', (el, _data, ev) => {
      if (ev) ev.stopPropagation();
      if (_isPopoverOpenKind('encumbrance')) { _closePopover(); return; }
      _openEncumbrancePopover(el);
    });

    root.Actions.register('gear:currency-popover', (el, _data, ev) => {
      if (ev) ev.stopPropagation();
      if (_isPopoverOpenKind('currency')) { _closePopover(); return; }
      _openCurrencyPopover(el);
    });

    root.Actions.register('gear:set-coin', (el, data) => {
      const field = data && data.field;
      const anchor = document.querySelector('[data-action="gear:currency-popover"]');
      _setCoinValue(field, el ? el.value : 0, anchor, { preserveInputs: true });
    });

    root.Actions.register('gear:nudge-coin', (_el, data) => {
      const field = data && data.field;
      const delta = Number(data && data.delta) || 0;
      const doc = _getDoc();
      const inv = _getInvView(doc, _getDerived(doc));
      const cur = Number(inv.wealthView?.[field]) || 0;
      const anchor = document.querySelector('[data-action="gear:currency-popover"]');
      _setCoinValue(field, Math.max(0, cur + delta), anchor, { preserveInputs: false });
    });

    root.Actions.register('gear:slot-pin-click', (el, data, ev) => {
      if (ev) ev.stopPropagation();
      const sk = data && data.slotKey;
      if (!sk) return;
      const doc = _getDoc();
      const s = _getInvView(doc, _getDerived(doc)).bodySlotsView?.slotsByKey?.[sk];
      if (s && s.isOccupied) {
        _openItemInfoPopover(el, s, { slotKey: sk, slotLabel: SLOT_DEF_BY_KEY[sk]?.fullLabel || sk, icon: SLOT_DEF_BY_KEY[sk]?.icon });
      } else if (root.Actions.has('inventory:open-slot-equip')) {
        root.Actions.invoke('inventory:open-slot-equip', { slotKey: sk }, ev);
      }
    });

    root.Actions.register('gear:slot-info', (el, data, ev) => {
      if (ev) ev.stopPropagation();
      const sk = data && data.slotKey;
      if (!sk) return;
      const doc = _getDoc();
      const s = _getInvView(doc, _getDerived(doc)).bodySlotsView?.slotsByKey?.[sk];
      if (!s || !s.isOccupied) {
        if (root.Actions.has('inventory:open-slot-equip')) {
          root.Actions.invoke('inventory:open-slot-equip', { slotKey: sk }, ev);
        }
        return;
      }
      _openItemInfoPopover(el, s, { slotKey: sk, slotLabel: SLOT_DEF_BY_KEY[sk]?.fullLabel || sk, icon: SLOT_DEF_BY_KEY[sk]?.icon });
    });

    root.Actions.register('gear:slot-more', (el, data, ev) => {
      if (ev) ev.stopPropagation();
      const sk = data && data.slotKey;
      if (!sk) return;
      const doc = _getDoc();
      const s = _getInvView(doc, _getDerived(doc)).bodySlotsView?.slotsByKey?.[sk];
      if (!s || !s.isOccupied) return;
      const isWildCapable = Boolean(doc && _getDerived(doc)?.activeForm?.eligible);
      const items = [
        `<button type="button" class="calm-pop-menu-btn" data-action="inventory:open-slot-equip" data-slot-key="${_escAttr(sk)}"><span>⇄ Swap Item</span></button>`,
        `<button type="button" class="calm-pop-menu-btn" data-action="inventory:toggle-slot-active" data-slot-key="${_escAttr(sk)}"><span>${s.isActive ? '⏸ Deactivate' : '▶ Activate'}</span></button>`,
        s.dailyCharges ? `<button type="button" class="calm-pop-menu-btn" data-action="inventory:restore-slot-charge" data-slot-key="${_escAttr(sk)}" data-amount="1"><span>↺ Restore +1 Charge</span></button>` : '',
        isWildCapable ? `<button type="button" class="calm-pop-menu-btn" data-action="inventory:toggle-wilding-clasp" data-slot-key="${_escAttr(sk)}"><span>🔗 ${s.hasWildingClasp ? 'Remove Wilding Clasp' : 'Attach Wilding Clasp'}</span></button>` : '',
        _canForgeItem(s) ? `<button type="button" class="calm-pop-menu-btn" data-action="inventory:forge-slot-item" data-slot-key="${_escAttr(sk)}"><span>🛠️ Open in Rule Crafter</span></button>` : '',
        `<button type="button" class="calm-pop-menu-btn" data-action="inventory:unequip-slot" data-slot-key="${_escAttr(sk)}"><span>✕ Unequip</span></button>`
      ].filter(Boolean).join('');
      _showPopover(el, s.name || 'Slot Options', `<div class="calm-pop-menu-list">${items}</div>`, 240, 'menu');
    });

    root.Actions.register('gear:pool-info', (el, data, ev) => {
      if (ev && ev.target && ev.target.closest && ev.target.closest('select')) return;
      if (ev) ev.stopPropagation();
      const pid = String((data && data.itemId) || '');
      const doc = _getDoc();
      const r = (_getInvView(doc, _getDerived(doc)).poolRows || []).find(x => String(x?.id ?? '') === pid);
      if (r) _openItemInfoPopover(el, r, { poolId: pid, isConsumable: _isConsumablePoolRow(r), icon: '🎒' });
    });

    root.Actions.register('gear:pool-more', (el, data, ev) => {
      if (ev) ev.stopPropagation();
      const pid = String((data && data.itemId) || '');
      const doc = _getDoc();
      const r = (_getInvView(doc, _getDerived(doc)).poolRows || []).find(x => String(x?.id ?? '') === pid);
      if (!r) return;
      const items = [
        `<button type="button" class="calm-pop-menu-btn" data-action="inventory:adjust-pool-qty" data-item-id="${_escAttr(pid)}" data-delta="1" data-keep-open="1"><span>➕ Qty +1</span></button>`,
        `<button type="button" class="calm-pop-menu-btn" data-action="inventory:adjust-pool-qty" data-item-id="${_escAttr(pid)}" data-delta="-1" data-keep-open="1"><span>➖ Qty -1</span></button>`,
        (_isConsumablePoolRow(r) || _isPackOnlyPoolRow(r))
          ? `<button type="button" class="calm-pop-menu-btn" data-action="inventory:toggle-pool-belt" data-item-id="${_escAttr(pid)}"><span>${r.isBelt ? '✖ Remove from Belt' : '⚡ Pin to Belt'}</span></button>`
          : `<button type="button" class="calm-pop-menu-btn" data-action="inventory:equip-pool-item" data-item-id="${_escAttr(pid)}"><span>⚡ Equip to Slot</span></button>`,
        _canForgeItem(r)
          ? `<button type="button" class="calm-pop-menu-btn" data-action="inventory:forge-pool-item" data-item-id="${_escAttr(pid)}"><span>🛠️ Open in Rule Crafter</span></button>`
          : '',
        `<button type="button" class="calm-pop-menu-btn" data-action="inventory:delete-pool-item" data-item-id="${_escAttr(pid)}"><span>🗑️ Delete Item</span></button>`
      ].filter(Boolean).join('');
      _showPopover(el, r.name || 'Item Options', `<div class="calm-pop-menu-list">${items}</div>`, 235, 'menu');
    });

    root.Actions.register('gear:use-pool-item', (el, data, ev) => {
      if (ev) ev.stopPropagation();
      const pid = String((data && data.itemId) || '');
      if (root.Actions.has('consumable:use')) {
        root.Actions.invoke('consumable:use', { sourceType: 'pool', id: pid }, ev);
      }
      scheduleRender();
    });

    root.Actions.register('gear:consumable-info', (el, data, ev) => {
      if (ev) ev.stopPropagation();
      const srcType = String((data && data.sourceType) || 'pool');
      const idVal = String((data && data.id) || '');
      const doc = _getDoc();
      const all = _getInvView(doc, _getDerived(doc)).consumablesGrouped?.allItems || [];
      const found = all.find(x => {
        const xId = x.sourceType === 'pool' ? String(x.poolId ?? '') : (x.sourceType === 'slot' ? String(x.slotKey ?? '') : String(x.idx ?? ''));
        return x.sourceType === srcType && xId === idVal;
      });
      if (found) {
        _openItemInfoPopover(el, found.raw || found, {
          slotKey: found.sourceType === 'slot' ? idVal : undefined,
          poolId: found.sourceType === 'pool' ? idVal : undefined,
          isConsumable: true,
          icon: '🧪'
        });
      }
    });

    root.Actions.register('gear:use-consumable', (el, data, ev) => {
      if (ev) ev.stopPropagation();
      const srcType = String((data && data.sourceType) || 'pool');
      const idVal = String((data && data.id) || '');
      if (root.Actions.has('consumable:use')) {
        root.Actions.invoke('consumable:use', { sourceType: srcType, id: idVal }, ev);
      }
      scheduleRender();
    });

    root.Actions.register('gear:sil-menu', (el, _data, ev) => {
      if (ev) ev.stopPropagation();
      const items = [
        `<button type="button" class="calm-pop-menu-btn" data-action="inventory:silhouette-menu-command" data-command="upload"><span>📁 Upload Custom Portrait</span></button>`,
        `<button type="button" class="calm-pop-menu-btn" data-action="inventory:silhouette-menu-command" data-command="url"><span>🔗 Load Image URL</span></button>`,
        `<button type="button" class="calm-pop-menu-btn" data-action="inventory:silhouette-menu-command" data-command="reset"><span>↺ Reset Default Warrior</span></button>`
      ].join('');
      _showPopover(el, '🖼️ Silhouette Portrait', `<div class="calm-pop-menu-list">${items}</div>`, 240, 'menu');
    });

    root.Actions.register('gear:layout-menu', (el, _data, ev) => {
      if (ev) ev.stopPropagation();
      if (_isPopoverOpenKind('layout')) { _closePopover(); return; }
      const doc = _getDoc();
      if (doc) _refreshLayoutPopover(doc, el);
    });

    root.Actions.register('gear:layout-move', (_el, data) => {
      const doc = _getDoc();
      const cardId = data && data.cardId;
      const dir = Number(data && data.dir) || 0;
      if (!doc || !cardId || !dir) return;
      const cfg = _getCardLayout(doc);
      const pos = cfg.order.indexOf(cardId);
      const nextPos = pos + (dir < 0 ? -1 : 1);
      if (pos < 0 || nextPos < 0 || nextPos >= cfg.order.length) return;
      const tmp = cfg.order[pos];
      cfg.order[pos] = cfg.order[nextPos];
      cfg.order[nextPos] = tmp;
      _saveCardLayout(doc, cfg);
      render(DEFAULT_GEAR_ORDER);
      _refreshLayoutPopover(doc, null);
    });

    root.Actions.register('gear:layout-span', (_el, data) => {
      const doc = _getDoc();
      const cardId = data && data.cardId;
      const span = (data && data.span) === 'half' ? 'half' : 'full';
      if (!doc || !DEFAULT_GEAR_ORDER.includes(cardId)) return;
      const cfg = _getCardLayout(doc);
      cfg.spans[cardId] = span;
      _saveCardLayout(doc, cfg);
      render([cardId]);
      _refreshLayoutPopover(doc, null);
    });

    root.Actions.register('gear:layout-toggle', (_el, data) => {
      const doc = _getDoc();
      const cardId = data && data.cardId;
      if (!doc || !DEFAULT_GEAR_ORDER.includes(cardId)) return;
      const cfg = _getCardLayout(doc);
      const hid = new Set(cfg.hidden || []);
      if (hid.has(cardId)) hid.delete(cardId);
      else hid.add(cardId);
      cfg.hidden = Array.from(hid);
      _saveCardLayout(doc, cfg);
      render([cardId]);
      _refreshLayoutPopover(doc, null);
    });

    root.Actions.register('gear:layout-reset', () => {
      const doc = _getDoc();
      if (!doc) return;
      _saveCardLayout(doc, { order: DEFAULT_GEAR_ORDER.slice(), spans: {}, hidden: [], preview: [] });
      render(DEFAULT_GEAR_ORDER);
      _refreshLayoutPopover(doc, null);
    });
  }

  function _init() {
    if (_booted) return;
    _booted = true;
    _syncOwnership();
    _registerActions();

    if (root.Sheet && root.Sheet.regions) {
      root.Sheet.regions.register('calm.gear', {
        slices: ['inventory', 'combat', 'abilities', 'effects', 'companions', '*'],
        render: (payload) => {
          const sl = Array.isArray(payload && payload.slices) ? payload.slices : ['*'];
          if (sl.includes('*') || sl.some(s => ['inventory', 'combat', 'abilities', 'effects', 'companions'].includes(s))) {
            scheduleRender();
          }
        }
      });
    }

    if (typeof document !== 'undefined') {
      document.addEventListener('keydown', (ev) => {
        if ((ev.key === 'Enter' || ev.key === ' ') && ev.target && ev.target.closest) {
          const tag = String(ev.target.tagName || '').toLowerCase();
          if (['input', 'textarea', 'select', 'button', 'a'].includes(tag)) return;
          const btnEl = ev.target.closest('#calm-gear-root [role="button"][data-action]');
          if (btnEl && typeof btnEl.click === 'function') {
            ev.preventDefault();
            btnEl.click();
          }
        }
      });

      let _dragCardId = null;
      document.addEventListener('dragstart', (ev) => {
        const row = ev.target && ev.target.closest ? ev.target.closest('#calm-gear-popover .calm-layout-row[data-layout-card-id]') : null;
        if (!row) return;
        _dragCardId = row.getAttribute('data-layout-card-id');
        row.classList.add('is-dragging');
        if (ev.dataTransfer) {
          ev.dataTransfer.effectAllowed = 'move';
          try {
            ev.dataTransfer.setData('text/plain', _dragCardId || '');
          } catch (err) {
            if (typeof root.reportError === 'function') root.reportError('sheet_gear:dragStart', err);
          }
        }
      });
      document.addEventListener('dragover', (ev) => {
        if (!_dragCardId) return;
        const row = ev.target && ev.target.closest ? ev.target.closest('#calm-gear-popover .calm-layout-row[data-layout-card-id]') : null;
        if (!row) return;
        ev.preventDefault();
        row.classList.add('is-drop-target');
      });
      document.addEventListener('dragleave', (ev) => {
        const row = ev.target && ev.target.closest ? ev.target.closest('#calm-gear-popover .calm-layout-row[data-layout-card-id]') : null;
        if (row) row.classList.remove('is-drop-target');
      });
      document.addEventListener('dragend', () => {
        _dragCardId = null;
        document.querySelectorAll('#calm-gear-popover .calm-layout-row').forEach(r => r.classList.remove('is-dragging', 'is-drop-target'));
      });
      document.addEventListener('drop', (ev) => {
        const row = ev.target && ev.target.closest ? ev.target.closest('#calm-gear-popover .calm-layout-row[data-layout-card-id]') : null;
        if (!row || !_dragCardId) return;
        ev.preventDefault();
        const targetId = row.getAttribute('data-layout-card-id');
        const srcId = _dragCardId;
        _dragCardId = null;
        document.querySelectorAll('#calm-gear-popover .calm-layout-row').forEach(r => r.classList.remove('is-dragging', 'is-drop-target'));
        if (!srcId || !targetId || srcId === targetId) return;
        const doc = _getDoc();
        if (!doc) return;
        const cfg = _getCardLayout(doc);
        const order = cfg.order.filter(id => id !== srcId);
        const tgtIdx = order.indexOf(targetId);
        if (tgtIdx < 0) return;
        order.splice(tgtIdx, 0, srcId);
        cfg.order = order;
        _saveCardLayout(doc, cfg);
        scheduleRender();
        _refreshLayoutPopover(doc, null);
      });
    }

    if (typeof window !== 'undefined') {
      window.addEventListener('resize', () => {
        _syncOwnership();
        if (_isGearLensActive()) scheduleRender();
      });
    }
    if (root.Sheet && root.Sheet.shell && typeof root.Sheet.shell.onModeChange === 'function') {
      root.Sheet.shell.onModeChange(() => _syncOwnership());
    }

    scheduleRender();
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', _init);
    } else {
      _init();
    }
  }

  const gearApi = {
    render,
    scheduleRender,
    syncOwnership: _syncOwnership
  };

  if (root && root.Sheet) {
    root.Sheet.gear = gearApi;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = gearApi;
  }
})(typeof window !== 'undefined' ? window : globalThis);
