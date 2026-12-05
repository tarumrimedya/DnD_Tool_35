/**
 * Joyful-Fermi D&D 3.5e — Feat Picker, Prerequisite Engine, Level-Up Wizard (1-30), Class Search & Skill Consolidation
 */
    // ====================================================
    // 🎖️ FEAT PICKER MODAL FUNCTIONS
    // ====================================================
    // Helper: Bounded Damerau-Levenshtein distance for typo-tolerant feat search
    function _fuzzyWordDistance(a, b, maxDist = 1) {
      if (a === b) return 0;
      const la = a.length;
      const lb = b.length;
      if (Math.abs(la - lb) > maxDist) return 99;
      const dp = Array.from({ length: la + 1 }, () => new Array(lb + 1).fill(0));
      for (let i = 0; i <= la; i++) dp[i][0] = i;
      for (let j = 0; j <= lb; j++) dp[0][j] = j;
      for (let i = 1; i <= la; i++) {
        let rowMin = 99;
        for (let j = 1; j <= lb; j++) {
          const cost = a[i - 1] === b[j - 1] ? 0 : 1;
          let val = Math.min(
            dp[i - 1][j] + 1,
            dp[i][j - 1] + 1,
            dp[i - 1][j - 1] + cost
          );
          if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
            val = Math.min(val, dp[i - 2][j - 2] + 1);
          }
          dp[i][j] = val;
          if (val < rowMin) rowMin = val;
        }
        if (rowMin > maxDist) return 99;
      }
      return dp[la][lb] <= maxDist ? dp[la][lb] : 99;
    }

    function _getFuzzyNameMatchScore(nameStr, cleanQ) {
      if (!nameStr || !cleanQ || cleanQ.length < 4) return 0;
      const qTokens = cleanQ.replace(/[(),/-]/g, ' ').split(/\s+/).filter(Boolean);
      const nameWords = nameStr.replace(/[(),/-]/g, ' ').split(/\s+/).filter(Boolean);
      if (qTokens.length === 0 || nameWords.length === 0) return 0;

      let totalDist = 0;
      for (const qt of qTokens) {
        if (qt.length < 4) {
          if (!nameWords.some(nw => nw.includes(qt))) return 0;
          continue;
        }
        const maxD = qt.length >= 8 ? 2 : 1;
        let bestD = 99;
        for (const nw of nameWords) {
          if (nw.includes(qt)) {
            bestD = 0;
            break;
          }
          if (nw.length < 4) continue;
          if (qt[0] !== nw[0] && qt[qt.length - 1] !== nw[nw.length - 1]) continue;
          const dFull = _fuzzyWordDistance(qt, nw, maxD);
          if (dFull < bestD) bestD = dFull;
          if (nw.length > qt.length && qt.length >= 5) {
            const dPref = _fuzzyWordDistance(qt, nw.slice(0, qt.length), 1);
            if (dPref < bestD) bestD = dPref;
            const dPrefPlus = _fuzzyWordDistance(qt, nw.slice(0, qt.length + 1), 1);
            if (dPrefPlus < bestD) bestD = dPrefPlus;
          }
        }
        if (bestD > maxD) return 0;
        totalDist += bestD;
      }
      const wordPenalty = Math.max(0, nameWords.length - qTokens.length) * 15;
      return Math.max(250, 750 - (totalDist * 120) - wordPenalty);
    }

    function _prereqText(f) {
      if (!f) return '';
      if (typeof f.prerequisites === 'string') return f.prerequisites;
      if (f.prerequisites && typeof f.prerequisites === 'object' && !Array.isArray(f.prerequisites) && typeof f.prerequisites.text === 'string') {
        return f.prerequisites.text;
      }
      if (Array.isArray(f.prerequisites) && f.prerequisites.length > 0) {
        return f.prerequisites.map(p => (p && typeof p === 'object') ? (p.text || p.name || '') : String(p || '')).filter(Boolean).join(', ');
      }
      if (typeof f.prereq === 'string') return f.prereq;
      return '';
    }

    function _raceFeatBonus1(ch) {
      if (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getRaceTraits === 'function') {
        return Boolean(RuleEngine.getRaceTraits(ch).bonusFeatAt1st);
      }
      return Boolean(ch && String(ch.race || '').toLowerCase().includes('human'));
    }

    function _raceSkillBonus(ch) {
      if (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getRaceTraits === 'function') {
        const n = Number(RuleEngine.getRaceTraits(ch).humanBonusSkillPoints);
        return Number.isFinite(n) ? n : 0;
      }
      return (ch && String(ch.race || '').toLowerCase().includes('human')) ? 1 : 0;
    }

    function matchesFeatSearchQuery(item, query) {
      if (!query) return true;
      if (!item) return false;
      const cleanQ = String(query).toLowerCase().trim();
      if (!cleanQ) return true;
      const n = (item.name || '').toLowerCase();
      const b = (item.benefit || item.desc || item.text || '').toLowerCase();
      const s = (item.source || '').toLowerCase();
      const p = _prereqText(item).toLowerCase();
      if (n.includes(cleanQ) || b.includes(cleanQ) || s.includes(cleanQ) || p.includes(cleanQ)) {
        return true;
      }
      return _getFuzzyNameMatchScore(n, cleanQ) > 0;
    }

    // Helper: Calculate search relevance score for feats / abilities
    function getFeatSearchRelevance(item, query) {
      if (!query || !item) return 0;
      const name = (item.name || '').toLowerCase().trim();
      const cleanQ = query.toLowerCase().trim();
      if (!cleanQ) return 0;
      if (name === cleanQ) return 10000;
      if (name.startsWith(cleanQ)) return 5000;
      const words = name.split(/\s+/);
      if (words.some(w => w.startsWith(cleanQ))) return 3000;
      if (name.includes(cleanQ)) return 1000;
      const fuzzyScore = _getFuzzyNameMatchScore(name, cleanQ);
      if (fuzzyScore > 0) return fuzzyScore;
      const benefit = (item.benefit || item.desc || item.text || '').toLowerCase();
      if (benefit.includes(cleanQ)) return 100;
      const prereq = _prereqText(item).toLowerCase();
      if (prereq.includes(cleanQ)) return 50;
      const source = (item.source || '').toLowerCase();
      if (source.includes(cleanQ)) return 20;
      return 10;
    }

    let _cachedFeatCatalogNoInv = null;
    let _cachedFeatCatalogWithInv = null;
    let _cachedFeatCatalogKey = '';

    // Tier-2 feat chunks: 3.5 splatbook feats load on first catalog use, epic feats from character level 21,
    // 3.0 / licensed feats only while the user has the "3.0 & Licensed" filter on (opt-in chunk).
    // The open feat list registers itself in _featListRefresher and is redrawn once a chunk arrives.
    let _featListRefresher = null;
    let _featChunkCatalogVer = 0; // bumped when a lazy feat chunk arrives or the legacy filter flips (part of the catalog cache key)
    const LEGACY_FEAT_EDITIONS = new Set(['3.0', '3.5-licensed']);

    function includeLegacyFeats() {
      return Boolean(typeof character !== 'undefined' && character && character.settings && character.settings.includeLegacyFeats);
    }

    let _featChunkLoadPending = false;

    function ensureFeatSplatChunks() {
      const comp = (typeof window !== 'undefined') ? window.SrdCompendium : null;
      if (_featChunkLoadPending || !comp || typeof comp.ensureChunkLoaded !== 'function' || typeof comp.isChunkLoaded !== 'function') return;
      if (typeof comp.isIndexReady === 'function' && !comp.isIndexReady() && typeof comp.initIndex === 'function') {
        _featChunkLoadPending = true;
        comp.initIndex().then(() => {
          _featChunkLoadPending = false;
          ensureFeatSplatChunks();
        }).catch(() => { _featChunkLoadPending = false; });
        return;
      }
      const lazy = typeof comp.getLazyChunkNames === 'function' ? comp.getLazyChunkNames() : [];
      const charLevel = (typeof character !== 'undefined' && character)
        ? (Number(character.level) || (Array.isArray(character.levelProgression) ? character.levelProgression.length : 0))
        : 0;
      const wanted = ['srd_feats.json', 'srd_feats_splat.json'];
      if (charLevel >= 21) wanted.push('srd_feats_epic.json');
      if (includeLegacyFeats()) wanted.push('srd_feats_legacy.json');
      const missing = wanted.filter(n => !comp.isChunkLoaded(n) && (n === 'srd_feats.json' || lazy.includes(n)));
      if (missing.length === 0) return;
      _featChunkLoadPending = true;
      Promise.all(missing.map(n => comp.ensureChunkLoaded(n))).then(() => {
        _featChunkLoadPending = false;
        _featChunkCatalogVer++;
        if (typeof _featListRefresher === 'function') {
          try { _featListRefresher(); } catch (e) { reportError('char_progression:ensureFeatSplatChunks', e); }
        }
      }).catch(() => { _featChunkLoadPending = false; });
    }

    // UA traits / Complete Scoundrel skill tricks from the lazy splat chunk, mapped like catalog feats.
    // They are never part of getCombinedFeatCatalog (they do not fill feat slots).
    function getTraitOptionCatalog(kind = null) {
      ensureFeatSplatChunks();
      const comp = (typeof window !== 'undefined') ? window.SrdCompendium : null;
      if (!comp || !comp._ready || typeof comp.getAllLoaded !== 'function') return [];
      return comp.getAllLoaded(kind ? [kind] : TRAIT_OPTION_TYPES).filter(f => f && f.name).map(f => ({
        ...f,
        category: f.type,
        prereq: _prereqText(f) || '-',
        benefit: f.shortDescription || f.benefit || f.text || f.description || '',
        prereqStruct: f.prereqStruct || {}
      }));
    }

    function findTraitOptionByName(name) {
      const key = String(name || '').toLowerCase().trim();
      return key ? (getTraitOptionCatalog().find(f => f.name.toLowerCase().trim() === key) || null) : null;
    }

    function toggleLegacyFeats() {
      if (typeof character === 'undefined' || !character) return;
      if (!character.settings || typeof character.settings !== 'object') character.settings = {};
      character.settings.includeLegacyFeats = !character.settings.includeLegacyFeats;
      _featChunkCatalogVer++;
      if (typeof saveStateToStorage === 'function') saveStateToStorage();
      ensureFeatSplatChunks();
      if (typeof _featListRefresher === 'function') _featListRefresher();
    }

    // Tier-2 class chunks (SRD import P4): splatbook base / prestige class chassis load the first time a class picker
    // is used; 3.0 / licensed classes only while the "3.0 & Licensed" setting is on. Nothing loads at page open.
    // Once a chunk arrives, getAvailableClassDefs() sees a new class count (its cache key) and the open lists redraw.
    let _classChunkLoadPending = false;

    function ensureClassSplatChunks() {
      const comp = (typeof window !== 'undefined') ? window.SrdCompendium : null;
      if (_classChunkLoadPending || !comp || typeof comp.ensureChunkLoaded !== 'function' || typeof comp.isChunkLoaded !== 'function') return;
      if (typeof comp.isIndexReady === 'function' && !comp.isIndexReady() && typeof comp.initIndex === 'function') {
        _classChunkLoadPending = true;
        comp.initIndex().then(() => { _classChunkLoadPending = false; ensureClassSplatChunks(); }).catch(() => { _classChunkLoadPending = false; });
        return;
      }
      const lazy = typeof comp.getLazyChunkNames === 'function' ? comp.getLazyChunkNames() : [];
      const wanted = ['srd_classes_races.json', 'srd_classes_splat.json'];
      if (includeLegacyFeats()) wanted.push('srd_classes_legacy.json');
      const missing = wanted.filter(n => !comp.isChunkLoaded(n) && (n === 'srd_classes_races.json' || lazy.includes(n)));
      if (missing.length === 0) return;
      _classChunkLoadPending = true;
      Promise.all(missing.map(n => comp.ensureChunkLoaded(n))).then(() => {
        _classChunkLoadPending = false;
        refreshOpenClassLists();
      }).catch(() => { _classChunkLoadPending = false; });
    }

    function refreshOpenClassLists() {
      try {
        const lvlSel = document.getElementById('lvlup-class-select');
        if (lvlSel && typeof populateLevelUpClassSelect === 'function') populateLevelUpClassSelect(lvlSel.value || null);
        filterLevelUpClassSearch();
        const chgSel = document.getElementById('change-class-select');
        if (chgSel) populateChangeClassSelect(chgSel.value || null);
        filterChangeClassSearch();
      } catch (e) { reportError('char_progression:refreshOpenClassLists', e); }
    }

    // 3.0 / licensed classes stay out of the class pickers while the setting is off, unless the character already has levels in one.
    function isClassHiddenByEdition(cName, def) {
      if (!def || !LEGACY_FEAT_EDITIONS.has(def.edition) || includeLegacyFeats()) return false;
      const key = String(cName || '').toLowerCase();
      const prog = (typeof character !== 'undefined' && character && Array.isArray(character.levelProgression)) ? character.levelProgression : [];
      return !prog.some(r => r && String(r.className || '').toLowerCase() === key);
    }

    // Reuses the caller's pill styling: filterPillClass(activeFilter) = active look, any other key = inactive look.
    function legacyFeatsPillHtml(pillClassFn, activeFilter) {
      const on = includeLegacyFeats();
      const cls = pillClassFn(on ? activeFilter : '__legacy_off__');
      return `<button type="button" data-action="progression:toggle-legacy-feats" title="Show feats from 3.0 books and licensed non-WotC 3.5 books (loaded only while this filter is on)" class="${cls}">📜 3.0 &amp; Licensed${on ? ' ✓' : ''}</button>`;
    }

    function getCombinedFeatCatalog(includeInvocations = false) {
      ensureFeatSplatChunks();
      const srdReady = Boolean(typeof window !== 'undefined' && window.SrdCompendium && window.SrdCompendium._ready);
      const loadedCnt = (srdReady && typeof window.SrdCompendium.getLoadedEntryCount === 'function') ? window.SrdCompendium.getLoadedEntryCount() : 0;
      const dbLen = (typeof masterDb !== 'undefined' && Array.isArray(masterDb)) ? masterDb.length : 0;
      const customEntLen = (typeof character !== 'undefined' && character && character.customEntries && typeof character.customEntries === 'object') ? Object.keys(character.customEntries).length : 0;
      const cacheKey = `${srdReady ? 1 : 0}_${loadedCnt}_${(typeof window !== 'undefined' && window._srdCatalogVersion) || 0}_${dbLen}_${customEntLen}_${(typeof window !== 'undefined' && window._customClassCacheVer) || 0}_${(typeof window !== 'undefined' && window._featCatalogCacheVer) || 0}_${includeLegacyFeats() ? 1 : 0}_${_featChunkCatalogVer}`;
      if (_cachedFeatCatalogKey === cacheKey) {
        if (includeInvocations && _cachedFeatCatalogWithInv) return _cachedFeatCatalogWithInv;
        if (!includeInvocations && _cachedFeatCatalogNoInv) return _cachedFeatCatalogNoInv;
      } else {
        _cachedFeatCatalogNoInv = null;
        _cachedFeatCatalogWithInv = null;
        _cachedFeatCatalogKey = cacheKey;
      }

      const map = new Map();
      const skipPlaceholders = new Set([
        'weapon proficiency (no weapon selected)',
        'spell focus (no spell school selected)',
        'greater spell focus (no spell school selected)',
        'skill focus (not set)',
        'improved natural attack (no weapon set)'
      ]);
      const allInvs = (typeof getAllWarlockInvocations === 'function') ? getAllWarlockInvocations() : [];
      const invocationByName = new Map();
      allInvs.forEach(inv => {
        if (inv && inv.name) {
          invocationByName.set(inv.name.toLowerCase().trim(), inv);
        }
      });

      // 1. Canonical V2 SrdCompendium (464 SRD Feats, UA Flaws & Homebrew with structured prerequisites)
      if (typeof window !== 'undefined' && window.SrdCompendium && window.SrdCompendium._ready) {
        const showLegacyEditions = includeLegacyFeats();
        window.SrdCompendium.getAllLoaded(['Feat', 'Flaw', 'Homebrew', 'Special Ability']).forEach(f => {
          if (!f || !f.name) return;
          const isLegacyEdition = LEGACY_FEAT_EDITIONS.has(f.edition);
          // 3.0 / licensed feats stay out of the catalog unless the user turned the filter on (even if the chunk is in memory)
          if (isLegacyEdition && !showLegacyEditions) return;
          let k = f.name.toLowerCase().trim();
          if (!k || skipPlaceholders.has(k)) return;
          if (f.category === 'Warlock Invocation' || invocationByName.has(k)) return;
          // Same-name different feat (e.g. PHB II vs epic Two-Weapon Rend, or a 3.0 reprint): never overwrite the
          // entry already listed; list this one under its book-qualified alias, or "Name (Book)" for 3.0/licensed.
          let displayName = f.name;
          // Only imported (edition-tagged) records use this rule; core records keep their previous last-wins behaviour.
          if (f.edition && map.has(k) && map.get(k).id !== f.id) {
            const bookName = String(f.source || '').replace(/\s*p\.?\s*\d+.*$/i, '').trim();
            if (Array.isArray(f.aliases) && f.aliases[0]) displayName = f.aliases[0];
            else if (isLegacyEdition && bookName) displayName = `${f.name} (${bookName})`;
            else return;
            k = displayName.toLowerCase().trim();
            if (map.has(k)) return;
          }
          const isBoonType = (f.type === 'Homebrew' || f.type === 'Special Ability' || f.category === 'Homebrew' || (f.id && String(f.id).startsWith('pack_')));
          map.set(k, {
            ...f,
            name: displayName,
            category: f.category || (f.type === 'Homebrew' ? 'Homebrew' : (f.type === 'Special Ability' ? 'Special Ability' : 'General')),
            prereq: _prereqText(f) || (isBoonType && f.requires && Array.isArray(f.requires.feats) ? f.requires.feats.join(', ') : '-'),
            benefit: f.shortDescription || f.benefit || f.text || f.description || '',
            prereqStruct: f.prereqStruct || {}
          });
        });
      }
      // 2. Fallback from SrdCompendium.getAllLoaded() while core feat chunk is not yet loaded
      if (!(typeof window !== 'undefined' && window.SrdCompendium && typeof window.SrdCompendium.isChunkLoaded === 'function' && window.SrdCompendium.isChunkLoaded('srd_feats.json')) && typeof window !== 'undefined' && window.SrdCompendium && typeof window.SrdCompendium.getAllLoaded === 'function') {
        window.SrdCompendium.getAllLoaded().filter(i => i && (i.type === 'Feat' || i.type === 'Flaw')).forEach(f => {
          const k = (f.name || '').toLowerCase().trim();
          if (k && !skipPlaceholders.has(k) && f.category !== 'Warlock Invocation' && !invocationByName.has(k)) {
            const existing = map.get(k);
            const fPrereq = _prereqText(f);
            if (!existing) {
              map.set(k, { ...f, prereq: fPrereq || '-' });
            } else if ((!existing.prereq || existing.prereq === '-') && fPrereq && fPrereq !== '-') {
              existing.prereq = fPrereq;
              existing.prerequisites = fPrereq;
            }
          }
        });
      }
      // 2.5. Canonical V2 Splatbook / ToB Feats from RuleMaster.canonicalDictionary
      if (typeof window !== 'undefined' && window.RuleMaster && window.RuleMaster.canonicalDictionary) {
        Object.values(window.RuleMaster.canonicalDictionary).forEach(f => {
          if (!f || typeof f !== 'object' || !f.name) return;
          if (f.type !== 'Feat' && f.type !== 'Flaw') return;
          const k = f.name.toLowerCase().trim();
          if (!k || skipPlaceholders.has(k) || map.has(k)) return;
          map.set(k, {
            ...f,
            prereq: _prereqText(f) || '-',
            benefit: f.shortDescription || f.benefit || f.text || f.description || '',
            prereqStruct: f.prereqStruct || {}
          });
        });
      }
      (masterDb || []).forEach(m => {
        if (!m || !m.name) return;
        const nameStr = String(m.name).trim();
        const key = nameStr.toLowerCase();
        if (!key || skipPlaceholders.has(key)) return;

        // STRICT FILTER: Exclude equipment child items, attachments, gems, socketed enhancements, and secondary powers
        const isChildItem = m.isChild === true 
          || (m.parent && m.parent !== '-' && m.parent !== '')
          || nameStr.startsWith('↳') 
          || nameStr.includes('↳')
          || (m.role && m.role.toLowerCase().includes('secondary power'));
        if (isChildItem) return;

        // Exclude parent equipment items (items that go into body slots or physical gear)
        const isEquipSlot = m.slot && m.slot !== 'None' && m.slot !== '-' && m.slot !== '';
        if (isEquipSlot) return;

        const t = (m.type || '').toLowerCase();
        // Exclude physical equipment types and item-only active powers
        if (['weapon', 'armor', 'shield', 'ring', 'wondrous item', 'potion', 'scroll', 'wand', 'staff', 'active power'].includes(t)) {
          return;
        }

        // Strict Warlock Invocation check (even if saved in masterDb with lost category)
        const isInv = m.category === 'Warlock Invocation' || invocationByName.has(key);
        if (isInv && !includeInvocations) return;

        if (t === 'feat' || t === 'special ability' || t === 'dm grant' || t === 'homebrew' || t === 'flaw' || t === 'racial trait') {
          const existingCanonical = map.get(key);
          if (existingCanonical) {
            // Preserve canonical SRD prerequisites, category, scope, and fighter bonus flag, while merging user custom R8.6 repeatability/tags!
            if (!existingCanonical.benefit && (m.shortDescription || m.benefit || m.description)) {
              existingCanonical.benefit = m.shortDescription || m.benefit || m.description;
            }
            if (m.maxRanks !== undefined) existingCanonical.maxRanks = m.maxRanks;
            if (m.stackable !== undefined) existingCanonical.stackable = m.stackable;
            if (m.targetRepeatable !== undefined) existingCanonical.targetRepeatable = m.targetRepeatable;
            if (Array.isArray(m.featTags) && m.featTags.length > 0) existingCanonical.featTags = m.featTags;
            if (m.isFighterBonusFeat === true) existingCanonical.isFighterBonusFeat = true;
            return;
          }
          // A picked instance of a canonical @Choice feat (e.g. "Exotic Weapon Proficiency (Jovar)" saved under
          // id feat-exotic-weapon-proficiency) is character data, not a catalog definition: the canonical feat owns the choice.
          const baseKey = key.replace(/\s*\([^)]*\)\s*$/, '').trim();
          const canonicalBase = baseKey !== key ? map.get(baseKey) : null;
          if (canonicalBase && ((m.id && canonicalBase.id === m.id) || m.chosenOption || m.choice)) return;
          const canonicalInv = invocationByName.get(key);
          const isKnownFlaw = t === 'flaw' || String(m.category || '').toLowerCase() === 'flaw' || Boolean(m.ruleFlags && m.ruleFlags.isFlaw) || Number(m.slotDiff) > 0;
          map.set(key, {
            ...m,
            name: m.name,
            type: isKnownFlaw ? 'Flaw' : (m.type || 'Feat'),
            category: isInv
              ? 'Warlock Invocation'
              : (t === 'special ability' ? 'Special Ability' : ((t === 'dm grant' || t === 'homebrew') ? 'Homebrew' : (isKnownFlaw ? 'Flaw' : (m.category || 'General')))),
            slotDiff: isKnownFlaw ? (Number(m.slotDiff) || 1) : (m.slotDiff || 0),
            prereq: (canonicalInv ? (_prereqText(canonicalInv) || `Warlock Level ${canonicalInv.minLevel || 1}`) : null) || _prereqText(m) || '-',
            source: m.source || 'Master DB',
            benefit: m.shortDescription || m.benefit || m.text || m.description || ''
          });
        }
      });
      if (typeof character !== 'undefined' && character && character.customEntries && typeof character.customEntries === 'object') {
        Object.values(character.customEntries).forEach(ce => {
          if (!ce || !ce.name) return;
          const tLow = String(ce.type || '').toLowerCase();
          const bpLow = String(ce.blueprint || '').toLowerCase();
          if (bpLow !== 'feat' && !['feat', 'flaw', 'homebrew', 'special ability', 'racial trait'].includes(tLow)) return;
          const k = String(ce.name).toLowerCase().trim();
          if (!k || skipPlaceholders.has(k)) return;
          const isKnownFlaw = Boolean(ce.drawback || tLow === 'flaw' || String(ce.category || '').toLowerCase() === 'flaw' || (ce.ruleFlags && ce.ruleFlags.isFlaw) || Number(ce.slotDiff) > 0);
          const prev = map.get(k) || {};
          map.set(k, {
            ...prev,
            ...ce,
            name: ce.name,
            type: isKnownFlaw ? 'Flaw' : (ce.type || prev.type || 'Feat'),
            category: isKnownFlaw ? 'Flaw' : (ce.category || prev.category || 'General'),
            slotDiff: isKnownFlaw ? (Number(ce.slotDiff) || 1) : (ce.slotDiff ?? prev.slotDiff ?? 0),
            prereq: _prereqText(ce) || _prereqText(prev) || '-',
            benefit: ce.shortDescription || ce.benefit || ce.text || ce.description || prev.benefit || ''
          });
        });
      }
      if (includeInvocations) {
        allInvs.forEach(inv => {
          const k = (inv.name || '').toLowerCase().trim();
          if (k && !map.has(k)) {
            map.set(k, {
              ...inv,
              category: 'Warlock Invocation',
              prereq: _prereqText(inv) || (`Warlock Level ${inv.minLevel || 1}`)
            });
          }
        });
      }
      const showLegacy = includeLegacyFeats();
      const resultArr = Array.from(map.values()).filter(f => showLegacy || !LEGACY_FEAT_EDITIONS.has(f && f.edition));
      if (includeInvocations) {
        _cachedFeatCatalogWithInv = resultArr;
      } else {
        _cachedFeatCatalogNoInv = resultArr;
      }
      return resultArr;
    }

    function openFeatPickerModal(forLevelUp = false, opts = null) {
      if (!(opts && opts.forceLegacy) && window.CalmModals && typeof window.CalmModals.isCalmActive === 'function' && window.CalmModals.isCalmActive() && typeof window.CalmModals.openFeatPickerModal === 'function') {
        window.CalmModals.openFeatPickerModal({ levelIdx: null, category: null, locked: null, forLevelUp: Boolean(forLevelUp) });
        return;
      }
      isFeatPickerForLevelUp = !!forLevelUp;
      const modal = document.getElementById('feat-picker-modal');
      if (!modal) return;
      const titleEl = document.getElementById('feat-picker-modal-title');
      if (titleEl) {
        titleEl.textContent = isFeatPickerForLevelUp ? 'Select Feat for Level Up' : 'Select & Learn Feat';
      }
      const searchEl = document.getElementById('feat-picker-search');
      if (searchEl) searchEl.value = '';
      renderFeatPickerList();
      modal.classList.remove('hidden');
    }

    function closeFeatPickerModal() {
      const modal = document.getElementById('feat-picker-modal');
      if (modal) modal.classList.add('hidden');
    }

    function renderFeatPickerList() {
      _featListRefresher = renderFeatPickerList;
      const listEl = document.getElementById('feat-picker-list');
      if (!listEl) return;
      listEl.innerHTML = '';

      const query = (document.getElementById('feat-picker-search')?.value || '').toLowerCase().trim();
      const cat = document.getElementById('feat-picker-category')?.value || 'All';
      const catalog = getCombinedFeatCatalog();

      const ownedSet = new Set([
        ...(character.feats || []).map(f => (typeof f === 'string' ? f : f.name).toLowerCase().trim()),
        ...(character.specialAbilities || []).map(a => (typeof a === 'string' ? a : a.name).toLowerCase().trim())
      ]);

      const filtered = catalog.filter(f => {
        const matchQuery = !query || matchesFeatSearchQuery(f, query);
        const matchCat = cat === 'All' || (f.category || '').toLowerCase().includes(cat.toLowerCase());
        return matchQuery && matchCat;
      });

      if (filtered.length === 0) {
        listEl.innerHTML = `<div class="p-4 text-center text-slate-400 italic bg-slate-950/60 rounded-xl border border-slate-800">No feats matched your search. You can define a custom feat below or fetch with Rule Master.</div>`;
        return;
      }

      const totalFiltered = filtered.length;
      const displayFiltered = (!query && totalFiltered > 60) ? filtered.slice(0, 60) : filtered;

      displayFiltered.forEach(f => {
        const isOwned = ownedSet.has(f.name.toLowerCase().trim());
        const pEval = typeof checkFeatPrerequisites === 'function' ? checkFeatPrerequisites(f) : { allMet: true, isAlreadyKnownFromClass: false };
        const isClassKnown = Boolean(pEval && pEval.isAlreadyKnownFromClass);
        const isQualified = Boolean(pEval.allMet !== false && !isClassKnown);
        const isFlaw = (f.category === 'Flaw' || f.name.toLowerCase().startsWith('flaw:'));
        const isRacial = (f.category === 'Racial Trait' || (f.type && f.type.toLowerCase().includes('racial')));
        const lvl1Only = (isFlaw || isRacial || (f.prereq && f.prereq.toLowerCase().includes('1st level')));
        const charLvl = character ? (character.level || 1) : 1;

        const itemDiv = document.createElement('div');
        itemDiv.className = `p-3 rounded-xl border transition flex items-start justify-between gap-3 ${isOwned ? 'bg-slate-900/40 border-emerald-800/50' : (isQualified ? 'bg-slate-950/80 border-slate-800 hover:border-purple-500/60' : 'bg-slate-950/40 border-slate-800/70 opacity-75')}`;
        itemDiv.innerHTML = `
          <div class="space-y-1 flex-1">
            <div class="flex flex-wrap items-center gap-2">
              <span class="font-bold text-white text-xs">${UI.escapeHtml(f.name)}</span>
              <span class="badge ${isFlaw ? 'bg-rose-950 text-rose-300 border border-rose-800' : (isRacial ? 'bg-teal-950 text-teal-300 border border-teal-800' : 'bg-purple-950 text-purple-300 border border-purple-800')} text-[10px]">${UI.escapeHtml(f.category || 'General')}</span>
              <span class="text-[10px] text-slate-400 font-mono">📚 ${UI.escapeHtml(f.source || 'PHB')}</span>
              ${lvl1Only ? `<span class="badge bg-amber-950 text-amber-300 border border-amber-700/80 text-[10px] font-bold">⚠️ 1st Level Only</span>` : ''}
              ${f.prereq && f.prereq !== '-' ? `<span class="text-[10px] ${isQualified ? 'text-emerald-400' : 'text-rose-400 font-bold'} font-mono">Prereq: ${UI.escapeHtml(f.prereq)} ${isQualified ? '✓' : '✗'}</span>` : ''}
            </div>
            <p class="text-[11px] text-slate-300 leading-relaxed">${UI.escapeHtml(f.benefit || '')}</p>
          </div>
          <div class="shrink-0">
            ${isOwned && !isFeatPickerForLevelUp
              ? `<span class="px-2.5 py-1 rounded-lg bg-emerald-950 text-emerald-400 border border-emerald-800 text-[10px] font-bold inline-block">✅ Owned</span>`
              : (!isQualified
                ? `<button disabled type="button" title="Prerequisites not met" class="px-3 py-1.5 rounded-lg bg-slate-800 text-rose-300/80 border border-rose-800/50 font-bold text-xs opacity-60 cursor-not-allowed whitespace-nowrap">🔒 Prereqs Not Met</button>`
                : `<button data-action="progression:select-feat-from-picker" data-feat-name="${UI.escapeAttr(f.name || '')}" class="px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs shadow transition whitespace-nowrap">
                    ${isFeatPickerForLevelUp ? '⬆️ Select for Level' : '➕ Learn'}
                  </button>`)
            }
          </div>
        `;
        listEl.appendChild(itemDiv);
      });

      if (!query && totalFiltered > 60) {
        const foot = document.createElement('div');
        foot.className = 'p-3 text-center text-xs text-slate-400 bg-slate-950/60 border border-slate-800 rounded-xl my-2 font-mono';
        foot.textContent = `Showing top 60 of ${totalFiltered} entries — use search or filters above to narrow results`;
        listEl.appendChild(foot);
      }
    }

    async function selectFeatFromPicker(featName) {
      const catalog = getCombinedFeatCatalog();
      const entry = catalog.find(c => c.name.toLowerCase() === featName.toLowerCase()) || {
        name: featName,
        category: 'General',
        source: 'D&D 3.5e',
        benefit: ''
      };
      const isBoonEntry = (entry.category === 'Homebrew' || entry.category === 'DM Grant');
      if (!isBoonEntry && typeof checkFeatPrerequisites === 'function') {
        const pEval = checkFeatPrerequisites(entry);
        if (pEval && !pEval.allMet) {
          if (typeof showDiceTopToast === 'function') {
            showDiceTopToast({
              title: 'Prerequisites Not Met',
              desc: `Prerequisites not met for "${entry.name}" (${pEval.rawPrereq || 'Missing Prerequisite'}).`,
              type: 'warning'
            });
          }
          return;
        }
      }

      const isFlaw = (entry.category === 'Flaw' || entry.name.toLowerCase().startsWith('flaw:'));
      const isRacial = (entry.category === 'Racial Trait' || (entry.type && entry.type.toLowerCase().includes('racial')));

      if (isFeatPickerForQuickLevel) {
        const nameInput = document.getElementById('quick-feat-name');
        if (nameInput) nameInput.value = entry.name;
        const benefitInput = document.getElementById('quick-feat-benefit');
        if (benefitInput) benefitInput.value = entry.benefit || '';
        const catSel = document.getElementById('quick-feat-category');
        if (catSel) {
          if (entry.category === 'Homebrew' || entry.category === 'DM Grant') {
            catSel.value = 'Homebrew';
          } else if (entry.category === 'Flaw') {
            catSel.value = 'Flaw';
          } else if (entry.category === 'Special Ability') {
            catSel.value = 'Special Ability';
          } else if (entry.category === 'Racial Trait') {
            catSel.value = 'Racial Trait';
          } else if (entry.category === 'Fighter' || entry.category === 'Martial' || (entry.category || '').toLowerCase().includes('bonus')) {
            if (catSel.value !== 'Racial Trait') {
              catSel.value = 'Class Bonus Feat';
            }
          }
        }
        isFeatPickerForQuickLevel = false;
        closeFeatPickerModal();
        return;
      }

      if (isFeatPickerForLevelUp) {
        if (typeof levelUpModalFeatSlots !== 'undefined' && levelUpModalFeatSlots[activeFeatPickerSlotIndex]) {
          levelUpModalFeatSlots[activeFeatPickerSlotIndex].name = entry.name;
          levelUpModalFeatSlots[activeFeatPickerSlotIndex].benefit = entry.benefit || '';
          if (entry.category === 'Homebrew' || entry.category === 'DM Grant') {
            levelUpModalFeatSlots[activeFeatPickerSlotIndex].category = 'Homebrew';
          } else if (entry.category === 'Flaw') {
            levelUpModalFeatSlots[activeFeatPickerSlotIndex].category = 'Flaw';
          } else if (entry.category === 'Fighter' || entry.category === 'Martial') {
            if (levelUpModalFeatSlots[activeFeatPickerSlotIndex].category !== 'Racial Trait') {
              levelUpModalFeatSlots[activeFeatPickerSlotIndex].category = 'Class Bonus Feat';
            }
          } else if (entry.category === 'Special Ability') {
            levelUpModalFeatSlots[activeFeatPickerSlotIndex].category = 'Special Ability';
          } else if (entry.category === 'Racial Trait') {
            levelUpModalFeatSlots[activeFeatPickerSlotIndex].category = 'Racial Trait';
          }
          if (typeof renderLevelUpFeatSlots === 'function') renderLevelUpFeatSlots();
        }
        closeFeatPickerModal();
        return;
      }

      if (character.level > 1 && isFlaw) {
        const proceed = (await DnDUI.confirm(`⚠️ Per D&D 3.5e Unearthed Arcana RAW, Flaws may only be selected at 1st level during character creation. Your current character level is ${character.level}.\n\nDo you still want to add the flaw "${entry.name}"?`));
        if (!proceed) return;
      }

      if (character.level > 1 && isRacial) {
        const proceed = (await DnDUI.confirm(`⚠️ Racial traits are normally determined at 1st level. Your current level is ${character.level}.\n\nDo you still want to add "${entry.name}"?`));
        if (!proceed) return;
      }

      learnFeatObject(entry);
      renderFeatPickerList();
      saveStateToStorage(true);
      renderAll();

      if (isFlaw) {
        if (typeof showDiceTopToast === 'function') {
          showDiceTopToast({
            icon: '🎖️',
            title: `Flaw Taken: ${entry.name} (+1 Bonus Feat Unlocked)`,
            desc: 'Per D&D 3.5e Unearthed Arcana rules, taking this flaw grants 1 extra bonus feat.'
          });
        }
      } else if (isRacial && (entry.grantsBonusFeat || entry.name.toLowerCase().includes('bonus feat'))) {
        showToast(`🧬 Racial trait "${entry.name}" added!\n\n🎖️ This trait grants 1 extra bonus feat. Please select your bonus feat from the list.`, 'info', { wrap: true });
      }
    }

    function learnFeatObject(entry) {
      if (!entry || !entry.name) return;
      const clean = entry.name.toLowerCase().trim();
      const parenMatch = String(entry.name || '').match(/\(([^)]+)\)\s*$/);
      const resolvedChoiceVal = entry.chosenOption || entry.choice || (Array.isArray(entry.choices) && entry.choices[0]?.value) || (parenMatch ? parenMatch[1].trim() : '');
      const clonedChoices = Array.isArray(entry.choices)
        ? JSON.parse(JSON.stringify(entry.choices)).map((ch, idx) => (idx === 0 && resolvedChoiceVal) ? { ...ch, value: resolvedChoiceVal } : ch)
        : [];
      const v2Extras = {
        ...(entry.id ? { id: entry.id } : {}),
        schemaVersion: 3,
        ...(entry.action ? { action: entry.action } : {}),
        ...(entry.actionType ? { actionType: entry.actionType } : {}),
        ...(entry.range ? { range: entry.range } : {}),
        ...(entry.save ? { save: entry.save } : {}),
        ...(entry.dcFormula ? { dcFormula: entry.dcFormula } : {}),
        ...(entry.recharge ? { recharge: entry.recharge } : {}),
        ...(entry.rechargeDice ? { rechargeDice: entry.rechargeDice } : {}),
        ...(entry.pack ? { pack: JSON.parse(JSON.stringify(entry.pack)) } : {}),
        ...(entry.requires ? { requires: JSON.parse(JSON.stringify(entry.requires)) } : {}),
        effects: Array.isArray(entry.effects) ? JSON.parse(JSON.stringify(entry.effects)) : [],
        defenses: Array.isArray(entry.defenses) ? JSON.parse(JSON.stringify(entry.defenses)) : [],
        resources: Array.isArray(entry.resources) ? JSON.parse(JSON.stringify(entry.resources)) : [],
        modes: Array.isArray(entry.modes) ? JSON.parse(JSON.stringify(entry.modes)) : [],
        grants: Array.isArray(entry.grants) ? JSON.parse(JSON.stringify(entry.grants)) : [],
        choices: clonedChoices,
        ...(resolvedChoiceVal ? { choice: resolvedChoiceVal, chosenOption: resolvedChoiceVal } : {}),
        ruleFlags: entry.ruleFlags ? JSON.parse(JSON.stringify(entry.ruleFlags)) : {},
        tacticalBadges: Array.isArray(entry.tacticalBadges) ? JSON.parse(JSON.stringify(entry.tacticalBadges)) : []
      };

      if ((entry.category || '').toLowerCase() === 'special ability') {
        if (!Array.isArray(character.specialAbilities)) character.specialAbilities = [];
        const existingIdx = character.specialAbilities.findIndex(a => (typeof a === 'string' ? a : a.name).toLowerCase().trim() === clean);
        const saPayload = {
          ...v2Extras,
          name: entry.name,
          type: entry.type || 'Special Ability',
          source: entry.source || 'D&D 3.5e',
          category: 'Special Ability',
          benefit: entry.benefit || ''
        };
        if (existingIdx === -1) {
          character.specialAbilities.push(saPayload);
        } else {
          character.specialAbilities[existingIdx] = typeof character.specialAbilities[existingIdx] === 'object'
            ? { ...character.specialAbilities[existingIdx], ...saPayload }
            : saPayload;
        }
      } else {
        if (!Array.isArray(character.feats)) character.feats = [];
        const exists = character.feats.some(f => (typeof f === 'string' ? f : f.name).toLowerCase().trim() === clean);
        if (!exists) {
          character.feats.push({
            ...v2Extras,
            name: entry.name,
            source: entry.source || 'D&D 3.5e',
            category: entry.category || 'General',
            benefit: entry.benefit || ''
          });
          // Toughness immediate +3 HP support
          if (clean === 'toughness' && character.hp) {
            if (character.hp.baseMax === undefined) character.hp.baseMax = (Number(character.hp.max) || 44) - (Number(character.hp.conBonusHp) || 0);
            character.hp.baseMax = (Number(character.hp.baseMax) || 0) + 3;
            character.hp.max = (Number(character.hp.baseMax) || 0) + (Number(character.hp.conBonusHp) || 0);
            character.hp.current = (Number(character.hp.current) || 0) + 3;
          }
        }
      }

      // Also ensure it is present in Master DB for universal reference
      if (Array.isArray(masterDb)) {
        const inDb = masterDb.some(m => (m.name || '').toLowerCase().trim() === clean);
        if (!inDb) {
          masterDb.push({
            ...v2Extras,
            name: entry.name,
            type: (entry.category === 'Special Ability') ? 'Special Ability' : 'Feat',
            slot: 'None',
            prereq: entry.prereq || '-',
            source: entry.source || 'D&D 3.5e',
            benefit: entry.benefit || '',
            description: entry.description || entry.benefit || '',
            bonusType: 'Untyped',
            role: (entry.category === 'Special Ability') ? 'Offense / Special Ability' : 'Offense / Feat'
          });
        }
      }
    }

    function addCustomFeatFromPicker() {
      const name = (document.getElementById('custom-feat-name')?.value || '').trim();
      const category = document.getElementById('custom-feat-cat')?.value || 'General';
      const source = (document.getElementById('custom-feat-source')?.value || 'D&D 3.5e').trim();
      const benefit = (document.getElementById('custom-feat-benefit')?.value || '').trim();
      if (!name) {
        showToast('Please enter a Feat or Ability name.', 'error', { wrap: true });
        return;
      }
      const entry = { name, category, source, benefit, prereq: '-' };

      if (isFeatPickerForQuickLevel) {
        const nameInput = document.getElementById('quick-feat-name');
        if (nameInput) nameInput.value = name;
        const benefitInput = document.getElementById('quick-feat-benefit');
        if (benefitInput) benefitInput.value = benefit;
        const catSel = document.getElementById('quick-feat-category');
        if (catSel) {
          if (category === 'Homebrew' || category === 'DM Grant') {
            catSel.value = 'Homebrew';
          } else if (category === 'Flaw') {
            catSel.value = 'Flaw';
          } else if (category === 'Special Ability') {
            catSel.value = 'Special Ability';
          } else if (category === 'Racial Trait') {
            catSel.value = 'Racial Trait';
          } else if (category === 'Fighter' || category === 'Martial' || (category || '').toLowerCase().includes('bonus')) {
            catSel.value = 'Class Bonus Feat';
          }
        }
        document.getElementById('custom-feat-name').value = '';
        document.getElementById('custom-feat-benefit').value = '';
        isFeatPickerForQuickLevel = false;
        closeFeatPickerModal();
        return;
      }

      if (isFeatPickerForLevelUp) {
        if (typeof levelUpModalFeatSlots !== 'undefined' && levelUpModalFeatSlots[activeFeatPickerSlotIndex]) {
          levelUpModalFeatSlots[activeFeatPickerSlotIndex].name = name;
          levelUpModalFeatSlots[activeFeatPickerSlotIndex].benefit = benefit;
          if (typeof renderLevelUpFeatSlots === 'function') renderLevelUpFeatSlots();
        }
        closeFeatPickerModal();
        return;
      }
      learnFeatObject(entry);
      document.getElementById('custom-feat-name').value = '';
      document.getElementById('custom-feat-benefit').value = '';
      renderFeatPickerList();
      saveStateToStorage(true);
      renderAll();
    }

    // ====================================================
    // 🎖️ QUICK LEVEL FEAT & ABILITY ADDER (Masaüstü & Tablo Desteği)
    // ====================================================
    function getAvailableExoticWeapons() {
      const set = new Set([
        "Bastard Sword", "Dwarven Waraxe", "Whip", "Spiked Chain", "Dire Flail", "Two-Bladed Sword", 
        "Orc Double Axe", "Gnome Hooked Hammer", "Bolas", "Hand Crossbow", "Repeating Heavy Crossbow", 
        "Repeating Light Crossbow", "Shuriken", "Net", "Jovar", "Kusari-Gama", "Kama", "Nunchaku", "Sai", "Siangham"
      ]);
      const filterFn = (typeof isBaseMundaneWeaponEntry === 'function')
        ? isBaseMundaneWeaponEntry
        : (window.isBaseMundaneWeaponEntry || (() => true));
      const resolveFn = (typeof resolveBaseWeaponName === 'function')
        ? resolveBaseWeaponName
        : (window.resolveBaseWeaponName || (w => (w.name || '').replace(/^↳\s*/, '').replace(/\(.*?\)/g, '').trim()));

      if (window.SrdCompendium && typeof window.SrdCompendium.getByType === 'function') {
        window.SrdCompendium.getByType('Weapon').forEach(item => {
          if (item && filterFn(item)) {
            const cat = String(item.category || '').toLowerCase();
            const sub = String(item.subcategory || item.proficiency || '').toLowerCase();
            if (cat === 'exotic' || sub.includes('exotic')) {
              const baseName = resolveFn(item);
              if (baseName && filterFn(baseName)) set.add(baseName);
            }
          }
        });
      }
      if (typeof masterDb !== 'undefined' && Array.isArray(masterDb)) {
        masterDb.forEach(item => {
          if (item && (item.type === 'Weapon' || item.category === 'Weapon') && filterFn(item)) {
            const sub = (item.subcategory || item.proficiency || item.slot || '').toLowerCase();
            const desc = (item.desc || item.description || item.benefit || '').toLowerCase();
            const cat = String(item.category || '').toLowerCase();
            if (cat === 'exotic' || sub.includes('exotic') || desc.includes('exotic weapon')) {
              const baseName = resolveFn(item);
              if (baseName && filterFn(baseName)) set.add(baseName);
            }
          }
        });
      }
      return Array.from(set).sort((a, b) => a.localeCompare(b));
    }

    function getAvailableTargetWeapons(isExoticOrMode = false) {
      const mode = typeof isExoticOrMode === 'string'
        ? isExoticOrMode
        : (isExoticOrMode ? 'exotic' : 'all');
      if (mode === 'exotic') return getAvailableExoticWeapons();
      const getSrdFn = (typeof getSrdWeaponNames === 'function')
        ? getSrdWeaponNames
        : (window.getSrdWeaponNames || (() => []));
      const filterFn = (typeof isBaseMundaneWeaponEntry === 'function')
        ? isBaseMundaneWeaponEntry
        : (window.isBaseMundaneWeaponEntry || (() => true));
      const resolveFn = (typeof resolveBaseWeaponName === 'function')
        ? resolveBaseWeaponName
        : (window.resolveBaseWeaponName || (w => (w.name || '').replace(/^↳\s*/, '').replace(/\(.*?\)/g, '').trim()));

      const set = new Set(getSrdFn(mode));
      if (mode === 'all' && typeof masterDb !== 'undefined' && Array.isArray(masterDb)) {
        masterDb.forEach(item => {
          if (item && (item.type === 'Weapon' || item.category === 'Weapon') && filterFn(item)) {
            const baseName = resolveFn(item);
            if (baseName && filterFn(baseName)) set.add(baseName);
          }
        });
      }
      return Array.from(set).sort((a, b) => a.localeCompare(b));
    }

    function getWeaponDisplayMeta(wName) {
      if (!wName) return '';
      const lower = String(wName).toLowerCase().trim();
      let found = null;
      if (window.SrdCompendium && typeof window.SrdCompendium.getByType === 'function') {
        const list = window.SrdCompendium.getByType('Weapon') || [];
        found = list.find(w => w && String(w.name || '').toLowerCase().trim() === lower);
      }
      if (!found && window.SrdCompendium && typeof window.SrdCompendium.getAllLoaded === 'function') {
        found = window.SrdCompendium.getAllLoaded().find(w => w && w.type === 'Weapon' && String(w.name || '').toLowerCase().trim() === lower);
      }
      if (!found && typeof masterDb !== 'undefined' && Array.isArray(masterDb)) {
        found = masterDb.find(w => w && (w.type === 'Weapon' || w.category === 'Weapon') && String(w.name || '').toLowerCase().trim() === lower);
      }
      if (!found) return '';
      const parts = [];
      if (found.category) parts.push(found.category);
      const dmg = found.weapon?.damageDice || found.damage || found.dice;
      if (dmg) parts.push(dmg);
      const critR = found.critRange && found.critRange < 20 ? `${found.critRange}-20` : '20';
      const critM = found.critMult ? `x${found.critMult}` : 'x2';
      if (found.critRange || found.critMult) parts.push(`${critR}/${critM}`);
      return parts.join(' • ');
    }
    window.getWeaponDisplayMeta = getWeaponDisplayMeta;

    function renderQuickFeatTargetSpotlightResults(filterText = '', weaponModeOrExotic = false, currentTarget = '') {
      const resultsEl = document.getElementById('quick-feat-target-spotlight-results');
      const badgeContainer = document.getElementById('quick-feat-target-active-badge-container');
      if (!resultsEl) return;

      const weaponMode = typeof weaponModeOrExotic === 'string'
        ? weaponModeOrExotic
        : (weaponModeOrExotic ? 'exotic' : 'all');
      const isExotic = weaponMode === 'exotic';
      const q = String(filterText || '').toLowerCase().trim();
      const resolveFn = (typeof resolveBaseWeaponName === 'function')
        ? resolveBaseWeaponName
        : (window.resolveBaseWeaponName || (w => (w.name || '').replace(/\+\d+/g, '').replace(/\(.*?\)/g, '').trim()));

      const allWeapons = getAvailableTargetWeapons(weaponMode);
      const charWeps = (character.weapons || []).map(w => resolveFn(w)).filter(Boolean);
      const equippedWeapons = [...new Set(charWeps.filter(cw => allWeapons.some(aw => aw.toLowerCase() === cw.toLowerCase())))];
      const compendiumWeapons = allWeapons.filter(aw => !equippedWeapons.some(ew => ew.toLowerCase() === aw.toLowerCase()));

      const filteredEquipped = q ? equippedWeapons.filter(w => w.toLowerCase().includes(q)) : equippedWeapons;
      const filteredCompendium = q ? compendiumWeapons.filter(w => w.toLowerCase().includes(q)) : compendiumWeapons;

      // Render Selected Weapon Badge
      if (badgeContainer) {
        if (currentTarget) {
          const meta = getWeaponDisplayMeta(currentTarget);
          badgeContainer.innerHTML = `
            <div class="flex items-center justify-between px-2.5 py-1.5 bg-amber-950/70 border border-amber-600/70 rounded-lg text-xs text-amber-200 shadow-sm">
              <div class="flex items-center gap-1.5 min-w-0">
                <span class="text-amber-400 font-bold text-[10px] uppercase tracking-wide">Selected:</span>
                <span class="font-extrabold text-white truncate">${UI.escapeHtml(currentTarget)}</span>
                ${meta ? `<span class="text-[10px] px-1.5 rounded bg-amber-900/80 text-amber-300 font-mono">${UI.escapeHtml(meta)}</span>` : ''}
              </div>
              <button type="button" data-action="progression:clear-quick-feat-target" class="text-[10px] text-amber-400 hover:text-white underline cursor-pointer ml-2 shrink-0">Change</button>
            </div>
          `;
        } else {
          badgeContainer.innerHTML = `
            <div class="px-2 py-1 text-[10px] text-amber-400/80 italic flex items-center gap-1">
              <span>⚠️</span>
              <span>Please pick a weapon below to apply this feat to.</span>
            </div>
          `;
        }
      }

      if (filteredEquipped.length === 0 && filteredCompendium.length === 0) {
        resultsEl.innerHTML = `
          <div class="p-3 text-center text-slate-400 text-xs">
            No matching base weapon found for "<strong>${UI.escapeHtml(q)}</strong>".
          </div>
        `;
        return;
      }

      let html = '';

      if (filteredEquipped.length > 0) {
        html += `
          <div class="px-2 py-1 text-[10px] font-bold text-amber-300 uppercase tracking-wider flex items-center justify-between bg-slate-900/90 rounded">
            <span>⚔️ Equipped / Inventory Weapons</span>
            <span class="text-slate-400 font-mono">${filteredEquipped.length}</span>
          </div>
        `;
        filteredEquipped.forEach(w => {
          const isSel = (currentTarget || '').toLowerCase() === w.toLowerCase();
          const meta = getWeaponDisplayMeta(w);
          html += `
            <button type="button" data-action="progression:select-quick-feat-target" data-weapon="${String(w || '').replace(/"/g, '&quot;')}" class="w-full text-left p-1.5 rounded-lg ${isSel ? 'bg-amber-950/90 border border-amber-500 text-amber-200' : 'bg-slate-900/50 hover:bg-amber-950/40 border border-transparent text-slate-200'} transition flex items-center justify-between gap-2 group cursor-pointer active:scale-[0.99]">
              <div class="flex items-center gap-1.5 min-w-0">
                <span class="font-bold text-white text-xs group-hover:text-amber-200 truncate">${UI.escapeHtml(w)}</span>
                <span class="text-[10px] px-1.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-700/60 font-bold shrink-0">Equipped</span>
                ${meta ? `<span class="text-[10px] px-1.5 rounded bg-slate-950 text-slate-400 font-mono shrink-0">${UI.escapeHtml(meta)}</span>` : ''}
              </div>
              ${isSel ? '<span class="text-xs text-amber-400 font-bold shrink-0">Selected ✓</span>' : '<span class="text-xs text-slate-500 group-hover:text-amber-300 font-bold shrink-0">Select ➔</span>'}
            </button>
          `;
        });
      }

      if (filteredCompendium.length > 0) {
        html += `
          <div class="px-2 py-1 text-[10px] font-bold text-purple-300 uppercase tracking-wider flex items-center justify-between bg-slate-900/90 rounded mt-1">
            <span>${isExotic ? '🗡️ D&D 3.5e Exotic Weapon Compendium' : '📚 All D&D 3.5e Base Weapons'}</span>
            <span class="text-slate-400 font-mono">${filteredCompendium.length}</span>
          </div>
        `;
        filteredCompendium.forEach(w => {
          const isSel = (currentTarget || '').toLowerCase() === w.toLowerCase();
          const meta = getWeaponDisplayMeta(w);
          html += `
            <button type="button" data-action="progression:select-quick-feat-target" data-weapon="${String(w || '').replace(/"/g, '&quot;')}" class="w-full text-left p-1.5 rounded-lg ${isSel ? 'bg-amber-950/90 border border-amber-500 text-amber-200' : 'bg-slate-900/50 hover:bg-purple-950/40 border border-transparent hover:border-purple-600/50 text-slate-200'} transition flex items-center justify-between gap-2 group cursor-pointer active:scale-[0.99]">
              <div class="flex items-center gap-1.5 min-w-0">
                <span class="font-bold text-white text-xs group-hover:text-purple-200 truncate">${UI.escapeHtml(w)}</span>
                ${meta ? `<span class="text-[10px] px-1.5 rounded bg-slate-950 text-slate-400 font-mono shrink-0">${UI.escapeHtml(meta)}</span>` : ''}
              </div>
              ${isSel ? '<span class="text-xs text-amber-400 font-bold shrink-0">Selected ✓</span>' : '<span class="text-xs text-slate-500 group-hover:text-purple-300 font-bold shrink-0">Select ➔</span>'}
            </button>
          `;
        });
      }

      resultsEl.innerHTML = html;
    }
    window.renderQuickFeatTargetSpotlightResults = renderQuickFeatTargetSpotlightResults;

    window.selectQuickFeatTargetWeapon = function(wName) {
      const select = document.getElementById('quick-feat-target-select');
      if (select) {
        let opt = Array.from(select.options).find(o => o.value.toLowerCase() === (wName || '').toLowerCase());
        if (!opt && wName) {
          opt = document.createElement('option');
          opt.value = wName;
          opt.textContent = wName;
          select.appendChild(opt);
        }
        select.value = wName || '';
      }
      const clearBtn = document.getElementById('quick-feat-target-spotlight-clear-btn');
      if (clearBtn) clearBtn.classList.toggle('hidden', !wName);

      onQuickFeatTargetSelectChange(wName);

      const curNameVal = document.getElementById('quick-feat-name')?.value || '';
      const cfg = (typeof UI === 'object' && typeof UI?.resolveV3ChoiceConfig === 'function') ? UI.resolveV3ChoiceConfig(curNameVal) : null;
      const weaponMode = cfg?.weaponMode || (/exotic weapon proficiency/i.test(curNameVal) ? 'exotic' : 'all');
      const searchInput = document.getElementById('quick-feat-target-spotlight-input');
      renderQuickFeatTargetSpotlightResults(searchInput ? searchInput.value : '', weaponMode, wName);
    };

    window.clearQuickFeatTargetSelection = function() {
      window.selectQuickFeatTargetWeapon('');
      const searchInput = document.getElementById('quick-feat-target-spotlight-input');
      if (searchInput) {
        searchInput.value = '';
        searchInput.focus();
      }
    };

    function updateQuickFeatTargetSelector(featName) {
      const container = document.getElementById('quick-feat-target-container');
      const select = document.getElementById('quick-feat-target-select');
      const titleEl = document.getElementById('quick-feat-target-title');
      const iconEl = document.getElementById('quick-feat-target-icon');
      if (!container || !select) return;

      const t = String(featName || '').trim();
      if (!t) {
        container.classList.add('hidden');
        return;
      }

      const cfg = (typeof UI === 'object' && typeof UI?.resolveV3ChoiceConfig === 'function')
        ? UI.resolveV3ChoiceConfig(t, select.value || '')
        : null;

      if (!cfg) {
        container.classList.add('hidden');
        return;
      }

      const currentTarget = cfg.currentTarget || '';
      if (titleEl) titleEl.textContent = cfg.title;
      if (iconEl) iconEl.textContent = cfg.icon;
      select.setAttribute('data-change-action', 'progression:quick-feat-target-select');

      let spotlightWrapper = document.getElementById('quick-feat-target-spotlight-wrapper');

      if (cfg.isSpotlightWeapon) {
        const weaponMode = cfg.weaponMode || 'all';
        select.style.display = 'none';
        select.classList.add('hidden');
        select.innerHTML = `<option value="">${UI.escapeHtml(cfg.placeholder)}</option>`;

        const allWeapons = getAvailableTargetWeapons(weaponMode);
        allWeapons.forEach(w => {
          const opt = document.createElement('option');
          opt.value = w;
          opt.textContent = w;
          if (currentTarget.toLowerCase() === w.toLowerCase()) opt.selected = true;
          select.appendChild(opt);
        });
        select.value = currentTarget;

        if (!spotlightWrapper) {
          spotlightWrapper = document.createElement('div');
          spotlightWrapper.id = 'quick-feat-target-spotlight-wrapper';
          spotlightWrapper.className = 'space-y-2 mt-1.5';
          container.appendChild(spotlightWrapper);
        }
        spotlightWrapper.style.display = 'block';

        spotlightWrapper.innerHTML = `
          <div class="relative flex items-center">
            <span class="absolute left-2.5 text-slate-400 text-xs pointer-events-none">🔍</span>
            <input type="text" id="quick-feat-target-spotlight-input"
              placeholder="Type weapon name (e.g. Longsword, Greatsword, Scimitar)..."
              class="w-full bg-slate-950 border border-amber-500/70 focus:border-amber-400 rounded-lg pl-8 pr-7 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-amber-400 font-medium transition"
              autocomplete="off">
            <button type="button" id="quick-feat-target-spotlight-clear-btn" data-action="progression:clear-quick-feat-target" class="absolute right-2 text-slate-400 hover:text-white text-xs font-bold transition cursor-pointer ${currentTarget ? '' : 'hidden'}" title="Clear selection">&times;</button>
          </div>
          <div id="quick-feat-target-active-badge-container"></div>
          <div id="quick-feat-target-spotlight-results" class="max-h-52 overflow-y-auto space-y-1 p-1 bg-slate-950/70 border border-slate-800 rounded-lg custom-scroll text-xs"></div>
        `;

        const searchInput = document.getElementById('quick-feat-target-spotlight-input');
        if (searchInput) {
          searchInput.addEventListener('input', (e) => {
            renderQuickFeatTargetSpotlightResults(e.target.value, weaponMode, select.value);
          });
          searchInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              const firstBtn = document.querySelector('#quick-feat-target-spotlight-results button');
              if (firstBtn) firstBtn.click();
            }
          });
        }

        renderQuickFeatTargetSpotlightResults('', weaponMode, currentTarget);
        if (window.SrdCompendium && typeof window.SrdCompendium.ensureTypesLoaded === 'function') {
          window.SrdCompendium.ensureTypesLoaded(['Weapon']).then((arrived) => {
            if (arrived && arrived.length > 0 && !container.classList.contains('hidden')) {
              const liveVal = document.getElementById('quick-feat-name')?.value || t;
              updateQuickFeatTargetSelector(liveVal);
            }
          }).catch(() => {});
        }
      } else {
        if (spotlightWrapper) spotlightWrapper.style.display = 'none';
        select.style.display = '';
        select.classList.remove('hidden');
        select.innerHTML = `<option value="">${UI.escapeHtml(cfg.placeholder)}</option>`;
        cfg.options.forEach(optVal => {
          const opt = document.createElement('option');
          opt.value = optVal;
          opt.textContent = optVal;
          if (currentTarget.toLowerCase() === String(optVal).toLowerCase()) opt.selected = true;
          select.appendChild(opt);
        });
        if (currentTarget && !Array.from(select.options).some(o => o.value.toLowerCase() === currentTarget.toLowerCase())) {
          const extra = document.createElement('option');
          extra.value = currentTarget;
          extra.textContent = currentTarget;
          extra.selected = true;
          select.appendChild(extra);
        }
        select.value = currentTarget;
        if ((cfg.kind === 'shield' || cfg.kind === 'armor') && window.SrdCompendium && typeof window.SrdCompendium.ensureTypesLoaded === 'function') {
          window.SrdCompendium.ensureTypesLoaded(['Shield', 'Armor']).then((arrived) => {
            if (arrived && arrived.length > 0 && !container.classList.contains('hidden')) {
              const liveVal = document.getElementById('quick-feat-name')?.value || t;
              updateQuickFeatTargetSelector(liveVal);
            }
          }).catch(() => {});
        }
      }

      container.classList.remove('hidden');
    }

    function onQuickFeatTargetSelectChange(targetWeapon) {
      const nameInput = document.getElementById('quick-feat-name');
      if (!nameInput) return;
      const currentVal = nameInput.value.trim();
      const baseName = currentVal.replace(/\(.*?\)/g, '').trim() || 'Exotic Weapon Proficiency';

      if (targetWeapon) {
        nameInput.value = `${baseName} (${targetWeapon})`;
        const benefitInput = document.getElementById('quick-feat-benefit');
        if (benefitInput) {
          if (/exotic weapon proficiency/i.test(baseName)) {
            benefitInput.value = `You make attack rolls with the ${targetWeapon} normally (without the -4 nonproficiency penalty).`;
          } else if (/martial weapon proficiency/i.test(baseName)) {
            benefitInput.value = `You make attack rolls with the ${targetWeapon} normally (without the -4 nonproficiency penalty).`;
          } else if (/weapon focus/i.test(baseName)) {
            benefitInput.value = `You gain a +1 bonus on all attack rolls you make using the selected weapon (${targetWeapon}).`;
          } else if (/improved critical/i.test(baseName)) {
            benefitInput.value = `Doubles the critical threat range of the selected weapon (${targetWeapon}).`;
          } else if (/^skill focus$/i.test(baseName)) {
            benefitInput.value = `You get a +3 bonus on all checks involving ${targetWeapon}.`;
          } else if (/^spell focus$/i.test(baseName)) {
            benefitInput.value = `Add +1 to the Difficulty Class for all saving throws against spells from the ${targetWeapon} school.`;
          }
        }
      } else {
        nameInput.value = baseName;
      }
      quickFeatSearchQuery = nameInput.value;
      updateQuickFeatPrereqBadge();
    }

    let isQuickFeatTargetLocked = false;
    let activeQuickFeatTargetSlot = null;
    let activeQuickFeatSlotContract = null;
    let _clericDomainDmOverride = false;

    function unlockQuickFeatCategorySelection() {
      isQuickFeatTargetLocked = false;
      activeQuickFeatTargetSlot = null;
      const catSel = document.getElementById('quick-feat-category');
      if (catSel) {
        catSel.disabled = false;
        catSel.classList.remove('opacity-60', 'cursor-not-allowed');
      }
      const banner = document.getElementById('quick-feat-target-notice-banner');
      if (banner) {
        banner.className = 'p-2 rounded-xl border border-slate-700/80 bg-slate-900/60 text-xs flex items-center justify-between gap-2 shadow-sm transition';
        const titleEl = document.getElementById('quick-feat-target-notice-title');
        const descEl = document.getElementById('quick-feat-target-notice-desc');
        const iconEl = document.getElementById('quick-feat-target-notice-icon');
        const unlockBtn = document.getElementById('quick-feat-unlock-btn');
        if (iconEl) iconEl.textContent = '🔓';
        if (titleEl) titleEl.textContent = 'Unlocked Category Mode';
        if (descEl) descEl.textContent = 'You may freely choose any category from the dropdown menu below.';
        if (unlockBtn) unlockBtn.classList.add('hidden');
      }
    }

    const CANONICAL_UA_FLAW_NAMES = new Set([
      'feeble', 'frail', 'inattentive', 'meager fortitude', 'murky-eyed',
      'noncombatant', 'pathetic', 'poor reflexes', 'shaky', 'slow',
      'unreactive', 'vulnerable'
    ]);

    function isFlawFeatString(fStr) {
      const str = String(fStr || '');
      if (str.includes('[Flaw Bonus]')) return false;
      if (str.includes('[Flaw]') || str.includes('Flaw:')) return true;
      const rawName = str.replace(/^[🌟🎖️⚔️⚠️🔮💪🧬✨⚜️\s]+(\[.*?\])?\s*/, '').trim().toLowerCase();
      if (!rawName) return false;
      if (CANONICAL_UA_FLAW_NAMES.has(rawName)) return true;
      if (Array.isArray(masterDb)) {
        const m = masterDb.find(e => (e.name || '').toLowerCase().trim() === rawName);
        if (m && (String(m.type || '').toLowerCase() === 'flaw' || String(m.category || '').toLowerCase() === 'flaw' || Number(m.slotDiff) === 1 || m.ruleFlags?.isFlaw)) {
          return true;
        }
      }
      return false;
    }

    function isFlawFeat(f) {
      if (!f) return false;
      if (typeof f === 'string') return isFlawFeatString(f);
      const name = String(f.name || '').trim().toLowerCase();
      const rawName = name.replace(/^[🌟🎖️⚔️⚠️🔮💪🧬✨⚜️\s]+(\[.*?\])?\s*/, '').trim();
      if (CANONICAL_UA_FLAW_NAMES.has(name) || CANONICAL_UA_FLAW_NAMES.has(rawName)) return true;
      const cat = String(f.category || '').toLowerCase();
      const type = String(f.type || '').toLowerCase();
      if (cat === 'flaw' || type === 'flaw' || name.startsWith('flaw:')) return true;
      if (f.ruleFlags && f.ruleFlags.isFlaw) return true;
      if (Number(f.slotDiff) === 1 && (cat === 'flaw' || type === 'flaw')) return true;
      return false;
    }

    // UA character traits (UA p.86) and Complete Scoundrel skill tricks (CSc p.83) are kept in the level feat
    // lists as "🧬 [Trait] Name" / "💪 [Skill Trick] Name"; they never consume a feat slot.
    const TRAIT_OPTION_TYPES = ['Trait', 'Skill Trick'];
    function getFeatOptionKind(fStr) {
      const s = String(fStr || '');
      if (s.includes('[Trait]')) return 'Trait';
      if (s.includes('[Skill Trick]')) return 'Skill Trick';
      return null;
    }

    // Fighter bonus feat list membership. An explicit isFighterBonusFeat (true/false) is authoritative for the heroic
    // list; category/tag fallback only applies to legacy entries without the flag. Epic fighter bonus feats
    // (fighterBonusFeatTier: 'epic', ELH p.11-12) are offered only for a slot gained at character level 21 or higher.
    function isFighterBonusFeatEntry(f, slotCharLevel) {
      if (!f) return false;
      if (f.isFighterBonusFeat === true) return true;
      if (f.fighterBonusFeatTier === 'epic') return (Number(slotCharLevel) || 0) >= 21;
      if (f.isFighterBonusFeat === false) return false;
      const tagged = Array.isArray(f.featTags) && f.featTags.some(t => String(t).toLowerCase() === 'fighter bonus');
      return f.category === 'Fighter' || f.category === 'Fighter Bonus' || f.category === 'Martial' || tagged;
    }

    function filterFeatsByBonusContract(combined, slotContract, slotCharLevel) {
      const list = Array.isArray(combined) ? combined : [];
      const fighterMatch = f => isFighterBonusFeatEntry(f, slotCharLevel);
      if (slotContract && slotContract.mode === 'exact_choices') {
        const choiceSet = new Set(slotContract.choices.map(c => c.toLowerCase()));
        const baseList = list.filter(f => choiceSet.has((f.name || '').toLowerCase()));
        // If any exact choices are missing from combined catalog, synthesize them cleanly
        slotContract.choices.forEach(cName => {
          if (!baseList.some(item => (item.name || '').toLowerCase() === cName.toLowerCase())) {
            baseList.push({
              name: cName,
              category: 'Class Bonus Feat',
              type: 'Feat',
              prereq: 'RAW Class Exemption',
              benefit: `${cName} (Official D&D 3.5e RAW class bonus feat).`,
              source: 'PHB'
            });
          }
        });
        return baseList;
      }
      if (slotContract && slotContract.mode === 'epic_pool') {
        const choiceIdSet = new Set((slotContract.choiceList || []).map(id => String(id).toLowerCase()));
        const incTags = new Set((slotContract.includeTags || []).map(t => String(t).toLowerCase()));
        const baseList = list.filter(f => {
          if (!f) return false;
          const fid = String(f.id || '').toLowerCase();
          if (fid && choiceIdSet.has(fid)) return true;
          if (incTags.has('isfighterbonusfeat') && fighterMatch(f)) return true;
          const c = String(f.category || f.type || '').toLowerCase();
          if (c && incTags.has(c)) return true;
          if (Array.isArray(f.featTags) && f.featTags.some(t => incTags.has(String(t).toLowerCase()))) return true;
          if (Array.isArray(f.tags) && f.tags.some(t => incTags.has(String(t).toLowerCase()))) return true;
          return false;
        });
        return baseList.length > 0 ? baseList : list.filter(f => f && (f.category === 'Epic' || f.isEpic));
      }
      if (slotContract && slotContract.mode === 'category') {
        const allowedCats = new Set((slotContract.categories || []).map(c => c.toLowerCase()));
        const allowedNames = new Set((slotContract.allowFeats || []).map(n => n.toLowerCase()));
        return list.filter(f => {
          const c = (f.category || f.type || '').toLowerCase();
          const n = (f.name || '').toLowerCase();
          const tagMatched = Array.isArray(f.featTags) && f.featTags.some(t => allowedCats.has(String(t).toLowerCase()));
          const fighterMatched = (allowedCats.has('fighter') || allowedCats.has('fighter bonus')) && fighterMatch(f);
          return allowedCats.has(c) || allowedNames.has(n) || tagMatched || fighterMatched;
        });
      }
      return list.filter(fighterMatch);
    }

    function openQuickFeatPickerForLevel(levelIdx, preferredCategory = null, isTargetLocked = null, opts = null) {
      if (!(opts && opts.forceLegacy) && window.CalmModals && typeof window.CalmModals.isCalmActive === 'function' && window.CalmModals.isCalmActive() && typeof window.CalmModals.openFeatPickerModal === 'function') {
        window.CalmModals.openFeatPickerModal({
          levelIdx: (levelIdx === null || levelIdx === undefined) ? null : (Number(levelIdx) || 0),
          category: preferredCategory || null,
          locked: (isTargetLocked === null || isTargetLocked === undefined) ? null : Boolean(isTargetLocked)
        });
        return;
      }
      activeQuickLevelIndex = Number(levelIdx);
      const modal = document.getElementById('quick-level-feat-modal');
      if (!modal) return;

      const lvlObj = character.levelProgression && character.levelProgression[activeQuickLevelIndex];
      const lvlNum = lvlObj ? lvlObj.level : (activeQuickLevelIndex + 1);
      const className = lvlObj ? lvlObj.className : 'Class';

      const titleEl = document.getElementById('quick-feat-modal-title');
      if (titleEl) titleEl.textContent = `Add Feat for Level ${lvlNum} (${className})`;
      const subtitleEl = document.getElementById('quick-feat-modal-subtitle');
      if (subtitleEl) subtitleEl.textContent = `Spotlight Search, RAW Prerequisite Validation & Rule Master`;

      // Update Warlock category state for this level
      if (typeof updateQuickFeatCategoryWarlockState === 'function') {
        updateQuickFeatCategoryWarlockState(activeQuickLevelIndex);
      }
      const isWarlockAllowed = (typeof isWarlockEnabledForLevel === 'function')
        ? isWarlockEnabledForLevel(activeQuickLevelIndex)
        : false;

      // Check current level progression slots status to auto-detect unfilled slot if needed
      let classLevelSoFar = 0;
      const prog = character.levelProgression || [];
      for (let i = 0; i <= activeQuickLevelIndex; i++) {
        if (prog[i] && prog[i].className === className) classLevelSoFar++;
      }
      const classFeats = (typeof RuleEngine !== 'undefined' && RuleEngine.getClassLevelFeatures)
        ? RuleEngine.getClassLevelFeatures(className, classLevelSoFar)
        : { hasBonusFeat: false, bonusFeatContract: null };
      const qualifiesForClassBonus = Boolean(classFeats.hasBonusFeat);
      const slotContract = classFeats.bonusFeatContract || null;
      activeQuickFeatSlotContract = (preferredCategory === 'Class Bonus Feat') ? slotContract : null;

      const regularFeats = [];
      const classBonusFeats = [];
      const otherBonusFeats = [];
      const flawsAtLevel = [];
      const flawBonusFeatsAtLevel = [];
      ((lvlObj && lvlObj.feats) || []).forEach(fStr => {
        const str = String(fStr);
        if (str.includes('+1 Stat') || str.includes('Stat:')) return;
        if (getFeatOptionKind(str)) {
          otherBonusFeats.push(fStr);
          return;
        }
        if (str.includes('[Flaw Bonus]')) {
          otherBonusFeats.push(fStr);
          flawBonusFeatsAtLevel.push(fStr);
        } else if (isFlawFeatString(fStr)) {
          otherBonusFeats.push(fStr);
          flawsAtLevel.push(fStr);
        } else if (str.includes('[Bonus]') || str.includes('[Extra Bonus]') || str.includes('Bonus')) {
          classBonusFeats.push(fStr);
        } else if (str.includes('[Homebrew]') || str.includes('Boon') || str.includes('DM Grant')) {
          otherBonusFeats.push(fStr);
        } else if (str.includes('[Racial]') || str.includes('[Extra Racial]') ||
            str.includes('[Invocation]') || str.includes('[Extra Invocation]') || str.includes('Invocation') ||
            str.includes('Caster Lvl') || str.includes('+1 Primary CL') || str.includes('🔮')) {
          otherBonusFeats.push(fStr);
        } else {
          regularFeats.push(fStr);
        }
      });

      const featMode = character.settings?.featMode || 'Standard 3.5e (1, 3, 6, 9, 12, 15, 18)';
      const qualifiesForRegularFeat = isLevelQualifiesForFeat(lvlNum, featMode);
      const isHuman = _raceFeatBonus1(character);
      const qualifiesForHumanBonus = (lvlNum === 1 && isHuman);
      const hasSlotRegularFeat = regularFeats.some(f => !String(f).includes('[Extra]'));
      const hasSlotClassBonusFeat = classBonusFeats.some(f => !String(f).includes('[Extra'));
      const hasRacialBonus = otherBonusFeats.some(f => String(f).includes('[Racial]'));
      const unfilledFlawBonusCount = Math.max(0, flawsAtLevel.length - flawBonusFeatsAtLevel.length);

      // If preferredCategory is not explicitly passed (from the row ➕ button), open in Extra Addition mode
      // so unselected level feat slots (+ Select Feat, + Human Bonus Feat, + Class Bonus Feat) remain untouched:
      if (!preferredCategory) {
        preferredCategory = 'Regular Feat';
        if (isTargetLocked === null) isTargetLocked = false;
        activeQuickFeatTargetSlot = null;
      } else {
        if (isTargetLocked === null) isTargetLocked = true;
        activeQuickFeatTargetSlot = isTargetLocked ? preferredCategory : null;
      }

      isQuickFeatTargetLocked = Boolean(isTargetLocked);

      const catSel = document.getElementById('quick-feat-category');
      if (catSel) {
        if (preferredCategory === 'Warlock Invocation' && !isWarlockAllowed) {
          catSel.value = 'Regular Feat';
        } else {
          catSel.value = preferredCategory || 'Regular Feat';
        }

        // Configure options text & notice regarding slot fullness
        const optRegular = document.getElementById('quick-feat-opt-regular');
        const optClass = document.getElementById('quick-feat-opt-class');
        const optRacial = document.getElementById('quick-feat-opt-racial');
        const optFlawBonus = document.getElementById('quick-feat-opt-flaw-bonus');

        if (optRegular) {
          const isRegFull = qualifiesForRegularFeat && hasSlotRegularFeat;
          optRegular.textContent = isRegFull ? '🎖️ Regular Feat (Slot Filled at This Level)' : '🎖️ Regular Feat';
        }
        if (optClass) {
          const isClassFull = qualifiesForClassBonus && hasSlotClassBonusFeat;
          optClass.textContent = isClassFull ? `⚔️ ${className} Bonus Feat (Slot Filled at This Level)` : `⚔️ ${className} Bonus Feat (Class Bonus Feat)`;
        }
        if (optRacial) {
          optRacial.textContent = hasRacialBonus ? '🧬 Human Bonus Feat (Slot Filled at This Level)' : '🧬 Human Bonus Feat (Racial Bonus)';
        }
        if (optFlawBonus) {
          optFlawBonus.textContent = unfilledFlawBonusCount > 0
            ? `🎖️ Flaw Bonus Feat (${unfilledFlawBonusCount} Open Slot${unfilledFlawBonusCount > 1 ? 's' : ''} Granted by Flaw)`
            : '🎖️ Flaw Bonus Feat (Granted by Flaw)';
        }

        if (catSel.parentElement) {
          catSel.parentElement.classList.add('hidden');
          catSel.parentElement.style.display = 'none';
        }
        const modalCardEl = modal.firstElementChild;
        if (modalCardEl) {
          modalCardEl.classList.remove('max-w-lg');
          modalCardEl.classList.add('max-w-2xl');
          modalCardEl.style.maxWidth = '44rem';
          modalCardEl.style.width = '100%';
        }

        if (isQuickFeatTargetLocked) {
          catSel.disabled = true;
          catSel.classList.add('opacity-60', 'cursor-not-allowed');
        } else {
          catSel.disabled = false;
          catSel.classList.remove('opacity-60', 'cursor-not-allowed');
        }
      }

      // Configure Target Notice Banner UI
      const banner = document.getElementById('quick-feat-target-notice-banner');
      const titleNoticeEl = document.getElementById('quick-feat-target-notice-title');
      const descNoticeEl = document.getElementById('quick-feat-target-notice-desc');
      const iconNoticeEl = document.getElementById('quick-feat-target-notice-icon');
      const unlockBtn = document.getElementById('quick-feat-unlock-btn');

      if (banner) {
        banner.classList.remove('hidden');
        if (isQuickFeatTargetLocked) {
          if (unlockBtn) unlockBtn.classList.remove('hidden');

          if (preferredCategory === 'Class Bonus Feat') {
            const contractLabel = activeQuickFeatSlotContract?.label || `${className} Class Bonus Feat`;
            const contractDesc = activeQuickFeatSlotContract?.desc || `Select an eligible class bonus feat for ${className}. The slot will be filled automatically.`;
            const isExact = activeQuickFeatSlotContract?.mode === 'exact_choices';
            banner.className = `p-2.5 rounded-xl border ${isExact ? 'border-emerald-500/70 bg-emerald-950/70' : 'border-amber-500/70 bg-amber-950/70'} text-xs flex items-center justify-between gap-2 shadow-md transition`;
            if (iconNoticeEl) iconNoticeEl.textContent = isExact ? '🥋' : '⚔️';
            if (titleNoticeEl) titleNoticeEl.textContent = `Target Slot: ${contractLabel}`;
            if (descNoticeEl) descNoticeEl.textContent = contractDesc;
          } else if (preferredCategory === 'Regular Feat') {
            banner.className = 'p-2.5 rounded-xl border border-purple-500/70 bg-purple-950/70 text-xs flex items-center justify-between gap-2 shadow-md transition';
            if (iconNoticeEl) iconNoticeEl.textContent = '🎖️';
            if (titleNoticeEl) titleNoticeEl.textContent = `Target Slot: Standard Feat (Level ${lvlNum})`;
            const cadenceText = String(featMode).startsWith('Every 2 Levels')
              ? 'Levels 1, 3, 5, 7, 9, 11, 13, 15, 17, 19'
              : (String(featMode).startsWith('Every 4 Levels')
                  ? 'Levels 1, 4, 8, 12, 16, 20'
                  : (String(featMode).startsWith('All Free') ? 'Every Level (1–20)' : 'Levels 1, 3, 6, 9, 12, 15, 18'));
            if (descNoticeEl) descNoticeEl.textContent = `Standard character feat slot gained via level progression (${cadenceText}).`;
          } else if (preferredCategory === 'Racial Trait') {
            banner.className = 'p-2.5 rounded-xl border border-teal-500/70 bg-teal-950/70 text-xs flex items-center justify-between gap-2 shadow-md transition';
            if (iconNoticeEl) iconNoticeEl.textContent = '🧬';
            if (titleNoticeEl) titleNoticeEl.textContent = `Target Slot: Human Racial Bonus Feat`;
            if (descNoticeEl) descNoticeEl.textContent = `Bonus feat slot granted to Humans at 1st level (any feat for which you meet the prerequisites).`;
          } else if (preferredCategory === 'Flaw Bonus Feat') {
            banner.className = 'p-2.5 rounded-xl border border-emerald-500/70 bg-emerald-950/70 text-xs flex items-center justify-between gap-2 shadow-md transition';
            if (iconNoticeEl) iconNoticeEl.textContent = '🎖️';
            if (titleNoticeEl) titleNoticeEl.textContent = `Target Slot: Flaw Bonus Feat (Unearthed Arcana p. 91)`;
            if (descNoticeEl) descNoticeEl.textContent = `Bonus feat slot granted by taking a Character Flaw at 1st level (select any feat for which you meet the prerequisites).`;
          } else if (preferredCategory === 'Warlock Invocation') {
            banner.className = 'p-2.5 rounded-xl border border-indigo-500/70 bg-indigo-950/70 text-xs flex items-center justify-between gap-2 shadow-md transition';
            if (iconNoticeEl) iconNoticeEl.textContent = '🔮';
            if (titleNoticeEl) titleNoticeEl.textContent = `Target Slot: Warlock Invocation`;
            if (descNoticeEl) descNoticeEl.textContent = `Warlock Invocation slot for Level ${lvlNum}.`;
          } else if (preferredCategory === 'Special Ability') {
            banner.className = 'p-2.5 rounded-xl border border-sky-500/70 bg-sky-950/70 text-xs flex items-center justify-between gap-2 shadow-md transition';
            if (iconNoticeEl) iconNoticeEl.textContent = '✨';
            if (titleNoticeEl) titleNoticeEl.textContent = `Target Slot: Special Ability / Class Feature`;
            if (descNoticeEl) descNoticeEl.textContent = `Class feature, racial trait, or special rule note for this level.`;
          } else {
            banner.className = 'p-2.5 rounded-xl border border-amber-500/70 bg-amber-950/70 text-xs flex items-center justify-between gap-2 shadow-md transition';
            if (iconNoticeEl) iconNoticeEl.textContent = '🌟';
            if (titleNoticeEl) titleNoticeEl.textContent = `Target Slot: Homebrew / Grant`;
            if (descNoticeEl) descNoticeEl.textContent = `Special campaign boon or bonus feat granted by the DM.`;
          }
        } else {
          // Extra Feat / Free Addition Mode (from ➕ button or unlocked)
          banner.className = 'p-2.5 rounded-xl border border-emerald-500/60 bg-emerald-950/50 text-xs flex items-center justify-between gap-2 shadow-sm transition';
          if (iconNoticeEl) iconNoticeEl.textContent = '➕';
          if (titleNoticeEl) titleNoticeEl.textContent = `Extra Feat / Bonus Addition (Level ${lvlNum} — Unselected Slots Preserved)`;
          if (descNoticeEl) descNoticeEl.textContent = 'Adds a separate feat, boon, flaw, or ability to this level without consuming any unselected level feat slots.';
          if (unlockBtn) unlockBtn.classList.add('hidden');
        }
      }

      // Initial filter based on preferredCategory (default to QUALIFIED for Regular, Human Bonus & Flaw Bonus Feats)
      if (preferredCategory === 'Class Bonus Feat') {
        quickFeatSearchFilter = 'FIGHTER';
      } else if (preferredCategory === 'Homebrew') {
        quickFeatSearchFilter = 'BOON';
      } else if (preferredCategory === 'Flaw') {
        quickFeatSearchFilter = 'FLAW';
      } else if (preferredCategory === 'Warlock Invocation') {
        quickFeatSearchFilter = 'INVOCATION';
      } else if (preferredCategory === 'Regular Feat' || preferredCategory === 'Racial Trait' || preferredCategory === 'Flaw Bonus Feat') {
        quickFeatSearchFilter = 'QUALIFIED';
      } else {
        quickFeatSearchFilter = 'ALL';
      }

      const nameInput = document.getElementById('quick-feat-name');
      if (nameInput) nameInput.value = '';
      quickFeatSearchQuery = '';
      _quickFeatModalPrereqCache.clear();
      _quickFeatShowAll = false;

      const benefitInput = document.getElementById('quick-feat-benefit');
      if (benefitInput) benefitInput.value = '';

      modal.classList.remove('hidden');

      try {
        updateQuickFeatTargetSelector('');
        updateQuickFeatPrereqBadge();
        openQuickFeatCatalogConsole();
      } catch (err) {
        console.error('openQuickFeatPickerForLevel console init error:', err);
      }
    }

    let quickFeatSearchFilter = 'ALL';
    let quickFeatSearchQuery = '';
    let isQuickFeatCatalogOpen = false;
    let _quickFeatModalPrereqCache = new Map();
    let _quickFeatShowAll = false;

    window.expandAllQuickFeatResults = function() {
      _quickFeatShowAll = true;
      renderQuickFeatSearchResults();
    };

    function closeQuickLevelFeatModal() {
      const modal = document.getElementById('quick-level-feat-modal');
      if (modal) modal.classList.add('hidden');
      activeQuickLevelIndex = null;
      isFeatPickerForQuickLevel = false;
      _quickFeatModalPrereqCache.clear();
      _quickFeatShowAll = false;
      closeQuickFeatCatalogConsole();
    }

    function openQuickFeatCatalogConsole() {
      isQuickFeatCatalogOpen = true;
      const consoleEl = document.getElementById('quick-feat-search-console');
      if (consoleEl) consoleEl.classList.remove('hidden');
      const toggleText = document.getElementById('quick-feat-catalog-toggle-text');
      if (toggleText) toggleText.textContent = 'Close ▲';
      renderQuickFeatSearchResults();
    }

    function closeQuickFeatCatalogConsole() {
      isQuickFeatCatalogOpen = false;
      const consoleEl = document.getElementById('quick-feat-search-console');
      if (consoleEl) consoleEl.classList.add('hidden');
      const toggleText = document.getElementById('quick-feat-catalog-toggle-text');
      if (toggleText) toggleText.textContent = 'Catalog ▼';
    }

    function toggleQuickFeatCatalogConsole() {
      if (isQuickFeatCatalogOpen) {
        closeQuickFeatCatalogConsole();
      } else {
        openQuickFeatCatalogConsole();
      }
    }

    function onQuickFeatSearchInput(val) {
      quickFeatSearchQuery = (val || '').trim();
      _quickFeatShowAll = false;
      updateQuickFeatTargetSelector(val);
      if (!isQuickFeatCatalogOpen) {
        openQuickFeatCatalogConsole();
      } else {
        renderQuickFeatSearchResults();
      }
      updateQuickFeatPrereqBadge();
    }

    function setQuickFeatSearchFilter(filterType) {
      quickFeatSearchFilter = filterType;
      _quickFeatShowAll = false;
      if (!isQuickFeatTargetLocked) {
        const catSel = document.getElementById('quick-feat-category');
        if (catSel) {
          if (filterType === 'BOON') catSel.value = 'Homebrew';
          else if (filterType === 'FLAW') catSel.value = 'Flaw';
          else if (filterType === 'FIGHTER') catSel.value = 'Class Bonus Feat';
          else if (filterType === 'INVOCATION') catSel.value = 'Warlock Invocation';
          else if ((filterType === 'ALL' || filterType === 'QUALIFIED') && ['Homebrew', 'Flaw', 'Class Bonus Feat', 'Warlock Invocation'].includes(catSel.value)) {
            catSel.value = 'Regular Feat';
          }
        }
      }
      renderQuickFeatSearchResults();
    }

    function onQuickFeatCategoryChange() {
      const catVal = document.getElementById('quick-feat-category')?.value || 'Regular Feat';
      if (catVal === 'Class Bonus Feat') {
        quickFeatSearchFilter = 'FIGHTER';
      } else if (catVal === 'Homebrew') {
        quickFeatSearchFilter = 'BOON';
      } else if (catVal === 'Flaw') {
        quickFeatSearchFilter = 'FLAW';
      } else if (catVal === 'Warlock Invocation') {
        quickFeatSearchFilter = 'INVOCATION';
      } else {
        quickFeatSearchFilter = 'ALL';
      }
      renderQuickFeatSearchResults();
    }

    function clearQuickLevelFeatSelection() {
      const nameInput = document.getElementById('quick-feat-name');
      if (nameInput) nameInput.value = '';
      const benefitInput = document.getElementById('quick-feat-benefit');
      if (benefitInput) benefitInput.value = '';
      quickFeatSearchQuery = '';
      updateQuickFeatTargetSelector('');
      updateQuickFeatPrereqBadge();
      renderQuickFeatSearchResults();
    }

    function renderQuickFeatSearchResults() {
      _featListRefresher = renderQuickFeatSearchResults;
      const consoleEl = document.getElementById('quick-feat-search-console');
      if (!consoleEl) return;

      const query = (quickFeatSearchQuery || document.getElementById('quick-feat-name')?.value || '').toLowerCase().trim();
      const activeFilter = quickFeatSearchFilter || 'ALL';
      const categoryVal = document.getElementById('quick-feat-category')?.value || 'Regular Feat';

      const combined = getCombinedFeatCatalog();

      // Parametric classification predicates
      const quickSlotCharLevel = (activeQuickLevelIndex !== null && activeQuickLevelIndex !== undefined) ? Number(activeQuickLevelIndex) + 1 : (Number(character.level) || 0);
      const isFighterFeat = f => isFighterBonusFeatEntry(f, quickSlotCharLevel);
      const isBoonFeat = f => Boolean(f.category === 'Homebrew' || f.category === 'DM Grant' || f.type === 'DM Grant' || f.type === 'Homebrew' || f.isHomebrewBoon === true || /^Homebrew\b|Campaign Grant/i.test(String(f.source || '')));
      const isFlawFeat = f => Boolean(f.category === 'Flaw' || f.type === 'Flaw' || (f.name || '').toLowerCase().startsWith('flaw:'));

      // Warlock Invocations are ONLY allowed when the slot is explicitly 'Warlock Invocation' or 'Homebrew' (NEVER in Regular Feat, Human Bonus Feat / Racial Trait, Flaw Bonus Feat, or Class Bonus Feat)
      let invocationsList = [];
      const isStandardFeatSlot = ['Regular Feat', 'Racial Trait', 'Flaw Bonus Feat', 'Class Bonus Feat', 'Flaw', ...TRAIT_OPTION_TYPES].includes(categoryVal);
      const warlockAllowedHere = !isStandardFeatSlot && ((typeof isWarlockEnabledForLevel === 'function') ? isWarlockEnabledForLevel(activeQuickLevelIndex) : false);
      if (warlockAllowedHere) {
        const prog = character.levelProgression || [];
        const limitIdx = (activeQuickLevelIndex !== null && activeQuickLevelIndex !== undefined) ? Number(activeQuickLevelIndex) : (prog.length - 1);
        let warlockClassLvl = 0;
        for (let i = 0; i <= limitIdx && i < prog.length; i++) {
          if (prog[i] && prog[i].active !== false && (prog[i].className || '').toLowerCase() === 'warlock') {
            warlockClassLvl++;
          }
        }
        if (warlockClassLvl === 0 && warlockAllowedHere) {
          // Warlock Boon active on non-Warlock class: use character level at limitIdx
          warlockClassLvl = Math.max(1, limitIdx + 1);
        }
        const maxTier = (typeof getWarlockMaxTierForLevel === 'function') ? getWarlockMaxTierForLevel(warlockClassLvl) : 'Least';
        const tierHierarchy = ['Least', 'Lesser', 'Greater', 'Dark'];
        const maxIdx = tierHierarchy.indexOf(maxTier);
        invocationsList = (typeof getAllWarlockInvocations === 'function' ? getAllWarlockInvocations() : []).filter(inv => {
          const invIdx = tierHierarchy.indexOf(inv.tier);
          return invIdx !== -1 && invIdx <= maxIdx;
        }).map(inv => ({
          name: inv.name,
          category: 'Warlock Invocation',
          type: 'Warlock Invocation',
          tier: inv.tier,
          minLevel: inv.minLevel || (inv.tier === 'Dark' ? 16 : (inv.tier === 'Greater' ? 11 : (inv.tier === 'Lesser' ? 6 : 1))),
          benefit: inv.desc || inv.benefit || inv.shortDescription || '',
          source: inv.source || 'Complete Arcane',
          prereq: _prereqText(inv) || (`Warlock Level ${inv.minLevel || 1}`)
        }));
      }

      // Base candidate pool
      let baseList = combined;
      if (categoryVal === 'Warlock Invocation' || activeFilter === 'INVOCATION') {
        baseList = invocationsList.length > 0 ? invocationsList : combined;
      } else if (TRAIT_OPTION_TYPES.includes(categoryVal)) {
        baseList = getTraitOptionCatalog(categoryVal);
      } else if (categoryVal === 'Homebrew') {
        baseList = (activeFilter === 'BOON') ? combined.filter(isBoonFeat) : combined;
      } else if (categoryVal === 'Flaw') {
        baseList = combined.filter(isFlawFeat);
      } else if (categoryVal === 'Flaw Bonus Feat') {
        baseList = (activeFilter === 'FLAW') ? combined.filter(isFlawFeat) : combined.filter(f => !isFlawFeat(f));
      } else if (categoryVal === 'Class Bonus Feat') {
        baseList = filterFeatsByBonusContract(combined, activeQuickFeatSlotContract, quickSlotCharLevel);
      } else if (categoryVal === 'Special Ability') {
        baseList = combined.filter(f => f.category === 'Special Ability' || f.type === 'Special Ability');
        if (baseList.length === 0) baseList = combined;
      } else if (categoryVal === 'Racial Trait') {
        // D&D 3.5e RAW (PHB p.12-13): Human and racial bonus feats have NO category restrictions (can choose any qualified feat)
        baseList = combined;
      }

      // Filter by query (supports exact substring + fuzzy typo tolerance on feat names)
      let queryFiltered = [...baseList];
      if (query) {
        queryFiltered = baseList.filter(f => matchesFeatSearchQuery(f, query));

        // Query naming an exotic weapon surfaces the single canonical Exotic Weapon Proficiency feat (weapon @Choice);
        // never per-weapon "Exotic Weapon Proficiency (X)" variants.
        const exoticWeapons = (typeof getAvailableExoticWeapons === 'function') ? getAvailableExoticWeapons() : [];
        if (exoticWeapons.some(w => w.toLowerCase().includes(query))) {
          const ewpBase = baseList.find(f => f && f.id === 'feat-exotic-weapon-proficiency');
          if (ewpBase && !queryFiltered.includes(ewpBase)) queryFiltered.unshift(ewpBase);
        }
      }

      // Prerequisite evaluation with targetLevelIdx (memoized per modal session)
      const evaluatedItems = queryFiltered.map(item => {
        const cacheKey = `${activeQuickLevelIndex ?? 'none'}::${item.name || ''}`;
        let pEval = _quickFeatModalPrereqCache.get(cacheKey);
        if (!pEval) {
          pEval = checkFeatPrerequisites(item, 0, activeQuickLevelIndex);
          _quickFeatModalPrereqCache.set(cacheKey, pEval);
        }
        return { item, pEval };
      });

      // If the user is typing a Structured Ability Stat Block or Homebrew / Skill / Stat Grant, synthesize an instant V2 option at the top of the Spotlight list
      const liveSynthBoon = query ? synthesizeHomebrewFromQuery(query, '', categoryVal) : null;
      if (liveSynthBoon) {
        window._lastQuickFeatAiV2Entry = liveSynthBoon;
        if (!evaluatedItems.some(e => (e.item.name || '').toLowerCase() === liveSynthBoon.name.toLowerCase())) {
          evaluatedItems.unshift({
            item: liveSynthBoon,
            pEval: {
              allMet: true,
              hasPrereqs: false,
              rawPrereq: '-',
              checks: [],
              isAlreadyKnownFromClass: false,
              isAlreadyTaken: false
            }
          });
        }
      }

      // Filter counts (excluding already known feats from class from the Qualified count)
      const countAll = evaluatedItems.length;
      const countQualified = evaluatedItems.filter(e => e.pEval.allMet && !e.pEval.isAlreadyKnownFromClass).length;
      const countFighter = evaluatedItems.filter(e => isFighterFeat(e.item)).length;
      const countBoon = evaluatedItems.filter(e => isBoonFeat(e.item)).length;
      const countFlaw = evaluatedItems.filter(e => isFlawFeat(e.item)).length;
      const countInvocation = evaluatedItems.filter(e => e.item.category === 'Warlock Invocation').length;

      // Apply active filter pill (if user typed a search query and QUALIFIED has 0 matches while ALL has matches, show ALL matches with their prerequisite badges so existing compendium feats never appear missing)
      let filteredItems = evaluatedItems;
      if (activeFilter === 'QUALIFIED') {
        filteredItems = evaluatedItems.filter(e => e.pEval.allMet && !e.pEval.isAlreadyKnownFromClass);
        if (query && filteredItems.length === 0 && evaluatedItems.length > 0) {
          filteredItems = evaluatedItems;
        }
      } else if (activeFilter === 'FIGHTER') {
        filteredItems = evaluatedItems.filter(e => isFighterFeat(e.item));
      } else if (activeFilter === 'BOON') {
        filteredItems = evaluatedItems.filter(e => isBoonFeat(e.item));
      } else if (activeFilter === 'FLAW') {
        filteredItems = evaluatedItems.filter(e => isFlawFeat(e.item));
      } else if (activeFilter === 'INVOCATION') {
        filteredItems = evaluatedItems.filter(e => e.item.category === 'Warlock Invocation');
      }

      // Sort: Truly eligible first, then already known from class, then unqualified, then search relevance, then alphabetically
      filteredItems.sort((a, b) => {
        const aQual = a.pEval.allMet && !a.pEval.isAlreadyKnownFromClass;
        const bQual = b.pEval.allMet && !b.pEval.isAlreadyKnownFromClass;
        if (aQual && !bQual) return -1;
        if (!aQual && bQual) return 1;
        if (a.pEval.isAlreadyKnownFromClass && !b.pEval.isAlreadyKnownFromClass) return 1;
        if (!a.pEval.isAlreadyKnownFromClass && b.pEval.isAlreadyKnownFromClass) return -1;

        if (query) {
          const aScore = getFeatSearchRelevance(a.item, query);
          const bScore = getFeatSearchRelevance(b.item, query);
          if (aScore !== bScore) {
            return bScore - aScore;
          }
        }

        return (a.item.name || '').localeCompare(b.item.name || '');
      });

      const filterPillClass = (tab) => activeFilter === tab
        ? 'px-2 py-0.5 rounded text-[10px] font-bold bg-purple-700 text-white shadow'
        : 'px-2 py-0.5 rounded text-[10px] font-bold bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700 transition cursor-pointer';

      let listHtml = '';
      if (filteredItems.length === 0) {
        listHtml = `
          <div class="p-3 text-center text-xs text-slate-400 bg-slate-950/60 rounded-lg border border-slate-800">
            <span>No matching feat found in local compendium for "${query || 'Filter'}".</span>
          </div>
        `;
      } else {
        const MAX_VISIBLE = _quickFeatShowAll ? filteredItems.length : 60;
        const visibleItems = filteredItems.slice(0, MAX_VISIBLE);
        listHtml = visibleItems.map(({ item, pEval }) => {
          const isAlreadyKnown = Boolean(pEval.isAlreadyKnownFromClass);
          const isQualified = pEval.allMet && !isAlreadyKnown;
          let badgeClass = 'bg-rose-950/80 text-rose-300 border-rose-600/60';
          let badgeText = '⚠️ Prereqs Not Met';
          if (isAlreadyKnown) {
            badgeClass = 'bg-blue-950/80 text-blue-300 border-blue-600/60';
            badgeText = pEval.alreadyKnownBadgeText || (pEval.isAlreadyTaken ? '🔒 Already Owned' : '🔒 Class Proficiency (Owned)');
          } else if (isQualified) {
            badgeClass = 'bg-emerald-950/80 text-emerald-300 border-emerald-600/60';
            badgeText = '✅ Qualified';
          }

          const prereqSummary = isAlreadyKnown
            ? `<div class="text-[10px] text-blue-300 pt-0.5">ℹ️ ${pEval.alreadyKnownReason || 'Your character already possesses this proficiency through class or existing feats.'}</div>`
            : (pEval.hasPrereqs
              ? `<div class="flex flex-wrap items-center gap-1 text-[10px] pt-1">
                   <span class="text-slate-400 font-semibold">Prereq:</span>
                   ${pEval.checks.map(c => `
                     <span class="px-1 rounded font-mono ${c.met ? 'bg-emerald-950 text-emerald-300 border border-emerald-700/40' : 'bg-rose-950 text-rose-200 border border-rose-600 font-bold'}">
                       ${UI.escapeHtml(c.label)} ${c.met ? '✓' : '✗'}
                     </span>
                   `).join('')}
                 </div>`
              : `<div class="text-[10px] text-slate-400 pt-0.5">No Prerequisites</div>`);

          const allowUnqualifiedOverride = (categoryVal === 'Homebrew');
          const buttonHtml = isAlreadyKnown
            ? `<button disabled type="button"
                       title="${(pEval.alreadyKnownReason || 'Already Owned').replace(/"/g, '&quot;')}"
                       class="px-2.5 py-1 rounded text-[11px] font-bold shadow shrink-0 opacity-50 cursor-not-allowed bg-slate-800 text-slate-400 flex items-center gap-1">
                 <span>🔒</span>
                 <span>Already Owned</span>
               </button>`
            : ((!isQualified && !allowUnqualifiedOverride)
              ? `<button disabled type="button"
                         title="D&D 3.5e RAW: Cannot select this feat because prerequisites are not met"
                         class="px-2.5 py-1 rounded text-[11px] font-bold shadow shrink-0 opacity-50 cursor-not-allowed bg-slate-800 text-rose-300/80 border border-rose-800/50 flex items-center gap-1">
                   <span>🔒</span>
                   <span>Prereqs Not Met</span>
                 </button>`
              : `<button type="button"
                         data-action="progression:select-feat-for-quick-level" data-feat-name="${UI.escapeAttr(item.name || '')}"
                         title="${isQualified ? 'Add this feat to the level' : 'Add as Homebrew (bypasses prerequisites)'}"
                         class="px-2.5 py-1 rounded text-[11px] font-bold shadow transition shrink-0 cursor-pointer flex items-center gap-1 ${isQualified ? 'bg-emerald-600 hover:bg-emerald-500 text-white active:scale-95' : 'bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-600/40'}">
                   <span>${isQualified ? '🎯' : '🌟'}</span>
                   <span>${isQualified ? 'Select & Add' : 'Add as Boon'}</span>
                 </button>`);

          return `
            <div class="p-2.5 rounded-lg border transition ${isAlreadyKnown ? 'bg-slate-950/40 border-slate-800/80' : (isQualified ? 'bg-slate-950/80 hover:bg-slate-900 border-slate-800 hover:border-emerald-500/60' : 'bg-slate-950/50 hover:bg-slate-900/60 border-slate-800/80 hover:border-rose-600/40 opacity-85 hover:opacity-100')} space-y-1.5">
              <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-2 flex-wrap">
                  <span class="font-bold text-white text-xs">${UI.escapeHtml(item.name)}</span>
                  <span class="text-[10px] font-bold px-1.5 rounded border ${badgeClass}">
                    ${badgeText}
                  </span>
                  <span class="text-[10px] text-indigo-300 bg-indigo-950/70 border border-indigo-700/50 px-1.5 rounded">
                    ${item.tier ? `${item.tier} Invocation` : (item.category || 'Feat')}
                  </span>
                  <span class="text-[10px] text-slate-400 font-mono">
                    ${UI.escapeHtml(item.source || '3.5e RAW')}
                  </span>
                </div>
                ${buttonHtml}
              </div>
              ${prereqSummary}
              ${item.benefit ? `<p class="text-[10px] text-slate-300 leading-relaxed line-clamp-2">${UI.escapeHtml(item.benefit)}</p>` : ''}
            </div>
          `;
        }).join('');
        if (filteredItems.length > MAX_VISIBLE) {
          listHtml += `
            <button type="button" data-action="progression:expand-quick-feat-results" class="w-full py-2 px-3 rounded-lg bg-slate-800/90 hover:bg-slate-700 text-purple-200 hover:text-white font-bold text-xs border border-purple-500/40 transition cursor-pointer">
              Show All ${filteredItems.length} Matching Feats (${filteredItems.length - MAX_VISIBLE} more) ▼
            </button>
          `;
        }
      }

      consoleEl.innerHTML = `
        <!-- Filter Tabs -->
        <div class="flex items-center justify-between border-b border-slate-800 pb-2 flex-wrap gap-1.5">
          <div class="flex items-center gap-1.5 flex-wrap">
            <button type="button" data-action="progression:set-quick-feat-filter" data-filter="ALL" class="${filterPillClass('ALL')}">
              📋 All (${countAll})
            </button>
            <button type="button" data-action="progression:set-quick-feat-filter" data-filter="QUALIFIED" class="${filterPillClass('QUALIFIED')}">
              ✅ Qualified (${countQualified})
            </button>
            <button type="button" data-action="progression:set-quick-feat-filter" data-filter="FIGHTER" class="${filterPillClass('FIGHTER')}">
              ⚔️ Fighter (${countFighter})
            </button>
            <button type="button" data-action="progression:set-quick-feat-filter" data-filter="BOON" class="${filterPillClass('BOON')}">
              🌟 Homebrew (${countBoon})
            </button>
            <button type="button" data-action="progression:set-quick-feat-filter" data-filter="FLAW" class="${filterPillClass('FLAW')}">
              ⚠️ Flaws (${countFlaw})
            </button>
            ${legacyFeatsPillHtml(filterPillClass, activeFilter)}
            ${invocationsList.length > 0 ? `
              <button type="button" data-action="progression:set-quick-feat-filter" data-filter="INVOCATION" class="${filterPillClass('INVOCATION')}">
                🔮 Invocation (${countInvocation})
              </button>
            ` : ''}
          </div>
          <button type="button" data-action="progression:close-quick-feat-console" class="text-[10px] text-slate-400 hover:text-white px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 transition font-bold cursor-pointer">
            ▲ Close
          </button>
        </div>

        <!-- Feat Cards List -->
        <div class="max-h-60 overflow-y-auto space-y-1.5 pr-1 text-xs">
          ${listHtml}
        </div>

        <!-- Rule Master Fallback -->
        <div class="pt-2 border-t border-slate-800/80 space-y-1.5">
          <button type="button"
                  data-action="progression:trigger-rm-quick-feat"
                  class="w-full py-2 px-3 rounded-lg bg-gradient-to-r from-purple-700 via-indigo-700 to-purple-800 hover:from-purple-600 hover:to-indigo-600 text-white font-bold text-xs flex items-center justify-center gap-2 border border-purple-400/40 shadow transition cursor-pointer">
            ${(window.RuleMaster && typeof window.RuleMaster.getWizardIconSvg === 'function') ? window.RuleMaster.getWizardIconSvg('rm-wiz-ico') : '🧙'}
            <span>Craft with Rule Master: "${query || 'New 3.5e Feat'}" (3.5e Compendium)</span>
          </button>
          <div id="quick-feat-ai-status" class="hidden text-xs p-2 rounded-lg"></div>
        </div>
      `;
    }

    function selectFeatForQuickLevel(featName, autoConfirm = true) {
      // Defensive RAW duplicate check
      const pEvalPre = (typeof checkFeatPrerequisites === 'function')
        ? checkFeatPrerequisites({ name: featName }, 0, activeQuickLevelIndex)
        : null;
      if (pEvalPre && pEvalPre.isAlreadyTaken) {
        if (typeof showDiceTopToast === 'function') {
          showDiceTopToast({
            title: 'Duplicate Feat Blocked',
            desc: pEvalPre.alreadyKnownReason || `You already possess the "${featName}" feat.`,
            type: 'warning'
          });
        } else {
          console.warn(pEvalPre.alreadyKnownReason || `You already possess the "${featName}" feat.`);
        }
        return;
      }
      const catalog = getCombinedFeatCatalog();
      const pickCatVal = document.getElementById('quick-feat-category')?.value || 'Regular Feat';
      // UA traits / skill tricks resolve from their own catalog (never synthesized as a Homebrew entry)
      let found = TRAIT_OPTION_TYPES.includes(pickCatVal) ? findTraitOptionByName(featName) : null;
      if (!found) found = catalog.find(f => f.name.toLowerCase() === featName.toLowerCase() || f.name.toLowerCase() === featName.toLowerCase().replace(/\(.*?\)/g, '').trim());
      if (!found && window._lastQuickFeatAiV2Entry && (window._lastQuickFeatAiV2Entry.name || '').toLowerCase().trim() === featName.toLowerCase().trim()) {
        found = window._lastQuickFeatAiV2Entry;
      }
      if (!found) {
        const synthMatch = synthesizeHomebrewFromQuery(featName, '', document.getElementById('quick-feat-category')?.value || '');
        if (synthMatch) {
          found = synthMatch;
          window._lastQuickFeatAiV2Entry = synthMatch;
          featName = synthMatch.name;
        }
      }

      if (!found && typeof getAllWarlockInvocations === 'function') {
        const inv = getAllWarlockInvocations().find(i => i.name.toLowerCase() === featName.toLowerCase());
        if (inv) {
          found = {
            name: inv.name,
            category: 'Warlock Invocation',
            benefit: inv.desc || inv.benefit || '',
            source: inv.source || 'Complete Arcane',
            prereq: _prereqText(inv) || (`Warlock Level ${inv.minLevel || 1}`)
          };
        }
      }

      const currentCatVal = document.getElementById('quick-feat-category')?.value || 'Regular Feat';
      if (found && found.category === 'Warlock Invocation' && currentCatVal !== 'Warlock Invocation' && currentCatVal !== 'Homebrew') {
        if (typeof showDiceTopToast === 'function') {
          showDiceTopToast({
            title: 'Warlock Invocation Restricted',
            desc: `"${featName}" is a Warlock Invocation and cannot be selected in a Human Bonus Feat, Standard Feat, or Class Bonus Feat slot.`,
            type: 'warning'
          });
        }
        return;
      }
      if (currentCatVal !== 'Homebrew' && pEvalPre && !pEvalPre.allMet) {
        if (typeof showDiceTopToast === 'function') {
          showDiceTopToast({
            title: 'Prerequisites Not Met',
            desc: `Prerequisites not met for "${featName}" (${pEvalPre.rawPrereq || 'Missing Prerequisite'}).`,
            type: 'warning'
          });
        }
        return;
      }

      const nameInput = document.getElementById('quick-feat-name');
      if (nameInput) nameInput.value = featName;

      const benefitInput = document.getElementById('quick-feat-benefit');
      if (benefitInput) benefitInput.value = found ? (found.benefit || '') : '';

      const catSel = document.getElementById('quick-feat-category');
      if (catSel) {
        // If locked to a specific target slot, preserve target category so it fills the right slot!
        if ((found && isFlawFeat(found)) || CANONICAL_UA_FLAW_NAMES.has(String(featName || '').toLowerCase().trim())) {
          // A Flaw must NEVER consume a Regular Feat, Human Bonus Feat, or Class Bonus Feat slot!
          catSel.value = 'Flaw';
        } else if (!isQuickFeatTargetLocked && found) {
          if (found.category === 'Warlock Invocation') {
            catSel.value = 'Warlock Invocation';
          } else if (found.category === 'Homebrew' || found.category === 'DM Grant') {
            catSel.value = 'Homebrew';
          } else if (found.category === 'Flaw') {
            catSel.value = 'Flaw';
          } else if (found.category === 'Special Ability') {
            catSel.value = 'Special Ability';
          } else if (found.category === 'Racial Trait') {
            catSel.value = 'Racial Trait';
          }
        }
      }

      quickFeatSearchQuery = featName;
      updateQuickFeatTargetSelector(featName);
      updateQuickFeatPrereqBadge();

      // Check if this feat/trait/flaw requires choosing a target (Weapon, Skill, School, Energy, Ability, Shield, Armor, or V3 choices[])
      const choiceCfg = (typeof UI === 'object' && typeof UI?.resolveV3ChoiceConfig === 'function') ? UI.resolveV3ChoiceConfig(featName) : null;
      const hasTargetInParentheses = Boolean(choiceCfg && choiceCfg.currentTarget);
      const needsTargetSelection = Boolean(choiceCfg && !hasTargetInParentheses);

      if (needsTargetSelection) {
        // Needs target selection: keep modal open and highlight target selector
        closeQuickFeatCatalogConsole();
        const spotlightInput = document.getElementById('quick-feat-target-spotlight-input');
        if (choiceCfg.isSpotlightWeapon && spotlightInput) {
          setTimeout(() => {
            spotlightInput.focus();
            spotlightInput.select();
          }, 60);
        } else {
          const targetSelect = document.getElementById('quick-feat-target-select');
          if (targetSelect) setTimeout(() => targetSelect.focus(), 40);
        }
        const targetContainer = document.getElementById('quick-feat-target-container');
        if (targetContainer) {
          targetContainer.classList.add('ring-2', 'ring-amber-400');
          setTimeout(() => targetContainer.classList.remove('ring-2', 'ring-amber-400'), 2000);
        }
      } else if (autoConfirm) {
        // Option 1: Direct 1-click addition into the level row!
        confirmQuickLevelFeat(featName);
      } else {
        closeQuickFeatCatalogConsole();
      }
    }

    function updateQuickFeatPrereqBadge() {
      const badgeEl = document.getElementById('quick-feat-prereq-badge');
      if (!badgeEl) return;

      const featName = (document.getElementById('quick-feat-name')?.value || '').trim();
      if (!featName) {
        badgeEl.innerHTML = '';
        return;
      }

      const catalog = getCombinedFeatCatalog();
      let found = catalog.find(f => f.name.toLowerCase() === featName.toLowerCase());
      if (!found) {
        found = catalog.find(f => f.name.toLowerCase() === featName.toLowerCase().replace(/\(.*?\)/g, '').trim());
      }

      if (!found && typeof getAllWarlockInvocations === 'function') {
        const inv = getAllWarlockInvocations().find(i => i.name.toLowerCase() === featName.toLowerCase());
        if (inv) {
          found = {
            name: inv.name,
            category: 'Warlock Invocation',
            prereq: _prereqText(inv) || (`Warlock Level ${inv.minLevel || 1}`),
            benefit: inv.desc || inv.benefit || ''
          };
        }
      }

      if (!found) {
        found = { name: featName, prereq: '-', benefit: '' };
      }

      const pEval = checkFeatPrerequisites(found, 0, activeQuickLevelIndex);

      if (!pEval.hasPrereqs) {
        badgeEl.innerHTML = `
          <div class="flex items-center gap-1.5 text-[10px] text-slate-400 bg-slate-900/60 border border-slate-800/80 rounded-lg px-2.5 py-1">
            <span>ℹ️</span>
            <span>No Prerequisites: Can be selected freely by any eligible character.</span>
          </div>
        `;
      } else if (pEval.allMet) {
        badgeEl.innerHTML = `
          <div class="flex flex-wrap items-center gap-1.5 text-[10px] text-emerald-300 bg-emerald-950/50 border border-emerald-700/60 rounded-lg px-2.5 py-1.5">
            <span class="font-bold flex items-center gap-1 shrink-0"><span>✅</span> <span>Prerequisites Met:</span></span>
            <div class="flex flex-wrap items-center gap-1">
              ${pEval.checks.map(c => `
                <span class="bg-emerald-900/60 text-emerald-200 border border-emerald-600/50 rounded px-1.5 py-0.5 font-mono text-[10px] flex items-center gap-0.5">
                  <span>${UI.escapeHtml(c.label)}</span>
                  <span class="font-bold text-emerald-400">✓</span>
                  <span class="text-emerald-300/80 text-[10px]">${UI.escapeHtml(c.info)}</span>
                </span>
              `).join('')}
            </div>
          </div>
        `;
      } else {
        badgeEl.innerHTML = `
          <div class="flex flex-wrap items-center gap-1.5 text-[10px] text-rose-300 bg-rose-950/60 border border-rose-700/70 rounded-lg px-2.5 py-1.5">
            <span class="font-bold flex items-center gap-1 shrink-0"><span>⚠️</span> <span>Prerequisite Warning:</span></span>
            <div class="flex flex-wrap items-center gap-1">
              ${pEval.checks.map(c => `
                <span class="rounded px-1.5 py-0.5 font-mono text-[10px] flex items-center gap-0.5 ${c.met ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-700/50' : 'bg-rose-950 text-rose-200 border border-rose-600 font-bold'}">
                  <span>${UI.escapeHtml(c.label)}</span>
                  <span>${c.met ? '✓' : '✗'}</span>
                  <span class="text-[10px] opacity-90">${UI.escapeHtml(c.info)}</span>
                </span>
              `).join('')}
            </div>
          </div>
        `;
      }
    }

    async function confirmQuickLevelFeat(explicitFeatName = null) {
      if (activeQuickLevelIndex === null || activeQuickLevelIndex === undefined) {
        console.warn("No valid level selected!");
        return;
      }
      // The trait confirmation below awaits the player; closing the quick-feat modal resets this
      // shared state, so everything after that await uses these values from the start of the call.
      const quickLevelIndexAtStart = activeQuickLevelIndex;
      const quickTargetLockedAtStart = isQuickFeatTargetLocked;
      const quickTargetSlotAtStart = activeQuickFeatTargetSlot;
      if (!Array.isArray(character.levelProgression)) {
        character.levelProgression = [];
      }
      if (!character.levelProgression[activeQuickLevelIndex]) {
        character.levelProgression[activeQuickLevelIndex] = {
          level: Number(activeQuickLevelIndex) + 1,
          className: (character.classes ? character.classes.split(' ')[0] : 'Fighter'),
          hd: 'd10',
          hpGain: 10,
          feats: [],
          specialAbilities: [],
          active: true
        };
      }
      const nameInput = document.getElementById('quick-feat-name');
      let featName = explicitFeatName || (nameInput ? nameInput.value.trim() : '');
      if (!featName) {
        console.warn("Please enter a feat or ability name!");
        return;
      }

      // If choice-bearing feat/trait/flaw without chosen target, apply selected value or prompt user
      const targetSelect = document.getElementById('quick-feat-target-select');
      const choiceCfgConfirm = (typeof UI === 'object' && typeof UI?.resolveV3ChoiceConfig === 'function') ? UI.resolveV3ChoiceConfig(featName) : null;
      if (choiceCfgConfirm && !choiceCfgConfirm.currentTarget) {
        if (targetSelect && targetSelect.value) {
          featName = `${choiceCfgConfirm.baseName} (${targetSelect.value})`;
        } else {
          updateQuickFeatTargetSelector(featName);
          if (typeof showDiceTopToast === 'function') {
            showDiceTopToast({
              icon: '🎯',
              title: 'Target Selection Required',
              desc: `Please select a ${choiceCfgConfirm.label || 'target option'} for "${choiceCfgConfirm.baseName}" first.`,
              type: 'warning'
            });
          }
          const spotInp = document.getElementById('quick-feat-target-spotlight-input');
          if (choiceCfgConfirm.isSpotlightWeapon && spotInp) spotInp.focus();
          else if (targetSelect) targetSelect.focus();
          return;
        }
      }

      const strippedBaseName = featName.replace(/\(.*?\)/g, '').trim();
      const parenTargetMatch = featName.match(/\(([^)]+)\)\s*$/);
      const chosenTargetVal = (parenTargetMatch && parenTargetMatch[1] && !/^(?:ex|su|sp|na|3\.0e)$/i.test(parenTargetMatch[1].trim()))
        ? parenTargetMatch[1].trim()
        : '';

      // Standardize name formatting (case, punctuation, Homebrew syntax) before saving
      const initialCatHint = document.getElementById('quick-feat-category')?.value || 'Regular Feat';
      const initialBenefitHint = document.getElementById('quick-feat-benefit')?.value.trim() || '';
      const preSynthesizedBoon = synthesizeHomebrewFromQuery(featName, initialBenefitHint, initialCatHint);
      if (preSynthesizedBoon && preSynthesizedBoon.name) {
        featName = preSynthesizedBoon.name;
        window._lastQuickFeatAiV2Entry = preSynthesizedBoon;
      } else if (typeof RuleMaster !== 'undefined' && typeof RuleMaster.standardizeName === 'function') {
        const exactCat = getCombinedFeatCatalog(true).find(f => (f.name || '').toLowerCase().trim() === featName.toLowerCase().trim())
          || findTraitOptionByName(featName);
        const baseCat = !exactCat && chosenTargetVal
          ? (getCombinedFeatCatalog(true).find(f => (f.name || '').toLowerCase().trim() === strippedBaseName.toLowerCase()) || findTraitOptionByName(strippedBaseName))
          : null;
        if (exactCat && exactCat.name) {
          featName = exactCat.name;
        } else if (baseCat && baseCat.name) {
          featName = `${baseCat.name} (${chosenTargetVal})`;
        } else {
          featName = RuleMaster.standardizeName(featName, initialCatHint);
        }
      }
      if (nameInput) nameInput.value = featName;

      // Defensive RAW duplicate check
      const pEvalConfirm = (typeof checkFeatPrerequisites === 'function')
        ? checkFeatPrerequisites({ name: featName }, 0, activeQuickLevelIndex)
        : null;
      if (pEvalConfirm && pEvalConfirm.isAlreadyTaken) {
        if (typeof showDiceTopToast === 'function') {
          showDiceTopToast({
            title: 'Duplicate Feat Blocked',
            desc: pEvalConfirm.alreadyKnownReason || `You already possess the "${featName}" feat.`,
            type: 'warning'
          });
        } else {
          console.warn(pEvalConfirm.alreadyKnownReason || `You already possess the "${featName}" feat.`);
        }
        return;
      }

      let category = document.getElementById('quick-feat-category')?.value || 'Regular Feat';
      const benefit = document.getElementById('quick-feat-benefit')?.value.trim() || '';

      let catalogMatch = getCombinedFeatCatalog(true).find(f => (f.name || '').toLowerCase().trim() === featName.toLowerCase().trim())
        || (chosenTargetVal ? getCombinedFeatCatalog(true).find(f => (f.name || '').toLowerCase().trim() === strippedBaseName.toLowerCase()) : null);
      if ((catalogMatch && isFlawFeat(catalogMatch)) || CANONICAL_UA_FLAW_NAMES.has(featName.toLowerCase().trim()) || CANONICAL_UA_FLAW_NAMES.has(strippedBaseName.toLowerCase())) {
        category = 'Flaw';
      }
      // UA traits / skill tricks: use their own record, and file a picked trait or trick under its own category
      const traitOptionMatch = (TRAIT_OPTION_TYPES.includes(category) || (!catalogMatch && category === 'Regular Feat'))
        ? (findTraitOptionByName(featName) || (chosenTargetVal ? findTraitOptionByName(strippedBaseName) : null))
        : null;
      if (traitOptionMatch) {
        catalogMatch = traitOptionMatch;
        category = traitOptionMatch.type;
      }

      if (TRAIT_OPTION_TYPES.includes(category)) {
        const prog = character.levelProgression || [];
        const rowLevel = Number(activeQuickLevelIndex) + 1;
        const countKind = rows => rows.reduce((n, r) => n + ((r && Array.isArray(r.feats)) ? r.feats.filter(f => getFeatOptionKind(f) === category).length : 0), 0);
        const blockWith = (title, desc) => {
          if (typeof showDiceTopToast === 'function') showDiceTopToast({ icon: '⚠️', title, desc, type: 'warning' });
        };
        if (category === 'Trait') {
          // Unearthed Arcana p.86: a character begins play with up to two traits; adding one after 1st level needs DM approval
          if (countKind(prog) >= 2) {
            blockWith('Maximum 2 Character Traits (3.5e RAW)', 'Per Unearthed Arcana (p. 86), a character can have at most two traits.');
            return;
          }
          if (rowLevel > 1 && !(await DnDUI.confirm(`⚠️ Per Unearthed Arcana (p. 86), traits are chosen at 1st level. Adding a trait after 1st level requires DM approval.\n\nAdd the trait "${featName}" at level ${rowLevel}?`))) {
            return;
          }
        } else {
          // Complete Scoundrel p.83: one skill trick per level; total skill tricks cannot exceed half the character level (rounded up)
          const rowTricks = (prog[activeQuickLevelIndex] && Array.isArray(prog[activeQuickLevelIndex].feats))
            ? prog[activeQuickLevelIndex].feats.filter(f => getFeatOptionKind(f) === 'Skill Trick').length
            : 0;
          if (rowTricks >= 1) {
            blockWith('One Skill Trick per Level (3.5e RAW)', `Per Complete Scoundrel (p. 83), you cannot learn more than one skill trick at level ${rowLevel}.`);
            return;
          }
          const trickCap = Math.ceil(rowLevel / 2);
          const totalCap = Math.ceil(Math.max(rowLevel, prog.length) / 2);
          if (countKind(prog.slice(0, rowLevel)) + 1 > trickCap || countKind(prog) + 1 > totalCap) {
            blockWith('Skill Trick Limit Reached (3.5e RAW)', `Per Complete Scoundrel (p. 83), total skill tricks cannot exceed one-half your character level, rounded up (${trickCap} at level ${rowLevel}).`);
            return;
          }
          const trickEval = (typeof checkFeatPrerequisites === 'function') ? checkFeatPrerequisites(catalogMatch || { name: featName }, 0, activeQuickLevelIndex) : null;
          if (trickEval && !trickEval.allMet) {
            blockWith('Prerequisites Not Met', `Prerequisites not met for "${featName}" (${trickEval.rawPrereq || 'Missing Prerequisite'}).`);
            return;
          }
          // Costs 2 skill points: informative warning only (same as skill ranks over budget)
          const isMergedSkills = character.settings?.mergeSkills !== false;
          const trickTotalPts = calculateTotalSkillPoints(character);
          const trickSpentPts = calculateSpentSkillPoints(character, isMergedSkills);
          if (trickTotalPts > 0 && trickSpentPts + 2 > trickTotalPts && typeof showDiceTopToast === 'function') {
            showDiceTopToast({
              icon: '⚠️',
              title: 'Skill Point Budget Exceeded',
              breakdown: `A skill trick costs 2 skill points (Complete Scoundrel p.83). Official budget: ${trickTotalPts} (Spent: ${trickSpentPts + 2}).`,
              total: `+${trickSpentPts + 2 - trickTotalPts}`
            });
          }
        }
      }

      if (category === 'Flaw') {
        // D&D 3.5e Unearthed Arcana p.91 RAW: Up to 2 Flaws max across character
        const totalFlaws = (character.levelProgression || []).reduce((acc, lRow) => {
          return acc + ((lRow && Array.isArray(lRow.feats)) ? lRow.feats.filter(f => isFlawFeatString(f)).length : 0);
        }, 0);
        if (totalFlaws >= 2) {
          if (typeof showDiceTopToast === 'function') {
            showDiceTopToast({
              icon: '⚠️',
              title: 'Maximum 2 Flaws Reached (3.5e RAW)',
              desc: 'Per Unearthed Arcana (p. 91), a character may select at most two Character Flaws.'
            });
          }
          return;
        }
      }

      const isInvEntry = (typeof getAllWarlockInvocations === 'function')
        ? getAllWarlockInvocations().some(i => (i.name || '').toLowerCase() === featName.toLowerCase())
        : false;
      if (isInvEntry && category !== 'Warlock Invocation' && category !== 'Homebrew') {
        if (typeof showDiceTopToast === 'function') {
          showDiceTopToast({
            title: 'Warlock Invocation Restricted',
            desc: `"${featName}" is a Warlock Invocation and cannot be selected in a Human Bonus Feat, Standard Feat, Flaw Bonus Feat, or Class Bonus Feat slot.`,
            type: 'warning'
          });
        }
        return;
      }
      if (category !== 'Homebrew' && category !== 'Flaw' && pEvalConfirm && !pEvalConfirm.allMet) {
        if (typeof showDiceTopToast === 'function') {
          showDiceTopToast({
            title: 'Prerequisites Not Met',
            desc: `Prerequisites not met for "${featName}" (${pEvalConfirm.rawPrereq || 'Missing Prerequisite'}).`,
            type: 'warning'
          });
        }
        return;
      }

      const targetLvlIdx = quickLevelIndexAtStart;
      const row = character.levelProgression[targetLvlIdx];
      if (!row) return;
      if (!Array.isArray(row.feats)) row.feats = [];
      if (!Array.isArray(row.specialAbilities)) row.specialAbilities = [];

      const isExtraAddition = !quickTargetLockedAtStart || !quickTargetSlotAtStart;
      let prefix = '';
      if (category === 'Class Bonus Feat') prefix = isExtraAddition ? '⚔️ [Extra Bonus] ' : '⚔️ [Bonus] ';
      else if (category === 'Homebrew') prefix = '🌟 [Homebrew] ';
      else if (category === 'Flaw') prefix = '⚠️ [Flaw] ';
      else if (category === 'Flaw Bonus Feat') prefix = '🎖️ [Flaw Bonus] ';
      else if (category === 'Racial Trait') prefix = isExtraAddition ? '🧬 [Extra Racial] ' : '🧬 [Racial] ';
      else if (category === 'Special Ability') prefix = '✨ ';
      else if (category === 'Warlock Invocation') prefix = isExtraAddition ? '🔮 [Extra Invocation] ' : '🔮 [Invocation] ';
      else if (category === 'Trait') prefix = '🧬 [Trait] ';
      else if (category === 'Skill Trick') prefix = '💪 [Skill Trick] ';
      else prefix = isExtraAddition ? '🎖️ [Extra] ' : '🎖️ ';

      // Resolve structured V2 stat-block / AI cached / synthesized boon metadata for ANY category (including Special Ability!)
      const structuredParsed = (typeof RuleMaster !== 'undefined' && typeof RuleMaster.parseStructuredAbilityStatBlock === 'function')
        ? RuleMaster.parseStructuredAbilityStatBlock(featName, benefit, category)
        : null;
      if (structuredParsed && structuredParsed.name) {
        featName = structuredParsed.name;
        if (!benefit || benefit.includes('\n') || /\bdc\s*[:=]/i.test(benefit)) {
          benefit = structuredParsed.benefit || benefit;
        }
      }
      const formattedName = `${prefix}${featName}`;
      const synthesizedBoon = synthesizeHomebrewFromQuery(featName, benefit, category);
      const aiCached = (window._lastQuickFeatAiV2Entry && (window._lastQuickFeatAiV2Entry.name || '').toLowerCase().trim() === featName.toLowerCase().trim())
        ? window._lastQuickFeatAiV2Entry
        : null;
      const v2SourceObj = structuredParsed || aiCached || catalogMatch || synthesizedBoon || null;

      const resolvedEffects = (catalogMatch && Array.isArray(catalogMatch.effects) && catalogMatch.effects.length > 0)
        ? JSON.parse(JSON.stringify(catalogMatch.effects))
        : (v2SourceObj && Array.isArray(v2SourceObj.effects) && v2SourceObj.effects.length > 0
            ? JSON.parse(JSON.stringify(v2SourceObj.effects))
            : []);
      const resolvedTacticalBadges = (catalogMatch && Array.isArray(catalogMatch.tacticalBadges) && catalogMatch.tacticalBadges.length > 0)
        ? JSON.parse(JSON.stringify(catalogMatch.tacticalBadges))
        : (v2SourceObj && Array.isArray(v2SourceObj.tacticalBadges) && v2SourceObj.tacticalBadges.length > 0
            ? JSON.parse(JSON.stringify(v2SourceObj.tacticalBadges))
            : []);
      const resolvedExtras = {
        ...(v2SourceObj?.id ? { id: v2SourceObj.id } : {}),
        schemaVersion: 3,
        ...(v2SourceObj?.action ? { action: v2SourceObj.action } : {}),
        ...(v2SourceObj?.actionType ? { actionType: v2SourceObj.actionType } : {}),
        ...(v2SourceObj?.range ? { range: v2SourceObj.range } : {}),
        ...(v2SourceObj?.save ? { save: v2SourceObj.save } : {}),
        ...(v2SourceObj?.dcFormula ? { dcFormula: v2SourceObj.dcFormula } : {}),
        ...(v2SourceObj?.recharge ? { recharge: v2SourceObj.recharge } : {}),
        ...(v2SourceObj?.rechargeDice ? { rechargeDice: v2SourceObj.rechargeDice } : {}),
        ...(v2SourceObj?.ruleFlags ? { ruleFlags: JSON.parse(JSON.stringify(v2SourceObj.ruleFlags)) } : {}),
        ...(v2SourceObj?.pack ? { pack: JSON.parse(JSON.stringify(v2SourceObj.pack)) } : {}),
        ...(v2SourceObj?.requires ? { requires: JSON.parse(JSON.stringify(v2SourceObj.requires)) } : {}),
        ...(Array.isArray(v2SourceObj?.defenses) && v2SourceObj.defenses.length > 0 ? { defenses: JSON.parse(JSON.stringify(v2SourceObj.defenses)) } : {}),
        ...(Array.isArray(v2SourceObj?.resources) && v2SourceObj.resources.length > 0 ? { resources: JSON.parse(JSON.stringify(v2SourceObj.resources)) } : {}),
        ...(Array.isArray(v2SourceObj?.modes) && v2SourceObj.modes.length > 0 ? { modes: JSON.parse(JSON.stringify(v2SourceObj.modes)) } : {}),
        ...(Array.isArray(v2SourceObj?.grants) && v2SourceObj.grants.length > 0 ? { grants: JSON.parse(JSON.stringify(v2SourceObj.grants)) } : {}),
        ...(Array.isArray(v2SourceObj?.choices) && v2SourceObj.choices.length > 0 ? {
          choices: (() => {
            const cArr = JSON.parse(JSON.stringify(v2SourceObj.choices));
            if (chosenTargetVal && cArr[0]) cArr[0].value = chosenTargetVal;
            return cArr;
          })()
        } : {}),
        ...(chosenTargetVal ? { choice: chosenTargetVal, chosenOption: chosenTargetVal } : {}),
        ...(catalogMatch?.slotDiff !== undefined ? { slotDiff: catalogMatch.slotDiff } : {}),
        effects: resolvedEffects,
        tacticalBadges: resolvedTacticalBadges
      };

      let saPayload = null;
      let featEntryPayload = null;
      if (category === 'Special Ability') {
        saPayload = {
          ...resolvedExtras,
          name: featName,
          type: v2SourceObj?.type || 'Special Ability',
          category: 'Special Ability',
          benefit: benefit || v2SourceObj?.benefit || '',
          source: `Level ${row.level} (${row.className})`
        };
      } else if (category === 'Warlock Invocation') {
        saPayload = {
          ...resolvedExtras,
          name: `${featName} (Invocation)`,
          category: 'Warlock Invocation',
          benefit: benefit,
          source: `Level ${row.level} (Warlock Boon)`
        };
        featEntryPayload = {
          ...resolvedExtras,
          name: featName,
          category: 'Warlock Invocation',
          benefit: benefit,
          source: `Level ${row.level} (Warlock Boon)`
        };
      } else {
        featEntryPayload = {
          ...resolvedExtras,
          name: featName,
          type: (category === 'Flaw' || TRAIT_OPTION_TYPES.includes(category)) ? category : 'Feat',
          category: category,
          benefit: benefit || (catalogMatch ? catalogMatch.benefit : (v2SourceObj ? v2SourceObj.benefit : '')),
          source: TRAIT_OPTION_TYPES.includes(category)
            ? (catalogMatch?.source || (category === 'Trait' ? 'Unearthed Arcana p.86' : 'Complete Scoundrel p.83'))
            : category === 'Flaw'
            ? (catalogMatch?.source || 'Unearthed Arcana, page 91')
            : (category === 'Flaw Bonus Feat' ? `Level ${row.level} (Flaw Bonus Feat)` : (category === 'Homebrew' ? `Level ${row.level} (Homebrew)` : `Level ${row.level} (${row.className})`))
        };
      }

      let customDbEntry = null;
      let customDbUpdateOnly = false;
      // A choice instance ('Exotic Weapon Proficiency (Jovar)') of a canonical feat stays on the character
      // (feats[] keeps choice/chosenOption); it must not be written to the catalog as a separate fixed feat.
      const isChoiceOfCanonical = Boolean(chosenTargetVal && catalogMatch && (catalogMatch.name || '').toLowerCase().trim() === strippedBaseName.toLowerCase());
      if (Array.isArray(masterDb) && !isChoiceOfCanonical) {
        const clean = featName.toLowerCase().trim();
        const existingDbIdx = masterDb.findIndex(m => m && (m.name || '').toLowerCase().trim() === clean);
        if (existingDbIdx >= 0) {
          customDbUpdateOnly = true;
          customDbEntry = {
            ...masterDb[existingDbIdx],
            schemaVersion: 3,
            ...(resolvedEffects.length > 0 && (!Array.isArray(masterDb[existingDbIdx].effects) || masterDb[existingDbIdx].effects.length === 0) ? { effects: resolvedEffects } : {}),
            ...(resolvedExtras.save ? { save: resolvedExtras.save } : {}),
            ...(resolvedExtras.dcFormula ? { dcFormula: resolvedExtras.dcFormula } : {}),
            ...(resolvedExtras.range ? { range: resolvedExtras.range } : {}),
            ...(resolvedExtras.recharge ? { recharge: resolvedExtras.recharge } : {}),
            ...(resolvedExtras.rechargeDice ? { rechargeDice: resolvedExtras.rechargeDice } : {}),
            ...(benefit ? { benefit: benefit, description: benefit } : {})
          };
        } else {
          const inCanonical = Boolean(traitOptionMatch) || getCombinedFeatCatalog(true).some(f => (f.name || '').toLowerCase().trim() === clean);
          if (!inCanonical) {
            customDbEntry = {
              ...resolvedExtras,
              id: resolvedExtras.id || ('feat_' + clean.replace(/[^a-z0-9]+/g, '_')),
              name: featName,
              type: (category === 'Special Ability') ? 'Special Ability' : (category === 'Flaw' ? 'Flaw' : 'Feat'),
              category: category,
              slot: 'None',
              slotDiff: category === 'Flaw' ? 1 : 0,
              prereq: (pEvalConfirm && pEvalConfirm.rawPrereq) ? pEvalConfirm.rawPrereq : '-',
              source: category === 'Homebrew' ? `Level ${row.level} (Homebrew)` : `Level ${row.level} (${row.className})`,
              benefit: benefit || (v2SourceObj ? v2SourceObj.benefit : ''),
              description: benefit || (v2SourceObj ? v2SourceObj.benefit : '')
            };
          }
        }
      }

      if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
        CharStore.dispatch({
          type: 'progression/addFeat',
          payload: {
            levelIndex: targetLvlIdx,
            category: category,
            featName: featName,
            featString: formattedName,
            clearExistingFlawName: category === 'Flaw' ? featName : null,
            specialAbilityObj: saPayload,
            featObj: featEntryPayload,
            isToughness: featName.toLowerCase() === 'toughness',
            customDbEntry: customDbEntry,
            customDbUpdateOnly: customDbUpdateOnly
          },
          meta: { label: `Add ${category}: ${featName} (Lv.${row.level})` }
        });
      } else {
        if (category === 'Special Ability') {
          row.specialAbilities.push(formattedName);
          if (!Array.isArray(character.specialAbilities)) character.specialAbilities = [];
          const existingSaIdx = character.specialAbilities.findIndex(a => (typeof a === 'string' ? a : a.name).toLowerCase().trim() === featName.toLowerCase().trim());
          if (existingSaIdx === -1) {
            character.specialAbilities.push(saPayload);
          } else {
            character.specialAbilities[existingSaIdx] = typeof character.specialAbilities[existingSaIdx] === 'object'
              ? { ...character.specialAbilities[existingSaIdx], ...saPayload }
              : saPayload;
          }
        } else if (category === 'Warlock Invocation') {
          row.feats.push(formattedName);
          if (!Array.isArray(character.specialAbilities)) character.specialAbilities = [];
          if (!character.specialAbilities.some(a => (typeof a === 'string' ? a : a.name).toLowerCase().trim() === featName.toLowerCase())) {
            character.specialAbilities.push(saPayload);
          }
          if (!Array.isArray(character.feats)) character.feats = [];
          if (!character.feats.some(f => (typeof f === 'string' ? f : f.name).toLowerCase().trim() === featName.toLowerCase())) {
            character.feats.push(featEntryPayload);
          }
        } else {
          if (category === 'Flaw') {
            row.feats = row.feats.filter(fStr => {
              const raw = String(fStr || '').replace(/^[🌟🎖️⚔️⚠️🔮💪🧬✨⚜️\s]+(\[.*?\])?\s*/, '').trim().toLowerCase();
              return raw !== featName.toLowerCase().trim();
            });
          }
          row.feats.push(formattedName);
          if (!Array.isArray(character.feats)) character.feats = [];
          const existingIdx = character.feats.findIndex(f => (typeof f === 'string' ? f : f.name).toLowerCase().trim() === featName.toLowerCase().trim());
          if (existingIdx === -1) {
            character.feats.push(featEntryPayload);
            if (featName.toLowerCase() === 'toughness' && character.hp) {
              if (character.hp.baseMax === undefined) character.hp.baseMax = (Number(character.hp.max) || 44) - (Number(character.hp.conBonusHp) || 0);
              character.hp.baseMax = (Number(character.hp.baseMax) || 0) + 3;
              character.hp.max = (Number(character.hp.baseMax) || 0) + (Number(character.hp.conBonusHp) || 0);
              character.hp.current = (Number(character.hp.current) || 0) + 3;
            }
          } else if (typeof character.feats[existingIdx] === 'object') {
            character.feats[existingIdx] = { ...character.feats[existingIdx], ...featEntryPayload };
          }
        }
        if (customDbEntry && Array.isArray(masterDb)) {
          const clean = featName.toLowerCase().trim();
          const exDbIdx = masterDb.findIndex(m => m && (m.name || '').toLowerCase().trim() === clean);
          if (exDbIdx >= 0) masterDb[exDbIdx] = customDbEntry;
          else if (!customDbUpdateOnly) masterDb.push(customDbEntry);
        }
      }

      closeQuickLevelFeatModal();
      recalculateCharacterClassSummary();
      saveStateToStorage(true);
      renderLevelProgression();
      renderAll();

      // D&D 3.5e RAW (Unearthed Arcana p.91): Selecting a Flaw immediately grants +1 Bonus Feat!
      if (category === 'Flaw') {
        if (typeof showDiceTopToast === 'function') {
          showDiceTopToast({
            icon: '🎖️',
            title: `Flaw Taken: ${featName} (+1 Bonus Feat Unlocked)`,
            desc: 'Per D&D 3.5e Unearthed Arcana (p. 91), select your bonus feat now!'
          });
        }
        setTimeout(() => {
          openQuickFeatPickerForLevel(targetLvlIdx, 'Flaw Bonus Feat', true);
        }, 120);
      }
    }

    function synthesizeHomebrewFromQuery(queryStr, benefitStr = '', categoryHint = '') {
      const q = String(queryStr || '').trim();
      const b = String(benefitStr || '').trim();
      if (!q && !b) return null;

      // 0. Check if input is a Structured Ability / Breath Weapon / SLA Stat Block first!
      if (typeof RuleMaster !== 'undefined' && typeof RuleMaster.parseStructuredAbilityStatBlock === 'function') {
        const structuredAbility = RuleMaster.parseStructuredAbilityStatBlock(q, b, categoryHint);
        if (structuredAbility && structuredAbility.name) {
          return structuredAbility;
        }
      }

      const combined = `${q} ${b}`;
      // Guard: Never mis-parse damage dice (4d8), Save DCs (DC:10+lvl+Con), or Recharge timers as a flat numeric stat boon
      if (/\b\d+d\d+\b/i.test(combined) || /\bdc\s*[:=]/i.test(combined) || /\b(?:recharge|cooldown)\b/i.test(combined)) {
        return null;
      }

      const isExplicitBoon = categoryHint === 'Homebrew'
        || /\b(homebrew|boon|grant)\b/i.test(q)
        || /\bskill\s*:/i.test(q)
        || /^[+-]\d+\s+[a-z]/i.test(q)
        || /([+-]?\d+)\s*(?:\/|\bper\b|\bevery\b)\s*(\d+)?\s*(?:lvl|level|cl)s?\b/i.test(combined);
      if (!isExplicitBoon) return null;

      // Detect level-scaling pattern (e.g. "+2 +1/4lvl", "+2 + 1 per 4 levels", "+1/2 lvl")
      let baseVal = null;
      let scaleNumer = 0;
      let scaleDenom = 0;
      const dualScaleMatch = combined.match(/([+-]?\d+)\s*(?:[+,]\s*|\s+)([+-]?\d+)\s*(?:\/|\bper\b|\bevery\b)\s*(\d+)?\s*(?:lvl|level|cl)s?\b/i);
      const singleScaleMatch = !dualScaleMatch
        ? combined.match(/([+-]?\d+)\s*(?:\/|\bper\b|\bevery\b)\s*(\d+)?\s*(?:lvl|level|cl)s?\b/i)
        : null;

      if (dualScaleMatch) {
        baseVal = parseInt(dualScaleMatch[1], 10) || 0;
        scaleNumer = parseInt(dualScaleMatch[2], 10) || 1;
        scaleDenom = Math.max(1, parseInt(dualScaleMatch[3], 10) || 1);
      } else if (singleScaleMatch) {
        const beforePart = combined.slice(0, singleScaleMatch.index);
        const leadingNum = beforePart.match(/([+-]?\d+)\s*$/);
        if (leadingNum) {
          baseVal = parseInt(leadingNum[1], 10) || 0;
        } else {
          baseVal = 0;
        }
        scaleNumer = parseInt(singleScaleMatch[1], 10) || 1;
        scaleDenom = Math.max(1, parseInt(singleScaleMatch[2], 10) || 1);
      }

      const numMatch = q.match(/([+-]?\d+)/) || b.match(/([+-]?\d+)/);
      const val = baseVal !== null ? baseVal : (numMatch ? (parseInt(numMatch[1], 10) || 4) : 4);
      const hasScaling = scaleNumer !== 0 && scaleDenom > 0;
      const scaleTermExpr = hasScaling
        ? (scaleDenom === 1
            ? (Math.abs(scaleNumer) === 1 ? '@level' : `${Math.abs(scaleNumer)} * @level`)
            : (Math.abs(scaleNumer) === 1 ? `floor(@level / ${scaleDenom})` : `${Math.abs(scaleNumer)} * floor(@level / ${scaleDenom})`))
        : '';
      const scaleSignOp = scaleNumer < 0 ? '-' : '+';
      const formulaStr = hasScaling
        ? (val !== 0 ? `${val} ${scaleSignOp} ${scaleTermExpr}` : (scaleNumer < 0 ? `-${scaleTermExpr}` : scaleTermExpr))
        : undefined;
      const scaleLabelPart = hasScaling
        ? `${scaleNumer >= 0 ? '+' : ''}${scaleNumer}/${scaleDenom > 1 ? scaleDenom + ' ' : ''}Lvl`
        : '';
      const signStr = hasScaling
        ? (val !== 0 ? `${val >= 0 ? '+' + val : val} (${scaleLabelPart})` : `${scaleLabelPart}`)
        : (val >= 0 ? `+${val}` : `${val}`);
      const benefitDesc = hasScaling
        ? (val !== 0
            ? `${val >= 0 ? '+' + val : val} base bonus, plus ${scaleNumer >= 0 ? '+' + scaleNumer : scaleNumer} per ${scaleDenom > 1 ? scaleDenom + ' character levels' : 'character level'}`
            : `${scaleNumer >= 0 ? '+' + scaleNumer : scaleNumer} per ${scaleDenom > 1 ? scaleDenom + ' character levels' : 'character level'}`)
        : signStr;

      const buildEffectObj = (targetKey, btype = 'Untyped') => (
        formulaStr
          ? { type: 'stat', targets: [targetKey], mode: 'formula', formula: formulaStr, btype }
          : { type: 'stat', targets: [targetKey], mode: 'flat', value: val, btype }
      );

      const skillList = [
        { slug: 'appraise', label: 'Appraise', rx: /\bappraise\b/i },
        { slug: 'balance', label: 'Balance', rx: /\bbalance\b/i },
        { slug: 'bluff', label: 'Bluff', rx: /\bbluff\b/i },
        { slug: 'climb', label: 'Climb', rx: /\bclimb\b/i },
        { slug: 'concentration', label: 'Concentration', rx: /\bconcentration\b/i },
        { slug: 'decipher_script', label: 'Decipher Script', rx: /\bdecipher\s*script\b/i },
        { slug: 'diplomacy', label: 'Diplomacy', rx: /\bdiplomacy\b/i },
        { slug: 'disable_device', label: 'Disable Device', rx: /\bdisable\s*device\b/i },
        { slug: 'disguise', label: 'Disguise', rx: /\bdisguise\b/i },
        { slug: 'escape_artist', label: 'Escape Artist', rx: /\bescape\s*artist\b/i },
        { slug: 'forgery', label: 'Forgery', rx: /\bforgery\b/i },
        { slug: 'gather_information', label: 'Gather Information', rx: /\bgather\s*info(rmation)?\b/i },
        { slug: 'handle_animal', label: 'Handle Animal', rx: /\bhandle\s*animal\b/i },
        { slug: 'heal', label: 'Heal', rx: /\bheal\b/i },
        { slug: 'hide', label: 'Hide', rx: /\bhide\b/i },
        { slug: 'intimidate', label: 'Intimidate', rx: /\bintimidate\b/i },
        { slug: 'jump', label: 'Jump', rx: /\bjump\b/i },
        { slug: 'knowledge', label: 'Knowledge', rx: /\bknowledge\b/i },
        { slug: 'listen', label: 'Listen', rx: /\blisten\b/i },
        { slug: 'move_silently', label: 'Move Silently', rx: /\bmove\s*silently\b/i },
        { slug: 'open_lock', label: 'Open Lock', rx: /\bopen\s*lock\b/i },
        { slug: 'ride', label: 'Ride', rx: /\bride\b/i },
        { slug: 'search', label: 'Search', rx: /\bsearch\b/i },
        { slug: 'sense_motive', label: 'Sense Motive', rx: /\bsense\s*motive\b/i },
        { slug: 'sleight_of_hand', label: 'Sleight of Hand', rx: /\bsleight\s*of\s*hand\b/i },
        { slug: 'spellcraft', label: 'Spellcraft', rx: /\bspellcraft\b/i },
        { slug: 'spot', label: 'Spot', rx: /\bspot\b/i },
        { slug: 'survival', label: 'Survival', rx: /\bsurvival\b/i },
        { slug: 'swim', label: 'Swim', rx: /\bswim\b/i },
        { slug: 'tumble', label: 'Tumble', rx: /\btumble\b/i },
        { slug: 'use_magic_device', label: 'Use Magic Device', rx: /\b(use\s*magic\s*device|umd)\b/i },
        { slug: 'use_rope', label: 'Use Rope', rx: /\buse\s*rope\b/i }
      ];

      for (const sk of skillList) {
        if (sk.rx.test(combined)) {
          return {
            schemaVersion: 3,
            blueprint: 'feat',
            id: `boon_skill_${sk.slug}_${Math.abs(val)}${hasScaling ? '_scale_' + scaleDenom : ''}`,
            name: `Homebrew: ${sk.label} (${signStr})`,
            type: 'Feat',
            category: 'Homebrew',
            prereq: '-',
            source: 'Homebrew / Campaign Grant',
            benefit: b || `Grants ${benefitDesc} on ${sk.label} skill checks (Homebrew).`,
            description: b || `Grants ${benefitDesc} on ${sk.label} skill checks (Homebrew).`,
            effects: [buildEffectObj(`skill.${sk.slug}`, 'Untyped')]
          };
        }
      }

      const statMap = [
        { target: 'ability.str', label: 'Strength', rx: /\b(str|strength)\b/i },
        { target: 'ability.dex', label: 'Dexterity', rx: /\b(dex|dexterity)\b/i },
        { target: 'ability.con', label: 'Constitution', rx: /\b(con|constitution)\b/i },
        { target: 'ability.int', label: 'Intelligence', rx: /\b(int|intelligence)\b/i },
        { target: 'ability.wis', label: 'Wisdom', rx: /\b(wis|wisdom)\b/i },
        { target: 'ability.cha', label: 'Charisma', rx: /\b(cha|charisma)\b/i },
        { target: 'save.fort', label: 'Fortitude Save', rx: /\bfort(itude)?\b/i },
        { target: 'save.ref', label: 'Reflex Save', rx: /\bref(lex)?\b/i },
        { target: 'save.will', label: 'Will Save', rx: /\bwill(\s*save)?\b/i },
        { target: 'save.all', label: 'All Saving Throws', rx: /\ball\s*saves\b/i },
        { target: 'initiative', label: 'Initiative', rx: /\binit(iative)?\b/i },
        { target: 'ac.natural', label: 'Natural Armor AC', rx: /\b(natural\s*armor(\s*ac)?|nat\.?\s*ac|nat\.?\s*armor)\b/i },
        { target: 'ac.deflection', label: 'Deflection AC', rx: /\b(deflection(\s*ac)?|defl\.?\s*ac)\b/i },
        { target: 'ac.dodge', label: 'Dodge AC', rx: /\bdodge(\s*ac)?\b/i },
        { target: 'ac', label: 'Armor Class (AC)', rx: /\b(armor\s*class|ac)\b/i },
        { target: 'attack.all', label: 'Attack Rolls', rx: /\b(attack(\s*rolls?)?|atk)\b/i },
        { target: 'damage.all', label: 'Weapon Damage', rx: /\b(damage(\s*rolls?)?|dmg)\b/i },
        { target: 'hp', label: 'Hit Points (HP)', rx: /\b(hit\s*points|hp)\b/i },
        { target: 'casterLevel', label: 'Caster Level (CL)', rx: /\b(caster\s*level|cl)\b/i }
      ];
      for (const st of statMap) {
        if (st.rx.test(combined) && !/=/.test(q)) {
          return {
            schemaVersion: 3,
            blueprint: 'feat',
            id: `boon_${st.target.replace(/\./g, '_')}_${Math.abs(val)}${hasScaling ? '_scale_' + scaleDenom : ''}`,
            name: `Homebrew: ${st.label} (${signStr})`,
            type: 'Feat',
            category: 'Homebrew',
            prereq: '-',
            source: 'Homebrew / Campaign Grant',
            benefit: b || `Grants ${benefitDesc} to ${st.label} (Homebrew).`,
            description: b || `Grants ${benefitDesc} to ${st.label} (Homebrew).`,
            effects: [buildEffectObj(st.target, 'Untyped')]
          };
        }
      }

      return null;
    }
    window.synthesizeHomebrewFromQuery = synthesizeHomebrewFromQuery;

    function findInLocalCatalogsOrMasterDb(query) {
      if (!query) return null;
      const qLower = query.toLowerCase().trim();
      // Do not fuzzy-hijack explicit Homebrew / skill grant queries with unrelated catalog entries
      if (/\b(homebrew|boon|grant)\b/i.test(qLower) || /\bskill\s*:/i.test(qLower) || /^[+-]\d+\s+[a-z]/i.test(qLower)) {
        if (Array.isArray(masterDb)) {
          const exactBoon = masterDb.find(item => (item.name || '').toLowerCase().trim() === qLower);
          if (exactBoon) {
            return {
              ...exactBoon,
              name: exactBoon.name,
              category: exactBoon.category || 'Homebrew',
              benefit: exactBoon.benefit || exactBoon.description || '',
              source: exactBoon.source || 'Homebrew'
            };
          }
        }
        return null;
      }

      if (typeof RuleMaster !== 'undefined' && RuleMaster.canonicalDictionary) {
        let cleanKey = qLower;
        if (typeof RuleMaster.canonicalDictionary[cleanKey] === 'string') {
          cleanKey = RuleMaster.canonicalDictionary[cleanKey];
        }
        const entry = RuleMaster.canonicalDictionary[cleanKey];
        if (entry && typeof entry === 'object') {
          return {
            ...entry,
            name: entry.name || cleanKey,
            category: entry.type || entry.category || 'Feat',
            benefit: entry.benefit || entry.description || '',
            source: entry.source || 'PHB'
          };
        }
      }

      if (Array.isArray(masterDb)) {
        const m = masterDb.find(item => (item.name || '').toLowerCase().trim() === qLower)
          || masterDb.find(item => (item.name || '').toLowerCase().includes(qLower));
        if (m) {
          return {
            ...m,
            name: m.name,
            category: m.type || m.category || 'Feat',
            benefit: m.benefit || m.description || '',
            source: m.source || 'Master DB'
          };
        }
      }

      if (typeof getCombinedFeatCatalog === 'function') {
        const cat = getCombinedFeatCatalog();
        const f = cat.find(item => (item.name || '').toLowerCase().trim() === qLower)
          || cat.find(item => (item.name || '').toLowerCase().includes(qLower));
        if (f) {
          return {
            ...f,
            name: f.name,
            category: f.category || 'Feat',
            benefit: f.benefit || '',
            source: f.source || 'Feat Catalog'
          };
        }
      }

      return null;
    }

    async function triggerRuleMasterForQuickFeat() {
      const nameInput = document.getElementById('quick-feat-name');
      const catSel = document.getElementById('quick-feat-category');
      const benefitInput = document.getElementById('quick-feat-benefit');
      const statusEl = document.getElementById('quick-feat-ai-status');

      const query = (nameInput?.value || '').trim();
      if (!query) {
        if (statusEl) {
          statusEl.className = 'mt-1.5 text-[11px] p-2 rounded-lg bg-amber-950/80 border border-amber-600/60 text-amber-200 block';
          statusEl.innerHTML = '⚠️ Please enter a feat or ability name to search.';
        } else {
          showToast('Please enter a feat or ability name to search.', 'error', { wrap: true });
        }
        nameInput?.focus();
        return;
      }

      if (statusEl) {
        statusEl.className = 'mt-1.5 text-[11px] p-2 rounded-lg bg-indigo-950/80 border border-indigo-600/60 text-indigo-200 block animate-pulse';
        statusEl.innerHTML = `<span>⏳</span> <span>Searching "${UI.escapeHtml(query)}"...</span>`;
      }

      // 0. Check if query is a Structured Ability Stat Block or direct Homebrew / Skill / Stat Grant
      const instantBoon = synthesizeHomebrewFromQuery(query, benefitInput?.value || '', catSel?.value || '');
      if (instantBoon) {
        window._lastQuickFeatAiV2Entry = instantBoon;
        if (nameInput) nameInput.value = instantBoon.name;
        if (benefitInput) benefitInput.value = instantBoon.benefit;
        const isStructuredAbility = Boolean(instantBoon.ruleFlags && instantBoon.ruleFlags.isStructuredAbility);
        if (catSel) {
          if (isStructuredAbility) {
            if (catSel.value !== 'Homebrew' && catSel.value !== 'Racial Trait') {
              catSel.value = 'Special Ability';
            }
          } else {
            catSel.value = 'Homebrew';
          }
        }
        if (isStructuredAbility && Array.isArray(masterDb)) {
          const cleanName = (instantBoon.name || '').toLowerCase().trim();
          const exIdx = masterDb.findIndex(m => m && (m.name || '').toLowerCase().trim() === cleanName);
          if (exIdx >= 0) masterDb[exIdx] = instantBoon;
          else masterDb.push(instantBoon);
        }
        quickFeatSearchQuery = instantBoon.name;
        updateQuickFeatTargetSelector(instantBoon.name);
        updateQuickFeatPrereqBadge();
        renderQuickFeatSearchResults();
        const refreshedStatusEl = document.getElementById('quick-feat-ai-status') || statusEl;
        if (refreshedStatusEl) {
          if (isStructuredAbility) {
            const pills = (typeof RuleMaster !== 'undefined' && typeof RuleMaster.getEntrySummaryPills === 'function')
              ? RuleMaster.getEntrySummaryPills(instantBoon)
              : [];
            refreshedStatusEl.className = 'mt-1.5 text-[11px] p-2 rounded-lg bg-emerald-950/80 border border-emerald-600/60 text-emerald-200 block';
            refreshedStatusEl.innerHTML = `<span>✨</span> Parsed Canonical V3 Ability (0ms): <b>${UI.escapeHtml(instantBoon.name)}</b> <span class="font-mono text-amber-300">[${UI.escapeHtml(pills.join(' • ') || instantBoon.benefit)}]</span>`;
          } else {
            const modSummary = (instantBoon.effects || []).filter(e => e && e.type === 'stat').map(e => {
              const tgt = Array.isArray(e.targets) ? e.targets.join(', ') : (e.target || '');
              return e.formula ? `${tgt} = ${e.formula}` : `${tgt} ${e.value >= 0 ? '+' : ''}${e.value}`;
            }).join(', ');
            refreshedStatusEl.className = 'mt-1.5 text-[11px] p-2 rounded-lg bg-emerald-950/80 border border-emerald-600/60 text-emerald-200 block';
            refreshedStatusEl.innerHTML = `<span>🌟</span> Standardized &amp; Synthesized Canonical V3 Homebrew: <b>${UI.escapeHtml(instantBoon.name)}</b> <span class="font-mono text-amber-300">[${UI.escapeHtml(modSummary)}]</span>`;
          }
        }
        return;
      }

      // 1. Önce yerel veritabanları ve katalogları kontrol et
      const localMatch = findInLocalCatalogsOrMasterDb(query);
      if (localMatch) {
        window._lastQuickFeatAiV2Entry = localMatch;
        if (nameInput) nameInput.value = localMatch.name;
        if (benefitInput) benefitInput.value = localMatch.benefit || '';
        if (catSel && localMatch.category) {
          const lcat = localMatch.category.toLowerCase();
          if (lcat.includes('special ability') || localMatch.category === 'Special Ability') {
            catSel.value = 'Special Ability';
          } else if (lcat.includes('flaw')) {
            catSel.value = 'Flaw';
          } else if (lcat.includes('boon')) {
            catSel.value = 'Homebrew';
          } else if (lcat.includes('racial')) {
            catSel.value = 'Racial Trait';
          }
        }
        updateQuickFeatTargetSelector(localMatch.name);
        updateQuickFeatPrereqBadge();
        if (statusEl) {
          statusEl.className = 'mt-1.5 text-[11px] p-2 rounded-lg bg-emerald-950/80 border border-emerald-600/60 text-emerald-200 block';
          statusEl.innerHTML = `<span>✅</span> Loaded <b>${UI.escapeHtml(localMatch.name)}</b> (${UI.escapeHtml(localMatch.source || 'D&D 3.5e')}) from local compendium!`;
        }
        return;
      }

      // 2. Rule Master sorgusu
      const apiKey = (typeof RuleMaster !== 'undefined' && RuleMaster.getApiKey)
        ? RuleMaster.getApiKey()
        : (localStorage.getItem('gemini_api_key') || '');

      if (!apiKey) {
        if (statusEl) {
          statusEl.className = 'mt-1.5 text-[11px] p-2 rounded-lg bg-amber-950/80 border border-amber-600/60 text-amber-200 block';
          statusEl.innerHTML = `<span>⚠️</span> Not found in local compendium. Enter your Gemini API Key in Rule Master (top bar) to search via AI.`;
        }
        return;
      }

      try {
        const selectedCat = catSel?.value || 'Regular Feat';
        const categoryHint = selectedCat === 'Special Ability'
          ? 'Special Ability'
          : (selectedCat === 'Homebrew' || /\b(boon|grant)\b/i.test(query)
              ? 'Homebrew'
              : (selectedCat === 'Flaw' ? 'Flaw' : (selectedCat === 'Racial Trait' ? 'Racial Trait' : 'Feat')));
        const statusProxy = {
          set textContent(val) {
            if (statusEl) statusEl.innerHTML = `<span>⏳</span> <span>${val}</span>`;
          }
        };
        const rows = await RuleMaster.fetchSingleAiRuleRows(query, categoryHint, apiKey, statusProxy);
        if (rows && rows.length > 0) {
          const rawTop = rows[0];
          const v2Entry = (typeof RuleMaster !== 'undefined' && typeof RuleMaster.ensureV2 === 'function')
            ? RuleMaster.ensureV2(Array.isArray(rawTop) ? RuleMaster.normalizeEntry(rawTop, true) : rawTop)
            : rawTop;
          const rawFeatName = (Array.isArray(rawTop) ? rawTop[0] : v2Entry?.name) || query;
          const featName = (typeof RuleMaster !== 'undefined' && typeof RuleMaster.standardizeName === 'function')
            ? RuleMaster.standardizeName(rawFeatName, categoryHint)
            : rawFeatName;
          const featType = (Array.isArray(rawTop) ? rawTop[1] : v2Entry?.type) || 'Feat';
          const featPrereq = (Array.isArray(rawTop) ? rawTop[2] : v2Entry?.prereq) || '-';
          const featSource = (Array.isArray(rawTop) ? rawTop[4] : v2Entry?.source) || 'D&D 3.5e';
          const featBenefit = (Array.isArray(rawTop) ? rawTop[5] : (v2Entry?.benefit || v2Entry?.description)) || '';

          window._lastQuickFeatAiV2Entry = v2Entry && typeof v2Entry === 'object' ? { ...v2Entry, name: featName, benefit: featBenefit } : null;

          if (nameInput) nameInput.value = featName;
          if (benefitInput) benefitInput.value = featBenefit;
          if (catSel) {
            if (categoryHint === 'Homebrew' || /homebrew/i.test(featName) || /homebrew/i.test(featSource)) {
              catSel.value = 'Homebrew';
            } else if (featType === 'Special Ability' || categoryHint === 'Special Ability') {
              catSel.value = 'Special Ability';
            } else if (catSel.value !== 'Class Bonus Feat' && catSel.value !== 'Homebrew' && catSel.value !== 'Flaw') {
              catSel.value = 'Regular Feat';
            }
          }

          if (Array.isArray(masterDb)) {
            const clean = featName.toLowerCase().trim();
            if (!masterDb.some(m => (m.name || '').toLowerCase().trim() === clean)) {
              masterDb.push(v2Entry && typeof v2Entry === 'object' && !Array.isArray(v2Entry) ? {
                ...v2Entry,
                schemaVersion: 3,
                name: featName,
                type: featType,
                slot: v2Entry.slot || 'None',
                prereq: featPrereq,
                source: featSource,
                benefit: featBenefit,
                description: v2Entry.description || featBenefit,
                effects: Array.isArray(v2Entry.effects) ? JSON.parse(JSON.stringify(v2Entry.effects)) : []
              } : {
                schemaVersion: 3,
                blueprint: 'feat',
                id: 'feat_' + clean.replace(/[^a-z0-9]+/g, '_'),
                name: featName,
                type: featType,
                slot: 'None',
                prereq: featPrereq,
                source: featSource,
                benefit: featBenefit,
                description: featBenefit,
                effects: [],
                modes: []
              });
              saveStateToStorage();
            }
          }

          quickFeatSearchQuery = featName;
          updateQuickFeatTargetSelector(featName);
          updateQuickFeatPrereqBadge();
          renderQuickFeatSearchResults();

          const refreshedStatusEl = document.getElementById('quick-feat-ai-status') || statusEl;
          if (refreshedStatusEl) {
            refreshedStatusEl.className = 'mt-1.5 text-[11px] p-2 rounded-lg bg-emerald-950/80 border border-emerald-600/60 text-emerald-200 block';
            refreshedStatusEl.innerHTML = `<span>✨</span> Standardized &amp; Fetched <b>${featName}</b> [${featSource}] with Rule Master!`;
          }
        } else {
          if (statusEl) {
            statusEl.className = 'mt-1.5 text-[11px] p-2 rounded-lg bg-rose-950/80 border border-rose-600/60 text-rose-200 block';
            statusEl.innerHTML = `<span>❌</span> No official D&D 3.5e rule found for "${UI.escapeHtml(query)}".`;
          }
        }
      } catch (err) {
        if (statusEl) {
          statusEl.className = 'mt-1.5 text-[11px] p-2 rounded-lg bg-rose-950/80 border border-rose-600/60 text-rose-200 block';
          statusEl.innerHTML = `<span>⚠️</span> Error: ${err.message || err}`;
        }
      }
    }
    // Official D&D 3.5e Base & Prestige Classes are hydrated from database/srd_classes_races.json via SrdCompendium
    const DND35_EXTRA_CLASSES = {};

    async function searchOrAddClassWithRuleMaster() {
      const input = document.getElementById('change-class-search-input');
      const statusEl = document.getElementById('change-class-search-status');
      const query = (input?.value || '').trim();
      if (!query) {
        if (statusEl) {
          statusEl.className = 'text-[11px] p-2.5 rounded-lg bg-amber-950/80 border border-amber-600/60 text-amber-200 block';
          statusEl.innerHTML = '⚠️ Please enter a class name to search.';
        } else {
          showToast('Please enter a class name to search.', 'error', { wrap: true });
        }
        input?.focus();
        return;
      }

      if (statusEl) {
        statusEl.className = 'text-[11px] p-2.5 rounded-lg bg-indigo-950/80 border border-indigo-600/60 text-indigo-200 block animate-pulse';
        statusEl.innerHTML = `<span>⏳</span> <span>Searching class "${UI.escapeHtml(query)}"...</span>`;
      }

      const qLower = query.toLowerCase();

      // 1. Mevcut tanımlı sınıfları kontrol et (Exact, Multi-Token veya Fuzzy)
      const allDefs = getAvailableClassDefs();
      const matchedKey = Object.keys(allDefs).find(k => k.toLowerCase() === qLower)
        || Object.keys(allDefs).find(k => matchesClassSearchQuery(k, allDefs[k], qLower));

      if (matchedKey) {
        populateChangeClassSelect(matchedKey);
        onChangeClassSelectChange();
        if (typeof filterChangeClassSearch === 'function') filterChangeClassSearch();
        if (statusEl) {
          statusEl.className = 'text-[11px] p-2.5 rounded-lg bg-emerald-950/80 border border-emerald-600/60 text-emerald-200 block';
          statusEl.innerHTML = `<span>✅</span> Found and selected <b>${matchedKey}</b> in your class list!`;
        }
        return;
      }

      // 2. Yerleşik resmi D&D 3.5e ek sınıflar ve prestij sınıfları kütüphanesini kontrol et
      let foundExtra = null;
      let extraName = null;
      for (const [eName, eDef] of Object.entries(DND35_EXTRA_CLASSES)) {
        if (eName.toLowerCase() === qLower || eName.toLowerCase().includes(qLower)) {
          foundExtra = eDef;
          extraName = eName;
          break;
        }
      }

      if (foundExtra) {
        const newClassDef = {
          name: extraName,
          hd: foundExtra.hd,
          bab: foundExtra.bab,
          fort: foundExtra.fort,
          ref: foundExtra.ref,
          will: foundExtra.will,
          skills: foundExtra.skills,
          source: foundExtra.source,
          isCustom: true,
          features: foundExtra.features ? { 1: [{ name: foundExtra.features, category: 'Special Ability', type: 'Ex', summary: foundExtra.features }] } : {}
        };

        if (!Array.isArray(character.customClasses)) character.customClasses = [];
        const exIdx = character.customClasses.findIndex(c => c.name.toLowerCase() === extraName.toLowerCase());
        if (exIdx >= 0) {
          character.customClasses[exIdx] = newClassDef;
        } else {
          character.customClasses.push(newClassDef);
        }

        if (Array.isArray(masterDb)) {
          const inDb = masterDb.find(m => m && (m.name || '').toLowerCase() === extraName.toLowerCase() && (m.type === 'Class' || m.category === 'Class'));
          if (!inDb) {
            masterDb.push({
              name: extraName,
              type: 'Class',
              category: 'Class',
              hd: foundExtra.hd,
              bab: foundExtra.bab,
              fort: foundExtra.fort,
              ref: foundExtra.ref,
              will: foundExtra.will,
              skills: foundExtra.skills,
              source: foundExtra.source,
              desc: foundExtra.features || `${extraName} (${foundExtra.source})`
            });
          }
        }

        syncCustomClassesToRuleEngine();
        saveStateToStorage(true);
        populateChangeClassSelect(extraName);
        onChangeClassSelectChange();
        if (typeof filterChangeClassSearch === 'function') filterChangeClassSearch();

        const babDisplay = foundExtra.bab === 1.0 ? 'Full BAB (+1/lvl)' : (foundExtra.bab === 0.75 ? '3/4 BAB (+0.75/lvl)' : '1/2 BAB (+0.5/lvl)');
        if (statusEl) {
          statusEl.className = 'text-[11px] p-2.5 rounded-lg bg-emerald-950/80 border border-emerald-600/60 text-emerald-200 block';
          statusEl.innerHTML = `<span>✨</span> Added and selected <b>${extraName}</b> from D&D 3.5e compendium! (HD: d${foundExtra.hd} • ${babDisplay} • Source: ${UI.escapeHtml(foundExtra.source)})`;
        }
        return;
      }

      // 3. Rule Master (AI / Gemini) ile resmi 3.5e kitaplarından ve Unearthed Arcana varyantlarından getir
      const apiKey = (typeof RuleMaster !== 'undefined' && RuleMaster.getApiKey)
        ? RuleMaster.getApiKey()
        : (localStorage.getItem('gemini_api_key') || '');

      if (apiKey && typeof RuleMaster !== 'undefined' && typeof RuleMaster.getAvailableGeminiModels === 'function') {
        try {
          const rawModels = await RuleMaster.getAvailableGeminiModels(apiKey, false, 'QUICK_SEARCH');
          const availableModels = typeof RuleMaster._expandGeminiCandidates === 'function'
            ? RuleMaster._expandGeminiCandidates(RuleMaster._sanitizeModelList(rawModels))
            : rawModels;
          const prompt = `You are a D&D 3.5e RAW & Variant Class expert and database builder.
D&D 3.5E RAW + UNEARTHED ARCANA VARIANTS + SPLATBOOKS + ACFs:
- Consult official D&D 3.5e publications (PHB I & II, DMG, Complete Series, Tome of Battle, Unearthed Arcana Variant Classes p.47-70 such as "Rogue (Adventurer Variant)" / Martial Feat Rogue which trades Sneak Attack at levels 1, 3, 5..19 for Fighter Bonus Feats, "Fighter (Thug Variant)", "Cleric (Cloistered Cleric)", "Wizard (Domain Wizard)", "Ranger (Urban Ranger)", "Barbarian (Whirling Frenzy)", Dragon Magazine Compendium, Racial Substitution Levels).
- Correct typos and comma-separated variant queries automatically (e.g. "rogue, Adventuerer" -> "Rogue (Adventurer Variant)").
- NEVER output placeholder names like "Non-Existent Class" or "Unknown".

User wants to add this D&D 3.5e class or class variant: "${query}".
Output ONLY a single valid JSON object strictly matching this schema:
{
  "name": "Canonical Class or Variant Name (e.g. Rogue (Adventurer Variant))",
  "type": "Base Class" or "Prestige Class",
  "maxLevel": 20,
  "hd": 6, // integer: 4, 6, 8, 10, or 12
  "bab": 0.75, // float: 1.0 (Full BAB: +1/lvl), 0.75 (Average: 3/4), or 0.5 (Poor: 1/2)
  "fort": "poor", // "good" or "poor"
  "ref": "good", // "good" or "poor"
  "will": "poor", // "good" or "poor"
  "skills": 8, // integer: 2, 4, 6, or 8 (base skill points per level)
  "classSkills": ["Spot", "Listen", "Tumble"],
  "source": "Book Name and page (e.g. Unearthed Arcana p.58, Complete Warrior p.10)",
  "role": "Role summary in English",
  "bonusFeatLevels": [1, 3, 5, 7, 9, 11, 13, 15, 17, 19],
  "featuresSummary": "Key features e.g. Trapfinding, Evasion, Fighter Bonus Feats (in place of Sneak Attack)",
  "effects": [] // Optional Pure Canonical V3 effects[] blocks (NEVER emit modifiers or damageParts)
}
Output raw JSON only. Do not wrap in markdown quotes.`;

          for (const model of availableModels) {
            const resp = (typeof RuleMaster._postGeminiV3Json === 'function')
              ? await RuleMaster._postGeminiV3Json(model, apiKey, prompt, {
                  temperature: 0.1,
                  timeoutMs: 12000,
                  useSchema: true,
                  schema: RuleMaster.V3_CLASS_JSON_SCHEMA
                })
              : await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    contents: [{ parts: [{ text: prompt }] }],
                    generationConfig: { responseMimeType: 'application/json', temperature: 0.1 }
                  })
                });

            if (resp.ok) {
              const json = await resp.json();
              const replyText = json.candidates?.[0]?.content?.parts?.[0]?.text;
              if (replyText) {
                const parsed = JSON.parse(replyText);
                const cName = (parsed?.name || '').trim();
                if (!cName || /^(null|none|unknown|non-existent|nonexistent|invalid|n\/a)/i.test(cName)) {
                  break;
                }
                const newClassDef = {
                  name: cName,
                  type: (parsed.type || '').toLowerCase().includes('prestige') ? 'Prestige Class' : 'Base Class',
                  maxLevel: Number(parsed.maxLevel) || 20,
                  hd: Number(parsed.hd) || 8,
                  bab: Number(parsed.bab) || 0.75,
                  fort: parsed.fort === 'good' ? 'good' : 'poor',
                  ref: parsed.ref === 'good' ? 'good' : 'poor',
                  will: parsed.will === 'good' ? 'good' : 'poor',
                  skills: Number(parsed.skills) || 2,
                  source: parsed.source || 'Rule Master',
                  role: parsed.role || '',
                  bonusFeatLevels: Array.isArray(parsed.bonusFeatLevels) ? parsed.bonusFeatLevels : [],
                  isCustom: true,
                  features: parsed.featuresSummary ? { 1: [{ name: parsed.featuresSummary, category: 'Special Ability', type: 'Ex', summary: parsed.featuresSummary }] } : {}
                };

                if (!Array.isArray(character.customClasses)) character.customClasses = [];
                const exIdx = character.customClasses.findIndex(c => c.name.toLowerCase() === cName.toLowerCase());
                if (exIdx >= 0) {
                  character.customClasses[exIdx] = newClassDef;
                } else {
                  character.customClasses.push(newClassDef);
                }

                if (Array.isArray(masterDb)) {
                  const inDb = masterDb.find(m => m && (m.name || '').toLowerCase() === cName.toLowerCase() && (m.type === 'Class' || m.category === 'Class'));
                  if (!inDb) {
                    const summaryText = parsed.featuresSummary || `${cName} (${newClassDef.source})`;
                    const babCanon = newClassDef.bab >= 1 ? 'full' : (newClassDef.bab >= 0.7 ? '3/4' : '1/2');
                    const goodSaves = [
                      newClassDef.fort === 'good' ? 'fort' : '',
                      newClassDef.ref === 'good' ? 'ref' : '',
                      newClassDef.will === 'good' ? 'will' : ''
                    ].filter(Boolean);
                    const classSkillsArr = Array.isArray(parsed.classSkills) ? parsed.classSkills : [];
                    const rawV3Class = {
                      schemaVersion: 3,
                      blueprint: 'class',
                      id: 'cls-' + cName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
                      name: cName,
                      type: 'Class',
                      category: 'Class',
                      slot: 'None',
                      hitDie: `d${newClassDef.hd}`,
                      hd: newClassDef.hd,
                      bab: newClassDef.bab,
                      fort: newClassDef.fort,
                      ref: newClassDef.ref,
                      will: newClassDef.will,
                      skillPoints: newClassDef.skills,
                      skills: newClassDef.skills,
                      classSkills: classSkillsArr,
                      progression: {
                        mode: newClassDef.type === 'Prestige Class' ? 'prestige' : 'base',
                        maxLevel: newClassDef.maxLevel || 20,
                        hitDie: `d${newClassDef.hd}`,
                        bab: babCanon,
                        goodSaves,
                        skillPointsPerLevel: newClassDef.skills,
                        classSkills: classSkillsArr
                      },
                      source: newClassDef.source,
                      benefit: summaryText,
                      description: summaryText,
                      text: summaryText,
                      desc: summaryText,
                      effects: Array.isArray(parsed.effects) ? parsed.effects : [],
                      powers: [],
                      choices: [],
                      modes: []
                    };
                    const cleanV3Class = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.sanitizeV3Entry === 'function')
                      ? RuleEngine.sanitizeV3Entry(rawV3Class, { defaultBlueprint: 'class' })
                      : rawV3Class;
                    masterDb.push(cleanV3Class);
                  }
                }

                syncCustomClassesToRuleEngine();
                saveStateToStorage(true);
                populateChangeClassSelect(cName);
                onChangeClassSelectChange();

                const babDisplay = newClassDef.bab === 1.0 ? 'Full BAB (+1/lvl)' : (newClassDef.bab === 0.75 ? '3/4 BAB (+0.75/lvl)' : '1/2 BAB (+0.5/lvl)');
                if (statusEl) {
                  statusEl.className = 'text-[11px] p-2.5 rounded-lg bg-emerald-950/80 border border-emerald-600/60 text-emerald-200 block';
                  statusEl.innerHTML = `<span>✨</span> Fetched and added <b>${UI.escapeHtml(cName)}</b> with Rule Master with D&D 3.5e RAW stats! (HD: d${newClassDef.hd} • ${babDisplay} • Source: ${UI.escapeHtml(newClassDef.source)})`;
                }
                return;
              }
            }
          }
        } catch (e) {
          console.warn("Rule Master class AI search error:", e);
        }
      }

      // 4. API anahtarı yoksa veya bulunamazsa dengeli temel kurguyla listeye ekle
      const fallbackDef = {
        name: query,
        hd: 8,
        bab: 0.75,
        fort: 'poor',
        ref: 'poor',
        will: 'good',
        skills: 4,
        source: 'Custom / 3.5e',
        isCustom: true,
        features: {}
      };

      if (!Array.isArray(character.customClasses)) character.customClasses = [];
      character.customClasses.push(fallbackDef);
      syncCustomClassesToRuleEngine();
      saveStateToStorage(true);
      populateChangeClassSelect(query);
      onChangeClassSelectChange();

      if (statusEl) {
        statusEl.className = 'text-[11px] p-2.5 rounded-lg bg-amber-950/80 border border-amber-600/60 text-amber-200 block';
        statusEl.innerHTML = `<span>⚠️</span> "${UI.escapeHtml(query)}" was not found in the local compendium and no Gemini API key is configured; added with balanced default stats (d8 HD, 3/4 BAB). You can customize it via "Add Custom / Prestige Class".`;
      }
    }

    // ====================================================
      // ⬆️ LEVEL UP WIZARD & LEVEL PLANNING (1-30) FUNCTIONS
    // ====================================================
    // â¬†ï¸ LEVEL UP WIZARD & LEVEL PLANNING (1-30) FUNCTIONS
    // ====================================================
      let levelUpModalFeatSlots = [];
      let activeFeatPickerSlotIndex = 0;
      let activeLevelUpFeatSearchSlot = null;
      let levelUpFeatSearchFilters = {};
      let levelUpFeatSearchQueries = {};

      /**
       * D&D 3.5e RAW Feat Prerequisite Engine
       * Evaluates prospective BAB, ability scores (including Level Up +1 stat increase),
       * known feats (character feats, active progression, earlier slots in current level up),
       * caster level, and skill ranks in a fully parametric manner.
       */

    // ====================================================
    // ⚔️ D&D 3.5e RAW FEAT DUPLICATE & RETAKE VALIDATION
    // ====================================================
    const UNLIMITED_REPEATABLE_FEATS = new Set([
      'toughness',
      'extra turning',
      'improved natural armor'
    ]);

    const TARGETED_REPEATABLE_FEATS = new Set([
      'weapon focus',
      'greater weapon focus',
      'epic weapon focus',
      'weapon specialization',
      'greater weapon specialization',
      'epic weapon specialization',
      'chosen weapon specialization',
      'improved critical',
      'power critical',
      'weapon supremacy',
      'exotic weapon proficiency',
      'martial weapon proficiency',
      'simple weapon proficiency',
      'rapid reload',
      'improved natural attack',
      'spell focus',
      'greater spell focus',
      'epic spell focus',
      'skill focus',
      'epic skill focus',
      'energy resistance',
      'energy substitution',
      'privileged energy',
      'shield specialization',
      'armor specialization',
      'extra spell',
      'extra slot',
      'extra invocation'
    ]);

    function cleanFeatNameString(str) {
      if (!str) return '';
      return String(str).replace(/^[🌟🎖️⚔️⚠️🔮💪🧬✨\s]+(\[.*?\])?\s*/, '').trim();
    }

    let _prereqTurnCache = new Map();
    let _prereqTurnClearScheduled = false;
    function _getPrereqTurnBucket(key) {
      if (!_prereqTurnClearScheduled) {
        _prereqTurnClearScheduled = true;
        Promise.resolve().then(() => {
          _prereqTurnCache.clear();
          _prereqTurnClearScheduled = false;
        });
      }
      return _prereqTurnCache.get(key);
    }

    function isFeatAlreadyTakenByCharacter(featName, excludeContext = {}) {
      if (!featName) return { isTaken: false, reason: '' };

      const cleanCandidate = cleanFeatNameString(featName);
      const candBase = cleanCandidate.replace(/\(.*?\)/g, '').trim().toLowerCase();
      const candFull = cleanCandidate.toLowerCase();
      const hasParens = cleanCandidate.includes('(') && cleanCandidate.includes(')');

      // 1. Unlimited repeatable feats (e.g. Toughness, Extra Turning)
      if (UNLIMITED_REPEATABLE_FEATS.has(candBase)) {
        return { isTaken: false, reason: '' };
      }

      // 2. Collect all taken feats across build (memoized per synchronous turn)
      const takenKey = `taken_${excludeContext.levelIdx ?? 'none'}_${excludeContext.featIdx ?? 'none'}_${excludeContext.slotIdx ?? 'none'}`;
      let cachedSets = _getPrereqTurnBucket(takenKey);
      if (!cachedSets) {
        const takenFullSet = new Set();
        const takenBaseSet = new Set();
        const takenBaseCounts = new Map();
        const recordTaken = (c) => {
          const full = c.toLowerCase();
          const base = c.replace(/\(.*?\)/g, '').trim().toLowerCase();
          takenFullSet.add(full);
          takenBaseSet.add(base);
          takenBaseCounts.set(base, (takenBaseCounts.get(base) || 0) + 1);
        };

        // From character.feats
        if (typeof character !== 'undefined' && Array.isArray(character.feats)) {
          character.feats.forEach(f => {
            const raw = typeof f === 'string' ? f : (f?.name || '');
            const c = cleanFeatNameString(raw);
            if (!c || c.startsWith('+1 Stat') || c.includes('Stat:') || c.includes('Primary CL')) return;
            recordTaken(c);
          });
        }

        // Feats granted by data (race / template / class feature / item) cannot be taken a second time
        if (typeof character !== 'undefined' && typeof RuleEngine !== 'undefined' && typeof RuleEngine.getGrantedFeatList === 'function') {
          RuleEngine.getGrantedFeatList(character).forEach(gf => {
            const c = cleanFeatNameString(gf.name || '');
            if (c) recordTaken(c);
          });
        }

        // From character.levelProgression
        if (typeof character !== 'undefined' && Array.isArray(character.levelProgression)) {
          character.levelProgression.forEach((lvl, lIdx) => {
            if (!lvl || lvl.active === false || !Array.isArray(lvl.feats)) return;
            lvl.feats.forEach((fStr, fIdx) => {
              if (excludeContext.levelIdx !== undefined && excludeContext.levelIdx === lIdx && excludeContext.featIdx !== undefined && excludeContext.featIdx === fIdx) {
                return;
              }
              const c = cleanFeatNameString(fStr);
              if (!c || c.startsWith('+1 Stat') || c.includes('Stat:') || c.includes('Primary CL') || c.includes('Caster Lvl')) return;
              recordTaken(c);
            });
          });
        }

        // From Level-Up Wizard active slots
        if (typeof levelUpModalFeatSlots !== 'undefined' && Array.isArray(levelUpModalFeatSlots)) {
          levelUpModalFeatSlots.forEach((slot, sIdx) => {
            if (excludeContext.slotIdx !== undefined && excludeContext.slotIdx === sIdx) return;
            const c = cleanFeatNameString(slot.name || '');
            if (!c) return;
            recordTaken(c);
          });
        }
        cachedSets = { takenFullSet, takenBaseSet, takenBaseCounts };
        _prereqTurnCache.set(takenKey, cachedSets);
      }
      const { takenFullSet, takenBaseSet, takenBaseCounts } = cachedSets;

      // 2.5. Lookup custom R8.6 repeatability metadata from masterDb / catalog
      let customEntry = null;
      if (typeof masterDb !== 'undefined' && Array.isArray(masterDb)) {
        customEntry = masterDb.find(m => {
          if (!m || !m.name) return false;
          const mLow = String(m.name).trim().toLowerCase();
          return mLow === candFull || mLow.replace(/\(.*?\)/g, '').trim() === candBase;
        }) || null;
      }

      // 3. Targeted repeatable feats (e.g. Weapon Focus, Spell Focus, or custom targetRepeatable)
      if (TARGETED_REPEATABLE_FEATS.has(candBase) || (customEntry && customEntry.targetRepeatable === true)) {
        if (hasParens) {
          if (takenFullSet.has(candFull)) {
            return {
              isTaken: true,
              reason: `Your character already has "${cleanCandidate}" (cannot be taken twice for the same target weapon/school).`
            };
          }
          return { isTaken: false, reason: '' };
        } else {
          // Generic targeted feat without target yet
          return { isTaken: false, reason: '' };
        }
      }

      // 3.5. Custom stackable / multi-rank feats (R8.6 maxRanks > 1 or stackable: true)
      if (customEntry && (Number(customEntry.maxRanks) > 1 || customEntry.stackable === true)) {
        const maxAllowed = Number(customEntry.maxRanks) > 1 ? Number(customEntry.maxRanks) : 20;
        const currentTaken = takenBaseCounts.get(candBase) || 0;
        if (currentTaken >= maxAllowed) {
          return {
            isTaken: true,
            reason: `Your character has already taken "${cleanCandidate}" the maximum number of times (${maxAllowed}x).`
          };
        }
        return { isTaken: false, reason: '' };
      }

      // 4. Standard non-repeatable feats
      if (takenBaseSet.has(candBase) || takenFullSet.has(candFull)) {
        return {
          isTaken: true,
          reason: `Your character already has "${cleanCandidate}" (per D&D 3.5e RAW, a non-stacking feat can only be taken once).`
        };
      }

      return { isTaken: false, reason: '' };
    }

      function checkFeatPrerequisites(feat, slotIdx = 0, targetLevelIdx = null, slotContractOverride = null) {
        if (!feat) return { hasPrereqs: false, allMet: true, checks: [], rawPrereq: '', isAlreadyKnownFromClass: false, alreadyKnownReason: '', isAlreadyTaken: false, alreadyKnownBadgeText: '' };

        // Hydrate full feat definition from catalog if only { name } was passed
        let resolvedFeat = feat;
        const featName = (feat.name || '').trim();
        if (!feat.prereq && !feat.prerequisites && !feat.category && featName) {
          const baseClean = featName.replace(/\(.*?\)/g, '').trim().toLowerCase();
          const catPool = getCombinedFeatCatalog(true);
          const match = catPool.find(f => (f.name || '').toLowerCase() === featName.toLowerCase()) || catPool.find(f => (f.name || '').toLowerCase() === baseClean);
          if (match) resolvedFeat = { ...match, ...feat, name: featName };
        }

        // Slot Contract RAW Prerequisite Bypass (e.g. Monk 1st/2nd/6th level bonus feats, Ranger combat style feats)
        const effContract = slotContractOverride || (typeof activeQuickFeatSlotContract !== 'undefined' ? activeQuickFeatSlotContract : null);
        if (effContract && effContract.bypassPrereqs === true) {
          const fn = featName.toLowerCase();
          if (Array.isArray(effContract.choices) && effContract.choices.some(c => c.toLowerCase() === fn || fn.includes(c.toLowerCase()))) {
            return {
              hasPrereqs: true,
              allMet: true,
              checks: [{ label: 'RAW Class Exemption', met: true, info: 'Granted without prerequisites per D&D 3.5e RAW class feature rules' }],
              rawPrereq: _prereqText(resolvedFeat) || '-',
              isAlreadyKnownFromClass: false,
              alreadyKnownReason: '',
              isAlreadyTaken: false,
              alreadyKnownBadgeText: ''
            };
          }
        }

        const featNameNorm = featName.toLowerCase().replace(/[^a-z0-9]/g, '');
        let isAlreadyKnownFromClass = false;
        let alreadyKnownReason = '';
        let isAlreadyTaken = false;

        // 1. Unified D&D 3.5e Proficiencies lookup via RuleEngine (memoized per turn)
        const profCacheKey = `prof_${targetLevelIdx ?? 'all'}`;
        let prof = _getPrereqTurnBucket(profCacheKey);
        if (!prof) {
          if (typeof RuleEngine !== 'undefined' && RuleEngine.getCharacterProficiencies) {
            prof = RuleEngine.getCharacterProficiencies(character, targetLevelIdx);
          } else {
            prof = {
              weapons: { simple: true, martial: false, exoticAll: false, specific: new Set() },
              armors: { light: true, medium: false, heavy: false },
              shields: { shield: false, tower: false }
            };
          }
          _prereqTurnCache.set(profCacheKey, prof);
        }

        if (featNameNorm.includes('armorproficiencyheavy') || featNameNorm.includes('heavyarmorproficiency')) {
          if (prof.armors.heavy) {
            isAlreadyKnownFromClass = true;
            alreadyKnownReason = 'Your character already has Heavy Armor Proficiency through class or existing feats.';
          }
        } else if (featNameNorm.includes('armorproficiencymedium') || featNameNorm.includes('mediumarmorproficiency')) {
          if (prof.armors.medium) {
            isAlreadyKnownFromClass = true;
            alreadyKnownReason = 'Your character already has Medium Armor Proficiency through class or existing feats.';
          }
        } else if (featNameNorm.includes('armorproficiencylight') || featNameNorm.includes('lightarmorproficiency')) {
          if (prof.armors.light) {
            isAlreadyKnownFromClass = true;
            alreadyKnownReason = 'Your character already has Light Armor Proficiency through class or existing feats.';
          }
        } else if (featNameNorm.includes('towershieldproficiency')) {
          if (prof.shields.tower) {
            isAlreadyKnownFromClass = true;
            alreadyKnownReason = 'Your character already has Tower Shield Proficiency through class or existing feats.';
          }
        } else if (featNameNorm.includes('shieldproficiency')) {
          if (prof.shields.shield || prof.shields.tower) {
            isAlreadyKnownFromClass = true;
            alreadyKnownReason = 'Your character already has Shield Proficiency through class or existing feats.';
          }
        } else if (featNameNorm.includes('martialweaponproficiency')) {
          const match = featName.match(/martial weapon proficiency\s*\((.*?)\)/i);
          if (match && match[1]) {
            const wep = match[1].toLowerCase().trim();
            if (prof.weapons.martial || prof.weapons.specific.has(wep)) {
              isAlreadyKnownFromClass = true;
              alreadyKnownReason = `Your character is already proficient with ${match[1]}.`;
            }
          } else if (prof.weapons.martial) {
            isAlreadyKnownFromClass = true;
            alreadyKnownReason = 'Your character is already proficient with all Martial Weapons through class.';
          }
        } else if (featNameNorm.includes('simpleweaponproficiency')) {
          if (prof.weapons.simple) {
            isAlreadyKnownFromClass = true;
            alreadyKnownReason = 'Your character is already proficient with all Simple Weapons through class.';
          }
        } else if (featNameNorm.includes('exoticweaponproficiency')) {
          const match = featName.match(/exotic weapon proficiency\s*\((.*?)\)/i);
          if (match && match[1]) {
            const wep = match[1].toLowerCase().trim();
            if (prof.weapons.exoticAll || prof.weapons.specific.has(wep)) {
              isAlreadyKnownFromClass = true;
              alreadyKnownReason = `Your character is already proficient with the exotic weapon ${match[1]}.`;
            }
          }
        }

        // 2. D&D 3.5e RAW Duplicate Feat Evaluation
        if (!isAlreadyKnownFromClass) {
          const takenCheck = isFeatAlreadyTakenByCharacter(featName, {
            slotIdx: (targetLevelIdx === null || targetLevelIdx === undefined) ? slotIdx : undefined,
            levelIdx: (targetLevelIdx !== null && targetLevelIdx !== undefined) ? targetLevelIdx : undefined
          });
          if (takenCheck.isTaken) {
            isAlreadyTaken = true;
            alreadyKnownReason = takenCheck.reason;
          }
        }

        const isAlreadyKnown = isAlreadyKnownFromClass || isAlreadyTaken;
        const alreadyKnownBadgeText = isAlreadyTaken
          ? '🔒 Already Owned'
          : (isAlreadyKnownFromClass ? '🔒 Class Proficiency (Owned)' : '');

        // 3. Determine effective rawPrereq (including implicit Metamagic / Caster Only / Warlock Invocation rules)
        let rawPrereq = _prereqText(resolvedFeat).trim();
        const catLow = String(resolvedFeat.category || '').toLowerCase();
        const scopeLow = String(resolvedFeat.scope || '').toLowerCase();
        const pStruct = resolvedFeat.prereqStruct || {};

        if (catLow === 'warlock invocation' && (!rawPrereq || rawPrereq === '-')) {
          rawPrereq = `Warlock Level ${resolvedFeat.minLevel || 1}`;
        } else if ((catLow === 'metamagic' || scopeLow === 'caster only' || pStruct.requiresSpellcasting) && (!rawPrereq || rawPrereq === '-' || rawPrereq.toLowerCase() === 'none')) {
          rawPrereq = 'Ability to cast spells';
        } else if (pStruct.requiresPsionics && (!rawPrereq || rawPrereq === '-' || rawPrereq.toLowerCase() === 'none')) {
          rawPrereq = 'Psionic ability (Manifester or Wild Talent)';
        }

        if (!rawPrereq || rawPrereq === '-' || rawPrereq.toLowerCase() === 'none') {
          return {
            hasPrereqs: false,
            allMet: true,
            checks: [],
            rawPrereq: '',
            isAlreadyKnownFromClass: isAlreadyKnown,
            isClassGranted: isAlreadyKnownFromClass,
            isAlreadyTaken,
            alreadyKnownReason,
            alreadyKnownBadgeText
          };
        }

        // 4-6. Compute Character Progression State up to targetLevelIdx (memoized per synchronous turn)
        const stateCacheKey = `state_${slotIdx}_${targetLevelIdx ?? 'wiz'}`;
        let charStateSnap = _getPrereqTurnBucket(stateCacheKey);
        if (!charStateSnap) {
          const isTableMode = (targetLevelIdx !== null && targetLevelIdx !== undefined);
          const prog = character.levelProgression || [];
          const allDefs = (typeof getAvailableClassDefs === 'function') ? getAvailableClassDefs() : {};
          const statKeys = (typeof STAT_KEYS !== 'undefined' && Array.isArray(STAT_KEYS)) ? STAT_KEYS.map(s => s.key) : ['str', 'dex', 'con', 'int', 'wis', 'cha'];

          let prospectiveBab = 0;
          let prospectiveBaseSaves = { fort: 0, ref: 0, will: 0 };
          let selectedClassName = '';
          let def = null;
          let prospectiveProg = [];
          const abilities = {};

          if (isTableMode) {
            const rowIdx = Math.max(0, Math.min(Number(targetLevelIdx), Math.max(0, prog.length - 1)));
            const targetRow = prog[rowIdx] || {};
            selectedClassName = targetRow.className || (character.classes?.split(' ')[0]) || 'Fighter';
            def = allDefs[selectedClassName] || (typeof DND35_CLASS_DEFS !== 'undefined' ? DND35_CLASS_DEFS[selectedClassName] : null) || { hd: 8, bab: 0.75, fort: 'poor', ref: 'poor', will: 'good', skills: 4 };

            prospectiveProg = prog.length > 0 ? prog.slice(0, rowIdx + 1).map(p => ({ ...p, active: true })) : [{ className: selectedClassName, hd: `d${def.hd || 8}`, hpGain: 0, active: true }];
            if (typeof RuleEngine !== 'undefined' && RuleEngine.calculateProgression) {
              const sys = character.settings?.babSaveSystem || character.settings?.progressionSystem || 'standard';
              const isHuman = _raceSkillBonus(character);
              const intMod = (typeof RuleEngine.getAbilityMod === 'function') ? RuleEngine.getAbilityMod(character.abilities?.int || 10) : Math.floor(((character.abilities?.int || 10) - 10) / 2);
              const calc = RuleEngine.calculateProgression(prospectiveProg, { system: sys, isHuman, intMod, character });
              prospectiveBab = Math.max(calc?.baseBab ?? 0, Number(targetRow.bab) || 0);
              prospectiveBaseSaves = {
                fort: Math.max(calc?.baseSaves?.fort ?? 0, Number(targetRow.fort) || 0),
                ref: Math.max(calc?.baseSaves?.ref ?? 0, Number(targetRow.ref) || 0),
                will: Math.max(calc?.baseSaves?.will ?? 0, Number(targetRow.will) || 0)
              };
            } else {
              prospectiveBab = Math.max(Number(character.bab) || 0, Number(targetRow.bab) || 0);
              prospectiveBaseSaves = {
                fort: Math.max(Number(character.baseSaves?.fort ?? character.savingThrows?.fortitude?.base) || 0, Number(targetRow.fort) || 0),
                ref: Math.max(Number(character.baseSaves?.ref ?? character.savingThrows?.reflex?.base) || 0, Number(targetRow.ref) || 0),
                will: Math.max(Number(character.baseSaves?.will ?? character.savingThrows?.will?.base) || 0, Number(targetRow.will) || 0)
              };
            }

            // baseAbilities already includes the +1 of every ACTIVE row (activation bakes it in), so rebuild the
            // score as it stood at this row: remove all active-row increases, then re-add rows 0..rowIdx.
            statKeys.forEach(stat => {
              let val = Number(character.baseAbilities?.[stat] ?? character.abilities?.[stat] ?? 10);
              prog.forEach((r, i) => {
                const incStat = getLevelStatIncrease(r);
                if (!incStat || incStat.toLowerCase() !== stat) return;
                if (r && r.active !== false) val -= 1;
                if (i <= rowIdx) val += 1;
              });
              abilities[stat] = val;
            });
          } else {
            const defaultClass = (character.classes?.split(' ')[0]) || (prog[0]?.className) || 'Fighter';
            selectedClassName = document.getElementById('lvlup-class-select')?.value || defaultClass;
            def = allDefs[selectedClassName] || (typeof DND35_CLASS_DEFS !== 'undefined' ? DND35_CLASS_DEFS[selectedClassName] : null) || { hd: 8, bab: 0.75, fort: 'poor', ref: 'poor', will: 'good', skills: 4 };

            prospectiveProg = [...prog.map(p => ({ ...p, active: true })), { className: selectedClassName, hd: `d${def.hd || 8}`, hpGain: 0, active: true }];
            const babInputVal = parseInt(document.getElementById('lvlup-bab-input')?.value, 10);
            if (typeof RuleEngine !== 'undefined' && RuleEngine.calculateProgression) {
              const sys = character.settings?.babSaveSystem || character.settings?.progressionSystem || 'standard';
              const isHuman = _raceSkillBonus(character);
              const intMod = (typeof RuleEngine.getAbilityMod === 'function') ? RuleEngine.getAbilityMod(character.abilities?.int || 10) : Math.floor(((character.abilities?.int || 10) - 10) / 2);
              const calc = RuleEngine.calculateProgression(prospectiveProg, { system: sys, isHuman, intMod, character });
              prospectiveBab = !isNaN(babInputVal) ? babInputVal : (calc?.baseBab ?? (Number(character.bab) || 0));
              prospectiveBaseSaves = calc?.baseSaves ?? { fort: Number(character.baseSaves?.fort ?? character.savingThrows?.fortitude?.base) || 0, ref: Number(character.baseSaves?.ref ?? character.savingThrows?.reflex?.base) || 0, will: Number(character.baseSaves?.will ?? character.savingThrows?.will?.base) || 0 };
            } else {
              prospectiveBab = !isNaN(babInputVal) ? babInputVal : (Number(character.bab) || 0);
              prospectiveBaseSaves = { fort: Number(character.baseSaves?.fort ?? character.savingThrows?.fortitude?.base) || 0, ref: Number(character.baseSaves?.ref ?? character.savingThrows?.reflex?.base) || 0, will: Number(character.baseSaves?.will ?? character.savingThrows?.will?.base) || 0 };
            }

            const chosenStat = (document.getElementById('lvlup-stat-select')?.value || '').toLowerCase().trim();
            statKeys.forEach(stat => {
              let base = Number(character.abilities?.[stat] ?? character.baseAbilities?.[stat] ?? 10);
              if (chosenStat === stat) base += 1;
              abilities[stat] = base;
            });
          }

          // Count active levels per class & total character level
          const classCounts = {};
          let totalCharacterLevel = 0;
          prospectiveProg.forEach(r => {
            if (!r || r.active === false) return;
            const cKey = String(r.className || selectedClassName || 'Fighter').trim().toLowerCase();
            classCounts[cKey] = (classCounts[cKey] || 0) + 1;
            totalCharacterLevel++;
          });
          if (totalCharacterLevel === 0) {
            totalCharacterLevel = Math.max(1, Number(character.level) || 1);
            const cKey = String(selectedClassName || 'Fighter').trim().toLowerCase();
            classCounts[cKey] = totalCharacterLevel;
          }

          // 5. Known Feats & Special Abilities Set
          const knownFeats = new Set();
          const normalizeFeatName = str => (str || '').toLowerCase().replace(/^[🌟🎖️⚔️⚠️🔮💪🧬✨\s]+(\[.*?\])?\s*/, '').replace(/[^a-z0-9]/g, '');

          const addKnownName = name => {
            if (!name) return;
            knownFeats.add(normalizeFeatName(name));
            knownFeats.add(normalizeFeatName(name.replace(/\(.*?\)/g, '')));
          };
          const canGateByLevel = isTableMode && prog.length > 0 && typeof RuleEngine !== 'undefined' && typeof RuleEngine.getFeatNamesKnownAtLevel === 'function';
          if (canGateByLevel) {
            // Build order: only feats / abilities gained on rows 0..targetLevelIdx (plus unleveled grants) count.
            RuleEngine.getFeatNamesKnownAtLevel(character, Number(targetLevelIdx)).forEach(addKnownName);
          } else {
            (Array.isArray(character.feats) ? character.feats : []).forEach(f => addKnownName(typeof f === 'string' ? f : f?.name));
            (Array.isArray(character.specialAbilities) ? character.specialAbilities : []).forEach(s => addKnownName(typeof s === 'string' ? s : s?.name));
            if (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getGrantedFeats === 'function') {
              RuleEngine.getGrantedFeats(character).forEach(g => addKnownName(g.name));
            }
          }
          // Feats granted by data through the Lego evaluation (race / template / class feature / item) count as owned too
          // (a Set, so overlap with getGrantedFeats / getFeatNamesKnownAtLevel never double counts).
          if (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getGrantedFeatList === 'function') {
            RuleEngine.getGrantedFeatList(character).forEach(gf => addKnownName(gf.name));
          }

          const progSliceForFeats = canGateByLevel ? [] : (isTableMode ? prog.slice(0, Number(targetLevelIdx) + 1) : prog);
          if (Array.isArray(progSliceForFeats)) {
            progSliceForFeats.forEach(lvl => {
              if (lvl && (isTableMode || lvl.active !== false)) {
                (lvl.feats || []).forEach(f => {
                  const name = typeof f === 'string' ? f : f?.name;
                  if (name) {
                    knownFeats.add(normalizeFeatName(name));
                    knownFeats.add(normalizeFeatName(name.replace(/\(.*?\)/g, '')));
                  }
                });
                (lvl.specialAbilities || []).forEach(s => {
                  const name = typeof s === 'string' ? s : s?.name;
                  if (name) {
                    knownFeats.add(normalizeFeatName(name));
                    knownFeats.add(normalizeFeatName(name.replace(/\(.*?\)/g, '')));
                  }
                });
              }
            });
          }
          if (!isTableMode && Array.isArray(levelUpModalFeatSlots)) {
            for (let i = 0; i < slotIdx; i++) {
              const priorSlot = levelUpModalFeatSlots[i];
              if (priorSlot && priorSlot.name) {
                knownFeats.add(normalizeFeatName(priorSlot.name));
                knownFeats.add(normalizeFeatName(priorSlot.name.replace(/\(.*?\)/g, '')));
              }
            }
          }

          // 6. Strict D&D 3.5e RAW Spellcasting, Warlock, SLA, Psionic & Class Feature Capabilities
          const FULL_CASTER_CLASSES = new Set([
            'wizard', 'sorcerer', 'cleric', 'druid', 'bard', 'duskblade',
            'warmage', 'beguiler', 'dread necromancer', 'favored soul',
            'spirit shaman', 'archivist', 'wu jen', 'shugenja', 'healer', 'adept'
          ]);
          const HALF_CASTER_MIN4_CLASSES = new Set(['paladin', 'ranger', 'hexblade', 'spellthief', 'sohei']);
          const PRESTIGE_CASTER_CLASSES = new Set([
            'abjurant champion', 'eldritch knight', 'arcane archer', 'mystic theurge',
            'spellsword', 'jade phoenix mage', 'archmage', 'hierophant', 'loremaster',
            'thaumaturgist', 'red wizard', 'assassin', 'blackguard'
          ]);
          const PSIONIC_CLASSES = new Set([
            'psion', 'psychic warrior', 'soulknife', 'wilder', 'erudite', 'ardent', 'lurk', 'divine mind'
          ]);
          const MARTIAL_ADEPT_CLASSES = new Set(['crusader', 'swordsage', 'warblade', 'bloodstorm blade', 'jade phoenix mage']);

          let calculatedCasterLevel = 0;
          let hasTrueSpellcastingClass = false;
          let calculatedManifesterLevel = 0;
          let hasPsionicClass = false;

          Object.entries(classCounts).forEach(([cName, cLvl]) => {
            if (FULL_CASTER_CLASSES.has(cName) || PRESTIGE_CASTER_CLASSES.has(cName)) {
              hasTrueSpellcastingClass = true;
              calculatedCasterLevel += cLvl;
            } else if (HALF_CASTER_MIN4_CLASSES.has(cName) && cLvl >= 4) {
              hasTrueSpellcastingClass = true;
              calculatedCasterLevel += Math.max(1, Math.floor(cLvl / 2));
            } else if (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getClassSpellSlots === 'function') {
              const slotCheck = RuleEngine.getClassSpellSlots(cName, cLvl, 20);
              if (slotCheck && slotCheck.hasSpellcasting) {
                hasTrueSpellcastingClass = true;
                calculatedCasterLevel += cLvl;
              }
            }
            if (PSIONIC_CLASSES.has(cName)) {
              hasPsionicClass = true;
              calculatedManifesterLevel += cLvl;
            }
          });

          const explicitCl = Number(character.spellcasting?.cl) || 0;
          const hasCharacterSpells = Array.isArray(character.spells) && character.spells.length > 0;
          const isCaster = hasTrueSpellcastingClass || (explicitCl > 0 && hasCharacterSpells);
          const effectiveCasterLevel = isCaster ? Math.max(calculatedCasterLevel, explicitCl, 1) : 0;

          // Warlock & Eldritch Blast capability
          const warlockBoonEnabled = (typeof isWarlockEnabledForLevel === 'function') ? isWarlockEnabledForLevel(targetLevelIdx) : false;
          const warlockLevel = (classCounts['warlock'] || 0) > 0
            ? classCounts['warlock']
            : (warlockBoonEnabled ? totalCharacterLevel : 0);
          const isWarlock = warlockLevel > 0;
          const hasEldritchBlast = isWarlock || knownFeats.has('eldritchblast');

          // Spell-Like Ability (SLA) capability
          const raceLow = String(character.race || '').toLowerCase();
          const hasRacialSla = ['gnome', 'drow', 'tiefling', 'aasimar', 'duergar', 'svirfneblin'].some(r => raceLow.includes(r));
          const hasAbilitySla = Array.isArray(character.specialAbilities) && character.specialAbilities.some(a => {
            const n = String(typeof a === 'string' ? a : (a?.name || '')).toLowerCase();
            return n.includes('(sp)') || n.includes('spell-like') || n.includes('invocation');
          });
          const hasSpellLikeAbility = isWarlock || isCaster || hasRacialSla || hasAbilitySla;
          const slaCasterLevel = hasSpellLikeAbility ? Math.max(effectiveCasterLevel, warlockLevel, totalCharacterLevel) : 0;

          // Psionics capability
          const isPsionic = hasPsionicClass || knownFeats.has('wildtalent') || knownFeats.has('hiddentalent');
          const effectiveManifesterLevel = isPsionic ? Math.max(calculatedManifesterLevel, 1) : 0;

          // Martial Adept capability
          const isMartialAdept = Object.keys(classCounts).some(c => MARTIAL_ADEPT_CLASSES.has(c)) || knownFeats.has('martialstudy');

          // Skills list
          const skillsList = Array.isArray(character.skills) ? character.skills : [];

          charStateSnap = {
            prospectiveBab,
            prospectiveBaseSaves,
            selectedClassName,
            abilities,
            classCounts,
            totalCharacterLevel,
            knownFeats,
            normalizeFeatName,
            isCaster,
            effectiveCasterLevel,
            warlockLevel,
            isWarlock,
            hasEldritchBlast,
            hasSpellLikeAbility,
            slaCasterLevel,
            isPsionic,
            effectiveManifesterLevel,
            isMartialAdept,
            skillsList
          };
          _prereqTurnCache.set(stateCacheKey, charStateSnap);
        }

        const {
          prospectiveBab,
          prospectiveBaseSaves,
          selectedClassName,
          abilities,
          classCounts,
          totalCharacterLevel,
          knownFeats,
          normalizeFeatName,
          isCaster,
          effectiveCasterLevel,
          warlockLevel,
          isWarlock,
          hasEldritchBlast,
          hasSpellLikeAbility,
          slaCasterLevel,
          isPsionic,
          effectiveManifesterLevel,
          isMartialAdept,
          skillsList
        } = charStateSnap;

        // Split prereq string into comma or semicolon separated parts
        const parts = rawPrereq.split(/[,;]+/).map(p => p.trim()).filter(Boolean);
        const checks = [];
        let allMet = true;

        for (const part of parts) {
          let met = true;
          let label = part;
          let info = '';
          const partLow = part.toLowerCase().trim();

          // 0.a) 1st Level Only / Character Creation Flaw (e.g. "1st level only", "1st-level only", "first level only")
          if (/\b(?:1st|first)\s*-?\s*level\s*only\b/i.test(partLow) || (partLow === '1st level' && (resolvedFeat.category === 'Flaw' || resolvedFeat.type === 'Flaw'))) {
            met = (totalCharacterLevel === 1);
            info = met ? '(1st Level Character: Eligible)' : `(Current Level: ${totalCharacterLevel}, Req: 1st level only)`;
            if (!met) allMet = false;
            checks.push({ type: 'charLevel', label, met, info });
            continue;
          }

          // 0.b) Character Level Check: e.g. "Character level 6th", "Character level 21st"
          const charLvlMatch = part.match(/character\s*level\s*(\d+)/i);
          if (charLvlMatch) {
            const reqLvl = parseInt(charLvlMatch[1], 10);
            met = totalCharacterLevel >= reqLvl;
            info = met ? `(Level: ${totalCharacterLevel} ≥ ${reqLvl})` : `(Current: ${totalCharacterLevel}, Req: ${reqLvl})`;
            if (!met) allMet = false;
            checks.push({ type: 'charLevel', label, met, info });
            continue;
          }

          // 0.c) Base Saving Throw Bonus Check: e.g. "base Fortitude save bonus +0 or +1", "base Reflex save bonus +2"
          const saveMatch = part.match(/base\s*(fortitude|fort|reflex|ref|will)\s*(?:save)?\s*(?:bonus)?\s*\+?(\d+)(?:\s*or\s*\+?(\d+))?/i);
          if (saveMatch) {
            const saveType = saveMatch[1].toLowerCase().startsWith('fort') ? 'fort' : (saveMatch[1].toLowerCase().startsWith('ref') ? 'ref' : 'will');
            const saveName = saveType === 'fort' ? 'Fortitude' : (saveType === 'ref' ? 'Reflex' : 'Will');
            const curSave = prospectiveBaseSaves[saveType] ?? 0;
            const val1 = parseInt(saveMatch[2], 10);
            if (saveMatch[3] !== undefined) {
              const val2 = parseInt(saveMatch[3], 10);
              const minVal = Math.min(val1, val2);
              const isFrailFeat = Boolean(resolvedFeat.name && resolvedFeat.name.toLowerCase().includes('frail'));
              met = isFrailFeat ? true : (curSave >= minVal);
              info = met ? `(Base ${saveName}: +${curSave} ≥ +${minVal})` : `(Base ${saveName}: +${curSave}, Req: +${minVal})`;
            } else {
              met = curSave >= val1;
              info = met ? `(Base ${saveName}: +${curSave} ≥ +${val1})` : `(Base ${saveName}: +${curSave}, Req: +${val1})`;
            }
            if (!met) allMet = false;
            checks.push({ type: 'saveBonus', label, met, info });
            continue;
          }

          // 0.d) Total Ability Modifiers Check: e.g. "total ability modifiers +3 or lower"
          const totModMatch = part.match(/total\s*ability\s*modifiers?\s*\+?(-?\d+)\s*(?:or\s*(?:lower|less|below)|and\s*lower)/i);
          if (totModMatch) {
            const maxAllowed = parseInt(totModMatch[1], 10);
            const totalAbilityMods = ['str', 'dex', 'con', 'int', 'wis', 'cha'].reduce((acc, k) => acc + Math.floor(((abilities[k] || 10) - 10) / 2), 0);
            met = totalAbilityMods <= maxAllowed;
            info = met ? `(Total Modifiers: +${totalAbilityMods} ≤ +${maxAllowed})` : `(Total Modifiers: +${totalAbilityMods}, Max: +${maxAllowed})`;
            if (!met) allMet = false;
            checks.push({ type: 'totalAbilityMods', label, met, info });
            continue;
          }

          // 0.e) Base Land Speed Check: e.g. "base land speed at least 20 ft."
          const speedMatch = part.match(/(?:base\s*land\s*speed|speed)\s*(?:at\s*least)?\s*(\d+)\s*(?:ft|feet)?/i);
          if (speedMatch) {
            const reqSpeed = parseInt(speedMatch[1], 10);
            const curSpeed = Number(character.baseSpeed || character.speed?.base || character.speed?.land || character.speed || 30) || 30;
            met = curSpeed >= reqSpeed;
            info = met ? `(Speed: ${curSpeed} ft. ≥ ${reqSpeed} ft.)` : `(Current Speed: ${curSpeed} ft., Req: ${reqSpeed} ft.)`;
            if (!met) allMet = false;
            checks.push({ type: 'speed', label, met, info });
            continue;
          }

          // A) BAB Check: e.g. "BAB +1", "base attack bonus +6", "melee attack bonus +1"
          const babMatch = part.match(/(?:bab|base attack bonus|melee attack bonus)\s*\+?(\d+)/i);
          if (babMatch) {
            const reqBab = parseInt(babMatch[1], 10);
            met = prospectiveBab >= reqBab;
            info = met ? `(Current: +${prospectiveBab} ≥ +${reqBab})` : `(Current: +${prospectiveBab}, Req: +${reqBab})`;
            if (!met) allMet = false;
            checks.push({ type: 'bab', label, met, info });
            continue;
          }

          // B) Ability Score Check: Str 13, Dex 15, Int 13, Cha 25, etc.
          const statMatch = part.match(/^\s*(str|strength|dex|dexterity|con|constitution|int|intelligence|wis|wisdom|cha|charisma)\s+(\d+)\b/i);
          if (statMatch) {
            const statKey = statMatch[1].toLowerCase().slice(0, 3);
            const reqScore = parseInt(statMatch[2], 10);
            const curScore = abilities[statKey] || 10;
            met = curScore >= reqScore;
            info = met ? `(Current: ${curScore} ≥ ${reqScore})` : `(Current: ${curScore}, Req: ${reqScore})`;
            if (!met) allMet = false;
            checks.push({ type: 'stat', label, met, info });
            continue;
          }

          // C) Skill Ranks Check: e.g. "Spellcraft 4 ranks", "Jump 8 ranks"
          const skillMatch = part.match(/(.+?)\s+(\d+)\s+ranks?/i);
          if (skillMatch) {
            const skillQuery = skillMatch[1].trim().toLowerCase();
            const reqRanks = parseInt(skillMatch[2], 10);
            const sk = skillsList.find(s => {
              const sName = (s.name || '').toLowerCase();
              const sKey = (s.key || '').toLowerCase();
              return sName.includes(skillQuery) || skillQuery.includes(sName) || sKey.includes(skillQuery);
            });
            // Ranks are stored as current totals; at an earlier row they cannot exceed the RAW cap (character level + 3, PHB p.62).
            const isRowEval = targetLevelIdx !== null && targetLevelIdx !== undefined;
            const storedRanks = sk ? (Number(sk.ranks) || 0) : 0;
            const curRanks = isRowEval ? Math.min(storedRanks, totalCharacterLevel + 3) : storedRanks;
            met = curRanks >= reqRanks;
            info = met ? `(Ranks: ${curRanks} ≥ ${reqRanks})` : `(Current: ${curRanks}, Req: ${reqRanks})`;
            if (!met) allMet = false;
            checks.push({ type: 'skill', label, met, info });
            continue;
          }

          // D.1) Manifester Level / Psionic Check
          const mlMatch = part.match(/manifester\s*level\s*(\d+)/i);
          if (mlMatch) {
            const reqMl = parseInt(mlMatch[1], 10);
            met = isPsionic && effectiveManifesterLevel >= reqMl;
            info = met ? `(ML: ${effectiveManifesterLevel} ≥ ${reqMl})` : `(Psionic ML: ${effectiveManifesterLevel}, Req: ${reqMl})`;
            if (!met) allMet = false;
            checks.push({ type: 'psionic', label, met, info });
            continue;
          }
          if (partLow.includes('psionic ability') || partLow.includes('psionic focus') || partLow.includes('reserve of power points')) {
            met = isPsionic;
            info = met ? '(Psionic Character)' : '(No Psionic Ability / Wild Talent)';
            if (!met) allMet = false;
            checks.push({ type: 'psionic', label, met, info });
            continue;
          }

          // D.2) Spell-Like Ability (SLA) Check: e.g. "Spell-like ability at CL 6th or higher", "Spell-like ability"
          if (partLow.includes('spell-like ability')) {
            const slaClMatch = part.match(/(?:caster\s*level|cl)\s*(\d+)/i);
            const reqSlaCl = slaClMatch ? parseInt(slaClMatch[1], 10) : 1;
            met = hasSpellLikeAbility && slaCasterLevel >= reqSlaCl;
            info = met ? `(SLA CL: ${slaCasterLevel} ≥ ${reqSlaCl})` : '(Insufficient SLA / Warlock Level)';
            if (!met) allMet = false;
            checks.push({ type: 'sla', label, met, info });
            continue;
          }

          // D.3) Caster Level Check: e.g. "Caster level 3rd", "CL 5"
          const clMatch = part.match(/(?:caster\s*level|cl)\s*(\d+)/i);
          if (clMatch) {
            const reqCl = parseInt(clMatch[1], 10);
            met = isCaster && effectiveCasterLevel >= reqCl;
            info = met ? `(CL: ${effectiveCasterLevel} ≥ ${reqCl})` : `(Current CL: ${effectiveCasterLevel}, Req: ${reqCl})`;
            if (!met) allMet = false;
            checks.push({ type: 'cl', label, met, info });
            continue;
          }

          // D.4) Specific Class Level Check: e.g. "Warlock Level 6", "Fighter level 4th", "Wizard level 1st"
          const clsLvlMatch = part.match(/\b(fighter|wizard|cleric|druid|sorcerer|bard|paladin|ranger|rogue|monk|barbarian|warlock|crusader|swordsage|warblade|duskblade)\s*level\s*(\d+)/i);
          if (clsLvlMatch) {
            const reqCls = clsLvlMatch[1].toLowerCase();
            const reqLvl = parseInt(clsLvlMatch[2], 10);
            let curClsLvl = classCounts[reqCls] || 0;
            if (reqCls === 'warlock') {
              curClsLvl = warlockLevel;
            } else if (reqCls === 'fighter' && (classCounts['warblade'] || 0) >= 1) {
              // Tome of Battle p.22: Warblade levels count as Fighter levels - 2 for feat prerequisites
              curClsLvl = Math.max(curClsLvl, (classCounts['fighter'] || 0) + Math.max(0, (classCounts['warblade'] || 0) - 2));
            }
            met = curClsLvl >= reqLvl;
            info = met ? `(${clsLvlMatch[1]} ${curClsLvl} ≥ ${reqLvl})` : `(Requires: ${clsLvlMatch[1]} Level ${reqLvl})`;
            if (!met) allMet = false;
            checks.push({ type: 'classLevel', label, met, info });
            continue;
          }

          // D.5) Warlock Invocations & Eldritch Blast Prerequisite Check
          if (partLow.includes('eldritch blast')) {
            met = hasEldritchBlast;
            info = met ? '(Has Eldritch Blast)' : '(Requires Eldritch Blast / Warlock)';
            if (!met) allMet = false;
            checks.push({ type: 'warlock', label, met, info });
            continue;
          }
          const invTierMatch = partLow.match(/use\s+(least|lesser|greater|dark)\s+invocations/i);
          if (invTierMatch) {
            const tierName = invTierMatch[1].toLowerCase();
            const reqWarlockLvl = tierName === 'dark' ? 16 : (tierName === 'greater' ? 11 : (tierName === 'lesser' ? 6 : 1));
            met = isWarlock && warlockLevel >= reqWarlockLvl;
            info = met ? `(Warlock Level ${warlockLevel} ≥ ${reqWarlockLvl})` : `(Requires Warlock Level ${reqWarlockLvl})`;
            if (!met) allMet = false;
            checks.push({ type: 'warlock', label, met, info });
            continue;
          }

          // D.6) True Spellcasting Capability Check (ONLY for explicit casting clauses, NEVER matching feat names like "Spell Focus")
          if (/ability to cast|cast\s+.*spells|arcane\s*spell|divine\s*spell|spellcasting\s*class/i.test(partLow)) {
            const spellLvlMatch = partLow.match(/(\d+)(?:st|nd|rd|th|\.)\s*-?level/i);
            if (spellLvlMatch) {
              const reqSpellLvl = parseInt(spellLvlMatch[1], 10);
              const reqMinCl = Math.max(1, (reqSpellLvl * 2) - 1);
              met = isCaster && effectiveCasterLevel >= reqMinCl;
              info = met ? `(Level ${reqSpellLvl} Spells / CL ${effectiveCasterLevel})` : `(Requires Level ${reqSpellLvl} Spells)`;
            } else {
              met = isCaster;
              info = met ? '(Spellcaster)' : '(Requires Spellcasting Ability)';
            }
            if (!met) allMet = false;
            checks.push({ type: 'spell', label, met, info });
            continue;
          }

          // D.7) Special Class Feature Checks (Wild Shape, Turn/Rebuke Undead, Bardic Music, Smite, Rage)
          if (/\bability to rage\b|\brage\b/i.test(partLow) && !partLow.includes('extra rage') && !partLow.includes('rage mage')) {
            const hasRageAbil = Array.isArray(character?.specialAbilities) && character.specialAbilities.some(a => /\brage\b/i.test(String(typeof a === 'string' ? a : (a?.name || ''))));
            met = (classCounts['barbarian'] || 0) >= 1 || knownFeats.has('rage') || hasRageAbil;
            info = met ? '(Has Rage)' : '(Requires Ability to Rage / Barbarian 1)';
            if (!met) allMet = false;
            checks.push({ type: 'feature', label, met, info });
            continue;
          }
          if (/^use\s+invocations$|^or\s+use\s+spell-like\s+abilities$|^use\s+spell-like\s+abilities$/i.test(partLow.trim()) && /ability to cast arcane spells.*invocations.*spell-like/i.test(rawPrereq || '')) {
            // Trailing OR fragments of "Ability to cast arcane spells, use invocations, or use spell-like abilities"
            continue;
          }
          if (partLow.includes('wild shape')) {
            met = (classCounts['druid'] || 0) >= 5 || knownFeats.has('wildshape');
            info = met ? '(Has Wild Shape)' : '(Requires Wild Shape / Druid 5)';
            if (!met) allMet = false;
            checks.push({ type: 'feature', label, met, info });
            continue;
          }
          if (partLow.includes('turn or rebuke') || partLow.includes('rebuke or command')) {
            met = (classCounts['cleric'] || 0) >= 1 || (classCounts['paladin'] || 0) >= 4 || (classCounts['dread necromancer'] || 0) >= 1 || knownFeats.has('turnundead') || knownFeats.has('rebukeundead');
            info = met ? '(Has Turn/Rebuke)' : '(Requires Turn/Rebuke Undead)';
            if (!met) allMet = false;
            checks.push({ type: 'feature', label, met, info });
            continue;
          }
          if (partLow.includes('bardic music')) {
            met = (classCounts['bard'] || 0) >= 1 || knownFeats.has('bardicmusic');
            info = met ? '(Has Bardic Music)' : '(Requires Bardic Music)';
            if (!met) allMet = false;
            checks.push({ type: 'feature', label, met, info });
            continue;
          }
          if (partLow.includes('smite')) {
            met = (classCounts['paladin'] || 0) >= 1 || (classCounts['crusader'] || 0) >= 1 || (classCounts['cleric'] || 0) >= 1 || knownFeats.has('smite') || knownFeats.has('smiteevil');
            info = met ? '(Has Smite)' : '(Requires Smite Ability)';
            if (!met) allMet = false;
            checks.push({ type: 'feature', label, met, info });
            continue;
          }
          if (partLow.includes('maneuver') || partLow.includes('stance')) {
            met = isMartialAdept;
            info = met ? '(Martial Adept / Has Maneuvers)' : '(Requires Martial Maneuver / Stance)';
            if (!met) allMet = false;
            checks.push({ type: 'maneuver', label, met, info });
            continue;
          }

          // E.1) Armor & Shield Proficiency Prerequisite Check
          if (partLow.includes('armor proficiency') || partLow.includes('shield proficiency')) {
            const pNorm = partLow.replace(/[^a-z0-9]/g, '');
            if (pNorm.includes('heavy')) {
              met = Boolean(prof.armors.heavy);
              info = met ? '(Has Heavy Armor Prof.)' : '(Missing Heavy Armor Prof.)';
            } else if (pNorm.includes('medium')) {
              met = Boolean(prof.armors.medium);
              info = met ? '(Has Medium Armor Prof.)' : '(Missing Medium Armor Prof.)';
            } else if (pNorm.includes('light')) {
              met = Boolean(prof.armors.light);
              info = met ? '(Has Light Armor Prof.)' : '(Missing Light Armor Prof.)';
            } else if (pNorm.includes('towershield')) {
              met = Boolean(prof.shields.tower);
              info = met ? '(Has Tower Shield Prof.)' : '(Missing Tower Shield Prof.)';
            } else if (pNorm.includes('shield')) {
              met = Boolean(prof.shields.shield || prof.shields.tower);
              info = met ? '(Has Shield Prof.)' : '(Missing Shield Prof.)';
            }
            if (!met) allMet = false;
            checks.push({ type: 'proficiency', label, met, info });
            continue;
          }

          // E.2) Weapon Proficiency Prerequisite Check
          if (partLow.includes('proficiency') || partLow.includes('weapon prof')) {
            const pNorm = partLow.replace(/[^a-z0-9]/g, '');
            if (pNorm.includes('martial')) {
              met = Boolean(prof.weapons.martial || (prof.weapons.specific && prof.weapons.specific.size > 0));
              info = met ? '(Has Martial Weapon Prof.)' : '(Missing Martial Weapon Prof.)';
            } else if (pNorm.includes('simple')) {
              met = Boolean(prof.weapons.simple);
              info = met ? '(Has Simple Weapon Prof.)' : '(Missing Simple Weapon Prof.)';
            } else if (pNorm.includes('exotic')) {
              const match = part.match(/exotic weapon proficiency\s*\((.*?)\)/i);
              if (match) {
                const wep = match[1].toLowerCase().trim();
                met = Boolean(prof.weapons.exoticAll || (prof.weapons.specific && prof.weapons.specific.has(wep)));
                info = met ? `(Proficient: ${match[1]})` : `(Missing Prof.: ${match[1]})`;
              } else {
                met = Boolean(prof.weapons.exoticAll || Array.from(knownFeats).some(kf => kf.includes('exoticweaponproficiency')));
                info = met ? '(Has Exotic Weapon Prof.)' : '(Missing Exotic Weapon Prof.)';
              }
            } else {
              met = Boolean(prof.weapons.martial || prof.weapons.simple || (prospectiveBab >= 1));
              info = met ? '(Weapon Proficient)' : '(Missing Proficiency)';
            }
            if (!met) allMet = false;
            checks.push({ type: 'proficiency', label, met, info });
            continue;
          }

          // F) Class Option Check (e.g. "Crusader, Swordsage veya Warblade 1")
          if (part.includes('veya') || part.includes(' or ')) {
            const options = part.split(/\s*(?:veya|or)\s*/i);
            const selClsLow = String(selectedClassName || '').toLowerCase();
            met = options.some(opt => {
              const optClean = opt.toLowerCase().replace(/\d+/g, '').trim();
              return Boolean(classCounts[optClean]) || (optClean && selClsLow.includes(optClean));
            });
            info = met ? '(Class Eligible)' : '(Missing Required Class)';
            if (!met) allMet = false;
            checks.push({ type: 'class', label, met, info });
            continue;
          }

          // F.5) Creature Type Prerequisite Check (e.g. "Humanoid", "Monstrous Humanoid", "Dragon", "Fey")
          const CREATURE_TYPES = ['aberration', 'animal', 'construct', 'dragon', 'elemental', 'fey', 'giant', 'humanoid', 'magical beast', 'monstrous humanoid', 'ooze', 'outsider', 'plant', 'undead', 'vermin'];
          const creatureReq = partLow.replace(/\s+type$/i, '').trim();
          if (CREATURE_TYPES.includes(creatureReq)) {
            const raceTraits = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getRaceTraits === 'function')
              ? RuleEngine.getRaceTraits(character)
              : null;
            const charCreatureType = String(raceTraits?.creatureType || 'Humanoid').trim();
            met = charCreatureType.toLowerCase() === creatureReq;
            info = met ? `(Creature Type: ${charCreatureType})` : `(Requires ${label}, Current: ${charCreatureType})`;
            if (!met) allMet = false;
            checks.push({ type: 'creatureType', label, met, info });
            continue;
          }

          // G) Specific Feat Requirement (e.g. "Power Attack", "Spell Focus (conjuration)", "Point Blank Shot")
          const normPart = normalizeFeatName(part);
          const normPartBase = normalizeFeatName(part.replace(/\(.*?\)/g, ''));
          met = Array.from(knownFeats).some(kf => kf === normPart || kf === normPartBase || (normPart.length >= 4 && kf.includes(normPart)));
          info = met ? '(Has Feat)' : '(Missing Feat)';
          if (!met) allMet = false;
          checks.push({ type: 'feat', label, met, info });
        }

        return {
          hasPrereqs: true,
          allMet,
          checks,
          rawPrereq,
          isAlreadyKnownFromClass: isAlreadyKnown,
          isClassGranted: isAlreadyKnownFromClass,
          isAlreadyTaken,
          alreadyKnownReason,
          alreadyKnownBadgeText
        };
      }

      function renderLevelUpFeatSlots() {
        const container = document.getElementById('lvlup-feat-slots-container');
        if (!container) return;
        container.innerHTML = '';

        levelUpModalFeatSlots.forEach((slot, idx) => {
          const card = document.createElement('div');
          card.className = 'bg-slate-950 border border-slate-800 hover:border-purple-600/50 rounded-xl p-3.5 space-y-3 transition shadow-sm';

          const hasFeat = Boolean(slot.name && slot.name.trim());
          const isOpen = (activeLevelUpFeatSearchSlot === idx);
          const currentQuery = (levelUpFeatSearchQueries[idx] !== undefined) ? levelUpFeatSearchQueries[idx] : (slot.name || '');

          // Prerequisite evaluation for selected feat
          let prereqHtml = '';
          if (hasFeat) {
            const catalog = getCombinedFeatCatalog();
            const found = catalog.find(f => f.name.toLowerCase() === slot.name.toLowerCase()) || {
              name: slot.name,
              prereq: slot.prereq || '-',
              benefit: slot.benefit || ''
            };
            const pEval = checkFeatPrerequisites(found, idx);

            if (pEval.isAlreadyKnownFromClass) {
              prereqHtml = `
                <div class="flex items-center gap-1.5 text-[10px] text-blue-300 bg-blue-950/60 border border-blue-700/60 rounded-lg px-2.5 py-1">
                  <span>🔒</span>
                  <span><b>${pEval.isAlreadyTaken ? 'Already Owned:' : 'Class Proficiency:'}</b> ${pEval.alreadyKnownReason || 'Your character already possesses this ability.'}</span>
                </div>
              `;
            } else if (!pEval.hasPrereqs) {
              prereqHtml = `
                <div class="flex items-center gap-1.5 text-[10px] text-slate-400 bg-slate-900/60 border border-slate-800/80 rounded-lg px-2.5 py-1">
                  <span>ℹ️</span>
                  <span>No Prerequisites: Can be selected freely by any eligible character.</span>
                </div>
              `;
            } else if (pEval.allMet) {
              prereqHtml = `
                <div class="flex flex-wrap items-center gap-1.5 text-[10px] text-emerald-300 bg-emerald-950/50 border border-emerald-700/60 rounded-lg px-2.5 py-1.5">
                  <span class="font-bold flex items-center gap-1 shrink-0"><span>✅</span> <span>Prerequisites Met:</span></span>
                  <div class="flex flex-wrap items-center gap-1">
                    ${pEval.checks.map(c => `
                      <span class="bg-emerald-900/60 text-emerald-200 border border-emerald-600/50 rounded px-1.5 py-0.5 font-mono text-[10px] flex items-center gap-0.5">
                        <span>${UI.escapeHtml(c.label)}</span>
                        <span class="font-bold text-emerald-400">✓</span>
                        <span class="text-emerald-300/80 text-[10px]">${UI.escapeHtml(c.info)}</span>
                      </span>
                    `).join('')}
                  </div>
                </div>
              `;
            } else {
              prereqHtml = `
                <div class="flex flex-wrap items-center gap-1.5 text-[10px] text-rose-300 bg-rose-950/60 border border-rose-700/70 rounded-lg px-2.5 py-1.5">
                  <span class="font-bold flex items-center gap-1 shrink-0"><span>⚠️</span> <span>Prerequisite Warning:</span></span>
                  <div class="flex flex-wrap items-center gap-1">
                    ${pEval.checks.map(c => `
                      <span class="rounded px-1.5 py-0.5 font-mono text-[10px] flex items-center gap-0.5 ${c.met ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-700/50' : 'bg-rose-900/90 text-rose-100 border border-rose-500 font-bold'}">
                        <span>${UI.escapeHtml(c.label)}</span>
                        <span>${c.met ? '✓' : '✗'}</span>
                        <span class="text-[10px] opacity-90">${UI.escapeHtml(c.info)}</span>
                      </span>
                    `).join('')}
                  </div>
                </div>
              `;
            }
          }

          card.innerHTML = `
            <!-- Slot Header with Inline Category Selector -->
            <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-2">
              <div class="flex items-center gap-2">
                <span class="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                  <span>🎖️</span>
                  <span>${slot.title || `Feat Slot #${idx + 1}`}</span>
                </span>
              </div>
              <div class="flex items-center gap-2">
                <select data-change-action="progression:lvlup-slot-category" data-slot-idx="${idx}" class="h-7 bg-slate-900 border border-slate-700 hover:border-purple-500/60 rounded-lg px-2 text-[11px] text-amber-300 font-bold focus:outline-none focus:border-purple-500 cursor-pointer" title="Feat / Ability Category">
                  <option value="Regular Feat" ${slot.category === 'Regular Feat' ? 'selected' : ''}>🎖️ Regular Feat</option>
                  <option value="Class Bonus Feat" ${slot.category === 'Class Bonus Feat' ? 'selected' : ''}>⚔️ Class Bonus Feat</option>
                  <option value="Flaw Bonus Feat" ${slot.category === 'Flaw Bonus Feat' ? 'selected' : ''}>🎖️ Flaw Bonus Feat</option>
                  <option value="Homebrew" ${slot.category === 'Homebrew' ? 'selected' : ''}>🌟 Homebrew</option>
                  <option value="Flaw" ${slot.category === 'Flaw' ? 'selected' : ''}>⚠️ Flaw</option>
                  <option value="Racial Trait" ${slot.category === 'Racial Trait' ? 'selected' : ''}>🧬 Racial Bonus Feat</option>
                  <option value="Special Ability" ${slot.category === 'Special Ability' ? 'selected' : ''}>✨ Special Ability</option>
                </select>
                ${hasFeat ? `
                  <button type="button" data-action="progression:clear-lvlup-slot" data-slot-idx="${idx}" class="h-7 text-[10px] font-semibold text-slate-400 hover:text-amber-300 bg-slate-900 hover:bg-slate-800 border border-slate-700/60 rounded-lg px-2 transition flex items-center gap-1 cursor-pointer" title="Clear selection">
                    <span>🗑️</span>
                    <span>Clear</span>
                  </button>
                ` : ''}
                ${levelUpModalFeatSlots.length > 1 ? `
                  <button type="button" data-action="progression:remove-lvlup-slot" data-slot-idx="${idx}" class="text-slate-400 hover:text-rose-400 p-1 text-xs transition cursor-pointer" title="Remove this slot">
                    ✕
                  </button>
                ` : ''}
              </div>
            </div>

            <!-- Full-Width Spotlight & AI Feat Search Bar -->
            <div>
              <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1 flex items-center justify-between">
                <span>🔮 Spotlight &amp; Rule Master</span>
                <span class="text-[10px] text-purple-300 font-normal">Compendium + 3.5e RAW Validation</span>
              </label>
              <div class="ui-spotlight-well ui-spotlight-purple rounded-xl p-1.5 flex flex-wrap sm:flex-nowrap items-center gap-1.5 sm:gap-2 border border-purple-400/75">
                <div class="flex items-center gap-2 flex-1 min-w-[160px] w-full sm:w-auto">
                  <div class="w-8 h-8 rounded-lg bg-purple-600 text-white font-black flex items-center justify-center text-sm shrink-0 shadow">
                    🔍
                  </div>
                  <input type="text"
                         id="lvlup-feat-search-input-${idx}"
                         value="${(currentQuery || '').replace(/"/g, '&quot;')}"
                         placeholder="Search feats, pick from catalog, or enter custom name..."
                         data-input-action="progression:lvlup-feat-search-input" data-slot-idx="${idx}"
                         class="flex-1 min-w-0 h-8 bg-transparent text-xs sm:text-sm text-white placeholder-slate-200 font-semibold focus:outline-none">
                </div>
                <div class="flex items-center gap-1.5 w-full sm:w-auto shrink-0">
                  <button type="button"
                          data-action="progression:trigger-rm-lvlup-slot" data-slot-idx="${idx}"
                          class="flex-1 sm:flex-initial justify-center h-8 px-2.5 sm:px-3 rounded-lg bg-purple-600 hover:bg-purple-500 text-white border border-purple-400/60 text-xs font-bold transition flex items-center gap-1.5 shrink-0 shadow cursor-pointer"
                          title="Search Compendium or Fetch with Rule Master">
                    ${(window.RuleMaster && typeof window.RuleMaster.getWizardIconSvg === 'function') ? window.RuleMaster.getWizardIconSvg('rm-wiz-ico') : '🧙'}
                    <span>Craft with Rule Master</span>
                  </button>
                  <button type="button"
                          data-action="progression:toggle-lvlup-feat-console" data-slot-idx="${idx}"
                          class="flex-1 sm:flex-initial justify-center h-8 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-purple-200 hover:text-white text-xs font-bold border border-purple-500/40 transition flex items-center gap-1 shrink-0 cursor-pointer"
                          title="Toggle feat catalog">
                    <span>📜</span>
                    <span>${isOpen ? 'Close ▲' : 'Catalog ▼'}</span>
                  </button>
                </div>
              </div>
            </div>

            <!-- Inline Target Selector if Choice-Bearing Feat / Trait / Flaw -->
            ${(() => {
              const cfg = (typeof UI === 'object' && typeof UI?.resolveV3ChoiceConfig === 'function') ? UI.resolveV3ChoiceConfig(slot.name || '') : null;
              if (!cfg) return '';
              if ((cfg.isSpotlightWeapon || cfg.kind === 'shield' || cfg.kind === 'armor') && window.SrdCompendium && typeof window.SrdCompendium.ensureTypesLoaded === 'function') {
                const needTypes = cfg.isSpotlightWeapon ? ['Weapon'] : ['Shield', 'Armor'];
                window.SrdCompendium.ensureTypesLoaded(needTypes).then((arrived) => {
                  if (arrived && arrived.length > 0 && typeof renderLevelUpFeatSlots === 'function') {
                    renderLevelUpFeatSlots();
                  }
                }).catch(() => {});
              }
              const curTarget = cfg.currentTarget || '';
              const targetList = cfg.isSpotlightWeapon ? getAvailableTargetWeapons(cfg.weaponMode || 'all') : (cfg.options || []);
              return `
                <div class="bg-slate-900 border border-amber-600/60 rounded-lg p-2 flex items-center justify-between gap-2 shadow-sm">
                  <span class="text-[10px] font-bold text-amber-300 flex items-center gap-1 shrink-0">
                    <span>${cfg.icon || '🎯'}</span>
                    <span>${UI.escapeHtml(cfg.label || 'Target')}:</span>
                  </span>
                  <select data-change-action="progression:lvlup-feat-target" data-slot-idx="${idx}" class="flex-1 bg-slate-950 border border-slate-700 rounded px-2 py-1 text-xs text-white font-bold focus:outline-none focus:border-amber-500">
                    <option value="">${UI.escapeHtml(cfg.placeholder || '-- Select --')}</option>
                    ${targetList.map(w => `<option value="${UI.escapeHtml(w)}" ${curTarget.toLowerCase() === String(w).toLowerCase() ? 'selected' : ''}>${UI.escapeHtml(w)}</option>`).join('')}
                  </select>
                </div>
              `;
            })()}

            <!-- Prerequisite Evaluation & Warning Badge -->
            <div id="lvlup-feat-prereq-badge-${idx}">
              ${prereqHtml}
            </div>

            <!-- Benefit / Description Field -->
            <div>
              <label class="block text-[10px] font-bold text-slate-400 uppercase mb-0.5">Benefit Summary</label>
              <input type="text"
                     id="lvlup-feat-benefit-input-${idx}"
                     value="${(slot.benefit || '').replace(/"/g, '&quot;')}"
                     data-input-action="progression:lvlup-feat-benefit-input" data-slot-idx="${idx}"
                     placeholder="e.g., +2 Dodge AC, +1 attack, extra readied maneuver..."
                     class="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-300 focus:outline-none focus:border-purple-500">
            </div>

            <!-- Expandable Spotlight & Rule Master Search Console -->
            <div id="lvlup-feat-search-console-${idx}" class="${isOpen ? '' : 'hidden'} bg-slate-900/95 border border-purple-500/50 rounded-xl p-3 space-y-2.5 shadow-xl transition">
              <!-- Dynamically populated by renderLevelUpFeatSearchResults -->
            </div>
          `;

          container.appendChild(card);
          const slotSearchEl = card.querySelector(`#lvlup-feat-search-input-${idx}`);
          if (slotSearchEl) {
            slotSearchEl.addEventListener('focus', () => openLevelUpFeatSearchConsole(idx));
            slotSearchEl.addEventListener('keydown', (ev) => {
              if (ev.key === 'Enter') {
                ev.preventDefault();
                triggerRuleMasterForLevelUpSlot(idx);
              }
            });
          }

          if (isOpen) {
            renderLevelUpFeatSearchResults(idx);
          }
        });
      }

      function onLevelUpFeatTargetChange(slotIdx, targetWeapon) {
        if (!levelUpModalFeatSlots[slotIdx]) return;
        const currentName = levelUpModalFeatSlots[slotIdx].name || '';
        const baseName = currentName.replace(/\(.*?\)/g, '').trim() || 'Weapon Focus';
        if (targetWeapon) {
          levelUpModalFeatSlots[slotIdx].name = `${baseName} (${targetWeapon})`;
          levelUpModalFeatSlots[slotIdx].choice = targetWeapon;
          levelUpModalFeatSlots[slotIdx].chosenOption = targetWeapon;
          if (/exotic weapon proficiency/i.test(baseName)) {
            levelUpModalFeatSlots[slotIdx].benefit = `You make attack rolls with the ${targetWeapon} normally (without the -4 nonproficiency penalty).`;
          } else if (/martial weapon proficiency/i.test(baseName)) {
            levelUpModalFeatSlots[slotIdx].benefit = `You make attack rolls with the ${targetWeapon} normally (without the -4 nonproficiency penalty).`;
          } else if (/weapon focus/i.test(baseName) && !/greater/i.test(baseName)) {
            levelUpModalFeatSlots[slotIdx].benefit = `You gain a +1 bonus on all attack rolls you make using the selected weapon (${targetWeapon}).`;
          } else if (/improved critical/i.test(baseName)) {
            levelUpModalFeatSlots[slotIdx].benefit = `Doubles the critical threat range of the selected weapon (${targetWeapon}).`;
          }
        } else {
          levelUpModalFeatSlots[slotIdx].name = baseName;
          delete levelUpModalFeatSlots[slotIdx].choice;
          delete levelUpModalFeatSlots[slotIdx].chosenOption;
        }
        levelUpFeatSearchQueries[slotIdx] = levelUpModalFeatSlots[slotIdx].name;
        renderLevelUpFeatSlots();
      }

      function openLevelUpFeatSearchConsole(slotIdx) {
        if (activeLevelUpFeatSearchSlot === slotIdx) return;
        activeLevelUpFeatSearchSlot = slotIdx;
        const consoleEl = document.getElementById(`lvlup-feat-search-console-${slotIdx}`);
        if (consoleEl) {
          consoleEl.classList.remove('hidden');
          renderLevelUpFeatSearchResults(slotIdx);
        } else {
          renderLevelUpFeatSlots();
        }
      }

      function closeLevelUpFeatSearchConsole() {
        activeLevelUpFeatSearchSlot = null;
        renderLevelUpFeatSlots();
      }

      function toggleLevelUpFeatSearchConsole(slotIdx) {
        if (activeLevelUpFeatSearchSlot === slotIdx) {
          activeLevelUpFeatSearchSlot = null;
        } else {
          activeLevelUpFeatSearchSlot = slotIdx;
        }
        renderLevelUpFeatSlots();
      }

      function onLevelUpFeatSearchInput(slotIdx, query) {
        levelUpFeatSearchQueries[slotIdx] = query;
        if (levelUpModalFeatSlots[slotIdx]) {
          levelUpModalFeatSlots[slotIdx].name = query;
        }
        if (activeLevelUpFeatSearchSlot !== slotIdx) {
          activeLevelUpFeatSearchSlot = slotIdx;
          const consoleEl = document.getElementById(`lvlup-feat-search-console-${slotIdx}`);
          if (consoleEl) consoleEl.classList.remove('hidden');
        }
        renderLevelUpFeatSearchResults(slotIdx);
      }

      function setLevelUpFeatSearchFilter(filterType, slotIdx) {
        levelUpFeatSearchFilters[slotIdx] = filterType;
        renderLevelUpFeatSearchResults(slotIdx);
      }

      function renderLevelUpFeatSearchResults(slotIdx) {
        _featListRefresher = () => renderLevelUpFeatSearchResults(slotIdx);
        const consoleEl = document.getElementById(`lvlup-feat-search-console-${slotIdx}`);
        if (!consoleEl) return;

        const slot = levelUpModalFeatSlots[slotIdx] || {};
        const query = (levelUpFeatSearchQueries[slotIdx] !== undefined ? levelUpFeatSearchQueries[slotIdx] : (slot.name || '')).toLowerCase().trim();
        const activeFilter = levelUpFeatSearchFilters[slotIdx] || ((slot.category === 'Regular Feat' || slot.category === 'Racial Trait') ? 'QUALIFIED' : 'ALL');

        const combined = getCombinedFeatCatalog();

        // Parametric classification predicates
          const isFighterFeat = f => isFighterBonusFeatEntry(f, (character.levelProgression || []).length + 1);
        const isBoonFeat = f => Boolean(f.category === 'Homebrew' || f.category === 'DM Grant' || f.type === 'DM Grant' || f.type === 'Homebrew' || f.isHomebrewBoon === true || /^Homebrew\b|Campaign Grant/i.test(String(f.source || '')));
        const isFlawFeat = f => Boolean(f.category === 'Flaw' || f.type === 'Flaw' || (f.name || '').toLowerCase().startsWith('flaw:'));

        // 1. Filter by category
        let baseList = combined;
        if (slot.category === 'Homebrew') {
          baseList = combined.filter(isBoonFeat);
        } else if (slot.category === 'Flaw') {
          baseList = combined.filter(isFlawFeat);
        } else if (slot.category === 'Class Bonus Feat') {
          baseList = combined.filter(isFighterFeat);
        } else if (slot.category === 'Special Ability') {
          baseList = combined.filter(f => f.category === 'Special Ability' || f.type === 'Special Ability');
        } else if (slot.category === 'Racial Trait') {
          // D&D 3.5e RAW (PHB p.12-13): Human and racial bonus feats have NO category restrictions (can choose any qualified feat)
          baseList = combined;
        }

        // 2. Filter by search query (supports exact substring + fuzzy typo tolerance on feat names)
        let queryFiltered = [...baseList];
        if (query) {
          queryFiltered = baseList.filter(f => matchesFeatSearchQuery(f, query));

          // Query naming an exotic weapon surfaces the single canonical Exotic Weapon Proficiency feat (weapon @Choice);
          // never per-weapon "Exotic Weapon Proficiency (X)" variants.
          const exoticWeapons = (typeof getAvailableExoticWeapons === 'function') ? getAvailableExoticWeapons() : [];
          if (exoticWeapons.some(w => w.toLowerCase().includes(query))) {
            const ewpBase = baseList.find(f => f && f.id === 'feat-exotic-weapon-proficiency');
            if (ewpBase && !queryFiltered.includes(ewpBase)) queryFiltered.unshift(ewpBase);
          }
        }

        // 3. Evaluate prerequisites for all candidates
        const evaluatedItems = queryFiltered.map(item => {
          const pEval = checkFeatPrerequisites(item, slotIdx);
          return { item, pEval };
        });

        const liveSynthLvlBoon = query ? synthesizeHomebrewFromQuery(query, '', slot.category || '') : null;
        if (liveSynthLvlBoon && !evaluatedItems.some(e => (e.item.name || '').toLowerCase() === liveSynthLvlBoon.name.toLowerCase())) {
          evaluatedItems.unshift({
            item: liveSynthLvlBoon,
            pEval: {
              allMet: true,
              hasPrereqs: false,
              rawPrereq: '-',
              checks: [],
              isAlreadyKnownFromClass: false,
              isAlreadyTaken: false
            }
          });
        }

        // Counts for filter pills (excluding already known feats from class from the Qualified count)
        const countAll = evaluatedItems.length;
        const countQualified = evaluatedItems.filter(e => e.pEval.allMet && !e.pEval.isAlreadyKnownFromClass).length;
        const countFighter = evaluatedItems.filter(e => isFighterFeat(e.item)).length;
        const countBoon = evaluatedItems.filter(e => isBoonFeat(e.item)).length;
        const countFlaw = evaluatedItems.filter(e => isFlawFeat(e.item)).length;

        // Apply active filter pill
        let filteredItems = evaluatedItems;
        if (activeFilter === 'QUALIFIED') {
          filteredItems = evaluatedItems.filter(e => e.pEval.allMet && !e.pEval.isAlreadyKnownFromClass);
          if (query && filteredItems.length === 0 && evaluatedItems.length > 0) {
            filteredItems = evaluatedItems;
          }
        } else if (activeFilter === 'FIGHTER') {
          filteredItems = evaluatedItems.filter(e => isFighterFeat(e.item));
        } else if (activeFilter === 'BOON') {
          filteredItems = evaluatedItems.filter(e => isBoonFeat(e.item));
        } else if (activeFilter === 'FLAW') {
          filteredItems = evaluatedItems.filter(e => isFlawFeat(e.item));
        }

        // 4. Sort: Eligible first, then already known from class, then unqualified, then search relevance, then alphabetical
        filteredItems.sort((a, b) => {
          const aQual = a.pEval.allMet && !a.pEval.isAlreadyKnownFromClass;
          const bQual = b.pEval.allMet && !b.pEval.isAlreadyKnownFromClass;
          if (aQual && !bQual) return -1;
          if (!aQual && bQual) return 1;
          if (a.pEval.isAlreadyKnownFromClass && !b.pEval.isAlreadyKnownFromClass) return 1;
          if (!a.pEval.isAlreadyKnownFromClass && b.pEval.isAlreadyKnownFromClass) return -1;

          if (query) {
            const aScore = getFeatSearchRelevance(a.item, query);
            const bScore = getFeatSearchRelevance(b.item, query);
            if (aScore !== bScore) {
              return bScore - aScore;
            }
          }

          return (a.item.name || '').localeCompare(b.item.name || '');
        });

        // Build HTML
        const filterPillClass = (tab) => activeFilter === tab
          ? 'px-2 py-0.5 rounded text-[10px] font-bold bg-purple-700 text-white shadow'
          : 'px-2 py-0.5 rounded text-[10px] font-bold bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700 transition';

        let listHtml = '';
        if (filteredItems.length === 0) {
          listHtml = `
            <div class="p-3 text-center text-xs text-slate-400 bg-slate-950/60 rounded-lg border border-slate-800">
              <span>No matching feat found in local compendium for "${query || 'Filter'}".</span>
            </div>
          `;
        } else {
          listHtml = filteredItems.map(({ item, pEval }) => {
            const isAlreadyKnown = Boolean(pEval.isAlreadyKnownFromClass);
            const isQualified = pEval.allMet && !isAlreadyKnown;
            let badgeClass = 'bg-rose-950/80 text-rose-300 border-rose-600/60';
            let badgeText = '⚠️ Prereqs Not Met';
            if (isAlreadyKnown) {
              badgeClass = 'bg-blue-950/80 text-blue-300 border-blue-600/60';
              badgeText = pEval.alreadyKnownBadgeText || (pEval.isAlreadyTaken ? '🔒 Already Owned' : '🔒 Class Proficiency (Owned)');
            } else if (isQualified) {
              badgeClass = 'bg-emerald-950/80 text-emerald-300 border-emerald-600/60';
              badgeText = '✅ Qualified';
            }

            const prereqSummary = isAlreadyKnown
              ? `<div class="text-[10px] text-blue-300 pt-0.5">ℹ️ ${pEval.alreadyKnownReason || 'Your character already possesses this proficiency through class or existing feats.'}</div>`
              : (pEval.hasPrereqs
                ? `<div class="flex flex-wrap items-center gap-1 text-[10px] pt-1">
                     <span class="text-slate-400 font-semibold">Prereq:</span>
                     ${pEval.checks.map(c => `
                       <span class="px-1 rounded font-mono ${c.met ? 'bg-emerald-950 text-emerald-300 border border-emerald-700/40' : 'bg-rose-950 text-rose-300 border border-rose-600/50'}">
                         ${UI.escapeHtml(c.label)} ${c.met ? '✓' : '✗'}
                       </span>
                     `).join('')}
                   </div>`
                : `<div class="text-[10px] text-slate-400 pt-0.5">No Prerequisites</div>`);

            const allowBoonOverride = (slot.category === 'Homebrew');
            const buttonHtml = isAlreadyKnown
              ? `<button disabled type="button"
                         title="${(pEval.alreadyKnownReason || 'Zaten Sahipsiniz').replace(/"/g, '&quot;')}"
                         class="px-2.5 py-1 rounded text-[11px] font-bold shadow shrink-0 opacity-50 cursor-not-allowed bg-slate-800 text-slate-400 flex items-center gap-1">
                   <span>🔒</span>
                   <span>Already Owned</span>
                 </button>`
              : ((!isQualified && !allowBoonOverride)
                ? `<button disabled type="button"
                           title="D&D 3.5e RAW: Cannot select this feat because prerequisites are not met"
                           class="px-2.5 py-1 rounded text-[11px] font-bold shadow shrink-0 opacity-50 cursor-not-allowed bg-slate-800 text-rose-300/80 border border-rose-800/50 flex items-center gap-1">
                     <span>🔒</span>
                     <span>Prereqs Not Met</span>
                   </button>`
                : `<button type="button"
                           data-action="progression:select-feat-lvlup-slot" data-slot-idx="${slotIdx}" data-feat-name="${UI.escapeAttr(item.name || '')}"
                           class="px-2.5 py-1 rounded text-[11px] font-bold shadow transition shrink-0 cursor-pointer flex items-center gap-1 ${isQualified ? 'bg-emerald-600 hover:bg-emerald-500 text-white active:scale-95' : 'bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-600/40'}">
                     <span>${isQualified ? '🎯' : '🌟'}</span>
                     <span>${isQualified ? 'Select' : 'Select Boon'}</span>
                   </button>`);

            return `
              <div class="p-2.5 rounded-lg border transition ${isAlreadyKnown ? 'bg-slate-950/40 border-slate-800/80' : (isQualified ? 'bg-slate-950/80 hover:bg-slate-900 border-slate-800 hover:border-emerald-500/60' : 'bg-slate-950/50 hover:bg-slate-900/60 border-slate-800/80 hover:border-rose-600/40 opacity-85 hover:opacity-100')} space-y-1.5">
                <div class="flex items-center justify-between gap-2">
                  <div class="flex items-center gap-2 flex-wrap">
                    <span class="font-bold text-white text-xs">${UI.escapeHtml(item.name)}</span>
                    <span class="text-[10px] font-bold px-1.5 rounded border ${badgeClass}">
                      ${badgeText}
                    </span>
                    <span class="text-[10px] text-indigo-300 bg-indigo-950/70 border border-indigo-700/50 px-1.5 rounded">
                      ${UI.escapeHtml(item.category || 'Feat')}
                    </span>
                    <span class="text-[10px] text-slate-400 font-mono">
                      ${UI.escapeHtml(item.source || '3.5e RAW')}
                    </span>
                  </div>
                  ${buttonHtml}
                </div>
                ${prereqSummary}
                ${item.benefit ? `<p class="text-[10px] text-slate-300 leading-relaxed line-clamp-2">${UI.escapeHtml(item.benefit)}</p>` : ''}
              </div>
            `;
          }).join('');
        }

        consoleEl.innerHTML = `
          <!-- Spotlight Filter Tabs -->
          <div class="flex items-center justify-between border-b border-slate-800 pb-2 flex-wrap gap-1.5">
            <div class="flex items-center gap-1.5 flex-wrap">
              <button type="button" data-action="progression:set-lvlup-feat-filter" data-filter="ALL" data-slot-idx="${slotIdx}" class="${filterPillClass('ALL')}">
                📋 All (${countAll})
              </button>
              <button type="button" data-action="progression:set-lvlup-feat-filter" data-filter="QUALIFIED" data-slot-idx="${slotIdx}" class="${filterPillClass('QUALIFIED')}">
                ✅ Qualified (${countQualified})
              </button>
              <button type="button" data-action="progression:set-lvlup-feat-filter" data-filter="FIGHTER" data-slot-idx="${slotIdx}" class="${filterPillClass('FIGHTER')}">
                ⚔️ Fighter (${countFighter})
              </button>
              <button type="button" data-action="progression:set-lvlup-feat-filter" data-filter="BOON" data-slot-idx="${slotIdx}" class="${filterPillClass('BOON')}">
                🌟 Homebrew (${countBoon})
              </button>
              <button type="button" data-action="progression:set-lvlup-feat-filter" data-filter="FLAW" data-slot-idx="${slotIdx}" class="${filterPillClass('FLAW')}">
                ⚠️ Flaw (${countFlaw})
              </button>
              ${legacyFeatsPillHtml(filterPillClass, activeFilter)}
            </div>
            <button type="button" data-action="progression:close-lvlup-feat-console" class="text-[10px] text-slate-400 hover:text-white px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 transition font-bold cursor-pointer">
              ▲ Close
            </button>
          </div>

          <!-- Feat List -->
          <div class="max-h-60 overflow-y-auto space-y-1.5 pr-1 text-xs">
            ${listHtml}
          </div>

          <!-- Rule Master Fallback -->
          <div class="pt-2 border-t border-slate-800/80 space-y-1.5">
            <button type="button"
                    data-action="progression:trigger-rm-lvlup-slot" data-slot-idx="${slotIdx}"
                    class="w-full py-2 px-3 rounded-lg bg-gradient-to-r from-purple-700 via-indigo-700 to-purple-800 hover:from-purple-600 hover:to-indigo-600 text-white font-bold text-xs flex items-center justify-center gap-2 border border-purple-400/40 shadow transition cursor-pointer">
              ${(window.RuleMaster && typeof window.RuleMaster.getWizardIconSvg === 'function') ? window.RuleMaster.getWizardIconSvg('rm-wiz-ico') : '🧙'}
              <span>Craft with Rule Master: "${query || 'New 3.5e Feat'}" (3.5e Compendium)</span>
            </button>
            <div id="lvlup-feat-ai-status-${slotIdx}" class="hidden text-xs p-2 rounded-lg"></div>
          </div>
        `;
      }

      function selectFeatForLevelUpSlot(idx, featName) {
        if (!levelUpModalFeatSlots[idx]) return;
        const slotCat = levelUpModalFeatSlots[idx].category || 'Regular Feat';
        const isInvEntry = (typeof getAllWarlockInvocations === 'function')
        ? getAllWarlockInvocations().some(i => (i.name || '').toLowerCase() === featName.toLowerCase())
        : false;
        if (isInvEntry && slotCat !== 'Warlock Invocation' && slotCat !== 'Homebrew') {
          if (typeof showDiceTopToast === 'function') {
            showDiceTopToast({
              title: 'Warlock Invocation Restricted',
              desc: `"${featName}" is a Warlock Invocation and cannot be selected in a ${slotCat} slot.`,
              type: 'warning'
            });
          }
          return;
        }
        const pEvalSlot = (typeof checkFeatPrerequisites === 'function')
          ? checkFeatPrerequisites({ name: featName }, idx)
          : null;
        if (pEvalSlot && pEvalSlot.isAlreadyTaken) {
          if (typeof showDiceTopToast === 'function') {
            showDiceTopToast({
              title: 'Duplicate Feat Blocked',
              desc: pEvalSlot.alreadyKnownReason || `You already possess the "${featName}" feat.`,
              type: 'warning'
            });
          }
          return;
        }
        if (slotCat !== 'Homebrew' && pEvalSlot && !pEvalSlot.allMet) {
          if (typeof showDiceTopToast === 'function') {
            showDiceTopToast({
              title: 'Prerequisites Not Met',
              desc: `Prerequisites not met for "${featName}" (${pEvalSlot.rawPrereq || 'Missing Prerequisite'}).`,
              type: 'warning'
            });
          }
          return;
        }
        const catalog = getCombinedFeatCatalog();
        const baseName = featName.replace(/\(.*?\)/g, '').trim();
        let found = catalog.find(f => f.name.toLowerCase() === featName.toLowerCase()) || catalog.find(f => f.name.toLowerCase() === baseName.toLowerCase());
        if (!found) {
          const synthSlotMatch = synthesizeHomebrewFromQuery(featName, '', levelUpModalFeatSlots[idx]?.category || '');
          if (synthSlotMatch) {
            found = synthSlotMatch;
            featName = synthSlotMatch.name;
            if (Array.isArray(masterDb) && !masterDb.some(m => (m.name || '').toLowerCase().trim() === featName.toLowerCase().trim())) {
              masterDb.push({ ...synthSlotMatch, schemaVersion: 3 });
            }
          }
        }

        levelUpModalFeatSlots[idx].name = featName;
        levelUpModalFeatSlots[idx].benefit = found ? (found.benefit || '') : '';
        levelUpModalFeatSlots[idx].prereq = found ? (found.prereq || '-') : '-';

        if (found) {
          const lcat = (found.category || '').toLowerCase();
          if (lcat.includes('boon') || lcat.includes('grant')) {
            levelUpModalFeatSlots[idx].category = 'Homebrew';
          } else if (lcat.includes('flaw') || isFlawFeat(found) || CANONICAL_UA_FLAW_NAMES.has(String(found.name || '').toLowerCase().trim())) {
            const prevCat = levelUpModalFeatSlots[idx].category;
            levelUpModalFeatSlots[idx].category = 'Flaw';
            // If the user picked a Flaw inside a Regular Feat slot, preserve the Regular Feat slot AND add the Flaw Bonus Feat slot!
            if (prevCat === 'Regular Feat' && !levelUpModalFeatSlots.some((s, i) => i !== idx && s.category === 'Regular Feat')) {
              levelUpModalFeatSlots.push({
                title: 'Standard Character Feat',
                category: 'Regular Feat',
                name: '',
                benefit: '',
                prereq: '-'
              });
            }
            const flawCount = levelUpModalFeatSlots.filter(s => s.category === 'Flaw').length;
            const flawBonusCount = levelUpModalFeatSlots.filter(s => s.category === 'Flaw Bonus Feat').length;
            if (flawBonusCount < flawCount) {
              levelUpModalFeatSlots.push({
                title: `Flaw Bonus Feat (${ featName })`,
                category: 'Flaw Bonus Feat',
                name: '',
                benefit: '',
                prereq: '-'
              });
            }
          } else if (lcat.includes('fighter') || lcat.includes('martial') || found.isFighterBonusFeat === true) {
            if (levelUpModalFeatSlots[idx].category === 'Class Bonus Feat' || levelUpModalFeatSlots[idx].category === 'Regular Feat' || levelUpModalFeatSlots[idx].category === 'Racial Trait' || levelUpModalFeatSlots[idx].category === 'Flaw Bonus Feat') {
              // Maintain slot context
            }
          } else if (lcat.includes('special')) {
            levelUpModalFeatSlots[idx].category = 'Special Ability';
          }
        }
        levelUpFeatSearchQueries[idx] = featName;
        activeLevelUpFeatSearchSlot = null;
        renderLevelUpFeatSlots();
      }

      function clearLevelUpFeatSlot(idx) {
        if (!levelUpModalFeatSlots[idx]) return;
        levelUpModalFeatSlots[idx].name = '';
        levelUpModalFeatSlots[idx].benefit = '';
        levelUpModalFeatSlots[idx].prereq = '-';
        levelUpFeatSearchQueries[idx] = '';
        renderLevelUpFeatSlots();
      }


      async function triggerRuleMasterForLevelUpSlot(idx) {
        const input = document.getElementById(`lvlup-feat-search-input-${idx}`);
        const query = (input?.value || levelUpModalFeatSlots[idx]?.name || '').trim();
        const statusEl = document.getElementById(`lvlup-feat-ai-status-${idx}`);

        if (!query) {
          if (statusEl) {
            statusEl.className = 'text-xs p-2 rounded-lg bg-amber-950/80 border border-amber-500/80 text-amber-200 block';
            statusEl.innerHTML = '⚠️ Please enter a feat or ability name to search.';
          } else {
            showToast('Please enter a feat or ability name to search.', 'error', { wrap: true });
          }
          input?.focus();
          return;
        }

        if (statusEl) {
          statusEl.className = 'text-xs p-2.5 rounded-lg bg-indigo-950/90 border border-indigo-500/80 text-indigo-200 block animate-pulse';
          statusEl.innerHTML = `<span>⚡</span> <span>Scanning D&D 3.5e sourcebooks for "${UI.escapeHtml(query)}"...</span>`;
        }

        const apiKey = (typeof RuleMaster !== 'undefined' && RuleMaster.getApiKey)
          ? RuleMaster.getApiKey()
          : (localStorage.getItem('gemini_api_key') || '');

        if (!apiKey) {
          if (statusEl) {
            statusEl.className = 'text-xs p-2.5 rounded-lg bg-amber-950/90 border border-amber-500/80 text-amber-200 block';
            statusEl.innerHTML = `<span>⚠️</span> Not found in local compendium. Please configure your Gemini API key in Settings to search with Rule Master.`;
          }
          if (typeof openSettingsModal === 'function') openSettingsModal();
          return;
        }

        try {
          const slot = levelUpModalFeatSlots[idx] || {};
          const catHint = slot.category === 'Special Ability' ? 'Special Ability' : 'Feat';
          const statusProxy = {
            set textContent(val) {
              if (statusEl) statusEl.innerHTML = `<span>⚡</span> <span>${val}</span>`;
            }
          };

          let rows = null;
          if (typeof RuleMaster !== 'undefined' && typeof RuleMaster.fetchSingleAiRuleRows === 'function') {
            rows = await RuleMaster.fetchSingleAiRuleRows(query, catHint, apiKey, statusProxy);
          } else {
            throw new Error('RuleMaster search engine is not ready.');
          }

          if (!rows || !rows.length) {
            throw new Error(`No D&D 3.5e rule entry found for "${query}".`);
          }

          const rawTop = rows[0];
          const v2Entry = (typeof RuleMaster !== 'undefined' && typeof RuleMaster.ensureV2 === 'function')
            ? RuleMaster.ensureV2(Array.isArray(rawTop) ? RuleMaster.normalizeEntry(rawTop, true) : rawTop)
            : rawTop;
          const featName = (Array.isArray(rawTop) ? rawTop[0] : v2Entry?.name) || query;
          const featType = (Array.isArray(rawTop) ? rawTop[1] : v2Entry?.type) || 'Feat';
          const featPrereq = (Array.isArray(rawTop) ? rawTop[2] : v2Entry?.prereq) || '-';
          const featSource = (Array.isArray(rawTop) ? rawTop[4] : v2Entry?.source) || 'D&D 3.5e';
          const featBenefit = (Array.isArray(rawTop) ? rawTop[5] : (v2Entry?.benefit || v2Entry?.description)) || '';

          if (Array.isArray(masterDb)) {
            const clean = featName.toLowerCase().trim();
            if (!masterDb.some(m => (m.name || '').toLowerCase().trim() === clean)) {
              masterDb.push(v2Entry && typeof v2Entry === 'object' && !Array.isArray(v2Entry) ? {
                ...v2Entry,
                schemaVersion: 3,
                name: featName,
                type: featType,
                slot: v2Entry.slot || 'None',
                prereq: featPrereq,
                source: featSource,
                benefit: featBenefit,
                description: v2Entry.description || featBenefit,
                effects: Array.isArray(v2Entry.effects) ? JSON.parse(JSON.stringify(v2Entry.effects)) : []
              } : {
                schemaVersion: 3,
                blueprint: 'feat',
                id: 'feat_' + clean.replace(/[^a-z0-9]+/g, '_'),
                name: featName,
                type: featType,
                slot: 'None',
                prereq: featPrereq,
                source: featSource,
                benefit: featBenefit,
                description: featBenefit,
                effects: [],
                modes: []
              });
              saveStateToStorage();
            }
          }

          levelUpModalFeatSlots[idx].name = featName;
          levelUpModalFeatSlots[idx].benefit = featBenefit;
          levelUpModalFeatSlots[idx].prereq = featPrereq;
          activeLevelUpFeatSearchSlot = null;
          renderLevelUpFeatSlots();

          if (typeof showDiceTopToast === 'function') {
            showDiceTopToast({
              icon: '✨',
              title: 'Feat Added to Compendium',
              breakdown: `${featName} (${featSource}) fetched and assigned to slot.`
            });
          }
        } catch (err) {
          if (statusEl) {
            statusEl.className = 'text-xs p-2.5 rounded-lg bg-rose-950/90 border border-rose-500/80 text-rose-200 block';
            statusEl.innerHTML = `<span>✕</span> Lookup error: ${err.message}`;
          }
        }
      }

      function onLevelUpSlotCategoryChange(idx, newCategory) {
        if (!levelUpModalFeatSlots[idx]) return;
        const prevCat = levelUpModalFeatSlots[idx].category;
        levelUpModalFeatSlots[idx].category = newCategory;
        if (newCategory === 'Flaw') {
          if (prevCat === 'Regular Feat' && !levelUpModalFeatSlots.some((s, i) => i !== idx && s.category === 'Regular Feat')) {
            levelUpModalFeatSlots.push({
              title: 'Standard Character Feat',
              category: 'Regular Feat',
              name: '',
              benefit: '',
              prereq: '-'
            });
          }
          const flawCount = levelUpModalFeatSlots.filter(s => s.category === 'Flaw').length;
          const flawBonusCount = levelUpModalFeatSlots.filter(s => s.category === 'Flaw Bonus Feat').length;
          if (flawBonusCount < flawCount) {
            levelUpModalFeatSlots.push({
              title: `Flaw Bonus Feat #${flawCount} (Granted by Flaw)`,
              category: 'Flaw Bonus Feat',
              name: '',
              benefit: '',
              prereq: '-'
            });
          }
        }
        renderLevelUpFeatSlots();
      }


      function addLevelUpFeatSlot(initialData = {}) {
        levelUpModalFeatSlots.push({
          title: initialData.title || `Extra Feat / Boon Slot #${levelUpModalFeatSlots.length + 1}`,
          category: initialData.category || 'Regular Feat',
          name: initialData.name || '',
          benefit: initialData.benefit || '',
          prereq: initialData.prereq || '-'
        });
        renderLevelUpFeatSlots();
      }

      function removeLevelUpFeatSlot(idx) {
        if (levelUpModalFeatSlots.length <= 1) return;
        levelUpModalFeatSlots.splice(idx, 1);
        renderLevelUpFeatSlots();
      }


    function updateLevelUpCasterProgVisibility(className) {
      const card = document.getElementById('lvlup-caster-prog-card');
      const progSel = document.getElementById('lvlup-caster-prog');
      const badge = document.getElementById('lvlup-caster-badge');
      if (!card) return;

      const clMode = character.settings?.clMode || 'Class Level';
      const isBoonCl = clMode === 'Character Level (Homebrew)' || clMode.includes('Warlock Boon');
      const allDefs = (typeof getAvailableClassDefs === 'function') ? getAvailableClassDefs() : {};
      const def = allDefs[className] || {};
      const isPrestige = Boolean(def.isPrestige || def.type === 'prestige' || def.type === 'Prestige Class');

      const descLower = (def.description || '').toLowerCase();
      const hasSpellProgInPrestige = isPrestige && (
        (def.spellcastingProgression && def.spellcastingProgression !== 'none') ||
        descLower.includes('spell') ||
        descLower.includes('caster level') ||
        ['eldritch knight', 'arcane trickster', 'mystic theurge', 'archmage', 'hierophant', 'loremaster', 'dragon disciple', 'red wizard', 'thaumaturgist', 'cerebremancer', 'slayer'].some(p => (className || '').toLowerCase().includes(p))
      );

      const curCl = Number(character.spellcasting?.cl) || 0;
      const hasExistingCaster = Boolean(character.spellcasting && (curCl > 0 || (character.spellcasting.slots && character.spellcasting.slots.length > 0)));
      const hasAnyBoon = typeof getCharacterBoonDisciplines === 'function' && getCharacterBoonDisciplines(character).length > 0;

      // Always keep the card visible in Level Up / Plan so users can toggle Multi-Caster & Homebrew disciplines for any class
      card.classList.remove('hidden');

      const progControls = document.getElementById('lvlup-caster-prog-controls');
      const hintEl = document.getElementById('lvlup-caster-hint');
      const isBaseCaster = ['Sorcerer', 'Wizard', 'Cleric', 'Druid', 'Bard', 'Warlock', 'Duskblade', 'Beguiler', 'Warmage', 'Dread Necromancer', 'Favored Soul', 'Paladin', 'Ranger', 'Hexblade', 'Spellthief'].includes(className);
      const showProgDropdown = isBaseCaster || (hasSpellProgInPrestige && hasExistingCaster) || isBoonCl || hasAnyBoon;

      if (progControls) progControls.classList.toggle('hidden', !showProgDropdown);
      if (hintEl) hintEl.classList.toggle('hidden', !showProgDropdown);

      if (typeof renderCasterBoonUI === 'function') {
        renderCasterBoonUI();
      }

      if (badge) {
        const casterClass = character.spellcasting?.className || (isBaseCaster ? className : 'Caster');
        badge.textContent = `${casterClass} CL: ${curCl}`;
      }

      if (progSel) {
        if (isBaseCaster || hasSpellProgInPrestige) {
          progSel.value = 'primary';
        } else if (hasAnyBoon || isBoonCl) {
          progSel.value = 'cl_boon';
        } else {
          progSel.value = 'none';
        }
      }

      if (typeof onLevelUpCasterProgChange === 'function') {
        onLevelUpCasterProgChange();
      }
    }

    function onLevelUpCasterProgChange() {
      const progSel = document.getElementById('lvlup-caster-prog');
      const clInput = document.getElementById('lvlup-cl-preview');
      const hint = document.getElementById('lvlup-caster-hint');
      if (!progSel || !clInput) return;

      const prog = character.levelProgression || [];
      const nextLvl = prog.length + 1;
      const currentCl = Number(character.spellcasting?.cl) || 0;
      const isBoonCl = character.settings?.clMode === 'Character Level (Homebrew)' || (character.settings?.clMode || '').includes('Warlock Boon');

      const val = progSel.value;
      if (val === 'primary') {
        const newCl = isBoonCl ? nextLvl : currentCl + 1;
        clInput.value = newCl;
        if (hint) {
          hint.innerHTML = `🔮 <b>Primary Caster Advancing:</b> New CL: <b class="text-white">${newCl}</b>. Spell slots and spells per day advance per RAW rules.`;
        }
      } else if (val === 'cl_boon') {
        clInput.value = nextLvl;
        if (hint) {
          hint.innerHTML = `🌟 <b>Homebrew Active:</b> Caster Level (CL) scales with total character level (<b class="text-white">${nextLvl}</b>) across all classes!`;
        }
      } else if (val === 'secondary') {
        clInput.value = currentCl;
        if (hint) {
          hint.innerHTML = `✨ <b>Secondary Caster Advancing:</b> +1 Secondary Caster Level increase applied.`;
        }
      } else {
        clInput.value = isBoonCl ? nextLvl : currentCl;
        if (hint) {
          hint.innerHTML = `No spellcasting class level will be advanced at this level.`;
        }
      }
    }

    function onLevelUpClassChange() {
      const defaultClass = (character.classes?.split(' ')[0]) || (character.levelProgression?.[0]?.className) || 'Fighter';
      const className = document.getElementById('lvlup-class-select')?.value || defaultClass;
      const allDefs = getAvailableClassDefs();
      const def = allDefs[className] || DND35_CLASS_DEFS[className] || { hd: 8, bab: 0.75, fort: 'poor', ref: 'poor', will: 'good', skills: 4 };

      const hdInput = document.getElementById('lvlup-hd-input');
      if (hdInput) hdInput.value = `d${def.hd}`;

      const prog = character.levelProgression || [];
      const classLvlsSoFar = prog.filter(p => p.className === className).length;
      const targetClassLvl = classLvlsSoFar + 1;

      // 1. Auto-Populate Class Features from RuleEngine
      const autoData = (typeof RuleEngine !== 'undefined' && RuleEngine.getClassLevelFeatures)
        ? RuleEngine.getClassLevelFeatures(className, targetClassLvl)
        : { features: [], hasBonusFeat: false };

      const featList = autoData.features || [];

      // Render Class Stats Preview Card (matching change-class-preview-card)
      const preview = document.getElementById('lvlup-class-preview-card');
      if (preview) {
        const featBadges = featList.length > 0 
          ? featList.map(fName => {
              const cornerBadge = getFeatPinCornerBadgeHtml(fName);
              return `<button type="button" data-action="progression:show-feat-detail" data-feat-name="${String(fName || '').replace(/"/g, '&quot;')}" class="relative inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-950 text-emerald-300 border border-emerald-600/80 hover:bg-emerald-900 transition" title="View rule details"><span>✨</span><span class="pr-2">${fName}</span>${cornerBadge}</button>`;
            }).join(' ')
          : '<span class="text-slate-500 italic text-[10px]">No special class features or bonus feat selection.</span>';

        const fortLetter = (def.fort || 'poor')[0].toUpperCase();
        const refLetter = (def.ref || 'poor')[0].toUpperCase();
        const willLetter = (def.will || 'poor')[0].toUpperCase();
        const babLabel = def.bab === 1.0 ? 'Full (+1)' : (def.bab === 0.75 ? '3/4 Medium' : '1/2 Poor');

        preview.innerHTML = `
          <div class="flex items-center justify-between text-amber-300 font-bold border-b border-slate-800 pb-1">
            <span>${className} (Level ${targetClassLvl})</span>
            <span class="text-[10px] text-slate-400">HD: d${def.hd} | Skills: ${def.skills || 2}+INT</span>
          </div>
          <div class="grid grid-cols-2 gap-1.5 pt-1 text-[10px] text-slate-300">
            <div>BAB: <strong class="text-sky-300">${babLabel}</strong></div>
            <div>Saves: <strong class="text-emerald-300">F:${fortLetter} R:${refLetter} W:${willLetter}</strong></div>
          </div>
          <div class="pt-1 text-[10px]">
            <span class="text-slate-400 font-bold">Features Gained:</span>
            <div class="flex flex-wrap gap-1 mt-1">${featBadges}</div>
          </div>
        `;
      }

      // If class level grants a bonus feat, ensure slot exists
      if (autoData.hasBonusFeat) {
        const hasBonusSlot = levelUpModalFeatSlots.some(s => s.category === 'Class Bonus Feat');
        if (!hasBonusSlot) {
          addLevelUpFeatSlot({
            title: `${className} Class Bonus Feat (Level ${targetClassLvl})`,
            category: 'Class Bonus Feat'
          });
        }
      }

      // 2. Calculate BAB, Saves, HD, Skill points using RuleEngine
      const sys = character.settings?.babSaveSystem || 'standard';
      const isHuman = _raceSkillBonus(character);
      const intMod = (typeof RuleEngine !== 'undefined' && RuleEngine.getAbilityMod)
        ? RuleEngine.getAbilityMod(character.abilities?.int || 10)
        : Math.floor(((character.abilities?.int || 10) - 10) / 2);

      const prospectiveProg = [...prog, { className, hd: `d${def.hd}`, hpGain: 0, active: true }];
      const prospectiveSummary = (typeof RuleEngine !== 'undefined' && RuleEngine.calculateProgression)
        ? RuleEngine.calculateProgression(prospectiveProg, { system: sys, isHuman, intMod, character })
        : null;

      if (prospectiveSummary) {
        const babIn = document.getElementById('lvlup-bab-input');
        if (babIn) babIn.value = prospectiveSummary.baseBab;
        const fortIn = document.getElementById('lvlup-fort-input');
        if (fortIn) fortIn.value = prospectiveSummary.baseSaves.fort;
        const refIn = document.getElementById('lvlup-ref-input');
        if (refIn) refIn.value = prospectiveSummary.baseSaves.ref;
        const willIn = document.getElementById('lvlup-will-input');
        if (willIn) willIn.value = prospectiveSummary.baseSaves.will;
      }

      const baseSkill = def.skills || 2;
      const skillPtsThisLvl = (prospectiveProg.length === 1)
        ? Math.max(4, (baseSkill + intMod + (isHuman ? 1 : 0)) * 4)
        : Math.max(1, baseSkill + intMod + (isHuman ? 1 : 0));
      const skillIn = document.getElementById('lvlup-skill-input');
      if (skillIn) skillIn.value = skillPtsThisLvl;

      // Adjust Caster progression recommendation & contextual visibility
      if (typeof updateLevelUpCasterProgVisibility === 'function') {
        updateLevelUpCasterProgVisibility(className);
      }

      const isFirstLvl = (prospectiveProg.length === 1);
      rollLevelUpHp(isFirstLvl ? 'max' : 'roll');
    }

    function rollLevelUpHp(mode = 'avg') {
      const defaultClass = (character.classes?.split(' ')[0]) || (character.levelProgression?.[0]?.className) || 'Fighter';
      const className = document.getElementById('lvlup-class-select')?.value || defaultClass;
      const allDefs = (typeof getAvailableClassDefs === 'function') ? getAvailableClassDefs() : {};
      const def = allDefs[className] || DND35_CLASS_DEFS[className] || { hd: 8 };
      const conMod = (typeof RuleEngine !== 'undefined' && RuleEngine.getAbilityMod)
        ? RuleEngine.getAbilityMod(character.abilities?.con || 10)
        : Math.floor(((character.abilities?.con || 10) - 10) / 2);

      let dieRoll = Math.floor(def.hd / 2) + 1;
      if (mode === 'roll') {
        dieRoll = Math.floor(Math.random() * def.hd) + 1;
      } else if (mode === 'max') {
        dieRoll = def.hd;
      }
      const hpInput = document.getElementById('lvlup-hp-gain-input');
      if (hpInput) hpInput.value = dieRoll;
      const hint = document.getElementById('lvlup-hp-formula-hint');
      if (hint) {
        hint.textContent = `Hit Die (d${def.hd}): ${dieRoll} (+ CON Mod ${conMod >= 0 ? '+' + conMod : conMod} = Total Max HP Gain: +${Math.max(1, dieRoll + conMod)})`;
      }
    }

    // ====================================================
    // 🔍 RULE MASTER: SINIF & PRESTİJ SINIFI ARAMA KONSOLU
    // ====================================================
    let currentClassFilterTab = 'all';

    function setClassFilterTab(tab) {
      currentClassFilterTab = tab;
      ['all', 'base', 'prestige', 'custom'].forEach(t => {
        const btn = document.getElementById(`class-filter-tab-${t}`);
        if (btn) {
          if (t === tab) {
            btn.className = 'px-2.5 py-1 rounded-md text-[10px] font-bold transition bg-emerald-500/20 text-emerald-200 border border-emerald-400/50 shadow-sm cursor-pointer';
          } else {
            btn.className = 'px-2.5 py-1 rounded-md text-[10px] font-semibold transition bg-slate-900/80 text-slate-400 border border-slate-800 hover:text-white cursor-pointer';
          }
        }
      });
      filterLevelUpClassSearch();
    }

    function clearLevelUpClassSearch() {
      const input = document.getElementById('lvlup-class-search-input');
      if (input) {
        input.value = '';
        input.focus();
        filterLevelUpClassSearch();
      }
    }

    function initLevelUpClassSearch() {
      const input = document.getElementById('lvlup-class-search-input');
      if (input) input.value = '';
      currentClassFilterTab = 'all';
      ['all', 'base', 'prestige', 'custom'].forEach(t => {
        const btn = document.getElementById(`class-filter-tab-${t}`);
        if (btn) {
          btn.className = t === 'all' 
            ? 'px-2.5 py-1 rounded-md text-[10px] font-bold transition bg-emerald-500/20 text-emerald-200 border border-emerald-400/50 shadow-sm cursor-pointer'
            : 'px-2.5 py-1 rounded-md text-[10px] font-semibold transition bg-slate-900/80 text-slate-400 border border-slate-800 hover:text-white cursor-pointer';
        }
      });
      filterLevelUpClassSearch();
    }

    // Class prerequisite skill keys are canonical (k_arcana, umd); older P1 records use knowledge_<field>.
    // character.skills is an array of { key, ranks }; a Perform / Profession prerequisite without a subtype
    // accepts the best Perform (...) / Profession (...) entry.
    const LEGACY_PREREQ_SKILL_KEYS = {
      knowledge_architecture: 'k_arch', knowledge_architecture_and_engineering: 'k_arch', knowledge_engineering: 'k_arch',
      knowledge_geography: 'k_geo', knowledge_dungeoneering: 'k_dungeon', use_magic_device: 'umd'
    };
    function getPrereqSkillRanks(skillKey) {
      const raw = String(skillKey || '').toLowerCase().trim();
      const key = LEGACY_PREREQ_SKILL_KEYS[raw] || raw.replace(/^knowledge_/, 'k_');
      const skills = character ? character.skills : null;
      if (Array.isArray(skills)) {
        const anySubtype = key === 'perform' || key === 'profession';
        let best = 0;
        skills.forEach(s => {
          const k = String((s && s.key) || '').toLowerCase();
          if (k === key || (anySubtype && k.startsWith(key + '_'))) best = Math.max(best, Number(s.ranks) || 0);
        });
        return best;
      }
      if (skills && typeof skills === 'object') {
        const v = skills[key] !== undefined ? skills[key] : skills[raw];
        return Number(v && typeof v === 'object' ? v.ranks : v) || 0;
      }
      return 0;
    }

    function checkClassPrerequisites(className, def) {
      if (!def || !Array.isArray(def.prerequisites) || def.prerequisites.length === 0) {
        return { hasPrereqs: false, allMet: true, checks: [] };
      }

      // 1. Current BAB
      let currentBab = 0;
      if (typeof RuleEngine !== 'undefined' && RuleEngine.calculateProgression) {
        const progCalc = RuleEngine.calculateProgression(character.levelProgression || []);
        currentBab = progCalc.baseBab || 0;
      } else {
        currentBab = parseInt(character.bab) || 0;
      }

      // 2. Known Feats
      const featNames = new Set();
      if (Array.isArray(character.feats)) {
        character.feats.forEach(f => {
          const n = (typeof f === 'string' ? f : f?.name || '').trim().toLowerCase();
          if (n) featNames.add(n);
        });
      }
      if (Array.isArray(character.levelProgression)) {
        character.levelProgression.forEach(lvl => {
          if (lvl.active !== false && Array.isArray(lvl.feats)) {
            lvl.feats.forEach(f => {
              const n = (typeof f === 'string' ? f : f?.name || '').trim().toLowerCase();
              if (n) featNames.add(n);
            });
          }
        });
      }

      // 3. Known / Arcane & Divine traditions (pure data-driven via RuleEngine.getCasterTraditions)
      const casterTraditions = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getCasterTraditions === 'function')
        ? RuleEngine.getCasterTraditions(character)
        : { arcane: { has: false, maxSpellLevel: 0 }, divine: { has: false, maxSpellLevel: 0 } };
      const hasArcane = Boolean(casterTraditions.arcane && casterTraditions.arcane.has);
      const hasDivine = Boolean(casterTraditions.divine && casterTraditions.divine.has);

      // 4. Race & Alignment
      const raceStr = (character.race || '').toLowerCase();
      const alignStr = String(character.alignment || '').toUpperCase().trim();

      let allMet = true;
      const checks = def.prerequisites.map(req => {
        let met = true;
        let info = '';

        if (req.key === 'bab') {
          met = currentBab >= (req.min || 0);
          info = `(Current: +${currentBab})`;
        } else if (req.key === 'feat') {
          const reqName = (req.name || '').toLowerCase().trim();
          const reqHasChoice = reqName.includes('(') && reqName.includes(')');
          met = Array.from(featNames).some(f => reqHasChoice
            ? (f === reqName || f.includes(reqName))
            : (f === reqName || f.includes(reqName) || reqName.includes(f)));
          info = met ? '(Has Feat)' : '(Missing Feat)';
        } else if (req.key === 'arcane') {
          met = hasArcane;
          info = met ? '(Arcane Caster)' : '(No Arcane Spells)';
        } else if (req.key === 'divine') {
          met = hasDivine;
          info = met ? '(Divine Caster)' : '(No Divine Spells)';
        } else if (req.key === 'spells') {
          const isDual = (def.spellcastingProgression === 'dual_arcane_divine' || (className || '').toLowerCase().includes('mystic theurge'));
          met = isDual ? (hasArcane && hasDivine) : (hasArcane || hasDivine);
          info = met ? '(Spellcaster Eligible)' : (isDual ? '(Requires Arcane & Divine)' : '(Requires Spellcasting)');
        } else if (req.key === 'alignment') {
          if (alignStr) {
            const ALIGN_CODE_MAP = {
              'LAWFUL GOOD': 'LG', 'NEUTRAL GOOD': 'NG', 'CHAOTIC GOOD': 'CG',
              'LAWFUL NEUTRAL': 'LN', 'TRUE NEUTRAL': 'TN', 'NEUTRAL': 'TN', 'N': 'TN', 'CHAOTIC NEUTRAL': 'CN',
              'LAWFUL EVIL': 'LE', 'NEUTRAL EVIL': 'NE', 'CHAOTIC EVIL': 'CE'
            };
            const userAbbr = ALIGN_CODE_MAP[alignStr] || alignStr;
            if (Array.isArray(req.allowed) && req.allowed.length > 0) {
              met = req.allowed.some(a => {
                const code = String(a).toUpperCase().trim();
                return code === userAbbr || code === alignStr || ALIGN_CODE_MAP[code] === userAbbr || (code === 'N' && userAbbr === 'TN') || (code === 'TN' && userAbbr === 'N');
              });
            } else if (Array.isArray(req.forbidden) && req.forbidden.length > 0) {
              met = !req.forbidden.some(f => {
                const code = String(f).toUpperCase().trim();
                return code === userAbbr || code === alignStr || ALIGN_CODE_MAP[code] === userAbbr || (code === 'N' && userAbbr === 'TN') || (code === 'TN' && userAbbr === 'N');
              });
            }
            info = met ? `(${alignStr} Eligible)` : `(Current: ${alignStr})`;
          }
        } else if (req.key === 'skill' && req.skill && req.ranks) {
          const curRanks = getPrereqSkillRanks(req.skill);
          met = curRanks >= Number(req.ranks);
          info = `(Ranks: ${curRanks}/${req.ranks})`;
        } else if (req.key === 'race') {
          if (req.val) {
            met = raceStr.includes((req.val || '').toLowerCase());
            info = met ? '(Race Eligible)' : `(Requires ${req.val})`;
          } else {
            met = !raceStr.includes('dragon');
            info = met ? '(Race Eligible)' : '(Cannot be Dragon)';
          }
        } else {
          met = true;
        }

        if (!met) allMet = false;
        return { text: req.text, met, info };
      });

      return { hasPrereqs: true, allMet, checks };
    }

    const _expandedClassProgressions = new Set();

    function getClassMaxLevel(def) {
      if (!def) return 10;
      if (Number(def.maxLevel) > 0) return Number(def.maxLevel);
      if (def.features && typeof def.features === 'object') {
        const keys = Object.keys(def.features).map(Number).filter(n => !isNaN(n) && n > 0);
        if (keys.length > 0) {
          const maxK = Math.max(...keys);
          if (maxK <= 5 && def.type === 'Prestige Class') return 5;
          if (def.type === 'Prestige Class') return Math.max(10, maxK);
          return Math.max(20, maxK);
        }
      }
      return (def.type === 'Prestige Class') ? 10 : 20;
    }

    // Level row "⋯" menu: Add / Edit / Delete reuse the existing progression actions (delegated via Actions).
    let _levelRowMenuAnchor = null;
    function closeLevelRowActionsMenu() {
      const menu = document.getElementById('level-row-actions-menu');
      if (menu) menu.classList.add('hidden');
      _levelRowMenuAnchor = null;
    }
    function toggleLevelRowActionsMenu(anchorEl, idx) {
      if (_levelRowMenuAnchor === anchorEl) { closeLevelRowActionsMenu(); return; }
      let menu = document.getElementById('level-row-actions-menu');
      if (!menu) {
        menu = document.createElement('div');
        menu.id = 'level-row-actions-menu';
        menu.setAttribute('role', 'menu');
        menu.className = 'hidden fixed bg-slate-950/95 border border-slate-700 rounded-lg shadow-2xl py-1 text-xs';
        menu.style.zIndex = '9000';
        menu.style.minWidth = '176px';
        document.body.appendChild(menu);
        document.addEventListener('click', ev => {
          if (!_levelRowMenuAnchor) return;
          if (ev.target.closest('[data-action="progression:open-level-actions"]')) return;
          closeLevelRowActionsMenu();
        });
        document.addEventListener('keydown', ev => { if (ev.key === 'Escape') closeLevelRowActionsMenu(); });
        window.addEventListener('scroll', closeLevelRowActionsMenu, true);
        window.addEventListener('resize', closeLevelRowActionsMenu);
      }
      const item = (action, icon, label, cls) => `<button type="button" role="menuitem" data-action="${action}" data-level-idx="${idx}" class="w-full flex items-center gap-2 px-3 py-1.5 text-left font-semibold ${cls} hover:bg-slate-800 transition cursor-pointer"><span class="shrink-0">${icon}</span><span>${label}</span></button>`;
      menu.innerHTML = item('progression:open-quick-feat-picker', '➕', 'Add Feat / Ability', 'text-emerald-300')
        + item('progression:open-change-level-class', '✏️', 'Edit Class &amp; Stats', 'text-slate-200')
        + (idx > 0 ? item('progression:delete-level-row', '🗑️', 'Delete Level', 'text-rose-300') : '');
      menu.classList.remove('hidden');
      const r = anchorEl.getBoundingClientRect();
      const w = menu.offsetWidth, h = menu.offsetHeight;
      const left = Math.max(8, Math.min(r.right - w, window.innerWidth - w - 8));
      const top = (r.bottom + 4 + h > window.innerHeight - 8) ? Math.max(8, r.top - h - 4) : r.bottom + 4;
      menu.style.left = `${left}px`;
      menu.style.top = `${top}px`;
      _levelRowMenuAnchor = anchorEl;
    }

    // Class level cap (by class id) for the Level-Up / Change Class pickers; excludeIndex = row being re-classed.
    function getPickerClassLevelCap(cName, def, excludeIndex = -1) {
      if (typeof RuleEngine === 'undefined' || typeof RuleEngine.getClassLevelCapStatus !== 'function') {
        return { atCap: false, taken: 0, maxLevel: getClassMaxLevel(def) };
      }
      return RuleEngine.getClassLevelCapStatus(cName, (character && character.levelProgression) || [], {
        character,
        classDef: (def && typeof def === 'object' && def.id) ? def : undefined,
        excludeIndex
      });
    }

    function warnClassAtMaxLevel(cName, cap) {
      showToast(`${cName} has a maximum of ${cap.maxLevel} class levels (${cap.taken}/${cap.maxLevel} already in Level Progression). Choose a different class.`, 'error', { wrap: true });
    }

    function getClassLevelStats(def, lvl) {
      const babRate = Number(def.bab) || 0.75;
      let bab = 0;
      if (babRate === 1.0) bab = lvl;
      else if (babRate === 0.75) bab = Math.floor(lvl * 0.75);
      else bab = Math.floor(lvl * 0.5);

      const isGoodFort = def.fort === 'good';
      const isGoodRef = def.ref === 'good';
      const isGoodWill = def.will === 'good';

      const fort = isGoodFort ? Math.floor(2 + (lvl / 2)) : Math.floor(lvl / 3);
      const ref = isGoodRef ? Math.floor(2 + (lvl / 2)) : Math.floor(lvl / 3);
      const will = isGoodWill ? Math.floor(2 + (lvl / 2)) : Math.floor(lvl / 3);

      return {
        bab: `+${bab}`,
        fort: `+${fort}`,
        ref: `+${ref}`,
        will: `+${will}`,
        isGoodFort,
        isGoodRef,
        isGoodWill
      };
    }

    function getClassFeaturesForLevel(def, lvl) {
      if (!def) return [];
      const res = [];

      if (def.features && typeof def.features === 'object') {
        const raw = def.features[lvl] || def.features[String(lvl)];
        if (Array.isArray(raw)) {
          raw.forEach(item => {
            if (typeof item === 'string' && item.trim()) {
              res.push({ name: item.trim(), summary: '' });
            } else if (item && typeof item === 'object') {
              res.push({
                name: item.name || item.title || 'Class Feature',
                summary: item.summary || item.description || item.desc || ''
              });
            }
          });
        } else if (typeof raw === 'string' && raw.trim()) {
          res.push({ name: raw.trim(), summary: '' });
        } else if (raw && typeof raw === 'object') {
          res.push({
            name: raw.name || raw.title || 'Class Feature',
            summary: raw.summary || raw.description || raw.desc || ''
          });
        }
      }

      if (Array.isArray(def.bonusFeatLevels) && def.bonusFeatLevels.includes(lvl)) {
        if (!res.some(r => r.name.toLowerCase().includes('bonus feat'))) {
          res.push({ name: 'Bonus Feat', summary: 'Selectable bonus class/combat feat' });
        }
      }

      return res;
    }

    function generateClassProgressionHtml(className, def) {
      const maxLvl = getClassMaxLevel(def);
      const hasFeatures = def.features && Object.keys(def.features).length > 0;

      let rows = '';
      for (let lvl = 1; lvl <= maxLvl; lvl++) {
        const stats = getClassLevelStats(def, lvl);
        const feats = getClassFeaturesForLevel(def, lvl);

        let featsHtml = '';
        if (feats.length > 0) {
          featsHtml = feats.map(f => {
            const lower = f.name.toLowerCase();
            const isSpell = lower.includes('spell');
            const isFeat = lower.includes('feat');
            const badgeBg = isSpell 
              ? 'bg-purple-950/80 border-purple-500/50 text-purple-200' 
              : (isFeat 
                  ? 'bg-amber-950/80 border-amber-500/50 text-amber-200' 
                  : 'bg-slate-900 border-slate-700 text-slate-200');
            const icon = isSpell ? '🔮' : (isFeat ? '🎖️' : '⚡');

            return `
              <div class="inline-flex flex-wrap items-baseline gap-1 text-[10px] ${badgeBg} border px-2 py-0.5 rounded shadow-sm">
                <span class="font-bold text-white">${icon} ${UI.escapeHtml(f.name)}</span>
                ${f.summary ? `<span class="text-slate-300 text-[10px]">(${UI.escapeHtml(f.summary)})</span>` : ''}
              </div>
            `;
          }).join(' ');
        } else {
          featsHtml = '<span class="text-slate-500 text-[10px] italic">—</span>';
        }

        const rowBg = lvl % 2 === 0 ? 'bg-slate-900/50' : 'bg-slate-950/50';

        rows += `
          <tr class="${rowBg} hover:bg-purple-950/40 transition border-b border-slate-800/80">
            <td class="px-2.5 py-1.5 text-center font-mono font-bold text-amber-300 text-[11px] whitespace-nowrap">Level ${lvl}</td>
            <td class="px-2.5 py-1.5 text-center font-mono font-bold text-sky-300 text-[11px] whitespace-nowrap">${stats.bab}</td>
            <td class="px-2.5 py-1.5 text-center font-mono text-[10px] whitespace-nowrap ${stats.isGoodFort ? 'text-emerald-400 font-bold' : 'text-slate-400'}">${stats.fort}</td>
            <td class="px-2.5 py-1.5 text-center font-mono text-[10px] whitespace-nowrap ${stats.isGoodRef ? 'text-emerald-400 font-bold' : 'text-slate-400'}">${stats.ref}</td>
            <td class="px-2.5 py-1.5 text-center font-mono text-[10px] whitespace-nowrap ${stats.isGoodWill ? 'text-emerald-400 font-bold' : 'text-slate-400'}">${stats.will}</td>
            <td class="px-3 py-1.5 text-[11px] leading-relaxed">
              <div class="flex flex-wrap gap-1 items-center">
                ${featsHtml}
              </div>
            </td>
          </tr>
        `;
      }

      return `
        <div class="mt-2 bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 border border-purple-500/40 rounded-xl p-3 shadow-2xl space-y-2.5 text-xs">
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-purple-500/20 pb-2">
            <div class="flex items-center gap-2">
              <div class="w-6 h-6 rounded bg-purple-950 border border-purple-500/40 flex items-center justify-center text-xs">📊</div>
              <div>
                <h4 class="font-extrabold text-white text-xs flex items-center gap-2">
                  <span>${className} Class Progression Table</span>
                  <span class="text-[10px] font-mono text-purple-300 bg-purple-950/90 px-1.5 py-0.5 rounded border border-purple-600/50">Levels 1 - ${maxLvl} RAW</span>
                </h4>
                <div class="text-[10px] text-slate-400">${UI.escapeHtml(def.source || 'D&D 3.5e')} • Hit Die: <strong class="text-amber-300 font-mono">d${def.hd}</strong> • Skills: <strong class="text-purple-300 font-mono">${def.skills || 2}+INT</strong>/level</div>
              </div>
            </div>

            <div class="flex items-center gap-1.5">
              ${!hasFeatures ? `
                <button type="button" data-action="progression:fetch-class-ai" data-class-name="${String(className || '').replace(/"/g, '&quot;')}" class="text-[10px] text-purple-300 hover:text-white bg-purple-950/80 hover:bg-purple-900 border border-purple-500/50 font-bold px-2 py-1 rounded-lg flex items-center gap-1 transition cursor-pointer" title="Fetch full progression details from sourcebooks with Rule Master">
                  <span>✨</span>
                  <span>Fetch Features</span>
                </button>
              ` : ''}
              <button type="button" data-action="progression:toggle-class-prog" data-class-name="${String(className || '').replace(/"/g, '&quot;')}" class="text-slate-400 hover:text-white bg-slate-800 hover:bg-slate-700 px-2 py-0.5 rounded text-[10px] font-bold transition cursor-pointer" title="Close table">✕ Close</button>
            </div>
          </div>

          <div class="overflow-x-auto max-h-80 overflow-y-auto pr-1 rounded-lg border border-slate-800 custom-scroll">
            <table class="w-full text-left border-collapse">
              <thead>
                <tr class="bg-purple-950/80 text-[10px] uppercase tracking-wider text-purple-200 font-bold border-b border-purple-500/40 sticky top-0 z-10 backdrop-blur">
                  <th class="px-2.5 py-1.5 text-center w-20">Level</th>
                  <th class="px-2.5 py-1.5 text-center w-16">BAB</th>
                  <th class="px-2 py-1.5 text-center w-14">Fort</th>
                  <th class="px-2 py-1.5 text-center w-14">Ref</th>
                  <th class="px-2 py-1.5 text-center w-14">Will</th>
                  <th class="px-3 py-1.5">Class Features &amp; Spellcasting Progression</th>
                </tr>
              </thead>
              <tbody>
                ${rows}
              </tbody>
            </table>
          </div>
        </div>
      `;
    }

    function toggleClassProgression(className, forceOpen = false) {
      if (forceOpen) {
        _expandedClassProgressions.add(className);
      } else if (_expandedClassProgressions.has(className)) {
        _expandedClassProgressions.delete(className);
      } else {
        _expandedClassProgressions.add(className);
      }
      filterLevelUpClassSearch();
      if (typeof filterChangeClassSearch === 'function') {
        filterChangeClassSearch();
      }
    }

    function matchesClassSearchQuery(cName, def, qRaw) {
      const q = String(qRaw || '').trim().toLowerCase();
      if (!q) return true;
      const nameLow = (cName || '').toLowerCase();
      const sourceLow = (def?.source || '').toLowerCase();
      const roleLow = (def?.role || '').toLowerCase();
      const descLow = (def?.description || '').toLowerCase();
      const prereqLow = Array.isArray(def?.prerequisites) ? def.prerequisites.map(p => (p.text || '').toLowerCase()).join(' ') : '';
      const haystack = `${nameLow} ${sourceLow} ${roleLow} ${descLow} ${prereqLow}`;

      if (haystack.includes(q)) return true;

      // Multi-token & typo-normalized search (e.g. "rogue, Adventuerer" -> ["rogue", "adventurer"])
      const typoMap = {
        'adventuerer': 'adventurer',
        'adventuer': 'adventurer',
        'rougue': 'rogue',
        'rouge': 'rogue',
        'figther': 'fighter',
        'wizzard': 'wizard',
        'cloister': 'cloistered',
        'martialrogue': 'adventurer',
        'featrogue': 'adventurer'
      };
      const tokens = q
        .split(/[\s,\/\(\)\-\:\;]+/)
        .map(t => t.trim())
        .filter(Boolean)
        .map(t => typoMap[t] || t);

      if (tokens.length === 0) return true;
      return tokens.every(tok => {
        if (haystack.includes(tok)) return true;
        // 1-char prefix/substring tolerance for tokens >= 5 chars (e.g. "adventuerer" vs "adventurer")
        if (tok.length >= 5) {
          const prefix4 = tok.slice(0, 5);
          if (nameLow.includes(prefix4) || roleLow.includes(prefix4)) return true;
        }
        return false;
      });
    }

    let _classSearchRenderLimit = 60;
    let _classSearchLastFilterKey = '';

    function filterLevelUpClassSearch() {
      const resultsContainer = document.getElementById('lvlup-class-search-results');
      const countBadge = document.getElementById('lvlup-class-count-badge');
      if (!resultsContainer) return;
      const prevScroll = resultsContainer.scrollTop;

      ensureClassSplatChunks();
      const q = (document.getElementById('lvlup-class-search-input')?.value || '').trim().toLowerCase();
      const filterKey = `${currentClassFilterTab}|${q}`;
      if (filterKey !== _classSearchLastFilterKey) {
        _classSearchLastFilterKey = filterKey;
        _classSearchRenderLimit = 60;
      }
      const allDefs = getAvailableClassDefs();
      const selectedClass = document.getElementById('lvlup-class-select')?.value || '';

      const matched = [];

      Object.keys(allDefs).forEach(cName => {
        const def = allDefs[cName];
        if (isClassHiddenByEdition(cName, def)) return;
        const isPrestige = def.type === 'Prestige Class';
        const isCustom = def.isCustom === true;
        const isBase = !isPrestige && !isCustom;

        // Filter tab
        if (currentClassFilterTab === 'base' && !isBase) return;
        if (currentClassFilterTab === 'prestige' && !isPrestige) return;
        if (currentClassFilterTab === 'custom' && !isCustom) return;

        // Search text (supports multi-word, comma-separated variants & typos)
        if (q && !matchesClassSearchQuery(cName, def, q)) {
          return;
        }

        const prereqResult = checkClassPrerequisites(cName, def);

        // Sorting Priority (Kullanıcı İsteği: 1. Temel, 2. Alınabilir Prestij, 3. Diğerleri):
        // Priority 1: Temel Sınıflar (Base Classes)
        // Priority 2: Alınabilecek Prestij Sınıfları (Önkoşulları eksiksiz sağlananlar)
        // Priority 3: Diğerleri (Önkoşulları henüz eksik olan prestij sınıfları)
        let priority = 1;
        if (isPrestige) {
          priority = (prereqResult.hasPrereqs && !prereqResult.allMet) ? 3 : 2;
        }

        matched.push({ 
          name: cName, 
          def, 
          isPrestige, 
          isCustom, 
          prereqResult, 
          priority 
        });
      });

      // Sort: Priority 1 (Base) -> Priority 2 (Eligible Prestige) -> Priority 3 (Ineligible Prestige)
      // Within same priority: Selected class first, then alphabetically
      matched.sort((a, b) => {
        if (a.priority !== b.priority) {
          return a.priority - b.priority;
        }
        const aSelected = (a.name.toLowerCase() === selectedClass.toLowerCase());
        const bSelected = (b.name.toLowerCase() === selectedClass.toLowerCase());
        if (aSelected && !bSelected) return -1;
        if (!aSelected && bSelected) return 1;
        return a.name.localeCompare(b.name);
      });

      if (countBadge) {
        countBadge.textContent = `${matched.length} Classes`;
      }

      if (matched.length === 0) {
        if (q) {
          const safeQuery = UI.escapeHtml(q);
          resultsContainer.innerHTML = `
            <div class="p-3.5 text-center space-y-2.5 bg-slate-950/80 rounded-xl border border-purple-500/40 shadow-xl">
              <div class="text-slate-200 text-xs font-semibold">
                🔍 Class &quot;<span class="text-amber-300 font-bold">${UI.escapeHtml(q)}</span>&quot; not found in local compendium.
              </div>
              <p class="text-[10px] text-slate-400 max-w-md mx-auto leading-relaxed">
                Scan official D&D 3.5e RAW sourcebooks (PHB, Complete series, Tome of Battle, DMG, etc.) to automatically fetch this class and save it to Master DB.
              </p>
              <div class="pt-1 flex items-center justify-center gap-2">
                <button type="button" data-action="progression:fetch-class-ai" data-class-name="${String(q || '').replace(/"/g, '&quot;')}" id="btn-fetch-class-ai" class="bg-gradient-to-r from-purple-600 via-indigo-600 to-purple-600 hover:from-purple-500 hover:to-indigo-500 text-white font-bold text-xs px-4 py-2 rounded-xl shadow-lg flex items-center gap-1.5 transition active:scale-95 cursor-pointer border border-purple-400/40">
                  <span>🔮</span>
                  <span>Fetch "${safeQuery}" with Rule Master</span>
                </button>
              </div>
            </div>
          `;
        } else {
          resultsContainer.innerHTML = `
            <div class="p-4 text-center text-slate-500 bg-slate-950/60 rounded-xl border border-slate-800">
              🔍 No classes matched your search. You can create a custom base or prestige class using the <strong>"Add Custom Class"</strong> button above.
            </div>
          `;
        }
        return;
      }

      let lastPriority = null;
      let htmlOutput = '';
      const visibleMatched = matched.slice(0, _classSearchRenderLimit);

      visibleMatched.forEach(item => {
        const cName = item.name;
        const def = item.def;
        const isSelected = (cName.toLowerCase() === selectedClass.toLowerCase());
        const isPrestige = item.isPrestige;
        const isCustom = item.isCustom;
        const isProgExpanded = _expandedClassProgressions.has(cName);
        const prereqResult = item.prereqResult;
        const levelCap = getPickerClassLevelCap(cName, def);
        const selectAction = levelCap.atCap ? '' : `data-action="progression:select-class-search" data-class-name="${String(cName || '').replace(/"/g, '&quot;')}"`;

        // Group Header Divider
        if (item.priority !== lastPriority) {
          lastPriority = item.priority;
          let headerTitle = '';
          if (item.priority === 1) {
            const count = matched.filter(m => m.priority === 1).length;
            headerTitle = `
              <div class="flex items-center justify-between py-1.5 px-2 text-[11px] font-bold text-slate-300 border-b border-purple-500/30 sticky top-0 bg-slate-950/95 z-10 backdrop-blur-sm shadow-sm rounded-lg mb-1">
                <span class="flex items-center gap-1.5 text-purple-300">
                  <span>🛡️</span>
                  <span>Base Classes</span>
                </span>
                <span class="text-[10px] font-mono px-1.5 rounded bg-purple-950/80 text-purple-300 border border-purple-700/50">${count} Classes</span>
              </div>
            `;
          } else if (item.priority === 2) {
            const count = matched.filter(m => m.priority === 2).length;
            headerTitle = `
              <div class="flex items-center justify-between py-1.5 px-2 text-[11px] font-bold text-emerald-300 border-b border-emerald-600/40 sticky top-0 bg-slate-950/95 z-10 backdrop-blur-sm shadow-sm rounded-lg mt-2.5 mb-1">
                <span class="flex items-center gap-1.5 text-emerald-300">
                  <span>👑</span>
                  <span>Qualified Prestige Classes (Prerequisites Met)</span>
                </span>
                <span class="text-[10px] font-mono px-1.5 rounded bg-emerald-950/80 text-emerald-300 border border-emerald-600/60">${count} Classes</span>
              </div>
            `;
          } else if (item.priority === 3) {
            const count = matched.filter(m => m.priority === 3).length;
            headerTitle = `
              <div class="flex items-center justify-between py-1.5 px-2 text-[11px] font-bold text-amber-400 border-b border-amber-600/40 sticky top-0 bg-slate-950/95 z-10 backdrop-blur-sm shadow-sm rounded-lg mt-2.5 mb-1">
                <span class="flex items-center gap-1.5 text-amber-400">
                  <span>🔒</span>
                  <span>Other Prestige Classes (Prerequisites Not Met)</span>
                </span>
                <span class="text-[10px] font-mono px-1.5 rounded bg-amber-950/80 text-amber-300 border border-amber-700/60">${count} Classes</span>
              </div>
            `;
          }
          htmlOutput += headerTitle;
        }

        const typeBadge = isPrestige
          ? '<span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-950/80 text-amber-300 border border-amber-600/50">👑 Prestige Class</span>'
          : (isCustom 
              ? '<span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-indigo-950/80 text-indigo-300 border border-indigo-600/50">⚙️ Custom</span>'
              : '<span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-950/80 text-emerald-300 border border-emerald-600/50">🛡️ Base Class</span>');

        const babText = def.bab === 1.0 ? 'Full BAB (+1.0)' : (def.bab === 0.75 ? '3/4 BAB (+0.75)' : '1/2 BAB (+0.5)');
        const goodSaves = [];
        if (def.fort === 'good') goodSaves.push('Fort');
        if (def.ref === 'good') goodSaves.push('Ref');
        if (def.will === 'good') goodSaves.push('Will');
        const savesText = goodSaves.length === 3 ? 'All Good Saves' : (goodSaves.length > 0 ? `Good: ${goodSaves.join('/')}` : 'Poor Saves');


        let prereqHtml = '';
        if (prereqResult.hasPrereqs) {
          const prereqPills = prereqResult.checks.map(c => `
            <span class="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded bg-slate-900 border ${c.met ? 'border-emerald-600/40 text-emerald-300' : 'border-amber-600/40 text-amber-300'}">
              <span>${c.met ? '✅' : '⚠️'}</span>
              <span>${UI.escapeHtml(c.text)}</span>
              ${c.info ? `<span class="text-[10px] text-slate-400 font-mono">${UI.escapeHtml(c.info)}</span>` : ''}
            </span>
          `).join('');

          prereqHtml = `
            <div class="mt-1 pt-1 border-t border-slate-800/80 space-y-1">
              <div class="flex items-center justify-between text-[10px]">
                <span class="font-bold text-slate-400">Prerequisites:</span>
                <span class="${prereqResult.allMet ? 'text-emerald-400 font-bold' : 'text-amber-400 font-semibold'} text-[10px]">
                  ${prereqResult.allMet ? '✅ Qualified' : '⚠️ Prereqs Missing'}
                </span>
              </div>
              <div class="flex flex-wrap gap-1">
                ${prereqPills}
              </div>
            </div>
          `;
        }

        const cleanDesc = (def.description || def.shortDescription || '').replace(/<img[^>]*>/gi, '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

        htmlOutput += `
          <div ${selectAction} class="bg-slate-950/70 hover:bg-slate-900/90 border ${isSelected ? 'border-emerald-500 ring-1 ring-emerald-500/50 bg-emerald-950/20' : 'border-slate-800 hover:border-slate-700'} rounded-lg p-2.5 transition space-y-1.5 cursor-pointer group">
            <div class="flex flex-wrap items-center justify-between gap-1.5">
              <div class="flex items-center gap-2">
                <span class="text-base">${isPrestige ? '👑' : (isCustom ? '⚙️' : '🛡️')}</span>
                <div>
                  <div class="flex items-center gap-1.5 flex-wrap">
                    <span class="font-bold text-white text-xs group-hover:text-emerald-300 transition">${cName}</span>
                    ${typeBadge}
                    ${def.source ? `<span class="text-[10px] text-slate-400 bg-slate-900 px-1.5 rounded border border-slate-800 font-mono">${UI.escapeHtml(def.source)}</span>` : ''}
                  </div>
                  ${def.role ? `<div class="text-[10px] text-indigo-300">${def.role}</div>` : ''}
                </div>
              </div>

              <div class="flex items-center gap-1.5 flex-wrap" data-action="progression:noop-stop">
                ${isCustom ? `
                  <button type="button" data-action="progression:open-custom-class-modal" data-class-name="${String(cName || '').replace(/"/g, '&quot;')}" data-edit="true" class="px-2 py-1 rounded-lg bg-amber-950/80 hover:bg-amber-900 border border-amber-500/50 text-amber-200 hover:text-white font-bold text-[10px] shadow flex items-center gap-1 transition active:scale-95 cursor-pointer" title="Edit ${cName} template & level features">
                    <span>✏️</span>
                    <span>Edit</span>
                  </button>
                  <button type="button" data-action="progression:delete-custom-class" data-class-name="${String(cName || '').replace(/"/g, '&quot;')}" class="px-2 py-1 rounded-lg bg-rose-950/80 hover:bg-rose-900 border border-rose-500/50 text-rose-200 hover:text-white font-bold text-[10px] shadow flex items-center gap-1 transition active:scale-95 cursor-pointer" title="Delete custom class ${cName}">
                    <span>🗑️</span>
                  </button>
                ` : `
                  <button type="button" data-action="progression:open-custom-class-modal" data-class-name="${String(cName || '').replace(/"/g, '&quot;')}" data-edit="false" class="px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-emerald-500/40 text-emerald-300 hover:text-white font-bold text-[10px] shadow flex items-center gap-1 transition active:scale-95 cursor-pointer" title="Clone ${cName} as a template and customize its level features / bonus feats">
                    <span>📋</span>
                    <span>Clone / Variant</span>
                  </button>
                `}
                <button type="button" data-action="progression:toggle-class-prog" data-class-name="${String(cName || '').replace(/"/g, '&quot;')}" class="px-2.5 py-1 rounded-lg ${isProgExpanded ? 'bg-indigo-900 border-indigo-400 text-white ring-1 ring-indigo-400/50' : 'bg-indigo-950/80 hover:bg-indigo-900 border border-indigo-500/50 text-indigo-200 hover:text-white'} font-bold text-[11px] shadow flex items-center gap-1 transition active:scale-95 cursor-pointer" title="Show / hide ${cName} level progression table">
                  <span>📜</span>
                  <span>${isProgExpanded ? 'Hide Progression' : 'Show Progression'}</span>
                </button>
                ${isSelected ? `
                  <span class="text-[11px] font-bold text-emerald-400 bg-emerald-950/90 border border-emerald-600/70 px-2.5 py-1 rounded-lg flex items-center gap-1 shadow-sm select-none">
                    <span>✓</span>
                    <span>Selected Class</span>
                  </span>
                ` : levelCap.atCap ? `
                  <span class="text-[11px] font-bold text-rose-200 bg-rose-950/80 border border-rose-500/50 px-2.5 py-1 rounded-lg flex items-center gap-1 shadow-sm select-none" title="${UI.escapeAttr(cName)} has a maximum of ${levelCap.maxLevel} class levels">
                    <span>🔒</span>
                    <span>Max Level (${levelCap.taken}/${levelCap.maxLevel})</span>
                  </span>
                ` : `
                  <button type="button" data-action="progression:select-class-search" data-class-name="${String(cName || '').replace(/"/g, '&quot;')}" class="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] shadow flex items-center gap-1 transition active:scale-95 cursor-pointer">
                    <span>🎯</span>
                    <span>Select Class</span>
                  </button>
                `}
              </div>
            </div>

            <!-- Stats Bar -->
            <div class="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-300 pt-0.5 font-mono">
              <span class="px-1.5 rounded bg-slate-900 border border-slate-800 text-amber-300 font-bold">d${def.hd} HD</span>
              <span class="px-1.5 rounded bg-slate-900 border border-slate-800 text-sky-300">${babText}</span>
              <span class="px-1.5 rounded bg-slate-900 border border-slate-800 text-emerald-300">${savesText}</span>
              <span class="px-1.5 rounded bg-slate-900 border border-slate-800 text-purple-300">${def.skills || 2}+INT Skills</span>
            </div>

            ${cleanDesc ? `<p class="text-[10px] text-slate-400 leading-relaxed">${cleanDesc.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</p>` : ''}
            ${prereqHtml}
            ${isProgExpanded ? `<div data-action="progression:noop-stop">${generateClassProgressionHtml(cName, def)}</div>` : ''}
          </div>
        `;
      });

      if (matched.length > visibleMatched.length) {
        const remainingCount = matched.length - visibleMatched.length;
        htmlOutput += `
          <div class="pt-1.5 text-center">
            <button type="button" data-action="progression:load-more-classes" class="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-amber-300 border border-amber-500/40 text-[11px] font-bold cursor-pointer transition">
              Show More Classes (${remainingCount} remaining)
            </button>
          </div>
        `;
      }

      if (q) {
        const safeQuery = UI.escapeHtml(q);
        htmlOutput += `
          <div class="mt-2 p-2.5 rounded-xl bg-slate-950/90 border border-purple-500/30 flex flex-wrap items-center justify-between gap-2">
            <div class="text-[10px] text-slate-300">
              <span>🔮 Looking for another splatbook / variant class matching <b class="text-amber-300">"${UI.escapeHtml(q)}"</b>?</span>
            </div>
            <div class="flex items-center gap-1.5">
              <button type="button" data-action="progression:open-custom-class-modal" class="bg-slate-900 hover:bg-slate-800 text-emerald-300 border border-emerald-500/40 font-bold text-[10px] px-2.5 py-1 rounded-lg flex items-center gap-1 transition cursor-pointer">
                <span>📋</span>
                <span>Clone / Edit Class Template</span>
              </button>
              <button type="button" data-action="progression:fetch-class-ai" data-class-name="${String(q || '').replace(/"/g, '&quot;')}" class="bg-purple-700 hover:bg-purple-600 text-white font-bold text-[10px] px-2.5 py-1 rounded-lg flex items-center gap-1 transition cursor-pointer border border-purple-400/40">
                <span>✨</span>
                <span>Craft "${safeQuery}" with Rule Master</span>
              </button>
            </div>
          </div>
        `;
      }

      resultsContainer.innerHTML = htmlOutput;
      resultsContainer.scrollTop = prevScroll;
    }

    function onClassSearchEnterKey() {
      const q = (document.getElementById('lvlup-class-search-input')?.value || '').trim();
      if (!q) return;

      const allDefs = getAvailableClassDefs();
      const directMatch = Object.keys(allDefs).find(c => c.toLowerCase() === q.toLowerCase());
      if (directMatch) {
        selectClassFromSearch(directMatch);
        return;
      }

      const resultsContainer = document.getElementById('lvlup-class-search-results');
      const firstSelectBtn = resultsContainer?.querySelector('button[onclick*="selectClassFromSearch"]') || resultsContainer?.querySelector('[onclick*="selectClassFromSearch"]');
      if (firstSelectBtn) {
        firstSelectBtn.click();
      } else {
        fetchClassFromRuleMasterAi(q);
      }
    }

    async function fetchClassFromRuleMasterAi(className) {
      const q = (className || document.getElementById('lvlup-class-search-input')?.value || '').trim();
      if (!q) return;

      const apiKey = typeof RuleMaster !== 'undefined' ? RuleMaster.getApiKey() : (localStorage.getItem('gemini_api_key') || '');
      if (!apiKey) {
        showToast('🔮 Please save a valid Google Gemini API key in Settings (⚙️) to search classes with Rule Master.', 'error', { wrap: true });
        if (typeof openSettingsModal === 'function') openSettingsModal();
        return;
      }

      const statusBox = document.getElementById('lvlup-class-ai-status');
      const statusText = document.getElementById('lvlup-class-ai-status-text');
      const fetchBtn = document.getElementById('btn-fetch-class-ai');

      if (statusBox) statusBox.classList.remove('hidden');
      if (statusText) statusText.textContent = `Scanning D&D 3.5e Sourcebooks & Variants: "${q}"...`;
      if (fetchBtn) {
        fetchBtn.disabled = true;
        fetchBtn.classList.add('opacity-50', 'cursor-not-allowed');
      }

      const systemPrompt = `You are Rule Master, the supreme D&D 3.5e RAW (Rules As Written) & Variant Class encyclopedia and character building engine.
D&D 3.5E RAW + UNEARTHED ARCANA VARIANTS + SPLATBOOKS + ACFs:
1. BROAD D&D 3.5E SOURCES (CORE + SPLATBOOKS + UNEARTHED ARCANA + DRAGON MAGAZINE):
   You must consult official D&D 3.5e sourcebooks, variant rules, and canonical indexes:
   - Official System Reference Document (SRD v3.5 as archived on d20srd.org)
   - Unearthed Arcana (Variant Character Classes p.47-70, such as "Rogue (Adventurer Variant)" / Martial Feat Rogue which trades Sneak Attack at levels 1, 3, 5, 7, 9, 11, 13, 15, 17, 19 for Fighter Bonus Feats; "Fighter (Thug Variant)"; "Cleric (Cloistered Cleric)"; "Wizard (Domain Wizard)"; "Ranger (Urban Ranger)"; "Barbarian (Whirling Frenzy)")
   - Official Wizards of the Coast 3.5e Publications:
     * Player's Handbook (PHB) & Player's Handbook II, Dungeon Master's Guide (DMG)
     * Complete Series (Warrior, Arcane, Divine, Adventurer, Mage, Scoundrel, Champion)
     * Tome of Battle: The Book of Nine Swords, Tome of Magic, Magic of Incarnum
     * Frostburn, Stormwrack, Sandstorm, Libris Mortis, Lords of Madness, Heroes of Horror/Battle, Book of Exalted Deeds, Book of Vile Darkness, Expanded Psionics Handbook, Races of Stone/Destiny/the Wild/the Dragon, Dungeonscape, Cityscape, Dragon Magazine Compendium.
   - Alternate Class Features (ACFs) and Racial Substitution Levels.
2. TYPO & VARIANT QUERY RESOLUTION:
   - Automatically resolve comma-separated or misspelled variant queries (e.g. "rogue, Adventuerer" or "martial rogue" -> "Rogue (Adventurer Variant)").
   - NEVER output placeholder names like "Non-Existent Class", "Unknown Class", or "None". If a class genuinely cannot be identified as a 3.5e class or variant, set "name": "".
3. ZERO 5E / 4E / PATHFINDER:
   - DO NOT USE D&D 4e, D&D 5e, or Pathfinder rules.

STRICT OUTPUT FORMAT:
You MUST output ONLY a single valid JSON object with NO markdown formatting, NO backticks, NO commentary. Use 100% official D&D 3.5e RAW English terminology.
Format:
{
  "name": "Exact Official Class or Variant Name in English (e.g. Rogue (Adventurer Variant))",
  "type": "Prestige Class" or "Base Class",
  "maxLevel": 5 or 10 or 20,
  "source": "Official 3.5e Book Name (e.g. Unearthed Arcana p.58, Complete Scoundrel)",
  "role": "Role summary in English (e.g. Martial Feat Rogue • Trades Sneak Attack for Fighter Bonus Feats)",
  "hd": 4 or 6 or 8 or 10 or 12,
  "bab": 1.0 or 0.75 or 0.5,
  "fort": "good" or "poor",
  "ref": "good" or "poor",
  "will": "good" or "poor",
  "skills": 2 or 4 or 6 or 8,
  "classSkills": ["Climb", "Jump", "Swim"],
  "bonusFeatLevels": [1, 3, 5, 7, 9, 11, 13, 15, 17, 19],
  "description": "Short informative English description explaining what the class or variant specializes in and its playstyle.",
  "prerequisites": [
    { "text": "Official English prerequisite (e.g. Base Attack Bonus +5)", "key": "bab", "min": 5 }
  ],
  "features": {
    "1": [{ "name": "Feature Name (Ex/Su/Sp)", "summary": "Concise mechanical summary in English" }],
    "2": [{ "name": "Feature Name (Ex/Su/Sp)", "summary": "Concise mechanical summary in English" }]
  },
  "effects": []
}
STRICT RULE: Do NOT include standard 6-sided dice emoji (U+1F3B2) anywhere in any field, and NEVER emit legacy "modifiers" or "damageParts" (use Pure Canonical V3 "effects" blocks if passive bonuses apply). Use plain notation like "d10 HD", "1d6", "2d8".`;

      const userPrompt = `Extract the exact official D&D 3.5e RAW class or class variant parameters for: "${q}". (If the query contains typos or variant keywords such as "rogue, Adventuerer" for "Rogue (Adventurer Variant)" from Unearthed Arcana p.58, or "bloodstarm blade" for "Bloodstorm Blade", automatically resolve to the canonical D&D 3.5e class or variant name).
Provide complete maxLevel (5 or 10 for prestige class, 20 for base class/variant), hit die, bab, fort, ref, will, skill points per level, bonusFeatLevels array (levels that grant a selectable bonus feat), prerequisites, description in English, and level-by-level features for every level from 1 up to maxLevel (keys "1", "2", ...).`;

      let modelsToTry = [];
      if (typeof RuleMaster !== 'undefined' && typeof RuleMaster.getAvailableGeminiModels === 'function') {
        try {
          const rawModels = await RuleMaster.getAvailableGeminiModels(apiKey, false, 'QUICK_SEARCH');
          modelsToTry = typeof RuleMaster._expandGeminiCandidates === 'function'
            ? RuleMaster._expandGeminiCandidates(RuleMaster._sanitizeModelList(rawModels))
            : rawModels;
        } catch (e) {
          console.warn('getAvailableGeminiModels failed:', e);
        }
      }
      if (!Array.isArray(modelsToTry) || modelsToTry.length === 0) {
        if (statusBox) statusBox.classList.add('hidden');
        if (fetchBtn) {
          fetchBtn.disabled = false;
          fetchBtn.classList.remove('opacity-50', 'cursor-not-allowed');
        }
        showToast('Could not discover active Gemini models for your API key. Please check your internet connection and API key in Settings.', 'error', { wrap: true });
        return;
      }

      let classData = null;
      let lastErr = null;

      for (const model of modelsToTry) {
        const cleanModel = String(model).replace(/^models\//, '');
        if (statusText) statusText.textContent = `Scanning D&D 3.5e compendiums (${cleanModel}): "${q}"...`;
        try {
          const resp = (typeof RuleMaster !== 'undefined' && typeof RuleMaster._postGeminiV3Json === 'function')
            ? await RuleMaster._postGeminiV3Json(cleanModel, apiKey, userPrompt, {
                temperature: 0.0,
                timeoutMs: 12000,
                useSchema: true,
                schema: RuleMaster.V3_CLASS_JSON_SCHEMA,
                systemInstruction: systemPrompt
              })
            : await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${cleanModel}:generateContent?key=${encodeURIComponent(apiKey)}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  contents: [{ parts: [{ text: userPrompt }] }],
                  systemInstruction: { parts: [{ text: systemPrompt }] },
                  generationConfig: { temperature: 0.0, responseMimeType: 'application/json' }
                })
              });

          if (!resp.ok) {
            const errJson = await resp.json().catch(() => ({}));
            throw new Error(errJson.error?.message || `HTTP ${resp.status}`);
          }

          const resData = await resp.json();
          let rawText = resData.candidates?.[0]?.content?.parts?.[0]?.text;
          if (rawText) {
            rawText = rawText.replace(/```(?:json)?/gi, '').replace(/```/g, '').trim();
            const parsed = JSON.parse(rawText);
            const candName = String(parsed?.name || '').trim();
            if (candName && !/^(null|none|unknown|non-existent|nonexistent|invalid|n\/a)/i.test(candName)) {
              classData = parsed;
              break;
            }
          }
        } catch (err) {
          console.warn(`Model ${model} fetch failed for class "${q}":`, err.message);
          lastErr = err;
        }
      }

      if (statusBox) statusBox.classList.add('hidden');
      if (fetchBtn) {
        fetchBtn.disabled = false;
        fetchBtn.classList.remove('opacity-50', 'cursor-not-allowed');
      }

      if (!classData || !classData.name || /^(null|none|unknown|non-existent|nonexistent|invalid|n\/a)/i.test(String(classData.name).trim())) {
        showToast(`⚠️ Rule Master could not find class "${q}" in official D&D 3.5e sourcebooks.${lastErr ? ' ' + lastErr.message : ''} Tip: Clone an existing class template using "+ Add Custom Class".`, 'error', { wrap: true });
        return;
      }

      // Sanitize fields
      const cleanName = String(classData.name).trim();
      const validHd = [4, 6, 8, 10, 12].includes(Number(classData.hd)) ? Number(classData.hd) : 8;
      const validBab = [1.0, 0.75, 0.5].includes(Number(classData.bab)) ? Number(classData.bab) : (classData.bab >= 1 ? 1.0 : (classData.bab >= 0.7 ? 0.75 : 0.5));
      const validFort = classData.fort === 'good' ? 'good' : 'poor';
      const validRef = classData.ref === 'good' ? 'good' : 'poor';
      const validWill = classData.will === 'good' ? 'good' : 'poor';
      const validSkills = Number(classData.skills) || 2;
      const classType = (classData.type || '').toLowerCase().includes('base') ? 'Base Class' : 'Prestige Class';
      const validMaxLevel = Number(classData.maxLevel) || (classType === 'Prestige Class' ? 10 : 20);
      const classSlug = cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || String(Date.now());
      const descText = classData.description || `${cleanName} (${classData.source || 'D&D 3.5e'})`;
      const babCanon = validBab >= 1 ? 'full' : (validBab >= 0.7 ? '3/4' : '1/2');
      const goodSaves = [
        validFort === 'good' ? 'fort' : '',
        validRef === 'good' ? 'ref' : '',
        validWill === 'good' ? 'will' : ''
      ].filter(Boolean);
      const classSkillsArr = Array.isArray(classData.classSkills) ? classData.classSkills : [];
      const progressionObj = {
        mode: classType === 'Prestige Class' ? 'prestige' : 'base',
        maxLevel: validMaxLevel,
        hitDie: `d${validHd}`,
        bab: babCanon,
        goodSaves,
        skillPointsPerLevel: validSkills,
        classSkills: classSkillsArr
      };

      const rawEntry = {
        schemaVersion: 3,
        blueprint: 'class',
        id: 'cls-' + classSlug,
        name: cleanName,
        type: classType,
        maxLevel: validMaxLevel,
        category: 'Class',
        slot: 'None',
        source: classData.source || 'Official D&D 3.5e',
        role: classData.role || '',
        hitDie: `d${validHd}`,
        hd: validHd,
        bab: validBab,
        fort: validFort,
        ref: validRef,
        will: validWill,
        skillPoints: validSkills,
        skills: validSkills,
        classSkills: classSkillsArr,
        progression: progressionObj,
        benefit: descText,
        description: descText,
        text: descText,
        prerequisites: Array.isArray(classData.prerequisites) ? classData.prerequisites : [],
        features: (classData.features && typeof classData.features === 'object') ? classData.features : {},
        bonusFeatLevels: Array.isArray(classData.bonusFeatLevels) ? classData.bonusFeatLevels : [],
        effects: Array.isArray(classData.effects) ? classData.effects : [],
        powers: [],
        choices: [],
        modes: [],
        isCustom: true
      };
      const newEntry = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.sanitizeV3Entry === 'function')
        ? Object.assign(RuleEngine.sanitizeV3Entry(rawEntry, { defaultBlueprint: 'class' }), {
            type: classType,
            maxLevel: validMaxLevel,
            hd: validHd,
            bab: validBab,
            fort: validFort,
            ref: validRef,
            will: validWill,
            skills: validSkills,
            prerequisites: rawEntry.prerequisites,
            features: rawEntry.features,
            bonusFeatLevels: rawEntry.bonusFeatLevels,
            isCustom: true
          })
        : rawEntry;

      // 1. Add to masterDb
      if (Array.isArray(masterDb)) {
        const existingIdx = masterDb.findIndex(m => m && m.name && m.name.toLowerCase() === cleanName.toLowerCase());
        if (existingIdx !== -1) {
          masterDb[existingIdx] = Object.assign(masterDb[existingIdx], newEntry);
        } else {
          masterDb.push(newEntry);
        }
      }

      // 2. Add to character.customClasses
      if (!Array.isArray(character.customClasses)) character.customClasses = [];
      const customIdx = character.customClasses.findIndex(c => c && c.name && c.name.toLowerCase() === cleanName.toLowerCase());
      if (customIdx !== -1) {
        character.customClasses[customIdx] = newEntry;
      } else {
        character.customClasses.push(newEntry);
      }

      // 3. Sync to RuleEngine, cache to storage, populate select and select class
      syncCustomClassesToRuleEngine();
      saveStateToStorage(true);

      populateLevelUpClassSelect(cleanName);
      selectClassFromSearch(cleanName);

      // 4. Automatically expand progression table for newly found class
      _expandedClassProgressions.add(cleanName);

      // 5. Update search input to match clean name and re-filter
      const searchInput = document.getElementById('lvlup-class-search-input');
      if (searchInput) searchInput.value = cleanName;
      filterLevelUpClassSearch();

      if (typeof showToast === 'function') {
        showToast(`✨ Rule Master: Fetched "${cleanName}" and its progression table!`, 'success');
      }
    }

    function selectClassFromSearch(className) {
      const select = document.getElementById('lvlup-class-select');
      if (!select) return;
      const pickCap = getPickerClassLevelCap(className, getAvailableClassDefs()[className]);
      if (pickCap.atCap) {
        warnClassAtMaxLevel(className, pickCap);
        return;
      }

      let found = false;
      for (let i = 0; i < select.options.length; i++) {
        if (select.options[i].value.toLowerCase() === className.toLowerCase()) {
          select.selectedIndex = i;
          found = true;
          break;
        }
      }

      if (!found) {
        const opt = document.createElement('option');
        opt.value = className;
        opt.textContent = className;
        opt.selected = true;
        select.appendChild(opt);
      }

      // Update level-up stats and class preview
      onLevelUpClassChange();

      // Refresh search results to show selected state
      filterLevelUpClassSearch();

      // Highlight preview card
      const preview = document.getElementById('lvlup-class-preview-card');
      if (preview) {
        preview.classList.add('ring-2', 'ring-emerald-400');
        setTimeout(() => preview.classList.remove('ring-2', 'ring-emerald-400'), 1500);
        preview.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }

      if (typeof showToast === 'function') {
        showToast(`🎯 Class Selected: ${className}. Level parameters updated.`, 'success');
      }
    }

    let currentPendingPlannedLevel = null;

    function showPlannedLevelChoiceModal(lvlObj) {
      currentPendingPlannedLevel = lvlObj;
      const modal = document.getElementById('planned-level-choice-modal');
      const infoBox = document.getElementById('planned-level-choice-info');
      if (!modal) return;

      if (infoBox && lvlObj) {
        const featsText = (lvlObj.feats && lvlObj.feats.length > 0) 
          ? lvlObj.feats.map(f => typeof f === 'string' ? f : f.name).join(', ')
          : 'Unspecified';

        const statText = getLevelStatIncrease(lvlObj) ? `+1 ${getLevelStatIncrease(lvlObj).toUpperCase()}` : 'None';

        infoBox.innerHTML = `
          <div class="flex items-center justify-between border-b border-slate-800 pb-2">
            <div>
              <span class="font-extrabold text-amber-400 text-sm">Level ${lvlObj.level} • ${UI.escapeHtml(lvlObj.className)}</span>
              <div class="text-[10px] text-slate-400 mt-0.5">Your next planned character level</div>
            </div>
            <span class="badge bg-amber-950/80 text-amber-300 border border-amber-600/70 text-[10px] px-2 py-0.5 font-bold">📋 Planned Level</span>
          </div>
          <div class="grid grid-cols-2 gap-2 text-[11px] pt-1.5 text-slate-300 font-mono">
            <div><span class="text-slate-400 font-sans">Hit Points (HP):</span> <b class="text-emerald-400">+${lvlObj.hpGain}</b> (${lvlObj.hd || 'd8'})</div>
            <div><span class="text-slate-400 font-sans">BAB Gain:</span> <b class="text-sky-400">+${lvlObj.bab}</b></div>
            <div><span class="text-slate-400 font-sans">Saves:</span> F+${lvlObj.fort} R+${lvlObj.ref} W+${lvlObj.will}</div>
            <div><span class="text-slate-400 font-sans">Ability Score:</span> <b class="text-amber-300">${statText}</b></div>
          </div>
          <div class="mt-2 text-[11px] bg-slate-900/90 p-2 rounded-lg border border-slate-800 text-purple-200">
            <span class="font-bold text-purple-300">Feats / Features:</span> ${featsText}
          </div>
        `;
      }

      modal.classList.remove('hidden');
    }

    function closePlannedLevelChoiceModal() {
      const modal = document.getElementById('planned-level-choice-modal');
      if (modal) modal.classList.add('hidden');
      currentPendingPlannedLevel = null;
    }

    function confirmActivatePlannedLevel() {
      const prog = character.levelProgression || [];
      const firstInactive = currentPendingPlannedLevel || prog.find(p => p.active === false);
      if (!firstInactive) {
        closePlannedLevelChoiceModal();
        return;
      }

      const idx = prog.indexOf(firstInactive);
      closePlannedLevelChoiceModal();
      if (idx === -1) return;

      const hadPendingHp = Boolean(firstInactive.hpPending || Number(firstInactive.hpGain) <= 0);
      toggleLevelActive(idx);

      const curProg = character.levelProgression || prog;
      if (!hadPendingHp && curProg[idx] && curProg[idx].active !== false && typeof showDiceTopToast === 'function') {
        showDiceTopToast({
          icon: '⭐',
          title: 'Level Up Applied',
          breakdown: `Level ${firstInactive.level} (${firstInactive.className}) is now active.`
        });
      }
    }

    function openLevelUpModalForPlanningOnly() {
      closePlannedLevelChoiceModal();
      openLevelUpModal(true);
    }

    // Race / template gains that unlock automatically at the new character level (no feat slot is spent).
    function renderLevelUpRacialGains(anchorEl, nextLvl) {
      const prev = document.getElementById('lvlup-racial-gains');
      if (prev) prev.remove();
      if (!anchorEl || !anchorEl.parentElement || typeof RuleEngine === 'undefined' || typeof RuleEngine.getRaceTemplateLevelGains !== 'function') return;
      const gains = RuleEngine.getRaceTemplateLevelGains(character).filter(g => g.level === nextLvl);
      if (!gains.length) return;
      const box = document.createElement('div');
      box.id = 'lvlup-racial-gains';
      box.className = 'mt-2 rounded-lg border border-emerald-500/40 bg-emerald-950/30 p-2 space-y-1';
      box.innerHTML = `<div class="text-[10px] font-bold uppercase tracking-wide text-emerald-300">🧬 Racial / Template Gains at Level ${nextLvl} (automatic)</div>` +
        gains.map(g => `<div class="text-xs text-slate-200"><span class="text-emerald-300">${g.kind === 'power' ? '⚡' : '✨'}</span> <b>${UI.escapeHtml(g.source)}</b> — ${UI.escapeHtml(g.name)}${g.summary ? ` <span class="text-slate-400">(${UI.escapeHtml(g.summary)})</span>` : ''}</div>`).join('');
      anchorEl.insertAdjacentElement('afterend', box);
    }

    function openLevelUpModal(forPlanningOnly = false, opts = null) {
      if (!(opts && opts.forceLegacy) && window.CalmModals && typeof window.CalmModals.isCalmActive === 'function' && window.CalmModals.isCalmActive() && typeof window.CalmModals.openLevelUpModal === 'function') {
        window.CalmModals.openLevelUpModal({ mode: 'add', plan: Boolean(forPlanningOnly) });
        return;
      }
      if (typeof window.ensureModalsMounted === 'function') window.ensureModalsMounted();
      const modal = document.getElementById('level-up-modal');
      if (!modal || !character) return;

      const prog = character.levelProgression || [];

      // Check if there is an inactive/planned level waiting to be activated
      const firstInactive = prog.find(p => p.active === false);
      if (firstInactive && !forPlanningOnly) {
        showPlannedLevelChoiceModal(firstInactive);
        return;
      }

      const nextLvl = prog.length + 1;
      const badge = document.getElementById('lvlup-target-badge');
      if (badge) {
        if (forPlanningOnly || firstInactive) {
          badge.textContent = `Level ${nextLvl} (Planned)`;
          badge.className = 'badge bg-purple-950 text-purple-300 border border-purple-600 text-xs font-bold';
        } else {
          badge.textContent = `Level ${nextLvl}`;
          badge.className = 'badge bg-emerald-950 text-emerald-300 border border-emerald-600 text-xs font-bold';
        }
      }

      // Default class to last taken class
      const defaultClass = (character.classes?.split(' ')[0]) || (character.levelProgression?.[0]?.className) || 'Fighter';
      const lastClass = prog.length > 0 ? prog[prog.length - 1].className : defaultClass;
      populateLevelUpClassSelect(lastClass);
      onLevelUpClassChange();
      if (typeof initLevelUpClassSearch === 'function') {
        initLevelUpClassSearch();
      }

      // Check feat qualification based on featMode
      const featMode = character.settings?.featMode || 'Standard 3.5e (1, 3, 6, 9, 12, 15, 18)';
      const qualifies = isLevelQualifiesForFeat(nextLvl, featMode);
      const featBadge = document.getElementById('lvlup-feat-status-badge');
      const featHint = document.getElementById('lvlup-feat-hint');

      if (qualifies) {
        if (featBadge) {
          featBadge.textContent = `🎖️ Feat Gained (Level ${nextLvl})`;
          featBadge.className = 'badge bg-emerald-950 text-emerald-300 border border-emerald-600 text-[10px] font-bold';
        }
        if (featHint) featHint.textContent = `You gain a new character feat at this level per the ${featMode} progression rule.`;
      } else {
        if (featBadge) {
          featBadge.textContent = 'Optional Feat / Homebrew';
          featBadge.className = 'badge bg-slate-800 text-slate-300 border border-slate-700 text-[10px] font-bold';
        }
        if (featHint) featHint.textContent = 'Not a standard feat level. You may still add a class bonus feat or Homebrew.';
      }

      renderLevelUpRacialGains(featHint, nextLvl);

      // Initialize levelUpModalFeatSlots
      levelUpModalFeatSlots = [];
      activeLevelUpFeatSearchSlot = null;
      levelUpFeatSearchFilters = {};
      levelUpFeatSearchQueries = {};
      const isHuman = _raceFeatBonus1(character);
      if (nextLvl === 1) {
        levelUpModalFeatSlots.push({
          title: 'Standard Feat (Level 1)',
          category: 'Regular Feat',
          name: '',
          benefit: ''
        });
        if (isHuman) {
          levelUpModalFeatSlots.push({
            title: 'Racial Bonus Feat (Human Bonus Feat)',
            category: 'Racial Trait',
            name: '',
            benefit: ''
          });
        }
      } else if (qualifies) {
        levelUpModalFeatSlots.push({
          title: `Standard Feat (Level ${nextLvl})`,
          category: 'Regular Feat',
          name: '',
          benefit: ''
        });
      }

      // Ability score increase highlight at levels 4, 8, 12, 16, 20
      const statHint = document.getElementById('lvlup-stat-hint-badge');
      const statSelect = document.getElementById('lvlup-stat-select');
      if (statSelect) statSelect.value = '';
      if (statHint) {
        if (nextLvl % 4 === 0) {
          statHint.textContent = `🌟 Level ${nextLvl}: +1 Ability Score Increase Available!`;
          statHint.className = 'badge bg-amber-950 text-amber-300 border border-amber-500 animate-pulse';
        } else {
          statHint.textContent = 'Every 4 levels (4, 8, 12, 16, 20, 24…)';
          statHint.className = 'badge bg-slate-800 text-slate-400 border border-slate-700';
        }
      }

      // Configure Spellcaster Progression step & contextual visibility
      const ignoreAsfChk = document.getElementById('lvlup-ignore-asf');
      if (ignoreAsfChk) {
        ignoreAsfChk.checked = character.settings?.ignoreAsf !== false;
      }
      if (typeof updateLevelUpCasterProgVisibility === 'function') {
        const effectiveSelectedClass = document.getElementById('lvlup-class-select')?.value || lastClass;
        updateLevelUpCasterProgVisibility(effectiveSelectedClass);
      }

      const activeChk = document.getElementById('lvlup-is-active');
      const submitBtn = document.getElementById('lvlup-submit-btn');

      if (forPlanningOnly || firstInactive) {
        if (activeChk) {
          activeChk.checked = false;
          activeChk.disabled = true;
          if (activeChk.parentElement) {
            activeChk.parentElement.title = "Previous planned levels must be activated before this level can be made active.";
          }
        }
        if (submitBtn) {
          submitBtn.innerHTML = '<span>📝</span><span>Save Planned Level</span>';
        }
      } else {
        if (activeChk) {
          activeChk.checked = true;
          activeChk.disabled = false;
          if (activeChk.parentElement) {
            activeChk.parentElement.title = "Apply this level to character stats immediately or save it as a planned level.";
          }
        }
        if (submitBtn) {
          submitBtn.innerHTML = '<span>✅</span><span>Complete Level Up & Save</span>';
        }
      }

      onLevelUpClassChange();

      if (levelUpModalFeatSlots.length === 0) {
        addLevelUpFeatSlot({ title: 'Optional Feat / Boon', category: 'Regular Feat' });
      } else {
        renderLevelUpFeatSlots();
      }

      modal.classList.remove('hidden');
    }

    function closeLevelUpModal() {
      const modal = document.getElementById('level-up-modal');
      if (modal) modal.classList.add('hidden');
    }

    function confirmLevelUp() {
      if (!Array.isArray(character.levelProgression)) character.levelProgression = [];
      const prog = character.levelProgression;
      const nextLvl = prog.length + 1;

      const defaultClass = (character.classes?.split(' ')[0]) || (character.levelProgression?.[0]?.className) || 'Fighter';
      const className = document.getElementById('lvlup-class-select')?.value || defaultClass;
      const confirmCap = getPickerClassLevelCap(className, getAvailableClassDefs()[className]);
      if (confirmCap.atCap) {
        warnClassAtMaxLevel(className, confirmCap);
        return;
      }
      const hd = document.getElementById('lvlup-hd-input')?.value || 'd8';
      const hpGain = Math.max(1, parseInt(document.getElementById('lvlup-hp-gain-input')?.value) || 1);
      const bab = parseInt(document.getElementById('lvlup-bab-input')?.value) || 0;
      const fort = parseInt(document.getElementById('lvlup-fort-input')?.value) || 0;
      const ref = parseInt(document.getElementById('lvlup-ref-input')?.value) || 0;
      const will = parseInt(document.getElementById('lvlup-will-input')?.value) || 0;
      const skillPts = parseInt(document.getElementById('lvlup-skill-input')?.value) || 4;
      const statChoice = document.getElementById('lvlup-stat-select')?.value || '';
      let isActive = document.getElementById('lvlup-is-active')?.checked !== false;

      // Sequential progression rule: Cannot activate a level if any previous level is inactive
      const hasInactiveBefore = prog.some(p => p.active === false);
      if (isActive && hasInactiveBefore) {
        showToast('Sequential Progression Rule: Earlier planned levels are still inactive.\nLevels cannot be skipped; this level will be saved as a planned level.', 'info', { wrap: true });
        isActive = false;
      }

      const casterProg = document.getElementById('lvlup-caster-prog')?.value || 'none';
      const ignoreAsfChecked = document.getElementById('lvlup-ignore-asf')?.checked || false;

      const rowFeats = [];
      let flawDetected = false;

      // 1. Permanent +1 Ability Score
      if (statChoice && character.baseAbilities && character.baseAbilities[statChoice] !== undefined && isActive) {
        character.baseAbilities[statChoice] = Number(character.baseAbilities[statChoice]) + 1;
        rowFeats.push(`+1 Stat: ${statChoice.toUpperCase()}`);
      }

      // 2. Process all Feat Slots
      levelUpModalFeatSlots.forEach(slot => {
        const fName = (slot.name || '').trim();
        if (!fName) return;

        let prefix = '';
        if (slot.category === 'Homebrew') prefix = '🌟 [Homebrew] ';
        else if (slot.category === 'Class Bonus Feat') prefix = '⚔️ [Bonus] ';
        else if (slot.category === 'Flaw') { prefix = '⚠️ [Flaw] '; flawDetected = true; }
        else if (slot.category === 'Flaw Bonus Feat') prefix = '🎖️ [Flaw Bonus] ';
        else if (slot.category === 'Racial Trait') prefix = '🧬 [Racial] ';
        else if (slot.category === 'Special Ability') prefix = '✨ [Special] ';
        else prefix = '🎖️ [Feat] ';

        rowFeats.push(`${prefix}${fName}`);

        if (isActive) {
          if (slot.category === 'Homebrew') {
            if (!Array.isArray(character.feats)) character.feats = [];
            character.feats.push({
              name: fName,
              source: 'Campaign Boon',
              category: 'DM Grant',
              benefit: slot.benefit || 'Special ability granted via Homebrew.'
            });
          } else if (slot.category === 'Special Ability') {
            if (!Array.isArray(character.specialAbilities)) character.specialAbilities = [];
            character.specialAbilities.push({
              name: fName,
              source: `${className} Level ${nextLvl}`,
              category: 'Special Ability',
              benefit: slot.benefit || 'Class feature gained via level progression.'
            });
          } else {
            const catalog = getCombinedFeatCatalog(true);
            const strippedSlotBase = fName.replace(/\(.*?\)/g, '').trim();
            const baseCatalogHit = catalog.find(c => c.name.toLowerCase() === fName.toLowerCase())
              || catalog.find(c => c.name.toLowerCase() === strippedSlotBase.toLowerCase())
              || findTraitOptionByName(fName)
              || findTraitOptionByName(strippedSlotBase);
            const slotChosen = slot.chosenOption || slot.choice || '';
            const found = baseCatalogHit
              ? { ...baseCatalogHit, name: fName, benefit: slot.benefit || baseCatalogHit.benefit || '', ...(slotChosen ? { choice: slotChosen, chosenOption: slotChosen } : {}) }
              : {
                  name: fName,
                  category: slot.category,
                  source: `Level ${nextLvl}`,
                  benefit: slot.benefit || 'Feat gained via level progression.',
                  ...(slotChosen ? { choice: slotChosen, chosenOption: slotChosen } : {})
                };
            learnFeatObject(found);
          }
        }
      });

      // 3. Auto Class Features
      const classLvlsSoFar = prog.filter(p => p.className === className).length;
      const targetClassLvl = classLvlsSoFar + 1;
      const autoData = (typeof RuleEngine !== 'undefined' && RuleEngine.getClassLevelFeatures)
        ? RuleEngine.getClassLevelFeatures(className, targetClassLvl)
        : { features: [] };
      const autoFeatures = autoData.features || [];

      if (isActive && autoFeatures.length > 0) {
        if (!Array.isArray(character.specialAbilities)) character.specialAbilities = [];
        autoFeatures.forEach(featName => {
          if (!character.specialAbilities.some(a => (typeof a === 'string' ? a : a.name).toLowerCase() === featName.toLowerCase())) {
            character.specialAbilities.push({
              name: featName,
              source: `${className} Level ${targetClassLvl}`,
              category: 'Class Feature',
              benefit: `Class feature automatically gained at ${className} Level ${targetClassLvl}.`
            });
          }
        });
      }

      // 4. Caster Progression
      if (!character.settings) character.settings = {};
      character.settings.ignoreAsf = ignoreAsfChecked;

      if (casterProg === 'primary') {
        const levelDisc = (typeof classifyClassToMagicDiscipline === 'function')
          ? (classifyClassToMagicDiscipline(className) || 'spontaneous')
          : 'spontaneous';
        const discLvls = (typeof getMagicDisciplineClassLevels === 'function')
          ? ((getMagicDisciplineClassLevels(character)[levelDisc] || 0) + 1)
          : ((prog.filter(p => p.className === className && p.active !== false).length || 0) + 1);
        const effCl = (character.settings.clMode === 'Character Level (Homebrew)') ? nextLvl : discLvls;
        if (character.spellcasting && isActive) {
          character.spellcasting.cl = effCl;
          if (levelDisc === 'spontaneous' && typeof calculateSorcererSlots === 'function') {
            character.spellcasting.slots = calculateSorcererSlots(effCl, character.abilities?.cha || 22, character.spellcasting.slots);
          } else if (levelDisc === 'divine' && typeof calculateDivineSlots === 'function') {
            character.spellcasting.divineSlots = calculateDivineSlots(effCl, character.abilities?.wis || 14, character.spellcasting.divineSlots);
          } else if (levelDisc === 'prepared' && typeof calculateWizardSlots === 'function') {
            character.spellcasting.preparedSlots = calculateWizardSlots(effCl, character.abilities?.int || 14, character.spellcasting.preparedSlots);
          }
        }
        rowFeats.push(`🔮 +1 Caster Lvl (CL: ${effCl})`);
      } else if (casterProg === 'cl_boon') {
        character.settings.clMode = 'Character Level (Homebrew)';
        const existingBoons = (typeof getCharacterBoonDisciplines === 'function')
          ? getCharacterBoonDisciplines(character)
          : [];
        const classDisc = (typeof classifyClassToMagicDiscipline === 'function')
          ? classifyClassToMagicDiscipline(className)
          : null;
        const boonDisc = existingBoons[0] || (classDisc && classDisc !== 'martial' ? classDisc : null) || character.settings.casterType || 'spontaneous';
        if (!Array.isArray(character.settings.boonDisciplines)) {
          character.settings.boonDisciplines = [...existingBoons];
        }
        if (boonDisc && !character.settings.boonDisciplines.includes(boonDisc)) {
          character.settings.boonDisciplines.push(boonDisc);
        }
        if (character.spellcasting && isActive) {
          character.spellcasting.cl = nextLvl;
          const allActiveBoons = character.settings.boonDisciplines;
          if ((boonDisc === 'spontaneous' || allActiveBoons.includes('spontaneous')) && typeof calculateSorcererSlots === 'function') {
            character.spellcasting.slots = calculateSorcererSlots(nextLvl, character.abilities?.cha || 22, character.spellcasting.slots);
          }
          if ((boonDisc === 'divine' || allActiveBoons.includes('divine')) && typeof calculateDivineSlots === 'function') {
            character.spellcasting.divineSlots = calculateDivineSlots(nextLvl, character.abilities?.wis || 14, character.spellcasting.divineSlots);
          }
          if ((boonDisc === 'prepared' || allActiveBoons.includes('prepared')) && typeof calculateWizardSlots === 'function') {
            character.spellcasting.preparedSlots = calculateWizardSlots(nextLvl, character.abilities?.int || 14, character.spellcasting.preparedSlots);
          }
        }
        rowFeats.push(`🌟 Homebrew: CL = Level ${nextLvl}`);
      }

      // 5. HP Gain (User Rule: Toplam HP artar, o anki HP sabit kalır)
      if (isActive) {
        if (!character.hp) character.hp = { current: 44, max: 44, temp: 0, nonlethal: 0 };
        const curHpBefore = Number(character.hp.current);
        if (character.hp.baseMax === undefined) character.hp.baseMax = (Number(character.hp.max) || 44) - (Number(character.hp.conBonusHp) || 0);
        character.hp.baseMax = (Number(character.hp.baseMax) || 0) + hpGain;
        character.hp.max = (Number(character.hp.baseMax) || 0) + (Number(character.hp.conBonusHp) || 0);
        // Strict: O anki mevcut can (current HP) sabit kalır, artırılmaz veya düşürülmez
        if (!isNaN(curHpBefore)) {
          character.hp.current = curHpBefore;
        }
      }

      // 6. Push Row
      prog.push({
        level: nextLvl,
        active: isActive,
        className,
        hd,
        hpGain,
        bab,
        fort,
        ref,
        will,
        skillPts,
        feats: rowFeats,
        specialAbilities: autoFeatures,
        statIncreased: statChoice || null,
        casterProg,
        notes: (autoFeatures.length > 0 ? autoFeatures.join(', ') : `${className} level added`)
      });

      recalculateCharacterClassSummary();
      closeLevelUpModal();
      saveStateToStorage(true);
      renderAll();

      if (flawDetected) {
        showToast('⚠️ 1st-Level Flaw added! Per D&D 3.5e Unearthed Arcana rules, taking a flaw grants +1 extra bonus feat.', 'info', { wrap: true });
        openFeatPickerModal(false);
      }
    }

    function toggleLevelActive(idx) {
      const prog = character.levelProgression || [];
      if (idx < 0 || idx >= prog.length) return;
      if (idx === 0 && prog[idx].active !== false) {
        showToast('Level 1 is the starting character level and cannot be deactivated.', 'error', { wrap: true });
        return;
      }

      if (prog[idx].active === false) {
        // Enforce sequential progression: all previous levels must be active
        for (let i = 0; i < idx; i++) {
          if (prog[i].active === false) {
            showToast(`Sequential Progression Rule: Level ${i + 1} must be activated before Level ${idx + 1}.\nYou cannot skip levels!`, 'error', { wrap: true });
            renderLevelProgression();
            return;
          }
        }
      } else {
        // Enforce sequential deactivation: all subsequent levels must be inactive
        for (let i = idx + 1; i < prog.length; i++) {
          if (prog[i].active !== false) {
            showToast(`Sequential Progression Rule: Later active levels (Level ${i + 1}, etc.) must be deactivated before Level ${idx + 1}.`, 'error', { wrap: true });
            renderLevelProgression();
            return;
          }
        }
      }

      const wasInactive = prog[idx].active === false;
      const needsHpResolution = wasInactive && Boolean(prog[idx].hpPending || Number(prog[idx].hpGain) <= 0);
      const hdNum = parseInt(String(prog[idx].hd || 'd8').replace(/\D/g, ''), 10) || 8;
      const hpMethod = character?.settings?.hpMethod || 'avg';
      const resolvedHp = needsHpResolution
        ? ((idx === 0 || hpMethod === 'max')
          ? hdNum
          : (hpMethod === 'avg' ? (Math.floor(hdNum / 2) + 1) : (Math.floor(Math.random() * hdNum) + 1)))
        : null;

      const usedStore = (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function');
      if (usedStore) {
        if (needsHpResolution) {
          CharStore.dispatch({
            type: 'store/batch',
            payload: {
              actions: [
                { type: 'progression/updateLevelRow', payload: { mode: 'toggleActive', levelIndex: idx } },
                { type: 'progression/updateLevelRow', payload: { mode: 'setHp', levelIndex: idx, hpGain: resolvedHp } }
              ]
            },
            meta: { label: `Activate Level ${idx + 1} (+${resolvedHp} HP)` }
          });
        } else {
          CharStore.dispatch({
            type: 'progression/updateLevelRow',
            payload: { mode: 'toggleActive', levelIndex: idx },
            meta: { label: `${wasInactive ? 'Activate' : 'Deactivate'} Level ${idx + 1}` }
          });
        }
      } else {
        if (wasInactive) {
          prog[idx].active = true;
          const statKey = getLevelStatIncrease(prog[idx]);
          if (statKey && character.baseAbilities && character.baseAbilities[statKey] !== undefined) {
            character.baseAbilities[statKey] = Number(character.baseAbilities[statKey]) + 1;
          }
          if (needsHpResolution) {
            prog[idx].hpGain = resolvedHp;
            prog[idx].hpPending = false;
          }
        } else {
          prog[idx].active = false;
          const statKey = getLevelStatIncrease(prog[idx]);
          if (statKey && character.baseAbilities && character.baseAbilities[statKey] !== undefined) {
            character.baseAbilities[statKey] = Math.max(1, Number(character.baseAbilities[statKey]) - 1);
          }
        }
      }

      const curProg = character.levelProgression || prog;
      if (needsHpResolution && curProg[idx] && curProg[idx].active !== false && typeof showDiceTopToast === 'function') {
        showDiceTopToast({
          icon: '💚',
          title: `Level ${idx + 1} Activated`,
          breakdown: `Resolved HP +${resolvedHp} (d${hdNum} ${hpMethod.toUpperCase()}) + CON`,
          total: `+${resolvedHp} HP`
        });
      }

      sanitizeLevelProgressionActiveGaps();
      if (curProg[idx] && curProg[idx].active === false && typeof window.pruneOrphanedLevelAbilitiesAndFeats === 'function') {
        window.pruneOrphanedLevelAbilitiesAndFeats(character, curProg[idx]);
      }
      recalculateCharacterClassSummary();
      if (!usedStore) saveStateToStorage(true);
      renderLevelProgression();
      renderAll();
    }

    async function deleteLevelRow(idx) {
      const prog = character.levelProgression || [];
      if (idx < 0 || idx >= prog.length) return;
      if (prog.length <= 1) {
        showToast('Character level cannot be reduced below Level 1.', 'error', { wrap: true });
        return;
      }
      const row = prog[idx];
      if (!(await DnDUI.confirm(`Are you sure you want to delete Level ${row.level} (${row.className})?`, { tone: 'danger' }))) return;

      const usedStore = (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function');
      if (usedStore) {
        CharStore.dispatch({
          type: 'progression/updateLevelRow',
          payload: { mode: 'remove', levelIndex: idx },
          meta: { label: `Delete Level ${row.level} (${row.className})` }
        });
      } else {
        const statToRevert = getLevelStatIncrease(row);
        if (statToRevert && row.active !== false && character.baseAbilities && character.baseAbilities[statToRevert] !== undefined) {
          character.baseAbilities[statToRevert] = Math.max(1, Number(character.baseAbilities[statToRevert]) - 1);
        }
        prog.splice(idx, 1);
        prog.forEach((p, i) => { p.level = i + 1; });
      }

      if (typeof window.pruneOrphanedLevelAbilitiesAndFeats === 'function') {
        window.pruneOrphanedLevelAbilitiesAndFeats(character, row);
      }
      recalculateCharacterClassSummary();
      if (!usedStore) saveStateToStorage(true);
      renderLevelProgression();
      renderAll();
    }

    // Level Progression Tooltip Helper (Character Feats/Abilities, Master DB, Catalogs, Class Features)
    function getFeatTooltipText(featName) {
      if (!featName) return '';
      const clean = String(featName).replace(/^[🌟🎖️⚔️⚠️🔮💪🧬✨\s]+(\[.*?\])?\s*/, '').trim();
      const lower = clean.toLowerCase();

      const formatV2TacticalSuffix = (entry) => {
        if (!entry || typeof entry !== 'object') return '';
        const extra = [];
        if ((entry.save || entry.dcFormula) && typeof RuleEngine !== 'undefined' && typeof RuleEngine.evaluateAbilitySaveDc === 'function') {
          const dcEval = RuleEngine.evaluateAbilitySaveDc(entry, typeof character !== 'undefined' ? character : null);
          if (dcEval) {
            extra.push(`Save: ${entry.save || 'Saving Throw'} — DC ${dcEval.dc} [${dcEval.breakdown}]`);
          } else if (entry.save) {
            extra.push(`Save: ${entry.save}`);
          }
        }
        if (entry.range) extra.push(`Range: ${entry.range}`);
        if (entry.recharge) extra.push(`Recharge: ${entry.recharge}`);
        return extra.length > 0 ? `\n${extra.join(' | ')}` : '';
      };

      // Check character.specialAbilities & character.feats first for custom/V2 entries
      if (typeof character !== 'undefined' && character) {
        const charEntry = [...(character.specialAbilities || []), ...(character.feats || [])].find(item => {
          if (!item || typeof item !== 'object' || !item.name) return false;
          const n = item.name.toLowerCase();
          return n === lower || n.includes(lower);
        });
        if (charEntry && (charEntry.benefit || charEntry.desc || charEntry.dcFormula || charEntry.recharge)) {
          const cat = charEntry.category || charEntry.type || '';
          const desc = charEntry.benefit || charEntry.desc || '';
          return `${charEntry.name}${cat ? ' [' + cat + ']' : ''}${desc ? '\n' + desc : ''}${formatV2TacticalSuffix(charEntry)}`;
        }
      }

      // Check masterDb
      if (Array.isArray(masterDb)) {
        const m = masterDb.find(item => item && item.name && (item.name.toLowerCase() === lower || item.name.toLowerCase().includes(lower)));
        if (m) {
          const cat = m.category || m.type || '';
          const prereq = m.prereq && m.prereq !== '-' ? `\nPrerequisite: ${m.prereq}` : '';
          const desc = m.benefit || m.description || '';
          return `${m.name}${cat ? ' [' + cat + ']' : ''}${prereq}${desc ? '\n' + desc : ''}${formatV2TacticalSuffix(m)}`;
        }
      }

      // Check combined catalog
      if (typeof getCombinedFeatCatalog === 'function') {
        const catalog = getCombinedFeatCatalog();
        const found = catalog.find(f => f.name && (f.name.toLowerCase() === lower || f.name.toLowerCase().includes(lower) || lower.includes(f.name.toLowerCase())));
        if (found) {
          const cat = found.category || '';
          const prereq = (found.prereq && found.prereq !== '-') ? `\nPrerequisite: ${found.prereq}` : '';
          const desc = found.benefit || found.description || '';
          return `${found.name}${cat ? ' [' + cat + ']' : ''}${prereq}${desc ? '\n' + desc : ''}`;
        }
      }

      // Check SrdCompendium ClassAbility records (e.g. Battle Clarity (Ex))
      if (typeof window !== 'undefined' && window.SrdCompendium && typeof window.SrdCompendium.getAllLoaded === 'function') {
        const stripExSuSp = (s) => String(s || '').replace(/\s*\((?:Ex|Su|Sp)\)\s*$/i, '').trim().toLowerCase();
        const lowerBase = stripExSuSp(lower);
        const classAbilities = window.SrdCompendium.getAllLoaded('ClassAbility') || [];
        const cab = classAbilities.find(c => {
          if (!c || !c.name) return false;
          const cn = c.name.toLowerCase().trim();
          return cn === lower || stripExSuSp(cn) === lowerBase;
        });
        if (cab) {
          const cat = cab.category || 'Class Ability';
          const src = cab.source ? ` • ${cab.source}` : '';
          const desc = cab.shortDescription || cab.benefit || cab.description || (cab.text && cab.text.summary) || '';
          return `${cab.name} [${cat}${src}]${desc ? '\n' + desc : ''}${formatV2TacticalSuffix(cab)}`;
        }
      }

      // Check RuleEngine / Compendium class features
      const allClassDefs = (typeof getAvailableClassDefs === 'function')
        ? getAvailableClassDefs()
        : ((typeof RuleEngine !== 'undefined' && RuleEngine.DND35_CLASS_DEFS) ? RuleEngine.DND35_CLASS_DEFS : {});
      for (const [cName, cDef] of Object.entries(allClassDefs)) {
        if (cDef && cDef.features) {
          for (const [lvl, fList] of Object.entries(cDef.features)) {
            if (Array.isArray(fList)) {
              const match = fList.find(f => {
                const n = (typeof f === 'string' ? f : f.name || '').toLowerCase();
                return n === lower || n.includes(lower) || lower.includes(n);
              });
              if (match) {
                const n = typeof match === 'string' ? match : match.name;
                const sum = (typeof match === 'object' && match.summary) ? `\nSummary: ${match.summary}` : '';
                return `${n} [${cName} Level ${lvl} Feature]${sum}`;
              }
            }
          }
        }
      }

      return clean;
    }

    // Stat Increase Helper & Level Stat Picker Modal
    let activeStatPickerLevelIndex = null;

    function getLevelStatIncrease(lvl) {
      if (!lvl) return null;
      if (lvl.statIncreased) {
        const s = String(lvl.statIncreased).toLowerCase().trim();
        if (STAT_KEYS.some(k => k.key === s)) return s;
        if (s.startsWith('str')) return 'str';
        if (s.startsWith('dex')) return 'dex';
        if (s.startsWith('con')) return 'con';
        if (s.startsWith('int')) return 'int';
        if (s.startsWith('wis')) return 'wis';
        if (s.startsWith('cha')) return 'cha';
      }
      // Check in feats array
      if (Array.isArray(lvl.feats)) {
        for (const f of lvl.feats) {
          const str = String(f).toLowerCase();
          if (str.includes('+1 stat') || str.includes('stat:')) {
            if (str.includes('str') || str.includes('strength')) return 'str';
            if (str.includes('dex') || str.includes('dexterity')) return 'dex';
            if (str.includes('con') || str.includes('constitution')) return 'con';
            if (str.includes('int') || str.includes('intelligence')) return 'int';
            if (str.includes('wis') || str.includes('wisdom')) return 'wis';
            if (str.includes('cha') || str.includes('charisma')) return 'cha';
          }
        }
      }
      return null;
    }

    function openStatPickerForLevel(idx) {
      const prog = character.levelProgression || [];
      if (idx < 0 || idx >= prog.length) return;
      activeStatPickerLevelIndex = idx;
      const row = prog[idx];

      const modal = document.getElementById('level-stat-picker-modal');
      const title = document.getElementById('stat-picker-modal-title');
      const subtitle = document.getElementById('stat-picker-modal-subtitle');
      const grid = document.getElementById('stat-picker-options-grid');
      if (!modal || !grid) return;

      if (title) title.textContent = `Level ${row.level} Ability Score Increase (+1)`;
      if (subtitle) subtitle.textContent = `${row.className} (Level ${row.level}) • Permanent +1 Ability Score`;

      const currentStat = getLevelStatIncrease(row);
      const statOptions = (typeof STAT_KEYS !== 'undefined' && Array.isArray(STAT_KEYS))
        ? STAT_KEYS
        : [
            { key: 'str', label: 'STR', name: 'Strength' },
            { key: 'dex', label: 'DEX', name: 'Dexterity' },
            { key: 'con', label: 'CON', name: 'Constitution' },
            { key: 'int', label: 'INT', name: 'Intelligence' },
            { key: 'wis', label: 'WIS', name: 'Wisdom' },
            { key: 'cha', label: 'CHA', name: 'Charisma' }
          ];

      grid.innerHTML = statOptions.map(s => {
        const isSelected = (currentStat === s.key);
        const baseScore = Number(character.baseAbilities?.[s.key]) || 10;
        const totalScore = Number(character.abilities?.[s.key]) || baseScore;
        const nextBase = isSelected ? baseScore : (baseScore + 1);
        const nextTotal = isSelected ? totalScore : (totalScore + 1);

        return `
          <button type="button" data-action="progression:select-stat-for-level" data-level-idx="${idx}" data-stat-key="${s.key}" class="p-2.5 rounded-xl border text-left transition flex flex-col justify-between cursor-pointer active:scale-95 ${
            isSelected 
              ? 'bg-sky-950/80 border-sky-400 text-white shadow-lg ring-1 ring-sky-400' 
              : 'bg-slate-900/90 border-slate-700/80 text-slate-300 hover:border-sky-500 hover:bg-slate-800/80'
          }">
            <div class="flex items-center justify-between w-full">
              <span class="font-mono font-black text-xs px-1.5 py-0.5 rounded ${isSelected ? 'bg-sky-500 text-slate-950' : 'bg-slate-800 text-sky-300'}">${UI.escapeHtml(s.label)}</span>
              ${isSelected ? '<span class="text-[10px] font-bold text-sky-300 bg-sky-900/60 px-1 rounded border border-sky-500/60">SELECTED</span>' : ''}
            </div>
            <div class="mt-1 font-bold text-[11px] text-white">${UI.escapeHtml(s.name)}</div>
            <div class="mt-1 text-[10px] text-slate-400 font-mono">
              Current: <strong class="text-white">${totalScore}</strong> 
              ➔ <strong class="text-emerald-400 font-black">+1 (${isSelected ? totalScore : nextTotal})</strong>
            </div>
          </button>
        `;
      }).join('');

      modal.classList.remove('hidden');
    }

    function closeStatPickerModal() {
      const modal = document.getElementById('level-stat-picker-modal');
      if (modal) modal.classList.add('hidden');
      activeStatPickerLevelIndex = null;
    }

    function clearStatForActivePickerLevel() {
      if (activeStatPickerLevelIndex === null) return;
      selectStatForLevel(activeStatPickerLevelIndex, null);
    }

    function selectStatForLevel(idx, newStatKey) {
      const prog = character.levelProgression || [];
      if (idx < 0 || idx >= prog.length) return;
      const row = prog[idx];
      const oldStat = getLevelStatIncrease(row);

      if (oldStat !== newStatKey) {
        const statDef = newStatKey ? STAT_KEYS.find(k => k.key === newStatKey) : null;
        const usedStore = (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function');
        if (usedStore) {
          CharStore.dispatch({
            type: 'progression/updateLevelRow',
            payload: {
              mode: 'setStatIncrease',
              levelIndex: idx,
              statKey: newStatKey || null,
              statLabel: statDef ? statDef.label : (newStatKey ? newStatKey.toUpperCase() : '')
            },
            meta: { label: `Level ${idx + 1} Ability Increase (${statDef ? statDef.label : 'Cleared'})` }
          });
        } else {
          if (row.active !== false && character.baseAbilities) {
            if (oldStat && typeof character.baseAbilities[oldStat] === 'number') {
              character.baseAbilities[oldStat] = Math.max(1, character.baseAbilities[oldStat] - 1);
            }
            if (newStatKey && typeof character.baseAbilities[newStatKey] === 'number') {
              character.baseAbilities[newStatKey] = character.baseAbilities[newStatKey] + 1;
            }
          }

          row.statIncreased = newStatKey || null;

          if (!Array.isArray(row.feats)) row.feats = [];
          row.feats = row.feats.filter(f => {
            const str = String(f).toLowerCase();
            return !str.includes('+1 stat') && !str.includes('stat:');
          });

          if (newStatKey) {
            row.feats.push(`+1 Stat: ${statDef ? statDef.label : newStatKey.toUpperCase()}`);
          }
        }

        recalculateCharacterClassSummary();
        if (!usedStore) saveStateToStorage(true);
        renderLevelProgression();
        renderAll();
      }

      closeStatPickerModal();

      if (typeof showDiceTopToast === 'function') {
        const statDef = newStatKey ? STAT_KEYS.find(k => k.key === newStatKey) : null;
        showDiceTopToast({
          icon: '💪',
          title: newStatKey ? 'Ability Score Increase Set' : 'Ability Score Increase Cleared',
          breakdown: newStatKey 
            ? `Level ${row.level}: +1 ${statDef ? statDef.name : newStatKey.toUpperCase()} applied.`
            : `Level ${row.level} ability score increase cleared.`
        });
      }
    }

    // Modal: Change Level Class (Sınıf & Seviye Değiştirme)
    let currentChangeClassLevelIndex = null;

    function populateChangeClassSelect(selectedClassName = null) {
      const sel = document.getElementById('change-class-select');
      if (!sel) return;
      sel.innerHTML = '';
      ensureClassSplatChunks();
      const allDefs = getAvailableClassDefs();
      const officialGroup = document.createElement('optgroup');
      officialGroup.label = "Official D&D 3.5e Classes";
      const customGroup = document.createElement('optgroup');
      customGroup.label = "Custom / Prestige Classes";

      const targetSelected = (selectedClassName || '').toLowerCase();

      Object.keys(allDefs).sort((a, b) => a.localeCompare(b)).forEach(cName => {
        const def = allDefs[cName];
        if (isClassHiddenByEdition(cName, def) && cName.toLowerCase() !== targetSelected) return;
        const opt = document.createElement('option');
        opt.value = cName;
        const hdText = `d${def.hd} HD`;
        const babText = def.bab === 1.0 ? 'Full BAB' : (def.bab === 0.75 ? '3/4 BAB' : '1/2 BAB');
        opt.textContent = `${cName} (${hdText} • ${babText})`;
        if (cName.toLowerCase() === targetSelected) opt.selected = true;
        else if (getPickerClassLevelCap(cName, def, Number.isInteger(currentChangeClassLevelIndex) ? currentChangeClassLevelIndex : -1).atCap) opt.disabled = true;
        if (def.isCustom) {
          customGroup.appendChild(opt);
        } else {
          officialGroup.appendChild(opt);
        }
      });

      sel.appendChild(officialGroup);
      if (customGroup.children.length > 0) {
        sel.appendChild(customGroup);
      }
    }

    function openChangeLevelClassModal(idx, opts = null) {
      if (!(opts && opts.forceLegacy) && window.CalmModals && typeof window.CalmModals.isCalmActive === 'function' && window.CalmModals.isCalmActive() && typeof window.CalmModals.openLevelUpModal === 'function') {
        window.CalmModals.openLevelUpModal({ mode: 'change', levelIdx: Number(idx) || 0 });
        return;
      }
      if (typeof window.ensureModalsMounted === 'function') window.ensureModalsMounted();
      const prog = character.levelProgression || [];
      if (idx < 0 || idx >= prog.length) return;
      currentChangeClassLevelIndex = idx;
      const row = prog[idx];

      const modal = document.getElementById('change-level-class-modal');
      if (!modal) return;

      const titleEl = document.getElementById('change-class-modal-title');
      const targetBadge = document.getElementById('change-class-target-badge');
      const subEl = document.getElementById('change-class-modal-subtitle');
      if (titleEl) titleEl.textContent = 'Edit Level / Plan';
      if (targetBadge) {
        if (row.active === false) {
          targetBadge.textContent = `Level ${row.level} (Planned)`;
          targetBadge.className = 'badge bg-purple-950 text-purple-300 border border-purple-600 text-xs font-bold';
        } else {
          targetBadge.textContent = `Level ${row.level}`;
          targetBadge.className = 'badge bg-emerald-950 text-emerald-300 border border-emerald-600 text-xs font-bold';
        }
      }
      if (subEl) subEl.textContent = `Current Class: ${row.className} • D&D 3.5e Class, Hit Die (HD), BAB, Saves & Ability (+1)`;

      populateChangeClassSelect(row.className);

      // Populate current HP gain from the row
      const hpInput = document.getElementById('change-class-hp-input');
      const hpHint = document.getElementById('change-class-hp-hint');
      const allDefs = getAvailableClassDefs();
      const classDef = allDefs[row.className] || DND35_CLASS_DEFS[row.className] || { hd: 8 };
      const currentHpGain = Number(row.hpGain) || 0;
      const initialHpVal = currentHpGain > 0 ? currentHpGain : (idx === 0 ? classDef.hd : Math.floor(Math.random() * classDef.hd) + 1);

      const conMod = (typeof RuleEngine !== 'undefined' && RuleEngine.getAbilityMod)
        ? RuleEngine.getAbilityMod(character.abilities?.con || 14)
        : Math.floor(((character.abilities?.con || 14) - 10) / 2);

      if (hpInput) {
        hpInput.value = initialHpVal;
      }
      if (hpHint) {
        const totalGain = Math.max(1, initialHpVal + conMod);
        hpHint.innerHTML = `Level ${row.level} Hit Die (d${classDef.hd}): <b>${initialHpVal}</b> + CON Mod (<b>${conMod >= 0 ? '+' + conMod : conMod}</b>) = <b class="text-emerald-400">+${totalGain} Total HP</b>`;
      }

      // Populate current stat increase
      const statSel = document.getElementById('change-class-stat-select');
      const statBadge = document.getElementById('change-class-stat-badge');
      const statHint = document.getElementById('change-class-stat-hint');
      const currentStat = getLevelStatIncrease(row);
      if (statSel) {
        statSel.value = currentStat || '';
      }
      if (statBadge) {
        if (row.level % 4 === 0) {
          statBadge.className = 'badge text-[10px] px-2 py-0.5 font-bold bg-amber-950 text-amber-300 border border-amber-500 animate-pulse';
          statBadge.textContent = `🌟 Level ${row.level}: +1 Ability Score Increase Available!`;
        } else {
          statBadge.className = 'badge text-[10px] px-2 py-0.5 font-bold bg-slate-800 text-slate-400 border border-slate-700';
          statBadge.textContent = 'At Levels 4, 8, 12, 16, 20';
        }
      }
      if (statHint) {
        statHint.textContent = (row.level % 4 === 0)
          ? `Level ${row.level} grants a permanent +1 ability score increase per D&D 3.5e RAW (every 4th character level).`
          : `D&D 3.5e RAW: At levels 4, 8, 12, 16, and 20, add +1 to one ability score (or assign as a Homebrew entry).`;
      }

      const searchInp = document.getElementById('change-class-search-input');
      if (searchInp) searchInp.value = '';
      const searchStat = document.getElementById('change-class-search-status');
      if (searchStat) { searchStat.classList.add('hidden'); searchStat.innerHTML = ''; }

      currentChangeClassFilterTab = 'all';
      ['all', 'base', 'prestige', 'custom'].forEach(t => {
        const btn = document.getElementById(`change-class-filter-tab-${t}`);
        if (btn) {
          if (t === 'all') {
            btn.className = 'px-2.5 py-1 rounded-md text-[10px] font-bold transition bg-emerald-500/20 text-emerald-200 border border-emerald-400/50 shadow-sm cursor-pointer';
          } else {
            btn.className = 'px-2.5 py-1 rounded-md text-[10px] font-semibold transition bg-slate-900/80 text-slate-400 border border-slate-800 hover:text-white cursor-pointer';
          }
        }
      });

      filterChangeClassSearch();
      const resultsBox = document.getElementById('change-class-search-results');
      if (resultsBox) resultsBox.scrollTop = 0;
      onChangeClassSelectChange(false);
      if (typeof renderCasterBoonUI === 'function') {
        renderCasterBoonUI();
      }
      modal.classList.remove('hidden');
      const modalBody = modal.querySelector('.overflow-y-auto.flex-1');
      if (modalBody) modalBody.scrollTop = 0;
    }

    function closeChangeLevelClassModal() {
      const modal = document.getElementById('change-level-class-modal');
      if (modal) modal.classList.add('hidden');
      currentChangeClassLevelIndex = null;
    }

    let currentChangeClassFilterTab = 'all';

    function setChangeClassFilterTab(tab) {
      currentChangeClassFilterTab = tab;
      ['all', 'base', 'prestige', 'custom'].forEach(t => {
        const btn = document.getElementById(`change-class-filter-tab-${t}`);
        if (btn) {
          if (t === tab) {
            btn.className = 'px-2.5 py-1 rounded-md text-[10px] font-bold transition bg-emerald-500/20 text-emerald-200 border border-emerald-400/50 shadow-sm cursor-pointer';
          } else {
            btn.className = 'px-2.5 py-1 rounded-md text-[10px] font-semibold transition bg-slate-900/80 text-slate-400 border border-slate-800 hover:text-white cursor-pointer';
          }
        }
      });
      filterChangeClassSearch();
    }

    function selectChangeClassFromSearch(className) {
      const select = document.getElementById('change-class-select');
      if (!select) return;
      const pickCap = getPickerClassLevelCap(className, getAvailableClassDefs()[className], Number.isInteger(currentChangeClassLevelIndex) ? currentChangeClassLevelIndex : -1);
      if (pickCap.atCap) {
        warnClassAtMaxLevel(className, pickCap);
        return;
      }

      let found = false;
      for (let i = 0; i < select.options.length; i++) {
        if (select.options[i].value.toLowerCase() === className.toLowerCase()) {
          select.selectedIndex = i;
          found = true;
          break;
        }
      }

      if (!found) {
        const opt = document.createElement('option');
        opt.value = className;
        opt.textContent = className;
        opt.selected = true;
        select.appendChild(opt);
      }

      onChangeClassSelectChange(true);
      filterChangeClassSearch();

      const preview = document.getElementById('change-class-preview-card');
      if (preview) {
        preview.classList.add('ring-2', 'ring-emerald-400');
        setTimeout(() => preview.classList.remove('ring-2', 'ring-emerald-400'), 1500);
        preview.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }

      if (typeof showToast === 'function') {
        showToast(`🎯 Class Selected: ${className}. Level parameters updated.`, 'success');
      }
    }

    function filterChangeClassSearch() {
      const resultsContainer = document.getElementById('change-class-search-results');
      const countBadge = document.getElementById('change-class-count-badge');
      if (!resultsContainer) return;
      const prevScroll = resultsContainer.scrollTop;

      ensureClassSplatChunks();
      const q = (document.getElementById('change-class-search-input')?.value || '').trim().toLowerCase();
      const allDefs = getAvailableClassDefs();
      const selectedClass = document.getElementById('change-class-select')?.value || '';

      const matched = [];

      Object.keys(allDefs).forEach(cName => {
        const def = allDefs[cName];
        if (isClassHiddenByEdition(cName, def)) return;
        const isPrestige = def.type === 'Prestige Class';
        const isCustom = def.isCustom === true;
        const isBase = !isPrestige && !isCustom;

        // Filter tab
        if (currentChangeClassFilterTab === 'base' && !isBase) return;
        if (currentChangeClassFilterTab === 'prestige' && !isPrestige) return;
        if (currentChangeClassFilterTab === 'custom' && !isCustom) return;

        // Search text (supports multi-word, comma-separated variants & typos)
        if (q && !matchesClassSearchQuery(cName, def, q)) {
          return;
        }

        const prereqResult = checkClassPrerequisites(cName, def);

        let priority = 1;
        if (isPrestige) {
          priority = (prereqResult.hasPrereqs && !prereqResult.allMet) ? 3 : 2;
        }

        matched.push({ 
          name: cName, 
          def, 
          isPrestige, 
          isCustom, 
          prereqResult, 
          priority 
        });
      });

      // Sort: Priority 1 (Base) -> Priority 2 (Eligible Prestige) -> Priority 3 (Ineligible Prestige)
      matched.sort((a, b) => {
        if (a.priority !== b.priority) {
          return a.priority - b.priority;
        }
        const aSelected = (a.name.toLowerCase() === selectedClass.toLowerCase());
        const bSelected = (b.name.toLowerCase() === selectedClass.toLowerCase());
        if (aSelected && !bSelected) return -1;
        if (!aSelected && bSelected) return 1;
        return a.name.localeCompare(b.name);
      });

      if (countBadge) {
        countBadge.textContent = `${matched.length} Classes`;
      }

      if (matched.length === 0) {
        if (q) {
          resultsContainer.innerHTML = `
            <div class="p-3.5 text-center space-y-2.5 bg-slate-950/80 rounded-xl border border-purple-500/40 shadow-xl">
              <div class="text-slate-200 text-xs font-semibold">
                🔍 Class &quot;<span class="text-amber-300 font-bold">${UI.escapeHtml(q)}</span>&quot; not found in local compendium.
              </div>
              <p class="text-[10px] text-slate-400 max-w-md mx-auto leading-relaxed">
                Scan official D&D 3.5e RAW sourcebooks (PHB, Complete series, Tome of Battle, DMG, etc.) to automatically fetch this class and save it to Master DB.
              </p>
              <div class="pt-1 flex items-center justify-center gap-2">
                <button type="button" data-action="progression:search-or-add-class-rm" class="bg-gradient-to-r from-purple-600 via-indigo-600 to-purple-600 hover:from-purple-500 hover:to-indigo-500 text-white font-bold text-xs px-4 py-2 rounded-xl shadow-lg flex items-center gap-1.5 transition active:scale-95 cursor-pointer border border-purple-400/40">
                  <span>🔮</span>
                  <span>Fetch "${UI.escapeHtml(q)}" with Rule Master</span>
                </button>
              </div>
            </div>
          `;
        } else {
          resultsContainer.innerHTML = `
            <div class="p-4 text-center text-slate-500 bg-slate-950/60 rounded-xl border border-slate-800">
              🔍 No classes matched your search. You can create a custom base or prestige class using the <strong>"Add Custom Class"</strong> button above.
            </div>
          `;
        }
        return;
      }

      let lastPriority = null;
      let htmlOutput = '';
      const visibleMatched = matched.slice(0, _classSearchRenderLimit);

      visibleMatched.forEach(item => {
        const cName = item.name;
        const def = item.def;
        const isSelected = (cName.toLowerCase() === selectedClass.toLowerCase());
        const isPrestige = item.isPrestige;
        const isCustom = item.isCustom;
        const isProgExpanded = _expandedClassProgressions.has(cName);
        const prereqResult = item.prereqResult;
        const levelCap = getPickerClassLevelCap(cName, def, Number.isInteger(currentChangeClassLevelIndex) ? currentChangeClassLevelIndex : -1);
        const selectAction = levelCap.atCap ? '' : `data-action="progression:select-change-class-search" data-class-name="${String(cName || '').replace(/"/g, '&quot;')}"`;

        // Group Header Divider (Identical to Level Up / Plan)
        if (item.priority !== lastPriority) {
          lastPriority = item.priority;
          let headerTitle = '';
          if (item.priority === 1) {
            const count = matched.filter(m => m.priority === 1).length;
            headerTitle = `
              <div class="flex items-center justify-between py-1.5 px-2 text-[11px] font-bold text-slate-300 border-b border-purple-500/30 sticky top-0 bg-slate-950/95 z-10 backdrop-blur-sm shadow-sm rounded-lg mb-1">
                <span class="flex items-center gap-1.5 text-purple-300">
                  <span>🛡️</span>
                  <span>Base Classes</span>
                </span>
                <span class="text-[10px] font-mono px-1.5 rounded bg-purple-950/80 text-purple-300 border border-purple-700/50">${count} Classes</span>
              </div>
            `;
          } else if (item.priority === 2) {
            const count = matched.filter(m => m.priority === 2).length;
            headerTitle = `
              <div class="flex items-center justify-between py-1.5 px-2 text-[11px] font-bold text-emerald-300 border-b border-emerald-600/40 sticky top-0 bg-slate-950/95 z-10 backdrop-blur-sm shadow-sm rounded-lg mt-2.5 mb-1">
                <span class="flex items-center gap-1.5 text-emerald-300">
                  <span>👑</span>
                  <span>Qualified Prestige Classes (Prerequisites Met)</span>
                </span>
                <span class="text-[10px] font-mono px-1.5 rounded bg-emerald-950/80 text-emerald-300 border border-emerald-600/60">${count} Classes</span>
              </div>
            `;
          } else if (item.priority === 3) {
            const count = matched.filter(m => m.priority === 3).length;
            headerTitle = `
              <div class="flex items-center justify-between py-1.5 px-2 text-[11px] font-bold text-amber-400 border-b border-amber-600/40 sticky top-0 bg-slate-950/95 z-10 backdrop-blur-sm shadow-sm rounded-lg mt-2.5 mb-1">
                <span class="flex items-center gap-1.5 text-amber-400">
                  <span>🔒</span>
                  <span>Other Prestige Classes (Prerequisites Not Met)</span>
                </span>
                <span class="text-[10px] font-mono px-1.5 rounded bg-amber-950/80 text-amber-300 border border-amber-700/60">${count} Classes</span>
              </div>
            `;
          }
          htmlOutput += headerTitle;
        }

        const typeBadge = isPrestige
          ? '<span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-950/80 text-amber-300 border border-amber-600/50">👑 Prestige Class</span>'
          : (isCustom 
              ? '<span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-indigo-950/80 text-indigo-300 border border-indigo-600/50">⚙️ Custom</span>'
              : '<span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-950/80 text-emerald-300 border border-emerald-600/50">🛡️ Base Class</span>');

        const babText = def.bab === 1.0 ? 'Full BAB (+1.0)' : (def.bab === 0.75 ? '3/4 BAB (+0.75)' : '1/2 BAB (+0.5)');
        const goodSaves = [];
        if (def.fort === 'good') goodSaves.push('Fort');
        if (def.ref === 'good') goodSaves.push('Ref');
        if (def.will === 'good') goodSaves.push('Will');
        const savesText = goodSaves.length === 3 ? 'All Good Saves' : (goodSaves.length > 0 ? `Good: ${goodSaves.join('/')}` : 'Poor Saves');


        let prereqHtml = '';
        if (prereqResult.hasPrereqs) {
          const prereqPills = prereqResult.checks.map(c => `
            <span class="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded bg-slate-900 border ${c.met ? 'border-emerald-600/40 text-emerald-300' : 'border-amber-600/40 text-amber-300'}">
              <span>${c.met ? '✅' : '⚠️'}</span>
              <span>${UI.escapeHtml(c.text)}</span>
              ${c.info ? `<span class="text-[10px] text-slate-400 font-mono">${UI.escapeHtml(c.info)}</span>` : ''}
            </span>
          `).join('');

          prereqHtml = `
            <div class="mt-1 pt-1 border-t border-slate-800/80 space-y-1">
              <div class="flex items-center justify-between text-[10px]">
                <span class="font-bold text-slate-400">Prerequisites:</span>
                <span class="${prereqResult.allMet ? 'text-emerald-400 font-bold' : 'text-amber-400 font-semibold'} text-[10px]">
                  ${prereqResult.allMet ? '✅ Qualified' : '⚠️ Prereqs Missing'}
                </span>
              </div>
              <div class="flex flex-wrap gap-1">
                ${prereqPills}
              </div>
            </div>
          `;
        }

        const cleanDesc = (def.description || def.shortDescription || '').replace(/<img[^>]*>/gi, '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

        htmlOutput += `
          <div ${selectAction} class="bg-slate-950/70 hover:bg-slate-900/90 border ${isSelected ? 'border-emerald-500 ring-1 ring-emerald-500/50 bg-emerald-950/20' : 'border-slate-800 hover:border-slate-700'} rounded-lg p-2.5 transition space-y-1.5 cursor-pointer group">
            <div class="flex flex-wrap items-center justify-between gap-1.5">
              <div class="flex items-center gap-2">
                <span class="text-base">${isPrestige ? '👑' : (isCustom ? '⚙️' : '🛡️')}</span>
                <div>
                  <div class="flex items-center gap-1.5 flex-wrap">
                    <span class="font-bold text-white text-xs group-hover:text-emerald-300 transition">${cName}</span>
                    ${typeBadge}
                    ${def.source ? `<span class="text-[10px] text-slate-400 bg-slate-900 px-1.5 rounded border border-slate-800 font-mono">${UI.escapeHtml(def.source)}</span>` : ''}
                  </div>
                  ${def.role ? `<div class="text-[10px] text-indigo-300">${def.role}</div>` : ''}
                </div>
              </div>

              <div class="flex items-center gap-1.5 flex-wrap" data-action="progression:noop-stop">
                ${isCustom ? `
                  <button type="button" data-action="progression:open-custom-class-modal" data-class-name="${String(cName || '').replace(/"/g, '&quot;')}" data-edit="true" class="px-2 py-1 rounded-lg bg-amber-950/80 hover:bg-amber-900 border border-amber-500/50 text-amber-200 hover:text-white font-bold text-[10px] shadow flex items-center gap-1 transition active:scale-95 cursor-pointer" title="Edit ${cName} template & level features">
                    <span>✏️</span>
                    <span>Edit</span>
                  </button>
                  <button type="button" data-action="progression:delete-custom-class" data-class-name="${String(cName || '').replace(/"/g, '&quot;')}" class="px-2 py-1 rounded-lg bg-rose-950/80 hover:bg-rose-900 border border-rose-500/50 text-rose-200 hover:text-white font-bold text-[10px] shadow flex items-center gap-1 transition active:scale-95 cursor-pointer" title="Delete custom class ${cName}">
                    <span>🗑️</span>
                  </button>
                ` : `
                  <button type="button" data-action="progression:open-custom-class-modal" data-class-name="${String(cName || '').replace(/"/g, '&quot;')}" data-edit="false" class="px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-emerald-500/40 text-emerald-300 hover:text-white font-bold text-[10px] shadow flex items-center gap-1 transition active:scale-95 cursor-pointer" title="Clone ${cName} as a template and customize its level features / bonus feats">
                    <span>📋</span>
                    <span>Clone / Variant</span>
                  </button>
                `}
                <button type="button" data-action="progression:toggle-class-prog" data-class-name="${String(cName || '').replace(/"/g, '&quot;')}" class="px-2.5 py-1 rounded-lg ${isProgExpanded ? 'bg-indigo-900 border-indigo-400 text-white ring-1 ring-indigo-400/50' : 'bg-indigo-950/80 hover:bg-indigo-900 border border-indigo-500/50 text-indigo-200 hover:text-white'} font-bold text-[11px] shadow flex items-center gap-1 transition active:scale-95 cursor-pointer" title="Show / hide ${cName} level progression table">
                  <span>📜</span>
                  <span>${isProgExpanded ? 'Hide Progression' : 'Show Progression'}</span>
                </button>
                ${isSelected ? `
                  <span class="text-[11px] font-bold text-emerald-400 bg-emerald-950/90 border border-emerald-600/70 px-2.5 py-1 rounded-lg flex items-center gap-1 shadow-sm select-none">
                    <span>✓</span>
                    <span>Selected Class</span>
                  </span>
                ` : levelCap.atCap ? `
                  <span class="text-[11px] font-bold text-rose-200 bg-rose-950/80 border border-rose-500/50 px-2.5 py-1 rounded-lg flex items-center gap-1 shadow-sm select-none" title="${UI.escapeAttr(cName)} has a maximum of ${levelCap.maxLevel} class levels">
                    <span>🔒</span>
                    <span>Max Level (${levelCap.taken}/${levelCap.maxLevel})</span>
                  </span>
                ` : `
                  <button type="button" data-action="progression:select-change-class-search" data-class-name="${String(cName || '').replace(/"/g, '&quot;')}" class="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] shadow flex items-center gap-1 transition active:scale-95 cursor-pointer">
                    <span>🎯</span>
                    <span>Select Class</span>
                  </button>
                `}
              </div>
            </div>

            <!-- Stats Bar -->
            <div class="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-300 pt-0.5 font-mono">
              <span class="px-1.5 rounded bg-slate-900 border border-slate-800 text-amber-300 font-bold">d${def.hd} HD</span>
              <span class="px-1.5 rounded bg-slate-900 border border-slate-800 text-sky-300">${babText}</span>
              <span class="px-1.5 rounded bg-slate-900 border border-slate-800 text-emerald-300">${savesText}</span>
              <span class="px-1.5 rounded bg-slate-900 border border-slate-800 text-purple-300">${def.skills || 2}+INT Skills</span>
            </div>

            ${cleanDesc ? `<p class="text-[10px] text-slate-400 leading-relaxed">${cleanDesc.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</p>` : ''}
            ${prereqHtml}
            ${isProgExpanded ? `<div data-action="progression:noop-stop">${generateClassProgressionHtml(cName, def)}</div>` : ''}
          </div>
        `;
      });

      resultsContainer.innerHTML = htmlOutput;
      resultsContainer.scrollTop = prevScroll;
    }

    window.setChangeClassFilterTab = setChangeClassFilterTab;
    window.selectChangeClassFromSearch = selectChangeClassFromSearch;
    window.filterChangeClassSearch = filterChangeClassSearch;

    function rollChangeClassHp(mode = 'avg') {
      const sel = document.getElementById('change-class-select');
      const hpInput = document.getElementById('change-class-hp-input');
      const hint = document.getElementById('change-class-hp-hint');
      if (!sel || !hpInput || currentChangeClassLevelIndex === null) return;

      const newClass = sel.value;
      const allDefs = getAvailableClassDefs();
      const def = allDefs[newClass] || DND35_CLASS_DEFS[newClass] || { hd: 8 };

      const conMod = (typeof RuleEngine !== 'undefined' && RuleEngine.getAbilityMod)
        ? RuleEngine.getAbilityMod(character.abilities?.con || 14)
        : Math.floor(((character.abilities?.con || 14) - 10) / 2);

      let dieRoll = Math.floor(def.hd / 2) + 1;

      if (mode === 'roll') {
        dieRoll = Math.floor(Math.random() * def.hd) + 1;
      } else if (mode === 'max') {
        dieRoll = def.hd;
      } else if (mode === 'avg') {
        dieRoll = Math.floor(def.hd / 2) + 1;
      }

      hpInput.value = dieRoll;
      const totalHpGain = Math.max(1, dieRoll + conMod);

      if (hint) {
        hint.innerHTML = `Hit Die (d${def.hd}): <b>${dieRoll}</b> + CON Mod (<b>${conMod >= 0 ? '+' + conMod : conMod}</b>) = <b class="text-emerald-400">+${totalHpGain} Total HP Gain</b>`;
      }

      if (mode === 'roll' && typeof showDiceTopToast === 'function') {
        showDiceTopToast({
          icon: '⚡',
          title: `Rolled Hit Die (d${def.hd})`,
          breakdown: `Rolled ${newClass} Hit Die (d${def.hd}) ➔ Result: ${dieRoll} (CON: ${conMod >= 0 ? '+' + conMod : conMod})`,
          total: `+${totalHpGain} HP`
        });
      }
    }

    function onChangeClassHpManualInput() {
      const hint = document.getElementById('change-class-hp-hint');
      const hpInput = document.getElementById('change-class-hp-input');
      const sel = document.getElementById('change-class-select');
      const val = parseInt(hpInput?.value, 10);
      if (!sel || isNaN(val)) return;

      const newClass = sel.value;
      const allDefs = getAvailableClassDefs();
      const def = allDefs[newClass] || DND35_CLASS_DEFS[newClass] || { hd: 8 };

      const conMod = (typeof RuleEngine !== 'undefined' && RuleEngine.getAbilityMod)
        ? RuleEngine.getAbilityMod(character.abilities?.con || 14)
        : Math.floor(((character.abilities?.con || 14) - 10) / 2);

      const totalHpGain = Math.max(1, val + conMod);
      if (hint) {
        hint.innerHTML = `Manual Hit Die: <b>${val}</b> (d${def.hd}) + CON Mod (<b>${conMod >= 0 ? '+' + conMod : conMod}</b>) = <b class="text-emerald-400">+${totalHpGain} Total HP Gain</b>`;
      }
    }

    function onChangeClassSelectChange(rerollHp = true) {
      const sel = document.getElementById('change-class-select');
      const preview = document.getElementById('change-class-preview-card');
      if (!sel || !preview || currentChangeClassLevelIndex === null) return;

      const newClass = sel.value;
      const allDefs = getAvailableClassDefs();
      const def = allDefs[newClass] || DND35_CLASS_DEFS[newClass] || { hd: 8, bab: 0.75, fort: 'poor', ref: 'poor', will: 'good', skills: 4 };
      const prog = character.levelProgression || [];

      // Calculate what class level this would be
      let classLvlCount = 0;
      for (let i = 0; i < currentChangeClassLevelIndex; i++) {
        if (prog[i].className === newClass) classLvlCount++;
      }
      const targetClassLvl = classLvlCount + 1;

      const autoData = (typeof RuleEngine !== 'undefined' && RuleEngine.getClassLevelFeatures)
        ? RuleEngine.getClassLevelFeatures(newClass, targetClassLvl)
        : { features: [] };
      const featList = autoData.features || [];

      const featBadges = featList.length > 0 
        ? featList.map(fName => {
            const cornerBadge = typeof getFeatPinCornerBadgeHtml === 'function' ? getFeatPinCornerBadgeHtml(fName) : '';
            return `<button type="button" data-action="progression:show-feat-detail" data-feat-name="${String(fName || '').replace(/"/g, '&quot;')}" class="relative inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-950 text-emerald-300 border border-emerald-600/80 hover:bg-emerald-900 transition cursor-pointer" title="View rule details"><span>✨</span><span class="pr-2">${fName}</span>${cornerBadge}</button>`;
          }).join(' ')
        : '<span class="text-slate-500 italic text-[10px]">No special class features or bonus feat selection.</span>';

      const fortLetter = (def.fort || 'poor')[0].toUpperCase();
      const refLetter = (def.ref || 'poor')[0].toUpperCase();
      const willLetter = (def.will || 'poor')[0].toUpperCase();
      const babLabel = def.bab === 1.0 ? 'Full (+1)' : (def.bab === 0.75 ? '3/4 Medium' : '1/2 Poor');

      preview.innerHTML = `
        <div class="flex items-center justify-between text-amber-300 font-bold border-b border-slate-800 pb-1">
          <span>${newClass} (Level ${targetClassLvl})</span>
          <span class="text-[10px] text-slate-400">HD: d${def.hd} | Skills: ${def.skills || 2}+INT</span>
        </div>
        <div class="grid grid-cols-2 gap-1.5 pt-1 text-[10px] text-slate-300">
          <div>BAB: <strong class="text-sky-300">${babLabel}</strong></div>
          <div>Saves: <strong class="text-emerald-300">F:${fortLetter} R:${refLetter} W:${willLetter}</strong></div>
        </div>
        <div class="pt-1 text-[10px]">
          <span class="text-slate-400 font-bold">Features Gained:</span>
          <div class="flex flex-wrap gap-1 mt-1">${featBadges}</div>
        </div>
      `;

      if (rerollHp) {
        const isFirstLvl = (currentChangeClassLevelIndex === 0);
        rollChangeClassHp(isFirstLvl ? 'max' : 'roll');
      }
    }

    function confirmChangeLevelClass() {
      if (currentChangeClassLevelIndex === null) return;
      const prog = character.levelProgression || [];
      const idx = currentChangeClassLevelIndex;
      if (idx < 0 || idx >= prog.length) return;

      const sel = document.getElementById('change-class-select');
      const autoChk = document.getElementById('change-class-auto-features');
      if (!sel) return;

      const newClass = sel.value;
      const allDefs = getAvailableClassDefs();
      const def = allDefs[newClass] || DND35_CLASS_DEFS[newClass] || { hd: 8, bab: 0.75, fort: 'poor', ref: 'poor', will: 'good', skills: 4 };
      const changeCap = getPickerClassLevelCap(newClass, allDefs[newClass], idx);
      if (changeCap.atCap) {
        warnClassAtMaxLevel(newClass, changeCap);
        return;
      }

      const conMod = (typeof RuleEngine !== 'undefined' && RuleEngine.getAbilityMod)
        ? RuleEngine.getAbilityMod(character.abilities?.con || 14)
        : Math.floor(((character.abilities?.con || 14) - 10) / 2);
      const intMod = (typeof RuleEngine !== 'undefined' && RuleEngine.getAbilityMod)
        ? RuleEngine.getAbilityMod(character.abilities?.int || 10)
        : Math.floor(((character.abilities?.int || 10) - 10) / 2);
      const isHuman = _raceSkillBonus(character);

      // Calculate old vs new HP difference if active (using pure die roll without double-counting CON)
      const oldHp = Number(prog[idx].hpGain) || 0;
      const manualHp = parseInt(document.getElementById('change-class-hp-input')?.value, 10);
      const rollHp = (idx === 0) ? def.hd : (Math.floor(Math.random() * def.hd) + 1);
      const fallbackHp = rollHp;
      const newHp = (!isNaN(manualHp) && manualHp > 0) ? manualHp : fallbackHp;
      const hpDiff = newHp - oldHp;

      const oldClass = prog[idx].className || '';
      const oldSpecialAbilities = Array.isArray(prog[idx].specialAbilities) ? [...prog[idx].specialAbilities] : [];
      const nextSkillPts = (idx === 0)
        ? Math.max(4, ((def.skills || 2) + intMod + isHuman) * 4)
        : Math.max(1, (def.skills || 2) + intMod + isHuman);

      let nextSpecialAbilities = Array.isArray(prog[idx].specialAbilities) ? [...prog[idx].specialAbilities] : [];
      let nextNotes = prog[idx].notes;
      if ((autoChk && autoChk.checked) || oldClass !== newClass) {
        let classLvlCount = 0;
        for (let i = 0; i <= idx; i++) {
          if ((i === idx ? newClass : prog[i].className) === newClass) classLvlCount++;
        }
        const autoData = (typeof RuleEngine !== 'undefined' && RuleEngine.getClassLevelFeatures)
          ? RuleEngine.getClassLevelFeatures(newClass, classLvlCount)
          : { features: [] };
        const autoFeatures = autoData.features || [];
        nextSpecialAbilities = [...autoFeatures];
        nextNotes = autoFeatures.length > 0 ? autoFeatures.join(', ') : `Updated to ${newClass}`;
      }

      const statSel = document.getElementById('change-class-stat-select');
      const newStatChoice = (statSel?.value || '').trim() || null;
      const statDef = newStatChoice ? STAT_KEYS.find(k => k.key === newStatChoice) : null;

      const usedStore = (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function');
      if (usedStore) {
        CharStore.dispatch({
          type: 'progression/updateLevelRow',
          payload: {
            mode: 'setClass',
            levelIndex: idx,
            className: newClass,
            hd: `d${def.hd}`,
            hpGain: newHp,
            skillPts: nextSkillPts,
            bab: def.bab >= 1.0 ? 1 : 0,
            fort: (def.fort === 'good') ? 1 : 0,
            ref: (def.ref === 'good') ? 1 : 0,
            will: (def.will === 'good') ? 1 : 0,
            specialAbilities: nextSpecialAbilities,
            notes: nextNotes,
            statKey: newStatChoice,
            statLabel: statDef ? statDef.label : (newStatChoice ? newStatChoice.toUpperCase() : '')
          },
          meta: { label: `Update Level ${idx + 1} (${newClass})` }
        });
      } else {
        prog[idx].className = newClass;
        prog[idx].hd = `d${def.hd}`;
        prog[idx].hpGain = newHp;
        prog[idx].skillPts = nextSkillPts;
        prog[idx].bab = def.bab >= 1.0 ? 1 : 0;
        prog[idx].fort = (def.fort === 'good') ? 1 : 0;
        prog[idx].ref = (def.ref === 'good') ? 1 : 0;
        prog[idx].will = (def.will === 'good') ? 1 : 0;
        if (prog[idx].active !== false && character.hp) {
          if (character.hp.baseMax === undefined) character.hp.baseMax = (Number(character.hp.max) || 44) - (Number(character.hp.conBonusHp) || 0);
          character.hp.baseMax = Math.max(1, (Number(character.hp.baseMax) || 1) + hpDiff);
          character.hp.max = Math.max(1, (Number(character.hp.baseMax) || 1) + (Number(character.hp.conBonusHp) || 0));
          character.hp.current = Math.min(character.hp.max, Math.max(1, (Number(character.hp.current) || 1) + hpDiff));
        }
        prog[idx].specialAbilities = nextSpecialAbilities;
        prog[idx].notes = nextNotes;
        const oldStatChoice = getLevelStatIncrease(prog[idx]);
        if (newStatChoice !== oldStatChoice) {
          if (prog[idx].active !== false && character.baseAbilities) {
            if (oldStatChoice && typeof character.baseAbilities[oldStatChoice] === 'number') {
              character.baseAbilities[oldStatChoice] = Math.max(1, character.baseAbilities[oldStatChoice] - 1);
            }
            if (newStatChoice && typeof character.baseAbilities[newStatChoice] === 'number') {
              character.baseAbilities[newStatChoice] = character.baseAbilities[newStatChoice] + 1;
            }
          }
          prog[idx].statIncreased = newStatChoice;
          if (!Array.isArray(prog[idx].feats)) prog[idx].feats = [];
          prog[idx].feats = prog[idx].feats.filter(f => {
            const str = String(f).toLowerCase();
            return !str.includes('+1 stat') && !str.includes('stat:');
          });
          if (newStatChoice) {
            prog[idx].feats.push(`+1 Stat: ${statDef ? statDef.label : newStatChoice.toUpperCase()}`);
          }
        }
      }

      closeChangeLevelClassModal();
      if (typeof window.pruneOrphanedLevelAbilitiesAndFeats === 'function') {
        window.pruneOrphanedLevelAbilitiesAndFeats(character, { specialAbilities: oldSpecialAbilities });
      }
      recalculateCharacterClassSummary();
      if (!usedStore) saveStateToStorage(true);
      renderLevelProgression();
      renderAll();
    }

    // Level Up button & quick progression row helper:
    // 1) If an unactivated planned level exists, advance (activate) the next planned level instead of adding a new row.
    // 2) If all planned levels are active and the last class has not reached its cap, add & activate the next level of that class.
    // 3) If the last class is at its max level, warn and open the Level-Up class selection modal.
    function addNewLevelRowToProgression(chosenClass = null) {
      const prog = character.levelProgression || [];
      const firstInactiveIdx = prog.findIndex(p => p && p.active === false);
      if (!chosenClass && firstInactiveIdx !== -1) {
        const nextPlanned = prog[firstInactiveIdx];
        toggleLevelActive(firstInactiveIdx);
        if (typeof showDiceTopToast === 'function') {
          showDiceTopToast({
            icon: '⭐',
            title: 'Level Up Applied',
            breakdown: `Level ${nextPlanned.level || (firstInactiveIdx + 1)} (${nextPlanned.className || 'Class'}) is now active.`
          });
        } else if (typeof showToast === 'function') {
          showToast(`Level ${nextPlanned.level || (firstInactiveIdx + 1)} (${nextPlanned.className || 'Class'}) activated.`, 'success');
        }
        return;
      }

      const nextLvl = prog.length + 1;
      const defaultClass = (character.classes?.split(' ')[0]) || (character.levelProgression?.[0]?.className) || 'Fighter';
      const lastClass = prog.length > 0 ? prog[prog.length - 1].className : defaultClass;
      const targetClass = chosenClass || lastClass;

      const def = (typeof getAvailableClassDefs === 'function' ? getAvailableClassDefs()[targetClass] : null)
        || (typeof RuleEngine !== 'undefined' && RuleEngine.getClassDef ? RuleEngine.getClassDef(targetClass) : null)
        || (typeof DND35_CLASS_DEFS !== 'undefined' && DND35_CLASS_DEFS[targetClass] ? DND35_CLASS_DEFS[targetClass] : null)
        || { hd: 8, bab: 0.75, fort: 'poor', ref: 'poor', will: 'good', skills: 4 };

      const addCap = getPickerClassLevelCap(targetClass, def);
      if (addCap && addCap.atCap) {
        warnClassAtMaxLevel(targetClass, addCap);
        if (!chosenClass && typeof openLevelUpModal === 'function') {
          openLevelUpModal(false);
        }
        return;
      }

      const conMod = (typeof RuleEngine !== 'undefined' && RuleEngine.getAbilityMod)
        ? RuleEngine.getAbilityMod(character.abilities?.con || 14)
        : Math.floor(((character.abilities?.con || 14) - 10) / 2);
      const intMod = (typeof RuleEngine !== 'undefined' && RuleEngine.getAbilityMod)
        ? RuleEngine.getAbilityMod(character.abilities?.int || 10)
        : Math.floor(((character.abilities?.int || 10) - 10) / 2);
      const isHuman = _raceSkillBonus(character);

      let classLvlSoFar = 0;
      prog.forEach(p => { if (p.className === targetClass) classLvlSoFar++; });
      const targetClassLvl = classLvlSoFar + 1;

      // D&D 3.5e RAW: 1. Seviye maksimum Can Zarı alır (PHB s. 22); sonraki seviyelerde yeni can zarı yuvarlanır
      const rollHp = (nextLvl === 1) ? def.hd : (Math.floor(Math.random() * def.hd) + 1);
      const hpGain = rollHp;
      const skillPts = (nextLvl === 1)
        ? Math.max(4, ((def.skills || 2) + intMod + isHuman) * 4)
        : Math.max(1, (def.skills || 2) + intMod + isHuman);

      const prospectiveProg = [...prog, { className: targetClass, hd: `d${def.hd}`, hpGain, active: true }];
      const prospectiveSummary = (typeof RuleEngine !== 'undefined' && RuleEngine.calculateProgression)
        ? RuleEngine.calculateProgression(prospectiveProg, { system: character.settings?.babSaveSystem || 'standard', isHuman, intMod, character })
        : null;

      const bab = prospectiveSummary ? prospectiveSummary.baseBab : (def.bab >= 1.0 ? 1 : 0);
      const fort = prospectiveSummary ? prospectiveSummary.baseSaves.fort : (def.fort === 'good' ? 2 : 0);
      const ref = prospectiveSummary ? prospectiveSummary.baseSaves.ref : (def.ref === 'good' ? 2 : 0);
      const will = prospectiveSummary ? prospectiveSummary.baseSaves.will : (def.will === 'good' ? 2 : 0);

      const autoData = (typeof RuleEngine !== 'undefined' && RuleEngine.getClassLevelFeatures)
        ? RuleEngine.getClassLevelFeatures(targetClass, targetClassLvl)
        : { features: [] };
      const autoFeatures = autoData.features || [];

      const rowFeats = [];
      let statIncreased = null;

      const newRowActive = (firstInactiveIdx === -1);
      const newRowObj = {
        level: nextLvl,
        active: newRowActive,
        className: targetClass,
        hd: `d${def.hd}`,
        hpGain,
        bab,
        fort,
        ref,
        will,
        skillPts,
        feats: rowFeats,
        specialAbilities: [...autoFeatures],
        statIncreased: statIncreased,
        notes: autoFeatures.length > 0 ? autoFeatures.join(', ') : (newRowActive ? `${targetClass} level added` : `Planned ${targetClass} level`)
      };

      const usedStore = (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function');
      if (usedStore) {
        CharStore.dispatch({
          type: 'progression/updateLevelRow',
          payload: { mode: 'add', row: newRowObj },
          meta: { label: `Add Planned Level ${nextLvl} (${targetClass})` }
        });
      } else {
        prog.push(newRowObj);
      }

      recalculateCharacterClassSummary();
      if (!usedStore) saveStateToStorage(true);
      renderLevelProgression();
      renderAll();
    }

    function safeEscapeHtml(str) {
      if (str === null || str === undefined) return '';
      return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }

    function toggleNpcLevelProgression() {
      window._showNpcLevelProgression = !window._showNpcLevelProgression;
      renderLevelProgression();
      renderCoreFeatsAndSpecialAbilities();
    }

    let _coreFeatsAccordionOpen = false; // Closed by default

    function toggleCoreFeatsAccordion() {
      _coreFeatsAccordionOpen = !_coreFeatsAccordionOpen;
      renderCoreFeatsAndSpecialAbilities();
    }

    function renderCoreFeatsAndSpecialAbilities() {
      const container = document.getElementById('core-feats-abilities-container');
      if (!container) return;

      if (!character) {
        container.innerHTML = '';
        return;
      }

      // Collect all feats
      const featMap = new Map();
      (character.feats || []).forEach(f => {
        if (!f) return;
        const name = typeof f === 'string' ? f : (f.name || '');
        if (!name.trim()) return;
        const clean = name.trim();
        const lower = clean.toLowerCase();
        if (!featMap.has(lower)) {
          featMap.set(lower, {
            name: clean,
            category: typeof f === 'object' ? (f.category || 'Feat') : 'Feat',
            benefit: typeof f === 'object' ? (f.benefit || f.desc || '') : '',
            source: typeof f === 'object' ? (f.source || '') : ''
          });
        }
      });

      // Bonus feats granted by data (race / template / class feature / item): shown as read-only chips marked with their source.
      if (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getGrantedFeatList === 'function') {
        RuleEngine.getGrantedFeatList(character).forEach(gf => {
          const lower = String(gf.name || '').toLowerCase();
          if (lower && !featMap.has(lower)) {
            featMap.set(lower, { name: gf.name, category: gf.source ? `Bonus Feat: ${gf.source}` : 'Bonus Feat', benefit: gf.benefit || '', source: gf.source || '', granted: true });
          }
        });
      }

      // Also harvest feats from levelProgression if any
      (character.levelProgression || []).forEach(p => {
        (p.feats || []).forEach(fn => {
          if (!fn || typeof fn !== 'string' || !fn.trim()) return;
          const clean = fn.replace(/^[🌟🎖️⚔️⚠️🔮💪🧬✨\s]+(\[.*?\])?\s*/, '').trim();
          const lower = clean.toLowerCase();
          if (lower && !featMap.has(lower)) {
            featMap.set(lower, {
              name: clean,
              category: 'Level Feat',
              benefit: '',
              source: `Level ${p.level || '?'}`
            });
          }
        });
      });

      // Feats granted by race, templates and domains (not picked in a level slot)
      if (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getGrantedFeats === 'function') {
        const GRANT_CATEGORY = { template: 'Template', race: 'Racial', domain: 'Domain' };
        RuleEngine.getGrantedFeats(character).forEach(g => {
          const lower = g.name.toLowerCase();
          if (featMap.has(lower)) return;
          featMap.set(lower, {
            name: g.name,
            category: GRANT_CATEGORY[g.grantSource] || 'Granted Feat',
            benefit: '',
            source: g.source || ''
          });
        });
      }

      const featsList = Array.from(featMap.values());

      // Collect all special abilities
      const abilityMap = new Map();
      (character.specialAbilities || []).forEach(a => {
        if (!a) return;
        const name = typeof a === 'string' ? a : (a.name || '');
        if (!name.trim()) return;
        const clean = name.trim();
        const lower = clean.toLowerCase();
        if (!abilityMap.has(lower)) {
          abilityMap.set(lower, {
            name: clean,
            type: typeof a === 'object' ? (a.type || '') : '',
            benefit: typeof a === 'object' ? (a.benefit || a.desc || '') : '',
            source: typeof a === 'object' ? (a.source || '') : ''
          });
        }
      });

      // Also harvest class features from levelProgression if any
      (character.levelProgression || []).forEach(p => {
        (p.classFeatures || []).forEach(cf => {
          if (!cf || typeof cf !== 'string' || !cf.trim()) return;
          const clean = cf.replace(/^[🌟🎖️⚔️⚠️🔮💪🧬✨\s]+(\[.*?\])?\s*/, '').trim();
          const lower = clean.toLowerCase();
          if (lower && !abilityMap.has(lower)) {
            abilityMap.set(lower, {
              name: clean,
              type: 'Ex',
              benefit: '',
              source: `${p.className || 'Class'} Level ${p.level || '?'}`
            });
          }
        });
      });

      const abilitiesList = Array.from(abilityMap.values());
      const isOpen = _coreFeatsAccordionOpen === true;

      // Check for Companion Capability or Existing Companion (ADR-058 Faz 1b)
      let companionCardHtml = '';
      const activeProgComp = (window.CharStore && typeof window.CharStore.getActiveCompanion === 'function')
        ? window.CharStore.getActiveCompanion(character)
        : (Array.isArray(character.companions) ? character.companions.find(c => c && c.baseMonsterId) : null);
      const hasCompanion = Boolean(activeProgComp && activeProgComp.baseMonsterId);
      const isEligible = typeof window.isCharacterCompanionEligible === 'function'
        ? window.isCharacterCompanionEligible(character)
        : false;

      if (hasCompanion) {
        const sheetCompList = window.CharStore?.getSheet?.()?.companions?.list;
        const stats = (Array.isArray(sheetCompList) && sheetCompList.find(s => String(s.id) === String(activeProgComp.id)))
          || (window.RuleEngine && typeof window.RuleEngine.calculateCompanionStats === 'function'
            ? window.RuleEngine.calculateCompanionStats(character, activeProgComp)
            : null);

        if (stats) {
          const typeLabel = stats.type === 'familiar' ? 'Familiar'
            : (stats.type === 'special_mount' ? 'Special Mount'
              : (stats.type === 'fiendish_servant' ? 'Fiendish Servant' : 'Animal Companion'));
          const icon = stats.type === 'familiar' ? '🦉'
            : (stats.type === 'special_mount' ? '🐎'
              : (stats.type === 'fiendish_servant' ? '🦇' : '🐺'));
          const allProgComps = Array.isArray(character.companions) ? character.companions.filter(c => c && c.baseMonsterId) : [];
          const progSwitcherHtml = allProgComps.length > 1 ? `
            <div class="flex items-center gap-1 flex-wrap pb-1">
              ${allProgComps.map(c => {
                const isAct = String(c.id) === String(activeProgComp.id);
                const cIcon = (c.entityKind || c.type) === 'familiar' ? '🦉'
                  : ((c.entityKind || c.type) === 'special_mount' ? '🐎'
                    : ((c.entityKind || c.type) === 'fiendish_servant' ? '🦇' : '🐺'));
                return `<button type="button" data-action="progression:select-companion" data-comp-id="${UI.escapeAttr(c.id)}" class="ui-btn-xs h-5 px-2 rounded-full text-[10px] font-bold border transition cursor-pointer ${isAct ? 'bg-amber-600 text-white border-amber-400 shadow' : 'bg-slate-950 text-slate-300 border-slate-700 hover:border-amber-500/60'}">${cIcon} ${safeEscapeHtml(c.name || c.baseMonsterId)}</button>`;
              }).join('')}
            </div>
          ` : '';

          const progInfo = stats.progression || null;
          const pendingBadges = [];
          if (progInfo && progInfo.supportsProgression) {
            if (progInfo.pendingAbility > 0) pendingBadges.push(`<span class="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-amber-950/80 text-amber-300 border border-amber-600/60">+${progInfo.pendingAbility} Ability</span>`);
            if (progInfo.pendingFeats > 0) pendingBadges.push(`<span class="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-purple-950/80 text-purple-300 border border-purple-600/60">${progInfo.pendingFeats} Feat${progInfo.pendingFeats > 1 ? 's' : ''}</span>`);
            if (progInfo.skillLeft > 0) pendingBadges.push(`<span class="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-sky-950/80 text-sky-300 border border-sky-600/60">${progInfo.skillLeft} Skill Pts</span>`);
            if (progInfo.pendingTricks > 0) pendingBadges.push(`<span class="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-950 text-slate-300 border border-slate-700">${progInfo.pendingTricks} Tricks</span>`);
            if (pendingBadges.length === 0) pendingBadges.push('<span class="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-emerald-950/80 text-emerald-300 border border-emerald-700/60">✓ HD Choices Complete</span>');
          }
          const chosenFeatSummary = (progInfo && Array.isArray(progInfo.chosenFeats) && progInfo.chosenFeats.length > 0)
            ? progInfo.chosenFeats.map(f => UI.escapeHtml(f.name)).join(', ')
            : 'None yet';
          const topSkillsSummary = Array.isArray(stats.skills)
            ? stats.skills.slice(0, 4).map(sk => `${UI.escapeHtml(sk.name)} ${sk.total >= 0 ? '+' : ''}${sk.total}`).join(' • ')
            : '';
          const allTricksSummary = progInfo
            ? [...(progInfo.tricks || []), ...(progInfo.customTricks || [])].map(t => UI.escapeHtml(t)).join(', ')
            : '';

          companionCardHtml = `
            <div class="mt-3.5 border border-amber-500/40 rounded-xl bg-slate-900/90 p-3 shadow-md space-y-2">
              ${progSwitcherHtml}
              <!-- Header: 🐾 Name & Animal (Type) - [Feats] [Skills] [Manage] [Dismiss] -->
              <div class="flex items-center justify-between border-b border-slate-800 pb-2 gap-2 flex-wrap">
                <div class="flex items-center gap-2 min-w-0">
                  <span class="text-base shrink-0">${icon}</span>
                  <div class="flex items-center gap-1.5 flex-wrap min-w-0">
                    <span class="text-xs font-black text-amber-300 truncate">${safeEscapeHtml(stats.customName)}</span>
                    <span class="text-[10px] text-slate-400 font-mono truncate">(${safeEscapeHtml(stats.baseName)} • ${typeLabel})</span>
                    <span class="text-[10px] font-mono font-bold px-1.5 rounded bg-amber-950 text-amber-300 border border-amber-700/60">${stats.totalHd} HD</span>
                    ${stats.isCustomV3 ? '<span class="text-[10px] font-mono font-bold px-1.5 rounded bg-purple-950 text-purple-300 border border-purple-700/60">⚒️ V3 Custom</span>' : ''}
                    ${pendingBadges.join('')}
                  </div>
                </div>
                <div class="flex items-center gap-1.5 shrink-0 flex-wrap">
                  ${progInfo && progInfo.supportsProgression ? `
                    <button type="button" data-action="progression:open-companion-modal" data-tab="feats" class="ui-btn-xs h-6 px-2 text-[10px] font-bold text-purple-300 hover:text-white bg-slate-950 hover:bg-slate-800 rounded border border-purple-600/50 transition cursor-pointer">
                      <span>🎖️</span>
                      <span>Feats &amp; Ability</span>
                    </button>
                    <button type="button" data-action="progression:open-companion-modal" data-tab="skills" class="ui-btn-xs h-6 px-2 text-[10px] font-bold text-sky-300 hover:text-white bg-slate-950 hover:bg-slate-800 rounded border border-sky-600/50 transition cursor-pointer">
                      <span>🎯</span>
                      <span>Skills &amp; Tricks</span>
                    </button>
                  ` : ''}
                  <button type="button" data-action="progression:open-companion-modal" data-tab="overview" class="ui-btn-xs h-6 px-2 text-[10px] font-bold text-amber-300 hover:text-white bg-slate-950 hover:bg-slate-800 rounded border border-amber-600/50 transition cursor-pointer">
                    <span>⚙️</span>
                    <span>Manage</span>
                  </button>
                  <button type="button" data-action="progression:dismiss-companion" class="ui-btn-xs h-6 px-2 text-[10px] font-bold text-rose-400 hover:text-white bg-slate-950 hover:bg-rose-900/70 rounded border border-rose-800/60 transition cursor-pointer" title="Dismiss companion">
                    <span>✕</span>
                    <span>Dismiss</span>
                  </button>
                </div>
              </div>

              <!-- Line 1: HP, AC, Speed, Initiative/BAB -->
              <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
                <div class="bg-slate-950/70 p-1.5 rounded-lg border border-slate-800/80">
                  <span class="text-[10px] uppercase font-bold text-slate-400 block">Hit Points</span>
                  <span class="font-bold text-emerald-400">${stats.hp.current} / ${stats.hp.max}</span>
                </div>
                <div class="bg-slate-950/70 p-1.5 rounded-lg border border-slate-800/80">
                  <span class="text-[10px] uppercase font-bold text-slate-400 block">Armor Class</span>
                  <span class="font-bold text-amber-300">${stats.ac.total}</span>
                  <span class="text-[10px] text-slate-500 font-normal">T ${stats.ac.touch} • FF ${stats.ac.flatFooted}</span>
                </div>
                <div class="bg-slate-950/70 p-1.5 rounded-lg border border-slate-800/80">
                  <span class="text-[10px] uppercase font-bold text-slate-400 block">Speed &amp; BAB</span>
                  <span class="font-bold text-sky-300">${stats.speed.land} ft</span>
                  <span class="text-[10px] text-slate-500 font-normal">BAB +${stats.bab}</span>
                </div>
                <div class="bg-slate-950/70 p-1.5 rounded-lg border border-slate-800/80">
                  <span class="text-[10px] uppercase font-bold text-slate-400 block">Saves (F / R / W)</span>
                  <span class="font-bold text-purple-300">+${stats.saves.fort} / +${stats.saves.ref} / +${stats.saves.will}</span>
                </div>
              </div>

              <!-- Line 2: Ability Scores -->
              <div class="bg-slate-950/70 px-2.5 py-1.5 rounded-lg border border-slate-800/80 flex items-center justify-between text-[11px] font-mono flex-wrap gap-2">
                <div><strong class="text-slate-400">STR</strong> <span class="text-white font-bold">${stats.abilities.str}</span> <span class="text-amber-400 font-semibold">(+${stats.abilityMods.str})</span></div>
                <div><strong class="text-slate-400">DEX</strong> <span class="text-white font-bold">${stats.abilities.dex}</span> <span class="text-amber-400 font-semibold">(+${stats.abilityMods.dex})</span></div>
                <div><strong class="text-slate-400">CON</strong> <span class="text-white font-bold">${stats.abilities.con}</span> <span class="text-amber-400 font-semibold">(+${stats.abilityMods.con})</span></div>
                <div><strong class="text-slate-400">INT</strong> <span class="text-white font-bold">${stats.abilities.int}</span></div>
                <div><strong class="text-slate-400">WIS</strong> <span class="text-white font-bold">${stats.abilities.wis}</span> <span class="text-amber-400 font-semibold">(+${stats.abilityMods.wis})</span></div>
                <div><strong class="text-slate-400">CHA</strong> <span class="text-white font-bold">${stats.abilities.cha}</span></div>
              </div>

              <!-- Line 3: Attacks & Damage + Progression Summary -->
              <div class="bg-slate-950/70 px-2.5 py-1.5 rounded-lg border border-slate-800/80 space-y-1 text-xs">
                <div class="flex items-center gap-1.5 flex-wrap">
                  <span class="text-[10px] font-bold text-amber-400 uppercase">Natural Attacks:</span>
                  ${stats.attacks.map(atk => `<span class="font-mono text-white font-bold bg-slate-900 px-2 py-0.5 rounded border border-slate-700">${safeEscapeHtml(atk.name)} ${atk.formattedAttack} (${atk.formattedDamage})</span>`).join(' ')}
                </div>
                ${progInfo && progInfo.supportsProgression ? `
                  <div class="text-[10px] text-slate-400 flex flex-wrap gap-2 pt-0.5 border-t border-slate-800/70">
                    <span><strong class="text-purple-300">HD Feats:</strong> ${chosenFeatSummary}</span>
                    ${topSkillsSummary ? `<span><strong class="text-sky-300">Skills:</strong> <span class="font-mono">${topSkillsSummary}</span></span>` : ''}
                    ${progInfo.trickCap > 0 ? `<span><strong class="text-emerald-300">Tricks (${progInfo.tricksCount}/${progInfo.trickCap}):</strong> ${allTricksSummary || 'None'}</span>` : ''}
                  </div>
                ` : ''}
              </div>

              <!-- Line 4: Special Qualities & Tricks -->
              <div class="flex items-center gap-1.5 text-[10px] text-slate-300 flex-wrap pt-0.5">
                <span class="text-[10px] font-bold text-purple-400 uppercase">Traits &amp; Tricks:</span>
                ${[...stats.specialAbilities, ...stats.monsterFeats, stats.bonusTricks ? `${stats.bonusTricks} Bonus Tricks` : null, stats.masterBonusText].filter(Boolean).map(t => `<span class="px-2 py-0.5 rounded bg-slate-950 border border-slate-800 text-slate-300 font-medium">${safeEscapeHtml(t)}</span>`).join('')}
              </div>
            </div>
          `;
        }
      } else if (isEligible) {
        companionCardHtml = `
          <div class="mt-3.5 border border-dashed border-amber-600/50 rounded-xl bg-slate-950/40 p-2.5 flex items-center justify-between gap-2 flex-wrap">
            <div class="flex items-center gap-2">
              <span class="text-lg">🐾</span>
              <div>
                <span class="text-xs font-bold text-amber-300 block">Animal Companion / Familiar / Mount Available</span>
                <span class="text-[10px] text-slate-400">Character is eligible to bind an animal companion, summon a familiar, or call a paladin war mount.</span>
              </div>
            </div>
            <button type="button" data-action="progression:open-companion-modal" class="ui-btn-xs h-7 px-3 bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs rounded-lg transition shadow flex items-center gap-1.5 cursor-pointer">
              <span>➕</span>
              <span>Select Companion</span>
            </button>
          </div>
        `;
      } else {
        companionCardHtml = `
          <div class="mt-3.5 border border-dashed border-slate-800 rounded-xl bg-slate-950/40 p-2.5 flex items-center justify-between gap-2 flex-wrap">
            <div class="flex items-center gap-2">
              <span class="text-base">🔒</span>
              <div>
                <span class="text-xs font-bold text-slate-400 block">Companion &amp; Mount Locked (Prerequisites Not Met)</span>
                <span class="text-[10px] text-slate-500">Add a required feat or class feature (<strong class="text-amber-400/90">Animal Companion</strong>, <strong class="text-purple-400/90">Summon Familiar</strong>, <strong class="text-sky-400/90">Special Mount</strong>, <strong class="text-amber-300/90">Obtain Familiar</strong>, or <strong class="text-emerald-400/90">Wild Cohort</strong>) first to bind a companion.</span>
              </div>
            </div>
          </div>
        `;
      }

      container.innerHTML = `
        <div class="border border-slate-800 rounded-xl overflow-hidden bg-slate-900/60 shadow mt-4">
          <!-- Akordeon Başlık Çubuğu -->
          <div data-action="progression:toggle-core-feats-accordion" class="bg-slate-900 hover:bg-slate-800/80 px-3.5 py-2.5 flex items-center justify-between gap-3 cursor-pointer transition select-none">
            <div class="flex items-center gap-2.5 flex-wrap">
              <span class="text-base">🎖️</span>
              <span class="text-xs font-black text-amber-400 uppercase tracking-wide">FEATS &amp; SPECIAL ABILITIES SHOWCASE</span>
              <div class="flex items-center gap-1.5">
                <span class="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-amber-950 text-amber-300 border border-amber-700/60">${featsList.length} Feats</span>
                <span class="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-purple-950 text-purple-300 border border-purple-700/60">${abilitiesList.length} Abilities</span>
              </div>
            </div>
            <div class="flex items-center gap-2">
              ${character?.isNpc ? `
                <button type="button" data-action="progression:open-npc-statblock" data-tab="feats" class="text-[11px] font-bold bg-amber-600/90 hover:bg-amber-500 text-white px-2.5 py-0.5 rounded-lg transition shadow-sm flex items-center gap-1 active:scale-95 cursor-pointer" title="Edit in Statblock Studio">
                  <span>⚡</span>
                  <span>Studio</span>
                </button>
              ` : ''}
              <span class="text-xs text-slate-400 font-mono transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}">▼</span>
            </div>
          </div>

          <!-- Akordeon Gövdesi (Açılır / Kapanır) -->
          <div class="${isOpen ? 'block' : 'hidden'} p-3.5 border-t border-slate-800/80 bg-slate-950/60">
            <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <!-- SOL: FEATS SHOWCASE -->
              <div class="bg-slate-900/80 border border-slate-800 rounded-xl p-3 space-y-2 flex flex-col justify-between">
                <div>
                  <div class="flex items-center justify-between border-b border-slate-800/80 pb-2 mb-2">
                    <div class="flex items-center gap-1.5">
                      <span class="text-sm">🎖️</span>
                      <span class="text-xs font-bold text-amber-300 uppercase tracking-wide">Acquired Feats</span>
                    </div>
                    <span class="text-[10px] text-slate-400 font-normal">From levels, race and templates</span>
                  </div>
                  <div class="flex flex-wrap gap-1.5 min-h-[40px] items-start">
                    ${featsList.length > 0 ? featsList.map(f => {
                      const safeTip = UI.escapeAttr((f.name || '') + ' — Click for rule details');
                      const catBadge = f.category && f.category !== 'Feat' ? `<span class="text-[10px] opacity-75 font-normal">(${safeEscapeHtml(f.category)})</span>` : '';
                      const isBoonFeat = Boolean(f.isHomebrewBoon || /\[Homebrew\]|^Homebrew:/i.test(f.name || ''));
                      const cleanBoonName = String(f.name || '').replace(/^\[Homebrew\]\s*/i, '').replace(/^Homebrew:\s*/i, '').trim();
                      return `
                        <button type="button" data-action="${isBoonFeat ? 'entity:inspect' : 'progression:show-feat-detail'}" ${isBoonFeat ? `data-entity-kind="boon" data-entity-name="${UI.escapeAttr(cleanBoonName || f.name || '')}"` : `data-feat-name="${UI.escapeAttr(f.name || '')}" data-feat-type="feat"`} title="${safeTip}" class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-indigo-950/80 hover:bg-indigo-900 text-indigo-200 border border-indigo-600/60 hover:border-indigo-400 shadow-sm transition active:scale-95 cursor-pointer text-left">
                          <span class="text-amber-400 shrink-0">🎖️</span>
                          <span class="truncate max-w-[170px]">${safeEscapeHtml(f.name)}</span>
                          ${catBadge}
                        </button>
                      `;
                    }).join('') : `
                      <div class="py-3 text-center text-slate-500 text-xs italic w-full">
                        No feats recorded.
                      </div>
                    `}
                  </div>
                </div>
              </div>

              <!-- SAĞ: SPECIAL ABILITIES SHOWCASE -->
              <div class="bg-slate-900/80 border border-slate-800 rounded-xl p-3 space-y-2 flex flex-col justify-between">
                <div>
                  <div class="flex items-center justify-between border-b border-slate-800/80 pb-2 mb-2">
                    <div class="flex items-center gap-1.5">
                      <span class="text-sm">⚡</span>
                      <span class="text-xs font-bold text-purple-300 uppercase tracking-wide">Special Abilities &amp; Racial Traits</span>
                    </div>
                    <span class="text-[10px] text-slate-400 font-normal">Ex, Su, Sp &amp; Racial</span>
                  </div>
                  <div class="flex flex-wrap gap-1.5 min-h-[40px] items-start">
                    ${abilitiesList.length > 0 ? abilitiesList.map(a => {
                      const safeTip = UI.escapeAttr((a.name || '') + ' — Click for rule details');
                      let typeBadge = '';
                      let borderCls = 'border-purple-600/60 hover:border-purple-400 text-purple-200 bg-purple-950/80 hover:bg-purple-900';
                      const tUpper = (a.type || '').toUpperCase();
                      if (tUpper === 'EX') {
                        typeBadge = '<span class="text-[10px] px-1 rounded font-mono font-bold bg-amber-900/80 text-amber-300 border border-amber-600/50">Ex</span>';
                        borderCls = 'border-amber-600/50 hover:border-amber-400 text-amber-200 bg-amber-950/60 hover:bg-amber-900/80';
                      } else if (tUpper === 'SU') {
                        typeBadge = '<span class="text-[10px] px-1 rounded font-mono font-bold bg-purple-900/80 text-purple-300 border border-purple-600/50">Su</span>';
                        borderCls = 'border-purple-600/50 hover:border-purple-400 text-purple-200 bg-purple-950/70 hover:bg-purple-900/80';
                      } else if (tUpper === 'SP') {
                        typeBadge = '<span class="text-[10px] px-1 rounded font-mono font-bold bg-sky-900/80 text-sky-300 border border-sky-600/50">Sp</span>';
                        borderCls = 'border-sky-600/50 hover:border-sky-400 text-sky-200 bg-sky-950/70 hover:bg-sky-900/80';
                      } else if (a.type) {
                        typeBadge = `<span class="text-[10px] px-1 rounded font-mono font-bold bg-emerald-900/80 text-emerald-300 border border-emerald-600/50">${safeEscapeHtml(a.type)}</span>`;
                      }
                      return `
                        <button type="button" data-action="progression:show-feat-detail" data-feat-name="${UI.escapeAttr(a.name || '')}" data-feat-type="ability" title="${safeTip}" class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold border shadow-sm transition active:scale-95 cursor-pointer text-left ${borderCls}">
                          <span class="shrink-0">⚡</span>
                          <span class="truncate max-w-[170px]">${safeEscapeHtml(a.name)}</span>
                          ${typeBadge}
                        </button>
                      `;
                    }).join('') : `
                      <div class="py-3 text-center text-slate-500 text-xs italic w-full">
                        No special abilities recorded.
                      </div>
                    `}
                  </div>
                </div>
              </div>
            </div>
            ${companionCardHtml}
          </div>
        </div>
      `;

      const stripEl = document.getElementById('core-companion-strip-container');
      if (stripEl) {
        const activeComp = activeProgComp;
        const allComps = getCharacterCompanionsList(character);
        if (activeComp && activeComp.baseMonsterId) {
          const stripStats = (window.RuleEngine && typeof window.RuleEngine.calculateCompanionStats === 'function')
            ? window.RuleEngine.calculateCompanionStats(character, activeComp)
            : ((window.SrdCompendium && typeof window.SrdCompendium.calculateCompanionStats === 'function')
              ? window.SrdCompendium.calculateCompanionStats(character, activeComp)
              : null);
          if (stripStats) {
            const sKind = activeComp.entityKind || activeComp.type || 'animal_companion';
            const sIcon = sKind === 'familiar' ? '🦉' : (sKind === 'special_mount' ? '🐎' : (sKind === 'fiendish_servant' ? '🦇' : '🐺'));
            const sLabel = sKind === 'familiar' ? 'Familiar' : (sKind === 'special_mount' ? 'Special Mount' : (sKind === 'fiendish_servant' ? 'Fiendish Servant' : 'Animal Companion'));
            const sProg = stripStats.progression || null;
            const sFeatPend = sProg ? (sProg.pendingAbility + sProg.pendingFeats) : 0;
            const sSkillLeft = sProg ? sProg.skillLeft : 0;
            const sSwitchHtml = allComps.length > 1 ? allComps.map(c => {
              const isAct = String(c.id) === String(activeComp.id);
              const ci = (c.entityKind || c.type) === 'familiar' ? '🦉' : ((c.entityKind || c.type) === 'special_mount' ? '🐎' : ((c.entityKind || c.type) === 'fiendish_servant' ? '🦇' : '🐺'));
              return `<button type="button" data-action="progression:select-companion" data-comp-id="${UI.escapeAttr(c.id || '')}" class="px-1.5 py-0.5 rounded text-[10px] font-bold border transition cursor-pointer ${isAct ? 'bg-amber-600 text-white border-amber-400' : 'bg-slate-950 text-slate-400 hover:text-white border-slate-700'}">${ci} ${UI.escapeHtml(c.name || 'Companion')}</button>`;
            }).join('') : '';
            stripEl.innerHTML = `
              <div class="bg-slate-900/90 border border-amber-500/40 rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs shadow-sm">
                <div class="flex flex-wrap items-center gap-1.5 min-w-0">
                  <span class="text-sm shrink-0">${sIcon}</span>
                  <span class="text-[10px] font-black uppercase tracking-wider text-amber-400">${sLabel}:</span>
                  <span class="font-bold text-white truncate">${safeEscapeHtml(stripStats.customName)}</span>
                  <span class="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-950 text-amber-300 border border-amber-700/60">${safeEscapeHtml(stripStats.baseName)} • ${stripStats.totalHd} HD • HP ${stripStats.hp.current}/${stripStats.hp.max} • AC ${stripStats.ac.total} • BAB +${stripStats.bab}</span>
                  ${sFeatPend > 0 ? `<button type="button" data-action="progression:open-companion-modal" data-tab="feats" data-kind="${UI.escapeAttr(sKind)}" class="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-amber-950 hover:bg-amber-900 text-amber-300 border border-amber-600/70 cursor-pointer transition">+${sFeatPend} Feats/Stat</button>` : ''}
                  ${sSkillLeft > 0 ? `<button type="button" data-action="progression:open-companion-modal" data-tab="skills" data-kind="${UI.escapeAttr(sKind)}" class="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-sky-950 hover:bg-sky-900 text-sky-300 border border-sky-600/70 cursor-pointer transition">${sSkillLeft} Skill Pts</button>` : ''}
                  ${sSwitchHtml}
                </div>
                <div class="flex items-center gap-1.5 shrink-0">
                  ${sProg && sProg.supportsProgression ? `
                    <button type="button" data-action="progression:open-companion-modal" data-tab="feats" data-kind="${UI.escapeAttr(sKind)}" class="ui-btn-xs h-6 px-2 text-[10px] font-bold text-purple-300 hover:text-white bg-slate-950 hover:bg-slate-800 rounded border border-purple-600/50 transition cursor-pointer">🎖️ Feats</button>
                    <button type="button" data-action="progression:open-companion-modal" data-tab="skills" data-kind="${UI.escapeAttr(sKind)}" class="ui-btn-xs h-6 px-2 text-[10px] font-bold text-sky-300 hover:text-white bg-slate-950 hover:bg-slate-800 rounded border border-sky-600/50 transition cursor-pointer">🎯 Skills</button>
                  ` : ''}
                  <button type="button" data-action="progression:open-companion-modal" data-tab="overview" data-kind="${UI.escapeAttr(sKind)}" class="ui-btn-xs h-6 px-2 text-[10px] font-bold text-amber-300 hover:text-white bg-slate-950 hover:bg-slate-800 rounded border border-amber-600/50 transition cursor-pointer">⚙️ Manage</button>
                </div>
              </div>
            `;
            stripEl.classList.remove('hidden');
          } else {
            stripEl.classList.add('hidden');
            stripEl.innerHTML = '';
          }
        } else if (isEligible) {
          stripEl.innerHTML = `
            <div class="bg-slate-900/90 border border-dashed border-amber-600/50 rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs shadow-sm">
              <div class="flex items-center gap-2 min-w-0">
                <span class="text-sm shrink-0">🐾</span>
                <span class="text-[10px] font-black uppercase tracking-wider text-amber-400">Companion &amp; Mount:</span>
                <span class="text-slate-300 font-semibold truncate">Not yet bound — click to select Animal Companion, Familiar, or Mount</span>
              </div>
              <button type="button" data-action="progression:open-companion-modal" data-tab="overview" class="ui-btn-xs h-6 px-2.5 bg-amber-600 hover:bg-amber-500 text-white font-bold text-[10px] rounded transition cursor-pointer shrink-0">➕ Select Companion</button>
            </div>
          `;
          stripEl.classList.remove('hidden');
        } else {
          stripEl.classList.add('hidden');
          stripEl.innerHTML = '';
        }
      }

      // Check if character is NPC: manage level-progression-block
      const progBlock = document.getElementById('level-progression-block');
      if (progBlock) {
        let npcBanner = document.getElementById('npc-progression-banner');
        if (character.isNpc) {
          if (!npcBanner) {
            npcBanner = document.createElement('div');
            npcBanner.id = 'npc-progression-banner';
            progBlock.parentNode.insertBefore(npcBanner, progBlock);
          }
          const showTable = Boolean(window._showNpcLevelProgression);
          npcBanner.className = 'bg-slate-900/90 border border-indigo-500/50 rounded-xl p-3 shadow flex flex-wrap items-center justify-between gap-2 text-xs mb-2 mt-4';
          npcBanner.innerHTML = `
            <div class="flex items-center gap-2">
              <span class="text-base">🐲</span>
              <div>
                <span class="font-bold text-indigo-300">Monster / NPC Statblock Mode:</span>
                <span class="text-slate-400 block sm:inline text-[11px]">This creature uses D&D 3.5e monster statblock rules (Exempt from 1-20 Level Progression Table).</span>
              </div>
            </div>
            <button type="button" data-action="progression:toggle-npc-level-prog" class="text-xs font-bold text-amber-400 hover:text-amber-300 bg-slate-950 px-3 py-1.5 rounded-lg border border-slate-700 hover:border-amber-500 transition cursor-pointer">
              ${showTable ? '▲ Hide Level Table' : '▼ Show Level Table'}
            </button>
          `;
          progBlock.style.display = showTable ? '' : 'none';
        } else {
          if (npcBanner) npcBanner.remove();
          progBlock.style.display = '';
        }
      }
      if (typeof wireProgressionEntityInspectors === 'function') {
        wireProgressionEntityInspectors();
      }
    }

    // Level Progression Rendering (lvl_up - Madde 1, 2, 12, Unearthed Arcana Fractional & Level Planning)
    function renderLevelProgression() {
      try { renderCoreFeatsAndSpecialAbilities(); } catch (e) { console.error('renderCoreFeatsAndSpecialAbilities error:', e); }
      const tbody = document.getElementById('level-progression-tbody');
      if (!tbody) return;
      tbody.innerHTML = '';
      const mobileCardsContainer = document.getElementById('level-progression-mobile-cards');
      if (mobileCardsContainer) mobileCardsContainer.innerHTML = '';

      // Sync settings toolbar UI (pure read — never mutate character.settings during render)
      const resolvedFeatMode = (character.settings?.featMode && String(character.settings.featMode).startsWith('Every 2 Levels'))
        ? 'Every 2 Levels (1, 3, 5, 7, 9, 11, 13, 15, 17, 19)'
        : (character.settings?.featMode || 'Standard 3.5e (1, 3, 6, 9, 12, 15, 18)');
      const featModeSel = document.getElementById('setting-feat-mode');
      if (featModeSel && character.settings?.featMode) {
        featModeSel.value = resolvedFeatMode;
      }
      const featCadenceDisplay = document.getElementById('level-prog-feat-cadence-display');
      if (featCadenceDisplay) {
        const curMode = String(resolvedFeatMode);
        if (curMode.startsWith('Every 2 Levels')) {
          featCadenceDisplay.textContent = '1, 3, 5, 7, 9, 11, 13, 15, 17, 19';
        } else if (curMode.startsWith('Every 4 Levels')) {
          featCadenceDisplay.textContent = '1, 4, 8, 12, 16, 20';
        } else if (curMode.startsWith('All Free')) {
          featCadenceDisplay.textContent = 'Every Level (1–20)';
        } else {
          featCadenceDisplay.textContent = '1, 3, 6, 9, 12, 15, 18';
        }
      }
      const clModeSel = document.getElementById('setting-cl-mode');
      if (clModeSel) {
        clModeSel.value = character.settings?.clMode || 'Class Level';
      }
      const casterTypeSel = document.getElementById('setting-caster-type');
      if (casterTypeSel) {
        casterTypeSel.value = character.settings?.casterType || 'spontaneous';
      }
      if (typeof updateCasterTypeUIState === 'function') updateCasterTypeUIState();
      const asfChk = document.getElementById('setting-ignore-asf');
      if (asfChk) {
        asfChk.checked = character.settings?.ignoreAsf !== false;
      }
      const babSaveSel = document.getElementById('setting-bab-save-system');
      if (babSaveSel) {
        babSaveSel.value = character.settings?.babSaveSystem || 'standard';
      }

      const prog = character.levelProgression || [];
      const sys = character.settings?.babSaveSystem || 'standard';
      const isHuman = _raceSkillBonus(character);
      const intMod = (typeof RuleEngine !== 'undefined' && RuleEngine.getAbilityMod)
        ? RuleEngine.getAbilityMod(character.abilities?.int || 10)
        : Math.floor(((character.abilities?.int || 10) - 10) / 2);
      const conVal = Number(character.abilities?.con) || 10;
      const conMod = (typeof RuleEngine !== 'undefined' && RuleEngine.getAbilityMod)
        ? RuleEngine.getAbilityMod(conVal)
        : Math.floor((conVal - 10) / 2);
      const conModStr = conMod >= 0 ? `+${conMod}` : `${conMod}`;

      const summary = (typeof RuleEngine !== 'undefined' && RuleEngine.calculateProgression)
        ? RuleEngine.calculateProgression(prog, { system: sys, isHuman, intMod, character })
        : null;

      // Render Level Progression HUD Summary Bar
      const hud = document.getElementById('level-progression-hud');
      if (hud && summary) {
        const isFrac = (sys === 'fractional');
        const totalConHp = summary.activeLevels * conMod;
        const bonusFeatHp = (Number(character.hp?.bonusFeatHp) || 0) + Math.max(0, (Number(character.hp?.baseMax) || summary.baseHp) - summary.baseHp);
        const flawHpPen = Number(character.hp?.flawHpPenalty) || 0;
        const netBonusHp = bonusFeatHp - flawHpPen;
        const totalMaxHp = Number(character.hp?.max) || Math.max(1, summary.baseHp + totalConHp + netBonusHp);
        const conSignStr = totalConHp >= 0 ? `+${totalConHp}` : `${totalConHp}`;
        const bonusSignStr = netBonusHp !== 0 ? (netBonusHp > 0 ? ` +${netBonusHp} Bonus` : ` ${netBonusHp} Flaw`) : '';
        const hpTooltip = `Base Hit Dice: ${summary.baseHp} + CON Bonus: ${conSignStr} (${summary.activeLevels} Levels x ${conModStr})${bonusFeatHp > 0 ? ` + Feat/Boon: +${bonusFeatHp}` : ''}${flawHpPen > 0 ? ` - Flaw Penalty: -${flawHpPen}` : ''} = Total ${totalMaxHp} HP`;
        hud.innerHTML = `
          <div class="flex flex-wrap items-center gap-2 sm:gap-3">
            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-950/80 border border-emerald-600/80 text-emerald-300 font-bold">
              <span>✅ Active Level:</span>
              <strong class="text-white text-sm">${summary.activeLevels}</strong>
            </span>
            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-950/80 border border-sky-600/80 text-sky-300 font-bold">
              <span>📋 Planned Total:</span>
              <strong class="text-white text-sm">${summary.plannedLevels}</strong>
            </span>
            <span class="badge ${isFrac ? 'bg-sky-950 text-sky-300 border-sky-600' : 'bg-slate-800 text-slate-300 border-slate-700'} text-[10px] font-bold">
              ${isFrac ? '📐 Unearthed Arcana Fractional' : '📖 Core 3.5e Standard'}
            </span>
          </div>
          <div class="flex flex-wrap items-center gap-3 font-mono text-[11px]">
            <span class="text-emerald-400 font-bold" title="${hpTooltip}">HP: +${summary.baseHp} <span class="text-emerald-300/90 font-medium text-[10px]">(${conSignStr} Con${bonusSignStr} = ${totalMaxHp})</span></span>
            <span class="text-slate-600">•</span>
            <span class="text-sky-400 font-bold">BAB: +${summary.baseBab}${isFrac && summary.fractional ? ` (${summary.fractional.bab.toFixed(2)})` : ''}</span>
            <span class="text-slate-600">•</span>
            <span class="text-slate-300 font-bold">Saves: Fort +${summary.baseSaves.fort} / Ref +${summary.baseSaves.ref} / Will +${summary.baseSaves.will}</span>
            <span class="text-slate-600">•</span>
            <span class="text-indigo-300 font-bold">Skill Pool: ${summary.totalSkillPoints} Pts</span>
          </div>
        `;
      }

      // Race / template gains by character level (shown in the BONUS column of their level, automatic, no slot spent)
      const racialGainsByLevel = {};
      if (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getRaceTemplateLevelGains === 'function') {
        RuleEngine.getRaceTemplateLevelGains(character).forEach(g => {
          (racialGainsByLevel[g.level] = racialGainsByLevel[g.level] || []).push(g);
        });
      }

      // Render Table Rows
      prog.forEach((lvl, idx) => {
        const isActive = lvl.active !== false;
        const tr = document.createElement('tr');
        tr.className = isActive 
          ? 'hover:bg-slate-900/60 transition' 
          : 'hover:bg-slate-900/40 transition opacity-50 bg-slate-950/50 border-dashed border-b border-slate-800/80 italic';

        // Stat Bonus Badge (Every 4 levels or if level has a stat increase)
        const currentStatKey = getLevelStatIncrease(lvl);
        const isStatInterval = (lvl.level % 4 === 0);

        let statBadgeItem = '';
        if (currentStatKey) {
          const sDef = STAT_KEYS.find(k => k.key === currentStatKey) || { key: currentStatKey, label: currentStatKey.toUpperCase(), name: currentStatKey.toUpperCase() };
          statBadgeItem = `<button type="button" data-action="progression:open-stat-picker" data-level-idx="${idx}" style="width: 150px; min-width: 150px; max-width: 150px; box-sizing: border-box; overflow: hidden;" class="min-h-5 h-auto py-0.5 inline-flex items-center justify-start gap-1 px-1.5 rounded text-[10px] font-bold bg-sky-950/80 hover:bg-sky-900 active:scale-95 text-sky-300 hover:text-white border border-sky-600/70 shadow-sm transition text-left cursor-pointer" title="Level ${lvl.level} Ability Score Increase: +1 ${UI.escapeAttr(sDef.name)}. Click to change or remove."><span class="shrink-0">💪</span><span class="line-clamp-2 break-words text-left flex-1 min-w-0 leading-tight pr-2">+1 Stat: ${UI.escapeHtml(sDef.label)}</span></button>`;
        } else if (isStatInterval) {
          statBadgeItem = `<button type="button" data-action="progression:open-stat-picker" data-level-idx="${idx}" style="width: 150px; min-width: 150px; max-width: 150px; box-sizing: border-box; overflow: hidden;" class="min-h-5 h-auto py-0.5 inline-flex items-center justify-start gap-1 px-1.5 rounded text-[10px] font-bold bg-sky-950/90 hover:bg-sky-900 active:scale-95 text-sky-300 hover:text-white border border-dashed border-sky-500 shadow-sm animate-pulse transition text-left cursor-pointer" title="Select +1 Ability Score Increase for Level ${lvl.level}"><span class="shrink-0">💪</span><span class="line-clamp-2 break-words text-left flex-1 min-w-0 leading-tight pr-2">+ Select Ability (+1)</span></button>`;
        }

        // Filtered and partitioned feats for 3-column split:
        // 1. Regular Feats (Beceriler)
        // 2. Class Bonus Feats (Sınıf Özellikleri)
        // 3. Other Bonus Feats / Boons / Invocations / Flaws (Bonus)
        const regularFeats = [];
        const classBonusFeats = [];
        const otherBonusFeats = [];
        const flawsAtLevel = [];
        const flawBonusFeatsAtLevel = [];
        (lvl.feats || []).forEach(fStr => {
          const str = String(fStr);
          if (str.includes('+1 Stat') || str.includes('Stat:')) return; // handled by statBadgeItem
          if (getFeatOptionKind(str)) {
            otherBonusFeats.push(fStr);
            return;
          }
          if (str.includes('[Flaw Bonus]')) {
            otherBonusFeats.push(fStr);
            flawBonusFeatsAtLevel.push(fStr);
          } else if (isFlawFeatString(fStr)) {
            otherBonusFeats.push(fStr);
            flawsAtLevel.push(fStr);
          } else if (str.includes('[Bonus]') || str.includes('[Extra Bonus]') || str.includes('Bonus')) {
            classBonusFeats.push(fStr);
          } else if (str.includes('[Homebrew]') || str.includes('Boon') || str.includes('DM Grant')) {
            otherBonusFeats.push(fStr);
          } else if (str.includes('[Racial]') || str.includes('[Extra Racial]') ||
              str.includes('[Invocation]') || str.includes('[Extra Invocation]') || str.includes('Invocation') ||
              str.includes('Caster Lvl') || str.includes('+1 Primary CL') || str.includes('🔮')) {
            otherBonusFeats.push(fStr);
          } else {
            regularFeats.push(fStr);
          }
        });

        // Group & sort feats within the same level for clean, deterministic visual organization
        const extractFeatSortName = (s) => String(s || '')
          .replace(/^[🌟🎖️⚔️⚠️🔮💪🧬✨⚜️\s]+(\[.*?\])?\s*/i, '')
          .replace(/^Homebrew:\s*/i, '')
          .replace(/^Flaw:\s*/i, '')
          .trim()
          .toLowerCase();

        const getOtherBonusGroupRank = (s) => {
          const str = String(s || '');
          if (str.includes('[Racial]') || str.includes('[Extra Racial]') || str.includes('[Human Bonus]')) return 1; // 1. Human / Racial Bonus
          if (str.includes('[Trait]')) return 1.5; // 1.5 Character Traits
          if (str.includes('[Skill Trick]')) return 5.5; // 5.5 Skill Tricks
          if (isFlawFeatString(str) && !str.includes('[Flaw Bonus]')) return 2; // 2. Character Flaws
          if (str.includes('[Flaw Bonus]')) return 3; // 3. Flaw Bonus Feats
          if (str.includes('[Invocation]') || str.includes('[Extra Invocation]') || str.includes('Invocation') || str.includes('🔮')) return 4; // 4. Warlock Invocations
          if (str.includes('[Homebrew]') || str.includes('Boon') || str.includes('DM Grant') || str.includes('Caster Lvl') || str.includes('+1 Primary CL')) return 5; // 5. Homebrew & Campaign Grants
          return 6;
        };

        regularFeats.sort((a, b) => {
          const aExtra = String(a).includes('[Extra]') ? 1 : 0;
          const bExtra = String(b).includes('[Extra]') ? 1 : 0;
          if (aExtra !== bExtra) return aExtra - bExtra;
          return extractFeatSortName(a).localeCompare(extractFeatSortName(b));
        });

        classBonusFeats.sort((a, b) => {
          const aExtra = String(a).includes('[Extra') ? 1 : 0;
          const bExtra = String(b).includes('[Extra') ? 1 : 0;
          if (aExtra !== bExtra) return aExtra - bExtra;
          return extractFeatSortName(a).localeCompare(extractFeatSortName(b));
        });

        otherBonusFeats.sort((a, b) => {
          const gA = getOtherBonusGroupRank(a);
          const gB = getOtherBonusGroupRank(b);
          if (gA !== gB) return gA - gB;
          return extractFeatSortName(a).localeCompare(extractFeatSortName(b));
        });

        // 1. Sınıf Özellikleri (Core Class Abilities + Class Bonus Feats)
        let classLevelSoFar = 0;
        for (let i = 0; i <= idx; i++) {
          if (prog[i].className === lvl.className) classLevelSoFar++;
        }
        const classFeats = (typeof RuleEngine !== 'undefined' && RuleEngine.getClassLevelFeatures)
          ? RuleEngine.getClassLevelFeatures(lvl.className, classLevelSoFar)
          : { features: [], featureObjects: [], hasBonusFeat: false };
        const qualifiesForClassBonus = classFeats.hasBonusFeat;

        // Compute effective row special abilities purely in memory (never mutate lvl or character during render)
        const effectiveRowAbilities = (Array.isArray(lvl.specialAbilities) && lvl.specialAbilities.length > 0)
          ? [...lvl.specialAbilities]
          : ((!lvl._abilitiesManuallyCleared && Array.isArray(classFeats.features) && classFeats.features.length > 0)
              ? [...classFeats.features]
              : []);

        const featureIdByName = new Map();
        (Array.isArray(classFeats.featureObjects) ? classFeats.featureObjects : []).forEach(fo => {
          if (fo && fo.id && fo.name) {
            const k1 = String(fo.name).toLowerCase().trim();
            const k2 = k1.replace(/\s*\((?:ex|su|sp|na)\)\s*$/i, '').trim();
            if (k1 && !featureIdByName.has(k1)) featureIdByName.set(k1, String(fo.id));
            if (k2 && !featureIdByName.has(k2)) featureIdByName.set(k2, String(fo.id));
          }
        });
        const abilityBadgeItems = effectiveRowAbilities.filter(aStr => {
          const str = String(aStr).trim();
          // Hide generic "Domains (2)" or "[Domain: ...]" strings on Cleric 1 because we render dedicated interactive Domain badges
          if ( /^(\[[^\]]+\]\s*)?Domains\s*\(2\)/i.test(str) || /^⚜️\s*Domain:/i.test(str) || /^\[Domain:/i.test(str) ) {
            return false;
          }
          return true;
        }).sort((a, b) => extractFeatSortName(a).localeCompare(extractFeatSortName(b))).map(aStr => {
          const str = String(aStr);
          const rawName = str.replace(/^[🌟🎖️⚔️⚠️🔮💪🧬✨⚜️\s]+(\[.*?\])?\s*/, '').trim();
          const lowKey = rawName.toLowerCase();
          const baseKey = lowKey.replace(/\s*\((?:ex|su|sp|na)\)\s*$/i, '').trim();
          const resolvedCabId = (typeof aStr === 'object' && aStr && (aStr.refId || aStr.id))
            || featureIdByName.get(lowKey)
            || featureIdByName.get(baseKey)
            || '';
          let compFeatureKind = null;
          if (/^animal companion\b/i.test(baseKey)) compFeatureKind = 'animal_companion';
          else if (/^(summon familiar|familiar)\b/i.test(baseKey)) compFeatureKind = 'familiar';
          else if (/^special mount\b/i.test(baseKey)) compFeatureKind = 'special_mount';
          else if (/^fiendish servant\b/i.test(baseKey)) compFeatureKind = 'fiendish_servant';
          if (compFeatureKind) {
            const compList = (typeof getCharacterCompanionsList === 'function') ? getCharacterCompanionsList(character) : [];
            const boundComp = compList.find(c => c && c.baseMonsterId && (c.entityKind || c.type || 'animal_companion') === compFeatureKind);
            const compIcon = compFeatureKind === 'familiar' ? '🦉' : (compFeatureKind === 'special_mount' ? '🐎' : (compFeatureKind === 'fiendish_servant' ? '🦇' : '🐺'));
            if (boundComp) {
              const boundLabel = rawName + ' (' + String(boundComp.name || boundComp.baseMonsterId || '') + ')';
              return `<button type="button" data-action="progression:open-companion-modal" data-tab="overview" data-kind="${compFeatureKind}" title="${UI.escapeAttr(boundLabel)} — Click to change or manage companion" style="width: 150px; min-width: 150px; max-width: 150px; box-sizing: border-box; overflow: hidden;" class="relative min-h-5 h-auto py-0.5 inline-flex items-center justify-start gap-1 px-1.5 rounded text-[10px] font-bold bg-amber-950/90 hover:bg-amber-900 text-amber-200 border border-amber-500/80 shadow-sm transition text-left cursor-pointer"><span class="shrink-0">${compIcon}</span><span class="line-clamp-2 break-words text-left flex-1 min-w-0 leading-tight pr-1">${UI.escapeHtml(boundLabel)}</span></button>`;
            }
            return `<button type="button" data-action="progression:open-companion-modal" data-tab="overview" data-kind="${compFeatureKind}" title="${UI.escapeAttr(rawName)} — Click to select companion" style="width: 150px; min-width: 150px; max-width: 150px; box-sizing: border-box; overflow: hidden;" class="relative min-h-5 h-auto py-0.5 inline-flex items-center justify-start gap-1 px-1.5 rounded text-[10px] font-bold bg-amber-950/90 hover:bg-amber-900 text-amber-300 border border-dashed border-amber-500 shadow-sm transition text-left cursor-pointer"><span class="shrink-0">${compIcon}</span><span class="line-clamp-2 break-words text-left flex-1 min-w-0 leading-tight pr-1">${UI.escapeHtml(rawName)} (+ Select)</span></button>`;
          }
          const badgeLabel = rawName;
          const cornerBadge = getFeatPinCornerBadgeHtml(rawName);
          return `<button data-action="progression:show-feat-detail" data-feat-name="${rawName.replace(/"/g, '&quot;')}"${resolvedCabId ? ` data-feat-id="${UI.escapeAttr(resolvedCabId)}"` : ''} data-level-idx="${idx}" data-feat-type="ability" title="${UI.escapeAttr(rawName)} — Click for rule details" style="width: 150px; min-width: 150px; max-width: 150px; box-sizing: border-box; overflow: hidden;" class="relative min-h-5 h-auto py-0.5 inline-flex items-center justify-start gap-1 px-1.5 rounded text-[10px] font-bold bg-sky-950/80 hover:bg-sky-900 text-sky-300 border border-sky-600/70 shadow-sm transition text-left cursor-pointer"><span class="shrink-0">✨</span><span class="line-clamp-2 break-words text-left flex-1 min-w-0 leading-tight pr-2.5">${UI.escapeHtml(badgeLabel)}</span>${cornerBadge}</button>`;
        });

        const classBonusBadgeItems = classBonusFeats.map(fStr => {
          const str = String(fStr);
          const rawName = str.replace(/^[🌟🎖️⚔️⚠️🔮💪🧬✨\s]+(\[.*?\])?\s*/, '').trim();
          const badgeLabel = rawName;
          const cornerBadge = getFeatPinCornerBadgeHtml(rawName);
          return `<button data-action="progression:show-feat-detail" data-feat-name="${rawName.replace(/"/g, '&quot;')}" data-level-idx="${idx}" data-feat-type="feat" title="${UI.escapeAttr(rawName)} — Click for rule details" style="width: 150px; min-width: 150px; max-width: 150px; box-sizing: border-box; overflow: hidden;" class="relative min-h-5 h-auto py-0.5 inline-flex items-center justify-start gap-1 px-1.5 rounded text-[10px] font-bold bg-indigo-950/80 hover:bg-indigo-900 text-indigo-300 border border-indigo-600/70 shadow-sm transition text-left cursor-pointer"><span class="shrink-0">⚔️</span><span class="line-clamp-2 break-words text-left flex-1 min-w-0 leading-tight pr-2.5">${UI.escapeHtml(badgeLabel)}</span>${cornerBadge}</button>`;
        });

        const pendingClassBonusButtons = [];

        // Cleric 1st Level: 2 Domain Selections (PHB p. 32)
        const isClericLvl1 = ['cleric'].includes(String(lvl.className || '').toLowerCase().trim()) && classLevelSoFar === 1;
        if (isClericLvl1) {
          const chosenDomains = (typeof getCharacterClericDomains === 'function')
            ? getCharacterClericDomains(character)
            : (Array.isArray(character?.spellcasting?.domains) ? character.spellcasting.domains.filter(Boolean) : []);
          const deityMeta = (typeof getCharacterDeityMeta === 'function') ? getCharacterDeityMeta(character) : null;
          const favWep = (deityMeta && deityMeta.weapon && deityMeta.weapon !== '-') ? deityMeta.weapon : null;
          for (let dSlot = 0; dSlot < 2; dSlot++) {
            const domName = chosenDomains[dSlot];
            if (domName) {
              const domDef = (window.SrdCompendium && typeof window.SrdCompendium.getDomain === 'function')
                ? window.SrdCompendium.getDomain(domName)
                : (typeof DND35_CLERIC_DOMAINS === 'object' ? DND35_CLERIC_DOMAINS[domName] : null);
              const elig = (typeof checkClericDomainEligibility === 'function') ? checkClericDomainEligibility(domName, character) : { eligible: true, reason: '' };
              const gPower = domDef ? (domDef.grants?.grantedPower?.text || domDef.grantedPower?.description || domDef.grantedPower || domDef.text || domDef.description || 'Cleric Domain Granted Power') : 'Cleric Domain Granted Power';
              const warSuffix = (domName === 'War' && favWep) ? ` [WF: ${favWep}]` : '';
              const warnPrefix = !elig.eligible ? `⚠️ RAW Conflict: ${elig.reason} — ` : '';
              const safeTip = `${warnPrefix}Cleric Domain (${dSlot + 1}/2): ${domName}${warSuffix} — ${gPower} (Click to change domain)`.replace(/"/g, '&quot;');
              const badgeColorCls = elig.eligible
                ? 'bg-amber-950/90 hover:bg-amber-900 text-yellow-300 border-yellow-500/80'
                : 'bg-rose-950/90 hover:bg-rose-900 text-rose-200 border-rose-500/80';
              classBonusBadgeItems.push(
                `<button data-action="progression:open-cleric-domain-picker" data-level-idx="${idx}" data-slot-idx="${dSlot}" title="${safeTip}" style="width: 150px; min-width: 150px; max-width: 150px; box-sizing: border-box; overflow: hidden;" class="relative min-h-5 h-auto py-0.5 inline-flex items-center justify-start gap-1 px-1.5 rounded text-[10px] font-bold ${badgeColorCls} border shadow-sm transition text-left cursor-pointer"><span class="shrink-0">${elig.eligible ? '⚜️' : '⚠️'}</span><span class="line-clamp-2 break-words text-left flex-1 min-w-0 leading-tight pr-2">Domain: ${domName}${warSuffix}</span></button>`
              );
            } else {
              pendingClassBonusButtons.push(
                `<button data-action="progression:open-cleric-domain-picker" data-level-idx="${idx}" data-slot-idx="${dSlot}" style="width: 150px; min-width: 150px; max-width: 150px; box-sizing: border-box; overflow: hidden;" class="min-h-5 h-auto py-0.5 inline-flex items-center justify-start gap-1 px-1.5 rounded text-[10px] font-bold bg-amber-950/90 hover:bg-amber-900 text-yellow-300 border border-dashed border-yellow-500 shadow-sm animate-pulse transition text-left cursor-pointer" title="Select Cleric Domain (${dSlot + 1}/2) — Grants a Domain Power and +1 Domain Spell Slot per spell level (1st–9th)"><span class="shrink-0">⚜️</span><span class="line-clamp-2 break-words text-left flex-1 min-w-0 leading-tight pr-2">+ Select Cleric Domain (${dSlot + 1}/2)</span></button>`
              );
            }
          }
        }

        const hasSlotClassBonusFeat = classBonusFeats.some(f => !String(f).includes('[Extra'));
        if (qualifiesForClassBonus && !hasSlotClassBonusFeat) {
          const contract = classFeats.bonusFeatContract;
          let btnText = '+ Select Bonus Feat';
          let btnIcon = '⚔️';
          let btnCls = 'bg-amber-950/90 hover:bg-amber-900 text-amber-300 border-amber-500';
          let btnTitle = `Select ${lvl.className} Bonus Feat for this level`;
          if (contract && contract.mode === 'exact_choices') {
            if (Array.isArray(contract.choices) && contract.choices.length > 2) {
              btnText = `+ ${lvl.className} Bonus Feat`;
              btnIcon = '⚔️';
              btnCls = 'bg-emerald-950/90 hover:bg-emerald-900 text-emerald-300 border-emerald-500';
              btnTitle = `Select ${lvl.className} Bonus Feat (${contract.choices.join(', ')})`;
            } else if (Array.isArray(contract.choices) && contract.choices.length > 0) {
              btnText = `+ ${lvl.className} Feat (${contract.choices.join(' / ')})`;
              btnIcon = '🥋';
              btnCls = 'bg-emerald-950/90 hover:bg-emerald-900 text-emerald-300 border-emerald-500';
              btnTitle = `Select ${lvl.className} Bonus Feat (${contract.choices.join(' / ')})`;
            } else {
              btnText = `+ ${lvl.className} Bonus Feat`;
              btnIcon = '⚔️';
              btnCls = 'bg-emerald-950/90 hover:bg-emerald-900 text-emerald-300 border-emerald-500';
              btnTitle = `Select ${lvl.className} Bonus Feat for this level`;
            }
          } else if (lvl.className === 'Monk') {
            btnText = '+ Monk Bonus Feat';
            btnIcon = '🥋';
            btnCls = 'bg-emerald-950/90 hover:bg-emerald-900 text-emerald-300 border-emerald-500';
          } else if (lvl.className === 'Wizard') {
            btnText = '+ Wizard Bonus Feat';
            btnIcon = '🔮';
            btnCls = 'bg-indigo-950/90 hover:bg-indigo-900 text-indigo-300 border-indigo-500';
          }
          pendingClassBonusButtons.push(`<button data-action="progression:open-quick-feat-picker" data-level-idx="${idx}" data-category="Class Bonus Feat" data-locked="true" style="width: 150px; min-width: 150px; max-width: 150px; box-sizing: border-box; overflow: hidden;" class="min-h-5 h-auto py-0.5 inline-flex items-center justify-start gap-1 px-1.5 rounded text-[10px] font-bold ${btnCls} border border-dashed shadow-sm animate-pulse transition text-left cursor-pointer" title="${btnTitle.replace(/"/g, '&quot;')}"><span class="shrink-0">${btnIcon}</span><span class="line-clamp-2 break-words text-left flex-1 min-w-0 leading-tight pr-2">${btnText}</span></button>`);
        }

        // 2. Beceriler (Regular Feats) badges
        const regularFeatBadgeItems = regularFeats.map(fStr => {
          const str = String(fStr);
          const rawName = str.replace(/^[🌟🎖️⚔️⚠️🔮💪🧬✨\s]+(\[.*?\])?\s*/, '').trim();
          const badgeLabel = rawName;
          const cornerBadge = getFeatPinCornerBadgeHtml(rawName);
          return `<button data-action="progression:show-feat-detail" data-feat-name="${rawName.replace(/"/g, '&quot;')}" data-level-idx="${idx}" data-feat-type="feat" title="${UI.escapeAttr(rawName)} — Click for rule details" style="width: 150px; min-width: 150px; max-width: 150px; box-sizing: border-box; overflow: hidden;" class="relative min-h-5 h-auto py-0.5 inline-flex items-center justify-start gap-1 px-1.5 rounded text-[10px] font-bold bg-emerald-950/80 hover:bg-emerald-900 text-emerald-300 border border-emerald-600/70 shadow-sm transition text-left cursor-pointer"><span class="shrink-0">🎖️</span><span class="line-clamp-2 break-words text-left flex-1 min-w-0 leading-tight pr-2.5">${UI.escapeHtml(badgeLabel)}</span>${cornerBadge}</button>`;
        });

        // Check regular feat eligibility
        const featMode = resolvedFeatMode;
        const qualifiesForRegularFeat = isLevelQualifiesForFeat(lvl.level, featMode);
        const hasSlotRegularFeat = regularFeats.some(f => !String(f).includes('[Extra]'));
        const regularPromptButtons = [];
        if (qualifiesForRegularFeat && !hasSlotRegularFeat) {
          regularPromptButtons.push(`<button data-action="progression:open-quick-feat-picker" data-level-idx="${idx}" data-category="Regular Feat" data-locked="true" style="width: 150px; min-width: 150px; max-width: 150px; box-sizing: border-box; overflow: hidden;" class="min-h-5 h-auto py-0.5 inline-flex items-center justify-start gap-1 px-1.5 rounded text-[10px] font-bold bg-purple-950/90 hover:bg-purple-900 text-purple-300 border border-dashed border-purple-500 shadow-sm animate-pulse transition text-left cursor-pointer" title="Select Character Feat for this level"><span class="shrink-0">🎖️</span><span class="line-clamp-2 break-words text-left flex-1 min-w-0 leading-tight pr-2.5">+ Select Feat</span></button>`);
        }

        // 3. Bonus badges (Homebrew, Invocations, Flaws, Racial, CL Boons)
        const otherBonusBadgeItems = otherBonusFeats.map(fStr => {
          const str = String(fStr);
          const rawName = str.replace(/^[🌟🎖️⚔️⚠️🔮💪🧬✨\s]+(\[.*?\])?\s*/, '').trim();
          let bgCls = 'bg-amber-950/80 hover:bg-amber-900 text-amber-300 border-amber-600/70';
          let icon = '🌟';
          let isHomebrewBoon = false;
          let boonCoreName = '';
          let labelText = str.replace(/^[🌟🎖️⚔️⚠️🔮💪🧬✨\s]+/, '').trim();
          if (str.includes('[Trait]')) {
            bgCls = 'bg-indigo-950 text-indigo-300 border-indigo-600';
            icon = '🧬';
          } else if (str.includes('[Skill Trick]')) {
            bgCls = 'bg-sky-950 text-sky-300 border-sky-600';
            icon = '💪';
          } else if (str.includes('[Flaw Bonus]')) {
            bgCls = 'bg-emerald-950/80 hover:bg-emerald-900 text-emerald-300 border-emerald-600/70';
            icon = '🎖️';
          } else if (isFlawFeatString(str)) {
            bgCls = 'bg-rose-950/80 hover:bg-rose-900 text-rose-300 border-rose-600/70';
            icon = '⚠️';
            if (!labelText.toLowerCase().includes('flaw')) {
              labelText = `[Flaw] ${rawName}`;
            }
          } else if (str.includes('[Homebrew]') || str.includes('Boon') || str.includes('DM Grant')) {
            isHomebrewBoon = true;
            bgCls = 'bg-amber-950/80 hover:bg-amber-900 text-amber-300 border-amber-600/70';
            icon = '🌟';
            const boonCore = labelText
              .replace(/^\[Homebrew\]\s*/i, '')
              .replace(/^Homebrew:\s*/i, '')
              .trim();
            boonCoreName = boonCore;
            labelText = `Homebrew: ${boonCore}`;
          } else if (str.includes('[Invocation]') || str.includes('[Extra Invocation]') || str.includes('Invocation') || str.includes('🔮')) {
            bgCls = 'bg-purple-950/80 hover:bg-purple-900 text-purple-300 border-purple-600/70';
            icon = '🔮';
            labelText = labelText.replace(/^\[Extra Invocation\]/i, '[Invocation]');
          } else if (str.includes('[Racial]') || str.includes('[Extra Racial]')) {
            bgCls = 'bg-teal-950/80 hover:bg-teal-900 text-teal-300 border-teal-600/70';
            icon = '🧬';
            const featOnly = labelText.replace(/^\[(Extra\s+)?Racial\]\s*/i, '').trim();
            labelText = `[Human Bonus] ${featOnly}`;
          }
          const badgeLabel = isHomebrewBoon ? (boonCoreName || rawName) : rawName;
          const cornerBadge = getFeatPinCornerBadgeHtml(rawName);
          return `<button data-action="${isHomebrewBoon ? 'entity:inspect' : 'progression:show-feat-detail'}" ${isHomebrewBoon ? `data-entity-kind="boon" data-entity-name="${UI.escapeAttr(boonCoreName || rawName)}" data-level-index="${idx}"` : `data-feat-name="${rawName.replace(/"/g, '&quot;')}" data-level-idx="${idx}" data-feat-type="feat"`} title="${UI.escapeAttr(rawName)} — Click for rule details" style="width: 150px; min-width: 150px; max-width: 150px; box-sizing: border-box; overflow: hidden;" class="relative min-h-5 h-auto py-0.5 inline-flex items-center justify-start gap-1 px-1.5 rounded text-[10px] font-bold ${bgCls} border shadow-sm transition text-left cursor-pointer"><span class="shrink-0">${icon}</span><span class="line-clamp-2 break-words text-left flex-1 min-w-0 leading-tight pr-2.5">${UI.escapeHtml(badgeLabel)}</span>${cornerBadge}</button>`;
        });

        (racialGainsByLevel[idx + 1] || []).forEach(g => {
          const tip = String(g.source) + ' (Race / Template): ' + String(g.name) + (g.summary ? ' — ' + String(g.summary) : '');
          otherBonusBadgeItems.push(`<span style="width: 150px; min-width: 150px; max-width: 150px; box-sizing: border-box; overflow: hidden;" class="min-h-5 h-auto py-0.5 inline-flex items-center justify-start gap-1 px-1.5 rounded text-[10px] font-bold bg-teal-950/80 text-teal-300 border border-teal-600/70 text-left" title="${UI.escapeAttr(tip)}"><span class="shrink-0">${g.kind === 'power' ? '⚡' : '🧬'}</span><span class="line-clamp-2 break-words text-left flex-1 min-w-0 leading-tight">${UI.escapeHtml(g.name)}</span></span>`);
        });

        const qualifiesForHumanBonus = (lvl.level === 1 && _raceFeatBonus1(character));
        const hasSlotRacialBonus = otherBonusFeats.some(f => String(f).includes('[Racial]'));
        const pendingBonusButtons = [];
        if (qualifiesForHumanBonus && !hasSlotRacialBonus) {
          pendingBonusButtons.push(`<button data-action="progression:open-quick-feat-picker" data-level-idx="${idx}" data-category="Racial Trait" data-locked="true" style="width: 150px; min-width: 150px; max-width: 150px; box-sizing: border-box; overflow: hidden;" class="min-h-5 h-auto py-0.5 inline-flex items-center justify-start gap-1 px-1.5 rounded text-[10px] font-bold bg-teal-950/90 hover:bg-teal-900 text-teal-300 border border-dashed border-teal-500 shadow-sm animate-pulse transition text-left cursor-pointer" title="Select Human racial bonus feat (1st-Level RAW: Extra bonus feat)"><span class="shrink-0">🧬</span><span class="line-clamp-2 break-words text-left flex-1 min-w-0 leading-tight pr-2.5">+ Human Bonus Feat</span></button>`);
        }

        // D&D 3.5e Unearthed Arcana (p. 91) RAW: Each Flaw at this level grants +1 Bonus Feat slot
        const unfilledFlawBonusSlots = Math.max(0, flawsAtLevel.length - flawBonusFeatsAtLevel.length);
        for (let fbIdx = 0; fbIdx < unfilledFlawBonusSlots; fbIdx++) {
          const flawRaw = String(flawsAtLevel[flawBonusFeatsAtLevel.length + fbIdx] || 'Flaw').replace(/^[🌟🎖️⚔️⚠️🔮💪🧬✨⚜️\s]+(\[.*?\])?\s*/, '').trim();
          const safeFlawRaw = flawRaw.replace(/"/g, '&quot;');
          pendingBonusButtons.push(`<button data-action="progression:open-quick-feat-picker" data-level-idx="${idx}" data-category="Flaw Bonus Feat" data-locked="true" style="width: 150px; min-width: 150px; max-width: 150px; box-sizing: border-box; overflow: hidden;" class="min-h-5 h-auto py-0.5 inline-flex items-center justify-start gap-1 px-1.5 rounded text-[10px] font-bold bg-emerald-950/90 hover:bg-emerald-900 text-emerald-300 border border-dashed border-emerald-500 shadow-sm animate-pulse transition text-left cursor-pointer" title="Select Bonus Feat granted by Flaw: ${safeFlawRaw} (Unearthed Arcana p. 91)"><span class="shrink-0">🎖️</span><span class="line-clamp-2 break-words text-left flex-1 min-w-0 leading-tight pr-2.5">+ Flaw Bonus Feat (${safeFlawRaw})</span></button>`);
        }

        // Warlock Invocation Progression Check (Warlock Boon or Warlock Class Level)
        const isWarlockActive = (typeof isWarlockEnabledForLevel === 'function')
          ? isWarlockEnabledForLevel(idx)
          : Boolean(character.settings?.warlockBoon || (character.settings?.clMode && String(character.settings.clMode).includes('Warlock Boon')));
        
        if (isWarlockActive && typeof isWarlockInvocationLevel === 'function' && isWarlockInvocationLevel(lvl.level)) {
          const hasInvocation = otherBonusFeats.some(f => (String(f).includes('[Invocation]') || (String(f).toLowerCase().includes('invocation') && !String(f).includes('[Extra Invocation]'))));
          if (!hasInvocation) {
            const tier = (typeof getWarlockMaxTierForLevel === 'function') ? getWarlockMaxTierForLevel(lvl.level) : 'Least';
            pendingBonusButtons.push(`<button data-action="progression:open-quick-feat-picker" data-level-idx="${idx}" data-category="Warlock Invocation" data-locked="true" style="width: 150px; min-width: 150px; max-width: 150px; box-sizing: border-box; overflow: hidden;" class="min-h-5 h-auto py-0.5 inline-flex items-center justify-start gap-1 px-1.5 rounded text-[10px] font-bold bg-purple-950/90 hover:bg-purple-900 text-purple-300 border border-dashed border-purple-500 shadow-sm animate-pulse transition text-left cursor-pointer" title="Select Level ${lvl.level} Warlock Invocation (${tier})"><span class="shrink-0">🔮</span><span class="line-clamp-2 break-words text-left flex-1 min-w-0 leading-tight pr-2.5">+ Select Invocation (${tier})</span></button>`);
          }
        }

        // Sequential progression check for checkbox:
        let canActivate = true;
        for (let i = 0; i < idx; i++) {
          if (prog[i].active === false) {
            canActivate = false;
            break;
          }
        }

        let canDeactivate = (idx > 0);
        if (canDeactivate) {
          for (let i = idx + 1; i < prog.length; i++) {
            if (prog[i].active !== false) {
              canDeactivate = false;
              break;
            }
          }
        }

        const isToggleDisabled = (idx === 0) || (isActive ? !canDeactivate : !canActivate);

        let toggleTitle = "";
        if (idx === 0) {
          toggleTitle = "Level 1 is the starting character level and cannot be deactivated.";
        } else if (isActive) {
          toggleTitle = canDeactivate 
            ? "Active Level (Applied to character stats). Click to set as planned/inactive."
            : "Deactivate later active levels first before deactivating this level.";
        } else {
          toggleTitle = canActivate
            ? "Planned Level (Not yet applied to stats). Click to activate now."
            : "Sequential Progression Rule: Activate earlier planned levels first.";
        }

        // Calculate cumulative BAB and Saves up to this level per D&D 3.5e RAW
        const rowSlice = prog.slice(0, idx + 1).map(p => ({ ...p, active: true }));
        const rowSummary = (typeof RuleEngine !== 'undefined' && RuleEngine.calculateProgression)
          ? RuleEngine.calculateProgression(rowSlice, { system: sys, isHuman, intMod })
          : null;
        const rowBab = rowSummary ? rowSummary.baseBab : (lvl.bab || 0);
        const rowFort = rowSummary ? rowSummary.baseSaves.fort : (lvl.fort || 0);
        const rowRef = rowSummary ? rowSummary.baseSaves.ref : (lvl.ref || 0);
        const rowWill = rowSummary ? rowSummary.baseSaves.will : (lvl.will || 0);

        tr.innerHTML = `
          <td class="py-2 pl-2 pr-1 align-top text-center" style="width: 4%;">
            <div class="h-6 flex items-center justify-center font-bold text-amber-400 text-xs">${lvl.level}</div>
          </td>
          <td class="py-2 px-1 align-top text-center" style="width: 7.5%;">
            <div class="h-6 flex items-center justify-center">
              <label class="inline-flex items-center gap-1 ${isToggleDisabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}" title="${toggleTitle}">
                <input type="checkbox" data-change-action="progression:toggle-level-active" data-level-idx="${idx}" ${isActive ? 'checked' : ''} ${isToggleDisabled ? 'disabled' : ''} class="w-3.5 h-3.5 rounded text-emerald-500 m-0 ${isToggleDisabled ? 'cursor-not-allowed' : 'cursor-pointer'}">
                <span class="badge ${isActive ? 'bg-emerald-950 text-emerald-300 border-emerald-600' : 'bg-slate-800 text-slate-400 border-slate-700'} text-[10px] px-1 py-0.5 leading-none font-bold whitespace-nowrap">
                  ${isActive ? 'ACTIVE' : 'PLAN'}
                </span>
              </label>
            </div>
          </td>
          <td class="py-2 px-1.5 align-top text-left" style="width: 16%;">
            <div data-action="entity:inspect" data-entity-kind="class" data-entity-name="${UI.escapeAttr(lvl.className || '')}" data-level-index="${idx}" class="flex items-center font-sans font-bold text-white text-xs leading-tight break-words line-clamp-2 cursor-pointer hover:underline hover:text-amber-300 transition" title="${UI.escapeAttr(lvl.className)}-${classLevelSoFar}">${UI.escapeHtml(lvl.className)}-${classLevelSoFar}</div>
          </td>
          <td class="py-2 px-0.5 align-top text-center" style="width: 3.6%;">
            <div class="h-6 flex items-center justify-center text-slate-400 font-bold text-xs">${lvl.hd}</div>
          </td>
          <td class="py-2 px-0.5 align-top text-center" style="width: 3.6%;">
            <div class="h-6 flex items-center justify-center text-emerald-400 font-bold text-xs" title="Level Hit Die: +${lvl.hpGain} | Con: ${conModStr} (This Level: +${Math.max(1, (Number(lvl.hpGain) || 0) + conMod)})">+${lvl.hpGain}</div>
          </td>
          <td class="py-2 px-0.5 align-top text-center" style="width: 3.6%;">
            <div class="h-6 flex items-center justify-center text-sky-400 font-bold text-xs">+${rowBab}</div>
          </td>
          <td class="py-2 px-0.5 align-top text-center" style="width: 3.6%;">
            <div class="h-6 flex items-center justify-center text-slate-300 font-bold text-xs">+${rowFort}</div>
          </td>
          <td class="py-2 px-0.5 align-top text-center" style="width: 3.6%;">
            <div class="h-6 flex items-center justify-center text-slate-300 font-bold text-xs">+${rowRef}</div>
          </td>
          <td class="py-2 px-0.5 align-top text-center" style="width: 3.6%;">
            <div class="h-6 flex items-center justify-center text-slate-300 font-bold text-xs">+${rowWill}</div>
          </td>
          <td class="py-2 px-0.5 align-top text-center" style="width: 3.6%;">
            <div class="h-6 flex items-center justify-center text-indigo-300 font-bold text-xs">${lvl.skillPts || 4}</div>
          </td>
          <td class="py-2 font-sans align-top text-center" style="width: 156px; min-width: 156px; max-width: 156px; padding-left: 3px; padding-right: 3px;">
            <div class="flex flex-col gap-1.5 items-stretch mx-auto min-w-0" style="width: 150px; min-width: 150px; max-width: 150px;">
              ${(abilityBadgeItems.length > 0 || classBonusBadgeItems.length > 0 || pendingClassBonusButtons.length > 0) ? (abilityBadgeItems.join('') + classBonusBadgeItems.join('') + pendingClassBonusButtons.join('')) : '<span class="text-slate-600 text-[10px] italic leading-none py-1">-</span>'}
            </div>
          </td>
          <td class="py-2 font-sans align-top text-center" style="width: 156px; min-width: 156px; max-width: 156px; padding-left: 3px; padding-right: 3px;">
            <div class="flex flex-col gap-1.5 items-stretch mx-auto min-w-0" style="width: 150px; min-width: 150px; max-width: 150px;">
              ${(regularFeatBadgeItems.length > 0 || regularPromptButtons.length > 0) ? (regularFeatBadgeItems.join('') + regularPromptButtons.join('')) : '<span class="text-slate-600 text-[10px] italic leading-none py-1">-</span>'}
            </div>
          </td>
          <td class="py-2 font-sans align-top text-center" style="width: 156px; min-width: 156px; max-width: 156px; padding-left: 3px; padding-right: 3px;">
            <div class="flex flex-col gap-1.5 items-stretch mx-auto min-w-0" style="width: 150px; min-width: 150px; max-width: 150px;">
              ${(statBadgeItem || otherBonusBadgeItems.length > 0 || pendingBonusButtons.length > 0) ? ((statBadgeItem || '') + otherBonusBadgeItems.join('') + pendingBonusButtons.join('')) : '<span class="text-slate-600 text-[10px] italic leading-none py-1">-</span>'}
            </div>
          </td>
          <td class="py-2 align-top text-center whitespace-nowrap shrink-0" style="width: 54px; min-width: 54px; max-width: 54px; padding-left: 2px; padding-right: 4px;">
            <div class="flex flex-col items-center justify-start leading-none">
              <button type="button" data-action="progression:open-level-actions" data-level-idx="${idx}" aria-haspopup="menu" class="text-slate-400 hover:text-amber-300 p-0.5 text-sm leading-none font-bold transition cursor-pointer" title="Level actions">⋯</button>
            </div>
          </td>
        `;
        tbody.appendChild(tr);

        if (mobileCardsContainer) {
          const mCard = document.createElement('div');
          mCard.className = isActive
            ? 'p-2.5 space-y-2 hover:bg-slate-900/60 transition'
            : 'p-2.5 space-y-2 opacity-60 bg-slate-950/50 italic';

          const classItemsHtml = (abilityBadgeItems.length > 0 || classBonusBadgeItems.length > 0 || pendingClassBonusButtons.length > 0)
            ? (abilityBadgeItems.join('') + classBonusBadgeItems.join('') + pendingClassBonusButtons.join(''))
            : '';
          const featItemsHtml = (regularFeatBadgeItems.length > 0 || regularPromptButtons.length > 0)
            ? (regularFeatBadgeItems.join('') + regularPromptButtons.join(''))
            : '';
          const bonusItemsHtml = (statBadgeItem || otherBonusBadgeItems.length > 0 || pendingBonusButtons.length > 0)
            ? ((statBadgeItem || '') + otherBonusBadgeItems.join('') + pendingBonusButtons.join(''))
            : '';

          mCard.innerHTML = `
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-2 min-w-0 flex-1">
                <span class="inline-flex items-center justify-center px-2 py-0.5 rounded bg-amber-950/90 border border-amber-600/80 text-amber-300 font-extrabold text-xs font-mono shrink-0">Lv.${lvl.level}</span>
                <span data-action="entity:inspect" data-entity-kind="class" data-entity-name="${UI.escapeAttr(lvl.className || '')}" data-level-index="${idx}" class="font-sans font-bold text-white text-xs leading-tight break-words min-w-0 cursor-pointer hover:underline hover:text-amber-300 transition" title="${UI.escapeAttr(lvl.className)}-${classLevelSoFar}">${UI.escapeHtml(lvl.className)}-${classLevelSoFar}</span>
                <label class="inline-flex items-center gap-1 shrink-0 ${isToggleDisabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}" title="${toggleTitle}">
                  <input type="checkbox" data-change-action="progression:toggle-level-active" data-level-idx="${idx}" ${isActive ? 'checked' : ''} ${isToggleDisabled ? 'disabled' : ''} class="w-3.5 h-3.5 rounded text-emerald-500 m-0 ${isToggleDisabled ? 'cursor-not-allowed' : 'cursor-pointer'}">
                  <span class="badge ${isActive ? 'bg-emerald-950 text-emerald-300 border-emerald-600' : 'bg-slate-800 text-slate-400 border-slate-700'} text-[10px] px-1 py-0.5 leading-none font-bold whitespace-nowrap">
                    ${isActive ? 'ACTIVE' : 'PLAN'}
                  </span>
                </label>
              </div>
              <div class="flex items-center gap-1.5 shrink-0">
                <button type="button" data-action="progression:open-level-actions" data-level-idx="${idx}" aria-haspopup="menu" class="ui-btn-icon-sm bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-amber-300 font-bold" title="Level actions">⋯</button>
              </div>
            </div>
            <div class="flex flex-wrap items-center gap-y-1 px-2 py-1 rounded-lg bg-slate-900/90 border border-slate-800/90 font-mono text-[10px]">
              <span class="text-slate-400 font-bold">HD: <strong class="text-slate-200">${lvl.hd}</strong></span>
              <span class="text-slate-700">•</span>
              <span class="text-emerald-400 font-bold" title="Level Hit Die: +${lvl.hpGain} | Con: ${conModStr}">HP: +${lvl.hpGain}</span>
              <span class="text-slate-700">•</span>
              <span class="text-sky-400 font-bold">BAB: +${rowBab}</span>
              <span class="text-slate-700">•</span>
              <span class="text-slate-300 font-bold">F/R/W: +${rowFort}/+${rowRef}/+${rowWill}</span>
              <span class="text-slate-700">•</span>
              <span class="text-indigo-300 font-bold">Skill: ${lvl.skillPts || 4}</span>
            </div>
            ${(classItemsHtml || featItemsHtml || bonusItemsHtml) ? `
              <div class="space-y-1.5 pt-0.5 font-sans">
                ${classItemsHtml ? `
                  <div class="space-y-1">
                    <div class="text-[10px] font-bold uppercase tracking-wider text-sky-400/90">Class Features</div>
                    <div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; align-items: center;">${classItemsHtml}</div>
                  </div>
                ` : ''}
                ${featItemsHtml ? `
                  <div class="space-y-1">
                    <div class="text-[10px] font-bold uppercase tracking-wider text-emerald-400/90">Feats</div>
                    <div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; align-items: center;">${featItemsHtml}</div>
                  </div>
                ` : ''}
                ${bonusItemsHtml ? `
                  <div class="space-y-1">
                    <div class="text-[10px] font-bold uppercase tracking-wider text-amber-400/90">Bonus &amp; Ability</div>
                    <div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; align-items: center;">${bonusItemsHtml}</div>
                  </div>
                ` : ''}
              </div>
            ` : ''}
          `;
          mobileCardsContainer.appendChild(mCard);
        }
      });
      wireProgressionEntityInspectors();
    }

    function wireProgressionEntityInspectors() {
      const raceName = String((character && character.race) || '').trim();
      const raceBadge = document.getElementById('core-profile-race-badge');
      if (raceBadge && raceName) {
        raceBadge.setAttribute('data-action', 'entity:inspect');
        raceBadge.setAttribute('data-entity-kind', 'race');
        raceBadge.setAttribute('data-entity-name', raceName);
        raceBadge.style.cursor = 'pointer';
      }
      const raceEl = document.getElementById('core-profile-race');
      if (raceEl && raceName && !/^(INPUT|SELECT|TEXTAREA)$/i.test(raceEl.tagName)) {
        raceEl.setAttribute('data-action', 'entity:inspect');
        raceEl.setAttribute('data-entity-kind', 'race');
        raceEl.setAttribute('data-entity-name', raceName);
        raceEl.style.cursor = 'pointer';
      }
      const tplBar = document.getElementById('core-profile-template-summary-bar');
      if (tplBar) {
        const templates = Array.isArray(character && character.templates) ? character.templates : [];
        const pills = tplBar.querySelectorAll('span, button, a');
        pills.forEach((pill, i) => {
          if (pill.getAttribute('data-action')) return;
          const rawTxt = String(pill.textContent || '').replace(/^[🧬✨⚙️\s]+/, '').replace(/\(\s*LA[^)]*\)/i, '').trim();
          const tplObj = templates[i];
          const tplName = (tplObj && (typeof tplObj === 'string' ? tplObj : tplObj.name)) || rawTxt;
          if (!tplName || /^templates?:/i.test(tplName)) return;
          pill.setAttribute('data-action', 'entity:inspect');
          pill.setAttribute('data-entity-kind', 'template');
          pill.setAttribute('data-entity-name', tplName);
          if (tplObj && typeof tplObj === 'object' && tplObj.id) {
            pill.setAttribute('data-entity-id', tplObj.id);
          }
          pill.style.cursor = 'pointer';
        });
      }
    }

    // D&D 3.5e RAW Core Skills Catalog (52 Official Skills)
    const DND35_CORE_SKILLS = [
      { key: "appraise", name: "Appraise", stat: "int", acp: false, untrained: true },
      { key: "autohypnosis", name: "Autohypnosis", stat: "wis", acp: false, untrained: false },
      { key: "balance", name: "Balance", stat: "dex", acp: true, untrained: true },
      { key: "bluff", name: "Bluff", stat: "cha", acp: false, untrained: true },
      { key: "climb", name: "Climb", stat: "str", acp: true, untrained: true },
      { key: "concentration", name: "Concentration", stat: "con", acp: false, untrained: true },
      { key: "craft_alchemy", name: "Craft (Alchemy)", stat: "int", acp: false, untrained: false, note: "Creating alchemical items requires being trained and a spellcaster (CL 1+, PHB p.70)." },
      { key: "craft_armor", name: "Craft (Armorsmithing)", stat: "int", acp: false, untrained: true },
      { key: "craft_weapon", name: "Craft (Weaponsmithing)", stat: "int", acp: false, untrained: true },
      { key: "decipher_script", name: "Decipher Script", stat: "int", acp: false, untrained: false },
      { key: "diplomacy", name: "Diplomacy", stat: "cha", acp: false, untrained: true },
      { key: "disable_device", name: "Disable Device", stat: "int", acp: false, untrained: false },
      { key: "disguise", name: "Disguise", stat: "cha", acp: false, untrained: true },
      { key: "escape_artist", name: "Escape Artist", stat: "dex", acp: true, untrained: true },
      { key: "forgery", name: "Forgery", stat: "int", acp: false, untrained: true },
      { key: "gather_information", name: "Gather Information", stat: "cha", acp: false, untrained: true },
      { key: "handle_animal", name: "Handle Animal", stat: "cha", acp: false, untrained: false },
      { key: "heal", name: "Heal", stat: "wis", acp: false, untrained: true },
      { key: "hide", name: "Hide", stat: "dex", acp: true, untrained: true },
      { key: "intimidate", name: "Intimidate", stat: "cha", acp: false, untrained: true },
      { key: "jump", name: "Jump", stat: "str", acp: true, untrained: true },
      { key: "k_arcana", name: "Knowledge (Arcana)", stat: "int", acp: false, untrained: false },
      { key: "k_arch", name: "Knowledge (Architecture & Engineering)", stat: "int", acp: false, untrained: false },
      { key: "k_dungeon", name: "Knowledge (Dungeoneering)", stat: "int", acp: false, untrained: false },
      { key: "k_geo", name: "Knowledge (Geography)", stat: "int", acp: false, untrained: false },
      { key: "k_history", name: "Knowledge (History)", stat: "int", acp: false, untrained: false },
      { key: "k_local", name: "Knowledge (Local)", stat: "int", acp: false, untrained: false },
      { key: "k_nature", name: "Knowledge (Nature)", stat: "int", acp: false, untrained: false },
      { key: "k_nobility", name: "Knowledge (Nobility & Royalty)", stat: "int", acp: false, untrained: false },
      { key: "k_religion", name: "Knowledge (Religion)", stat: "int", acp: false, untrained: false },
      { key: "k_planes", name: "Knowledge (The Planes)", stat: "int", acp: false, untrained: false },
      { key: "k_psionics", name: "Knowledge (Psionics)", stat: "int", acp: false, untrained: false },
      { key: "listen", name: "Listen", stat: "wis", acp: false, untrained: true },
      { key: "martial_lore", name: "Martial Lore", stat: "int", acp: false, untrained: false },
      { key: "move_silently", name: "Move Silently", stat: "dex", acp: true, untrained: true },
      { key: "open_lock", name: "Open Lock", stat: "dex", acp: false, untrained: false },
      { key: "perform", name: "Perform", stat: "cha", acp: false, untrained: true },
      { key: "profession", name: "Profession", stat: "wis", acp: false, untrained: false },
      { key: "psicraft", name: "Psicraft", stat: "int", acp: false, untrained: false },
      { key: "ride", name: "Ride", stat: "dex", acp: false, untrained: true },
      { key: "search", name: "Search", stat: "int", acp: false, untrained: true },
      { key: "sense_motive", name: "Sense Motive", stat: "wis", acp: false, untrained: true },
      { key: "sleight_of_hand", name: "Sleight of Hand", stat: "dex", acp: true, untrained: false },
      { key: "spellcraft", name: "Spellcraft", stat: "int", acp: false, untrained: false },
      { key: "spot", name: "Spot", stat: "wis", acp: false, untrained: true },
      { key: "survival", name: "Survival", stat: "wis", acp: false, untrained: true },
      { key: "swim", name: "Swim", stat: "str", acp: true, untrained: true },
      { key: "truespeak", name: "Truespeak", stat: "int", acp: false, untrained: false },
      { key: "tumble", name: "Tumble", stat: "dex", acp: true, untrained: false },
      { key: "umd", name: "Use Magic Device", stat: "cha", acp: false, untrained: false },
      { key: "use_psionic_device", name: "Use Psionic Device", stat: "cha", acp: false, untrained: false },
      { key: "use_rope", name: "Use Rope", stat: "dex", acp: false, untrained: true }
    ];

    // Consolidated Skills House Rule Definition (7 Default Merged Groups)
    const DEFAULT_CONSOLIDATED_SKILL_GROUPS = [
      {
        key: "athletics",
        name: "Athletics",
        stat: "str",
        acp: true,
        icon: "🏃",
        components: ["climb", "jump", "swim"],
        compLabels: "Climb + Jump + Swim",
        desc: "Combines Climb, Jump, and Swim into a single physical athletics skill."
      },
      {
        key: "stealth",
        name: "Stealth",
        stat: "dex",
        acp: true,
        icon: "🥷",
        components: ["hide", "move_silently"],
        compLabels: "Hide + Move Silently",
        desc: "Combines visual concealment (Hide) and silent movement (Move Silently)."
      },
      {
        key: "perception",
        name: "Perception",
        stat: "wis",
        acp: false,
        icon: "👁️",
        components: ["spot", "listen"],
        compLabels: "Spot + Listen",
        desc: "Combines visual awareness (Spot) and auditory awareness (Listen)."
      },
      {
        key: "acrobatics",
        name: "Acrobatics",
        stat: "dex",
        acp: true,
        icon: "🤸",
        components: ["tumble", "balance", "escape_artist"],
        compLabels: "Tumble + Balance + Escape Artist",
        desc: "Combines Tumble, Balance, and Escape Artist."
      },
      {
        key: "thievery",
        name: "Thievery",
        stat: "dex",
        acp: false,
        icon: "🗝️",
        components: ["open_lock", "disable_device", "sleight_of_hand"],
        compLabels: "Open Lock + Disable Device + Sleight of Hand",
        desc: "Combines lockpicking, disabling traps, and legerdemain."
      },
      {
        key: "diplomacy_merged",
        name: "Persuasion & Social",
        stat: "cha",
        acp: false,
        icon: "🗣️",
        components: ["diplomacy", "gather_information"],
        compLabels: "Diplomacy + Gather Information",
        desc: "Combines social persuasion (Diplomacy) and urban rumor gathering (Gather Information)."
      },
      {
        key: "linguistics",
        name: "Linguistics",
        stat: "int",
        acp: false,
        icon: "📜",
        components: ["decipher_script", "forgery"],
        compLabels: "Decipher Script + Forgery",
        desc: "Combines deciphering ancient scripts and creating/detecting forgeries."
      }
    ];

    function getConsolidatedSkillGroups() {
      if (character?.settings?.consolidatedSkillGroups && Array.isArray(character.settings.consolidatedSkillGroups) && character.settings.consolidatedSkillGroups.length > 0) {
        return character.settings.consolidatedSkillGroups;
      }
      return JSON.parse(JSON.stringify(DEFAULT_CONSOLIDATED_SKILL_GROUPS));
    }
    const DND35_CONSOLIDATED_SKILLS = DEFAULT_CONSOLIDATED_SKILL_GROUPS;
    if (typeof window !== 'undefined') {
      window.DEFAULT_CONSOLIDATED_SKILL_GROUPS = DEFAULT_CONSOLIDATED_SKILL_GROUPS;
      window.getConsolidatedSkillGroups = getConsolidatedSkillGroups;
      window.DND35_CONSOLIDATED_SKILLS = DND35_CONSOLIDATED_SKILLS;
    }

    let activeSkillFilter = localStorage.getItem('dnd35_skill_filter') || 'class'; // 'all' | 'class' | 'trained'
    let activeSkillStatFilter = localStorage.getItem('dnd35_skill_stat_filter') || 'all'; // 'all' | 'str' | 'dex' ...

    function setSkillFilter(filterMode) {
      activeSkillFilter = filterMode;
      try {
        localStorage.setItem('dnd35_skill_filter', filterMode);
      } catch (e) { reportError('char_progression:setSkillFilter', e); }
      const btnAll = document.getElementById('btn-skill-filter-all');
      const btnClass = document.getElementById('btn-skill-filter-class');
      const btnTrained = document.getElementById('btn-skill-filter-trained');
      if (btnAll) btnAll.className = filterMode === 'all' ? 'ui-btn-sm h-7 px-2.5 rounded-lg text-[11px] font-bold bg-amber-600 text-white transition cursor-pointer inline-flex items-center' : 'ui-btn-sm h-7 px-2.5 rounded-lg text-[11px] font-bold bg-slate-800 hover:bg-slate-700 text-slate-300 transition cursor-pointer inline-flex items-center';
      if (btnClass) btnClass.className = filterMode === 'class' ? 'ui-btn-sm h-7 px-2.5 rounded-lg text-[11px] font-bold bg-amber-600 text-white transition cursor-pointer inline-flex items-center' : 'ui-btn-sm h-7 px-2.5 rounded-lg text-[11px] font-bold bg-slate-800 hover:bg-slate-700 text-slate-300 transition cursor-pointer inline-flex items-center';
      if (btnTrained) btnTrained.className = filterMode === 'trained' ? 'ui-btn-sm h-7 px-2.5 rounded-lg text-[11px] font-bold bg-amber-600 text-white transition cursor-pointer inline-flex items-center' : 'ui-btn-sm h-7 px-2.5 rounded-lg text-[11px] font-bold bg-slate-800 hover:bg-slate-700 text-slate-300 transition cursor-pointer inline-flex items-center';
      renderSkills();
    }

    function setSkillStatFilter(stat) {
      activeSkillStatFilter = (stat || 'all').toLowerCase();
      try {
        localStorage.setItem('dnd35_skill_stat_filter', activeSkillStatFilter);
      } catch (e) { reportError('char_progression:setSkillStatFilter', e); }
      renderSkills();
    }

    function onSkillSearchInput(val) {
      try {
        if (val && val.trim()) {
          localStorage.setItem('dnd35_skill_search', val.trim());
        } else {
          localStorage.removeItem('dnd35_skill_search');
        }
      } catch (e) { reportError('char_progression:onSkillSearchInput', e); }
      renderSkills();
    }

    function clearSkillSearch() {
      const input = document.getElementById('skill-search-input');
      if (input) {
        input.value = '';
        try { localStorage.removeItem('dnd35_skill_search'); } catch (e) { reportError('char_progression:clearSkillSearch', e); }
        renderSkills();
      }
    }

    function initSkillFilters() {
      try {
        const savedFilter = localStorage.getItem('dnd35_skill_filter') || 'class';
        activeSkillFilter = savedFilter;
        const btnAll = document.getElementById('btn-skill-filter-all');
        const btnClass = document.getElementById('btn-skill-filter-class');
        const btnTrained = document.getElementById('btn-skill-filter-trained');
        if (btnAll) btnAll.className = savedFilter === 'all' ? 'ui-btn-sm h-7 px-2.5 rounded-md text-[11px] font-bold bg-amber-600 text-white transition cursor-pointer inline-flex items-center justify-center' : 'ui-btn-sm h-7 px-2.5 rounded-md text-[11px] font-bold bg-slate-800 hover:bg-slate-700 text-slate-300 transition cursor-pointer inline-flex items-center justify-center';
        if (btnClass) btnClass.className = savedFilter === 'class' ? 'ui-btn-sm h-7 px-2.5 rounded-md text-[11px] font-bold bg-amber-600 text-white transition cursor-pointer inline-flex items-center justify-center' : 'ui-btn-sm h-7 px-2.5 rounded-md text-[11px] font-bold bg-slate-800 hover:bg-slate-700 text-slate-300 transition cursor-pointer inline-flex items-center justify-center';
        if (btnTrained) btnTrained.className = savedFilter === 'trained' ? 'ui-btn-sm h-7 px-2.5 rounded-md text-[11px] font-bold bg-amber-600 text-white transition cursor-pointer inline-flex items-center justify-center' : 'ui-btn-sm h-7 px-2.5 rounded-md text-[11px] font-bold bg-slate-800 hover:bg-slate-700 text-slate-300 transition cursor-pointer inline-flex items-center justify-center';

        const savedStat = localStorage.getItem('dnd35_skill_stat_filter') || 'all';
        activeSkillStatFilter = savedStat;
        const statSel = document.getElementById('skill-stat-filter');
        if (statSel) statSel.value = savedStat;

        const savedSearch = localStorage.getItem('dnd35_skill_search');
        const searchInput = document.getElementById('skill-search-input');
        if (searchInput && savedSearch !== null && savedSearch !== undefined) {
          searchInput.value = savedSearch;
        }
      } catch (e) { reportError('char_progression:initSkillFilters', e); }
    }

    function normalizeSkillName(rawName) {
      if (!rawName || typeof rawName !== 'string') return '';
      let s = rawName.trim();
      // Convert legacy colon subskill format "Knowledge: Arcana" or "Craft: Alchemy" -> "Knowledge (Arcana)" / "Craft (Alchemy)"
      const colonMatch = s.match(/^(Knowledge|Craft|Profession|Perform)\s*:\s*(.+)$/i);
      if (colonMatch) {
        const prefix = colonMatch[1].charAt(0).toUpperCase() + colonMatch[1].slice(1).toLowerCase();
        let sub = colonMatch[2].trim();
        if (prefix === 'Knowledge' && /^architecture$/i.test(sub)) sub = 'Architecture & Engineering';
        if (prefix === 'Knowledge' && /^nobility$/i.test(sub)) sub = 'Nobility & Royalty';
        s = `${prefix} (${sub})`;
      }
      return s;
    }
    window.normalizeSkillName = normalizeSkillName;

    function ensureAllSkills(char) {
      if (!char) return;
      if (!Array.isArray(char.skills)) char.skills = [];

      const classSkillsSet = (typeof getCharacterClassSkillsSet === 'function')
        ? getCharacterClassSkillsSet(char)
        : new Set();

      // Normalize all existing skill names first
      char.skills.forEach(s => {
        if (s && s.name) {
          s.name = normalizeSkillName(s.name);
        }
      });

      const consumedIndices = new Set();
      const canonicalSkills = [];

      DND35_CORE_SKILLS.forEach(core => {
        const cName = core.name.toLowerCase().trim();
        const cRaw = core.key.replace(/_/g, ' ');
        const matchedIndices = [];

        char.skills.forEach((s, idx) => {
          if (!s || consumedIndices.has(idx)) return;
          if (s.key && s.key === core.key) {
            matchedIndices.push(idx);
            return;
          }
          const sName = normalizeSkillName(s.name || '').toLowerCase().trim();
          if (sName && (sName === cName || sName === cRaw)) {
            matchedIndices.push(idx);
          }
        });

        const isOfficialClass = classSkillsSet.has(core.key);

        if (matchedIndices.length === 0) {
          canonicalSkills.push({
            key: core.key,
            name: core.name,
            stat: core.stat,
            ranks: 0,
            misc: 0,
            acp: core.acp,
            untrained: core.untrained,
            isClass: isOfficialClass
          });
        } else {
          matchedIndices.forEach(idx => consumedIndices.add(idx));
          const primary = char.skills[matchedIndices[0]];
          let maxRanks = 0;
          let maxMisc = 0;
          let anyClass = false;
          let hasExplicitClass = false;

          matchedIndices.forEach(idx => {
            const entry = char.skills[idx];
            const r = Number(entry.ranks) || 0;
            const m = Number(entry.misc) || 0;
            if (r > maxRanks) maxRanks = r;
            if (m > maxMisc || (maxMisc === 0 && m !== 0)) maxMisc = m;
            if (entry.isClass !== undefined) {
              hasExplicitClass = true;
              if (entry.isClass) anyClass = true;
            }
          });

          primary.key = core.key;
          primary.name = core.name;
          if (primary.stat === undefined) primary.stat = core.stat;
          if (primary.acp === undefined) primary.acp = core.acp;
          if (primary.untrained === undefined) primary.untrained = core.untrained;
          primary.ranks = maxRanks;
          primary.misc = maxMisc;

          if (!hasExplicitClass) {
            primary.isClass = isOfficialClass;
          } else if (isOfficialClass && !char._classSkillsInitialized) {
            primary.isClass = true;
          } else {
            primary.isClass = anyClass;
          }

          canonicalSkills.push(primary);
        }
      });

      // Preserve any custom non-core skills (with Turkish parentheticals stripped)
      char.skills.forEach((s, idx) => {
        if (!s || consumedIndices.has(idx)) return;
        s.name = normalizeSkillName(s.name || s.key || 'Custom Skill');
        canonicalSkills.push(s);
      });

      char.skills = canonicalSkills;

      if (classSkillsSet.size > 0 && !char._classSkillsInitialized) {
        char._classSkillsInitialized = true;
      }
    }

    // Explicit User Action: Auto-Sync Class Skills from Toolbar
    function autoSyncClassSkills(showToast = true) {
      if (!character) return;
      const classSkillsSet = (typeof getCharacterClassSkillsSet === 'function')
        ? getCharacterClassSkillsSet(character)
        : new Set();

      if (classSkillsSet.size === 0) {
        if (showToast && typeof showDiceToast === 'function') {
          showDiceToast({
            title: 'No Class Found',
            text: 'Please assign a valid class (Fighter, Rogue, etc.) to your character first.',
            color: 'amber'
          });
        }
        return;
      }

      if (!Array.isArray(character.skills)) ensureAllSkills(character);

      let syncedCount = 0;
      character.skills.forEach(sk => {
        if (classSkillsSet.has(sk.key)) {
          if (!sk.isClass) {
            sk.isClass = true;
            syncedCount++;
          }
        }
      });
      character._classSkillsInitialized = true;
      saveStateToStorage(true);
      renderSkills();

      if (showToast && typeof showDiceToast === 'function') {
        showDiceToast({
          title: '⭐ Class Skills Synced',
          text: `Synced ${classSkillsSet.size} official class skills (⭐) for ${character.classes || 'Class'}.`,
          color: 'emerald'
        });
      }
    }

    // Total Skill Points Calculation from Classes & Levels (single source via rulesets/dnd35.js)
    function calculateTotalSkillPoints(char) {
      if (!char) return 0;
      const calcLvlPts = (base, iMod, rBonus, isFirst) => (
        typeof RuleEngine !== 'undefined' && RuleEngine.rulesets?.dnd35?.calcLevelSkillPoints
          ? RuleEngine.rulesets.dnd35.calcLevelSkillPoints(base, iMod, rBonus, isFirst)
          : (isFirst ? (Math.max(1, base + iMod) + rBonus) * 4 : Math.max(1, base + iMod) + rBonus)
      );
      const prog = char.levelProgression;
      if (Array.isArray(prog) && prog.length > 0) {
        const activeRows = prog.filter(row => row && row.active !== false);
        const totalFromProg = activeRows.reduce((sum, row) => sum + (Number(row.skillPts) || 0), 0);
        if (totalFromProg > 0) return totalFromProg;
      }

      const intMod = (typeof RuleEngine !== 'undefined' && RuleEngine.getAbilityMod)
        ? RuleEngine.getAbilityMod(char.abilities?.int || 10)
        : Math.floor(((char.abilities?.int || 10) - 10) / 2);
      const isHuman = _raceSkillBonus(char);

      let totalPts = 0;
      let currentLevelIndex = 1;
      const classStr = char.classes || '';
      const classParts = classStr.split('/').map(s => s.trim()).filter(Boolean);

      if (classParts.length > 0) {
        classParts.forEach(cp => {
          const match = cp.match(/^([A-Za-z\s]+?)\s*(\d+)$/);
          if (match) {
            const cName = match[1].trim();
            const cLvl = parseInt(match[2], 10) || 1;
            const cDef = (typeof getAvailableClassDefs === 'function' ? getAvailableClassDefs()[cName] : null)
              || (typeof RuleEngine !== 'undefined' && RuleEngine.getClassDef ? RuleEngine.getClassDef(cName) : null)
              || (typeof DND35_CLASS_DEFS !== 'undefined' && DND35_CLASS_DEFS[cName] ? DND35_CLASS_DEFS[cName] : null)
              || { skills: 2 };
            const baseSkill = cDef.skills || 2;

            for (let l = 0; l < cLvl; l++) {
              totalPts += calcLvlPts(baseSkill, intMod, isHuman, currentLevelIndex === 1);
              currentLevelIndex++;
            }
          }
        });
      }

      if (totalPts > 0) return totalPts;

      const charLvl = Number(char.level) || 1;
      totalPts = calcLvlPts(2, intMod, isHuman, true);
      if (charLvl > 1) {
        totalPts += (charLvl - 1) * calcLvlPts(2, intMod, isHuman, false);
      }
      return totalPts;
    }

    // Spent Skill Points Calculation based on current mode
    function calculateSpentSkillPoints(char, isMerged) {
      if (!char || !Array.isArray(char.skills)) return 0;
      let totalSpent = 0;

      if (isMerged) {
        const handledKeys = new Set();
        getConsolidatedSkillGroups().forEach(conDef => {
          const compSkills = char.skills.filter(s => (conDef.components || []).includes(s.key));
          (conDef.components || []).forEach(k => handledKeys.add(k));
          const ranks = Math.max(0, ...compSkills.map(s => Number(s.ranks) || 0));
          const isClass = compSkills.some(s => s.isClass);
          const ccRanks = isClass ? Math.min(ranks, Math.max(0, ...compSkills.map(s => Number(s.crossClassRanks) || 0))) : 0;
          totalSpent += isClass ? ((ranks - ccRanks) + (ccRanks * 2)) : (ranks * 2);
        });

        char.skills.forEach(sk => {
          if (!handledKeys.has(sk.key)) {
            const ranks = Number(sk.ranks) || 0;
            const ccRanks = sk.isClass ? Math.min(ranks, Math.max(0, Number(sk.crossClassRanks) || 0)) : 0;
            totalSpent += sk.isClass ? ((ranks - ccRanks) + (ccRanks * 2)) : (ranks * 2);
          }
        });
      } else {
        char.skills.forEach(sk => {
          const ranks = Number(sk.ranks) || 0;
          const ccRanks = sk.isClass ? Math.min(ranks, Math.max(0, Number(sk.crossClassRanks) || 0)) : 0;
          totalSpent += sk.isClass ? ((ranks - ccRanks) + (ccRanks * 2)) : (ranks * 2);
        });
      }

      // Each skill trick costs 2 skill points (Complete Scoundrel p.83)
      if (typeof RuleEngine !== 'undefined' && typeof RuleEngine.countSkillTricks === 'function') {
        totalSpent += RuleEngine.countSkillTricks(char) * 2;
      }
      return totalSpent;
    }

    // Toggle Class Skill for a given skill key
    function toggleSkillClass(skillKey) {
      ensureAllSkills(character);
      const isMerged = character.settings?.mergeSkills !== false;
      const conGroups = getConsolidatedSkillGroups();
      const consolidated = isMerged ? conGroups.find(c => c.key === skillKey) : null;

      const usedStore = (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function');
      if (usedStore) {
        CharStore.dispatch({
          type: 'progression/toggleSkillClass',
          payload: {
            skillKey: skillKey,
            components: consolidated ? consolidated.components : null
          },
          meta: { label: `Toggle Class Skill (${skillKey})` }
        });
      } else if (consolidated) {
        // Toggle all components
        const compSkills = (character.skills || []).filter(s => (consolidated.components || []).includes(s.key));
        const anyClass = compSkills.some(s => s.isClass);
        const newState = !anyClass;
        compSkills.forEach(s => { s.isClass = newState; });
      } else {
        const sk = (character.skills || []).find(s => s.key === skillKey || s.name === skillKey);
        if (sk) {
          sk.isClass = !sk.isClass;
        }
      }
      if (!usedStore) saveStateToStorage(true);
      renderSkills();
      if (typeof renderAll === 'function') renderAll({ skipRecompute: usedStore });
    }

    // Interactive Rank Adjustment with strict Skill Points Pool limit
    function adjustSkillRank(skillKey, delta) {
      ensureAllSkills(character);
      const isMerged = character.settings?.mergeSkills !== false;
      const conGroups = getConsolidatedSkillGroups();
      const consolidated = isMerged ? conGroups.find(c => c.key === skillKey) : null;

      const charLevel = Number(character.level) || 1;
      const maxClassRank = charLevel + 3;
      const maxCrossRank = Math.floor((charLevel + 3) / 2 * 10) / 10;

      let currentRanks = 0;
      let isClass = false;

      if (consolidated) {
        const compSkills = (character.skills || []).filter(s => consolidated.components.includes(s.key));
        currentRanks = Math.max(0, ...compSkills.map(s => Number(s.ranks) || 0));
        isClass = compSkills.some(s => s.isClass);
      } else {
        const sk = (character.skills || []).find(s => s.key === skillKey || s.name === skillKey);
        if (sk) {
          currentRanks = Number(sk.ranks) || 0;
          isClass = !!sk.isClass;
        }
      }

      const maxAllowedRank = isClass ? maxClassRank : maxCrossRank;

      if (delta > 0) {
        // Check max rank cap
        if (currentRanks + delta > maxAllowedRank) {
          showDiceTopToast({
            icon: '⚠️',
            title: 'Maximum Rank Cap',
            breakdown: `Maximum ranks allowed at this level: ${maxAllowedRank} (${isClass ? 'Class Skill' : 'Cross-Class'})`,
            total: `${currentRanks}/${maxAllowedRank}`
          });
          return;
        }

        // Check skill points budget (Informative warning; does not hard-block to support Fazla Harcama / Homebrew)
        const totalPts = calculateTotalSkillPoints(character);
        const spentPts = calculateSpentSkillPoints(character, isMerged);
        const pointCost = isClass ? 1 : 2;
        const totalCost = Math.round(delta * pointCost * 10) / 10;

        if (spentPts + totalCost > totalPts) {
          const excess = Math.round(((spentPts + totalCost) - totalPts) * 10) / 10;
          showDiceTopToast({
            icon: '⚠️',
            title: 'Skill Point Budget Exceeded',
            breakdown: `Official skill point budget: ${totalPts} (Spent: ${spentPts + totalCost}). Over budget by +${excess} pts.`,
            total: `+${excess}`
          });
        }
      }

      const newRanks = Math.max(0, currentRanks + delta);

      const usedStore = (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function');
      if (usedStore) {
        CharStore.dispatch({
          type: 'progression/adjustSkillRank',
          payload: {
            skillKey: skillKey,
            delta: delta,
            components: consolidated ? consolidated.components : null
          },
          meta: { label: `${delta >= 0 ? '+' : ''}${delta} Skill Rank (${skillKey})` }
        });
      } else if (consolidated) {
        const compSkills = (character.skills || []).filter(s => consolidated.components.includes(s.key));
        compSkills.forEach(s => { s.ranks = newRanks; });
      } else {
        const sk = (character.skills || []).find(s => s.key === skillKey || s.name === skillKey);
        if (sk) {
          sk.ranks = newRanks;
        }
      }
      if (!usedStore) saveStateToStorage(true);
      renderSkills();
      if (typeof renderAll === 'function') renderAll({ skipRecompute: usedStore });
    }

    function setSkillRank(skillKey, targetRanks) {
      ensureAllSkills(character);
      const isMerged = character.settings?.mergeSkills !== false;
      const conGroups = getConsolidatedSkillGroups();
      const consolidated = isMerged ? conGroups.find(c => c.key === skillKey) : null;

      const charLevel = Number(character.level) || 1;
      const maxClassRank = charLevel + 3;
      const maxCrossRank = Math.floor((charLevel + 3) / 2 * 10) / 10;

      let currentRanks = 0;
      let isClass = false;
      if (consolidated) {
        const compSkills = (character.skills || []).filter(s => consolidated.components.includes(s.key));
        currentRanks = Math.max(0, ...compSkills.map(s => Number(s.ranks) || 0));
        isClass = compSkills.some(s => s.isClass);
      } else {
        const sk = (character.skills || []).find(s => s.key === skillKey || s.name === skillKey);
        if (sk) {
          currentRanks = Number(sk.ranks) || 0;
          isClass = !!sk.isClass;
        }
      }

      const rawStr = String(targetRanks ?? '').trim();
      const rawNum = Number(rawStr);
      if (!rawStr || !Number.isFinite(rawNum)) {
        renderSkills();
        if (typeof renderAll === 'function') renderAll({ skipRecompute: true });
        return;
      }

      const maxAllowedRank = isClass ? maxClassRank : maxCrossRank;
      const rounded = isClass ? Math.round(rawNum) : Math.round(rawNum * 2) / 2;
      if (rounded > maxAllowedRank) {
        showDiceTopToast({
          icon: '⚠️',
          title: 'Maximum Rank Cap',
          breakdown: `Maximum ranks allowed at this level: ${maxAllowedRank} (${isClass ? 'Class Skill' : 'Cross-Class'})`,
          total: `${currentRanks}/${maxAllowedRank}`
        });
      }
      const clamped = Math.max(0, Math.min(maxAllowedRank, rounded));
      const delta = Math.round((clamped - currentRanks) * 2) / 2;
      if (delta !== 0) {
        adjustSkillRank(skillKey, delta);
      } else {
        renderSkills();
        if (typeof renderAll === 'function') renderAll({ skipRecompute: true });
      }
    }

    // Open/Close/Save Skill Consolidation Modal (Master DB linked)
    let _scmSelectedMode = true;
    let _scmWorkingGroups = [];

    function _recalcConsolidatedGroupFlags(group) {
      if (!group) return;
      const comps = group.components || [];
      group.acp = comps.some(k => {
        const c = DND35_CORE_SKILLS.find(s => s.key === k);
        return c ? Boolean(c.acp) : false;
      });
      const names = comps.map(k => {
        const c = DND35_CORE_SKILLS.find(s => s.key === k);
        return c ? c.name : k;
      });
      group.compLabels = names.join(' + ');
    }

    function renderConsolidatedSkillGroupsEditor() {
      const container = document.getElementById('consolidated-groups-editor-list');
      const countBadge = document.getElementById('scm-groups-count-badge');
      if (countBadge) countBadge.textContent = String(_scmWorkingGroups.length);
      if (!container) return;

      if (_scmWorkingGroups.length === 0) {
        container.innerHTML = `
          <div class="p-4 text-center text-xs text-slate-400 bg-slate-900/60 rounded-xl border border-dashed border-slate-800">
            No skill groups defined. Click <strong>+ Add Skill Group</strong> or <strong>Reset Defaults</strong> to create groups.
          </div>
        `;
        return;
      }

      const statOptions = ['str', 'dex', 'con', 'int', 'wis', 'cha'];

      container.innerHTML = _scmWorkingGroups.map((group, gIdx) => {
        const compKeys = new Set(group.components || []);
        const compBadges = (group.components || []).map(cKey => {
          const core = DND35_CORE_SKILLS.find(s => s.key === cKey);
          const name = core ? core.name : cKey;
          return `
            <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-800 text-slate-200 border border-slate-700">
              <span>${name}</span>
              <button type="button" data-action="progression:scm-remove-skill" data-group-idx="${gIdx}" data-skill-key="${cKey}" class="text-rose-400 hover:text-rose-200 font-bold ml-0.5 text-xs cursor-pointer" title="Remove ${name} from this group">&times;</button>
            </span>
          `;
        }).join('');

        const availableSkills = DND35_CORE_SKILLS.filter(s => !compKeys.has(s.key));
        const selectOptions = availableSkills.map(s => {
          const inOther = _scmWorkingGroups.findIndex((og, ogIdx) => ogIdx !== gIdx && (og.components || []).includes(s.key));
          const hint = inOther !== -1 ? ` (in ${UI.escapeHtml(_scmWorkingGroups[inOther].name)})` : '';
          return `<option value="${s.key}">${UI.escapeHtml(s.name)}${hint}</option>`;
        }).join('');

        const statSelectHtml = statOptions.map(st => `
          <option value="${st}" ${group.stat === st ? 'selected' : ''}>${st.toUpperCase()}</option>
        `).join('');

        return `
          <div class="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800 hover:border-slate-700 transition space-y-2">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-1.5 flex-1 min-w-0">
                <span class="text-sm shrink-0 cursor-default">${group.icon || '🔗'}</span>
                <input type="text"
                       value="${UI.escapeAttr(group.name || '')}"
                       data-input-action="progression:scm-group-name" data-group-idx="${gIdx}"
                       placeholder="Group Name..."
                       class="bg-slate-950 border border-slate-700 focus:border-emerald-500 rounded px-2 py-0.5 text-xs text-white font-bold flex-1" />
              </div>
              <div class="flex items-center gap-1.5 shrink-0">
                <select data-change-action="progression:scm-group-stat" data-group-idx="${gIdx}"
                        class="bg-slate-950 border border-slate-700 text-amber-300 font-mono font-bold text-[10px] rounded px-1.5 py-1 focus:outline-none focus:border-amber-500 cursor-pointer">
                  ${statSelectHtml}
                </select>
                <button type="button"
                        data-action="progression:scm-delete-group" data-group-idx="${gIdx}"
                        class="p-1 rounded bg-rose-950/60 hover:bg-rose-900 border border-rose-800/80 text-rose-300 hover:text-white text-xs transition cursor-pointer"
                        title="Delete Group">
                  🗑️
                </button>
              </div>
            </div>

            <!-- Member skills badges -->
            <div class="flex flex-wrap items-center gap-1 min-h-[24px]">
              ${compBadges || '<span class="text-[10px] text-slate-500 italic">No skills in this group. Add skills below.</span>'}
            </div>

            <!-- Add Skill dropdown -->
            <div class="flex items-center justify-between gap-2 pt-1 border-t border-slate-800/60 text-[10px]">
              <span class="text-slate-400">
                ACP: <strong class="${group.acp ? 'text-rose-400' : 'text-emerald-400'}">${group.acp ? 'Yes (-ACP)' : 'No'}</strong>
              </span>
              <select data-change-action="progression:scm-add-skill" data-group-idx="${gIdx}"
                      class="bg-slate-950 border border-slate-700 hover:border-slate-600 rounded px-2 py-0.5 text-[10px] text-slate-300 font-semibold focus:outline-none cursor-pointer">
                <option value="">+ Add Skill...</option>
                ${selectOptions}
              </select>
            </div>
          </div>
        `;
      }).join('');
    }

    function updateConsolidatedGroupName(idx, val) {
      if (_scmWorkingGroups[idx]) {
        _scmWorkingGroups[idx].name = val.trim() || 'Custom Group';
        _scmWorkingGroups[idx].key = val.toLowerCase().replace(/[^a-z0-9]/g, '_').slice(0, 32) || `group_${idx}`;
      }
    }

    function updateConsolidatedGroupStat(idx, val) {
      if (_scmWorkingGroups[idx]) {
        _scmWorkingGroups[idx].stat = val.toLowerCase();
      }
    }

    function removeSkillFromConsolidatedGroup(gIdx, skillKey) {
      if (!_scmWorkingGroups[gIdx]) return;
      _scmWorkingGroups[gIdx].components = (_scmWorkingGroups[gIdx].components || []).filter(k => k !== skillKey);
      _recalcConsolidatedGroupFlags(_scmWorkingGroups[gIdx]);
      renderConsolidatedSkillGroupsEditor();
    }

    function addSkillToConsolidatedGroup(gIdx, skillKey) {
      if (!skillKey || !_scmWorkingGroups[gIdx]) return;
      _scmWorkingGroups.forEach((g, idx) => {
        if (idx !== gIdx && Array.isArray(g.components)) {
          g.components = g.components.filter(k => k !== skillKey);
          _recalcConsolidatedGroupFlags(g);
        }
      });
      if (!Array.isArray(_scmWorkingGroups[gIdx].components)) {
        _scmWorkingGroups[gIdx].components = [];
      }
      if (!_scmWorkingGroups[gIdx].components.includes(skillKey)) {
        _scmWorkingGroups[gIdx].components.push(skillKey);
      }
      _recalcConsolidatedGroupFlags(_scmWorkingGroups[gIdx]);
      renderConsolidatedSkillGroupsEditor();
    }

    function deleteConsolidatedSkillGroup(idx) {
      _scmWorkingGroups.splice(idx, 1);
      renderConsolidatedSkillGroupsEditor();
    }

    function addNewConsolidatedSkillGroup() {
      const newIdx = _scmWorkingGroups.length + 1;
      _scmWorkingGroups.push({
        key: `custom_group_${Date.now()}`,
        name: `Custom Group ${newIdx}`,
        stat: "dex",
        acp: false,
        icon: "✨",
        components: [],
        compLabels: "",
        desc: "Custom consolidated skill group."
      });
      renderConsolidatedSkillGroupsEditor();
      const container = document.getElementById('consolidated-groups-editor-list');
      if (container) container.scrollTop = container.scrollHeight;
    }

    function resetConsolidatedSkillGroupsToDefault() {
      _scmWorkingGroups = JSON.parse(JSON.stringify(DEFAULT_CONSOLIDATED_SKILL_GROUPS));
      renderConsolidatedSkillGroupsEditor();
    }

    function setScmMode(isMerged) {
      _scmSelectedMode = !!isMerged;
      const btnMerge = document.getElementById('scm-btn-mode-merge');
      const btnSplit = document.getElementById('scm-btn-mode-split');
      const badgeMerge = document.getElementById('scm-badge-merge');
      const badgeSplit = document.getElementById('scm-badge-split');
      const gCount = (_scmWorkingGroups && _scmWorkingGroups.length > 0) ? _scmWorkingGroups.length : getConsolidatedSkillGroups().length;

      if (btnMerge && btnSplit) {
        if (_scmSelectedMode) {
          btnMerge.className = 'text-left p-3 rounded-xl border-2 transition relative flex flex-col justify-between bg-emerald-950/60 border-emerald-500 shadow-md';
          btnSplit.className = 'text-left p-3 rounded-xl border-2 transition relative flex flex-col justify-between bg-slate-900 border-slate-700 hover:border-slate-500';
          if (badgeMerge) {
            badgeMerge.textContent = '✓ Active';
            badgeMerge.className = 'text-[10px] bg-emerald-600 text-white font-bold px-1.5 py-0.5 rounded';
          }
          if (badgeSplit) {
            badgeSplit.textContent = '46 Skills';
            badgeSplit.className = 'text-[10px] bg-slate-800 text-slate-400 font-bold px-1.5 py-0.5 rounded';
          }
        } else {
          btnMerge.className = 'text-left p-3 rounded-xl border-2 transition relative flex flex-col justify-between bg-slate-900 border-slate-700 hover:border-slate-500';
          btnSplit.className = 'text-left p-3 rounded-xl border-2 transition relative flex flex-col justify-between bg-sky-950/60 border-sky-500 shadow-md';
          if (badgeMerge) {
            badgeMerge.textContent = `${gCount} Groups`;
            badgeMerge.className = 'text-[10px] bg-slate-800 text-slate-400 font-bold px-1.5 py-0.5 rounded';
          }
          if (badgeSplit) {
            badgeSplit.textContent = '✓ Active (RAW)';
            badgeSplit.className = 'text-[10px] bg-sky-600 text-white font-bold px-1.5 py-0.5 rounded';
          }
        }
      }
    }

    function openSkillConsolidationModal(opts = null) {
      if (!(opts && opts.forceLegacy) && window.CalmModals && typeof window.CalmModals.isCalmActive === 'function' && window.CalmModals.isCalmActive() && typeof window.CalmModals.openSkillConsolidationModal === 'function') {
        window.CalmModals.openSkillConsolidationModal();
        return;
      }
      const modal = document.getElementById('skill-consolidation-modal');
      if (!modal) return;
      const isMerged = character?.settings?.mergeSkills !== false;
      _scmWorkingGroups = JSON.parse(JSON.stringify(getConsolidatedSkillGroups()));
      setScmMode(isMerged);
      renderConsolidatedSkillGroupsEditor();
      modal.classList.remove('hidden');
    }

    function closeSkillConsolidationModal() {
      const modal = document.getElementById('skill-consolidation-modal');
      if (modal) modal.classList.add('hidden');
    }

    function saveSkillConsolidationSettings() {
      const saveDb = document.getElementById('scm-save-master-db')?.checked !== false;
      const isEnabled = _scmSelectedMode;

      if (!character.settings) character.settings = {};
      character.settings.mergeSkills = isEnabled;
      character.settings.consolidatedSkillGroups = JSON.parse(JSON.stringify(_scmWorkingGroups));

      const groups = _scmWorkingGroups;
      const groupCount = groups.length;

      if (saveDb && typeof masterDb !== 'undefined' && Array.isArray(masterDb)) {
        const ruleName = `Skill Consolidation (${groupCount} Groups)`;
        const existingIdx = masterDb.findIndex(m => (m.name || '').toLowerCase().startsWith('skill consolidation'));
        const ruleData = {
          name: ruleName,
          type: "House Rule",
          slot: "None",
          parent: "Alternative Rules",
          prereq: "-",
          source: "Unearthed Arcana / Pathfinder 1e",
          benefit: isEnabled ? `Skills consolidated into ${groupCount} groups (${groups.map(g => g.name).join(', ')}).` : "Standard 46 D&D 3.5e RAW skills active.",
          bonusType: "Rule",
          scope: "Skills",
          action: "Passive",
          actionType: "Passive",
          role: "House Rule",
          tags: ["skills", "consolidation", "houserule"],
          consolidatedSkillGroups: JSON.parse(JSON.stringify(groups)),
          skillMapping: groups.reduce((acc, g) => {
            acc[g.key] = g.components || [];
            return acc;
          }, {})
        };
        if (existingIdx >= 0) {
          masterDb[existingIdx] = Object.assign({}, masterDb[existingIdx], ruleData);
        } else {
          masterDb.push(ruleData);
        }
        if (window.RuleMaster && typeof RuleMaster.renderTable === 'function') {
          RuleMaster.renderTable();
        }
      }

      closeSkillConsolidationModal();
      saveStateToStorage(true);
      if (typeof updateHouseRuleSkillConsolidationUI === 'function') {
        updateHouseRuleSkillConsolidationUI();
      }
      renderSkills();
      showDiceTopToast({
        icon: '🔗',
        title: 'Skill Mode Updated',
        breakdown: isEnabled ? `Consolidated Skills (${groupCount} Groups) enabled!` : 'Switched back to Standard D&D 3.5e RAW (46 Skills)!',
        total: isEnabled ? 'Consolidated' : 'RAW'
      });
    }

    if (typeof window !== 'undefined') {
      window.renderConsolidatedSkillGroupsEditor = renderConsolidatedSkillGroupsEditor;
      window.updateConsolidatedGroupName = updateConsolidatedGroupName;
      window.updateConsolidatedGroupStat = updateConsolidatedGroupStat;
      window.removeSkillFromConsolidatedGroup = removeSkillFromConsolidatedGroup;
      window.addSkillToConsolidatedGroup = addSkillToConsolidatedGroup;
      window.deleteConsolidatedSkillGroup = deleteConsolidatedSkillGroup;
      window.addNewConsolidatedSkillGroup = addNewConsolidatedSkillGroup;
      window.resetConsolidatedSkillGroupsToDefault = resetConsolidatedSkillGroupsToDefault;
      window.openSkillConsolidationModal = openSkillConsolidationModal;
      window.closeSkillConsolidationModal = closeSkillConsolidationModal;
      window.saveSkillConsolidationSettings = saveSkillConsolidationSettings;
      window.setScmMode = setScmMode;
    }

    // ====================================================
    // CLERIC DOMAIN PICKER MODAL (D&D 3.5e RAW PHB p. 32)
    // ====================================================
    window._activeClericDomainPickerCtx = { levelIdx: 0, slotIdx: 0 };

    function getDomainSpellsByDomainMap() {
      const domainSpellsMap = {};
      if (typeof window !== 'undefined' && window.SrdCompendium && typeof window.SrdCompendium.getAllDomains === 'function') {
        const domains = window.SrdCompendium.getAllDomains();
        if (Array.isArray(domains) && domains.length > 0) {
          domains.forEach(d => {
            if (!d || !d.name) return;
            const rawSp = Array.isArray(d.grants?.spellLadder)
              ? d.grants.spellLadder.map(s => ({ level: s.level, name: s.spell || s.name, id: s.refId || s.id }))
              : (d.spells || []).map(s => ({ level: s.level, name: s.name, id: s.id }));
            domainSpellsMap[d.name] = rawSp;
          });
          return domainSpellsMap;
        }
      }
      const allSpells = typeof getCombinedSpellManeuverCatalog === 'function'
        ? getCombinedSpellManeuverCatalog()
        : (window.SrdCompendium && typeof window.SrdCompendium.getAllLoaded === 'function' ? window.SrdCompendium.getAllLoaded(['Spell']) : []);
      allSpells.forEach(sp => {
        const domObj = sp?.learnedAt?.domain;
        if (!domObj || typeof domObj !== 'object') return;
        Object.entries(domObj).forEach(([domName, lvl]) => {
          const numLvl = Number(lvl);
          if (isNaN(numLvl)) return;
          if (!domainSpellsMap[domName]) domainSpellsMap[domName] = [];
          if (!domainSpellsMap[domName].some(x => x.level === numLvl && x.name === sp.name)) {
            domainSpellsMap[domName].push({ level: numLvl, name: sp.name });
          }
        });
      });
      Object.values(domainSpellsMap).forEach(arr => arr.sort((a, b) => a.level - b.level));
      return domainSpellsMap;
    }

    function ensureClericDomainModalDom() {
      let modal = document.getElementById('cleric-domain-picker-modal');
      if (modal) return modal;
      modal = document.createElement('div');
      modal.id = 'cleric-domain-picker-modal';
      modal.className = 'hidden fixed inset-0 z-[180] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-3';
      modal.innerHTML = `
        <div class="bg-slate-900 border border-yellow-600/70 rounded-2xl shadow-2xl w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden">
          <div class="px-4 py-3 bg-gradient-to-r from-amber-950/90 via-slate-900 to-slate-900 border-b border-yellow-700/50 flex items-center justify-between gap-2">
            <div>
              <h3 id="cleric-domain-modal-title" class="text-sm font-extrabold text-yellow-300 flex items-center gap-2">
                <span>⚜️</span>
                <span>Select Cleric Domain (D&D 3.5e RAW)</span>
              </h3>
              <p class="text-[11px] text-slate-400">Choose one of your deity's two domains to gain its Granted Power and +1 Domain Spell Slot per spell level (1st–9th).</p>
            </div>
            <button type="button" data-action="progression:close-cleric-domain-modal" class="text-slate-400 hover:text-white text-sm font-bold px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 cursor-pointer">✕</button>
          </div>
          <div id="cleric-domain-deity-banner" class="px-3.5 py-2 bg-slate-950/90 border-b border-slate-800 text-[11px] flex flex-wrap items-center justify-between gap-2"></div>
          <div class="p-3 border-b border-slate-800 bg-slate-950/60 flex flex-wrap items-center justify-between gap-2">
            <div class="relative flex-1 min-w-[200px]">
              <input id="cleric-domain-search-input" type="text" data-input-action="progression:cleric-domain-search" placeholder="Search domains, granted powers, or domain spells..." class="w-full bg-slate-900 border border-slate-700 rounded-lg pl-8 pr-3 py-1.5 text-xs text-white font-bold focus:border-yellow-500 focus:outline-none placeholder-slate-500">
              <span class="absolute left-2.5 top-2 text-slate-400 text-xs">🔍</span>
            </div>
            <button type="button" data-action="progression:open-custom-domain-editor" class="text-xs bg-purple-950/80 hover:bg-purple-900 text-purple-300 hover:text-white border border-purple-600/70 font-bold px-3 py-1.5 rounded-lg transition flex items-center gap-1.5 cursor-pointer">
              <span>⚜️</span>
              <span>+ Create / Rule Master Domain</span>
            </button>
            <label class="inline-flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer select-none bg-slate-900 px-2.5 py-1 rounded-lg border border-slate-700 hover:border-yellow-600/60" title="Allow selecting domains outside your Deity's portfolio or Alignment restrictions (House Rule / DM Override)">
              <input id="cleric-domain-dm-override" type="checkbox" data-change-action="progression:cleric-domain-dm-override" class="accent-amber-500 rounded cursor-pointer">
              <span>DM Override (Unlock All)</span>
            </label>
            <div id="cleric-domain-current-summary" class="text-[11px] text-yellow-300 font-bold"></div>
          </div>
          <div id="cleric-domain-picker-list" class="p-3 overflow-y-auto space-y-2.5 flex-1 divide-y divide-slate-800/80"></div>
        </div>
      `;
      document.body.appendChild(modal);
      return modal;
    }

    function openClericDomainPickerModal(levelIdx = 0, slotIdx = 0, opts = null) {
      window._activeClericDomainPickerCtx = { levelIdx: Number(levelIdx) || 0, slotIdx: Number(slotIdx) || 0 };
      if (!(opts && opts.forceLegacy) && window.CalmModals && typeof window.CalmModals.isCalmActive === 'function' && window.CalmModals.isCalmActive() && typeof window.CalmModals.openClericDomainPickerModal === 'function') {
        window.CalmModals.openClericDomainPickerModal(Number(levelIdx) || 0, Number(slotIdx) || 0);
        return;
      }
      const modal = ensureClericDomainModalDom();
      const titleEl = document.getElementById('cleric-domain-modal-title');
      if (titleEl) {
        titleEl.innerHTML = `<span>⚜️</span><span>Select Cleric Domain (${slotIdx + 1}/2) — D&D 3.5e SRD</span>`;
      }
      const searchEl = document.getElementById('cleric-domain-search-input');
      if (searchEl) searchEl.value = '';
      const dmToggle = document.getElementById('cleric-domain-dm-override');
      if (dmToggle) dmToggle.checked = Boolean(_clericDomainDmOverride);
      modal.classList.remove('hidden');
      renderClericDomainPickerList();

      // Every chunk with Domain and Spell rows (srd_domains.json, srd_spells.json, srd_spells_splat.json), found through the index.
      if (window.SrdCompendium && typeof window.SrdCompendium.ensureTypesLoaded === 'function') {
        window.SrdCompendium.ensureTypesLoaded(['Domain', 'Spell']).then((arrived) => {
          if (arrived.length) renderClericDomainPickerList();
        }).catch(() => {});
      }
    }

    function closeClericDomainPickerModal() {
      const modal = document.getElementById('cleric-domain-picker-modal');
      if (modal) modal.classList.add('hidden');
    }

    function renderClericDomainPickerList() {
      const listEl = document.getElementById('cleric-domain-picker-list');
      if (!listEl) return;
      const ctx = window._activeClericDomainPickerCtx || { levelIdx: 0, slotIdx: 0 };
      const chosen = (typeof getCharacterClericDomains === 'function')
        ? getCharacterClericDomains(character)
        : (Array.isArray(character?.spellcasting?.domains) ? character.spellcasting.domains.filter(Boolean) : []);
      const currentSlotDomain = chosen[ctx.slotIdx] || null;
      const otherSlotDomain = chosen[ctx.slotIdx === 0 ? 1 : 0] || null;
      const dmOverride = Boolean(_clericDomainDmOverride);

      const deityMeta = (typeof getCharacterDeityMeta === 'function')
        ? getCharacterDeityMeta(character)
        : { found: false, isPhilosophical: true, name: character?.deity || 'None', alignment: 'Any', weapon: '-', domains: [], icon: '🌀' };
      const charAlign = character?.alignment || 'Unspecified';
      const alignCompat = (typeof checkClericDeityAlignmentCompatibility === 'function')
        ? checkClericDeityAlignmentCompatibility(charAlign, deityMeta)
        : { compatible: true, reason: '' };

      // Render Deity & Alignment Banner
      const bannerEl = document.getElementById('cleric-domain-deity-banner');
      if (bannerEl) {
        const hasSpecificDeity = deityMeta.found && !deityMeta.isPhilosophical && Array.isArray(deityMeta.domains) && deityMeta.domains.length > 0;
        const portfolioText = hasSpecificDeity
          ? `<span class="text-yellow-300 font-bold">${deityMeta.domains.join(', ')}</span>`
          : `<span class="text-slate-400 italic">All Alignment-Compatible Domains (Philosophical / No Deity Selected)</span>`;
        const favWepText = (deityMeta.weapon && deityMeta.weapon !== '-')
          ? `<span class="text-sky-300 font-mono">⚔️ Favored Weapon: ${deityMeta.weapon}</span>`
          : '';
        const alignWarnHtml = (!alignCompat.compatible)
          ? `<div class="w-full mt-1 px-2.5 py-1 rounded bg-rose-950/80 border border-rose-600/70 text-rose-200 text-[10px] font-bold flex items-center justify-between gap-2">
               <span>⚠️ ${UI.escapeHtml(alignCompat.reason)}</span>
               <button type="button" data-action="progression:domain-edit-alignment" class="underline text-rose-100 hover:text-white cursor-pointer shrink-0">Edit Alignment / Deity</button>
             </div>`
          : '';

        bannerEl.innerHTML = `
          <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span class="text-slate-300">⚖️ <strong>Alignment:</strong> <span class="text-white font-bold">${charAlign}</span></span>
            <span class="text-slate-300">${deityMeta.icon || '☀️'} <strong>Deity:</strong> <span class="text-amber-300 font-bold">${UI.escapeHtml(deityMeta.name)}</span> ${deityMeta.alignment && deityMeta.alignment !== 'Any' ? `<span class="text-slate-400">(${deityMeta.alignment})</span>` : ''}</span>
            ${favWepText}
            <span class="text-slate-300">⚜️ <strong>Deity Portfolio:</strong> ${portfolioText}</span>
          </div>
          <button type="button" data-action="progression:domain-edit-alignment" class="text-[10px] text-amber-300 hover:text-white bg-slate-900 hover:bg-slate-800 border border-slate-700 px-2 py-0.5 rounded cursor-pointer shrink-0">Change Deity / Alignment</button>
          ${alignWarnHtml}
        `;
      }

      const summaryEl = document.getElementById('cleric-domain-current-summary');
      if (summaryEl) {
        if (currentSlotDomain) {
          summaryEl.innerHTML = `Slot ${ctx.slotIdx + 1}: <span class="text-white">${currentSlotDomain}</span> <button type="button" data-action="progression:clear-cleric-domain-slot" data-slot-idx="${ctx.slotIdx}" class="ml-2 text-[10px] text-rose-300 hover:text-white bg-rose-950/80 border border-rose-700 px-2 py-0.5 rounded cursor-pointer">Clear Slot</button>`;
        } else {
          summaryEl.textContent = `Slot ${ctx.slotIdx + 1}: Empty`;
        }
      }

      const query = (document.getElementById('cleric-domain-search-input')?.value || '').toLowerCase().trim();
      
      // Load Compendium + Custom Domains (character.customDb, character.customEntries, masterDb, localStorage)
      let customDomainsList = [];
      if (typeof character !== 'undefined' && Array.isArray(character.customDb)) {
        customDomainsList.push(...character.customDb.filter(e => e && (e.type === 'Domain' || e.category === 'Cleric Domain')));
      }
      if (typeof character !== 'undefined' && character && character.customEntries && typeof character.customEntries === 'object') {
        customDomainsList.push(...Object.values(character.customEntries).filter(e => e && (e.blueprint === 'domain' || e.type === 'Domain' || e.category === 'Cleric Domain')));
      }
      if (typeof masterDb !== 'undefined' && Array.isArray(masterDb)) {
        customDomainsList.push(...masterDb.filter(e => e && (e.type === 'Domain' || e.category === 'Cleric Domain')));
      }
      try {
        const stored = localStorage.getItem('dnd35_custom_domains');
        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed)) customDomainsList.push(...parsed);
        }
      } catch (e) { reportError('char_progression:renderClericDomainPickerList', e); }

      const compendiumDomains = (window.SrdCompendium && typeof window.SrdCompendium.getAllDomains === 'function')
        ? window.SrdCompendium.getAllDomains()
        : [];

      const domainMap = new Map();
      compendiumDomains.forEach(d => {
        if (d && d.name) domainMap.set(d.name.toLowerCase(), d);
      });
      customDomainsList.forEach(d => {
        if (d && d.name) domainMap.set(d.name.toLowerCase(), d);
      });
      const allDomains = Array.from(domainMap.values());
      const domainSpellsMap = getDomainSpellsByDomainMap();

      const entries = allDomains.filter(d => {
        if (!d || !d.name) return false;
        if (!query) return true;
        const gp = String(d.grants?.grantedPower?.text || d.grantedPower?.description || d.text || d.description || '').toLowerCase();
        const spList = (domainSpellsMap[d.name] || d.spells || []).map(s => (s.name || '').toLowerCase()).join(' ');
        return d.name.toLowerCase().includes(query) || gp.includes(query) || spList.includes(query);
      }).map(d => {
        const domName = d.name;
        const meta = {
          grantedPower: d.grants?.grantedPower?.text || d.grantedPower?.description || d.text || d.description || '',
          classSkills: d.grants?.grantedPower?.classSkills || d.grantedPower?.classSkills || d.classSkills || [],
          spells: domainSpellsMap[domName] || d.spells || [],
          source: d.source || (d.isCustom ? 'Custom Domain' : 'PHB / SRD')
        };
        const elig = (typeof checkClericDomainEligibility === 'function')
          ? checkClericDomainEligibility(domName, character)
          : { eligible: true, alignmentBlocked: false, deityBlocked: false, inDeityPortfolio: false, reason: '' };
        return { domName, meta, elig };
      });

      if (entries.length === 0) {
        const safeQ = UI.escapeAttr(query);
        listEl.innerHTML = `
          <div class="py-10 text-center space-y-3">
            <span class="text-3xl block">⚜️</span>
            <p class="text-xs text-slate-300">No domain matching "<strong>${UI.escapeHtml(query)}</strong>" found in compendium.</p>
            <button type="button" data-action="progression:open-custom-domain-editor" data-domain-name="${safeQ}" class="px-4 py-2 bg-gradient-to-r from-purple-700 to-indigo-700 hover:from-purple-600 hover:to-indigo-600 text-white font-extrabold text-xs rounded-xl shadow-lg transition inline-flex items-center gap-2 cursor-pointer active:scale-95">
              <span>🔮</span>
              <span>Create / Rule Master "${UI.escapeHtml(query)}" Domain</span>
            </button>
          </div>
        `;
        return;
      }

      // Sort: 1. Currently selected in this slot, 2. Eligible & in Deity Portfolio, 3. Eligible, 4. Restricted
      entries.sort((a, b) => {
        const aCur = a.domName === currentSlotDomain ? 1 : 0;
        const bCur = b.domName === currentSlotDomain ? 1 : 0;
        if (aCur !== bCur) return bCur - aCur;
        const aElig = a.elig.eligible ? 1 : 0;
        const bElig = b.elig.eligible ? 1 : 0;
        if (aElig !== bElig) return bElig - aElig;
        const aPort = a.elig.inDeityPortfolio ? 1 : 0;
        const bPort = b.elig.inDeityPortfolio ? 1 : 0;
        if (aPort !== bPort) return bPort - aPort;
        return a.domName.localeCompare(b.domName);
      });

      listEl.innerHTML = entries.map(({ domName, meta, elig }) => {
        const isCurrent = domName === currentSlotDomain;
        const isOther = domName === otherSlotDomain;
        const canSelect = elig.eligible || dmOverride;
        const spells = domainSpellsMap[domName] || [];
        const spellsBadges = spells.length > 0
          ? spells.map(s => `<span class="text-[10px] bg-slate-950 text-amber-200/90 border border-slate-800 px-1.5 py-0.5 rounded font-mono"><strong class="text-yellow-400">${s.level}:</strong> ${UI.escapeHtml(s.name)}</span>`).join(' ')
          : `<span class="text-[10px] text-slate-500 italic">Loading domain spells...</span>`;

        let statusBadges = '';
        if (elig.inDeityPortfolio) {
          statusBadges += `<span class="text-[10px] px-1.5 py-0.5 rounded bg-amber-950/90 text-yellow-300 border border-yellow-600/80 font-bold">${deityMeta.icon || '☀️'} ${UI.escapeHtml(deityMeta.name)}'s Portfolio</span>`;
        }
        if (domName === 'War' && deityMeta.weapon && deityMeta.weapon !== '-') {
          statusBadges += `<span class="text-[10px] px-1.5 py-0.5 rounded bg-sky-950/90 text-sky-300 border border-sky-600/80 font-bold">⚔️ Grants Weapon Focus (${deityMeta.weapon})</span>`;
        }
        if (!elig.eligible) {
          statusBadges += `<span class="text-[10px] px-1.5 py-0.5 rounded bg-rose-950/90 text-rose-300 border border-rose-700/80 font-bold" title="${UI.escapeAttr(elig.reason)}">🔒 ${elig.alignmentBlocked ? 'Alignment Restricted' : `Not in ${UI.escapeHtml(deityMeta.name)}'s Domains`}</span>`;
        }

        let btnHtml = '';
        if (isCurrent) {
          btnHtml = `<span class="text-[11px] font-bold text-emerald-300 bg-emerald-950/70 border border-emerald-600 px-2.5 py-1 rounded-lg">✓ Selected</span>`;
        } else if (isOther) {
          btnHtml = `<span class="text-[11px] font-bold text-slate-400 bg-slate-800 border border-slate-700 px-2.5 py-1 rounded-lg" title="Already selected in your other Domain slot">Other Slot</span>`;
        } else if (canSelect) {
          btnHtml = `<button type="button" data-action="progression:select-cleric-domain" data-domain-name="${String(domName || '').replace(/"/g, '&quot;')}" class="bg-amber-600 hover:bg-amber-500 text-slate-950 font-extrabold text-xs px-3 py-1.5 rounded-lg border border-yellow-400 shadow transition cursor-pointer">⚜️ Select</button>`;
        } else {
          btnHtml = `<span class="text-[10px] font-bold text-slate-500 bg-slate-900 border border-slate-800 px-2.5 py-1 rounded-lg cursor-not-allowed" title="${UI.escapeAttr(elig.reason)}">🔒 Locked</span>`;
        }

        return `
          <div class="pt-2.5 pb-2.5 flex items-start justify-between gap-3 ${isCurrent ? 'bg-amber-950/20 px-2 rounded-lg' : (!canSelect ? 'opacity-55' : '')}">
            <div class="space-y-1.5 flex-1">
              <div class="flex items-center gap-2 flex-wrap">
                <span class="text-xs font-extrabold text-yellow-300 flex items-center gap-1">⚜️ ${domName} Domain</span>
                <span class="text-[10px] text-slate-500 font-mono">${UI.escapeHtml(meta.source || 'PHB / SRD')}</span>
                ${statusBadges}
              </div>
              <p class="text-[11px] text-slate-200"><strong class="text-amber-300">Granted Power:</strong> ${UI.escapeHtml(meta.grantedPower)}</p>
              ${!elig.eligible ? `<p class="text-[10px] text-rose-300/90 font-semibold">${UI.escapeHtml(elig.reason)}</p>` : ''}
              <div class="flex flex-wrap gap-1 pt-0.5">${spellsBadges}</div>
            </div>
            <div class="shrink-0 pt-1 flex items-center gap-1.5">
              <button type="button" data-action="entity:inspect" data-entity-kind="domain" data-entity-name="${UI.escapeAttr(domName)}" title="Inspect / Edit ${UI.escapeAttr(domName)} Domain in Rule Crafter" class="text-[11px] px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700 transition cursor-pointer">⚒️</button>
              ${btnHtml}
            </div>
          </div>
        `;
      }).join('');
    }

    function syncClericDomainsToCharacterSpecialAbilities() {
      if (!character) return;
      const chosen = (typeof getCharacterClericDomains === 'function')
        ? getCharacterClericDomains(character)
        : (Array.isArray(character?.spellcasting?.domains) ? character.spellcasting.domains.filter(Boolean) : []);
      const deityMeta = (typeof getCharacterDeityMeta === 'function') ? getCharacterDeityMeta(character) : null;
      const favWeapon = (deityMeta && deityMeta.weapon && deityMeta.weapon !== '-') ? deityMeta.weapon : "Deity's Favored Weapon";

      const resolveDomainDef = (domName) => {
        if (!domName) return null;
        const lower = String(domName).toLowerCase().trim();
        let dDef = null;
        if (typeof character !== 'undefined' && character && character.customEntries && typeof character.customEntries === 'object') {
          dDef = Object.values(character.customEntries).find(e => e && (e.blueprint === 'domain' || e.type === 'Domain' || e.category === 'Cleric Domain') && String(e.name || '').toLowerCase().trim() === lower) || null;
        }
        if (!dDef && typeof masterDb !== 'undefined' && Array.isArray(masterDb)) {
          dDef = masterDb.find(e => e && (e.type === 'Domain' || e.category === 'Cleric Domain') && String(e.name || '').toLowerCase().trim() === lower);
        }
        if (!dDef && typeof character !== 'undefined' && Array.isArray(character.customDb)) {
          dDef = character.customDb.find(e => e && (e.type === 'Domain' || e.category === 'Cleric Domain') && String(e.name || '').toLowerCase().trim() === lower);
        }
        if (!dDef && window.SrdCompendium && typeof window.SrdCompendium.getDomain === 'function') {
          dDef = window.SrdCompendium.getDomain(domName);
        }
        if (!dDef && typeof DND35_CLERIC_DOMAINS === 'object') {
          dDef = DND35_CLERIC_DOMAINS[domName];
        }
        return dDef;
      };

      const resolveFeatDef = (featName) => {
        if (!featName) return null;
        const cleanFull = String(featName).replace(/^\[Domain Bonus\]\s*/i, '').trim();
        const baseName = cleanFull.replace(/\s*\([^)]*\)$/, '').trim();
        const fullLow = cleanFull.toLowerCase();
        const baseLow = baseName.toLowerCase();

        if (typeof masterDb !== 'undefined' && Array.isArray(masterDb)) {
          const m = masterDb.find(e => e && (e.type === 'Feat' || e.category === 'Feat') && (String(e.name || '').toLowerCase() === fullLow || String(e.name || '').toLowerCase() === baseLow));
          if (m) return m;
        }
        if (typeof character !== 'undefined' && Array.isArray(character.customDb)) {
          const c = character.customDb.find(e => e && (e.type === 'Feat' || e.category === 'Feat') && (String(e.name || '').toLowerCase() === fullLow || String(e.name || '').toLowerCase() === baseLow));
          if (c) return c;
        }
        if (window.SrdCompendium && typeof window.SrdCompendium.getByName === 'function') {
          const s = window.SrdCompendium.getByName(cleanFull, 'Feat') || window.SrdCompendium.getByName(baseName, 'Feat');
          if (s) return s;
        }
        if (window.SrdCompendium && typeof window.SrdCompendium.getAllLoaded === 'function') {
          const b = window.SrdCompendium.getAllLoaded().find(i => i && i.type === 'Feat' && (String(i.name || '').toLowerCase() === fullLow || String(i.name || '').toLowerCase() === baseLow));
          if (b) return b;
        }
        return null;
      };

      // Domain-granted bonus feats (data-driven from V3 domain definitions; deduped by featId + choice)
      const domainGrantedFeatSpecs = [];
      const seenDomainFeatKeys = new Set();
      const addGrantedFeatSpec = (rawFeatName, domName) => {
        const cleanName = String(rawFeatName || '').replace(/^\[Domain Bonus\]\s*/i, '').trim();
        if (!cleanName) return;
        let finalName = cleanName;
        if (favWeapon && favWeapon !== "Deity's Favored Weapon") {
          if (/^(weapon focus|martial weapon proficiency|exotic weapon proficiency)$/i.test(cleanName)) {
            finalName = `${cleanName} (${favWeapon})`;
          } else if (/\((?:deity'?s?\s+)?favored\s+weapon\)/i.test(cleanName)) {
            finalName = cleanName.replace(/\((?:deity'?s?\s+)?favored\s+weapon\)/i, `(${favWeapon})`);
          }
        }
        const featDef = resolveFeatDef(finalName);
        const choicePart = (finalName.match(/\(([^)]+)\)\s*$/) || [])[1] || '';
        const dedupeKey = `${String(featDef?.id || finalName.replace(/\([^)]*\)/g, '').trim()).toLowerCase()}::${choicePart.toLowerCase().trim()}`;
        if (seenDomainFeatKeys.has(dedupeKey) || domainGrantedFeatSpecs.some(x => x.name.toLowerCase() === finalName.toLowerCase())) return;
        seenDomainFeatKeys.add(dedupeKey);
        domainGrantedFeatSpecs.push({
          schemaVersion: 3,
          id: featDef?.id || ('feat-' + finalName.toLowerCase().replace(/[^a-z0-9]+/g, '-')),
          name: finalName,
          type: 'Feat',
          category: featDef?.category || 'Domain Bonus',
          source: `${domName} Domain (Bonus Feat)`,
          benefit: featDef?.shortDescription || featDef?.benefit || featDef?.description || `Granted bonus feat from ${domName} Domain.`,
          prereq: _prereqText(featDef) || '-',
          prerequisites: _prereqText(featDef) || '-',
          effects: Array.isArray(featDef?.effects) ? JSON.parse(JSON.stringify(featDef.effects)) : [],
          ruleFlags: featDef?.ruleFlags ? JSON.parse(JSON.stringify(featDef.ruleFlags)) : {},
          slotDiff: featDef?.slotDiff ?? featDef?.levelAdjustment,
          active: true,
          isDomainBonus: true,
          domainSource: domName
        });
      };

      // Data-driven domain granted bonus feats (e.g. War, Darkness, Rune, Planning, Undeath, or custom domains)
      chosen.forEach(domName => {
        const dDef = resolveDomainDef(domName);
        const gFeats = dDef ? (dDef.grants?.grantedPower?.grantedFeats || dDef.grantedPower?.grantedFeats || dDef.grantedFeats || (dDef.grantedFeat ? [dDef.grantedFeat] : [])) : [];
        if (Array.isArray(gFeats) && gFeats.length > 0) {
          gFeats.forEach(featName => {
            if (featName && typeof featName === 'string') {
              addGrantedFeatSpec(featName, domName);
            }
          });
        }
      });

      // Update specialAbilities and feats on Cleric 1 row
      if (Array.isArray(character.levelProgression)) {
        let clericSeen = 0;
        character.levelProgression.forEach(row => {
          if (!row) return;
          if (['cleric'].includes(String(row.className || '').toLowerCase().trim())) {
            clericSeen++;
            if (clericSeen === 1) {
              if (!Array.isArray(row.specialAbilities)) row.specialAbilities = [];
              row.specialAbilities = row.specialAbilities.filter(a => !/^⚜️\s*Domain:/i.test(String(a)) && !/^\[Domain:/i.test(String(a)));
              chosen.forEach(d => {
                row.specialAbilities.push(`⚜️ Domain: ${d}`);
              });
              if (!Array.isArray(row.feats)) row.feats = [];
              row.feats = row.feats.filter(f => {
                const fn = typeof f === 'string' ? f : (f?.name || '');
                return !fn.startsWith('[Domain Bonus]') && !(typeof f === 'object' && f?.isDomainBonus);
              });
              domainGrantedFeatSpecs.forEach(df => {
                row.feats.push(`[Domain Bonus] ${df.name}`);
              });
            }
          }
        });
      }

      // Sync top-level character.feats with full V2 Feat objects for RuleEngine, Metamagic, Prerequisites & Feat Cards
      if (!Array.isArray(character.feats)) character.feats = [];
      character.feats = character.feats.filter(f => {
        if (!f) return false;
        if (typeof f === 'object' && f.isDomainBonus) return false;
        const fName = typeof f === 'string' ? f : (f?.name || '');
        return !fName.startsWith('[Domain Bonus]');
      });
      domainGrantedFeatSpecs.forEach(df => {
        character.feats.push(df);
      });

      if (!Array.isArray(character.specialAbilities)) character.specialAbilities = [];
      character.specialAbilities = character.specialAbilities.filter(a => {
        if (!a) return false;
        if (typeof a === 'object' && a.isDomainBonus) return false;
        const n = typeof a === 'string' ? a : (a?.name || '');
        return !/^⚜️\s*Domain:/i.test(n) && !/\bDomain\s*\(Granted Power\)/i.test(n) && !/\bDomain\s*SLA\)/i.test(n);
      });
      chosen.forEach(d => {
        const meta = resolveDomainDef(d);
        const benefitText = (d === 'War' && favWeapon)
          ? `Free Martial Weapon Proficiency (${favWeapon}) and Weapon Focus (${favWeapon}).`
          : (meta?.grants?.grantedPower?.text || meta?.grantedPower?.description || (typeof meta?.grantedPower === 'string' ? meta.grantedPower : '') || meta?.text || meta?.description || `${d} Domain Granted Power`);
        character.specialAbilities.push({
          schemaVersion: 3,
          name: `⚜️ ${d} Domain (Granted Power)`,
          source: 'Cleric Domain',
          category: 'Special Ability',
          benefit: benefitText,
          effects: Array.isArray(meta?.effects) ? JSON.parse(JSON.stringify(meta.effects)) : [],
          ruleFlags: meta?.ruleFlags ? JSON.parse(JSON.stringify(meta.ruleFlags)) : {},
          isDomainBonus: true,
          domainSource: d,
          active: true
        });

        // Also sync any explicit Domain Active SLA / Power into character.specialAbilities with full V3 relationships
        const slas = meta?.grants?.grantedPower?.spellLikeAbilities || meta?.grantedPower?.spellLikeAbilities || meta?.spellLikeAbilities || [];
        if (Array.isArray(slas)) {
          slas.forEach(sla => {
            const slaName = typeof sla === 'string' ? sla : (sla?.name || '');
            const slaUses = (typeof sla === 'object' && sla?.uses) ? sla.uses : '1/day';
            if (!slaName || slaUses === 'None') return;
            let slaDef = null;
            if (typeof masterDb !== 'undefined' && Array.isArray(masterDb)) {
              slaDef = masterDb.find(e => e && String(e.name || '').toLowerCase() === slaName.toLowerCase());
            }
            if (!slaDef && window.SrdCompendium && typeof window.SrdCompendium.getByName === 'function') {
              slaDef = window.SrdCompendium.getByName(slaName, 'Spell') || window.SrdCompendium.getByName(slaName, 'Feat');
            }
            const slaDesc = sla?.desc || slaDef?.shortDescription || slaDef?.benefit || slaDef?.description || benefitText;
            character.specialAbilities.push({
              schemaVersion: 3,
              name: `⚜️ ${slaName} (${d} Domain SLA)`,
              source: `${d} Domain`,
              category: 'Spell-Like Ability',
              action: slaDef?.action || 'Standard Action',
              uses: slaUses,
              benefit: `[${slaUses}] ${slaDesc}`,
              effects: Array.isArray(slaDef?.effects) ? JSON.parse(JSON.stringify(slaDef.effects)) : [],
              ruleFlags: slaDef?.ruleFlags ? JSON.parse(JSON.stringify(slaDef.ruleFlags)) : {},
              isDomainBonus: true,
              domainSource: d,
              active: true
            });
          });
        }
      });

      if (typeof resolveClericEnergyPolicy === 'function' && character.spellcasting) {
        const policy = resolveClericEnergyPolicy(character);
        if (policy.forcedMode) {
          character.spellcasting.clericSpontaneousMode = policy.forcedMode;
        }
      }

      if (typeof autoSyncCharacterClassSkills === 'function') {
        autoSyncCharacterClassSkills(character, false);
      }
    }

    function selectClericDomain(domainName, ctxOverride = null) {
      if (!character) return;
      if (!character.spellcasting) character.spellcasting = {};
      const ctx = ctxOverride || window._activeClericDomainPickerCtx || { levelIdx: 0, slotIdx: 0 };
      const current = Array.isArray(character.spellcasting.domains) ? [...character.spellcasting.domains] : [];
      current[ctx.slotIdx] = domainName;
      character.spellcasting.domains = current.filter((d, idx) => idx < 2);

      syncClericDomainsToCharacterSpecialAbilities();
      if (typeof calculateDivineSlots === 'function') {
        calculateDivineSlots();
      }
      saveStateToStorage(true);
      closeClericDomainPickerModal();
      renderAll();

      const meta = (window.SrdCompendium && typeof window.SrdCompendium.getDomain === 'function')
        ? window.SrdCompendium.getDomain(domainName)
        : (typeof DND35_CLERIC_DOMAINS === 'object' ? DND35_CLERIC_DOMAINS[domainName] : null);
      showDiceTopToast({
        icon: '⚜️',
        title: `${domainName} Domain Selected`,
        breakdown: meta?.grants?.grantedPower?.text || meta?.grantedPower?.description || meta?.grantedPower || meta?.text || meta?.description || `Granted Power & Domain Spells unlocked.`,
        total: `Domain ${ctx.slotIdx + 1}/2`
      });
    }

    function clearClericDomainSlot(slotIdx) {
      if (!character || !character.spellcasting || !Array.isArray(character.spellcasting.domains)) return;
      character.spellcasting.domains.splice(slotIdx, 1);
      syncClericDomainsToCharacterSpecialAbilities();
      if (typeof calculateDivineSlots === 'function') {
        calculateDivineSlots();
      }
      saveStateToStorage(true);
      renderClericDomainPickerList();
      renderAll();
    }

    // ====================================================
    // 🐾 COMPANION & MOUNT MANAGEMENT MODAL (Madde D)
    // ====================================================
    let _activeCompanionModalType = 'animal_companion';
    let _activeCompanionModalAnimalId = null;
    let _activeCompanionModalEditId = null;

    function getCharacterCompanionsList(charObj) {
      const c = charObj || character;
      if (!c || !Array.isArray(c.companions)) return [];
      return c.companions.filter(x => x && x.baseMonsterId);
    }

    function getActiveProgressionCompanion(charObj) {
      const c = charObj || character;
      if (!c) return null;
      if (window.CharStore && typeof window.CharStore.getActiveCompanion === 'function') {
        return window.CharStore.getActiveCompanion(c);
      }
      const list = Array.isArray(c.companions) ? c.companions.filter(x => x && x.baseMonsterId) : [];
      if (list.length === 0) return null;
      return list.find(x => String(x.id) === String(c.activeCompanionId)) || list[0];
    }

    function isCharacterCompanionEligible(charObj) {
      const c = charObj || character;
      if (!c) return false;
      if (Array.isArray(c.companions) && c.companions.some(x => x && x.baseMonsterId)) return true;
      const v3Grants = window.CharStore?.getSheet?.()?.companions?.grants
        || c.legoEvaluation?.grantedCapabilities?.companionEntities;
      if (Array.isArray(v3Grants) && v3Grants.length > 0) return true;

      const companionRegex = /animal companion|summon familiar|familiar|special mount|fiendish servant|wild cohort|obtain familiar|improved familiar|draconic familiar|celestial familiar|dragonfamiliar|bonded mount/i;

      // Check feats
      const feats = Array.isArray(c.feats) ? c.feats : [];
      for (const f of feats) {
        const name = typeof f === 'string' ? f : (f?.name || '');
        if (companionRegex.test(name)) return true;
      }

      // Check specialAbilities
      const abilities = Array.isArray(c.specialAbilities) ? c.specialAbilities : [];
      for (const a of abilities) {
        const name = typeof a === 'string' ? a : (a?.name || '');
        if (companionRegex.test(name)) return true;
      }

      // Check levelProgression feats & classFeatures
      const prog = Array.isArray(c.levelProgression) ? c.levelProgression : [];
      for (const p of prog) {
        const pFeats = Array.isArray(p?.feats) ? p.feats : [];
        for (const fn of pFeats) {
          if (typeof fn === 'string' && companionRegex.test(fn)) return true;
        }
        const pFeatures = Array.isArray(p?.classFeatures) ? p.classFeatures : [];
        for (const cf of pFeatures) {
          if (typeof cf === 'string' && companionRegex.test(cf)) return true;
        }
      }

      return false;
    }

    function ensureCompanionModalDom() {
      let modal = document.getElementById('companion-modal');
      if (modal) return modal;

      modal = document.createElement('div');
      modal.id = 'companion-modal';
      modal.className = 'fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-[9999] flex items-center justify-center p-3 sm:p-4 overflow-y-auto hidden';
      modal.innerHTML = `
        <div class="bg-[#0b1329] border border-amber-500/50 rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden my-auto flex flex-col max-h-[92vh]">
          <!-- Modal Header -->
          <div class="bg-slate-900/90 px-4 py-3 border-b border-slate-800 flex items-center justify-between gap-3 shrink-0">
            <div class="flex items-center gap-2">
              <span class="text-xl">🐾</span>
              <div>
                <h3 class="text-sm sm:text-base font-black text-white">Companion &amp; Mount Management</h3>
                <p class="text-[10px] text-slate-400">D&amp;D 3.5e RAW Template &amp; Progression System</p>
              </div>
            </div>
            <button type="button" data-action="progression:close-companion-modal" class="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white flex items-center justify-center text-sm font-bold transition cursor-pointer">
              ✕
            </button>
          </div>

          <!-- Modal Scrollable Body -->
          <div id="companion-modal-body" class="p-4 overflow-y-auto space-y-3.5 flex-1 text-xs">
            <!-- Dynamically populated by renderCompanionModalContent() -->
          </div>

          <!-- Modal Footer -->
          <div class="bg-slate-900/90 px-4 py-3 border-t border-slate-800 flex items-center justify-between gap-2 shrink-0">
            <div>
              <button type="button" id="btn-companion-modal-dismiss" data-action="progression:dismiss-companion" class="px-3 py-1.5 rounded-lg bg-rose-950 hover:bg-rose-900 border border-rose-700/60 text-rose-300 font-bold text-xs transition cursor-pointer hidden">
                ✕ Dismiss Companion
              </button>
            </div>
            <div class="flex items-center gap-2">
              <button type="button" data-action="progression:close-companion-modal" class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs transition cursor-pointer">
                Cancel
              </button>
              <button type="button" data-action="progression:save-companion" class="px-4 py-1.5 rounded-lg bg-gradient-to-r from-amber-600 to-yellow-600 hover:from-amber-500 hover:to-yellow-500 text-slate-950 font-black text-xs shadow transition cursor-pointer">
                ✓ Bind / Save Companion
              </button>
            </div>
          </div>
        </div>
      `;
      document.body.appendChild(modal);
      return modal;
    }

    let _activeCompanionModalTab = 'overview';
    let _companionModalDraftProg = null;
    const COMPANION_SRD_TRICKS = ['Attack', 'Attack Any Target', 'Come', 'Defend', 'Down', 'Fetch', 'Guard', 'Heel', 'Perform', 'Seek', 'Stay', 'Track', 'Work'];
    const COMPANION_ANIMAL_FEAT_NAMES = new Set([
      'acrobatic', 'agile', 'alertness', 'athletic', 'blind-fight', 'dodge', 'endurance',
      'great fortitude', 'improved bull rush', 'improved initiative', 'improved natural armor',
      'improved natural attack', 'improved overrun', 'iron will', 'lightning reflexes',
      'mobility', 'multiattack', 'power attack', 'run', 'skill focus', 'spring attack',
      'stealthy', 'toughness', 'track', 'weapon finesse', 'weapon focus'
    ]);

    function getCompanionCustomV3Monsters() {
      const out = [];
      const seen = new Set();
      const add = (e) => {
        if (!e || typeof e !== 'object' || !e.id || !e.name) return;
        const isMon = e.blueprint === 'monster' || String(e.type || '').toLowerCase() === 'monster' || (e.monster && typeof e.monster === 'object');
        if (!isMon || seen.has(e.id)) return;
        seen.add(e.id);
        out.push({ id: e.id, name: `⚒️ ${e.name} (V3 Custom)`, minLevel: 0, levelAdj: 0, isCustomV3: true });
      };
      if (character && character.customEntries && typeof character.customEntries === 'object') {
        Object.values(character.customEntries).forEach(add);
      }
      if (character && Array.isArray(character.customDb)) {
        character.customDb.forEach(add);
      }
      return out;
    }

    function getCompanionFeatCatalog(intUnlocked) {
      const out = [
        { id: 'feat-improved-natural-attack', name: 'Improved Natural Attack', summary: 'Primary natural attack +1 die step', isCustomV3: false }
      ];
      const seen = new Set(['feat-improved-natural-attack', 'improved natural attack']);
      const addEntry = (e, isCustom) => {
        if (!e || !e.name) return;
        const low = String(e.name).toLowerCase().trim();
        const id = String(e.id || low);
        if (seen.has(id) || seen.has(low)) return;
        const isFeat = e.blueprint === 'feat' || String(e.type || '').toLowerCase() === 'feat';
        if (!isFeat) return;
        if (!isCustom && !intUnlocked && !COMPANION_ANIMAL_FEAT_NAMES.has(low)) return;
        seen.add(id);
        seen.add(low);
        out.push({
          id,
          name: e.name,
          summary: String(e.shortDescription || e.benefit || '').slice(0, 64),
          isCustomV3: Boolean(isCustom)
        });
      };
      if (character && character.customEntries && typeof character.customEntries === 'object') {
        Object.values(character.customEntries).forEach(e => addEntry(e, true));
      }
      if (character && Array.isArray(character.customDb)) {
        character.customDb.forEach(e => addEntry(e, true));
      }
      if (window.SrdCompendium && typeof window.SrdCompendium.getAllLoaded === 'function') {
        (window.SrdCompendium.getAllLoaded(['Feat']) || []).forEach(e => addEntry(e, false));
      } else if (window.SrdCompendium && typeof window.SrdCompendium.getAll === 'function') {
        (window.SrdCompendium.getAll() || []).forEach(e => addEntry(e, false));
      }
      return out.sort((a, b) => {
        if (a.isCustomV3 !== b.isCustomV3) return a.isCustomV3 ? -1 : 1;
        return String(a.name).localeCompare(String(b.name));
      });
    }

    function ensureCompanionDraftProg(editingComp, animalId) {
      if (_companionModalDraftProg && String(_companionModalDraftProg.stampMonsterId || '') === String(animalId || '')) {
        return _companionModalDraftProg;
      }
      const src = (editingComp && editingComp.progression && String(editingComp.progression.stampMonsterId || editingComp.baseMonsterId) === String(animalId || ''))
        ? editingComp.progression
        : {};
      _companionModalDraftProg = {
        stampMonsterId: animalId || '',
        abilityIncreases: (src.abilityIncreases && typeof src.abilityIncreases === 'object') ? Object.assign({}, src.abilityIncreases) : {},
        feats: Array.isArray(src.feats) ? src.feats.map(f => ({ ...f })) : [],
        skillRanks: (src.skillRanks && typeof src.skillRanks === 'object') ? Object.assign({}, src.skillRanks) : {},
        tricks: Array.isArray(src.tricks) ? [...src.tricks] : [],
        customTricks: Array.isArray(src.customTricks) ? [...src.customTricks] : []
      };
      return _companionModalDraftProg;
    }

    function openCompanionModal(initialTab = 'overview', initialKind = null, opts = null) {
      if (!isCharacterCompanionEligible(character)) {
        if (typeof showDiceTopToast === 'function') {
          showDiceTopToast({
            icon: '🐾',
            title: 'Prerequisite Not Met',
            breakdown: 'Add the required feat or class feature (Animal Companion, Summon Familiar, Special Mount, Obtain Familiar, Wild Cohort) first.',
            total: 'Locked'
          });
        }
        return;
      }
      if (!(opts && opts.forceLegacy) && window.CalmModals && typeof window.CalmModals.isCalmActive === 'function' && window.CalmModals.isCalmActive() && typeof window.CalmModals.openCompanionModal === 'function') {
        window.CalmModals.openCompanionModal(initialTab, initialKind);
        return;
      }
      _activeCompanionModalTab = ['overview', 'feats', 'skills'].includes(initialTab) ? initialTab : 'overview';
      _companionModalDraftProg = null;
      const modal = ensureCompanionModalDom();
      const allComps = getCharacterCompanionsList(character);
      const matchedByKind = initialKind ? allComps.find(c => c && (c.entityKind || c.type || 'animal_companion') === initialKind) : null;
      const activeComp = matchedByKind || getActiveProgressionCompanion(character);
      if (initialKind && !matchedByKind) {
        _activeCompanionModalEditId = null;
        _activeCompanionModalType = initialKind;
        _activeCompanionModalAnimalId = null;
      } else if (activeComp) {
        _activeCompanionModalEditId = activeComp.id || null;
        _activeCompanionModalType = initialKind || activeComp.entityKind || activeComp.type || 'animal_companion';
        _activeCompanionModalAnimalId = activeComp.baseMonsterId || null;
      } else {
        _activeCompanionModalEditId = null;
        // Auto-select from V3 entity grants first, then class keys
        const v3Grants = window.CharStore?.getSheet?.()?.companions?.grants
          || character?.legoEvaluation?.grantedCapabilities?.companionEntities || [];
        if (v3Grants.length > 0 && v3Grants[0].entityKind) {
          _activeCompanionModalType = v3Grants[0].entityKind;
        } else {
          const classesLower = String(character?.classes || '').toLowerCase();
          if (/blackguard/.test(classesLower)) {
            _activeCompanionModalType = 'fiendish_servant';
          } else if (/wizard|sorcerer/.test(classesLower) && !/druid|ranger/.test(classesLower)) {
            _activeCompanionModalType = 'familiar';
          } else if (/paladin/.test(classesLower) && !/druid|ranger/.test(classesLower)) {
            _activeCompanionModalType = 'special_mount';
          } else {
            _activeCompanionModalType = 'animal_companion';
          }
        }
      }

      // Ensure srd_companions, srd_monsters, and srd_feats are loaded
      if (window.SrdCompendium && typeof window.SrdCompendium.ensureChunkLoaded === 'function') {
        Promise.all([
          window.SrdCompendium.ensureChunkLoaded('srd_companions.json'),
          window.SrdCompendium.ensureChunkLoaded('srd_monsters.json'),
          window.SrdCompendium.ensureChunkLoaded('srd_feats.json')
        ]).then(() => {
          renderCompanionModalContent();
        }).catch(() => {});
      }

      modal.classList.remove('hidden');
      renderCompanionModalContent();
    }

    function closeCompanionModal() {
      const modal = document.getElementById('companion-modal');
      if (modal) modal.classList.add('hidden');
      const spotlight = document.getElementById('companion-spotlight-overlay');
      if (spotlight) {
        spotlight.classList.add('hidden');
        spotlight.style.display = 'none';
      }
    }

    function onCompanionTypeChange(newType) {
      if (window.RuleEngine && typeof window.RuleEngine.getEligibleCompanionKinds === 'function') {
        const eligMap = window.RuleEngine.getEligibleCompanionKinds(character);
        if (eligMap[newType] && !eligMap[newType].eligible) return;
      }
      _activeCompanionModalType = newType;
      _activeCompanionModalAnimalId = null;
      _companionModalDraftProg = null;
      renderCompanionModalContent();
    }

    function onCompanionAnimalChange(animalId) {
      _activeCompanionModalAnimalId = animalId;
      _companionModalDraftProg = null;
      renderCompanionModalContent();
    }

    function openCompanionV3Crafter(blueprintKind) {
      if (!window.DnDUI || typeof window.DnDUI.openRuleCrafter !== 'function') {
        showToast('Rule Crafter is not available right now.', 'warning');
        return;
      }
      const isMonster = blueprintKind === 'monster';
      window.DnDUI.openRuleCrafter({
        blueprint: isMonster ? 'monster' : 'feat',
        kind: isMonster ? 'monster' : 'feat',
        context: { source: 'companion_modal', target: isMonster ? 'companion_chassis' : 'companion_feat' },
        onSave: (msg) => {
          const entry = msg && msg.entry;
          if (!entry || !entry.name) return;
          if (!entry.id) entry.id = `${isMonster ? 'v3-comp' : 'v3-cfeat'}-${Date.now().toString(36)}`;
          entry.schemaVersion = 3;
          entry.blueprint = isMonster ? 'monster' : 'feat';
          if (!character.customEntries || typeof character.customEntries !== 'object') character.customEntries = {};
          character.customEntries[entry.id] = JSON.parse(JSON.stringify(entry));
          if (isMonster) {
            _activeCompanionModalAnimalId = entry.id;
            _companionModalDraftProg = null;
            _activeCompanionModalTab = 'overview';
          } else {
            const editingComp = _activeCompanionModalEditId
              ? (character.companions || []).find(c => c && String(c.id) === String(_activeCompanionModalEditId))
              : getActiveProgressionCompanion(character);
            const draft = ensureCompanionDraftProg(editingComp, _activeCompanionModalAnimalId);
            const previewStats = window.RuleEngine?.calculateCompanionStats?.(character, {
              id: editingComp?.id || null,
              entityKind: _activeCompanionModalType,
              type: _activeCompanionModalType,
              baseMonsterId: _activeCompanionModalAnimalId,
              name: editingComp?.name || 'Companion',
              gear: editingComp?.gear || {},
              progression: draft
            });
            const thresholds = previewStats?.progression?.featThresholds || [];
            const takenHds = new Set((draft.feats || []).map(f => Number(f.hd)));
            const openHd = thresholds.find(h => !takenHds.has(h));
            if (openHd) {
              draft.feats.push({ hd: openHd, featId: entry.id, name: entry.name, choice: '' });
            }
            _activeCompanionModalTab = 'feats';
          }
          saveStateToStorage(false);
          renderCompanionModalContent();
          showDiceTopToast({
            icon: '⚒️',
            title: isMonster ? 'V3 Companion Created' : 'V3 Companion Feat Created',
            breakdown: `${entry.name} saved to character V3 entries.`,
            total: 'V3 Ready'
          });
        }
      });
    }

    function renderCompanionModalContent() {
      const bodyEl = document.getElementById('companion-modal-body');
      if (!bodyEl || !character) return;

      const compData = (window.SrdCompendium && typeof window.SrdCompendium.getCompanionsData === 'function')
        ? window.SrdCompendium.getCompanionsData()
        : null;

      const allowedAnimalsBase = (window.SrdCompendium && typeof window.SrdCompendium.getAllowedAnimals === 'function')
        ? window.SrdCompendium.getAllowedAnimals(_activeCompanionModalType)
        : [];
      const customV3Animals = getCompanionCustomV3Monsters();
      const allowedAnimals = [...customV3Animals, ...allowedAnimalsBase];

      if (!_activeCompanionModalAnimalId && allowedAnimals.length > 0) {
        _activeCompanionModalAnimalId = allowedAnimals[0].id;
      }

      const editingComp = _activeCompanionModalEditId
        ? (character.companions || []).find(c => c && String(c.id) === String(_activeCompanionModalEditId))
        : getActiveProgressionCompanion(character);

      const draftProg = ensureCompanionDraftProg(editingComp, _activeCompanionModalAnimalId);

      // Existing Companion Name fallback
      const nameInputEl = document.getElementById('companion-input-name');
      const existingName = (nameInputEl && nameInputEl.value.trim())
        ? nameInputEl.value.trim()
        : ((editingComp && editingComp.name)
          ? editingComp.name
          : (allowedAnimals.find(a => a.id === _activeCompanionModalAnimalId)?.name?.replace(/^⚒️\s*|\s*\(V3 Custom\)$/g, '') || 'Companion'));

      // Dismiss button visibility
      const dismissBtn = document.getElementById('btn-companion-modal-dismiss');
      if (dismissBtn) {
        dismissBtn.classList.toggle('hidden', !(editingComp && editingComp.baseMonsterId));
      }

      // Calculate preview stats directly via V3 RuleEngine (with draft HD progression!)
      const previewConfig = {
        id: editingComp?.id || null,
        entityKind: _activeCompanionModalType,
        type: _activeCompanionModalType,
        baseMonsterId: _activeCompanionModalAnimalId,
        name: existingName,
        gear: editingComp?.gear || {},
        progression: draftProg
      };
      const stats = (window.RuleEngine && typeof window.RuleEngine.calculateCompanionStats === 'function')
        ? window.RuleEngine.calculateCompanionStats(character, previewConfig)
        : ((window.SrdCompendium && typeof window.SrdCompendium.calculateCompanionStats === 'function')
          ? window.SrdCompendium.calculateCompanionStats(character, previewConfig)
          : null);
      const prog = stats?.progression || null;
      const supportsProg = Boolean(prog && prog.supportsProgression);
      if (!supportsProg && _activeCompanionModalTab !== 'overview') {
        _activeCompanionModalTab = 'overview';
      }

      const effectiveLevel = stats ? stats.effectiveLevel : 0;
      const levelNote = stats
        ? (_activeCompanionModalType === 'animal_companion'
          ? `Raw Level: ${stats.rawLevel}${stats.levelAdj ? ` • Adj: ${stats.levelAdj}` : ''}${stats.levelBonus ? ` • Bonus: +${stats.levelBonus}` : ''} ➔ Effective Druid Level: ${effectiveLevel}`
          : (_activeCompanionModalType === 'familiar'
            ? `Effective Familiar Level: ${effectiveLevel}`
            : (_activeCompanionModalType === 'fiendish_servant'
              ? `Character Level Bracket: ${effectiveLevel}${stats.spellResistance ? ` • SR ${stats.spellResistance}` : ''}`
              : `Paladin Level: ${effectiveLevel}`)))
        : `Effective Level: ${effectiveLevel}`;

      const eligMap = (window.RuleEngine && typeof window.RuleEngine.getEligibleCompanionKinds === 'function')
        ? window.RuleEngine.getEligibleCompanionKinds(character)
        : null;
      const compTabs = [
        { kind: 'animal_companion', icon: '🐺', label: 'Animal Companion', activeCls: 'bg-amber-600 text-white shadow' },
        { kind: 'familiar', icon: '🦉', label: 'Familiar', activeCls: 'bg-purple-600 text-white shadow' },
        { kind: 'special_mount', icon: '🐎', label: 'Special Mount', activeCls: 'bg-sky-600 text-white shadow' },
        { kind: 'fiendish_servant', icon: '🦇', label: 'Fiendish Servant', activeCls: 'bg-rose-700 text-white shadow' }
      ];
      const tabsHtml = compTabs.map(t => {
        const info = eligMap ? eligMap[t.kind] : { eligible: true, prerequisite: '' };
        const isEligible = !info || info.eligible;
        const isActive = _activeCompanionModalType === t.kind;
        const stateCls = isActive
          ? `${t.activeCls} cursor-pointer`
          : (isEligible
            ? 'text-slate-400 hover:text-white hover:bg-slate-900 cursor-pointer'
            : 'text-slate-600 opacity-40 cursor-not-allowed select-none');
        const titleAttr = isEligible ? '' : ` title="Prerequisite Not Met: ${UI.escapeAttr(info.prerequisite || '')}"`;
        const disabledAttr = isEligible ? '' : ' disabled aria-disabled="true"';
        return `
          <button type="button" data-action="progression:companion-type" data-type="${t.kind}"${disabledAttr}${titleAttr} class="py-2 px-2 rounded-lg font-bold transition flex items-center justify-center gap-1.5 text-xs ${stateCls}">
            <span>${t.icon}</span>
            <span>${UI.escapeHtml(t.label)}</span>
          </button>
        `;
      }).join('');

      const fPend = prog ? (prog.pendingAbility + prog.pendingFeats) : 0;
      const sLeft = prog ? prog.skillLeft : 0;
      const modalSubTabsHtml = `
        <div class="flex items-center gap-1.5 border-b border-slate-800 pb-2 flex-wrap">
          <button type="button" data-action="progression:companion-modal-tab" data-tab="overview" class="px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer border ${_activeCompanionModalTab === 'overview' ? 'bg-amber-600 text-white border-amber-400 shadow' : 'bg-slate-950 text-slate-400 hover:text-white border-slate-800'}">
            📋 Overview &amp; V3 Chassis
          </button>
          <button type="button" data-action="progression:companion-modal-tab" data-tab="feats" ${supportsProg ? '' : 'disabled'} class="px-3 py-1.5 rounded-lg text-xs font-bold transition border inline-flex items-center gap-1.5 ${!supportsProg ? 'bg-slate-950 text-slate-600 border-slate-800 opacity-40 cursor-not-allowed' : (_activeCompanionModalTab === 'feats' ? 'bg-purple-700 text-white border-purple-400 shadow cursor-pointer' : 'bg-slate-950 text-slate-400 hover:text-white border-slate-800 cursor-pointer')}">
            <span>🎖️ Feats &amp; Ability</span>
            ${supportsProg ? `<span class="text-[10px] font-mono px-1.5 rounded-full ${fPend > 0 ? 'bg-amber-950 text-amber-300' : 'bg-emerald-950 text-emerald-300'}">${fPend > 0 ? fPend : '✓'}</span>` : ''}
          </button>
          <button type="button" data-action="progression:companion-modal-tab" data-tab="skills" ${supportsProg ? '' : 'disabled'} class="px-3 py-1.5 rounded-lg text-xs font-bold transition border inline-flex items-center gap-1.5 ${!supportsProg ? 'bg-slate-950 text-slate-600 border-slate-800 opacity-40 cursor-not-allowed' : (_activeCompanionModalTab === 'skills' ? 'bg-sky-700 text-white border-sky-400 shadow cursor-pointer' : 'bg-slate-950 text-slate-400 hover:text-white border-slate-800 cursor-pointer')}">
            <span>🎯 Skills &amp; Tricks</span>
            ${supportsProg ? `<span class="text-[10px] font-mono px-1.5 rounded-full ${sLeft > 0 ? 'bg-sky-950 text-sky-300' : 'bg-emerald-950 text-emerald-300'}">${sLeft > 0 ? `${sLeft}pt` : '✓'}</span>` : ''}
          </button>
        </div>
      `;

      let tabBodyHtml = '';
      if (_activeCompanionModalTab === 'feats' && stats && prog) {
        const featCat = getCompanionFeatCatalog(prog.intUnlocked);
        const abiSlotsHtml = (prog.abilityThresholds || []).map(hd => {
          const curVal = String(draftProg.abilityIncreases?.[hd] || draftProg.abilityIncreases?.[String(hd)] || '');
          return `
            <label class="p-2 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-between gap-2 text-xs">
              <span class="font-mono font-bold text-amber-300">HD ${hd} (+1)</span>
              <select data-change-action="progression:companion-abi-inc" data-hd="${hd}" class="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-xs font-mono text-white cursor-pointer">
                <option value="">-- Choose --</option>
                ${['str', 'dex', 'con', 'int', 'wis', 'cha'].map(k => `<option value="${k}" ${curVal === k ? 'selected' : ''}>${k.toUpperCase()} (${stats.abilities[k]})</option>`).join('')}
              </select>
            </label>
          `;
        }).join('');

        const featSlotsHtml = (prog.featThresholds || []).map(hd => {
          const curEntry = (draftProg.feats || []).find(f => Number(f.hd) === hd);
          const curId = curEntry ? curEntry.featId : '';
          const takenOther = new Set((draftProg.feats || []).filter(f => Number(f.hd) !== hd).map(f => f.featId));
          return `
            <div class="p-2 rounded-lg bg-slate-950 border border-slate-800 space-y-1">
              <div class="flex items-center justify-between text-[10px]">
                <span class="font-mono font-bold text-purple-300">Total HD ${hd}</span>
                <span class="text-slate-500">${curEntry ? UI.escapeHtml(curEntry.name || curId) : 'Open Feat Slot'}</span>
              </div>
              <select data-change-action="progression:companion-feat-pick" data-hd="${hd}" class="w-full px-2 py-1.5 rounded bg-slate-900 border border-slate-700 text-xs text-white cursor-pointer">
                <option value="">-- Select SRD or V3 Custom Feat --</option>
                ${featCat.map(f => `<option value="${UI.escapeAttr(f.id)}" ${curId === f.id ? 'selected' : ''} ${takenOther.has(f.id) ? 'disabled' : ''}>${f.isCustomV3 ? '⚒️ ' : ''}${UI.escapeHtml(f.name)}${takenOther.has(f.id) ? ' [Taken]' : ''}</option>`).join('')}
              </select>
            </div>
          `;
        }).join('');

        tabBodyHtml = `
          <div class="space-y-3">
            <div class="bg-slate-900/80 border border-slate-800 rounded-xl p-3 space-y-2">
              <div class="flex items-center justify-between flex-wrap gap-2">
                <span class="text-xs font-bold text-amber-300">💪 4th-HD Ability Score Increases <span class="text-[10px] font-mono text-slate-400">(RAW MM p.290)</span></span>
                <span class="text-[10px] font-mono text-slate-400">${prog.abilityThresholds.length - prog.pendingAbility} / ${prog.abilityThresholds.length} Assigned</span>
              </div>
              ${abiSlotsHtml ? `<div class="grid grid-cols-1 sm:grid-cols-3 gap-2">${abiSlotsHtml}</div>` : '<p class="text-xs text-slate-500 italic">No 4th-HD ability increases unlocked yet.</p>'}
            </div>

            <div class="bg-slate-900/80 border border-slate-800 rounded-xl p-3 space-y-2.5">
              <div class="flex items-center justify-between flex-wrap gap-2">
                <div class="flex items-center gap-2 flex-wrap">
                  <span class="text-xs font-bold text-purple-300">🎖️ Bonus HD Feats (Every 3rd HD)</span>
                  <span class="text-[10px] font-mono px-1.5 py-0.5 rounded border ${prog.intUnlocked ? 'bg-emerald-950 text-emerald-300 border-emerald-700' : 'bg-slate-950 text-slate-400 border-slate-700'}">${prog.intUnlocked ? `INT ${stats.abilities.int} — All Eligible Feats` : `INT ${stats.abilities.int} — Animal Feats Only`}</span>
                </div>
                <button type="button" data-action="progression:companion-craft-v3-feat" class="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-purple-950 hover:bg-purple-800 text-purple-200 border border-purple-600/60 cursor-pointer transition">
                  ⚒️ Craft Custom Feat (V3)
                </button>
              </div>
              ${featSlotsHtml ? `<div class="grid grid-cols-1 sm:grid-cols-2 gap-2">${featSlotsHtml}</div>` : '<p class="text-xs text-slate-500 italic">No Bonus HD feat slots unlocked yet.</p>'}
            </div>
          </div>
        `;
      } else if (_activeCompanionModalTab === 'skills' && stats && prog) {
        const skillsHtml = (stats.skills || []).map(sk => {
          const cost = sk.isClass ? 1 : 2;
          const canAdd = prog.skillLeft >= cost && sk.addedRanks < sk.maxRank;
          const canSub = sk.addedRanks > 0;
          return `
            <div class="px-2.5 py-1.5 bg-slate-950 flex items-center justify-between gap-2 text-xs">
              <div class="min-w-0 flex-1 flex items-center gap-1.5 flex-wrap">
                <span class="font-bold text-white">${UI.escapeHtml(sk.name)}</span>
                <span class="text-[10px] font-mono text-slate-400">(${sk.stat.toUpperCase()})</span>
                <span class="text-[10px] font-mono px-1 rounded ${sk.isClass ? 'bg-emerald-950 text-emerald-300' : 'bg-slate-900 text-slate-500'}">${sk.isClass ? 'Class 1pt' : 'Cross 2pt'}</span>
              </div>
              <div class="flex items-center gap-2 font-mono shrink-0">
                <span class="text-[10px] text-slate-400">+${sk.addedRanks}/${sk.maxRank}</span>
                <button type="button" data-action="progression:companion-skill-delta" data-skill-key="${UI.escapeAttr(sk.key)}" data-delta="-1" ${canSub ? '' : 'disabled'} class="w-6 h-6 rounded bg-slate-900 border border-slate-700 text-white font-bold ${canSub ? 'cursor-pointer hover:border-sky-400' : 'opacity-30 cursor-not-allowed'}">-</button>
                <button type="button" data-action="progression:companion-skill-delta" data-skill-key="${UI.escapeAttr(sk.key)}" data-delta="1" ${canAdd ? '' : 'disabled'} class="w-6 h-6 rounded bg-slate-900 border border-slate-700 text-white font-bold ${canAdd ? 'cursor-pointer hover:border-sky-400' : 'opacity-30 cursor-not-allowed'}">+</button>
                <span class="w-8 text-right font-black text-sky-300">${sk.total >= 0 ? '+' : ''}${sk.total}</span>
              </div>
            </div>
          `;
        }).join('');

        const tricksSectionHtml = prog.trickCap > 0 ? `
          <div class="bg-slate-900/80 border border-slate-800 rounded-xl p-3 space-y-2.5">
            <div class="flex items-center justify-between flex-wrap gap-2">
              <span class="text-xs font-bold text-emerald-300">🦴 Animal Companion Tricks (SRD + Custom)</span>
              <span class="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-slate-950 text-emerald-300 border border-slate-800">${prog.tricksCount} / ${prog.trickCap} Tricks</span>
            </div>
            <div class="flex items-center gap-2">
              <input id="companion-custom-trick-input" type="text" placeholder="Add custom trick (e.g. Flank, Pin Target)..." class="flex-1 h-8 px-2.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white placeholder-slate-500" />
              <button type="button" data-action="progression:companion-add-custom-trick" class="h-8 px-3 rounded-lg text-xs font-bold bg-emerald-700 hover:bg-emerald-600 text-white cursor-pointer shrink-0">+ Add Custom</button>
            </div>
            <div class="flex flex-wrap gap-1.5">
              ${COMPANION_SRD_TRICKS.map(tr => {
                const isAct = (draftProg.tricks || []).includes(tr);
                const isDis = !isAct && prog.tricksCount >= prog.trickCap;
                return `<button type="button" data-action="progression:companion-toggle-trick" data-trick="${UI.escapeAttr(tr)}" ${isDis ? 'disabled' : ''} class="px-2 py-1 rounded-lg text-[11px] font-bold border transition ${isAct ? 'bg-amber-600 text-white border-amber-400 cursor-pointer' : (isDis ? 'bg-slate-950 text-slate-600 border-slate-800 opacity-40 cursor-not-allowed' : 'bg-slate-950 text-slate-300 border-slate-700 hover:border-amber-500 cursor-pointer')}">${isAct ? '✓ ' : '+ '}${UI.escapeHtml(tr)}</button>`;
              }).join('')}
              ${(draftProg.customTricks || []).map((tr, i) => `
                <button type="button" data-action="progression:companion-remove-custom-trick" data-idx="${i}" title="Remove custom trick" class="px-2 py-1 rounded-lg text-[11px] font-bold border bg-emerald-950 text-emerald-300 border-emerald-600 hover:bg-rose-950 hover:text-rose-200 hover:border-rose-600 cursor-pointer transition">✨ ${UI.escapeHtml(tr)} ×</button>
              `).join('')}
            </div>
          </div>
        ` : '';

        tabBodyHtml = `
          <div class="space-y-3">
            <div class="bg-slate-900/80 border border-slate-800 rounded-xl p-3 space-y-2">
              <div class="flex items-center justify-between flex-wrap gap-2">
                <span class="text-xs font-bold text-sky-300">🎯 Bonus HD Skill Ranks <span class="text-[10px] font-mono text-slate-400">(Pool: ${prog.skillPool} pts • Max Class: ${prog.maxClassRank})</span></span>
                <span class="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-slate-950 text-sky-300 border border-slate-800">${prog.skillLeft} pts left</span>
              </div>
              <div class="divide-y divide-slate-800 border border-slate-800 rounded-lg overflow-hidden">${skillsHtml}</div>
            </div>
            ${tricksSectionHtml}
          </div>
        `;
      } else {
        const selectedAnimalObj = allowedAnimals.find(a => a.id === _activeCompanionModalAnimalId) || null;
        const selectedReqText = selectedAnimalObj
          ? (selectedAnimalObj.minLevel ? ` (Req Lvl ${selectedAnimalObj.minLevel})` : (selectedAnimalObj.levelAdj ? ` (Adj ${selectedAnimalObj.levelAdj})` : ''))
          : '';
        const selectedLabel = selectedAnimalObj
          ? `${selectedAnimalObj.name}${selectedReqText}`
          : 'Search creature, animal, or Rule Master...';
        tabBodyHtml = `
          <!-- Level Banner -->
          <div class="bg-slate-900/80 p-2.5 rounded-xl border border-slate-800 flex items-center justify-between gap-2 flex-wrap">
            <div class="flex items-center gap-2">
              <span class="text-base text-amber-400">📈</span>
              <span class="font-mono text-slate-300 text-xs">${safeEscapeHtml(levelNote)}</span>
            </div>
            <span class="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-slate-950 text-amber-300 border border-slate-800">
              Bracket: Lvl ${effectiveLevel}
            </span>
          </div>

          <!-- Creature Selection & Name Controls -->
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wide mb-1">Select Creature / Animal</label>
              <button type="button" id="companion-select-animal-btn" data-action="progression:toggle-companion-spotlight" data-open="true" class="ui-input-md w-full h-9 bg-slate-950 hover:bg-slate-900 text-amber-200 border border-slate-700 hover:border-amber-500 rounded-lg px-2.5 text-xs font-bold cursor-pointer flex items-center justify-between gap-2 transition text-left">
                <span class="flex items-center gap-1.5 min-w-0">
                  <span class="text-amber-400 shrink-0">🔍</span>
                  <span class="truncate">${UI.escapeHtml(selectedLabel)}</span>
                </span>
                <span class="text-slate-400 text-[10px] shrink-0">▾</span>
              </button>
            </div>
            <div>
              <label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wide mb-1">Companion Custom Name</label>
              <input type="text" id="companion-input-name" value="${safeEscapeHtml(existingName)}" placeholder="e.g., Ghost, Fang, Shadow..." class="ui-input-md w-full h-9 bg-slate-950 text-white border border-slate-700 rounded-lg px-2.5 text-xs font-semibold focus:border-amber-500">
            </div>
          </div>

          <!-- Live Companion Stats Preview -->
          ${stats ? `
            <div class="bg-slate-950/90 border border-amber-500/40 rounded-xl p-3 space-y-2.5 shadow-inner">
              <div class="flex items-center justify-between border-b border-slate-800 pb-1.5">
                <span class="text-xs font-black uppercase text-amber-400 tracking-wider flex items-center gap-1.5">
                  <span>⚡</span> LIVE CALCULATED STATS PREVIEW (D&amp;D 3.5E RAW)
                </span>
                <span class="text-[10px] font-mono text-emerald-400 font-bold">${stats.totalHd} Hit Dice • Init ${stats.initiative >= 0 ? '+' : ''}${stats.initiative}</span>
              </div>

              <!-- Preview 4-Cell Defensive Strip -->
              <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
                <div class="bg-slate-900/80 p-2 rounded-lg border border-slate-800 text-center">
                  <span class="text-[10px] uppercase font-bold text-slate-400 block">HP</span>
                  <span class="font-black text-emerald-400 text-sm">${stats.hp.max}</span>
                </div>
                <div class="bg-slate-900/80 p-2 rounded-lg border border-slate-800 text-center">
                  <span class="text-[10px] uppercase font-bold text-slate-400 block">Armor Class</span>
                  <span class="font-black text-amber-300 text-sm">${stats.ac.total}</span>
                  <span class="text-[10px] text-slate-500 block">Nat +${stats.ac.naturalArmor}</span>
                </div>
                <div class="bg-slate-900/80 p-2 rounded-lg border border-slate-800 text-center">
                  <span class="text-[10px] uppercase font-bold text-slate-400 block">Base Attack</span>
                  <span class="font-black text-sky-300 text-sm">+${stats.bab}</span>
                </div>
                <div class="bg-slate-900/80 p-2 rounded-lg border border-slate-800 text-center">
                  <span class="text-[10px] uppercase font-bold text-slate-400 block">Fort / Ref / Will</span>
                  <span class="font-black text-purple-300 text-xs">+${stats.saves.fort} / +${stats.saves.ref} / +${stats.saves.will}</span>
                </div>
              </div>

              <!-- Preview Abilities Strip -->
              <div class="bg-slate-900/70 p-2 rounded-lg border border-slate-800 flex items-center justify-between text-xs font-mono flex-wrap gap-2">
                <div><strong class="text-slate-400">STR</strong> <span class="text-white">${stats.abilities.str}</span> <span class="text-amber-400">(${stats.abilityMods.str >= 0 ? '+' : ''}${stats.abilityMods.str})</span></div>
                <div><strong class="text-slate-400">DEX</strong> <span class="text-white">${stats.abilities.dex}</span> <span class="text-amber-400">(${stats.abilityMods.dex >= 0 ? '+' : ''}${stats.abilityMods.dex})</span></div>
                <div><strong class="text-slate-400">CON</strong> <span class="text-white">${stats.abilities.con}</span> <span class="text-amber-400">(${stats.abilityMods.con >= 0 ? '+' : ''}${stats.abilityMods.con})</span></div>
                <div><strong class="text-slate-400">INT</strong> <span class="text-white">${stats.abilities.int}</span></div>
                <div><strong class="text-slate-400">WIS</strong> <span class="text-white">${stats.abilities.wis}</span> <span class="text-amber-400">(${stats.abilityMods.wis >= 0 ? '+' : ''}${stats.abilityMods.wis})</span></div>
                <div><strong class="text-slate-400">CHA</strong> <span class="text-white">${stats.abilities.cha}</span></div>
              </div>

              <!-- Attacks & Abilities Preview -->
              <div class="text-xs space-y-1">
                <div class="text-[11px] text-slate-300">
                  <strong class="text-amber-300">Attacks:</strong> ${stats.attacks.map(a => `${UI.escapeHtml(a.name)} ${a.formattedAttack} (${a.formattedDamage})`).join(', ') || 'None'}
                </div>
                <div class="text-[11px] text-slate-400">
                  <strong class="text-purple-300">Special &amp; Feats:</strong> ${[...stats.specialAbilities, ...stats.monsterFeats, stats.masterBonusText].filter(Boolean).map(x => UI.escapeHtml(x)).join(' • ') || 'Standard'}
                </div>
              </div>
            </div>
          ` : `
            <div class="p-3 text-center text-xs text-slate-500 italic bg-slate-950/60 rounded-xl border border-slate-800">
              Select a creature to preview scaled companion stats.
            </div>
          `}
        `;
      }

      const kindTabsBarHtml = `
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 bg-slate-950 rounded-xl border border-slate-800">
          ${tabsHtml}
        </div>
      `;
      bodyEl.innerHTML = `${kindTabsBarHtml}${modalSubTabsHtml}${tabBodyHtml}`;
    }

    function saveCompanionSelection() {
      if (!character) return;
      const nameInput = document.getElementById('companion-input-name');
      const existingComp = _activeCompanionModalEditId
        ? (character.companions || []).find(c => c && String(c.id) === String(_activeCompanionModalEditId))
        : getActiveProgressionCompanion(character);
      const nameVal = (nameInput ? nameInput.value.trim() : '') || (existingComp?.name) || 'Companion';
      const animalId = _activeCompanionModalAnimalId;

      if (!animalId) {
        showToast('Please select a valid creature or animal.', 'error', { wrap: true });
        return;
      }

      if (window.CharStore && typeof window.CharStore.dispatch === 'function') {
        if (!window.CharStore.getDoc()) window.CharStore._syncExternalCharacterRef(character);
        window.CharStore.dispatch({
          type: 'companion/bind',
          payload: {
            id: _activeCompanionModalEditId || undefined,
            entityKind: _activeCompanionModalType,
            baseMonsterId: animalId,
            name: nameVal,
            progression: _companionModalDraftProg || undefined
          },
          meta: { label: `Bind Companion (${nameVal})` }
        });
      }
      const out = window.CharStore?.getLastOutcome?.();
      const stats = out?.stats || null;

      const typeLabel = _activeCompanionModalType === 'familiar' ? 'Familiar'
        : (_activeCompanionModalType === 'special_mount' ? 'Special Mount'
          : (_activeCompanionModalType === 'fiendish_servant' ? 'Fiendish Servant' : 'Animal Companion'));
      const icon = _activeCompanionModalType === 'familiar' ? '🦉'
        : (_activeCompanionModalType === 'special_mount' ? '🐎'
          : (_activeCompanionModalType === 'fiendish_servant' ? '🦇' : '🐺'));

      saveStateToStorage(true);
      closeCompanionModal();
      renderAll();

      showDiceTopToast({
        icon: icon,
        title: `${nameVal} Bound`,
        breakdown: `${typeLabel} (${stats?.baseName || animalId}) configured.`,
        total: 'Bound'
      });
    }

    async function dismissCompanion(compId) {
      const target = compId
        ? (character?.companions || []).find(c => c && String(c.id) === String(compId))
        : getActiveProgressionCompanion(character);
      if (!character || !target) return;
      if (!(await DnDUI.confirm(`Are you sure you want to dismiss ${target.name || 'your companion'}?`, { tone: 'danger' }))) return;

      let usedStore = false;
      if (window.CharStore && typeof window.CharStore.dispatch === 'function') {
        if (!window.CharStore.getDoc()) window.CharStore._syncExternalCharacterRef(character);
        window.CharStore.dispatch({
          type: 'companion/dismiss',
          payload: { compId: target.id },
          meta: { label: `Dismiss Companion (${target.name || 'Companion'})` }
        });
        usedStore = true;
      }

      if (!usedStore) saveStateToStorage(true);
      closeCompanionModal();
      renderAll({ skipRecompute: usedStore });

      showDiceTopToast({
        icon: '🐾',
        title: 'Companion Dismissed',
        breakdown: 'Companion has been unbound from the character sheet.',
        total: 'Dismissed'
      });
    }

    function ensureCompanionSpotlightDom() {
      let overlay = document.getElementById('companion-spotlight-overlay');
      if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'companion-spotlight-overlay';
        overlay.className = 'hidden';
        Object.assign(overlay.style, {
          position: 'fixed',
          top: '10vh',
          left: '50%',
          transform: 'translateX(-50%)',
          width: 'min(92vw, 640px)',
          maxHeight: '75vh',
          zIndex: '10060',
          display: 'none',
          flexDirection: 'column',
          background: 'rgba(15, 23, 42, 0.98)',
          border: '1px solid rgba(245, 158, 11, 0.5)',
          borderRadius: '1rem',
          boxShadow: '0 25px 50px -12px rgba(0,0,0,0.85)',
          padding: '1rem'
        });
        document.body.appendChild(overlay);

        document.addEventListener('mousedown', (ev) => {
          if (overlay && !overlay.classList.contains('hidden') && !overlay.contains(ev.target)) {
            const triggerBtn = ev.target.closest('[data-action="progression:toggle-companion-spotlight"]');
            if (!triggerBtn) {
              overlay.classList.add('hidden');
              overlay.style.display = 'none';
            }
          }
        });
      }
      return overlay;
    }

    function toggleCompanionSpotlight(forceOpen = null) {
      const overlay = ensureCompanionSpotlightDom();
      const isHidden = overlay.classList.contains('hidden');
      const open = forceOpen !== null ? forceOpen : isHidden;
      if (open) {
        overlay.classList.remove('hidden');
        overlay.style.display = 'flex';
        renderCompanionSpotlightContent('');
        const inp = overlay.querySelector('#companion-spotlight-input');
        if (inp) inp.focus();
      } else {
        overlay.classList.add('hidden');
        overlay.style.display = 'none';
      }
    }
    window.toggleCompanionSpotlight = toggleCompanionSpotlight;

    function renderCompanionSpotlightContent(query = '') {
      const overlay = ensureCompanionSpotlightDom();
      const q = String(query || '').trim().toLowerCase();

      const allowedAnimalsBase = (window.SrdCompendium && typeof window.SrdCompendium.getAllowedAnimals === 'function')
        ? window.SrdCompendium.getAllowedAnimals(_activeCompanionModalType)
        : [];
      const allowedAnimals = [...getCompanionCustomV3Monsters(), ...allowedAnimalsBase];

      // Filter matches
      const matches = allowedAnimals.filter(a => {
        if (!q) return true;
        const name = (a.name || '').toLowerCase();
        const bonus = (a.masterBonusText || '').toLowerCase();
        return name.includes(q) || bonus.includes(q);
      });

      const typeLabel = _activeCompanionModalType === 'familiar' ? 'Familiar' : (_activeCompanionModalType === 'special_mount' ? 'Special Mount' : (_activeCompanionModalType === 'fiendish_servant' ? 'Fiendish Servant' : 'Animal Companion'));
      const icon = _activeCompanionModalType === 'familiar' ? '🦉' : (_activeCompanionModalType === 'special_mount' ? '🐎' : (_activeCompanionModalType === 'fiendish_servant' ? '🦇' : '🐺'));

      let html = `
        <div class="flex items-center justify-between pb-3 border-b border-slate-800">
          <div class="flex items-center gap-2">
            <span class="text-xl">${icon}</span>
            <div>
              <h3 class="text-sm font-bold text-white flex items-center gap-2">
                <span>${typeLabel} Spotlight</span>
                <span class="text-[10px] text-amber-300 font-mono font-normal">Canonical RAW 3.5e</span>
              </h3>
              <p class="text-[10px] text-slate-400">Search SRD creatures or fetch custom splatbook beasts with Rule Master</p>
            </div>
          </div>
          <button type="button" data-action="progression:toggle-companion-spotlight" data-open="false" class="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 text-sm cursor-pointer">✕</button>
        </div>

        <div>
          <div class="ui-spotlight-well ui-spotlight-amber rounded-xl p-1.5 flex items-center gap-2 border border-amber-500/50 bg-slate-900/90">
            <span class="text-amber-400 pl-2">🔍</span>
            <input type="text" id="companion-spotlight-input" value="${safeEscapeHtml(query)}" data-input-action="progression:companion-spotlight-search" placeholder="Search companion creature, animal, or vermin..." class="flex-1 bg-transparent text-xs text-white focus:outline-none py-1">
            ${query ? `<button type="button" data-action="progression:companion-spotlight-clear" class="text-xs text-slate-400 hover:text-white px-2">✕</button>` : ''}
          </div>
        </div>

        <div class="overflow-y-auto space-y-1.5 flex-1 pr-1" style="max-height: 48vh;">
      `;

      if (matches.length > 0) {
        html += matches.map(a => {
          const isSelected = a.id === _activeCompanionModalAnimalId;
          const reqText = a.minLevel ? ` (Req Lvl ${a.minLevel})` : (a.levelAdj ? ` (Adj ${a.levelAdj})` : '');
          const bonusText = a.masterBonusText ? ` • [${a.masterBonusText}]` : '';
          return `
            <div data-action="progression:select-companion-spotlight" data-animal-id="${safeEscapeHtml(a.id)}" class="p-2.5 rounded-lg border transition cursor-pointer flex items-center justify-between gap-2 ${isSelected ? 'bg-amber-950/70 border-amber-500/60 text-white' : 'bg-slate-900/60 border-slate-800 text-slate-200'}">
              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-2">
                  <span class="text-xs font-bold text-amber-300 truncate">${UI.escapeHtml(a.name)}</span>
                  ${reqText ? `<span class="text-[10px] font-mono px-1.5 rounded bg-slate-950 border border-slate-700 text-slate-400">${reqText}</span>` : ''}
                </div>
                ${bonusText ? `<div class="text-[10px] text-purple-300 mt-0.5 truncate">${bonusText}</div>` : ''}
              </div>
              <button type="button" class="shrink-0 text-[11px] font-bold px-2 py-1 rounded bg-amber-600 hover:bg-amber-500 text-white shadow">
                ${isSelected ? 'Selected' : 'Select'}
              </button>
            </div>
          `;
        }).join('');
      } else {
        html += `
          <div class="p-6 text-center text-slate-400 bg-slate-900/60 rounded-xl border border-slate-800">
            <div class="text-xl mb-1.5">🐾</div>
            <div class="text-xs font-semibold text-slate-300 mb-1">No canonical creature found matching "${safeEscapeHtml(query)}".</div>
            <div class="text-[11px] text-slate-500 mb-3">Looking for a splatbook companion, exotic mount, or homebrew familiar?</div>
          </div>
        `;
      }

      html += `
        <div class="pt-2 mt-2 border-t border-slate-800 flex flex-wrap items-center gap-2">
          ${query ? `
            <button type="button" data-action="progression:fetch-companion-ai" data-query="${safeEscapeHtml(query)}" class="flex-1 py-2 px-3 bg-gradient-to-r from-purple-600 via-indigo-600 to-purple-600 hover:from-purple-500 hover:to-indigo-500 text-white font-bold text-xs rounded-xl shadow-lg flex items-center justify-center gap-2 transition active:scale-95 cursor-pointer border border-purple-400/40">
              <span>🔮</span>
              <span>Fetch "${safeEscapeHtml(query)}" with Rule Master</span>
            </button>
          ` : ''}
          <button type="button" data-action="progression:companion-craft-v3" class="${query ? 'shrink-0' : 'w-full'} py-2 px-3 bg-purple-950 hover:bg-purple-900 text-purple-200 font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 transition cursor-pointer border border-purple-600/60">
            <span>⚒️</span>
            <span>Craft Custom Companion (V3)</span>
          </button>
        </div>
      `;

      html += `</div>`;
      overlay.innerHTML = html;
    }
    window.renderCompanionSpotlightContent = renderCompanionSpotlightContent;

    function selectCompanionFromSpotlight(animalId) {
      onCompanionAnimalChange(animalId);
      toggleCompanionSpotlight(false);
    }
    window.selectCompanionFromSpotlight = selectCompanionFromSpotlight;

    async function fetchCompanionViaAi(creatureName) {
      const q = String(creatureName || '').trim();
      if (!q) return;

      const apiKey = typeof RuleMaster !== 'undefined' ? RuleMaster.getApiKey() : (localStorage.getItem('gemini_api_key') || '');
      if (!apiKey) {
        showToast('🔮 Please configure a valid Google Gemini API key in Settings ⚙️ (top right) to search with Rule Master.', 'error', { wrap: true });
        if (typeof openSettingsModal === 'function') openSettingsModal();
        return;
      }

      const overlay = ensureCompanionSpotlightDom();
      overlay.innerHTML = `
        <div class="p-8 text-center space-y-3">
          <div class="inline-block w-8 h-8 border-2 border-amber-400 border-t-transparent rounded-full animate-spin"></div>
          <div class="text-xs font-bold text-amber-300">✨ Rule Master crafting D&D 3.5e RAW data for "${safeEscapeHtml(q)}"...</div>
          <p class="text-[11px] text-slate-400">Scanning official D&D 3.5e Monster Manual, Frostburn, Sandstorm, Stormwrack, and Eberron sourcebooks...</p>
        </div>
      `;

      try {
        let entries = null;
        if (typeof RuleMaster !== 'undefined' && typeof RuleMaster.fetchSingleAiRuleObjects === 'function') {
          const timeoutPromise = new Promise((_, reject) => {
            setTimeout(() => reject(new Error('Rule Master request timed out after 25s. Please try again.')), 25000);
          });
          entries = await Promise.race([
            RuleMaster.fetchSingleAiRuleObjects(q, 'Race', apiKey),
            timeoutPromise
          ]);
        }

        const creature = (entries && entries.length > 0) ? entries[0] : null;
        if (!creature || !creature.name) {
          throw new Error(`Could not find D&D 3.5e creature statistics for "${q}".`);
        }

        // Add to masterDb as Monster/Companion if not already present
        const compEntry = {
          id: creature.id || ('mon_' + String(creature.name).toLowerCase().replace(/[^a-z0-9]+/g, '_')),
          name: creature.name,
          type: 'Monster',
          category: _activeCompanionModalType,
          description: creature.benefit || creature.description || '',
          source: creature.source || 'Rule Master',
          masterBonusText: creature.masterBonusText || null,
          minLevel: 1
        };

        if (Array.isArray(masterDb)) {
          const ex = masterDb.find(m => (m.name || '').toLowerCase() === creature.name.toLowerCase());
          if (!ex) {
            masterDb.push(compEntry);
            saveStateToStorage();
          }
        }

        _activeCompanionModalAnimalId = compEntry.id;
        toggleCompanionSpotlight(false);
        renderCompanionModalContent();

        if (typeof showDiceTopToast === 'function') {
          showDiceTopToast({
            icon: '🐾',
            title: `${creature.name} Fetched!`,
            breakdown: `D&D 3.5e creature added with Rule Master.`,
            total: '+1 Creature'
          });
        }
      } catch (err) {
        showToast(`Rule Master Error: ${err.message || 'Could not fetch creature.'}`, 'error', { wrap: true });
        renderCompanionSpotlightContent(q);
      }
    }
    window.fetchCompanionViaAi = fetchCompanionViaAi;

    // Attach to global window
    window.isCharacterCompanionEligible = isCharacterCompanionEligible;
    window.openCompanionModal = openCompanionModal;
    window.closeCompanionModal = closeCompanionModal;
    window.onCompanionTypeChange = onCompanionTypeChange;
    window.onCompanionAnimalChange = onCompanionAnimalChange;
    window.saveCompanionSelection = saveCompanionSelection;
    window.dismissCompanion = dismissCompanion;

    // Phase R6: Delegated Progression Action Handlers — strictly (el, data, event)
    if (typeof Actions !== 'undefined' && typeof Actions.register === 'function') {
      Actions.register('progression:noop-stop', (el, data, event) => {
        if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
      });
      Actions.register('progression:select-feat-from-picker', (el, data, event) => {
        if (data.featName) selectFeatFromPicker(data.featName);
      });
      Actions.register('progression:clear-quick-feat-target', (el, data, event) => {
        if (typeof window.clearQuickFeatTargetSelection === 'function') window.clearQuickFeatTargetSelection();
      });
      Actions.register('progression:select-quick-feat-target', (el, data, event) => {
        if (data.weapon !== undefined && typeof window.selectQuickFeatTargetWeapon === 'function') {
          window.selectQuickFeatTargetWeapon(data.weapon);
        }
      });
      Actions.register('progression:quick-feat-target-select', (el, data, event) => {
        if (el) onQuickFeatTargetSelectChange(el.value || '');
      });
      Actions.register('progression:select-feat-for-quick-level', (el, data, event) => {
        if (data.featName) selectFeatForQuickLevel(data.featName, true);
      });
      Actions.register('progression:expand-quick-feat-results', (el, data, event) => {
        if (typeof window.expandAllQuickFeatResults === 'function') window.expandAllQuickFeatResults();
      });
      Actions.register('progression:toggle-legacy-feats', (el, data, event) => {
        toggleLegacyFeats();
      });
      Actions.register('progression:set-quick-feat-filter', (el, data, event) => {
        if (data.filter) setQuickFeatSearchFilter(data.filter);
      });
      Actions.register('progression:close-quick-feat-console', (el, data, event) => {
        closeQuickFeatCatalogConsole();
      });
      Actions.register('progression:trigger-rm-quick-feat', (el, data, event) => {
        triggerRuleMasterForQuickFeat();
      });
      Actions.register('progression:lvlup-slot-category', (el, data, event) => {
        onLevelUpSlotCategoryChange(Number(data.slotIdx) || 0, el ? el.value : '');
      });
      Actions.register('progression:clear-lvlup-slot', (el, data, event) => {
        clearLevelUpFeatSlot(Number(data.slotIdx) || 0);
      });
      Actions.register('progression:remove-lvlup-slot', (el, data, event) => {
        removeLevelUpFeatSlot(Number(data.slotIdx) || 0);
      });
      Actions.register('progression:lvlup-feat-search-input', (el, data, event) => {
        onLevelUpFeatSearchInput(Number(data.slotIdx) || 0, el ? el.value : '');
      });
      Actions.register('progression:trigger-rm-lvlup-slot', (el, data, event) => {
        triggerRuleMasterForLevelUpSlot(Number(data.slotIdx) || 0);
      });
      Actions.register('progression:toggle-lvlup-feat-console', (el, data, event) => {
        toggleLevelUpFeatSearchConsole(Number(data.slotIdx) || 0);
      });
      Actions.register('progression:lvlup-feat-target', (el, data, event) => {
        onLevelUpFeatTargetChange(Number(data.slotIdx) || 0, el ? el.value : '');
      });
      Actions.register('progression:lvlup-feat-benefit-input', (el, data, event) => {
        const idx = Number(data.slotIdx) || 0;
        if (Array.isArray(levelUpModalFeatSlots) && levelUpModalFeatSlots[idx]) {
          levelUpModalFeatSlots[idx].benefit = el ? el.value : '';
        }
      });
      Actions.register('progression:select-feat-lvlup-slot', (el, data, event) => {
        if (data.featName) selectFeatForLevelUpSlot(Number(data.slotIdx) || 0, data.featName);
      });
      Actions.register('progression:set-lvlup-feat-filter', (el, data, event) => {
        if (data.filter) setLevelUpFeatSearchFilter(data.filter, Number(data.slotIdx) || 0);
      });
      Actions.register('progression:close-lvlup-feat-console', (el, data, event) => {
        closeLevelUpFeatSearchConsole();
      });
      Actions.register('progression:show-feat-detail', (el, data, event) => {
        if (data.featName && typeof showFeatDetail === 'function') {
          const lvlIdx = (data.levelIdx !== undefined && data.levelIdx !== '') ? Number(data.levelIdx) : null;
          showFeatDetail(data.featName, lvlIdx, data.featType || 'feat', data.featId || null);
        }
      });
      Actions.register('progression:fetch-class-ai', (el, data, event) => {
        fetchClassFromRuleMasterAi((data && data.className !== undefined) ? data.className : '');
      });
      Actions.register('progression:toggle-class-prog', (el, data, event) => {
        if (data.className) toggleClassProgression(data.className);
      });
      Actions.register('progression:select-class-search', (el, data, event) => {
        if (data.className) selectClassFromSearch(data.className);
      });
      Actions.register('progression:load-more-classes', (el, data, event) => {
        _classSearchRenderLimit += 60;
        filterLevelUpClassSearch();
      });
      Actions.register('progression:open-custom-class-modal', (el, data, event) => {
        if (typeof openCreateCustomClassModal === 'function') {
          if (data.className) {
            openCreateCustomClassModal(data.className, data.edit === 'true');
          } else {
            openCreateCustomClassModal();
          }
        }
      });
      Actions.register('progression:delete-custom-class', (el, data, event) => {
        if (data.className && typeof deleteCustomClass === 'function') {
          deleteCustomClass(data.className);
        }
      });
      Actions.register('progression:select-stat-for-level', (el, data, event) => {
        selectStatForLevel(Number(data.levelIdx) || 0, data.statKey || null);
      });
      Actions.register('progression:search-or-add-class-rm', (el, data, event) => {
        searchOrAddClassWithRuleMaster();
      });
      Actions.register('progression:select-change-class-search', (el, data, event) => {
        if (data.className) selectChangeClassFromSearch(data.className);
      });
      Actions.register('progression:open-companion-modal', (el, data, event) => {
        openCompanionModal((data && data.tab) || 'overview', (data && data.kind) || null);
      });
      Actions.register('progression:companion-modal-tab', (el, data, event) => {
        if (data && data.tab) {
          _activeCompanionModalTab = data.tab;
          renderCompanionModalContent();
        }
      });
      Actions.register('progression:companion-craft-v3', (el, data, event) => {
        toggleCompanionSpotlight(false);
        openCompanionV3Crafter('monster');
      });
      Actions.register('progression:companion-craft-v3-feat', (el, data, event) => {
        openCompanionV3Crafter('feat');
      });
      Actions.register('progression:companion-abi-inc', (el, data, event) => {
        if (!el || !data || !data.hd || !_companionModalDraftProg) return;
        const hd = String(data.hd);
        const val = String(el.value || '').toLowerCase();
        if (val) _companionModalDraftProg.abilityIncreases[hd] = val;
        else delete _companionModalDraftProg.abilityIncreases[hd];
        renderCompanionModalContent();
      });
      Actions.register('progression:companion-feat-pick', (el, data, event) => {
        if (!el || !data || !data.hd || !_companionModalDraftProg) return;
        const hd = Number(data.hd);
        const featId = String(el.value || '').trim();
        _companionModalDraftProg.feats = (_companionModalDraftProg.feats || []).filter(f => Number(f.hd) !== hd);
        if (featId) {
          const optLabel = el.options[el.selectedIndex]?.textContent?.replace(/^⚒️\s*/, '') || featId;
          _companionModalDraftProg.feats.push({ hd, featId, name: optLabel, choice: '' });
        }
        renderCompanionModalContent();
      });
      Actions.register('progression:companion-skill-delta', (el, data, event) => {
        if (!data || !data.skillKey || !_companionModalDraftProg) return;
        const k = String(data.skillKey);
        const delta = Number(data.delta) || 0;
        const cur = Number(_companionModalDraftProg.skillRanks?.[k]) || 0;
        _companionModalDraftProg.skillRanks[k] = Math.max(0, cur + delta);
        renderCompanionModalContent();
      });
      Actions.register('progression:companion-toggle-trick', (el, data, event) => {
        if (!data || !data.trick || !_companionModalDraftProg) return;
        const tr = String(data.trick);
        const list = _companionModalDraftProg.tricks || [];
        const idx = list.indexOf(tr);
        if (idx >= 0) list.splice(idx, 1);
        else list.push(tr);
        _companionModalDraftProg.tricks = list;
        renderCompanionModalContent();
      });
      Actions.register('progression:companion-add-custom-trick', (el, data, event) => {
        if (!_companionModalDraftProg) return;
        const inp = document.getElementById('companion-custom-trick-input');
        const val = inp ? inp.value.trim() : '';
        if (!val) return;
        if (!Array.isArray(_companionModalDraftProg.customTricks)) _companionModalDraftProg.customTricks = [];
        _companionModalDraftProg.customTricks.push(val);
        renderCompanionModalContent();
      });
      Actions.register('progression:companion-remove-custom-trick', (el, data, event) => {
        if (!_companionModalDraftProg || !Array.isArray(_companionModalDraftProg.customTricks)) return;
        const idx = Number(data && data.idx);
        if (Number.isInteger(idx) && idx >= 0) {
          _companionModalDraftProg.customTricks.splice(idx, 1);
          renderCompanionModalContent();
        }
      });
      Actions.register('progression:select-companion', (el, data, event) => {
        if (!data || !data.compId) return;
        if (window.CharStore && typeof window.CharStore.dispatch === 'function') {
          if (!window.CharStore.getDoc()) window.CharStore._syncExternalCharacterRef(character);
          window.CharStore.dispatch({ type: 'companion/setActive', payload: { compId: data.compId } });
        } else if (character) {
          character.activeCompanionId = data.compId;
        }
        renderCoreFeatsAndSpecialAbilities();
        if (typeof renderCockpitCompanionCard === 'function') renderCockpitCompanionCard();
        if (typeof renderCompanionGearView === 'function') renderCompanionGearView();
      });
      Actions.register('progression:dismiss-companion', (el, data, event) => {
        dismissCompanion();
      });
      Actions.register('progression:toggle-core-feats-accordion', (el, data, event) => {
        toggleCoreFeatsAccordion();
      });
      Actions.register('progression:open-npc-statblock', (el, data, event) => {
        if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
        if (typeof openNpcStatblockModal === 'function') openNpcStatblockModal(data.tab || 'feats');
      });
      Actions.register('progression:toggle-npc-level-prog', (el, data, event) => {
        toggleNpcLevelProgression();
      });
      Actions.register('progression:open-stat-picker', (el, data, event) => {
        openStatPickerForLevel(Number(data.levelIdx) || 0);
      });
      Actions.register('progression:open-cleric-domain-picker', (el, data, event) => {
        openClericDomainPickerModal(Number(data.levelIdx) || 0, Number(data.slotIdx) || 0);
      });
      Actions.register('progression:open-quick-feat-picker', (el, data, event) => {
        const lvlIdx = Number(data.levelIdx) || 0;
        const cat = data.category || null;
        const locked = data.locked === 'true' ? true : null;
        openQuickFeatPickerForLevel(lvlIdx, cat, locked);
      });
      Actions.register('progression:toggle-level-active', (el, data, event) => {
        toggleLevelActive(Number(data.levelIdx) || 0);
      });
      Actions.register('progression:open-change-level-class', (el, data, event) => {
        openChangeLevelClassModal(Number(data.levelIdx) || 0);
      });
      Actions.register('progression:open-level-actions', (el, data, event) => {
        toggleLevelRowActionsMenu(el, Number(data.levelIdx) || 0);
      });
      Actions.register('progression:delete-level-row', (el, data, event) => {
        deleteLevelRow(Number(data.levelIdx) || 0);
      });
      Actions.register('progression:scm-remove-skill', (el, data, event) => {
        removeSkillFromConsolidatedGroup(Number(data.groupIdx) || 0, data.skillKey || '');
      });
      Actions.register('progression:scm-group-name', (el, data, event) => {
        updateConsolidatedGroupName(Number(data.groupIdx) || 0, el ? el.value : '');
      });
      Actions.register('progression:scm-group-stat', (el, data, event) => {
        updateConsolidatedGroupStat(Number(data.groupIdx) || 0, el ? el.value : 'str');
      });
      Actions.register('progression:scm-delete-group', (el, data, event) => {
        deleteConsolidatedSkillGroup(Number(data.groupIdx) || 0);
      });
      Actions.register('progression:scm-add-skill', (el, data, event) => {
        const val = el ? el.value : '';
        if (val) {
          addSkillToConsolidatedGroup(Number(data.groupIdx) || 0, val);
          if (el) el.value = '';
        }
      });
      Actions.register('progression:close-cleric-domain-modal', (el, data, event) => {
        closeClericDomainPickerModal();
      });
      Actions.register('progression:cleric-domain-search', (el, data, event) => {
        renderClericDomainPickerList();
      });
      Actions.register('progression:open-custom-domain-editor', (el, data, event) => {
        if (typeof openCustomDomainEditorModal === 'function') {
          if (data.domainName) openCustomDomainEditorModal({ name: data.domainName });
          else openCustomDomainEditorModal();
        }
      });
      Actions.register('progression:cleric-domain-dm-override', (el, data, event) => {
        _clericDomainDmOverride = Boolean(el && el.checked);
        renderClericDomainPickerList();
      });
      Actions.register('progression:domain-edit-alignment', (el, data, event) => {
        closeClericDomainPickerModal();
        if (typeof openStatDistributionModal === 'function') openStatDistributionModal();
      });
      Actions.register('progression:clear-cleric-domain-slot', (el, data, event) => {
        clearClericDomainSlot(Number(data.slotIdx) || 0);
      });
      Actions.register('progression:select-cleric-domain', (el, data, event) => {
        if (data.domainName) selectClericDomain(data.domainName);
      });
      Actions.register('progression:close-companion-modal', (el, data, event) => {
        closeCompanionModal();
      });
      Actions.register('progression:save-companion', (el, data, event) => {
        saveCompanionSelection();
      });
      Actions.register('progression:companion-type', (el, data, event) => {
        if (data.type) onCompanionTypeChange(data.type);
      });
      Actions.register('progression:toggle-companion-spotlight', (el, data, event) => {
        toggleCompanionSpotlight(data.open === 'true');
      });
      Actions.register('progression:companion-animal', (el, data, event) => {
        onCompanionAnimalChange(el ? el.value : '');
      });
      Actions.register('progression:companion-spotlight-search', (el, data, event) => {
        renderCompanionSpotlightContent(el ? el.value : '');
      });
      Actions.register('progression:companion-spotlight-clear', (el, data, event) => {
        renderCompanionSpotlightContent('');
      });
      Actions.register('progression:select-companion-spotlight', (el, data, event) => {
        if (data.animalId) selectCompanionFromSpotlight(data.animalId);
      });
      Actions.register('progression:fetch-companion-ai', (el, data, event) => {
        if (data.query) fetchCompanionViaAi(data.query);
      });
      Actions.register('prog:add-level-row', (el, data, event) => {
        addNewLevelRowToProgression((data && data.className) || null);
      });
      Actions.register('prog:sync-class-skills', (el, data, event) => {
        if (typeof autoSyncClassSkills === 'function') autoSyncClassSkills(true);
      });
      Actions.register('prog:skill-filter', (el, data, event) => {
        if (data && data.filter && typeof setSkillFilter === 'function') {
          setSkillFilter(data.filter);
        }
      });
      Actions.register('prog:skill-stat-filter', (el, data, event) => {
        if (typeof setSkillStatFilter === 'function') {
          setSkillStatFilter(el ? el.value : '');
        }
      });
      Actions.register('prog:open-custom-skill-modal', (el, data, event) => {
        if (typeof openCustomSkillModal === 'function') openCustomSkillModal();
      });
      Actions.register('prog:skill-search-input', (el, data, event) => {
        if (typeof onSkillSearchInput === 'function') {
          onSkillSearchInput(el ? el.value : '');
        }
      });
      Actions.register('prog:clear-skill-search', (el, data, event) => {
        if (typeof clearSkillSearch === 'function') clearSkillSearch();
      });
    }

    if (typeof window !== 'undefined' && window.CalmModals && typeof window.CalmModals.registerBridge === 'function') {
      window.CalmModals.registerBridge('progression', {
        getAvailableClassDefs: () => (typeof getAvailableClassDefs === 'function' ? getAvailableClassDefs() : {}),
        getPickerClassLevelCap: (cName, def, excludeIdx = -1) => getPickerClassLevelCap(cName, def, excludeIdx),
        checkClassPrereqs: (cName, def) => (typeof checkPrestigePrerequisites === 'function' ? checkPrestigePrerequisites(cName, def) : { hasPrereqs: false, allMet: true, checks: [] }),
        getClassLevelStats: (def, lvl) => getClassLevelStats(def, lvl),
        getClassFeaturesForLevel: (def, lvl) => getClassFeaturesForLevel(def, lvl),
        getCombinedFeatCatalog: (includeAll) => (typeof getCombinedFeatCatalog === 'function' ? getCombinedFeatCatalog(includeAll) : []),
        checkFeatPrereqs: (item, offset, lvlIdx, slotContractOverride = null) => (typeof checkFeatPrerequisites === 'function' ? checkFeatPrerequisites(item, offset, lvlIdx, slotContractOverride) : { allMet: true, hasPrereqs: false, checks: [] }),
        getBonusFeatSlotInfo: (levelIdx) => {
          const prog = character?.levelProgression || [];
          const idx = Math.max(0, Math.min(prog.length - 1, Number(levelIdx) || 0));
          const lvlObj = prog[idx];
          const className = lvlObj ? lvlObj.className : '';
          let classLvl = 0;
          for (let i = 0; i <= idx && i < prog.length; i++) {
            if (prog[i] && prog[i].className === className) classLvl++;
          }
          const rhd = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getCharacterRacialHd === 'function') ? RuleEngine.getCharacterRacialHd(character) : 0;
          const slotCharLevel = rhd + (Number(lvlObj?.level) || (idx + 1));
          const cf = (typeof RuleEngine !== 'undefined' && RuleEngine.getClassLevelFeatures)
            ? RuleEngine.getClassLevelFeatures(className, classLvl, character)
            : { hasBonusFeat: false, bonusFeatContract: null };
          const combined = typeof getCombinedFeatCatalog === 'function' ? getCombinedFeatCatalog(true) : [];
          const pool = filterFeatsByBonusContract(combined, cf.bonusFeatContract || null, slotCharLevel);
          return {
            hasBonusFeat: Boolean(cf.hasBonusFeat),
            contract: cf.bonusFeatContract || null,
            pool
          };
        },
        resolveFeatSlotTarget: (levelIdx = null, preferredCategory = null, lockedParam = null) => {
          const prog = Array.isArray(character?.levelProgression) ? character.levelProgression : [];
          if (prog.length === 0) return { levelIdx: 0, category: preferredCategory || 'Regular Feat', locked: false, openSlots: [] };
          const rhd = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getCharacterRacialHd === 'function') ? RuleEngine.getCharacterRacialHd(character) : 0;
          const featMode = character?.settings?.featMode || 'Standard 3.5e (1, 3, 6, 9, 12, 15, 18)';
          const isHuman = _raceFeatBonus1(character);
          const getOpenSlotsForRow = (idx) => {
            const lvlObj = prog[idx];
            if (!lvlObj) return [];
            const lvlNum = Number(lvlObj.level) || (idx + 1);
            const totalHdAtRow = rhd + lvlNum;
            const cName = lvlObj.className || 'Class';
            let classLvl = 0;
            for (let i = 0; i <= idx; i++) {
              if (prog[i] && prog[i].className === cName) classLvl++;
            }
            const cf = (typeof RuleEngine !== 'undefined' && RuleEngine.getClassLevelFeatures)
              ? RuleEngine.getClassLevelFeatures(cName, classLvl, character)
              : { hasBonusFeat: false };
            const regularFeats = [];
            const classBonusFeats = [];
            const otherBonusFeats = [];
            const flawsAtLevel = [];
            const flawBonusAtLevel = [];
            (Array.isArray(lvlObj.feats) ? lvlObj.feats : []).forEach(fStr => {
              const str = String(fStr);
              if (str.includes('+1 Stat') || str.includes('Stat:')) return;
              if (getFeatOptionKind(str)) { otherBonusFeats.push(fStr); return; }
              if (str.includes('[Flaw Bonus]')) { otherBonusFeats.push(fStr); flawBonusAtLevel.push(fStr); }
              else if (isFlawFeatString(fStr)) { otherBonusFeats.push(fStr); flawsAtLevel.push(fStr); }
              else if (str.includes('[Bonus]') || str.includes('[Extra Bonus]') || str.includes('Bonus')) { classBonusFeats.push(fStr); }
              else if (str.includes('[Homebrew]') || str.includes('Boon') || str.includes('DM Grant') || str.includes('[Racial]') || str.includes('[Extra Racial]') || str.includes('[Invocation]') || str.includes('[Extra Invocation]') || str.includes('Invocation') || str.includes('Caster Lvl') || str.includes('+1 Primary CL')) { otherBonusFeats.push(fStr); }
              else { regularFeats.push(fStr); }
            });
            const open = [];
            if (isLevelQualifiesForFeat(totalHdAtRow, featMode) && !regularFeats.some(f => !String(f).includes('[Extra]'))) open.push('Regular Feat');
            if (cf.hasBonusFeat && !classBonusFeats.some(f => !String(f).includes('[Extra'))) open.push('Class Bonus Feat');
            if (lvlNum === 1 && isHuman && !otherBonusFeats.some(f => String(f).includes('[Racial]'))) open.push('Racial Trait');
            if (flawsAtLevel.length > flawBonusAtLevel.length) open.push('Flaw Bonus Feat');
            return open;
          };
          if (levelIdx === null || levelIdx === undefined) {
            let lastActiveIdx = 0;
            for (let pass = 0; pass < 2; pass++) {
              for (let i = 0; i < prog.length; i++) {
                const row = prog[i];
                if (!row) continue;
                if (pass === 0 && row.active === false) continue;
                if (row.active !== false) lastActiveIdx = i;
                const openSlots = getOpenSlotsForRow(i);
                if (openSlots.length > 0 && (!preferredCategory || openSlots.includes(preferredCategory))) {
                  return {
                    levelIdx: i,
                    category: preferredCategory || openSlots[0],
                    locked: lockedParam === false ? false : true,
                    openSlots
                  };
                }
              }
            }
            return { levelIdx: lastActiveIdx, category: preferredCategory || 'Regular Feat', locked: false, openSlots: [] };
          }
          const idx = Math.max(0, Math.min(prog.length - 1, Number(levelIdx) || 0));
          const openSlots = getOpenSlotsForRow(idx);
          if (lockedParam === true) {
            return { levelIdx: idx, category: preferredCategory || openSlots[0] || 'Regular Feat', locked: true, openSlots };
          }
          if (lockedParam === false) {
            return { levelIdx: idx, category: preferredCategory || 'Regular Feat', locked: false, openSlots };
          }
          if (preferredCategory) {
            return { levelIdx: idx, category: preferredCategory, locked: true, openSlots };
          }
          if (openSlots.length > 0) {
            return { levelIdx: idx, category: openSlots[0], locked: true, openSlots };
          }
          return { levelIdx: idx, category: 'Regular Feat', locked: false, openSlots: [] };
        },
        getClericDomainDmOverride: () => Boolean(_clericDomainDmOverride),
        setClericDomainDmOverride: (v) => { _clericDomainDmOverride = Boolean(v); },
        getAllWarlockInvocations: () => (typeof getAllWarlockInvocations === 'function' ? getAllWarlockInvocations() : []),
        getWarlockMaxTierForLevel: (lvl) => (typeof getWarlockMaxTierForLevel === 'function' ? getWarlockMaxTierForLevel(lvl) : 'Least'),
        isWarlockEnabledForLevel: (idx) => (typeof isWarlockEnabledForLevel === 'function' ? isWarlockEnabledForLevel(idx) : false),
        isWarlockInvocationLevel: (lvl) => (typeof isWarlockInvocationLevel === 'function' ? isWarlockInvocationLevel(lvl) : false),
        isLevelQualifiesForFeat: (lvl, mode) => (typeof isLevelQualifiesForFeat === 'function' ? isLevelQualifiesForFeat(lvl, mode) : false),
        raceFeatBonus1: (c) => _raceFeatBonus1(c),
        raceSkillBonus: (c) => _raceSkillBonus(c),
        isFlawFeatString: (s) => isFlawFeatString(s),
        getFeatOptionKind: (s) => getFeatOptionKind(s),
        getLevelStatIncrease: (lvl) => getLevelStatIncrease(lvl),
        selectStatForLevel: (idx, statKey) => selectStatForLevel(idx, statKey),
        toggleLevelActive: (idx) => toggleLevelActive(idx),
        deleteLevelRow: (idx) => deleteLevelRow(idx),
        rerollLevelHp: (idx) => {
          if (!character) return false;
          const prog = character.levelProgression || [];
          const row = prog[idx];
          if (!row) return false;
          const hdNum = parseInt(String(row.hd || 'd8').replace(/\D/g, ''), 10) || 8;
          const rolled = Math.floor(Math.random() * hdNum) + 1;
          row.hpPending = false;
          const usedStore = (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function');
          if (usedStore) {
            CharStore.dispatch({
              type: 'progression/updateLevelRow',
              payload: { mode: 'setHp', levelIndex: idx, hpGain: rolled },
              meta: { label: `Reroll Lv ${idx + 1} HP (+${rolled})` }
            });
          } else {
            const oldHp = Number(row.hpGain) || 0;
            row.hpGain = rolled;
            if (row.active !== false && character.hp) {
              if (character.hp.baseMax === undefined) character.hp.baseMax = Math.max(1, (Number(character.hp.max) || 10) - (Number(character.hp.conBonusHp) || 0));
              character.hp.baseMax = Math.max(1, (Number(character.hp.baseMax) || 1) + (rolled - oldHp));
              character.hp.max = Math.max(1, character.hp.baseMax + (Number(character.hp.conBonusHp) || 0));
            }
          }
          if (!usedStore) saveStateToStorage(true);
          renderLevelProgression();
          renderAll({ skipRecompute: usedStore });
          if (typeof showDiceTopToast === 'function') {
            showDiceTopToast({
              icon: '💚',
              title: `Level ${row.level || idx + 1} HP Rerolled`,
              breakdown: `Rolled ${rolled} on d${hdNum} (${row.className || 'Class'}) + CON`,
              total: `+${rolled} HP`
            });
          }
          return rolled;
        },
        addLevelWithClass: (className, opts = {}) => {
          if (!character) return false;
          const prog = character.levelProgression || [];
          const nextLvl = prog.length + 1;
          const defs = getAvailableClassDefs();
          const def = defs[className] || (typeof DND35_CLASS_DEFS !== 'undefined' ? DND35_CLASS_DEFS[className] : null) || { hd: 8, bab: 0.75, fort: 'poor', ref: 'poor', will: 'good', skills: 4 };
          const cap = getPickerClassLevelCap(className, def, -1);
          if (cap && cap.atCap) {
            warnClassAtMaxLevel(className, cap);
            return false;
          }
          const intMod = (typeof RuleEngine !== 'undefined' && RuleEngine.getAbilityMod) ? RuleEngine.getAbilityMod(character.abilities?.int || 10) : Math.floor(((character.abilities?.int || 10) - 10) / 2);
          const isHuman = _raceSkillBonus(character);
          let clsCount = 0;
          prog.forEach(p => { if (p && p.className === className) clsCount++; });
          const targetClassLvl = clsCount + 1;
          const hdNum = Number(def.hd) || 8;
          const hasInactiveBefore = prog.some(p => p && p.active === false);
          const isActive = (opts.plan || hasInactiveBefore) ? false : true;
          const hpMethod = opts.hpMode || character.settings?.hpMethod || 'avg';
          let hpGain = Number(opts.hpGain) || 0;
          if (!isActive) {
            hpGain = 0;
          } else if (!hpGain) {
            if (nextLvl === 1 || hpMethod === 'max') hpGain = hdNum;
            else if (hpMethod === 'avg') hpGain = Math.floor(hdNum / 2) + 1;
            else hpGain = Math.floor(Math.random() * hdNum) + 1;
          }
          const skillPts = nextLvl === 1 ? Math.max(4, ((def.skills || 2) + intMod + isHuman) * 4) : Math.max(1, (def.skills || 2) + intMod + isHuman);
          const autoData = (typeof RuleEngine !== 'undefined' && RuleEngine.getClassLevelFeatures) ? RuleEngine.getClassLevelFeatures(className, targetClassLvl) : { features: [] };
          const autoFeatures = autoData.features || [];
          const rowObj = {
            level: nextLvl,
            active: isActive,
            className,
            hd: `d${hdNum}`,
            hpGain,
            hpPending: !isActive,
            bab: def.bab >= 1.0 ? 1 : 0,
            fort: def.fort === 'good' ? 1 : 0,
            ref: def.ref === 'good' ? 1 : 0,
            will: def.will === 'good' ? 1 : 0,
            skillPts,
            feats: [],
            specialAbilities: [...autoFeatures],
            statIncreased: null,
            notes: autoFeatures.length > 0 ? autoFeatures.join(', ') : `${className} level added`
          };
          const usedStore = (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function');
          if (usedStore) {
            CharStore.dispatch({ type: 'progression/updateLevelRow', payload: { mode: 'add', row: rowObj }, meta: { label: `Add Level ${nextLvl} (${className})` } });
          } else {
            prog.push(rowObj);
            if (isActive) {
              if (!character.hp) character.hp = { current: 10, max: 10, temp: 0, nonlethal: 0 };
              const curHpBefore = Number(character.hp.current);
              if (character.hp.baseMax === undefined || character.hp.baseMax === null) {
                character.hp.baseMax = Math.max(1, (Number(character.hp.max) || 0) - (Number(character.hp.conBonusHp) || 0));
              }
              character.hp.baseMax = Math.max(1, (Number(character.hp.baseMax) || 0) + hpGain);
              character.hp.max = Math.max(1, character.hp.baseMax + (Number(character.hp.conBonusHp) || 0));
              if (!Number.isNaN(curHpBefore)) character.hp.current = curHpBefore;
            }
          }
          recalculateCharacterClassSummary();
          if (!usedStore) saveStateToStorage(true);
          renderLevelProgression();
          renderAll({ skipRecompute: usedStore });
          if (typeof showDiceTopToast === 'function') {
            if (isActive) {
              const methodLbl = nextLvl === 1 ? 'Lv 1 Max' : (hpMethod === 'max' ? 'Max' : (hpMethod === 'avg' ? 'Avg' : 'Roll'));
              showDiceTopToast({
                icon: '💚',
                title: `Level ${nextLvl} (${className})`,
                breakdown: `HP +${hpGain} (d${hdNum} ${methodLbl}) + CON`,
                total: `+${hpGain} HP`
              });
            } else {
              showDiceTopToast({
                icon: '📋',
                title: `Planned Level ${nextLvl} (${className})`,
                breakdown: `HP deferred until activated (Table Rule: ${String(hpMethod).toUpperCase()}).`,
                total: 'PLAN'
              });
            }
          }
          return true;
        },
        changeLevelClass: (idx, newClass, opts = {}) => {
          if (!character) return false;
          const prog = character.levelProgression || [];
          if (idx < 0 || idx >= prog.length) return false;
          const defs = getAvailableClassDefs();
          const def = defs[newClass] || (typeof DND35_CLASS_DEFS !== 'undefined' ? DND35_CLASS_DEFS[newClass] : null) || { hd: 8, bab: 0.75, fort: 'poor', ref: 'poor', will: 'good', skills: 4 };
          const cap = getPickerClassLevelCap(newClass, def, idx);
          if (cap && cap.atCap) {
            warnClassAtMaxLevel(newClass, cap);
            return false;
          }
          const intMod = (typeof RuleEngine !== 'undefined' && RuleEngine.getAbilityMod) ? RuleEngine.getAbilityMod(character.abilities?.int || 10) : Math.floor(((character.abilities?.int || 10) - 10) / 2);
          const isHuman = _raceSkillBonus(character);
          const hdNum = Number(def.hd) || 8;
          const isRowActive = prog[idx].active !== false;
          const hpMethod = opts.hpMode || character.settings?.hpMethod || 'avg';
          let hpGain = Number(opts.hpGain) || 0;
          if (!isRowActive) {
            hpGain = 0;
            prog[idx].hpPending = true;
          } else if (!hpGain) {
            if (idx === 0 || hpMethod === 'max') hpGain = hdNum;
            else if (hpMethod === 'avg') hpGain = Math.floor(hdNum / 2) + 1;
            else hpGain = Number(prog[idx].hpGain) || (Math.floor(Math.random() * hdNum) + 1);
          }
          let classLvlCount = 0;
          for (let i = 0; i <= idx; i++) {
            if ((i === idx ? newClass : prog[i].className) === newClass) classLvlCount++;
          }
          const oldSa = Array.isArray(prog[idx].specialAbilities) ? [...prog[idx].specialAbilities] : [];
          const autoData = (typeof RuleEngine !== 'undefined' && RuleEngine.getClassLevelFeatures) ? RuleEngine.getClassLevelFeatures(newClass, classLvlCount) : { features: [] };
          const autoFeatures = autoData.features || [];
          const nextSkillPts = idx === 0 ? Math.max(4, ((def.skills || 2) + intMod + isHuman) * 4) : Math.max(1, (def.skills || 2) + intMod + isHuman);
          const usedStore = (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function');
          if (usedStore) {
            CharStore.dispatch({
              type: 'progression/updateLevelRow',
              payload: {
                mode: 'setClass',
                levelIndex: idx,
                className: newClass,
                hd: `d${hdNum}`,
                hpGain,
                skillPts: nextSkillPts,
                bab: def.bab >= 1.0 ? 1 : 0,
                fort: def.fort === 'good' ? 1 : 0,
                ref: def.ref === 'good' ? 1 : 0,
                will: def.will === 'good' ? 1 : 0,
                specialAbilities: autoFeatures,
                notes: autoFeatures.length ? autoFeatures.join(', ') : `Updated to ${newClass}`
              },
              meta: { label: `Change Level ${idx + 1} to ${newClass}` }
            });
          } else {
            Object.assign(prog[idx], {
              className: newClass,
              hd: `d${hdNum}`,
              hpGain,
              skillPts: nextSkillPts,
              specialAbilities: autoFeatures,
              notes: autoFeatures.length ? autoFeatures.join(', ') : `Updated to ${newClass}`
            });
          }
          if (typeof window.pruneOrphanedLevelAbilitiesAndFeats === 'function') {
            window.pruneOrphanedLevelAbilitiesAndFeats(character, { specialAbilities: oldSa });
          }
          recalculateCharacterClassSummary();
          if (!usedStore) saveStateToStorage(true);
          renderLevelProgression();
          renderAll({ skipRecompute: usedStore });
          return true;
        },
        addFeatToLevel: (levelIdx, featObjOrName, opts = {}) => {
          if (!character) return false;
          const idx = Math.max(0, Number(levelIdx) || 0);
          const row = (character.levelProgression || [])[idx];
          if (!row) return false;
          const rawName = typeof featObjOrName === 'string' ? featObjOrName : (featObjOrName && featObjOrName.name) || '';
          if (!rawName.trim()) return false;
          const targetChoice = String(opts.targetText || '').trim();
          const finalName = targetChoice && !rawName.includes(`(${targetChoice})`) ? `${rawName} (${targetChoice})` : rawName;
          const category = opts.category || (typeof featObjOrName === 'object' && featObjOrName?.category) || 'Regular Feat';
          const isExtra = opts.locked === false;
          let prefix = '';
          if (category === 'Class Bonus Feat') prefix = isExtra ? '⚔️ [Extra Bonus] ' : '⚔️ [Bonus] ';
          else if (category === 'Homebrew') prefix = '🌟 [Homebrew] ';
          else if (category === 'Flaw') prefix = '⚠️ [Flaw] ';
          else if (category === 'Flaw Bonus Feat') prefix = '🎖️ [Flaw Bonus] ';
          else if (category === 'Racial Trait') prefix = isExtra ? '🧬 [Extra Racial] ' : '🧬 [Racial] ';
          else if (category === 'Special Ability') prefix = '✨ ';
          else if (category === 'Warlock Invocation') prefix = isExtra ? '🔮 [Extra Invocation] ' : '🔮 [Invocation] ';
          else if (category === 'Trait') prefix = '🧬 [Trait] ';
          else if (category === 'Skill Trick') prefix = '💪 [Skill Trick] ';
          else prefix = isExtra ? '🎖️ [Extra] ' : '🎖️ ';
          const formatted = `${prefix}${finalName}`;
          const srcObj = typeof featObjOrName === 'object' ? featObjOrName : (getCombinedFeatCatalog(true).find(f => f.name.toLowerCase() === rawName.toLowerCase()) || {});
          const featPayload = category === 'Special Ability' ? null : {
            ...(srcObj.id ? { id: srcObj.id } : {}),
            schemaVersion: 3,
            name: finalName,
            type: (category === 'Flaw' || category === 'Trait' || category === 'Skill Trick') ? category : 'Feat',
            category,
            benefit: srcObj.benefit || srcObj.description || '',
            source: `Level ${row.level} (${row.className})`,
            ...(targetChoice ? { choice: targetChoice, chosenOption: targetChoice } : {}),
            ...(Array.isArray(srcObj.effects) ? { effects: JSON.parse(JSON.stringify(srcObj.effects)) } : {}),
            ...(Array.isArray(srcObj.modes) ? { modes: JSON.parse(JSON.stringify(srcObj.modes)) } : {})
          };
          const saPayload = (category === 'Special Ability' || category === 'Warlock Invocation') ? {
            ...(srcObj.id ? { id: srcObj.id } : {}),
            schemaVersion: 3,
            name: category === 'Warlock Invocation' ? `${finalName} (Invocation)` : finalName,
            category,
            benefit: srcObj.benefit || srcObj.description || '',
            source: `Level ${row.level} (${row.className})`,
            ...(Array.isArray(srcObj.effects) ? { effects: JSON.parse(JSON.stringify(srcObj.effects)) } : {})
          } : null;
          const usedStore = (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function');
          if (usedStore) {
            CharStore.dispatch({
              type: 'progression/addFeat',
              payload: {
                levelIndex: idx,
                category,
                featName: finalName,
                featString: formatted,
                featObj: featPayload,
                specialAbilityObj: saPayload,
                isToughness: Boolean(featPayload && featPayload.id === 'feat-toughness')
              },
              meta: { label: `Add ${category}: ${finalName} (Lv.${row.level})` }
            });
          } else {
            if (category === 'Special Ability') {
              if (!Array.isArray(row.specialAbilities)) row.specialAbilities = [];
              row.specialAbilities.push(formatted);
            } else {
              if (!Array.isArray(row.feats)) row.feats = [];
              row.feats.push(formatted);
            }
          }
          recalculateCharacterClassSummary();
          if (!usedStore) saveStateToStorage(true);
          renderLevelProgression();
          renderAll({ skipRecompute: usedStore });
          return true;
        },
        removeFeatFromLevel: (levelIdx, featName, isAbility = false) => {
          if (!character || !featName) return false;
          const usedStore = (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function');
          if (usedStore) {
            CharStore.dispatch({
              type: 'progression/removeFeat',
              payload: { levelIndex: Number(levelIdx), featName, isAbility: Boolean(isAbility) },
              meta: { label: `Remove ${featName}` }
            });
          }
          recalculateCharacterClassSummary();
          if (!usedStore) saveStateToStorage(true);
          renderLevelProgression();
          renderAll({ skipRecompute: usedStore });
          return true;
        },
        ensureAllSkills: (c) => ensureAllSkills(c || character),
        getCoreSkills: () => (typeof DND35_CORE_SKILLS !== 'undefined' ? DND35_CORE_SKILLS : []),
        getConsolidatedSkillGroups: () => getConsolidatedSkillGroups(),
        calculateTotalSkillPoints: (c) => calculateTotalSkillPoints(c || character),
        calculateSpentSkillPoints: (c, m) => calculateSpentSkillPoints(c || character, m),
        toggleSkillClass: (key) => toggleSkillClass(key),
        adjustSkillRank: (key, delta) => adjustSkillRank(key, delta),
        setSkillRank: (key, targetRanks) => setSkillRank(key, targetRanks),
        autoSyncClassSkills: (toast = true) => autoSyncClassSkills(toast),
        saveSkillConsolidation: (mergeEnabled, groups) => {
          if (!character) return;
          if (!character.settings) character.settings = {};
          character.settings.mergeSkills = Boolean(mergeEnabled);
          if (Array.isArray(groups)) {
            character.settings.consolidatedSkillGroups = JSON.parse(JSON.stringify(groups));
          }
          saveStateToStorage(true);
          renderSkills();
          renderAll();
        },
        getCharacterClericDomains: (c) => (typeof getCharacterClericDomains === 'function' ? getCharacterClericDomains(c || character) : []),
        checkClericDomainEligibility: (name, c) => (typeof checkClericDomainEligibility === 'function' ? checkClericDomainEligibility(name, c || character) : { eligible: true }),
        getDomainSpellsByDomainMap: () => (typeof getDomainSpellsByDomainMap === 'function' ? getDomainSpellsByDomainMap() : {}),
        selectClericDomainForSlot: (levelIdx, slotIdx, domainName) => {
          selectClericDomain(domainName, { levelIdx: Number(levelIdx) || 0, slotIdx: Number(slotIdx) || 0 });
        },
        clearClericDomainSlot: (slotIdx) => clearClericDomainSlot(Number(slotIdx) || 0),
        getCharacterCompanionsList: (c) => getCharacterCompanionsList(c || character),
        isCharacterCompanionEligible: (c) => isCharacterCompanionEligible(c || character),
        getActiveCompanion: (c) => getActiveProgressionCompanion(c || character),
        bindCompanion: (payload) => {
          if (!character || !payload || !payload.baseMonsterId) return false;
          if (window.CharStore && typeof window.CharStore.dispatch === 'function') {
            if (!window.CharStore.getDoc()) window.CharStore._syncExternalCharacterRef(character);
            window.CharStore.dispatch({
              type: 'companion/bind',
              payload,
              meta: { label: `Bind Companion (${payload.name || payload.baseMonsterId})` }
            });
          }
          saveStateToStorage(true);
          renderAll();
          return true;
        },
        dismissCompanion: (compId) => dismissCompanion(compId),
        openLegacyLevelUp: (plan = false) => openLevelUpModal(Boolean(plan), { forceLegacy: true }),
        openLegacyChangeClass: (idx) => openChangeLevelClassModal(idx, { forceLegacy: true }),
        openLegacyQuickFeat: (idx, cat, locked) => openQuickFeatPickerForLevel(idx, cat, locked, { forceLegacy: true }),
        openLegacyDomain: (lvlIdx, slotIdx) => openClericDomainPickerModal(lvlIdx, slotIdx, { forceLegacy: true }),
        openLegacyCompanion: (tab, kind) => openCompanionModal(tab, kind, { forceLegacy: true }),
        openLegacyConsolidation: () => openSkillConsolidationModal({ forceLegacy: true })
      });
    }




