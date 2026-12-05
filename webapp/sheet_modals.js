/**
 * Joyful-Fermi — Unified Calm Modal Workflows (`window.CalmModals`)
 *
 * Implements canonical Option A (Single Column + Inline Expand) modals on top of
 * `UI.Calm.Modal` across 3 fixed tiers (`lg` 760x680, `md` 560px, `sm` 460px) and
 * automatic <=767px Mobile Bottom Sheets, reusing existing RAW game logic via
 * module bridges without altering the Classic shell.
 */
(function (root) {
  'use strict';

  const LEARN_ID = 'calm-modal-learn';
  const ADD_ITEM_ID = 'calm-modal-add-item';
  const SLOT_EQUIP_ID = 'calm-modal-slot-equip';
  const READY_MNV_ID = 'calm-modal-ready-maneuver';
  const SUBSYS_ID = 'calm-modal-subsys';
  const WILD_SHAPE_ID = 'calm-modal-wild-shape';
  const LEVEL_UP_ID = 'calm-modal-level-up';
  const FEAT_PICKER_ID = 'calm-modal-feat-picker';
  const DOMAIN_PICKER_ID = 'calm-modal-domain-picker';
  const COMPANION_ID = 'calm-modal-companion';
  const CUSTOM_SKILL_ID = 'calm-modal-custom-skill';
  const SKILL_CONSOL_ID = 'calm-modal-skill-consolidation';
  const RACE_TPL_ID = 'calm-modal-race-templates';
  const ABILITY_SCORES_ID = 'calm-modal-ability-scores';
  const PORTRAIT_ID = 'calm-modal-portrait';
  const TABLE_RULES_ID = 'calm-modal-table-rules';
  const SETTINGS_ID = 'calm-modal-settings';
  const SLOTS_ID = 'calm-modal-spell-slots';

  const CORE_PHB_CLASSES = new Set([
    'Barbarian', 'Bard', 'Cleric', 'Druid', 'Fighter',
    'Monk', 'Paladin', 'Ranger', 'Rogue', 'Sorcerer', 'Wizard'
  ]);

  const POINT_BUY_COSTS = { 8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 6, 15: 8, 16: 10, 17: 13, 18: 16 };

  const WONDROUS_CAT_SET = new Set([
    'Ring', 'Head', 'Eyes', 'Neck', 'Shoulders', 'Torso', 'Belt',
    'Bracers', 'Gloves', 'Boots', 'Tool', 'Rod', 'Staff', 'Wondrous', 'Other'
  ]);

  const _state = {
    learn: {
      type: 'Spell',
      poolOverride: null,
      levelFilter: 'all',
      sourceFilter: 'auto',
      query: '',
      expandedKey: ''
    },
    addItem: {
      catFilter: 'all',
      query: '',
      expandedKey: '',
      aiStatus: null,
      aiEntries: null,
      aiError: ''
    },
    equip: {
      slotKey: '',
      companion: false,
      showAll: false,
      query: '',
      expandedKey: ''
    },
    ready: {
      slotIdx: 0,
      expandedKey: ''
    },
    subsys: {
      discipline: '',
      levelFilter: 'all',
      query: '',
      expandedKey: ''
    },
    wildShape: {
      typeFilter: 'all',
      query: '',
      expandedKey: ''
    },
    levelUp: {
      mode: 'add',
      levelIdx: 0,
      plan: false,
      showCatalog: false,
      catFilter: 'core',
      query: '',
      expandedKey: ''
    },
    featPicker: {
      levelIdx: 0,
      category: 'Regular Feat',
      locked: false,
      eligibleOnly: false,
      showAll: false,
      query: '',
      expandedKey: '',
      targetText: ''
    },
    domainPicker: {
      levelIdx: 0,
      slotIdx: 0,
      dmOverride: false,
      query: '',
      expandedKey: ''
    },
    companion: {
      tab: 'overview',
      kind: 'animal_companion',
      customName: '',
      query: '',
      expandedKey: ''
    },
    customSkill: {
      name: '',
      stat: 'int',
      ranks: 0,
      isClass: true,
      untrained: false,
      acp: false
    },
    skillConsol: {
      merged: true
    },
    raceTpl: {
      tab: 'races',
      query: '',
      expandedKey: ''
    },
    abilityModal: {
      mode: 'pointbuy',
      budget: 28,
      scores: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
      rollPool: [],
      selectedPoolIdx: -1
    },
    portrait: {
      urlInput: ''
    },
    settings: {
      tab: 'appearance',
      apiInput: '',
      sourcesQuery: ''
    },
    slots: {
      sourceKey: 'spontaneous',
      focusLvl: undefined
    }
  };

  let _itemSearchTimer = null;
  const _bridges = {};

  function registerBridge(name, api) {
    if (name && api && typeof api === 'object') {
      _bridges[String(name)] = api;
    }
  }

  function _getRmWizardIcon() {
    if (root.RuleMaster && typeof root.RuleMaster.getWizardIconSvg === 'function') {
      return root.RuleMaster.getWizardIconSvg('rm-wiz-ico');
    }
    return '<svg class="rm-wiz-ico" viewBox="0 0 24 24" width="16" height="16" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M12.8 2.2 6.8 13.4h10.4L12.8 2.2Z" fill="#4f46e5" stroke="#312e81" stroke-width="1.2" stroke-linejoin="round"/><path d="M7.6 11.4h8.8l.6 2H7l.6-2Z" fill="#eab308"/><ellipse cx="12" cy="14" rx="8.6" ry="2.2" fill="#3730a3" stroke="#1e1b4b" stroke-width="1.1"/><path d="M8.4 15.6c0 2 1.6 3.5 3.6 3.5s3.6-1.5 3.6-3.5" fill="#f3bd88"/><path d="M7.6 17.6c1.2 2.9 3.1 4.4 4.4 4.4s3.2-1.5 4.4-4.4c-1.4.8-2.9 1.1-4.4 1.1s-3-.3-4.4-1.1Z" fill="#e2e8f0"/><circle cx="10.4" cy="16.4" r=".75" fill="#1e293b"/><circle cx="13.6" cy="16.4" r=".75" fill="#1e293b"/><path d="M12.5 5.4l.45 1.1 1.15.1-.88.75.26 1.12-.98-.6-.98.6.26-1.12-.88-.75 1.15-.1.45-1.1Z" fill="#fde047"/></svg>';
  }

  function _escHtml(v) {
    if (root.UI && typeof root.UI.escapeHtml === 'function') return root.UI.escapeHtml(v);
    return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function _escAttr(v) {
    if (root.UI && typeof root.UI.escapeAttr === 'function') return root.UI.escapeAttr(v);
    return String(v ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function _cleanDesc(raw) {
    return String(raw || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function _toKebabAttr(key) {
    return String(key || '').replace(/[A-Z]/g, m => `-${m.toLowerCase()}`);
  }

  function _attrsFromMap(map) {
    if (!map || typeof map !== 'object') return '';
    return Object.entries(map)
      .filter(([, v]) => v !== undefined && v !== null)
      .map(([k, v]) => `data-${_toKebabAttr(k)}="${_escAttr(v)}"`)
      .join(' ');
  }

  function _buildBuildModalRowHtml(cfg = {}) {
    const badges = Array.isArray(cfg.metaBadges) ? cfg.metaBadges.filter(Boolean) : [];
    const meta = badges.map(b => {
      const cls = b.cls ? ` ${b.cls}` : '';
      return `<span class="calm-m-pill${_escAttr(cls)}">${_escHtml(b.label || '')}</span>`;
    }).join(' ');
    const extraAttrs = _attrsFromMap(cfg.rowData);
    const ctaAttrs = _attrsFromMap(cfg.ctaData);
    const ctaActAttr = cfg.ctaAction ? ` data-action="${_escAttr(cfg.ctaAction)}"` : '';
    const ctaDisAttr = cfg.ctaDisabled ? ' disabled' : '';
    const ctaCls = `calm-m-btn${cfg.ctaCls ? ` ${cfg.ctaCls}` : ''}`;
    const actionHtml = cfg.ctaLabel
      ? `<button type="button" class="${_escAttr(ctaCls)}"${ctaActAttr}${ctaAttrs ? ` ${ctaAttrs}` : ''}${ctaDisAttr}>${_escHtml(cfg.ctaLabel)}</button>`
      : '';
    return root.UI.Calm.Modal.buildRowHtml({
      id: cfg.id || '',
      title: cfg.title || '',
      meta,
      summary: cfg.subtitle || '',
      rowAction: cfg.rowAction || '',
      extraAttrs,
      expanded: Boolean(cfg.expanded),
      detailHtml: cfg.detailHtml || '',
      actionHtml
    });
  }

  function _getDoc() {
    if (root.CharStore && typeof root.CharStore.getDoc === 'function') {
      return root.CharStore.getDoc() || root.character || null;
    }
    return root.character || null;
  }

  function isCalmActive() {
    if (root.Sheet && root.Sheet.shell && typeof root.Sheet.shell.isCalmLayout === 'function') {
      return Boolean(root.Sheet.shell.isCalmLayout() && root.UI && root.UI.Calm && root.UI.Calm.Modal);
    }
    return Boolean(
      typeof document !== 'undefined'
      && document.documentElement
      && document.documentElement.getAttribute('data-sheet-shell') === 'calm'
      && root.UI
      && root.UI.Calm
      && root.UI.Calm.Modal
    );
  }

  function isOpen(id) {
    return Boolean(root.UI && root.UI.Calm && root.UI.Calm.Modal && root.UI.Calm.Modal.isOpen(id));
  }

  function close(id) {
    if (root.UI && root.UI.Calm && root.UI.Calm.Modal) {
      return root.UI.Calm.Modal.close(id);
    }
    return false;
  }

  function _renderSegTrack(actionName, items, activeVal, dataAttr = 'val') {
    return `
      <div class="calm-seg-track">
        ${items.map(it => {
          const isAct = String(it.val) === String(activeVal);
          return `<button type="button" class="calm-seg-btn${isAct ? ' active is-active' : ''}" data-action="${_escAttr(actionName)}" data-${_escAttr(dataAttr)}="${_escAttr(it.val)}">${_escHtml(it.label)}${it.count !== undefined ? ` <span class="calm-m-seg-cnt calm-num">${_escHtml(it.count)}</span>` : ''}</button>`;
        }).join('')}
      </div>
    `;
  }

  // ===========================================================================
  // 1. + LEARN SPELLS / MANEUVERS / STANCES (`lg` 760x680)
  // ===========================================================================
  function _getSpellsBridge() {
    return _bridges.spells || null;
  }

  function _buildLearnSourceOptions(type, selectedSource) {
    const b = _getSpellsBridge();
    if (type === 'Spell') {
      const opts = [
        ['auto', 'Auto (Class)'],
        ['cleric', 'Cleric Spells'],
        ['char_domains', 'My Selected Domains'],
        ['domain', 'All Cleric Domains'],
        ['druid', 'Druid Spells'],
        ['paladin', 'Paladin Spells'],
        ['ranger', 'Ranger Spells'],
        ['divine', 'All Divine Classes'],
        ['sor_wiz', 'Sorcerer / Wizard'],
        ['bard', 'Bard Spells'],
        ['arcane', 'All Arcane Classes'],
        ['epic', 'Epic Spells (Lv 10)'],
        ['all', 'All Spells']
      ];
      return opts.map(([val, lbl]) => `<option value="${_escAttr(val)}"${selectedSource === val ? ' selected' : ''}>${_escHtml(lbl)}</option>`).join('');
    }
    const initInfo = b && typeof b.getInitiatorInfo === 'function' ? b.getInitiatorInfo() : null;
    const opts = [
      ['all', 'All 9 Disciplines'],
      ['class', initInfo?.adeptClass ? `${initInfo.adeptClass} Disciplines` : 'Class Disciplines'],
      ['Desert Wind', 'Desert Wind'],
      ['Devoted Spirit', 'Devoted Spirit'],
      ['Diamond Mind', 'Diamond Mind'],
      ['Iron Heart', 'Iron Heart'],
      ['Setting Sun', 'Setting Sun'],
      ['Shadow Hand', 'Shadow Hand'],
      ['Stone Dragon', 'Stone Dragon'],
      ['Tiger Claw', 'Tiger Claw'],
      ['White Raven', 'White Raven']
    ];
    return opts.map(([val, lbl]) => `<option value="${_escAttr(val)}"${selectedSource === val ? ' selected' : ''}>${_escHtml(lbl)}</option>`).join('');
  }

  function _getLearnHeaderMeta(type, targetPool, rawOverride) {
    const doc = _getDoc();
    const b = _getSpellsBridge();
    if (type === 'Maneuver' || type === 'Stance') {
      const initInfo = b ? b.getInitiatorInfo() : null;
      const list = type === 'Maneuver' ? (doc?.tomeOfBattle?.maneuversKnown || []) : (doc?.tomeOfBattle?.stancesKnown || []);
      const maxQ = type === 'Maneuver' ? (initInfo?.maxKnownManeuvers || 0) : (initInfo?.maxKnownStances || 0);
      const clsLbl = initInfo?.adeptClass || 'Martial';
      return {
        icon: type === 'Maneuver' ? '⚔️' : '🥋',
        title: type === 'Maneuver' ? 'Learn Maneuvers' : 'Learn Stances',
        badge: `${clsLbl} · Known ${list.length}/${maxQ}`
      };
    }
    if (rawOverride === 'spellbook') {
      return { icon: '📘', title: 'Scribe to Spellbook', badge: 'Spellbook' };
    }
    if (targetPool === 'prepared') {
      return { icon: '📖', title: 'Prepare Spells', badge: 'Prepared Slots' };
    }
    if (targetPool === 'divine') {
      return {
        icon: root._spellPickerIsDomainSlot ? '⚜️' : '✨',
        title: root._spellPickerIsDomainSlot ? 'Prepare Domain Spell' : 'Prepare Divine Spells',
        badge: root._spellPickerIsDomainSlot ? 'Domain Slot' : 'Divine Slots'
      };
    }
    return { icon: '🔮', title: 'Learn Spontaneous Spells', badge: 'Spells Known' };
  }

  function _computeLearnRowsData() {
    const b = _getSpellsBridge();
    const doc = _getDoc();
    if (!b || !doc) return { matches: [], badgeText: '', targetPool: 'spontaneous', effectiveSource: 'auto', initInfo: null };

    const type = _state.learn.type || 'Spell';
    const rawOverride = _state.learn.poolOverride;
    const targetPool = rawOverride === 'spellbook' ? 'prepared' : (root._spellPickerTargetPool || 'spontaneous');
    const selectedSource = _state.learn.sourceFilter || 'auto';
    const effectiveSource = (type === 'Spell' && selectedSource === 'auto')
      ? b.resolveAutoSource(targetPool)
      : selectedSource;
    const levelFilter = String(_state.learn.levelFilter ?? 'all');
    const query = String(_state.learn.query || '').toLowerCase().trim();
    const initInfo = (type === 'Maneuver' || type === 'Stance') ? b.getInitiatorInfo() : null;

    const allDb = b.getCombinedCatalog();
    const matches = allDb.filter(item => {
      if (!item || b.isChildEntry(item)) return false;
      const itemType = String(item.type || '').toLowerCase();
      const itemCat = String(item.category || '').toLowerCase();
      let isTypeMatch = false;
      if (type === 'Spell') {
        isTypeMatch = itemType.includes('spell') || itemCat.includes('spell');
        if (isTypeMatch && !b.isMatchingSource(item, effectiveSource)) return false;
      } else if (type === 'Maneuver') {
        isTypeMatch = (itemType.includes('maneuver') || itemCat.includes('maneuver')) && !itemType.includes('stance') && !itemCat.includes('stance');
      } else if (type === 'Stance') {
        isTypeMatch = itemType.includes('stance') || itemCat.includes('stance');
      }
      if (!isTypeMatch) return false;

      if (type === 'Maneuver' || type === 'Stance') {
        const itemDisc = String(item.discipline || item.school || '').trim();
        if (selectedSource === 'class' && initInfo && Array.isArray(initInfo.classDisciplines)) {
          if (!initInfo.classDisciplines.some(d => d.toLowerCase() === itemDisc.toLowerCase())) return false;
        } else if (selectedSource && !['all', 'auto', 'arcane', 'divine', 'class'].includes(selectedSource)) {
          if (itemDisc.toLowerCase() !== selectedSource.toLowerCase()) return false;
        }
      }

      if (levelFilter !== 'all') {
        const itemLvl = type === 'Spell'
          ? b.resolveLevel(item, targetPool, effectiveSource)
          : (item.level !== undefined ? Number(item.level) : null);
        if (String(itemLvl ?? '') !== levelFilter) return false;
      }

      if (query) {
        const name = String(item.name || '').toLowerCase();
        const school = String(item.school || item.category || item.discipline || '').toLowerCase();
        const subT = String(item.subType || '').toLowerCase();
        const desc = String(item.benefit || item.shortDescription || item.description || item.desc || '').toLowerCase();
        if (!name.includes(query) && !school.includes(query) && !subT.includes(query) && !desc.includes(query)) return false;
      }
      return true;
    });

    matches.sort((a, bItem) => {
      const lvlA = type === 'Spell' ? (b.resolveLevel(a, targetPool, effectiveSource) ?? 99) : (Number(a.level) || 0);
      const lvlB = type === 'Spell' ? (b.resolveLevel(bItem, targetPool, effectiveSource) ?? 99) : (Number(bItem.level) || 0);
      if (lvlA !== lvlB) return lvlA - lvlB;
      return String(a.name || '').localeCompare(String(bItem.name || ''));
    });

    const hdrMeta = _getLearnHeaderMeta(type, targetPool, rawOverride);
    return { matches, hdrMeta, targetPool, rawOverride, effectiveSource, initInfo };
  }

  function _renderLearnModalBodyAndFooter() {
    const b = _getSpellsBridge();
    const doc = _getDoc();
    if (!b || !doc || !isOpen(LEARN_ID)) return;

    const { matches, hdrMeta, targetPool, rawOverride, effectiveSource, initInfo } = _computeLearnRowsData();
    const type = _state.learn.type || 'Spell';
    const activeMm = b.getMetamagic();
    const mmActive = (type === 'Spell' && (targetPool === 'prepared' || targetPool === 'divine') && activeMm.length > 0) ? activeMm : [];
    const totalMatches = matches.length;
    const query = String(_state.learn.query || '').trim();
    const displayMatches = (!query && totalMatches > 60) ? matches.slice(0, 60) : matches;

    let bodyHtml = '';
    if (displayMatches.length === 0) {
      const safeQ = _escHtml(query);
      bodyHtml = `
        <div class="calm-modal-scroll">
          <div class="calm-m-empty">
            <div class="calm-m-empty-ico">🔍</div>
            <p class="calm-m-empty-title">No matching ${_escHtml(type.toLowerCase())} found${safeQ ? ` for "${safeQ}"` : ''}.</p>
            <p class="calm-m-empty-sub">Search official 3.5e sourcebooks using Rule Master or broaden your level/source filter.</p>
            ${query ? `<button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-learn:ai">✨ Craft "${safeQ}" with Rule Master</button>` : ''}
          </div>
        </div>
      `;
    } else {
      const rowsHtml = displayMatches.map(item => {
        const cleanName = String(item.name || '').toLowerCase().trim();
        let alreadyKnown = false;
        if (type === 'Spell') {
          if (rawOverride === 'spellbook') {
            const cid = b.getSpellbookClassId ? b.getSpellbookClassId() : '';
            const sb = cid ? (doc.spellcasting?.spellbooks?.[cid] || []) : [];
            alreadyKnown = sb.some(s => String(s.name || '').toLowerCase().trim() === cleanName);
          } else if (targetPool === 'divine' || targetPool === 'prepared') {
            alreadyKnown = false;
          } else {
            alreadyKnown = (doc.spellcasting?.knownSpells || []).some(s => String(s.name || '').toLowerCase().trim() === cleanName);
          }
        } else if (type === 'Maneuver') {
          alreadyKnown = (doc.tomeOfBattle?.maneuversKnown || []).some(m => String(m.name || '').toLowerCase().trim() === cleanName);
        } else if (type === 'Stance') {
          alreadyKnown = (doc.tomeOfBattle?.stancesKnown || []).some(st => String(st.name || '').toLowerCase().trim() === cleanName);
        }

        const itemLvlDisplay = type === 'Spell'
          ? b.resolveLevel(item, targetPool, effectiveSource)
          : (item.level !== undefined ? item.level : null);

        let isLevelFull = false;
        let isLocked = false;
        let lockText = '';
        let lockTitle = '';
        let countText = '';
        let effLvl = itemLvlDisplay !== null ? Number(itemLvlDisplay) : 0;

        if (type === 'Spell') {
          if (item.epic || item.isEpic) {
            isLocked = true;
            lockText = '🔒 Epic';
            lockTitle = 'Requires Epic Spellcasting feat (ELH p.55).';
          } else if (rawOverride !== 'spellbook') {
            const baseNum = itemLvlDisplay !== null ? Number(itemLvlDisplay) : 0;
            let mmBlocked = false;
            if (mmActive.length > 0 && root.RuleEngine && typeof root.RuleEngine.resolveMetamagic === 'function') {
              const mmRes = root.RuleEngine.resolveMetamagic({ level: baseNum, baseLevel: baseNum }, doc, { metamagicOverride: mmActive });
              effLvl = Number(mmRes.effectiveSlotLevel);
              const maxAllowed = Number(root.RuleEngine?.rulesets?.dnd35?.metamagicRules?.maxSpellLevel) || 9;
              if (effLvl > maxAllowed) mmBlocked = true;
            } else {
              effLvl = baseNum;
            }
            if (targetPool === 'spontaneous') {
              const quota = b.getKnownQuota(effLvl);
              const cur = (doc.spellcasting?.knownSpells || []).filter(s => Number(s.level) === effLvl).length;
              isLevelFull = cur >= quota;
              countText = `${cur}/${quota}`;
            } else if (targetPool === 'prepared') {
              const sv = b.getSpellsView();
              const cap = root.RuleEngine?.getSlotCapacity ? root.RuleEngine.getSlotCapacity(sv, 'prepared', effLvl, { character: doc }) : { daily: 0 };
              const cur = (doc.spellcasting?.preparedSpells || []).filter(s => b.getPrepMmInfo(s).effectiveSlotLevel === effLvl).length;
              isLevelFull = mmBlocked || cap.daily <= 0 || cur >= cap.daily;
              countText = mmBlocked ? `L${effLvl}>9` : `${cur}/${cap.daily}`;
            } else if (targetPool === 'divine') {
              const sv = b.getSpellsView();
              const cap = root.RuleEngine?.getSlotCapacity ? root.RuleEngine.getSlotCapacity(sv, 'divine', effLvl, { character: doc, hasDomainCap: b.hasDomainCap(doc) }) : { regularDaily: 0, domainDaily: 0 };
              const isDomTarget = Boolean(root._spellPickerIsDomainSlot || effectiveSource === 'char_domains' || effectiveSource === 'domain');
              if (isDomTarget) {
                const cur = (doc.spellcasting?.divineSpells || []).filter(s => b.getPrepMmInfo(s).effectiveSlotLevel === effLvl && s.isDomainSpell).length;
                isLevelFull = mmBlocked || cap.domainDaily <= 0 || cur >= cap.domainDaily;
                countText = mmBlocked ? `L${effLvl}>9` : `${cur}/${cap.domainDaily}`;
              } else {
                const cur = (doc.spellcasting?.divineSpells || []).filter(s => b.getPrepMmInfo(s).effectiveSlotLevel === effLvl && !s.isDomainSpell).length;
                isLevelFull = mmBlocked || cap.regularDaily <= 0 || cur >= cap.regularDaily;
                countText = mmBlocked ? `L${effLvl}>9` : `${cur}/${cap.regularDaily}`;
              }
            }
          }
        } else if (type === 'Maneuver' || type === 'Stance') {
          const mLvl = Number(item.level) || 1;
          const knownList = type === 'Maneuver' ? (doc.tomeOfBattle?.maneuversKnown || []) : (doc.tomeOfBattle?.stancesKnown || []);
          const curKnown = knownList.length;
          const maxQuota = type === 'Maneuver' ? (initInfo?.maxKnownManeuvers || 0) : (initInfo?.maxKnownStances || 0);
          const slotCeilings = type === 'Maneuver' ? (initInfo?.maneuverSlotCeilings || []) : (initInfo?.stanceSlotCeilings || []);
          const remCeilings = b.computeRemainingCeilings(knownList, slotCeilings);
          const maxSlotCeiling = slotCeilings.length > 0 ? Math.max(...slotCeilings) : (initInfo?.maxManeuverLvl || 0);
          const maxOpenSlotCeiling = remCeilings.length > 0 ? Math.max(...remCeilings) : 0;
          const itemDisc = String(item.discipline || item.school || '').trim();
          const hasClassDisc = !initInfo?.classDisciplines || initInfo.classDisciplines.length === 0 || initInfo.classDisciplines.some(d => d.toLowerCase() === itemDisc.toLowerCase());
          const canCross = (type === 'Maneuver' ? (initInfo?.martialStudyCount || 0) > 0 : (initInfo?.martialStanceCount || 0) > 0) || Boolean(initInfo?.isMartialBoon) || (type === 'Maneuver' ? (initInfo?.dmKnownBonus || 0) > 0 : (initInfo?.dmStanceBonus || 0) > 0);
          const prereqCheck = b.checkDisciplinePrereq(item, doc);

          countText = `${curKnown}/${maxQuota}`;
          if (!initInfo || !initInfo.hasClass || maxQuota <= 0) {
            isLocked = true;
            lockText = '🔒 No Martial Class';
            lockTitle = `Requires a Martial Adept class or ${type === 'Maneuver' ? 'Martial Study' : 'Martial Stance'} feat.`;
          } else if (!hasClassDisc && !canCross) {
            isLocked = true;
            lockText = '🔒 Non-Class Disc.';
            lockTitle = `${itemDisc} requires Martial ${type} feat.`;
          } else if (mLvl > (initInfo.maxManeuverLvl || 0)) {
            isLocked = true;
            lockText = `🔒 Req IL ${mLvl * 2 - 1}+`;
            lockTitle = `Requires Initiator Level ${mLvl * 2 - 1}+ (current IL: ${initInfo.il}).`;
          } else if (mLvl > maxSlotCeiling) {
            isLocked = true;
            lockText = `🔒 Slot Max Lvl ${maxSlotCeiling}`;
            lockTitle = `Slot ceiling caps this choice at Level ${maxSlotCeiling}.`;
          } else if (!prereqCheck.met) {
            isLocked = true;
            lockText = `🔒 ${prereqCheck.reqCount} ${prereqCheck.discipline} (${prereqCheck.currentCount}/${prereqCheck.reqCount})`;
            lockTitle = `Requires ${prereqCheck.reqCount} ${prereqCheck.discipline} maneuvers/stances.`;
          } else if (curKnown >= maxQuota) {
            isLevelFull = true;
          } else if (mLvl > maxOpenSlotCeiling) {
            isLocked = true;
            lockText = `🚫 Lvl ${mLvl} Slot Full`;
            lockTitle = `Open slots cap at Level ${maxOpenSlotCeiling}.`;
          }
        }

        let actionHtml = '';
        if (alreadyKnown) {
          actionHtml = `<span class="calm-m-pill is-done">✓ Added</span>`;
        } else if (isLocked) {
          actionHtml = `<span class="calm-m-pill is-locked" title="${_escAttr(lockTitle)}">${_escHtml(lockText)}</span>`;
        } else if (isLevelFull) {
          actionHtml = `<span class="calm-m-pill is-full" title="Quota (${_escAttr(countText)}) full">Full (${_escHtml(countText)})</span>`;
        } else {
          const ctaWord = rawOverride === 'spellbook' ? '+ Scribe' : (targetPool === 'prepared' || targetPool === 'divine' ? '+ Prepare' : '+ Learn');
          actionHtml = `
            <button type="button" class="calm-m-btn calm-m-btn-row-cta" data-action="calm-learn:add" data-name="${_escAttr(escape(item.name))}" title="${countText ? 'Current / Max: ' + _escAttr(countText) : ''}">
              <span>${ctaWord}</span>
              ${countText ? `<span class="calm-m-btn-cnt calm-num">${_escHtml(countText)}</span>` : ''}
            </button>
          `;
        }

        const schoolDisplay = (type === 'Spell'
          ? (item.school || (item.category && item.category.toLowerCase() !== 'spell' ? item.category : ''))
          : (item.discipline || item.school || '')) || item.type || '';
        const actionDisplay = b.formatAction(item);
        const lvlLabel = (item.epic || item.isEpic || Number(itemLvlDisplay) === 10)
          ? 'EPIC'
          : (itemLvlDisplay !== null && itemLvlDisplay !== undefined ? `L${itemLvlDisplay}` : 'L?');
        const metaParts = [lvlLabel, schoolDisplay, actionDisplay].filter(Boolean).map(p => _escHtml(p)).join(' · ');
        const summary = item.benefit || item.shortDescription || b.stripHtml(item.description || item.desc || item.text) || item.notes || '';
        const rowKey = String(item.id || item.name || '');
        const expanded = _state.learn.expandedKey === rowKey;
        const extraStats = [];
        if (expanded) {
          const ch = b.getChildren(item);
          if (type !== 'Spell' && item.prereq && item.prereq !== 'None' && item.prereq !== '0') {
            extraStats.push({ label: 'Prereq', val: String(item.prereq) });
          }
          if (ch.length > 0) {
            extraStats.push({ label: 'Sub-Effects', val: `+${ch.length}` });
          }
        }
        const detailHtml = expanded
          ? root.UI.Calm.Modal.buildEntryDetailHtml(item, type === 'Spell' ? 'spell' : 'maneuver')
          : '';

        return root.UI.Calm.Modal.buildRowHtml({
          id: rowKey,
          title: item.name,
          meta: metaParts,
          summary,
          actionHtml,
          expanded,
          detailHtml,
          rowAction: 'calm-learn:toggle-expand'
        });
      }).join('');

      const truncationNote = (!query && totalMatches > 60)
        ? `<div class="calm-m-trunc-note">Showing 60 of ${totalMatches} entries — type or filter above to narrow results.</div>`
        : '';
      bodyHtml = `<div class="calm-modal-scroll">${rowsHtml}${truncationNote}</div>`;
    }

    const shownTxt = `${displayMatches.length}${totalMatches > displayMatches.length ? ` of ${totalMatches}` : ''} shown`;
    root.UI.Calm.Modal.update(LEARN_ID, {
      icon: hdrMeta.icon,
      title: hdrMeta.title,
      badge: hdrMeta.badge,
      bodyHtml,
      footerRightHtml: `
        <span class="calm-m-foot-count calm-num">${_escHtml(shownTxt)}</span>
        <button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-modal:close" data-modal-id="${LEARN_ID}">Done</button>
      `
    });
  }

  function _buildLearnToolbarHtml() {
    const b = _getSpellsBridge();
    const doc = _getDoc();
    const type = _state.learn.type || 'Spell';
    const targetPool = _state.learn.poolOverride === 'spellbook' ? 'prepared' : (root._spellPickerTargetPool || 'spontaneous');
    const levelTabs = [{ val: 'all', label: 'All' }];
    const minL = type === 'Spell' ? 0 : 1;
    for (let lv = minL; lv <= 9; lv++) {
      levelTabs.push({ val: String(lv), label: `L${lv}` });
    }
    if (type === 'Spell') levelTabs.push({ val: '10', label: 'Epic' });

    const ownedMm = (type === 'Spell' && (targetPool === 'prepared' || targetPool === 'divine') && root.RuleEngine && typeof root.RuleEngine.getOwnedMetamagicFeats === 'function')
      ? (root.RuleEngine.getOwnedMetamagicFeats(doc) || [])
      : [];
    const activeMm = b ? b.getMetamagic() : [];
    const mmHtml = ownedMm.length > 0
      ? `<div class="calm-m-mm-bar">
           <span class="calm-m-mm-lbl">Metamagic:</span>
           ${ownedMm.map(f => {
             const on = activeMm.some(m => m && m.featId === f.featId);
             const adj = (f.variableSlot || f.isHeighten) ? '+Var' : `+${Number(f.slotAdj ?? f.levelAdjustment) || 0}`;
             return `<button type="button" class="calm-seg-btn${on ? ' active is-active' : ''}" data-action="calm-learn:toggle-mm" data-feat-id="${_escAttr(f.featId)}">${_escHtml(f.name)} (${adj})</button>`;
           }).join('')}
         </div>`
      : '';

    return `
      <div class="calm-m-toolbar-top">
        <input type="search" id="calm-learn-search" class="calm-search-input" placeholder="${_escAttr(type === 'Spell' ? 'Search spells by name, school, or effect…' : 'Search maneuvers or stances by name, discipline…')}" value="${_escAttr(_state.learn.query)}" data-input-action="calm-learn:search" data-keydown-action="calm-learn:keydown" />
        <select id="calm-learn-source-filter" class="calm-m-select" data-change-action="calm-learn:source" aria-label="Source filter">
          ${_buildLearnSourceOptions(type, _state.learn.sourceFilter)}
        </select>
      </div>
      <div class="calm-m-toolbar-filters">
        ${_renderSegTrack('calm-learn:level', levelTabs, _state.learn.levelFilter, 'level')}
        ${mmHtml}
      </div>
    `;
  }

  function openSpellManeuverPicker(initialType = 'Spell', preselectLevel = null, poolOverride = null) {
    const b = _getSpellsBridge();
    root._currentSpellPickerType = initialType;
    if (b) {
      b.setPoolOverride(poolOverride || null);
      b.setMetamagic([]);
    }
    if (!root._spellPickerTargetPool && root._currentMagicDiscipline && ['spontaneous', 'prepared', 'divine'].includes(root._currentMagicDiscipline)) {
      root._spellPickerTargetPool = root._currentMagicDiscipline;
    }
    root._spellPickerModalMode = (initialType === 'Maneuver' || initialType === 'Stance') ? 'martial' : 'spell';

    _state.learn.type = initialType;
    _state.learn.poolOverride = poolOverride || null;
    _state.learn.query = '';
    _state.learn.expandedKey = '';
    _state.learn.levelFilter = (preselectLevel !== null && preselectLevel !== undefined && preselectLevel !== '') ? String(preselectLevel) : 'all';

    if (initialType === 'Spell') {
      if (root._spellPickerTargetPool === 'divine' && root._spellPickerIsDomainSlot) {
        const chosen = b ? b.getDomains(_getDoc()) : [];
        _state.learn.sourceFilter = chosen.length > 0 ? 'char_domains' : 'domain';
      } else {
        _state.learn.sourceFilter = 'auto';
      }
    } else {
      const initInfo = b ? b.getInitiatorInfo() : null;
      _state.learn.sourceFilter = (initInfo && Array.isArray(initInfo.classDisciplines) && initInfo.classDisciplines.length > 0) ? 'class' : 'all';
    }

    const targetPool = _state.learn.poolOverride === 'spellbook' ? 'prepared' : (root._spellPickerTargetPool || 'spontaneous');
    const hdrMeta = _getLearnHeaderMeta(initialType, targetPool, _state.learn.poolOverride);

    root.UI.Calm.Modal.open({
      id: LEARN_ID,
      size: 'lg',
      icon: hdrMeta.icon,
      title: hdrMeta.title,
      badge: hdrMeta.badge,
      toolbarHtml: _buildLearnToolbarHtml(),
      bodyHtml: '<div class="calm-modal-scroll"><div class="calm-m-empty">Loading catalog…</div></div>',
      footerLeftHtml: `<button type="button" class="calm-m-btn calm-m-btn-ghost" data-action="calm-learn:ai">${_getRmWizardIcon()} Craft with Rule Master</button>`,
      footerRightHtml: `<button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-modal:close" data-modal-id="${LEARN_ID}">Done</button>`,
      onClose: () => {
        root._spellPickerIsDomainSlot = false;
        if (b) {
          b.setPoolOverride(null);
          b.setMetamagic([]);
        }
      }
    });

    _renderLearnModalBodyAndFooter();

    const neededTypes = initialType === 'Spell' ? ['Spell'] : ['Maneuver', 'Stance'];
    if (root.SrdCompendium && typeof root.SrdCompendium.ensureTypesLoaded === 'function') {
      root.SrdCompendium.ensureTypesLoaded(neededTypes).then((arrived) => {
        if (arrived && arrived.length && isOpen(LEARN_ID)) {
          if (b) b.resetCatalogCache();
          _renderLearnModalBodyAndFooter();
        }
      }).catch(e => { if (typeof root.reportError === 'function') root.reportError('CalmModals:ensureLearnTypes', e); });
    }
  }

  function refreshLearnModal(revealedEntries = null) {
    if (!isOpen(LEARN_ID)) return;
    if (Array.isArray(revealedEntries) && revealedEntries.length > 0 && revealedEntries[0]?.name) {
      _state.learn.levelFilter = 'all';
      _state.learn.expandedKey = String(revealedEntries[0].id || revealedEntries[0].name);
      root.UI.Calm.Modal.update(LEARN_ID, { toolbarHtml: _buildLearnToolbarHtml() });
    }
    _renderLearnModalBodyAndFooter();
  }

  // ===========================================================================
  // 2. + ADD ITEM TO INVENTORY (`lg` 760x680 — Exact same geometry as + Learn)
  // ===========================================================================
  function _getInvBridge() {
    return _bridges.inventory || null;
  }

  function _computeAddItemMatches() {
    const b = _getInvBridge();
    if (!b) return { unadded: [], matches: [], isSearch: false, catCounts: {}, activeFilter: _state.addItem.catFilter };

    const rawQ = String(_state.addItem.query || '').trim();
    const unadded = b.getUnaddedItems();

    if (!rawQ) {
      let weapon = 0, armor = 0, wondrous = 0, potion = 0, crystal = 0;
      unadded.forEach(item => {
        const c = b.mapGearCategory(item);
        if (c === 'Weapon') weapon++;
        else if (c === 'Armor' || c === 'Shield') armor++;
        else if (c === 'Consumable') potion++;
        else if (c === 'Crystal') crystal++;
        else if (WONDROUS_CAT_SET.has(c)) wondrous++;
      });
      const catCounts = { all: unadded.length, weapon, armor, wondrous, potion, crystal };
      const activeFilter = _state.addItem.catFilter || 'all';
      const filtered = activeFilter === 'all'
        ? unadded
        : unadded.filter(item => b.matchesPoolCategory(item, activeFilter));
      root._poolCurrentMatches = filtered;
      return { unadded, matches: filtered, isSearch: false, catCounts, activeFilter };
    }

    // Search + Natural-language Lego assembly (reusing existing char_inventory rules)
    let inlineCatFilter = null;
    let cleanRaw = rawQ;
    const prefixMatch = rawQ.match(/^(armor|shield|weapon|ring|wondrous|item|potion|crystal|equipment)\s*:\s*/i);
    if (prefixMatch) {
      const pKey = prefixMatch[1].toLowerCase();
      if (pKey === 'armor' || pKey === 'shield') inlineCatFilter = 'armor';
      else if (pKey === 'weapon') inlineCatFilter = 'weapon';
      else if (pKey === 'potion') inlineCatFilter = 'potion';
      else if (pKey === 'crystal') inlineCatFilter = 'crystal';
      else if (pKey === 'ring' || pKey === 'wondrous' || pKey === 'item') inlineCatFilter = 'wondrous';
      cleanRaw = rawQ.slice(prefixMatch[0].length).trim();
    }

    const cleanQuery = cleanRaw || rawQ;
    const q = cleanQuery.toLowerCase().trim();
    const activeFilter = inlineCatFilter || _state.addItem.catFilter || 'all';
    const combined = b.getUnifiedCatalog();

    let synthesizedLego = null;
    if (cleanQuery.length >= 3 && root.ItemAssembler && typeof root.ItemAssembler.parseNaturalLanguageItem === 'function') {
      try {
        const parsedLego = root.ItemAssembler.parseNaturalLanguageItem(cleanQuery);
        if (parsedLego && (
          parsedLego.enhancementBonus > 0
          || parsedLego.material
          || (Array.isArray(parsedLego.enhancements) && parsedLego.enhancements.length > 0)
          || parsedLego.isMasterwork
          || parsedLego.masterwork
          || parsedLego.abilityBonus > 0
          || parsedLego.crystal
        )) {
          parsedLego._isSynthesizedLego = true;
          synthesizedLego = parsedLego;
        }
      } catch (e) { if (typeof root.reportError === 'function') root.reportError('CalmModals:parseNaturalLanguageItem', e); }
    }
    if (!synthesizedLego && /^(arcane\s+scroll|divine\s+scroll|scroll|wand|potion|oil)\s+of\s+.{2,}/i.test(cleanQuery)) {
      if (root.SrdCompendium && typeof root.SrdCompendium.ensureTypesLoaded === 'function' && !_computeAddItemMatches._spellLoaded) {
        _computeAddItemMatches._spellLoaded = true;
        root.SrdCompendium.ensureTypesLoaded(['Spell']).then(() => {
          if (isOpen(ADD_ITEM_ID) && String(_state.addItem.query || '').trim()) {
            _renderAddItemBodyAndFooter();
          }
        }).catch(e => { if (typeof root.reportError === 'function') root.reportError('CalmModals:ensureSpellChunk', e); });
      }
      if (root.RuleMaster && typeof root.RuleMaster.resolveLocalZeroTokenQuery === 'function') {
        try {
          const syn = root.RuleMaster.resolveLocalZeroTokenQuery(cleanQuery);
          if (Array.isArray(syn) && syn.length > 0 && syn[0] && String(syn[0].id || '').startsWith('mi-')) {
            const itemObj = root.RuleMaster.convertRowsToEntries(syn)[0];
            if (itemObj) {
              itemObj._isSynthesizedLego = true;
              synthesizedLego = itemObj;
            }
          }
        } catch (e) { if (typeof root.reportError === 'function') root.reportError('CalmModals:resolveLocalZeroTokenQuery', e); }
      }
    }

    const scored = [];
    for (let i = 0; i < combined.length; i++) {
      const item = combined[i];
      if (!item || !item.name) continue;
      const name = String(item.name || '').toLowerCase().trim();
      const cat = String(item.category || '').toLowerCase();
      const type = String(item.type || '').toLowerCase();
      const slot = String(item.slot || '').toLowerCase();
      const desc = String(item.benefit || item.description || item.shortDescription || '').toLowerCase();
      const tags = Array.isArray(item.tags) ? item.tags.join(' ').toLowerCase() : '';
      const haystack = `${name} ${cat} ${type} ${slot} ${tags} ${desc}`;

      let score = 0;
      if (root.SrdCompendium && typeof root.SrdCompendium.fuzzyScore === 'function') {
        score = root.SrdCompendium.fuzzyScore(cleanQuery, item.name, haystack);
      } else if (name.includes(q)) {
        score = name === q ? 1000 : 500;
      }
      if (score > 0) {
        if (b.matchesPoolCategory(item, activeFilter)) score += 250;
        scored.push({ item, score });
      }
    }

    scored.sort((a, bItem) => bItem.score - a.score || String(a.item.name).localeCompare(String(bItem.item.name)));
    const allMatches = scored.map(s => s.item);
    if (synthesizedLego) allMatches.unshift(synthesizedLego);

    let weapon = 0, armor = 0, wondrous = 0, potion = 0, crystal = 0;
    allMatches.forEach(item => {
      const c = b.mapGearCategory(item);
      if (c === 'Weapon') weapon++;
      else if (c === 'Armor' || c === 'Shield') armor++;
      else if (c === 'Consumable') potion++;
      else if (c === 'Crystal') crystal++;
      else if (WONDROUS_CAT_SET.has(c)) wondrous++;
    });
    const catCounts = { all: allMatches.length, weapon, armor, wondrous, potion, crystal };

    let displayMatches = allMatches;
    if (activeFilter !== 'all') {
      const inCat = allMatches.filter(item => item._isSynthesizedLego || b.matchesPoolCategory(item, activeFilter));
      if (inCat.length > 0) displayMatches = inCat;
    }

    root._poolCurrentMatches = displayMatches;
    return { unadded: allMatches, matches: displayMatches, isSearch: true, catCounts, activeFilter };
  }

  function _buildAddItemFilterTabsHtml(catCounts, activeFilter) {
    const tabs = [
      { val: 'all', label: 'All Gear', count: catCounts.all },
      { val: 'weapon', label: '⚔️ Weapons', count: catCounts.weapon },
      { val: 'armor', label: '🛡️ Armor', count: catCounts.armor },
      { val: 'wondrous', label: '💍 Wondrous', count: catCounts.wondrous },
      { val: 'potion', label: '🧪 Consumables', count: catCounts.potion },
      { val: 'crystal', label: '💎 Crystals', count: catCounts.crystal }
    ];
    return _renderSegTrack('calm-item:cat', tabs, activeFilter || 'all', 'category');
  }

  function _buildAddItemToolbarHtml(catCounts, activeFilter) {
    return `
      <div class="calm-m-toolbar-top">
        <input type="search" id="calm-add-item-search" class="calm-search-input" placeholder='Search 3,522 SRD items or type "+2 Keen Mithral Scimitar"…' value="${_escAttr(_state.addItem.query)}" data-input-action="calm-item:search" data-keydown-action="calm-item:keydown" />
        <button type="button" class="calm-m-btn calm-m-btn-ghost" data-action="calm-item:craft">🛠️ Rule Crafter</button>
      </div>
      <div class="calm-m-toolbar-filters" id="calm-add-item-cat-bar">
        ${_buildAddItemFilterTabsHtml(catCounts, activeFilter)}
      </div>
    `;
  }

  function _renderAddItemBodyAndFooter() {
    const b = _getInvBridge();
    if (!b || !isOpen(ADD_ITEM_ID)) return;

    const query = String(_state.addItem.query || '').trim();
    const { matches, isSearch, catCounts, activeFilter } = _computeAddItemMatches();

    // Sync category counts in toolbar without rebuilding search input
    const catBar = document.getElementById('calm-add-item-cat-bar');
    if (catBar) {
      catBar.innerHTML = _buildAddItemFilterTabsHtml(catCounts, activeFilter);
    }

    let bodyHtml = '';
    if (_state.addItem.aiStatus === 'loading') {
      bodyHtml = `
        <div class="calm-modal-scroll">
          <div class="calm-m-empty">
            <div class="calm-m-empty-ico">✨</div>
            <p class="calm-m-empty-title">Rule Master crafting D&amp;D 3.5e RAW data…</p>
            <p class="calm-m-empty-sub">"${_escHtml(query)}" — scanning official sourcebooks…</p>
          </div>
        </div>
      `;
    } else if (_state.addItem.aiStatus === 'error') {
      bodyHtml = `
        <div class="calm-modal-scroll">
          <div class="calm-m-empty">
            <div class="calm-m-empty-ico">⚠️</div>
            <p class="calm-m-empty-title">Rule Master Lookup Error</p>
            <p class="calm-m-empty-sub">${_escHtml(_state.addItem.aiError || 'Lookup failed.')}</p>
            <button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-item:ai">🔄 Retry Lookup</button>
          </div>
        </div>
      `;
    } else if (Array.isArray(_state.addItem.aiEntries) && _state.addItem.aiEntries.length > 0) {
      const aiRows = _state.addItem.aiEntries.map((item, idx) => {
        const cat = b.mapGearCategory(item);
        const icon = b.getCategoryIcon(cat);
        const weight = Number(item.weightLb ?? item.weight) || 0;
        const cost = Number(item.priceGp ?? item.item?.price ?? item.cost) || 0;
        const desc = item.benefit || (typeof item.text === 'string' ? item.text : '') || item.description || '';
        const metaParts = [cat, item.slot || 'Slotless', `${cost} GP`, `${weight} lb`].map(p => _escHtml(p)).join(' · ');
        const rowKey = `ai-${idx}-${item.name || ''}`;
        const expanded = _state.addItem.expandedKey === rowKey;
        const detailHtml = expanded ? root.UI.Calm.Modal.buildEntryDetailHtml(item, 'item') : '';
        const actionHtml = `
          <button type="button" class="calm-m-btn calm-m-btn-ghost" data-action="calm-item:forge" data-index="${idx}" data-is-ai="true" title="Customize in Rule Crafter">⚒️</button>
          <button type="button" class="calm-m-btn calm-m-btn-row-cta" data-action="calm-item:add-ai" data-index="${idx}">+ Add</button>
        `;
        return root.UI.Calm.Modal.buildRowHtml({
          id: rowKey,
          title: `${icon} ${item.name}`,
          meta: metaParts,
          summary: desc,
          actionHtml,
          expanded,
          detailHtml,
          rowAction: 'calm-item:toggle-expand'
        });
      }).join('');
      bodyHtml = `
        <div class="calm-modal-scroll">
          <div class="calm-m-subbanner">
            <span>✨ Rule Master Results (${_state.addItem.aiEntries.length})</span>
            <button type="button" class="calm-m-link-btn" data-action="calm-item:clear-ai">← Back to Catalog</button>
          </div>
          ${aiRows}
        </div>
      `;
    } else if (!matches || matches.length === 0) {
      const safeQ = _escHtml(query);
      bodyHtml = `
        <div class="calm-modal-scroll">
          <div class="calm-m-empty">
            <div class="calm-m-empty-ico">🎒</div>
            <p class="calm-m-empty-title">${query ? `"${safeQ}" not found in local SRD or Custom DB.` : 'No unowned items remaining in this category.'}</p>
            <p class="calm-m-empty-sub">Search official sourcebooks with Rule Master or craft a custom item in Rule Crafter.</p>
            <div class="calm-m-empty-acts">
              ${query ? `<button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-item:ai">✨ Craft "${safeQ}" with Rule Master</button>` : ''}
              <button type="button" class="calm-m-btn calm-m-btn-ghost" data-action="calm-item:craft">🛠️ Open Rule Crafter</button>
            </div>
          </div>
        </div>
      `;
    } else {
      const maxShown = isSearch ? 60 : 40;
      const displaySlice = matches.slice(0, maxShown);
      const ownedSet = b.getOwnedNamesSet();

      const rowsHtml = displaySlice.map((item, idx) => {
        const cat = b.mapGearCategory(item);
        const icon = b.getCategoryIcon(cat);
        const weight = Number(item.weightLb ?? item.weight) || 0;
        const cost = Number(item.priceGp ?? item.cost) || 0;
        const cleanDesc = b.cleanDesc(item.benefit || item.description || item.shortDescription || '');
        const inInv = isSearch && ownedSet && ownedSet.has(String(item.name || '').toLowerCase().trim());
        const profWarn = b.getProfWarning(item);
        const legoChip = item._isSynthesizedLego ? ' · Lego Assembly' : '';
        const ownedChip = inInv ? ' · ✓ Owned' : '';
        const warnChip = profWarn ? ' · ⚠️ Prof' : '';
        const metaParts = `${_escHtml(cat)} · ${_escHtml(item.slot || 'Slotless')} · ${_escHtml(cost)} GP · ${_escHtml(weight)} lb${_escHtml(legoChip)}${_escHtml(ownedChip)}${_escHtml(warnChip)}`;
        const rowKey = String(item.id || `${idx}-${item.name || ''}`);
        const expanded = _state.addItem.expandedKey === rowKey;
        const detailHtml = expanded ? root.UI.Calm.Modal.buildEntryDetailHtml(item, 'item') : '';
        const forgeBtn = b.isForgeEditable(item)
          ? `<button type="button" class="calm-m-btn calm-m-btn-ghost" data-action="calm-item:forge" data-index="${idx}" data-is-ai="false" title="Customize in Rule Crafter">⚒️</button>`
          : '';
        const actionHtml = `
          ${forgeBtn}
          <button type="button" class="calm-m-btn calm-m-btn-row-cta" data-action="calm-item:add" data-index="${idx}">+ Add</button>
        `;
        return root.UI.Calm.Modal.buildRowHtml({
          id: rowKey,
          title: `${icon} ${item.name}`,
          meta: metaParts,
          summary: cleanDesc,
          actionHtml,
          expanded,
          detailHtml,
          rowAction: 'calm-item:toggle-expand'
        });
      }).join('');

      const truncNote = matches.length > displaySlice.length
        ? `<div class="calm-m-trunc-note">Showing ${displaySlice.length} of ${matches.length} entries — search above to narrow results.</div>`
        : '';
      bodyHtml = `<div class="calm-modal-scroll">${rowsHtml}${truncNote}</div>`;
    }

    const totalAvail = matches.length;
    const shownCount = Math.min(totalAvail, isSearch ? 60 : 40);
    const countLabel = _state.addItem.aiEntries
      ? `${_state.addItem.aiEntries.length} AI results`
      : `${shownCount}${totalAvail > shownCount ? ` of ${totalAvail}` : ''} shown`;

    root.UI.Calm.Modal.update(ADD_ITEM_ID, {
      badge: `${catCounts.all || 0} available`,
      bodyHtml,
      footerRightHtml: `
        <span class="calm-m-foot-count calm-num">${_escHtml(countLabel)}</span>
        <button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-modal:close" data-modal-id="${ADD_ITEM_ID}">Done</button>
      `
    });
  }

  function openAddItemModal(opts = {}) {
    const b = _getInvBridge();
    if (!b) return;
    _state.addItem.catFilter = opts.category || 'all';
    _state.addItem.query = '';
    _state.addItem.expandedKey = '';
    _state.addItem.aiStatus = null;
    _state.addItem.aiEntries = null;
    _state.addItem.aiError = '';

    const { catCounts, activeFilter } = _computeAddItemMatches();

    root.UI.Calm.Modal.open({
      id: ADD_ITEM_ID,
      size: 'lg',
      icon: '🎒',
      title: 'Add Item to Inventory',
      badge: `${catCounts.all || 0} available`,
      toolbarHtml: _buildAddItemToolbarHtml(catCounts, activeFilter),
      bodyHtml: '<div class="calm-modal-scroll"><div class="calm-m-empty">Loading catalog…</div></div>',
      footerLeftHtml: `<button type="button" class="calm-m-btn calm-m-btn-ghost" data-action="calm-item:ai">${_getRmWizardIcon()} Craft with Rule Master</button>`,
      footerRightHtml: `<button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-modal:close" data-modal-id="${ADD_ITEM_ID}">Done</button>`
    });

    _renderAddItemBodyAndFooter();

    if (root.SrdCompendium && typeof root.SrdCompendium.ensureTypesLoaded === 'function') {
      root.SrdCompendium.ensureTypesLoaded(['Weapon', 'Armor', 'Equipment']).then((arrived) => {
        if (arrived && arrived.length && isOpen(ADD_ITEM_ID)) _renderAddItemBodyAndFooter();
      }).catch(e => { if (typeof root.reportError === 'function') root.reportError('CalmModals:ensureGearTypes', e); });
    }
  }

  function setAddItemAiState(status, payload = null) {
    if (!isOpen(ADD_ITEM_ID)) return false;
    _state.addItem.aiStatus = status || null;
    if (status === 'results' && Array.isArray(payload)) {
      _state.addItem.aiEntries = payload;
      _state.addItem.aiError = '';
      root._poolCurrentAiEntries = payload;
    } else if (status === 'error') {
      _state.addItem.aiEntries = null;
      _state.addItem.aiError = String(payload || 'Lookup error');
    } else if (!status) {
      _state.addItem.aiEntries = null;
      _state.addItem.aiError = '';
    }
    _renderAddItemBodyAndFooter();
    return true;
  }

  // ===========================================================================
  // 3. + EMPTY SLOT / SWAP EQUIP PICKER (`md` 560px)
  // ===========================================================================
  function _renderSlotEquipBodyAndFooter() {
    const b = _getInvBridge();
    const doc = _getDoc();
    if (!b || !doc || !isOpen(SLOT_EQUIP_ID)) return;

    const slotKey = _state.equip.slotKey;
    const isComp = Boolean(_state.equip.companion);
    const defs = isComp ? b.getCompanionSlotDefs() : b.getSlotDefs();
    const def = defs.find(d => d.key === slotKey) || { key: slotKey, name: slotKey, trName: slotKey, icon: '🎒', allowed: [] };

    const activeComp = isComp ? b.getActiveCompanion() : null;
    const currentSlotData = isComp ? (activeComp?.gear?.[slotKey]) : (doc.bodySlots?.[slotKey]);
    const hasEquipped = Boolean(currentSlotData && currentSlotData.name && currentSlotData.name !== '-');

    const pool = Array.isArray(doc.gearPool) ? doc.gearPool : [];
    const q = String(_state.equip.query || '').toLowerCase().trim();
    const showAll = Boolean(_state.equip.showAll);

    const eligible = pool.filter(item => {
      if (!item || !item.name) return false;
      if (!isComp && item.isEquipped) return false;
      if (!isComp && b.isConsumableOrSlotless(item)) return false;
      if (q && !String(item.name || '').toLowerCase().includes(q)) return false;
      if (showAll) return true;

      if (isComp) {
        const nLow = String(item.name || '').toLowerCase();
        const cLow = String(item.category || '').toLowerCase();
        const sLow = String(item.slot || '').toLowerCase();
        if (slotKey === 'armor') return cLow === 'armor' || nLow.includes('barding') || nLow.includes('armor');
        if (slotKey === 'neck') return sLow === 'neck' || cLow === 'neck' || nLow.includes('collar') || nLow.includes('amulet') || nLow.includes('periapt');
        if (slotKey === 'feet') return sLow === 'boots' || cLow === 'feet' || cLow === 'boots' || nLow.includes('horseshoes') || nLow.includes('boots');
        if (slotKey === 'saddle') return nLow.includes('saddle') || nLow.includes('bridle') || nLow.includes('bit') || nLow.includes('tack');
        if (slotKey === 'slotless') return cLow === 'gear' || cLow === 'tool' || cLow === 'wondrous' || nLow.includes('saddlebags');
        return false;
      }

      const validSlot = b.getValidSlot(item);
      if (validSlot === slotKey) return true;
      if ((slotKey === 'ring1' || slotKey === 'ring2') && validSlot === 'ring1') return true;
      if (slotKey === 'offHand' && (validSlot === 'mainHand' || String(item.category || '').toLowerCase() === 'shield')) return true;

      const cat = String(item.category || '').toLowerCase().trim();
      const slotName = String(def.name || '').toLowerCase().trim();
      const allowedLower = (def.allowed || []).map(a => String(a).toLowerCase().trim());
      if (allowedLower.includes(cat) || cat === slotName) return true;
      if (slotKey === 'mainHand' && cat === 'weapon') return true;
      if (slotKey === 'offHand' && (cat === 'weapon' || cat === 'shield')) return true;
      if ((slotKey === 'ring1' || slotKey === 'ring2') && cat === 'ring') return true;
      return false;
    }).sort((a, bItem) => String(a?.name || '').localeCompare(String(bItem?.name || '')));

    const equippedStripHtml = hasEquipped ? `
      <div class="calm-equipped-strip">
        <div class="calm-equipped-main">
          <div class="calm-equipped-tag">Currently Equipped</div>
          <div class="calm-m-row-title">${_escHtml(currentSlotData.name)}</div>
          <div class="calm-m-row-sub">${_escHtml(b.cleanDesc(currentSlotData.desc || currentSlotData.benefit || '') || `${currentSlotData.weight || 0} lb`)}</div>
        </div>
        <div class="calm-m-row-cta">
          ${!isComp && b.isForgeEditable(currentSlotData) ? `<button type="button" class="calm-m-btn calm-m-btn-ghost" data-action="calm-equip:forge-slot" data-slot-key="${_escAttr(slotKey)}" title="Customize in Rule Crafter">⚒️</button>` : ''}
          <button type="button" class="calm-m-btn calm-m-btn-danger" data-action="calm-equip:unequip">Unequip</button>
        </div>
      </div>
    ` : '';

    let listHtml = '';
    if (eligible.length === 0) {
      listHtml = `
        <div class="calm-m-empty">
          <div class="calm-m-empty-ico">🎒</div>
          <p class="calm-m-empty-title">No ${hasEquipped ? 'other ' : ''}eligible items in backpack for ${_escHtml(def.trName || def.name)}.</p>
          <p class="calm-m-empty-sub">Toggle "Show all backpack items" below or browse the Compendium to add new gear.</p>
          <button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-equip:browse">+ Browse Compendium</button>
        </div>
      `;
    } else {
      listHtml = eligible.map(item => {
        const itemIdStr = String(item.id ?? '');
        const meta = `${_escHtml(item.category || 'Gear')} · ${_escHtml(item.cost || 0)} GP · ${_escHtml(item.weight || 0)} lb`;
        const desc = b.cleanDesc(item.desc || item.benefit || '');
        const expanded = _state.equip.expandedKey === itemIdStr;
        const detailHtml = expanded ? root.UI.Calm.Modal.buildEntryDetailHtml(item, 'item') : '';
        const forgeBtn = !isComp && b.isForgeEditable(item)
          ? `<button type="button" class="calm-m-btn calm-m-btn-ghost" data-action="calm-equip:forge-pool" data-item-id="${_escAttr(itemIdStr)}" title="Customize in Rule Crafter">⚒️</button>`
          : '';
        const actionHtml = `
          ${forgeBtn}
          <button type="button" class="calm-m-btn calm-m-btn-row-cta" data-action="calm-equip:pick" data-item-id="${_escAttr(itemIdStr)}">Equip</button>
        `;
        return root.UI.Calm.Modal.buildRowHtml({
          id: itemIdStr,
          title: item.name,
          meta,
          summary: desc,
          actionHtml,
          expanded,
          detailHtml,
          rowAction: 'calm-equip:toggle-expand'
        });
      }).join('');
    }

    root.UI.Calm.Modal.update(SLOT_EQUIP_ID, {
      badge: hasEquipped ? 'Occupied' : 'Empty',
      bodyHtml: `${equippedStripHtml}<div class="calm-modal-scroll">${listHtml}</div>`,
      footerLeftHtml: `
        <label class="calm-checkbox-lbl">
          <input type="checkbox" id="calm-equip-show-all-chk" data-change-action="calm-equip:show-all"${showAll ? ' checked' : ''} />
          <span>Show all backpack items</span>
        </label>
      `,
      footerRightHtml: `
        <button type="button" class="calm-m-btn calm-m-btn-ghost" data-action="calm-equip:browse">+ Browse Compendium</button>
        <button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-modal:close" data-modal-id="${SLOT_EQUIP_ID}">Done</button>
      `
    });
  }

  function openSlotEquipModal(slotKey, opts = {}) {
    const b = _getInvBridge();
    const doc = _getDoc();
    if (!b || !doc || !slotKey) return;
    const isComp = Boolean(opts && opts.companion);
    const defs = isComp ? b.getCompanionSlotDefs() : b.getSlotDefs();
    const def = defs.find(d => d.key === slotKey);
    if (!def) return;

    _state.equip.slotKey = slotKey;
    _state.equip.companion = isComp;
    _state.equip.showAll = false;
    _state.equip.query = '';
    _state.equip.expandedKey = '';

    const poolLen = Array.isArray(doc.gearPool) ? doc.gearPool.length : 0;
    const toolbarHtml = poolLen > 6
      ? `<div class="calm-m-toolbar-top"><input type="search" id="calm-equip-search" class="calm-search-input" placeholder="Filter backpack items…" value="" data-input-action="calm-equip:search" /></div>`
      : '';

    root.UI.Calm.Modal.open({
      id: SLOT_EQUIP_ID,
      size: 'md',
      icon: def.icon || '🎒',
      title: isComp ? `Companion Slot: ${def.name}` : `Equip Slot: ${def.trName || def.name}`,
      badge: 'Empty',
      toolbarHtml,
      bodyHtml: '<div class="calm-modal-scroll"></div>',
      footerLeftHtml: '',
      footerRightHtml: ''
    });

    _renderSlotEquipBodyAndFooter();
  }

  // ===========================================================================
  // 4. READY MANEUVER FROM KNOWN POOL (`md` 560px)
  // ===========================================================================
  function openReadyManeuverModal(slotIdx = 0) {
    const b = _getSpellsBridge();
    const doc = _getDoc();
    if (!b || !doc) return;

    _state.ready.slotIdx = Number(slotIdx) || 0;
    _state.ready.expandedKey = '';

    const initInfo = b.getInitiatorInfo();
    const maxReadied = initInfo?.maxReadied || 3;
    const readied = doc.tomeOfBattle?.readiedManeuvers || [];
    const readiedNames = new Set(readied.map(m => String(m?.name || '').toLowerCase().trim()));
    const known = (doc.tomeOfBattle?.maneuversKnown || []).slice().sort((a, bItem) => {
      const lA = Number(a.level) || 1;
      const lB = Number(bItem.level) || 1;
      return lA !== lB ? lA - lB : String(a.name || '').localeCompare(String(bItem.name || ''));
    });
    const unreadied = known.filter(m => !readiedNames.has(String(m?.name || '').toLowerCase().trim()));

    const renderBody = () => {
      if (unreadied.length === 0) {
        return `
          <div class="calm-modal-scroll">
            <div class="calm-m-empty">
              <div class="calm-m-empty-ico">📚</div>
              <p class="calm-m-empty-title">${known.length === 0 ? 'No maneuvers in your Known Pool yet.' : 'All known maneuvers are already readied.'}</p>
              <p class="calm-m-empty-sub">Learn maneuvers into your Known Pool first, then ready them for combat encounters.</p>
              <button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-ready:learn">+ Learn Maneuver</button>
            </div>
          </div>
        `;
      }
      const rows = unreadied.map(m => {
        const key = String(m.id || m.name || '');
        const expanded = _state.ready.expandedKey === key;
        const meta = `L${Number(m.level) || 1} · ${_escHtml(m.discipline || 'Iron Heart')} · ${_escHtml(m.action || 'Standard Action')}`;
        const summary = m.notes || m.benefit || '';
        const detailHtml = expanded ? root.UI.Calm.Modal.buildEntryDetailHtml(m, 'maneuver') : '';
        const actionHtml = `<button type="button" class="calm-m-btn calm-m-btn-row-cta" data-action="calm-ready:pick" data-name="${_escAttr(escape(m.name))}">Ready</button>`;
        return root.UI.Calm.Modal.buildRowHtml({
          id: key,
          title: m.name,
          meta,
          summary,
          actionHtml,
          expanded,
          detailHtml,
          rowAction: 'calm-ready:toggle-expand'
        });
      }).join('');
      return `<div class="calm-modal-scroll">${rows}</div>`;
    };

    root.UI.Calm.Modal.open({
      id: READY_MNV_ID,
      size: 'md',
      icon: '⚡',
      title: `Ready Maneuver · Slot #${_state.ready.slotIdx + 1}`,
      badge: `${readied.length}/${maxReadied} Readied`,
      bodyHtml: renderBody(),
      footerLeftHtml: `<button type="button" class="calm-m-btn calm-m-btn-ghost" data-action="calm-ready:learn">+ Learn Maneuver</button>`,
      footerRightHtml: `<button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-modal:close" data-modal-id="${READY_MNV_ID}">Done</button>`
    });
  }

  // ===========================================================================
  // 5. SUBSYSTEM PICKER (`lg` 760x680 — Psionics / Incarnum / Pact / Shadow / True)
  // ===========================================================================
  function _renderSubsysBodyAndFooter() {
    const b = _getSpellsBridge();
    if (!b || !isOpen(SUBSYS_ID)) return;
    const disc = _state.subsys.discipline;
    const meta = b.getSubsystemMeta(disc);
    if (!meta) return;

    const query = String(_state.subsys.query || '').toLowerCase().trim();
    const levelFilter = String(_state.subsys.levelFilter || 'all');
    const allEntries = b.getSubsystemEntries(meta.srdType);
    const filtered = allEntries.filter(item => {
      const lvlVal = item.level ?? item.spell?.level ?? item.spell?.vestigeLvl ?? item.spell?.maneuverLvl ?? '';
      if (levelFilter !== 'all' && String(lvlVal) !== levelFilter) return false;
      if (!query) return true;
      const hay = `${item.name || ''} ${item.shortDescription || ''} ${item.description || ''} ${item.spell?.discipline || ''} ${item.spell?.mysteryTier || ''} ${item.spell?.lexicon || ''} ${item.spell?.chakraSlots || ''}`.toLowerCase();
      return hay.includes(query);
    }).sort((a, bItem) => {
      const la = Number(a.level ?? a.spell?.level ?? a.spell?.vestigeLvl ?? a.spell?.maneuverLvl ?? 0);
      const lb = Number(bItem.level ?? bItem.spell?.level ?? bItem.spell?.vestigeLvl ?? bItem.spell?.maneuverLvl ?? 0);
      return la !== lb ? la - lb : String(a.name || '').localeCompare(String(bItem.name || ''));
    });

    const shown = filtered.slice(0, 60);
    let bodyHtml = '';
    if (shown.length === 0) {
      bodyHtml = `
        <div class="calm-modal-scroll">
          <div class="calm-m-empty">
            <div class="calm-m-empty-ico">${meta.icon}</div>
            <p class="calm-m-empty-title">${allEntries.length === 0 ? `Loading ${meta.srdType} compendium…` : `No matching ${meta.srdType} found.`}</p>
          </div>
        </div>
      `;
    } else {
      const rowsHtml = shown.map(item => {
        const lvl = item.level ?? item.spell?.level ?? item.spell?.vestigeLvl ?? item.spell?.maneuverLvl;
        const subTag = item.spell?.discipline || item.spell?.chakraSlots || item.spell?.mysteryTier || item.spell?.lexicon || '';
        const metaStr = [lvl !== undefined && lvl !== null && lvl !== '' ? `L${Number(lvl)}` : '', subTag].filter(Boolean).map(p => _escHtml(p)).join(' · ');
        const key = String(item.id || item.name || '');
        const expanded = _state.subsys.expandedKey === key;
        const detailHtml = expanded ? root.UI.Calm.Modal.buildEntryDetailHtml(item, 'spell') : '';
        const actionHtml = `<button type="button" class="calm-m-btn calm-m-btn-row-cta" data-action="calm-subsys:add" data-discipline="${_escAttr(disc)}" data-entry-id="${_escAttr(item.id || '')}" data-entry-name="${_escAttr(item.name || '')}">+ Add</button>`;
        return root.UI.Calm.Modal.buildRowHtml({
          id: key,
          title: item.name,
          meta: metaStr,
          summary: item.shortDescription || item.benefit || '',
          actionHtml,
          expanded,
          detailHtml,
          rowAction: 'calm-subsys:toggle-expand'
        });
      }).join('');
      const trunc = filtered.length > shown.length
        ? `<div class="calm-m-trunc-note">Showing ${shown.length} of ${filtered.length} entries — search above to narrow results.</div>`
        : '';
      bodyHtml = `<div class="calm-modal-scroll">${rowsHtml}${trunc}</div>`;
    }

    root.UI.Calm.Modal.update(SUBSYS_ID, {
      badge: `${filtered.length} entries`,
      bodyHtml,
      footerRightHtml: `
        <span class="calm-m-foot-count calm-num">${shown.length}${filtered.length > shown.length ? ` of ${filtered.length}` : ''} shown</span>
        <button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-modal:close" data-modal-id="${SUBSYS_ID}">Done</button>
      `
    });
  }

  function openSubsysPickerModal(discipline) {
    const b = _getSpellsBridge();
    if (!b) return;
    const meta = b.getSubsystemMeta(discipline);
    if (!meta) return;

    _state.subsys.discipline = discipline;
    _state.subsys.levelFilter = 'all';
    _state.subsys.query = '';
    _state.subsys.expandedKey = '';

    const levelTabs = [{ val: 'all', label: 'All' }];
    for (let lv = 1; lv <= 9; lv++) levelTabs.push({ val: String(lv), label: `L${lv}` });

    root.UI.Calm.Modal.open({
      id: SUBSYS_ID,
      size: 'lg',
      icon: meta.icon || '✨',
      title: meta.title || 'Subsystem Compendium',
      badge: '',
      toolbarHtml: `
        <div class="calm-m-toolbar-top">
          <input type="search" id="calm-subsys-search" class="calm-search-input" placeholder="Search ${_escAttr(meta.srdType.toLowerCase())} by name or effect…" value="" data-input-action="calm-subsys:search" />
        </div>
        <div class="calm-m-toolbar-filters">
          ${_renderSegTrack('calm-subsys:level', levelTabs, 'all', 'level')}
        </div>
      `,
      bodyHtml: '<div class="calm-modal-scroll"><div class="calm-m-empty">Loading…</div></div>',
      footerLeftHtml: `<span class="calm-m-foot-count">Click row for full rules</span>`,
      footerRightHtml: `<button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-modal:close" data-modal-id="${SUBSYS_ID}">Done</button>`
    });

    _renderSubsysBodyAndFooter();

    if (root.SrdCompendium && typeof root.SrdCompendium.ensureTypesLoaded === 'function') {
      root.SrdCompendium.ensureTypesLoaded([meta.srdType]).then((arrived) => {
        if (arrived && arrived.length && isOpen(SUBSYS_ID)) _renderSubsysBodyAndFooter();
      }).catch(e => { if (typeof root.reportError === 'function') root.reportError('CalmModals:ensureSubsysTypes', e); });
    }
  }

  // ===========================================================================
  // 6. WILD SHAPE PICKER (`lg` 760x680)
  // ===========================================================================
  function _renderWildShapeBodyAndFooter() {
    const cb = _bridges.combat || null;
    if (!cb || !isOpen(WILD_SHAPE_ID)) return;
    const af = cb.getActiveFormView();
    const maxHd = Math.max(1, Number(af.maxHd) || 5);
    const allowedTypes = new Set((af.allowedTypes || ['Animal']).map(t => String(t).toLowerCase()));
    const allowedSizes = new Set((af.allowedSizes || ['Small', 'Medium']).map(s => String(s).toLowerCase()));
    const elemSizes = new Set((af.elementalAllowedSizes || []).map(s => String(s).toLowerCase()));

    const comp = root.SrdCompendium;
    let allMonsters = [];
    if (comp && typeof comp.getByType === 'function') allMonsters = comp.getByType('Monster') || [];
    else if (comp && typeof comp.getAll === 'function') allMonsters = (comp.getAll() || []).filter(m => m && m.type === 'Monster');

    if (allMonsters.length === 0 && comp && typeof comp.ensureChunkLoaded === 'function') {
      root.UI.Calm.Modal.update(WILD_SHAPE_ID, {
        bodyHtml: '<div class="calm-modal-scroll"><div class="calm-m-empty">Loading Bestiary forms…</div></div>'
      });
      comp.ensureChunkLoaded('srd_monsters.json').then(() => {
        if (isOpen(WILD_SHAPE_ID)) _renderWildShapeBodyAndFooter();
      }).catch(e => { if (typeof root.reportError === 'function') root.reportError('CalmModals:ensureMonsters', e); });
      return;
    }

    const q = String(_state.wildShape.query || '').toLowerCase().trim();
    const tFilter = _state.wildShape.typeFilter || 'all';
    const eligible = allMonsters.filter(m => {
      if (!m || !m.id || !m.name) return false;
      const mb = (m.monster && typeof m.monster === 'object') ? m.monster : m;
      const cType = String(mb.creatureType || m.category || '').toLowerCase().trim();
      if (!allowedTypes.has(cType)) return false;
      if (tFilter !== 'all' && cType !== tFilter) return false;
      const sz = String(mb.size || m.size || 'Medium').toLowerCase().trim();
      if (cType === 'elemental') {
        if (!elemSizes.has(sz)) return false;
      } else if (!allowedSizes.has(sz)) {
        return false;
      }
      const hd = Number(mb.hitDice?.count || 1);
      if (hd > maxHd) return false;
      if (q) {
        const hay = `${m.name} ${cType} ${sz}`.toLowerCase();
        if (!q.split(/\s+/).every(tok => hay.includes(tok))) return false;
      }
      return true;
    }).sort((a, bItem) => {
      const hdA = Number(a.monster?.hitDice?.count || 1);
      const hdB = Number(bItem.monster?.hitDice?.count || 1);
      return hdB !== hdA ? hdB - hdA : String(a.name).localeCompare(String(bItem.name));
    });

    const shown = eligible.slice(0, 60);
    const bodyHtml = shown.length === 0
      ? '<div class="calm-modal-scroll"><div class="calm-m-empty"><p class="calm-m-empty-title">No eligible Wild Shape forms match your filter.</p></div></div>'
      : `<div class="calm-modal-scroll">${shown.map(m => {
          const ch = (root.RuleEngine && root.RuleEngine.buildMonsterChassis) ? root.RuleEngine.buildMonsterChassis(m) : null;
          const mb = (m.monster && typeof m.monster === 'object') ? m.monster : m;
          const hd = Number(mb.hitDice?.count || ch?.baseHd || 1);
          const sz = mb.size || ch?.size || 'Medium';
          const cType = mb.creatureType || m.category || 'Animal';
          const abi = ch?.abilities || mb.abilities || {};
          const na = Number(ch?.baseNaturalArmor ?? ch?.naturalArmor ?? mb.ac?.naturalArmor ?? 0);
          const spd = ch?.speeds?.land || mb.speeds?.land || 30;
          const isCur = af.active && af.baseMonsterId === m.id;
          const expanded = _state.wildShape.expandedKey === m.id;
          const summary = `STR ${abi.str || 10} · DEX ${abi.dex || 10} · CON ${abi.con || 10} · NA +${na} · ${spd} ft.`;
          const detailHtml = expanded ? root.UI.Calm.Modal.buildEntryDetailHtml(m, 'monster', [
            { label: 'Size/Type', val: `${sz} ${cType}` },
            { label: 'HD', val: `${hd} HD` },
            { label: 'Stats', val: `STR ${abi.str || 10} / DEX ${abi.dex || 10} / CON ${abi.con || 10}` },
            { label: 'Speed', val: `${spd} ft.` },
            { label: 'Nat Armor', val: `+${na}` }
          ]) : '';
          const actionHtml = isCur
            ? `<span class="calm-m-pill is-done">Active Form</span>`
            : `<button type="button" class="calm-m-btn calm-m-btn-row-cta" data-action="calm-ws:assume" data-monster-id="${_escAttr(m.id)}" data-monster-name="${_escAttr(m.name)}">Assume</button>`;
          return root.UI.Calm.Modal.buildRowHtml({
            id: m.id,
            title: m.name,
            meta: `${_escHtml(sz)} ${_escHtml(cType)} · ${hd} HD`,
            summary,
            actionHtml,
            expanded,
            detailHtml,
            rowAction: 'calm-ws:toggle-expand'
          });
        }).join('')}</div>`;

    root.UI.Calm.Modal.update(WILD_SHAPE_ID, {
      badge: `EDL ${af.effectiveLevel || 5} · Max ${maxHd} HD`,
      bodyHtml,
      footerRightHtml: `
        <span class="calm-m-foot-count calm-num">${shown.length}${eligible.length > shown.length ? ` of ${eligible.length}` : ''} shown</span>
        <button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-modal:close" data-modal-id="${WILD_SHAPE_ID}">Done</button>
      `
    });
  }

  function openWildShapeModal() {
    const cb = _bridges.combat || null;
    if (!cb) return;
    const af = cb.getActiveFormView();
    const maxHd = Math.max(1, Number(af.maxHd) || 5);
    _state.wildShape.query = '';
    _state.wildShape.typeFilter = 'all';
    _state.wildShape.expandedKey = '';

    const typeTabs = [{ val: 'all', label: 'All Types' }]
      .concat((af.allowedTypes || ['Animal']).map(t => ({ val: String(t).toLowerCase(), label: t })));

    root.UI.Calm.Modal.open({
      id: WILD_SHAPE_ID,
      size: 'lg',
      icon: '🐾',
      title: 'Assume Wild Shape Form',
      badge: `EDL ${af.effectiveLevel || 5} · Max ${maxHd} HD`,
      toolbarHtml: `
        <div class="calm-m-toolbar-top">
          <input type="search" id="calm-ws-search" class="calm-search-input" placeholder="Search eligible forms (e.g. Dire Bear, Leopard, Air Elemental)…" value="" data-input-action="calm-ws:search" />
        </div>
        <div class="calm-m-toolbar-filters">
          ${_renderSegTrack('calm-ws:type', typeTabs, 'all', 'type')}
        </div>
      `,
      bodyHtml: '<div class="calm-modal-scroll"><div class="calm-m-empty">Loading…</div></div>',
      footerLeftHtml: `<span class="calm-m-foot-count">Click row for form stats</span>`,
      footerRightHtml: `<button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-modal:close" data-modal-id="${WILD_SHAPE_ID}">Done</button>`
    });

    _renderWildShapeBodyAndFooter();
  }

  // ===========================================================================
  // 7. BUILD: LEVEL-UP / MULTICLASS / EDIT LEVEL (`lg` 760x680)
  // ===========================================================================
  function _getProgBridge() {
    return _bridges.progression || null;
  }

  function _renderLevelUpBodyAndFooter() {
    const pb = _getProgBridge();
    const doc = _getDoc();
    if (!pb || !doc) return;
    const st = _state.levelUp;
    const prog = Array.isArray(doc.levelProgression) ? doc.levelProgression : [];
    const isChange = st.mode === 'change';
    const targetLvlNum = isChange ? ((prog[st.levelIdx]?.level) || (st.levelIdx + 1)) : (prog.length + 1);
    const defs = pb.getAvailableClassDefs ? pb.getAvailableClassDefs() : {};
    const q = String(st.query || '').toLowerCase().trim();
    const takenNames = new Set(prog.map(r => String(r?.className || '').trim()));

    const entries = Object.entries(defs).map(([name, def]) => {
      const isPrestige = Boolean(def && (def.isPrestige || def.category === 'Prestige' || Number(def.maxLevel) <= 10 && def.prereq));
      const isCustom = Boolean(def && def.isCustom);
      const isCore = CORE_PHB_CLASSES.has(name) || Boolean(def && Array.isArray(def.tags) && def.tags.includes('core') && !isPrestige && !isCustom);
      const isCurrent = takenNames.has(name);
      const cap = pb.getPickerClassLevelCap ? pb.getPickerClassLevelCap(name, def, isChange ? st.levelIdx : -1) : { atCap: false, taken: 0, maxLevel: 20 };
      const prereq = (isPrestige && pb.checkClassPrereqs) ? pb.checkClassPrereqs(name, def) : { hasPrereqs: false, allMet: true, checks: [] };
      return { name, def, isPrestige, isCustom, isCore, isCurrent, cap, prereq };
    }).filter(e => {
      if (q) {
        const hay = `${e.name} ${e.def?.source || ''} ${e.def?.role || ''}`.toLowerCase();
        return hay.includes(q);
      }
      if (e.isCurrent && st.catFilter !== 'custom') return true;
      if (st.catFilter === 'core') return e.isCore && !e.isPrestige && !e.isCustom;
      if (st.catFilter === 'splat') return !e.isCore && !e.isPrestige && !e.isCustom;
      if (st.catFilter === 'prestige') return e.isPrestige;
      if (st.catFilter === 'custom') return e.isCustom;
      return true;
    });

    entries.sort((a, b) => {
      if (a.isCurrent !== b.isCurrent) return a.isCurrent ? -1 : 1;
      if (a.isPrestige !== b.isPrestige) return a.isPrestige ? 1 : -1;
      if (a.prereq.allMet !== b.prereq.allMet) return a.prereq.allMet ? -1 : 1;
      return a.name.localeCompare(b.name);
    });

    const curList = entries.filter(e => e.isCurrent);
    const newList = entries.filter(e => !e.isCurrent);
    const showFullCatalog = Boolean(st.showCatalog || q || isChange || curList.length === 0);

    const catWrap = typeof document !== 'undefined' ? document.getElementById('calm-lvlup-cat-wrap') : null;
    if (catWrap) catWrap.hidden = !showFullCatalog;

    const buildClsRow = (e) => {
      const d = e.def || {};
      const babTxt = d.bab >= 1 ? 'Full BAB' : (d.bab >= 0.75 ? '3/4 BAB' : '1/2 BAB');
      const goodSaves = ['fort', 'ref', 'will'].filter(s => d[s] === 'good').map(s => s.charAt(0).toUpperCase() + s.slice(1));
      const savesTxt = goodSaves.length ? `Good ${goodSaves.join('/')}` : 'Poor Saves';
      const nextClsLv = (e.cap?.taken || 0) + (isChange && prog[st.levelIdx]?.className === e.name ? 0 : 1);
      const isExp = st.expandedKey === e.name;

      let detailHtml = '';
      if (isExp) {
        const featsObj = pb.getClassFeaturesForLevel ? pb.getClassFeaturesForLevel(d, nextClsLv) : [];
        const featNames = (Array.isArray(featsObj) ? featsObj : []).map(x => typeof x === 'string' ? x : (x?.name || '')).filter(Boolean);
        const prereqHtml = e.prereq.hasPrereqs
          ? `<div class="calm-v3-chips">${e.prereq.checks.map(c => `<span class="calm-v3-chip">${_escHtml(c.met ? '✓' : '✗')} ${_escHtml(c.text)}</span>`).join('')}</div>`
          : '';
        detailHtml = `
          <div class="calm-m-stat-line">
            <span><strong>Hit Die:</strong> d${_escHtml(d.hd || 8)}</span>
            <span><strong>Skills:</strong> ${_escHtml(d.skills || 2)} + INT</span>
            <span><strong>Next Class Lv:</strong> ${_escHtml(nextClsLv)} / ${_escHtml(e.cap?.maxLevel || 20)}</span>
          </div>
          ${prereqHtml}
          <p class="calm-m-desc-text"><strong>Level ${_escHtml(nextClsLv)} Features:</strong> ${_escHtml(featNames.length ? featNames.join(', ') : 'Standard BAB/Save progression')}</p>
        `;
      }

      const ctaLabel = e.cap?.atCap
        ? 'Max Lv'
        : (isChange ? 'Select Class' : (e.isCurrent ? `Level Up → ${nextClsLv}` : 'Multiclass Lv 1'));

      return _buildBuildModalRowHtml({
        title: e.name,
        subtitle: `${babTxt} · ${savesTxt} · ${d.skills || 2} + INT Skill Pts${d.source ? ` · ${d.source}` : ''}`,
        metaBadges: [
          { label: `d${d.hd || 8}`, cls: 'calm-num' },
          e.isPrestige ? { label: e.prereq.allMet ? 'Prestige' : 'Prereqs', cls: e.prereq.allMet ? '' : 'is-warn' } : null,
          e.isCurrent ? { label: `Lv ${e.cap?.taken || 1}`, cls: 'is-accent' } : null
        ].filter(Boolean),
        rowAction: 'calm-lvlup:toggle-expand',
        rowData: { className: e.name },
        expanded: isExp,
        detailHtml,
        ctaLabel,
        ctaAction: e.cap?.atCap ? '' : 'calm-lvlup:pick',
        ctaData: { className: e.name },
        ctaDisabled: Boolean(e.cap?.atCap),
        ctaCls: 'calm-m-btn-row-cta'
      });
    };

    const parts = [];
    if (curList.length > 0) {
      parts.push(`<div class="calm-m-group-head">Continue Current Class</div>`);
      parts.push(...curList.map(buildClsRow));
    }
    if (!showFullCatalog && !isChange && curList.length > 0) {
      parts.push(`
        <div class="calm-lvlup-more-wrap">
          <button type="button" class="calm-m-btn calm-lvlup-add-new-btn" data-action="calm-lvlup:toggle-catalog">＋ Add New Class (Multiclass / Prestige)</button>
        </div>
      `);
    } else if (newList.length > 0) {
      const backBtn = (!isChange && curList.length > 0 && !q)
        ? `<button type="button" class="calm-m-btn calm-lvlup-back-btn" data-action="calm-lvlup:toggle-catalog">← Current Classes Only</button>`
        : '';
      parts.push(`<div class="calm-m-group-head calm-lvlup-group-row"><span>${curList.length ? 'Multiclass / Add New Class' : 'Classes'}</span>${backBtn}</div>`);
      parts.push(...newList.map(buildClsRow));
    }

    const bodyHtml = parts.length > 0
      ? `<div class="calm-modal-scroll">${parts.join('')}</div>`
      : `<div class="calm-modal-scroll"><div class="calm-m-empty">No classes match "${_escHtml(st.query)}". Try the Legacy / Rule Master Wizard below.</div></div>`;

    const hpMethod = doc?.settings?.hpMethod || 'avg';
    const hpLbl = hpMethod === 'max' ? 'Max' : (hpMethod === 'roll' ? 'Roll' : 'Avg');
    const footerLeftHtml = `
      <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
        <button type="button" class="calm-m-btn" data-action="calm-lvlup:legacy">${isChange ? '✨ Advanced Level Editor' : '🔮 Rule Master / Custom Class'}</button>
        <button type="button" class="calm-m-btn" data-action="calm-lvlup:open-rules" title="Change Level-Up HP Rule in Table Rules">💚 HP: ${_escHtml(hpLbl)} · ⚙ Rules</button>
      </div>
    `;

    root.UI.Calm.Modal.update(LEVEL_UP_ID, {
      badge: isChange ? `Edit Lv ${targetLvlNum}` : `Lv ${targetLvlNum} · ${st.plan ? 'PLAN' : 'ACTIVE'}`,
      bodyHtml,
      footerLeftHtml
    });
  }

  function openLevelUpModal(opts = {}) {
    if (!isCalmActive()) return false;
    const doc = _getDoc();
    const prog = Array.isArray(doc?.levelProgression) ? doc.levelProgression : [];
    const hasInactive = prog.some(p => p && p.active === false);
    const hasCurrentClasses = prog.some(p => p && p.className);
    const mode = opts.mode === 'change' ? 'change' : 'add';
    const levelIdx = Number(opts.levelIdx) || 0;
    const isPlan = mode === 'add' ? Boolean(opts.plan || hasInactive) : (prog[levelIdx]?.active === false);
    const showCatalog = mode === 'change' || !hasCurrentClasses;

    _state.levelUp = {
      mode,
      levelIdx,
      plan: isPlan,
      showCatalog,
      catFilter: 'core',
      query: '',
      expandedKey: ''
    };

    const modeTrack = mode === 'add'
      ? _renderSegTrack('calm-lvlup:mode', [
          { val: '0', label: '✓ Active Level' },
          { val: '1', label: '○ Plan Only' }
        ], isPlan ? '1' : '0', 'plan')
      : '';

    const catTrack = _renderSegTrack('calm-lvlup:cat', [
      { val: 'core', label: 'Core (11)' },
      { val: 'splat', label: 'Splatbook' },
      { val: 'prestige', label: 'Prestige' },
      { val: 'all', label: 'All' },
      { val: 'custom', label: 'Custom' }
    ], 'core', 'cat');

    root.UI.Calm.Modal.open({
      id: LEVEL_UP_ID,
      size: 'lg',
      icon: mode === 'change' ? '✏️' : '⬆️',
      title: mode === 'change' ? `Edit Level ${prog[levelIdx]?.level || levelIdx + 1}` : `Add Character Level ${prog.length + 1}`,
      badge: mode === 'change' ? `Edit Lv ${levelIdx + 1}` : (isPlan ? 'PLAN' : 'ACTIVE'),
      toolbarHtml: `
        <div class="calm-m-toolbar-top">
          <input type="search" id="calm-lvlup-search" class="calm-search-input" placeholder="Search any Base, Variant, or Prestige class (e.g. Warblade, Cleric, Rogue)…" value="" data-input-action="calm-lvlup:search" />
        </div>
        <div class="calm-m-toolbar-filters">
          ${modeTrack}
          <div id="calm-lvlup-cat-wrap" ${showCatalog ? '' : 'hidden'}>${catTrack}</div>
        </div>
      `,
      bodyHtml: '<div class="calm-modal-scroll"><div class="calm-m-empty">Loading…</div></div>',
      footerLeftHtml: '',
      footerRightHtml: `<button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-modal:close" data-modal-id="${LEVEL_UP_ID}">Done</button>`
    });

    _renderLevelUpBodyAndFooter();
    if (root.SrdCompendium && typeof root.SrdCompendium.ensureTypesLoaded === 'function') {
      root.SrdCompendium.ensureTypesLoaded(['Class']).then(() => {
        if (isOpen(LEVEL_UP_ID)) _renderLevelUpBodyAndFooter();
      }).catch(err => {
        if (typeof root.reportError === 'function') root.reportError('sheet_modals:levelUpLoad', err);
      });
    }
    return true;
  }

  // ===========================================================================
  // 8. BUILD: FEAT & BONUS ABILITY PICKER (`lg` 760x680)
  // ===========================================================================
  function _renderFeatPickerBodyAndFooter() {
    const pb = _getProgBridge();
    const doc = _getDoc();
    if (!pb || !doc) return;
    const st = _state.featPicker;
    const prog = Array.isArray(doc.levelProgression) ? doc.levelProgression : [];
    const row = prog[st.levelIdx] || prog[0] || { level: 1, className: 'Class' };
    const q = String(st.query || '').toLowerCase().trim();

    let catalog = [];
    let activeSlotContract = null;
    if (st.category === 'Warlock Invocation' && typeof pb.getAllWarlockInvocations === 'function') {
      catalog = pb.getAllWarlockInvocations().map(inv => ({
        ...inv,
        category: 'Warlock Invocation',
        benefit: inv.desc || inv.benefit || '',
        prereq: inv.prereq || `Warlock Level ${inv.minLevel || 1}`
      }));
    } else if (st.category === 'Class Bonus Feat' && typeof pb.getBonusFeatSlotInfo === 'function') {
      const slotInfo = pb.getBonusFeatSlotInfo(st.levelIdx);
      catalog = Array.isArray(slotInfo?.pool) ? slotInfo.pool : [];
      activeSlotContract = slotInfo?.contract || null;
    } else if (typeof pb.getCombinedFeatCatalog === 'function') {
      catalog = pb.getCombinedFeatCatalog(true) || [];
    }

    const evaluated = catalog.filter(item => {
      if (!item || !item.name) return false;
      if (st.category === 'Class Bonus Feat' && !activeSlotContract && typeof pb.getBonusFeatSlotInfo !== 'function') {
        const c = String(item.category || '').toLowerCase();
        const tags = Array.isArray(item.tags) ? item.tags.join(' ').toLowerCase() : '';
        if (!c.includes('fighter') && !c.includes('bonus') && !c.includes('martial') && !tags.includes('fighter')) return false;
      } else if (st.category === 'Flaw') {
        if (String(item.type || '').toLowerCase() !== 'flaw' && String(item.category || '').toLowerCase() !== 'flaw') return false;
      } else if (st.category === 'Trait') {
        if (String(item.type || '').toLowerCase() !== 'trait' && String(item.category || '').toLowerCase() !== 'trait') return false;
      } else if (st.category === 'Skill Trick') {
        if (String(item.type || '').toLowerCase() !== 'skill trick' && String(item.category || '').toLowerCase() !== 'skill trick') return false;
      }
      if (q) {
        const hay = `${item.name} ${item.category || ''} ${item.benefit || ''} ${item.description || ''} ${item.prereq || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    }).map(item => {
      const pEval = pb.checkFeatPrereqs ? pb.checkFeatPrereqs(item, 0, st.levelIdx, activeSlotContract) : { allMet: true, hasPrereqs: false, checks: [] };
      return { item, pEval };
    }).filter(x => {
      if (st.eligibleOnly && (!x.pEval.allMet || x.pEval.isAlreadyKnownFromClass || x.pEval.isAlreadyTaken)) return false;
      return true;
    });

    evaluated.sort((a, b) => {
      const aQ = a.pEval.allMet && !a.pEval.isAlreadyKnownFromClass && !a.pEval.isAlreadyTaken;
      const bQ = b.pEval.allMet && !b.pEval.isAlreadyKnownFromClass && !b.pEval.isAlreadyTaken;
      if (aQ !== bQ) return aQ ? -1 : 1;
      return String(a.item.name || '').localeCompare(String(b.item.name || ''));
    });

    const limit = st.showAll ? evaluated.length : 80;
    const visible = evaluated.slice(0, limit);

    const rowsHtml = visible.map(({ item, pEval }) => {
      const key = String(item.id || item.name);
      const isOwned = Boolean(pEval.isAlreadyKnownFromClass || pEval.isAlreadyTaken);
      const isQual = Boolean(pEval.allMet && !isOwned);
      const allowBypass = st.category === 'Homebrew' || st.category === 'Flaw';
      const canAdd = !isOwned && (isQual || allowBypass);
      const isExp = st.expandedKey === key;

      const prereqBadge = isOwned
        ? { label: 'Owned', cls: '' }
        : (isQual ? { label: 'Qualified', cls: 'is-accent' } : { label: 'Prereqs Not Met', cls: 'is-warn' });

      let detailHtml = '';
      if (isExp) {
        const coreDet = root.UI.Calm.Modal.buildEntryDetailHtml(item, 'feat');
        const needsTarget = /\(\s*\)|\(.*?\)|weapon|skill|school|energy|ability/i.test(String(item.name || '') + ' ' + String(item.prereq || '')) || (Array.isArray(item.choices) && item.choices.length > 0);
        const targetBox = needsTarget ? `
          <div class="calm-m-target-row">
            <input type="text" class="calm-search-input" placeholder="Optional choice / specialty (e.g. Longsword, Spot)…" value="${_escAttr(st.targetText || '')}" data-input-action="calm-feat:target" />
          </div>
        ` : '';
        detailHtml = `${coreDet}${targetBox}`;
      }

      return _buildBuildModalRowHtml({
        title: item.name,
        subtitle: _cleanDesc(item.shortDescription || item.benefit || item.description || item.source || 'Feat'),
        metaBadges: [
          item.category ? { label: item.category } : null,
          prereqBadge
        ].filter(Boolean),
        rowAction: 'calm-feat:toggle-expand',
        rowData: { key },
        expanded: isExp,
        detailHtml,
        ctaLabel: isOwned ? 'Owned' : (canAdd ? 'Add' : 'Locked'),
        ctaAction: canAdd ? 'calm-feat:add' : '',
        ctaData: { featName: item.name, featId: item.id || '' },
        ctaDisabled: !canAdd,
        ctaCls: 'calm-m-btn-row-cta'
      });
    }).join('');

    const moreBtn = evaluated.length > limit
      ? `<div style="padding:10px 0;"><button type="button" class="calm-m-btn" style="width:100%;" data-action="calm-feat:show-all">Show All ${_escHtml(evaluated.length)} Matching Entries</button></div>`
      : '';

    const bodyHtml = visible.length > 0
      ? `<div class="calm-modal-scroll">${rowsHtml}${moreBtn}</div>`
      : `<div class="calm-modal-scroll"><div class="calm-m-empty">No matching feats or abilities. Use Legacy / Rule Master below to synthesize custom boons.</div></div>`;

    root.UI.Calm.Modal.update(FEAT_PICKER_ID, {
      badge: `Lv ${row.level || st.levelIdx + 1} · ${evaluated.length}`,
      bodyHtml,
      footerLeftHtml: `<button type="button" class="calm-m-btn" data-action="calm-feat:legacy">✨ Rule Master / Legacy Picker</button>`
    });
  }

  function openFeatPickerModal(opts = {}) {
    if (!isCalmActive()) return false;
    const doc = _getDoc();
    const pb = _getProgBridge();
    const prog = Array.isArray(doc?.levelProgression) ? doc.levelProgression : [];
    const resolved = (pb && typeof pb.resolveFeatSlotTarget === 'function')
      ? pb.resolveFeatSlotTarget(opts.levelIdx, opts.category || null, opts.locked)
      : {
          levelIdx: Math.max(0, Math.min(prog.length - 1, Number(opts.levelIdx) || 0)),
          category: opts.category || 'Regular Feat',
          locked: Boolean(opts.locked),
          openSlots: []
        };
    const levelIdx = resolved.levelIdx;
    const category = resolved.category;
    _state.featPicker = {
      levelIdx,
      category,
      locked: Boolean(resolved.locked),
      openSlots: Array.isArray(resolved.openSlots) ? resolved.openSlots : [],
      eligibleOnly: false,
      showAll: false,
      query: '',
      expandedKey: '',
      targetText: ''
    };

    const cats = [
      { val: 'Regular Feat', label: 'Feats' },
      { val: 'Class Bonus Feat', label: 'Class Bonus' },
      { val: 'Racial Trait', label: 'Racial' },
      { val: 'Flaw', label: 'Flaw' },
      { val: 'Trait', label: 'Trait' },
      { val: 'Skill Trick', label: 'Skill Trick' },
      { val: 'Warlock Invocation', label: 'Invocation' },
      { val: 'Homebrew', label: 'Homebrew' }
    ];

    root.UI.Calm.Modal.open({
      id: FEAT_PICKER_ID,
      size: 'lg',
      icon: '🎖️',
      title: `Add Feat / Ability — Level ${prog[levelIdx]?.level || levelIdx + 1}`,
      badge: category,
      toolbarHtml: `
        <div class="calm-m-toolbar-top">
          <input type="search" id="calm-feat-search" class="calm-search-input" placeholder="Search feats, prerequisites, or benefits…" value="" data-input-action="calm-feat:search" />
        </div>
        <div class="calm-m-toolbar-filters">
          ${_renderSegTrack('calm-feat:cat', cats, category, 'cat')}
          <button type="button" id="calm-feat-elig-btn" class="calm-m-btn" data-action="calm-feat:toggle-eligible">Eligible Only</button>
        </div>
      `,
      bodyHtml: '<div class="calm-modal-scroll"><div class="calm-m-empty">Loading…</div></div>',
      footerLeftHtml: '',
      footerRightHtml: `<button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-modal:close" data-modal-id="${FEAT_PICKER_ID}">Done</button>`
    });

    _renderFeatPickerBodyAndFooter();
    return true;
  }

  // ===========================================================================
  // 9. BUILD: CLERIC DOMAIN PICKER (`md` 560px)
  // ===========================================================================
  function _renderDomainPickerBodyAndFooter() {
    const pb = _getProgBridge();
    const doc = _getDoc();
    if (!pb || !doc) return;
    const st = _state.domainPicker;
    const chosen = pb.getCharacterClericDomains ? pb.getCharacterClericDomains(doc) : [];
    const curSlotDom = chosen[st.slotIdx] || null;
    const otherSlotDom = chosen[st.slotIdx === 0 ? 1 : 0] || null;
    const domains = (root.SrdCompendium && typeof root.SrdCompendium.getAllDomains === 'function')
      ? root.SrdCompendium.getAllDomains()
      : [];
    const spellMap = pb.getDomainSpellsByDomainMap ? pb.getDomainSpellsByDomainMap() : {};
    const q = String(st.query || '').toLowerCase().trim();

    const rows = domains.filter(d => {
      if (!d || !d.name) return false;
      if (!q) return true;
      const gp = String(d.grants?.grantedPower?.text || d.description || '').toLowerCase();
      return d.name.toLowerCase().includes(q) || gp.includes(q);
    }).map(d => {
      const elig = pb.checkClericDomainEligibility ? pb.checkClericDomainEligibility(d.name, doc) : { eligible: true };
      return { d, elig };
    }).sort((a, b) => {
      if (a.d.name === curSlotDom) return -1;
      if (b.d.name === curSlotDom) return 1;
      if (a.elig.eligible !== b.elig.eligible) return a.elig.eligible ? -1 : 1;
      if (a.elig.inDeityPortfolio !== b.elig.inDeityPortfolio) return a.elig.inDeityPortfolio ? -1 : 1;
      return a.d.name.localeCompare(b.d.name);
    });

    const rowsHtml = rows.map(({ d, elig }) => {
      const isCur = d.name === curSlotDom;
      const isOther = d.name === otherSlotDom;
      const canSelect = !isOther && (elig.eligible || st.dmOverride);
      const isExp = st.expandedKey === d.name;
      const gp = d.grants?.grantedPower?.text || d.grantedPower?.description || d.description || 'Granted Domain Power';
      const spells = spellMap[d.name] || d.spells || [];
      const detailHtml = isExp ? `
        <p class="calm-m-desc-text"><strong>Granted Power:</strong> ${_escHtml(_cleanDesc(gp))}</p>
        ${spells.length ? `<div class="calm-v3-chips">${spells.slice(0, 9).map(s => `<span class="calm-v3-chip">${_escHtml(s.level)}: ${_escHtml(s.name)}</span>`).join('')}</div>` : ''}
      ` : '';

      return _buildBuildModalRowHtml({
        title: d.name,
        subtitle: _cleanDesc(gp),
        metaBadges: [
          elig.inDeityPortfolio ? { label: 'Deity Portfolio', cls: 'is-accent' } : null,
          isCur ? { label: 'Selected', cls: 'is-accent' } : null,
          !elig.eligible ? { label: st.dmOverride ? 'DM Override' : 'Restricted', cls: 'is-warn' } : null
        ].filter(Boolean),
        rowAction: 'calm-domain:toggle-expand',
        rowData: { name: d.name },
        expanded: isExp,
        detailHtml,
        ctaLabel: isCur ? 'Selected' : (isOther ? 'Other Slot' : 'Select'),
        ctaAction: canSelect && !isCur ? 'calm-domain:pick' : '',
        ctaData: { name: d.name },
        ctaDisabled: !canSelect || isCur,
        ctaCls: 'calm-m-btn-row-cta'
      });
    }).join('');

    root.UI.Calm.Modal.update(DOMAIN_PICKER_ID, {
      badge: `Slot ${st.slotIdx + 1}/2${curSlotDom ? ` · ${curSlotDom}` : ''}`,
      bodyHtml: `<div class="calm-modal-scroll">${rowsHtml || '<div class="calm-m-empty">Loading domains…</div>'}</div>`,
      footerLeftHtml: `
        <div style="display:flex;gap:6px;">
          ${curSlotDom ? `<button type="button" class="calm-m-btn" data-action="calm-domain:clear">Clear Slot</button>` : ''}
          <button type="button" class="calm-m-btn" data-action="calm-domain:legacy">Custom / Advanced</button>
        </div>
      `
    });
  }

  function openClericDomainPickerModal(levelIdx = 0, slotIdx = 0) {
    if (!isCalmActive()) return false;
    const pb = _getProgBridge();
    _state.domainPicker = {
      levelIdx: Number(levelIdx) || 0,
      slotIdx: Number(slotIdx) || 0,
      dmOverride: Boolean(pb && typeof pb.getClericDomainDmOverride === 'function' ? pb.getClericDomainDmOverride() : false),
      query: '',
      expandedKey: ''
    };
    root.UI.Calm.Modal.open({
      id: DOMAIN_PICKER_ID,
      size: 'md',
      icon: '⚜️',
      title: `Select Cleric Domain (${_state.domainPicker.slotIdx + 1}/2)`,
      badge: 'PHB RAW',
      toolbarHtml: `
        <div class="calm-m-toolbar-top">
          <input type="search" id="calm-domain-search" class="calm-search-input" placeholder="Search domains or granted powers…" value="" data-input-action="calm-domain:search" />
        </div>
        <div class="calm-m-toolbar-filters">
          <button type="button" id="calm-domain-dm-btn" class="calm-m-btn${_state.domainPicker.dmOverride ? ' is-active' : ''}" data-action="calm-domain:toggle-dm">DM Override (Unlock All)</button>
        </div>
      `,
      bodyHtml: '<div class="calm-modal-scroll"><div class="calm-m-empty">Loading…</div></div>',
      footerLeftHtml: '',
      footerRightHtml: `<button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-modal:close" data-modal-id="${DOMAIN_PICKER_ID}">Done</button>`
    });
    if (root.SrdCompendium && typeof root.SrdCompendium.ensureTypesLoaded === 'function') {
      root.SrdCompendium.ensureTypesLoaded(['Domain', 'Spell']).then(() => {
        if (isOpen(DOMAIN_PICKER_ID)) _renderDomainPickerBodyAndFooter();
      }).catch(err => {
        if (typeof root.reportError === 'function') root.reportError('sheet_modals:domainLoad', err);
      });
    }
    _renderDomainPickerBodyAndFooter();
    return true;
  }

  // ===========================================================================
  // 10. BUILD: COMPANION / FAMILIAR / MOUNT MODAL (`md` 560px)
  // ===========================================================================
  function _renderCompanionBodyAndFooter() {
    const pb = _getProgBridge();
    const doc = _getDoc();
    if (!pb || !doc) return;
    const st = _state.companion;
    const activeComp = pb.getActiveCompanion ? pb.getActiveCompanion(doc) : null;
    const stats = activeComp && root.RuleEngine && typeof root.RuleEngine.calculateCompanionStats === 'function'
      ? root.RuleEngine.calculateCompanionStats(doc, activeComp)
      : null;

    const monsters = (root.SrdCompendium && typeof root.SrdCompendium.getAllLoaded === 'function')
      ? (root.SrdCompendium.getAllLoaded('Monster') || [])
      : [];
    const q = String(st.query || '').toLowerCase().trim();
    const filtered = monsters.filter(m => {
      if (!m || !m.name) return false;
      if (q && !m.name.toLowerCase().includes(q) && !String(m.size || '').toLowerCase().includes(q)) return false;
      return true;
    }).slice(0, 60);

    const activeBanner = stats ? `
      <div class="calm-m-stat-line" style="margin:6px 0 8px;">
        <span><strong>Bound:</strong> ${_escHtml(stats.customName)} (${_escHtml(stats.baseName)})</span>
        <span><strong>HD:</strong> ${_escHtml(stats.totalHd)}</span>
        <span><strong>HP:</strong> ${_escHtml(stats.hp?.max ?? 0)}</span>
        <span><strong>AC:</strong> ${_escHtml(stats.ac?.total ?? 10)}</span>
      </div>
    ` : '';

    const rowsHtml = filtered.map(m => {
      const mid = String(m.id || m.name);
      const isBound = Boolean(activeComp && activeComp.baseMonsterId === mid);
      const isExp = st.expandedKey === mid;
      return _buildBuildModalRowHtml({
        title: m.name,
        subtitle: `${m.size || 'Medium'} ${m.creatureType || 'Animal'} · HD ${m.hitDice || m.hd || '?'} · Speed ${m.speed?.land || m.speed || 30} ft`,
        metaBadges: [isBound ? { label: 'Active', cls: 'is-accent' } : null].filter(Boolean),
        rowAction: 'calm-comp:toggle-expand',
        rowData: { id: mid },
        expanded: isExp,
        detailHtml: isExp ? root.UI.Calm.Modal.buildEntryDetailHtml(m, 'monster') : '',
        ctaLabel: isBound ? 'Active' : 'Bind',
        ctaAction: isBound ? '' : 'calm-comp:bind',
        ctaData: { id: mid, name: m.name },
        ctaDisabled: isBound,
        ctaCls: 'calm-m-btn-row-cta'
      });
    }).join('');

    root.UI.Calm.Modal.update(COMPANION_ID, {
      badge: stats ? `${stats.totalHd} HD` : 'Unbound',
      bodyHtml: `<div class="calm-modal-scroll">${activeBanner}${rowsHtml || '<div class="calm-m-empty">Loading creatures…</div>'}</div>`,
      footerLeftHtml: `
        <div style="display:flex;gap:6px;">
          ${activeComp ? `<button type="button" class="calm-m-btn" data-action="calm-comp:dismiss">Dismiss</button>` : ''}
          <button type="button" class="calm-m-btn" data-action="calm-comp:legacy">🎖️ HD Feats / Skills / AI</button>
        </div>
      `
    });
  }

  function openCompanionModal(initialTab = 'overview', initialKind = null) {
    if (!isCalmActive()) return false;
    const pb = _getProgBridge();
    const doc = _getDoc();
    const activeComp = pb && pb.getActiveCompanion ? pb.getActiveCompanion(doc) : null;
    const kind = initialKind || activeComp?.entityKind || activeComp?.type || 'animal_companion';
    _state.companion = {
      tab: initialTab || 'overview',
      kind,
      customName: activeComp?.name || '',
      query: '',
      expandedKey: ''
    };

    const kinds = [
      { val: 'animal_companion', label: '🐺 Animal' },
      { val: 'familiar', label: '🦉 Familiar' },
      { val: 'special_mount', label: '🐎 Mount' },
      { val: 'fiendish_servant', label: '🦇 Servant' }
    ];

    root.UI.Calm.Modal.open({
      id: COMPANION_ID,
      size: 'md',
      icon: '🐾',
      title: 'Companion / Familiar / Mount',
      badge: 'RAW',
      toolbarHtml: `
        <div class="calm-m-toolbar-top">
          <input type="search" id="calm-comp-search" class="calm-search-input" placeholder="Search Wolf, Hawk, Owl, Heavy Warhorse…" value="" data-input-action="calm-comp:search" />
        </div>
        <div class="calm-m-toolbar-filters">
          ${_renderSegTrack('calm-comp:kind', kinds, kind, 'kind')}
        </div>
      `,
      bodyHtml: '<div class="calm-modal-scroll"><div class="calm-m-empty">Loading…</div></div>',
      footerLeftHtml: '',
      footerRightHtml: `<button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-modal:close" data-modal-id="${COMPANION_ID}">Done</button>`
    });

    if (root.SrdCompendium && typeof root.SrdCompendium.ensureTypesLoaded === 'function') {
      root.SrdCompendium.ensureTypesLoaded(['Monster']).then(() => {
        if (isOpen(COMPANION_ID)) _renderCompanionBodyAndFooter();
      }).catch(err => {
        if (typeof root.reportError === 'function') root.reportError('sheet_modals:compLoad', err);
      });
    }
    _renderCompanionBodyAndFooter();
    return true;
  }

  // ===========================================================================
  // 11. BUILD: CUSTOM SKILL (`sm` 460px) & SKILL CONSOLIDATION (`md` 560px)
  // ===========================================================================
  function openCustomSkillModal() {
    if (!isCalmActive()) return false;
    _state.customSkill = { name: '', stat: 'int', ranks: 0, isClass: true, untrained: false, acp: false };
    const bodyHtml = `
      <div class="calm-modal-scroll">
        <div class="calm-build-rules-form" style="padding:10px 0;">
          <label class="calm-build-field">
            <span>Preset Specialty</span>
            <select class="calm-build-select" data-change-action="calm-csk:preset">
              <option value="">Custom…</option>
              <option value="Knowledge (Arcana)|int|false|false">Knowledge (Arcana)</option>
              <option value="Knowledge (Dungeoneering)|int|false|false">Knowledge (Dungeoneering)</option>
              <option value="Knowledge (Planes)|int|false|false">Knowledge (The Planes)</option>
              <option value="Craft (Alchemy)|int|false|false">Craft (Alchemy)</option>
              <option value="Profession (Sailor)|wis|false|false">Profession (Sailor)</option>
              <option value="Perform (Oratory)|cha|true|false">Perform (Oratory)</option>
            </select>
          </label>
          <label class="calm-build-field">
            <span>Skill Name</span>
            <input type="text" id="calm-csk-name" class="calm-build-input" placeholder="e.g. Knowledge (Psionics)" value="" data-input-action="calm-csk:name" />
          </label>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <label class="calm-build-field">
              <span>Key Ability</span>
              <select id="calm-csk-stat" class="calm-build-select" data-change-action="calm-csk:stat">
                ${['str', 'dex', 'con', 'int', 'wis', 'cha'].map(k => `<option value="${k}"${k === 'int' ? ' selected' : ''}>${k.toUpperCase()}</option>`).join('')}
              </select>
            </label>
            <label class="calm-build-field">
              <span>Initial Ranks</span>
              <input type="number" id="calm-csk-ranks" min="0" class="calm-build-input" value="0" data-input-action="calm-csk:ranks" />
            </label>
          </div>
          <label class="calm-build-check"><input type="checkbox" id="calm-csk-class" checked data-change-action="calm-csk:class" /><span>Class Skill (1 pt per rank)</span></label>
          <label class="calm-build-check"><input type="checkbox" id="calm-csk-untrained" data-change-action="calm-csk:untrained" /><span>Usable Untrained (0 ranks allowed)</span></label>
          <label class="calm-build-check"><input type="checkbox" id="calm-csk-acp" data-change-action="calm-csk:acp" /><span>Apply Armor Check Penalty (ACP)</span></label>
        </div>
      </div>
    `;

    root.UI.Calm.Modal.open({
      id: CUSTOM_SKILL_ID,
      size: 'sm',
      icon: '🎯',
      title: 'Add Custom Skill',
      badge: 'Skill',
      toolbarHtml: '',
      bodyHtml,
      footerLeftHtml: `<button type="button" class="calm-m-btn" data-action="calm-modal:close" data-modal-id="${CUSTOM_SKILL_ID}">Cancel</button>`,
      footerRightHtml: `<button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-csk:save">Add Skill</button>`
    });
    return true;
  }

  function openSkillConsolidationModal() {
    if (!isCalmActive()) return false;
    const pb = _getProgBridge();
    const doc = _getDoc();
    if (!pb || !doc) return false;
    const isMerged = doc?.settings?.mergeSkills !== false;
    _state.skillConsol.merged = isMerged;
    const groups = pb.getConsolidatedSkillGroups ? pb.getConsolidatedSkillGroups() : [];

    const rowsHtml = groups.map(g => _buildBuildModalRowHtml({
      title: `${g.icon || '🔗'} ${g.name}`,
      subtitle: g.compLabels || (g.components || []).join(' + '),
      metaBadges: [{ label: String(g.stat || 'int').toUpperCase() }],
      ctaLabel: ''
    })).join('');

    const modeTrack = _renderSegTrack('calm-scm:mode', [
      { val: '1', label: `🔗 Consolidated (${groups.length})` },
      { val: '0', label: '📖 Standard 46 RAW' }
    ], isMerged ? '1' : '0', 'merged');

    root.UI.Calm.Modal.open({
      id: SKILL_CONSOL_ID,
      size: 'md',
      icon: '🔗',
      title: 'Skill Consolidation Mode',
      badge: isMerged ? 'Consolidated' : 'RAW',
      toolbarHtml: `<div class="calm-m-toolbar-filters">${modeTrack}</div>`,
      bodyHtml: `<div class="calm-modal-scroll">${rowsHtml}</div>`,
      footerLeftHtml: `<button type="button" class="calm-m-btn" data-action="calm-scm:legacy">⚙️ Edit Groups</button>`,
      footerRightHtml: `<button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-scm:save">Apply &amp; Done</button>`
    });
    return true;
  }

  // ===========================================================================
  // 12. BUILD: RACE & TEMPLATES PICKER (`lg` 760x680)
  // ===========================================================================
  function _renderRaceTemplateBodyAndFooter() {
    const hb = _bridges.hud || null;
    const doc = _getDoc();
    if (!hb || !doc) return;
    const st = _state.raceTpl;
    const q = String(st.query || '').toLowerCase().trim();
    const curRace = String(doc.race || 'Human').trim();
    const activeTpls = Array.isArray(doc.templates) ? doc.templates : [];
    const activeTplSet = new Set();
    activeTpls.forEach(t => {
      if (!t) return;
      if (typeof t === 'object') {
        if (t.id) activeTplSet.add(String(t.id).toLowerCase().trim());
        if (t.name) activeTplSet.add(String(t.name).toLowerCase().trim());
      } else {
        activeTplSet.add(String(t).toLowerCase().trim());
      }
    });

    const engineTplEntries = (root.RuleEngine && typeof root.RuleEngine.getCharacterActiveTemplateEntries === 'function')
      ? root.RuleEngine.getCharacterActiveTemplateEntries(doc)
      : [];
    const resolvedTplNames = engineTplEntries.length >= activeTpls.length
      ? engineTplEntries.map(t => t && t.name).filter(Boolean)
      : activeTpls.map(t => {
          const raw = typeof t === 'object' ? (t.id || t.name || '') : String(t);
          const entry = hb.resolveTemplate ? hb.resolveTemplate(raw) : null;
          return (entry && entry.name) || (typeof t === 'object' && t.name) || raw;
        }).filter(Boolean);

    const tplCountLabel = resolvedTplNames.length ? `Templates: ${resolvedTplNames.join(', ')}` : 'No Templates';
    const banner = `
      <div class="calm-m-subbanner">
        <span><strong>Race:</strong> ${_escHtml(curRace)} · ${_escHtml(tplCountLabel)}</span>
      </div>
    `;

    let rowsHtml = '';
    if (st.tab === 'races') {
      const list = (hb.getAllRaces ? hb.getAllRaces() : []).filter(r => {
        if (!r || !r.name) return false;
        if (!q) return true;
        return `${r.name} ${r.category || ''} ${(r.tags || []).join(' ')}`.toLowerCase().includes(q);
      });
      rowsHtml = list.map(r => {
        const entry = (hb.resolveRace ? hb.resolveRace(r.id || r.name) : null) || r;
        const isCur = curRace.toLowerCase() === String(r.name).toLowerCase();
        const isExp = st.expandedKey === `r:${r.name}`;
        const la = Number(entry?.levelAdjustment) || 0;
        const speed = entry?.baseSpeed || r.speed || 30;
        const size = entry?.size || r.size || 'Medium';
        const detailHtml = isExp
          ? root.UI.Calm.Modal.buildEntryDetailHtml(entry, 'race', [
              { label: 'Size', val: size },
              { label: 'Speed', val: `${speed} ft` },
              la ? { label: 'LA', val: `+${la}` } : null
            ].filter(Boolean))
          : '';
        return _buildBuildModalRowHtml({
          title: `${r.icon || '🧬'} ${r.name}`,
          subtitle: `${size} · Speed ${speed} ft${r.category ? ` · ${r.category}` : ''}`,
          metaBadges: [
            isCur ? { label: 'Selected', cls: 'is-accent' } : null,
            la > 0 ? { label: `LA +${la}`, cls: 'is-warn' } : null
          ].filter(Boolean),
          rowAction: 'calm-rt:toggle-expand',
          rowData: { key: `r:${r.name}` },
          expanded: isExp,
          detailHtml,
          ctaLabel: isCur ? 'Selected' : 'Select',
          ctaAction: isCur ? '' : 'calm-rt:select-race',
          ctaData: { race: r.name },
          ctaDisabled: isCur,
          ctaCls: 'calm-m-btn-row-cta'
        });
      }).join('');
    } else {
      const list = (hb.getAllTemplates ? hb.getAllTemplates() : []).filter(t => {
        if (!t || !t.name) return false;
        if (!q) return true;
        return `${t.name} ${t.category || ''} ${t.shortDescription || ''} ${(t.tags || []).join(' ')}`.toLowerCase().includes(q);
      });
      rowsHtml = list.map(t => {
        const tid = String(t.id || t.name);
        const isOn = activeTplSet.has(tid.toLowerCase()) || activeTplSet.has(String(t.name).toLowerCase());
        const isExp = st.expandedKey === `t:${tid}`;
        const la = Number(t.levelAdjustment) || 0;
        const cr = Number(t.crIncrease) || 0;
        const detailHtml = isExp ? root.UI.Calm.Modal.buildEntryDetailHtml(t, 'template') : '';
        return _buildBuildModalRowHtml({
          title: `${isOn ? '✅' : '🧬'} ${t.name}`,
          subtitle: _cleanDesc(t.shortDescription || t.category || 'Character Template'),
          metaBadges: [
            isOn ? { label: 'Active', cls: 'is-accent' } : null,
            la > 0 ? { label: `LA +${la}` } : null,
            cr > 0 ? { label: `CR +${cr}` } : null
          ].filter(Boolean),
          rowAction: 'calm-rt:toggle-expand',
          rowData: { key: `t:${tid}` },
          expanded: isExp,
          detailHtml,
          ctaLabel: isOn ? 'Remove' : 'Add',
          ctaAction: 'calm-rt:toggle-template',
          ctaData: { id: tid },
          ctaCls: isOn ? 'calm-m-btn-danger' : 'calm-m-btn-row-cta'
        });
      }).join('');
    }

    root.UI.Calm.Modal.update(RACE_TPL_ID, {
      badge: `${curRace}${activeTpls.length ? ` + ${activeTpls.length}` : ''}`,
      bodyHtml: `<div class="calm-modal-scroll">${banner}${rowsHtml || '<div class="calm-m-empty">Loading entries…</div>'}</div>`,
      footerLeftHtml: `<button type="button" class="calm-m-btn" data-action="calm-rt:legacy">🔮 Rule Master AI / Legacy</button>`
    });
  }

  function openRaceTemplateModal(initialTab = 'races') {
    if (!isCalmActive()) return false;
    _state.raceTpl = {
      tab: initialTab === 'templates' ? 'templates' : 'races',
      query: '',
      expandedKey: ''
    };
    const tabs = _renderSegTrack('calm-rt:tab', [
      { val: 'races', label: '🧬 Races' },
      { val: 'templates', label: '⚡ Templates' }
    ], _state.raceTpl.tab, 'tab');

    root.UI.Calm.Modal.open({
      id: RACE_TPL_ID,
      size: 'lg',
      icon: '🧬',
      title: 'Race & Character Templates',
      badge: 'RAW',
      toolbarHtml: `
        <div class="calm-m-toolbar-top">
          <input type="search" id="calm-rt-search" class="calm-search-input" placeholder="Search Human, Elf, Warforged, Half-Dragon, Lichen…" value="" data-input-action="calm-rt:search" />
        </div>
        <div class="calm-m-toolbar-filters">${tabs}</div>
      `,
      bodyHtml: '<div class="calm-modal-scroll"><div class="calm-m-empty">Loading…</div></div>',
      footerLeftHtml: '',
      footerRightHtml: `<button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-modal:close" data-modal-id="${RACE_TPL_ID}">Done</button>`
    });

    if (root.SrdCompendium && typeof root.SrdCompendium.ensureTypesLoaded === 'function') {
      root.SrdCompendium.ensureTypesLoaded(['Race', 'Template']).then(() => {
        if (isOpen(RACE_TPL_ID)) _renderRaceTemplateBodyAndFooter();
      }).catch(err => {
        if (typeof root.reportError === 'function') root.reportError('sheet_modals:raceTplLoad', err);
      });
    }
    _renderRaceTemplateBodyAndFooter();
    return true;
  }

  // ===========================================================================
  // 13. BUILD: ABILITY SCORES MODAL (`md` 560px — Point Buy | 4d6 Roll | Manual)
  // ===========================================================================
  function _getStatPointBuyCost(val) {
    const hb = _bridges.hud || null;
    const s = Number(val) || 10;
    if (hb && typeof hb.getPointBuyCost === 'function') return hb.getPointBuyCost(s);
    if (s <= 8) return 0;
    if (s >= 18) return 16;
    return POINT_BUY_COSTS[s] ?? 0;
  }

  function _getPointBuySpent(scores) {
    return ['str', 'dex', 'con', 'int', 'wis', 'cha'].reduce((acc, k) => acc + _getStatPointBuyCost(scores[k]), 0);
  }

  function _renderAbilityScoresBodyAndFooter() {
    const st = _state.abilityModal;
    const stats = [
      { key: 'str', code: 'STR', name: 'Strength' },
      { key: 'dex', code: 'DEX', name: 'Dexterity' },
      { key: 'con', code: 'CON', name: 'Constitution' },
      { key: 'int', code: 'INT', name: 'Intelligence' },
      { key: 'wis', code: 'WIS', name: 'Wisdom' },
      { key: 'cha', code: 'CHA', name: 'Charisma' }
    ];

    let modeBarHtml = '';
    if (st.mode === 'pointbuy') {
      const spent = _getPointBuySpent(st.scores);
      const rem = st.budget - spent;
      const budgets = [25, 28, 32, 36].map(b => `<button type="button" class="calm-m-btn${st.budget === b ? ' is-active' : ''}" data-action="calm-abm:budget" data-budget="${b}">${b} Pts</button>`).join('');
      modeBarHtml = `
        <div class="calm-abm-top">
          <div class="calm-abm-budgets">${budgets}</div>
          <span class="calm-m-pill${rem < 0 ? ' is-warn' : ' is-accent'} calm-num">Spent ${spent} / ${st.budget} (${rem >= 0 ? `${rem} left` : `Over ${Math.abs(rem)}`})</span>
        </div>
      `;
    } else if (st.mode === 'roll') {
      const chips = st.rollPool.map((val, i) => `
        <button type="button" class="calm-abm-chip${st.selectedPoolIdx === i ? ' is-selected' : ''}" data-action="calm-abm:pick-chip" data-idx="${i}">
          <span class="calm-num">${val}</span>
        </button>
      `).join('');
      modeBarHtml = `
        <div class="calm-abm-top">
          <button type="button" class="calm-m-btn calm-m-btn-row-cta" data-action="calm-abm:roll-pool">⚡ Roll 6× (4d6 Drop Lowest)</button>
          ${st.rollPool.length === 6 ? `<button type="button" class="calm-m-btn" data-action="calm-abm:auto-assign">Auto-Assign</button>` : ''}
        </div>
        <div class="calm-abm-pool">${chips || '<span class="calm-muted">Click Roll 6× above, then click a rolled chip and a target stat below.</span>'}</div>
      `;
    }

    const isPb = st.mode === 'pointbuy';
    const minV = isPb ? 8 : 3;
    const maxV = isPb ? 18 : 45;
    const rowsHtml = stats.map(sm => {
      const val = Number(st.scores[sm.key]) || 10;
      const mod = Math.floor((val - 10) / 2);
      const modTxt = `${mod >= 0 ? '+' : ''}${mod}`;
      const canAssign = st.mode === 'roll' && st.selectedPoolIdx >= 0 && st.rollPool[st.selectedPoolIdx] !== undefined;
      const costHtml = isPb ? `<span class="calm-abm-cost calm-num" title="Point Buy cost">${_getStatPointBuyCost(val)} pt</span>` : '';
      return `
        <div class="calm-abm-row${isPb ? ' is-pointbuy' : ''}">
          <div class="calm-abm-stat">
            <strong>${sm.code}</strong>
            <span>${sm.name}</span>
          </div>
          ${canAssign
            ? `<button type="button" class="calm-m-btn calm-m-btn-row-cta calm-abm-assign-btn" data-action="calm-abm:assign-stat" data-stat="${sm.key}">Assign (${st.rollPool[st.selectedPoolIdx]})</button>`
            : `<div class="calm-build-stepper">
                 <button type="button" class="calm-step-btn" data-action="calm-abm:delta" data-stat="${sm.key}" data-delta="-1" aria-label="Decrease ${sm.name}">−</button>
                 <input type="number" inputmode="numeric" min="${minV}" max="${maxV}" step="1" class="calm-step-val calm-step-input calm-num" value="${val}" data-change-action="calm-abm:set" data-stat="${sm.key}" aria-label="${sm.name} base score" />
                 <button type="button" class="calm-step-btn" data-action="calm-abm:delta" data-stat="${sm.key}" data-delta="1" aria-label="Increase ${sm.name}">+</button>
               </div>`
          }
          ${costHtml}
          <span class="calm-abm-mod calm-num">${modTxt}</span>
        </div>
      `;
    }).join('');

    root.UI.Calm.Modal.update(ABILITY_SCORES_ID, {
      badge: st.mode === 'pointbuy' ? `${st.budget} Pt Buy` : (st.mode === 'roll' ? '4d6 Drop Low' : 'Manual'),
      bodyHtml: `<div class="calm-modal-scroll">${modeBarHtml}<div class="calm-abm-grid">${rowsHtml}</div></div>`,
      footerLeftHtml: `<button type="button" class="calm-m-btn" data-action="calm-abm:reset">↺ Standard 10s</button>`
    });
  }

  function openAbilityScoresModal(initialMode = 'pointbuy') {
    if (!isCalmActive()) return false;
    const hb = _bridges.hud || null;
    const curScores = {};
    ['str', 'dex', 'con', 'int', 'wis', 'cha'].forEach(k => {
      curScores[k] = hb && hb.getRolledBaseAbility
        ? hb.getRolledBaseAbility(k)
        : (hb && hb.getBaseAbility ? hb.getBaseAbility(k) : 10);
    });
    const mode = ['pointbuy', 'roll', 'manual'].includes(initialMode) ? initialMode : 'pointbuy';
    _state.abilityModal = {
      mode,
      budget: 28,
      scores: curScores,
      rollPool: [],
      selectedPoolIdx: -1
    };

    const modeTrack = _renderSegTrack('calm-abm:mode', [
      { val: 'pointbuy', label: 'Point Buy' },
      { val: 'roll', label: '4d6 Roll' },
      { val: 'manual', label: 'Manual' }
    ], mode, 'mode');

    root.UI.Calm.Modal.open({
      id: ABILITY_SCORES_ID,
      size: 'md',
      icon: '⚡',
      title: 'Base Ability Scores',
      badge: 'D&D 3.5e',
      toolbarHtml: `<div class="calm-m-toolbar-filters">${modeTrack}</div>`,
      bodyHtml: '<div class="calm-modal-scroll"><div class="calm-m-empty">Loading…</div></div>',
      footerLeftHtml: '',
      footerRightHtml: `
        <button type="button" class="calm-m-btn" data-action="calm-modal:close" data-modal-id="${ABILITY_SCORES_ID}">Cancel</button>
        <button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-abm:apply">Apply Base Scores</button>
      `
    });
    _renderAbilityScoresBodyAndFooter();
    return true;
  }

  // ===========================================================================
  // 14. BUILD: PORTRAIT EDITOR (`sm` 460px — Interactive Pan & Zoom)
  // ===========================================================================
  function _parsePortraitPos(posStr) {
    const m = String(posStr || '50% 20%').match(/(-?\d+(?:\.\d+)?)%\s+(-?\d+(?:\.\d+)?)%/);
    return {
      x: m ? Math.max(0, Math.min(100, Number(m[1]))) : 50,
      y: m ? Math.max(0, Math.min(100, Number(m[2]))) : 20
    };
  }

  function _bindPortraitStageInteractions() {
    if (typeof document === 'undefined') return;
    const stage = document.getElementById('calm-port-stage');
    if (!stage || stage.dataset.bound === '1') return;
    const img = stage.querySelector('img');
    if (!img) return;
    stage.dataset.bound = '1';

    let dragging = false;
    let startClientX = 0;
    let startClientY = 0;
    let startPosX = 50;
    let startPosY = 20;
    let curX = 50;
    let curY = 20;
    let wheelTimer = null;

    const getCurScale = () => {
      const rng = document.getElementById('calm-port-zoom-range');
      return Math.max(1, Math.min(3, Number(rng ? rng.value : stage.dataset.scale) || 1));
    };

    const applyLive = (x, y, s) => {
      const pos = `${Math.round(x)}% ${Math.round(y)}%`;
      img.style.objectPosition = pos;
      img.style.transformOrigin = pos;
      img.style.transform = `scale(${s})`;
      stage.dataset.posX = String(Math.round(x));
      stage.dataset.posY = String(Math.round(y));
      stage.dataset.scale = String(s);
    };

    stage.addEventListener('pointerdown', (ev) => {
      if (ev.button !== undefined && ev.button !== 0) return;
      dragging = true;
      startClientX = ev.clientX;
      startClientY = ev.clientY;
      const p = _parsePortraitPos(img.style.objectPosition || '50% 20%');
      startPosX = p.x;
      startPosY = p.y;
      curX = startPosX;
      curY = startPosY;
      stage.classList.add('is-dragging');
      if (typeof stage.setPointerCapture === 'function') {
        try { stage.setPointerCapture(ev.pointerId); } catch (_) {}
      }
      ev.preventDefault();
    });

    stage.addEventListener('pointermove', (ev) => {
      if (!dragging) return;
      const rect = stage.getBoundingClientRect();
      const s = getCurScale();
      const factor = 100 / Math.max(80, Math.min(rect.width, rect.height) * s * 0.65);
      curX = Math.max(0, Math.min(100, startPosX - (ev.clientX - startClientX) * factor));
      curY = Math.max(0, Math.min(100, startPosY - (ev.clientY - startClientY) * factor));
      applyLive(curX, curY, s);
    });

    const endDrag = () => {
      if (!dragging) return;
      dragging = false;
      stage.classList.remove('is-dragging');
      const hb = _bridges.hud || null;
      if (hb && typeof hb.setPortraitTransform === 'function') {
        hb.setPortraitTransform(curX, curY, getCurScale());
      }
    };
    stage.addEventListener('pointerup', endDrag);
    stage.addEventListener('pointercancel', endDrag);

    stage.addEventListener('wheel', (ev) => {
      ev.preventDefault();
      const prev = getCurScale();
      const next = Math.max(1, Math.min(3, Math.round((prev + (ev.deltaY < 0 ? 0.1 : -0.1)) * 100) / 100));
      const rng = document.getElementById('calm-port-zoom-range');
      if (rng) rng.value = String(next);
      const lbl = document.getElementById('calm-port-zoom-val');
      if (lbl) lbl.textContent = `${Math.round(next * 100)}%`;
      const p = _parsePortraitPos(img.style.objectPosition || '50% 20%');
      applyLive(p.x, p.y, next);
      clearTimeout(wheelTimer);
      wheelTimer = setTimeout(() => {
        const hb = _bridges.hud || null;
        if (hb && typeof hb.setPortraitScale === 'function') hb.setPortraitScale(next);
      }, 140);
    }, { passive: false });
  }

  function _renderPortraitBodyAndFooter() {
    const hb = _bridges.hud || null;
    const pst = hb && hb.getPortraitState ? hb.getPortraitState() : { portrait: '', fit: 'cover', position: '50% 20%', scale: 1 };
    const hasImg = Boolean(pst.portrait);
    const scale = Math.max(1, Math.min(3, Number(pst.scale) || 1));
    const parsed = _parsePortraitPos(pst.position);
    const previewInner = hasImg
      ? `<img src="${_escAttr(pst.portrait)}" alt="Portrait Preview" style="object-fit:${_escAttr(pst.fit)};object-position:${_escAttr(pst.position)};transform:scale(${scale});transform-origin:${_escAttr(pst.position)};" />`
      : `<span class="calm-muted">No custom portrait set</span>`;

    const bodyHtml = `
      <div class="calm-modal-scroll">
        <div id="calm-port-stage" class="calm-port-preview${hasImg ? ' is-draggable' : ''}" data-pos-x="${_escAttr(parsed.x)}" data-pos-y="${_escAttr(parsed.y)}" data-scale="${_escAttr(scale)}">${previewInner}</div>
        ${hasImg ? `<div class="calm-port-hint">Drag image to pan freely · Scroll or slide to zoom</div>` : ''}
        <div class="calm-port-controls">
          <input type="file" id="calm-port-file-input" accept="image/*" hidden data-change-action="calm-port:upload-file" />
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="calm-m-btn calm-m-btn-row-cta" data-action="calm-port:trigger-upload">📁 Upload Image</button>
            ${hasImg ? `<button type="button" class="calm-m-btn" data-action="calm-port:reset">↺ Reset View</button>` : ''}
            ${hasImg ? `<button type="button" class="calm-m-btn calm-m-btn-danger" data-action="calm-port:remove">Remove</button>` : ''}
          </div>
          <label class="calm-build-field">
            <span>Or Image URL</span>
            <div style="display:flex;gap:6px;">
              <input type="url" id="calm-port-url-input" class="calm-build-input" placeholder="https://example.com/hero.jpg" value="${_escAttr(_state.portrait.urlInput || (hasImg && !pst.portrait.startsWith('data:') ? pst.portrait : ''))}" data-input-action="calm-port:url-input" />
              <button type="button" class="calm-m-btn" data-action="calm-port:apply-url">Set</button>
            </div>
          </label>
          ${hasImg ? `
          <div class="calm-port-zoom-row">
            <span class="calm-muted" style="font-size:11px;font-weight:700;">Zoom</span>
            <input type="range" id="calm-port-zoom-range" class="calm-port-slider" min="1" max="3" step="0.05" value="${_escAttr(scale)}" data-input-action="calm-port:zoom-live" data-change-action="calm-port:zoom-commit" aria-label="Portrait zoom" />
            <span id="calm-port-zoom-val" class="calm-num" style="min-width:40px;text-align:right;font-size:11.5px;font-weight:700;">${_escHtml(Math.round(scale * 100))}%</span>
          </div>` : ''}
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
            <div style="display:flex;gap:6px;">
              <button type="button" class="calm-m-btn${pst.fit === 'cover' ? ' is-active' : ''}" data-action="calm-port:fit" data-fit="cover">Cover</button>
              <button type="button" class="calm-m-btn${pst.fit === 'contain' ? ' is-active' : ''}" data-action="calm-port:fit" data-fit="contain">Contain</button>
            </div>
            <div style="display:flex;gap:6px;">
              <button type="button" class="calm-m-btn" data-action="calm-port:pos" data-x="50" data-y="15">Top</button>
              <button type="button" class="calm-m-btn" data-action="calm-port:pos" data-x="50" data-y="50">Center</button>
              <button type="button" class="calm-m-btn" data-action="calm-port:pos" data-x="50" data-y="85">Bottom</button>
            </div>
          </div>
        </div>
      </div>
    `;
    root.UI.Calm.Modal.update(PORTRAIT_ID, { bodyHtml });
    _bindPortraitStageInteractions();
  }

  function openPortraitModal() {
    if (!isCalmActive()) return false;
    _state.portrait = { urlInput: '' };
    root.UI.Calm.Modal.open({
      id: PORTRAIT_ID,
      size: 'sm',
      icon: '🖼️',
      title: 'Character Portrait',
      badge: 'Avatar',
      toolbarHtml: '',
      bodyHtml: '<div class="calm-modal-scroll">Loading…</div>',
      footerLeftHtml: '',
      footerRightHtml: `<button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-modal:close" data-modal-id="${PORTRAIT_ID}">Done</button>`
    });
    _renderPortraitBodyAndFooter();
    return true;
  }

  // ===========================================================================
  // 15. BUILD: UNIFIED TABLE & HOUSE RULES (`lg` 760px)
  // ===========================================================================
  function _renderTableRulesBodyAndFooter() {
    const hb = _bridges.hud || null;
    const r = hb && typeof hb.getTableRulesState === 'function' ? hb.getTableRulesState() : {
      hpMethod: 'avg',
      featMode: 'Standard 3.5e (1, 3, 6, 9, 12, 15, 18)',
      babSaveSystem: 'standard',
      mergeSkills: true,
      clMode: 'Class Level',
      casterType: 'spontaneous',
      ignoreAsf: true,
      noCritConfirm: true,
      maneuverCrit: false,
      critCapMin: 15,
      keenImpCritStacking: 'stack_diminishing',
      precisionDamageRule: 'once_per_turn'
    };

    const bodyHtml = `
      <div class="calm-modal-scroll">
        <div class="calm-rules-grid">
          <section class="calm-rules-card">
            <div class="calm-rules-card-head">
              <span>📈 Progression &amp; Hit Points</span>
            </div>
            <div class="calm-rules-body">
              <label class="calm-build-field">
                <span>HP Gain on Level Up</span>
                <select class="calm-build-select" data-change-action="calm-rules:set" data-ns="settings" data-key="hpMethod">
                  <option value="avg"${r.hpMethod === 'avg' ? ' selected' : ''}>Average (Half HD + 1 · Standard)</option>
                  <option value="max"${r.hpMethod === 'max' ? ' selected' : ''}>Max Hit Die Every Level</option>
                  <option value="roll"${r.hpMethod === 'roll' ? ' selected' : ''}>Roll Hit Die (RAW 3.5e)</option>
                </select>
              </label>
              <label class="calm-build-field">
                <span>Feat Cadence</span>
                <select class="calm-build-select" data-change-action="calm-rules:set" data-ns="settings" data-key="featMode">
                  <option value="Standard 3.5e (1, 3, 6, 9, 12, 15, 18)"${r.featMode === 'Standard 3.5e (1, 3, 6, 9, 12, 15, 18)' ? ' selected' : ''}>Standard 3.5e (1, 3, 6, 9, 12, 15, 18)</option>
                  <option value="Every 2 Levels (1, 3, 5, 7, 9, 11, 13, 15, 17, 19)"${String(r.featMode).startsWith('Every 2') ? ' selected' : ''}>Every 2 Levels (1, 3, 5, 7, 9, 11, 13, 15, 17, 19)</option>
                  <option value="Every 4 Levels (1, 4, 8, 12, 16, 20)"${String(r.featMode).startsWith('Every 4') ? ' selected' : ''}>Every 4 Levels (1, 4, 8, 12, 16, 20)</option>
                  <option value="All Free / Custom"${String(r.featMode).startsWith('All Free') ? ' selected' : ''}>All Free / Custom (Every Level)</option>
                </select>
              </label>
              <label class="calm-build-field">
                <span>BAB &amp; Base Saves</span>
                <select class="calm-build-select" data-change-action="calm-rules:set" data-ns="settings" data-key="babSaveSystem">
                  <option value="standard"${r.babSaveSystem === 'standard' ? ' selected' : ''}>Standard Core 3.5e (RAW)</option>
                  <option value="fractional"${r.babSaveSystem === 'fractional' ? ' selected' : ''}>Fractional (Unearthed Arcana)</option>
                </select>
              </label>
            </div>
          </section>

          <section class="calm-rules-card">
            <div class="calm-rules-card-head">
              <span>🎯 Skills System</span>
            </div>
            <div class="calm-rules-body">
              <div class="calm-build-field">
                <span>Skill Consolidation Mode</span>
                <div class="calm-seg-track">
                  <button type="button" class="calm-seg-btn${r.mergeSkills ? ' active' : ''}" data-action="calm-rules:skill-mode" data-merged="1">Consolidated</button>
                  <button type="button" class="calm-seg-btn${!r.mergeSkills ? ' active' : ''}" data-action="calm-rules:skill-mode" data-merged="0">RAW 46 Skills</button>
                </div>
              </div>
              <p class="calm-muted" style="font-size:11px;line-height:1.4;margin:0;">Consolidates Athletics, Perception, Stealth, Acrobatics, Social, Lore &amp; Trickery while preserving RAW skill ranks.</p>
              <button type="button" class="calm-m-btn" data-action="calm-rules:open-skill-groups">🔗 Configure Skill Groups…</button>
            </div>
          </section>

          <section class="calm-rules-card">
            <div class="calm-rules-card-head">
              <span>🔮 Casting &amp; Arcana</span>
            </div>
            <div class="calm-rules-body">
              <label class="calm-build-field">
                <span>Caster Level Mode</span>
                <select class="calm-build-select" data-change-action="calm-rules:set" data-ns="settings" data-key="clMode">
                  <option value="Class Level"${r.clMode === 'Class Level' ? ' selected' : ''}>Class Level (Strict RAW Class Level)</option>
                  <option value="Character Level (Homebrew)"${(r.clMode === 'Character Level (Homebrew)' || r.clMode === 'Character Level (DM Boon)') ? ' selected' : ''}>Character Level (DM Boon: CL = Character Level)</option>
                  <option value="Warlock Boon (Invocations & Eldritch Blast)"${String(r.clMode).startsWith('Warlock Boon') ? ' selected' : ''}>Warlock Boon (CL = Character Level + Invocations)</option>
                  <option value="Custom"${r.clMode === 'Custom' ? ' selected' : ''}>Custom (Manual)</option>
                </select>
              </label>
              <label class="calm-build-field">
                <span>Primary Caster Type</span>
                <select class="calm-build-select" data-change-action="calm-rules:set" data-ns="settings" data-key="casterType">
                  <option value="spontaneous"${r.casterType === 'spontaneous' ? ' selected' : ''}>🔮 Spontaneous Arcane (Sorcerer, Bard)</option>
                  <option value="prepared"${r.casterType === 'prepared' ? ' selected' : ''}>📖 Prepared Arcane (Wizard, Wu Jen)</option>
                  <option value="divine"${r.casterType === 'divine' ? ' selected' : ''}>✨ Divine Prayer (Cleric, Druid, Paladin)</option>
                  <option value="martial"${r.casterType === 'martial' ? ' selected' : ''}>⚔️ Martial Maneuvers (Tome of Battle / IL)</option>
                  <option value="warlock"${r.casterType === 'warlock' ? ' selected' : ''}>👁️ Warlock (Invocations &amp; Eldritch Blast)</option>
                </select>
              </label>
              <label class="calm-rules-check">
                <input type="checkbox" ${r.ignoreAsf ? 'checked' : ''} data-change-action="calm-rules:set" data-ns="settings" data-key="ignoreAsf" />
                <span>Ignore Arcane Spell Failure (ASF)</span>
              </label>
            </div>
          </section>

          <section class="calm-rules-card">
            <div class="calm-rules-card-head">
              <span>⚔️ Combat &amp; Critical Hits</span>
            </div>
            <div class="calm-rules-body">
              <label class="calm-rules-check">
                <input type="checkbox" ${r.noCritConfirm ? 'checked' : ''} data-change-action="calm-rules:set" data-ns="houseRules" data-key="noCritConfirm" />
                <span>Auto-Confirm Critical Hits (Skip Confirm Roll)</span>
              </label>
              <label class="calm-rules-check">
                <input type="checkbox" ${r.maneuverCrit ? 'checked' : ''} data-change-action="calm-rules:set" data-ns="houseRules" data-key="maneuverCrit" />
                <span>Allow Martial Maneuver Bonus Dice to Crit</span>
              </label>
              <label class="calm-build-field">
                <span>Critical Threat Range Cap</span>
                <select class="calm-build-select" data-change-action="calm-rules:set" data-ns="houseRules" data-key="critCapMin">
                  <option value="15"${Number(r.critCapMin) === 15 ? ' selected' : ''}>Max 15-20 (DM Cap)</option>
                  <option value="16"${Number(r.critCapMin) === 16 ? ' selected' : ''}>Max 16-20</option>
                  <option value="17"${Number(r.critCapMin) === 17 ? ' selected' : ''}>Max 17-20</option>
                  <option value="18"${Number(r.critCapMin) === 18 ? ' selected' : ''}>Max 18-20</option>
                  <option value="12"${Number(r.critCapMin) === 12 ? ' selected' : ''}>Max 12-20 (Expanded)</option>
                  <option value="1"${Number(r.critCapMin) === 1 ? ' selected' : ''}>Uncapped (No Limit)</option>
                </select>
              </label>
              <label class="calm-build-field">
                <span>Keen &amp; Improved Critical Stacking</span>
                <select class="calm-build-select" data-change-action="calm-rules:set" data-ns="houseRules" data-key="keenImpCritStacking">
                  <option value="stack_diminishing"${r.keenImpCritStacking === 'stack_diminishing' ? ' selected' : ''}>House Rule: Stacks (+1 Threat Range)</option>
                  <option value="none"${r.keenImpCritStacking === 'none' ? ' selected' : ''}>RAW Core 3.5e: Does Not Stack</option>
                  <option value="full"${r.keenImpCritStacking === 'full' ? ' selected' : ''}>3.0e Legacy: Full Stacking (3×)</option>
                </select>
              </label>
              <label class="calm-build-field">
                <span>Precision Damage Rule</span>
                <select class="calm-build-select" data-change-action="calm-rules:set" data-ns="houseRules" data-key="precisionDamageRule">
                  <option value="once_per_turn"${r.precisionDamageRule === 'once_per_turn' ? ' selected' : ''}>First Hit per Round (Tactical Limit)</option>
                  <option value="every_hit"${r.precisionDamageRule === 'every_hit' ? ' selected' : ''}>Every Qualifying Hit (Standard RAW 3.5e)</option>
                </select>
              </label>
            </div>
          </section>
        </div>
      </div>
    `;

    root.UI.Calm.Modal.update(TABLE_RULES_ID, {
      bodyHtml,
      footerLeftHtml: `<span class="calm-m-foot-count">Changes apply immediately across Build, Play, Prep &amp; Level Up</span>`
    });
  }

  function openTableRulesModal() {
    if (!isCalmActive()) return false;
    root.UI.Calm.Modal.open({
      id: TABLE_RULES_ID,
      size: 'lg',
      icon: '⚖️',
      title: 'Table & House Rules',
      badge: 'D&D 3.5e',
      toolbarHtml: '',
      bodyHtml: '<div class="calm-modal-scroll">Loading…</div>',
      footerLeftHtml: '',
      footerRightHtml: `<button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-modal:close" data-modal-id="${TABLE_RULES_ID}">Done</button>`
    });
    _renderTableRulesBodyAndFooter();
    return true;
  }

  // ===========================================================================
  // 16. SHELL: NATIVE CALM SETTINGS (`lg` 760px)
  // ===========================================================================
  function _buildSplatbooksGridData(splatbooks, query) {
    const q = String(query || '').toLowerCase().trim();
    const list = Array.isArray(splatbooks) ? splatbooks : [];
    const books = list.filter(b => {
      if (!q) return true;
      return `${b.code || ''} ${b.name || ''} ${b.cat || ''} ${b.note || ''}`.toLowerCase().includes(q);
    });
    const html = books.map(b => `
        <div class="calm-set-book-card">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
            <span class="calm-num" style="font-weight:800;color:var(--spark-amber);">${_escHtml(b.code || '')}</span>
            <span class="calm-m-pill">${_escHtml(b.cat || '')}</span>
          </div>
          <strong style="font-size:11.5px;">${_escHtml(b.name || '')}</strong>
          <span class="calm-muted" style="font-size:10.5px;">${_escHtml(b.note || '')}</span>
        </div>
      `).join('') || '<span class="calm-muted">No matching books.</span>';
    return { count: books.length, html };
  }

  function _renderSettingsBodyAndFooter() {
    const hb = _bridges.hud || null;
    const st = _state.settings;
    const ss = hb && typeof hb.getSettingsState === 'function' ? hb.getSettingsState() : {
      apiKey: '', apiState: 'idle', apiModel: '', campaignName: '', errorLog: [], sourcesCatalog: [], splatbooks: []
    };

    let bodyInner = '';
    if (st.tab === 'appearance') {
      const curTheme = root.Sheet && root.Sheet.theme ? root.Sheet.theme.get() : 'slate';
      const isCalm = root.Sheet && root.Sheet.shell ? root.Sheet.shell.isCalm() : true;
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

      bodyInner = `
        <div class="calm-set-stack">
          <section class="calm-set-card">
            <div class="calm-set-card-head">
              <div>
                <strong>🎨 Sheet Theme &amp; Layout Shell</strong>
                <span>Switch palette or toggle between Calm Desktop and Classic Sheet.</span>
              </div>
              <button type="button" class="calm-set-pill ${isCalm ? 'active' : ''}" data-action="calm:toggle-shell">${isCalm ? '✨ Calm Shell (Active)' : 'Switch to Calm Shell'}</button>
            </div>
            <div class="calm-set-pills">
              ${themes.map(t => `<button type="button" class="calm-set-pill ${curTheme === t.id ? 'active' : ''}" data-action="calm:set-theme" data-theme="${_escAttr(t.id)}">${_escHtml(t.label)}</button>`).join('')}
            </div>
          </section>

          <section class="calm-set-card">
            <div class="calm-set-card-head">
              <div>
                <strong>✨ 3D Dice Tray Animation</strong>
                <span>Controls roll speed or disables 3D animation for instant results.</span>
              </div>
            </div>
            <div class="calm-set-pills calm-set-pills-4">
              ${speedOpts.map(s => `<button type="button" class="calm-set-pill ${activeSpeed === s.val ? 'active' : ''}" data-action="calm:set-dice-speed" data-speed="${_escAttr(s.val)}">${_escHtml(s.label)}</button>`).join('')}
            </div>
          </section>

          <section class="calm-set-card">
            <div class="calm-set-card-head">
              <div>
                <strong>⚖️ Table &amp; House Rules</strong>
                <span>HP gain policy, Feat cadence, Fractional BAB/Saves, Skill Consolidation, Casting &amp; Crit rules.</span>
              </div>
              <button type="button" class="calm-m-btn calm-m-btn-row-cta" data-action="calm-set:open-rules">⚖️ Open Table Rules →</button>
            </div>
          </section>
        </div>
      `;
    } else if (st.tab === 'ai') {
      const keyVal = st.apiInput !== '' ? st.apiInput : (ss.apiKey || '');
      const statusBadge = ss.apiState === 'connected'
        ? `<span class="calm-m-pill is-accent">🟢 Connected${ss.apiModel ? ` · ${_escHtml(ss.apiModel)}` : ''}</span>`
        : (ss.apiState === 'error'
          ? `<span class="calm-m-pill is-warn">🔴 Connection Error / Invalid Key</span>`
          : (ss.apiState === 'checking'
            ? `<span class="calm-m-pill">🔄 Checking Connection…</span>`
            : `<span class="calm-m-pill">${keyVal ? '🟡 Saved (Not Tested)' : '🟡 No API Key Set'}</span>`));

      bodyInner = `
        <div class="calm-set-stack">
          <section class="calm-set-card">
            <div class="calm-set-card-head">
              <div>
                <strong>✨ Google Gemini API Key</strong>
                <span>Powers Rule Master, Chronicler, and AI Compendium / Rule Crafter.</span>
              </div>
              ${statusBadge}
            </div>
            <div class="calm-set-api-row">
              <input type="password" id="calm-set-api-input" class="calm-build-input" placeholder="AIzaSy…" value="${_escAttr(keyVal)}" data-input-action="calm-set:api-input" />
              <button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-set:api-save">Save &amp; Verify</button>
              <button type="button" class="calm-m-btn" data-action="calm-set:api-verify">Test</button>
              <button type="button" class="calm-m-btn calm-m-btn-danger" data-action="calm-set:api-clear">Clear</button>
            </div>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:8px;flex-wrap:wrap;">
              <span class="calm-muted" style="font-size:11px;">Stored locally in your browser (never committed).</span>
              <button type="button" class="calm-m-btn" data-action="calm-set:api-diag">🩺 Run AI Diagnostics</button>
            </div>
          </section>

          <section class="calm-set-card">
            <div class="calm-set-card-head">
              <div>
                <strong>🌐 Campaign Link &amp; Cloud Sync</strong>
                <span>${ss.campaignName ? `Linked to campaign: ${_escHtml(ss.campaignName)}` : 'Active character syncs via the top bar Hub &amp; Save controls.'}</span>
              </div>
            </div>
          </section>
        </div>
      `;
    } else if (st.tab === 'backup') {
      bodyInner = `
        <div class="calm-set-stack">
          <section class="calm-set-card">
            <div class="calm-set-card-head">
              <div>
                <strong>💾 Export JSON Backups</strong>
                <span>Download portable V3 snapshots for offline archival or sharing.</span>
              </div>
            </div>
            <div class="calm-set-backup-grid">
              <button type="button" class="calm-m-btn calm-m-btn-row-cta" data-action="calm-set:export-full">📦 Full Bundle (.json)</button>
              <button type="button" class="calm-m-btn" data-action="calm-set:export-char">🧙 Character Only (.json)</button>
              <button type="button" class="calm-m-btn" data-action="calm-set:export-db">📚 Custom DB (.json)</button>
            </div>
          </section>

          <section class="calm-set-card">
            <div class="calm-set-card-head">
              <div>
                <strong>📥 Restore / Import JSON</strong>
                <span>Import a character sheet, full backup bundle, or campaign pack JSON.</span>
              </div>
              <div>
                <input type="file" id="calm-set-import-file" accept=".json,application/json" hidden data-change-action="calm-set:import-file" />
                <button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-set:import-trigger">📁 Choose JSON File…</button>
              </div>
            </div>
          </section>
        </div>
      `;
    } else {
      const q = String(st.sourcesQuery || '').toLowerCase().trim();
      const sourcesHtml = (ss.sourcesCatalog || []).map(src => {
        const isExt = src.url && String(src.url).startsWith('http');
        return `
          <div class="calm-set-book-card">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
              <strong>${_escHtml(src.priority)}. ${_escHtml(src.name)}</strong>
              <span class="calm-m-pill is-accent">${_escHtml(src.status || 'Active')}</span>
            </div>
            <span class="calm-muted" style="font-size:11px;">${_escHtml(src.scope || '')}</span>
            <div style="display:flex;align-items:center;justify-content:space-between;font-size:10.5px;margin-top:4px;">
              <span class="calm-num calm-muted">${_escHtml(src.type || '')}</span>
              ${isExt ? `<a href="${_escAttr(src.url)}" target="_blank" rel="noopener" style="color:var(--calm-accent);">Open ↗</a>` : `<span style="color:var(--calm-emerald);">⚡ Built-In</span>`}
            </div>
          </div>
        `;
      }).join('');

      const booksData = _buildSplatbooksGridData(ss.splatbooks, st.sourcesQuery);

      const errs = ss.errorLog || [];
      const errHtml = errs.length > 0
        ? `<div class="calm-set-error-list" data-error-log-list="1">${errs.map(e => `<div class="calm-set-error-item"><strong>${_escHtml(e.context || e.source || 'Error')}</strong><span>${_escHtml(e.message || String(e))}</span></div>`).join('')}</div>`
        : `<div class="calm-muted" data-error-log-list="1" style="font-size:11.5px;">No errors recorded.</div>`;

      bodyInner = `
        <div class="calm-set-stack">
          <section class="calm-set-card">
            <div class="calm-set-card-head">
              <div><strong>📚 Active Rule Sources</strong><span>Core 3.5e SRD &amp; indexed compendium packs.</span></div>
            </div>
            <div class="calm-set-sources-grid">${sourcesHtml || '<span class="calm-muted">Sources catalog loading…</span>'}</div>
          </section>

          <section class="calm-set-card">
            <div class="calm-set-card-head">
              <div><strong>📖 Splatbooks Reference (<span id="calm-set-books-count">${booksData.count}</span>)</strong></div>
              <input type="search" class="calm-search-input" style="max-width:220px;height:28px;" placeholder="Filter books…" value="${_escAttr(st.sourcesQuery || '')}" data-input-action="calm-set:sources-search" />
            </div>
            <div id="calm-set-books-grid" class="calm-set-sources-grid">${booksData.html}</div>
          </section>

          <section id="calm-error-log-section" class="calm-set-card">
            <div class="calm-set-card-head">
              <div><strong>🩺 Session Error Log (${errs.length})</strong></div>
              ${errs.length > 0 ? `<button type="button" class="calm-m-btn" data-action="calm-set:clear-errors" data-error-log-clear="1">Clear Log</button>` : ''}
            </div>
            ${errHtml}
          </section>
        </div>
      `;
    }

    root.UI.Calm.Modal.update(SETTINGS_ID, {
      bodyHtml: `<div class="calm-modal-scroll">${bodyInner}</div>`,
      footerLeftHtml: `<button type="button" class="calm-m-btn" data-action="calm-set:legacy">Legacy Settings View</button>`
    });
  }

  function refreshSettingsModal() {
    if (isOpen(SETTINGS_ID)) _renderSettingsBodyAndFooter();
  }

  function openSettingsModal(initialTab = 'appearance') {
    if (!isCalmActive()) return false;
    const validTabs = ['appearance', 'ai', 'backup', 'sources'];
    const tab = validTabs.includes(initialTab) ? initialTab : 'appearance';
    _state.settings = { tab, apiInput: '', sourcesQuery: '' };

    const tabTrack = _renderSegTrack('calm-set:tab', [
      { val: 'appearance', label: '🎨 Appearance & Dice' },
      { val: 'ai', label: '✨ Gemini AI' },
      { val: 'backup', label: '💾 Backup & JSON' },
      { val: 'sources', label: '📚 Sources & Logs' }
    ], tab, 'tab');

    root.UI.Calm.Modal.open({
      id: SETTINGS_ID,
      size: 'lg',
      icon: '⚙️',
      title: 'Sheet Settings',
      badge: 'Calm Sheet',
      toolbarHtml: `<div class="calm-m-toolbar-filters">${tabTrack}</div>`,
      bodyHtml: '<div class="calm-modal-scroll">Loading…</div>',
      footerLeftHtml: '',
      footerRightHtml: `<button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-modal:close" data-modal-id="${SETTINGS_ID}">Done</button>`
    });
    _renderSettingsBodyAndFooter();
    return true;
  }

  // ===========================================================================
  // 14. SPELL SLOTS & DM BONUS MANAGER (`md` 560px)
  // ===========================================================================
  function _renderSpellSlotsModalBody() {
    const doc = _getDoc();
    const cb = _bridges.combat || null;
    if (!doc || !cb || typeof cb.getAvailableSpellSlotSources !== 'function') return;

    const sources = cb.getAvailableSpellSlotSources() || [];
    if (!sources.length) return;
    let activeKey = _state.slots.sourceKey || cb.getCurrentModalSlotSource?.() || 'spontaneous';
    let activeSrc = sources.find(s => s && s.key === activeKey) || sources[0];
    _state.slots.sourceKey = activeSrc.key;

    const toolbarHtml = sources.length > 1
      ? `<div class="calm-m-toolbar-filters">${_renderSegTrack('calm-slots:source', sources.map(s => ({ val: s.key, label: `${s.icon || '✨'} ${s.shortLabel || s.label}` })), activeSrc.key, 'source')}</div>`
      : '';

    let bodyInner = '';
    if (activeSrc.key === 'martial') {
      const initInfo = typeof cb.getInitiatorInfo === 'function' ? cb.getInitiatorInfo() : { adeptClass: 'Martial Adept', il: 0, maxReadied: 3, maxKnownManeuvers: 3, maxKnownStances: 1 };
      const tob = doc.tomeOfBattle || {};
      const readied = Array.isArray(tob.readiedManeuvers) ? tob.readiedManeuvers : [];
      const maneuvers = Array.isArray(tob.maneuversKnown) ? tob.maneuversKnown : [];
      const stances = Array.isArray(tob.stancesKnown) ? tob.stancesKnown : [];
      const maxReadied = initInfo.maxReadied || 3;
      bodyInner = `
        <div class="calm-slots-stack">
          <div class="calm-slot-mgr-row">
            <div class="calm-slot-mgr-info">
              <strong>Readied Maneuver Capacity</strong>
              <span class="calm-muted calm-num">${_escHtml(initInfo.adeptClass || 'Martial Adept')} · IL ${_escHtml(initInfo.il || 0)}${initInfo.dmReadiedBonus ? ` · +${_escHtml(initInfo.dmReadiedBonus)} DM` : ''}</span>
            </div>
            <div class="calm-slot-mgr-grp calm-num">
              <button type="button" class="calm-m-btn" data-action="combat:modify-martial-readied-quota" data-delta="-1">−1</button>
              <span class="calm-slot-mgr-val">${_escHtml(readied.length)} / ${_escHtml(maxReadied)}</span>
              <button type="button" class="calm-m-btn" data-action="combat:modify-martial-readied-quota" data-delta="1">+1 DM</button>
            </div>
          </div>
          <div class="calm-slot-mgr-row">
            <div class="calm-slot-mgr-info">
              <strong>Maneuvers Known Quota</strong>
              <span class="calm-muted calm-num">${initInfo.dmKnownBonus ? `+${_escHtml(initInfo.dmKnownBonus)} DM` : 'Standard'}</span>
            </div>
            <div class="calm-slot-mgr-grp calm-num">
              <button type="button" class="calm-m-btn" data-action="combat:modify-martial-known-quota" data-type="maneuver" data-delta="-1">−1</button>
              <span class="calm-slot-mgr-val">${_escHtml(maneuvers.length)} / ${_escHtml(initInfo.maxKnownManeuvers || 0)}</span>
              <button type="button" class="calm-m-btn" data-action="combat:modify-martial-known-quota" data-type="maneuver" data-delta="1">+1 DM</button>
            </div>
          </div>
          <div class="calm-slot-mgr-row">
            <div class="calm-slot-mgr-info">
              <strong>Stances Known Quota</strong>
              <span class="calm-muted calm-num">${initInfo.dmStanceBonus ? `+${_escHtml(initInfo.dmStanceBonus)} DM` : 'Standard'}</span>
            </div>
            <div class="calm-slot-mgr-grp calm-num">
              <button type="button" class="calm-m-btn" data-action="combat:modify-martial-known-quota" data-type="stance" data-delta="-1">−1</button>
              <span class="calm-slot-mgr-val">${_escHtml(stances.length)} / ${_escHtml(initInfo.maxKnownStances || 0)}</span>
              <button type="button" class="calm-m-btn" data-action="combat:modify-martial-known-quota" data-type="stance" data-delta="1">+1 DM</button>
            </div>
          </div>
          <div style="display:flex;justify-content:flex-end;padding-top:4px;">
            <button type="button" class="calm-m-btn" data-action="combat:recover-all-maneuvers-modal">🔄 Recover All Maneuvers</button>
          </div>
        </div>
      `;
    } else {
      const slots = Array.isArray(activeSrc.slots) ? activeSrc.slots : [];
      const rows = [];
      for (let lvl = 0; lvl <= 11; lvl++) {
        const s = slots.find(item => item && Number(item.level) === lvl);
        const daily = s ? (Number(s.daily) || 0) : 0;
        const used = s ? (Number(s.used) || 0) : 0;
        const rem = Math.max(0, daily - used);
        const dmBonus = s ? (Number(s.dmBonus) || 0) : 0;
        const lvlName = lvl === 0 ? 'Level 0 (Cantrips / Orisons)' : (lvl >= 10 ? `Level ${lvl} (Epic)` : `Level ${lvl}`);

        if (daily > 0) {
          let quotaHtml = '';
          if (activeSrc.key === 'spontaneous' && typeof cb.getSpellsKnownQuota === 'function') {
            const curKnown = (doc.spellcasting?.knownSpells || []).filter(sp => Number(sp?.level) === lvl).length;
            const quota = s.known !== undefined ? s.known : cb.getSpellsKnownQuota(lvl);
            quotaHtml = `
              <div class="calm-slot-mgr-grp calm-num">
                <span class="calm-slot-mgr-lbl">Known</span>
                <button type="button" class="calm-m-btn" data-action="combat:modify-spells-known-quota" data-level="${lvl}" data-delta="-1">−1</button>
                <span class="calm-slot-mgr-val">${_escHtml(curKnown)} / ${_escHtml(quota)}</span>
                <button type="button" class="calm-m-btn" data-action="combat:modify-spells-known-quota" data-level="${lvl}" data-delta="1">+1</button>
              </div>
            `;
          }
          rows.push(`
            <div class="calm-slot-mgr-row">
              <div class="calm-slot-mgr-info">
                <strong>${_escHtml(lvlName)}</strong>
                <span class="calm-muted calm-num">${_escHtml(activeSrc.shortLabel || activeSrc.label)}${dmBonus > 0 ? ` · +${_escHtml(dmBonus)} DM Bonus` : ''}</span>
              </div>
              <div class="calm-slot-mgr-controls">
                <div class="calm-slot-mgr-grp calm-num">
                  <span class="calm-slot-mgr-lbl">Slots</span>
                  <button type="button" class="calm-m-btn" data-action="combat:modify-spell-slot-used" data-level="${lvl}" data-delta="1" data-source-key="${_escAttr(activeSrc.key)}" title="Spend 1 Slot">−1</button>
                  <span class="calm-slot-mgr-val">${_escHtml(rem)} / ${_escHtml(daily)}</span>
                  <button type="button" class="calm-m-btn" data-action="combat:modify-spell-slot-used" data-level="${lvl}" data-delta="-1" data-source-key="${_escAttr(activeSrc.key)}" title="Restore 1 Slot (+1 DM Slot if full)">+1</button>
                  <button type="button" class="calm-m-btn" data-action="combat:modify-spell-slot-daily" data-level="${lvl}" data-delta="1" data-source-key="${_escAttr(activeSrc.key)}" title="Grant +1 DM Bonus Slot">+1 DM</button>
                  ${dmBonus > 0 ? `<button type="button" class="calm-m-btn" data-action="combat:revoke-spell-slot-level" data-level="${lvl}" data-source-key="${_escAttr(activeSrc.key)}" title="Remove DM Bonus Slots">🗑️</button>` : ''}
                </div>
                ${quotaHtml}
              </div>
            </div>
          `);
        } else {
          rows.push(`
            <div class="calm-slot-mgr-row is-locked">
              <div class="calm-slot-mgr-info">
                <strong>${_escHtml(lvlName)}</strong>
                <span class="calm-muted calm-num">0 / 0 (Locked)</span>
              </div>
              <div class="calm-slot-mgr-controls">
                <button type="button" class="calm-m-btn" data-action="combat:modify-spell-slot-daily" data-level="${lvl}" data-delta="1" data-source-key="${_escAttr(activeSrc.key)}">+ Unlock DM Slot</button>
              </div>
            </div>
          `);
        }
      }
      bodyInner = `<div class="calm-slots-stack">${rows.join('')}</div>`;
    }

    root.UI.Calm.Modal.update(SLOTS_ID, {
      toolbarHtml,
      bodyHtml: `<div class="calm-modal-scroll">${bodyInner}</div>`
    });
  }

  function refreshSpellSlotsModal() {
    if (isOpen(SLOTS_ID)) _renderSpellSlotsModalBody();
  }

  function openSpellSlotsModal(focusLvl, sourceKey) {
    if (!isCalmActive()) return false;
    _state.slots = {
      sourceKey: sourceKey || _state.slots.sourceKey || 'spontaneous',
      focusLvl
    };
    root.UI.Calm.Modal.open({
      id: SLOTS_ID,
      size: 'md',
      icon: '✨',
      title: 'Spell Slots & DM Bonuses',
      badge: 'Calm Prep',
      toolbarHtml: '',
      bodyHtml: '<div class="calm-modal-scroll">Loading…</div>',
      footerLeftHtml: '',
      footerRightHtml: `<button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-modal:close" data-modal-id="${SLOTS_ID}">Done</button>`
    });
    _renderSpellSlotsModalBody();
    return true;
  }

  // ===========================================================================
  // DELEGATED ACTIONS REGISTRATION
  // ===========================================================================
  function _registerActions() {
    if (!root.Actions || typeof root.Actions.register !== 'function') return;
    if (root.Actions.has('calm-learn:search')) return;

    // 1. Learn Modal actions
    root.Actions.register('calm-learn:search', (el) => {
      _state.learn.query = el ? el.value : '';
      _renderLearnModalBodyAndFooter();
    });
    root.Actions.register('calm-learn:keydown', (el, data, ev) => {
      if (ev && ev.key === 'Enter') {
        ev.preventDefault();
        root.Actions.invoke('calm-learn:ai');
      }
    });
    root.Actions.register('calm-learn:source', (el) => {
      _state.learn.sourceFilter = el ? el.value : 'auto';
      _renderLearnModalBodyAndFooter();
    });
    root.Actions.register('calm-learn:level', (el, data) => {
      const next = data?.level ?? 'all';
      _state.learn.levelFilter = String(next);
      const wrap = el ? el.closest('.calm-seg-track') : null;
      if (wrap) {
        wrap.querySelectorAll('.calm-seg-btn').forEach(btn => {
          const act = btn.getAttribute('data-level') === String(next);
          btn.classList.toggle('active', act);
          btn.classList.toggle('is-active', act);
        });
      }
      _renderLearnModalBodyAndFooter();
    });
    root.Actions.register('calm-learn:toggle-mm', (el, data) => {
      const b = _getSpellsBridge();
      const doc = _getDoc();
      const featId = String(data?.featId || '').trim();
      if (!b || !featId) return;
      const cur = b.getMetamagic().slice();
      const idx = cur.findIndex(m => m && m.featId === featId);
      if (idx >= 0) {
        cur.splice(idx, 1);
      } else {
        const owned = (root.RuleEngine?.getOwnedMetamagicFeats ? root.RuleEngine.getOwnedMetamagicFeats(doc) : []) || [];
        const def = owned.find(f => f && f.featId === featId);
        if (def) {
          const entry = { featId: def.featId, name: def.name };
          if (def.variableSlot || def.isHeighten) entry.heightenDelta = 1;
          cur.push(entry);
        }
      }
      b.setMetamagic(cur);
      if (el) {
        const on = cur.some(m => m && m.featId === featId);
        el.classList.toggle('active', on);
        el.classList.toggle('is-active', on);
      }
      _renderLearnModalBodyAndFooter();
    });
    root.Actions.register('calm-learn:toggle-expand', (el, data, ev) => {
      if (ev && ev.target && ev.target.closest && ev.target.closest('.calm-m-row-cta')) return;
      const key = String(data?.entryId || '');
      _state.learn.expandedKey = (_state.learn.expandedKey === key) ? '' : key;
      _renderLearnModalBodyAndFooter();
    });
    root.Actions.register('calm-learn:add', (el, data, ev) => {
      if (ev) ev.stopPropagation();
      const b = _getSpellsBridge();
      if (!b || !data?.name) return;
      b.addPickerItem(data.name, b.getMetamagic());
      _renderLearnModalBodyAndFooter();
    });
    root.Actions.register('calm-learn:ai', () => {
      const b = _getSpellsBridge();
      if (!b || typeof b.triggerAiSearch !== 'function') return;
      b.triggerAiSearch(String(_state.learn.query || '').trim());
    });

    // 2. Add Item Modal actions
    root.Actions.register('calm-item:search', (el) => {
      _state.addItem.query = el ? el.value : '';
      _state.addItem.aiStatus = null;
      _state.addItem.aiEntries = null;
      _state.addItem.aiError = '';
      if (_itemSearchTimer) clearTimeout(_itemSearchTimer);
      _itemSearchTimer = setTimeout(() => _renderAddItemBodyAndFooter(), 100);
    });
    root.Actions.register('calm-item:keydown', (el, data, ev) => {
      if (ev && ev.key === 'Enter') {
        ev.preventDefault();
        root.Actions.invoke('calm-item:ai');
      }
    });
    root.Actions.register('calm-item:cat', (el, data) => {
      _state.addItem.catFilter = data?.category || 'all';
      _state.addItem.aiStatus = null;
      _state.addItem.aiEntries = null;
      _renderAddItemBodyAndFooter();
    });
    root.Actions.register('calm-item:toggle-expand', (el, data, ev) => {
      if (ev && ev.target && ev.target.closest && ev.target.closest('.calm-m-row-cta')) return;
      const key = String(data?.entryId || '');
      _state.addItem.expandedKey = (_state.addItem.expandedKey === key) ? '' : key;
      _renderAddItemBodyAndFooter();
    });
    root.Actions.register('calm-item:add', (el, data, ev) => {
      if (ev) ev.stopPropagation();
      const b = _getInvBridge();
      if (!b) return;
      b.addPoolSpotlightItem(Number(data?.index) || 0);
      _renderAddItemBodyAndFooter();
    });
    root.Actions.register('calm-item:add-ai', (el, data, ev) => {
      if (ev) ev.stopPropagation();
      const b = _getInvBridge();
      if (!b) return;
      b.addAiPoolItem(Number(data?.index) || 0);
      _renderAddItemBodyAndFooter();
    });
    root.Actions.register('calm-item:forge', (el, data, ev) => {
      if (ev) ev.stopPropagation();
      const b = _getInvBridge();
      if (!b) return;
      b.openForgeForSpotlightItem(Number(data?.index) || 0, data?.isAi === 'true');
    });
    root.Actions.register('calm-item:craft', () => {
      const b = _getInvBridge();
      if (!b) return;
      b.openNewItemCrafter(String(_state.addItem.query || '').trim(), _state.addItem.catFilter || 'all');
    });
    root.Actions.register('calm-item:ai', () => {
      const b = _getInvBridge();
      if (!b) return;
      b.searchAiPoolItem(String(_state.addItem.query || '').trim());
    });
    root.Actions.register('calm-item:clear-ai', () => {
      _state.addItem.aiStatus = null;
      _state.addItem.aiEntries = null;
      _state.addItem.aiError = '';
      _renderAddItemBodyAndFooter();
    });

    // 3. Slot Equip Modal actions
    root.Actions.register('calm-equip:search', (el) => {
      _state.equip.query = el ? el.value : '';
      _renderSlotEquipBodyAndFooter();
    });
    root.Actions.register('calm-equip:show-all', (el) => {
      _state.equip.showAll = Boolean(el && el.checked);
      _renderSlotEquipBodyAndFooter();
    });
    root.Actions.register('calm-equip:toggle-expand', (el, data, ev) => {
      if (ev && ev.target && ev.target.closest && ev.target.closest('.calm-m-row-cta')) return;
      const key = String(data?.entryId || '');
      _state.equip.expandedKey = (_state.equip.expandedKey === key) ? '' : key;
      _renderSlotEquipBodyAndFooter();
    });
    root.Actions.register('calm-equip:pick', (el, data, ev) => {
      if (ev) ev.stopPropagation();
      const b = _getInvBridge();
      if (!b || data?.itemId === undefined) return;
      if (_state.equip.companion) {
        b.equipCompanionItem(data.itemId, _state.equip.slotKey);
      } else {
        b.equipPoolItem(data.itemId, _state.equip.slotKey);
      }
      close(SLOT_EQUIP_ID);
    });
    root.Actions.register('calm-equip:unequip', () => {
      const b = _getInvBridge();
      if (!b || !_state.equip.slotKey) return;
      if (_state.equip.companion) b.unequipCompanionSlot(_state.equip.slotKey);
      else b.unequipSlot(_state.equip.slotKey);
      close(SLOT_EQUIP_ID);
    });
    root.Actions.register('calm-equip:forge-slot', (el, data, ev) => {
      if (ev) ev.stopPropagation();
      const b = _getInvBridge();
      if (!b || !data?.slotKey) return;
      close(SLOT_EQUIP_ID);
      b.openForgeForSlotItem(data.slotKey);
    });
    root.Actions.register('calm-equip:forge-pool', (el, data, ev) => {
      if (ev) ev.stopPropagation();
      const b = _getInvBridge();
      if (!b || data?.itemId === undefined) return;
      close(SLOT_EQUIP_ID);
      b.openForgeForPoolItem(data.itemId);
    });
    root.Actions.register('calm-equip:browse', () => {
      close(SLOT_EQUIP_ID);
      openAddItemModal();
    });

    // 4. Ready Maneuver Modal actions
    root.Actions.register('calm-ready:toggle-expand', (el, data, ev) => {
      if (ev && ev.target && ev.target.closest && ev.target.closest('.calm-m-row-cta')) return;
      const key = String(data?.entryId || '');
      _state.ready.expandedKey = (_state.ready.expandedKey === key) ? '' : key;
      openReadyManeuverModal(_state.ready.slotIdx);
    });
    root.Actions.register('calm-ready:pick', (el, data, ev) => {
      if (ev) ev.stopPropagation();
      const b = _getSpellsBridge();
      if (!b || !data?.name) return;
      close(READY_MNV_ID);
      b.readyManeuver(data.name);
    });
    root.Actions.register('calm-ready:learn', () => {
      close(READY_MNV_ID);
      openSpellManeuverPicker('Maneuver', 'all', 'martial');
    });

    // 5. Subsystem Picker actions
    root.Actions.register('calm-subsys:search', (el) => {
      _state.subsys.query = el ? el.value : '';
      _renderSubsysBodyAndFooter();
    });
    root.Actions.register('calm-subsys:level', (el, data) => {
      const next = String(data?.level ?? 'all');
      _state.subsys.levelFilter = next;
      const wrap = el ? el.closest('.calm-seg-track') : null;
      if (wrap) {
        wrap.querySelectorAll('.calm-seg-btn').forEach(btn => {
          const act = btn.getAttribute('data-level') === next;
          btn.classList.toggle('active', act);
          btn.classList.toggle('is-active', act);
        });
      }
      _renderSubsysBodyAndFooter();
    });
    root.Actions.register('calm-subsys:toggle-expand', (el, data, ev) => {
      if (ev && ev.target && ev.target.closest && ev.target.closest('.calm-m-row-cta')) return;
      const key = String(data?.entryId || '');
      _state.subsys.expandedKey = (_state.subsys.expandedKey === key) ? '' : key;
      _renderSubsysBodyAndFooter();
    });
    root.Actions.register('calm-subsys:add', (el, data, ev) => {
      if (ev) ev.stopPropagation();
      root.Actions.invoke('spells:subsys-picker-add', {
        discipline: data?.discipline || _state.subsys.discipline,
        entryId: data?.entryId || '',
        entryName: data?.entryName || ''
      });
      if (root.Sheet && root.Sheet.bus) root.Sheet.bus.emit('sheet:derived');
    });

    // 6. Wild Shape actions
    root.Actions.register('calm-ws:search', (el) => {
      _state.wildShape.query = el ? el.value : '';
      _renderWildShapeBodyAndFooter();
    });
    root.Actions.register('calm-ws:type', (el, data) => {
      const next = String(data?.type || 'all');
      _state.wildShape.typeFilter = next;
      const wrap = el ? el.closest('.calm-seg-track') : null;
      if (wrap) {
        wrap.querySelectorAll('.calm-seg-btn').forEach(btn => {
          const act = btn.getAttribute('data-type') === next;
          btn.classList.toggle('active', act);
          btn.classList.toggle('is-active', act);
        });
      }
      _renderWildShapeBodyAndFooter();
    });
    root.Actions.register('calm-ws:toggle-expand', (el, data, ev) => {
      if (ev && ev.target && ev.target.closest && ev.target.closest('.calm-m-row-cta')) return;
      const key = String(data?.entryId || '');
      _state.wildShape.expandedKey = (_state.wildShape.expandedKey === key) ? '' : key;
      _renderWildShapeBodyAndFooter();
    });
    root.Actions.register('calm-ws:assume', (el, data, ev) => {
      if (ev) ev.stopPropagation();
      const cb = _bridges.combat || null;
      if (!cb || !data?.monsterId) return;
      close(WILD_SHAPE_ID);
      cb.assumeWildShape(data.monsterId, data.monsterName || data.monsterId);
    });

    // 7. Build: Level-Up / Change Class actions
    root.Actions.register('calm-lvlup:search', (el) => {
      _state.levelUp.query = el ? el.value : '';
      if (_state.levelUp.query.trim()) _state.levelUp.showCatalog = true;
      _renderLevelUpBodyAndFooter();
    });
    root.Actions.register('calm-lvlup:toggle-catalog', () => {
      _state.levelUp.showCatalog = !_state.levelUp.showCatalog;
      _renderLevelUpBodyAndFooter();
    });
    root.Actions.register('calm-lvlup:open-rules', () => {
      close(LEVEL_UP_ID);
      openTableRulesModal();
    });
    root.Actions.register('calm-lvlup:mode', (el, data) => {
      _state.levelUp.plan = data?.plan === '1';
      const wrap = el ? el.closest('.calm-seg-track') : null;
      if (wrap) wrap.querySelectorAll('.calm-seg-btn').forEach(b => {
        const on = b.getAttribute('data-plan') === (data?.plan || '0');
        b.classList.toggle('is-active', on);
        b.classList.toggle('active', on);
      });
      _renderLevelUpBodyAndFooter();
    });
    root.Actions.register('calm-lvlup:cat', (el, data) => {
      _state.levelUp.catFilter = data?.cat || 'all';
      const wrap = el ? el.closest('.calm-seg-track') : null;
      if (wrap) wrap.querySelectorAll('.calm-seg-btn').forEach(b => {
        const on = b.getAttribute('data-cat') === _state.levelUp.catFilter;
        b.classList.toggle('is-active', on);
        b.classList.toggle('active', on);
      });
      _renderLevelUpBodyAndFooter();
    });
    root.Actions.register('calm-lvlup:toggle-expand', (el, data, ev) => {
      if (ev && ev.target && ev.target.closest && ev.target.closest('.calm-m-row-cta')) return;
      const cn = String(data?.className || '');
      _state.levelUp.expandedKey = (_state.levelUp.expandedKey === cn) ? '' : cn;
      _renderLevelUpBodyAndFooter();
    });
    root.Actions.register('calm-lvlup:pick', (_el, data, ev) => {
      if (ev) ev.stopPropagation();
      const pb = _getProgBridge();
      const cn = data?.className;
      if (!pb || !cn) return;
      const ok = _state.levelUp.mode === 'change'
        ? pb.changeLevelClass(_state.levelUp.levelIdx, cn)
        : pb.addLevelWithClass(cn, { plan: _state.levelUp.plan });
      if (ok) {
        close(LEVEL_UP_ID);
        if (root.Sheet?.build?.scheduleRender) root.Sheet.build.scheduleRender();
      }
    });
    root.Actions.register('calm-lvlup:legacy', () => {
      const pb = _getProgBridge();
      close(LEVEL_UP_ID);
      if (!pb) return;
      if (_state.levelUp.mode === 'change') pb.openLegacyChangeClass(_state.levelUp.levelIdx);
      else pb.openLegacyLevelUp(_state.levelUp.plan);
    });

    // 8. Build: Feat Picker actions
    root.Actions.register('calm-feat:search', (el) => {
      _state.featPicker.query = el ? el.value : '';
      _state.featPicker.showAll = false;
      _renderFeatPickerBodyAndFooter();
    });
    root.Actions.register('calm-feat:cat', (el, data) => {
      const nextCat = data?.cat || 'Regular Feat';
      _state.featPicker.category = nextCat;
      if (Array.isArray(_state.featPicker.openSlots) && _state.featPicker.openSlots.length > 0) {
        _state.featPicker.locked = _state.featPicker.openSlots.includes(nextCat);
      }
      _state.featPicker.showAll = false;
      const wrap = el ? el.closest('.calm-seg-track') : null;
      if (wrap) wrap.querySelectorAll('.calm-seg-btn').forEach(b => {
        const on = b.getAttribute('data-cat') === _state.featPicker.category;
        b.classList.toggle('is-active', on);
        b.classList.toggle('active', on);
      });
      _renderFeatPickerBodyAndFooter();
    });
    root.Actions.register('calm-feat:toggle-eligible', (el) => {
      _state.featPicker.eligibleOnly = !_state.featPicker.eligibleOnly;
      if (el) el.classList.toggle('is-active', _state.featPicker.eligibleOnly);
      _renderFeatPickerBodyAndFooter();
    });
    root.Actions.register('calm-feat:show-all', () => {
      _state.featPicker.showAll = true;
      _renderFeatPickerBodyAndFooter();
    });
    root.Actions.register('calm-feat:toggle-expand', (_el, data, ev) => {
      if (ev && ev.target && ev.target.closest && ev.target.closest('.calm-m-row-cta')) return;
      const k = String(data?.key || '');
      _state.featPicker.expandedKey = (_state.featPicker.expandedKey === k) ? '' : k;
      _state.featPicker.targetText = '';
      _renderFeatPickerBodyAndFooter();
    });
    root.Actions.register('calm-feat:target', (el) => {
      _state.featPicker.targetText = el ? el.value : '';
    });
    root.Actions.register('calm-feat:add', (_el, data, ev) => {
      if (ev) ev.stopPropagation();
      const pb = _getProgBridge();
      const fn = data?.featName;
      if (!pb || !fn) return;
      const ok = pb.addFeatToLevel(_state.featPicker.levelIdx, fn, {
        category: _state.featPicker.category,
        locked: _state.featPicker.locked,
        targetText: _state.featPicker.targetText
      });
      if (ok) {
        close(FEAT_PICKER_ID);
        if (root.Sheet?.build?.scheduleRender) root.Sheet.build.scheduleRender();
      }
    });
    root.Actions.register('calm-feat:legacy', () => {
      const pb = _getProgBridge();
      close(FEAT_PICKER_ID);
      if (pb) pb.openLegacyQuickFeat(_state.featPicker.levelIdx, _state.featPicker.category, _state.featPicker.locked);
    });

    // 9. Build: Domain Picker actions
    root.Actions.register('calm-domain:search', (el) => {
      _state.domainPicker.query = el ? el.value : '';
      _renderDomainPickerBodyAndFooter();
    });
    root.Actions.register('calm-domain:toggle-dm', (el) => {
      _state.domainPicker.dmOverride = !_state.domainPicker.dmOverride;
      const pb = _getProgBridge();
      if (pb && typeof pb.setClericDomainDmOverride === 'function') {
        pb.setClericDomainDmOverride(_state.domainPicker.dmOverride);
      }
      if (el) el.classList.toggle('is-active', _state.domainPicker.dmOverride);
      _renderDomainPickerBodyAndFooter();
    });
    root.Actions.register('calm-domain:toggle-expand', (_el, data, ev) => {
      if (ev && ev.target && ev.target.closest && ev.target.closest('.calm-m-row-cta')) return;
      const n = String(data?.name || '');
      _state.domainPicker.expandedKey = (_state.domainPicker.expandedKey === n) ? '' : n;
      _renderDomainPickerBodyAndFooter();
    });
    root.Actions.register('calm-domain:pick', (_el, data, ev) => {
      if (ev) ev.stopPropagation();
      const pb = _getProgBridge();
      if (!pb || !data?.name) return;
      pb.selectClericDomainForSlot(_state.domainPicker.levelIdx, _state.domainPicker.slotIdx, data.name);
      close(DOMAIN_PICKER_ID);
      if (root.Sheet?.build?.scheduleRender) root.Sheet.build.scheduleRender();
    });
    root.Actions.register('calm-domain:clear', () => {
      const pb = _getProgBridge();
      if (pb) pb.clearClericDomainSlot(_state.domainPicker.slotIdx);
      _renderDomainPickerBodyAndFooter();
      if (root.Sheet?.build?.scheduleRender) root.Sheet.build.scheduleRender();
    });
    root.Actions.register('calm-domain:legacy', () => {
      const pb = _getProgBridge();
      close(DOMAIN_PICKER_ID);
      if (pb) pb.openLegacyDomain(_state.domainPicker.levelIdx, _state.domainPicker.slotIdx);
    });

    // 10. Build: Companion actions
    root.Actions.register('calm-comp:search', (el) => {
      _state.companion.query = el ? el.value : '';
      _renderCompanionBodyAndFooter();
    });
    root.Actions.register('calm-comp:kind', (el, data) => {
      _state.companion.kind = data?.kind || 'animal_companion';
      const wrap = el ? el.closest('.calm-seg-track') : null;
      if (wrap) wrap.querySelectorAll('.calm-seg-btn').forEach(b => {
        const on = b.getAttribute('data-kind') === _state.companion.kind;
        b.classList.toggle('is-active', on);
        b.classList.toggle('active', on);
      });
      _renderCompanionBodyAndFooter();
    });
    root.Actions.register('calm-comp:toggle-expand', (_el, data, ev) => {
      if (ev && ev.target && ev.target.closest && ev.target.closest('.calm-m-row-cta')) return;
      const id = String(data?.id || '');
      _state.companion.expandedKey = (_state.companion.expandedKey === id) ? '' : id;
      _renderCompanionBodyAndFooter();
    });
    root.Actions.register('calm-comp:bind', (_el, data, ev) => {
      if (ev) ev.stopPropagation();
      const pb = _getProgBridge();
      if (!pb || !data?.id) return;
      pb.bindCompanion({
        entityKind: _state.companion.kind,
        baseMonsterId: data.id,
        name: _state.companion.customName || data.name || data.id
      });
      close(COMPANION_ID);
      if (root.Sheet?.build?.scheduleRender) root.Sheet.build.scheduleRender();
    });
    root.Actions.register('calm-comp:dismiss', () => {
      const pb = _getProgBridge();
      close(COMPANION_ID);
      if (pb) pb.dismissCompanion();
    });
    root.Actions.register('calm-comp:legacy', () => {
      const pb = _getProgBridge();
      close(COMPANION_ID);
      if (pb) pb.openLegacyCompanion('feats', _state.companion.kind);
    });

    // 11. Build: Custom Skill & Skill Consolidation actions
    root.Actions.register('calm-csk:preset', (el) => {
      const parts = String(el?.value || '').split('|');
      if (!parts[0]) return;
      _state.customSkill.name = parts[0];
      _state.customSkill.stat = parts[1] || 'int';
      _state.customSkill.untrained = parts[2] === 'true';
      _state.customSkill.acp = parts[3] === 'true';
      const nEl = document.getElementById('calm-csk-name');
      const sEl = document.getElementById('calm-csk-stat');
      const uEl = document.getElementById('calm-csk-untrained');
      const aEl = document.getElementById('calm-csk-acp');
      if (nEl) nEl.value = _state.customSkill.name;
      if (sEl) sEl.value = _state.customSkill.stat;
      if (uEl) uEl.checked = _state.customSkill.untrained;
      if (aEl) aEl.checked = _state.customSkill.acp;
    });
    root.Actions.register('calm-csk:name', (el) => { _state.customSkill.name = el ? el.value : ''; });
    root.Actions.register('calm-csk:stat', (el) => { _state.customSkill.stat = el ? el.value : 'int'; });
    root.Actions.register('calm-csk:ranks', (el) => { _state.customSkill.ranks = Number(el?.value) || 0; });
    root.Actions.register('calm-csk:class', (el) => { _state.customSkill.isClass = Boolean(el?.checked); });
    root.Actions.register('calm-csk:untrained', (el) => { _state.customSkill.untrained = Boolean(el?.checked); });
    root.Actions.register('calm-csk:acp', (el) => { _state.customSkill.acp = Boolean(el?.checked); });
    root.Actions.register('calm-csk:save', () => {
      const ib = _bridges.inventory || null;
      if (!ib || typeof ib.saveCustomSkillDirect !== 'function') return;
      if (!String(_state.customSkill.name || '').trim()) {
        if (typeof root.showToast === 'function') root.showToast('Please enter a skill name.', 'error');
        return;
      }
      if (ib.saveCustomSkillDirect(_state.customSkill)) {
        close(CUSTOM_SKILL_ID);
        if (root.Sheet?.build?.scheduleRender) root.Sheet.build.scheduleRender();
      }
    });
    root.Actions.register('calm-scm:mode', (el, data) => {
      _state.skillConsol.merged = data?.merged === '1';
      const wrap = el ? el.closest('.calm-seg-track') : null;
      if (wrap) wrap.querySelectorAll('.calm-seg-btn').forEach(b => {
        const on = b.getAttribute('data-merged') === (data?.merged || '1');
        b.classList.toggle('is-active', on);
        b.classList.toggle('active', on);
      });
    });
    root.Actions.register('calm-scm:save', () => {
      const pb = _getProgBridge();
      if (pb && typeof pb.saveSkillConsolidation === 'function') {
        pb.saveSkillConsolidation(_state.skillConsol.merged);
      }
      close(SKILL_CONSOL_ID);
      if (root.Sheet?.build?.scheduleRender) root.Sheet.build.scheduleRender();
    });
    root.Actions.register('calm-scm:legacy', () => {
      const pb = _getProgBridge();
      close(SKILL_CONSOL_ID);
      if (pb && typeof pb.openLegacyConsolidation === 'function') pb.openLegacyConsolidation();
    });

    // 12. Build: Race & Templates actions
    root.Actions.register('calm-rt:search', (el) => {
      _state.raceTpl.query = el ? el.value : '';
      _renderRaceTemplateBodyAndFooter();
    });
    root.Actions.register('calm-rt:tab', (el, data) => {
      _state.raceTpl.tab = data?.tab === 'templates' ? 'templates' : 'races';
      const wrap = el ? el.closest('.calm-seg-track') : null;
      if (wrap) wrap.querySelectorAll('.calm-seg-btn').forEach(b => {
        const on = b.getAttribute('data-tab') === _state.raceTpl.tab;
        b.classList.toggle('is-active', on);
        b.classList.toggle('active', on);
      });
      _renderRaceTemplateBodyAndFooter();
    });
    root.Actions.register('calm-rt:toggle-expand', (_el, data, ev) => {
      if (ev && ev.target && ev.target.closest && ev.target.closest('.calm-m-row-cta')) return;
      const k = String(data?.key || '');
      _state.raceTpl.expandedKey = (_state.raceTpl.expandedKey === k) ? '' : k;
      _renderRaceTemplateBodyAndFooter();
    });
    root.Actions.register('calm-rt:select-race', (_el, data, ev) => {
      if (ev) ev.stopPropagation();
      const hb = _bridges.hud || null;
      if (hb && hb.applyRace && data?.race) {
        hb.applyRace(data.race);
        _renderRaceTemplateBodyAndFooter();
        if (root.Sheet?.build?.scheduleRender) root.Sheet.build.scheduleRender();
      }
    });
    root.Actions.register('calm-rt:toggle-template', (_el, data, ev) => {
      if (ev) ev.stopPropagation();
      const hb = _bridges.hud || null;
      if (hb && hb.toggleTemplate && data?.id) {
        hb.toggleTemplate(data.id);
        _renderRaceTemplateBodyAndFooter();
        if (root.Sheet?.build?.scheduleRender) root.Sheet.build.scheduleRender();
      }
    });
    root.Actions.register('calm-rt:legacy', () => {
      const hb = _bridges.hud || null;
      close(RACE_TPL_ID);
      if (hb && hb.openLegacyProfileModal) hb.openLegacyProfileModal('identity');
    });

    // 13. Build: Ability Scores actions
    root.Actions.register('calm-abm:mode', (el, data) => {
      _state.abilityModal.mode = ['pointbuy', 'roll', 'manual'].includes(data?.mode) ? data.mode : 'pointbuy';
      _state.abilityModal.selectedPoolIdx = -1;
      const wrap = el ? el.closest('.calm-seg-track') : null;
      if (wrap) wrap.querySelectorAll('.calm-seg-btn').forEach(b => {
        const on = b.getAttribute('data-mode') === _state.abilityModal.mode;
        b.classList.toggle('is-active', on);
        b.classList.toggle('active', on);
      });
      _renderAbilityScoresBodyAndFooter();
    });
    root.Actions.register('calm-abm:budget', (_el, data) => {
      _state.abilityModal.budget = Number(data?.budget) || 28;
      _renderAbilityScoresBodyAndFooter();
    });
    root.Actions.register('calm-abm:delta', (_el, data) => {
      const k = data?.stat;
      const d = Number(data?.delta) || 0;
      if (!k || !d) return;
      const cur = Number(_state.abilityModal.scores[k]) || 10;
      const minV = _state.abilityModal.mode === 'pointbuy' ? 8 : 3;
      const maxV = _state.abilityModal.mode === 'pointbuy' ? 18 : 45;
      _state.abilityModal.scores[k] = Math.max(minV, Math.min(maxV, cur + d));
      _renderAbilityScoresBodyAndFooter();
    });
    root.Actions.register('calm-abm:set', (el, data) => {
      const k = data?.stat;
      if (!k || !el) return;
      const rawStr = String(el.value ?? '').trim();
      const parsed = Number(rawStr);
      if (!rawStr || !Number.isFinite(parsed)) {
        _renderAbilityScoresBodyAndFooter();
        return;
      }
      const minV = _state.abilityModal.mode === 'pointbuy' ? 8 : 3;
      const maxV = _state.abilityModal.mode === 'pointbuy' ? 18 : 45;
      _state.abilityModal.scores[k] = Math.max(minV, Math.min(maxV, Math.round(parsed)));
      _renderAbilityScoresBodyAndFooter();
    });
    root.Actions.register('calm-abm:roll-pool', () => {
      const pool = [];
      for (let i = 0; i < 6; i++) {
        const rolls = [0, 0, 0, 0].map(() => Math.floor(Math.random() * 6) + 1).sort((a, b) => a - b);
        pool.push(rolls[1] + rolls[2] + rolls[3]);
      }
      pool.sort((a, b) => b - a);
      _state.abilityModal.rollPool = pool;
      _state.abilityModal.selectedPoolIdx = 0;
      _renderAbilityScoresBodyAndFooter();
    });
    root.Actions.register('calm-abm:pick-chip', (_el, data) => {
      const idx = Number(data?.idx);
      _state.abilityModal.selectedPoolIdx = (_state.abilityModal.selectedPoolIdx === idx) ? -1 : idx;
      _renderAbilityScoresBodyAndFooter();
    });
    root.Actions.register('calm-abm:assign-stat', (_el, data) => {
      const k = data?.stat;
      const idx = _state.abilityModal.selectedPoolIdx;
      const val = _state.abilityModal.rollPool[idx];
      if (!k || val === undefined) return;
      _state.abilityModal.scores[k] = val;
      _state.abilityModal.rollPool.splice(idx, 1);
      _state.abilityModal.selectedPoolIdx = _state.abilityModal.rollPool.length > 0 ? 0 : -1;
      _renderAbilityScoresBodyAndFooter();
    });
    root.Actions.register('calm-abm:auto-assign', () => {
      const sorted = [..._state.abilityModal.rollPool].sort((a, b) => b - a);
      ['str', 'dex', 'con', 'int', 'wis', 'cha'].forEach((k, i) => {
        if (sorted[i] !== undefined) _state.abilityModal.scores[k] = sorted[i];
      });
      _state.abilityModal.rollPool = [];
      _state.abilityModal.selectedPoolIdx = -1;
      _renderAbilityScoresBodyAndFooter();
    });
    root.Actions.register('calm-abm:reset', () => {
      _state.abilityModal.scores = { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 };
      _state.abilityModal.rollPool = [];
      _state.abilityModal.selectedPoolIdx = -1;
      _renderAbilityScoresBodyAndFooter();
    });
    root.Actions.register('calm-abm:apply', () => {
      const hb = _bridges.hud || null;
      if (hb && hb.setAllBaseAbilities) hb.setAllBaseAbilities(_state.abilityModal.scores, { preserveLevelIncreases: true });
      close(ABILITY_SCORES_ID);
      if (root.Sheet?.build?.scheduleRender) root.Sheet.build.scheduleRender();
    });

    // 14. Build: Portrait actions
    root.Actions.register('calm-port:trigger-upload', () => {
      document.getElementById('calm-port-file-input')?.click();
    });
    root.Actions.register('calm-port:upload-file', async (el) => {
      const file = el?.files?.[0];
      const hb = _bridges.hud || null;
      if (file && hb && hb.uploadPortraitFile) {
        await hb.uploadPortraitFile(file);
        _renderPortraitBodyAndFooter();
      }
    });
    root.Actions.register('calm-port:url-input', (el) => {
      _state.portrait.urlInput = el ? el.value : '';
    });
    root.Actions.register('calm-port:apply-url', () => {
      const hb = _bridges.hud || null;
      const inp = document.getElementById('calm-port-url-input');
      const val = inp ? inp.value.trim() : _state.portrait.urlInput.trim();
      if (hb && hb.setPortraitUrl) {
        hb.setPortraitUrl(val);
        _renderPortraitBodyAndFooter();
      }
    });
    root.Actions.register('calm-port:fit', (_el, data) => {
      const hb = _bridges.hud || null;
      if (hb && hb.setPortraitFit && data?.fit) {
        hb.setPortraitFit(data.fit);
        _renderPortraitBodyAndFooter();
      }
    });
    root.Actions.register('calm-port:pos', (_el, data) => {
      const hb = _bridges.hud || null;
      if (hb && hb.setPortraitPosition) {
        hb.setPortraitPosition(Number(data?.x) || 50, Number(data?.y) || 20);
        _renderPortraitBodyAndFooter();
      }
    });
    root.Actions.register('calm-port:remove', async () => {
      const hb = _bridges.hud || null;
      if (hb && hb.removePortrait) {
        await hb.removePortrait();
        _renderPortraitBodyAndFooter();
      }
    });
    root.Actions.register('calm-port:zoom-live', (el) => {
      const s = Math.max(1, Math.min(3, Number(el?.value) || 1));
      const stage = typeof document !== 'undefined' ? document.getElementById('calm-port-stage') : null;
      const img = stage ? stage.querySelector('img') : null;
      if (img) {
        img.style.transform = `scale(${s})`;
      }
      if (stage) stage.dataset.scale = String(s);
      const lbl = typeof document !== 'undefined' ? document.getElementById('calm-port-zoom-val') : null;
      if (lbl) lbl.textContent = `${Math.round(s * 100)}%`;
    });
    root.Actions.register('calm-port:zoom-commit', (el) => {
      const hb = _bridges.hud || null;
      const s = Math.max(1, Math.min(3, Number(el?.value) || 1));
      if (hb && typeof hb.setPortraitScale === 'function') {
        hb.setPortraitScale(s);
      }
    });
    root.Actions.register('calm-port:reset', () => {
      const hb = _bridges.hud || null;
      if (hb && typeof hb.setPortraitFit === 'function') hb.setPortraitFit('cover');
      if (hb && typeof hb.setPortraitTransform === 'function') {
        hb.setPortraitTransform(50, 20, 1);
      }
      _renderPortraitBodyAndFooter();
    });

    // 15. Table & House Rules actions
    root.Actions.register('calm-rules:set', (el, data) => {
      const hb = _bridges.hud || null;
      const ns = data?.ns || 'settings';
      const key = data?.key;
      if (!hb || typeof hb.applyTableRule !== 'function' || !key || !el) return;
      const val = el.type === 'checkbox' ? Boolean(el.checked) : el.value;
      hb.applyTableRule(ns, key, val);
      _renderTableRulesBodyAndFooter();
      if (root.Sheet?.build?.scheduleRender) root.Sheet.build.scheduleRender();
    });
    root.Actions.register('calm-rules:skill-mode', (_el, data) => {
      const hb = _bridges.hud || null;
      if (!hb || typeof hb.applyTableRule !== 'function') return;
      hb.applyTableRule('settings', 'mergeSkills', data?.merged === '1');
      _renderTableRulesBodyAndFooter();
      if (root.Sheet?.build?.scheduleRender) root.Sheet.build.scheduleRender();
    });
    root.Actions.register('calm-rules:open-skill-groups', () => {
      close(TABLE_RULES_ID);
      openSkillConsolidationModal();
    });
    root.Actions.register('progression:open-skill-consolidation', () => {
      if (typeof document !== 'undefined') {
        document.querySelectorAll('.calm-popover:not([hidden])').forEach(p => { p.hidden = true; });
      }
      openSkillConsolidationModal();
    });

    // 16. Calm Settings actions
    root.Actions.register('calm-set:tab', (el, data) => {
      const next = ['appearance', 'ai', 'backup', 'sources'].includes(data?.tab) ? data.tab : 'appearance';
      _state.settings.tab = next;
      const wrap = el ? el.closest('.calm-seg-track') : null;
      if (wrap) wrap.querySelectorAll('.calm-seg-btn').forEach(b => {
        const on = b.getAttribute('data-tab') === next;
        b.classList.toggle('is-active', on);
        b.classList.toggle('active', on);
      });
      _renderSettingsBodyAndFooter();
    });
    root.Actions.register('calm-set:open-rules', () => {
      close(SETTINGS_ID);
      openTableRulesModal();
    });
    root.Actions.register('calm-set:api-input', (el) => {
      _state.settings.apiInput = el ? el.value : '';
    });
    root.Actions.register('calm-set:api-save', async () => {
      const hb = _bridges.hud || null;
      const inp = typeof document !== 'undefined' ? document.getElementById('calm-set-api-input') : null;
      const val = inp ? inp.value : _state.settings.apiInput;
      if (hb && typeof hb.saveApiKey === 'function') {
        await hb.saveApiKey(val);
        _state.settings.apiInput = val;
        refreshSettingsModal();
      }
    });
    root.Actions.register('calm-set:api-verify', async () => {
      const hb = _bridges.hud || null;
      if (hb && typeof hb.verifyApiKey === 'function') {
        await hb.verifyApiKey();
        refreshSettingsModal();
      }
    });
    root.Actions.register('calm-set:api-clear', async () => {
      const hb = _bridges.hud || null;
      if (hb && typeof hb.clearApiKey === 'function') {
        await hb.clearApiKey();
        _state.settings.apiInput = '';
        refreshSettingsModal();
      }
    });
    root.Actions.register('calm-set:api-diag', () => {
      const hb = _bridges.hud || null;
      if (hb && typeof hb.diagnoseApiKey === 'function') hb.diagnoseApiKey();
    });
    root.Actions.register('calm-set:export-full', () => {
      const ib = _bridges.inventory || null;
      if (ib && typeof ib.exportFullBackup === 'function') ib.exportFullBackup();
    });
    root.Actions.register('calm-set:export-char', () => {
      const ib = _bridges.inventory || null;
      if (ib && typeof ib.exportCharacter === 'function') ib.exportCharacter();
    });
    root.Actions.register('calm-set:export-db', () => {
      const ib = _bridges.inventory || null;
      if (ib && typeof ib.exportMasterDb === 'function') ib.exportMasterDb();
    });
    root.Actions.register('calm-set:import-trigger', () => {
      document.getElementById('calm-set-import-file')?.click();
    });
    root.Actions.register('calm-set:import-file', (el) => {
      const file = el?.files?.[0];
      const ib = _bridges.inventory || null;
      if (file && ib && typeof ib.importBackupFile === 'function') {
        ib.importBackupFile(file);
        close(SETTINGS_ID);
      }
    });
    root.Actions.register('calm-set:sources-search', (el) => {
      _state.settings.sourcesQuery = el ? el.value : '';
      const gridEl = typeof document !== 'undefined' ? document.getElementById('calm-set-books-grid') : null;
      const countEl = typeof document !== 'undefined' ? document.getElementById('calm-set-books-count') : null;
      if (gridEl) {
        const hb = _bridges.hud || null;
        const ss = hb && typeof hb.getSettingsState === 'function' ? hb.getSettingsState() : { splatbooks: [] };
        const booksData = _buildSplatbooksGridData(ss.splatbooks, _state.settings.sourcesQuery);
        gridEl.innerHTML = booksData.html;
        if (countEl) countEl.textContent = String(booksData.count);
      } else {
        _renderSettingsBodyAndFooter();
      }
    });
    root.Actions.register('calm-set:clear-errors', async () => {
      const ok = (root.DnDUI && typeof root.DnDUI.confirm === 'function')
        ? await root.DnDUI.confirm('Clear all recorded session errors?', { tone: 'danger' })
        : true;
      if (!ok) return;
      try { localStorage.removeItem('dnd_error_log'); } catch (err) { if (typeof root.reportError === 'function') root.reportError('calm-set:clearErrors', err); }
      if (typeof root.reportError === 'function') root.reportError._log = [];
      const hb = _bridges.hud || null;
      if (hb && typeof hb.clearErrorLog === 'function') hb.clearErrorLog();
      refreshSettingsModal();
    });
    root.Actions.register('calm-slots:source', (el, data) => {
      if (!data?.source) return;
      _state.slots.sourceKey = String(data.source);
      const cb = _bridges.combat || null;
      if (cb && typeof cb.switchModalSlotSource === 'function') cb.switchModalSlotSource(_state.slots.sourceKey);
      else _renderSpellSlotsModalBody();
    });
    root.Actions.register('calm-set:legacy', () => {
      const hb = _bridges.hud || null;
      close(SETTINGS_ID);
      if (hb && typeof hb.openLegacySettings === 'function') hb.openLegacySettings();
    });
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', _registerActions);
    } else {
      _registerActions();
    }
  } else {
    _registerActions();
  }

  root.CalmModals = {
    IDS: {
      LEARN: LEARN_ID,
      ADD_ITEM: ADD_ITEM_ID,
      SLOT_EQUIP: SLOT_EQUIP_ID,
      READY_MANEUVER: READY_MNV_ID,
      SUBSYSTEM: SUBSYS_ID,
      WILD_SHAPE: WILD_SHAPE_ID,
      LEVEL_UP: LEVEL_UP_ID,
      FEAT_PICKER: FEAT_PICKER_ID,
      DOMAIN_PICKER: DOMAIN_PICKER_ID,
      COMPANION: COMPANION_ID,
      CUSTOM_SKILL: CUSTOM_SKILL_ID,
      SKILL_CONSOL: SKILL_CONSOL_ID,
      RACE_TPL: RACE_TPL_ID,
      ABILITY_SCORES: ABILITY_SCORES_ID,
      PORTRAIT: PORTRAIT_ID,
      TABLE_RULES: TABLE_RULES_ID,
      SETTINGS: SETTINGS_ID,
      SLOTS: SLOTS_ID
    },
    registerBridge,
    getBridge: (name) => _bridges[String(name)] || null,
    isCalmActive,
    isOpen,
    close,
    openSpellManeuverPicker,
    refreshLearnModal,
    openAddItemModal,
    setAddItemAiState,
    openSlotEquipModal,
    openReadyManeuverModal,
    openSubsysPickerModal,
    openWildShapeModal,
    openLevelUpModal,
    openFeatPickerModal,
    openClericDomainPickerModal,
    openCompanionModal,
    openCustomSkillModal,
    openSkillConsolidationModal,
    openRaceTemplateModal,
    openAbilityScoresModal,
    openPortraitModal,
    openTableRulesModal,
    openSettingsModal,
    refreshSettingsModal,
    openSpellSlotsModal,
    refreshSpellSlotsModal
  };
})(typeof window !== 'undefined' ? window : globalThis);
