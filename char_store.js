/**
 * ============================================================================
 * JOYFUL-FERMI D&D 3.5e — CHARACTER STORE & UNDO/REDO ENGINE (Phase R1)
 * ============================================================================
 * Single-state container (`doc`, `session`, `ui`, `sheet`) with:
 *   1. Pure `RuleEngine.deriveSheet` memoization & Strangler Fig write-back
 *   2. Deterministic 20-step Undo/Redo ring buffer (`Ctrl+Z` / `Ctrl+Y`)
 *   3. Fine-grained Region Subscription (`mountRegion` / `notifyRegions`)
 *   4. Local-only combat session persistence (`dnd35_session_<charId>`)
 * ============================================================================
 */
(function (root) {
  'use strict';

  const MAX_HISTORY_STEPS = 20;

  // V2 type a feat-list reference resolves against: UA traits ("🧬 [Trait] Name") and Complete Scoundrel
  // skill tricks ("💪 [Skill Trick] Name") live in the feat lists but are their own record types.
  const FEAT_REF_TYPES = ['Feat', 'Trait', 'Skill Trick'];
  function featRefTypeOf(f) {
    if (f && typeof f === 'object' && (f.type === 'Trait' || f.type === 'Skill Trick')) return f.type;
    const s = String(typeof f === 'string' ? f : '');
    if (s.includes('[Trait]')) return 'Trait';
    if (s.includes('[Skill Trick]')) return 'Skill Trick';
    return 'Feat';
  }

  // Names of every feat the character references (doc.feats[] objects/strings + levelProgression[].feats),
  // limited to one V2 type ('Feat' by default; 'Trait' / 'Skill Trick' for those rows).
  function collectFeatRefNames(doc, refType = 'Feat') {
    const out = new Set();
    const add = (f) => {
      if (featRefTypeOf(f) !== refType) return;
      const raw = typeof f === 'string' ? f : (f && (f.name || f.featName));
      // levelProgression stores display strings such as "🎖️ Aberration Banemagic" / "🌟 [Homebrew] Name"
      // (same cleanup as char_progression cleanFeatNameString)
      const n = String(raw || '').replace(/^[^A-Za-z0-9(]+(\[.*?\])?\s*/, '').trim();
      if (n) out.add(n);
    };
    if (doc && Array.isArray(doc.feats)) doc.feats.forEach(add);
    if (doc && Array.isArray(doc.levelProgression)) {
      doc.levelProgression.forEach((row) => { if (row && Array.isArray(row.feats)) row.feats.forEach(add); });
    }
    return Array.from(out);
  }

  // Class names the character has levels in (levelProgression[].className; doc.classes "Fighter 3 / Alienist 2"
  // for characters without a progression). Classes from lazy chunks (SRD import P4) are snapshotted like feats.
  function collectClassRefNames(doc) {
    const out = new Set();
    if (doc && Array.isArray(doc.levelProgression)) {
      doc.levelProgression.forEach((row) => { const n = String((row && row.className) || '').trim(); if (n) out.add(n); });
    }
    if (out.size === 0 && doc && typeof doc.classes === 'string') {
      doc.classes.split('/').forEach((part) => { const n = part.replace(/\s+\d+\s*$/, '').trim(); if (n) out.add(n); });
    }
    return Array.from(out);
  }

  // Names in the character's spell lists and buffs. Psionic powers live in the lazy srd_powers.json, so a power
  // the character knows or has active is snapshotted like a feat; names that are not powers never match a Power row.
  function collectPowerRefNames(doc) {
    const out = new Set();
    const add = (e) => { const n = String(typeof e === 'string' ? e : ((e && e.name) || '')).trim(); if (n) out.add(n); };
    const sc = (doc && doc.spellcasting) || {};
    [doc && doc.spells, doc && doc.buffs, sc.knownSpells, sc.preparedSpells, sc.divineSpells].forEach((list) => {
      if (Array.isArray(list)) list.forEach(add);
    });
    return Array.from(out);
  }

  // Every lazy-chunk reference type the character can hold: feat-list rows, class levels, psionic powers and
  // spells from lazy chunks (srd_spells_splat.json, e.g. Dragon Magic). The same spell-list and buff names are
  // matched against Power rows and Spell rows; only rows that live in a lazy chunk are snapshotted.
  function collectSrdRefGroups(doc) {
    const spellListNames = collectPowerRefNames(doc);
    return FEAT_REF_TYPES.map(t => ({ t, names: collectFeatRefNames(doc, t) }))
      .concat([{ t: 'Class', names: collectClassRefNames(doc) }, { t: 'Power', names: spellListNames }, { t: 'Spell', names: spellListNames }]);
  }

  function resolveRuleEngine() {
    if (typeof root !== 'undefined' && root.RuleEngine) return root.RuleEngine;
    if (typeof RuleEngine !== 'undefined') return RuleEngine;
    if (typeof require === 'function') {
      try { return require('./rule_engine.js'); } catch (_) {}
    }
    return null;
  }

  function createDefaultSession() {
    return {
      round: 1,
      actionEconomy: {
        standard: false,
        move: false,
        swift: false,
        fullRound: false,
        immediate: false
      },
      cooldowns: {},
      lastOutcome: null
    };
  }

  function getSessionStorageKey(doc) {
    const id = (doc && (doc.id || doc.name)) ? String(doc.id || doc.name).toLowerCase().replace(/[^a-z0-9_-]+/g, '_') : 'default';
    return `dnd35_session_${id}`;
  }

  function loadSessionFromStorage(doc) {
    if (typeof localStorage === 'undefined' || !localStorage) return createDefaultSession();
    try {
      const raw = localStorage.getItem(getSessionStorageKey(doc));
      if (!raw) return createDefaultSession();
      const parsed = JSON.parse(raw);
      return Object.assign(createDefaultSession(), parsed || {});
    } catch (_) {
      return createDefaultSession();
    }
  }

  function saveSessionToStorage(doc, session) {
    if (typeof localStorage === 'undefined' || !localStorage || !doc) return;
    try {
      localStorage.setItem(getSessionStorageKey(doc), JSON.stringify(session || createDefaultSession()));
    } catch (err) {
      if (typeof root.reportError === 'function') root.reportError('char_store:saveSession', err);
    }
  }

  function applySheetModeToDom(rawMode) {
    const mode = ['both', 'play', 'build'].includes(String(rawMode || '').toLowerCase().trim())
      ? String(rawMode).toLowerCase().trim()
      : 'both';
    if (typeof document !== 'undefined' && document.body) {
      document.body.dataset.sheetMode = mode;
      ['play', 'build', 'both'].forEach(function (m) {
        const btn = document.getElementById('btn-sheet-mode-' + m);
        if (!btn) return;
        if (m === mode) {
          btn.classList.add('bg-indigo-600', 'text-white', 'shadow');
          btn.classList.remove('text-slate-400', 'hover:text-white');
        } else {
          btn.classList.remove('bg-indigo-600', 'text-white', 'shadow');
          btn.classList.add('text-slate-400', 'hover:text-white');
        }
      });
    }
  }

  const _state = {
    doc: null,
    session: createDefaultSession(),
    ui: {
      activeTab: 'tab-combat',
      mode: 'both'
    },
    sheet: null
  };

  let _sheetDirty = true;
  let _isRestoringHistory = false;
  let _lastTacticalOptions = {};
  let _lastOutcome = null;
  let _txDepth = 0;
  let _tx = null;
  let _docVersion = 0;
  const _undoStack = [];
  const _redoStack = [];
  const _regions = new Map();
  const _customReducers = new Map();

  const ABORTED_OUTCOME_STATUSES = new Set([
    'not_found',
    'exhausted_daily',
    'exhausted_qty',
    'exhausted_slot',
    'exhausted_pool',
    'invalid_payload',
    'empty_slot',
    'no_target_slot',
    'no_daily_charges',
    'charges_exhausted',
    'no_slots_remaining',
    'already_cast',
    'already_exists',
    'max_readied_reached',
    'quota_full',
    'locked_mode',
    'max_rank_cap',
    'rank_cap_reached',
    'min_level_reached',
    'level_1_locked',
    'class_max_level_reached',
    'sequential_activation_required',
    'sequential_deactivation_required',
    'slot_level_exceeded',
    'duplicate_metamagic',
    'duplicate_metamagic_transform',
    'no_active_matrix',
    'matrix_full',
    'ineligible_spell',
    'swift_action_unavailable',
    'nothing_to_release',
    'companion_level_exceeded',
    'crafted_hd_cap_reached',
    'sequence_not_supported',
    'trigger_not_supported',
    'max_one_rod_per_spell',
    'rod_spell_level_exceeded',
    'invalid_subsystem',
    'duplicate_entry',
    'cap_exceeded',
    'insufficient_pp',
    'illegal_chakra_slot',
    'chakra_slot_occupied',
    'no_uses_left',
    'uses_exhausted',
    'utterance_failed',
    'ineligible_metamagic',
    'prohibited_school',
    'invalid_heighten',
    'metamagic_feat_missing',
    'lower_cl_conflict'
  ]);

  const PREVIEWABLE_ACTIONS = new Set([
    'combat/toggleTacticalMod',
    'combat/adjustPowerAttack',
    'combat/adjustCombatExpertise',
    'combat/setActiveMode',
    'combat/selectWeaponMode',
    'combat/switchWeaponSet',
    'combat/setOffHand',
    'combat/toggleBuff',
    'combat/addBuff',
    'combat/acceptIncomingBuff',
    'combat/advanceRound',
    'hud/adjustHp',
    'spells/castSpell',
    'progression/adjustAbility'
  ]);

  function isAbortedOutcome(outcome) {
    return Boolean(outcome && outcome.status && ABORTED_OUTCOME_STATUSES.has(outcome.status));
  }

  function _projectPreviewState(doc, sheet) {
    const hp = (doc && doc.hp) || {};
    const ac = (sheet && sheet.ac) || {};
    const saves = (sheet && sheet.saves) || {};
    const tac = (doc && doc.tactical) || {};
    const ab = (doc && doc.abilities) || {};
    const activeBuffs = Array.isArray(doc && doc.buffs)
      ? doc.buffs.filter((b) => b && b.active !== false).map((b) => String(b.name || b.id || 'Buff'))
      : [];
    return {
      hpCurrent: Number(hp.current) || 0,
      hpTemp: Math.max(0, Number(hp.temp) || 0),
      hpMax: Math.max(1, Number(hp.max) || 1),
      acTotal: Number(ac.total ?? (doc && doc.ac) ?? 10) || 10,
      acTouch: Number(ac.touch ?? 10) || 10,
      acFlatFooted: Number(ac.flatFooted ?? 10) || 10,
      fort: Number(saves.fort?.total ?? saves.fort ?? 0) || 0,
      ref: Number(saves.ref?.total ?? saves.ref ?? 0) || 0,
      will: Number(saves.will?.total ?? saves.will ?? 0) || 0,
      init: Number(sheet?.initiative?.total ?? sheet?.init ?? 0) || 0,
      speed: Number(sheet?.speed?.land ?? sheet?.speed ?? 30) || 30,
      round: Number(doc?.combatRound ?? doc?.round ?? 1) || 1,
      powerAttack: Math.max(0, Number(tac.powerAttack) || 0),
      combatExpertise: Math.max(0, Number(tac.combatExpertise) || 0),
      charge: Boolean(tac.charge),
      flanking: Boolean(tac.flanking),
      fightingDefensively: Boolean(tac.fightingDefensively),
      totalDefense: Boolean(tac.totalDefense),
      activeWeaponSet: Number(doc?.activeWeaponSet || (tac.weaponSets?.activeSet === 2 ? 2 : 1)),
      activeBuffsKey: activeBuffs.join('|'),
      activeBuffCount: activeBuffs.length,
      str: Number(doc?.baseAbilities?.str ?? ab.str?.base ?? ab.str ?? 10) || 10,
      dex: Number(doc?.baseAbilities?.dex ?? ab.dex?.base ?? ab.dex ?? 10) || 10,
      con: Number(doc?.baseAbilities?.con ?? ab.con?.base ?? ab.con ?? 10) || 10,
      int: Number(doc?.baseAbilities?.int ?? ab.int?.base ?? ab.int ?? 10) || 10,
      wis: Number(doc?.baseAbilities?.wis ?? ab.wis?.base ?? ab.wis ?? 10) || 10,
      cha: Number(doc?.baseAbilities?.cha ?? ab.cha?.base ?? ab.cha ?? 10) || 10
    };
  }

  function _diffPreviewProjections(before, after) {
    const FIELDS = [
      ['hpCurrent', 'HP'],
      ['hpTemp', 'Temp HP'],
      ['hpMax', 'Max HP'],
      ['acTotal', 'AC'],
      ['acTouch', 'Touch AC'],
      ['acFlatFooted', 'Flat-Footed AC'],
      ['fort', 'Fortitude'],
      ['ref', 'Reflex'],
      ['will', 'Will'],
      ['init', 'Initiative'],
      ['speed', 'Speed'],
      ['round', 'Round'],
      ['powerAttack', 'Power Attack'],
      ['combatExpertise', 'Combat Expertise'],
      ['charge', 'Charging'],
      ['flanking', 'Flanking'],
      ['fightingDefensively', 'Fighting Defensively'],
      ['totalDefense', 'Total Defense'],
      ['activeWeaponSet', 'Weapon Set'],
      ['activeBuffCount', 'Active Buffs'],
      ['str', 'STR'],
      ['dex', 'DEX'],
      ['con', 'CON'],
      ['int', 'INT'],
      ['wis', 'WIS'],
      ['cha', 'CHA']
    ];
    const diffs = [];
    for (const [key, label] of FIELDS) {
      if (before[key] !== after[key]) {
        diffs.push({ key, label, from: before[key], to: after[key] });
      }
    }
    return diffs;
  }

  const CharStore = {
    MAX_HISTORY_STEPS,
    PREVIEWABLE_ACTIONS,
    isAbortedOutcome,

    getDocVersion() {
      return _docVersion;
    },

    isInTransaction() {
      return _txDepth > 0;
    },

    getState() {
      return {
        rev: _docVersion,
        doc: _state.doc,
        session: _state.session,
        ui: _state.ui,
        sheet: _state.sheet
      };
    },

    getDoc() {
      return _state.doc;
    },

    getCustomDb() {
      if (!_state.doc || typeof _state.doc !== 'object') return [];
      if (!Array.isArray(_state.doc.customDb)) _state.doc.customDb = [];
      return _state.doc.customDb;
    },

    replaceDoc(newDoc, meta = {}) {
      const out = this.dispatch({
        type: 'doc/replace',
        payload: newDoc,
        meta
      });
      if (typeof window !== 'undefined' && _state.doc) {
        if (!Array.isArray(_state.doc.customDb)) _state.doc.customDb = [];
        this.reconcileSrdSnapshots().then((res) => {
          if (res && ((res.migrated && res.migrated.length > 0) || res.changed)) {
            try {
              if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
                window.dispatchEvent(new CustomEvent('sheet:changed', { detail: { source: 'reconcileSrdSnapshots' } }));
              }
            } catch (err) {
              if (typeof root.reportError === 'function') root.reportError('CharStore.reconcileDispatch', err);
            }
            if (typeof root.renderAll === 'function') {
              try { root.renderAll(); } catch (err) {
                if (typeof root.reportError === 'function') root.reportError('CharStore.replaceDocRender', err);
              }
            }
          }
        });
      }
      return out;
    },

    getSession() {
      return _state.session;
    },

    getLastOutcome() {
      return _lastOutcome;
    },

    setLastOutcome(out) {
      _lastOutcome = out || null;
      return _lastOutcome;
    },

    getUi() {
      return _state.ui;
    },

    getMode() {
      return (_state.ui && _state.ui.mode) || (_state.doc && _state.doc.uiMode) || 'both';
    },

    getSheet() {
      if (_sheetDirty || !_state.sheet) {
        return this.recompute(_lastTacticalOptions);
      }
      return _state.sheet;
    },

    /**
     * Synchronizes `_state.doc` when the global character reference is updated by legacy code.
     */
    _syncExternalCharacterRef(newChar) {
      if (!newChar || typeof newChar !== 'object') {
        _state.doc = newChar;
        _state.sheet = null;
        _sheetDirty = true;
        return;
      }
      if (!Array.isArray(newChar.customDb)) {
        newChar.customDb = [];
      }
      normalizeCompanionsDoc(newChar);
      if (typeof root !== 'undefined') {
        root.masterDb = newChar.customDb;
      }
      const prevId = _state.doc && (_state.doc.id || _state.doc.name);
      const nextId = newChar.id || newChar.name;
      _state.doc = newChar;
      const extMode = String(newChar.uiMode || (newChar.settings && newChar.settings.sheetViewMode) || (_state.ui && _state.ui.mode) || 'both').toLowerCase().trim();
      _state.ui = Object.assign({}, _state.ui, { mode: ['both', 'play', 'build'].includes(extMode) ? extMode : 'both' });
      applySheetModeToDom(_state.ui.mode);
      _sheetDirty = true;
      if (prevId !== nextId && !_isRestoringHistory) {
        _state.session = loadSessionFromStorage(newChar);
        this.reconcileSrdSnapshots();
      }
    },

    /**
     * Character-load check of tier-2 `srd-snapshot` entries in customDb (SrdCompendium.reconcileSnapshots).
     * Unmodified snapshots follow SRD fixes automatically; edited ones get an update flag.
     * No-op for characters without snapshots.
     */
    reconcileSrdSnapshots() {
      const doc = _state.doc;
      const comp = typeof root !== 'undefined' ? root.SrdCompendium : null;
      if (!doc || !Array.isArray(doc.customDb) || !comp || typeof comp.reconcileSnapshots !== 'function') {
        return Promise.resolve(null);
      }
      // Feats referenced by name that no longer resolve from memory (lazy chunk not loaded, no snapshot yet):
      // load their chunk once and snapshot them (migration path; also covers opt-in 3.0 / licensed feats).
      const canResolve = typeof comp.resolveMissingRefs === 'function' && typeof comp.getByName === 'function';
      const hasSnapshotNamed = (n, t) => doc.customDb.some(e => e && e._snapshot && e.type === t && String(e.name || '').toLowerCase().trim() === n.toLowerCase());
      const unresolvedByType = collectSrdRefGroups(doc).map(g => ({
        t: g.t,
        names: canResolve ? g.names.filter(n => !comp.getByName(n, g.t) && !comp.getByName(n) && !hasSnapshotNamed(n, g.t)) : []
      })).filter(g => g.names.length > 0);
      const hasSnapshots = doc.customDb.some(e => e && e._snapshot);
      if (!hasSnapshots && unresolvedByType.length === 0) return Promise.resolve(null);
      const migrate = unresolvedByType.reduce((p, g) => p.then(acc => comp.resolveMissingRefs(doc.customDb, g.names, g.t)
        .then(ids => acc.concat(ids || []))), Promise.resolve([]));
      return migrate.then((added) => comp.reconcileSnapshots(doc.customDb).then((res) => {
        const changed = (res && res.changed) || (Array.isArray(added) && added.length > 0);
        if (changed && _state.doc === doc) {
          _sheetDirty = true;
          this.recompute(_lastTacticalOptions);
          if (typeof root.saveStateToStorage === 'function') root.saveStateToStorage(false);
        }
        return Object.assign({}, res, { migrated: added || [] });
      })).catch(() => null);
    },

    /**
     * Recomputes `_state.sheet` via pure `RuleEngine.deriveSheet`, writes back legacy
     * fields onto `_state.doc` for `R1`–`R6` compatibility, and notifies region subscribers.
     */
    _diffDerivedSlices(prevSheet, nextSheet) {
      if (!prevSheet || !nextSheet || typeof prevSheet !== 'object' || typeof nextSheet !== 'object') {
        return ['*'];
      }
      const changed = [];
      const eq = (a, b) => this._deepEqualFast(a, b);
      if (!eq(prevSheet.meta, nextSheet.meta) || !eq(prevSheet.progression, nextSheet.progression)) {
        return ['*'];
      }
      if (!eq(prevSheet.hp, nextSheet.hp)) changed.push('hp');
      if (!eq(prevSheet.abilities, nextSheet.abilities)) changed.push('abilities');
      if (!eq(prevSheet.ac, nextSheet.ac) || !eq(prevSheet.saves, nextSheet.saves) || !eq(prevSheet.defenses, nextSheet.defenses)) {
        changed.push('defense');
        changed.push('saves');
      }
      if (!eq(prevSheet.combat, nextSheet.combat) || !eq(prevSheet.classActions, nextSheet.classActions) || !eq(prevSheet.resources, nextSheet.resources)) {
        changed.push('combat');
      }
      const prevBuffs = prevSheet.combat?.activeBuffsStrip;
      const nextBuffs = nextSheet.combat?.activeBuffsStrip;
      const prevFlags = prevSheet.defenses?.ruleFlags;
      const nextFlags = nextSheet.defenses?.ruleFlags;
      const prevModes = prevSheet.combat?.modes;
      const nextModes = nextSheet.combat?.modes;
      if (!eq(prevBuffs, nextBuffs) || !eq(prevFlags, nextFlags) || !eq(prevModes, nextModes) || !eq(prevSheet.warnings, nextSheet.warnings)) {
        changed.push('effects');
      }
      if (!eq(prevSheet.inventory, nextSheet.inventory)) changed.push('inventory');
      if (
        !eq(prevSheet.spells?.casterStatsView, nextSheet.spells?.casterStatsView) ||
        !eq(prevSheet.spells?.slotsByLevelView, nextSheet.spells?.slotsByLevelView) ||
        !eq(prevSheet.spells?.spellsByLevelView, nextSheet.spells?.spellsByLevelView) ||
        !eq(prevSheet.spells?.spellcasting, nextSheet.spells?.spellcasting)
      ) {
        changed.push('spells');
      }
      if (!eq(prevSheet.spells?.maneuversView, nextSheet.spells?.maneuversView) || !eq(prevSheet.subsystems, nextSheet.subsystems)) {
        changed.push('maneuvers');
      }
      if (!eq(prevSheet.skillsView, nextSheet.skillsView) || !eq(prevSheet.skillsBonusMap, nextSheet.skillsBonusMap)) {
        changed.push('skills');
      }
      if (changed.length === 0) changed.push('combat');
      return changed;
    },

    recompute(tacticalOptions) {
      if (tacticalOptions && typeof tacticalOptions === 'object') {
        _lastTacticalOptions = tacticalOptions;
      }
      if (!_state.doc || typeof _state.doc !== 'object') {
        _state.sheet = null;
        _sheetDirty = false;
        return null;
      }
      const engine = resolveRuleEngine();
      if (!engine || typeof engine.deriveSheet !== 'function') {
        return null;
      }
      if (!Array.isArray(_state.doc.customDb)) {
        _state.doc.customDb = [];
      }
      if (typeof root !== 'undefined') {
        root.masterDb = _state.doc.customDb;
      }
      const prevSheet = _state.sheet;
      const db = _state.doc.customDb;
      // Feats picked from lazy (tier-2) chunks this session get an srd-snapshot in customDb right away,
      // so export / cloud sync / the next page load resolve them without the chunk.
      const comp = typeof root !== 'undefined' ? root.SrdCompendium : null;
      if (comp && typeof comp.snapshotLazyRefs === 'function') {
        collectSrdRefGroups(_state.doc).forEach(g => comp.snapshotLazyRefs(db, g.names, g.t));
      }
      const baseTac = (typeof engine.tacticalOptionsFromDoc === 'function')
        ? engine.tacticalOptionsFromDoc(_state.doc)
        : {};
      const effectiveTac = (tacticalOptions && typeof tacticalOptions === 'object')
        ? Object.assign({}, baseTac, tacticalOptions)
        : baseTac;
      _lastTacticalOptions = effectiveTac;
      const sheetView = engine.deriveSheet(_state.doc, {
        masterDb: db,
        customDb: db,
        session: _state.session,
        tactical: effectiveTac
      }, effectiveTac);

      _state.sheet = sheetView;
      _sheetDirty = false;

      if (typeof engine.writeBackLegacyFields === 'function') {
        engine.writeBackLegacyFields(_state.doc, sheetView);
      }
      if (!Array.isArray(_state.doc.customDb)) {
        _state.doc.customDb = db;
      }
      if (typeof root !== 'undefined') {
        root.masterDb = _state.doc.customDb;
      }
      this.notifyRegions();
      if (typeof root !== 'undefined' && root.Sheet && root.Sheet.bus && typeof root.Sheet.bus.emit === 'function') {
        const diffSlices = (tacticalOptions === 'crafter')
          ? ['*']
          : this._diffDerivedSlices(prevSheet, sheetView);
        root.Sheet.bus.emit(diffSlices, { source: 'char_store:recompute', doc: _state.doc, derived: sheetView });
      }
      return sheetView;
    },

    _fastCloneHistoryVal(val) {
      if (val === null || typeof val !== 'object') return val;
      if (Array.isArray(val)) {
        const out = new Array(val.length);
        for (let i = 0; i < val.length; i++) out[i] = this._fastCloneHistoryVal(val[i]);
        return out;
      }
      const out = {};
      const keys = Object.keys(val);
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        out[k] = this._fastCloneHistoryVal(val[k]);
      }
      return out;
    },

    _deepEqualFast(a, b) {
      if (a === b) return true;
      if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false;
      const isArrA = Array.isArray(a);
      if (isArrA !== Array.isArray(b)) return false;
      if (isArrA) {
        if (a.length !== b.length) return false;
        for (let i = 0; i < a.length; i++) {
          if (!this._deepEqualFast(a[i], b[i])) return false;
        }
        return true;
      }
      const keysA = Object.keys(a);
      const keysB = Object.keys(b);
      if (keysA.length !== keysB.length) return false;
      for (let i = 0; i < keysA.length; i++) {
        const k = keysA[i];
        if (!Object.prototype.hasOwnProperty.call(b, k)) return false;
        if (!this._deepEqualFast(a[k], b[k])) return false;
      }
      return true;
    },

    _createHistoryEntry(label, doc, session) {
      const engine = resolveRuleEngine();
      const docSnap = (engine && typeof engine.stripDerivedFields === 'function')
        ? engine.stripDerivedFields(doc)
        : this._fastCloneHistoryVal(doc);
      if (docSnap && Array.isArray(docSnap.weapons)) docSnap.weapons = this._fastCloneHistoryVal(docSnap.weapons);
      if (docSnap && docSnap.activeModes && typeof docSnap.activeModes === 'object') docSnap.activeModes = this._fastCloneHistoryVal(docSnap.activeModes);
      const sessionSnap = this._fastCloneHistoryVal(session || createDefaultSession());
      let cachedDocJson = null;
      let cachedSessionJson = null;
      return {
        label: String(label || 'Sheet Edit'),
        _docSnap: docSnap,
        _sessionSnap: sessionSnap,
        get docJson() {
          if (cachedDocJson === null) cachedDocJson = JSON.stringify(docSnap);
          return cachedDocJson;
        },
        get sessionJson() {
          if (cachedSessionJson === null) cachedSessionJson = JSON.stringify(sessionSnap);
          return cachedSessionJson;
        },
        timestamp: Date.now()
      };
    },

    _isSameHistoryState(entryA, entryB) {
      if (!entryA || !entryB) return false;
      if (entryA._docSnap && entryB._docSnap) {
        return this._deepEqualFast(entryA._docSnap, entryB._docSnap) &&
          this._deepEqualFast(entryA._sessionSnap, entryB._sessionSnap);
      }
      return entryA.docJson === entryB.docJson && entryA.sessionJson === entryB.sessionJson;
    },

    _pushHistoryEntry(entry) {
      if (!entry || _isRestoringHistory || _txDepth > 0) return false;
      const top = _undoStack[_undoStack.length - 1];
      if (top && this._isSameHistoryState(top, entry)) {
        return false;
      }
      _undoStack.push(entry);
      if (_undoStack.length > MAX_HISTORY_STEPS) {
        _undoStack.shift();
      }
      _redoStack.length = 0;
      return true;
    },

    /**
     * Records a snapshot of `{ doc, session }` onto the 20-step Undo stack (zero-stringify structural sharing).
     */
    recordHistory(label = 'Sheet Edit') {
      if (_isRestoringHistory || !_state.doc || _txDepth > 0) return false;
      const entry = this._createHistoryEntry(label, _state.doc, _state.session);
      return this._pushHistoryEntry(entry);
    },

    beginTransaction(label = 'Transaction') {
      _txDepth++;
      if (_txDepth === 1) {
        _tx = {
          label: String(label || 'Transaction'),
          entry: _state.doc ? this._createHistoryEntry(label || 'Transaction', _state.doc, _state.session) : null,
          persistDeferred: false,
          cloudSync: false
        };
      }
      return _txDepth;
    },

    endTransaction(opts = {}) {
      if (_txDepth <= 0) {
        return { committed: false, changed: false, label: '' };
      }
      const rollback = Boolean(opts && opts.rollback);
      _txDepth--;
      if (_txDepth > 0) {
        if (rollback && _tx) _tx.forceRollback = true;
        return { committed: false, changed: false, label: (_tx && _tx.label) || '' };
      }
      const tx = _tx;
      _tx = null;
      if (!tx) return { committed: false, changed: false, label: '' };

      const doRollback = rollback || Boolean(tx.forceRollback);
      if (doRollback) {
        if (tx.entry) {
          this._applyHistorySnapshot(tx.entry, 'Rollback', { silent: true });
        }
        return { committed: false, changed: false, rolledBack: true, label: tx.label };
      }

      const nowEntry = _state.doc ? this._createHistoryEntry(tx.label, _state.doc, _state.session) : null;
      const changed = Boolean(tx.entry && nowEntry && !this._isSameHistoryState(tx.entry, nowEntry));
      if (changed) {
        this._pushHistoryEntry(tx.entry);
      }
      if (tx.persistDeferred && typeof root !== 'undefined' && typeof root.saveStateToStorage === 'function') {
        root.saveStateToStorage(Boolean(tx.cloudSync));
      }
      return { committed: true, changed, rolledBack: false, label: tx.label };
    },

    async runTransaction(label, fn) {
      if (typeof fn !== 'function') return { committed: false, changed: false, label: '' };
      this.beginTransaction(label);
      try {
        const result = await fn();
        const txRes = this.endTransaction({ rollback: false });
        return Object.assign({ result }, txRes);
      } catch (err) {
        this.endTransaction({ rollback: true });
        throw err;
      }
    },

    canUndo() {
      return _undoStack.length > 0;
    },

    canRedo() {
      return _redoStack.length > 0;
    },

    getHistoryCounts() {
      return {
        undo: _undoStack.length,
        redo: _redoStack.length
      };
    },

    clearHistory() {
      _undoStack.length = 0;
      _redoStack.length = 0;
    },

    undo(opts = {}) {
      if (_undoStack.length === 0 || !_state.doc) return null;
      _redoStack.push(this._createHistoryEntry(
        _undoStack[_undoStack.length - 1].label,
        _state.doc,
        _state.session
      ));
      if (_redoStack.length > MAX_HISTORY_STEPS) {
        _redoStack.shift();
      }

      const snap = _undoStack.pop();
      this._applyHistorySnapshot(snap, 'Undo', opts);
      return snap;
    },

    redo() {
      if (_redoStack.length === 0 || !_state.doc) return null;
      _undoStack.push(this._createHistoryEntry(
        _redoStack[_redoStack.length - 1].label,
        _state.doc,
        _state.session
      ));
      if (_undoStack.length > MAX_HISTORY_STEPS) {
        _undoStack.shift();
      }

      const snap = _redoStack.pop();
      this._applyHistorySnapshot(snap, 'Redo');
      return snap;
    },

    _applyHistorySnapshot(snap, directionLabel, opts = {}) {
      if (!snap) return;
      const silent = Boolean(opts && opts.silent);
      _isRestoringHistory = true;
      try {
        const engine = resolveRuleEngine();
        const restoredDoc = snap._docSnap
          ? ((engine && typeof engine.stripDerivedFields === 'function')
            ? engine.stripDerivedFields(snap._docSnap)
            : this._fastCloneHistoryVal(snap._docSnap))
          : JSON.parse(snap.docJson);
        const restoredSession = snap._sessionSnap
          ? this._fastCloneHistoryVal(snap._sessionSnap)
          : JSON.parse(snap.sessionJson);
        if (restoredDoc && !Array.isArray(restoredDoc.customDb)) {
          restoredDoc.customDb = [];
        }
        _state.doc = restoredDoc;
        _state.session = restoredSession;
        _docVersion++;
        if (restoredDoc) {
          const restoredMode = String(restoredDoc.uiMode || (restoredDoc.settings && restoredDoc.settings.sheetViewMode) || (_state.ui && _state.ui.mode) || 'both').toLowerCase().trim();
          _state.ui = Object.assign({}, _state.ui, { mode: ['both', 'play', 'build'].includes(restoredMode) ? restoredMode : 'both' });
        }
        applySheetModeToDom(_state.ui.mode);
        saveSessionToStorage(_state.doc, _state.session);

        if (typeof root !== 'undefined' && _state.doc) {
          root.masterDb = _state.doc.customDb;
          if (root.document) {
            root.character = _state.doc;
          }
        }
        if (!(opts && opts.skipRecompute)) {
          this.recompute();
        } else {
          _sheetDirty = true;
        }

        if (!silent && typeof root !== 'undefined') {
          if (typeof root.saveStateToStorage === 'function') {
            root.saveStateToStorage(true);
          }
          const isCalm = Boolean(root.document && root.document.body && root.document.body.dataset && root.document.body.dataset.sheetMode === 'calm');
          if (typeof root.renderAll === 'function') {
            root.renderAll({ allTabs: !isCalm, skipRecompute: true });
          }
          if (typeof root.showDiceTopToast === 'function') {
            const arrow = directionLabel === 'Undo' ? '↩' : '↪';
            root.showDiceTopToast({
              icon: arrow,
              title: `${arrow} ${directionLabel}: ${snap.label}`,
              breakdown: `History stack (${_undoStack.length} undo / ${_redoStack.length} redo available).`,
              total: directionLabel
            });
          }
        }
      } finally {
        _isRestoringHistory = false;
      }
    },

    registerReducer(type, reducerFn) {
      if (!type || typeof reducerFn !== 'function') return;
      _customReducers.set(String(type), reducerFn);
    },

    /**
     * Dispatches a structured action (`doc/replace`, `doc/mutate`, `session/patch`,
     * `ui/setMode`, `ui/setTab`, `history/undo`, `history/redo`, or custom reducer).
     */
    dispatch(action) {
      if (!action || typeof action !== 'object' || !action.type) return _state.sheet;
      const type = String(action.type);
      const payload = action.payload;
      const meta = action.meta || {};

      if (type === 'history/undo') {
        if (_txDepth > 0) return _state.sheet;
        this.undo();
        return _state.sheet;
      }
      if (type === 'history/redo') {
        if (_txDepth > 0) return _state.sheet;
        this.redo();
        return _state.sheet;
      }

      if (type === 'ui/setMode') {
        const rawMode = String((payload && payload.mode) || payload || 'both').toLowerCase().trim();
        const mode = ['both', 'play', 'build'].includes(rawMode) ? rawMode : 'both';
        if (!meta.skipHistory && _state.doc) {
          this.recordHistory(meta.label || action.label || 'Change Sheet View Mode');
        }
        _state.ui = Object.assign({}, _state.ui, { mode });
        if (_state.doc && typeof _state.doc === 'object') {
          _state.doc.uiMode = mode;
          if (!_state.doc.ui || typeof _state.doc.ui !== 'object') {
            _state.doc.ui = {};
          }
          _state.doc.ui.mode = mode;
          if (!_state.doc.settings || typeof _state.doc.settings !== 'object') {
            _state.doc.settings = {};
          }
          _state.doc.settings.sheetViewMode = mode;
        }
        if (typeof localStorage !== 'undefined' && localStorage) {
          try { localStorage.setItem('dnd_sheet_view_mode', mode); } catch (_) {}
        }
        applySheetModeToDom(mode);
        if (typeof root !== 'undefined' && typeof root.saveStateToStorage === 'function' && meta.persist !== false) {
          root.saveStateToStorage(false);
        }
        this.notifyRegions();
        return _state.sheet;
      }

      if (type === 'ui/setTab') {
        const activeTab = (payload && payload.activeTab) || payload || 'tab-combat';
        _state.ui = Object.assign({}, _state.ui, { activeTab: String(activeTab) });
        this.notifyRegions();
        return _state.sheet;
      }

      let docChanged = false;
      let sessionChanged = false;
      const prevTotalDefense = Boolean(_state.doc && _state.doc.tactical && _state.doc.tactical.totalDefense);

      if (type === 'doc/replace') {
        if (meta.clearHistory) {
          this.clearHistory();
        } else if (!meta.skipHistory && _state.doc) {
          this.recordHistory(meta.label || action.label || 'Replace Character');
        }
        _state.doc = payload ? JSON.parse(JSON.stringify(payload)) : null;
        if (_state.doc && !Array.isArray(_state.doc.customDb)) {
          _state.doc.customDb = [];
        }
        if (_state.doc) {
          normalizeCompanionsDoc(_state.doc);
          const initialMode = String(_state.doc.uiMode || (_state.doc.settings && _state.doc.settings.sheetViewMode) || (_state.ui && _state.ui.mode) || 'both').toLowerCase().trim();
          _state.ui = Object.assign({}, _state.ui, { mode: ['both', 'play', 'build'].includes(initialMode) ? initialMode : 'both' });
        }
        applySheetModeToDom(_state.ui.mode);
        _state.session = loadSessionFromStorage(_state.doc);
        if (typeof root !== 'undefined' && _state.doc) {
          root.masterDb = _state.doc.customDb;
          if (root.document) {
            root.character = _state.doc;
          }
        }
        docChanged = true;
      } else if (type === 'doc/mutate') {
        if (!_state.doc) return null;
        if (!meta.skipHistory) {
          this.recordHistory(meta.label || action.label || 'Update Character');
        }
        if (typeof payload === 'function') {
          payload(_state.doc, _state.session);
        } else if (payload && typeof payload === 'object') {
          Object.assign(_state.doc, payload);
        }
        docChanged = true;
      } else if (type === 'session/patch') {
        if (!meta.skipHistory && _state.doc) {
          this.recordHistory(meta.label || action.label || 'Session Update');
        }
        if (typeof payload === 'function') {
          payload(_state.session);
        } else if (payload && typeof payload === 'object') {
          _state.session = Object.assign({}, _state.session, payload);
        }
        saveSessionToStorage(_state.doc, _state.session);
        sessionChanged = true;
      } else if (type === 'store/batch') {
        if (!_state.doc) return null;
        const subActions = Array.isArray(payload?.actions) ? payload.actions : (Array.isArray(payload) ? payload : []);
        if (subActions.length === 0) return _state.sheet;
        const preEntry = (!meta.skipHistory && !_isRestoringHistory)
          ? this._createHistoryEntry(meta.label || action.label || 'Batch Action', _state.doc, _state.session)
          : null;
        let anyApplied = false;
        for (let i = 0; i < subActions.length; i++) {
          const sub = subActions[i];
          if (!sub || typeof sub !== 'object' || !sub.type) continue;
          const subType = String(sub.type);
          if (subType === 'doc/mutate') {
            if (typeof sub.payload === 'function') sub.payload(_state.doc, _state.session);
            else if (sub.payload && typeof sub.payload === 'object') Object.assign(_state.doc, sub.payload);
            anyApplied = true;
          } else if (_customReducers.has(subType)) {
            _lastOutcome = null;
            const rFn = _customReducers.get(subType);
            const nextD = rFn(_state.doc, sub, _state);
            if (!isAbortedOutcome(_lastOutcome)) {
              if (nextD && typeof nextD === 'object' && nextD !== _state.doc && (nextD.abilities || nextD.hp || nextD.name)) {
                _state.doc = nextD;
              }
              anyApplied = true;
            }
          }
        }
        if (anyApplied) {
          if (preEntry && !meta.skipHistory && !_isRestoringHistory) {
            this._pushHistoryEntry(preEntry);
          }
          if (typeof root !== 'undefined' && _state.doc) {
            root.masterDb = _state.doc.customDb;
            if (root.document) root.character = _state.doc;
          }
          docChanged = true;
        }
      } else if (_customReducers.has(type)) {
        if (!_state.doc) return null;
        const preEntry = (!meta.skipHistory && !_isRestoringHistory)
          ? this._createHistoryEntry(meta.label || action.label || type, _state.doc, _state.session)
          : null;
        _lastOutcome = null;
        const reducerFn = _customReducers.get(type);
        const nextDoc = reducerFn(_state.doc, action, _state);
        const outcome = _lastOutcome || null;
        const isAborted = isAbortedOutcome(outcome);
        if (!isAborted) {
          if (preEntry && !meta.skipHistory && !_isRestoringHistory) {
            this._pushHistoryEntry(preEntry);
          }
          if (nextDoc && typeof nextDoc === 'object' && nextDoc !== _state.doc && (nextDoc.abilities || nextDoc.hp || nextDoc.name)) {
            _state.doc = nextDoc;
            if (!Array.isArray(_state.doc.customDb)) _state.doc.customDb = [];
            if (typeof root !== 'undefined') {
              root.masterDb = _state.doc.customDb;
              if (root.document) root.character = _state.doc;
            }
          }
          docChanged = true;
        }
      }

      if (docChanged || sessionChanged) {
        _docVersion++;
        const engine = resolveRuleEngine();
        const isActionOnly = (type === 'combat/toggleAction' || type === 'combat/consumeAction' || type === 'combat/resetActions' || type === 'combat/spendAoO' || type === 'combat/resetAoO');
        const ATTACK_ONLY_MODS = new Set(['flanking', 'higherGround', 'pointBlankShot', 'rapidShot', 'manyshot', 'targetInMelee', 'coverPenalty']);
        const isAttackOnlyTactical = (
          (type === 'combat/toggleTacticalMod' && action && action.payload && (
            ATTACK_ONLY_MODS.has(action.payload.key) ||
            (action.payload.globalIdx !== undefined && action.payload.globalIdx !== null)
          )) ||
          (type === 'combat/adjustPowerAttack' && !prevTotalDefense && !Boolean(_state.doc && _state.doc.tactical && _state.doc.tactical.heedlessCharge))
        );
        if ((isActionOnly || isAttackOnlyTactical) && _state.sheet) {
          if (isActionOnly) {
            _state.sheet.actionEconomy = Object.assign({}, _state.doc.actionEconomy || {});
            if (_state.sheet.combat) {
              _state.sheet.combat.actionEconomy = Object.assign({}, _state.doc.actionEconomy || {});
            }
            if (_state.sheet.tactical && _state.doc.tactical) {
              _state.sheet.tactical.spentActions = Object.assign({}, _state.doc.tactical.spentActions || {});
              _state.sheet.tactical.aooUsed = Number(_state.doc.tactical.aooUsed) || 0;
            }
          }
          if (isAttackOnlyTactical) {
            if (_state.sheet.combat && _state.sheet.combat.tactical && _state.doc.tactical) {
              Object.assign(_state.sheet.combat.tactical, {
                flanking: Boolean(_state.doc.tactical.flanking),
                higherGround: Boolean(_state.doc.tactical.higherGround),
                powerAttack: Number(_state.doc.tactical.powerAttack) || 0
              });
            }
            if (engine && typeof engine.tacticalOptionsFromDoc === 'function') {
              _lastTacticalOptions = Object.assign({}, _lastTacticalOptions || {}, engine.tacticalOptionsFromDoc(_state.doc));
            }
          }
          this.notifyRegions();
          if (typeof root !== 'undefined' && root.Sheet && root.Sheet.bus && typeof root.Sheet.bus.emit === 'function') {
            root.Sheet.bus.emit(['combat'], { source: 'char_store:fastPath', doc: _state.doc, derived: _state.sheet });
          }
        } else if (meta.lightSpellRecompute && _state.sheet && _state.sheet.spells && engine && typeof engine.deriveSpellsView === 'function') {
          const sv = engine.deriveSpellsView(_state.doc, _state.doc.customDb || []);
          _state.sheet.spells = {
            spellcasting: _state.doc.spellcasting || {},
            bonusSpellSlotsByLevel: _state.doc.bonusSpellSlotsByLevel || {},
            bonusPowerPoints: Number(_state.doc.bonusPowerPoints) || 0,
            buffs: _state.doc.buffs || [],
            casterStatsView: sv.casterStatsView,
            slotsByLevelView: sv.slotsByLevelView,
            spellsByLevelView: sv.spellsByLevelView,
            maneuversView: sv.maneuversView
          };
          this.notifyRegions();
          if (typeof root !== 'undefined' && root.Sheet && root.Sheet.bus && typeof root.Sheet.bus.emit === 'function') {
            root.Sheet.bus.emit(['spells', 'maneuvers'], { source: 'char_store:lightSpell', doc: _state.doc, derived: _state.sheet });
          }
        } else {
          this.recompute(meta.tactical);
        }
        if (docChanged && typeof root !== 'undefined' && typeof root.saveStateToStorage === 'function' && meta.persist !== false) {
          if (_txDepth > 0 && _tx) {
            _tx.persistDeferred = true;
            if (meta.cloudSync !== false) _tx.cloudSync = true;
          } else if (meta.debouncePersist) {
            if (typeof CharStore._debouncedPersistTimer === 'number') {
              clearTimeout(CharStore._debouncedPersistTimer);
            }
            CharStore._debouncedPersistTimer = setTimeout(() => {
              CharStore._debouncedPersistTimer = null;
              if (typeof root.saveStateToStorage === 'function') root.saveStateToStorage(false);
            }, 250);
          } else {
            if (typeof CharStore._debouncedPersistTimer === 'number') {
              clearTimeout(CharStore._debouncedPersistTimer);
              CharStore._debouncedPersistTimer = null;
            }
            root.saveStateToStorage(meta.cloudSync !== false);
          }
        }
        if (type === 'doc/replace') this.reconcileSrdSnapshots();
      }

      return _state.sheet;
    },

    /**
     * Dispatches an action and returns `{ sheet, outcome, changed }` using the
     * `_docVersion` counter so callers can reliably distinguish real mutations
     * from aborted/no-op dispatches without relying on global `getLastOutcome()`.
     */
    dispatchWithMeta(action) {
      const beforeVer = _docVersion;
      _lastOutcome = null;
      const sheet = this.dispatch(action);
      const outcome = _lastOutcome || null;
      const changed = _docVersion !== beforeVer;
      return { sheet, outcome, changed };
    },

    /**
     * Pure non-mutating preview of one or more whitelisted store actions.
     * Never mutates `_state.doc`, `_undoStack`, `_lastOutcome`, or storage.
     */
    previewDispatch(actionOrActions) {
      if (!_state.doc) {
        return { ok: false, aborted: 'no_character', outcome: null, diffs: [], warnings: ['No active character.'] };
      }
      const actions = Array.isArray(actionOrActions) ? actionOrActions : [actionOrActions];
      if (!actions.length) {
        return { ok: false, aborted: 'invalid_payload', outcome: null, diffs: [], warnings: ['No actions to preview.'] };
      }
      for (const act of actions) {
        if (!act || !act.type || !PREVIEWABLE_ACTIONS.has(String(act.type)) || !_customReducers.has(String(act.type))) {
          return { ok: false, aborted: 'not_previewable', outcome: null, diffs: [], warnings: [`Action "${act && act.type}" is not previewable.`] };
        }
      }
      const engine = resolveRuleEngine();
      if (!engine || typeof engine.deriveSheet !== 'function') {
        return { ok: false, aborted: 'no_engine', outcome: null, diffs: [], warnings: ['RuleEngine unavailable.'] };
      }

      const savedOutcome = _lastOutcome;
      try {
        const cloneDoc = typeof engine.stripDerivedFields === 'function'
          ? engine.stripDerivedFields(_state.doc)
          : this._fastCloneHistoryVal(_state.doc);
        // Deep-clone mutable slices that stripDerivedFields may share or keep shallow
        if (cloneDoc.hp) cloneDoc.hp = this._fastCloneHistoryVal(cloneDoc.hp);
        if (cloneDoc.tactical) cloneDoc.tactical = this._fastCloneHistoryVal(cloneDoc.tactical);
        if (cloneDoc.abilities) cloneDoc.abilities = this._fastCloneHistoryVal(cloneDoc.abilities);
        if (cloneDoc.baseAbilities) cloneDoc.baseAbilities = this._fastCloneHistoryVal(cloneDoc.baseAbilities);
        if (Array.isArray(cloneDoc.buffs)) cloneDoc.buffs = this._fastCloneHistoryVal(cloneDoc.buffs);
        if (Array.isArray(cloneDoc.weapons)) cloneDoc.weapons = this._fastCloneHistoryVal(cloneDoc.weapons);
        if (cloneDoc.activeModes && typeof cloneDoc.activeModes === 'object') cloneDoc.activeModes = this._fastCloneHistoryVal(cloneDoc.activeModes);
        if (cloneDoc.spellSlots) cloneDoc.spellSlots = this._fastCloneHistoryVal(cloneDoc.spellSlots);
        const cloneSession = this._fastCloneHistoryVal(_state.session);
        const fakeState = { doc: cloneDoc, session: cloneSession, ui: _state.ui, sheet: _state.sheet };

        let curDoc = cloneDoc;
        let lastOut = null;
        const warnings = [];
        for (const act of actions) {
          _lastOutcome = null;
          const fn = _customReducers.get(String(act.type));
          const resDoc = fn(curDoc, act, fakeState);
          lastOut = _lastOutcome || null;
          if (isAbortedOutcome(lastOut)) {
            return { ok: false, aborted: lastOut.status, outcome: lastOut, diffs: [], warnings: [`Aborted: ${lastOut.status}`] };
          }
          if (resDoc && typeof resDoc === 'object') {
            curDoc = resDoc;
            fakeState.doc = curDoc;
          }
          if (act.type === 'combat/adjustPowerAttack' && act.payload && act.payload.value !== undefined && lastOut && typeof lastOut.value === 'number') {
            if (lastOut.featRequired) warnings.push(`${lastOut.featRequired} feat required`);
            else if (lastOut.value < Number(act.payload.value)) warnings.push(`Capped at BAB +${lastOut.value}`);
          }
          if (act.type === 'combat/adjustCombatExpertise' && act.payload && act.payload.value !== undefined && lastOut && typeof lastOut.value === 'number') {
            if (lastOut.featRequired) warnings.push(`${lastOut.featRequired} feat required`);
            else if (lastOut.value < Number(act.payload.value)) warnings.push(`Capped at +${lastOut.value}`);
          }
        }

        const beforeTac = engine.tacticalOptionsFromDoc ? engine.tacticalOptionsFromDoc(_state.doc) : {};
        const beforeSheet = _state.sheet || engine.deriveSheet(_state.doc, {
          masterDb: _state.doc.customDb || [],
          customDb: _state.doc.customDb || [],
          session: _state.session,
          tactical: beforeTac
        }, beforeTac);

        const afterTac = engine.tacticalOptionsFromDoc ? engine.tacticalOptionsFromDoc(curDoc) : {};
        const afterSheet = engine.deriveSheet(curDoc, {
          masterDb: curDoc.customDb || [],
          customDb: curDoc.customDb || [],
          session: cloneSession,
          tactical: afterTac
        }, afterTac);

        const diffs = _diffPreviewProjections(
          _projectPreviewState(_state.doc, beforeSheet),
          _projectPreviewState(curDoc, afterSheet)
        );
        // Offense projector: diff active weapon attack & damage when weapon & evaluator exist
        if (typeof engine.evaluateWeaponAttack === 'function' && Array.isArray(_state.doc.weapons) && _state.doc.weapons.length) {
          const wBefore = _state.doc.weapons.find((w) => w && w.name === _state.doc.activeWeapon) || _state.doc.weapons[0];
          const wAfter = (curDoc.weapons || []).find((w) => w && w.name === curDoc.activeWeapon) || (curDoc.weapons || [])[0];
          if (wBefore && wAfter) {
            try {
              const evB = engine.evaluateWeaponAttack(_state.doc, wBefore, beforeTac);
              const evA = engine.evaluateWeaponAttack(curDoc, wAfter, afterTac);
              const atkB = evB && Array.isArray(evB.iteratives) ? evB.iteratives[0] : null;
              const atkA = evA && Array.isArray(evA.iteratives) ? evA.iteratives[0] : null;
              if (typeof atkB === 'number' && typeof atkA === 'number' && atkB !== atkA) {
                diffs.push({ key: 'offense.attack', label: 'Attack', from: (atkB >= 0 ? '+' : '') + atkB, to: (atkA >= 0 ? '+' : '') + atkA });
              }
              const dmgB = evB && (evB.damageDisplay || evB.damageFormula || '');
              const dmgA = evA && (evA.damageDisplay || evA.damageFormula || '');
              if (dmgB && dmgA && dmgB !== dmgA) {
                diffs.push({ key: 'offense.damage', label: 'Damage', from: dmgB, to: dmgA });
              }
            } catch (err) {
              if (typeof root.reportError === 'function') root.reportError('CharStore.previewDiff', err);
            }
          }
        }
        return { ok: true, aborted: null, outcome: lastOut, diffs, warnings, afterDoc: curDoc, afterSheet };
      } finally {
        _lastOutcome = savedOutcome;
      }
    },

    /**
     * Registers a fine-grained region subscriber that only re-renders when
     * the JSON serialization of `selectorFn(state)` changes.
     */
    mountRegion(key, selectorFn, renderFn) {
      if (!key || typeof selectorFn !== 'function' || typeof renderFn !== 'function') return;
      let initialSliceJson = null;
      try {
        const slice = selectorFn(this.getState());
        initialSliceJson = JSON.stringify(slice);
      } catch (_) { if (typeof reportError === 'function') reportError('Region selector evaluation', _); }
      _regions.set(String(key), {
        key: String(key),
        selectorFn,
        renderFn,
        lastJson: initialSliceJson
      });
    },

    unmountRegion(key) {
      _regions.delete(String(key));
    },

    notifyRegions() {
      if (_regions.size === 0) return 0;
      const stateSnap = this.getState();
      let notified = 0;
      _regions.forEach(reg => {
        try {
          const nextSlice = reg.selectorFn(stateSnap);
          const nextJson = JSON.stringify(nextSlice);
          if (nextJson !== reg.lastJson) {
            reg.lastJson = nextJson;
            reg.renderFn(nextSlice, stateSnap);
            notified++;
          }
        } catch (err) {
          console.error(`[CharStore] Region "${reg.key}" render error:`, err);
        }
      });
      return notified;
    }
  };

  // Built-in Domain Reducer: 'consumable/use' (Phase R2 Vertical Slice)
  function extractRollList(rollsPayload, fieldKey, count, sides) {
    let rawArr = null;
    if (Array.isArray(rollsPayload)) {
      rawArr = rollsPayload;
    } else if (rollsPayload && typeof rollsPayload === 'object' && Array.isArray(rollsPayload[fieldKey])) {
      rawArr = rollsPayload[fieldKey];
    }
    const resolved = [];
    let sum = 0;
    for (let i = 0; i < count; i++) {
      const entry = rawArr && rawArr[i] !== undefined ? rawArr[i] : null;
      const num = entry !== null
        ? (typeof entry === 'object' ? Number(entry.value) : Number(entry))
        : (Math.floor(Math.random() * sides) + 1);
      const val = Number.isFinite(num) && num > 0 ? num : 1;
      resolved.push(val);
      sum += val;
    }
    return { values: resolved, sum };
  }

  function applyConsumableUseReducer(doc, action, stateObj) {
    const setOutcome = (out) => {
      _lastOutcome = out || null;
      return _lastOutcome;
    };

    if (!doc || typeof doc !== 'object') {
      setOutcome({ status: 'invalid_payload' });
      return doc;
    }
    const payload = (action && action.payload) || {};
    const sourceType = payload.sourceType || (payload.slotKey ? 'slot' : (payload.poolId ? 'pool' : 'consumable'));
    const idOrIdx = payload.idOrIdx !== undefined
      ? payload.idOrIdx
      : (payload.id !== undefined ? payload.id : (payload.poolId !== undefined ? payload.poolId : (payload.slotKey !== undefined ? payload.slotKey : payload.idx)));

    const engine = resolveRuleEngine();
    const fold = (s) => (engine && typeof engine.foldTr === 'function')
      ? engine.foldTr(s)
      : String(s || '').toLowerCase();

    let item = null;
    if (sourceType === 'slot') {
      item = doc.bodySlots ? doc.bodySlots[idOrIdx] : null;
    } else if (sourceType === 'pool' || sourceType === true) {
      item = (doc.gearPool || []).find(p => p && (String(p.id) === String(idOrIdx) || fold(p.name).trim() === fold(idOrIdx).trim()));
    } else {
      const numIdx = Number(idOrIdx);
      item = Array.isArray(doc.consumables)
        ? (doc.consumables[Number.isFinite(numIdx) ? numIdx : idOrIdx] || doc.consumables.find(c => c && (String(c.id) === String(idOrIdx) || fold(c.name).trim() === fold(idOrIdx).trim())))
        : null;
    }

    if (!item) {
      setOutcome({ status: 'not_found' });
      return doc;
    }

    // Normalize dailyCharges if present or patterned as X/day
    const combinedDesc = fold(`${item.name || ''} ${item.desc || ''} ${item.effect || ''}`);
    if (typeof item.dailyCharges === 'number' && item.dailyCharges > 0) {
      item.dailyCharges = { current: item.dailyCharges, max: item.dailyCharges, unit: 'charges', recharge: 'long_rest' };
    } else if (!item.dailyCharges) {
      const m = combinedDesc.match(/(\d+)\s*\/\s*day/i);
      if (m) {
        const max = parseInt(m[1] || m[2], 10);
        if (max > 0) item.dailyCharges = { current: max, max, unit: 'charges', recharge: 'long_rest' };
      }
    }

    const isDaily = Boolean(item.dailyCharges && typeof item.dailyCharges.max === 'number');
    if (isDaily) {
      if (item.dailyCharges.current <= 0) {
        setOutcome({ status: sourceType === 'slot' ? 'exhausted_slot' : 'exhausted_daily', item, max: item.dailyCharges.max });
        return doc;
      }
      item.dailyCharges.current--;
    } else {
      const curQty = (item.qty !== undefined && item.qty !== null) ? Number(item.qty) : 1;
      if (curQty <= 0) {
        setOutcome({ status: sourceType === 'pool' ? 'exhausted_pool' : 'exhausted_qty', item });
        return doc;
      }
      item.qty = Math.max(0, curQty - 1);
    }

    const name = item.name || 'Magic Item';
    const cleanName = fold(name).trim();
    const targetPoolId = (sourceType === 'pool' ? idOrIdx : (item.id || item.poolId));

    if (Array.isArray(doc.consumables)) {
      const cMatch = doc.consumables.find(c => c && fold(c.name).trim() === cleanName);
      if (cMatch) {
        if (!isDaily) cMatch.qty = item.qty;
        if (isDaily && item.dailyCharges) cMatch.dailyCharges = JSON.parse(JSON.stringify(item.dailyCharges));
      }
    }
    if (Array.isArray(doc.gearPool)) {
      const pMatch = doc.gearPool.find(p => p && ((targetPoolId && String(p.id) === String(targetPoolId)) || fold(p.name).trim() === cleanName));
      if (pMatch) {
        if (!isDaily) pMatch.qty = item.qty;
        if (isDaily && item.dailyCharges) pMatch.dailyCharges = JSON.parse(JSON.stringify(item.dailyCharges));
      }
    }

    const remainingInfo = isDaily
      ? `Daily Remaining: ${item.dailyCharges.current}/${item.dailyCharges.max}`
      : `Remaining Charges/Qty: ${item.qty}`;

    const plan = (engine && typeof engine.parseConsumablePlan === 'function')
      ? engine.parseConsumablePlan(item, item.effect || item.desc)
      : null;

    // 1. Healing Items & Cure Potions
    if (plan && plan.isHealing) {
      if (!doc.hp || typeof doc.hp !== 'object') {
        doc.hp = { current: 10, max: 10, temp: 0, nonlethal: 0 };
      }

      if (plan.isCureMinor) {
        const prevHp = Number(doc.hp.current) || 0;
        const maxHp = Number(doc.hp.max) || (prevHp + 1);
        const healCap = getEffectiveHealCapGlobal(doc, maxHp);
        doc.hp.current = prevHp < healCap ? Math.min(healCap, prevHp + 1) : prevHp;
        setOutcome({ status: 'healed_minor', name, prevHp, newHp: doc.hp.current, maxHp, healCap, remainingInfo });
        return doc;
      }

      if (plan.isHealSpell) {
        const healTotal = plan.bonus || 110;
        const prevHp = Number(doc.hp.current) || 0;
        const maxHp = Number(doc.hp.max) || (prevHp + healTotal);
        const healCap = getEffectiveHealCapGlobal(doc, maxHp);
        doc.hp.current = prevHp < healCap ? Math.min(healCap, prevHp + healTotal) : prevHp;
        const healCured = [];
        if (Array.isArray(doc.buffs)) {
          doc.buffs.forEach(b => {
            if (!b || !b.active) return;
            const bName = fold(b.name);
            if (bName.includes('sick') || bName.includes('nauseat') || bName.includes('blind') || bName.includes('deaf') || bName.includes('disease') || bName.includes('poison') || bName.includes('fatigue') || bName.includes('exhaust') || bName.includes('daze') || bName.includes('stun') || bName.includes('confus')) {
              b.active = false;
              b.durationText = 'Cured (Heal)';
              healCured.push(b.name);
            }
          });
        }
        setOutcome({ status: 'healed_spell', name, healTotal, prevHp, newHp: doc.hp.current, maxHp, healCap, healCured, remainingInfo });
        return doc;
      }

      const diceCount = plan.count || 1;
      const diceSides = plan.sides || 8;
      const flatBonus = plan.bonus || 0;
      const rollRes = extractRollList(payload.rolls, 'healRoll', diceCount, diceSides);
      const resolvedRolls = rollRes.values.map(v => ({ type: `d${diceSides}`, value: v }));
      const healTotal = rollRes.sum + flatBonus;
      const prevHp = Number(doc.hp.current) || 0;
      const maxHp = Number(doc.hp.max) || (prevHp + healTotal);
      const healCap = getEffectiveHealCapGlobal(doc, maxHp);
      doc.hp.current = prevHp < healCap ? Math.min(healCap, prevHp + healTotal) : prevHp;
      setOutcome({
        status: 'healed_dice',
        name,
        diceCount,
        diceSides,
        flatBonus,
        rolls: resolvedRolls,
        healTotal,
        prevHp,
        newHp: doc.hp.current,
        maxHp,
        healCap,
        remainingInfo
      });
      return doc;
    }

    // 2. Offensive / Damage Wand or Alchemical Item
    if (plan && plan.isDamage) {
      const diceCount = plan.count || 1;
      const diceSides = plan.sides || 6;
      const rollRes = extractRollList(payload.rolls, 'dmgRoll', diceCount, diceSides);
      const totalDamage = rollRes.sum + (plan.bonus || 0);
      setOutcome({
        status: 'damage_roll',
        name,
        damagePlan: plan,
        rolls: rollRes.values,
        totalDamage,
        remainingInfo
      });
      return doc;
    }

    // 3. Condition / Debuff Cure Items
    if (plan && plan.isCure) {
      const cf = plan.cureFlags || {};
      const curedDebuffs = [];
      let abilityHealed = 0;

      if (cf.lesserRestoration || cf.fullRestoration) {
        if (cf.lesserRestoration) {
          const abilRoll = extractRollList(payload.rolls, 'abilityHealRoll', 1, 4);
          abilityHealed = abilRoll.sum;
        }
        if (Array.isArray(doc.buffs)) {
          doc.buffs.forEach(b => {
            if (!b || !b.active) return;
            const bName = fold(b.name);
            const bNotes = fold(b.notes || b.summary || '');
            const requiresFullRestoration = bNotes.includes('restoration gerektirir') || bNotes.includes('requires restoration') || b.ruleFlags?.requiresRestoration === true;
            const isDrain = bName.includes('drain') || bName.includes('negative level') || bNotes.includes('negative level') || requiresFullRestoration;
            const isExhaust = bName.includes('exhaust');
            const isFatigue = bName.includes('fatigue');

            if (cf.lesserRestoration) {
              if (isDrain) return;
              if (isExhaust) {
                b.name = 'Fatigued';
                b.durationText = 'Reduced from Exhausted (Lesser Restoration)';
                b.summary = '-2 penalty to Strength and Dexterity; cannot run or charge.';
                b.schemaVersion = 3;
                b.effects = [
                  { type: 'stat', targets: ['ability.str', 'ability.dex'], mode: 'flat', value: -2, btype: 'Penalty' }
                ];
                if (b.ruleFlags && typeof b.ruleFlags === 'object') {
                  delete b.ruleFlags.exhausted;
                  b.ruleFlags.fatigued = true;
                }
                curedDebuffs.push('Exhausted -> Fatigued');
              } else if (isFatigue) {
                b.active = false;
                b.durationText = 'Cured (Lesser Restoration)';
                curedDebuffs.push(b.name);
              }
            } else if (cf.fullRestoration) {
              if (isDrain || isExhaust || isFatigue) {
                b.active = false;
                b.durationText = 'Cured (Restoration)';
                curedDebuffs.push(b.name);
              }
            }
          });
        }
        if (Array.isArray(doc.activeDebuffs)) {
          if (cf.lesserRestoration) {
            const nextDebuffs = [];
            doc.activeDebuffs.forEach(d => {
              const dFold = fold(d);
              if (dFold.includes('exhaust')) {
                nextDebuffs.push('Fatigued');
                if (!curedDebuffs.includes('Exhausted -> Fatigued')) curedDebuffs.push('Exhausted -> Fatigued');
              } else if (dFold.includes('fatigue')) {
                if (!curedDebuffs.includes('Fatigued')) curedDebuffs.push('Fatigued');
              } else {
                nextDebuffs.push(d);
              }
            });
            doc.activeDebuffs = nextDebuffs;
          } else if (cf.fullRestoration) {
            const beforeLen = doc.activeDebuffs.length;
            doc.activeDebuffs = doc.activeDebuffs.filter(d => !/drain|negative\s*level|exhaust|fatigue/i.test(fold(d)));
            if (doc.activeDebuffs.length < beforeLen && curedDebuffs.length === 0) curedDebuffs.push('Restored');
          }
        }
      }

      if (cf.curse) {
        if (Array.isArray(doc.buffs)) {
          doc.buffs.forEach(b => {
            if (!b || !b.active) return;
            const bName = fold(b.name);
            if (bName.includes('curse')) {
              b.active = false;
              b.durationText = 'Cured (Remove Curse)';
              curedDebuffs.push(b.name);
            }
          });
        }
        if (Array.isArray(doc.activeDebuffs)) {
          const beforeLen = doc.activeDebuffs.length;
          doc.activeDebuffs = doc.activeDebuffs.filter(d => !/curse/i.test(fold(d)));
          if (doc.activeDebuffs.length < beforeLen) curedDebuffs.push('Cursed');
        }
      }

      if (cf.disease) {
        if (Array.isArray(doc.buffs)) {
          doc.buffs.forEach(b => {
            if (!b || !b.active) return;
            const bName = fold(b.name);
            if (bName.includes('disease') || bName.includes('sickened') || bName.includes('nauseated')) {
              b.active = false;
              b.durationText = 'Cured (Remove Disease)';
              curedDebuffs.push(b.name);
            }
          });
        }
        if (Array.isArray(doc.activeDebuffs)) {
          const beforeLen = doc.activeDebuffs.length;
          doc.activeDebuffs = doc.activeDebuffs.filter(d => !/disease|sicken|nauseat/i.test(fold(d)));
          if (doc.activeDebuffs.length < beforeLen) curedDebuffs.push('Diseased');
        }
      }

      if (cf.blindDeaf) {
        if (Array.isArray(doc.buffs)) {
          doc.buffs.forEach(b => {
            if (!b || !b.active) return;
            const bName = fold(b.name);
            if (bName.includes('blind') || bName.includes('deaf')) {
              b.active = false;
              b.durationText = 'Cured (Remove Blindness/Deafness)';
              curedDebuffs.push(b.name);
            }
          });
        }
        if (Array.isArray(doc.activeDebuffs)) {
          const beforeLen = doc.activeDebuffs.length;
          doc.activeDebuffs = doc.activeDebuffs.filter(d => !/blind|deaf/i.test(fold(d)));
          if (doc.activeDebuffs.length < beforeLen) curedDebuffs.push('Blinded/Deafened');
        }
      }

      if (cf.paralysis) {
        if (Array.isArray(doc.buffs)) {
          doc.buffs.forEach(b => {
            if (!b || !b.active) return;
            const bName = fold(b.name);
            if (bName.includes('paraly') || bName.includes('slow')) {
              b.active = false;
              b.durationText = 'Cured (Remove Paralysis)';
              curedDebuffs.push(b.name);
            }
          });
        }
        if (Array.isArray(doc.activeDebuffs)) {
          const beforeLen = doc.activeDebuffs.length;
          doc.activeDebuffs = doc.activeDebuffs.filter(d => !/paraly|slow/i.test(fold(d)));
          if (doc.activeDebuffs.length < beforeLen) curedDebuffs.push('Paralyzed');
        }
      }

      if (cf.poison) {
        if (Array.isArray(doc.buffs)) {
          doc.buffs.forEach(b => {
            if (!b || !b.active) return;
            const bName = fold(b.name);
            if (bName.includes('poison')) {
              b.active = false;
              b.durationText = 'Cured (Neutralize Poison)';
              curedDebuffs.push(b.name);
            }
          });
        }
        if (Array.isArray(doc.activeDebuffs)) {
          const beforeLen = doc.activeDebuffs.length;
          doc.activeDebuffs = doc.activeDebuffs.filter(d => !/poison/i.test(fold(d)));
          if (doc.activeDebuffs.length < beforeLen) curedDebuffs.push('Poisoned');
        }
      }

      if (curedDebuffs.length > 0) {
        setOutcome({ status: 'cured_debuffs', name, curedDebuffs, abilityHealed, remainingInfo });
        return doc;
      } else if (cf.lesserRestoration || cf.fullRestoration) {
        setOutcome({ status: 'restoration_no_effect', name, abilityHealed, remainingInfo });
        return doc;
      }
    }

    // 4. Buff Potion or Daily / Generic Consumable
    let activatedBuff = null;
    let activatedRounds = 30;
    let activatedSummary = '';
    if (!Array.isArray(doc.buffs)) doc.buffs = [];

    const comp = (typeof root !== 'undefined' && root.SrdCompendium)
      || (typeof SrdCompendium !== 'undefined' ? SrdCompendium : null);
    const compendiumEntry = (comp && typeof comp.getByName === 'function')
      ? (comp.getByName(name) || null)
      : null;
    const defaultRounds = Number(compendiumEntry?.ruleFlags?.durationRounds || item?.ruleFlags?.durationRounds) || 30;

    const match = doc.buffs.find(b => {
      if (!b) return false;
      const bClean = fold(b.name);
      const strippedItem = cleanName.replace(/^(potion|oil|elixir)\s+(of\s+)?/i, '').replace(/'s/g, '').trim();
      return bClean && (cleanName.includes(bClean) || (strippedItem && bClean.includes(strippedItem)));
    });
    if (match) {
      match.active = true;
      match.rounds = defaultRounds;
      activatedBuff = match.name;
      activatedRounds = match.rounds;
      activatedSummary = match.summary || match.notes || '';
    } else {
      const compEffects = Array.isArray(compendiumEntry?.effects) ? compendiumEntry.effects : [];
      const itemEffects = Array.isArray(item?.effects) ? item.effects : [];
      const v3Effects = JSON.parse(JSON.stringify(compEffects.length > 0 ? compEffects : itemEffects));
      const compFlags = (compendiumEntry && compendiumEntry.ruleFlags && typeof compendiumEntry.ruleFlags === 'object') ? compendiumEntry.ruleFlags : {};
      const itemFlags = (item && item.ruleFlags && typeof item.ruleFlags === 'object') ? item.ruleFlags : {};
      const v3Flags = JSON.parse(JSON.stringify(Object.keys(compFlags).length > 0 ? compFlags : itemFlags));
      if (v3Effects.length > 0 || Object.keys(v3Flags).length > 0) {
        const buffTitle = String((compendiumEntry && compendiumEntry.name) || name).replace(/^(Potion|Oil|Elixir)\s+of\s+/i, '').trim();
        const durMin = Math.round(defaultRounds / 10);
        const durText = defaultRounds >= 600 ? `${Math.round(defaultRounds / 600)} hr.` : (defaultRounds >= 10 ? `${durMin} min. (${defaultRounds} rounds)` : `${defaultRounds} rounds`);
        const newBuff = {
          id: 'buff_pot_' + (payload.nowTs || Date.now()),
          schemaVersion: 3,
          name: buffTitle,
          source: (plan && plan.isPotion) ? 'Potion' : 'Magic Item',
          category: 'Buff',
          active: true,
          rounds: defaultRounds,
          duration: durText,
          durationText: durText,
          casterLevel: Number(compendiumEntry?.casterLevel || item?.casterLevel) || 3,
          summary: (compendiumEntry && compendiumEntry.shortDescription) || item?.desc || item?.effect || buffTitle,
          notes: `Activated via ${name}`,
          effects: v3Effects,
          ruleFlags: v3Flags
        };
        doc.buffs.push(newBuff);
        activatedBuff = newBuff.name;
        activatedRounds = defaultRounds;
        activatedSummary = newBuff.summary;
      }
    }

    setOutcome({
      status: activatedBuff ? 'buff_activated' : (isDaily ? 'daily_used' : 'generic_used'),
      name,
      activatedBuff,
      activatedRounds,
      activatedSummary,
      isDaily,
      dailyCharges: item.dailyCharges,
      remainingInfo
    });
    return doc;
  }

  CharStore.registerReducer('consumable/use', applyConsumableUseReducer);
  CharStore.applyConsumableUseReducer = applyConsumableUseReducer;

  // ==========================================================================
  // Phase R3: Combat Tab Domain Reducers (Action Economy, Round Tick, Special
  // Attacks, Reactive Modes, Tactical Modifiers, Weapon Sets & Buffs)
  // ==========================================================================
  function setStoreOutcome(_stateObj, out) {
    _lastOutcome = out || null;
    return out;
  }

  function ensureCombatActionStructures(doc) {
    if (!doc.tactical || typeof doc.tactical !== 'object') {
      doc.tactical = {};
    }
    if (!doc.tactical.spentActions || typeof doc.tactical.spentActions !== 'object') {
      const ae = doc.actionEconomy || {};
      doc.tactical.spentActions = {
        standard: ae.standard === false || ae.standard === 'spent',
        move: ae.move === false || ae.move === 'spent',
        swift: ae.swift === false || ae.swift === 'spent',
        immediate: ae.immediate === false || ae.immediate === 'spent',
        swiftLockedNextTurn: false
      };
    }
    if (!doc.actionEconomy || typeof doc.actionEconomy !== 'object') {
      doc.actionEconomy = {
        standard: !doc.tactical.spentActions.standard,
        move: !doc.tactical.spentActions.move,
        swift: !doc.tactical.spentActions.swift,
        immediate: !doc.tactical.spentActions.immediate
      };
    }
  }

  function syncActionEconomyFromSpent(doc) {
    ensureCombatActionStructures(doc);
    const sp = doc.tactical.spentActions;
    doc.actionEconomy = {
      standard: !sp.standard,
      move: !sp.move,
      swift: !sp.swift,
      immediate: !sp.immediate
    };
  }

  function applyConsumeActionOnDoc(doc, actionTypeOrString, sourceLabel = '') {
    ensureCombatActionStructures(doc);
    const spent = doc.tactical.spentActions;
    const ae = doc.actionEconomy;
    // Sync spent from actionEconomy if actionEconomy was explicitly set false
    ['standard', 'move', 'swift', 'immediate'].forEach(k => {
      if (ae[k] === false || ae[k] === 'spent') spent[k] = true;
    });

    const raw = String(
      (actionTypeOrString && typeof actionTypeOrString === 'object')
        ? (actionTypeOrString.castingTime || actionTypeOrString.action || actionTypeOrString.initiationAction || 'standard')
        : (actionTypeOrString || 'standard')
    ).trim().toLowerCase();

    if (/free/i.test(raw)) {
      syncActionEconomyFromSpent(doc);
      return {
        consumed: false,
        alreadySpent: false,
        reason: 'Free Action',
        spentLabel: 'Free Action',
        usedType: 'free',
        round: Number(doc.encounterRound || doc.tactical?.round) || 1,
        sourceLabel
      };
    }

    let kind = 'standard';
    if (/full[-\s]*round|1\s*round|^full$/i.test(raw)) kind = 'full';
    else if (/swift/i.test(raw)) kind = 'swift';
    else if (/immediate|reaction/i.test(raw)) kind = 'immediate';
    else if (/move/i.test(raw)) kind = 'move';

    let alreadySpent = false;
    let spentLabel = 'Standard Action';

    if (kind === 'full') {
      alreadySpent = Boolean(spent.standard || spent.move);
      if (spent.standard && spent.move) {
        spentLabel = 'Full-Round Action (Standard + Move)';
      } else if (spent.standard) {
        spentLabel = 'Standard Action (required for Full-Round Action)';
      } else if (spent.move) {
        spentLabel = 'Move Action (required for Full-Round Action)';
      } else {
        spentLabel = 'Full-Round Action';
      }
      spent.standard = true;
      spent.move = true;
    } else if (kind === 'move' && spent.move && !spent.standard) {
      spent.standard = true;
      alreadySpent = false;
      spentLabel = 'Move Action (converted from Standard Action)';
    } else if (kind === 'immediate') {
      alreadySpent = Boolean(spent.immediate);
      spent.immediate = true;
      if (!spent.swift) {
        spent.swift = true;
      } else {
        spent.swiftLockedNextTurn = true;
      }
      spentLabel = 'Immediate Action';
    } else {
      alreadySpent = Boolean(spent[kind]);
      const cap = kind.charAt(0).toUpperCase() + kind.slice(1);
      spentLabel = `${cap} Action`;
      spent[kind] = true;
    }

    syncActionEconomyFromSpent(doc);
    return {
      consumed: !alreadySpent,
      alreadySpent,
      reason: spentLabel,
      spentLabel,
      usedType: kind,
      round: Number(doc.encounterRound || doc.tactical?.round) || 1,
      sourceLabel
    };
  }

  function syncCooldownOnDoc(doc, abilityKey, name, cooldownRounds, resourceId) {
    if (!doc.tactical || typeof doc.tactical !== 'object') doc.tactical = {};
    if (!doc.tactical.abilityCooldowns || typeof doc.tactical.abilityCooldowns !== 'object') {
      doc.tactical.abilityCooldowns = {};
    }
    if (!doc.specialAttackCooldowns || typeof doc.specialAttackCooldowns !== 'object') {
      doc.specialAttackCooldowns = {};
    }
    const curRound = Number(doc.tactical.round || doc.encounterRound) || 1;
    const waitRounds = Math.max(0, Number(cooldownRounds) || 0);
    if (waitRounds > 0) {
      const readyRound = curRound + waitRounds;
      doc.specialAttackCooldowns[abilityKey] = waitRounds;
      doc.tactical.abilityCooldowns[abilityKey] = {
        name: name || abilityKey,
        waitRounds,
        readyRound,
        rolledAtRound: curRound
      };
    } else {
      delete doc.specialAttackCooldowns[abilityKey];
      delete doc.tactical.abilityCooldowns[abilityKey];
    }

    const syncResList = (arr) => {
      if (!Array.isArray(arr)) return;
      arr.forEach(entry => {
        if (!entry || !Array.isArray(entry.resources)) return;
        const entryMatch = entry.id === abilityKey || String(entry.id || '').replace(/[^a-z0-9_:]+/gi, '_') === abilityKey;
        entry.resources.forEach(r => {
          if (!r) return;
          if ((resourceId && r.id === resourceId) || entryMatch) {
            r.cooldownRemaining = waitRounds;
          }
        });
      });
    };
    syncResList(doc.legoEntries);
    syncResList(doc.specialAbilities);
  }

  // --- Sprint E6 Shared Helpers: Timers, Morning Routines, Spell Matrix, Contingencies ---
  function getEffectiveHealCapGlobal(doc, maxHp) {
    const m = Math.max(1, Number(maxHp) || 1);
    const locked = (doc && doc.spellcasting && doc.spellcasting.matrix && doc.spellcasting.matrix.active)
      ? Math.max(0, Math.floor(Number(doc.spellcasting.matrix.lockedDamage) || 0))
      : 0;
    return Math.max(0, m - locked);
  }

  function ensureSpellE6Structures(doc) {
    if (!doc) return;
    if (!doc.spellcasting || typeof doc.spellcasting !== 'object') doc.spellcasting = {};
    if (!Array.isArray(doc.spellcasting.routines)) doc.spellcasting.routines = [];
    if (!Array.isArray(doc.spellcasting.contingencies)) doc.spellcasting.contingencies = [];
    if (doc.spellcasting.matrix === undefined) doc.spellcasting.matrix = null;
    if (!Array.isArray(doc.combatTimers)) doc.combatTimers = [];
    // Absorb any legacy periodicHpEffects into doc.combatTimers (idempotent)
    if (Array.isArray(doc.periodicHpEffects) && doc.periodicHpEffects.length > 0) {
      const curRound = Number(doc.tactical?.round || doc.encounterRound) || 1;
      doc.periodicHpEffects.forEach((eff, idx) => {
        if (!eff || !eff.name) return;
        const legacyId = eff.id || `legacy_hp_${idx}_${String(eff.name).toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
        if (!doc.combatTimers.some(t => t && t.id === legacyId)) {
          const rLeft = (eff.roundsLeft !== null && eff.roundsLeft !== undefined) ? Math.max(1, Number(eff.roundsLeft) || 1) : null;
          doc.combatTimers.push({
            id: legacyId,
            name: eff.name,
            kind: 'periodic',
            intervalRounds: 1,
            nextTickRound: curRound + 1,
            endRound: rLeft !== null ? (curRound + rLeft) : null,
            hpEffect: eff.type === 'heal' ? 'heal' : 'damage',
            formula: String(eff.amount || '1'),
            source: 'Periodic HP'
          });
        }
      });
      doc.periodicHpEffects = [];
    }
  }

  function normalizeMetamagicKeyList(mmList) {
    if (!Array.isArray(mmList)) return [];
    const canonicalize = (raw) => {
      const s = String(raw || '').toLowerCase().trim();
      if (!s) return '';
      if (s.includes('extend')) return 'extend';
      if (s.includes('persist')) return 'persistent';
      if (s.includes('quicken')) return 'quicken';
      if (s.includes('empower')) return 'empower';
      if (s.includes('maximize')) return 'maximize';
      if (s.includes('heighten')) return 'heighten';
      if (s.includes('silent')) return 'silent';
      if (s.includes('still')) return 'still';
      if (s.includes('widen')) return 'widen';
      if (s.includes('enlarge')) return 'enlarge';
      return s.replace(/^feat-/, '').replace(/-spell$/, '');
    };
    return mmList
      .map(m => canonicalize(typeof m === 'string' ? m : (m && (m.transform || m.featId || m.id || m.name))))
      .filter(Boolean)
      .sort();
  }

  function consumeSpellSlotOnDoc(doc, opts = {}) {
    if (!doc || !doc.spellcasting) return { ok: false, reason: 'no_spellcasting' };
    const disc = String(opts.discipline || 'spontaneous').toLowerCase().trim();
    if (disc === 'noslot' || disc === 'none' || opts.consumeSlot === false) {
      return { ok: true, discipline: 'noSlot', slotLabel: 'No Slot Spent', level: Number(opts.level) || 0 };
    }
    const targetId = String(opts.spellId || '').trim();
    const targetName = String(opts.spellName || opts.name || '').toLowerCase().trim();
    const wantMm = normalizeMetamagicKeyList(opts.metamagic);
    const reqLvl = Math.max(0, Math.floor(Number(opts.effectiveLevel ?? opts.slotLevel ?? opts.level) || 0));

    if (disc === 'prepared' || disc === 'divine') {
      const listKey = disc === 'divine' ? 'divineSpells' : 'preparedSpells';
      const list = Array.isArray(doc.spellcasting[listKey]) ? doc.spellcasting[listKey] : [];
      const matchesEntry = (sp) => {
        if (!sp || sp.isCast || sp.cast) return false;
        const idHit = targetId && sp.id && String(sp.id) === targetId;
        const nameHit = targetName && String(sp.name || '').toLowerCase().trim() === targetName;
        if (!idHit && !nameHit) return false;
        const spMm = normalizeMetamagicKeyList(sp.metamagic || sp.appliedMetamagic);
        if (spMm.length !== wantMm.length || spMm.some((k, i) => k !== wantMm[i])) return false;
        return true;
      };
      const spell = list.find(matchesEntry) || null;
      if (!spell) {
        return { ok: false, reason: 'not_prepared', detail: `${opts.spellName || targetId || 'Spell'} is not prepared (or already cast)` };
      }
      const engineRef = resolveRuleEngine();
      const mmRes = (engineRef && typeof engineRef.resolveMetamagic === 'function')
        ? engineRef.resolveMetamagic(spell, doc)
        : null;
      const effLvl = Math.max(0, Math.floor(Number(
        (mmRes && Number.isFinite(Number(mmRes.effectiveSlotLevel)))
          ? mmRes.effectiveSlotLevel
          : (spell.effectiveSlotLevel ?? spell.slotLevel ?? spell.level ?? reqLvl)
      ) || 0));
      const isDom = Boolean(spell.isDomainSpell);
      const slot = ensureSlotEntryForDiscipline(doc, disc, effLvl);
      const daily = Number(slot.daily) || 0;
      const used = Number(slot.used) || 0;
      if (disc === 'divine') {
        const domDaily = Number(slot.domainDaily) || 0;
        const domUsed = Number(slot.domainUsed) || 0;
        const regDaily = slot.regularDaily !== undefined ? Number(slot.regularDaily) : Math.max(0, daily - domDaily);
        const regUsed = Math.max(0, used - domUsed);
        if (!(used < daily && (isDom ? domUsed < domDaily : regUsed < regDaily))) {
          return { ok: false, reason: 'no_slots_remaining', detail: `No Lvl ${effLvl} ${isDom ? 'domain ' : ''}divine slots remaining` };
        }
        slot.used = used + 1;
        if (isDom) slot.domainUsed = Math.min(domDaily, domUsed + 1);
      } else {
        if (used >= daily) {
          return { ok: false, reason: 'no_slots_remaining', detail: `No Lvl ${effLvl} prepared slots remaining` };
        }
        slot.used = used + 1;
      }
      spell.isCast = true;
      spell.cast = true;
      return { ok: true, discipline: disc, level: effLvl, spell, slotLabel: `Lvl ${effLvl} ${disc === 'divine' ? 'Divine' : 'Prepared'} Slot` };
    }

    // Spontaneous
    const slot = ensureSlotEntryForDiscipline(doc, 'spontaneous', reqLvl);
    const daily = Number(slot.daily) || 0;
    const used = Number(slot.used) || 0;
    if (used >= daily) {
      return { ok: false, reason: 'no_slots_remaining', detail: `No Lvl ${reqLvl} spontaneous slots remaining` };
    }
    slot.used = used + 1;
    return { ok: true, discipline: 'spontaneous', level: reqLvl, slotLabel: `Lvl ${reqLvl} Spontaneous Slot` };
  }

  function applyBuffObjectOnDoc(doc, buffObj, opts = {}) {
    if (!doc || !buffObj) return null;
    if (!Array.isArray(doc.buffs)) doc.buffs = [];
    const copy = CharStore._fastCloneHistoryVal(buffObj);
    if (opts.routineId) copy.routineId = opts.routineId;

    const existingIdx = doc.buffs.findIndex(b => {
      if (!b) return false;
      if (opts.routineId && b.routineId && b.routineId === opts.routineId) return true;
      const sameSpell = (copy.baseSpellId && b.baseSpellId && b.baseSpellId === copy.baseSpellId)
        || (String(b.name || '').toLowerCase().trim() === String(copy.name || '').toLowerCase().trim());
      const sameWep = String(b.targetWeapon || '') === String(copy.targetWeapon || '');
      const sameEnergy = String(b.chosenEnergy || '') === String(copy.chosenEnergy || '');
      return sameSpell && sameWep && sameEnergy;
    });

    const prevBuff = existingIdx !== -1 ? doc.buffs[existingIdx] : null;
    const prevDelta = (prevBuff && prevBuff.active)
      ? (Number.isFinite(Number(prevBuff._tempHpDelta)) ? Math.max(0, Number(prevBuff._tempHpDelta)) : (Number(prevBuff.grantedTempHp) || 0))
      : 0;

    const grantedTempHp = Number(opts.grantedTempHp || copy.grantedTempHp || 0) || 0;
    if (grantedTempHp > 0 && doc.hp) {
      const curTempWithoutPrev = Math.max(0, (Number(doc.hp.temp) || 0) - prevDelta);
      const nextTemp = Math.max(curTempWithoutPrev, grantedTempHp);
      copy.grantedTempHp = grantedTempHp;
      copy._tempHpDelta = Math.max(0, nextTemp - curTempWithoutPrev);
      copy._tempHpSynced = true;
      copy.ruleFlags = Object.assign({}, copy.ruleFlags || {}, { tempHp: grantedTempHp });
      doc.hp.temp = nextTemp;
      doc.hp._lastPlayerChangeTs = Math.max(Date.now(), (Number(doc.hp._lastDmUpdateTs) || 0) + 100);
    }

    if (prevBuff && prevBuff.pinnedToCombat) copy.pinnedToCombat = true;
    if (existingIdx !== -1) doc.buffs[existingIdx] = copy;
    else doc.buffs.push(copy);
    return copy;
  }

  function advanceGameTimeOnDoc(doc, rounds, ctx = {}) {
    ensureSpellE6Structures(doc);
    const mode = ctx.mode || 'round';
    const notes = [];
    const timerTriggers = [];
    const tickRolls = (ctx.tickRolls && typeof ctx.tickRolls === 'object') ? ctx.tickRolls : {};
    const step = Math.max(0, Math.floor(Number(rounds) || 0));

    if (mode === 'round') {
      const curRound = Number(doc.tactical?.round || doc.encounterRound) || 1;
      // Tick combatTimers using absolute round numbers
      const nextTimers = [];
      doc.combatTimers.forEach(t => {
        if (!t) return;
        const kind = t.kind || 'periodic';
        let expired = false;
        if (kind === 'periodic') {
          const nextTick = Number(t.nextTickRound) || curRound;
          if (curRound >= nextTick) {
            const rollVal = tickRolls[t.id];
            const numericVal = Number.isFinite(Number(rollVal?.total ?? rollVal))
              ? Math.max(0, Math.floor(Number(rollVal?.total ?? rollVal)))
              : (Number.isFinite(Number(t.formula)) ? Math.max(0, Math.floor(Number(t.formula))) : 0);
            const rollDesc = rollVal && rollVal.rollDesc ? ` [${rollVal.rollDesc}]` : '';
            if (t.hpEffect === 'damage' && numericVal > 0 && doc.hp) {
              doc.hp.current = Math.max(-10, (Number(doc.hp.current) || 0) - numericVal);
              doc.hp._lastPlayerChangeTs = Math.max(Date.now(), (Number(doc.hp._lastDmUpdateTs) || 0) + 100);
              notes.push(`💥 ${t.name}: -${numericVal} HP${rollDesc}`);
            } else if (t.hpEffect === 'heal' && numericVal > 0 && doc.hp) {
              const maxHp = Number(doc.hp.max) || 1;
              const healCap = getEffectiveHealCapGlobal(doc, maxHp);
              const prevHp = Number(doc.hp.current) || 0;
              doc.hp.current = prevHp < healCap ? Math.min(healCap, prevHp + numericVal) : prevHp;
              doc.hp._lastPlayerChangeTs = Math.max(Date.now(), (Number(doc.hp._lastDmUpdateTs) || 0) + 100);
              notes.push(`💚 ${t.name}: +${numericVal} HP${rollDesc}`);
            } else {
              notes.push(`⏱️ ${t.name} triggered${t.formula ? ` (${t.formula})` : ''}`);
            }
            timerTriggers.push({ id: t.id, name: t.name, kind, formula: t.formula || '', hpEffect: t.hpEffect || null, total: numericVal, rollDesc });
            t.nextTickRound = curRound + Math.max(1, Math.floor(Number(t.intervalRounds) || 1));
          }
          if (t.endRound !== null && t.endRound !== undefined && curRound >= Number(t.endRound)) {
            expired = true;
            notes.push(`⌛ ${t.name} expired`);
          }
        } else if (kind === 'delayed') {
          if (t.endRound !== null && t.endRound !== undefined && curRound >= Number(t.endRound)) {
            expired = true;
            notes.push(`💥 ${t.name} detonated!`);
            timerTriggers.push({ id: t.id, name: t.name, kind, formula: t.formula || '', dc: t.dc || null });
          }
        } else if (kind === 'sustained') {
          if (t.endRound !== null && t.endRound !== undefined && curRound >= Number(t.endRound)) {
            expired = true;
            notes.push(`⌛ ${t.name} expired`);
          }
        }
        if (!expired) nextTimers.push(t);
      });
      doc.combatTimers = nextTimers;

      // Tick Spell Matrix remaining rounds
      const mat = doc.spellcasting.matrix;
      if (mat && mat.active) {
        if (typeof mat.remainingRounds === 'number') {
          mat.remainingRounds = Math.max(0, mat.remainingRounds - step);
          if (mat.remainingRounds <= 0) {
            notes.push(`🔷 ${mat.name || 'Spell Matrix'} expired (backlash HP unlocked)`);
            doc.spellcasting.matrix = null;
          }
        }
      }
      return { notes, timerTriggers };
    }

    if (mode === 'shortRest') {
      const prevRound = Number(ctx.prevRound || doc.tactical?.round || doc.encounterRound) || 1;
      const elapsedRound = prevRound + step;
      doc.combatTimers = doc.combatTimers.filter(t => {
        if (!t) return false;
        if (t.endRound !== null && t.endRound !== undefined) {
          const remaining = Number(t.endRound) - elapsedRound;
          if (remaining <= 0) {
            if (t.kind === 'delayed') {
              notes.push(`💥 ${t.name} detonated during Short Rest`);
              timerTriggers.push({ id: t.id, name: t.name, kind: 'delayed', formula: t.formula || '', dc: t.dc || null });
            } else {
              notes.push(`⌛ ${t.name} expired`);
            }
            return false;
          }
          // Rebase surviving timer to reset encounter round = 1
          t.endRound = 1 + remaining;
        }
        if (t.kind === 'periodic') {
          t.nextTickRound = 1 + Math.max(1, Math.floor(Number(t.intervalRounds) || 1));
        }
        return true;
      });
      const mat = doc.spellcasting.matrix;
      if (mat && mat.active && typeof mat.remainingRounds === 'number') {
        mat.remainingRounds = Math.max(0, mat.remainingRounds - step);
        if (mat.remainingRounds <= 0) {
          notes.push(`🔷 ${mat.name || 'Spell Matrix'} expired`);
          doc.spellcasting.matrix = null;
        }
      }
      return { notes, timerTriggers };
    }

    if (mode === 'longRest') {
      // Close Spell Matrix BEFORE Long Rest heals HP (matrix duration 10 min/CL cannot outlast 8h rest)
      if (doc.spellcasting.matrix && doc.spellcasting.matrix.active) {
        notes.push(`🔷 ${doc.spellcasting.matrix.name || 'Spell Matrix'} ended on Long Rest`);
        doc.spellcasting.matrix = null;
      }
      // Clear ephemeral combat timers
      doc.combatTimers = [];
      if (Array.isArray(doc.periodicHpEffects)) doc.periodicHpEffects = [];
      // Count down days on non-crafted contingencies (never wipe active contingencies!)
      if (Array.isArray(doc.spellcasting.contingencies)) {
        doc.spellcasting.contingencies = doc.spellcasting.contingencies.filter(c => {
          if (!c) return false;
          if (c.discharged) return false;
          if (c.kind === 'crafted') return true;
          if (typeof c.daysRemaining === 'number') {
            c.daysRemaining = Math.max(0, c.daysRemaining - 1);
            if (c.daysRemaining <= 0) {
              notes.push(`🔮 Contingency (${c.spellName || 'Spell'}) expired`);
              return false;
            }
          }
          return true;
        });
      }
      return { notes, timerTriggers };
    }
    return { notes, timerTriggers };
  }

  function applyMorningRoutineOnDoc(doc, opts = {}) {
    ensureSpellE6Structures(doc);
    const routines = doc.spellcasting.routines.filter(r => r && r.enabled !== false && (opts.manual || r.autoCastOnLongRest !== false));
    if (routines.length === 0) return { cast: [], skipped: [] };
    const engine = resolveRuleEngine();
    const cast = [];
    const skipped = [];
    const charLvl = Math.max(1, (Array.isArray(doc.levelProgression) ? doc.levelProgression.filter(r => r && r.active !== false).length : 0) || Number(doc.level) || 1);

    routines.forEach(r => {
      const slotRes = consumeSpellSlotOnDoc(doc, {
        discipline: r.discipline || 'spontaneous',
        spellId: r.spellId,
        spellName: r.spellName || r.name,
        level: r.slotLevel ?? r.level ?? 1,
        effectiveLevel: r.effectiveSlotLevel ?? r.slotLevel ?? r.level ?? 1,
        metamagic: r.metamagic || [],
        consumeSlot: r.consumeSlot !== false
      });
      if (!slotRes.ok) {
        skipped.push({ id: r.id, name: r.spellName || r.name, reason: slotRes.detail || slotRes.reason });
        return;
      }
      const effCl = Math.max(1, Number(r.casterLevel || charLvl) || 1);
      const spellStub = Object.assign(
        {},
        (opts.spellLookup && opts.spellLookup[r.id]) || {},
        {
          id: r.spellId || r.id,
          name: r.spellName || r.name,
          level: r.level ?? r.slotLevel ?? 1,
          casterLevel: effCl,
          metamagic: Array.isArray(r.metamagic) ? r.metamagic : [],
          ...(r.chosenEnergy ? { chosenEnergy: r.chosenEnergy, choice: r.chosenEnergy, chosenOption: r.chosenEnergy } : {})
        }
      );
      let buffObj = null;
      if (engine && typeof engine.resolveSpellBuffSpec === 'function' && typeof engine.buildBuffObject === 'function') {
        const spec = engine.resolveSpellBuffSpec(spellStub, doc, effCl);
        if (spec && spec.isBuffSpell) {
          const allBuffable = (typeof engine.getBuffableWeapons === 'function') ? engine.getBuffableWeapons(doc) : (doc.weapons || []);
          const wepObj = r.targetWeapon ? allBuffable.find(w => w && w.name === r.targetWeapon) : null;
          buffObj = engine.buildBuffObject(spec, {
            cl: effCl,
            spellItem: spellStub,
            chosenEnergy: r.chosenEnergy || null,
            targetWeapon: r.targetWeapon || null,
            weaponObj: wepObj
          });
          if (buffObj) {
            let grantedTempHp = Number(spec.evaluatedTempHp) || 0;
            if (!grantedTempHp && spec.tempHpFormula && typeof engine.rollOrEvaluateTempHp === 'function') {
              const rolled = engine.rollOrEvaluateTempHp(spec.tempHpFormula, { cl: effCl, level: charLvl, bab: Number(doc.bab) || 0 });
              grantedTempHp = Number(rolled?.total) || 0;
            }
            applyBuffObjectOnDoc(doc, buffObj, { routineId: r.id, grantedTempHp });
          }
        }
      }
      cast.push({
        id: r.id,
        name: buffObj ? buffObj.name : (r.spellName || r.name),
        durationText: buffObj ? buffObj.durationText : '',
        slotLabel: slotRes.slotLabel
      });
    });

    return { cast, skipped };
  }

  // 1. 'combat/advanceRound'
  CharStore.registerReducer('combat/advanceRound', (doc, action, stateObj) => {
    const engine = resolveRuleEngine();
    const payload = (action && action.payload) || {};
    if (engine && engine.combatRound && typeof engine.combatRound.advanceOnDoc === 'function') {
      const outcome = (payload.targetRound !== undefined)
        ? engine.combatRound.advanceToRoundOnDoc(doc, payload.targetRound, {
            mode: payload.mode || 'tick',
            epoch: payload.epoch,
            tickRolls: payload.tickRolls || null,
            rollFn: typeof payload.rollFn === 'function' ? payload.rollFn : null
          })
        : engine.combatRound.advanceOnDoc(doc, {
            tickRolls: payload.tickRolls || null,
            epoch: payload.epoch
          });
      setStoreOutcome(stateObj, outcome);
      return doc;
    }

    ensureCombatActionStructures(doc);
    ensureSpellE6Structures(doc);
    doc.tactical.round = (Number(doc.tactical.round || doc.encounterRound) || 1) + 1;
    doc.encounterRound = doc.tactical.round;

    const lockSwift = Boolean(doc.tactical.spentActions && doc.tactical.spentActions.swiftLockedNextTurn);
    doc.tactical.spentActions = {
      standard: false,
      move: false,
      swift: lockSwift,
      immediate: false,
      swiftLockedNextTurn: false
    };
    doc.tactical.aooUsed = 0;
    syncActionEconomyFromSpent(doc);

    const notes = [];
    if (doc.tactical.shieldBlockActive) {
      doc.tactical.shieldBlockActive = false;
      notes.push('Shield Block reset');
    }
    if (doc.tactical.charge) {
      doc.tactical.charge = false;
      notes.push('Charge AC penalty cleared');
    }
    if (doc.tactical.shieldBashed) {
      doc.tactical.shieldBashed = false;
      notes.push('Shield AC restored after Shield Bash');
    }
    if (doc.tactical.fightingDefensively) {
      doc.tactical.fightingDefensively = false;
      notes.push('Fighting Defensively reset');
    }
    if (doc.tactical.totalDefense) {
      doc.tactical.totalDefense = false;
      notes.push('Total Defense reset');
    }

    if (engine && typeof engine.tickRoundResources === 'function') {
      const tickRes = engine.tickRoundResources(doc);
      if (tickRes && Array.isArray(tickRes.notes)) {
        notes.push(...tickRes.notes);
      }
    }

    if (Array.isArray(doc.buffs)) {
      doc.buffs.forEach(b => {
        if (!b || b.active === false) return;
        const isPerm = /perm/i.test(String(b.duration || b.durationText || ''));
        if (isPerm) return;
        if (typeof b.durationRounds === 'number' && b.durationRounds > 0) {
          b.durationRounds = Math.max(0, b.durationRounds - 1);
          if (typeof b.rounds === 'number' && b.rounds > 0) {
            b.rounds = b.durationRounds;
          }
          if (b.durationRounds === 0) {
            b.active = false;
            b.durationText = 'Expired';
            subtractBuffTempHpContribution(doc, b);
            delete b._tempHpDelta;
            delete b._tempHpSynced;
            notes.push(`⌛ ${b.name || 'Buff'} expired`);
          } else {
            b.durationText = `${b.durationRounds} ${b.durationRounds === 1 ? 'round' : 'rounds'}`;
          }
        } else if (Number.isFinite(Number(b.rounds)) && Number(b.rounds) > 0) {
          b.rounds = Math.max(0, Number(b.rounds) - 1);
          if (b.rounds === 0) {
            b.active = false;
            b.durationText = 'Expired';
            subtractBuffTempHpContribution(doc, b);
            delete b._tempHpDelta;
            delete b._tempHpSynced;
            notes.push(`⌛ ${b.name || 'Buff'} expired`);
          } else {
            b.durationText = `${b.rounds} ${b.rounds === 1 ? 'round' : 'rounds'}`;
          }
        }
      });
    }

    const timeRes = advanceGameTimeOnDoc(doc, 1, {
      mode: 'round',
      tickRolls: action && action.payload ? action.payload.tickRolls : null
    });
    if (timeRes.notes.length > 0) notes.push(...timeRes.notes);

    doc.lastModified = new Date().toISOString();
    setStoreOutcome(stateObj, {
      status: 'round_advanced',
      round: doc.tactical.round,
      notes,
      timerTriggers: timeRes.timerTriggers
    });
    return doc;
  });

  // 2. 'combat/consumeAction'
  CharStore.registerReducer('combat/consumeAction', (doc, action, stateObj) => {
    const payload = (action && action.payload) || {};
    const out = applyConsumeActionOnDoc(doc, payload.actionType, payload.sourceLabel || '');
    setStoreOutcome(stateObj, out);
    return doc;
  });

  // 3. 'combat/toggleAction' & 'combat/resetActions'
  CharStore.registerReducer('combat/toggleAction', (doc, action, stateObj) => {
    ensureCombatActionStructures(doc);
    const type = action?.payload?.type;
    if (type && ['standard', 'move', 'swift', 'immediate'].includes(type)) {
      doc.tactical.spentActions[type] = !doc.tactical.spentActions[type];
      syncActionEconomyFromSpent(doc);
    }
    setStoreOutcome(stateObj, { status: 'action_toggled', type, actionEconomy: Object.assign({}, doc.actionEconomy) });
    return doc;
  });

  CharStore.registerReducer('combat/resetActions', (doc, _action, stateObj) => {
    ensureCombatActionStructures(doc);
    const lockSwift = Boolean(doc.tactical.spentActions && doc.tactical.spentActions.swiftLockedNextTurn);
    doc.tactical.spentActions = {
      standard: false,
      move: false,
      swift: lockSwift,
      immediate: false,
      swiftLockedNextTurn: false
    };
    doc.tactical.aooUsed = 0;
    syncActionEconomyFromSpent(doc);
    setStoreOutcome(stateObj, { status: 'actions_reset', actionEconomy: Object.assign({}, doc.actionEconomy) });
    return doc;
  });

  // 3b. 'combat/endEncounter' — Reset round, actions, 1-round tactical flags, encounter cooldowns, and ToB readied maneuvers
  CharStore.registerReducer('combat/endEncounter', (doc, action, stateObj) => {
    const engine = resolveRuleEngine();
    if (engine && engine.combatRound && typeof engine.combatRound.endEncounterOnDoc === 'function') {
      const outcome = engine.combatRound.endEncounterOnDoc(doc, (action && action.payload) || {});
      setStoreOutcome(stateObj, outcome);
      return doc;
    }

    ensureCombatActionStructures(doc);
    // Capture prevRound BEFORE resetting round=1 so active combatTimers rebase accurately.
    const prevRound = Math.max(1, Number(doc.tactical?.round || doc.encounterRound) || 1);
    doc.tactical.round = 1;
    doc.encounterRound = 1;
    doc.tactical.spentActions = {
      standard: false,
      move: false,
      swift: false,
      immediate: false,
      swiftLockedNextTurn: false
    };
    doc.tactical.aooUsed = 0;
    syncActionEconomyFromSpent(doc);

    doc.tactical.charge = false;
    doc.tactical.shieldBlockActive = false;
    doc.tactical.shieldBashed = false;
    doc.tactical.fightingDefensively = false;
    doc.tactical.totalDefense = false;
    doc.tactical.abilityCooldowns = {};
    doc.specialAttackCooldowns = {};
    resetPowerUsesOnDoc(doc, ['perEncounter']);

    let recoveredManeuvers = 0;
    if (doc.tomeOfBattle && Array.isArray(doc.tomeOfBattle.readiedManeuvers)) {
      doc.tomeOfBattle.readiedManeuvers.forEach((m) => {
        if (m && m.expended) {
          m.expended = false;
          recoveredManeuvers++;
        }
      });
    }

    // Rebase active combat timers to Round 1 so periodic effects do not stall across reset rounds
    if (Array.isArray(doc.combatTimers) && doc.combatTimers.length > 0) {
      doc.combatTimers = doc.combatTimers.filter(t => {
        if (!t) return false;
        if (t.endRound !== null && t.endRound !== undefined) {
          const remaining = Number(t.endRound) - prevRound;
          if (remaining <= 0) return false;
          t.endRound = 1 + remaining;
        }
        if (t.kind === 'periodic') {
          t.nextTickRound = 1 + Math.max(1, Math.floor(Number(t.intervalRounds) || 1));
        }
        return true;
      });
    }

    doc.lastModified = new Date().toISOString();
    setStoreOutcome(stateObj, {
      status: 'encounter_ended',
      round: 1,
      recoveredManeuvers,
      actionEconomy: Object.assign({}, doc.actionEconomy)
    });
    return doc;
  });

  // 4. 'combat/specialAttackRoll', 'combat/specialAttackRecharge', & 'combat/specialAttackReady'
  // Rule Crafter sub-power use counters (`doc.powerUses[abilityKey] = { used, mode }`).
  function resetPowerUsesOnDoc(doc, modes) {
    if (!doc || !doc.powerUses || typeof doc.powerUses !== 'object') return;
    Object.keys(doc.powerUses).forEach(function (k) {
      const rec = doc.powerUses[k];
      const mode = rec && typeof rec === 'object' ? rec.mode : '';
      if (!mode || modes.indexOf(mode) >= 0) delete doc.powerUses[k];
    });
  }

  // Canonical single-writer helper for spending magic item charges (never mutates item `qty`).
  // Mirrors updated `charges` / `dailyCharges` across bodySlots and gearPool copies sharing the same immutable `id`.
  function spendItemChargeOnDoc(doc, ref, cost = 1) {
    if (!doc || !ref || typeof ref !== 'object') return { ok: false, status: 'charge_source_missing' };
    const spend = Math.max(1, Math.floor(Number(cost) || 1));
    let liveItem = null;
    if (ref.sourceType === 'slot' && ref.slotKey && doc.bodySlots && doc.bodySlots[ref.slotKey]) {
      liveItem = doc.bodySlots[ref.slotKey];
    } else if (ref.sourceType === 'pool' && Array.isArray(doc.gearPool) && ref.poolId) {
      liveItem = doc.gearPool.find(g => g && (String(g.id || '') === String(ref.poolId) || String(g.inventoryId || '') === String(ref.poolId))) || null;
    }
    if (!liveItem) return { ok: false, status: 'charge_source_missing' };

    const mirrorPeers = (updater) => {
      const targetId = liveItem.id ? String(liveItem.id) : null;
      if (!targetId) return;
      if (doc.bodySlots && typeof doc.bodySlots === 'object') {
        Object.values(doc.bodySlots).forEach(s => {
          if (s && s !== liveItem && String(s.id || '') === targetId) updater(s);
        });
      }
      if (Array.isArray(doc.gearPool)) {
        doc.gearPool.forEach(g => {
          if (g && g !== liveItem && String(g.id || '') === targetId) updater(g);
        });
      }
    };

    const powerId = ref.powerId || null;
    if (powerId && liveItem.powerCharges && typeof liveItem.powerCharges === 'object' && liveItem.powerCharges[powerId] && liveItem.powerCharges[powerId].current !== undefined) {
      const pc = liveItem.powerCharges[powerId];
      const cur = Math.max(0, Number(pc.current) || 0);
      if (cur < spend) return { ok: false, status: 'uses_exhausted', remaining: cur };
      const next = Math.max(0, cur - spend);
      pc.current = next;
      mirrorPeers(p => { if (p.powerCharges && p.powerCharges[powerId]) p.powerCharges[powerId].current = next; });
      return { ok: true, status: 'charge_spent', remaining: next };
    }
    if (typeof liveItem.charges === 'number' && Number.isFinite(liveItem.charges)) {
      if (liveItem.charges < spend) return { ok: false, status: 'uses_exhausted', remaining: liveItem.charges };
      const next = Math.max(0, liveItem.charges - spend);
      liveItem.charges = next;
      if (!liveItem.rechargePeriod) liveItem.rechargePeriod = 'never';
      mirrorPeers(p => { p.charges = next; if (!p.rechargePeriod) p.rechargePeriod = 'never'; });
      return { ok: true, status: 'charge_spent', remaining: next };
    }
    if (liveItem.dailyCharges && typeof liveItem.dailyCharges === 'object' && Number(liveItem.dailyCharges.max) > 0) {
      const cur = liveItem.dailyCharges.current !== undefined ? Math.max(0, Number(liveItem.dailyCharges.current) || 0) : Number(liveItem.dailyCharges.max);
      if (cur < spend) return { ok: false, status: 'uses_exhausted', remaining: cur };
      const next = Math.max(0, cur - spend);
      liveItem.dailyCharges.current = next;
      mirrorPeers(p => { if (p.dailyCharges && typeof p.dailyCharges === 'object') p.dailyCharges.current = next; });
      return { ok: true, status: 'charge_spent', remaining: next };
    }
    if (Number(ref.seedMax) > 0) {
      const maxVal = Math.max(1, Math.floor(Number(ref.seedMax)));
      if (maxVal < spend) return { ok: false, status: 'uses_exhausted', remaining: maxVal };
      const next = Math.max(0, maxVal - spend);
      if (powerId) {
        if (!liveItem.powerCharges || typeof liveItem.powerCharges !== 'object') liveItem.powerCharges = {};
        liveItem.powerCharges[powerId] = { current: next, max: maxVal, rechargePeriod: 'never' };
        mirrorPeers(p => {
          if (!p.powerCharges || typeof p.powerCharges !== 'object') p.powerCharges = {};
          p.powerCharges[powerId] = { current: next, max: maxVal, rechargePeriod: 'never' };
        });
      } else {
        liveItem.charges = next;
        liveItem.maxCharges = maxVal;
        liveItem.rechargePeriod = 'never';
        mirrorPeers(p => { p.charges = next; p.maxCharges = maxVal; p.rechargePeriod = 'never'; });
      }
      return { ok: true, status: 'charge_spent', remaining: next };
    }
    return { ok: false, status: 'charge_source_missing' };
  }

  CharStore.registerReducer('inventory/spendItemCharge', (doc, action, stateObj) => {
    const payload = (action && action.payload) || {};
    const res = spendItemChargeOnDoc(doc, payload.itemChargeRef || payload, payload.cost || 1);
    setStoreOutcome(stateObj, res);
    return doc;
  });

  CharStore.registerReducer('combat/specialAttackRoll', (doc, action, stateObj) => {
    const payload = (action && action.payload) || {};
    const abilityKey = payload.abilityKey;
    if (!abilityKey) {
      setStoreOutcome(stateObj, { status: 'invalid_payload' });
      return doc;
    }
    // A recharging ability (breath weapon, cooldown power) cannot be used before its ready round.
    const cdRec = doc.tactical && doc.tactical.abilityCooldowns && doc.tactical.abilityCooldowns[abilityKey];
    const readyAt = cdRec && typeof cdRec === 'object' ? (Number(cdRec.readyRound) || 0) : 0;
    const roundNow = Number((doc.tactical && doc.tactical.round) || doc.encounterRound) || 1;
    if (!payload.force && readyAt > roundNow) {
      setStoreOutcome(stateObj, { status: 'on_cooldown', abilityKey, readyRound: readyAt, roundsLeft: readyAt - roundNow });
      return doc;
    }
    const usesMax = Math.max(0, Number(payload.usesMax) || 0);
    const usageMode = String(payload.usageMode || '');
    const itemChargeRef = payload.itemChargeRef && typeof payload.itemChargeRef === 'object' ? payload.itemChargeRef : null;
    if (usageMode === 'charges' && itemChargeRef) {
      const spendRes = spendItemChargeOnDoc(doc, itemChargeRef, payload.cost || 1);
      if (!spendRes.ok) {
        setStoreOutcome(stateObj, { status: spendRes.status, abilityKey, usesMax, remaining: spendRes.remaining });
        return doc;
      }
    } else if (usesMax && (usageMode === 'perDay' || usageMode === 'perEncounter' || usageMode === 'perHour' || usageMode === 'charges')) {
      if (!doc.powerUses || typeof doc.powerUses !== 'object' || Array.isArray(doc.powerUses)) doc.powerUses = {};
      const prev = doc.powerUses[abilityKey];
      const used = Math.max(0, Number(prev && typeof prev === 'object' ? prev.used : prev) || 0);
      if (used >= usesMax) {
        setStoreOutcome(stateObj, { status: 'uses_exhausted', abilityKey, usesMax });
        return doc;
      }
      doc.powerUses[abilityKey] = { used: used + 1, mode: usageMode };
    }
    const actOut = applyConsumeActionOnDoc(doc, payload.actionType || 'standard', payload.name || abilityKey);
    if (payload.cooldownRounds !== undefined && payload.cooldownRounds !== null && Number(payload.cooldownRounds) > 0) {
      syncCooldownOnDoc(doc, abilityKey, payload.name || abilityKey, Number(payload.cooldownRounds), payload.resourceId);
    }
    setStoreOutcome(stateObj, {
      status: 'special_attack_rolled',
      abilityKey,
      cooldownRounds: Number(payload.cooldownRounds) || 0,
      actionOutcome: actOut
    });
    return doc;
  });

  CharStore.registerReducer('combat/specialAttackRecharge', (doc, action, stateObj) => {
    const payload = (action && action.payload) || {};
    const abilityKey = payload.abilityKey;
    if (!abilityKey) {
      setStoreOutcome(stateObj, { status: 'invalid_payload' });
      return doc;
    }
    const waitRounds = Math.max(1, Number(payload.cooldownRounds) || 1);
    syncCooldownOnDoc(doc, abilityKey, payload.name || abilityKey, waitRounds, payload.resourceId);
    setStoreOutcome(stateObj, {
      status: 'special_attack_recharged',
      abilityKey,
      cooldownRounds: waitRounds
    });
    return doc;
  });

  CharStore.registerReducer('combat/specialAttackReady', (doc, action, stateObj) => {
    const payload = (action && action.payload) || {};
    const abilityKey = payload.abilityKey;
    if (!abilityKey) {
      setStoreOutcome(stateObj, { status: 'invalid_payload' });
      return doc;
    }
    syncCooldownOnDoc(doc, abilityKey, payload.name || abilityKey, 0, payload.resourceId);
    setStoreOutcome(stateObj, {
      status: 'special_attack_ready',
      abilityKey
    });
    return doc;
  });

  // Explicit manual/GM reset of tracked power uses (perHour / perEncounter / perDay), separate from round cooldown clear.
  CharStore.registerReducer('combat/powerUsesReset', (doc, action, stateObj) => {
    const payload = (action && action.payload) || {};
    const abilityKey = payload.abilityKey;
    if (!abilityKey) {
      setStoreOutcome(stateObj, { status: 'invalid_payload' });
      return doc;
    }
    if (doc.powerUses && typeof doc.powerUses === 'object' && Object.prototype.hasOwnProperty.call(doc.powerUses, abilityKey)) {
      delete doc.powerUses[abilityKey];
    }
    setStoreOutcome(stateObj, {
      status: 'power_uses_reset',
      abilityKey
    });
    return doc;
  });

  // 5. 'combat/triggerReactiveMode'
  CharStore.registerReducer('combat/triggerReactiveMode', (doc, action, stateObj) => {
    const payload = (action && action.payload) || {};
    const engine = resolveRuleEngine();
    if (!engine || typeof engine.activateLegoMode !== 'function') {
      setStoreOutcome(stateObj, { status: 'invalid_payload' });
      return doc;
    }
    const res = engine.activateLegoMode(doc, payload.entryId, payload.modeId, payload.inputValues || {});
    if (!res) {
      setStoreOutcome(stateObj, { status: 'not_found' });
      return doc;
    }
    const actOut = applyConsumeActionOnDoc(doc, payload.actionType || 'immediate', `${payload.entryId} (${payload.modeId})`);
    setStoreOutcome(stateObj, {
      status: 'reactive_mode_triggered',
      result: res,
      actionOutcome: actOut
    });
    return doc;
  });

  const DEFAULT_TACTICAL_MOD_KEYS = [
    'flanking', 'charge', 'higherGround', 'heedlessCharge',
    'fightingDefensively', 'totalDefense', 'shieldBlockActive', 'shieldBashed',
    'powerAttackActive', 'combatExpertiseActive',
    'rapidShot', 'manyshot', 'pointBlankShot', 'deadlyAim',
    'targetInMelee', 'coverPenalty', 'defensiveCastingActive',
    'rangePenalty', 'enhanceArrow', 'trueStrike', 'sneakAttack', 'bootsHaste', 'witchlightSpeed'
  ];

  function isAllowedTacticalModKey(key) {
    if (!key || typeof key !== 'string') return false;
    const engine = resolveRuleEngine();
    const list = (engine && Array.isArray(engine.TACTICAL_MOD_KEYS))
      ? engine.TACTICAL_MOD_KEYS
      : DEFAULT_TACTICAL_MOD_KEYS;
    return list.includes(key);
  }

  // 6. 'combat/toggleTacticalMod', 'combat/adjustPowerAttack', 'combat/adjustCombatExpertise',
  //    'combat/switchWeaponSet', 'combat/toggleBuff', & 'combat/removeBuff'
  CharStore.registerReducer('combat/toggleTacticalMod', (doc, action, stateObj) => {
    ensureCombatActionStructures(doc);
    const payload = (action && action.payload) || {};
    if (payload.globalIdx !== undefined && payload.globalIdx !== null) {
      const idx = Number(payload.globalIdx);
      if (Array.isArray(doc.tacticalRiders) && doc.tacticalRiders[idx]) {
        const nextAct = payload.value !== undefined
          ? Boolean(payload.value)
          : !Boolean(doc.tacticalRiders[idx].active);
        doc.tacticalRiders[idx].active = nextAct;
      }
      setStoreOutcome(stateObj, { status: 'modifier_toggled', globalIdx: idx });
      return doc;
    }
    const rawKey = payload.key;
    const resolvedKey = rawKey === 'shieldBlock' ? 'shieldBlockActive' : rawKey;
    if (!resolvedKey || !isAllowedTacticalModKey(resolvedKey)) {
      setStoreOutcome(stateObj, { status: 'invalid_payload' });
      return doc;
    }
    const nextVal = payload.value !== undefined
      ? Boolean(payload.value)
      : !Boolean(doc.tactical[resolvedKey]);
    doc.tactical[resolvedKey] = nextVal;
    if (resolvedKey === 'fightingDefensively' && nextVal) {
      doc.tactical.totalDefense = false;
    } else if (resolvedKey === 'totalDefense' && nextVal) {
      // PHB p.142: Total Defense is a standard action and you can't attack, so the attack-only options
      // (Fighting Defensively, Combat Expertise PHB p.92, Power Attack PHB p.98) cannot apply alongside it.
      doc.tactical.fightingDefensively = false;
      doc.tactical.combatExpertise = 0;
      doc.tactical.powerAttack = 0;
    }
    setStoreOutcome(stateObj, { status: 'tactical_toggled', key: resolvedKey, value: doc.tactical[resolvedKey] });
    return doc;
  });

  // Toggle a cast-time metamagic entry in `doc.tactical.armedMetamagic[]` (Sprint E5 — Epic A).
  // Enforces transform-based deduplication, max 1 Metamagic Rod per spell (DMG p.236), and daily uses.
  CharStore.registerReducer('combat/toggleArmedMetamagic', (doc, action, stateObj) => {
    ensureCombatActionStructures(doc);
    const payload = (action && action.payload) || {};
    const entryId = String(payload.id || payload.featId || payload.itemId || '').trim();
    if (!entryId) {
      setStoreOutcome(stateObj, { status: 'invalid_payload' });
      return doc;
    }
    if (!Array.isArray(doc.tactical.armedMetamagic)) doc.tactical.armedMetamagic = [];

    const existingIdx = doc.tactical.armedMetamagic.findIndex(m => m && m.id === entryId);
    if (existingIdx >= 0) {
      const removed = doc.tactical.armedMetamagic.splice(existingIdx, 1)[0];
      setStoreOutcome(stateObj, { status: 'armed_metamagic_toggled', id: entryId, armed: false, removed });
      return doc;
    }

    const engineRef = (typeof root !== 'undefined' && root.RuleEngine) || (typeof RuleEngine !== 'undefined' ? RuleEngine : null);
    const reqDiscipline = payload.discipline ? String(payload.discipline).toLowerCase().trim() : 'all';
    const catalog = (engineRef && typeof engineRef.listCastTimeMetamagic === 'function')
      ? engineRef.listCastTimeMetamagic(doc, { discipline: reqDiscipline, includeIneligible: true })
      : [];
    const cat = catalog.find(c => c && (c.id === entryId || c.featId === entryId || c.itemId === entryId)) || null;
    if (!cat) {
      setStoreOutcome(stateObj, { status: 'metamagic_feat_missing', id: entryId });
      return doc;
    }

    if (cat.usesRemaining !== null && cat.usesRemaining <= 0) {
      setStoreOutcome(stateObj, { status: 'charges_exhausted', id: cat.id, name: cat.name });
      return doc;
    }

    if (reqDiscipline !== 'all' && cat.eligible === false) {
      setStoreOutcome(stateObj, { status: 'ineligible_metamagic', id: cat.id, name: cat.name, reason: cat.ineligibleReason || 'Ineligible' });
      return doc;
    }

    // Enforce max 1 Rod per spell
    if (cat.kind === 'rod' && doc.tactical.armedMetamagic.some(m => m && m.kind === 'rod')) {
      setStoreOutcome(stateObj, { status: 'max_one_rod_per_spell', id: cat.id, name: cat.name });
      return doc;
    }

    // Enforce transform-based deduplication (e.g. Empower Feat + Empower Rod conflict)
    if (cat.transform && doc.tactical.armedMetamagic.some(m => m && m.transform && m.transform === cat.transform)) {
      setStoreOutcome(stateObj, { status: 'duplicate_metamagic_transform', id: cat.id, transform: cat.transform, name: cat.name });
      return doc;
    }

    const rs = (engineRef && engineRef.rulesets && engineRef.rulesets.dnd35) || {};
    const maxLvl = Number(rs.metamagicRules?.maxSpellLevel ?? 9);
    const baseLvl = Math.max(0, Math.floor(Number(payload.baseLevel) || 0));
    const entry = {
      id: cat.id,
      kind: cat.kind,
      featId: cat.featId || null,
      itemId: cat.itemId || null,
      itemInstanceId: cat.itemInstanceId || null,
      itemName: cat.itemName || null,
      transform: cat.transform || ''
    };
    if (cat.variableSlot) {
      const reqH = Number(payload.heightenTo);
      entry.heightenTo = Number.isFinite(reqH) && reqH > baseLvl
        ? Math.min(maxLvl, Math.floor(reqH))
        : Math.min(maxLvl, Math.max(1, baseLvl + 1));
    }

    doc.tactical.armedMetamagic.push(entry);
    setStoreOutcome(stateObj, { status: 'armed_metamagic_toggled', id: cat.id, armed: true, entry });
    return doc;
  });

  CharStore.registerReducer('combat/setArmedHeighten', (doc, action, stateObj) => {
    ensureCombatActionStructures(doc);
    const payload = (action && action.payload) || {};
    const engineRef = (typeof root !== 'undefined' && root.RuleEngine) || (typeof RuleEngine !== 'undefined' ? RuleEngine : null);
    const maxLvl = Number(engineRef?.rulesets?.dnd35?.metamagicRules?.maxSpellLevel ?? 9);
    const entryId = String(payload.id || 'feat-heighten-spell').trim();
    const targetLvl = Math.floor(Number(payload.heightenTo));
    const baseLvl = payload.baseLevel !== undefined && payload.baseLevel !== null && Number.isFinite(Number(payload.baseLevel))
      ? Math.max(0, Math.floor(Number(payload.baseLevel)))
      : null;
    if (!Number.isFinite(targetLvl) || targetLvl < 1 || targetLvl > maxLvl || (baseLvl !== null && targetLvl <= baseLvl)) {
      setStoreOutcome(stateObj, { status: 'invalid_heighten', heightenTo: payload.heightenTo, maxSpellLevel: maxLvl });
      return doc;
    }
    if (!Array.isArray(doc.tactical.armedMetamagic)) doc.tactical.armedMetamagic = [];
    const hit = doc.tactical.armedMetamagic.find(m => m && (m.id === entryId || m.transform === 'heighten'));
    if (!hit) {
      setStoreOutcome(stateObj, { status: 'invalid_payload', id: entryId });
      return doc;
    }
    hit.heightenTo = targetLvl;
    setStoreOutcome(stateObj, { status: 'armed_heighten_set', id: hit.id, heightenTo: targetLvl });
    return doc;
  });

  CharStore.registerReducer('combat/clearArmedMetamagic', (doc, _action, stateObj) => {
    ensureCombatActionStructures(doc);
    const prevCount = Array.isArray(doc.tactical.armedMetamagic) ? doc.tactical.armedMetamagic.length : 0;
    doc.tactical.armedMetamagic = [];
    setStoreOutcome(stateObj, { status: 'armed_metamagic_cleared', clearedCount: prevCount });
    return doc;
  });

  // Select the active `modes[]` entry of a class feature / feat (Rage, Bardic Music ...): `doc.activeModes[entryId] = modeId`.
  // `modeId: null` switches the entry off (read by RuleEngine.evaluateV3Entry via `character.activeModes`).
  CharStore.registerReducer('combat/setActiveMode', (doc, action, stateObj) => {
    const payload = (action && action.payload) || {};
    const entryId = String(payload.entryId || '').trim();
    if (!entryId) {
      setStoreOutcome(stateObj, { status: 'invalid_payload' });
      return doc;
    }
    if (!doc.activeModes || typeof doc.activeModes !== 'object') doc.activeModes = {};
    if (payload.modeId === null || payload.modeId === undefined || payload.modeId === '') {
      delete doc.activeModes[entryId];
    } else {
      doc.activeModes[entryId] = String(payload.modeId);
    }
    setStoreOutcome(stateObj, { status: 'mode_set', entryId, modeId: doc.activeModes[entryId] || null });
    return doc;
  });

  // Weapon mode selector (Flaming Burst, Energy Assault ...): picking the active mode again switches it off.
  // Writes the weapon's `activeModeId`, `doc.activeModes[weaponId|name]` and, when the mode adds damage dice, its tactical rider.
  CharStore.registerReducer('combat/selectWeaponMode', (doc, action, stateObj) => {
    const payload = (action && action.payload) || {};
    const wep = Array.isArray(doc.weapons)
      ? ((payload.weaponId ? doc.weapons.find(w => w && w.id === payload.weaponId) : null)
        || doc.weapons.find(w => w && w.name === payload.weaponName))
      : null;
    if (!wep) {
      setStoreOutcome(stateObj, { status: 'not_found' });
      return doc;
    }
    wep.activeModeId = (wep.activeModeId === payload.modeId) ? null : payload.modeId;
    if (!doc.activeModes || typeof doc.activeModes !== 'object') doc.activeModes = {};
    doc.activeModes[wep.id || wep.name] = wep.activeModeId;
    const r = payload.rider;
    if (wep.activeModeId && r && r.name && r.dice) {
      if (!Array.isArray(doc.tacticalRiders)) doc.tacticalRiders = [];
      const existing = doc.tacticalRiders.find(m => m && m.name === r.name);
      if (existing) existing.active = true;
      else {
        doc.tacticalRiders.push({
          schemaVersion: 3,
          id: r.id || ('rider_' + String(r.name).toLowerCase().replace(/[^a-z0-9]+/g, '_')),
          name: r.name,
          source: wep.name,
          active: true,
          effects: [{ type: 'roll', kind: 'Damage', dice: r.dice, dmgType: r.dmgType || 'Energy' }]
        });
      }
    }
    setStoreOutcome(stateObj, { status: 'weapon_mode_set', weapon: wep.name, weaponId: wep.id || '', modeId: wep.activeModeId });
    return doc;
  });

  function _resolveTacticalLimits(doc) {
    const rs = (typeof root !== 'undefined' && (root.DnD35Ruleset || root.RuleEngine?.rulesets?.dnd35)) || null;
    if (rs && typeof rs.getTacticalLimits === 'function') return rs.getTacticalLimits(doc);
    const bab = Math.max(0, Number(doc && doc.bab) || 0);
    return { bab, hasPowerAttack: true, hasCombatExpertise: true, powerAttackMax: bab, combatExpertiseMax: Math.min(5, bab) };
  }

  CharStore.registerReducer('combat/adjustPowerAttack', (doc, action, stateObj) => {
    ensureCombatActionStructures(doc);
    const payload = (action && action.payload) || {};
    const limits = _resolveTacticalLimits(doc);
    const cur = Number(doc.tactical.powerAttack) || 0;
    const requested = payload.value !== undefined
      ? Number(payload.value)
      : (cur + (Number(payload.delta) || 0));
    const maxCap = limits.powerAttackMax;
    doc.tactical.powerAttack = Math.max(0, Math.min(maxCap, requested));
    // Power Attack is declared when attacking (PHB p.98); Total Defense forbids attacking (PHB p.142).
    if (doc.tactical.powerAttack > 0) doc.tactical.totalDefense = false;
    setStoreOutcome(stateObj, {
      status: 'power_attack_adjusted',
      value: doc.tactical.powerAttack,
      max: maxCap,
      featRequired: (!limits.hasPowerAttack && requested > 0) ? 'Power Attack' : ''
    });
    return doc;
  });

  CharStore.registerReducer('combat/adjustCombatExpertise', (doc, action, stateObj) => {
    ensureCombatActionStructures(doc);
    const payload = (action && action.payload) || {};
    const limits = _resolveTacticalLimits(doc);
    const cur = Number(doc.tactical.combatExpertise) || 0;
    const requested = payload.value !== undefined
      ? Number(payload.value)
      : (cur + (Number(payload.delta) || 0));
    const maxCap = limits.combatExpertiseMax;
    doc.tactical.combatExpertise = Math.max(0, Math.min(maxCap, requested));
    // Combat Expertise applies only when attacking in melee (PHB p.92); Total Defense forbids attacking (PHB p.142).
    if (doc.tactical.combatExpertise > 0) doc.tactical.totalDefense = false;
    setStoreOutcome(stateObj, {
      status: 'combat_expertise_adjusted',
      value: doc.tactical.combatExpertise,
      max: maxCap,
      featRequired: (!limits.hasCombatExpertise && requested > 0) ? 'Combat Expertise' : ''
    });
    return doc;
  });

  CharStore.registerReducer('combat/spendAoO', (doc, action, stateObj) => {
    ensureCombatActionStructures(doc);
    doc.tactical.aooUsed = (Number(doc.tactical.aooUsed) || 0) + 1;
    setStoreOutcome(stateObj, { status: 'aoo_spent', aooUsed: doc.tactical.aooUsed });
    return doc;
  });

  CharStore.registerReducer('combat/resetAoO', (doc, action, stateObj) => {
    ensureCombatActionStructures(doc);
    doc.tactical.aooUsed = 0;
    setStoreOutcome(stateObj, { status: 'aoo_reset', aooUsed: 0 });
    return doc;
  });

  function _isPureShieldSafe(engine, item, nameStr) {
    if (engine && typeof engine.isPureShieldItem === 'function') {
      return engine.isPureShieldItem(item, nameStr);
    }
    const offName = String(nameStr || (typeof item === 'string' ? item : item?.name) || '').trim();
    if (!offName || offName === 'None' || offName === '-') return true;
    if (/buckler/i.test(offName)) return true;
    if (item && typeof item === 'object') {
      const cat = String(item.category || '').toLowerCase().trim();
      const dmgT = String(item.dmgType || item.weapon?.dmgType || '').toLowerCase().trim();
      if (cat === 'shield' || dmgT === 'shield') return true;
    }
    return /\bshield\b/i.test(offName) && !/shield\s*bash/i.test(offName);
  }

  function syncHandState(doc, opts = {}) {
    ensureCombatActionStructures(doc);
    if (!doc.tactical.weaponSets || typeof doc.tactical.weaponSets !== 'object') {
      const wList = Array.isArray(doc.weapons) ? doc.weapons : [];
      doc.tactical.weaponSets = {
        activeSets: [1],
        activeSet: 1,
        set1: { mainWeapon: doc.activeWeapon && doc.activeWeapon !== 'None' ? doc.activeWeapon : (wList[0]?.name || 'Unarmed Strike'), grip: '1-Hand' },
        set2: { mainWeapon: doc.activeOffHand && doc.activeOffHand !== 'None' ? doc.activeOffHand : (wList[1]?.name || 'None'), grip: 'Off-Hand' }
      };
    }
    const sets = doc.tactical.weaponSets;
    const engine = (typeof root !== 'undefined' && root.RuleEngine) ? root.RuleEngine : null;
    const mh = doc.bodySlots?.mainHand || null;
    const oh = doc.bodySlots?.offHand || null;
    const mhOccupied = Boolean(mh && mh.name && mh.name !== '-');
    const ohOccupied = Boolean(oh && oh.name && oh.name !== '-');
    const s1Main = sets.set1?.mainWeapon || (mhOccupied ? mh.name : doc.activeWeapon) || 'Unarmed Strike';
    const mainIsDouble = engine && typeof engine.isDoubleWeapon === 'function' ? engine.isDoubleWeapon(s1Main) : false;
    const mainIsTwoHand = engine && typeof engine.isTwoHandedWeapon === 'function' ? engine.isTwoHandedWeapon(s1Main) : false;
    const hasOversized = engine && typeof engine.hasOversizedWeaponFeat === 'function' ? engine.hasOversizedWeaponFeat(doc) : false;

    if (!Array.isArray(doc.tacticalRiders)) doc.tacticalRiders = [];
    let twfMod = doc.tacticalRiders.find(m => m && m.name && (m.name.includes('TWF') || m.name.includes('Two-Weapon')));
    if (!twfMod) {
      twfMod = {
        id: 'rider-twf',
        schemaVersion: 3,
        name: 'Two-Weapon Fighting (TWF)',
        source: 'Combat',
        combatScope: 'melee',
        riderType: 'TWF',
        active: false,
        notes: 'Extra Off-Hand Attack (RAW TWF)',
        effects: []
      };
      doc.tacticalRiders.push(twfMod);
    }

    const setNum = Number(opts.setNum) || 1;
    let blockedByTwoHand = false;

    if (opts.source === 'slot') {
      if (opts.slotKey === 'offHand' && ohOccupied && oh.active !== false && mhOccupied && mh.active !== false && mainIsTwoHand && !mainIsDouble && !hasOversized) {
        oh.active = false;
        blockedByTwoHand = true;
      }
      const next1 = mhOccupied ? (mh.active !== false) : (Array.isArray(sets.activeSets) ? sets.activeSets.includes(1) : true);
      let next2 = ohOccupied ? (oh.active !== false) : (Array.isArray(sets.activeSets) ? sets.activeSets.includes(2) : false);
      if (next1 && mainIsTwoHand && !mainIsDouble && !hasOversized) {
        next2 = false;
        if (ohOccupied) oh.active = false;
      }
      sets.activeSets = [next1 ? 1 : 0, next2 ? 2 : 0].filter(Boolean);
      doc.activeWeaponSet = next1 ? 1 : (next2 ? 2 : 1);
    } else {
      doc.activeWeaponSet = setNum;
      if (Array.isArray(opts.activeSets)) {
        sets.activeSets = Array.from(new Set(opts.activeSets.filter(n => n === 1 || n === 2))).sort((a, b) => a - b);
      } else if (!Array.isArray(sets.activeSets)) {
        sets.activeSets = [1];
      }
      if (mainIsTwoHand && !mainIsDouble && !hasOversized) {
        if (!sets.set1) sets.set1 = { mainWeapon: s1Main || 'Unarmed Strike', grip: '2-Hand' };
        if (!sets.set2) sets.set2 = { mainWeapon: 'None', grip: 'Off-Hand' };
        sets.set1.grip = '2-Hand';
        sets.set2.mainWeapon = 'None';
        sets.set2.grip = 'Off-Hand';
        const wantsEmpty = Array.isArray(opts.activeSets) && opts.activeSets.length === 0;
        sets.activeSets = wantsEmpty ? [] : [1];
        if (mhOccupied) mh.active = !wantsEmpty;
        if (ohOccupied) oh.active = false;
      } else {
        const nextIs1 = sets.activeSets.includes(1);
        const nextIs2 = sets.activeSets.includes(2);
        if (mhOccupied) mh.active = nextIs1;
        if (ohOccupied) oh.active = nextIs2;
      }
    }

    const is1 = sets.activeSets.includes(1);
    const is2 = sets.activeSets.includes(2);
    const isDual = is1 && is2;
    sets.activeSet = isDual ? 'both' : (is2 ? 2 : (is1 ? 1 : 'none'));

    if (mainIsDouble && sets.set2 && sets.set1) {
      sets.set2.mainWeapon = sets.set1.mainWeapon;
      sets.set2.grip = 'Off-Hand';
    }

    if (isDual) {
      doc.activeWeapon = sets.set1?.mainWeapon || (mhOccupied ? mh.name : 'Unarmed Strike');
      doc.activeOffHand = mainIsDouble ? doc.activeWeapon : (sets.set2?.mainWeapon || (ohOccupied ? oh.name : 'None'));
      if (sets.set1) sets.set1.grip = '1-Hand';
      let isOffWeapon;
      if (typeof opts.isOffWeapon === 'boolean') {
        isOffWeapon = opts.isOffWeapon;
      } else if (mainIsDouble) {
        isOffWeapon = true;
      } else {
        isOffWeapon = !_isPureShieldSafe(engine, oh, doc.activeOffHand);
      }
      twfMod.active = isOffWeapon;
    } else if (is1) {
      doc.activeWeapon = sets.set1?.mainWeapon || (mhOccupied ? mh.name : 'Unarmed Strike');
      doc.activeOffHand = 'None';
      if (sets.set1) sets.set1.grip = (mainIsDouble || (mainIsTwoHand && !hasOversized)) ? '2-Hand' : (sets.set1.grip || '1-Hand');
      twfMod.active = false;
    } else if (is2) {
      doc.activeWeapon = sets.set2?.mainWeapon || (ohOccupied ? oh.name : 'None');
      doc.activeOffHand = 'None';
      twfMod.active = false;
    } else {
      doc.activeWeapon = 'None';
      doc.activeOffHand = 'None';
      twfMod.active = false;
    }

    return {
      setNum: is1 ? 1 : (is2 ? 2 : setNum),
      isTwoHandLocked: Boolean(mainIsTwoHand && !mainIsDouble && !hasOversized && (opts.source !== 'slot' || is1)),
      blockedByTwoHand,
      mainWeaponName: mhOccupied ? mh.name : s1Main
    };
  }

  function applyWeaponSetStateToDoc(doc, payload) {
    return syncHandState(doc, {
      source: 'weaponSet',
      setNum: payload?.setNum,
      activeSets: Array.isArray(payload?.activeSets) ? payload.activeSets : undefined,
      isOffWeapon: typeof payload?.isOffWeapon === 'boolean' ? payload.isOffWeapon : undefined
    });
  }

  CharStore.registerReducer('combat/switchWeaponSet', (doc, action, stateObj) => {
    const payload = (action && action.payload) || {};
    const res = applyWeaponSetStateToDoc(doc, payload);
    setStoreOutcome(stateObj, { status: 'weapon_set_switched', setNum: res.setNum, isTwoHandLocked: res.isTwoHandLocked });
    return doc;
  });

  CharStore.registerReducer('combat/setOffHand', (doc, action, stateObj) => {
    ensureCombatActionStructures(doc);
    const payload = (action && action.payload) || {};
    const engine = (typeof root !== 'undefined' && root.RuleEngine) ? root.RuleEngine : null;
    const currentMainWep = doc.activeWeapon || doc.tactical?.weaponSets?.set1?.mainWeapon;
    const mainIsDouble = engine && typeof engine.isDoubleWeapon === 'function' ? engine.isDoubleWeapon(currentMainWep) : false;
    const mainIsTwoHand = engine && typeof engine.isTwoHandedWeapon === 'function' ? engine.isTwoHandedWeapon(currentMainWep) : false;
    const hasOversized = engine && typeof engine.hasOversizedWeaponFeat === 'function' ? engine.hasOversizedWeaponFeat(doc) : false;
    const isTwoHandLocked = mainIsTwoHand && !mainIsDouble && !hasOversized;

    const requested = String(payload.activeOffHand || 'None');
    doc.activeOffHand = isTwoHandLocked ? 'None' : requested;
    setStoreOutcome(stateObj, { status: 'offhand_set', activeOffHand: doc.activeOffHand, isTwoHandLocked });
    return doc;
  });

  CharStore.registerReducer('combat/setWeaponSelection', (doc, action, stateObj) => {
    ensureCombatActionStructures(doc);
    const payload = (action && action.payload) || {};
    const activeWeapon = String(payload.activeWeapon || doc.activeWeapon || 'None');
    doc.activeWeapon = activeWeapon;
    const engine = (typeof root !== 'undefined' && root.RuleEngine) ? root.RuleEngine : null;
    const wep = (doc.weapons || []).find(w => w && w.name === activeWeapon) || null;
    const isDouble = engine && typeof engine.isDoubleWeapon === 'function' ? engine.isDoubleWeapon(wep || activeWeapon) : false;
    const isTwoHand = engine && typeof engine.isTwoHandedWeapon === 'function' ? engine.isTwoHandedWeapon(activeWeapon) : false;
    const hasOversized = engine && typeof engine.hasOversizedWeaponFeat === 'function' ? engine.hasOversizedWeaponFeat(doc) : false;
    const autoClearOffHand = Boolean(isTwoHand && !isDouble && !hasOversized);
    if (autoClearOffHand) {
      if (wep) wep.grip = '2-Hand';
      doc.activeOffHand = 'None';
      if (doc.tactical && doc.tactical.weaponSets) {
        if (doc.tactical.weaponSets.set1) {
          doc.tactical.weaponSets.set1.mainWeapon = activeWeapon;
          doc.tactical.weaponSets.set1.grip = '2-Hand';
        }
        if (doc.tactical.weaponSets.set2) {
          doc.tactical.weaponSets.set2.mainWeapon = 'None';
          doc.tactical.weaponSets.set2.grip = 'Off-Hand';
        }
        doc.tactical.weaponSets.activeSets = [1];
        doc.tactical.weaponSets.activeSet = 1;
      }
      const twfMod = (doc.tacticalRiders || []).find(m => m && m.name && (m.name.includes('TWF') || m.name.includes('Two-Weapon')));
      if (twfMod) twfMod.active = false;
    }
    setStoreOutcome(stateObj, { status: 'weapon_selected', activeWeapon, autoClearOffHand, grip: wep ? wep.grip : (isTwoHand ? '2-Hand' : '') });
    return doc;
  });

  CharStore.registerReducer('combat/setAmmoSelection', (doc, action, stateObj) => {
    ensureCombatActionStructures(doc);
    const payload = (action && action.payload) || {};
    doc.tactical.selectedArrow = String(payload.selectedArrow || 'standard');
    setStoreOutcome(stateObj, { status: 'ammo_selected', selectedArrow: doc.tactical.selectedArrow });
    return doc;
  });

  function getBuffTempHpAmount(b, payloadTemp = 0) {
    if (!b || typeof b !== 'object') return Math.max(0, Number(payloadTemp) || 0);
    return Math.max(
      0,
      Number(payloadTemp) || 0,
      Number(b.grantedTempHp) || 0,
      Number(b.tempHpGranted) || 0,
      Number(b.tempHp) || 0,
      Number(b.ruleFlags?.tempHp) || 0
    );
  }

  function subtractBuffTempHpContribution(doc, b, payloadTemp = 0) {
    if (!doc || !doc.hp || !b) return;
    const curTemp = Math.max(0, Number(doc.hp.temp) || 0);
    if (curTemp <= 0) return;
    const contrib = Number.isFinite(Number(b._tempHpDelta))
      ? Math.max(0, Number(b._tempHpDelta))
      : getBuffTempHpAmount(b, payloadTemp);
    if (contrib > 0) {
      doc.hp.temp = Math.max(0, curTemp - contrib);
    }
  }

  function applyBuffTempHpNonStacking(doc, buffCopy, prevBuff = null) {
    if (!doc || !buffCopy) return 0;
    const granted = getBuffTempHpAmount(buffCopy);
    if (granted <= 0) return 0;
    if (!doc.hp || typeof doc.hp !== 'object') doc.hp = { current: 10, max: 10, temp: 0 };
    const prevDelta = (prevBuff && prevBuff.active !== false)
      ? (Number.isFinite(Number(prevBuff._tempHpDelta)) ? Math.max(0, Number(prevBuff._tempHpDelta)) : getBuffTempHpAmount(prevBuff))
      : 0;
    const baseTemp = Math.max(0, (Number(doc.hp.temp) || 0) - prevDelta);
    const nextTemp = Math.max(baseTemp, granted);
    const delta = Math.max(0, nextTemp - baseTemp);
    doc.hp.temp = nextTemp;
    doc.hp._lastPlayerChangeTs = Math.max(Date.now(), (Number(doc.hp._lastDmUpdateTs) || 0) + 100);
    buffCopy.grantedTempHp = granted;
    delete buffCopy.tempHpGranted;
    buffCopy._tempHpDelta = delta;
    buffCopy._tempHpSynced = true;
    buffCopy.ruleFlags = Object.assign({}, buffCopy.ruleFlags || {}, { tempHp: granted });
    return granted;
  }

  CharStore.registerReducer('combat/toggleBuff', (doc, action, stateObj) => {
    const payload = (action && action.payload) || {};
    const idx = Number(payload.index);
    if (!Array.isArray(doc.buffs) || !doc.buffs[idx]) {
      setStoreOutcome(stateObj, { status: 'not_found' });
      return doc;
    }
    const b = doc.buffs[idx];
    const wasActive = b.active !== false;
    const nextActive = !wasActive;
    b.active = nextActive;
    if (wasActive && !nextActive && doc.hp) {
      subtractBuffTempHpContribution(doc, b, payload.grantedTempHp);
      if (b._tempHpDelta !== undefined) delete b._tempHpDelta;
    }
    setStoreOutcome(stateObj, { status: 'buff_toggled', index: idx, active: b.active });
    return doc;
  });

  CharStore.registerReducer('combat/removeBuff', (doc, action, stateObj) => {
    const payload = (action && action.payload) || {};
    const idx = Number(payload.index);
    if (!Array.isArray(doc.buffs) || !doc.buffs[idx]) {
      setStoreOutcome(stateObj, { status: 'not_found' });
      return doc;
    }
    const b = doc.buffs[idx];
    if (b && b.active !== false && doc.hp) {
      subtractBuffTempHpContribution(doc, b, payload.grantedTempHp);
    }
    doc.buffs.splice(idx, 1);
    setStoreOutcome(stateObj, { status: 'buff_removed', index: idx });
    return doc;
  });

  CharStore.registerReducer('combat/addBuff', (doc, action, stateObj) => {
    const payload = (action && action.payload) || {};
    const buffEntry = payload.buff || payload;
    if (!buffEntry || typeof buffEntry !== 'object' || !buffEntry.name) {
      setStoreOutcome(stateObj, { status: 'invalid_payload' });
      return doc;
    }
    const res = upsertBuffEntryOnDoc(doc, buffEntry);
    setStoreOutcome(stateObj, { status: 'buff_added', name: buffEntry.name, updated: Boolean(res && res.updated) });
    return doc;
  });

  CharStore.registerReducer('combat/acceptIncomingBuff', (doc, action, stateObj) => {
    const payload = (action && action.payload) || {};
    const incoming = payload.buff;
    if (!incoming || typeof incoming !== 'object' || !incoming.name) {
      setStoreOutcome(stateObj, { status: 'invalid_payload' });
      return doc;
    }
    if (!Array.isArray(doc.buffs)) doc.buffs = [];
    const copy = JSON.parse(JSON.stringify(incoming));
    copy.active = true;
    copy.schemaVersion = 3;
    if (!copy.origin || typeof copy.origin !== 'object') copy.origin = {};
    copy.origin.external = true;

    const nameKey = String(copy.name || '').toLowerCase().trim();
    const baseKey = String(copy.baseSpellId || '').toLowerCase().trim();
    const wepKey = String(copy.targetWeapon || '').toLowerCase().trim();
    const energyKey = String(copy.chosenEnergy || '').toLowerCase().trim();

    const existingIdx = doc.buffs.findIndex(b => {
      if (!b) return false;
      const sameSpell = (baseKey && b.baseSpellId && String(b.baseSpellId).toLowerCase().trim() === baseKey)
        || (nameKey && String(b.name || '').toLowerCase().trim() === nameKey);
      if (!sameSpell) return false;
      const sameWep = String(b.targetWeapon || '').toLowerCase().trim() === wepKey;
      const sameEnergy = String(b.chosenEnergy || '').toLowerCase().trim() === energyKey;
      return sameWep && sameEnergy;
    });

    const prevBuff = existingIdx >= 0 ? doc.buffs[existingIdx] : null;
    if (prevBuff && prevBuff.active !== false && !payload.forceReplace) {
      const existingCl = Math.max(1, Number(prevBuff.casterLevel || prevBuff.cl || doc.level) || 1);
      const incomingCl = Math.max(1, Number(copy.casterLevel || copy.cl) || 1);
      if (existingCl > incomingCl) {
        setStoreOutcome(stateObj, {
          status: 'lower_cl_conflict',
          existingName: prevBuff.name || copy.name,
          existingCl,
          incomingCl
        });
        return doc;
      }
    }

    if (prevBuff && prevBuff.pinnedToCombat) {
      copy.pinnedToCombat = true;
    }
    delete copy._tempHpSynced;
    delete copy._tempHpDelta;
    applyBuffTempHpNonStacking(doc, copy, prevBuff);

    if (existingIdx >= 0) {
      doc.buffs[existingIdx] = copy;
    } else {
      doc.buffs.push(copy);
    }
    setStoreOutcome(stateObj, {
      status: 'buff_accepted',
      name: copy.name,
      replaced: existingIdx >= 0,
      offerId: copy.origin.offerId || null
    });
    return doc;
  });

  // =========================================================================
  // Phase R4: Pure Inventory & Gear Pool Reducers ('inventory/*')
  // =========================================================================
  function ensureInventoryDocStructures(doc) {
    if (!doc || typeof doc !== 'object') return;
    if (!doc.bodySlots || typeof doc.bodySlots !== 'object') doc.bodySlots = {};
    if (!Array.isArray(doc.gearPool)) doc.gearPool = [];
    if (!Array.isArray(doc.consumables)) doc.consumables = [];
    if (!Array.isArray(doc.weapons)) doc.weapons = [];
    if (!doc.tactical || typeof doc.tactical !== 'object') doc.tactical = {};
    if (!doc.tactical.weaponSets || typeof doc.tactical.weaponSets !== 'object') {
      doc.tactical.weaponSets = {
        activeSet: 1,
        activeSets: [1],
        set1: { mainWeapon: doc.activeWeapon || 'None', grip: doc.activeGrip || '1-Hand' },
        set2: { mainWeapon: doc.activeOffHand || 'None', grip: 'Off-Hand' }
      };
    }
  }

  // Resolves the gearPool row an equipped slot / weapon row was created from.
  // Immutable `poolItemId` link first; display-name match only for legacy rows saved before the link existed.
  function findLinkedPoolItem(doc, ref) {
    if (!doc || !Array.isArray(doc.gearPool) || !ref) return null;
    if (ref.poolItemId !== undefined && ref.poolItemId !== null && ref.poolItemId !== '') {
      const byId = doc.gearPool.find(p => p && String(p.id) === String(ref.poolItemId));
      if (byId) return byId;
    }
    const nameLower = String(ref.name || '').toLowerCase().trim();
    if (!nameLower || nameLower === '-') return null;
    return doc.gearPool.find(p => p && String(p.name || '').toLowerCase().trim() === nameLower) || null;
  }

  function unequipSlotOnDoc(doc, slotKey) {
    ensureInventoryDocStructures(doc);
    const slot = doc.bodySlots[slotKey];
    if (!slot || !slot.name || slot.name === '-') return null;
    const engine = resolveRuleEngine();
    const existingInPool = findLinkedPoolItem(doc, slot);
    if (existingInPool) {
      existingInPool.isEquipped = false;
    } else {
      const cat = slot.category || (engine && typeof engine.inferInventoryItemCategory === 'function' ? engine.inferInventoryItemCategory(slot) : 'Wondrous');
      doc.gearPool.push({
        id: slot.id || ('pool_' + Date.now() + '_' + Math.floor(Math.random() * 1000)),
        baseItemId: slot.baseItemId,
        name: slot.name,
        masterDbName: slot.masterDbName || slot.name,
        category: cat,
        slot: slotKey,
        qty: 1,
        weight: Number(slot.weight) || 0,
        cost: Number(slot.cost) || 0,
        desc: slot.desc || slot.description || '',
        benefit: slot.benefit || '',
        description: slot.description || slot.desc || '',
        material: slot.material,
        enhancementBonus: slot.enhancementBonus,
        enhancements: Array.isArray(slot.enhancements) ? slot.enhancements.slice() : undefined,
        schemaVersion: 3,
        weapon: slot.weapon ? JSON.parse(JSON.stringify(slot.weapon)) : undefined,
        armor: slot.armor ? JSON.parse(JSON.stringify(slot.armor)) : undefined,
        effects: Array.isArray(slot.effects) ? JSON.parse(JSON.stringify(slot.effects)) : undefined,
        dice: slot.weapon?.damageDice || slot.dice,
        critMin: slot.weapon?.baseCritRange || slot.critMin,
        critRange: slot.weapon?.baseCritRange || slot.critRange,
        critMult: slot.weapon?.critMultiplier || slot.critMult,
        handedness: slot.weapon?.handedness || slot.handedness,
        dmgType: slot.weapon?.dmgType || slot.weapon?.damageType || slot.dmgType,
        isLight: slot.isLight,
        bonusType: slot.bonusType,
        maxDex: slot.armor?.maxDex ?? slot.maxDex,
        checkPenalty: slot.armor?.armorCheckPenalty ?? slot.checkPenalty,
        spellFailure: slot.armor?.arcaneSpellFailure ?? slot.spellFailure,
        dailyCharges: slot.dailyCharges ? JSON.parse(JSON.stringify(slot.dailyCharges)) : undefined,
        ruleFlags: slot.ruleFlags ? JSON.parse(JSON.stringify(slot.ruleFlags)) : undefined,
        tacticalBadges: Array.isArray(slot.tacticalBadges) ? JSON.parse(JSON.stringify(slot.tacticalBadges)) : undefined,
        isBelt: false,
        isEquipped: false
      });
    }
    const unequippedName = slot.name;
    doc.bodySlots[slotKey] = { name: '-', active: false, weight: 0, cost: 0, desc: '' };
    if (slotKey === 'mainHand') {
      if (doc.tactical?.weaponSets?.set1) {
        doc.tactical.weaponSets.set1.mainWeapon = 'None';
      }
      doc.activeWeapon = 'None';
    } else if (slotKey === 'offHand') {
      if (doc.tactical?.weaponSets?.set2) {
        doc.tactical.weaponSets.set2.mainWeapon = 'None';
      }
      doc.activeOffHand = 'None';
    }
    return unequippedName;
  }

  function resolveTargetBodySlotKey(doc, item, forceSlotKey) {
    if (forceSlotKey) return forceSlotKey;
    const engine = resolveRuleEngine();
    const cat = item.category || (engine && typeof engine.inferInventoryItemCategory === 'function' ? engine.inferInventoryItemCategory(item) : 'Other');
    const slotText = String(item.slot || '').toLowerCase();
    const map = {
      Head: 'head',
      Eyes: 'eyes',
      Neck: 'neck',
      Shoulders: 'shoulders',
      Armor: 'armor',
      Torso: 'torso',
      Bracers: 'bracers',
      Gloves: 'gloves',
      Belt: 'belt',
      Boots: 'boots',
      Shield: 'offHand',
      Weapon: 'mainHand'
    };
    if (map[cat]) return map[cat];
    if (cat === 'Ring' || slotText.includes('ring')) {
      const r1 = doc.bodySlots?.ring1;
      const r2 = doc.bodySlots?.ring2;
      if (!r1 || !r1.name || r1.name === '-') return 'ring1';
      if (!r2 || !r2.name || r2.name === '-') return 'ring2';
      return 'ring1';
    }
    if (slotText.includes('head') || slotText.includes('helm')) return 'head';
    if (slotText.includes('eye') || slotText.includes('face') || slotText.includes('goggle')) return 'eyes';
    if (slotText.includes('neck') || slotText.includes('throat') || slotText.includes('amulet')) return 'neck';
    if (slotText.includes('shoulder') || slotText.includes('cloak') || slotText.includes('cape')) return 'shoulders';
    if (slotText.includes('armor') || slotText === 'body') return 'armor';
    if (slotText.includes('torso') || slotText.includes('vest') || slotText.includes('shirt')) return 'torso';
    if (slotText.includes('arm') || slotText.includes('bracer') || slotText.includes('wrist')) return 'bracers';
    if (slotText.includes('hand') || slotText.includes('glove') || slotText.includes('gauntlet')) return 'gloves';
    if (slotText.includes('belt') || slotText.includes('waist')) return 'belt';
    if (slotText.includes('feet') || slotText.includes('boot') || slotText.includes('shoe')) return 'boots';
    if (slotText.includes('off') || slotText.includes('shield')) return 'offHand';
    if (slotText.includes('main') || slotText.includes('weapon')) return 'mainHand';
    return null;
  }

  // 1. 'inventory/adjustPoolQty' ({ itemId, delta })
  CharStore.registerReducer('inventory/adjustPoolQty', (doc, action, stateObj) => {
    ensureInventoryDocStructures(doc);
    const payload = (action && action.payload) || {};
    const item = doc.gearPool.find(p => p && String(p.id) === String(payload.itemId));
    if (!item) {
      setStoreOutcome(stateObj, { status: 'not_found' });
      return doc;
    }
    const curQty = (item.qty !== undefined && item.qty !== null) ? Number(item.qty) : 1;
    const nextQty = payload.value !== undefined
      ? Math.max(0, Number(payload.value) || 0)
      : Math.max(0, curQty + (Number(payload.delta) || 0));
    item.qty = nextQty;
    const cleanName = String(item.name || '').toLowerCase().trim();
    const cons = doc.consumables.find(c => c && String(c.name || '').toLowerCase().trim() === cleanName);
    if (cons) {
      cons.qty = item.qty;
    }
    setStoreOutcome(stateObj, { status: 'pool_qty_adjusted', itemId: item.id, qty: item.qty, name: item.name });
    return doc;
  });

  // 2. 'inventory/togglePoolBelt' ({ itemId })
  CharStore.registerReducer('inventory/togglePoolBelt', (doc, action, stateObj) => {
    ensureInventoryDocStructures(doc);
    const payload = (action && action.payload) || {};
    const item = doc.gearPool.find(p => p && String(p.id) === String(payload.itemId));
    if (!item) {
      setStoreOutcome(stateObj, { status: 'not_found' });
      return doc;
    }
    item.isBelt = payload.value !== undefined ? Boolean(payload.value) : !Boolean(item.isBelt);
    item.inBelt = item.isBelt;
    const cleanName = String(item.name || '').toLowerCase().trim();
    if (item.isBelt) {
      const exists = doc.consumables.some(c => c && String(c.name || '').toLowerCase().trim() === cleanName);
      if (!exists) {
        doc.consumables.push({
          name: item.name,
          qty: (item.qty !== undefined && item.qty !== null) ? Number(item.qty) : 1,
          effect: item.desc || item.benefit || 'Quick-use belt item'
        });
      }
    } else if (item.category !== 'Consumable') {
      doc.consumables = doc.consumables.filter(c => !c || String(c.name || '').toLowerCase().trim() !== cleanName);
    }
    setStoreOutcome(stateObj, { status: 'pool_belt_toggled', itemId: item.id, isBelt: item.isBelt, name: item.name });
    return doc;
  });

  // 3. 'inventory/deletePoolItem' ({ itemId })
  CharStore.registerReducer('inventory/deletePoolItem', (doc, action, stateObj) => {
    ensureInventoryDocStructures(doc);
    const payload = (action && action.payload) || {};
    const idx = doc.gearPool.findIndex(p => p && String(p.id) === String(payload.itemId));
    if (idx < 0) {
      setStoreOutcome(stateObj, { status: 'not_found' });
      return doc;
    }
    const item = doc.gearPool[idx];
    const cleanName = String(item.name || '').toLowerCase().trim();
    doc.gearPool.splice(idx, 1);
    doc.consumables = doc.consumables.filter(c => !c || String(c.name || '').toLowerCase().trim() !== cleanName);
    if (item.category === 'Weapon') {
      const mhName = String(doc.bodySlots?.mainHand?.name || '').toLowerCase().trim();
      const ohName = String(doc.bodySlots?.offHand?.name || '').toLowerCase().trim();
      if (mhName !== cleanName && ohName !== cleanName) {
        doc.weapons = doc.weapons.filter(w => !w || String(w.name || '').toLowerCase().trim() !== cleanName);
      }
    }
    setStoreOutcome(stateObj, { status: 'pool_item_deleted', itemId: payload.itemId, name: item.name });
    return doc;
  });

  // 4. 'inventory/equipPoolItem' ({ itemId, forceSlotKey })
  CharStore.registerReducer('inventory/equipPoolItem', (doc, action, stateObj) => {
    ensureInventoryDocStructures(doc);
    const payload = (action && action.payload) || {};
    const engine = resolveRuleEngine();
    const item = doc.gearPool.find(p => p && (String(p.id) === String(payload.itemId) || (payload.itemName && String(p.name || '').toLowerCase().trim() === String(payload.itemName).toLowerCase().trim())));
    if (!item) {
      setStoreOutcome(stateObj, { status: 'not_found' });
      return doc;
    }
    if (!item.category || item.category === 'Other') {
      item.category = (engine && typeof engine.inferInventoryItemCategory === 'function')
        ? engine.inferInventoryItemCategory(item)
        : (item.type || 'Other');
    }
    const targetSlotKey = resolveTargetBodySlotKey(doc, item, payload.forceSlotKey || payload.targetSlot || null);
    if (!targetSlotKey) {
      setStoreOutcome(stateObj, { status: 'no_target_slot', itemId: item.id, name: item.name });
      return doc;
    }

    let twoHandWarningMsg = '';
    const isTwoHand = Boolean(engine && typeof engine.isTwoHandedWeapon === 'function' && engine.isTwoHandedWeapon(item));
    if (targetSlotKey === 'mainHand' && isTwoHand) {
      const offSlot = doc.bodySlots.offHand;
      if (offSlot && offSlot.name && offSlot.name !== '-') {
        const oldOffName = unequipSlotOnDoc(doc, 'offHand');
        twoHandWarningMsg = `2-Handed Weapon Rule: "${item.name}" requires two hands, so Off-Hand item "${oldOffName}" was automatically unequipped.`;
      }
    } else if (targetSlotKey === 'offHand') {
      const mainSlot = doc.bodySlots.mainHand;
      if (mainSlot && mainSlot.name && mainSlot.name !== '-' && engine && typeof engine.isTwoHandedWeapon === 'function' && engine.isTwoHandedWeapon(mainSlot)) {
        const oldMainName = unequipSlotOnDoc(doc, 'mainHand');
        twoHandWarningMsg = `2-Handed Conflict: Equipping "${item.name}" in Off-Hand automatically unequipped 2-handed weapon "${oldMainName}".`;
      }
    }

    const currentInSlot = doc.bodySlots[targetSlotKey];
    if (currentInSlot && currentInSlot.name && currentInSlot.name !== '-' && currentInSlot.name !== item.name) {
      unequipSlotOnDoc(doc, targetSlotKey);
    }

    const normDc = (engine && typeof engine.normalizeItemDailyCharges === 'function')
      ? engine.normalizeItemDailyCharges(item)
      : item.dailyCharges;

    doc.bodySlots[targetSlotKey] = {
      poolItemId: item.id,
      baseItemId: item.baseItemId,
      name: item.name,
      masterDbName: item.masterDbName || item.name,
      category: item.category,
      active: true,
      weight: Number(item.weight) || 0,
      cost: Number(item.cost) || 0,
      desc: item.desc || item.description || '',
      benefit: item.benefit || '',
      description: item.description || item.desc || '',
      scope: item.scope || '',
      targetSkill: item.targetSkill || '',
      schemaVersion: 3,
      material: item.material,
      enhancementBonus: item.enhancementBonus,
      enhancements: Array.isArray(item.enhancements) ? item.enhancements.slice() : undefined,
      weapon: item.weapon ? JSON.parse(JSON.stringify(item.weapon)) : undefined,
      armor: item.armor ? JSON.parse(JSON.stringify(item.armor)) : undefined,
      effects: Array.isArray(item.effects) ? JSON.parse(JSON.stringify(item.effects)) : undefined,
      dice: item.weapon?.damageDice || item.dice,
      critMin: item.weapon?.baseCritRange || item.critMin || item.critRange || item.weaponMeta?.critMin,
      critRange: item.weapon?.baseCritRange || item.critRange || item.critMin || item.weaponMeta?.critMin,
      critMult: item.weapon?.critMultiplier || item.critMult || item.weaponMeta?.critMult,
      handedness: item.weapon?.handedness || item.handedness || item.weaponMeta?.handedness,
      dmgType: item.weapon?.dmgType || item.weapon?.damageType || item.dmgType,
      isLight: item.isLight || Boolean(engine && typeof engine.isLightWeapon === 'function' && engine.isLightWeapon(item)),
      parent: item.parent,
      dailyCharges: normDc ? JSON.parse(JSON.stringify(normDc)) : undefined,
      bonusType: item.bonusType,
      strBonus: item.strBonus,
      dexBonus: item.dexBonus,
      conBonus: item.conBonus,
      intBonus: item.intBonus,
      wisBonus: item.wisBonus,
      chaBonus: item.chaBonus,
      skillBonus: item.skillBonus,
      skillBonuses: item.skillBonuses ? JSON.parse(JSON.stringify(item.skillBonuses)) : undefined,
      fortBonus: item.fortBonus,
      refBonus: item.refBonus,
      willBonus: item.willBonus,
      speedBonus: item.speedBonus,
      clBonus: item.clBonus,
      maxDex: item.armor?.maxDex ?? item.maxDex,
      checkPenalty: item.armor?.armorCheckPenalty ?? item.checkPenalty,
      spellFailure: item.armor?.arcaneSpellFailure ?? item.spellFailure,
      ruleFlags: item.ruleFlags ? JSON.parse(JSON.stringify(item.ruleFlags)) : undefined,
      tacticalBadges: Array.isArray(item.tacticalBadges) ? JSON.parse(JSON.stringify(item.tacticalBadges)) : undefined,
      combatModifiers: item.combatModifiers ? JSON.parse(JSON.stringify(item.combatModifiers)) : undefined
    };
    item.isEquipped = true;

    if (item.category === 'Weapon') {
      const wepDice = item.weapon?.damageDice || item.dice;
      const wepDmgType = item.weapon?.dmgType || item.weapon?.damageType || item.dmgType;
      const existingWep = doc.weapons.find(w => w && w.poolItemId !== undefined && w.poolItemId !== null && String(w.poolItemId) === String(item.id))
        || doc.weapons.find(w => w && String(w.name || '').toLowerCase() === String(item.name || '').toLowerCase());
      const targetGrip = isTwoHand ? '2-Hand' : (targetSlotKey === 'offHand' ? 'Off-Hand' : '1-Hand');
      if (existingWep) {
        existingWep.schemaVersion = 3;
        existingWep.poolItemId = item.id;
        existingWep.grip = targetGrip;
        if (item.weapon) existingWep.weapon = JSON.parse(JSON.stringify(item.weapon));
        if (Array.isArray(item.effects)) existingWep.effects = JSON.parse(JSON.stringify(item.effects));
        if (wepDice) existingWep.dice = wepDice;
        if (item.weapon?.baseCritRange || item.critMin || item.critRange) existingWep.critMin = item.weapon?.baseCritRange || item.critMin || item.critRange;
        if (item.weapon?.critMultiplier || item.critMult) existingWep.critMult = item.weapon?.critMultiplier || item.critMult;
        if (wepDmgType) existingWep.dmgType = wepDmgType;
        if (item.weapon?.handedness || item.handedness) existingWep.handedness = item.weapon?.handedness || item.handedness;
        if (item.enhancementBonus !== undefined) existingWep.enhancementBonus = item.enhancementBonus;
        if (item.isLight !== undefined) existingWep.isLight = item.isLight;
      } else {
        doc.weapons.push({
          schemaVersion: 3,
          poolItemId: item.id,
          baseItemId: item.baseItemId,
          name: item.name,
          grip: targetGrip,
          handedness: item.weapon?.handedness || item.handedness || item.weaponMeta?.handedness,
          weapon: item.weapon ? JSON.parse(JSON.stringify(item.weapon)) : undefined,
          effects: Array.isArray(item.effects) ? JSON.parse(JSON.stringify(item.effects)) : undefined,
          dice: wepDice || (isTwoHand ? '2d6' : '1d6'),
          critMin: item.weapon?.baseCritRange || item.critMin || item.critRange || item.weaponMeta?.critMin || 20,
          critMult: item.weapon?.critMultiplier || item.critMult || item.weaponMeta?.critMult || 2,
          enhancementBonus: item.enhancementBonus || 0,
          dmgType: wepDmgType || 'Slashing',
          bonusType: item.bonusType || 'Enhancement',
          isLight: item.isLight || Boolean(engine && typeof engine.isLightWeapon === 'function' && engine.isLightWeapon(item)),
          ruleFlags: item.ruleFlags ? JSON.parse(JSON.stringify(item.ruleFlags)) : undefined,
          tags: isTwoHand ? ['two-handed'] : (targetSlotKey === 'offHand' ? ['off-hand'] : [])
        });
      }
      if (targetSlotKey === 'mainHand') {
        doc.activeWeapon = item.name;
      }
    }

    if (targetSlotKey === 'mainHand') {
      const isDoubleWep = Boolean(engine && typeof engine.isDoubleWeapon === 'function' && engine.isDoubleWeapon(item));
      if (doc.tactical?.weaponSets?.set1) {
        doc.tactical.weaponSets.set1.mainWeapon = item.name;
        doc.tactical.weaponSets.set1.grip = (isDoubleWep || isTwoHand) ? '2-Hand' : '1-Hand';
      }
      if (isDoubleWep && doc.tactical?.weaponSets?.set2) {
        doc.tactical.weaponSets.set2.mainWeapon = item.name;
        doc.tactical.weaponSets.set2.grip = 'Off-Hand';
        doc.tactical.weaponSets.activeSets = [1];
        doc.tactical.weaponSets.activeSet = 1;
        doc.activeOffHand = 'None';
      } else if (!isTwoHand && doc.bodySlots?.offHand?.name && doc.bodySlots.offHand.name !== '-') {
        if (doc.tactical?.weaponSets) {
          doc.tactical.weaponSets.set2.mainWeapon = doc.bodySlots.offHand.name;
          doc.tactical.weaponSets.set2.grip = 'Off-Hand';
          doc.tactical.weaponSets.activeSets = [1, 2];
          doc.tactical.weaponSets.activeSet = 'both';
        }
        doc.activeOffHand = doc.bodySlots.offHand.name;
      }
      doc.activeWeapon = item.name;
    } else if (targetSlotKey === 'offHand') {
      if (doc.tactical?.weaponSets?.set1) {
        doc.tactical.weaponSets.set1.grip = '1-Hand';
      }
      if (doc.tactical?.weaponSets?.set2) {
        doc.tactical.weaponSets.set2.mainWeapon = item.name;
        doc.tactical.weaponSets.set2.grip = 'Off-Hand';
      }
      if (doc.tactical?.weaponSets) {
        if (!Array.isArray(doc.tactical.weaponSets.activeSets)) {
          doc.tactical.weaponSets.activeSets = [1];
        }
        if (!doc.tactical.weaponSets.activeSets.includes(1) && doc.bodySlots?.mainHand?.name && doc.bodySlots.mainHand.name !== '-') {
          doc.tactical.weaponSets.activeSets.unshift(1);
        }
        if (!doc.tactical.weaponSets.activeSets.includes(2)) {
          doc.tactical.weaponSets.activeSets.push(2);
        }
        doc.tactical.weaponSets.activeSet = (doc.tactical.weaponSets.activeSets.includes(1) && doc.tactical.weaponSets.activeSets.includes(2)) ? 'both' : 2;
      }
      doc.activeOffHand = item.name;
      if (item.category === 'Weapon') {
        if (!Array.isArray(doc.tacticalRiders)) doc.tacticalRiders = [];
        let twfMod = doc.tacticalRiders.find(m => m && m.name && (m.name.includes('TWF') || m.name.includes('Two-Weapon')));
        if (!twfMod) {
          doc.tacticalRiders.push({
            id: 'rider-twf',
            schemaVersion: 3,
            name: 'Two-Weapon Fighting (TWF)',
            source: 'Combat',
            combatScope: 'melee',
            riderType: 'TWF',
            active: true,
            notes: 'Extra Off-Hand Attack (RAW TWF)',
            effects: []
          });
        } else {
          twfMod.active = true;
        }
      }
    }

    setStoreOutcome(stateObj, {
      status: 'item_equipped',
      itemId: item.id,
      itemName: item.name,
      category: item.category,
      slotKey: targetSlotKey,
      twoHandWarningMsg
    });
    return doc;
  });

  // 5. 'inventory/unequipSlot' ({ slotKey })
  CharStore.registerReducer('inventory/unequipSlot', (doc, action, stateObj) => {
    ensureInventoryDocStructures(doc);
    const payload = (action && action.payload) || {};
    const slotKey = payload.slotKey;
    if (!slotKey) {
      setStoreOutcome(stateObj, { status: 'invalid_payload' });
      return doc;
    }
    const unequippedName = unequipSlotOnDoc(doc, slotKey);
    if (!unequippedName) {
      setStoreOutcome(stateObj, { status: 'empty_slot', slotKey });
      return doc;
    }
    setStoreOutcome(stateObj, { status: 'slot_unequipped', slotKey, itemName: unequippedName });
    return doc;
  });

  // 6. 'inventory/toggleSlotActive' ({ slotKey })
  CharStore.registerReducer('inventory/toggleSlotActive', (doc, action, stateObj) => {
    ensureInventoryDocStructures(doc);
    const payload = (action && action.payload) || {};
    const slotKey = payload.slotKey;
    const slot = slotKey ? doc.bodySlots[slotKey] : null;
    if (!slot || !slot.name || slot.name === '-') {
      setStoreOutcome(stateObj, { status: 'empty_slot', slotKey });
      return doc;
    }
    slot.active = payload.value !== undefined ? Boolean(payload.value) : !Boolean(slot.active);
    if (slotKey === 'mainHand' || slotKey === 'offHand') {
      const handRes = syncHandState(doc, { source: 'slot', slotKey });
      if (handRes.blockedByTwoHand) {
        setStoreOutcome(stateObj, { status: 'two_hand_blocked', slotKey, active: false, itemName: slot.name, mainWeaponName: handRes.mainWeaponName });
        return doc;
      }
    }
    setStoreOutcome(stateObj, { status: 'slot_active_toggled', slotKey, active: slot.active, itemName: slot.name });
    return doc;
  });

  // 7. 'inventory/adjustSlotCharge' ({ slotKey, delta })
  CharStore.registerReducer('inventory/adjustSlotCharge', (doc, action, stateObj) => {
    ensureInventoryDocStructures(doc);
    const payload = (action && action.payload) || {};
    const slotKey = payload.slotKey;
    const delta = Number(payload.delta) || 0;
    const slot = slotKey ? doc.bodySlots[slotKey] : null;
    if (!slot || !slot.name || slot.name === '-') {
      setStoreOutcome(stateObj, { status: 'empty_slot', slotKey });
      return doc;
    }
    const engine = resolveRuleEngine();
    const normDc = (engine && typeof engine.normalizeItemDailyCharges === 'function')
      ? engine.normalizeItemDailyCharges(slot)
      : slot.dailyCharges;
    if (!normDc || typeof normDc.max !== 'number') {
      setStoreOutcome(stateObj, { status: 'no_daily_charges', slotKey, itemName: slot.name });
      return doc;
    }
    const prevCurrent = Number(normDc.current) || 0;
    if (delta < 0 && prevCurrent <= 0) {
      slot.dailyCharges = normDc;
      setStoreOutcome(stateObj, { status: 'charges_exhausted', slotKey, itemName: slot.name, dailyCharges: normDc });
      return doc;
    }
    normDc.current = Math.max(0, Math.min(normDc.max, prevCurrent + delta));
    slot.dailyCharges = normDc;
    const cleanName = String(slot.name || '').toLowerCase().trim();
    const poolMatch = doc.gearPool.find(p => p && String(p.name || '').toLowerCase().trim() === cleanName);
    if (poolMatch) {
      poolMatch.dailyCharges = JSON.parse(JSON.stringify(normDc));
    }
    const consMatch = doc.consumables.find(c => c && String(c.name || '').toLowerCase().trim() === cleanName);
    if (consMatch) {
      consMatch.dailyCharges = JSON.parse(JSON.stringify(normDc));
    }
    setStoreOutcome(stateObj, {
      status: 'slot_charge_adjusted',
      slotKey,
      itemName: slot.name,
      dailyCharges: normDc,
      delta
    });
    return doc;
  });

  // 8a. 'inventory/addPoolItem' ({ item })
  CharStore.registerReducer('inventory/addPoolItem', (doc, action, stateObj) => {
    ensureInventoryDocStructures(doc);
    const payload = (action && action.payload) || {};
    const srcItem = payload.item || payload;
    if (!srcItem || !srcItem.name) {
      setStoreOutcome(stateObj, { status: 'invalid_payload' });
      return doc;
    }
    const engine = resolveRuleEngine();
    const cat = srcItem.category && srcItem.category !== 'Other'
      ? srcItem.category
      : (engine && typeof engine.inferInventoryItemCategory === 'function' ? engine.inferInventoryItemCategory(srcItem) : (srcItem.type || 'Other'));
    const isBeltItem = Boolean(srcItem.isBelt || srcItem.inBelt || String(srcItem.slot || '').toLowerCase().includes('belt') || cat === 'Consumable');
    const rollEffects = Array.isArray(srcItem.effects) ? srcItem.effects.filter(e => e && e.type === 'roll' && (!e.kind || e.kind === 'Damage')) : [];
    const primaryRoll = rollEffects[0] || null;
    const wepObj = (srcItem.weapon && typeof srcItem.weapon === 'object') ? srcItem.weapon : null;
    const armObj = (srcItem.armor && typeof srcItem.armor === 'object') ? srcItem.armor : null;
    const qtyVal = (srcItem.qty !== undefined && srcItem.qty !== null) ? Math.max(0, Number(srcItem.qty)) : 1;
    const newEntry = {
      id: srcItem.id || ('item_' + Date.now() + '_' + Math.floor(Math.random() * 1000)),
      baseItemId: srcItem.baseItemId || srcItem.id || null,
      customEntryId: srcItem.customEntryId || null,
      schemaVersion: 3,
      name: srcItem.name,
      masterDbName: srcItem.masterDbName || srcItem.name,
      category: cat,
      slot: srcItem.slot && srcItem.slot !== 'None' ? srcItem.slot : cat,
      qty: qtyVal,
      weight: Number(srcItem.weightLb ?? srcItem.weight) || 0,
      cost: Number(srcItem.priceGp ?? srcItem.cost) || 0,
      desc: srcItem.desc || srcItem.benefit || srcItem.description || '',
      shortDescription: srcItem.shortDescription || '',
      text: srcItem.text || '',
      bash: (srcItem.bash && typeof srcItem.bash === 'object') ? JSON.parse(JSON.stringify(srcItem.bash)) : undefined,
      material: srcItem.material || null,
      enhancementBonus: Number(srcItem.enhancementBonus) || 0,
      enhancements: Array.isArray(srcItem.enhancements) ? srcItem.enhancements.slice() : [],
      effects: Array.isArray(srcItem.effects) ? JSON.parse(JSON.stringify(srcItem.effects)) : [],
      weapon: wepObj ? JSON.parse(JSON.stringify(wepObj)) : undefined,
      armor: armObj ? JSON.parse(JSON.stringify(armObj)) : undefined,
      modes: Array.isArray(srcItem.modes) ? JSON.parse(JSON.stringify(srcItem.modes)) : [],
      weaponMeta: srcItem.weaponMeta ? JSON.parse(JSON.stringify(srcItem.weaponMeta)) : null,
      armorMeta: srcItem.armorMeta ? JSON.parse(JSON.stringify(srcItem.armorMeta)) : null,
      ruleFlags: srcItem.ruleFlags ? JSON.parse(JSON.stringify(srcItem.ruleFlags)) : {},
      tacticalBadges: Array.isArray(srcItem.tacticalBadges) ? JSON.parse(JSON.stringify(srcItem.tacticalBadges)) : [],
      dice: (wepObj && wepObj.damageDice) || (primaryRoll && primaryRoll.dice) || srcItem.dice,
      dmgType: (wepObj && (wepObj.dmgType || wepObj.damageType)) || (primaryRoll && primaryRoll.dmgType) || srcItem.dmgType,
      critMin: Number((wepObj && wepObj.baseCritRange) || srcItem.critRange || srcItem.critMin || srcItem.weaponMeta?.critMin) || undefined,
      critRange: Number((wepObj && wepObj.baseCritRange) || srcItem.critRange || srcItem.critMin || srcItem.weaponMeta?.critMin) || undefined,
      critMult: Number((wepObj && wepObj.critMultiplier) || srcItem.critMult || srcItem.weaponMeta?.critMult) || undefined,
      handedness: (wepObj && wepObj.handedness) || srcItem.handedness || srcItem.weaponMeta?.handedness,
      maxDex: (armObj && armObj.maxDex !== undefined) ? armObj.maxDex : (srcItem.maxDex !== undefined ? srcItem.maxDex : srcItem.armorMeta?.maxDex),
      checkPenalty: (armObj && armObj.armorCheckPenalty !== undefined) ? armObj.armorCheckPenalty : (srcItem.checkPenalty !== undefined ? srcItem.checkPenalty : srcItem.armorMeta?.acp),
      spellFailure: (armObj && armObj.arcaneSpellFailure !== undefined) ? armObj.arcaneSpellFailure : (srcItem.spellFailure !== undefined ? srcItem.spellFailure : srcItem.armorMeta?.asf),
      isBelt: isBeltItem,
      isEquipped: false
    };
    doc.gearPool.push(newEntry);

    if (cat === 'Weapon' || srcItem.type === 'Weapon') {
      const hasWep = doc.weapons.some(w => w && String(w.name || '').toLowerCase() === String(srcItem.name || '').toLowerCase());
      if (!hasWep) {
        const isTwoHand = Boolean(
          String(newEntry.handedness || '').toLowerCase().includes('two') ||
          (engine && typeof engine.isTwoHandedWeapon === 'function' && engine.isTwoHandedWeapon(srcItem))
        );
        doc.weapons.push({
          id: newEntry.id,
          baseItemId: newEntry.baseItemId,
          schemaVersion: 3,
          name: srcItem.name,
          grip: isTwoHand ? '2-Hand' : '1-Hand',
          handedness: newEntry.handedness,
          dice: newEntry.dice || '1d8',
          weapon: newEntry.weapon ? JSON.parse(JSON.stringify(newEntry.weapon)) : undefined,
          effects: JSON.parse(JSON.stringify(newEntry.effects)),
          modes: JSON.parse(JSON.stringify(newEntry.modes)),
          weaponMeta: newEntry.weaponMeta ? JSON.parse(JSON.stringify(newEntry.weaponMeta)) : null,
          ruleFlags: JSON.parse(JSON.stringify(newEntry.ruleFlags)),
          tacticalBadges: JSON.parse(JSON.stringify(newEntry.tacticalBadges)),
          critMin: Number(newEntry.critMin) || 20,
          rawCritMin: Number(newEntry.critMin) || 20,
          critMult: Number(newEntry.critMult) || 2,
          enhancementBonus: Number(srcItem.enhancementBonus) || 0,
          dmgType: newEntry.dmgType || 'Slashing',
          bonusType: 'enhancement',
          tags: srcItem.tags || [],
          keen: Boolean(srcItem.ruleFlags && srcItem.ruleFlags.keen)
        });
      }
    }

    if (cat === 'Consumable' || (isBeltItem && cat !== 'Weapon')) {
      const cleanName = String(srcItem.name || '').toLowerCase().trim();
      const hasCons = doc.consumables.some(c => c && String(c.name || '').toLowerCase().trim() === cleanName);
      if (!hasCons) {
        doc.consumables.push({
          name: srcItem.name,
          qty: qtyVal,
          effect: newEntry.desc || 'Consumable effect'
        });
      }
    }

    let attachedChildCount = 0;
    const itemModes = Array.isArray(srcItem.modes) ? srcItem.modes : [];
    if (itemModes.length > 0) {
      itemModes.forEach(mode => {
        if (!mode || mode.handedness || mode.id === 'primary-head' || mode.id === 'offhand-head' || mode.id === '2h-single' || mode.ruleFlags?.doubleWeapon || mode.ruleFlags?.doubleWeaponOffHand) {
          return;
        }
        const modeClean = String(mode.name || mode.label || '').replace(/^↳\s*/, '').trim();
        if (!modeClean) return;
        const modeRoll = Array.isArray(mode.effects) ? mode.effects.find(e => e && e.type === 'roll') : null;
        const modeDice = (modeRoll && modeRoll.dice) || mode.dice || '';
        if (String(mode.action || '').toLowerCase().includes('action') || (mode.duration && mode.duration !== 'Continuous')) {
          if (!Array.isArray(doc.specialAbilities)) doc.specialAbilities = [];
          if (!doc.specialAbilities.some(a => a && String(a.name || '').toLowerCase() === modeClean.toLowerCase())) {
            doc.specialAbilities.push({
              name: modeClean,
              source: srcItem.name,
              action: mode.action || 'Standard Action',
              duration: mode.duration || 'Special',
              benefit: mode.benefit || mode.description || '',
              dice: modeDice,
              active: false
            });
            attachedChildCount++;
          }
        }
        if (modeDice) {
          if (!Array.isArray(doc.tacticalRiders)) doc.tacticalRiders = [];
          if (!doc.tacticalRiders.some(m => m && String(m.name || '').toLowerCase() === modeClean.toLowerCase())) {
            doc.tacticalRiders.push({
              id: 'rider-' + modeClean.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
              schemaVersion: 3,
              name: modeClean,
              source: srcItem.name,
              combatScope: 'melee',
              riderType: 'Rider',
              active: true,
              notes: mode.benefit || mode.description || '',
              effects: [
                { type: 'roll', kind: 'Damage', dice: modeDice, dmgType: (modeRoll && modeRoll.dmgType) || 'Energy' }
              ]
            });
            attachedChildCount++;
          }
        }
      });
    }

    setStoreOutcome(stateObj, {
      status: 'pool_item_added',
      item: newEntry,
      attachedChildCount
    });
    return doc;
  });

  // 8b. 'inventory/reforgeItem' ({ targetContext, itemData })
  CharStore.registerReducer('inventory/reforgeItem', (doc, action, stateObj) => {
    ensureInventoryDocStructures(doc);
    const payload = (action && action.payload) || {};
    const targetContext = payload.targetContext || {};
    const originalItem = targetContext.originalItem || payload.originalItem || {};
    const targetSlotKey = targetContext.targetSlotKey || payload.targetSlotKey || null;
    const forgedItem = payload.itemData || payload.forgedV2Item;
    if (!forgedItem) {
      setStoreOutcome(stateObj, { status: 'invalid_payload' });
      return doc;
    }
    const engine = resolveRuleEngine();
    const oldName = String(originalItem?.name || '').trim();
    const oldNameLower = oldName.toLowerCase();
    const newName = String(forgedItem.name || oldName || 'Forged Item').trim();
    // originalItem can be the live gearPool row this reducer mutates below: snapshot its category first.
    const originalCategory = String(originalItem?.category || '').trim();
    // Inventory category, not a weapon proficiency group (an assembled chassis reports "Simple"/"Martial"/"Exotic").
    const rawForgedCat = String(forgedItem.category || '').trim();
    const isProficiencyGroup = /^(simple|martial|exotic)$/i.test(rawForgedCat);
    const isWeaponChassis = Boolean(forgedItem.weapon) && !forgedItem.armor && rawForgedCat !== 'Shield' && rawForgedCat !== 'Armor';
    const cat = isWeaponChassis
      ? 'Weapon'
      : (rawForgedCat && rawForgedCat !== 'Other' && !isProficiencyGroup
        ? rawForgedCat
        : (engine && typeof engine.inferInventoryItemCategory === 'function'
          ? engine.inferInventoryItemCategory(Object.assign({}, forgedItem, { category: isProficiencyGroup ? 'Weapon' : '' }))
          : (forgedItem.type || originalCategory || 'Weapon')));
    const newWeight = Number(forgedItem.weightLb ?? forgedItem.weight) || 0;
    const newCost = Number(forgedItem.priceGp ?? forgedItem.cost) || 0;
    // desc holds only user-written notes; forged prose lives in shortDescription / text.
    const newDesc = forgedItem.desc || originalItem?.desc || '';
    const newShortDesc = forgedItem.shortDescription || '';
    const newText = forgedItem.text || '';
    const clonedBash = (forgedItem.bash && typeof forgedItem.bash === 'object') ? JSON.parse(JSON.stringify(forgedItem.bash)) : null;

    const clonedEffects = Array.isArray(forgedItem.effects) ? JSON.parse(JSON.stringify(forgedItem.effects)) : [];
    const hasForgedPowers = Array.isArray(forgedItem.powers);
    const clonedPowers = hasForgedPowers ? JSON.parse(JSON.stringify(forgedItem.powers)) : null;
    const rollEffects = clonedEffects.filter(e => e && e.type === 'roll' && (!e.kind || e.kind === 'Damage'));
    const primaryRoll = rollEffects[0] || null;
    const clonedWeapon = forgedItem.weapon ? JSON.parse(JSON.stringify(forgedItem.weapon)) : null;
    const clonedArmor = forgedItem.armor ? JSON.parse(JSON.stringify(forgedItem.armor)) : null;
    const clonedModes = Array.isArray(forgedItem.modes) ? JSON.parse(JSON.stringify(forgedItem.modes)) : [];
    const clonedWeaponMeta = forgedItem.weaponMeta ? JSON.parse(JSON.stringify(forgedItem.weaponMeta)) : null;
    const clonedArmorMeta = forgedItem.armorMeta ? JSON.parse(JSON.stringify(forgedItem.armorMeta)) : null;
    const clonedRuleFlags = forgedItem.ruleFlags ? JSON.parse(JSON.stringify(forgedItem.ruleFlags)) : {};
    const clonedTacticalBadges = Array.isArray(forgedItem.tacticalBadges) ? JSON.parse(JSON.stringify(forgedItem.tacticalBadges)) : [];

    // Resolve the edited gearPool row by immutable id (originalItem may be a pool row or an equipped slot
    // carrying `poolItemId`); the display name is only a fallback for legacy rows without ids.
    const hasLink = (v) => v !== undefined && v !== null && v !== '';
    const targetSlotRef = targetSlotKey ? doc.bodySlots[targetSlotKey] : null;
    const originalPoolId = hasLink(originalItem?.poolItemId)
      ? originalItem.poolItemId
      : (hasLink(targetSlotRef?.poolItemId) ? targetSlotRef.poolItemId : originalItem?.id);
    const poolItem = findLinkedPoolItem(doc, { poolItemId: originalPoolId, name: oldName });
    const poolItemId = poolItem ? poolItem.id : undefined;
    const isLinkedRef = (ref) => Boolean(ref && poolItemId !== undefined && ref.poolItemId !== undefined && ref.poolItemId !== null && String(ref.poolItemId) === String(poolItemId));
    const isLegacyNameRef = (ref) => Boolean(ref && (ref.poolItemId === undefined || ref.poolItemId === null || ref.poolItemId === '') && oldNameLower && String(ref.name || '').toLowerCase().trim() === oldNameLower);
    // A crafted item's own `id` is the edited row's id (or a crafted instance id), never a catalog base id.
    const forgedBaseId = forgedItem.baseItemId
      || (forgedItem.id !== undefined && String(forgedItem.id) !== String(poolItemId ?? originalItem?.id) && !/^crafted_item_/.test(String(forgedItem.id)) ? forgedItem.id : null);
    if (poolItem) {
      poolItem.baseItemId = forgedBaseId || poolItem.baseItemId || null;
      if (forgedItem.customEntryId) poolItem.customEntryId = forgedItem.customEntryId;
      poolItem.schemaVersion = 3;
      poolItem.name = newName;
      poolItem.masterDbName = newName;
      poolItem.category = cat;
      poolItem.slot = (forgedItem.slot && forgedItem.slot !== 'None') ? forgedItem.slot : (poolItem.slot || cat);
      poolItem.weight = newWeight;
      poolItem.cost = newCost;
      poolItem.desc = newDesc;
      poolItem.shortDescription = newShortDesc;
      poolItem.text = newText;
      if (clonedBash) poolItem.bash = JSON.parse(JSON.stringify(clonedBash)); else delete poolItem.bash;
      poolItem.material = forgedItem.material || null;
      poolItem.enhancementBonus = Number(forgedItem.enhancementBonus) || 0;
      poolItem.enhancements = Array.isArray(forgedItem.enhancements) ? forgedItem.enhancements.slice() : [];
      poolItem.effects = JSON.parse(JSON.stringify(clonedEffects));
      if (hasForgedPowers) poolItem.powers = JSON.parse(JSON.stringify(clonedPowers));
      poolItem.weapon = clonedWeapon ? JSON.parse(JSON.stringify(clonedWeapon)) : undefined;
      poolItem.armor = clonedArmor ? JSON.parse(JSON.stringify(clonedArmor)) : undefined;
      poolItem.modes = clonedModes;
      poolItem.weaponMeta = clonedWeaponMeta;
      poolItem.armorMeta = clonedArmorMeta;
      poolItem.ruleFlags = clonedRuleFlags;
      poolItem.tacticalBadges = clonedTacticalBadges;
      poolItem.dice = (clonedWeapon && clonedWeapon.damageDice) || (primaryRoll && primaryRoll.dice) || forgedItem.dice || poolItem.dice;
      poolItem.critMin = Number((clonedWeapon && clonedWeapon.baseCritRange) || forgedItem.weaponMeta?.critMin || forgedItem.critMin) || poolItem.critMin;
      poolItem.critMult = Number((clonedWeapon && clonedWeapon.critMultiplier) || forgedItem.weaponMeta?.critMult || forgedItem.critMult) || poolItem.critMult;
      poolItem.dmgType = (clonedWeapon && (clonedWeapon.dmgType || clonedWeapon.damageType)) || (primaryRoll && primaryRoll.dmgType) || forgedItem.dmgType || poolItem.dmgType;
      if (clonedArmor) {
        if (clonedArmor.maxDex !== undefined) poolItem.maxDex = clonedArmor.maxDex;
        if (clonedArmor.armorCheckPenalty !== undefined) poolItem.checkPenalty = clonedArmor.armorCheckPenalty;
        if (clonedArmor.arcaneSpellFailure !== undefined) poolItem.spellFailure = clonedArmor.arcaneSpellFailure;
      } else if (clonedArmorMeta) {
        poolItem.maxDex = clonedArmorMeta.maxDex;
        poolItem.checkPenalty = clonedArmorMeta.acp;
      }
    }

    const slotKeysToUpdate = [];
    if (targetSlotKey && doc.bodySlots[targetSlotKey] && doc.bodySlots[targetSlotKey].name !== '-') {
      slotKeysToUpdate.push(targetSlotKey);
    }
    Object.keys(doc.bodySlots).forEach(sk => {
      const sd = doc.bodySlots[sk];
      if (!sd || !sd.name || sd.name === '-' || slotKeysToUpdate.includes(sk)) return;
      if (isLinkedRef(sd) || isLegacyNameRef(sd)) slotKeysToUpdate.push(sk);
    });
    slotKeysToUpdate.forEach(sk => {
      const sd = doc.bodySlots[sk];
      if (!sd) return;
      if (poolItemId !== undefined) sd.poolItemId = poolItemId;
      sd.baseItemId = forgedBaseId || sd.baseItemId || null;
      if (forgedItem.customEntryId) sd.customEntryId = forgedItem.customEntryId;
      sd.schemaVersion = 3;
      sd.name = newName;
      sd.masterDbName = newName;
      sd.category = cat;
      sd.weight = newWeight;
      sd.cost = newCost;
      sd.desc = newDesc;
      sd.shortDescription = newShortDesc;
      sd.text = newText;
      delete sd.benefit;
      delete sd.description;
      if (clonedBash) sd.bash = JSON.parse(JSON.stringify(clonedBash)); else delete sd.bash;
      sd.material = forgedItem.material || null;
      sd.enhancementBonus = Number(forgedItem.enhancementBonus) || 0;
      sd.enhancements = Array.isArray(forgedItem.enhancements) ? forgedItem.enhancements.slice() : [];
      sd.effects = JSON.parse(JSON.stringify(clonedEffects));
      if (hasForgedPowers) sd.powers = JSON.parse(JSON.stringify(clonedPowers));
      sd.weapon = clonedWeapon ? JSON.parse(JSON.stringify(clonedWeapon)) : undefined;
      sd.armor = clonedArmor ? JSON.parse(JSON.stringify(clonedArmor)) : undefined;
      sd.modes = JSON.parse(JSON.stringify(clonedModes));
      sd.weaponMeta = clonedWeaponMeta ? JSON.parse(JSON.stringify(clonedWeaponMeta)) : null;
      sd.armorMeta = clonedArmorMeta ? JSON.parse(JSON.stringify(clonedArmorMeta)) : null;
      sd.ruleFlags = JSON.parse(JSON.stringify(clonedRuleFlags));
      sd.tacticalBadges = JSON.parse(JSON.stringify(clonedTacticalBadges));
      sd.dice = (clonedWeapon && clonedWeapon.damageDice) || (primaryRoll && primaryRoll.dice) || forgedItem.dice || sd.dice;
      sd.critMin = Number((clonedWeapon && clonedWeapon.baseCritRange) || forgedItem.weaponMeta?.critMin || forgedItem.critMin) || sd.critMin;
      sd.critMult = Number((clonedWeapon && clonedWeapon.critMultiplier) || forgedItem.weaponMeta?.critMult || forgedItem.critMult) || sd.critMult;
      sd.dmgType = (clonedWeapon && (clonedWeapon.dmgType || clonedWeapon.damageType)) || (primaryRoll && primaryRoll.dmgType) || forgedItem.dmgType || sd.dmgType;
      if (clonedArmor) {
        if (clonedArmor.maxDex !== undefined) sd.maxDex = clonedArmor.maxDex;
        if (clonedArmor.armorCheckPenalty !== undefined) sd.checkPenalty = clonedArmor.armorCheckPenalty;
        if (clonedArmor.arcaneSpellFailure !== undefined) sd.spellFailure = clonedArmor.arcaneSpellFailure;
      } else if (clonedArmorMeta) {
        sd.maxDex = clonedArmorMeta.maxDex;
        sd.checkPenalty = clonedArmorMeta.acp;
      }
    });

    if (cat === 'Weapon' || originalCategory === 'Weapon') {
      let wepIdx = doc.weapons.findIndex(w => isLinkedRef(w));
      if (wepIdx < 0) wepIdx = doc.weapons.findIndex(w => isLegacyNameRef(w));
      const wepDice = (clonedWeapon && clonedWeapon.damageDice) || (primaryRoll && primaryRoll.dice) || forgedItem.dice || '1d8';
      const wepDmgType = (clonedWeapon && (clonedWeapon.dmgType || clonedWeapon.damageType)) || (primaryRoll && primaryRoll.dmgType) || forgedItem.dmgType || 'Slashing';
      const updatedWepObj = {
        poolItemId: poolItemId !== undefined ? poolItemId : (wepIdx >= 0 ? doc.weapons[wepIdx].poolItemId : undefined),
        baseItemId: forgedBaseId || (wepIdx >= 0 ? doc.weapons[wepIdx].baseItemId : null) || null,
        customEntryId: forgedItem.customEntryId || originalItem?.customEntryId || null,
        schemaVersion: 3,
        name: newName,
        grip: String((clonedWeapon && clonedWeapon.handedness) || clonedWeaponMeta?.handedness || '').includes('Two') ? '2-Hand' : (wepIdx >= 0 ? doc.weapons[wepIdx].grip : '1-Hand'),
        dice: wepDice,
        weapon: clonedWeapon ? JSON.parse(JSON.stringify(clonedWeapon)) : undefined,
        effects: JSON.parse(JSON.stringify(clonedEffects)),
        modes: JSON.parse(JSON.stringify(clonedModes)),
        weaponMeta: clonedWeaponMeta ? JSON.parse(JSON.stringify(clonedWeaponMeta)) : null,
        ruleFlags: JSON.parse(JSON.stringify(clonedRuleFlags)),
        tacticalBadges: JSON.parse(JSON.stringify(clonedTacticalBadges)),
        critMin: Number((clonedWeapon && clonedWeapon.baseCritRange) || clonedWeaponMeta?.critMin || forgedItem.critMin) || 20,
        rawCritMin: Number((clonedWeapon && clonedWeapon.baseCritRange) || clonedWeaponMeta?.critMin || forgedItem.critMin) || 20,
        critMult: Number((clonedWeapon && clonedWeapon.critMultiplier) || clonedWeaponMeta?.critMult || forgedItem.critMult) || 2,
        enhancementBonus: Number(forgedItem.enhancementBonus) || 0,
        dmgType: wepDmgType,
        bonusType: 'enhancement',
        tags: forgedItem.tags || [],
        keen: Boolean(clonedRuleFlags && clonedRuleFlags.keen)
      };
      if (wepIdx >= 0) {
        // Keep the existing weapon row's own id; only the content changes.
        doc.weapons[wepIdx] = Object.assign({}, doc.weapons[wepIdx], updatedWepObj);
      } else {
        updatedWepObj.id = 'wep_' + Date.now();
        doc.weapons.push(updatedWepObj);
      }
      if (oldNameLower && String(doc.activeWeapon || '').toLowerCase().trim() === oldNameLower) {
        doc.activeWeapon = newName;
      }
      if (oldNameLower && String(doc.activeOffHand || '').toLowerCase().trim() === oldNameLower) {
        doc.activeOffHand = newName;
      }
      if (doc.tactical?.weaponSets) {
        const s1 = doc.tactical.weaponSets.set1;
        const s2 = doc.tactical.weaponSets.set2;
        if (s1 && oldNameLower && String(s1.mainWeapon || '').toLowerCase().trim() === oldNameLower) {
          s1.mainWeapon = newName;
        }
        if (s2 && oldNameLower && String(s2.mainWeapon || '').toLowerCase().trim() === oldNameLower) {
          s2.mainWeapon = newName;
        }
      }
    }

    if (!Array.isArray(doc.customDb)) doc.customDb = [];
    if (forgedItem.enhancementBonus > 0 || forgedItem.material || (Array.isArray(forgedItem.enhancements) && forgedItem.enhancements.length > 0)) {
      // Key the catalog copy by its Copy-on-Write entry id so a rename replaces it instead of duplicating.
      let existingIdx = forgedItem.customEntryId
        ? doc.customDb.findIndex(m => m && m.customEntryId && String(m.customEntryId) === String(forgedItem.customEntryId))
        : -1;
      if (existingIdx < 0) existingIdx = doc.customDb.findIndex(m => m && String(m.name || '').toLowerCase().trim() === newName.toLowerCase());
      if (existingIdx >= 0) {
        doc.customDb[existingIdx] = Object.assign({}, doc.customDb[existingIdx], JSON.parse(JSON.stringify(forgedItem)));
      } else {
        doc.customDb.push(JSON.parse(JSON.stringify(forgedItem)));
      }
    }

    setStoreOutcome(stateObj, {
      status: 'item_reforged',
      oldName,
      newName,
      newCost
    });
    return doc;
  });

  // 9. Canonical Companion & Entity Normalization + Reducers (ADR-058 Faz 1b)
  function normalizeCompanionsDoc(doc) {
    if (!doc || typeof doc !== 'object') return [];
    if (!Array.isArray(doc.companions)) doc.companions = [];
    // One-time boundary migration: legacy singular `doc.companion` -> `doc.companions[0]`
    if (doc.companion && typeof doc.companion === 'object' && (doc.companion.baseMonsterId || doc.companion.name)) {
      const legacy = doc.companion;
      const eKind = String(legacy.entityKind || legacy.type || 'animal_companion');
      const cid = String(legacy.id || `${eKind}:${legacy.baseMonsterId || legacy.name}`);
      const exists = doc.companions.some(c => c && (String(c.id) === cid || (legacy.baseMonsterId && c.baseMonsterId === legacy.baseMonsterId && (c.entityKind || c.type) === eKind)));
      if (!exists) {
        doc.companions.unshift({
          id: cid,
          entityKind: eKind,
          type: eKind,
          baseMonsterId: legacy.baseMonsterId || null,
          name: legacy.name || 'Companion',
          currentHp: legacy.currentHp,
          gear: (legacy.gear && typeof legacy.gear === 'object')
            ? legacy.gear
            : ((legacy.gearSlots && typeof legacy.gearSlots === 'object') ? legacy.gearSlots : {})
        });
      }
    }
    if (Object.prototype.hasOwnProperty.call(doc, 'companion')) {
      delete doc.companion;
    }
    doc.companions = doc.companions
      .filter(c => c && typeof c === 'object' && (c.baseMonsterId || c.name))
      .map(c => {
        const eKind = String(c.entityKind || c.type || 'animal_companion');
        c.entityKind = eKind;
        c.type = eKind;
        if (!c.id) c.id = `${eKind}:${c.baseMonsterId || c.name}`;
        if (!c.gear || typeof c.gear !== 'object') {
          c.gear = (c.gearSlots && typeof c.gearSlots === 'object') ? c.gearSlots : {};
        }
        if (Object.prototype.hasOwnProperty.call(c, 'gearSlots')) {
          delete c.gearSlots;
        }
        return c;
      });
    if (doc.companions.length === 0) {
      doc.activeCompanionId = null;
    } else if (!doc.activeCompanionId || !doc.companions.some(c => String(c.id) === String(doc.activeCompanionId))) {
      doc.activeCompanionId = doc.companions[0].id;
    }
    return doc.companions;
  }

  function resolveTargetCompanion(doc, compId) {
    const list = normalizeCompanionsDoc(doc);
    if (list.length === 0) return null;
    if (compId) {
      const hit = list.find(c => String(c.id) === String(compId) || c.name === compId);
      if (hit) return hit;
    }
    if (doc.activeCompanionId) {
      const active = list.find(c => String(c.id) === String(doc.activeCompanionId));
      if (active) return active;
    }
    return list[0];
  }

  function syncCompanionSpecialAbilities(doc) {
    if (!Array.isArray(doc.specialAbilities)) doc.specialAbilities = [];
    doc.specialAbilities = doc.specialAbilities.filter(a => {
      const n = typeof a === 'string' ? a : (a?.name || '');
      return !/^🐾\s*(Animal Companion|Familiar|Special Mount|Fiendish Servant)/i.test(n);
    });
    const engine = resolveRuleEngine();
    (doc.companions || []).forEach(comp => {
      const eKind = comp.entityKind || comp.type || 'animal_companion';
      const typeLabel = eKind === 'familiar' ? 'Familiar'
        : (eKind === 'special_mount' ? 'Special Mount'
          : (eKind === 'fiendish_servant' ? 'Fiendish Servant' : 'Animal Companion'));
      const stats = (engine && typeof engine.calculateCompanionStats === 'function')
        ? engine.calculateCompanionStats(doc, comp)
        : null;
      doc.specialAbilities.push({
        name: `🐾 ${typeLabel}: ${comp.name || 'Companion'} (${stats?.baseName || comp.baseMonsterId})`,
        source: typeLabel,
        benefit: stats
          ? `${stats.totalHd} HD, HP ${stats.hp.max}, AC ${stats.ac.total}, Attacks: ${stats.attacks.map(a => a.name).join('/')}`
          : 'Bound Companion'
      });
    });
  }

  CharStore.normalizeCompanionsDoc = normalizeCompanionsDoc;
  CharStore.getActiveCompanion = function (doc) {
    return resolveTargetCompanion(doc || _state.doc, null);
  };

  // 9a. 'companion/bind' ({ id, entityKind, baseMonsterId, name, currentHp, gear, isNew })
  CharStore.registerReducer('companion/bind', (doc, action, stateObj) => {
    normalizeCompanionsDoc(doc);
    const payload = (action && action.payload) || {};
    const baseMonsterId = payload.baseMonsterId;
    if (!baseMonsterId) {
      setStoreOutcome(stateObj, { status: 'invalid' });
      return doc;
    }
    const eKind = String(payload.entityKind || payload.type || 'animal_companion');
    const existingIdx = payload.isNew
      ? -1
      : doc.companions.findIndex(c => (payload.id && String(c.id) === String(payload.id)) || (!payload.id && c.entityKind === eKind));
    const prevComp = existingIdx >= 0 ? doc.companions[existingIdx] : null;
    const compId = (prevComp && prevComp.id) || payload.id || `${eKind}:${baseMonsterId}:${Date.now().toString(36)}`;
    const sameCreature = Boolean(prevComp && String(prevComp.baseMonsterId) === String(baseMonsterId));
    const preservedProg = payload.progression && typeof payload.progression === 'object'
      ? JSON.parse(JSON.stringify(payload.progression))
      : (sameCreature && prevComp.progression && typeof prevComp.progression === 'object'
        ? JSON.parse(JSON.stringify(prevComp.progression))
        : { stampMonsterId: baseMonsterId, abilityIncreases: {}, feats: [], skillRanks: {}, tricks: [], customTricks: [] });
    preservedProg.stampMonsterId = baseMonsterId;
    const nextComp = {
      id: compId,
      entityKind: eKind,
      type: eKind,
      baseMonsterId,
      name: String(payload.name || 'Companion').trim() || 'Companion',
      gear: (payload.gear && typeof payload.gear === 'object') ? payload.gear : (prevComp?.gear || {}),
      progression: preservedProg
    };
    const engine = resolveRuleEngine();
    const stats = (engine && typeof engine.calculateCompanionStats === 'function')
      ? engine.calculateCompanionStats(doc, nextComp)
      : null;
    nextComp.currentHp = payload.currentHp !== undefined
      ? Number(payload.currentHp)
      : (stats ? stats.hp.max : (prevComp?.currentHp ?? 10));

    if (existingIdx >= 0) {
      doc.companions[existingIdx] = nextComp;
    } else {
      doc.companions.push(nextComp);
    }
    doc.activeCompanionId = nextComp.id;
    syncCompanionSpecialAbilities(doc);
    setStoreOutcome(stateObj, { status: 'companion_bound', compId: nextComp.id, comp: nextComp, stats });
    return doc;
  });

  // 9b. 'companion/dismiss' ({ compId })
  CharStore.registerReducer('companion/dismiss', (doc, action, stateObj) => {
    normalizeCompanionsDoc(doc);
    const payload = (action && action.payload) || {};
    const target = resolveTargetCompanion(doc, payload.compId);
    if (!target) {
      setStoreOutcome(stateObj, { status: 'not_found' });
      return doc;
    }
    doc.companions = doc.companions.filter(c => String(c.id) !== String(target.id));
    doc.activeCompanionId = doc.companions.length > 0 ? doc.companions[0].id : null;
    syncCompanionSpecialAbilities(doc);
    setStoreOutcome(stateObj, { status: 'companion_dismissed', compId: target.id, compName: target.name });
    return doc;
  });

  // 9c. 'companion/adjustHp' ({ compId, delta, maxHp })
  CharStore.registerReducer('companion/adjustHp', (doc, action, stateObj) => {
    normalizeCompanionsDoc(doc);
    const payload = (action && action.payload) || {};
    const target = resolveTargetCompanion(doc, payload.compId);
    if (!target) {
      setStoreOutcome(stateObj, { status: 'not_found' });
      return doc;
    }
    const engine = resolveRuleEngine();
    const stats = (engine && typeof engine.calculateCompanionStats === 'function')
      ? engine.calculateCompanionStats(doc, target)
      : null;
    const maxHp = Number(payload.maxHp ?? stats?.hp?.max ?? 20) || 20;
    const cur = target.currentHp !== undefined ? Number(target.currentHp) : maxHp;
    const delta = Number(payload.delta) || 0;
    const next = Math.max(0, Math.min(maxHp, cur + delta));
    target.currentHp = next;
    setStoreOutcome(stateObj, { status: 'companion_hp_adjusted', compId: target.id, compName: target.name, currentHp: next, maxHp, delta });
    return doc;
  });

  // 9c2. 'companion/updateProgression' ({ compId, progression })
  CharStore.registerReducer('companion/updateProgression', (doc, action, stateObj) => {
    normalizeCompanionsDoc(doc);
    const payload = (action && action.payload) || {};
    const target = resolveTargetCompanion(doc, payload.compId);
    if (!target) {
      setStoreOutcome(stateObj, { status: 'not_found' });
      return doc;
    }
    const engine = resolveRuleEngine();
    const prevStats = (engine && typeof engine.calculateCompanionStats === 'function')
      ? engine.calculateCompanionStats(doc, target)
      : null;
    const prevMax = prevStats?.hp?.max ?? target.currentHp ?? 10;
    const rawProg = (payload.progression && typeof payload.progression === 'object') ? payload.progression : {};
    target.progression = {
      stampMonsterId: target.baseMonsterId,
      abilityIncreases: (rawProg.abilityIncreases && typeof rawProg.abilityIncreases === 'object') ? Object.assign({}, rawProg.abilityIncreases) : {},
      feats: Array.isArray(rawProg.feats) ? rawProg.feats.filter(f => f && f.featId).map(f => ({ hd: Number(f.hd) || 3, featId: String(f.featId), name: f.name ? String(f.name) : '', choice: f.choice ? String(f.choice) : '' })) : [],
      skillRanks: (rawProg.skillRanks && typeof rawProg.skillRanks === 'object') ? Object.assign({}, rawProg.skillRanks) : {},
      tricks: Array.isArray(rawProg.tricks) ? rawProg.tricks.filter(Boolean).map(String) : [],
      customTricks: Array.isArray(rawProg.customTricks) ? rawProg.customTricks.filter(Boolean).map(String) : []
    };
    const nextStats = (engine && typeof engine.calculateCompanionStats === 'function')
      ? engine.calculateCompanionStats(doc, target)
      : null;
    if (nextStats && nextStats.hp) {
      const diff = nextStats.hp.max - prevMax;
      const cur = target.currentHp !== undefined ? Number(target.currentHp) : nextStats.hp.max;
      target.currentHp = Math.max(0, Math.min(nextStats.hp.max, diff > 0 ? cur + diff : cur));
    }
    setStoreOutcome(stateObj, { status: 'companion_progression_updated', compId: target.id, comp: target, stats: nextStats });
    return doc;
  });

  // 9d. 'companion/setActive' ({ compId })
  CharStore.registerReducer('companion/setActive', (doc, action, stateObj) => {
    normalizeCompanionsDoc(doc);
    const payload = (action && action.payload) || {};
    const target = resolveTargetCompanion(doc, payload.compId);
    if (!target) {
      setStoreOutcome(stateObj, { status: 'not_found' });
      return doc;
    }
    doc.activeCompanionId = target.id;
    setStoreOutcome(stateObj, { status: 'companion_selected', compId: target.id, compName: target.name });
    return doc;
  });

  // 9e. 'inventory/equipCompanionItem' ({ compId, slotKey, poolItemId })
  CharStore.registerReducer('inventory/equipCompanionItem', (doc, action, stateObj) => {
    ensureInventoryDocStructures(doc);
    const payload = (action && action.payload) || {};
    const compId = payload.compId;
    const slotKey = payload.slotKey;
    const poolItemId = payload.poolItemId !== undefined ? payload.poolItemId : payload.itemId;
    const comp = resolveTargetCompanion(doc, compId);
    if (!comp || !slotKey) {
      setStoreOutcome(stateObj, { status: 'not_found' });
      return doc;
    }
    const poolIdx = doc.gearPool.findIndex(p => p && (String(p.id) === String(poolItemId) || p.name === poolItemId));
    if (poolIdx < 0) {
      setStoreOutcome(stateObj, { status: 'not_found' });
      return doc;
    }
    const poolItem = doc.gearPool[poolIdx];
    const gearMap = (comp.gear && typeof comp.gear === 'object') ? comp.gear : (comp.gear = {});

    const prevItem = gearMap[slotKey];
    if (prevItem && prevItem.name && prevItem.name !== '-') {
      const existingPrev = doc.gearPool.find(g => g && g.name === prevItem.name);
      if (existingPrev) {
        existingPrev.qty = (Number(existingPrev.qty) || 1) + 1;
      } else {
        doc.gearPool.push({ ...prevItem, qty: 1 });
      }
    }

    const equippedCopy = JSON.parse(JSON.stringify(poolItem));
    equippedCopy.qty = 1;
    gearMap[slotKey] = equippedCopy;

    if ((Number(poolItem.qty) || 1) > 1) {
      poolItem.qty = Number(poolItem.qty) - 1;
    } else {
      doc.gearPool.splice(poolIdx, 1);
    }

    setStoreOutcome(stateObj, {
      status: 'companion_item_equipped',
      compId: comp.id,
      compName: comp.name || 'Companion',
      slotKey,
      itemName: equippedCopy.name
    });
    return doc;
  });

  // 9f. 'inventory/unequipCompanionSlot' ({ compId, slotKey })
  CharStore.registerReducer('inventory/unequipCompanionSlot', (doc, action, stateObj) => {
    ensureInventoryDocStructures(doc);
    const payload = (action && action.payload) || {};
    const compId = payload.compId;
    const slotKey = payload.slotKey;
    const comp = resolveTargetCompanion(doc, compId);
    const gearMap = comp && comp.gear ? comp.gear : null;
    if (!gearMap || !gearMap[slotKey] || !gearMap[slotKey].name || gearMap[slotKey].name === '-') {
      setStoreOutcome(stateObj, { status: 'empty_slot' });
      return doc;
    }
    const prevItem = gearMap[slotKey];
    const existing = doc.gearPool.find(g => g && g.name === prevItem.name);
    if (existing) {
      existing.qty = (Number(existing.qty) || 1) + 1;
    } else {
      doc.gearPool.push({ ...prevItem, qty: 1 });
    }
    delete gearMap[slotKey];
    setStoreOutcome(stateObj, {
      status: 'companion_slot_unequipped',
      compId: comp.id,
      compName: comp.name || 'Companion',
      slotKey,
      itemName: prevItem.name
    });
    return doc;
  });

  // 9f. 'form/activate' ({ baseMonsterId, kind, name, monsterSnapshot, spendDailyUse, bypassValidation }) — ADR-058 Faz 2
  CharStore.registerReducer('form/activate', (doc, action, stateObj) => {
    const payload = (action && action.payload) || {};
    if (!payload.baseMonsterId) {
      setStoreOutcome(stateObj, { status: 'invalid_form' });
      return doc;
    }
    const kind = String(payload.kind || 'wild_shape');
    const engine = resolveRuleEngine();
    if (kind === 'wild_shape' && payload.bypassValidation !== true && engine && typeof engine.validateWildShapeForm === 'function') {
      const baseMon = (typeof engine._resolveMonsterByIdSync === 'function' ? engine._resolveMonsterByIdSync(payload.baseMonsterId) : null)
        || payload.monsterSnapshot || null;
      const vRes = engine.validateWildShapeForm(doc, baseMon);
      if (!vRes.valid) {
        setStoreOutcome(stateObj, { status: 'form_not_eligible', reason: vRes.reason });
        return doc;
      }
      // Track daily Wild Shape usage (unless caller explicitly sets spendDailyUse: false)
      if (payload.spendDailyUse !== false) {
        const isElem = String(vRes.creatureType || '').toLowerCase() === 'elemental';
        const resKey = isElem ? 'wild_shape_elemental_uses' : 'wild_shape_uses';
        const maxUses = isElem ? Number(vRes.cap?.elementalDailyUses || 0) : Number(vRes.cap?.dailyUses || 0);
        if (!doc.resourceUsage || typeof doc.resourceUsage !== 'object') doc.resourceUsage = {};
        const spent = Number(doc.resourceUsage[resKey]) || 0;
        if (maxUses > 0 && spent >= maxUses) {
          setStoreOutcome(stateObj, { status: 'daily_uses_exhausted', resourceKey: resKey, spent, maxUses });
          return doc;
        }
        doc.resourceUsage[resKey] = spent + 1;
      }
    }
    const prevBaseSize = (doc.activeForm && doc.activeForm.baseSize) || doc.size || 'Medium';
    doc.activeForm = {
      active: true,
      kind,
      baseMonsterId: String(payload.baseMonsterId),
      name: String(payload.name || payload.baseMonsterId),
      baseSize: prevBaseSize,
      ...(payload.bypassValidation ? { bypassValidation: true } : {}),
      ...(payload.monsterSnapshot ? { monsterSnapshot: payload.monsterSnapshot } : {})
    };
    setStoreOutcome(stateObj, {
      status: 'form_activated',
      baseMonsterId: doc.activeForm.baseMonsterId,
      formName: doc.activeForm.name
    });
    return doc;
  });

  // 9g. 'form/revert' ({}) — Revert from Wild Shape / Alternate Form to true form
  CharStore.registerReducer('form/revert', (doc, action, stateObj) => {
    if (!doc.activeForm || doc.activeForm.active === false) {
      setStoreOutcome(stateObj, { status: 'not_shifted' });
      return doc;
    }
    const prevName = doc.activeForm.name || 'Assumed Form';
    if (doc.activeForm.baseSize) {
      doc.size = doc.activeForm.baseSize;
    }
    doc.activeForm = null;
    setStoreOutcome(stateObj, { status: 'form_reverted', formName: prevName });
    return doc;
  });

  // 9h. 'inventory/toggleWildingClasp' ({ slotKey }) — Attach/detach Wilding Clasp (MIC p.190) on worn bodySlot item
  CharStore.registerReducer('inventory/toggleWildingClasp', (doc, action, stateObj) => {
    ensureInventoryDocStructures(doc);
    const payload = (action && action.payload) || {};
    const slotKey = payload.slotKey;
    const slotItem = slotKey && doc.bodySlots ? doc.bodySlots[slotKey] : null;
    if (!slotItem || !slotItem.name || slotItem.name === '-') {
      setStoreOutcome(stateObj, { status: 'empty_slot' });
      return doc;
    }
    const CLASP_ID = 'mi-mic-wilding-clasp';
    const curAtts = Array.isArray(slotItem.attachments) ? slotItem.attachments.slice() : [];
    const hasClasp = curAtts.some(a => {
      const id = typeof a === 'string' ? a : (a?.id || a?.baseItemId || '');
      return String(id).toLowerCase() === CLASP_ID;
    });
    let nextAtts;
    if (hasClasp) {
      nextAtts = curAtts.filter(a => {
        const id = typeof a === 'string' ? a : (a?.id || a?.baseItemId || '');
        return String(id).toLowerCase() !== CLASP_ID;
      });
    } else {
      nextAtts = curAtts.concat([CLASP_ID]);
      slotItem.usableInForm = true;
    }
    slotItem.attachments = nextAtts;
    // Mirror attachments to linked gearPool row if present
    const poolRow = (doc.gearPool || []).find(g => g && ((slotItem.poolItemId && g.id === slotItem.poolItemId) || (g.name === slotItem.name && g.isEquipped)));
    if (poolRow) {
      poolRow.attachments = nextAtts.slice();
      if (!hasClasp) poolRow.usableInForm = true;
    }
    setStoreOutcome(stateObj, {
      status: hasClasp ? 'wilding_clasp_removed' : 'wilding_clasp_attached',
      slotKey,
      itemName: slotItem.name,
      hasClasp: !hasClasp
    });
    return doc;
  });

  // 10. 'inventory/updateWealth' ({ pp, gp, sp, cp } or { field, value })
  CharStore.registerReducer('inventory/updateWealth', (doc, action, stateObj) => {
    ensureInventoryDocStructures(doc);
    const payload = (action && action.payload) || {};
    if (!doc.wealth || typeof doc.wealth !== 'object') {
      doc.wealth = { pp: 0, gp: 0, sp: 0, cp: 0 };
    }
    const coins = ['pp', 'gp', 'sp', 'cp'];
    if (payload.field && coins.includes(payload.field)) {
      doc.wealth[payload.field] = Math.max(0, Number(payload.value) || 0);
    } else {
      coins.forEach(c => {
        if (payload[c] !== undefined) {
          doc.wealth[c] = Math.max(0, Number(payload[c]) || 0);
        }
      });
    }
    setStoreOutcome(stateObj, { status: 'wealth_updated', wealth: Object.assign({}, doc.wealth) });
    return doc;
  });

  // =========================================================================
  // PHASE R5 — SPELLS & MANEUVERS REDUCERS (12 Pure Reducers)
  // =========================================================================
  function ensureSpellsDocStructures(doc) {
    if (!doc || typeof doc !== 'object') return;
    if (!doc.spellcasting || typeof doc.spellcasting !== 'object') {
      doc.spellcasting = {};
    }
    if (!Array.isArray(doc.spellcasting.slots)) doc.spellcasting.slots = [];
    if (!Array.isArray(doc.spellcasting.preparedSlots)) doc.spellcasting.preparedSlots = [];
    if (!Array.isArray(doc.spellcasting.divineSlots)) doc.spellcasting.divineSlots = [];
    if (!Array.isArray(doc.spellcasting.knownSpells)) {
      doc.spellcasting.knownSpells = Array.isArray(doc.spells) ? JSON.parse(JSON.stringify(doc.spells)) : [];
    }
    if (!Array.isArray(doc.spellcasting.preparedSpells)) doc.spellcasting.preparedSpells = [];
    if (!Array.isArray(doc.spellcasting.divineSpells)) doc.spellcasting.divineSpells = [];
    if (!Array.isArray(doc.spellcasting.spellbook)) doc.spellcasting.spellbook = [];
    if (!Array.isArray(doc.spellcasting.favoriteSpells)) doc.spellcasting.favoriteSpells = [];
    if (!doc.spellcasting.domainPowerUses || typeof doc.spellcasting.domainPowerUses !== 'object') {
      doc.spellcasting.domainPowerUses = {};
    }
    if (!doc.tomeOfBattle || typeof doc.tomeOfBattle !== 'object') {
      doc.tomeOfBattle = {};
    }
    if (!Array.isArray(doc.tomeOfBattle.maneuversKnown)) doc.tomeOfBattle.maneuversKnown = [];
    if (!Array.isArray(doc.tomeOfBattle.readiedManeuvers)) doc.tomeOfBattle.readiedManeuvers = [];
    if (!Array.isArray(doc.tomeOfBattle.stancesKnown)) doc.tomeOfBattle.stancesKnown = [];
    if (!Array.isArray(doc.buffs)) doc.buffs = [];
  }

  function ensureSlotEntryForDiscipline(doc, discipline, lvl) {
    ensureSpellsDocStructures(doc);
    const numLvl = Math.max(0, Number(lvl) || 0);
    const disc = String(discipline || 'spontaneous').toLowerCase();
    const listKey = disc === 'prepared'
      ? 'preparedSlots'
      : (disc === 'divine' || disc === 'clericconversion' ? 'divineSlots' : 'slots');
    const arr = doc.spellcasting[listKey];
    let slot = arr.find(s => s && Number(s.level) === numLvl);
    const engine = resolveRuleEngine();
    const derivedView = (engine && typeof engine.deriveSpellsView === 'function')
      ? engine.deriveSpellsView(doc)
      : null;
    const viewDiscKey = (disc === 'divine' || disc === 'clericconversion')
      ? 'divine'
      : (disc === 'prepared' ? 'prepared' : 'spontaneous');
    const derivedSlot = derivedView?.slotsByLevelView?.[viewDiscKey]?.[numLvl] || null;

    if (!slot) {
      slot = derivedSlot
        ? Object.assign({}, derivedSlot)
        : { level: numLvl, daily: 0, used: 0, dmBonus: 0 };
      arr.push(slot);
      arr.sort((a, b) => (Number(a.level) || 0) - (Number(b.level) || 0));
    } else {
      if (slot.daily === undefined && slot.total !== undefined) {
        slot.daily = Number(slot.total) || 0;
      }
      if (derivedSlot) {
        if ((Number(slot.daily) || 0) === 0 && (Number(derivedSlot.daily) || 0) > 0) {
          slot.daily = derivedSlot.daily;
        }
        if (slot.regularDaily === undefined && derivedSlot.regularDaily !== undefined) {
          slot.regularDaily = derivedSlot.regularDaily;
        }
        if (slot.domainDaily === undefined && derivedSlot.domainDaily !== undefined) {
          slot.domainDaily = derivedSlot.domainDaily;
        }
        if (slot.known === undefined && derivedSlot.known !== undefined) {
          slot.known = derivedSlot.known;
        }
      }
    }
    return slot;
  }

  function upsertBuffEntryOnDoc(doc, buffEntry) {
    if (!buffEntry || typeof buffEntry !== 'object') return false;
    if (!Array.isArray(doc.buffs)) doc.buffs = [];
    const copy = JSON.parse(JSON.stringify(buffEntry));
    copy.active = true;
    const nameKey = String(copy.name || '').toLowerCase().trim();
    const wepKey = String(copy.targetWeapon || '').toLowerCase().trim();
    const wepIdKey = String(copy.targetWeaponId || '').trim();
    const energyKey = String(copy.chosenEnergy || '').toLowerCase().trim();
    const existingIdx = doc.buffs.findIndex(b => {
      if (!b) return false;
      const sameIdentity = (copy.id && b.id === copy.id) || (nameKey && String(b.name || '').toLowerCase().trim() === nameKey);
      if (!sameIdentity) return false;
      if (String(b.chosenEnergy || '').toLowerCase().trim() !== energyKey) return false;
      const bWepId = String(b.targetWeaponId || '').trim();
      if (wepIdKey && bWepId) return bWepId === wepIdKey;
      if (wepIdKey || bWepId) return false;
      return String(b.targetWeapon || '').toLowerCase().trim() === wepKey;
    });
    const prevBuff = existingIdx >= 0 ? doc.buffs[existingIdx] : null;
    if (prevBuff && prevBuff.pinnedToCombat && copy.pinnedToCombat === undefined) {
      copy.pinnedToCombat = true;
    }
    delete copy._tempHpSynced;
    delete copy._tempHpDelta;
    applyBuffTempHpNonStacking(doc, copy, prevBuff);
    if (existingIdx >= 0) {
      doc.buffs[existingIdx] = copy;
    } else {
      doc.buffs.push(copy);
    }
    return { ok: true, updated: existingIdx >= 0 };
  }

  // 1. 'spells/castSpell' ({ discipline: 'spontaneous'|'prepared'|'divine'|'clericConversion', index, spellLevel, isDomain, buffEntry, selfHpCost, isAtWill })
  CharStore.registerReducer('spells/castSpell', (doc, action, stateObj) => {
    ensureSpellsDocStructures(doc);
    const payload = (action && action.payload) || {};
    const rawDisc = payload.isSpontaneousConversion ? 'clericconversion' : String(payload.discipline || payload.pool || 'spontaneous').toLowerCase();
    const disc = (rawDisc === 'clericspontaneousconversion' || rawDisc === 'divineconversion') ? 'clericconversion' : rawDisc;
    const rawIdx = payload.index ?? payload.spellIndex ?? payload.spellIdx;
    let idx = rawIdx !== undefined && rawIdx !== null ? Number(rawIdx) : -1;
    const reqInstanceId = payload.instanceId ? String(payload.instanceId) : '';

    let spell = null;
    if (disc === 'prepared') {
      if (reqInstanceId) {
        const foundIdx = doc.spellcasting.preparedSpells.findIndex(s => s && s.instanceId === reqInstanceId);
        if (foundIdx >= 0) idx = foundIdx;
      }
      if (idx >= 0) spell = doc.spellcasting.preparedSpells[idx] || null;
    } else if (disc === 'divine' || disc === 'clericconversion') {
      if (reqInstanceId) {
        const foundIdx = doc.spellcasting.divineSpells.findIndex(s => s && s.instanceId === reqInstanceId);
        if (foundIdx >= 0) idx = foundIdx;
      }
      if (idx >= 0) spell = doc.spellcasting.divineSpells[idx] || null;
    } else if (disc === 'spontaneous' && idx >= 0) {
      spell = doc.spellcasting.knownSpells[idx] || (Array.isArray(doc.spells) ? doc.spells[idx] : null) || null;
    }

    const engineRef = (typeof root !== 'undefined' && root.RuleEngine) || (typeof RuleEngine !== 'undefined' ? RuleEngine : null);
    const mmOverride = Array.isArray(payload.spontaneousMetamagic) ? payload.spontaneousMetamagic : null;
    const isSpontDisc = disc === 'spontaneous' || disc === 'clericconversion';
    const rawArmed = Array.isArray(payload.armedMetamagic)
      ? payload.armedMetamagic
      : (payload.useArmedMetamagic === true && Array.isArray(doc.tactical?.armedMetamagic)
        ? doc.tactical.armedMetamagic
        : []);
    // For prepared/divine casts, only Rod & Sudden cast-time metamagic apply on top of prepared spell.metamagic
    const applicableArmed = rawArmed.filter(m => {
      if (!m || typeof m !== 'object') return false;
      const k = String(m.kind || 'feat').toLowerCase();
      if (!isSpontDisc && k === 'feat') return false;
      return true;
    });

    // D&D 3.5e RAW (PHB p.32/35): Spontaneous conversion drops the prepared spell's metamagic;
    // the occupied slot level determines the converted spell, and only NEW cast-time metamagic applies.
    let preparedSlotLevel = Math.max(0, Number(payload.spellLevel ?? payload.level ?? (spell ? spell.level : 0)) || 0);
    if (disc === 'clericconversion' && spell && Array.isArray(spell.metamagic) && spell.metamagic.length > 0 && engineRef && typeof engineRef.resolveMetamagic === 'function') {
      const prepMm = engineRef.resolveMetamagic(spell, doc, { isSpontaneous: false, discipline: 'divine' });
      if (prepMm && Number.isFinite(Number(prepMm.effectiveSlotLevel))) {
        preparedSlotLevel = Math.max(0, Number(prepMm.effectiveSlotLevel));
      }
    }

    const spellForMm = disc === 'clericconversion'
      ? {
        level: preparedSlotLevel,
        name: String(payload.convName || payload.spellName || (spell ? spell.name : '')),
        action: payload.actionType === 'full' ? '1 Round' : 'Standard Action',
        metamagic: []
      }
      : (spell || {
        level: Math.max(0, Number(payload.spellLevel ?? payload.level ?? 0) || 0),
        name: String(payload.spellName || ''),
        action: 'Standard Action'
      });
    const shouldResolveMm = disc === 'clericconversion'
      ? Boolean(mmOverride || applicableArmed.length > 0)
      : Boolean(spell || mmOverride || applicableArmed.length > 0);
    const mmResolved = (engineRef && typeof engineRef.resolveMetamagic === 'function' && shouldResolveMm)
      ? engineRef.resolveMetamagic(spellForMm, doc, {
        metamagicOverride: mmOverride || undefined,
        armedMetamagic: applicableArmed.length > 0 ? applicableArmed : undefined,
        isSpontaneous: isSpontDisc,
        discipline: disc
      })
      : null;
    if (mmResolved && mmResolved.hasDuplicateFeat) {
      setStoreOutcome(stateObj, { status: 'duplicate_metamagic', discipline: disc, reasons: mmResolved.invalidReasons });
      return doc;
    }
    if (mmResolved && mmResolved.hasDuplicateTransform) {
      setStoreOutcome(stateObj, { status: 'duplicate_metamagic_transform', discipline: disc, reasons: mmResolved.invalidReasons });
      return doc;
    }
    if (mmResolved && mmResolved.exceedsMaxRods) {
      setStoreOutcome(stateObj, { status: 'max_one_rod_per_spell', discipline: disc, reasons: mmResolved.invalidReasons });
      return doc;
    }
    if (mmResolved && mmResolved.rodLevelExceeded) {
      setStoreOutcome(stateObj, { status: 'rod_spell_level_exceeded', discipline: disc, reasons: mmResolved.invalidReasons });
      return doc;
    }
    if (mmResolved && mmResolved.chargesExhausted) {
      setStoreOutcome(stateObj, { status: 'charges_exhausted', discipline: disc, reasons: mmResolved.invalidReasons });
      return doc;
    }
    if (mmResolved && mmResolved.exceedsMaxLevel) {
      setStoreOutcome(stateObj, { status: 'slot_level_exceeded', discipline: disc, effectiveSlotLevel: mmResolved.effectiveSlotLevel });
      return doc;
    }
    if (mmResolved && !mmResolved.isValid && applicableArmed.length > 0) {
      setStoreOutcome(stateObj, { status: 'invalid_payload', discipline: disc, reasons: mmResolved.invalidReasons });
      return doc;
    }

    const lvl = disc === 'clericconversion'
      ? Math.max(0, Number(mmResolved ? mmResolved.effectiveSlotLevel : preparedSlotLevel) || 0)
      : Math.max(0, Number(
        mmResolved && (mmOverride || applicableArmed.length > 0 || (Array.isArray(spell?.metamagic) && spell.metamagic.length > 0))
          ? mmResolved.effectiveSlotLevel
          : (payload.spellLevel ?? payload.level ?? (spell ? spell.level : 0))
      ) || 0);
    const isDom = Boolean(payload.isDomain ?? payload.isDomainSpell ?? (spell && spell.isDomainSpell));
    const isAtWill = Boolean(
      payload.isAtWill ||
      (spell && (
        spell.category === 'Warlock Invocation' ||
        /invocation|eldritch/i.test(String(spell.school || '')) ||
        /at-will|at will/i.test(String(spell.duration || ''))
      ))
    );

    if (disc === 'prepared') {
      if (spell && (spell.isCast || spell.cast)) {
        setStoreOutcome(stateObj, { status: 'already_cast', discipline: 'prepared', spellLevel: lvl });
        return doc;
      }
      const slot = ensureSlotEntryForDiscipline(doc, 'prepared', lvl);
      const daily = Number(slot.daily) || 0;
      const used = Number(slot.used) || 0;
      if (used >= daily) {
        setStoreOutcome(stateObj, { status: 'no_slots_remaining', discipline: 'prepared', spellLevel: lvl });
        return doc;
      }
      slot.used = used + 1;
      if (spell && payload.markPreparedCast !== false) {
        spell.isCast = true;
        spell.cast = true;
      }
    } else if (disc === 'divine') {
      if (spell && (spell.isCast || spell.cast)) {
        setStoreOutcome(stateObj, { status: 'already_cast', discipline: 'divine', spellLevel: lvl });
        return doc;
      }
      const slot = ensureSlotEntryForDiscipline(doc, 'divine', lvl);
      const daily = Number(slot.daily) || 0;
      const used = Number(slot.used) || 0;
      const domDaily = Number(slot.domainDaily) || 0;
      const domUsed = Number(slot.domainUsed) || 0;
      const regDaily = slot.regularDaily !== undefined
        ? Number(slot.regularDaily)
        : Math.max(0, daily - domDaily);
      const regUsed = Math.max(0, used - domUsed);
      const canCast = used < daily && (isDom ? domUsed < domDaily : regUsed < regDaily);
      if (!canCast) {
        setStoreOutcome(stateObj, { status: 'no_slots_remaining', discipline: 'divine', spellLevel: lvl, isDomain: isDom });
        return doc;
      }
      slot.used = used + 1;
      if (isDom) {
        slot.domainUsed = Math.min(domDaily, domUsed + 1);
      }
      if (spell && payload.markPreparedCast !== false) {
        spell.isCast = true;
        spell.cast = true;
      }
    } else if (disc === 'clericconversion') {
      if ((spell && spell.isDomainSpell) || isDom) {
        setStoreOutcome(stateObj, { status: 'invalid_payload', reason: 'domain_cannot_convert' });
        return doc;
      }
      const spontProfile = (engineRef && typeof engineRef.resolveDivineSpontaneousProfile === 'function')
        ? engineRef.resolveDivineSpontaneousProfile(doc)
        : null;
      const reqConvType = String(payload.conversionType || '').toLowerCase().trim()
        || (spontProfile ? spontProfile.conversionType : '')
        || '';
      if (spontProfile && spontProfile.hasKnownClasses) {
        const hasSyntheticClericChannel = !spontProfile.hasDruid && !spontProfile.hasCleric
          && !payload.conversionType
          && Boolean(doc.spellcasting?.clericSpontaneousMode)
          && Array.isArray(doc.spellcasting?.divineSlots)
          && doc.spellcasting.divineSlots.some(sl => (Number(sl?.domainDaily) || 0) > 0);
        if (!spontProfile.canConvert && !hasSyntheticClericChannel) {
          setStoreOutcome(stateObj, { status: 'invalid_payload', reason: 'no_spontaneous_conversion' });
          return doc;
        }
        if (spontProfile.canConvert && reqConvType && !spontProfile.allowedTypes.includes(reqConvType)) {
          setStoreOutcome(stateObj, {
            status: 'invalid_payload',
            reason: 'conversion_type_not_allowed',
            conversionType: reqConvType,
            allowedTypes: spontProfile.allowedTypes
          });
          return doc;
        }
        if ((reqConvType === 'sna' || reqConvType === 'domain' || reqConvType === 'rejuvenation') && lvl < 1) {
          const reason = reqConvType === 'domain'
            ? 'orison_cannot_convert_to_domain'
            : (reqConvType === 'rejuvenation' ? 'orison_cannot_convert_to_rejuvenation' : 'orison_cannot_convert_to_sna');
          setStoreOutcome(stateObj, { status: 'invalid_payload', reason });
          return doc;
        }
      }
      if (spell && (spell.isCast || spell.cast)) {
        setStoreOutcome(stateObj, { status: 'already_cast', discipline: 'clericConversion', spellLevel: lvl });
        return doc;
      }
      const slot = ensureSlotEntryForDiscipline(doc, 'divine', lvl);
      const daily = Number(slot.daily) || 0;
      const used = Number(slot.used) || 0;
      const domDaily = Number(slot.domainDaily) || 0;
      const domUsed = Number(slot.domainUsed) || 0;
      const regDaily = slot.regularDaily !== undefined
        ? Number(slot.regularDaily)
        : Math.max(0, daily - domDaily);
      const regUsed = Math.max(0, used - domUsed);
      const regRem = Math.max(0, regDaily - regUsed);
      if (used >= daily || regRem <= 0) {
        setStoreOutcome(stateObj, { status: 'no_slots_remaining', discipline: 'clericConversion', spellLevel: lvl });
        return doc;
      }
      slot.used = used + 1;
      if (spell) {
        spell.isCast = true;
        spell.cast = true;
        if (payload.convName) spell.convertedTo = payload.convName;
        if (reqConvType) spell.conversionType = reqConvType;
      }
    } else {
      if (!isAtWill) {
        const slot = ensureSlotEntryForDiscipline(doc, 'spontaneous', lvl);
        const daily = Number(slot.daily) || 0;
        const used = Number(slot.used) || 0;
        if (used >= daily) {
          setStoreOutcome(stateObj, { status: 'no_slots_remaining', discipline: 'spontaneous', spellLevel: lvl });
          return doc;
        }
        slot.used = used + 1;
      }
    }

    // Atomically deduct Metamagic Rod charges & Sudden Metamagic daily uses, and clear armedMetamagic (1-step Undo)
    const consumedMetamagic = [];
    if (applicableArmed.length > 0) {
      const catalogNow = (engineRef && typeof engineRef.listCastTimeMetamagic === 'function')
        ? engineRef.listCastTimeMetamagic(doc, { discipline: 'all', includeIneligible: true })
        : [];
      applicableArmed.forEach(am => {
        const k = String(am.kind || 'feat').toLowerCase();
        if (k === 'rod') {
          const cat = catalogNow.find(c => c && (c.id === am.id || (am.itemId && c.itemId === am.itemId))) || null;
          const maxCh = Number(cat?.usesMax ?? 3) || 3;
          const matchItem = (it) => {
            if (!it || typeof it !== 'object') return false;
            // M1: When an explicit itemInstanceId is present, match strictly by instanceId so two identical Rods never share charges
            if (am.itemInstanceId) return it.instanceId === am.itemInstanceId;
            const itId = String(it.baseItemId || it.id || '').trim();
            if (am.itemId && itId && itId === am.itemId) return true;
            if (am.itemName && String(it.name || '').trim().toLowerCase() === String(am.itemName).trim().toLowerCase()) return true;
            return false;
          };
          const containers = [];
          if (doc.bodySlots && typeof doc.bodySlots === 'object') {
            Object.values(doc.bodySlots).forEach(it => { if (matchItem(it)) containers.push(it); });
          }
          if (Array.isArray(doc.gearPool)) doc.gearPool.forEach(it => { if (matchItem(it)) containers.push(it); });
          if (Array.isArray(doc.inventory)) doc.inventory.forEach(it => { if (matchItem(it)) containers.push(it); });
          if (Array.isArray(doc.consumables)) doc.consumables.forEach(it => { if (matchItem(it)) containers.push(it); });
          if (containers.length > 0) {
            const curCh = containers[0].dailyCharges && containers[0].dailyCharges.current !== undefined
              ? Math.max(0, Number(containers[0].dailyCharges.current) || 0)
              : maxCh;
            const nextCh = Math.max(0, curCh - 1);
            const nextDc = { current: nextCh, max: Number(containers[0].dailyCharges?.max ?? maxCh) || maxCh, unit: 'uses', recharge: 'long_rest' };
            containers.forEach(it => { it.dailyCharges = JSON.parse(JSON.stringify(nextDc)); });
            consumedMetamagic.push({ kind: 'rod', id: am.id, remaining: nextCh, max: nextDc.max });
          }
        } else if (k === 'sudden') {
          const fId = String(am.featId || am.id || '').trim();
          if (fId) {
            if (!doc.powerUses || typeof doc.powerUses !== 'object' || Array.isArray(doc.powerUses)) doc.powerUses = {};
            const key = `sudden:${fId}`;
            const prev = Math.max(0, Number(doc.powerUses[key]?.used) || 0);
            doc.powerUses[key] = { used: prev + 1, mode: 'perDay' };
            consumedMetamagic.push({ kind: 'sudden', id: fId, used: prev + 1 });
          }
        } else {
          consumedMetamagic.push({ kind: 'feat', id: am.featId || am.id, transform: am.transform || '' });
        }
      });
      if (doc.tactical && Array.isArray(doc.tactical.armedMetamagic)) {
        doc.tactical.armedMetamagic = [];
      }
    }

    const buffActivated = Boolean(upsertBuffEntryOnDoc(doc, payload.buffEntry || payload.buffPayload));

    const selfHpCost = Number(payload.selfHpCost) || 0;
    if (selfHpCost > 0 && doc.hp && typeof doc.hp === 'object') {
      let dmgLeft = selfHpCost;
      const prevTemp = Math.max(0, Number(doc.hp.temp) || 0);
      if (prevTemp > 0) {
        const absorbed = Math.min(prevTemp, dmgLeft);
        doc.hp.temp = prevTemp - absorbed;
        dmgLeft -= absorbed;
      }
      if (dmgLeft > 0) {
        doc.hp.current = Math.max(-10, (Number(doc.hp.current) || 0) - dmgLeft);
      }
      doc.hp._lastPlayerChangeTs = Date.now();
    }

    let actionOutcome = null;
    if (payload.actionType !== undefined && payload.actionType !== null && payload.actionType !== false) {
      actionOutcome = applyConsumeActionOnDoc(
        doc,
        payload.actionType,
        payload.actionLabel || (spell && spell.name) || payload.spellName || ''
      );
    }

    setStoreOutcome(stateObj, {
      status: 'spell_cast',
      discipline: disc === 'clericconversion' ? 'clericConversion' : (payload.discipline || disc || 'spontaneous'),
      spellLevel: lvl,
      spellName: (spell && spell.name) || payload.spellName || '',
      isDomain: isDom,
      isAtWill,
      buffActivated,
      selfHpCost,
      consumedMetamagic,
      metamagicResolved: mmResolved || null,
      actionOutcome
    });
    return doc;
  });

  // 2. 'spells/adjustSlot' ({ discipline: 'spontaneous'|'prepared'|'divine', level, deltaUsed, totalOverride, isDomain, dmBonusOverride, knownBonusOverride, slotsBatch })
  CharStore.registerReducer('spells/adjustSlot', (doc, action, stateObj) => {
    ensureSpellsDocStructures(doc);
    const payload = (action && action.payload) || {};
    const disc = String(payload.discipline || 'spontaneous').toLowerCase();
    const listKey = disc === 'prepared' ? 'preparedSlots' : (disc === 'divine' ? 'divineSlots' : 'slots');

    if (Array.isArray(payload.slotsBatch)) {
      doc.spellcasting[listKey] = JSON.parse(JSON.stringify(payload.slotsBatch));
      setStoreOutcome(stateObj, { status: 'slot_adjusted', discipline: disc, batch: true });
      return doc;
    }

    const lvl = Math.max(0, Number(payload.level) || 0);
    const slot = ensureSlotEntryForDiscipline(doc, disc, lvl);

    if (payload.totalOverride !== undefined && payload.totalOverride !== null) {
      const nextTotal = Math.max(0, Number(payload.totalOverride) || 0);
      slot.daily = nextTotal;
      if (disc === 'divine' && slot.regularDaily !== undefined) {
        const domD = Number(slot.domainDaily) || 0;
        slot.regularDaily = Math.max(0, nextTotal - domD);
      }
    }
    if (payload.dmBonusOverride !== undefined && payload.dmBonusOverride !== null) {
      slot.dmBonus = Math.max(0, Number(payload.dmBonusOverride) || 0);
    }
    if (payload.knownBonusOverride !== undefined && payload.knownBonusOverride !== null) {
      slot.knownBonus = Math.max(0, Number(payload.knownBonusOverride) || 0);
    }
    if (payload.deltaTempBonus !== undefined && payload.deltaTempBonus !== null) {
      const prevTemp = Math.max(0, Number(slot.tempBonus) || 0);
      const nextTemp = Math.max(0, prevTemp + (Number(payload.deltaTempBonus) || 0));
      const diff = nextTemp - prevTemp;
      slot.tempBonus = nextTemp;
      slot.daily = Math.max(0, (Number(slot.daily) || 0) + diff);
      if (disc === 'divine') {
        const curReg = slot.regularDaily !== undefined ? Number(slot.regularDaily) : Math.max(0, (Number(slot.daily) || 0) - diff - (Number(slot.domainDaily) || 0));
        slot.regularDaily = Math.max(0, curReg + diff);
      }
    }

    const daily = Math.max(0, Number(slot.daily) || 0);
    if (payload.isDomain && disc === 'divine') {
      const domDaily = Math.max(0, Number(slot.domainDaily) || 0);
      const nextDomUsed = Math.min(domDaily, Math.max(0, (Number(slot.domainUsed) || 0) + (Number(payload.deltaUsed) || 0)));
      const domDiff = nextDomUsed - (Number(slot.domainUsed) || 0);
      slot.domainUsed = nextDomUsed;
      slot.used = Math.min(daily, Math.max(nextDomUsed, (Number(slot.used) || 0) + domDiff));
    } else if (payload.deltaUsed !== undefined && payload.deltaUsed !== null) {
      const minUsed = (disc === 'divine') ? (Number(slot.domainUsed) || 0) : 0;
      slot.used = Math.min(daily, Math.max(minUsed, (Number(slot.used) || 0) + (Number(payload.deltaUsed) || 0)));
    } else {
      slot.used = Math.min(daily, Math.max(0, Number(slot.used) || 0));
    }

    setStoreOutcome(stateObj, {
      status: 'slot_adjusted',
      discipline: disc,
      level: lvl,
      used: slot.used,
      daily: slot.daily,
      tempBonus: slot.tempBonus || 0,
      domainUsed: slot.domainUsed || 0
    });
    return doc;
  });

  // 2b. 'spells/setCastState' ({ discipline: 'prepared'|'divine', index, instanceId, isCast })
  CharStore.registerReducer('spells/setCastState', (doc, action, stateObj) => {
    ensureSpellsDocStructures(doc);
    const payload = (action && action.payload) || {};
    const disc = String(payload.discipline || 'prepared').toLowerCase() === 'divine' ? 'divine' : 'prepared';
    const arr = disc === 'divine' ? doc.spellcasting.divineSpells : doc.spellcasting.preparedSpells;
    if (!Array.isArray(arr)) {
      setStoreOutcome(stateObj, { status: 'not_found' });
      return doc;
    }
    let idx = Number(payload.index);
    if (payload.instanceId) {
      const byInst = arr.findIndex(s => s && s.instanceId === payload.instanceId);
      if (byInst >= 0) idx = byInst;
    }
    const sp = (Number.isInteger(idx) && idx >= 0 && idx < arr.length) ? arr[idx] : null;
    if (!sp) {
      setStoreOutcome(stateObj, { status: 'not_found' });
      return doc;
    }
    const prevCast = Boolean(sp.isCast || sp.cast);
    const nextCast = Boolean(payload.isCast);
    sp.isCast = nextCast;
    sp.cast = nextCast;

    // Apply incremental delta so manual slot stepper adjustments (`spells/adjustSlot`) are preserved
    const engine = resolveRuleEngine();
    const effSlotLvl = (sp.effectiveSlotLevel !== undefined)
      ? Math.max(0, Number(sp.effectiveSlotLevel) || 0)
      : ((engine && typeof engine.resolveMetamagic === 'function' && Array.isArray(sp.metamagic) && sp.metamagic.length > 0)
        ? Math.max(0, Number(engine.resolveMetamagic(sp, doc)?.effectiveSlotLevel) || 0)
        : Math.max(0, Number(sp.level) || 0));
    const slot = ensureSlotEntryForDiscipline(doc, disc, effSlotLvl);
    const daily = Math.max(0, Number(slot.daily) || 0);
    if (prevCast !== nextCast) {
      const delta = nextCast ? 1 : -1;
      if (disc === 'divine' && sp.isDomainSpell) {
        const domDaily = Math.max(0, Number(slot.domainDaily) || 0);
        const curDomUsed = Math.max(0, Number(slot.domainUsed) || 0);
        const nextDomUsed = Math.max(0, Math.min(domDaily, curDomUsed + delta));
        const actualDelta = nextDomUsed - curDomUsed;
        slot.domainUsed = nextDomUsed;
        slot.used = Math.max(0, Math.min(daily, (Number(slot.used) || 0) + actualDelta));
      } else {
        slot.used = Math.max(0, Math.min(daily, (Number(slot.used) || 0) + delta));
      }
    }

    setStoreOutcome(stateObj, {
      status: 'cast_state_updated',
      discipline: disc,
      index: idx,
      isCast: nextCast,
      level: effSlotLvl
    });
    return doc;
  });

  // 2c. 'spells/setAutoRunRoutines' ({ autoRun: boolean })
  CharStore.registerReducer('spells/setAutoRunRoutines', (doc, action, stateObj) => {
    ensureSpellsDocStructures(doc);
    const autoRun = Boolean(action && action.payload && action.payload.autoRun);
    doc.spellcasting.autoRunMorningRoutine = autoRun;
    setStoreOutcome(stateObj, { status: 'routine_setting_updated', autoRun });
    return doc;
  });

  // 3. 'spells/restoreAllSlots' ({ discipline: 'spontaneous'|'prepared'|'divine'|'all' })
  CharStore.registerReducer('spells/restoreAllSlots', (doc, action, stateObj) => {
    ensureSpellsDocStructures(doc);
    const payload = (action && action.payload) || {};
    const disc = String(payload.discipline || 'all').toLowerCase();

    const resetSlots = (arr) => {
      if (!Array.isArray(arr)) return;
      arr.forEach(s => {
        if (!s) return;
        s.used = 0;
        if (s.domainUsed !== undefined) s.domainUsed = 0;
      });
    };

    if (disc === 'spontaneous' || disc === 'all') {
      resetSlots(doc.spellcasting.slots);
    }
    if (disc === 'prepared' || disc === 'all') {
      resetSlots(doc.spellcasting.preparedSlots);
      (doc.spellcasting.preparedSpells || []).forEach(sp => {
        if (sp) { sp.isCast = false; sp.cast = false; }
      });
    }
    if (disc === 'divine' || disc === 'all') {
      resetSlots(doc.spellcasting.divineSlots);
      (doc.spellcasting.divineSpells || []).forEach(sp => {
        if (sp) { sp.isCast = false; sp.cast = false; delete sp.convertedTo; delete sp.conversionType; }
      });
      doc.spellcasting.turnUndeadUsed = 0;
      doc.spellcasting.domainPowerUses = {};
    }

    setStoreOutcome(stateObj, { status: 'slots_restored', discipline: disc });
    return doc;
  });

  // 4. 'spells/addSpell' ({ discipline: 'spontaneous'|'prepared'|'divine', spellEntry, allowDuplicate })
  CharStore.registerReducer('spells/addSpell', (doc, action, stateObj) => {
    ensureSpellsDocStructures(doc);
    const payload = (action && action.payload) || {};
    const disc = String(payload.discipline || payload.pool || 'spontaneous').toLowerCase();
    const rawEntry = payload.spellEntry;
    if (!rawEntry || !rawEntry.name) {
      setStoreOutcome(stateObj, { status: 'invalid_payload' });
      return doc;
    }
    const listKey = disc === 'prepared' ? 'preparedSpells' : (disc === 'divine' ? 'divineSpells' : 'knownSpells');
    const arr = doc.spellcasting[listKey];
    const cleanName = String(rawEntry.name || '').toLowerCase().trim();
    const lvl = Math.max(0, Number(rawEntry.level) || 0);

    if (disc === 'spontaneous' && !payload.allowDuplicate) {
      const exists = arr.some(s => s && String(s.name || '').toLowerCase().trim() === cleanName && (Number(s.level) || 0) === lvl);
      if (exists) {
        setStoreOutcome(stateObj, { status: 'already_exists', spellName: rawEntry.name, level: lvl });
        return doc;
      }
    }

    const entryCopy = JSON.parse(JSON.stringify(rawEntry));
    entryCopy.level = lvl;
    if ((disc === 'prepared' || disc === 'divine') && !entryCopy.instanceId) {
      entryCopy.instanceId = `sp_${disc}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    }
    arr.push(entryCopy);

    setStoreOutcome(stateObj, {
      status: 'spell_added',
      discipline: disc,
      spellName: entryCopy.name,
      instanceId: entryCopy.instanceId || null,
      level: lvl,
      isDomainSpell: Boolean(entryCopy.isDomainSpell)
    });
    return doc;
  });

  function _normalizeAndValidateMetamagic(doc, disc, baseSpell, rawMetamagic) {
    const cleanList = [];
    const seen = new Set();
    const baseLevel = Math.max(0, Number(baseSpell?.level ?? 0) || 0);
    const rsMetaRules = (typeof root !== 'undefined' && (root.DnD35Ruleset?.metamagicRules || root.RuleEngine?.rulesets?.dnd35?.metamagicRules)) || { maxSpellLevel: 9 };
    const absMaxSpellLvl = Number(rsMetaRules.maxSpellLevel) || 9;
    for (const item of (Array.isArray(rawMetamagic) ? rawMetamagic : [])) {
      if (!item || typeof item !== 'object') continue;
      const featId = String(item.featId || item.id || '').trim();
      if (!featId) continue;
      if (seen.has(featId)) {
        return { ok: false, status: 'duplicate_metamagic', reason: `Duplicate metamagic feat: ${featId}` };
      }
      seen.add(featId);
      const cleanItem = { featId };
      if (item.heightenTo !== undefined && item.heightenTo !== null && item.heightenTo !== '') {
        const ht = Math.floor(Number(item.heightenTo));
        if (!Number.isFinite(ht) || ht <= baseLevel || ht > absMaxSpellLvl) {
          return { ok: false, status: 'invalid_heighten', reason: `Heighten target level (${item.heightenTo}) must be between ${baseLevel + 1} and ${absMaxSpellLvl}.` };
        }
        cleanItem.heightenTo = ht;
      }
      cleanList.push(cleanItem);
    }

    const engineRef = (typeof root !== 'undefined' && root.RuleEngine) || (typeof RuleEngine !== 'undefined' ? RuleEngine : null);
    if (engineRef && typeof engineRef.resolveMetamagic === 'function' && cleanList.length > 0) {
      // Determine highest available slot level for discipline (fallback 9 when slots not initialized yet)
      let maxSlotLvl = 9;
      if (typeof engineRef.deriveSpellsView === 'function') {
        const view = engineRef.deriveSpellsView(doc);
        const slotArr = disc === 'divine' ? view?.slotsByLevelView?.divineArray : view?.slotsByLevelView?.preparedArray;
        if (Array.isArray(slotArr) && slotArr.length > 0) {
          const maxReady = slotArr.reduce((acc, s) => ((Number(s?.daily) || 0) > 0 ? Math.max(acc, Number(s.level) || 0) : acc), 0);
          if (maxReady > 0) maxSlotLvl = Math.min(9, maxReady);
        }
      }
      const probe = Object.assign({}, baseSpell, { level: baseLevel, metamagic: cleanList });
      const res = engineRef.resolveMetamagic(probe, doc, { maxSpellLevel: maxSlotLvl });
      if (res.hasDuplicateFeat) {
        return { ok: false, status: 'duplicate_metamagic', reason: res.invalidReasons[0] || 'Duplicate metamagic feat.' };
      }
      if (res.exceedsMaxLevel) {
        return {
          ok: false,
          status: 'slot_level_exceeded',
          effectiveSlotLevel: res.effectiveSlotLevel,
          maxSlotLevel: maxSlotLvl,
          reason: `Effective slot level ${res.effectiveSlotLevel} exceeds maximum available slot level (${maxSlotLvl}).`
        };
      }
      if (res.invalidReasons.some(r => r.startsWith('Missing metamagic feat'))) {
        return { ok: false, status: 'metamagic_feat_missing', reason: res.invalidReasons[0] };
      }
      return { ok: true, metamagic: cleanList, resolved: res };
    }
    return { ok: true, metamagic: cleanList, resolved: null };
  }

  // 4b. 'spells/prepareSpell' ({ discipline: 'prepared'|'divine', spellEntry, metamagic[] }) — atomic prepare + metamagic (1 Undo step)
  CharStore.registerReducer('spells/prepareSpell', (doc, action, stateObj) => {
    ensureSpellsDocStructures(doc);
    const payload = (action && action.payload) || {};
    const disc = String(payload.discipline || 'prepared').toLowerCase();
    if (disc !== 'prepared' && disc !== 'divine') {
      setStoreOutcome(stateObj, { status: 'invalid_payload', reason: 'prepareSpell requires prepared or divine discipline.' });
      return doc;
    }
    const rawEntry = payload.spellEntry;
    if (!rawEntry || !rawEntry.name) {
      setStoreOutcome(stateObj, { status: 'invalid_payload' });
      return doc;
    }
    const baseLevel = Math.max(0, Number(rawEntry.level) || 0);
    const reqClassId = payload.classId ? String(payload.classId).trim() : (rawEntry.classId ? String(rawEntry.classId).trim() : '');
    const engineRef = (typeof root !== 'undefined' && root.RuleEngine) || (typeof RuleEngine !== 'undefined' ? RuleEngine : null);
    if (engineRef && typeof engineRef.isSpellProhibitedForClass === 'function' && engineRef.isSpellProhibitedForClass(rawEntry, doc, reqClassId || null, disc)) {
      setStoreOutcome(stateObj, { status: 'prohibited_school', discipline: disc, school: rawEntry.school || '', spellName: rawEntry.name });
      return doc;
    }
    const rawMeta = Array.isArray(payload.metamagic) ? payload.metamagic : (Array.isArray(rawEntry.metamagic) ? rawEntry.metamagic : []);
    const check = _normalizeAndValidateMetamagic(doc, disc, { ...rawEntry, level: baseLevel }, rawMeta);
    if (!check.ok) {
      setStoreOutcome(stateObj, {
        status: check.status,
        discipline: disc,
        reason: check.reason,
        effectiveSlotLevel: check.effectiveSlotLevel,
        maxSlotLevel: check.maxSlotLevel
      });
      return doc;
    }
    const listKey = disc === 'divine' ? 'divineSpells' : 'preparedSpells';
    const entryCopy = JSON.parse(JSON.stringify(rawEntry));
    entryCopy.level = baseLevel;
    const spMeta = (engineRef && typeof engineRef.getSpellMeta === 'function')
      ? engineRef.getSpellMeta(entryCopy, disc === 'divine' ? 'Conjuration' : 'Universal')
      : { school: entryCopy.school || entryCopy.spell?.school || 'Universal', save: entryCopy.save || entryCopy.savingThrow || entryCopy.delivery?.save?.raw || '' };
    if (spMeta.school) entryCopy.school = spMeta.school;
    if (spMeta.save && !entryCopy.save) entryCopy.save = spMeta.save;
    if (reqClassId) entryCopy.classId = reqClassId;
    if (payload.spellbookEntryId) entryCopy.spellbookEntryId = String(payload.spellbookEntryId);
    entryCopy.instanceId = entryCopy.instanceId || `sp_${disc}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    if (check.metamagic.length > 0) entryCopy.metamagic = check.metamagic;
    else delete entryCopy.metamagic;

    doc.spellcasting[listKey].push(entryCopy);
    setStoreOutcome(stateObj, {
      status: 'spell_prepared',
      discipline: disc,
      classId: entryCopy.classId || null,
      spellName: entryCopy.name,
      instanceId: entryCopy.instanceId,
      baseLevel,
      effectiveSlotLevel: check.resolved ? check.resolved.effectiveSlotLevel : baseLevel,
      metamagic: check.metamagic
    });
    return doc;
  });

  // 4d. 'spells/addToSpellbook' ({ classId, spellEntry, source: 'levelUp'|'scribed'|'scroll'|'mastery' }) — Sprint E5 Epic B
  CharStore.registerReducer('spells/addToSpellbook', (doc, action, stateObj) => {
    ensureSpellsDocStructures(doc);
    const payload = (action && action.payload) || {};
    const classId = String(payload.classId || '').trim();
    const rawEntry = payload.spellEntry;
    if (!classId || !rawEntry || !rawEntry.name) {
      setStoreOutcome(stateObj, { status: 'invalid_payload', reason: 'addToSpellbook requires classId and spellEntry.name' });
      return doc;
    }
    const engineRef = (typeof root !== 'undefined' && root.RuleEngine) || (typeof RuleEngine !== 'undefined' ? RuleEngine : null);
    if (engineRef && typeof engineRef.isSpellProhibitedForClass === 'function' && engineRef.isSpellProhibitedForClass(rawEntry, doc, classId)) {
      setStoreOutcome(stateObj, { status: 'prohibited_school', classId, school: rawEntry.school || '', spellName: rawEntry.name });
      return doc;
    }
    const allowedSources = (engineRef && engineRef.rulesets?.dnd35?.spellbookSources) || ['levelUp', 'scribed', 'scroll', 'mastery'];
    const rawSource = String(payload.source || 'scribed').trim();
    const source = allowedSources.includes(rawSource) ? rawSource : 'scribed';
    const spellId = String(rawEntry.spellId || rawEntry.id || `spl-${String(rawEntry.name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`).trim();
    const nameLow = String(rawEntry.name).toLowerCase().trim();
    const dup = doc.spellcasting.spellbook.some(e => e && e.classId === classId && (
      (e.spellId && e.spellId === spellId) ||
      String(e.name || '').toLowerCase().trim() === nameLow
    ));
    if (dup) {
      setStoreOutcome(stateObj, { status: 'already_exists', classId, spellId, spellName: rawEntry.name });
      return doc;
    }
    const entryId = `sb_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    const sbItem = {
      entryId,
      spellId,
      classId,
      name: String(rawEntry.name).trim(),
      level: Math.max(0, Number(rawEntry.level) || 0),
      school: String(rawEntry.school || rawEntry.spell?.school || 'Universal').trim(),
      action: rawEntry.action || rawEntry.castingTime || 'Standard Action',
      range: rawEntry.range || '',
      duration: rawEntry.duration || '',
      save: rawEntry.save || rawEntry.savingThrow || rawEntry.delivery?.save?.raw || '',
      sr: rawEntry.sr || rawEntry.spellResistance || '',
      dice: rawEntry.dice || '',
      benefit: rawEntry.benefit || rawEntry.desc || rawEntry.shortDescription || '',
      source,
      spellMastery: source === 'mastery' || Boolean(payload.spellMastery)
    };
    doc.spellcasting.spellbook.push(sbItem);
    setStoreOutcome(stateObj, { status: 'spellbook_added', entryId, spellId, classId, spellName: sbItem.name, source });
    return doc;
  });

  // 4d2. 'spells/addToSpellbookBatch' ({ classId, spellEntries[], source }) — atomic 1-step Undo batch add (e.g. All L0 Cantrips)
  CharStore.registerReducer('spells/addToSpellbookBatch', (doc, action, stateObj) => {
    ensureSpellsDocStructures(doc);
    const payload = (action && action.payload) || {};
    const classId = String(payload.classId || '').trim();
    const list = Array.isArray(payload.spellEntries) ? payload.spellEntries : [];
    if (!classId || list.length === 0) {
      setStoreOutcome(stateObj, { status: 'invalid_payload', reason: 'addToSpellbookBatch requires classId and non-empty spellEntries[]' });
      return doc;
    }
    const engineRef = (typeof root !== 'undefined' && root.RuleEngine) || (typeof RuleEngine !== 'undefined' ? RuleEngine : null);
    const allowedSources = (engineRef && engineRef.rulesets?.dnd35?.spellbookSources) || ['levelUp', 'scribed', 'scroll', 'mastery'];
    const rawSource = String(payload.source || 'levelUp').trim();
    const source = allowedSources.includes(rawSource) ? rawSource : 'levelUp';
    let addedCount = 0;
    let skippedProhibited = 0;
    let skippedDuplicate = 0;
    list.forEach((rawEntry, idx) => {
      if (!rawEntry || !rawEntry.name) return;
      if (engineRef && typeof engineRef.isSpellProhibitedForClass === 'function' && engineRef.isSpellProhibitedForClass(rawEntry, doc, classId, 'prepared')) {
        skippedProhibited++;
        return;
      }
      const spellId = String(rawEntry.spellId || rawEntry.id || `spl-${String(rawEntry.name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`).trim();
      const nameLow = String(rawEntry.name).toLowerCase().trim();
      const dup = doc.spellcasting.spellbook.some(e => e && e.classId === classId && (
        (e.spellId && e.spellId === spellId) ||
        String(e.name || '').toLowerCase().trim() === nameLow
      ));
      if (dup) {
        skippedDuplicate++;
        return;
      }
      const entryId = `sb_${Date.now().toString(36)}_${idx}_${Math.random().toString(36).slice(2, 6)}`;
      doc.spellcasting.spellbook.push({
        entryId,
        spellId,
        classId,
        name: String(rawEntry.name).trim(),
        level: Math.max(0, Number(rawEntry.level) || 0),
        school: String(rawEntry.school || rawEntry.spell?.school || 'Universal').trim(),
        action: rawEntry.action || rawEntry.castingTime || 'Standard Action',
        range: rawEntry.range || '',
        duration: rawEntry.duration || '',
        save: rawEntry.save || rawEntry.savingThrow || rawEntry.delivery?.save?.raw || '',
        sr: rawEntry.sr || rawEntry.spellResistance || '',
        dice: rawEntry.dice || '',
        benefit: rawEntry.benefit || rawEntry.desc || rawEntry.shortDescription || '',
        source,
        spellMastery: source === 'mastery'
      });
      addedCount++;
    });
    if (addedCount === 0) {
      setStoreOutcome(stateObj, { status: 'already_exists', classId, addedCount: 0, skippedProhibited, skippedDuplicate });
      return doc;
    }
    setStoreOutcome(stateObj, { status: 'spellbook_batch_added', classId, addedCount, skippedProhibited, skippedDuplicate });
    return doc;
  });

  // 4e. 'spells/removeFromSpellbook' ({ entryId })
  CharStore.registerReducer('spells/removeFromSpellbook', (doc, action, stateObj) => {
    ensureSpellsDocStructures(doc);
    const payload = (action && action.payload) || {};
    const entryId = String(payload.entryId || '').trim();
    const idx = doc.spellcasting.spellbook.findIndex(e => e && e.entryId === entryId);
    if (idx < 0) {
      setStoreOutcome(stateObj, { status: 'not_found', entryId });
      return doc;
    }
    const removed = doc.spellcasting.spellbook.splice(idx, 1)[0];
    setStoreOutcome(stateObj, { status: 'spellbook_removed', entryId, spellName: removed?.name || '' });
    return doc;
  });

  // 4f. 'spells/toggleSpellMastery' ({ entryId })
  CharStore.registerReducer('spells/toggleSpellMastery', (doc, action, stateObj) => {
    ensureSpellsDocStructures(doc);
    const payload = (action && action.payload) || {};
    const entryId = String(payload.entryId || '').trim();
    const hit = doc.spellcasting.spellbook.find(e => e && e.entryId === entryId);
    if (!hit) {
      setStoreOutcome(stateObj, { status: 'not_found', entryId });
      return doc;
    }
    hit.spellMastery = !Boolean(hit.spellMastery);
    if (!hit.spellMastery && hit.source === 'mastery') hit.source = 'scribed';
    setStoreOutcome(stateObj, { status: 'spell_mastery_toggled', entryId, spellMastery: hit.spellMastery });
    return doc;
  });

  // 4g. 'spells/toggleFavoriteSpell' ({ classId, spellId, spellName }) — for fullList casters (Cleric/Druid/Paladin/Ranger)
  CharStore.registerReducer('spells/toggleFavoriteSpell', (doc, action, stateObj) => {
    ensureSpellsDocStructures(doc);
    const payload = (action && action.payload) || {};
    const classId = String(payload.classId || '').trim();
    const spellKey = String(payload.spellId || payload.spellName || '').trim().toLowerCase();
    if (!classId || !spellKey) {
      setStoreOutcome(stateObj, { status: 'invalid_payload' });
      return doc;
    }
    const key = `${classId}::${spellKey}`;
    const idx = doc.spellcasting.favoriteSpells.indexOf(key);
    let favorited = false;
    if (idx >= 0) {
      doc.spellcasting.favoriteSpells.splice(idx, 1);
    } else {
      doc.spellcasting.favoriteSpells.push(key);
      favorited = true;
    }
    setStoreOutcome(stateObj, { status: 'favorite_spell_toggled', key, favorited });
    return doc;
  });

  // 4h. 'spells/subsysAction' ({ discipline, op, ... }) — atomic 5-subsystem mutations (1-step Undo/Redo)
  CharStore.registerReducer('spells/subsysAction', (doc, action, stateObj) => {
    const payload = (action && action.payload) || {};
    const disc = String(payload.discipline || '').toLowerCase();
    const op = String(payload.op || '');
    const ensureBucket = (d) => {
      if (d === 'psionics') {
        if (!doc.psionics || typeof doc.psionics !== 'object') doc.psionics = {};
        if (!Array.isArray(doc.psionics.powers)) doc.psionics.powers = Array.isArray(doc.powers) ? JSON.parse(JSON.stringify(doc.powers)) : [];
        return doc.psionics;
      }
      if (d === 'incarnum') {
        if (!doc.incarnum || typeof doc.incarnum !== 'object') doc.incarnum = {};
        if (!Array.isArray(doc.incarnum.soulmelds)) doc.incarnum.soulmelds = Array.isArray(doc.soulmelds) ? JSON.parse(JSON.stringify(doc.soulmelds)) : [];
        return doc.incarnum;
      }
      if (d === 'pact') {
        if (!doc.pactMagic || typeof doc.pactMagic !== 'object') doc.pactMagic = {};
        if (!Array.isArray(doc.pactMagic.vestiges)) doc.pactMagic.vestiges = Array.isArray(doc.vestiges) ? JSON.parse(JSON.stringify(doc.vestiges)) : [];
        return doc.pactMagic;
      }
      if (d === 'shadow') {
        if (!doc.shadowMagic || typeof doc.shadowMagic !== 'object') doc.shadowMagic = {};
        if (!Array.isArray(doc.shadowMagic.mysteries)) doc.shadowMagic.mysteries = Array.isArray(doc.mysteries) ? JSON.parse(JSON.stringify(doc.mysteries)) : [];
        return doc.shadowMagic;
      }
      if (d === 'truenaming') {
        if (!doc.truenaming || typeof doc.truenaming !== 'object') doc.truenaming = {};
        if (!Array.isArray(doc.truenaming.utterances)) doc.truenaming.utterances = Array.isArray(doc.utterances) ? JSON.parse(JSON.stringify(doc.utterances)) : [];
        return doc.truenaming;
      }
      return null;
    };
    const listKeyMap = {
      psionics: 'powers',
      incarnum: 'soulmelds',
      pact: 'vestiges',
      shadow: 'mysteries',
      truenaming: 'utterances'
    };
    const bucket = ensureBucket(disc);
    const listKey = listKeyMap[disc];
    if (!bucket || !listKey) {
      setStoreOutcome(stateObj, { status: 'invalid_subsystem', discipline: disc });
      return doc;
    }
    const list = bucket[listKey];
    const idx = Number(payload.idx);

    if (op === 'add' && payload.entry && typeof payload.entry === 'object') {
      const entryId = String(payload.entry.id || '').trim().toLowerCase();
      const entryName = String(payload.entry.name || '').trim().toLowerCase();
      const isDup = list.some(it => it && ((entryId && String(it.id || '').trim().toLowerCase() === entryId) || (entryName && String(it.name || '').trim().toLowerCase() === entryName)));
      if (isDup) {
        setStoreOutcome(stateObj, { status: 'duplicate_entry', discipline: disc, name: payload.entry.name });
        return doc;
      }
      if (disc === 'incarnum' && payload.maxSoulmelds !== undefined) {
        const cap = Math.max(0, Number(payload.maxSoulmelds) || 0);
        if (list.length >= cap) {
          setStoreOutcome(stateObj, { status: 'cap_exceeded', discipline: disc, reason: 'maxSoulmelds', cap });
          return doc;
        }
      }
      if (disc === 'pact') {
        if (payload.maxVestiges !== undefined) {
          const vCap = Math.max(0, Number(payload.maxVestiges) || 0);
          if (list.length >= vCap) {
            setStoreOutcome(stateObj, { status: 'cap_exceeded', discipline: disc, reason: 'maxVestiges', cap: vCap });
            return doc;
          }
        }
        if (payload.maxVestigeLevel !== undefined) {
          const maxVLvl = Math.max(0, Number(payload.maxVestigeLevel) || 0);
          const vLvl = Number(payload.entry.vestigeLevel ?? payload.entry.level ?? 1) || 1;
          if (vLvl > maxVLvl) {
            setStoreOutcome(stateObj, { status: 'cap_exceeded', discipline: disc, reason: 'maxVestigeLevel', vestigeLevel: vLvl, maxVestigeLevel: maxVLvl });
            return doc;
          }
        }
      }
      list.push(JSON.parse(JSON.stringify(payload.entry)));
      setStoreOutcome(stateObj, { status: 'subsys_added', discipline: disc, index: list.length - 1 });
      return doc;
    }
    if (op === 'remove' && Number.isInteger(idx) && list[idx]) {
      const removed = list.splice(idx, 1)[0];
      setStoreOutcome(stateObj, { status: 'subsys_removed', discipline: disc, index: idx, name: removed?.name || '' });
      return doc;
    }
    if (op === 'toggleActive' && Number.isInteger(idx) && list[idx]) {
      list[idx].active = !Boolean(list[idx].active);
      setStoreOutcome(stateObj, { status: 'subsys_active_toggled', discipline: disc, index: idx, active: list[idx].active });
      return doc;
    }
    if (disc === 'psionics') {
      if (op === 'ppDelta') {
        const maxPP = Math.max(0, Number(payload.maxPP) || 0);
        const curPP = Number(bucket.currentPP !== undefined ? bucket.currentPP : (payload.currentPP ?? maxPP)) || 0;
        if (payload.delta === 'restore') {
          bucket.currentPP = maxPP;
        } else {
          const d = Number(payload.delta) || 0;
          bucket.currentPP = Math.max(0, Math.min(maxPP, curPP + d));
        }
        setStoreOutcome(stateObj, { status: 'pp_updated', currentPP: bucket.currentPP, maxPP });
        return doc;
      }
      if (op === 'powerAugment' && Number.isInteger(idx) && list[idx]) {
        const maxAug = Math.max(0, Number(payload.maxAug) || 0);
        const nextAug = Math.max(0, Math.min(maxAug, (Number(list[idx].augmentPP) || 0) + (Number(payload.delta) || 0)));
        list[idx].augmentPP = nextAug;
        setStoreOutcome(stateObj, { status: 'augment_updated', index: idx, augmentPP: nextAug });
        return doc;
      }
      if (op === 'powerChoice' && Number.isInteger(idx) && list[idx]) {
        const val = String(payload.value || '').trim();
        list[idx].choice = val;
        list[idx].chosenOption = val;
        if (Array.isArray(list[idx].choices) && list[idx].choices[0]) {
          list[idx].choices[0].value = val;
        }
        setStoreOutcome(stateObj, { status: 'power_choice_updated', index: idx, choice: val });
        return doc;
      }
      if (op === 'manifestPower' && Number.isInteger(idx) && list[idx]) {
        const totalCost = Math.max(1, Number(payload.totalCost) || 1);
        const maxPP = Math.max(0, Number(payload.maxPP) || 0);
        const curPP = Number(bucket.currentPP !== undefined ? bucket.currentPP : (payload.currentPP ?? maxPP)) || 0;
        if (curPP < totalCost) {
          setStoreOutcome(stateObj, { status: 'insufficient_pp', needed: totalCost, currentPP: curPP });
          return doc;
        }
        bucket.currentPP = Math.max(0, curPP - totalCost);
        if (payload.activate === true) {
          list[idx].active = true;
        }
        setStoreOutcome(stateObj, { status: 'power_manifested', index: idx, spent: totalCost, currentPP: bucket.currentPP, active: Boolean(list[idx].active) });
        return doc;
      }
    }
    if (disc === 'incarnum') {
      if (op === 'essentiaDelta' && Number.isInteger(idx) && list[idx]) {
        const sm = list[idx];
        const cur = Number(sm.investedEssentia ?? sm.essentia ?? sm.invested) || 0;
        const cap = Math.max(0, Number(payload.cap) || 0);
        const nextVal = Math.max(0, Math.min(cap, cur + (Number(payload.delta) || 0)));
        sm.investedEssentia = nextVal;
        sm.essentia = nextVal;
        setStoreOutcome(stateObj, { status: 'essentia_updated', index: idx, essentia: nextVal });
        return doc;
      }
      if (op === 'chakraBind' && Number.isInteger(idx) && list[idx]) {
        const sm = list[idx];
        const nextSlot = String(payload.slot || 'None').trim() || 'None';
        if (nextSlot.toLowerCase() === 'none') {
          sm.boundChakra = 'None';
          setStoreOutcome(stateObj, { status: 'chakra_unbound', index: idx, boundChakra: 'None' });
          return doc;
        }
        // Legal chakraSlots check on the soulmeld (resolve from compendium if minimal doc entry)
        const engineRef = resolveRuleEngine();
        const dbSm = (engineRef && typeof engineRef.getMasterDbEntry === 'function')
          ? engineRef.getMasterDbEntry(sm.id || sm.baseEntryId || sm.name, 'Soulmeld')
          : null;
        const rawLegal = sm.chakraSlots ?? sm.spell?.chakraSlots ?? dbSm?.chakraSlots ?? dbSm?.spell?.chakraSlots ?? '';
        const legalList = Array.isArray(rawLegal)
          ? rawLegal.map(s => String(s).trim().toLowerCase()).filter(Boolean)
          : String(rawLegal).split(/[,/|;]+/).map(s => s.trim().toLowerCase()).filter(Boolean);
        if (legalList.length > 0 && !legalList.includes('all') && !legalList.includes(nextSlot.toLowerCase())) {
          setStoreOutcome(stateObj, { status: 'illegal_chakra_slot', index: idx, slot: nextSlot, legalSlots: legalList });
          return doc;
        }
        // Single soulmeld per chakra check
        const occupied = list.some((other, j) => j !== idx && other && String(other.boundChakra || 'None').trim().toLowerCase() === nextSlot.toLowerCase());
        if (occupied) {
          setStoreOutcome(stateObj, { status: 'chakra_slot_occupied', index: idx, slot: nextSlot });
          return doc;
        }
        // maxChakraBinds cap check (only when moving from unbound -> bound)
        const wasBound = Boolean(sm.boundChakra && String(sm.boundChakra).trim().toLowerCase() !== 'none');
        if (!wasBound && payload.maxChakraBinds !== undefined) {
          const curBinds = list.filter(s => s && s.boundChakra && String(s.boundChakra).trim().toLowerCase() !== 'none').length;
          const cap = Math.max(0, Number(payload.maxChakraBinds) || 0);
          if (curBinds >= cap) {
            setStoreOutcome(stateObj, { status: 'cap_exceeded', discipline: disc, reason: 'maxChakraBinds', cap });
            return doc;
          }
        }
        sm.boundChakra = nextSlot;
        setStoreOutcome(stateObj, { status: 'chakra_bound', index: idx, boundChakra: sm.boundChakra });
        return doc;
      }
    }
    if (disc === 'pact') {
      if (op === 'bindingCheck' && Number.isInteger(idx) && list[idx]) {
        list[idx].pactQuality = payload.pactQuality === 'poor' ? 'poor' : 'good';
        list[idx].showSign = Boolean(payload.showSign);
        setStoreOutcome(stateObj, { status: 'binding_checked', index: idx, pactQuality: list[idx].pactQuality });
        return doc;
      }
      if (op === 'togglePact' && Number.isInteger(idx) && list[idx]) {
        list[idx].pactQuality = list[idx].pactQuality === 'poor' ? 'good' : 'poor';
        list[idx].showSign = list[idx].pactQuality === 'poor';
        setStoreOutcome(stateObj, { status: 'pact_toggled', index: idx, pactQuality: list[idx].pactQuality });
        return doc;
      }
      if (op === 'vestigeCooldown' && Number.isInteger(idx) && list[idx]) {
        if (payload.mode === 'reset') list[idx].cooldownRounds = 0;
        else if (payload.mode === 'trigger') list[idx].cooldownRounds = 5;
        else list[idx].cooldownRounds = Math.max(0, (Number(list[idx].cooldownRounds) || 0) - 1);
        setStoreOutcome(stateObj, { status: 'vestige_cooldown_updated', index: idx, cooldownRounds: list[idx].cooldownRounds });
        return doc;
      }
    }
    if (disc === 'shadow') {
      if (op === 'mysteryUsesDelta' && Number.isInteger(idx) && list[idx]) {
        const m = list[idx];
        const maxU = Math.max(1, Number(m.dailyMax) || 1);
        const curU = m.usesLeft !== undefined ? Number(m.usesLeft) : maxU;
        m.usesLeft = Math.max(0, Math.min(maxU, curU + (Number(payload.delta) || 0)));
        setStoreOutcome(stateObj, { status: 'mystery_uses_updated', index: idx, usesLeft: m.usesLeft });
        return doc;
      }
      if (op === 'castMystery' && Number.isInteger(idx) && list[idx]) {
        const m = list[idx];
        const maxU = Math.max(1, Number(m.dailyMax) || 1);
        const curU = m.usesLeft !== undefined ? Number(m.usesLeft) : maxU;
        if (curU <= 0) {
          setStoreOutcome(stateObj, { status: 'no_uses_left', index: idx });
          return doc;
        }
        m.usesLeft = curU - 1;
        if (payload.activate === true) m.active = true;
        setStoreOutcome(stateObj, { status: 'mystery_cast', index: idx, usesLeft: m.usesLeft, active: Boolean(m.active) });
        return doc;
      }
      if (op === 'restoreMysteries') {
        list.forEach(m => {
          if (!m || typeof m !== 'object') return;
          m.usesLeft = Math.max(1, Number(m.dailyMax) || 1);
          if (m.active === true && !m.permanent) m.active = false;
        });
        setStoreOutcome(stateObj, { status: 'mysteries_restored' });
        return doc;
      }
    }
    if (disc === 'truenaming') {
      if (op === 'truespeakCr' && Number.isInteger(idx) && list[idx]) {
        list[idx].targetCR = Math.max(0, Math.min(40, Number(payload.targetCR) || 0));
        setStoreOutcome(stateObj, { status: 'truespeak_cr_updated', index: idx, targetCR: list[idx].targetCR });
        return doc;
      }
      if (op === 'speakUtterance' && Number.isInteger(idx) && list[idx]) {
        const u = list[idx];
        if (payload.success === true) {
          u.castsToday = Math.max(0, Number(u.castsToday) || 0) + 1;
          if (payload.activate === true) u.active = true;
          setStoreOutcome(stateObj, { status: 'utterance_spoken', index: idx, success: true, castsToday: Number(u.castsToday) || 0, active: Boolean(u.active) });
        } else {
          setStoreOutcome(stateObj, { status: 'utterance_failed', index: idx, success: false, castsToday: Number(u.castsToday) || 0, active: Boolean(u.active) });
        }
        return doc;
      }
      if (op === 'resetTruenaming') {
        list.forEach(u => {
          if (!u || typeof u !== 'object') return;
          u.castsToday = 0;
          if (u.active === true && !u.permanent) u.active = false;
        });
        setStoreOutcome(stateObj, { status: 'truenaming_reset' });
        return doc;
      }
    }
    setStoreOutcome(stateObj, { status: 'noop', discipline: disc, op });
    return doc;
  });

  // 4c. 'spells/setPreparedMetamagic' ({ discipline: 'prepared'|'divine', instanceId, index, metamagic[] }) — atomic edit (1 Undo step)
  CharStore.registerReducer('spells/setPreparedMetamagic', (doc, action, stateObj) => {
    ensureSpellsDocStructures(doc);
    const payload = (action && action.payload) || {};
    const disc = String(payload.discipline || 'prepared').toLowerCase();
    if (disc !== 'prepared' && disc !== 'divine') {
      setStoreOutcome(stateObj, { status: 'invalid_payload' });
      return doc;
    }
    const listKey = disc === 'divine' ? 'divineSpells' : 'preparedSpells';
    const arr = doc.spellcasting[listKey];
    let idx = -1;
    if (payload.instanceId) {
      idx = arr.findIndex(s => s && s.instanceId === String(payload.instanceId));
    }
    if (idx < 0 && payload.index !== undefined && payload.index !== null) {
      const n = Number(payload.index);
      if (Number.isInteger(n) && n >= 0 && n < arr.length) idx = n;
    }
    if (idx < 0 || !arr[idx]) {
      setStoreOutcome(stateObj, { status: 'not_found', discipline: disc });
      return doc;
    }
    const target = arr[idx];
    const check = _normalizeAndValidateMetamagic(doc, disc, target, payload.metamagic || []);
    if (!check.ok) {
      setStoreOutcome(stateObj, {
        status: check.status,
        discipline: disc,
        reason: check.reason,
        effectiveSlotLevel: check.effectiveSlotLevel,
        maxSlotLevel: check.maxSlotLevel
      });
      return doc;
    }
    if (!target.instanceId) {
      target.instanceId = `sp_${disc}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    }
    if (check.metamagic.length > 0) target.metamagic = check.metamagic;
    else delete target.metamagic;

    setStoreOutcome(stateObj, {
      status: 'metamagic_updated',
      discipline: disc,
      spellName: target.name,
      instanceId: target.instanceId,
      baseLevel: Number(target.level) || 0,
      effectiveSlotLevel: check.resolved ? check.resolved.effectiveSlotLevel : (Number(target.level) || 0),
      metamagic: check.metamagic
    });
    return doc;
  });

  // 5. 'spells/removeSpell' ({ discipline: 'spontaneous'|'prepared'|'divine', index })
  CharStore.registerReducer('spells/removeSpell', (doc, action, stateObj) => {
    ensureSpellsDocStructures(doc);
    const payload = (action && action.payload) || {};
    const disc = String(payload.discipline || payload.pool || 'spontaneous').toLowerCase();
    const rawIdx = payload.index ?? payload.spellIndex ?? payload.spellIdx;
    const idx = Number(rawIdx);
    const listKey = disc === 'prepared' ? 'preparedSpells' : (disc === 'divine' ? 'divineSpells' : 'knownSpells');
    const arr = doc.spellcasting[listKey];

    if (isNaN(idx) || idx < 0 || idx >= arr.length) {
      setStoreOutcome(stateObj, { status: 'not_found', discipline: disc, index: idx });
      return doc;
    }

    const removed = arr.splice(idx, 1)[0];
    setStoreOutcome(stateObj, {
      status: 'spell_removed',
      discipline: disc,
      spellName: (removed && removed.name) || '',
      isDomainSpell: Boolean(removed && removed.isDomainSpell)
    });
    return doc;
  });

  // 6. 'spells/toggleClericSpontaneousMode' ({ mode, lockPermanent, dmOverride, unlock })
  CharStore.registerReducer('spells/toggleClericSpontaneousMode', (doc, action, stateObj) => {
    ensureSpellsDocStructures(doc);
    const payload = (action && action.payload) || {};
    const cur = doc.spellcasting.clericSpontaneousMode === 'inflict' ? 'inflict' : 'cure';
    const isDmOverride = Boolean(payload.dmOverride);
    if (payload.unlock && isDmOverride) {
      doc.spellcasting.energyChannelLocked = false;
      if (payload.mode) {
        const m = String(payload.mode).toLowerCase() === 'inflict' ? 'inflict' : 'cure';
        doc.spellcasting.clericSpontaneousMode = m;
        doc.spellcasting.energyChannel = m === 'inflict' ? 'negative' : 'positive';
      }
      setStoreOutcome(stateObj, {
        status: 'cleric_spont_mode_unlocked',
        mode: doc.spellcasting.clericSpontaneousMode || cur,
        energyChannel: doc.spellcasting.energyChannel || (cur === 'inflict' ? 'negative' : 'positive'),
        energyChannelLocked: false
      });
      return doc;
    }
    if (doc.spellcasting.energyChannelLocked && !isDmOverride) {
      setStoreOutcome(stateObj, {
        status: 'locked',
        reason: 'permanent_neutral_choice',
        mode: cur,
        energyChannel: cur === 'inflict' ? 'negative' : 'positive',
        energyChannelLocked: true
      });
      return doc;
    }
    const nextMode = payload.mode
      ? (String(payload.mode).toLowerCase() === 'inflict' ? 'inflict' : 'cure')
      : (cur === 'cure' ? 'inflict' : 'cure');
    doc.spellcasting.clericSpontaneousMode = nextMode;
    doc.spellcasting.energyChannel = nextMode === 'inflict' ? 'negative' : 'positive';
    if (payload.lockPermanent === true) {
      doc.spellcasting.energyChannelLocked = true;
    }
    setStoreOutcome(stateObj, {
      status: 'cleric_spont_mode_updated',
      mode: nextMode,
      energyChannel: doc.spellcasting.energyChannel,
      energyChannelLocked: Boolean(doc.spellcasting.energyChannelLocked)
    });
    return doc;
  });

  // 6b. 'spells/setDivineSpontaneousConfig' ({ clericAcf, druidAcf, acf, spontaneousDomain, divineSpontaneousChannel })
  CharStore.registerReducer('spells/setDivineSpontaneousConfig', (doc, action, stateObj) => {
    ensureSpellsDocStructures(doc);
    const payload = (action && action.payload) || {};
    if (payload.clericAcf !== undefined) {
      const cAcf = String(payload.clericAcf || 'default').toLowerCase().trim();
      doc.spellcasting.clericSpontaneousAcf = cAcf === 'domain' ? 'domain' : 'default';
    }
    if (payload.druidAcf !== undefined) {
      const dAcf = String(payload.druidAcf || 'default').toLowerCase().trim();
      doc.spellcasting.druidSpontaneousAcf = dAcf === 'rejuvenation' ? 'rejuvenation' : 'default';
    }
    if (payload.acf !== undefined && payload.clericAcf === undefined && payload.druidAcf === undefined) {
      const cleanAcf = String(payload.acf || 'default').toLowerCase().trim();
      doc.spellcasting.divineSpontaneousAcf = ['default', 'domain', 'rejuvenation'].includes(cleanAcf) ? cleanAcf : 'default';
      if (cleanAcf === 'domain') doc.spellcasting.clericSpontaneousAcf = 'domain';
      else if (cleanAcf === 'rejuvenation') doc.spellcasting.druidSpontaneousAcf = 'rejuvenation';
      else {
        doc.spellcasting.clericSpontaneousAcf = 'default';
        doc.spellcasting.druidSpontaneousAcf = 'default';
      }
    }
    if (payload.spontaneousDomain !== undefined) {
      doc.spellcasting.spontaneousDomain = payload.spontaneousDomain ? String(payload.spontaneousDomain).trim() : '';
    }
    if (payload.divineSpontaneousChannel !== undefined) {
      const chan = String(payload.divineSpontaneousChannel || '').toLowerCase().trim();
      doc.spellcasting.divineSpontaneousChannel = ['cleric', 'druid', ''].includes(chan) ? chan : '';
    }
    setStoreOutcome(stateObj, {
      status: 'divine_spont_config_updated',
      clericAcf: doc.spellcasting.clericSpontaneousAcf || 'default',
      druidAcf: doc.spellcasting.druidSpontaneousAcf || 'default',
      acf: doc.spellcasting.clericSpontaneousAcf === 'domain'
        ? 'domain'
        : (doc.spellcasting.druidSpontaneousAcf === 'rejuvenation' ? 'rejuvenation' : 'default'),
      spontaneousDomain: doc.spellcasting.spontaneousDomain || '',
      divineSpontaneousChannel: doc.spellcasting.divineSpontaneousChannel || ''
    });
    return doc;
  });

  // 7. 'spells/useTurnOrDomainPower' ({ kind: 'turn'|'domain'|'setDomains', id, isReset, maxUses, buffEntry, domains })
  CharStore.registerReducer('spells/useTurnOrDomainPower', (doc, action, stateObj) => {
    ensureSpellsDocStructures(doc);
    const payload = (action && action.payload) || {};
    const id = String(payload.id || payload.powerId || payload.poolId || 'undead');
    const kind = payload.kind
      ? String(payload.kind).toLowerCase()
      : (payload.powerId ? 'domain' : (payload.isTurnUndead === false ? 'domain' : (id === 'undead' ? 'turn' : 'domain')));

    if (kind === 'setdomains' && Array.isArray(payload.domains)) {
      doc.spellcasting.domains = payload.domains.filter(Boolean).slice(0, 2);
      setStoreOutcome(stateObj, { status: 'domains_updated', domains: [...doc.spellcasting.domains] });
      return doc;
    }

    if (payload.isReset) {
      if (kind === 'turn' && id === 'undead') {
        doc.spellcasting.turnUndeadUsed = 0;
      } else {
        doc.spellcasting.domainPowerUses[id] = 0;
      }
      setStoreOutcome(stateObj, { status: 'power_reset', kind, id });
      return doc;
    }

    const maxUses = payload.maxUses !== undefined ? Math.max(1, Number(payload.maxUses) || 1) : 99;
    const curUsed = (kind === 'turn' && id === 'undead')
      ? Math.max(0, Number(doc.spellcasting.turnUndeadUsed) || 0)
      : Math.max(0, Number(doc.spellcasting.domainPowerUses[id]) || 0);

    if (curUsed >= maxUses) {
      setStoreOutcome(stateObj, { status: 'exhausted_daily', kind, id, used: curUsed, maxUses });
      return doc;
    }

    if (payload.consumeTurnUndead) {
      const curTurnUsed = Math.max(0, Number(doc.spellcasting.turnUndeadUsed) || 0);
      const maxTurnUses = payload.maxTurnUses !== undefined ? Math.max(1, Number(payload.maxTurnUses) || 1) : 99;
      if (curTurnUsed >= maxTurnUses) {
        setStoreOutcome(stateObj, { status: 'exhausted_daily', kind: 'turn', id: 'undead', used: curTurnUsed, maxUses: maxTurnUses });
        return doc;
      }
      doc.spellcasting.turnUndeadUsed = curTurnUsed + 1;
    }

    if (kind === 'turn' && id === 'undead') {
      doc.spellcasting.turnUndeadUsed = curUsed + 1;
    } else {
      doc.spellcasting.domainPowerUses[id] = curUsed + 1;
    }

    const buffActivated = Boolean(upsertBuffEntryOnDoc(doc, payload.buffEntry || payload.buffPayload));

    setStoreOutcome(stateObj, {
      status: 'power_used',
      kind,
      id,
      used: curUsed + 1,
      maxUses,
      buffActivated
    });
    return doc;
  });

  // 8. 'spells/toggleManeuverReadied' ({ name, slotIdx, maxReadied })
  CharStore.registerReducer('spells/toggleManeuverReadied', (doc, action, stateObj) => {
    ensureSpellsDocStructures(doc);
    const payload = (action && action.payload) || {};
    const readied = doc.tomeOfBattle.readiedManeuvers;

    if (payload.slotIdx !== undefined && payload.slotIdx !== null && !payload.name) {
      const sIdx = Number(payload.slotIdx);
      if (sIdx >= 0 && sIdx < readied.length) {
        const removed = readied.splice(sIdx, 1)[0];
        setStoreOutcome(stateObj, { status: 'maneuver_unreadied', name: removed?.name || '' });
        return doc;
      }
    }

    const rawName = String(payload.name || '').trim();
    const cleanName = rawName.toLowerCase();
    if (!cleanName) {
      setStoreOutcome(stateObj, { status: 'invalid_payload' });
      return doc;
    }

    const existingIdx = readied.findIndex(m => m && String(m.name || '').toLowerCase().trim() === cleanName);
    if (existingIdx >= 0) {
      readied.splice(existingIdx, 1);
      setStoreOutcome(stateObj, { status: 'maneuver_unreadied', name: rawName });
      return doc;
    }

    const engine = resolveRuleEngine();
    const derivedMax = (engine && typeof engine.deriveSpellsView === 'function')
      ? (engine.deriveSpellsView(doc)?.casterStatsView?.martial?.maxReadied || 0)
      : 0;
    const maxReadied = payload.maxReadied !== undefined ? Number(payload.maxReadied) : (derivedMax || 99);

    if (readied.length >= maxReadied) {
      setStoreOutcome(stateObj, { status: 'max_readied_reached', maxReadied });
      return doc;
    }

    const knownItem = (doc.tomeOfBattle.maneuversKnown || []).find(
      m => m && String(m.name || '').toLowerCase().trim() === cleanName
    );
    if (!knownItem) {
      setStoreOutcome(stateObj, { status: 'not_found', name: rawName });
      return doc;
    }

    readied.push(Object.assign({}, JSON.parse(JSON.stringify(knownItem)), { expended: false }));
    setStoreOutcome(stateObj, { status: 'maneuver_readied', name: knownItem.name });
    return doc;
  });

  // 9. 'spells/expendOrRecoverManeuver' ({ slotIdx, recoverAll })
  CharStore.registerReducer('spells/expendOrRecoverManeuver', (doc, action, stateObj) => {
    ensureSpellsDocStructures(doc);
    const payload = (action && action.payload) || {};
    const readied = doc.tomeOfBattle.readiedManeuvers;

    if (payload.recoverAll || payload.mode === 'recoverAll') {
      readied.forEach(m => {
        if (m) m.expended = false;
      });
      doc.lastModified = new Date().toISOString();
      setStoreOutcome(stateObj, { status: 'all_maneuvers_recovered' });
      return doc;
    }

    const rawIdx = payload.slotIdx ?? payload.index ?? payload.idx;
    const idx = rawIdx !== undefined && rawIdx !== null ? Number(rawIdx) : NaN;
    if (isNaN(idx) || idx < 0 || idx >= readied.length || !readied[idx]) {
      setStoreOutcome(stateObj, { status: 'not_found', slotIdx: idx });
      return doc;
    }

    const m = readied[idx];
    if (payload.mode === 'recover') {
      m.expended = false;
    } else if (payload.mode === 'expend') {
      m.expended = true;
    } else {
      m.expended = !Boolean(m.expended);
    }
    setStoreOutcome(stateObj, {
      status: m.expended ? 'maneuver_expended' : 'maneuver_recovered',
      slotIdx: idx,
      name: m.name || '',
      expended: m.expended
    });
    return doc;
  });

  // 10. 'spells/selectStance' ({ name })
  CharStore.registerReducer('spells/selectStance', (doc, action, stateObj) => {
    ensureSpellsDocStructures(doc);
    const payload = (action && action.payload) || {};
    const rawStance = payload.name !== undefined && payload.name !== null ? payload.name : payload.stanceName;
    const nextStance = rawStance !== undefined && rawStance !== null ? String(rawStance) : 'None';
    doc.activeStance = nextStance;
    if (doc.tomeOfBattle) doc.tomeOfBattle.activeStance = nextStance;
    setStoreOutcome(stateObj, { status: 'stance_selected', name: nextStance });
    return doc;
  });

  // 11a. 'spells/addManeuverOrStance' ({ entry, isStance })
  CharStore.registerReducer('spells/addManeuverOrStance', (doc, action, stateObj) => {
    ensureSpellsDocStructures(doc);
    const payload = (action && action.payload) || {};
    const entry = payload.entry;
    const isStance = Boolean(payload.isStance || payload.itemType === 'Stance');
    if (!entry || !entry.name) {
      setStoreOutcome(stateObj, { status: 'invalid_payload' });
      return doc;
    }
    const cleanName = String(entry.name || '').toLowerCase().trim();
    const targetArr = isStance ? doc.tomeOfBattle.stancesKnown : doc.tomeOfBattle.maneuversKnown;
    if (targetArr.some(x => x && String(x.name || '').toLowerCase().trim() === cleanName)) {
      setStoreOutcome(stateObj, { status: 'already_exists', name: entry.name, isStance });
      return doc;
    }
    const copy = JSON.parse(JSON.stringify(entry));
    targetArr.push(copy);

    let autoReadied = false;
    if (!isStance && payload.autoReadyIfOpen) {
      const maxR = Number(payload.maxReadied) || 0;
      if (doc.tomeOfBattle.readiedManeuvers.length < maxR) {
        doc.tomeOfBattle.readiedManeuvers.push(Object.assign({}, JSON.parse(JSON.stringify(copy)), { expended: false }));
        autoReadied = true;
      }
    }
    setStoreOutcome(stateObj, {
      status: isStance ? 'stance_added' : 'maneuver_added',
      name: copy.name,
      isStance,
      autoReadied
    });
    return doc;
  });

  // 11b. 'spells/removeManeuverOrStance' ({ name, isStance })
  CharStore.registerReducer('spells/removeManeuverOrStance', (doc, action, stateObj) => {
    ensureSpellsDocStructures(doc);
    const payload = (action && action.payload) || {};
    const rawName = String(payload.name || '').trim();
    const cleanName = rawName.toLowerCase();
    const isStance = Boolean(payload.isStance);

    if (isStance) {
      const idx = doc.tomeOfBattle.stancesKnown.findIndex(st => st && String(st.name || '').toLowerCase().trim() === cleanName);
      if (idx < 0) {
        setStoreOutcome(stateObj, { status: 'not_found', name: rawName, isStance: true });
        return doc;
      }
      doc.tomeOfBattle.stancesKnown.splice(idx, 1);
      if (String(doc.activeStance || '').toLowerCase().trim() === cleanName) {
        doc.activeStance = 'None';
      }
    } else {
      const idx = doc.tomeOfBattle.maneuversKnown.findIndex(m => m && String(m.name || '').toLowerCase().trim() === cleanName);
      if (idx < 0) {
        setStoreOutcome(stateObj, { status: 'not_found', name: rawName, isStance: false });
        return doc;
      }
      doc.tomeOfBattle.maneuversKnown.splice(idx, 1);
      const rIdx = doc.tomeOfBattle.readiedManeuvers.findIndex(m => m && String(m.name || '').toLowerCase().trim() === cleanName);
      if (rIdx >= 0) {
        doc.tomeOfBattle.readiedManeuvers.splice(rIdx, 1);
      }
    }

    setStoreOutcome(stateObj, {
      status: isStance ? 'stance_removed' : 'maneuver_removed',
      name: rawName,
      isStance
    });
    return doc;
  });

  // 12. 'spells/toggleHomebrew' ({ key })
  CharStore.registerReducer('spells/toggleHomebrew', (doc, action, stateObj) => {
    ensureSpellsDocStructures(doc);
    if (!doc.settings || typeof doc.settings !== 'object') doc.settings = {};
    const payload = (action && action.payload) || {};
    const target = String(payload.key || payload.discipline || '').toLowerCase().trim();
    const valid = ['spontaneous', 'prepared', 'divine', 'martial', 'warlock'];
    if (!valid.includes(target)) {
      setStoreOutcome(stateObj, { status: 'invalid_payload', key: target });
      return doc;
    }

    const currentBoons = Array.isArray(doc.settings.boonDisciplines)
      ? doc.settings.boonDisciplines.map(d => String(d || '').toLowerCase().trim()).filter(d => valid.includes(d))
      : [];
    const wasActive = currentBoons.includes(target);
    const nextBoons = wasActive
      ? currentBoons.filter(d => d !== target)
      : [...currentBoons, target];

    doc.settings.boonDisciplines = nextBoons;
    doc.settings.warlockBoon = nextBoons.includes('warlock');

    if (nextBoons.length > 0) {
      doc.settings.casterTypeExplicit = true;
      if (!wasActive) {
        doc.settings.casterType = target;
      } else if (!nextBoons.includes(doc.settings.casterType)) {
        doc.settings.casterType = nextBoons[0];
      }
      if (nextBoons.length === 1 && nextBoons[0] === 'warlock') {
        doc.settings.clMode = 'Warlock Boon (Invocations & Eldritch Blast)';
      } else {
        doc.settings.clMode = 'Character Level (Homebrew)';
      }
    } else {
      doc.settings.casterTypeExplicit = false;
      doc.settings.clMode = 'Class Level';
      doc.settings.casterType = payload.fallbackDiscipline || 'spontaneous';
    }

    setStoreOutcome(stateObj, {
      status: 'homebrew_toggled',
      key: target,
      enabled: !wasActive,
      boonDisciplines: [...nextBoons]
    });
    return doc;
  });

  // =========================================================================
  // PHASE R6: CHAR TAB (ABILITIES, SKILLS, FEATS, LEVEL PROGRESSION) & HUD REDUCERS
  // =========================================================================

  function extractLevelStatIncreaseKey(lvlRow) {
    if (!lvlRow) return null;
    if (lvlRow.statIncreased) {
      const mStat = String(lvlRow.statIncreased).toLowerCase().trim().match(/^(str|dex|con|int|wis|cha)/);
      if (mStat) return mStat[1];
    }
    if (Array.isArray(lvlRow.feats)) {
      for (let i = 0; i < lvlRow.feats.length; i++) {
        const f = String(lvlRow.feats[i] || '');
        const m = f.match(/(?:\+1\s*Stat|Stat)\s*:\s*(STR|DEX|CON|INT|WIS|CHA)/i);
        if (m) return m[1].toLowerCase();
      }
    }
    return null;
  }

  CharStore.registerReducer('progression/adjustAbility', function (doc, action, stateObj) {
    const payload = (action && action.payload) || action || {};
    if (!doc || !payload) {
      setStoreOutcome(stateObj, { status: 'invalid_payload' });
      return doc;
    }
    const rawKey = payload.statKey || payload.abilityKey || payload.key;
    if (!rawKey) {
      setStoreOutcome(stateObj, { status: 'invalid_payload' });
      return doc;
    }
    const key = String(rawKey).toLowerCase().trim();
    if (!['str', 'dex', 'con', 'int', 'wis', 'cha'].includes(key)) {
      setStoreOutcome(stateObj, { status: 'invalid_payload', statKey: key });
      return doc;
    }
    if (!doc.baseAbilities || typeof doc.baseAbilities !== 'object') {
      doc.baseAbilities = Object.assign({ str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }, doc.abilities || {});
    }
    if (!doc.abilities || typeof doc.abilities !== 'object') {
      doc.abilities = Object.assign({}, doc.baseAbilities);
    }
    const prevScore = Number(doc.baseAbilities[key] ?? doc.abilities[key] ?? 10);
    let nextScore = prevScore;
    if (payload.score !== undefined && payload.score !== null) {
      nextScore = Math.max(1, Number(payload.score) || 10);
    } else if (payload.delta !== undefined && payload.delta !== null) {
      nextScore = Math.max(1, prevScore + (Number(payload.delta) || 0));
    }
    doc.baseAbilities[key] = nextScore;
    doc.abilities[key] = nextScore;
    doc.hasCustomBaseAbilities = true;
    setStoreOutcome(stateObj, {
      status: 'ability_adjusted',
      statKey: key,
      previousScore: prevScore,
      baseScore: nextScore
    });
    return doc;
  });

  CharStore.registerReducer('progression/setAbilityScores', function (doc, action, stateObj) {
    const payload = (action && action.payload) || action || {};
    if (!doc || !payload) {
      setStoreOutcome(stateObj, { status: 'invalid_payload' });
      return doc;
    }
    if (!doc.baseAbilities || typeof doc.baseAbilities !== 'object') {
      doc.baseAbilities = { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 };
    }
    if (!doc.abilities || typeof doc.abilities !== 'object') {
      doc.abilities = Object.assign({}, doc.baseAbilities);
    }
    const srcBase = payload.baseAbilities || payload.abilities;
    if (srcBase && typeof srcBase === 'object') {
      ['str', 'dex', 'con', 'int', 'wis', 'cha'].forEach(function (k) {
        if (srcBase[k] !== undefined && srcBase[k] !== null) {
          const val = Math.max(1, Number(srcBase[k]) || 10);
          doc.baseAbilities[k] = val;
          doc.abilities[k] = val;
        }
      });
      doc.hasCustomBaseAbilities = true;
    }
    if (payload.abilities && typeof payload.abilities === 'object') {
      ['str', 'dex', 'con', 'int', 'wis', 'cha'].forEach(function (k) {
        if (payload.abilities[k] !== undefined && payload.abilities[k] !== null) {
          doc.abilities[k] = Math.max(1, Number(payload.abilities[k]) || 10);
        }
      });
    }
    if (payload.racialMods && typeof payload.racialMods === 'object') {
      doc.racialMods = Object.assign({}, doc.racialMods || {}, payload.racialMods);
    }
    if (payload.levelUpMods && typeof payload.levelUpMods === 'object') {
      doc.levelUpMods = Object.assign({}, doc.levelUpMods || {}, payload.levelUpMods);
    }
    if (Array.isArray(payload.templates)) {
      doc.templates = JSON.parse(JSON.stringify(payload.templates));
    }
    if (payload.profile && typeof payload.profile === 'object') {
      const p = payload.profile;
      if (p.name) doc.name = p.name;
      if (p.race) doc.race = p.race;
      if (p.size) doc.size = p.size;
      if (p.baseSpeed !== undefined && Number(p.baseSpeed) > 0) doc.baseSpeed = Number(p.baseSpeed);
      if (p.alignment) doc.alignment = p.alignment;
      if (p.deity !== undefined) doc.deity = p.deity;
      if (p.gender !== undefined) doc.gender = p.gender;
      if (p.age !== undefined && !isNaN(Number(p.age))) doc.age = Number(p.age);
      if (p.height !== undefined) doc.height = p.height;
      if (p.weight !== undefined) doc.weight = p.weight;
      if (Array.isArray(p.specialAbilities)) {
        doc.specialAbilities = JSON.parse(JSON.stringify(p.specialAbilities));
      }
      if (p.clericSpontaneousMode && doc.spellcasting) {
        doc.spellcasting.clericSpontaneousMode = p.clericSpontaneousMode;
      }
    }
    setStoreOutcome(stateObj, {
      status: 'ability_scores_set',
      baseAbilities: Object.assign({}, doc.baseAbilities)
    });
    return doc;
  });

  CharStore.registerReducer('combat/expendAttackCosts', function (doc, action, stateObj) {
    const payload = (action && action.payload) || action || {};
    const strikeManeuvers = Array.isArray(payload.strikeManeuvers) ? payload.strikeManeuvers : [];
    const bladeOfBlood = Boolean(payload.bladeOfBlood);
    let expendedManeuvers = 0;
    let spentBladeSlot = false;

    if (strikeManeuvers.length > 0 && doc.tomeOfBattle && Array.isArray(doc.tomeOfBattle.readiedManeuvers)) {
      strikeManeuvers.forEach(function (strikeName) {
        const low = String(strikeName || '').toLowerCase();
        if (!low) return;
        const m = doc.tomeOfBattle.readiedManeuvers.find(function (rm) {
          return rm && String(rm.name || '').toLowerCase() === low;
        });
        if (m && !m.expended) {
          m.expended = true;
          expendedManeuvers++;
        }
        if (Array.isArray(doc.tacticalRiders)) {
          const mod = doc.tacticalRiders.find(function (am) {
            return am && String(am.name || '').toLowerCase() === low;
          });
          if (mod) mod.active = false;
        }
      });
    }

    if (bladeOfBlood) {
      const slot = doc.spellcasting && Array.isArray(doc.spellcasting.slots) ? doc.spellcasting.slots[1] : null;
      if (slot) {
        slot.used = Math.min(Number(slot.daily) || 8, (Number(slot.used) || 0) + 1);
        spentBladeSlot = true;
      }
      if (Array.isArray(doc.tacticalRiders)) {
        const mod = doc.tacticalRiders.find(function (am) { return am && am.name === 'Blade of Blood'; });
        if (mod) mod.active = false;
      }
    }

    setStoreOutcome(stateObj, { status: 'attack_costs_expended', expendedManeuvers, spentBladeSlot });
    return doc;
  });

  CharStore.registerReducer('inventory/activateDailyChargeItem', function (doc, action, stateObj) {
    const payload = (action && action.payload) || action || {};
    const itemName = String(payload.itemName || '').trim();
    const slotKey = payload.slotKey ? String(payload.slotKey).trim() : null;
    const cost = Math.max(1, Number(payload.cost) || 1);
    const maxDefault = Math.max(1, Number(payload.defaultMax) || 1);
    const unitDefault = String(payload.defaultUnit || 'charges');
    const buffSpec = payload.buff && typeof payload.buff === 'object' ? payload.buff : null;
    const matchBuffByName = payload.matchBuffByName ? String(payload.matchBuffByName).toLowerCase() : null;
    const extendRounds = Boolean(payload.extendRounds);

    let item = null;
    if (slotKey && doc.bodySlots && doc.bodySlots[slotKey]) {
      item = doc.bodySlots[slotKey];
    }
    if (!item && itemName && doc.bodySlots && typeof doc.bodySlots === 'object') {
      const vals = Object.values(doc.bodySlots);
      for (let i = 0; i < vals.length; i++) {
        if (vals[i] && vals[i].name === itemName) { item = vals[i]; break; }
      }
    }
    if (!item && itemName && Array.isArray(doc.gearPool)) {
      item = doc.gearPool.find(function (g) { return g && g.name === itemName; }) || null;
    }
    if (!item) {
      setStoreOutcome(stateObj, { status: 'item_not_found' });
      return doc;
    }

    if (!item.dailyCharges || typeof item.dailyCharges !== 'object') {
      item.dailyCharges = { current: maxDefault, max: maxDefault, unit: unitDefault, recharge: 'long_rest' };
    }
    if (item.dailyCharges.current === undefined) {
      item.dailyCharges.current = Number(item.dailyCharges.max) || maxDefault;
    }
    const cur = Number(item.dailyCharges.current) || 0;
    if (cur < cost) {
      setStoreOutcome(stateObj, { status: 'insufficient_charges', current: cur, max: Number(item.dailyCharges.max) || maxDefault, unit: item.dailyCharges.unit || unitDefault });
      return doc;
    }
    item.dailyCharges.current = Math.max(0, cur - cost);

    if (buffSpec) {
      if (!Array.isArray(doc.buffs)) doc.buffs = [];
      const existing = doc.buffs.find(function (b) {
        if (!b) return false;
        if (matchBuffByName && b.name && b.name.toLowerCase().includes(matchBuffByName)) return true;
        if (buffSpec.id && b.id === buffSpec.id) return true;
        if (buffSpec.source && b.source === buffSpec.source && b.name === buffSpec.name) return true;
        return false;
      });
      if (existing) {
        existing.active = true;
        if (extendRounds) {
          existing.rounds = (Number(existing.rounds) || 0) + (Number(buffSpec.rounds) || 1);
          existing.durationText = `${existing.rounds} Rounds`;
        } else {
          existing.duration = Number(buffSpec.duration) || 1;
          existing.durationText = buffSpec.durationText || '1 Round';
        }
      } else {
        doc.buffs.push(Object.assign({}, buffSpec, { active: true }));
      }
    }

    setStoreOutcome(stateObj, {
      status: 'daily_charge_activated',
      current: item.dailyCharges.current,
      max: Number(item.dailyCharges.max) || maxDefault,
      unit: item.dailyCharges.unit || unitDefault
    });
    return doc;
  });

  CharStore.registerReducer('progression/adjustSkillRank', function (doc, action, stateObj) {
    const payload = (action && action.payload) || action || {};
    if (!doc || !payload || !payload.skillKey) {
      setStoreOutcome(stateObj, { status: 'invalid_payload' });
      return doc;
    }
    if (!Array.isArray(doc.skills)) doc.skills = [];
    const skillKey = String(payload.skillKey).trim();
    const delta = Number(payload.delta) || 0;
    const components = Array.isArray(payload.components) ? payload.components : null;

    const activeLevels = Array.isArray(doc.levelProgression) && doc.levelProgression.length > 0
      ? doc.levelProgression.filter(function (p) { return p && p.active !== false; }).length
      : (Number(doc.level) || 1);
    const charLevel = Math.max(1, activeLevels || Number(doc.level) || 1);
    const maxClassRank = charLevel + 3;
    const maxCrossRank = Math.floor((charLevel + 3) / 2 * 10) / 10;

    let targetSkills = [];
    if (components && components.length > 0) {
      components.forEach(function (compKey) {
        let sk = doc.skills.find(function (s) { return s && (s.key === compKey || s.name === compKey); });
        if (!sk) {
          sk = { key: compKey, name: compKey, ranks: 0, isClass: false };
          doc.skills.push(sk);
        }
        targetSkills.push(sk);
      });
    } else {
      let sk = doc.skills.find(function (s) {
        return s && (s.key === skillKey || s.name === skillKey || String(s.key || '').toLowerCase() === skillKey.toLowerCase());
      });
      if (!sk) {
        sk = { key: skillKey, name: skillKey, ranks: 0, isClass: false };
        doc.skills.push(sk);
      }
      targetSkills.push(sk);
    }

    const currentRanks = Math.max(0, ...targetSkills.map(function (s) { return Number(s.ranks) || 0; }));
    const isClass = targetSkills.some(function (s) { return Boolean(s.isClass); });
    const maxAllowedRank = isClass ? maxClassRank : maxCrossRank;

    if (delta > 0 && currentRanks + delta > maxAllowedRank) {
      setStoreOutcome(stateObj, {
        status: 'max_rank_cap',
        skillKey: skillKey,
        currentRanks: currentRanks,
        maxAllowedRank: maxAllowedRank,
        isClass: isClass
      });
      return doc;
    }

    // D&D 3.5e RAW (PHB p.62): Max rank cap uses whether ANY class had it as a class skill (isClass),
    // while point cost uses whether the MOST RECENTLY TAKEN active level's class has it as a class skill.
    const activeProgRows = Array.isArray(doc.levelProgression)
      ? doc.levelProgression.filter(function (p) { return p && p.active !== false; })
      : [];
    const latestRow = activeProgRows.length > 0 ? activeProgRows[activeProgRows.length - 1] : null;
    let isCurrentClassSkill = isClass;
    if (latestRow && latestRow.className && typeof RuleEngine !== 'undefined' && typeof RuleEngine.getClassDef === 'function') {
      const latestDef = RuleEngine.getClassDef(latestRow.className, doc, { allowLazyLoad: false });
      if (latestDef && Array.isArray(latestDef.classSkills) && latestDef.classSkills.length > 0) {
        const latestClassSet = new Set(latestDef.classSkills.map(function (k) { return String(k || '').toLowerCase().trim(); }));
        isCurrentClassSkill = targetSkills.some(function (s) {
          const k = String(s.key || '').toLowerCase().trim();
          const n = String(s.name || '').toLowerCase().trim();
          return latestClassSet.has(k) || latestClassSet.has(n);
        });
      }
    }

    const newRanks = Math.max(0, currentRanks + delta);
    targetSkills.forEach(function (s) {
      const prevR = Number(s.ranks) || 0;
      const actualDelta = newRanks - prevR;
      s.ranks = newRanks;
      if (s.isClass && !isCurrentClassSkill) {
        if (actualDelta > 0) {
          s.crossClassRanks = Math.min(newRanks, (Number(s.crossClassRanks) || 0) + actualDelta);
        } else if (actualDelta < 0) {
          s.crossClassRanks = Math.max(0, (Number(s.crossClassRanks) || 0) + actualDelta);
        }
      } else if (actualDelta < 0 && Number(s.crossClassRanks) > 0) {
        s.crossClassRanks = Math.max(0, Math.min(newRanks, (Number(s.crossClassRanks) || 0) + actualDelta));
      }
    });

    setStoreOutcome(stateObj, {
      status: 'skill_rank_adjusted',
      skillKey: skillKey,
      previousRanks: currentRanks,
      newRanks: newRanks,
      isClass: isClass,
      maxAllowedRank: maxAllowedRank
    });
    return doc;
  });

  CharStore.registerReducer('progression/toggleSkillClass', function (doc, action, stateObj) {
    const payload = (action && action.payload) || action || {};
    if (!doc || !payload || !payload.skillKey) {
      setStoreOutcome(stateObj, { status: 'invalid_payload' });
      return doc;
    }
    if (!Array.isArray(doc.skills)) doc.skills = [];
    const skillKey = String(payload.skillKey).trim();
    const components = Array.isArray(payload.components) ? payload.components : null;

    let targetSkills = [];
    if (components && components.length > 0) {
      components.forEach(function (compKey) {
        let sk = doc.skills.find(function (s) { return s && (s.key === compKey || s.name === compKey); });
        if (!sk) {
          sk = { key: compKey, name: compKey, ranks: 0, isClass: false };
          doc.skills.push(sk);
        }
        targetSkills.push(sk);
      });
    } else {
      let sk = doc.skills.find(function (s) {
        return s && (s.key === skillKey || s.name === skillKey || String(s.key || '').toLowerCase() === skillKey.toLowerCase());
      });
      if (!sk) {
        sk = { key: skillKey, name: skillKey, ranks: 0, isClass: false };
        doc.skills.push(sk);
      }
      targetSkills.push(sk);
    }

    const anyClass = targetSkills.some(function (s) { return Boolean(s.isClass); });
    const nextState = payload.isClass !== undefined ? Boolean(payload.isClass) : !anyClass;
    targetSkills.forEach(function (s) {
      s.isClass = nextState;
    });

    setStoreOutcome(stateObj, {
      status: 'skill_class_toggled',
      skillKey: skillKey,
      isClass: nextState
    });
    return doc;
  });

  CharStore.registerReducer('progression/addFeat', function (doc, action, stateObj) {
    const payload = (action && action.payload) || action || {};
    if (!doc || !payload) {
      setStoreOutcome(stateObj, { status: 'invalid_payload' });
      return doc;
    }
    if (!Array.isArray(doc.feats)) doc.feats = [];
    if (!Array.isArray(doc.specialAbilities)) doc.specialAbilities = [];
    if (!Array.isArray(doc.levelProgression)) doc.levelProgression = [];

    const lvlIdx = payload.levelIndex !== undefined && payload.levelIndex !== null ? Number(payload.levelIndex) : null;
    const category = payload.category || (payload.featObj && payload.featObj.category) || 'Regular Feat';
    const featName = String(payload.featName || (payload.featObj && payload.featObj.name) || (payload.specialAbilityObj && payload.specialAbilityObj.name) || payload.featString || '').trim();
    const featString = String(payload.featString || featName).trim();
    if (!featName && !featString && !payload.featObj && !payload.specialAbilityObj && !payload.customDbEntry) {
      setStoreOutcome(stateObj, { status: 'invalid_payload' });
      return doc;
    }

    if (lvlIdx !== null && lvlIdx >= 0) {
      if (!doc.levelProgression[lvlIdx]) {
        doc.levelProgression[lvlIdx] = {
          level: lvlIdx + 1,
          className: (doc.classes ? String(doc.classes).split(' ')[0] : 'Fighter'),
          hd: 'd10',
          hpGain: 10,
          feats: [],
          specialAbilities: [],
          active: true
        };
      }
      const row = doc.levelProgression[lvlIdx];
      if (!Array.isArray(row.feats)) row.feats = [];
      if (!Array.isArray(row.specialAbilities)) row.specialAbilities = [];

      if (payload.clearExistingFlawName) {
        const cleanFlaw = String(payload.clearExistingFlawName).toLowerCase().trim();
        row.feats = row.feats.filter(function (fStr) {
          const raw = String(fStr || '').replace(/^[🌟🎖️⚔️⚠️🔮💪🧬✨⚜️\s]+(\[.*?\])?\s*/, '').trim().toLowerCase();
          return raw !== cleanFlaw;
        });
      }

      if (category === 'Special Ability') {
        if (featString && !row.specialAbilities.includes(featString)) {
          row.specialAbilities.push(featString);
        }
      } else if (featString) {
        row.feats.push(featString);
      }
    }

    if (payload.specialAbilityObj && typeof payload.specialAbilityObj === 'object') {
      const sa = JSON.parse(JSON.stringify(payload.specialAbilityObj));
      const saNameLower = String(sa.name || '').toLowerCase().trim();
      const exSaIdx = doc.specialAbilities.findIndex(function (a) {
        return String(typeof a === 'string' ? a : (a && a.name) || '').toLowerCase().trim() === saNameLower;
      });
      if (exSaIdx === -1) {
        doc.specialAbilities.push(sa);
      } else {
        doc.specialAbilities[exSaIdx] = typeof doc.specialAbilities[exSaIdx] === 'object'
          ? Object.assign({}, doc.specialAbilities[exSaIdx], sa)
          : sa;
      }
    }

    if (payload.featObj && typeof payload.featObj === 'object') {
      const fObj = JSON.parse(JSON.stringify(payload.featObj));
      const fNameLower = String(fObj.name || '').toLowerCase().trim();
      const exIdx = doc.feats.findIndex(function (f) {
        return String(typeof f === 'string' ? f : (f && f.name) || '').toLowerCase().trim() === fNameLower;
      });
      if (exIdx === -1) {
        doc.feats.push(fObj);
        if ((payload.isToughness || fNameLower === 'toughness') && doc.hp) {
          if (doc.hp.baseMax === undefined) doc.hp.baseMax = (Number(doc.hp.max) || 44) - (Number(doc.hp.conBonusHp) || 0);
          doc.hp.baseMax = (Number(doc.hp.baseMax) || 0) + 3;
          doc.hp.max = (Number(doc.hp.baseMax) || 0) + (Number(doc.hp.conBonusHp) || 0);
          doc.hp.current = (Number(doc.hp.current) || 0) + 3;
        }
      } else if (typeof doc.feats[exIdx] === 'object') {
        doc.feats[exIdx] = Object.assign({}, doc.feats[exIdx], fObj);
      }
    } else if (featName && category !== 'Special Ability') {
      const cleanNameLower = featName.toLowerCase();
      const exists = doc.feats.some(function (f) {
        return String(typeof f === 'string' ? f : (f && f.name) || '').toLowerCase().trim() === cleanNameLower;
      });
      if (!exists) {
        const entry = {
          name: featName,
          type: category === 'Flaw' ? 'Flaw' : 'Feat',
          category: category
        };
        if (payload.target) entry.target = payload.target;
        doc.feats.push(entry);
      }
    }

    if (payload.customDbEntry && typeof payload.customDbEntry === 'object') {
      if (!Array.isArray(doc.customDb)) doc.customDb = [];
      const entryCopy = JSON.parse(JSON.stringify(payload.customDbEntry));
      const cleanDb = String(entryCopy.name || '').toLowerCase().trim();
      const exDbIdx = doc.customDb.findIndex(function (m) {
        return m && String(m.name || '').toLowerCase().trim() === cleanDb;
      });
      if (exDbIdx >= 0) {
        doc.customDb[exDbIdx] = Object.assign({}, doc.customDb[exDbIdx], entryCopy);
      } else if (!payload.customDbUpdateOnly) {
        doc.customDb.push(entryCopy);
      }
    }

    setStoreOutcome(stateObj, {
      status: 'feat_added',
      featName: featName,
      category: category,
      levelIndex: lvlIdx
    });
    return doc;
  });

  CharStore.registerReducer('progression/removeFeat', function (doc, action, stateObj) {
    const payload = (action && action.payload) || action || {};
    if (!doc || !payload) {
      setStoreOutcome(stateObj, { status: 'invalid_payload' });
      return doc;
    }
    const rawId = String(payload.featId || '').trim();
    const rawTarget = String(payload.featName || payload.featString || '').trim();
    const cleanTarget = rawTarget
      .replace(/^[🌟🎖️⚔️⚠️🔮💪🧬✨⚜️\s]+(\[.*?\])?\s*/i, '')
      .replace(/^Homebrew:\s*/i, '')
      .replace(/^Flaw:\s*/i, '')
      .trim()
      .toLowerCase();
    if (!cleanTarget && !rawId) {
      setStoreOutcome(stateObj, { status: 'invalid_payload' });
      return doc;
    }

    const lvlIdx = payload.levelIndex !== undefined && payload.levelIndex !== null ? Number(payload.levelIndex) : null;
    const matchesFeatEntry = function (entry) {
      if (rawId && entry && typeof entry === 'object' && entry.id && String(entry.id).trim() === rawId) return true;
      if (rawId && typeof entry === 'string' && entry.trim() === rawId) return true;
      if (!cleanTarget) return false;
      const s = typeof entry === 'string' ? entry : (entry && entry.name) || '';
      const cleaned = String(s || '')
        .replace(/^[🌟🎖️⚔️⚠️🔮💪🧬✨⚜️\s]+(\[.*?\])?\s*/i, '')
        .replace(/^Homebrew:\s*/i, '')
        .replace(/^Flaw:\s*/i, '')
        .trim()
        .toLowerCase();
      return cleaned === cleanTarget || String(s || '').trim().toLowerCase() === rawTarget.toLowerCase();
    };
    const matchesFeatStr = matchesFeatEntry;

    if (Array.isArray(doc.levelProgression)) {
      if (lvlIdx !== null && lvlIdx >= 0 && doc.levelProgression[lvlIdx]) {
        const row = doc.levelProgression[lvlIdx];
        if (Array.isArray(row.feats)) {
          row.feats = row.feats.filter(function (f) { return !matchesFeatStr(f); });
        }
        if (Array.isArray(row.specialAbilities)) {
          row.specialAbilities = row.specialAbilities.filter(function (a) { return !matchesFeatStr(a); });
        }
      } else {
        doc.levelProgression.forEach(function (row) {
          if (!row) return;
          if (Array.isArray(row.feats)) {
            row.feats = row.feats.filter(function (f) { return !matchesFeatStr(f); });
          }
          if (Array.isArray(row.specialAbilities)) {
            row.specialAbilities = row.specialAbilities.filter(function (a) { return !matchesFeatStr(a); });
          }
        });
      }
    }

    const stillInProg = Array.isArray(doc.levelProgression) && doc.levelProgression.some(function (row) {
      if (!row || row.active === false) return false;
      const inF = Array.isArray(row.feats) && row.feats.some(matchesFeatStr);
      const inA = Array.isArray(row.specialAbilities) && row.specialAbilities.some(matchesFeatStr);
      return inF || inA;
    });

    if (!stillInProg) {
      if (Array.isArray(doc.feats)) {
        doc.feats = doc.feats.filter(function (f) {
          return !matchesFeatEntry(f);
        });
      }
      if (payload.isAbility && Array.isArray(doc.specialAbilities)) {
        doc.specialAbilities = doc.specialAbilities.filter(function (a) {
          const n = typeof a === 'string' ? a : (a && a.name) || '';
          return !matchesFeatStr(n) && !matchesFeatStr(n.replace(/\s*\(Invocation\)$/i, ''));
        });
      }
    }

    setStoreOutcome(stateObj, {
      status: 'feat_removed',
      featName: rawTarget,
      levelIndex: lvlIdx
    });
    return doc;
  });

  CharStore.registerReducer('progression/updateLevelRow', function (doc, action, stateObj) {
    const payload = (action && action.payload) || action || {};
    if (!doc || !payload) {
      setStoreOutcome(stateObj, { status: 'invalid_payload' });
      return doc;
    }
    if (!Array.isArray(doc.levelProgression)) doc.levelProgression = [];
    const prog = doc.levelProgression;
    const mode = String(payload.mode || '').trim();
    const idx = payload.levelIndex !== undefined && payload.levelIndex !== null ? Number(payload.levelIndex) : -1;
    const applyRowHpDelta = function (delta, preserveCurrent) {
      if (!delta || !Number.isFinite(delta)) return;
      if (!doc.hp) doc.hp = { current: 10, max: 10, temp: 0, nonlethal: 0 };
      if (doc.hp.baseMax === undefined || doc.hp.baseMax === null) {
        doc.hp.baseMax = Math.max(1, (Number(doc.hp.max) || 0) - (Number(doc.hp.conBonusHp) || 0));
      }
      doc.hp.baseMax = Math.max(1, (Number(doc.hp.baseMax) || 0) + delta);
      doc.hp.max = Math.max(1, doc.hp.baseMax + (Number(doc.hp.conBonusHp) || 0));
      const curBefore = Number(doc.hp.current);
      if (preserveCurrent) {
        if (Number.isFinite(curBefore)) {
          doc.hp.current = curBefore;
        }
      } else if (Number.isFinite(curBefore) && curBefore > doc.hp.max) {
        doc.hp.current = doc.hp.max;
      }
    };

    if (mode === 'add') {
      const nextLvl = prog.length + 1;
      const rowData = payload.row ? JSON.parse(JSON.stringify(payload.row)) : {
        level: nextLvl,
        active: payload.active !== undefined ? Boolean(payload.active) : false,
        className: payload.className || (prog.length > 0 ? prog[prog.length - 1].className : 'Fighter'),
        hd: payload.hd || 'd10',
        hpGain: Number(payload.hpGain) || 10,
        bab: Number(payload.bab) || 1,
        fort: Number(payload.fort) || 0,
        ref: Number(payload.ref) || 0,
        will: Number(payload.will) || 0,
        skillPts: Number(payload.skillPts) || 4,
        feats: Array.isArray(payload.feats) ? [...payload.feats] : [],
        specialAbilities: Array.isArray(payload.specialAbilities) ? [...payload.specialAbilities] : [],
        statIncreased: payload.statIncreased || null,
        notes: payload.notes || ''
      };
      rowData.level = nextLvl;
      if (rowData.className && typeof RuleEngine !== 'undefined' && typeof RuleEngine.getClassLevelCapStatus === 'function') {
        const cap = RuleEngine.getClassLevelCapStatus(rowData.className, prog, { character: doc });
        if (cap && cap.atCap) {
          setStoreOutcome(stateObj, {
            status: 'class_max_level_reached',
            className: rowData.className,
            maxLevel: cap.maxLevel,
            taken: cap.taken
          });
          return doc;
        }
      }
      prog.push(rowData);
      if (rowData.active !== false) {
        applyRowHpDelta(Math.max(0, Number(rowData.hpGain) || 0), true);
      }
      const activeRows = prog.filter(r => r && r.active !== false);
      if (activeRows.length > 0) {
        doc.level = activeRows.length;
        const clsCounts = new Map();
        activeRows.forEach(r => {
          const cn = String(r.className || 'Adventurer').trim();
          clsCounts.set(cn, (clsCounts.get(cn) || 0) + 1);
        });
        doc.classes = Array.from(clsCounts.entries()).map(([k, v]) => `${k} ${v}`).join(' / ');
      }
      setStoreOutcome(stateObj, { status: 'level_row_added', level: nextLvl, row: rowData });
      return doc;
    }

    if (idx < 0 || idx >= prog.length) {
      setStoreOutcome(stateObj, { status: 'not_found', levelIndex: idx });
      return doc;
    }
    const row = prog[idx];

    if (mode === 'remove' || mode === 'delete') {
      if (prog.length <= 1) {
        setStoreOutcome(stateObj, { status: 'min_level_reached' });
        return doc;
      }
      const statToRevert = extractLevelStatIncreaseKey(row);
      if (statToRevert && row.active !== false && doc.baseAbilities && doc.baseAbilities[statToRevert] !== undefined) {
        doc.baseAbilities[statToRevert] = Math.max(1, Number(doc.baseAbilities[statToRevert]) - 1);
      }
      if (row.active !== false) {
        applyRowHpDelta(-Math.max(0, Number(row.hpGain) || 0), false);
      }
      prog.splice(idx, 1);
      prog.forEach(function (p, i) { p.level = i + 1; });
      setStoreOutcome(stateObj, { status: 'level_row_removed', levelIndex: idx });
      return doc;
    }

    if (mode === 'toggleActive') {
      if (idx === 0 && row.active !== false) {
        setStoreOutcome(stateObj, { status: 'level_1_locked' });
        return doc;
      }
      if (row.active === false) {
        for (let i = 0; i < idx; i++) {
          if (prog[i].active === false) {
            setStoreOutcome(stateObj, { status: 'sequential_activation_required', blockingLevel: i + 1 });
            return doc;
          }
        }
        row.active = true;
        applyRowHpDelta(Math.max(0, Number(row.hpGain) || 0), true);
        const statKey = extractLevelStatIncreaseKey(row);
        if (statKey && doc.baseAbilities && doc.baseAbilities[statKey] !== undefined) {
          doc.baseAbilities[statKey] = Number(doc.baseAbilities[statKey]) + 1;
        }
      } else {
        for (let i = idx + 1; i < prog.length; i++) {
          if (prog[i].active !== false) {
            setStoreOutcome(stateObj, { status: 'sequential_deactivation_required', blockingLevel: i + 1 });
            return doc;
          }
        }
        row.active = false;
        applyRowHpDelta(-Math.max(0, Number(row.hpGain) || 0), false);
        const statKey = extractLevelStatIncreaseKey(row);
        if (statKey && doc.baseAbilities && doc.baseAbilities[statKey] !== undefined) {
          doc.baseAbilities[statKey] = Math.max(1, Number(doc.baseAbilities[statKey]) - 1);
        }
      }
      setStoreOutcome(stateObj, { status: 'level_active_toggled', levelIndex: idx, active: row.active });
      return doc;
    }

    if (mode === 'setHp' || mode === 'hp') {
      const oldHp = Number(row.hpGain) || 0;
      const newHp = Math.max(1, Number(payload.hpGain ?? payload.hp) || 1);
      const hpDiff = newHp - oldHp;
      row.hpGain = newHp;
      row.hpPending = false;
      if (row.active !== false && doc.hp) {
        if (doc.hp.baseMax === undefined) doc.hp.baseMax = (Number(doc.hp.max) || 44) - (Number(doc.hp.conBonusHp) || 0);
        doc.hp.baseMax = Math.max(1, (Number(doc.hp.baseMax) || 1) + hpDiff);
        doc.hp.max = Math.max(1, (Number(doc.hp.baseMax) || 1) + (Number(doc.hp.conBonusHp) || 0));
        doc.hp.current = Math.min(doc.hp.max, Math.max(1, (Number(doc.hp.current) || 1) + hpDiff));
      }
      setStoreOutcome(stateObj, { status: 'level_hp_updated', levelIndex: idx, hpGain: newHp });
      return doc;
    }

    if (mode === 'setStatIncrease' || mode === 'stat') {
      const oldStat = extractLevelStatIncreaseKey(row);
      const rawStatVal = payload.statKey !== undefined ? payload.statKey : payload.statIncreased;
      const newStatKey = rawStatVal ? String(rawStatVal).toLowerCase().trim() : null;
      if (oldStat !== newStatKey) {
        if (!doc.baseAbilities || typeof doc.baseAbilities !== 'object') {
          doc.baseAbilities = Object.assign({ str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }, doc.abilities || {});
        }
        if (row.active !== false) {
          if (oldStat && doc.baseAbilities[oldStat] !== undefined) {
            doc.baseAbilities[oldStat] = Math.max(1, Number(doc.baseAbilities[oldStat]) - 1);
          }
          if (newStatKey && doc.baseAbilities[newStatKey] !== undefined) {
            doc.baseAbilities[newStatKey] = Number(doc.baseAbilities[newStatKey]) + 1;
          }
        }
        row.statIncreased = newStatKey;
        if (!Array.isArray(row.feats)) row.feats = [];
        row.feats = row.feats.filter(function (f) {
          const str = String(f).toLowerCase();
          return !str.includes('+1 stat') && !str.includes('stat:');
        });
        if (newStatKey) {
          const label = payload.statLabel || newStatKey.toUpperCase();
          row.feats.push('+1 Stat: ' + label);
        }
      }
      setStoreOutcome(stateObj, { status: 'level_stat_updated', levelIndex: idx, statKey: newStatKey });
      return doc;
    }

    if (mode === 'setClass' || mode === 'editClass') {
      if (payload.className && typeof RuleEngine !== 'undefined' && typeof RuleEngine.getClassLevelCapStatus === 'function') {
        const cap = RuleEngine.getClassLevelCapStatus(payload.className, prog, { character: doc, excludeIndex: idx });
        if (cap && cap.atCap) {
          setStoreOutcome(stateObj, {
            status: 'class_max_level_reached',
            className: payload.className,
            maxLevel: cap.maxLevel,
            taken: cap.taken
          });
          return doc;
        }
      }
      const oldHp = Number(row.hpGain) || 0;
      const newHp = payload.hpGain !== undefined ? Math.max(1, Number(payload.hpGain) || 1) : oldHp;
      const hpDiff = newHp - oldHp;
      if (payload.className) row.className = payload.className;
      if (payload.hd) row.hd = payload.hd;
      row.hpGain = newHp;
      if (payload.skillPts !== undefined) row.skillPts = Number(payload.skillPts) || 4;
      if (payload.bab !== undefined) row.bab = Number(payload.bab) || 0;
      if (payload.fort !== undefined) row.fort = Number(payload.fort) || 0;
      if (payload.ref !== undefined) row.ref = Number(payload.ref) || 0;
      if (payload.will !== undefined) row.will = Number(payload.will) || 0;
      if (Array.isArray(payload.specialAbilities)) {
        row.specialAbilities = [...payload.specialAbilities];
      }
      if (payload.notes !== undefined) {
        row.notes = payload.notes;
      }
      if (row.active !== false && doc.hp && hpDiff !== 0) {
        if (doc.hp.baseMax === undefined) doc.hp.baseMax = (Number(doc.hp.max) || 44) - (Number(doc.hp.conBonusHp) || 0);
        doc.hp.baseMax = Math.max(1, (Number(doc.hp.baseMax) || 1) + hpDiff);
        doc.hp.max = Math.max(1, (Number(doc.hp.baseMax) || 1) + (Number(doc.hp.conBonusHp) || 0));
        doc.hp.current = Math.min(doc.hp.max, Math.max(1, (Number(doc.hp.current) || 1) + hpDiff));
      }
      if (payload.statKey !== undefined) {
        const oldStat = extractLevelStatIncreaseKey(row);
        const newStatKey = payload.statKey ? String(payload.statKey).toLowerCase().trim() : null;
        if (oldStat !== newStatKey) {
          if (!doc.baseAbilities || typeof doc.baseAbilities !== 'object') {
            doc.baseAbilities = Object.assign({ str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }, doc.abilities || {});
          }
          if (row.active !== false) {
            if (oldStat && doc.baseAbilities[oldStat] !== undefined) {
              doc.baseAbilities[oldStat] = Math.max(1, Number(doc.baseAbilities[oldStat]) - 1);
            }
            if (newStatKey && doc.baseAbilities[newStatKey] !== undefined) {
              doc.baseAbilities[newStatKey] = Number(doc.baseAbilities[newStatKey]) + 1;
            }
          }
          row.statIncreased = newStatKey;
          if (!Array.isArray(row.feats)) row.feats = [];
          row.feats = row.feats.filter(function (f) {
            const str = String(f).toLowerCase();
            return !str.includes('+1 stat') && !str.includes('stat:');
          });
          if (newStatKey) {
            const label = payload.statLabel || newStatKey.toUpperCase();
            row.feats.push('+1 Stat: ' + label);
          }
        }
      }
      setStoreOutcome(stateObj, { status: 'level_class_updated', levelIndex: idx, className: row.className });
      return doc;
    }

    setStoreOutcome(stateObj, { status: 'invalid_payload', mode: mode });
    return doc;
  });

  CharStore.registerReducer('hud/adjustHp', function (doc, action, stateObj) {
    const payload = (action && action.payload) || action || {};
    if (!doc || !payload) {
      setStoreOutcome(stateObj, { status: 'invalid_payload' });
      return doc;
    }
    if (!doc.hp || typeof doc.hp !== 'object') {
      doc.hp = { current: 10, max: 10, temp: 0 };
    }
    const mode = String(payload.mode || 'damage').trim();
    const amt = Math.max(0, Number(payload.amount) || 0);
    const prevCurrent = Number(doc.hp.current) || 0;
    const prevTemp = Math.max(0, Number(doc.hp.temp) || 0);
    const maxHp = Math.max(1, Number(doc.hp.max) || 1);
    let absorbedTemp = 0;

    if (mode === 'damage') {
      let dmgLeft = amt;
      if (prevTemp > 0 && dmgLeft > 0) {
        absorbedTemp = Math.min(prevTemp, dmgLeft);
        doc.hp.temp = prevTemp - absorbedTemp;
        dmgLeft -= absorbedTemp;
      }
      if (dmgLeft > 0) {
        doc.hp.current = Math.max(-10, prevCurrent - dmgLeft);
      }
    } else if (mode === 'heal') {
      const healCap = getEffectiveHealCapGlobal(doc, maxHp);
      doc.hp.current = prevCurrent < healCap ? Math.min(healCap, prevCurrent + amt) : prevCurrent;
    } else if (mode === 'temp') {
      if (payload.additive) {
        doc.hp.temp = prevTemp + amt;
      } else {
        doc.hp.temp = Math.max(prevTemp, amt);
      }
    } else if (mode === 'clearTemp') {
      doc.hp.temp = 0;
    } else if (mode === 'setCurrent') {
      doc.hp.current = Number(payload.amount) || 0;
    } else if (mode === 'setMax') {
      const nextMax = Math.max(1, Number(payload.amount) || 1);
      doc.hp.max = nextMax;
      doc.hp.baseMax = nextMax - (Number(doc.hp.conBonusHp) || 0);
    } else {
      setStoreOutcome(stateObj, { status: 'invalid_payload', mode: mode });
      return doc;
    }

    doc.hp._lastPlayerChangeTs = Date.now();
    setStoreOutcome(stateObj, {
      status: 'hp_adjusted',
      mode: mode,
      amount: amt,
      absorbedTemp: absorbedTemp,
      tempAbsorbed: absorbedTemp,
      hpLost: Math.max(0, prevCurrent - doc.hp.current),
      previousHp: prevCurrent,
      previousTemp: prevTemp,
      currentHp: doc.hp.current,
      maxHp: doc.hp.max,
      tempHp: doc.hp.temp,
      source: payload.source || ''
    });
    return doc;
  });

  CharStore.registerReducer('hud/shortRest', function (doc, action, stateObj) {
    const payload = (action && action.payload) || action || {};
    if (!doc) {
      setStoreOutcome(stateObj, { status: 'invalid_payload' });
      return doc;
    }
    const minutes = Math.max(1, Number(payload.minutes) || 5);
    const charLvl = Math.max(1, (Array.isArray(doc.levelProgression) ? doc.levelProgression.filter(function (r) { return r && r.active !== false; }).length : 0) || Number(doc.level) || 1);

    // 1. Tome of Battle Maneuvers recovery & auto-fill
    let refreshedManeuvers = 0;
    let reReadiedCount = 0;
    if (!doc.tomeOfBattle || typeof doc.tomeOfBattle !== 'object') doc.tomeOfBattle = {};
    if (!Array.isArray(doc.tomeOfBattle.readiedManeuvers)) doc.tomeOfBattle.readiedManeuvers = [];
    if (!Array.isArray(doc.tomeOfBattle.maneuversKnown) && doc.tomeOfBattle.readiedManeuvers.length > 0) {
      doc.tomeOfBattle.maneuversKnown = doc.tomeOfBattle.readiedManeuvers.map(function (m) { return Object.assign({}, m); });
    }
    doc.tomeOfBattle.readiedManeuvers.forEach(function (m) {
      if (m && m.expended) {
        m.expended = false;
        refreshedManeuvers++;
      }
    });
    const maxReadied = Number(doc.tomeOfBattle.maxReadied) || (typeof root !== 'undefined' && typeof root.getInitiatorInfo === 'function' ? (root.getInitiatorInfo().maxReadied || 3) : 3);
    if (doc.tomeOfBattle.readiedManeuvers.length < maxReadied && Array.isArray(doc.tomeOfBattle.maneuversKnown)) {
      const readiedNames = doc.tomeOfBattle.readiedManeuvers.map(function (m) { return String((m && m.name) || '').toLowerCase().trim(); });
      for (let i = 0; i < doc.tomeOfBattle.maneuversKnown.length; i++) {
        if (doc.tomeOfBattle.readiedManeuvers.length >= maxReadied) break;
        const known = doc.tomeOfBattle.maneuversKnown[i];
        if (!known) continue;
        const kName = String(known.name || '').toLowerCase().trim();
        if (kName && !readiedNames.includes(kName)) {
          doc.tomeOfBattle.readiedManeuvers.push(Object.assign({}, known, { expended: false }));
          readiedNames.push(kName);
          reReadiedCount++;
        }
      }
    }
    if (doc.activeModes && typeof doc.activeModes === 'object') {
      const weaponKeys = new Set();
      (Array.isArray(doc.weapons) ? doc.weapons : []).forEach(function (w) {
        if (!w) return;
        if (w.id) weaponKeys.add(String(w.id));
        if (w.baseItemId) weaponKeys.add(String(w.baseItemId));
        if (w.name) weaponKeys.add(String(w.name));
      });
      if (doc.bodySlots && typeof doc.bodySlots === 'object') {
        ['mainHand', 'offHand'].forEach(function (sk) {
          const sl = doc.bodySlots[sk];
          if (!sl) return;
          if (sl.id) weaponKeys.add(String(sl.id));
          if (sl.baseItemId) weaponKeys.add(String(sl.baseItemId));
          if (sl.name) weaponKeys.add(String(sl.name));
        });
      }
      Object.keys(doc.activeModes).forEach(function (entryKey) {
        if (entryKey.startsWith('wpn-') || weaponKeys.has(entryKey)) return;
        delete doc.activeModes[entryKey];
      });
    }
    if (Array.isArray(doc.tacticalRiders)) {
      doc.tacticalRiders.forEach(function (mod) {
        if (!mod || !mod.active) return;
        if (mod.source === 'Maneuver') {
          mod.active = false;
        } else if (mod.modeEntryId && (!doc.activeModes || !doc.activeModes[mod.modeEntryId])) {
          mod.active = false;
        }
      });
    }

    // 2. Encounter round, cooldowns & action economy reset (preserve prevRound for E6 timer rebasing)
    const prevRoundBeforeShortRest = Number(doc.tactical?.round || doc.encounterRound) || 1;
    doc.encounterRound = 1;
    if (!doc.tactical || typeof doc.tactical !== 'object') doc.tactical = {};
    doc.tactical.round = 1;
    if (!payload || payload.resetRecharge !== false) {
      doc.tactical.abilityCooldowns = {};
      doc.specialAttackCooldowns = {};
    }
    resetPowerUsesOnDoc(doc, ['perEncounter']);
    doc.actionEconomy = { standard: true, move: true, swift: true, immediate: true };
    doc.tactical.spentActions = { standard: false, move: false, swift: false, immediate: false, fullRound: false };

    // 3. Expire or decrement combat / round-based / minute-based buffs
    let expiredBuffs = 0;
    const expiredBuffNames = [];
    const restRounds = minutes * 10;
    if (Array.isArray(doc.buffs)) {
      doc.buffs.forEach(function (b) {
        if (!b || !b.active) return;
        const bIdLower = String(b.id || '').toLowerCase();
        const bNameLower = String(b.name || '').toLowerCase();
        if (
          bIdLower === 'debuff_exhausted' || bIdLower === 'debuff_fatigued' ||
          bIdLower === 'debuff_sickened' || bIdLower === 'debuff_shaken' ||
          bNameLower === 'exhausted' || bNameLower === 'fatigued'
        ) {
          return;
        }

        const durRaw = String(b.durationText || b.duration || '').trim();
        const durLower = durRaw.toLowerCase();
        const isPermanent = Boolean(b.permanent) || durLower.includes('permanent') || durLower.includes('condition');
        const is24h = durLower.includes('24 hour') || durLower.includes('24 hr');
        if (isPermanent || is24h) return;

        if (!b.initialDuration && durRaw) b.initialDuration = durRaw;
        if ((b.initialRounds === undefined || b.initialRounds === null) && b.rounds !== null && b.rounds !== undefined) {
          b.initialRounds = Number(b.rounds);
        }

        const bCl = Math.max(1, Number(b.casterLevel || b.cl || charLvl) || 1);
        let shouldExpire = false;

        if (b.durationType === 'rounds') {
          shouldExpire = true;
        } else if (b.rounds !== null && b.rounds !== undefined && Number(b.rounds) > 0) {
          const remRds = Number(b.rounds) - restRounds;
          if (remRds <= 0) {
            shouldExpire = true;
          } else {
            b.rounds = remRds;
            if (/\b(?:min|mins|minute|minutes)\b/i.test(durLower)) {
              const remMins = Math.max(1, Math.ceil(remRds / 10));
              b.duration = remMins + ' min';
              b.durationText = remMins + ' min';
            }
          }
        } else if (Number(b.durationRounds) > 0 && Number(b.durationRounds) <= restRounds) {
          shouldExpire = true;
        } else {
          let parsedMins = null;
          let parsedRounds = null;

          if (/\b1\s*round\/level/i.test(durLower)) {
            parsedRounds = bCl;
          } else {
            const rdMatch = durLower.match(/(\d+)\s*(?:rd|rds|round|rounds)\b/i);
            if (rdMatch) parsedRounds = parseInt(rdMatch[1], 10);
          }

          if (parsedRounds !== null) {
            if (parsedRounds <= restRounds) {
              shouldExpire = true;
            } else {
              const remRds = parsedRounds - restRounds;
              b.rounds = remRds;
              b.duration = remRds + ' rounds';
              b.durationText = remRds + ' rounds';
            }
          } else {
            if (/10\s*min\.?\/level/i.test(durLower)) {
              parsedMins = bCl * 10;
            } else if (/\b1\s*min\.?\/level/i.test(durLower)) {
              parsedMins = bCl;
            } else if (/\b1\s*(?:hr|hour)\.?\/level/i.test(durLower)) {
              parsedMins = bCl * 60;
            } else {
              const minMatch = durLower.match(/(\d+)\s*(?:min|mins|minute|minutes)\b/i);
              if (minMatch) {
                parsedMins = parseInt(minMatch[1], 10);
              } else {
                const hrMatch = durLower.match(/(\d+)\s*(?:hr|hrs|hour|hours)\b/i);
                if (hrMatch) parsedMins = parseInt(hrMatch[1], 10) * 60;
              }
            }

            if (parsedMins !== null && parsedMins > 0) {
              if (parsedMins <= minutes) {
                shouldExpire = true;
              } else {
                const remMins = parsedMins - minutes;
                if (remMins >= 60 && remMins % 60 === 0 && /\b(?:hr|hrs|hour|hours)\b/i.test(durLower)) {
                  const remHrs = remMins / 60;
                  b.duration = remHrs + ' hr';
                  b.durationText = remHrs + ' hr';
                } else {
                  b.duration = remMins + ' min';
                  b.durationText = remMins + ' min';
                  if (remMins <= 15) b.rounds = remMins * 10;
                }
              }
            }
          }
        }

        if (shouldExpire) {
          b.active = false;
          if (typeof b.durationLeft === 'number') b.durationLeft = 0;
          expiredBuffs++;
          if (b.name) expiredBuffNames.push(b.name);
          if (b.initialDuration) {
            b.duration = b.initialDuration;
            b.durationText = b.initialDuration;
          }
          if (b.initialRounds !== undefined && b.initialRounds !== null) {
            b.rounds = b.initialRounds;
          }
          const tempHp = (typeof root !== 'undefined' && typeof root.getBuffGrantedTempHp === 'function')
            ? root.getBuffGrantedTempHp(b)
            : (Number(b.grantedTempHp) || 0);
          if (tempHp > 0 && doc.hp) {
            doc.hp.temp = Math.max(0, (Number(doc.hp.temp) || 0) - tempHp);
            b._tempHpSynced = false;
            doc.hp._lastPlayerChangeTs = Date.now();
          }
        }
      });
    }

    // 3b. Sprint E6: Advance combat timers & Spell Matrix by restRounds (rebased against prevRoundBeforeShortRest)
    const e6ShortRestRes = advanceGameTimeOnDoc(doc, restRounds, { mode: 'shortRest', prevRound: prevRoundBeforeShortRest });

    // 4. Nonlethal and Condition healing for 1 Hour rest (60 min)
    let nonlethalHealed = 0;
    let downgradedExhausted = false;
    let fatigueCleared = false;
    if (minutes >= 60) {
      if (!doc.hp || typeof doc.hp !== 'object') {
        const maxH = (charLvl * 10) || 10;
        doc.hp = { current: maxH, max: maxH, temp: 0, nonlethal: 0 };
      }
      const currentNonlethal = Number(doc.hp.nonlethal) || 0;
      if (currentNonlethal > 0) {
        nonlethalHealed = Math.min(currentNonlethal, charLvl);
        doc.hp.nonlethal = currentNonlethal - nonlethalHealed;
        doc.hp._lastPlayerChangeTs = Math.max(Date.now(), (Number(doc.hp._lastDmUpdateTs) || 0) + 100);
      }

      if (Array.isArray(doc.buffs)) {
        const exhaustedBuff = doc.buffs.find(function (b) {
          return b && b.active && (b.id === 'debuff_exhausted' || String(b.name || '').toLowerCase().includes('exhausted'));
        });
        if (exhaustedBuff) {
          downgradedExhausted = true;
          const fatiguedBuff = doc.buffs.find(function (b) {
            return b && b !== exhaustedBuff && (b.id === 'debuff_fatigued' || String(b.name || '').toLowerCase().includes('fatigued'));
          });
          if (fatiguedBuff) {
            exhaustedBuff.active = false;
            fatiguedBuff.active = true;
          } else {
            exhaustedBuff.id = 'debuff_fatigued';
            exhaustedBuff.schemaVersion = 3;
            exhaustedBuff.name = 'Fatigued (-2 STR/DEX)';
            exhaustedBuff.strBonus = -2;
            exhaustedBuff.dexBonus = -2;
            exhaustedBuff.speedBonus = 0;
            exhaustedBuff.effects = [
              { type: 'stat', targets: ['ability.str', 'ability.dex'], mode: 'flat', value: -2, btype: 'Penalty' }
            ];
            exhaustedBuff.ruleFlags = { fatigued: true };
            exhaustedBuff.active = true;
          }
        } else {
          const fatiguedBuff = doc.buffs.find(function (b) {
            return b && b.active && (b.id === 'debuff_fatigued' || String(b.name || '').toLowerCase().includes('fatigued'));
          });
          if (fatiguedBuff && payload.clearFatigueOnHour) {
            fatiguedBuff.active = false;
            fatigueCleared = true;
          }
        }
      }
    }

    doc.lastModified = new Date().toISOString();
    setStoreOutcome(stateObj, {
      status: 'short_rest_complete',
      minutes: minutes,
      refreshedManeuvers: refreshedManeuvers,
      reReadiedCount: reReadiedCount,
      expiredBuffs: expiredBuffs,
      expiredBuffNames: expiredBuffNames,
      nonlethalHealed: nonlethalHealed,
      fatigueCleared: fatigueCleared,
      downgradedExhausted: downgradedExhausted,
      e6Notes: e6ShortRestRes.notes || [],
      e6TimerTriggers: e6ShortRestRes.timerTriggers || []
    });
    return doc;
  });

  CharStore.registerReducer('hud/longRest', function (doc, action, stateObj) {
    const payload = (action && action.payload) || action || {};
    if (!doc) {
      setStoreOutcome(stateObj, { status: 'invalid_payload' });
      return doc;
    }
    const opts = payload || {};
    const isFullHeal = opts.isFullHeal !== undefined ? Boolean(opts.isFullHeal) : (opts.healHp !== false);
    const charLvl = Math.max(1, (Array.isArray(doc.levelProgression) ? doc.levelProgression.filter(function (r) { return r && r.active !== false; }).length : 0) || Number(doc.level) || 1);
    const maxHp = Number(doc.hp && doc.hp.max) || (charLvl * 10) || 10;
    if (!doc.hp || typeof doc.hp !== 'object') {
      doc.hp = { current: maxHp, max: maxHp, temp: 0, nonlethal: 0 };
    }
    // Sprint E6: Close active Spell Matrix (unlocking backlash damage) & advance contingency days BEFORE Long Rest HP healing
    const e6LongRestRes = advanceGameTimeOnDoc(doc, 4800, { mode: 'longRest' });

    const prevHp = Number(doc.hp.current) || 0;
    let hpGain = 0;

    if (opts.healHp !== false) {
      if (isFullHeal) {
        hpGain = Math.max(0, maxHp - prevHp);
        doc.hp.current = maxHp;
      } else {
        // D&D 3.5e RAW PHB p.146: 1 HP per character level per 8 hours of natural rest
        const healCap = getEffectiveHealCapGlobal(doc, maxHp);
        hpGain = Math.max(0, Math.min(healCap - prevHp, charLvl));
        doc.hp.current = prevHp < healCap ? Math.min(healCap, prevHp + charLvl) : prevHp;
      }
      doc.hp.temp = 0;
      doc.hp.nonlethal = 0;
      doc.hp._lastPlayerChangeTs = Math.max(Date.now(), (Number(doc.hp._lastDmUpdateTs) || 0) + 100);
    }

    // Encounter round, cooldowns & action economy reset
    doc.encounterRound = 1;
    if (!doc.tactical || typeof doc.tactical !== 'object') doc.tactical = {};
    if (opts.clearRoundBuffs !== false) {
      doc.tactical.combatExpertise = 0;
      doc.tactical.fightingDefensively = false;
      doc.tactical.totalDefense = false;
      doc.tactical.shieldBlockActive = false;
      doc.tactical.abilityCooldowns = {};
      doc.tactical.round = 1;
    }
    doc.specialAttackCooldowns = {};
    const longRestUsageModes = (typeof RuleEngine !== 'undefined' && RuleEngine.rulesets?.dnd35 && typeof RuleEngine.rulesets.dnd35.getUsageModesResetOn === 'function')
      ? RuleEngine.rulesets.dnd35.getUsageModesResetOn('longRest')
      : ['perDay', 'perEncounter', 'perHour'];
    resetPowerUsesOnDoc(doc, longRestUsageModes);
    doc.actionEconomy = { standard: true, move: true, swift: true, immediate: true };
    doc.tactical.spentActions = { standard: false, move: false, swift: false, immediate: false, fullRound: false };

    // Spell slots & prepared/divine cast flags reset (also clears temporary bonus slots until rest)
    let refreshedSpells = 0;
    const clearTempSlotBonus = (s, isDiv) => {
      const tb = Number(s && s.tempBonus) || 0;
      if (tb > 0) {
        s.daily = Math.max(0, (Number(s.daily) || 0) - tb);
        if (isDiv && s.regularDaily !== undefined) {
          s.regularDaily = Math.max(0, Number(s.regularDaily) - tb);
        }
        delete s.tempBonus;
      }
    };
    if (opts.restoreSlots !== false && doc.spellcasting) {
      if (Array.isArray(doc.spellcasting.slots)) {
        doc.spellcasting.slots.forEach(function (s) {
          if (s) {
            if (Number(s.used) > 0) refreshedSpells += Number(s.used);
            s.used = 0;
            clearTempSlotBonus(s, false);
          }
        });
      }
      if (Array.isArray(doc.spellcasting.preparedSlots)) {
        doc.spellcasting.preparedSlots.forEach(function (s) {
          if (s) {
            if (Number(s.used) > 0) refreshedSpells += Number(s.used);
            s.used = 0;
            clearTempSlotBonus(s, false);
          }
        });
      }
      if (Array.isArray(doc.spellcasting.divineSlots)) {
        doc.spellcasting.divineSlots.forEach(function (s) {
          if (s) {
            if (Number(s.used) > 0) refreshedSpells += Number(s.used);
            if (Number(s.domainUsed) > 0) refreshedSpells += Number(s.domainUsed);
            s.used = 0;
            s.domainUsed = 0;
            clearTempSlotBonus(s, true);
          }
        });
      }
      if (Array.isArray(doc.spellcasting.preparedSpells)) {
        doc.spellcasting.preparedSpells.forEach(function (sp) {
          if (sp) {
            sp.isCast = false;
            sp.cast = false;
            delete sp.convertedTo;
            delete sp.conversionType;
          }
        });
      }
      if (Array.isArray(doc.spellcasting.divineSpells)) {
        doc.spellcasting.divineSpells.forEach(function (sp) {
          if (sp) {
            sp.isCast = false;
            sp.cast = false;
            delete sp.convertedTo;
            delete sp.conversionType;
          }
        });
      }
      doc.spellcasting.turnUndeadUsed = 0;
      doc.spellcasting.domainPowerUses = {};
    }

    // Tome of Battle Maneuvers recovery & auto-fill
    let refreshedManeuvers = 0;
    let reReadiedCount = 0;
    if (!doc.tomeOfBattle || typeof doc.tomeOfBattle !== 'object') doc.tomeOfBattle = {};
    if (!Array.isArray(doc.tomeOfBattle.readiedManeuvers)) doc.tomeOfBattle.readiedManeuvers = [];
    if (!Array.isArray(doc.tomeOfBattle.maneuversKnown) && doc.tomeOfBattle.readiedManeuvers.length > 0) {
      doc.tomeOfBattle.maneuversKnown = doc.tomeOfBattle.readiedManeuvers.map(function (m) { return Object.assign({}, m); });
    }
    doc.tomeOfBattle.readiedManeuvers.forEach(function (m) {
      if (m && m.expended) {
        m.expended = false;
        refreshedManeuvers++;
      }
    });
    const maxReadied = Number(doc.tomeOfBattle.maxReadied) || (typeof root !== 'undefined' && typeof root.getInitiatorInfo === 'function' ? (root.getInitiatorInfo().maxReadied || 3) : 3);
    if (doc.tomeOfBattle.readiedManeuvers.length < maxReadied && Array.isArray(doc.tomeOfBattle.maneuversKnown)) {
      const readiedNames = doc.tomeOfBattle.readiedManeuvers.map(function (m) { return String((m && m.name) || '').toLowerCase().trim(); });
      for (let i = 0; i < doc.tomeOfBattle.maneuversKnown.length; i++) {
        if (doc.tomeOfBattle.readiedManeuvers.length >= maxReadied) break;
        const known = doc.tomeOfBattle.maneuversKnown[i];
        if (!known) continue;
        const kName = String(known.name || '').toLowerCase().trim();
        if (kName && !readiedNames.includes(kName)) {
          doc.tomeOfBattle.readiedManeuvers.push(Object.assign({}, known, { expended: false }));
          readiedNames.push(kName);
          reReadiedCount++;
        }
      }
    }
    if (doc.activeModes && typeof doc.activeModes === 'object') {
      const weaponKeys = new Set();
      (Array.isArray(doc.weapons) ? doc.weapons : []).forEach(function (w) {
        if (!w) return;
        if (w.id) weaponKeys.add(String(w.id));
        if (w.baseItemId) weaponKeys.add(String(w.baseItemId));
        if (w.name) weaponKeys.add(String(w.name));
      });
      if (doc.bodySlots && typeof doc.bodySlots === 'object') {
        ['mainHand', 'offHand'].forEach(function (sk) {
          const sl = doc.bodySlots[sk];
          if (!sl) return;
          if (sl.id) weaponKeys.add(String(sl.id));
          if (sl.baseItemId) weaponKeys.add(String(sl.baseItemId));
          if (sl.name) weaponKeys.add(String(sl.name));
        });
      }
      Object.keys(doc.activeModes).forEach(function (entryKey) {
        if (entryKey.startsWith('wpn-') || weaponKeys.has(entryKey)) return;
        delete doc.activeModes[entryKey];
      });
    }
    if (Array.isArray(doc.tacticalRiders)) {
      doc.tacticalRiders.forEach(function (mod) {
        if (!mod || !mod.active) return;
        if (mod.source === 'Maneuver') {
          mod.active = false;
        } else if (mod.modeEntryId && (!doc.activeModes || !doc.activeModes[mod.modeEntryId])) {
          mod.active = false;
        }
      });
    }

    // Durations, Conditions & Debuffs
    let removedConditions = 0;
    if (Array.isArray(doc.buffs)) {
      doc.buffs.forEach(function (b) {
        if (!b || !b.active) return;
        const bName = String(b.name || '').toLowerCase();
        const isFatigued = b.id === 'debuff_fatigued' || bName.includes('fatigued');
        const isExhausted = b.id === 'debuff_exhausted' || bName.includes('exhausted');
        const isSickened = b.id === 'debuff_sickened' || bName.includes('sickened');
        const isShaken = b.id === 'debuff_shaken' || bName.includes('shaken');
        if (isFatigued || isExhausted || isSickened || isShaken) {
          b.active = false;
          removedConditions++;
          return;
        }
        const dur = String(b.durationText || b.duration || '').toLowerCase();
        const isPermanent = dur.includes('permanent') || Boolean(b.permanent);
        const is24h = dur.includes('24 hour') || dur.includes('24 hr');
        if (!isPermanent && !is24h) {
          b.active = false;
          b._tempHpSynced = false;
          if (b.initialDuration) {
            b.duration = b.initialDuration;
            b.durationText = b.initialDuration;
          }
          if (b.initialRounds !== undefined && b.initialRounds !== null) {
            b.rounds = b.initialRounds;
          }
        }
      });
    }

    if (Array.isArray(doc.periodicHpEffects)) {
      doc.periodicHpEffects = [];
    }

    // Daily charges on magic items
    let refreshedDailyItems = 0;
    const resetItemCharges = function (item) {
      if (item && item.dailyCharges && typeof item.dailyCharges.max === 'number') {
        const max = Number(item.dailyCharges.max) || 0;
        const cur = Number(item.dailyCharges.current) || 0;
        if (cur < max) {
          refreshedDailyItems++;
        }
        item.dailyCharges.current = max;
      }
    };
    if (doc.bodySlots && typeof doc.bodySlots === 'object') {
      Object.values(doc.bodySlots).forEach(resetItemCharges);
    }
    if (Array.isArray(doc.gearPool)) {
      doc.gearPool.forEach(resetItemCharges);
    }
    if (Array.isArray(doc.consumables)) {
      doc.consumables.forEach(resetItemCharges);
    }
    if (Array.isArray(doc.inventory)) {
      doc.inventory.forEach(resetItemCharges);
    }

    // Daily feats / specialAbilities / legoEntries
    let refreshedDailyFeats = 0;
    const resetFeatCharges = function (f) {
      if (!f || typeof f !== 'object') return;
      if (f.used === true) { f.used = false; refreshedDailyFeats++; }
      if (f.expended === true) { f.expended = false; refreshedDailyFeats++; }
      if (f.dailyCharges && typeof f.dailyCharges.max === 'number') {
        const max = Number(f.dailyCharges.max) || 0;
        const cur = Number(f.dailyCharges.current) || 0;
        if (cur < max) {
          refreshedDailyFeats++;
        }
        f.dailyCharges.current = max;
      }
    };
    if (Array.isArray(doc.feats)) doc.feats.forEach(resetFeatCharges);
    if (Array.isArray(doc.specialAbilities)) doc.specialAbilities.forEach(resetFeatCharges);
    if (Array.isArray(doc.legoEntries)) doc.legoEntries.forEach(resetFeatCharges);

    // 5-Subsystem Daily Resources & Temporary Active Flags (Psionics, Shadow, Truenaming, Pact)
    if (typeof RuleEngine !== 'undefined' && RuleEngine && typeof RuleEngine.resetSubsystemsOnLongRest === 'function') {
      RuleEngine.resetSubsystemsOnLongRest(doc);
    }

    const hasRingOfSustenance = Boolean(
      doc.bodySlots && (
        (doc.bodySlots.ring1 && String(doc.bodySlots.ring1.name || '').includes('Ring of Sustenance')) ||
        (doc.bodySlots.ring2 && String(doc.bodySlots.ring2.name || '').includes('Ring of Sustenance'))
      )
    );

    // Sprint E6.1: Morning Routine auto-cast after Long Rest refreshes slots & clears expired buffs (1 atomic Undo step)
    let morningRoutine = { cast: [], skipped: [] };
    if (opts.runMorningRoutine !== false && doc.spellcasting?.autoRunMorningRoutine !== false) {
      morningRoutine = applyMorningRoutineOnDoc(doc, {
        manual: false,
        spellLookup: opts.routineSpellLookup || null
      });
    }

    doc.lastModified = new Date().toISOString();
    setStoreOutcome(stateObj, {
      status: 'long_rest_complete',
      isFullHeal: isFullHeal,
      hpGain: hpGain,
      currentHp: doc.hp.current,
      maxHp: maxHp,
      refreshedSpells: refreshedSpells,
      refreshedManeuvers: refreshedManeuvers,
      reReadiedCount: reReadiedCount,
      refreshedDailyItems: refreshedDailyItems,
      refreshedDailyFeats: refreshedDailyFeats,
      removedConditions: removedConditions,
      hasRingOfSustenance: hasRingOfSustenance,
      e6Notes: e6LongRestRes.notes || [],
      morningRoutine: morningRoutine
    });
    return doc;
  });

  // --- Sprint E6 Reducers: Combat Timers, Morning Routines, Spell Matrix & Contingencies ---
  CharStore.registerReducer('combat/addTimer', (doc, action, stateObj) => {
    ensureSpellE6Structures(doc);
    const p = (action && action.payload) || {};
    const name = String(p.name || '').trim();
    if (!name) {
      setStoreOutcome(stateObj, { status: 'invalid_payload', reason: 'missing_name' });
      return doc;
    }
    const curRound = Number(doc.tactical?.round || doc.encounterRound) || 1;
    const kind = ['periodic', 'delayed', 'sustained'].includes(p.kind) ? p.kind : 'periodic';
    const intervalRounds = Math.max(1, Math.floor(Number(p.intervalRounds) || 1));
    const durationRounds = (p.durationRounds !== null && p.durationRounds !== undefined && Number(p.durationRounds) > 0)
      ? Math.floor(Number(p.durationRounds))
      : null;
    const id = p.id || `tmr_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
    const timer = {
      id,
      name,
      kind,
      spellId: p.spellId || null,
      intervalRounds,
      nextTickRound: kind === 'periodic' ? (curRound + intervalRounds) : null,
      endRound: durationRounds !== null ? (curRound + durationRounds) : null,
      initialRounds: durationRounds,
      hpEffect: (p.hpEffect === 'damage' || p.hpEffect === 'heal') ? p.hpEffect : null,
      formula: String(p.formula || '').trim(),
      damageType: String(p.damageType || '').trim(),
      dc: Number.isFinite(Number(p.dc)) ? Number(p.dc) : null,
      saveType: String(p.saveType || '').trim(),
      note: String(p.note || '').trim(),
      source: String(p.source || 'Spell').trim()
    };
    doc.combatTimers.push(timer);
    setStoreOutcome(stateObj, { status: 'timer_added', timer });
    return doc;
  });

  CharStore.registerReducer('combat/removeTimer', (doc, action, stateObj) => {
    ensureSpellE6Structures(doc);
    const id = action && action.payload ? action.payload.id : null;
    const before = doc.combatTimers.length;
    doc.combatTimers = doc.combatTimers.filter(t => t && t.id !== id);
    setStoreOutcome(stateObj, { status: doc.combatTimers.length < before ? 'timer_removed' : 'not_found', id });
    return doc;
  });

  CharStore.registerReducer('combat/clearPeriodicHpTimers', (doc, _action, stateObj) => {
    ensureSpellE6Structures(doc);
    const before = doc.combatTimers.length;
    doc.combatTimers = doc.combatTimers.filter(t => !(t && (t.hpEffect === 'damage' || t.hpEffect === 'heal')));
    doc.periodicHpEffects = [];
    setStoreOutcome(stateObj, { status: 'periodic_hp_cleared', removed: before - doc.combatTimers.length });
    return doc;
  });

  CharStore.registerReducer('combat/triggerTimer', (doc, action, stateObj) => {
    ensureSpellE6Structures(doc);
    const p = (action && action.payload) || {};
    const idx = doc.combatTimers.findIndex(t => t && t.id === p.id);
    if (idx === -1) {
      setStoreOutcome(stateObj, { status: 'not_found', id: p.id });
      return doc;
    }
    const timer = doc.combatTimers[idx];
    const removeOnTrigger = Boolean(p.removeOnTrigger || timer.kind === 'delayed');
    if (removeOnTrigger) {
      doc.combatTimers.splice(idx, 1);
    }
    setStoreOutcome(stateObj, { status: 'timer_triggered', timer, removed: removeOnTrigger });
    return doc;
  });

  CharStore.registerReducer('spells/addRoutine', (doc, action, stateObj) => {
    ensureSpellE6Structures(doc);
    const p = (action && action.payload) || {};
    const spellName = String(p.spellName || p.name || '').trim();
    if (!spellName) {
      setStoreOutcome(stateObj, { status: 'invalid_payload', reason: 'missing_name' });
      return doc;
    }
    const id = p.id || `rtn_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
    const rawSlotLvl = p.slotLevel ?? p.level;
    const slotLevel = (rawSlotLvl !== undefined && rawSlotLvl !== null && rawSlotLvl !== '' && Number.isFinite(Number(rawSlotLvl)))
      ? Math.max(0, Math.floor(Number(rawSlotLvl)))
      : 1;
    const rawEffLvl = p.effectiveSlotLevel ?? rawSlotLvl;
    const effectiveSlotLevel = (rawEffLvl !== undefined && rawEffLvl !== null && rawEffLvl !== '' && Number.isFinite(Number(rawEffLvl)))
      ? Math.max(0, Math.floor(Number(rawEffLvl)))
      : slotLevel;
    const routine = {
      id,
      spellId: p.spellId || null,
      spellName,
      discipline: String(p.discipline || 'spontaneous').toLowerCase(),
      slotLevel,
      effectiveSlotLevel,
      casterLevel: p.casterLevel ? Math.max(1, Math.floor(Number(p.casterLevel))) : null,
      metamagic: Array.isArray(p.metamagic) ? p.metamagic.slice() : [],
      chosenEnergy: p.chosenEnergy ? String(p.chosenEnergy).trim() : null,
      targetWeapon: p.targetWeapon ? String(p.targetWeapon).trim() : null,
      consumeSlot: p.consumeSlot !== false,
      autoCastOnLongRest: p.autoCastOnLongRest !== false,
      enabled: p.enabled !== false
    };
    const existingIdx = doc.spellcasting.routines.findIndex(r => r && r.id === id);
    if (existingIdx !== -1) doc.spellcasting.routines[existingIdx] = routine;
    else doc.spellcasting.routines.push(routine);
    setStoreOutcome(stateObj, { status: 'routine_saved', routine });
    return doc;
  });

  CharStore.registerReducer('spells/updateRoutine', (doc, action, stateObj) => {
    ensureSpellE6Structures(doc);
    const p = (action && action.payload) || {};
    const r = doc.spellcasting.routines.find(x => x && x.id === p.id);
    if (!r) {
      setStoreOutcome(stateObj, { status: 'not_found', id: p.id });
      return doc;
    }
    if (p.enabled !== undefined) r.enabled = Boolean(p.enabled);
    if (p.autoCastOnLongRest !== undefined) r.autoCastOnLongRest = Boolean(p.autoCastOnLongRest);
    if (p.consumeSlot !== undefined) r.consumeSlot = Boolean(p.consumeSlot);
    if (p.targetWeapon !== undefined) r.targetWeapon = p.targetWeapon ? String(p.targetWeapon).trim() : null;
    if (p.chosenEnergy !== undefined) r.chosenEnergy = p.chosenEnergy ? String(p.chosenEnergy).trim() : null;
    if (Array.isArray(p.metamagic)) r.metamagic = p.metamagic.slice();
    setStoreOutcome(stateObj, { status: 'routine_updated', routine: r });
    return doc;
  });

  CharStore.registerReducer('spells/removeRoutine', (doc, action, stateObj) => {
    ensureSpellE6Structures(doc);
    const id = action && action.payload ? action.payload.id : null;
    const before = doc.spellcasting.routines.length;
    doc.spellcasting.routines = doc.spellcasting.routines.filter(r => r && r.id !== id);
    setStoreOutcome(stateObj, { status: doc.spellcasting.routines.length < before ? 'routine_removed' : 'not_found', id });
    return doc;
  });

  CharStore.registerReducer('spells/setPreset', (doc, action, stateObj) => {
    ensureSpellE6Structures(doc);
    if (!doc.spellcasting.spellPresets || typeof doc.spellcasting.spellPresets !== 'object') {
      doc.spellcasting.spellPresets = {};
    }
    const p = (action && action.payload) || {};
    const spellId = String(p.spellId || '').toLowerCase().trim();
    if (!spellId) {
      setStoreOutcome(stateObj, { status: 'invalid_spell_id' });
      return doc;
    }
    if (!p.preset || typeof p.preset !== 'object') {
      delete doc.spellcasting.spellPresets[spellId];
      setStoreOutcome(stateObj, { status: 'preset_cleared', spellId });
      return doc;
    }
    doc.spellcasting.spellPresets[spellId] = Object.assign({}, p.preset);
    setStoreOutcome(stateObj, { status: 'preset_saved', spellId, preset: doc.spellcasting.spellPresets[spellId] });
    return doc;
  });

  CharStore.registerReducer('spells/runMorningRoutine', (doc, action, stateObj) => {
    const p = (action && action.payload) || {};
    const res = applyMorningRoutineOnDoc(doc, {
      manual: true,
      spellLookup: p.spellLookup || null
    });
    setStoreOutcome(stateObj, { status: 'morning_routine_complete', cast: res.cast, skipped: res.skipped });
    return doc;
  });

  // Sprint E6.2: Spell Matrix (Spell Compendium p.199-200)
  CharStore.registerReducer('spells/openMatrix', (doc, action, stateObj) => {
    ensureSpellE6Structures(doc);
    const p = (action && action.payload) || {};
    const engine = resolveRuleEngine();
    const tiers = engine?.rulesets?.dnd35?.spellMatrixTiers || {};
    const tierKey = ['lesser', 'standard', 'greater'].includes(p.tier) ? p.tier : 'lesser';
    const tierDef = tiers[tierKey] || { tier: tierKey, name: 'Lesser Spell Matrix', spellLevel: 5, maxStored: 1, maxStoredSpellLevel: 3, backlashDice: '1d6', allowSequence: false, allowAutoTrigger: false, loadWindowRounds: 1 };

    if (p.consumeSlot !== false) {
      const slotRes = consumeSpellSlotOnDoc(doc, {
        discipline: p.discipline || 'spontaneous',
        spellId: tierDef.id,
        spellName: tierDef.name,
        level: tierDef.spellLevel,
        effectiveLevel: tierDef.spellLevel
      });
      if (!slotRes.ok) {
        setStoreOutcome(stateObj, { status: slotRes.reason || 'no_slots_remaining', detail: slotRes.detail });
        return doc;
      }
    }

    const cl = Math.max(1, Math.floor(Number(p.casterLevel || doc.level) || 1));
    const curRound = Number(doc.tactical?.round || doc.encounterRound) || 1;
    const backlash = Math.max(0, Math.floor(Number(p.backlashDamage) || 0));
    if (backlash > 0 && doc.hp) {
      doc.hp.current = Math.max(-10, (Number(doc.hp.current) || 0) - backlash);
      doc.hp._lastPlayerChangeTs = Math.max(Date.now(), (Number(doc.hp._lastDmUpdateTs) || 0) + 100);
    }

    const matrix = {
      active: true,
      tier: tierKey,
      name: tierDef.name,
      casterLevel: cl,
      maxStored: tierDef.maxStored,
      maxStoredSpellLevel: tierDef.maxStoredSpellLevel,
      allowSequence: Boolean(tierDef.allowSequence),
      allowAutoTrigger: Boolean(tierDef.allowAutoTrigger),
      lockedDamage: backlash,
      remainingRounds: cl * 100, // 10 min/level = 100 rounds/level
      openedRound: curRound,
      loadWindowEndRound: curRound + (tierDef.loadWindowRounds || 1),
      storedSpells: [],
      sequenceIds: [],
      autoTriggerText: ''
    };
    doc.spellcasting.matrix = matrix;
    setStoreOutcome(stateObj, { status: 'matrix_opened', matrix, backlashDamage: backlash });
    return doc;
  });

  CharStore.registerReducer('spells/loadMatrixSpell', (doc, action, stateObj) => {
    ensureSpellE6Structures(doc);
    const mat = doc.spellcasting.matrix;
    if (!mat || !mat.active) {
      setStoreOutcome(stateObj, { status: 'no_active_matrix' });
      return doc;
    }
    const p = (action && action.payload) || {};
    const activeStored = mat.storedSpells.filter(s => s && !s.released);
    if (activeStored.length >= mat.maxStored) {
      setStoreOutcome(stateObj, { status: 'matrix_full', maxStored: mat.maxStored });
      return doc;
    }
    const effLvl = Math.max(0, Math.floor(Number(p.effectiveSlotLevel ?? p.slotLevel ?? p.level) || 0));
    const engine = resolveRuleEngine();
    if (engine?.rulesets?.dnd35?.isSpellMatrixEligible) {
      const check = engine.rulesets.dnd35.isSpellMatrixEligible(p, effLvl, mat.tier);
      if (!check.eligible) {
        setStoreOutcome(stateObj, { status: 'ineligible_spell', reason: check.reason });
        return doc;
      }
    } else if (effLvl > (mat.maxStoredSpellLevel || 3)) {
      setStoreOutcome(stateObj, { status: 'ineligible_spell', reason: 'Exceeds 3rd-level Spell Matrix cap.' });
      return doc;
    }

    if (p.consumeSlot !== false) {
      const slotRes = consumeSpellSlotOnDoc(doc, {
        discipline: p.discipline || 'spontaneous',
        spellId: p.spellId,
        spellName: p.spellName || p.name,
        level: p.level ?? effLvl,
        effectiveLevel: effLvl,
        metamagic: p.metamagic || []
      });
      if (!slotRes.ok) {
        setStoreOutcome(stateObj, { status: slotRes.reason || 'no_slots_remaining', detail: slotRes.detail });
        return doc;
      }
    }

    const entry = {
      id: p.id || `ms_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
      spellId: p.spellId || null,
      spellName: String(p.spellName || p.name || 'Spell').trim(),
      level: Math.max(0, Math.floor(Number(p.level ?? effLvl) || 0)),
      effectiveSlotLevel: effLvl,
      casterLevel: Math.max(1, Math.floor(Number(p.casterLevel || mat.casterLevel) || 1)),
      dc: Number.isFinite(Number(p.dc)) ? Number(p.dc) : null,
      metamagic: Array.isArray(p.metamagic) ? p.metamagic.slice() : [],
      chosenEnergy: p.chosenEnergy || null,
      targetWeapon: p.targetWeapon || null,
      released: false
    };
    mat.storedSpells.push(entry);
    setStoreOutcome(stateObj, { status: 'matrix_spell_loaded', entry, matrix: mat });
    return doc;
  });

  CharStore.registerReducer('spells/setMatrixSequence', (doc, action, stateObj) => {
    ensureSpellE6Structures(doc);
    const mat = doc.spellcasting.matrix;
    if (!mat || !mat.active || !mat.allowSequence) {
      setStoreOutcome(stateObj, { status: 'sequence_not_supported' });
      return doc;
    }
    const ids = Array.isArray(action?.payload?.ids) ? action.payload.ids.filter(Boolean).slice(0, 2) : [];
    const validIds = ids.filter(id => mat.storedSpells.some(s => s && !s.released && s.id === id));
    mat.sequenceIds = validIds;
    setStoreOutcome(stateObj, { status: 'matrix_sequence_updated', sequenceIds: mat.sequenceIds });
    return doc;
  });

  CharStore.registerReducer('spells/setMatrixTrigger', (doc, action, stateObj) => {
    ensureSpellE6Structures(doc);
    const mat = doc.spellcasting.matrix;
    if (!mat || !mat.active || !mat.allowAutoTrigger) {
      setStoreOutcome(stateObj, { status: 'trigger_not_supported' });
      return doc;
    }
    mat.autoTriggerText = String(action?.payload?.triggerText || '').trim();
    setStoreOutcome(stateObj, { status: 'matrix_trigger_updated', autoTriggerText: mat.autoTriggerText });
    return doc;
  });

  CharStore.registerReducer('spells/releaseMatrix', (doc, action, stateObj) => {
    ensureCombatActionStructures(doc);
    ensureSpellE6Structures(doc);
    const mat = doc.spellcasting.matrix;
    if (!mat || !mat.active) {
      setStoreOutcome(stateObj, { status: 'no_active_matrix' });
      return doc;
    }
    const p = (action && action.payload) || {};
    const releaseIds = p.releaseSequence && Array.isArray(mat.sequenceIds) && mat.sequenceIds.length === 2
      ? mat.sequenceIds.slice()
      : (p.entryId ? [p.entryId] : []);
    const candidates = releaseIds
      .map(id => mat.storedSpells.find(s => s && !s.released && s.id === id))
      .filter(Boolean);
    if (candidates.length === 0) {
      setStoreOutcome(stateObj, { status: 'nothing_to_release' });
      return doc;
    }

    const isAutoTrigger = Boolean(p.isAutoTrigger && mat.allowAutoTrigger);
    // RAW: Releasing a spell or 2-spell sequence costs 1 Swift Action (unless Greater auto-trigger fires)
    if (!isAutoTrigger && p.skipSwiftCheck !== true) {
      const swiftOut = applyConsumeActionOnDoc(doc, 'swift', 'Spell Matrix Release');
      if (swiftOut && swiftOut.alreadySpent) {
        setStoreOutcome(stateObj, { status: 'swift_action_unavailable', detail: 'Swift action already spent this round.' });
        return doc;
      }
    }

    const released = [];
    candidates.forEach(sp => {
      sp.released = true;
      released.push(sp);
    });
    if (Array.isArray(mat.sequenceIds)) {
      mat.sequenceIds = mat.sequenceIds.filter(id => !releaseIds.includes(id));
    }
    // If all stored spells have been discharged, close the matrix & unlock backlash damage
    const remaining = mat.storedSpells.filter(s => s && !s.released);
    let matrixClosed = false;
    if (remaining.length === 0 && mat.storedSpells.length > 0) {
      doc.spellcasting.matrix = null;
      matrixClosed = true;
    }
    setStoreOutcome(stateObj, { status: 'matrix_released', released, matrixClosed });
    return doc;
  });

  CharStore.registerReducer('spells/dismissMatrix', (doc, _action, stateObj) => {
    ensureSpellE6Structures(doc);
    const prev = doc.spellcasting.matrix;
    doc.spellcasting.matrix = null;
    setStoreOutcome(stateObj, { status: prev ? 'matrix_dismissed' : 'no_active_matrix' });
    return doc;
  });

  // Sprint E6.3: Contingency (PHB p.213), Psionic Contingency (XPH) & Craft Contingent Spell (CArc p.77)
  CharStore.registerReducer('spells/addContingency', (doc, action, stateObj) => {
    ensureSpellE6Structures(doc);
    const p = (action && action.payload) || {};
    const kind = ['contingency', 'psionic', 'crafted'].includes(p.kind) ? p.kind : 'contingency';
    const spellName = String(p.spellName || p.name || '').trim();
    const triggerText = String(p.triggerText || '').trim();
    if (!spellName || !triggerText) {
      setStoreOutcome(stateObj, { status: 'invalid_payload', reason: 'missing_spell_or_trigger' });
      return doc;
    }
    const engine = resolveRuleEngine();
    const rules = engine?.rulesets?.dnd35?.contingencyRules || {
      maxActiveSpellContingency: 1,
      psionicsMagicTransparency: true,
      maxCompanionSpellLevel: (cl) => Math.min(6, Math.floor(Math.max(1, cl) / 3)),
      maxCraftedContingentSpells: (hd) => Math.max(0, Math.floor(hd))
    };

    const cl = Math.max(1, Math.floor(Number(p.casterLevel || doc.level) || 1));
    const spellLvl = Math.max(0, Math.floor(Number(p.spellLevel ?? p.level) || 0));

    if (kind === 'contingency' || kind === 'psionic') {
      const maxLvl = rules.maxCompanionSpellLevel(cl);
      if (spellLvl > maxLvl) {
        setStoreOutcome(stateObj, { status: 'companion_level_exceeded', maxLvl, spellLvl });
        return doc;
      }
      // RAW: Casting a second Contingency dispels the first (shares slot with Psionic under transparency)
      const replaced = [];
      doc.spellcasting.contingencies = doc.spellcasting.contingencies.filter(c => {
        if (!c || c.discharged) return false;
        const conflicts = rules.psionicsMagicTransparency
          ? (c.kind === 'contingency' || c.kind === 'psionic')
          : (c.kind === kind);
        if (conflicts) {
          replaced.push(c);
          return false;
        }
        return true;
      });

      if (p.consumeCompanionSlot && p.discipline && p.discipline !== 'noSlot') {
        const slotRes = consumeSpellSlotOnDoc(doc, {
          discipline: p.discipline,
          spellId: p.spellId,
          spellName,
          level: spellLvl,
          effectiveLevel: spellLvl
        });
        if (!slotRes.ok) {
          // Restore replaced contingencies if slot failed
          doc.spellcasting.contingencies.push(...replaced);
          setStoreOutcome(stateObj, { status: slotRes.reason || 'no_slots_remaining', detail: slotRes.detail });
          return doc;
        }
      }

      const entry = {
        id: p.id || `ctg_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
        kind,
        spellId: p.spellId || null,
        spellName,
        spellLevel: spellLvl,
        casterLevel: cl,
        dc: Number.isFinite(Number(p.dc)) ? Number(p.dc) : null,
        triggerText,
        chosenEnergy: p.chosenEnergy || null,
        targetWeapon: p.targetWeapon || null,
        daysRemaining: Number.isFinite(Number(p.daysRemaining)) ? Math.max(1, Math.floor(Number(p.daysRemaining))) : cl,
        discharged: false
      };
      doc.spellcasting.contingencies.push(entry);
      setStoreOutcome(stateObj, { status: 'contingency_added', entry, replacedCount: replaced.length });
      return doc;
    }

    // Crafted Contingent Spell (CArc p.77): max HD concurrent (racial HD + class levels, not ECL)
    const activeProgCount = Array.isArray(doc.levelProgression)
      ? doc.levelProgression.filter(r => r && r.active !== false).length
      : 0;
    const classHd = activeProgCount > 0 ? activeProgCount : (Number(doc.level) || 1);
    const racialHd = Math.max(0, Math.floor(Number(doc.racialHitDice || doc.racialHd || 0)));
    const totalHd = Math.max(1, classHd + racialHd);
    const maxCrafted = rules.maxCraftedContingentSpells(totalHd);
    const activeCrafted = doc.spellcasting.contingencies.filter(c => c && !c.discharged && c.kind === 'crafted').length;
    if (activeCrafted >= maxCrafted) {
      setStoreOutcome(stateObj, { status: 'crafted_hd_cap_reached', activeCrafted, maxCrafted });
      return doc;
    }

    const entry = {
      id: p.id || `ctg_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
      kind: 'crafted',
      spellId: p.spellId || null,
      spellName,
      spellLevel: spellLvl,
      casterLevel: cl,
      dc: Number.isFinite(Number(p.dc)) ? Number(p.dc) : null,
      triggerText,
      chosenEnergy: p.chosenEnergy || null,
      targetWeapon: p.targetWeapon || null,
      daysRemaining: null,
      discharged: false
    };
    doc.spellcasting.contingencies.push(entry);
    setStoreOutcome(stateObj, { status: 'contingency_added', entry, activeCrafted: activeCrafted + 1, maxCrafted });
    return doc;
  });

  // RAW: Triggering a Contingency takes NO action at all (not even a Free Action; can fire off-turn or while helpless)
  CharStore.registerReducer('spells/triggerContingency', (doc, action, stateObj) => {
    ensureSpellE6Structures(doc);
    const id = action && action.payload ? action.payload.id : null;
    const idx = doc.spellcasting.contingencies.findIndex(c => c && !c.discharged && c.id === id);
    if (idx === -1) {
      setStoreOutcome(stateObj, { status: 'not_found', id });
      return doc;
    }
    const entry = CharStore._fastCloneHistoryVal(doc.spellcasting.contingencies[idx]);
    entry.discharged = true;
    doc.spellcasting.contingencies.splice(idx, 1);
    setStoreOutcome(stateObj, { status: 'contingency_triggered', entry });
    return doc;
  });

  CharStore.registerReducer('spells/removeContingency', (doc, action, stateObj) => {
    ensureSpellE6Structures(doc);
    const id = action && action.payload ? action.payload.id : null;
    const before = doc.spellcasting.contingencies.length;
    doc.spellcasting.contingencies = doc.spellcasting.contingencies.filter(c => c && c.id !== id);
    setStoreOutcome(stateObj, { status: doc.spellcasting.contingencies.length < before ? 'contingency_removed' : 'not_found', id });
    return doc;
  });

  // Sprint B.5 -> Faz C.3 Isolated Rule Crafter Capsule Bridge (0-DOM Overhead)
  CharStore.registerReducer('customDb/upsertV3', function (doc, action, stateObj) {
    const entry = action && action.payload && action.payload.entry;
    if (!entry || typeof entry !== 'object' || !entry.id || !entry.name) {
      setStoreOutcome(stateObj, { status: 'invalid_payload' });
      return doc;
    }
    if (!Array.isArray(doc.customDb)) doc.customDb = [];
    const copy = CharStore._fastCloneHistoryVal(entry);
    copy.schemaVersion = copy.schemaVersion || 3;
    const idx = doc.customDb.findIndex(function (e) { return e && e.id === copy.id; });
    if (idx >= 0) {
      if (typeof root !== 'undefined' && root.SrdCompendium && typeof root.SrdCompendium.invalidateEntryCache === 'function') {
        root.SrdCompendium.invalidateEntryCache(doc.customDb[idx]);
      }
      doc.customDb[idx] = copy;
    } else {
      doc.customDb.unshift(copy);
    }
    setStoreOutcome(stateObj, { status: 'ok', id: copy.id, updated: idx >= 0 });
    return doc;
  });

  function _slugifyCrafterId(val) {
    return String(val || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || ('crafted_' + Date.now());
  }

  function _stripBoonPrefix(val) {
    return String(val || '')
      .replace(/^\[Homebrew\]\s*/i, '')
      .replace(/^Homebrew:\s*/i, '')
      .trim();
  }

  function _showCrafterToast(msg, tone) {
    try {
      if (typeof root !== 'undefined' && typeof root.showDiceTopToast === 'function') {
        root.showDiceTopToast({
          title: 'Rule Crafter',
          message: String(msg || ''),
          icon: tone === 'reset' ? '↺' : '⚒️'
        });
        return;
      }
      if (typeof root !== 'undefined' && typeof root.showToast === 'function') {
        root.showToast(String(msg || ''));
        return;
      }
      if (typeof document !== 'undefined' && document.body) {
        let el = document.getElementById('crafter-bridge-toast');
        if (!el) {
          el = document.createElement('div');
          el.id = 'crafter-bridge-toast';
          el.setAttribute('style', 'position:fixed;top:16px;right:16px;z-index:10090;padding:10px 14px;border-radius:10px;background:#0f172a;color:#fde68a;border:1px solid rgba(245,158,11,0.55);font-size:12px;font-weight:700;box-shadow:0 12px 30px rgba(0,0,0,0.45);pointer-events:none;transition:opacity 0.2s ease;');
          document.body.appendChild(el);
        }
        el.textContent = (tone === 'reset' ? '↺ ' : '⚒️ ') + String(msg || '');
        el.style.opacity = '1';
        clearTimeout(el._hideTimer);
        el._hideTimer = setTimeout(function () {
          if (el) el.style.opacity = '0';
        }, 2800);
      }
    } catch (err) {
      if (typeof root.reportError === 'function') root.reportError('CharStore.toast', err);
    }
  }

  function _srdTypeForKind(kind) {
    const k = String(kind || '').toLowerCase().trim();
    if (k === 'weapon' || k === 'weapons') return 'Weapon';
    if (k === 'armor' || k === 'shield') return 'Armor';
    if (k === 'item' || k === 'gear' || k === 'wondrous') return 'Magic Item';
    if (k === 'feat' || k === 'boon') return 'Feat';
    if (k === 'classability' || k === 'class_ability' || k === 'classfeature' || k === 'class_feature') return 'ClassAbility';
    if (k === 'spell') return 'Spell';
    if (k === 'maneuver') return 'Maneuver';
    if (k === 'psionic' || k === 'psionics') return 'Power';
    if (k === 'incarnum') return 'Soulmeld';
    if (k === 'pactmagic' || k === 'vestige') return 'Vestige';
    if (k === 'shadowmagic' || k === 'mystery') return 'Mystery';
    if (k === 'truenaming' || k === 'utterance') return 'Utterance';
    if (k === 'class') return 'Class';
    if (k === 'race') return 'Race';
    if (k === 'domain') return 'Domain';
    if (k === 'deity') return 'Deity';
    if (k === 'template' || k === 'templates') return 'Template';
    return undefined;
  }

  const _SOURCE_BOOK_NAMES = {
    'tob': 'Tome of Battle (ToB)',
    'phb2': 'Player\'s Handbook II (PHB2)',
    'phbii': 'Player\'s Handbook II (PHB2)',
    'cad': 'Complete Adventurer (CAdv)',
    'cadv': 'Complete Adventurer (CAdv)',
    'cw': 'Complete Warrior (CW)',
    'cd': 'Complete Divine (CD)',
    'ca': 'Complete Arcane (CArc)',
    'carc': 'Complete Arcane (CArc)',
    'cm': 'Complete Mage (CM)',
    'cs': 'Complete Scoundrel (CS)',
    'cc': 'Complete Champion (CC)',
    'moi': 'Magic of Incarnum (MoI)',
    'tom': 'Tome of Magic (ToM)',
    'xph': 'Expanded Psionics Handbook (XPH)',
    'ua': 'Unearthed Arcana (UA)'
  };

  function _findInSrdCompendium(id, name, kind) {
    const comp = typeof root !== 'undefined' ? root.SrdCompendium : null;
    if (!comp) return null;
    const typeHint = _srdTypeForKind(kind);
    const cleanName = _stripBoonPrefix(name);
    const strippedAbilityName = cleanName
      ? cleanName.replace(/\s*\((?:ex|su|sp|na)\)\s*$/i, '').replace(/\s*\+\d+(?:d\d+)?.*$/i, '').trim()
      : '';
    const parenChoiceMatch = strippedAbilityName
      ? strippedAbilityName.match(/^(.+?)\s*\(([^)]+)\)\s*$/)
      : null;
    const canStripChoiceParen = Boolean(
      parenChoiceMatch &&
      String(typeHint || '').toLowerCase() !== 'class' &&
      !/\b(variant|adventurer|thug|cloistered|acf|urban|martial|wildshape|template)\b/i.test(parenChoiceMatch[2])
    );
    const strippedChoiceBaseName = canStripChoiceParen ? parenChoiceMatch[1].trim() : '';
    const cabSlug = strippedAbilityName
      ? ('cab-' + _slugifyCrafterId(strippedAbilityName).replace(/_/g, '-'))
      : '';

    const tryDirectLookup = function () {
      if (id && typeof comp.getById === 'function') {
        const byId = comp.getById(id);
        if (byId) return byId;
      }
      if (cleanName && typeof comp.getByName === 'function') {
        const byName = typeHint ? comp.getByName(cleanName, typeHint) : null;
        if (byName) return byName;
        const byCab = comp.getByName(cleanName, 'ClassAbility');
        if (byCab) return byCab;
        if (strippedAbilityName && strippedAbilityName !== cleanName) {
          const byStrippedHint = typeHint ? comp.getByName(strippedAbilityName, typeHint) : null;
          if (byStrippedHint) return byStrippedHint;
          const byStrippedCab = comp.getByName(strippedAbilityName, 'ClassAbility');
          if (byStrippedCab) return byStrippedCab;
          const byStrippedAny = comp.getByName(strippedAbilityName);
          if (byStrippedAny) return byStrippedAny;
        }
        if (strippedChoiceBaseName && strippedChoiceBaseName !== cleanName) {
          const byChoiceHint = typeHint ? comp.getByName(strippedChoiceBaseName, typeHint) : null;
          if (byChoiceHint) return byChoiceHint;
          const byChoiceCab = comp.getByName(strippedChoiceBaseName, 'ClassAbility');
          if (byChoiceCab) return byChoiceCab;
          const byChoiceAny = comp.getByName(strippedChoiceBaseName);
          if (byChoiceAny) return byChoiceAny;
        }
        const anyName = comp.getByName(cleanName);
        if (anyName) return anyName;
      }
      if (cabSlug && typeof comp.getById === 'function') {
        const byCabSlug = comp.getById(cabSlug);
        if (byCabSlug) return byCabSlug;
      }
      return null;
    };

    const directHit = tryDirectLookup();
    if (directHit) return directHit;

    if (typeof comp.findIndexEntry === 'function' && typeof comp.ensureChunkLoaded === 'function') {
      const idxHit = (id && comp.findIndexEntry(id))
        || (cabSlug && comp.findIndexEntry(cabSlug))
        || (cleanName && typeHint && comp.findIndexEntry(cleanName, typeHint))
        || (strippedChoiceBaseName && typeHint && comp.findIndexEntry(strippedChoiceBaseName, typeHint))
        || (cleanName && comp.findIndexEntry(cleanName, 'ClassAbility'))
        || (strippedAbilityName && comp.findIndexEntry(strippedAbilityName, 'ClassAbility'))
        || (cleanName && comp.findIndexEntry(cleanName))
        || (strippedAbilityName && comp.findIndexEntry(strippedAbilityName))
        || (strippedChoiceBaseName && comp.findIndexEntry(strippedChoiceBaseName));
      if (idxHit && idxHit.f) {
        comp.ensureChunkLoaded(idxHit.f);
        const lazyHit = tryDirectLookup();
        if (lazyHit) return lazyHit;
      }
    }

    if (cleanName && typeof comp.search === 'function') {
      const hits = comp.search(cleanName, typeHint ? { type: typeHint, limit: 5 } : { limit: 5 });
      if (Array.isArray(hits) && hits.length > 0) {
        const exact = hits.find(function (h) {
          const hn = String((h && h.name) || '').trim().toLowerCase();
          return hn === cleanName.toLowerCase() || (strippedAbilityName && hn === strippedAbilityName.toLowerCase());
        });
        if (exact) return exact;
      }
    }
    return null;
  }

  const _V2_TARGET_ALIASES = {
    'ability.str': 'str', 'ability.dex': 'dex', 'ability.con': 'con', 'ability.int': 'int', 'ability.wis': 'wis', 'ability.cha': 'cha',
    'ac': 'ac.total', 'ac.all': 'ac.total', 'ac.naturalarmor': 'ac.natural',
    'attack': 'atk.all', 'attack.all': 'atk.all', 'attack.weapon': 'atk.all', 'attack.melee': 'atk.melee', 'attack.ranged': 'atk.ranged',
    'damage': 'dmg.all', 'damage.all': 'dmg.all', 'damage.weapon': 'dmg.all', 'damage.melee': 'dmg.melee', 'damage.ranged': 'dmg.all',
    'saves': 'save.all', 'saves.all': 'save.all', 'saves.fort': 'save.fort', 'saves.ref': 'save.ref', 'saves.will': 'save.will',
    'skills': 'skill.all', 'skills.all': 'skill.all', 'skill.knowledge_all': 'skill.knowledge', 'skill.wilderness_lore': 'skill.survival',
    'init': 'initiative', 'speed': 'speed.land', 'speed.all': 'speed.land', 'speed.base': 'speed.land', 'cmb': 'grapple'
  };

  const _V2_BONUS_TYPES = {
    untyped: 'Untyped', dodge: 'Dodge', circumstance: 'Circumstance', penalty: 'Penalty',
    enhancement: 'Enhancement', luck: 'Luck', morale: 'Morale', sacred: 'Sacred', divine: 'Sacred',
    profane: 'Profane', insight: 'Insight', competence: 'Competence', resistance: 'Resistance',
    deflection: 'Deflection', alchemical: 'Alchemical', inherent: 'Inherent',
    armor: 'Armor', armor_enhancement: 'Armor Enhancement', shield: 'Shield', shield_enhancement: 'Shield Enhancement',
    natural: 'Natural Armor', natural_armor: 'Natural Armor', natural_enhancement: 'Natural Armor Enhancement',
    racial: 'Racial', size: 'Size', exalted: 'Exalted', perfection: 'Perfection', haste: 'Untyped', trait: 'Untyped', domain: 'Untyped', cover: 'Circumstance'
  };

  function _stripHtmlText(html) {
    return String(html || '')
      .replace(/<\s*br\s*\/?>/gi, '\n')
      .replace(/<\s*\/p\s*>/gi, '\n\n')
      .replace(/<\s*hr\s*\/?>/gi, '\n')
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;/gi, "'")
      .replace(/[ \t]+/g, ' ')
      .replace(/\n\s*\n\s*\n+/g, '\n\n')
      .trim();
  }

  function _normCrafterTarget(raw) {
    const s = String(raw || '').trim();
    if (!s) return 'atk.all';
    const low = s.toLowerCase();
    return _V2_TARGET_ALIASES[low] || s;
  }

  function _normCrafterBonusType(raw) {
    const s = String(raw || '').trim();
    if (!s) return 'Untyped';
    return _V2_BONUS_TYPES[s.toLowerCase()] || (s.charAt(0).toUpperCase() + s.slice(1));
  }

  function _convertV2ModToV3Block(mod) {
    if (!mod || typeof mod !== 'object') return null;
    const target = _normCrafterTarget(mod.target);
    const btype = _normCrafterBonusType(mod.type);
    const condition = mod.condition ? String(mod.condition) : '';
    const fStr = mod.formula !== undefined && mod.formula !== null ? String(mod.formula).trim() : '';
    const hasDynamicFormula = fStr !== '' && isNaN(Number(fStr));
    if (hasDynamicFormula) {
      let m;
      if ((m = fStr.match(/^min\(\s*(\d+)\s*,\s*max\(\s*(\d+)\s*,\s*floor\(\s*@cl\s*\/\s*(\d+)\s*\)\s*(?:\*\s*(\d+))?\s*\)\s*\)$/i))) {
        return { type: 'stat', targets: [target], mode: 'perCL', value: m[4] ? (Number(m[4]) || 1) : 1, per: Number(m[3]) || 1, min: Number(m[2]) || 0, max: Number(m[1]) || 5, btype: btype, condition: condition };
      }
      if ((m = fStr.match(/^(\d+)\s*\+\s*min\(\s*(\d+)\s*,\s*(?:max\(\s*\d+\s*,\s*)?floor\(\s*(?:\(\s*@cl\s*-\s*\d+\s*\)|@cl)\s*\/\s*(\d+)\s*\)\s*\)?\s*\)$/i))) {
        const base = Number(m[1]) || 2, addMax = Number(m[2]) || 3, per = Number(m[3]) || 3;
        return { type: 'stat', targets: [target], mode: 'perCL', value: 1, per: per, min: base, max: base + addMax, btype: btype, condition: condition };
      }
      if ((m = fStr.match(/@(?:abilities\.)?(str|dex|con|int|wis|cha)(?:\.mod|Mod)/i))) {
        return { type: 'stat', targets: [target], mode: 'stat', stat: m[1].toLowerCase() + 'Mod', mult: 1, value: Number(mod.value) || 0, cap: 'none', btype: btype, condition: condition };
      }
    }
    const numVal = Number.isFinite(Number(mod.value)) && Number(mod.value) !== 0
      ? Number(mod.value)
      : (!isNaN(Number(fStr)) && fStr !== '' ? Number(fStr) : 0);
    if (numVal === 0 && !hasDynamicFormula) return null;
    return {
      type: 'stat',
      targets: [target],
      mode: 'flat',
      value: numVal,
      btype: btype,
      condition: condition
    };
  }

  function _convertTempHpToV3Block(formula) {
    const f = String(formula || '').trim();
    if (!f) return null;
    if (!isNaN(Number(f)) && Number(f) > 0) {
      return { type: 'roll', kind: 'Temp HP', count: Number(f), die: 'flat', scaling: 'flat' };
    }
    let m;
    if ((m = f.match(/^(\d+)d(\d+)\s*\+\s*min\(\s*(\d+)\s*,\s*@cl(?:\s*\*\s*(\d+))?\s*\)$/i))) {
      return { type: 'roll', kind: 'Temp HP', count: Number(m[1]) || 1, die: 'd' + m[2], scaling: 'perCL', amount: m[4] ? (Number(m[4]) || 1) : 1, per: 1, start: 1, max: Number(m[3]) || 10 };
    }
    if ((m = f.match(/^min\(\s*(\d+)\s*,\s*@cl(?:\s*\*\s*(\d+))?\s*\)$/i))) {
      return { type: 'roll', kind: 'Temp HP', count: 0, die: 'flat', scaling: 'perCL', amount: m[2] ? (Number(m[2]) || 1) : 1, per: 1, start: 1, max: Number(m[1]) || 20 };
    }
    if ((m = f.match(/^(?:(\d+)\s*\*\s*)?@cl(?:\s*\*\s*(\d+))?$/i))) {
      const amt = m[1] ? (Number(m[1]) || 1) : (m[2] ? (Number(m[2]) || 1) : 1);
      return { type: 'roll', kind: 'Temp HP', count: 0, die: 'flat', scaling: 'perCL', amount: amt, per: 1, start: 1, max: amt * 20 };
    }
    return null;
  }

  function _convertRuleFlagsToV3Blocks(rf) {
    if (!rf || typeof rf !== 'object') return [];
    const out = [];
    const immMap = [
      ['immuneFear', 'Fear'], ['immuneMindAffecting', 'Mind-Affecting'], ['immuneDeathEffects', 'Death Effects'],
      ['immunePoison', 'Poison'], ['immuneDisease', 'Disease'], ['immuneParalysis', 'Paralysis'],
      ['immuneSleep', 'Sleep'], ['immuneNegativeEnergy', 'Negative Energy & Energy Drain'],
      ['immuneMagicMissile', 'Magic Missile'], ['immuneMentalControl', 'Mental Control']
    ];
    immMap.forEach(function (pair) {
      if (rf[pair[0]]) out.push({ type: 'defense', mode: 'Immunity', what: pair[1] });
    });
    if (rf.freedomOfMovement) out.push({ type: 'defense', mode: 'Condition Immunity', what: 'Grapple, Paralysis & Movement Impediments (Freedom of Movement)' });
    if (rf.extraAttackFullAttack) out.push({ type: 'attack', attackMode: 'extra', extraKind: 'extraFull', count: 1, rider: 'Extra attack on Full Attack (Haste)' });
    if (rf.concealment || rf.missChance) out.push({ type: 'defense', mode: 'Concealment %', value: Number(rf.concealment || rf.missChance) || 20 });
    if (rf.dr) {
      const dm = String(rf.dr).match(/^(\d+)\s*\/\s*(.+)$/);
      if (dm) out.push({ type: 'defense', mode: 'DR', value: Number(dm[1]) || 5, what: dm[2].trim() });
    }
    return out;
  }

  function _convertDmgPartToV3Block(part) {
    if (!part || typeof part !== 'object') return null;
    let count = 1;
    let die = 'd6';
    if (part.dice && typeof part.dice === 'string') {
      const m = part.dice.trim().match(/^(\d+)\s*d(\d+)$/i);
      if (m) {
        count = parseInt(m[1], 10) || 1;
        die = 'd' + m[2];
      }
    } else if (part.bonus !== undefined && part.bonus !== null) {
      count = Number(part.bonus) || 0;
      die = 'flat';
    }
    return {
      type: 'roll',
      kind: 'Damage',
      count: count,
      die: die,
      flat: part.dice && part.bonus ? (Number(part.bonus) || 0) : 0,
      dmgType: String(part.type || 'Untyped'),
      critRule: part.onCritOnly ? 'onCritOnly' : (part.multiplyOnCrit ? 'multiply' : 'flat'),
      condition: part.condition ? String(part.condition) : ''
    };
  }

  function _syncCharacterTargetWithV3(doc, v3Copy, originalId, context) {
    if (!doc || !v3Copy) return;
    const ctx = context || {};
    const targetName = String(v3Copy.name || '').trim();
    const matchName = String(ctx.originalName || ctx.name || '').trim().toLowerCase();
    const matchesTarget = function (obj) {
      if (!obj || typeof obj !== 'object') return false;
      if (originalId && (obj.id === originalId || obj.customEntryId === originalId || obj.baseEntryId === originalId)) return true;
      if (v3Copy.id && (obj.id === v3Copy.id || obj.customEntryId === v3Copy.id)) return true;
      if (matchName && String(obj.name || '').trim().toLowerCase() === matchName) return true;
      return false;
    };
    const applyToObj = function (obj) {
      if (!obj || typeof obj !== 'object') return;
      if (targetName) obj.name = targetName;
      obj.customEntryId = v3Copy.id;
      obj.schemaVersion = 3;
      if (v3Copy.text) {
        obj.description = v3Copy.text;
        if ('benefit' in obj) obj.benefit = v3Copy.text;
      }
      if (v3Copy.weapon && typeof v3Copy.weapon === 'object') {
        obj.weapon = CharStore._fastCloneHistoryVal(v3Copy.weapon);
        if (v3Copy.weapon.damageDice) obj.dice = v3Copy.weapon.damageDice;
        if (v3Copy.weapon.dmgType || v3Copy.weapon.damageType) obj.dmgType = v3Copy.weapon.dmgType || v3Copy.weapon.damageType;
        if (v3Copy.weapon.rangeIncrement !== undefined && v3Copy.weapon.rangeIncrement !== null) {
          obj.range = String(v3Copy.weapon.rangeIncrement) + ' ft.';
        }
        if (v3Copy.weapon.effectiveCritRange && v3Copy.weapon.critMultiplier) {
          obj.crit = (v3Copy.weapon.effectiveCritRange < 20 ? (v3Copy.weapon.effectiveCritRange + '-20') : '20') + '/x' + v3Copy.weapon.critMultiplier;
        }
      }
      if (Array.isArray(v3Copy.effects)) {
        obj.effects = CharStore._fastCloneHistoryVal(v3Copy.effects);
      }
      if (v3Copy.armor && typeof v3Copy.armor === 'object') {
        obj.armor = CharStore._fastCloneHistoryVal(v3Copy.armor);
        if (v3Copy.armor.armorBonus !== undefined) obj.armorBonus = v3Copy.armor.armorBonus;
        if (v3Copy.armor.maxDex !== undefined) obj.maxDex = v3Copy.armor.maxDex;
        if (v3Copy.armor.armorCheckPenalty !== undefined) obj.acp = v3Copy.armor.armorCheckPenalty;
        if (v3Copy.armor.arcaneSpellFailure !== undefined) obj.asf = v3Copy.armor.arcaneSpellFailure;
      }
      if (v3Copy.item && typeof v3Copy.item === 'object') {
        obj.item = CharStore._fastCloneHistoryVal(v3Copy.item);
        if (v3Copy.item.price !== undefined) { obj.cost = v3Copy.item.price; obj.gpValue = v3Copy.item.price; }
        if (v3Copy.item.casterLevel !== undefined) obj.casterLevel = v3Copy.item.casterLevel;
      }
      if (v3Copy.spell && typeof v3Copy.spell === 'object') {
        obj.spell = CharStore._fastCloneHistoryVal(v3Copy.spell);
        const sp = v3Copy.spell;
        if (sp.school) obj.school = sp.school;
        if (sp.discipline) obj.discipline = sp.discipline;
        if (sp.level !== undefined) obj.level = sp.level;
        else if (Array.isArray(sp.classLevels) && sp.classLevels[0] && sp.classLevels[0].level !== undefined) obj.level = sp.classLevels[0].level;
        if (sp.ppCost !== undefined) { obj.ppCost = sp.ppCost; obj.powerPointsCost = sp.ppCost; }
        if (Array.isArray(sp.components)) obj.components = sp.components.join(', ');
      }
      if (v3Copy.delivery && typeof v3Copy.delivery === 'object') {
        obj.delivery = CharStore._fastCloneHistoryVal(v3Copy.delivery);
        if (v3Copy.delivery.action) { obj.action = v3Copy.delivery.action; obj.castingTime = v3Copy.delivery.action; }
        if (v3Copy.delivery.range) obj.range = v3Copy.delivery.range;
        if (v3Copy.delivery.area) obj.area = v3Copy.delivery.area;
        if (v3Copy.delivery.spellResistance) obj.sr = v3Copy.delivery.spellResistance;
        if (v3Copy.delivery.save && v3Copy.delivery.save.type) {
          obj.save = v3Copy.delivery.save.type === 'None' ? 'None' : (v3Copy.delivery.save.dc || (v3Copy.delivery.save.type + ' ' + String(v3Copy.delivery.save.effect || '').toLowerCase()).trim());
        }
      }
      if (v3Copy.lifecycle && typeof v3Copy.lifecycle === 'object') {
        obj.lifecycle = CharStore._fastCloneHistoryVal(v3Copy.lifecycle);
        if (v3Copy.lifecycle.durationText) obj.duration = v3Copy.lifecycle.durationText;
      }
      if (v3Copy.prerequisites && typeof v3Copy.prerequisites === 'object' && v3Copy.prerequisites.text) {
        obj.prerequisites = CharStore._fastCloneHistoryVal(v3Copy.prerequisites);
        obj.prereq = v3Copy.prerequisites.text;
      }
    };

    if (doc.bodySlots && typeof doc.bodySlots === 'object') {
      if (ctx.slotKey && doc.bodySlots[ctx.slotKey]) {
        applyToObj(doc.bodySlots[ctx.slotKey]);
      } else {
        Object.values(doc.bodySlots).forEach(function (s) {
          if (matchesTarget(s)) applyToObj(s);
        });
      }
    }
    ['weapons', 'gearPool', 'inventory', 'feats', 'specialAbilities', 'homebrewBoons', 'spells', 'knownSpells', 'preparedSpells', 'maneuvers', 'stances', 'psionics', 'incarnum', 'pactMagic', 'shadowMagic', 'truenaming', 'templates'].forEach(function (arrKey) {
      const list = doc[arrKey];
      if (!Array.isArray(list)) return;
      list.forEach(function (entry) {
        if (matchesTarget(entry)) applyToObj(entry);
      });
    });
    [
      doc.psionics && doc.psionics.powers,
      doc.incarnum && doc.incarnum.soulmelds,
      doc.pactMagic && doc.pactMagic.vestiges,
      doc.shadowMagic && doc.shadowMagic.mysteries,
      doc.truenaming && doc.truenaming.utterances
    ].forEach(function (list) {
      if (!Array.isArray(list)) return;
      list.forEach(function (entry) {
        if (matchesTarget(entry)) applyToObj(entry);
      });
    });
    if (ctx.kind === 'weapon' && Array.isArray(doc.weaponSets) && matchName && targetName) {
      doc.weaponSets.forEach(function (ws) {
        if (ws && String(ws.mainWeapon || '').trim().toLowerCase() === matchName) {
          ws.mainWeapon = targetName;
        }
      });
    }
    if (ctx.kind === 'class' && Array.isArray(doc.levelProgression) && typeof ctx.levelIndex === 'number' && doc.levelProgression[ctx.levelIndex]) {
      const row = doc.levelProgression[ctx.levelIndex];
      if (targetName) row.className = targetName;
      row.customEntryId = v3Copy.id;
    }
    if (ctx.kind === 'race' && targetName) {
      doc.race = targetName;
    }
  }

  const _CRAFTER_META_KEYS = {
    _crafterOverride: 1, _snapshot: 1, _srdSnapshot: 1, source: 1, id: 1, baseEntryId: 1, customEntryId: 1,
    createdAt: 1, updatedAt: 1, modifiedAt: 1, _createdAt: 1, _updatedAt: 1, timestamp: 1, ts: 1, origin: 1, schemaVersion: 1
  };
  function _crafterNormalizeForCompare(val) {
    if (Array.isArray(val)) return val.map(_crafterNormalizeForCompare);
    if (val && typeof val === 'object') {
      const out = {};
      Object.keys(val).sort().forEach(function (k) {
        if (_CRAFTER_META_KEYS[k]) return;
        if (val[k] === undefined) return;
        out[k] = _crafterNormalizeForCompare(val[k]);
      });
      return out;
    }
    return val;
  }
  function _crafterEntriesEquivalent(a, b) {
    if (!a || !b) return false;
    try {
      return JSON.stringify(_crafterNormalizeForCompare(a)) === JSON.stringify(_crafterNormalizeForCompare(b));
    } catch (err) {
      return false;
    }
  }

  const StudioBridge = {
    upsertEntry(v3Entry, meta) {
      return CharStore.dispatch({
        type: 'customDb/upsertV3',
        payload: { entry: v3Entry },
        meta: Object.assign({ label: 'Save Studio Entry: ' + ((v3Entry && v3Entry.name) || 'V3 Entry') }, meta || {})
      });
    },
    getCustomDb() {
      const doc = CharStore.getDoc();
      return (doc && Array.isArray(doc.customDb)) ? doc.customDb : [];
    },
    resolveEntity(spec) {
      const q = typeof spec === 'string' ? { name: spec } : (spec || {});
      const doc = CharStore.getDoc() || (typeof root !== 'undefined' ? root.character : null) || {};
      const kind = String(q.kind || '').toLowerCase().trim();
      const rawName = String(q.name || '').trim();
      const cleanName = _stripBoonPrefix(rawName);
      const nameLower = cleanName.toLowerCase();
      const idQuery = q.id ? String(q.id).trim() : '';

      const matchesItem = function (item) {
        if (!item) return false;
        if (typeof item === 'string') {
          return nameLower && _stripBoonPrefix(item).toLowerCase() === nameLower;
        }
        if (idQuery && (item.id === idQuery || item.customEntryId === idQuery || item.baseEntryId === idQuery || item.baseItemId === idQuery)) return true;
        if (nameLower && item.name && _stripBoonPrefix(item.name).toLowerCase() === nameLower) return true;
        return false;
      };

      let overrideEntry = null;
      let resolvedId = idQuery || '';
      let sourceLocation = null;

      // 1. Character-local Copy-on-Write dictionary: character.customEntries?.[id]
      if (doc.customEntries && typeof doc.customEntries === 'object' && !Array.isArray(doc.customEntries)) {
        if (idQuery && doc.customEntries[idQuery]) {
          overrideEntry = doc.customEntries[idQuery];
          resolvedId = idQuery;
          sourceLocation = 'customEntries';
        } else {
          const keys = Object.keys(doc.customEntries);
          for (let i = 0; i < keys.length; i++) {
            const candidate = doc.customEntries[keys[i]];
            if (matchesItem(candidate)) {
              overrideEntry = candidate;
              resolvedId = candidate.id || keys[i];
              sourceLocation = 'customEntries';
              break;
            }
          }
        }
      }

      // 2. Character's own arrays / fields
      let charItem = null;
      const tryList = function (arr, locName) {
        if (charItem || !Array.isArray(arr)) return;
        if (typeof q.index === 'number' && arr[q.index] && (matchesItem(arr[q.index]) || (kind === locName && !idQuery && !nameLower))) {
          charItem = arr[q.index];
          sourceLocation = sourceLocation || locName;
          return;
        }
        for (let i = 0; i < arr.length; i++) {
          if (matchesItem(arr[i])) {
            charItem = arr[i];
            sourceLocation = sourceLocation || locName;
            return;
          }
        }
      };

      if (q.slotKey && doc.bodySlots && doc.bodySlots[q.slotKey]) {
        charItem = doc.bodySlots[q.slotKey];
        sourceLocation = sourceLocation || 'bodySlots';
      }
      if (!charItem && kind === 'class' && Array.isArray(doc.levelProgression)) {
        const lp = (typeof q.levelIndex === 'number' && doc.levelProgression[q.levelIndex]) ? doc.levelProgression[q.levelIndex] : doc.levelProgression.find(function (r) {
          return r && nameLower && String(r.className || '').trim().toLowerCase() === nameLower;
        });
        if (lp && lp.customEntryId && !resolvedId) {
          resolvedId = lp.customEntryId;
        }
        sourceLocation = sourceLocation || 'levelProgression';
      }
      if (!charItem && kind === 'race' && (doc.race || cleanName)) {
        sourceLocation = sourceLocation || 'race';
      }
      if (!charItem && kind === 'domain') {
        sourceLocation = sourceLocation || 'domains';
      }
      if (!charItem && kind === 'boon' && Array.isArray(doc.levelProgression) && typeof q.levelIndex === 'number' && doc.levelProgression[q.levelIndex]) {
        const lp = doc.levelProgression[q.levelIndex];
        const bonuses = [].concat(Array.isArray(lp.otherBonuses) ? lp.otherBonuses : [], Array.isArray(lp.bonusFeats) ? lp.bonusFeats : [], Array.isArray(lp.specials) ? lp.specials : []);
        const hit = bonuses.find(function (b) { return matchesItem(b); });
        if (hit) {
          charItem = typeof hit === 'string'
            ? { id: 'boon_' + _slugifyCrafterId(cleanName), name: cleanName, type: 'Homebrew', benefit: hit, source: 'Homebrew' }
            : hit;
          sourceLocation = sourceLocation || 'levelProgression';
        }
      }
      if (!charItem && doc.bodySlots && typeof doc.bodySlots === 'object') {
        const slots = Object.values(doc.bodySlots);
        for (let i = 0; i < slots.length; i++) {
          if (matchesItem(slots[i])) {
            charItem = slots[i];
            sourceLocation = sourceLocation || 'bodySlots';
            break;
          }
        }
      }
      tryList(doc.weapons, 'weapons');
      tryList(doc.gearPool, 'gearPool');
      tryList(doc.inventory, 'inventory');
      tryList(doc.feats, 'feats');
      tryList(doc.specialAbilities, 'specialAbilities');
      tryList(doc.homebrewBoons, 'homebrewBoons');
      tryList(doc.spells, 'spells');
      tryList(doc.knownSpells, 'knownSpells');
      tryList(doc.preparedSpells, 'preparedSpells');
      tryList(doc.maneuvers, 'maneuvers');
      tryList(doc.stances, 'stances');
      tryList(doc.psionics && doc.psionics.powers ? doc.psionics.powers : doc.psionics, 'psionics');
      tryList(doc.incarnum && doc.incarnum.soulmelds ? doc.incarnum.soulmelds : doc.incarnum, 'incarnum');
      tryList(doc.pactMagic && doc.pactMagic.vestiges ? doc.pactMagic.vestiges : doc.pactMagic, 'pactMagic');
      tryList(doc.shadowMagic && doc.shadowMagic.mysteries ? doc.shadowMagic.mysteries : doc.shadowMagic, 'shadowMagic');
      tryList(doc.truenaming && doc.truenaming.utterances ? doc.truenaming.utterances : doc.truenaming, 'truenaming');
      tryList(doc.templates, 'templates');

      if (typeof charItem === 'string') {
        const cleanItemStr = _stripBoonPrefix(charItem);
        const pm = cleanItemStr.replace(/\s*\((?:ex|su|sp|na)\)\s*$/i, '').match(/^(.+?)\s*\(([^)]+)\)\s*$/);
        charItem = {
          id: resolvedId || null,
          name: cleanItemStr,
          choice: pm && pm[2] ? pm[2].trim() : undefined,
          type: _srdTypeForKind(kind) || 'Feature'
        };
      }

      // 3. masterDb (character customDb / campaign DB)
      let masterEntry = null;
      const dbList = (typeof root !== 'undefined' && Array.isArray(root.masterDb))
        ? root.masterDb
        : (Array.isArray(doc.customDb) ? doc.customDb : []);
      for (let i = 0; i < dbList.length; i++) {
        if (matchesItem(dbList[i])) {
          masterEntry = dbList[i];
          break;
        }
      }

      // 4. Official SrdCompendium
      const srdEntry = _findInSrdCompendium(
        idQuery || (charItem && (charItem.baseEntryId || charItem.baseItemId || charItem.id)) || (overrideEntry && (overrideEntry.baseEntryId || overrideEntry.id)),
        cleanName || (charItem && charItem.name) || (masterEntry && masterEntry.name) || (overrideEntry && overrideEntry.name),
        kind
      );

      // 4.5. Fallback search in active/all Classes' `features` map for Class Features (`cab-*`)
      let classFeatureEntry = null;
      if (!srdEntry && (cleanName || idQuery)) {
        const comp = typeof root !== 'undefined' ? root.SrdCompendium : null;
        const re = typeof root !== 'undefined' ? root.RuleEngine : null;
        const normAbilityKey = function (s) {
          return String(s || '')
            .toLowerCase()
            .replace(/\s*\((?:ex|su|sp|na)\)\s*/gi, ' ')
            .replace(/\s*\+\d+(?:d\d+)?.*$/i, '')
            .replace(/[^a-z0-9]+/g, ' ')
            .trim();
        };
        const targetNorm = normAbilityKey(cleanName || (charItem && charItem.name) || '');
        const candidateClasses = [];
        const seenClsNames = new Set();
        const pushCls = function (clsObj) {
          if (!clsObj || typeof clsObj !== 'object') return;
          const k = String(clsObj.id || clsObj.name || '').toLowerCase().trim();
          if (k && !seenClsNames.has(k)) {
            seenClsNames.add(k);
            candidateClasses.push(clsObj);
          }
        };
        if (Array.isArray(doc.levelProgression) && re && typeof re.getClassDef === 'function') {
          doc.levelProgression.forEach(function (row) {
            if (row && (row.className || row.class)) {
              pushCls(re.getClassDef(row.className || row.class, doc));
            }
          });
        }
        if (comp && typeof comp.getAllClasses === 'function') {
          if (typeof comp.ensureChunkLoaded === 'function') {
            comp.ensureChunkLoaded('srd_classes_splat.json');
          }
          const allCls = comp.getAllClasses() || [];
          allCls.forEach(pushCls);
        }
        for (let ci = 0; ci < candidateClasses.length && !classFeatureEntry; ci++) {
          const cls = candidateClasses[ci];
          let levelEntries = [];
          if (cls && cls.progression && Array.isArray(cls.progression.levels)) {
            levelEntries = cls.progression.levels.map(function (lv) { return { lvl: lv.level, list: Array.isArray(lv.features) ? lv.features : [] }; });
          } else if (cls && cls.features && typeof cls.features === 'object') {
            levelEntries = Object.keys(cls.features).map(function (k) { return { lvl: k, list: Array.isArray(cls.features[k]) ? cls.features[k] : [] }; });
          }
          for (let li = 0; li < levelEntries.length && !classFeatureEntry; li++) {
            const lvl = levelEntries[li].lvl;
            const fArr = levelEntries[li].list;
            for (let fi = 0; fi < fArr.length; fi++) {
              const f = fArr[fi];
              if (!f) continue;
              const fObj = typeof f === 'string' ? { name: f } : f;
              const fId = String(fObj.refId || fObj.id || '').trim();
              const fName = String(fObj.name || '').trim();
              const isMatch = (idQuery && fId && fId.toLowerCase() === idQuery.toLowerCase()) ||
                (cleanName && fName.toLowerCase() === cleanName.toLowerCase()) ||
                (targetNorm && normAbilityKey(fName) === targetNorm);
              if (isMatch) {
                const linkedCab = (fId && comp && typeof comp.getById === 'function') ? comp.getById(fId) : null;
                const slug = _slugifyCrafterId(fName.replace(/\s*\((?:ex|su|sp|na)\)\s*$/i, '')).replace(/_/g, '-');
                const rawSrc = String((linkedCab && linkedCab.source) || cls.source || 'PHB').trim();
                const expandedSrc = _SOURCE_BOOK_NAMES[rawSrc.toLowerCase()] || rawSrc;
                const summaryText = (linkedCab && (linkedCab.shortDescription || linkedCab.text || linkedCab.benefit || linkedCab.description)) || fObj.text || fObj.summary || fObj.benefit || fObj.description || '';
                classFeatureEntry = Object.assign({}, linkedCab || {}, {
                  id: (linkedCab && linkedCab.id) || fId || ('cab-' + slug),
                  name: (linkedCab && linkedCab.name) || fName,
                  type: 'ClassAbility',
                  blueprint: 'feat',
                  featKind: 'classAbility',
                  abilityType: String((linkedCab && linkedCab.abilityType) || fObj.abilityType || fObj.type || 'Ex').toLowerCase(),
                  source: expandedSrc + ' (' + (cls.name || 'Class') + ' Level ' + lvl + ')',
                  shortDescription: summaryText,
                  text: summaryText,
                  effects: (linkedCab && Array.isArray(linkedCab.effects) && linkedCab.effects.length > 0)
                    ? linkedCab.effects
                    : (Array.isArray(fObj.effects) ? fObj.effects : [])
                });
                break;
              }
            }
          }
        }
      }

      if (!overrideEntry && doc.customEntries && typeof doc.customEntries === 'object' && !Array.isArray(doc.customEntries)) {
        const lookupId = (charItem && (charItem.customEntryId || charItem.id || charItem.baseItemId)) || (srdEntry && srdEntry.id) || (classFeatureEntry && classFeatureEntry.id) || '';
        if (lookupId && doc.customEntries[lookupId]) {
          overrideEntry = doc.customEntries[lookupId];
          resolvedId = overrideEntry.id || lookupId;
          sourceLocation = 'customEntries';
        }
      }

      let entry = null;
      if (overrideEntry) {
        entry = CharStore._fastCloneHistoryVal(overrideEntry);
      } else if (charItem && typeof charItem === 'object') {
        const baseObj = srdEntry || masterEntry || classFeatureEntry;
        if (baseObj) {
          const clonedBase = CharStore._fastCloneHistoryVal(baseObj);
          const clonedChar = CharStore._fastCloneHistoryVal(charItem);
          entry = Object.assign({}, clonedBase, clonedChar);
          if ((!Array.isArray(clonedChar.effects) || clonedChar.effects.length === 0) && Array.isArray(clonedBase.effects) && clonedBase.effects.length > 0) {
            entry.effects = clonedBase.effects;
          }
          if ((!clonedChar.source || clonedChar.source === 'Custom') && clonedBase.source) {
            entry.source = clonedBase.source;
          }
          if (!clonedChar.id && clonedBase.id) {
            entry.id = clonedBase.id;
          }
        } else {
          entry = CharStore._fastCloneHistoryVal(charItem);
        }
        sourceLocation = sourceLocation || 'character';
      } else if (masterEntry) {
        entry = CharStore._fastCloneHistoryVal(masterEntry);
        sourceLocation = 'masterDb';
      } else if (srdEntry) {
        entry = CharStore._fastCloneHistoryVal(srdEntry);
        sourceLocation = 'srd';
      } else if (classFeatureEntry) {
        entry = CharStore._fastCloneHistoryVal(classFeatureEntry);
        sourceLocation = 'srd';
      } else if (cleanName) {
        entry = {
          id: resolvedId || ((kind || 'entry') + '_' + _slugifyCrafterId(cleanName)),
          name: cleanName,
          type: _srdTypeForKind(kind) || 'Feature',
          source: kind === 'boon' ? 'Homebrew' : 'Custom'
        };
        sourceLocation = 'synthetic';
      }

      if (entry && (entry.type === 'ClassAbility' || String(entry.id || '').startsWith('cab-'))) {
        if (!entry.blueprint) entry.blueprint = 'feat';
        if (!entry.featKind) entry.featKind = 'classAbility';
        const rawEntrySrc = String(entry.source || '').trim().toLowerCase();
        if (_SOURCE_BOOK_NAMES[rawEntrySrc]) {
          entry.source = _SOURCE_BOOK_NAMES[rawEntrySrc];
        }
      }

      if (entry && !resolvedId) {
        resolvedId = entry.id || entry.baseEntryId || ((kind || 'entry') + '_' + _slugifyCrafterId(entry.name || cleanName));
        if (!entry.id) entry.id = resolvedId;
      }

      const effSrdBase = srdEntry || classFeatureEntry || null;
      const hasCustomLayer = Boolean(overrideEntry || (entry && entry.schemaVersion === 3 && entry._crafterOverride));
      let customKind = null;
      if (hasCustomLayer) {
        if (!effSrdBase) customKind = 'homebrew';
        else customKind = _crafterEntriesEquivalent(entry, effSrdBase) ? 'snapshot' : 'override';
      }
      return {
        entry: entry,
        resolvedId: resolvedId || null,
        kind: kind || null,
        sourceLocation: sourceLocation,
        customKind: customKind,
        isCustomOverride: customKind === 'override' || customKind === 'homebrew',
        hasSrdBase: Boolean(effSrdBase),
        srdBaseEntry: effSrdBase ? CharStore._fastCloneHistoryVal(effSrdBase) : null
      };
    },
    toV3CrafterDraft(entry, kind) {
      if (!entry || typeof entry !== 'object') {
        const k = String(kind || 'feat').toLowerCase().trim();
        return {
          schemaVersion: 3,
          blueprint: k === 'weapon' ? 'weapon' : (k === 'armor' || k === 'shield' ? 'armor' : (k === 'spell' || k === 'maneuver' ? 'spell' : (k === 'class' ? 'class' : (k === 'race' || k === 'template' ? 'race' : (k === 'monster' || k === 'companion' ? 'monster' : 'feat'))))),
          id: 'crafted_' + Date.now(),
          name: 'New Crafted Rule',
          source: 'Homebrew',
          text: '',
          effects: []
        };
      }
      if (entry.schemaVersion === 3) {
        const cloned = CharStore._fastCloneHistoryVal(entry);
        if (!cloned.baseEntryId && (entry.baseItemId || entry.id)) {
          cloned.baseEntryId = entry.baseEntryId || entry.baseItemId || entry.id;
        }
        if (!cloned.origin && entry.id && !entry._crafterOverride) {
          cloned.origin = {
            mode: 'override',
            srdId: entry.id,
            srdName: entry.name || '',
            srdType: entry.type || kind || ''
          };
        }
        return cloned;
      }
      const k = String(kind || entry.type || entry.category || 'feat').toLowerCase().trim();
      const entryTypeLow = String(entry.type || '').toLowerCase().trim();
      const hasRealSlot = Boolean(entry.slot && String(entry.slot).toLowerCase() !== 'none');
      const isSpellLike = Boolean(
        entry.learnedAt
        || ['spell', 'power', 'maneuver', 'invocation', 'soulmeld', 'vestige', 'mystery', 'utterance'].includes(entryTypeLow)
        || k.includes('spell') || k.includes('maneuver') || k.includes('psionic') || k.includes('power')
        || k.includes('incarnum') || k.includes('soulmeld') || k.includes('pact') || k.includes('vestige')
        || k.includes('shadow') || k.includes('mystery') || k.includes('truename') || k.includes('utterance') || k.includes('invocation')
      );
      let blueprint = 'feat';
      if (isSpellLike) blueprint = 'spell';
      else if (k.includes('monster') || k.includes('companion') || entryTypeLow === 'monster' || entry.monster) blueprint = 'monster';
      else if (k.includes('weapon') || entryTypeLow === 'weapon' || entry.weapon || (entry.damage && entry.crit)) blueprint = 'weapon';
      else if (k.includes('armor') || k.includes('shield') || entryTypeLow === 'armor' || entryTypeLow === 'shield' || (entry.armor && entry.armor.armorBonus !== undefined) || entry.armorBonus !== undefined) blueprint = 'armor';
      else if (k.includes('item') || k.includes('wondrous') || k.includes('ring') || k.includes('rod') || k.includes('staff') || k.includes('wand') || entryTypeLow === 'magicitem' || entryTypeLow === 'consumable' || hasRealSlot || entry.gpValue !== undefined || entry.cost !== undefined) blueprint = 'wondrous';
      else if (k.includes('race') || k.includes('template') || entryTypeLow === 'race' || entryTypeLow === 'template') blueprint = 'race';
      else if (k.includes('class') || entryTypeLow === 'class') blueprint = 'class';
      else if (k.includes('buff')) blueprint = 'buff';

      const effects = [];
      if (Array.isArray(entry.effects)) {
        entry.effects.forEach(function (ef) {
          if (ef) effects.push(CharStore._fastCloneHistoryVal(ef));
        });
      }
      _convertRuleFlagsToV3Blocks(entry.ruleFlags).forEach(function (fb) { effects.push(fb); });
      const thpBlk = _convertTempHpToV3Block(entry.tempHpFormula);
      if (thpBlk) effects.push(thpBlk);

      const schoolLow = String(entry.school || entry.category || '').toLowerCase().trim();
      const srdTypeLabel = entry.type || (blueprint.charAt(0).toUpperCase() + blueprint.slice(1));
      const out = {
        schemaVersion: 3,
        blueprint: blueprint,
        id: entry.id || ('crafted_' + _slugifyCrafterId(entry.name)),
        baseEntryId: entry.baseEntryId || entry.baseItemId || entry.id || null,
        origin: entry.id ? { mode: 'override', srdId: entry.id, srdName: entry.name || '', srdType: srdTypeLabel } : { mode: 'new', srdId: '', srdName: '', srdType: '' },
        name: entry.name || 'Crafted Entry',
        source: entry.source || 'Official SRD',
        tags: Array.isArray(entry.tags) ? entry.tags.filter(function (tg) {
          const tl = String(tg || '').toLowerCase();
          return tl !== 'spell' && !(blueprint === 'spell' && schoolLow && tl === schoolLow);
        }) : [],
        text: _stripHtmlText(entry.benefit || entry.description || entry.text || entry.summary || entry.shortDescription || ''),
        effects: effects
      };

      if (entry.prereq || entry.prerequisites) {
        out.prerequisites = typeof entry.prerequisites === 'object' && !Array.isArray(entry.prerequisites)
          ? CharStore._fastCloneHistoryVal(entry.prerequisites)
          : { all: [], text: String(entry.prereq || entry.prerequisites || '') };
      }

      if (blueprint === 'weapon' || blueprint === 'armor' || blueprint === 'wondrous') {
        if (entry.baseItemId) out.baseItemId = entry.baseItemId;
        if (entry.material) out.material = entry.material;
        if (entry.enhancementBonus !== undefined) out.enhancementBonus = Number(entry.enhancementBonus) || 0;
        if (Array.isArray(entry.enhancements)) out.enhancements = entry.enhancements.slice();
        if (blueprint === 'weapon') {
          out.weapon = {
            category: entry.category || (entry.weapon && entry.weapon.category) || 'Martial',
            handedness: entry.handedness || (entry.weapon && entry.weapon.handedness) || 'One-Handed',
            damageDice: (entry.weapon && entry.weapon.damageDice) || entry.dice || '1d8',
            dmgType: (entry.weapon && (entry.weapon.dmgType || entry.weapon.damageType)) || entry.dmgType || 'Slashing',
            baseCritRange: (entry.weapon && entry.weapon.baseCritRange) || entry.critRange || 20,
            critMultiplier: (entry.weapon && entry.weapon.critMultiplier) || entry.critMult || 2,
            rangeIncrement: entry.range ? (parseInt(String(entry.range), 10) || null) : ((entry.weapon && entry.weapon.rangeIncrement) || entry.rangeIncrement || null)
          };
        } else if (blueprint === 'armor') {
          out.armor = {
            armorType: (entry.armor && entry.armor.armorType) || entry.armorType || entry.category || 'Light',
            armorBonus: Number((entry.armor && entry.armor.armorBonus) ?? entry.armorBonus) || 0,
            maxDex: (entry.armor && entry.armor.maxDex !== undefined) ? entry.armor.maxDex : (entry.maxDex !== undefined ? entry.maxDex : null),
            armorCheckPenalty: Number((entry.armor && entry.armor.armorCheckPenalty !== undefined) ? entry.armor.armorCheckPenalty : (entry.acp !== undefined ? entry.acp : (entry.checkPenalty !== undefined ? entry.checkPenalty : entry.armorCheckPenalty))) || 0,
            arcaneSpellFailure: Number((entry.armor && entry.armor.arcaneSpellFailure !== undefined) ? entry.armor.arcaneSpellFailure : (entry.asf !== undefined ? entry.asf : (entry.spellFailure !== undefined ? entry.spellFailure : entry.arcaneSpellFailure))) || 0
          };
        } else {
          out.item = {
            subtype: entry.subtype || 'Wondrous Item',
            slot: (entry.slot && entry.slot !== 'None') ? entry.slot : 'Slotless',
            price: Number(entry.price !== undefined ? entry.price : (entry.cost !== undefined ? entry.cost : entry.gpValue)) || 0,
            cl: Number(entry.cl !== undefined ? entry.cl : entry.casterLevel) || 1
          };
        }
      } else if (blueprint === 'spell') {
        let sys = 'spell';
        if (k.includes('maneuver') || entryTypeLow === 'maneuver') sys = 'maneuver';
        else if (k.includes('psionic') || k.includes('power') || entryTypeLow === 'power') sys = 'psionic';
        else if (k.includes('incarnum') || k.includes('soulmeld') || entryTypeLow === 'soulmeld') sys = 'soulmeld';
        else if (k.includes('pact') || k.includes('vestige') || entryTypeLow === 'vestige') sys = 'vestige';
        else if (k.includes('shadow') || k.includes('mystery') || entryTypeLow === 'mystery') sys = 'mystery';
        else if (k.includes('truename') || k.includes('utterance') || entryTypeLow === 'utterance') sys = 'utterance';
        else if (k.includes('invocation') || entryTypeLow === 'invocation') sys = 'invocation';

        const classAbbr = { Wizard: 'Sor/Wiz', Sorcerer: 'Sor/Wiz', Cleric: 'Clr', Druid: 'Drd', Bard: 'Brd', Paladin: 'Pal', Ranger: 'Rgr' };
        const classLevels = [];
        const seenCls = {};
        if (entry.learnedAt && entry.learnedAt.class) {
          Object.keys(entry.learnedAt.class).forEach(function (clsKey) {
            const abbr = classAbbr[clsKey] || clsKey;
            if (seenCls[abbr] === undefined) {
              seenCls[abbr] = entry.learnedAt.class[clsKey];
              classLevels.push({ class: abbr, level: Number(entry.learnedAt.class[clsKey]) || 1 });
            }
          });
        }
        if (entry.learnedAt && entry.learnedAt.domain) {
          Object.keys(entry.learnedAt.domain).forEach(function (domKey) {
            classLevels.push({ class: domKey, level: Number(entry.learnedAt.domain[domKey]) || 1 });
          });
        }
        if (!classLevels.length) {
          classLevels.push({ class: 'Sor/Wiz', level: entry.level !== undefined ? Number(entry.level) : 1 });
        }
        const rawDescs = Array.isArray(entry.descriptors)
          ? entry.descriptors
          : String(entry.descriptors || '').split(/,\s*|\s+or\s+/).map(function (d) { return d.trim(); }).filter(Boolean);
        const normDescs = rawDescs.map(function (d) {
          return d.split('-').map(function (p) { return p ? p.charAt(0).toUpperCase() + p.slice(1).toLowerCase() : p; }).join('-');
        });
        out.spell = {
          system: sys,
          school: entry.school || entry.category || 'Universal',
          discipline: entry.discipline || '',
          classLevels: classLevels,
          components: Array.isArray(entry.components) ? entry.components.slice() : ['V', 'S'],
          descriptors: normDescs,
          level: entry.level !== undefined ? Number(entry.level) : 1,
          ppCost: entry.ppCost !== undefined ? Number(entry.ppCost) : (entry.powerPointsCost !== undefined && entry.powerPointsCost !== null ? Number(entry.powerPointsCost) : undefined)
        };
        const actionMap = { standard: 'Standard', free: 'Free', swift: 'Swift', immediate: 'Immediate', full: 'Full-Round', move: 'Move', '1': 'Full-Round' };
        const rangeMap = { close: 'Close (25 ft. + 5 ft./2 levels)', medium: 'Medium (100 ft. + 10 ft./level)', long: 'Long (400 ft. + 40 ft./level)', touch: 'Touch', personal: 'Personal', unlimited: 'Unlimited' };
        const rawAction = String(entry.castingTime || entry.initiationAction || 'standard').toLowerCase().split(/[\s-]/)[0];
        const rawRange = String(entry.range || '').trim();
        const saveRaw = String(entry.save || entry.savingThrow || '').trim();
        const srRaw = entry.sr === true ? (/harmless/i.test(saveRaw) ? 'Yes (harmless)' : 'Yes') : (entry.sr === false ? 'No' : (entry.spellResistance || 'Yes'));
        out.delivery = {
          action: actionMap[rawAction] || 'Standard',
          range: rangeMap[rawRange.toLowerCase()] || rawRange || null,
          area: entry.area || entry.target || null,
          spellResistance: srRaw
        };
        if (saveRaw && !/^none/i.test(saveRaw)) {
          const svTypeM = saveRaw.match(/Fortitude|Reflex|Will/i);
          const svType = svTypeM ? (svTypeM[0].charAt(0).toUpperCase() + svTypeM[0].slice(1).toLowerCase()) : 'Will';
          const svEff = /half/i.test(saveRaw) ? 'Half' : (/partial/i.test(saveRaw) ? 'Partial' : (/harmless/i.test(saveRaw) ? 'Negates (harmless)' : (/disbelief/i.test(saveRaw) ? 'Disbelief' : 'Negates')));
          out.delivery.save = { type: svType, effect: svEff };
        }
        const durStr = String(entry.duration || '').trim();
        const dismissible = /\(\s*D\s*\)/i.test(durStr);
        const cleanDur = durStr.replace(/\s*\(\s*D\s*\)\s*/gi, '').trim();
        let durCode = 'instant';
        if (!cleanDur || /instant/i.test(cleanDur)) durCode = 'instant';
        else if (/permanent/i.test(cleanDur)) durCode = 'permanent';
        else if (/10 min\.?\s*\/\s*level/i.test(cleanDur)) durCode = 'tenMinPerLevel';
        else if (/rounds?\s*\/\s*level/i.test(cleanDur)) durCode = 'roundsPerLevel';
        else if (/min(ute)?s?\.?\s*\/\s*level/i.test(cleanDur)) durCode = 'minPerLevel';
        else if (/hours?\s*\/\s*level/i.test(cleanDur)) durCode = 'hourPerLevel';
        else durCode = 'text';
        out.lifecycle = {
          usage: sys === 'spell' ? { mode: 'spellSlot', slotLevel: classLevels[0] ? classLevels[0].level : (Number(entry.level) || 1) } : { mode: 'atwill' },
          duration: durCode,
          durationText: cleanDur || 'Instantaneous',
          dismissible: dismissible
        };
      } else if (blueprint === 'race') {
        out.race = {
          kind: k.includes('template') ? 'template' : 'race',
          size: entry.size || 'Medium',
          creatureType: entry.creatureType || 'Humanoid',
          speed: Number(entry.speed) || 30,
          levelAdjustment: Number(entry.levelAdjustment !== undefined ? entry.levelAdjustment : entry.la) || 0
        };
      }
      return out;
    },
    saveFromCrafter(v3Entry, opts) {
      const options = opts || {};
      const saveScope = options.saveScope === 'campaign' ? 'campaign' : 'character';
      const originalId = options.originalId || null;
      const context = options.context || {};
      if (!v3Entry || typeof v3Entry !== 'object' || !v3Entry.name) {
        return { ok: false, reason: 'invalid_entry' };
      }
      const copy = CharStore._fastCloneHistoryVal(v3Entry);
      copy.schemaVersion = 3;
      const targetId = copy.id || originalId || ('crafted_' + _slugifyCrafterId(copy.name));
      copy.id = targetId;
      if (originalId && !copy.baseEntryId) {
        copy.baseEntryId = originalId;
      }

      if (saveScope === 'character') {
        const doc = CharStore.getDoc();
        if (!doc) return { ok: false, reason: 'no_character' };
        const srdBaseForSave = _findInSrdCompendium(originalId || targetId, '', '');
        if (srdBaseForSave && _crafterEntriesEquivalent(copy, srdBaseForSave)) {
          // Identical to the official SRD entry: store nothing (drop any stale override).
          StudioBridge.resetCustomEntry(originalId || targetId, { silent: true });
          if (originalId && originalId !== targetId) StudioBridge.resetCustomEntry(targetId, { silent: true });
          return { ok: true, saveScope: 'character', id: targetId, entry: srdBaseForSave, unchanged: true };
        }
        copy._crafterOverride = true;
        if (!doc.customEntries || typeof doc.customEntries !== 'object' || Array.isArray(doc.customEntries)) {
          doc.customEntries = {};
        }
        doc.customEntries[targetId] = copy;
        if (originalId && originalId !== targetId) {
          doc.customEntries[originalId] = copy;
        }
        _syncCharacterTargetWithV3(doc, copy, originalId, context);
        StudioBridge.upsertEntry(copy, { label: 'Apply Crafted Rules: ' + copy.name, persist: false });
        if (typeof root !== 'undefined') {
          if (root.RuleEngine && root.RuleEngine.DND35_CLASS_DEFS) root.RuleEngine.DND35_CLASS_DEFS = {};
          root._customClassCacheVer = (root._customClassCacheVer || 0) + 1;
          if ((copy.blueprint === 'class' || copy.type === 'Class') && typeof root.syncCustomClassesToRuleEngine === 'function') {
            root.syncCustomClassesToRuleEngine();
          }
          if ((copy.blueprint === 'domain' || copy.type === 'Domain') && typeof root.syncClericDomainsToCharacterSpecialAbilities === 'function') {
            root.syncClericDomainsToCharacterSpecialAbilities();
          }
        }
        CharStore.recompute('crafter');
        if (typeof root !== 'undefined' && typeof root.saveStateToStorage === 'function') {
          root.saveStateToStorage(true);
        }
        if (typeof root !== 'undefined' && typeof root.renderAll === 'function') {
          root.renderAll({ skipRecompute: true });
        }
        _showCrafterToast('Applied Crafted Rules to Character');
        return { ok: true, saveScope: 'character', id: targetId, entry: copy };
      }

      // saveScope === 'campaign'
      if (typeof root !== 'undefined' && Array.isArray(root.masterDb)) {
        const idx = root.masterDb.findIndex(function (e) { return e && e.id === targetId; });
        if (idx >= 0) root.masterDb[idx] = copy;
        else root.masterDb.unshift(copy);
      }
      if (typeof localStorage !== 'undefined') {
        try {
          const raw = localStorage.getItem('dnd35_custom_db');
          const parsed = raw ? JSON.parse(raw) : [];
          const list = Array.isArray(parsed) ? parsed : [];
          const exIdx = list.findIndex(function (e) { return e && (e.id === targetId || (originalId && e.id === originalId)); });
          if (exIdx >= 0) list[exIdx] = copy;
          else list.unshift(copy);
          localStorage.setItem('dnd35_custom_db', JSON.stringify(list));
        } catch (err) {
          console.warn('StudioBridge campaign library storage error:', err);
        }
      }
      const doc = CharStore.getDoc();
      if (doc) {
        StudioBridge.upsertEntry(copy, { label: 'Campaign Rule Crafter: ' + copy.name, persist: false });
        if (typeof root !== 'undefined') {
          if (root.RuleEngine && root.RuleEngine.DND35_CLASS_DEFS) root.RuleEngine.DND35_CLASS_DEFS = {};
          root._customClassCacheVer = (root._customClassCacheVer || 0) + 1;
          if ((copy.blueprint === 'class' || copy.type === 'Class') && typeof root.syncCustomClassesToRuleEngine === 'function') {
            root.syncCustomClassesToRuleEngine();
          }
          if ((copy.blueprint === 'domain' || copy.type === 'Domain') && typeof root.syncClericDomainsToCharacterSpecialAbilities === 'function') {
            root.syncClericDomainsToCharacterSpecialAbilities();
          }
        }
        CharStore.recompute('crafter');
        if (typeof root !== 'undefined' && typeof root.saveStateToStorage === 'function') {
          root.saveStateToStorage(true);
        }
        if (typeof root !== 'undefined' && typeof root.renderAll === 'function') {
          root.renderAll({ skipRecompute: true });
        }
      }
      _showCrafterToast('Saved to Campaign Rule Crafter Library');
      return { ok: true, saveScope: 'campaign', id: targetId, entry: copy };
    },
    resetCustomEntry(id, opts) {
      const resetOpts = opts || {};
      const targetId = String(id || '').trim();
      const doc = CharStore.getDoc();
      if (!doc || !targetId) return false;
      let removed = false;
      if (doc.customEntries && typeof doc.customEntries === 'object') {
        if (doc.customEntries[targetId]) {
          delete doc.customEntries[targetId];
          removed = true;
        }
        Object.keys(doc.customEntries).forEach(function (k) {
          const val = doc.customEntries[k];
          if (val && (val.id === targetId || val.baseEntryId === targetId)) {
            delete doc.customEntries[k];
            removed = true;
          }
        });
      }
      if (Array.isArray(doc.customDb)) {
        const nextDb = doc.customDb.filter(function (e) {
          if (!e) return false;
          const matches = (e.id === targetId || e.baseEntryId === targetId) && (e._crafterOverride || e.schemaVersion === 3);
          if (matches) removed = true;
          return !matches;
        });
        doc.customDb = nextDb;
        if (typeof root !== 'undefined') root.masterDb = nextDb;
      }
      if (typeof root !== 'undefined') {
        if (root.RuleEngine && root.RuleEngine.DND35_CLASS_DEFS) root.RuleEngine.DND35_CLASS_DEFS = {};
        root._customClassCacheVer = (root._customClassCacheVer || 0) + 1;
        if (typeof root.syncCustomClassesToRuleEngine === 'function') root.syncCustomClassesToRuleEngine();
        if (typeof root.syncClericDomainsToCharacterSpecialAbilities === 'function') root.syncClericDomainsToCharacterSpecialAbilities();
      }
      CharStore.recompute('crafter');
      if (typeof root !== 'undefined' && typeof root.saveStateToStorage === 'function') {
        root.saveStateToStorage(true);
      }
      if (typeof root !== 'undefined' && typeof root.renderAll === 'function') {
        root.renderAll({ skipRecompute: true });
      }
      if (!resetOpts.silent) {
        _showCrafterToast(resetOpts.homebrew ? 'Homebrew entry deleted' : 'Restored Official SRD Rules', 'reset');
      }
      return removed;
    }
  };
  CharStore.StudioBridge = StudioBridge;

  CharStore.registerReducer('notes/add', function (doc, action, stateObj) {
    const p = (action && action.payload) || {};
    const content = String(p.content != null ? p.content : (p.text != null ? p.text : '')).trim();
    if (!content) {
      setStoreOutcome(stateObj, { status: 'invalid_payload', message: 'Note content cannot be empty.' });
      return doc;
    }
    const base = Array.isArray(doc.smartNotes)
      ? doc.smartNotes.slice()
      : (Array.isArray(doc.notesList) ? doc.notesList.slice() : []);
    const nowIso = new Date().toISOString();
    const note = {
      id: String(p.id || `note-${Date.now()}-${Math.floor(Math.random() * 1000)}`),
      title: String(p.title || 'Session Note').trim() || 'Session Note',
      content,
      createdAt: p.createdAt || nowIso,
      tags: Array.isArray(p.tags) ? p.tags.slice() : []
    };
    base.unshift(note);
    doc.smartNotes = base;
    doc.notesList = base;
    doc._notesUpdatedAt = nowIso;
    setStoreOutcome(stateObj, { status: 'ok', noteId: note.id });
    return doc;
  });

  CharStore.registerReducer('notes/delete', function (doc, action, stateObj) {
    const p = (action && action.payload) || {};
    const base = Array.isArray(doc.smartNotes)
      ? doc.smartNotes.slice()
      : (Array.isArray(doc.notesList) ? doc.notesList.slice() : []);
    const hasId = p.id !== undefined && p.id !== null && String(p.id).trim() !== '';
    let idx = -1;
    if (hasId) {
      idx = base.findIndex(n => n && String(n.id) === String(p.id));
    } else if (p.index !== undefined && p.index !== null && Number.isInteger(Number(p.index)) && Number(p.index) >= 0 && Number(p.index) < base.length) {
      idx = Number(p.index);
    }
    if (idx < 0 || !base[idx]) {
      setStoreOutcome(stateObj, { status: 'not_found', message: 'Note not found.' });
      return doc;
    }
    const [removed] = base.splice(idx, 1);
    doc.smartNotes = base;
    doc.notesList = base;
    doc._notesUpdatedAt = new Date().toISOString();
    setStoreOutcome(stateObj, { status: 'ok', deletedId: removed?.id || null });
    return doc;
  });

  // Atomic Level Up Reducer (single transaction, single undo entry, multiclass-safe seeding)
  CharStore.registerReducer('progression/levelUp', function (doc, action, stateObj) {
    const p = (action && action.payload) || {};
    if (!doc || typeof doc !== 'object') {
      setStoreOutcome(stateObj, { status: 'invalid_payload' });
      return doc;
    }
    const clsName = String(p.className || p.classEntry?.name || '').trim();
    if (!clsName) {
      setStoreOutcome(stateObj, { status: 'invalid_payload', message: 'Class name is required for level up.' });
      return doc;
    }
    if (!Array.isArray(doc.levelProgression)) doc.levelProgression = [];
    const prog = doc.levelProgression;

    // Prepare legacy seeded rows locally BEFORE mutating doc (so cap aborts leave doc untouched)
    const seededRows = [];
    const curLvl = Math.max(0, Number(doc.level) || 0);
    if (prog.length === 0 && curLvl >= 1) {
      const SEED_CLASS_DEFAULTS = {
        barbarian: { hd: 'd12', sp: 4 }, warblade: { hd: 'd12', sp: 4 },
        fighter: { hd: 'd10', sp: 2 }, paladin: { hd: 'd10', sp: 2 }, crusader: { hd: 'd10', sp: 4 },
        cleric: { hd: 'd8', sp: 2 }, druid: { hd: 'd8', sp: 4 }, monk: { hd: 'd8', sp: 4 }, ranger: { hd: 'd8', sp: 6 }, swordsage: { hd: 'd8', sp: 6 },
        rogue: { hd: 'd6', sp: 8 }, bard: { hd: 'd6', sp: 6 },
        wizard: { hd: 'd4', sp: 2 }, sorcerer: { hd: 'd4', sp: 2 }
      };
      const parsedPairs = [];
      if (doc.classLevels && typeof doc.classLevels === 'object' && !Array.isArray(doc.classLevels)) {
        Object.entries(doc.classLevels).forEach(([k, v]) => {
          const cnt = Math.max(0, Number(v) || 0);
          if (String(k || '').trim() && cnt > 0) {
            const label = String(k).trim().split(/\s+/).map((w, idx) => {
              const low = w.toLowerCase();
              if (idx > 0 && (low === 'of' || low === 'the' || low === 'and')) return low;
              return low.charAt(0).toUpperCase() + low.slice(1);
            }).join(' ');
            parsedPairs.push({ name: label, count: cnt });
          }
        });
      }
      const rawClasses = String(doc.classes || '').trim();
      if (parsedPairs.length === 0 && rawClasses) {
        rawClasses.split('/').forEach(part => {
          const seg = part.trim();
          const m = seg.match(/^(.+?)\s+(\d+)$/);
          if (m) parsedPairs.push({ name: m[1].trim(), count: Math.max(1, Number(m[2]) || 1) });
          else if (seg) parsedPairs.push({ name: seg, count: curLvl });
        });
      }
      if (parsedPairs.length === 0) parsedPairs.push({ name: clsName, count: curLvl });
      const totalSeeded = parsedPairs.reduce((s, x) => s + x.count, 0) || curLvl;
      const perLvlHp = Number(doc.hp?.max) ? Math.max(1, Math.round(Number(doc.hp.max) / totalSeeded)) : 8;
      let lvlNum = 1;
      parsedPairs.forEach(pair => {
        const def = SEED_CLASS_DEFAULTS[pair.name.toLowerCase()] || { hd: 'd8', sp: 2 };
        for (let i = 0; i < pair.count; i++) {
          seededRows.push({
            level: lvlNum++,
            active: true,
            className: pair.name,
            hd: def.hd,
            hpGain: perLvlHp,
            skillPts: def.sp,
            feats: [],
            specialAbilities: []
          });
        }
      });
    }

    const effectiveProg = prog.length > 0 ? prog : seededRows;
    const engine = resolveRuleEngine();
    if (engine && typeof engine.getClassLevelCapStatus === 'function') {
      const cap = engine.getClassLevelCapStatus(clsName, effectiveProg, { character: doc });
      if (cap && cap.atCap) {
        setStoreOutcome(stateObj, {
          status: 'class_max_level_reached',
          className: clsName,
          maxLevel: cap.maxLevel,
          taken: cap.taken
        });
        return doc;
      }
    }

    if (seededRows.length > 0) {
      seededRows.forEach(r => prog.push(r));
    }

    const clsEntry = p.classEntry || {
      id: p.classId || null,
      name: clsName,
      hitDie: p.hitDie || p.hd || 'd8',
      skillPoints: Number(p.skillPoints ?? p.skillPts) || 2
    };
    const plan = (engine && typeof engine.planLevelUp === 'function')
      ? engine.planLevelUp(doc, clsEntry, { hpRoll: p.hpRoll })
      : {
          nextLevel: prog.length + 1,
          classId: clsEntry.id || null,
          className: clsName,
          hitDie: Number(String(clsEntry.hitDie || '8').replace(/\D/g, '')) || 8,
          hpGain: Number(p.hpGain) || 5,
          skillBudget: Number(p.skillBudget ?? p.skillPts) || 2
        };

    const nextLvl = prog.length + 1;
    const hpGain = p.hpGain !== undefined ? Math.max(1, Number(p.hpGain) || 1) : Math.max(1, Number(plan.hpGain) || 1);
    const rowData = {
      level: nextLvl,
      active: true,
      classId: plan.classId || p.classId || null,
      className: plan.className || clsName,
      hd: `d${plan.hitDie || 8}`,
      hpGain,
      skillPts: p.skillPts !== undefined ? Number(p.skillPts) : Number(plan.skillBudget || 2),
      feats: Array.isArray(p.feats) ? p.feats.slice() : [],
      specialAbilities: Array.isArray(p.specialAbilities) ? p.specialAbilities.slice() : [],
      statIncreased: p.statIncreased || null,
      notes: p.notes || ''
    };
    prog.push(rowData);

    const activeRows = prog.filter(r => r && !r.isPlanned && r.active !== false);
    doc.level = activeRows.length;
    const clsCounts = new Map();
    activeRows.forEach(r => {
      const cn = String(r.className || 'Adventurer').trim();
      clsCounts.set(cn, (clsCounts.get(cn) || 0) + 1);
    });
    doc.classes = Array.from(clsCounts.entries()).map(([k, v]) => `${k} ${v}`).join(' / ');
    if (doc.hp && typeof doc.hp === 'object') {
      doc.hp.current = (Number(doc.hp.current) || 0) + hpGain;
      if (doc.hp.max !== undefined) doc.hp.max = (Number(doc.hp.max) || 0) + hpGain;
    }

    setStoreOutcome(stateObj, {
      status: 'level_up_applied',
      level: doc.level,
      className: rowData.className,
      hpGain,
      row: rowData
    });
    return doc;
  });

  // Global Ctrl+Z / Ctrl+Y / Ctrl+Shift+Z Keyboard Listener (Browser Only)
  if (typeof window !== 'undefined' && window.addEventListener && typeof document !== 'undefined') {
    window.addEventListener('keydown', function (ev) {
      if (!ev || (!ev.ctrlKey && !ev.metaKey) || ev.altKey) return;
      const target = ev.target;
      if (target) {
        const tag = String(target.tagName || '').toUpperCase();
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable) {
          return;
        }
      }
      const key = String(ev.key || '').toLowerCase();
      if (key === 'z' && !ev.shiftKey) {
        if (CharStore.canUndo()) {
          ev.preventDefault();
          CharStore.undo();
        }
      } else if (key === 'y' || (key === 'z' && ev.shiftKey)) {
        if (CharStore.canRedo()) {
          ev.preventDefault();
          CharStore.redo();
        }
      }
    });
  }

  if (typeof window !== 'undefined') {
    window.CharStore = CharStore;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = CharStore;
  }
})(typeof window !== 'undefined' ? window : globalThis);
