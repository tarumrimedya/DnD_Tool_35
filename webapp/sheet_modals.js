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
    }
  };

  let _itemSearchTimer = null;
  const _bridges = {};

  function registerBridge(name, api) {
    if (name && api && typeof api === 'object') {
      _bridges[String(name)] = api;
    }
  }

  function _escHtml(v) {
    if (root.UI && typeof root.UI.escapeHtml === 'function') return root.UI.escapeHtml(v);
    return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function _escAttr(v) {
    if (root.UI && typeof root.UI.escapeAttr === 'function') return root.UI.escapeAttr(v);
    return String(v ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function _getDoc() {
    if (root.CharStore && typeof root.CharStore.getDoc === 'function') {
      return root.CharStore.getDoc() || root.character || null;
    }
    return root.character || null;
  }

  function isCalmActive() {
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
      footerLeftHtml: `<button type="button" class="calm-m-btn calm-m-btn-ghost" data-action="calm-learn:ai">✨ Craft with Rule Master</button>`,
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
      footerLeftHtml: `<button type="button" class="calm-m-btn calm-m-btn-ghost" data-action="calm-item:ai">✨ Craft with Rule Master</button>`,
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
      WILD_SHAPE: WILD_SHAPE_ID
    },
    registerBridge,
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
    openWildShapeModal
  };
})(typeof window !== 'undefined' ? window : globalThis);
