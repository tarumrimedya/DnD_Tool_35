/**
 * Joyful-Fermi — Calm Sheet Top Bar, 272px 3x2 Left Spine, Pin-to-Right Effects Rail,
 * Center Rule Master Sync & Floating Dice Drawer (Phase 1)
 *
 * Attaches onto existing `window.Sheet.spine` (`0` new window.* globals, `0` inline events).
 */
(function (root) {
  'use strict';

  const STORAGE_RIGHT_PIN_KEY = 'dnd35_calm_right_pinned';
  const STORAGE_RM_COLLAPSED_KEY = 'dnd35_calm_rm_collapsed';
  const LENS_TO_TAB = {
    play: 'tab-combat',
    prep: 'tab-spells',
    gear: 'tab-inventory',
    build: 'tab-core'
  };
  const TAB_TO_LENS = {
    'tab-combat': 'play',
    'tab-spells': 'prep',
    'tab-inventory': 'gear',
    'tab-core': 'build',
    'tab-defense': 'build'
  };

  let _activeEntityId = 'self';
  let _hpMode = 'damage';
  let _hpPopoverOpen = false;
  let _rightPinned = false;
  let _rightTab = 'live';
  let _openedViaDice = false;
  let _diceOpen = false;
  let _spineDrawerOpen = false;
  let _activeLens = 'play';
  let _booted = false;
  let _rmObserver = null;
  let _spineRafId = 0;
  const _slotHtmlCache = {};

  function _resolveHpState(hp) {
    const c = Number(hp && hp.current) || 0;
    const m = Math.max(1, Number(hp && hp.max) || 1);
    const rawCond = (hp && hp.condition && typeof hp.condition === 'object')
      ? String(hp.condition.label || hp.condition.status || '')
      : String((hp && hp.condition) || '');
    const norm = rawCond.trim();
    const low = norm.toLowerCase();
    if (norm && low !== 'healthy') {
      const tone = /dead|dying|unconscious|disabled/.test(low) ? 'crit' : 'warn';
      return { label: norm, tone };
    }
    const pct = c / m;
    if (c <= -10) return { label: 'Dead', tone: 'crit' };
    if (c < 0) return { label: 'Dying', tone: 'crit' };
    if (c === 0) return { label: 'Disabled', tone: 'crit' };
    if (pct <= 0.25) return { label: 'Critical', tone: 'crit' };
    if (pct <= 0.5) return { label: 'Wounded', tone: 'warn' };
    return { label: 'Healthy', tone: 'ok' };
  }

  function _patchCachedEl(el, cacheKey, html) {
    if (!el) return false;
    if (_slotHtmlCache[cacheKey] === html && el.childElementCount > 0) return false;
    _slotHtmlCache[cacheKey] = html;
    el.innerHTML = html;
    return true;
  }

  function _scheduleSpineRender() {
    if (_spineRafId) return;
    const raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (fn => setTimeout(fn, 0));
    _spineRafId = raf(() => {
      _spineRafId = 0;
      if (!_isCalmDesktop()) return;
      renderTopbar();
      renderSpine();
    });
  }

  function _escHtml(val) {
    if (typeof root !== 'undefined' && root.UI && typeof root.UI.escapeHtml === 'function') {
      return root.UI.escapeHtml(val);
    }
    return String(val === undefined || val === null ? '' : val).replace(/[&<>"']/g, ch => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[ch]));
  }

  function _escAttr(val) {
    if (typeof root !== 'undefined' && root.UI && typeof root.UI.escapeAttr === 'function') {
      return root.UI.escapeAttr(val);
    }
    return _escHtml(val);
  }

  function _fmtSigned(n) {
    const num = Number(n) || 0;
    return num >= 0 ? `+${num}` : String(num);
  }

  function _getDoc() {
    if (root.CharStore && typeof root.CharStore.getDoc === 'function') {
      const d = root.CharStore.getDoc();
      if (d) return d;
    }
    return root.character || null;
  }

  function _getDerived() {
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
    return null;
  }

  function _isCalmDesktop() {
    return Boolean(
      root.Sheet &&
      root.Sheet.shell &&
      (typeof root.Sheet.shell.isCalmLayout === 'function'
        ? root.Sheet.shell.isCalmLayout()
        : root.Sheet.shell.isCalm())
    );
  }

  function _readPinPref() {
    if (typeof window !== 'undefined' && window.innerWidth < 1024) return false;
    try {
      const saved = localStorage.getItem(STORAGE_RIGHT_PIN_KEY);
      if (saved === '1') return true;
      if (saved === '0') return false;
      return typeof window !== 'undefined' && window.innerWidth >= 1280;
    } catch (err) {
      if (typeof reportError === 'function') reportError('sheet_spine:pinPref', err);
      return false;
    }
  }

  function _writePinPref(val) {
    try {
      localStorage.setItem(STORAGE_RIGHT_PIN_KEY, val ? '1' : '0');
    } catch (err) {
      if (typeof reportError === 'function') reportError('sheet_spine:pinPrefWrite', err);
    }
  }

  function _syncDatasetFlags() {
    if (typeof document === 'undefined' || !document.documentElement) return;
    document.documentElement.dataset.calmLens = _activeLens;
    document.documentElement.dataset.calmRightPinned = _rightPinned ? '1' : '0';
    document.documentElement.dataset.calmRightTab = _rightTab;
    document.documentElement.dataset.calmDiceOpen = _diceOpen ? '1' : '0';
    document.documentElement.dataset.calmSpineOpen = _spineDrawerOpen ? '1' : '0';
    if (!document.documentElement.style.getPropertyValue('--calm-dice-color')) {
      try {
        const dc = typeof localStorage !== 'undefined' ? (localStorage.getItem('dnd_dice_color') || '#851316') : '#851316';
        document.documentElement.style.setProperty('--calm-dice-color', dc);
      } catch (e) {
        if (typeof root.reportError === 'function') root.reportError('sheet_spine:diceColor', e);
      }
    }
    const diceFab = document.getElementById('calm-dice-fab');
    if (diceFab) diceFab.setAttribute('aria-expanded', _diceOpen ? 'true' : 'false');
    const liveFab = document.getElementById('calm-live-fab');
    if (liveFab) liveFab.setAttribute('aria-expanded', (_rightPinned && _rightTab === 'live') ? 'true' : 'false');
  }

  function _syncAuthNodes() {
    if (typeof document === 'undefined') return;
    const slot = document.getElementById('user-profile-slot');
    const pill = document.getElementById('sync-status-pill');
    const topbarAuth = document.getElementById('calm-topbar-auth');
    const heroCtrls = document.getElementById('hero-right-controls');
    if (_isCalmDesktop() && topbarAuth) {
      if (pill && pill.parentElement !== topbarAuth) topbarAuth.appendChild(pill);
      if (slot && slot.parentElement !== topbarAuth) topbarAuth.appendChild(slot);
    } else if (heroCtrls) {
      if (slot && slot.parentElement !== heroCtrls) heroCtrls.prepend(slot);
      const toggleRow = heroCtrls.querySelector('[data-action="calm:toggle-shell"]')?.parentElement;
      if (pill && toggleRow && pill.parentElement !== toggleRow) toggleRow.prepend(pill);
    }
  }

  function _syncOwnership() {
    if (!root.Sheet || !root.Sheet.regions) return;
    _syncAuthNodes();
    if (_isCalmDesktop()) {
      root.Sheet.regions.claim('hud', 'sheet_spine');
      root.Sheet.regions.claim('abilities', 'sheet_spine');
      root.Sheet.regions.claim('profile', 'sheet_spine');
    } else {
      root.Sheet.regions.release('hud', 'sheet_spine');
      root.Sheet.regions.release('abilities', 'sheet_spine');
      root.Sheet.regions.release('profile', 'sheet_spine');
    }
  }

  // ---------------------------------------------------------------------------
  // 1. Topbar (Hub, 4 Equal Lenses, Auth/Sync, Notes / Theme / Settings)
  // ---------------------------------------------------------------------------
  function renderMobileNav() {
    const mob = typeof document !== 'undefined' ? document.getElementById('calm-mobile-nav') : null;
    if (!mob) return;
    const lenses = [
      { id: 'play', icon: '⚔️', label: 'Play' },
      { id: 'prep', icon: '☀️', label: 'Prep' },
      { id: 'gear', icon: '🎒', label: 'Gear' },
      { id: 'build', icon: '🛠️', label: 'Build' }
    ];
    const html = `
      ${lenses.map(l => `
        <button type="button" role="tab" aria-selected="${_activeLens === l.id && !_spineDrawerOpen ? 'true' : 'false'}"
          class="calm-mob-tab${_activeLens === l.id && !_spineDrawerOpen ? ' active' : ''}"
          data-action="calm:lens" data-lens="${_escAttr(l.id)}">
          <span class="calm-mob-ico" aria-hidden="true">${l.icon}</span>
          <span class="calm-mob-lbl">${_escHtml(l.label)}</span>
        </button>
      `).join('')}
      <button type="button"
        class="calm-mob-tab${_spineDrawerOpen ? ' active' : ''}"
        data-action="calm:spine-toggle"
        aria-expanded="${_spineDrawerOpen ? 'true' : 'false'}">
        <span class="calm-mob-ico" aria-hidden="true">👤</span>
        <span class="calm-mob-lbl">Vitals</span>
      </button>
    `;
    _patchCachedEl(mob, 'mobile-nav', html);
  }

  function renderTopbar() {
    const bar = typeof document !== 'undefined' ? document.getElementById('calm-topbar') : null;
    if (!bar) return;

    const curTheme = root.Sheet && root.Sheet.theme ? root.Sheet.theme.get() : 'slate';
    const themeLabel = curTheme === 'obsidian' ? 'Obsidian' : (curTheme === 'midnight' ? 'Midnight' : 'Slate');

    const lenses = [
      { id: 'play', icon: '⚔️', label: 'Play' },
      { id: 'prep', icon: '☀️', label: 'Prep' },
      { id: 'gear', icon: '🎒', label: 'Gear' },
      { id: 'build', icon: '🛠️', label: 'Build' }
    ];

    const hasLiveResult = Boolean(root.Sheet && root.Sheet.results && typeof root.Sheet.results.getLast === 'function' && root.Sheet.results.getLast());
    const isDockOpen = Boolean(_rightPinned || _diceOpen);
    const d20BtnSvg = '<svg class="calm-tb-dice-ico" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><polygon points="50,4 90,27 90,73 50,96 10,73 10,27" fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="6" stroke-linejoin="round"/><polygon points="28,33 72,33 50,73" fill="currentColor" fill-opacity="0.32" stroke="currentColor" stroke-width="5" stroke-linejoin="round"/><line x1="28" y1="33" x2="50" y2="4" stroke="currentColor" stroke-width="4.5"/><line x1="72" y1="33" x2="50" y2="4" stroke="currentColor" stroke-width="4.5"/><text x="50" y="58" text-anchor="middle" fill="currentColor" font-size="22" font-weight="900" font-family="system-ui, sans-serif">20</text></svg>';

    const leftEl = document.getElementById('calm-topbar-left');
    const navEl = document.getElementById('calm-topbar-nav');
    const actionsEl = document.getElementById('calm-topbar-actions');

    const leftHtml = `
      <a href="hub.html" class="calm-tb-btn" title="Return to Campaign Hub">≡ <span class="calm-tb-lbl">Hub</span></a>
      <button type="button" class="calm-tb-btn calm-mobile-only${_spineDrawerOpen ? ' active' : ''}" data-action="calm:spine-toggle" aria-expanded="${_spineDrawerOpen ? 'true' : 'false'}" title="Character Vitals &amp; Stats">👤 <span class="calm-tb-lbl">Stats</span></button>
    `;
    const navHtml = lenses.map(l => `
      <button type="button" role="tab" aria-selected="${_activeLens === l.id ? 'true' : 'false'}"
        class="calm-lens-tab ${_activeLens === l.id ? 'active' : ''}"
        data-action="calm:lens" data-lens="${_escAttr(l.id)}">
        <span aria-hidden="true">${l.icon}</span>
        <span>${_escHtml(l.label)}</span>
      </button>
    `).join('');
    const actionsHtml = `
      <button type="button" id="calm-dice-fab" class="calm-tb-btn calm-tb-dice${isDockOpen ? ' active' : ''}" data-action="calm:dice-toggle" aria-expanded="${isDockOpen ? 'true' : 'false'}" title="Open Live Roll Log &amp; 3D Dice Tray">
        ${d20BtnSvg}<span class="calm-tb-lbl">Dice &amp; Logs</span>${hasLiveResult && !isDockOpen ? '<span class="calm-live-dot" aria-hidden="true"></span>' : ''}
      </button>
      <button type="button" class="calm-tb-btn" data-action="hud:open-quest-notebook" title="Open Quest Logs &amp; Mindmap">📝 <span class="calm-tb-lbl">Notes</span></button>
      <button type="button" class="calm-tb-btn" data-action="hud:open-settings-modal" title="Settings, Theme (${_escAttr(themeLabel)}) &amp; Dice Speed">⚙️</button>
    `;

    if (leftEl && navEl && actionsEl) {
      _patchCachedEl(leftEl, 'topbar-left', leftHtml);
      _patchCachedEl(navEl, 'topbar-nav', navHtml);
      _patchCachedEl(actionsEl, 'topbar-actions', actionsHtml);
    } else {
      const topbarHtml = `
        <div id="calm-topbar-left" class="calm-tb-left">${leftHtml}</div>
        <nav id="calm-topbar-nav" class="calm-lens-nav" role="tablist" aria-label="Sheet lenses">${navHtml}</nav>
        <div id="calm-topbar-right" class="calm-tb-right">
          <div id="calm-topbar-auth" class="calm-tb-auth"></div>
          <div id="calm-topbar-actions" class="calm-tb-actions">${actionsHtml}</div>
        </div>
      `;
      _patchCachedEl(bar, 'topbar', topbarHtml);
    }
    _syncAuthNodes();
    renderMobileNav();
  }

  // ---------------------------------------------------------------------------
  // 2. Data Extractors for Spine & Popovers (RAW Single Source of Truth)
  // ---------------------------------------------------------------------------
  function _getEntityView() {
    const doc = _getDoc();
    const derived = _getDerived();
    if (root.RuleEngine && typeof root.RuleEngine.deriveEntityView === 'function' && derived) {
      return root.RuleEngine.deriveEntityView(derived, _activeEntityId);
    }
    const hp = (doc && doc.hp) || { current: 10, max: 10, temp: 0, nonlethal: 0 };
    return {
      id: 'self',
      isCompanion: false,
      name: (doc && doc.name) || 'Hero',
      hp: {
        current: Number(hp.current ?? hp.max ?? 10),
        max: Math.max(1, Number(hp.max ?? 10)),
        temp: Math.max(0, Number(hp.temp ?? 0)),
        nonlethal: Math.max(0, Number(hp.nonlethal ?? 0)),
        condition: Number(hp.current) <= 0 ? (Number(hp.current) === 0 ? 'Disabled' : 'Dying') : 'Healthy'
      },
      ac: (doc && doc.acBreakdown) || { total: 10, touch: 10, flatFooted: 10 },
      saves: {
        fort: Number(doc && doc.evaluatedSaves && doc.evaluatedSaves.fort) || 0,
        ref: Number(doc && doc.evaluatedSaves && doc.evaluatedSaves.ref) || 0,
        will: Number(doc && doc.evaluatedSaves && doc.evaluatedSaves.will) || 0
      },
      speed: { land: Number(doc && (doc.effectiveSpeed || doc.baseSpeed)) || 30 }
    };
  }

  function _getCompanionsList() {
    const derived = _getDerived();
    if (derived && derived.companions && Array.isArray(derived.companions.list)) {
      return derived.companions.list;
    }
    const doc = _getDoc();
    return Array.isArray(doc && doc.companions) ? doc.companions : [];
  }

  function _getActiveEffectsData() {
    const doc = _getDoc();
    const derived = _getDerived();
    const buffs = (derived && Array.isArray(derived.activeBuffs) ? derived.activeBuffs : null)
      || (doc && Array.isArray(doc.buffs) ? doc.buffs.filter(b => b && b.active !== false) : []);
    const condRaw = (derived && Array.isArray(derived.conditions) ? derived.conditions : null)
      || (doc && Array.isArray(doc.conditions) ? doc.conditions : []);
    const conditions = condRaw.filter(Boolean).map(c => (typeof c === 'string' ? c : (c.name || c.label || c.id || 'Condition')));
    return { buffs, conditions };
  }

  function _getSituationalMap() {
    const doc = _getDoc();
    const derived = _getDerived();
    const acList = (derived && derived.acBreakdown && Array.isArray(derived.acBreakdown.situational) && derived.acBreakdown.situational)
      || (doc && Array.isArray(doc.conditionalAcBonuses) ? doc.conditionalAcBonuses : [])
      || (doc && doc.acBreakdown && Array.isArray(doc.acBreakdown.conditionalBonuses) ? doc.acBreakdown.conditionalBonuses : []);

    const saveSituational = (key) => {
      const sNode = derived && derived.saves && derived.saves[key];
      if (sNode && Array.isArray(sNode.situational)) return sNode.situational;
      const conds = doc && doc.evaluatedSaves && Array.isArray(doc.evaluatedSaves.conditionalBonuses)
        ? doc.evaluatedSaves.conditionalBonuses.filter(x => !x.save || x.save === key || x.save === 'all')
        : [];
      return conds;
    };

    return {
      ac: acList,
      fort: saveSituational('fort'),
      ref: saveSituational('ref'),
      will: saveSituational('will')
    };
  }

  function _computeDefenseAndSaveBuffDeltas(doc, derived, isCompanion) {
    const zero = { ac: 0, touch: 0, ff: 0, fort: 0, ref: 0, will: 0 };
    if (isCompanion || !doc || !derived) return zero;
    const activeBuffNames = new Set();
    const pushName = (raw) => {
      const s = String(raw || '').toLowerCase().replace(/^buff:\s*/i, '').trim();
      if (s) activeBuffNames.add(s);
    };
    if (Array.isArray(derived.activeBuffs)) derived.activeBuffs.forEach(b => pushName(b && (b.name || b.label)));
    if (Array.isArray(doc.buffs)) doc.buffs.filter(b => b && b.active !== false).forEach(b => pushName(b.name || b.label));
    if (Array.isArray(doc.activeLegoBuffs)) doc.activeLegoBuffs.filter(b => b && b.active !== false).forEach(b => pushName(b.name || b.label));
    if (Array.isArray(derived.conditions)) derived.conditions.forEach(c => pushName(typeof c === 'string' ? c : (c && (c.name || c.label))));
    if (Array.isArray(doc.conditions)) doc.conditions.forEach(c => pushName(typeof c === 'string' ? c : (c && (c.name || c.label))));
    if (activeBuffNames.size === 0) return zero;

    const isBuffSource = (srcName) => {
      const low = String(srcName || '').toLowerCase().replace(/^buff:\s*/i, '').trim();
      if (!low) return false;
      if (activeBuffNames.has(low)) return true;
      for (const bn of activeBuffNames) {
        if (low.startsWith(bn + ' ') || low.startsWith(bn + '(')) return true;
      }
      return false;
    };

    const stackFn = (root.RuleEngine && typeof root.RuleEngine.resolveBonusStacking === 'function')
      ? (list) => root.RuleEngine.resolveBonusStacking(list, doc)
      : (list) => (Array.isArray(list) ? list.reduce((s, x) => s + (Number(x?.val) || 0), 0) : 0);

    const bucketBuffDelta = (list) => {
      if (!Array.isArray(list) || list.length === 0) return 0;
      const nonBuff = list.filter(item => !isBuffSource(item && item.source));
      if (nonBuff.length === list.length) return 0;
      return stackFn(list) - stackFn(nonBuff);
    };

    const dSaveSources = (derived.saves && derived.saves.sources) || (doc.evaluatedSaves && doc.evaluatedSaves.sources) || {};
    const acSources = (derived.acBreakdown && derived.acBreakdown.sources) || (doc.acBreakdown && doc.acBreakdown.sources) || {};
    const tacDelta = Number(derived.acBreakdown?.tacticalDelta ?? doc.acBreakdown?.tacticalDelta) || 0;

    const dArmor = bucketBuffDelta(acSources.armor);
    const dShield = bucketBuffDelta(acSources.shield);
    const dNatural = bucketBuffDelta(acSources.natural);
    const dDefl = bucketBuffDelta(acSources.deflection);
    const dDodge = bucketBuffDelta(acSources.dodge);
    const dMisc = bucketBuffDelta(acSources.misc);
    const dSize = bucketBuffDelta(acSources.size);

    return {
      ac: dArmor + dShield + dNatural + dDefl + dDodge + dMisc + dSize + tacDelta,
      touch: dDefl + dDodge + dMisc + dSize + tacDelta,
      ff: dArmor + dShield + dNatural + dDefl + dMisc + dSize + tacDelta,
      fort: bucketBuffDelta(dSaveSources.fort),
      ref: bucketBuffDelta(dSaveSources.ref),
      will: bucketBuffDelta(dSaveSources.will)
    };
  }

  // ---------------------------------------------------------------------------
  // 3. 272px Left Spine Granular Renderer
  // ---------------------------------------------------------------------------
  function renderSpine() {
    const spine = typeof document !== 'undefined' ? document.getElementById('calm-spine') : null;
    if (!spine) return;

    const doc = _getDoc();
    const derived = _getDerived();
    const view = _getEntityView();
    const comps = _getCompanionsList();
    if (_activeEntityId !== 'self' && !comps.some(c => c && String(c.id) === _activeEntityId)) {
      _activeEntityId = 'self';
    }

    const hp = view.hp;
    const totalPool = Math.max(1, hp.max + hp.temp);
    const realPct = Math.max(0, Math.min(100, Math.round((Math.max(0, hp.current) / totalPool) * 100)));
    const tempPct = Math.max(0, Math.min(100 - realPct, Math.round((hp.temp / totalPool) * 100)));
    const nlPct = hp.nonlethal > 0 ? Math.max(0, Math.min(100 - realPct - tempPct, Math.round((hp.nonlethal / totalPool) * 100))) : 0;
    const periodicCount = (!view.isCompanion && doc && Array.isArray(doc.periodicHpEffects)) ? doc.periodicHpEffects.length : 0;

    // Entity switcher (up to 2 quick tabs when companion exists)
    let entityHtml = '';
    if (comps.length > 0) {
      const firstComp = comps[0];
      const compId = String(firstComp.id || 'comp-0');
      const compName = firstComp.customName || firstComp.baseName || firstComp.name || 'Companion';
      const compHp = Number(firstComp.hp && (firstComp.hp.current ?? firstComp.hp.max)) || 0;
      const heroHp = Number((derived && derived.hp && derived.hp.current) ?? (doc && doc.hp && doc.hp.current)) || 0;
      entityHtml = `
        <div class="calm-entity-seg">
          <button type="button" class="calm-entity-pill ${_activeEntityId === 'self' ? 'active' : ''}" data-action="calm:entity-switch" data-entity="self">Hero · ${_escHtml(heroHp)}</button>
          <button type="button" class="calm-entity-pill ${_activeEntityId === compId ? 'active' : ''}" data-action="calm:entity-switch" data-entity="${_escAttr(compId)}">${_escHtml(compName)} · ${_escHtml(compHp)}</button>
        </div>
      `;
    }

    // 3x2 Abilities (Physical row: STR, DEX, CON | Mental row: INT, WIS, CHA)
    const AB_KEYS = [
      { k: 'str', l: 'STR' }, { k: 'dex', l: 'DEX' }, { k: 'con', l: 'CON' },
      { k: 'int', l: 'INT' }, { k: 'wis', l: 'WIS' }, { k: 'cha', l: 'CHA' }
    ];
    const abDerived = (derived && derived.abilities) || {};
    const abDoc = (doc && doc.abilities) || {};
    const abBaseDoc = (doc && doc.baseAbilities) || abDoc;

    const abilitiesHtml = view.isCompanion
      ? AB_KEYS.map(ab => {
          const rawComp = view.rawCompanion || {};
          const score = Number((rawComp.abilities && rawComp.abilities[ab.k]) ?? 10);
          const mod = Math.floor((score - 10) / 2);
          return `
            <div class="calm-cell calm-num calm-cell-clickable" role="button" tabindex="0" data-action="calm:info" data-kind="ability" data-key="${ab.k}" title="Click for ${ab.l} breakdown">
              <div class="calm-cell-top">
                <span class="calm-cell-lbl">${ab.l}</span>
              </div>
              <div class="calm-cell-val">${score}</div>
              <div class="calm-cell-sub">${_fmtSigned(mod)}</div>
            </div>
          `;
        }).join('')
      : AB_KEYS.map(ab => {
          const dAb = abDerived[ab.k];
          const eff = Number((dAb && dAb.total) ?? (abDoc[ab.k]) ?? 10);
          const base = Number((dAb && dAb.base) ?? (abBaseDoc[ab.k]) ?? eff);
          const isNonAbility = Boolean((dAb && dAb.isNonAbility) || (doc && doc.nonabilities && doc.nonabilities.includes(ab.k)));
          const mod = isNonAbility ? '—' : _fmtSigned(Math.floor((eff - 10) / 2));
          const delta = isNonAbility ? 0 : (eff - base);
          const cellCls = delta > 0 ? 'buffed' : (delta < 0 ? 'debuffed' : '');
          const deltaHtml = delta > 0
            ? `<span class="calm-delta-up">↑${delta}</span>`
            : (delta < 0 ? `<span class="calm-delta-dn">↓${Math.abs(delta)}</span>` : '');
          return `
            <div class="calm-cell calm-num calm-cell-clickable ${cellCls}" role="button" tabindex="0" data-action="calm:info" data-kind="ability" data-key="${ab.k}" title="Click for ${ab.l} breakdown">
              <div class="calm-cell-top">
                <span class="calm-cell-lbl">${ab.l}</span>
                ${deltaHtml}
              </div>
              <div class="calm-cell-val">${isNonAbility ? '—' : eff}</div>
              <div class="calm-cell-sub">${mod}</div>
            </div>
          `;
        }).join('');

    // 3x2 Defense & Saves (AC / Touch / Flat-F | Fort / Ref / Will)
    const sitMap = view.isCompanion ? { ac: [], fort: [], ref: [], will: [] } : _getSituationalMap();
    const defDeltas = _computeDefenseAndSaveBuffDeltas(doc, derived, view.isCompanion);
    const acTotal = Number(view.ac && view.ac.total) || 10;
    const acTouch = Number(view.ac && view.ac.touch) || 10;
    const acFlat = Number((view.ac && (view.ac.flatFooted ?? view.ac.flat)) ?? 10);
    const speedVal = Number((view.speed && view.speed.land) ?? view.speed ?? 30) || 30;

    const defCells = [
      { key: 'ac', label: 'AC', val: String(acTotal), roll: false, cls: 'calm-cell-ac calm-cell-clickable', spark: sitMap.ac.length, delta: defDeltas.ac },
      { key: 'touch', label: 'Touch', val: String(acTouch), roll: false, cls: 'calm-cell-ac-sub calm-cell-touch calm-cell-clickable', spark: 0, delta: defDeltas.touch },
      { key: 'ff', label: 'Flat-F', val: String(acFlat), roll: false, cls: 'calm-cell-ac-sub calm-cell-ff calm-cell-clickable', spark: 0, delta: defDeltas.ff },
      { key: 'fort', label: 'Fort', val: _fmtSigned(view.saves.fort), roll: true, cls: 'calm-rollable calm-cell-fort', saveKey: 'Fortitude', spark: sitMap.fort.length, delta: defDeltas.fort },
      { key: 'ref', label: 'Ref', val: _fmtSigned(view.saves.ref), roll: true, cls: 'calm-rollable calm-cell-ref', saveKey: 'Reflex', spark: sitMap.ref.length, delta: defDeltas.ref },
      { key: 'will', label: 'Will', val: _fmtSigned(view.saves.will), roll: true, cls: 'calm-rollable calm-cell-will', saveKey: 'Will', spark: sitMap.will.length, delta: defDeltas.will }
    ];

    const defenseHtml = defCells.map(c => {
      const toneCls = c.delta > 0 ? ' buffed' : (c.delta < 0 ? ' debuffed' : '');
      const deltaBadge = c.delta > 0
        ? `<span class="calm-delta-up" title="Active buff effect">↑${c.delta}</span>`
        : (c.delta < 0 ? `<span class="calm-delta-dn" title="Active debuff/penalty">↓${Math.abs(c.delta)}</span>` : '');
      const rightMeta = (deltaBadge || c.spark > 0)
        ? `<span class="calm-cell-badges">${deltaBadge}${c.spark > 0 ? `<button type="button" class="calm-spark" data-action="calm:spark" data-key="${_escAttr(c.key)}" title="Situational bonus reminder">✦${c.spark > 1 ? c.spark : ''}</button>` : ''}</span>`
        : '';
      return `
      <div class="calm-cell calm-num ${c.cls}${toneCls}"
        ${c.roll
          ? `data-action="calm:roll-save" data-save-key="${_escAttr(c.saveKey)}" title="Click to roll ${_escAttr(c.saveKey)} save"`
          : `role="button" tabindex="0" data-action="calm:info" data-kind="defense" data-key="${_escAttr(c.key)}" title="Click for ${_escAttr(c.label)} breakdown"`}>
        <div class="calm-cell-top">
          ${c.roll
            ? `<button type="button" class="calm-cell-lbl-btn" data-action="calm:info" data-kind="defense" data-key="${_escAttr(c.key)}" title="Click for ${_escAttr(c.saveKey)} save breakdown">${_escHtml(c.label)}</button>`
            : `<span class="calm-cell-lbl">${_escHtml(c.label)}</span>`}
          ${rightMeta}
        </div>
        <div class="calm-cell-val">${_escHtml(c.val)}</div>
      </div>
    `;
    }).join('');

    const { buffs, conditions } = _getActiveEffectsData();
    const effectsSummary = `✨ ${buffs.length} Buff${buffs.length === 1 ? '' : 's'} · ⚠ ${conditions.length} Condition${conditions.length === 1 ? '' : 's'}`;

    const hpState = _resolveHpState(hp);

    const rawComp = view.isCompanion ? (view.rawCompanion || {}) : null;
    const pName = view.isCompanion
      ? (view.name || 'Companion')
      : ((derived && derived.meta && derived.meta.name) || (doc && doc.name) || 'Hero');
    const levelNum = (derived && derived.meta && derived.meta.level) || (doc && doc.level) || 1;
    const pBadge = view.isCompanion
      ? (rawComp && rawComp.hd ? `HD ${rawComp.hd}` : 'Comp.')
      : `Lv ${levelNum}`;
    const pAvatar = view.isCompanion
      ? ((rawComp && (rawComp.portrait || rawComp.avatarUrl || rawComp.portraitUrl))
        ? String(rawComp.portrait || rawComp.avatarUrl || rawComp.portraitUrl)
        : '')
      : ((doc && (doc.portrait || doc.avatarUrl || doc.portraitUrl))
        ? String(doc.portrait || doc.avatarUrl || doc.portraitUrl)
        : '');
    const pFit = view.isCompanion ? 'cover' : ((doc && doc.portraitFit) ? String(doc.portraitFit) : 'cover');
    const pPos = view.isCompanion ? '50% 20%' : ((doc && doc.portraitPosition) ? String(doc.portraitPosition) : '50% 20%');
    const pScale = view.isCompanion ? 1 : Math.max(1, Math.min(3, Number(doc && doc.portraitScale) || 1));
    const pRace = view.isCompanion
      ? ((rawComp && (rawComp.type || rawComp.race)) ? String(rawComp.type || rawComp.race).trim() : 'Companion')
      : ((doc && doc.race) ? String(doc.race).trim() : 'Race Unset');
    const pClasses = view.isCompanion
      ? ((rawComp && rawComp.role) ? String(rawComp.role).trim() : '')
      : ((derived && derived.meta && derived.meta.classes) || (doc && doc.classes) || ('Level ' + levelNum));
    const portraitMediaHtml = pAvatar
      ? `<img class="calm-spine-portrait-img" src="${_escAttr(pAvatar)}" alt="${_escAttr(pName)}" style="object-fit:${_escAttr(pFit)};object-position:${_escAttr(pPos)};transform:scale(${pScale});transform-origin:${_escAttr(pPos)};" />`
      : `<span class="calm-portrait-empty"><svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="12" cy="8" r="4"/><path d="M5 20a7 7 0 0 1 14 0"/></svg><span>Add Portrait</span></span>`;

    if (!document.getElementById('calm-spine-portrait-slot')) {
      spine.innerHTML = `
        <div id="calm-spine-portrait-slot"></div>
        <div id="calm-spine-hp-slot"></div>
        <div id="calm-spine-abilities-slot"></div>
        <div id="calm-spine-defense-slot"></div>
        <div id="calm-spine-effects-slot"></div>
      `;
    }

    const portraitSlotHtml = `
      <section class="calm-spine-card calm-spine-portrait-card">
        <button type="button" class="calm-spine-portrait-frame" data-action="hud:open-profile-edit" data-profile-tab="portrait" title="Click to edit Portrait">
          ${portraitMediaHtml}
          <span class="calm-spine-portrait-edit">✎</span>
        </button>
        <div class="calm-spine-ident">
          <div class="calm-spine-ident-top">
            <span class="calm-spine-ident-name" title="${_escAttr(pName)}">${_escHtml(pName)}</span>
            <span class="calm-spine-lvl-pill calm-num">${_escHtml(pBadge)}</span>
          </div>
          <div class="calm-spine-ident-race" title="${_escAttr(pRace)}">${_escHtml(pRace)}</div>
          ${pClasses ? `<div class="calm-spine-ident-classes" title="${_escAttr(pClasses)}">${_escHtml(pClasses)}</div>` : ''}
        </div>
      </section>
    `;

    const hpSlotHtml = `
      <section class="calm-spine-card">
        ${entityHtml}
        <div class="calm-hp-head">
          <div class="calm-hp-val calm-num calm-hp-tone-${hpState.tone}">${_escHtml(hp.current)} / ${_escHtml(hp.max)}</div>
          <div class="calm-hp-chips calm-num">
            ${hp.temp > 0 ? `<span class="calm-chip-temp">+${_escHtml(hp.temp)} Temp</span>` : ''}
            ${hp.nonlethal > 0 ? `<span class="calm-chip-nl">${_escHtml(hp.nonlethal)} NL</span>` : ''}
            <span class="calm-hp-status calm-hp-tone-${hpState.tone}">${_escHtml(hpState.label)}</span>
          </div>
        </div>
        <div class="calm-hp-track" aria-label="Hit Points Bar">
          <div class="calm-hp-fill-real calm-hp-tone-${hpState.tone}" style="width:${realPct}%;"></div>
          <div class="calm-hp-fill-temp" style="width:${tempPct}%;"></div>
          ${nlPct > 0 ? `<div class="calm-hp-fill-nl" style="width:${nlPct}%;"></div>` : ''}
        </div>
        <div class="calm-hp-btns">
          <button type="button" class="calm-btn-l calm-btn-dmg" data-action="calm:hp-open" data-mode="damage">− Damage</button>
          <button type="button" class="calm-btn-l calm-btn-heal" data-action="calm:hp-open" data-mode="heal">+ Heal</button>
          <button type="button" class="calm-btn-l calm-hp-periodic-icon${periodicCount > 0 ? ' has-active' : ''}" data-action="hud:open-periodic-hp" aria-label="Periodic HP Effects" title="Manage Periodic HP (Bleed, Fast Healing, Regen)${periodicCount > 0 ? ` (${periodicCount} active)` : ''}">⏱${periodicCount > 0 ? `<span class="calm-periodic-dot" aria-hidden="true"></span>` : ''}</button>
        </div>
        <div class="calm-hp-popover" id="calm-hp-popover" ${_hpPopoverOpen ? '' : 'hidden'}>
          <div class="calm-hp-pop-row">
            <input type="number" id="calm-hp-input" class="calm-hp-input calm-num" min="1" step="1" placeholder="${_hpMode === 'damage' ? 'Damage' : 'Heal'}" />
            <button type="button" class="calm-btn-s calm-btn-primary" data-action="calm:hp-apply">OK</button>
            <button type="button" class="calm-btn-s" data-action="calm:hp-close">Esc</button>
          </div>
        </div>
      </section>
    `;

    const abilitiesSlotHtml = `
      <section class="calm-spine-card">
        <div class="calm-grid-head">
          <span class="calm-sec-label">Abilities</span>
        </div>
        <div class="calm-3x2-grid">${abilitiesHtml}</div>
      </section>
    `;

    const defenseSlotHtml = `
      <section class="calm-spine-card">
        <div class="calm-grid-head">
          <span class="calm-sec-label">Defense &amp; Saves</span>
          <span class="calm-sec-label calm-num">Speed ${_escHtml(speedVal)} ft</span>
        </div>
        <div class="calm-3x2-grid">${defenseHtml}</div>
      </section>
    `;

    const effectsSlotHtml = `
      <button type="button" class="calm-effects-bar" id="calm-effects-btn" data-action="calm:effects-flyout" title="View all active Buffs &amp; Conditions or Pin to Right">
        <span>${_escHtml(effectsSummary)}</span>
        <span class="calm-sec-label">${_rightPinned ? 'Pinned' : '▾'}</span>
      </button>
    `;

    _patchCachedEl(document.getElementById('calm-spine-portrait-slot'), 'portrait', portraitSlotHtml);
    _patchCachedEl(document.getElementById('calm-spine-hp-slot'), 'hp', hpSlotHtml);
    _patchCachedEl(document.getElementById('calm-spine-abilities-slot'), 'abilities', abilitiesSlotHtml);
    _patchCachedEl(document.getElementById('calm-spine-defense-slot'), 'defense', defenseSlotHtml);
    _patchCachedEl(document.getElementById('calm-spine-effects-slot'), 'effects', effectsSlotHtml);

    renderMobileVitals(view, doc, derived, pName, pBadge, pAvatar, acTotal, hpState);
    renderRightRail();
  }

  function renderMobileVitals(viewArg, docArg, derivedArg, nameArg, badgeArg, avatarArg, acArg, hpStateArg) {
    const strip = typeof document !== 'undefined' ? document.getElementById('calm-mobile-vitals') : null;
    if (!strip) return;
    const view = viewArg || _getEntityView();
    const doc = docArg || _getDoc();
    const derived = derivedArg || _getDerived();
    const hp = (view && view.hp) || { current: 10, max: 10, temp: 0 };
    const hpState = hpStateArg || _resolveHpState(hp);
    const pName = nameArg || (view && view.name) || (doc && doc.name) || 'Hero';
    const levelNum = (derived && derived.meta && derived.meta.level) || (doc && doc.level) || 1;
    const pBadge = badgeArg || (view && view.isCompanion ? 'Comp.' : `Lv ${levelNum}`);
    const pAvatar = avatarArg !== undefined ? avatarArg : ((doc && (doc.portrait || doc.avatarUrl || doc.portraitUrl)) ? String(doc.portrait || doc.avatarUrl || doc.portraitUrl) : '');
    const acTotal = acArg !== undefined ? acArg : (Number(view?.ac?.total) || 10);
    const initTotal = (typeof derived?.combat?.initiative === 'number' && Number.isFinite(derived.combat.initiative))
      ? derived.combat.initiative
      : (Number(derived?.initiative?.total ?? derived?.initiative ?? doc?.initiative ?? 0) || 0);
    const saves = view?.saves || { fort: 0, ref: 0, will: 0 };

    const avatarThumb = pAvatar
      ? `<img class="calm-mv-avatar" src="${_escAttr(pAvatar)}" alt="${_escAttr(pName)}" />`
      : `<span class="calm-mv-avatar is-empty">${_escHtml(String(pName).charAt(0).toUpperCase() || 'H')}</span>`;

    const html = `
      <div class="calm-mv-left">
        <button type="button" class="calm-mv-ident" data-action="calm:spine-toggle" title="Open Character Vitals &amp; Ability Scores">
          ${avatarThumb}
          <span class="calm-mv-name">${_escHtml(pName)}</span>
          <span class="calm-spine-lvl-pill calm-num">${_escHtml(pBadge)}</span>
          <span class="calm-mv-chev" aria-hidden="true">▾</span>
        </button>
      </div>
      <div class="calm-mv-chips calm-num">
        <button type="button" class="calm-mv-chip is-hp calm-hp-tone-${_escAttr(hpState.tone)}" data-action="calm:spine-toggle" title="HP ${hp.current}/${hp.max}">
          <span>💚 ${hp.current}/${hp.max}${hp.temp > 0 ? ` +${hp.temp}` : ''}</span>
        </button>
        <span class="calm-mv-chip" title="Armor Class">🛡️ AC <span class="calm-val-ac">${_escHtml(acTotal)}</span></span>
        <button type="button" class="calm-mv-chip calm-rollable" data-action="hud:roll-initiative" title="Roll Initiative">Init <span class="calm-val-init">${_escHtml(_fmtSigned(initTotal))}</span></button>
        <button type="button" class="calm-mv-chip calm-rollable" data-action="calm:roll-save" data-save-key="Fortitude" title="Roll Fortitude Save">F <span class="calm-val-fort">${_escHtml(_fmtSigned(saves.fort))}</span></button>
        <button type="button" class="calm-mv-chip calm-rollable" data-action="calm:roll-save" data-save-key="Reflex" title="Roll Reflex Save">R <span class="calm-val-ref">${_escHtml(_fmtSigned(saves.ref))}</span></button>
        <button type="button" class="calm-mv-chip calm-rollable" data-action="calm:roll-save" data-save-key="Will" title="Roll Will Save">W <span class="calm-val-will">${_escHtml(_fmtSigned(saves.will))}</span></button>
      </div>
    `;
    _patchCachedEl(strip, 'mobile-vitals', html);
  }

  let _expandedResultId = '';
  const _expandedResultStrikes = new Set();

  function _formatBreakdownPartVal(part) {
    if (part && Array.isArray(part.rolls) && part.rolls.length > 0) {
      return `${part.label} [${part.rolls.join('+')}] = ${part.value}${part.dmgType ? ' ' + part.dmgType : ''}`;
    }
    const v = Number(part && part.value) || 0;
    return `${part.label} ${v >= 0 ? '+' : ''}${v}`;
  }

  function _renderResultCardHtml() {
    const resApi = root.Sheet && root.Sheet.results ? root.Sheet.results : null;
    const last = resApi && typeof resApi.getLast === 'function' ? resApi.getLast() : null;
    const hist = resApi && typeof resApi.getHistory === 'function' ? resApi.getHistory().slice(1, 4) : [];
    const kindIcons = { attack: '⚔️', aoo: '⚡', spell: '🔮', special: '🔥', sr: '✨', skill: '🎯', heal: '💚', buff: '✨', item: '🧪' };
    if (!last) {
      _expandedResultId = '';
      _expandedResultStrikes.clear();
      return `
        <div class="calm-right-card calm-result-card">
          <div class="calm-right-head">
            <span class="calm-sec-label">Latest Resolution</span>
          </div>
          <div class="calm-buff-meta">Roll an attack, spell, save, or check to see live resolution here.</div>
        </div>
      `;
    }
    if (last.id && last.id !== _expandedResultId) {
      _expandedResultId = last.id;
      _expandedResultStrikes.clear();
    }
    const icon = kindIcons[last.kind] || '⚔️';
    const strikesHtml = Array.isArray(last.strikes) && last.strikes.length > 0
      ? `<div class="calm-result-strikes">${last.strikes.map((s, sIdx) => {
          const dmgList = s.dmgBreakdownParts;
          const hasDetail = (Array.isArray(s.attackParts) && s.attackParts.length > 0) || (Array.isArray(dmgList) && dmgList.length > 0);
          const isExp = hasDetail && _expandedResultStrikes.has(sIdx);
          const detailHtml = isExp
            ? `<div class="calm-result-detail-box">
                 ${Array.isArray(s.attackParts) && s.attackParts.length > 0
                   ? `<div class="calm-result-detail-line"><span class="calm-result-detail-k">Atk:</span> <span class="calm-result-detail-v calm-num">${_escHtml(s.attackParts.map(_formatBreakdownPartVal).join(' · '))} = ${_escHtml(_fmtSigned(s.totalAtk))}</span></div>`
                   : ''}
                 ${Array.isArray(dmgList) && dmgList.length > 0
                   ? `<div class="calm-result-detail-line"><span class="calm-result-detail-k">Dmg:</span> <span class="calm-result-detail-v calm-num">${_escHtml(dmgList.map(_formatBreakdownPartVal).join(' · '))} = ${_escHtml(s.damage)}</span></div>`
                   : ''}
               </div>`
            : '';
          return `
            <div class="calm-result-strike-row${s.isCrit ? ' crit' : ''}${isExp ? ' is-expanded' : ''}"${hasDetail ? ` role="button" tabindex="0" data-action="calm:toggle-result-strike" data-strike-idx="${sIdx}" aria-expanded="${isExp ? 'true' : 'false'}" title="Click to toggle attack &amp; damage math breakdown"` : ''}>
              <div class="calm-result-strike-top">
                <span class="calm-result-strike-lbl">${hasDetail ? `<span class="calm-result-chevron">${isExp ? '▾' : '▸'}</span> ` : ''}${_escHtml(s.label)}</span>
                <span class="calm-num calm-result-strike-nums">Atk ${_escHtml(_fmtSigned(s.totalAtk))} <span class="calm-sec-label">(d20:${_escHtml(s.d20)})</span> · <strong>${_escHtml(s.damage)}</strong></span>
              </div>
              ${!isExp && Array.isArray(s.extraDetails) && s.extraDetails.length > 0 ? `<div class="calm-result-strike-extra">${_escHtml(s.extraDetails.join(', '))}</div>` : ''}
              ${detailHtml}
            </div>
          `;
        }).join('')}</div>`
      : '';
    const metaRowsHtml = Array.isArray(last.metaRows) && last.metaRows.length > 0
      ? `<div class="calm-result-meta-grid">${last.metaRows.map(r => `
          <span class="calm-result-meta-lbl">${_escHtml(r.label)}</span>
          <span class="calm-result-meta-val calm-num">${_escHtml(r.value)}</span>
        `).join('')}</div>`
      : '';
    const recentHtml = hist.length > 0
      ? `<div class="calm-result-recent">
          <div class="calm-sec-label">Recent</div>
          ${hist.map(h => `<div class="calm-result-recent-row"><span>${_escHtml(kindIcons[h.kind] || '•')} ${_escHtml(h.title)}</span><strong class="calm-num">${_escHtml(h.total || h.summary)}</strong></div>`).join('')}
        </div>`
      : '';

    return `
      <div class="calm-right-card calm-result-card${last.isCrit ? ' is-crit' : ''}">
        <div class="calm-right-head">
          <span class="calm-sec-label">${icon} ${_escHtml(String(last.kind || 'roll').toUpperCase())}</span>
          <div style="display:flex;align-items:center;gap:4px;">
            ${last.isCrit ? '<span class="calm-crit-pill">CRIT</span>' : ''}
            <button type="button" class="calm-btn-s" style="height:22px;padding:0 7px;" data-action="calm:clear-result" title="Dismiss result">Clear</button>
          </div>
        </div>
        <div class="calm-result-title-row">
          <span class="calm-result-title">${_escHtml(last.title)}</span>
          ${last.total ? `<span class="calm-result-total calm-num">${_escHtml(last.total)}</span>` : ''}
        </div>
        ${metaRowsHtml}
        ${strikesHtml}
        ${!metaRowsHtml && !strikesHtml && last.breakdown ? `<div class="calm-result-breakdown">${_escHtml(last.breakdown)}</div>` : ''}
        ${recentHtml}
      </div>
    `;
  }

  function renderRightRail() {
    const rail = typeof document !== 'undefined' ? document.getElementById('calm-right-rail') : null;
    if (!rail) return;
    if (!_rightPinned) {
      if (_slotHtmlCache.rightRail !== '') {
        _slotHtmlCache.rightRail = '';
        rail.innerHTML = '';
      }
      return;
    }
    const d20TabSvg = '<svg class="calm-tb-dice-ico" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><polygon points="50,4 90,27 90,73 50,96 10,73 10,27" fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="6" stroke-linejoin="round"/><text x="50" y="58" text-anchor="middle" fill="currentColor" font-size="24" font-weight="900" font-family="system-ui, sans-serif">20</text></svg>';
    const dockHeadHtml = `
      <div class="calm-dock-head">
        <div class="calm-dock-tabs" role="tablist" aria-label="Right Dock Mode">
          <button type="button" role="tab" aria-selected="${_rightTab === 'live' ? 'true' : 'false'}" class="calm-dock-tab${_rightTab === 'live' ? ' active' : ''}" data-action="calm:right-tab" data-tab="live">📜 Logs</button>
          <button type="button" role="tab" aria-selected="${_rightTab === 'dice' ? 'true' : 'false'}" class="calm-dock-tab${_rightTab === 'dice' ? ' active' : ''}" data-action="calm:right-tab" data-tab="dice">${d20TabSvg} Dice</button>
        </div>
        <button type="button" class="calm-btn-s" style="height:24px; padding:0 8px;" data-action="calm:unpin-right" title="Close Right Dock">✕</button>
      </div>
    `;

    if (_rightTab === 'dice') {
      const railHtml = `
        <div class="calm-right-card calm-dock-shell-card">
          ${dockHeadHtml}
          <div class="calm-buff-meta calm-dice-dock-hint">3D Dice &amp; Roll History active below.</div>
        </div>
      `;
      _patchCachedEl(rail, 'rightRail', railHtml);
      return;
    }

    const { buffs, conditions } = _getActiveEffectsData();
    const condHtml = conditions.length > 0
      ? `<div class="calm-cond-list">${conditions.map(c => `<span class="calm-cond-chip">⚠ ${_escHtml(c)}</span>`).join('')}</div>`
      : '';
    const buffsHtml = buffs.length > 0
      ? `<div class="calm-buff-list">${buffs.map(b => {
          const bName = (b && (b.name || b.label)) || 'Buff';
          const bDur = (b && (b.durationText || b.duration || (b.roundsLeft !== undefined ? `${b.roundsLeft} r` : ''))) || '';
          const bSummary = (b && (b.summary || b.note)) || '';
          return `
            <div class="calm-buff-item">
              <div style="min-width:0;">
                <div style="font-weight:700; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${_escHtml(bName)}</div>
                ${bSummary ? `<div class="calm-buff-meta">${_escHtml(bSummary)}</div>` : ''}
              </div>
              ${bDur ? `<span class="calm-sec-label calm-num">${_escHtml(bDur)}</span>` : ''}
            </div>
          `;
        }).join('')}</div>`
      : '<div class="calm-buff-meta">No active buffs.</div>';

    const railHtml = `
      <div class="calm-right-card calm-dock-shell-card">
        ${dockHeadHtml}
      </div>
      ${_renderResultCardHtml()}
      <div class="calm-right-card">
        <div class="calm-right-head">
          <span class="calm-sec-label">Active Buffs &amp; Conditions</span>
          <button type="button" class="calm-btn-s" style="height:24px; padding:0 8px;" data-action="combat:open-add-buff">+ Buff</button>
        </div>
        ${condHtml}
        ${buffsHtml}
      </div>
    `;
    _patchCachedEl(rail, 'rightRail', railHtml);
  }

  // ---------------------------------------------------------------------------
  // 4. Anchored Popover (ⓘ Breakdown, ✦ Situational, Effects Flyout, Themes)
  // ---------------------------------------------------------------------------
  const _spinePopover = (root.UI && root.UI.Calm && typeof root.UI.Calm.createPopover === 'function')
    ? root.UI.Calm.createPopover({ id: 'calm-popover', ariaLabel: 'Sheet details', closeAction: 'calm:pop-close' })
    : null;

  function _showPopover(anchorEl, title, bodyHtml, widthPx = 336, kind = 'info') {
    if (_spinePopover) {
      _spinePopover.show(anchorEl, title, bodyHtml, widthPx, kind);
      return;
    }
    const pop = document.getElementById('calm-popover');
    if (!pop) return;
    pop.innerHTML = `
      <div class="calm-pop-head">
        <span class="calm-pop-title">${_escHtml(title)}</span>
        <button type="button" class="calm-pop-close" data-action="calm:pop-close" title="Close">✕</button>
      </div>
      <div class="calm-pop-body">${bodyHtml}</div>
    `;
    pop.hidden = false;
  }

  function _closePopover() {
    if (_spinePopover) {
      _spinePopover.close();
      return;
    }
    const pop = document.getElementById('calm-popover');
    if (pop) pop.hidden = true;
  }

  function _openInfoPopover(anchorEl, kind, key) {
    const doc = _getDoc();
    const derived = _getDerived();
    if (kind === 'ability') {
      const dAb = derived && derived.abilities ? derived.abilities : null;
      const isNonability = Boolean(dAb && Object.prototype.hasOwnProperty.call(dAb, key) && dAb[key] === null);
      if (isNonability) {
        const body = `Effective: <strong>—</strong> (Nonability — no modifier)`;
        _showPopover(anchorEl, `ⓘ ${key.toUpperCase()} Breakdown`, body, 320, 'ability');
        return;
      }
      const val = Number((dAb && typeof dAb[key] === 'number' ? dAb[key] : null) ?? (doc && doc.abilities && doc.abilities[key]) ?? 10);
      const base = Number((doc && doc.baseAbilities && doc.baseAbilities[key]) ?? val);
      const rawSources = (dAb && dAb.sources && Array.isArray(dAb.sources[key]) ? dAb.sources[key] : null)
        || (doc && doc.abilitySources && Array.isArray(doc.abilitySources[key]) ? doc.abilitySources[key] : []);
      const taggedSources = (root.RuleEngine && typeof root.RuleEngine.tagAppliedBonuses === 'function')
        ? root.RuleEngine.tagAppliedBonuses(rawSources.map(s => Object.assign({}, s, { val: Number(s?.val ?? s?.value ?? 0) })), doc)
        : rawSources.map(s => Object.assign({}, s, { applied: true }));
      const mods = taggedSources.map(s => {
        const mVal = Number(s?.val ?? s?.value ?? 0);
        const typeStr = s?.type && String(s.type).toLowerCase() !== 'untyped' ? ` (${s.type})` : '';
        const stackTag = s.applied === false ? ' <em>(not stacking)</em>' : '';
        return `${_escHtml(s?.source || s?.label || 'Modifier')}${_escHtml(typeStr)}: <strong>${_escHtml(_fmtSigned(mVal))}</strong>${stackTag}`;
      });
      const diff = val - base;
      const netStacked = (root.RuleEngine && typeof root.RuleEngine.resolveBonusStacking === 'function')
        ? root.RuleEngine.resolveBonusStacking(rawSources, doc)
        : null;
      if (netStacked !== null && diff !== netStacked) {
        const isPhys = key === 'str' || key === 'dex' || key === 'con';
        const af = derived && derived.activeForm;
        const formLabel = (af && af.active && isPhys)
          ? `Wild Shape base (${af.name || 'Form'})`
          : 'Form / Template / Adjustment';
        mods.unshift(`${_escHtml(formLabel)}: <strong>${_escHtml(_fmtSigned(diff - netStacked))}</strong>`);
      }
      const modStr = _fmtSigned(Math.floor((val - 10) / 2));
      const body = `Base: <strong>${_escHtml(base)}</strong> · Effective: <strong>${_escHtml(val)}</strong> (${_escHtml(modStr)})` +
        (mods.length ? `<br/>${mods.join('<br/>')}` : '');
      _showPopover(anchorEl, `ⓘ ${key.toUpperCase()} Breakdown`, body, 336, 'ability');
      return;
    }

    if (key === 'ac' || key === 'touch' || key === 'ff') {
      const bd = (derived && derived.acBreakdown) || (doc && doc.acBreakdown) || {};
      const parts = [
        'Base 10',
        bd.armor ? `Armor +${bd.armor}` : '',
        bd.shield ? `Shield +${bd.shield}` : '',
        bd.effectiveDex !== undefined ? `Dex ${_fmtSigned(bd.effectiveDex)}` : '',
        bd.natural ? `Natural +${bd.natural}` : '',
        bd.deflection ? `Deflection +${bd.deflection}` : '',
        bd.dodge ? `Dodge +${bd.dodge}` : '',
        bd.size ? `Size ${_fmtSigned(bd.size)}` : '',
        bd.misc ? `Misc ${_fmtSigned(bd.misc)}` : '',
        bd.penalty ? `Penalty -${Math.abs(bd.penalty)}` : ''
      ].filter(Boolean);
      _showPopover(anchorEl, `ⓘ ${key.toUpperCase()} Breakdown`, parts.map(p => _escHtml(p)).join(' · '));
      return;
    }

    const view = _getEntityView();
    const sv = view.saves[key] ?? 0;
    const dSaves = (derived && derived.saves) || {};
    const dDetail = (dSaves.detail && dSaves.detail[key]) || (doc && doc.saves && doc.saves[key]) || {};
    const baseSv = (dDetail.base !== undefined ? Number(dDetail.base) : ((doc && doc.baseSaves && doc.baseSaves[key]) || 0));
    const defaultAbKey = key === 'fort' ? 'CON' : (key === 'ref' ? 'DEX' : 'WIS');
    const abKeyRaw = key === 'will'
      ? (dSaves.willAbility || doc?.evaluatedSaves?.willAbility || dDetail.abilityKey || defaultAbKey)
      : (dSaves[`${key}Ability`] || doc?.evaluatedSaves?.[`${key}Ability`] || defaultAbKey);
    const abKeyUpper = String(abKeyRaw || defaultAbKey).toUpperCase();
    const hasSteadfast = Boolean(dSaves.hasSteadfastDetermination || doc?.evaluatedSaves?.hasSteadfastDetermination);
    const abLabel = (key === 'will' && hasSteadfast && abKeyUpper === 'CON') ? 'CON (Steadfast)' : abKeyUpper;
    const abModVal = dDetail.ability !== undefined
      ? Number(dDetail.ability)
      : (dSaves[`${key}AbilityMod`] !== undefined ? Number(dSaves[`${key}AbilityMod`]) : null);

    const netBonusKey = `bonus${key.charAt(0).toUpperCase() + key.slice(1)}`;
    const netBonusVal = dSaves[netBonusKey] !== undefined
      ? Number(dSaves[netBonusKey])
      : (sv - baseSv - (abModVal || 0));
    const rawSources = (dSaves.sources && Array.isArray(dSaves.sources[key]))
      ? dSaves.sources[key]
      : (doc?.evaluatedSaves?.sources && Array.isArray(doc.evaluatedSaves.sources[key]) ? doc.evaluatedSaves.sources[key] : []);

    const lines = [
      `Total: <strong>${_escHtml(_fmtSigned(sv))}</strong>`,
      `Base Save: <strong>${_escHtml(_fmtSigned(baseSv))}</strong>`
    ];
    if (abModVal !== null) {
      lines.push(`Ability (${_escHtml(abLabel)}): <strong>${_escHtml(_fmtSigned(abModVal))}</strong>`);
    }
    if (rawSources.length > 0) {
      const sumRaw = rawSources.reduce((acc, s) => acc + (Number(s.val) || 0), 0);
      rawSources.forEach(s => {
        const typ = s.type ? ` (${s.type})` : '';
        lines.push(`${_escHtml(s.source || 'Bonus')}${_escHtml(typ)}: <strong>${_escHtml(_fmtSigned(s.val))}</strong>`);
      });
      if (sumRaw !== netBonusVal) {
        lines.push(`<em>Net stacked bonuses: ${_escHtml(_fmtSigned(netBonusVal))} (same-type bonuses overlap)</em>`);
      }
    } else if (netBonusVal !== 0) {
      const magVal = Number(dDetail.magic) || 0;
      const miscVal = dDetail.misc !== undefined ? Number(dDetail.misc) : (netBonusVal - magVal);
      if (magVal !== 0) lines.push(`Resistance / Magic: <strong>${_escHtml(_fmtSigned(magVal))}</strong>`);
      if (miscVal !== 0) lines.push(`Items / Buffs / Feats: <strong>${_escHtml(_fmtSigned(miscVal))}</strong>`);
    }
    _showPopover(anchorEl, `${key.toUpperCase()} Save Breakdown`, lines.join('<br/>'));
  }

  function _openSparkPopover(anchorEl, key) {
    const sitMap = _getSituationalMap();
    const list = sitMap[key] || [];
    const html = list.length > 0
      ? list.map(item => {
          const sign = _fmtSigned(item.val ?? item.value ?? 0);
          const cond = item.condition || item.label || 'Situational';
          const src = item.source ? ` [${item.source}]` : '';
          return `<div>• <strong>${_escHtml(sign)}</strong> ${_escHtml(item.type || '')} (${_escHtml(cond)})${_escHtml(src)}</div>`;
        }).join('')
      : '<div>No active situational notes.</div>';
    _showPopover(anchorEl, `✦ Situational Reminders (${key.toUpperCase()})`, html);
  }

  // ---------------------------------------------------------------------------
  // 5. Center Rule Master Sync + Settings Appearance Card
  // ---------------------------------------------------------------------------
  function _syncRmBarState() {
    if (typeof document === 'undefined' || !document.documentElement) return;
    const quick = document.getElementById('rm-assist-quickbar');
    const panel = document.getElementById('rm-assist-panel');
    const isOpen = Boolean(
      (quick && !quick.classList.contains('is-hidden')) ||
      (panel && !panel.classList.contains('is-hidden'))
    );
    document.documentElement.dataset.calmRmOpen = isOpen ? '1' : '0';
  }

  function _initCenterRuleMaster() {
    if (typeof document === 'undefined') return;
    const fab = document.getElementById('rm-assist-fab');
    const quick = document.getElementById('rm-assist-quickbar');
    const panel = document.getElementById('rm-assist-panel');
    if (!fab || !quick || !panel) return;

    if (!_rmObserver && typeof MutationObserver === 'function') {
      _rmObserver = new MutationObserver(() => {
        _syncRmBarState();
        if (_isCalmDesktop()) {
          const openNow = !quick.classList.contains('is-hidden') || !panel.classList.contains('is-hidden');
          try { localStorage.setItem(STORAGE_RM_COLLAPSED_KEY, openNow ? '0' : '1'); } catch (err) {
            if (typeof reportError === 'function') reportError('sheet_spine:rmPref', err);
          }
        }
      });
      _rmObserver.observe(quick, { attributes: true, attributeFilter: ['class'] });
      _rmObserver.observe(panel, { attributes: true, attributeFilter: ['class'] });
    }

    // Open Rule Master Center Bar on initial desktop boot unless user explicitly collapsed it
    if (_isCalmDesktop()) {
      let collapsedPref = false;
      try { collapsedPref = localStorage.getItem(STORAGE_RM_COLLAPSED_KEY) === '1'; } catch (err) {
        if (typeof reportError === 'function') reportError('sheet_spine:rmPrefRead', err);
      }
      if (!collapsedPref && quick.classList.contains('is-hidden') && panel.classList.contains('is-hidden')) {
        fab.click();
      }
    }
    _syncRmBarState();
  }

  function syncSettingsUi() {
    const modal = typeof document !== 'undefined' ? document.getElementById('settings-modal') : null;
    if (!modal) return;
    const isCalm = root.Sheet && root.Sheet.shell ? root.Sheet.shell.isCalm() : true;
    if (isCalm) modal.setAttribute('data-calm-modal', '1');
    else modal.removeAttribute('data-calm-modal');

    const body = modal.querySelector('.overflow-y-auto') || modal.querySelector('.p-4') || modal;
    if (!body) return;

    let card = document.getElementById('calm-settings-appearance-card');
    if (!card) {
      card = document.createElement('div');
      card.id = 'calm-settings-appearance-card';
      card.className = 'calm-settings-card';
      body.insertBefore(card, body.firstChild);
    }

    const curTheme = root.Sheet && root.Sheet.theme ? root.Sheet.theme.get() : 'slate';
    const themes = [
      { id: 'slate', label: 'A · Muted Slate' },
      { id: 'obsidian', label: 'B · Obsidian & Bronze' },
      { id: 'midnight', label: 'C · Midnight Minimal' }
    ];
    const diceInstant = Boolean(root.Dice3D && root.Dice3D.instantMode);
    const diceScale = root.Dice3D && Number.isFinite(root.Dice3D.timeScale) ? root.Dice3D.timeScale : 1.15;
    const activeSpeed = diceInstant
      ? 'instant'
      : (diceScale >= 1.35 ? '1.5' : (diceScale <= 0.9 ? '0.75' : '1.15'));
    const speedOpts = [
      { val: 'instant', label: '⚡ Instant (No 3D)' },
      { val: '1.5', label: 'Fast (1.5×)' },
      { val: '1.15', label: 'Normal (1.15×)' },
      { val: '0.75', label: 'Dramatic (0.75×)' }
    ];

    card.innerHTML = `
      <div class="calm-settings-row">
        <div>
          <div style="font-size:12px; font-weight:800; color:#f8fafc;">🎨 Sheet Theme, Layout &amp; Dice</div>
          <div style="font-size:11px; color:#94a3b8;">Palette, Desktop Shell mode, and 3D Dice Tray speed.</div>
        </div>
        <button type="button" class="calm-settings-pill ${isCalm ? 'active' : ''}" data-action="calm:toggle-shell">
          ${isCalm ? '✨ Calm Shell (Active)' : 'Switch to Calm Shell'}
        </button>
      </div>
      <div class="calm-settings-pills">
        ${themes.map(t => `
          <button type="button" class="calm-settings-pill ${curTheme === t.id ? 'active' : ''}" data-action="calm:set-theme" data-theme="${_escAttr(t.id)}">${_escHtml(t.label)}</button>
        `).join('')}
      </div>
      <div class="calm-settings-pills calm-settings-pills-4" style="margin-top:8px;">
        ${speedOpts.map(s => `
          <button type="button" class="calm-settings-pill ${activeSpeed === s.val ? 'active' : ''}" data-action="calm:set-dice-speed" data-speed="${_escAttr(s.val)}">${_escHtml(s.label)}</button>
        `).join('')}
      </div>
    `;
  }

  // ---------------------------------------------------------------------------
  // 6. Delegated Actions (0 inline events)
  // ---------------------------------------------------------------------------
  function _registerActions() {
    if (!root.Actions || typeof root.Actions.register !== 'function') return;

    root.Actions.register('calm:lens', (el, data) => {
      const lens = (data && data.lens) || 'play';
      const tabId = LENS_TO_TAB[lens] || 'tab-combat';
      _activeLens = lens;
      _spineDrawerOpen = false;
      if (typeof window !== 'undefined' && window.innerWidth < 1024) {
        _rightPinned = false;
        _diceOpen = false;
      }
      _syncDatasetFlags();
      renderTopbar();
      if (typeof root.switchTab === 'function') {
        root.switchTab(tabId);
      }
    });

    root.Actions.register('calm:spine-toggle', () => {
      _spineDrawerOpen = !_spineDrawerOpen;
      if (_spineDrawerOpen && typeof window !== 'undefined' && window.innerWidth < 1024) {
        _rightPinned = false;
        _diceOpen = false;
      }
      _syncDatasetFlags();
      renderTopbar();
    });

    root.Actions.register('calm:drawer-close', () => {
      _spineDrawerOpen = false;
      if (typeof window !== 'undefined' && window.innerWidth < 1024) {
        _rightPinned = false;
        _diceOpen = false;
      }
      _syncDatasetFlags();
      renderTopbar();
      renderRightRail();
    });

    root.Actions.register('calm:theme-menu', (el) => {
      const curTheme = root.Sheet && root.Sheet.theme ? root.Sheet.theme.get() : 'slate';
      const isCalm = root.Sheet && root.Sheet.shell ? root.Sheet.shell.isCalm() : true;
      const themes = [
        { id: 'slate', label: 'A · Muted Slate' },
        { id: 'obsidian', label: 'B · Obsidian & Bronze' },
        { id: 'midnight', label: 'C · Midnight Minimal' }
      ];
      const html = `
        <div class="calm-theme-grid">
          ${themes.map(t => `
            <button type="button" class="calm-theme-btn ${curTheme === t.id ? 'active' : ''}" data-action="calm:set-theme" data-theme="${_escAttr(t.id)}">
              <span>${_escHtml(t.label)}</span>
              <span>${curTheme === t.id ? '✓' : ''}</span>
            </button>
          `).join('')}
          <button type="button" class="calm-theme-btn" style="margin-top:4px;" data-action="calm:toggle-shell">
            <span>${isCalm ? 'Switch to Classic Layout' : 'Switch to Calm Layout'}</span>
            <span>⇄</span>
          </button>
        </div>
      `;
      _showPopover(el, '🎨 Sheet Theme', html);
    });

    root.Actions.register('calm:set-theme', (el, data) => {
      const val = (data && data.theme) || 'slate';
      if (root.Sheet && root.Sheet.theme) root.Sheet.theme.set(val);
      _closePopover();
      renderTopbar();
      syncSettingsUi();
      if (root.CalmModals && typeof root.CalmModals.refreshSettingsModal === 'function') {
        root.CalmModals.refreshSettingsModal();
      }
      if (typeof root.showToast === 'function') root.showToast(`Theme switched to ${val}`, 'info');
    });

    root.Actions.register('calm:toggle-shell', () => {
      if (!root.Sheet || !root.Sheet.shell) return;
      const next = root.Sheet.shell.isCalm() ? 'classic' : 'calm';
      root.Sheet.shell.setMode(next);
      _syncOwnership();
      _syncDatasetFlags();
      _closePopover();
      syncSettingsUi();
      if (root.CalmModals && typeof root.CalmModals.refreshSettingsModal === 'function') {
        if (next !== 'calm' && typeof root.CalmModals.close === 'function' && root.CalmModals.IDS?.SETTINGS) {
          root.CalmModals.close(root.CalmModals.IDS.SETTINGS);
        } else {
          root.CalmModals.refreshSettingsModal();
        }
      }
      if (next !== 'calm' && typeof document !== 'undefined' && document.getElementById('rule-crafter-modal')) {
        if (root.UI && typeof root.UI.closeRuleCrafter === 'function') root.UI.closeRuleCrafter();
      }
      if (typeof root.renderAll === 'function') root.renderAll({ skipRecompute: true });
      if (typeof root.showToast === 'function') root.showToast(`Layout: ${next === 'calm' ? 'Calm Shell' : 'Classic Sheet'}`, 'info');
    });

    root.Actions.register('calm:entity-switch', (el, data) => {
      _activeEntityId = (data && data.entity) || 'self';
      renderSpine();
    });

    root.Actions.register('calm:hp-open', (el, data) => {
      _hpMode = (data && data.mode) === 'heal' ? 'heal' : 'damage';
      _hpPopoverOpen = true;
      renderSpine();
      const inp = document.getElementById('calm-hp-input');
      if (inp) {
        inp.focus();
        inp.select();
      }
    });

    root.Actions.register('calm:hp-close', () => {
      _hpPopoverOpen = false;
      renderSpine();
    });

    root.Actions.register('calm:hp-apply', () => {
      const inp = document.getElementById('calm-hp-input');
      const val = Math.max(0, parseInt(inp && inp.value, 10) || 0);
      _hpPopoverOpen = false;
      if (val <= 0) {
        renderSpine();
        return;
      }
      if (_activeEntityId !== 'self' && root.CharStore && typeof root.CharStore.dispatch === 'function') {
        const delta = _hpMode === 'damage' ? -val : val;
        root.CharStore.dispatch({
          type: 'companion/adjustHp',
          payload: { compId: _activeEntityId, delta },
          meta: { label: `Companion ${_hpMode === 'damage' ? 'Damage' : 'Heal'} (${val})`, cloudSync: false }
        });
        if (root.Sheet && root.Sheet.bus && typeof root.Sheet.bus.emit === 'function') {
          root.Sheet.bus.emit(['hp', 'combat'], { source: 'spine:companionHp' });
        }
        if (typeof root.showToast === 'function') root.showToast(`Companion ${_hpMode === 'damage' ? '-' : '+'}${val} HP (Ctrl+Z to Undo)`, 'info');
      } else if (typeof root.applyHpModalAdjustment === 'function') {
        root.applyHpModalAdjustment(_hpMode, val, _hpMode === 'damage' ? 'Damage' : 'Healing');
        if (typeof root.showToast === 'function') root.showToast(`${_hpMode === 'damage' ? '-' : '+'}${val} HP applied (Ctrl+Z to Undo)`, 'info');
      }
      renderSpine();
    });

    root.Actions.register('calm:roll-save', (el, data) => {
      if (data && data.saveKey && typeof root.rollSave3D === 'function') {
        root.rollSave3D(data.saveKey);
      }
    });

    root.Actions.register('calm:info', (el, data, ev) => {
      if (ev) ev.stopPropagation();
      _openInfoPopover(el, (data && data.kind) || 'defense', (data && data.key) || 'ac');
    });

    root.Actions.register('calm:spark', (el, data, ev) => {
      if (ev) ev.stopPropagation();
      _openSparkPopover(el, (data && data.key) || 'ac');
    });

    root.Actions.register('calm:pop-close', () => {
      _closePopover();
    });

    root.Actions.register('calm:effects-flyout', (el) => {
      const { buffs, conditions } = _getActiveEffectsData();
      const condHtml = conditions.length > 0
        ? `<div class="calm-cond-list" style="margin-bottom:8px;">${conditions.map(c => `<span class="calm-cond-chip">⚠ ${_escHtml(c)}</span>`).join('')}</div>`
        : '';
      const buffsHtml = buffs.length > 0
        ? `<div class="calm-buff-list">${buffs.map(b => {
            const bName = (b && (b.name || b.label)) || 'Buff';
            const bDur = (b && (b.durationText || b.duration || '')) || '';
            return `<div class="calm-buff-item"><span><strong>${_escHtml(bName)}</strong></span>${bDur ? `<span class="calm-sec-label calm-num">${_escHtml(bDur)}</span>` : ''}</div>`;
          }).join('')}</div>`
        : '<div>No active buffs.</div>';
      const actionsRow = `
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px; margin-bottom:8px;">
          <button type="button" class="calm-btn-m" data-action="combat:open-add-buff">+ Add Buff</button>
          <button type="button" class="calm-btn-m" data-action="${_rightPinned ? 'calm:unpin-right' : 'calm:pin-right'}">${_rightPinned ? 'Unpin Right' : '📌 Pin to Right'}</button>
        </div>
      `;
      _showPopover(el, 'Active Buffs & Conditions', actionsRow + condHtml + buffsHtml);
    });

    root.Actions.register('calm:pin-right', () => {
      _rightPinned = true;
      _rightTab = 'live';
      _openedViaDice = false;
      _diceOpen = false;
      _writePinPref(true);
      _syncDatasetFlags();
      _closePopover();
      renderTopbar();
      renderSpine();
    });

    root.Actions.register('calm:unpin-right', () => {
      _rightPinned = false;
      _diceOpen = false;
      _openedViaDice = false;
      _writePinPref(false);
      _syncDatasetFlags();
      _closePopover();
      renderTopbar();
      renderSpine();
    });

    root.Actions.register('calm:live-toggle', () => {
      if (_rightPinned && _rightTab === 'live') {
        _rightPinned = false;
        _diceOpen = false;
        _openedViaDice = false;
        _writePinPref(false);
      } else {
        _rightPinned = true;
        _rightTab = 'live';
        _diceOpen = false;
        _openedViaDice = false;
        _writePinPref(true);
      }
      _syncDatasetFlags();
      _closePopover();
      renderTopbar();
      renderRightRail();
    });

    root.Actions.register('calm:right-tab', (_el, data) => {
      const nextTab = (data && data.tab === 'dice') ? 'dice' : 'live';
      _rightPinned = true;
      _rightTab = nextTab;
      _diceOpen = nextTab === 'dice';
      _openedViaDice = false;
      _writePinPref(true);
      _syncDatasetFlags();
      renderTopbar();
      renderRightRail();
      if (_diceOpen) _syncDiceDrawerUI();
    });

    root.Actions.register('calm:clear-result', () => {
      _expandedResultStrikes.clear();
      if (root.Sheet && root.Sheet.results && typeof root.Sheet.results.clear === 'function') {
        root.Sheet.results.clear();
      }
    });

    root.Actions.register('calm:toggle-result-strike', (_el, data) => {
      const idx = Number(data && data.strikeIdx);
      if (!Number.isInteger(idx)) return;
      if (_expandedResultStrikes.has(idx)) _expandedResultStrikes.delete(idx);
      else _expandedResultStrikes.add(idx);
      renderRightRail();
    });

    function _syncDiceDrawerUI() {
      if (typeof root.initDiceColor === 'function') root.initDiceColor();
      if (typeof root.renderCustomTemplates === 'function') root.renderCustomTemplates();
      if (typeof root.renderDiceHistory === 'function') root.renderDiceHistory();
    }

    root.Actions.register('calm:set-dice-speed', (_el, data) => {
      const sp = String((data && data.speed) || '1.15');
      if (root.Dice3D) {
        if (sp === 'instant') {
          if (typeof root.Dice3D.setInstantMode === 'function') root.Dice3D.setInstantMode(true);
        } else {
          if (typeof root.Dice3D.setInstantMode === 'function') root.Dice3D.setInstantMode(false);
          if (typeof root.Dice3D.setTimeScale === 'function') root.Dice3D.setTimeScale(parseFloat(sp) || 1.15);
        }
      }
      syncSettingsUi();
      if (root.CalmModals && typeof root.CalmModals.refreshSettingsModal === 'function') {
        root.CalmModals.refreshSettingsModal();
      }
      if (typeof root.showToast === 'function') {
        root.showToast(sp === 'instant' ? 'Dice Tray: Instant (No 3D)' : `Dice Speed: ${sp}×`, 'info');
      }
    });

    root.Actions.register('calm:dice-toggle', () => {
      if (_rightPinned || _diceOpen) {
        _rightPinned = false;
        _diceOpen = false;
        _openedViaDice = false;
        _writePinPref(false);
      } else {
        _openedViaDice = true;
        _rightPinned = true;
        if (typeof window !== 'undefined' && window.innerWidth < 1024) {
          _spineDrawerOpen = false;
        }
        if (!_rightTab) _rightTab = 'live';
        _diceOpen = _rightTab === 'dice';
        _writePinPref(true);
      }
      _syncDatasetFlags();
      renderTopbar();
      renderRightRail();
      if (_diceOpen) _syncDiceDrawerUI();
    });
  }

  // ---------------------------------------------------------------------------
  // 7. Boot & Lifecycle Hooks
  // ---------------------------------------------------------------------------
  function onTabChanged(tabId) {
    if (!tabId) return;
    if (tabId === 'tab-dice' && _isCalmDesktop()) {
      _diceOpen = true;
      if (typeof window !== 'undefined' && window.innerWidth < 1024) {
        _spineDrawerOpen = false;
        _rightPinned = true;
        _rightTab = 'dice';
      }
      _syncDatasetFlags();
      renderTopbar();
      renderRightRail();
      if (typeof root.initDiceColor === 'function') root.initDiceColor();
      if (typeof root.renderCustomTemplates === 'function') root.renderCustomTemplates();
      if (typeof root.renderDiceHistory === 'function') root.renderDiceHistory();
      return;
    }
    const mapped = TAB_TO_LENS[tabId];
    if (mapped) {
      _activeLens = mapped;
      _spineDrawerOpen = false;
      if (typeof window !== 'undefined' && window.innerWidth < 1024) {
        _rightPinned = false;
        _diceOpen = false;
      }
      _syncDatasetFlags();
      renderTopbar();
      if (mapped === 'play' && root.Sheet && root.Sheet.play && typeof root.Sheet.play.scheduleRender === 'function') {
        root.Sheet.play.scheduleRender();
      } else if (mapped === 'prep' && root.Sheet && root.Sheet.prep && typeof root.Sheet.prep.scheduleRender === 'function') {
        root.Sheet.prep.scheduleRender();
      } else if (mapped === 'gear' && root.Sheet && root.Sheet.gear && typeof root.Sheet.gear.scheduleRender === 'function') {
        root.Sheet.gear.scheduleRender();
      } else if (mapped === 'build' && root.Sheet && root.Sheet.build && typeof root.Sheet.build.scheduleRender === 'function') {
        root.Sheet.build.scheduleRender();
      }
    }
  }

  function _init() {
    if (_booted) return;
    _booted = true;

    _rightPinned = _readPinPref();
    try {
      const savedTab = localStorage.getItem('dnd35_active_tab');
      if (savedTab && TAB_TO_LENS[savedTab]) _activeLens = TAB_TO_LENS[savedTab];
    } catch (err) {
      if (typeof reportError === 'function') reportError('sheet_spine:savedTab', err);
    }

    _syncDatasetFlags();
    _syncOwnership();
    _registerActions();

    if (root.Sheet && root.Sheet.regions) {
      root.Sheet.regions.register('calm.spine', {
        slices: ['hp', 'abilities', 'defense', 'saves', 'effects', '*'],
        render: () => {
          _scheduleSpineRender();
        }
      });
    }

    if (root.Sheet && root.Sheet.regions) {
      root.Sheet.regions.register('calm.topbar-dock', {
        slices: ['result', 'theme'],
        render: () => {
          if (!_isCalmDesktop()) return;
          renderTopbar();
          renderRightRail();
        }
      });
    }

    document.addEventListener('wheel', (ev) => {
      const target = ev.target;
      if (!target || target.id !== 'calm-hp-input') return;
      ev.preventDefault();
      const step = ev.deltaY < 0 ? 1 : -1;
      const cur = parseInt(target.value, 10);
      const next = Math.max(1, (Number.isFinite(cur) ? cur : 0) + step);
      target.value = String(next);
    }, { passive: false });

    document.addEventListener('keydown', (ev) => {
      if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === 'k') {
        if (_isCalmDesktop()) {
          const inp = document.getElementById('rm-assist-quick-input') || document.getElementById('rm-assist-input');
          if (inp) {
            ev.preventDefault();
            const quick = document.getElementById('rm-assist-quickbar');
            const fab = document.getElementById('rm-assist-fab');
            if (quick && quick.classList.contains('is-hidden') && fab) fab.click();
            inp.focus();
            inp.select();
          }
        }
        return;
      }

      if (ev.key === 'Escape') {
        if (_spineDrawerOpen) { _spineDrawerOpen = false; _syncDatasetFlags(); renderTopbar(); return; }
        if (_hpPopoverOpen) { _hpPopoverOpen = false; renderSpine(); return; }
        if (!_spinePopover) {
          const pop = document.getElementById('calm-popover');
          if (pop && !pop.hidden) { _closePopover(); return; }
        }
        if (_diceOpen || (_rightPinned && typeof window !== 'undefined' && window.innerWidth < 1024)) {
          _diceOpen = false;
          if (typeof window !== 'undefined' && window.innerWidth < 1024) _rightPinned = false;
          _syncDatasetFlags();
          renderTopbar();
          renderRightRail();
          return;
        }
        return;
      }

      if (ev.key === 'Enter' && ev.target && ev.target.id === 'calm-hp-input') {
        ev.preventDefault();
        const okBtn = document.querySelector('#calm-hp-popover [data-action="calm:hp-apply"]');
        if (okBtn) okBtn.click();
        return;
      }

      if (!_isCalmDesktop()) return;
      const tag = (ev.target && ev.target.tagName || '').toLowerCase();
      if (tag !== 'input' && tag !== 'textarea' && tag !== 'select' && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
        const lensMap = { '1': 'play', '2': 'prep', '3': 'gear', '4': 'build' };
        if (lensMap[ev.key]) {
          const l = lensMap[ev.key];
          _activeLens = l;
          _syncDatasetFlags();
          renderTopbar();
          if (typeof root.switchTab === 'function') root.switchTab(LENS_TO_TAB[l]);
        }
      }
    });

    window.addEventListener('resize', () => {
      if (typeof window !== 'undefined' && window.innerWidth < 1024 && (_rightPinned || _diceOpen)) {
        _rightPinned = false;
        _diceOpen = false;
        _syncDatasetFlags();
      }
      if (typeof window !== 'undefined' && window.innerWidth >= 1024 && _spineDrawerOpen) {
        _spineDrawerOpen = false;
        _syncDatasetFlags();
      }
      _syncOwnership();
      if (_isCalmDesktop()) {
        _scheduleSpineRender();
      }
    });

    if (root.Sheet && root.Sheet.shell && typeof root.Sheet.shell.onModeChange === 'function') {
      root.Sheet.shell.onModeChange(() => {
        _syncOwnership();
        if (_isCalmDesktop()) {
          renderTopbar();
          renderSpine();
        }
      });
    }

    renderTopbar();
    renderSpine();

    setTimeout(() => {
      _initCenterRuleMaster();
      if (typeof root.initDiceColor === 'function') root.initDiceColor();
      if (root.Sheet && root.Sheet.warmup && typeof root.Sheet.warmup.schedule === 'function') {
        root.Sheet.warmup.schedule(_getDoc());
      }
    }, 450);
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', _init);
    } else {
      _init();
    }
  }

  const spineApi = {
    renderTopbar,
    renderSpine,
    renderRightRail,
    onTabChanged,
    syncSettingsUi
  };

  if (root && root.Sheet) {
    root.Sheet.spine = spineApi;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = spineApi;
  }
})(typeof window !== 'undefined' ? window : globalThis);
