/**
 * ============================================================================
 * Joyful-Fermi D&D 3.5e — Calm Prep Lens (`sheet_prep.js`, Phase 3B-Native)
 * Owns `#tab-spells` on Calm Desktop (`>= 1024px`) via `Sheet.regions.claim('spells', 'sheet_prep')`.
 *
 * Invariants:
 *  - ZERO `window.<name> =` assignments (exposes `Sheet.prep` only).
 *  - ZERO inline `on*=` attributes (`Actions.register` delegation only).
 *  - ZERO `U+1F3B2` die emoji (uses `getDiceIconSvg` / thematic icons).
 *  - Escapes all dynamic HTML & attribute interpolations at sink.
 * ============================================================================
 */
(function (root) {
  'use strict';

  const DISC_META = [
    { key: 'spontaneous', icon: '🔮', label: 'Spontaneous', short: 'Spont', tone: 'violet' },
    { key: 'prepared',    icon: '📖', label: 'Prepared',    short: 'Prep',  tone: 'violet' },
    { key: 'divine',      icon: '✨', label: 'Divine',      short: 'Divine', tone: 'emerald' },
    { key: 'martial',     icon: '⚔️', label: 'Martial',     short: 'ToB',   tone: 'crimson' },
    { key: 'psionics',    icon: '🧠', label: 'Psionics',    short: 'Psi',   tone: 'cyan' },
    { key: 'incarnum',    icon: '💠', label: 'Incarnum',    short: 'Inc',   tone: 'emerald' },
    { key: 'pact',        icon: '🕯️', label: 'Pact Magic',  short: 'Pact',  tone: 'violet' },
    { key: 'shadow',      icon: '🌑', label: 'Shadow',      short: 'Shad',  tone: 'violet' },
    { key: 'truenaming',  icon: '📜', label: 'Truenaming',  short: 'True',  tone: 'cyan' }
  ];

  const SCHOOLS = [
    'Abjuration', 'Conjuration', 'Divination', 'Enchantment',
    'Evocation', 'Illusion', 'Necromancy', 'Transmutation', 'Universal'
  ];

  const CHAKRA_SLOTS = [
    'None', 'Crown', 'Feet', 'Hands', 'Arms', 'Brow', 'Shoulders', 'Throat', 'Waist', 'Heart', 'Soul', 'Totem'
  ];

  const ALL_SLOTS = ['rhythm', 'summary', 'workspace', 'routines'];
  const _dirtySlots = new Set(ALL_SLOTS);
  let _rafId = 0;

  const _state = {
    discipline: null,
    manualDiscipline: false,
    charSig: '',
    levelFilter: 'all',
    schoolFilter: 'all',
    search: '',
    spellbookSearch: '',
    maneuverType: 'all',
    collapsed: { routines: false, atWill: false }
  };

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
      root.Sheet.shell.isCalm() &&
      typeof window !== 'undefined' &&
      window.innerWidth >= 1024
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
        ALL_SLOTS.forEach(s => _dirtySlots.add(s));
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
    return `${doc.id || ''}|${doc.name || ''}|${doc.classes || ''}|${progLen}|${doc.settings?.casterType || ''}|${doc.settings?.casterTypeExplicit ? 1 : 0}`;
  }

  function _resolveActiveDiscipline(doc) {
    const sig = _getCharSignature(doc);
    if (sig !== _state.charSig) {
      _state.charSig = sig;
      _state.manualDiscipline = false;
      _state.discipline = null;
      _state.levelFilter = 'all';
      _state.schoolFilter = 'all';
      _state.search = '';
      _state.spellbookSearch = '';
      _state.maneuverType = 'all';
    }
    let disc = _state.manualDiscipline ? _state.discipline : null;
    if (!disc) {
      const ctxFn = _fn('computeSubsystemContext');
      const prefFn = _fn('resolvePreferredMagicDiscipline');
      const ctx = ctxFn ? ctxFn(doc) : { totalLevel: 0, activeDisciplines: [] };
      disc = prefFn ? prefFn(doc) : 'spontaneous';
      if (ctx.totalLevel >= 1 && Array.isArray(ctx.activeDisciplines) && ctx.activeDisciplines.length > 0 && !ctx.activeDisciplines.includes(disc)) {
        disc = ctx.activeDisciplines[0];
      }
      _state.discipline = disc;
    }
    if (!DISC_META.some(m => m.key === disc)) disc = 'spontaneous';
    const setDiscFn = _fn('setActiveMagicDiscipline');
    if (setDiscFn) {
      setDiscFn(disc, { manual: _state.manualDiscipline });
    }
    return disc;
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
    return { effectiveSpellLevel: base, effectiveSlotLevel: base, castAction: spell?.action || '', badges: [] };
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
    const fn = _fn('formatActionShort');
    if (fn) return fn(actionText);
    const s = String(actionText || 'Standard');
    if (/swift/i.test(s)) return 'Swift';
    if (/immediate/i.test(s)) return 'Immed';
    if (/free/i.test(s)) return 'Free';
    if (/move/i.test(s)) return 'Move';
    if (/full/i.test(s)) return 'Full-Rd';
    return 'Std';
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
      const desc = (typeof ref === 'object' && (ref.shortDescription || ref.benefit || ref.description))
        || dbEntry?.shortDescription || dbEntry?.benefit || dbEntry?.description || 'Warlock invocation (At Will).';
      return {
        id: id || dbEntry?.id || '',
        name,
        grade,
        desc,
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

  function _getWarlockClassLevels(doc) {
    let lvls = 0;
    if (Array.isArray(doc?.levelProgression)) {
      doc.levelProgression.filter(p => p && p.active !== false).forEach(p => {
        if (String(p.className || p.class || '').toLowerCase().includes('warlock')) lvls++;
      });
    }
    return lvls;
  }

  // ---------------------------------------------------------------------------
  // Popover Engine (`#calm-prep-popover`)
  // ---------------------------------------------------------------------------
  function _closePopover() {
    if (typeof document === 'undefined') return;
    const pop = document.getElementById('calm-prep-popover');
    if (pop) {
      pop.hidden = true;
      pop.innerHTML = '';
    }
  }

  function _showPopover(anchorEl, title, bodyHtml) {
    if (typeof document === 'undefined' || !anchorEl) return;
    const pop = document.getElementById('calm-prep-popover');
    if (!pop) return;

    pop.innerHTML = `
      <div class="calm-pop-head">
        <span>${_escHtml(title)}</span>
        <button type="button" class="calm-pop-close" data-action="prep:close-popover" aria-label="Close">✕</button>
      </div>
      <div class="calm-pop-body">${bodyHtml}</div>
    `;
    pop.hidden = false;

    const r = anchorEl.getBoundingClientRect();
    const popW = pop.offsetWidth || 310;
    const popH = pop.offsetHeight || 220;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let left = r.left;
    if (left + popW > vw - 14) left = vw - popW - 14;
    if (left < 14) left = 14;
    let top = r.bottom + 6;
    if (top + popH > vh - 14) top = Math.max(14, r.top - popH - 6);
    pop.style.left = `${Math.round(left)}px`;
    pop.style.top = `${Math.round(top)}px`;
  }

  // ---------------------------------------------------------------------------
  // Slot 1: Single-Row Prep Rhythm Bar
  // ---------------------------------------------------------------------------
  function _renderRhythmBarHtml(doc, derived, activeDisc) {
    const ctxFn = _fn('computeSubsystemContext');
    const badgeFn = _fn('getDisciplineBadgeInfo');
    const ctx = ctxFn ? ctxFn(doc) : { totalLevel: 0, activeDisciplines: [] };
    const ownedKeys = new Set(Array.isArray(ctx.activeDisciplines) ? ctx.activeDisciplines : []);
    if (ctx.totalLevel === 0) {
      DISC_META.forEach(m => ownedKeys.add(m.key));
    }
    ownedKeys.add(activeDisc);

    const ownedMeta = DISC_META.filter(m => ownedKeys.has(m.key));
    const otherMeta = DISC_META.filter(m => !ownedKeys.has(m.key));

    const railHtml = ownedMeta.map(m => {
      const b = badgeFn ? badgeFn(m.key, derived, Array.from(ownedKeys)) : { text: '', isOwned: true };
      const isAct = m.key === activeDisc;
      const cls = `calm-prep-disc-tab tone-${m.tone}${isAct ? ' active' : ''}`;
      return `
        <button type="button" class="${_escAttr(cls)}" data-action="prep:select-disc" data-discipline="${_escAttr(m.key)}" aria-pressed="${isAct ? 'true' : 'false'}">
          <span>${m.icon}</span>
          <span>${_escHtml(m.label)}</span>
          ${b && b.text ? `<span class="calm-prep-disc-badge calm-num">${_escHtml(b.text)}</span>` : ''}
        </button>
      `;
    }).join('');

    const otherBtnHtml = otherMeta.length > 0
      ? `<button type="button" class="calm-tool-btn" data-action="prep:other-disciplines" title="Preview other magic &amp; subsystem disciplines">+${_escHtml(otherMeta.length)} ▾</button>`
      : '';

    // Center vitals summary for active discipline
    let vitalsHtml = '';
    if (activeDisc === 'prepared') {
      const info = _fn('getPreparedCasterInfo') ? root.getPreparedCasterInfo() : { statKey: 'INT', statMod: 0, cl: 0 };
      const asf = Number(doc?.arcaneSpellFailure?.total) || 0;
      const ignoreAsf = Boolean(doc?.settings?.ignoreAsf);
      vitalsHtml = `<span class="calm-prep-vital calm-num">CL ${_escHtml(info.cl)} · ${_escHtml(info.statKey)} ${_escHtml(_fmtSigned(info.statMod))} · ASF ${_escHtml(ignoreAsf ? '0%' : `${asf}%`)}</span>`;
    } else if (activeDisc === 'divine') {
      const info = _fn('getDivineCasterInfo') ? root.getDivineCasterInfo() : { statKey: 'WIS', statMod: 0, cl: 0 };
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
      const domChip = doms.length > 0
        ? `<button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="spells:open-domain-picker-modal" title="Manage Cleric Domains">${_escHtml(doms.join(' / '))}</button>`
        : '';
      vitalsHtml = `<span class="calm-prep-vital calm-num">CL ${_escHtml(info.cl)} · ${_escHtml(info.statKey)} ${_escHtml(_fmtSigned(info.statMod))}</span>${domChip}${acfChip}`;
    } else if (activeDisc === 'spontaneous') {
      const info = _fn('getCasterInfo') ? root.getCasterInfo() : { statKey: 'CHA', statMod: 0, cl: 0 };
      const asf = Number(doc?.arcaneSpellFailure?.total) || 0;
      const ignoreAsf = Boolean(doc?.settings?.ignoreAsf);
      vitalsHtml = `<span class="calm-prep-vital calm-num">CL ${_escHtml(info.cl)} · ${_escHtml(info.statKey)} ${_escHtml(_fmtSigned(info.statMod))} · ASF ${_escHtml(ignoreAsf ? '0%' : `${asf}%`)}</span>`;
    } else if (activeDisc === 'martial') {
      const init = _fn('getInitiatorInfo') ? root.getInitiatorInfo() : { adeptClass: 'Martial Adept', il: 0, maxManeuverLvl: 0 };
      vitalsHtml = `<span class="calm-prep-vital calm-num">${_escHtml(init.adeptClass)} · IL ${_escHtml(init.il)} · Max L${_escHtml(init.maxManeuverLvl)}</span>`;
    } else {
      const snap = _fn('getSubsystemSnapshot') ? root.getSubsystemSnapshot(activeDisc, doc, derived) : {};
      const labelMap = {
        psionics: `ML ${snap.manifesterLevel || 0} · ${snap.currentPP || 0}/${snap.maxPP || 0} PP`,
        incarnum: `ML ${snap.meldshaperLevel || 0} · ${snap.availableEssentia || 0}/${snap.essentiaPool || 0} Essentia`,
        pact: `EBL ${snap.effectiveBinderLevel || 0} · Max Vestige L${snap.maxVestigeLevel || 0}`,
        shadow: `CL ${snap.casterLevel || 0} · ${(snap.mysteries || []).length} Known`,
        truenaming: `Lvl ${snap.truenamerLevel || 0} · Truespeak ${_fmtSigned(snap.truespeakBonus || 0)}`
      };
      vitalsHtml = `<span class="calm-prep-vital calm-num">${_escHtml(labelMap[activeDisc] || '')}</span>`;
    }

    // Canonical E6 keys (`routines`, `matrix`, `!discharged`)
    const sc = doc?.spellcasting || {};
    const routines = Array.isArray(sc.routines) ? sc.routines : [];
    const enabledRoutines = routines.filter(r => r && r.enabled !== false);
    const routineBtn = enabledRoutines.length > 0
      ? `<button type="button" class="calm-prep-cta-emerald" data-action="e6:run-morning-routine" title="Run enabled Morning Routine buffs"><span>☀️</span><span>Run Routine</span><span class="calm-prep-pill-cnt calm-num">${_escHtml(enabledRoutines.length)}</span></button>`
      : `<button type="button" class="calm-tool-btn" data-action="e6:open-routine-modal" title="Configure Morning Routine"><span>☀️</span><span>Routine</span></button>`;

    const slotsAction = activeDisc === 'martial'
      ? `<button type="button" class="calm-tool-btn" data-action="spells:open-ready-maneuver-modal" data-slot-idx="0" title="Manage Readied Maneuver Deck"><span>⚙️</span><span>Deck</span></button>`
      : (['prepared', 'divine', 'spontaneous'].includes(activeDisc)
        ? `<button type="button" class="calm-tool-btn" data-action="spells:open-slots-modal" data-discipline="${_escAttr(activeDisc)}" title="Slot &amp; DM Bonus Manager"><span>⚙️</span><span>Slots</span></button>`
        : '');

    return `
      <div class="calm-turn-bar calm-prep-rhythm-bar">
        <div class="calm-prep-rhythm-left">
          <div class="calm-prep-disc-rail" role="tablist" aria-label="Spell &amp; Subsystem Disciplines">${railHtml}</div>
          ${otherBtnHtml}
        </div>
        <div class="calm-prep-rhythm-center">${vitalsHtml}</div>
        <div class="calm-prep-rhythm-right">
          ${routineBtn}
          ${slotsAction}
          <button type="button" class="calm-tool-btn" data-action="prep:rest-menu" data-discipline="${_escAttr(activeDisc)}" title="Rest &amp; Slot Recovery">Rest ▾</button>
        </div>
      </div>
    `;
  }

  // ---------------------------------------------------------------------------
  // Slot 2: Unlocked Slot Battery + Filters / Martial Stance / Subsystem Bar
  // ---------------------------------------------------------------------------
  function _renderSummaryHtml(doc, derived, disc) {
    if (['prepared', 'divine', 'spontaneous'].includes(disc)) {
      const slots = _getSlotsForDiscipline(doc, derived, disc);
      const unlocked = slots
        .filter(s => s && ((Number(s.daily) || 0) > 0 || (Number(s.domainDaily) || 0) > 0))
        .slice()
        .sort((a, b) => (Number(a.level) || 0) - (Number(b.level) || 0));

      const tone = disc === 'divine' ? 'emerald' : 'violet';
      const chipsHtml = unlocked.length > 0 ? unlocked.map(s => {
        const lvl = Number(s.level) || 0;
        const daily = Number(s.daily) || 0;
        const used = Number(s.used) || 0;
        const rem = Math.max(0, daily - used);
        const pct = daily > 0 ? Math.max(0, Math.min(100, Math.round((rem / daily) * 100))) : 0;
        const dc = _getRowSaveDc({ level: lvl }, lvl, disc);
        const isSel = String(_state.levelFilter) === String(lvl);
        const domDaily = Number(s.domainDaily) || 0;
        const lvlTag = lvl === 0 ? (disc === 'divine' ? 'Orison' : 'Cantrip') : (lvl >= 10 ? `Epic ${lvl}` : `Lv ${lvl}`);
        return `
          <button type="button" class="calm-prep-slot-chip tone-${tone}${isSel ? ' active' : ''}${rem === 0 ? ' depleted' : ''}" data-action="prep:set-level" data-level="${_escAttr(lvl)}" aria-pressed="${isSel ? 'true' : 'false'}" title="Filter to ${_escAttr(lvlTag)}">
            <span class="calm-prep-slot-top">
              <span class="calm-prep-slot-lvl">${_escHtml(lvlTag)}</span>
              <span class="calm-prep-slot-dc calm-num">DC ${_escHtml(dc)}</span>
            </span>
            <span class="calm-prep-slot-bot">
              <span class="calm-prep-slot-cnt calm-num">${_escHtml(rem)}/${_escHtml(daily)}${domDaily > 0 ? ' +Dom' : ''}</span>
            </span>
            <span class="calm-prep-slot-meter" style="width: ${_escAttr(pct)}%;"></span>
          </button>
        `;
      }).join('') : '<span class="calm-empty-note">No daily spell slots unlocked for this discipline yet.</span>';

      // Divine Turn/Rebuke Undead & Active Domain Powers strip
      let domainStripHtml = '';
      if (disc === 'divine' && root.RuleEngine && typeof root.RuleEngine.getTurnUndeadAndDomainPowers === 'function') {
        const td = root.RuleEngine.getTurnUndeadAndDomainPowers(doc);
        const usesMap = doc?.spellcasting?.domainPowerUses || {};
        const pills = [];
        if (td.hasTurnUndead) {
          const tUsed = Math.max(0, Number(doc?.spellcasting?.turnUndeadUsed) || 0);
          const tMax = td.maxDailyTurns || 0;
          const tRem = Math.max(0, tMax - tUsed);
          const isRebuke = (_fn('getDivineSpontaneousProfile') ? root.getDivineSpontaneousProfile(doc).energyChannel : 'positive') === 'negative';
          pills.push(`<button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="spells:roll-turn-undead" data-pool-id="undead" ${tRem <= 0 ? 'disabled' : ''}><span>${isRebuke ? '💀' : '☀️'}</span><span>${isRebuke ? 'Rebuke' : 'Turn Undead'}</span><span class="calm-num">${_escHtml(tRem)}/${_escHtml(tMax)}</span></button>`);
        }
        (td.elementalTurningPools || []).forEach(ep => {
          const rem = Math.max(0, (ep.maxUses || 0) - (Number(usesMap[ep.id]) || 0));
          pills.push(`<button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="spells:roll-turn-undead" data-pool-id="${_escAttr(ep.id)}" ${rem <= 0 ? 'disabled' : ''}><span>${_escHtml(ep.icon || '✨')}</span><span>${_escHtml(ep.label)}</span><span class="calm-num">${_escHtml(rem)}/${_escHtml(ep.maxUses)}</span></button>`);
        });
        (td.activeDomainPowers || []).forEach(pw => {
          const rem = Math.max(0, (pw.maxUses || 0) - (Number(usesMap[pw.id]) || 0));
          pills.push(`<button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="spells:activate-domain-power" data-power-id="${_escAttr(pw.id)}" ${rem <= 0 ? 'disabled' : ''}><span>${_escHtml(pw.icon || '⚜️')}</span><span>${_escHtml(pw.name)}</span><span class="calm-num">${_escHtml(rem)}/${_escHtml(pw.maxUses)}</span></button>`);
        });
        if (pills.length > 0) {
          domainStripHtml = `<div class="calm-prep-domain-strip">${pills.join('')}</div>`;
        }
      }

      const openAction = disc === 'prepared'
        ? 'spells:open-prepared-picker'
        : (disc === 'divine' ? 'spells:open-divine-picker' : 'spells:open-spont-picker');
      const openLevel = _state.levelFilter !== 'all' ? Number(_state.levelFilter) : (unlocked[0] ? Number(unlocked[0].level) : 0);
      const openLabel = disc === 'spontaneous' ? '+ Learn Spell' : '+ Prepare Spell';

      return `
        <section class="calm-stacked-card calm-prep-summary-card tone-${tone}">
          <div class="calm-prep-battery">${chipsHtml}</div>
          ${domainStripHtml}
          <div class="calm-prep-toolbar">
            ${_state.levelFilter !== 'all' ? `<button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="prep:set-level" data-level="all">All Levels ✕</button>` : ''}
            <input id="calm-prep-search" type="search" class="calm-search-input calm-prep-search" placeholder="Filter spells by name, school, or effect..." value="${_escAttr(_state.search)}" data-input-action="prep:search" aria-label="Filter spells" />
            <select id="calm-prep-school" class="calm-select calm-prep-school" data-change-action="prep:school" aria-label="Filter school">
              <option value="all"${_state.schoolFilter === 'all' ? ' selected' : ''}>All Schools</option>
              ${SCHOOLS.map(sc => `<option value="${_escAttr(sc)}"${_state.schoolFilter === sc ? ' selected' : ''}>${_escHtml(sc)}</option>`).join('')}
            </select>
            <button type="button" class="calm-tool-btn" data-action="${_escAttr(openAction)}" data-level="${_escAttr(openLevel)}" data-domain="false">${_escHtml(openLabel)}</button>
          </div>
        </section>
      `;
    }

    if (disc === 'martial') {
      const init = _fn('getInitiatorInfo') ? root.getInitiatorInfo() : { adeptClass: 'Warblade', maxReadied: 0, maxKnownManeuvers: 0, maxKnownStances: 0 };
      const tob = doc?.tomeOfBattle || {};
      const stances = Array.isArray(tob.stancesKnown) ? tob.stancesKnown : [];
      const activeStance = String(doc?.activeStance || '').trim();
      const recoveryMap = {
        Warblade: 'Recovery: Swift + Attack / Flourish',
        Swordsage: 'Recovery: Full-Round Action (1 Maneuver)',
        Crusader: 'Recovery: Auto-Grant / Round (Not Modeled)'
      };
      const recoveryHint = recoveryMap[init.adeptClass] || 'Recovery: Discipline-specific';
      const stanceBtns = stances.length > 0 ? stances.map(st => {
        const stName = String(st?.name || st || '').trim();
        if (!stName) return '';
        const isAct = activeStance.toLowerCase() === stName.toLowerCase();
        return `<button type="button" class="calm-mod-chip${isAct ? ' active' : ''}" data-action="spells:select-stance" data-name="${_escAttr(isAct ? 'None' : stName)}" title="${isAct ? 'Exit stance' : 'Enter stance (Swift)'}">🥋 ${_escHtml(stName)}</button>`;
      }).join('') : '<span class="calm-empty-note">No stances learned yet.</span>';

      return `
        <section class="calm-stacked-card calm-prep-summary-card tone-crimson">
          <div class="calm-prep-stance-bar">
            <div class="calm-prep-stance-list">
              <span class="calm-sec-label">Stances</span>
              ${stanceBtns}
            </div>
            <div class="calm-prep-toolbar-actions">
              <span class="calm-prep-vital">${_escHtml(recoveryHint)}</span>
              <button type="button" class="calm-tool-btn" data-action="maneuver:recover-all">↺ Recover All</button>
              <button type="button" class="calm-tool-btn" data-action="spells:open-maneuver-picker" data-picker-type="Maneuver">+ Maneuver</button>
              <button type="button" class="calm-tool-btn" data-action="spells:open-maneuver-picker" data-picker-type="Stance">+ Stance</button>
            </div>
          </div>
        </section>
      `;
    }

    // 5 Subsystems resource bar
    const snap = _fn('getSubsystemSnapshot') ? root.getSubsystemSnapshot(disc, doc, derived) : {};
    if (disc === 'psionics') {
      const maxPP = Number(snap.maxPP) || 0;
      const curPP = Number(snap.currentPP) || 0;
      const pct = maxPP > 0 ? Math.max(0, Math.min(100, Math.round((curPP / maxPP) * 100))) : 0;
      return `
        <section class="calm-stacked-card calm-prep-summary-card tone-cyan">
          <div class="calm-prep-subsys-head">
            <div class="calm-prep-subsys-stats">
              <span class="calm-card-title">🧠 Power Point Reserve</span>
              <span class="calm-prep-vital calm-num">${_escHtml(curPP)} / ${_escHtml(maxPP)} PP · Base ${_escHtml(snap.basePP || 0)} · Bonus +${_escHtml(snap.bonusPP || 0)}</span>
            </div>
            <div class="calm-prep-toolbar-actions">
              <button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="spells:subsys-pp-delta" data-delta="-1">−1 PP</button>
              <button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="spells:subsys-pp-delta" data-delta="1">+1 PP</button>
              <button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="spells:subsys-pp-delta" data-delta="restore">✨ Rest PP</button>
              <button type="button" class="calm-tool-btn" data-action="spells:subsys-open-picker" data-discipline="psionics">+ Add Power</button>
            </div>
          </div>
          <div class="calm-prep-pp-track"><div class="calm-prep-pp-fill" style="width: ${_escAttr(pct)}%;"></div></div>
        </section>
      `;
    }
    if (disc === 'incarnum') {
      const boundCount = (snap.soulmelds || []).filter(s => s && s.boundChakra && s.boundChakra !== 'None').length;
      return `
        <section class="calm-stacked-card calm-prep-summary-card tone-emerald">
          <div class="calm-prep-subsys-head">
            <div class="calm-prep-subsys-stats">
              <span class="calm-card-title">💠 Essentia Pool</span>
              <span class="calm-prep-vital calm-num">Available ${_escHtml(snap.availableEssentia || 0)}/${_escHtml(snap.essentiaPool || 0)} · Capacity ${_escHtml(snap.essentiaCapacity || 1)} · Shaped ${_escHtml((snap.soulmelds || []).length)}/${_escHtml(snap.maxSoulmelds || 0)} · Binds ${_escHtml(boundCount)}/${_escHtml(snap.maxChakraBinds || 0)}</span>
            </div>
            <div class="calm-prep-toolbar-actions">
              <button type="button" class="calm-tool-btn" data-action="spells:subsys-open-picker" data-discipline="incarnum">+ Shape Soulmeld</button>
            </div>
          </div>
        </section>
      `;
    }
    if (disc === 'pact') {
      return `
        <section class="calm-stacked-card calm-prep-summary-card tone-violet">
          <div class="calm-prep-subsys-head">
            <div class="calm-prep-subsys-stats">
              <span class="calm-card-title">🕯️ Pact Magic</span>
              <span class="calm-prep-vital calm-num">EBL ${_escHtml(snap.effectiveBinderLevel || 0)} · Bound ${_escHtml((snap.vestiges || []).length)}/${_escHtml(snap.maxVestiges || 0)} · Max Vestige L${_escHtml(snap.maxVestigeLevel || 0)}</span>
            </div>
            <div class="calm-prep-toolbar-actions">
              <button type="button" class="calm-tool-btn" data-action="spells:subsys-open-picker" data-discipline="pact">+ Bind Vestige</button>
            </div>
          </div>
        </section>
      `;
    }
    if (disc === 'shadow') {
      return `
        <section class="calm-stacked-card calm-prep-summary-card tone-violet">
          <div class="calm-prep-subsys-head">
            <div class="calm-prep-subsys-stats">
              <span class="calm-card-title">🌑 Shadow Mysteries</span>
              <span class="calm-prep-vital calm-num">CL ${_escHtml(snap.casterLevel || 0)} · ${_escHtml((snap.mysteries || []).length)} Known</span>
            </div>
            <div class="calm-prep-toolbar-actions">
              <button type="button" class="calm-tool-btn" data-action="spells:subsys-restore-mysteries">✨ Restore Uses</button>
              <button type="button" class="calm-tool-btn" data-action="spells:subsys-open-picker" data-discipline="shadow">+ Learn Mystery</button>
            </div>
          </div>
        </section>
      `;
    }
    return `
      <section class="calm-stacked-card calm-prep-summary-card tone-cyan">
        <div class="calm-prep-subsys-head">
          <div class="calm-prep-subsys-stats">
            <span class="calm-card-title">📜 Truenaming</span>
            <span class="calm-prep-vital calm-num">Truespeak ${_escHtml(_fmtSigned(snap.truespeakBonus || 0))} · Law DC = 15 + 2×CR + 2×Successes</span>
          </div>
          <div class="calm-prep-toolbar-actions">
            <button type="button" class="calm-tool-btn" data-action="spells:subsys-reset-truenaming">↺ Reset DCs</button>
            <button type="button" class="calm-tool-btn" data-action="spells:subsys-open-picker" data-discipline="truenaming">+ Learn Utterance</button>
          </div>
        </div>
      </section>
    `;
  }

  // ---------------------------------------------------------------------------
  // Slot 3: Workspace Renderers (5-Col `.calm-play-row` Grammar)
  // ---------------------------------------------------------------------------
  function _matchesSpellFilter(spell) {
    if (_state.schoolFilter !== 'all') {
      const sch = String(_getSpellMeta(spell, '').school || '').toLowerCase();
      if (sch !== _state.schoolFilter.toLowerCase()) return false;
    }
    const q = _state.search.trim().toLowerCase();
    if (q) {
      const hay = `${spell.name || ''} ${spell.shortDescription || ''} ${spell.benefit || ''} ${spell.school || ''} ${spell.domainSource || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  }

  function _buildSpellRowHtml(s, idx, lvl, disc, slotObj, cl, isDomainRow) {
    const mm = _getSpellMmInfo(s);
    const dc = _getRowSaveDc(s, mm.effectiveSpellLevel, disc, idx);
    const meta = _getSpellMeta(s, 'Universal');
    const effCl = _fn('getSpellEffectiveCl') ? root.getSpellEffectiveCl(s, cl) : cl;
    const dmgExpr = _fn('resolveSpellEffectiveFormula') ? root.resolveSpellEffectiveFormula(s, effCl) : '';
    const summary = String(s.shortDescription || s.benefit || s.summary || (meta.hasSave ? `${meta.school} · DC ${dc}` : meta.school) || '').trim();
    const actionShort = _formatActionShort(mm.castAction || s.action || s.castingTime || 'Standard Action');
    const mmBadges = Array.isArray(mm.badges) && mm.badges.length > 0 ? mm.badges.map(b => b.short || b.name || '').filter(Boolean).join(', ') : '';

    let hasSlot = true;
    let castAction = 'spells:cast-spontaneous';
    if (disc === 'prepared') {
      castAction = 'spells:cast-prepared';
      hasSlot = slotObj ? ((Number(slotObj.daily) || 0) - (Number(slotObj.used) || 0)) > 0 : false;
    } else if (disc === 'divine') {
      castAction = 'spells:cast-divine';
      if (slotObj) {
        const domDaily = Number(slotObj.domainDaily) || 0;
        const domUsed = Number(slotObj.domainUsed) || 0;
        const regDaily = slotObj.regularDaily !== undefined ? Number(slotObj.regularDaily) : Math.max(0, (Number(slotObj.daily) || 0) - domDaily);
        const regUsed = Math.max(0, (Number(slotObj.used) || 0) - domUsed);
        hasSlot = isDomainRow ? (domDaily - domUsed) > 0 : (regDaily - regUsed) > 0;
      } else {
        hasSlot = false;
      }
    } else {
      hasSlot = slotObj ? ((Number(slotObj.daily) || 0) - (Number(slotObj.used) || 0)) > 0 : false;
    }

    const roleFn = _fn('classifySpellOrManeuverEffect');
    const role = roleFn ? roleFn(s) : '';
    const castCls = role === 'damage' || role === 'attack'
      ? 'calm-cast-btn calm-cast-offense'
      : (role === 'control' ? 'calm-cast-btn calm-cast-control' : 'calm-cast-btn calm-cast-support');

    const ctaText = dmgExpr ? dmgExpr : 'Cast';
    const metaTag = isDomainRow ? `Dom · ${actionShort}` : `${meta.school.slice(0, 4)} · ${actionShort}`;

    return `
      <div class="calm-play-row${!hasSlot ? ' spent' : ''}">
        <button type="button" class="calm-info-btn" data-action="prep:spell-info" data-discipline="${_escAttr(disc)}" data-idx="${_escAttr(idx)}" title="Spell details">ⓘ</button>
        <div class="calm-row-main">
          <div class="calm-row-title-line">
            <span class="calm-row-name">${_escHtml(s.name || 'Spell')}</span>
            ${isDomainRow ? '<span class="calm-mm-tag">Dom</span>' : ''}
            ${mmBadges ? `<span class="calm-mm-tag">${_escHtml(mmBadges)}</span>` : ''}
            ${meta.hasSave ? `<span class="calm-mm-tag calm-num">DC ${_escHtml(dc)}</span>` : ''}
          </div>
          <div class="calm-row-sub">${_escHtml(summary)}</div>
        </div>
        <span class="calm-row-tag">${_escHtml(metaTag)}</span>
        ${disc === 'spontaneous'
          ? `<button type="button" class="calm-row-cta calm-cast-btn calm-cast-support" data-action="prep:spell-info" data-discipline="spontaneous" data-idx="${_escAttr(idx)}" title="Inspect spell (Cast in Play)">Inspect</button>`
          : `<button type="button" class="calm-row-cta ${_escAttr(castCls)}" data-action="${_escAttr(castAction)}" data-idx="${_escAttr(idx)}" ${!hasSlot ? 'disabled' : ''}>${_escHtml(hasSlot ? ctaText : '0 Left')}</button>`}
        <button type="button" class="calm-row-more" data-action="prep:row-more" data-discipline="${_escAttr(disc)}" data-idx="${_escAttr(idx)}" data-domain="${isDomainRow ? 'true' : 'false'}" aria-label="More options">⋯</button>
      </div>
    `;
  }

  function _renderPreparedWorkspace(doc, derived) {
    const slots = _getSlotsForDiscipline(doc, derived, 'prepared');
    const prepInfo = _fn('getPreparedCasterInfo') ? root.getPreparedCasterInfo() : { cl: 1 };
    const spells = Array.isArray(doc?.spellcasting?.preparedSpells) ? doc.spellcasting.preparedSpells : [];

    const unlockedLvls = slots.filter(s => s && (Number(s.daily) || 0) > 0).map(s => Number(s.level));
    const spellLvls = spells.map(s => _getSpellMmInfo(s).effectiveSlotLevel);
    const allLvls = Array.from(new Set([...unlockedLvls, ...spellLvls])).sort((a, b) => a - b);
    const dispLvls = _state.levelFilter === 'all' ? allLvls : [Number(_state.levelFilter)];

    const prepGroupsHtml = dispLvls.map(lvl => {
      const slotObj = slots.find(s => Number(s.level) === lvl);
      const daily = slotObj ? (Number(slotObj.daily) || 0) : 0;
      const used = slotObj ? (Number(slotObj.used) || 0) : 0;
      const rem = Math.max(0, daily - used);
      const dc = _getRowSaveDc({ level: lvl }, lvl, 'prepared');

      const itemsAtLvl = [];
      spells.forEach((s, idx) => {
        if (_getSpellMmInfo(s).effectiveSlotLevel === lvl) itemsAtLvl.push({ s, idx });
      });
      const filtered = itemsAtLvl.filter(({ s }) => _matchesSpellFilter(s));
      const openCount = (_state.search || _state.schoolFilter !== 'all') ? 0 : Math.max(0, daily - itemsAtLvl.length);

      if (daily <= 0 && filtered.length === 0) return '';

      const rowsHtml = filtered.map(({ s, idx }) => _buildSpellRowHtml(s, idx, lvl, 'prepared', slotObj, prepInfo.cl, false)).join('');
      const openHtml = openCount > 0
        ? `<button type="button" class="calm-prep-open-row" data-action="spells:open-prepared-picker" data-level="${_escAttr(lvl)}">+ ${_escHtml(openCount)} open ${_escHtml(lvl === 0 ? 'Cantrip' : `Level ${lvl}`)} slot${openCount > 1 ? 's' : ''}</button>`
        : '';

      return `
        <div class="calm-spell-lvl-group">
          <div class="calm-spell-lvl-head">
            <span class="calm-spell-lvl-title calm-num">${_escHtml(lvl === 0 ? 'LV 0 · CANTRIPS' : (lvl >= 10 ? `LV ${lvl} · EPIC` : `LV ${lvl}`))} · DC ${_escHtml(dc)}</span>
            <span class="calm-prep-lvl-right">
              <span class="calm-slot-pill${rem === 0 ? ' empty' : ''} calm-num">${_escHtml(rem)}/${_escHtml(daily)} left</span>
              <button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="spells:open-prepared-picker" data-level="${_escAttr(lvl)}">+ Prep</button>
            </span>
          </div>
          <div class="calm-spell-rows">${rowsHtml}${openHtml}</div>
        </div>
      `;
    }).filter(Boolean).join('');

    const prepCardHtml = `
      <section class="calm-stacked-card calm-prep-card tone-violet">
        <div class="calm-prep-card-head">
          <span class="calm-card-title">📖 Prepared Spells</span>
          <span class="calm-drawer-meta calm-num">${_escHtml(spells.length)} prepared</span>
        </div>
        <div class="calm-prep-card-body">
          ${prepGroupsHtml || '<div class="calm-empty-note">No prepared spells match this filter.</div>'}
        </div>
      </section>
    `;

    // Card B: Spellbook (when character has a spellbook class or spellbook entries)
    const prepClsFn = root.RuleEngine && typeof root.RuleEngine.getPreparedCasterClasses === 'function'
      ? root.RuleEngine.getPreparedCasterClasses
      : null;
    const prepClasses = prepClsFn ? prepClsFn(doc) : [];
    const sbClass = prepClasses.find(c => c && c.knownSource === 'spellbook') || null;
    const allSb = Array.isArray(doc?.spellcasting?.spellbook) ? doc.spellcasting.spellbook : [];
    const showSpellbook = Boolean(sbClass || allSb.length > 0);
    if (!showSpellbook) {
      return `<div class="calm-prep-grid single">${prepCardHtml}</div>`;
    }

    const sbClassId = sbClass ? sbClass.classId : 'cls-wizard';
    const sbClassName = sbClass ? sbClass.className : 'Wizard';
    const sbQ = _state.spellbookSearch.trim().toLowerCase();
    const prohibFn = root.RuleEngine && typeof root.RuleEngine.isSpellProhibitedForClass === 'function'
      ? root.RuleEngine.isSpellProhibitedForClass
      : null;

    const sbEntries = allSb
      .filter(e => e && (!e.classId || e.classId === sbClassId))
      .filter(e => {
        if (_state.levelFilter !== 'all' && Number(e.level || 0) !== Number(_state.levelFilter)) return false;
        if (!sbQ) return true;
        return `${e.name || ''} ${e.school || ''}`.toLowerCase().includes(sbQ);
      })
      .slice()
      .sort((a, b) => (Number(a.level) || 0) - (Number(b.level) || 0) || String(a.name || '').localeCompare(String(b.name || '')));

    const sbRowsHtml = sbEntries.length > 0 ? sbEntries.map(e => {
      const lvl = Math.max(0, Number(e.level) || 0);
      const eId = String(e.entryId || '');
      const prohib = prohibFn ? prohibFn(doc, sbClassId, e) : false;
      const meta = _getSpellMeta(e, 'Universal');
      const desc = String(e.shortDescription || e.benefit || meta.school || '').trim();
      return `
        <div class="calm-play-row${prohib ? ' spent' : ''}">
          <button type="button" class="calm-info-btn" data-action="prep:sb-info" data-entry-id="${_escAttr(eId)}" title="Spellbook entry details">ⓘ</button>
          <div class="calm-row-main">
            <div class="calm-row-title-line">
              <span class="calm-mm-tag calm-num">L${_escHtml(lvl)}</span>
              <span class="calm-row-name">${e.spellMastery ? '⭐ ' : ''}${_escHtml(e.name || 'Spell')}</span>
              ${prohib ? '<span class="calm-mm-tag">Prohibited</span>' : ''}
            </div>
            <div class="calm-row-sub">${_escHtml(desc)}</div>
          </div>
          <span class="calm-row-tag">${_escHtml(meta.school)}</span>
          <button type="button" class="calm-row-cta calm-cast-btn calm-cast-support" data-action="spells:prepare-from-spellbook" data-entry-id="${_escAttr(eId)}" ${prohib ? 'disabled' : ''}>+ Prep</button>
          <button type="button" class="calm-row-more" data-action="prep:sb-more" data-entry-id="${_escAttr(eId)}" aria-label="Spellbook options">⋯</button>
        </div>
      `;
    }).join('') : '<div class="calm-empty-note">Spellbook is empty. Use + Scribe or All L0 Cantrips.</div>';

    const sbCardHtml = `
      <section class="calm-stacked-card calm-prep-card tone-violet">
        <div class="calm-prep-card-head">
          <span class="calm-card-title">📘 ${_escHtml(sbClassName)} Spellbook</span>
          <span class="calm-prep-lvl-right">
            <span class="calm-drawer-meta calm-num">${_escHtml(sbEntries.length)}</span>
            <button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="spells:add-cantrips-spellbook" data-class-id="${_escAttr(sbClassId)}">⚡ L0 Cantrips</button>
            <button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="spells:open-spellbook-picker" data-class-id="${_escAttr(sbClassId)}">+ Scribe</button>
          </span>
        </div>
        <div class="calm-prep-card-body">
          <input id="calm-prep-sb-search" type="search" class="calm-search-input calm-prep-search" placeholder="Search spellbook..." value="${_escAttr(_state.spellbookSearch)}" data-input-action="prep:sb-search" aria-label="Search spellbook" />
          <div class="calm-spell-rows">${sbRowsHtml}</div>
        </div>
      </section>
    `;

    return `<div class="calm-prep-grid">${prepCardHtml}${sbCardHtml}</div>`;
  }

  function _renderDivineWorkspace(doc, derived) {
    const slots = _getSlotsForDiscipline(doc, derived, 'divine');
    const divInfo = _fn('getDivineCasterInfo') ? root.getDivineCasterInfo() : { cl: 1 };
    const chosenDomains = _fn('getCharacterClericDomains') ? (root.getCharacterClericDomains(doc) || []) : [];
    const hasDomains = chosenDomains.length > 0;
    const spells = Array.isArray(doc?.spellcasting?.divineSpells) ? doc.spellcasting.divineSpells : [];

    const unlockedLvls = slots.filter(s => s && ((Number(s.daily) || 0) > 0 || (Number(s.domainDaily) || 0) > 0)).map(s => Number(s.level));
    const spellLvls = spells.map(s => _getSpellMmInfo(s).effectiveSlotLevel);
    const allLvls = Array.from(new Set([...unlockedLvls, ...spellLvls])).sort((a, b) => a - b);
    const dispLvls = _state.levelFilter === 'all' ? allLvls : [Number(_state.levelFilter)];

    const groupsHtml = dispLvls.map(lvl => {
      const slotObj = slots.find(s => Number(s.level) === lvl);
      const daily = slotObj ? (Number(slotObj.daily) || 0) : 0;
      const used = slotObj ? (Number(slotObj.used) || 0) : 0;
      const rem = Math.max(0, daily - used);
      const domDaily = (lvl >= 1 && lvl <= 9 && slotObj) ? (Number(slotObj.domainDaily) || 0) : 0;
      const regDaily = slotObj ? (slotObj.regularDaily !== undefined ? Number(slotObj.regularDaily) : Math.max(0, daily - domDaily)) : 0;
      const dc = _getRowSaveDc({ level: lvl }, lvl, 'divine');

      const itemsAtLvl = [];
      spells.forEach((s, idx) => {
        if (_getSpellMmInfo(s).effectiveSlotLevel === lvl) itemsAtLvl.push({ s, idx });
      });
      const regItems = itemsAtLvl.filter(({ s }) => !s.isDomainSpell);
      const domItems = itemsAtLvl.filter(({ s }) => s.isDomainSpell === true);
      const filtered = itemsAtLvl.filter(({ s }) => _matchesSpellFilter(s));

      const isFiltered = Boolean(_state.search || _state.schoolFilter !== 'all');
      const openReg = isFiltered ? 0 : Math.max(0, regDaily - regItems.length);
      const openDom = isFiltered ? 0 : Math.max(0, domDaily - domItems.length);

      if (daily <= 0 && filtered.length === 0) return '';

      const rowsHtml = filtered.map(({ s, idx }) => _buildSpellRowHtml(s, idx, lvl, 'divine', slotObj, divInfo.cl, Boolean(s.isDomainSpell))).join('');
      const openBtns = [];
      if (openReg > 0) {
        openBtns.push(`<button type="button" class="calm-prep-open-row" data-action="spells:open-divine-picker" data-level="${_escAttr(lvl)}" data-domain="false">+ ${_escHtml(openReg)} open ${_escHtml(lvl === 0 ? 'Orison' : `Level ${lvl}`)}</button>`);
      }
      if (openDom > 0) {
        openBtns.push(`<button type="button" class="calm-prep-open-row is-domain" data-action="spells:open-divine-domain-row" data-level="${_escAttr(lvl)}" data-has-domains="${hasDomains ? 'true' : 'false'}">+ ${_escHtml(openDom)} Domain</button>`);
      }
      const openStrip = openBtns.length > 0 ? `<div class="calm-prep-open-split">${openBtns.join('')}</div>` : '';

      return `
        <div class="calm-spell-lvl-group">
          <div class="calm-spell-lvl-head">
            <span class="calm-spell-lvl-title calm-num">${_escHtml(lvl === 0 ? 'LV 0 · ORISONS' : (lvl >= 10 ? `LV ${lvl} · EPIC` : `LV ${lvl}`))} · DC ${_escHtml(dc)}</span>
            <span class="calm-prep-lvl-right">
              <span class="calm-slot-pill${rem === 0 ? ' empty' : ''} calm-num">${_escHtml(rem)}/${_escHtml(daily)} left</span>
              <button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="spells:open-divine-picker" data-level="${_escAttr(lvl)}" data-domain="false">+ Prep</button>
              ${domDaily > 0 ? `<button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="spells:open-divine-domain-row" data-level="${_escAttr(lvl)}" data-has-domains="${hasDomains ? 'true' : 'false'}">+ Domain</button>` : ''}
            </span>
          </div>
          <div class="calm-spell-rows">${rowsHtml}${openStrip}</div>
        </div>
      `;
    }).filter(Boolean).join('');

    return `
      <div class="calm-prep-grid single">
        <section class="calm-stacked-card calm-prep-card tone-emerald">
          <div class="calm-prep-card-head">
            <span class="calm-card-title">✨ Prepared Divine Spells</span>
            <span class="calm-drawer-meta calm-num">${_escHtml(spells.length)} prepared</span>
          </div>
          <div class="calm-prep-card-body">
            ${groupsHtml || '<div class="calm-empty-note">No divine spells prepared yet.</div>'}
          </div>
        </section>
      </div>
    `;
  }

  function _renderSpontaneousWorkspace(doc, derived) {
    const slots = _getSlotsForDiscipline(doc, derived, 'spontaneous');
    const info = _fn('getCasterInfo') ? root.getCasterInfo() : { cl: 1, hasClass: false };
    const quotaFn = _fn('getSpellsKnownQuota');
    const spells = Array.isArray(doc?.spellcasting?.knownSpells)
      ? doc.spellcasting.knownSpells
      : (Array.isArray(doc?.spellcasting?.spellsKnown) ? doc.spellcasting.spellsKnown : []);

    const slotLvls = slots.filter(s => s && (Number(s.daily) || 0) > 0).map(s => Number(s.level));
    const knownLvls = spells.map(s => Number(s.level || 0));
    const allLvls = Array.from(new Set([...slotLvls, ...knownLvls])).sort((a, b) => a - b);
    const dispLvls = _state.levelFilter === 'all' ? allLvls : [Number(_state.levelFilter)];

    const groupsHtml = dispLvls.map(lvl => {
      const slotObj = slots.find(s => Number(s.level) === lvl);
      const daily = slotObj ? (Number(slotObj.daily) || 0) : 0;
      const quota = quotaFn ? quotaFn(lvl) : 0;
      const itemsAtLvl = [];
      spells.forEach((s, idx) => {
        if (Number(s.level || 0) === lvl) itemsAtLvl.push({ s, idx });
      });
      const filtered = itemsAtLvl.filter(({ s }) => _matchesSpellFilter(s));
      const dc = _getRowSaveDc({ level: lvl }, lvl, 'spontaneous');
      const openKnown = (_state.search || _state.schoolFilter !== 'all') ? 0 : Math.max(0, quota - itemsAtLvl.length);

      if (daily <= 0 && quota <= 0 && filtered.length === 0) return '';

      const rowsHtml = filtered.map(({ s, idx }) => _buildSpellRowHtml(s, idx, lvl, 'spontaneous', slotObj, info.cl, false)).join('');
      const openHtml = openKnown > 0
        ? `<button type="button" class="calm-prep-open-row" data-action="spells:open-spont-picker" data-level="${_escAttr(lvl)}">+ ${_escHtml(openKnown)} open Level ${_escHtml(lvl)} known slot${openKnown > 1 ? 's' : ''}</button>`
        : '';

      return `
        <div class="calm-spell-lvl-group">
          <div class="calm-spell-lvl-head">
            <span class="calm-spell-lvl-title calm-num">${_escHtml(lvl === 0 ? 'LV 0 · CANTRIPS' : (lvl >= 10 ? `LV ${lvl} · EPIC` : `LV ${lvl}`))} · DC ${_escHtml(dc)}</span>
            <span class="calm-prep-lvl-right">
              <span class="calm-slot-pill calm-num">${_escHtml(itemsAtLvl.length)}/${_escHtml(Math.max(quota, itemsAtLvl.length))} known</span>
              <button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="spells:open-spont-picker" data-level="${_escAttr(lvl)}">+ Learn</button>
            </span>
          </div>
          <div class="calm-spell-rows">${rowsHtml}${openHtml}</div>
        </div>
      `;
    }).filter(Boolean).join('');

    return `
      <div class="calm-prep-grid single">
        <section class="calm-stacked-card calm-prep-card tone-violet">
          <div class="calm-prep-card-head">
            <span class="calm-card-title">🔮 Known Spells</span>
            <span class="calm-drawer-meta">Metamagic applied at cast time in Play</span>
          </div>
          <div class="calm-prep-card-body">
            ${groupsHtml || '<div class="calm-empty-note">No spontaneous spells known yet. Use + Learn Spell above.</div>'}
          </div>
        </section>
      </div>
    `;
  }

  function _renderMartialWorkspace(doc) {
    const tob = doc?.tomeOfBattle || {};
    const readied = Array.isArray(tob.readiedManeuvers) ? tob.readiedManeuvers : [];
    const known = Array.isArray(tob.maneuversKnown) ? tob.maneuversKnown : [];
    const stances = Array.isArray(tob.stancesKnown) ? tob.stancesKnown : [];
    const init = _fn('getInitiatorInfo') ? root.getInitiatorInfo() : { maxReadied: 0, maxKnownManeuvers: 0, maxKnownStances: 0 };
    const activeStance = String(doc?.activeStance || '').trim();
    const readiedNames = new Set(readied.map(m => String(m?.name || '').toLowerCase().trim()).filter(Boolean));

    const readiedRows = readied.map((m, idx) => {
      if (!m) return '';
      const isExp = Boolean(m.expended);
      const discTag = `${m.discipline || 'Martial'} ${m.level || 1}`;
      const desc = String(m.shortDescription || m.benefit || m.notes || m.type || '').trim();
      return `
        <div class="calm-play-row${isExp ? ' spent' : ''}">
          <button type="button" class="calm-info-btn" data-action="prep:maneuver-info" data-pool="readied" data-idx="${_escAttr(idx)}" title="Maneuver details">ⓘ</button>
          <div class="calm-row-main">
            <div class="calm-row-title-line">
              <span class="calm-row-name">${_escHtml(m.name || 'Maneuver')}</span>
              <span class="calm-mm-tag">${_escHtml(discTag)}</span>
            </div>
            <div class="calm-row-sub">${_escHtml(desc)}</div>
          </div>
          <span class="calm-row-tag">${_escHtml(m.type || 'Strike')}</span>
          <button type="button" class="calm-row-cta calm-cast-btn ${isExp ? 'calm-cast-support' : 'calm-cast-offense'}" data-action="spells:use-or-recover-maneuver" data-idx="${_escAttr(idx)}">${isExp ? '↺ Recover' : 'Execute'}</button>
          <button type="button" class="calm-row-more" data-action="prep:maneuver-more" data-pool="readied" data-name="${_escAttr(m.name || '')}" data-idx="${_escAttr(idx)}" aria-label="Maneuver options">⋯</button>
        </div>
      `;
    }).join('');

    const openReadied = Math.max(0, (init.maxReadied || 0) - readied.length);
    const openReadiedHtml = openReadied > 0
      ? `<button type="button" class="calm-prep-open-row" data-action="spells:open-ready-maneuver-modal" data-slot-idx="${_escAttr(readied.length)}">+ ${_escHtml(openReadied)} open readied slot${openReadied > 1 ? 's' : ''}</button>`
      : '';

    const readiedCardHtml = `
      <section class="calm-stacked-card calm-prep-card tone-crimson">
        <div class="calm-prep-card-head">
          <span class="calm-card-title">⚔️ Readied Maneuver Deck</span>
          <span class="calm-drawer-meta calm-num">${_escHtml(readied.length)}/${_escHtml(init.maxReadied || 0)} readied</span>
        </div>
        <div class="calm-prep-card-body">
          <div class="calm-spell-rows">${readiedRows}${openReadiedHtml}</div>
          ${readied.length === 0 && openReadied === 0 ? '<div class="calm-empty-note">No readied maneuver slots available.</div>' : ''}
        </div>
      </section>
    `;

    const typeFilter = _state.maneuverType || 'all';
    const knownAll = [
      ...known.map((m, idx) => ({ item: m, idx, isStance: false })),
      ...stances.map((s, idx) => ({ item: s, idx, isStance: true }))
    ].filter(({ item, isStance }) => {
      if (!item || !item.name) return false;
      if (typeFilter === 'all') return true;
      if (typeFilter === 'stance') return isStance;
      if (isStance) return false;
      return String(item.type || '').toLowerCase().includes(typeFilter);
    });

    const knownRows = knownAll.map(({ item, idx, isStance }) => {
      const nm = String(item.name || '');
      const isReadied = !isStance && readiedNames.has(nm.toLowerCase().trim());
      const isActStance = isStance && activeStance.toLowerCase() === nm.toLowerCase().trim();
      const desc = String(item.shortDescription || item.benefit || item.notes || '').trim();
      const ctaBtn = isStance
        ? `<button type="button" class="calm-row-cta calm-cast-btn ${isActStance ? 'calm-cast-control' : 'calm-cast-support'}" data-action="spells:select-stance" data-name="${_escAttr(isActStance ? 'None' : nm)}">${isActStance ? 'Active' : 'Activate'}</button>`
        : `<button type="button" class="calm-row-cta calm-cast-btn ${isReadied ? 'calm-cast-control' : 'calm-cast-support'}" data-action="spells:toggle-maneuver-readied" data-name="${_escAttr(escape(nm))}">${isReadied ? 'Readied' : '+ Ready'}</button>`;
      return `
        <div class="calm-play-row">
          <button type="button" class="calm-info-btn" data-action="prep:maneuver-info" data-pool="${isStance ? 'stance' : 'known'}" data-idx="${_escAttr(idx)}" title="Details">ⓘ</button>
          <div class="calm-row-main">
            <div class="calm-row-title-line">
              <span class="calm-row-name">${_escHtml(nm)}</span>
              <span class="calm-mm-tag">${_escHtml(`${item.discipline || 'Martial'} ${item.level || 1}`)}</span>
            </div>
            <div class="calm-row-sub">${_escHtml(desc)}</div>
          </div>
          <span class="calm-row-tag">${_escHtml(isStance ? 'Stance' : (item.type || 'Maneuver'))}</span>
          ${ctaBtn}
          <button type="button" class="calm-row-more" data-action="prep:maneuver-more" data-pool="${isStance ? 'stance' : 'known'}" data-name="${_escAttr(nm)}" data-idx="${_escAttr(idx)}" aria-label="Library options">⋯</button>
        </div>
      `;
    }).join('');

    const typeChips = [
      { id: 'all', label: 'All' },
      { id: 'strike', label: 'Strike' },
      { id: 'boost', label: 'Boost' },
      { id: 'counter', label: 'Counter' },
      { id: 'stance', label: 'Stance' }
    ].map(t => `<button type="button" class="calm-seg-btn${typeFilter === t.id ? ' active' : ''}" data-action="prep:maneuver-type" data-type="${_escAttr(t.id)}">${_escHtml(t.label)}</button>`).join('');

    const knownCardHtml = `
      <section class="calm-stacked-card calm-prep-card tone-crimson">
        <div class="calm-prep-card-head">
          <span class="calm-card-title">📚 Known Maneuvers &amp; Stances</span>
          <span class="calm-drawer-meta calm-num">${_escHtml(known.length)}/${_escHtml(init.maxKnownManeuvers || 0)} · ${_escHtml(stances.length)}/${_escHtml(init.maxKnownStances || 0)} Stances</span>
        </div>
        <div class="calm-prep-card-body">
          <div class="calm-seg-track calm-prep-type-track">${typeChips}</div>
          <div class="calm-spell-rows">${knownRows || '<div class="calm-empty-note">No maneuvers or stances match this filter.</div>'}</div>
        </div>
      </section>
    `;

    return `<div class="calm-prep-grid">${readiedCardHtml}${knownCardHtml}</div>`;
  }

  function _renderSubsystemWorkspace(doc, derived, disc) {
    const snap = _fn('getSubsystemSnapshot') ? root.getSubsystemSnapshot(disc, doc, derived) : {};
    const pickerFn = _fn('renderSubsysPickerDrawerHtml');
    const pickerHtml = pickerFn ? pickerFn(disc) : '';
    const toneMap = { psionics: 'cyan', incarnum: 'emerald', pact: 'violet', shadow: 'violet', truenaming: 'cyan' };
    const tone = toneMap[disc] || 'accent';

    let cardsHtml = '';
    if (disc === 'psionics') {
      const ml = Number(snap.manifesterLevel) || 0;
      cardsHtml = (snap.powers || []).map((p, idx) => {
        const baseCost = Math.max(1, Number(p.ppCost ?? p.spell?.ppCost ?? ((Number(p.level) || 1) * 2 - 1)) || 1);
        const maxAug = p.augmentable === false ? 0 : Math.max(0, ml - baseCost);
        const augPP = Math.max(0, Math.min(maxAug, Number(p.augmentPP) || 0));
        const totalCost = baseCost + augPP;
        const desc = String(p.shortDescription || p.benefit || p.description || 'Psionic power.').trim();
        return `
          <div class="calm-prep-subsys-card">
            <div class="calm-prep-subsys-top">
              <span class="calm-row-name">${_escHtml(p.name || 'Power')}</span>
              <span class="calm-mm-tag calm-num">L${_escHtml(p.level || 1)} · ${_escHtml(totalCost)} PP</span>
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
        const inv = Number(sm.investedEssentia ?? sm.essentia ?? sm.invested) || 0;
        const bound = sm.boundChakra || 'None';
        const rawSlots = sm.chakraSlots || sm.spell?.chakraSlots || 'All';
        const parsed = Array.isArray(rawSlots) ? rawSlots.map(s => String(s).toLowerCase()) : String(rawSlots).split(/[,/|;]+/).map(s => s.trim().toLowerCase()).filter(Boolean);
        const opts = (parsed.length > 0 && !parsed.includes('all'))
          ? CHAKRA_SLOTS.filter(s => s === 'None' || parsed.includes(s.toLowerCase()) || s === bound)
          : CHAKRA_SLOTS;
        const desc = String(sm.shortDescription || sm.benefit || sm.description || 'Incarnum soulmeld.').trim();
        return `
          <div class="calm-prep-subsys-card">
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
        const cd = Math.max(0, Number(v.cooldownRounds) || 0);
        const isPoor = v.pactQuality === 'poor';
        const desc = String(v.shortDescription || v.benefit || v.description || 'Bound vestige.').trim();
        return `
          <div class="calm-prep-subsys-card">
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
        const tier = m.tier || m.mysteryTier || 'Apprentice';
        const dailyMax = Math.max(1, Number(m.dailyMax) || (tier === 'Fundamental' ? 3 : 1));
        const usesLeft = m.isAtWill ? dailyMax : (m.usesLeft !== undefined ? Math.max(0, Math.min(dailyMax, Number(m.usesLeft) || 0)) : dailyMax);
        const desc = String(m.shortDescription || m.benefit || m.description || 'Shadow mystery.').trim();
        return `
          <div class="calm-prep-subsys-card">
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
        const lexicon = String(u.lexicon || u.spell?.lexicon || 'Evolving Mind');
        const uLvl = Math.max(1, Number(u.level ?? u.spell?.maneuverLvl ?? 1) || 1);
        const isCraft = /crafted\s*tool/i.test(lexicon);
        const isMap = /perfected\s*map/i.test(lexicon);
        const targetCR = isCraft ? Math.max(0, Number(u.targetCR ?? 0) || 0) : Math.max(1, Number(u.targetCR ?? defCR) || 1);
        const casts = Math.max(0, Number(u.castsToday) || 0);
        const lawDc = Number.isFinite(Number(u.lawOfResistanceDC))
          ? Number(u.lawOfResistanceDC)
          : (isMap ? (25 + 2 * uLvl + 2 * casts) : (isCraft ? ((targetCR > 0 ? 15 + 2 * targetCR : 25) + 2 * casts) : (15 + 2 * targetCR + 2 * casts)));
        const desc = String(u.shortDescription || u.benefit || u.description || 'Truename utterance.').trim();
        return `
          <div class="calm-prep-subsys-card">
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

    return `
      <section class="calm-stacked-card calm-prep-card tone-${tone}">
        ${pickerHtml ? `<div class="calm-prep-picker-wrap">${pickerHtml}</div>` : ''}
        <div class="calm-prep-subsys-grid">
          ${cardsHtml || '<div class="calm-empty-note">No entries added yet. Use the + button above to add from the compendium.</div>'}
        </div>
      </section>
    `;
  }

  function _renderWorkspaceHtml(doc, derived, disc) {
    if (disc === 'prepared') return _renderPreparedWorkspace(doc, derived);
    if (disc === 'divine') return _renderDivineWorkspace(doc, derived);
    if (disc === 'spontaneous') return _renderSpontaneousWorkspace(doc, derived);
    if (disc === 'martial') return _renderMartialWorkspace(doc);
    return _renderSubsystemWorkspace(doc, derived, disc);
  }

  // ---------------------------------------------------------------------------
  // Slot 4: At-Will / Warlock Invocations + E6 Routines, Matrix & Contingencies
  // ---------------------------------------------------------------------------
  function _renderRoutinesAndAtWillHtml(doc) {
    const blocks = [];

    // 1. At-Will SLAs & Warlock Invocations
    const grantedFn = _fn('getGrantedAtWillSpellRecords');
    const slas = grantedFn ? (grantedFn(doc) || []) : [];
    const invs = _getWarlockInvocationsOnChar(doc);
    const warlockLvls = _getWarlockClassLevels(doc);
    if (slas.length > 0 || invs.length > 0 || warlockLvls > 0) {
      const isCol = Boolean(_state.collapsed.atWill);
      const rows = [
        ...invs.map(inv => `
          <div class="calm-play-row">
            <span class="calm-info-slot-spacer">✦</span>
            <div class="calm-row-main">
              <div class="calm-row-title-line">
                <span class="calm-row-name">${_escHtml(inv.name)}</span>
                <span class="calm-mm-tag">${_escHtml(inv.grade)}</span>
              </div>
              <div class="calm-row-sub">${_escHtml(inv.desc)}</div>
            </div>
            <span class="calm-row-tag">${_escHtml(_formatActionShort(inv.action))}</span>
            <button type="button" class="calm-row-cta calm-cast-btn calm-cast-support" data-action="entity:inspect" data-entity-kind="feat" data-entity-id="${_escAttr(inv.id)}" data-entity-name="${_escAttr(inv.name)}">Inspect</button>
            <span class="calm-row-more-spacer"></span>
          </div>
        `),
        ...slas.map(r => `
          <div class="calm-play-row">
            <span class="calm-info-slot-spacer">✨</span>
            <div class="calm-row-main">
              <div class="calm-row-title-line">
                <span class="calm-row-name">${_escHtml(r.name)}</span>
                <span class="calm-mm-tag">${_escHtml(r.source || 'Granted')}</span>
              </div>
              <div class="calm-row-sub">${_escHtml(r.desc || 'At-will spell-like ability')}</div>
            </div>
            <span class="calm-row-tag">${_escHtml(r.school || 'At Will')}</span>
            <span class="calm-row-cta calm-prep-atwill-pill">At Will</span>
            <span class="calm-row-more-spacer"></span>
          </div>
        `)
      ].join('');

      blocks.push(`
        <section class="calm-stacked-card tone-violet">
          <button type="button" class="calm-section-head-btn" data-action="prep:toggle-collapse" data-section="atWill" aria-expanded="${isCol ? 'false' : 'true'}">
            <span class="calm-card-title">🌀 At-Will SLAs &amp; Warlock Invocations</span>
            <span class="calm-drawer-meta calm-num">${_escHtml(invs.length + slas.length)} · ${isCol ? '▾' : '▴'}</span>
          </button>
          ${isCol ? '' : `<div class="calm-section-body"><div class="calm-spell-rows">${rows || '<div class="calm-empty-note">No Warlock invocations or at-will SLAs recorded yet.</div>'}</div></div>`}
        </section>
      `);
    }

    // 2. Canonical E6: Routines, Spell Matrix & Contingencies
    const sc = doc?.spellcasting || {};
    const routines = Array.isArray(sc.routines) ? sc.routines : [];
    const mat = sc.matrix && sc.matrix.active ? sc.matrix : null;
    const contingencies = (Array.isArray(sc.contingencies) ? sc.contingencies : []).filter(c => c && !c.discharged);
    const totalE6 = routines.length + (mat ? 1 : 0) + contingencies.length;
    const isColR = Boolean(_state.collapsed.routines);

    const routineRows = routines.map(r => {
      const enabled = r.enabled !== false;
      const lvl = r.effectiveSlotLevel ?? r.slotLevel ?? 1;
      const metaTag = r.discipline === 'noslot' ? 'No Slot' : `L${lvl} ${r.discipline || ''}`;
      return `
        <div class="calm-play-row${!enabled ? ' spent' : ''}">
          <span class="calm-info-slot-spacer">☀️</span>
          <div class="calm-row-main">
            <div class="calm-row-title-line">
              <span class="calm-row-name">${_escHtml(r.spellName || r.name || 'Routine')}</span>
              <span class="calm-mm-tag">${_escHtml(r.autoCastOnLongRest !== false ? 'Auto Long Rest' : 'Manual')}</span>
            </div>
            <div class="calm-row-sub">${_escHtml([r.targetWeapon, r.chosenEnergy].filter(Boolean).join(' · ') || 'Morning Routine Buff')}</div>
          </div>
          <span class="calm-row-tag">${_escHtml(metaTag)}</span>
          <button type="button" class="calm-row-cta calm-cast-btn ${enabled ? 'calm-cast-control' : 'calm-cast-support'}" data-action="e6:toggle-routine" data-routine-id="${_escAttr(r.id)}">${enabled ? 'ON' : 'OFF'}</button>
          <button type="button" class="calm-row-more" data-action="e6:remove-routine" data-routine-id="${_escAttr(r.id)}" title="Remove Routine">✕</button>
        </div>
      `;
    }).join('');

    let matrixRows = '';
    if (mat) {
      const stored = (Array.isArray(mat.storedSpells) ? mat.storedSpells : []).filter(s => s && !s.released);
      matrixRows = `
        <div class="calm-prep-e6-subhead">
          <span>🔷 ${_escHtml(mat.name || 'Spell Matrix')} (${_escHtml(stored.length)}/${_escHtml(mat.maxStored || 1)}${mat.lockedDamage > 0 ? ` · −${_escHtml(mat.lockedDamage)} Max HP` : ''})</span>
          <span class="calm-prep-aug-grp">
            ${stored.length < (mat.maxStored || 1) ? '<button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="e6:open-load-matrix-modal">+ Load</button>' : ''}
            <button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="e6:dismiss-matrix">Dismiss</button>
          </span>
        </div>
        ${stored.map(sp => `
          <div class="calm-play-row">
            <span class="calm-info-slot-spacer">🔷</span>
            <div class="calm-row-main">
              <div class="calm-row-title-line"><span class="calm-row-name">${_escHtml(sp.spellName)}</span></div>
              <div class="calm-row-sub">Lvl ${_escHtml(sp.level)} · CL ${_escHtml(sp.casterLevel)}${sp.dc ? ` · DC ${_escHtml(sp.dc)}` : ''}</div>
            </div>
            <span class="calm-row-tag">Swift</span>
            <button type="button" class="calm-row-cta calm-cast-btn calm-cast-control" data-action="e6:release-matrix-spell" data-entry-id="${_escAttr(sp.id)}">Release</button>
            <span class="calm-row-more-spacer"></span>
          </div>
        `).join('')}
      `;
    }

    const ctgRows = contingencies.map(c => `
      <div class="calm-play-row">
        <span class="calm-info-slot-spacer">🔮</span>
        <div class="calm-row-main">
          <div class="calm-row-title-line">
            <span class="calm-row-name">${_escHtml(c.spellName || 'Contingency')}</span>
            <span class="calm-mm-tag">${_escHtml(c.kind || 'Spell')}</span>
          </div>
          <div class="calm-row-sub">If: "${_escHtml(c.triggerText || 'Trigger')}"</div>
        </div>
        <span class="calm-row-tag">CL ${_escHtml(c.casterLevel || 1)}</span>
        <button type="button" class="calm-row-cta calm-cast-btn calm-cast-control" data-action="e6:trigger-contingency" data-ctg-id="${_escAttr(c.id)}">Trigger</button>
        <button type="button" class="calm-row-more" data-action="e6:remove-contingency" data-ctg-id="${_escAttr(c.id)}" title="Dismiss Contingency">✕</button>
      </div>
    `).join('');

    blocks.push(`
      <section class="calm-stacked-card tone-emerald">
        <button type="button" class="calm-section-head-btn" data-action="prep:toggle-collapse" data-section="routines" aria-expanded="${isColR ? 'false' : 'true'}">
          <span class="calm-card-title">☀️ Routines, Matrix &amp; Contingencies</span>
          <span class="calm-drawer-meta calm-num">${_escHtml(totalE6)} · ${isColR ? '▾' : '▴'}</span>
        </button>
        ${isColR ? '' : `
          <div class="calm-section-body">
            <div class="calm-prep-e6-actions">
              <button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="e6:open-routine-modal">+ Routine</button>
              <button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="e6:open-matrix-modal">${mat ? '🔷 Matrix Active' : '+ Matrix'}</button>
              <button type="button" class="calm-tool-btn calm-tool-btn-sm" data-action="e6:open-contingency-modal">+ Contingency</button>
              ${routines.some(r => r && r.enabled !== false) ? '<button type="button" class="calm-prep-cta-emerald calm-tool-btn-sm" data-action="e6:run-morning-routine">☀️ Run All</button>' : ''}
            </div>
            <div class="calm-spell-rows">
              ${routineRows}${matrixRows}${ctgRows}
              ${totalE6 === 0 ? '<div class="calm-empty-note">Configure Morning Routine buffs, Spell Matrix slots, or Contingencies here.</div>' : ''}
            </div>
          </div>
        `}
      </section>
    `);

    return blocks.join('');
  }

  // ---------------------------------------------------------------------------
  // Persistent 4-Slot Shell & Granular Patching
  // ---------------------------------------------------------------------------
  function _ensurePrepShell(mount) {
    let rhythmSlot = mount.querySelector('#calm-prep-rhythm-slot');
    if (rhythmSlot) {
      return {
        rhythmSlot,
        summarySlot: mount.querySelector('#calm-prep-summary-slot'),
        workspaceSlot: mount.querySelector('#calm-prep-workspace-slot'),
        routinesSlot: mount.querySelector('#calm-prep-routines-slot')
      };
    }
    mount.innerHTML = [
      '<div id="calm-prep-rhythm-slot"></div>',
      '<div id="calm-prep-summary-slot"></div>',
      '<div id="calm-prep-workspace-slot"></div>',
      '<div id="calm-prep-routines-slot"></div>',
      '<div id="calm-prep-popover" class="calm-popover" role="dialog" aria-label="Prep details" hidden></div>'
    ].join('');
    return {
      rhythmSlot: mount.querySelector('#calm-prep-rhythm-slot'),
      summarySlot: mount.querySelector('#calm-prep-summary-slot'),
      workspaceSlot: mount.querySelector('#calm-prep-workspace-slot'),
      routinesSlot: mount.querySelector('#calm-prep-routines-slot')
    };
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
          try { next.setSelectionRange(selStart, selEnd); } catch (_) {}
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
      onlySlots.forEach(s => _dirtySlots.add(s));
    }
    if (!_isPrepLensActive()) return;

    const doc = _getDoc();
    if (!doc) return;
    const derived = _getDerived();
    const disc = _resolveActiveDiscipline(doc);
    const slots = _ensurePrepShell(mount);
    const targetSet = new Set(_dirtySlots.size > 0 ? _dirtySlots : ALL_SLOTS);

    if (targetSet.has('rhythm') && slots.rhythmSlot) {
      slots.rhythmSlot.innerHTML = _renderRhythmBarHtml(doc, derived, disc);
    }
    if (targetSet.has('summary') && slots.summarySlot) {
      _withFocusRestore(['calm-prep-search'], () => {
        slots.summarySlot.innerHTML = _renderSummaryHtml(doc, derived, disc);
      });
    }
    if (targetSet.has('workspace') && slots.workspaceSlot) {
      _withFocusRestore(['calm-prep-sb-search', `subsys-picker-search-${disc}`], () => {
        slots.workspaceSlot.innerHTML = _renderWorkspaceHtml(doc, derived, disc);
      });
    }
    if (targetSet.has('routines') && slots.routinesSlot) {
      slots.routinesSlot.innerHTML = _renderRoutinesAndAtWillHtml(doc);
    }

    targetSet.forEach(s => _dirtySlots.delete(s));
  }

  function scheduleRender(opts) {
    if (opts && Array.isArray(opts.dirty) && opts.dirty.length > 0) {
      opts.dirty.forEach(s => _dirtySlots.add(s));
    } else {
      ALL_SLOTS.forEach(s => _dirtySlots.add(s));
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

    root.Actions.register('prep:select-disc', (_el, data) => {
      const disc = (data && data.discipline) || 'spontaneous';
      _state.discipline = disc;
      _state.manualDiscipline = true;
      _state.levelFilter = 'all';
      _state.schoolFilter = 'all';
      _state.search = '';
      _closePopover();
      const setDiscFn = _fn('setActiveMagicDiscipline');
      if (setDiscFn) setDiscFn(disc, { manual: true });
      scheduleRender({ dirty: ['rhythm', 'summary', 'workspace'] });
    });

    root.Actions.register('prep:other-disciplines', (el, _data, ev) => {
      if (ev) ev.stopPropagation();
      const doc = _getDoc();
      const ctxFn = _fn('computeSubsystemContext');
      const badgeFn = _fn('getDisciplineBadgeInfo');
      const derived = _getDerived();
      const ctx = ctxFn ? ctxFn(doc) : { activeDisciplines: [] };
      const owned = new Set(ctx.activeDisciplines || []);
      owned.add(_state.discipline || 'spontaneous');
      const others = DISC_META.filter(m => !owned.has(m.key));
      if (others.length === 0) return;
      const html = others.map(m => {
        const b = badgeFn ? badgeFn(m.key, derived, Array.from(owned)) : { text: '' };
        return `<button type="button" class="calm-pop-menu-btn" data-action="prep:select-disc" data-discipline="${_escAttr(m.key)}"><span>${m.icon} ${_escHtml(m.label)}</span><span class="calm-drawer-meta calm-num">${_escHtml(b?.text || '')}</span></button>`;
      }).join('');
      _showPopover(el, 'Other Disciplines', `<div class="calm-pop-menu-list">${html}</div>`);
    });

    root.Actions.register('prep:rest-menu', (el, data, ev) => {
      if (ev) ev.stopPropagation();
      const disc = (data && data.discipline) || _state.discipline || 'spontaneous';
      const restoreBtn = disc === 'prepared'
        ? '<button type="button" class="calm-pop-menu-btn" data-action="spells:restore-all-prepared"><span>✨ Restore Prepared Slots</span></button>'
        : (disc === 'divine'
          ? '<button type="button" class="calm-pop-menu-btn" data-action="spells:restore-all-divine"><span>✨ Restore Divine Slots</span></button>'
          : (disc === 'spontaneous'
            ? '<button type="button" class="calm-pop-menu-btn" data-action="spells:restore-all"><span>✨ Restore Spell Slots</span></button>'
            : (disc === 'martial'
              ? '<button type="button" class="calm-pop-menu-btn" data-action="maneuver:recover-all"><span>↺ Recover All Maneuvers</span></button>'
              : '')));
      const html = `
        <div class="calm-pop-menu-list">
          ${restoreBtn}
          <button type="button" class="calm-pop-menu-btn" data-action="hud:short-rest"><span>☕ Short Rest (5–15 min)</span></button>
          <button type="button" class="calm-pop-menu-btn" data-action="hud:long-rest"><span>🌙 Long Rest (8 Hours)</span></button>
        </div>
      `;
      _showPopover(el, 'Rest & Recovery', html);
    });

    root.Actions.register('prep:set-level', (_el, data) => {
      const raw = data ? data.level : 'all';
      if (raw === 'all') {
        _state.levelFilter = 'all';
      } else {
        const next = String(Number(raw));
        _state.levelFilter = String(_state.levelFilter) === next ? 'all' : Number(raw);
      }
      scheduleRender({ dirty: ['summary', 'workspace'] });
    });

    root.Actions.register('prep:search', (el) => {
      _state.search = el ? String(el.value || '') : '';
      scheduleRender({ dirty: ['workspace'] });
    });

    root.Actions.register('prep:school', (el) => {
      _state.schoolFilter = el ? String(el.value || 'all') : 'all';
      scheduleRender({ dirty: ['workspace'] });
    });

    root.Actions.register('prep:sb-search', (el) => {
      _state.spellbookSearch = el ? String(el.value || '') : '';
      scheduleRender({ dirty: ['workspace'] });
    });

    root.Actions.register('prep:maneuver-type', (_el, data) => {
      _state.maneuverType = (data && data.type) || 'all';
      scheduleRender({ dirty: ['workspace'] });
    });

    root.Actions.register('prep:toggle-collapse', (_el, data) => {
      const sec = data && data.section;
      if (!sec) return;
      _state.collapsed[sec] = !_state.collapsed[sec];
      scheduleRender({ dirty: ['routines'] });
    });

    root.Actions.register('prep:spell-info', (el, data, ev) => {
      if (ev) ev.stopPropagation();
      const doc = _getDoc();
      const disc = (data && data.discipline) || 'prepared';
      const idx = Number(data && data.idx);
      const list = disc === 'prepared'
        ? (doc?.spellcasting?.preparedSpells || [])
        : (disc === 'divine' ? (doc?.spellcasting?.divineSpells || []) : (doc?.spellcasting?.knownSpells || doc?.spellcasting?.spellsKnown || []));
      const sp = list[idx];
      if (!sp) return;
      const mm = _getSpellMmInfo(sp);
      const meta = _getSpellMeta(sp, 'Universal');
      const dc = _getRowSaveDc(sp, mm.effectiveSpellLevel, disc, idx);
      const desc = String(sp.description || sp.shortDescription || sp.benefit || sp.summary || 'No description available.');
      const rows = [
        { label: 'Level', value: String(mm.effectiveSlotLevel) },
        { label: 'School', value: String(meta.school) },
        { label: 'Casting Time', value: String(mm.castAction || sp.action || sp.castingTime || 'Standard Action') },
        sp.range ? { label: 'Range', value: String(sp.range) } : null,
        (sp.duration || sp.durationText) ? { label: 'Duration', value: String(sp.duration || sp.durationText) } : null,
        meta.hasSave ? { label: 'Save DC', value: `DC ${dc}` } : null
      ].filter(Boolean);
      const html = `
        <div class="calm-pop-meta-grid">
          ${rows.map(r => `<span class="calm-pop-meta-lbl">${_escHtml(r.label)}</span><span class="calm-pop-meta-val">${_escHtml(r.value)}</span>`).join('')}
        </div>
        <div class="calm-pop-desc">${_escHtml(desc)}</div>
      `;
      _showPopover(el, `🔮 ${sp.name || 'Spell'}`, html);
    });

    root.Actions.register('prep:sb-info', (el, data, ev) => {
      if (ev) ev.stopPropagation();
      const doc = _getDoc();
      const eId = String((data && data.entryId) || '');
      const e = (doc?.spellcasting?.spellbook || []).find(x => x && String(x.entryId || '') === eId);
      if (!e) return;
      const meta = _getSpellMeta(e, 'Universal');
      const desc = String(e.description || e.shortDescription || e.benefit || 'Spellbook entry.');
      const html = `
        <div class="calm-pop-meta-grid">
          <span class="calm-pop-meta-lbl">Level</span><span class="calm-pop-meta-val">${_escHtml(e.level || 0)}</span>
          <span class="calm-pop-meta-lbl">School</span><span class="calm-pop-meta-val">${_escHtml(meta.school)}</span>
          <span class="calm-pop-meta-lbl">Mastery</span><span class="calm-pop-meta-val">${e.spellMastery ? '⭐ Mastered' : 'Standard'}</span>
        </div>
        <div class="calm-pop-desc">${_escHtml(desc)}</div>
      `;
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
      const desc = String(m.description || m.shortDescription || m.benefit || m.notes || 'Tome of Battle entry.');
      const html = `
        <div class="calm-pop-meta-grid">
          <span class="calm-pop-meta-lbl">Discipline</span><span class="calm-pop-meta-val">${_escHtml(m.discipline || 'Martial')}</span>
          <span class="calm-pop-meta-lbl">Level</span><span class="calm-pop-meta-val">${_escHtml(m.level || 1)}</span>
          <span class="calm-pop-meta-lbl">Type</span><span class="calm-pop-meta-val">${_escHtml(pool === 'stance' ? 'Stance' : (m.type || 'Maneuver'))}</span>
        </div>
        <div class="calm-pop-desc">${_escHtml(desc)}</div>
      `;
      _showPopover(el, `⚔️ ${m.name || 'Maneuver'}`, html);
    });

    root.Actions.register('prep:row-more', (el, data, ev) => {
      if (ev) ev.stopPropagation();
      const doc = _getDoc();
      const disc = (data && data.discipline) || 'prepared';
      const idx = Number(data && data.idx);
      const isDom = data && data.domain === 'true';
      const list = disc === 'prepared'
        ? (doc?.spellcasting?.preparedSpells || [])
        : (disc === 'divine' ? (doc?.spellcasting?.divineSpells || []) : (doc?.spellcasting?.knownSpells || doc?.spellcasting?.spellsKnown || []));
      const sp = list[idx];
      if (!sp) return;

      const items = [];
      if (disc === 'prepared' || disc === 'divine') {
        items.push(`<button type="button" class="calm-pop-menu-btn" data-action="spells:edit-metamagic" data-discipline="${_escAttr(disc)}" data-idx="${_escAttr(idx)}" data-instance-id="${_escAttr(sp.instanceId || '')}"><span>✨ Edit Metamagic</span></button>`);
      }
      if (disc === 'divine' && !isDom) {
        const spontProf = _fn('getDivineSpontaneousProfile') ? root.getDivineSpontaneousProfile(doc) : { canConvert: false };
        const divInfo = _fn('getDivineCasterInfo') ? root.getDivineCasterInfo() : { cl: 1 };
        const mm = _getSpellMmInfo(sp);
        const convFn = _fn('getDivineSpontaneousTargetInfo');
        const convInfo = (spontProf.canConvert && convFn) ? convFn(mm.effectiveSlotLevel, divInfo.cl, spontProf.conversionType) : null;
        if (convInfo) {
          items.push(`<button type="button" class="calm-pop-menu-btn" data-action="spells:cast-cleric-spontaneous" data-idx="${_escAttr(idx)}"><span>✨ Convert: ${_escHtml(convInfo.shortLabel)}</span></button>`);
        }
      }
      if (disc === 'spontaneous') {
        items.push(`<button type="button" class="calm-pop-menu-btn" data-action="spells:cast-spontaneous" data-idx="${_escAttr(idx)}"><span>🔮 Cast Now</span></button>`);
      }
      const delAction = disc === 'prepared' ? 'spells:delete-prepared' : (disc === 'divine' ? 'spells:delete-divine' : 'spells:delete-known');
      items.push(`<button type="button" class="calm-pop-menu-btn" data-action="entity:inspect" data-entity-kind="spell" data-entity-id="${_escAttr(sp.id || sp.baseEntryId || '')}" data-entity-name="${_escAttr(sp.name || '')}" data-entity-index="${_escAttr(idx)}" data-discipline="${_escAttr(disc)}"><span>🔍 Inspect / Rule Crafter</span></button>`);
      items.push(`<button type="button" class="calm-pop-menu-btn" data-action="${_escAttr(delAction)}" data-idx="${_escAttr(idx)}"><span>🗑️ Remove</span></button>`);
      _showPopover(el, sp.name || 'Spell Options', `<div class="calm-pop-menu-list">${items.join('')}</div>`);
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
        `<button type="button" class="calm-pop-menu-btn" data-action="entity:inspect" data-entity-kind="spell" data-entity-id="${_escAttr(e.id || '')}" data-entity-name="${_escAttr(e.name || '')}"><span>🔍 Inspect / Rule Crafter</span></button>`,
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
        !isStance ? `<button type="button" class="calm-pop-menu-btn" data-action="spells:toggle-maneuver-readied" data-name="${_escAttr(escape(nm))}"><span>⚔️ ${_escHtml(pool === 'readied' ? 'Unready from Deck' : 'Ready in Deck')}</span></button>` : '',
        `<button type="button" class="calm-pop-menu-btn" data-action="spells:delete-maneuver" data-name="${_escAttr(escape(nm))}" data-stance="${isStance ? 'true' : 'false'}"><span>🗑️ Forget</span></button>`
      ].filter(Boolean).join('');
      _showPopover(el, nm || 'Maneuver', `<div class="calm-pop-menu-list">${items}</div>`);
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
          if (sl.includes('*')) {
            scheduleRender();
            return;
          }
          const dirty = new Set();
          if (sl.some(s => s === 'spells' || s === 'maneuvers' || s === 'abilities' || s === 'effects' || s === 'inventory')) {
            dirty.add('rhythm');
            dirty.add('summary');
            dirty.add('workspace');
            dirty.add('routines');
          }
          scheduleRender({ dirty: Array.from(dirty) });
        }
      });
    }

    if (typeof document !== 'undefined') {
      document.addEventListener('click', (ev) => {
        const pop = document.getElementById('calm-prep-popover');
        if (!pop || pop.hidden) return;
        if (ev.target && ev.target.closest && ev.target.closest('#calm-prep-popover')) {
          if (ev.target.closest('.calm-pop-menu-btn')) {
            setTimeout(_closePopover, 0);
          }
          return;
        }
        _closePopover();
      });
      document.addEventListener('keydown', (ev) => {
        if (ev.key === 'Escape') _closePopover();
      });
    }

    if (typeof window !== 'undefined') {
      window.addEventListener('resize', () => {
        _syncOwnership();
        if (_isPrepLensActive()) scheduleRender();
      });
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
