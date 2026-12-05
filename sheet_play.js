/**
 * Joyful-Fermi — Calm Sheet `Play` Cockpit (Phase 2)
 *
 * Renders the Calm Desktop (>=1024px) Play lens inside `#calm-play-root`:
 *   1. Turn Rhythm Bar (`Round ▾`, Action Economy chips, Passive Rule badges, 6s Undo, Init, Next Round)
 *   2. Left Column: Unified Offense (Full Attack on top, Iterative sequence, Weapon/TWF strip, Modifiers,
 *      Saved Profiles, Special Attacks) + Collapsible Drawers (Combat Checks & Reactions, Pinned Skills, Companion)
 *   3. Right Column: Powers Resource Rail (Spells grouped by Level with slot counts in headers & RAW
 *      Prepared vs Spontaneous Metamagic + Smart Target Cast; Maneuvers & Stances across all 9 ToB
 *      disciplines; Activated Abilities, Charged Items, Consumables & Spell Ops)
 *
 * Strict Strangler Contract:
 *   - `0` new `window.*` globals (attaches onto existing `window.Sheet.play`)
 *   - `0` inline `on*=` event attributes (delegated via `Actions.register`)
 *   - `0` U+1F3B2 dice emojis
 *   - 100% sink-escaped dynamic HTML via `_escHtml` / `_escAttr`
 */
