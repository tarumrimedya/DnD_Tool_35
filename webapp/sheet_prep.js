/**
 * ============================================================================
 * Joyful-Fermi D&D 3.5e — Calm Prep Lens (`sheet_prep.js`, Phase 3 Unified)
 * Owns `#tab-spells` on Calm Desktop (`>= 1024px`) via `Sheet.regions.claim('spells', 'sheet_prep')`.
 *
 * Architecture:
 *  - Mirrors Play's stacked modular card grid + top Command Bar (`Rest ▾` · Search & E6 Pills · `☀️ Run Routine` + `⚙️ Layout`).
 *  - Uses `UI.Calm` (`buildLevelHeadHtml`, `buildSpellRowHtml`, `summarizeBlocks`, `buildSpellInfoPopoverHtml`, `Layout`) for 100% Play ↔ Prep parity.
 *  - ZERO `window.<name> =` assignments (exposes `Sheet.prep` only).
 *  - ZERO inline `on*=` attributes (`Actions.register` delegation only).
 *  - ZERO `U+1F3B2` die emoji (uses thematic icons / SVG helpers).
 *  - Escapes all dynamic HTML & attribute interpolations at sink.
 * ============================================================================
 */
(function (root) {
  'use strict';

  const STORAGE_PREP_LAYOUT_KEY = 'dnd35_calm_prep_layout_v1';
  const STORAGE_PREP_COLLAPSED_KEY = 'dnd35_calm_prep_collapsed_v1';

  const DISC_META = [
    { key: 'spontaneous', icon: '🔮', label: 'Spontaneous Spells', short: 'Spontaneous', tone: 'violet' },
    { key: 'prepared',    icon: '📖', label: 'Prepared Spells',    short: 'Prepared',    tone: 'violet' },
    { key: 'divine',      icon: '✨', label: 'Divine Spells',      short: 'Divine',      tone: 'emerald' },
    { key: 'martial',     icon: '⚔️', label: 'Martial Maneuvers & Stances', short: 'Martial', tone: 'crimson' },
    { key: 'psionics',    icon: '🧠', label: 'Psionics',           short: 'Psionics',    tone: 'cyan' },
    { key: 'incarnum',    icon: '💠', label: 'Incarnum',           short: 'Incarnum',    tone: 'emerald' },
    { key: 'pact',        icon: '🕯️', label: 'Pact Magic',         short: 'Pact Magic',  tone: 'violet' },
    { key: 'shadow',      icon: '🌑', label: 'Shadow Magic',       short: 'Shadow',      tone: 'violet' },
    { key: 'truenaming',  icon: '📜', label: 'Truenaming',         short: 'Truenaming',  tone: 'cyan' },
    { key: 'atWill',      icon: '🌀', label: 'At-Will SLAs & Invocations', short: 'At-Will SLAs', tone: 'violet' }
  ];
  const DEFAULT_PREP_ORDER = DISC_META.map(m => m.key);
  const CARD_META = {};
  DISC_META.forEach(m => { CARD_META[m.key] = m; });

  const CHAKRA_SLOTS = [
    'None', 'Crown', 'Feet', 'Hands', 'Arms', 'Brow', 'Shoulders', 'Throat', 'Waist', 'Heart', 'Soul', 'Totem'
  ];

  const _dirtyCards = new Set(['command', ...DEFAULT_PREP_ORDER]);
  let _rafId = 0;
  let _layoutPopoverAnchor = null;

  const _state = {
    charSig: '',
    search: '',
    spellbookSearch: '',
    preparedPane: 'prepared', // 'prepared' | 'spellbook' (narrow/Half mode)
    maneuverType: 'all',
    showKnownManeuvers: false,
    collapsed: {}
  };

  try {
    if (typeof localStorage !== 'undefined') {
      const savedCol = localStorage.getItem(STORAGE_PREP_COLLAPSED_KEY);
      if (savedCol) {
        const parsed = JSON.parse(savedCol);
        if (parsed && typeof parsed === 'object') Object.assign(_state.collapsed, parsed);
      }
    }
  } catch (err) {
    if (typeof root.reportError === 'function') root.reportError('sheet_prep:loadCollapsed', err);
  }

  function _saveCollapsed() {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_PREP_COLLAPSED_KEY, JSON.stringify(_state.collapsed));
      }
    } catch (err) {
      if (typeof root.reportError === 'function') root.reportError('sheet_prep:saveCollapsed', err);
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

  function _isPrepLensActive() {
    if (typeof document === 'undefined' || !document.documentElement) return false;
    return document.documentElement.dataset.calmLens === 'prep';
  }

  function _syncOwnership() {
    if (!root.Sheet || !root.Sheet.regions) return false;
    const isCalm = _isCalmDesktop();
    const wasOwned = root.Sheet.regions.owns('spells');
    if (isCalm) {
      root.Sheet.regions.claim('spells', 'sheet_prep');
      if (typeof document !== 'undefined' && document.documentElement) {
        document.documentElement.dataset.calmSpellsOwned = '1';
      }
    } else {
      root.Sheet.regions.release('spells', 'sheet_prep');
      if (typeof document !== 'undefined' && document.documentElement) {
        delete document.documentElement.dataset.calmSpellsOwned;
      }
      if (wasOwned) {
        const mount = typeof document !== 'undefined' ? document.getElementById('calm-prep-root') : null;
        if (mount) mount.innerHTML = '';
        _dirtyCards.add('command');
        DEFAULT_PREP_ORDER.forEach(id => _dirtyCards.add(id));
        _closePopover();
        const autoSel = _fn('autoSelectMagicDisciplineTab');
        const doc = _getDoc();
        if (autoSel && doc) {
          try { autoSel(doc); } catch (err) {
            if (typeof root.reportError === 'function') root.reportError('sheet_prep:releaseSync', err);
          }
        }
      }
    }
    return isCalm;
  }

  function _getCharSignature(doc) {
    if (!doc) return '';
    const progLen = Array.isArray(doc.levelProgression) ? doc.levelProgression.length : 0;
    return `${doc.id || ''}|${doc.name || ''}|${doc.classes || ''}|${progLen}`;
  }

  function _getCardLayout(doc) {
    if (root.UI && root.UI.Calm && root.UI.Calm.Layout) {
      return root.UI.Calm.Layout.load(STORAGE_PREP_LAYOUT_KEY, doc, DEFAULT_PREP_ORDER);
    }
    return { order: DEFAULT_PREP_ORDER.slice(), spans: {}, hidden: [], preview: [] };
  }

  function _saveCardLayout(doc, cfg) {
    if (root.UI && root.UI.Calm && root.UI.Calm.Layout) {
      root.UI.Calm.Layout.save(STORAGE_PREP_LAYOUT_KEY, doc, cfg, DEFAULT_PREP_ORDER);
    }
  }

  function _getSlotsForDiscipline(doc, derived, disc) {
    const sv = derived?.spells || (_fn('getSpellsView') ? root.getSpellsView() : null);
    if (disc === 'prepared') {
      if (Array.isArray(sv?.slotsByLevelView?.preparedArray)) return sv.slotsByLevelView.preparedArray;
      const calcWiz = _fn('calculateWizardSlots');
      const prepInfo = _fn('getPreparedCasterInfo') ? root.getPreparedCasterInfo() : { cl: 0, statVal: 10, hasClass: false, wizLvls: 0 };
      const raw = Array.isArray(doc?.spellcasting?.preparedSlots) ? doc.spellcasting.preparedSlots : [];
      if (calcWiz && (prepInfo.wizLvls > 0 || prepInfo.hasClass) && Number(prepInfo.cl) > 0) {
        return calcWiz(prepInfo.cl, prepInfo.statVal, raw);
      }
      return raw;
    }
    if (disc === 'divine') {
      if (Array.isArray(sv?.slotsByLevelView?.divineArray)) return sv.slotsByLevelView.divineArray;
      const calcDiv = _fn('calculateDivineSlots');
      const divInfo = _fn('getDivineCasterInfo') ? root.getDivineCasterInfo() : { cl: 0, statVal: 10, hasClass: false, divLvls: 0 };
      const raw = Array.isArray(doc?.spellcasting?.divineSlots) ? doc.spellcasting.divineSlots : [];
      if (calcDiv && (divInfo.divLvls > 0 || divInfo.hasClass) && Number(divInfo.cl) > 0) {
        return calcDiv(divInfo.cl, divInfo.statVal, raw);
      }
      return raw;
    }
    if (disc === 'spontaneous') {
      if (Array.isArray(sv?.slotsByLevelView?.spontaneousArray)) return sv.slotsByLevelView.spontaneousArray;
      return Array.isArray(doc?.spellcasting?.slots) ? doc.spellcasting.slots : [];
    }
    return [];
  }

  function _getSpellMmInfo(spell) {
    const fn = _fn('getPreparedSpellMetamagicInfo');
    if (fn) return fn(spell);
    const base = Number(spell?.level) || 0;
    return { effectiveSpellLevel: base, effectiveSlotLevel: base, castAction: spell?.action || '', badges: [], transforms: [] };
  }

  function _getRowSaveDc(spell, lvl, disc, idx) {
    const fn = _fn('getSpellRowSaveDc');
    if (fn) return fn(spell, lvl, disc, idx);
    const dcFn = _fn('getSpellDc');
    return dcFn ? dcFn(lvl, disc) : (10 + lvl);
  }

  function _getSpellMeta(spell, fallbackSchool) {
    if (root.RuleEngine && typeof root.RuleEngine.getSpellMeta === 'function') {
      return root.RuleEngine.getSpellMeta(spell, fallbackSchool);
    }
    return {
      school: spell?.school || spell?.spell?.school || fallbackSchool || 'Universal',
      hasSave: true
    };
  }

  function _formatActionShort(actionText) {
    if (root.UI && root.UI.Calm && typeof root.UI.Calm.formatActionLabel === 'function') {
      return root.UI.Calm.formatActionLabel(actionText);
    }
    const s = String(actionText || 'Standard');
    if (/swift/i.test(s)) return 'Swift';
    if (/immediate/i.test(s)) return 'Immediate';
    if (/free/i.test(s)) return 'Free';
    if (/move/i.test(s)) return 'Move';
    if (/full/i.test(s)) return 'Full-Round';
    return 'Standard';
  }

  function _shortSchoolLabel(school) {
    const s = String(school || '').trim();
    const map = {
      abjuration: 'Abj', conjuration: 'Conj', divination: 'Div', enchantment: 'Ench',
      evocation: 'Evoc', illusion: 'Illus', necromancy: 'Necro', transmutation: 'Trans',
      universal: 'Univ'
    };
    const low = s.toLowerCase();
    for (const [k, v] of Object.entries(map)) {
      if (low.startsWith(k)) return v;
    }
    return s.length > 6 ? `${s.slice(0, 5)}…` : (s || 'Spell');
  }

  function _getWarlockClassLevels(doc) {
    let lvls = 0;
    if (Array.isArray(doc?.levelProgression)) {
      doc.levelProgression.filter(p => p && p.active !== false).forEach(p => {
        if (String(p.className || p.class || '').toLowerCase().includes('warlock')) lvls++;
      });
    }
    return lvls;
  }

  function _getWarlockInvocationsOnChar(doc) {
    const out = [];
    const feats = Array.isArray(doc?.feats) ? doc.feats : [];
    const seen = new Set();
    const resolveEntry = (ref) => {
      if (!ref) return null;
      const name = typeof ref === 'string' ? ref : ref.name;
      if (!name) return null;
      const id = typeof ref === 'object' ? (ref.id || ref.baseEntryId || '') : '';
      let dbEntry = null;
      if (root.RuleEngine && typeof root.RuleEngine.getMasterDbEntry === 'function') {
        dbEntry = root.RuleEngine.getMasterDbEntry(id || name, 'Feat') || root.RuleEngine.getMasterDbEntry(id || name);
      }
      const cat = String((typeof ref === 'object' ? ref.category : '') || dbEntry?.category || '');
      const isInv = cat === 'Warlock Invocation' || (typeof ref === 'object' && ref.isWarlockInvocation);
      if (!isInv) return null;
      const key = name.toLowerCase().trim();
      if (seen.has(key)) return null;
      seen.add(key);
      const minLvl = Number((typeof ref === 'object' && ref.minLevel) || dbEntry?.minLevel || 1) || 1;
      const grade = (typeof ref === 'object' && ref.grade) || dbEntry?.grade || (minLvl >= 16 ? 'Dark' : (minLvl >= 11 ? 'Greater' : (minLvl >= 6 ? 'Lesser' : 'Least')));
      const rawObj = typeof ref === 'object' ? ref : Object.assign({ name }, dbEntry || {});
      return {
        id: id || dbEntry?.id || '',
        name,
        grade,
        entry: rawObj,
        desc: (typeof ref === 'object' && (ref.shortDescription || ref.benefit || ref.description))
          || dbEntry?.shortDescription || dbEntry?.benefit || dbEntry?.description || 'Warlock invocation (At Will).',
        action: (typeof ref === 'object' && ref.action) || dbEntry?.action || 'Standard Action'
      };
    };
    feats.forEach(f => { const r = resolveEntry(f); if (r) out.push(r); });
    if (Array.isArray(doc?.levelProgression)) {
      doc.levelProgression.filter(p => p && p.active !== false).forEach(p => {
        if (Array.isArray(p.feats)) p.feats.forEach(f => { const r = resolveEntry(f); if (r) out.push(r); });
      });
    }
    return out;
  }

  function _getOwnedCardIds(doc) {
    const ctxFn = _fn('computeSubsystemContext');
    const ctx = ctxFn ? ctxFn(doc) : { totalLevel: 0, activeDisciplines: [] };
    const owned = new Set(Array.isArray(ctx.activeDisciplines) ? ctx.activeDisciplines : []);

    // Even if level 0, preserve non-empty manual spell/maneuver data, but NEVER dump all 9 empty cards on L0
    const sc = doc?.spellcasting || {};
    if ((sc.knownSpells || []).length > 0 || (sc.spellsKnown || []).length > 0) owned.add('spontaneous');
    if ((sc.preparedSpells || []).length > 0 || (sc.spellbook || []).length > 0) owned.add('prepared');
    if ((sc.divineSpells || []).length > 0) owned.add('divine');
    if ((doc?.tomeOfBattle?.readiedManeuvers || []).length > 0 || (doc?.tomeOfBattle?.maneuversKnown || []).length > 0) {
      owned.add('martial');
    }

    const grantedFn = _fn('getGrantedAtWillSpellRecords');
    const slas = grantedFn ? (grantedFn(doc) || []) : [];
    const invs = _getWarlockInvocationsOnChar(doc);
    if (slas.length > 0 || invs.length > 0 || _getWarlockClassLevels(doc) > 0) {
      owned.add('atWill');
    }
    return DEFAULT_PREP_ORDER.filter(id => owned.has(id));
  }

  function _getAvailableCardIds(doc) {
    const owned = _getOwnedCardIds(doc);
    const cfg = _getCardLayout(doc);
    const out = new Set(owned);
    (cfg.preview || []).forEach(id => {
      if (DEFAULT_PREP_ORDER.includes(id)) out.add(id);
    });
    return DEFAULT_PREP_ORDER.filter(id => out.has(id));
  }

  function _getVisibleCardIds(doc) {
    const avail = _getAvailableCardIds(doc);
    const cfg = _getCardLayout(doc);
    const hiddenSet = new Set(cfg.hidden || []);
    return cfg.order.filter(id => avail.includes(id) && !hiddenSet.has(id));
  }

  function _getFirstVisibleCardId(doc) {
    return _getVisibleCardIds(doc)[0] || null;
  }

  function _getCollapseHeadAttrs(cardId, isFirst) {
    const isCollapsed = Boolean(_state.collapsed[cardId]);
    const label = isFirst ? (isCollapsed ? 'Expand ▾' : 'Collapse ▴') : (isCollapsed ? '▾' : '▴');
    return { isCollapsed, label };
  }

  // ---------------------------------------------------------------------------
  // Popover Engine (`#calm-prep-popover` via shared UI.Calm.createPopover)
  // ---------------------------------------------------------------------------
  const _prepPopover = (root.UI && root.UI.Calm && typeof root.UI.Calm.createPopover === 'function')
    ? root.UI.Calm.createPopover({
        id: 'calm-prep-popover',
        ariaLabel: 'Prep details',
        closeAction: 'prep:close-popover',
        onClose: (pop) => {
          _layoutPopoverAnchor = null;
          pop.innerHTML = '';
        }
      })
    : null;

  function _closePopover() {
    _layoutPopoverAnchor = null;
    if (_prepPopover) {
      _prepPopover.close();
      return;
    }
    if (typeof document === 'undefined') return;
    const pop = document.getElementById('calm-prep-popover');
    if (pop) {
      pop.hidden = true;
      pop.innerHTML = '';
    }
  }

  function _showPopover(anchorEl, title, bodyHtml, widthPx = 360, kind = 'info') {
    if (typeof document === 'undefined' || !anchorEl) return;
    if (_prepPopover) {
      _prepPopover.show(anchorEl, title, bodyHtml, widthPx, kind);
      return;
    }
    const pop = document.getElementById('calm-prep-popover');
    if (!pop) return;
    pop.innerHTML = `
      <div class="calm-pop-head">
        <span class="calm-pop-title">${_escHtml(title)}</span>
        <button type="button" class="calm-pop-close" data-action="prep:close-popover" aria-label="Close">✕</button>
      </div>
      <div class="calm-pop-body">${bodyHtml}</div>
    `;
    pop.hidden = false;
  }

  // ---------------------------------------------------------------------------
  // Top Command Bar (mirrors Play's Turn Bar: `Rest ▾` | Search + E6 Pills | `☀️ Run` + `⚙️ Layout`)
  // ---------------------------------------------------------------------------
  function _renderCommandBarHtml(doc, derived) {
    const sc = doc?.spellcasting || {};
    const routines = Array.isArray(sc.routines) ? sc.routines : [];
    const enabledRoutines = routines.filter(r => r && r.enabled !== false);
    const mat = sc.matrix && sc.matrix.active ? sc.matrix : null;
    const contingencies = (Array.isArray(sc.contingencies) ? sc.contingencies : []).filter(c => c && !c.discharged);

    const unlocks = (root.RuleEngine && typeof root.RuleEngine.getUnlockedPrepSubsystems === 'function')
      ? root.RuleEngine.getUnlockedPrepSubsystems(doc, derived)
      : { spellMatrix: Boolean(mat), contingency: contingencies.length > 0 };

    const pills = [];
    if (routines.length > 0) {
      pills.push(`
        <button type="button" class="calm-tool-btn calm-prep-status-pill" data-action="prep:open-routines-popover" title="Manage Morning Routine spells &amp; buffs">
          <span>☀️</span>
          <span class="calm-num">Routines ${_escHtml(enabledRoutines.length)}/${_escHtml(routines.length)}</span>
        </button>
      `);
    } else {
      pills.push(`
        <button type="button" class="calm-tool-btn calm-prep-status-pill is-muted" data-action="prep:open-routines-popover" title="Set up Morning Routine buffs">
          <span>☀️</span>
          <span>Routines</span>
        </button>
      `);
    }

    if (unlocks.spellMatrix || mat) {
      const storedCount = mat ? (Array.isArray(mat.storedSpells) ? mat.storedSpells : []).filter(s => s && !s.released).length : 0;
      const maxStored = mat ? (Number(mat.maxStored) || 1) : 0;
      pills.push(`
        <button type="button" class="calm-tool-btn calm-prep-status-pill${mat ? ' is-active-violet' : ''}" data-action="prep:open-matrix-popover" title="Manage Spell Matrix">
          <span>🔷</span>
          <span class="calm-num">${mat ? `Matrix ${storedCount}/${maxStored}` : '+ Matrix'}</span>
        </button>
      `);
    }

    if (unlocks.contingency || contingencies.length > 0) {
      pills.push(`
        <button type="button" class="calm-tool-btn calm-prep-status-pill${contingencies.length > 0 ? ' is-active-violet' : ''}" data-action="prep:open-contingency-popover" title="Manage Contingencies">
          <span>🔮</span>
          <span class="calm-num">${contingencies.length > 0 ? `Contingency ×${contingencies.length}` : '+ Contingency'}</span>
        </button>
      `);
    }

    const runBtnHtml = enabledRoutines.length > 0
      ? `
        <button type="button" class="calm-prep-cta-emerald" data-action="e6:run-morning-routine" title="Cast all enabled Morning Routine spells &amp; buffs">
          <span>☀️</span>
          <span>Run Routine</span>
          <span class="calm-prep-pill-cnt calm-num">${_escHtml(enabledRoutines.length)}</span>
        </button>
      `
      : '';

    return `
      <div class="calm-turn-bar calm-prep-command-bar">
        <div class="calm-prep-cmd-left">
          <button type="button" class="calm-tool-btn" data-action="prep:rest-menu" title="Rest, recovery &amp; Morning Routine settings">Rest ▾</button>
        </div>
        <div class="calm-prep-cmd-center">
          <input id="calm-prep-search" type="search" class="calm-search-input calm-prep-global-search" placeholder="Search spells, maneuvers &amp; powers..." value="${_escAttr(_state.search)}" data-input-action="prep:search" aria-label="Search spells and powers" />
          <div class="calm-prep-status-strip">${pills.join('')}</div>
        </div>
        <div class="calm-prep-cmd-right">
          ${runBtnHtml}
          <button type="button" class="calm-tool-btn" data-action="prep:layout-menu" data-calm-pop-toggle="layout" title="Reorder cards, Full/Half width &amp; preview other disciplines">⚙️ Layout</button>
        </div>
      </div>
    `;
  }

  // ---------------------------------------------------------------------------
  // Shared Level & Row Filtering / Rendering Helpers
  // ---------------------------------------------------------------------------
  function _matchesSearch(entry, extraText = '') {
    const q = _state.search.trim().toLowerCase();
    if (!q) return true;
    const hay = `${entry?.name || ''} ${entry?.shortDescription || ''} ${entry?.benefit || ''} ${entry?.school || ''} ${entry?.discipline || ''} ${entry?.domainSource || ''} ${extraText}`.toLowerCase();
    return hay.includes(q);
  }

  function _getPreparedSlotCountsFromSpells(spells, lvl) {
    let regCast = 0;
    let domCast = 0;
    (Array.isArray(spells) ? spells : []).forEach(sp => {
      if (!sp) return;
      const mm = _getSpellMmInfo(sp);
      if (mm.effectiveSlotLevel !== lvl) return;
      if (sp.isCast || sp.cast) {
        if (sp.isDomainSpell) domCast++;
        else regCast++;
      }
    });
    return { regCast, domCast, totalCast: regCast + domCast };
  }

  function _buildUnifiedSpellRow(sp, idx, lvl, disc, slotObj, cl, baseLevelDc, isDomainRow) {
    const mm = _getSpellMmInfo(sp);
    const rowDc = _getRowSaveDc(sp, mm.effectiveSpellLevel, disc, idx);
    const meta = _getSpellMeta(sp, 'Universal');
    const effCl = _fn('getSpellEffectiveCl') ? root.getSpellEffectiveCl(sp, cl) : cl;
    const summary = (root.UI && root.UI.Calm && typeof root.UI.Calm.summarizeBlocks === 'function')
      ? root.UI.Calm.summarizeBlocks(sp, { doc: _getDoc(), cl: effCl }).text
      : String(sp.shortDescription || sp.benefit || meta.school || '').trim();

    const actionShort = _formatActionShort(mm.castAction || sp.action || sp.castingTime || 'Standard Action');
    const mmBadges = Array.isArray(mm.badges) && mm.badges.length > 0
      ? mm.badges.map(b => b.short || b.name || '').filter(Boolean).join(', ')
      : '';

    let isSpent = false;
    let isDisabled = false;
    let castLabel = 'Cast';
    if (disc === 'prepared' || disc === 'divine') {
      isSpent = Boolean(sp.isCast || sp.cast);
      isDisabled = isSpent;
      castLabel = isSpent ? 'Cast ✓' : 'Cast';
    } else {
      const rem = slotObj ? Math.max(0, (Number(slotObj.daily) || 0) - (Number(slotObj.used) || 0)) : 0;
      isSpent = rem <= 0;
      isDisabled = rem <= 0;
      castLabel = rem > 0 ? 'Cast' : '0 Left';
    }

    const effCategoryFn = _fn('getSpellEffectiveCategory');
    const spellRole = effCategoryFn ? effCategoryFn(sp) : '';
    let castCls = 'calm-cast-support';
    if (spellRole === 'offense_spell') castCls = 'calm-cast-offense';
    else if (spellRole === 'spell_control') castCls = 'calm-cast-control';
    else if (!effCategoryFn) {
      const roleFn = _fn('classifySpellOrManeuverEffect');
      const r = roleFn ? roleFn(sp) : '';
      if (r === 'damage' || r === 'attack') castCls = 'calm-cast-offense';
      else if (r === 'control') castCls = 'calm-cast-control';
    }

    const ownedMetaFeats = (root.RuleEngine && typeof root.RuleEngine.getOwnedMetamagicFeats === 'function')
      ? root.RuleEngine.getOwnedMetamagicFeats(_getDoc())
      : [];
    const hasOwnedMeta = Array.isArray(ownedMetaFeats) && ownedMetaFeats.length > 0;
    const instId = String(sp.instanceId || '');
    const showInlineMeta = (disc === 'prepared' || disc === 'divine') && (hasOwnedMeta || Boolean(mmBadges));
    const inlineActionHtml = showInlineMeta
      ? `<button type="button" class="calm-row-inline-meta-btn${mmBadges ? ' is-active' : ''}" data-action="spells:edit-metamagic" data-discipline="${_escAttr(disc)}" data-idx="${_escAttr(idx)}" data-instance-id="${_escAttr(instId)}" title="${_escAttr(mmBadges ? `Edit Metamagic (${mmBadges})` : 'Apply Metamagic')}">✨${mmBadges ? ` ${_escHtml(mmBadges)}` : ''}</button>`
      : '';

    const tags = [
      isDomainRow ? { label: 'Dom', cls: 'calm-src-tag' } : null,
      (!showInlineMeta && mmBadges) ? { label: mmBadges, cls: 'calm-meta-tag' } : null,
      (meta.hasSave && rowDc !== baseLevelDc) ? { label: `DC ${rowDc}`, cls: 'calm-meta-tag calm-num' } : null
    ];

    return root.UI.Calm.buildSpellRowHtml({
      name: sp.name || 'Spell',
      summary,
      metaTag: actionShort,
      inlineActionHtml,
      spent: isSpent,
      disabled: isDisabled,
      castLabel,
      castClass: castCls,
      tags,
      rowAction: 'prep:spell-info',
      rowData: { discipline: disc, idx, instanceId: instId },
      castAction: 'play:cast-spell',
      castData: { spellName: sp.name || '', sourceKey: disc, instanceId: instId },
      moreAction: 'prep:row-more',
      moreTitle: 'Spell options',
      moreData: { discipline: disc, idx, domain: isDomainRow ? 'true' : 'false', instanceId: instId }
    });
  }

  // ---------------------------------------------------------------------------
  // Individual Stacked Cards
  // ---------------------------------------------------------------------------
  function _renderSpontaneousCard(doc, derived, isFirst) {
    const slots = _getSlotsForDiscipline(doc, derived, 'spontaneous');
    const info = _fn('getCasterInfo') ? root.getCasterInfo() : { statKey: 'CHA', statMod: 0, cl: 0 };
    const quotaFn = _fn('getSpellsKnownQuota');
    const spells = Array.isArray(doc?.spellcasting?.knownSpells)
      ? doc.spellcasting.knownSpells
      : (Array.isArray(doc?.spellcasting?.spellsKnown) ? doc.spellcasting.spellsKnown : []);

    const slotLvls = slots.filter(s => s && (Number(s.daily) || 0) > 0).map(s => Number(s.level));
    const knownLvls = spells.map(s => Number(s.level || 0));
    const allLvls = Array.from(new Set([...slotLvls, ...knownLvls])).sort((a, b) => a - b);
    const { isCollapsed, label: colLbl } = _getCollapseHeadAttrs('spontaneous', isFirst);
    const asf = Number(doc?.arcaneSpellFailure?.total) || 0;
    const ignoreAsf = Boolean(doc?.settings?.ignoreAsf);

    let bodyHtml = '';
    if (!isCollapsed) {
      const groupsHtml = allLvls.map(lvl => {
        const slotObj = slots.find(s => Number(s.level) === lvl);
        const daily = slotObj ? (Number(slotObj.daily) || 0) : 0;
        const used = slotObj ? (Number(slotObj.used) || 0) : 0;
        const rem = Math.max(0, daily - used);
        const tempB = Number(slotObj?.tempBonus) || 0;
        const quota = quotaFn ? quotaFn(lvl) : 0;
        const itemsAtLvl = [];
        spells.forEach((s, idx) => {
          if (s && Number(s.level || 0) === lvl) itemsAtLvl.push({ s, idx });
        });
        const filtered = itemsAtLvl.filter(({ s }) => _matchesSearch(s));
        if (daily <= 0 && quota <= 0 && filtered.length === 0) return '';
        if (_state.search.trim() && filtered.length === 0) return '';

        const baseDc = _getRowSaveDc({ level: lvl }, lvl, 'spontaneous');
        const rowsHtml = filtered.map(({ s, idx }) => _buildUnifiedSpellRow(s, idx, lvl, 'spontaneous', slotObj, info.cl, baseDc, false)).join('');
        const lvlTitle = lvl === 0 ? 'Lv 0 · Cantrips' : (lvl >= 10 ? `Lv ${lvl} · Epic` : `Lv ${lvl}`);
        const slotPills = [];
        if (daily > 0) {
          slotPills.push(`<button type="button" class="calm-slot-pill calm-slot-pill-btn${rem === 0 ? ' empty' : ''}" data-action="prep:slot-stepper" data-discipline="spontaneous" data-level="${_escAttr(lvl)}" title="Adjust remaining slots">${_escHtml(rem)}/${_escHtml(daily)}${tempB > 0 ? ` (+${_escHtml(tempB)}t)` : ''}</button>`);
        }
        const rightHtml = `<span class="calm-slot-pill calm-num">${_escHtml(itemsAtLvl.length)}/${_escHtml(Math.max(quota, itemsAtLvl.length))} known</span><button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="spells:open-spont-picker" data-level="${_escAttr(lvl)}">+ Learn</button>`;
        const headHtml = root.UI.Calm.buildLevelHeadHtml({ title: lvlTitle, dcText: `DC ${baseDc}`, slotPills, rightHtml });
        return `<div class="calm-spell-lvl-group">${headHtml}<div class="calm-spell-rows">${rowsHtml}</div></div>`;
      }).filter(Boolean).join('');

      bodyHtml = `
        <div class="calm-prep-card-body">
          ${groupsHtml || '<div class="calm-empty-note">No spontaneous spells match yet. Use + Learn in a level header or top Learn button.</div>'}
        </div>
      `;
    }

    return `
      <section class="calm-stacked-card calm-prep-card tone-violet">
        <div class="calm-prep-card-head">
          <div class="calm-prep-head-left">
            <span class="calm-card-title">🔮 Spontaneous Spells</span>
            <span class="calm-prep-vital calm-num">CL ${_escHtml(info.cl)} · ${_escHtml(info.statKey)} ${_escHtml(_fmtSigned(info.statMod))} · ASF ${_escHtml(ignoreAsf ? '0%' : `${asf}%`)}</span>
          </div>
          <div class="calm-prep-head-right">
            <button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="spells:open-slots-modal" data-discipline="spontaneous" title="Spell Slot &amp; DM Bonus Manager">⚙️ Slots</button>
            <button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="spells:open-spont-picker">+ Learn</button>
            <button type="button" class="calm-collapse-btn" data-action="prep:toggle-collapse" data-card="spontaneous" aria-expanded="${isCollapsed ? 'false' : 'true'}">${_escHtml(colLbl)}</button>
          </div>
        </div>
        ${bodyHtml}
      </section>
    `;
  }

  function _renderPreparedCard(doc, derived, isFirst, isHalf) {
    const slots = _getSlotsForDiscipline(doc, derived, 'prepared');
    const prepInfo = _fn('getPreparedCasterInfo') ? root.getPreparedCasterInfo() : { statKey: 'INT', statMod: 0, cl: 1 };
    const spells = Array.isArray(doc?.spellcasting?.preparedSpells) ? doc.spellcasting.preparedSpells : [];
    const unlockedLvls = slots.filter(s => s && (Number(s.daily) || 0) > 0).map(s => Number(s.level));
    const spellLvls = spells.map(s => _getSpellMmInfo(s).effectiveSlotLevel);
    const allLvls = Array.from(new Set([...unlockedLvls, ...spellLvls])).sort((a, b) => a - b);

    const prepClsFn = root.RuleEngine && typeof root.RuleEngine.getPreparedCasterClasses === 'function'
      ? root.RuleEngine.getPreparedCasterClasses
      : null;
    const prepClasses = prepClsFn ? prepClsFn(doc) : [];
    const sbClass = prepClasses.find(c => c && c.discipline === 'prepared' && c.knownSource === 'spellbook') || null;
    const allSb = Array.isArray(doc?.spellcasting?.spellbook) ? doc.spellcasting.spellbook : [];
    const sbClassId = sbClass ? sbClass.classId : '';
    const sbClassName = sbClass ? sbClass.className : 'Wizard';
    const classSbEntries = allSb.filter(e => e && (!sbClass || !e.classId || e.classId === sbClassId));
    const showSpellbook = Boolean(sbClass || allSb.length > 0);

    const { isCollapsed, label: colLbl } = _getCollapseHeadAttrs('prepared', isFirst);
    const asf = Number(doc?.arcaneSpellFailure?.total) || 0;
    const ignoreAsf = Boolean(doc?.settings?.ignoreAsf);

    let bodyHtml = '';
    if (!isCollapsed) {
      const prepGroupsHtml = allLvls.map(lvl => {
        const slotObj = slots.find(s => Number(s.level) === lvl);
        const daily = slotObj ? (Number(slotObj.daily) || 0) : 0;
        const used = slotObj ? (Number(slotObj.used) || 0) : 0;
        const remSlots = Math.max(0, daily - used);
        const tempB = Number(slotObj?.tempBonus) || 0;
        const itemsAtLvl = [];
        spells.forEach((s, idx) => {
          if (s && _getSpellMmInfo(s).effectiveSlotLevel === lvl) itemsAtLvl.push({ s, idx });
        });
        const filtered = itemsAtLvl.filter(({ s }) => _matchesSearch(s));
        if (daily <= 0 && filtered.length === 0) return '';
        if (_state.search.trim() && filtered.length === 0) return '';

        const baseDc = _getRowSaveDc({ level: lvl }, lvl, 'prepared');
        const rowsHtml = filtered.map(({ s, idx }) => _buildUnifiedSpellRow(s, idx, lvl, 'prepared', slotObj, prepInfo.cl, baseDc, false)).join('');
        const lvlTitle = lvl === 0 ? 'Lv 0 · Cantrips' : (lvl >= 10 ? `Lv ${lvl} · Epic` : `Lv ${lvl}`);
        const slotPills = daily > 0
          ? [`<button type="button" class="calm-slot-pill calm-slot-pill-btn${remSlots === 0 ? ' empty' : ''} calm-num" data-action="prep:slot-stepper" data-discipline="prepared" data-level="${_escAttr(lvl)}" title="Adjust remaining slots or add temp slot">${_escHtml(remSlots)}/${_escHtml(daily)} left · ${_escHtml(itemsAtLvl.length)} prep${tempB > 0 ? ` (+${_escHtml(tempB)}t)` : ''}</button>`]
          : [];
        const rightHtml = `<button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="spells:open-prepared-picker" data-level="${_escAttr(lvl)}">+ Prep</button>`;
        const headHtml = root.UI.Calm.buildLevelHeadHtml({ title: lvlTitle, dcText: `DC ${baseDc}`, slotPills, rightHtml });
        return `<div class="calm-spell-lvl-group">${headHtml}<div class="calm-spell-rows">${rowsHtml}</div></div>`;
      }).filter(Boolean).join('');

      const prepPaneHtml = `
        <div class="calm-prep-pane-prep">
          ${prepGroupsHtml || '<div class="calm-empty-note">No prepared spells match yet.</div>'}
        </div>
      `;

      let sbPaneHtml = '';
      if (showSpellbook) {
        const prohibFn = root.RuleEngine && typeof root.RuleEngine.isSpellProhibitedForClass === 'function'
          ? root.RuleEngine.isSpellProhibitedForClass
          : null;
        const sbQ = `${_state.search} ${_state.spellbookSearch}`.trim().toLowerCase();
        const sbEntries = classSbEntries
          .filter(e => !sbQ || `${e.name || ''} ${e.school || ''} ${e.shortDescription || ''}`.toLowerCase().includes(sbQ))
          .slice()
          .sort((a, b) => (Number(a.level) || 0) - (Number(b.level) || 0) || String(a.name || '').localeCompare(String(b.name || '')));

        const sbRowsHtml = sbEntries.map(e => {
          const lvl = Math.max(0, Number(e.level) || 0);
          const eId = String(e.entryId || '');
          const prohib = prohibFn ? prohibFn(doc, sbClassId, e) : false;
          const sum = (root.UI && root.UI.Calm && typeof root.UI.Calm.summarizeBlocks === 'function')
            ? root.UI.Calm.summarizeBlocks(e, { doc, cl: prepInfo.cl }).text
            : String(e.shortDescription || e.benefit || e.school || '').trim();
          const meta = _getSpellMeta(e, 'Universal');
          return root.UI.Calm.buildSpellRowHtml({
            name: `${e.spellMastery ? '⭐ ' : ''}${e.name || 'Spell'}`,
            summary: sum,
            metaTag: _shortSchoolLabel(meta.school),
            spent: prohib,
            disabled: prohib,
            castLabel: '+ Prep',
            castClass: 'calm-cast-support',
            tags: [
              { label: `L${lvl}`, cls: 'calm-meta-tag calm-num' },
              prohib ? { label: 'Prohibited', cls: 'calm-src-tag' } : null
            ],
            rowAction: 'prep:sb-info',
            rowData: { entryId: eId },
            castAction: 'spells:prepare-from-spellbook',
            castData: { entryId: eId },
            moreAction: 'prep:sb-more',
            moreTitle: 'Spellbook options',
            moreData: { entryId: eId }
          });
        }).join('');

        const sbCntStr = sbEntries.length === classSbEntries.length
          ? `${sbEntries.length}`
          : `${sbEntries.length}/${classSbEntries.length}`;
        sbPaneHtml = `
          <div class="calm-prep-pane-sb">
            <div class="calm-prep-sb-head">
              <span class="calm-sec-label">📘 ${_escHtml(sbClassName)} Spellbook (${_escHtml(sbCntStr)})</span>
              <span class="calm-prep-aug-grp">
                <button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="spells:add-cantrips-spellbook" data-class-id="${_escAttr(sbClassId)}">⚡ L0</button>
                <button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="spells:open-spellbook-picker" data-class-id="${_escAttr(sbClassId)}">+ Scribe</button>
              </span>
            </div>
            <input id="calm-prep-sb-search" type="search" class="calm-search-input calm-prep-search" placeholder="Filter spellbook..." value="${_escAttr(_state.spellbookSearch)}" data-input-action="prep:sb-search" aria-label="Filter spellbook" />
            <div class="calm-spell-rows">${sbRowsHtml || '<div class="calm-empty-note">Spellbook is empty. Use + Scribe or ⚡ L0.</div>'}</div>
          </div>
        `;
      }

      bodyHtml = `
        <div class="calm-prep-card-body">
          ${showSpellbook
            ? `<div class="calm-prep-split-prepared${isHalf ? ' is-narrow' : ''}" data-pane="${_escAttr(_state.preparedPane)}">${prepPaneHtml}${sbPaneHtml}</div>`
            : prepPaneHtml}
        </div>
      `;
    }

    const paneToggleHtml = showSpellbook
      ? `
        <div class="calm-seg-track calm-prep-pane-toggle" role="tablist" aria-label="Prepared or Spellbook">
          <button type="button" class="calm-seg-btn${_state.preparedPane === 'prepared' ? ' active' : ''}" data-action="prep:prepared-pane" data-pane="prepared">Prepared</button>
          <button type="button" class="calm-seg-btn${_state.preparedPane === 'spellbook' ? ' active' : ''}" data-action="prep:prepared-pane" data-pane="spellbook">Spellbook (${_escHtml(classSbEntries.length)})</button>
        </div>
      `
      : '';

    return `
      <section class="calm-stacked-card calm-prep-card tone-violet">
        <div class="calm-prep-card-head">
          <div class="calm-prep-head-left">
            <span class="calm-card-title">📖 Prepared Spells</span>
            <span class="calm-prep-vital calm-num">CL ${_escHtml(prepInfo.cl)} · ${_escHtml(prepInfo.statKey)} ${_escHtml(_fmtSigned(prepInfo.statMod))} · ASF ${_escHtml(ignoreAsf ? '0%' : `${asf}%`)}</span>
          </div>
          <div class="calm-prep-head-right">
            ${paneToggleHtml}
            <button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="spells:open-slots-modal" data-discipline="prepared" title="Spell Slot &amp; DM Bonus Manager">⚙️ Slots</button>
            <button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="spells:open-prepared-picker">+ Prep</button>
            <button type="button" class="calm-collapse-btn" data-action="prep:toggle-collapse" data-card="prepared" aria-expanded="${isCollapsed ? 'false' : 'true'}">${_escHtml(colLbl)}</button>
          </div>
        </div>
        ${bodyHtml}
      </section>
    `;
  }

  function _renderDivineCard(doc, derived, isFirst) {
    const slots = _getSlotsForDiscipline(doc, derived, 'divine');
    const divInfo = _fn('getDivineCasterInfo') ? root.getDivineCasterInfo() : { statKey: 'WIS', statMod: 0, cl: 1 };
    const doms = _fn('getCharacterClericDomains') ? (root.getCharacterClericDomains(doc) || []) : [];
    const spontProf = _fn('getDivineSpontaneousProfile') ? root.getDivineSpontaneousProfile(doc) : { canConvert: false, conversionType: 'none' };
    const policy = _fn('resolveClericEnergyPolicy') ? root.resolveClericEnergyPolicy(doc) : { locked: false };
    const locked = Boolean(policy?.locked || doc?.spellcasting?.energyChannelLocked);
    const acfLabel = spontProf.conversionType === 'domain'
      ? 'Spont: Domain'
      : (spontProf.conversionType === 'rejuvenation'
        ? 'Spont: Rejuv.'
        : (spontProf.conversionType === 'sna'
          ? 'Spont: SNA'
          : (spontProf.conversionType === 'inflict' ? 'Spont: Inflict' : (spontProf.canConvert ? 'Spont: Cure' : ''))));
    const acfChip = acfLabel
      ? `<button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="spells:open-spontaneous-config" title="Configure Divine Spontaneous Casting">${_escHtml(acfLabel)}${locked ? ' 🔒' : ''}</button>`
      : '';
    const canUseDomains = (root.RuleEngine && typeof root.RuleEngine.hasDomainCapability === 'function')
      ? root.RuleEngine.hasDomainCapability(doc, { allowLazyLoad: false })
      : (doms.length > 0);
    const domChip = (canUseDomains || doms.length > 0)
      ? `<button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="spells:open-domain-picker-modal" title="Manage Cleric Domains">${doms.length > 0 ? _escHtml(doms.join(' / ')) : '+ Domains'}</button>`
      : '';

    const spells = Array.isArray(doc?.spellcasting?.divineSpells) ? doc.spellcasting.divineSpells : [];
    const unlockedLvls = slots.filter(s => s && ((Number(s.daily) || 0) > 0 || (Number(s.domainDaily) || 0) > 0)).map(s => Number(s.level));
    const spellLvls = spells.map(s => _getSpellMmInfo(s).effectiveSlotLevel);
    const allLvls = Array.from(new Set([...unlockedLvls, ...spellLvls])).sort((a, b) => a - b);
    const { isCollapsed, label: colLbl } = _getCollapseHeadAttrs('divine', isFirst);
    const hasDomains = doms.length > 0;
    const turnInfo = (root.RuleEngine && typeof root.RuleEngine.getTurnUndeadAndDomainPowers === 'function')
      ? root.RuleEngine.getTurnUndeadAndDomainPowers(doc)
      : { hasTurnUndead: false, activeDomainPowers: [], elementalTurningPools: [] };
    const domainPowerUses = doc?.spellcasting?.domainPowerUses || {};

    let divinePowersHtml = '';
    if (turnInfo.hasTurnUndead || (turnInfo.elementalTurningPools || []).length > 0 || (turnInfo.activeDomainPowers || []).length > 0) {
      const turnUsed = Math.max(0, Number(doc?.spellcasting?.turnUndeadUsed) || 0);
      const turnMax = turnInfo.maxDailyTurns || 0;
      const turnRem = Math.max(0, turnMax - turnUsed);
      const energyChannel = (doc?.spellcasting?.energyChannel === 'negative') ? 'negative' : 'positive';
      const isRebuke = energyChannel === 'negative';
      const turnTitle = isRebuke ? 'Rebuke / Command Undead' : 'Turn / Destroy Undead';
      const bonusSrc = (turnInfo.turningBonusSources || []).length > 0 ? ` • Bonuses: ${turnInfo.turningBonusSources.join(', ')}` : '';
      const turnBtn = turnInfo.hasTurnUndead ? `
        <button type="button" class="calm-divine-power-btn calm-rollable ${isRebuke ? 'is-rebuke' : 'is-turn'}" data-action="spells:roll-turn-undead" data-pool-id="undead" ${turnRem <= 0 ? 'disabled' : ''} title="${_escAttr(`${turnTitle}: Check ${turnInfo.turningCheckFormula || '1d20'}, Damage ${turnInfo.turningDamageFormula || '2d6'} HD (Cleric Lvl ${turnInfo.effectiveTurningLevel || 1})${bonusSrc}`)}">
          <span>${isRebuke ? '💀' : '☀️'}</span>
          <span>${isRebuke ? 'Rebuke Undead' : 'Turn Undead'}</span>
          <span class="calm-divine-power-cnt calm-num">${_escHtml(turnRem)}/${_escHtml(turnMax)}</span>
        </button>
      ` : '';
      const elemBtns = (turnInfo.elementalTurningPools || []).map(ep => {
        const used = Math.max(0, Number(domainPowerUses[ep.id]) || 0);
        const rem = Math.max(0, (ep.maxUses || 0) - used);
        return `
          <button type="button" class="calm-divine-power-btn calm-rollable" data-action="spells:roll-turn-undead" data-pool-id="${_escAttr(ep.id)}" ${rem <= 0 ? 'disabled' : ''} title="${_escAttr(`${ep.domain || ''} Domain Turning`)}">
            <span>${ep.icon || '✨'}</span>
            <span>${_escHtml(ep.label || 'Turn')}</span>
            <span class="calm-divine-power-cnt calm-num">${_escHtml(rem)}/${_escHtml(ep.maxUses || 0)}</span>
          </button>
        `;
      }).join('');
      const powerBtns = (turnInfo.activeDomainPowers || []).map(pw => {
        const used = Math.max(0, Number(domainPowerUses[pw.id]) || 0);
        const rem = Math.max(0, (pw.maxUses || 0) - used);
        const unit = pw.unitLabel === 'rds/day' ? ' rds' : '';
        return `
          <button type="button" class="calm-divine-power-btn" data-action="spells:activate-domain-power" data-power-id="${_escAttr(pw.id)}" ${rem <= 0 ? 'disabled' : ''} title="${_escAttr(`${pw.domain || ''} Domain (${pw.actionType || 'Std'}): ${pw.summary || ''}`)}">
            <span>${pw.icon || '⚜️'}</span>
            <span>${_escHtml(pw.name || 'Domain Power')}</span>
            <span class="calm-divine-power-cnt calm-num">${_escHtml(rem)}/${_escHtml(pw.maxUses || 0)}${_escHtml(unit)}</span>
          </button>
        `;
      }).join('');
      divinePowersHtml = `<div class="calm-divine-powers-strip">${turnBtn}${elemBtns}${powerBtns}</div>`;
    }

    let bodyHtml = '';
    if (!isCollapsed) {
      const groupsHtml = allLvls.map(lvl => {
        const slotObj = slots.find(s => Number(s.level) === lvl);
        const daily = slotObj ? (Number(slotObj.daily) || 0) : 0;
        const domDaily = (lvl >= 1 && lvl <= 9 && slotObj) ? (Number(slotObj.domainDaily) || 0) : 0;
        const regDaily = slotObj ? (slotObj.regularDaily !== undefined ? Number(slotObj.regularDaily) : Math.max(0, daily - domDaily)) : 0;
        const used = slotObj ? (Number(slotObj.used) || 0) : 0;
        const domUsed = (lvl >= 1 && lvl <= 9 && slotObj) ? (Number(slotObj.domainUsed) || 0) : 0;
        const regUsed = Math.max(0, used - domUsed);
        const remReg = Math.max(0, regDaily - regUsed);
        const remDom = Math.max(0, domDaily - domUsed);
        const tempB = Number(slotObj?.tempBonus) || 0;

        const itemsAtLvl = [];
        spells.forEach((s, idx) => {
          if (s && _getSpellMmInfo(s).effectiveSlotLevel === lvl) itemsAtLvl.push({ s, idx });
        });
        const filtered = itemsAtLvl.filter(({ s }) => _matchesSearch(s));
        if (daily <= 0 && filtered.length === 0) return '';
        if (_state.search.trim() && filtered.length === 0) return '';

        const baseDc = _getRowSaveDc({ level: lvl }, lvl, 'divine');
        const rowsHtml = filtered.map(({ s, idx }) => _buildUnifiedSpellRow(s, idx, lvl, 'divine', slotObj, divInfo.cl, baseDc, Boolean(s.isDomainSpell))).join('');
        const lvlTitle = lvl === 0 ? 'Lv 0 · Orisons' : (lvl >= 10 ? `Lv ${lvl} · Epic` : `Lv ${lvl}`);
        const slotPills = daily > 0
          ? [`<button type="button" class="calm-slot-pill calm-slot-pill-btn${(remReg + remDom) === 0 ? ' empty' : ''}" data-action="prep:slot-stepper" data-discipline="divine" data-level="${_escAttr(lvl)}" title="Adjust Regular / Domain slots">${_escHtml(remReg)}/${_escHtml(regDaily)}${domDaily > 0 ? ` +${_escHtml(remDom)}/${_escHtml(domDaily)}D` : ''}${tempB > 0 ? ` (+${_escHtml(tempB)}t)` : ''}</button>`]
          : [];
        const rightHtml = `<button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="spells:open-divine-picker" data-level="${_escAttr(lvl)}" data-domain="false">+ Prep</button>${domDaily > 0 ? `<button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="spells:open-divine-domain-row" data-level="${_escAttr(lvl)}" data-has-domains="${hasDomains ? 'true' : 'false'}">+ Dom</button>` : ''}`;
        const headHtml = root.UI.Calm.buildLevelHeadHtml({ title: lvlTitle, dcText: `DC ${baseDc}`, slotPills, rightHtml });
        return `<div class="calm-spell-lvl-group">${headHtml}<div class="calm-spell-rows">${rowsHtml}</div></div>`;
      }).filter(Boolean).join('');

      bodyHtml = `
        <div class="calm-prep-card-body">
          ${divinePowersHtml}
          ${groupsHtml || (divinePowersHtml ? '' : '<div class="calm-empty-note">No divine spells prepared yet.</div>')}
        </div>
      `;
    }

    return `
      <section class="calm-stacked-card calm-prep-card tone-emerald">
        <div class="calm-prep-card-head">
          <div class="calm-prep-head-left">
            <span class="calm-card-title">✨ Divine Spells</span>
            <span class="calm-prep-vital calm-num">CL ${_escHtml(divInfo.cl)} · ${_escHtml(divInfo.statKey)} ${_escHtml(_fmtSigned(divInfo.statMod))}</span>
            ${domChip}
            ${acfChip}
          </div>
          <div class="calm-prep-head-right">
            <button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="spells:open-slots-modal" data-discipline="divine" title="Spell Slot &amp; DM Bonus Manager">⚙️ Slots</button>
            <button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="spells:open-divine-picker" data-level="1" data-domain="false">+ Prep</button>
            <button type="button" class="calm-collapse-btn" data-action="prep:toggle-collapse" data-card="divine" aria-expanded="${isCollapsed ? 'false' : 'true'}">${_escHtml(colLbl)}</button>
          </div>
        </div>
        ${bodyHtml}
      </section>
    `;
  }

  function _renderMartialCard(doc, isFirst) {
    const tob = doc?.tomeOfBattle || {};
    const readied = Array.isArray(tob.readiedManeuvers) ? tob.readiedManeuvers : [];
    const known = Array.isArray(tob.maneuversKnown) ? tob.maneuversKnown : [];
    const stances = Array.isArray(tob.stancesKnown) ? tob.stancesKnown : [];
    const init = _fn('getInitiatorInfo') ? root.getInitiatorInfo() : { adeptClass: 'Martial Adept', il: 0, maxManeuverLvl: 0, maxReadied: 0, maxKnownManeuvers: 0, maxKnownStances: 0 };
    const activeStance = String(doc?.activeStance || '').trim();
    const readiedNames = new Set(readied.map(m => String(m?.name || '').toLowerCase().trim()).filter(Boolean));
    const { isCollapsed, label: colLbl } = _getCollapseHeadAttrs('martial', isFirst);

    let bodyHtml = '';
    if (!isCollapsed) {
      const stanceHtml = stances.length > 0
        ? `
          <div class="calm-stance-pills">
            ${stances.map((st, idx) => {
              const nm = String(st?.name || st || '');
              if (!nm) return '';
              const isAct = activeStance.toLowerCase() === nm.toLowerCase();
              return `<button type="button" class="calm-stance-pill${isAct ? ' active' : ''}" data-action="spells:select-stance" data-name="${_escAttr(isAct ? 'None' : nm)}" data-idx="${_escAttr(idx)}" title="${_escAttr(nm)}">${_escHtml(nm)}</button>`;
            }).join('')}
          </div>
        `
        : '';

      const readiedRows = readied.map((m, idx) => {
        if (!m || !_matchesSearch(m, m.type || '')) return '';
        const isExp = Boolean(m.expended);
        const summary = (root.UI && root.UI.Calm && typeof root.UI.Calm.summarizeBlocks === 'function')
          ? root.UI.Calm.summarizeBlocks(m, { doc, cl: init.il || 1, kind: 'Maneuver' }).text
          : String(m.shortDescription || m.benefit || m.notes || '').trim();
        return root.UI.Calm.buildSpellRowHtml({
          name: m.name || 'Maneuver',
          summary,
          metaTag: m.type || 'Strike',
          spent: isExp,
          castLabel: isExp ? '↺' : 'Execute',
          castClass: isExp ? 'calm-cast-support' : 'calm-cast-offense',
          tags: [{ label: `${m.discipline || 'Martial'} ${m.level || 1}`, cls: 'calm-src-tag' }],
          rowAction: 'prep:maneuver-info',
          rowData: { pool: 'readied', idx },
          castAction: 'spells:use-or-recover-maneuver',
          castData: { idx },
          moreAction: 'prep:maneuver-more',
          moreTitle: 'Maneuver options',
          moreData: { pool: 'readied', name: m.name || '', idx }
        });
      }).filter(Boolean).join('');

      const qMode = _state.search.trim().length > 0 || _state.showKnownManeuvers;
      let knownSectionHtml = '';
      if (qMode) {
        const typeFilter = _state.maneuverType || 'all';
        const knownAll = [
          ...known.map((m, idx) => ({ item: m, idx, isStance: false })),
          ...stances.map((s, idx) => ({ item: s, idx, isStance: true }))
        ].filter(({ item, isStance }) => {
          if (!item || !item.name) return false;
          if (!_matchesSearch(item, isStance ? 'stance' : (item.type || ''))) return false;
          if (typeFilter === 'all') return true;
          if (typeFilter === 'stance') return isStance;
          if (isStance) return false;
          return String(item.type || '').toLowerCase().includes(typeFilter);
        });

        const buildKnownRowHtml = ({ item, idx, isStance }) => {
          const nm = String(item.name || '');
          const isReadied = !isStance && readiedNames.has(nm.toLowerCase().trim());
          const isActStance = isStance && activeStance.toLowerCase() === nm.toLowerCase().trim();
          const summary = (root.UI && root.UI.Calm && typeof root.UI.Calm.summarizeBlocks === 'function')
            ? root.UI.Calm.summarizeBlocks(item, { doc, cl: init.il || 1, kind: 'Maneuver' }).text
            : String(item.shortDescription || item.benefit || item.notes || '').trim();
          return root.UI.Calm.buildSpellRowHtml({
            name: nm,
            summary,
            metaTag: isStance ? 'Stance' : (item.type || 'Maneuver'),
            spent: false,
            castLabel: isStance ? (isActStance ? 'Active' : 'Activate') : (isReadied ? 'Readied' : '+ Ready'),
            castClass: (isActStance || isReadied) ? 'calm-cast-control' : 'calm-cast-support',
            tags: [{ label: `${item.discipline || 'Martial'} ${item.level || 1}`, cls: 'calm-src-tag' }],
            rowAction: 'prep:maneuver-info',
            rowData: { pool: isStance ? 'stance' : 'known', idx },
            castAction: isStance ? 'spells:select-stance' : 'spells:toggle-maneuver-readied',
            castData: isStance ? { name: isActStance ? 'None' : nm } : { name: escape(nm) },
            moreAction: 'prep:maneuver-more',
            moreTitle: 'Library options',
            moreData: { pool: isStance ? 'stance' : 'known', name: nm, idx }
          });
        };

        const maneuverItems = knownAll.filter(x => !x.isStance);
        const stanceItems = knownAll.filter(x => x.isStance);
        const byLvl = {};
        let highestKnownLvl = 0;
        maneuverItems.forEach(entry => {
          const lv = Math.max(1, Number(entry.item.level) || 1);
          if (lv > highestKnownLvl) highestKnownLvl = lv;
          if (!byLvl[lv]) byLvl[lv] = [];
          byLvl[lv].push(entry);
        });
        const maxGroupLvl = Math.max(Number(init.maxManeuverLvl) || 1, highestKnownLvl, 1);
        const groupsParts = [];

        if (typeFilter !== 'stance') {
          for (let lv = 1; lv <= maxGroupLvl; lv++) {
            const itemsAtLv = byLvl[lv] || [];
            if ((typeFilter !== 'all' || _state.search.trim().length > 0) && itemsAtLv.length === 0) continue;
            if (itemsAtLv.length === 0 && lv > (init.maxManeuverLvl || 1)) continue;
            const totalKnownAtLv = known.filter(m => m && Math.max(1, Number(m.level) || 1) === lv).length;
            const countText = `${totalKnownAtLv} known`;
            const headHtml = root.UI.Calm.buildLevelHeadHtml({
              title: `Lv ${lv}`,
              dcText: `IL ${lv * 2 - 1}+`,
              slotPills: [`<span class="calm-slot-pill">${_escHtml(countText)}</span>`],
              rightHtml: `<button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="spells:open-maneuver-picker" data-picker-type="Maneuver" data-level="${_escAttr(lv)}">+ Learn</button>`
            });
            const rowsHtml = itemsAtLv.map(buildKnownRowHtml).join('');
            groupsParts.push(`<div class="calm-spell-lvl-group">${headHtml}<div class="calm-spell-rows">${rowsHtml || '<div class="calm-empty-note">No Level ' + _escHtml(lv) + ' maneuvers known yet.</div>'}</div></div>`);
          }
        }

        if (typeFilter === 'all' || typeFilter === 'stance') {
          if (!_state.search.trim() || stanceItems.length > 0) {
            const stHeadHtml = root.UI.Calm.buildLevelHeadHtml({
              title: 'Stances',
              dcText: 'Always Active',
              slotPills: [`<span class="calm-slot-pill">${_escHtml(stances.length)}/${_escHtml(init.maxKnownStances || 0)} known</span>`],
              rightHtml: '<button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="spells:open-maneuver-picker" data-picker-type="Stance" data-level="all">+ Learn</button>'
            });
            const stRowsHtml = stanceItems.map(buildKnownRowHtml).join('');
            groupsParts.push(`<div class="calm-spell-lvl-group">${stHeadHtml}<div class="calm-spell-rows">${stRowsHtml || '<div class="calm-empty-note">No stances known yet.</div>'}</div></div>`);
          }
        }

        const typeChips = [
          { id: 'all', label: 'All' },
          { id: 'strike', label: 'Strike' },
          { id: 'boost', label: 'Boost' },
          { id: 'counter', label: 'Counter' },
          { id: 'stance', label: 'Stance' }
        ].map(t => `<button type="button" class="calm-seg-btn${typeFilter === t.id ? ' active' : ''}" data-action="prep:maneuver-type" data-type="${_escAttr(t.id)}">${_escHtml(t.label)}</button>`).join('');

        knownSectionHtml = `
          <div class="calm-prep-known-pool">
            <div class="calm-seg-track calm-prep-type-track">${typeChips}</div>
            ${groupsParts.join('') || '<div class="calm-empty-note">No maneuvers match this filter.</div>'}
          </div>
        `;
      }

      bodyHtml = `
        <div class="calm-prep-card-body">
          ${stanceHtml}
          <div class="calm-prep-subhead-row">
            <span class="calm-sec-label">Readied Deck (${_escHtml(readied.length)}/${_escHtml(init.maxReadied || 0)})</span>
            <span class="calm-prep-aug-grp">
              <button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="maneuver:recover-all" title="Recover all maneuvers">↺ Recover</button>
              <button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="prep:toggle-known-maneuvers">${_state.showKnownManeuvers ? 'Hide Known' : `Known (${_escHtml(known.length + stances.length)})`}</button>
            </span>
          </div>
          <div class="calm-spell-rows">${readiedRows || '<div class="calm-empty-note">No readied maneuvers yet. Use + Ready in the header.</div>'}</div>
          ${knownSectionHtml}
        </div>
      `;
    }

    return `
      <section class="calm-stacked-card calm-prep-card tone-crimson">
        <div class="calm-prep-card-head">
          <div class="calm-prep-head-left">
            <span class="calm-card-title">⚔️ Martial Maneuvers &amp; Stances</span>
            <span class="calm-prep-vital calm-num">${_escHtml(init.adeptClass)} · IL ${_escHtml(init.il)} · Max L${_escHtml(init.maxManeuverLvl)} · Known ${_escHtml(known.length)}/${_escHtml(init.maxKnownManeuvers || 0)} · Stances ${_escHtml(stances.length)}/${_escHtml(init.maxKnownStances || 0)}</span>
          </div>
          <div class="calm-prep-head-right">
            <button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="spells:open-maneuver-picker" data-picker-type="Maneuver" data-level="all">+ Learn</button>
            <button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="spells:open-ready-maneuver-modal" data-slot-idx="0">+ Ready</button>
            <button type="button" class="calm-collapse-btn" data-action="prep:toggle-collapse" data-card="martial" aria-expanded="${isCollapsed ? 'false' : 'true'}">${_escHtml(colLbl)}</button>
          </div>
        </div>
        ${bodyHtml}
      </section>
    `;
  }

  function _renderSubsystemCard(doc, derived, disc, isFirst) {
    const meta = CARD_META[disc] || { icon: '✨', label: disc, tone: 'accent' };
    const snap = _fn('getSubsystemSnapshot') ? root.getSubsystemSnapshot(disc, doc, derived) : {};
    const pickerFn = _fn('renderSubsysPickerDrawerHtml');
    const pickerHtml = pickerFn ? pickerFn(disc) : '';
    const { isCollapsed, label: colLbl } = _getCollapseHeadAttrs(disc, isFirst);

    let vitalsText = '';
    let headActions = '';
    if (disc === 'psionics') {
      vitalsText = `ML ${snap.manifesterLevel || 0} · ${snap.currentPP || 0}/${snap.maxPP || 0} PP`;
      headActions = `<button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="spells:subsys-open-picker" data-discipline="psionics">+ Learn</button>`;
    } else if (disc === 'incarnum') {
      vitalsText = `ML ${snap.meldshaperLevel || 0} · ${snap.availableEssentia || 0}/${snap.essentiaPool || 0} Essentia`;
      headActions = `<button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="spells:subsys-open-picker" data-discipline="incarnum">+ Shape</button>`;
    } else if (disc === 'pact') {
      vitalsText = `EBL ${snap.effectiveBinderLevel || 0} · Max L${snap.maxVestigeLevel || 0}`;
      headActions = `<button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="spells:subsys-open-picker" data-discipline="pact">+ Bind</button>`;
    } else if (disc === 'shadow') {
      vitalsText = `CL ${snap.casterLevel || 0} · ${(snap.mysteries || []).length} Known`;
      headActions = `<button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="spells:subsys-open-picker" data-discipline="shadow">+ Learn</button>`;
    } else {
      vitalsText = `Lvl ${snap.truenamerLevel || 0} · Truespeak ${_fmtSigned(snap.truespeakBonus || 0)}`;
      headActions = `
        <button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="spells:subsys-reset-truenaming">↺ DCs</button>
        <button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="spells:subsys-open-picker" data-discipline="truenaming">+ Learn</button>
      `;
    }

    let bodyHtml = '';
    if (!isCollapsed) {
      let cardsHtml = '';
      if (disc === 'psionics') {
        const ml = Number(snap.manifesterLevel) || 0;
        cardsHtml = (snap.powers || []).map((p, idx) => {
          if (!p || !_matchesSearch(p)) return '';
          const baseCost = Math.max(1, Number(p.ppCost ?? p.spell?.ppCost ?? ((Number(p.level) || 1) * 2 - 1)) || 1);
          const maxAug = p.augmentable === false ? 0 : Math.max(0, ml - baseCost);
          const augPP = Math.max(0, Math.min(maxAug, Number(p.augmentPP) || 0));
          const desc = (root.UI && root.UI.Calm && typeof root.UI.Calm.summarizeBlocks === 'function')
            ? root.UI.Calm.summarizeBlocks(p, { doc, cl: ml || 1, kind: 'Power' }).text
            : String(p.shortDescription || p.benefit || p.description || 'Psionic power.').trim();
          return `
            <div class="calm-prep-subsys-card" data-action="prep:subsys-info" data-discipline="psionics" data-idx="${_escAttr(idx)}">
              <div class="calm-prep-subsys-top">
                <span class="calm-row-name">${_escHtml(p.name || 'Power')}</span>
                <span class="calm-mm-tag calm-num">L${_escHtml(p.level || 1)} · ${_escHtml(baseCost + augPP)} PP</span>
              </div>
              <div class="calm-row-sub">${_escHtml(desc)}</div>
              <div class="calm-prep-subsys-foot">
                <div class="calm-prep-aug-grp">
                  <button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="spells:subsys-power-augment" data-idx="${_escAttr(idx)}" data-delta="-1" ${augPP <= 0 ? 'disabled' : ''}>−</button>
                  <span class="calm-num">+${_escHtml(augPP)} PP</span>
                  <button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="spells:subsys-power-augment" data-idx="${_escAttr(idx)}" data-delta="1" ${augPP >= maxAug ? 'disabled' : ''}>+</button>
                </div>
                <div class="calm-prep-aug-grp">
                  <button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="spells:subsys-toggle-active" data-discipline="psionics" data-idx="${_escAttr(idx)}">${p.active ? '⚡ Active' : '○ Off'}</button>
                  <button type="button" class="calm-row-cta calm-cast-btn calm-cast-control" data-action="spells:subsys-manifest-power" data-idx="${_escAttr(idx)}">Manifest</button>
                  <button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="spells:subsys-remove" data-discipline="psionics" data-idx="${_escAttr(idx)}" title="Remove">✕</button>
                </div>
              </div>
            </div>
          `;
        }).join('');
      } else if (disc === 'incarnum') {
        cardsHtml = (snap.soulmelds || []).map((sm, idx) => {
          if (!sm || !_matchesSearch(sm)) return '';
          const inv = Number(sm.investedEssentia ?? sm.essentia ?? sm.invested) || 0;
          const bound = sm.boundChakra || 'None';
          const rawSlots = sm.chakraSlots || sm.spell?.chakraSlots || 'All';
          const parsed = Array.isArray(rawSlots) ? rawSlots.map(s => String(s).toLowerCase()) : String(rawSlots).split(/[,/|;]+/).map(s => s.trim().toLowerCase()).filter(Boolean);
          const opts = (parsed.length > 0 && !parsed.includes('all'))
            ? CHAKRA_SLOTS.filter(s => s === 'None' || parsed.includes(s.toLowerCase()) || s === bound)
            : CHAKRA_SLOTS;
          const desc = (root.UI && root.UI.Calm && typeof root.UI.Calm.summarizeBlocks === 'function')
            ? root.UI.Calm.summarizeBlocks(sm, { doc, cl: snap.meldshaperLevel || 1, kind: 'Soulmeld' }).text
            : String(sm.shortDescription || sm.benefit || sm.description || 'Incarnum soulmeld.').trim();
          return `
            <div class="calm-prep-subsys-card" data-action="prep:subsys-info" data-discipline="incarnum" data-idx="${_escAttr(idx)}">
              <div class="calm-prep-subsys-top">
                <span class="calm-row-name">${_escHtml(sm.name || 'Soulmeld')}</span>
                <span class="calm-mm-tag calm-num">${_escHtml(inv)}/${_escHtml(snap.essentiaCapacity || 1)} Ess</span>
              </div>
              <div class="calm-row-sub">${_escHtml(desc)}</div>
              <div class="calm-prep-subsys-foot">
                <div class="calm-prep-aug-grp">
                  <button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="spells:subsys-essentia-delta" data-idx="${_escAttr(idx)}" data-delta="-1">−</button>
                  <span class="calm-num">${_escHtml(inv)}</span>
                  <button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="spells:subsys-essentia-delta" data-idx="${_escAttr(idx)}" data-delta="1">+</button>
                </div>
                <div class="calm-prep-aug-grp">
                  <select class="calm-select calm-prep-mini-select" data-change-action="spells:subsys-chakra-bind" data-idx="${_escAttr(idx)}" aria-label="Bind Chakra">
                    ${opts.map(o => `<option value="${_escAttr(o)}"${bound === o ? ' selected' : ''}>${_escHtml(o === 'None' ? 'Unbound' : o)}</option>`).join('')}
                  </select>
                  <button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="spells:subsys-remove" data-discipline="incarnum" data-idx="${_escAttr(idx)}" title="Unshape">✕</button>
                </div>
              </div>
            </div>
          `;
        }).join('');
      } else if (disc === 'pact') {
        cardsHtml = (snap.vestiges || []).map((v, idx) => {
          if (!v || !_matchesSearch(v)) return '';
          const cd = Math.max(0, Number(v.cooldownRounds) || 0);
          const isPoor = v.pactQuality === 'poor';
          const desc = (root.UI && root.UI.Calm && typeof root.UI.Calm.summarizeBlocks === 'function')
            ? root.UI.Calm.summarizeBlocks(v, { doc, cl: snap.effectiveBinderLevel || 1, kind: 'Vestige' }).text
            : String(v.shortDescription || v.benefit || v.description || 'Bound vestige.').trim();
          return `
            <div class="calm-prep-subsys-card" data-action="prep:subsys-info" data-discipline="pact" data-idx="${_escAttr(idx)}">
              <div class="calm-prep-subsys-top">
                <span class="calm-row-name">${_escHtml(v.name || 'Vestige')}</span>
                <span class="calm-mm-tag calm-num">L${_escHtml(v.vestigeLevel || 1)} · DC ${_escHtml(v.bindingDc || 15)} · ${_escHtml(isPoor ? 'Poor' : 'Good')}</span>
              </div>
              <div class="calm-row-sub">${_escHtml(desc)}</div>
              <div class="calm-prep-subsys-foot">
                <div class="calm-prep-aug-grp">
                  <button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="spells:subsys-binding-check" data-idx="${_escAttr(idx)}">Bind Check</button>
                  <button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="spells:subsys-toggle-pact" data-idx="${_escAttr(idx)}">${isPoor ? 'Good' : 'Poor'}</button>
                </div>
                <div class="calm-prep-aug-grp">
                  <button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="spells:subsys-vestige-cooldown" data-idx="${_escAttr(idx)}" data-op="${cd > 0 ? 'tick' : 'trigger'}">${cd > 0 ? `⏳ ${_escHtml(cd)} Rd` : '5-Rd CD'}</button>
                  <button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="spells:subsys-remove" data-discipline="pact" data-idx="${_escAttr(idx)}" title="Dismiss">✕</button>
                </div>
              </div>
            </div>
          `;
        }).join('');
      } else if (disc === 'shadow') {
        cardsHtml = (snap.mysteries || []).map((m, idx) => {
          if (!m || !_matchesSearch(m)) return '';
          const tier = m.tier || m.mysteryTier || 'Apprentice';
          const dailyMax = Math.max(1, Number(m.dailyMax) || (tier === 'Fundamental' ? 3 : 1));
          const usesLeft = m.isAtWill ? dailyMax : (m.usesLeft !== undefined ? Math.max(0, Math.min(dailyMax, Number(m.usesLeft) || 0)) : dailyMax);
          const desc = (root.UI && root.UI.Calm && typeof root.UI.Calm.summarizeBlocks === 'function')
            ? root.UI.Calm.summarizeBlocks(m, { doc, cl: snap.casterLevel || 1, kind: 'Mystery' }).text
            : String(m.shortDescription || m.benefit || m.description || 'Shadow mystery.').trim();
          return `
            <div class="calm-prep-subsys-card" data-action="prep:subsys-info" data-discipline="shadow" data-idx="${_escAttr(idx)}">
              <div class="calm-prep-subsys-top">
                <span class="calm-row-name">${_escHtml(m.name || 'Mystery')}</span>
                <span class="calm-mm-tag calm-num">${_escHtml(tier)} · ${m.isAtWill ? 'At Will' : `${_escHtml(usesLeft)}/${_escHtml(dailyMax)}`}</span>
              </div>
              <div class="calm-row-sub">${_escHtml(desc)}</div>
              <div class="calm-prep-subsys-foot">
                <div class="calm-prep-aug-grp">
                  <button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="spells:subsys-mystery-uses-delta" data-idx="${_escAttr(idx)}" data-delta="-1">−</button>
                  <button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="spells:subsys-mystery-uses-delta" data-idx="${_escAttr(idx)}" data-delta="1">+</button>
                  <button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="spells:subsys-toggle-active" data-discipline="shadow" data-idx="${_escAttr(idx)}">${m.active ? '⚡ Active' : '○ Off'}</button>
                </div>
                <div class="calm-prep-aug-grp">
                  <button type="button" class="calm-row-cta calm-cast-btn calm-cast-control" data-action="spells:subsys-cast-mystery" data-idx="${_escAttr(idx)}" ${usesLeft <= 0 ? 'disabled' : ''}>Cast</button>
                  <button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="spells:subsys-remove" data-discipline="shadow" data-idx="${_escAttr(idx)}" title="Remove">✕</button>
                </div>
              </div>
            </div>
          `;
        }).join('');
      } else {
        const defCR = Math.max(1, Number(doc?.truenaming?.targetCR) || 1);
        cardsHtml = (snap.utterances || []).map((u, idx) => {
          if (!u || !_matchesSearch(u)) return '';
          const lexicon = String(u.lexicon || u.spell?.lexicon || 'Evolving Mind');
          const uLvl = Math.max(1, Number(u.level ?? u.spell?.maneuverLvl ?? 1) || 1);
          const isCraft = /crafted\s*tool/i.test(lexicon);
          const isMap = /perfected\s*map/i.test(lexicon);
          const targetCR = isCraft ? Math.max(0, Number(u.targetCR ?? 0) || 0) : Math.max(1, Number(u.targetCR ?? defCR) || 1);
          const casts = Math.max(0, Number(u.castsToday) || 0);
          const lawDc = Number.isFinite(Number(u.lawOfResistanceDC))
            ? Number(u.lawOfResistanceDC)
            : (isMap ? (25 + 2 * uLvl + 2 * casts) : (isCraft ? ((targetCR > 0 ? 15 + 2 * targetCR : 25) + 2 * casts) : (15 + 2 * targetCR + 2 * casts)));
          const desc = (root.UI && root.UI.Calm && typeof root.UI.Calm.summarizeBlocks === 'function')
            ? root.UI.Calm.summarizeBlocks(u, { doc, cl: snap.truenamerLevel || 1, kind: 'Utterance' }).text
            : String(u.shortDescription || u.benefit || u.description || 'Truename utterance.').trim();
          return `
            <div class="calm-prep-subsys-card" data-action="prep:subsys-info" data-discipline="truenaming" data-idx="${_escAttr(idx)}">
              <div class="calm-prep-subsys-top">
                <span class="calm-row-name">${_escHtml(u.name || 'Utterance')}</span>
                <span class="calm-mm-tag calm-num">DC ${_escHtml(lawDc)}</span>
              </div>
              <div class="calm-row-sub">${_escHtml(desc)}</div>
              <div class="calm-prep-subsys-foot">
                <div class="calm-prep-aug-grp">
                  ${isMap ? `<span class="calm-prep-vital">Map L${_escHtml(uLvl)}</span>` : `<label class="calm-prep-vital">${isCraft ? 'CL' : 'CR'} <input type="number" min="${isCraft ? '0' : '1'}" max="40" value="${_escAttr(targetCR)}" data-change-action="spells:subsys-truespeak-cr" data-idx="${_escAttr(idx)}" class="calm-step-input" /></label>`}
                </div>
                <div class="calm-prep-aug-grp">
                  <button type="button" class="calm-row-cta calm-cast-btn calm-cast-support" data-action="spells:subsys-speak-utterance" data-idx="${_escAttr(idx)}">Speak</button>
                  <button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="spells:subsys-remove" data-discipline="truenaming" data-idx="${_escAttr(idx)}" title="Remove">✕</button>
                </div>
              </div>
            </div>
          `;
        }).join('');
      }

      bodyHtml = `
        <div class="calm-prep-card-body">
          ${pickerHtml ? `<div class="calm-prep-picker-wrap">${pickerHtml}</div>` : ''}
          <div class="calm-prep-subsys-grid">
            ${cardsHtml || '<div class="calm-empty-note">No entries added yet. Use the + button in the card header.</div>'}
          </div>
        </div>
      `;
    }

    return `
      <section class="calm-stacked-card calm-prep-card tone-${_escAttr(meta.tone)}">
        <div class="calm-prep-card-head">
          <div class="calm-prep-head-left">
            <span class="calm-card-title">${meta.icon} ${_escHtml(meta.label)}</span>
            <span class="calm-prep-vital calm-num">${_escHtml(vitalsText)}</span>
          </div>
          <div class="calm-prep-head-right">
            ${headActions}
            <button type="button" class="calm-collapse-btn" data-action="prep:toggle-collapse" data-card="${_escAttr(disc)}" aria-expanded="${isCollapsed ? 'false' : 'true'}">${_escHtml(colLbl)}</button>
          </div>
        </div>
        ${bodyHtml}
      </section>
    `;
  }

  function _renderAtWillCard(doc, isFirst) {
    const grantedFn = _fn('getGrantedAtWillSpellRecords');
    const slas = grantedFn ? (grantedFn(doc) || []) : [];
    const invs = _getWarlockInvocationsOnChar(doc);
    const { isCollapsed, label: colLbl } = _getCollapseHeadAttrs('atWill', isFirst);
    const cl = Number(doc?.level) || 1;

    let bodyHtml = '';
    if (!isCollapsed) {
      const rows = [
        ...invs.map((inv, idx) => {
          if (!_matchesSearch(inv)) return '';
          const summary = (root.UI && root.UI.Calm && typeof root.UI.Calm.summarizeBlocks === 'function')
            ? root.UI.Calm.summarizeBlocks(inv.entry || inv, { doc, cl, kind: 'Feat' }).text
            : inv.desc;
          return root.UI.Calm.buildSpellRowHtml({
            name: inv.name,
            summary,
            metaTag: _formatActionShort(inv.action),
            tags: [{ label: inv.grade, cls: 'calm-src-tag' }],
            rowAction: 'prep:atwill-info',
            rowData: { kind: 'feat', id: inv.id, name: inv.name, idx },
            ctaHtml: '<span class="calm-row-cta calm-prep-atwill-pill">At Will</span>'
          });
        }),
        ...slas.map((r, idx) => {
          if (!r || !_matchesSearch(r)) return '';
          const summary = (root.UI && root.UI.Calm && typeof root.UI.Calm.summarizeBlocks === 'function')
            ? root.UI.Calm.summarizeBlocks(r, { doc, cl, kind: 'Spell' }).text
            : String(r.desc || 'At-will spell-like ability');
          return root.UI.Calm.buildSpellRowHtml({
            name: r.name,
            summary,
            metaTag: r.school || 'At Will',
            tags: [{ label: r.source || 'Granted', cls: 'calm-src-tag' }],
            rowAction: 'prep:atwill-info',
            rowData: { kind: 'spell', id: r.id || '', name: r.name, idx },
            ctaHtml: '<span class="calm-row-cta calm-prep-atwill-pill">At Will</span>'
          });
        })
      ].filter(Boolean).join('');

      bodyHtml = `<div class="calm-prep-card-body"><div class="calm-spell-rows">${rows || '<div class="calm-empty-note">No at-will abilities match.</div>'}</div></div>`;
    }

    return `
      <section class="calm-stacked-card calm-prep-card tone-violet">
        <div class="calm-prep-card-head">
          <div class="calm-prep-head-left">
            <span class="calm-card-title">🌀 At-Will SLAs &amp; Invocations</span>
            <span class="calm-prep-vital calm-num">${_escHtml(invs.length + slas.length)} total</span>
          </div>
          <div class="calm-prep-head-right">
            <button type="button" class="calm-collapse-btn" data-action="prep:toggle-collapse" data-card="atWill" aria-expanded="${isCollapsed ? 'false' : 'true'}">${_escHtml(colLbl)}</button>
          </div>
        </div>
        ${bodyHtml}
      </section>
    `;
  }

  function _renderCardById(cardId, doc, derived, isFirst, isHalf) {
    if (cardId === 'spontaneous') return _renderSpontaneousCard(doc, derived, isFirst);
    if (cardId === 'prepared') return _renderPreparedCard(doc, derived, isFirst, isHalf);
    if (cardId === 'divine') return _renderDivineCard(doc, derived, isFirst);
    if (cardId === 'martial') return _renderMartialCard(doc, isFirst);
    if (cardId === 'atWill') return _renderAtWillCard(doc, isFirst);
    return _renderSubsystemCard(doc, derived, cardId, isFirst);
  }

  // ---------------------------------------------------------------------------
  // Persistent Shell & Granular Patching
  // ---------------------------------------------------------------------------
  function _ensurePrepShell(mount) {
    let commandSlot = mount.querySelector('#calm-prep-command-slot');
    let cardsGrid = mount.querySelector('#calm-prep-cards-grid');
    if (commandSlot && cardsGrid) {
      const cardSlots = {};
      DEFAULT_PREP_ORDER.forEach(id => {
        let s = cardsGrid.querySelector(`#calm-prep-card-slot-${id}`);
        if (!s) {
          s = document.createElement('div');
          s.id = `calm-prep-card-slot-${id}`;
          s.className = 'calm-card-slot';
          cardsGrid.appendChild(s);
        }
        cardSlots[id] = s;
      });
      let emptySlot = cardsGrid.querySelector('#calm-prep-empty-slot');
      if (!emptySlot) {
        emptySlot = document.createElement('div');
        emptySlot.id = 'calm-prep-empty-slot';
        emptySlot.className = 'calm-card-slot';
        cardsGrid.appendChild(emptySlot);
      }
      return { commandSlot, cardsGrid, cardSlots, emptySlot };
    }

    mount.innerHTML = [
      '<div id="calm-prep-command-slot"></div>',
      '<div id="calm-prep-cards-grid" class="calm-prep-cards-grid">',
      ...DEFAULT_PREP_ORDER.map(id => `<div id="calm-prep-card-slot-${id}" class="calm-card-slot"></div>`),
      '<div id="calm-prep-empty-slot" class="calm-card-slot"></div>',
      '</div>'
    ].join('');

    commandSlot = mount.querySelector('#calm-prep-command-slot');
    cardsGrid = mount.querySelector('#calm-prep-cards-grid');
    const cardSlots = {};
    DEFAULT_PREP_ORDER.forEach(id => { cardSlots[id] = cardsGrid.querySelector(`#calm-prep-card-slot-${id}`); });
    const emptySlot = cardsGrid.querySelector('#calm-prep-empty-slot');
    return { commandSlot, cardsGrid, cardSlots, emptySlot };
  }

  function _applyCardLayout(doc, shell) {
    const cfg = _getCardLayout(doc);
    const visList = _getVisibleCardIds(doc);
    const visSet = new Set(visList);

    cfg.order.forEach(id => {
      const slot = shell.cardSlots[id];
      if (!slot) return;
      const isVis = visSet.has(id);
      slot.hidden = !isVis;
      slot.classList.toggle('calm-span-half', isVis && cfg.spans[id] === 'half');
      if (isVis) shell.cardsGrid.appendChild(slot);
    });
    shell.emptySlot.hidden = visList.length > 0;
    if (visList.length === 0) {
      shell.emptySlot.innerHTML = `
        <section class="calm-stacked-card calm-prep-card">
          <div class="calm-prep-card-body">
            <div class="calm-empty-note">No spellcasting or martial disciplines on this character yet. Add class levels in <strong>Build</strong> or toggle a preview discipline under <strong>⚙️ Layout</strong>.</div>
          </div>
        </section>
      `;
    } else {
      shell.emptySlot.innerHTML = '';
    }
    return visList;
  }

  function _withFocusRestore(focusIds, fn) {
    const activeEl = typeof document !== 'undefined' ? document.activeElement : null;
    const focusId = activeEl && focusIds.includes(activeEl.id) ? activeEl.id : null;
    const selStart = focusId ? activeEl.selectionStart : null;
    const selEnd = focusId ? activeEl.selectionEnd : null;
    fn();
    if (focusId) {
      const next = document.getElementById(focusId);
      if (next) {
        next.focus();
        if (selStart !== null && selEnd !== null && typeof next.setSelectionRange === 'function') {
          try { next.setSelectionRange(selStart, selEnd); } catch (err) {
            if (typeof root.reportError === 'function') root.reportError('sheet_prep:selRange', err);
          }
        }
      }
    }
  }

  function render(onlySlots) {
    if (typeof document === 'undefined') return;
    const mount = document.getElementById('calm-prep-root');
    if (!mount) return;
    if (!_syncOwnership()) return;

    if (Array.isArray(onlySlots) && onlySlots.length > 0) {
      onlySlots.forEach(s => _dirtyCards.add(s));
    } else {
      _dirtyCards.add('command');
      DEFAULT_PREP_ORDER.forEach(id => _dirtyCards.add(id));
    }
    if (!_isPrepLensActive()) return;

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
      _state.spellbookSearch = '';
      _state.maneuverType = 'all';
      _dirtyCards.add('command');
      DEFAULT_PREP_ORDER.forEach(id => _dirtyCards.add(id));
    }

    const derived = _getDerived();
    const shell = _ensurePrepShell(mount);
    const visList = _applyCardLayout(doc, shell);
    const cfg = _getCardLayout(doc);
    const firstId = visList[0] || null;
    const gridNarrow = (shell.cardsGrid && shell.cardsGrid.clientWidth > 0 && shell.cardsGrid.clientWidth < 860);

    if (_dirtyCards.has('command') && shell.commandSlot) {
      _withFocusRestore(['calm-prep-search'], () => {
        shell.commandSlot.innerHTML = _renderCommandBarHtml(doc, derived);
      });
      _dirtyCards.delete('command');
    }

    const focusTargets = ['calm-prep-sb-search', ...DEFAULT_PREP_ORDER.map(d => `subsys-picker-search-${d}`)];
    visList.forEach(id => {
      if (!_dirtyCards.has(id)) return;
      const slot = shell.cardSlots[id];
      if (!slot) return;
      const isHalf = !gridNarrow && cfg.spans[id] === 'half';
      _withFocusRestore(focusTargets, () => {
        slot.innerHTML = _renderCardById(id, doc, derived, id === firstId, isHalf);
      });
    });
    _dirtyCards.clear();
    if (savedScrollY !== null && typeof window !== 'undefined' && typeof window.scrollTo === 'function' && Math.abs(window.scrollY - savedScrollY) > 2) {
      window.scrollTo(window.scrollX || 0, savedScrollY);
    }
  }

  function scheduleRender(opts) {
    if (opts && Array.isArray(opts.dirty) && opts.dirty.length > 0) {
      opts.dirty.forEach(s => _dirtyCards.add(s));
    } else {
      _dirtyCards.add('command');
      DEFAULT_PREP_ORDER.forEach(id => _dirtyCards.add(id));
    }
    if (_rafId) return;
    const raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (fn => setTimeout(fn, 0));
    _rafId = raf(() => {
      _rafId = 0;
      render();
    });
  }

  // ---------------------------------------------------------------------------
  // Delegated Actions (`prep:*`)
  // ---------------------------------------------------------------------------
  function _registerActions() {
    if (!root.Actions || typeof root.Actions.register !== 'function') return;

    root.Actions.register('prep:close-popover', () => _closePopover());

    root.Actions.register('prep:search', (el) => {
      _state.search = el ? String(el.value || '') : '';
      DEFAULT_PREP_ORDER.forEach(id => _dirtyCards.add(id));
      render();
    });

    root.Actions.register('prep:sb-search', (el) => {
      _state.spellbookSearch = el ? String(el.value || '') : '';
      _dirtyCards.add('prepared');
      render(['prepared']);
    });

    root.Actions.register('prep:prepared-pane', (_el, data) => {
      const pane = data && data.pane === 'spellbook' ? 'spellbook' : 'prepared';
      _state.preparedPane = pane;
      _dirtyCards.add('prepared');
      render(['prepared']);
    });

    root.Actions.register('prep:maneuver-type', (_el, data) => {
      _state.maneuverType = (data && data.type) || 'all';
      _dirtyCards.add('martial');
      render(['martial']);
    });

    root.Actions.register('prep:toggle-known-maneuvers', () => {
      _state.showKnownManeuvers = !_state.showKnownManeuvers;
      _dirtyCards.add('martial');
      render(['martial']);
    });

    root.Actions.register('prep:toggle-collapse', (_el, data) => {
      const card = data && data.card;
      if (!card) return;
      _state.collapsed[card] = !_state.collapsed[card];
      _saveCollapsed();
      _dirtyCards.add(card);
      render([card]);
    });

    // Rest & Recovery Menu
    root.Actions.register('prep:rest-menu', (el, _data, ev) => {
      if (ev) ev.stopPropagation();
      const doc = _getDoc();
      const owned = _getOwnedCardIds(doc);
      const restoreBtns = [];
      if (owned.includes('prepared')) restoreBtns.push('<button type="button" class="calm-pop-menu-btn" data-action="spells:restore-all-prepared"><span>✨ Restore Prepared Slots</span></button>');
      if (owned.includes('divine')) restoreBtns.push('<button type="button" class="calm-pop-menu-btn" data-action="spells:restore-all-divine"><span>✨ Restore Divine Slots</span></button>');
      if (owned.includes('spontaneous')) restoreBtns.push('<button type="button" class="calm-pop-menu-btn" data-action="spells:restore-all"><span>✨ Restore Spontaneous Slots</span></button>');
      if (owned.includes('martial')) restoreBtns.push('<button type="button" class="calm-pop-menu-btn" data-action="maneuver:recover-all"><span>↺ Recover All Maneuvers</span></button>');
      const autoRun = doc?.spellcasting?.autoRunMorningRoutine !== false;
      const html = `
        <div class="calm-pop-menu-list">
          ${restoreBtns.join('')}
          <button type="button" class="calm-pop-menu-btn" data-action="hud:short-rest"><span>☕ Short Rest (5–15 min)</span></button>
          <button type="button" class="calm-pop-menu-btn" data-action="hud:long-rest"><span>🌙 Long Rest (8 Hours)</span></button>
          <label class="calm-pop-menu-btn calm-routine-check-row" data-keep-open="1">
            <span>☀️ Auto-run Routines on Long Rest</span>
            <input type="checkbox" data-change-action="prep:toggle-auto-routine" ${autoRun ? 'checked' : ''} />
          </label>
        </div>
      `;
      _showPopover(el, 'Rest & Recovery', html);
    });

    root.Actions.register('prep:toggle-auto-routine', (el) => {
      const next = Boolean(el && el.checked);
      if (root.CharStore && typeof root.CharStore.dispatch === 'function') {
        root.CharStore.dispatch({
          type: 'spells/setAutoRunRoutines',
          payload: { autoRun: next },
          meta: { label: 'Toggle Auto-Run Morning Routines' }
        });
      }
      scheduleRender({ dirty: ['command'] });
    });

    // Top Command Bar Popovers (Routines / Matrix / Contingency)
    root.Actions.register('prep:open-routines-popover', (el, _data, ev) => {
      if (ev) ev.stopPropagation();
      const doc = _getDoc();
      const routines = Array.isArray(doc?.spellcasting?.routines) ? doc.spellcasting.routines : [];
      const rowsHtml = routines.map(r => {
        const enabled = r.enabled !== false;
        const lvl = r.effectiveSlotLevel ?? r.slotLevel ?? 1;
        const tag = r.discipline === 'noslot' ? 'No Slot' : `L${lvl}`;
        return `
          <div class="calm-e6-pop-row${!enabled ? ' is-off' : ''}">
            <div class="calm-e6-pop-main">
              <div class="calm-row-name">${_escHtml(r.spellName || r.name || 'Routine')}</div>
              <div class="calm-row-sub">${_escHtml(tag)}${r.targetWeapon ? ` · ${_escHtml(r.targetWeapon)}` : ''}${r.chosenEnergy ? ` · ${_escHtml(r.chosenEnergy)}` : ''}</div>
            </div>
            <button type="button" class="calm-tool-btn calm-tool-btn-sm${enabled ? ' active' : ''}" data-action="e6:toggle-routine" data-routine-id="${_escAttr(r.id)}" aria-pressed="${enabled ? 'true' : 'false'}">${enabled ? 'ON' : 'OFF'}</button>
            <button type="button" class="calm-row-more" data-action="e6:remove-routine" data-routine-id="${_escAttr(r.id)}" title="Remove">✕</button>
          </div>
        `;
      }).join('');
      const html = `
        <div class="calm-e6-pop-list">${rowsHtml || '<div class="calm-empty-note">No Morning Routine buffs configured yet.</div>'}</div>
        <div class="calm-pop-footer">
          <button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="e6:open-routine-modal">+ Routine</button>
          ${routines.some(r => r && r.enabled !== false) ? '<button type="button" class="calm-prep-cta-emerald calm-tool-btn-sm" data-action="e6:run-morning-routine">☀️ Run All</button>' : ''}
        </div>
      `;
      _showPopover(el, '☀️ Morning Routines', html);
    });

    root.Actions.register('prep:open-matrix-popover', (el, _data, ev) => {
      if (ev) ev.stopPropagation();
      const doc = _getDoc();
      const mat = doc?.spellcasting?.matrix && doc.spellcasting.matrix.active ? doc.spellcasting.matrix : null;
      let bodyHtml = '';
      if (!mat) {
        bodyHtml = `
          <div class="calm-empty-note">No active Spell Matrix. Cast or open a matrix to store ≤3rd-level spells for swift release.</div>
          <div class="calm-pop-footer">
            <button type="button" class="calm-tool-btn" data-action="e6:open-matrix-modal">🔷 Open Spell Matrix</button>
          </div>
        `;
      } else {
        const stored = (Array.isArray(mat.storedSpells) ? mat.storedSpells : []).filter(s => s && !s.released);
        const rows = stored.map(sp => `
          <div class="calm-e6-pop-row">
            <div class="calm-e6-pop-main">
              <div class="calm-row-name">${_escHtml(sp.spellName)}</div>
              <div class="calm-row-sub">Lvl ${_escHtml(sp.level)} · CL ${_escHtml(sp.casterLevel)}${sp.dc ? ` · DC ${_escHtml(sp.dc)}` : ''}</div>
            </div>
            <button type="button" class="calm-cast-btn calm-cast-control" data-action="e6:release-matrix-spell" data-entry-id="${_escAttr(sp.id)}">Release</button>
          </div>
        `).join('');
        bodyHtml = `
          <div class="calm-pop-subtitle">${_escHtml(stored.length)}/${_escHtml(mat.maxStored || 1)} stored${mat.lockedDamage > 0 ? ` · −${_escHtml(mat.lockedDamage)} Max HP backlash` : ''}</div>
          <div class="calm-e6-pop-list">${rows || '<div class="calm-empty-note">Matrix active — load ≤3rd-level spells below.</div>'}</div>
          <div class="calm-pop-footer">
            ${stored.length < (mat.maxStored || 1) ? '<button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="e6:open-load-matrix-modal">+ Load</button>' : ''}
            <button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="e6:dismiss-matrix">Dismiss</button>
          </div>
        `;
      }
      _showPopover(el, `🔷 ${mat?.name || 'Spell Matrix'}`, bodyHtml);
    });

    root.Actions.register('prep:open-contingency-popover', (el, _data, ev) => {
      if (ev) ev.stopPropagation();
      const doc = _getDoc();
      const list = (Array.isArray(doc?.spellcasting?.contingencies) ? doc.spellcasting.contingencies : []).filter(c => c && !c.discharged);
      const rows = list.map(c => `
        <div class="calm-e6-pop-row">
          <div class="calm-e6-pop-main">
            <div class="calm-row-name">${_escHtml(c.spellName || 'Contingency')} <span class="calm-src-tag">${_escHtml(c.kind || 'Spell')}</span></div>
            <div class="calm-row-sub">If: "${_escHtml(c.triggerText || 'Trigger')}"</div>
          </div>
          <button type="button" class="calm-cast-btn calm-cast-control" data-action="e6:trigger-contingency" data-ctg-id="${_escAttr(c.id)}">Trigger</button>
          <button type="button" class="calm-row-more" data-action="e6:remove-contingency" data-ctg-id="${_escAttr(c.id)}" title="Dismiss">✕</button>
        </div>
      `).join('');
      const bodyHtml = `
        <div class="calm-e6-pop-list">${rows || '<div class="calm-empty-note">No active contingencies set.</div>'}</div>
        <div class="calm-pop-footer">
          <button type="button" class="calm-tool-btn" data-action="e6:open-contingency-modal">+ Contingency</button>
        </div>
      `;
      _showPopover(el, '🔮 Contingencies', bodyHtml);
    });

    // Emergency Slot Stepper Popover (replaces legacy `⚙️ Slots`)
    root.Actions.register('prep:slot-stepper', (el, data, ev) => {
      if (ev) ev.stopPropagation();
      const doc = _getDoc();
      const derived = _getDerived();
      const disc = (data && data.discipline) || 'spontaneous';
      const lvl = Math.max(0, Number(data && data.level) || 0);
      const slots = _getSlotsForDiscipline(doc, derived, disc);
      const s = slots.find(x => Number(x.level) === lvl) || { level: lvl, daily: 0, used: 0 };
      const daily = Number(s.daily) || 0;
      const used = Number(s.used) || 0;
      const tempB = Number(s.tempBonus) || 0;

      let steppersHtml = '';
      if (disc === 'divine') {
        const domDaily = Number(s.domainDaily) || 0;
        const domUsed = Number(s.domainUsed) || 0;
        const regDaily = s.regularDaily !== undefined ? Number(s.regularDaily) : Math.max(0, daily - domDaily);
        const regUsed = Math.max(0, used - domUsed);
        const remReg = Math.max(0, regDaily - regUsed);
        const remDom = Math.max(0, domDaily - domUsed);
        steppersHtml = `
          <div class="calm-slot-step-row">
            <span class="calm-slot-step-lbl">Regular Slots</span>
            <div class="calm-prep-aug-grp">
              <button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="prep:adjust-slot-used" data-discipline="divine" data-level="${_escAttr(lvl)}" data-delta="1" ${remReg <= 0 ? 'disabled' : ''}>−</button>
              <span class="calm-num calm-slot-step-val">${_escHtml(remReg)}/${_escHtml(regDaily)}</span>
              <button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="prep:adjust-slot-used" data-discipline="divine" data-level="${_escAttr(lvl)}" data-delta="-1" ${regUsed <= 0 ? 'disabled' : ''}>+</button>
            </div>
          </div>
          ${domDaily > 0 ? `
            <div class="calm-slot-step-row">
              <span class="calm-slot-step-lbl">Domain Slots</span>
              <div class="calm-prep-aug-grp">
                <button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="prep:adjust-slot-used" data-discipline="divine" data-level="${_escAttr(lvl)}" data-domain="true" data-delta="1" ${remDom <= 0 ? 'disabled' : ''}>−</button>
                <span class="calm-num calm-slot-step-val">${_escHtml(remDom)}/${_escHtml(domDaily)}</span>
                <button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="prep:adjust-slot-used" data-discipline="divine" data-level="${_escAttr(lvl)}" data-domain="true" data-delta="-1" ${domUsed <= 0 ? 'disabled' : ''}>+</button>
              </div>
            </div>
          ` : ''}
        `;
      } else {
        const rem = Math.max(0, daily - used);
        steppersHtml = `
          <div class="calm-slot-step-row">
            <span class="calm-slot-step-lbl">Remaining Slots</span>
            <div class="calm-prep-aug-grp">
              <button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="prep:adjust-slot-used" data-discipline="${_escAttr(disc)}" data-level="${_escAttr(lvl)}" data-delta="1" ${rem <= 0 ? 'disabled' : ''}>−</button>
              <span class="calm-num calm-slot-step-val">${_escHtml(rem)}/${_escHtml(daily)}</span>
              <button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="prep:adjust-slot-used" data-discipline="${_escAttr(disc)}" data-level="${_escAttr(lvl)}" data-delta="-1" ${used <= 0 ? 'disabled' : ''}>+</button>
            </div>
          </div>
        `;
      }

      const html = `
        <div class="calm-slot-stepper">
          ${steppersHtml}
          <div class="calm-pop-footer">
            <span class="calm-pop-scope-note">${tempB > 0 ? `+${_escHtml(tempB)} Temp until rest` : 'Clears on Long Rest'}</span>
            <button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="prep:add-temp-slot" data-discipline="${_escAttr(disc)}" data-level="${_escAttr(lvl)}">+1 Temp Slot</button>
          </div>
        </div>
      `;
      _showPopover(el, `Lv ${lvl} Slot Adjustments`, html);
    });

    root.Actions.register('prep:adjust-slot-used', (_el, data) => {
      const disc = (data && data.discipline) || 'spontaneous';
      const lvl = Math.max(0, Number(data && data.level) || 0);
      const deltaUsed = Number(data && data.delta) || 0;
      const isDomain = data && data.domain === 'true';
      if (root.CharStore && typeof root.CharStore.dispatch === 'function') {
        root.CharStore.dispatch({
          type: 'spells/adjustSlot',
          payload: { discipline: disc, level: lvl, deltaUsed, isDomain },
          meta: { label: `Adjust Lv ${lvl} Slot` }
        });
      }
      _closePopover();
      scheduleRender({ dirty: [disc] });
    });

    root.Actions.register('prep:add-temp-slot', (_el, data) => {
      const disc = (data && data.discipline) || 'spontaneous';
      const lvl = Math.max(0, Number(data && data.level) || 0);
      if (root.CharStore && typeof root.CharStore.dispatch === 'function') {
        root.CharStore.dispatch({
          type: 'spells/adjustSlot',
          payload: { discipline: disc, level: lvl, deltaTempBonus: 1 },
          meta: { label: `+1 Temp Lv ${lvl} Slot` }
        });
      }
      _closePopover();
      scheduleRender({ dirty: [disc] });
    });

    root.Actions.register('prep:set-cast-state', (_el, data) => {
      const disc = (data && data.discipline) === 'divine' ? 'divine' : 'prepared';
      const idx = Number(data && data.idx);
      const isCast = (data && data.isCast) === 'true';
      if (root.CharStore && typeof root.CharStore.dispatch === 'function') {
        root.CharStore.dispatch({
          type: 'spells/setCastState',
          payload: { discipline: disc, index: idx, instanceId: data?.instanceId || '', isCast },
          meta: { label: isCast ? 'Mark Spell Cast' : 'Restore Spell Copy' }
        });
      }
      _closePopover();
      scheduleRender({ dirty: [disc] });
    });

    // Canonical `ⓘ` / Row-Click Info Popovers (with `🛠️ Open in Rule Crafter`)
    root.Actions.register('prep:spell-info', (el, data, ev) => {
      if (ev) ev.stopPropagation();
      const doc = _getDoc();
      const disc = (data && data.discipline) || 'prepared';
      const list = disc === 'prepared'
        ? (doc?.spellcasting?.preparedSpells || [])
        : (disc === 'divine' ? (doc?.spellcasting?.divineSpells || []) : (doc?.spellcasting?.knownSpells || doc?.spellcasting?.spellsKnown || []));
      let resolvedIdx = Number(data && data.idx);
      if (data && data.instanceId) {
        const byInst = list.findIndex(x => x && x.instanceId === data.instanceId);
        if (byInst >= 0) resolvedIdx = byInst;
      }
      const sp = list[resolvedIdx];
      if (!sp) return;

      const mm = _getSpellMmInfo(sp);
      const discCl = disc === 'prepared'
        ? (_fn('getPreparedCasterInfo') ? root.getPreparedCasterInfo().cl : 1)
        : (disc === 'divine'
          ? (_fn('getDivineCasterInfo') ? root.getDivineCasterInfo().cl : 1)
          : (_fn('getCasterInfo') ? root.getCasterInfo().cl : 1));
      const cl = _fn('getSpellEffectiveCl') ? root.getSpellEffectiveCl(sp, discCl || 1) : (Number(doc?.level) || 1);
      const dc = _getRowSaveDc(sp, mm.effectiveSpellLevel, disc, resolvedIdx);
      const params = _fn('getSpellCriticalParams') ? root.getSpellCriticalParams(sp) : {};
      const preferredClass = disc === 'divine' ? 'Cleric' : (disc === 'prepared' ? 'Wizard' : 'Sorcerer');

      const html = (root.UI && root.UI.Calm && typeof root.UI.Calm.buildSpellInfoPopoverHtml === 'function')
        ? root.UI.Calm.buildSpellInfoPopoverHtml(sp, {
            doc, cl, dc, mm, params, preferredClass,
            showCrafterLink: true,
            crafterKind: 'spell',
            index: resolvedIdx,
            discipline: disc
          })
        : `<div class="calm-pop-desc">${_escHtml(sp.description || sp.shortDescription || '')}</div>`;
      _showPopover(el, `🔮 ${sp.name || 'Spell'}`, html);
    });

    root.Actions.register('prep:sb-info', (el, data, ev) => {
      if (ev) ev.stopPropagation();
      const doc = _getDoc();
      const eId = String((data && data.entryId) || '');
      const e = (doc?.spellcasting?.spellbook || []).find(x => x && String(x.entryId || '') === eId);
      if (!e) return;
      const cl = _fn('getPreparedCasterInfo') ? root.getPreparedCasterInfo().cl : (Number(doc?.level) || 1);
      const dc = _getRowSaveDc(e, Number(e.level) || 0, 'prepared');
      const html = (root.UI && root.UI.Calm && typeof root.UI.Calm.buildSpellInfoPopoverHtml === 'function')
        ? root.UI.Calm.buildSpellInfoPopoverHtml(e, {
            doc, cl, dc, preferredClass: 'Wizard',
            showCrafterLink: true,
            crafterKind: 'spell'
          })
        : `<div class="calm-pop-desc">${_escHtml(e.description || e.shortDescription || '')}</div>`;
      _showPopover(el, `📘 ${e.name || 'Spellbook'}`, html);
    });

    root.Actions.register('prep:maneuver-info', (el, data, ev) => {
      if (ev) ev.stopPropagation();
      const doc = _getDoc();
      const tob = doc?.tomeOfBattle || {};
      const pool = data && data.pool;
      const idx = Number(data && data.idx);
      const list = pool === 'readied' ? (tob.readiedManeuvers || []) : (pool === 'stance' ? (tob.stancesKnown || []) : (tob.maneuversKnown || []));
      const m = list[idx];
      if (!m) return;
      const hyd = (root.UI && root.UI.Calm) ? root.UI.Calm.hydrateEntry(m, doc, 'Maneuver') : m;
      const sum = (root.UI && root.UI.Calm) ? root.UI.Calm.summarizeBlocks(hyd, { doc, kind: 'Maneuver' }) : { fullChips: [] };
      const desc = String(hyd.description || hyd.shortDescription || hyd.benefit || hyd.notes || 'Tome of Battle entry.');
      const html = `
        <div class="calm-pop-subtitle">${_escHtml(hyd.discipline || 'Martial')} · ${_escHtml(pool === 'stance' ? 'Stance' : (hyd.type || 'Maneuver'))}</div>
        <div class="calm-pop-meta-grid">
          <span class="calm-pop-meta-lbl">Level</span><span class="calm-pop-meta-val">${_escHtml(hyd.level || 1)}</span>
          <span class="calm-pop-meta-lbl">Initiation</span><span class="calm-pop-meta-val">${_escHtml(hyd.action || (pool === 'stance' ? '1 swift action' : '1 standard action'))}</span>
        </div>
        ${sum.fullChips.length > 0 ? `<div class="calm-pop-blocks">${sum.fullChips.map(c => `<span class="calm-pop-block-chip">${_escHtml(c)}</span>`).join('')}</div>` : ''}
        <div class="calm-pop-desc">${_escHtml(desc)}</div>
        <div class="calm-pop-footer">
          <span class="calm-pop-scope-note">Editing for this character</span>
          <button type="button" class="calm-tool-btn" data-action="crafter:open" data-entity-kind="maneuver" data-entity-id="${_escAttr(hyd.id || m.baseEntryId || '')}" data-entity-name="${_escAttr(hyd.name || m.name || '')}">🛠️ Open in Rule Crafter</button>
        </div>
      `;
      _showPopover(el, `⚔️ ${m.name || 'Maneuver'}`, html);
    });

    root.Actions.register('prep:subsys-info', (el, data, ev) => {
      if (ev) {
        if (ev.target && ev.target.closest && ev.target.closest('button, select, input, a')) return;
        ev.stopPropagation();
      }
      const doc = _getDoc();
      const derived = _getDerived();
      const disc = (data && data.discipline) || 'psionics';
      const idx = Number(data && data.idx);
      const snap = _fn('getSubsystemSnapshot') ? root.getSubsystemSnapshot(disc, doc, derived) : {};
      const listMap = {
        psionics: { list: snap.powers || [], kind: 'psionic', crafterKind: 'psionic' },
        incarnum: { list: snap.soulmelds || [], kind: 'Soulmeld', crafterKind: 'incarnum' },
        pact: { list: snap.vestiges || [], kind: 'Vestige', crafterKind: 'pactmagic' },
        shadow: { list: snap.mysteries || [], kind: 'Mystery', crafterKind: 'shadowmagic' },
        truenaming: { list: snap.utterances || [], kind: 'Utterance', crafterKind: 'truenaming' }
      };
      const cfg = listMap[disc];
      const item = cfg && cfg.list[idx];
      if (!item) return;
      const hyd = (root.UI && root.UI.Calm) ? root.UI.Calm.hydrateEntry(item, doc, cfg.kind) : item;
      const sum = (root.UI && root.UI.Calm) ? root.UI.Calm.summarizeBlocks(hyd, { doc, kind: cfg.kind }) : { fullChips: [] };
      const desc = String(hyd.description || hyd.shortDescription || hyd.benefit || 'Subsystem entry.');
      const html = `
        <div class="calm-pop-meta-grid">
          <span class="calm-pop-meta-lbl">Level / Tier</span><span class="calm-pop-meta-val">${_escHtml(hyd.level || hyd.vestigeLevel || hyd.tier || '—')}</span>
          <span class="calm-pop-meta-lbl">Source</span><span class="calm-pop-meta-val">${_escHtml(hyd.source || 'SRD')}</span>
        </div>
        ${sum.fullChips.length > 0 ? `<div class="calm-pop-blocks">${sum.fullChips.map(c => `<span class="calm-pop-block-chip">${_escHtml(c)}</span>`).join('')}</div>` : ''}
        <div class="calm-pop-desc">${_escHtml(desc)}</div>
        <div class="calm-pop-footer">
          <span class="calm-pop-scope-note">Editing for this character</span>
          <button type="button" class="calm-tool-btn" data-action="crafter:open" data-entity-kind="${_escAttr(cfg.crafterKind)}" data-entity-id="${_escAttr(hyd.id || item.baseEntryId || '')}" data-entity-name="${_escAttr(hyd.name || item.name || '')}">🛠️ Open in Rule Crafter</button>
        </div>
      `;
      _showPopover(el, item.name || 'Entry', html);
    });

    root.Actions.register('prep:atwill-info', (el, data, ev) => {
      if (ev) ev.stopPropagation();
      const doc = _getDoc();
      const kind = (data && data.kind) || 'feat';
      const name = String((data && data.name) || '');
      const id = String((data && data.id) || '');
      const hyd = (root.UI && root.UI.Calm) ? root.UI.Calm.hydrateEntry({ id, name }, doc, kind === 'spell' ? 'Spell' : 'Feat') : { id, name };
      const cl = Number(doc?.level) || 1;
      const html = (kind === 'spell' && root.UI && root.UI.Calm)
        ? root.UI.Calm.buildSpellInfoPopoverHtml(hyd, { doc, cl, showCrafterLink: true, crafterKind: 'spell' })
        : `
          <div class="calm-pop-desc">${_escHtml(hyd.description || hyd.benefit || hyd.shortDescription || 'At-will ability.')}</div>
          <div class="calm-pop-footer">
            <span class="calm-pop-scope-note">Editing for this character</span>
            <button type="button" class="calm-tool-btn" data-action="crafter:open" data-entity-kind="${_escAttr(kind)}" data-entity-id="${_escAttr(hyd.id || id)}" data-entity-name="${_escAttr(hyd.name || name)}">🛠️ Open in Rule Crafter</button>
          </div>
        `;
      _showPopover(el, name || 'Ability', html);
    });

    // Mutation-only `⋯` Row Menus
    root.Actions.register('prep:row-more', (el, data, ev) => {
      if (ev) ev.stopPropagation();
      const doc = _getDoc();
      const disc = (data && data.discipline) || 'prepared';
      const isDom = data && data.domain === 'true';
      const list = disc === 'prepared'
        ? (doc?.spellcasting?.preparedSpells || [])
        : (disc === 'divine' ? (doc?.spellcasting?.divineSpells || []) : (doc?.spellcasting?.knownSpells || doc?.spellcasting?.spellsKnown || []));
      let resolvedIdx = Number(data && data.idx);
      if (data && data.instanceId) {
        const byInst = list.findIndex(x => x && x.instanceId === data.instanceId);
        if (byInst >= 0) resolvedIdx = byInst;
      }
      const sp = list[resolvedIdx];
      if (!sp) return;

      const items = [];
      const ownedMetaList = (root.RuleEngine && typeof root.RuleEngine.getOwnedMetamagicFeats === 'function')
        ? root.RuleEngine.getOwnedMetamagicFeats(doc)
        : [];
      const hasMetaOption = (Array.isArray(ownedMetaList) && ownedMetaList.length > 0) || (Array.isArray(sp.metamagic) && sp.metamagic.length > 0);
      if (disc === 'prepared' || disc === 'divine') {
        const isSpent = Boolean(sp.isCast || sp.cast);
        items.push(`<button type="button" class="calm-pop-menu-btn" data-action="prep:set-cast-state" data-discipline="${_escAttr(disc)}" data-idx="${_escAttr(resolvedIdx)}" data-instance-id="${_escAttr(sp.instanceId || '')}" data-is-cast="${isSpent ? 'false' : 'true'}"><span>${isSpent ? '↺ Restore (Uncast)' : '✓ Mark Cast (Expend)'}</span></button>`);
        if (hasMetaOption) {
          items.push(`<button type="button" class="calm-pop-menu-btn" data-action="spells:edit-metamagic" data-discipline="${_escAttr(disc)}" data-idx="${_escAttr(resolvedIdx)}" data-instance-id="${_escAttr(sp.instanceId || '')}"><span>✨ Edit Metamagic</span></button>`);
        }
      }
      if (disc === 'divine' && !isDom) {
        const spontProf = _fn('getDivineSpontaneousProfile') ? root.getDivineSpontaneousProfile(doc) : { canConvert: false };
        const divInfo = _fn('getDivineCasterInfo') ? root.getDivineCasterInfo() : { cl: 1 };
        const mm = _getSpellMmInfo(sp);
        const convFn = _fn('getDivineSpontaneousTargetInfo');
        const convInfo = (spontProf.canConvert && convFn) ? convFn(mm.effectiveSlotLevel, divInfo.cl, spontProf.conversionType) : null;
        if (convInfo) {
          items.push(`<button type="button" class="calm-pop-menu-btn" data-action="spells:cast-cleric-spontaneous" data-idx="${_escAttr(resolvedIdx)}"><span>✨ Convert: ${_escHtml(convInfo.shortLabel)}</span></button>`);
        }
      }
      const routines = Array.isArray(doc?.spellcasting?.morningRoutines) ? doc.spellcasting.morningRoutines : [];
      const spNorm = String(sp.name || '').toLowerCase().trim();
      const existingRoutine = routines.find(r => r && String(r.spellName || '').toLowerCase().trim() === spNorm);
      items.push(`<button type="button" class="calm-pop-menu-btn" data-action="prep:toggle-routine" data-menu-routine="1" data-discipline="${_escAttr(disc)}" data-idx="${_escAttr(resolvedIdx)}" data-spell-name="${_escAttr(sp.name || '')}" data-level="${_escAttr(_getSpellMmInfo(sp).effectiveSlotLevel)}"><span>☀️ ${existingRoutine ? 'Remove from Routine' : 'Add to Morning Routine'}</span></button>`);
      const delAction = disc === 'prepared' ? 'spells:delete-prepared' : (disc === 'divine' ? 'spells:delete-divine' : 'spells:delete-known');
      items.push(`<button type="button" class="calm-pop-menu-btn" data-action="${_escAttr(delAction)}" data-idx="${_escAttr(resolvedIdx)}"><span>🗑️ Remove</span></button>`);
      _showPopover(el, sp.name || 'Spell Options', `<div class="calm-pop-menu-list">${items.join('')}</div>`);
    });

    root.Actions.register('prep:toggle-routine', (_el, data) => {
      _closePopover();
      const doc = _getDoc();
      const spName = String(data?.spellName || '').trim();
      const discipline = String(data?.discipline || 'prepared').trim();
      const slotLevel = Number(data?.level) || 0;
      const routines = Array.isArray(doc?.spellcasting?.morningRoutines) ? doc.spellcasting.morningRoutines : [];
      const existingRoutine = routines.find(r => r && String(r.spellName || '').toLowerCase().trim() === spName.toLowerCase());
      if (existingRoutine && root.CharStore && typeof root.CharStore.dispatch === 'function') {
        root.CharStore.dispatch({
          type: 'spells/removeRoutine',
          payload: { id: existingRoutine.id },
          meta: { label: `Remove Morning Routine: ${spName}` }
        });
        if (typeof root.renderAll === 'function') root.renderAll({ skipRecompute: true });
      } else if (typeof document !== 'undefined') {
        document.dispatchEvent(new CustomEvent('e6:open-modal', {
          detail: { kind: 'routine', preset: { spellName: spName, discipline, slotLevel } }
        }));
      }
    });

    root.Actions.register('prep:sb-more', (el, data, ev) => {
      if (ev) ev.stopPropagation();
      const doc = _getDoc();
      const eId = String((data && data.entryId) || '');
      const e = (doc?.spellcasting?.spellbook || []).find(x => x && String(x.entryId || '') === eId);
      if (!e) return;
      const ownedMeta = root.RuleEngine && typeof root.RuleEngine.getOwnedMetamagicFeats === 'function'
        ? root.RuleEngine.getOwnedMetamagicFeats(doc).length
        : 0;
      const items = [
        ownedMeta > 0 ? `<button type="button" class="calm-pop-menu-btn" data-action="spells:prepare-from-spellbook-meta" data-entry-id="${_escAttr(eId)}"><span>✨ Prepare +Metamagic</span></button>` : '',
        `<button type="button" class="calm-pop-menu-btn" data-action="spells:toggle-spell-mastery" data-entry-id="${_escAttr(eId)}"><span>⭐ ${_escHtml(e.spellMastery ? 'Remove Mastery' : 'Spell Mastery')}</span></button>`,
        `<button type="button" class="calm-pop-menu-btn" data-action="spells:remove-from-spellbook" data-entry-id="${_escAttr(eId)}"><span>🗑️ Remove from Spellbook</span></button>`
      ].filter(Boolean).join('');
      _showPopover(el, e.name || 'Spellbook', `<div class="calm-pop-menu-list">${items}</div>`);
    });

    root.Actions.register('prep:maneuver-more', (el, data, ev) => {
      if (ev) ev.stopPropagation();
      const pool = data && data.pool;
      const nm = String((data && data.name) || '');
      const isStance = pool === 'stance';
      const items = [
        pool === 'readied' ? `<button type="button" class="calm-pop-menu-btn" data-action="spells:toggle-maneuver-readied" data-name="${_escAttr(escape(nm))}"><span>⚔️ Unready from Deck</span></button>` : '',
        `<button type="button" class="calm-pop-menu-btn" data-action="spells:delete-maneuver" data-name="${_escAttr(escape(nm))}" data-stance="${isStance ? 'true' : 'false'}"><span>🗑️ Forget</span></button>`
      ].filter(Boolean).join('');
      _showPopover(el, nm || 'Maneuver', `<div class="calm-pop-menu-list">${items}</div>`);
    });

    // Shared `⚙️ Layout` Popover
    function _refreshLayoutPopover(doc, anchorEl) {
      const anchor = anchorEl || _layoutPopoverAnchor || document.querySelector('[data-action="prep:layout-menu"]');
      if (!anchor) return;
      _layoutPopoverAnchor = anchor;
      const cfg = _getCardLayout(doc);
      const avail = _getAvailableCardIds(doc);
      const availSet = new Set(avail);
      const activeOrder = cfg.order.filter(id => availSet.has(id));
      const previewItems = DISC_META
        .filter(m => m.key !== 'atWill' && !availSet.has(m.key))
        .map(m => ({ id: m.key, icon: m.icon, label: m.short, active: false }));
      const grid = document.getElementById('calm-prep-cards-grid');
      const disableHalf = Boolean(grid && grid.clientWidth > 0 && grid.clientWidth < 860);

      const html = (root.UI && root.UI.Calm && root.UI.Calm.Layout)
        ? root.UI.Calm.Layout.buildPopoverHtml({
            prefix: 'prep',
            visibleOrder: activeOrder,
            spans: cfg.spans,
            hidden: cfg.hidden,
            cardMeta: CARD_META,
            allowHide: true,
            disableHalf,
            previewItems
          })
        : '';
      _showPopover(anchor, '⚙️ Prep Layout', html, 360, 'layout');
    }

    root.Actions.register('prep:layout-menu', (el) => {
      if (_prepPopover && _prepPopover.isOpenKind('layout')) { _closePopover(); return; }
      const doc = _getDoc();
      if (!doc) return;
      _refreshLayoutPopover(doc, el);
    });

    root.Actions.register('prep:layout-move', (_el, data) => {
      const doc = _getDoc();
      const cardId = data && data.cardId;
      const dir = Number(data && data.dir) || 0;
      if (!doc || !cardId || !dir) return;
      const cfg = _getCardLayout(doc);
      const avail = _getAvailableCardIds(doc);
      const visOrder = cfg.order.filter(id => avail.includes(id));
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
      render(avail);
      _refreshLayoutPopover(doc, null);
    });

    root.Actions.register('prep:layout-span', (_el, data) => {
      const doc = _getDoc();
      const cardId = data && data.cardId;
      const span = (data && data.span) === 'half' ? 'half' : 'full';
      if (!doc || !DEFAULT_PREP_ORDER.includes(cardId)) return;
      const cfg = _getCardLayout(doc);
      cfg.spans[cardId] = span;
      _saveCardLayout(doc, cfg);
      render([cardId]);
      _refreshLayoutPopover(doc, null);
    });

    root.Actions.register('prep:layout-toggle', (_el, data) => {
      const doc = _getDoc();
      const cardId = data && data.cardId;
      if (!doc || !DEFAULT_PREP_ORDER.includes(cardId)) return;
      const cfg = _getCardLayout(doc);
      const hid = new Set(cfg.hidden || []);
      if (hid.has(cardId)) {
        hid.delete(cardId);
      } else {
        hid.add(cardId);
        // If this was a preview-only card, hiding removes preview too
        cfg.preview = (cfg.preview || []).filter(id => id !== cardId);
      }
      cfg.hidden = Array.from(hid);
      _saveCardLayout(doc, cfg);
      render([cardId]);
      _refreshLayoutPopover(doc, null);
    });

    root.Actions.register('prep:layout-preview', (_el, data) => {
      const doc = _getDoc();
      const cardId = data && data.cardId;
      if (!doc || !DEFAULT_PREP_ORDER.includes(cardId)) return;
      const cfg = _getCardLayout(doc);
      const prev = new Set(cfg.preview || []);
      if (prev.has(cardId)) prev.delete(cardId);
      else prev.add(cardId);
      cfg.preview = Array.from(prev);
      cfg.hidden = (cfg.hidden || []).filter(id => id !== cardId);
      _saveCardLayout(doc, cfg);
      render([cardId]);
      _refreshLayoutPopover(doc, null);
    });

    root.Actions.register('prep:layout-reset', () => {
      const doc = _getDoc();
      if (!doc) return;
      _saveCardLayout(doc, { order: DEFAULT_PREP_ORDER.slice(), spans: {}, hidden: [], preview: [] });
      scheduleRender();
      _refreshLayoutPopover(doc, null);
    });
  }

  function _init() {
    _syncOwnership();
    _registerActions();

    if (root.Sheet && root.Sheet.regions) {
      root.Sheet.regions.register('calm.prep', {
        slices: ['spells', 'maneuvers', 'abilities', 'effects', 'inventory', '*'],
        render: (payload) => {
          const sl = Array.isArray(payload && payload.slices) ? payload.slices : ['*'];
          if (sl.includes('*') || sl.some(s => s === 'spells' || s === 'maneuvers' || s === 'abilities' || s === 'effects' || s === 'inventory')) {
            scheduleRender();
          }
        }
      });
    }

    if (typeof document !== 'undefined') {
      // Drag-and-drop reorder inside `⚙️ Prep Layout`
      let _dragCardId = null;
      document.addEventListener('dragstart', (ev) => {
        const row = ev.target && ev.target.closest ? ev.target.closest('#calm-prep-popover .calm-layout-row[data-layout-card-id]') : null;
        if (!row) return;
        _dragCardId = row.getAttribute('data-layout-card-id');
        row.classList.add('is-dragging');
        if (ev.dataTransfer) {
          ev.dataTransfer.effectAllowed = 'move';
          try { ev.dataTransfer.setData('text/plain', _dragCardId || ''); } catch (err) {
            if (typeof root.reportError === 'function') root.reportError('sheet_prep:dragData', err);
          }
        }
      });
      document.addEventListener('dragover', (ev) => {
        if (!_dragCardId) return;
        const row = ev.target && ev.target.closest ? ev.target.closest('#calm-prep-popover .calm-layout-row[data-layout-card-id]') : null;
        if (!row) return;
        ev.preventDefault();
        row.classList.add('is-drop-target');
      });
      document.addEventListener('dragleave', (ev) => {
        const row = ev.target && ev.target.closest ? ev.target.closest('#calm-prep-popover .calm-layout-row[data-layout-card-id]') : null;
        if (row) row.classList.remove('is-drop-target');
      });
      document.addEventListener('dragend', () => {
        _dragCardId = null;
        document.querySelectorAll('#calm-prep-popover .calm-layout-row').forEach(r => r.classList.remove('is-dragging', 'is-drop-target'));
      });
      document.addEventListener('drop', (ev) => {
        const row = ev.target && ev.target.closest ? ev.target.closest('#calm-prep-popover .calm-layout-row[data-layout-card-id]') : null;
        if (!row || !_dragCardId) return;
        ev.preventDefault();
        const targetId = row.getAttribute('data-layout-card-id');
        const srcId = _dragCardId;
        _dragCardId = null;
        document.querySelectorAll('#calm-prep-popover .calm-layout-row').forEach(r => r.classList.remove('is-dragging', 'is-drop-target'));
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
        root.Actions.invoke('prep:layout-menu', _layoutPopoverAnchor || document.querySelector('[data-action="prep:layout-menu"]'));
      });
    }

    if (typeof window !== 'undefined') {
      window.addEventListener('resize', () => {
        _syncOwnership();
        if (_isPrepLensActive()) scheduleRender();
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

  const prepApi = {
    render,
    scheduleRender,
    syncOwnership: _syncOwnership
  };

  if (root && root.Sheet) {
    root.Sheet.prep = prepApi;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = prepApi;
  }
})(typeof window !== 'undefined' ? window : globalThis);