(function (root) {
  'use strict';

  const STORAGE_DRAWERS_KEY = 'dnd35_calm_play_drawers';
  const STORAGE_COLLAPSED_KEY = 'dnd35_calm_play_collapsed';
  const STORAGE_CARD_LAYOUT_KEY = 'dnd35_calm_play_card_layout_v1';

  const DEFAULT_CARD_ORDER = ['offense', 'maneuvers', 'spells', 'items', 'skills'];
  const CARD_META = {
    offense: { icon: '⚔️', label: 'Offense' },
    maneuvers: { icon: '🥋', label: 'Maneuvers' },
    spells: { icon: '🔮', label: 'Spells' },
    items: { icon: '🧪', label: 'Items & Resources' },
    skills: { icon: '🎯', label: 'Pinned Skills' }
  };

  const DISCIPLINE_CLASS = {
    'desert wind': 'desert-wind',
    'devoted spirit': 'devoted-spirit',
    'diamond mind': 'diamond-mind',
    'iron heart': 'iron-heart',
    'setting sun': 'setting-sun',
    'shadow hand': 'shadow-hand',
    'stone dragon': 'stone-dragon',
    'tiger claw': 'tiger-claw',
    'white raven': 'white-raven'
  };

  let _spellRole = 'all'; // 'all' | 'offense_spell' | 'spell_control' | 'spell_support'
  let _spellSearch = '';
  let _drawers = { checks: false, skills: false, companion: false };
  let _collapsed = { offense: false, maneuvers: false, spells: false, items: false, skills: false };
  let _undoBanner = null; // { label, expiresAt, timerId }
  let _rafId = 0;
  let _booted = false;
  let _pendingTargetSpell = null; // { spell, cl, buffSpec, effType }
  let _pendingTargetState = { includeSelf: true, partnerIds: [] };
  let _layoutPopoverAnchor = null;
  let _dragLayoutCardId = null;
  const _dirtySlots = new Set(['turn', 'drawers', 'offense', 'maneuvers', 'spells', 'items', 'skills']);
  const _slotHtmlCache = Object.create(null);
  const _slotHasContent = Object.create(null);
  let _spellMetaCache = new Map();
  let _spellMetaCacheVer = -1;
  let _atkChainCacheKey = '';
  let _atkChainCacheVal = null;

  // Load lightweight UI prefs
  (function loadPrefs() {
    try {
      const rawDrawers = localStorage.getItem(STORAGE_DRAWERS_KEY);
      if (rawDrawers) {
        const parsed = JSON.parse(rawDrawers);
        if (parsed && typeof parsed === 'object') {
          _drawers = {
            checks: parsed.checks === true,
            skills: parsed.skills === true,
            companion: parsed.companion === true
          };
        }
      }
      const rawCol = localStorage.getItem(STORAGE_COLLAPSED_KEY);
      if (rawCol) {
        const parsedCol = JSON.parse(rawCol);
        if (parsedCol && typeof parsedCol === 'object') {
          _collapsed = {
            offense: parsedCol.offense === true,
            maneuvers: parsedCol.maneuvers === true,
            spells: parsedCol.spells === true,
            items: parsedCol.items === true,
            skills: parsedCol.skills === true
          };
        }
      }
    } catch (err) {
      if (typeof root.reportError === 'function') root.reportError('sheet_play:loadPrefs', err);
    }
  })();

  function _getCharLayoutKey(doc) {
    return String(doc?.id || doc?.name || 'default').trim() || 'default';
  }

  function _normalizeCardLayout(raw) {
    if (root.UI && root.UI.Calm && root.UI.Calm.Layout) {
      return root.UI.Calm.Layout.normalize(raw, DEFAULT_CARD_ORDER);
    }
    const rawOrder = Array.isArray(raw && raw.order) ? raw.order : [];
    const seen = new Set();
    const order = [];
    rawOrder.forEach(id => {
      if (DEFAULT_CARD_ORDER.includes(id) && !seen.has(id)) {
        seen.add(id);
        order.push(id);
      }
    });
    DEFAULT_CARD_ORDER.forEach(id => {
      if (!seen.has(id)) {
        seen.add(id);
        order.push(id);
      }
    });
    const rawSpans = (raw && raw.spans && typeof raw.spans === 'object') ? raw.spans : {};
    const spans = {};
    DEFAULT_CARD_ORDER.forEach(id => {
      spans[id] = rawSpans[id] === 'half' ? 'half' : 'full';
    });
    const rawHidden = Array.isArray(raw && raw.hidden) ? raw.hidden : [];
    const hidden = rawHidden.filter(id => DEFAULT_CARD_ORDER.includes(id));
    return { order, spans, hidden };
  }

  function _getCardLayout(doc) {
    if (root.UI && root.UI.Calm && root.UI.Calm.Layout) {
      return root.UI.Calm.Layout.load(STORAGE_CARD_LAYOUT_KEY, doc, DEFAULT_CARD_ORDER);
    }
    try {
      const raw = localStorage.getItem(STORAGE_CARD_LAYOUT_KEY);
      if (raw) {
        const map = JSON.parse(raw);
        if (map && typeof map === 'object') {
          return _normalizeCardLayout(map[_getCharLayoutKey(doc)]);
        }
      }
    } catch (err) {
      if (typeof root.reportError === 'function') root.reportError('sheet_play:getCardLayout', err);
    }
    return _normalizeCardLayout(null);
  }

  function _saveCardLayout(doc, cfg) {
    if (root.UI && root.UI.Calm && root.UI.Calm.Layout) {
      root.UI.Calm.Layout.save(STORAGE_CARD_LAYOUT_KEY, doc, cfg, DEFAULT_CARD_ORDER);
    }
  }

  function _saveDrawerPrefs() {
    try {
      localStorage.setItem(STORAGE_DRAWERS_KEY, JSON.stringify(_drawers));
    } catch (err) {
      if (typeof root.reportError === 'function') root.reportError('sheet_play:saveDrawers', err);
    }
  }

  function _saveCollapsedPrefs() {
    try {
      localStorage.setItem(STORAGE_COLLAPSED_KEY, JSON.stringify(_collapsed));
    } catch (err) {
      if (typeof root.reportError === 'function') root.reportError('sheet_play:saveCollapsed', err);
    }
  }

  function _escHtml(val) {
    if (root && root.UI && typeof root.UI.escapeHtml === 'function') {
      return root.UI.escapeHtml(val);
    }
    return String(val === undefined || val === null ? '' : val).replace(/[&<>"']/g, ch => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[ch]));
  }

  function _escAttr(val) {
    if (root && root.UI && typeof root.UI.escapeAttr === 'function') {
      return root.UI.escapeAttr(val);
    }
    return _escHtml(val);
  }

  function _fmtSigned(n) {
    const num = Number(n) || 0;
    return num >= 0 ? `+${num}` : String(num);
  }

  function _shortActionLabel(raw) {
    if (root.UI && root.UI.Calm && typeof root.UI.Calm.formatActionLabel === 'function') {
      return root.UI.Calm.formatActionLabel(raw);
    }
    const s = String(raw || 'Standard Action').trim();
    if (/swift/i.test(s)) return 'Swift';
    if (/immediate/i.test(s)) return 'Immediate';
    if (/free/i.test(s)) return 'Free';
    if (/full[- ]?round/i.test(s)) return 'Full-Round';
    if (/move/i.test(s)) return 'Move';
    if (/standard/i.test(s)) return 'Standard';
    return s.length > 14 ? s.slice(0, 13) + '…' : s;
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

  function _fn(name) {
    return typeof root[name] === 'function' ? root[name] : null;
  }

  function _getDocVer() {
    return (root.CharStore && typeof root.CharStore.getDocVersion === 'function')
      ? root.CharStore.getDocVersion()
      : 0;
  }

  function _syncOwnership() {
    if (!root.Sheet || !root.Sheet.regions) return false;
    const isCalm = _isCalmDesktop();
    if (isCalm) {
      root.Sheet.regions.claim('combat', 'sheet_play');
    } else {
      root.Sheet.regions.release('combat', 'sheet_play');
    }
    return isCalm;
  }

  function _getCachedAttackChain(doc) {
    const computeChainFn = _fn('computeCombatAttackChain');
    if (!computeChainFn || !doc) return [];
    const tac = doc.tactical || {};
    const mode = root._combatOffenseMode === 'ranged' ? 'ranged' : 'melee';
    const ws = tac.weaponSets || {};
    const activeSetsStr = Array.isArray(ws.activeSets) ? ws.activeSets.join(',') : '1';
    const modsSig = (Array.isArray(doc.tacticalRiders) ? doc.tacticalRiders : [])
      .map(m => (m && m.active ? (m.id || m.name || '1') : '')).filter(Boolean).join(',');
    const sizeBuffSig = (Array.isArray(doc.buffs) ? doc.buffs : [])
      .filter(b => b && b.active && (b.sizeSteps || b.targetWeapon || b.targetWeaponId))
      .map(b => `${b.name || ''}:${b.targetWeapon || ''}:${b.targetWeaponId || ''}:${b.sizeSteps || 0}`).join(',');
    const key = [
      _getDocVer(), mode, doc.activeWeapon || '', doc.activeOffHand || '',
      ws.set1?.mainWeapon || '', ws.set1?.grip || '', ws.set2?.mainWeapon || '', activeSetsStr,
      Number(tac.powerAttack) || 0, Number(tac.combatExpertise) || 0,
      Boolean(tac.flanking), Boolean(tac.charge), Boolean(tac.higherGround),
      Boolean(tac.totalDefense), Boolean(tac.fightingDefensively), Boolean(tac.heedlessCharge),
      tac.selectedArrow || '', doc.activeStance || '', modsSig, sizeBuffSig
    ].join('|');
    if (key === _atkChainCacheKey && Array.isArray(_atkChainCacheVal)) {
      return _atkChainCacheVal;
    }
    const chain = computeChainFn(doc) || [];
    _atkChainCacheKey = key;
    _atkChainCacheVal = chain;
    return chain;
  }

  function _getCachedSpellMeta(sp, doc, cl, effType) {
    const ver = _getDocVer();
    if (ver !== _spellMetaCacheVer) {
      _spellMetaCache.clear();
      _spellMetaCacheVer = ver;
    }
    const srcKey = sp._spellSource || 'spontaneous';
    const cKey = `${cl}|${sp.name || ''}|${sp.level || 0}|${srcKey}|${effType}|${sp.instanceId || ''}`;
    const hit = _spellMetaCache.get(cKey);
    if (hit) return hit;

    const paramsFn = _fn('getSpellCriticalParams');
    const params = paramsFn ? paramsFn(sp) : {};
    const scaling = (root.RuleEngine && typeof root.RuleEngine.resolveSpellDynamicScaling === 'function')
      ? root.RuleEngine.resolveSpellDynamicScaling(sp, cl)
      : null;
    const buffSpec = (root.RuleEngine && typeof root.RuleEngine.resolveSpellBuffSpec === 'function')
      ? root.RuleEngine.resolveSpellBuffSpec(sp, doc, cl)
      : null;

    let summary = '';
    if (root.UI && root.UI.Calm && typeof root.UI.Calm.summarizeBlocks === 'function') {
      summary = root.UI.Calm.summarizeBlocks(sp, { doc, cl, params, effType, scaling }).text || '';
    }
    if (!summary) {
      const parts = [];
      if (buffSpec && buffSpec.isBuffSpell && buffSpec.summaryText) {
        parts.push(buffSpec.summaryText);
        if (buffSpec.durationText) parts.push(buffSpec.durationText);
      } else if (effType === 'heal' || effType === 'temp_hp') {
        const fFn = _fn('resolveSpellEffectiveFormula');
        const formula = fFn ? fFn(sp, cl) : '';
        if (formula) parts.push(`${effType === 'temp_hp' ? 'Temp HP ' : 'Heal '}${formula}`);
      } else if (scaling && scaling.diceFormula) {
        const proj = (scaling.projectiles > 1 && scaling.projectileName) ? `${scaling.projectiles}× ` : '';
        parts.push(`${proj}${scaling.diceFormula}`);
      } else if (params.dice) {
        parts.push(params.dice);
      }
      if (params.attackType && params.attackType !== 'None') parts.push(params.attackType);
      else if (params.save && params.save !== 'None') parts.push(params.save);
      if (parts.length === 0) {
        const desc = String(sp.shortDescription || sp.benefit || sp.summary || sp.description || '').trim();
        if (desc) parts.push(desc.length > 48 ? desc.slice(0, 45) + '…' : desc);
        else if (params.school) parts.push(params.school);
      }
      summary = parts.filter(Boolean).slice(0, 3).join(' · ') || 'Cast spell';
    }

    const entry = {
      params,
      summary: summary || 'Cast spell'
    };
    if (_spellMetaCache.size > 300) _spellMetaCache.clear();
    _spellMetaCache.set(cKey, entry);
    return entry;
  }

  // ---------------------------------------------------------------------------
  // Popover Helper (Shared UI.Calm.createPopover -> #calm-play-popover)
  // ---------------------------------------------------------------------------
  const _playPopover = (root.UI && root.UI.Calm && typeof root.UI.Calm.createPopover === 'function')
    ? root.UI.Calm.createPopover({
        id: 'calm-play-popover',
        ariaLabel: 'Play details',
        className: 'calm-play-popover',
        closeAction: 'play:pop-close',
        onClose: (pop) => {
          _layoutPopoverAnchor = null;
          pop.classList.remove('calm-pop-spark');
        }
      })
    : null;

  function _showPopover(anchorEl, title, bodyHtml, variant = '', widthPx = 340, kind = '') {
    if (_playPopover) {
      _playPopover.show(anchorEl, title, bodyHtml, widthPx, kind || (variant === 'spark' ? 'spark' : 'info'));
      const pop = _playPopover.getEl();
      if (pop) pop.classList.toggle('calm-pop-spark', variant === 'spark');
      return;
    }
    const pop = document.getElementById('calm-play-popover');
    if (!pop) return;
    pop.classList.toggle('calm-pop-spark', variant === 'spark');
    pop.innerHTML = `
      <div class="calm-pop-head">
        <span class="calm-pop-title">${_escHtml(title)}</span>
        <button type="button" class="calm-pop-close" data-action="play:pop-close" title="Close">✕</button>
      </div>
      <div class="calm-pop-body">${bodyHtml}</div>
    `;
    pop.hidden = false;
  }

  function _closePopover() {
    _layoutPopoverAnchor = null;
    if (_playPopover) {
      _playPopover.close();
      return;
    }
    if (typeof document === 'undefined') return;
    const pop = document.getElementById('calm-play-popover');
    if (pop) {
      pop.classList.remove('calm-pop-spark');
      pop.hidden = true;
    }
  }

  // ---------------------------------------------------------------------------
  // Section 1: Turn Rhythm Bar
  // ---------------------------------------------------------------------------
  function _renderTurnBarHtml(doc, derived) {
    const roundNum = Math.max(1, Number(doc?.tactical?.round || doc?.encounterRound) || 1);
    const spent = (doc && doc.tactical && doc.tactical.spentActions) || {};
    const actions = [
      { key: 'standard', label: 'Standard', tone: 'emerald' },
      { key: 'move', label: 'Move', tone: 'emerald' },
      { key: 'swift', label: 'Swift', tone: 'purple' },
      { key: 'immediate', label: 'Immediate', tone: 'rose' }
    ];

    const badges = [];
    if (root.RuleEngine && typeof root.RuleEngine.evaluateRuleFlags === 'function') {
      const flags = root.RuleEngine.evaluateRuleFlags(doc) || {};
      if (flags.disabledAtNegativeHp) badges.push('🛡️ Diehard (0 to -9)');
      if (flags.castInWildShape) badges.push('🐾 Natural Spell');
    }

    const initTotal = (typeof derived?.combat?.initiative === 'number' && Number.isFinite(derived.combat.initiative))
      ? derived.combat.initiative
      : ((typeof derived?.initiative === 'number' && Number.isFinite(derived.initiative))
        ? derived.initiative
        : (Number(derived?.initiative?.total ?? doc?.initiative ?? 0) || 0));
    const canUndo = Boolean(
      _undoBanner &&
      Date.now() < _undoBanner.expiresAt &&
      root.CharStore &&
      typeof root.CharStore.canUndo === 'function' &&
      root.CharStore.canUndo() &&
      (_undoBanner.expectedUndoCount === undefined ||
        (typeof root.CharStore.getHistoryCounts === 'function' && root.CharStore.getHistoryCounts().undo === _undoBanner.expectedUndoCount))
    );

    return `
      <div class="calm-turn-bar">
        <div class="calm-turn-left">
          <button type="button" class="calm-turn-init calm-rollable" data-action="hud:roll-initiative" title="Roll Initiative (1d20${_escAttr(_fmtSigned(initTotal))})">
            <span>Init</span>
            <span class="calm-num calm-init-val">${_escHtml(_fmtSigned(initTotal))}</span>
          </button>
          <button type="button" class="calm-round-btn" data-action="play:round-menu" title="Encounter, Rest &amp; Round Options">
            <span>Round ${_escHtml(roundNum)}</span>
            <span aria-hidden="true">▾</span>
          </button>
        </div>
        <div class="calm-turn-center">
          <div class="calm-action-chips" role="group" aria-label="Turn actions">
            ${actions.map(a => {
              const isSpent = Boolean(spent[a.key]);
              return `
                <button type="button"
                  data-action="combat:toggle-action"
                  data-action-key="${_escAttr(a.key)}"
                  class="calm-act-chip calm-act-${_escAttr(a.tone)}${isSpent ? ' spent' : ''}"
                  aria-label="${_escAttr(a.label)}"
                  title="${_escAttr(a.label)}: ${isSpent ? 'Click to restore action' : 'Click to mark spent'}">
                  <span class="calm-act-dot" aria-hidden="true"></span>
                  <span>${_escHtml(a.label)}</span>
                </button>
              `;
            }).join('')}
          </div>
        </div>
        <div class="calm-turn-right">
          ${canUndo ? `
            <button type="button" class="calm-turn-undo" data-action="play:undo-turn" title="Undo last turn action (6s window)">
              <span>↩ Undo ${_escHtml(_undoBanner.label || '')}</span>
            </button>
          ` : ''}
          <button type="button" class="calm-next-round-btn" data-action="play:next-round" title="Advance to Next Round (resets actions &amp; 1-round modifiers)">
            <span>Next Round →</span>
          </button>
          <button type="button" class="calm-utility-btn calm-layout-trigger" data-action="play:layout-menu" data-calm-pop-toggle="layout" title="Customize Play card order &amp; widths">⚙️ Layout</button>
        </div>
        ${badges.length > 0 ? `
          <div class="calm-passive-pills">
            ${badges.map(b => `<span class="calm-passive-pill">${_escHtml(b)}</span>`).join('')}
          </div>
        ` : ''}
      </div>
    `;
  }

  // ---------------------------------------------------------------------------
  // Section 2A: Unified Offense Card
  // ---------------------------------------------------------------------------
  function _renderOffenseCardHtml(doc, derived) {
    const mode = root._combatOffenseMode === 'ranged' ? 'ranged' : 'melee';
    const isRanged = mode === 'ranged';
    const isLocked = Boolean(doc?.tactical?.totalDefense);

    const attackChain = _getCachedAttackChain(doc);
    const sequenceStr = attackChain.length > 0
      ? attackChain.map(item => _fmtSigned(item.bonus)).join(' / ')
      : '+0';

    // Weapon sets / wield state
    const wieldState = (root.RuleEngine && typeof root.RuleEngine.resolveWieldableGear === 'function')
      ? root.RuleEngine.resolveWieldableGear(doc)
      : { activeFormActive: false, mainHandBlocked: false, formName: '' };

    const getDisplayStatsFn = _fn('getWeaponCombatDisplayStats');
    const getFormViewFn = _fn('getCombatActiveFormView');
    const renderRidersFn = _fn('renderSituationalRiderPillsHtml');

    let handStripHtml = '';
    let activeWeaponModesHtml = '';
    let wildShapeStripHtml = '';

    if (wieldState.activeFormActive && wieldState.mainHandBlocked) {
      const af = getFormViewFn ? getFormViewFn() : null;
      const natList = Array.isArray(af?.naturalAttacks) ? af.naturalAttacks : [];
      handStripHtml = `
        <div class="calm-natural-form-strip">
          <div class="calm-nf-head">
            <div class="calm-nf-title">🐾 Natural Form — ${_escHtml(wieldState.formName || 'Wild Shape')}</div>
            <div class="calm-nf-acts">
              <button type="button" class="calm-mini-btn" data-action="combat:open-wild-shape-modal">Switch</button>
              <button type="button" class="calm-mini-btn" data-action="combat:revert-wild-shape">↺ Revert</button>
            </div>
          </div>
          ${natList.length > 0 ? `
            <div class="calm-comp-atks" style="margin-top:6px;">
              ${natList.map((a, aIdx) => `
                <button type="button" class="calm-iter-btn calm-rollable" data-action="combat:roll-form-attack" data-atk-idx="${_escAttr(aIdx)}">
                  <span class="calm-iter-lbl">${_escHtml((a.count > 1 ? `${a.count}× ` : '') + a.name)}</span>
                  <span class="calm-iter-val calm-num">${_escHtml(_fmtSigned(a.attackBonus))}</span>
                  <span class="calm-iter-hand">${_escHtml(a.damageFormula || '')}</span>
                </button>
              `).join('')}
            </div>
          ` : `<div class="calm-nf-sub">Weapons &amp; Shield melded into form.</div>`}
        </div>
      `;
    } else {
      if (derived?.activeForm?.eligible) {
        wildShapeStripHtml = `
          <div class="calm-wildshape-strip">
            <span class="calm-sec-label">🐾 Wild Shape Ready (Max ${_escHtml(derived.activeForm.maxHd || 1)} HD)</span>
            <button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="combat:open-wild-shape-modal">Assume Form</button>
          </div>
        `;
      }
      const sets = doc?.tactical?.weaponSets || {};
      const equippedMainName = (doc?.bodySlots?.mainHand?.name && doc.bodySlots.mainHand.name !== '-')
        ? doc.bodySlots.mainHand.name
        : '';
      const s1 = sets.set1 || { name: 'Main Hand', mainWeapon: doc?.activeWeapon || equippedMainName || 'Unarmed Strike', grip: '1-Hand' };
      const s2 = sets.set2 || { name: 'Off-Hand', mainWeapon: 'None', grip: 'Off-Hand' };
      const activeSets = Array.isArray(sets.activeSets) ? sets.activeSets : [1];
      const is1 = activeSets.includes(1);
      const is2 = activeSets.includes(2);
      const isDual = is1 && is2;

      const mainIsDouble = Boolean(root.RuleEngine && typeof root.RuleEngine.isDoubleWeapon === 'function' && root.RuleEngine.isDoubleWeapon(s1.mainWeapon));
      const mainIsTwoHand = Boolean(root.RuleEngine && typeof root.RuleEngine.isTwoHandedWeapon === 'function' && root.RuleEngine.isTwoHandedWeapon(s1.mainWeapon));
      const hasOversized = Boolean(root.RuleEngine && typeof root.RuleEngine.hasOversizedWeaponFeat === 'function' && root.RuleEngine.hasOversizedWeaponFeat(doc));
      const isTwoHandLocked = mainIsTwoHand && !mainIsDouble && !hasOversized;

      const effS1Grip = isTwoHandLocked ? '2-Hand' : (mainIsDouble ? (isDual ? '1-Hand' : '2-Hand') : (s1.grip || '1-Hand'));
      const s1Stats = getDisplayStatsFn ? getDisplayStatsFn(s1.mainWeapon, effS1Grip, false) : null;
      const card2WepName = mainIsDouble ? s1.mainWeapon : (s2.mainWeapon || 'None');
      const s2Stats = isTwoHandLocked ? null : (getDisplayStatsFn ? getDisplayStatsFn(card2WepName, 'Off-Hand', true) : null);
      const isCard2Shield = Boolean(!mainIsDouble && s2Stats && s2Stats.isShield);
      const isTwfActive = Boolean(isDual && !isTwoHandLocked && (mainIsDouble || (s2Stats && !s2Stats.isShield && !s2Stats.isBuckler && card2WepName !== 'None')));

      // Active weapon V3 modes[] (filtered by handedness & off-hand availability)
      const activeWepObj = (doc?.weapons || []).find(w => w && w.name === (doc.activeWeapon || s1.mainWeapon));
      const dbWep = typeof root.findMasterItem === 'function' ? root.findMasterItem(s1.mainWeapon) : null;
      const isLightWep = Boolean(
        activeWepObj?.isLight ||
        dbWep?.isLight ||
        /light/i.test(String(activeWepObj?.handedness || dbWep?.handedness || activeWepObj?.category || dbWep?.category || ''))
      );
      const offHandOccupied = Boolean(
        is2 && !isTwoHandLocked && card2WepName && card2WepName !== 'None' && !(s2Stats && s2Stats.isBuckler)
      );
      const isTwoHandMode = (m) => Boolean(
        m && (/two[- ]?hand|2h/i.test(String(m.id || '') + ' ' + String(m.name || m.label || '')) || m.grip === '2-Hand')
      );
      const rawModesList = (Array.isArray(activeWepObj?.modes) && activeWepObj.modes.length > 0)
        ? activeWepObj.modes
        : (Array.isArray(dbWep?.modes) ? dbWep.modes : []);
      const modesList = isLightWep ? rawModesList.filter(m => !isTwoHandMode(m)) : rawModesList;
      const curModeId = activeWepObj?.activeModeId || modesList[0]?.id;
      activeWeaponModesHtml = `
        <div class="calm-wep-modes">
          ${modesList.map(m => {
            const is2HDisabled = isTwoHandMode(m) && offHandOccupied;
            const isModeActive = !is2HDisabled && m.id === curModeId;
            return `
              <button type="button"
                data-action="play:weapon-mode"
                data-mode-id="${_escAttr(m.id || '')}"
                ${is2HDisabled ? 'disabled title="Requires free off-hand (Shield or Off-Hand weapon active)"' : ''}
                class="calm-wep-mode-pill${isModeActive ? ' active' : ''}${is2HDisabled ? ' disabled' : ''}">
                ${_escHtml(m.name || m.label || m.id || 'Mode')}
              </button>
            `;
          }).join('')}
          <button type="button" id="calm-btn-edit-sets" class="calm-tool-btn calm-wep-sets-btn" data-action="combat:toggle-weapon-sets-editor" title="Edit Main/Off-Hand weapon sets">⚙️ Sets</button>
        </div>
      `;

      const mhSlot = doc?.bodySlots?.mainHand;
      const mhSlotted = Boolean(mhSlot && mhSlot.name && mhSlot.name !== '-');
      const hand1Status = is1 ? 'Active' : (mhSlotted ? 'Off' : 'Equip');
      const hand2Status = isTwoHandLocked ? '2H Locked' : (is2 ? (isCard2Shield ? 'Equipped' : (isTwfActive ? 'TWF Active' : 'Active')) : 'Equip');
      const hand1Sub = s1Stats?.isShield
        ? (s1Stats.shieldAcText || '+1 Shield AC')
        : `${s1Stats?.dmgStr || '1d6'} · ${s1Stats?.critStr || '20 / x2'} ${s1Stats?.dmgType || ''}`;
      const hand2Sub = isTwoHandLocked
        ? 'Both hands occupied'
        : (isCard2Shield
          ? `${s2Stats?.shieldAcText || '+1 Shield AC'}${s2Stats?.isWeapon ? ' · Bash ' + (s2Stats.dmgStr || '') : ''}`
          : (card2WepName && card2WepName !== 'None'
            ? `${s2Stats?.dmgStr || '1d4'} · ${s2Stats?.critStr || '20 / x2'}`
            : 'No Off-Hand selected'));

      handStripHtml = `
        <div class="calm-play-hand-grid">
          <div class="calm-hand-card${is1 ? ' active' : ''}" data-action="combat:weapon-set-activate" data-set-num="1" title="Toggle Main Hand">
            <div class="calm-hand-top">
              <span class="calm-hand-role">Main Hand · ${_escHtml(s1Stats?.isShield ? 'Shield' : effS1Grip)}</span>
              <div class="calm-hand-right">
                ${s1.mainWeapon && s1.mainWeapon !== 'None' ? `<button type="button" class="calm-info-btn" data-action="play:weapon-info" data-hand="main" data-weapon-name="${_escAttr(s1.mainWeapon)}" title="Quick Weapon Summary">ⓘ</button>` : ''}
                <span class="calm-hand-badge${is1 ? ' active' : ''}">${_escHtml(hand1Status)}</span>
              </div>
            </div>
            <div class="calm-hand-name">${_escHtml(s1.mainWeapon || 'Unarmed Strike')}</div>
            <div class="calm-hand-sub calm-num">${_escHtml(hand1Sub)}</div>
            ${renderRidersFn ? renderRidersFn(s1Stats) : ''}
          </div>
          <div class="calm-hand-card${is2 && !isTwoHandLocked ? ' active' : ''}${isTwoHandLocked ? ' locked' : ''}" data-action="combat:weapon-set-activate" data-set-num="2" title="${isTwoHandLocked ? '2H weapon occupies both hands' : 'Toggle Off-Hand / TWF / Shield'}">
            <div class="calm-hand-top">
              <span class="calm-hand-role">${isTwfActive ? 'Off-Hand (TWF)' : (isCard2Shield ? 'Off-Hand (Shield)' : 'Off-Hand')}</span>
              <div class="calm-hand-right">
                ${card2WepName && card2WepName !== 'None' && !isTwoHandLocked ? `<button type="button" class="calm-info-btn" data-action="play:weapon-info" data-hand="off" data-weapon-name="${_escAttr(card2WepName)}" title="Quick Off-Hand Summary">ⓘ</button>` : ''}
                <span class="calm-hand-badge${isTwfActive ? ' twf' : (is2 && !isTwoHandLocked ? ' active' : '')}">${_escHtml(hand2Status)}</span>
              </div>
            </div>
            <div class="calm-hand-name">${_escHtml(isTwoHandLocked ? (s1.mainWeapon || '2H Weapon') : (card2WepName || 'None'))}</div>
            <div class="calm-hand-sub calm-num">${_escHtml(hand2Sub)}</div>
            ${renderRidersFn ? renderRidersFn(s2Stats) : ''}
          </div>
        </div>
      `;
    }

    // Ammunition strip in Ranged mode (live inventory-backed options matching active ranged weapon type)
    let ammoStripHtml = '';
    if (isRanged) {
      const ensureAmmoFn = _fn('ensureAmmunitionInventory');
      if (ensureAmmoFn) ensureAmmoFn();
      const getRangedWepFn = _fn('getActiveCombatRangedWeapon');
      const activeRangedWep = getRangedWepFn ? getRangedWepFn(doc) : null;
      const ammoType = activeRangedWep?.ammoType || 'arrow';
      const isThrownFn = _fn('isThrownWeapon');
      const allGear = [...(doc?.gearPool || []), ...(doc?.inventory || [])];
      const seenNames = new Set();
      const matchingAmmo = [];
      allGear.forEach(item => {
        if (!item || !item.name) return;
        const low = String(item.name).toLowerCase().trim();
        if (seenNames.has(low)) return;
        let matches = false;
        if (ammoType === 'thrown') {
          matches = Boolean((isThrownFn && isThrownFn(item)) || low.includes('thrown') || (Array.isArray(item.tags) && item.tags.includes('thrown')));
        } else if (ammoType === 'arrow') {
          matches = !low.includes('bolt') && item.weaponType !== 'Crossbow' && !low.includes('bullet') && item.weaponType !== 'Sling' && (low.includes('arrow') || item.weaponType === 'Bow');
        } else if (ammoType === 'bolt') {
          matches = !low.includes('arrow') && item.weaponType !== 'Bow' && !low.includes('bullet') && item.weaponType !== 'Sling' && (low.includes('bolt') || item.weaponType === 'Crossbow');
        } else if (ammoType === 'bullet') {
          matches = !low.includes('arrow') && item.weaponType !== 'Bow' && !low.includes('bolt') && item.weaponType !== 'Crossbow' && (low.includes('bullet') || low.includes('sling') || low.includes('stone') || item.weaponType === 'Sling');
        }
        if (item.category === 'Weapon' && ammoType !== 'thrown') matches = false;
        if (matches) {
          seenNames.add(low);
          matchingAmmo.push(item);
        }
      });

      const curSel = String(doc?.tactical?.selectedArrow || '');
      const selectedItem = matchingAmmo.find(it => it.name === curSel || it.ammoVal === curSel) || matchingAmmo[0] || null;
      const selectedQty = selectedItem
        ? Number(selectedItem.qty !== undefined ? selectedItem.qty : (selectedItem.count !== undefined ? selectedItem.count : 0))
        : 0;
      const ammoTypeLbl = ammoType === 'bolt' ? 'Bolts' : (ammoType === 'bullet' ? 'Bullets' : (ammoType === 'thrown' ? 'Thrown' : 'Arrows'));
      const optsHtml = matchingAmmo.length > 0
        ? matchingAmmo.map(it => {
            const q = Number(it.qty !== undefined ? it.qty : (it.count !== undefined ? it.count : 0));
            const isSel = selectedItem && it.name === selectedItem.name;
            return `<option value="${_escAttr(it.name)}"${isSel ? ' selected' : ''}>${_escHtml(it.name)} (${_escHtml(q)})</option>`;
          }).join('')
        : `<option value="">No ${_escHtml(ammoTypeLbl)} in Gear Pool (0)</option>`;
      const qtyText = matchingAmmo.length > 0 ? `${selectedQty} Left` : '0 Left';
      const isDepleted = matchingAmmo.length === 0 || selectedQty <= 0;
      const ammoIco = ammoType === 'bullet' ? '🪨' : (ammoType === 'thrown' ? '🗡️' : '🏹');

      ammoStripHtml = `
        <div class="calm-ammo-row">
          <span class="calm-sec-label">${ammoIco} ${_escHtml(ammoTypeLbl)}</span>
          <select id="calm-ranged-ammo-select" class="calm-ammo-select" data-change-action="play:ranged-ammo-change" aria-label="Select Ranged Ammunition">${optsHtml}</select>
          <span class="calm-ammo-qty calm-num${isDepleted ? ' is-empty' : ''}" title="Live inventory quantity">${_escHtml(qtyText)}</span>
        </div>
      `;
    }

    // Modifiers Section directly below Weapon & TWF
    let modsHtml = '';
    if (!isRanged) {
      const paVal = Number(doc?.tactical?.powerAttack) || 0;
      const tacLimits = (root.DnD35Ruleset && typeof root.DnD35Ruleset.getTacticalLimits === 'function')
        ? root.DnD35Ruleset.getTacticalLimits(doc)
        : { hasPowerAttack: true, powerAttackMax: Number(doc?.effectiveBab ?? doc?.bab) || 0 };
      const paMax = Number(tacLimits.powerAttackMax) || 0;

      const fixedMods = [
        { key: 'flanking', name: 'Flanking', meta: '+2 Atk', active: Boolean(doc?.tactical?.flanking), kind: 'fixed' },
        { key: 'charge', name: 'Charge', meta: '+2 Atk / -2 AC', active: Boolean(doc?.tactical?.charge), kind: 'fixed' },
        { key: 'higherGround', name: 'Higher Gr.', meta: '+1 Atk', active: Boolean(doc?.tactical?.higherGround), kind: 'fixed' }
      ];
      const sheetTacCombat = derived?.combat?.tactical?.combat || null;
      if (sheetTacCombat && sheetTacCombat.heedlessChargeAvailable) {
        fixedMods.push({
          key: 'heedlessCharge',
          name: 'Heedless Chg.',
          meta: sheetTacCombat.heedlessChargeActive ? `-${sheetTacCombat.paAmount} AC` : `PA ${sheetTacCombat.heedlessChargeMinPa}+ → AC`,
          active: Boolean(sheetTacCombat.heedlessChargeActive),
          kind: 'fixed'
        });
      }

      const getDynamicFn = _fn('getMeleeDynamicModifiers');
      const dynMods = (getDynamicFn ? (getDynamicFn() || []) : []).filter(mod => {
        if (!mod || !mod.name) return false;
        if (mod.source === 'Stance' || mod.source === 'Maneuver') return false;
        if (/^rider-(punishing-stance|mountain-hammer|steel-wind)$/i.test(String(mod.id || ''))) return false;
        return true;
      });
      const getRollBlkFn = _fn('getRiderRollBlock');
      const getStatBonusFn = _fn('getRiderStatBonus');

      const fixedHtml = fixedMods.map(fm => `
        <div class="calm-mod-chip${fm.active ? ' active' : ''}" data-action="combat:melee-fixed-toggle" data-mod-key="${_escAttr(fm.key)}">
          <div class="calm-mod-chip-body">
            <span class="calm-mod-name">${_escHtml(fm.name)}</span>
            <span class="calm-mod-meta calm-num">${_escHtml(fm.meta)}</span>
          </div>
          <button type="button" class="calm-info-btn" data-action="play:mod-info" data-mod-cat="melee" data-mod-id="${_escAttr(fm.key)}" title="Details">ⓘ</button>
        </div>
      `).join('');

      const dynHtml = dynMods.map(mod => {
        if (!mod || !mod.name) return '';
        const actualIdx = (doc?.tacticalRiders || []).indexOf(mod);
        const rollBlk = getRollBlkFn ? getRollBlkFn(mod) : {};
        const atkBonus = getStatBonusFn ? getStatBonusFn(mod, 'attack') : 0;
        const dmgBonus = getStatBonusFn ? getStatBonusFn(mod, 'damage') : 0;
        let bonusStr = rollBlk.dice ? rollBlk.dice : (dmgBonus ? `${_fmtSigned(dmgBonus)} Dmg` : (atkBonus ? `${_fmtSigned(atkBonus)} Atk` : 'Active'));
        if (mod.name.includes('Flurry')) bonusStr = '+1 Atk';
        if (mod.modeEntryId) bonusStr = String(mod.notes || 'Mode').split(';')[0].trim() || 'Mode';

        return `
          <div class="calm-mod-chip${mod.active ? ' active' : ''}" data-action="combat:melee-mod-toggle" data-idx="${_escAttr(actualIdx)}">
            <div class="calm-mod-chip-body">
              <span class="calm-mod-name">${_escHtml(mod.name)}</span>
              <span class="calm-mod-meta calm-num">${_escHtml(bonusStr)}</span>
            </div>
            <button type="button" class="calm-info-btn" data-action="play:mod-info" data-mod-cat="melee" data-mod-id="${_escAttr(mod.name)}" title="Details">ⓘ</button>
          </div>
        `;
      }).join('');

      const ceVal = Number(doc?.tactical?.combatExpertise) || 0;
      const ceLimits = (root.DnD35Ruleset && typeof root.DnD35Ruleset.getTacticalLimits === 'function')
        ? root.DnD35Ruleset.getTacticalLimits(doc)
        : null;
      const ceMax = Number(ceLimits?.combatExpertiseMax ?? (derived?.combat?.bab ?? doc?.effectiveBab ?? doc?.bab ?? 5)) || 5;
      const fdActive = Boolean(doc?.tactical?.fightingDefensively);
      const tdActive = Boolean(doc?.tactical?.totalDefense);
      const sbActive = Boolean(doc?.tactical?.shieldBlockActive);
      const hasTumble5 = (doc?.skills || []).some(s => s && /tumble/i.test(String(s.name || '')) && (Number(s.ranks) || 0) >= 5);
      const fdDodge = hasTumble5 ? 3 : 2;
      const tdDodge = hasTumble5 ? 6 : 4;
      const sbBonus = (root.RuleEngine && typeof root.RuleEngine.getShieldBlockAllyBonus === 'function')
        ? (root.RuleEngine.getShieldBlockAllyBonus(doc)?.total || 0)
        : 0;
      const defModsRowHtml = `
        <div class="calm-mods-subrow">
          <div class="calm-pa-stepper${ceVal > 0 ? ' active' : ''}" title="Combat Expertise (-X Atk / +X Dodge AC)">
            <span class="calm-pa-lbl">Expertise</span>
            <button type="button" class="calm-step-btn" data-action="combat:combat-expertise" data-delta="-1" ${ceVal <= 0 ? 'disabled' : ''}>−</button>
            <input type="number" class="calm-step-val calm-step-input calm-num" min="0" max="${_escAttr(ceMax)}" value="${_escAttr(ceVal)}" data-step-kind="combatExpertise" aria-label="Combat Expertise penalty" />
            <button type="button" class="calm-step-btn" data-action="combat:combat-expertise" data-delta="1">+</button>
          </div>
          <button type="button" class="calm-mod-chip${fdActive ? ' active' : ''}" data-action="combat:defense-mod-toggle" data-mod-id="fightingDefensively">
            <span class="calm-mod-name">Fighting Def.</span>
            <span class="calm-mod-meta calm-num">+${fdDodge} AC</span>
          </button>
          <button type="button" class="calm-mod-chip${tdActive ? ' active' : ''}" data-action="combat:defense-mod-toggle" data-mod-id="totalDefense">
            <span class="calm-mod-name">Total Defense</span>
            <span class="calm-mod-meta calm-num">+${tdDodge} AC</span>
          </button>
          ${sbBonus > 0 ? `
            <button type="button" class="calm-mod-chip${sbActive ? ' active' : ''}" data-action="combat:defense-mod-toggle" data-mod-id="shieldBlock">
              <span class="calm-mod-name">Shield Block</span>
              <span class="calm-mod-meta calm-num">Ally +${_escHtml(sbBonus)} AC</span>
            </button>
          ` : ''}
        </div>
      `;

      modsHtml = `
        <div class="calm-mods-section">
          <div class="calm-mods-head">
            <span class="calm-sec-label">Modifiers (Melee)</span>
            <button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="combat:open-save-profile-modal" title="Save active modifiers as profile">💾 Save</button>
          </div>
          <div class="calm-mods-grid">
            ${paMax > 0 ? `
              <div class="calm-pa-stepper${paVal > 0 ? ' active' : ''}" title="Power Attack (0–${_escAttr(paMax)}) · Click or scroll value">
                <span class="calm-pa-lbl">Power Attack</span>
                <button type="button" class="calm-step-btn" data-action="combat:power-attack" data-delta="-1" ${paVal <= 0 ? 'disabled' : ''}>−</button>
                <input type="number" class="calm-step-val calm-step-input calm-num" min="0" max="${_escAttr(paMax)}" value="${_escAttr(paVal)}" data-step-kind="powerAttack" aria-label="Power Attack penalty" />
                <button type="button" class="calm-step-btn" data-action="combat:power-attack" data-delta="1" ${paVal >= paMax ? 'disabled' : ''}>+</button>
              </div>
            ` : ''}
            ${fixedHtml}${dynHtml}
          </div>
          ${defModsRowHtml}
        </div>
      `;
    } else {
      const getRangedFn = _fn('getQualifiedRangedModifiersList');
      const rangedMods = getRangedFn ? (getRangedFn() || []) : [];
      const fixedRanged = [
        { key: 'targetInMelee', name: 'Target in Melee', meta: '-4 Atk', active: Boolean(doc?.tactical?.targetInMelee) },
        { key: 'coverPenalty', name: 'Soft Cover', meta: '-4 Atk', active: Boolean(doc?.tactical?.coverPenalty) }
      ];
      const allRanged = [
        ...fixedRanged.map(f => ({ id: f.key, name: f.name, meta: f.meta, active: f.active })),
        ...rangedMods.map(m => ({ id: m.id, name: m.name, meta: m.badge || m.bonusText || m.source || 'Active', active: Boolean(m.active) }))
      ];
      const ceValR = Number(doc?.tactical?.combatExpertise) || 0;
      const tacLimitsR = (root.DnD35Ruleset && typeof root.DnD35Ruleset.getTacticalLimits === 'function')
        ? root.DnD35Ruleset.getTacticalLimits(doc)
        : null;
      const ceMaxR = Number(tacLimitsR?.combatExpertiseMax ?? (derived?.combat?.bab ?? doc?.effectiveBab ?? doc?.bab ?? 5)) || 5;
      const fdActiveR = Boolean(doc?.tactical?.fightingDefensively);
      const tdActiveR = Boolean(doc?.tactical?.totalDefense);
      const sbActiveR = Boolean(doc?.tactical?.shieldBlockActive);
      const hasTumble5R = (doc?.skills || []).some(s => s && /tumble/i.test(String(s.name || '')) && (Number(s.ranks) || 0) >= 5);
      const fdDodgeR = hasTumble5R ? 3 : 2;
      const tdDodgeR = hasTumble5R ? 6 : 4;
      const sbBonusR = (root.RuleEngine && typeof root.RuleEngine.getShieldBlockAllyBonus === 'function')
        ? (root.RuleEngine.getShieldBlockAllyBonus(doc)?.total || 0)
        : 0;

      activeWeaponModesHtml = `
        <div class="calm-wep-modes calm-wep-modes-ranged">
          <span class="calm-sec-label">${_escHtml(doc?.activeWeapon || 'Ranged Weapon')}</span>
          <button type="button" id="calm-btn-edit-sets" class="calm-tool-btn calm-wep-sets-btn" data-action="combat:toggle-weapon-sets-editor" title="Edit Ranged Weapon Sets">⚙️ Sets</button>
        </div>
      `;

      modsHtml = `
        <div class="calm-mods-section">
          <div class="calm-mods-head">
            <span class="calm-sec-label">Modifiers (Ranged)</span>
            <button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="combat:open-save-profile-modal" title="Save active modifiers as profile">💾 Save</button>
          </div>
          <div class="calm-mods-grid">
            ${allRanged.map(rm => `
              <div class="calm-mod-chip${rm.active ? ' active' : ''}" data-action="combat:ranged-mod-toggle" data-mod-key="${_escAttr(rm.id)}">
                <div class="calm-mod-chip-body">
                  <span class="calm-mod-name">${_escHtml(rm.name)}</span>
                  <span class="calm-mod-meta calm-num">${_escHtml(rm.meta)}</span>
                </div>
                <button type="button" class="calm-info-btn" data-action="play:mod-info" data-mod-cat="ranged" data-mod-id="${_escAttr(rm.id)}" title="Details">ⓘ</button>
              </div>
            `).join('')}
          </div>
          <div class="calm-mods-subrow">
            <div class="calm-pa-stepper${ceValR > 0 ? ' active' : ''}" title="Combat Expertise (-X Atk / +X Dodge AC)">
              <span class="calm-pa-lbl">Expertise</span>
              <button type="button" class="calm-step-btn" data-action="combat:combat-expertise" data-delta="-1" ${ceValR <= 0 ? 'disabled' : ''}>−</button>
              <input type="number" class="calm-step-val calm-step-input calm-num" min="0" max="${_escAttr(ceMaxR)}" value="${_escAttr(ceValR)}" data-step-kind="combatExpertise" aria-label="Combat Expertise penalty" />
              <button type="button" class="calm-step-btn" data-action="combat:combat-expertise" data-delta="1">+</button>
            </div>
            <button type="button" class="calm-mod-chip${fdActiveR ? ' active' : ''}" data-action="combat:defense-mod-toggle" data-mod-id="fightingDefensively">
              <span class="calm-mod-name">Fighting Def.</span>
              <span class="calm-mod-meta calm-num">+${fdDodgeR} AC</span>
            </button>
            <button type="button" class="calm-mod-chip${tdActiveR ? ' active' : ''}" data-action="combat:defense-mod-toggle" data-mod-id="totalDefense">
              <span class="calm-mod-name">Total Defense</span>
              <span class="calm-mod-meta calm-num">+${tdDodgeR} AC</span>
            </button>
            ${sbBonusR > 0 ? `
              <button type="button" class="calm-mod-chip${sbActiveR ? ' active' : ''}" data-action="combat:defense-mod-toggle" data-mod-id="shieldBlock">
                <span class="calm-mod-name">Shield Block</span>
                <span class="calm-mod-meta calm-num">Ally +${_escHtml(sbBonusR)} AC</span>
              </button>
            ` : ''}
          </div>
        </div>
      `;
    }

    // Saved Attack Profiles for active mode
    const profiles = (Array.isArray(doc?.tactical?.savedProfiles) ? doc.tactical.savedProfiles : [])
      .filter(p => p && (p.mode || 'melee') === mode);
    const profilesHtml = profiles.length > 0 ? `
      <div class="calm-profiles-strip">
        <span class="calm-sec-label">Profiles</span>
        <div class="calm-profiles-row">
          ${profiles.map(prof => `
            <div class="calm-profile-pill">
              <button type="button" class="calm-profile-apply" data-action="combat:apply-saved-profile" data-profile-id="${_escAttr(prof.id)}">${isRanged ? '🏹' : '⚔️'} ${_escHtml(prof.name)}</button>
              <button type="button" class="calm-profile-del" data-action="combat:delete-saved-profile" data-profile-id="${_escAttr(prof.id)}" title="Delete Profile">×</button>
            </div>
          `).join('')}
        </div>
      </div>
    ` : '';

    // Special Attacks (Breath Weapon, Ray/Attack Sub-powers, etc.)
    const getSpecialFn = _fn('getCharacterSpecialAttackAbilities');
    const specialAttacks = getSpecialFn ? (getSpecialFn(doc) || []) : [];
    const curRound = Number(doc?.tactical?.round || doc?.encounterRound) || 1;
    const specialAttacksHtml = specialAttacks.length > 0 ? `
      <div class="calm-special-atks">
        <div class="calm-mods-head">
          <span class="calm-sec-label">Special Attacks</span>
        </div>
        <div class="calm-special-list">
          ${specialAttacks.map(ab => {
            const cdEntry = doc?.tactical?.abilityCooldowns?.[ab.key];
            const readyRound = (cdEntry && typeof cdEntry === 'object') ? Number(cdEntry.readyRound || 0) : Number(cdEntry || 0);
            const rem = ab.cooldownRemaining !== undefined ? Math.max(0, Number(ab.cooldownRemaining) || 0) : Math.max(0, readyRound - curRound);
            const isCd = rem > 0;
            const summary = ab.healing
              ? `Heal ${ab.healFormula || ''} HP`
              : (ab.utility ? (ab.summary || 'Use') : `${ab.dmgFormula || ab.dice || '1d6'} ${ab.dmgType || ''}`.trim());
            return `
              <div class="calm-special-row">
                <div class="calm-special-info">
                  <div class="calm-special-title">
                    <span>${_escHtml(ab.name)}</span>
                    ${isCd ? `<span class="calm-cd-pill">⏳ ${rem} rd</span>` : (ab.usesMax ? `<span class="calm-cd-pill">${_escHtml(ab.usesLeft)}/${_escHtml(ab.usesMax)}</span>` : '')}
                  </div>
                  <div class="calm-special-sub">${_escHtml(summary)}${ab.action ? ' · ' + _escHtml(_shortActionLabel(ab.action)) : ''}</div>
                </div>
                <div class="calm-special-acts">
                  ${isCd ? `<button type="button" class="calm-mini-btn" data-action="combat:special-attack-ready" data-ability-key="${_escAttr(ab.key)}" title="Mark Ready">↺</button>` : ''}
                  <button type="button" class="calm-cast-btn calm-rollable" data-action="combat:special-attack-roll" data-ability-key="${_escAttr(ab.key)}" ${ab.isExhausted ? 'disabled' : ''}>
                    ${ab.isExhausted ? 'Empty' : 'Roll'}
                  </button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    ` : '';

    const aooInfo = _computeAoOInfo(doc, derived);
    const aooSparkHtml = aooInfo.sparkText
      ? `<button type="button" class="calm-spark" data-action="play:check-spark" data-check-name="Attack of Opportunity" data-spark-text="${_escAttr(aooInfo.sparkText)}" aria-label="${_escAttr(aooInfo.sparkText)}">✦</button>`
      : '';
    const combatChecks = _collectCombatChecks(doc, derived);
    const combatChecksStripHtml = combatChecks.length > 0 ? `
      <div class="calm-checks-section">
        <span class="calm-sec-label">Combat Checks</span>
        <div class="calm-checks-strip">
          ${combatChecks.map(ck => `
            <div role="button" tabindex="0"
              class="calm-check-chip calm-rollable"
              data-action="play:roll-combat-check"
              data-check-name="${_escAttr(ck.name)}"
              data-check-bonus="${_escAttr(ck.bonus)}"
              title="${_escAttr(ck.note)}">
              <span>${_escHtml(ck.name)}</span>
              <span class="calm-check-right">
                <span class="calm-check-val calm-num">${_escHtml(_fmtSigned(ck.bonus))}</span>
                ${ck.spark ? `<button type="button" class="calm-spark" data-action="play:check-spark" data-check-name="${_escAttr(ck.name)}" data-spark-text="${_escAttr(ck.spark)}" aria-label="${_escAttr(ck.spark)}">✦</button>` : ''}
              </span>
            </div>
          `).join('')}
        </div>
      </div>
    ` : '';

    const isCollapsed = Boolean(_collapsed.offense);
    const collapsedSummary = `${isRanged ? 'Ranged' : 'Melee'} ${sequenceStr}${doc?.activeWeapon ? ' · ' + doc.activeWeapon : ''}`;
    const isFirstCard = _getFirstVisibleCardId(doc) === 'offense';
    const collapseBtnLabel = isFirstCard ? (isCollapsed ? 'Expand ▾' : 'Collapse ▴') : (isCollapsed ? '▾' : '▴');

    return `
      <section class="calm-play-card calm-section-offense">
        <div class="calm-card-head">
          <div class="calm-card-title-row">
            <h2 class="calm-card-title">${isRanged ? '🏹' : '⚔️'} Offense</h2>
            ${isCollapsed
              ? `<span class="calm-collapsed-summary calm-num">${_escHtml(collapsedSummary)}</span>`
              : `<div class="calm-mode-seg" role="group" aria-label="Offense Mode">
                  <button type="button" data-action="combat:switch-offense-mode" data-mode="melee" class="calm-seg-btn${!isRanged ? ' active' : ''}">⚔️ Melee</button>
                  <button type="button" data-action="combat:switch-offense-mode" data-mode="ranged" class="calm-seg-btn${isRanged ? ' active' : ''}">🏹 Ranged</button>
                </div>`
            }
          </div>
          <div class="calm-card-tools">
            ${isCollapsed ? `
              <button type="button" class="calm-collapsed-cta calm-collapsed-cta-primary calm-rollable" data-action="combat:full-attack-roll" data-custom="false" ${isLocked ? 'disabled title="Blocked by Total Defense"' : 'title="Roll Full Attack"'}>⚔️ Full</button>
              <button type="button" class="calm-collapsed-cta calm-rollable" data-action="combat:roll-aoo" ${isLocked ? 'disabled title="Blocked by Total Defense"' : 'title="Roll Attack of Opportunity"'}>AoO ${_escHtml(_fmtSigned(aooInfo.bonus))}</button>
            ` : ''}
            <button type="button" class="calm-collapse-btn" data-action="play:toggle-section" data-section="offense" aria-expanded="${isCollapsed ? 'false' : 'true'}">${collapseBtnLabel}</button>
          </div>
        </div>
        ${isCollapsed ? '' : `
        <!-- Unified Attack Strip: Iterative Strikes + Equal Full Attack & AoO CTAs -->
        <div class="calm-atk-seq-box">
          ${attackChain.length > 0 ? `
            <div class="calm-play-iter-row">
              ${attackChain.map((item, idx) => `
                <button type="button"
                  data-action="combat:attack-chain-roll"
                  data-idx="${_escAttr(idx)}"
                  class="calm-iter-btn calm-rollable${item.isOffHand ? ' offhand' : ''}"
                  ${isLocked ? 'disabled' : ''}>
                  <span class="calm-iter-lbl">${_escHtml(item.label)}</span>
                  <span class="calm-iter-val calm-num">${_escHtml(_fmtSigned(item.bonus))}</span>
                  <span class="calm-iter-hand">${_escHtml(item.handLabel || 'Std')}</span>
                </button>
              `).join('')}
            </div>
          ` : `<div class="calm-full-atk-sub calm-num">${_escHtml(isLocked ? 'Total Defense Active' : (doc?.activeWeapon || 'No Attacks'))}</div>`}
          <div class="calm-atk-cta-group">
            <button type="button"
              class="calm-play-full-atk calm-rollable${isLocked ? ' locked' : ''}"
              data-action="combat:full-attack-roll"
              data-custom="false"
              ${isLocked ? 'disabled title="Blocked by Total Defense"' : ''}>
              <span>⚔️ Full Attack</span>
            </button>
            <div role="button" tabindex="${isLocked ? '-1' : '0'}"
              class="calm-sec-atk-btn calm-rollable${isLocked ? ' locked' : ''}"
              ${isLocked
                ? 'aria-disabled="true" title="Blocked by Total Defense"'
                : `data-action="combat:roll-aoo" title="Attack of Opportunity (free reaction — does not spend turn actions) · ${aooInfo.remainingAoO}/${aooInfo.maxAoO} remaining this round"`}>
              <span>AoO</span>
              <span class="calm-num">${_escHtml(_fmtSigned(aooInfo.bonus))}</span>
              ${aooSparkHtml}
              <span class="calm-aoo-count calm-num${aooInfo.remainingAoO <= 0 ? ' is-empty' : ''}">${_escHtml(aooInfo.remainingAoO)}/${_escHtml(aooInfo.maxAoO)}</span>
            </div>
          </div>
        </div>

        ${activeWeaponModesHtml}
        ${wildShapeStripHtml}
        ${handStripHtml}
        ${ammoStripHtml}
        ${modsHtml}
        ${combatChecksStripHtml}
        ${profilesHtml}
        ${specialAttacksHtml}
        `}
      </section>
    `;
  }

  // ---------------------------------------------------------------------------
  // Section 2B: Collapsible Drawers (Combat Checks, Pinned Skills, Companion)
  // ---------------------------------------------------------------------------
  function _collectCombatChecks(doc, derived) {
    const flags = (root.RuleEngine && typeof root.RuleEngine.evaluateRuleFlags === 'function')
      ? (root.RuleEngine.evaluateRuleFlags(doc) || {})
      : {};
    const ops = flags.opposedCheckBonus || {};
    const defOps = flags.defenderCheckBonus || {};
    const grappleTotal = (typeof derived?.combat?.grapple === 'number' && Number.isFinite(derived.combat.grapple))
      ? derived.combat.grapple
      : ((typeof derived?.grapple === 'number' && Number.isFinite(derived.grapple))
        ? derived.grapple
        : (Number(derived?.grapple?.total ?? doc?.grappleBonus ?? doc?.grapple ?? 0) || 0));
    const strMod = root.RuleEngine ? root.RuleEngine.getAbilityMod(derived?.abilities?.str?.total ?? doc?.abilities?.str ?? 10) : 0;
    const bab = Number(derived?.combat?.bab ?? derived?.bab ?? doc?.effectiveBab ?? doc?.bab ?? 0) || 0;
    // D&D 3.5e RAW special size modifier (±4 per size step from Medium; matches SIZE_GRAPPLE_MODS)
    const sizeKey = String(doc?.size || derived?.size || 'Medium');
    const specialSizeMod = (root.DnD35Ruleset?.sizeGrappleModifiers?.[sizeKey] !== undefined)
      ? Number(root.DnD35Ruleset.sizeGrappleModifiers[sizeKey])
      : (Number(derived?.grapple?.size) || 0);
    const atkSizeMod = (root.DnD35Ruleset?.sizeModifiers?.[sizeKey] !== undefined)
      ? Number(root.DnD35Ruleset.sizeModifiers[sizeKey])
      : (Number(derived?.sizeMod ?? doc?.sizeMod ?? 0) || 0);

    // Sunder / Disarm are RAW opposed attack rolls with the wielded melee weapon (PHB p.155 & p.158)
    let meleeAtkBase = bab + strMod + atkSizeMod;
    const sets = doc?.tactical?.weaponSets || {};
    const s1 = sets.set1 || {};
    const s2 = sets.set2 || {};
    const activeSets = Array.isArray(sets.activeSets) ? sets.activeSets : [1];
    const isDual = activeSets.includes(1) && activeSets.includes(2);
    const activeWepId = s1.mainWeaponId || doc?.activeWeaponId || '';
    const activeWepName = s1.mainWeapon || doc?.activeWeapon || '';
    const allWeps = Array.isArray(doc?.weapons) ? doc.weapons : [];
    const activeWep = (activeWepId && allWeps.find(w => w && w.id === activeWepId && !(_fn('isRangedOnlyWeapon')?.(w))))
      || (activeWepName && allWeps.find(w => w && w.name === activeWepName && !(_fn('isRangedOnlyWeapon')?.(w))))
      || allWeps.find(w => w && !(_fn('isRangedOnlyWeapon')?.(w)))
      || null;
    const wepName = activeWep?.name || activeWepName || '';
    const mainIsDouble = Boolean(wepName && root.RuleEngine?.isDoubleWeapon?.(wepName));
    const mainIsTwoHand = Boolean(wepName && root.RuleEngine?.isTwoHandedWeapon?.(wepName));
    const hasOversized = Boolean(root.RuleEngine?.hasOversizedWeaponFeat?.(doc));
    const isTwoHandLocked = mainIsTwoHand && !mainIsDouble && !hasOversized;
    const effGrip = isTwoHandLocked ? '2-Hand' : (mainIsDouble ? (isDual ? '1-Hand' : '2-Hand') : (s1.grip || activeWep?.grip || '1-Hand'));
    const card2WepName = mainIsDouble ? wepName : (s2.mainWeapon || 'None');
    const getDisplayStatsFn = _fn('getWeaponCombatDisplayStats');
    const s2Stats = (!isTwoHandLocked && getDisplayStatsFn && card2WepName && card2WepName !== 'None')
      ? getDisplayStatsFn(card2WepName, 'Off-Hand', true)
      : null;
    const isTwfActive = Boolean(isDual && !isTwoHandLocked && (mainIsDouble || (card2WepName !== 'None' && s2Stats && !s2Stats.isShield && !s2Stats.isBuckler)));
    const dbWep = typeof root.findMasterItem === 'function' && wepName ? root.findMasterItem(wepName) : null;
    const isLightWep = Boolean(
      activeWep?.isLight ||
      dbWep?.isLight ||
      /light/i.test(String(activeWep?.handedness || dbWep?.handedness || activeWep?.category || dbWep?.category || ''))
    );
    const wepHandMod = isLightWep ? -4 : (effGrip === '2-Hand' ? 4 : 0);

    if (activeWep && root.RuleEngine && typeof root.RuleEngine.evaluateWeaponAttack === 'function') {
      const wepEval = root.RuleEngine.evaluateWeaponAttack(doc, activeWep, {
        grip: effGrip,
        powerAttack: Number(doc?.tactical?.powerAttack) || 0,
        flanking: Boolean(doc?.tactical?.flanking),
        isTwf: isTwfActive
      });
      if (wepEval && Array.isArray(wepEval.iteratives) && wepEval.iteratives.length > 0) {
        meleeAtkBase = Number(wepEval.iteratives[0]) || meleeAtkBase;
      }
    }

    const featIds = new Set((Array.isArray(doc?.feats) ? doc.feats : []).map(f => String((f && f.id) || '').toLowerCase().trim()).filter(Boolean));
    const checks = [
      {
        key: 'grapple',
        name: 'Grapple',
        bonus: grappleTotal,
        spark: ops.grapple ? `+${ops.grapple} Feat` : '',
        note: 'Opposed grapple check (BAB + STR + Special Size)'
      }
    ];

    const handLabel = wepHandMod > 0 ? ' · 2H +4' : (wepHandMod < 0 ? ' · Light -4' : '');
    const sunderSpark = [
      `Melee ${_fmtSigned(meleeAtkBase)}`,
      wepHandMod ? (wepHandMod > 0 ? '2-Handed +4' : 'Light -4') : '',
      ops.sunder ? `+${ops.sunder} Improved Sunder` : '',
      'Compare target weapon size (±4/step, PHB p.158)'
    ].filter(Boolean).join(' · ');
    const disarmSpark = [
      `Melee ${_fmtSigned(meleeAtkBase)}`,
      wepHandMod ? (wepHandMod > 0 ? '2-Handed +4' : 'Light -4') : '',
      ops.disarm ? `+${ops.disarm} Improved Disarm` : '',
      'Compare size vs defender (±4/step, PHB p.155)'
    ].filter(Boolean).join(' · ');

    const candidates = [
      { key: 'trip', name: 'Trip', featId: 'feat-improved-trip', statBase: strMod + specialSizeMod, bonus: Number(ops.trip) || 0, spark: ops.trip ? `+${ops.trip} Feat` : 'Feat Ready', note: 'STR check (+4 size/step); Improved Trip avoids AoO' },
      { key: 'sunder', name: 'Sunder', featId: 'feat-improved-sunder', statBase: meleeAtkBase + wepHandMod, bonus: Number(ops.sunder) || 0, spark: sunderSpark, note: `Opposed melee attack (${_fmtSigned(meleeAtkBase)}${handLabel}${ops.sunder ? ` · +${ops.sunder} Feat` : ''}); size diff ±4/step (PHB p.158)` },
      { key: 'bullRush', name: 'Bull Rush', featId: 'feat-improved-bull-rush', statBase: strMod + specialSizeMod, bonus: Number(ops.bullRush || ops.bullrush) || 0, spark: ops.bullRush || ops.bullrush ? `+${ops.bullRush || ops.bullrush} Feat` : 'Feat Ready', note: 'Opposed STR check (+4 size/step); Improved Bull Rush avoids AoO' },
      { key: 'disarm', name: 'Disarm', featId: 'feat-improved-disarm', statBase: meleeAtkBase + wepHandMod, bonus: Number(ops.disarm) || 0, spark: disarmSpark, note: `Opposed melee attack (${_fmtSigned(meleeAtkBase)}${handLabel}${ops.disarm ? ` · +${ops.disarm} Feat` : ''}); size diff ±4/step (PHB p.155)` },
      { key: 'overrun', name: 'Overrun', featId: 'feat-improved-overrun', statBase: strMod + specialSizeMod, bonus: Number(ops.overrun) || 0, spark: ops.overrun ? `+${ops.overrun} Feat` : 'Feat Ready', note: 'Opposed STR check; target cannot avoid (Improved Overrun)' },
      { key: 'feint', name: 'Feint (Bluff)', featId: 'feat-improved-feint', statBase: Number(_fn('getCombatSkillInfo')?.('Bluff')?.total || 0), bonus: 0, spark: 'Move Action', note: 'Bluff vs Sense Motive + BAB; Move action w/ Improved Feint' }
    ];

    candidates.forEach(c => {
      const hasFeat = featIds.has(c.featId);
      if (hasFeat || c.bonus > 0) {
        checks.push({
          key: c.key,
          name: c.name,
          bonus: c.statBase + c.bonus,
          spark: c.spark || (c.bonus > 0 ? `+${c.bonus} Feat` : 'Feat Ready'),
          note: c.note
        });
      }
    });

    Object.entries(defOps).forEach(([k, v]) => {
      if (Number(v) > 0) {
        checks.push({
          key: `resist_${k}`,
          name: `Resist ${k.charAt(0).toUpperCase() + k.slice(1)}`,
          bonus: strMod + specialSizeMod + Number(v),
          spark: `+${v} Resist`,
          note: `Defender STR check vs ${k}`
        });
      }
    });

    return checks;
  }

  function _computeAoOInfo(doc, derived) {
    const mainWepId = doc?.tactical?.weaponSets?.set1?.mainWeaponId || doc?.activeWeaponId || '';
    const allWeps = Array.isArray(doc?.weapons) ? doc.weapons : [];
    const wep = (mainWepId && allWeps.find(w => w && w.id === mainWepId)) ||
      allWeps.find(w => w && w.name === doc.activeWeapon) ||
      allWeps.find(w => w && !(_fn('isRangedOnlyWeapon')?.(w))) ||
      allWeps[0] ||
      { name: 'Unarmed Strike', dice: '1d3', critMin: 20, critMult: 2, dmgType: 'Bludgeoning', isLight: true, category: 'Unarmed' };
    let bonus = 0;
    if (wep && root.RuleEngine && typeof root.RuleEngine.evaluateWeaponAttack === 'function') {
      const evalRes = root.RuleEngine.evaluateWeaponAttack(doc, wep, {
        grip: doc?.tactical?.weaponSets?.set1?.grip || '1-Hand',
        powerAttack: Number(doc?.tactical?.powerAttack) || 0,
        flanking: Boolean(doc?.tactical?.flanking)
      });
      bonus = evalRes?.iteratives?.[0] || 0;
    }

    const ruleFlags = (root.RuleEngine && typeof root.RuleEngine.evaluateRuleFlags === 'function')
      ? (root.RuleEngine.evaluateRuleFlags(doc) || {})
      : {};
    const dexMod = root.RuleEngine
      ? root.RuleEngine.getAbilityMod(derived?.abilities?.dex?.total ?? doc?.abilities?.dex ?? 10)
      : 0;
    const maxAoO = ruleFlags.allowFlatFootedAoO ? Math.max(1, 1 + Math.max(0, dexMod)) : 1;
    const usedAoO = Number(doc?.tactical?.aooUsed) || 0;
    const remainingAoO = Math.max(0, maxAoO - usedAoO);
    const sparkText = ruleFlags.allowFlatFootedAoO
      ? `Combat Reflexes: Can make Attacks of Opportunity while flat-footed (${maxAoO} AoO/round).`
      : '';
    return { bonus, sparkText, maxAoO, usedAoO, remainingAoO };
  }

  function _renderDrawersHtml(doc, derived) {
    // Companion Quick Control Bar + ⚙️ Layout trigger (Checks merged into Offense, Skills into independent card)
    const getCompFn = _fn('getActiveCombatCompanion');
    const getCompStatsFn = _fn('getActiveCombatCompanionStats');
    const comp = getCompFn ? getCompFn() : null;
    const allComps = Array.isArray(doc?.companions) ? doc.companions.filter(Boolean) : [];
    const compHpMeta = comp ? (() => {
      const compStats = getCompStatsFn ? getCompStatsFn() : null;
      const curHp = compStats?.hp?.current ?? comp.hp?.current ?? 0;
      const maxHp = compStats?.hp?.max ?? comp.hp?.max ?? 1;
      return { curHp, maxHp, compStats };
    })() : null;

    let companionDrawerHtml = '';
    if (comp && _drawers.companion && compHpMeta) {
      const { curHp, maxHp, compStats } = compHpMeta;
      const attacks = Array.isArray(compStats?.attacks) ? compStats.attacks : (Array.isArray(comp.attacks) ? comp.attacks : []);
      const saves = compStats?.saves || {};
      const acObj = compStats?.ac || {};
      const initBonus = Number(compStats?.initiative ?? compStats?.abilityMods?.dex ?? 0) || 0;
      const abScores = compStats?.abilities || {};
      const abMods = compStats?.abilityMods || {};
      const compSkills = Array.isArray(compStats?.skills) ? compStats.skills : [];
      const compFeats = Array.isArray(compStats?.monsterFeats) ? compStats.monsterFeats : [];
      const compSpecials = Array.isArray(compStats?.specialAbilities) ? compStats.specialAbilities : [];
      const compTricks = [
        ...(Array.isArray(compStats?.progression?.tricks) ? compStats.progression.tricks : []),
        ...(Array.isArray(compStats?.progression?.customTricks) ? compStats.progression.customTricks : [])
      ].filter(Boolean);
      const abList = ['str', 'dex', 'con', 'int', 'wis', 'cha'];

      companionDrawerHtml = `
        <section class="calm-play-drawer open">
          <button type="button" class="calm-drawer-head" data-action="play:toggle-drawer" data-drawer="companion" aria-expanded="true">
            <span class="calm-drawer-title">🐾 ${_escHtml(comp.name || 'Companion')}</span>
            <span class="calm-drawer-meta calm-num">HP ${_escHtml(curHp)}/${_escHtml(maxHp)} ▴</span>
          </button>
          <div class="calm-drawer-body">
            ${allComps.length > 1 ? `
              <div class="calm-comp-switcher">
                ${allComps.map(c => `
                  <button type="button" class="calm-stance-pill${c.id === comp.id ? ' active' : ''}" data-action="combat:select-companion" data-comp-id="${_escAttr(c.id)}">${_escHtml(c.name || 'Companion')}</button>
                `).join('')}
              </div>
            ` : ''}
            <div class="calm-comp-top-bar">
              <div class="calm-comp-vitals">
                ${acObj.total !== undefined ? `<span class="calm-comp-vital-pill calm-num" title="Touch ${_escAttr(acObj.touch ?? '?')} · Flat-Footed ${_escAttr(acObj.flatFooted ?? '?')}">AC ${_escHtml(acObj.total)} <small>(T${_escHtml(acObj.touch ?? '?')} / FF${_escHtml(acObj.flatFooted ?? '?')})</small></span>` : ''}
                ${compStats?.speed !== undefined ? `<span class="calm-comp-vital-pill calm-num">Spd ${_escHtml(compStats.speed)} ft</span>` : ''}
                ${compStats?.bab !== undefined ? `<span class="calm-comp-vital-pill calm-num">BAB ${_escHtml(_fmtSigned(compStats.bab))}</span>` : ''}
              </div>
              <div class="calm-comp-rolls">
                <button type="button" class="calm-mini-btn calm-rollable" data-action="combat:roll-companion-check" data-kind="init" data-label="Initiative" data-bonus="${_escAttr(initBonus)}">Init ${_escHtml(_fmtSigned(initBonus))}</button>
                <button type="button" class="calm-mini-btn calm-rollable" data-action="combat:roll-companion-check" data-kind="save" data-key="fort" data-label="Fortitude Save" data-bonus="${_escAttr(saves.fort || 0)}">Fort ${_escHtml(_fmtSigned(saves.fort || 0))}</button>
                <button type="button" class="calm-mini-btn calm-rollable" data-action="combat:roll-companion-check" data-kind="save" data-key="ref" data-label="Reflex Save" data-bonus="${_escAttr(saves.ref || 0)}">Ref ${_escHtml(_fmtSigned(saves.ref || 0))}</button>
                <button type="button" class="calm-mini-btn calm-rollable" data-action="combat:roll-companion-check" data-kind="save" data-key="will" data-label="Will Save" data-bonus="${_escAttr(saves.will || 0)}">Will ${_escHtml(_fmtSigned(saves.will || 0))}</button>
                <button type="button" class="calm-cast-btn calm-rollable" data-action="combat:roll-companion-full-attack">Full Atk</button>
              </div>
            </div>
            ${attacks.length > 0 ? `
              <div class="calm-comp-atks">
                ${attacks.map((atk, aIdx) => `
                  <button type="button" class="calm-iter-btn calm-rollable" data-action="combat:roll-companion-attack" data-atk-idx="${_escAttr(aIdx)}">
                    <span class="calm-iter-lbl">${_escHtml(atk.name || `Atk ${aIdx + 1}`)}</span>
                    <span class="calm-iter-val calm-num">${_escHtml(_fmtSigned(atk.bonus ?? atk.attackBonus ?? 0))}</span>
                    <span class="calm-iter-hand">${_escHtml(atk.damage || '1d6')}</span>
                  </button>
                `).join('')}
              </div>
            ` : ''}
            ${Object.keys(abScores).length > 0 ? `
              <div class="calm-comp-abilities">
                ${abList.map(k => {
                  const sc = abScores[k];
                  const mod = abMods[k] !== undefined ? abMods[k] : (sc !== undefined ? Math.floor((Number(sc) - 10) / 2) : null);
                  if (sc === undefined && mod === null) return '';
                  return `<span class="calm-comp-ab-chip calm-num"><strong>${_escHtml(k.toUpperCase())}</strong> ${_escHtml(sc ?? '—')} (${_escHtml(mod !== null ? _fmtSigned(mod) : '—')})</span>`;
                }).filter(Boolean).join('')}
              </div>
            ` : ''}
            ${compSkills.length > 0 ? `
              <div class="calm-comp-subsec">
                <span class="calm-sec-label">Skills</span>
                <div class="calm-comp-chips">
                  ${compSkills.map(sk => {
                    const skName = sk.name || sk.id || 'Skill';
                    const skBonus = Number(sk.total ?? sk.bonus ?? 0) || 0;
                    return `<button type="button" class="calm-comp-skill-btn calm-rollable" data-action="combat:roll-companion-check" data-kind="skill" data-label="${_escAttr(skName)}" data-bonus="${_escAttr(skBonus)}">${_escHtml(skName)} <span class="calm-num">${_escHtml(_fmtSigned(skBonus))}</span></button>`;
                  }).join('')}
                </div>
              </div>
            ` : ''}
            ${(compSpecials.length > 0 || compFeats.length > 0 || compTricks.length > 0) ? `
              <div class="calm-comp-subsec">
                <span class="calm-sec-label">Traits, Feats &amp; Tricks</span>
                <div class="calm-comp-chips">
                  ${compSpecials.map(sa => `<span class="calm-comp-tag is-special" title="${_escAttr(typeof sa === 'object' ? (sa.text || sa.summary || sa.name || '') : sa)}">✨ ${_escHtml(typeof sa === 'object' ? (sa.name || 'Trait') : sa)}</span>`).join('')}
                  ${compFeats.map(ft => `<span class="calm-comp-tag is-feat">⚔️ ${_escHtml(typeof ft === 'object' ? (ft.name || 'Feat') : ft)}</span>`).join('')}
                  ${compTricks.map(tr => `<span class="calm-comp-tag is-trick">🐾 ${_escHtml(tr)}</span>`).join('')}
                </div>
              </div>
            ` : ''}
          </div>
        </section>
      `;
    }

    if (!comp || !compHpMeta) {
      return companionDrawerHtml ? `<div class="calm-drawers-stack">${companionDrawerHtml}</div>` : '';
    }

    return `
      <div class="calm-utility-bar" role="toolbar" aria-label="Companion Quick Bar">
        <button type="button" class="calm-utility-btn${_drawers.companion ? ' active' : ''}" data-action="play:toggle-drawer" data-drawer="companion" aria-expanded="${_drawers.companion ? 'true' : 'false'}">
          <span>🐾 ${_escHtml(comp.name || 'Companion')}</span>
          <span class="calm-utility-meta calm-num">${_escHtml(compHpMeta.curHp)}/${_escHtml(compHpMeta.maxHp)} ${_drawers.companion ? '▴' : '▾'}</span>
        </button>
      </div>
      ${companionDrawerHtml ? `<div class="calm-drawers-stack">${companionDrawerHtml}</div>` : ''}
    `;
  }

  // ---------------------------------------------------------------------------
  // Section 3: Independent Power & Resource Cards (Spells, Maneuvers, Items)
  // ---------------------------------------------------------------------------
  function _collectPowersAvailability(doc) {
    const allSpells = _fn('getAllCharacterCombatSpells') ? root.getAllCharacterCombatSpells() : [];
    const sources = _fn('getAvailableSpellSlotSources') ? root.getAvailableSpellSlotSources(true) : [];
    const totalSlotsDaily = sources.reduce((acc, src) => {
      return acc + (src.slots || []).reduce((s, slot) => s + (Number(slot.daily) || 0), 0);
    }, 0);
    const hasSpells = allSpells.length > 0 || totalSlotsDaily > 0;

    const readiedMans = Array.isArray(doc?.tomeOfBattle?.readiedManeuvers) ? doc.tomeOfBattle.readiedManeuvers : [];
    const knownMans = Array.isArray(doc?.tomeOfBattle?.maneuversKnown) ? doc.tomeOfBattle.maneuversKnown : [];
    const stances = Array.isArray(doc?.tomeOfBattle?.stancesKnown) ? doc.tomeOfBattle.stancesKnown : [];
    const hasManeuvers = readiedMans.length > 0 || knownMans.length > 0 || stances.length > 0;

    return { allSpells, sources, hasSpells, readiedMans, stances, hasManeuvers };
  }

  function _buildSpellListInnerHtml(doc, avail) {
    const allSpells = avail.allSpells;
    const sources = avail.sources;
    const effCategoryFn = _fn('getSpellEffectiveCategory');
    const effLvlFn = _fn('getCombatSpellEffectiveSlotLevel');
    const levelHeaderDcFn = _fn('getCombatSpellLevelHeaderDcText');
    const classifyFn = _fn('classifySpellOrManeuverEffect');
    const clFn = _fn('getEffectiveSpellCasterLevel');
    const paramsFn = _fn('getSpellCriticalParams');

    const roleFiltered = _spellRole === 'all'
      ? allSpells
      : allSpells.filter(sp => (effCategoryFn ? effCategoryFn(sp) : 'offense_spell') === _spellRole);

    const q = _spellSearch.trim().toLowerCase();
    const searched = q
      ? roleFiltered.filter(sp => {
          const nm = String(sp.name || '').toLowerCase();
          const sch = String(sp.school || '').toLowerCase();
          const sum = String(sp.shortDescription || sp.benefit || '').toLowerCase();
          return nm.includes(q) || sch.includes(q) || sum.includes(q);
        })
      : roleFiltered;

    if (searched.length === 0) {
      return `<div class="calm-empty-note">${allSpells.length === 0 ? 'No spells known or prepared yet. Add spells in Prep.' : 'No spells match the current filter.'}</div>`;
    }

    const byLevel = {};
    searched.forEach(sp => {
      const lvl = effLvlFn ? effLvlFn(sp) : (Number(sp.level) || 0);
      if (!byLevel[lvl]) byLevel[lvl] = [];
      byLevel[lvl].push(sp);
    });

    const levels = Object.keys(byLevel).map(Number).sort((a, b) => a - b);
    const activeSpell = _fn('getSelectedCombatSpell') ? root.getSelectedCombatSpell() : null;
    const activeName = activeSpell ? activeSpell.name : '';
    const activeSrc = activeSpell ? activeSpell._spellSource : '';
    const rawArmed = Array.isArray(doc?.tactical?.armedMetamagic) ? doc.tactical.armedMetamagic : [];

    return levels.map(lvl => {
      const lvlSpells = byLevel[lvl];
      const lvlTitle = lvl === 0 ? 'Lv 0 · Cantrips' : `Lv ${lvl}`;
      const dcText = levelHeaderDcFn ? levelHeaderDcFn(lvl, lvlSpells, sources) : '';

      // Slot counters sit inside the Level header (locked design)
      const slotPills = [];
      sources.forEach(src => {
        const rec = (src.slots || []).find(item => Number(item.level) === lvl);
        const daily = rec ? Number(rec.daily) || 0 : 0;
        if (daily > 0) {
          const used = rec ? Number(rec.used) || 0 : 0;
          const rem = Math.max(0, daily - used);
          slotPills.push(`<span class="calm-slot-pill${rem === 0 ? ' empty' : ''}">${_escHtml(src.shortLabel)} ${_escHtml(rem)}/${_escHtml(daily)}</span>`);
        }
      });

      const useCalmRows = Boolean(root.UI && root.UI.Calm && typeof root.UI.Calm.buildSpellRowHtml === 'function');
      const rowsHtml = lvlSpells.map(sp => {
        const srcKey = sp._spellSource || (typeof root.getSpellSlotSource === 'function' ? root.getSpellSlotSource(sp) : 'spontaneous');
        const isSelected = Boolean(activeName && sp.name === activeName && (!activeSrc || srcKey === activeSrc));
        const cl = clFn ? clFn(sp) : (Number(doc?.level) || 1);
        const effType = classifyFn ? classifyFn(sp) : '';
        const meta = _getCachedSpellMeta(sp, doc, cl, effType);
        const params = meta.params;
        const summary = meta.summary;
        const isAlreadyCast = Boolean((srcKey === 'prepared' || srcKey === 'divine') && (sp.isCast || sp.cast));

        let metaActionText = params.action || sp.castingTime || 'Standard Action';
        const isSpont = srcKey === 'spontaneous';
        const applicableArmed = rawArmed.filter(a => a && (isSpont || a.kind === 'rod' || a.kind === 'sudden'));
        let mmTag = '';
        if (applicableArmed.length > 0 && root.RuleEngine && typeof root.RuleEngine.resolveMetamagic === 'function') {
          const mm = root.RuleEngine.resolveMetamagic(sp, doc, { armedMetamagic: applicableArmed, isSpontaneous: isSpont });
          if (mm && mm.isValid && mm.transforms.length > 0) {
            metaActionText = mm.castAction || metaActionText;
            mmTag = mm.effectiveSlotLevel !== lvl ? `L${mm.effectiveSlotLevel}` : 'Meta';
          }
        }

        const srcShort = srcKey === 'prepared' ? 'Prep' : (srcKey === 'divine' ? (sp.isDomainSpell ? 'Dom' : 'Div') : '');
        const idxInAll = allSpells.indexOf(sp);
        const spellRole = effCategoryFn ? effCategoryFn(sp) : 'spell_support';
        const castRoleClass = spellRole === 'offense_spell'
          ? 'calm-cast-offense'
          : (spellRole === 'spell_control' ? 'calm-cast-control' : 'calm-cast-support');

        if (useCalmRows) {
          return root.UI.Calm.buildSpellRowHtml({
            name: sp.name,
            summary,
            metaTag: _shortActionLabel(metaActionText),
            selected: isSelected,
            spent: isAlreadyCast,
            disabled: isAlreadyCast,
            castLabel: isAlreadyCast ? 'Cast ✓' : 'Cast',
            castClass: castRoleClass,
            tags: [
              srcShort ? { label: srcShort, cls: 'calm-src-tag' } : null,
              mmTag ? { label: mmTag, cls: 'calm-meta-tag' } : null
            ],
            rowAction: 'play:select-spell',
            rowData: { spellName: sp.name, sourceKey: srcKey },
            castAction: 'play:cast-spell',
            castData: { spellName: sp.name, sourceKey: srcKey, instanceId: sp.instanceId || '' },
            moreAction: 'play:row-more',
            moreTitle: 'Spell details',
            moreData: { moreKind: 'spell', spellIdx: idxInAll, spellName: sp.name, sourceKey: srcKey, instanceId: sp.instanceId || '' }
          });
        }

        return `
          <div class="calm-play-row calm-row-clean${isSelected ? ' selected' : ''}${isAlreadyCast ? ' spent' : ''}"
            data-action="play:select-spell"
            data-spell-name="${_escAttr(sp.name)}"
            data-source-key="${_escAttr(srcKey)}">
            <div class="calm-play-row-main">
              <div class="calm-play-row-top">
                <span class="calm-row-name">${_escHtml(sp.name)}</span>
                ${srcShort ? `<span class="calm-src-tag">${_escHtml(srcShort)}</span>` : ''}
                ${mmTag ? `<span class="calm-meta-tag">${_escHtml(mmTag)}</span>` : ''}
              </div>
              <div class="calm-row-sub">${_escHtml(summary)}</div>
            </div>
            <span class="calm-row-tag">${_escHtml(_shortActionLabel(metaActionText))}</span>
            <button type="button"
              class="calm-cast-btn ${castRoleClass} calm-rollable"
              data-action="play:cast-spell"
              data-spell-name="${_escAttr(sp.name)}"
              data-source-key="${_escAttr(srcKey)}"
              data-instance-id="${_escAttr(sp.instanceId || '')}"
              ${isAlreadyCast ? 'disabled' : ''}>
              ${isAlreadyCast ? 'Cast ✓' : 'Cast'}
            </button>
            <button type="button" class="calm-row-more" data-action="play:row-more" data-more-kind="spell" data-spell-idx="${_escAttr(idxInAll)}" data-spell-name="${_escAttr(sp.name)}" data-source-key="${_escAttr(srcKey)}" title="Spell details">⋯</button>
          </div>
        `;
      }).join('');

      const headHtml = (root.UI && root.UI.Calm && typeof root.UI.Calm.buildLevelHeadHtml === 'function')
        ? root.UI.Calm.buildLevelHeadHtml({
            title: lvlTitle,
            dcText,
            slotPills: slotPills.length > 0 ? slotPills : ['<span class="calm-slot-pill empty">0 Slots</span>']
          })
        : `
          <div class="calm-play-lvl-head">
            <div class="calm-lvl-head-left">
              <span class="calm-lvl-title">${_escHtml(lvlTitle)}</span>
              ${dcText ? `<span class="calm-lvl-dc calm-num">${_escHtml(dcText)}</span>` : ''}
            </div>
            <div class="calm-lvl-slots">${slotPills.length > 0 ? slotPills.join('') : '<span class="calm-slot-pill empty">0 Slots</span>'}</div>
          </div>
        `;

      return `
        <div class="calm-spell-lvl-group">
          ${headHtml}
          <div class="calm-spell-rows">${rowsHtml}</div>
        </div>
      `;
    }).join('');
  }

  function _renderSpellsTabHtml(doc, avail) {
    const cl = _fn('getEffectiveSpellCasterLevel') ? root.getEffectiveSpellCasterLevel(null) : (Number(doc?.spellcasting?.cl || doc?.level) || 1);
    const penBonus = typeof root.getDerivedSpellPenetrationBonus === 'function' ? root.getDerivedSpellPenetrationBonus() : 0;
    const srBonus = cl + penBonus;
    const isDefCast = Boolean(doc?.tactical?.defensiveCastingActive);

    const getSpellModsFn = _fn('getSpellTacticalModifiers');
    const isModActiveFn = _fn('isSpellCockpitModifierActive');
    const spellMods = getSpellModsFn ? (getSpellModsFn() || []) : [];

    // Check active source hint (RAW Prepared vs Spontaneous separation)
    const activeDisc = typeof root.getActiveCombatSpellDiscipline === 'function' ? root.getActiveCombatSpellDiscipline() : 'spontaneous';
    const rawMetaHint = (activeDisc === 'prepared' || activeDisc === 'divine')
      ? 'Prep/Divine: Rods & Sudden only (feats in Prep)'
      : 'Spontaneous: Live Metamagic';

    const roles = [
      { id: 'all', label: 'All' },
      { id: 'offense_spell', label: 'Offense' },
      { id: 'spell_control', label: 'Control' },
      { id: 'spell_support', label: 'Support' }
    ];

    return `
      <div class="calm-spells-pane">
        <div class="calm-spells-toolbar">
          <div class="calm-role-pills" role="group" aria-label="Spell role filter">
            ${roles.map(r => `
              <button type="button" data-action="play:spell-role" data-role="${_escAttr(r.id)}" class="calm-role-pill${_spellRole === r.id ? ' active' : ''}">${_escHtml(r.label)}</button>
            `).join('')}
          </div>
          <div class="calm-spells-toolbar-right">
            <input type="text"
              id="calm-play-spell-search"
              class="calm-spell-search-input"
              data-input-action="play:spell-search"
              value="${_escAttr(_spellSearch)}"
              placeholder="Filter spells..." />
            <span class="calm-cl-badge calm-num">CL ${_escHtml(cl)}</span>
          </div>
        </div>

        <div class="calm-caster-strip">
          <div class="calm-caster-top">
            <button type="button" class="calm-mini-toggle${isDefCast ? ' active' : ''}" data-action="combat:toggle-defensive-casting" title="Concentrate to avoid AoO (DC 15 + Spell Level)">
              🛡️ Def. Cast
            </button>
            <button type="button" class="calm-mini-toggle calm-rollable" data-action="combat:roll-sr-check" title="Roll 1d20 + CL + Spell Penetration to overcome target's Spell Resistance">
              ⚡ vs SR <span class="calm-num">${_escHtml(_fmtSigned(srBonus))}</span>
            </button>
            <span class="calm-raw-meta-note">${_escHtml(rawMetaHint)}</span>
          </div>
          ${spellMods.length > 0 ? `
            <div class="calm-mm-chips">
              ${spellMods.map(mod => {
                const active = isModActiveFn ? isModActiveFn(mod) : false;
                const badge = mod.badge || (mod.slotDiff ? `+${mod.slotDiff} Lv` : (mod.kind === 'rod' ? 'Rod' : 'Meta'));
                return `
                  <button type="button"
                    class="calm-mm-chip${active ? ' active' : ''}${mod.eligible === false ? ' disabled' : ''}"
                    data-action="combat:toggle-spell-cockpit-mod"
                    data-mod-id="${_escAttr(mod.id)}"
                    title="${_escAttr(mod.desc || mod.name)}">
                    <span>${_escHtml(mod.name)}</span>
                    <span class="calm-mm-badge calm-num">${_escHtml(badge)}</span>
                  </button>
                `;
              }).join('')}
            </div>
          ` : ''}
        </div>

        <div id="calm-play-spell-list" class="calm-play-spell-list">
          ${_buildSpellListInnerHtml(doc, avail)}
        </div>
      </div>
    `;
  }

  function _renderManeuversTabHtml(doc, avail) {
    const info = _fn('getInitiatorInfo') ? root.getInitiatorInfo() : { il: 1, maxReadied: 3 };
    const activeStanceName = String(doc?.activeStance || 'None').trim();
    const stances = avail.stances || [];
    const activeStanceObj = stances.find(st => st && String(st.name || '').toLowerCase().trim() === activeStanceName.toLowerCase().trim());
    const stanceDiscKey = activeStanceObj ? String(activeStanceObj.discipline || '').toLowerCase().trim() : '';
    const stanceDiscSlug = DISCIPLINE_CLASS[stanceDiscKey] || 'default';

    const stanceBarHtml = `
      <div class="calm-stance-bar">
        <div class="calm-stance-head">
          <div>
            <div class="calm-sec-label">Active Stance</div>
            <div class="calm-stance-name">${_escHtml(activeStanceObj ? activeStanceObj.name : (activeStanceName !== 'None' ? activeStanceName : 'No Active Stance'))}</div>
          </div>
          ${activeStanceObj ? `<span class="calm-disc-pill">${_escHtml(activeStanceObj.discipline || 'Stance')}</span>` : ''}
        </div>
        ${activeStanceObj?.benefit ? `<div class="calm-stance-benefit">${_escHtml(activeStanceObj.benefit)}</div>` : ''}
        ${stances.length > 0 ? `
          <div class="calm-stance-pills">
            ${stances.map(st => {
              const isCur = st && String(st.name || '').toLowerCase().trim() === activeStanceName.toLowerCase().trim();
              return `
                <button type="button"
                  class="calm-stance-pill${isCur ? ' active' : ''}"
                  data-action="play:select-stance"
                  data-stance-name="${_escAttr(isCur ? 'None' : st.name)}"
                  title="${_escAttr(isCur ? 'Active Stance — click to exit' : (st.benefit || st.name))}">
                  ${_escHtml(st.name)}
                </button>
              `;
            }).join('')}
          </div>
        ` : ''}
      </div>
    `;

    const readied = avail.readiedMans || [];
    const readiedHtml = readied.length === 0
      ? `<div class="calm-empty-note">No maneuvers readied. Manage maneuvers in Prep.</div>`
      : readied.map((m, idx) => {
          if (!m) return '';
          const disc = String(m.discipline || 'Martial');
          const discSlug = DISCIPLINE_CLASS[disc.toLowerCase().trim()] || 'default';
          const expended = Boolean(m.expended);
          const typeLabel = m.type || (/boost/i.test(m.action || m.benefit || '') ? 'Boost' : (/counter/i.test(m.action || m.benefit || '') ? 'Counter' : 'Strike'));
          const blk = (m.effects || []).find(e => e && e.type === 'roll' && (!e.kind || e.kind === 'Damage'));
          const dice = blk?.dice || m.damageDice || '';
          const rawDesc = String(m.shortDescription || m.benefit || m.notes || '').trim();
          const summary = [dice ? `+${dice}` : '', rawDesc ? (rawDesc.length > 160 ? rawDesc.slice(0, 157) + '…' : rawDesc) : '']
            .filter(Boolean).join(' · ') || disc;

          return `
            <div class="calm-play-row calm-row-clean calm-man-row${expended ? ' spent' : ''}">
              <div class="calm-play-row-main" role="button" tabindex="0" data-action="play:maneuver-info" data-idx="${_escAttr(idx)}">
                <div class="calm-play-row-top">
                  <span class="calm-row-name">${_escHtml(m.name)}</span>
                  <span class="calm-src-tag">${_escHtml(disc)}</span>
                  <span class="calm-man-type">${_escHtml(typeLabel)}</span>
                </div>
                <div class="calm-row-sub">${_escHtml(summary)}</div>
              </div>
              <span class="calm-row-tag">${_escHtml(_shortActionLabel(m.action || 'Standard Action'))}</span>
              <button type="button"
                class="calm-cast-btn calm-rollable${expended ? ' recover' : ''}"
                data-action="play:use-maneuver"
                data-idx="${_escAttr(idx)}"
                title="${expended ? 'Recover maneuver (class recovery action, Adaptive Style feat, or 5-min Short Rest)' : 'Execute maneuver'}">
                ${expended ? '↺' : 'Use'}
              </button>
              <button type="button" class="calm-row-more" data-action="play:row-more" data-more-kind="maneuver" data-idx="${_escAttr(idx)}" title="Maneuver details">⋯</button>
            </div>
          `;
        }).join('');

    return `
      <div class="calm-maneuvers-pane">
        ${stanceBarHtml}
        <div class="calm-play-lvl-head">
          <div class="calm-lvl-head-left">
            <span class="calm-lvl-title">Readied Maneuvers</span>
            <span class="calm-lvl-dc calm-num">IL ${_escHtml(info.il || 1)} · ${_escHtml(readied.length)}/${_escHtml(info.maxReadied || 3)}</span>
          </div>
          <div class="calm-man-rec-tools">
            <button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="play:maneuver-short-rest" title="Out of combat: 5-min Short Rest recovers all maneuvers">☕ Short Rest</button>
            <button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="play:recover-maneuvers" title="In-combat manual recovery (Warblade / Swordsage / Adaptive Style feat)">↺</button>
          </div>
        </div>
        <div class="calm-spell-rows">${readiedHtml}</div>
      </div>
    `;
  }

  function _renderItemsTabHtml(doc) {
    const getActivatedFn = _fn('getCharacterActivatedAbilities');
    const getChargesFn = _fn('ensureItemDailyCharges');
    const activated = getActivatedFn ? (getActivatedFn(doc) || []) : [];

    // Daily-charge items (equipped bodySlots + gearPool)
    const dailyItems = [];
    if (doc?.bodySlots) {
      Object.entries(doc.bodySlots).forEach(([slotKey, item]) => {
        if (!item || item.active === false || !getChargesFn) return;
        const dc = getChargesFn(item);
        if (dc) dailyItems.push({ item, slotKey, dc });
      });
    }
    if (Array.isArray(doc?.gearPool)) {
      doc.gearPool.forEach(g => {
        if (!g || !getChargesFn) return;
        const dc = getChargesFn(g);
        if (dc && !dailyItems.some(x => x.item.name === g.name)) {
          dailyItems.push({ item: g, slotKey: null, dc });
        }
      });
    }

    // Standard Consumables (Potions, Scrolls, Wands)
    const consumables = (Array.isArray(doc?.gearPool) ? doc.gearPool : []).filter(g => {
      if (!g || !g.name) return false;
      const isCons = g.category === 'Consumable' || /potion|wand|scroll/i.test(g.name);
      return isCons && !(getChargesFn && getChargesFn(g));
    });

    const activatedHtml = activated.length > 0 ? `
      <div class="calm-items-group">
        <div class="calm-play-lvl-head"><span class="calm-lvl-title">Activated Abilities</span><span class="calm-lvl-dc calm-num">${activated.length}</span></div>
        <div class="calm-spell-rows">
          ${activated.map(ab => {
            const sum = ab.summary || (ab.healing ? `Heal ${ab.healFormula || ''}` : (ab.dmgFormula || 'Class/Race power'));
            return `
              <div class="calm-play-row">
                <span class="calm-info-spacer" aria-hidden="true"></span>
                <div class="calm-play-row-main">
                  <div class="calm-play-row-top">
                    <span class="calm-row-name">${_escHtml(ab.name)}</span>
                    ${ab.usesMax ? `<span class="calm-src-tag calm-num">${_escHtml(ab.usesLeft)}/${_escHtml(ab.usesMax)}</span>` : ''}
                  </div>
                  <div class="calm-row-sub">${_escHtml(sum)}</div>
                </div>
                <span class="calm-row-tag">${_escHtml(_shortActionLabel(ab.action || 'Std'))}</span>
                <button type="button" class="calm-cast-btn" data-action="combat:special-attack-roll" data-ability-key="${_escAttr(ab.key)}" ${ab.isExhausted ? 'disabled' : ''}>${ab.isExhausted ? 'Empty' : 'Use'}</button>
                <span aria-hidden="true"></span>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    ` : '';

    const dailyHtml = dailyItems.length > 0 ? `
      <div class="calm-items-group">
        <div class="calm-play-lvl-head"><span class="calm-lvl-title">Charged Magic Items</span><span class="calm-lvl-dc calm-num">${dailyItems.length}</span></div>
        <div class="calm-spell-rows">
          ${dailyItems.map(({ item, slotKey, dc }) => {
            const rawSum = String(item.shortDescription || item.desc || item.effect || dc.unit || 'Daily charges').trim();
            const sum = rawSum.length > 54 ? rawSum.slice(0, 51) + '…' : rawSum;
            return `
              <div class="calm-play-row">
                <span class="calm-info-spacer" aria-hidden="true"></span>
                <div class="calm-play-row-main">
                  <div class="calm-play-row-top">
                    <span class="calm-row-name">${_escHtml(item.name)}</span>
                    ${slotKey ? `<span class="calm-src-tag">${_escHtml(slotKey)}</span>` : ''}
                  </div>
                  <div class="calm-row-sub">${_escHtml(sum)}</div>
                </div>
                <span class="calm-row-tag calm-num">${_escHtml(dc.current)}/${_escHtml(dc.max)}</span>
                <button type="button" class="calm-cast-btn" data-action="combat:consume-cockpit-daily-item" data-encoded-name="${_escAttr(encodeURIComponent(item.name))}" data-slot-key="${_escAttr(slotKey || '')}" ${dc.current <= 0 ? 'disabled' : ''}>Use</button>
                ${slotKey ? `<button type="button" class="calm-mini-btn" data-action="combat:restore-slot-charge" data-slot-key="${_escAttr(slotKey)}" data-amount="1" ${dc.current >= dc.max ? 'disabled' : ''} title="Restore 1 charge">+</button>` : `<span aria-hidden="true"></span>`}
              </div>
            `;
          }).join('')}
        </div>
      </div>
    ` : '';

    const consHtml = consumables.length > 0 ? `
      <div class="calm-items-group">
        <div class="calm-play-lvl-head"><span class="calm-lvl-title">Consumables</span><span class="calm-lvl-dc calm-num">${consumables.length}</span></div>
        <div class="calm-spell-rows">
          ${consumables.map(item => {
            const plan = (root.RuleEngine && typeof root.RuleEngine.parseConsumablePlan === 'function')
              ? root.RuleEngine.parseConsumablePlan(item, item.effect || item.desc)
              : null;
            const rawSum = String(plan?.badgeText || item.shortDescription || item.desc || item.effect || 'Consumable').trim();
            const sum = rawSum.length > 54 ? rawSum.slice(0, 51) + '…' : rawSum;
            const verb = /potion/i.test(item.name) ? 'Drink' : (/scroll/i.test(item.name) ? 'Read' : 'Use');
            return `
              <div class="calm-play-row">
                <span class="calm-info-spacer" aria-hidden="true"></span>
                <div class="calm-play-row-main">
                  <div class="calm-play-row-top">
                    <span class="calm-row-name">${_escHtml(item.name)}</span>
                  </div>
                  <div class="calm-row-sub">${_escHtml(sum)}</div>
                </div>
                <span class="calm-row-tag calm-num">×${_escHtml(item.qty || 1)}</span>
                <button type="button" class="calm-cast-btn" data-action="combat:consume-cockpit-item" data-encoded-name="${_escAttr(encodeURIComponent(item.name))}" ${(item.qty || 1) <= 0 ? 'disabled' : ''}>${_escHtml(verb)}</button>
                <span aria-hidden="true"></span>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    ` : '';

    const e6Timers = Array.isArray(doc?.combatTimers) ? doc.combatTimers.filter(Boolean) : [];
    const e6Routines = Array.isArray(doc?.spellcasting?.routines) ? doc.spellcasting.routines.filter(Boolean) : [];
    const e6Matrix = (doc?.spellcasting?.matrix && doc.spellcasting.matrix.active) ? doc.spellcasting.matrix : null;
    const e6Contingencies = Array.isArray(doc?.spellcasting?.contingencies)
      ? doc.spellcasting.contingencies.filter(c => c && !c.discharged)
      : [];
    const hasE6 = e6Timers.length > 0 || e6Routines.length > 0 || Boolean(e6Matrix) || e6Contingencies.length > 0;
    let e6Parts = '';
    if (hasE6) {
      const timersFn = _fn('buildE6TimersAndRoutinesHtml');
      const matrixFn = _fn('buildE6SpellMatrixHtml');
      const ctgFn = _fn('buildE6ContingenciesHtml');
      const toolbarFn = _fn('buildE6QuickToolbarHtml');
      if ((e6Timers.length > 0 || e6Routines.length > 0) && timersFn) e6Parts += timersFn(e6Timers, e6Routines);
      if (e6Matrix && matrixFn) e6Parts += matrixFn(e6Matrix);
      if (e6Contingencies.length > 0 && ctgFn) e6Parts += ctgFn(e6Contingencies);
      if (toolbarFn) e6Parts += toolbarFn(e6Matrix);
    }
    const e6Html = e6Parts ? `<div class="calm-e6-wrap space-y-2">${e6Parts}</div>` : '';

    const turnInfo = (root.RuleEngine && typeof root.RuleEngine.getTurnUndeadAndDomainPowers === 'function')
      ? root.RuleEngine.getTurnUndeadAndDomainPowers(doc)
      : { hasTurnUndead: false, activeDomainPowers: [], elementalTurningPools: [] };
    let turningHtml = '';
    if (turnInfo.hasTurnUndead || (turnInfo.elementalTurningPools || []).length > 0) {
      const turnUsed = Math.max(0, Number(doc?.spellcasting?.turnUndeadUsed) || 0);
      const turnMax = turnInfo.maxDailyTurns || 0;
      const turnRem = Math.max(0, turnMax - turnUsed);
      const isRebuke = doc?.spellcasting?.energyChannel === 'negative';
      const domainUses = doc?.spellcasting?.domainPowerUses || {};
      const turnRow = turnInfo.hasTurnUndead ? `
        <div class="calm-play-row">
          <span class="calm-info-spacer" aria-hidden="true"></span>
          <div class="calm-play-row-main">
            <div class="calm-play-row-top">
              <span class="calm-row-name">${isRebuke ? '💀 Rebuke Undead' : '☀️ Turn Undead'}</span>
              <span class="calm-src-tag calm-num">${_escHtml(turnRem)}/${_escHtml(turnMax)}</span>
            </div>
            <div class="calm-row-sub">Check ${_escHtml(turnInfo.turningCheckFormula || '1d20')} · Damage ${_escHtml(turnInfo.turningDamageFormula || '2d6')} HD (Cleric ${_escHtml(turnInfo.effectiveTurningLevel || 1)})</div>
          </div>
          <span class="calm-row-tag">Std</span>
          <button type="button" class="calm-cast-btn calm-rollable" data-action="spells:roll-turn-undead" data-pool-id="undead" ${turnRem <= 0 ? 'disabled' : ''}>${turnRem <= 0 ? 'Empty' : 'Channel'}</button>
          <span aria-hidden="true"></span>
        </div>
      ` : '';
      const elemRows = (turnInfo.elementalTurningPools || []).map(ep => {
        const used = Math.max(0, Number(domainUses[ep.id]) || 0);
        const rem = Math.max(0, (ep.maxUses || 0) - used);
        return `
          <div class="calm-play-row">
            <span class="calm-info-spacer" aria-hidden="true"></span>
            <div class="calm-play-row-main">
              <div class="calm-play-row-top">
                <span class="calm-row-name">${ep.icon || '✨'} ${_escHtml(ep.label || 'Elemental Turning')}</span>
                <span class="calm-src-tag calm-num">${_escHtml(rem)}/${_escHtml(ep.maxUses || 0)}</span>
              </div>
              <div class="calm-row-sub">${_escHtml(ep.domain || 'Domain')} Turning</div>
            </div>
            <span class="calm-row-tag">Std</span>
            <button type="button" class="calm-cast-btn calm-rollable" data-action="spells:roll-turn-undead" data-pool-id="${_escAttr(ep.id)}" ${rem <= 0 ? 'disabled' : ''}>${rem <= 0 ? 'Empty' : 'Channel'}</button>
            <span aria-hidden="true"></span>
          </div>
        `;
      }).join('');
      turningHtml = `
        <div class="calm-items-group">
          <div class="calm-play-lvl-head"><span class="calm-lvl-title">Channeling &amp; Turning</span></div>
          <div class="calm-spell-rows">${turnRow}${elemRows}</div>
        </div>
      `;
    }

    if (!turningHtml && !activatedHtml && !dailyHtml && !consHtml && !e6Html) {
      return `<div class="calm-empty-note">No activated abilities, charged items, or consumables found.</div>`;
    }
    return `<div class="calm-items-pane">${turningHtml}${activatedHtml}${dailyHtml}${consHtml}${e6Html}</div>`;
  }

  function _renderManeuversCardHtml(doc, avail) {
    if (!avail || !avail.hasManeuvers) return '';
    const manList = avail.readiedMans || [];
    const manReady = manList.filter(m => m && !m.expended).length;
    const isCol = Boolean(_collapsed.maneuvers);
    const activeStance = String(doc?.activeStance || 'None').trim();
    const hasStance = Boolean(activeStance && activeStance !== 'None');
    const isFirst = _getFirstVisibleCardId(doc) === 'maneuvers';
    const chev = isFirst ? (isCol ? 'Expand ▾' : 'Collapse ▴') : (isCol ? '▾' : '▴');
    return `
      <section class="calm-stacked-card calm-section-maneuvers" data-card-id="maneuvers">
        <button type="button" class="calm-section-head-btn" data-action="play:toggle-section" data-section="maneuvers" aria-expanded="${isCol ? 'false' : 'true'}">
          <span class="calm-card-title">🥋 Maneuvers</span>
          <span class="calm-drawer-right-meta">
            ${(isCol && hasStance) ? `<span class="calm-collapsed-stance-pill">🥋 ${_escHtml(activeStance)}</span>` : ''}
            <span class="calm-drawer-meta calm-num">${_escHtml(manReady)}/${_escHtml(manList.length)} · ${chev}</span>
          </span>
        </button>
        ${isCol ? '' : `<div class="calm-section-body">${_renderManeuversTabHtml(doc, avail)}</div>`}
      </section>
    `;
  }

  function _renderSpellsCardHtml(doc, avail) {
    if (!avail || !avail.hasSpells) return '';
    let spellTotal = 0;
    let spellRem = 0;
    (avail.sources || []).forEach(src => {
      (src.slots || []).forEach(slot => {
        const d = Number(slot.daily) || 0;
        const u = Number(slot.used) || 0;
        spellTotal += d;
        spellRem += Math.max(0, d - u);
      });
    });
    const spellCount = spellTotal > 0 ? `${spellRem}/${spellTotal}` : avail.allSpells.length;
    const isCol = Boolean(_collapsed.spells);
    const isFirst = _getFirstVisibleCardId(doc) === 'spells';
    const chev = isFirst ? (isCol ? 'Expand ▾' : 'Collapse ▴') : (isCol ? '▾' : '▴');
    return `
      <section class="calm-stacked-card calm-section-spells" data-card-id="spells">
        <button type="button" class="calm-section-head-btn" data-action="play:toggle-section" data-section="spells" aria-expanded="${isCol ? 'false' : 'true'}">
          <span class="calm-card-title">🔮 Spells</span>
          <span class="calm-drawer-meta calm-num">${_escHtml(spellCount)} · ${chev}</span>
        </button>
        ${isCol ? '' : `<div class="calm-section-body">${_renderSpellsTabHtml(doc, avail)}</div>`}
      </section>
    `;
  }

  function _renderItemsCardHtml(doc) {
    const isCol = Boolean(_collapsed.items);
    const isFirst = _getFirstVisibleCardId(doc) === 'items';
    const chev = isFirst ? (isCol ? 'Expand ▾' : 'Collapse ▴') : (isCol ? '▾' : '▴');
    return `
      <section class="calm-stacked-card calm-section-items" data-card-id="items">
        <button type="button" class="calm-section-head-btn" data-action="play:toggle-section" data-section="items" aria-expanded="${isCol ? 'false' : 'true'}">
          <span class="calm-card-title">🧪 Items &amp; Resources</span>
          <span class="calm-drawer-meta calm-num">${chev}</span>
        </button>
        ${isCol ? '' : `<div class="calm-section-body">${_renderItemsTabHtml(doc)}</div>`}
      </section>
    `;
  }

  function _renderSkillsCardHtml(doc) {
    const getSkillFn = _fn('getCombatSkillInfo');
    const getPinsFn = _fn('getPinsForDrawer');
    const coreSkills = ['Concentration', 'Tumble', 'Jump', 'Spot'];
    const coreSet = new Set(['concentration', 'tumble', 'jump', 'spot', 'spot / listen']);
    const pinnedSkills = (getPinsFn ? getPinsFn('combat_skills') : [])
      .filter(p => p && p.name && !coreSet.has(String(p.name).toLowerCase().trim()));
    const totalSkillCount = coreSkills.length + pinnedSkills.length;
    const isCol = Boolean(_collapsed.skills);

    const skillsBodyHtml = `
      <div class="calm-skills-grid">
        ${coreSkills.map(name => {
          const info = getSkillFn ? getSkillFn(name) : { formatted: '+0' };
          const disp = name === 'Spot' ? 'Spot / Listen' : name;
          return `
            <button type="button" class="calm-skill-chip calm-rollable" data-action="combat:skill-roll" data-skill-name="${_escAttr(name)}">
              <span class="calm-skill-name">${_escHtml(disp)}</span>
              <span class="calm-skill-val calm-num">${_escHtml(info.formatted || '+0')}</span>
            </button>
          `;
        }).join('')}
        ${pinnedSkills.map(pin => {
          const info = getSkillFn ? getSkillFn(pin.name) : { formatted: '+0' };
          return `
            <div class="calm-skill-chip pinned calm-rollable" data-action="combat:skill-roll" data-skill-name="${_escAttr(pin.name)}">
              <span class="calm-skill-name">${_escHtml(pin.name)}</span>
              <div class="calm-skill-acts">
                <span class="calm-skill-val calm-num">${_escHtml(info.formatted || '+0')}</span>
                <button type="button" class="calm-skill-unpin" data-action="combat:skill-unpin" data-skill-name="${_escAttr(pin.name)}" title="Unpin skill">×</button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;

    const isFirst = _getFirstVisibleCardId(doc) === 'skills';
    const chev = isFirst ? (isCol ? 'Expand ▾' : 'Collapse ▴') : (isCol ? '▾' : '▴');

    return `
      <section class="calm-stacked-card calm-section-skills" data-card-id="skills">
        <button type="button" class="calm-section-head-btn" data-action="play:toggle-section" data-section="skills" aria-expanded="${isCol ? 'false' : 'true'}">
          <span class="calm-card-title">🎯 Pinned Skills</span>
          <span class="calm-drawer-meta calm-num">${_escHtml(totalSkillCount)} Skills · ${chev}</span>
        </button>
        ${isCol ? '' : `<div class="calm-section-body">${skillsBodyHtml}</div>`}
      </section>
    `;
  }

  // ---------------------------------------------------------------------------
  // Smart Context-Aware Target Cast
  // ---------------------------------------------------------------------------
  function _executeDirectTargetBuffOrHeal(spell, cl, includeSelf, partnerIds, allySlotOnlyLabel) {
    const doc = _getDoc();
    if (!doc || !spell) return;

    const baseLvl = Number(spell.level) || 0;
    const slotSource = spell._spellSource || (typeof root.getSpellSlotSource === 'function' ? root.getSpellSlotSource(spell) : 'spontaneous');
    const isSpontSlot = slotSource === 'spontaneous';
    const rawArmed = Array.isArray(doc?.tactical?.armedMetamagic) ? doc.tactical.armedMetamagic : [];
    const applicableArmed = rawArmed.filter(a => a && (isSpontSlot || a.kind === 'rod' || a.kind === 'sudden'));
    const mm = (root.RuleEngine && typeof root.RuleEngine.resolveMetamagic === 'function')
      ? root.RuleEngine.resolveMetamagic(spell, doc, { armedMetamagic: applicableArmed.length > 0 ? applicableArmed : undefined, isSpontaneous: isSpontSlot, discipline: slotSource })
      : null;

    if (mm && !mm.isValid) {
      if (typeof root.showDiceTopToast === 'function') {
        const msg = mm.invalidReasons.map(r => _escHtml(r)).join(' • ') || 'Invalid metamagic.';
        root.showDiceTopToast({ icon: '⚠️', title: 'Cannot Apply Metamagic', breakdown: msg, total: 'Blocked' });
      }
      return null;
    }

    const finalLvl = mm ? mm.effectiveSlotLevel : baseLvl;
    const castActionText = mm ? mm.castAction : (spell.castingTime || spell.action || 'Standard Action');
    const isQuicken = Boolean(mm && mm.transforms.includes('quicken'));

    let spellStoreIdx = -1;
    if (slotSource === 'prepared') {
      spellStoreIdx = (doc?.spellcasting?.preparedSpells || []).findIndex(s => s && (spell.instanceId ? s.instanceId === spell.instanceId : (s.name === spell.name && Number(s.level) === baseLvl && !s.isCast && !s.cast)));
    } else if (slotSource === 'divine') {
      spellStoreIdx = (doc?.spellcasting?.divineSpells || []).findIndex(s => s && (spell.instanceId ? s.instanceId === spell.instanceId : (s.name === spell.name && Number(s.level) === baseLvl && !s.isCast && !s.cast)));
    } else {
      spellStoreIdx = (doc?.spellcasting?.knownSpells || []).findIndex(s => s && s.name === spell.name && Number(s.level) === baseLvl);
    }

    if (root.CharStore && typeof root.CharStore.dispatch === 'function') {
      root.CharStore.dispatch({
        type: 'spells/castSpell',
        payload: {
          discipline: slotSource,
          index: spellStoreIdx,
          instanceId: spell.instanceId,
          spellId: spell.id,
          spellName: spell.name,
          spellLevel: finalLvl,
          isDomain: Boolean(spell.isDomainSpell),
          useArmedMetamagic: true
        },
        meta: { label: `Cast Spell (${spell.name})` }
      });
      const out = root.CharStore.getLastOutcome();
      if (!out || out.status !== 'spell_cast') {
        if (typeof root.showDiceTopToast === 'function') {
          const msg = (out?.reasons || []).map(r => _escHtml(r)).join(' • ') || `No Level ${finalLvl} spell slot remaining.`;
          root.showDiceTopToast({ icon: '⚠️', title: 'Cannot Cast Spell', breakdown: msg, total: 'Blocked' });
        }
        return null;
      }
    }

    if (typeof root.consumeActionEconomy === 'function') {
      if (isQuicken || /swift/i.test(castActionText)) root.consumeActionEconomy('swift', spell.name);
      else if (/full|1\s*round/i.test(castActionText)) root.consumeActionEconomy('full', spell.name);
      else root.consumeActionEconomy(castActionText || 'standard', spell.name);
    }

    const slotLabel = `Level ${finalLvl} ${slotSource === 'prepared' ? 'Prep.' : (slotSource === 'divine' ? 'Divine' : 'Spont.')} Slot`;
    let offerId = null;
    if (partnerIds.length > 0 && typeof root.sendCampaignBuffOffer === 'function') {
      const sent = root.sendCampaignBuffOffer(spell, partnerIds, { cl });
      if (sent && sent.offer) offerId = sent.offer.offerId;
    }
    if (includeSelf && typeof root.applySpellBuffToCharacter === 'function') {
      const applied = root.applySpellBuffToCharacter(spell, cl, { slotLabel, icon: '✨', silentToast: partnerIds.length > 0 });
      if (applied && offerId) applied._outgoingOfferId = offerId;
    }

    if (partnerIds.length > 0 && typeof root.showDiceTopToast === 'function') {
      const targetNames = partnerIds.map(id => {
        const pt = (_fn('getCampaignPartyTargets') ? root.getCampaignPartyTargets() : []).find(p => p.charId === id);
        return pt ? pt.name : 'Ally';
      });
      const label = (includeSelf ? ['Self'] : []).concat(targetNames).join(', ');
      root.showDiceTopToast({
        icon: '📡',
        title: `${_escHtml(spell.name)} ➔ ${_escHtml(label)}`,
        breakdown: `Cast at CL ${cl} • ${_escHtml(slotLabel)}`,
        total: `-1 Slot`
      });
    } else if (allySlotOnlyLabel && typeof root.showDiceTopToast === 'function') {
      root.showDiceTopToast({
        icon: '🤝',
        title: `${_escHtml(spell.name)} ➔ ${_escHtml(allySlotOnlyLabel)}`,
        breakdown: `Cast at CL ${cl} • ${_escHtml(slotLabel)}`,
        total: '-1 Slot'
      });
    }

    if (typeof root.renderAll === 'function') root.renderAll({ skipRecompute: true });
    else scheduleRender();
    return { mm, finalLvl };
  }

  function _handleSmartSpellCast(anchorEl, spellName, sourceKey, instanceId = '') {
    _closePopover();
    const doc = _getDoc();
    if (!doc) return;

    if (typeof root.selectCombatSpellDirect === 'function') {
      root.selectCombatSpellDirect(spellName, sourceKey || 'spontaneous', instanceId);
    }
    const allSpells = _fn('getAllCharacterCombatSpells') ? root.getAllCharacterCombatSpells() : [];
    const spell = (instanceId && allSpells.find(s => s && s.instanceId === instanceId)) ||
      allSpells.find(s => s && s.name === spellName && (!sourceKey || s._spellSource === sourceKey) && !(s.isCast || s.cast)) ||
      allSpells.find(s => s && s.name === spellName && (!sourceKey || s._spellSource === sourceKey)) ||
      (_fn('getSelectedCombatSpell') ? root.getSelectedCombatSpell() : null);
    if (!spell) return;

    const cl = _fn('getEffectiveSpellCasterLevel') ? root.getEffectiveSpellCasterLevel(spell) : (Number(doc.level) || 1);
    const buffSpec = (root.RuleEngine && typeof root.RuleEngine.resolveSpellBuffSpec === 'function')
      ? root.RuleEngine.resolveSpellBuffSpec(spell, doc, cl)
      : null;
    const effType = _fn('classifySpellOrManeuverEffect') ? root.classifySpellOrManeuverEffect(spell) : '';
    const dmgFormula = _fn('resolveSpellEffectiveFormula') ? root.resolveSpellEffectiveFormula(spell, cl) : '';
    const hasDiceRoll = Boolean(dmgFormula && /\d+d\d+/i.test(dmgFormula));
    const partyTargets = _fn('getCampaignPartyTargets') ? (root.getCampaignPartyTargets() || []) : [];

    // 1. Self-only buffs, energy choice, weapon-target spells, or offensive/damage spells -> instant canonical flow
    if (
      !buffSpec ||
      !buffSpec.isBuffSpell ||
      buffSpec.targetMode === 'self' ||
      buffSpec.targetMode === 'weapon' ||
      (buffSpec.ruleFlags && buffSpec.ruleFlags.energyChoice) ||
      hasDiceRoll
    ) {
      // Single-target heal when allies exist -> quick target picker; otherwise cast directly
      if (effType === 'heal' && partyTargets.length > 0 && hasDiceRoll) {
        _pendingTargetSpell = { spell, cl, buffSpec, effType: 'heal' };
        const html = `
          <div class="calm-target-list">
            <button type="button" class="calm-target-btn" data-action="play:cast-single-target" data-target="self">🛡️ Self (${_escHtml(doc.name || 'Hero')})</button>
            ${partyTargets.slice(0, 6).map(p => `
              <button type="button" class="calm-target-btn" data-action="play:cast-single-target" data-target="ally" data-target-name="${_escAttr(p.name)}">💚 ${_escHtml(p.name)}</button>
            `).join('')}
            <button type="button" class="calm-target-btn" data-action="play:cast-single-target" data-target="ally" data-target-name="Ally">🤝 Other Ally (Roll Heal)</button>
          </div>
        `;
        _showPopover(anchorEl, `💚 Cast ${spell.name} on…`, html);
        return;
      }

      if (typeof root.initiateCombatSpellCast === 'function') root.initiateCombatSpellCast();
      return;
    }

    // 2. Multi-target / Party buff -> checkboxes + All Party
    _pendingTargetSpell = { spell, cl, buffSpec, effType };
    if (buffSpec.targetMode === 'party') {
      _pendingTargetState = {
        includeSelf: true,
        partnerIds: partyTargets.filter(p => !p.isNpc).map(p => p.charId)
      };
      const allIds = partyTargets.map(p => p.charId);
      const isAllChecked = _pendingTargetState.includeSelf && allIds.every(id => _pendingTargetState.partnerIds.includes(id));

      const html = `
        <div class="calm-target-multi">
          <div class="calm-target-sum">${_escHtml(buffSpec.summaryText || 'Party Buff')} · CL ${_escHtml(cl)}${buffSpec.maxTargetsPerCl ? ` · Max ${_escHtml(buffSpec.maxTargetsPerCl)} targets` : ''}</div>
          ${partyTargets.length > 0 ? `
            <label class="calm-target-check all">
              <input type="checkbox" data-change-action="play:toggle-target-all" ${isAllChecked ? 'checked' : ''} />
              <span><strong>All Party</strong> (${partyTargets.length + 1})</span>
            </label>
          ` : ''}
          <label class="calm-target-check">
            <input type="checkbox" data-change-action="play:toggle-target-member" data-member="self" ${_pendingTargetState.includeSelf ? 'checked' : ''} />
            <span>🛡️ Self (${_escHtml(doc.name || 'Hero')})</span>
          </label>
          ${partyTargets.slice(0, 8).map(p => `
            <label class="calm-target-check">
              <input type="checkbox" data-change-action="play:toggle-target-member" data-member="${_escAttr(p.charId)}" ${_pendingTargetState.partnerIds.includes(p.charId) ? 'checked' : ''} />
              <span>${p.online ? '🟢' : '📡'} ${_escHtml(p.name)}</span>
            </label>
          `).join('')}
          <div class="calm-target-footer">
            ${partyTargets.length === 0 ? `<button type="button" class="calm-btn-m" data-action="play:cast-single-target" data-target="ally-slot">🤝 Allies (Slot Only)</button>` : ''}
            <button type="button" class="calm-cast-btn" data-action="play:confirm-target-cast">✨ Confirm Cast</button>
          </div>
        </div>
      `;
      _showPopover(anchorEl, `✨ Target ${spell.name}`, html);
      return;
    }

    // 3. Single-target buff -> 1-click target picker
    const html = `
      <div class="calm-target-list">
        <div class="calm-target-sum">${_escHtml(buffSpec.summaryText || 'Buff')} · ${_escHtml(buffSpec.durationText || '')}</div>
        <button type="button" class="calm-target-btn primary" data-action="play:cast-single-target" data-target="self">🛡️ Self (${_escHtml(doc.name || 'Hero')})</button>
        ${partyTargets.slice(0, 6).map(p => `
          <button type="button" class="calm-target-btn" data-action="play:cast-single-target" data-target="partner" data-member="${_escAttr(p.charId)}" data-target-name="${_escAttr(p.name)}">${p.online ? '🟢' : '📡'} ${_escHtml(p.name)}</button>
        `).join('')}
        <button type="button" class="calm-target-btn" data-action="play:cast-single-target" data-target="ally-slot">🤝 Ally (Slot Only)</button>
      </div>
    `;
    _showPopover(anchorEl, `✨ Cast ${spell.name} on…`, html);
  }

  // ---------------------------------------------------------------------------
  // Render Entry & Granular Card Slots + Per-Character Ordered Grid
  // ---------------------------------------------------------------------------
  function _ensurePlayShell(mount) {
    let turnSlot = document.getElementById('calm-play-turn-slot');
    let drawersSlot = document.getElementById('calm-play-drawers-slot');
    let cardsGrid = document.getElementById('calm-play-cards-grid');
    let offenseSlot = document.getElementById('calm-play-offense-slot');
    let maneuversSlot = document.getElementById('calm-play-maneuvers-slot');
    let spellsSlot = document.getElementById('calm-play-spells-slot');
    let itemsSlot = document.getElementById('calm-play-items-slot');
    let skillsSlot = document.getElementById('calm-play-skills-slot');
    if (turnSlot && drawersSlot && cardsGrid && offenseSlot && maneuversSlot && spellsSlot && itemsSlot && skillsSlot) {
      return { turnSlot, drawersSlot, cardsGrid, offenseSlot, maneuversSlot, spellsSlot, itemsSlot, skillsSlot };
    }
    mount.innerHTML = `
      <div id="calm-play-turn-slot"></div>
      <div id="calm-play-drawers-slot"></div>
      <div id="calm-play-cards-grid" class="calm-play-cards-grid">
        <div id="calm-play-offense-slot" class="calm-card-slot" data-card-id="offense"></div>
        <div id="calm-play-maneuvers-slot" class="calm-card-slot" data-card-id="maneuvers"></div>
        <div id="calm-play-spells-slot" class="calm-card-slot" data-card-id="spells"></div>
        <div id="calm-play-items-slot" class="calm-card-slot" data-card-id="items"></div>
        <div id="calm-play-skills-slot" class="calm-card-slot" data-card-id="skills"></div>
      </div>
    `;
    ['turn', 'drawers', 'offense', 'maneuvers', 'spells', 'items', 'skills'].forEach(s => _dirtySlots.add(s));
    return {
      turnSlot: document.getElementById('calm-play-turn-slot'),
      drawersSlot: document.getElementById('calm-play-drawers-slot'),
      cardsGrid: document.getElementById('calm-play-cards-grid'),
      offenseSlot: document.getElementById('calm-play-offense-slot'),
      maneuversSlot: document.getElementById('calm-play-maneuvers-slot'),
      spellsSlot: document.getElementById('calm-play-spells-slot'),
      itemsSlot: document.getElementById('calm-play-items-slot'),
      skillsSlot: document.getElementById('calm-play-skills-slot')
    };
  }

  function _getVisibleCardIds(doc) {
    const avail = _collectPowersAvailability(doc);
    return ['offense', avail.hasManeuvers ? 'maneuvers' : null, avail.hasSpells ? 'spells' : null, 'items', 'skills'].filter(Boolean);
  }

  function _getFirstVisibleCardId(doc) {
    const cfg = _getCardLayout(doc);
    const vis = new Set(_getVisibleCardIds(doc));
    return cfg.order.find(id => vis.has(id)) || 'offense';
  }

  function _applyCardLayout(doc, slots) {
    if (!slots || !slots.cardsGrid) return;
    const cfg = _getCardLayout(doc);
    const slotById = {
      offense: slots.offenseSlot,
      maneuvers: slots.maneuversSlot,
      spells: slots.spellsSlot,
      items: slots.itemsSlot,
      skills: slots.skillsSlot
    };
    const currentIds = Array.from(slots.cardsGrid.children).map(el => el.getAttribute('data-card-id'));
    const orderDiffers = currentIds.length !== cfg.order.length || cfg.order.some((id, idx) => currentIds[idx] !== id);
    const hiddenSet = new Set(Array.isArray(cfg.hidden) ? cfg.hidden : []);
    cfg.order.forEach((id, idx) => {
      const el = slotById[id];
      if (!el) return;
      const isHalf = cfg.spans[id] === 'half';
      el.classList.toggle('calm-span-half', isHalf);
      el.classList.toggle('calm-span-full', !isHalf);
      el.style.order = String(idx);
      const hasContent = _slotHasContent[id] !== undefined ? _slotHasContent[id] : Boolean(el.firstChild);
      el.hidden = !hasContent || hiddenSet.has(id);
      if (orderDiffers) {
        slots.cardsGrid.appendChild(el);
      }
    });
  }

  function _syncSteppersAndChipsInPlace(curMods, nextMods) {
    const curSteppers = curMods.querySelectorAll('.calm-pa-stepper');
    const nextSteppers = nextMods.querySelectorAll('.calm-pa-stepper');
    if (curSteppers.length !== nextSteppers.length) return false;
    for (let i = 0; i < curSteppers.length; i++) {
      const cs = curSteppers[i];
      const ns = nextSteppers[i];
      const ci = cs.querySelector('.calm-step-input');
      const ni = ns.querySelector('.calm-step-input');
      if (!ci || !ni || ci.getAttribute('data-step-kind') !== ni.getAttribute('data-step-kind')) return false;
      if (cs.className !== ns.className) cs.className = ns.className;
      if (cs.title !== ns.title) cs.title = ns.title;
      if (ci.min !== ni.min) ci.min = ni.min;
      if (ci.max !== ni.max) ci.max = ni.max;
      if (document.activeElement !== ci && ci.value !== ni.value) ci.value = ni.value;
      const cm = cs.querySelector('[data-delta="-1"]');
      const nm = ns.querySelector('[data-delta="-1"]');
      if (cm && nm && cm.disabled !== nm.disabled) cm.disabled = nm.disabled;
      const cp = cs.querySelector('[data-delta="1"]');
      const np = ns.querySelector('[data-delta="1"]');
      if (cp && np && cp.disabled !== np.disabled) cp.disabled = np.disabled;
    }

    const curChips = curMods.querySelectorAll('.calm-mod-chip');
    const nextChips = nextMods.querySelectorAll('.calm-mod-chip');
    if (curChips.length !== nextChips.length) return false;
    for (let i = 0; i < curChips.length; i++) {
      const cc = curChips[i];
      const nc = nextChips[i];
      if ((cc.getAttribute('data-mod-key') || '') !== (nc.getAttribute('data-mod-key') || '')) return false;
      if ((cc.getAttribute('data-mod-id') || '') !== (nc.getAttribute('data-mod-id') || '')) return false;
      if ((cc.getAttribute('data-idx') || '') !== (nc.getAttribute('data-idx') || '')) return false;
      if (cc.className !== nc.className) cc.className = nc.className;
      const cMeta = cc.querySelector('.calm-mod-meta');
      const nMeta = nc.querySelector('.calm-mod-meta');
      if (cMeta && nMeta && cMeta.textContent !== nMeta.textContent) cMeta.textContent = nMeta.textContent;
      const cName = cc.querySelector('.calm-mod-name');
      const nName = nc.querySelector('.calm-mod-name');
      if (cName && nName && cName.textContent !== nName.textContent) cName.textContent = nName.textContent;
    }
    return true;
  }

  function _patchOffenseSlotInPlace(el, str) {
    const curCard = el.querySelector('.calm-section-offense');
    if (!curCard) return false;
    const tpl = document.createElement('template');
    tpl.innerHTML = str;
    const nextCard = tpl.content.querySelector('.calm-section-offense');
    if (!nextCard) return false;
    if (curCard.children.length !== nextCard.children.length) return false;
    for (let i = 0; i < curCard.children.length; i++) {
      const cCls = String(curCard.children[i].className || '').trim().split(/\s+/)[0];
      const nCls = String(nextCard.children[i].className || '').trim().split(/\s+/)[0];
      if (cCls !== nCls) return false;
      if (cCls === 'calm-mods-section') {
        if (!_syncSteppersAndChipsInPlace(curCard.children[i], nextCard.children[i])) return false;
      }
    }
    if (curCard.className !== nextCard.className) curCard.className = nextCard.className;
    for (let i = 0; i < curCard.children.length; i++) {
      const curChild = curCard.children[i];
      const nextChild = nextCard.children[i];
      if (curChild.classList.contains('calm-mods-section')) continue;
      if (curChild.classList.contains('calm-ammo-row')) {
        const curSel = curChild.querySelector('select');
        if (curSel && document.activeElement === curSel) continue;
      }
      if (curChild.className !== nextChild.className) curChild.className = nextChild.className;
      if (curChild.innerHTML !== nextChild.innerHTML) curChild.innerHTML = nextChild.innerHTML;
    }
    return true;
  }

  function _patchPlaySlot(el, slotKey, html) {
    if (!el) return false;
    const str = String(html || '');
    if (_slotHtmlCache[slotKey] === str) return false;
    _slotHtmlCache[slotKey] = str;
    _slotHasContent[slotKey] = str.trim().length > 0;
    if (slotKey === 'offense' && _patchOffenseSlotInPlace(el, str)) {
      return true;
    }
    el.innerHTML = str;
    return true;
  }

  function render(onlySlots) {
    if (typeof document === 'undefined') return;
    const mount = document.getElementById('calm-play-root');
    if (!mount) return;
    if (!_syncOwnership()) {
      mount.innerHTML = '';
      ['turn', 'drawers', 'offense', 'maneuvers', 'spells', 'items', 'skills'].forEach(s => {
        _dirtySlots.add(s);
        delete _slotHtmlCache[s];
        delete _slotHasContent[s];
      });
      _closePopover();
      return;
    }

    const doc = _getDoc();
    if (!doc) return;
    const derived = _getDerived();
    const slots = _ensurePlayShell(mount);

    const targetSet = Array.isArray(onlySlots) && onlySlots.length > 0
      ? new Set(onlySlots)
      : new Set(_dirtySlots);
    if (targetSet.size === 0) {
      ['turn', 'drawers', 'offense', 'maneuvers', 'spells', 'items', 'skills'].forEach(s => targetSet.add(s));
    }

    const needAvail = targetSet.has('maneuvers') || targetSet.has('spells');
    const avail = needAvail ? _collectPowersAvailability(doc) : null;

    if (targetSet.has('turn') && slots.turnSlot) {
      _patchPlaySlot(slots.turnSlot, 'turn', _renderTurnBarHtml(doc, derived));
    }
    if (targetSet.has('drawers') && slots.drawersSlot) {
      _patchPlaySlot(slots.drawersSlot, 'drawers', _renderDrawersHtml(doc, derived));
    }
    if (targetSet.has('offense') && slots.offenseSlot) {
      _patchPlaySlot(slots.offenseSlot, 'offense', _renderOffenseCardHtml(doc, derived));
    }
    if (targetSet.has('maneuvers') && slots.maneuversSlot) {
      _patchPlaySlot(slots.maneuversSlot, 'maneuvers', _renderManeuversCardHtml(doc, avail));
    }
    if (targetSet.has('spells') && slots.spellsSlot) {
      const nextSpellsHtml = _renderSpellsCardHtml(doc, avail);
      if (_slotHtmlCache.spells !== nextSpellsHtml) {
        const activeEl = document.activeElement;
        const preserveSearch = Boolean(activeEl && activeEl.id === 'calm-play-spell-search');
        const selStart = preserveSearch ? activeEl.selectionStart : null;
        const selEnd = preserveSearch ? activeEl.selectionEnd : null;
        _patchPlaySlot(slots.spellsSlot, 'spells', nextSpellsHtml);
        if (preserveSearch) {
          const nextSearch = document.getElementById('calm-play-spell-search');
          if (nextSearch) {
            nextSearch.focus();
            if (selStart !== null && selEnd !== null && typeof nextSearch.setSelectionRange === 'function') {
              nextSearch.setSelectionRange(selStart, selEnd);
            }
          }
        }
      }
    }
    if (targetSet.has('items') && slots.itemsSlot) {
      _patchPlaySlot(slots.itemsSlot, 'items', _renderItemsCardHtml(doc));
    }
    if (targetSet.has('skills') && slots.skillsSlot) {
      _patchPlaySlot(slots.skillsSlot, 'skills', _renderSkillsCardHtml(doc));
    }

    _applyCardLayout(doc, slots);
    targetSet.forEach(s => _dirtySlots.delete(s));
  }

  function scheduleRender(opts) {
    if (opts && Array.isArray(opts.dirty) && opts.dirty.length > 0) {
      opts.dirty.forEach(s => _dirtySlots.add(s));
    } else {
      ['turn', 'drawers', 'offense', 'maneuvers', 'spells', 'items', 'skills'].forEach(s => _dirtySlots.add(s));
    }
    if (_rafId) return;
    const raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (fn => setTimeout(fn, 0));
    _rafId = raf(() => {
      _rafId = 0;
      render();
    });
  }

  function _armUndoBanner(label, expectedUndoCount) {
    if (_undoBanner && _undoBanner.timerId) clearTimeout(_undoBanner.timerId);
    const timerId = setTimeout(() => {
      _undoBanner = null;
      scheduleRender();
    }, 6000);
    _undoBanner = {
      label: label || 'Turn',
      expectedUndoCount,
      expiresAt: Date.now() + 6000,
      timerId
    };
  }

  // ---------------------------------------------------------------------------
  // Delegated Actions (`0` inline events)
  // ---------------------------------------------------------------------------
  function _registerActions() {
    if (!root.Actions || typeof root.Actions.register !== 'function') return;

    root.Actions.register('play:pop-close', () => {
      _closePopover();
    });

    root.Actions.register('play:round-menu', (el, _data, ev) => {
      if (ev) ev.stopPropagation();
      const doc = _getDoc();
      const rNum = Number(doc?.tactical?.round || doc?.encounterRound) || 1;
      const html = `
        <div class="calm-theme-grid">
          <button type="button" class="calm-theme-btn" data-action="play:next-round"><span>⏭️ Next Round</span><span>→</span></button>
          <button type="button" class="calm-theme-btn" data-action="play:end-encounter"><span>🏁 End Encounter (Reset &amp; Recover)</span><span>↺</span></button>
          <button type="button" class="calm-theme-btn" data-action="play:reset-actions"><span>🔄 Reset Actions Only</span><span>Std/Mv</span></button>
          <button type="button" class="calm-theme-btn" data-action="e6:open-timer-modal"><span>⏱️ Add Combat Timer</span><span>E6</span></button>
          <button type="button" class="calm-theme-btn" data-action="hud:short-rest"><span>☕ Short Rest (5 min)</span><span>ToB</span></button>
          <button type="button" class="calm-theme-btn" data-action="hud:long-rest"><span>🌙 Long Rest (8 hr)</span><span>Full</span></button>
        </div>
      `;
      _showPopover(el, `Round ${rNum} Controls`, html);
    });

    root.Actions.register('play:next-round', () => {
      _closePopover();
      const prevUndo = (root.CharStore && typeof root.CharStore.getHistoryCounts === 'function') ? root.CharStore.getHistoryCounts().undo : null;
      if (typeof root.advanceCombatRound === 'function') {
        root.advanceCombatRound();
      } else if (root.CharStore && typeof root.CharStore.dispatch === 'function') {
        root.CharStore.dispatch({ type: 'combat/advanceRound', payload: {}, meta: { label: 'Next Round' } });
      }
      const nextUndo = (root.CharStore && typeof root.CharStore.getHistoryCounts === 'function') ? root.CharStore.getHistoryCounts().undo : null;
      if (nextUndo !== null && prevUndo !== null && nextUndo > prevUndo) {
        _armUndoBanner('Next Round', nextUndo);
      }
      scheduleRender();
    });

    root.Actions.register('play:end-encounter', () => {
      _closePopover();
      const prevUndo = (root.CharStore && typeof root.CharStore.getHistoryCounts === 'function') ? root.CharStore.getHistoryCounts().undo : null;
      if (root.CharStore && typeof root.CharStore.dispatch === 'function') {
        if (!root.CharStore.getDoc() && typeof root.character !== 'undefined') {
          root.CharStore._syncExternalCharacterRef(root.character);
        }
        root.CharStore.dispatch({
          type: 'combat/endEncounter',
          payload: {},
          meta: { label: 'End Encounter', cloudSync: true }
        });
        const out = typeof root.CharStore.getLastOutcome === 'function' ? root.CharStore.getLastOutcome() : null;
        const nextUndo = typeof root.CharStore.getHistoryCounts === 'function' ? root.CharStore.getHistoryCounts().undo : null;
        if (nextUndo !== null && prevUndo !== null && nextUndo > prevUndo) {
          _armUndoBanner('End Encounter', nextUndo);
        }
        if (typeof root.updateActionEconomyUI === 'function') root.updateActionEconomyUI();
        if (typeof root.renderAll === 'function') root.renderAll({ skipRecompute: true });
        if (root.DnDUI && typeof root.DnDUI.notifySheetRoundChange === 'function') {
          root.DnDUI.notifySheetRoundChange('player_end_encounter');
        }
        if (typeof root.showDiceTopToast === 'function') {
          const recCount = Number(out?.recoveredManeuvers) || 0;
          root.showDiceTopToast({
            icon: '🏁',
            title: 'Encounter Ended',
            breakdown: `Round reset to 1 · Actions refreshed${recCount > 0 ? ` · ${recCount} Maneuver(s) recovered` : ''}`,
            total: 'Ready'
          });
        }
      }
      scheduleRender();
    });

    root.Actions.register('play:reset-actions', () => {
      _closePopover();
      if (typeof root.resetActionEconomy === 'function') root.resetActionEconomy();
      scheduleRender({ dirty: ['turn'] });
    });

    root.Actions.register('play:undo-turn', () => {
      if (_undoBanner && _undoBanner.timerId) clearTimeout(_undoBanner.timerId);
      _undoBanner = null;
      if (root.CharStore && typeof root.CharStore.undo === 'function') {
        root.CharStore.undo();
      } else {
        scheduleRender();
      }
      if (typeof root.updateActionEconomyUI === 'function') root.updateActionEconomyUI();
      if (root.DnDUI && typeof root.DnDUI.notifySheetRoundChange === 'function') {
        root.DnDUI.notifySheetRoundChange('player_undo');
      }
    });

    root.Actions.register('play:weapon-mode', (el, data) => {
      if (el && el.disabled) return;
      if (data && data.modeId && typeof root.selectActiveWeaponMode === 'function') {
        root.selectActiveWeaponMode(data.modeId);
        scheduleRender({ dirty: ['offense'] });
      }
    });

    root.Actions.register('play:ranged-ammo-change', (el) => {
      const val = el ? String(el.value || '') : '';
      const legacySel = typeof document !== 'undefined' ? document.getElementById('combat-ranged-arrow-select') : null;
      if (legacySel && val) {
        legacySel.value = val;
      }
      if (root.CharStore && typeof root.CharStore.dispatch === 'function') {
        root.CharStore.dispatch({
          type: 'combat/setAmmoSelection',
          payload: { selectedArrow: val },
          label: 'Select Ammunition',
          meta: { label: 'Select Ammunition', cloudSync: false }
        });
      } else if (typeof root.onRangedArrowChange === 'function') {
        root.onRangedArrowChange();
      }
      scheduleRender({ dirty: ['offense'] });
    });

    root.Actions.register('play:mod-info', (el, data, ev) => {
      if (ev) ev.stopPropagation();
      const cat = (data && data.modCat) || 'melee';
      const id = (data && data.modId) || '';
      const infoFn = _fn('getCombatModifierTooltipData');
      const tip = infoFn ? infoFn(id, cat) : null;
      if (tip) {
        const body = `
          ${tip.tag ? `<div style="margin-bottom:4px;"><strong>${_escHtml(tip.tag)}</strong></div>` : ''}
          <div>${_escHtml(tip.desc || tip.effect || 'Tactical combat modifier.')}</div>
        `;
        _showPopover(el, tip.title || id, body);
      } else {
        _showPopover(el, id, '<div>Tactical combat modifier.</div>');
      }
    });

    root.Actions.register('play:toggle-drawer', (_el, data) => {
      const k = data && data.drawer;
      if (k === 'checks' || k === 'skills' || k === 'companion') {
        _drawers[k] = !_drawers[k];
        _saveDrawerPrefs();
        render(['drawers']);
      }
    });

    root.Actions.register('play:roll-combat-check', (_el, data) => {
      const name = (data && data.checkName) || 'Combat Check';
      const bonus = Number(data && data.checkBonus) || 0;
      if (typeof root.rollSkill3D === 'function') {
        root.rollSkill3D(name, bonus, 'Combat Maneuver Check');
      } else {
        const d20 = Math.floor(Math.random() * 20) + 1;
        if (typeof root.showDiceTopToast === 'function') {
          root.showDiceTopToast({
            icon: '⚔️',
            title: `${_escHtml(name)} Check`,
            breakdown: `1d20(${d20}) ${_fmtSigned(bonus)}`,
            total: String(d20 + bonus)
          });
        }
      }
    });

    root.Actions.register('play:spell-role', (_el, data) => {
      const role = (data && data.role) || 'all';
      _spellRole = role;
      if (role !== 'all') {
        root.currentActiveCombatSpellCategory = role;
      }
      render(['spells']);
    });

    root.Actions.register('play:spell-search', (el) => {
      _spellSearch = el ? String(el.value || '') : '';
      const doc = _getDoc();
      const listEl = typeof document !== 'undefined' ? document.getElementById('calm-play-spell-list') : null;
      if (doc && listEl) {
        listEl.innerHTML = _buildSpellListInnerHtml(doc, _collectPowersAvailability(doc));
      }
    });

    root.Actions.register('play:select-spell', (_el, data) => {
      if (data && data.spellName && typeof root.selectCombatSpellDirect === 'function') {
        root.selectCombatSpellDirect(data.spellName, data.sourceKey || 'spontaneous');
        scheduleRender({ dirty: ['spells'] });
      }
    });

    function _openSpellInfoPopover(el, data, ev) {
      if (ev) ev.stopPropagation();
      const doc = _getDoc();
      const allSpells = _fn('getAllCharacterCombatSpells') ? root.getAllCharacterCombatSpells() : [];
      const spell = (data && data.spellIdx !== undefined && allSpells[Number(data.spellIdx)]) ||
        allSpells.find(s => s && s.name === data?.spellName && (!data?.sourceKey || s._spellSource === data.sourceKey));
      if (!spell) return;

      const cl = _fn('getEffectiveSpellCasterLevel') ? root.getEffectiveSpellCasterLevel(spell) : (Number(doc?.level) || 1);
      const params = _fn('getSpellCriticalParams') ? root.getSpellCriticalParams(spell) : {};
      const dc = _fn('getCombatSpellSaveDc') ? root.getCombatSpellSaveDc(spell, 0) : '';

      let html = '';
      if (root.UI && root.UI.Calm && typeof root.UI.Calm.buildSpellInfoPopoverHtml === 'function') {
        html = root.UI.Calm.buildSpellInfoPopoverHtml(spell, {
          doc,
          cl,
          dc,
          params,
          showCrafterLink: false
        });
      } else {
        const rangeStr = _fn('formatSpellRangeExact') ? root.formatSpellRangeExact(spell.range || params.range || '', cl) : (spell.range || params.range || '');
        const desc = String(spell.description || spell.shortDescription || spell.benefit || spell.summary || 'No description available.');
        const metaRows = [
          spell.level !== undefined ? { label: 'Level', value: String(spell.level) } : null,
          (params.school || spell.school) ? { label: 'School', value: String(params.school || spell.school) } : null,
          (params.action || spell.castingTime) ? { label: 'Casting Time', value: String(params.action || spell.castingTime) } : null,
          rangeStr ? { label: 'Range', value: String(rangeStr) } : null,
          (spell.target || params.target) ? { label: 'Target', value: String(spell.target || params.target) } : null,
          (spell.duration || spell.durationText) ? { label: 'Duration', value: String(spell.duration || spell.durationText) } : null,
          (params.save && params.save !== 'None') ? { label: 'Saving Throw', value: `${params.save}${dc ? ` (DC ${dc})` : ''}` } : null,
          params.sr ? { label: 'Spell Resist.', value: String(params.sr) } : null
        ].filter(Boolean);
        html = `
          <div class="calm-pop-meta-grid">
            ${metaRows.map(r => `<span class="calm-pop-meta-lbl">${_escHtml(r.label)}</span><span class="calm-pop-meta-val">${_escHtml(r.value)}</span>`).join('')}
          </div>
          <div class="calm-pop-desc">${_escHtml(desc)}</div>
        `;
      }
      _showPopover(el, `🔮 ${spell.name}`, html);
    }

    root.Actions.register('play:spell-info', _openSpellInfoPopover);

    root.Actions.register('play:cast-spell', (el, data, ev) => {
      if (ev) ev.stopPropagation();
      if (data && data.spellName) {
        _handleSmartSpellCast(el, data.spellName, data.sourceKey || 'spontaneous', data.instanceId || '');
      }
    });

    root.Actions.register('play:toggle-target-all', (el) => {
      if (!_pendingTargetSpell) return;
      const partyTargets = _fn('getCampaignPartyTargets') ? (root.getCampaignPartyTargets() || []) : [];
      const checked = Boolean(el && el.checked);
      _pendingTargetState.includeSelf = checked;
      _pendingTargetState.partnerIds = checked ? partyTargets.map(p => p.charId) : [];

      const pop = document.getElementById('calm-play-popover');
      if (pop) {
        pop.querySelectorAll('input[data-change-action="play:toggle-target-member"]').forEach(cb => {
          cb.checked = checked;
        });
      }
    });

    root.Actions.register('play:toggle-target-member', (el, data) => {
      const member = data && data.member;
      const checked = Boolean(el && el.checked);
      if (member === 'self') {
        _pendingTargetState.includeSelf = checked;
      } else if (member) {
        if (checked && !_pendingTargetState.partnerIds.includes(member)) {
          _pendingTargetState.partnerIds.push(member);
        } else if (!checked) {
          _pendingTargetState.partnerIds = _pendingTargetState.partnerIds.filter(id => id !== member);
        }
      }
    });

    root.Actions.register('play:confirm-target-cast', () => {
      if (!_pendingTargetSpell) return;
      const { spell, cl, buffSpec } = _pendingTargetSpell;
      let includeSelf = _pendingTargetState.includeSelf;
      let partnerIds = _pendingTargetState.partnerIds.slice();
      const cap = Number(buffSpec?.maxTargetsPerCl) || 0;
      if (cap > 0) {
        const allyBudget = includeSelf ? Math.max(0, cap - 1) : cap;
        partnerIds = partnerIds.slice(0, allyBudget);
      }
      _pendingTargetSpell = null;
      _closePopover();
      if (!includeSelf && partnerIds.length === 0) {
        _executeDirectTargetBuffOrHeal(spell, cl, false, [], 'Allies (Slot Only)');
      } else {
        _executeDirectTargetBuffOrHeal(spell, cl, includeSelf, partnerIds, null);
      }
    });

    root.Actions.register('play:cast-single-target', (_el, data) => {
      if (!_pendingTargetSpell) return;
      const { spell, cl, effType } = _pendingTargetSpell;
      const tgt = data && data.target;
      _pendingTargetSpell = null;
      _closePopover();

      if (effType === 'heal') {
        const allyName = data && data.targetName;
        if (tgt === 'self') {
          if (typeof root.initiateCombatSpellCast === 'function') root.initiateCombatSpellCast();
        } else {
          // Spend spell slot canonically (respecting armed Empower/Maximize on Heal) then roll healing targeting named ally
          const castMeta = _executeDirectTargetBuffOrHeal(spell, cl, false, [], allyName || 'Ally');
          if (!castMeta) return;
          const fFn = _fn('resolveSpellEffectiveFormula');
          let formula = fFn ? fFn(spell, cl) : '';
          const dmgMode = castMeta.mm ? castMeta.mm.damageMode : 'normal';
          if (formula && (dmgMode === 'empower' || dmgMode === 'maximize' || dmgMode === 'maximize_and_empower')) {
            const m = String(formula).match(/^\s*(\d+)d(\d+)(?:\s*([+-])\s*(\d+))?\s*$/i);
            if (m) {
              const cnt = parseInt(m[1], 10) || 1;
              const sides = parseInt(m[2], 10) || 8;
              const statB = m[4] ? (m[3] === '-' ? -parseInt(m[4], 10) : parseInt(m[4], 10)) : 0;
              let raw = 0;
              const rolls = [];
              const forceMax = dmgMode === 'maximize';
              for (let i = 0; i < cnt; i++) {
                const r = forceMax ? sides : (Math.floor(Math.random() * sides) + 1);
                rolls.push(r);
                raw += r;
              }
              let total = raw + statB;
              if (dmgMode === 'maximize_and_empower') total = (cnt * sides + statB) + Math.floor((raw + statB) * 0.5);
              else if (dmgMode === 'empower') total = Math.floor((raw + statB) * 1.5);
              else if (dmgMode === 'maximize') total = cnt * sides + statB;
              if (typeof root.showDiceTopToast === 'function') {
                root.showDiceTopToast({
                  icon: '💚',
                  title: `${_escHtml(spell.name)} ➔ ${_escHtml(allyName || 'Ally')}`,
                  breakdown: `${_escHtml(dmgMode.toUpperCase())} ${formula} [${rolls.join('+')}]${statB ? _fmtSigned(statB) : ''} = ${total} HP healed`,
                  total: `+${total} HP`
                });
              }
              return;
            }
          }
          if (formula && typeof root.rollSpellOrManeuverFormula === 'function') {
            root.rollSpellOrManeuverFormula(formula, `${spell.name} ➔ ${allyName || 'Ally'}`, spell);
          }
        }
        return;
      }

      if (tgt === 'self') {
        _executeDirectTargetBuffOrHeal(spell, cl, true, [], null);
      } else if (tgt === 'partner' && data?.member) {
        _executeDirectTargetBuffOrHeal(spell, cl, false, [data.member], null);
      } else {
        _executeDirectTargetBuffOrHeal(spell, cl, false, [], (data && data.targetName) || 'Ally');
      }
    });

    root.Actions.register('play:select-stance', (_el, data) => {
      if (data && data.stanceName !== undefined && typeof root.selectStanceDirectly === 'function') {
        root.selectStanceDirectly(escape(data.stanceName));
        scheduleRender({ dirty: ['turn', 'offense', 'maneuvers'] });
      }
    });

    root.Actions.register('play:use-maneuver', (_el, data) => {
      const idx = Number(data && data.idx);
      if (!Number.isNaN(idx) && typeof root.useOrRecoverManeuver === 'function') {
        root.useOrRecoverManeuver(idx);
        scheduleRender({ dirty: ['turn', 'drawers', 'maneuvers'] });
      }
    });

    root.Actions.register('play:recover-maneuvers', () => {
      if (typeof root.recoverAllManeuvers === 'function') {
        root.recoverAllManeuvers();
        scheduleRender({ dirty: ['turn', 'drawers', 'maneuvers'] });
      }
    });

    root.Actions.register('play:maneuver-short-rest', () => {
      if (typeof root.executeShortRest === 'function') {
        root.executeShortRest(5);
      } else if (typeof root.performRest === 'function') {
        root.performRest();
      }
      scheduleRender({ dirty: ['turn', 'drawers', 'maneuvers'] });
    });

    function _openManeuverInfoPopover(el, data, ev) {
      if (ev) ev.stopPropagation();
      const doc = _getDoc();
      const m = doc?.tomeOfBattle?.readiedManeuvers?.[Number(data && data.idx)];
      if (!m) return;
      const metaRows = [
        m.discipline ? { label: 'Discipline', value: String(m.discipline) } : null,
        m.level ? { label: 'Level', value: String(m.level) } : null,
        m.type ? { label: 'Type', value: String(m.type) } : null,
        m.action ? { label: 'Action', value: String(m.action) } : null
      ].filter(Boolean);
      const body = `
        <div class="calm-pop-meta-grid">
          ${metaRows.map(r => `<span class="calm-pop-meta-lbl">${_escHtml(r.label)}</span><span class="calm-pop-meta-val">${_escHtml(r.value)}</span>`).join('')}
        </div>
        <div class="calm-pop-desc">${_escHtml(m.benefit || m.description || m.notes || 'Martial maneuver.')}</div>
      `;
      _showPopover(el, `🥋 ${m.name}`, body);
    }

    root.Actions.register('play:maneuver-info', _openManeuverInfoPopover);

    root.Actions.register('play:weapon-info', (el, data) => {
      const doc = _getDoc();
      if (!doc) return;
      const hand = String((data && data.hand) || 'main');
      const rawName = String((data && data.weaponName) || '').trim();
      const slotKey = hand === 'off' ? 'offHand' : 'mainHand';
      const slotEntry = doc.bodySlots?.[slotKey] && doc.bodySlots[slotKey].name !== '-' ? doc.bodySlots[slotKey] : null;
      const wepArrEntry = (Array.isArray(doc.weapons) ? doc.weapons : []).find(w => w && w.name === rawName) || null;
      const dbEntry = (root.UI && root.UI.Calm && typeof root.UI.Calm.hydrateEntry === 'function')
        ? root.UI.Calm.hydrateEntry(slotEntry || wepArrEntry || { name: rawName }, doc, 'Item')
        : (slotEntry || wepArrEntry || { name: rawName });
      const raw = Object.assign({}, dbEntry, wepArrEntry || {}, slotEntry || {});
      const isShield = Boolean(root.RuleEngine && typeof root.RuleEngine.isPureShieldItem === 'function' && root.RuleEngine.isPureShieldItem(raw, raw.name || rawName));

      const enh = Number(raw.enhancementBonus ?? raw.weapon?.enhancementBonus ?? raw.armor?.enhancementBonus ?? 0) || 0;
      const rawMat = String(raw.material || '').trim();
      const matEntry = rawMat && root.SrdCompendium && typeof root.SrdCompendium.getById === 'function'
        ? root.SrdCompendium.getById(rawMat)
        : null;
      const matLabel = matEntry?.name
        || (rawMat ? rawMat.replace(/^mat[-_]/i, '').replace(/[-_]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) : '');

      const metaRows = [
        { label: 'Slot / Hand', value: hand === 'off' ? (isShield ? 'Off-Hand (Shield)' : 'Off-Hand') : 'Main Hand' }
      ];
      const dmg = raw.damage || raw.dice || raw.weapon?.damageDice;
      if (dmg) {
        const cMin = Number(raw.critRange || raw.critMin || raw.weapon?.effectiveCritRange || raw.weapon?.baseCritRange) || 20;
        const cMult = Number(raw.critMult || raw.weapon?.critMultiplier) || 2;
        const critStr = cMin < 20 ? `${cMin}-20/×${cMult}` : `20/×${cMult}`;
        const dType = raw.dmgType || raw.weapon?.dmgType || '';
        metaRows.push({ label: 'Damage / Crit', value: `${dmg}${dType ? ' ' + dType : ''} (${critStr})` });
      }
      const shAc = raw.acBonus ?? raw.armor?.armorBonus;
      if (shAc !== undefined && shAc !== null && Number(shAc) !== 0) {
        metaRows.push({ label: 'Shield AC', value: `+${Number(shAc)}${raw.checkPenalty ? ` · ACP ${raw.checkPenalty}` : ''}` });
      }
      if (enh > 0 || matLabel) {
        metaRows.push({ label: 'Craft / Material', value: [enh > 0 ? `+${enh}` : '', matLabel].filter(Boolean).join(' · ') });
      }

      const sumRes = (root.UI && root.UI.Calm && typeof root.UI.Calm.summarizeBlocks === 'function')
        ? root.UI.Calm.summarizeBlocks(raw, { doc, kind: 'Item' })
        : null;
      const chips = (sumRes && Array.isArray(sumRes.fullChips) && sumRes.fullChips.length > 0)
        ? `<div class="calm-pop-blocks">${sumRes.fullChips.slice(0, 6).map(c => `<span class="calm-pop-block-chip">${_escHtml(c)}</span>`).join('')}</div>`
        : '';
      const desc = String(raw.text || raw.description || raw.desc || raw.benefit || raw.shortDescription || '').trim();
      const body = `
        <div class="calm-pop-meta-grid">
          ${metaRows.map(r => `<span class="calm-pop-meta-lbl">${_escHtml(r.label)}</span><span class="calm-pop-meta-val">${_escHtml(r.value)}</span>`).join('')}
        </div>
        ${chips}
        ${desc ? `<div class="calm-pop-desc">${_escHtml(desc)}</div>` : ''}
      `;
      _showPopover(el, `${isShield ? '🛡️' : '⚔️'} ${raw.name || rawName || 'Weapon'}`, body, '', 330, 'weapon');
    });

    root.Actions.register('play:row-more', (el, data, ev) => {
      if (data && data.moreKind === 'maneuver') {
        _openManeuverInfoPopover(el, data, ev);
      } else {
        _openSpellInfoPopover(el, data, ev);
      }
    });

    root.Actions.register('play:toggle-section', (_el, data) => {
      const sec = data && data.section;
      if (sec === 'offense' || sec === 'maneuvers' || sec === 'spells' || sec === 'items' || sec === 'skills') {
        _collapsed[sec] = !_collapsed[sec];
        _saveCollapsedPrefs();
        render([sec]);
      }
    });

    function _renderLayoutPopoverHtml(doc) {
      const cfg = _getCardLayout(doc);
      const visibleSet = new Set(_getVisibleCardIds(doc));
      const visibleOrder = cfg.order.filter(id => visibleSet.has(id));
      if (root.UI && root.UI.Calm && root.UI.Calm.Layout && typeof root.UI.Calm.Layout.buildPopoverHtml === 'function') {
        return root.UI.Calm.Layout.buildPopoverHtml({
          prefix: 'play',
          visibleOrder,
          spans: cfg.spans,
          hidden: cfg.hidden,
          allowHide: true,
          cardMeta: CARD_META
        });
      }
      return `
        <div class="calm-layout-list">
          ${visibleOrder.map((id, idx) => {
            const meta = CARD_META[id] || { icon: '▫️', label: id };
            const span = cfg.spans[id] === 'half' ? 'half' : 'full';
            return `
              <div class="calm-layout-row" draggable="true" data-layout-card-id="${_escAttr(id)}">
                <span class="calm-layout-handle" aria-hidden="true" title="Drag to reorder">⋮⋮</span>
                <span class="calm-layout-label">${meta.icon} ${_escHtml(meta.label)}</span>
                <div class="calm-layout-move-group">
                  <button type="button" class="calm-layout-move-btn" data-action="play:layout-move" data-card-id="${_escAttr(id)}" data-dir="-1" ${idx === 0 ? 'disabled' : ''} title="Move up">↑</button>
                  <button type="button" class="calm-layout-move-btn" data-action="play:layout-move" data-card-id="${_escAttr(id)}" data-dir="1" ${idx === visibleOrder.length - 1 ? 'disabled' : ''} title="Move down">↓</button>
                </div>
                <div class="calm-layout-span-seg" role="group" aria-label="${_escAttr(meta.label)} width">
                  <button type="button" class="calm-layout-span-btn${span === 'full' ? ' active' : ''}" data-action="play:layout-span" data-card-id="${_escAttr(id)}" data-span="full">Full</button>
                  <button type="button" class="calm-layout-span-btn${span === 'half' ? ' active' : ''}" data-action="play:layout-span" data-card-id="${_escAttr(id)}" data-span="half">Half</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
        <div class="calm-layout-footer">
          <button type="button" class="calm-tool-btn" data-action="play:layout-reset">↺ Reset Default</button>
        </div>
      `;
    }

    function _refreshOpenLayoutPopover(doc, anchorEl) {
      const anchor = anchorEl || _layoutPopoverAnchor || document.querySelector('[data-action="play:layout-menu"]');
      if (!anchor) return;
      _layoutPopoverAnchor = anchor;
      _showPopover(anchor, '⚙️ Play Layout', _renderLayoutPopoverHtml(doc), '', 340, 'layout');
    }

    root.Actions.register('play:layout-menu', (el) => {
      if (_playPopover && _playPopover.isOpenKind('layout')) { _closePopover(); return; }
      const doc = _getDoc();
      if (!doc) return;
      _refreshOpenLayoutPopover(doc, el);
    });

    root.Actions.register('play:layout-move', (_el, data) => {
      const doc = _getDoc();
      const cardId = data && data.cardId;
      const dir = Number(data && data.dir) || 0;
      if (!doc || !cardId || !dir) return;
      const cfg = _getCardLayout(doc);
      const visible = _getVisibleCardIds(doc);
      const visOrder = cfg.order.filter(id => visible.includes(id));
      const pos = visOrder.indexOf(cardId);
      const nextPos = pos + (dir < 0 ? -1 : 1);
      if (pos < 0 || nextPos < 0 || nextPos >= visOrder.length) return;
      const swapId = visOrder[nextPos];
      const iA = cfg.order.indexOf(cardId);
      const iB = cfg.order.indexOf(swapId);
      if (iA < 0 || iB < 0) return;
      const tmp = cfg.order[iA];
      cfg.order[iA] = cfg.order[iB];
      cfg.order[iB] = tmp;
      _saveCardLayout(doc, cfg);
      const mount = document.getElementById('calm-play-root');
      if (mount) _applyCardLayout(doc, _ensurePlayShell(mount));
      _refreshOpenLayoutPopover(doc, null);
    });

    root.Actions.register('play:layout-span', (_el, data) => {
      const doc = _getDoc();
      const cardId = data && data.cardId;
      const span = (data && data.span) === 'half' ? 'half' : 'full';
      if (!doc || !DEFAULT_CARD_ORDER.includes(cardId)) return;
      const cfg = _getCardLayout(doc);
      cfg.spans[cardId] = span;
      _saveCardLayout(doc, cfg);
      const mount = document.getElementById('calm-play-root');
      if (mount) _applyCardLayout(doc, _ensurePlayShell(mount));
      _refreshOpenLayoutPopover(doc, null);
    });

    root.Actions.register('play:layout-toggle', (_el, data) => {
      const doc = _getDoc();
      const cardId = data && data.cardId;
      if (!doc || !DEFAULT_CARD_ORDER.includes(cardId)) return;
      const cfg = _getCardLayout(doc);
      const hid = new Set(Array.isArray(cfg.hidden) ? cfg.hidden : []);
      if (hid.has(cardId)) hid.delete(cardId);
      else hid.add(cardId);
      cfg.hidden = Array.from(hid);
      _saveCardLayout(doc, cfg);
      const mount = document.getElementById('calm-play-root');
      if (mount) _applyCardLayout(doc, _ensurePlayShell(mount));
      _refreshOpenLayoutPopover(doc, null);
    });

    root.Actions.register('play:layout-reset', () => {
      const doc = _getDoc();
      if (!doc) return;
      _saveCardLayout(doc, _normalizeCardLayout(null));
      const mount = document.getElementById('calm-play-root');
      if (mount) _applyCardLayout(doc, _ensurePlayShell(mount));
      _refreshOpenLayoutPopover(doc, null);
    });

    root.Actions.register('play:check-spark', (el, data, ev) => {
      if (ev) ev.stopPropagation();
      const name = (data && data.checkName) || 'Situational Bonus';
      const txt = (data && data.sparkText) || 'Situational modifier active under matching conditions.';
      _showPopover(el, `✦ ${name}`, `<div class="calm-spark-pop-text">${_escHtml(txt)}</div>`, 'spark');
    });
  }

  // ---------------------------------------------------------------------------
  // Lifecycle & Subscriptions
  // ---------------------------------------------------------------------------
  function _init() {
    if (_booted) return;
    _booted = true;

    _syncOwnership();
    _registerActions();

    if (root.Sheet && root.Sheet.regions) {
      root.Sheet.regions.register('calm.play', {
        slices: ['combat', 'spells', 'maneuvers', 'effects', 'hp', 'abilities', 'defense', 'saves', 'inventory', 'skills', '*'],
        render: (payload) => {
          const sl = Array.isArray(payload && payload.slices) ? payload.slices : ['*'];
          if (sl.includes('*')) {
            scheduleRender();
            return;
          }
          const dirty = new Set();
          if (sl.some(s => s === 'combat' || s === 'hp' || s === 'effects')) dirty.add('turn');
          if (sl.some(s => s === 'combat' || s === 'defense' || s === 'saves' || s === 'abilities' || s === 'effects' || s === 'inventory')) {
            dirty.add('offense');
            dirty.add('drawers');
          }
          if (sl.some(s => s === 'maneuvers' || s === 'abilities' || s === 'effects')) dirty.add('maneuvers');
          if (sl.some(s => s === 'spells' || s === 'abilities' || s === 'effects')) dirty.add('spells');
          if (sl.some(s => s === 'inventory' || s === 'abilities' || s === 'effects')) dirty.add('items');
          if (sl.some(s => s === 'skills' || s === 'abilities' || s === 'effects' || s === 'inventory')) dirty.add('skills');
          scheduleRender({ dirty: dirty.size > 0 ? Array.from(dirty) : undefined });
        }
      });
    }

    if (typeof document !== 'undefined') {
      // Delegate layout drag-and-drop on document so lazily created body-portal popover works reliably (M5).
      document.addEventListener('dragstart', (ev) => {
        const row = ev.target && ev.target.closest ? ev.target.closest('#calm-play-popover .calm-layout-row[data-layout-card-id]') : null;
        if (!row) return;
        _dragLayoutCardId = row.getAttribute('data-layout-card-id');
        row.classList.add('dragging');
        if (ev.dataTransfer) {
          ev.dataTransfer.effectAllowed = 'move';
          ev.dataTransfer.setData('text/plain', _dragLayoutCardId || '');
        }
      });
      document.addEventListener('dragend', () => {
        if (!_dragLayoutCardId) return;
        _dragLayoutCardId = null;
        document.querySelectorAll('#calm-play-popover .calm-layout-row').forEach(r => r.classList.remove('dragging', 'drag-over'));
      });
      document.addEventListener('dragover', (ev) => {
        if (!_dragLayoutCardId) return;
        const row = ev.target && ev.target.closest ? ev.target.closest('#calm-play-popover .calm-layout-row[data-layout-card-id]') : null;
        if (!row) return;
        ev.preventDefault();
        if (ev.dataTransfer) ev.dataTransfer.dropEffect = 'move';
        document.querySelectorAll('#calm-play-popover .calm-layout-row.drag-over').forEach(r => { if (r !== row) r.classList.remove('drag-over'); });
        row.classList.add('drag-over');
      });
      document.addEventListener('dragleave', (ev) => {
        const row = ev.target && ev.target.closest ? ev.target.closest('#calm-play-popover .calm-layout-row[data-layout-card-id]') : null;
        if (row) row.classList.remove('drag-over');
      });
      document.addEventListener('drop', (ev) => {
        const row = ev.target && ev.target.closest ? ev.target.closest('#calm-play-popover .calm-layout-row[data-layout-card-id]') : null;
        const targetId = row ? row.getAttribute('data-layout-card-id') : null;
        if (!row || !targetId || !_dragLayoutCardId || targetId === _dragLayoutCardId) return;
        ev.preventDefault();
        const doc = _getDoc();
        if (!doc) return;
        const cfg = _getCardLayout(doc);
        const fromIdx = cfg.order.indexOf(_dragLayoutCardId);
        const toIdx = cfg.order.indexOf(targetId);
        if (fromIdx >= 0 && toIdx >= 0) {
          const [moved] = cfg.order.splice(fromIdx, 1);
          cfg.order.splice(toIdx, 0, moved);
          _saveCardLayout(doc, cfg);
          const mount = document.getElementById('calm-play-root');
          if (mount) _applyCardLayout(doc, _ensurePlayShell(mount));
          _dragLayoutCardId = null;
          const anchor = _layoutPopoverAnchor || document.querySelector('[data-action="play:layout-menu"]');
          if (anchor) _showPopover(anchor, '⚙️ Play Layout', _renderLayoutPopoverHtml(doc), '', 340, 'layout');
        }
      });

      document.addEventListener('keydown', (ev) => {
        if ((ev.key === 'Enter' || ev.key === ' ') && ev.target && ev.target.matches('[role="button"].calm-check-chip, [role="button"].calm-sec-atk-btn')) {
          ev.preventDefault();
          ev.target.click();
        }
      });

      const _applyStepInputValue = (kind, rawVal) => {
        if (!root.CharStore || typeof root.CharStore.dispatch !== 'function') return;
        const parsed = parseInt(rawVal, 10);
        const val = Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
        const type = kind === 'combatExpertise' ? 'combat/adjustCombatExpertise' : 'combat/adjustPowerAttack';
        root.CharStore.dispatch({
          type,
          payload: { value: val },
          meta: { label: `Set ${kind} (${val})`, cloudSync: false, debouncePersist: true }
        });
        scheduleRender({ dirty: ['offense'] });
      };

      document.addEventListener('change', (ev) => {
        const inp = ev.target && ev.target.closest ? ev.target.closest('#calm-play-root .calm-step-input') : null;
        if (!inp) return;
        _applyStepInputValue(inp.getAttribute('data-step-kind'), inp.value);
      });

      document.addEventListener('wheel', (ev) => {
        const inp = ev.target && ev.target.closest ? ev.target.closest('#calm-play-root .calm-step-input') : null;
        if (!inp) return;
        ev.preventDefault();
        const minV = Number(inp.min) || 0;
        const maxV = inp.max !== '' ? Number(inp.max) : 99;
        const cur = parseInt(inp.value, 10);
        const step = ev.deltaY < 0 ? 1 : -1;
        const next = Math.max(minV, Math.min(Number.isFinite(maxV) ? maxV : 99, (Number.isFinite(cur) ? cur : 0) + step));
        if (next === cur) return;
        inp.value = String(next);
        _applyStepInputValue(inp.getAttribute('data-step-kind'), next);
      }, { passive: false });
    }

    if (typeof window !== 'undefined') {
      window.addEventListener('resize', scheduleRender);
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

  const playApi = {
    render,
    scheduleRender,
    armUndo: _armUndoBanner,
    syncOwnership: _syncOwnership,
    _collectCombatChecks
  };

  if (root && root.Sheet) {
    root.Sheet.play = playApi;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = playApi;
  }
})(typeof window !== 'undefined' ? window : globalThis);
