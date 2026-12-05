/**
 * Joyful-Fermi D&D 3.5e — Combat Cockpit, Weapons, Spell Offense Cards, 3-Column Tactical Dashboard & Dice Pool
 */
    // ====================================================
    // 🔮 SPELLCASTING COCKPIT
    // ====================================================
    function _isCalmCombatOwned() {
      return Boolean(typeof window !== 'undefined' && window.Sheet && window.Sheet.regions && window.Sheet.regions.owns('combat'));
    }

    window.currentActiveCombatSpellCategory = 'offense_spell';

    function classifySpellRole(spell) {
      if (!spell) return 'spell_support';
      const name = (spell.name || '').toLowerCase().trim();
      const desc = (spell.desc || spell.benefit || spell.description || spell.notes || '').toLowerCase();
      const school = (spell.school || '').toLowerCase();
      const attackType = (spell.attackType || '').toLowerCase();
      const target = (spell.target || '').toLowerCase();

      // 1. Weapon Buffs (strictly Melee)
      if (attackType === 'weapon_buff' || /(blade of blood|keen edge|holy sword|magic weapon|greater magic weapon|align weapon|shillelagh|flame blade)/i.test(name)) {
        return 'offense_melee';
      }

      // Clean desc of defensive phrases like 'negates magic missile' or 'immune to ...' so they don't false-trigger damage
      const cleanDesc = desc.replace(/negates\s+[^.]+/gi, '').replace(/immune\s+to\s+[^.]+/gi, '').replace(/resistance\s+to\s+[^.]+/gi, '');

      // 2. Offense Spell (Direct Damage / Damage Dice / Touch Attacks with damage)
      const hasDamageDice = !!spell.dice || !!spell.damageDice || /\b\d+d\d+\b.*?(damage|fire|cold|acid|electricity|sonic|force)/i.test(cleanDesc) || /deals?\s+\d+d\d+/i.test(cleanDesc);
      const isDirectDamageSpell = /(magic missile|scorching ray|fireball|lightning bolt|acid arrow|disintegrate|cone of cold|polar ray|flame strike|finger of death|horrid wilting|sound burst|shatter|shocking grasp|chill touch|ray of frost|searing light|produce flame|flaming sphere|ice storm|chain lightning|meteor swarm|sunbeam|sunburst|prismatic spray|implosion)/i.test(name);
      const isTouchAttackDmg = (attackType === 'ranged_touch' || attackType === 'melee_touch') && /damage/i.test(cleanDesc);
      const isHealing = /(cure|heal|vigor|restoration)/i.test(cleanDesc);

      const isDirectDamage = (hasDamageDice || isDirectDamageSpell || isTouchAttackDmg) && !isHealing;

      // 3. Control Spell (Debuffs, Battlefield Control, Crowd Control, Disabling saves, Figments)
      const isControl = /(grease|web|entangle|sleep|hold person|hold monster|slow|glitterdust|blindness|deafness|fog cloud|solid fog|stinking cloud|black tentacles|gust of wind|color spray|hypnotic pattern|confusion|fear|scare|cause fear|ray of enfeeblement|ray of exhaustion|ghoul touch|touch of fatigue|bestow curse|silence|halt undead|deep slumber|hideous laughter|tasha|daze|command|wall of fire|wall of ice|wall of iron|wall of stone|forcecage|ghost sound)/i.test(name) ||
                        /(entangle|paralyz|sleep|slow|blind|deaf|daze|stun|nausea|sickened|prone|frightened|panicked|shaken|curse|enfeebl|distraction|auditory sound|phantom sound)/i.test(cleanDesc);

      // 4. Support Spell (Buffs, Defense, Utility, Healing, Movement, Utility Cantrips)
      const isSupport = /(shield|mage armor|barkskin|protection|resist|endure elements|bull's strength|cat's grace|bear's endurance|fox's cunning|owl's wisdom|eagle's splendor|haste|fly|invisibility|blur|mirror image|displacement|stoneskin|cure|heal|vigor|restoration|remove|cleanse|detect|read magic|light|dancing lights|prestidigitation|mending|teleport|dimension door|expeditious retreat|feather fall|see invisibility|true seeing|heroism|bless|prayer|aid|divine favor|sanctuary|mage hand|open\/close|message|arcane mark)/i.test(name) ||
                        /(armor bonus|shield bonus|enhancement bonus|teleport|speed|heal|cure|hp|temp hp|aura|detect|torch|trick|telekinesis)/i.test(cleanDesc) ||
                        /(personal|ally|you\b|touched creature)/i.test(target);

      if (isDirectDamage) {
        return 'offense_spell';
      }
      if (isControl) {
        return 'spell_control';
      }
      if (isSupport) {
        return 'spell_support';
      }

      // Default fallback for non-damage spells: Utility & Support
      return 'spell_support';
    }

    function getSpellEffectiveCategory(spell) {
      if (!spell) return 'offense_spell';
      const allPins = typeof getAllCombatPins === 'function' ? getAllCombatPins() : [];
      const pinned = allPins.find(p => (p.name || '').toLowerCase().trim() === (spell.name || '').toLowerCase().trim());
      if (pinned && pinned.pinTarget && pinned.pinTarget !== 'auto') {
        return pinned.pinTarget;
      }
      return classifySpellRole(spell);
    }

    window.currentActiveCombatSpellCategory = 'offense_spell';
    window.currentSelectedCombatSpellName = null;
    window.spellReorderModeActive = false;
    window.spellModifiersExpanded = false;
    window.meleeReorderModeActive = false;
    window.rangedReorderModeActive = false;
    let _selectedCombatSpellInstanceId = '';

    function switchCombatSpellCategory(category) {
      if (!['offense_spell', 'spell_control', 'spell_support'].includes(category)) {
        category = 'offense_spell';
      }
      window.currentActiveCombatSpellCategory = category;
      _selectedCombatSpellInstanceId = '';

      // Update Sub-Tab Buttons UI
      const tabs = [
        { id: 'btn-spell-tab-offense_spell', cat: 'offense_spell', activeClass: 'bg-gradient-to-r from-purple-700 to-indigo-600 text-white shadow' },
        { id: 'btn-spell-tab-spell_control', cat: 'spell_control', activeClass: 'bg-gradient-to-r from-amber-700 to-yellow-600 text-white shadow' },
        { id: 'btn-spell-tab-spell_support', cat: 'spell_support', activeClass: 'bg-gradient-to-r from-emerald-700 to-teal-600 text-white shadow' }
      ];

      tabs.forEach(t => {
        const btn = document.getElementById(t.id);
        if (!btn) return;
        if (t.cat === category) {
          btn.className = `h-8 px-1 sm:px-2 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1 cursor-pointer ${t.activeClass}`;
        } else {
          btn.className = 'h-8 px-1 sm:px-2 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1 cursor-pointer text-slate-400 hover:text-white hover:bg-slate-800';
        }
      });

      // Update Category Title Header
      const titleEl = document.getElementById('combat-spell-category-title');
      if (titleEl) {
        if (category === 'offense_spell') {
          titleEl.textContent = 'OFFENSIVE SPELLS';
          titleEl.className = 'uppercase tracking-wider text-purple-300 font-bold';
        } else if (category === 'spell_control') {
          titleEl.textContent = 'CONTROL SPELLS';
          titleEl.className = 'uppercase tracking-wider text-amber-300 font-bold';
        } else {
          titleEl.textContent = 'SUPPORT SPELLS';
          titleEl.className = 'uppercase tracking-wider text-emerald-300 font-bold';
        }
      }

      // Automatically pick first spell in this category if current selected is not in it
      const allSpells = getAllCharacterCombatSpells();
      const categorySpells = allSpells.filter(sp => getSpellEffectiveCategory(sp) === category);
      const curSelected = window.currentSelectedCombatSpellName;
      const curSource = window.currentSelectedCombatSpellSource;
      const isCurInCategory = categorySpells.some(sp => sp.name === curSelected && (!curSource || sp._spellSource === curSource));
      if (!isCurInCategory && categorySpells.length > 0) {
        window.currentSelectedCombatSpellName = categorySpells[0].name;
        window.currentSelectedCombatSpellSource = categorySpells[0]._spellSource;
        _selectedCombatSpellInstanceId = categorySpells[0].instanceId || '';
      }

      populateCombatSpells();
      if (typeof renderSpellSlotsStrip === 'function') renderSpellSlotsStrip();
      renderCombatCategorySpells();
      if (typeof renderSpellTacticalModifiers === 'function') renderSpellTacticalModifiers();
      recalculateCombatSpell();
    }

    // --- 1. DAILY SPELL SLOTS TRACKER & MULTI-SOURCE ENGINE (TIER 1 - MIN 2 ROWS, 6 CELLS & SPONTANEOUS, PREPARED, DIVINE) ---
    window.currentActiveCombatSpellSlotsSourceFilter = 'all';
    window.currentSpellSlotsModalSource = 'spontaneous';

    function getAvailableSpellSlotSources(onlyActive = false) {
      const sc = (typeof character !== 'undefined' && character && character.spellcasting) ? character.spellcasting : {};
      const tob = (typeof character !== 'undefined' && character && character.tomeOfBattle) ? character.tomeOfBattle : {};

      const toSlotsArray = (raw) => {
        if (Array.isArray(raw)) return raw;
        if (raw && typeof raw === 'object') {
          return Object.entries(raw).map(([lvl, val]) => {
            if (val && typeof val === 'object') {
              return {
                level: Number(val.level ?? lvl),
                daily: Number(val.daily ?? val.max ?? 0),
                used: Number(val.used ?? 0),
                dmBonus: Number(val.dmBonus ?? 0)
              };
            }
            return { level: Number(lvl), daily: Number(val) || 0, used: 0 };
          });
        }
        return [];
      };

      const derivedSlotsView = window.CharStore?.getSheet?.()?.spells?.slotsByLevelView || null;
      // 1. Spontaneous (Sorcerer/Bard/Assassin)
      const spontSlots = (Array.isArray(derivedSlotsView?.spontaneousArray) && derivedSlotsView.spontaneousArray.length > 0)
        ? derivedSlotsView.spontaneousArray
        : toSlotsArray(sc.slots);
      // 2. Prepared (Wizard/Wu Jen)
      const prepSlots = (Array.isArray(derivedSlotsView?.preparedArray) && derivedSlotsView.preparedArray.length > 0)
        ? derivedSlotsView.preparedArray
        : toSlotsArray(sc.preparedSlots);
      // 3. Divine (Cleric/Druid/Paladin/Ranger)
      const divSlots = (Array.isArray(derivedSlotsView?.divineArray) && derivedSlotsView.divineArray.length > 0)
        ? derivedSlotsView.divineArray
        : toSlotsArray(sc.divineSlots);
      // 4. Martial (Martial Maneuvers - Warblade/Swordsage/Crusader)
      const martialReadied = Array.isArray(tob.readiedManeuvers) ? tob.readiedManeuvers : [];

      const all = [
        {
          key: 'spontaneous',
          label: 'Spontaneous Spell Slots',
          shortLabel: 'Spont.',
          subText: 'Sorcerer / Spontaneous',
          icon: '⚡',
          themeColor: 'purple',
          borderClass: 'border-purple-800/80 bg-slate-900/90 hover:border-purple-500 text-purple-200',
          depletedClass: 'border-rose-900/60 bg-rose-950/40 hover:border-rose-700 text-rose-300',
          textClass: 'text-purple-300',
          tagClass: 'bg-purple-950/70 border-purple-700/60 text-purple-300',
          slots: spontSlots
        },
        {
          key: 'prepared',
          label: 'Prepared Spell Slots',
          shortLabel: 'Prep.',
          subText: 'Wizard / Prepared',
          icon: '📖',
          themeColor: 'sky',
          borderClass: 'border-sky-800/80 bg-slate-900/90 hover:border-sky-500 text-sky-200',
          depletedClass: 'border-rose-900/60 bg-rose-950/40 hover:border-rose-700 text-rose-300',
          textClass: 'text-sky-300',
          tagClass: 'bg-sky-950/70 border-sky-700/60 text-sky-300',
          slots: prepSlots
        },
        {
          key: 'divine',
          label: 'Divine Spell Slots',
          shortLabel: 'Divine',
          subText: 'Cleric / Divine',
          icon: '🔮',
          themeColor: 'amber',
          borderClass: 'border-amber-800/80 bg-slate-900/90 hover:border-amber-500 text-amber-200',
          depletedClass: 'border-rose-900/60 bg-rose-950/40 hover:border-rose-700 text-rose-300',
          textClass: 'text-amber-300',
          tagClass: 'bg-amber-950/70 border-amber-700/60 text-amber-300',
          slots: divSlots
        },
        {
          key: 'martial',
          label: 'Martial Maneuvers',
          shortLabel: 'Maneuver',
          subText: 'Tome of Battle / Martial',
          icon: '⚔️',
          themeColor: 'rose',
          borderClass: 'border-rose-800/80 bg-slate-900/90 hover:border-rose-500 text-rose-200',
          depletedClass: 'border-rose-900/60 bg-rose-950/40 hover:border-rose-700 text-rose-300',
          textClass: 'text-rose-300',
          tagClass: 'bg-rose-950/70 border-rose-700/60 text-rose-300',
          slots: martialReadied
        }
      ];

      if (onlyActive) {
        const activeOnly = all.filter(s => s.key !== 'martial' && Array.isArray(s.slots) && s.slots.some(sl => (Number(sl.daily) || 0) > 0));
        return activeOnly.length > 0 ? activeOnly : [all[0]];
      }

      return all;
    }

    function getSpellSlotsArrayBySource(sourceKey) {
      if (!character) return [];
      if (!character.spellcasting || typeof character.spellcasting !== 'object') character.spellcasting = {};
      if (sourceKey === 'prepared') {
        if (!Array.isArray(character.spellcasting.preparedSlots)) character.spellcasting.preparedSlots = [];
        return character.spellcasting.preparedSlots;
      }
      if (sourceKey === 'divine') {
        if (!Array.isArray(character.spellcasting.divineSlots)) character.spellcasting.divineSlots = [];
        return character.spellcasting.divineSlots;
      }
      if (!Array.isArray(character.spellcasting.slots)) character.spellcasting.slots = [];
      return character.spellcasting.slots;
    }

    function getDerivedSpellSlotsBySource(sourceKey) {
      const sc = (typeof character !== 'undefined' && character && character.spellcasting) ? character.spellcasting : {};
      const derivedView = window.CharStore?.getSheet?.()?.spells?.slotsByLevelView || null;
      if (sourceKey === 'prepared') {
        if (Array.isArray(derivedView?.preparedArray) && derivedView.preparedArray.length > 0) return derivedView.preparedArray;
        return Array.isArray(sc.preparedSlots) ? sc.preparedSlots : [];
      }
      if (sourceKey === 'divine') {
        if (Array.isArray(derivedView?.divineArray) && derivedView.divineArray.length > 0) return derivedView.divineArray;
        return Array.isArray(sc.divineSlots) ? sc.divineSlots : [];
      }
      if (Array.isArray(derivedView?.spontaneousArray) && derivedView.spontaneousArray.length > 0) return derivedView.spontaneousArray;
      return Array.isArray(sc.slots) ? sc.slots : (Array.isArray(character?.spellSlots) ? character.spellSlots : []);
    }

    function getAllCharacterCombatSpells() {
      const sc = (typeof character !== 'undefined' && character && character.spellcasting) ? character.spellcasting : {};
      const spont = Array.isArray(sc.knownSpells) ? sc.knownSpells : [];
      const prep = Array.isArray(sc.preparedSpells) ? sc.preparedSpells : [];
      const div = Array.isArray(sc.divineSpells) ? sc.divineSpells : [];
      const list = [];
      const seen = new Set();
      const add = (sp, srcKey) => {
        if (!sp) return;
        const name = typeof sp === 'string' ? sp : sp.name;
        if (!name) return;
        const baseLvl = typeof sp === 'object' && sp.level !== undefined ? Number(sp.level) : 0;
        const effSlotLvl = (typeof sp === 'object') ? getCombatSpellEffectiveSlotLevel(sp) : baseLvl;
        const metaSig = (typeof sp === 'object' && Array.isArray(sp.metamagic) && sp.metamagic.length > 0)
          ? sp.metamagic.map(m => `${m?.featId || m?.id || m?.name || ''}:${m?.heightenTo ?? ''}`).join(',')
          : '';
        const key = `${name.toLowerCase().trim()}__${effSlotLvl}__${srcKey}${metaSig ? `__${metaSig}` : ''}`;
        if (seen.has(key)) return;

        // Check: Does this source (Spontaneous, Prepared, Divine) have an active daily spell slot for the effective slot level?
        // If the level is locked (daily <= 0) or no remaining daily spell slots exist (remaining <= 0), hide it on the combat page
        const slotsArr = getDerivedSpellSlotsBySource(srcKey);

        const slot = slotsArr.find(s => Number(s.level) === effSlotLvl);
        const daily = slot ? (Number(slot.daily) || 0) : 0;
        if (daily <= 0) return; // Level locked / no slot at this level for this discipline

        const used = slot ? (Number(slot.used) || 0) : 0;
        const remaining = Math.max(0, daily - used);
        if (remaining <= 0) return; // No remaining daily spell slots

        seen.add(key);
        const master = (typeof masterDb !== 'undefined' && Array.isArray(masterDb))
          ? masterDb.find(m => m && m.name && m.name.toLowerCase().trim() === name.toLowerCase().trim())
          : null;
        const obj = Object.assign({}, master || {}, typeof sp === 'object' ? sp : { name: sp, level: baseLvl });
        obj._spellSource = srcKey;
        list.push(obj);
      };
      spont.forEach(s => add(s, 'spontaneous'));
      if (spont.length === 0 && Array.isArray(character?.spells)) {
        character.spells.forEach(s => add(s, 'spontaneous'));
      }
      prep.forEach(s => add(s, 'prepared'));
      div.forEach(s => add(s, 'divine'));
      return list;
    }

    // Save DC from RuleEngine.deriveSpellsView (single source): the casting discipline's key ability,
    // ruleFlags.spellDcBonus and V3 `spell.dc` feats (Spell Focus). RAW: metamagic does not raise the
    // Save DC; only Heighten Spell does, via the modifier's dcBonus.
    function getCombatSpellSaveDc(spell, armedDcDelta = 0) {
      const lvl = Number(spell?.level) || 0;
      const src = spell?._spellSource || getSpellSlotSource(spell);
      const view = typeof getSpellsView === 'function' ? getSpellsView() : null;
      const listKey = src === 'prepared' ? 'preparedSpells' : (src === 'divine' ? 'divineSpells' : 'knownSpells');
      const nameKey = String(spell?.name || '').toLowerCase().trim();
      const spellArr = view?.spellsByLevelView?.[listKey] || [];
      const enriched = (spell?.instanceId
        ? spellArr.find(s => s && s.instanceId && String(s.instanceId) === String(spell.instanceId))
        : null)
        || spellArr.find(s => s
          && Number(s.level) === lvl
          && String(s.name || '').toLowerCase().trim() === nameKey);
      const extra = Number(armedDcDelta) || 0;
      if (enriched && Number.isFinite(Number(enriched.saveDc))) return Number(enriched.saveDc) + extra;
      const prepDelta = (Array.isArray(spell?.metamagic) && spell.metamagic.length > 0 && typeof RuleEngine !== 'undefined' && typeof RuleEngine.resolveMetamagic === 'function')
        ? (Number(RuleEngine.resolveMetamagic(spell, character)?.saveDcDelta) || 0)
        : 0;
      const base = Number(view?.casterStatsView?.[src]?.baseSaveDc);
      return (Number.isFinite(base) ? base : 10) + lvl + prepDelta + extra;
    }

    function getCombatSpellLevelHeaderDcText(lvl, lvlSpells = [], sources = []) {
      const dcs = [];
      if (Array.isArray(lvlSpells) && lvlSpells.length > 0) {
        lvlSpells.forEach(sp => {
          const val = getCombatSpellSaveDc(sp, 0);
          if (Number.isFinite(val) && !dcs.includes(val)) dcs.push(val);
        });
        if (dcs.length > 0) {
          dcs.sort((a, b) => a - b);
          return `DC ${dcs.join('/')}`;
        }
      }
      const levelNum = Number(lvl) || 0;
      const view = typeof getSpellsView === 'function' ? getSpellsView() : null;
      const discOrder = [];
      if (Array.isArray(sources)) {
        sources.forEach(src => {
          const sk = src?.key;
          if ((sk === 'spontaneous' || sk === 'prepared' || sk === 'divine') && !discOrder.includes(sk)) {
            discOrder.push(sk);
          }
        });
      }
      if (discOrder.length === 0) discOrder.push('spontaneous');
      discOrder.forEach(sk => {
        const base = Number(view?.casterStatsView?.[sk]?.baseSaveDc);
        const val = Number.isFinite(base)
          ? (base + levelNum)
          : (typeof getSpellDc === 'function' ? getSpellDc(levelNum, sk) : (10 + levelNum));
        if (!dcs.includes(val)) dcs.push(val);
      });
      return `DC ${dcs.join('/')}`;
    }

    function getSpellSlotSource(spell) {
      if (!spell) return 'spontaneous';
      if (spell._spellSource) return spell._spellSource;
      const nameClean = (spell.name || '').toLowerCase().trim();
      const sourceClean = (spell.source || '').toLowerCase();
      const tags = (spell.tags || []).map(t => String(t).toLowerCase());

      const isDivine = (character?.spellcasting?.divineSpells || []).some(s => (s.name || '').toLowerCase().trim() === nameClean)
        || tags.includes('divine') || sourceClean.includes('cleric') || sourceClean.includes('druid') || sourceClean.includes('divine');

      const isPrepared = (character?.spellcasting?.preparedSpells || []).some(s => (s.name || '').toLowerCase().trim() === nameClean)
        || tags.includes('prepared') || tags.includes('wizard') || sourceClean.includes('wizard');

      if (isDivine && (character?.spellcasting?.divineSlots || []).some(s => (Number(s.daily) || 0) > 0)) {
        return 'divine';
      }
      if (isPrepared && (character?.spellcasting?.preparedSlots || []).some(s => (Number(s.daily) || 0) > 0)) {
        return 'prepared';
      }
      return 'spontaneous';
    }

    function getCombatSpellEffectiveSlotLevel(sp) {
      if (!sp) return 0;
      if (Array.isArray(sp.metamagic) && sp.metamagic.length > 0 && typeof RuleEngine !== 'undefined' && typeof RuleEngine.resolveMetamagic === 'function') {
        const mm = RuleEngine.resolveMetamagic(sp, character);
        if (mm && Number.isFinite(Number(mm.effectiveSlotLevel))) return Number(mm.effectiveSlotLevel);
      }
      return Number(sp.level) || 0;
    }

    function renderSpellSlotsStrip() {
      const container = document.getElementById('combat-spell-slots-strip');
      if (!container) return;

      const sources = getAvailableSpellSlotSources(true);
      const activeFilter = window.currentActiveCombatSpellLevelFilter ?? 'all';

      // Update indicator in header if present
      const indicatorEl = document.getElementById('combat-spell-level-filter-indicator');
      if (indicatorEl) {
        if (activeFilter === 'all' || activeFilter === null || activeFilter === undefined) {
          indicatorEl.textContent = 'All';
          indicatorEl.className = 'text-[10px] font-mono text-purple-300 font-bold';
        } else {
          indicatorEl.textContent = activeFilter === 0 ? '0 (Cantrip)' : `Level ${activeFilter}`;
          indicatorEl.className = 'text-[10px] font-mono text-amber-300 font-extrabold';
        }
      }

      // Determine max spell level (standard 9 for D&D 3.5e, or higher if epic)
      const allKnown = getAllCharacterCombatSpells();
      const presentLevels = new Set();
      allKnown.forEach(sp => {
        const l = getCombatSpellEffectiveSlotLevel(sp);
        if (!isNaN(l)) presentLevels.add(l);
      });
      sources.forEach(src => {
        (Array.isArray(src.slots) ? src.slots : []).forEach(s => {
          if (Number(s.daily) > 0) {
            presentLevels.add(Number(s.level));
          }
        });
      });

      const maxLevel = Math.max(9, ...presentLevels);
      const displayLevels = [];
      for (let lvl = 0; lvl <= maxLevel; lvl++) {
        displayLevels.push(lvl);
      }

      // 1. "All" button
      const isAllActive = activeFilter === 'all' || activeFilter === null || activeFilter === undefined;
      const allBtnClass = isAllActive
        ? 'bg-gradient-to-r from-purple-700 to-indigo-600 text-white font-black border border-purple-400 shadow-md ring-1 ring-purple-300'
        : 'bg-slate-900/90 text-slate-300 hover:text-white hover:bg-slate-800 border border-slate-700/80';

      // 2. Numbered Level buttons (0, 1, 2, 3...)
      const buttonsHtml = displayLevels.map(lvl => {
        const isActive = !isAllActive && Number(activeFilter) === lvl;

        // Calculate slot availability at this level across all sources
        let totalDaily = 0;
        let totalUsed = 0;
        sources.forEach(src => {
          const sList = Array.isArray(src.slots) ? src.slots : [];
          const s = sList.find(item => Number(item.level) === lvl);
          if (s) {
            totalDaily += Number(s.daily) || 0;
            totalUsed += Number(s.used) || 0;
          }
        });

        const remaining = Math.max(0, totalDaily - totalUsed);
        const isDepleted = totalDaily > 0 && remaining <= 0;
        const lvlLabel = lvl === 10 ? '10' : (lvl >= 11 ? '+10' : String(lvl));
        const fullLvlTitle = lvl === 0 ? 'Level 0 (Cantrips)' : `Level ${lvl} Spells`;

        let btnClass = '';
        let titleTip = '';

        if (isActive) {
          btnClass = 'bg-gradient-to-r from-purple-700 to-indigo-600 text-white font-black border border-purple-400 shadow-md ring-2 ring-purple-400/40 scale-[1.02]';
          titleTip = `${fullLvlTitle} (Active Filter • Click to clear)`;
        } else if (isDepleted) {
          btnClass = 'bg-rose-950/40 text-rose-300/80 hover:bg-rose-900/50 border border-rose-900/60 opacity-60';
          titleTip = `${fullLvlTitle}: 0/${totalDaily} (Slots expended)`;
        } else if (totalDaily > 0) {
          btnClass = 'bg-slate-900/90 text-slate-200 hover:text-white hover:bg-slate-800 border border-purple-900/50 hover:border-purple-600/80';
          titleTip = `${fullLvlTitle}: ${remaining}/${totalDaily} Slots Remaining`;
        } else {
          btnClass = 'bg-slate-900/40 text-slate-500 hover:text-slate-300 hover:bg-slate-800/60 border border-slate-800/80';
          titleTip = `${fullLvlTitle} (No Slots)`;
        }

        return `
          <button type="button" data-action="combat:set-spell-level-filter" data-level="${lvl}" class="w-full h-8 rounded-lg text-xs font-mono font-bold transition cursor-pointer select-none flex items-center justify-center ${btnClass}" title="${titleTip}">
            ${lvlLabel}
          </button>
        `;
      }).join('');

      const numCols = Math.ceil(displayLevels.length / 2);

      container.className = 'flex flex-col sm:flex-row gap-1.5 w-full items-stretch';
      container.innerHTML = `
        <button type="button" data-action="combat:set-spell-level-filter" data-level="all" class="w-full sm:w-16 h-8 sm:h-auto py-1 sm:py-0 px-2 rounded-lg text-xs font-bold transition cursor-pointer select-none flex items-center justify-center shrink-0 ${allBtnClass}" title="Show All Spell Levels">
          All
        </button>
        <div class="grid gap-1.5 flex-1 w-full" style="grid-template-columns: repeat(${numCols}, minmax(0, 1fr));">
          ${buttonsHtml}
        </div>
      `;
    }

    function setCombatSpellLevelFilter(lvl) {
      if (lvl === 'all' || window.currentActiveCombatSpellLevelFilter === lvl) {
        window.currentActiveCombatSpellLevelFilter = 'all';
      } else {
        window.currentActiveCombatSpellLevelFilter = Number(lvl);
      }
      renderSpellSlotsStrip();
      renderCombatCategorySpells();
    }

    // Modal: Spell Slots Manager
    function openSpellSlotsModal(focusLvl, sourceKey) {
      if (sourceKey) window.currentSpellSlotsModalSource = sourceKey;
      const isCalmShell = Boolean(
        window.Sheet?.shell &&
        (typeof window.Sheet.shell.isCalmLayout === 'function' ? window.Sheet.shell.isCalmLayout() : window.Sheet.shell.isCalm?.())
      );
      if (isCalmShell && window.CalmModals && typeof window.CalmModals.openSpellSlotsModal === 'function') {
        window.CalmModals.openSpellSlotsModal(focusLvl, window.currentSpellSlotsModalSource);
        return;
      }
      renderSpellSlotsModalRows();
      const modal = document.getElementById('modal-spell-slots-manager');
      if (modal) {
        modal.classList.remove('hidden');
        if (focusLvl !== undefined) {
          setTimeout(() => {
            const row = document.getElementById(`modal-slot-row-${focusLvl}`);
            if (row) {
              row.scrollIntoView({ behavior: 'smooth', block: 'center' });
              row.classList.add('ring-2', 'ring-purple-400');
              setTimeout(() => row.classList.remove('ring-2', 'ring-purple-400'), 1500);
            }
          }, 60);
        }
      }
    }

    function closeSpellSlotsModal() {
      const modal = document.getElementById('modal-spell-slots-manager');
      if (modal) modal.classList.add('hidden');
    }

    function switchModalSlotSource(sourceKey) {
      window.currentSpellSlotsModalSource = sourceKey;
      renderSpellSlotsModalRows();
    }

    function renderSpellSlotsModalRows() {
      if (window.CalmModals && typeof window.CalmModals.refreshSpellSlotsModal === 'function') {
        window.CalmModals.refreshSpellSlotsModal();
      }
      const container = document.getElementById('modal-spell-slots-rows');
      if (!container) return;

      const sources = getAvailableSpellSlotSources();
      let activeSourceKey = window.currentSpellSlotsModalSource || 'spontaneous';
      let activeSource = sources.find(s => s.key === activeSourceKey) || sources[0];
      window.currentSpellSlotsModalSource = activeSource.key;

      // Render Modal Source Tabs if multiple sources exist
      const tabsContainer = document.getElementById('modal-spell-slots-source-tabs');
      if (tabsContainer) {
        if (sources.length > 1) {
          tabsContainer.innerHTML = sources.map(s => {
            const isAct = s.key === activeSource.key;
            return `
              <button type="button" data-action="combat:switch-modal-slot-source" data-source-key="${s.key}" class="text-[10px] font-bold px-2 py-1 rounded-lg transition cursor-pointer flex items-center gap-1.5 ${isAct ? `${s.tagClass} border shadow-sm` : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'}">
                <span>${s.icon}</span>
                <span>${s.shortLabel}</span>
              </button>
            `;
          }).join('');
          tabsContainer.classList.remove('hidden');
        } else {
          tabsContainer.innerHTML = '';
          tabsContainer.classList.add('hidden');
        }
      }

      // Special Dedicated View for Tome of Battle Martial Maneuvers
      if (activeSource.key === 'martial') {
        const initInfo = getInitiatorInfo();
        const readied = character?.tomeOfBattle?.readiedManeuvers || [];
        const maneuvers = character?.tomeOfBattle?.maneuversKnown || [];
        const stances = character?.tomeOfBattle?.stancesKnown || [];

        const readiedCount = readied.length;
        const maxReadied = initInfo.maxReadied || 3;

        container.innerHTML = `
          <div class="space-y-3">
            <!-- Initiator Summary Card -->
            <div class="bg-slate-900/90 border border-rose-900/60 rounded-xl p-3 shadow-sm space-y-1.5">
              <div class="flex items-center justify-between">
                <span class="text-xs font-black text-rose-300 flex items-center gap-1.5">
                  <span>⚔️</span>
                  <span>${initInfo.adeptClass || 'Martial Adept'} (IL: ${initInfo.il})</span>
                </span>
                <span class="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-rose-950 text-rose-300 border border-rose-800">
                  Max Maneuver: Level ${initInfo.maxManeuverLvl}
                </span>
              </div>
              <p class="text-[11px] text-slate-400">
                Tome of Battle RAW: Maneuvers are readied into your active deck and recovered in combat via a Swift/Full-Round Action.
              </p>
            </div>

            <!-- Capacity & DM Bonus Controls -->
            <div class="bg-slate-900/80 border border-slate-800 rounded-xl p-3 space-y-2.5">
              <div class="text-[11px] font-bold text-white uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-800 pb-1.5">
                <span>⚙️</span>
                <span>Deck Capacities &amp; DM Bonuses</span>
              </div>

              <!-- Readied Maneuvers Quota -->
              <div class="flex items-center justify-between">
                <div class="flex flex-col">
                  <span class="text-xs font-bold text-white">Readied Maneuver Capacity</span>
                  <span class="text-[10px] font-mono text-slate-400">
                    Base: ${initInfo.baseReadied || 3}${initInfo.dmReadiedBonus ? ` <span class="text-amber-400 font-semibold">(+${initInfo.dmReadiedBonus} DM)</span>` : ''}
                  </span>
                </div>
                <div class="flex items-center gap-2">
                  <div class="flex items-center gap-0.5">
                    <button type="button" data-action="combat:modify-martial-readied-quota" data-delta="-1" class="w-6 h-6 rounded bg-slate-800 hover:bg-rose-950 text-slate-300 hover:text-rose-300 font-bold flex items-center justify-center border border-slate-700 text-xs cursor-pointer" title="Decrease Capacity by -1">-</button>
                    <span class="w-8 text-center font-mono font-bold text-xs text-rose-300">${maxReadied}</span>
                    <button type="button" data-action="combat:modify-martial-readied-quota" data-delta="1" class="w-6 h-6 rounded bg-slate-800 hover:bg-emerald-950 text-slate-300 hover:text-emerald-300 font-bold flex items-center justify-center border border-slate-700 text-xs cursor-pointer" title="DM Bonus: Increase Capacity by +1">+</button>
                  </div>
                </div>
              </div>

              <!-- Known Maneuvers Quota -->
              <div class="flex items-center justify-between pt-1.5 border-t border-slate-800/60">
                <div class="flex flex-col">
                  <span class="text-xs font-bold text-slate-300">Maneuvers Known Quota</span>
                  <span class="text-[10px] font-mono text-slate-400">
                    Current: ${maneuvers.length} / ${initInfo.maxKnownManeuvers}${initInfo.dmKnownBonus ? ` <span class="text-amber-400 font-semibold">(+${initInfo.dmKnownBonus} DM)</span>` : ''}
                  </span>
                </div>
                <div class="flex items-center gap-0.5">
                  <button type="button" data-action="combat:modify-martial-known-quota" data-type="maneuver" data-delta="-1" class="w-6 h-6 rounded bg-slate-800 hover:bg-rose-950 text-slate-300 hover:text-rose-300 font-bold flex items-center justify-center border border-slate-700 text-xs cursor-pointer" title="Decrease Quota by -1">-</button>
                  <span class="w-8 text-center font-mono font-bold text-xs text-slate-200">${initInfo.maxKnownManeuvers}</span>
                  <button type="button" data-action="combat:modify-martial-known-quota" data-type="maneuver" data-delta="1" class="w-6 h-6 rounded bg-slate-800 hover:bg-emerald-950 text-slate-300 hover:text-emerald-300 font-bold flex items-center justify-center border border-slate-700 text-xs cursor-pointer" title="DM Bonus: Increase Quota by +1">+</button>
                </div>
              </div>

              <!-- Known Stances Quota -->
              <div class="flex items-center justify-between pt-1.5 border-t border-slate-800/60">
                <div class="flex flex-col">
                  <span class="text-xs font-bold text-slate-300">Stances Known Quota</span>
                  <span class="text-[10px] font-mono text-slate-400">
                    Current: ${stances.length} / ${initInfo.maxKnownStances}${initInfo.dmStanceBonus ? ` <span class="text-amber-400 font-semibold">(+${initInfo.dmStanceBonus} DM)</span>` : ''}
                  </span>
                </div>
                <div class="flex items-center gap-0.5">
                  <button type="button" data-action="combat:modify-martial-known-quota" data-type="stance" data-delta="-1" class="w-6 h-6 rounded bg-slate-800 hover:bg-rose-950 text-slate-300 hover:text-rose-300 font-bold flex items-center justify-center border border-slate-700 text-xs cursor-pointer" title="Decrease Quota by -1">-</button>
                  <span class="w-8 text-center font-mono font-bold text-xs text-teal-300">${initInfo.maxKnownStances}</span>
                  <button type="button" data-action="combat:modify-martial-known-quota" data-type="stance" data-delta="1" class="w-6 h-6 rounded bg-slate-800 hover:bg-emerald-950 text-slate-300 hover:text-emerald-300 font-bold flex items-center justify-center border border-slate-700 text-xs cursor-pointer" title="DM Bonus: Increase Quota by +1">+</button>
                </div>
              </div>
            </div>

            <!-- Quick Deck Readying Checklist -->
            <div class="bg-slate-900/80 border border-slate-800 rounded-xl p-3 space-y-2">
              <div class="flex items-center justify-between border-b border-slate-800 pb-1.5">
                <span class="text-[11px] font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
                  <span>⚡</span>
                  <span>Readied Maneuver Deck (${readiedCount} / ${maxReadied})</span>
                </span>
                <button type="button" data-action="combat:recover-all-maneuvers-modal" class="text-[10px] px-2 py-0.5 rounded bg-emerald-950 hover:bg-emerald-900 text-emerald-300 border border-emerald-700 font-bold transition cursor-pointer flex items-center gap-1" title="Recover all expended maneuvers">
                  <span>🔄</span>
                  <span>Recover All</span>
                </button>
              </div>

              ${maneuvers.length === 0 ? `
                <div class="py-4 text-center text-slate-500 text-xs italic">
                  No maneuvers known yet. You can add maneuvers from the Maneuvers tab.
                </div>
              ` : `
                <div class="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                  ${maneuvers.map(m => {
                    const isReadied = readied.some(rm => (rm.name || '').toLowerCase().trim() === (m.name || '').toLowerCase().trim());
                    const readiedObj = readied.find(rm => (rm.name || '').toLowerCase().trim() === (m.name || '').toLowerCase().trim());
                    const isExpended = readiedObj ? readiedObj.expended : false;
                    const actionLabel = typeof formatActionShort === 'function' ? formatActionShort(m.action) : (m.action || 'Standard');
                    return `
                      <div class="flex items-center justify-between p-2 rounded-lg bg-slate-950/60 border ${isReadied ? (isExpended ? 'border-rose-900/60 bg-rose-950/20' : 'border-rose-700/80 bg-rose-950/40') : 'border-slate-800/80'} transition">
                        <div class="flex items-center gap-2 min-w-0">
                          <span class="badge bg-rose-950 text-rose-300 border border-rose-800 text-[10px] font-bold font-mono px-1.5 py-0.5 shrink-0">${m.discipline || 'Iron Heart'} ${m.level || 1}</span>
                          <div class="flex flex-col min-w-0">
                            <span class="text-xs font-bold ${isExpended ? 'line-through text-slate-400' : 'text-white'} truncate">${UI.escapeHtml(m.name)}</span>
                            <span class="text-[10px] text-slate-400 font-mono">${actionLabel}</span>
                          </div>
                        </div>
                        <div class="flex items-center gap-1.5 shrink-0">
                          ${isReadied && isExpended ? `
                            <span class="text-[10px] font-mono text-rose-400 font-bold px-1.5 py-0.5 rounded bg-rose-950 border border-rose-800">Expended</span>
                          ` : ''}
                          ${isReadied ? `
                            <button type="button" data-action="combat:toggle-maneuver-readied-modal" data-name="${escape(m.name)}" class="px-2 py-1 rounded-lg bg-emerald-950 hover:bg-rose-950 text-emerald-300 hover:text-rose-300 border border-emerald-700 hover:border-rose-700 text-[10px] font-bold cursor-pointer transition">
                              ✓ Readied
                            </button>
                          ` : `
                            <button type="button" data-action="combat:toggle-maneuver-readied-modal" data-name="${escape(m.name)}" ${readiedCount >= maxReadied ? 'disabled' : ''} class="px-2 py-1 rounded-lg bg-slate-800 hover:bg-rose-900 disabled:opacity-40 text-slate-300 hover:text-white border border-slate-700 hover:border-rose-600 text-[10px] font-bold cursor-pointer transition">
                              + Ready
                            </button>
                          `}
                        </div>
                      </div>
                    `;
                  }).join('')}
                </div>
              `}
            </div>
          </div>
        `;
        return;
      }

      const slots = activeSource.slots;
      const rowsHtml = [];

      for (let lvl = 0; lvl <= 11; lvl++) {
        const s = slots.find(item => Number(item.level) === lvl);
        const daily = s ? (Number(s.daily) || 0) : 0;
        const used = s ? (Number(s.used) || 0) : 0;
        const remaining = Math.max(0, daily - used);
        const isUnlocked = daily > 0;
        const dmBonus = s ? (Number(s.dmBonus) || 0) : 0;

        let lvlHeader = `Level ${lvl} Spells`;
        if (lvl === 0) lvlHeader = `Level 0 (Cantrips)`;
        else if (lvl === 10) lvlHeader = `Level 10 (Epic / Metamagic)`;
        else if (lvl === 11) lvlHeader = `Epic (10+) Spell Slot`;

        let lvlSub = `${activeSource.shortLabel} Spell Pool`;
        if (dmBonus > 0) {
          lvlSub += ` • <span class="text-amber-400 font-bold">+${dmBonus} DM Slot</span>`;
        }

        if (isUnlocked) {
          const placeholderSpacer = dmBonus > 0 ? `<span class="w-7 h-7 shrink-0 inline-block"></span>` : '';
          let secondRowHtml = '';
          if (activeSource.key === 'spontaneous') {
            const curKnown = (character.spellcasting?.knownSpells || []).filter(sp => Number(sp.level) === lvl).length;
            const quota = s.known !== undefined ? s.known : getSpellsKnownQuota(lvl);
            secondRowHtml = `
              <div class="flex items-center gap-1.5 shrink-0">
                <span class="text-[10px] text-purple-300 font-mono w-12 text-right shrink-0">Known:</span>
                <button type="button" data-action="combat:modify-spells-known-quota" data-level="${lvl}" data-delta="-1" class="w-7 h-7 rounded-lg bg-slate-800 hover:bg-rose-950 text-slate-300 hover:text-rose-300 font-bold flex items-center justify-center border border-slate-700 cursor-pointer text-xs transition" title="Decrease Spells Known Quota by -1">-1</button>
                <span class="text-xs font-mono font-black text-purple-300 w-14 text-center">${curKnown} / ${quota}</span>
                <button type="button" data-action="combat:modify-spells-known-quota" data-level="${lvl}" data-delta="1" class="w-7 h-7 rounded-lg bg-purple-950 hover:bg-purple-800 text-purple-200 font-bold flex items-center justify-center border border-purple-700 cursor-pointer text-xs transition" title="DM Bonus: Increase Spells Known Quota by +1">+1</button>
                ${placeholderSpacer}
              </div>
            `;
          } else if (activeSource.key === 'prepared') {
            const curPrep = (character.spellcasting?.preparedSpells || []).filter(sp => Number(sp.level) === lvl).length;
            secondRowHtml = `
              <div class="flex items-center gap-1.5 shrink-0">
                <span class="text-[10px] text-sky-300 font-mono w-12 text-right shrink-0">Prep:</span>
                <button type="button" data-action="combat:unprepare-spell-level" data-level="${lvl}" class="w-7 h-7 rounded-lg bg-slate-800 hover:bg-rose-950 text-slate-300 hover:text-rose-300 font-bold flex items-center justify-center border border-slate-700 cursor-pointer text-xs transition" title="Unprepare Last Spell">-1</button>
                <span class="text-xs font-mono font-black text-sky-300 w-14 text-center">${curPrep} / ${daily}</span>
                <button type="button" data-action="combat:open-prepared-picker-level" data-level="${lvl}" class="w-7 h-7 rounded-lg bg-sky-950 hover:bg-sky-800 text-sky-200 font-bold flex items-center justify-center border border-sky-700 cursor-pointer text-xs transition" title="Prepare Spell">+1</button>
                ${placeholderSpacer}
              </div>
            `;
          } else if (activeSource.key === 'divine') {
            const curDiv = (character.spellcasting?.divineSpells || []).filter(sp => Number(sp.level) === lvl).length;
            secondRowHtml = `
              <div class="flex items-center gap-1.5 shrink-0">
                <span class="text-[10px] text-amber-300 font-mono w-12 text-right shrink-0">Prayer:</span>
                <button type="button" data-action="combat:unprepare-divine-level" data-level="${lvl}" class="w-7 h-7 rounded-lg bg-slate-800 hover:bg-rose-950 text-slate-300 hover:text-rose-300 font-bold flex items-center justify-center border border-slate-700 cursor-pointer text-xs transition" title="Unprepare Last Divine Spell">-1</button>
                <span class="text-xs font-mono font-black text-amber-300 w-14 text-center">${curDiv} / ${daily}</span>
                <button type="button" data-action="combat:open-divine-picker-level" data-level="${lvl}" class="w-7 h-7 rounded-lg bg-amber-950 hover:bg-amber-800 text-amber-200 font-bold flex items-center justify-center border border-amber-700 cursor-pointer text-xs transition" title="Prepare Divine Spell">+1</button>
                ${placeholderSpacer}
              </div>
            `;
          }

          rowsHtml.push(`
            <div id="modal-slot-row-${lvl}" class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-900/90 border border-slate-800 rounded-xl px-3 py-2 shadow-sm transition">
              <div class="flex flex-col min-w-0 w-full sm:w-auto pr-0 sm:pr-2">
                <span class="text-xs font-bold text-white leading-tight">${lvlHeader}</span>
                <span class="text-[10px] text-slate-400 font-mono mt-0.5 leading-tight">${lvlSub}</span>
              </div>
              <div class="flex flex-col gap-1 items-end w-full sm:w-auto shrink-0 pt-1 sm:pt-0 border-t border-slate-800/40 sm:border-0">
                <!-- 1. Slot Expenditure Row -->
                <div class="flex items-center gap-1.5 shrink-0">
                  <span class="text-[10px] text-slate-400 font-mono w-12 text-right shrink-0">Slots:</span>
                  <button type="button" data-action="combat:modify-spell-slot-used" data-level="${lvl}" data-delta="1" data-source-key="${activeSource.key}" class="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 text-rose-300 font-bold flex items-center justify-center border border-slate-700 cursor-pointer text-xs transition" title="Spend 1 Slot">-1</button>
                  <span class="text-xs font-mono font-black ${remaining > 0 ? 'text-emerald-400' : 'text-rose-400'} w-14 text-center">${remaining} / ${daily}</span>
                  <button type="button" data-action="combat:modify-spell-slot-used" data-level="${lvl}" data-delta="-1" data-source-key="${activeSource.key}" class="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-300 font-bold flex items-center justify-center border border-slate-700 cursor-pointer text-xs transition" title="Restore 1 Slot (+1 DM Slot if full)">+1</button>
                  ${dmBonus > 0 ? `
                    <button type="button" data-action="combat:revoke-spell-slot-level" data-level="${lvl}" data-source-key="${activeSource.key}" class="w-7 h-7 rounded-lg bg-slate-800 hover:bg-rose-950 text-slate-400 hover:text-rose-300 border border-slate-700 text-xs font-bold cursor-pointer transition flex items-center justify-center shrink-0" title="Remove / Lock DM Slot Level">
                      🗑️
                    </button>
                  ` : ''}
                </div>
                <!-- 2. Known / Prepared / Selected Second Row -->
                ${secondRowHtml}
              </div>
            </div>
          `);
        } else {
          rowsHtml.push(`
            <div id="modal-slot-row-${lvl}" class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-950/60 border border-slate-800/70 rounded-xl px-3 py-2 opacity-70 transition">
              <div class="flex flex-col min-w-0 w-full sm:w-auto pr-0 sm:pr-2">
                <span class="text-xs font-bold text-slate-400 leading-tight">${lvlHeader}</span>
                <span class="text-[10px] text-slate-500 font-mono mt-0.5 leading-tight">0 / 0 (Locked / None)</span>
              </div>
              <div class="flex justify-end w-full sm:w-auto shrink-0 pt-0.5 sm:pt-0">
                <button type="button" data-action="combat:modify-spell-slot-daily" data-level="${lvl}" data-delta="1" data-source-key="${activeSource.key}" class="px-2.5 py-1 rounded-lg bg-purple-950 hover:bg-purple-900 text-purple-300 hover:text-white border border-purple-700/70 text-[10px] font-bold cursor-pointer transition flex items-center gap-1" title="DM Bonus: Unlock 1 Slot for This Level">
                  <span>+</span>
                  <span>Unlock DM Slot</span>
                </button>
              </div>
            </div>
          `);
        }
      }

      container.innerHTML = rowsHtml.join('');
    }

    function modifySpellSlotDaily(lvl, delta, sourceKey) {
      if (!character) return;
      const key = sourceKey || window.currentCompactSlotsSource || window.currentSpellSlotsModalSource || 'spontaneous';
      const slots = getSpellSlotsArrayBySource(key);

      let s = slots.find(item => Number(item.level) === Number(lvl));
      if (!s) {
        if (delta > 0) {
          s = { level: Number(lvl), daily: delta, used: 0, dmBonus: delta, known: delta };
          if (key === 'spontaneous') {
            s.knownBonus = delta;
          }
          slots.push(s);
          slots.sort((a, b) => Number(a.level) - Number(b.level));
        } else {
          return;
        }
      } else {
        s.dmBonus = Math.max(0, (Number(s.dmBonus) || 0) + delta);
        s.daily = Math.max(0, (Number(s.daily) || 0) + delta);
        if (key === 'spontaneous') {
          s.knownBonus = Math.max(0, (Number(s.knownBonus) || 0) + delta);
          s.known = Math.max(0, (Number(s.known) || 0) + delta);
        } else {
          s.known = s.daily;
        }
        if (s.used > s.daily) s.used = s.daily;

        // If daily capacity drops to 0, completely delete the slot entry so it relocks cleanly
        if (s.daily <= 0) {
          const sIdx = slots.indexOf(s);
          if (sIdx >= 0) slots.splice(sIdx, 1);
          s = null;
        }
      }

      saveStateToStorage(false);
      renderSpellSlotsStrip();
      renderSpellSlotsModalRows();
      renderCombatCategorySpells();
      recalculateCombatSpell();
      if (typeof renderSpellSlots === 'function') renderSpellSlots();
      if (typeof renderPreparedSpells === 'function') renderPreparedSpells();
      if (typeof renderDivineSpells === 'function') renderDivineSpells();
      if (typeof renderAll === 'function') renderAll();

      showDiceTopToast({
        icon: '✨',
        title: s && s.daily > 0 ? 'Daily Slot Updated' : 'DM Slot Removed',
        breakdown: s && s.daily > 0 
          ? `Level ${lvl} slot capacity adjusted by ${delta > 0 ? '+' + delta : delta} (DM Bonus).`
          : `Level ${lvl} DM slot removed and locked.`,
        total: s && s.daily > 0 ? `${s.daily} Slots` : 'Locked'
      });
    }

    function revokeSpellSlotLevel(lvl, sourceKey) {
      if (!character) return;
      const key = sourceKey || window.currentCompactSlotsSource || window.currentSpellSlotsModalSource || 'spontaneous';
      const slots = getSpellSlotsArrayBySource(key);
      const sIdx = slots.findIndex(item => Number(item.level) === Number(lvl));
      if (sIdx >= 0) {
        slots.splice(sIdx, 1);
        saveStateToStorage(false);
        renderSpellSlotsStrip();
        renderSpellSlotsModalRows();
        renderCombatCategorySpells();
        recalculateCombatSpell();
        if (typeof renderSpellSlots === 'function') renderSpellSlots();
        if (typeof renderPreparedSpells === 'function') renderPreparedSpells();
        if (typeof renderDivineSpells === 'function') renderDivineSpells();
        if (typeof renderAll === 'function') renderAll();
        showDiceTopToast({
          icon: '🗑️',
          title: 'DM Slot Removed',
          breakdown: `Level ${lvl} ${key === 'prepared' ? 'prepared' : (key === 'divine' ? 'divine' : 'spontaneous')} spell slot removed and locked.`,
          total: 'Locked'
        });
      }
    }

    function modifySpellsKnownQuota(lvl, delta) {
      if (!character) return;
      if (!character.spellcasting) character.spellcasting = {};
      if (!Array.isArray(character.spellcasting.slots)) character.spellcasting.slots = [];
      const slots = character.spellcasting.slots;

      let s = slots.find(item => Number(item.level) === Number(lvl));
      if (!s) {
        s = { level: Number(lvl), daily: 0, used: 0, known: Math.max(0, delta), knownBonus: delta };
        slots.push(s);
        slots.sort((a, b) => Number(a.level) - Number(b.level));
      } else {
        s.knownBonus = (Number(s.knownBonus) || 0) + delta;
        const curKnown = s.known !== undefined ? s.known : getSpellsKnownQuota(lvl);
        s.known = Math.max(0, curKnown + delta);
      }

      saveStateToStorage(false);
      renderAll();
      showDiceTopToast({
        icon: '✨',
        title: 'Spells Known Quota',
        breakdown: `Level ${lvl} spells known quota adjusted by ${delta > 0 ? '+' + delta : delta} (DM Bonus).`,
        total: `${s.known} Quota`
      });
    }

    function modifyMartialReadiedQuota(delta) {
      if (!character) return;
      if (!character.tomeOfBattle) character.tomeOfBattle = {};
      const curBonus = Number(character.tomeOfBattle.dmReadiedBonus) || 0;
      character.tomeOfBattle.dmReadiedBonus = curBonus + delta;
      saveStateToStorage(false);
      renderManeuvers();
      renderSpellSlotsModalRows();
      if (typeof showDiceTopToast === 'function') {
        const info = getInitiatorInfo();
        showDiceTopToast({
          icon: '⚔️',
          title: 'Readied Maneuver Quota',
          breakdown: `Readied maneuver capacity adjusted by ${delta > 0 ? '+' + delta : delta} (DM Bonus).`,
          total: `${info.maxReadied} Readied Deck`
        });
      }
    }

    function modifyMartialKnownQuota(type, delta) {
      if (!character) return;
      if (!character.tomeOfBattle) character.tomeOfBattle = {};
      if (type === 'stance') {
        const curBonus = Number(character.tomeOfBattle.dmStanceBonus) || 0;
        character.tomeOfBattle.dmStanceBonus = curBonus + delta;
      } else {
        const curBonus = Number(character.tomeOfBattle.dmKnownBonus) || 0;
        character.tomeOfBattle.dmKnownBonus = curBonus + delta;
      }
      saveStateToStorage(false);
      renderManeuvers();
      renderSpellSlotsModalRows();
      if (typeof showDiceTopToast === 'function') {
        const info = getInitiatorInfo();
        showDiceTopToast({
          icon: '🥋',
          title: type === 'stance' ? 'Stances Known Quota' : 'Maneuvers Known Quota',
          breakdown: `${type === 'stance' ? 'Stances' : 'Maneuvers'} known quota adjusted by ${delta > 0 ? '+' + delta : delta} (DM Bonus).`,
          total: type === 'stance' ? `${info.maxKnownStances} Stances` : `${info.maxKnownManeuvers} Maneuvers`
        });
      }
    }

    function toggleManeuverReadiedInModal(escapedName) {
      toggleManeuverReadied(escapedName);
      renderSpellSlotsModalRows();
    }

    function modifySpellSlotUsed(lvl, delta, sourceKey) {
      if (!character) return;
      const key = sourceKey || window.currentSpellSlotsModalSource || 'spontaneous';
      const slots = getSpellSlotsArrayBySource(key);

      let s = slots.find(item => Number(item.level) === Number(lvl));
      if (!s) return;

      const daily = Number(s.daily) || 0;
      let used = Number(s.used) || 0;

      // If user clicks +1 (delta = -1) when all slots are full, increase daily capacity by +1 (DM Slot Bonusu)
      if (delta < 0 && used <= 0) {
        modifySpellSlotDaily(lvl, 1, key);
        return;
      }

      used = Math.max(0, Math.min(daily, used + delta));
      s.used = used;

      saveStateToStorage(false);
      renderSpellSlotsStrip();
      renderSpellSlotsModalRows();
      renderCombatCategorySpells();
      recalculateCombatSpell();
      if (typeof renderSpellSlots === 'function') renderSpellSlots();
      if (key === 'prepared' && typeof renderPreparedSpells === 'function') renderPreparedSpells();
      if (key === 'divine' && typeof renderDivineSpells === 'function') renderDivineSpells();
    }

    function unprepareSpellForLevel(lvl) {
      if (!character?.spellcasting?.preparedSpells) return;
      const list = character.spellcasting.preparedSpells;
      for (let i = list.length - 1; i >= 0; i--) {
        if (Number(list[i].level) === Number(lvl)) {
          deletePreparedSpell(i);
          return;
        }
      }
    }

    function unprepareDivineSpellForLevel(lvl) {
      if (!character?.spellcasting?.divineSpells) return;
      const list = character.spellcasting.divineSpells;
      for (let i = list.length - 1; i >= 0; i--) {
        if (Number(list[i].level) === Number(lvl)) {
          deleteDivineSpell(i);
          return;
        }
      }
    }

    function replenishAllSpellSlots() {
      (character?.spellcasting?.slots || []).forEach(s => s.used = 0);
      (character?.spellcasting?.preparedSlots || []).forEach(s => s.used = 0);
      (character?.spellcasting?.divineSlots || []).forEach(s => {
        s.used = 0;
        s.domainUsed = 0;
      });
      if (character?.spellcasting) {
        character.spellcasting.turnUndeadUsed = 0;
        character.spellcasting.domainPowerUses = {};
      }
      (character?.tomeOfBattle?.readiedManeuvers || []).forEach(m => m.expended = false);

      saveStateToStorage(false);
      renderSpellSlotsStrip();
      renderSpellSlotsModalRows();
      renderCombatCategorySpells();
      recalculateCombatSpell();
      if (typeof renderSpellSlots === 'function') renderSpellSlots();
      if (typeof renderPreparedSpells === 'function') renderPreparedSpells();
      if (typeof renderDivineSpells === 'function') renderDivineSpells();
      if (typeof renderManeuvers === 'function') renderManeuvers();
      closeSpellSlotsModal();

      if (typeof showDiceTopToast === 'function') {
        showDiceTopToast({
          icon: '🌙',
          title: 'All Spell Slots & Maneuvers Refreshed',
          breakdown: 'All spell slots and Tome of Battle readied maneuvers have been refreshed.',
          total: 'Yenilendi'
        });
      }
    }

    function getEffectiveSpellCasterLevel(spell = null) {
      let baseCl = 0;
      if (spell) {
        const spellNameLower = (spell.name || '').toLowerCase();
        const isDivineSpell = (spell._spellSource === 'divine') || (Array.isArray(character?.spellcasting?.divineSpells) && character.spellcasting.divineSpells.some(s => (s.name || '').toLowerCase() === spellNameLower));
        const isPreparedSpell = (spell._spellSource === 'prepared') || (Array.isArray(character?.spellcasting?.preparedSpells) && character.spellcasting.preparedSpells.some(s => (s.name || '').toLowerCase() === spellNameLower));

        if (isDivineSpell && typeof getDivineCasterInfo === 'function') {
          const dCl = Number(getDivineCasterInfo().cl);
          if (dCl > 0) baseCl = dCl;
        }
        if (!baseCl && isPreparedSpell && typeof getPreparedCasterInfo === 'function') {
          const pCl = Number(getPreparedCasterInfo().cl);
          if (pCl > 0) baseCl = pCl;
        }
      }

      if (!baseCl) {
        const sCl = typeof getCasterInfo === 'function' ? (Number(getCasterInfo()?.cl) || 0) : 0;
        const pCl = typeof getPreparedCasterInfo === 'function' ? (Number(getPreparedCasterInfo()?.cl) || 0) : 0;
        const dCl = typeof getDivineCasterInfo === 'function' ? (Number(getDivineCasterInfo()?.cl) || 0) : 0;
        baseCl = Math.max(sCl, pCl, dCl);
      }

      if (!baseCl) {
        baseCl = Number(character?.spellcasting?.cl) || Number(character?.spellcasting?.caster_level) || Number(character?.casterLevel) || Number(character?.level) || 1;
      }

      if (spell && typeof RuleEngine !== 'undefined' && typeof RuleEngine.getSpellEffectiveCasterLevel === 'function') {
        return RuleEngine.getSpellEffectiveCasterLevel(spell, character, baseCl);
      }

      return baseCl;
    }

    // --- SPELL CRITICAL PARAMETERS & HOVER TOOLTIP ENGINE ---
    function getSpellCriticalParams(spell) {
      if (!spell) {
        return {
          dice: '',
          effect: 'None',
          save: 'None',
          saveDC: null,
          sr: 'No',
          school: 'Universal',
          descriptor: '',
          fullSchool: 'Universal',
          action: 'Standard',
          range: 'Close',
          duration: 'Instantaneous',
          target: '1 Target',
          components: 'V, S',
          benefit: ''
        };
      }

      // Master DB lookup fallback for missing fields
      const masterSpell = (typeof findMasterItem === 'function' ? findMasterItem(spell.name) : null) || {};

      const cl = getEffectiveSpellCasterLevel(spell);
      const scaling = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.resolveSpellDynamicScaling === 'function')
        ? RuleEngine.resolveSpellDynamicScaling(spell, cl)
        : null;

      // 1. Damage / Dice expression (V3 effects roll block primary lookup + fallback)
      const v3RollPart = (Array.isArray(spell.effects) && spell.effects.find(e => e && e.type === 'roll'))
        || (Array.isArray(masterSpell.effects) && masterSpell.effects.find(e => e && e.type === 'roll'))
        || null;
      const v3RollDice = v3RollPart
        ? (v3RollPart.dice || (v3RollPart.die && v3RollPart.die !== 'flat' ? `${v3RollPart.count || 1}${String(v3RollPart.die).replace(/^\d+/, '')}` : ''))
        : '';
      let diceExpr = (scaling && scaling.diceFormula) ? scaling.diceFormula : (v3RollDice || spell.dice || spell.damageDice || masterSpell.dice || '');
      if (diceExpr && (String(diceExpr).includes('@') || /\b(min|max|floor|ceil)\s*\(/i.test(String(diceExpr))) && typeof RuleEngine !== 'undefined' && typeof RuleEngine.evaluateFormula === 'function') {
        const evaluated = RuleEngine.evaluateFormula(String(diceExpr), { cl, level: cl, critMult: 1 });
        if (evaluated && String(evaluated) !== '0') diceExpr = String(evaluated).trim();
      }
      if (!diceExpr && (spell.benefit || masterSpell.benefit)) {
        const text = spell.benefit || masterSpell.benefit || '';
        const m = text.match(/\b\d+d\d+(?:\s*[+-]\s*\d+)?\b/i);
        if (m) diceExpr = m[0];
      }
      let effectText = (scaling && scaling.displayText)
        ? scaling.displayText
        : (diceExpr ? `${diceExpr} ${spell.dmgType || masterSpell.dmgType || ''}`.trim() : (spell.effect || spell.target || masterSpell.effect || ''));

      // 2. Saving Throw & Dynamic DC
      let saveText = spell.save || spell.savingThrow || masterSpell.save || '';
      if (!saveText) {
        if (spell.attackType === 'saving_throw' || masterSpell.attackType === 'saving_throw') {
          saveText = 'Reflex / Will / Fort';
        } else if ((spell.benefit || masterSpell.benefit) && /save|saving throw|reflex|fortitude|will/i.test(spell.benefit || masterSpell.benefit)) {
          const sm = (spell.benefit || masterSpell.benefit).match(/(reflex|fortitude|will)\s*(?:half|negates|partial)?/i);
          if (sm) saveText = sm[0];
        }
      }

      let saveDC = null;
      let formattedSave = 'None';
      const isSaveNone = !saveText || /^(none|no|harmless)$/i.test(saveText.trim());
      if (!isSaveNone) {
        saveDC = getCombatSpellSaveDc(spell);
        let cleanSaveLabel = saveText;
        if (/reflex/i.test(saveText)) cleanSaveLabel = /half/i.test(saveText) ? 'Reflex Half' : (/negates/i.test(saveText) ? 'Reflex Negates' : 'Reflex');
        else if (/will/i.test(saveText)) cleanSaveLabel = /half/i.test(saveText) ? 'Will Half' : (/negates/i.test(saveText) ? 'Will Negates' : 'Will');
        else if (/fortitude/i.test(saveText)) cleanSaveLabel = /half/i.test(saveText) ? 'Fort Half' : (/negates/i.test(saveText) ? 'Fort Negates' : 'Fort');

        formattedSave = `DC ${saveDC} ${cleanSaveLabel}`;
      }

      // 3. Spell Resistance (SR)
      let srText = spell.spellResistance || spell.sr || masterSpell.spellResistance || masterSpell.sr || '';
      if (!srText) {
        const noSrSpells = /(acid arrow|acid splash|orb of|glitterdust|grease|web|solid fog|fog cloud|stinking cloud|black tentacles|teleport|dimension door)/i;
        if (noSrSpells.test(spell.name)) {
          srText = 'No';
        } else if (spell.level === 0 && (spell.name || '').toLowerCase().includes('light')) {
          srText = 'No';
        } else {
          srText = 'Yes';
        }
      } else {
        srText = /yes/i.test(srText) ? 'Yes' : 'No';
      }

      // 4. Descriptor / Subschool
      let descriptor = '';
      const tags = (spell.tags || masterSpell.tags || []).map(t => String(t).toLowerCase());
      const dmgType = (spell.dmgType || masterSpell.dmgType || '').toLowerCase();
      const rawText = `${spell.name} ${spell.benefit || ''} ${masterSpell.benefit || ''} ${tags.join(' ')}`.toLowerCase();
      
      if (tags.includes('force') || dmgType.includes('force') || /force\s+damage/i.test(rawText)) descriptor = '[Force]';
      else if (tags.includes('fire') || dmgType.includes('fire')) descriptor = '[Fire]';
      else if (tags.includes('cold') || dmgType.includes('cold')) descriptor = '[Cold]';
      else if (tags.includes('acid') || dmgType.includes('acid')) descriptor = '[Acid]';
      else if (tags.includes('electricity') || dmgType.includes('electricity')) descriptor = '[Electricity]';
      else if (tags.includes('sonic') || dmgType.includes('sonic')) descriptor = '[Sonic]';
      else if (tags.includes('mind-affecting') || /mind-affecting/i.test(rawText)) descriptor = '[Mind-Affecting]';
      else if (tags.includes('light') || /light/i.test(spell.name)) descriptor = '[Light]';
      else if (tags.includes('darkness') || /darkness/i.test(spell.name)) descriptor = '[Darkness]';
      else if (tags.includes('death') || /death/i.test(rawText)) descriptor = '[Death]';

      const baseSchool = spell.school || masterSpell.school || 'Universal';
      const fullSchool = descriptor ? `${baseSchool} ${descriptor}` : baseSchool;

      // 5. Action
      const rawAction = spell.action || spell.castTime || masterSpell.action || 'Standard Action';
      let actionFormatted = '1 Standard';
      if (/swift/i.test(rawAction)) actionFormatted = '1 Swift';
      else if (/immediate/i.test(rawAction)) actionFormatted = '1 Immediate';
      else if (/full/i.test(rawAction)) actionFormatted = 'Full-Round';
      else if (/round/i.test(rawAction)) actionFormatted = '1 Round';
      else if (/min/i.test(rawAction)) actionFormatted = rawAction;

      // 6. Range (Formatted with CL feet)
      function formatSpellRangeExact(rangeStr, casterLvl) {
        if (!rangeStr) return 'Close (25 ft + 5 ft/2 lvl)';
        const rLower = rangeStr.toLowerCase();
        if (rLower.includes('personal')) return 'Personal';
        if (rLower.includes('touch')) return 'Touch';
        if (rLower.includes('close')) {
          const feet = 25 + Math.floor(casterLvl / 2) * 5;
          return `Close (${feet} ft)`;
        }
        if (rLower.includes('medium')) {
          const feet = 100 + casterLvl * 10;
          return `Medium (${feet} ft)`;
        }
        if (rLower.includes('long')) {
          const feet = 400 + casterLvl * 40;
          return `Long (${feet} ft)`;
        }
        return rangeStr;
      }
      const rangeFormatted = formatSpellRangeExact(spell.range || masterSpell.range, cl);

      // 7. Duration (Formatted with CL calculation)
      const rawDur = spell.duration || masterSpell.duration || 'Instantaneous';
      let durationFormatted = 'Instantaneous';
      if (/instantaneous/i.test(rawDur)) {
        durationFormatted = 'Instantaneous';
      } else if (/round/i.test(rawDur)) {
        durationFormatted = `${cl} Rounds`;
      } else if (/min/i.test(rawDur)) {
        if (/level|lvl/i.test(rawDur)) {
          const perLvlMatch = String(rawDur).match(/(\d+)\s*min/i);
          const minsPerLvl = perLvlMatch ? Math.max(1, parseInt(perLvlMatch[1], 10)) : 1;
          durationFormatted = `${cl * minsPerLvl} Min (${minsPerLvl} min/lvl)`;
        } else {
          durationFormatted = rawDur;
        }
      } else if (/hour/i.test(rawDur)) {
        if (/level|lvl/i.test(rawDur)) {
          const perHrMatch = String(rawDur).match(/(\d+)\s*(?:hour|hr)/i);
          const hrsPerLvl = perHrMatch ? Math.max(1, parseInt(perHrMatch[1], 10)) : 1;
          durationFormatted = `${cl * hrsPerLvl} Hours (${hrsPerLvl} hr/lvl)`;
        } else {
          durationFormatted = rawDur;
        }
      } else if (/concentration/i.test(rawDur)) {
        durationFormatted = 'Concentration';
      } else {
        durationFormatted = rawDur;
      }

      // 8. Target / Area
      let targetFormatted = spell.target || masterSpell.target || '';
      if (!targetFormatted) {
        const sName = (spell.name || '').toLowerCase();
        if (sName === 'magic missile') targetFormatted = 'Up to 5 Creatures';
        else if (sName === 'shield' || rangeFormatted.includes('Personal')) targetFormatted = 'Personal';
        else if (rangeFormatted.includes('Touch')) targetFormatted = '1 Creature / Object';
        else if (/ray|scorching ray|searing light|disintegrate/i.test(sName)) targetFormatted = '1 Target (Ray)';
        else if (/fireball/i.test(sName)) targetFormatted = '20-ft. Radius Spread';
        else if (/lightning bolt/i.test(sName)) targetFormatted = '120-ft. Line';
        else if (/cone/i.test(sName)) targetFormatted = 'Cone-Shaped Burst';
        else if (/bless/i.test(sName)) targetFormatted = 'Allies within 50 ft.';
        else targetFormatted = '1 Creature / Target';
      }

      // 9. Components
      let componentsFormatted = spell.components || masterSpell.components || '';
      if (!componentsFormatted) {
        const src = spell._spellSource || (typeof getSpellSlotSource === 'function' ? getSpellSlotSource(spell) : 'spontaneous');
        const sName = (spell.name || '').toLowerCase();
        if (src === 'divine') {
          componentsFormatted = 'V, S, DF';
        } else if (/feather fall/i.test(sName) || /blindness/i.test(sName) || /dimension door/i.test(sName)) {
          componentsFormatted = 'V';
        } else if (/mage armor/i.test(sName) || /read magic/i.test(sName)) {
          componentsFormatted = 'V, S, F';
        } else if (/fireball/i.test(sName) || /bull's strength/i.test(sName) || /lightning bolt/i.test(sName) || /reciprocal gyre/i.test(sName)) {
          componentsFormatted = 'V, S, M';
        } else {
          componentsFormatted = 'V, S';
        }
      }

      return {
        dice: diceExpr,
        effect: effectText,
        save: formattedSave,
        saveDC: saveDC,
        sr: srText,
        school: baseSchool,
        descriptor: descriptor,
        fullSchool: fullSchool,
        action: actionFormatted,
        range: rangeFormatted,
        duration: durationFormatted,
        target: targetFormatted,
        components: componentsFormatted,
        benefit: spell.benefit || spell.desc || spell.description || masterSpell.benefit || masterSpell.description || ''
      };
    }

    function showSpellHoverTooltip(event, spellName, sourceKey) {
      // On mobile / touch devices, disable hover popup as selecting the spell directly displays all details in Tier 5
      if (window.innerWidth < 768) return;
      if (window.matchMedia && window.matchMedia('(hover: none)').matches) return;
      if (event && (event.pointerType === 'touch' || ('sourceCapabilities' in event && event.sourceCapabilities?.firesTouchEvents))) return;

      const tooltip = document.getElementById('combat-spell-hover-tooltip');
      if (!tooltip) return;

      const allSpells = getAllCharacterCombatSpells();
      let spell = null;
      if (sourceKey) {
        spell = allSpells.find(s => s.name === spellName && (s._spellSource === sourceKey || getSpellSlotSource(s) === sourceKey));
      }
      if (!spell) {
        spell = allSpells.find(s => s.name === spellName);
      }
      if (!spell) return;

      const params = getSpellCriticalParams(spell);
      const cl = getEffectiveSpellCasterLevel(spell);
      const scaling = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.resolveSpellDynamicScaling === 'function')
        ? RuleEngine.resolveSpellDynamicScaling(spell, cl)
        : null;

      const src = spell._spellSource || (typeof getSpellSlotSource === 'function' ? getSpellSlotSource(spell) : 'spontaneous');

      // Theme colors based on spell source
      let sourceLabel = 'Spontaneous • Sorcerer';
      let themeBorder = 'border-purple-500/80';
      let schoolBadgeClass = 'text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-purple-950 text-purple-300 border border-purple-800';
      let iconColor = 'text-purple-400';

      if (src === 'prepared') {
        sourceLabel = 'Prepared • Wizard';
        themeBorder = 'border-sky-500/80';
        schoolBadgeClass = 'text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-sky-950 text-sky-300 border border-sky-800';
        iconColor = 'text-sky-400';
      } else if (src === 'divine') {
        sourceLabel = 'Divine • Cleric';
        themeBorder = 'border-amber-500/80';
        schoolBadgeClass = 'text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-800';
        iconColor = 'text-amber-400';
      }

      // Update tooltip container styling
      tooltip.className = `hidden fixed z-[200] pointer-events-auto bg-slate-950/95 border ${themeBorder} rounded-xl p-3 shadow-2xl w-[340px] max-w-[92vw] text-xs space-y-2 backdrop-blur-md transition-opacity duration-150 text-slate-200 cursor-pointer select-none`;

      // Header Elements
      const iconEl = document.getElementById('spell-tooltip-icon');
      if (iconEl) iconEl.className = `${iconColor} text-sm`;

      const titleEl = document.getElementById('spell-tooltip-title');
      if (titleEl) titleEl.textContent = spell.name;

      const schoolEl = document.getElementById('spell-tooltip-school');
      if (schoolEl) {
        schoolEl.className = schoolBadgeClass;
        schoolEl.textContent = `${spell.level === 0 ? 'Cantrip' : 'Lvl ' + spell.level} • ${params.fullSchool}`;
      }

      const srcClassEl = document.getElementById('spell-tooltip-source-class');
      if (srcClassEl) srcClassEl.textContent = sourceLabel;

      const clBadgeEl = document.getElementById('spell-tooltip-cl-badge');
      if (clBadgeEl) clBadgeEl.textContent = `CL ${cl}`;

      // Stat Boxes
      const effectEl = document.getElementById('spell-tooltip-effect');
      if (effectEl) effectEl.textContent = params.effect || 'No Damage';

      const saveEl = document.getElementById('spell-tooltip-save');
      if (saveEl) {
        saveEl.textContent = params.save;
        saveEl.className = params.save.includes('DC')
          ? 'font-mono font-extrabold text-amber-300 text-[11px] block mt-0.5 truncate'
          : 'font-mono font-extrabold text-emerald-400 text-[11px] block mt-0.5 truncate';
      }

      // Middle Grid Elements
      const actionEl = document.getElementById('spell-tooltip-action');
      if (actionEl) actionEl.textContent = params.action;

      const durationEl = document.getElementById('spell-tooltip-duration');
      if (durationEl) durationEl.textContent = params.duration;

      const rangeEl = document.getElementById('spell-tooltip-range');
      if (rangeEl) rangeEl.textContent = params.range;

      const targetEl = document.getElementById('spell-tooltip-target');
      if (targetEl) targetEl.textContent = params.target;

      const srEl = document.getElementById('spell-tooltip-sr');
      if (srEl) srEl.textContent = params.sr;

      const compEl = document.getElementById('spell-tooltip-components');
      if (compEl) compEl.textContent = params.components;

      // Description & Scaling Detail
      const descEl = document.getElementById('spell-tooltip-desc');
      if (descEl) {
        let fullDesc = params.benefit || 'No description available.';
        if (scaling && scaling.descDetail) {
          fullDesc = `${fullDesc} \n[⚡ ${scaling.descDetail}]`;
        }
        descEl.innerText = fullDesc;
      }

      updateSpellHoverTooltipPos(event);
      tooltip.classList.remove('hidden');
    }

    function hideSpellHoverTooltip() {
      const tooltip = document.getElementById('combat-spell-hover-tooltip');
      if (tooltip) tooltip.classList.add('hidden');
    }

    // Dismiss floating hover tooltips on tap or click anywhere outside
    document.addEventListener('pointerdown', (e) => {
      const tooltip = document.getElementById('combat-spell-hover-tooltip');
      if (tooltip && !tooltip.classList.contains('hidden')) {
        if (!tooltip.contains(e.target)) {
          hideSpellHoverTooltip();
        }
      }
      const modTooltip = document.getElementById('combat-modifier-hover-tooltip');
      if (modTooltip && !modTooltip.classList.contains('hidden')) {
        if (!modTooltip.contains(e.target)) {
          hideCombatModifierHoverTooltip();
        }
      }
    });

    function updateSpellHoverTooltipPos(event) {
      const tooltip = document.getElementById('combat-spell-hover-tooltip');
      if (!tooltip || tooltip.classList.contains('hidden')) return;

      const pad = 12;
      let x = event.clientX + pad;
      let y = event.clientY + pad;

      const tipRect = tooltip.getBoundingClientRect();
      const winW = window.innerWidth;
      const winH = window.innerHeight;

      if (x + tipRect.width > winW - pad) {
        x = event.clientX - tipRect.width - pad;
      }
      if (y + tipRect.height > winH - pad) {
        y = event.clientY - tipRect.height - pad;
      }

      tooltip.style.left = `${Math.max(pad, x)}px`;
      tooltip.style.top = `${Math.max(pad, y)}px`;
    }

    // --- COMBAT TACTICAL MODIFIERS HOVER TOOLTIP ENGINE ---
    function getCombatModifierTooltipData(identifier, category) {
      if (!character) return null;
      const idClean = String(identifier || '').toLowerCase().trim();

      // 1. Check Defense modifiers
      if (idClean === 'fightingdefensively' || idClean === 'fighting def.' || idClean === 'fighting def') {
        const tumbleSkill = (character.skills || []).find(s => s && s.name && s.name.toLowerCase() === 'tumble');
        const tumbleRanks = tumbleSkill ? (Number(tumbleSkill.ranks) || 0) : 0;
        const fdDodge = tumbleRanks >= 5 ? 3 : 2;
        return {
          title: 'Fighting Defensively',
          type: 'Combat Action',
          color: 'indigo',
          val1: `+${fdDodge} Dodge AC`,
          val2: '-4 Attack Penalty',
          source: 'D&D 3.5e RAW',
          action: 'Standard / Full Atk',
          desc: `Fight cautiously while attacking. You take a -4 penalty on all attacks in a round to gain a +${fdDodge} dodge bonus to AC until your next turn${tumbleRanks >= 5 ? ' (+3 Dodge AC with 5+ ranks in Tumble)' : ''}. Cannot be combined with Total Defense.`
        };
      }

      if (idClean === 'totaldefense' || idClean === 'total defense') {
        const tumbleSkill = (character.skills || []).find(s => s && s.name && s.name.toLowerCase() === 'tumble');
        const tumbleRanks = tumbleSkill ? (Number(tumbleSkill.ranks) || 0) : 0;
        const tdDodge = tumbleRanks >= 5 ? 6 : 4;
        return {
          title: 'Total Defense',
          type: 'Standard Action',
          color: 'indigo',
          val1: `+${tdDodge} Dodge AC`,
          val2: 'No Attacks / AoO',
          source: 'D&D 3.5e RAW',
          action: 'Standard Action',
          desc: `Dedicate your standard action entirely to defending yourself. You gain a +${tdDodge} dodge bonus to AC for 1 round${tumbleRanks >= 5 ? ' (+6 Dodge AC with 5+ ranks in Tumble)' : ''}. You cannot attack or make Attacks of Opportunity (AoO).`
        };
      }

      if (idClean === 'shieldblock' || idClean === 'shield block') {
        const sbInfo = RuleEngine.getShieldBlockAllyBonus(character);
        return {
          title: 'Shield Block',
          type: 'Counter (Maneuver)',
          color: 'indigo',
          val1: `Ally +${sbInfo.total} Shield AC`,
          val2: 'Devoted Spirit 2',
          source: 'Tome of Battle',
          action: 'Immediate Action',
          desc: `As an Immediate Action, grant an adjacent ally a shield bonus to AC equal to your shield's AC bonus + 4 (currently +${sbInfo.total}${sbInfo.hasShield ? '' : ', no shield equipped'}) against one attack. Your own AC does not change.`
        };
      }

      // 2. Check Melee Fixed modifiers
      if (idClean === 'flanking') {
        return {
          title: 'Flanking',
          type: 'Positional',
          color: 'sky',
          val1: '+2 Melee Attack Bonus',
          val2: 'Enables Sneak Attack',
          source: 'D&D 3.5e RAW',
          action: 'Passive (Positional)',
          desc: 'When you and an ally threaten a defender from opposite borders or corners, you flank that opponent, gaining a +2 flanking bonus on melee attack rolls and enabling Sneak Attack damage.'
        };
      }

      if (idClean === 'charge') {
        return {
          title: 'Charge',
          type: 'Special Action',
          color: 'rose',
          val1: '+2 Attack Bonus',
          val2: '-2 AC Penalty (1 Rd)',
          source: 'D&D 3.5e RAW',
          action: 'Full-Round Action',
          desc: 'Move at least 10 ft. in a straight line toward an opponent and make a single melee attack with a +2 bonus on the attack roll and a -2 penalty to your AC until the start of your next turn.'
        };
      }

      if (idClean === 'higherground' || idClean === 'higher gr.' || idClean === 'higher gr') {
        return {
          title: 'Higher Ground',
          type: 'Positional',
          color: 'amber',
          val1: '+1 Melee Attack Bonus',
          val2: 'Elevation Advantage',
          source: 'D&D 3.5e RAW',
          action: 'Passive (Elevation)',
          desc: 'When attacking from a higher elevation than your target (such as a slope, stairs, or mount), you gain a +1 bonus on melee attack rolls.'
        };
      }

      // 3. Check Spell Fixed modifiers
      if (idClean === 'defensivecast' || idClean === 'defensive casting' || idClean === 'defensive cast') {
        const currentSpell = typeof getSelectedCombatSpell === 'function' ? getSelectedCombatSpell() : null;
        const currentLvl = currentSpell ? (Number(currentSpell.level) || 0) : 0;
        return {
          title: 'Defensive Casting',
          type: 'Concentration',
          color: 'indigo',
          val1: `DC ${15 + currentLvl} Check`,
          val2: 'Prevents AoO',
          source: 'D&D 3.5e RAW',
          action: 'Casting a Spell',
          desc: 'Cast a spell on the defensive (DC 15 + Spell Level Concentration check) to avoid provoking an Attack of Opportunity. If the check fails, the spell is lost and the slot is expended.'
        };
      }

      if (idClean === 'srcheck' || idClean === 'spell resistance') {
        const currentSpell = typeof getSelectedCombatSpell === 'function' ? getSelectedCombatSpell() : null;
        const cl = typeof getEffectiveSpellCasterLevel === 'function' ? getEffectiveSpellCasterLevel(currentSpell) : (character.casterLevel || 1);
        const srBonusFromFeats = getDerivedSpellPenetrationBonus();
        const totalSrBonus = cl + srBonusFromFeats;
        return {
          title: 'Spell Resistance (SR) Check',
          type: 'Caster Level Check',
          color: 'purple',
          val1: `1d20 + ${totalSrBonus} vs SR`,
          val2: `CL ${cl} ${srBonusFromFeats > 0 ? '(+Feat: +' + srBonusFromFeats + ')' : ''}`,
          source: 'D&D 3.5e RAW',
          action: 'Upon Spell Cast',
          desc: 'To overcome a creature\'s Spell Resistance (SR), roll 1d20 + Caster Level (+ Spell Penetration bonuses). If the result equals or exceeds the target\'s SR, the spell takes effect.'
        };
      }

      if (idClean === 'turnundead') {
        const info = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getTurnUndeadAndDomainPowers === 'function')
          ? RuleEngine.getTurnUndeadAndDomainPowers(character)
          : { maxDailyTurns: 3, effectiveTurningLevel: 1, turningCheckFormula: '1d20', turningDamageFormula: '2d6', turningBonusSources: [] };
        const spontProfile = (typeof getDivineSpontaneousProfile === 'function')
          ? getDivineSpontaneousProfile(character)
          : ((typeof RuleEngine !== 'undefined' && typeof RuleEngine.resolveDivineSpontaneousProfile === 'function')
            ? RuleEngine.resolveDivineSpontaneousProfile(character)
            : null);
        const isRebuke = spontProfile
          ? spontProfile.isRebuke
          : (((typeof resolveClericEnergyPolicy === 'function' ? resolveClericEnergyPolicy(character)?.forcedMode : null) || character?.spellcasting?.clericSpontaneousMode || 'cure') === 'inflict');
        const used = Math.max(0, Number(character?.spellcasting?.turnUndeadUsed) || 0);
        const rem = Math.max(0, (info.maxDailyTurns || 0) - used);
        const bonusNote = (info.turningBonusSources || []).length > 0 ? ` (${info.turningBonusSources.join(', ')})` : '';
        return {
          title: isRebuke ? 'Rebuke / Command Undead' : 'Turn / Destroy Undead',
          type: `Supernatural (${rem}/${info.maxDailyTurns || 0} Left)`,
          color: isRebuke ? 'rose' : 'amber',
          val1: `Check: ${info.turningCheckFormula} (Max HD)`,
          val2: `Damage: ${info.turningDamageFormula} HD`,
          source: `PHB p. 159 (Cleric Lvl ${info.effectiveTurningLevel})`,
          action: 'Standard Action (60 ft. range)',
          desc: `Channel ${isRebuke ? 'Negative Energy to rebuke or command' : 'Positive Energy to turn or destroy'} undead within 60 ft. (line of effect). Turning check determines highest HD undead affected (PHB Table 8-9); Turning damage determines total HD affected${bonusNote}.`
        };
      }

      if (idClean.startsWith('elemturn_')) {
        const rawPoolId = String(modId).replace(/^elemTurn_/i, '');
        const info = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getTurnUndeadAndDomainPowers === 'function')
          ? RuleEngine.getTurnUndeadAndDomainPowers(character)
          : { elementalTurningPools: [], turningCheckFormula: '1d20', turningDamageFormula: '2d6' };
        const ep = (info.elementalTurningPools || []).find(p => p.id.toLowerCase() === rawPoolId.toLowerCase());
        if (ep) {
          const used = Math.max(0, Number(character?.spellcasting?.domainPowerUses?.[ep.id]) || 0);
          const rem = Math.max(0, ep.maxUses - used);
          return {
            title: `${ep.label} (${ep.domain} Domain)`,
            type: `Domain Turning (${rem}/${ep.maxUses} Left)`,
            color: 'teal',
            val1: `Check: ${info.turningCheckFormula}`,
            val2: `Damage: ${info.turningDamageFormula} HD`,
            source: `${ep.domain} Domain (PHB p. 185)`,
            action: 'Standard Action',
            desc: `${ep.domain} Domain Granted Power: Turn or rebuke elemental/subtype creatures as a Good or Evil Cleric turns or rebukes undead. Uses its own separate daily pool (3 + CHA modifier/day).`
          };
        }
      }

      if (idClean.startsWith('dompower_')) {
        const rawPwId = String(modId).replace(/^domPower_/i, '');
        const info = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getTurnUndeadAndDomainPowers === 'function')
          ? RuleEngine.getTurnUndeadAndDomainPowers(character)
          : { activeDomainPowers: [] };
        const pw = (info.activeDomainPowers || []).find(p => p.id.toLowerCase() === rawPwId.toLowerCase());
        if (pw) {
          const used = Math.max(0, Number(character?.spellcasting?.domainPowerUses?.[pw.id]) || 0);
          const rem = Math.max(0, pw.maxUses - used);
          return {
            title: `${pw.name} (${pw.domain} Domain)`,
            type: `Domain Power (${rem}/${pw.maxUses} Left)`,
            color: 'amber',
            val1: pw.durationText || '1/day',
            val2: pw.actionType ? `${pw.actionType.charAt(0).toUpperCase() + pw.actionType.slice(1)} Action` : 'Domain Power',
            source: `${pw.domain} Domain (PHB p. 185)`,
            action: `${pw.actionType ? pw.actionType.charAt(0).toUpperCase() + pw.actionType.slice(1) : 'Standard'} Action`,
            desc: pw.summary || 'Activate Cleric Domain granted power.'
          };
        }
      }

      if (idClean.startsWith('divinefeat_')) {
        const featKey = idClean.replace(/^divinefeat_/, '');
        const chaMod = Math.floor(((Number(character?.abilities?.cha) || 10) - 10) / 2);
        const bonusVal = Math.max(1, chaMod);
        if (featKey === 'divine_might') {
          return {
            title: 'Divine Might [Divine]',
            type: 'Costs 1 Turn/Rebuke Use',
            color: 'amber',
            val1: `+${bonusVal} Sacred Damage`,
            val2: '1 Full Round',
            source: 'Complete Warrior p. 106',
            action: 'Free Action',
            desc: `Spend 1 Turn/Rebuke Undead attempt as a free action to add your Charisma bonus (+${bonusVal}) as a sacred/profane bonus to all weapon damage rolls for 1 full round.`
          };
        }
        if (featKey === 'divine_vengeance') {
          return {
            title: 'Divine Vengeance [Divine]',
            type: 'Costs 1 Turn Undead Use',
            color: 'amber',
            val1: '+2d6 Sacred Damage vs. Undead',
            val2: '1 Full Round',
            source: 'Complete Warrior p. 106',
            action: 'Free Action',
            desc: 'Spend 1 Turn Undead attempt to add +2d6 points of sacred energy damage to all successful melee attacks against undead until the end of your next action.'
          };
        }
        if (featKey === 'divine_shield') {
          return {
            title: 'Divine Shield [Divine]',
            type: 'Costs 1 Turn/Rebuke Use',
            color: 'sky',
            val1: `+${bonusVal} Shield AC Bonus`,
            val2: `${Math.max(1, Math.floor((Number(character?.level) || 1) / 2))} Rounds`,
            source: 'Complete Warrior p. 106',
            action: 'Standard Action',
            desc: `Spend 1 Turn/Rebuke Undead attempt to channel energy into your shield, adding your Charisma bonus (+${bonusVal}) to your shield's AC bonus for a number of rounds equal to half your character level.`
          };
        }
      }

      // 4. Check Metamagic definitions
      const metaMap = {
        'meta_empower': { title: 'Empower Spell', type: 'Metamagic Feat', color: 'purple', val1: '+50% Variable Effect (x1.5)', val2: '+2 Spell Slot', action: 'Casting a Spell', desc: 'All variable, numeric effects of an empowered spell are increased by one-half (x1.5). Saving throws and opposed rolls are not affected. An empowered spell uses up a spell slot two levels higher.' },
        'meta_maximize': { title: 'Maximize Spell', type: 'Metamagic Feat', color: 'amber', val1: 'Maximum Variable Dice', val2: '+3 Spell Slot', action: 'Casting a Spell', desc: 'All variable, numeric effects of a spell modified by this feat are maximized (e.g., 5d4+5 deals 20+5 = 25). A maximized spell uses up a spell slot three levels higher.' },
        'meta_enlarge': { title: 'Enlarge Spell', type: 'Metamagic Feat', color: 'sky', val1: 'Range x2 (Doubled)', val2: '+1 Spell Slot', action: 'Casting a Spell', desc: 'Doubles the range of a Close, Medium, or Long-range spell (+100%). An enlarged spell uses up a spell slot one level higher.' },
        'meta_extend': { title: 'Extend Spell', type: 'Metamagic Feat', color: 'emerald', val1: 'Duration x2 (Doubled)', val2: '+1 Spell Slot', action: 'Casting a Spell', desc: 'An extended spell lasts twice as long as normal. Spells with a concentration, instantaneous, or permanent duration are not affected. Uses up a spell slot one level higher.' },
        'meta_quicken': { title: 'Quicken Spell', type: 'Metamagic Feat', color: 'rose', val1: 'Swift Action Cast', val2: '+4 Spell Slot', action: 'Swift Action', desc: 'Casting a quickened spell is a swift action. You can perform another action, even casting another spell, in the same round. A quickened spell uses up a spell slot four levels higher.' },
        'meta_silent': { title: 'Silent Spell', type: 'Metamagic Feat', color: 'indigo', val1: 'No Verbal Component', val2: '+1 Spell Slot', action: 'Casting a Spell', desc: 'A silent spell can be cast with no verbal components. Uses up a spell slot one level higher.' },
        'meta_still': { title: 'Still Spell', type: 'Metamagic Feat', color: 'cyan', val1: 'No Somatic Component', val2: '+1 Spell Slot', action: 'Casting a Spell', desc: 'A stilled spell can be cast with no somatic components (ignores Arcane Spell Failure from armor). Uses up a spell slot one level higher.' },
        'meta_widen': { title: 'Widen Spell', type: 'Metamagic Feat', color: 'teal', val1: 'Area x2 (Doubled)', val2: '+3 Spell Slot', action: 'Casting a Spell', desc: 'Increases the numeric area of a burst, emanation, line, or spread spell by 100%. Uses up a spell slot three levels higher.' },
        'meta_heighten': { title: 'Heighten Spell', type: 'Metamagic Feat', color: 'purple', val1: 'Increases Effective Level & DC', val2: '+1 or Higher Slot', action: 'Casting a Spell', desc: 'A heightened spell has a higher spell level than normal (up to 9th level), increasing all level-dependent effects including Saving Throw DC.' }
      };

      if (metaMap[idClean]) {
        const m = metaMap[idClean];
        return {
          title: m.title,
          type: m.type,
          color: m.color,
          val1: m.val1,
          val2: m.val2,
          source: 'Metamagic RAW',
          action: m.action,
          desc: m.desc
        };
      }

      // Check if it starts with 'meta_' by looking in spell tactical modifiers
      if (typeof getSpellTacticalModifiers === 'function') {
        const spellMods = getSpellTacticalModifiers();
        const foundSm = spellMods.find(m => m && (m.id === identifier || m.key === identifier || (m.name && m.name.toLowerCase().trim() === idClean)));
        if (foundSm) {
          return {
            title: foundSm.name,
            type: foundSm.isRod ? 'Metamagic Rod' : (foundSm.isMetamagic ? 'Metamagic' : (foundSm.sourceType || 'Caster Modifier')),
            color: foundSm.color || 'purple',
            val1: foundSm.badge || (foundSm.slotDiff ? `+${foundSm.slotDiff} Slot` : 'Active'),
            val2: foundSm.desc || 'Spell modifier',
            source: foundSm.isRod ? 'Item / Rod' : 'Spell Tactic',
            action: foundSm.action || 'Casting a Spell',
            desc: foundSm.desc || `Applies the ${foundSm.name} tactical modifier to the active spell.`
          };
        }
      }

      // 5. Check Melee dynamic modifiers (character.tacticalRiders, pins, stances, maneuvers, masterDb)
      const allActive = (character.tacticalRiders || []);
      const activeMatch = allActive.find(m => m && m.name && m.name.toLowerCase().trim() === idClean);

      // Check masterDb for description / details
      let dbMatch = null;
      if (typeof masterDb !== 'undefined' && Array.isArray(masterDb)) {
        dbMatch = masterDb.find(m => m && (
          (m.name && m.name.toLowerCase().trim() === idClean) ||
          (m.masterDbName && m.masterDbName.toLowerCase().trim() === idClean)
        ));
      }

      // Check maneuvers
      const mnvMatch = (character.maneuvers || []).find(m => m && m.name && m.name.toLowerCase().trim() === idClean);
      // Check stances
      const stnMatch = (character.stances || []).find(s => s && s.name && s.name.toLowerCase().trim() === idClean);
      // Check feats
      const featMatch = (character.feats || []).find(f => f && f.name && f.name.toLowerCase().trim() === idClean);
      // Check gear/inventory
      const itemMatch = [...(character.inventory || []), ...(character.gearPool || [])].find(i => {
        const iname = typeof i === 'string' ? i : (i.name || '');
        return iname.toLowerCase().trim() === idClean;
      });

      const title = activeMatch?.name || dbMatch?.name || mnvMatch?.name || stnMatch?.name || featMatch?.name || identifier;
      const type = dbMatch?.type || dbMatch?.category || (stnMatch ? 'Stance' : (mnvMatch ? 'Maneuver' : (featMatch ? 'Feat' : (activeMatch?.source || 'Tactic'))));
      
      const activeRoll = getRiderRollBlock(activeMatch);
      const activeDmgBonus = getRiderStatBonus(activeMatch, 'damage');
      const activeAtkBonus = getRiderStatBonus(activeMatch, 'attack');
      let val1 = (activeRoll && activeRoll.dice)
        ? `${activeRoll.dice} Damage`
        : (activeDmgBonus ? `+${activeDmgBonus} Dmg` : (activeAtkBonus ? `+${activeAtkBonus} Atk` : (dbMatch?.dice ? `${dbMatch.dice} Damage` : 'Active Effect')));
      let val2 = dbMatch?.school || dbMatch?.discipline || (mnvMatch?.discipline || (stnMatch?.discipline || (featMatch ? 'Passive / Feat' : (itemMatch ? 'Item / Consumable' : 'Tactical'))));

      let action = dbMatch?.action || mnvMatch?.action || (stnMatch ? 'Swift Action (Stance)' : 'Free Action');
      let desc = dbMatch?.description || dbMatch?.desc || dbMatch?.benefit || mnvMatch?.desc || stnMatch?.desc || featMatch?.desc || activeMatch?.notes || activeMatch?.desc || 'This tactical modifier applies directly to your combat attack or damage profile.';

      return {
        title,
        type,
        color: category === 'melee' ? 'rose' : (category === 'spell' ? 'purple' : 'amber'),
        val1,
        val2,
        source: activeMatch?.source || type,
        action,
        desc
      };
    }

    function showCombatModifierHoverTooltip(event, identifier, category) {
      if (window.innerWidth < 768) return;
      if (window.matchMedia && window.matchMedia('(hover: none)').matches) return;
      if (event && (event.pointerType === 'touch' || ('sourceCapabilities' in event && event.sourceCapabilities?.firesTouchEvents))) return;

      const tooltip = document.getElementById('combat-modifier-hover-tooltip');
      if (!tooltip) return;

      const data = getCombatModifierTooltipData(identifier, category);
      if (!data) return;

      const titleEl = document.getElementById('mod-tooltip-title');
      const typeEl = document.getElementById('mod-tooltip-type');
      const val1El = document.getElementById('mod-tooltip-val-1');
      const val2El = document.getElementById('mod-tooltip-val-2');
      const srcEl = document.getElementById('mod-tooltip-source');
      const actEl = document.getElementById('mod-tooltip-action');
      const descEl = document.getElementById('mod-tooltip-desc');

      if (titleEl) titleEl.textContent = data.title;
      if (typeEl) {
        typeEl.textContent = data.type;
        if (data.color === 'indigo') {
          typeEl.className = 'text-[10px] font-mono font-bold px-1.5 rounded bg-indigo-950 text-indigo-300 border border-indigo-800 shrink-0';
          tooltip.className = 'fixed z-[200] pointer-events-auto bg-slate-950/95 border border-indigo-500/80 rounded-xl p-3 shadow-2xl max-w-xs text-xs space-y-1.5 backdrop-blur-md transition-opacity duration-150 text-slate-200 cursor-pointer select-none';
        } else if (data.color === 'purple') {
          typeEl.className = 'text-[10px] font-mono font-bold px-1.5 rounded bg-purple-950 text-purple-300 border border-purple-800 shrink-0';
          tooltip.className = 'fixed z-[200] pointer-events-auto bg-slate-950/95 border border-purple-500/80 rounded-xl p-3 shadow-2xl max-w-xs text-xs space-y-1.5 backdrop-blur-md transition-opacity duration-150 text-slate-200 cursor-pointer select-none';
        } else if (data.color === 'rose') {
          typeEl.className = 'text-[10px] font-mono font-bold px-1.5 rounded bg-rose-950 text-rose-300 border border-rose-800 shrink-0';
          tooltip.className = 'fixed z-[200] pointer-events-auto bg-slate-950/95 border border-rose-500/80 rounded-xl p-3 shadow-2xl max-w-xs text-xs space-y-1.5 backdrop-blur-md transition-opacity duration-150 text-slate-200 cursor-pointer select-none';
        } else if (data.color === 'sky') {
          typeEl.className = 'text-[10px] font-mono font-bold px-1.5 rounded bg-sky-950 text-sky-300 border border-sky-800 shrink-0';
          tooltip.className = 'fixed z-[200] pointer-events-auto bg-slate-950/95 border border-sky-500/80 rounded-xl p-3 shadow-2xl max-w-xs text-xs space-y-1.5 backdrop-blur-md transition-opacity duration-150 text-slate-200 cursor-pointer select-none';
        } else {
          typeEl.className = 'text-[10px] font-mono font-bold px-1.5 rounded bg-amber-950 text-amber-300 border border-amber-800 shrink-0';
          tooltip.className = 'fixed z-[200] pointer-events-auto bg-slate-950/95 border border-amber-500/80 rounded-xl p-3 shadow-2xl max-w-xs text-xs space-y-1.5 backdrop-blur-md transition-opacity duration-150 text-slate-200 cursor-pointer select-none';
        }
      }

      if (val1El) val1El.textContent = data.val1;
      if (val2El) val2El.textContent = data.val2;
      if (srcEl) srcEl.textContent = data.source;
      if (actEl) actEl.textContent = data.action;
      if (descEl) descEl.textContent = data.desc;

      updateCombatModifierHoverTooltipPos(event);
      tooltip.classList.remove('hidden');
    }

    function hideCombatModifierHoverTooltip() {
      const tooltip = document.getElementById('combat-modifier-hover-tooltip');
      if (tooltip) tooltip.classList.add('hidden');
    }

    function updateCombatModifierHoverTooltipPos(event) {
      const tooltip = document.getElementById('combat-modifier-hover-tooltip');
      if (!tooltip || tooltip.classList.contains('hidden')) return;

      const pad = 12;
      let x = event.clientX + pad;
      let y = event.clientY + pad;

      const tipRect = tooltip.getBoundingClientRect();
      const winW = window.innerWidth;
      const winH = window.innerHeight;

      if (x + tipRect.width > winW - pad) {
        x = event.clientX - tipRect.width - pad;
      }
      if (y + tipRect.height > winH - pad) {
        y = event.clientY - tipRect.height - pad;
      }

      tooltip.style.left = `${Math.max(pad, x)}px`;
      tooltip.style.top = `${Math.max(pad, y)}px`;
    }

    // --- 4. LEVEL-GROUPED 3x2 SPELL CARDS REPERTOIRE (TIER 4) ---
    function renderCombatCategorySpells() {
      const container = document.getElementById('combat-category-spells-container');
      if (!container) return;

      const activeCat = window.currentActiveCombatSpellCategory || 'offense_spell';
      const allSpells = getAllCharacterCombatSpells();
      let categorySpells = allSpells.filter(sp => getSpellEffectiveCategory(sp) === activeCat);

      // Precompute effective slot levels once (O(n)) for sorting & grouping
      const effLvlMap = new Map();
      categorySpells.forEach(sp => effLvlMap.set(sp, getCombatSpellEffectiveSlotLevel(sp)));

      // Apply custom order if defined
      const customOrder = character?.tactical?.spellOrder?.[activeCat];
      if (Array.isArray(customOrder)) {
        categorySpells.sort((a, b) => {
          const idxA = customOrder.indexOf(a.name);
          const idxB = customOrder.indexOf(b.name);
          if (idxA !== -1 && idxB !== -1) return idxA - idxB;
          if (idxA !== -1) return -1;
          if (idxB !== -1) return 1;
          return (effLvlMap.get(a) || 0) - (effLvlMap.get(b) || 0);
        });
      } else {
        categorySpells.sort((a, b) => (effLvlMap.get(a) || 0) - (effLvlMap.get(b) || 0));
      }

      // Update spell count badge
      const countBadge = document.getElementById('combat-spell-count-badge');
      if (countBadge) countBadge.textContent = `${categorySpells.length} Spells`;

      if (categorySpells.length === 0) {
        const catLabels = { offense_spell: 'Offensive', spell_control: 'Control', spell_support: 'Support' };
        container.innerHTML = `
          <div class="p-3 text-center text-xs text-slate-500 italic bg-slate-950/60 rounded-xl border border-dashed border-slate-800">
            No known spells found in this category (${catLabels[activeCat] || activeCat}).
          </div>
        `;
        return;
      }

      const activeSpell = getSelectedCombatSpell();
      const activeName = activeSpell ? activeSpell.name : (categorySpells[0]?.name || '');
      const activeSource = activeSpell ? (activeSpell._spellSource || getSpellSlotSource(activeSpell)) : (categorySpells[0]?._spellSource || '');

      // Group spells by effective prepared slot level (respects per-spell Metamagic slot adjustment)
      const spellsByLevel = {};
      categorySpells.forEach(sp => {
        const lvl = effLvlMap.get(sp) || 0;
        if (!spellsByLevel[lvl]) spellsByLevel[lvl] = [];
        spellsByLevel[lvl].push(sp);
      });

      const sortedLevels = Object.keys(spellsByLevel).map(Number).sort((a, b) => a - b);
      const activeLvlFilter = window.currentActiveCombatSpellLevelFilter;
      const filteredLevels = (activeLvlFilter !== undefined && activeLvlFilter !== null && activeLvlFilter !== 'all')
        ? sortedLevels.filter(l => l === Number(activeLvlFilter))
        : sortedLevels;

      if (filteredLevels.length === 0) {
        container.innerHTML = `
          <div class="p-3 text-center text-xs text-slate-500 italic bg-slate-950/60 rounded-xl border border-dashed border-slate-800">
            No known spells found for ${activeLvlFilter === 0 ? 'Level 0 (Cantrips)' : `Level ${activeLvlFilter}`}.
          </div>
        `;
        return;
      }

      const sources = getAvailableSpellSlotSources(true);
      const rawArmedForList = Array.isArray(character?.tactical?.armedMetamagic) ? character.tactical.armedMetamagic : [];
      const cachedCastTimeCatalog = (rawArmedForList.length > 0 && typeof RuleEngine !== 'undefined' && typeof RuleEngine.listCastTimeMetamagic === 'function')
        ? RuleEngine.listCastTimeMetamagic(character, { discipline: 'all', includeIneligible: true })
        : null;
      const rulesetMaxSpellLvl = Number(typeof RuleEngine !== 'undefined' && RuleEngine.rulesets?.dnd35?.metamagicRules?.maxSpellLevel) || 9;

      container.innerHTML = filteredLevels.map(lvl => {
        const lvlSpells = spellsByLevel[lvl];
        const lvlTitle = lvl === 0 ? 'Level 0 (Cantrips)' : `Level ${lvl} Spells`;
        const theme = typeof getSpellLevelTheme === 'function' ? getSpellLevelTheme(lvl) : null;
        const dcText = getCombatSpellLevelHeaderDcText(lvl, lvlSpells, sources);

        // Multi-source slot breakdown for this level: e.g. Spont. 4/4 • Prep. 3/5 • Divine 1/3
        const sourceBadges = [];
        sources.forEach(src => {
          const s = (src.slots || []).find(item => Number(item.level) === lvl);
          const daily = s ? Number(s.daily) || 0 : 0;
          if (daily > 0) {
            const used = s ? Number(s.used) || 0 : 0;
            const remaining = Math.max(0, daily - used);
            let textColor = 'text-purple-300';
            if (src.key === 'prepared') textColor = 'text-sky-300';
            else if (src.key === 'divine') textColor = 'text-amber-300';

            const remColor = remaining > 0 ? textColor : 'text-rose-400 opacity-60';

            sourceBadges.push(`
              <span class="inline-flex items-center gap-1 font-mono text-[10px] font-bold ${remColor}">
                <span>${src.shortLabel}</span>
                <span>${remaining}/${daily}</span>
              </span>
            `);
          }
        });

        const slotBadgeHtml = sourceBadges.length > 0
          ? `<div class="flex items-center gap-1.5 flex-wrap">${sourceBadges.join('<span class="text-slate-600 font-normal">•</span>')}</div>`
          : `<span class="font-mono text-[10px] text-slate-500">No Slots</span>`;

        const cardsHtml = lvlSpells.map(sp => {
          const srcKey = sp._spellSource || (typeof getSpellSlotSource === 'function' ? getSpellSlotSource(sp) : 'spontaneous');
          const isActive = (sp.name === activeName) && (!activeSource || srcKey === activeSource);
          const params = getSpellCriticalParams(sp);

          // Live armed metamagic preview (Sprint E5 — Epic A)
          const rawArmed = rawArmedForList;
          const isSpontCard = srcKey === 'spontaneous';
          const cardArmed = rawArmed.filter(a => a && (isSpontCard || a.kind === 'rod' || a.kind === 'sudden'));
          const cardMm = (cardArmed.length > 0 && typeof RuleEngine !== 'undefined' && typeof RuleEngine.resolveMetamagic === 'function')
            ? RuleEngine.resolveMetamagic(sp, character, { armedMetamagic: cardArmed, isSpontaneous: isSpontCard, castTimeCatalog: cachedCastTimeCatalog })
            : null;
          let mmBlockedReason = '';
          let mmPreviewPill = '';
          if (cardMm) {
            const effSlotLvl = cardMm.effectiveSlotLevel;
            const srcObj = sources.find(s => s.key === srcKey);
            const effSlotRec = srcObj ? (srcObj.slots || []).find(item => Number(item.level) === effSlotLvl) : null;
            const effRem = effSlotRec ? Math.max(0, (Number(effSlotRec.daily) || 0) - (Number(effSlotRec.used) || 0)) : 0;
            if (!cardMm.isValid) {
              if (cardMm.rodLevelExceeded) mmBlockedReason = 'Rod Max Lvl';
              else if (cardMm.exceedsMaxLevel) mmBlockedReason = `>L${rulesetMaxSpellLvl} (L${effSlotLvl})`;
              else if (cardMm.hasDuplicateTransform) mmBlockedReason = 'Dup. Meta';
              else if (cardMm.chargesExhausted) mmBlockedReason = '0 Uses';
              else mmBlockedReason = 'Invalid';
            } else if (effSlotLvl > 0 && effRem <= 0) {
              mmBlockedReason = `No L${effSlotLvl} Slot`;
            }
            if (mmBlockedReason) {
              mmPreviewPill = `<span class="text-[10px] font-mono font-bold px-1 rounded bg-rose-950/90 text-rose-300 border border-rose-700/70 shrink-0">${UI.escapeHtml(mmBlockedReason)}</span>`;
            } else {
              const parts = [];
              if (effSlotLvl !== lvl) parts.push(`L${effSlotLvl}`);
              if (cardMm.saveDcDelta > 0) parts.push(`+${cardMm.saveDcDelta} DC`);
              if (cardMm.castAction === 'Swift Action') parts.push('Swift');
              else if (cardMm.castAction === 'Full-Round Action') parts.push('Full-Rd');
              if (parts.length === 0) parts.push('Meta');
              mmPreviewPill = `<span class="text-[10px] font-mono font-bold px-1 rounded bg-purple-950/90 text-purple-200 border border-purple-600/70 shrink-0">${UI.escapeHtml(parts.join(' • '))}</span>`;
            }
          }

          let srcBadgeLabel = 'Spont.';
          let srcBadgeClass = 'bg-purple-950/80 text-purple-300 border-purple-700/60';
          let titleColorClass = isActive
            ? 'text-purple-200 font-extrabold'
            : 'text-purple-300 font-bold group-hover:text-purple-200';
          let activeBorder = isActive
            ? 'border-purple-500 bg-purple-950/70 shadow-md shadow-purple-950/50 ring-1 ring-purple-500/60'
            : 'border-slate-800 bg-slate-900/80 hover:border-purple-700/80';

          if (srcKey === 'prepared') {
            srcBadgeLabel = 'Prep.';
            srcBadgeClass = 'bg-sky-950/80 text-sky-300 border-sky-700/60';
            titleColorClass = isActive
              ? 'text-sky-200 font-extrabold'
              : 'text-sky-300 font-bold group-hover:text-sky-200';
            activeBorder = isActive
              ? 'border-sky-500 bg-sky-950/70 shadow-md shadow-sky-950/50 ring-1 ring-sky-500/60'
              : 'border-slate-800 bg-slate-900/80 hover:border-sky-700/80';
          } else if (srcKey === 'divine') {
            srcBadgeLabel = 'Divine';
            srcBadgeClass = 'bg-amber-950/80 text-amber-300 border-amber-700/60';
            titleColorClass = isActive
              ? 'text-amber-200 font-extrabold'
              : 'text-amber-300 font-bold group-hover:text-amber-200';
            activeBorder = isActive
              ? 'border-amber-500 bg-amber-950/70 shadow-md shadow-amber-950/50 ring-1 ring-amber-500/60'
              : 'border-slate-800 bg-slate-900/80 hover:border-amber-700/80';
          }

          const attrName = String(sp.name || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;');
          const reorderControls = window.spellReorderModeActive ? `
            <div class="flex items-center gap-1 shrink-0" data-action="combat:noop-stop">
              <button type="button" data-action="combat:move-category-spell" data-cat="${activeCat}" data-spell-name="${attrName}" data-delta="-1" class="w-5 h-5 rounded bg-slate-800 hover:bg-slate-700 text-amber-300 font-bold flex items-center justify-center text-[10px] cursor-pointer">◀</button>
              <button type="button" data-action="combat:move-category-spell" data-cat="${activeCat}" data-spell-name="${attrName}" data-delta="1" class="w-5 h-5 rounded bg-slate-800 hover:bg-slate-700 text-amber-300 font-bold flex items-center justify-center text-[10px] cursor-pointer">▶</button>
            </div>
          ` : '';

          let bottomRightHtml = '';
          let hasSpontBtn = false;
          if (reorderControls) {
            bottomRightHtml = reorderControls;
          } else {
            const rawProfile = (srcKey === 'divine' && typeof RuleEngine !== 'undefined' && typeof RuleEngine.resolveDivineSpontaneousProfile === 'function')
              ? RuleEngine.resolveDivineSpontaneousProfile(character)
              : null;
            const energyPolicy = (srcKey === 'divine' && typeof resolveClericEnergyPolicy === 'function')
              ? resolveClericEnergyPolicy(character)
              : null;
            const convType = (rawProfile && rawProfile.canConvert)
              ? ((rawProfile.conversionType === 'sna' || rawProfile.conversionType === 'rejuvenation' || rawProfile.conversionType === 'domain')
                ? rawProfile.conversionType
                : ((energyPolicy && energyPolicy.forcedMode) || rawProfile.conversionType))
              : null;
            const divCl = (typeof getDivineCasterInfo === 'function') ? (getDivineCasterInfo().cl || 5) : (Number(character?.spellcasting?.cl) || Number(character?.level) || 5);
            const spontCandidate = (srcKey === 'divine' && convType && !sp.isDomainSpell && typeof getClericSpontaneousSpellInfo === 'function')
              ? getClericSpontaneousSpellInfo(lvl, divCl, convType)
              : null;
            const isAlreadyTarget = convType === 'sna'
              ? /^summon nature'?s ally\b/i.test((sp.name || '').trim())
              : (convType === 'domain'
                ? Boolean(spontCandidate && (sp.name || '').toLowerCase().trim() === (spontCandidate.name || '').toLowerCase().trim())
                : (convType === 'rejuvenation'
                  ? false
                  : (convType === 'inflict'
                    ? /^(inflict|mass inflict)\b/i.test((sp.name || '').trim())
                    : /^(cure|mass cure)\b/i.test((sp.name || '').trim()))));
            const spontInfo = isAlreadyTarget ? null : spontCandidate;

            if (spontInfo) {
              hasSpontBtn = true;
              const btnColorCls = convType === 'inflict'
                ? 'bg-rose-950/90 hover:bg-rose-800 text-rose-300 hover:text-white border-rose-600/80'
                : (convType === 'domain'
                  ? 'bg-amber-950/90 hover:bg-amber-800 text-amber-300 hover:text-white border-amber-500/80'
                  : 'bg-emerald-950/90 hover:bg-emerald-800 text-emerald-300 hover:text-white border-emerald-600/80');
              const shortText = spontInfo.compactLabel || spontInfo.shortLabel;
              const srcLabel = (convType === 'sna' || convType === 'rejuvenation') ? 'Druid' : 'Cleric';
              bottomRightHtml = `<button type="button" data-action="combat:cast-cleric-spontaneous" data-spell-name="${attrName}" data-level="${lvl}" data-instance-id="${UI.escapeAttr(sp.instanceId || '')}" class="px-1.5 py-0.5 rounded border ${btnColorCls} font-mono font-bold text-[10px] leading-none inline-flex items-center justify-center gap-0.5 shrink-0 cursor-pointer transition shadow-sm" title="${srcLabel} Spontaneous Conversion: Convert '${UI.escapeAttr(sp.name)}' into '${UI.escapeAttr(spontInfo.name)}' (${UI.escapeAttr(spontInfo.formula || spontInfo.castingTime || 'Standard Action')})"><span>${spontInfo.icon}</span><span>${UI.escapeHtml(shortText)}</span></button>`;
            } else if (params.save && params.save !== 'None') {
              bottomRightHtml = `<span class="truncate shrink-0 font-mono text-[10px] text-slate-500">${UI.escapeHtml(params.save)}</span>`;
            }
          }

          const bottomActionText = String(cardMm && !mmBlockedReason ? UI.escapeHtml(cardMm.castAction || '') : UI.escapeHtml(params.action || '')).trim();
          const centerSpontRow = hasSpontBtn;

          return `
            <div data-action="combat:select-spell-direct"
                 data-spell-name="${attrName}"
                 data-source-key="${srcKey}"
                 data-spell-hover-name="${attrName}"
                 data-spell-hover-source="${srcKey}"
                 class="p-2 rounded-xl border ${activeBorder} ${mmBlockedReason ? 'opacity-60' : ''} transition flex flex-col justify-between cursor-pointer min-h-[58px] group relative select-none">
              <div class="flex items-center justify-between w-full gap-1">
                <div class="flex items-center gap-1 min-w-0">
                  <span class="text-[10px] font-mono font-bold px-1 rounded border uppercase tracking-wider shrink-0 ${srcBadgeClass}">${srcBadgeLabel}</span>
                  <span class="text-[10px] font-mono text-slate-300 font-bold uppercase truncate">${UI.escapeHtml(params.school || (sp.level === 0 ? 'Cantrip' : 'Lvl ' + sp.level))}</span>
                </div>
                ${mmPreviewPill || (params.dice ? `<span class="text-[10px] text-slate-200 font-mono font-bold shrink-0 truncate">${params.dice}</span>` : '')}
              </div>
              <div class="text-[11px] ${titleColorClass} truncate my-0.5">
                ${UI.escapeHtml(sp.name)}
              </div>
              <div class="flex items-center ${centerSpontRow ? 'justify-center' : 'justify-between'} w-full text-[10px] text-slate-400 mt-0.5 gap-1">
                ${centerSpontRow ? '' : `<span class="truncate">${bottomActionText}</span>`}
                ${bottomRightHtml}
              </div>
            </div>
          `;
        }).join('');

        return `
          <div class="space-y-1.5">
            <div class="bg-gradient-to-r ${theme ? theme.headerGradient : 'from-slate-900 via-slate-950 to-transparent'} border-y ${theme ? theme.border : 'border-slate-800'} px-2 py-1 rounded-md flex items-center justify-between text-[10px] font-black select-none">
              <div class="flex items-center gap-2 min-w-0">
                <span class="w-2.5 h-2.5 rounded-full ${theme ? theme.dot : 'bg-purple-400'} shrink-0"></span>
                <span class="${theme ? theme.text : 'text-slate-200'} uppercase tracking-wider font-extrabold text-[10px] truncate">${lvlTitle}</span>
                <span class="text-[10px] text-slate-400 font-normal shrink-0">${dcText}</span>
              </div>
              <div class="shrink-0 ml-1.5">
                ${slotBadgeHtml}
              </div>
            </div>
            <div class="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              ${cardsHtml}
            </div>
          </div>
        `;
      }).join('');
    }

    function selectCombatSpellDirect(spellName, sourceKey, instanceId = '') {
      window.currentSelectedCombatSpellName = spellName;
      if (sourceKey) window.currentSelectedCombatSpellSource = sourceKey;
      _selectedCombatSpellInstanceId = instanceId || '';
      hideSpellHoverTooltip();
      const select = document.getElementById('combat-active-spell-select');
      if (select) select.value = spellName;
      if (!_isCalmCombatOwned()) {
        renderCombatCategorySpells();
        recalculateCombatSpell();
      } else {
        if (window.Sheet && window.Sheet.bus && typeof window.Sheet.bus.emit === 'function') {
          window.Sheet.bus.emit(['spells'], { source: 'combat:selectSpell' });
        }
        if (window.Sheet && window.Sheet.play && typeof window.Sheet.play.scheduleRender === 'function') {
          window.Sheet.play.scheduleRender({ dirty: ['spells'] });
        }
      }
    }

    function populateCombatSpells() {
      const select = document.getElementById('combat-active-spell-select');
      if (!select) return;

      const currentVal = window.currentSelectedCombatSpellName || select.value;
      select.innerHTML = '';

      const activeCat = window.currentActiveCombatSpellCategory || 'offense_spell';
      const allSpells = getAllCharacterCombatSpells();
      const categorySpells = allSpells.filter(sp => getSpellEffectiveCategory(sp) === activeCat);

      if (categorySpells.length === 0) {
        const opt = document.createElement('option');
        opt.value = '';
        const catLabels = { offense_spell: 'Offensive Spells', spell_control: 'Control Spells', spell_support: 'Support Spells' };
        opt.textContent = `-- No Spells in Category (${catLabels[activeCat] || activeCat}) --`;
        select.appendChild(opt);
        return;
      }

      let hasMatch = false;
      const srcLabels = { spontaneous: 'Spont.', prepared: 'Prep.', divine: 'Divine' };
      categorySpells.forEach(sp => {
        const opt = document.createElement('option');
        opt.value = sp.name;
        const srcTag = srcLabels[sp._spellSource] || 'Spell';
        opt.textContent = `[${srcTag} Lvl ${sp.level}] ${sp.name} (${sp.school || 'Spell'})`;
        if (sp.name === currentVal) {
          opt.selected = true;
          hasMatch = true;
        }
        select.appendChild(opt);
      });

      if (!hasMatch && categorySpells.length > 0) {
        select.value = categorySpells[0].name;
        window.currentSelectedCombatSpellName = categorySpells[0].name;
        window.currentSelectedCombatSpellSource = categorySpells[0]._spellSource;
        _selectedCombatSpellInstanceId = categorySpells[0].instanceId || '';
      }
    }

    function onCombatSpellChange() {
      const select = document.getElementById('combat-active-spell-select');
      if (select && select.value) {
        window.currentSelectedCombatSpellName = select.value;
        _selectedCombatSpellInstanceId = '';
      }
      renderCombatCategorySpells();
      recalculateCombatSpell();
    }

    function getSelectedCombatSpell() {
      const activeCat = window.currentActiveCombatSpellCategory || 'offense_spell';
      const allSpells = getAllCharacterCombatSpells();
      const categorySpells = allSpells.filter(sp => getSpellEffectiveCategory(sp) === activeCat);

      const selName = window.currentSelectedCombatSpellName || (document.getElementById('combat-active-spell-select')?.value);
      const selSrc = window.currentSelectedCombatSpellSource;
      const selInst = _selectedCombatSpellInstanceId;
      if (selName) {
        if (selInst) {
          const exactInst = allSpells.find(s =>
            s &&
            s.instanceId === selInst &&
            s.name === selName &&
            (!selSrc || s._spellSource === selSrc || getSpellSlotSource(s) === selSrc)
          );
          if (exactInst) return exactInst;
        }
        if (selSrc) {
          const match = allSpells.find(s => s.name === selName && (s._spellSource === selSrc || getSpellSlotSource(s) === selSrc) && !(s.isCast || s.cast))
            || allSpells.find(s => s.name === selName && (s._spellSource === selSrc || getSpellSlotSource(s) === selSrc));
          if (match) return match;
        }
        const found = allSpells.find(s => s.name === selName && !(s.isCast || s.cast)) || allSpells.find(s => s.name === selName);
        if (found) return found;
      }
      return categorySpells[0] || allSpells[0] || null;
    }

    function toggleSpellReorderMode() {
      window.spellReorderModeActive = !window.spellReorderModeActive;
      const btnText = document.getElementById('spell-reorder-btn-text');
      const btn = document.getElementById('btn-spell-reorder-toggle');
      if (btnText) btnText.textContent = window.spellReorderModeActive ? 'Done ✓' : 'Reorder';
      if (btn) {
        if (window.spellReorderModeActive) {
          btn.className = 'ui-btn-xs h-6 text-[10px] text-emerald-300 bg-emerald-950/70 hover:bg-emerald-900 font-bold flex items-center gap-1 cursor-pointer px-2 rounded-md border border-emerald-600 transition';
        } else {
          btn.className = 'ui-btn-xs h-6 text-[10px] text-amber-400 hover:text-amber-200 font-bold flex items-center gap-1 cursor-pointer bg-slate-900 hover:bg-slate-800 px-2 rounded-md border border-slate-800 transition';
        }
      }
      renderCombatCategorySpells();
    }

    function moveCategorySpellOrder(category, spellName, delta, event) {
      if (event && event.stopPropagation) event.stopPropagation();
      if (!character) return;
      if (!character.tactical) character.tactical = {};
      if (!character.tactical.spellOrder) character.tactical.spellOrder = {};

      const allSpells = getAllCharacterCombatSpells();
      let categorySpells = allSpells.filter(sp => getSpellEffectiveCategory(sp) === category);

      let orderList = Array.isArray(character.tactical.spellOrder[category])
        ? character.tactical.spellOrder[category].slice()
        : categorySpells.map(s => s.name);

      categorySpells.forEach(s => {
        if (!orderList.includes(s.name)) orderList.push(s.name);
      });

      const idx = orderList.indexOf(spellName);
      if (idx === -1) return;
      const targetIdx = idx + delta;
      if (targetIdx < 0 || targetIdx >= orderList.length) return;

      const item = orderList.splice(idx, 1)[0];
      orderList.splice(targetIdx, 0, item);

      character.tactical.spellOrder[category] = orderList;
      saveStateToStorage(false);
      renderCombatCategorySpells();
    }

    // --- 2. SPELL TACTICAL MODIFIERS ENGINE (TIER 2 - 3x3 GRID, Sprint E5 Epic A) ---
    function getActiveCombatSpellDiscipline() {
      const sel = typeof getSelectedCombatSpell === 'function' ? getSelectedCombatSpell() : null;
      if (sel) {
        return sel._spellSource || (typeof getSpellSlotSource === 'function' ? getSpellSlotSource(sel) : 'spontaneous');
      }
      const sources = typeof getAvailableSpellSlotSources === 'function' ? getAvailableSpellSlotSources(true) : [];
      if (sources.some(s => s.key === 'spontaneous' && (s.slots || []).some(sl => Number(sl.daily) > 0))) return 'spontaneous';
      if (sources.some(s => s.key === 'prepared' && (s.slots || []).some(sl => Number(sl.daily) > 0))) return 'prepared';
      if (sources.some(s => s.key === 'divine' && (s.slots || []).some(sl => Number(sl.daily) > 0))) return 'divine';
      return 'spontaneous';
    }

    function getSpellTacticalModifiers() {
      if (!character) return [];
      const modifiers = [];
      const seen = new Set();

      // 1. Canonical V3 Cast-Time Metamagic (Slot Feats for Spontaneous, Metamagic Rods & Sudden Metamagic for all)
      const activeDisc = getActiveCombatSpellDiscipline();
      const selSpell = typeof getSelectedCombatSpell === 'function' ? getSelectedCombatSpell() : null;
      const selSpellLvl = selSpell ? (Number(selSpell.level) || 0) : null;
      if (typeof RuleEngine !== 'undefined' && typeof RuleEngine.listCastTimeMetamagic === 'function') {
        const castTimeList = RuleEngine.listCastTimeMetamagic(character, {
          discipline: activeDisc,
          spellLevel: selSpellLvl,
          includeIneligible: true
        });
        castTimeList.forEach(entry => {
          if (!entry) return;
          // Prepared / Divine: hide slot-based metamagic feats (applied at preparation per RAW PHB p.88)
          if ((activeDisc === 'prepared' || activeDisc === 'divine') && entry.kind === 'feat') return;
          const low = String(entry.name || entry.id || '').toLowerCase().trim();
          seen.add(low);
          modifiers.push(entry);
        });
      }

      // 2. Any Feat, Special Ability, or Buff pinned with ANY spell pin (non-metamagic custom pins)
      const spellCatKeys = ['offense_spell', 'spell_control', 'spell_support'];
      const allPins = typeof getAllCombatPins === 'function' ? getAllCombatPins() : [];

      allPins.forEach(p => {
        if (!p || !p.name) return;
        const low = p.name.toLowerCase().trim();
        if (seen.has(low)) return;

        const target = typeof resolvePinTarget === 'function' ? resolvePinTarget(p) : (p.pinTarget || '');
        if (!spellCatKeys.includes(target)) return;
        if (p.sourceType === 'Spell' || p.type === 'Spell') return;

        seen.add(low);
        const catBadge = target === 'offense_spell' ? '⚔️ Offense' : (target === 'spell_control' ? '🕸️ Control' : '✨ Support');
        const badgeText = p.badge || catBadge;
        const descText = p.desc || p.benefit || p.notes || `${p.sourceType || 'Ability'} Modifier`;

        modifiers.push({
          id: `pin_${p.name.replace(/\s+/g, '_')}`,
          key: `pin_${low}`,
          name: p.name,
          sourceType: p.sourceType || 'Feat',
          slotDiff: Number(p.slotDiff) || 0,
          desc: descText,
          badge: badgeText,
          color: target === 'offense_spell' ? 'purple' : (target === 'spell_control' ? 'amber' : 'emerald'),
          tag: `${p.name} (Active)`,
          pinTarget: target,
          eligible: true,
          rawPin: p
        });
      });

      return modifiers;
    }

    function isSpellCockpitModifierActive(mod) {
      if (!character || !mod) return false;
      if (mod.isMetamagic) {
        const armed = Array.isArray(character?.tactical?.armedMetamagic) ? character.tactical.armedMetamagic : [];
        return armed.some(a => a && a.id === mod.id);
      }
      if (!character.tactical) character.tactical = {};
      if (!character.tactical.activeSpellModifiers) character.tactical.activeSpellModifiers = {};
      const activeDict = character.tactical.activeSpellModifiers;

      if (activeDict[mod.id] !== undefined) return Boolean(activeDict[mod.id]);
      if (mod.key && activeDict[mod.key] !== undefined) return Boolean(activeDict[mod.key]);
      if (activeDict[mod.name] !== undefined) return Boolean(activeDict[mod.name]);
      if (mod.rawPin && mod.rawPin.active !== undefined) return Boolean(mod.rawPin.active);
      return false;
    }

    function getActiveSpellTacticalModifiers() {
      const all = getSpellTacticalModifiers();
      return all.filter(m => isSpellCockpitModifierActive(m));
    }

    function toggleSpellCockpitModifier(modId, event) {
      if (event && event.stopPropagation) event.stopPropagation();
      if (!character) return;
      if (!character.tactical) character.tactical = {};

      const allMods = getSpellTacticalModifiers();
      const mod = allMods.find(m => m.id === modId || m.key === modId || m.name === modId);
      if (!mod) return;

      // Canonical V3 Cast-Time Metamagic path -> CharStore.dispatch('combat/toggleArmedMetamagic')
      if (mod.isMetamagic) {
        const isCurrentlyArmed = isSpellCockpitModifierActive(mod);
        if (!isCurrentlyArmed && mod.eligible === false) {
          showDiceTopToast({
            icon: '⚠️',
            title: mod.name,
            breakdown: mod.ineligibleReason || 'Cannot be applied right now.',
            total: 'Locked'
          });
          return;
        }
        const curSpell = typeof getSelectedCombatSpell === 'function' ? getSelectedCombatSpell() : null;
        const curLvl = curSpell ? (Number(curSpell.level) || 0) : 0;
        if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
          CharStore.dispatch({
            type: 'combat/toggleArmedMetamagic',
            payload: {
              id: mod.id,
              baseLevel: curLvl,
              discipline: getActiveCombatSpellDiscipline()
            },
            meta: { label: `Toggle Metamagic (${mod.name})` }
          });
          const out = CharStore.getLastOutcome();
          if (out && out.status === 'max_one_rod_per_spell') {
            showDiceTopToast({
              icon: '🪄',
              title: 'Max 1 Metamagic Rod Per Spell',
              breakdown: 'Only one Metamagic Rod may be applied to a spell.',
              total: 'Limit'
            });
            return;
          }
          if (out && out.status === 'duplicate_metamagic_transform') {
            showDiceTopToast({
              icon: '✨',
              title: 'Duplicate Metamagic Effect',
              breakdown: `Another modifier with the '${out.transform}' effect is already armed.`,
              total: 'Conflict'
            });
            return;
          }
          if (out && out.status === 'charges_exhausted') {
            showDiceTopToast({
              icon: '⚠️',
              title: 'No Uses Remaining',
              breakdown: `${mod.name} has no daily uses remaining until Long Rest.`,
              total: '0 Left'
            });
            return;
          }
        }
        if (!_isCalmCombatOwned()) {
          renderSpellTacticalModifiers();
          renderCombatCategorySpells();
          recalculateCombatSpell();
        } else {
          if (window.Sheet && window.Sheet.bus && typeof window.Sheet.bus.emit === 'function') {
            window.Sheet.bus.emit(['spells'], { source: 'combat:metamagicMod' });
          }
          if (window.Sheet && window.Sheet.play && typeof window.Sheet.play.scheduleRender === 'function') {
            window.Sheet.play.scheduleRender({ dirty: ['spells'] });
          }
        }
        return;
      }

      if (!character.tactical.activeSpellModifiers) character.tactical.activeSpellModifiers = {};
      const currentActive = isSpellCockpitModifierActive(mod);
      const nextActive = !currentActive;

      character.tactical.activeSpellModifiers[mod.id] = nextActive;
      if (mod.key) character.tactical.activeSpellModifiers[mod.key] = nextActive;
      character.tactical.activeSpellModifiers[mod.name] = nextActive;

      if (mod.rawPin) {
        mod.rawPin.active = nextActive;
      }
      const allPins = typeof getAllCombatPins === 'function' ? getAllCombatPins() : [];
      const matchingPin = allPins.find(p => p && (p.name.toLowerCase().trim() === mod.name.toLowerCase().trim() || p.id === mod.id));
      if (matchingPin) {
        matchingPin.active = nextActive;
      }

      if (Array.isArray(character.tacticalRiders)) {
        const matchingActiveMod = character.tacticalRiders.find(m => m && m.name && m.name.toLowerCase().trim() === mod.name.toLowerCase().trim());
        if (matchingActiveMod) {
          matchingActiveMod.active = nextActive;
        }
      }

      saveStateToStorage(false);
      if (!_isCalmCombatOwned()) {
        renderSpellTacticalModifiers();
        recalculateCombatSpell();
      } else {
        if (window.Sheet && window.Sheet.bus && typeof window.Sheet.bus.emit === 'function') {
          window.Sheet.bus.emit(['spells'], { source: 'combat:spellMod' });
        }
        if (window.Sheet && window.Sheet.play && typeof window.Sheet.play.scheduleRender === 'function') {
          window.Sheet.play.scheduleRender({ dirty: ['spells'] });
        }
      }
    }

    function adjustArmedHeightenLevel(modId, delta, event) {
      if (event && event.stopPropagation) event.stopPropagation();
      if (!character || typeof CharStore === 'undefined' || typeof CharStore.dispatch !== 'function') return;
      const armed = Array.isArray(character?.tactical?.armedMetamagic) ? character.tactical.armedMetamagic : [];
      const hit = armed.find(a => a && (a.id === modId || a.transform === 'heighten'));
      if (!hit) return;
      const maxSpellLvl = Number(typeof RuleEngine !== 'undefined' && RuleEngine.rulesets?.dnd35?.metamagicRules?.maxSpellLevel) || 9;
      const curSpell = typeof getSelectedCombatSpell === 'function' ? getSelectedCombatSpell() : null;
      const baseLvl = curSpell ? (Number(curSpell.level) || 0) : 0;
      const minLvl = Math.min(maxSpellLvl, Math.max(1, baseLvl + 1));
      const curTarget = Number(hit.heightenTo) || minLvl;
      const nextTarget = Math.min(maxSpellLvl, Math.max(minLvl, curTarget + Number(delta || 0)));
      if (nextTarget === curTarget) return;
      CharStore.dispatch({
        type: 'combat/setArmedHeighten',
        payload: { id: hit.id, heightenTo: nextTarget, baseLevel: baseLvl },
        meta: { label: `Heighten Level -> L${nextTarget}` }
      });
      renderSpellTacticalModifiers();
      renderCombatCategorySpells();
      recalculateCombatSpell();
    }

    function toggleSpellModifiersGridExpanded() {
      window.spellModifiersExpanded = !window.spellModifiersExpanded;
      renderSpellTacticalModifiers();
    }

    function triggerDivineChannelingFeat(featKey) {
      if (!character || typeof RuleEngine === 'undefined' || typeof RuleEngine.getTurnUndeadAndDomainPowers !== 'function') return;
      if (!character.spellcasting) character.spellcasting = {};
      if (!Array.isArray(character.buffs)) character.buffs = [];

      const buffId = `buf_feat_${featKey}`;
      const existingBuff = character.buffs.find(b => b && b.id === buffId);
      if (existingBuff && existingBuff.active) {
        existingBuff.active = false;
        saveStateToStorage(true);
        renderAll();
        showDiceTopToast({
          icon: '✨',
          title: `${existingBuff.name} Deactivated`,
          breakdown: 'Divine channeling effect ended.',
          total: 'Off'
        });
        return;
      }

      const info = RuleEngine.getTurnUndeadAndDomainPowers(character);
      const maxTurns = info.maxDailyTurns || 0;
      const usedTurns = Math.max(0, Number(character.spellcasting.turnUndeadUsed) || 0);
      if (!info.hasTurnUndead || usedTurns >= maxTurns) {
        showDiceTopToast({
          icon: '⚠️',
          title: 'No Turn/Rebuke Uses Remaining',
          breakdown: `Requires 1 Turn/Rebuke Undead attempt (${Math.max(0, maxTurns - usedTurns)}/${maxTurns} remaining).`,
          total: '0 Left'
        });
        return;
      }

      character.spellcasting.turnUndeadUsed = usedTurns + 1;
      const chaMod = Math.max(1, Math.floor(((Number(character?.abilities?.cha) || 10) - 10) / 2));
      const halfLvl = Math.max(1, Math.floor((Number(character?.level) || 1) / 2));

      let buffObj = null;
      if (featKey === 'divine_might') {
        buffObj = {
          id: buffId,
          schemaVersion: 3,
          name: 'Divine Might',
          active: true,
          source: 'Divine Feat',
          duration: '1 Round',
          durationText: '1 Round',
          initialDuration: '1 Round',
          rounds: 1,
          initialRounds: 1,
          effects: [{ type: 'stat', targets: ['damage.melee'], mode: 'flat', value: chaMod, btype: 'Sacred' }],
          summary: `+${chaMod} Sacred bonus to weapon damage rolls for 1 full round.`,
          description: `Spend 1 Turn/Rebuke attempt as a free action to add your Charisma bonus (+${chaMod}) to weapon damage for 1 full round.`
        };
        if (typeof consumeActionEconomy === 'function') consumeActionEconomy('free', 'Divine Might');
      } else if (featKey === 'divine_vengeance') {
        buffObj = {
          id: buffId,
          schemaVersion: 3,
          name: 'Divine Vengeance',
          active: true,
          source: 'Divine Feat',
          duration: '1 Round',
          durationText: '1 Round',
          initialDuration: '1 Round',
          rounds: 1,
          initialRounds: 1,
          effects: [{ type: 'roll', kind: 'Damage', dice: '2d6', dmgType: 'Sacred (vs. Undead)', crit: false }],
          summary: '+2d6 Sacred energy damage on melee attacks against undead for 1 round.',
          description: 'Spend 1 Turn Undead attempt to add 2d6 sacred energy damage to melee attacks against undead until the end of your next action.'
        };
        if (typeof consumeActionEconomy === 'function') consumeActionEconomy('free', 'Divine Vengeance');
      } else if (featKey === 'divine_shield') {
        buffObj = {
          id: buffId,
          schemaVersion: 3,
          name: 'Divine Shield',
          active: true,
          source: 'Divine Feat',
          duration: `${halfLvl} Rounds`,
          durationText: `${halfLvl} Rounds`,
          initialDuration: `${halfLvl} Rounds`,
          rounds: halfLvl,
          initialRounds: halfLvl,
          effects: [{ type: 'stat', targets: ['ac.shield'], mode: 'flat', value: chaMod, btype: 'Sacred' }],
          summary: `+${chaMod} Sacred bonus to Shield AC for ${halfLvl} rounds.`,
          description: `Spend 1 Turn/Rebuke attempt as a standard action to add your Charisma bonus (+${chaMod}) to your shield's AC bonus for ${halfLvl} rounds.`
        };
        if (typeof consumeActionEconomy === 'function') consumeActionEconomy('standard', 'Divine Shield');
      }

      if (buffObj) {
        const idx = character.buffs.findIndex(b => b && b.id === buffId);
        if (idx !== -1) character.buffs[idx] = buffObj;
        else character.buffs.push(buffObj);

        saveStateToStorage(true);
        renderAll();
        showDiceTopToast({
          icon: '☀️',
          title: `${buffObj.name} Activated (-1 Turn Use)`,
          breakdown: `${buffObj.summary} • Turn Uses Left: ${Math.max(0, maxTurns - usedTurns - 1)}/${maxTurns}`,
          total: 'Active'
        });
      }
    }

    function renderSpellTacticalModifiers() {
      const container = document.getElementById('combat-spell-modifiers-dynamic-grid');
      if (!container) return;

      const modifiers = getSpellTacticalModifiers();
      const currentSpell = getSelectedCombatSpell();
      const currentLvl = currentSpell ? (Number(currentSpell.level) || 0) : 0;

      // Calculate SR bonus for SR check card (V3 derived)
      const cl = getEffectiveSpellCasterLevel(currentSpell);
      const srBonusFromFeats = getDerivedSpellPenetrationBonus();
      const totalSrBonus = cl + srBonusFromFeats;

      // 1. Defensive Casting Checkbox State
      const isDefensiveActive = Boolean(character?.tactical?.defensiveCastingActive);

      // Card 1: Defensive Casting (Fixed Item 1 - Glow Card Toggle)
      const defCardHtml = `
        <div data-action="combat:toggle-defensive-casting"
             data-combat-tooltip="defensiveCast"
             data-tooltip-cat="spell"
             class="relative ${isDefensiveActive ? 'border-2 border-indigo-400 bg-indigo-950 text-white shadow-[0_0_12px_rgba(129,140,248,0.35)] ring-1 ring-indigo-400/30' : 'border border-slate-800 bg-slate-900 text-slate-300 hover:border-indigo-500/60'} rounded-lg p-1.5 transition flex flex-col justify-between text-center select-none min-h-[64px] group cursor-pointer">
          <div class="flex items-center justify-center px-0.5 text-[10px] leading-none shrink-0 w-full">
            <span class="text-[10px] font-mono ${isDefensiveActive ? 'text-indigo-300 font-bold' : 'text-slate-500'} truncate max-w-[75px]">Action</span>
          </div>
          <div class="flex-1 flex flex-col justify-center items-center px-0.5 my-auto">
            <div class="text-[10px] ${isDefensiveActive ? 'font-black text-white' : 'font-bold text-indigo-400'} leading-tight truncate w-full">Defensive Cast</div>
            <div class="text-[10px] ${isDefensiveActive ? 'text-indigo-200 font-bold' : 'text-slate-400'} font-mono mt-1" id="defensive-casting-dc-hint">DC ${15 + currentLvl} • No AoO</div>
          </div>
        </div>
      `;

      // Card 2: Spell Resistance Check Button (Fixed Item 2 - Aligned 64px)
      const srCardHtml = `
        <button type="button" data-action="combat:roll-sr-check"
                data-combat-tooltip="srCheck"
                data-tooltip-cat="spell"
                class="relative border border-slate-800 bg-slate-900 text-slate-300 hover:border-purple-500/60 rounded-lg p-1.5 transition flex flex-col justify-between text-center select-none min-h-[64px] group cursor-pointer w-full">
          <div class="flex items-center justify-center px-0.5 text-[10px] leading-none shrink-0 w-full">
            <span class="text-[10px] font-mono text-purple-400 font-bold truncate max-w-[75px]">Check</span>
          </div>
          <div class="flex-1 flex flex-col justify-center items-center px-0.5 my-auto">
            <div class="text-[10px] font-bold text-purple-300 group-hover:text-white leading-tight truncate w-full">
              <span class="mr-0.5 text-[10px]">⚡</span>Roll SR Check
            </div>
            <div class="text-[10px] text-amber-400 font-mono font-bold mt-1">1d20 + ${totalSrBonus} vs SR</div>
          </div>
        </button>
      `;

      // Card 3+: Turn / Rebuke Undead, Elemental Turning, Active Domain Granted Powers & [Divine] Channeling Feats
      const channelAndDomainCards = [];
      const turnDomainInfo = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getTurnUndeadAndDomainPowers === 'function')
        ? RuleEngine.getTurnUndeadAndDomainPowers(character)
        : { hasTurnUndead: false, activeDomainPowers: [], elementalTurningPools: [] };

      if (turnDomainInfo.hasTurnUndead) {
        const turnUsed = Math.max(0, Number(character?.spellcasting?.turnUndeadUsed) || 0);
        const turnMax = turnDomainInfo.maxDailyTurns || 0;
        const turnRem = Math.max(0, turnMax - turnUsed);
        const spontProfile = (typeof getDivineSpontaneousProfile === 'function')
          ? getDivineSpontaneousProfile(character)
          : ((typeof RuleEngine !== 'undefined' && typeof RuleEngine.resolveDivineSpontaneousProfile === 'function')
            ? RuleEngine.resolveDivineSpontaneousProfile(character)
            : null);
        const isRebuke = spontProfile
          ? spontProfile.isRebuke
          : (((typeof resolveClericEnergyPolicy === 'function' ? resolveClericEnergyPolicy(character)?.forcedMode : null) || character?.spellcasting?.clericSpontaneousMode || 'cure') === 'inflict');
        const borderCls = turnRem > 0
          ? (isRebuke ? 'border-slate-800 bg-slate-900 text-slate-300 hover:border-rose-500/70' : 'border-slate-800 bg-slate-900 text-slate-300 hover:border-amber-500/70')
          : 'border-slate-800/60 bg-slate-950/60 text-slate-500 opacity-60';
        const badgeCls = turnRem > 0
          ? (isRebuke ? 'text-rose-400 font-bold' : 'text-amber-400 font-bold')
          : 'text-slate-500';
        const titleCls = turnRem > 0
          ? (isRebuke ? 'text-rose-300 group-hover:text-white' : 'text-amber-300 group-hover:text-white')
          : 'text-slate-500';

        channelAndDomainCards.push(`
          <button type="button" data-action="combat:roll-turn-undead" data-pool-id="undead"
                  data-combat-tooltip="turnUndead"
                  data-tooltip-cat="spell"
                  class="relative border ${borderCls} rounded-lg p-1.5 transition flex flex-col justify-between text-center select-none min-h-[64px] group cursor-pointer w-full">
            <div class="flex items-center justify-center px-0.5 text-[10px] leading-none shrink-0 w-full">
              <span class="text-[10px] font-mono ${badgeCls} truncate max-w-[85px]">Channel (${turnRem}/${turnMax})</span>
            </div>
            <div class="flex-1 flex flex-col justify-center items-center px-0.5 my-auto">
              <div class="text-[10px] font-bold ${titleCls} leading-tight truncate w-full">
                <span class="mr-0.5 text-[10px]">${isRebuke ? '💀' : '☀️'}</span>${isRebuke ? 'Rebuke Undead' : 'Turn Undead'}
              </div>
              <div class="text-[10px] ${turnRem > 0 ? 'text-sky-300 font-bold' : 'text-slate-500'} font-mono mt-1 truncate w-full">${turnDomainInfo.turningCheckFormula} • ${turnDomainInfo.turningDamageFormula} HD</div>
            </div>
          </button>
        `);
      }

      // Elemental Turning Pools (Air, Earth, Fire, Water, Plant, etc.)
      (turnDomainInfo.elementalTurningPools || []).forEach(ep => {
        const epUsed = Math.max(0, Number(character?.spellcasting?.domainPowerUses?.[ep.id]) || 0);
        const epRem = Math.max(0, ep.maxUses - epUsed);
        const safePoolId = String(ep.id || '').replace(/"/g, '&quot;');
        channelAndDomainCards.push(`
          <button type="button" data-action="combat:roll-turn-undead" data-pool-id="${safePoolId}"
                  data-combat-tooltip="elemTurn_${safePoolId}"
                  data-tooltip-cat="spell"
                  class="relative border ${epRem > 0 ? 'border-slate-800 bg-slate-900 text-slate-300 hover:border-teal-500/70' : 'border-slate-800/60 bg-slate-950/60 text-slate-500 opacity-60'} rounded-lg p-1.5 transition flex flex-col justify-between text-center select-none min-h-[64px] group cursor-pointer w-full">
            <div class="flex items-center justify-center px-0.5 text-[10px] leading-none shrink-0 w-full">
              <span class="text-[10px] font-mono ${epRem > 0 ? 'text-teal-400 font-bold' : 'text-slate-500'} truncate max-w-[85px]">${ep.domain} (${epRem}/${ep.maxUses})</span>
            </div>
            <div class="flex-1 flex flex-col justify-center items-center px-0.5 my-auto">
              <div class="text-[10px] font-bold ${epRem > 0 ? 'text-teal-300 group-hover:text-white' : 'text-slate-500'} leading-tight truncate w-full">
                <span class="mr-0.5 text-[10px]">${ep.icon || '⚜️'}</span>${UI.escapeHtml(ep.label)}
              </div>
              <div class="text-[10px] ${epRem > 0 ? 'text-amber-300 font-bold' : 'text-slate-500'} font-mono mt-1 truncate w-full">${turnDomainInfo.turningCheckFormula} • ${turnDomainInfo.turningDamageFormula} HD</div>
            </div>
          </button>
        `);
      });

      // Active Domain Granted Powers (Strength, Luck, Sun Greater Turning, Protection, Trickery, War, etc.)
      (turnDomainInfo.activeDomainPowers || []).forEach(pw => {
        const pwUsed = Math.max(0, Number(character?.spellcasting?.domainPowerUses?.[pw.id]) || 0);
        const pwRem = Math.max(0, pw.maxUses - pwUsed);
        const isBuffActive = pw.kind === 'buff' && (character?.buffs || []).some(b => b && b.active && b.id === pw.id);
        const safePwId = String(pw.id || '').replace(/"/g, '&quot;');
        const subLabel = pw.formula ? pw.formula : (pw.durationText || '1/day');
        const activeCls = isBuffActive
          ? 'border-2 border-amber-400 bg-amber-950 text-white shadow-[0_0_12px_rgba(251,191,36,0.35)] ring-1 ring-amber-400/30'
          : (pwRem > 0 ? 'border border-slate-800 bg-slate-900 text-slate-300 hover:border-amber-500/70' : 'border border-slate-800/60 bg-slate-950/60 text-slate-500 opacity-60');

        channelAndDomainCards.push(`
          <button type="button" data-action="combat:activate-domain-power" data-power-id="${safePwId}"
                  data-combat-tooltip="domPower_${safePwId}"
                  data-tooltip-cat="spell"
                  class="relative ${activeCls} rounded-lg p-1.5 transition flex flex-col justify-between text-center select-none min-h-[64px] group cursor-pointer w-full">
            <div class="flex items-center justify-center px-0.5 text-[10px] leading-none shrink-0 w-full">
              <span class="text-[10px] font-mono ${isBuffActive ? 'text-amber-300 font-bold' : (pwRem > 0 ? 'text-amber-400 font-bold' : 'text-slate-500')} truncate max-w-[85px]">${pw.domain} (${pwRem}/${pw.maxUses})</span>
            </div>
            <div class="flex-1 flex flex-col justify-center items-center px-0.5 my-auto">
              <div class="text-[10px] ${isBuffActive ? 'font-black text-white' : (pwRem > 0 ? 'font-bold text-amber-200 group-hover:text-white' : 'font-bold text-slate-500')} leading-tight truncate w-full">
                <span class="mr-0.5 text-[10px]">${pw.icon || '⚜️'}</span>${UI.escapeHtml(pw.name)}
              </div>
              <div class="text-[10px] ${isBuffActive ? 'text-amber-200 font-bold' : (pwRem > 0 ? 'text-slate-400' : 'text-slate-500')} font-mono mt-1 truncate w-full">${subLabel}</div>
            </div>
          </button>
        `);
      });

      // [Divine] Channeling Feats (Divine Might, Divine Vengeance, Divine Shield)
      if (turnDomainInfo.hasTurnUndead) {
        const chaMod = Math.max(1, Math.floor(((Number(character?.abilities?.cha) || 10) - 10) / 2));
        const charFeatNames = (Array.isArray(character?.feats) ? character.feats : []).map(f => (typeof f === 'string' ? f : f?.name || '').toLowerCase());
        const divineFeatsDef = [
          { match: 'divine might', key: 'divine_might', name: 'Divine Might', icon: '⚡', desc: `+${chaMod} Sacred Dmg` },
          { match: 'divine vengeance', key: 'divine_vengeance', name: 'Divine Vengeance', icon: '☀️', desc: '+2d6 vs. Undead' },
          { match: 'divine shield', key: 'divine_shield', name: 'Divine Shield', icon: '🛡️', desc: `+${chaMod} Shield AC` }
        ];
        divineFeatsDef.forEach(df => {
          if (charFeatNames.some(fn => fn.includes(df.match))) {
            const isActive = (character?.buffs || []).some(b => b && b.active && b.id === `buf_feat_${df.key}`);
            const activeCls = isActive
              ? 'border-2 border-amber-400 bg-amber-950 text-white shadow-[0_0_12px_rgba(251,191,36,0.35)] ring-1 ring-amber-400/30'
              : 'border border-slate-800 bg-slate-900 text-slate-300 hover:border-amber-500/70';
            channelAndDomainCards.push(`
              <button type="button" data-action="combat:trigger-divine-feat" data-feat-key="${df.key}"
                      data-combat-tooltip="divineFeat_${df.key}"
                      data-tooltip-cat="spell"
                      class="relative ${activeCls} rounded-lg p-1.5 transition flex flex-col justify-between text-center select-none min-h-[64px] group cursor-pointer w-full">
                <div class="flex items-center justify-center px-0.5 text-[10px] leading-none shrink-0 w-full">
                  <span class="text-[10px] font-mono ${isActive ? 'text-amber-300 font-bold' : 'text-amber-400 font-bold'} truncate max-w-[85px]">${isActive ? 'Active (1 Rd)' : 'Divine (-1 Turn)'}</span>
                </div>
                <div class="flex-1 flex flex-col justify-center items-center px-0.5 my-auto">
                  <div class="text-[10px] ${isActive ? 'font-black text-white' : 'font-bold text-amber-200 group-hover:text-white'} leading-tight truncate w-full">
                    <span class="mr-0.5 text-[10px]">${df.icon}</span>${UI.escapeHtml(df.name)}
                  </div>
                  <div class="text-[10px] ${isActive ? 'text-amber-200 font-bold' : 'text-slate-400'} font-mono mt-1 truncate w-full">${UI.escapeHtml(df.desc)}</div>
                </div>
              </button>
            `);
          }
        });
      }

      // Build modifier cards (Glow Card Toggle)
      const armedList = Array.isArray(character?.tactical?.armedMetamagic) ? character.tactical.armedMetamagic : [];
      const modCards = modifiers.map(mod => {
        const isActive = isSpellCockpitModifierActive(mod);
        const isDisabled = !isActive && mod.eligible === false;

        let activeBorder = 'border-2 border-purple-400 bg-purple-950 text-white shadow-[0_0_12px_rgba(192,132,252,0.35)] ring-1 ring-purple-400/30';
        let badgeColor = 'text-purple-300';
        let valueColor = 'text-purple-200';

        if (mod.color === 'amber') {
          activeBorder = 'border-2 border-amber-400 bg-amber-950 text-white shadow-[0_0_12px_rgba(251,191,36,0.35)] ring-1 ring-amber-400/30';
          badgeColor = 'text-amber-300';
          valueColor = 'text-amber-200';
        } else if (mod.color === 'sky' || mod.color === 'cyan') {
          activeBorder = 'border-2 border-sky-400 bg-sky-950 text-white shadow-[0_0_12px_rgba(56,189,248,0.35)] ring-1 ring-sky-400/30';
          badgeColor = 'text-sky-300';
          valueColor = 'text-sky-200';
        } else if (mod.color === 'emerald') {
          activeBorder = 'border-2 border-emerald-400 bg-emerald-950 text-white shadow-[0_0_12px_rgba(52,211,153,0.35)] ring-1 ring-emerald-400/30';
          badgeColor = 'text-emerald-300';
          valueColor = 'text-emerald-200';
        } else if (mod.color === 'rose') {
          activeBorder = 'border-2 border-rose-400 bg-rose-950 text-white shadow-[0_0_12px_rgba(251,113,133,0.35)] ring-1 ring-rose-400/30';
          badgeColor = 'text-rose-300';
          valueColor = 'text-rose-200';
        }

        const icon = mod.isRod ? '🪄' : (mod.isSudden ? '⚡' : (mod.isMetamagic ? '✨' : (mod.sourceType === 'Feat' ? '⚡' : '🔮')));
        const badgeLabel = mod.badge || (mod.isRod ? 'Rod' : (mod.isMetamagic ? 'Metamagic' : (mod.sourceType || 'Spell')));
        const safeId = UI.escapeAttr(String(mod.id || ''));

        let subLineHtml = `<div class="text-[10px] ${isActive ? `${valueColor} font-bold` : (isDisabled ? 'text-slate-500' : 'text-slate-400')} font-mono mt-1 truncate w-full">${UI.escapeHtml(isDisabled && mod.ineligibleReason ? mod.ineligibleReason : mod.desc)}</div>`;
        if (isActive && mod.variableSlot) {
          const armedHit = armedList.find(a => a && a.id === mod.id);
          const hTarget = Number(armedHit?.heightenTo) || Math.min(9, Math.max(1, currentLvl + 1));
          subLineHtml = `
            <div class="flex items-center justify-center gap-1 mt-1" data-action="combat:noop-stop">
              <button type="button" data-action="combat:adjust-armed-heighten" data-mod-id="${safeId}" data-delta="-1" class="px-1 rounded bg-purple-900/90 hover:bg-purple-700 text-white font-mono text-[10px] font-bold cursor-pointer">−</button>
              <span class="text-[10px] font-mono font-bold text-purple-100">L${hTarget}</span>
              <button type="button" data-action="combat:adjust-armed-heighten" data-mod-id="${safeId}" data-delta="1" class="px-1 rounded bg-purple-900/90 hover:bg-purple-700 text-white font-mono text-[10px] font-bold cursor-pointer">+</button>
            </div>
          `;
        }

        const inactiveCls = isDisabled
          ? 'border border-slate-800/60 bg-slate-950/60 text-slate-500 opacity-60'
          : 'border border-slate-800 bg-slate-900 text-slate-300 hover:border-purple-500/60';

        return `
          <div data-action="combat:toggle-spell-cockpit-mod" data-mod-id="${safeId}"
               data-combat-tooltip="${safeId}"
               data-tooltip-cat="spell"
               class="relative ${isActive ? activeBorder : inactiveCls} rounded-lg p-1.5 transition flex flex-col justify-between text-center select-none min-h-[64px] group cursor-pointer">
            <div class="flex items-center justify-center px-0.5 text-[10px] leading-none shrink-0 w-full">
              <span class="text-[10px] font-mono ${isActive ? `${badgeColor} font-bold` : 'text-slate-500'} truncate max-w-[85px]">${UI.escapeHtml(badgeLabel)}</span>
            </div>

            <div class="flex-1 flex flex-col justify-center items-center px-0.5 my-auto">
              <div class="text-[10px] ${isActive ? 'font-black text-white' : (isDisabled ? 'font-bold text-slate-500' : 'font-bold text-slate-200')} leading-tight truncate w-full">
                <span class="mr-0.5 text-[10px]">${icon}</span>${UI.escapeHtml(mod.name)}
              </div>
              ${subLineHtml}
            </div>
          </div>
        `;
      });

      const allItems = [defCardHtml, srCardHtml, ...channelAndDomainCards, ...modCards];
      const totalCount = allItems.length;

      // Update badge
      const countBadge = document.getElementById('spell-modifiers-count-badge');
      if (countBadge) countBadge.textContent = totalCount;

      // 3x3 Drawer Collapse/Expand Logic
      const toggleBtn = document.getElementById('toggle-spell-modifiers-btn');
      let displayItems = allItems;

      if (totalCount > 6) {
        if (toggleBtn) {
          toggleBtn.classList.remove('hidden');
          toggleBtn.textContent = window.spellModifiersExpanded ? 'Collapse ▴' : `Show More (${totalCount - 6}) ▾`;
        }
        if (!window.spellModifiersExpanded) {
          displayItems = allItems.slice(0, 6);
        }
      } else {
        if (toggleBtn) toggleBtn.classList.add('hidden');
      }

      container.innerHTML = displayItems.join('');
    }

    // --- 5. SELECTED SPELL COCKPIT & RECALCULATION ENGINE (TIER 5) ---
    function recalculateCombatSpell() {
      const spell = getSelectedCombatSpell();
      if (!spell) {
        const spellBtn = document.getElementById('main-spell-cast-btn');
        if (spellBtn) {
          const btnText = document.getElementById('main-spell-btn-text');
          if (btnText) btnText.textContent = 'No Spells';
          spellBtn.disabled = true;
        }
        const titleEl = document.getElementById('combat-selected-spell-title');
        if (titleEl) titleEl.textContent = 'No Spell Selected';
        return;
      }

      const baseLvl = Number(spell.level) || 0;
      const slotSource = spell._spellSource || (typeof getSpellSlotSource === 'function' ? getSpellSlotSource(spell) : 'spontaneous');
      const isSpontSlot = slotSource === 'spontaneous';
      const rawArmed = Array.isArray(character?.tactical?.armedMetamagic) ? character.tactical.armedMetamagic : [];
      const applicableArmed = rawArmed.filter(a => a && (isSpontSlot || a.kind === 'rod' || a.kind === 'sudden'));

      const mm = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.resolveMetamagic === 'function')
        ? RuleEngine.resolveMetamagic(spell, character, {
          armedMetamagic: applicableArmed.length > 0 ? applicableArmed : undefined,
          isSpontaneous: isSpontSlot,
          discipline: slotSource
        })
        : null;

      const finalLvl = mm ? mm.effectiveSlotLevel : baseLvl;
      const prepDcDelta = (Array.isArray(spell.metamagic) && spell.metamagic.length > 0 && typeof RuleEngine !== 'undefined' && typeof RuleEngine.resolveMetamagic === 'function')
        ? (Number(RuleEngine.resolveMetamagic(spell, character)?.saveDcDelta) || 0)
        : 0;
      const dcBonus = mm ? Math.max(0, (Number(mm.saveDcDelta) || 0) - prepDcDelta) : 0;
      const dmgMode = mm ? mm.damageMode : 'normal';
      const isEmpower = dmgMode === 'empower' || dmgMode === 'maximize_and_empower';
      const isMaximize = dmgMode === 'maximize' || dmgMode === 'maximize_and_empower';
      const isQuicken = Boolean(mm && mm.transforms.includes('quicken'));
      const castActionText = mm ? mm.castAction : (spell.action || 'Standard Action');
      const isMetamagicActive = Boolean(mm && mm.transforms.length > 0);

      const metaNote = document.getElementById('metamagic-action-note');
      if (metaNote) {
        if (mm && !mm.isValid) {
          metaNote.textContent = `(${mm.invalidReasons[0] || 'Invalid Metamagic'})`;
          metaNote.className = 'text-[10px] text-rose-400 font-bold';
        } else if (isQuicken) {
          metaNote.textContent = '(Quicken: Swift Action)';
          metaNote.className = 'text-[10px] text-rose-400 font-bold';
        } else if (castActionText === 'Full-Round Action') {
          metaNote.textContent = '(Spontaneous: Full-Round)';
          metaNote.className = 'text-[10px] text-amber-400 font-bold';
        } else if (isMetamagicActive) {
          metaNote.textContent = `(${castActionText} • L${finalLvl})`;
          metaNote.className = 'text-[10px] text-purple-300 font-bold';
        } else {
          metaNote.textContent = `(${castActionText})`;
          metaNote.className = 'text-[10px] text-slate-400';
        }
      }

      // Caster Level & Spell Dynamic Scaling (D&D 3.5e RAW)
      const cl = getEffectiveSpellCasterLevel(spell);
      const scaling = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.resolveSpellDynamicScaling === 'function')
        ? RuleEngine.resolveSpellDynamicScaling(spell, cl)
        : null;

      // Update Selected Spell Title & School/Level Badges
      const titleEl = document.getElementById('combat-selected-spell-title');
      if (titleEl) titleEl.textContent = spell.name;

      const sourceIcon = document.getElementById('combat-selected-spell-source-icon');
      if (sourceIcon) {
        const effSrc = spell._spellSource || (typeof getSpellSlotSource === 'function' ? getSpellSlotSource(spell) : 'spontaneous');
        if (effSrc === 'prepared') sourceIcon.className = 'text-sky-400 text-xs';
        else if (effSrc === 'divine') sourceIcon.className = 'text-amber-400 text-xs';
        else sourceIcon.className = 'text-purple-400 text-xs';
      }

      // Attack roll & DC calculation
      const bab = Number(character?.bab) || 0;
      const dexMod = RuleEngine ? RuleEngine.getAbilityMod(character?.abilities?.dex || 10) : 0;
      const strMod = RuleEngine ? RuleEngine.getAbilityMod(character?.abilities?.str || 10) : 0;

      // Same attack pipeline as weapons: buffs, conditions, Point Blank Shot, Weapon Focus (ray), RAW stacking.
      const touchAtkOf = (kind) => ((typeof RuleEngine !== 'undefined' && typeof RuleEngine.evaluateTouchAttack === 'function')
        ? RuleEngine.evaluateTouchAttack(character, { attackKind: kind, name: spell.name }).total
        : (bab + (kind === 'ranged-touch' ? dexMod : strMod)));
      const rangedTouchAtk = touchAtkOf('ranged-touch');
      const meleeTouchAtk = touchAtkOf('melee-touch');
      const saveDc = getCombatSpellSaveDc(spell, dcBonus);

      const spellMeta = (typeof RuleEngine !== 'undefined' && RuleEngine.getSpellMeta) ? RuleEngine.getSpellMeta(spell) : { hasSave: true, save: spell.save || '' };
      const dcEl = document.getElementById('combat-spell-dc-display');
      if (dcEl) {
        const isRanged = (spell.attackType || '').toLowerCase().includes('ranged') || (spell.range || '').toLowerCase().includes('ft');
        const sgnAtk = (n) => (n >= 0 ? `+${n}` : `${n}`);
        const atkText = isRanged ? `Ranged Touch ${sgnAtk(rangedTouchAtk)}` : `Melee Touch ${sgnAtk(meleeTouchAtk)}`;
        dcEl.textContent = spellMeta.hasSave ? `DC ${saveDc} • ${atkText}` : atkText;
      }

      // SR & Target / Range display
      // Helper: Format Spell Range with exact calculated feet (D&D 3.5e RAW)
      function formatSpellRangeWithFeet(rangeStr, casterLvl) {
        if (!rangeStr) return 'Close';
        const rLower = rangeStr.toLowerCase();
        if (rLower.includes('personal')) return 'Personal';
        if (rLower.includes('touch')) return 'Touch';
        if (rLower.includes('close')) {
          const feet = 25 + Math.floor(casterLvl / 2) * 5;
          return `Close (${feet} ft)`;
        }
        if (rLower.includes('medium')) {
          const feet = 100 + casterLvl * 10;
          return `Medium (${feet} ft)`;
        }
        if (rLower.includes('long')) {
          const feet = 400 + casterLvl * 40;
          return `Long (${feet} ft)`;
        }
        return rangeStr;
      }

      // SR & Target / Range display
      const params = getSpellCriticalParams(spell);
      const srTargetEl = document.getElementById('combat-spell-sr-target-display');
      if (srTargetEl) {
        const srClean = (params.sr || '').toLowerCase().includes('yes') ? 'Yes' : 'No';
        const rangeClean = formatSpellRangeWithFeet(params.range, cl);
        srTargetEl.textContent = `SR: ${srClean} • ${rangeClean}`;
      }

      // Damage / effect preview (Dynamic Spell Scaling D&D 3.5e RAW)
      const activeCat = window.currentActiveCombatSpellCategory || 'offense_spell';
      const hasDamageDice = (scaling && scaling.diceCount > 0) || !!spell.dice || (spell.benefit && /\b\d+d\d+\b/i.test(spell.benefit));
      let baseDice = scaling?.diceFormula || spell.dice || (spell.benefit && spell.benefit.match(/\b\d+d\d+(?:\s*[+-]\s*\d+)?\b/i) ? spell.benefit.match(/\b\d+d\d+(?:\s*[+-]\s*\d+)?\b/i)[0] : '');

      let previewText = '';
      if (hasDamageDice && baseDice) {
        const typeLabel = scaling?.dmgType || spell.dmgType || 'Damage';
        const projPrefix = (scaling && scaling.projectiles > 1 && scaling.projectileName) ? `${scaling.projectiles}x ` : '';
        if (isEmpower && isMaximize) {
          previewText = `${projPrefix}${baseDice} Max + 50% (${typeLabel})`;
        } else if (isEmpower) {
          previewText = `${projPrefix}${baseDice} x1.5 (+50%) (${typeLabel})`;
        } else if (isMaximize) {
          previewText = `${projPrefix}${baseDice} (Max) (${typeLabel})`;
        } else if (scaling?.displayText) {
          previewText = scaling.displayText;
        } else {
          previewText = `${projPrefix}${baseDice} ${typeLabel}`;
        }
      } else if (spellMeta.hasSave && (activeCat === 'spell_control' || spell.save)) {
        previewText = `DC ${saveDc} ${spellMeta.save || spell.save || 'Save'}`;
      } else {
        previewText = `No Damage (${spell.duration || 'Support / Benefit'})`;
      }

      const dmgPreviewEl = document.getElementById('combat-spell-damage-preview');
      if (dmgPreviewEl) dmgPreviewEl.textContent = previewText;

      // Top CL & Slot Badges and Collapsed Bar Summary
      const clBadge = document.getElementById('combat-spell-cl-slot-badge');
      const allSources = typeof getAvailableSpellSlotSources === 'function' ? getAvailableSpellSlotSources() : [];
      let totalDailySlots = 0, totalUsedSlots = 0;
      allSources.forEach(src => {
        totalDailySlots += src.slots.reduce((acc, s) => acc + (Number(s.daily) || 0), 0);
        totalUsedSlots += src.slots.reduce((acc, s) => acc + (Number(s.used) || 0), 0);
      });
      const totalRemainingSlots = Math.max(0, totalDailySlots - totalUsedSlots);
      if (clBadge) clBadge.textContent = `CL: ${cl} • Slots: ${totalRemainingSlots}/${totalDailySlots}`;
      const spellSummary = document.getElementById('combat-spell-collapsed-summary');
      if (spellSummary) spellSummary.textContent = `CL: ${cl} • Slots Left: ${totalRemainingSlots}/${totalDailySlots}`;

      const concDcHint = document.getElementById('defensive-casting-dc-hint');
      if (concDcHint) concDcHint.textContent = `DC ${15 + finalLvl} • No AoO`;

      // Smart Adaptive Action Button (live slot & metamagic validity check)
      const castBtn = document.getElementById('main-spell-cast-btn');
      const btnIcon = document.getElementById('main-spell-btn-icon');
      const btnText = document.getElementById('main-spell-btn-text');
      const btnSub = document.getElementById('main-spell-btn-sub');
      const slotArr = typeof getSpellSlotsArrayBySource === 'function' ? getSpellSlotsArrayBySource(slotSource) : (character?.spellcasting?.slots || []);
      const targetSlotRec = (slotArr || []).find(s => Number(s.level) === finalLvl);
      const hasSlotAvailable = finalLvl === 0
        ? (!targetSlotRec || Number(targetSlotRec.daily) <= 0 || Number(targetSlotRec.used) < Number(targetSlotRec.daily))
        : Boolean(targetSlotRec && Number(targetSlotRec.daily) > 0 && Number(targetSlotRec.used) < Number(targetSlotRec.daily));
      const isCastDisabled = Boolean((mm && !mm.isValid) || (isMetamagicActive && !hasSlotAvailable));

      if (castBtn && btnText) {
        castBtn.disabled = isCastDisabled;
        if (btnIcon) btnIcon.textContent = isCastDisabled ? '⛔' : '⚡';
        btnText.textContent = isCastDisabled ? 'LOCKED' : 'CAST';
        if (btnSub) {
          if (mm && !mm.isValid) {
            btnSub.innerHTML = `<span class="block">Invalid</span><span class="block">Metamagic</span>`;
            btnSub.className = 'text-[10px] font-mono text-rose-300 font-bold leading-tight mt-0.5 text-center';
          } else if (isCastDisabled) {
            btnSub.innerHTML = `<span class="block">No L${finalLvl}</span><span class="block">Slots</span>`;
            btnSub.className = 'text-[10px] font-mono text-rose-300 font-bold leading-tight mt-0.5 text-center';
          } else if (isQuicken) {
            btnSub.innerHTML = '<span class="block">Swift</span><span class="block">Action</span>';
            btnSub.className = 'text-[10px] font-mono text-rose-300 font-bold leading-tight mt-0.5 text-center';
          } else if (castActionText === 'Full-Round Action') {
            btnSub.innerHTML = '<span class="block">Full-Round</span><span class="block">Action</span>';
            btnSub.className = 'text-[10px] font-mono text-amber-300 font-bold leading-tight mt-0.5 text-center';
          } else {
            const actStr = (castActionText || '').toLowerCase().includes('swift') ? 'Swift' : 'Standard';
            btnSub.innerHTML = `<span class="block">${actStr}</span><span class="block">Action</span>`;
            btnSub.className = 'text-[10px] font-mono text-purple-200/90 font-bold leading-tight mt-0.5 text-center';
          }
        }
      }
    }

    function getSpellAttackType(spell) {
      if (!spell) return null;
      const master = typeof findMasterItem === 'function' ? findMasterItem(spell.name) : null;
      const rawType = (spell.attackType || master?.attackType || '').toLowerCase().trim();
      if (rawType.includes('ranged_touch') || rawType.includes('ranged touch')) return 'ranged_touch';
      if (rawType.includes('melee_touch') || rawType.includes('melee touch')) return 'melee_touch';
      if (rawType.includes('touch')) return 'melee_touch';
      if (rawType.includes('ranged')) return 'ranged_touch';

      const textToScan = `${spell.name} ${spell.benefit || ''} ${spell.desc || ''} ${spell.description || ''}`.toLowerCase();
      if (textToScan.includes('ranged touch attack') || textToScan.includes('ranged touch')) {
        return 'ranged_touch';
      }
      if (textToScan.includes('melee touch attack') || textToScan.includes('melee touch')) {
        return 'melee_touch';
      }
      return null;
    }

    function getSpellHasSpellResistance(spell) {
      if (!spell) return false;
      const master = typeof findMasterItem === 'function' ? findMasterItem(spell.name) : null;
      const saveStr = String(spell.save || spell.savingThrow || master?.save || '').toLowerCase();
      const rawSr = String(spell.spellResistance || spell.sr || master?.spellResistance || master?.sr || '').toLowerCase();
      if (saveStr.includes('harmless') || rawSr.includes('harmless')) return false;
      if (typeof RuleEngine !== 'undefined' && RuleEngine.resolveSpellBuffSpec) {
        const bSpec = RuleEngine.resolveSpellBuffSpec(spell, character, 1);
        if (bSpec && bSpec.isBuffSpell) return false;
      }
      const params = typeof getSpellCriticalParams === 'function' ? getSpellCriticalParams(spell) : {};
      const srVal = (params.sr || spell.sr || master?.sr || '').toString().toLowerCase();
      if (srVal.includes('yes') || srVal === 'true') {
        return true;
      }
      return false;
    }

    function renderSpellCastResults(spell, castData) {
      const card = document.getElementById('attack-results-card');
      if (!card) return;
      card.classList.remove('hidden');

      const sourceLabels = { spontaneous: 'Spont.', prepared: 'Prep.', divine: 'Divine' };
      const iconEl = document.getElementById('result-card-icon');
      if (iconEl) iconEl.textContent = '🔮';
      const titleEl = document.getElementById('result-card-title');
      if (titleEl) titleEl.textContent = `${spell.name} — Spell Resolution`;
      const subEl = document.getElementById('result-card-subtitle');
      if (subEl) subEl.textContent = `Level ${castData.finalLvl} Slot (${sourceLabels[castData.slotSource] || 'Spell'}) • CL ${castData.cl} • ${spell.school || 'Universal'}`;
      const grandLabel = document.getElementById('result-grand-total-label');
      if (grandLabel) grandLabel.textContent = castData.hasDamageDice ? 'Total Spell Damage:' : 'Spell Effect:';

      const summaryGrid = document.getElementById('result-summary-grid');
      if (summaryGrid) {
        summaryGrid.innerHTML = '';

        // 1. Attack Roll Card (If Applicable)
        if (castData.hasAtk) {
          const atkDiv = document.createElement('div');
          const isCrit = castData.isAtkCrit;
          atkDiv.className = `p-3 rounded-lg border ${isCrit ? 'bg-rose-950/40 border-rose-500' : 'border-amber-700/60 bg-slate-900'}`;
          atkDiv.innerHTML = `
            <div class="flex justify-between items-center mb-1">
              <div class="flex items-center gap-1.5">
                <span class="font-bold text-white">${castData.atkType === 'ranged_touch' ? 'Ranged Touch' : 'Melee Touch'}</span>
                <span class="text-[10px] px-1.5 py-0.5 rounded bg-amber-950/60 text-amber-300 border border-amber-600/50 font-bold uppercase">Atk</span>
              </div>
              ${isCrit ? '<span class="badge bg-amber-500 text-black font-black">NAT 20 / CRITICAL</span>' : ''}
            </div>
            <div class="flex justify-between items-baseline font-mono border-t border-slate-800 pt-1.5 mt-1">
              <span class="text-xs text-slate-400">Atk: <strong class="text-amber-400 text-base font-black">${castData.totalAtk >= 0 ? '+' : ''}${castData.totalAtk}</strong></span>
              <span class="text-xs text-slate-400">(d20: <strong class="text-white">${castData.d20Atk}</strong> + ${castData.atkBonus})</span>
            </div>
            <div class="text-[10px] text-amber-300 truncate mt-1">Against target's Touch AC</div>
          `;
          summaryGrid.appendChild(atkDiv);
        }

        // 2. Spell Resistance (SR) Check Card (If Applicable)
        if (castData.hasSr) {
          const srDiv = document.createElement('div');
          srDiv.className = 'p-3 rounded-lg border border-purple-700/60 bg-slate-900';
          srDiv.innerHTML = `
            <div class="flex justify-between items-center mb-1">
              <div class="flex items-center gap-1.5">
                <span class="font-bold text-white">Spell Resistance (SR)</span>
                <span class="text-[10px] px-1.5 py-0.5 rounded bg-purple-950/60 text-purple-300 border border-purple-600/50 font-bold uppercase">SR</span>
              </div>
              <span class="text-[10px] font-mono text-purple-300 font-bold">CL ${castData.cl}</span>
            </div>
            <div class="flex justify-between items-baseline font-mono border-t border-slate-800 pt-1.5 mt-1">
              <span class="text-xs text-slate-400">SR: <strong class="text-purple-400 text-base font-black">${castData.totalSr}</strong></span>
              <span class="text-xs text-slate-400">(d20: <strong class="text-white">${castData.d20Sr}</strong> + ${castData.totalSrBonus})</span>
            </div>
            <div class="text-[10px] text-purple-300 truncate mt-1">Caster Level check to overcome target's SR</div>
          `;
          summaryGrid.appendChild(srDiv);
        }

        // 3. Defensive Casting Card (if active)
        if (castData.isDefensive) {
          const concDiv = document.createElement('div');
          concDiv.className = `p-3 rounded-lg border ${castData.concPassed ? 'border-indigo-700/60 bg-slate-900' : 'border-rose-700/60 bg-rose-950/30'}`;
          concDiv.innerHTML = `
            <div class="flex justify-between items-center mb-1">
              <span class="font-bold text-white">Defensive Casting</span>
              <span class="text-[10px] px-1.5 py-0.5 rounded font-bold ${castData.concPassed ? 'bg-emerald-950 text-emerald-300 border border-emerald-600' : 'bg-rose-950 text-rose-300 border border-rose-600'}">${castData.concPassed ? 'Passed ✓' : 'Failed ✗'}</span>
            </div>
            <div class="flex justify-between items-baseline font-mono border-t border-slate-800 pt-1.5 mt-1">
              <span class="text-xs text-slate-400">Concentration: <strong class="text-indigo-300 text-base font-black">${castData.totalConc}</strong></span>
              <span class="text-xs text-slate-400">(d20: <strong class="text-white">${castData.d20Conc}</strong> vs DC ${castData.targetConcDc})</span>
            </div>
            <div class="text-[10px] text-slate-400 truncate mt-1">Concentration check to avoid AoO</div>
          `;
          summaryGrid.appendChild(concDiv);
        }

        // 4. Saving Throw (Save DC) Card
        const saveDiv = document.createElement('div');
        const hasSave = castData.saveType && !castData.saveType.toLowerCase().includes('none');
        saveDiv.className = 'p-3 rounded-lg border border-emerald-700/60 bg-slate-900';
        saveDiv.innerHTML = `
          <div class="flex justify-between items-center mb-1">
            <div class="flex items-center gap-1.5">
              <span class="font-bold text-white">Saving Throw</span>
              <span class="text-[10px] px-1.5 py-0.5 rounded bg-emerald-950/60 text-emerald-300 border border-emerald-600/50 font-bold uppercase">DC</span>
            </div>
            <span class="text-[10px] font-mono font-bold text-emerald-300 truncate">${hasSave ? castData.saveType : 'None'}</span>
          </div>
          <div class="flex justify-between items-baseline font-mono border-t border-slate-800 pt-1.5 mt-1">
            <span class="text-xs text-slate-400">DC: <strong class="text-emerald-400 text-base font-black">DC ${castData.saveDc}</strong></span>
            <span class="text-xs text-slate-400">${hasSave ? castData.saveType : 'Auto-Effect'}</span>
          </div>
          <div class="text-[10px] text-slate-400 truncate mt-1">${hasSave ? 'Target rolls a saving throw against this DC' : 'No saving throw required, takes effect directly'}</div>
        `;
        summaryGrid.appendChild(saveDiv);

        // 5. Weapon Size Enhancement Card (if applicable)
        if (castData.isSizeModifier && castData.targetWeaponName) {
          const sizeDiv = document.createElement('div');
          sizeDiv.className = 'p-3 rounded-lg border border-purple-500/80 bg-purple-950/40 col-span-1 sm:col-span-2';
          sizeDiv.innerHTML = `
            <div class="flex justify-between items-center mb-1">
              <div class="flex items-center gap-1.5">
                <span class="font-bold text-white">✨ Effective Weapon Size Increase (RAW D&D 3.5e)</span>
                <span class="text-[10px] px-1.5 py-0.5 rounded bg-purple-900/80 text-purple-200 border border-purple-600/60 font-bold uppercase">+${castData.sizeSteps} Size Step(s)</span>
              </div>
              <span class="text-[10px] font-mono font-bold text-amber-300">${castData.targetWeaponName}</span>
            </div>
            <div class="flex justify-between items-baseline font-mono border-t border-purple-900/60 pt-1.5 mt-1">
              <span class="text-xs text-slate-300">Base Damage Dice Progression: <span class="line-through text-slate-500">${castData.oldDice}</span> ➔ <strong class="text-amber-300 text-sm font-black">${castData.newDice}</strong></span>
              <span class="text-xs text-purple-300 font-bold">Duration: ${UI.escapeHtml(castData.durationText)}</span>
            </div>
            <div class="text-[10px] text-slate-400 mt-1">Effective weapon damage size increased by ${castData.sizeSteps} step(s) at CL ${castData.cl}. Automatically applied in the Combat Cockpit.</div>
          `;
          summaryGrid.insertBefore(sizeDiv, summaryGrid.firstChild);
        }
      }

      // Grand Total Damage / Effect Banner
      const grandTotalEl = document.getElementById('result-grand-total-damage');
      if (grandTotalEl) {
        if (castData.isSizeModifier && castData.targetWeaponName) {
          grandTotalEl.textContent = `${castData.targetWeaponName}: ${castData.oldDice} ➔ ${castData.newDice} (+${castData.sizeSteps} Step(s))`;
        } else if (castData.hasDamageDice) {
          grandTotalEl.textContent = `${castData.finalDmg} HP (${castData.dmgType})`;
        } else {
          grandTotalEl.textContent = `Effect Active (${castData.durationText})`;
        }
      }

      // Detailed Breakdown Container (compact 2-column grid, zero stretched gaps)
      const slotLabelText = `${UI.escapeHtml(spell.name)} (Level ${castData.finalLvl} ${sourceLabels[castData.slotSource] || ''} Slot)`.replace(/\s+\)/g, ')');
      const breakdownContainer = document.getElementById('result-breakdown-container');
      if (breakdownContainer) {
        breakdownContainer.innerHTML = `
          <div class="bg-slate-900/90 border border-slate-800 rounded-lg p-3 text-xs font-mono" style="display:grid;grid-template-columns:max-content minmax(0,1fr);gap:6px 12px;align-items:baseline;">
            <span class="text-slate-400">🔮 Spell &amp; Slot Level:</span>
            <span class="font-bold text-white">${slotLabelText}</span>
            ${(castData.isSizeModifier && castData.targetWeaponName) ? `
              <span class="text-purple-300">🔮 Target Weapon:</span>
              <span class="font-bold text-amber-300">${UI.escapeHtml(castData.targetWeaponName)}: ${UI.escapeHtml(castData.oldDice)} ➔ ${UI.escapeHtml(castData.newDice)} (+${castData.sizeSteps} Size)</span>` : ''}
            ${castData.hasDamageDice ? `
              <span class="text-amber-300">⚡ Damage / Effect:</span>
              <span class="font-bold text-amber-200">${UI.escapeHtml(castData.calcNotice)}</span>` : ''}
            <span class="text-slate-400">📏 Range:</span>
            <span class="text-slate-200 font-semibold">${UI.escapeHtml(castData.rangeText)}</span>
            <span class="text-slate-400">🎯 Target:</span>
            <span class="text-slate-200 font-semibold">${UI.escapeHtml(castData.targetText)}</span>
            <span class="text-slate-400">⏳ Duration:</span>
            <span class="text-slate-200 font-semibold">${UI.escapeHtml(castData.durationText)}</span>
            <span class="text-slate-400">🧩 Components:</span>
            <span class="text-slate-200 font-semibold">${UI.escapeHtml(castData.componentsText)}</span>
            <span class="text-amber-300">⚔️ Attack Roll:</span>
            <span>${castData.hasAtk ? `<strong>${castData.totalAtk >= 0 ? '+' : ''}${castData.totalAtk}</strong> (d20:${castData.d20Atk}${castData.atkBonus >= 0 ? '+' : ''}${castData.atkBonus})` : '<span class="text-slate-500">None (Auto-Hit)</span>'}</span>
            <span class="text-purple-300">✨ Spell Resistance:</span>
            <span>${castData.hasSr ? `<strong>SR ${castData.totalSr}</strong> (d20:${castData.d20Sr}+CL:${castData.totalSrBonus})` : '<span class="text-slate-500">No</span>'}</span>
          </div>
        `;
      }

      if (window.Sheet && window.Sheet.results && typeof window.Sheet.results.publish === 'function') {
        const metaRows = [
          { label: 'Slot', value: `Level ${castData.finalLvl} ${sourceLabels[castData.slotSource] || 'Spell'}`.trim() },
          castData.isSizeModifier && castData.targetWeaponName ? { label: 'Weapon', value: `${castData.targetWeaponName}: ${castData.oldDice} -> ${castData.newDice}` } : null,
          castData.hasDamageDice ? { label: 'Effect', value: castData.calcNotice } : null,
          { label: 'Range', value: castData.rangeText },
          { label: 'Target', value: castData.targetText },
          { label: 'Duration', value: castData.durationText },
          castData.hasAtk ? { label: 'Attack', value: `${castData.totalAtk >= 0 ? '+' : ''}${castData.totalAtk} (d20:${castData.d20Atk})` } : null,
          castData.hasSr ? { label: 'SR Check', value: `SR ${castData.totalSr} (d20:${castData.d20Sr}+${castData.totalSrBonus})` } : null
        ].filter(Boolean);
        const totalBadge = (castData.isSizeModifier && castData.targetWeaponName)
          ? `${castData.newDice}`
          : (castData.hasDamageDice ? `${castData.finalDmg} ${castData.dmgType}` : `L${castData.finalLvl} Cast`);
        window.Sheet.results.publish({
          kind: 'spell',
          title: `${spell.name}`,
          summary: `${totalBadge} • ${castData.durationText}`,
          total: totalBadge,
          isCrit: Boolean(castData.isAtkCrit),
          formula: castData.hasDamageDice ? (castData.calcNotice || '') : `Level ${castData.finalLvl}`,
          breakdown: metaRows.map(r => `${r.label}: ${r.value}`).join(' • '),
          metaRows
        });
      }

      if (!_isCalmCombatOwned()) {
        card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }

    function closeSpellWeaponTargetModal() {
      const modal = document.getElementById('modal-spell-weapon-target');
      if (modal) modal.classList.add('hidden');
    }

    function confirmSpellCastOnWeapon(weaponName, weaponId = null) {
      closeSpellWeaponTargetModal();
      initiateCombatSpellCast(weaponName, weaponId || null);
    }

    function showSpellWeaponTargetModal(spell, cl, eligibleWeapons) {
      const modal = document.getElementById('modal-spell-weapon-target');
      if (!modal) return;

      const titleEl = document.getElementById('spell-target-modal-title');
      if (titleEl) titleEl.textContent = `${spell.name} — Select Target Weapon`;

      const subEl = document.getElementById('spell-target-modal-subtitle');
      if (subEl) subEl.textContent = `Caster Level ${cl} • Level ${spell.level} ${spell.school || 'Spell'}`;

      let steps = 1;
      if (spell.sizeModifier?.scaling?.type === 'per_caster_level') {
        const clDiv = spell.sizeModifier.scaling.clDivisor || 4;
        const maxSteps = spell.sizeModifier.scaling.maxSteps || 5;
        steps = Math.min(maxSteps, Math.floor(cl / clDiv));
      } else if (spell.sizeModifier?.scaling?.type === 'flat') {
        steps = spell.sizeModifier.scaling.steps || 1;
      }

      const descEl = document.getElementById('spell-target-modal-desc');
      if (descEl) {
        descEl.innerHTML = `
          <strong>${UI.escapeHtml(spell.name)}</strong> applies to a touched bludgeoning melee weapon. 
          At your current Caster Level (<strong>CL ${cl}</strong>), the weapon's effective damage size increases by <strong>+${steps} step(s)</strong>. 
          Please select the weapon you want to imbue:
        `;
      }

      const listEl = document.getElementById('spell-target-weapons-list');
      if (listEl) {
        listEl.innerHTML = eligibleWeapons.map(w => {
          const rawDice = w.dice || '1d8';
          const steppedDice = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.stepDamageDice === 'function')
            ? RuleEngine.stepDamageDice(rawDice, steps)
            : rawDice;

          const isCurrentActive = character.activeWeapon === w.name;

          const escapedName = String(w.name || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;');
          const escapedId = String(w.id || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;');
          return `
            <div data-action="combat:confirm-spell-on-weapon" data-weapon-name="${escapedName}" data-weapon-id="${escapedId}" class="p-3 rounded-xl border border-slate-700 bg-slate-900/90 hover:border-purple-500 hover:bg-purple-950/40 transition cursor-pointer flex items-center justify-between group">
              <div class="space-y-0.5">
                <div class="flex items-center gap-2">
                  <span class="font-bold text-white text-xs group-hover:text-purple-300 transition">${safeEscapeHtml(w.name)}</span>
                  ${isCurrentActive ? '<span class="text-[10px] px-1.5 rounded bg-amber-950 text-amber-300 border border-amber-600/50 font-bold">Equipped</span>' : ''}
                </div>
                <div class="text-[10px] text-slate-400 font-mono">Type: ${safeEscapeHtml(w.dmgType || 'Bludgeoning')} • Grip: ${safeEscapeHtml(w.grip || '1-Hand')}</div>
              </div>
              <div class="flex items-center gap-3">
                <div class="text-right font-mono">
                  <div class="text-[10px] text-slate-400 line-through">${rawDice}</div>
                  <div class="text-xs font-black text-amber-300 group-hover:text-amber-200">➔ ${steppedDice}</div>
                </div>
                <button type="button" class="px-3 py-1.5 rounded-lg bg-purple-600 group-hover:bg-purple-500 text-white font-bold text-xs shadow-md transition shrink-0">
                  Apply
                </button>
              </div>
            </div>
          `;
        }).join('');
      }

      modal.classList.remove('hidden');
    }

    function initiateCombatSpellCast(targetWeaponName = null, targetWeaponId = null) {
      const spell = getSelectedCombatSpell();
      if (!spell) return;

      const cl = getEffectiveSpellCasterLevel(spell);
      if (!spell.sizeModifier && typeof RuleEngine !== 'undefined' && RuleEngine.resolveSpellBuffSpec) {
        const bSpec = RuleEngine.resolveSpellBuffSpec(spell, character, cl);
        if (bSpec && bSpec.sizeModifier) {
          spell.sizeModifier = bSpec.sizeModifier;
        }
      }

      // Check for sizeModifier targetType: weapon (e.g. Greater Mighty Wallop, Mighty Wallop)
      if (spell.sizeModifier?.targetType === 'weapon' && !targetWeaponName) {
        const eligibleWeapons = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getBuffableWeapons === 'function')
          ? RuleEngine.getBuffableWeapons(character, spell.sizeModifier.targetFilter || null)
          : (character.weapons || []).filter(w => Boolean(w && w.name));

        if (eligibleWeapons.length === 0) {
          showDiceTopToast({
            icon: '⚠️',
            title: 'No Eligible Weapon Found!',
            breakdown: `${spell.name} can only be cast on bludgeoning melee weapons. No eligible weapon found!`,
            total: 'Invalid Target'
          });
          return;
        }

        showSpellWeaponTargetModal(spell, cl, eligibleWeapons);
        return;
      }

      const baseLvl = Number(spell.level) || 0;
      const slotSource = spell._spellSource || (typeof getSpellSlotSource === 'function' ? getSpellSlotSource(spell) : 'spontaneous');
      const isSpontSlot = slotSource === 'spontaneous';
      const rawArmed = Array.isArray(character?.tactical?.armedMetamagic) ? character.tactical.armedMetamagic : [];
      const applicableArmed = rawArmed.filter(a => a && (isSpontSlot || a.kind === 'rod' || a.kind === 'sudden'));

      const mm = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.resolveMetamagic === 'function')
        ? RuleEngine.resolveMetamagic(spell, character, {
          armedMetamagic: applicableArmed.length > 0 ? applicableArmed : undefined,
          isSpontaneous: isSpontSlot,
          discipline: slotSource
        })
        : null;

      if (mm && !mm.isValid) {
        showDiceTopToast({
          icon: '⚠️',
          title: 'Cannot Apply Metamagic',
          breakdown: mm.invalidReasons.join(' • ') || 'Invalid metamagic combination.',
          total: 'Blocked'
        });
        return;
      }

      const finalLvl = mm ? mm.effectiveSlotLevel : baseLvl;
      const prepDcDelta = (Array.isArray(spell.metamagic) && spell.metamagic.length > 0 && typeof RuleEngine !== 'undefined' && typeof RuleEngine.resolveMetamagic === 'function')
        ? (Number(RuleEngine.resolveMetamagic(spell, character)?.saveDcDelta) || 0)
        : 0;
      const dcBonus = mm ? Math.max(0, (Number(mm.saveDcDelta) || 0) - prepDcDelta) : 0;
      const dmgMode = mm ? mm.damageMode : 'normal';
      const isEmpower = dmgMode === 'empower' || dmgMode === 'maximize_and_empower';
      const isMaximize = dmgMode === 'maximize' || dmgMode === 'maximize_and_empower';
      const isEnlarge = Boolean(mm && mm.transforms.includes('enlarge'));
      const isExtend = Boolean(mm && mm.transforms.includes('extend'));
      const isQuicken = Boolean(mm && mm.transforms.includes('quicken'));
      const castActionText = mm ? mm.castAction : (spell.castingTime || spell.action || 'Standard Action');
      const isMetamagicActive = Boolean(mm && mm.transforms.length > 0);

      // Resolve spell index in its canonical CharStore array for atomic spells/castSpell
      let spellStoreIdx = -1;
      if (slotSource === 'prepared') {
        spellStoreIdx = (character?.spellcasting?.preparedSpells || []).findIndex(s => s && (spell.instanceId ? s.instanceId === spell.instanceId : (s.name === spell.name && Number(s.level) === baseLvl && !s.isCast && !s.cast)));
      } else if (slotSource === 'divine') {
        spellStoreIdx = (character?.spellcasting?.divineSpells || []).findIndex(s => s && (spell.instanceId ? s.instanceId === spell.instanceId : (s.name === spell.name && Number(s.level) === baseLvl && !s.isCast && !s.cast)));
      } else {
        spellStoreIdx = (character?.spellcasting?.knownSpells || []).findIndex(s => s && s.name === spell.name && Number(s.level) === baseLvl);
      }

      // Defensive Casting Check (D&D 3.5e RAW: Concentration DC 15 + Spell Level)
      const isDefensive = Boolean(character?.tactical?.defensiveCastingActive || document.getElementById('mod-defensive-casting')?.checked);
      let d20Conc = 0, totalConc = 0, targetConcDc = 15 + finalLvl, concPassed = true;
      if (isDefensive) {
        const concSkill = (character.skills || []).find(s => s && s.name && s.name.toLowerCase() === 'concentration');
        const concRanks = Number(concSkill?.ranks) || 0;
        const concMisc = Number(concSkill?.misc) || 0;
        const conMod = RuleEngine ? RuleEngine.getAbilityMod(character.abilities?.con || 10) : 0;
        const concBonus = concRanks + conMod + concMisc;
        d20Conc = Math.floor(Math.random() * 20) + 1;
        totalConc = d20Conc + concBonus;
        concPassed = totalConc >= targetConcDc;

        if (typeof addDiceHistoryEntry === 'function') {
          addDiceHistoryEntry({
            icon: '🛡️',
            title: 'Defensive Casting (Concentration)',
            formula: `1d20 + ${concBonus} vs DC ${targetConcDc}`,
            breakdown: `d20: ${d20Conc} + ${concBonus} = ${totalConc} vs DC ${targetConcDc}`,
            total: concPassed ? 'Passed (No AoO)' : 'Failed (Spell Lost)',
            isCrit: d20Conc === 20
          });
        }

        if (!concPassed) {
          // Atomically consume slot + Rod/Sudden + clear armedMetamagic on fizzle (RAW 3.5e, 1-step Undo)
          let fizzleOk = true;
          if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
            CharStore.dispatch({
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
              meta: { label: `Fizzled Spell (${spell.name})` }
            });
            const fizzleOut = CharStore.getLastOutcome();
            fizzleOk = Boolean(fizzleOut && fizzleOut.status === 'spell_cast');
          }
          if (fizzleOk) {
            showDiceTopToast({
              icon: '⚠️',
              title: 'Concentration Failed!',
              breakdown: `d20:${d20Conc} + ${concBonus} = ${totalConc} (Required: DC ${targetConcDc}). The spell fizzles!`,
              total: 'Fizzled'
            });
          } else {
            showDiceTopToast({
              icon: '⚠️',
              title: 'Cannot Cast Spell',
              breakdown: `No Level ${finalLvl} spell slot available to cast ${spell.name}.`,
              total: 'Blocked'
            });
          }
          const _isCalmClaimedFizzle = Boolean(typeof window !== 'undefined' && window.Sheet && window.Sheet.regions && typeof window.Sheet.regions.owns === 'function' && window.Sheet.regions.owns('combat'));
          if (!_isCalmClaimedFizzle) {
            if (typeof renderSpellSlots === 'function') renderSpellSlots();
            if (slotSource === 'prepared' && typeof renderPreparedSpells === 'function') renderPreparedSpells();
            if (slotSource === 'divine' && typeof renderDivineSpells === 'function') renderDivineSpells();
            renderSpellSlotsStrip();
            renderCombatCategorySpells();
            renderSpellTacticalModifiers();
            recalculateCombatSpell();
          }
          return;
        }
      }

      // Pre-build sizeModifier buff payload so slot deduction + buff application execute in 1 atomic Undo step
      let isSizeModifier = false;
      let targetWeaponObj = null;
      let oldDice = '';
      let newDice = '';
      let calculatedSteps = 0;
      let sizeBuffObj = null;
      if (spell.sizeModifier?.targetType === 'weapon' && targetWeaponName) {
        isSizeModifier = true;
        const allBuffable = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getBuffableWeapons === 'function')
          ? RuleEngine.getBuffableWeapons(character)
          : (character.weapons || []);
        targetWeaponObj = (targetWeaponId && allBuffable.find(w => w && w.id === targetWeaponId)) ||
          allBuffable.find(w => w && w.name === targetWeaponName);
        oldDice = targetWeaponObj?.weapon?.damageDice || targetWeaponObj?.dice || '1d8';
        if (spell.sizeModifier.scaling?.type === 'per_caster_level') {
          const clDiv = spell.sizeModifier.scaling.clDivisor || 4;
          const maxSteps = spell.sizeModifier.scaling.maxSteps || 5;
          calculatedSteps = Math.min(maxSteps, Math.floor(cl / clDiv));
        } else if (spell.sizeModifier.scaling?.type === 'flat') {
          calculatedSteps = spell.sizeModifier.scaling.steps || 1;
        }
        newDice = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.stepDamageDice === 'function')
          ? RuleEngine.stepDamageDice(oldDice, calculatedSteps)
          : oldDice;
        const resolvedWepId = targetWeaponId || (targetWeaponObj && targetWeaponObj.id) || null;
        sizeBuffObj = {
          schemaVersion: 3,
          name: spell.name,
          active: true,
          source: 'Spell',
          targetWeapon: targetWeaponName,
          ...(resolvedWepId ? { targetWeaponId: resolvedWepId } : {}),
          sizeSteps: calculatedSteps,
          baseDice: oldDice,
          effectiveDice: newDice,
          cl: cl,
          duration: `${cl} hours`,
          description: `${targetWeaponName} damage dice increased by ${calculatedSteps} size step(s) (${oldDice} ➔ ${newDice}).`
        };
      } else if (spell.sizeModifier?.targetType === 'creature') {
        isSizeModifier = true;
        calculatedSteps = spell.sizeModifier.scaling?.steps || 1;
        sizeBuffObj = {
          schemaVersion: 3,
          name: spell.name,
          active: true,
          source: 'Spell',
          targetType: 'creature',
          sizeSteps: calculatedSteps,
          effects: JSON.parse(JSON.stringify(
            (Array.isArray(spell.effects) && spell.effects.length > 0)
              ? spell.effects
              : ((typeof SrdCompendium !== 'undefined' && SrdCompendium.getById && spell.id ? SrdCompendium.getById(spell.id)?.effects : null) || [])
          )),
          cl: cl,
          duration: `${cl} min`,
          description: `Creature and its weapons increase by ${calculatedSteps} size category.`
        };
      }

      // Atomically consume slot + Metamagic Rod charge + Sudden Metamagic use + sizeModifier buff + actionEconomy + clear armedMetamagic (1-step Undo)
      const sourceLabels = { spontaneous: 'Spont.', prepared: 'Prep.', divine: 'Divine' };
      const maxLvlCfg = Number(typeof RuleEngine !== 'undefined' && RuleEngine.rulesets?.dnd35?.metamagicRules?.maxSpellLevel) || 9;
      const undoBase = (typeof CharStore !== 'undefined' && typeof CharStore.getHistoryCounts === 'function') ? CharStore.getHistoryCounts().undo : null;
      const castActType = (isQuicken || castActionText === 'Swift Action')
        ? 'swift'
        : (castActionText === 'Full-Round Action' ? 'full' : (castActionText || 'standard'));
      const castActLabel = isQuicken
        ? `${spell.name} (Quickened)`
        : (castActionText === 'Full-Round Action' ? `${spell.name} (Metamagic)` : spell.name);
      let castActionOutcome = null;
      let usedStoreSpellCast = false;
      if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
        usedStoreSpellCast = true;
        CharStore.dispatch({
          type: 'spells/castSpell',
          payload: {
            discipline: slotSource,
            index: spellStoreIdx,
            instanceId: spell.instanceId,
            spellId: spell.id,
            spellName: spell.name,
            spellLevel: finalLvl,
            isDomain: Boolean(spell.isDomainSpell),
            useArmedMetamagic: true,
            actionType: castActType,
            actionLabel: castActLabel,
            ...(sizeBuffObj ? { buffEntry: sizeBuffObj } : {})
          },
          meta: { label: `Cast Spell (${spell.name})` }
        });
        const castOut = CharStore.getLastOutcome();
        if (!castOut || castOut.status !== 'spell_cast') {
          const reasonMap = {
            no_slots_remaining: `No Level ${finalLvl} ${sourceLabels[slotSource] || ''} spell slots remaining.`,
            already_cast: `${spell.name} has already been cast.`,
            rod_spell_level_exceeded: (castOut?.reasons || []).join(' • ') || 'Spell exceeds Metamagic Rod max level.',
            max_one_rod_per_spell: 'Only 1 Metamagic Rod may be used per spell.',
            duplicate_metamagic_transform: (castOut?.reasons || []).join(' • ') || 'Duplicate metamagic effect.',
            charges_exhausted: (castOut?.reasons || []).join(' • ') || 'No daily uses remaining.',
            slot_level_exceeded: `Effective slot level ${finalLvl} exceeds maximum (${maxLvlCfg}).`
          };
          showDiceTopToast({
            icon: '⚠️',
            title: 'Cannot Cast Spell',
            breakdown: reasonMap[castOut?.status] || (castOut?.reasons || []).join(' • ') || 'Spell cast blocked.',
            total: 'Blocked'
          });
          return;
        }
        castActionOutcome = castOut.actionOutcome || null;
        if (typeof CharStore.getDoc === 'function') {
          const latest = CharStore.getDoc();
          if (latest) character = latest;
        }
      }

      const _isCalmPlayClaimed = Boolean(typeof window !== 'undefined' && window.Sheet && window.Sheet.regions && typeof window.Sheet.regions.owns === 'function' && window.Sheet.regions.owns('combat'));
      if (!_isCalmPlayClaimed) {
        if (typeof renderSpellSlots === 'function') renderSpellSlots();
        if (slotSource === 'prepared' && typeof renderPreparedSpells === 'function') renderPreparedSpells();
        if (slotSource === 'divine' && typeof renderDivineSpells === 'function') renderDivineSpells();
        renderSpellSlotsStrip();
        renderCombatCategorySpells();
        renderSpellTacticalModifiers();
      }

      // Action economy was consumed atomically inside `spells/castSpell`; show overuse toast if already spent, or legacy fallback if no CharStore
      if (usedStoreSpellCast) {
        if (typeof updateActionEconomyUI === 'function' && !_isCalmPlayClaimed) updateActionEconomyUI();
        if (castActionOutcome && castActionOutcome.alreadySpent && typeof showDiceTopToast === 'function') {
          const roundNum = castActionOutcome.round || Number(character.encounterRound || character.tactical?.round) || 1;
          showDiceTopToast({
            icon: '⚠️',
            title: 'Extra Action Used',
            breakdown: `${castActionOutcome.spentLabel || 'Action'} was already spent in Round ${roundNum} • ${castActLabel}.`,
            total: 'Extra Action'
          }, { stack: true, toastId: 'action-economy-overuse-toast' });
        }
      } else if (typeof consumeActionEconomy === 'function') {
        consumeActionEconomy(castActType, castActLabel);
      }

      // 0A. Universal V2 Buff Spell Cast Flow (No fake d20 roll; opens Self/Ally/Energy/Weapon prompt or auto-applies Self buff)
      if (!targetWeaponName && typeof window.handleBuffSpellCast === 'function' && window.handleBuffSpellCast(spell, cl, `Level ${finalLvl} ${sourceLabels[slotSource] || 'Spell'} Slot`, '🔮', { undoToCount: undoBase })) {
        if (typeof renderAll === 'function') {
          renderAll({ skipRecompute: true });
        } else if (!_isCalmPlayClaimed) {
          if (typeof recalculateOffense === 'function') recalculateOffense();
          recalculateCombatSpell();
          renderSpellSlotsStrip();
          renderCombatCategorySpells();
        }
        return;
      }

      // 0B. Healing & Temp HP Dice Spells (Cure Wounds, Heal, Aid, False Life, Vigor, Virtue)
      if (!targetWeaponName && typeof classifySpellOrManeuverEffect === 'function' && typeof resolveSpellEffectiveFormula === 'function' && typeof rollSpellOrManeuverFormula === 'function') {
        const effType = classifySpellOrManeuverEffect(spell);
        const effFormula = resolveSpellEffectiveFormula(spell, cl);
        if ((effType === 'heal' || effType === 'temp_hp') && effFormula) {
          rollSpellOrManeuverFormula(effFormula, `${spell.name} (Level ${finalLvl} • -1 Slot)`, spell);
          if (typeof renderAll === 'function') {
            renderAll({ skipRecompute: true });
          } else if (!_isCalmPlayClaimed) {
            if (typeof recalculateOffense === 'function') recalculateOffense();
            recalculateCombatSpell();
            renderSpellSlotsStrip();
            renderCombatCategorySpells();
          }
          return;
        }
      }

      // Dynamic Spell Scaling (D&D 3.5e RAW)
      const params = typeof getSpellCriticalParams === 'function' ? getSpellCriticalParams(spell) : {};
      const scaling = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.resolveSpellDynamicScaling === 'function')
        ? RuleEngine.resolveSpellDynamicScaling(spell, cl)
        : null;

      // 1. Attack Roll Check (if touch/ranged touch)
      const atkType = getSpellAttackType(spell);
      const hasAtk = Boolean(atkType);
      let d20Atk = 0, atkBonus = 0, totalAtk = 0, isAtkCrit = false;
      if (hasAtk) {
        const touchEval = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.evaluateTouchAttack === 'function')
          ? RuleEngine.evaluateTouchAttack(character, { attackKind: atkType === 'ranged_touch' ? 'ranged-touch' : 'melee-touch', name: spell.name })
          : null;
        if (touchEval && Number.isFinite(Number(touchEval.total))) {
          atkBonus = Number(touchEval.total);
        } else {
          const bab = Number(character?.effectiveBab ?? character?.bab) || 0;
          const dexMod = RuleEngine ? RuleEngine.getAbilityMod(character?.abilities?.dex || 10) : 0;
          const strMod = RuleEngine ? RuleEngine.getAbilityMod(character?.abilities?.str || 10) : 0;
          atkBonus = (atkType === 'ranged_touch') ? (bab + dexMod) : (bab + strMod);
        }
        d20Atk = Math.floor(Math.random() * 20) + 1;
        totalAtk = d20Atk + atkBonus;
        isAtkCrit = (d20Atk === 20);
      }

      // 2. Spell Resistance Check (if subject to SR)
      const hasSr = getSpellHasSpellResistance(spell);
      let d20Sr = 0, totalSrBonus = 0, totalSr = 0;
      if (hasSr) {
        const srBonusFromFeats = getDerivedSpellPenetrationBonus();
        totalSrBonus = cl + srBonusFromFeats;
        d20Sr = Math.floor(Math.random() * 20) + 1;
        totalSr = d20Sr + totalSrBonus;
      }

      // 3. Save DC Check
      const saveDc = getCombatSpellSaveDc(spell, dcBonus);

      // 4. Damage Dice / Effect
      const hasDamageDice = (scaling && scaling.diceCount > 0) || !!spell.dice || (spell.benefit && /\d+d\d+/i.test(spell.benefit));
      let count = 1, sides = 6, staticBonus = 0;
      let diceStr = '';

      if (scaling && scaling.diceCount > 0) {
        count = scaling.diceCount;
        sides = scaling.dieSides;
        staticBonus = scaling.staticBonus || 0;
        diceStr = scaling.diceFormula;
      } else if (hasDamageDice) {
        const rawDice = spell.dice || (spell.benefit && spell.benefit.match(/\d+d\d+(?:\s*[+-]\s*\d+)?/i) ? spell.benefit.match(/\d+d\d+(?:\s*[+-]\s*\d+)?/i)[0] : '');
        const dMatch = (rawDice || '').match(/(\d+)d(\d+)(?:\s*([+-])\s*(\d+))?/i);
        if (dMatch) {
          count = parseInt(dMatch[1], 10) || 1;
          sides = parseInt(dMatch[2], 10) || 6;
          if (dMatch[4]) {
            staticBonus = dMatch[3] === '-' ? -parseInt(dMatch[4], 10) : parseInt(dMatch[4], 10);
          }
          diceStr = rawDice;
        }
      }

      const diceToRoll3D = [];
      const rolls = [];
      let rawSum = 0;

      if (hasAtk) diceToRoll3D.push({ type: 'd20', value: d20Atk });
      if (hasSr) diceToRoll3D.push({ type: 'd20', value: d20Sr });
      if (isDefensive) diceToRoll3D.push({ type: 'd20', value: d20Conc });

      if (hasDamageDice) {
        const forceMaxDice = Boolean(isMaximize && !isEmpower);
        for (let i = 0; i < count; i++) {
          const r = forceMaxDice ? sides : (Math.floor(Math.random() * sides) + 1);
          rolls.push(r);
          rawSum += r;
          diceToRoll3D.push({ type: 'd' + sides, value: r });
        }
      }

      let finalDmg = rawSum + staticBonus;
      let calcNotice = '';
      const bonusStr = staticBonus > 0 ? ` + ${staticBonus}` : (staticBonus < 0 ? ` - ${Math.abs(staticBonus)}` : '');
      const projLabel = (scaling && scaling.projectiles > 1 && scaling.projectileName) ? `${scaling.projectiles} ${scaling.projectileName}` : '';

      if (hasDamageDice) {
        if (isEmpower && isMaximize) {
          const maxVal = count * sides + staticBonus;
          const empowerBonus = Math.floor((rawSum + staticBonus) * 0.5);
          finalDmg = maxVal + empowerBonus;
          calcNotice = `Max (${maxVal}) + Empowered (+${empowerBonus}) = ${finalDmg}${projLabel ? ` (${projLabel})` : ''}`;
        } else if (isEmpower) {
          const totalBase = rawSum + staticBonus;
          finalDmg = Math.floor(totalBase * 1.5);
          calcNotice = `Roll [${rolls.join('+')}]${bonusStr} = ${totalBase} × 1.5 = ${finalDmg}${projLabel ? ` (${projLabel})` : ''}`;
        } else if (isMaximize) {
          finalDmg = count * sides + staticBonus;
          calcNotice = `Max Roll = ${finalDmg}${projLabel ? ` (${projLabel})` : ''}`;
        } else {
          calcNotice = `Roll [${rolls.join('+')}]${bonusStr} = ${finalDmg}${projLabel ? ` (${projLabel})` : ''}`;
        }
      } else {
        calcNotice = spell.duration || 'Effect active';
      }

      // Helper for Range text
      function formatSpellRangeWithFeet(rangeStr, casterLvl) {
        if (!rangeStr) return 'Close';
        const rLower = rangeStr.toLowerCase();
        if (rLower.includes('personal')) return 'Personal';
        if (rLower.includes('touch')) return 'Touch';
        if (rLower.includes('close')) {
          const feet = 25 + Math.floor(casterLvl / 2) * 5;
          return `Close (${feet} ft)`;
        }
        if (rLower.includes('medium')) {
          const feet = 100 + casterLvl * 10;
          return `Medium (${feet} ft)`;
        }
        if (rLower.includes('long')) {
          const feet = 400 + casterLvl * 40;
          return `Long (${feet} ft)`;
        }
        return rangeStr;
      }

      // Legacy non-CharStore fallback for sizeModifier buff persistence (CharStore path applied atomically above)
      if (sizeBuffObj && (typeof CharStore === 'undefined' || typeof CharStore.dispatch !== 'function')) {
        if (!Array.isArray(character.buffs)) character.buffs = [];
        const existingIdx = character.buffs.findIndex(b => {
          if (!b || b.name !== spell.name) return false;
          if (sizeBuffObj.targetWeaponId && b.targetWeaponId) return b.targetWeaponId === sizeBuffObj.targetWeaponId;
          return (b.targetWeapon || '') === (sizeBuffObj.targetWeapon || '');
        });
        if (existingIdx !== -1) {
          character.buffs[existingIdx] = sizeBuffObj;
        } else {
          character.buffs.push(sizeBuffObj);
        }
        saveStateToStorage(true);
      }

      const castData = {
        finalLvl,
        cl,
        slotSource,
        hasAtk,
        atkType,
        atkBonus,
        d20Atk,
        totalAtk,
        isAtkCrit,
        hasSr,
        totalSrBonus,
        d20Sr,
        totalSr,
        isDefensive,
        d20Conc,
        totalConc,
        targetConcDc,
        concPassed,
        saveDc,
        saveType: spell.save,
        hasDamageDice,
        damageDiceStr: diceStr,
        rolls,
        staticBonus,
        finalDmg,
        dmgType: scaling?.dmgType || spell.dmgType || 'Force',
        calcNotice,
        isEmpower,
        isMaximize,
        isQuicken,
        isEnlarge,
        isExtend,
        isSizeModifier,
        targetWeaponName,
        oldDice,
        newDice,
        sizeSteps: calculatedSteps,
        rangeText: formatSpellRangeWithFeet(params.range, cl),
        durationText: params.duration || spell.duration || 'Instantaneous',
        targetText: params.target || spell.target || (targetWeaponName ? `Weapon: ${targetWeaponName}` : '1 Target'),
        componentsText: params.components || spell.components || 'V, S'
      };

      // Summary string for Toast and History
      const summaryList = [];
      if (isSizeModifier && targetWeaponName) {
        summaryList.push(`${targetWeaponName}: ${oldDice} ➔ ${newDice}`);
      }
      if (hasAtk) summaryList.push(`Atk: ${totalAtk >= 0 ? '+' : ''}${totalAtk}`);
      if (hasSr) summaryList.push(`SR: ${totalSr}`);
      if (hasDamageDice) summaryList.push(`${finalDmg} Damage`);
      else if (!isSizeModifier) summaryList.push(`DC ${saveDc}`);
      const summaryText = summaryList.join(', ');

      const onComplete = () => {
        // 1. Render in attack results card at the bottom of the Combat page
        renderSpellCastResults(spell, castData);

        // 2. Add to dice history first so the subsequent Toast is never overwritten
        if (typeof addDiceHistoryEntry === 'function') {
          addDiceHistoryEntry({
            icon: '🔮',
            title: `Casting ${spell.name}`,
            formula: summaryText,
            breakdown: [
              (castData.isSizeModifier && castData.targetWeaponName) ? `${castData.targetWeaponName}: ${castData.oldDice} ➔ ${castData.newDice} (+${castData.sizeSteps} Size)` : null,
              hasAtk ? `Atk: ${totalAtk} (d20:${d20Atk}+${atkBonus}${isAtkCrit ? ' ⚡' : ''})` : null,
              hasSr ? `SR: ${totalSr} (d20:${d20Sr}+CL:${totalSrBonus})` : null,
              hasDamageDice ? calcNotice : `DC ${saveDc} ${spell.save || ''}`
            ].filter(Boolean).join(' • '),
            total: (castData.isSizeModifier && castData.targetWeaponName) ? `${castData.newDice} (+${castData.sizeSteps})` : (hasDamageDice ? `${finalDmg} Damage` : `DC ${saveDc}`),
            isCrit: isAtkCrit
          });
        }

        // 3. Toast notification & Buff Spell Target Prompt
        if (castData.isSizeModifier && castData.targetWeaponName) {
          showDiceTopToast({
            icon: '🔮',
            title: `${spell.name} Active!`,
            breakdown: `${castData.targetWeaponName}: ${castData.oldDice} ➔ ${castData.newDice} (+${castData.sizeSteps} size steps). Duration: ${castData.durationText}`,
            total: castData.newDice
          });
        } else if (!hasDamageDice && typeof window.handleBuffSpellCast === 'function' && window.handleBuffSpellCast(spell, cl, `Level ${finalLvl} ${slotSource}`, '🔮', { undoToCount: undoBase })) {
          // Handled by Universal V2 Spell Buff Cast Flow (Self vs Ally / Weapon Target)
        } else {
          showDiceTopToast({
            icon: '🔮',
            title: `Cast ${spell.name}`,
            breakdown: `Level ${finalLvl} Slot • ${summaryText}`,
            total: hasDamageDice ? `${finalDmg} Damage` : (hasAtk ? `Atk: +${totalAtk}` : `SR: ${totalSr}`)
          });
        }

        if (typeof renderAll === 'function') {
          renderAll();
        } else {
          if (typeof recalculateOffense === 'function') recalculateOffense();
          recalculateCombatSpell();
          renderSpellSlotsStrip();
          renderCombatCategorySpells();
        }
      };

      if (window.Dice3D && typeof Dice3D.roll === 'function' && diceToRoll3D.length > 0) {
        try {
          Dice3D.roll(diceToRoll3D.slice(0, 10), onComplete);
        } catch (e) {
          onComplete();
        }
      } else {
        onComplete();
      }
    }

    function getDerivedSpellPenetrationBonus() {
      const derived = (typeof CharStore !== 'undefined' && typeof CharStore.getDerived === 'function')
        ? CharStore.getDerived()
        : (typeof RuleEngine !== 'undefined' && typeof RuleEngine.deriveSheet === 'function' ? RuleEngine.deriveSheet(character) : null);
      return Number(derived?.spellcastingView?.summary?.spellResistancePenetrationBonus) || 0;
    }

    function rollSpellResistanceCheck() {
      const selSpell = typeof getSelectedCombatSpell === 'function' ? getSelectedCombatSpell() : null;
      const clEval = typeof getEffectiveSpellCasterLevel === 'function'
        ? getEffectiveSpellCasterLevel(selSpell)
        : (Number(character.casterLevel) || Number(character.level) || 1);
      const cl = Math.max(1, Number(clEval) || 1);
      const srBonusFromFeats = getDerivedSpellPenetrationBonus();
      const totalBonus = cl + srBonusFromFeats;
      const d20 = Math.floor(Math.random() * 20) + 1;
      const totalCheck = d20 + totalBonus;

      const formulaStr = srBonusFromFeats > 0 ? `1d20 + ${cl} (CL) + ${srBonusFromFeats} (Feat)` : `1d20 + ${cl} (CL)`;
      const breakdownStr = srBonusFromFeats > 0 ? `d20:${d20} + CL:${cl} + Feat:${srBonusFromFeats} = ${totalCheck}` : `d20:${d20} + CL:${cl} = ${totalCheck}`;

      const onComplete = () => {
        if (typeof addDiceHistoryEntry === 'function') {
          addDiceHistoryEntry({
            icon: '🔮',
            title: 'Spell Resistance (SR) Check',
            formula: formulaStr,
            breakdown: breakdownStr,
            total: `${totalCheck}`,
            isCrit: d20 === 20
          });
        } else if (typeof showDiceTopToast === 'function') {
          showDiceTopToast({
            icon: '🔮',
            title: 'Spell Resistance (SR) Check',
            breakdown: breakdownStr,
            total: `SR Check: ${totalCheck}`
          });
        }
        if (window.Sheet && window.Sheet.results && typeof window.Sheet.results.publish === 'function') {
          window.Sheet.results.publish({
            kind: 'sr',
            title: 'Spell Resistance (SR) Check',
            summary: `SR ${totalCheck}`,
            total: String(totalCheck),
            isCrit: d20 === 20,
            formula: formulaStr,
            breakdown: breakdownStr
          });
        }
      };

      if (window.Dice3D && typeof Dice3D.roll === 'function') {
        try {
          Dice3D.roll([{ type: 'd20', value: d20 }], onComplete);
        } catch (e) {
          onComplete();
        }
      } else {
        onComplete();
      }
    }

    function onWeaponChange() {
      const selEl = document.getElementById('active-weapon-select');
      const selectedName = selEl ? selEl.value : (character.activeWeapon || 'None');
      let outcome = null;
      if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
        if (!CharStore.getDoc() && typeof character !== 'undefined') CharStore._syncExternalCharacterRef(character);
        CharStore.dispatch({
          type: 'combat/setWeaponSelection',
          payload: { activeWeapon: selectedName },
          label: 'Change Active Weapon',
          meta: { label: 'Change Active Weapon', cloudSync: false }
        });
        outcome = typeof CharStore.getLastOutcome === 'function' ? CharStore.getLastOutcome() : null;
        if (typeof CharStore.getDoc === 'function') {
          const latest = CharStore.getDoc();
          if (latest) character = latest;
        }
      } else {
        character.activeWeapon = selectedName;
      }

      const gripSelect = document.getElementById('active-grip-select');
      if (outcome && outcome.autoClearOffHand) {
        if (gripSelect) gripSelect.value = '2-Hand';
        syncWeaponSetToBodySlot('offHand', 'None');
        const offSelect = document.getElementById('active-offhand-select');
        if (offSelect) offSelect.value = 'None';
        if (typeof showToast === 'function') {
          showToast(`"${character.activeWeapon}" is a two-handed weapon. Off-hand slot cleared automatically.`, 'info');
        }
      } else if (outcome && outcome.grip && gripSelect) {
        gripSelect.value = outcome.grip;
      }
      renderWeaponSetsUI();
      if (typeof patchCockpitDOM === 'function') {
        patchCockpitDOM();
      } else {
        recalculateOffense();
      }
    }

    // --- WEAPON SETS SYSTEM (CARD 1 MAIN HAND, CARD 2 OFF-HAND) ---
    // Weapon data comes only from item records (character weapons, body slots, gear pool, Master DB, SRD catalog);
    // a field a record does not carry stays empty: nothing is inferred from the weapon name.
    function findWeaponEverywhere(wepName) {
      if (!wepName || wepName === 'None' || wepName === '-') return null;

      // 1. Check character.weapons
      let found = (character.weapons || []).find(w => w && w.name === wepName);
      if (!found) {
        found = (character.weapons || []).find(w => w && w.name && w.name.toLowerCase().trim() === wepName.toLowerCase().trim());
      }
      if (found) {
        if (typeof hydrateGearItemStats === 'function') hydrateGearItemStats(found);
        return ({ ...found, name: wepName });
      }

      // 2. Check bodySlots.mainHand / offHand
      if (character.bodySlots?.mainHand?.name === wepName) {
        if (typeof hydrateGearItemStats === 'function') hydrateGearItemStats(character.bodySlots.mainHand);
        return ({ ...character.bodySlots.mainHand, name: wepName });
      }
      if (character.bodySlots?.offHand?.name === wepName) {
        if (typeof hydrateGearItemStats === 'function') hydrateGearItemStats(character.bodySlots.offHand);
        return ({ ...character.bodySlots.offHand, name: wepName });
      }

      // 3. Check gearPool
      found = (character.gearPool || []).find(g => g && g.name === wepName);
      if (found) {
        if (typeof hydrateGearItemStats === 'function') hydrateGearItemStats(found);
        return ({ ...found, name: wepName });
      }

      // 4. Check masterDb if available
      if (typeof masterDb !== 'undefined' && Array.isArray(masterDb)) {
        found = masterDb.find(item => item && (item.name === wepName || item.masterDbName === wepName));
        if (found) return ({ ...found, name: wepName });
      }

      // 4.5 Check SrdCompendium O(1) first, then loaded catalog fallback
      if (window.SrdCompendium && typeof window.SrdCompendium.getByName === 'function') {
        found = window.SrdCompendium.getByName(wepName, 'Weapon') || window.SrdCompendium.getByName(wepName);
        if (found) return ({ ...found, name: wepName });
      }
      if (window.SrdCompendium && typeof window.SrdCompendium.getAllLoaded === 'function') {
        const loaded = window.SrdCompendium.getAllLoaded() || [];
        found = loaded.find(item => item && item.name && item.name.toLowerCase().trim() === wepName.toLowerCase().trim());
        if (found) return ({ ...found, name: wepName });
      }

      // 5. No record found: name only (stats stay empty)
      return { name: wepName };
    }

    // Helper to determine if a weapon is strictly a ranged-only projectile weapon (e.g. Longbow, Crossbow, Sling)
    // Melee weapons and versatile/thrown weapons (Dagger, Unarmed Strike, Spiked Chain, etc.) return false.
    function isRangedOnlyWeapon(item) {
      if (!item) return false;
      const name = typeof item === 'string' ? item : (item.name || '');
      if (!name || name === '-' || name === 'None') return false;
      const low = name.toLowerCase().trim();

      // Versatile / thrown / melee exceptions that can ALWAYS be used in melee
      if (low.includes('unarmed') || low.includes('dagger') || low.includes('spiked chain') || low.includes('rapier') || low.includes('jovar')) {
        return false;
      }

      // 1. Direct item property check
      if (typeof item === 'object') {
        if (item.combatScope === 'ranged') return true;
        if (item.combatScope === 'both' || item.combatScope === 'melee') return false;
      }

      // 2. Lookup in masterDb (if available)
      if (typeof masterDb !== 'undefined' && Array.isArray(masterDb)) {
        const m = masterDb.find(entry => entry && (
          (entry.name && entry.name.toLowerCase().trim() === low) ||
          (entry.masterDbName && entry.masterDbName.toLowerCase().trim() === low)
        ));
        if (m) {
          if (m.combatScope === 'ranged') return true;
          if (m.combatScope === 'both' || m.combatScope === 'melee') return false;
        }
      }

      // 3. Keyword heuristic for projectile / purely ranged weapons
      if (
        low.includes('longbow') || 
        low.includes('shortbow') || 
        low.includes('crossbow') || 
        low.includes('composite') || 
        low.includes('sling') || 
        low.includes('bow')
      ) {
        return true;
      }

      return false;
    }

    // Helper to determine if an item is a Shield (Buckler, Light Shield, Heavy Shield, Tower Shield)
    function isShieldItem(item) {
      if (!item) return false;
      const name = typeof item === 'string' ? item : (item.name || '');
      if (!name || name === '-' || name === 'None') return false;

      // 1. Direct object properties
      if (typeof item === 'object') {
        if (item.category === 'Shield' || item.type === 'Shield' || item.slot === 'Shield' || item.slot === 'Off-Hand Shield' || item.dmgType === 'Shield' || item.isShield) {
          return true;
        }
      }

      // 2. Master DB check
      if (typeof masterDb !== 'undefined' && Array.isArray(masterDb)) {
        const clean = name.toLowerCase().trim();
        const m = masterDb.find(entry => entry && ((entry.name && entry.name.toLowerCase().trim() === clean) || (entry.masterDbName && entry.masterDbName.toLowerCase().trim() === clean)));
        if (m && (m.type === 'Shield' || m.category === 'Shield' || m.slot === 'Shield' || (Array.isArray(m.tags) && m.tags.includes('shield')))) {
          return true;
        }
      }

      // 3. Fallback string check
      const low = name.toLowerCase().trim();
      return low.includes('shield') || low.includes('buckler');
    }

    // Helper to determine if a shield is a Buckler
    function isBucklerItem(item) {
      if (!item) return false;
      const name = typeof item === 'string' ? item : (item.name || '');
      if (!name) return false;

      if (typeof item === 'object') {
        if (item.shieldType === 'Buckler' || (Array.isArray(item.tags) && item.tags.some(t => String(t).toLowerCase() === 'buckler'))) {
          return true;
        }
      }

      if (typeof masterDb !== 'undefined' && Array.isArray(masterDb)) {
        const clean = name.toLowerCase().trim();
        const m = masterDb.find(entry => entry && ((entry.name && entry.name.toLowerCase().trim() === clean) || (entry.masterDbName && entry.masterDbName.toLowerCase().trim() === clean)));
        if (m && (m.shieldType === 'Buckler' || (Array.isArray(m.tags) && m.tags.some(t => String(t).toLowerCase() === 'buckler')))) {
          return true;
        }
      }

      return name.toLowerCase().includes('buckler');
    }

    // Helper to determine if an item is strictly ammunition or a spell (Arrows, Bolts, Sling Bullets, Spells)
    function isAmmunitionItem(item) {
      if (!item) return false;
      const name = typeof item === 'string' ? item : (item.name || '');
      if (!name) return false;
      const low = name.toLowerCase().trim();

      // 1. Direct object properties
      if (typeof item === 'object') {
        if (item.category === 'Ammunition' || item.type === 'Ammunition' || item.slot === 'Ammunition' || item.isAmmunition) return true;
        if (item.category === 'Spell' || item.type === 'Spell') return true;
        if (item.ammoVal) return true; // Standard ammunition items created with ammoVal
      }

      // 2. Master DB check
      if (typeof masterDb !== 'undefined' && Array.isArray(masterDb)) {
        const m = masterDb.find(entry => entry && (
          (entry.name && entry.name.toLowerCase().trim() === low) ||
          (entry.masterDbName && entry.masterDbName.toLowerCase().trim() === low)
        ));
        if (m) {
          if (m.category === 'Ammunition' || m.type === 'Ammunition' || m.slot === 'Ammunition') return true;
          if (m.type === 'Spell' || m.category === 'Spell') return true;
        }
      }

      // 3. Fallback semantic check for ammunition
      if (low.endsWith(' arrow') || low.endsWith(' bolt') || low.endsWith(' bullet') || low.endsWith(' bullets') || low.endsWith(' arrows') || low.endsWith(' bolts')) {
        return true;
      }

      return false;
    }

    // Helper to determine if an item is a thrown weapon (Dagger, Dart, Shuriken, Javelin, Throwing Axe, etc.)
    function isThrownWeapon(item) {
      if (!item) return false;
      if (isAmmunitionItem(item)) return false;

      const name = typeof item === 'string' ? item : (item.name || '');
      if (!name) return false;
      const low = name.toLowerCase().trim();

      // 1. Direct object properties
      if (typeof item === 'object') {
        if (item.attackType === 'thrown' || item.ammoType === 'thrown') return true;
        if (Array.isArray(item.tags) && item.tags.some(t => String(t).toLowerCase() === 'thrown')) return true;
      }

      // 2. Master DB check
      if (typeof masterDb !== 'undefined' && Array.isArray(masterDb)) {
        const m = masterDb.find(entry => entry && (
          (entry.name && entry.name.toLowerCase().trim() === low) ||
          (entry.masterDbName && entry.masterDbName.toLowerCase().trim() === low)
        ));
        if (m) {
          if (m.attackType === 'thrown' || m.ammoType === 'thrown') return true;
          if (Array.isArray(m.tags) && m.tags.some(t => String(t).toLowerCase() === 'thrown')) return true;
        }
      }

      // 3. Fallback heuristics for classic D&D 3.5e thrown weapons if tags missing
      return (
        low.includes('dagger') ||
        low.includes('dart') ||
        low.includes('shuriken') ||
        low.includes('javelin') ||
        low.includes('throwing axe') ||
        low.includes('thrown')
      );
    }

    // Helper to determine if an item is a ranged launcher or thrown weapon (Bows, Crossbows, Slings, Blowguns, Thrown Daggers, etc.)
    function isRangedOrThrownWeapon(item) {
      if (!item) return false;
      if (isAmmunitionItem(item)) return false; // Strict D&D 3.5e RAW: Ammunition is NEVER a weapon!
      if (isThrownWeapon(item)) return true;

      const name = typeof item === 'string' ? item : (item.name || '');
      if (!name || name === '-' || name === 'None') return false;
      const low = name.toLowerCase().trim();

      // Explicit property checks
      if (typeof item === 'object') {
        if (item.combatScope === 'ranged' || item.combatScope === 'both') {
          if (item.category === 'Weapon' || item.type === 'Weapon' || !item.category) return true;
        }
        if (item.category === 'Ranged' || item.weaponType === 'Ranged') return true;
      }

      // Lookup in masterDb
      if (typeof masterDb !== 'undefined' && Array.isArray(masterDb)) {
        const m = masterDb.find(entry => entry && (
          (entry.name && entry.name.toLowerCase().trim() === low) ||
          (entry.masterDbName && entry.masterDbName.toLowerCase().trim() === low)
        ));
        if (m) {
          if (m.type === 'Weapon' && (m.combatScope === 'ranged' || m.category === 'Ranged' || (Array.isArray(m.tags) && m.tags.includes('ranged')))) {
            return true;
          }
        }
      }

      // Keyword heuristic for actual ranged launcher weapons (Bows, Crossbows, Slings, Blowguns)
      return (
        low.includes('bow') || 
        low.includes('crossbow') || 
        low.includes('sling') || 
        low.includes('blowgun')
      );
    }

    function ensureWeaponSetsData() {
      if (!character) return;
      if (!character.tactical) character.tactical = {};

      const isRangedMode = window._combatOffenseMode === 'ranged';

      const getValidMainWeapon = () => {
        if (isRangedMode) {
          const equippedMain = character.bodySlots?.mainHand?.name && character.bodySlots.mainHand.name !== '-' ? character.bodySlots.mainHand.name : null;
          if (equippedMain && equippedMain !== 'None' && isRangedOrThrownWeapon(equippedMain)) return equippedMain;
          if (character.tactical.selectedRangedWeapon && isRangedOrThrownWeapon(character.tactical.selectedRangedWeapon)) return character.tactical.selectedRangedWeapon;
          const firstRanged = (character.weapons || []).find(w => w && w.name && isRangedOrThrownWeapon(w));
          if (firstRanged && firstRanged.name) return firstRanged.name;
          const gearRanged = (character.gearPool || []).find(g => g && g.name && isRangedOrThrownWeapon(g));
          if (gearRanged && gearRanged.name) return gearRanged.name;
          return 'Composite Longbow';
        } else {
          const equippedMain = character.bodySlots?.mainHand?.name && character.bodySlots.mainHand.name !== '-' ? character.bodySlots.mainHand.name : null;
          if (equippedMain && equippedMain !== 'None' && !isRangedOnlyWeapon(equippedMain)) return equippedMain;
          if (character.activeWeapon && character.activeWeapon !== 'None' && !isRangedOnlyWeapon(character.activeWeapon)) return character.activeWeapon;
          const firstMelee = (character.weapons || []).find(w => w && w.name && !isRangedOnlyWeapon(w));
          if (firstMelee && firstMelee.name) return firstMelee.name;
          return 'Unarmed Strike';
        }
      };

      const getValidOffWeapon = (mainWep) => {
        if (isRangedMode) {
          const isTwoHanded = isRangedOnlyWeapon(mainWep);
          if (isTwoHanded) {
            const equippedOff = character.bodySlots?.offHand?.name;
            if (equippedOff && equippedOff.toLowerCase().includes('buckler')) return equippedOff;
            return 'None';
          }
          const otherWep = (character.weapons || []).find(w => w && w.name && isRangedOrThrownWeapon(w) && !isRangedOnlyWeapon(w))?.name;
          if (otherWep) return otherWep;
          return 'None';
        } else {
          const equippedOff = character.bodySlots?.offHand?.name && character.bodySlots.offHand.name !== '-' ? character.bodySlots.offHand.name : null;
          if (equippedOff && equippedOff !== 'None' && !isRangedOnlyWeapon(equippedOff)) return equippedOff;
          const otherWep = (character.weapons || []).find(w => w && w.name && w.name !== mainWep && !isRangedOnlyWeapon(w))?.name;
          if (otherWep) return otherWep;
          return 'None';
        }
      };

      if (!character.tactical.weaponSets) {
        const mainWep = getValidMainWeapon();
        const secondWep = getValidOffWeapon(mainWep);
        const autoGrip = (isRangedMode && isRangedOnlyWeapon(mainWep)) ? '2-Hand' : '1-Hand';

        character.tactical.weaponSets = {
          activeSets: [1],
          activeSet: 1,
          set1: {
            name: 'Main Hand',
            mainWeapon: mainWep,
            grip: autoGrip
          },
          set2: {
            name: 'Off-Hand',
            mainWeapon: secondWep,
            grip: 'Off-Hand'
          }
        };
      } else {
        if (!Array.isArray(character.tactical.weaponSets.activeSets)) {
          const prev = character.tactical.weaponSets.activeSet;
          character.tactical.weaponSets.activeSets = prev === 'both' ? [1, 2] : (prev === 2 ? [2] : [1]);
        }
        if (!character.tactical.weaponSets.set1) {
          character.tactical.weaponSets.set1 = { name: 'Main Hand', mainWeapon: getValidMainWeapon(), grip: isRangedMode ? '2-Hand' : '1-Hand' };
        }
        if (!character.tactical.weaponSets.set2) {
          character.tactical.weaponSets.set2 = { name: 'Off-Hand', mainWeapon: getValidOffWeapon(character.tactical.weaponSets.set1.mainWeapon), grip: 'Off-Hand' };
        }

        const s1Wep = character.tactical.weaponSets.set1.mainWeapon;
        if (isRangedMode) {
          if (!s1Wep || s1Wep === 'None' || !isRangedOrThrownWeapon(s1Wep)) {
            character.tactical.weaponSets.set1.mainWeapon = getValidMainWeapon();
            if (isRangedOnlyWeapon(character.tactical.weaponSets.set1.mainWeapon)) {
              character.tactical.weaponSets.set1.grip = '2-Hand';
            }
          }
        } else {
          if (isRangedOnlyWeapon(s1Wep) || !s1Wep || s1Wep === 'None') {
            character.tactical.weaponSets.set1.mainWeapon = getValidMainWeapon();
          }
        }

        if (typeof hydrateGearItemStats === 'function') {
          (character.weapons || []).forEach(w => { if (w) hydrateGearItemStats(w); });
          if (character.bodySlots?.mainHand?.name && character.bodySlots.mainHand.name !== '-') hydrateGearItemStats(character.bodySlots.mainHand);
          if (character.bodySlots?.offHand?.name && character.bodySlots.offHand.name !== '-') hydrateGearItemStats(character.bodySlots.offHand);
        }

        const currentMainWep = character.tactical.weaponSets.set1.mainWeapon;
        const mainIsDouble = typeof RuleEngine !== 'undefined' && RuleEngine.isDoubleWeapon ? RuleEngine.isDoubleWeapon(currentMainWep) : false;
        const mainIsTwoHand = typeof RuleEngine !== 'undefined' ? RuleEngine.isTwoHandedWeapon(currentMainWep) : isRangedOnlyWeapon(currentMainWep);
        const hasOversized = typeof RuleEngine !== 'undefined' ? RuleEngine.hasOversizedWeaponFeat(character) : false;

        if (mainIsDouble) {
          // Double Weapon occupies both hands: Set 2 always mirrors Set 1's Double Weapon
          character.tactical.weaponSets.set2.mainWeapon = currentMainWep;
          character.tactical.weaponSets.set2.grip = 'Off-Hand';
          const isTwfOn = character.tactical.weaponSets.activeSets.includes(2);
          character.tactical.weaponSets.set1.grip = isTwfOn ? '1-Hand' : '2-Hand';
          character.activeOffHand = isTwfOn ? currentMainWep : 'None';
        } else if (mainIsTwoHand && !hasOversized) {
          // Rule 1, 2, 3: Two-handed weapon without oversized feat forces 2-Hand grip, empties Set 2, and limits to single weapon
          const isMainSlotInactive = character.bodySlots?.mainHand?.active === false;
          character.tactical.weaponSets.set1.grip = '2-Hand';
          character.tactical.weaponSets.set2.mainWeapon = 'None';
          character.tactical.weaponSets.set2.grip = 'Off-Hand';
          character.tactical.weaponSets.activeSets = isMainSlotInactive ? [] : [1];
          character.tactical.weaponSets.activeSet = isMainSlotInactive ? 'none' : 1;
          character.activeOffHand = 'None';
        } else {
          let s2Wep = character.tactical.weaponSets.set2.mainWeapon;
          if (!isRangedMode && (!s2Wep || s2Wep === 'None') && character.bodySlots?.offHand?.name && character.bodySlots.offHand.name !== '-' && character.bodySlots.offHand.name !== 'None') {
            character.tactical.weaponSets.set2.mainWeapon = character.bodySlots.offHand.name;
            s2Wep = character.tactical.weaponSets.set2.mainWeapon;
          }
          if (isRangedMode) {
            if (s2Wep && s2Wep !== 'None' && !isRangedOrThrownWeapon(s2Wep) && !s2Wep.toLowerCase().includes('buckler')) {
              character.tactical.weaponSets.set2.mainWeapon = 'None';
            }
          } else {
            if (s2Wep && s2Wep !== 'None' && isRangedOnlyWeapon(s2Wep)) {
              character.tactical.weaponSets.set2.mainWeapon = getValidOffWeapon(character.tactical.weaponSets.set1.mainWeapon);
            }
          }
          const resolvedS2 = character.tactical.weaponSets.set2.mainWeapon;
          const isTwfDual = character.tactical.weaponSets.activeSets.includes(1) && character.tactical.weaponSets.activeSets.includes(2) && resolvedS2 && resolvedS2 !== 'None';
          if (isTwfDual) {
            character.tactical.weaponSets.set1.grip = '1-Hand';
            character.activeWeapon = character.tactical.weaponSets.set1.mainWeapon;
            character.activeOffHand = resolvedS2;
          } else if (!character.tactical.weaponSets.activeSets.includes(2)) {
            character.activeOffHand = 'None';
          }
        }

        if (!character.tactical.weaponSets.set1.name || character.tactical.weaponSets.set1.name.includes('Buckler') || character.tactical.weaponSets.set1.name.includes('Set I')) {
          character.tactical.weaponSets.set1.name = 'Main Hand';
        }
        if (!character.tactical.weaponSets.set2.name || character.tactical.weaponSets.set2.name.includes('Set II')) {
          character.tactical.weaponSets.set2.name = 'Off-Hand';
        }
      }
    }

    // Helper function to calculate combat display stats for a weapon / shield
    // Session-only in-memory toggle state for weapon situational damage riders (e.g. "+1d6 vs. undead").
    // Resets on page reload so forgotten encounter-specific riders never leak across sessions or mutate save schema.
    const _sessionActiveRidersByWeapon = new Map();
    function getSessionActiveRiders(wepKey) {
      const k = String(wepKey || '').trim().toLowerCase();
      if (!k) return [];
      const set = _sessionActiveRidersByWeapon.get(k);
      return set ? Array.from(set) : [];
    }
    function toggleSessionSituationalRider(wepKey, riderId) {
      const k = String(wepKey || '').trim().toLowerCase();
      const r = String(riderId || '').trim();
      if (!k || !r) return;
      let set = _sessionActiveRidersByWeapon.get(k);
      if (!set) { set = new Set(); _sessionActiveRidersByWeapon.set(k, set); }
      if (set.has(r)) set.delete(r); else set.add(r);
      renderWeaponSetsUI();
      if (typeof renderAttackActionButtons === 'function') renderAttackActionButtons();
      if (window.Sheet && window.Sheet.play && typeof window.Sheet.play.scheduleRender === 'function') {
        window.Sheet.play.scheduleRender({ dirty: ['offense'] });
      }
    }
    function getRiderWeaponKey(wep, fallbackName, isOffHand) {
      const base = String((wep && (wep.id || wep.name)) || fallbackName || '').trim();
      if (!base) return '';
      const isDouble = Boolean(wep && typeof RuleEngine !== 'undefined' && RuleEngine.isDoubleWeapon && RuleEngine.isDoubleWeapon(wep));
      return (isDouble && isOffHand) ? `${base}::off` : base;
    }
    function renderSituationalRiderPillsHtml(stats) {
      const list = stats && Array.isArray(stats.situationalDamageParts) ? stats.situationalDamageParts : [];
      if (list.length === 0) return '';
      const wKeyAttr = UI.escapeAttr(stats.riderWeaponKey || '');
      const pills = list.map(p => {
        const isOn = !!p.active;
        const critSuffix = p.onCritOnly ? ' (on crit)' : '';
        const lbl = `+${p.dice} ${p.condition || p.source || ''}${critSuffix}`.trim();
        const cls = isOn
          ? 'text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-amber-500 text-slate-950 border border-amber-400 transition cursor-pointer'
          : 'text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-slate-800/80 text-slate-300 border border-slate-600/70 hover:border-amber-400/70 hover:text-amber-200 transition cursor-pointer';
        const critNote = p.onCritOnly
          ? 'applies only on critical hit'
          : (p.multiplyOnCrit ? 'multiplies on critical hit' : 'does not multiply on critical hit');
        return `<button type="button" data-action="combat:toggle-situational-rider" data-weapon-key="${wKeyAttr}" data-rider-id="${UI.escapeAttr(p.riderId || '')}" class="${cls}" title="${UI.escapeAttr((p.source || 'Situational Rider') + ' — toggleable (' + critNote + ')')}">${isOn ? '✓ ' : '+ '}${UI.escapeHtml(lbl)}</button>`;
      }).join('');
      return `<div class="flex items-center gap-1 flex-wrap mt-1">${pills}</div>`;
    }

    function getWeaponCombatDisplayStats(wepName, grip = '1-Hand', isOffHand = false) {
      if (!character || !wepName || wepName === 'None' || wepName === '-') {
        if (isOffHand) {
          return {
            dmgStr: '-',
            critStr: '-',
            dmgType: 'Empty Hand',
            isShield: false,
            isWeapon: false
          };
        }
        return {
          dmgStr: '1d3+0 (Unarmed)',
          critStr: '20 / x2',
          dmgType: 'Bludgeoning',
          isWeapon: false
        };
      }

      const lower = wepName.toLowerCase();
      const offItem = character.bodySlots?.offHand;
      const isShieldItemMatch = isShieldItem(offItem && offItem.name === wepName ? offItem : wepName);

      if (isShieldItemMatch) {
        const isBuckler = isBucklerItem(wepName);
        const isHeavy = lower.includes('heavy');
        const shieldItem = (offItem && offItem.name === wepName)
          ? offItem
          : (findWeaponEverywhere(wepName) || { name: wepName, type: 'Shield', category: 'Shield' });
        const shieldDbEntry = RuleEngine.getMasterDbEntry(shieldItem, 'Shield');
        const chassis = RuleEngine.resolveArmorChassis(shieldItem, shieldDbEntry);
        const shieldAc = (chassis && chassis.total > 0) ? chassis.total : (isHeavy ? 2 : 1);
        if (isBuckler) {
          return {
            dmgStr: 'No Attack',
            critStr: '-',
            dmgType: 'Shield',
            shieldAcText: `+${shieldAc} Shield AC`,
            isShield: true,
            isBuckler: true
          };
        }
        // Shield bash damage from the same canonical bash weapon the attack chain uses (STR + enhancement included).
        const bashWep = RuleEngine.buildShieldBashWeapon(shieldItem, character);
        if (!bashWep) {
          return {
            dmgStr: 'No Attack',
            critStr: '-',
            dmgType: 'Shield',
            shieldAcText: `+${shieldAc} Shield AC`,
            isShield: true,
            isWeapon: false
          };
        }
        let bashDmgStr = bashWep.dice;
        let bashCritStr = `${bashWep.critMin === 20 ? '20' : `${bashWep.critMin}-20`} / x${bashWep.critMult}`;
        let bashDmgType = bashWep.dmgType;
        try {
          const bashEval = RuleEngine.evaluateWeaponAttack(character, bashWep, { grip: isOffHand ? 'Off-Hand' : grip });
          const flat = Number(bashEval.netFlatDamage) || 0;
          bashDmgStr = `${bashEval.baseDice || bashWep.dice}${flat >= 0 ? '+' : ''}${flat}`;
          bashCritStr = `${bashEval.critMin === 20 ? '20' : `${bashEval.critMin}-20`} / x${bashEval.critMult}`;
          bashDmgType = bashEval.damageType || bashWep.dmgType;
        } catch (e) {
          reportError('getWeaponCombatDisplayStats: shield bash', e);
        }
        return {
          dmgStr: bashDmgStr,
          critStr: bashCritStr,
          dmgType: bashDmgType,
          shieldAcText: `+${shieldAc} Shield AC`,
          bashEnhancement: bashWep.enhancementBonus,
          isShield: true,
          isWeapon: true
        };
      }

      let wep = findWeaponEverywhere(wepName);
      if (isOffHand && typeof RuleEngine !== 'undefined' && RuleEngine.isDoubleWeapon && RuleEngine.isDoubleWeapon(wep || wepName) && RuleEngine.getDoubleWeaponOffHandHeadStats) {
        wep = RuleEngine.getDoubleWeaponOffHandHeadStats(wep || wepName);
      }
      if (!wep) {
        return {
          dmgStr: '1d6',
          critStr: '20 / x2',
          dmgType: 'Physical',
          isWeapon: true
        };
      }

      // Ranged combat mode calculation for cards (Unified with RuleEngine)
      if (window._combatOffenseMode === 'ranged' && !isShieldItemMatch) {
        const at = getRequiredAmmunitionType(wepName);
        const t = character.tactical || {};

        // 1. Collect all active qualified ranged modifiers
        const activeRangedMods = [];
        const qualifiedRanged = typeof getQualifiedRangedModifiersList === 'function' ? getQualifiedRangedModifiersList() : [];
        qualifiedRanged.forEach(m => {
          // Point Blank Shot is evaluated natively from V3 feat effects inside RuleEngine.evaluateWeaponAttack.
          if (m && m.active && m.id !== 'pointBlankShot') {
            activeRangedMods.push({
              name: m.name,
              bonusAtk: m.bonusAtk || 0,
              bonusDmg: m.bonusDmg || 0,
              dice: m.dice || '',
              bonusType: m.bonusType || 'untyped',
              combatScope: 'ranged'
            });
          }
        });

        // 2. Collect selected ammunition modifier
        const selArrow = t.selectedArrow || 'standard';
        let arrowAtk = 0;
        let arrowDmg = 0;
        let arrowDice = '';
        let arrowBonusType = 'enhancement';
        if (selArrow === 'masterwork') { arrowAtk = 1; }
        else if (selArrow === 'plus1') { arrowAtk = 1; arrowDmg = 1; }
        else if (selArrow === 'plus2') { arrowAtk = 2; arrowDmg = 2; }
        else if (selArrow === 'silver') { arrowDmg = -1; arrowBonusType = 'penalty'; }
        else if (selArrow === 'fire') { arrowDice = '1d6 (Fire)'; }
        else if (selArrow === 'acid') { arrowDice = '1d6 (Acid)'; }
        else if (selArrow === 'shock') { arrowDice = '1d6 (Electricity)'; }

        if (arrowAtk || arrowDmg || arrowDice) {
          activeRangedMods.push({
            name: `Ammo (${selArrow})`,
            bonusAtk: arrowAtk,
            bonusDmg: arrowDmg,
            dice: arrowDice,
            bonusType: arrowBonusType,
            combatScope: 'ranged'
          });
        }

        if (typeof RuleEngine !== 'undefined' && RuleEngine.evaluateWeaponAttack) {
          try {
            const riderWepKey = getRiderWeaponKey(wep, wepName, isOffHand);
            const evalRes = RuleEngine.evaluateWeaponAttack(character, wep, {
              grip: isOffHand ? 'Off-Hand' : 'Ranged',
              customModifiers: activeRangedMods,
              manyshot: !!t.manyshot,
              activeRiders: getSessionActiveRiders(riderWepKey)
            });

            const activeDiceMods = activeRangedMods.filter(m => m.dice);
            const activeModKeys = new Set(activeDiceMods.map(m => String(m?.name || '').toLowerCase().trim()).filter(Boolean));
            let extraDiceStr = '';
            if (activeDiceMods.length > 0) {
              extraDiceStr = ' + ' + activeDiceMods.map(m => `${m.dice} (${m.name || 'Rider'})`).join(' + ');
            }
            const rolledExtra = [
              ...(Array.isArray(evalRes.extraDamageParts) ? evalRes.extraDamageParts : []),
              ...(Array.isArray(evalRes.activeSituationalDamageParts) ? evalRes.activeSituationalDamageParts : [])
            ].filter(ep => {
              const srcLow = String(ep?.source || '').toLowerCase().trim();
              return !(srcLow && activeModKeys.has(srcLow));
            });
            if (rolledExtra.length > 0) {
              extraDiceStr += ' + ' + rolledExtra.map(ep => `${ep.dice} (${ep.source || ep.type || 'Extra'})`).join(' + ');
            }

            const flatDmg = evalRes.netFlatDamage;
            const flatStr = flatDmg !== 0 ? (flatDmg > 0 ? `+${flatDmg}` : `${flatDmg}`) : '';
            const dmgStr = `${evalRes.baseDice}${flatStr}${extraDiceStr}`;
            const critRange = evalRes.critMin === 20 ? '20' : `${evalRes.critMin}-20`;
            const critStr = `${critRange} / x${evalRes.critMult}`;

            let dmgType = evalRes.damageType || (at === 'bullet' ? 'Bludgeoning' : 'Piercing');

            return {
              dmgStr,
              critStr,
              dmgType,
              finesseMod: evalRes.attackStatMod,
              isFinesse: false,
              isWeapon: true,
              hasExtraMods: flatDmg !== 0 || extraDiceStr !== '' || activeRangedMods.length > 0 || rolledExtra.length > 0,
              situationalDamageParts: evalRes.situationalDamageParts || [],
              riderWeaponKey: riderWepKey,
              keen: !!wep.keen,
              enhancementBonus: Number(wep.enhancementBonus) || 0
            };
          } catch (e) {
            console.warn('Ranged evaluateWeaponAttack error:', e);
          }
        }
      }

      if (typeof RuleEngine !== 'undefined' && RuleEngine.evaluateWeaponAttack) {
        try {
          const paVal = Number(character.tactical?.powerAttack) || 0;
          const flanking = !!(character.tactical?.flanking);
          const charge = !!(character.tactical?.charge);
          const hg = character.tactical?.higherGround ?? false;
          const activeMods = (character.tacticalRiders || []).filter(m => m && m.active);
          const nonChainMods = activeMods.filter(m => {
        if (!m || !m.name) return false;
        if (m.name.includes('TWF') || m.name.includes('Two-Weapon') || m.name.includes('Flurry')) return false;
        if (m.combatScope === 'ranged' || m.scope === 'Ranged Only') return false;
        return true;
      });

          const riderWepKey = getRiderWeaponKey(wep, wepName, isOffHand);
          const evalRes = RuleEngine.evaluateWeaponAttack(character, wep, {
            grip: isOffHand ? 'Off-Hand' : grip,
            powerAttack: isOffHand ? 0 : paVal,
            flanking,
            charge,
            higherGround: hg,
            activeStance: character.activeStance || 'None',
            customModifiers: nonChainMods,
            activeRiders: getSessionActiveRiders(riderWepKey)
          });

          const activeDiceMods = activeMods.map(m => ({ m, roll: getRiderRollBlock(m) })).filter(x => x.roll && x.roll.dice);
          const activeModKeys = new Set(activeDiceMods.map(x => String(x.m?.name || '').toLowerCase().trim()).filter(Boolean));
          const hasSneakMod = activeDiceMods.some(x => {
            const n = String(x.m?.name || '').toLowerCase();
            return n.includes('sneak') || n.includes('skirmish');
          });
          let extraDiceStr = '';
          if (activeDiceMods.length > 0) {
            extraDiceStr = ' + ' + activeDiceMods.map(x => `${x.roll.dice}${x.m?.name ? ` (${x.m.name})` : ''}`).join(' + ');
          }
          // Single-source engine pipeline: always-on extraDamageParts + toggled activeSituationalDamageParts (deduped against activeMods)
          const rolledExtra = [
            ...(Array.isArray(evalRes.extraDamageParts) ? evalRes.extraDamageParts : []),
            ...(Array.isArray(evalRes.activeSituationalDamageParts) ? evalRes.activeSituationalDamageParts : [])
          ].filter(ep => {
            const srcLow = String(ep?.source || '').toLowerCase().trim();
            if (srcLow && activeModKeys.has(srcLow)) return false;
            if (hasSneakMod && ep?.entryId === 'cab-sneak-attack') return false;
            return true;
          });
          if (rolledExtra.length > 0) {
            extraDiceStr += ' + ' + rolledExtra.map(ep => `${ep.dice} (${ep.source || ep.type || 'Extra'})`).join(' + ');
          }

          const flatDmg = evalRes.netFlatDamage;
          let basePart = `${evalRes.baseDice}${flatDmg >= 0 ? '+' : ''}${flatDmg}`;
          if (evalRes.chargeMultiplier > 1) {
            basePart += ` (Charge: x${evalRes.chargeMultiplier})`;
          }
          const dmgStr = `${basePart}${extraDiceStr}`;
          const critRange = evalRes.critMin === 20 ? '20' : `${evalRes.critMin}-20`;
          const critStr = `${critRange} / x${evalRes.critMult}`;

          let dmgType = evalRes.damageType || 'Piercing';

          const hasExtraMods = (paVal > 0 && !isOffHand) || activeDiceMods.length > 0 || rolledExtra.length > 0 || nonChainMods.some(m => getRiderStatBonus(m, 'damage') !== 0);

          return {
            dmgStr,
            critStr,
            dmgType,
            finesseMod: evalRes.attackStatMod,
            isFinesse: evalRes.attackStatName && evalRes.attackStatName.includes('Weapon Finesse'),
            isWeapon: true,
            hasExtraMods,
            situationalDamageParts: evalRes.situationalDamageParts || [],
            riderWeaponKey: riderWepKey,
            keen: !!wep.keen,
            enhancementBonus: Number(wep.enhancementBonus) || 0
          };
        } catch (e) {
          console.warn('getWeaponCombatDisplayStats error:', e);
        }
      }

      return {
        dmgStr: wep?.dice || '1d6',
        critStr: '20 / x2',
        dmgType: 'Physical',
        isWeapon: true
      };
    }

    function getCharacterSpecialAttackAbilities(char) {
      if (!char) return [];
      if (typeof RuleEngine !== 'undefined' && typeof RuleEngine.deriveSpecialAttacks === 'function') {
        const dbList = (typeof masterDb !== 'undefined' && Array.isArray(masterDb) && masterDb.length > 0)
          ? masterDb
          : (Array.isArray(char.customDb) ? char.customDb : []);
        return RuleEngine.deriveSpecialAttacks(char, char.legoEvaluation, dbList);
      }
      return [];
    }
    window.getCharacterSpecialAttackAbilities = getCharacterSpecialAttackAbilities;

    // Utility and healing sub-powers (the "Abilities" section of the Activated Abilities & Items card).
    function getCharacterActivatedAbilities(char) {
      if (!char) return [];
      if (typeof RuleEngine !== 'undefined' && typeof RuleEngine.deriveActivatedAbilities === 'function') {
        const dbList = (typeof masterDb !== 'undefined' && Array.isArray(masterDb) && masterDb.length > 0)
          ? masterDb
          : (Array.isArray(char.customDb) ? char.customDb : []);
        return RuleEngine.deriveActivatedAbilities(char, char.legoEvaluation, dbList);
      }
      return [];
    }

    // Attack cards plus ability cards: key lookups (roll / recharge / ready / quick search) span both lists.
    function getCharacterAllSpecialCards(char) {
      return getCharacterSpecialAttackAbilities(char).concat(getCharacterActivatedAbilities(char));
    }

    function renderSpecialAttackAbilityCardsHtml(char, list) {
      const abilities = Array.isArray(list) ? list : getCharacterSpecialAttackAbilities(char);
      if (!abilities || abilities.length === 0) return '';

      const curRound = Number(char.tactical?.round || char.encounterRound) || 1;
      const esc = (str) => String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

      return abilities.map(ab => {
        const cdEntry = char.tactical?.abilityCooldowns?.[ab.key];
        const readyRoundFromTactical = (cdEntry && typeof cdEntry === 'object') ? Number(cdEntry.readyRound || 0) : Number(cdEntry || 0);
        const remFromTactical = Math.max(0, readyRoundFromTactical - curRound);
        const remainingRounds = ab.cooldownRemaining !== undefined ? Math.max(remFromTactical, Number(ab.cooldownRemaining) || 0) : remFromTactical;
        const readyRound = readyRoundFromTactical > curRound ? readyRoundFromTactical : (remainingRounds > 0 ? curRound + remainingRounds : 0);
        const isOnCooldown = remainingRounds > 0;

        // RuleEngine.deriveSpecialAttacks resolves the V3 roll blocks into dmgFormula / dmgType (bonus included).
        const dmgFormula = String(ab.dmgFormula || ab.dice || '1d6');
        const dmgType = ab.dmgType || 'Damage';

        let dcBadgeHtml = '';
        let dcSummaryStr = '';
        if (ab.save || ab.dcFormula) {
          const dcEval = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.evaluateAbilitySaveDc === 'function')
            ? RuleEngine.evaluateAbilitySaveDc({ dcFormula: ab.dcFormula, benefit: ab.benefit, spellLevel: ab.spellLevel }, char)
            : null;
          if (dcEval) {
            dcBadgeHtml = `<span class="text-[10px] font-black px-1.5 rounded bg-amber-500/25 text-amber-200 border border-amber-500/50">🛡️ ${esc(ab.save || 'Save')} DC ${dcEval.dc}</span>`;
            dcSummaryStr = `${ab.save || 'Save'} DC ${dcEval.dc} [${dcEval.breakdown}]`;
          } else if (ab.save) {
            dcBadgeHtml = `<span class="text-[10px] font-bold px-1.5 rounded bg-amber-500/20 text-amber-200 border border-amber-500/40">🛡️ ${esc(ab.save)}</span>`;
            dcSummaryStr = ab.save;
          }
        }

        const safeKeyAttr = esc(ab.key);
        const isUtility = Boolean(ab.utility);
        const isExhausted = Boolean(ab.isExhausted);
        const usesBadgeHtml = (ab.usesMax || (ab.itemChargeRef && ab.usesLeft !== null))
          ? `<span class="text-[10px] font-black px-1.5 rounded ${isExhausted ? 'text-rose-300 border border-rose-500/60' : 'text-sky-200 border border-sky-500/50'}">${isExhausted ? 'USED UP' : (ab.itemChargeRef ? (ab.usesMax ? `${ab.usesLeft}/${ab.usesMax} CHARGES` : `${ab.usesLeft} ${ab.usesLeft === 1 ? 'CHARGE' : 'CHARGES'}`) : `${ab.usesLeft}/${ab.usesMax} ${ab.usageMode === 'charges' ? 'CHARGES' : (ab.usageMode === 'perEncounter' ? 'PER ENCOUNTER' : (ab.usageMode === 'perHour' ? 'PER HOUR' : 'PER DAY'))}`)}</span>`
          : (ab.usageText && !ab.rechargeDice ? `<span class="text-[10px] font-bold px-1.5 rounded text-sky-200 border border-sky-500/50">${esc(ab.usageText)}</span>` : '');
        const dv = ab.delivery || {};
        const sgnNum = (n) => (Number(n) >= 0 ? `+${Number(n)}` : `${Number(n)}`);
        const deliveryBadgesHtml = [
          dv.isBreath ? '<span class="text-[10px] font-bold px-1.5 rounded bg-amber-500/20 text-amber-200 border border-amber-500/40">🐉 Breath Weapon</span>' : '',
          dv.attackKind ? `<span class="text-[10px] font-bold px-1.5 rounded bg-rose-950/70 text-rose-300 border border-rose-500/50" title="${esc(dv.toHitBreakdown)}">🎯 ${esc(dv.attackLabel)} ${sgnNum(dv.toHit)} vs ${esc(dv.vsAc)}</span>` : '',
          dv.shape ? `<span class="text-[10px] font-bold px-1.5 rounded bg-sky-950/70 text-sky-300 border border-sky-500/50" title="${esc(dv.areaLabel)}">📐 ${esc([dv.areaSize, dv.shape].filter(Boolean).join(' '))}${dv.areaMode ? ` (${esc(dv.areaMode)})` : ''}</span>`
            : (dv.areaLabel && !(dv.isRay && /^rays?$/i.test(dv.areaLabel)) ? `<span class="text-[10px] font-bold px-1.5 rounded bg-sky-950/70 text-sky-300 border border-sky-500/50">📐 ${esc(dv.areaLabel)}</span>` : ''),
          dv.rangeLabel ? `<span class="text-[10px] font-bold px-1.5 rounded bg-sky-950/70 text-sky-300 border border-sky-500/50">📏 ${esc(dv.rangeLabel)}</span>` : ''
        ].filter(Boolean).join('');
        const hasDeliveryInfo = Boolean(ab.delivery);
        const isHealing = Boolean(ab.healing);
        const healFormula = String(ab.healFormula || '');
        const firstRowHtml = isUtility
          ? `<span class="text-slate-400 font-sans text-[10px] uppercase tracking-wider">Effect:</span>
              <span class="font-sans text-slate-200 text-[10px]">${esc(ab.summary || 'See ability description')}</span>`
          : isHealing
          ? `<span class="text-slate-400 font-sans text-[10px] uppercase tracking-wider">Healing:</span>
              <span class="font-bold text-emerald-300">${esc(healFormula)} HP</span>
              ${dcSummaryStr ? `<span class="text-slate-600">•</span><span class="text-amber-200/90 text-[10px]">${esc(dcSummaryStr)}</span>` : ''}`
          : `<span class="text-slate-400 font-sans text-[10px] uppercase tracking-wider">Damage:</span>
              <span class="font-bold text-amber-300">${esc(dmgFormula)} ${esc(dmgType)}</span>
              ${dcSummaryStr ? `<span class="text-slate-600">•</span><span class="text-amber-200/90 text-[10px]">${esc(dcSummaryStr)}</span>` : ''}`;

        const titleAttr = ab.sourceLabel ? (ab.name + ' (' + ab.sourceLabel + ')') : ab.name;
        return `
        <!-- SPECIAL ATTACK / BREATH WEAPON CARD -->
        <div data-action="combat:special-attack-roll" data-ability-key="${safeKeyAttr}" class="p-2.5 rounded-xl border transition-all cursor-pointer select-none flex items-center justify-between gap-2 ${isOnCooldown ? 'bg-gradient-to-r to-slate-900/90 border-purple-500/60 text-purple-200 shadow-md' : 'bg-gradient-to-r to-slate-900/90 border-emerald-500/80 text-emerald-100 shadow-md shadow-emerald-950/40 ring-1 ring-emerald-500/30 hover:border-emerald-400'}">
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-1.5 flex-wrap">
              <span class="text-xs">${isOnCooldown ? '⏳' : (isUtility ? '✨' : (isHealing ? '💚' : '🔥'))}</span>
              <span class="text-xs font-black truncate text-white" title="${esc(titleAttr)}">${esc(ab.name)}</span>
              ${ab.isMultiPowerItem && ab.sourceLabel ? `<span class="text-[10px] text-slate-400 font-medium truncate">(${esc(ab.sourceLabel)})</span>` : ''}
              ${isOnCooldown
                ? `<span class="text-[10px] font-black px-1.5 rounded text-purple-200 border border-purple-400/60">⏳ COOLDOWN: ${remainingRounds} ${remainingRounds === 1 ? 'ROUND' : 'ROUNDS'} LEFT (R${readyRound})</span>`
                : (isExhausted
                  ? `<span class="text-[10px] font-black px-1.5 rounded text-rose-300 border border-rose-500/60">DEPLETED</span>`
                  : `<span class="text-[10px] font-black px-1.5 rounded text-emerald-300 border border-emerald-500/50">READY</span>`)
              }
              ${usesBadgeHtml}
              ${dcBadgeHtml}
              ${hasDeliveryInfo ? deliveryBadgesHtml : (ab.range ? `<span class="text-[10px] font-bold px-1.5 rounded bg-sky-950/70 text-sky-300 border border-sky-500/50">📏 ${esc(ab.range)}</span>` : '')}
            </div>
            <!-- Row 1: Damage & Save Breakdown -->
            <div class="text-[10px] font-mono mt-0.5 flex items-center gap-1.5 flex-wrap">
              ${firstRowHtml}
            </div>
            <!-- Row 2: Action & Recharge -->
            <div class="text-[10px] font-mono flex items-center gap-1.5 flex-wrap">
              <span class="text-slate-500 font-sans uppercase text-[10px] tracking-wider">Action:</span>
              <span class="text-slate-300 font-semibold">${esc(ab.action || 'Standard Action')}</span>
              ${ab.recharge ? `<span class="text-slate-600">•</span><span class="text-purple-300">⏳ Recharge: ${esc(ab.recharge)}</span>` : ''}
            </div>
          </div>
          <div class="shrink-0 flex items-center gap-1.5">
            ${isOnCooldown ? `
              <button type="button" data-action="combat:special-attack-ready" data-ability-key="${safeKeyAttr}" class="text-[10px] font-bold px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-purple-200 border border-purple-500/50 transition cursor-pointer" title="Clear round cooldown and mark Ready">
                ↺ Ready
              </button>
            ` : ((ab.usesMax > 0 && ab.usesUsed > 0 && !ab.itemChargeRef) ? `
              <button type="button" data-action="combat:power-uses-reset" data-ability-key="${safeKeyAttr}" class="text-[10px] font-bold px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-200 border border-sky-500/50 transition cursor-pointer" title="Manual / GM reset of spent uses">
                ↺ Reset
              </button>
            ` : '')}
            <button type="button" data-action="combat:special-attack-roll" data-ability-key="${safeKeyAttr}" ${isExhausted ? 'disabled' : ''} class="text-[10px] font-black px-2.5 py-1.5 rounded-lg ${isExhausted ? 'bg-slate-800 text-slate-500 cursor-not-allowed opacity-60' : (isOnCooldown ? 'bg-purple-600 hover:bg-purple-500 text-white cursor-pointer' : 'bg-emerald-500 text-slate-950 cursor-pointer')} shadow transition active:scale-95 flex items-center gap-1">
              <span>${(ab.category === 'spell' || ab.attachedSpellId) ? '🔮' : (isUtility ? '✨' : (isHealing ? '💚' : '🔥'))}</span>
              <span>${isExhausted ? 'Depleted' : ((ab.category === 'spell' || ab.attachedSpellId) ? 'Cast' : (isUtility ? 'Use' : (isHealing ? `Roll ${esc(healFormula)} Healing` : `Roll ${esc(dmgFormula)}`)))}</span>
            </button>
          </div>
        </div>
        `;
      }).join('');
    }
    window.renderSpecialAttackAbilityCardsHtml = renderSpecialAttackAbilityCardsHtml;

    function buildSpecialAttackDispatchPayload(ab, waitRounds = 0) {
      return {
        abilityKey: ab.key,
        name: ab.name,
        cooldownRounds: Number(waitRounds) || 0,
        actionType: ab.actionType || ab.action || 'standard',
        resourceId: ab.resourceId || null,
        usageMode: ab.usageMode || '',
        usesMax: ab.usesMax || 0,
        itemChargeRef: ab.itemChargeRef || null
      };
    }

    function resetPowerUsesManual(abilityKey) {
      if (!character || !abilityKey) return;
      if (!window.CharStore.getDoc() && typeof character !== 'undefined') {
        window.CharStore._syncExternalCharacterRef(character);
      }
      window.CharStore.dispatch({
        type: 'combat/powerUsesReset',
        label: `Reset Uses: ${abilityKey}`,
        payload: { abilityKey },
        meta: { label: `Reset Uses: ${abilityKey}`, cloudSync: false }
      });
      renderWeaponSetsUI();
      if (typeof renderCockpitConsumables === 'function') renderCockpitConsumables();
      if (typeof showDiceTopToast === 'function') {
        showDiceTopToast({ icon: '↺', title: 'Uses Reset', breakdown: 'Ability uses restored to full.', total: 'Ready' }, { stack: true });
      }
    }

    function executeUtilityPowerUse(ab) {
      let waitRounds = 0;
      let rechargeNote = '';
      if (ab.rechargeDice && typeof parseAndRollDiceFormula === 'function') {
        const parsedRecharge = parseAndRollDiceFormula(ab.rechargeDice);
        if (parsedRecharge) {
          const curRound = Number(character.tactical?.round || character.encounterRound) || 1;
          waitRounds = Math.max(1, parsedRecharge.grandTotal);
          rechargeNote = `Recharge (${ab.rechargeDice}): ${waitRounds} rounds (Ready R${curRound + waitRounds})`;
        }
      }
      if (!window.CharStore.getDoc() && typeof character !== 'undefined') {
        window.CharStore._syncExternalCharacterRef(character);
      }
      window.CharStore.dispatch({
        type: 'combat/specialAttackRoll',
        label: `Use Ability: ${ab.name}`,
        payload: buildSpecialAttackDispatchPayload(ab, waitRounds),
        meta: { label: `Use Ability: ${ab.name}`, cloudSync: false }
      });
      const out = typeof window.CharStore.getLastOutcome === 'function' ? window.CharStore.getLastOutcome() : null;
      if (out && (out.status === 'uses_exhausted' || out.status === 'charge_source_missing')) {
        if (typeof showDiceTopToast === 'function') {
          showDiceTopToast({ icon: '⚠️', title: 'No Charges Left', breakdown: `${ab.name} has no charges/uses remaining.`, total: '0 left' }, { stack: true });
        }
        if (!_isCalmCombatOwned()) renderWeaponSetsUI();
        return;
      }
      if (typeof updateActionEconomyUI === 'function') updateActionEconomyUI();
      if (!_isCalmCombatOwned()) renderWeaponSetsUI();
      const usesNote = ab.usesMax ? `${Math.max(0, (ab.usesLeft || 0) - 1)}/${ab.usesMax} left` : '';
      // Slotless attached-spell (SLA / Psi-like) cast flow: reuse existing touch attack & Save DC pipelines (zero slot accounting)
      let slaTouchNote = '';
      let slaDcNote = '';
      const isAttachedSpell = Boolean(ab.category === 'spell' || ab.attachedSpellId);
      if (isAttachedSpell) {
        const dv = ab.delivery || {};
        if (dv.attackKind && typeof RuleEngine !== 'undefined' && typeof RuleEngine.evaluateTouchAttack === 'function') {
          const touchEval = RuleEngine.evaluateTouchAttack(character, { attackKind: dv.attackKind, name: ab.name });
          if (touchEval && Number.isFinite(Number(touchEval.total))) {
            const d20 = Math.floor(Math.random() * 20) + 1;
            const tot = d20 + Number(touchEval.total);
            const sg = Number(touchEval.total) >= 0 ? '+' : '-';
            slaTouchNote = `🎯 ${dv.attackLabel || 'Touch Attack'}: d20 [${d20}] ${sg} ${Math.abs(Number(touchEval.total))} = ${tot} vs ${dv.vsAc || 'Touch AC'}`;
          }
        }
        if (ab.save || ab.dcFormula) {
          const dcEval = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.evaluateAbilitySaveDc === 'function')
            ? RuleEngine.evaluateAbilitySaveDc({ dcFormula: ab.dcFormula, benefit: ab.benefit, spellLevel: ab.spellLevel }, character)
            : null;
          if (dcEval) slaDcNote = `🛡️ ${ab.save || 'Save'} DC ${dcEval.dc} [${dcEval.breakdown}]`;
          else if (ab.save) slaDcNote = `🛡️ ${ab.save}`;
        }
      }
      const breakdown = [slaTouchNote, slaDcNote, ab.summary, ab.action, rechargeNote, usesNote].filter(Boolean).join(' • ');
      // Healing powers also roll their heal dice (no attack roll, no save).
      let healTotal = null;
      let healNote = '';
      if (ab.healing && ab.healFormula && typeof parseAndRollDiceFormula === 'function') {
        const parsedHeal = parseAndRollDiceFormula(ab.healFormula);
        if (parsedHeal) {
          healTotal = parsedHeal.grandTotal;
          const healRolls = parsedHeal.diceGroups.map(g => `${g.notation}: [${g.rolls.join(', ')}]`).join(' • ');
          const healMod = parsedHeal.modifiers.reduce((a, b) => a + b, 0);
          healNote = `${healRolls}${healMod ? ` ${healMod >= 0 ? '+' : ''}${healMod}` : ''} Healing`;
          if (healTotal > 0 && window.CharStore && typeof window.CharStore.dispatch === 'function') {
            window.CharStore.dispatch({
              type: 'hud/adjustHp',
              payload: { mode: 'heal', amount: healTotal },
              meta: { label: `${ab.name} Heal (+${healTotal})`, cloudSync: false }
            });
          }
        }
      }
      const fullBreakdown = [healNote, breakdown].filter(Boolean).join(' • ');
      const icon = isAttachedSpell ? '🔮' : (healTotal !== null ? '💚' : '✨');
      const actionBadge = isAttachedSpell ? 'Cast' : 'Used';
      if (typeof addDiceHistoryEntry === 'function') {
        addDiceHistoryEntry(healTotal !== null
          ? { icon, title: `${ab.name} (Healing)`, formula: ab.healFormula, total: healTotal, breakdown: fullBreakdown }
          : { icon, title: `${ab.name}${isAttachedSpell ? ' (SLA)' : ''}`, formula: actionBadge, total: actionBadge, breakdown: fullBreakdown });
      } else if (typeof showDiceTopToast === 'function') {
        showDiceTopToast({ icon, title: ab.name, breakdown: fullBreakdown, total: healTotal !== null ? `${healTotal} HP` : actionBadge }, { stack: true });
      }
      if (window.Sheet && window.Sheet.results && typeof window.Sheet.results.publish === 'function') {
        window.Sheet.results.publish({
          kind: healTotal !== null ? 'heal' : 'utility',
          title: `${ab.name}${isAttachedSpell ? ' (SLA)' : ''}`,
          summary: healTotal !== null ? `+${healTotal} HP` : actionBadge,
          total: healTotal !== null ? `${healTotal} HP` : actionBadge,
          formula: healTotal !== null ? ab.healFormula : actionBadge,
          breakdown: fullBreakdown
        });
      }
    }

    function executeSpecialAttackAbilityRoll(abilityKey) {
      if (!character) return;
      const abilities = getCharacterAllSpecialCards(character);
      const ab = (typeof abilityKey === 'number' && !isNaN(abilityKey))
        ? abilities[abilityKey]
        : abilities.find(a => a.key === abilityKey || a.name.toLowerCase() === String(abilityKey || '').toLowerCase());
      if (!ab) return;
      if (ab.isOnCooldown) {
        if (typeof showDiceTopToast === 'function') {
          const left = Number(ab.cooldownRemaining) || 0;
          showDiceTopToast({
            icon: '⏳',
            title: 'Recharging',
            breakdown: `${ab.name} is recharging: ${left} ${left === 1 ? 'round' : 'rounds'} left${ab.readyRound ? ` (Ready R${ab.readyRound})` : ''}. Use ↺ Ready to override.`,
            total: `${left} left`
          }, { stack: true, toastId: 'special-attack-cooldown-toast' });
        }
        return;
      }

      window._lastCombatActivationUndo = {
        abilityKey: ab.key,
        spentActions: JSON.parse(JSON.stringify(character.tactical?.spentActions || {})),
        prevCooldown: character.tactical?.abilityCooldowns?.[ab.key] ? JSON.parse(JSON.stringify(character.tactical.abilityCooldowns[ab.key])) : null,
        prevPowerUse: character.powerUses?.[ab.key] ? JSON.parse(JSON.stringify(character.powerUses[ab.key])) : null,
        itemChargeRef: ab.itemChargeRef ? JSON.parse(JSON.stringify(ab.itemChargeRef)) : null
      };

      if (ab.isExhausted) {
        if (typeof showDiceTopToast === 'function') {
          showDiceTopToast({ icon: '⚠️', title: 'No Uses Left', breakdown: `${ab.name}: all ${ab.usesMax} use(s) are spent. Rest to recover them.`, total: '0 left' }, { stack: true, toastId: 'power-uses-exhausted-toast' });
        }
        return;
      }
      if (ab.utility || ab.healing) {
        executeUtilityPowerUse(ab);
        return;
      }

      // RuleEngine.deriveSpecialAttacks resolves the V3 roll blocks into dmgFormula / dmgType (bonus included).
      const dmgFormula = String(ab.dmgFormula || ab.dice || '1d6');
      const dmgType = ab.dmgType || 'Damage';

      if (typeof parseAndRollDiceFormula !== 'function') {
        if (typeof executeStandardCustomFormula === 'function') executeStandardCustomFormula(dmgFormula);
        return;
      }

      const parsedDmg = parseAndRollDiceFormula(dmgFormula);
      if (!parsedDmg) return;

      const dv = ab.delivery || {};
      let atkNote = '';
      let atkD20 = null;
      if (dv.attackKind && Number.isFinite(Number(dv.toHit))) {
        atkD20 = Math.floor(Math.random() * 20) + 1;
        const atkTotal = atkD20 + Number(dv.toHit);
        const sg = Number(dv.toHit) >= 0 ? '+' : '-';
        atkNote = `🎯 ${dv.attackLabel}: d20 [${atkD20}] ${sg} ${Math.abs(Number(dv.toHit))} = ${atkTotal} vs ${dv.vsAc}${atkD20 === 20 ? ' (Natural 20: threat)' : (atkD20 === 1 ? ' (Natural 1: miss)' : '')}`;
      }
      const shapeNote = dv.shape ? `📐 ${[dv.areaSize, dv.shape].filter(Boolean).join(' ')}${dv.areaMode ? ` (${dv.areaMode})` : ''}` : '';
      const dmgBreakdownParts = parsedDmg.diceGroups.map(g => `${g.notation}: [${g.rolls.join(', ')}]`);
      if (parsedDmg.modifiers.length > 0) {
        const modSum = parsedDmg.modifiers.reduce((a, b) => a + b, 0);
        if (modSum !== 0) dmgBreakdownParts.push(`${modSum >= 0 ? '+' : ''}${modSum}`);
      }

      // Evaluate live Save DC if present
      let dcNote = '';
      if (ab.save || ab.dcFormula) {
        const dcEval = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.evaluateAbilitySaveDc === 'function')
          ? RuleEngine.evaluateAbilitySaveDc({ dcFormula: ab.dcFormula, benefit: ab.benefit, spellLevel: ab.spellLevel }, character)
          : null;
        if (dcEval) {
          dcNote = `🛡️ ${ab.save || 'Save'} DC ${dcEval.dc} [${dcEval.breakdown}]`;
        } else if (ab.save) {
          dcNote = `🛡️ ${ab.save}`;
        }
      }

      // Roll Recharge Dice if present
      let rechargeNote = '';
      let parsedRecharge = null;
      let waitRounds = 0;
      if (ab.rechargeDice) {
        parsedRecharge = parseAndRollDiceFormula(ab.rechargeDice);
        if (parsedRecharge) {
          const curRound = Number(character.tactical?.round || character.encounterRound) || 1;
          waitRounds = Math.max(1, parsedRecharge.grandTotal);
          const readyRound = curRound + waitRounds;
          const rRolls = parsedRecharge.diceGroups.map(g => `[${g.rolls.join(', ')}]`).join('');
          rechargeNote = `⏳ Recharge (${ab.rechargeDice} = ${rRolls}): ${waitRounds} rounds (Ready R${readyRound})`;
        }
      }

      // Dispatch atomic 'combat/specialAttackRoll' via CharStore
      const actType = ab.actionType || ab.action || 'standard';
      if (!window.CharStore.getDoc() && typeof character !== 'undefined') {
        window.CharStore._syncExternalCharacterRef(character);
      }
      window.CharStore.dispatch({
        type: 'combat/specialAttackRoll',
        label: `Special Attack: ${ab.name}`,
        payload: buildSpecialAttackDispatchPayload(ab, waitRounds),
        meta: { label: `Special Attack: ${ab.name}`, cloudSync: false }
      });
      const out = typeof window.CharStore.getLastOutcome === 'function' ? window.CharStore.getLastOutcome() : null;
      if (out && (out.status === 'uses_exhausted' || out.status === 'charge_source_missing' || out.status === 'on_cooldown')) {
        if (typeof showDiceTopToast === 'function') {
          showDiceTopToast({
            icon: out.status === 'on_cooldown' ? '⏳' : '⚠️',
            title: out.status === 'on_cooldown' ? 'Recharging' : 'No Charges Left',
            breakdown: out.status === 'on_cooldown'
              ? `${ab.name} is still recharging (${out.roundsLeft || 1} round(s) left).`
              : `${ab.name} has no charges/uses remaining.`,
            total: out.status === 'on_cooldown' ? `${out.roundsLeft || 1} left` : '0 left'
          }, { stack: true });
        }
        if (!_isCalmCombatOwned()) renderWeaponSetsUI();
        return;
      }
      if (typeof updateActionEconomyUI === 'function') updateActionEconomyUI();
      if (out && out.actionOutcome && out.actionOutcome.alreadySpent && typeof showDiceTopToast === 'function') {
        showDiceTopToast({
          icon: '⚠️',
          title: 'Extra Action Used',
          breakdown: `${out.actionOutcome.spentLabel || 'Action'} was already spent in Round ${out.actionOutcome.round || 1} • ${ab.name}.`,
          total: 'Extra Action'
        }, { stack: true, toastId: 'action-economy-overuse-toast' });
      }
      if (!_isCalmCombatOwned()) renderWeaponSetsUI();

      const dice3dList = [];
      parsedDmg.diceGroups.forEach(g => {
        if ([4, 6, 8, 10, 12, 20, 100].includes(g.sides)) {
          g.rolls.forEach(r => {
            if (dice3dList.length < 6) dice3dList.push({ type: 'd' + g.sides, value: r });
          });
        }
      });
      if (parsedRecharge) {
        parsedRecharge.diceGroups.forEach(g => {
          if ([4, 6, 8, 10, 12, 20, 100].includes(g.sides)) {
            g.rolls.forEach(r => {
              if (dice3dList.length < 6) dice3dList.push({ type: 'd' + g.sides, value: r });
            });
          }
        });
      }

      const fullBreakdown = [
        atkNote,
        `${dmgBreakdownParts.join(' • ')} ${dmgType}`,
        shapeNote,
        dcNote,
        rechargeNote
      ].filter(Boolean).join(' • ');
      if (atkD20 !== null) dice3dList.unshift({ type: 'd20', value: atkD20 });
      if (dice3dList.length > 6) dice3dList.length = 6;

      const isSpecialCrit = atkD20 === 20;
      const onDone = () => {
        if (typeof addDiceHistoryEntry === 'function') {
          addDiceHistoryEntry({
            icon: '🔥',
            title: `${ab.name} (${dmgType})`,
            formula: dmgFormula,
            breakdown: fullBreakdown,
            total: parsedDmg.grandTotal,
            isCrit: isSpecialCrit,
            critDamage: null,
            critInfo: [atkNote, dcNote, rechargeNote].filter(Boolean).join(' • ')
          });
        } else if (typeof showDiceTopToast === 'function') {
          showDiceTopToast({
            icon: '🔥',
            title: `${ab.name} — ${dmgFormula} ${dmgType}`,
            breakdown: fullBreakdown,
            total: `${parsedDmg.grandTotal} ${dmgType}`
          });
        }
        if (window.Sheet && window.Sheet.results && typeof window.Sheet.results.publish === 'function') {
          window.Sheet.results.publish({
            kind: 'special',
            title: `${ab.name} (${dmgType})`,
            summary: `${parsedDmg.grandTotal} ${dmgType}`,
            total: String(parsedDmg.grandTotal),
            isCrit: isSpecialCrit,
            formula: dmgFormula,
            breakdown: fullBreakdown
          });
        }
      };

      if (window.Dice3D && typeof Dice3D.roll === 'function' && dice3dList.length > 0) {
        if (typeof showDiceTopToast === 'function') {
          showDiceTopToast({
            icon: '🔥',
            title: `${ab.name} (${dmgFormula} ${dmgType})`,
            breakdown: `Rolling ${dmgFormula}${ab.rechargeDice ? ' + Recharge ' + ab.rechargeDice : ''}...`,
            total: '...'
          }, { toastId: 'dice-roll-active-toast', autoDismiss: false });
        }
        try {
          Dice3D.roll(dice3dList, onDone);
        } catch (e) {
          onDone();
        }
      } else {
        onDone();
      }
    }
    window.executeSpecialAttackAbilityRoll = executeSpecialAttackAbilityRoll;

    function rollSpecialAttackCooldownOnly(abilityKey) {
      if (!character) return;
      const abilities = getCharacterAllSpecialCards(character);
      const ab = (typeof abilityKey === 'number' && !isNaN(abilityKey))
        ? abilities[abilityKey]
        : abilities.find(a => a.key === abilityKey || a.name.toLowerCase() === String(abilityKey || '').toLowerCase());
      if (!ab || !ab.rechargeDice || typeof parseAndRollDiceFormula !== 'function') return;

      const parsed = parseAndRollDiceFormula(ab.rechargeDice);
      if (!parsed) return;
      const waitRounds = Math.max(1, parsed.grandTotal);

      if (!window.CharStore.getDoc() && typeof character !== 'undefined') {
        window.CharStore._syncExternalCharacterRef(character);
      }
      window.CharStore.dispatch({
        type: 'combat/specialAttackRecharge',
        label: `Roll Recharge: ${ab.name}`,
        payload: {
          abilityKey: ab.key,
          name: ab.name,
          cooldownRounds: waitRounds,
          resourceId: ab.resourceId || null
        },
        meta: { label: `Roll Recharge: ${ab.name}`, cloudSync: false }
      });
      renderWeaponSetsUI();

      if (typeof window.rollAbilityTacticalDice === 'function') {
        window.rollAbilityTacticalDice(ab.rechargeDice, `${ab.name} — Recharge Cooldown`, 'recharge');
      }
    }
    window.rollSpecialAttackCooldownOnly = rollSpecialAttackCooldownOnly;

    function resetSpecialAttackCooldown(abilityKey) {
      if (!character) return;
      if (!window.CharStore.getDoc() && typeof character !== 'undefined') {
        window.CharStore._syncExternalCharacterRef(character);
      }
      window.CharStore.dispatch({
        type: 'combat/specialAttackReady',
        label: `Reset Cooldown: ${abilityKey}`,
        payload: { abilityKey },
        meta: { label: `Reset Cooldown: ${abilityKey}`, cloudSync: false }
      });
      if (!_isCalmCombatOwned()) renderWeaponSetsUI();
    }
    window.resetSpecialAttackCooldown = resetSpecialAttackCooldown;

    async function triggerReactiveLegoModeFromCockpit(entryId, modeId) {
      if (!character || typeof RuleEngine === 'undefined' || typeof RuleEngine.triggerLegoMode !== 'function') return;
      const evalModes = character.evaluatedModes || (typeof RuleEngine.evaluateLegoCharacter === 'function' ? RuleEngine.evaluateLegoCharacter(character)?.modes : []) || [];
      const mode = evalModes.find(m => m && (m.entryId === entryId || String(m.entryId || '').split(':').pop() === entryId) && m.id === modeId)
        || evalModes.find(m => m && (m.entryId === entryId || String(m.entryId || '').split(':').pop() === entryId));

      const inputValues = {};
      if (mode && Array.isArray(mode.inputs) && mode.inputs.length > 0 && typeof window !== 'undefined' && typeof window.prompt === 'function') {
        for (let i = 0; i < mode.inputs.length; i++) {
          const inp = mode.inputs[i];
          const defVal = inp.default !== undefined ? inp.default : 1;
          const raw = await DnDUI.prompt(`${inp.label || inp.id}:`, String(defVal), { inputType: 'number' });
          if (raw === null) return; // User cancelled prompt -> abort before snapshot or spending action
          const numVal = Number(raw);
          inputValues[inp.id] = Number(Number.isFinite(numVal) ? numVal : defVal);
        }
      }

      const actType = (mode && mode.actionType) ? mode.actionType : 'immediate';
      if (!window.CharStore.getDoc() && typeof character !== 'undefined') {
        window.CharStore._syncExternalCharacterRef(character);
      }
      window.CharStore.dispatch({
        type: 'combat/triggerReactiveMode',
        label: `Reaction: ${entryId} (${modeId})`,
        payload: { entryId, modeId, inputValues, actionType: actType }
      });
      const out = typeof window.CharStore.getLastOutcome === 'function' ? window.CharStore.getLastOutcome() : null;
      const res = out && out.result ? out.result : null;
      if (typeof updateActionEconomyUI === 'function') updateActionEconomyUI();
      if (!res) return;
      if (typeof renderAll === 'function') renderAll({ skipRecompute: true });
      if (typeof showDiceTopToast === 'function') {
        showDiceTopToast({
          icon: '⚡',
          title: `Reactive Mode Triggered: ${entryId}`,
          breakdown: `${res.tempHpGained > 0 ? `+${res.tempHpGained} Temp HP ` : ''}${res.healedHp > 0 ? `+${res.healedHp} HP ` : ''}${res.spawnedBuff ? `• Spawned ${res.spawnedBuff.name}` : ''}`,
          total: 'REACTION'
        });
      }
    }
    window.triggerReactiveLegoModeFromCockpit = triggerReactiveLegoModeFromCockpit;

    function renderWeaponSetsUI() {
      const container = document.getElementById('weapon-sets-cards-container');
      if (!container) return;
      try {
        ensureWeaponSetsData();
        const wieldState = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.resolveWieldableGear === 'function')
          ? RuleEngine.resolveWieldableGear(character)
          : { activeFormActive: false, mainHandBlocked: false, offHandBlocked: false, formName: '' };
        if (wieldState.activeFormActive && wieldState.mainHandBlocked) {
          const af = getCombatActiveFormView();
          const natSummary = (af?.naturalAttacks || []).map(a => {
            const cnt = a.count > 1 ? `${a.count}× ` : '';
            const sgn = a.attackBonus >= 0 ? '+' : '';
            return `${cnt}${a.name} ${sgn}${a.attackBonus} (${a.damageFormula})`;
          }).join(' • ');
          container.innerHTML = `
            <div class="p-3 rounded-xl border border-emerald-700/60 bg-emerald-950/60 text-xs space-y-1.5">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <span class="font-bold text-emerald-300">🐾 Natural Form Active — ${UI.escapeHtml(wieldState.formName || 'Wild Shape')}</span>
                <span class="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-950 text-emerald-300 border border-emerald-700/60 whitespace-nowrap shrink-0">Weapons &amp; Shield Melded</span>
              </div>
              <p class="text-[11px] font-mono text-slate-300">${UI.escapeHtml(natSummary || 'Use Natural Attacks in Attack Rotation above.')}</p>
            </div>
          `;
          return;
        }
        const sets = character?.tactical?.weaponSets || {};
        const s1 = sets.set1 || { name: 'Main Hand', mainWeapon: character?.activeWeapon || 'Rapier +2', grip: '1-Hand' };
        const s2 = sets.set2 || { name: 'Off-Hand', mainWeapon: '+1 Buckler', grip: 'Off-Hand' };
        const activeSets = Array.isArray(sets.activeSets) ? sets.activeSets : [1];
        const is1 = activeSets.includes(1);
        const is2 = activeSets.includes(2);
        const isDual = is1 && is2;

        const mainIsDouble = typeof RuleEngine !== 'undefined' && RuleEngine.isDoubleWeapon ? RuleEngine.isDoubleWeapon(s1.mainWeapon) : false;
        const mainIsTwoHand = typeof RuleEngine !== 'undefined' ? RuleEngine.isTwoHandedWeapon(s1.mainWeapon) : false;
        const hasOversized = typeof RuleEngine !== 'undefined' ? RuleEngine.hasOversizedWeaponFeat(character) : false;
        const isTwoHandLocked = mainIsTwoHand && !mainIsDouble && !hasOversized;

        // Stats for Card 1: STRICTLY Main Hand only (Double weapons use 1-Hand in TWF mode, 2-Hand in single mode)
        const effectiveS1Grip = isTwoHandLocked ? '2-Hand' : (mainIsDouble ? (isDual ? '1-Hand' : '2-Hand') : (s1.grip || '1-Hand'));
        const s1MainStats = getWeaponCombatDisplayStats(s1.mainWeapon, effectiveS1Grip, false);

        // Stats for Card 2: STRICTLY Off-Hand / Shield only (Double weapons use s1.mainWeapon's secondary head)
        const card2WepName = mainIsDouble ? s1.mainWeapon : s2.mainWeapon;
        const s2OffStats = isTwoHandLocked ? null : getWeaponCombatDisplayStats(card2WepName, 'Off-Hand', true);
        const isCard2Shield = !mainIsDouble && s2OffStats?.isShield;

      // Card 1 UI (Main Hand)
      const card1Html = `
        <!-- CARD 1: MAIN HAND -->
        <div data-action="combat:weapon-set-activate" data-set-num="1" class="p-2.5 rounded-xl border transition-all cursor-pointer select-none flex items-center justify-between gap-2 ${is1 ? 'bg-gradient-to-r from-amber-950/60 to-slate-900/90 border-amber-500 text-amber-200 shadow-md shadow-amber-950/40 ring-1 ring-amber-500/40' : 'bg-slate-900/70 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200'}">
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-1.5">
              <span class="text-xs ${is1 ? 'text-amber-400' : 'text-slate-500'}">⚔️</span>
              <span class="text-xs font-black truncate ${is1 ? 'text-white' : 'text-slate-300'}">${UI.escapeHtml(s1.name || 'Main Hand')}</span>
              ${is1 ? `<span class="text-[10px] font-black px-1.5 rounded bg-amber-500/30 text-amber-300 border border-amber-500/50">ACTIVE</span>` : ''}
              ${s1MainStats?.enhancementBonus ? `<span class="text-[10px] font-black px-1.5 rounded bg-amber-500/30 text-amber-300 border border-amber-500/50">+${s1MainStats.enhancementBonus} Magic</span>` : ''}
              ${s1MainStats?.keen ? `<span class="text-[10px] font-bold px-1.5 rounded bg-red-950/60 text-red-300 border border-red-500/50">🩸 Keen</span>` : ''}
              ${mainIsDouble ? `<span class="text-[10px] font-bold px-1.5 rounded bg-cyan-950/60 text-cyan-300 border border-cyan-700/50">Double Weapon</span>` : (isTwoHandLocked ? `<span class="text-[10px] font-bold px-1.5 rounded bg-amber-900/40 text-amber-400 border border-amber-700/50">2H Weapon</span>` : '')}
            </div>
            <!-- Equipment & Grip -->
            <div class="text-[10px] text-slate-400 truncate mt-0.5 font-mono">
              <span class="${is1 ? 'text-amber-300 font-bold' : 'text-slate-400 font-bold'}${s1.mainWeapon && s1.mainWeapon !== 'None' && s1.mainWeapon !== '-' ? ' cursor-pointer hover:underline' : ''}"${s1.mainWeapon && s1.mainWeapon !== 'None' && s1.mainWeapon !== '-' ? ` data-action="entity:inspect" data-entity-kind="weapon" data-entity-name="${UI.escapeAttr(s1.mainWeapon)}" data-index="1"` : ''}>${UI.escapeHtml(s1.mainWeapon || 'None')}</span>
              <span class="text-slate-500">(${s1MainStats?.isShield ? 'Shield' : effectiveS1Grip})</span>
            </div>
            <!-- Row 1: Modified Weapon Damage or Shield Defense -->
            <div class="text-[10px] font-mono mt-0.5 flex items-center gap-1.5 flex-wrap">
              ${s1MainStats?.isShield ? `
                <span class="text-slate-400 font-sans text-[10px] uppercase tracking-wider">Defense:</span>
                <span class="font-bold text-emerald-400">${s1MainStats?.shieldAcText || '+1 Shield AC'}</span>
                ${s1MainStats?.isWeapon ? `<span class="text-slate-600">•</span><span class="text-slate-400 font-sans text-[10px] uppercase tracking-wider">Shield Bash:</span><span class="font-bold text-amber-300">${UI.escapeHtml(s1MainStats.dmgStr)}</span>` : ''}
              ` : `
                <span class="text-slate-400 font-sans text-[10px] uppercase tracking-wider">Damage:</span>
                <span class="font-bold ${is1 ? 'text-amber-300' : 'text-slate-300'}">${UI.escapeHtml(s1MainStats?.dmgStr || '1d6+3')}</span>
                ${s1MainStats?.hasExtraMods ? `<span class="text-[10px] font-bold px-1.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40">⚡ Modified</span>` : ''}
                ${s1MainStats?.isFinesse ? `<span class="text-emerald-400 text-[10px] font-sans font-bold">• DEX (+${s1MainStats.finesseMod}) Finesse</span>` : ''}
              `}
            </div>
            <!-- Row 2: Critical & Damage Type -->
            <div class="text-[10px] font-mono flex items-center gap-1.5 flex-wrap">
              ${s1MainStats?.isShield ? `
                <span class="text-slate-500 font-sans uppercase text-[10px] tracking-wider">Type:</span>
                <span class="text-slate-300 font-medium">Shield Defense</span>
              ` : `
                <span class="text-slate-500 font-sans uppercase text-[10px] tracking-wider">Crit &amp; Type:</span>
                <span class="${is1 ? 'text-white' : 'text-slate-300'} font-semibold font-mono">${s1MainStats?.critStr || '18-20 / x2'}</span>
                <span class="text-slate-600">•</span>
                <span class="${is1 ? 'text-amber-200/90' : 'text-slate-400'}">${s1MainStats?.dmgType || 'Piercing'}</span>
              `}
            </div>
            ${renderSituationalRiderPillsHtml(s1MainStats)}
          </div>
          <div class="shrink-0 text-right">
            <span class="text-[10px] font-bold px-2.5 py-1 rounded-lg ${is1 ? 'bg-amber-500 text-slate-950 font-black shadow' : 'bg-slate-800 text-slate-400 hover:text-slate-200'}">
              ${is1 ? 'Equipped' : 'Equip'}
            </span>
          </div>
        </div>
      `;

      // Card 2 UI (Off-Hand / Shield) - Disabled if main weapon is two-handed (unless Double Weapon)
      let card2Html = '';
      if (isTwoHandLocked) {
        card2Html = `
        <!-- CARD 2: OFF-HAND (LOCKED - TWO-HANDED WEAPON) -->
        <div data-action="combat:weapon-set-activate" data-set-num="2" class="p-2.5 rounded-xl border border-slate-800 bg-slate-950/60 text-slate-500 cursor-not-allowed select-none flex items-center justify-between gap-2 opacity-70">
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-1.5">
              <span class="text-xs text-slate-600">🔒</span>
              <span class="text-xs font-bold text-slate-400">Off-Hand (2-Hand Grip)</span>
              <span class="text-[10px] font-bold px-1.5 rounded bg-amber-950/50 text-amber-500 border border-amber-900/50">Occupied</span>
            </div>
            <!-- Equipment Info -->
            <div class="text-[10px] text-slate-500 truncate mt-0.5 font-mono">
              <span${s1.mainWeapon && s1.mainWeapon !== 'None' && s1.mainWeapon !== '-' ? ` class="cursor-pointer hover:underline" data-action="entity:inspect" data-entity-kind="weapon" data-entity-name="${UI.escapeAttr(s1.mainWeapon)}" data-index="1"` : ''}>${UI.escapeHtml(s1.mainWeapon || 'Weapon')}</span><span> (2-Hand)</span>
            </div>
            <!-- Description -->
            <div class="text-[10px] text-slate-600 mt-0.5 font-mono">
              <span>* Both hands occupied by two-handed weapon</span>
            </div>
          </div>
          <div class="shrink-0 text-right">
            <span class="text-[10px] font-bold px-2 py-1 rounded-lg bg-slate-900 text-slate-600 border border-slate-800">
              2H Grip
            </span>
          </div>
        </div>
        `;
      } else if (mainIsDouble) {
        card2Html = `
        <!-- CARD 2: DOUBLE WEAPON OFF-HAND HEAD (CLICK TO TOGGLE TWF) -->
        <div data-action="combat:weapon-set-activate" data-set-num="2" class="p-2.5 rounded-xl border transition-all cursor-pointer select-none flex items-center justify-between gap-2 ${is2 ? 'bg-gradient-to-r from-sky-950/60 to-slate-900/90 border-sky-500 text-sky-200 shadow-md shadow-sky-950/40 ring-1 ring-sky-500/40' : 'bg-slate-900/75 border-amber-500/40 text-slate-300 hover:border-sky-500/60 hover:text-white'}">
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-1.5 flex-wrap">
              <span class="text-xs ${is2 ? 'text-sky-400' : 'text-amber-400'}">🗡️</span>
              <span class="text-xs font-black truncate ${is2 ? 'text-white' : 'text-slate-200'}">Off-Hand (Secondary Head)</span>
              ${is2
                ? `<span class="text-[10px] font-black px-1.5 rounded bg-sky-500/30 text-sky-300 border border-sky-500/50">ACTIVE (TWF)</span>`
                : `<span class="text-[10px] font-bold px-1.5 rounded bg-amber-950/60 text-amber-300 border border-amber-700/60">2-Hand Grip • Click for TWF</span>`
              }
            </div>
            <!-- Equipment & Type -->
            <div class="text-[10px] text-slate-400 truncate mt-0.5 font-mono">
              <span class="${is2 ? 'text-sky-300 font-bold' : 'text-amber-200/90 font-bold'}${s1.mainWeapon && s1.mainWeapon !== 'None' && s1.mainWeapon !== '-' ? ' cursor-pointer hover:underline' : ''}"${s1.mainWeapon && s1.mainWeapon !== 'None' && s1.mainWeapon !== '-' ? ` data-action="entity:inspect" data-entity-kind="weapon" data-entity-name="${UI.escapeAttr(s1.mainWeapon)}" data-index="1"` : ''}>${UI.escapeHtml(s1.mainWeapon)}</span>
              <span class="text-slate-500">(${is2 ? 'Off-Hand Light' : '2-Hand Grip'})</span>
            </div>
            <!-- Row 1: Weapon Damage -->
            <div class="text-[10px] font-mono mt-0.5 flex items-center gap-1.5 flex-wrap">
              <span class="text-slate-400 font-sans text-[10px] uppercase tracking-wider">Damage:</span>
              <span class="font-bold ${is2 ? 'text-sky-300' : 'text-slate-300'}">${UI.escapeHtml(s2OffStats?.dmgStr || '1d8')}</span>
              ${s2OffStats?.hasExtraMods ? `<span class="text-[10px] font-bold px-1.5 rounded bg-sky-500/20 text-sky-300 border border-sky-500/40">⚡ Modified</span>` : ''}
            </div>
            <!-- Row 2: Critical & Damage Type -->
            <div class="text-[10px] font-mono flex items-center gap-1.5 flex-wrap">
              <span class="text-slate-500 font-sans uppercase text-[10px] tracking-wider">Crit &amp; Type:</span>
              <span class="${is2 ? 'text-white' : 'text-slate-300'} font-semibold font-mono">${s2OffStats?.critStr || '20 / x2'}</span>
              <span class="text-slate-600">•</span>
              <span class="${is2 ? 'text-sky-200/90' : 'text-slate-400'}">${s2OffStats?.dmgType || 'Bludgeoning'}</span>
            </div>
            ${renderSituationalRiderPillsHtml(s2OffStats)}
          </div>
          <div class="shrink-0 text-right">
            <span class="text-[10px] font-bold px-2.5 py-1 rounded-lg ${is2 ? 'bg-sky-500 text-slate-950 font-black shadow' : 'bg-slate-800 text-amber-300 border border-amber-500/40 hover:bg-sky-950 hover:text-sky-200'}">
              ${is2 ? 'TWF Active' : 'Enable TWF'}
            </span>
          </div>
        </div>
        `;
      } else {
        card2Html = `
        <!-- CARD 2: OFF-HAND -->
        <div data-action="combat:weapon-set-activate" data-set-num="2" class="p-2.5 rounded-xl border transition-all cursor-pointer select-none flex items-center justify-between gap-2 ${is2 ? 'bg-gradient-to-r from-sky-950/60 to-slate-900/90 border-sky-500 text-sky-200 shadow-md shadow-sky-950/40 ring-1 ring-sky-500/40' : 'bg-slate-900/70 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200'}">
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-1.5">
              <span class="text-xs ${is2 ? 'text-sky-400' : 'text-slate-500'}">${isCard2Shield ? '🛡️' : '🗡️'}</span>
              <span class="text-xs font-black truncate ${is2 ? 'text-white' : 'text-slate-300'}">${UI.escapeHtml(s2.name || 'Off-Hand')}</span>
              ${is2 ? `<span class="text-[10px] font-black px-1.5 rounded bg-sky-500/30 text-sky-300 border border-sky-500/50">${isDual ? (isCard2Shield ? 'ACTIVE (Shield)' : 'ACTIVE (TWF)') : 'ACTIVE'}</span>` : ''}
              ${s2OffStats?.enhancementBonus ? `<span class="text-[10px] font-black px-1.5 rounded bg-sky-500/30 text-sky-300 border border-sky-500/50">+${s2OffStats.enhancementBonus} Magic</span>` : ''}
              ${s2OffStats?.keen ? `<span class="text-[10px] font-bold px-1.5 rounded bg-red-950/60 text-red-300 border border-red-500/50">🩸 Keen</span>` : ''}
            </div>
            <!-- Equipment & Type -->
            <div class="text-[10px] text-slate-400 truncate mt-0.5 font-mono">
              <span class="${is2 ? 'text-sky-300 font-bold' : 'text-slate-400 font-bold'}${s2.mainWeapon && s2.mainWeapon !== 'None' && s2.mainWeapon !== '-' ? ' cursor-pointer hover:underline' : ''}"${s2.mainWeapon && s2.mainWeapon !== 'None' && s2.mainWeapon !== '-' ? ` data-action="entity:inspect" data-entity-kind="${isCard2Shield ? 'shield' : 'weapon'}" data-entity-name="${UI.escapeAttr(s2.mainWeapon)}" data-index="2"` : ''}>${UI.escapeHtml(s2.mainWeapon || 'None')}</span>
              <span class="text-slate-500">(${isCard2Shield ? 'Shield' : (!s2.mainWeapon || s2.mainWeapon === 'None' || s2.mainWeapon === '-' ? 'Empty' : 'Off-Hand')})</span>
            </div>
            <!-- Row 1: Weapon Damage or Shield Defense -->
            <div class="text-[10px] font-mono mt-0.5 flex items-center gap-1.5 flex-wrap">
              ${isCard2Shield ? `
                <span class="text-slate-400 font-sans text-[10px] uppercase tracking-wider">Defense:</span>
                <span class="font-bold text-emerald-400">${s2OffStats?.shieldAcText || '+1 Shield AC'}</span>
                ${s2OffStats?.isWeapon ? `<span class="text-slate-600">•</span><span class="text-slate-400 font-sans text-[10px] uppercase tracking-wider">Shield Bash:</span><span class="font-bold text-sky-300">${UI.escapeHtml(s2OffStats.dmgStr)}</span>` : ''}
              ` : `
                <span class="text-slate-400 font-sans text-[10px] uppercase tracking-wider">Damage:</span>
                <span class="font-bold ${is2 ? 'text-sky-300' : 'text-slate-300'}">${UI.escapeHtml(s2OffStats?.dmgStr || '1d4')}</span>
                ${s2OffStats?.hasExtraMods ? `<span class="text-[10px] font-bold px-1.5 rounded bg-sky-500/20 text-sky-300 border border-sky-500/40">⚡ Modified</span>` : ''}
              `}
            </div>
            <!-- Row 2: Critical & Damage Type -->
            <div class="text-[10px] font-mono flex items-center gap-1.5 flex-wrap">
              ${isCard2Shield ? `
                <span class="text-slate-500 font-sans uppercase text-[10px] tracking-wider">Type:</span>
                <span class="text-slate-300 font-medium">Shield Defense</span>
              ` : `
                <span class="text-slate-500 font-sans uppercase text-[10px] tracking-wider">Crit &amp; Type:</span>
                <span class="${is2 ? 'text-white' : 'text-slate-300'} font-semibold font-mono">${s2OffStats?.critStr || '19-20 / x2'}</span>
                <span class="text-slate-600">•</span>
                <span class="${is2 ? 'text-sky-200/90' : 'text-slate-400'}">${s2OffStats?.dmgType || 'Piercing'}</span>
              `}
            </div>
            ${renderSituationalRiderPillsHtml(s2OffStats)}
          </div>
          <div class="shrink-0 text-right">
            <span class="text-[10px] font-bold px-2.5 py-1 rounded-lg ${is2 ? 'bg-sky-500 text-slate-950 font-black shadow' : 'bg-slate-800 text-slate-400 hover:text-slate-200'}">
              ${is2 ? 'Equipped' : 'Equip'}
            </span>
          </div>
        </div>
        `;
      }

      const specialAttacksHtml = typeof renderSpecialAttackAbilityCardsHtml === 'function'
        ? renderSpecialAttackAbilityCardsHtml(character)
        : '';
      container.innerHTML = card1Html + card2Html + specialAttacksHtml;
      // Utility / healing abilities share the same uses and cooldown state, so their card refreshes with the rotation.
      try { renderCockpitConsumables(); } catch (e) { console.error('renderCockpitConsumables error:', e); }
      populateWeaponSetsEditorDropdowns();
    } catch (err) {
      console.error('renderWeaponSetsUI execution error:', err);
      if (container && !container.innerHTML) {
        container.innerHTML = `
          <div class="p-2.5 rounded-xl border border-amber-500/50 bg-slate-900/90 text-amber-200 text-xs flex items-center justify-between">
            <div>
              <div class="font-bold">⚔️ Main Hand: ${character?.activeWeapon || 'Rapier +2'}</div>
              <div class="text-[10px] text-slate-400 font-mono">1d6+3 • 18-20/x2 • Piercing</div>
            </div>
            <span class="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-500/30 text-amber-300">ACTIVE</span>
          </div>
        `;
      }
    }
  }

    function toggleWeaponSet(setNum) {
      ensureWeaponSetsData();
      const sets = character.tactical.weaponSets;
      if (!Array.isArray(sets.activeSets)) {
        sets.activeSets = [sets.activeSet === 2 ? 2 : 1];
      }

      const s1Main = sets.set1?.mainWeapon;
      const mainIsDouble = typeof RuleEngine !== 'undefined' && RuleEngine.isDoubleWeapon ? RuleEngine.isDoubleWeapon(s1Main) : false;
      const mainIsTwoHand = typeof RuleEngine !== 'undefined' ? RuleEngine.isTwoHandedWeapon(s1Main) : false;
      const hasOversized = typeof RuleEngine !== 'undefined' ? RuleEngine.hasOversizedWeaponFeat(character) : false;

      // Rule 1: If main hand is two-handed (and not a double weapon) and oversized feat is missing, off-hand cannot be activated
      if (setNum === 2 && mainIsTwoHand && !mainIsDouble && !hasOversized) {
        if (typeof showToast === 'function') {
          showToast(`Your main-hand weapon "${s1Main}" is two-handed! Off-hand and TWF cannot be used without the 'Monkey Grip' feat.`, 'warning');
        }
        return;
      }

      function resolveIsOffWeapon(offName, isDouble) {
        if (isDouble) return true;
        if (!offName || offName === 'None') return false;
        const offItemStats = getWeaponCombatDisplayStats(offName, 'Off-Hand', true);
        return !!(offItemStats && !offItemStats.isBuckler && offItemStats.dmgType !== 'Shield');
      }

      // Double Weapon special toggle: Card 1 is always active; clicking Card 2 toggles TWF (activeSets [1] <-> [1, 2])
      if (mainIsDouble) {
        const nextActiveSets = (setNum === 2)
          ? (sets.activeSets.includes(2) ? [1] : [1, 2])
          : [1];
        if (typeof window !== 'undefined' && window.CharStore && typeof window.CharStore.dispatch === 'function') {
          if (!window.CharStore.getDoc() && typeof character !== 'undefined') {
            window.CharStore._syncExternalCharacterRef(character);
          }
          window.CharStore.dispatch({
            type: 'combat/switchWeaponSet',
            label: `Switch Weapon Set ${setNum}`,
            payload: { setNum, activeSets: nextActiveSets, isOffWeapon: true },
            meta: { label: `Switch Weapon Set ${setNum}`, cloudSync: false }
          });
          applyWeaponSetsConfiguration({ skipDispatch: true });
        } else {
          sets.activeSets = nextActiveSets;
          sets.activeSet = nextActiveSets.includes(2) ? 'both' : 1;
          applyWeaponSetsConfiguration();
        }
        return;
      }

      const nextActiveSets = sets.activeSets.slice();
      const idx = nextActiveSets.indexOf(setNum);
      if (idx >= 0) {
        if (nextActiveSets.length > 1) {
          // If both were active, toggle off this set
          nextActiveSets.splice(idx, 1);
        } else {
          if (typeof showToast === 'function') {
            showToast(setNum === 1 ? 'Main Hand active. Click the Off-Hand card to enable Two-Weapon Fighting (TWF) or equip a shield.' : 'Off-Hand active solo.', 'info');
          }
        }
      } else {
        // Toggle on: both are now active!
        nextActiveSets.push(setNum);
      }

      const nextIsDual = nextActiveSets.includes(1) && nextActiveSets.includes(2);
      const nextIsOffWeapon = nextIsDual ? resolveIsOffWeapon(sets.set2?.mainWeapon, false) : false;

      if (typeof window !== 'undefined' && window.CharStore && typeof window.CharStore.dispatch === 'function') {
        if (!window.CharStore.getDoc() && typeof character !== 'undefined') {
          window.CharStore._syncExternalCharacterRef(character);
        }
        window.CharStore.dispatch({
          type: 'combat/switchWeaponSet',
          label: `Switch Weapon Set ${setNum}`,
          payload: { setNum, activeSets: nextActiveSets, isOffWeapon: nextIsOffWeapon },
          meta: { label: `Switch Weapon Set ${setNum}`, cloudSync: false }
        });
        applyWeaponSetsConfiguration({ skipDispatch: true });
      } else {
        sets.activeSets = nextActiveSets;
        sets.activeSet = nextIsDual ? 'both' : (nextActiveSets.includes(2) ? 2 : 1);
        applyWeaponSetsConfiguration();
      }
    }

    function activateWeaponSet(setNum) {
      toggleWeaponSet(setNum);
    }

    function applyWeaponSetsConfiguration(options = {}) {
      if (!options.skipEnsure) ensureWeaponSetsData();
      const sets = character.tactical.weaponSets;

      if (!options.skipDispatch) {
        const s1Main = sets.set1?.mainWeapon;
        const mainIsDouble = typeof RuleEngine !== 'undefined' && RuleEngine.isDoubleWeapon ? RuleEngine.isDoubleWeapon(s1Main) : false;
        const isDual = Array.isArray(sets.activeSets) && sets.activeSets.includes(1) && sets.activeSets.includes(2);
        const offName = mainIsDouble ? s1Main : (sets.set2?.mainWeapon || 'None');
        let isOffWeapon = false;
        if (isDual) {
          if (mainIsDouble) {
            isOffWeapon = true;
          } else if (offName && offName !== 'None') {
            const offItemStats = getWeaponCombatDisplayStats(offName, 'Off-Hand', true);
            isOffWeapon = !!(offItemStats && !offItemStats.isBuckler && offItemStats.dmgType !== 'Shield');
          }
        }

        if (typeof window !== 'undefined' && window.CharStore && typeof window.CharStore.dispatch === 'function') {
          if (!window.CharStore.getDoc() && typeof character !== 'undefined') {
            window.CharStore._syncExternalCharacterRef(character);
          }
          window.CharStore.dispatch({
            type: 'combat/switchWeaponSet',
            label: 'Apply Weapon Sets',
            payload: {
              setNum: Number(character.activeWeaponSet) || 1,
              activeSets: Array.isArray(sets.activeSets) ? sets.activeSets.slice() : [1],
              isOffWeapon
            },
            meta: { label: 'Apply Weapon Sets', cloudSync: false }
          });
        } else {
          saveStateToStorage(false);
        }
      }

      const activeSets = character.tactical?.weaponSets;
      const is1 = Array.isArray(activeSets?.activeSets) && activeSets.activeSets.includes(1);
      const is2 = Array.isArray(activeSets?.activeSets) && activeSets.activeSets.includes(2);
      const desiredGrip = (is1 && is2)
        ? '1-Hand'
        : (is1 ? (activeSets?.set1?.grip || '1-Hand') : (activeSets?.set2?.grip || '1-Hand'));

      const gripSelect = document.getElementById('active-grip-select');
      if (gripSelect) gripSelect.value = desiredGrip;

      const wepSelect = document.getElementById('active-weapon-select');
      if (wepSelect) wepSelect.value = character.activeWeapon;

      const offSelect = document.getElementById('active-offhand-select');
      if (offSelect) offSelect.value = character.activeOffHand;

      if (!_isCalmCombatOwned() && typeof renderOffHandSelector === 'function') renderOffHandSelector();
      if (typeof patchCockpitDOM === 'function') {
        patchCockpitDOM(options.patchOptions || {});
      } else if (!_isCalmCombatOwned()) {
        renderWeaponSetsUI();
        recalculateOffense();
        if (typeof renderOffenseModifiersGrid === 'function') renderOffenseModifiersGrid();
        renderHUD({ skipRecompute: true });
      }
      if (_isCalmCombatOwned() && window.Sheet && window.Sheet.bus && typeof window.Sheet.bus.emit === 'function') {
        window.Sheet.bus.emit(['combat'], { source: 'combat:weaponSets' });
      }
    }

    function toggleWeaponSetsEditor(forceState) {
      const editor = document.getElementById('weapon-sets-editor');
      if (!editor) return;
      if (typeof forceState === 'boolean') {
        if (forceState) editor.classList.remove('hidden');
        else editor.classList.add('hidden');
      } else {
        editor.classList.toggle('hidden');
      }
      if (!editor.classList.contains('hidden')) {
        populateWeaponSetsEditorDropdowns();
        positionWeaponSetsEditor();
        bindWeaponSetsEditorDismiss();
      }
    }

    // Floating popover next to the Edit Sets button: below it when there is room, otherwise above; clamped to the viewport.
    function _getVisibleWeaponSetsTrigger() {
      const calmTrig = document.getElementById('calm-btn-edit-sets');
      if (calmTrig && calmTrig.offsetParent !== null) return calmTrig;
      return document.getElementById('btn-toggle-weapon-sets-edit');
    }

    function positionWeaponSetsEditor() {
      const editor = document.getElementById('weapon-sets-editor');
      const trigger = _getVisibleWeaponSetsTrigger();
      if (!editor || editor.classList.contains('hidden')) return;
      const gap = 6;
      const margin = 8;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const triggerVisible = Boolean(trigger && trigger.offsetParent !== null);
      const rect = triggerVisible ? trigger.getBoundingClientRect() : null;
      editor.style.maxHeight = '';
      const width = editor.offsetWidth;
      const natural = editor.scrollHeight;
      if (!rect) {
        const maxH = Math.max(160, vh - margin * 2);
        editor.style.maxHeight = `${maxH}px`;
        editor.style.top = `${Math.max(margin, Math.round(vh * 0.18))}px`;
        editor.style.left = `${Math.max(margin, Math.round((vw - width) / 2))}px`;
        return;
      }
      const below = vh - rect.bottom - gap - margin;
      const above = rect.top - gap - margin;
      const placeBelow = below >= Math.min(natural, 320) || below >= above;
      const maxH = Math.max(160, placeBelow ? below : above);
      editor.style.maxHeight = `${maxH}px`;
      const height = Math.min(natural, maxH);
      editor.style.top = `${placeBelow ? rect.bottom + gap : Math.max(margin, rect.top - gap - height)}px`;
      editor.style.left = `${Math.min(Math.max(margin, rect.right - width), Math.max(margin, vw - width - margin))}px`;
    }

    let weaponSetsEditorDismissBound = false;
    function bindWeaponSetsEditorDismiss() {
      if (weaponSetsEditorDismissBound) return;
      weaponSetsEditorDismissBound = true;
      const isOpen = () => {
        const ed = document.getElementById('weapon-sets-editor');
        return Boolean(ed && !ed.classList.contains('hidden'));
      };
      document.addEventListener('pointerdown', (ev) => {
        if (!isOpen()) return;
        const ed = document.getElementById('weapon-sets-editor');
        const trigger = document.getElementById('btn-toggle-weapon-sets-edit');
        const calmTrigger = document.getElementById('calm-btn-edit-sets');
        if (ed.contains(ev.target) || (trigger && trigger.contains(ev.target)) || (calmTrigger && calmTrigger.contains(ev.target))) return;
        toggleWeaponSetsEditor(false);
      }, true);
      document.addEventListener('keydown', (ev) => {
        if (ev.key === 'Escape' && isOpen()) toggleWeaponSetsEditor(false);
      });
      window.addEventListener('resize', () => { if (isOpen()) positionWeaponSetsEditor(); });
      window.addEventListener('scroll', () => { if (isOpen()) positionWeaponSetsEditor(); }, { passive: true, capture: true });
    }

    function syncWeaponSetToBodySlot(slotKey, itemName) {
      if (!character || !slotKey) return;
      if (!character.bodySlots) character.bodySlots = {};

      if (!itemName || itemName === 'None' || itemName === '-') {
        if (character.bodySlots[slotKey] && character.bodySlots[slotKey].name !== '-') {
          unequipSlot(slotKey, true);
        }
        return;
      }

      // If already equipped with exact name, ensure active
      if (character.bodySlots[slotKey]?.name === itemName) {
        character.bodySlots[slotKey].active = true;
        return;
      }

      // Unequip currently equipped item if different
      if (character.bodySlots[slotKey] && character.bodySlots[slotKey].name && character.bodySlots[slotKey].name !== '-') {
        unequipSlot(slotKey, true);
      }

      // Check if item is in gearPool
      let poolItem = (character.gearPool || []).find(p => p && p.name === itemName);
      if (poolItem) {
        poolItem.isEquipped = true;
      }

      // The slot is built from the character's own item record (gear pool, then weapons list, then Master DB entry).
      // Fields the record does not carry stay empty: nothing is inferred from the item name.
      let fromDb = (typeof masterDb !== 'undefined' && Array.isArray(masterDb)) ? masterDb.find(m => m && (m.name === itemName || m.masterDbName === itemName)) : null;
      let fromWep = (character.weapons || []).find(w => w && w.name === itemName);
      const source = poolItem || fromWep || fromDb || {};
      const isShieldItem = source.category === 'Shield' || source.type === 'Shield';
      const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
      const v3Fields = {
        schemaVersion: 3,
        baseItemId: source.baseItemId,
        material: source.material,
        enhancementBonus: source.enhancementBonus,
        enhancements: clone(source.enhancements),
        isMasterwork: source.isMasterwork,
        dice: source.weapon?.damageDice || source.dice,
        critMin: source.weapon?.baseCritRange || source.critMin,
        critMult: source.weapon?.critMultiplier || source.critMult,
        dmgType: source.weapon?.dmgType || source.weapon?.damageType || source.dmgType,
        weapon: clone(source.weapon),
        armor: clone(source.armor),
        effects: clone(source.effects),
        weaponMeta: clone(source.weaponMeta),
        ruleFlags: clone(source.ruleFlags)
      };

      character.bodySlots[slotKey] = {
        ...v3Fields,
        name: itemName,
        masterDbName: source.masterDbName || fromDb?.name || itemName,
        category: isShieldItem ? 'Shield' : 'Weapon',
        active: true,
        weight: source.weight,
        cost: source.cost,
        desc: source.desc || '',
        bonusType: source.bonusType
      };

      if (!isShieldItem) {
        if (!character.weapons) character.weapons = [];
        let wExists = character.weapons.find(w => w && w.name === itemName);
        if (!wExists) {
          character.weapons.push({
            ...v3Fields,
            name: itemName,
            grip: slotKey === 'offHand' ? 'Off-Hand' : '1-Hand',
            isLight: source.isLight
          });
        }
      }
    }

    function populateWeaponSetsEditorDropdowns() {
      ensureWeaponSetsData();
      const sets = character.tactical.weaponSets;
      if (!sets) return;

      const isRangedMode = window._combatOffenseMode === 'ranged';
      const availableItems = [];

      if (isRangedMode) {
        // Collect ONLY ranged & thrown weapons for Ranged mode
        (character.weapons || []).forEach(w => {
          if (w && w.name && w.name !== 'None') {
            if (isRangedOrThrownWeapon(w) && !availableItems.some(i => i.name === w.name)) {
              availableItems.push({
                name: w.name,
                category: 'Weapon'
              });
            }
          }
        });

        const mh = character.bodySlots?.mainHand;
        if (mh && mh.name && mh.name !== '-' && mh.name !== 'None') {
          if (isRangedOrThrownWeapon(mh) && !availableItems.some(i => i.name === mh.name)) {
            availableItems.push({ name: mh.name, category: 'Weapon' });
          }
        }
        const oh = character.bodySlots?.offHand;
        if (oh && oh.name && oh.name !== '-' && oh.name !== 'None') {
          if (isRangedOrThrownWeapon(oh) && !availableItems.some(i => i.name === oh.name)) {
            availableItems.push({ name: oh.name, category: 'Weapon' });
          } else if (isBucklerItem(oh) && !availableItems.some(i => i.name === oh.name)) {
            availableItems.push({ name: oh.name, category: 'Shield' });
          }
        }

        (character.gearPool || []).forEach(item => {
          if (item && item.name) {
            if (isRangedOrThrownWeapon(item) && !availableItems.some(i => i.name === item.name)) {
              availableItems.push({ name: item.name, category: 'Weapon' });
            } else if (isBucklerItem(item) && !availableItems.some(i => i.name === item.name)) {
              availableItems.push({ name: item.name, category: 'Shield' });
            }
          }
        });

        (character.inventory || []).forEach(item => {
          if (item && item.name) {
            if (isRangedOrThrownWeapon(item) && !availableItems.some(i => i.name === item.name)) {
              availableItems.push({ name: item.name, category: 'Weapon' });
            } else if (isBucklerItem(item) && !availableItems.some(i => i.name === item.name)) {
              availableItems.push({ name: item.name, category: 'Shield' });
            }
          }
        });

        // Fallback: if character has no ranged weapons equipped or in inventory, provide Unarmed Strike fallback
        if (!availableItems.some(i => i.category === 'Weapon')) {
          availableItems.push({ name: 'Unarmed Strike', category: 'Weapon' });
        }
      } else {
        // 1. From character.weapons (excluding ranged-only weapons)
        (character.weapons || []).forEach(w => {
          if (w && w.name && w.name !== 'None') {
            if (!isRangedOnlyWeapon(w) && !availableItems.some(i => i.name === w.name)) {
              availableItems.push({
                name: w.name,
                category: isShieldItem(w) ? 'Shield' : 'Weapon'
              });
            }
          }
        });

        // 2. From bodySlots (mainHand and offHand, excluding ranged-only weapons)
        const mh = character.bodySlots?.mainHand;
        if (mh && mh.name && mh.name !== '-' && mh.name !== 'None') {
          if (!isRangedOnlyWeapon(mh) && !availableItems.some(i => i.name === mh.name)) {
            availableItems.push({
              name: mh.name,
              category: isShieldItem(mh) ? 'Shield' : 'Weapon'
            });
          }
        }
        const oh = character.bodySlots?.offHand;
        if (oh && oh.name && oh.name !== '-' && oh.name !== 'None') {
          if (!isRangedOnlyWeapon(oh) && !availableItems.some(i => i.name === oh.name)) {
            availableItems.push({
              name: oh.name,
              category: isShieldItem(oh) ? 'Shield' : 'Weapon'
            });
          }
        }

        // 3. From gearPool (excluding ranged-only weapons)
        (character.gearPool || []).forEach(item => {
          if (item && item.name && (isShieldItem(item) || item.category === 'Weapon' || item.type === 'Weapon')) {
            if (!isRangedOnlyWeapon(item) && !availableItems.some(i => i.name === item.name)) {
              availableItems.push({
                name: item.name,
                category: isShieldItem(item) ? 'Shield' : 'Weapon'
              });
            }
          }
        });

        // 4. From character.inventory (dynamically discover weapons/shields in backpack/inventory)
        (character.inventory || []).forEach(item => {
          if (item && item.name && (isShieldItem(item) || item.category === 'Weapon' || item.type === 'Weapon')) {
            if (!isRangedOnlyWeapon(item) && !availableItems.some(i => i.name === item.name)) {
              availableItems.push({
                name: item.name,
                category: isShieldItem(item) ? 'Shield' : 'Weapon'
              });
            }
          }
        });

        // 5. Shields are sourced strictly from inventory & bodySlots (no dummy shields)

        // 6. Always ensure Unarmed Strike is available in melee weapon selection
        if (!availableItems.some(i => (i.name || '').toLowerCase().includes('unarmed'))) {
          availableItems.unshift({
            name: 'Unarmed Strike',
            category: 'Weapon'
          });
        }
      }

      // Build unified options HTML for both Main Hand and Off-Hand
      let optionsHtml = '<option value="None">None / Empty</option>';
      const wepsList = availableItems.filter(i => i.category === 'Weapon');
      const shieldsList = availableItems.filter(i => i.category === 'Shield');

      if (wepsList.length > 0) {
        optionsHtml += '<optgroup label="⚔️ Weapons">';
        wepsList.forEach(w => {
          optionsHtml += `<option value="${UI.escapeAttr(w.name)}">${UI.escapeHtml(w.name)} (Weapon)</option>`;
        });
        optionsHtml += '</optgroup>';
      }

      if (shieldsList.length > 0) {
        optionsHtml += '<optgroup label="🛡️ Shields">';
        shieldsList.forEach(s => {
          optionsHtml += `<option value="${UI.escapeAttr(s.name)}">${UI.escapeHtml(s.name)} (Shield)</option>`;
        });
        optionsHtml += '</optgroup>';
      }

      // Populate Set 1 (Main Hand) dropdown
      const s1Main = document.getElementById('set1-main-select');
      if (s1Main) {
        s1Main.innerHTML = optionsHtml;
        if (sets.set1?.mainWeapon && Array.from(s1Main.options).some(o => o.value === sets.set1.mainWeapon)) {
          s1Main.value = sets.set1.mainWeapon;
        } else if (wepsList.length > 0) {
          s1Main.value = wepsList[0].name;
          sets.set1.mainWeapon = s1Main.value;
        }
      }
      const s1Grip = document.getElementById('set1-grip-select');
      if (s1Grip && sets.set1?.grip) {
        s1Grip.value = sets.set1.grip;
      }

      // Populate Set 2 (Off-Hand) dropdown
      const s2Main = document.getElementById('set2-main-select');
      const s2Hint = document.getElementById('set2-weapon-editor-hint');
      const mainWep = sets.set1?.mainWeapon;
      const mainIsDouble = typeof RuleEngine !== 'undefined' && RuleEngine.isDoubleWeapon ? RuleEngine.isDoubleWeapon(mainWep) : false;
      const mainIsTwoHand = typeof RuleEngine !== 'undefined' ? RuleEngine.isTwoHandedWeapon(mainWep) : false;
      const hasOversized = typeof RuleEngine !== 'undefined' ? RuleEngine.hasOversizedWeaponFeat(character) : false;
      const isTwoHandLocked = mainIsTwoHand && !mainIsDouble && !hasOversized;

      if (s2Main) {
        if (isTwoHandLocked) {
          s2Main.innerHTML = '<option value="None" selected>None / Empty (Main Hand 2H Weapon)</option>';
          s2Main.value = 'None';
          s2Main.disabled = true;
          sets.set2.mainWeapon = 'None';
          if (s2Hint) {
            s2Hint.innerHTML = `<span class="text-amber-400 font-medium">⚠️ Your main-hand weapon "${mainWep}" is two-handed. Cannot equip an off-hand weapon or shield without Monkey Grip.</span>`;
          }
        } else {
          s2Main.disabled = false;
          s2Main.innerHTML = optionsHtml;
          if (s2Hint) {
            s2Hint.textContent = '* Equipped in your off-hand for Two-Weapon Fighting (TWF) or shield defense.';
          }
          if (sets.set2?.mainWeapon && Array.from(s2Main.options).some(o => o.value === sets.set2.mainWeapon)) {
            s2Main.value = sets.set2.mainWeapon;
          } else {
            s2Main.value = 'None';
            sets.set2.mainWeapon = 'None';
          }
        }
      }
    }

    function saveWeaponSetConfig(setNum) {
      ensureWeaponSetsData();
      const sets = character.tactical.weaponSets;
      if (!sets) return;

      const hasOversized = typeof RuleEngine !== 'undefined' ? RuleEngine.hasOversizedWeaponFeat(character) : false;

      if (setNum === 1) {
        sets.set1.name = 'Main Hand';
        const chosen = document.getElementById('set1-main-select')?.value || sets.set1.mainWeapon;
        sets.set1.mainWeapon = chosen;

        const isChosenDouble = typeof RuleEngine !== 'undefined' && RuleEngine.isDoubleWeapon ? RuleEngine.isDoubleWeapon(chosen) : false;
        const isChosenTwoHand = typeof RuleEngine !== 'undefined' ? RuleEngine.isTwoHandedWeapon(chosen) : isRangedOnlyWeapon(chosen);

        if (isChosenTwoHand && !isChosenDouble && !hasOversized) {
          // Rule 1, 2, 3: Two-handed weapon without oversized feat
          sets.set1.grip = '2-Hand';
          const s1Grip = document.getElementById('set1-grip-select');
          if (s1Grip) s1Grip.value = '2-Hand';

          // Rule 3: Clear off-hand slot when a two-handed weapon is selected in main hand
          sets.set2.mainWeapon = 'None';
          sets.set2.grip = 'Off-Hand';
          sets.activeSets = [1];
          sets.activeSet = 1;
          character.activeOffHand = 'None';
          syncWeaponSetToBodySlot('offHand', 'None');

          if (window._combatOffenseMode === 'ranged') {
            character.tactical.selectedRangedWeapon = chosen;
          }

          if (typeof showToast === 'function') {
            showToast(`"${chosen}" is a two-handed weapon. Off-hand slot cleared and switched to single-weapon mode.`, 'info');
          }
        } else {
          if (window._combatOffenseMode === 'ranged') {
            if (isRangedOnlyWeapon(chosen)) {
              sets.set1.grip = '2-Hand';
              const s1Grip = document.getElementById('set1-grip-select');
              if (s1Grip) s1Grip.value = '2-Hand';
            } else {
              sets.set1.grip = document.getElementById('set1-grip-select')?.value || '1-Hand';
            }
            character.tactical.selectedRangedWeapon = chosen;
          } else {
            sets.set1.grip = document.getElementById('set1-grip-select')?.value || '1-Hand';
          }
        }
        syncWeaponSetToBodySlot('mainHand', chosen);
      } else {
        // setNum === 2 (Off-Hand)
        const mainWep = sets.set1?.mainWeapon;
        const mainIsDouble = typeof RuleEngine !== 'undefined' && RuleEngine.isDoubleWeapon ? RuleEngine.isDoubleWeapon(mainWep) : false;
        const mainIsTwoHand = typeof RuleEngine !== 'undefined' ? RuleEngine.isTwoHandedWeapon(mainWep) : false;

        // Rule 1: Cannot equip another weapon in off-hand when wielding a non-double two-handed weapon
        if (mainIsTwoHand && !mainIsDouble && !hasOversized) {
          sets.set2.mainWeapon = 'None';
          sets.set2.grip = 'Off-Hand';
          syncWeaponSetToBodySlot('offHand', 'None');
          if (typeof showToast === 'function') {
            showToast(`Your main-hand weapon "${mainWep}" is two-handed! Cannot equip an off-hand weapon or shield without Monkey Grip.`, 'warning');
          }
          populateWeaponSetsEditorDropdowns();
          return;
        }

        sets.set2.name = 'Off-Hand';
        const chosen = document.getElementById('set2-main-select')?.value || sets.set2.mainWeapon;
        sets.set2.mainWeapon = chosen;
        sets.set2.grip = 'Off-Hand';
        syncWeaponSetToBodySlot('offHand', chosen);
      }

      applyWeaponSetsConfiguration();
      if (typeof populateRangedWeaponAndAmmoUI === 'function') populateRangedWeaponAndAmmoUI();
      if (typeof renderBodySlotsSilhouette === 'function') renderBodySlotsSilhouette();
      if (typeof renderGearPoolTable === 'function') renderGearPoolTable();
    }

    // =========================================================================
    // 📚 SPOTLIGHT TYPEAHEAD & PROGRESSIVE DISCLOSURE WEAPON SYSTEM (FAZ 4)
    // =========================================================================
    function toggleSrdSpotlight(forceState = null) {
      const container = document.getElementById('srd-spotlight-container');
      const input = document.getElementById('srd-spotlight-input');
      if (!container) return;
      const isHidden = container.classList.contains('hidden');
      const open = forceState !== null ? forceState : isHidden;
      if (open) {
        container.classList.remove('hidden');
        Object.assign(container.style, {
          position: 'fixed',
          top: '10vh',
          left: '50%',
          transform: 'translateX(-50%)',
          width: 'min(92vw, 640px)',
          maxHeight: '75vh',
          zIndex: '10050'
        });
        if (input) {
          input.focus();
          onSrdSpotlightInput(input.value || '');
        } else {
          onSrdSpotlightInput('');
        }
      } else {
        container.classList.add('hidden');
      }
    }

    function clearSrdSpotlightInput() {
      const input = document.getElementById('srd-spotlight-input');
      if (input) input.value = '';
      const clearBtn = document.getElementById('btn-clear-srd-spotlight');
      if (clearBtn) clearBtn.classList.add('hidden');
      onSrdSpotlightInput('');
    }

    function onSrdSpotlightInput(query) {
      const resultsEl = document.getElementById('srd-spotlight-results');
      const clearBtn = document.getElementById('btn-clear-srd-spotlight');
      if (!resultsEl) return;

      const q = (query || '').toLowerCase().trim();
      if (clearBtn) {
        if (q.length > 0) clearBtn.classList.remove('hidden');
        else clearBtn.classList.add('hidden');
      }

      // STRICTLY Inventory-Only: filter character.inventory (or fallback to gearPool if inventory is empty)
      const invList = (character && Array.isArray(character.inventory) && character.inventory.length > 0)
        ? character.inventory
        : ((character && Array.isArray(character.gearPool)) ? character.gearPool : []);

      const isWeaponOrShieldItem = (item) => {
        if (!item || !item.name) return false;
        const type = (item.type || '').toLowerCase();
        const cat = (item.category || '').toLowerCase();
        const slot = (item.slot || '').toLowerCase();
        if (cat === 'consumable' || type === 'potion' || type === 'scroll' || item.isPotion || item.isScroll) return false;
        if (type === 'weapon' || type === 'shield') return true;
        if (cat === 'weapon' || cat === 'shield') return true;
        if (slot.includes('hand') || slot === 'off-hand' || slot === 'main hand' || slot === 'two hands') return true;
        if (item.weaponStats || item.weaponMeta || (item.weapon && item.weapon.damageDice)) return true;
        if (item.dice && !item.isWondrous) return true;
        if (item.baseItemId && typeof SrdCompendium !== 'undefined' && SrdCompendium.getById) {
          const comp = SrdCompendium.getById(item.baseItemId);
          if (comp && ((comp.type || '').toLowerCase() === 'weapon' || (comp.type || '').toLowerCase() === 'shield' || (comp.category || '').toLowerCase() === 'weapon' || (comp.category || '').toLowerCase() === 'shield')) {
            return true;
          }
        }
        return false;
      };

      const matches = invList.filter(item => {
        if (!isWeaponOrShieldItem(item)) return false;
        if (!q) return true;
        const nameMatch = (item.name || '').toLowerCase().includes(q);
        const typeMatch = (item.type || '').toLowerCase().includes(q);
        const catMatch = (item.category || '').toLowerCase().includes(q);
        const baseMatch = (item.baseItemId || '').toLowerCase().includes(q);
        const matMatch = (item.material || '').toLowerCase().includes(q);
        return nameMatch || typeMatch || catMatch || baseMatch || matMatch;
      });

      if (matches.length === 0) {
        resultsEl.innerHTML = `
          <div class="p-6 text-center text-slate-400 bg-slate-900/90 rounded-xl border border-slate-700/60 shadow-xl">
            <div class="text-2xl mb-2">🎒</div>
            <div class="text-sm font-semibold text-slate-200 mb-1">No matching weapon or shield found in your Inventory.</div>
            <div class="text-xs text-slate-400">Only weapons and shields currently carried in your inventory can be equipped to combat slots.</div>
            <button type="button" data-action="combat:open-inventory-weapon-compendium" class="px-3.5 py-1.5 bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-500 hover:to-amber-600 text-white font-bold text-xs rounded-lg shadow-lg transition active:scale-95 cursor-pointer inline-flex items-center gap-1.5">
              <span>🎒</span>
              <span>Open Inventory Compendium to Add Weapons</span>
            </button>
          </div>
        `;
        return;
      }

      // Check if weapon is already in character.weapons
      const isAlreadyInWeapons = (item) => {
        if (!character || !Array.isArray(character.weapons)) return false;
        const targetId = item.id;
        const targetName = (item.name || '').trim().toLowerCase();
        return character.weapons.some(w => {
          if (!w) return false;
          if (targetId && (w.inventoryId === targetId || w.id === targetId)) return true;
          return (w.name || '').trim().toLowerCase() === targetName;
        });
      };

      resultsEl.innerHTML = matches.map((item, idx) => {
        const isShield = (item.category || item.type || item.slot || '').toLowerCase().includes('shield');
        const isTwoHand = (item.slot === 'Two Hands' || (item.weaponType || '').includes('Two-Handed') || (typeof RuleEngine !== 'undefined' && RuleEngine.isTwoHandedWeapon(item)));
        const rollEff = Array.isArray(item.effects) ? item.effects.find(e => e && e.type === 'roll' && (!e.kind || e.kind === 'Damage')) : null;
        const diceStr = item.weapon?.damageDice || (rollEff && rollEff.dice) || item.dice || item.damage || (isShield ? '1d3' : '1d8');
        const wMeta = item.weaponStats || item.weaponMeta || {};
        const critStr = item.crit || `${item.weapon?.baseCritRange || wMeta.critMin || item.critMin || 20}/x${item.weapon?.critMultiplier || wMeta.critMult || item.critMult || 2}`;
        const dmgType = item.weapon?.dmgType || item.weapon?.damageType || (rollEff && rollEff.dmgType) || item.dmgType || (isShield ? 'Bludgeoning' : 'Slashing');
        const enh = Number(item.enhancementBonus) || 0;
        const enhStr = enh > 0 ? `+${enh}` : '+0';
        const mat = item.material || 'Standard';
        const inWeapons = isAlreadyInWeapons(item);
        const badgeColor = isShield ? 'border-sky-500/40 text-sky-300 bg-sky-950/40' : (isTwoHand ? 'border-amber-500/40 text-amber-300 bg-amber-950/40' : 'border-emerald-500/40 text-emerald-300 bg-emerald-950/40');

        return `
          <div class="flex items-center justify-between p-2.5 hover:bg-slate-800/80 rounded-lg transition gap-2 border mb-1">
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-1.5 flex-wrap">
                <span class="text-xs">${isShield ? '🛡️' : (isTwoHand ? '⚔️' : '🗡️')}</span>
                <span class="text-xs font-bold text-white truncate">${UI.escapeHtml(item.name)}</span>
                <span class="text-[10px] font-semibold px-1.5 rounded border ${badgeColor}">
                  ${UI.escapeHtml(item.weaponType || item.category || (isShield ? 'Shield' : 'Weapon'))}
                </span>
                ${enh > 0 ? `<span class="text-[10px] font-bold px-1.5 rounded bg-amber-950/60 border border-amber-500/50 text-amber-300">${enhStr}</span>` : ''}
                ${mat !== 'Standard' ? `<span class="text-[10px] px-1.5 rounded bg-slate-800 border border-slate-600 text-slate-300">${mat}</span>` : ''}
              </div>
              <div class="text-[10px] text-slate-400 font-mono mt-1 flex items-center gap-2 flex-wrap">
                <span>Dice: <strong class="text-amber-300 font-bold">${diceStr}</strong></span>
                <span>Crit: <strong class="text-slate-300">${critStr}</strong></span>
                <span>Type: <strong class="text-slate-300">${dmgType}</strong></span>
                ${item.weight ? `<span class="text-slate-500">(${item.weight} lbs)</span>` : ''}
              </div>
            </div>
            <div class="shrink-0 flex items-center gap-1.5">
              ${inWeapons ? `<span class="text-[10px] text-emerald-400 font-bold px-2 py-0.5 rounded bg-emerald-950/60 border border-emerald-500/40">In Combat</span>` : ''}
              <button type="button" data-action="combat:select-spotlight-weapon" data-weapon-id="${String(item.id || idx).replace(/"/g, '&quot;')}" class="px-2.5 py-1 ${inWeapons ? 'bg-slate-700 text-slate-200' : 'bg-emerald-600 hover:bg-emerald-500 text-white'} active:scale-95 font-extrabold text-[11px] rounded-lg shadow transition flex items-center gap-1 cursor-pointer">
                <span>${inWeapons ? '🔄' : '➕'}</span>
                <span>${inWeapons ? 'Equip / Re-sync' : 'Equip to Combat'}</span>
              </button>
            </div>
          </div>
        `;
      }).join('');
    }

    function selectSrdSpotlightWeapon(invItemIdOrIndex) {
      if (!character) return;
      const invList = (Array.isArray(character.inventory) && character.inventory.length > 0)
        ? character.inventory
        : (Array.isArray(character.gearPool) ? character.gearPool : []);

      let item = invList.find((i, idx) => i && (i.id === invItemIdOrIndex || String(i.id) === String(invItemIdOrIndex) || idx === Number(invItemIdOrIndex)));
      if (!item) {
        // Fallback to name search if string name was passed
        item = invList.find(i => i && i.name && i.name.toLowerCase().trim() === String(invItemIdOrIndex).toLowerCase().trim());
      }
      if (!item) {
        console.warn('Inventory item not found for ID/index/name:', invItemIdOrIndex);
        return;
      }

      const isShield = (item.category || item.type || item.slot || '').toLowerCase().includes('shield');
      const isTwoHand = (item.slot === 'Two Hands' || (item.weaponType || '').includes('Two-Handed') || (typeof RuleEngine !== 'undefined' && RuleEngine.isTwoHandedWeapon(item)));

      if (!character.weapons) character.weapons = [];

      // Check if already in character.weapons
      let existingWep = character.weapons.find(w => w && (w.inventoryId === item.id || (item.id && w.id === item.id) || (w.name && w.name.toLowerCase().trim() === item.name.toLowerCase().trim())));

      const rollEffects = Array.isArray(item.effects) ? item.effects.filter(e => e && e.type === 'roll' && (!e.kind || e.kind === 'Damage')) : [];
      const primaryRoll = rollEffects[0] || null;
      const wMeta = item.weaponStats || item.weaponMeta || {};
      const wepDice = item.weapon?.damageDice || (primaryRoll && primaryRoll.dice) || item.dice || item.damage || (isShield ? '1d3' : '1d8');
      const wepDmgType = item.weapon?.dmgType || item.weapon?.damageType || (primaryRoll && primaryRoll.dmgType) || item.dmgType || 'Slashing';

      const weaponEntry = {
        id: item.id || ('wep_' + String(item.name || '').toLowerCase().replace(/[^a-z0-9]+/g, '_')),
        schemaVersion: 3,
        inventoryId: item.id || null,
        baseItemId: item.baseItemId || item.id || null,
        name: item.name,
        enhancementBonus: Number(item.enhancementBonus) || 0,
        material: item.material || 'Standard',
        enhancements: Array.isArray(item.enhancements) ? JSON.parse(JSON.stringify(item.enhancements)) : [],
        grip: isTwoHand ? '2-Hand' : '1-Hand',
        dice: wepDice,
        damage: wepDice,
        range: item.range || '-',
        type: item.type || (isShield ? 'Shield' : 'Weapon'),
        weight: Number(item.weight) || 0,
        weapon: item.weapon ? JSON.parse(JSON.stringify(item.weapon)) : undefined,
        effects: Array.isArray(item.effects) ? JSON.parse(JSON.stringify(item.effects)) : [],
        modes: Array.isArray(item.modes) ? JSON.parse(JSON.stringify(item.modes)) : [],
        crit: item.crit || `${item.weapon?.baseCritRange || wMeta.critMin || item.critMin || 20}/x${item.weapon?.critMultiplier || wMeta.critMult || item.critMult || 2}`,
        critMin: Number(item.weapon?.baseCritRange || wMeta.critMin || item.critMin) || 20,
        rawCritMin: Number(item.weapon?.baseCritRange || wMeta.critMin || item.critMin) || 20,
        critMult: Number(item.weapon?.critMultiplier || wMeta.critMult || item.critMult) || 2,
        dmgType: wepDmgType,
        bonusType: 'enhancement',
        tags: item.tags || [],
        keen: Boolean((item.ruleFlags && item.ruleFlags.keen) || (Array.isArray(item.enhancements) && item.enhancements.some(e => (typeof e === 'string' && e.toLowerCase().includes('keen')) || (e && e.name && e.name.toLowerCase().includes('keen')))))
      };

      if (!existingWep) {
        character.weapons.push(weaponEntry);
      } else {
        Object.assign(existingWep, weaponEntry);
      }

      // Mark inventory item as equipped
      item.equipped = true;

      // Auto equip active weapon if empty or unarmed
      ensureWeaponSetsData();
      const curActive = character.activeWeapon;
      if (!curActive || curActive === 'Unarmed Strike' || curActive === 'None') {
        character.activeWeapon = item.name;
        if (character.tactical?.weaponSets?.set1) {
          character.tactical.weaponSets.set1.mainWeapon = item.name;
          character.tactical.weaponSets.set1.grip = isTwoHand ? '2-Hand' : '1-Hand';
        }
      }

      if (isShield && character.tactical?.weaponSets?.set2) {
        if (!character.tactical.weaponSets.set2.mainWeapon || character.tactical.weaponSets.set2.mainWeapon === 'None') {
          character.tactical.weaponSets.set2.mainWeapon = item.name;
        }
      }

      // Close spotlight dropdown
      toggleSrdSpotlight(false);

      // Refresh UI components
      try { populateWeaponSetsEditorDropdowns(); } catch (e) { reportError('char_combat:selectSrdSpotlightWeapon', e); }
      try { renderWeaponSetsUI(); } catch (e) { reportError('char_combat:selectSrdSpotlightWeapon', e); }
      try { renderInventory(); } catch (e) { reportError('char_combat:selectSrdSpotlightWeapon', e); }
      try { recalculateOffense(); } catch (e) { reportError('char_combat:selectSrdSpotlightWeapon', e); }
      saveStateToStorage(true);

      if (typeof showDiceTopToast === 'function') {
        const icon = isShield ? '🛡️' : '⚔️';
        showDiceTopToast({
          title: `${item.name} Equipped!`,
          breakdown: `Inventory item "${item.name}" equipped to active combat weapons.`,
          icon: icon
        });
      }
    }

    // Aliases & window exports
    const addSrdCatalogItemToCharacter = selectSrdSpotlightWeapon;
    window.toggleSrdSpotlight = toggleSrdSpotlight;
    window.clearSrdSpotlightInput = clearSrdSpotlightInput;
    window.onSrdSpotlightInput = onSrdSpotlightInput;
    window.selectSrdSpotlightWeapon = selectSrdSpotlightWeapon;
    window.addSrdCatalogItemToCharacter = selectSrdSpotlightWeapon;

    function hasFlurryAbility(char) {
      if (!char) return false;
      let hasMonk = false;
      if (typeof char.classes === 'string') {
        hasMonk = char.classes.toLowerCase().includes('monk');
      } else if (Array.isArray(char.classes)) {
        hasMonk = char.classes.some(c => c && (typeof c === 'string' ? c : (c.name || '')).toLowerCase().includes('monk'));
      }
      if (!hasMonk && Array.isArray(char.levelProgression)) {
        hasMonk = char.levelProgression.some(p => p && (p.className || '').toLowerCase().includes('monk') && p.active !== false);
      }
      const hasSpecial = (char.specialAbilities || []).some(a => {
        if (!a) return false;
        const name = typeof a === 'string' ? a : (a.name || '');
        return name.toLowerCase().includes('flurry');
      });
      const hasFeat = (char.feats || []).some(f => {
        if (!f) return false;
        const name = typeof f === 'string' ? f : (f.name || '');
        return name.toLowerCase().includes('flurry');
      });
      return hasMonk || hasSpecial || hasFeat;
    }

    // --- ABILITY & FEAT QUALIFICATION HELPERS ---
    function characterHasFeat(char, featName) {
      if (!char || !char.feats) return false;
      const target = featName.toLowerCase().trim();
      return char.feats.some(f => {
        if (!f) return false;
        const n = (typeof f === 'string' ? f : (f.name || '')).toLowerCase().trim();
        return n === target || n.includes(target);
      });
    }

    function characterHasSpecialAbility(char, abilityName) {
      if (!char) return false;
      const target = abilityName.toLowerCase().trim();
      const pool = [
        ...(char.specialAbilities || []),
        ...(char.classFeatures || []),
        ...(char.traits || [])
      ];
      return pool.some(a => {
        if (!a) return false;
        const n = (typeof a === 'string' ? a : (a.name || '')).toLowerCase().trim();
        return n === target || n.includes(target);
      });
    }

    function characterHasSpell(char, spellName) {
      if (!char) return false;
      const target = spellName.toLowerCase().trim();
      const pool = [
        ...(char.spells || []),
        ...(char.knownSpells || []),
        ...(char.preparedSpells || []),
        ...(char.spellcasting?.knownSpells || []),
        ...(char.spellcasting?.preparedSpells || []),
        ...(char.spellcasting?.divineSpells || []),
        ...(char.spellcasting?.spellbook || [])
      ];
      return pool.some(s => {
        if (!s) return false;
        const n = (typeof s === 'string' ? s : (s.name || '')).toLowerCase().trim();
        return n === target || n.includes(target);
      });
    }

    function characterHasManeuver(char, manName) {
      if (!char) return false;
      const target = manName.toLowerCase().trim();
      const pool = [
        ...(char.martialManeuvers || []),
        ...(char.knownManeuvers || []),
        ...(char.readiedManeuvers || []),
        ...(char.martialStances || []),
        ...(char.stances || []),
        ...(char.tomeOfBattle?.maneuversKnown || []),
        ...(char.tomeOfBattle?.readiedManeuvers || []),
        ...(char.tomeOfBattle?.stancesKnown || [])
      ];
      return pool.some(m => {
        if (!m) return false;
        const n = (typeof m === 'string' ? m : (m.name || '')).toLowerCase().trim();
        return n === target || n.includes(target);
      });
    }

    function characterHasItem(char, itemName) {
      if (!char) return false;
      const target = itemName.toLowerCase().trim();
      const pool = [
        ...(char.gearPool || []),
        ...(char.inventory || []),
        ...(char.equipment ? Object.values(char.equipment) : [])
      ];
      return pool.some(item => {
        if (!item) return false;
        const n = (typeof item === 'string' ? item : (item.name || '')).toLowerCase().trim();
        return n === target || n.includes(target);
      });
    }

    function characterHasBuff(char, buffName) {
      if (!char) return false;
      const target = buffName.toLowerCase().trim();
      const pool = [
        ...(char.activeBuffs || []),
        ...(char.buffs || [])
      ];
      return pool.some(b => {
        if (!b) return false;
        if (typeof b === 'object' && b.active !== undefined && !b.active) return false;
        const n = (typeof b === 'string' ? b : (b.name || '')).toLowerCase().trim();
        return n === target || n.includes(target);
      });
    }

    function characterHasSneakAttack(char) {
      if (!char) return false;
      if (typeof window !== 'undefined' && typeof window.pruneOrphanedLevelAbilitiesAndFeats === 'function') {
        window.pruneOrphanedLevelAbilitiesAndFeats(char);
      }
      const allDefs = (typeof getAvailableClassDefs === 'function')
        ? getAvailableClassDefs()
        : ((typeof RuleEngine !== 'undefined' && RuleEngine.DND35_CLASS_DEFS) ? RuleEngine.DND35_CLASS_DEFS : {});
      const isSneakClassName = (nameStr) => {
        const raw = String(nameStr || '').trim();
        const n = raw.toLowerCase();
        if (n.includes('adventurer')) return false;
        const def = allDefs && (allDefs[raw] || Object.values(allDefs).find(d => d && String(d.name || '').toLowerCase() === n));
        if (def && Array.isArray(def.replaces) && def.replaces.includes('cab-sneak-attack')) return false;
        return n.includes('rogue') || n.includes('ninja') || n.includes('assassin') || n.includes('scout')
          || n.includes('arcane trickster') || n.includes('blackguard') || n.includes('nightsong enfiltrator')
          || n.includes('unseen seer') || n.includes('spellwarp sniper') || n.includes('daggerspell');
      };
      const hasExplicitNonClassSneakSource = () => {
        if (characterHasFeat(char, "assassin's stance") || characterHasSpecialAbility(char, "assassin's stance")) return true;
        const isExplicitNonClass = (entry) => {
          if (!entry) return false;
          if (typeof entry === 'string') {
            const lower = entry.toLowerCase();
            return lower.includes('sneak attack') && /(boon|racial|race|stance|assassin)/i.test(lower);
          }
          const name = String(entry.name || '').toLowerCase();
          if (!name.includes('sneak attack')) return false;
          const cat = String(entry.category || entry.type || '');
          const src = String(entry.source || '');
          if (/^class\s*feature$/i.test(cat) || /rogue\s*level/i.test(src)) return false;
          const meta = [src, cat, entry.benefit, entry.desc, entry.name].filter(Boolean).join(' ');
          return /(martial\s*stance|assassin'?s\s*stance|boon|racial|race|grant|custom|item|spell|template)/i.test(meta);
        };
        return (Array.isArray(char.feats) && char.feats.some(isExplicitNonClass))
          || (Array.isArray(char.specialAbilities) && char.specialAbilities.some(isExplicitNonClass));
      };
      if (Array.isArray(char.levelProgression) && char.levelProgression.length > 0) {
        const hasActiveSneakClass = char.levelProgression.some(p => p && p.active !== false && isSneakClassName(p.className));
        if (hasActiveSneakClass) return true;
        return hasExplicitNonClassSneakSource();
      }
      if (characterHasFeat(char, 'sneak attack') || characterHasSpecialAbility(char, 'sneak attack')) return true;
      const classes = typeof char.classes === 'string' ? char.classes.toLowerCase() : '';
      if (isSneakClassName(classes)) return true;
      if (Array.isArray(char.classes)) {
        if (char.classes.some(c => isSneakClassName(typeof c === 'string' ? c : (c.name || '')))) return true;
      }
      return false;
    }

    function getRiderRollBlock(mod) {
      if (!mod || !Array.isArray(mod.effects)) return { dice: '', dmgType: 'Damage' };
      const blk = mod.effects.find(e => e && e.type === 'roll' && (!e.kind || e.kind === 'Damage'));
      if (!blk) return { dice: '', dmgType: 'Damage' };
      const dice = blk.dice || (blk.die && blk.die !== 'flat' ? `${blk.count || 1}${String(blk.die).replace(/^\d+/, '')}` : '');
      return {
        dice: dice || '',
        dmgType: blk.dmgType || blk.damageType || 'Damage'
      };
    }

    function getRiderStatBonus(mod, targetPrefix) {
      if (!mod || !Array.isArray(mod.effects)) return 0;
      const pref = String(targetPrefix || '').toLowerCase();
      let sum = 0;
      mod.effects.forEach(e => {
        if (!e || e.type !== 'stat' || !Array.isArray(e.targets)) return;
        const matches = e.targets.some(t => {
          const tl = String(t || '').toLowerCase();
          return tl === pref || tl.startsWith(pref + '.') || (pref === 'attack' && (tl === 'atk' || tl.startsWith('atk.'))) || (pref === 'damage' && (tl === 'dmg' || tl.startsWith('dmg.')));
        });
        if (matches) {
          sum += Number(e.value ?? e.val ?? 0) || 0;
        }
      });
      return sum;
    }

    function ensureActiveModifiersPool() {
      if (!character) return;
      if (typeof window !== 'undefined' && typeof window.pruneOrphanedLevelAbilitiesAndFeats === 'function') {
        window.pruneOrphanedLevelAbilitiesAndFeats(character);
      }
      if (!Array.isArray(character.tacticalRiders)) {
        character.tacticalRiders = [];
      }

      // Sanitize: filter out any null, string, or malformed entries
      character.tacticalRiders = character.tacticalRiders.filter(m => m && typeof m === 'object' && typeof m.name === 'string');

      // Qualified pool: ONLY V3 tactical riders the character actually qualifies for
      const qualifiedPool = [
        { id: 'rider-twf', schemaVersion: 3, name: 'Two-Weapon Fighting (TWF)', source: 'Combat', combatScope: 'melee', riderType: 'TWF', active: false, notes: 'Extra Off-Hand Attack (RAW TWF)', effects: [] }
      ];

      // Flurry (Monk)
      if (hasFlurryAbility(character)) {
        qualifiedPool.push({
          id: 'rider-flurry',
          schemaVersion: 3,
          name: 'Flurry of Blows',
          source: 'Monk',
          combatScope: 'melee',
          riderType: 'Flurry',
          active: false,
          notes: 'Full Attack: +1 Extra Attack (-2 Penalty)',
          effects: []
        });
      }

      // Stances & Strike Maneuvers live exclusively in Powers -> Maneuvers (Phase 2.4 deduplication)
      // Spells
      if (characterHasSpell(character, 'Blade of Blood')) {
        qualifiedPool.push({
          id: 'rider-blade-of-blood',
          schemaVersion: 3,
          name: 'Blade of Blood',
          source: 'Spell',
          combatScope: 'melee',
          riderType: 'Rider',
          active: false,
          notes: '+3d6 Damage',
          effects: [{ type: 'roll', kind: 'Damage', dice: '3d6', dmgType: 'Negative Energy' }]
        });
      }

      // Items
      if (characterHasItem(character, 'Witchlight')) {
        qualifiedPool.push({
          id: 'rider-witchlight-2',
          schemaVersion: 3,
          name: 'Witchlight (+2 Damage)',
          source: 'Item',
          combatScope: 'melee',
          riderType: 'Rider',
          active: false,
          notes: '+2 Melee Damage (1 Round)',
          effects: [{ type: 'stat', targets: ['damage.melee'], mode: 'flat', value: 2, btype: 'Untyped' }]
        });
        qualifiedPool.push({
          id: 'rider-witchlight-4',
          schemaVersion: 3,
          name: 'Witchlight (+4 Damage)',
          source: 'Item',
          combatScope: 'melee',
          riderType: 'Rider',
          active: false,
          notes: '+4 Melee Damage (1 Round)',
          effects: [{ type: 'stat', targets: ['damage.melee'], mode: 'flat', value: 4, btype: 'Untyped' }]
        });
      }
      if (characterHasItem(character, 'Boots of Speed')) {
        qualifiedPool.push({
          id: 'rider-boots-of-speed',
          schemaVersion: 3,
          name: 'Boots of Speed',
          source: 'Item',
          combatScope: 'both',
          riderType: 'Rider',
          active: false,
          notes: '+1 Attack, +1 AC, Extra Attack',
          effects: [{ type: 'stat', targets: ['attack.melee'], mode: 'flat', value: 1, btype: 'Untyped' }]
        });
      }
      if (characterHasBuff(character, 'Haste')) {
        qualifiedPool.push({
          id: 'rider-haste-spell',
          schemaVersion: 3,
          name: 'Haste (Spell)',
          source: 'Spell',
          combatScope: 'both',
          riderType: 'Rider',
          active: true,
          notes: '+1 Attack, +1 AC, Extra Attack (from Haste buff)',
          effects: []
        });
      }

      // Sneak Attack (pooled via RuleEngine.computeFeatureRankMap across Rogue/Assassin/etc.)
      if (characterHasSneakAttack(character)) {
        const saRanks = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.computeFeatureRankMap === 'function')
          ? Math.max(1, Number(RuleEngine.computeFeatureRankMap(character)?.['cab-sneak-attack']) || 1)
          : 1;
        qualifiedPool.push({
          id: 'rider-sneak-attack',
          schemaVersion: 3,
          name: 'Sneak Attack',
          source: 'Class Feature',
          combatScope: 'both',
          riderType: 'Rider',
          active: false,
          notes: `+${saRanks}d6 Precision Damage`,
          effects: [{ type: 'roll', kind: 'Damage', dice: `${saRanks}d6`, dmgType: 'Precision' }]
        });
      }

      // Mode chips: one per selectable `modes[]` entry of the character's own class features / feats (Rage, Bardic Music, Smite ...).
      // The chip is only a switch: `active` mirrors `character.activeModes[entryId]` and the bonuses come from the entry's own
      // V3 blocks (effects stays empty so nothing is counted twice).
      if (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getActivationModes === 'function') {
        RuleEngine.getActivationModes(character).forEach(am => {
          am.modes.forEach(m => {
            if (m.isOff) return;
            const lbl = m.label || '';
            const paren = lbl.indexOf('(') >= 0 ? lbl.slice(lbl.indexOf('(') + 1, lbl.lastIndexOf(')') > lbl.indexOf('(') ? lbl.lastIndexOf(')') : undefined) : '';
            qualifiedPool.push({
              id: 'rider-mode-' + am.entryId + '-' + m.id,
              schemaVersion: 3,
              name: m.name,
              source: am.name,
              combatScope: m.combatScope || 'melee', // unscoped modes (AC / save / spell ...) stay in the melee grid
              riderType: 'Mode',
              modeEntryId: am.entryId,
              modeId: m.id,
              active: am.activeIdx === m.idx,
              notes: paren || (lbl !== m.name ? lbl : ''),
              effects: []
            });
          });
        });
      }

      // CLEANUP: Strictly remove unowned modifiers, spell attacks, skills, and non-melee items lingering from prior storage/dummy data
      const isSkillItemName = (rawName) => {
        const clean = String(rawName || '').toLowerCase().trim();
        if (!clean) return false;
        if ((character.skills || []).some(sk => sk && sk.name && sk.name.toLowerCase().trim() === clean)) return true;
        if (typeof DND35_CONSOLIDATED_SKILLS !== 'undefined' && Array.isArray(DND35_CONSOLIDATED_SKILLS)) {
          if (DND35_CONSOLIDATED_SKILLS.some(c => c.name.toLowerCase().trim() === clean)) return true;
        }
        return false;
      };

      const specialAttackNamesSet = new Set(
        (typeof getCharacterAllSpecialCards === 'function' ? getCharacterAllSpecialCards(character) : [])
          .map(sa => String(sa.name || '').toLowerCase().trim())
          .filter(Boolean)
      );

      character.tacticalRiders = character.tacticalRiders.filter(m => {
        if (!m || !m.name) return false;
        if (m.modeEntryId) return qualifiedPool.some(q => q.modeEntryId === m.modeEntryId && q.modeId === m.modeId);
        const n = m.name.toLowerCase().trim();
        // Exclude standalone special attack cards (e.g. Breath Weapon) from melee weapon modifier toggles
        if (specialAttackNamesSet.has(n) || n.includes('breath weapon')) return false;
        // Never allow Skills inside attack/damage modifier toggles
        if (m.source === 'Skill' || isSkillItemName(n)) return false;
        // Disallow spell attacks, saving throw spells, and direct ammunition from melee tactical riders
        if (n.includes('acid arrow') || n.includes('fireball') || n.includes('scorching ray') || n.includes('magic missile') || n.includes('ray of frost') || n.includes('disintegrate')) return false;
        if (n.includes('arrow') && !n.includes('enhance arrow') && !n.includes('blade of blood')) return false;
        const dbEntry = typeof findMasterItem === 'function' ? findMasterItem(m.name) : null;
        if (dbEntry) {
          if (dbEntry.type === 'Skill') return false;
          if (['ranged_touch', 'melee_touch', 'spell_auto', 'saving_throw', 'ammunition', 'weapon', 'shield'].includes(dbEntry.attackType)) {
            return false;
          }
          if (dbEntry.combatScope === 'ranged' || dbEntry.scope === 'Ranged Only') return false;
        }
        if (n.includes('twf') || n.includes('two-weapon')) return true;
        if (n.includes('flurry')) return hasFlurryAbility(character);
        if (n.includes('punishing stance') || n.includes('mountain hammer') || n.includes('steel wind')) return false;
        if (m.source === 'Stance' || m.source === 'Maneuver') return false;
        if (n.includes('blade of blood')) return characterHasSpell(character, 'Blade of Blood');
        if (n.includes('witchlight')) return characterHasItem(character, 'Witchlight');
        if (n.includes('boots of speed')) return characterHasItem(character, 'Boots of Speed');
        if (n.includes('haste')) return characterHasBuff(character, 'Haste');
        if (n.includes('sneak attack')) return characterHasSneakAttack(character);
        if (typeof getPinsForDrawer === 'function') {
          const isPinnedMelee = getPinsForDrawer('offense_melee').some(p => p && p.name && p.name.toLowerCase().trim() === n && p.sourceType !== 'Skill' && p.type !== 'Skill');
          if (isPinnedMelee) return true;
        }
        if (m.combatScope === 'ranged' || m.scope === 'Ranged Only') return false;
        return qualifiedPool.some(q => q.name.toLowerCase().trim() === n);
      });

      // Also include any pinned items in offense_melee (excluding Skills & Standalone Special Attacks) into qualifiedPool
      if (typeof getPinsForDrawer === 'function') {
        const meleePins = getPinsForDrawer('offense_melee');
        meleePins.forEach(p => {
          if (!p || !p.name) return;
          if (p.sourceType === 'Skill' || p.type === 'Skill' || p.action === 'Check' || isSkillItemName(p.name)) return;
          const pNameLower = p.name.toLowerCase().trim();
          if (specialAttackNamesSet.has(pNameLower) || pNameLower.includes('breath weapon')) return;
          if (!qualifiedPool.some(q => q.name.toLowerCase().trim() === pNameLower)) {
            const dmgExpr = p.badge || (typeof findDiceExpression === 'function' ? findDiceExpression(p.desc) : '');
            qualifiedPool.push({
              id: 'rider-pin-' + pNameLower.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
              schemaVersion: 3,
              name: p.name,
              source: p.sourceType || 'Combat',
              combatScope: 'melee',
              riderType: 'Rider',
              active: Boolean(p.active),
              notes: p.desc || '',
              effects: dmgExpr ? [{ type: 'roll', kind: 'Damage', dice: dmgExpr, dmgType: 'Damage' }] : []
            });
          }
        });
      }

      // Synchronize qualified items into character.tacticalRiders
      qualifiedPool.forEach(def => {
        if (def.modeEntryId) {
          const modeRider = character.tacticalRiders.find(m => m && m.modeEntryId === def.modeEntryId && m.modeId === def.modeId);
          if (!modeRider) character.tacticalRiders.push({ ...def, effects: [] });
          else Object.assign(modeRider, { schemaVersion: 3, id: def.id, name: def.name, source: def.source, combatScope: def.combatScope, active: def.active, notes: def.notes, effects: [] });
          return;
        }
        const existing = character.tacticalRiders.find(m => m && m.name && m.name.toLowerCase() === def.name.toLowerCase());
        if (!existing) {
          const initialActive = def.source === 'Stance'
            ? String(character.activeStance || '').toLowerCase().trim() === String(def.name || '').toLowerCase().trim()
            : Boolean(def.active);
          character.tacticalRiders.push({ ...def, active: initialActive, effects: JSON.parse(JSON.stringify(def.effects || [])) });
        } else {
          existing.schemaVersion = 3;
          if (def.id && !existing.id) existing.id = def.id;
          if (def.source === 'Stance') {
            existing.active = String(character.activeStance || '').toLowerCase().trim() === String(def.name || '').toLowerCase().trim();
          }
          if (def.riderType && !existing.riderType) existing.riderType = def.riderType;
          if (def.combatScope && !existing.combatScope) existing.combatScope = def.combatScope;
          if (def.notes && !existing.notes) existing.notes = def.notes;
          if (!Array.isArray(existing.effects) || existing.effects.length === 0) {
            existing.effects = JSON.parse(JSON.stringify(def.effects || []));
          }
        }
      });
    }

    function renderOffenseModifiersGrid() {
      const grid = document.getElementById('combat-modifiers-3x3-grid');
      if (!grid) return;

      ensureActiveModifiersPool();

      const flanking = !!character.tactical?.flanking;
      const charge = !!character.tactical?.charge;
      const hg = !!character.tactical?.higherGround;
      const sheetTacCombat = (typeof CharStore !== 'undefined' && typeof CharStore.getSheet === 'function'
        ? CharStore.getSheet()?.combat?.tactical?.combat
        : null) || null;
      const heedlessAvailable = Boolean(sheetTacCombat && sheetTacCombat.heedlessChargeAvailable);
      const heedlessEligible = Boolean(sheetTacCombat && sheetTacCombat.heedlessChargeEligible);
      const heedlessActive = Boolean(sheetTacCombat && sheetTacCombat.heedlessChargeActive);
      const heedlessStored = Boolean(character.tactical?.heedlessCharge);
      const heedlessMinPa = Number(sheetTacCombat?.heedlessChargeMinPa || 5);
      const twfMod = (character.tacticalRiders || []).find(m => m && m.name && (m.name.includes('TWF') || m.name.includes('Two-Weapon')));
      const isTWF = twfMod?.active ?? false;

      // Row 1: Fixed 3 items: 1. Flanking, 2. Charge, 3. Higher Ground (Glow Card Toggle)
      const fixedCardsHtml = [
        `
        <div data-action="combat:melee-fixed-toggle" data-mod-key="flanking"
             data-combat-tooltip="flanking" data-tooltip-cat="melee"
             class="relative ${flanking ? 'border-2 border-sky-400 bg-sky-950 text-white shadow-[0_0_12px_rgba(56,189,248,0.35)] ring-1 ring-sky-400/30' : 'border border-slate-800 bg-slate-900 text-slate-300 hover:border-sky-500/60'} rounded-lg p-1.5 transition flex flex-col justify-between text-center select-none min-h-[64px] group cursor-pointer">
          <div class="flex items-center justify-center px-0.5 text-[10px] leading-none shrink-0 w-full">
            <span class="text-[10px] font-mono ${flanking ? 'text-sky-300 font-bold' : 'text-slate-500'} truncate max-w-[75px]">Positional</span>
          </div>
          <div class="flex-1 flex flex-col justify-center items-center px-0.5 my-auto">
            <div class="text-[10px] ${flanking ? 'font-black text-white' : 'font-bold text-sky-400'} leading-tight truncate w-full">Flanking</div>
            <div class="text-[10px] ${flanking ? 'text-sky-200 font-bold' : 'text-slate-400'} font-mono mt-1">+2 Melee</div>
          </div>
        </div>
        `,
        `
        <div data-action="combat:melee-fixed-toggle" data-mod-key="charge"
             data-combat-tooltip="charge" data-tooltip-cat="melee"
             class="relative ${charge ? 'border-2 border-rose-400 bg-rose-950 text-white shadow-[0_0_12px_rgba(251,113,133,0.35)] ring-1 ring-rose-400/30' : 'border border-slate-800 bg-slate-900 text-slate-300 hover:border-rose-500/60'} rounded-lg p-1.5 transition flex flex-col justify-between text-center select-none min-h-[64px] group cursor-pointer">
          <div class="flex items-center justify-center px-0.5 text-[10px] leading-none shrink-0 w-full">
            <span class="text-[10px] font-mono ${charge ? 'text-rose-300 font-bold' : 'text-slate-500'} truncate max-w-[75px]">Action</span>
          </div>
          <div class="flex-1 flex flex-col justify-center items-center px-0.5 my-auto">
            <div class="text-[10px] ${charge ? 'font-black text-white' : 'font-bold text-rose-400'} leading-tight truncate w-full">Charge</div>
            <div class="text-[10px] ${charge ? 'text-rose-200 font-bold' : 'text-slate-400'} font-mono mt-1">+2 Atk / -2 AC</div>
          </div>
        </div>
        `,
        `
        <div data-action="combat:melee-fixed-toggle" data-mod-key="higherGround"
             data-combat-tooltip="higherGround" data-tooltip-cat="melee"
             class="relative ${hg ? 'border-2 border-amber-400 bg-amber-950 text-white shadow-[0_0_12px_rgba(251,191,36,0.35)] ring-1 ring-amber-400/30' : 'border border-slate-800 bg-slate-900 text-slate-300 hover:border-amber-500/60'} rounded-lg p-1.5 transition flex flex-col justify-between text-center select-none min-h-[64px] group cursor-pointer">
          <div class="flex items-center justify-center px-0.5 text-[10px] leading-none shrink-0 w-full">
            <span class="text-[10px] font-mono ${hg ? 'text-amber-300 font-bold' : 'text-slate-500'} truncate max-w-[75px]">Positional</span>
          </div>
          <div class="flex-1 flex flex-col justify-center items-center px-0.5 my-auto">
            <div class="text-[10px] ${hg ? 'font-black text-white' : 'font-bold text-amber-400'} leading-tight truncate w-full">Higher Gr.</div>
            <div class="text-[10px] ${hg ? 'text-amber-200 font-bold' : 'text-slate-400'} font-mono mt-1">+1 Melee</div>
          </div>
        </div>
        `
      ];
      if (heedlessAvailable) {
        const hcTip = heedlessEligible
          ? `Heedless Charge: Shift -${sheetTacCombat.paAmount} Power Attack penalty from Attack to AC`
          : `Requires Charge + Power Attack ${heedlessMinPa}+`;
        fixedCardsHtml.push(`
        <div data-action="combat:melee-fixed-toggle" data-mod-key="heedlessCharge"
             title="${UI.escapeAttr(hcTip)}"
             class="relative ${heedlessActive ? 'border-2 border-purple-400 bg-purple-950 text-white ring-1 ring-purple-400/30' : (heedlessStored ? 'border border-purple-700/70 bg-slate-900/90 text-purple-200 opacity-75' : 'border border-slate-800 bg-slate-900 text-slate-300 hover:border-purple-500/60')} rounded-lg p-1.5 transition flex flex-col justify-between text-center select-none min-h-[64px] group ${heedlessEligible ? 'cursor-pointer' : 'opacity-60 cursor-pointer'}">
          <div class="flex items-center justify-center px-0.5 text-[10px] leading-none shrink-0 w-full">
            <span class="text-[10px] font-mono ${heedlessActive ? 'text-purple-300 font-bold' : 'text-slate-500'} truncate max-w-[75px]">Tactical</span>
          </div>
          <div class="flex-1 flex flex-col justify-center items-center px-0.5 my-auto">
            <div class="text-[10px] ${heedlessActive ? 'font-black text-white' : 'font-bold text-purple-300'} leading-tight truncate w-full">Heedless Chg.</div>
            <div class="text-[10px] ${heedlessActive ? 'text-purple-200 font-bold' : 'text-slate-400'} font-mono mt-1">${heedlessActive ? `-${sheetTacCombat.paAmount} AC` : `PA ${heedlessMinPa}+ -> AC`}</div>
          </div>
        </div>
        `);
      }

      // Rows 2+ : Dynamic modifiers (strictly melee & both modifiers, excluding TWF which is managed by weapon sets)
      const isExpanded = !!window.combatModifiersGridExpanded;
      const dynamicMods = getMeleeDynamicModifiers();
      // In 3x3 layout when collapsed: 3 top (Flanking, Charge, Higher Ground) + 6 dynamic = 9 cards total!
      const visibleCount = isExpanded ? dynamicMods.length : Math.min(6, dynamicMods.length);
      const visibleMods = dynamicMods.slice(0, visibleCount);

      // Sync Melee Reorder Toggle UI
      const meleeBtn = document.getElementById('btn-melee-reorder-toggle');
      const meleeBtnText = document.getElementById('melee-reorder-btn-text');
      if (meleeBtnText) meleeBtnText.textContent = window.meleeReorderModeActive ? 'Done ✓' : 'Reorder';
      if (meleeBtn) {
        if (window.meleeReorderModeActive) {
          meleeBtn.className = 'text-[10px] text-emerald-300 bg-emerald-950/70 hover:bg-emerald-900 font-bold flex items-center gap-1 cursor-pointer px-2 py-0.5 rounded border border-emerald-600 transition';
        } else {
          meleeBtn.className = 'text-[10px] text-amber-400 hover:text-amber-200 font-bold flex items-center gap-1 cursor-pointer bg-slate-900 hover:bg-slate-800 px-2 py-0.5 rounded border border-slate-800 transition';
        }
      }

      const dynamicCardsHtml = visibleMods.map((mod, idx) => {
        if (!mod || !mod.name) return '';
        const rollBlk = getRiderRollBlock(mod);
        const atkBonus = getRiderStatBonus(mod, 'attack');
        const dmgBonus = getRiderStatBonus(mod, 'damage');
        let bonusStr = rollBlk.dice ? rollBlk.dice : (dmgBonus ? `+${dmgBonus} Dmg` : (atkBonus ? `+${atkBonus} Atk` : 'Active'));
        let cardBorderActive = 'border border-rose-500 bg-rose-950/60 text-white shadow-md shadow-rose-950/50 ring-1 ring-rose-500/40';
        let bonusColor = 'text-amber-300';

        if (mod.name.includes('Flurry')) {
          bonusStr = '+1 Attack';
          bonusColor = 'text-rose-300';
        }
        if (mod.modeEntryId) {
          bonusStr = UI.escapeHtml(String(mod.notes || 'Toggle').split(';')[0].trim() || 'Toggle');
        }

        const actualIdx = (character.tacticalRiders || []).indexOf(mod);

        const reorderControls = window.meleeReorderModeActive ? `
          <div class="flex items-center justify-between px-0.5 text-[10px] text-slate-500 leading-none shrink-0 w-full">
            <button type="button" data-action="combat:melee-mod-move" data-idx="${idx}" data-delta="-1" class="hover:text-amber-400 p-0.5 disabled:opacity-20 cursor-pointer" ${idx <= 0 ? 'disabled' : ''} title="Move Left">◀</button>
            <span class="text-[10px] text-slate-400 font-mono truncate max-w-[45px]">${UI.escapeHtml(mod.source || '')}</span>
            <button type="button" data-action="combat:melee-mod-move" data-idx="${idx}" data-delta="1" class="hover:text-amber-400 p-0.5 disabled:opacity-20 cursor-pointer" ${idx >= dynamicMods.length - 1 ? 'disabled' : ''} title="Move Right">▶</button>
          </div>
        ` : `
          <div class="flex items-center justify-center px-0.5 text-[10px] leading-none shrink-0 w-full">
            <span class="text-[10px] font-mono ${mod.active ? 'text-rose-400 font-bold' : 'text-slate-500'} truncate max-w-[75px]">${UI.escapeHtml(mod.source || '')}</span>
          </div>
        `;

        const safeTooltipName = (mod.name || '').replace(/"/g, '&quot;');
        return `
        <div data-action="combat:melee-mod-toggle" data-idx="${actualIdx}"
             data-combat-tooltip="${safeTooltipName}" data-tooltip-cat="melee"
             class="relative ${mod.active ? cardBorderActive : 'border border-slate-800 bg-slate-900 text-slate-300 hover:border-rose-500/60'} rounded-lg p-1.5 transition flex flex-col justify-between text-center select-none min-h-[64px] group cursor-pointer">
          <!-- Reorder Mini Controls -->
          ${reorderControls}

          <div class="flex-1 flex flex-col justify-center items-center px-0.5 my-auto">
            <div class="text-[10px] font-bold ${mod.active ? 'text-white font-extrabold' : 'text-slate-200'} leading-tight truncate w-full">${UI.escapeHtml(mod.name)}</div>
            <div class="text-[10px] ${mod.active ? 'text-amber-300 font-bold' : bonusColor} font-mono mt-1${mod.modeEntryId ? ' truncate w-full' : ''}"${mod.modeEntryId ? ` title="${UI.escapeAttr(mod.notes || '')}"` : ''}>${bonusStr}</div>
          </div>
        </div>
        `;
      });

      grid.innerHTML = fixedCardsHtml.join('') + dynamicCardsHtml.join('');

      // Show/hide expand button if dynamic mods > 6
      const expandBar = document.getElementById('combat-modifiers-expand-bar');
      const expandBtn = document.getElementById('btn-toggle-expand-mods');
      if (expandBar && expandBtn) {
        if (dynamicMods.length > 6) {
          expandBar.classList.remove('hidden');
          expandBtn.innerHTML = isExpanded 
            ? '<span>▴ Show Less (Collapse 3x3)</span>' 
            : `<span>▾ Show More (+${dynamicMods.length - 6} Modifiers)</span>`;
        } else {
          expandBar.classList.add('hidden');
        }
      }
    }

    function renderActiveModifiers() {
      if (typeof renderOffenseModifiersGrid === 'function') {
        renderOffenseModifiersGrid();
      }
    }

    function toggleExpandModifiersGrid() {
      window.combatModifiersGridExpanded = !window.combatModifiersGridExpanded;
      renderOffenseModifiersGrid();
    }

    // --- TACTICAL DEFENSE GRID ENGINE ---
    function renderDefenseModifiersGrid() {
      const grid = document.getElementById('combat-modifiers-defense-3x3-grid');
      if (!grid) return;

      if (!character.tactical) character.tactical = {};

      const fd = Boolean(character.tactical.fightingDefensively);
      const td = Boolean(character.tactical.totalDefense);
      const sb = Boolean(character.tactical.shieldBlockActive);

      const tumbleSkill = (character.skills || []).find(s => s && s.name && s.name.toLowerCase() === 'tumble');
      const tumbleRanks = tumbleSkill ? (Number(tumbleSkill.ranks) || 0) : 0;
      const fdDodge = tumbleRanks >= 5 ? 3 : 2;
      const tdDodge = tumbleRanks >= 5 ? 6 : 4;

      const activeClass = 'relative border-2 border-indigo-400 bg-indigo-950 text-white shadow-[0_0_12px_rgba(129,140,248,0.35)] ring-1 ring-indigo-400/30 rounded-lg p-1.5 transition flex flex-col justify-between text-center select-none min-h-[64px] group cursor-pointer';
      const inactiveClass = 'relative border border-slate-800 bg-slate-900 text-slate-300 hover:border-indigo-500/60 rounded-lg p-1.5 transition flex flex-col justify-between text-center select-none min-h-[64px] group cursor-pointer';

      const cards = [
        {
          id: 'fightingDefensively',
          name: 'Fighting Def.',
          source: 'Action',
          bonusStr: `+${fdDodge} AC / -4 Atk`,
          active: fd,
          onclick: 'onToggleFightingDefensively()'
        },
        {
          id: 'totalDefense',
          name: 'Total Defense',
          source: 'Standard',
          bonusStr: `+${tdDodge} AC • Passive`,
          active: td,
          onclick: 'onToggleTotalDefense()'
        },
        {
          id: 'shieldBlock',
          name: 'Shield Block',
          source: 'Counter',
          bonusStr: `Ally +${RuleEngine.getShieldBlockAllyBonus(character).total} AC`,
          active: sb,
          onclick: 'triggerShieldBlockReaction()'
        }
      ];

      grid.innerHTML = cards.map(c => `
        <div data-action="combat:defense-mod-toggle" data-mod-id="${c.id}"
             data-combat-tooltip="${c.id}" data-tooltip-cat="defense"
             class="${c.active ? activeClass : inactiveClass}">
          <div class="flex items-center justify-center px-0.5 text-[10px] leading-none shrink-0 w-full">
            <span class="text-[10px] font-mono ${c.active ? 'text-indigo-300 font-bold' : 'text-slate-500'} truncate max-w-[75px]">${UI.escapeHtml(c.source)}</span>
          </div>

          <div class="flex-1 flex flex-col justify-center items-center px-0.5 my-auto">
            <div class="text-[10px] ${c.active ? 'font-black text-white' : 'font-bold text-slate-200'} leading-tight truncate w-full">${UI.escapeHtml(c.name)}</div>
            <div class="text-[10px] ${c.active ? 'text-indigo-200 font-bold' : 'text-indigo-400'} font-mono mt-1">${c.bonusStr}</div>
          </div>
        </div>
      `).join('');

      // Hide pin badge and expand bar since pins are disabled for this grid per user instruction
      const badgeEl = document.getElementById('defense-pins-badge');
      if (badgeEl) badgeEl.classList.add('hidden');
      const expandBar = document.getElementById('combat-defense-expand-bar');
      if (expandBar) expandBar.classList.add('hidden');
    }

    function toggleExpandDefenseGrid() {
      window.combatDefenseGridExpanded = !window.combatDefenseGridExpanded;
      renderDefenseModifiersGrid();
    }

    // --- RANGED WEAPONS & AMMUNITION REPERTOIRE ENGINE ---
    function getRequiredAmmunitionType(weaponName) {
      if (!weaponName) return 'none';
      if (typeof isThrownWeapon === 'function' && isThrownWeapon(weaponName)) {
        return 'thrown';
      }
      const w = weaponName.toLowerCase();
      if (w.includes('longbow') || w.includes('shortbow') || w.includes('bow') || w.includes('composite')) {
        return 'arrow';
      }
      if (w.includes('crossbow')) {
        return 'bolt';
      }
      if (w.includes('sling')) {
        return 'bullet';
      }
      if (w.includes('blowgun')) {
        return 'needle';
      }
      return 'none';
    }

    function findAvailableRangedWeapons(char) {
      if (!char) return [];
      const list = [];
      const seen = new Set();

      function getRangedWeaponDefaultDice(item, low) {
        if (item && (item.weapon?.damageDice || item.dice)) return item.weapon?.damageDice || item.dice;
        const dbEntry = typeof findMasterItem === 'function' ? findMasterItem(item?.name || low) : null;
        if (dbEntry && dbEntry.weapon?.damageDice) return dbEntry.weapon.damageDice;
        if (dbEntry && dbEntry.dice) return dbEntry.dice;
        if (low.includes('heavy crossbow')) return '1d10';
        if (low.includes('shortbow')) return '1d6';
        if (low.includes('sling') || low.includes('dagger')) return '1d4';
        return '1d8';
      }

      function getRangedWeaponDefaultCrit(item, low) {
        if (item && item.crit) return item.crit;
        if (item && (item.critRange || item.critMin)) return `${item.critRange || item.critMin}-20 / x${item.critMult || 2}`;
        const dbEntry = typeof findMasterItem === 'function' ? findMasterItem(item?.name || low) : null;
        if (dbEntry && dbEntry.crit) return dbEntry.crit;
        if (dbEntry && (dbEntry.critRange || dbEntry.critMin)) return `${dbEntry.critRange || dbEntry.critMin}-20 / x${dbEntry.critMult || 2}`;
        if (low.includes('crossbow') || low.includes('dagger')) return '19-20 / x2';
        if (low.includes('sling')) return '20 / x2';
        return '20 / x3';
      }

      function getRangedWeaponDefaultRange(item, low) {
        if (item && item.rangeIncrement && item.rangeIncrement > 0) return `${item.rangeIncrement} ft`;
        if (item && item.range) return item.range;
        const dbEntry = typeof findMasterItem === 'function' ? findMasterItem(item?.name || low) : null;
        if (dbEntry && dbEntry.rangeIncrement) return `${dbEntry.rangeIncrement} ft`;
        if (dbEntry && dbEntry.range) return dbEntry.range;
        if (low.includes('heavy crossbow')) return '120 ft';
        if (low.includes('composite longbow')) return '110 ft';
        if (low.includes('longbow')) return '100 ft';
        if (low.includes('light crossbow')) return '80 ft';
        if (low.includes('shortbow')) return '60 ft';
        if (low.includes('sling')) return '50 ft';
        return '10 ft';
      }

      function checkAndAdd(item, source) {
        if (!item) return;
        const name = typeof item === 'string' ? item : (item.name || '');
        if (!name || name === '-' || name === 'None' || seen.has(name)) return;

        if (typeof isAmmunitionItem === 'function' && isAmmunitionItem(item)) return;
        const isRanged = typeof isRangedOrThrownWeapon === 'function' ? isRangedOrThrownWeapon(item) : true;

        if (isRanged) {
          const low = name.toLowerCase();
          seen.add(name);
          list.push({
            name: name,
            source: source,
            dice: getRangedWeaponDefaultDice(item, low),
            crit: getRangedWeaponDefaultCrit(item, low),
            range: getRangedWeaponDefaultRange(item, low),
            dmgType: low.includes('sling') ? 'Bludgeoning' : 'Piercing',
            ammoType: getRequiredAmmunitionType(name)
          });
        }
      }

      // 1. Check weapon sets
      const s1 = char.tactical?.weaponSets?.set1?.mainWeapon;
      const s2 = char.tactical?.weaponSets?.set2?.mainWeapon;
      checkAndAdd(s1, 'Equipped (Main Hand)');
      checkAndAdd(s2, 'Equipped (Off-Hand)');

      // 2. Check gearPool and inventory
      (char.gearPool || []).forEach(it => checkAndAdd(it, 'Inventory'));
      (char.inventory || []).forEach(it => checkAndAdd(it, 'Inventory'));
      (char.weapons || []).forEach(it => checkAndAdd(it, 'Weapon List'));

      // 3. Fallback removed per Rule #5 (only owned ranged weapons listed)
      return list;
    }

    function getActiveCombatRangedWeapon(char) {
      if (!char) return null;
      if (!char.tactical) char.tactical = {};
      const allRanged = findAvailableRangedWeapons(char);

      // 1. First priority: Check weapon sets Set 1 (Main Hand)
      const s1Wep = char.tactical?.weaponSets?.set1?.mainWeapon;
      if (s1Wep && s1Wep !== 'None' && s1Wep !== '-') {
        const foundInRanged = allRanged.find(w => w.name.toLowerCase().trim() === s1Wep.toLowerCase().trim());
        if (foundInRanged) {
          char.tactical.selectedRangedWeapon = foundInRanged.name;
          return foundInRanged;
        }
        if (isRangedOrThrownWeapon(s1Wep)) {
          const anyWep = findWeaponEverywhere(s1Wep);
          const low = s1Wep.toLowerCase();
          const constructed = {
            name: s1Wep,
            source: 'Equipped (Main Hand)',
            dice: anyWep?.dice || getRangedWeaponDefaultDice(anyWep, low),
            crit: anyWep?.critMin ? `${anyWep.critMin}-20/x${anyWep.critMult || 2}` : getRangedWeaponDefaultCrit(anyWep, low),
            range: anyWep?.range || getRangedWeaponDefaultRange(anyWep, low),
            dmgType: low.includes('sling') ? 'Bludgeoning' : 'Piercing',
            ammoType: getRequiredAmmunitionType(s1Wep)
          };
          char.tactical.selectedRangedWeapon = s1Wep;
          return constructed;
        }
      }

      let chosenName = char.tactical.selectedRangedWeapon;
      let matched = allRanged.find(w => w.name === chosenName);

      if (!matched) {
        matched = allRanged[0] || { name: 'Composite Longbow', source: 'SRD Standard', dice: '1d8', crit: '20 / x3', range: '100 ft', dmgType: 'Piercing', ammoType: 'arrow' };
        char.tactical.selectedRangedWeapon = matched.name;
      }
      return matched;
    }

    // --- AMMUNITION STOCK & INVENTORY SYNC ENGINE ---
    function ensureAmmunitionInventory() {
      if (!character) return;
      if (!Array.isArray(character.gearPool)) character.gearPool = [];
    }

    function getAmmunitionItemByName(chosenName) {
      if (!character || !chosenName) return null;
      ensureAmmunitionInventory();
      const allGear = [...(character.gearPool || []), ...(character.inventory || [])];
      const low = chosenName.toLowerCase().trim();

      // 1. Direct match
      let item = allGear.find(g => g && g.name && g.name.toLowerCase().trim() === low);
      if (item) return item;

      // 2. AmmoVal match (e.g. 'masterwork', 'plus1', etc.)
      item = allGear.find(g => g && g.ammoVal && g.ammoVal.toLowerCase() === low);
      if (item) return item;

      // 3. Substring match
      if (low.includes('masterwork')) return allGear.find(g => (g.name || '').toLowerCase().includes('masterwork'));
      if (low.includes('+2')) return allGear.find(g => (g.name || '').includes('+2'));
      if (low.includes('+1')) return allGear.find(g => (g.name || '').includes('+1'));
      if (low.includes('fire')) return allGear.find(g => (g.name || '').toLowerCase().includes('fire'));
      if (low.includes('silver')) return allGear.find(g => (g.name || '').toLowerCase().includes('silver'));
      if (low.includes('acid')) return allGear.find(g => (g.name || '').toLowerCase().includes('acid'));

      const activeWep = getActiveCombatRangedWeapon(character);
      const at = activeWep ? activeWep.ammoType : 'arrow';
      if (at === 'arrow') return allGear.find(g => (g.name || '').toLowerCase().includes('arrow'));
      if (at === 'bolt') return allGear.find(g => (g.name || '').toLowerCase().includes('bolt'));
      if (at === 'bullet') return allGear.find(g => (g.name || '').toLowerCase().includes('bullet') || (g.name || '').toLowerCase().includes('sling'));

      return allGear[0] || null;
    }

    function consumeEquippedAmmunition(count = 1) {
      if (window._combatOffenseMode !== 'ranged') return true;
      const calmSel = document.getElementById('calm-ranged-ammo-select');
      const arrowSel = document.getElementById('combat-ranged-arrow-select');
      const chosenName = (calmSel && calmSel.value) || (arrowSel && arrowSel.value) || character.tactical?.selectedArrow || 'Standard Arrow';
      const item = getAmmunitionItemByName(chosenName);

      if (!item) {
        if (typeof showToast === 'function') {
          showToast('Selected ammunition not found in inventory!', 'warning');
        }
        return false;
      }

      const currentQty = Number(item.qty !== undefined ? item.qty : (item.count !== undefined ? item.count : 0));
      if (currentQty <= 0) {
        if (typeof showToast === 'function') {
          showToast(`Selected ammunition ("${item.name}") is depleted! Select another ammunition or restock in inventory.`, 'warning');
        }
        return false;
      }

      const toConsume = Math.min(currentQty, count);
      const remaining = currentQty - toConsume;
      item.qty = remaining;
      item.count = remaining;
      const storeDoc = (typeof CharStore !== 'undefined' && typeof CharStore.getDoc === 'function') ? CharStore.getDoc() : null;
      if (storeDoc && storeDoc !== character) {
        const poolMatch = [...(storeDoc.gearPool || []), ...(storeDoc.inventory || [])].find(g => g && ((item.id !== undefined && g.id === item.id) || (g.name && item.name && g.name.toLowerCase() === item.name.toLowerCase())));
        if (poolMatch) {
          poolMatch.qty = remaining;
          poolMatch.count = remaining;
        }
      }

      saveStateToStorage(false);
      populateRangedWeaponAndAmmoUI();
      updateRangedArrowDescription();
      if (typeof renderGearPoolTable === 'function') renderGearPoolTable();
      if (window.Sheet && window.Sheet.bus && typeof window.Sheet.bus.emit === 'function') {
        window.Sheet.bus.emit(['combat', 'inventory'], { source: 'combat:ammo-consume' });
      }

      if (remaining === 0) {
        if (typeof showToast === 'function') {
          showToast(`"${item.name}" depleted! (0 remaining)`, 'warning');
        }
      } else {
        if (typeof showToast === 'function') {
          showToast(`🏹 Expended ${toConsume}x "${item.name}". Remaining: ${remaining}`, 'info');
        }
      }

      return true;
    }

    function populateRangedWeaponAndAmmoUI() {
      if (!character) return;
      if (!character.tactical) character.tactical = {};
      ensureAmmunitionInventory();

      const ammoSelect = document.getElementById('combat-ranged-arrow-select');
      const ammoIcon = document.getElementById('combat-ammo-icon');
      const ammoTitle = document.getElementById('combat-ammo-title');

      const activeWep = getActiveCombatRangedWeapon(character);

      // Determine Ammunition Type
      const ammoType = activeWep.ammoType || 'arrow';
      if (ammoIcon) {
        ammoIcon.textContent = ammoType === 'bullet' ? '🪨' : (ammoType === 'thrown' ? '🗡️' : '🏹');
      }
      if (ammoTitle) {
        if (ammoType === 'arrow') ammoTitle.textContent = 'Arrows & Ammunition (Bow)';
        else if (ammoType === 'bolt') ammoTitle.textContent = 'Crossbow Bolts';
        else if (ammoType === 'bullet') ammoTitle.textContent = 'Sling Bullets / Stones';
        else if (ammoType === 'thrown') ammoTitle.textContent = 'Thrown Weapons';
        else ammoTitle.textContent = 'Ammunition';
      }

      // Collect matching ammunitions directly from character.gearPool and character.inventory
      const allGear = [...(character.gearPool || []), ...(character.inventory || [])];
      const seenNames = new Set();
      const matchingAmmo = [];

      allGear.forEach(item => {
        if (!item || !item.name) return;
        const low = item.name.toLowerCase().trim();
        if (seenNames.has(low)) return;

        let matches = false;
        if (ammoType === 'thrown') {
          matches = (typeof isThrownWeapon === 'function' && isThrownWeapon(item)) || low.includes('thrown') || (item.tags && item.tags.includes('thrown'));
        } else if (ammoType === 'arrow') {
          const isBolt = low.includes('bolt') || item.weaponType === 'Crossbow';
          const isBullet = low.includes('bullet') || item.weaponType === 'Sling';
          matches = !isBolt && !isBullet && (low.includes('arrow') || item.weaponType === 'Bow');
        } else if (ammoType === 'bolt') {
          const isArrow = low.includes('arrow') || item.weaponType === 'Bow';
          const isBullet = low.includes('bullet') || item.weaponType === 'Sling';
          matches = !isArrow && !isBullet && (low.includes('bolt') || item.weaponType === 'Crossbow');
        } else if (ammoType === 'bullet') {
          const isArrow = low.includes('arrow') || item.weaponType === 'Bow';
          const isBolt = low.includes('bolt') || item.weaponType === 'Crossbow';
          matches = !isArrow && !isBolt && (low.includes('bullet') || low.includes('sling') || low.includes('stone') || item.weaponType === 'Sling');
        }

        // Exclude weapons from ammo list unless it is a thrown weapon for thrown mode
        if (item.category === 'Weapon' && ammoType !== 'thrown') {
          matches = false;
        }

        if (matches) {
          seenNames.add(low);
          matchingAmmo.push(item);
        }
      });

      if (ammoSelect) {
        let curSel = character.tactical.selectedArrow;
        if (!curSel || !matchingAmmo.some(a => a.name === curSel || a.ammoVal === curSel)) {
          curSel = matchingAmmo[0]?.name || 'Standard Arrow';
          character.tactical.selectedArrow = curSel;
        }

        ammoSelect.innerHTML = matchingAmmo.map(item => {
          const qty = Number(item.qty !== undefined ? item.qty : (item.count !== undefined ? item.count : 0));
          const isSelected = (curSel === item.name || curSel === item.ammoVal || curSel === `inv_${item.name}`);
          const isDepleted = qty <= 0;
          const icon = isDepleted ? '⚠️' : '🏹';
          return `<option value="${UI.escapeAttr(item.name)}" ${isSelected ? 'selected' : ''} ${isDepleted ? 'class="text-rose-400 font-bold"' : ''}>${icon} ${UI.escapeHtml(item.name)}</option>`;
        }).join('');
      }

      updateRangedArrowDescription();
    }

    function updateRangedArrowDescription() {
      const arrowSel = document.getElementById('combat-ranged-arrow-select');
      const qtyBadge = document.getElementById('combat-ammo-qty-badge');
      if (!arrowSel) return;
      const chosenName = arrowSel.value || character.tactical?.selectedArrow || 'Standard Arrow';
      const item = getAmmunitionItemByName(chosenName);
      const qty = item ? Number(item.qty !== undefined ? item.qty : (item.count !== undefined ? item.count : 0)) : 0;

      if (qtyBadge) {
        if (qty <= 0) {
          qtyBadge.className = 'shrink-0 font-mono font-bold text-xs px-2.5 py-1 rounded bg-rose-950/60 border border-rose-500/60 text-rose-300 whitespace-nowrap shadow-sm';
          qtyBadge.textContent = '0 Left';
          qtyBadge.title = 'Ammunition depleted!';
        } else {
          qtyBadge.className = 'shrink-0 font-mono font-bold text-xs px-2.5 py-1 rounded bg-slate-950 border border-amber-500/40 text-emerald-400 whitespace-nowrap shadow-sm';
          qtyBadge.textContent = `${qty} Left`;
          qtyBadge.title = `Remaining: ${qty}`;
        }
      }
    }

    function onRangedArrowChange() {
      const arrowSel = document.getElementById('combat-ranged-arrow-select');
      if (!arrowSel) return;
      if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
        if (!CharStore.getDoc() && typeof character !== 'undefined') CharStore._syncExternalCharacterRef(character);
        CharStore.dispatch({
          type: 'combat/setAmmoSelection',
          payload: { selectedArrow: arrowSel.value },
          label: 'Select Ammunition',
          meta: { label: 'Select Ammunition', cloudSync: false }
        });
        if (typeof CharStore.getDoc === 'function') {
          const latest = CharStore.getDoc();
          if (latest) character = latest;
        }
      } else {
        if (!character.tactical) character.tactical = {};
        character.tactical.selectedArrow = arrowSel.value;
        saveStateToStorage(false);
      }
      if (!_isCalmCombatOwned()) {
        updateRangedArrowDescription();
        recalculateOffense();
      } else if (typeof CharStore === 'undefined') {
        if (window.Sheet && window.Sheet.bus && typeof window.Sheet.bus.emit === 'function') {
          window.Sheet.bus.emit(['combat'], { source: 'combat:ammo' });
        }
      }
    }

    function selectCombatAmmoPin(ammoName, explicitVal) {
      if (!character) return;
      const val = explicitVal || ammoName;
      if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
        if (!CharStore.getDoc() && typeof character !== 'undefined') CharStore._syncExternalCharacterRef(character);
        CharStore.dispatch({
          type: 'combat/setAmmoSelection',
          payload: { selectedArrow: val },
          label: `Equip Ammo: ${ammoName}`,
          meta: { label: `Equip Ammo: ${ammoName}`, cloudSync: false }
        });
        if (typeof CharStore.getDoc === 'function') {
          const latest = CharStore.getDoc();
          if (latest) character = latest;
        }
      } else {
        if (!character.tactical) character.tactical = {};
        character.tactical.selectedArrow = val;
        saveStateToStorage(false);
      }

      const arrowSel = document.getElementById('combat-ranged-arrow-select');
      if (arrowSel) {
        if (Array.from(arrowSel.options).some(o => o.value === val)) {
          arrowSel.value = val;
        }
      }

      if (!_isCalmCombatOwned()) {
        updateRangedArrowDescription();
        recalculateOffense();
      }

      showDiceTopToast({
        icon: '🏹',
        title: 'Ammunition Equipped: ' + ammoName,
        breakdown: 'Active ammunition updated for ranged attacks.',
        total: 'Equipped'
      });
    }

    function getAmmoValFromName(name) {
      if (!name) return 'standard';
      const low = name.toLowerCase();
      if (low.includes('masterwork')) return 'masterwork';
      if (low.includes('+2')) return 'plus2';
      if (low.includes('+1')) return 'plus1';
      if (low.includes('fire')) return 'fire';
      if (low.includes('acid')) return 'acid';
      if (low.includes('shock')) return 'shock';
      if (low.includes('silver')) return 'silver';
      if (low.includes('cold iron')) return 'cold_iron';
      if (low.includes('adamantine')) return 'adamantine';
      if (low.includes('blunt')) return 'blunt';
      if (low.includes('stone')) return 'stone';
      return name;
    }

    // --- RANGED COMBAT & TACTICAL MODIFIERS ENGINE (AREA 2) ---
    function renderRangedModifiersGrid() {
      const grid = document.getElementById('combat-modifiers-ranged-3x3-grid');
      if (!grid) return;

      if (!character.tactical) character.tactical = {};
      const t = character.tactical;

      const hasPBS = characterHasFeat(character, 'Point Blank');
      const hasRapid = characterHasFeat(character, 'Rapid Shot');
      const hasMany = characterHasFeat(character, 'Manyshot');
      const hasPrecise = characterHasFeat(character, 'Precise Shot');
      const hasFar = characterHasFeat(character, 'Far Shot');
      const hasTrueStrike = characterHasSpell(character, 'True Strike');
      const hasBootsHaste = characterHasItem(character, 'Boots of Speed') || characterHasBuff(character, 'Haste');
      const hasWitchlight = characterHasItem(character, 'Witchlight');
      const hasSneak = characterHasSneakAttack(character);
      const hasEnhanceArrow = (character.specialAbilities || []).some(a => {
        const name = typeof a === 'string' ? a : (a.name || '');
        return name.toLowerCase().includes('enhance arrow');
      });

      const tinM = !!t.targetInMelee;
      const cvr = !!t.coverPenalty;

      // Base Situational Cards: Rules every ranged combatant can use (Glow Card Toggle)
      const baseCardsHtml = [
        `
        <div data-action="combat:ranged-mod-toggle" data-mod-key="targetInMelee" class="relative ${tinM ? 'border border-rose-500 bg-rose-950/60 text-white shadow-md shadow-rose-950/50 ring-1 ring-rose-500/40' : 'border border-slate-800 bg-slate-900 text-slate-400 hover:border-rose-500/60'} rounded-lg p-2 cursor-pointer transition flex flex-col justify-center items-center text-center select-none min-h-[64px]">
          <div class="text-[11px] font-bold ${tinM ? 'text-white font-black' : 'text-rose-400'} leading-tight">Firing into Melee</div>
          <div class="text-[10px] ${tinM ? 'text-rose-200 font-bold' : 'text-slate-400'} mt-1">${hasPrecise ? '⚡ No Penalty (Precise)' : '-4 Atk (Melee)'}</div>
        </div>
        `,
        `
        <div data-action="combat:ranged-mod-toggle" data-mod-key="coverPenalty" class="relative ${cvr ? 'border border-slate-400 bg-slate-800/80 text-white shadow-md shadow-slate-900/50 ring-1 ring-slate-400/40' : 'border border-slate-800 bg-slate-900 text-slate-400 hover:border-slate-500/60'} rounded-lg p-2 cursor-pointer transition flex flex-col justify-center items-center text-center select-none min-h-[64px]">
          <div class="text-[11px] font-bold ${cvr ? 'text-white font-black' : 'text-slate-300'} leading-tight">Target in Cover</div>
          <div class="text-[10px] ${cvr ? 'text-slate-100 font-bold' : 'text-slate-400'} mt-1">-4 Atk (Cover)</div>
        </div>
        `
      ];

      // Sync Ranged Reorder Toggle UI
      const rangedBtn = document.getElementById('btn-ranged-reorder-toggle');
      const rangedBtnText = document.getElementById('ranged-reorder-btn-text');
      if (rangedBtnText) rangedBtnText.textContent = window.rangedReorderModeActive ? 'Done ✓' : 'Reorder';
      if (rangedBtn) {
        if (window.rangedReorderModeActive) {
          rangedBtn.className = 'text-[10px] text-emerald-300 bg-emerald-950/70 hover:bg-emerald-900 font-bold flex items-center gap-1 cursor-pointer px-2 py-0.5 rounded border border-emerald-600 transition';
        } else {
          rangedBtn.className = 'text-[10px] text-amber-400 hover:text-amber-200 font-bold flex items-center gap-1 cursor-pointer bg-slate-900 hover:bg-slate-800 px-2 py-0.5 rounded border border-slate-800 transition';
        }
      }

      // Qualified Ranged Modifiers Pool: Feats, Abilities, Spells & Pinned items
      const qualifiedRangedList = getQualifiedRangedModifiersList();

      const isExpanded = !!window.combatRangedModifiersGridExpanded;
      const visibleCount = isExpanded ? qualifiedRangedList.length : Math.min(6, qualifiedRangedList.length);
      const visibleMods = qualifiedRangedList.slice(0, visibleCount);

      const dynamicCardsHtml = visibleMods.map((mod, idx) => {
        const reorderControls = window.rangedReorderModeActive ? `
          <div class="flex items-center justify-between px-0.5 text-[10px] text-slate-500 leading-none shrink-0 w-full">
            <button type="button" data-action="combat:ranged-mod-move" data-idx="${idx}" data-delta="-1" class="hover:text-amber-400 p-0.5 disabled:opacity-20 cursor-pointer" ${idx <= 0 ? 'disabled' : ''} title="Move Left">◀</button>
            <span class="text-[10px] text-slate-400 font-mono truncate max-w-[45px]">${UI.escapeHtml(mod.source)}</span>
            <button type="button" data-action="combat:ranged-mod-move" data-idx="${idx}" data-delta="1" class="hover:text-amber-400 p-0.5 disabled:opacity-20 cursor-pointer" ${idx >= qualifiedRangedList.length - 1 ? 'disabled' : ''} title="Move Right">▶</button>
          </div>
        ` : `
          <div class="flex items-center justify-center px-0.5 text-[10px] leading-none shrink-0 w-full">
            <span class="text-[10px] font-mono ${mod.active ? 'text-amber-400 font-bold' : 'text-slate-500'} truncate max-w-[75px]">${UI.escapeHtml(mod.source)}</span>
          </div>
        `;

        const activeBorder = 'border border-amber-500 bg-amber-950/60 text-white shadow-md shadow-amber-950/50 ring-1 ring-amber-500/40';
        const safeModId = String(mod.id || '').replace(/"/g, '&quot;');

        return `
        <div data-action="combat:ranged-mod-toggle" data-mod-key="${safeModId}" class="relative ${mod.active ? activeBorder : 'border border-slate-800 bg-slate-900 text-slate-300 hover:border-amber-500/60'} rounded-lg p-1.5 transition flex flex-col justify-between text-center select-none min-h-[64px] group cursor-pointer">
          ${reorderControls}

          <div class="flex-1 flex flex-col justify-center items-center px-0.5 my-auto">
            <div class="text-[10px] font-bold ${mod.active ? 'text-white font-extrabold' : 'text-slate-200'} leading-tight truncate w-full">${UI.escapeHtml(mod.name)}</div>
            <div class="text-[10px] ${mod.active ? 'text-amber-300 font-bold' : 'text-amber-400'} font-mono mt-1">${mod.bonusStr}</div>
          </div>
        </div>
        `;
      });

      grid.innerHTML = baseCardsHtml.join('') + dynamicCardsHtml.join('');

      // Show/hide expand button if dynamic mods > 6
      const expandBar = document.getElementById('combat-modifiers-ranged-expand-bar');
      const expandBtn = document.getElementById('btn-toggle-expand-ranged-mods');
      if (expandBar && expandBtn) {
        if (qualifiedRangedList.length > 6) {
          expandBar.classList.remove('hidden');
          expandBtn.innerHTML = isExpanded 
            ? '<span>▴ Show Less (Collapse 3x3)</span>' 
            : `<span>▾ Show More (+${qualifiedRangedList.length - 6} Modifiers)</span>`;
        } else {
          expandBar.classList.add('hidden');
        }
      }

      populateRangedWeaponAndAmmoUI();
    }

    function onRangedModifierToggle(modKey) {
      if (!character.tactical) character.tactical = {};
      let usedStore = false;
      if (modKey.startsWith('mode|')) {
        const [, entryId, modeId] = modKey.split('|');
        const am = RuleEngine.getActivationModes(character).find(x => x.entryId === entryId);
        const cur = am && am.activeIdx >= 0 ? am.modes[am.activeIdx].id : null;
        CharStore.dispatch({
          type: 'combat/setActiveMode',
          payload: { entryId, modeId: cur === modeId ? null : modeId },
          label: `Toggle Mode: ${modeId}`,
          meta: { label: `Toggle Mode: ${modeId}`, cloudSync: false }
        });
        patchCockpitDOM({ defense: true, offense: true, ranged: true });
        return;
      }
      if (modKey.startsWith('pin_')) {
        const pinName = modKey.replace('pin_', '');
        const allPins = getAllCombatPins();
        const pin = allPins.find(p => p.name === pinName);
        if (pin) {
          pin.active = !pin.active;
        }
      } else if (typeof CharStore !== 'undefined' && CharStore.dispatch) {
        CharStore.dispatch({
          type: 'combat/toggleTacticalMod',
          payload: { key: modKey },
          label: `Toggle Ranged Modifier: ${modKey}`,
          meta: { label: `Toggle Ranged Modifier: ${modKey}`, cloudSync: false }
        });
        usedStore = true;
      } else {
        character.tactical[modKey] = !character.tactical[modKey];
      }
      if (!_isCalmCombatOwned()) {
        renderRangedModifiersGrid();
        recalculateOffense();
        if (typeof renderWeaponSetsUI === 'function') {
          try { renderWeaponSetsUI(); } catch (e) { reportError('char_combat:onRangedModifierToggle', e); }
        }
      } else {
        if (window.Sheet && window.Sheet.bus && typeof window.Sheet.bus.emit === 'function') {
          window.Sheet.bus.emit(['combat'], { source: 'combat:rangedMod' });
        }
        if (window.Sheet && window.Sheet.play && typeof window.Sheet.play.scheduleRender === 'function') {
          window.Sheet.play.scheduleRender({ dirty: ['offense'] });
        }
      }
      if (!usedStore) saveStateToStorage(false);
    }

    function toggleExpandRangedModifiersGrid() {
      window.combatRangedModifiersGridExpanded = !window.combatRangedModifiersGridExpanded;
      renderRangedModifiersGrid();
    }

    // Surgical <1.5ms Cockpit Tactical Patch: updates ONLY AC, Attack Chain, Modifier Grids & HUD without
    // rebuilding unrelated Spell/Consumable/Companion/Pin drawers or marking other tabs dirty.
    function patchCockpitDOM(options = {}) {
      if (!character) return;
      if (window.Sheet && window.Sheet.regions && window.Sheet.regions.owns('combat')) {
        if (window.DnDUI && typeof window.DnDUI.renderConditionWarningBanner === 'function') {
          window.DnDUI.renderConditionWarningBanner(character, 'combat-condition-warning-banner');
        }
        const dirty = ['turn'];
        if (options.offense !== false || options.ranged) dirty.push('offense');
        if (options.defense !== false) dirty.push('drawers');
        if (window.Sheet.play && typeof window.Sheet.play.scheduleRender === 'function') {
          window.Sheet.play.scheduleRender({ dirty });
        }
        return;
      }
      try { if (typeof renderHUD === 'function') renderHUD({ skipRecompute: true }); } catch (e) { console.error('renderHUD error:', e); }

      const bd = character.acBreakdown || {};
      const acNormal = document.getElementById('cockpit-ac-normal');
      const acTouch = document.getElementById('cockpit-ac-touch');
      const acFlat = document.getElementById('cockpit-ac-flat');
      if (acNormal) acNormal.textContent = bd.total || 21;
      if (acTouch) acTouch.textContent = bd.touch || 16;
      if (acFlat) acFlat.textContent = bd.flat || 18;
      const incorpRowP = document.getElementById('cockpit-ac-incorporeal-row');
      const incorpValP = document.getElementById('cockpit-ac-incorporeal');
      if (incorpRowP && incorpValP) {
        incorpRowP.classList.toggle('hidden', !(Number(bd.incorporealTouchBonus) > 0));
        incorpValP.textContent = bd.incorporealTouch ?? bd.touch ?? 10;
      }

      const defSummary = document.getElementById('combat-defense-collapsed-summary');
      if (defSummary && acNormal && acTouch && acFlat) {
        defSummary.textContent = `AC: ${acNormal.textContent} | Touch: ${acTouch.textContent} | Flat: ${acFlat.textContent}`;
      }
      const physSummary = document.getElementById('combat-physical-collapsed-summary');
      if (physSummary) {
        physSummary.textContent = `${character.activeWeapon || 'No Weapon'}`;
      }

      const tacLimits = (typeof DnD35Ruleset !== 'undefined' && typeof DnD35Ruleset.getTacticalLimits === 'function')
        ? DnD35Ruleset.getTacticalLimits(character)
        : null;
      const ceValEl = document.getElementById('combat-expertise-val');
      if (ceValEl) ceValEl.textContent = character.tactical?.combatExpertise || 0;
      const paInput = document.getElementById('power-attack-val');
      if (paInput) {
        if (tacLimits) {
          paInput.max = String(tacLimits.powerAttackMax);
          paInput.disabled = tacLimits.powerAttackMax === 0;
          paInput.title = tacLimits.hasPowerAttack ? `Power Attack (0–${tacLimits.powerAttackMax})` : 'Power Attack feat required';
        }
        if (document.activeElement !== paInput) {
          paInput.value = Number(character.tactical?.powerAttack) || 0;
        }
      }

      const aooBadge = document.getElementById('aoo-bonus-badge');
      if (aooBadge && typeof RuleEngine !== 'undefined') {
        const wep = (character.weapons || []).find(w => w.name === character.activeWeapon) || character.weapons?.[0];
        if (wep) {
          const evalResult = RuleEngine.evaluateWeaponAttack(character, wep, { grip: '1-Hand' });
          const firstAtk = evalResult.iteratives?.[0] || 0;
          aooBadge.textContent = (firstAtk >= 0 ? '+' : '') + firstAtk;
        }
      }

      if (window.DnDUI && typeof window.DnDUI.renderConditionWarningBanner === 'function') {
        window.DnDUI.renderConditionWarningBanner(character, 'combat-condition-warning-banner');
      }
      if (options.defense !== false) {
        try { renderDefenseModifiersGrid(); } catch (e) { console.error('renderDefenseModifiersGrid error:', e); }
      }
      if (options.offense !== false) {
        try { renderOffenseModifiersGrid(); } catch (e) { console.error('renderOffenseModifiersGrid error:', e); }
        try { recalculateOffense(); } catch (e) { console.error('recalculateOffense error:', e); }
      }
      if (options.ranged) {
        try { renderRangedModifiersGrid(); } catch (e) { console.error('renderRangedModifiersGrid error:', e); }
      }
      if (window.Sheet && window.Sheet.play && typeof window.Sheet.play.scheduleRender === 'function') {
        window.Sheet.play.scheduleRender();
      }
    }
    window.patchCockpitDOM = patchCockpitDOM;

    function toggleFixedMeleeModifier(key) {
      if (!character) return;
      CharStore.dispatch({
        type: 'combat/toggleTacticalMod',
        payload: { key },
        label: `Toggle Tactical Modifier: ${key}`,
        meta: { label: `Toggle Tactical Modifier: ${key}`, cloudSync: false }
      });
      patchCockpitDOM();
    }

    function toggleDefensiveCastingModifier() {
      if (!character) return;
      if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
        if (!CharStore.getDoc() && typeof character !== 'undefined') CharStore._syncExternalCharacterRef(character);
        CharStore.dispatch({
          type: 'combat/toggleTacticalMod',
          payload: { key: 'defensiveCastingActive' },
          label: 'Toggle Defensive Casting',
          meta: { label: 'Toggle Defensive Casting', cloudSync: false }
        });
        if (typeof CharStore.getDoc === 'function') {
          const latest = CharStore.getDoc();
          if (latest) character = latest;
        }
      } else {
        if (!character.tactical) character.tactical = {};
        character.tactical.defensiveCastingActive = !character.tactical.defensiveCastingActive;
        saveStateToStorage(false);
      }
      if (!_isCalmCombatOwned()) {
        renderSpellTacticalModifiers();
        if (typeof recalculateCombatSpell === 'function') recalculateCombatSpell();
      }
    }

    function getMeleeDynamicModifiers() {
      if (!character || !character.tacticalRiders) return [];
      return (character.tacticalRiders || []).filter(m => {
        if (!m || !m.name) return false;
        if (m.name.includes('TWF')) return false;
        if (m.combatScope === 'ranged' || m.scope === 'Ranged Only') return false;
        const n = m.name.toLowerCase();
        if (n.includes('acid arrow') || n.includes('fireball') || n.includes('scorching ray') || n.includes('magic missile') || n.includes('ray of frost') || n.includes('disintegrate')) return false;
        if (n.includes('arrow') && !n.includes('enhance arrow') && !n.includes('blade of blood')) return false;
        const dbEntry = typeof findMasterItem === 'function' ? findMasterItem(m.name) : null;
        if (dbEntry) {
          if (['ranged_touch', 'melee_touch', 'spell_auto', 'saving_throw', 'ammunition', 'weapon', 'shield'].includes(dbEntry.attackType)) {
            return false;
          }
          if (dbEntry.combatScope === 'ranged' || dbEntry.scope === 'Ranged Only') return false;
        }
        return (m.combatScope === 'melee' || m.combatScope === 'both' || !m.combatScope);
      });
    }

    function toggleMeleeReorderMode() {
      window.meleeReorderModeActive = !window.meleeReorderModeActive;
      const btnText = document.getElementById('melee-reorder-btn-text');
      const btn = document.getElementById('btn-melee-reorder-toggle');
      if (btnText) btnText.textContent = window.meleeReorderModeActive ? 'Done ✓' : 'Reorder';
      if (btn) {
        if (window.meleeReorderModeActive) {
          btn.className = 'ui-btn-xs h-6 text-[10px] text-emerald-300 bg-emerald-950/70 hover:bg-emerald-900 font-bold flex items-center gap-1 cursor-pointer px-2 rounded-md border border-emerald-600 transition';
        } else {
          btn.className = 'ui-btn-xs h-6 text-[10px] text-amber-400 hover:text-amber-200 font-bold flex items-center gap-1 cursor-pointer bg-slate-900 hover:bg-slate-800 px-2 rounded-md border border-slate-800 transition';
        }
      }
      renderOffenseModifiersGrid();
    }

    function moveMeleeModifierOrder(idx, delta, event) {
      if (event) {
        event.stopPropagation();
        event.preventDefault();
      }
      if (!character || !character.tacticalRiders) return;

      const dynamicMods = getMeleeDynamicModifiers();
      const currentMod = dynamicMods[idx];
      const targetMod = dynamicMods[idx + delta];
      if (!currentMod || !targetMod) return;

      const idxA = character.tacticalRiders.indexOf(currentMod);
      const idxB = character.tacticalRiders.indexOf(targetMod);
      if (idxA === -1 || idxB === -1) return;

      const temp = character.tacticalRiders[idxA];
      character.tacticalRiders[idxA] = character.tacticalRiders[idxB];
      character.tacticalRiders[idxB] = temp;

      saveStateToStorage(true);
      renderOffenseModifiersGrid();
    }

    function resolveV2CombatEntry(id, fallbackName) {
      if (id && typeof SrdCompendium !== 'undefined' && typeof SrdCompendium.getById === 'function') {
        const byId = SrdCompendium.getById(id);
        if (byId) return byId;
      }
      if (typeof findMasterItem === 'function') {
        return (id && findMasterItem(id)) || (fallbackName && findMasterItem(fallbackName)) || null;
      }
      return null;
    }

    function extractRangedV2Bonus(entry, fallbackAtk = 0, fallbackDmg = 0, fallbackType = 'untyped') {
      const effects = Array.isArray(entry?.effects) ? entry.effects : [];
      let atk = 0;
      let dmg = 0;
      let hasAtkMod = false;
      let hasDmgMod = false;
      let bonusType = '';
      const walkEffects = (list) => {
        (list || []).forEach(blk => {
          if (!blk) return;
          if (blk.type === 'when') {
            if (Array.isArray(blk.then)) walkEffects(blk.then);
            if (Array.isArray(blk.effects)) walkEffects(blk.effects);
            return;
          }
          if (blk.type !== 'stat' || !Array.isArray(blk.targets)) return;
          const val = Number(blk.value ?? 0);
          if (!Number.isFinite(val)) return;
          const btype = blk.btype || '';
          blk.targets.forEach(rawT => {
            const t = String(rawT || '').toLowerCase();
            if (t === 'attack' || t === 'attack.all' || t === 'attack.weapon' || t === 'attack.ranged' || t === 'rangedattack') {
              atk += val;
              hasAtkMod = true;
              if (!bonusType && btype) bonusType = btype;
            } else if (t === 'damage' || t === 'damage.all' || t === 'damage.weapon' || t === 'damage.ranged' || t === 'rangeddamage') {
              dmg += val;
              hasDmgMod = true;
              if (!bonusType && btype) bonusType = btype;
            }
          });
        });
      };
      walkEffects(effects);
      return {
        atk: hasAtkMod ? atk : fallbackAtk,
        dmg: hasDmgMod ? dmg : fallbackDmg,
        bonusType: bonusType || fallbackType
      };
    }

    function getQualifiedRangedModifiersList() {
      if (!character) return [];
      if (!character.tactical) character.tactical = {};
      const t = character.tactical;
      const featsList = character.feats || [];
      const hasPBS = featsList.some(f => {
        const n = (typeof f === 'string' ? f : f.name || '').toLowerCase();
        return n.includes('point blank') || (Array.isArray(f.tags) && f.tags.includes('point blank'));
      });
      const hasFar = featsList.some(f => {
        const n = (typeof f === 'string' ? f : f.name || '').toLowerCase();
        return n.includes('far shot') || (Array.isArray(f.tags) && f.tags.includes('far shot'));
      });
      const hasRapid = featsList.some(f => {
        const n = (typeof f === 'string' ? f : f.name || '').toLowerCase();
        return n.includes('rapid shot') || (Array.isArray(f.tags) && f.tags.includes('rapid shot'));
      });
      const hasMany = featsList.some(f => {
        const n = (typeof f === 'string' ? f : f.name || '').toLowerCase();
        return n.includes('manyshot') || (Array.isArray(f.tags) && f.tags.includes('manyshot'));
      });

      const specials = (character.specialAbilities || []).concat(character.classFeatures || []);
      const hasEnhanceArrow = specials.some(s => {
        const n = (typeof s === 'string' ? s : s.name || '').toLowerCase();
        return n.includes('enhance arrow') || (Array.isArray(s.tags) && s.tags.includes('enhance arrow'));
      });
      const hasSneak = characterHasSneakAttack(character);

      const knownSpells = character.spellcasting?.knownSpells || [];
      const hasTrueStrike = knownSpells.some(s => {
        const n = (typeof s === 'string' ? s : s.name || '').toLowerCase();
        return n.includes('true strike') || (Array.isArray(s.tags) && s.tags.includes('true strike'));
      });

      const inv = (character.inventory || []).concat(character.gearPool || []);
      const hasBootsHaste = inv.some(i => {
        const n = (typeof i === 'string' ? i : i.name || '').toLowerCase();
        const tags = Array.isArray(i.tags) ? i.tags.map(t => String(t).toLowerCase()) : [];
        return tags.includes('haste') || tags.includes('speed') || n.includes('boots of speed') || n.includes('haste');
      });
      const hasWitchlight = inv.some(i => {
        const n = (typeof i === 'string' ? i : i.name || '').toLowerCase();
        const tags = Array.isArray(i.tags) ? i.tags.map(t => String(t).toLowerCase()) : [];
        return tags.includes('witchlight') || n.includes('witchlight');
      });

      const qualifiedRangedList = [];

      if (hasPBS) {
        const pbsEntry = featsList.find(f => f && typeof f === 'object' && (f.id === 'feat-point-blank-shot' || f.ruleFlags?.pointBlankShot || (f.name || '').toLowerCase().includes('point blank')));
        const dbPBS = (Array.isArray(pbsEntry?.effects) && pbsEntry.effects.length > 0)
          ? pbsEntry
          : resolveV2CombatEntry('feat-point-blank-shot', 'Point Blank Shot');
        const pbsV2 = extractRangedV2Bonus(dbPBS, 1, 1, 'untyped');
        qualifiedRangedList.push({
          id: 'pointBlankShot',
          name: 'Point Blank',
          source: 'Feat',
          bonusStr: `+${pbsV2.atk} Atk / +${pbsV2.dmg} Dmg`,
          bonusAtk: pbsV2.atk,
          bonusDmg: pbsV2.dmg,
          bonusType: pbsV2.bonusType,
          combatScope: 'ranged',
          active: !!t.pointBlankShot,
          activeClass: 'border-amber-500 bg-amber-950/40 text-amber-200 shadow-sm'
        });
      }

      // Situational: Range Increment (Distance penalty)
      qualifiedRangedList.push({
        id: 'rangePenalty',
        name: 'Range Increment',
        source: 'Distance',
        bonusStr: hasFar ? '-1 Atk (Far Shot)' : '-2 Atk / Increment',
        bonusAtk: hasFar ? -1 : -2,
        bonusDmg: 0,
        bonusType: 'penalty',
        combatScope: 'ranged',
        active: !!t.rangePenalty,
        activeClass: 'border-orange-500 bg-orange-950/40 text-orange-200 shadow-sm'
      });

      if (hasRapid) {
        qualifiedRangedList.push({
          id: 'rapidShot',
          name: 'Rapid Shot',
          source: 'Feat',
          bonusStr: '-2 Atk / +1 Shot',
          bonusAtk: -2,
          bonusDmg: 0,
          bonusType: 'penalty',
          combatScope: 'ranged',
          active: !!t.rapidShot,
          activeClass: 'border-rose-500 bg-rose-950/40 text-rose-200 shadow-sm'
        });
      }

      if (hasMany) {
        qualifiedRangedList.push({
          id: 'manyshot',
          name: 'Manyshot',
          source: 'Feat',
          bonusStr: '-4 Atk / 2x Arrows',
          bonusAtk: -4,
          bonusDmg: 0,
          bonusType: 'penalty',
          combatScope: 'ranged',
          active: !!t.manyshot,
          activeClass: 'border-amber-500 bg-amber-950/40 text-amber-200 shadow-sm'
        });
      }

      if (hasEnhanceArrow) {
        const eaObj = specials.find(s => s && typeof s === 'object' && (s.id === 'cab-enhance-arrow' || s.ruleFlags?.enhanceArrow || (s.name || '').toLowerCase().includes('enhance arrow')));
        const dbEA = (Array.isArray(eaObj?.effects) && eaObj.effects.length > 0)
          ? eaObj
          : resolveV2CombatEntry('cab-enhance-arrow', 'Enhance Arrow');
        const eaV2 = extractRangedV2Bonus(dbEA, 1, 1, eaObj?.bonusType || 'enhancement');

        qualifiedRangedList.push({
          id: 'enhanceArrow',
          name: 'Enhance Arrow',
          source: 'Ability',
          bonusStr: `+${eaV2.atk} Atk / +${eaV2.dmg} Dmg`,
          bonusAtk: eaV2.atk,
          bonusDmg: eaV2.dmg,
          bonusType: eaV2.bonusType,
          combatScope: 'ranged',
          active: !!t.enhanceArrow,
          activeClass: 'border-emerald-500 bg-emerald-950/40 text-emerald-200 shadow-sm'
        });
      }

      if (hasTrueStrike) {
        qualifiedRangedList.push({
          id: 'trueStrike',
          name: 'True Strike',
          source: 'Spell',
          bonusStr: '+20 Atk',
          bonusAtk: 20,
          bonusDmg: 0,
          bonusType: 'insight',
          combatScope: 'ranged',
          active: !!t.trueStrike,
          activeClass: 'border-sky-500 bg-sky-950/40 text-sky-200 shadow-sm'
        });
      }

      if (hasSneak) {
        const dbSA = typeof findMasterItem === 'function' ? findMasterItem('Sneak Attack') : null;
        const saPart = (Array.isArray(dbSA?.effects) ? (dbSA.effects.find(e => e && e.type === 'roll' && (!e.kind || e.kind === 'Damage'))?.dice || null) : null);
        const saDice = saPart || dbSA?.dice || '1d6';
        qualifiedRangedList.push({
          id: 'sneakAttack',
          name: 'Sneak Attack',
          source: 'Precision',
          bonusStr: `+${saDice} Damage`,
          bonusAtk: 0,
          bonusDmg: 0,
          dice: saDice,
          bonusType: 'precision',
          combatScope: 'ranged',
          active: !!t.sneakAttack,
          activeClass: 'border-amber-500 bg-amber-950/40 text-amber-200 shadow-sm'
        });
      }

      if (hasBootsHaste) {
        qualifiedRangedList.push({
          id: 'bootsHaste',
          name: 'Boots (Haste)',
          source: 'Item',
          bonusStr: '+1 Atk / Extra Shot',
          bonusAtk: 1,
          bonusDmg: 0,
          bonusType: 'untyped',
          combatScope: 'ranged',
          active: !!t.bootsHaste,
          activeClass: 'border-purple-500 bg-purple-950/40 text-purple-200 shadow-sm'
        });
      }

      if (hasWitchlight) {
        qualifiedRangedList.push({
          id: 'witchlightSpeed',
          name: 'Witchlight Speed',
          source: 'Item',
          bonusStr: '+20 ft Speed',
          bonusAtk: 0,
          bonusDmg: 0,
          bonusType: 'untyped',
          combatScope: 'ranged',
          active: !!t.witchlightSpeed,
          activeClass: 'border-indigo-500 bg-indigo-950/40 text-indigo-200 shadow-sm'
        });
      }

      // Also include any pinned items in offense_ranged (excluding ammunitions)
      if (typeof getPinsForDrawer === 'function') {
        const rangedPins = getPinsForDrawer('offense_ranged');
        rangedPins.forEach(pin => {
          if (!pin || !pin.name) return;
          const pNameLower = pin.name.toLowerCase().trim();
          if (pNameLower.includes('arrow') || pNameLower.includes('bolt') || pNameLower.includes('bullet') || pin.sourceType === 'Ammunition' || pin.attackType === 'ammunition') {
            return;
          }
          if (qualifiedRangedList.some(q => q.name.toLowerCase().trim() === pNameLower)) return;

          const dbEntry = resolveV2CombatEntry(pin.baseItemId || pin.id, pin.name);
          const dbPartDice = (Array.isArray(dbEntry?.effects) && dbEntry.effects.find(e => e && e.type === 'roll' && (!e.kind || e.kind === 'Damage'))?.dice) || '';
          const pinV2 = extractRangedV2Bonus(dbEntry, Number(pin.bonusAtk ?? 0), Number(pin.bonusDmg ?? 0), dbEntry?.bonusType || pin.bonusType || 'untyped');
          qualifiedRangedList.push({
            id: `pin_${pin.name}`,
            pinRef: pin,
            name: pin.name,
            source: pin.sourceType || dbEntry?.type || 'Pin',
            bonusStr: pin.badge || dbEntry?.benefit || '+ Pin',
            bonusAtk: pinV2.atk,
            bonusDmg: pinV2.dmg,
            dice: dbPartDice || dbEntry?.dice || pin.dice || '',
            bonusType: pinV2.bonusType,
            combatScope: 'ranged',
            active: Boolean(pin.active),
            activeClass: 'border-sky-500 bg-sky-950/40 text-sky-200 shadow-sm'
          });
        });
      }

      // Mode chips scoped `ranged` / `both` (same switch as the melee grid: character.activeModes[entryId]).
      if (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getActivationModes === 'function') {
        RuleEngine.getActivationModes(character).forEach(am => {
          am.modes.forEach(m => {
            if (m.isOff || (m.combatScope !== 'ranged' && m.combatScope !== 'both')) return;
            const lbl = m.label || '';
            const paren = lbl.indexOf('(') >= 0 ? lbl.slice(lbl.indexOf('(') + 1, lbl.lastIndexOf(')') > lbl.indexOf('(') ? lbl.lastIndexOf(')') : undefined) : '';
            qualifiedRangedList.push({
              id: 'mode|' + am.entryId + '|' + m.id,
              name: m.name,
              source: am.name,
              bonusStr: UI.escapeHtml(String(paren || (lbl !== m.name ? lbl : '') || 'Toggle').split(';')[0].trim()),
              combatScope: m.combatScope,
              modeEntryId: am.entryId,
              modeId: m.id,
              active: am.activeIdx === m.idx
            });
          });
        });
      }

      // Apply Custom Order Sort
      if (Array.isArray(character.tactical?.rangedModifierOrder) && character.tactical.rangedModifierOrder.length > 0) {
        const orderMap = character.tactical.rangedModifierOrder;
        qualifiedRangedList.sort((a, b) => {
          const idxA = orderMap.indexOf(a.id);
          const idxB = orderMap.indexOf(b.id);
          if (idxA !== -1 && idxB !== -1) return idxA - idxB;
          if (idxA !== -1) return -1;
          if (idxB !== -1) return 1;
          return 0;
        });
      }

      return qualifiedRangedList;
    }

    function toggleRangedReorderMode() {
      window.rangedReorderModeActive = !window.rangedReorderModeActive;
      const btnText = document.getElementById('ranged-reorder-btn-text');
      const btn = document.getElementById('btn-ranged-reorder-toggle');
      if (btnText) btnText.textContent = window.rangedReorderModeActive ? 'Done ✓' : 'Reorder';
      if (btn) {
        if (window.rangedReorderModeActive) {
          btn.className = 'ui-btn-xs h-6 text-[10px] text-emerald-300 bg-emerald-950/70 hover:bg-emerald-900 font-bold flex items-center gap-1 cursor-pointer px-2 rounded-md border border-emerald-600 transition';
        } else {
          btn.className = 'ui-btn-xs h-6 text-[10px] text-amber-400 hover:text-amber-200 font-bold flex items-center gap-1 cursor-pointer bg-slate-900 hover:bg-slate-800 px-2 rounded-md border border-slate-800 transition';
        }
      }
      renderRangedModifiersGrid();
    }

    function moveRangedModifierOrder(idx, delta, event) {
      if (event) {
        event.stopPropagation();
        event.preventDefault();
      }
      if (!character) return;
      if (!character.tactical) character.tactical = {};

      const list = getQualifiedRangedModifiersList();
      const targetIdx = idx + delta;
      if (idx < 0 || idx >= list.length || targetIdx < 0 || targetIdx >= list.length) return;

      const orderList = list.map(m => m.id);
      const item = orderList.splice(idx, 1)[0];
      orderList.splice(targetIdx, 0, item);

      character.tactical.rangedModifierOrder = orderList;
      saveStateToStorage(false);
      renderRangedModifiersGrid();
    }

    function getResolvedOffHandWeapon(character) {
      if (typeof RuleEngine !== 'undefined' && typeof RuleEngine.resolveWieldableGear === 'function') {
        const wield = RuleEngine.resolveWieldableGear(character);
        if (wield && wield.offHandBlocked) return null;
      }
      const sets = character.tactical?.weaponSets;
      const isDualSets = sets && Array.isArray(sets.activeSets) && sets.activeSets.includes(2) && sets.set2?.mainWeapon && sets.set2.mainWeapon !== 'None';
      const currentOffHandName = (character.activeOffHand && character.activeOffHand !== 'None')
        ? character.activeOffHand
        : (isDualSets ? sets.set2.mainWeapon : 'None');
      if (!currentOffHandName || currentOffHandName === 'None' || currentOffHandName === '-') {
        return null;
      }

      const fromWeps = (character.weapons || []).find(w => w && w.name === currentOffHandName);
      if (fromWeps && typeof hydrateGearItemStats === 'function') hydrateGearItemStats(fromWeps);
      if (typeof RuleEngine !== 'undefined' && RuleEngine.isDoubleWeapon && RuleEngine.isDoubleWeapon(fromWeps || currentOffHandName) && RuleEngine.getDoubleWeaponOffHandHeadStats) {
        return RuleEngine.getDoubleWeaponOffHandHeadStats(fromWeps || currentOffHandName);
      }
      if (fromWeps) {
        const enriched = { ...fromWeps, name: currentOffHandName, grip: 'Off-Hand' };
        if (RuleEngine && RuleEngine.isLightWeapon && RuleEngine.isLightWeapon(enriched)) enriched.isLight = true;
        return enriched;
      }

      const offHandItem = character.bodySlots?.offHand;
      if (offHandItem && offHandItem.name === currentOffHandName) {
        if (typeof hydrateGearItemStats === 'function') hydrateGearItemStats(offHandItem);
        const isShield = offHandItem.category === 'Shield' || (offHandItem.desc && offHandItem.desc.toLowerCase().includes('shield'));
        if (isShield) {
          // Single canonical bash weapon (dice by shield size, enhancement per item.bash.mode); null = cannot bash.
          return RuleEngine.buildShieldBashWeapon(offHandItem, character);
        }
        const enrichedOff = { ...offHandItem, name: currentOffHandName, grip: 'Off-Hand' };
        if (RuleEngine && RuleEngine.isLightWeapon && RuleEngine.isLightWeapon(enrichedOff)) enrichedOff.isLight = true;
        return enrichedOff;
      }

      const everywhere = findWeaponEverywhere(currentOffHandName);
      if (everywhere) {
        const res = { ...everywhere, grip: 'Off-Hand' };
        if (RuleEngine && RuleEngine.isLightWeapon && RuleEngine.isLightWeapon(res)) res.isLight = true;
        return res;
      }

      return null;
    }

    function computeCombatAttackChain(character) {
      if (window._combatOffenseMode === 'ranged') {
        const bab = Number(character.bab) || 0;
        const dexMod = RuleEngine ? RuleEngine.getAbilityMod(character.abilities?.dex || 10) : 3;
        const strMod = RuleEngine ? RuleEngine.getAbilityMod(character.abilities?.str || 10) : 0;
        const t = character.tactical || {};

        const activeRangedWep = getActiveCombatRangedWeapon(character);
        const at = activeRangedWep.ammoType || 'arrow';

        const hasPBS = characterHasFeat(character, 'Point Blank');
        const hasRapid = characterHasFeat(character, 'Rapid Shot');
        const hasMany = characterHasFeat(character, 'Manyshot');
        const hasPrecise = characterHasFeat(character, 'Precise Shot');
        const hasHaste = characterHasItem(character, 'Boots of Speed') || characterHasBuff(character, 'Haste');
        const hasSneak = characterHasSneakAttack(character);

        let arrowAtk = 0;
        let arrowDmgBonus = 0;
        let arrowExtraDice = '';
        let arrowType = activeRangedWep.dmgType || 'Piercing';
        const selArrow = t.selectedArrow || 'standard';

        if (selArrow === 'masterwork') {
          arrowAtk = 1;
        } else if (selArrow === 'plus1') {
          arrowAtk = 1;
          arrowDmgBonus = 1;
        } else if (selArrow === 'plus2') {
          arrowAtk = 2;
          arrowDmgBonus = 2;
        } else if (selArrow === 'silver') {
          arrowDmgBonus = -1;
        } else if (selArrow === 'stone') {
          arrowAtk = -1;
        } else if (selArrow === 'fire') {
          arrowExtraDice = '1d6';
        } else if (selArrow === 'acid') {
          arrowExtraDice = '1d6';
        } else if (selArrow === 'shock') {
          arrowExtraDice = '1d6';
        } else if (selArrow === 'blunt') {
          arrowType = 'Bludgeoning';
        }

        let netRangedMod = 0;
        if (t.targetInMelee && !hasPrecise) netRangedMod -= 4;
        if (t.coverPenalty) netRangedMod -= 4;

        let flatDmg = arrowDmgBonus;

        const qualifiedRanged = typeof getQualifiedRangedModifiersList === 'function' ? getQualifiedRangedModifiersList() : [];
        qualifiedRanged.forEach(m => {
          if (m && m.active) {
            if (m.bonusAtk) netRangedMod += Number(m.bonusAtk);
            if (m.bonusDmg) flatDmg += Number(m.bonusDmg);
            if (m.dice) arrowExtraDice = arrowExtraDice ? `${arrowExtraDice} + ${m.dice}` : m.dice;
          }
        });
        if (at === 'thrown' && strMod > 0) flatDmg += strMod;

        let rawDice = activeRangedWep.dice || '1d8';
        if (selArrow === 'stone' && at === 'bullet') rawDice = '1d3';

        let baseDice = rawDice;
        if (t.manyshot && hasMany) {
          if (rawDice === '1d8') baseDice = '2d8';
          else if (rawDice === '1d6') baseDice = '2d6';
          else if (rawDice === '1d10') baseDice = '2d10';
          else if (rawDice === '1d4') baseDice = '2d4';
        }

        const critStr = (typeof activeRangedWep?.crit === 'string')
          ? activeRangedWep.crit
          : (activeRangedWep?.critMin ? `${activeRangedWep.critMin}-20 / x${activeRangedWep.critMult || 2}` : '20 / x3');
        let critMin = activeRangedWep?.critMin || 20;
        let critMult = activeRangedWep?.critMult || 3;
        if (critStr.includes('19-20')) {
          critMin = 19;
          critMult = 2;
        } else if (critStr.includes('x2')) {
          critMin = 20;
          critMult = 2;
        }

        let engineRangedEval = null;
        if (typeof RuleEngine !== 'undefined' && RuleEngine.evaluateWeaponAttack) {
          try {
            const rangedRiderKey = getRiderWeaponKey(activeRangedWep, activeRangedWep.name, false);
            engineRangedEval = RuleEngine.evaluateWeaponAttack(character, activeRangedWep, {
              grip: 'Ranged',
              manyshot: !!(t.manyshot && hasMany),
              activeRiders: getSessionActiveRiders(rangedRiderKey)
            });
          } catch (e) {
            if (typeof reportError === 'function') reportError('char_combat.getAttackChain.rangedEval', e);
          }
        }

        const rangedEval = {
          critMin: critMin,
          critMult: critMult,
          chargeMultiplier: 1,
          baseDice: baseDice,
          netFlatDamage: flatDmg,
          chargeFlatDamage: flatDmg,
          damageType: arrowType,
          extraDice: arrowExtraDice,
          extraDamageParts: Array.isArray(engineRangedEval?.extraDamageParts) ? engineRangedEval.extraDamageParts : [],
          activeSituationalDamageParts: Array.isArray(engineRangedEval?.activeSituationalDamageParts) ? engineRangedEval.activeSituationalDamageParts : [],
          situationalDamageParts: Array.isArray(engineRangedEval?.situationalDamageParts) ? engineRangedEval.situationalDamageParts : [],
          critOnlyDamageParts: Array.isArray(engineRangedEval?.critOnlyDamageParts) ? engineRangedEval.critOnlyDamageParts : [],
          attackBonusItems: Array.isArray(engineRangedEval?.attackBonusItems) ? engineRangedEval.attackBonusItems : [],
          damageBonusItems: Array.isArray(engineRangedEval?.damageBonusItems) ? engineRangedEval.damageBonusItems : []
        };

        const effRangedBab = Number(character.effectiveBab ?? character.bab) || 0;
        const engineBaseRangedAtk = (engineRangedEval && Number.isFinite(Number(engineRangedEval.netAttackBonus)))
          ? Number(engineRangedEval.netAttackBonus)
          : (effRangedBab + dexMod);
        const firstAtk = engineBaseRangedAtk + arrowAtk + netRangedMod;
        const chain = [
          {
            id: 'ranged-1',
            label: 'Shot 1',
            hand: 'ranged',
            handLabel: 'Ranged',
            weapon: { name: activeRangedWep.name, dice: baseDice },
            bonus: firstAtk,
            evalResult: rangedEval,
            isMain: true,
            badgeColor: 'amber'
          }
        ];

        if (effRangedBab >= 6) {
          chain.push({
            id: 'ranged-2',
            label: 'Shot 2',
            hand: 'ranged',
            handLabel: 'Ranged',
            weapon: { name: activeRangedWep.name, dice: baseDice },
            bonus: firstAtk - 5,
            evalResult: rangedEval,
            isMain: true,
            badgeColor: 'amber'
          });
        }

        if (effRangedBab >= 11) {
          chain.push({
            id: 'ranged-3',
            label: 'Shot 3',
            hand: 'ranged',
            handLabel: 'Ranged',
            weapon: { name: activeRangedWep.name, dice: baseDice },
            bonus: firstAtk - 10,
            evalResult: rangedEval,
            isMain: true,
            badgeColor: 'amber'
          });
        }

        if (effRangedBab >= 16) {
          chain.push({
            id: 'ranged-4',
            label: 'Shot 4',
            hand: 'ranged',
            handLabel: 'Ranged',
            weapon: { name: activeRangedWep.name, dice: baseDice },
            bonus: firstAtk - 15,
            evalResult: rangedEval,
            isMain: true,
            badgeColor: 'amber'
          });
        }

        if (t.rapidShot && hasRapid) {
          chain.push({
            id: 'ranged-rapid',
            label: 'Rapid Shot',
            hand: 'ranged',
            handLabel: 'Extra Shot',
            weapon: { name: activeRangedWep.name, dice: baseDice },
            bonus: firstAtk,
            evalResult: rangedEval,
            isMain: false,
            badgeColor: 'cyan'
          });
        }

        const hasEngineRangedHaste = Boolean(
          character.ruleFlags?.extraAttackFullAttack ||
          (Array.isArray(rangedEval?.iteratives) && rangedEval.iteratives.length >= 2 && rangedEval.iteratives[0] === rangedEval.iteratives[1])
        );
        if ((t.bootsHaste && hasHaste) || hasEngineRangedHaste) {
          chain.push({
            id: 'ranged-haste',
            label: 'Haste Shot',
            hand: 'ranged',
            handLabel: 'Extra Shot',
            weapon: { name: activeRangedWep.name, dice: baseDice },
            bonus: firstAtk,
            evalResult: rangedEval,
            isMain: false,
            badgeColor: 'purple'
          });
        }

        return chain;
      }

      const wepName = character.activeWeapon === 'None'
        ? 'Unarmed Strike'
        : (character.activeWeapon || character.tactical?.weaponSets?.set1?.mainWeapon || 'Unarmed Strike');
      const wep = (character.weapons || []).find(w => w && w.name === wepName) || findWeaponEverywhere(wepName) || { name: 'Unarmed Strike', dice: '1d3', critMin: 20, critMult: 2, dmgType: 'Bludgeoning', isLight: true };
      if (!wep) return [];
      if (typeof hydrateGearItemStats === 'function') hydrateGearItemStats(wep);

      const isDoubleWep = RuleEngine && RuleEngine.isDoubleWeapon ? RuleEngine.isDoubleWeapon(wep) : false;
      const isTwoHand = RuleEngine.isTwoHandedWeapon(wep);
      const hasOversizedWeaponFeat = RuleEngine ? RuleEngine.hasOversizedWeaponFeat(character) : false;
      const paVal = Number(character.tactical?.powerAttack) || 0;
      const flanking = !!(character.tactical?.flanking);
      const charge = !!(character.tactical?.charge);
      const hg = character.tactical?.higherGround ?? false;

      const activeMods = (character.tacticalRiders || []).filter(m => m && m.active);
      const sets = character.tactical?.weaponSets;
      const isDualFromSets = sets && Array.isArray(sets.activeSets) && sets.activeSets.includes(1) && sets.activeSets.includes(2);
      const offHandWep = getResolvedOffHandWeapon(character);
      const hasOffHandWeapon = !!(offHandWep && offHandWep.name && offHandWep.name !== 'None' && !offHandWep.isBuckler && offHandWep.dmgType !== 'Shield');
      const wantsTWF = (isDualFromSets && hasOffHandWeapon) || (activeMods.some(m => (m.name || '').includes('TWF')) && hasOffHandWeapon);

      // D&D 3.5e RAW: Powerful Build & Monkey Grip let a creature wield a larger-size weapon, NOT turn a 2H weapon into a 1H weapon.
      const effectiveTwoHand = isTwoHand && !(isDoubleWep && wantsTWF);
      const gripSelect = document.getElementById('active-grip-select');
      const set1Grip = (sets && sets.set1 && sets.set1.grip) || wep.grip || '';
      const grip = (effectiveTwoHand ? '2-Hand' : (wantsTWF ? '1-Hand' : (set1Grip || gripSelect?.value || '1-Hand')));

      // Rule 2: If main hand is two-handed (and not a double weapon in TWF mode), TWF cannot be active
      const isTWF = !effectiveTwoHand && wantsTWF;
      const isFlurry = activeMods.some(m => (m.name || '').includes('Flurry'));

      const nonChainMods = activeMods.filter(m => {
        if (!m || !m.name) return false;
        if (m.name.includes('TWF') || m.name.includes('Flurry')) return false;
        if (m.combatScope === 'ranged' || m.scope === 'Ranged Only') return false;
        return true;
      });

      // Natural weapons (V3 `naturalWeapon` effect blocks & active Wild Shape form natural attacks).
      // When hands are melded in Wild Shape or unarmed, natural weapons ARE the full attack routine (MM Natural Weapons: no BAB iteratives).
      const wieldState = (RuleEngine && typeof RuleEngine.resolveWieldableGear === 'function')
        ? RuleEngine.resolveWieldableGear(character)
        : { activeFormActive: false, mainHandBlocked: false, offHandBlocked: false };
      const naturalWeapons = (RuleEngine && typeof RuleEngine.getNaturalWeapons === 'function') ? RuleEngine.getNaturalWeapons(character) : [];
      const isUnarmedMain = /^(unarmed strike|none|-)?$/i.test(String(wep.name || '').trim());
      const natEvalBase = { grip: '1-Hand', powerAttack: paVal, flanking, charge, higherGround: hg, activeStance: character.activeStance || 'None', customModifiers: nonChainMods };
      const hasMultiattack = naturalWeapons.length > 1 && characterHasFeat(character, 'Multiattack');
      const natSecondaryPenalty = hasMultiattack ? -2 : -5;
      const buildNaturalEntries = (list, forcedRole) => {
        const out = [];
        list.filter(nw => nw && nw.attackKind !== 'special_rake').forEach(nw => {
          for (let n = 0; n < (nw.count || 1); n++) out.push({ nw, n });
        });
        const totalCount = out.length;
        return out.map(({ nw, n }) => {
          const role = forcedRole || ((totalCount === 1 || nw.attackKind === 'primary2h') ? 'sole' : (nw.attackKind === 'secondary' ? 'secondary' : 'primary'));
          const ev = RuleEngine.evaluateWeaponAttack(character, nw, Object.assign({}, natEvalBase, { naturalRole: role, activeRiders: getSessionActiveRiders(nw.id || nw.name || '') }));
          return {
            id: 'natural-' + nw.id + '-' + n,
            label: (nw.count || 1) > 1 ? (nw.name + ' ' + (n + 1)) : nw.name,
            hand: 'natural',
            handLabel: role === 'secondary' ? 'Natural (Secondary)' : 'Natural',
            weapon: nw,
            bonus: ev.netAttackBonus + (role === 'secondary' ? natSecondaryPenalty : 0),
            evalResult: ev,
            badgeColor: role === 'secondary' ? 'cyan' : 'amber',
            _naturalRole: role
          };
        });
      };

      if ((wieldState.mainHandBlocked || isUnarmedMain) && naturalWeapons.length > 0) {
        return buildNaturalEntries(naturalWeapons, null);
      }

      const mainEval = RuleEngine.evaluateWeaponAttack(character, wep, {
        grip,
        powerAttack: paVal,
        flanking,
        charge,
        higherGround: hg,
        activeStance: character.activeStance || 'None',
        customModifiers: nonChainMods,
        activeRiders: getSessionActiveRiders(getRiderWeaponKey(wep, wep.name, false))
      });

      const stripFeatPrefix = (rawStr) => String(rawStr || '')
        .replace(/^[🌟🎖️⚔️⚠️🔮💪🧬✨⚜️🥋🛡️⚡\s]+/, '')
        .replace(/^\[.*?\]\s*/, '')
        .replace(/^[🌟🎖️⚔️⚠️🔮💪🧬✨⚜️🥋🛡️⚡\s]+/, '')
        .trim();
      const rawAllFeats = [
        ...(character.feats || []).map(f => typeof f === 'string' ? f : (f?.name || '')),
        ...(character.specialAbilities || []).map(a => typeof a === 'string' ? a : (a?.name || '')),
        ...((character.levelProgression || []).filter(p => p && p.active !== false).flatMap(p => [
          ...(p.feats || []).map(f => typeof f === 'string' ? f : (f?.name || '')),
          ...(p.specialAbilities || []).map(s => typeof s === 'string' ? s : (s?.name || ''))
        ]))
      ];
      const feats = rawAllFeats.map(f => stripFeatPrefix(f).toLowerCase()).filter(Boolean);
      const hasTWF = feats.some(f => f.includes('two-weapon fighting') && !f.includes('oversized') && !f.includes('shield'));
      const hasITWF = feats.some(f => f.includes('improved two-weapon fighting'));
      const hasGTWF = feats.some(f => f.includes('greater two-weapon fighting'));
      const hasOversized = feats.some(f => f.includes('oversized two-weapon fighting'));
      const hasAgileShieldFighter = Boolean(character.ruleFlags?.agileShieldFighter) || feats.some(f => f.includes('agile shield fighter'));

      const isOffHandShieldBash = Boolean(
        offHandWep && (
          offHandWep.isShield ||
          offHandWep.category === 'Shield' ||
          offHandWep.type === 'Shield' ||
          String(offHandWep.name || '').toLowerCase().includes('shield') ||
          (typeof isShieldItem === 'function' && isShieldItem(offHandWep))
        ) && !(typeof isBucklerItem === 'function' && isBucklerItem(offHandWep.name || offHandWep))
      );

      const isOffHandLight = offHandWep ? Boolean(offHandWep.isLight || (RuleEngine && RuleEngine.isLightWeapon && RuleEngine.isLightWeapon(offHandWep)) || hasOversized) : false;

      let twfMainPenalty = 0;
      let twfOffPenalty = 0;
      if (isTWF && grip !== '2-Hand' && offHandWep) {
        if (hasAgileShieldFighter && isOffHandShieldBash) {
          // D&D 3.5e RAW (PHB II, p. 74): When making a shield bash and armed strike attack as part of a full attack action,
          // you take a -2 penalty on each attack, replacing the normal Two-Weapon Fighting penalties (even with a heavy shield or without TWF).
          twfMainPenalty = -2;
          twfOffPenalty = -2;
        } else if (hasTWF) {
          twfMainPenalty = isOffHandLight ? -2 : -4;
          twfOffPenalty = isOffHandLight ? -2 : -4;
        } else {
          twfMainPenalty = isOffHandLight ? -4 : -6;
          twfOffPenalty = isOffHandLight ? -8 : -10;
        }
      }

      let flurryPenalty = 0;
      let flurryExtraCount = 0;
      if (isFlurry) {
        let monkLvl = 0;
        if (Array.isArray(character.levelProgression)) {
          monkLvl = character.levelProgression.filter(p => p && (p.className || '').toLowerCase().includes('monk') && p.active !== false).length;
        } else if (Array.isArray(character.classes)) {
          const m = character.classes.find(c => c && (typeof c === 'string' ? c : (c.name || '')).toLowerCase().includes('monk'));
          monkLvl = m ? (Number(m.level) || 1) : 0;
        } else if (typeof character.classes === 'string') {
          const match = character.classes.match(/monk\s*(\d+)/i);
          monkLvl = match ? parseInt(match[1], 10) : (character.classes.toLowerCase().includes('monk') ? 1 : 0);
        }

        if (monkLvl >= 11) {
          flurryPenalty = 0;
          flurryExtraCount = 2;
        } else if (monkLvl >= 9) {
          flurryPenalty = 0;
          flurryExtraCount = 1;
        } else if (monkLvl >= 5) {
          flurryPenalty = -1;
          flurryExtraCount = 1;
        } else {
          flurryPenalty = -2;
          flurryExtraCount = 1;
        }
      }

      const mainPenalty = twfMainPenalty + flurryPenalty;
      const offPenalty = twfOffPenalty + flurryPenalty;

      let offEval = null;
      if (isTWF && grip !== '2-Hand') {
        offEval = RuleEngine.evaluateWeaponAttack(character, offHandWep, {
          grip: 'Off-Hand',
          powerAttack: paVal,
          flanking,
          charge,
          higherGround: hg,
          activeStance: character.activeStance || 'None',
          customModifiers: nonChainMods,
          activeRiders: getSessionActiveRiders(getRiderWeaponKey(offHandWep, offHandWep.name, true))
        });
      }

      const attackChain = [];
      const bab = (RuleEngine && typeof RuleEngine.resolveEffectiveBab === 'function')
        ? RuleEngine.resolveEffectiveBab(character)
        : (Number(character.effectiveBab ?? character.bab) || 0);

      // 1. Primary Main-Hand Attack
      const primaryBonus = mainEval.netAttackBonus + mainPenalty;
      attackChain.push({
        id: 'main-1',
        label: isTWF ? 'Main 1' : 'Strike 1',
        hand: 'main',
        handLabel: 'Main Hand',
        weapon: wep,
        bonus: primaryBonus,
        evalResult: mainEval,
        badgeColor: 'amber'
      });

      // 2. Flurry Extra Attacks
      for (let f = 0; f < flurryExtraCount; f++) {
        attackChain.push({
          id: `flurry-${f + 1}`,
          label: flurryExtraCount > 1 ? `Flurry ${f + 1}` : 'Flurry',
          hand: 'flurry',
          handLabel: 'Flurry',
          weapon: wep,
          bonus: primaryBonus,
          evalResult: mainEval,
          badgeColor: 'purple'
        });
      }

      // 2b. Haste / Extra Full-Attack Strike at highest BAB (PHB p.239)
      const hasHasteExtra = Boolean(
        character.ruleFlags?.extraAttackFullAttack ||
        (Array.isArray(mainEval?.iteratives) && mainEval.iteratives.length >= 2 && mainEval.iteratives[0] === mainEval.iteratives[1])
      );
      if (hasHasteExtra) {
        attackChain.push({
          id: 'haste-1',
          label: 'Haste',
          hand: 'haste',
          handLabel: 'Haste',
          weapon: wep,
          bonus: primaryBonus,
          evalResult: mainEval,
          badgeColor: 'purple'
        });
      }

      // 3. Primary Off-Hand Attack
      if (isTWF && offEval && grip !== '2-Hand') {
        const offPrimaryBonus = offEval.netAttackBonus + offPenalty;
        attackChain.push({
          id: 'off-1',
          label: 'Off 1',
          hand: 'offhand',
          handLabel: 'Off-Hand',
          weapon: offHandWep,
          bonus: offPrimaryBonus,
          evalResult: offEval,
          badgeColor: 'cyan'
        });
      }

      // 4. Secondary Iterative Attacks (BAB >= 6)
      if (bab >= 6) {
        const secBonus = primaryBonus - 5;
        attackChain.push({
          id: 'main-2',
          label: isTWF ? 'Main 2' : 'Strike 2',
          hand: 'main',
          handLabel: 'Main Hand',
          weapon: wep,
          bonus: secBonus,
          evalResult: mainEval,
          badgeColor: 'amber'
        });

        if (isTWF && offEval && hasITWF && grip !== '2-Hand') {
          const offSecBonus = offEval.netAttackBonus - 5 + offPenalty;
          attackChain.push({
            id: 'off-2',
            label: 'Off 2',
            hand: 'offhand',
            handLabel: 'Off-Hand',
            weapon: offHandWep,
            bonus: offSecBonus,
            evalResult: offEval,
            badgeColor: 'cyan'
          });
        }
      }

      // 5. Tertiary Iterative Attacks (BAB >= 11)
      if (bab >= 11) {
        const tertBonus = primaryBonus - 10;
        attackChain.push({
          id: 'main-3',
          label: isTWF ? 'Main 3' : 'Strike 3',
          hand: 'main',
          handLabel: 'Main Hand',
          weapon: wep,
          bonus: tertBonus,
          evalResult: mainEval,
          badgeColor: 'amber'
        });

        if (isTWF && offEval && hasGTWF && grip !== '2-Hand') {
          const offTertBonus = offEval.netAttackBonus - 10 + offPenalty;
          attackChain.push({
            id: 'off-3',
            label: 'Off 3',
            hand: 'offhand',
            handLabel: 'Off-Hand',
            weapon: offHandWep,
            bonus: offTertBonus,
            evalResult: offEval,
            badgeColor: 'cyan'
          });
        }
      }

      // 6. Quaternary Iterative Attacks (BAB >= 16)
      if (bab >= 16) {
        const quatBonus = primaryBonus - 15;
        attackChain.push({
          id: 'main-4',
          label: isTWF ? 'Main 4' : 'Strike 4',
          hand: 'main',
          handLabel: 'Main Hand',
          weapon: wep,
          bonus: quatBonus,
          evalResult: mainEval,
          badgeColor: 'amber'
        });
      }

      // Natural attacks that do not use the limbs holding the manufactured weapon join the full attack as secondary attacks.
      const freeNaturals = naturalWeapons.filter(nw => !nw.usesHands);
      if (freeNaturals.length > 0) attackChain.push(...buildNaturalEntries(freeNaturals, 'secondary'));

      return attackChain;
    }

    function recalculateOffense() {
      if (window._combatOffenseMode === 'ranged') {
        const attackChain = computeCombatAttackChain(character);
        window.currentCombatAttackChain = attackChain;
        const atkRowContainer = document.getElementById('attack-buttons-row-container');
        if (atkRowContainer) {
          const isLocked = !!character.tactical?.totalDefense;
          const totalBtns = attackChain.length + 1;
          const btnBasisClass = (totalBtns >= 4) ? 'basis-[calc(25%-5px)] flex-1 min-w-[58px]' : 'flex-1 min-w-[58px]';

          const buttonsHtml = attackChain.map((item, idx) => {
            let colorBorder = 'border-amber-500/70 hover:border-amber-400';
            let textColor = 'text-amber-400';
            let subtitleColor = 'text-amber-300/80 group-hover:text-amber-200';
            let bgClass = 'bg-amber-950/20 hover:bg-amber-950/40';

            if (item.badgeColor === 'cyan') {
              colorBorder = 'border-cyan-500/70 hover:border-cyan-400';
              textColor = 'text-cyan-400';
              subtitleColor = 'text-cyan-300/80 group-hover:text-cyan-200';
              bgClass = 'bg-cyan-950/20 hover:bg-cyan-950/40';
            } else if (item.badgeColor === 'purple') {
              colorBorder = 'border-purple-500/70 hover:border-purple-400';
              textColor = 'text-purple-400';
              subtitleColor = 'text-purple-300/80 group-hover:text-purple-200';
              bgClass = 'bg-purple-950/20 hover:bg-purple-950/40';
            }

            return `
              <button type="button" data-action="combat:attack-chain-roll" data-idx="${idx}" class="${btnBasisClass} min-h-[58px] py-1 px-1.5 ${bgClass} active:scale-95 border ${isLocked ? 'border-slate-800 opacity-50 cursor-not-allowed' : colorBorder + ' cursor-pointer'} rounded-lg flex flex-col items-center justify-center text-center font-mono transition shadow group shrink-0">
                <div class="text-[10px] uppercase tracking-wider ${subtitleColor} font-sans font-bold truncate leading-tight">${UI.escapeHtml(item.label)}</div>
                <div class="text-xs sm:text-sm md:text-base font-black ${textColor} font-mono leading-tight my-0.5">${item.bonus >= 0 ? '+' : ''}${item.bonus}</div>
                <div class="text-[10px] font-sans text-slate-400 group-hover:text-slate-300 font-bold truncate leading-tight">${item.handLabel || 'Ranged'}</div>
              </button>
            `;
          }).join('');

          const fullAttackBtnHtml = `
            <button type="button" data-action="combat:full-attack-roll" data-custom="false" class="${btnBasisClass} min-h-[58px] py-1 px-1.5 bg-gradient-to-r from-red-600 via-rose-600 to-red-700 hover:from-red-500 hover:to-rose-600 active:scale-95 text-white rounded-lg shadow-md border border-red-400/50 flex flex-col items-center justify-center transition cursor-pointer text-center shrink-0 group">
              <div class="text-[10px] uppercase tracking-wider text-red-100/90 font-sans font-bold truncate flex items-center justify-center gap-0.5 leading-tight">
                <span>🏹</span>
                <span class="truncate">Full</span>
              </div>
              <div class="text-xs sm:text-sm md:text-base font-black text-white font-mono leading-tight my-0.5 truncate">Attack</div>
              <div class="text-[10px] font-sans text-red-200/90 font-bold truncate leading-tight">Full Round</div>
            </button>
          `;

          atkRowContainer.innerHTML = buttonsHtml + fullAttackBtnHtml;
        }

        // Live update weapon set cards so damage, extra dice & crit modifiers immediately reflect in ranged mode!
        if (typeof renderWeaponSetsUI === 'function') {
          try {
            renderWeaponSetsUI();
          } catch (err) {
            console.warn('recalculateOffense ranged renderWeaponSetsUI error:', err);
          }
        }

        return;
      }

      const wepName = character.activeWeapon === 'None'
        ? 'Unarmed Strike'
        : (character.activeWeapon || character.tactical?.weaponSets?.set1?.mainWeapon || 'Unarmed Strike');
      const wep = (character.weapons || []).find(w => w && w.name === wepName) || findWeaponEverywhere(wepName) || { name: 'Unarmed Strike', dice: '1d3', critMin: 20, critMult: 2, dmgType: 'Bludgeoning', isLight: true };
      if (!wep) return;
      if (typeof hydrateGearItemStats === 'function') hydrateGearItemStats(wep);

      const isDoubleWep = RuleEngine && RuleEngine.isDoubleWeapon ? RuleEngine.isDoubleWeapon(wep) : false;
      const isTwoHand = RuleEngine.isTwoHandedWeapon(wep);
      const hasOversized = RuleEngine.hasOversizedWeaponFeat(character);
      const gripSelect = document.getElementById('active-grip-select');
      const sets = character.tactical?.weaponSets;
      const isDualSets = sets && Array.isArray(sets.activeSets) && sets.activeSets.includes(1) && sets.activeSets.includes(2) && sets.set2?.mainWeapon && sets.set2.mainWeapon !== 'None';

      if (isDualSets && (!isTwoHand || isDoubleWep)) {
        if (gripSelect && gripSelect.value !== '1-Hand') gripSelect.value = '1-Hand';
      } else if (isTwoHand && !(isDoubleWep && isDualSets) && gripSelect && gripSelect.value !== '2-Hand') {
        gripSelect.value = '2-Hand';
      }

      const set1GripMain = (sets && sets.set1 && sets.set1.grip) || wep.grip || '';
      const grip = (isTwoHand && !(isDoubleWep && isDualSets))
        ? '2-Hand'
        : ((isDualSets && (!isTwoHand || isDoubleWep)) ? '1-Hand' : (set1GripMain || gripSelect?.value || '1-Hand'));

      // Render V2 Embedded Weapon Modes Strip if the active weapon has modes[]
      const modesStripEl = document.getElementById('combat-weapon-modes-strip');
      if (modesStripEl) {
        const dbWep = typeof findMasterItem === 'function' ? findMasterItem(wep.name) : null;
        const modesList = (Array.isArray(wep.modes) && wep.modes.length > 0)
          ? wep.modes
          : (Array.isArray(dbWep?.modes) ? dbWep.modes : []);
        if (modesList.length > 0 && window.DnDUI && typeof window.DnDUI.renderModesPills === 'function') {
          modesStripEl.classList.remove('hidden');
          modesStripEl.innerHTML = window.DnDUI.renderModesPills(
            { ...wep, modes: modesList },
            wep.activeModeId || modesList[0]?.id,
            "selectActiveWeaponMode('__MODE_ID__')"
          );
        } else {
          modesStripEl.classList.add('hidden');
          modesStripEl.innerHTML = '';
        }
      }

      const attackChain = computeCombatAttackChain(character);
      window.currentCombatAttackChain = attackChain;

      // PA explanation
      const paExplanation = document.getElementById('pa-explanation');
      if (paExplanation) {
        if (grip === '2-Hand') paExplanation.textContent = '(-BAB Att / +2x Dmg)';
        else if (grip === 'Off-Hand') paExplanation.textContent = '(-BAB Att / +0x Dmg)';
        else paExplanation.textContent = '(-BAB Att / +1x Dmg)';
      }

      // Dynamic Attack Buttons Row (Interactive iterative attack buttons + Full Attack button on far right)
      const atkRowContainer = document.getElementById('attack-buttons-row-container');
      if (atkRowContainer) {
        const isLocked = !!character.tactical?.totalDefense;
        const count = attackChain.length;
        const totalBtns = count + 1;
        // All buttons including Full Attack share the exact same width basis and padding!
        const btnBasisClass = (totalBtns >= 4) ? 'basis-[calc(25%-5px)] flex-1 min-w-[58px]' : 'flex-1 min-w-[58px]';

        const buttonsHtml = attackChain.map((item, idx) => {
          let colorBorder = 'border-emerald-500/50 hover:border-emerald-400';
          let textColor = 'text-emerald-400';
          let subtitleColor = 'text-slate-400 group-hover:text-emerald-300';
          let bgClass = 'bg-slate-900 hover:bg-slate-800';

          if (item.badgeColor === 'amber') {
            colorBorder = 'border-amber-500/70 hover:border-amber-400';
            textColor = 'text-amber-400';
            subtitleColor = 'text-amber-300/80 group-hover:text-amber-200';
            bgClass = 'bg-amber-950/20 hover:bg-amber-950/40';
          } else if (item.badgeColor === 'cyan') {
            colorBorder = 'border-cyan-500/70 hover:border-cyan-400';
            textColor = 'text-cyan-400';
            subtitleColor = 'text-cyan-300/80 group-hover:text-cyan-200';
            bgClass = 'bg-cyan-950/20 hover:bg-cyan-950/40';
          } else if (item.badgeColor === 'purple') {
            colorBorder = 'border-purple-500/70 hover:border-purple-400';
            textColor = 'text-purple-400';
            subtitleColor = 'text-purple-300/80 group-hover:text-purple-200';
            bgClass = 'bg-purple-950/20 hover:bg-purple-950/40';
          }

          return `
            <button type="button" data-action="combat:attack-chain-roll" data-idx="${idx}" class="${btnBasisClass} min-h-[58px] py-1 px-1.5 ${bgClass} active:scale-95 border ${isLocked ? 'border-slate-800 opacity-50 cursor-not-allowed' : colorBorder + ' cursor-pointer'} rounded-lg flex flex-col items-center justify-center text-center font-mono transition shadow group shrink-0">
              <div class="text-[10px] uppercase tracking-wider ${subtitleColor} font-sans font-bold truncate leading-tight">${UI.escapeHtml(item.label)}</div>
              <div class="text-xs sm:text-sm md:text-base font-black ${textColor} font-mono leading-tight my-0.5">${item.bonus >= 0 ? '+' : ''}${item.bonus}</div>
              <div class="text-[10px] font-sans text-slate-400 group-hover:text-slate-300 font-bold truncate leading-tight">${item.handLabel || 'Standard'}</div>
            </button>
          `;
        }).join('');

        const fullAttackBtn = `
          <button type="button" data-action="combat:full-attack-roll" data-custom="false" class="${btnBasisClass} min-h-[58px] py-1 px-1.5 bg-gradient-to-r from-red-600 via-rose-600 to-red-700 hover:from-red-500 hover:to-rose-600 active:scale-95 text-white rounded-lg shadow-md border border-red-400/50 flex flex-col items-center justify-center transition cursor-pointer text-center shrink-0 group">
            <div class="text-[10px] uppercase tracking-wider text-red-100/90 font-sans font-bold truncate flex items-center justify-center gap-0.5 leading-tight">
              <span>⚔️</span>
              <span class="truncate">Full</span>
            </div>
            <div class="text-xs sm:text-sm md:text-base font-black text-white font-mono leading-tight my-0.5 truncate">Attack</div>
            <div class="text-[10px] font-sans text-red-200/90 font-bold truncate leading-tight">Full Round</div>
          </button>
        `;

        atkRowContainer.innerHTML = buttonsHtml + fullAttackBtn;
      }

      renderSavedProfiles();

      if (typeof updateActionEconomyUI === 'function') {
        updateActionEconomyUI();
      }

      // Live update weapon set cards so damage, extra dice & crit modifiers immediately reflect!
      try {
        renderWeaponSetsUI();
      } catch (err) {
        console.warn('recalculateOffense renderWeaponSetsUI error:', err);
      }
    }

    function getCombatHouseRules(char) {
      const hr = char?.houseRules || {};
      return {
        noCritConfirm: hr.noCritConfirm ?? true,
        maneuverCrit: hr.maneuverCrit ?? false
      };
    }

    function toggleModifier(idx) {
      if (!character.tacticalRiders || !character.tacticalRiders[idx]) return;
      const modLbl = `Toggle Modifier: ${character.tacticalRiders[idx].name || idx}`;
      const modeRider = character.tacticalRiders[idx];
      if (modeRider.modeEntryId) {
        // Mode chip (Rage, Bardic Music ...): picking the active chip again switches the entry off; picking another switches modes.
        CharStore.dispatch({
          type: 'combat/setActiveMode',
          payload: { entryId: modeRider.modeEntryId, modeId: modeRider.active ? null : modeRider.modeId },
          label: modLbl,
          meta: { label: modLbl, cloudSync: false }
        });
        patchCockpitDOM();
        return;
      }
      if (modeRider.id === 'rider-punishing-stance' || modeRider.source === 'Stance') {
        const nextStance = modeRider.active ? 'None' : modeRider.name;
        CharStore.dispatch({
          type: 'spells/selectStance',
          payload: { name: nextStance },
          label: modLbl,
          meta: { label: modLbl, cloudSync: false }
        });
        if (nextStance && nextStance !== 'None' && typeof consumeActionEconomy === 'function') {
          consumeActionEconomy('swift', `Stance: ${nextStance}`);
        }
        patchCockpitDOM();
        if (typeof renderSpellsCockpit === 'function') renderSpellsCockpit();
        if (typeof renderManeuvers === 'function') renderManeuvers();
        if (window.Sheet && window.Sheet.bus) window.Sheet.bus.emit(['combat', 'defense']);
        return;
      }
      CharStore.dispatch({
        type: 'combat/toggleTacticalMod',
        payload: { globalIdx: idx },
        label: modLbl,
        meta: { label: modLbl, cloudSync: false }
      });
      patchCockpitDOM({ defense: false });
    }

    // Single Iterative Attack Roll (Handles Main Hand, Off-Hand, and Flurry individually)
    /**
     * Pre-rolls all extra dice (tactical riders + engine extra/situational/crit-only parts)
     * once per strike so 3D dice tray animation and damage breakdown match 1:1.
     */
    function preRollAttackExtras(atkEval, activeMods, planIdx, isCrit, mult, maneuverCrit, precisionRule) {
      const activeList = Array.isArray(activeMods) ? activeMods : [];
      const activeModKeys = new Set(activeList.map(m => String(m?.name || '').toLowerCase().trim()).filter(Boolean));
      const hasSneakRider = activeList.some(m => {
        const n = String(m?.name || '').toLowerCase();
        return n.includes('sneak') || n.includes('skirmish');
      });

      let extraDiceSum = 0;
      const extraDetails = [];
      const extraDice3D = [];
      const extraBreakdownItems = [];

      activeList.forEach(mod => {
        const rollBlk = getRiderRollBlock(mod);
        if (!rollBlk || !rollBlk.dice) return;
        const isPrecision = (mod.name || '').toLowerCase().includes('sneak')
          || (mod.name || '').toLowerCase().includes('skirmish')
          || (rollBlk.dmgType || '').toLowerCase().includes('precision')
          || (mod.tags && mod.tags.includes('precision'));
        if (isPrecision && precisionRule === 'once_per_turn' && planIdx > 0) return;

        const mMatch = String(rollBlk.dice).match(/(\d+)d(\d+)/i);
        if (!mMatch) return;
        let mCount = parseInt(mMatch[1], 10) || 1;
        const mSides = parseInt(mMatch[2], 10) || 6;
        if (mod.source === 'Maneuver' && maneuverCrit && isCrit) mCount *= Math.max(1, Number(mult) || 1);

        const rolls = [];
        let mSum = 0;
        for (let c = 0; c < mCount; c++) {
          const r = Math.floor(Math.random() * mSides) + 1;
          rolls.push(r);
          mSum += r;
          extraDice3D.push({ type: 'd' + mSides, value: r });
        }
        extraDiceSum += mSum;
        const lbl = `${mod.name}${isPrecision && precisionRule === 'once_per_turn' ? ' (First Hit)' : ''}`;
        extraDetails.push(`${mod.name}: +${mSum} ${rollBlk.dmgType || ''}${isPrecision && precisionRule === 'once_per_turn' ? ' (First Hit)' : ''}`.trim());
        extraBreakdownItems.push({
          label: lbl,
          formula: `${mCount}d${mSides}`,
          rolls,
          total: mSum,
          dmgType: rollBlk.dmgType || ''
        });
      });

      const engineExtraParts = [
        ...(Array.isArray(atkEval?.extraDamageParts) ? atkEval.extraDamageParts : []),
        ...(Array.isArray(atkEval?.activeSituationalDamageParts) ? atkEval.activeSituationalDamageParts : []),
        ...(isCrit && Array.isArray(atkEval?.critOnlyDamageParts) ? atkEval.critOnlyDamageParts : [])
      ];
      engineExtraParts.forEach(ep => {
        if (!ep || !ep.dice) return;
        const srcLow = String(ep.source || '').toLowerCase().trim();
        const epIsPrecision = Boolean(ep.isPrecision || ep.entryId === 'cab-sneak-attack' || /precision|sneak|skirmish|sudden/i.test(`${ep.source || ''} ${ep.type || ''} ${ep.condition || ''}`));
        if ((srcLow && activeModKeys.has(srcLow)) || (ep.entryId === 'cab-sneak-attack' && hasSneakRider)) return;
        if (epIsPrecision && precisionRule === 'once_per_turn' && planIdx > 0) return;

        const eMatch = String(ep.dice).match(/(\d+)d(\d+)/i);
        if (!eMatch) return;
        const multFactor = (isCrit && ep.multiplyOnCrit && !ep.onCritOnly) ? Math.max(1, Number(mult) || 1) : 1;
        const count = (parseInt(eMatch[1], 10) || 1) * multFactor;
        const sides = parseInt(eMatch[2], 10) || 6;
        const flatPart = (Number(ep.bonus) || 0) * multFactor;
        const rolls = [];
        let eSum = flatPart;
        for (let k = 0; k < count; k++) {
          const r = Math.floor(Math.random() * sides) + 1;
          rolls.push(r);
          eSum += r;
          extraDice3D.push({ type: 'd' + sides, value: r });
        }
        extraDiceSum += eSum;
        const critTag = ep.onCritOnly ? ' [Crit]' : '';
        const lbl = ep.condition ? `${ep.source || 'Rider'} (${ep.condition})${critTag}` : `${ep.source || 'Element'}${critTag}`;
        extraDetails.push(`${lbl}: +${eSum} ${ep.type || ''}`.trim());
        extraBreakdownItems.push({
          label: lbl,
          formula: `${count}d${sides}${flatPart > 0 ? `+${flatPart}` : (flatPart < 0 ? `${flatPart}` : '')}`,
          rolls,
          flatBonus: flatPart,
          total: eSum,
          dmgType: ep.type || ''
        });
      });

      return { extraDiceSum, extraDetails, extraDice3D, extraBreakdownItems };
    }

    function rollAttackChainItemByIndex(targetIdx) {
      if (character.tactical?.totalDefense) {
        showDiceTopToast({
          icon: '🛡️',
          title: 'Total Defense Active!',
          breakdown: 'You cannot attack this round while in Total Defense.',
          total: 'Attack Locked'
        });
        return;
      }

      if (window._combatOffenseMode === 'ranged') {
        const canShoot = consumeEquippedAmmunition(1);
        if (!canShoot) return;
      }

      const chain = computeCombatAttackChain(character);
      const item = chain[targetIdx] || chain[0];
      if (!item) return;
      if (item.weapon && item.weapon.isShieldBash) markShieldBashed();

      if (typeof consumeActionEconomy === 'function') {
        consumeActionEconomy('standard', item.weapon?.name || item.label || 'Single Attack');
      }

      const { noCritConfirm, maneuverCrit } = getCombatHouseRules(character);

      const evalResult = item.evalResult;
      const bonus = item.bonus;
      const d20 = Math.floor(Math.random() * 20) + 1;
      const diceToRoll3D = [{ type: 'd20', value: d20 }];

      const isThreat = (d20 >= evalResult.critMin);
      const isCrit = isThreat && noCritConfirm;
      const mult = isCrit ? evalResult.critMult : 1;
      const chargeMult = evalResult.chargeMultiplier || 1;
      const totalDiceMult = mult * chargeMult;

      let diceSides = 6;
      let diceCount = 1;
      const match = (evalResult.baseDice || item.weapon?.dice || '1d6').match(/(\d+)d(\d+)/i);
      if (match) {
        diceCount = parseInt(match[1]) || 1;
        diceSides = parseInt(match[2]) || 6;
      }

      const weaponRolls = [];
      let weaponRollSum = 0;
      for (let b = 0; b < diceCount * totalDiceMult; b++) {
        const r = Math.floor(Math.random() * diceSides) + 1;
        weaponRolls.push(r);
        weaponRollSum += r;
        diceToRoll3D.push({ type: 'd' + diceSides, value: r });
      }

      const activeMods = (character.tacticalRiders || []).filter(m => m.active);
      const precisionRule = character.houseRules?.precisionDamageRule || 'once_per_turn';
      const preRolledExtras = preRollAttackExtras(evalResult, activeMods, 0, isCrit, mult, maneuverCrit, precisionRule);
      preRolledExtras.extraDice3D.forEach(d => diceToRoll3D.push(d));

      const attackPlans = [{
        idx: targetIdx + 1,
        label: `${item.label} (${item.handLabel})`,
        hand: item.hand,
        badgeColor: item.badgeColor,
        d20,
        bonus,
        totalAtk: d20 + bonus,
        isThreat,
        isCrit,
        mult,
        chargeMult,
        baseDiceFormula: `${diceCount * totalDiceMult}d${diceSides}`,
        weaponRolls,
        weaponRollSum,
        flatDmg: (evalResult.chargeFlatDamage || evalResult.netFlatDamage) * mult,
        evalResult,
        preRolledExtras,
        breakdown: []
      }];

      const strikeManeuversUsed = [];
      let bladeOfBloodUsed = false;
      activeMods.forEach(m => {
        if (m.source === 'Maneuver') strikeManeuversUsed.push(m.name);
        if (m.name === 'Blade of Blood') bladeOfBloodUsed = true;
      });

      const onRollComplete = () => {
        renderAttackResults(attackPlans, evalResult, activeMods, maneuverCrit);
      };

      if (window.Dice3D && typeof Dice3D.roll === 'function') {
        try {
          Dice3D.roll(diceToRoll3D.slice(0, 12), onRollComplete);
        } catch (err) {
          onRollComplete();
        }
      } else {
        onRollComplete();
      }

      // Auto-expend strike maneuvers & Blade of Blood atomically via CharStore (undoable with Ctrl+Z)
      if (strikeManeuversUsed.length > 0 || bladeOfBloodUsed) {
        if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
          CharStore.dispatch({
            type: 'combat/expendAttackCosts',
            payload: { strikeManeuvers: strikeManeuversUsed, bladeOfBlood: bladeOfBloodUsed },
            meta: { label: strikeManeuversUsed.length > 0 ? `Expend ${strikeManeuversUsed.join(', ')}` : 'Expend Blade of Blood' }
          });
          renderAll({ skipRecompute: true });
        }
        if (strikeManeuversUsed.length > 0) {
          showDiceTopToast({
            icon: '⚡',
            title: 'Maneuver Expended!',
            breakdown: `${strikeManeuversUsed.join(', ')} executed with the strike and expended.`,
            total: 'Maneuver Expended'
          });
        }
      }
    }

    // [d20] 3D TACTICAL ROLL ATTACK (Full Attack Sequence)
    // PHB p.125: bashing loses the shield's AC bonus until your next action (the engine keeps it with Improved Shield Bash).
    function markShieldBashed() {
      if (character.tactical && character.tactical.shieldBashed) return;
      window.CharStore.dispatch({ type: 'combat/toggleTacticalMod', payload: { key: 'shieldBashed', value: true }, meta: { label: 'Shield Bash' } });
    }

    function rollFullAttackWith3D() {
      const chain = computeCombatAttackChain(character);
      if (!chain || chain.length === 0) return;
      if (chain.some(it => it && it.weapon && it.weapon.isShieldBash)) markShieldBashed();

      if (window._combatOffenseMode === 'ranged') {
        const canShoot = consumeEquippedAmmunition(chain.length);
        if (!canShoot) return;
      }

      const { noCritConfirm, maneuverCrit } = getCombatHouseRules(character);
      const activeMods = (character.tacticalRiders || []).filter(m => m.active);
      const precisionRule = character.houseRules?.precisionDamageRule || 'once_per_turn';

      const diceToRoll3D = [];
      const attackPlans = [];

      chain.forEach((item, idx) => {
        const evalResult = item.evalResult;
        const d20 = Math.floor(Math.random() * 20) + 1;
        diceToRoll3D.push({ type: 'd20', value: d20 });

        const isThreat = (d20 >= evalResult.critMin);
        const isCrit = isThreat && noCritConfirm;
        const mult = isCrit ? evalResult.critMult : 1;
        const chargeMult = evalResult.chargeMultiplier || 1;
        const totalDiceMult = mult * chargeMult;

        let diceSides = 6;
        let diceCount = 1;
        const match = (evalResult.baseDice || item.weapon?.dice || '1d6').match(/(\d+)d(\d+)/i);
        if (match) {
          diceCount = parseInt(match[1]) || 1;
          diceSides = parseInt(match[2]) || 6;
        }

        const weaponRolls = [];
        let weaponRollSum = 0;
        for (let b = 0; b < diceCount * totalDiceMult; b++) {
          const r = Math.floor(Math.random() * diceSides) + 1;
          weaponRolls.push(r);
          weaponRollSum += r;
          diceToRoll3D.push({ type: 'd' + diceSides, value: r });
        }

        const preRolledExtras = preRollAttackExtras(evalResult, activeMods, idx, isCrit, mult, maneuverCrit, precisionRule);
        preRolledExtras.extraDice3D.forEach(d => diceToRoll3D.push(d));

        attackPlans.push({
          idx: idx + 1,
          label: `${item.label} (${item.handLabel})`,
          hand: item.hand,
          badgeColor: item.badgeColor,
          d20,
          bonus: item.bonus,
          totalAtk: d20 + item.bonus,
          isThreat,
          isCrit,
          mult,
          chargeMult,
          baseDiceFormula: `${diceCount * totalDiceMult}d${diceSides}`,
          weaponRolls,
          weaponRollSum,
          flatDmg: (evalResult.chargeFlatDamage || evalResult.netFlatDamage) * mult,
          evalResult,
          preRolledExtras,
          breakdown: []
        });
      });

      const onRollComplete = () => {
        renderAttackResults(attackPlans, chain[0].evalResult, activeMods, maneuverCrit);
      };

      if (window.Dice3D && typeof Dice3D.roll === 'function') {
        try {
          Dice3D.roll(diceToRoll3D.slice(0, 14), onRollComplete);
        } catch (err) {
          onRollComplete();
        }
      } else {
        onRollComplete();
      }
    }

    function renderAttackResults(attackPlans, evalResult, activeMods, maneuverCrit, opts = {}) {
      const card = document.getElementById('attack-results-card');
      const summaryGrid = document.getElementById('result-summary-grid');
      if (card) {
        card.classList.remove('hidden');
        const iconEl = document.getElementById('result-card-icon');
        if (iconEl) iconEl.textContent = opts.icon || '⚔️';
        const titleEl = document.getElementById('result-card-title');
        if (titleEl) titleEl.textContent = opts.title || 'Attack Resolution';
        const subEl = document.getElementById('result-card-subtitle');
        if (subEl) subEl.textContent = 'Result card stays open until dismissed.';
        const grandLabel = document.getElementById('result-grand-total-label');
        if (grandLabel) grandLabel.textContent = opts.grandLabel || 'Total Potential Damage:';
        if (summaryGrid) summaryGrid.innerHTML = '';
      }

      const activeList = Array.isArray(activeMods) ? activeMods : [];
      const activeModKeys = new Set(activeList.map(m => String(m?.name || '').toLowerCase().trim()).filter(Boolean));
      const hasSneakRider = activeList.some(m => {
        const n = String(m?.name || '').toLowerCase();
        return n.includes('sneak') || n.includes('skirmish');
      });
      const precisionRule = character.houseRules?.precisionDamageRule || 'once_per_turn';

      let grandTotalDmg = 0;
      const strikeSummaries = [];

      attackPlans.forEach((atk, planIdx) => {
        const atkEval = atk.evalResult || evalResult || null;
        const pre = atk.preRolledExtras || preRollAttackExtras(atkEval, activeList, planIdx, Boolean(atk.isCrit), Number(atk.mult) || 1, maneuverCrit, precisionRule);
        const extraDiceSum = pre.extraDiceSum;
        const extraDetails = pre.extraDetails;
        const extraBreakdownItems = pre.extraBreakdownItems || [];

        const totalAttackDmg = atk.weaponRollSum + atk.flatDmg + extraDiceSum;
        grandTotalDmg += totalAttackDmg;

        // Build structured itemized attack & damage breakdown for collapsible Latest Resolution rows
        const atkParts = [{ label: 'd20', value: atk.d20 }];
        const appliedAtk = Array.isArray(atkEval?.attackBonusItems)
          ? atkEval.attackBonusItems.filter(it => it && it.applied !== false && Number(it.val))
          : [];
        if (appliedAtk.length > 0) {
          let sumApplied = 0;
          appliedAtk.forEach(it => {
            const v = Number(it.val) || 0;
            sumApplied += v;
            atkParts.push({ label: it.source || it.type || 'Bonus', value: v });
          });
          const iterDelta = (Number(atk.bonus) || 0) - sumApplied;
          if (iterDelta !== 0) {
            atkParts.push({ label: 'Iterative / Mode', value: iterDelta });
          }
        } else if (Number(atk.bonus)) {
          atkParts.push({ label: 'Attack Bonus', value: Number(atk.bonus) || 0 });
        }

        const dmgMult = Math.max(1, Number(atk.mult) || 1);
        const dmgParts = [{
          label: `Base ${atk.baseDiceFormula || atkEval?.baseDice || 'Dice'}`,
          rolls: Array.isArray(atk.weaponRolls) ? atk.weaponRolls : [],
          value: atk.weaponRollSum,
          dmgType: atkEval?.damageType || ''
        }];
        const appliedDmg = Array.isArray(atkEval?.damageBonusItems)
          ? atkEval.damageBonusItems.filter(it => it && it.applied !== false && Number(it.val))
          : [];
        if (appliedDmg.length > 0) {
          let sumFlat = 0;
          appliedDmg.forEach(it => {
            const v = (Number(it.val) || 0) * dmgMult;
            sumFlat += v;
            dmgParts.push({ label: (it.source || it.type || 'Bonus') + (dmgMult > 1 ? ` ×${dmgMult}` : ''), value: v });
          });
          const flatDiff = (Number(atk.flatDmg) || 0) - sumFlat;
          if (flatDiff !== 0) dmgParts.push({ label: 'Tactical / Other', value: flatDiff });
        } else if (Number(atk.flatDmg)) {
          dmgParts.push({ label: 'Flat Modifiers', value: Number(atk.flatDmg) || 0 });
        }
        extraBreakdownItems.forEach(eb => {
          dmgParts.push({
            label: `${eb.label} ${eb.formula}`,
            rolls: eb.rolls || [],
            value: eb.total,
            dmgType: eb.dmgType || ''
          });
        });

        strikeSummaries.push({
          idx: atk.idx,
          label: atk.label || `Strike ${atk.idx}`,
          d20: atk.d20,
          totalAtk: atk.totalAtk,
          isCrit: Boolean(atk.isCrit),
          isThreat: Boolean(atk.isThreat),
          damage: totalAttackDmg,
          weaponDmg: atk.weaponRollSum + atk.flatDmg,
          extraDetails: extraDetails.slice(),
          attackParts: atkParts,
          dmgBreakdownParts: dmgParts
        });

        if (summaryGrid) {
          const div = document.createElement('div');
          let borderClass = 'border-slate-700 bg-slate-900';
          let tagBadge = '<span class="text-[10px] px-1.5 py-0.5 rounded bg-amber-950/60 text-amber-300 border border-amber-600/50 font-bold">Main Hand</span>';

          if (atk.badgeColor === 'cyan') {
            borderClass = 'border-cyan-800/60 bg-cyan-950/20';
            tagBadge = '<span class="text-[10px] px-1.5 py-0.5 rounded bg-cyan-950/60 text-cyan-300 border border-cyan-600/50 font-bold">Off-Hand</span>';
          } else if (atk.badgeColor === 'purple') {
            borderClass = 'border-purple-800/60 bg-purple-950/20';
            tagBadge = '<span class="text-[10px] px-1.5 py-0.5 rounded bg-purple-950/60 text-purple-300 border border-purple-600/50 font-bold">Flurry</span>';
          }

          if (atk.isCrit) {
            borderClass = 'bg-rose-950/40 border-rose-500';
          }

          div.className = `p-3 rounded-lg border ${borderClass}`;
          div.innerHTML = `
            <div class="flex justify-between items-center mb-1">
              <div class="flex items-center gap-1.5">
                <span class="font-bold text-white">${UI.escapeHtml(atk.label || ('Strike ' + atk.idx))}</span>
                ${tagBadge}
              </div>
              ${atk.isCrit ? '<span class="badge bg-rose-600 text-white animate-pulse inline-flex items-center gap-1">' + getD20IconSvg('w-3.5 h-3.5') + '<span>CRITICAL</span></span>' : (atk.d20 === 20 ? '<span class="badge bg-amber-500 text-black">NAT 20</span>' : '')}
            </div>
            <div class="flex justify-between items-baseline font-mono border-t border-slate-800 pt-1.5 mt-1">
              <span class="text-xs text-slate-400">Atk: <strong class="${atk.badgeColor === 'cyan' ? 'text-cyan-400' : (atk.badgeColor === 'amber' ? 'text-amber-400' : 'text-emerald-400')} text-base">${atk.totalAtk >= 0 ? '+' : ''}${atk.totalAtk}</strong> (d20:${atk.d20})</span>
              <span class="text-xs text-slate-400">DMG: <strong class="text-rose-400 text-base">${totalAttackDmg}</strong></span>
            </div>
            <div class="text-[10px] text-amber-300 truncate mt-1">Weapon: ${atk.weaponRollSum + atk.flatDmg} ${extraDetails.length ? '• ' + extraDetails.join(', ') : ''}</div>
          `;
          summaryGrid.appendChild(div);
        }
      });

      if (card) {
        const grandTotalEl = document.getElementById('result-grand-total-damage');
        if (grandTotalEl) grandTotalEl.textContent = grandTotalDmg + ' HP';
        if (!_isCalmCombatOwned()) {
          card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      }

      const rollTitle = opts.rollTitle || (attackPlans.length === 1 ? (attackPlans[0].label || 'Attack Roll') : 'Full Attack Resolution');
      const rollFormula = attackPlans.map(a => `${a.idx}. Atk: ${a.totalAtk}`).join(' | ');
      const rollBreakdown = strikeSummaries.map(s => `${s.idx}. Atk ${s.totalAtk >= 0 ? '+' : ''}${s.totalAtk} (d20:${s.d20}${s.isCrit ? ' CRIT' : ''}) -> ${s.damage} Dmg${s.extraDetails.length ? ` [${s.extraDetails.join(', ')}]` : ''}`).join(' • ');
      const anyCrit = attackPlans.some(a => a.isCrit);

      // Add to dice history and trigger top toast notification
      addDiceHistoryEntry({
        icon: opts.icon || '⚔️',
        title: rollTitle,
        formula: rollFormula,
        breakdown: rollBreakdown,
        total: `${grandTotalDmg} Damage`,
        isCrit: anyCrit
      });

      if (window.Sheet && window.Sheet.results && typeof window.Sheet.results.publish === 'function') {
        window.Sheet.results.publish({
          kind: opts.kind || 'attack',
          title: rollTitle,
          summary: `${grandTotalDmg} HP Damage`,
          total: `${grandTotalDmg} Dmg`,
          isCrit: anyCrit,
          formula: rollFormula,
          breakdown: rollBreakdown,
          strikes: strikeSummaries
        });
      }
    }

    function dismissAttackResult() {
      const card = document.getElementById('attack-results-card');
      if (card) card.classList.add('hidden');
    }

    // ====================================================
    // ⚔️ TACTICAL COMBAT COCKPIT ENGINE (3-COLUMN DASHBOARD)
    // ====================================================
    window.combatDrawerExpanded = { offense: false, defense: false, offense_melee: false, offense_ranged: false, offense_spell: false, spell_control: false, spell_support: false };
    window.combatPinReorderMode = { offense: false, defense: false, offense_melee: false, offense_ranged: false, offense_spell: false, spell_control: false, spell_support: false };
    window.pendingCombatPinItem = null;
    window.currentActivePinModal = null;

    // --- PIN DRAWER ROUTING & CATEGORIZATION MOTORU ---
    function resolvePinTarget(pin) {
      if (!pin) return 'offense_melee';
      if (pin.pinTarget && pin.pinTarget !== 'auto') {
        if (['offense_melee', 'offense_ranged', 'offense_spell', 'spell_control', 'spell_support', 'defense', 'combat_skills'].includes(pin.pinTarget)) {
          return pin.pinTarget;
        }
      }

      const name = (pin.name || '').toLowerCase().trim();
      const desc = (pin.desc || pin.benefit || pin.notes || '').toLowerCase();
      const fullText = name + ' ' + desc;
      const dbItem = typeof findMasterItem === 'function' ? findMasterItem(pin.name) : null;
      const attackType = pin.attackType || dbItem?.attackType || '';
      const combatScope = pin.combatScope || dbItem?.combatScope || '';
      const sourceType = pin.sourceType || pin.type || dbItem?.type || '';

      // 0. Skills always route to Combat Skills (1-click d20 roller)
      if (sourceType === 'Skill' || pin.category === 'combat_skills' || pin.action === 'Check') {
        return 'combat_skills';
      }
      if ((character?.skills || []).some(sk => sk && sk.name && sk.name.toLowerCase().trim() === name)) {
        return 'combat_skills';
      }

      // Direct category override
      if (pin.category === 'spell_control') return 'spell_control';
      if (pin.category === 'spell_support') return 'spell_support';
      if (pin.category === 'offense_spell') return 'offense_spell';

      // GENERAL ARCHITECTURAL RULE (Offense vs Defense Routing):
      // Stances, maneuvers, feats, or abilities whose primary identity is offensive damage or attack,
      // but which inflict an AC/Defense penalty (e.g., -2 AC, -4 AC, penalty to AC), are OFFENSE abilities, NOT defense abilities,
      // unless they provide a genuine positive defensive benefit (positive AC bonus, dodge, saving throws, shield, counter reaction).
      const hasOffenseIdentity = /(damage|\+\d+d\d+|\bmelee\b|strike|attack\b|weapon)/i.test(fullText) ||
                                 attackType === 'weapon_buff' ||
                                 ((sourceType === 'Stance' || sourceType === 'Maneuver') && /(damage|\+\d+d\d+|strike|slash|pierce|bludgeon)/i.test(fullText));
      const hasAcPenaltyOnly = /(-\d+\s*(?:to\s*)?ac\b|penalty to ac)/i.test(fullText) &&
                               !/(\+\d+\s*(?:to\s*)?(?:ac|dodge|armor|shield|deflect)|counter|\bblock\b|\bwall of blades\b|\broots of the mountain\b|\bpearl of black doubt\b|\biron heart focus\b)/i.test(fullText);

      // If it's an offensive ability with AC penalty (e.g., Punishing Stance), route strictly to offense_melee
      if (hasOffenseIdentity && hasAcPenaltyOnly) {
        return 'offense_melee';
      }

      // 1. Spells Classification (Offense / Control / Support / Melee Weapon Buff)
      if (sourceType === 'Spell' || dbItem?.type === 'Spell') {
        if (attackType === 'weapon_buff' || /(blade of blood|keen edge|holy sword|magic weapon|align weapon)/i.test(name)) {
          return 'offense_melee';
        }
        return typeof classifySpellRole === 'function' ? classifySpellRole(pin) : 'offense_spell';
      }

      // 2. Defense checks
      if (combatScope === 'defense' || pin.category === 'defense') return 'defense';
      if (!hasAcPenaltyOnly && /(shield|armor|ac\b|defense|dodge|deflect|resist|ward|saving throw|save\b|counter|wall of blades|shield block|roots of the mountain)/i.test(fullText)) {
        if (!/(acid arrow|scorching ray|fireball|ray of frost|disintegrate|magic missile|blade of blood)/i.test(name)) {
          return 'defense';
        }
      }

      // 3. Spell-like attack types
      if (attackType === 'ranged_touch' || attackType === 'spell_auto' || attackType === 'saving_throw') {
        return typeof classifySpellRole === 'function' ? classifySpellRole(pin) : 'offense_spell';
      }

      // 4. Ranged checks
      if (attackType === 'ammunition' || combatScope === 'ranged' || sourceType === 'Ammunition' || dbItem?.type === 'Ammunition') {
        return 'offense_ranged';
      }
      if (/(arrow|bow\b|crossbow|sling|dart|shuriken|point blank|precise shot|rapid shot|many shot|far shot|enhance arrow)/i.test(name)) {
        if (!/(acid arrow)/i.test(name)) {
          return 'offense_ranged';
        }
      }

      // 5. Melee checks (Maneuver, Stance, Melee Touch, Weapon Buff)
      if (attackType === 'melee_touch' || attackType === 'weapon_buff') {
        return 'offense_melee';
      }
      if (sourceType === 'Maneuver' || sourceType === 'Stance') {
        return 'offense_melee';
      }

      return 'offense_melee';
    }

    function getAllCombatPins() {
      if (!character) return [];
      if (!character.combatPins) character.combatPins = { offense_melee: [], offense_ranged: [], offense_spell: [], spell_control: [], spell_support: [], defense: [], combat_skills: [] };
      const all = [];
      const seenNames = new Set();
      const keys = ['offense_melee', 'offense_ranged', 'offense_spell', 'spell_control', 'spell_support', 'defense', 'combat_skills', 'offense'];
      keys.forEach(k => {
        (character.combatPins[k] || []).forEach(p => {
          if (!p || !p.name) return;
          const lower = p.name.toLowerCase().trim();
          if (!seenNames.has(lower)) {
            seenNames.add(lower);
            all.push(p);
          }
        });
      });
      return all;
    }

    function getPinsForDrawer(drawerKey) {
      const all = getAllCombatPins();
      return all.filter(p => resolvePinTarget(p) === drawerKey);
    }

    function changePinTargetDirect(pinName, newTarget) {
      if (!character) return;
      const all = getAllCombatPins();
      const cleanTarget = String(pinName).toLowerCase().trim();
      const pin = all.find(p => (p.name || '').toLowerCase().trim() === cleanTarget);
      if (!pin) return;

      pin.pinTarget = newTarget;

      const targetBuckets = { offense_melee: [], offense_ranged: [], offense_spell: [], spell_control: [], spell_support: [], defense: [], combat_skills: [] };
      all.forEach(p => {
        const t = resolvePinTarget(p);
        if (!targetBuckets[t]) targetBuckets[t] = [];
        targetBuckets[t].push(p);
      });
      character.combatPins = targetBuckets;

      saveStateToStorage(true);
      try { renderOffenseModifiersGrid(); } catch (e) { reportError('char_combat:changePinTargetDirect', e); }
      try { if (typeof renderRangedModifiersGrid === 'function') renderRangedModifiersGrid(); } catch (e) { reportError('char_combat:changePinTargetDirect', e); }
      try { if (typeof renderCombatSkillsCard === 'function') renderCombatSkillsCard(); } catch (e) { reportError('char_combat:changePinTargetDirect', e); }
      ['offense_spell', 'spell_control', 'spell_support', 'defense'].forEach(cat => {
        try { renderCombatPins(cat); } catch (e) { reportError('char_combat:changePinTargetDirect', e); }
      });
      try { if (typeof renderSpellTacticalModifiers === 'function') renderSpellTacticalModifiers(); } catch (e) { reportError('char_combat:changePinTargetDirect', e); }
      try { if (typeof recalculateCombatSpell === 'function') recalculateCombatSpell(); } catch (e) { reportError('char_combat:changePinTargetDirect', e); }

      const labelMap = {
        auto: '🎯 Auto (Rule Engine)',
        offense_spell: '⚔️ Spell: Offense',
        spell_control: '🕸️ Spell: Control',
        spell_support: '✨ Spell: Support',
        offense_melee: '⚔️ Physical: Melee',
        offense_ranged: '🏹 Physical: Ranged',
        defense: '🛡️ Physical: Defense',
        combat_skills: '🎯 Combat Skills'
      };
      showDiceTopToast({
        icon: '📌',
        title: 'Drawer Reassigned',
        breakdown: `"${pin.name}" moved to ${labelMap[newTarget] || newTarget}.`,
        total: 'Moved'
      });
    }

    function onPinModalDrawerChange() {
      const select = document.getElementById('pin-modal-drawer-select');
      if (!select || !window.currentActivePinModal) return;
      changePinTargetDirect(window.currentActivePinModal.name, select.value);
    }

    function removeCombatPinByName(pinName) {
      if (!character || !character.combatPins) return;
      const clean = (pinName || '').toLowerCase().trim();
      ['offense_melee', 'offense_ranged', 'offense_spell', 'spell_control', 'spell_support', 'defense', 'combat_skills', 'offense'].forEach(k => {
        if (Array.isArray(character.combatPins[k])) {
          character.combatPins[k] = character.combatPins[k].filter(p => (p.name || '').toLowerCase().trim() !== clean);
        }
      });
      if (Array.isArray(character.tacticalRiders)) {
        character.tacticalRiders = character.tacticalRiders.filter(m => !m || !m.name || m.name.toLowerCase().trim() !== clean);
      }
    }

    // --- SPELL TOUCH ATTACK ROLLER (BAB + DEX/STR vs TOUCH AC + DAMAGE) ---
    function rollSpellTouchAttack(spellOrIdx) {
      let s = null;
      if (typeof spellOrIdx === 'number' || (!isNaN(spellOrIdx) && typeof spellOrIdx === 'string' && /^\d+$/.test(spellOrIdx))) {
        s = character?.spellcasting?.knownSpells?.[parseInt(spellOrIdx, 10)];
      } else if (typeof spellOrIdx === 'object' && spellOrIdx !== null) {
        s = spellOrIdx;
      } else if (typeof spellOrIdx === 'string') {
        const clean = spellOrIdx.toLowerCase().trim();
        s = (character?.spellcasting?.knownSpells || []).find(sp => (sp.name || '').toLowerCase().trim() === clean)
          || (typeof findMasterItem === 'function' ? findMasterItem(spellOrIdx) : null)
          || { name: spellOrIdx };
      }
      if (!s) return;

      const dbItem = typeof findMasterItem === 'function' ? findMasterItem(s.name) : null;
      const attackType = s.attackType || dbItem?.attackType || 'ranged_touch';
      const isRanged = attackType === 'ranged_touch';

      const bab = Number(character.bab) || 0;
      const dexMod = RuleEngine ? RuleEngine.getAbilityMod(character.abilities?.dex || 10) : 0;
      const strMod = RuleEngine ? RuleEngine.getAbilityMod(character.abilities?.str || 10) : 0;
      // Same attack pipeline as weapons: buffs, conditions, Point Blank Shot, Weapon Focus (ray), RAW stacking.
      const touchAtkEval = (RuleEngine && typeof RuleEngine.evaluateTouchAttack === 'function')
        ? RuleEngine.evaluateTouchAttack(character, { attackKind: isRanged ? 'ranged-touch' : 'melee-touch', name: s.name })
        : null;
      const touchAtkBonus = touchAtkEval ? touchAtkEval.total : (isRanged ? (bab + dexMod) : (bab + strMod));

      const d20 = Math.floor(Math.random() * 20) + 1;
      const totalAtk = d20 + touchAtkBonus;
      const isCrit = d20 === 20;

      const { cl } = typeof getCasterInfo === 'function' ? getCasterInfo() : { cl: 1 };
      const dmgExpr = typeof resolveSpellEffectiveFormula === 'function' ? resolveSpellEffectiveFormula(s, cl) : (s.dice || s.damageDice || (dbItem && dbItem.dice) || '');

      let diceSides = 6;
      let diceCount = 0;
      const rolls = [];
      let dmgSum = 0;

      if (dmgExpr) {
        const match = String(dmgExpr).match(/^(\d+)d(\d+)(?:\s*([+-])\s*(\d+))?$/i);
        if (match) {
          diceCount = parseInt(match[1], 10) || 1;
          diceSides = parseInt(match[2], 10) || 6;
          const sign = match[3] || '+';
          const mod = match[4] ? parseInt(match[4], 10) * (sign === '-' ? -1 : 1) : 0;
          for (let i = 0; i < diceCount; i++) {
            const r = Math.floor(Math.random() * diceSides) + 1;
            rolls.push(r);
            dmgSum += r;
          }
          dmgSum += mod;
        }
      }

      const dice3dList = [{ type: 'd20', value: d20 }];
      rolls.forEach(r => {
        if (dice3dList.length < 6) dice3dList.push({ type: 'd' + diceSides, value: r });
      });

      const onDone = () => {
        const critText = isCrit ? ' 💥 CRITICAL THREAT! (20/x2)' : '';
        const typeLabel = isRanged ? 'Ranged Touch Attack' : 'Melee Touch Attack';
        const dmgText = dmgExpr ? ` • Damage: ${dmgSum} (${dmgExpr} [${rolls.join('+')}])` : '';

        showDiceTopToast({
          icon: '⚡',
          title: `${s.name} - ${typeLabel}`,
          breakdown: `Touch Attack: d20 [${d20}] ${touchAtkBonus >= 0 ? '+' : '-'} ${Math.abs(touchAtkBonus)} = ${totalAtk} (vs. Target Touch AC)${touchAtkEval && touchAtkEval.breakdown ? ` [${touchAtkEval.breakdown}]` : ''}${critText}${dmgText}`,
          total: `${totalAtk} Touch Attack`
        });

        addDiceHistoryEntry({
          icon: '⚡',
          title: `${s.name} Touch Attack`,
          formula: `d20${touchAtkBonus >= 0 ? '+' : ''}${touchAtkBonus}${dmgExpr ? ` & ${dmgExpr}` : ''}`,
          breakdown: `Atk: ${totalAtk} (d20:${d20})${dmgText}`,
          total: `${totalAtk} to Hit`
        });
      };

      if (window.Dice3D && typeof Dice3D.roll === 'function') {
        try {
          Dice3D.roll(dice3dList, onDone);
        } catch (e) {
          onDone();
        }
      } else {
        onDone();
      }
    }

    // --- AUTOMATED COMBAT PINS SYNCHRONIZATION ---
    // Readied maneuvers, known stances, equipped items with active abilities route automatically.
    function syncAutomatedCombatPins(char) {
      if (!char) return;
      if (!char.combatPins) char.combatPins = { offense_melee: [], offense_ranged: [], offense_spell: [], spell_control: [], spell_support: [], defense: [], combat_skills: [] };
      if (!char.combatPins.offense_melee) char.combatPins.offense_melee = [];
      if (!char.combatPins.offense_ranged) char.combatPins.offense_ranged = [];
      if (!char.combatPins.offense_spell) char.combatPins.offense_spell = [];
      if (!char.combatPins.spell_control) char.combatPins.spell_control = [];
      if (!char.combatPins.spell_support) char.combatPins.spell_support = [];
      if (!char.combatPins.defense) char.combatPins.defense = [];
      if (!char.combatPins.combat_skills) char.combatPins.combat_skills = [];

      // Migrate any Skill pins that were previously routed into offense_melee or other drawers into combat_skills
      ['offense_melee', 'offense_ranged', 'offense_spell', 'spell_control', 'spell_support', 'defense'].forEach(cat => {
        if (!Array.isArray(char.combatPins[cat])) return;
        const keep = [];
        char.combatPins[cat].forEach(p => {
          if (!p || !p.name) return;
          const pNameLower = p.name.toLowerCase().trim();
          const isSkill = p.sourceType === 'Skill' || p.type === 'Skill' || p.action === 'Check' ||
            (char.skills || []).some(sk => sk && sk.name && sk.name.toLowerCase().trim() === pNameLower);
          if (isSkill) {
            p.pinTarget = 'combat_skills';
            p.sourceType = 'Skill';
            if (!char.combatPins.combat_skills.some(existing => (existing.name || '').toLowerCase().trim() === pNameLower)) {
              char.combatPins.combat_skills.push(p);
            }
          } else {
            keep.push(p);
          }
        });
        char.combatPins[cat] = keep;
      });

      // Migration: Clean up or migrate any legacy utility/offense pins
      if (Array.isArray(char.combatPins.utility) && char.combatPins.utility.length > 0) {
        char.combatPins.utility.forEach(pin => {
          if (!pin || !pin.name) return;
          const isConsumable = pin.sourceType === 'Consumable' || /potion|scroll|wand/i.test(pin.name);
          if (!isConsumable) {
            const targetCat = resolvePinTarget(pin);
            if (!char.combatPins[targetCat].some(p => (p.name || '').toLowerCase() === (pin.name || '').toLowerCase())) {
              char.combatPins[targetCat].push(pin);
            }
          }
        });
        delete char.combatPins.utility;
      }

      if (Array.isArray(char.combatPins.offense) && char.combatPins.offense.length > 0) {
        char.combatPins.offense.forEach(pin => {
          if (!pin || !pin.name) return;
          const target = resolvePinTarget(pin);
          if (!char.combatPins[target]) char.combatPins[target] = [];
          if (!char.combatPins[target].some(p => (p.name || '').toLowerCase() === (pin.name || '').toLowerCase())) {
            char.combatPins[target].push(pin);
          }
        });
        delete char.combatPins.offense;
      }

      // Helper: detect active ability or spell effect in an equipped item
      function inspectItemActiveAbility(item) {
        if (!item || !item.name || item.name === '-') return null;
        const name = (item.name || '').toLowerCase();
        const desc = (item.desc || item.benefit || item.description || '').toLowerCase();
        const fullText = name + ' ' + desc;

        const hasDailyCharges = item.dailyCharges || (item.charges !== undefined && item.charges !== null && item.charges > 0) || (item.maxCharges && item.maxCharges > 0);
        const mentionsActivation = /(\d+)\s*\/\s*day|per day|command word|use-activated|at will|casts?\b|activat/i.test(fullText);
        const mentionsSpellOrPower = /(fireball|lightning bolt|magic missile|scorching ray|cure|heal|shield|dimension door|teleport|haste|invisibility|fly|true seeing|blur|mirror image|barkskin|protection from|flame blade|flaming|frost|shock|shocking grasp|vampiric touch|cone of cold|disintegrate|chain lightning|sound burst)/i.test(fullText);

        const isPurePassiveStat = /^(cloak of resistance|belt of giant strength|ring of protection|amulet of natural armor|bracers of armor|headband of intellect|periapt of wisdom|gloves of dexterity)/i.test(name.trim());
        if (isPurePassiveStat && !hasDailyCharges && !mentionsActivation) {
          return null;
        }

        const isActive = hasDailyCharges || mentionsActivation || mentionsSpellOrPower;
        if (!isActive) return null;

        const isDefense = /(shield|protection|resist|saving|counter|ac\b|dodge|deflect|ward|barrier|fortification|displacement|stoneskin|endure)/i.test(fullText);
        const isRanged = /(arrow|bow|crossbow|sling|dart|shuriken|quiver)/i.test(fullText);
        const isSpellAtk = /(acid arrow|scorching ray|fireball|ray of frost|magic missile|disintegrate|orb of|lightning bolt)/i.test(fullText);

        let cat = isDefense ? 'defense' : (isSpellAtk ? 'offense_spell' : (isRanged ? 'offense_ranged' : 'offense_melee'));

        const dmgExpr = typeof findDiceExpression === 'function' ? findDiceExpression(item.desc || item.benefit || '') : '';
        let badge = dmgExpr || '';
        if (!badge) {
          if (hasDailyCharges) {
            badge = `${item.charges || item.dailyCharges}/day`;
          } else {
            badge = item.category || 'Active';
          }
        }

        return {
          isActive: true,
          category: cat,
          badge: badge,
          action: 'Standard',
          desc: item.desc || item.benefit || 'Equipped item active property.'
        };
      }

      // 1. Gather all current target auto-items
      const currentAutoPins = [];

      // A. Readied maneuvers
      const readiedManeuvers = char.tomeOfBattle?.readiedManeuvers || [];
      readiedManeuvers.forEach(m => {
        if (!m || !m.name) return;
        const mName = (m.name || '').toLowerCase();
        const mDesc = (m.notes || m.benefit || '').toLowerCase();
        const mDisc = (m.discipline || '').toLowerCase();
        const mAction = (m.action || 'Standard').toLowerCase();
        const fullText = mName + ' ' + mDesc + ' ' + mDisc;

        let cat = 'offense_melee';
        if (mDisc.includes('setting sun') || mAction.includes('immediate') || /(counter|block|wall of blades|shield|save|ac\b|dodge|defense|mind over body|moment of perfect mind|action before thought|iron heart focus)/i.test(fullText)) {
          cat = 'defense';
        }

        const dmgExpr = (Array.isArray(m.effects) && m.effects.find(e => e && e.type === 'roll' && (!e.kind || e.kind === 'Damage'))?.dice) || m.damageDice || (typeof findDiceExpression === 'function' ? findDiceExpression(m.notes || m.benefit) : '');
        currentAutoPins.push({
          autoKey: `maneuver_${m.name.toLowerCase()}`,
          autoType: 'readied_maneuver',
          category: cat,
          name: m.name,
          sourceType: 'Maneuver',
          action: m.action || 'Standard',
          badge: dmgExpr || m.discipline || 'Maneuver',
          desc: m.notes || m.benefit || ''
        });
      });

      // B. Known stances
      const stancesKnown = char.tomeOfBattle?.stancesKnown || [];
      stancesKnown.forEach(st => {
        if (!st || !st.name) return;
        const stName = (st.name || '').toLowerCase();
        const stDesc = (st.benefit || '').toLowerCase();
        const fullText = stName + ' ' + stDesc;

        let cat = 'offense_melee';
        const hasPositiveDef = /(\+\d+\s*(?:to\s*)?(?:ac|dodge|armor|shield|deflect)|counter|\bblock\b|roots of the mountain|bolstering|clarity|pearl of black doubt|iron heart focus)/i.test(fullText);
        const hasAcPenaltyOnly = /(-\d+\s*(?:to\s*)?ac\b|penalty to ac)/i.test(fullText) && !hasPositiveDef;

        if (!hasAcPenaltyOnly && (hasPositiveDef || /(dodge|defense|saving throw|save\b|shield)/i.test(fullText))) {
          cat = 'defense';
        }

        const dmgExpr = (Array.isArray(st.effects) && st.effects.find(e => e && e.type === 'roll' && (!e.kind || e.kind === 'Damage'))?.dice) || st.damageDice || (typeof findDiceExpression === 'function' ? findDiceExpression(st.benefit) : '');
        currentAutoPins.push({
          autoKey: `stance_${st.name.toLowerCase()}`,
          autoType: 'known_stance',
          category: cat,
          name: st.name,
          sourceType: 'Stance',
          action: 'Swift',
          badge: dmgExpr || 'Stance',
          desc: st.benefit || ''
        });
      });

      // C. Equipped items with active abilities
      if (char.bodySlots) {
        Object.entries(char.bodySlots).forEach(([slotKey, item]) => {
          const activeData = inspectItemActiveAbility(item);
          if (activeData) {
            currentAutoPins.push({
              autoKey: `equipped_${slotKey}_${item.name.toLowerCase()}`,
              autoType: 'equipped_item',
              category: activeData.category,
              name: item.name,
              sourceType: item.category || 'Item',
              action: activeData.action,
              badge: activeData.badge,
              desc: activeData.desc
            });
          }
        });
      }

      // D. Belt items from gearPool
      if (Array.isArray(char.gearPool)) {
        char.gearPool.filter(g => g && g.isBelt && !g.isEquipped && g.category !== 'Consumable' && !/potion|scroll|wand/i.test(g.name || '')).forEach(item => {
          const name = (item.name || '').toLowerCase();
          const desc = (item.desc || '').toLowerCase();
          const fullText = name + ' ' + desc;

          let cat = /(shield|barkskin|armor|defense|protection|dodge|save|resist)/i.test(fullText) ? 'defense' : 'offense_melee';
          const badge = item.qty ? `${item.qty} Left` : (item.category || 'Belt');
          currentAutoPins.push({
            autoKey: `belt_${item.id || item.name.toLowerCase()}`,
            autoType: 'belt_item',
            category: cat,
            name: item.name,
            sourceType: item.category || 'Item',
            action: 'Standard',
            badge: badge,
            desc: item.desc || 'Quick-access belt item.'
          });
        });
      }

      // E. Special Abilities (Monster breath weapons, active offensive strikes, fear aura, counters)
      if (Array.isArray(char.specialAbilities)) {
        char.specialAbilities.forEach(a => {
          if (!a || !a.name) return;
          const aName = (a.name || '').toLowerCase();
          const aBenefit = (a.benefit || a.desc || '').toLowerCase();
          const fullText = aName + ' ' + aBenefit;

          // Exclude pure passive DR/SR from attack pin drawers (they are displayed in special defense card)
          const isPureDrSr = /^(damage reduction|spell resistance)\s*\d+/i.test(aName.trim()) && !/breath|attack|aura|burst/i.test(fullText);
          if (isPureDrSr) return;

          const isBreath = /breath weapon|cone of|line of/i.test(fullText);
          const isAttack = isBreath || /gaze|frightful|fear|swallow|rend|constrict|trample|pounce|rake|poison|spit|tail sweep|crush|roar|smite/i.test(fullText);
          const isDefensive = /aura|ward|counter|shield|resistance|immunity|fortification/i.test(fullText) && !isBreath && !isAttack;

          if (isAttack || isDefensive) {
            let cat = isDefensive ? 'defense' : (isBreath ? 'offense_melee' : 'offense_melee');
            if (/ranged|ray|bolt|spit/i.test(fullText) && !isBreath) cat = 'offense_ranged';

            const dmgExpr = typeof findDiceExpression === 'function' ? findDiceExpression(a.benefit || a.desc || '') : '';
            const badge = dmgExpr || (a.type ? `[${a.type}]` : 'Special');

            currentAutoPins.push({
              autoKey: `special_${a.name.toLowerCase().replace(/[^a-z0-9]/g, '_')}`,
              autoType: 'special_ability',
              category: cat,
              name: a.name,
              sourceType: a.type ? `Special Ability (${a.type})` : 'Special Ability',
              action: isBreath ? 'Standard' : (a.action || 'Standard'),
              badge: badge,
              desc: a.benefit || a.desc || ''
            });
          }
        });
      }

      // Seamlessly tag existing pins matching current auto-pins if they don't have autoType yet
      const allCategories = ['offense_melee', 'offense_ranged', 'offense_spell', 'spell_control', 'spell_support', 'defense', 'offense'];
      currentAutoPins.forEach(autoPin => {
        if (!autoPin || !autoPin.name) return;
        const autoNameLower = (autoPin.name || '').toLowerCase();
        allCategories.forEach(c => {
          const match = (char.combatPins[c] || []).find(p => (p && p.name ? p.name : '').toLowerCase() === autoNameLower);
          if (match && !match.autoType) {
            match.autoType = autoPin.autoType;
            match.autoKey = autoPin.autoKey;
            if (!match.badge && autoPin.badge) match.badge = autoPin.badge;
          }
        });
      });

      // 2. Reconcile with character.combatPins:
      // Remove outdated auto-pins that no longer match any current auto-item
      const validAutoKeys = new Set(currentAutoPins.map(p => p.autoKey));
      allCategories.forEach(c => {
        if (Array.isArray(char.combatPins[c])) {
          char.combatPins[c] = char.combatPins[c].filter(p => {
            if (!p) return false;
            if (!p.autoType) return true; // Keep manual pins
            return validAutoKeys.has(p.autoKey);
          });
        }
      });

      // 3. Migrate auto-pins to updated category if not manually overridden by user
      currentAutoPins.forEach(autoPin => {
        if (!autoPin || !autoPin.name) return;
        const autoNameLower = (autoPin.name || '').toLowerCase();
        allCategories.forEach(c => {
          if (c !== autoPin.category && Array.isArray(char.combatPins[c])) {
            const wrongIdx = char.combatPins[c].findIndex(p => p && p.autoType && (p.name || '').toLowerCase() === autoNameLower && (!p.pinTarget || p.pinTarget === 'auto'));
            if (wrongIdx !== -1) {
              const [moved] = char.combatPins[c].splice(wrongIdx, 1);
              moved.category = autoPin.category;
              if (!char.combatPins[autoPin.category]) char.combatPins[autoPin.category] = [];
              if (!char.combatPins[autoPin.category].some(p => (p && p.name ? p.name : '').toLowerCase() === autoNameLower)) {
                char.combatPins[autoPin.category].push(moved);
              }
            }
          }
        });
      });

      // 4. Add missing auto-pins
      currentAutoPins.forEach(autoPin => {
        if (!autoPin || !autoPin.name) return;
        const autoNameLower = (autoPin.name || '').toLowerCase();
        let exists = false;
        allCategories.forEach(c => {
          if ((char.combatPins[c] || []).some(p => (p && p.name ? p.name : '').toLowerCase() === autoNameLower)) {
            exists = true;
          }
        });

        if (!exists) {
          if (!char.combatPins[autoPin.category]) char.combatPins[autoPin.category] = [];
          char.combatPins[autoPin.category].push({
            id: 'auto_' + autoPin.autoKey + '_' + Date.now(),
            autoKey: autoPin.autoKey,
            autoType: autoPin.autoType,
            name: autoPin.name,
            sourceType: autoPin.sourceType,
            action: autoPin.action,
            badge: autoPin.badge,
            desc: autoPin.desc
          });
        }
      });
    }

    function toggleCombatBuffActive(idx) {
      if (!character || !Array.isArray(character.buffs) || !character.buffs[idx]) return;
      const buff = character.buffs[idx];
      if (buff.id && typeof toggleBuffActive === 'function') {
        toggleBuffActive(buff.id);
        return;
      }
      if (typeof CharStore !== 'undefined' && CharStore.dispatch) {
        const wasActive = buff.active !== false;
        const grantedTempHp = (wasActive && typeof getBuffGrantedTempHp === 'function')
          ? getBuffGrantedTempHp(buff)
          : 0;
        CharStore.dispatch({
          type: 'combat/toggleBuff',
          payload: { index: idx, id: buff.id || buff.name, grantedTempHp },
          label: `Toggle Buff: ${buff.name || idx}`
        });
        if (wasActive && grantedTempHp > 0 && typeof markPlayerHpChanged === 'function') {
          markPlayerHpChanged();
        }
        renderAll({ skipRecompute: true });
      }
    }
    window.toggleCombatBuffActive = toggleCombatBuffActive;

    function removeCombatBuff(idx) {
      if (!character || !Array.isArray(character.buffs) || !character.buffs[idx]) return;
      const buff = character.buffs[idx];
      if (typeof CharStore !== 'undefined' && CharStore.dispatch) {
        const wasActive = buff && buff.active !== false;
        const grantedTempHp = (wasActive && typeof getBuffGrantedTempHp === 'function')
          ? getBuffGrantedTempHp(buff)
          : 0;
        CharStore.dispatch({
          type: 'combat/removeBuff',
          payload: { index: idx, id: buff.id, name: buff.name, grantedTempHp },
          label: `Remove Buff: ${buff.name || idx}`
        });
        if (wasActive && grantedTempHp > 0 && typeof markPlayerHpChanged === 'function') {
          markPlayerHpChanged();
        }
        renderAll({ skipRecompute: true });
      }
    }
    window.removeCombatBuff = removeCombatBuff;

    function renderSpecialDefenses() {
      const card = document.getElementById('cockpit-special-defenses-card');
      const list = document.getElementById('cockpit-special-def-list');
      const countBadge = document.getElementById('cockpit-special-def-count');

      const buffsCard = document.getElementById('cockpit-active-buffs-card');
      const buffsList = document.getElementById('cockpit-active-buffs-list');
      const buffsCount = document.getElementById('cockpit-active-buffs-count');

      if (!character) {
        if (card) card.classList.add('hidden');
        if (buffsCard) buffsCard.classList.add('hidden');
        return;
      }

      const items = [];
      const pushUniqueDefense = (item) => {
        if (!item || !item.label) return;
        const key = String(item.label).toLowerCase().trim();
        if (items.some(it => String(it.label).toLowerCase().trim() === key)) return;
        items.push(item);
      };

      // 1. Direct fields: character.dr, character.sr, character.immunities
      if (character.dr) {
        const val = String(character.dr);
        const label = val.toLowerCase().startsWith('dr') ? val : `DR ${val}`;
        pushUniqueDefense({
          type: 'dr',
          name: label,
          label: label,
          icon: '🛡️',
          bgClass: 'bg-amber-950/80 text-amber-300 border-amber-500/60 hover:border-amber-400',
          benefit: `Damage Reduction (DR): ${val}`
        });
      }
      if (character.sr) {
        const val = String(character.sr);
        const label = val.toLowerCase().startsWith('sr') ? val : `SR ${val}`;
        pushUniqueDefense({
          type: 'sr',
          name: label,
          label: label,
          icon: '🔮',
          bgClass: 'bg-purple-950/80 text-purple-300 border-purple-500/60 hover:border-purple-400',
          benefit: `Spell Resistance (SR): ${val}`
        });
      }
      if (Array.isArray(character.immunities)) {
        character.immunities.forEach(imm => {
          if (!imm) return;
          const label = String(imm);
          pushUniqueDefense({
            type: 'immunity',
            name: label,
            label: `${label} (Immune)`,
            icon: '✨',
            bgClass: 'bg-emerald-950/80 text-emerald-300 border-emerald-500/60 hover:border-emerald-400',
            benefit: `Immunity: ${label}`
          });
        });
      } else if (typeof character.immunities === 'string' && character.immunities) {
        pushUniqueDefense({
          type: 'immunity',
          name: character.immunities,
          label: `${character.immunities} (Immune)`,
          icon: '✨',
          bgClass: 'bg-emerald-950/80 text-emerald-300 border-emerald-500/60 hover:border-emerald-400',
          benefit: `Immunity: ${character.immunities}`
        });
      }

      // 2. Scan character.specialAbilities for DR, SR, Immunities, Subtypes, Resistances
      (character.specialAbilities || []).forEach(a => {
        if (!a) return;
        const name = typeof a === 'string' ? a : (a.name || '');
        const benefit = typeof a === 'object' ? (a.benefit || a.desc || '') : '';
        const full = (name + ' ' + benefit).toLowerCase();

        if (/damage reduction|\bdr\s*\d+/i.test(full)) {
          pushUniqueDefense({
            type: 'dr',
            name: name,
            label: name,
            icon: '🛡️',
            bgClass: 'bg-amber-950/80 text-amber-300 border-amber-500/60 hover:border-amber-400',
            benefit: benefit || `Damage Reduction: ${name}`
          });
        } else if (/spell resistance|\bsr\s*\d+/i.test(full)) {
          pushUniqueDefense({
            type: 'sr',
            name: name,
            label: name,
            icon: '🔮',
            bgClass: 'bg-purple-950/80 text-purple-300 border-purple-500/60 hover:border-purple-400',
            benefit: benefit || `Spell Resistance: ${name}`
          });
        } else if (/immunit|immune\b|subtype.*\(immunit/i.test(full)) {
          pushUniqueDefense({
            type: 'immunity',
            name: name,
            label: name,
            icon: '✨',
            bgClass: 'bg-emerald-950/80 text-emerald-300 border-emerald-500/60 hover:border-emerald-400',
            benefit: benefit || `Immunity: ${name}`
          });
        } else if (/resistance\s*\d+|\bresist\b/i.test(full) && !/spell resistance/i.test(full)) {
          pushUniqueDefense({
            type: 'resistance',
            name: name,
            label: name,
            icon: '🛡️',
            bgClass: 'bg-sky-950/80 text-sky-300 border-sky-500/60 hover:border-sky-400',
            benefit: benefit || `Resistance: ${name}`
          });
        }
      });

      // 3. Equipped Armor & Shield Passive Tactical Badges (e.g. Fortification, Arrow Deflection, Animated)
      const gearBadges = [
        ...(Array.isArray(character.armorTacticalBadges) ? character.armorTacticalBadges : []),
        ...(Array.isArray(character.shieldTacticalBadges) ? character.shieldTacticalBadges : [])
      ];
      gearBadges.forEach(gb => {
        if (!gb || !gb.label) return;
        pushUniqueDefense({
          type: 'gear_defense',
          name: gb.name || gb.label,
          label: gb.label,
          icon: gb.icon || '🛡️',
          bgClass: 'bg-indigo-950/80 text-indigo-300 border-indigo-500/60 hover:border-indigo-400',
          benefit: gb.description || gb.label
        });
      });

      // 4. Splatbook Synergy Passive Defenses (Complete Mage: Primal Synergy & Heart Synergy)
      if (character.primalSynergy) {
        pushUniqueDefense({
          type: 'synergy',
          name: 'Primal Synergy',
          label: character.primalSynergy,
          icon: '🐾',
          bgClass: 'bg-teal-950/80 text-teal-300 border-teal-500/60 hover:border-teal-400',
          benefit: character.primalSynergy.includes('Improved')
            ? 'Primal Synergy (4/4): Cannot be flanked; retains DEX bonus to AC even when flat-footed.'
            : 'Primal Synergy (2+): Retains DEX bonus to AC even when flat-footed (Uncanny Dodge).'
        });
      }
      if (character.heartSynergy) {
        pushUniqueDefense({
          type: 'synergy',
          name: 'Heart Synergy',
          label: character.heartSynergy,
          icon: '🔥',
          bgClass: 'bg-orange-950/80 text-orange-300 border-orange-500/60 hover:border-orange-400',
          benefit: character.heartSynergy.includes('50%')
            ? 'Heart Synergy (4/4): 50% chance to negate critical hits and sneak attack bonus damage.'
            : 'Heart Synergy (2+): 25% chance to negate critical hits and sneak attack bonus damage.'
        });
      }

      // 4.5. Conditional Save Bonuses from Domains, Feats & Races (e.g. Mind / Liberation Domain +2 vs Enchantment)
      if (Array.isArray(character.conditionalSaveBonuses)) {
        character.conditionalSaveBonuses.forEach(cs => {
          if (!cs || !cs.val) return;
          const sign = cs.val >= 0 ? `+${cs.val}` : `${cs.val}`;
          pushUniqueDefense({
            type: 'conditional_save',
            name: cs.source || 'Domain / Feat',
            label: `${sign} ${cs.target} (${cs.condition})`,
            icon: '🛡️',
            bgClass: 'bg-indigo-950/80 text-indigo-300 border-indigo-500/60 hover:border-indigo-400',
            benefit: `${cs.source}: ${sign} ${cs.type || 'Untyped'} bonus on ${cs.target} ${cs.condition}.`
          });
        });
      }

      // 5. Active Spell & Tactical Passive Defenses from `character.buffs`
      const ENERGY_STYLE_MAP = {
        fire: { icon: '🔥', cls: 'bg-orange-950/80 text-orange-300 border-orange-500/60 hover:border-orange-400' },
        cold: { icon: '❄️', cls: 'bg-sky-950/80 text-sky-300 border-sky-500/60 hover:border-sky-400' },
        acid: { icon: '🧪', cls: 'bg-emerald-950/80 text-emerald-300 border-emerald-500/60 hover:border-emerald-400' },
        electricity: { icon: '⚡', cls: 'bg-amber-950/80 text-amber-300 border-amber-500/60 hover:border-amber-400' },
        sonic: { icon: '🔊', cls: 'bg-purple-950/80 text-purple-300 border-purple-500/60 hover:border-purple-400' }
      };

      (character.buffs || []).forEach(b => {
        if (!b || b.active === false) return;
        const rawBCl = Number(b.casterLevel || b.cl || character.level) || 1;
        const minDomainCl = (typeof RuleEngine !== 'undefined' && RuleEngine.getSpellEffectiveCasterLevel)
          ? RuleEngine.getSpellEffectiveCasterLevel(b, character, Number(character.level) || 1)
          : rawBCl;
        const bCl = Math.max(rawBCl, minDomainCl);
        const spec = (typeof RuleEngine !== 'undefined' && RuleEngine.resolveSpellBuffSpec)
          ? RuleEngine.resolveSpellBuffSpec(b, character, bCl)
          : null;
        const rf = { ...(spec?.ruleFlags || {}), ...(b.ruleFlags || {}) };
        const bName = b.name || spec?.name || 'Spell Buff';
        const energyType = b.chosenEnergy || (/\((fire|cold|acid|electricity|sonic)\)/i.exec(bName)?.[1]) || null;
        const eStyle = energyType ? (ENERGY_STYLE_MAP[energyType.toLowerCase()] || { icon: '🛡️', cls: 'bg-sky-950/80 text-sky-300 border-sky-500/60' }) : { icon: '🛡️', cls: 'bg-sky-950/80 text-sky-300 border-sky-500/60' };

        // A. Energy Resistance / Protection / Immunity
        if (rf.energyResistanceFormula || b.energyResistance) {
          const resVal = b.energyResistance || (bCl >= 11 ? 30 : (bCl >= 7 ? 20 : 10));
          const eLbl = energyType || 'Energy';
          pushUniqueDefense({
            type: 'resistance',
            name: bName,
            label: `Resist ${eLbl} ${resVal}`,
            icon: eStyle.icon,
            bgClass: eStyle.cls,
            benefit: `${bName}: Ignores first ${resVal} points of ${eLbl} damage per attack (${b.duration || spec?.durationText || 'Active'}).`
          });
        }
        if (rf.energyProtectionPoolFormula) {
          const pool = b.protectionPoolRemaining ?? b.protectionPoolMax ?? Math.min(120, bCl * 12);
          const eLbl = energyType || 'Energy';
          pushUniqueDefense({
            type: 'protection_pool',
            name: bName,
            label: `Absorb ${eLbl} (${pool} HP)`,
            icon: eStyle.icon,
            bgClass: eStyle.cls,
            benefit: `${bName}: Absorbs up to ${pool} points of ${eLbl} damage (${b.duration || spec?.durationText || 'Active'}).`
          });
        }
        if (rf.energyImmunity) {
          const eLbl = energyType || 'Energy';
          pushUniqueDefense({
            type: 'immunity',
            name: bName,
            label: `Immune: ${eLbl}`,
            icon: eStyle.icon,
            bgClass: eStyle.cls,
            benefit: `${bName}: Complete immunity to ${eLbl} damage (${b.duration || spec?.durationText || 'Active'}).`
          });
        }

        // B. Damage Reduction from Spells (Stoneskin, Protection from Arrows, Righteous Might, Iron Body)
        if (rf.drAdamantine) {
          const pool = b.protectionPoolRemaining ?? b.protectionPoolMax ?? (rf.drPoolFormula ? Math.min(150, bCl * 10) : 0);
          pushUniqueDefense({
            type: 'dr',
            name: bName,
            label: pool > 0 ? `DR ${rf.drAdamantine}/Adamantine (${pool} HP)` : `DR ${rf.drAdamantine}/Adamantine`,
            icon: '🪨',
            bgClass: 'bg-amber-950/80 text-amber-300 border-amber-500/60 hover:border-amber-400',
            benefit: `${bName}: Damage Reduction ${rf.drAdamantine}/adamantine${pool > 0 ? ` (absorbs up to ${pool} total pts)` : ''}.`
          });
        }
        if (rf.drRangedMagic) {
          const pool = b.protectionPoolRemaining ?? b.protectionPoolMax ?? (rf.drPoolFormula ? Math.min(100, bCl * 10) : 0);
          pushUniqueDefense({
            type: 'dr',
            name: bName,
            label: pool > 0 ? `DR ${rf.drRangedMagic}/Magic vs Ranged (${pool} HP)` : `DR ${rf.drRangedMagic}/Magic vs Ranged`,
            icon: '🏹',
            bgClass: 'bg-amber-950/80 text-amber-300 border-amber-500/60 hover:border-amber-400',
            benefit: `${bName}: Damage Reduction ${rf.drRangedMagic}/magic against ranged weapons${pool > 0 ? ` (up to ${pool} HP)` : ''}.`
          });
        }
        if (rf.drEvilOrGood) {
          const drVal = bCl >= 15 ? 9 : (bCl >= 12 ? 6 : (bCl >= 9 ? 3 : 0));
          if (drVal > 0) {
            pushUniqueDefense({
              type: 'dr',
              name: bName,
              label: `DR ${drVal}/Evil or Good`,
              icon: '🛡️',
              bgClass: 'bg-amber-950/80 text-amber-300 border-amber-500/60 hover:border-amber-400',
              benefit: `${bName}: Damage Reduction ${drVal}/evil or good.`
            });
          }
        }

        // C. Concealment, Miss Chance & Mirror Image
        if (rf.concealment && !rf.passiveDefenseLabel) {
          pushUniqueDefense({
            type: 'concealment',
            name: bName,
            label: `${rf.concealment}% Concealment (${bName})`,
            icon: '🌫️',
            bgClass: 'bg-indigo-950/80 text-indigo-300 border-indigo-500/60 hover:border-indigo-400',
            benefit: `${bName}: Attacks against you have a ${rf.concealment}% miss chance due to concealment.`
          });
        }
        if (rf.rangedMissChance) {
          pushUniqueDefense({
            type: 'concealment',
            name: bName,
            label: `${rf.rangedMissChance}% Ranged Miss (${bName})`,
            icon: '🌀',
            bgClass: 'bg-indigo-950/80 text-indigo-300 border-indigo-500/60 hover:border-indigo-400',
            benefit: `${bName}: All ranged attacks directed at you (including rays) have a ${rf.rangedMissChance}% miss chance.`
          });
        }

        // D. Spell Resistance, Wards & Immunities
        if (rf.srFormula || rf.sr) {
          const srVal = rf.srFormula ? (12 + bCl) : Number(rf.sr);
          if (srVal > 0) {
            pushUniqueDefense({
              type: 'sr',
              name: bName,
              label: `SR ${srVal} (${bName})`,
              icon: '🔮',
              bgClass: 'bg-purple-950/80 text-purple-300 border-purple-500/60 hover:border-purple-400',
              benefit: `${bName}: Grants Spell Resistance ${srVal} at CL ${bCl}.`
            });
          }
        }
        if (rf.freedomOfMovement) {
          pushUniqueDefense({
            type: 'immunity',
            name: bName,
            label: 'Freedom of Movement',
            icon: '🪽',
            bgClass: 'bg-emerald-950/80 text-emerald-300 border-emerald-500/60 hover:border-emerald-400',
            benefit: `${bName}: Automatically succeed on Grapple/Escape Artist checks; immune to Paralysis, Slow, Solid Fog, and Web.`
          });
        }
        if (rf.immuneDeathEffects) {
          pushUniqueDefense({
            type: 'immunity',
            name: bName,
            label: 'Death Ward (Immune: Death/Neg. Energy)',
            icon: '💀',
            bgClass: 'bg-emerald-950/80 text-emerald-300 border-emerald-500/60 hover:border-emerald-400',
            benefit: `${bName}: Immune to all death spells, magical death effects, energy drain, and negative energy effects.`
          });
        }
        if (rf.immuneMagicMissile) {
          pushUniqueDefense({
            type: 'immunity',
            name: bName,
            label: 'Immune: Magic Missile',
            icon: '🛡️',
            bgClass: 'bg-sky-950/80 text-sky-300 border-sky-500/60 hover:border-sky-400',
            benefit: `${bName}: Negates Magic Missile attacks directed at you.`
          });
        }
        if (rf.wardAlignment) {
          const wardDur = b.duration || spec?.durationText || 'Active';
          pushUniqueDefense({
            type: 'ward',
            name: bName,
            label: `Ward vs. ${rf.wardAlignment}`,
            icon: '✨',
            bgClass: 'bg-teal-950/80 text-teal-300 border-teal-500/60 hover:border-teal-400',
            benefit: `${bName} (CL ${bCl} • ${wardDur}): +2 Deflection AC & +2 Resistance saves vs. ${rf.wardAlignment}; blocks mental control and direct bodily contact by non-${rf.wardAlignment} summoned creatures.`
          });
        }
        if (rf.uncannyDodge) {
          pushUniqueDefense({
            type: 'defense',
            name: bName,
            label: `Uncanny Dodge (${bName})`,
            icon: '👁️',
            bgClass: 'bg-teal-950/80 text-teal-300 border-teal-500/60 hover:border-teal-400',
            benefit: `${bName}: Never surprised or flat-footed; retains DEX bonus to AC.`
          });
        }
        if (rf.lowLightVision) {
          pushUniqueDefense({
            type: 'sense',
            name: bName,
            label: 'Low-Light Vision',
            icon: '👁️',
            bgClass: 'bg-sky-950/80 text-sky-300 border-sky-500/60 hover:border-sky-400',
            benefit: `${bName}: See twice as far as a human in starlight, moonlight, torchlight, and similar conditions.`
          });
        }
        if (rf.passiveDefenseLabel) {
          pushUniqueDefense({
            type: 'passive_spell',
            name: bName,
            label: rf.passiveDefenseLabel,
            icon: '✨',
            bgClass: 'bg-indigo-950/80 text-indigo-300 border-indigo-500/60 hover:border-indigo-400',
            benefit: `${bName}: ${rf.passiveDefenseLabel} (${b.duration || spec?.durationText || 'Active'}).`
          });
        }
      });

      // 5.5. V2.5 Composable Lego Defenses (`defenses[]`) & Reactive Modes (`modes[].reactsTo` / `immediate`)
      const legoEval = character.legoEvaluation || (typeof RuleEngine !== 'undefined' && typeof RuleEngine.evaluateLegoCharacter === 'function' ? RuleEngine.evaluateLegoCharacter(character) : null);
      if (legoEval && legoEval.defenses) {
        const lDefs = legoEval.defenses;
        (Array.isArray(lDefs.dr) ? lDefs.dr : []).forEach(dr => {
          if (!dr || !dr.value) return;
          const lbl = `DR ${dr.value}/${dr.bypass || '-'}`;
          pushUniqueDefense({
            type: 'dr',
            name: dr.source || lbl,
            label: lbl,
            icon: '🛡️',
            bgClass: 'bg-amber-950/80 text-amber-300 border-amber-500/60 hover:border-amber-400',
            benefit: `${dr.source || 'Defense'}: Damage Reduction ${dr.value}/${dr.bypass || '-'}`
          });
        });
        if (Number(lDefs.sr) > 0) {
          pushUniqueDefense({
            type: 'sr',
            name: `SR ${lDefs.sr}`,
            label: `SR ${lDefs.sr}`,
            icon: '🔮',
            bgClass: 'bg-purple-950/80 text-purple-300 border-purple-500/60 hover:border-purple-400',
            benefit: `Spell Resistance ${lDefs.sr}`
          });
        }
        Object.entries(lDefs.resistances || {}).forEach(([eKey, val]) => {
          if (!val || Number(val) <= 0) return;
          const capKey = eKey.charAt(0).toUpperCase() + eKey.slice(1);
          const eStyle = ENERGY_STYLE_MAP[eKey.toLowerCase()] || { icon: '🛡️', cls: 'bg-sky-950/80 text-sky-300 border-sky-500/60 hover:border-sky-400' };
          pushUniqueDefense({
            type: 'resistance',
            name: `Resist ${capKey} ${val}`,
            label: `Resist ${capKey} ${val}`,
            icon: eStyle.icon,
            bgClass: eStyle.cls,
            benefit: `Energy Resistance: Ignores first ${val} points of ${capKey} damage per attack.`
          });
        });
        (Array.isArray(lDefs.immunities) ? lDefs.immunities : []).forEach(imm => {
          if (!imm) return;
          const capImm = String(imm).charAt(0).toUpperCase() + String(imm).slice(1);
          pushUniqueDefense({
            type: 'immunity',
            name: `Immune: ${capImm}`,
            label: `Immune: ${capImm}`,
            icon: '✨',
            bgClass: 'bg-emerald-950/80 text-emerald-300 border-emerald-500/60 hover:border-emerald-400',
            benefit: `Complete Immunity to ${capImm}.`
          });
        });
        (Array.isArray(lDefs.vulnerabilities) ? lDefs.vulnerabilities : []).forEach(vuln => {
          if (!vuln) return;
          const capV = String(vuln).charAt(0).toUpperCase() + String(vuln).slice(1);
          pushUniqueDefense({
            type: 'vulnerability',
            name: `Vulnerable: ${capV}`,
            label: `Vulnerable: ${capV} (+50%)`,
            icon: '⚠️',
            bgClass: 'bg-rose-950/80 text-rose-300 border-rose-500/60 hover:border-rose-400',
            benefit: `Vulnerability to ${capV} (+50% incoming damage).`
          });
        });
        Object.entries(lDefs.absorptions || {}).forEach(([eKey, ratio]) => {
          const rNum = typeof ratio === 'number' ? ratio : Number(ratio?.healRatio ?? ratio?.ratio ?? 0);
          if (!rNum || rNum <= 0) return;
          const capKey = eKey.charAt(0).toUpperCase() + eKey.slice(1);
          pushUniqueDefense({
            type: 'absorption',
            name: `Absorb ${capKey}`,
            label: `Absorb ${capKey} (${Math.round(rNum * 100)}% Heal)`,
            icon: '💚',
            bgClass: 'bg-emerald-950/80 text-emerald-300 border-emerald-500/60 hover:border-emerald-400',
            benefit: `Elemental Absorption: Converts incoming ${capKey} damage into ${Math.round(rNum * 100)}% HP healing.`
          });
        });
        if (Number(lDefs.fortification) > 0) {
          pushUniqueDefense({
            type: 'fortification',
            name: `Fortification ${lDefs.fortification}%`,
            label: `Fortification ${lDefs.fortification}%`,
            icon: '🛡️',
            bgClass: 'bg-indigo-950/80 text-indigo-300 border-indigo-500/60 hover:border-indigo-400',
            benefit: `${lDefs.fortification}% chance to negate critical hits and sneak attack bonus damage.`
          });
        }
        if (Number(lDefs.fastHealing) > 0) {
          pushUniqueDefense({
            type: 'fast_healing',
            name: `Fast Healing ${lDefs.fastHealing}`,
            label: `Fast Healing ${lDefs.fastHealing}`,
            icon: '💚',
            bgClass: 'bg-emerald-950/80 text-emerald-300 border-emerald-500/60 hover:border-emerald-400',
            benefit: `Regains ${lDefs.fastHealing} HP at the start of each round.`
          });
        }
        if (Number(lDefs.regen) > 0) {
          pushUniqueDefense({
            type: 'regen',
            name: `Regeneration ${lDefs.regen}`,
            label: `Regeneration ${lDefs.regen}`,
            icon: '💚',
            bgClass: 'bg-emerald-950/80 text-emerald-300 border-emerald-500/60 hover:border-emerald-400',
            benefit: `Regeneration ${lDefs.regen} per round.`
          });
        }
      }
      if (legoEval && Array.isArray(legoEval.modes)) {
        legoEval.modes.forEach(m => {
          if (!m || (!m.reactsTo && String(m.actionType || '').toLowerCase() !== 'immediate')) return;
          pushUniqueDefense({
            type: 'reaction_mode',
            name: m.entryName || m.name,
            label: `⚡ ${m.name || m.entryName}`,
            icon: '⚡',
            bgClass: 'bg-cyan-950/80 text-cyan-300 border-cyan-500/60 hover:border-cyan-400',
            benefit: `${m.entryName || m.name}: Reactive / Immediate trigger (${m.reactsTo || 'Immediate Action'}). Click to trigger!`,
            entryId: String(m.entryId || ''),
            modeId: String(m.id || '')
          });
        });
      }

      if (card && list) {
        if (items.length === 0) {
          card.classList.add('hidden');
        } else {
          card.classList.remove('hidden');
          if (countBadge) countBadge.textContent = items.length;
          list.innerHTML = items.map(it => {
            const safeName = (it.name || '').replace(/"/g, '&quot;');
            const safeTip = (it.benefit || '').replace(/"/g, '&quot;');
            const safeEntryId = String(it.entryId || '').replace(/"/g, '&quot;');
            const safeModeId = String(it.modeId || '').replace(/"/g, '&quot;');
            const actionAttrs = it.type === 'reaction_mode'
              ? `data-action="combat:defense-pill-click" data-pill-type="reaction_mode" data-entry-id="${safeEntryId}" data-mode-id="${safeModeId}"`
              : `data-action="combat:defense-pill-click" data-pill-type="feat_detail" data-feat-name="${safeName}"`;
            return `
              <button type="button" ${actionAttrs} title="${safeTip}" class="inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[10px] font-bold border ${it.bgClass} shadow-sm transition active:scale-95 cursor-pointer">
                <span>${it.icon}</span>
                <span class="truncate max-w-[180px]">${UI.escapeHtml(it.label)}</span>
              </button>
            `;
          }).join('');
        }
      }

      // 6. Populate Combat Active Spell & Tactical Buffs Strip (#cockpit-active-buffs-card)
      if (buffsCard && buffsList) {
        const allBuffs = Array.isArray(character.buffs) ? character.buffs : [];
        const visibleBuffEntries = allBuffs
          .map((b, idx) => ({ b, idx }))
          .filter(entry => entry.b && (entry.b.active !== false || entry.b.pinnedToCombat));

        if (visibleBuffEntries.length === 0) {
          buffsCard.classList.add('hidden');
        } else {
          buffsCard.classList.remove('hidden');
          const activeCount = visibleBuffEntries.filter(e => e.b.active !== false).length;
          if (buffsCount) {
            buffsCount.textContent = activeCount === visibleBuffEntries.length
              ? `${activeCount}`
              : `${activeCount}/${visibleBuffEntries.length}`;
          }

          buffsList.innerHTML = visibleBuffEntries.map(({ b, idx }) => {
            const computedBuffId = b.id || ('buff_' + String(b.name || idx).toLowerCase().replace(/[^a-z0-9]+/g, '_'));
            const isAct = b.active !== false;
            const isPinned = Boolean(b.pinnedToCombat);
            const safeBuffId = String(computedBuffId).replace(/"/g, '&quot;');
            const isExternal = Boolean(b.origin && b.origin.external === true);
            const rawBCl = Number(b.casterLevel || b.cl || character.level) || 1;
            const minDomainCl = (!isExternal && typeof RuleEngine !== 'undefined' && RuleEngine.getSpellEffectiveCasterLevel)
              ? RuleEngine.getSpellEffectiveCasterLevel(b, character, Number(character.level) || 1)
              : rawBCl;
            const bCl = isExternal ? rawBCl : Math.max(rawBCl, minDomainCl);
            const spec = (!isExternal && typeof RuleEngine !== 'undefined' && RuleEngine.resolveSpellBuffSpec)
              ? RuleEngine.resolveSpellBuffSpec(b, character, bCl)
              : null;
            const summaryText = b.summary || spec?.summaryText || b.notes || b.description || 'Active Buff';
            const durText = (!isExternal && bCl > rawBCl && spec?.durationText) ? spec.durationText : (b.durationText || b.duration || spec?.durationText || '');
            const clBonusInfo = (!isExternal && typeof RuleEngine !== 'undefined' && RuleEngine.getSpellCasterLevelBonus)
              ? RuleEngine.getSpellCasterLevelBonus(b, character)
              : { bonus: 0, sources: [] };
            const fromBadge = (isExternal && b.origin.fromCharName)
              ? `<span class="text-[10px] font-medium px-1.5 rounded bg-indigo-950/90 text-indigo-300 border border-indigo-600/50">from ${UI.escapeHtml(b.origin.fromCharName)}</span>`
              : '';
            const clBadge = (b.source === 'Spell' || spec?.isBuffSpell)
              ? `<span class="text-[10px] font-mono ${clBonusInfo.bonus > 0 ? 'text-teal-300 bg-teal-950/80 border-teal-600/60 font-bold' : 'text-slate-400 bg-slate-950 border-slate-800'} px-1 rounded border" title="${clBonusInfo.sources?.length ? clBonusInfo.sources.join(', ') : `Caster Level ${bCl}`}">CL ${bCl}</span>`
              : '';
            const wepBadge = b.targetWeapon
              ? `<span class="text-[10px] font-bold px-1.5 rounded bg-amber-950/90 text-amber-300 border border-amber-600/50">⚔️ ${UI.escapeHtml(b.targetWeapon)}</span>`
              : '';
            const energyBadge = b.chosenEnergy
              ? `<span class="text-[10px] font-bold px-1.5 rounded bg-sky-950/90 text-sky-300 border border-sky-600/50">${UI.escapeHtml(b.chosenEnergy)}</span>`
              : '';
            const pinBtnClasses = isPinned
              ? 'bg-emerald-950/80 text-emerald-300 border-emerald-500/80 shadow-[0_0_8px_rgba(16,185,129,0.45)] hover:bg-emerald-900 hover:border-emerald-400 ring-1 ring-emerald-500/40'
              : 'bg-slate-900/50 text-slate-500 hover:text-slate-200 border-slate-700/60 hover:border-slate-500 opacity-50 hover:opacity-100 hover:bg-slate-800';
            const pinBtnTitle = isPinned
              ? `📌 Pinned to Combat Cockpit (${UI.escapeAttr(b.name)}) - Click to unpin`
              : `📌 Pin to Combat Cockpit (${UI.escapeAttr(b.name)}) - Keep visible when inactive`;
            const pinIconSvg = isPinned
              ? `<svg class="w-3 h-3 fill-current" viewBox="0 0 24 24"><path d="M16 3a1 1 0 0 1 .117 1.993L16 5v4.586l1.707 1.707a1 1 0 0 1 .286.602L18 12a1 1 0 0 1-.883.993L17 13h-4v7a1 1 0 0 1-1.993.117L11 20v-7H7a1 1 0 0 1-.993-.883L6 12a1 1 0 0 1 .206-.602L7.914 9.68l.086-.094V5a1 1 0 0 1-.117-1.993L8 3h8z"/></svg>`
              : `<svg class="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="17" x2="12" y2="22"></line><path d="M5 17h14v-1.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6h1a2 2 0 0 0 0-4H8a2 2 0 0 0 0 4h1v4.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24Z"></path></svg>`;

            return `
              <div class="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg border transition ${isAct ? 'bg-slate-900/90 border-emerald-500/40' : 'bg-slate-950/60 border-slate-800/80 opacity-75 hover:opacity-100'}">
                <button type="button" data-action="combat:buff-toggle" data-buff-idx="${idx}" class="flex items-center gap-2 text-left flex-1 min-w-0 cursor-pointer" title="${isAct ? 'Click to toggle buff Off' : 'Click to toggle buff On'}">
                  <span class="w-3.5 h-3.5 rounded flex items-center justify-center text-[10px] font-black border shrink-0 ${isAct ? 'bg-emerald-600 border-emerald-400 text-white' : 'bg-slate-900 border-slate-600 text-transparent'}">✓</span>
                  <div class="min-w-0 flex-1">
                    <div class="flex items-center gap-1.5 flex-wrap">
                      <span class="text-[11px] font-bold ${isAct ? 'text-emerald-300' : 'text-slate-300'} truncate">${UI.escapeHtml(b.name || 'Buff')}</span>
                      ${wepBadge}
                      ${energyBadge}
                      ${fromBadge}
                      ${clBadge}
                      ${durText ? `<span class="text-[10px] font-mono text-slate-400 bg-slate-950 px-1 rounded border border-slate-800">${UI.escapeHtml(durText)}</span>` : ''}
                    </div>
                    <div class="text-[10px] ${isAct ? 'text-amber-300/90' : 'text-slate-400'} truncate">${UI.escapeHtml(summaryText)}</div>
                  </div>
                </button>
                <div class="flex items-center gap-1 shrink-0">
                  <button type="button" data-action="combat:buff-pin" data-buff-id="${safeBuffId}" class="w-5 h-5 inline-flex items-center justify-center rounded border transition-all cursor-pointer ${pinBtnClasses}" title="${pinBtnTitle}">${pinIconSvg}</button>
                  <button type="button" data-action="combat:buff-remove" data-buff-idx="${idx}" class="text-[10px] font-bold text-slate-500 hover:text-rose-400 px-1.5 py-0.5 rounded hover:bg-rose-950/40 transition shrink-0 cursor-pointer" title="Dismiss / Remove Buff">✕</button>
                </div>
              </div>
            `;
          }).join('');
        }
      }
    }

    function renderCombatCockpit() {
      if (!character) return;
      if (!character.tactical) {
        character.tactical = {
          powerAttack: 0, flanking: false, charge: false, higherGround: false,
          combatExpertise: 0, fightingDefensively: false, totalDefense: false,
          shieldBlockActive: false, round: 1
        };
      }
      if (!character.combatPins) {
        character.combatPins = { offense_melee: [], offense_ranged: [], offense_spell: [], spell_control: [], spell_support: [], defense: [], combat_skills: [] };
      }
      if (!character.weaponAttackProfiles) {
        character.weaponAttackProfiles = {};
      }

      // Automated Pin Sync: Readied maneuvers, known stances, equipped active items, belt items, monster abilities & Skill pin migration
      try {
        syncAutomatedCombatPins(character);
      } catch (err) {
        console.warn('syncAutomatedCombatPins error:', err);
      }

      // Ensure qualified modifiers pool & clean unowned entries
      try {
        ensureActiveModifiersPool();
      } catch (err) {
        console.warn('ensureActiveModifiersPool error:', err);
      }

      // Live Special Defenses & V2 Active Condition Blocker Banner
      try {
        renderSpecialDefenses();
        if (window.DnDUI && typeof window.DnDUI.renderConditionWarningBanner === 'function') {
          window.DnDUI.renderConditionWarningBanner(character, 'combat-condition-warning-banner');
        }
      } catch (err) {
        console.warn('renderSpecialDefenses error:', err);
      }

      // Defense Column Live AC & Vitals
      const acNormal = document.getElementById('cockpit-ac-normal');
      const acTouch = document.getElementById('cockpit-ac-touch');
      const acFlat = document.getElementById('cockpit-ac-flat');

      const ce = character.tactical.combatExpertise || 0;

      // Stance dodge bonuses (Combat Expertise, Fighting Defensively, Total Defense) are applied by
      // RuleEngine.recalculateCharacter from character.tactical; this view only displays acBreakdown.
      const bd = character.acBreakdown || {};
      if (acNormal) acNormal.textContent = bd.total || 21;
      if (acTouch) acTouch.textContent = bd.touch || 16;
      if (acFlat) acFlat.textContent = bd.flat || 18;
      const incorpRow = document.getElementById('cockpit-ac-incorporeal-row');
      const incorpVal = document.getElementById('cockpit-ac-incorporeal');
      if (incorpRow && incorpVal) {
        incorpRow.classList.toggle('hidden', !(Number(bd.incorporealTouchBonus) > 0));
        incorpVal.textContent = bd.incorporealTouch ?? bd.touch ?? 10;
      }

      // Collapsed Bar Summaries
      const defSummary = document.getElementById('combat-defense-collapsed-summary');
      if (defSummary && acNormal && acTouch && acFlat) {
        defSummary.textContent = `AC: ${acNormal.textContent} | Touch: ${acTouch.textContent} | Flat: ${acFlat.textContent}`;
      }
      const physSummary = document.getElementById('combat-physical-collapsed-summary');
      if (physSummary) {
        physSummary.textContent = `${character.activeWeapon || 'No Weapon'}`;
      }

      // Stepper & Toggles
      const ceValEl = document.getElementById('combat-expertise-val');
      if (ceValEl) ceValEl.textContent = ce;

      // Combat Skills card (4 Core Defaults + User-Pinned Skills)
      try { renderCombatSkillsCard(); } catch (e) { console.error('renderCombatSkillsCard error:', e); }

      // AoO Bonus Badge
      const aooBadge = document.getElementById('aoo-bonus-badge');
      if (aooBadge) {
        const wep = (character.weapons || []).find(w => w.name === character.activeWeapon) || character.weapons?.[0];
        if (wep && RuleEngine) {
          const evalResult = RuleEngine.evaluateWeaponAttack(character, wep, { grip: '1-Hand' });
          const firstAtk = evalResult.iteratives?.[0] || 0;
          aooBadge.textContent = (firstAtk >= 0 ? '+' : '') + firstAtk;
        }
      }

      // 3. Offense Column: Off-Hand Selector, Modifiers & Attack Chain (recalculateOffense updates Weapon Sets & Saved Profiles)
      try { renderOffHandSelector(); } catch (e) { console.error('renderOffHandSelector error:', e); }
      if (window._combatOffenseMode === 'ranged') {
        try { renderSavedProfiles(); } catch (e) { console.error('renderSavedProfiles error:', e); }
      }
      try { renderOffenseModifiersGrid(); } catch (e) { console.error('renderOffenseModifiersGrid error:', e); }
      try { recalculateOffense(); } catch (e) { console.error('recalculateOffense error:', e); }

      // 4. Utility Column: Quick Consumables, Wild Shape & Companion Combat
      try { renderCockpitConsumables(); } catch (e) { console.error('renderCockpitConsumables error:', e); }
      try { renderCockpitCompanionCard(); } catch (e) { console.error('renderCockpitCompanionCard error:', e); }

      // 5. Pin Drawers (Spell, Defense, and Ranged Ammunition Drawers)
      try { renderCombatPins('offense_spell'); } catch (e) { console.error("renderCombatPins('offense_spell') error:", e); }
      try { renderCombatPins('spell_control'); } catch (e) { console.error("renderCombatPins('spell_control') error:", e); }
      try { renderCombatPins('spell_support'); } catch (e) { console.error("renderCombatPins('spell_support') error:", e); }
      try { renderCombatPins('offense_ranged'); } catch (e) { console.error("renderCombatPins('offense_ranged') error:", e); }
      try { renderCombatPins('defense'); } catch (e) { console.error("renderCombatPins('defense') error:", e); }
      try { renderDefenseModifiersGrid(); } catch (e) { console.error("renderDefenseModifiersGrid error:", e); }
      try { if (typeof populateRangedWeaponAndAmmoUI === 'function') populateRangedWeaponAndAmmoUI(); } catch (e) { reportError('char_combat:renderCombatCockpit', e); }

      // 6. Spellcasting Cockpit & Panels State
      try { initCockpitPanelsState(); } catch (e) { console.error('initCockpitPanelsState error:', e); }
      try { renderSpellSlotsStrip(); } catch (e) { console.error('renderSpellSlotsStrip error:', e); }
      try { populateCombatSpells(); } catch (e) { console.error('populateCombatSpells error:', e); }
      try { renderCombatCategorySpells(); } catch (e) { console.error('renderCombatCategorySpells error:', e); }
      try { if (typeof renderSpellTacticalModifiers === 'function') renderSpellTacticalModifiers(); } catch (e) { console.error('renderSpellTacticalModifiers error:', e); }
      try { recalculateCombatSpell(); } catch (e) { console.error('recalculateCombatSpell error:', e); }
      if (window.Sheet && window.Sheet.play && typeof window.Sheet.play.scheduleRender === 'function') {
        window.Sheet.play.scheduleRender();
      }
    }

    // --- OFF-HAND & TWF SELECTOR ---
    function renderOffHandSelector() {
      const select = document.getElementById('active-offhand-select');
      if (!select) return;

      const wieldState = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.resolveWieldableGear === 'function')
        ? RuleEngine.resolveWieldableGear(character)
        : { activeFormActive: false, offHandBlocked: false, formName: '' };
      if (wieldState.offHandBlocked) {
        select.innerHTML = `<option value="None" selected>None (Melded in ${UI.escapeHtml(wieldState.formName || 'Wild Shape')})</option>`;
        select.value = 'None';
        select.disabled = true;
        return;
      }

      const currentMainWep = character.activeWeapon || character.tactical?.weaponSets?.set1?.mainWeapon;
      const mainIsDouble = typeof RuleEngine !== 'undefined' && RuleEngine.isDoubleWeapon ? RuleEngine.isDoubleWeapon(currentMainWep) : false;
      const mainIsTwoHand = typeof RuleEngine !== 'undefined' ? RuleEngine.isTwoHandedWeapon(currentMainWep) : false;
      const hasOversized = typeof RuleEngine !== 'undefined' ? RuleEngine.hasOversizedWeaponFeat(character) : false;

      if (mainIsTwoHand && !mainIsDouble && !hasOversized) {
        select.innerHTML = '<option value="None" selected>None / Empty (Main Hand 2H Weapon)</option>';
        select.value = 'None';
        select.disabled = true;
        return;
      }

      select.disabled = false;
      const currentVal = character.activeOffHand || 'None';
      select.innerHTML = '<option value="None">None / Empty (Single Weapon)</option>';

      // Equipped shield
      const offHandItem = character.bodySlots?.offHand;
      if (offHandItem && offHandItem.name && offHandItem.name !== '-') {
        const isShield = offHandItem.category === 'Shield' || (offHandItem.desc && offHandItem.desc.toLowerCase().includes('shield'));
        const opt = document.createElement('option');
        opt.value = offHandItem.name;
        opt.textContent = `${offHandItem.name} ${isShield ? '(Shield Bash)' : '(Off-Hand)'}`;
        if (currentVal === offHandItem.name) opt.selected = true;
        select.appendChild(opt);
      }

      // Other light weapons in gearPool or weapons
      (character.weapons || []).forEach(w => {
        if (w.name !== character.activeWeapon) {
          const opt = document.createElement('option');
          opt.value = w.name;
          opt.textContent = `${w.name} (Off-Hand Weapon)`;
          if (currentVal === w.name) opt.selected = true;
          select.appendChild(opt);
        }
      });
    }

    function onOffHandChange() {
      const select = document.getElementById('active-offhand-select');
      if (!select) return;

      const currentMainWep = character.activeWeapon || character.tactical?.weaponSets?.set1?.mainWeapon;
      const mainIsDouble = typeof RuleEngine !== 'undefined' && RuleEngine.isDoubleWeapon ? RuleEngine.isDoubleWeapon(currentMainWep) : false;
      const mainIsTwoHand = typeof RuleEngine !== 'undefined' ? RuleEngine.isTwoHandedWeapon(currentMainWep) : false;
      const hasOversized = typeof RuleEngine !== 'undefined' ? RuleEngine.hasOversizedWeaponFeat(character) : false;

      // Rule 1: Prevent equipping another weapon in the off-hand
      if (mainIsTwoHand && !mainIsDouble && !hasOversized && select.value !== 'None') {
        select.value = 'None';
        character.activeOffHand = 'None';
        if (typeof showToast === 'function') {
          showToast(`Your main-hand weapon "${currentMainWep}" is two-handed! Cannot equip an off-hand weapon or shield without Monkey Grip.`, 'warning');
        }
        return;
      }

      if (typeof window !== 'undefined' && window.CharStore && typeof window.CharStore.dispatch === 'function') {
        if (!window.CharStore.getDoc() && typeof character !== 'undefined') {
          window.CharStore._syncExternalCharacterRef(character);
        }
        window.CharStore.dispatch({
          type: 'combat/setOffHand',
          label: 'Change Off-Hand',
          payload: { activeOffHand: select.value },
          meta: { label: 'Change Off-Hand', cloudSync: false }
        });
      } else {
        character.activeOffHand = select.value;
        saveStateToStorage(false);
      }
      renderOffHandSelector();
      if (typeof patchCockpitDOM === 'function') {
        patchCockpitDOM();
      } else {
        recalculateOffense();
      }
    }

    // --- TACTICAL DEFENSE CONTROLS ---
    function syncCalmStepperInputs(kind, val) {
      if (typeof document === 'undefined') return;
      const numVal = Number(val) || 0;
      document.querySelectorAll('#calm-play-root .calm-pa-stepper').forEach(wrap => {
        const inp = wrap.querySelector(`.calm-step-input[data-step-kind="${kind}"]`);
        if (!inp) return;
        inp.value = String(numVal);
        wrap.classList.toggle('active', numVal > 0);
        const minusBtn = wrap.querySelector('[data-delta="-1"]');
        if (minusBtn) minusBtn.disabled = numVal <= 0;
        const plusBtn = wrap.querySelector('[data-delta="1"]');
        const maxV = inp.max !== '' ? Number(inp.max) : NaN;
        if (plusBtn && Number.isFinite(maxV)) plusBtn.disabled = numVal >= maxV;
      });
    }

    function adjustCombatExpertise(delta) {
      CharStore.dispatch({
        type: 'combat/adjustCombatExpertise',
        payload: { delta },
        label: 'Adjust Combat Expertise',
        meta: { label: 'Adjust Combat Expertise', cloudSync: false, debouncePersist: true }
      });
      syncCalmStepperInputs('combatExpertise', character.tactical?.combatExpertise);
      if (!window.Sheet?.regions?.owns?.('combat')) {
        patchCockpitDOM();
      }
    }

    function onToggleFightingDefensively() {
      CharStore.dispatch({
        type: 'combat/toggleTacticalMod',
        payload: { key: 'fightingDefensively' },
        label: 'Toggle Fighting Defensively',
        meta: { label: 'Toggle Fighting Defensively', cloudSync: false }
      });
      patchCockpitDOM();
    }

    function onToggleTotalDefense() {
      CharStore.dispatch({
        type: 'combat/toggleTacticalMod',
        payload: { key: 'totalDefense' },
        label: 'Toggle Total Defense',
        meta: { label: 'Toggle Total Defense', cloudSync: false }
      });
      patchCockpitDOM();
    }

    function adjustPowerAttack(delta) {
      const wasTotalDefense = Boolean(character.tactical?.totalDefense);
      CharStore.dispatch({
        type: 'combat/adjustPowerAttack',
        payload: { delta },
        label: 'Adjust Power Attack',
        meta: { label: 'Adjust Power Attack', cloudSync: false, debouncePersist: true }
      });
      const paVal = Number(character.tactical?.powerAttack) || 0;
      const input = document.getElementById('power-attack-val');
      if (input) input.value = paVal;
      syncCalmStepperInputs('powerAttack', paVal);
      if (wasTotalDefense && !character.tactical?.totalDefense) {
        patchCockpitDOM();
      } else if (!window.Sheet?.regions?.owns?.('combat')) {
        patchCockpitDOM({ defense: false });
      }
    }

    // --- REACTIVE MANEUVERS & COUNTERS ---
    function triggerShieldBlockReaction() {
      if (!character.tactical) character.tactical = {};
      CharStore.dispatch({
        type: 'combat/toggleTacticalMod',
        payload: { key: 'shieldBlockActive' },
        label: 'Toggle Shield Block',
        meta: { label: 'Toggle Shield Block', cloudSync: false }
      });
      const nextState = Boolean(character.tactical?.shieldBlockActive);
      patchCockpitDOM();
      if (nextState) {
        if (typeof consumeActionEconomy === 'function') {
          consumeActionEconomy('immediate', 'Shield Block');
        }
        // ToB p.60: the bonus goes to an adjacent ally against one attack; the initiator's own AC is unchanged.
        const sbInfo = RuleEngine.getShieldBlockAllyBonus(character);
        const sbParts = sbInfo.hasShield
          ? `shield +${sbInfo.shieldBonus}, +4`
          : 'no shield equipped: shield +0, +4';
        const sbBreakdown = `Adjacent ally gains a +${sbInfo.total} shield bonus to AC against one attack (${sbParts}).`;
        showDiceTopToast({
          icon: '🛡️',
          title: 'Shield Block',
          breakdown: sbBreakdown,
          total: `Ally +${sbInfo.total} AC`
        });
        addDiceHistoryEntry({
          icon: '🛡️',
          title: 'Shield Block',
          formula: `Ally +${sbInfo.total} shield AC`,
          breakdown: `Immediate Action (Devoted Spirit counter). ${sbBreakdown}`,
          total: `Ally +${sbInfo.total} AC`
        });
      }
    }

    function rollAttackOfOpportunity() {
      const ruleFlags = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.evaluateRuleFlags === 'function')
        ? (RuleEngine.evaluateRuleFlags(character) || {})
        : {};
      const dexMod = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getAbilityMod === 'function')
        ? RuleEngine.getAbilityMod(character.abilities?.dex ?? 10)
        : 0;
      const maxAoO = ruleFlags.allowFlatFootedAoO ? Math.max(1, 1 + Math.max(0, dexMod)) : 1;
      const usedAoO = Number(character.tactical?.aooUsed) || 0;
      if (usedAoO >= maxAoO) {
        if (typeof showDiceTopToast === 'function') {
          showDiceTopToast({
            icon: '⚠️',
            title: 'AoO Limit Reached',
            breakdown: `0/${maxAoO} Attacks of Opportunity remaining this round. Advance round to refresh.`,
            total: `0/${maxAoO}`
          });
        }
        return;
      }

      const mainWepId = character.tactical?.weaponSets?.set1?.mainWeaponId || character.activeWeaponId || '';
      const wepName = character.activeWeapon === 'None'
        ? 'Unarmed Strike'
        : (character.activeWeapon || character.tactical?.weaponSets?.set1?.mainWeapon || 'Unarmed Strike');
      const allWeps = Array.isArray(character.weapons) ? character.weapons : [];
      const wep = (mainWepId && allWeps.find(w => w && w.id === mainWepId)) ||
        allWeps.find(w => w && w.name === wepName) ||
        findWeaponEverywhere(wepName) ||
        { name: 'Unarmed Strike', dice: '1d3', critMin: 20, critMult: 2, dmgType: 'Bludgeoning', isLight: true, category: 'Unarmed' };
      if (!wep) return;
      if (wep.isShieldBash) markShieldBashed();

      if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
        CharStore.dispatch({
          type: 'combat/spendAoO',
          payload: {},
          meta: { label: 'Attack of Opportunity', cloudSync: false }
        });
      }

      const tacticalOpts = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.tacticalOptionsFromDoc === 'function')
        ? RuleEngine.tacticalOptionsFromDoc(character)
        : {
          powerAttack: Number(character.tactical?.powerAttack) || 0,
          flanking: Boolean(character.tactical?.flanking)
        };
      const riderWepKey = typeof getRiderWeaponKey === 'function' ? getRiderWeaponKey(wep, wep.name, false) : wep.name;
      const evalResult = RuleEngine.evaluateWeaponAttack(character, wep, {
        ...tacticalOpts,
        grip: character.tactical?.weaponSets?.set1?.grip || '1-Hand',
        activeStance: character.activeStance || 'None',
        activeRiders: typeof getSessionActiveRiders === 'function' ? getSessionActiveRiders(riderWepKey) : []
      });

      const { noCritConfirm, maneuverCrit } = typeof getCombatHouseRules === 'function'
        ? getCombatHouseRules(character)
        : { noCritConfirm: false, maneuverCrit: false };
      const activeMods = (character.tacticalRiders || []).filter(m => m && m.active);
      const precisionRule = character.houseRules?.precisionDamageRule || 'once_per_turn';
      const firstAtk = evalResult.iteratives?.[0] || 0;
      const d20 = Math.floor(Math.random() * 20) + 1;
      const isThreat = d20 >= (Number(evalResult.critMin) || 20);
      const isCrit = isThreat && noCritConfirm;
      const mult = isCrit ? (Number(evalResult.critMult) || 2) : 1;

      // Damage roll
      let diceSides = 6;
      let diceCount = 1;
      const match = String(evalResult.baseDice || wep.dice || '1d6').match(/(\d+)d(\d+)/i);
      if (match) {
        diceCount = parseInt(match[1]) || 1;
        diceSides = parseInt(match[2]) || 6;
      }
      let dmgRollSum = 0;
      const rolls = [];
      for (let i = 0; i < diceCount * mult; i++) {
        const r = Math.floor(Math.random() * diceSides) + 1;
        rolls.push(r);
        dmgRollSum += r;
      }
      const flatDmg = (Number(evalResult.netFlatDamage) || 0) * mult;
      const preRolledExtras = preRollAttackExtras(evalResult, activeMods, 0, isCrit, mult, maneuverCrit, precisionRule);
      const attackPlans = [{
        idx: 1,
        label: `AoO: ${wep.name}`,
        hand: 'main',
        badgeColor: 'amber',
        d20,
        bonus: firstAtk,
        totalAtk: d20 + firstAtk,
        isThreat,
        isCrit,
        mult,
        chargeMult: 1,
        baseDiceFormula: `${diceCount * mult}d${diceSides}`,
        weaponRolls: rolls,
        weaponRollSum: dmgRollSum,
        flatDmg,
        evalResult,
        preRolledExtras,
        breakdown: []
      }];

      const diceList = [{ type: 'd20', value: d20 }];
      rolls.forEach(r => diceList.push({ type: 'd' + diceSides, value: r }));
      preRolledExtras.extraDice3D.forEach(d => diceList.push(d));

      const finalizeAoO = () => {
        renderAttackResults(attackPlans, evalResult, activeMods, maneuverCrit, {
          title: `Attack of Opportunity (AoO): ${wep.name}`,
          rollTitle: `Attack of Opportunity: ${wep.name}`,
          kind: 'aoo',
          icon: '⚡'
        });
      };

      if (window.Dice3D && typeof Dice3D.roll === 'function') {
        try {
          Dice3D.roll(diceList.slice(0, 12), finalizeAoO);
        } catch (e) { finalizeAoO(); }
      } else {
        finalizeAoO();
      }
    }

    function getCombatSkillInfo(skillName) {
      if (!character || !skillName) return { name: skillName || 'Skill', total: 0, formatted: '+0' };
      const target = String(skillName).toLowerCase().trim();
      const isMerged = character.settings?.mergeSkills !== false;

      // 1. Check Consolidated Skills if active or explicitly named
      if (typeof DND35_CONSOLIDATED_SKILLS !== 'undefined' && Array.isArray(DND35_CONSOLIDATED_SKILLS)) {
        const conDef = DND35_CONSOLIDATED_SKILLS.find(c =>
          c.name.toLowerCase() === target ||
          c.key.toLowerCase() === target ||
          (isMerged && c.components.some(comp => comp === target))
        );
        if (conDef && (isMerged || conDef.name.toLowerCase() === target)) {
          const compSkills = (character.skills || []).filter(s => conDef.components.includes(s.key));
          const ranks = Math.max(0, ...compSkills.map(s => Number(s.ranks) || 0));
          const misc = Math.max(0, ...compSkills.map(s => Number(s.misc) || 0));
          const statMod = RuleEngine ? RuleEngine.getAbilityMod(character.abilities?.[conDef.stat] || 10) : 0;
          const acpVal = conDef.acp ? Math.min(0, Number(character.acBreakdown?.acp) || 0) : 0;
          const evalSkillObj = (typeof RuleEngine !== 'undefined' && RuleEngine.evaluateSkillBonus)
            ? RuleEngine.evaluateSkillBonus(character, conDef.key, conDef.name, conDef.stat)
            : { total: Number(character.buffSkillBonus) || 0 };
          const total = ranks + statMod + misc + acpVal + (Number(evalSkillObj.total) || 0);
          return {
            name: skillName,
            total,
            formatted: (total >= 0 ? '+' : '') + total
          };
        }
      }

      // 2. Check Standard Character Skills (exact match first, then includes)
      const skills = character.skills || [];
      let sk = skills.find(s => s && s.name && s.name.toLowerCase().trim() === target);
      if (!sk) {
        sk = skills.find(s => s && s.name && s.name.toLowerCase().includes(target));
      }
      if (!sk) {
        return { name: skillName, total: 0, formatted: '+0' };
      }

      const statMod = RuleEngine ? RuleEngine.getAbilityMod(character.abilities?.[sk.stat] || 10) : 0;
      const acpVal = sk.acp ? Math.min(0, Number(character.acBreakdown?.acp) || 0) : 0;
      const evalSkillObj = (typeof RuleEngine !== 'undefined' && RuleEngine.evaluateSkillBonus)
        ? RuleEngine.evaluateSkillBonus(character, sk.key || sk.name, sk.name, sk.stat)
        : { total: Number(character.buffSkillBonus) || 0 };
      const total = (Number(sk.ranks) || 0) + statMod + (Number(sk.misc) || 0) + acpVal + (Number(evalSkillObj.total) || 0);
      return {
        name: sk.name || skillName,
        total,
        formatted: (total >= 0 ? '+' : '') + total
      };
    }

    function renderCombatSkillsCard() {
      const grid = document.getElementById('combat-skills-grid');
      if (!grid || !character) return;

      const coreSkills = [
        { name: 'Concentration', label: 'Concentration' },
        { name: 'Tumble', label: 'Tumble' },
        { name: 'Jump', label: 'Jump' },
        { name: 'Spot', label: 'Spot / Listen' }
      ];

      const coreLowerSet = new Set(['concentration', 'tumble', 'jump', 'spot', 'spot / listen']);
      const pinnedSkills = (typeof getPinsForDrawer === 'function' ? getPinsForDrawer('combat_skills') : [])
        .filter(p => p && p.name && !coreLowerSet.has(p.name.toLowerCase().trim()));

      const countBadge = document.getElementById('combat-skills-pins-badge');
      if (countBadge) {
        countBadge.textContent = String(coreSkills.length + pinnedSkills.length);
      }

      const coreHtml = coreSkills.map(cs => {
        const info = getCombatSkillInfo(cs.name);
        const safeName = cs.name.replace(/"/g, '&quot;');
        const modColor = info.total >= 0 ? 'text-emerald-400' : 'text-rose-400';
        return `
          <button type="button" data-action="combat:skill-roll" data-skill-name="${safeName}" class="bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-sky-500/50 rounded px-2 py-1.5 text-left text-xs text-slate-200 hover:text-white flex items-center justify-between gap-1.5 transition cursor-pointer" title="Roll 1d20${info.formatted} ${UI.escapeAttr(cs.label)} Check">
            <span class="truncate">${UI.escapeHtml(cs.label)}</span>
            <span class="font-mono font-bold ${modColor} text-xs shrink-0">${info.formatted}</span>
          </button>
        `;
      }).join('');

      const pinnedHtml = pinnedSkills.map(pin => {
        const info = getCombatSkillInfo(pin.name);
        const safeName = String(pin.name).replace(/"/g, '&quot;');
        const modColor = info.total >= 0 ? 'text-sky-300' : 'text-rose-400';
        return `
          <div data-action="combat:skill-roll" data-skill-name="${safeName}" class="bg-sky-950/35 hover:bg-sky-900/50 border border-sky-800/70 hover:border-sky-400 rounded px-2 py-1.5 text-left text-xs text-sky-100 hover:text-white flex items-center justify-between gap-1 transition cursor-pointer group" title="Roll 1d20${info.formatted} ${UI.escapeAttr(pin.name)} Check">
            <span class="truncate font-medium">${UI.escapeHtml(pin.name)}</span>
            <div class="flex items-center gap-1 shrink-0">
              <span class="font-mono font-bold ${modColor} text-xs">${info.formatted}</span>
              <button type="button" data-action="combat:skill-unpin" data-skill-name="${safeName}" class="text-slate-500 hover:text-rose-400 text-[11px] font-bold px-0.5 leading-none transition cursor-pointer" title="Unpin ${UI.escapeAttr(pin.name)} from Combat Skills">×</button>
            </div>
          </div>
        `;
      }).join('');

      const isExpanded = Boolean(window.combatSkillsDrawerExpanded);
      const expandBar = document.getElementById('combat-skills-expand-bar');
      const expandBtn = document.getElementById('btn-toggle-expand-combat-skills');
      if (expandBar && expandBtn) {
        if (pinnedSkills.length > 0) {
          expandBar.classList.remove('hidden');
          expandBtn.innerHTML = isExpanded
            ? `<span>▴ Hide Pinned Skills (${pinnedSkills.length})</span>`
            : `<span>▾ Show Pinned Skills (+${pinnedSkills.length})</span>`;
        } else {
          expandBar.classList.add('hidden');
        }
      }

      grid.innerHTML = isExpanded ? (coreHtml + pinnedHtml) : coreHtml;
    }

    function toggleExpandCombatSkills() {
      window.combatSkillsDrawerExpanded = !window.combatSkillsDrawerExpanded;
      renderCombatSkillsCard();
    }
    window.toggleExpandCombatSkills = toggleExpandCombatSkills;

    function unpinCombatSkill(skillName) {
      if (!character || !skillName) return;
      removeCombatPinByName(skillName);
      saveStateToStorage(true);
      renderAll();
      showDiceTopToast({
        icon: '📌',
        title: 'Skill Unpinned',
        breakdown: `"${skillName}" removed from 🎯 Combat Skills.`,
        total: 'Removed'
      });
    }

    function rollCombatSkill(skillName) {
      const info = getCombatSkillInfo(skillName);
      const bonus = info.total;
      const d20 = Math.floor(Math.random() * 20) + 1;
      const total = d20 + bonus;
      const signStr = bonus >= 0 ? `+ ${bonus}` : `- ${Math.abs(bonus)}`;
      const formulaSign = bonus >= 0 ? `+${bonus}` : `${bonus}`;

      const finalizeSkill = () => {
        const breakdownStr = `d20 (${d20}) ${signStr} = ${total}`;
        addDiceHistoryEntry({
          icon: '🎯',
          title: `${skillName} Check`,
          formula: `d20${formulaSign}`,
          breakdown: breakdownStr,
          total: `${total}`,
          isCrit: d20 === 20
        });
        if (window.Sheet && window.Sheet.results && typeof window.Sheet.results.publish === 'function') {
          window.Sheet.results.publish({
            kind: 'skill',
            title: `${skillName} Check`,
            summary: `${total}`,
            total: String(total),
            isCrit: d20 === 20,
            formula: `d20${formulaSign}`,
            breakdown: breakdownStr
          });
        }
      };

      if (window.Dice3D && typeof Dice3D.roll === 'function') {
        try {
          Dice3D.roll([{ type: 'd20', value: d20 }], finalizeSkill);
        } catch (e) { finalizeSkill(); }
      } else {
        finalizeSkill();
      }
    }

    // --- ACTIVATED ABILITIES & ITEMS (abilities, charged items, consumables) ---
    function renderCockpitConsumables() {
      const listEl = document.getElementById('cockpit-consumables-list');
      if (!listEl) return;

      // 1. Daily-charge items from equipped body slots or inventory (Witchlight Reservoir, Healing Belt, Boots of Speed, etc.)
      const dailyItems = [];
      if (character.bodySlots) {
        Object.entries(character.bodySlots).forEach(([slotKey, item]) => {
          if (!item) return;
          const dc = ensureItemDailyCharges(item);
          if (dc) {
            dailyItems.push({
              item,
              slotKey,
              isSlot: true,
              dailyCharges: dc
            });
          }
        });
      }
      if (Array.isArray(character.gearPool)) {
        character.gearPool.forEach(g => {
          if (!g) return;
          const dc = ensureItemDailyCharges(g);
          if (dc && !dailyItems.some(x => x.item.name === g.name)) {
            dailyItems.push({
              item: g,
              slotKey: null,
              isSlot: false,
              dailyCharges: dc
            });
          }
        });
      }

      // 2. Standard consumables (Potions, Scrolls, Wands)
      const normalConsumables = (character.gearPool || []).filter(g =>
        (g.category === 'Consumable' || (g.name && (g.name.includes('Potion') || g.name.includes('Wand') || g.name.includes('Scroll')))) &&
        !ensureItemDailyCharges(g)
      );

      // 0. Utility and healing sub-powers (engine-derived; attack-roll powers stay in Attack Rotation)
      const activatedAbilities = getCharacterActivatedAbilities(character);
      const wildShapeForm = getCombatActiveFormView();
      const wildShapeHtml = buildWildShapeActivatedCardHtml(wildShapeForm);
      const totalAbilitiesCount = activatedAbilities.length + (wildShapeHtml ? 1 : 0);

      // 0b. Sprint E6: Combat Timers, Morning Routines, Spell Matrix & Contingencies
      const e6Timers = Array.isArray(character.combatTimers) ? character.combatTimers : [];
      const e6Routines = Array.isArray(character.spellcasting?.routines) ? character.spellcasting.routines : [];
      const e6Matrix = (character.spellcasting?.matrix && character.spellcasting.matrix.active) ? character.spellcasting.matrix : null;
      const e6Contingencies = (Array.isArray(character.spellcasting?.contingencies) ? character.spellcasting.contingencies : []).filter(c => c && !c.discharged);
      const e6Count = e6Timers.length + e6Routines.length + (e6Matrix ? 1 : 0) + e6Contingencies.length;

      // Remove any legacy standalone Wild Shape bar outside Activated Abilities & Items
      const legacyWsBar = document.getElementById('cockpit-wild-shape-bar');
      if (legacyWsBar && !listEl.contains(legacyWsBar)) {
        legacyWsBar.remove();
      }

      const consSummary = document.getElementById('combat-consumables-collapsed-summary');
      if (consSummary) {
        const e6Badge = e6Count > 0 ? ` • ${e6Count} Spell Ops` : '';
        consSummary.textContent = `${totalAbilitiesCount} Abilities • ${dailyItems.length} Items • ${normalConsumables.length} Consumables${e6Badge}`;
      }

      const e6ToolbarHtml = buildE6QuickToolbarHtml(e6Matrix);

      if (totalAbilitiesCount === 0 && dailyItems.length === 0 && normalConsumables.length === 0 && e6Count === 0) {
        listEl.innerHTML = `<div class="text-[11px] text-slate-500 italic p-2 text-center">No activated abilities, charged items or consumables.</div>${e6ToolbarHtml}`;
        return;
      }

      const sectionHeader = (icon, label) => `<div class="text-[10px] font-black uppercase tracking-wider text-slate-400 pt-1">${icon} ${label}</div>`;
      let html = '';

      // Abilities (Wild Shape + utility/healing sub-powers)
      if (totalAbilitiesCount > 0) {
        html += sectionHeader('✨', 'Abilities') + wildShapeHtml + (activatedAbilities.length > 0 ? renderSpecialAttackAbilityCardsHtml(character, activatedAbilities) : '');
      }

      // Sprint E6 Sections (Timers & Morning Routines, Spell Matrix, Contingencies)
      if (e6Timers.length > 0 || e6Routines.length > 0) {
        html += buildE6TimersAndRoutinesHtml(e6Timers, e6Routines);
      }
      if (e6Matrix) {
        html += buildE6SpellMatrixHtml(e6Matrix);
      }
      if (e6Contingencies.length > 0) {
        html += buildE6ContingenciesHtml(e6Contingencies);
      }

      // Charged Items (daily-charge items)
      if (dailyItems.length > 0) {
        html += sectionHeader('🔋', 'Charged Items');
        html += dailyItems.map(({ item, slotKey, isSlot, dailyCharges: dc }) => {
          const lower = (item.name || '').toLowerCase();
          const isHeal = lower.includes('heal');
          const isSpeed = lower.includes('speed') || lower.includes('boot');
          const icon = isHeal ? '💚' : (isSpeed ? '🏃' : '⚡');
          const isRoundUnit = (dc.unit === 'rounds' || dc.unit === 'turn');
          const active = isRoundUnit && isItemBuffActive(item);

          if (isRoundUnit) {
            return `
              <div class="bg-slate-900/90 border ${active ? 'border-cyan-500/80 shadow-cyan-950/50 shadow-md ring-1 ring-cyan-500/30' : 'border-amber-900/50 hover:border-amber-500/50'} rounded-lg p-2 flex items-center justify-between gap-2 shadow-sm transition">
                <div class="min-w-0 flex-1">
                  <div class="text-xs font-bold text-amber-200 flex items-center gap-1.5 truncate">
                    <span>${icon}</span>
                    <span class="truncate">${UI.escapeHtml(item.name)}</span>
                    ${isSlot ? `<span class="text-[10px] font-mono px-1 rounded bg-slate-800 text-amber-300 border border-slate-700 uppercase">${slotKey}</span>` : ''}
                    ${active ? `<span class="px-1.5 rounded text-[10px] font-extrabold bg-cyan-950 text-cyan-300 border border-cyan-400 shadow-sm animate-pulse">⚡ ACTIVE</span>` : ''}
                  </div>
                  <div class="text-[10px] text-slate-400 flex items-center gap-1.5 mt-0.5">
                    <span class="text-slate-500">Daily:</span>
                    <span class="font-mono font-bold text-amber-400 bg-amber-950/90 px-1.5 py-0.5 rounded border border-amber-600/50 shadow-inner">⚡ ${dc.current}/${dc.max}</span>
                    <span class="text-slate-500">${UI.escapeHtml(dc.unit || 'rounds')}</span>
                  </div>
                </div>
                <div class="flex items-center gap-1.5 shrink-0">
                  <button type="button" data-action="combat:cast-daily-round-item" data-encoded-name="${encodeURIComponent(item.name)}" data-slot-key="${slotKey || ''}"
                          class="py-1 px-2.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-extrabold text-[11px] rounded-lg shadow transition active:scale-95 flex items-center gap-1 cursor-pointer"
                          title="Spend 1 Round & Activate" ${dc.current <= 0 ? 'disabled' : ''}>
                    <span>✨</span>
                    <span>Cast (+1)</span>
                  </button>
                  <button type="button" data-action="combat:discharge-daily-round-item" data-encoded-name="${encodeURIComponent(item.name)}" data-slot-key="${slotKey || ''}"
                          class="py-1 px-2.5 bg-gradient-to-r from-rose-800 to-red-700 hover:from-rose-700 hover:to-red-600 text-white font-extrabold text-[11px] rounded-lg shadow transition active:scale-95 flex items-center gap-1 cursor-pointer ${!active ? 'opacity-40 cursor-not-allowed' : ''}"
                          title="End Effect" ${!active ? 'disabled' : ''}>
                    <span>🛑</span>
                    <span>End</span>
                  </button>
                </div>
              </div>
            `;
          }

          const opts = getItemDailyOptions(item);
          const hasMultipleOpts = opts.length > 1;
          const btnLabel = hasMultipleOpts ? 'Select & Use' : 'Use (-1)';

          return `
            <div class="bg-slate-900/90 border border-amber-900/50 hover:border-amber-500/50 rounded-lg p-2 flex items-center justify-between gap-2 shadow-sm transition">
              <div class="min-w-0 flex-1">
                <div class="text-xs font-bold text-amber-200 flex items-center gap-1.5 truncate">
                  <span>${icon}</span>
                  <span class="truncate">${UI.escapeHtml(item.name)}</span>
                  ${isSlot ? `<span class="text-[10px] font-mono px-1 rounded bg-slate-800 text-amber-300 border border-slate-700 uppercase">${slotKey}</span>` : ''}
                </div>
                <div class="text-[10px] text-slate-400 flex items-center gap-1.5 mt-0.5">
                  <span class="text-slate-500">Daily:</span>
                  <span class="font-mono font-bold text-amber-400 bg-amber-950/90 px-1.5 py-0.5 rounded border border-amber-600/50 shadow-inner">⚡ ${dc.current}/${dc.max}</span>
                  <span class="text-slate-500">${UI.escapeHtml(dc.unit || 'charges')}</span>
                </div>
              </div>
              <div class="flex items-center gap-1 shrink-0">
                ${isSlot ? `
                  <div class="inline-flex items-center rounded border border-slate-700 bg-slate-800 text-[10px] font-mono overflow-hidden">
                    <button type="button" data-action="combat:spend-slot-charge" data-slot-key="${slotKey}" data-amount="1" title="Spend 1 Charge" class="px-1.5 py-0.5 text-slate-300 hover:text-white hover:bg-slate-700 transition cursor-pointer" ${dc.current <= 0 ? 'disabled' : ''}>-</button>
                    <button type="button" data-action="combat:restore-slot-charge" data-slot-key="${slotKey}" data-amount="1" title="Restore 1 Charge" class="px-1.5 py-0.5 text-slate-300 hover:text-white hover:bg-slate-700 transition cursor-pointer" ${dc.current >= dc.max ? 'disabled' : ''}>+</button>
                  </div>
                ` : ''}
                <button type="button" data-action="combat:consume-cockpit-daily-item" data-encoded-name="${encodeURIComponent(item.name)}" data-slot-key="${slotKey || ''}"
                        class="py-1 px-2.5 bg-gradient-to-r from-amber-600 to-yellow-600 hover:from-amber-500 hover:to-yellow-500 text-slate-950 font-extrabold text-[11px] rounded-lg shadow transition active:scale-95 flex items-center gap-1 cursor-pointer"
                        ${dc.current <= 0 ? 'disabled' : ''}>
                  <span>${icon}</span>
                  <span>${btnLabel}</span>
                </button>
              </div>
            </div>
          `;
        }).join('');
      }

      // Standard Consumables (Potions, Scrolls, etc.)
      if (normalConsumables.length > 0) {
        html += sectionHeader('🧪', 'Consumables');
        html += normalConsumables.map((item) => {
          const isPotion = item.name.toLowerCase().includes('potion');
          const isWand = item.name.toLowerCase().includes('wand');
          const isScroll = item.name.toLowerCase().includes('scroll');
          const icon = isPotion ? '🧪' : (isWand ? '✨' : '📜');
          const btnColor = isPotion ? 'from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500' : 'from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500';

          const plan = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.parseConsumablePlan === 'function')
            ? RuleEngine.parseConsumablePlan(item, item.effect || item.desc)
            : null;
          const verb = isPotion ? 'Drink' : (isWand ? 'Activate' : (isScroll ? 'Read' : 'Use'));
          const actionLabel = plan && plan.badgeText ? `${verb} (${plan.badgeText})` : verb;

          return `
            <div class="bg-slate-900/80 border border-slate-800 rounded-lg p-2 flex items-center justify-between gap-2 shadow-sm">
              <div class="min-w-0 flex-1">
                <div class="text-xs font-bold text-white flex items-center gap-1.5 truncate">
                  <span>${icon}</span>
                  <span class="truncate">${UI.escapeHtml(item.name)}</span>
                </div>
                <div class="text-[10px] text-slate-400">Qty: <strong class="text-amber-400 font-mono">${item.qty || 1}</strong> • ${UI.escapeHtml(item.desc ? item.desc.slice(0, 32) + '...' : '')}</div>
              </div>
              <button type="button" data-action="combat:consume-cockpit-item" data-encoded-name="${encodeURIComponent(item.name)}" class="shrink-0 py-1 px-2.5 bg-gradient-to-r ${btnColor} text-white font-extrabold text-[11px] rounded-lg shadow transition active:scale-95 flex items-center gap-1 cursor-pointer" ${(item.qty || 1) <= 0 ? 'disabled' : ''}>
                <span>${icon}</span>
                <span>${actionLabel}</span>
              </button>
            </div>
          `;
        }).join('');
      }

      html += e6ToolbarHtml;
      listEl.innerHTML = html;
    }

    function consumeCockpitItem(encodedName) {
      const name = decodeURIComponent(encodedName);

      // If it is a daily-charge item, automatically route to consumeCockpitDailyItem
      let dailyItem = null;
      let dailySlotKey = null;
      if (character.bodySlots) {
        for (const [sk, sItem] of Object.entries(character.bodySlots)) {
          if (sItem && sItem.name === name && ensureItemDailyCharges(sItem)) {
            dailyItem = sItem;
            dailySlotKey = sk;
            break;
          }
        }
      }
      if (!dailyItem && Array.isArray(character.gearPool)) {
        const gItem = character.gearPool.find(g => g && g.name === name);
        if (gItem && ensureItemDailyCharges(gItem)) {
          dailyItem = gItem;
        }
      }
      if (dailyItem) {
        consumeCockpitDailyItem(encodedName, dailySlotKey);
        return;
      }

      // One code path with the Inventory page: the store's 'consumable/use' reducer (via consumeItem3D)
      // applies the item's V3 plan (healing, condition cures, damage) and decrements the quantity.
      const item = (character.gearPool || []).find(g => g && g.name === name);
      if (!item || (item.qty !== undefined && item.qty !== null && Number(item.qty) <= 0)) {
        showDiceTopToast({ icon: '⚠️', title: 'Depleted', breakdown: `No ${name} remaining in inventory.`, total: '0 Left' });
        return;
      }
      if (typeof consumeActionEconomy === 'function') {
        consumeActionEconomy('standard', name);
      }
      consumeItem3D('pool', item.id);
    }

    // ====================================================
    // 🐾 COMPANION & MOUNT COMBAT (ADR-058 Faz 1b)
    // ====================================================
    function getActiveCombatCompanion() {
      if (!character) return null;
      if (window.CharStore && typeof window.CharStore.getActiveCompanion === 'function') {
        return window.CharStore.getActiveCompanion(character);
      }
      const list = Array.isArray(character.companions) ? character.companions.filter(c => c && c.baseMonsterId) : [];
      if (list.length === 0) return null;
      return list.find(c => String(c.id) === String(character.activeCompanionId)) || list[0];
    }

    function getActiveCombatCompanionStats() {
      const activeComp = getActiveCombatCompanion();
      if (!activeComp) return null;
      const sheetList = window.CharStore?.getSheet?.()?.companions?.list;
      if (Array.isArray(sheetList)) {
        const hit = sheetList.find(s => String(s.id) === String(activeComp.id));
        if (hit) return hit;
      }
      if (window.RuleEngine && typeof window.RuleEngine.calculateCompanionStats === 'function') {
        return window.RuleEngine.calculateCompanionStats(character, activeComp);
      }
      return null;
    }

    // =========================================================================
    // ADR-058 Faz 2: Wild Shape / Alternate Form Cockpit Bar & Picker Modal
    // =========================================================================
    function getCombatActiveFormView() {
      if (window.CharStore && typeof window.CharStore.getSheet === 'function') {
        const s = window.CharStore.getSheet();
        if (s && s.activeForm) return s.activeForm;
      }
      if (typeof RuleEngine !== 'undefined' && typeof RuleEngine.deriveActiveFormView === 'function') {
        return RuleEngine.deriveActiveFormView(character);
      }
      return { active: false, eligible: false };
    }

    function buildWildShapeActivatedCardHtml(af) {
      if (!af || (!af.eligible && !af.active)) return '';

      if (!af.active) {
        const typesStr = Array.isArray(af.allowedTypes) ? af.allowedTypes.join('/') : 'Animal';
        return `
          <div id="cockpit-wild-shape-bar" class="px-2.5 py-1.5 rounded-xl bg-slate-900/90 border border-emerald-700/50 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div class="flex items-center gap-1.5 min-w-0">
              <span class="text-emerald-400 font-black text-sm">🐾</span>
              <span class="font-bold text-emerald-300">Wild Shape</span>
              <span class="text-[10px] font-mono text-slate-400">(Normal: ${af.dailyUses || 1}/day${af.elementalDailyUses > 0 ? ` • ⚡ Elemental: ${af.elementalDailyUses}/day` : ''} • ≤${af.maxHd || 5} HD • ${UI.escapeHtml(typesStr)} • ${af.durationHours || 5}h)</span>
            </div>
            <button type="button" data-action="combat:open-wild-shape-modal" class="px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white font-bold text-[11px] shadow-sm transition cursor-pointer">Assume Form</button>
          </div>
        `;
      }

      const natBtns = (af.naturalAttacks || []).map((atk, idx) => {
        const sign = atk.attackBonus >= 0 ? '+' : '';
        const cnt = atk.count > 1 ? `${atk.count}× ` : '';
        return `
          <button type="button" data-action="combat:roll-form-attack" data-atk-idx="${idx}"
                  class="px-1.5 py-0.5 rounded bg-slate-950 hover:bg-emerald-950 border border-emerald-700/60 text-[10px] font-mono text-emerald-300 hover:text-white transition cursor-pointer inline-flex items-center gap-1">
            <span>⚔️</span>
            <span class="font-bold">${UI.escapeHtml(cnt + atk.name)}</span>
            <span class="text-amber-300">${sign}${atk.attackBonus}</span>
            <span class="text-slate-400">(${UI.escapeHtml(atk.damageFormula)})</span>
            ${atk.special ? `<span class="text-[10px] px-1 rounded bg-emerald-900/80 text-emerald-200 border border-emerald-600/50">${UI.escapeHtml(String(atk.special))}</span>` : ''}
          </button>
        `;
      }).join('');

      return `
        <div id="cockpit-wild-shape-bar" class="p-2.5 rounded-xl bg-emerald-950/60 border border-emerald-500/70 space-y-2 text-xs shadow-sm">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap items-center gap-1.5 min-w-0">
              <span class="font-black text-emerald-300">🐾 ${UI.escapeHtml(af.name)}</span>
              <span class="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-950 text-emerald-300 border border-emerald-700/60">${UI.escapeHtml(af.size || 'Medium')} • ${Number(af.hd) || 1} HD • NA +${Number(af.naturalArmor) || 0}</span>
              ${af.canCastSpells ? '<span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-sky-950 text-sky-300 border border-sky-700/60">✨ Natural Spell</span>' : '<span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-950 text-slate-400 border border-slate-700">🔇 No Speech</span>'}
            </div>
            <div class="flex items-center gap-1.5">
              <button type="button" data-action="combat:open-wild-shape-modal" class="px-2 py-0.5 rounded bg-slate-900 hover:bg-slate-800 text-emerald-300 border border-emerald-700/60 text-[10px] font-bold cursor-pointer transition">Change Form</button>
              <button type="button" data-action="combat:revert-wild-shape" class="px-2 py-0.5 rounded bg-rose-950/80 hover:bg-rose-800 text-rose-200 border border-rose-600/60 text-[10px] font-bold cursor-pointer transition">Revert</button>
            </div>
          </div>
          ${natBtns ? `<div class="flex flex-wrap items-center gap-1.5">${natBtns}</div>` : ''}
        </div>
      `;
    }

    function renderCockpitWildShapeBar() {
      renderCockpitConsumables();
    }

    function openWildShapeModal() {
      if (window.CalmModals && window.CalmModals.isCalmActive()) {
        window.CalmModals.openWildShapeModal();
        return;
      }
      let modal = document.getElementById('wild-shape-picker-modal');
      if (!modal) {
        modal = document.createElement('div');
        modal.id = 'wild-shape-picker-modal';
        modal.className = 'fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3';
        modal.innerHTML = `
          <div class="bg-slate-900 border border-emerald-600/60 rounded-2xl w-full max-w-2xl flex flex-col shadow-2xl overflow-hidden" style="max-height:85vh">
            <div class="px-4 py-3 border-b border-slate-800 flex items-center justify-between gap-2 bg-slate-950/60">
              <div>
                <h3 class="text-sm font-black text-emerald-300">🐾 Assume Wild Shape Form (Alternate Form)</h3>
                <p id="wild-shape-modal-subtitle" class="text-[11px] text-slate-400"></p>
              </div>
              <button type="button" data-action="combat:close-wild-shape-modal" class="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white font-bold cursor-pointer">✕</button>
            </div>
            <div class="p-3 border-b border-slate-800">
              <input id="wild-shape-search-input" type="text" data-input-action="combat:filter-wild-shape" placeholder="Search eligible forms (e.g. Dire Bear, Leopard, Eagle, Air Elemental)..."
                     class="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500" />
            </div>
            <div id="wild-shape-picker-list" class="p-3 overflow-y-auto space-y-2 flex-1"></div>
          </div>
        `;
        document.body.appendChild(modal);
      }
      modal.classList.remove('hidden');
      const input = document.getElementById('wild-shape-search-input');
      if (input) input.value = '';
      renderWildShapePickerList('');
    }

    function renderWildShapePickerList(query) {
      const listEl = document.getElementById('wild-shape-picker-list');
      const subEl = document.getElementById('wild-shape-modal-subtitle');
      if (!listEl) return;
      const af = getCombatActiveFormView();
      const maxHd = Math.max(1, Number(af.maxHd) || 5);
      const allowedTypes = new Set((af.allowedTypes || ['Animal']).map(t => String(t).toLowerCase()));
      const allowedSizes = new Set((af.allowedSizes || ['Small', 'Medium']).map(s => String(s).toLowerCase()));
      const elemSizes = new Set((af.elementalAllowedSizes || []).map(s => String(s).toLowerCase()));

      if (subEl) {
        subEl.textContent = `Effective Druid Level ${af.effectiveLevel || 5} • Max ${maxHd} HD • Types: ${(af.allowedTypes || ['Animal']).join(', ')} • Sizes: ${(af.allowedSizes || ['Small', 'Medium']).join(', ')}`;
      }

      const comp = window.SrdCompendium;
      let allMonsters = [];
      if (comp && typeof comp.getByType === 'function') {
        allMonsters = comp.getByType('Monster') || [];
      } else if (comp && typeof comp.getAll === 'function') {
        allMonsters = (comp.getAll() || []).filter(m => m && m.type === 'Monster');
      } else if (comp && Array.isArray(comp.monsters)) {
        allMonsters = comp.monsters;
      }
      if (allMonsters.length === 0 && comp && typeof comp.ensureChunkLoaded === 'function') {
        listEl.innerHTML = '<div class="p-4 text-center text-xs text-slate-400">Loading Bestiary forms...</div>';
        comp.ensureChunkLoaded('srd_monsters.json').then(() => renderWildShapePickerList(query));
        return;
      }
      const q = String(query || '').toLowerCase().trim();

      const eligibleForms = allMonsters.filter(m => {
        if (!m || !m.id || !m.name) return false;
        const mBlock = (m.monster && typeof m.monster === 'object') ? m.monster : m;
        const cType = String(mBlock.creatureType || m.category || '').toLowerCase().trim();
        if (!allowedTypes.has(cType)) return false;
        const sz = String(mBlock.size || m.size || 'Medium').toLowerCase().trim();
        if (cType === 'elemental') {
          if (!elemSizes.has(sz)) return false;
        } else if (!allowedSizes.has(sz)) {
          return false;
        }
        const hd = Number(mBlock.hitDice?.count || 1);
        if (hd > maxHd) return false;
        if (q) {
          const hay = `${m.name} ${cType} ${sz}`.toLowerCase();
          if (!q.split(/\s+/).every(tok => hay.includes(tok))) return false;
        }
        return true;
      }).sort((a, b) => {
        const hdA = Number(a.monster?.hitDice?.count || 1);
        const hdB = Number(b.monster?.hitDice?.count || 1);
        if (hdB !== hdA) return hdB - hdA;
        return String(a.name).localeCompare(String(b.name));
      });

      if (eligibleForms.length === 0) {
        listEl.innerHTML = '<div class="p-4 text-center text-xs text-slate-400">No eligible Wild Shape forms match your filter.</div>';
        return;
      }

      listEl.innerHTML = eligibleForms.slice(0, 60).map(m => {
        const ch = (typeof RuleEngine !== 'undefined' && RuleEngine.buildMonsterChassis) ? RuleEngine.buildMonsterChassis(m) : null;
        const mBlock = (m.monster && typeof m.monster === 'object') ? m.monster : m;
        const hd = Number(mBlock.hitDice?.count || ch?.baseHd || 1);
        const sz = mBlock.size || ch?.size || 'Medium';
        const cType = mBlock.creatureType || m.category || 'Animal';
        const abi = ch?.abilities || mBlock.abilities || {};
        const na = Number(ch?.baseNaturalArmor ?? ch?.naturalArmor ?? mBlock.ac?.naturalArmor ?? 0);
        const spd = ch?.speeds?.land || mBlock.speeds?.land || 30;
        const isCurrent = af.active && af.baseMonsterId === m.id;
        return `
          <div class="p-2.5 rounded-xl bg-slate-950/80 border ${isCurrent ? 'border-emerald-400 ring-1 ring-emerald-500/40' : 'border-slate-800 hover:border-emerald-600/60'} flex flex-wrap items-center justify-between gap-2 transition">
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-1.5 flex-wrap">
                <span class="font-bold text-xs text-white">${UI.escapeHtml(m.name)}</span>
                <span class="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-900 text-emerald-300 border border-slate-700">${UI.escapeHtml(sz)} ${UI.escapeHtml(cType)} • ${hd} HD</span>
                <span class="text-[10px] font-mono text-slate-400">NA +${na} • ${spd} ft</span>
              </div>
              <div class="text-[10px] font-mono text-slate-400 mt-1">STR ${abi.str || 10} · DEX ${abi.dex || 10} · CON ${abi.con || 10}</div>
            </div>
            <button type="button" data-action="combat:assume-wild-shape" data-monster-id="${UI.escapeAttr(m.id)}" data-monster-name="${UI.escapeAttr(m.name)}"
                    class="px-2.5 py-1 rounded-lg ${isCurrent ? 'bg-emerald-800 text-emerald-200' : 'bg-emerald-600 hover:bg-emerald-500 text-white'} font-bold text-[11px] cursor-pointer transition">
              ${isCurrent ? 'Active' : 'Assume'}
            </button>
          </div>
        `;
      }).join('');
    }

    function assumeWildShapeForm(monsterId, monsterName) {
      if (!monsterId) return;
      let usedStore = false;
      if (window.CharStore && typeof window.CharStore.dispatch === 'function') {
        if (!window.CharStore.getDoc()) window.CharStore._syncExternalCharacterRef(character);
        window.CharStore.dispatch({
          type: 'form/activate',
          payload: { baseMonsterId: monsterId, kind: 'wild_shape', name: monsterName || monsterId },
          meta: { label: `Wild Shape: ${monsterName || monsterId}` }
        });
        usedStore = true;
      } else if (character) {
        character.activeForm = { active: true, kind: 'wild_shape', baseMonsterId: monsterId, name: monsterName || monsterId };
      }
      const modal = document.getElementById('wild-shape-picker-modal');
      if (modal) modal.classList.add('hidden');
      if (typeof renderAll === 'function') renderAll({ skipRecompute: usedStore });
      if (typeof showToast === 'function') showToast(`Assumed Wild Shape: ${monsterName || monsterId}.`, 'success');
    }

    function revertWildShapeForm() {
      let usedStore = false;
      if (window.CharStore && typeof window.CharStore.dispatch === 'function') {
        if (!window.CharStore.getDoc()) window.CharStore._syncExternalCharacterRef(character);
        window.CharStore.dispatch({ type: 'form/revert', payload: {}, meta: { label: 'Revert Wild Shape' } });
        usedStore = true;
      } else if (character) {
        character.activeForm = null;
      }
      if (typeof renderAll === 'function') renderAll({ skipRecompute: usedStore });
      if (typeof showToast === 'function') showToast('Reverted to true form.', 'info');
    }

    function rollWildShapeNaturalAttack(atkIdx) {
      const af = getCombatActiveFormView();
      if (!af || !af.active || !Array.isArray(af.naturalAttacks) || !af.naturalAttacks[atkIdx]) return;
      const atk = af.naturalAttacks[atkIdx];
      const atkBonus = Number(atk.attackBonus) || 0;
      const d20 = Math.floor(Math.random() * 20) + 1;
      const totalAtk = d20 + atkBonus;
      const dmgRes = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.rollDiceFormula === 'function')
        ? RuleEngine.rollDiceFormula(atk.damageFormula || '1d4')
        : { total: Math.max(1, Number(atk.damageBonus) || 1) };
      const msg = `${af.name} — ${atk.name}: Atk ${totalAtk >= 0 ? '+' : ''}${totalAtk} (d20:${d20} ${atkBonus >= 0 ? '+' : ''}${atkBonus}) • Dmg ${dmgRes.total} (${atk.damageFormula || '1d4'} ${atk.dmgType || ''})`.trim();
      const finishWildRoll = () => {
        if (typeof addDiceHistoryEntry === 'function') {
          addDiceHistoryEntry({
            icon: '🐾',
            title: `${af.name}: ${atk.name}`,
            formula: `1d20${atkBonus >= 0 ? '+' : ''}${atkBonus} & ${atk.damageFormula || '1d4'}`,
            breakdown: msg,
            total: `${dmgRes.total} Dmg`,
            isCrit: d20 === 20
          });
        } else if (typeof showToast === 'function') {
          showToast(msg, 'info');
        }
        if (typeof appendToCombatLog === 'function') appendToCombatLog(msg);
        if (window.Sheet && window.Sheet.results && typeof window.Sheet.results.publish === 'function') {
          window.Sheet.results.publish({
            kind: 'attack',
            title: `${af.name} — ${atk.name}`,
            summary: `Atk ${totalAtk >= 0 ? '+' : ''}${totalAtk} • ${dmgRes.total} Dmg`,
            total: `${dmgRes.total} Dmg`,
            isCrit: d20 === 20,
            formula: `1d20${atkBonus >= 0 ? '+' : ''}${atkBonus} & ${atk.damageFormula || '1d4'}`,
            breakdown: msg
          });
        }
      };
      if (window.Dice3D && typeof Dice3D.roll === 'function') {
        try {
          Dice3D.roll([{ type: 'd20', value: d20 }], finishWildRoll);
        } catch (e) { finishWildRoll(); }
      } else {
        finishWildRoll();
      }
    }

    function renderCockpitCompanionCard() {
      const contentEl = document.getElementById('cockpit-companion-content');
      const badgeEl = document.getElementById('combat-companion-hp-badge');
      const summaryEl = document.getElementById('combat-companion-collapsed-summary');
      if (!contentEl) return;

      const activeComp = getActiveCombatCompanion();
      if (!character || !activeComp || !activeComp.baseMonsterId) {
        const isEligible = typeof window.isCharacterCompanionEligible === 'function'
          ? window.isCharacterCompanionEligible(character)
          : false;
        if (badgeEl) badgeEl.textContent = 'HP: --/--';
        if (summaryEl) summaryEl.textContent = isEligible ? 'No Companion' : 'Prerequisites Not Met';

        if (!isEligible) {
          contentEl.innerHTML = `
            <div class="p-3 text-center bg-slate-950/60 rounded-xl border border-slate-800 text-xs text-slate-400 space-y-2">
              <div class="flex items-center justify-center gap-1.5 text-slate-300 font-bold">
                <span>🔒</span>
                <span>Companion &amp; Mount Locked (Prerequisites Not Met)</span>
              </div>
              <p class="text-[11px] text-slate-500">Add a required feat or class feature (<strong class="text-amber-400/90">Animal Companion</strong>, <strong class="text-purple-400/90">Summon Familiar</strong>, <strong class="text-sky-400/90">Special Mount</strong>, <strong class="text-rose-400">Fiendish Servant</strong>, <strong class="text-amber-300/90">Obtain Familiar</strong>, or <strong class="text-emerald-400/90">Wild Cohort</strong>) in the <strong class="text-slate-300">Character</strong> tab before binding a companion.</p>
            </div>
          `;
        } else {
          contentEl.innerHTML = `
            <div class="p-3 text-center bg-slate-950/60 rounded-xl border border-slate-800 text-xs text-slate-400 space-y-2">
              <div class="flex items-center justify-center gap-1.5 text-amber-400 font-bold">
                <span>🐾</span>
                <span>No Active Companion or Mount</span>
              </div>
              <p class="text-[11px] text-slate-500">Bind or summon an Animal Companion, Familiar, Special Mount, or Fiendish Servant to manage attacks &amp; health in combat.</p>
              <button type="button" data-action="combat:open-companion-modal" class="ui-btn-sm h-7 px-3 bg-amber-600 hover:bg-amber-500 text-white rounded-lg font-bold text-xs shadow transition cursor-pointer inline-flex items-center gap-1.5 mx-auto">
                <span>➕</span>
                <span>Select / Summon Companion</span>
              </button>
            </div>
          `;
        }
        return;
      }

      const stats = getActiveCombatCompanionStats();

      if (!stats) {
        if (window.RuleEngine && typeof window.RuleEngine.ensureBestiaryHydrated === 'function' && window.RuleEngine.ensureBestiaryHydrated()) {
          contentEl.innerHTML = `
            <div class="p-2 text-center text-xs text-amber-300 bg-amber-950/30 rounded-lg border border-amber-700/60">
              Loading Bestiary data for companion...
            </div>
          `;
          return;
        }
        contentEl.innerHTML = `
          <div class="p-2 text-center text-xs text-rose-400 bg-rose-950/40 rounded-lg border border-rose-800">
            Unable to calculate companion stats. Ensure Bestiary data is loaded.
          </div>
        `;
        return;
      }

      // Update Header Badges
      if (badgeEl) {
        badgeEl.textContent = `HP: ${stats.hp.current}/${stats.hp.max} (${stats.totalHd} HD)`;
      }
      if (summaryEl) {
        const primaryAtk = stats.attacks[0] ? `${stats.attacks[0].name} ${stats.attacks[0].formattedAttack}` : 'Ready';
        summaryEl.textContent = `${stats.customName} (${stats.baseName}) • HP ${stats.hp.current}/${stats.hp.max} • AC ${stats.ac.total} • ${primaryAtk}`;
      }

      const hpPercent = Math.max(0, Math.min(100, Math.round((stats.hp.current / (stats.hp.max || 1)) * 100)));
      let hpBarColor = 'bg-emerald-500';
      if (hpPercent <= 25) hpBarColor = 'bg-rose-600';
      else if (hpPercent <= 50) hpBarColor = 'bg-amber-500';

      const typeLabel = stats.type === 'familiar' ? 'Familiar'
        : (stats.type === 'special_mount' ? 'Special Mount'
          : (stats.type === 'fiendish_servant' ? 'Fiendish Servant' : 'Animal Companion'));
      const icon = stats.type === 'familiar' ? '🦉'
        : (stats.type === 'special_mount' ? '🐎'
          : (stats.type === 'fiendish_servant' ? '🦇' : '🐺'));
      const allComps = Array.isArray(character.companions) ? character.companions.filter(c => c && c.baseMonsterId) : [];
      const switcherHtml = allComps.length > 1 ? `
        <div class="flex items-center gap-1 flex-wrap">
          ${allComps.map(c => {
            const isAct = String(c.id) === String(activeComp.id);
            const cIcon = (c.entityKind || c.type) === 'familiar' ? '🦉'
              : ((c.entityKind || c.type) === 'special_mount' ? '🐎'
                : ((c.entityKind || c.type) === 'fiendish_servant' ? '🦇' : '🐺'));
            return `<button type="button" data-action="combat:select-companion" data-comp-id="${UI.escapeAttr(c.id)}" class="ui-btn-xs h-5 px-2 rounded-full text-[10px] font-bold border transition cursor-pointer ${isAct ? 'bg-amber-600 text-white border-amber-400 shadow' : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-amber-500/60'}">${cIcon} ${safeEscapeHtml(c.name || c.baseMonsterId)}</button>`;
          }).join('')}
        </div>
      ` : '';

      contentEl.innerHTML = `
        ${switcherHtml}
        <!-- Top Title & Level Bar -->
        <div class="flex items-center justify-between gap-2 bg-slate-950/70 p-2 rounded-lg border border-slate-800">
          <div class="flex items-center gap-2 min-w-0">
            <span class="text-base shrink-0">${icon}</span>
            <div class="min-w-0">
              <div class="flex items-center gap-1.5 flex-wrap">
                <span class="text-xs font-black text-amber-300 truncate">${safeEscapeHtml(stats.customName)}</span>
                <span class="text-[10px] text-slate-400 font-mono truncate">(${safeEscapeHtml(stats.baseName)} • ${typeLabel})</span>
              </div>
              <div class="text-[10px] text-slate-400 font-mono">
                Level Bracket: <strong class="text-white">${stats.effectiveLevel}</strong> • Size: <strong class="text-slate-300">${stats.size}</strong>
              </div>
            </div>
          </div>
          <div class="flex items-center gap-1 shrink-0">
            <button type="button" data-action="combat:open-companion-modal" class="ui-btn-xs h-6 px-2 text-[10px] font-bold text-slate-300 hover:text-amber-300 bg-slate-900 hover:bg-slate-800 rounded border border-slate-700 transition flex items-center gap-1 cursor-pointer" title="Manage Companion Configuration">
              <span>⚙️</span>
              <span>Manage</span>
            </button>
          </div>
        </div>

        <!-- HP Bar & Quick +/- Controls -->
        <div class="bg-slate-950/80 p-2 rounded-lg border border-slate-800 space-y-1.5">
          <div class="flex items-center justify-between text-xs">
            <div class="flex items-center gap-1.5 font-bold">
              <span class="text-rose-400">❤️</span>
              <span class="text-white">Hit Points:</span>
              <span class="font-mono text-emerald-400 font-black">${stats.hp.current}</span>
              <span class="text-slate-500">/</span>
              <span class="font-mono text-slate-300">${stats.hp.max}</span>
              <span class="text-[10px] text-slate-500 font-mono font-normal">(${stats.totalHd} HD)</span>
            </div>
            <!-- Quick HP Adjusters -->
            <div class="inline-flex items-center gap-1">
              <button type="button" data-action="combat:adjust-companion-hp" data-delta="-5" class="h-5 px-1.5 rounded bg-rose-950/80 hover:bg-rose-900 border border-rose-700/60 text-rose-300 font-mono font-bold text-[10px] transition cursor-pointer" title="Damage -5">-5</button>
              <button type="button" data-action="combat:adjust-companion-hp" data-delta="-1" class="h-5 px-1.5 rounded bg-rose-950/80 hover:bg-rose-900 border border-rose-700/60 text-rose-300 font-mono font-bold text-[10px] transition cursor-pointer" title="Damage -1">-1</button>
              <button type="button" data-action="combat:adjust-companion-hp" data-delta="1" class="h-5 px-1.5 rounded bg-emerald-950/80 hover:bg-emerald-900 border border-emerald-700/60 text-emerald-300 font-mono font-bold text-[10px] transition cursor-pointer" title="Heal +1">+1</button>
              <button type="button" data-action="combat:adjust-companion-hp" data-delta="5" class="h-5 px-1.5 rounded bg-emerald-950/80 hover:bg-emerald-900 border border-emerald-700/60 text-emerald-300 font-mono font-bold text-[10px] transition cursor-pointer" title="Heal +5">+5</button>
            </div>
          </div>
          <!-- Progress Bar -->
          <div class="w-full bg-slate-900 rounded-full h-2 overflow-hidden border border-slate-800">
            <div class="h-full transition-all duration-300 ${hpBarColor}" style="width: ${hpPercent}%"></div>
          </div>
        </div>

        <!-- 3-Column Defensive & Mobility Strip -->
        <div class="grid grid-cols-3 gap-1.5 text-center font-mono">
          <div class="bg-slate-950/80 p-1.5 rounded-lg border border-slate-800">
            <div class="text-[10px] uppercase font-bold text-slate-400">Armor Class</div>
            <div class="text-sm font-black text-amber-300">${stats.ac.total}</div>
            <div class="text-[10px] text-slate-500">Touch ${stats.ac.touch} • FF ${stats.ac.flatFooted}</div>
          </div>
          <div class="bg-slate-950/80 p-1.5 rounded-lg border border-slate-800">
            <div class="text-[10px] uppercase font-bold text-slate-400">Saving Throws</div>
            <div class="text-xs font-black text-emerald-400">
              +${stats.saves.fort} / +${stats.saves.ref} / +${stats.saves.will}
            </div>
            <div class="text-[10px] text-slate-500">Fort / Ref / Will</div>
          </div>
          <div class="bg-slate-950/80 p-1.5 rounded-lg border border-slate-800">
            <div class="text-[10px] uppercase font-bold text-slate-400">Speed &amp; BAB</div>
            <div class="text-xs font-black text-sky-300">${stats.speed.land} ft</div>
            <div class="text-[10px] text-slate-500">BAB: +${stats.bab}</div>
          </div>
        </div>

        <!-- Attacks Rotation Buttons (Shared PC Attack Rotation Style — Phase P5 #11) -->
        <div class="space-y-1.5">
          <div class="text-[10px] font-bold uppercase tracking-wider text-amber-400 flex items-center justify-between">
            <span>⚔️ ATTACK ROTATION</span>
            <span class="text-slate-500 font-mono text-[10px]">${stats.attacks.reduce((sum, a) => sum + (Number(a.count) || 1), 0)} Strikes</span>
          </div>
          ${(() => {
            const expanded = [];
            (stats.attacks || []).forEach((atk, idx) => {
              const cnt = Math.max(1, Number(atk.count) || 1);
              for (let c = 0; c < cnt; c++) {
                const isSec = atk.primary === false;
                expanded.push({
                  label: cnt > 1 ? `${atk.name} ${c + 1}` : atk.name,
                  bonus: atk.attackBonus,
                  subtitle: atk.formattedDamage || atk.damageDice,
                  badgeColor: isSec ? 'cyan' : 'amber',
                  action: 'combat:roll-companion-attack',
                  dataset: { atkIdx: idx },
                  title: `${atk.name} ${atk.formattedAttack} (${atk.formattedDamage})`
                });
              }
            });
            return (window.UI && typeof window.UI.renderAttackRotationHtml === 'function')
              ? window.UI.renderAttackRotationHtml(expanded, { fullAction: 'combat:roll-companion-full-attack', fullIcon: '🐾' })
              : '';
          })()}
        </div>

        <!-- Tactical Actions & Special Abilities -->
        <div class="flex items-center gap-1.5 flex-wrap pt-0.5">
          ${stats.monsterFeats.some(f => /trip/i.test(f)) ? `
            <button type="button" data-action="combat:roll-companion-tactical" data-tactical="trip" class="ui-btn-xs h-6 px-2 text-[10px] font-bold text-sky-200 bg-sky-950/80 hover:bg-sky-900 border border-sky-600/50 rounded flex items-center gap-1 cursor-pointer transition">
              <span>💥</span>
              <span>Trip Check (+${stats.abilityMods.str})</span>
            </button>
          ` : ''}
          ${stats.type === 'familiar' ? `
            <button type="button" data-action="combat:roll-companion-tactical" data-tactical="touch_spell" class="ui-btn-xs h-6 px-2 text-[10px] font-bold text-purple-200 bg-purple-950/80 hover:bg-purple-900 border border-purple-600/50 rounded flex items-center gap-1 cursor-pointer transition">
              <span>⚡</span>
              <span>Deliver Touch Spell</span>
            </button>
          ` : ''}
          ${stats.specialAbilities.map(sa => `
            <span class="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-900 text-slate-300 border border-slate-700">${safeEscapeHtml(sa)}</span>
          `).join('')}
        </div>
      `;
    }

    function adjustCompanionHp(delta) {
      const activeComp = getActiveCombatCompanion();
      if (!character || !activeComp) return;
      const stats = getActiveCombatCompanionStats();
      const maxHp = stats ? stats.hp.max : 20;
      let dispatched = false;
      if (window.CharStore && typeof window.CharStore.dispatch === 'function') {
        if (!window.CharStore.getDoc()) window.CharStore._syncExternalCharacterRef(character);
        window.CharStore.dispatch({
          type: 'companion/adjustHp',
          payload: { compId: activeComp.id, delta, maxHp },
          meta: { label: `Companion HP (${delta >= 0 ? '+' : ''}${delta})`, cloudSync: false }
        });
        dispatched = true;
      } else {
        const cur = activeComp.currentHp !== undefined ? activeComp.currentHp : maxHp;
        activeComp.currentHp = Math.max(0, Math.min(maxHp, cur + delta));
      }
      const out = window.CharStore?.getLastOutcome?.();
      const next = out?.currentHp ?? activeComp.currentHp ?? maxHp;

      if (!dispatched) saveStateToStorage(false);
      if (!_isCalmCombatOwned()) {
        renderCockpitCompanionCard();
        if (typeof renderCoreFeatsAndSpecialAbilities === 'function') {
          renderCoreFeatsAndSpecialAbilities();
        }
        if (typeof renderCompanionGearView === 'function') {
          renderCompanionGearView();
        }
      } else if (window.Sheet && window.Sheet.bus && typeof window.Sheet.bus.emit === 'function') {
        window.Sheet.bus.emit(['hp', 'combat'], { source: 'combat:companionHp' });
      }

      showDiceTopToast({
        icon: delta >= 0 ? '💚' : '🩸',
        title: `${activeComp.name || 'Companion'} HP`,
        breakdown: `Current HP: ${next} / ${maxHp}`,
        total: (delta >= 0 ? '+' : '') + delta
      });
    }

    function rollCompanionSingleStrikeData(atk) {
      const d20 = Math.floor(Math.random() * 20) + 1;
      const isCrit = d20 === 20;
      const isFumble = d20 === 1;
      const totalAtk = d20 + atk.attackBonus;
      const dice3d = [{ type: 'd20', value: d20 }];
      let dmgRoll = 0;
      const diceMatch = String(atk.damageDice || '').match(/(\d+)d(\d+)/i);
      if (diceMatch) {
        const count = parseInt(diceMatch[1], 10);
        const sides = parseInt(diceMatch[2], 10);
        const supported = [4, 6, 8, 10, 12, 20].includes(sides);
        for (let i = 0; i < count; i++) {
          const r = Math.floor(Math.random() * sides) + 1;
          dmgRoll += r;
          if (supported && dice3d.length < 6) dice3d.push({ type: `d${sides}`, value: r });
        }
      } else {
        dmgRoll = 3;
      }
      const totalDmg = Math.max(1, dmgRoll + (Number(atk.damageBonus) || 0));
      return { atk, d20, isCrit, isFumble, totalAtk, dmgRoll, totalDmg, dice3d };
    }

    function rollCompanionAttack(attackIdx) {
      const activeComp = getActiveCombatCompanion();
      if (!character || !activeComp) return;
      const stats = getActiveCombatCompanionStats();
      if (!stats || !stats.attacks[attackIdx]) return;

      const res = rollCompanionSingleStrikeData(stats.attacks[attackIdx]);
      const { atk, d20, isCrit, isFumble, totalAtk, dmgRoll, totalDmg, dice3d } = res;

      const onComplete = () => {
        const card = document.getElementById('attack-results-card');
        if (card) {
          card.classList.remove('hidden');
          const iconEl = document.getElementById('result-card-icon');
          if (iconEl) iconEl.textContent = '🐾';
          const titleEl = document.getElementById('result-card-title');
          if (titleEl) titleEl.textContent = `${stats.customName} — ${atk.name} Attack`;
          const subEl = document.getElementById('result-card-subtitle');
          if (subEl) subEl.textContent = `${stats.baseName} Natural Attack • BAB +${stats.bab} • Str ${stats.abilityMods.str >= 0 ? '+' : ''}${stats.abilityMods.str}`;
          const grandLabel = document.getElementById('result-grand-total-label');
          if (grandLabel) grandLabel.textContent = 'Total Natural Attack Damage:';
          const grandTotalEl = document.getElementById('result-grand-total-damage');
          if (grandTotalEl) grandTotalEl.textContent = `${totalDmg} HP`;

          const summaryGrid = document.getElementById('result-summary-grid');
          if (summaryGrid) {
            summaryGrid.innerHTML = `
              <div class="p-3 rounded-lg border ${isCrit ? 'bg-rose-950/50 border-rose-500' : (isFumble ? 'bg-slate-900 border-rose-700/60' : 'bg-slate-900 border-amber-700/60')} space-y-1.5">
                <div class="flex justify-between items-center">
                  <span class="font-bold text-white text-xs">${UI.escapeHtml(atk.name)} Attack Roll</span>
                  ${isCrit ? '<span class="badge bg-amber-500 text-black font-black text-[10px]">NAT 20 / CRITICAL</span>' : (isFumble ? '<span class="badge bg-rose-600 text-white font-black text-[10px]">NAT 1 / FUMBLE</span>' : '')}
                </div>
                <div class="flex justify-between items-baseline font-mono border-t border-slate-800 pt-1">
                  <span class="text-xs text-slate-400">Total Attack: <strong class="text-amber-400 text-base font-black">${totalAtk >= 0 ? '+' : ''}${totalAtk}</strong></span>
                  <span class="text-xs text-slate-400">(d20: <strong class="text-white">${d20}</strong> + ${atk.attackBonus >= 0 ? '+' : ''}${atk.attackBonus})</span>
                </div>
                <div class="text-[10px] text-amber-300 font-mono">
                  Damage: <strong class="text-white text-sm">${totalDmg}</strong> (${UI.escapeHtml(atk.damageDice)} [${dmgRoll}] ${atk.damageBonus >= 0 ? '+ ' + atk.damageBonus : '- ' + Math.abs(atk.damageBonus)})
                </div>
              </div>
            `;
          }
        }

        showDiceTopToast({
          icon: '⚔️',
          title: `${stats.customName} ${atk.name}`,
          breakdown: `Atk: ${totalAtk} (d20: ${d20}) | Dmg: ${totalDmg}`,
          total: totalAtk
        });
      };

      if (window.Dice3D && typeof window.Dice3D.roll === 'function' && dice3d.length > 0) {
        window.Dice3D.roll(dice3d.slice(0, 10), onComplete);
      } else {
        onComplete();
      }
    }

    function rollCompanionFullAttack() {
      const activeComp = getActiveCombatCompanion();
      if (!character || !activeComp) return;
      const stats = getActiveCombatCompanionStats();
      if (!stats || !Array.isArray(stats.attacks) || stats.attacks.length === 0) return;

      const results = [];
      const dice3dAll = [];
      stats.attacks.forEach(atk => {
        const cnt = Math.max(1, Number(atk.count) || 1);
        for (let c = 0; c < cnt; c++) {
          const strikeObj = cnt > 1 ? { ...atk, name: `${atk.name} ${c + 1}` } : atk;
          const r = rollCompanionSingleStrikeData(strikeObj);
          results.push(r);
          r.dice3d.forEach(d => { if (dice3dAll.length < 10) dice3dAll.push(d); });
        }
      });

      const grandDmg = results.reduce((s, r) => s + r.totalDmg, 0);
      const onComplete = () => {
        const card = document.getElementById('attack-results-card');
        if (card) {
          card.classList.remove('hidden');
          const iconEl = document.getElementById('result-card-icon');
          if (iconEl) iconEl.textContent = '🐾';
          const titleEl = document.getElementById('result-card-title');
          if (titleEl) titleEl.textContent = `${stats.customName} — Full Attack (${results.length} Strikes)`;
          const subEl = document.getElementById('result-card-subtitle');
          if (subEl) subEl.textContent = `${stats.baseName} Full Natural Attack • BAB +${stats.bab} • Str ${stats.abilityMods.str >= 0 ? '+' : ''}${stats.abilityMods.str}`;
          const grandLabel = document.getElementById('result-grand-total-label');
          if (grandLabel) grandLabel.textContent = 'Total Full Attack Damage:';
          const grandTotalEl = document.getElementById('result-grand-total-damage');
          if (grandTotalEl) grandTotalEl.textContent = `${grandDmg} HP`;

          const summaryGrid = document.getElementById('result-summary-grid');
          if (summaryGrid) {
            summaryGrid.innerHTML = results.map(r => `
              <div class="p-3 rounded-lg border ${r.isCrit ? 'bg-rose-950/50 border-rose-500' : (r.isFumble ? 'bg-slate-900 border-rose-700/60' : 'bg-slate-900 border-amber-700/60')} space-y-1.5">
                <div class="flex justify-between items-center">
                  <span class="font-bold text-white text-xs">${UI.escapeHtml(r.atk.name)}</span>
                  ${r.isCrit ? '<span class="badge bg-amber-500 text-black font-black text-[10px]">NAT 20</span>' : (r.isFumble ? '<span class="badge bg-rose-600 text-white font-black text-[10px]">NAT 1</span>' : '')}
                </div>
                <div class="flex justify-between items-baseline font-mono border-t border-slate-800 pt-1">
                  <span class="text-xs text-slate-400">Atk: <strong class="text-amber-400 text-base font-black">${r.totalAtk >= 0 ? '+' : ''}${r.totalAtk}</strong></span>
                  <span class="text-[10px] text-slate-400">(d20: ${r.d20} + ${r.atk.attackBonus >= 0 ? '+' : ''}${r.atk.attackBonus})</span>
                </div>
                <div class="text-[10px] text-amber-300 font-mono">
                  Dmg: <strong class="text-white text-sm">${r.totalDmg}</strong> (${UI.escapeHtml(r.atk.damageDice)} [${r.dmgRoll}] ${r.atk.damageBonus >= 0 ? '+ ' + r.atk.damageBonus : '- ' + Math.abs(r.atk.damageBonus)})
                </div>
              </div>
            `).join('');
          }
        }

        showDiceTopToast({
          icon: '🐾',
          title: `${stats.customName} Full Attack`,
          breakdown: results.map(r => `${r.atk.name}: ${r.totalAtk} (${r.totalDmg} dmg)`).join(' • '),
          total: `${grandDmg} DMG`
        });
      };

      if (window.Dice3D && typeof window.Dice3D.roll === 'function' && dice3dAll.length > 0) {
        window.Dice3D.roll(dice3dAll, onComplete);
      } else {
        onComplete();
      }
    }

    function rollCompanionTactical(actionType) {
      const activeComp = getActiveCombatCompanion();
      if (!character || !activeComp) return;
      const stats = getActiveCombatCompanionStats();
      if (!stats) return;

      const d20 = Math.floor(Math.random() * 20) + 1;
      if (actionType === 'trip') {
        const bonus = stats.abilityMods.str;
        const total = d20 + bonus;
        showDiceTopToast({
          icon: '💥',
          title: `${stats.customName} Trip Check`,
          breakdown: `d20: ${d20} + Str mod ${bonus >= 0 ? '+' : ''}${bonus}`,
          total: total
        });
      } else if (actionType === 'touch_spell') {
        showDiceTopToast({
          icon: '⚡',
          title: `${stats.customName} Touch Delivery`,
          breakdown: `Familiar delivers master's touch spell via natural touch attack`,
          total: 'Delivered'
        });
      }
    }

    // ====================================================
    // ⏱️ SPRINT E6: TIMERS, MORNING ROUTINES, SPELL MATRIX & CONTINGENCIES
    // ====================================================
    function rollDiceFormulaSimple(formulaStr) {
      const raw = String(formulaStr || '').trim();
      if (!raw) return { total: 0, dice3d: [], rollDesc: '' };
      if (/^-?\d+$/.test(raw)) {
        const n = parseInt(raw, 10) || 0;
        return { total: n, dice3d: [], rollDesc: String(n) };
      }
      const m = raw.match(/(\d*)d(\d+)(?:\s*([+-])\s*(\d+))?/i);
      if (!m) {
        const n = Number(raw) || 0;
        return { total: n, dice3d: [], rollDesc: String(n) };
      }
      const count = Math.max(1, Math.min(30, parseInt(m[1] || '1', 10) || 1));
      const sides = Math.max(2, parseInt(m[2], 10) || 6);
      const sign = m[3] === '-' ? -1 : 1;
      const bonus = m[4] ? sign * (parseInt(m[4], 10) || 0) : 0;
      const rolls = [];
      const dice3d = [];
      const supported3d = [4, 6, 8, 10, 12, 20, 100].includes(sides);
      let sum = 0;
      for (let i = 0; i < count; i++) {
        const r = Math.floor(Math.random() * sides) + 1;
        rolls.push(r);
        sum += r;
        if (supported3d && dice3d.length < 10) dice3d.push({ type: `d${sides}`, value: r });
      }
      const total = Math.max(0, sum + bonus);
      const bonusStr = bonus > 0 ? `+${bonus}` : (bonus < 0 ? `${bonus}` : '');
      return { total, dice3d, rollDesc: `${count}d${sides}${bonusStr} [${rolls.join(',')}] = ${total}` };
    }

    function rollDiceFormulaWith3D(formulaStr, onDone) {
      const res = rollDiceFormulaSimple(formulaStr);
      if (window.Dice3D && typeof window.Dice3D.roll === 'function' && res.dice3d.length > 0) {
        window.Dice3D.roll(res.dice3d, () => onDone(res));
      } else {
        onDone(res);
      }
    }

    function buildE6QuickToolbarHtml() {
      return `
        <div class="pt-1.5 mt-1 border-t border-slate-800/80 flex flex-wrap items-center gap-1">
          <button type="button" data-action="e6:open-timer-modal" class="px-2 py-0.5 rounded bg-slate-800/90 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 text-[10px] font-bold transition cursor-pointer" title="Add Periodic, Delayed, or Sustained Spell Timer">+ ⏱️ Timer</button>
        </div>
      `;
    }

    function buildE6TimersAndRoutinesHtml(timers, routines) {
      const curRound = Number(character?.tactical?.round || character?.encounterRound) || 1;
      let html = '';

      if (timers.length > 0) {
        html += `<div class="text-[10px] font-black uppercase tracking-wider text-cyan-400 pt-1">⏱️ Active Timers</div>`;
        html += timers.map(t => {
          const kind = t.kind || 'periodic';
          const remRounds = (t.endRound !== null && t.endRound !== undefined) ? Math.max(0, Number(t.endRound) - curRound) : null;
          const kindBadge = kind === 'delayed'
            ? `<span class="px-1 rounded bg-rose-950 text-rose-300 border border-rose-700/60 text-[10px] font-mono">💥 ${remRounds !== null ? remRounds + ' rd' : 'Delayed'}</span>`
            : (kind === 'sustained'
              ? `<span class="px-1 rounded bg-sky-950 text-sky-300 border border-sky-700/60 text-[10px] font-mono">⚡ ${remRounds !== null ? remRounds + ' rd' : 'Active'}</span>`
              : `<span class="px-1 rounded bg-cyan-950 text-cyan-300 border border-cyan-700/60 text-[10px] font-mono">⏱️ /${t.intervalRounds || 1}rd${remRounds !== null ? ' · ' + remRounds + ' left' : ''}</span>`);
          const metaParts = [];
          if (t.formula) metaParts.push(`${t.hpEffect === 'heal' ? '+' : (t.hpEffect === 'damage' ? '-' : '')}${t.formula}${t.damageType ? ' ' + t.damageType : ''}`);
          if (t.dc) metaParts.push(`DC ${t.dc}${t.saveType ? ' ' + t.saveType : ''}`);
          if (t.note) metaParts.push(t.note);
          const triggerLabel = kind === 'delayed' ? '💥 Detonate' : '⚡ Trigger';
          return `
            <div class="bg-slate-900/90 border border-cyan-800/60 rounded-lg p-2 flex items-center justify-between gap-2 shadow-sm">
              <div class="min-w-0 flex-1">
                <div class="text-xs font-bold text-cyan-100 flex items-center gap-1.5 flex-wrap">
                  <span class="truncate">${UI.escapeHtml(t.name)}</span>
                  ${kindBadge}
                </div>
                ${metaParts.length > 0 ? `<div class="text-[10px] text-slate-400 truncate mt-0.5">${UI.escapeHtml(metaParts.join(' • '))}</div>` : ''}
              </div>
              <div class="flex items-center gap-1 shrink-0">
                <button type="button" data-action="e6:trigger-timer" data-timer-id="${UI.escapeAttr(t.id)}" class="py-1 px-2 bg-cyan-700 hover:bg-cyan-600 text-white font-bold text-[10px] rounded transition cursor-pointer">${triggerLabel}</button>
                <button type="button" data-action="e6:remove-timer" data-timer-id="${UI.escapeAttr(t.id)}" class="py-1 px-1.5 bg-slate-800 hover:bg-rose-800 text-slate-400 hover:text-white font-bold text-[10px] rounded transition cursor-pointer" title="Remove Timer">✕</button>
              </div>
            </div>
          `;
        }).join('');
      }

      if (routines.length > 0) {
        html += `
          <div class="flex items-center justify-between pt-1">
            <span class="text-[10px] font-black uppercase tracking-wider text-amber-400">☀️ Morning Routine (After Long Rest)</span>
            <button type="button" data-action="e6:run-morning-routine" class="px-2 py-0.5 rounded bg-amber-700 hover:bg-amber-600 text-white font-bold text-[10px] transition cursor-pointer" title="Cast all enabled Morning Routine buffs now">☀️ Run Now</button>
          </div>
        `;
        html += routines.map(r => {
          const enabled = r.enabled !== false;
          const tags = [];
          tags.push(r.discipline === 'noslot' ? 'No Slot' : `Lvl ${r.effectiveSlotLevel ?? r.slotLevel ?? 1} ${r.discipline || 'spontaneous'}`);
          if (Array.isArray(r.metamagic) && r.metamagic.length > 0) tags.push(r.metamagic.join(', '));
          if (r.targetWeapon) tags.push(`⚔️ ${r.targetWeapon}`);
          if (r.chosenEnergy) tags.push(`🛡️ ${r.chosenEnergy}`);
          return `
            <div class="bg-slate-900/80 border ${enabled ? 'border-amber-800/50' : 'border-slate-800 opacity-60'} rounded-lg px-2 py-1.5 flex items-center justify-between gap-2">
              <div class="min-w-0 flex-1">
                <div class="text-xs font-bold text-amber-100 truncate">${UI.escapeHtml(r.spellName || r.name)}</div>
                <div class="text-[10px] text-slate-400 truncate">${UI.escapeHtml(tags.join(' • '))}${r.autoCastOnLongRest !== false ? ' • Auto on Long Rest' : ''}</div>
              </div>
              <div class="flex items-center gap-1 shrink-0">
                <button type="button" data-action="e6:toggle-routine" data-routine-id="${UI.escapeAttr(r.id)}" class="py-0.5 px-2 rounded text-[10px] font-bold border transition cursor-pointer ${enabled ? 'bg-emerald-950 text-emerald-300 border-emerald-700/60' : 'bg-slate-800 text-slate-400 border-slate-700'}">${enabled ? 'ON' : 'OFF'}</button>
                <button type="button" data-action="e6:remove-routine" data-routine-id="${UI.escapeAttr(r.id)}" class="py-0.5 px-1.5 bg-slate-800 hover:bg-rose-800 text-slate-400 hover:text-white font-bold text-[10px] rounded transition cursor-pointer" title="Remove Routine">✕</button>
              </div>
            </div>
          `;
        }).join('');
      }
      return html;
    }

    function buildE6SpellMatrixHtml(mat) {
      const durText = (typeof RuleEngine !== 'undefined' && RuleEngine.rulesets?.dnd35?.formatRoundsDuration)
        ? RuleEngine.rulesets.dnd35.formatRoundsDuration(mat.remainingRounds)
        : `${mat.remainingRounds || 0} rounds`;
      const activeStored = (Array.isArray(mat.storedSpells) ? mat.storedSpells : []).filter(s => s && !s.released);
      const seqIds = Array.isArray(mat.sequenceIds) ? mat.sequenceIds : [];
      const hasSeq = mat.allowSequence && seqIds.length === 2 && seqIds.every(id => activeStored.some(s => s.id === id));

      let html = `
        <div class="flex items-center justify-between pt-1">
          <span class="text-[10px] font-black uppercase tracking-wider text-indigo-400">🔷 ${UI.escapeHtml(mat.name || 'Spell Matrix')} (${activeStored.length}/${mat.maxStored})</span>
          <div class="flex items-center gap-1">
            ${mat.lockedDamage > 0 ? `<span class="px-1.5 py-0.5 rounded bg-rose-950 text-rose-300 border border-rose-700/60 text-[10px] font-mono" title="Unhealable backlash damage while matrix persists">🔒 -${mat.lockedDamage} Max HP</span>` : ''}
            <span class="px-1.5 py-0.5 rounded bg-indigo-950 text-indigo-300 border border-indigo-700/60 text-[10px] font-mono">${UI.escapeHtml(durText)}</span>
            ${activeStored.length < mat.maxStored ? `<button type="button" data-action="e6:open-load-matrix-modal" class="px-2 py-0.5 rounded bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-[10px] transition cursor-pointer">+ Load</button>` : ''}
            <button type="button" data-action="e6:dismiss-matrix" class="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-rose-800 text-slate-300 hover:text-white font-bold text-[10px] transition cursor-pointer" title="Dismiss Matrix & unlock HP">🛑</button>
          </div>
        </div>
      `;

      if (activeStored.length === 0) {
        html += `<div class="bg-slate-900/70 border border-indigo-900/40 rounded-lg p-2 text-[10px] text-slate-400 italic">Matrix open — load up to ${mat.maxStored} Quicken-eligible spell(s) of ≤3rd level.</div>`;
      } else {
        html += activeStored.map(sp => {
          const inSeq = seqIds.includes(sp.id);
          return `
            <div class="bg-slate-900/90 border ${inSeq ? 'border-indigo-500/80' : 'border-indigo-900/50'} rounded-lg p-2 flex items-center justify-between gap-2">
              <div class="min-w-0 flex-1">
                <div class="text-xs font-bold text-indigo-200 flex items-center gap-1.5 truncate">
                  ${mat.allowSequence ? `<button type="button" data-action="e6:toggle-matrix-seq" data-entry-id="${UI.escapeAttr(sp.id)}" class="px-1 rounded text-[10px] border cursor-pointer ${inSeq ? 'bg-indigo-600 text-white border-indigo-400' : 'bg-slate-800 text-slate-400 border-slate-700'}" title="Link into 2-spell Swift Sequence">🔗</button>` : ''}
                  <span class="truncate">${UI.escapeHtml(sp.spellName)}</span>
                  <span class="text-[10px] font-mono text-indigo-300">Lvl ${sp.level} · CL ${sp.casterLevel}${sp.dc ? ' · DC ' + sp.dc : ''}</span>
                </div>
              </div>
              <button type="button" data-action="e6:release-matrix-spell" data-entry-id="${UI.escapeAttr(sp.id)}" class="shrink-0 py-1 px-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-[10px] rounded transition cursor-pointer">⚡ Release (Swift)</button>
            </div>
          `;
        }).join('');
      }

      if (hasSeq) {
        html += `
          <div class="flex items-center justify-end gap-1.5 pt-0.5">
            <button type="button" data-action="e6:release-matrix-seq" class="py-1 px-2.5 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white font-extrabold text-[10px] rounded shadow transition cursor-pointer">⚡ Release 2-Spell Sequence (Swift)</button>
          </div>
        `;
      }

      if (mat.allowAutoTrigger && activeStored.length > 0) {
        html += `
          <div class="bg-indigo-950/40 border border-indigo-700/60 rounded-lg px-2 py-1 flex items-center justify-between gap-2 text-[10px]">
            <span class="text-indigo-200 truncate">🎯 Auto-Trigger: <strong>${UI.escapeHtml(mat.autoTriggerText || 'Not set')}</strong></span>
            <div class="flex items-center gap-1 shrink-0">
              <button type="button" data-action="e6:edit-matrix-trigger" class="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold cursor-pointer">Edit</button>
              ${mat.autoTriggerText ? `<button type="button" data-action="e6:fire-matrix-trigger" class="px-1.5 py-0.5 rounded bg-purple-700 hover:bg-purple-600 text-white font-bold cursor-pointer">⚡ Fire</button>` : ''}
            </div>
          </div>
        `;
      }
      return html;
    }

    function buildE6ContingenciesHtml(contingencies) {
      const classHd = Array.isArray(character?.levelProgression)
        ? character.levelProgression.filter(r => r && r.active !== false).length
        : (Number(character?.level) || 1);
      const totalHd = Math.max(1, classHd + Math.max(0, Math.floor(Number(character?.racialHitDice || character?.racialHd || 0))));
      const craftedCount = contingencies.filter(c => c.kind === 'crafted').length;

      let html = `<div class="text-[10px] font-black uppercase tracking-wider text-purple-400 pt-1">🔮 Contingencies${craftedCount > 0 ? ` (Crafted ${craftedCount}/${totalHd} HD)` : ''}</div>`;
      html += contingencies.map(c => {
        const badge = c.kind === 'crafted'
          ? `<span class="px-1 rounded bg-amber-950 text-amber-300 border border-amber-700/60 text-[10px] font-mono">Crafted</span>`
          : (c.kind === 'psionic'
            ? `<span class="px-1 rounded bg-cyan-950 text-cyan-300 border border-cyan-700/60 text-[10px] font-mono">Psionic · ${c.daysRemaining || 1}d</span>`
            : `<span class="px-1 rounded bg-purple-950 text-purple-300 border border-purple-700/60 text-[10px] font-mono">Spell · ${c.daysRemaining || 1}d</span>`);
        return `
          <div class="bg-slate-900/90 border border-purple-900/50 rounded-lg p-2 flex items-center justify-between gap-2 shadow-sm">
            <div class="min-w-0 flex-1">
              <div class="text-xs font-bold text-purple-100 flex items-center gap-1.5 flex-wrap">
                <span class="truncate">${UI.escapeHtml(c.spellName)}</span>
                ${badge}
                <span class="text-[10px] font-mono text-slate-400">CL ${c.casterLevel || 1}${c.dc ? ' · DC ' + c.dc : ''}</span>
              </div>
              <div class="text-[10px] text-slate-300 italic truncate mt-0.5">If: "${UI.escapeHtml(c.triggerText)}"</div>
            </div>
            <div class="flex items-center gap-1 shrink-0">
              <button type="button" data-action="e6:trigger-contingency" data-ctg-id="${UI.escapeAttr(c.id)}" class="py-1 px-2 bg-purple-700 hover:bg-purple-600 text-white font-bold text-[10px] rounded transition cursor-pointer" title="Trigger Contingency (No Action Required)">⚡ Trigger</button>
              <button type="button" data-action="e6:remove-contingency" data-ctg-id="${UI.escapeAttr(c.id)}" class="py-1 px-1.5 bg-slate-800 hover:bg-rose-800 text-slate-400 hover:text-white font-bold text-[10px] rounded transition cursor-pointer" title="Dismiss Contingency">✕</button>
            </div>
          </div>
        `;
      }).join('');
      return html;
    }

    function executeMatrixOrContingencySpellEffect(entry, sourceLabel) {
      if (!entry || !character) return;
      const effCl = Math.max(1, Number(entry.casterLevel || character.level) || 1);
      const dbSpell = (typeof RuleEngine !== 'undefined' && RuleEngine.getMasterDbEntry)
        ? (RuleEngine.getMasterDbEntry({ id: entry.spellId, name: entry.spellName }, 'Spell')
          || RuleEngine.getMasterDbEntry({ id: entry.spellId, name: entry.spellName }, 'Power'))
        : null;
      const spellStub = Object.assign({}, dbSpell || {}, {
        id: entry.spellId || (dbSpell && dbSpell.id) || `e6_${Date.now()}`,
        name: entry.spellName,
        level: entry.level ?? entry.spellLevel ?? (dbSpell && dbSpell.level) ?? 1,
        casterLevel: effCl,
        metamagic: Array.isArray(entry.metamagic) ? entry.metamagic : [],
        ...(entry.chosenEnergy ? { chosenEnergy: entry.chosenEnergy, choice: entry.chosenEnergy } : {})
      });
      if (typeof RuleEngine !== 'undefined' && typeof RuleEngine.resolveSpellBuffSpec === 'function') {
        const spec = RuleEngine.resolveSpellBuffSpec(spellStub, character, effCl);
        if (spec && spec.isBuffSpell) {
          if (entry.chosenEnergy || entry.targetWeapon) {
            if (typeof window.applySpellBuffToCharacter === 'function') {
              window.applySpellBuffToCharacter(spellStub, effCl, {
                chosenEnergy: entry.chosenEnergy || undefined,
                targetWeapon: entry.targetWeapon || undefined,
                slotLabel: sourceLabel,
                icon: '⚡'
              });
              return;
            }
          } else if (typeof window.handleBuffSpellCast === 'function') {
            if (window.handleBuffSpellCast(spellStub, effCl, sourceLabel, '⚡')) return;
          }
        }
      }
      showDiceTopToast({
        icon: '⚡',
        title: `${UI.escapeHtml(entry.spellName)} Released!`,
        breakdown: `${UI.escapeHtml(sourceLabel)} • CL ${effCl}${entry.dc ? ` • Save DC ${entry.dc}` : ''} (No additional slot spent)`,
        total: 'Cast'
      });
    }

    function getCharacterSpellOptionsForE6() {
      const seen = new Set();
      const out = [];
      const addFrom = (arr, disc) => {
        if (!Array.isArray(arr)) return;
        arr.forEach(sp => {
          if (!sp || !sp.name) return;
          const key = `${disc}:${(sp.id || sp.name).toLowerCase()}`;
          if (seen.has(key)) return;
          seen.add(key);
          out.push({
            id: sp.id || null,
            name: sp.name,
            level: Number(sp.level) || 0,
            effectiveSlotLevel: Number(sp.effectiveSlotLevel ?? sp.slotLevel ?? sp.level) || 0,
            discipline: disc,
            castingTime: sp.castingTime || sp.delivery?.castingTime || '1 standard action',
            metamagic: Array.isArray(sp.metamagic) ? sp.metamagic : []
          });
        });
      };
      addFrom(character?.spellcasting?.preparedSpells, 'prepared');
      addFrom(character?.spellcasting?.divineSpells, 'divine');
      addFrom(character?.spellcasting?.spellsKnown, 'spontaneous');
      addFrom(character?.spellcasting?.knownSpells, 'spontaneous');
      addFrom(character?.spellcasting?.spellbook, 'prepared');
      return out.sort((a, b) => (a.level - b.level) || a.name.localeCompare(b.name));
    }

    function openE6SimpleModal(modalId, titleHtml, bodyHtml, onSubmit, onCancel, styleOpts = {}) {
      const prev = document.getElementById(modalId);
      if (prev) prev.remove();
      const toneMap = {
        amber:  { border: 'border-amber-500/70',  sub: 'text-amber-300',  btn: 'bg-amber-600 hover:bg-amber-500 text-white border border-amber-400/60' },
        indigo: { border: 'border-indigo-500/70', sub: 'text-indigo-300', btn: 'bg-indigo-600 hover:bg-indigo-500 text-white border border-indigo-400/60' },
        purple: { border: 'border-purple-500/70', sub: 'text-purple-300', btn: 'bg-purple-600 hover:bg-purple-500 text-white border border-purple-400/60' },
        cyan:   { border: 'border-cyan-500/70',   sub: 'text-cyan-300',   btn: 'bg-cyan-600 hover:bg-cyan-500 text-white border border-cyan-400/60' },
        emerald:{ border: 'border-emerald-500/70',sub: 'text-emerald-300',btn: 'bg-emerald-600 hover:bg-emerald-500 text-white border border-emerald-400/60' }
      };
      const t = toneMap[styleOpts.tone] || toneMap.indigo;
      const iconHtml = styleOpts.icon ? `<span class="text-lg shrink-0">${styleOpts.icon}</span>` : '';
      const subHtml = styleOpts.subtitle ? `<p class="calm-modal-sub text-[10px] ${t.sub} font-mono truncate">${UI.escapeHtml(styleOpts.subtitle)}</p>` : '';
      const submitLabel = UI.escapeHtml(styleOpts.submitLabel || 'Save');

      const overlay = document.createElement('div');
      overlay.id = modalId;
      overlay.setAttribute('role', 'dialog');
      overlay.setAttribute('aria-modal', 'true');
      overlay.setAttribute('data-calm-modal', '1');
      overlay.className = 'fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto';
      overlay.style.zIndex = '9995';
      overlay.style.background = 'rgba(2, 6, 23, 0.85)';
      overlay.style.backdropFilter = 'blur(6px)';
      overlay.innerHTML = `
        <div class="calm-modal-card bg-dndCard border ${t.border} rounded-2xl shadow-2xl w-full overflow-hidden my-auto flex flex-col" style="max-width: 30rem; max-height: 90vh;">
          <div class="calm-modal-head px-4 py-3 bg-slate-950 border-b border-slate-800 flex items-center justify-between gap-2 shrink-0">
            <div class="flex items-center gap-2.5 min-w-0">
              ${iconHtml}
              <div class="min-w-0">
                <h3 class="calm-modal-title text-sm font-extrabold text-white truncate">${titleHtml}</h3>
                ${subHtml}
              </div>
            </div>
            <button type="button" data-e6-close="1" class="calm-modal-close text-slate-400 hover:text-white bg-slate-800 hover:bg-slate-700 px-2 py-1 rounded-lg text-xs font-bold transition cursor-pointer shrink-0" aria-label="Close">✕</button>
          </div>
          <form id="${UI.escapeAttr(modalId)}-form" class="flex flex-col flex-1 overflow-y-auto">
            <div class="calm-modal-body p-4 space-y-3 text-xs text-slate-200">
              ${bodyHtml}
            </div>
            <div class="calm-modal-foot px-4 py-3 bg-slate-950 border-t border-slate-800 flex items-center justify-end gap-2 shrink-0">
              <button type="button" data-e6-close="1" class="calm-modal-btn-secondary ui-btn-sm bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700">Cancel</button>
              <button type="submit" class="calm-modal-btn-primary ui-btn-sm ${t.btn} shadow">${submitLabel}</button>
            </div>
          </form>
        </div>
      `;
      let submitted = false;
      const onEsc = (e) => {
        if (e.key === 'Escape') close(true);
      };
      const close = (cancelled = false) => {
        overlay.remove();
        document.removeEventListener('keydown', onEsc);
        if (cancelled && !submitted && typeof onCancel === 'function') {
          onCancel();
        }
      };
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay || e.target.closest('[data-e6-close]')) close(true);
      });
      document.addEventListener('keydown', onEsc);
      document.body.appendChild(overlay);
      const form = document.getElementById(`${modalId}-form`);
      if (form) {
        form.addEventListener('submit', (e) => {
          e.preventDefault();
          submitted = true;
          const keepOpen = onSubmit(new FormData(form), () => close(false));
          if (keepOpen !== true) close(false);
        });
      }
    }

    function openAddCombatTimerModal() {
      const body = `
        <div>
          <label class="block text-[11px] font-bold text-slate-300 mb-1">Timer Name</label>
          <input name="name" required placeholder="e.g. Acid Arrow, Delayed Blast Fireball, Call Lightning" class="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 text-white" />
        </div>
        <div class="grid grid-cols-2 gap-2">
          <div>
            <label class="block text-[11px] font-bold text-slate-300 mb-1">Timer Kind</label>
            <select name="kind" class="w-full px-2 py-1.5 rounded bg-slate-950 border border-slate-700 text-white">
              <option value="periodic">Periodic (Every N Rounds)</option>
              <option value="delayed">Delayed Detonation (N Rounds)</option>
              <option value="sustained">Sustained / Concentration</option>
            </select>
          </div>
          <div>
            <label class="block text-[11px] font-bold text-slate-300 mb-1">HP Effect (Optional)</label>
            <select name="hpEffect" class="w-full px-2 py-1.5 rounded bg-slate-950 border border-slate-700 text-white">
              <option value="">Reminder / Manual Roll</option>
              <option value="damage">Self Damage (DoT / Bleed)</option>
              <option value="heal">Self Heal (Fast Healing / Vigor)</option>
            </select>
          </div>
        </div>
        <div class="grid grid-cols-3 gap-2">
          <div>
            <label class="block text-[11px] font-bold text-slate-300 mb-1">Duration (Rds)</label>
            <input name="durationRounds" type="number" min="1" value="5" class="w-full px-2 py-1.5 rounded bg-slate-950 border border-slate-700 text-white" />
          </div>
          <div>
            <label class="block text-[11px] font-bold text-slate-300 mb-1">Every N Rds</label>
            <input name="intervalRounds" type="number" min="1" value="1" class="w-full px-2 py-1.5 rounded bg-slate-950 border border-slate-700 text-white" />
          </div>
          <div>
            <label class="block text-[11px] font-bold text-slate-300 mb-1">Formula / Dice</label>
            <input name="formula" placeholder="2d4 or 5" class="w-full px-2 py-1.5 rounded bg-slate-950 border border-slate-700 text-white" />
          </div>
        </div>
        <div class="grid grid-cols-2 gap-2">
          <div>
            <label class="block text-[11px] font-bold text-slate-300 mb-1">Save DC (Optional)</label>
            <input name="dc" type="number" min="1" placeholder="e.g. 21" class="w-full px-2 py-1.5 rounded bg-slate-950 border border-slate-700 text-white" />
          </div>
          <div>
            <label class="block text-[11px] font-bold text-slate-300 mb-1">Damage Type / Note</label>
            <input name="damageType" placeholder="Acid, Fire, Reflex half..." class="w-full px-2 py-1.5 rounded bg-slate-950 border border-slate-700 text-white" />
          </div>
        </div>
      `;
      openE6SimpleModal('modal-e6-timer', '⏱️ Add Combat Timer', body, (fd) => {
        CharStore.dispatch({
          type: 'combat/addTimer',
          payload: {
            name: String(fd.get('name') || '').trim(),
            kind: String(fd.get('kind') || 'periodic'),
            hpEffect: String(fd.get('hpEffect') || '') || null,
            durationRounds: Number(fd.get('durationRounds')) || null,
            intervalRounds: Number(fd.get('intervalRounds')) || 1,
            formula: String(fd.get('formula') || '').trim(),
            dc: fd.get('dc') ? Number(fd.get('dc')) : null,
            damageType: String(fd.get('damageType') || '').trim()
          },
          meta: { label: 'Add Combat Timer' }
        });
        renderAll({ skipRecompute: true });
      }, null, { tone: 'cyan', icon: '⏱️', subtitle: 'Periodic, Delayed & Sustained Round Tracking', submitLabel: 'Add Timer' });
    }

    function openAddMorningRoutineModal(preset = {}) {
      const charSpells = getCharacterSpellOptionsForE6();
      const weapons = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getBuffableWeapons === 'function')
        ? RuleEngine.getBuffableWeapons(character)
        : (Array.isArray(character?.weapons) ? character.weapons.filter(w => w && w.name) : []);
      const ownedMeta = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getOwnedMetamagicFeats === 'function')
        ? RuleEngine.getOwnedMetamagicFeats(character)
        : [];
      const weaponOptions = weapons.map(w => `<option value="${UI.escapeAttr(w.name)}">${UI.escapeHtml(w.name)}</option>`).join('');

      const inspectSpellMeta = (spellName) => {
        const clean = String(spellName || '').trim();
        const db = clean && typeof RuleEngine !== 'undefined' && RuleEngine.getMasterDbEntry
          ? (RuleEngine.getMasterDbEntry({ name: clean }, 'Spell') || RuleEngine.getMasterDbEntry({ name: clean }, 'Power'))
          : null;
        const spec = db && typeof RuleEngine !== 'undefined' && RuleEngine.resolveSpellBuffSpec
          ? RuleEngine.resolveSpellBuffSpec(db, character, Math.max(1, Number(character?.level) || 1))
          : null;
        const effects = Array.isArray(db?.effects) ? db.effects : [];
        const choices = Array.isArray(db?.choices) ? db.choices : [];
        const needsWeapon = Boolean(
          (spec && spec.targetScope === 'weapon') ||
          effects.some(ef => ef && (
            String(ef.recipient || '').toLowerCase() === 'weapon' ||
            String(ef.swapScope || '').toLowerCase() === 'weapon' ||
            /\bweapon\b/i.test(String(ef.target || '')) ||
            (Array.isArray(ef.targets) && ef.targets.some(t => /\bweapon\b/i.test(String(t))))
          ))
        );
        const needsEnergy = Boolean(
          (spec && spec.needsEnergyChoice) ||
          effects.some(ef => ef && (ef.element === '@Choice' || ef.dmgType === '@Choice' || ef.energy === '@Choice')) ||
          choices.some(c => c && /energy|element/i.test(String(c.id || c.name || c.prompt || '')))
        );
        return { db, spec, needsWeapon, needsEnergy };
      };

      const preName = String(preset.spellName || '').trim();
      const defaultDisc = charSpells.length > 0
        ? charSpells[0].discipline
        : ((character?.spellcasting?.preparedSpells?.length || character?.spellcasting?.spellbook?.length)
          ? 'prepared'
          : (character?.spellcasting?.divineSpells?.length ? 'divine' : 'spontaneous'));
      const matchedPre = preName ? charSpells.find(s => s.name.toLowerCase() === preName.toLowerCase()) : null;
      const initialSelectVal = matchedPre
        ? matchedPre.name
        : (preName ? '__custom__' : (charSpells.length > 0 ? charSpells[0].name : '__custom__'));
      const initialSpellName = initialSelectVal === '__custom__' ? preName : initialSelectVal;
      const initialCharHit = initialSelectVal === '__custom__' ? null : charSpells.find(s => s.name === initialSelectVal);
      const preDisc = String(preset.discipline || initialCharHit?.discipline || defaultDisc || 'spontaneous');
      const preLvl = (preset.slotLevel !== undefined && preset.slotLevel !== null && preset.slotLevel !== '')
        ? String(preset.slotLevel)
        : (initialCharHit ? String(initialCharHit.level) : '');

      const discLabel = d => (d === 'prepared' ? 'Prepared' : (d === 'divine' ? 'Divine' : 'Spontaneous'));
      const spellSelectOptions = charSpells.map(s => {
        const isSel = initialSelectVal === s.name;
        const selAttr = isSel ? ' selected' : '';
        return `<option value="${UI.escapeAttr(s.name)}" data-disc="${UI.escapeAttr(s.discipline)}" data-level="${UI.escapeAttr(s.level)}"${selAttr}>${UI.escapeHtml(s.name)} (Lv ${UI.escapeHtml(s.level)} · ${UI.escapeHtml(discLabel(s.discipline))})</option>`;
      }).join('');
      const initialCaps = initialSelectVal === '__custom__'
        ? { needsWeapon: weapons.length > 0, needsEnergy: true }
        : inspectSpellMeta(initialSpellName);

      const mmHiddenInit = preDisc === 'noSlot' || initialSelectVal === '__custom__';
      const metamagicSectionHtml = ownedMeta.length > 0 ? `
        <div id="e6-routine-mm-wrap" class="${mmHiddenInit ? 'hidden ' : ''}space-y-1.5 pt-1">
          <label class="block text-[10px] font-black uppercase tracking-wider text-slate-400">Metamagic</label>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            ${ownedMeta.map(f => {
              const adj = f.variableSlot ? 'Var Slot' : `+${f.slotAdj} Slot`;
              return `
                <label class="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-slate-950/80 border border-slate-800 hover:border-amber-500 cursor-pointer transition">
                  <span class="flex items-center gap-2 min-w-0">
                    <input type="checkbox" name="mmFeat" value="${UI.escapeAttr(f.featId)}" class="rounded" style="accent-color: #f59e0b;" />
                    <span class="text-[11px] font-semibold text-slate-200 truncate">${UI.escapeHtml(f.name)}</span>
                  </span>
                  <span class="text-[10px] font-mono text-slate-400 shrink-0">(${UI.escapeHtml(adj)})</span>
                </label>
              `;
            }).join('')}
          </div>
        </div>
      ` : '';

      const body = `
        <div>
          <label class="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1">Spell / Daily Buff</label>
          <select name="spellPick" id="e6-routine-spell-pick" class="ui-input-md w-full px-2.5 bg-slate-950 border border-slate-700 text-slate-100 focus:outline-none focus:border-amber-500">
            ${spellSelectOptions}
            <option value="__custom__"${initialSelectVal === '__custom__' ? ' selected' : ''}>Other / Item / Wand Buff...</option>
          </select>
          ${charSpells.length === 0 ? '<p class="text-[11px] text-slate-400 mt-1">No spells found on sheet yet — add spells in Prep first or enter an item/wand buff below.</p>' : ''}
          <div id="e6-routine-custom-wrap" class="${initialSelectVal === '__custom__' ? 'mt-2' : 'hidden mt-2'}">
            <input name="customSpellName" id="e6-routine-custom-name" value="${UI.escapeAttr(initialSelectVal === '__custom__' ? preName : '')}" placeholder="Enter item or wand buff name..." class="ui-input-md w-full px-2.5 bg-slate-950 border border-slate-700 text-slate-100 focus:outline-none focus:border-amber-500" />
          </div>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1">Slot Discipline</label>
            <select name="discipline" id="e6-routine-disc" class="ui-input-md w-full px-2.5 bg-slate-950 border border-slate-700 text-slate-100 focus:outline-none focus:border-amber-500">
              <option value="prepared"${preDisc === 'prepared' ? ' selected' : ''}>Prepared Slot</option>
              <option value="spontaneous"${preDisc === 'spontaneous' ? ' selected' : ''}>Spontaneous Slot</option>
              <option value="divine"${preDisc === 'divine' ? ' selected' : ''}>Divine Slot</option>
              <option value="noSlot"${preDisc === 'noSlot' ? ' selected' : ''}>No Slot (Wand / Item / Free)</option>
            </select>
          </div>
          <div>
            <label class="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1">Slot Level (Auto if blank)</label>
            <input name="slotLevel" id="e6-routine-slot-lvl" type="number" min="0" max="9" value="${UI.escapeAttr(preLvl)}" placeholder="Auto" class="ui-input-md w-full px-2.5 bg-slate-950 border border-slate-700 text-slate-100 font-mono focus:outline-none focus:border-amber-500" />
          </div>
        </div>
        <div id="e6-routine-opt-row" class="${(initialCaps.needsWeapon || initialCaps.needsEnergy) ? 'grid grid-cols-1 sm:grid-cols-2 gap-3' : 'hidden grid grid-cols-1 sm:grid-cols-2 gap-3'}">
          <div id="e6-routine-weapon-wrap" class="${initialCaps.needsWeapon ? '' : 'hidden'}">
            <label class="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1">Target Weapon (Optional)</label>
            <select name="targetWeapon" class="ui-input-md w-full px-2.5 bg-slate-950 border border-slate-700 text-slate-100 focus:outline-none focus:border-amber-500">
              <option value="">None / Self</option>
              ${weaponOptions}
            </select>
          </div>
          <div id="e6-routine-energy-wrap" class="${initialCaps.needsEnergy ? '' : 'hidden'}">
            <label class="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1">Energy Choice (Optional)</label>
            <select name="chosenEnergy" class="ui-input-md w-full px-2.5 bg-slate-950 border border-slate-700 text-slate-100 focus:outline-none focus:border-amber-500">
              <option value="">None</option>
              <option value="Fire">Fire</option>
              <option value="Cold">Cold</option>
              <option value="Acid">Acid</option>
              <option value="Electricity">Electricity</option>
              <option value="Sonic">Sonic</option>
            </select>
          </div>
        </div>
        ${metamagicSectionHtml}
        <label class="flex items-center gap-2 px-2.5 py-2 rounded-lg bg-slate-950/80 border border-slate-800 hover:border-amber-500 cursor-pointer transition">
          <input type="checkbox" name="autoCast" value="1" checked class="rounded" style="accent-color: #f59e0b;" />
          <span class="text-[11px] font-semibold text-slate-200">Auto-Cast after Long Rest</span>
        </label>
      `;
      openE6SimpleModal('modal-e6-routine', 'Add Morning Buff Routine', body, (fd) => {
        const picked = String(fd.get('spellPick') || '').trim();
        const spellName = (picked === '__custom__' || !picked)
          ? String(fd.get('customSpellName') || '').trim()
          : picked;
        if (!spellName) {
          showToast('Please select a spell or enter a custom buff name.', 'amber');
          return true;
        }
        const dbHit = (typeof RuleEngine !== 'undefined' && RuleEngine.getMasterDbEntry)
          ? RuleEngine.getMasterDbEntry({ name: spellName }, 'Spell')
          : null;
        const charHit = charSpells.find(s => s.name.toLowerCase() === spellName.toLowerCase()) || null;
        const chosenDisc = String(fd.get('discipline') || 'spontaneous');
        const mmFeatIds = (chosenDisc === 'noSlot' || picked === '__custom__')
          ? []
          : fd.getAll('mmFeat').map(x => String(x || '').trim()).filter(Boolean);
        const metamagic = mmFeatIds.map(featId => ({ featId }));
        const derivedLvl = charHit ? Number(charHit.level) : (dbHit && Number.isFinite(Number(dbHit.level)) ? Number(dbHit.level) : null);
        const rawSlotLvl = String(fd.get('slotLevel') || '').trim();
        const typedLvl = rawSlotLvl !== '' ? Math.max(0, Number(rawSlotLvl) || 0) : null;
        const baseLvl = (derivedLvl !== null)
          ? (typedLvl !== null ? Math.max(derivedLvl, typedLvl) : derivedLvl)
          : (typedLvl !== null ? typedLvl : 1);
        let effectiveSlotLevel = baseLvl;
        if (metamagic.length > 0 && typeof RuleEngine !== 'undefined' && typeof RuleEngine.resolveMetamagic === 'function') {
          const mmRes = RuleEngine.resolveMetamagic(
            { level: baseLvl, name: spellName, id: (charHit && charHit.id) || (dbHit && dbHit.id) || '' },
            character,
            { metamagicOverride: metamagic }
          );
          if (mmRes && Number.isFinite(Number(mmRes.effectiveSlotLevel))) {
            effectiveSlotLevel = Number(mmRes.effectiveSlotLevel);
          }
        }
        const wepWrap = document.getElementById('e6-routine-weapon-wrap');
        const enWrap = document.getElementById('e6-routine-energy-wrap');
        const targetWeapon = (wepWrap && !wepWrap.classList.contains('hidden')) ? (String(fd.get('targetWeapon') || '') || null) : null;
        const chosenEnergy = (enWrap && !enWrap.classList.contains('hidden')) ? (String(fd.get('chosenEnergy') || '') || null) : null;

        CharStore.dispatch({
          type: 'spells/addRoutine',
          payload: {
            spellId: (charHit && charHit.id) || (dbHit && dbHit.id) || null,
            spellName: (dbHit && dbHit.name) || spellName,
            discipline: String(fd.get('discipline') || 'spontaneous'),
            slotLevel: baseLvl,
            effectiveSlotLevel,
            metamagic,
            targetWeapon,
            chosenEnergy,
            consumeSlot: String(fd.get('discipline')) !== 'noSlot',
            autoCastOnLongRest: fd.get('autoCast') === '1',
            enabled: true
          },
          meta: { label: `Add Morning Routine: ${spellName}` }
        });
        renderAll({ skipRecompute: true });
      }, null, { tone: 'amber', icon: '☀️', subtitle: 'Auto-Cast Daily Buffs After Long Rest', submitLabel: 'Save Routine' });

      const modalEl = document.getElementById('modal-e6-routine');
      const pickEl = modalEl ? modalEl.querySelector('#e6-routine-spell-pick') : null;
      const discSelectEl = modalEl ? modalEl.querySelector('#e6-routine-disc') : null;
      const syncMmVisibility = () => {
        const mmWrap = modalEl ? modalEl.querySelector('#e6-routine-mm-wrap') : null;
        if (!mmWrap) return;
        const isNoSlot = (discSelectEl && discSelectEl.value === 'noSlot') || (pickEl && pickEl.value === '__custom__');
        mmWrap.classList.toggle('hidden', Boolean(isNoSlot));
      };
      if (discSelectEl) {
        discSelectEl.addEventListener('change', syncMmVisibility);
      }
      if (pickEl) {
        pickEl.addEventListener('change', () => {
          const val = String(pickEl.value || '');
          const isCustom = val === '__custom__';
          const customWrap = modalEl.querySelector('#e6-routine-custom-wrap');
          const discEl = discSelectEl;
          const lvlEl = modalEl.querySelector('#e6-routine-slot-lvl');
          const optRow = modalEl.querySelector('#e6-routine-opt-row');
          const wepWrap = modalEl.querySelector('#e6-routine-weapon-wrap');
          const enWrap = modalEl.querySelector('#e6-routine-energy-wrap');
          if (customWrap) customWrap.classList.toggle('hidden', !isCustom);
          if (isCustom) {
            if (discEl) discEl.value = 'noSlot';
            if (lvlEl) lvlEl.value = '';
            if (wepWrap) wepWrap.classList.toggle('hidden', weapons.length === 0);
            if (enWrap) enWrap.classList.remove('hidden');
            if (optRow) optRow.classList.remove('hidden');
          } else {
            const match = charSpells.find(s => s.name === val);
            if (match) {
              if (discEl) discEl.value = match.discipline;
              if (lvlEl) lvlEl.value = String(match.level);
            }
            const caps = inspectSpellMeta(val);
            if (wepWrap) wepWrap.classList.toggle('hidden', !caps.needsWeapon);
            if (enWrap) enWrap.classList.toggle('hidden', !caps.needsEnergy);
            if (optRow) optRow.classList.toggle('hidden', !caps.needsWeapon && !caps.needsEnergy);
          }
          syncMmVisibility();
        });
      }
    }

    function getSavedSpellPreset(spellId) {
      const key = String(spellId || '').toLowerCase().trim();
      if (!key) return null;
      const map = character?.spellcasting?.spellPresets;
      return (map && typeof map === 'object' && map[key] && typeof map[key] === 'object') ? map[key] : null;
    }

    function openSpellMatrixModal(preset = {}) {
      const configureOnly = Boolean(preset.configureOnly);
      const preTier = String(preset.tier || 'lesser');
      const tierToId = { lesser: 'spl-lesser-spell-matrix', standard: 'spl-spell-matrix', greater: 'spl-greater-spell-matrix' };
      const spellId = String(preset.spellId || tierToId[preTier] || 'spl-spell-matrix').toLowerCase().trim();
      const saved = getSavedSpellPreset(spellId) || {};
      const savedSpells = Array.isArray(saved.storedSpells) ? saved.storedSpells : [];
      const charCl = Math.max(1, Number(preset.casterLevel || character?.level) || 1);
      const slotAlreadySpent = Boolean(preset.slotAlreadySpent);
      const preDisc = slotAlreadySpent ? 'noSlot' : String(preset.discipline || 'prepared');
      const maxSlots = preTier === 'greater' ? 3 : (preTier === 'standard' ? 2 : 1);
      const eligibleSpells = getCharacterSpellOptionsForE6().filter(s => (s.effectiveSlotLevel ?? s.level) <= 3);
      const spellOptions = eligibleSpells.map(s => `<option value="${UI.escapeAttr(s.name)}">${UI.escapeHtml(s.name)} (Lvl ${s.level} ${s.discipline})</option>`).join('');

      if (configureOnly) {
        const slotInputs = Array.from({ length: maxSlots }, (_, idx) => `
          <div>
            <label class="block text-[11px] font-bold text-slate-300 mb-1">Planned Spell #${idx + 1} (≤3rd Level)</label>
            <input name="storedSpell${idx}" list="e6-matrix-preset-list" value="${UI.escapeAttr(savedSpells[idx] || '')}" placeholder="e.g. Shield, Magic Missile, Haste..." class="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 text-white" />
          </div>
        `).join('');
        const body = `
          <div class="text-[11px] text-slate-400">
            Save a default loadout preset for this Spell Matrix. No spell slot is spent and no backlash HP is rolled until you cast it.
          </div>
          ${slotInputs}
          <datalist id="e6-matrix-preset-list">${spellOptions}</datalist>
        `;
        openE6SimpleModal('modal-e6-matrix-preset', 'Configure Spell Matrix Preset', body, (fd) => {
          const storedSpells = Array.from({ length: maxSlots }, (_, idx) => String(fd.get(`storedSpell${idx}`) || '').trim()).filter(Boolean);
          CharStore.dispatch({
            type: 'spells/setPreset',
            payload: { spellId, preset: storedSpells.length > 0 ? { tier: preTier, storedSpells } : null },
            meta: { label: 'Configure Spell Matrix Preset' }
          });
          if (typeof renderAll === 'function') renderAll({ skipRecompute: true });
        }, null, { tone: 'indigo', icon: '🔷', subtitle: 'Spell Compendium p.199–200 • Lazy Loadout Preset', submitLabel: 'Save Preset' });
        return;
      }

      const presetSummaryHtml = savedSpells.length > 0
        ? `<div class="p-2 rounded bg-indigo-950/50 border border-indigo-700/60 text-[11px] text-indigo-200">🔷 Preset Loadout: <b>${UI.escapeHtml(savedSpells.join(' + '))}</b> (quick-pick available when loading spells)</div>`
        : '';
      const body = `
        <div>
          <label class="block text-[11px] font-bold text-slate-300 mb-1">Matrix Tier (Spell Compendium p.199–200)</label>
          <select name="tier" class="w-full px-2 py-1.5 rounded bg-slate-950 border border-slate-700 text-white">
            <option value="lesser"${preTier === 'lesser' ? ' selected' : ''}>Lesser Spell Matrix (Lvl 5 — 1 spell ≤3rd, 1d6 backlash)</option>
            <option value="standard"${preTier === 'standard' ? ' selected' : ''}>Spell Matrix (Lvl 7 — 2 spells ≤3rd, 2d6 backlash, Sequence)</option>
            <option value="greater"${preTier === 'greater' ? ' selected' : ''}>Greater Spell Matrix (Lvl 9 — 3 spells ≤3rd, 3d6 backlash, Sequence + Auto-Trigger)</option>
          </select>
        </div>
        <div class="grid grid-cols-2 gap-2">
          <div>
            <label class="block text-[11px] font-bold text-slate-300 mb-1">Slot Discipline</label>
            <select name="discipline" class="w-full px-2 py-1.5 rounded bg-slate-950 border border-slate-700 text-white">
              <option value="prepared"${preDisc === 'prepared' ? ' selected' : ''}>Prepared Slot</option>
              <option value="spontaneous"${preDisc === 'spontaneous' ? ' selected' : ''}>Spontaneous Slot</option>
              <option value="noSlot"${preDisc === 'noSlot' ? ' selected' : ''}>${slotAlreadySpent ? 'Slot Already Expended by Cast' : 'No Slot (Scroll / Staff / Manual)'}</option>
            </select>
          </div>
          <div>
            <label class="block text-[11px] font-bold text-slate-300 mb-1">Caster Level</label>
            <input name="casterLevel" type="number" min="1" value="${charCl}" class="w-full px-2 py-1.5 rounded bg-slate-950 border border-slate-700 text-white" />
          </div>
        </div>
        ${presetSummaryHtml}
        <div class="p-2 rounded bg-rose-950/40 border border-rose-800/60 text-[10px] text-rose-200">
          ⚠️ Casting rolls backlash damage (1d6 / 2d6 / 3d6) in 3D and deducts it from HP. Per RAW, this damage cannot be healed while the matrix persists.
        </div>
      `;
      openE6SimpleModal('modal-e6-matrix', 'Cast Spell Matrix', body, (fd) => {
        const tier = String(fd.get('tier') || preTier);
        const discipline = String(fd.get('discipline') || preDisc);
        const casterLevel = Math.max(1, Number(fd.get('casterLevel')) || charCl);
        const tierDef = RuleEngine?.rulesets?.dnd35?.spellMatrixTiers?.[tier] || { backlashDice: '1d6', name: 'Lesser Spell Matrix' };
        rollDiceFormulaWith3D(tierDef.backlashDice || '1d6', (rollRes) => {
          CharStore.dispatch({
            type: 'spells/openMatrix',
            payload: {
              tier,
              discipline,
              consumeSlot: discipline !== 'noSlot',
              casterLevel,
              backlashDamage: rollRes.total
            },
            meta: { label: `Cast ${tierDef.name}` }
          });
          const out = CharStore.getLastOutcome ? CharStore.getLastOutcome() : null;
          if (out && out.status === 'matrix_opened') {
            renderAll({ skipRecompute: true });
            showDiceTopToast({
              icon: '🔷',
              title: `${tierDef.name} Active!`,
              breakdown: `Backlash: -${rollRes.total} HP (${rollRes.rollDesc}) — locked until matrix ends • Duration: ${casterLevel * 10} min`,
              total: `-${rollRes.total} HP`
            });
          } else {
            showDiceTopToast({
              icon: '⚠️',
              title: 'Cannot Cast Spell Matrix',
              breakdown: (out && out.detail) || 'No available spell slot.',
              total: 'Blocked'
            });
          }
        });
      }, preset.onCancel, { tone: 'indigo', icon: '🔷', subtitle: 'Spell Compendium p.199–200 • Backlash HP Lock', submitLabel: 'Cast Matrix' });
    }

    function openLoadMatrixSpellModal() {
      const mat = character?.spellcasting?.matrix;
      if (!mat || !mat.active) return;
      const tierToId = { lesser: 'spl-lesser-spell-matrix', standard: 'spl-spell-matrix', greater: 'spl-greater-spell-matrix' };
      const saved = getSavedSpellPreset(tierToId[mat.tier || 'lesser']) || {};
      const loadedNames = new Set((Array.isArray(mat.stored) ? mat.stored : []).filter(x => x && !x.released).map(x => String(x.spellName || '').toLowerCase()));
      const nextPresetSpell = (Array.isArray(saved.storedSpells) ? saved.storedSpells : []).find(n => n && !loadedNames.has(String(n).toLowerCase())) || '';
      const charSpells = getCharacterSpellOptionsForE6().filter(s => (s.effectiveSlotLevel ?? s.level) <= (mat.maxStoredSpellLevel || 3));
      const spellOptions = charSpells.map(s => `<option value="${UI.escapeAttr(s.name)}">${UI.escapeHtml(s.name)} (Lvl ${s.level} ${s.discipline})</option>`).join('');
      const body = `
        <div>
          <label class="block text-[11px] font-bold text-slate-300 mb-1">Spell to Store (≤3rd Level, ≤1 Standard Action)</label>
          <input name="spellName" list="e6-matrix-spell-list" required value="${UI.escapeAttr(nextPresetSpell)}" placeholder="e.g. Shield, Magic Missile, Haste, Mirror Image" class="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 text-white" />
          <datalist id="e6-matrix-spell-list">${spellOptions}</datalist>
        </div>
        <div class="grid grid-cols-3 gap-2">
          <div>
            <label class="block text-[11px] font-bold text-slate-300 mb-1">Slot Level (Auto if blank)</label>
            <input name="level" type="number" min="0" max="9" placeholder="Auto" class="w-full px-2 py-1.5 rounded bg-slate-950 border border-slate-700 text-white" />
          </div>
          <div>
            <label class="block text-[11px] font-bold text-slate-300 mb-1">Discipline</label>
            <select name="discipline" class="w-full px-2 py-1.5 rounded bg-slate-950 border border-slate-700 text-white">
              <option value="prepared">Prepared</option>
              <option value="spontaneous">Spontaneous</option>
              <option value="noSlot">No Slot</option>
            </select>
          </div>
          <div>
            <label class="block text-[11px] font-bold text-slate-300 mb-1">Save DC</label>
            <input name="dc" type="number" min="1" placeholder="Optional" class="w-full px-2 py-1.5 rounded bg-slate-950 border border-slate-700 text-white" />
          </div>
        </div>
      `;
      openE6SimpleModal('modal-e6-load-matrix', '🔷 Load Spell into Matrix', body, (fd) => {
        const spellName = String(fd.get('spellName') || '').trim();
        const dbHit = (typeof RuleEngine !== 'undefined' && RuleEngine.getMasterDbEntry)
          ? RuleEngine.getMasterDbEntry({ name: spellName }, 'Spell')
          : null;
        const charHit = getCharacterSpellOptionsForE6().find(s => s.name.toLowerCase() === spellName.toLowerCase()) || null;
        const derivedLvl = charHit ? Number(charHit.effectiveSlotLevel ?? charHit.level) : (dbHit && Number.isFinite(Number(dbHit.level)) ? Number(dbHit.level) : null);
        const rawLvlStr = String(fd.get('level') || '').trim();
        const typedLvl = rawLvlStr !== '' ? Math.max(0, Number(rawLvlStr) || 0) : null;
        const level = (derivedLvl !== null)
          ? (typedLvl !== null ? Math.max(derivedLvl, typedLvl) : derivedLvl)
          : (typedLvl !== null ? typedLvl : 0);
        const discipline = String(fd.get('discipline') || 'prepared');
        CharStore.dispatch({
          type: 'spells/loadMatrixSpell',
          payload: {
            spellId: (charHit && charHit.id) || (dbHit ? dbHit.id : null),
            spellName: dbHit ? dbHit.name : spellName,
            level,
            effectiveSlotLevel: level,
            castingTime: (dbHit && (dbHit.castingTime || dbHit.delivery?.castingTime)) || (charHit && charHit.castingTime) || '1 standard action',
            discipline,
            consumeSlot: discipline !== 'noSlot',
            casterLevel: mat.casterLevel || Number(character.level) || 1,
            dc: fd.get('dc') ? Number(fd.get('dc')) : null
          },
          meta: { label: `Load Matrix: ${spellName}` }
        });
        const out = CharStore.getLastOutcome ? CharStore.getLastOutcome() : null;
        if (out && out.status === 'matrix_spell_loaded') {
          renderAll({ skipRecompute: true });
        } else {
          showDiceTopToast({
            icon: '⚠️',
            title: 'Cannot Load Spell into Matrix',
            breakdown: UI.escapeHtml((out && (out.reason || out.detail)) || 'Spell ineligible or no slot remaining.'),
            total: 'Blocked'
          });
        }
      });
    }

    function openAddContingencyModal(preset = {}) {
      const configureOnly = Boolean(preset.configureOnly);
      const spellId = String(preset.spellId || (preset.kind === 'psionic' ? 'pwr-contingency-psionic' : 'spl-contingency')).toLowerCase().trim();
      const saved = getSavedSpellPreset(spellId) || {};
      const charCl = Math.max(1, Number(preset.casterLevel || character?.level) || 1);
      const preKind = String(preset.kind || saved.kind || 'contingency');
      const preTrigger = String(preset.triggerText ?? saved.triggerText ?? '');
      const preSpellName = String(preset.spellName ?? saved.spellName ?? '');
      const preSpellLvl = (preset.spellLevel !== undefined && preset.spellLevel !== null && preset.spellLevel !== '')
        ? String(preset.spellLevel)
        : (saved.spellLevel !== undefined && saved.spellLevel !== null && saved.spellLevel !== '' ? String(saved.spellLevel) : '');
      const preDc = (preset.dc !== undefined && preset.dc !== null && preset.dc !== '')
        ? String(preset.dc)
        : (saved.dc !== undefined && saved.dc !== null && saved.dc !== '' ? String(saved.dc) : '');
      const maxCompLvl = RuleEngine?.rulesets?.dnd35?.contingencyRules?.maxCompanionSpellLevel
        ? RuleEngine.rulesets.dnd35.contingencyRules.maxCompanionSpellLevel(charCl)
        : Math.min(6, Math.floor(charCl / 3));
      const charSpells = getCharacterSpellOptionsForE6();
      const spellOptions = charSpells.map(s => `<option value="${UI.escapeAttr(s.name)}">${UI.escapeHtml(s.name)} (Lvl ${s.level})</option>`).join('');
      const body = `
        ${configureOnly ? `<div class="text-[11px] text-slate-400">Save your default Contingency plan. No spell slot is spent until you cast Contingency.</div>` : ''}
        <div>
          <label class="block text-[11px] font-bold text-slate-300 mb-1">Type</label>
          <select name="kind" class="w-full px-2 py-1.5 rounded bg-slate-950 border border-slate-700 text-white">
            <option value="contingency"${preKind === 'contingency' ? ' selected' : ''}>Contingency (PHB — max 1 active, companion ≤ Lvl ${maxCompLvl}, 1 day/CL)</option>
            <option value="psionic"${preKind === 'psionic' ? ' selected' : ''}>Contingency, Psionic (XPH — max 1 active, companion ≤ Lvl ${maxCompLvl}, 1 day/ML)</option>
            <option value="crafted"${preKind === 'crafted' ? ' selected' : ''}>Craft Contingent Spell (CArc — up to HD concurrent, permanent until triggered)</option>
          </select>
        </div>
        <div>
          <label class="block text-[11px] font-bold text-slate-300 mb-1">Trigger Condition</label>
          <input name="triggerText" required value="${UI.escapeAttr(preTrigger)}" placeholder="e.g. If I drop below 25% HP, If I am grappled..." class="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 text-white" />
        </div>
        <div>
          <label class="block text-[11px] font-bold text-slate-300 mb-1">Companion Spell</label>
          <input name="spellName" list="e6-ctg-spell-list" required value="${UI.escapeAttr(preSpellName)}" placeholder="e.g. Dimension Door, Heal, Stoneskin, Greater Invisibility" class="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 text-white" />
          <datalist id="e6-ctg-spell-list">${spellOptions}</datalist>
        </div>
        <div class="grid grid-cols-3 gap-2">
          <div>
            <label class="block text-[11px] font-bold text-slate-300 mb-1">Spell Level (Auto if blank)</label>
            <input name="spellLevel" type="number" min="0" max="9" value="${UI.escapeAttr(preSpellLvl)}" placeholder="Auto" class="w-full px-2 py-1.5 rounded bg-slate-950 border border-slate-700 text-white" />
          </div>
          <div>
            <label class="block text-[11px] font-bold text-slate-300 mb-1">Caster Level</label>
            <input name="casterLevel" type="number" min="1" value="${charCl}" class="w-full px-2 py-1.5 rounded bg-slate-950 border border-slate-700 text-white" />
          </div>
          <div>
            <label class="block text-[11px] font-bold text-slate-300 mb-1">Save DC</label>
            <input name="dc" type="number" min="1" value="${UI.escapeAttr(preDc)}" placeholder="Optional" class="w-full px-2 py-1.5 rounded bg-slate-950 border border-slate-700 text-white" />
          </div>
        </div>
      `;
      const modalTitle = configureOnly ? 'Configure Contingency Preset' : 'Set Contingency';
      openE6SimpleModal('modal-e6-contingency', modalTitle, body, (fd, close) => {
        const kind = String(fd.get('kind') || 'contingency');
        const spellName = String(fd.get('spellName') || '').trim();
        const triggerText = String(fd.get('triggerText') || '').trim();
        const dbHit = (typeof RuleEngine !== 'undefined' && RuleEngine.getMasterDbEntry)
          ? (RuleEngine.getMasterDbEntry({ name: spellName }, 'Spell') || RuleEngine.getMasterDbEntry({ name: spellName }, 'Power'))
          : null;
        const charHit = charSpells.find(s => s.name.toLowerCase() === spellName.toLowerCase()) || null;
        const derivedLvl = charHit ? Number(charHit.level) : (dbHit && Number.isFinite(Number(dbHit.level)) ? Number(dbHit.level) : null);
        const rawSpellLvl = String(fd.get('spellLevel') || '').trim();
        const typedLvl = rawSpellLvl !== '' ? Math.max(0, Number(rawSpellLvl) || 0) : null;
        const spellLevel = (derivedLvl !== null)
          ? (typedLvl !== null ? Math.max(derivedLvl, typedLvl) : derivedLvl)
          : (typedLvl !== null ? typedLvl : 0);
        const casterLevel = Math.max(1, Number(fd.get('casterLevel')) || charCl);
        const dc = fd.get('dc') ? Number(fd.get('dc')) : null;
        const canonicalSpellName = dbHit ? dbHit.name : spellName;

        // Always persist as Lazy Preset for next cast
        CharStore.dispatch({
          type: 'spells/setPreset',
          payload: {
            spellId,
            preset: { kind, triggerText, spellName: canonicalSpellName, spellLevel: rawSpellLvl !== '' ? typedLvl : null, dc }
          },
          meta: { label: `Save Contingency Preset: ${canonicalSpellName}` }
        });

        if (configureOnly) {
          if (typeof renderAll === 'function') renderAll({ skipRecompute: true });
          return;
        }

        const commitAdd = () => {
          CharStore.dispatch({
            type: 'spells/addContingency',
            payload: {
              kind,
              spellId: dbHit ? dbHit.id : null,
              spellName: dbHit ? dbHit.name : spellName,
              spellLevel,
              casterLevel,
              dc,
              triggerText
            },
            meta: { label: `Set Contingency: ${spellName}` }
          });
          const out = CharStore.getLastOutcome ? CharStore.getLastOutcome() : null;
          if (out && out.status === 'contingency_added') {
            renderAll({ skipRecompute: true });
          } else {
            const msg = out && out.status === 'companion_level_exceeded'
              ? `Companion spell level (${out.spellLvl}) exceeds floor(CL/3) cap (max Lvl ${out.maxLvl}).`
              : (out && out.status === 'crafted_hd_cap_reached'
                ? `Crafted Contingent Spell cap reached (${out.activeCrafted}/${out.maxCrafted} HD).`
                : 'Could not add Contingency.');
            showDiceTopToast({ icon: '⚠️', title: 'Contingency Blocked', breakdown: msg, total: 'RAW Cap' });
          }
        };

        const existingSpellCtg = (Array.isArray(character?.spellcasting?.contingencies) ? character.spellcasting.contingencies : [])
          .find(c => c && !c.discharged && (c.kind === 'contingency' || c.kind === 'psionic'));
        if ((kind === 'contingency' || kind === 'psionic') && existingSpellCtg && typeof DnDUI !== 'undefined' && typeof DnDUI.confirm === 'function') {
          close();
          DnDUI.confirm(
            `Casting a new Contingency dispels your active "${existingSpellCtg.spellName}" Contingency (PHB p.213). Continue?`,
            { title: 'Replace Active Contingency?', confirmLabel: 'Replace', tone: 'danger' }
          ).then(ok => { if (ok) commitAdd(); });
          return true;
        }
        commitAdd();
      }, preset.onCancel, { tone: 'purple', icon: '🔮', subtitle: configureOnly ? 'PHB p.213 • Lazy Contingency Preset' : 'PHB p.213 • Triggered Companion Spell', submitLabel: configureOnly ? 'Save Preset' : 'Set Contingency' });
    }

    document.addEventListener('e6:open-modal', (ev) => {
      const d = ev && ev.detail;
      if (!d || !d.kind) return;
      if (d.kind === 'routine') openAddMorningRoutineModal(d.preset || {});
      else if (d.kind === 'matrix') openSpellMatrixModal(d.preset || {});
      else if (d.kind === 'contingency') openAddContingencyModal(d.preset || {});
    });

    // --- ROUND ADVANCEMENT & REST ---
    function advanceCombatRound() {
      let notes = [];
      let nextRound = 1;
      if (typeof CharStore !== 'undefined' && CharStore.dispatch) {
        // Pre-roll any due periodic timers with dice formulas for 1-step atomic Undo
        const curRound = Number(character?.tactical?.round || character?.encounterRound) || 1;
        const upcomingRound = curRound + 1;
        const timers = Array.isArray(character?.combatTimers) ? character.combatTimers : [];
        const tickRolls = {};
        timers.forEach(t => {
          if (t && t.kind === 'periodic' && upcomingRound >= (Number(t.nextTickRound) || upcomingRound) && t.formula) {
            tickRolls[t.id] = rollDiceFormulaSimple(t.formula);
          }
        });
        CharStore.dispatch({
          type: 'combat/advanceRound',
          payload: { tickRolls },
          label: 'Next Round',
          meta: { label: 'Next Round', cloudSync: true }
        });
        const outcome = CharStore.getLastOutcome ? CharStore.getLastOutcome() : null;
        if (outcome && Array.isArray(outcome.notes)) {
          notes = outcome.notes;
        }
        nextRound = Number(outcome?.round || character?.tactical?.round || 1);
        if (typeof updateActionEconomyUI === 'function') updateActionEconomyUI();
        if (typeof updateRoundDisplays === 'function') updateRoundDisplays();
        renderAll({ skipRecompute: true });
        if (typeof window !== 'undefined' && window.DnDUI && typeof window.DnDUI.notifySheetRoundChange === 'function') {
          window.DnDUI.notifySheetRoundChange('player_advance');
        }
      } else {
        if (!character.tactical) character.tactical = {};
        character.tactical.round = (character.tactical.round || 1) + 1;
        character.encounterRound = character.tactical.round;
        nextRound = character.tactical.round;
        if (typeof resetActionEconomy === 'function') resetActionEconomy();
        saveStateToStorage(false);
        renderAll();
      }
      showDiceTopToast({
        icon: '⏱️',
        title: `Round ${nextRound} Started!`,
        breakdown: notes.length > 0 ? notes.map(n => UI.escapeHtml(String(n || ''))).join(' • ') : 'All 1-round reactions refreshed.',
        total: `Round ${nextRound}`
      });
    }

    // --- ACTIVE PROFILE PREVIEW PILLS ---
    // --- SAVED COMBAT PROFILES ENGINE ---
    function renderSavedProfiles() {
      const container = document.getElementById('active-profile-pills-preview');
      const countEl = document.getElementById('active-profile-count');
      const titleEl = document.getElementById('active-profile-box-title');
      if (!container) return;

      const currentMode = window._combatOffenseMode || 'melee';
      const isRanged = currentMode === 'ranged';

      if (titleEl) {
        titleEl.textContent = isRanged ? 'SAVED ATTACK PROFILES (RANGED)' : 'SAVED ATTACK PROFILES (MELEE)';
      }

      if (!character.tactical) character.tactical = {};
      if (!Array.isArray(character.tactical.savedProfiles)) {
        character.tactical.savedProfiles = [];
      }

      // Filter by active mode (melee vs ranged)
      const profiles = character.tactical.savedProfiles.filter(p => (p.mode || 'melee') === currentMode);

      if (countEl) countEl.textContent = `${profiles.length} Saved`;

      if (profiles.length === 0) {
        container.innerHTML = `<span class="text-[10px] text-slate-500 italic">No saved ${isRanged ? 'ranged' : 'melee'} profiles yet. Click "💾 Save" above to create one.</span>`;
        return;
      }

      const icon = isRanged ? '🏹' : '⚔️';
      container.innerHTML = profiles.map(prof => `
        <div class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-900 border border-slate-700 hover:border-amber-500/80 text-xs text-amber-300 transition group shadow-sm select-none">
          <button type="button" data-action="combat:apply-saved-profile" data-profile-id="${prof.id}" class="font-bold flex items-center gap-1 cursor-pointer text-left" title="Apply Profile: ${UI.escapeAttr(prof.name)}">
            <span>${icon}</span>
            <span class="hover:underline">${UI.escapeHtml(prof.name)}</span>
            <span class="text-[10px] text-slate-400 font-mono">(${UI.escapeHtml(prof.summary || 'Mod')})</span>
          </button>
          <button type="button" data-action="combat:delete-saved-profile" data-profile-id="${prof.id}" class="w-4 h-4 rounded-full bg-slate-800 hover:bg-rose-600 text-slate-400 hover:text-white flex items-center justify-center text-[11px] font-bold transition ml-0.5 cursor-pointer" title="Delete Profile">×</button>
        </div>
      `).join('');
    }

    function openSaveProfileModal() {
      const modal = document.getElementById('modal-weapon-profile-settings');
      if (!modal) return;

      const currentMode = window._combatOffenseMode || 'melee';
      const isRanged = currentMode === 'ranged';

      const titleEl = document.getElementById('profile-modal-weapon-name');
      if (titleEl) {
        titleEl.textContent = `Save ${isRanged ? '🏹 Ranged' : '⚔️ Melee'} Attack Profile`;
      }

      const nameInput = document.getElementById('save-profile-name-input');
      if (nameInput) {
        nameInput.value = '';
        setTimeout(() => nameInput.focus(), 60);
      }

      const previewEl = document.getElementById('save-profile-summary-preview');
      if (previewEl) {
        if (!isRanged) {
          const pa = Number(character.tactical?.powerAttack) || 0;
          const fl = !!(character.tactical?.flanking);
          const ch = !!(character.tactical?.charge);
          const hg = character.tactical?.higherGround ?? false;
          const activeMods = (character.tacticalRiders || []).filter(m => m.active);

          const summary = buildProfileSummary(pa, fl, ch, hg, activeMods);
          previewEl.innerHTML = `
            <div><b class="text-white">Type:</b> ⚔️ Melee Combat</div>
            <div><b class="text-white">Weapon:</b> ${UI.escapeHtml(character.activeWeapon || 'Unarmed Strike')} (${UI.escapeHtml(document.getElementById('active-grip-select')?.value || '1-Hand')})</div>
            <div><b class="text-white">Modifiers:</b> ${UI.escapeHtml(summary)}</div>
          `;
        } else {
          const t = character.tactical || {};
          const rangedParts = [];
          if (t.pointBlank) rangedParts.push('Point Blank (+1/+1)');
          if (t.rapidShot) rangedParts.push('Rapid Shot (+1 Shot/-2 Atk)');
          if (t.manyshot) rangedParts.push('Manyshot');
          if (t.preciseShot) rangedParts.push('Precise Shot');
          if (t.farShot) rangedParts.push('Far Shot');
          const activeMods = (character.tacticalRiders || []).filter(m => m.active);
          activeMods.forEach(m => rangedParts.push(getRiderRollBlock(m).dice || m.name));
          const summary = rangedParts.join(', ') || 'Base Shot';
          previewEl.innerHTML = `
            <div><b class="text-white">Type:</b> 🏹 Ranged Combat</div>
            <div><b class="text-white">Weapon:</b> ${UI.escapeHtml(character.activeWeapon || 'Ranged Weapon')}</div>
            <div><b class="text-white">Modifiers:</b> ${UI.escapeHtml(summary)}</div>
          `;
        }
      }

      modal.classList.remove('hidden');
    }

    function openWeaponProfileModal() {
      openSaveProfileModal();
    }

    function closeSaveProfileModal() {
      const modal = document.getElementById('modal-weapon-profile-settings');
      if (modal) modal.classList.add('hidden');
    }

    function confirmSaveProfile() {
      const currentMode = window._combatOffenseMode || 'melee';
      const isRanged = currentMode === 'ranged';
      const nameInput = document.getElementById('save-profile-name-input');
      const name = (nameInput?.value || '').trim() || `${isRanged ? 'Ranged' : 'Melee'} Profile ` + ((character.tactical?.savedProfiles?.length || 0) + 1);

      if (!character.tactical) character.tactical = {};
      if (!Array.isArray(character.tactical.savedProfiles)) character.tactical.savedProfiles = [];

      let newProf = {
        id: 'prof_' + Date.now(),
        name: name,
        mode: currentMode,
        weapon: character.activeWeapon || (isRanged ? 'Ranged Weapon' : 'Unarmed Strike')
      };

      if (!isRanged) {
        const pa = Number(character.tactical?.powerAttack) || 0;
        const fl = !!(character.tactical?.flanking);
        const ch = !!(character.tactical?.charge);
        const hg = character.tactical?.higherGround ?? false;
        const activeMods = (character.tacticalRiders || []).filter(m => m.active);
        newProf.powerAttack = pa;
        newProf.flanking = fl;
        newProf.charge = ch;
        newProf.higherGround = hg;
        newProf.tacticalRiders = activeMods.map(m => m.name);
        newProf.summary = buildProfileSummary(pa, fl, ch, hg, activeMods);
      } else {
        const t = character.tactical || {};
        const pbsActive = Boolean(t.pointBlankShot ?? t.pointBlank);
        const rangedMods = {
          pointBlankShot: pbsActive,
          pointBlank: pbsActive,
          rapidShot: !!t.rapidShot,
          manyshot: !!t.manyshot,
          preciseShot: !!t.preciseShot,
          farShot: !!t.farShot
        };
        const activeMods = (character.tacticalRiders || []).filter(m => m.active);
        newProf.rangedMods = rangedMods;
        newProf.tacticalRiders = activeMods.map(m => m.name);
        const rangedParts = [];
        if (pbsActive) rangedParts.push('Point Blank (+1/+1)');
        if (t.rapidShot) rangedParts.push('Rapid Shot');
        if (t.manyshot) rangedParts.push('Manyshot');
        if (t.preciseShot) rangedParts.push('Precise Shot');
        if (t.farShot) rangedParts.push('Far Shot');
        activeMods.forEach(m => rangedParts.push(getRiderRollBlock(m).dice || m.name));
        newProf.summary = rangedParts.join(', ') || 'Base Shot';
      }

      character.tactical.savedProfiles.push(newProf);
      saveStateToStorage(true);
      closeSaveProfileModal();
      if (!_isCalmCombatOwned()) renderSavedProfiles();
      if (window.Sheet && window.Sheet.play && typeof window.Sheet.play.scheduleRender === 'function') {
        window.Sheet.play.scheduleRender({ dirty: ['offense'] });
      }

      showDiceTopToast({
        icon: '💾',
        title: 'Profile Saved',
        breakdown: `"${name}" (${isRanged ? 'Ranged' : 'Melee'}) profile saved successfully.`,
        total: 'Saved'
      });
    }

    function applySavedProfile(profId) {
      const prof = (character.tactical?.savedProfiles || []).find(p => p.id === profId);
      if (!prof) return;

      const profMode = prof.mode || 'melee';
      const isRanged = profMode === 'ranged';

      // If user is currently in the other mode, switch to the profile's mode first
      if (window._combatOffenseMode !== profMode) {
        switchCombatOffenseMode(profMode);
      }

      if (!isRanged) {
        CharStore.dispatch({
          type: 'combat/adjustPowerAttack',
          payload: { value: Number(prof.powerAttack) || 0 },
          label: 'Apply Saved Profile PA',
          meta: { label: 'Apply Saved Profile PA', cloudSync: false }
        });
        const paInput = document.getElementById('power-attack-val');
        if (paInput) paInput.value = Number(character.tactical?.powerAttack) || 0;

        if (!character.tactical) character.tactical = {};
        if (prof.flanking !== undefined) {
          CharStore.dispatch({
            type: 'combat/toggleTacticalMod',
            payload: { key: 'flanking', value: Boolean(prof.flanking) },
            meta: { label: 'Profile: Flanking', cloudSync: false }
          });
        }
        if (prof.charge !== undefined) {
          CharStore.dispatch({
            type: 'combat/toggleTacticalMod',
            payload: { key: 'charge', value: Boolean(prof.charge) },
            meta: { label: 'Profile: Charge', cloudSync: false }
          });
        }
        if (prof.higherGround !== undefined) {
          CharStore.dispatch({
            type: 'combat/toggleTacticalMod',
            payload: { key: 'higherGround', value: Boolean(prof.higherGround) },
            meta: { label: 'Profile: Higher Ground', cloudSync: false }
          });
        }

        (character.tacticalRiders || []).forEach(m => {
          m.active = (prof.tacticalRiders || []).includes(m.name);
        });

        if (!_isCalmCombatOwned()) {
          recalculateOffense();
          renderOffenseModifiersGrid();
        }
      } else {
        if (!character.tactical) character.tactical = {};
        const rm = prof.rangedMods || {};
        const pbsVal = Boolean(rm.pointBlankShot ?? rm.pointBlank);
        CharStore.dispatch({
          type: 'combat/toggleTacticalMod',
          payload: { key: 'pointBlankShot', value: pbsVal },
          meta: { label: 'Profile: Point Blank Shot', cloudSync: false }
        });
        CharStore.dispatch({
          type: 'combat/toggleTacticalMod',
          payload: { key: 'rapidShot', value: Boolean(rm.rapidShot) },
          meta: { label: 'Profile: Rapid Shot', cloudSync: false }
        });
        CharStore.dispatch({
          type: 'combat/toggleTacticalMod',
          payload: { key: 'manyshot', value: Boolean(rm.manyshot) },
          meta: { label: 'Profile: Manyshot', cloudSync: false }
        });
        character.tactical.pointBlank = pbsVal;
        character.tactical.preciseShot = !!rm.preciseShot;
        character.tactical.farShot = !!rm.farShot;

        (character.tacticalRiders || []).forEach(m => {
          m.active = (prof.tacticalRiders || []).includes(m.name);
        });

        if (!_isCalmCombatOwned()) {
          if (typeof renderRangedModifiersGrid === 'function') renderRangedModifiersGrid();
          recalculateOffense();
        }
      }

      if (!_isCalmCombatOwned()) {
        renderSavedProfiles();
      } else {
        if (window.Sheet && window.Sheet.bus && typeof window.Sheet.bus.emit === 'function') {
          window.Sheet.bus.emit(['combat'], { source: 'combat:applyProfile' });
        }
        if (window.Sheet && window.Sheet.play && typeof window.Sheet.play.scheduleRender === 'function') {
          window.Sheet.play.scheduleRender({ dirty: ['offense'] });
        }
      }

      showDiceTopToast({
        icon: isRanged ? '🏹' : '⚔️',
        title: 'Profile Loaded: ' + prof.name,
        breakdown: `${isRanged ? 'Ranged' : 'Melee'} attack and damage modifiers applied.`,
        total: 'Ready'
      });
    }

    function deleteSavedProfile(profId, event) {
      if (event) {
        event.stopPropagation();
        event.preventDefault();
      }
      if (!character.tactical?.savedProfiles) return;
      character.tactical.savedProfiles = character.tactical.savedProfiles.filter(p => p.id !== profId);
      saveStateToStorage(true);
      if (!_isCalmCombatOwned()) renderSavedProfiles();
      if (window.Sheet && window.Sheet.play && typeof window.Sheet.play.scheduleRender === 'function') {
        window.Sheet.play.scheduleRender({ dirty: ['offense'] });
      }
      showDiceTopToast({
        icon: '🗑️',
        title: 'Profile Deleted',
        breakdown: 'Saved attack profile removed.',
        total: 'Deleted'
      });
    }

    function buildProfileSummary(pa, fl, ch, hg, activeMods) {
      const parts = [];
      if (pa > 0) parts.push(`PA -${pa}`);
      if (fl) parts.push('Flank');
      if (ch) parts.push('Charge');
      if (hg) parts.push('Higher');
      activeMods.forEach(m => parts.push(getRiderRollBlock(m).dice || m.name));
      return parts.join(', ') || 'Base';
    }

    // --- ATTACK DECISION TOAST & STRIKE AUTO-EXPEND ---
    function dismissAttackDecisionToast() {
      const toast = document.getElementById('attack-decision-toast');
      if (toast) toast.classList.add('hidden');
    }

    function toggleCustomizeAttackDrawer() {
      const drawer = document.getElementById('decision-toast-custom-drawer');
      if (!drawer) return;
      drawer.classList.toggle('hidden');

      if (!drawer.classList.contains('hidden')) {
        const listEl = document.getElementById('decision-toast-custom-modifiers-list');
        if (listEl) {
          listEl.innerHTML = (character.tacticalRiders || []).map((mod, idx) => `
            <label class="flex items-center justify-between p-1.5 rounded bg-slate-950/80 border border-slate-800 cursor-pointer">
              <div class="flex items-center gap-2">
                <input type="checkbox" id="decision-mod-check-${idx}" ${mod.active ? 'checked' : ''} class="w-3.5 h-3.5 rounded text-rose-500 border-slate-700 focus:ring-0">
                <span class="text-xs font-bold text-white">${UI.escapeHtml(mod.name)}</span>
              </div>
              <span class="font-mono text-[10px] text-amber-300 font-bold">${UI.escapeHtml(getRiderRollBlock(mod).dice || '-')}</span>
            </label>
          `).join('');
        }
      }
    }

    function executeFullAttackRoll(isCustom) {
      dismissAttackDecisionToast();

      if (typeof consumeActionEconomy === 'function') {
        consumeActionEconomy('full', 'Full Attack');
      }

      if (isCustom) {
        (character.tacticalRiders || []).forEach((mod, idx) => {
          const cbox = document.getElementById(`decision-mod-check-${idx}`);
          if (cbox) mod.active = cbox.checked;
        });
        saveStateToStorage(false);
      }

      // Record which strike maneuvers and single-cast spells were active before roll
      const strikeManeuversUsed = [];
      let bladeOfBloodUsed = false;

      (character.tacticalRiders || []).forEach(m => {
        if (m.active && m.source === 'Maneuver') {
          strikeManeuversUsed.push(m.name);
        }
        if (m.active && m.name === 'Blade of Blood') {
          bladeOfBloodUsed = true;
        }
      });

      // Execute 3D roll
      rollFullAttackWith3D();

      // Auto-expend strike maneuvers & Blade of Blood atomically via CharStore (undoable with Ctrl+Z)
      if (strikeManeuversUsed.length > 0 || bladeOfBloodUsed) {
        if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
          CharStore.dispatch({
            type: 'combat/expendAttackCosts',
            payload: { strikeManeuvers: strikeManeuversUsed, bladeOfBlood: bladeOfBloodUsed },
            meta: { label: strikeManeuversUsed.length > 0 ? `Expend ${strikeManeuversUsed.join(', ')}` : 'Expend Blade of Blood' }
          });
          renderAll({ skipRecompute: true });
        }
        if (strikeManeuversUsed.length > 0) {
          showDiceTopToast({
            icon: '⚡',
            title: 'Maneuver Expended!',
            breakdown: `${strikeManeuversUsed.join(', ')} executed and expended. Can be recovered via Swift Action.`,
            total: 'Maneuver Expended'
          });
        }
      }
    }

    // --- PIN DRAWERS (5 SLOTS EXPANDABLE) & GESTURES ---
    function renderCombatPins(category) {
      if (category === 'offense_ranged') return;
      if (category === 'defense') {
        renderDefenseModifiersGrid();
        return;
      }
      if (category === 'offense') {
        renderCombatPins('offense_melee');
        renderCombatPins('offense_spell');
        renderCombatPins('spell_control');
        renderCombatPins('spell_support');
        return;
      }

      const container = document.getElementById(`combat-pins-${category}`);
      const badge = document.getElementById(`${category}-pins-badge`);
      if (!container) return;

      let pins = getPinsForDrawer(category);
      if (!character.combatPins) character.combatPins = {};

      if (category === 'offense_ranged') {
        const activeRangedWep = getActiveCombatRangedWeapon(character);
        const at = activeRangedWep?.ammoType || 'arrow';
        if (pins.length === 0) {
          if (at === 'arrow') {
            pins.push(
              { name: 'Standard Arrow', sourceType: 'Ammunition', action: 'Free', badge: '1d8 Piercing • Normal', ammoVal: 'standard' },
              { name: 'Masterwork Arrow', sourceType: 'Ammunition', action: 'Free', badge: '+1 Attack', ammoVal: 'masterwork' },
              { name: '+1 Magic Arrow', sourceType: 'Ammunition', action: 'Free', badge: '+1 Atk & +1 Dmg', ammoVal: 'plus1' },
              { name: '+2 Magic Arrow', sourceType: 'Ammunition', action: 'Free', badge: '+2 Atk & +2 Dmg', ammoVal: 'plus2' },
              { name: 'Flaming Arrow', sourceType: 'Ammunition', action: 'Free', badge: '+1d6 Fire Damage', ammoVal: 'fire' },
              { name: 'Alchemical Silver Arrow', sourceType: 'Ammunition', action: 'Free', badge: 'Bypasses DR/Silver (-1 Dmg)', ammoVal: 'silver' },
              { name: 'Adamantine Arrow', sourceType: 'Ammunition', action: 'Free', badge: 'Bypasses DR/Adamantine & Hardness', ammoVal: 'adamantine' }
            );
          } else if (at === 'bolt') {
            pins.push(
              { name: 'Standard Bolt', sourceType: 'Ammunition', action: 'Free', badge: '1d8 Piercing • Normal', ammoVal: 'standard' },
              { name: 'Masterwork Bolt', sourceType: 'Ammunition', action: 'Free', badge: '+1 Attack', ammoVal: 'masterwork' },
              { name: '+1 Magic Bolt', sourceType: 'Ammunition', action: 'Free', badge: '+1 Atk & +1 Dmg', ammoVal: 'plus1' },
              { name: 'Flaming Bolt', sourceType: 'Ammunition', action: 'Free', badge: '+1d6 Fire Damage', ammoVal: 'fire' }
            );
          } else if (at === 'bullet') {
            pins.push(
              { name: 'Standard Bullet', sourceType: 'Ammunition', action: 'Free', badge: '1d4 Bludgeoning • Normal', ammoVal: 'standard' },
              { name: '+1 Magic Sling Bullet', sourceType: 'Ammunition', action: 'Free', badge: '+1 Atk & +1 Dmg', ammoVal: 'plus1' }
            );
          }
          const gearPool = [...(character.gearPool || []), ...(character.inventory || [])];
          gearPool.forEach(it => {
            if (!it) return;
            const iName = typeof it === 'string' ? it : (it.name || '');
            const low = iName.toLowerCase();
            if (low.includes('arrow') || low.includes('bolt') || low.includes('bullet') || it.attackType === 'ammunition' || it.category === 'Ammunition') {
              if (!pins.some(p => p.name.toLowerCase() === iName.toLowerCase())) {
                pins.push({
                  name: iName,
                  sourceType: 'Ammunition',
                  action: 'Free',
                  badge: `🎒 Inventory (${it.count || it.quantity || 1} Left)`,
                  ammoVal: `inv_${iName}`
                });
              }
            }
          });
        }
      }
      character.combatPins[category] = pins;

      if (badge) badge.textContent = pins.length;

      if (pins.length === 0) {
        container.innerHTML = `<div class="text-[11px] text-slate-500 italic p-3 text-center border border-dashed border-slate-800 rounded-lg">No items pinned to this drawer yet. (You can pin spells/abilities or change their target drawer.)</div>`;
        return;
      }

      const drawerLimit = Math.max(1, Math.min(9, Number(character.settings?.pinDrawerLimit) || 5));
      const isExpanded = window.combatDrawerExpanded[category];
      const visiblePins = isExpanded ? pins : pins.slice(0, drawerLimit);
      const isReorder = window.combatPinReorderMode[category];

      // Update drawer expand/collapse toggle button visibility and label
      const toggleBtn = document.getElementById(`toggle-${category}-pins-btn`);
      if (toggleBtn) {
        if (pins.length > drawerLimit) {
          toggleBtn.classList.remove('hidden');
          toggleBtn.textContent = isExpanded ? 'Collapse' : `Show All (${pins.length})`;
        } else {
          toggleBtn.classList.add('hidden');
        }
      }

      container.innerHTML = visiblePins.map((pin, idx) => {
        const dbItem = typeof findMasterItem === 'function' ? findMasterItem(pin.name) : null;
        const attackType = pin.attackType || dbItem?.attackType || '';
        const isTouchAttack = (attackType === 'ranged_touch' || attackType === 'melee_touch');
        const safePinNameAttr = String(pin.name || '').replace(/"/g, '&quot;');

        let actionBtns = [];

        // If it's a touch attack spell (e.g. Melf's Acid Arrow, Scorching Ray, Vampiric Touch)
        if (isTouchAttack) {
          actionBtns.push(`<button type="button" data-action="combat:pin-touch-roll" data-pin-name="${safePinNameAttr}" class="py-1 px-2 rounded bg-amber-950/80 hover:bg-amber-900 border border-amber-600/70 text-amber-300 font-bold text-[10px] transition shrink-0 inline-flex items-center gap-1 cursor-pointer shadow-sm" title="Roll Touch Attack (BAB + DEX/STR)"><span>⚡</span><span>Touch</span></button>`);
        }

        const isAmmoPin = pin.sourceType === 'Ammunition' || pin.attackType === 'ammunition' || dbItem?.attackType === 'ammunition' || (category === 'offense_ranged' && (pin.ammoVal || pin.name.toLowerCase().includes('arrow') || pin.name.toLowerCase().includes('bolt') || pin.name.toLowerCase().includes('bullet')));
        if (isAmmoPin) {
          const selArrow = character.tactical?.selectedArrow || 'standard';
          const pinAmmoVal = pin.ammoVal || getAmmoValFromName(pin.name);
          const safeAmmoValAttr = String(pinAmmoVal || '').replace(/"/g, '&quot;');
          const isSelected = (selArrow === pinAmmoVal) || (selArrow === `inv_${pin.name}`) || (selArrow.toLowerCase().includes(pin.name.toLowerCase()));
          actionBtns.push(`<button type="button" data-action="combat:pin-ammo-select" data-pin-name="${safePinNameAttr}" data-ammo-val="${safeAmmoValAttr}" class="py-1 px-2.5 rounded font-bold text-[10px] transition shrink-0 flex items-center gap-1 cursor-pointer ${isSelected ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 font-black shadow-[0_0_8px_rgba(245,158,11,0.6)]' : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700'}">${isSelected ? '🏹 Equipped' : '🏹 Equip'}</button>`);
        } else if (pin.sourceType === 'Maneuver' || pin.sourceType === 'Stance') {
          actionBtns.push(`<button type="button" data-action="combat:pin-execute" data-category="${category}" data-idx="${idx}" class="py-1 px-2 rounded bg-rose-950/60 hover:bg-rose-900 border border-rose-700/70 text-rose-300 font-bold text-[10px] transition shrink-0 cursor-pointer">⚡ Ready</button>`);
        } else if (pin.sourceType === 'Spell') {
          actionBtns.push(`<button type="button" data-action="combat:pin-execute" data-category="${category}" data-idx="${idx}" class="py-1 px-2 rounded bg-purple-950/60 hover:bg-purple-900 border border-purple-700/70 text-purple-300 font-bold text-[10px] transition shrink-0 cursor-pointer">🔮 Cast</button>`);
        } else if (pin.sourceType === 'Consumable' || pin.autoType === 'belt_item') {
          actionBtns.push(`<button type="button" data-action="combat:pin-execute" data-category="${category}" data-idx="${idx}" class="py-1 px-2 rounded bg-emerald-950/60 hover:bg-emerald-900 border border-emerald-700/70 text-emerald-300 font-bold text-[10px] transition shrink-0 cursor-pointer">🧪 Use</button>`);
        } else if (pin.sourceType === 'Skill') {
          actionBtns.push(`<button type="button" data-action="combat:pin-execute" data-category="${category}" data-idx="${idx}" class="py-1 px-2 rounded bg-sky-950/60 hover:bg-sky-900 border border-sky-700/70 text-sky-300 font-bold text-[10px] transition shrink-0 cursor-pointer">🎯 Roll</button>`);
        } else {
          // Feats, Special Abilities, Buffs: Interactive Active / Passive Toggle Button
          const isActive = Boolean(pin.active);
          actionBtns.push(`<button type="button" data-action="combat:pin-toggle" data-category="${category}" data-idx="${idx}" class="py-1 px-2.5 rounded font-bold text-[10px] transition shrink-0 flex items-center gap-1 cursor-pointer ${isActive ? 'bg-emerald-600 hover:bg-emerald-500 text-white border border-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.6)]' : 'bg-slate-800 hover:bg-slate-700 text-slate-400 border border-slate-700'}">${isActive ? '✓ Active' : '⚪ Passive'}</button>`);
        }


        const quickDrawerSelect = `
          <select data-change-action="combat:pin-drawer-change" data-pin-name="${safePinNameAttr}" class="text-[10px] font-mono bg-slate-950 text-slate-300 border border-slate-700/80 rounded px-1.5 py-0.5 cursor-pointer hover:border-amber-500 transition shrink-0" title="Change Combat Drawer">
            <option value="auto" ${pin.pinTarget === 'auto' || !pin.pinTarget ? 'selected' : ''}>🎯 Auto (Rule Engine)</option>
            <option value="offense_spell" ${pin.pinTarget === 'offense_spell' ? 'selected' : ''}>⚔️ Spell: Offense</option>
            <option value="spell_control" ${pin.pinTarget === 'spell_control' ? 'selected' : ''}>🕸️ Spell: Control</option>
            <option value="spell_support" ${pin.pinTarget === 'spell_support' ? 'selected' : ''}>✨ Spell: Support</option>
            <option value="offense_melee" ${pin.pinTarget === 'offense_melee' ? 'selected' : ''}>⚔️ Physical: Melee</option>
            <option value="offense_ranged" ${pin.pinTarget === 'offense_ranged' ? 'selected' : ''}>🏹 Physical: Ranged</option>
            <option value="defense" ${pin.pinTarget === 'defense' ? 'selected' : ''}>🛡️ Physical: Defense</option>
          </select>
        `;

        const activeCardBorder = pin.active ? 'border-emerald-500/80 ring-1 ring-emerald-500/60 bg-emerald-950/20' : 'border-slate-800 hover:border-slate-700 bg-slate-900/90';

        const reorderControls = isReorder ? `
          <div class="flex items-center gap-1 shrink-0">
            <button type="button" data-action="combat:pin-move" data-category="${category}" data-idx="${idx}" data-delta="-1" class="w-5 h-5 rounded bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs flex items-center justify-center cursor-pointer" title="Move Up">▲</button>
            <button type="button" data-action="combat:pin-move" data-category="${category}" data-idx="${idx}" data-delta="1" class="w-5 h-5 rounded bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs flex items-center justify-center cursor-pointer" title="Move Down">▼</button>
          </div>
        ` : '';

        const iconSymbol = category === 'offense_melee' ? '⚔️' : (category === 'offense_ranged' ? '🏹' : (category === 'offense_spell' ? '⚔️' : (category === 'spell_control' ? '🕸️' : (category === 'spell_support' ? '✨' : '🛡️'))));
        const iconColor = category === 'offense_melee' ? 'text-rose-400' : (category === 'offense_ranged' ? 'text-amber-400' : (category === 'offense_spell' ? 'text-purple-400' : (category === 'spell_control' ? 'text-amber-400' : (category === 'spell_support' ? 'text-emerald-400' : 'text-indigo-400'))));

        return `
          <div id="pin-card-${category}-${idx}" data-action="combat:pin-card-click" data-category="${category}" data-idx="${idx}" class="pin-card relative group ${activeCardBorder} rounded-lg p-2 flex items-center justify-between gap-2 transition select-none cursor-pointer">
            <!-- Pin Info -->
            <div class="flex items-center gap-2 min-w-0 flex-1">
              <span class="text-xs ${iconColor} shrink-0">
                ${iconSymbol}
              </span>
              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-1.5">
                  <span class="text-xs font-bold text-white truncate">${UI.escapeHtml(pin.name)}</span>
                  <span class="text-[10px] font-bold px-1.5 rounded bg-slate-800 text-slate-400 shrink-0">${formatActionShort(pin.action)}</span>
                </div>
                <div class="text-[10px] text-amber-300/80 font-mono truncate">${UI.escapeHtml(pin.badge || pin.desc || '')}</div>
              </div>
            </div>

            <!-- Drawer Switcher & Reorder & Action -->
            <div class="flex items-center gap-1.5 shrink-0">
              ${quickDrawerSelect}
              ${reorderControls}
              ${actionBtns.join('')}
            </div>

            <!-- Desktop Floating Tooltip -->
            <div class="pin-tooltip pointer-events-none absolute left-0 bottom-full mb-1.5 z-40 hidden group-hover:block bg-slate-950 border border-slate-700 rounded-xl p-3 shadow-2xl max-w-xs w-64 text-xs text-slate-200 backdrop-blur-md">
              <div class="font-extrabold text-white text-xs mb-1 flex items-center justify-between">
                <span>${UI.escapeHtml(pin.name)}</span>
                <span class="text-[10px] font-mono text-purple-300">${pin.sourceType || ''}</span>
              </div>
              <p class="text-[11px] text-slate-300 leading-snug">${UI.escapeHtml(pin.desc || 'No detailed description available.')}</p>
              <div class="text-[10px] text-slate-500 mt-1 italic">Mobile: Tap &amp; hold = Details • Long press = Reorder</div>
            </div>
          </div>
        `;
      }).join('');

      // Add "Done Reordering" toggle button if in reorder mode
      if (isReorder) {
        container.innerHTML += `
          <div class="pt-1 text-center">
            <button type="button" data-action="combat:pin-reorder-toggle" data-category="${category}" class="py-1 px-3 bg-emerald-950 border border-emerald-600 text-emerald-300 font-bold text-xs rounded-lg shadow transition cursor-pointer">
              ✓ Done Reordering
            </button>
          </div>
        `;
      }

      // Attach mobile touch gesture listeners
      visiblePins.forEach((pin, idx) => {
        const el = document.getElementById(`pin-card-${category}-${idx}`);
        if (el) attachPinMobileGestures(el, category, idx);
      });
    }

    // --- MOBILE GESTURES: ~500ms LONG PRESS FOR DETAIL, ~1200ms DEEP PRESS FOR REORDER ---
    function attachPinMobileGestures(el, category, idx) {
      let touchTimerShort = null;
      let touchTimerLong = null;
      let startX = 0, startY = 0;
      let progressRing = null;

      el.addEventListener('touchstart', (e) => {
        if (e.touches.length !== 1) return;
        const touch = e.touches[0];
        startX = touch.clientX;
        startY = touch.clientY;

        // Visual progress indicator ring
        progressRing = document.createElement('div');
        progressRing.className = 'absolute right-2 top-2 pointer-events-none w-4 h-4 rounded-full border-2 border-amber-400 border-t-transparent animate-spin';
        el.appendChild(progressRing);

        // Timer 1: 500ms for Detail Modal
        touchTimerShort = setTimeout(() => {
          if (progressRing && progressRing.parentNode) progressRing.parentNode.removeChild(progressRing);
          openPinDetailsModalById(category, idx);
        }, 500);

        // Timer 2: 1200ms for Reorder Mode
        touchTimerLong = setTimeout(() => {
          clearTimeout(touchTimerShort);
          if (progressRing && progressRing.parentNode) progressRing.parentNode.removeChild(progressRing);
          togglePinReorderMode(category);
          showDiceTopToast({
            icon: '📌',
            title: 'Reorder Mode Active',
            breakdown: 'Use the ▲ / ▼ buttons to reorder pinned items.',
            total: 'Reordering'
          });
        }, 1200);
      }, { passive: true });

      const clearAll = () => {
        if (touchTimerShort) clearTimeout(touchTimerShort);
        if (touchTimerLong) clearTimeout(touchTimerLong);
        if (progressRing && progressRing.parentNode) progressRing.parentNode.removeChild(progressRing);
      };

      el.addEventListener('touchmove', (e) => {
        const touch = e.touches[0];
        if (Math.abs(touch.clientX - startX) > 10 || Math.abs(touch.clientY - startY) > 10) {
          clearAll();
        }
      }, { passive: true });

      el.addEventListener('touchend', clearAll, { passive: true });
      el.addEventListener('touchcancel', clearAll, { passive: true });
    }

    function togglePinReorderMode(category) {
      window.combatPinReorderMode[category] = !window.combatPinReorderMode[category];
      renderCombatPins(category);
    }

    function movePinItem(category, idx, direction) {
      const pins = getPinsForDrawer(category);
      const targetIdx = idx + direction;
      if (targetIdx < 0 || targetIdx >= pins.length) return;
      const temp = pins[idx];
      pins[idx] = pins[targetIdx];
      pins[targetIdx] = temp;
      if (!character.combatPins) character.combatPins = {};
      character.combatPins[category] = pins;
      saveStateToStorage(true);
      renderCombatPins(category);
    }

    function onPinCardClick(event, category, idx) {
      openPinDetailsModalById(category, idx);
    }

    function executePinAction(category, idx) {
      const pins = getPinsForDrawer(category);
      const pin = pins[idx] || character.combatPins?.[category]?.[idx];
      if (!pin) return;

      if (pin.sourceType === 'Maneuver' || pin.sourceType === 'Stance') {
        const mod = (character.tacticalRiders || []).find(m => m.name.toLowerCase() === pin.name.toLowerCase());
        if (mod) {
          mod.active = !mod.active;
          const rollBlk = getRiderRollBlock(mod);
          showDiceTopToast({
            icon: '⚡',
            title: `${pin.name} ${mod.active ? 'Added to' : 'Removed from'} Rotation`,
            breakdown: `Damage: ${rollBlk.dice || '-'} (${rollBlk.dmgType || ''})`,
            total: mod.active ? 'Active' : 'Passive'
          });
        } else {
          const formula = pin.badge || (typeof findDiceExpression === 'function' ? findDiceExpression(pin.desc) : '');
          if (formula && typeof rollSpellOrManeuverFormula === 'function') {
            rollSpellOrManeuverFormula(formula, `${pin.name} Damage`);
          } else {
            showDiceTopToast({
              icon: '⚡',
              title: `${pin.name} Readied`,
              breakdown: pin.desc || '',
              total: 'Ready'
            });
          }
        }
        saveStateToStorage(false);
        renderAll();
      } else if (pin.sourceType === 'Spell') {
        const cl = typeof getEffectiveSpellCasterLevel === 'function' ? getEffectiveSpellCasterLevel(pin) : (Number(character?.level) || 1);
        if (typeof window.handleBuffSpellCast === 'function' && window.handleBuffSpellCast(pin, cl, 'Pinned Spell Cast', '🔮')) {
          return;
        }
        const formula = pin.badge || (typeof findDiceExpression === 'function' ? findDiceExpression(pin.desc) : '');
        if (formula && typeof rollSpellOrManeuverFormula === 'function') {
          rollSpellOrManeuverFormula(formula, `${pin.name} Effect`, pin);
        } else {
          showDiceTopToast({
            icon: '🔮',
            title: `${pin.name} Readied`,
            breakdown: pin.desc || 'Spell readied.',
            total: 'Spell'
          });
        }
      } else if (pin.sourceType === 'Consumable' || pin.autoType === 'belt_item') {
        consumeCockpitItem(encodeURIComponent(pin.name));
      } else if (pin.sourceType === 'Skill') {
        rollCombatSkill(pin.name);
      } else {
        toggleCombatPinActive(category, idx);
      }
    }

    // --- TOGGLE PIN ACTIVE STATE (FOR FEATS & SPECIAL ABILITIES & BUFFS) ---
    function toggleCombatPinActive(category, idx) {
      const pins = getPinsForDrawer(category);
      const pin = pins[idx] || character.combatPins?.[category]?.[idx];
      if (!pin) return;

      pin.active = !pin.active;
      if (!character.tactical) character.tactical = {};
      if (!character.tactical.activeSpellModifiers) character.tactical.activeSpellModifiers = {};
      character.tactical.activeSpellModifiers[pin.name] = pin.active;
      character.tactical.activeSpellModifiers[`pin_${pin.name.replace(/\s+/g, '_')}`] = pin.active;
      character.tactical.activeSpellModifiers[`pin_${pin.name.toLowerCase().trim()}`] = pin.active;

      syncPinWithActiveModifiers(pin);
      saveStateToStorage(false);
      renderAll();

      showDiceTopToast({
        icon: '⚡',
        title: `${pin.name} ${pin.active ? 'Activated' : 'Deactivated'}`,
        breakdown: pin.active ? (pin.desc || 'Bonus included in combat rotation.') : 'Modifier deactivated.',
        total: pin.active ? 'Active' : 'Passive'
      });
    }

    function syncPinWithActiveModifiers(pin) {
      if (!character.tacticalRiders) character.tacticalRiders = [];
      const cleanName = String(pin.name).replace(/^[🌟🎖️⚔️⚠️🔮💪🧬✨\s]+(\[.*?\])?\s*/, '').trim();
      const lower = cleanName.toLowerCase();

      const pinNameLower = (pin.name || '').toLowerCase();
      let mod = (character.tacticalRiders || []).find(m => m && m.name && (m.name.toLowerCase() === lower || m.name.toLowerCase() === pinNameLower));

      if (pin.active) {
        if (!mod) {
          let bAtk = 0;
          let bDmg = 0;
          let bType = 'Enhancement';
          let dice = '';

          // Enhance Arrow (+1, +2, +3, +4, +5)
          const enhanceMatch = lower.match(/enhance arrow\s*\+(\d+)/i) || (lower.includes('enhance arrow') ? [null, '1'] : null);
          if (enhanceMatch) {
            const val = parseInt(enhanceMatch[1]) || 1;
            bAtk = val;
            bDmg = val;
            bType = 'Enhancement';
          } else if (lower.includes('point blank shot')) {
            bAtk = 1;
            bDmg = 1;
            bType = 'Untyped';
          } else {
            // General parser for +N bonus in name or description
            const plusMatch = (pin.name + ' ' + (pin.desc || '')).match(/\+(\d+)\s*(attack|damage|enhancement|bonus)/i);
            if (plusMatch) {
              const val = parseInt(plusMatch[1]) || 1;
              bAtk = val;
              bDmg = val;
            }
            const diceMatch = (pin.name + ' ' + (pin.desc || '')).match(/(\d+d\d+)/i);
            if (diceMatch) {
              dice = diceMatch[1];
            }
          }

          const riderEffects = [];
          if (bAtk !== 0) {
            riderEffects.push({ type: 'stat', targets: ['attack.all'], mode: 'flat', value: bAtk, btype: bType });
          }
          if (bDmg !== 0) {
            riderEffects.push({ type: 'stat', targets: ['damage.all'], mode: 'flat', value: bDmg, btype: bType });
          }
          if (dice) {
            riderEffects.push({ type: 'roll', kind: 'Damage', dice: dice, dmgType: 'Damage' });
          }

          mod = {
            id: `rider-${cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
            schemaVersion: 3,
            name: cleanName,
            source: pin.sourceType || 'Feat',
            combatScope: 'both',
            riderType: 'Rider',
            active: true,
            notes: pin.desc || '',
            effects: riderEffects
          };
          character.tacticalRiders.push(mod);
        } else {
          mod.active = true;
        }
      } else {
        if (mod) {
          mod.active = false;
        }
      }
    }

    function toggleFeatPinActiveState(featName) {
      if (!character || !character.combatPins || !featName) return;
      const cleanTarget = String(featName).replace(/^[🌟🎖️⚔️⚠️🔮💪🧬✨\s]+(\[.*?\])?\s*/, '').trim().toLowerCase();

      let foundPin = null;
      let foundCategory = null;
      ['offense_melee', 'offense_ranged', 'offense_spell', 'spell_control', 'spell_support', 'defense', 'offense'].forEach(cat => {
        const list = character.combatPins[cat] || [];
        const p = list.find(item => {
          const pName = (item.name || '').toLowerCase().trim();
          const pClean = pName.replace(/^[🌟🎖️⚔️⚠️🔮💪🧬✨\s]+(\[.*?\])?\s*/, '').trim();
          return pName === cleanTarget || pClean === cleanTarget;
        });
        if (p) {
          foundPin = p;
          foundCategory = cat;
        }
      });

      if (foundPin) {
        toggleCombatPinActive(foundCategory, character.combatPins[foundCategory].indexOf(foundPin));
      }
    }

    // --- PIN DETAILS MODAL ---
    let _currentPinModalUnpinAction = null;
    function openPinDetailsModalById(category, idx) {
      const pins = getPinsForDrawer(category);
      const pin = pins[idx] || character.combatPins?.[category]?.[idx];
      if (!pin) return;
      const modal = document.getElementById('modal-pin-details');
      if (!modal) return;

      window.currentActivePinModal = { category, idx, name: pin.name };

      document.getElementById('pin-modal-title').textContent = pin.name;
      const typeLabel = pin.autoType 
        ? (pin.autoType === 'readied_maneuver' ? 'Readied Maneuver' : (pin.autoType === 'known_stance' ? 'Known Stance' : (pin.autoType === 'belt_item' ? 'Belt Item' : (pin.autoType === 'equipped_item' ? 'Equipped Active Item' : pin.sourceType))))
        : (pin.sourceType || 'Combat Item');
      document.getElementById('pin-modal-type-badge').textContent = typeLabel;
      document.getElementById('pin-modal-action-badge').textContent = pin.action || 'Standard Action';
      document.getElementById('pin-modal-desc').textContent = pin.desc || 'No description available.';

      const drawerSelect = document.getElementById('pin-modal-drawer-select');
      if (drawerSelect) {
        drawerSelect.value = pin.pinTarget || 'auto';
      }

      const unpinBtn = document.getElementById('pin-modal-unpin-btn');
      if (unpinBtn) {
        unpinBtn.dataset.action = 'combat:unpin-modal-confirm';
        if (pin.autoType === 'readied_maneuver') {
          unpinBtn.textContent = 'Unready Maneuver';
          _currentPinModalUnpinAction = () => {
            toggleManeuverReadied(escape(pin.name));
            closePinDetailsModal();
          };
        } else if (pin.autoType === 'belt_item') {
          unpinBtn.textContent = 'Remove from Belt';
          _currentPinModalUnpinAction = () => {
            const bItem = (character.gearPool || []).find(g => (g.name || '').toLowerCase() === (pin.name || '').toLowerCase() && g.isBelt);
            if (bItem) togglePoolBelt(bItem.id);
            closePinDetailsModal();
          };
        } else if (pin.autoType === 'known_stance') {
          unpinBtn.textContent = 'Stance (Known)';
          _currentPinModalUnpinAction = () => {
            closePinDetailsModal();
            showDiceTopToast({
              icon: '🥋',
              title: 'Known Stance',
              breakdown: `${pin.name} is one of your known stances. Manage it in the Maneuvers tab.`,
              total: 'Info'
            });
          };
        } else if (pin.autoType === 'equipped_item') {
          unpinBtn.textContent = 'Item (Equipped)';
          _currentPinModalUnpinAction = () => {
            closePinDetailsModal();
            showDiceTopToast({
              icon: '✨',
              title: 'Equipped Item',
              breakdown: `"${pin.name}" is equipped in a body slot. Unequip it in the Body Slots tab.`,
              total: 'Info'
            });
          };
        } else {
          unpinBtn.textContent = 'Unpin';
          _currentPinModalUnpinAction = () => {
            removeCombatPinByName(pin.name);
            saveStateToStorage(true);
            closePinDetailsModal();
            renderAll();
            showDiceTopToast({
              icon: '📌',
              title: 'Unpinned',
              breakdown: `${pin.name} removed from the Combat Cockpit.`,
              total: 'Removed'
            });
          };
        }
      }

      modal.classList.remove('hidden');
    }

    function closePinDetailsModal() {
      const modal = document.getElementById('modal-pin-details');
      if (modal) modal.classList.add('hidden');
      window.currentActivePinModal = null;
    }

    // --- UNIVERSAL PINNING DIALOG (📌) ---
    function openPinCategoryPicker(item) {
      window.pendingCombatPinItem = item;
      const modal = document.getElementById('modal-pin-category-picker');
      if (!modal) return;
      const nameEl = document.getElementById('pin-picker-item-name');
      if (nameEl) nameEl.textContent = item.name;
      modal.classList.remove('hidden');
    }

    function closePinCategoryPicker() {
      const modal = document.getElementById('modal-pin-category-picker');
      if (modal) modal.classList.add('hidden');
      window.pendingCombatPinItem = null;
    }

    function confirmPinToCategory(category) {
      const item = window.pendingCombatPinItem;
      if (!item) return;

      if (!character.combatPins) character.combatPins = { offense_melee: [], offense_ranged: [], offense_spell: [], spell_control: [], spell_support: [], defense: [] };

      // Check if already pinned: if clicked on same category, remove it; otherwise set/move it
      const allPins = getAllCombatPins();
      const existing = allPins.find(p => (p.name || '').toLowerCase().trim() === item.name.toLowerCase().trim());

      removeCombatPinByName(item.name);

      const targetCategory = category === 'auto' ? resolvePinTarget(item) : category;
      const pinTargetSetting = category; // 'auto', 'offense_melee', 'offense_ranged', 'offense_spell', 'spell_control', 'spell_support', or 'defense'

      if (!character.combatPins[targetCategory]) character.combatPins[targetCategory] = [];

      character.combatPins[targetCategory].push({
        id: 'pin_' + Date.now(),
        name: item.name,
        pinTarget: pinTargetSetting,
        sourceType: item.type || item.sourceType || 'Item',
        action: item.action || 'Standard',
        badge: item.badge || item.damageDice || item.dice || item.benefit?.slice(0, 16) || '',
        desc: item.desc || item.benefit || item.description || ''
      });

      const labelMap = {
        auto: '🎯 Auto (Rule Engine)',
        offense_spell: '⚔️ Spell: Offense',
        spell_control: '🕸️ Spell: Control',
        spell_support: '✨ Spell: Support',
        offense_melee: '⚔️ Physical: Melee',
        offense_ranged: '🏹 Physical: Ranged',
        defense: '🛡️ Physical: Defense'
      };

      showDiceTopToast({
        icon: '📌',
        title: 'Pinned to Cockpit!',
        breakdown: `"${item.name}" pinned to ${labelMap[category] || category}.`,
        total: 'Added'
      });

      saveStateToStorage(true);
      closePinCategoryPicker();
      renderAll();
      if (typeof updateFeatModalPinButton === 'function') updateFeatModalPinButton();
    }

    function getPinToastIconSvg(category) {
      const cat = (category || '').toLowerCase();
      if (cat === 'offense_melee') {
        return `<svg class="w-6 h-6 text-rose-400 fill-current drop-shadow-[0_0_8px_rgba(244,63,94,0.7)]" viewBox="0 0 24 24"><path d="M16 3a1 1 0 0 1 .117 1.993L16 5v4.586l1.707 1.707a1 1 0 0 1 .286.602L18 12a1 1 0 0 1-.883.993L17 13h-4v7a1 1 0 0 1-1.993.117L11 20v-7H7a1 1 0 0 1-.993-.883L6 12a1 1 0 0 1 .206-.602L7.914 9.68l.086-.094V5a1 1 0 0 1-.117-1.993L8 3h8z"/></svg>`;
      } else if (cat === 'offense_ranged') {
        return `<svg class="w-6 h-6 text-amber-400 fill-current drop-shadow-[0_0_8px_rgba(245,158,11,0.7)]" viewBox="0 0 24 24"><path d="M16 3a1 1 0 0 1 .117 1.993L16 5v4.586l1.707 1.707a1 1 0 0 1 .286.602L18 12a1 1 0 0 1-.883.993L17 13h-4v7a1 1 0 0 1-1.993.117L11 20v-7H7a1 1 0 0 1-.993-.883L6 12a1 1 0 0 1 .206-.602L7.914 9.68l.086-.094V5a1 1 0 0 1-.117-1.993L8 3h8z"/></svg>`;
      } else if (cat === 'offense_spell') {
        return `<svg class="w-6 h-6 text-purple-400 fill-current drop-shadow-[0_0_8px_rgba(168,85,247,0.7)]" viewBox="0 0 24 24"><path d="M16 3a1 1 0 0 1 .117 1.993L16 5v4.586l1.707 1.707a1 1 0 0 1 .286.602L18 12a1 1 0 0 1-.883.993L17 13h-4v7a1 1 0 0 1-1.993.117L11 20v-7H7a1 1 0 0 1-.993-.883L6 12a1 1 0 0 1 .206-.602L7.914 9.68l.086-.094V5a1 1 0 0 1-.117-1.993L8 3h8z"/></svg>`;
      } else if (cat === 'spell_control') {
        return `<svg class="w-6 h-6 text-amber-400 fill-current drop-shadow-[0_0_8px_rgba(245,158,11,0.7)]" viewBox="0 0 24 24"><path d="M16 3a1 1 0 0 1 .117 1.993L16 5v4.586l1.707 1.707a1 1 0 0 1 .286.602L18 12a1 1 0 0 1-.883.993L17 13h-4v7a1 1 0 0 1-1.993.117L11 20v-7H7a1 1 0 0 1-.993-.883L6 12a1 1 0 0 1 .206-.602L7.914 9.68l.086-.094V5a1 1 0 0 1-.117-1.993L8 3h8z"/></svg>`;
      } else if (cat === 'spell_support') {
        return `<svg class="w-6 h-6 text-emerald-400 fill-current drop-shadow-[0_0_8px_rgba(16,185,129,0.7)]" viewBox="0 0 24 24"><path d="M16 3a1 1 0 0 1 .117 1.993L16 5v4.586l1.707 1.707a1 1 0 0 1 .286.602L18 12a1 1 0 0 1-.883.993L17 13h-4v7a1 1 0 0 1-1.993.117L11 20v-7H7a1 1 0 0 1-.993-.883L6 12a1 1 0 0 1 .206-.602L7.914 9.68l.086-.094V5a1 1 0 0 1-.117-1.993L8 3h8z"/></svg>`;
      } else if (cat === 'defense') {
        return `<svg class="w-6 h-6 text-indigo-400 fill-current drop-shadow-[0_0_8px_rgba(99,102,241,0.7)]" viewBox="0 0 24 24"><path d="M16 3a1 1 0 0 1 .117 1.993L16 5v4.586l1.707 1.707a1 1 0 0 1 .286.602L18 12a1 1 0 0 1-.883.993L17 13h-4v7a1 1 0 0 1-1.993.117L11 20v-7H7a1 1 0 0 1-.993-.883L6 12a1 1 0 0 1 .206-.602L7.914 9.68l.086-.094V5a1 1 0 0 1-.117-1.993L8 3h8z"/></svg>`;
      }
      return `<svg class="w-6 h-6 text-amber-400 fill-current drop-shadow-[0_0_8px_rgba(245,158,11,0.7)]" viewBox="0 0 24 24"><path d="M16 3a1 1 0 0 1 .117 1.993L16 5v4.586l1.707 1.707a1 1 0 0 1 .286.602L18 12a1 1 0 0 1-.883.993L17 13h-4v7a1 1 0 0 1-1.993.117L11 20v-7H7a1 1 0 0 1-.993-.883L6 12a1 1 0 0 1 .206-.602L7.914 9.68l.086-.094V5a1 1 0 0 1-.117-1.993L8 3h8z"/></svg>`;
    }

    function formatActionShort(action) {
      if (!action) return 'Std';
      const a = String(action).trim();
      if (/^standard/i.test(a)) return 'Std';
      if (/^swift/i.test(a)) return 'Swift';
      if (/^immediate/i.test(a)) return 'Immed';
      if (/^full/i.test(a)) return 'Full';
      if (/^move/i.test(a)) return 'Move';
      if (/^free/i.test(a)) return 'Free';
      return a.replace(/Action/i, '').trim() || a;
    }

    function getUniversalPinButtonHtml(item, options = {}) {
      if (!character) return '';
      if (!character.combatPins) character.combatPins = { offense_melee: [], offense_ranged: [], offense_spell: [], spell_control: [], spell_support: [], defense: [] };
      const itemName = item.name || '';
      const cleanName = itemName.trim().toLowerCase();

      let category = null;
      const allPins = getAllCombatPins();
      const match = allPins.find(p => (p.name || '').trim().toLowerCase() === cleanName);
      if (match) {
        category = resolvePinTarget(match);
      }

      const isPinned = category !== null;

      let colorClasses = '';
      let tooltip = '';
      let iconSvg = '';

      if (category === 'offense_melee') {
        colorClasses = 'bg-rose-950/80 text-rose-300 border-rose-500/80 shadow-[0_0_8px_rgba(244,63,94,0.45)] hover:bg-rose-900 hover:border-rose-400 ring-1 ring-rose-500/40';
        tooltip = `📌 Combat Cockpit: Pinned to MELEE Drawer (${itemName}) - Click to unpin`;
        iconSvg = `<svg class="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24"><path d="M16 3a1 1 0 0 1 .117 1.993L16 5v4.586l1.707 1.707a1 1 0 0 1 .286.602L18 12a1 1 0 0 1-.883.993L17 13h-4v7a1 1 0 0 1-1.993.117L11 20v-7H7a1 1 0 0 1-.993-.883L6 12a1 1 0 0 1 .206-.602L7.914 9.68l.086-.094V5a1 1 0 0 1-.117-1.993L8 3h8z"/></svg>`;
      } else if (category === 'offense_ranged') {
        colorClasses = 'bg-amber-950/80 text-amber-300 border-amber-500/80 shadow-[0_0_8px_rgba(245,158,11,0.45)] hover:bg-amber-900 hover:border-amber-400 ring-1 ring-amber-500/40';
        tooltip = `📌 Combat Cockpit: Pinned to RANGED Drawer (${itemName}) - Click to unpin`;
        iconSvg = `<svg class="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24"><path d="M16 3a1 1 0 0 1 .117 1.993L16 5v4.586l1.707 1.707a1 1 0 0 1 .286.602L18 12a1 1 0 0 1-.883.993L17 13h-4v7a1 1 0 0 1-1.993.117L11 20v-7H7a1 1 0 0 1-.993-.883L6 12a1 1 0 0 1 .206-.602L7.914 9.68l.086-.094V5a1 1 0 0 1-.117-1.993L8 3h8z"/></svg>`;
      } else if (category === 'offense_spell') {
        colorClasses = 'bg-purple-950/80 text-purple-300 border-purple-500/80 shadow-[0_0_8px_rgba(168,85,247,0.45)] hover:bg-purple-900 hover:border-purple-400 ring-1 ring-purple-500/40';
        tooltip = `📌 Combat Cockpit: Pinned to SPELL OFFENSE Drawer (${itemName}) - Click to unpin`;
        iconSvg = `<svg class="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24"><path d="M16 3a1 1 0 0 1 .117 1.993L16 5v4.586l1.707 1.707a1 1 0 0 1 .286.602L18 12a1 1 0 0 1-.883.993L17 13h-4v7a1 1 0 0 1-1.993.117L11 20v-7H7a1 1 0 0 1-.993-.883L6 12a1 1 0 0 1 .206-.602L7.914 9.68l.086-.094V5a1 1 0 0 1-.117-1.993L8 3h8z"/></svg>`;
      } else if (category === 'spell_control') {
        colorClasses = 'bg-amber-950/80 text-amber-300 border-amber-500/80 shadow-[0_0_8px_rgba(245,158,11,0.45)] hover:bg-amber-900 hover:border-amber-400 ring-1 ring-amber-500/40';
        tooltip = `📌 Combat Cockpit: Pinned to SPELL CONTROL Drawer (${itemName}) - Click to unpin`;
        iconSvg = `<svg class="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24"><path d="M16 3a1 1 0 0 1 .117 1.993L16 5v4.586l1.707 1.707a1 1 0 0 1 .286.602L18 12a1 1 0 0 1-.883.993L17 13h-4v7a1 1 0 0 1-1.993.117L11 20v-7H7a1 1 0 0 1-.993-.883L6 12a1 1 0 0 1 .206-.602L7.914 9.68l.086-.094V5a1 1 0 0 1-.117-1.993L8 3h8z"/></svg>`;
      } else if (category === 'spell_support') {
        colorClasses = 'bg-emerald-950/80 text-emerald-300 border-emerald-500/80 shadow-[0_0_8px_rgba(16,185,129,0.45)] hover:bg-emerald-900 hover:border-emerald-400 ring-1 ring-emerald-500/40';
        tooltip = `📌 Combat Cockpit: Pinned to SPELL SUPPORT Drawer (${itemName}) - Click to unpin`;
        iconSvg = `<svg class="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24"><path d="M16 3a1 1 0 0 1 .117 1.993L16 5v4.586l1.707 1.707a1 1 0 0 1 .286.602L18 12a1 1 0 0 1-.883.993L17 13h-4v7a1 1 0 0 1-1.993.117L11 20v-7H7a1 1 0 0 1-.993-.883L6 12a1 1 0 0 1 .206-.602L7.914 9.68l.086-.094V5a1 1 0 0 1-.117-1.993L8 3h8z"/></svg>`;
      } else if (category === 'defense') {
        colorClasses = 'bg-indigo-950/80 text-indigo-300 border-indigo-500/80 shadow-[0_0_8px_rgba(99,102,241,0.45)] hover:bg-indigo-900 hover:border-indigo-400 ring-1 ring-indigo-500/40';
        tooltip = `📌 Combat Cockpit: Pinned to DEFENSE Drawer (${itemName}) - Click to unpin`;
        iconSvg = `<svg class="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24"><path d="M16 3a1 1 0 0 1 .117 1.993L16 5v4.586l1.707 1.707a1 1 0 0 1 .286.602L18 12a1 1 0 0 1-.883.993L17 13h-4v7a1 1 0 0 1-1.993.117L11 20v-7H7a1 1 0 0 1-.993-.883L6 12a1 1 0 0 1 .206-.602L7.914 9.68l.086-.094V5a1 1 0 0 1-.117-1.993L8 3h8z"/></svg>`;
      } else if (category === 'combat_skills') {
        colorClasses = 'bg-sky-950/80 text-sky-300 border-sky-500/80 shadow-[0_0_8px_rgba(14,165,233,0.45)] hover:bg-sky-900 hover:border-sky-400 ring-1 ring-sky-500/40';
        tooltip = `📌 Combat Cockpit: Pinned to COMBAT SKILLS (${itemName}) - Click to unpin`;
        iconSvg = `<svg class="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24"><path d="M16 3a1 1 0 0 1 .117 1.993L16 5v4.586l1.707 1.707a1 1 0 0 1 .286.602L18 12a1 1 0 0 1-.883.993L17 13h-4v7a1 1 0 0 1-1.993.117L11 20v-7H7a1 1 0 0 1-.993-.883L6 12a1 1 0 0 1 .206-.602L7.914 9.68l.086-.094V5a1 1 0 0 1-.117-1.993L8 3h8z"/></svg>`;
      } else {
        colorClasses = 'bg-slate-900/50 text-slate-500 hover:text-slate-200 border-slate-700/60 hover:border-slate-500 opacity-35 hover:opacity-100 hover:bg-slate-800';
        tooltip = `📌 Pin to Combat Cockpit (${itemName})`;
        iconSvg = `<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="17" x2="12" y2="22"></line><path d="M5 17h14v-1.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6h1a2 2 0 0 0 0-4H8a2 2 0 0 0 0 4h1v4.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24Z"></path></svg>`;
      }

      const extraClass = options.extraClass || 'w-6 h-6';
      const attrPinName = String(itemName || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;');
      const attrPinType = String(item.type || item.sourceType || 'Item').replace(/&/g, '&amp;').replace(/"/g, '&quot;');
      const attrPinAction = String(item.action || 'Standard').replace(/&/g, '&amp;').replace(/"/g, '&quot;');
      const attrPinDesc = String(item.desc || item.benefit || item.notes || '').replace(/\r?\n/g, ' ').replace(/&/g, '&amp;').replace(/"/g, '&quot;');
      const attrPinBadge = String(item.badge || item.damageDice || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;');

      return `
        <button type="button" data-action="combat:toggle-universal-pin" data-pin-name="${attrPinName}" data-pin-type="${attrPinType}" data-pin-action="${attrPinAction}" data-pin-desc="${attrPinDesc}" data-pin-badge="${attrPinBadge}" class="${extraClass} inline-flex items-center justify-center rounded-lg border transition-all cursor-pointer shrink-0 ${colorClasses}" title="${UI.escapeAttr(tooltip)}">
          ${iconSvg}
        </button>
      `;
    }

    function toggleUniversalPin(item) {
      if (!character) return;
      if (!character.combatPins) character.combatPins = { offense_melee: [], offense_ranged: [], offense_spell: [], spell_control: [], spell_support: [], defense: [], combat_skills: [] };
      const allPins = getAllCombatPins();
      const match = allPins.find(p => (p.name || '').trim().toLowerCase() === (item.name || '').trim().toLowerCase());

      if (match) {
        removeCombatPinByName(item.name);
        saveStateToStorage(true);
        renderAll();
        showDiceTopToast({
          icon: '📌',
          title: 'Unpinned',
          breakdown: `"${item.name}" removed from cockpit.`,
          total: 'Removed'
        });
      } else if (item.type === 'Skill' || item.sourceType === 'Skill' || item.action === 'Check') {
        if (!Array.isArray(character.combatPins.combat_skills)) character.combatPins.combat_skills = [];
        character.combatPins.combat_skills.push({
          id: 'pin_' + Date.now(),
          name: item.name,
          pinTarget: 'combat_skills',
          sourceType: 'Skill',
          action: 'Check',
          badge: item.badge || '',
          desc: item.desc || `${item.name} skill check`
        });
        saveStateToStorage(true);
        renderAll();
        showDiceTopToast({
          icon: '🎯',
          title: 'Pinned to Combat Skills!',
          breakdown: `"${item.name}" added to 🎯 Combat Skills for 1-click d20 rolls.`,
          total: 'Added'
        });
      } else {
        openPinCategoryPicker(item);
      }
    }

    // ====================================================
    // [d20] DICE HUB: FREE DICE, FORMULA & ROLL HISTORY ENGINE
    // ====================================================
    window.activeDicePool = { 4: 0, 6: 0, 8: 0, 10: 0, 12: 0, 20: 0, 100: 0 };
    window.diceRollHistory = [];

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

    // Toast Color Palette Generator Based on Dice Color
    function getDiceColorPalette() {
      let diceColor = '#851316';
      try {
        if (typeof localStorage !== 'undefined') {
          diceColor = localStorage.getItem('dnd_dice_color') || '#851316';
        }
      } catch (e) { reportError('char_combat:getDiceColorPalette', e); }

      let r = 133, g = 19, b = 22; // default Ruby Red
      if (diceColor.startsWith('#') && diceColor.length >= 7) {
        r = parseInt(diceColor.slice(1, 3), 16) || 0;
        g = parseInt(diceColor.slice(3, 5), 16) || 0;
        b = parseInt(diceColor.slice(5, 7), 16) || 0;
      }

      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

      let textR, textG, textB;
      if (r < 40 && g < 40 && b < 40) {
        // Obsidian Black / Very dark: silvery light gray text
        textR = 226; textG = 232; textB = 240;
      } else if (lum > 0.65) {
        // Light color (ivory white, amber yellow, etc.): keep bright
        textR = Math.max(220, r);
        textG = Math.max(220, g);
        textB = Math.max(220, b);
      } else {
        // Dark / mid tones: lighten by 60% for vivid readability on dark backgrounds
        textR = Math.min(255, Math.round(r + (255 - r) * 0.60));
        textG = Math.min(255, Math.round(g + (255 - g) * 0.60));
        textB = Math.min(255, Math.round(b + (255 - b) * 0.60));
      }

      const accent = `rgb(${textR}, ${textG}, ${textB})`;
      const border = `rgba(${Math.max(50, r)}, ${Math.max(50, g)}, ${Math.max(50, b)}, 0.85)`;
      const glow = `0 10px 28px -5px rgba(0, 0, 0, 0.85), 0 0 24px rgba(${r}, ${g}, ${b}, 0.5)`;
      const iconBg = `linear-gradient(135deg, rgba(${r}, ${g}, ${b}, 0.35), rgba(${r}, ${g}, ${b}, 0.12))`;
      const iconBorder = `rgba(${Math.max(80, r)}, ${Math.max(80, g)}, ${Math.max(80, b)}, 0.65)`;
      const textShadow = `0 0 10px rgba(${r}, ${g}, ${b}, 0.65)`;

      return {
        hex: diceColor,
        r, g, b,
        lum,
        accent,
        border,
        glow,
        iconBg,
        iconBorder,
        textShadow
      };
    }

    /**
     * Plain-text notification (`info` | `success` | `warning` | `error`) rendered through the
     * shared top toast. The message is escaped and wraps instead of truncating.
     */
    function showToast(message, type = 'info', options = {}) {
      const kinds = {
        info: { title: 'Notice', icon: 'ℹ️' },
        success: { title: 'Done', icon: '✅' },
        warning: { title: 'Warning', icon: '⚠️' },
        error: { title: 'Error', icon: '❌' }
      };
      const kind = kinds[type] || kinds.info;
      const holder = document.createElement('div');
      holder.textContent = String(message == null ? '' : message);
      const urgent = type === 'warning' || type === 'error';
      return showDiceTopToast({
        title: options.title || kind.title,
        breakdown: holder.innerHTML,
        icon: kind.icon,
        wrap: true
      }, { stack: true, dismissMs: options.dismissMs || (urgent ? 6000 : 4000) });
    }

    function showDiceTopToast(entry, options = {}) {
      if (!entry) return null;
      if (typeof entry === 'string') {
        entry = { title: 'Notification', breakdown: entry, total: '' };
      }

      let container = document.getElementById('dice-top-toast-container');
      if (!container) {
        container = document.createElement('div');
        container.id = 'dice-top-toast-container';
        container.setAttribute('role', 'status');
        container.setAttribute('aria-live', 'polite');
        container.className = 'fixed top-4 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 pointer-events-none transition-all duration-300 sm:max-w-md w-max';
        container.style.zIndex = '10000';
        container.style.maxWidth = '94vw';
        document.body.appendChild(container);
      } else {
        container.classList.add('gap-2');
        container.style.zIndex = '10000';
      }

      const shouldStack = options.stack === true || entry.stack === true;
      const replaceId = options.replaceId || entry.replaceId;

      let replaceTarget = replaceId ? document.getElementById(replaceId) : null;
      if (replaceTarget && replaceTarget.parentNode !== container) {
        replaceTarget = null;
      }

      if (!shouldStack && !replaceTarget) {
        const items = container.querySelectorAll('.dice-toast-item');
        items.forEach(it => {
          if (it.id === 'action-economy-overuse-toast' && (Date.now() - (it._createdAt || 0) < 2500)) return;
          if (it._dismissTimer) clearTimeout(it._dismissTimer);
          it.remove();
        });
      } else if (shouldStack) {
        const items = container.querySelectorAll('.dice-toast-item');
        if (items.length >= 4) {
          const oldest = items[0];
          if (oldest._dismissTimer) clearTimeout(oldest._dismissTimer);
          oldest.remove();
        }
      }

      const palette = getDiceColorPalette();

      const hasActions = Array.isArray(entry.actions) && entry.actions.length > 0;

      const toast = document.createElement('div');
      const toastId = options.toastId || entry.toastId || (replaceId || 'dice-top-toast');
      toast.id = toastId;
      toast._createdAt = Date.now();
      toast.className = `dice-toast-item pointer-events-auto transform -translate-y-8 opacity-0 transition-all duration-150 ease-out bg-slate-900/95 rounded-2xl px-4 py-3 sm:px-5 sm:py-3.5 flex items-center gap-3 sm:gap-4 text-white sm:max-w-md w-full select-none ${hasActions ? 'cursor-default' : 'cursor-pointer'} shadow-xl`;
      toast.style.maxWidth = '94vw';
      toast.style.border = `2px solid ${palette.border}`;
      toast.style.boxShadow = palette.glow;
      if (!hasActions) {
        toast.title = 'Click to dismiss';
      }

      const isCrit = !!entry.isCrit;
      let defaultToastIcon = '\u26A1';
      if (!isCrit) {
        const str = ((entry.formula || '') + ' ' + (entry.title || '') + ' ' + (entry.breakdown || '')).toLowerCase();
        let dieType = '20';
        if (str.includes('d4')) dieType = '4';
        else if (str.includes('d6')) dieType = '6';
        else if (str.includes('d8')) dieType = '8';
        else if (str.includes('d100')) dieType = '100';
        else if (str.includes('d10')) dieType = '10';
        else if (str.includes('d12')) dieType = '12';
        else if (str.includes('d20')) dieType = '20';

        defaultToastIcon = getDiceIconSvg(dieType, 'w-6 h-6');
      }

      // Auto-detect pin category if not explicitly provided
      if (!entry.pinCategory && (entry.icon === '📌' || String(entry.icon || '').includes('M16 3a1 1 0 0 1'))) {
        const text = ((entry.title || '') + ' ' + (entry.breakdown || '')).toLowerCase();
        if (text.includes('offense')) entry.pinCategory = 'offense';
        else if (text.includes('defense')) entry.pinCategory = 'defense';
      }

      let icon = entry.icon;
      if (entry.pinCategory || entry.icon === '📌') {
        icon = getPinToastIconSvg(entry.pinCategory);
      } else if (!icon) {
        icon = defaultToastIcon;
      }

      let iconBoxStyle = `background: ${palette.iconBg}; border: 1px solid ${palette.iconBorder};`;
      let titleColor = palette.accent;
      if (entry.pinCategory === 'offense') {
        iconBoxStyle = 'background: rgba(76, 5, 25, 0.85); border: 1px solid rgba(244, 63, 94, 0.8); box-shadow: 0 0 12px rgba(244, 63, 94, 0.4);';
        titleColor = '#fb7185';
      } else if (entry.pinCategory === 'defense') {
        iconBoxStyle = 'background: rgba(30, 27, 75, 0.85); border: 1px solid rgba(99, 102, 241, 0.8); box-shadow: 0 0 12px rgba(99, 102, 241, 0.4);';
        titleColor = '#818cf8';
      }

      const title = entry.title || 'Dice Roll';
      const breakdown = entry.breakdown || entry.formula || '';
      const totalRaw = entry.total !== undefined ? String(entry.total).trim() : '';

      let formattedTotal = '';
      if (totalRaw !== '') {
        if (totalRaw.startsWith('=') || totalRaw.startsWith('+') || totalRaw.startsWith('-') || isNaN(Number(totalRaw))) {
          formattedTotal = totalRaw;
        } else {
          formattedTotal = `= ${totalRaw}`;
        }
      }

      toast.innerHTML = `
        <div class="w-10 h-10 rounded-xl flex items-center justify-center text-xl shrink-0 shadow-inner" style="${iconBoxStyle}">
          ${icon}
        </div>
        <div class="flex flex-col min-w-0 flex-1 pr-1">
          <div class="text-sm font-black truncate flex items-center gap-1.5" style="color: ${titleColor};">
            <span class="truncate">${title}</span>
            ${isCrit ? '<span class="text-[10px] bg-red-600 text-white px-1.5 py-0.5 rounded font-black shrink-0 animate-pulse">CRITICAL!</span>' : ''}
          </div>
          <div class="text-xs text-slate-300 font-mono ${entry.wrap ? '' : 'truncate'}"${entry.wrap ? ' style="white-space: normal; overflow-wrap: anywhere;"' : ''} title="${breakdown.replace(/"/g, '&quot;')}">
            ${breakdown}
          </div>
          ${hasActions ? `<div id="dice-toast-actions-bar" class="flex flex-wrap items-center gap-1.5 mt-2 pt-1.5 border-t border-slate-700/80"></div>` : ''}
        </div>
        ${formattedTotal ? `
        <div class="shrink-0 flex items-center pl-3 border-l border-slate-700/80">
          <div class="text-xl sm:text-2xl font-extrabold font-mono" style="color: ${palette.accent}; text-shadow: ${palette.textShadow};">
            ${formattedTotal}
          </div>
        </div>
        ` : ''}
      `;

      let cleanupOutsideClick = null;
      if (hasActions) {
        const actionsBar = toast.querySelector('#dice-toast-actions-bar');
        if (actionsBar) {
          entry.actions.forEach(act => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = (act.className || 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-800 hover:bg-emerald-700 text-white border border-emerald-500 transition shadow cursor-pointer') + ' touch-manipulation active:scale-95';
            btn.innerHTML = act.label || 'Apply';
            btn.addEventListener('click', (ev) => {
              ev.stopPropagation();
              if (toast._dismissTimer) clearTimeout(toast._dismissTimer);
              if (typeof cleanupOutsideClick === 'function') {
                cleanupOutsideClick();
                cleanupOutsideClick = null;
              }
              toast.classList.remove('translate-y-0', 'opacity-100');
              toast.classList.add('-translate-y-6', 'opacity-0');
              setTimeout(() => {
                if (toast.parentNode) toast.remove();
              }, 200);
              const fn = act && act['onClick'];
              if (typeof fn === 'function') {
                try {
                  fn();
                } catch (err) {
                  console.error('Error executing toast action:', err);
                }
              }
            });
            actionsBar.appendChild(btn);
          });
        }
      }

      // Click to dismiss immediately (only for informational toasts without action buttons)
      if (!hasActions) {
        toast.addEventListener('click', () => {
          if (toast._dismissTimer) clearTimeout(toast._dismissTimer);
          toast.classList.remove('translate-y-0', 'opacity-100');
          toast.classList.add('-translate-y-6', 'opacity-0');
          setTimeout(() => {
            if (toast.parentNode) toast.remove();
          }, 300);
        });
      }

      if (replaceTarget) {
        if (replaceTarget._dismissTimer) clearTimeout(replaceTarget._dismissTimer);
        container.replaceChild(toast, replaceTarget);
      } else {
        container.appendChild(toast);
      }

      // Trigger slide down (single rAF after forced reflow for instant visual feedback)
      void toast.offsetHeight;
      requestAnimationFrame(() => {
        toast.classList.remove('-translate-y-8', 'opacity-0');
        toast.classList.add('translate-y-0', 'opacity-100');
      });

      // Auto dismiss (30s for interactive decision toasts, 3.5s for standard notifications)
      if (options.autoDismiss !== false) {
        const dismissMs = options.dismissMs || (hasActions ? 30000 : 3500);
        toast._dismissTimer = setTimeout(() => {
          if (hasActions && typeof entry.onCancel === 'function') {
            try { entry.onCancel(); } catch (err) { reportError('char_combat:showDiceTopToast', err); }
          }
          toast.classList.remove('translate-y-0', 'opacity-100');
          toast.classList.add('-translate-y-6', 'opacity-0');
          setTimeout(() => {
            if (toast.parentNode) toast.remove();
          }, 350);
        }, dismissMs);
      }

      // Dismiss and treat as unspent when clicking outside interactive decision toasts
      if (hasActions) {
        const onOutsideClick = (e) => {
          if (!toast.parentNode) {
            document.removeEventListener('click', onOutsideClick);
            return;
          }
          if (e.target && e.target.closest && e.target.closest('#' + toast.id)) return;
          document.removeEventListener('click', onOutsideClick);
          cleanupOutsideClick = null;
          if (toast._dismissTimer) clearTimeout(toast._dismissTimer);
          if (typeof entry.onCancel === 'function') {
            try { entry.onCancel(); } catch (err) { reportError('char_combat:onOutsideClick', err); }
          }
          toast.classList.remove('translate-y-0', 'opacity-100');
          toast.classList.add('-translate-y-6', 'opacity-0');
          setTimeout(() => {
            if (toast.parentNode) toast.remove();
          }, 300);
        };
        cleanupOutsideClick = () => {
          document.removeEventListener('click', onOutsideClick);
        };
        setTimeout(() => {
          document.addEventListener('click', onOutsideClick);
        }, 80);
      }

      return toast;
    }
    window.showDiceTopToast = showDiceTopToast;

    function addDiceHistoryEntry(entry) {
      if (!Array.isArray(window.diceRollHistory)) {
        loadDiceHistory();
      }
      let detectedHistoryIcon = '⚡';
      if (!entry.isCrit) {
        const str = ((entry.formula || '') + ' ' + (entry.title || '') + ' ' + (entry.breakdown || '')).toLowerCase();
        let dieType = '20';
        if (str.includes('d4')) dieType = '4';
        else if (str.includes('d6')) dieType = '6';
        else if (str.includes('d8')) dieType = '8';
        else if (str.includes('d100')) dieType = '100';
        else if (str.includes('d10')) dieType = '10';
        else if (str.includes('d12')) dieType = '12';
        else if (str.includes('d20')) dieType = '20';

        let colorCls = 'text-amber-400';
        if (dieType === '4') colorCls = 'text-emerald-400';
        else if (dieType === '6') colorCls = 'text-sky-400';
        else if (dieType === '8') colorCls = 'text-indigo-400';
        else if (dieType === '10') colorCls = 'text-purple-400';
        else if (dieType === '12') colorCls = 'text-rose-400';
        else if (dieType === '100') colorCls = 'text-teal-400';
        detectedHistoryIcon = getDiceIconSvg(dieType, `w-4 h-4 ${colorCls}`);
      }

      const record = {
        id: 'roll_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
        timestamp: entry.timestamp || new Date().toLocaleTimeString('tr-TR'),
        title: entry.title || 'Dice Roll',
        formula: entry.formula || '',
        breakdown: entry.breakdown || '',
        total: entry.total !== undefined ? entry.total : 0,
        isCrit: !!entry.isCrit,
        critDamage: entry.critDamage || null,
        critInfo: entry.critInfo || '',
        icon: entry.icon || detectedHistoryIcon
      };
      window.diceRollHistory.unshift(record);
      if (window.diceRollHistory.length > 100) {
        window.diceRollHistory = window.diceRollHistory.slice(0, 100);
      }
      _scheduleDiceHistoryPersist();

      updateLastResultCard(record);
      _prependDiceHistoryRow(record);
      showDiceTopToast(record);
    }

    let _diceHistorySaveTimer = null;
    let _diceHistoryFlushBound = false;
    function _flushDiceHistoryPersist() {
      if (_diceHistorySaveTimer) {
        clearTimeout(_diceHistorySaveTimer);
        _diceHistorySaveTimer = null;
      } else {
        return;
      }
      try {
        localStorage.setItem('dnd_dice_history', JSON.stringify(window.diceRollHistory || []));
      } catch (e) { reportError('char_combat:addDiceHistoryEntry', e); }
    }
    function _scheduleDiceHistoryPersist() {
      if (_diceHistorySaveTimer) clearTimeout(_diceHistorySaveTimer);
      _diceHistorySaveTimer = setTimeout(_flushDiceHistoryPersist, 300);
    }
    if (typeof window !== 'undefined' && !_diceHistoryFlushBound) {
      _diceHistoryFlushBound = true;
      window.addEventListener('beforeunload', _flushDiceHistoryPersist);
      window.addEventListener('pagehide', _flushDiceHistoryPersist);
    }

    async function clearDiceHistory() {
      if (!(await DnDUI.confirm('Are you sure you want to clear the entire roll history?', { tone: 'danger' }))) return;
      window.diceRollHistory = [];
      try {
        localStorage.removeItem('dnd_dice_history');
      } catch (e) { reportError('char_combat:clearDiceHistory', e); }
      renderDiceHistory();
    }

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

        if (dieType === '100') {
          iconEl.style.color = '';
          iconEl.innerHTML = getDiceIconSvg('100', 'w-7 h-7 inline-block text-teal-300');
        } else if (dieType === '20') {
          iconEl.style.color = '';
          iconEl.innerHTML = getDiceIconSvg(20, 'w-7 h-7 inline-block text-amber-300');
        } else {
          let colorCls = 'text-amber-300';
          if (dieType === '4') colorCls = 'text-emerald-300';
          else if (dieType === '6') colorCls = 'text-sky-300';
          else if (dieType === '8') colorCls = 'text-indigo-300';
          else if (dieType === '10') colorCls = 'text-purple-300';
          else if (dieType === '12') colorCls = 'text-rose-300';
          iconEl.style.color = '';
          iconEl.innerHTML = getDiceIconSvg(dieType, `w-7 h-7 inline-block ${colorCls}`);
        }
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

    function _buildDiceHistoryRowHtml(item) {
      const critClass = item.isCrit ? 'border-rose-500/70 bg-rose-950/20' : 'border-slate-800 bg-slate-900/60 hover:bg-slate-900';
      const critBadge = item.isCrit
        ? `<span class="badge bg-rose-600 text-white font-black text-[10px] animate-pulse">⚡ CRITICAL ${item.critDamage ? '(' + item.critDamage + ' Dmg)' : ''}</span>`
        : '';

      return `
        <div data-dice-history-row="1" class="p-2.5 sm:p-3 rounded-xl border ${critClass} flex flex-wrap items-center justify-between gap-2.5 transition">
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-2 flex-wrap">
              <span class="text-xs font-bold text-white">${UI.escapeHtml(item.title)}</span>
              <span class="text-[10px] text-slate-400 font-mono">${item.timestamp}</span>
              ${critBadge}
            </div>
            <div class="text-[11px] text-slate-300 font-mono mt-0.5 break-words">
              ${item.formula ? `<span class="text-amber-400 font-bold">${item.formula}</span> ➔ ` : ''}${item.breakdown}
            </div>
          </div>
          <div class="flex items-center gap-2.5 shrink-0">
            <div class="text-right">
              <div class="text-lg md:text-xl font-black ${item.isCrit ? 'text-rose-400' : 'text-amber-400'} font-mono leading-none">
                ${item.total}
              </div>
            </div>
            ${item.formula ? `
              <button type="button" data-action="combat:reroll-formula" data-formula="${escapeFormulaHtml(item.formula)}"
                      title="Reroll this formula"
                      class="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 hover:border-slate-500 text-xs transition active:scale-95 cursor-pointer">
                🔄
              </button>
            ` : ''}
          </div>
        </div>
      `;
    }

    function _prependDiceHistoryRow(record) {
      const listEl = document.getElementById('dice-history-list');
      const countEl = document.getElementById('dice-history-count');
      if (!listEl) return;
      const list = window.diceRollHistory || [];
      if (countEl) countEl.textContent = `${list.length} Rolls`;
      if (!listEl.querySelector('[data-dice-history-row="1"]')) {
        renderDiceHistory();
        return;
      }
      listEl.insertAdjacentHTML('afterbegin', _buildDiceHistoryRowHtml(record));
      while (listEl.children.length > 100) {
        listEl.lastElementChild.remove();
      }
    }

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

      listEl.innerHTML = list.map(_buildDiceHistoryRowHtml).join('');
    }

    function handleDieClick(sides) {
      const instant = document.getElementById('dice-instant-mode')?.checked;
      if (instant) {
        rollSingleDie(sides);
        return;
      }
      window.activeDicePool[sides] = (window.activeDicePool[sides] || 0) + 1;
      updateDicePoolDisplay();
    }

    function updateDicePoolDisplay() {
      const summaryEl = document.getElementById('dice-pool-summary');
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

      if (summaryEl) {
        if (activeParts.length === 0) {
          summaryEl.textContent = 'No dice selected (Click dice buttons above)';
          summaryEl.className = 'text-xs text-slate-500 font-mono';
        } else {
          let formula = activeParts.join(' + ');
          if (mod !== 0) {
            formula += ` ${mod >= 0 ? '+' : '-'} ${Math.abs(mod)}`;
          }
          summaryEl.textContent = formula;
          summaryEl.className = 'text-sm md:text-base font-extrabold text-amber-300 font-mono truncate';
        }
      }
    }

    function resetDicePool() {
      window.activeDicePool = { 4: 0, 6: 0, 8: 0, 10: 0, 12: 0, 20: 0, 100: 0 };
      const modEl = document.getElementById('dice-pool-mod');
      if (modEl) modEl.value = 0;
      const customInp = document.getElementById('dice-custom-formula-input');
      if (customInp) customInp.value = '';
      updateDicePoolDisplay();
    }

    // ====================================================
    // 🎨 DICE COLOR & BUTTON COORDINATION SYSTEM
    // ====================================================
    function closeDiceMaterialMenu() {
      const menu = document.getElementById('calm-dice-material-menu');
      const btn = document.getElementById('calm-dice-material-btn');
      if (menu) menu.setAttribute('hidden', '');
      if (btn) btn.setAttribute('aria-expanded', 'false');
    }

    let _diceMenuDismissBound = false;
    function bindDiceMaterialDismiss() {
      if (_diceMenuDismissBound || typeof document === 'undefined') return;
      _diceMenuDismissBound = true;
      document.addEventListener('click', (ev) => {
        const menu = document.getElementById('calm-dice-material-menu');
        if (!menu || menu.hasAttribute('hidden')) return;
        if (ev && ev.target && ev.target.closest && ev.target.closest('.calm-dice-mat-wrap')) return;
        closeDiceMaterialMenu();
      });
      document.addEventListener('keydown', (ev) => {
        if (ev && ev.key === 'Escape') {
          closeDiceMaterialMenu();
          if (_diceHexPanelOpen) {
            _diceHexPanelOpen = false;
            syncDiceCustomPopoverUI();
          }
        }
      });
    }

    function toggleDiceColorPopover(event) {
      if (event) event.stopPropagation();
      const popover = document.getElementById('dice-color-popover');
      if (popover) {
        const isHiddenNow = popover.classList.toggle('hidden');
        if (isHiddenNow) {
          closeDiceMaterialMenu();
          _diceHexPanelOpen = false;
        } else {
          bindDiceMaterialDismiss();
          syncDiceCustomPopoverUI();
        }
      }
    }

    function selectDiceColor(color, colorName) {
      if (!color) return;
      color = color.trim();
      if (!color.startsWith('#')) color = '#' + color;

      try {
        localStorage.setItem('dnd_dice_color', color);
      } catch (e) { reportError('char_combat:selectDiceColor', e); }

      if (typeof document !== 'undefined' && document.documentElement) {
        document.documentElement.style.setProperty('--calm-dice-color', color);
      }

      if (window.Dice3D && typeof window.Dice3D.setDiceColor === 'function') {
        window.Dice3D.setDiceColor(color);
      }

      updateDiceColorUI(color);

      const popover = document.getElementById('dice-color-popover');
      if (popover) {
        popover.classList.add('hidden');
      }

      showDiceTopToast({
        icon: '🎨',
        title: 'Dice Theme Updated',
        breakdown: colorName ? `${colorName} (${color})` : `Selected Color: ${color}`,
        total: 'Synced'
      });
    }

    function updateDiceColorUI(hexColor) {
      if (!hexColor) return;
      if (!hexColor.startsWith('#')) hexColor = '#' + hexColor;

      // 1. Dice color preview dot
      const dot = document.getElementById('dice-color-preview-dot');
      if (dot) dot.style.backgroundColor = hexColor;

      // 2. Custom color picker input
      const customInput = document.getElementById('dice-custom-color-input');
      if (customInput) customInput.value = hexColor;

      // 3. Coordinate Roll Dice button with dice color
      const rollBtn = document.getElementById('dice-roll-pool-btn');
      if (rollBtn) {
        const cfg = (window.Dice3D && typeof window.Dice3D.getConfig === 'function')
          ? window.Dice3D.getConfig()
          : null;
        let r = 133, g = 19, b = 22; // Default Ruby Resin #851316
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
        rollBtn.style.boxShadow = `0 4px 18px rgba(${r}, ${g}, ${b}, 0.45)`;

        if (isLight) {
          rollBtn.style.color = '#0f172a';
          rollBtn.style.textShadow = 'none';
        } else {
          rollBtn.style.color = '#ffffff';
          rollBtn.style.textShadow = '0 1px 2px rgba(0,0,0,0.6)';
        }
      }

      // Keep d20 die icon and button fixed yellow/amber like other d20 icons
      const d20Btn = document.getElementById('die-btn-20');
      const d20Icon = document.getElementById('die-icon-20');
      const d20Label = document.getElementById('die-label-20');
      const d20Count = document.getElementById('die-count-20');
      if (d20Btn) { d20Btn.style.borderColor = ''; d20Btn.style.boxShadow = ''; }
      if (d20Icon) { d20Icon.style.color = ''; d20Icon.style.filter = ''; }
      if (d20Label) { d20Label.style.color = ''; }
      if (d20Count) { d20Count.style.color = ''; }
    }

    let _activeDiceColorRole = 'body';
    let _diceHexPanelOpen = false;
    let _diceHexTab = 'standard';
    const DICE_MATERIAL_SHORT_LABELS = {
      metal: 'Forged Metal · Ultra Heavy',
      obsidian: 'Polished Obsidian · Heavy',
      crystal: 'Arcane Crystal · Medium-Heavy',
      bone: 'Ancient Ivory Bone · Medium',
      resin: 'Liquid Resin · Light',
      wood: 'Carved Hardwood · Ultra Light'
    };

    function _diceHslToHex(h, s, l) {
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

    function _diceHexPts(cx, cy, r) {
      const pts = [];
      for (let i = 0; i < 6; i++) {
        const ang = (Math.PI / 180) * (60 * i - 30);
        pts.push(`${(cx + r * Math.cos(ang)).toFixed(2)},${(cy + r * Math.sin(ang)).toFixed(2)}`);
      }
      return pts.join(' ');
    }

    function _renderDiceHexHoneycomb(activeColor) {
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
            hex = _diceHslToHex(hue, satMap[dist] || 90, lightMap[dist] || 50);
          }
          cells.push({ x, y, r: s * 0.98, hex });
        }
      }

      // Bottom White, 13-step Grayscale Honeycomb, and Black Hex (matching Office Standard palette)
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
        const pts = _diceHexPts(c.x, c.y, c.r);
        if (!selectedCell && c.hex.toLowerCase() === actNorm) selectedCell = c;
        return `<polygon class="calm-hex-cell" points="${pts}" fill="${c.hex}" data-action="combat:pick-dice-palette-color" data-color="${c.hex}" data-color-name="${c.hex.toUpperCase()}"><title>${c.hex.toUpperCase()}</title></polygon>`;
      }).join('');
      const selOverlay = selectedCell
        ? `<polygon class="calm-hex-ring" points="${_diceHexPts(selectedCell.x, selectedCell.y, selectedCell.r)}" /><polygon class="calm-hex-ring-inner" points="${_diceHexPts(selectedCell.x, selectedCell.y, Math.max(2, selectedCell.r - 1.2))}" />`
        : '';
      host.innerHTML = `<svg class="calm-hex-svg" viewBox="0 0 224 242" role="img" aria-label="Hexagonal color palette">${polyHtml}${selOverlay}</svg>`;
    }

    function _applyRoleColorValue(color) {
      const clean = String(color || '').trim();
      if (!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(clean)) return false;
      const role = _activeDiceColorRole || 'body';
      if (role === 'body') {
        try { if (typeof localStorage !== 'undefined') localStorage.setItem('dnd_dice_color', clean); } catch (err) {
          if (typeof reportError === 'function') reportError('char_combat:pickDicePaletteColor', err);
        }
        document.documentElement.style.setProperty('--calm-dice-color', clean);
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

    function syncDiceCustomPopoverUI() {
      const cfg = (window.Dice3D && typeof window.Dice3D.getConfig === 'function')
        ? window.Dice3D.getConfig()
        : { material: 'obsidian', bodyColor: '#851316', swirlColor: '#072a36', edgeColor: '#f5a623', textColor: '#f5a623' };

      const matKey = cfg.material || 'obsidian';
      const matSel = document.getElementById('dice-material-select');
      if (matSel) matSel.value = matKey;
      const matLbl = document.getElementById('calm-dice-material-label');
      if (matLbl) matLbl.textContent = DICE_MATERIAL_SHORT_LABELS[matKey] || matKey;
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
      if (_activeDiceColorRole === 'swirl' && matKey !== 'resin') _activeDiceColorRole = 'body';
      document.querySelectorAll('#dice-color-popover .calm-dice-role-btn').forEach(btn => {
        const isAct = btn.getAttribute('data-role') === _activeDiceColorRole;
        btn.classList.toggle('is-active', isAct);
        btn.setAttribute('aria-selected', isAct ? 'true' : 'false');
      });
      const swirlWrap = document.getElementById('dice-swirl-color-wrap');
      if (swirlWrap) {
        swirlWrap.classList.toggle('hidden', matKey !== 'resin');
      }

      const activeCol = String(dotMap[_activeDiceColorRole] || '#851316');
      const hexPanel = document.getElementById('calm-dice-hex-panel');
      if (hexPanel) {
        if (_diceHexPanelOpen) hexPanel.removeAttribute('hidden');
        else hexPanel.setAttribute('hidden', '');
      }
      document.querySelectorAll('#calm-dice-hex-panel .calm-dice-hex-tab').forEach(tBtn => {
        const isAct = tBtn.getAttribute('data-tab') === _diceHexTab;
        tBtn.classList.toggle('is-active', isAct);
        tBtn.setAttribute('aria-selected', isAct ? 'true' : 'false');
      });
      const stdPane = document.getElementById('calm-dice-hex-standard');
      const cusPane = document.getElementById('calm-dice-hex-custom');
      if (stdPane) {
        if (_diceHexTab === 'standard') stdPane.removeAttribute('hidden');
        else stdPane.setAttribute('hidden', '');
      }
      if (cusPane) {
        if (_diceHexTab === 'custom') cusPane.removeAttribute('hidden');
        else cusPane.setAttribute('hidden', '');
      }
      if (_diceHexPanelOpen && _diceHexTab === 'standard') {
        _renderDiceHexHoneycomb(activeCol);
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
      showDiceTopToast({
        icon: '✨',
        title: 'Dice Material Updated',
        breakdown: matDef ? `${matDef.name} (${matDef.massLabel})` : materialId,
        total: 'Synced'
      });
    }

    function initDiceColor() {
      let savedColor = '#851316';
      try {
        if (typeof localStorage !== 'undefined') {
          savedColor = localStorage.getItem('dnd_dice_color') || (window.Dice3D && typeof window.Dice3D.getDiceColor === 'function' ? window.Dice3D.getDiceColor() : '#851316');
        }
      } catch (e) { reportError('char_combat:initDiceColor', e); }
      if (typeof document !== 'undefined' && document.documentElement) {
        document.documentElement.style.setProperty('--calm-dice-color', savedColor);
      }
      if (window.Dice3D && typeof window.Dice3D.setDiceColor === 'function') {
        window.Dice3D.setDiceColor(savedColor);
      }
      updateDiceColorUI(savedColor);
      syncDiceCustomPopoverUI();
    }

    // Close menu when clicking outside popover
    document.addEventListener('click', function(e) {
      const popover = document.getElementById('dice-color-popover');
      const btn = document.getElementById('dice-color-btn');
      if (popover && !popover.classList.contains('hidden')) {
        if (!popover.contains(e.target) && (!btn || !btn.contains(e.target))) {
          popover.classList.add('hidden');
        }
      }
    });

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
        showDiceTopToast({
          icon: getDiceIconSvg(String(sides), 'w-6 h-6 text-amber-400') || '⚡',
          title: `Custom 1d${sides}`,
          breakdown: `Rolling dice... [1d${sides}]`,
          total: '...'
        }, { toastId: 'dice-roll-active-toast', autoDismiss: false });
        try {
          Dice3D.roll([{ type: 'd' + sides, value: r }], onDone);
        } catch (e) {
          onDone();
        }
      } else {
        onDone();
      }
    }

    function rollDicePool() {
      const customInp = document.getElementById('dice-custom-formula-input');
      if (customInp && customInp.value.trim()) {
        rollCustomFormula();
        return;
      }

      const mod = parseInt(document.getElementById('dice-pool-mod')?.value) || 0;
      const parts = [];
      const dice3dList = [];
      const rollBreakdown = [];
      let sumOfDice = 0;
      let totalDiceCount = 0;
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
            totalDiceCount++;
            if (s === 20 && r === 20) hasD20Crit = true;
            if ([4, 6, 8, 10, 12, 20, 100].includes(s) && dice3dList.length < 6) {
              dice3dList.push({ type: 'd' + s, value: r });
            }
          }
          rollBreakdown.push(`${count}d${s} [${rolls.join(', ')}]`);
        }
      });

      // If pool was empty, roll 1d20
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
        showDiceTopToast({
          icon: getFormulaDiceIconSvg(formulaStr, 'w-6 h-6 text-amber-400') || '⚡',
          title: `Dice Pool (${parts.join('+')})`,
          breakdown: `Rolling dice... [${formulaStr}]`,
          total: '...'
        }, { toastId: 'dice-roll-active-toast', autoDismiss: false });

        try {
          Dice3D.roll(dice3dList, onDone);
        } catch (e) {
          onDone();
        }
      } else {
        onDone();
      }
    }

    // ====================================================
    // 📝 CUSTOM FORMULA, TARGETED ROLL & TEMPLATE MANAGEMENT
    // ====================================================
    const DEFAULT_FORMULA_TEMPLATES = [
      { name: 'Target:21 B:+4 (1d6+3 19-20x2)', formula: 'Target:21 Bonus:4 Dice:1d6+3 19-20x2' },
      { name: 'Fireball (8d6)', formula: '8d6' },
      { name: 'D20 Check (+8)', formula: '1d20+8' },
      { name: 'Percentile (1d100)', formula: '1d100' }
    ];

    function escapeFormulaHtml(str) {
      if (!str) return '';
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
          if (Array.isArray(parsed)) {
            // Clean up legacy excess target presets and migrate legacy default labels
            let changed = false;
            const cleaned = parsed
              .filter(t => !/:(?:18 B:\+6|15 B:\+8|24 B:\+11)/i.test(t.name || ''))
              .map(t => {
                if (/:21 B:\+4 \(1d6\+3 19-20x2\)/i.test(t.name || '') && t.name !== 'Target:21 B:+4 (1d6+3 19-20x2)') {
                  changed = true;
                  return { ...t, name: 'Target:21 B:+4 (1d6+3 19-20x2)', formula: 'Target:21 Bonus:4 Dice:1d6+3 19-20x2' };
                }
                if (t.name === 'D20 Testi (+8)') {
                  changed = true;
                  return { ...t, name: 'D20 Check (+8)' };
                }
                return t;
              });
            if (cleaned.length !== parsed.length || changed) {
              localStorage.setItem('dnd_custom_dice_templates', JSON.stringify(cleaned));
            }
            return cleaned;
          }
        }
      } catch (e) { reportError('char_combat:loadFormulaTemplates', e); }
      const initial = [...DEFAULT_FORMULA_TEMPLATES];
      try {
        localStorage.setItem('dnd_custom_dice_templates', JSON.stringify(initial));
      } catch (e) { reportError('char_combat:loadFormulaTemplates', e); }
      return initial;
    }

    function saveFormulaTemplates(templates) {
      try {
        localStorage.setItem('dnd_custom_dice_templates', JSON.stringify(templates));
      } catch (e) { reportError('char_combat:saveFormulaTemplates', e); }
      renderCustomTemplates();
    }

    function resetFormulaTemplates() {
      saveFormulaTemplates([...DEFAULT_FORMULA_TEMPLATES]);
    }

    function renderCustomTemplates() {
      const container = document.getElementById('dice-custom-templates-container');
      if (!container) return;

      const templates = loadFormulaTemplates();
      if (templates.length === 0) {
        container.innerHTML = `
          <div class="text-xs text-slate-500 py-1 flex items-center gap-2">
            <span>No saved templates.</span>
            <button type="button" data-action="combat:reset-formula-templates" class="text-indigo-400 hover:text-indigo-200 underline cursor-pointer text-xs font-medium">Restore Defaults</button>
          </div>
        `;
        return;
      }

      container.innerHTML = templates.map((t, idx) => {
        const lowerFormula = (t.formula || '').toLowerCase();
        const isTarget = lowerFormula.includes('target') || lowerFormula.includes('hedef');
        const badgeColor = isTarget
          ? 'border-emerald-500/50 text-emerald-300 hover:bg-emerald-950/60'
          : 'border-indigo-500/50 text-indigo-300 hover:bg-indigo-950/60';

        return `
          <div class="inline-flex items-center rounded bg-slate-900 border ${badgeColor} text-xs font-mono transition group shadow-sm">
            <button type="button" data-action="combat:apply-formula-template" data-formula="${escapeFormulaHtml(t.formula)}" class="px-2 py-1 text-left truncate hover:underline cursor-pointer" title="${escapeFormulaHtml(t.formula)}">
              ${escapeFormulaHtml(t.name || t.formula)}
            </button>
            <button type="button" data-action="combat:delete-formula-template" data-tpl-idx="${idx}" class="pr-1.5 pl-0.5 text-slate-500 hover:text-rose-400 opacity-60 group-hover:opacity-100 transition cursor-pointer text-xs font-bold" title="Delete Template">
              &times;
            </button>
          </div>
        `;
      }).join('');
    }

    function applyFormulaTemplate(str) {
      const input = document.getElementById('dice-custom-formula-input');
      if (input) {
        input.value = str;
        input.focus();
      }
    }

    async function saveCurrentFormulaTemplate() {
      const input = document.getElementById('dice-custom-formula-input');
      const formula = (input?.value || '').trim();
      if (!formula) {
        showToast('Please enter a dice expression in the formula field first.\ne.g., Target:21 Bonus:4 Dice:1d6+3 19-20x2', 'error', { wrap: true });
        return;
      }

      const defaultName = formula.length > 28 ? formula.slice(0, 25) + '...' : formula;
      const name = await DnDUI.prompt('Enter a name for this dice template:', defaultName);
      if (!name || !name.trim()) return;

      const templates = loadFormulaTemplates();
      templates.push({
        name: name.trim(),
        formula: formula,
        isCustom: true
      });
      saveFormulaTemplates(templates);
    }

    function deleteFormulaTemplate(index) {
      const templates = loadFormulaTemplates();
      if (index >= 0 && index < templates.length) {
        templates.splice(index, 1);
        saveFormulaTemplates(templates);
      }
    }

    // Executes Target:, Bonus:, Dice: expressions according to D&D 3.5e attack, threat, confirmation, and damage rules
    function executeTargetAttackRoll(rawInput, hedefMatch) {
      const hedef = parseInt(hedefMatch[1]);

      const bonusMatch = rawInput.match(/(?:bonus|atk|mod)\s*[:=]\s*([+-]?\s*\d+)/i);
      const bonusVal = bonusMatch ? parseInt(bonusMatch[1].replace(/\s+/g, '')) : 0;

      const zarMatch = rawInput.match(/(?:dice|dmg)\s*[:=]\s*([^;,\n]+)/i);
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

      // Critical threat range and multiplier (e.g. 19-20x2, 18-20x2, 20x3)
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

      // 1. Primary d20 Attack Roll
      const d20 = Math.floor(Math.random() * 20) + 1;
      const attackTotal = d20 + bonusVal;
      const isNat1 = (d20 === 1);
      const isNat20 = (d20 === 20);

      let isHit = false;
      if (isNat1) {
        isHit = false; // Natural 1 always misses
      } else if (isNat20) {
        isHit = true; // Natural 20 always hits
      } else {
        isHit = (attackTotal >= hedef);
      }

      // 2. Critical Threat & Confirmation Roll
      const isThreat = isHit && (d20 >= threatMin && d20 <= threatMax);
      let isCritConfirmed = false;
      let confirmD20 = null;
      let confirmTotal = null;
      let confirmDetails = '';

      if (isThreat) {
        const noConfirmRule = getCombatHouseRules(character).noCritConfirm;
        if (noConfirmRule) {
          isCritConfirmed = true;
          confirmDetails = ' (Auto-Crit)';
        } else {
          // Standard D&D 3.5e confirmation roll
          confirmD20 = Math.floor(Math.random() * 20) + 1;
          confirmTotal = confirmD20 + bonusVal;
          if (confirmD20 === 20 || confirmTotal >= hedef) {
            isCritConfirmed = true;
            confirmDetails = ` • Confirm: d20 [${confirmD20}] ${bonusVal >= 0 ? '+' : ''}${bonusVal} = ${confirmTotal} >= ${hedef} (CONFIRMED!)`;
          } else {
            isCritConfirmed = false;
            confirmDetails = ` • Confirm: d20 [${confirmD20}] ${bonusVal >= 0 ? '+' : ''}${bonusVal} = ${confirmTotal} < ${hedef} (Unconfirmed, Normal Hit)`;
          }
        }
      }

      // 3. Damage Roll Calculation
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
      if (!isHit) {
        finalDamage = 0;
      } else if (isHit && !isCritConfirmed) {
        finalDamage = Math.max(0, baseDmgTotal);
      } else if (isHit && isCritConfirmed) {
        // Multiply total damage by critical multiplier
        finalDamage = Math.max(0, baseDmgTotal) * critMult;
      }

      // 4. 3D Dice to roll on tray
      const dice3dList = [{ type: 'd20', value: d20 }];
      if (confirmD20 !== null) {
        dice3dList.push({ type: 'd20', value: confirmD20 });
      }
      if (isHit && dmg3dDice.length > 0) {
        dice3dList.push(...dmg3dDice);
      }

      const bonusStr = (bonusVal >= 0 ? '+' : '') + bonusVal;

      const onDone = () => {
        if (!isHit) {
          addDiceHistoryEntry({
            icon: getD20IconSvg('w-5 h-5 text-amber-400'),
            title: `Targeted Attack: Miss (vs AC ${hedef})`,
            formula: `d20${bonusStr} vs Target ${hedef} (${rawDamageStr})`,
            breakdown: `Attack: d20 [${d20}] ${bonusStr} = ${attackTotal} vs AC ${hedef} ❌ MISS${isNat1 ? ' (Natural 1!)' : ''}`,
            total: 0,
            isCrit: false,
            critInfo: '• Miss (0 Damage)'
          });
        } else if (isHit && !isCritConfirmed) {
          addDiceHistoryEntry({
            icon: getD20IconSvg('w-5 h-5 text-amber-400'),
            title: `Targeted Attack: Hit (${finalDamage} Damage)`,
            formula: `d20${bonusStr} vs Target ${hedef} (${rawDamageStr})`,
            breakdown: `Attack: d20 [${d20}] ${bonusStr} = ${attackTotal} vs AC ${hedef} (Hit)${confirmDetails} • Damage: ${baseDmgBreakdown} = ${finalDamage} Damage`,
            total: finalDamage,
            isCrit: false,
            critInfo: '• Hit'
          });
        } else {
          // Confirmed critical hit
          addDiceHistoryEntry({
            title: `⚡ CRITICAL HIT! (${finalDamage} Damage)`,
            formula: `d20${bonusStr} vs Target ${hedef} (${rawDamageStr})`,
            breakdown: `Attack: d20 [${d20}] ${bonusStr} = ${attackTotal} vs AC ${hedef} (Threat: ${threatMin}-${threatMax})${confirmDetails} • Damage: (${baseDmgBreakdown}) x ${critMult} = ${finalDamage} Damage!`,
            total: finalDamage,
            isCrit: true,
            critDamage: finalDamage,
            critInfo: `• ⚡ Critical (${threatMin}-${threatMax}x${critMult}): ${finalDamage} Damage!`
          });
        }
      };

      if (window.Dice3D && typeof Dice3D.roll === 'function' && dice3dList.length > 0) {
        showDiceTopToast({
          icon: getFormulaDiceIconSvg(damageDiceStr, 'w-6 h-6 text-amber-400') || '⚡',
          title: 'Targeted Attack Roll',
          breakdown: `Rolling dice... [${rawInput}]`,
          total: '...'
        }, { toastId: 'dice-roll-active-toast', autoDismiss: false });

        try {
          Dice3D.roll(dice3dList, onDone);
        } catch (e) {
          onDone();
        }
      } else {
        onDone();
      }
    }

    // Standard custom formula parser (e.g. 12d46+45 18-20x2, 8d6, 3d6+5)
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

      cleanStr = cleanStr.trim();
      if (!cleanStr) {
        cleanStr = '1d20';
      }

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

          const signedSum = groupSum * sign;
          grandTotal += signedSum;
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
        timestamp: new Date().toLocaleTimeString('en-US')
      };
    }

    function executeStandardCustomFormula(val) {
      const parsed = parseAndRollDiceFormula(val);
      if (!parsed) {
        alert('Could not parse dice formula. Valid examples:\n• Target:21 Bonus:4 Dice:1d6+3 19-20x2\n• 12d6+45 18-20x2\n• 3d6+5\n• 8d6');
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
            critInfo = `• No Crit Threat (${parsed.critThreatStart}-${parsed.critThreatEnd})`;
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
        showDiceTopToast({
          icon: getFormulaDiceIconSvg(val, 'w-6 h-6 text-amber-400') || '⚡',
          title: `Custom Formula (${val})`,
          breakdown: `Rolling dice... [${val}]`,
          total: '...'
        }, { toastId: 'dice-roll-active-toast', autoDismiss: false });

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
        showToast('Please enter a dice formula (e.g., Target:21 Bonus:4 Dice:1d6+3 19-20x2 or 3d6+5)', 'error', { wrap: true });
        return;
      }

      // Targeted attack check (Target: ... Bonus: ... Dice: ...)
      const hedefMatch = val.match(/(?:hedef|target|dc|ac)\s*[:=]\s*(\d+)/i);
      if (hedefMatch) {
        executeTargetAttackRoll(val, hedefMatch);
        return;
      }

      executeStandardCustomFormula(val);
    }

    // 3D Skill, Save & Initiative Roll
    function getCharacterInitiative() {
      const dexMod = (typeof RuleEngine !== 'undefined' && RuleEngine.getAbilityMod)
        ? RuleEngine.getAbilityMod(character?.abilities?.dex || 10)
        : Math.floor(((character?.abilities?.dex || 10) - 10) / 2);
      let featBonus = 0;
      const feats = character?.feats || [];
      const hasImprovedInit = feats.some(f => {
        const name = (typeof f === 'string' ? f : f?.name || '').toLowerCase();
        return name.includes('improved initiative');
      });
      if (hasImprovedInit) featBonus += 4;
      const miscBonus = Number(character?.initiativeMisc) || 0;
      const buffBonus = Number(character?.buffInitiativeBonus) || 0;
      const total = dexMod + featBonus + miscBonus + buffBonus;
      return { total, dexMod, featBonus, miscBonus, buffBonus, hasImprovedInit };
    }

    function rollInitiative3D() {
      const sp = character?.tactical?.spentActions;
      const needsActionReset = Boolean(sp && (sp.standard || sp.move || sp.swift || sp.immediate || sp.swiftLockedNextTurn));
      const sheet = (typeof window !== 'undefined' && window.CharStore && typeof window.CharStore.getSheet === 'function')
        ? window.CharStore.getSheet()
        : null;
      const init = (sheet && sheet.combat && typeof sheet.combat.initiativeTotal === 'number')
        ? { total: sheet.combat.initiativeTotal }
        : getCharacterInitiative();
      const mod = init.total;
      const d20 = Math.floor(Math.random() * 20) + 1;
      const total = d20 + mod;
      const formulaStr = `1d20 ${mod >= 0 ? '+' : '-'}${Math.abs(mod)}`;

      const showResult = () => {
        addDiceHistoryEntry({
          title: '⚡ Initiative Check',
          formula: formulaStr,
          breakdown: `1d20 [${d20}] ${mod >= 0 ? '+' : '-'} ${Math.abs(mod)}`,
          total: total,
          isCrit: d20 === 20
        });
      };

      if (window.Dice3D && typeof Dice3D.roll === 'function') {
        showDiceTopToast({
          icon: getD20IconSvg('w-6 h-6 text-amber-400'),
          title: '⚡ Initiative Check',
          breakdown: `Rolling dice... [${formulaStr}]`,
          total: '...'
        }, { toastId: 'dice-roll-active-toast', autoDismiss: false });
        try {
          Dice3D.roll([{ type: 'd20', value: d20 }], showResult);
        } catch (err) {
          showResult();
        }
      } else {
        showResult();
      }
      if (needsActionReset && typeof resetActionEconomy === 'function') {
        setTimeout(() => { try { resetActionEconomy(); } catch (_) {} }, 0);
      }
    }

    // Explicit window exports for companion combat
    window.renderCockpitCompanionCard = renderCockpitCompanionCard;
    window.adjustCompanionHp = adjustCompanionHp;
    window.rollCompanionAttack = rollCompanionAttack;
    window.rollCompanionTactical = rollCompanionTactical;

    function rollSave3D(saveName) {
      const sheet = (typeof window !== 'undefined' && window.CharStore && typeof window.CharStore.getSheet === 'function')
        ? window.CharStore.getSheet()
        : null;
      const saves = (sheet && sheet.saves && sheet.saves.fort !== undefined)
        ? sheet.saves
        : ((character && character.evaluatedSaves && character.evaluatedSaves.fort !== undefined)
            ? character.evaluatedSaves
            : RuleEngine.evaluateSaves(character));
      const mod = saveName === 'Fortitude' ? saves.fort : (saveName === 'Reflex' ? saves.ref : saves.will);
      const d20 = Math.floor(Math.random() * 20) + 1;
      const total = d20 + mod;
      const formulaStr = `1d20 ${mod >= 0 ? '+' : '-'}${Math.abs(mod)}`;
      const hasSteadfast = Boolean(saves.hasSteadfastDetermination || character?.ruleFlags?.conToWillSave || character?.ruleFlags?.noAutoFailFortSaveOnNat1);
      const steadfastFortNat1Note = (saveName === 'Fortitude' && d20 === 1 && hasSteadfast)
        ? ' • Steadfast Determination: Nat 1 is NOT an auto-fail!'
        : '';
      const steadfastWillNote = (saveName === 'Will' && hasSteadfast)
        ? ' (CON via Steadfast Determination)'
        : '';

      const showResult = () => {
        addDiceHistoryEntry({
          title: `⚡ ${saveName} Saving Throw`,
          formula: formulaStr,
          breakdown: `1d20 [${d20}] ${mod >= 0 ? '+' : '-'} ${Math.abs(mod)}${steadfastWillNote}${steadfastFortNat1Note}`,
          total: total,
          isCrit: d20 === 20
        });
      };

      if (window.Dice3D && typeof Dice3D.roll === 'function') {
        showDiceTopToast({
          icon: getD20IconSvg('w-6 h-6 text-amber-400'),
          title: `⚡ ${saveName} Saving Throw`,
          breakdown: `Rolling dice... [${formulaStr}]`,
          total: '...'
        }, { toastId: 'dice-roll-active-toast', autoDismiss: false });
        try {
          Dice3D.roll([{ type: 'd20', value: d20 }], showResult);
        } catch (err) {
          showResult();
        }
      } else {
        showResult();
      }
    }

    function rollSkill3D(skillName, totalMod, subtitle = '') {
      const d20 = Math.floor(Math.random() * 20) + 1;
      const total = d20 + totalMod;
      const formulaStr = `1d20 ${totalMod >= 0 ? '+' : '-'}${Math.abs(totalMod)}`;
      const titleLbl = /combat|maneuver|initiative|check/i.test(String(subtitle || ''))
        ? `${skillName} Check`
        : `${skillName} Skill Check`;
      const breakdownStr = `1d20 [${d20}] ${totalMod >= 0 ? '+' : '-'} ${Math.abs(totalMod)}${subtitle ? ` (${subtitle})` : ''}`;

      const showResult = () => {
        addDiceHistoryEntry({
          icon: getD20IconSvg('w-5 h-5 text-amber-400'),
          title: titleLbl,
          formula: formulaStr,
          breakdown: breakdownStr,
          total: total,
          isCrit: d20 === 20
        });
        if (window.Sheet && window.Sheet.results && typeof window.Sheet.results.publish === 'function') {
          window.Sheet.results.publish({
            kind: 'skill',
            title: titleLbl,
            summary: `${total}`,
            total: String(total),
            isCrit: d20 === 20,
            formula: formulaStr,
            breakdown: breakdownStr
          });
        }
      };

      if (window.Dice3D && typeof Dice3D.roll === 'function') {
        showDiceTopToast({
          icon: getD20IconSvg('w-6 h-6 text-amber-400'),
          title: titleLbl,
          breakdown: `Rolling dice... [${formulaStr}]`,
          total: '...'
        }, { toastId: 'dice-roll-active-toast', autoDismiss: false });
        try {
          Dice3D.roll([{ type: 'd20', value: d20 }], showResult);
        } catch (err) {
          showResult();
        }
      } else {
        showResult();
      }
    }


    // ============================================================================
    // DESKTOP IDE INTELLISENSE COMMAND TERMINAL & V2.5 LEGO INLINE ASSEMBLER
    // ============================================================================
    let _spotlightTerminalItems = [];
    let _spotlightTerminalActiveIndex = 0;
    let _spotlightTerminalUndoStack = [];

    function _escTermHtml(val) {
      if (typeof safeEscapeHtml === 'function') return safeEscapeHtml(String(val ?? ''));
      return String(val ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }

    function _collectCharacterOwnedSets(ch) {
      const ownedIds = new Set();
      const ownedNames = new Set();
      if (!ch || typeof ch !== 'object') return { ownedIds, ownedNames };
      const addSource = (item) => {
        if (!item) return;
        const name = (typeof item === 'string' ? item : (item.name || '')).trim();
        if (name) {
          ownedNames.add(name.toLowerCase());
          const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
          if (slug) {
            ownedIds.add(slug);
            ownedIds.add(`srd:${slug}`);
          }
        }
        if (typeof item === 'object') {
          const fullId = String(item.id || item.baseItemId || '').trim();
          if (fullId) {
            ownedIds.add(fullId);
            const shortId = fullId.split(':').pop();
            if (shortId) ownedIds.add(shortId);
          }
        }
      };
      (ch.feats || []).forEach(addSource);
      (ch.specialAbilities || []).forEach(addSource);
      (ch.legoEntries || []).forEach(addSource);
      (ch.classFeatures || []).forEach(addSource);
      return { ownedIds, ownedNames };
    }

    function _pushTerminalUndoSnapshot(actionLabel) {
      if (typeof character === 'undefined' || !character) return;
      try {
        if (window.CharStore && typeof window.CharStore.recordHistory === 'function') {
          if (!window.CharStore.getDoc()) window.CharStore._syncExternalCharacterRef(character);
          window.CharStore.recordHistory(actionLabel || 'Command');
        }
        if (character && '_terminalUndoStack' in character) delete character._terminalUndoStack;
        const undoBtn = document.getElementById('btn-spotlight-terminal-undo');
        if (undoBtn) undoBtn.classList.remove('hidden');
      } catch (e) { reportError('char_combat:_pushTerminalUndoSnapshot', e); }
    }

    function undoLastTerminalAction() {
      if (typeof character === 'undefined' || !character) return;
      if (character && '_terminalUndoStack' in character) delete character._terminalUndoStack;
      if (window.CharStore && typeof window.CharStore.canUndo === 'function' && window.CharStore.canUndo()) {
        window.CharStore.undo();
        const undoBtn = document.getElementById('btn-spotlight-terminal-undo');
        if (undoBtn && !window.CharStore.canUndo()) undoBtn.classList.add('hidden');
      }
      const input = document.getElementById('spotlight-terminal-input');
      if (input) onSpotlightTerminalInput(input.value || '');
    }

    function parseSpotlightCommand(rawVal) {
      let rest = String(rawVal || '').trim();
      let level = null;
      const lvlPrefix = rest.match(/^(?:lvl|level)\s*(\d+)\s*[,:]?\s*(.*)$/i);
      if (lvlPrefix) {
        level = Math.max(1, Math.min(30, parseInt(lvlPrefix[1], 10) || 1));
        rest = (lvlPrefix[2] || '').trim();
      }
      const tokens = [];
      if (level !== null) tokens.push({ kind: 'level', label: `Lvl ${level}`, cls: 'bg-purple-950 text-purple-300 border-purple-700' });

      if (/^feat\s*:/i.test(rest)) {
        const arg = rest.replace(/^feat\s*:\s*/i, '').trim();
        tokens.push({ kind: 'cmd', label: 'Feat', cls: 'bg-amber-950 text-amber-300 border-amber-700' });
        if (arg) tokens.push({ kind: 'arg', label: arg, cls: 'bg-slate-900 text-slate-200 border-slate-700' });
        return { cmd: 'feat', level, arg, tokens };
      }
      if (/^item\s*:/i.test(rest)) {
        const arg = rest.replace(/^item\s*:\s*/i, '').trim();
        tokens.push({ kind: 'cmd', label: 'Item', cls: 'bg-indigo-950 text-indigo-300 border-indigo-700' });
        if (arg) tokens.push({ kind: 'arg', label: arg, cls: 'bg-slate-900 text-slate-200 border-slate-700' });
        return { cmd: 'item', level, arg, tokens };
      }
      if (/^spell\s*:/i.test(rest)) {
        const arg = rest.replace(/^spell\s*:\s*/i, '').trim();
        tokens.push({ kind: 'cmd', label: 'Spell', cls: '' });
        if (arg) tokens.push({ kind: 'arg', label: arg, cls: 'bg-slate-900 text-slate-200 border-slate-700' });
        return { cmd: 'spell', level, arg, tokens };
      }
      if (/^buff\s*:/i.test(rest)) {
        const arg = rest.replace(/^buff\s*:\s*/i, '').trim();
        tokens.push({ kind: 'cmd', label: 'Buff', cls: 'text-pink-300 border-pink-700' });
        if (arg) tokens.push({ kind: 'arg', label: arg, cls: 'bg-slate-900 text-slate-200 border-slate-700' });
        return { cmd: 'buff', level, arg, tokens };
      }
      if (/^stat\s*:/i.test(rest)) {
        const arg = rest.replace(/^stat\s*:\s*/i, '').trim();
        tokens.push({ kind: 'cmd', label: 'Stat', cls: 'text-lime-300' });
        if (arg) tokens.push({ kind: 'arg', label: arg.toUpperCase(), cls: 'bg-slate-900 text-lime-200 border-slate-700' });
        return { cmd: 'stat', level, arg, tokens };
      }
      if (/^boon\s*:/i.test(rest)) {
        const arg = rest.replace(/^boon\s*:\s*/i, '').trim();
        tokens.push({ kind: 'cmd', label: 'Boon', cls: 'bg-amber-950 text-amber-300 border-amber-700' });
        arg.split(',').map(s => s.trim()).filter(Boolean).slice(0, 5).forEach(seg => {
          tokens.push({ kind: 'arg', label: seg, cls: 'bg-slate-900 text-cyan-200 border-slate-700' });
        });
        return { cmd: 'boon', level, arg, tokens };
      }
      if (/^synergy/i.test(rest)) {
        tokens.push({ kind: 'cmd', label: 'Synergy Pool', cls: 'bg-emerald-950 text-emerald-300 border-emerald-700' });
        return { cmd: 'synergy', level, arg: rest.replace(/^synergy\s*:?\s*/i, '').trim(), tokens };
      }
      if (/^hp\s*:/i.test(rest)) {
        const arg = rest.replace(/^hp\s*:\s*/i, '').trim();
        tokens.push({ kind: 'cmd', label: 'HP', cls: 'bg-sky-950 text-sky-300 border-sky-700' });
        if (arg) tokens.push({ kind: 'arg', label: arg, cls: 'bg-slate-900 text-sky-200 border-slate-700' });
        return { cmd: 'hp', level, arg, tokens };
      }
      if (/^use\s*:/i.test(rest)) {
        const arg = rest.replace(/^use\s*:\s*/i, '').trim();
        tokens.push({ kind: 'cmd', label: 'Use Ability', cls: 'bg-rose-950 text-rose-300 border-rose-700' });
        if (arg) tokens.push({ kind: 'arg', label: arg, cls: 'bg-slate-900 text-rose-200 border-slate-700' });
        return { cmd: 'use', level, arg, tokens };
      }
      if (/^(nr|next\s*round|end\s*turn)$/i.test(rest)) {
        tokens.push({ kind: 'cmd', label: 'Turn Clock +1', cls: 'bg-teal-950 text-teal-300 border-teal-700' });
        return { cmd: 'nr', level, arg: '', tokens };
      }
      if (rest) {
        tokens.push({ kind: 'cmd', label: 'Search', cls: 'bg-cyan-950 text-cyan-300 border-cyan-700' });
        tokens.push({ kind: 'arg', label: rest, cls: 'bg-slate-900 text-slate-200 border-slate-700' });
      }
      return { cmd: rest ? 'fuzzy' : 'empty', level, arg: rest, tokens };
    }

    function renderSpotlightTokenChips(rawVal) {
      const bar = document.getElementById('spotlight-terminal-token-bar');
      if (!bar) return null;
      const parsed = parseSpotlightCommand(rawVal);
      if (!parsed.tokens || parsed.tokens.length === 0) {
        bar.innerHTML = '';
        bar.classList.add('hidden');
        return parsed;
      }
      bar.innerHTML = `<span class="text-slate-500 font-bold">Tokens:</span>` + parsed.tokens.map(t =>
        `<span class="px-1.5 py-0.5 rounded border font-bold ${t.cls}">[${_escTermHtml(t.label)}]</span>`
      ).join('');
      bar.classList.remove('hidden');
      return parsed;
    }

    function toggleSpotlightTerminal(forceState = null) {
      if (typeof window !== 'undefined' && window.AiAssistant && typeof window.AiAssistant.toggle === 'function') {
        window.AiAssistant.toggle(forceState === null ? undefined : Boolean(forceState));
        return;
      }
      const modal = document.getElementById('modal-spotlight-terminal');
      const input = document.getElementById('spotlight-terminal-input');
      if (!modal) return;
      const isHidden = modal.classList.contains('hidden');
      const open = forceState !== null ? Boolean(forceState) : isHidden;
      if (open) {
        modal.classList.remove('hidden');
        const undoBtn = document.getElementById('btn-spotlight-terminal-undo');
        if (undoBtn) undoBtn.classList.toggle('hidden', _spotlightTerminalUndoStack.length === 0);
        if (input) {
          input.focus();
          input.select();
          onSpotlightTerminalInput(input.value || '');
        }
      } else {
        modal.classList.add('hidden');
      }
    }

    function setSpotlightTerminalSample(sampleText) {
      const input = document.getElementById('spotlight-terminal-input');
      if (!input) return;
      input.value = sampleText;
      input.focus();
      onSpotlightTerminalInput(sampleText);
    }

    function _parseInlineBoonDsl(rawQuery) {
      const body = String(rawQuery || '').replace(/^boon\s*:\s*/i, '').trim();
      if (!body) return null;
      const segments = body.split(',').map(s => s.trim()).filter(Boolean);
      const name = segments[0] || 'Custom Homebrew';
      let dice = '';
      let dmgType = 'Untyped';
      let range = '60 ft.';
      let saveType = 'Reflex';
      let dcFormula = '10 + floor(@level / 2) + @conMod';
      let hasSave = false;
      let rechargeDice = '';
      let actionType = 'passive';
      const effects = [];

      for (let i = 1; i < segments.length; i++) {
        const seg = segments[i];
        const kv = seg.match(/^([a-zA-Z_]+)\s*[:=]\s*(.+)$/);
        if (!kv) continue;
        const k = kv[1].toLowerCase().trim();
        const v = kv[2].trim();
        if (k === 'dmg' || k === 'damage') {
          const dm = v.match(/^(\d+d\d+(?:\s*[+-]\s*\d+)?)\s*(.*)$/i);
          if (dm) {
            dice = dm[1].replace(/\s+/g, '');
            if (dm[2]) dmgType = dm[2].trim();
          } else {
            dice = v;
          }
          if (actionType === 'passive') actionType = 'standard';
        } else if (k === 'range' || k === 'area') {
          range = v;
        } else if (k === 'save' || k === 'dc') {
          hasSave = true;
          const sm = v.match(/^(Fortitude|Fort|Reflex|Ref|Will)\s*(.*)$/i);
          if (sm) {
            const st = sm[1].toLowerCase();
            saveType = st.startsWith('fort') ? 'Fortitude' : (st.startsWith('ref') ? 'Reflex' : 'Will');
            if (sm[2]) dcFormula = sm[2].replace(/^dc\s*[:=]?\s*/i, '').trim();
          } else {
            dcFormula = v.replace(/^dc\s*[:=]?\s*/i, '').trim();
          }
        } else if (k === 'recharge' || k === 'cooldown') {
          rechargeDice = v.replace(/\s*(turns?|rounds?)\b/ig, '').replace(/\s+/g, '');
        } else if (k === 'action' || k === 'act') {
          const al = v.toLowerCase();
          if (al.startsWith('mov')) actionType = 'move';
          else if (al.startsWith('swi')) actionType = 'swift';
          else if (al.startsWith('imm')) actionType = 'immediate';
          else if (al.startsWith('ful')) actionType = 'full';
          else if (al.startsWith('fre')) actionType = 'free';
          else if (al.startsWith('std') || al.startsWith('sta')) actionType = 'standard';
          else actionType = 'passive';
        } else if (k === 'mod' || k === 'bonus') {
          const mm = v.match(/^([+-]?\d+|\S+)\s+to\s+([a-zA-Z._]+)(?:\s+\(([^)]+)\))?/i);
          if (mm) {
            const valNum = Number(mm[1]);
            effects.push({
              type: 'stat',
              targets: [mm[2].trim()],
              mode: 'flat',
              ...(Number.isFinite(valNum) ? { value: valNum } : { formula: mm[1] }),
              btype: mm[3] ? mm[3].trim() : 'Untyped'
            });
          }
        } else if (k === 'resist' || k === 'resistance') {
          const rm = v.match(/^([a-zA-Z]+)\s+(\d+)/i);
          if (rm) {
            effects.push({ type: 'defense', kind: 'resistance', dmgType: rm[1], value: Number(rm[2]) || 10 });
          }
        }
      }
      if (dice) {
        effects.push({ type: 'roll', kind: 'Damage', dice: dice, dmgType: dmgType, crit: false });
      }

      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
      const actLabelMap = {
        move: 'Move Action',
        standard: 'Standard Action',
        swift: 'Swift Action',
        immediate: 'Immediate Action',
        full: 'Full-Round Action',
        free: 'Free Action',
        passive: 'Passive'
      };
      const entry = {
        schemaVersion: 3,
        id: `pack_dm_custom:${slug}`,
        name: name,
        type: dice ? 'Special Ability' : 'Homebrew',
        category: dice ? 'Special Ability' : 'Homebrew',
        source: 'Spotlight Lego Terminal',
        action: actLabelMap[actionType] || 'Standard Action',
        actionType: actionType,
        range: range,
        save: hasSave ? `${saveType} half` : (dice ? `${saveType} half` : 'None'),
        dcFormula: (hasSave || dice) ? dcFormula : '',
        rechargeDice: rechargeDice || '',
        benefit: `${name}${dice ? ` — ${dice} ${dmgType} damage (${range}, ${actLabelMap[actionType] || 'Standard Action'}${rechargeDice ? `, Recharge ${rechargeDice} rounds` : ''})` : ''}`,
        effects: effects,
        resources: rechargeDice ? [{
          id: `res_${slug}_recharge`,
          name: `${name} Recharge`,
          rechargeModel: 'cooldown_turns',
          rechargeFormula: rechargeDice,
          cooldownRemaining: 0
        }] : [],
        modes: dice ? [{
          id: `mode_${slug}`,
          name: `Use ${name}`,
          actionType: actionType,
          range: range,
          area: { shape: 'line', sizeFt: parseInt(range, 10) || 60 },
          save: { type: saveType, dcFormula: dcFormula, onSave: 'half' },
          effects: [{ type: 'roll', kind: 'Damage', dice: dice, dmgType: dmgType, crit: false }],
          resourceCost: rechargeDice ? { resourceId: `res_${slug}_recharge`, rollCooldownOnUse: true } : undefined
        }] : [],
        grants: [],
        choices: []
      };
      return entry;
    }

    function _getLevelFeatSlotDiagnostics(targetLevelNum) {
      const lvl = Math.max(1, Math.min(30, Number(targetLevelNum) || 1));
      const prog = (typeof character !== 'undefined' && Array.isArray(character.levelProgression)) ? character.levelProgression : [];
      const row = prog[lvl - 1] || null;
      const existingFeats = (row && Array.isArray(row.feats)) ? row.feats : [];
      const isGeneralLevel = (lvl === 1 || lvl % 3 === 0);
      const className = (row && row.className) ? row.className : ((character && character.classes) ? String(character.classes).split(' ')[0] : 'Fighter');
      const isFighterBonusLevel = /fighter/i.test(className) && (lvl === 1 || lvl % 2 === 0);
      const hasRegularTaken = existingFeats.some(f => !/\[(Bonus|Extra Bonus|Homebrew|Flaw|Flaw Bonus|Racial|Extra Racial|Invocation)\]/i.test(String(f)));
      const hasClassBonusTaken = existingFeats.some(f => /\[(Bonus|Extra Bonus)\]/i.test(String(f)));
      const nextGeneralLvl = [1, 3, 6, 9, 12, 15, 18, 21, 24, 27, 30].find(n => n > lvl) || 3;

      return {
        level: lvl,
        className,
        isGeneralLevel,
        isFighterBonusLevel,
        hasRegularTaken,
        hasClassBonusTaken,
        existingFeats,
        nextGeneralLvl
      };
    }

    function onSpotlightTerminalInput(rawVal, _isFallback = false) {
      const resultsEl = document.getElementById('spotlight-terminal-results');
      if (!resultsEl) return;
      if (!_isFallback) renderSpotlightTokenChips(rawVal);
      const q = String(rawVal || '').trim();
      _spotlightTerminalItems = [];
      _spotlightTerminalActiveIndex = 0;

      // 1. Empty State -> Show Character Synergy Suggestions & Quick Command Guide
      if (!q) {
        const { ownedIds, ownedNames } = _collectCharacterOwnedSets(typeof character !== 'undefined' ? character : null);
        const catalog = (typeof getCombinedFeatCatalog === 'function') ? getCombinedFeatCatalog(true) : [];
        const homebrewBoons = catalog.filter(entry => entry && (entry.pack || (entry.id && String(entry.id).includes(':') && !String(entry.id).startsWith('srd:')) || entry.category === 'Homebrew'));

        const synergyCards = homebrewBoons.slice(0, 6).map((b, idx) => {
          const reqFeats = (b.requires && Array.isArray(b.requires.feats)) ? b.requires.feats : [];
          const hasV25Pred = Boolean(b.requires && (b.requires.all || b.requires.any || b.requires.has || b.requires.not));
          const reqMet = hasV25Pred && typeof RuleEngine !== 'undefined' && typeof RuleEngine.evaluatePredicate === 'function'
            ? RuleEngine.evaluatePredicate(b.requires, character || {}, { ownedIds })
            : reqFeats.every(rf => {
                const rfStr = String(rf).trim();
                const rfSlug = rfStr.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
                return ownedIds.has(rfStr) || ownedIds.has(rfSlug) || ownedNames.has(rfStr.toLowerCase());
              });
          const bId = String(b.id || '').trim();
          const bShortId = bId.split(':').pop();
          const isOwned = (bId && (ownedIds.has(bId) || (bShortId && ownedIds.has(bShortId)))) || ownedNames.has(String(b.name || '').toLowerCase().trim());
          _spotlightTerminalItems.push({
            type: 'ADD_BOON',
            entry: b,
            autocomplete: `boon: ${b.name}`
          });
          return `
            <div data-action="combat:exec-spotlight-item" data-item-idx="${idx}" class="p-2.5 rounded-xl border transition cursor-pointer flex items-center justify-between gap-2 ${idx === 0 ? 'bg-slate-900 border-cyan-500/80' : 'bg-slate-900/50 border-slate-800 hover:border-slate-700'}">
              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-2 flex-wrap">
                  <span class="font-bold text-white text-xs">${_escTermHtml(b.name)}</span>
                  <span class="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${(reqFeats.length > 0 || hasV25Pred) ? (reqMet ? 'bg-emerald-950 text-emerald-300 border border-emerald-700' : 'bg-amber-950 text-amber-300 border border-amber-700') : 'bg-purple-950 text-purple-300 border border-purple-800'}">
                    ${(reqFeats.length > 0 || hasV25Pred) ? (reqMet ? '✨ Synergy Ready' : `Requires: ${_escTermHtml(reqFeats.join(' + ') || 'Prerequisites')}`) : _escTermHtml(b.type || 'Homebrew')}
                  </span>
                  ${isOwned ? '<span class="px-1.5 py-0.5 rounded bg-emerald-950 text-emerald-400 text-[10px] font-bold">✅ Owned</span>' : ''}
                </div>
                <p class="text-[11px] text-slate-400 truncate mt-0.5">${_escTermHtml(b.benefit || b.description || '')}</p>
              </div>
              <span class="px-2 py-1 rounded bg-cyan-950 text-cyan-300 border border-cyan-700/60 font-mono text-[10px] font-bold shrink-0">Enter ↵</span>
            </div>
          `;
        }).join('');

        resultsEl.innerHTML = `
          <div class="space-y-2">
            <div class="flex items-center justify-between text-[11px] text-slate-400 px-1">
              <span class="font-bold text-cyan-300 uppercase tracking-wider">🐉 Available DM Draconic Path, Synergies &amp; Boons</span>
              <span class="font-mono text-[10px]">Type <code class="text-purple-300">lvl 5, feat: clave</code> or <code class="text-amber-300">boon: ...</code></span>
            </div>
            ${synergyCards || '<div class="p-3 text-slate-400 text-xs">Type a command above to begin.</div>'}
          </div>
        `;
        return;
      }

      // 2. Command Family A: `lvl <N>, feat: <query>` or `feat: <query>`
      const _termFuzzyScore = (qStr, targetName, haystack = '') => {
        if (!qStr) return 100;
        if (typeof SrdCompendium !== 'undefined' && typeof SrdCompendium.fuzzyScore === 'function') {
          return SrdCompendium.fuzzyScore(qStr, targetName, haystack);
        }
        const ql = String(qStr).toLowerCase().trim();
        const nl = String(targetName || '').toLowerCase().trim();
        if (nl === ql) return 1000;
        if (nl.startsWith(ql)) return 500;
        if (nl.includes(ql)) return 300;
        if (String(haystack || '').toLowerCase().includes(ql)) return 150;
        return 0;
      };

      const lvlFeatMatch = q.match(/^(?:(?:lvl|level)\s*(\d+)\s*[,:]?\s*)?feat\s*:\s*(.*)$/i);
      if (lvlFeatMatch) {
        const targetLvl = lvlFeatMatch[1] ? parseInt(lvlFeatMatch[1], 10) : ((character && character.level) || 1);
        const featQuery = (lvlFeatMatch[2] || '').trim();
        const slotDiag = _getLevelFeatSlotDiagnostics(targetLvl);
        const catalog = (typeof getCombinedFeatCatalog === 'function') ? getCombinedFeatCatalog(true) : [];

        const matches = catalog
          .map(f => {
            const fScore = featQuery ? _termFuzzyScore(featQuery, f.name, `${f.benefit || ''} ${f.category || ''}`) : 100;
            const legacyMatch = !featQuery || (typeof matchesFeatSearchQuery === 'function' ? matchesFeatSearchQuery(f, featQuery) : false);
            const relScore = featQuery && typeof getFeatSearchRelevance === 'function' ? getFeatSearchRelevance(f, featQuery) : 0;
            const score = Math.max(fScore, legacyMatch ? Math.max(50, relScore) : 0);
            return {
              feat: f,
              score,
              pEval: typeof checkFeatPrerequisites === 'function' ? checkFeatPrerequisites(f, 0, targetLvl - 1) : { allMet: true, checks: [] }
            };
          })
          .filter(m => !featQuery || m.score > 0)
          .sort((a, b) => {
            if (b.score !== a.score) return b.score - a.score;
            return (a.feat.name || '').localeCompare(b.feat.name || '');
          })
          .slice(0, 8);

        let slotAlertHtml = '';
        if (!slotDiag.isGeneralLevel && !slotDiag.isFighterBonusLevel) {
          slotAlertHtml = `
            <div class="p-2.5 rounded-xl bg-amber-950/70 border border-amber-600/70 text-amber-200 text-[11px] flex items-center justify-between gap-2">
              <div>
                <span class="font-bold">⚠️ D&amp;D 3.5e RAW Slot Notice (Level ${targetLvl}):</span>
                <span>General Feats are gained at Levels 1, 3, 6, 9, 12, 15, 18. Selecting a feat at Level ${targetLvl} will add it as a <strong>[Class Bonus Feat]</strong> or <strong>[Homebrew]</strong>, or you can route it to Level ${slotDiag.nextGeneralLvl}.</span>
              </div>
            </div>
          `;
        } else if (slotDiag.hasRegularTaken) {
          slotAlertHtml = `
            <div class="p-2 rounded-xl bg-indigo-950/70 border border-indigo-600/60 text-indigo-200 text-[11px]">
              ℹ️ Level ${targetLvl} already has a General Feat (${_escTermHtml(slotDiag.existingFeats.join(', '))}). Pressing Enter will add as a <strong>Bonus / DM Grant Feat</strong> at Level ${targetLvl}.
            </div>
          `;
        }

        if (matches.length === 0) {
          resultsEl.innerHTML = `${slotAlertHtml}<div class="p-4 text-center text-slate-400">No feats matched "${_escTermHtml(featQuery)}".</div>`;
          return;
        }

        const rowsHtml = matches.map((m, idx) => {
          const f = m.feat;
          const isQual = m.pEval.allMet && !m.pEval.isAlreadyKnownFromClass;
          const slotMode = (!slotDiag.isGeneralLevel || slotDiag.hasRegularTaken)
            ? (slotDiag.isFighterBonusLevel && !slotDiag.hasClassBonusTaken ? 'Class Bonus Feat' : 'Homebrew')
            : 'Regular Feat';
          _spotlightTerminalItems.push({
            type: 'ADD_LEVEL_FEAT',
            level: targetLvl,
            feat: f,
            slotMode: slotMode,
            nextGeneralLvl: slotDiag.nextGeneralLvl,
            autocomplete: `lvl ${targetLvl}, feat: ${f.name}`
          });

          const prereqPills = (m.pEval.checks || []).map(c =>
            `<span class="px-1.5 py-0.5 rounded font-mono text-[10px] ${c.met ? 'bg-emerald-950 text-emerald-300 border border-emerald-700/50' : 'bg-rose-950 text-rose-300 border border-rose-700/60 font-bold'}">${_escTermHtml(c.label)} ${c.met ? '✓' : '✗'}</span>`
          ).join('');

          return `
            <div data-action="combat:exec-spotlight-item" data-item-idx="${idx}" class="p-2.5 rounded-xl border transition cursor-pointer flex items-center justify-between gap-3 ${idx === _spotlightTerminalActiveIndex ? 'bg-slate-900 border-cyan-400 shadow-lg' : 'bg-slate-900/50 border-slate-800 hover:border-slate-700'}">
              <div class="min-w-0 flex-1 space-y-1">
                <div class="flex items-center gap-2 flex-wrap">
                  <span class="font-bold text-white text-xs">${_escTermHtml(f.name)}</span>
                  <span class="px-1.5 py-0.5 rounded text-[10px] font-bold ${isQual ? 'bg-emerald-950 text-emerald-300 border border-emerald-700' : 'bg-rose-950 text-rose-300 border border-rose-700'}">${isQual ? '✅ Qualified' : '⚠️ Prereq / DM Override'}</span>
                  <span class="px-1.5 py-0.5 rounded bg-purple-950 text-purple-300 border border-purple-800 text-[10px] font-mono">Lvl ${targetLvl} • ${_escTermHtml(slotMode)}</span>
                  ${f.isFighterBonusFeat ? '<span class="px-1.5 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-800 text-[10px]">⚔️ Fighter Bonus</span>' : ''}
                </div>
                ${prereqPills ? `<div class="flex flex-wrap gap-1">${prereqPills}</div>` : ''}
                <p class="text-[11px] text-slate-400 truncate">${_escTermHtml(f.benefit || '')}</p>
              </div>
              <div class="flex items-center gap-1.5 shrink-0">
                ${!slotDiag.isGeneralLevel ? `<button type="button" data-action="combat:exec-spotlight-feat-at-level" data-item-idx="${idx}" data-level="${slotDiag.nextGeneralLvl}" data-slot-mode="Regular Feat" class="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-700/60 font-mono text-[10px] font-bold cursor-pointer" title="Add to next legal 3.5e General Feat slot (Level ${slotDiag.nextGeneralLvl})">Lvl ${slotDiag.nextGeneralLvl}</button>` : ''}
                <span class="px-2 py-1 rounded bg-cyan-950 text-cyan-300 border border-cyan-700/60 font-mono text-[10px] font-bold">Enter ↵</span>
              </div>
            </div>
          `;
        }).join('');

        resultsEl.innerHTML = `<div class="space-y-2">${slotAlertHtml}${rowsHtml}</div>`;
        return;
      }

      // 3. Command Family B: `boon: <Name>, dmg: 4d8 Acid, range: 60ft, recharge: 1d4+1, action: move`
      if (/^boon\s*:/i.test(q)) {
        const subBoonQ = q.replace(/^boon\s*:\s*/i, '').trim();
        const catalog = (typeof getCombinedFeatCatalog === 'function') ? getCombinedFeatCatalog(true) : [];
        const matchedCatalogBoons = (!subBoonQ.includes(',') && subBoonQ)
          ? catalog
              .filter(entry => entry && (entry.type === 'Homebrew' || entry.category === 'Homebrew' || entry.pack))
              .map(b => ({ b, sc: _termFuzzyScore(subBoonQ, b.name, b.benefit || b.description || '') }))
              .filter(x => x.sc > 0)
              .sort((a, b) => b.sc - a.sc)
              .slice(0, 5)
              .map(x => x.b)
          : [];

        const matchedBoonRows = matchedCatalogBoons.map(b => {
          const idx = _spotlightTerminalItems.length;
          _spotlightTerminalItems.push({
            type: 'ADD_BOON',
            entry: b,
            autocomplete: `boon: ${b.name}`
          });
          return `
            <div data-action="combat:exec-spotlight-item" data-item-idx="${idx}" class="p-2.5 rounded-xl border transition cursor-pointer flex items-center justify-between gap-2 ${idx === 0 ? 'bg-slate-900 border-amber-500/80' : 'bg-slate-900/50 border-slate-800 hover:border-slate-700'}">
              <div class="min-w-0 flex-1">
                <div class="text-xs font-bold text-white">${_escTermHtml(b.name)} <span class="text-[10px] font-mono text-amber-300">(${_escTermHtml(b.type || 'Homebrew')})</span></div>
                <div class="text-[11px] text-slate-400 truncate">${_escTermHtml(b.benefit || b.description || '')}</div>
              </div>
              <span class="px-2 py-1 rounded bg-amber-950 text-amber-300 border border-amber-700 font-mono text-[10px] font-bold">Add ↵</span>
            </div>
          `;
        }).join('');

        const parsedBoon = _parseInlineBoonDsl(q);
        if (parsedBoon) {
          const interactionMap = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getObjectInteractionMap === 'function')
            ? RuleEngine.getObjectInteractionMap(parsedBoon, character)
            : { boundUiTargets: ['CombatSpecialAttacksPanel'], links: [] };

          const synthIdx = _spotlightTerminalItems.length;
          _spotlightTerminalItems.push({
            type: 'CREATE_INLINE_BOON',
            entry: parsedBoon,
            autocomplete: q
          });

          const targetBadges = (interactionMap.boundUiTargets || interactionMap.nodes || []).map(t =>
            `<span class="px-2 py-0.5 rounded bg-cyan-950 text-cyan-300 border font-mono text-[10px] font-bold">🔗 ${_escTermHtml(t)}</span>`
          ).join('');

          const linkRows = (interactionMap.links || []).map(l =>
            `<div class="text-[10px] font-mono text-slate-300 flex items-center gap-1.5"><span class="text-emerald-400">●</span> <span><strong>${_escTermHtml(l.widget)}:</strong> ${_escTermHtml(l.detail)}</span></div>`
          ).join('');

          resultsEl.innerHTML = `
            <div class="space-y-2">
              ${matchedBoonRows}
              <div class="p-3 rounded-xl bg-slate-900 border border-cyan-500/80 space-y-2.5">
                <div class="flex items-center justify-between gap-2">
                  <div>
                    <div class="text-xs font-black text-white flex items-center gap-2">
                      <span>⚡ Live V2.5 Lego Assembly Preview: ${_escTermHtml(parsedBoon.name)}</span>
                      <span class="px-2 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-700 text-[10px] font-mono">${_escTermHtml(parsedBoon.action)}</span>
                    </div>
                    <p class="text-[11px] text-slate-300 mt-0.5">${_escTermHtml(parsedBoon.benefit)}</p>
                  </div>
                  <button type="button" data-action="combat:exec-spotlight-item" data-item-idx="${synthIdx}" class="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-mono font-bold text-xs shadow cursor-pointer shrink-0">➕ Bind &amp; Add (Enter ↵)</button>
                </div>
                <div class="p-2.5 rounded-lg bg-slate-950 border border-slate-800 space-y-1.5">
                  <div class="text-[10px] font-bold text-cyan-400 uppercase tracking-wider">🗺️ Automatic Page Object Interaction Map</div>
                  <div class="flex flex-wrap gap-1.5">${targetBadges}</div>
                  <div class="space-y-1 pt-1">${linkRows}</div>
                </div>
              </div>
            </div>
          `;
          return;
        }
      }

      // 4. Command Family C: `synergy:` (Character-Aware Draconic Path & Boon Filter)
      if (/^synergy/i.test(q)) {
        const { ownedIds, ownedNames } = _collectCharacterOwnedSets(typeof character !== 'undefined' ? character : null);
        const catalog = (typeof getCombinedFeatCatalog === 'function') ? getCombinedFeatCatalog(true) : [];
        const homebrewBoons = catalog.filter(entry => entry && (entry.pack || (entry.id && String(entry.id).includes(':') && !String(entry.id).startsWith('srd:')) || entry.category === 'Homebrew'));

        const cards = homebrewBoons.map((b, idx) => {
          const reqFeats = (b.requires && Array.isArray(b.requires.feats)) ? b.requires.feats : [];
          const hasV25Pred = Boolean(b.requires && (b.requires.all || b.requires.any || b.requires.has || b.requires.not));
          const reqMet = hasV25Pred && typeof RuleEngine !== 'undefined' && typeof RuleEngine.evaluatePredicate === 'function'
            ? RuleEngine.evaluatePredicate(b.requires, character || {}, { ownedIds })
            : reqFeats.every(rf => {
                const rfStr = String(rf).trim();
                const rfSlug = rfStr.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
                return ownedIds.has(rfStr) || ownedIds.has(rfSlug) || ownedNames.has(rfStr.toLowerCase());
              });
          _spotlightTerminalItems.push({
            type: 'ADD_BOON',
            entry: b,
            autocomplete: `boon: ${b.name}`
          });
          return `
            <div data-action="combat:exec-spotlight-item" data-item-idx="${idx}" class="p-2.5 rounded-xl border transition cursor-pointer flex items-center justify-between gap-2 ${idx === 0 ? 'bg-slate-900 border-emerald-500/80' : 'bg-slate-900/50 border-slate-800 hover:border-slate-700'}">
              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-2 flex-wrap">
                  <span class="font-bold text-white text-xs">${_escTermHtml(b.name)}</span>
                  <span class="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${(reqFeats.length > 0 || hasV25Pred) ? (reqMet ? 'bg-emerald-950 text-emerald-300 border border-emerald-600' : 'bg-amber-950 text-amber-300 border border-amber-700') : 'bg-purple-950 text-purple-300 border border-purple-800'}">
                    ${(reqFeats.length > 0 || hasV25Pred) ? (reqMet ? '✅ Synergy Unlocked!' : `🔒 Requires: ${_escTermHtml(reqFeats.join(' + ') || 'Prerequisites')}`) : 'Base Draconic / Lesser Boon'}
                  </span>
                </div>
                <p class="text-[11px] text-slate-400 mt-0.5">${_escTermHtml(b.benefit || '')}</p>
              </div>
              <span class="px-2 py-1 rounded bg-emerald-950 text-emerald-300 border border-emerald-700/60 font-mono text-[10px] font-bold">Add ↵</span>
            </div>
          `;
        }).join('');
        resultsEl.innerHTML = `<div class="space-y-2">${cards}</div>`;
        return;
      }

      // 5. Command Family D: Live Combat (`use: <ability>`, `hp: -15 acid`, `nr` / `next round`)
      if (/^(nr|next\s*round|end\s*turn)$/i.test(q)) {
        _spotlightTerminalItems.push({
          type: 'NEXT_ROUND',
          autocomplete: 'nr'
        });
        resultsEl.innerHTML = `
          <div data-action="combat:exec-spotlight-item" data-item-idx="0" class="p-3 rounded-xl bg-slate-900 border border-teal-500/80 flex items-center justify-between cursor-pointer">
            <div>
              <div class="text-xs font-bold text-white">⏱️ Advance Combat Round &amp; Tick Cooldowns</div>
              <div class="text-[11px] text-slate-400">Resets Standard/Move/Swift actions (respecting Immediate Action swift-lock) and decrements active breath/ability recharge timers.</div>
            </div>
            <span class="px-2.5 py-1 rounded bg-teal-950 text-teal-300 border border-teal-700 font-mono text-xs font-bold">Enter ↵</span>
          </div>
        `;
        return;
      }

      const hpMatch = q.match(/^hp\s*:\s*([+-]?\d+)\s*([a-zA-Z]*)$/i);
      if (hpMatch) {
        const rawDelta = parseInt(hpMatch[1], 10) || 0;
        const dmgType = (hpMatch[2] || '').trim();
        _spotlightTerminalItems.push({
          type: 'HP_ADJUST',
          delta: rawDelta,
          damageType: dmgType,
          autocomplete: q
        });
        resultsEl.innerHTML = `
          <div data-action="combat:exec-spotlight-item" data-item-idx="0" class="p-3 rounded-xl bg-slate-900 border border-sky-500/80 flex items-center justify-between cursor-pointer">
            <div>
              <div class="text-xs font-bold text-white">${rawDelta < 0 ? `🩸 Apply ${Math.abs(rawDelta)} ${_escTermHtml(dmgType || 'Physical')} Damage (with V2.5 Defense/Absorption Evaluation)` : `💚 Heal +${rawDelta} HP`}</div>
              <div class="text-[11px] text-slate-400">Evaluates active Energy Resistance, Immunity, Vulnerability, DR, and Elemental Absorption before modifying HP.</div>
            </div>
            <span class="px-2.5 py-1 rounded bg-sky-950 text-sky-300 border border-sky-700 font-mono text-xs font-bold">Enter ↵</span>
          </div>
        `;
        return;
      }

      const useMatch = q.match(/^use\s*:\s*(.*)$/i);
      if (useMatch) {
        const subQ = (useMatch[1] || '').toLowerCase().trim();
        const abilities = typeof getCharacterAllSpecialCards === 'function' ? getCharacterAllSpecialCards(character) : [];
        const filtered = abilities
          .map(a => ({ a, sc: subQ ? _termFuzzyScore(subQ, a.name, a.dmgType || '') : 100 }))
          .filter(x => !subQ || x.sc > 0)
          .sort((x, y) => y.sc - x.sc)
          .map(x => x.a);
        if (filtered.length === 0) {
          resultsEl.innerHTML = `<div class="p-3 text-slate-400 text-xs">No active combat special attacks matched "${_escTermHtml(subQ)}".</div>`;
          return;
        }
        resultsEl.innerHTML = filtered.map((a, idx) => {
          _spotlightTerminalItems.push({
            type: 'USE_ABILITY',
            abilityIndex: abilities.indexOf(a),
            ability: a,
            autocomplete: `use: ${a.name}`
          });
          return `
            <div data-action="combat:exec-spotlight-item" data-item-idx="${idx}" class="p-2.5 rounded-xl border transition cursor-pointer flex items-center justify-between gap-2 ${idx === 0 ? 'bg-slate-900 border-rose-500/80' : 'bg-slate-900/50 border-slate-800'}">
              <div>
                <div class="text-xs font-bold text-white">${_escTermHtml(a.name)} <span class="text-[10px] font-mono text-amber-300">(${_escTermHtml(a.action || 'Standard')})</span></div>
                <div class="text-[11px] text-slate-400">${a.dice ? `Damage: ${_escTermHtml(a.dice)} ${_escTermHtml(a.dmgType || '')}` : ''} ${a.dc ? `• DC ${_escTermHtml(a.dc)} ${_escTermHtml(a.save || '')}` : ''}</div>
              </div>
              <span class="px-2 py-1 rounded bg-rose-950 text-rose-300 border border-rose-700 font-mono text-[10px] font-bold">Trigger ↵</span>
            </div>
          `;
        }).join('');
        return;
      }

      // 5.5. Phase P6 Command Families: `item:`, `spell:`, `buff:`, `stat:`
      const parsedCmd = parseSpotlightCommand(q);
      if (parsedCmd && parsedCmd.cmd === 'item') {
        const subQ = (parsedCmd.arg || '').trim();
        let hits = [];
        if (typeof RuleMaster !== 'undefined' && typeof RuleMaster.resolveLocalZeroTokenQuery === 'function' && subQ) {
          hits = RuleMaster.resolveLocalZeroTokenQuery(subQ).filter(e => e && !['Feat', 'Spell', 'Deity', 'Domain', 'Race', 'Class'].includes(e.type));
        }
        if (hits.length === 0 && typeof SrdCompendium !== 'undefined' && typeof SrdCompendium.search === 'function' && subQ) {
          hits = SrdCompendium.search(subQ, { type: ['Weapon', 'Armor', 'Shield', 'Item', 'MagicItem', 'AugmentationCrystal'], limit: 8 });
        }
        if (hits.length === 0 && typeof masterDb !== 'undefined' && Array.isArray(masterDb)) {
          hits = masterDb
            .filter(e => e && !['Feat', 'Spell'].includes(e.type))
            .map(e => ({ e, sc: subQ ? _termFuzzyScore(subQ, e.name, e.benefit || e.description || '') : 100 }))
            .filter(x => !subQ || x.sc > 0)
            .sort((a, b) => b.sc - a.sc)
            .slice(0, 8)
            .map(x => x.e);
        }
        if (hits.length === 0) {
          resultsEl.innerHTML = `<div class="p-3 text-slate-400 text-xs">Type an item name or V2 Forge query (e.g. <code class="text-indigo-300">item: +2 Keen Mithral Scimitar</code> or <code class="text-indigo-300">item: Cloak of Charisma +4</code>).</div>`;
          return;
        }
        resultsEl.innerHTML = hits.slice(0, 8).map((it, idx) => {
          _spotlightTerminalItems.push({ type: 'EQUIP_ITEM', entry: it, autocomplete: `item: ${it.name}` });
          return `
            <div data-action="combat:exec-spotlight-item" data-item-idx="${idx}" class="p-2.5 rounded-xl border transition cursor-pointer flex items-center justify-between gap-2 ${idx === 0 ? 'bg-slate-900 border-indigo-500/80' : 'bg-slate-900/50 border-slate-800'}">
              <div class="min-w-0 flex-1">
                <div class="text-xs font-bold text-white">${_escTermHtml(it.name)} <span class="text-[10px] font-mono text-indigo-300">(${_escTermHtml(it.slot || it.type || 'Item')})</span></div>
                <div class="text-[11px] text-slate-400 truncate">${_escTermHtml(it.benefit || it.description || '')}</div>
              </div>
              <span class="px-2 py-1 rounded bg-indigo-950 text-indigo-300 border border-indigo-700 font-mono text-[10px] font-bold">Equip ↵</span>
            </div>
          `;
        }).join('');
        return;
      }

      if (parsedCmd && parsedCmd.cmd === 'spell') {
        const subQ = (parsedCmd.arg || '').toLowerCase().trim();
        let hits = [];
        if (typeof window !== 'undefined' && window.SrdCompendium && typeof window.SrdCompendium.search === 'function' && subQ) {
          hits = window.SrdCompendium.search(subQ, { type: 'Spell', limit: 8 });
        }
        if (hits.length === 0 && typeof masterDb !== 'undefined' && Array.isArray(masterDb)) {
          hits = masterDb
            .filter(e => e && e.type === 'Spell')
            .map(e => ({ e, sc: subQ ? _termFuzzyScore(subQ, e.name, e.school || '') : 100 }))
            .filter(x => !subQ || x.sc > 0)
            .sort((a, b) => b.sc - a.sc)
            .slice(0, 8)
            .map(x => x.e);
        }
        if (hits.length === 0 && typeof RuleMaster !== 'undefined' && RuleMaster.canonicalDictionary && subQ && RuleMaster.canonicalDictionary[subQ]) {
          hits = [RuleMaster.canonicalDictionary[subQ]];
        }
        if (hits.length === 0) {
          resultsEl.innerHTML = `<div class="p-3 text-slate-400 text-xs">No spells matched "${_escTermHtml(subQ)}". Try <code>spell: Haste</code> or <code>spell: Fireball</code>.</div>`;
          return;
        }
        resultsEl.innerHTML = hits.slice(0, 8).map((sp, idx) => {
          _spotlightTerminalItems.push({ type: 'ADD_SPELL', entry: sp, level: parsedCmd.level, autocomplete: `spell: ${sp.name}` });
          return `
            <div data-action="combat:exec-spotlight-item" data-item-idx="${idx}" class="p-2.5 rounded-xl border transition cursor-pointer flex items-center justify-between gap-2 ${idx === 0 ? 'bg-slate-900 border-violet-500/80' : 'bg-slate-900/50 border-slate-800'}">
              <div class="min-w-0 flex-1">
                <div class="text-xs font-bold text-white">🔮 ${_escTermHtml(sp.name)} <span class="text-[10px] font-mono">(${_escTermHtml(sp.school || 'Spell')} • Lvl ${_escTermHtml(sp.level ?? parsedCmd.level ?? 1)})</span></div>
                <div class="text-[11px] text-slate-400 truncate">${_escTermHtml(sp.benefit || sp.description || '')}</div>
              </div>
              <span class="px-2 py-1 rounded border font-mono text-[10px] font-bold">Learn ↵</span>
            </div>
          `;
        }).join('');
        return;
      }

      if (parsedCmd && parsedCmd.cmd === 'buff') {
        const subQ = (parsedCmd.arg || '').toLowerCase().trim();
        const charBuffs = (character && Array.isArray(character.buffs)) ? character.buffs : [];
        const matchedBuffs = charBuffs
          .filter(b => b && b.name)
          .map(b => ({ b, sc: subQ ? _termFuzzyScore(subQ, b.name, b.summary || '') : 100 }))
          .filter(x => !subQ || x.sc > 0)
          .sort((a, b) => b.sc - a.sc)
          .map(x => x.b);
        const existingNames = new Set(charBuffs.map(b => String(b?.name || '').toLowerCase().trim()).filter(Boolean));
        const candidateTemplates = [];
        const seenCandNames = new Set();

        const addBuffCandidate = (rawObj) => {
          if (!rawObj || !rawObj.name) return;
          const nLower = String(rawObj.name).toLowerCase().trim();
          if (!nLower || existingNames.has(nLower) || seenCandNames.has(nLower)) return;
          const sc = subQ ? _termFuzzyScore(subQ, rawObj.name, rawObj.summary || rawObj.benefit || '') : 100;
          if (subQ && sc <= 0) return;
          let resolvedEffects = Array.isArray(rawObj.effects) ? JSON.parse(JSON.stringify(rawObj.effects)) : [];
          let resolvedFlags = (rawObj.ruleFlags && typeof rawObj.ruleFlags === 'object') ? JSON.parse(JSON.stringify(rawObj.ruleFlags)) : {};
          let summary = rawObj.summary || rawObj.benefit || rawObj.description || '';
          if (resolvedEffects.length === 0 && typeof RuleEngine !== 'undefined' && typeof RuleEngine.resolveSpellBuffSpec === 'function') {
            const spec = RuleEngine.resolveSpellBuffSpec({ name: rawObj.name, id: rawObj.id }, character, Number(character?.level) || 1);
            if (spec && spec.isBuffSpell) {
              if (Array.isArray(spec.effects)) resolvedEffects = JSON.parse(JSON.stringify(spec.effects));
              if (spec.ruleFlags) resolvedFlags = Object.assign({}, resolvedFlags, JSON.parse(JSON.stringify(spec.ruleFlags)));
              if (!summary && (spec.summaryText || spec.summary)) summary = spec.summaryText || spec.summary;
            }
          }
          if (resolvedEffects.length === 0 && Object.keys(resolvedFlags).length === 0 && String(rawObj.type || '').toLowerCase() !== 'buff') {
            return;
          }
          seenCandNames.add(nLower);
          candidateTemplates.push({
            id: rawObj.id || `buff_${nLower.replace(/[^a-z0-9]+/g, '_')}`,
            schemaVersion: 3,
            name: rawObj.name,
            type: 'Buff',
            source: rawObj.source || 'Spell',
            active: true,
            rounds: Number(rawObj.rounds) || 10,
            durationText: rawObj.durationText || rawObj.duration || '1 min / CL',
            summary: summary || 'V3 Spell/Buff Effect',
            effects: resolvedEffects,
            ruleFlags: resolvedFlags
          });
        };

        if (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getDefaultBuffs === 'function') {
          (RuleEngine.getDefaultBuffs() || []).forEach(addBuffCandidate);
        }
        if (typeof masterDb !== 'undefined' && Array.isArray(masterDb)) {
          masterDb.forEach(e => {
            if (!e) return;
            const t = String(e.type || e.category || '').toLowerCase();
            if (t === 'buff' || t === 'spell') addBuffCandidate(e);
          });
        }
        if (subQ && typeof SrdCompendium !== 'undefined' && typeof SrdCompendium.search === 'function') {
          (SrdCompendium.search(subQ, { type: 'Spell', limit: 8 }) || []).forEach(addBuffCandidate);
        }

        const combinedRows = [];
        matchedBuffs.slice(0, 6).forEach(b => {
          const idx = _spotlightTerminalItems.length;
          _spotlightTerminalItems.push({ type: 'TOGGLE_BUFF', buffId: b.id, buffName: b.name, autocomplete: `buff: ${b.name}` });
          combinedRows.push(`
            <div data-action="combat:exec-spotlight-item" data-item-idx="${idx}" class="p-2.5 rounded-xl border transition cursor-pointer flex items-center justify-between gap-2 ${idx === 0 ? 'bg-slate-900 border-pink-500/80' : 'bg-slate-900/50 border-slate-800'}">
              <div>
                <div class="text-xs font-bold text-white">${b.active ? '🟢' : '⚪'} ${_escTermHtml(b.name)}</div>
                <div class="text-[11px] text-slate-400">${b.active ? 'Currently Active — Press Enter to deactivate' : 'Inactive — Press Enter to activate'}</div>
              </div>
              <span class="px-2 py-1 rounded text-pink-300 border border-pink-700 font-mono text-[10px] font-bold">Toggle ↵</span>
            </div>
          `);
        });

        candidateTemplates.slice(0, Math.max(0, 8 - combinedRows.length)).forEach(tpl => {
          const idx = _spotlightTerminalItems.length;
          _spotlightTerminalItems.push({ type: 'TOGGLE_BUFF', buffName: tpl.name, buffTemplate: tpl, autocomplete: `buff: ${tpl.name}` });
          combinedRows.push(`
            <div data-action="combat:exec-spotlight-item" data-item-idx="${idx}" class="p-2.5 rounded-xl border transition cursor-pointer flex items-center justify-between gap-2 ${idx === 0 ? 'bg-slate-900 border-pink-500/80' : 'bg-slate-900/50 border-slate-800'}">
              <div>
                <div class="text-xs font-bold text-white">✨ Add &amp; Activate Buff: ${_escTermHtml(tpl.name)}</div>
                <div class="text-[11px] text-slate-400 line-clamp-1">${_escTermHtml(tpl.summary || 'Canonical V3 Buff')}</div>
              </div>
              <span class="px-2 py-1 rounded text-pink-300 border border-pink-700 font-mono text-[10px] font-bold">Activate ↵</span>
            </div>
          `);
        });

        resultsEl.innerHTML = combinedRows.length > 0
          ? combinedRows.join('')
          : `<div class="p-3 text-slate-400 text-xs">No matching buff or buff-capable spell found for "${_escTermHtml(subQ)}".</div>`;
        return;
      }

      if (parsedCmd && parsedCmd.cmd === 'stat') {
        const sm = String(parsedCmd.arg || '').match(/^(str|dex|con|int|wis|cha)\s*([+-=]?\s*\d+)$/i);
        if (!sm) {
          resultsEl.innerHTML = `<div class="p-3 text-slate-400 text-xs">Syntax: <code class="text-lime-300">stat: str +2</code> or <code class="text-lime-300">stat: cha = 18</code></div>`;
          return;
        }
        const abilKey = sm[1].toLowerCase();
        const rawNumStr = sm[2].replace(/\s+/g, '');
        const isSet = rawNumStr.startsWith('=') || (!rawNumStr.startsWith('+') && !rawNumStr.startsWith('-'));
        const numVal = parseInt(rawNumStr.replace(/^=/, ''), 10) || 0;
        _spotlightTerminalItems.push({
          type: 'STAT_ADJUST',
          ability: abilKey,
          isSet,
          value: numVal,
          autocomplete: `stat: ${abilKey} ${rawNumStr}`
        });
        const curBase = Number(character?.baseAbilities?.[abilKey] ?? character?.abilities?.[abilKey] ?? 10);
        const nextBase = isSet ? numVal : (curBase + numVal);
        resultsEl.innerHTML = `
          <div data-action="combat:exec-spotlight-item" data-item-idx="0" class="p-3 rounded-xl bg-slate-900 border flex items-center justify-between cursor-pointer">
            <div>
              <div class="text-xs font-bold text-white">💪 Adjust Base ${abilKey.toUpperCase()}: ${curBase} → <span class="text-lime-300">${nextBase}</span></div>
              <div class="text-[11px] text-slate-400">Updates base ability score and recalculates all dependent D&amp;D 3.5e modifiers, saves, and AC.</div>
            </div>
            <span class="px-2.5 py-1 rounded text-lime-300 border font-mono text-xs font-bold">Apply ↵</span>
          </div>
        `;
        return;
      }

      // Default Fallback: Fuzzy Feat & Homebrew Search across entire compendium
      onSpotlightTerminalInput(`feat: ${q}`, true);
    }

    function executeSpotlightTerminalFeatAtLevel(itemIdx, overrideLevel, overrideSlotMode) {
      const item = _spotlightTerminalItems[itemIdx];
      if (!item || item.type !== 'ADD_LEVEL_FEAT') return;
      item.level = overrideLevel;
      item.slotMode = overrideSlotMode || 'Regular Feat';
      executeSpotlightTerminalItem(itemIdx);
    }

    async function executeSpotlightTerminalItem(idx = _spotlightTerminalActiveIndex) {
      const item = _spotlightTerminalItems[idx];
      if (!item) return;

      if (item.type === 'ADD_LEVEL_FEAT') {
        _pushTerminalUndoSnapshot(`Add ${item.feat.name} at Level ${item.level}`);
        const lvlIdx = Math.max(0, (Number(item.level) || 1) - 1);
        if (typeof activeQuickLevelIndex !== 'undefined') {
          activeQuickLevelIndex = lvlIdx;
        }
        window.activeQuickLevelIndex = lvlIdx;
        const catEl = document.getElementById('quick-feat-category');
        if (catEl) catEl.value = item.slotMode || 'Regular Feat';
        const benEl = document.getElementById('quick-feat-benefit');
        if (benEl) benEl.value = item.feat.benefit || '';
        if (typeof confirmQuickLevelFeat === 'function') {
          // May wait on an in-page trait confirmation; save, render and close only after it settles.
          await confirmQuickLevelFeat(item.feat.name);
        } else if (typeof learnFeatObject === 'function') {
          learnFeatObject(item.feat);
        }
        if (typeof saveStateToStorage === 'function') saveStateToStorage(true);
        if (typeof renderAll === 'function') renderAll();
        toggleSpotlightTerminal(false);
        return;
      }

      if (item.type === 'CREATE_INLINE_BOON' || item.type === 'ADD_BOON') {
        const entry = item.entry;
        _pushTerminalUndoSnapshot(`Add ${entry.name}`);
        if (typeof learnFeatObject === 'function') {
          learnFeatObject(entry);
        }
        if (typeof saveStateToStorage === 'function') saveStateToStorage(true);
        if (typeof renderAll === 'function') renderAll();
        if (typeof showDiceTopToast === 'function') {
          showDiceTopToast({
            icon: '⚡',
            title: `${entry.name} Bound to Sheet`,
            breakdown: `${entry.benefit || entry.description || 'V2.5 Lego Object active.'}`,
            total: entry.action || 'ACTIVE'
          });
        }
        toggleSpotlightTerminal(false);
        return;
      }

      if (item.type === 'NEXT_ROUND') {
        _pushTerminalUndoSnapshot('Advance Combat Round');
        if (typeof advanceCombatRound === 'function') advanceCombatRound();
        toggleSpotlightTerminal(false);
        return;
      }

      if (item.type === 'USE_ABILITY') {
        _pushTerminalUndoSnapshot(`Use ${item.ability?.name || 'Ability'}`);
        if (typeof executeSpecialAttackAbilityRoll === 'function') {
          executeSpecialAttackAbilityRoll(item.abilityIndex);
        }
        toggleSpotlightTerminal(false);
        return;
      }

      if (item.type === 'HP_ADJUST') {
        _pushTerminalUndoSnapshot(`HP ${item.delta} ${item.damageType || ''}`);
        let finalDelta = item.delta;
        let note = '';
        if (finalDelta < 0 && item.damageType && typeof RuleEngine !== 'undefined' && typeof RuleEngine.evaluateLegoCharacter === 'function') {
          const evalRes = RuleEngine.evaluateLegoCharacter(character);
          if (typeof RuleEngine.applyIncomingDamage === 'function') {
            const dmgOut = RuleEngine.applyIncomingDamage(evalRes, Math.abs(finalDelta), item.damageType);
            finalDelta = dmgOut.finalDelta;
            note = dmgOut.note || '';
          }
        }
        if (character && character.hp) {
          const maxHp = Number(character.hp.max) || 999;
          const prevHp = Number(character.hp.current) || 0;
          if (finalDelta > 0) {
            const healCap = (typeof RuleEngine !== 'undefined' && RuleEngine.rulesets?.dnd35?.getEffectiveHealCap)
              ? RuleEngine.rulesets.dnd35.getEffectiveHealCap(character, maxHp)
              : maxHp;
            character.hp.current = prevHp < healCap ? Math.min(healCap, prevHp + finalDelta) : prevHp;
          } else {
            character.hp.current = Math.min(maxHp, prevHp + finalDelta);
          }
        }
        if (typeof saveStateToStorage === 'function') saveStateToStorage(true);
        if (typeof renderAll === 'function') renderAll();
        if (typeof showDiceTopToast === 'function') {
          showDiceTopToast({
            icon: finalDelta >= 0 ? '💚' : '🩸',
            title: note || (finalDelta >= 0 ? `Healed +${finalDelta} HP` : `Took ${Math.abs(finalDelta)} Damage`),
            breakdown: `Current HP: ${character?.hp?.current ?? 0} / ${character?.hp?.max ?? 0}`,
            total: `${finalDelta >= 0 ? '+' : ''}${finalDelta} HP`
          });
        }
        toggleSpotlightTerminal(false);
        return;
      }

      if (item.type === 'EQUIP_ITEM') {
        _pushTerminalUndoSnapshot(`Equip ${item.entry?.name || 'Item'}`);
        const lazyId = item.entry && item.entry.id;
        if (lazyId && typeof SrdCompendium !== 'undefined' && typeof SrdCompendium.isLazyEntry === 'function' &&
            SrdCompendium.isLazyEntry(lazyId) && typeof masterDb !== 'undefined' && Array.isArray(masterDb)) {
          // Tier-2 entry: load its chunk, copy it into customDb as an srd-snapshot, then equip the full record.
          SrdCompendium.ensureEntryInCustomDb(masterDb, lazyId).then((snap) => {
            if (snap && typeof RuleMaster !== 'undefined' && typeof RuleMaster.equipItem === 'function') RuleMaster.equipItem(snap);
          });
          toggleSpotlightTerminal(false);
          return;
        }
        // equipItem may wait on an in-page flaw / racial trait confirmation; close the terminal after it settles.
        if (typeof RuleMaster !== 'undefined' && typeof RuleMaster.equipItemWithChildren === 'function') {
          await RuleMaster.equipItemWithChildren(item.entry);
        } else if (typeof RuleMaster !== 'undefined' && typeof RuleMaster.equipItem === 'function') {
          await RuleMaster.equipItem(item.entry);
        }
        toggleSpotlightTerminal(false);
        return;
      }

      if (item.type === 'ADD_SPELL') {
        const sp = item.entry;
        _pushTerminalUndoSnapshot(`Learn Spell ${sp?.name || 'Spell'}`);
        if (character) {
          if (!Array.isArray(character.spells)) character.spells = [];
          if (!character.spells.some(s => String(s.name || '').toLowerCase() === String(sp.name || '').toLowerCase())) {
            character.spells.push({
              id: sp.id || `spell_${Date.now()}`,
              name: sp.name,
              level: Number(sp.level ?? item.level ?? 1) || 1,
              school: sp.school || 'Universal',
              desc: sp.benefit || sp.description || '',
              prepared: 1,
              cast: 0
            });
          }
        }
        if (typeof saveStateToStorage === 'function') saveStateToStorage(true);
        if (typeof renderAll === 'function') renderAll();
        toggleSpotlightTerminal(false);
        return;
      }

      if (item.type === 'TOGGLE_BUFF') {
        _pushTerminalUndoSnapshot(`Toggle Buff ${item.buffName || ''}`);
        if (character) {
          if (!Array.isArray(character.buffs)) character.buffs = [];
          let targetBuff = character.buffs.find(b => b && ((item.buffId && b.id === item.buffId) || String(b.name || '').toLowerCase() === String(item.buffName || '').toLowerCase()));
          if (!targetBuff && item.buffTemplate) {
            targetBuff = JSON.parse(JSON.stringify(item.buffTemplate));
            targetBuff.active = true;
            character.buffs.push(targetBuff);
          } else if (targetBuff) {
            targetBuff.active = !targetBuff.active;
          }
        }
        if (typeof saveStateToStorage === 'function') saveStateToStorage(true);
        if (typeof renderAll === 'function') renderAll();
        toggleSpotlightTerminal(false);
        return;
      }

      if (item.type === 'STAT_ADJUST') {
        const k = item.ability;
        _pushTerminalUndoSnapshot(`Stat ${k.toUpperCase()} ${item.isSet ? '=' : '+'}${item.value}`);
        if (character) {
          if (!character.baseAbilities) character.baseAbilities = Object.assign({ str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }, character.abilities || {});
          if (!character.abilities) character.abilities = Object.assign({}, character.baseAbilities);
          const cur = Number(character.baseAbilities[k] ?? character.abilities[k] ?? 10);
          const next = item.isSet ? item.value : (cur + item.value);
          character.baseAbilities[k] = next;
          character.abilities[k] = next;
        }
        if (typeof saveStateToStorage === 'function') saveStateToStorage(true);
        if (typeof renderAll === 'function') renderAll();
        toggleSpotlightTerminal(false);
      }
    }

    function onSpotlightTerminalKeydown(e) {
      if (!e) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        toggleSpotlightTerminal(false);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        undoLastTerminalAction();
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (_spotlightTerminalItems.length > 0) {
          _spotlightTerminalActiveIndex = (_spotlightTerminalActiveIndex + 1) % _spotlightTerminalItems.length;
        }
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (_spotlightTerminalItems.length > 0) {
          _spotlightTerminalActiveIndex = (_spotlightTerminalActiveIndex - 1 + _spotlightTerminalItems.length) % _spotlightTerminalItems.length;
        }
        return;
      }
      if (e.key === 'Tab') {
        const item = _spotlightTerminalItems[_spotlightTerminalActiveIndex];
        if (item && item.autocomplete) {
          e.preventDefault();
          setSpotlightTerminalSample(item.autocomplete);
        }
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        executeSpotlightTerminalItem(_spotlightTerminalActiveIndex);
      }
    }

    if (typeof document !== 'undefined' && !window._spotlightTerminalKeyListenerBound) {
      window._spotlightTerminalKeyListenerBound = true;
      document.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
          if (window.AiAssistant) return;
          e.preventDefault();
          toggleSpotlightTerminal();
          return;
        }
        const tag = (e.target && e.target.tagName) ? e.target.tagName.toUpperCase() : '';
        const isEditing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target && e.target.isContentEditable);
        if (!isEditing && e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
          e.preventDefault();
          toggleSpotlightTerminal(true);
        }
      });
    }

    window.toggleSpotlightTerminal = toggleSpotlightTerminal;
    window.onSpotlightTerminalInput = onSpotlightTerminalInput;
    window.onSpotlightTerminalKeydown = onSpotlightTerminalKeydown;
    window.setSpotlightTerminalSample = setSpotlightTerminalSample;
    window.executeSpotlightTerminalItem = executeSpotlightTerminalItem;
    window.executeSpotlightTerminalFeatAtLevel = executeSpotlightTerminalFeatAtLevel;
    window.undoLastTerminalAction = undoLastTerminalAction;
    window.undoLastTerminalCommand = undoLastTerminalAction;
    window.parseSpotlightCommand = parseSpotlightCommand;
    window.renderSpotlightTokenChips = renderSpotlightTokenChips;

    // --- PHASE R3 DELEGATED COMBAT ACTIONS & HOVER TOOLTIPS ---
    if (typeof Actions !== 'undefined' && typeof Actions.register === 'function') {
      Actions.register('combat:special-attack-roll', (el, data, event) => {
        if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
        if (data.abilityKey) {
          executeSpecialAttackAbilityRoll(data.abilityKey);
        } else {
          const idx = Number(data.idx);
          if (!isNaN(idx)) executeSpecialAttackAbilityRoll(idx);
        }
      });
      Actions.register('combat:special-attack-ready', (el, data, event) => {
        if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
        if (data.abilityKey) resetSpecialAttackCooldown(data.abilityKey);
      });
      Actions.register('combat:power-uses-reset', (el, data, event) => {
        if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
        if (data.abilityKey) resetPowerUsesManual(data.abilityKey);
      });
      Actions.register('combat:special-attack-recharge', (el, data, event) => {
        if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
        if (data.abilityKey) {
          rollSpecialAttackCooldownOnly(data.abilityKey);
        } else {
          const idx = Number(data.idx);
          if (!isNaN(idx)) rollSpecialAttackCooldownOnly(idx);
        }
      });
      Actions.register('combat:weapon-set-activate', (el, data, _event) => {
        const setNum = Number(data.setNum);
        if (setNum === 1 || setNum === 2) activateWeaponSet(setNum);
      });
      Actions.register('combat:toggle-situational-rider', (el, data, event) => {
        if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
        if (data.weaponKey && data.riderId) toggleSessionSituationalRider(data.weaponKey, data.riderId);
      });
      Actions.register('combat:melee-fixed-toggle', (el, data, _event) => {
        if (data.modKey) toggleFixedMeleeModifier(data.modKey);
      });
      Actions.register('combat:melee-mod-toggle', (el, data, _event) => {
        const idx = Number(data.idx);
        if (!isNaN(idx) && idx >= 0) toggleModifier(idx);
      });
      Actions.register('combat:melee-mod-move', (el, data, event) => {
        if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
        const idx = Number(data.idx);
        const delta = Number(data.delta);
        if (!isNaN(idx) && !isNaN(delta)) moveMeleeModifierOrder(idx, delta, event);
      });
      Actions.register('combat:defense-mod-toggle', (el, data, _event) => {
        const modId = data.modId;
        if (modId === 'fightingDefensively') onToggleFightingDefensively();
        else if (modId === 'totalDefense') onToggleTotalDefense();
        else if (modId === 'shieldBlock') triggerShieldBlockReaction();
      });
      Actions.register('combat:ranged-mod-toggle', (el, data, _event) => {
        if (data.modKey) onRangedModifierToggle(data.modKey);
      });
      Actions.register('combat:ranged-mod-move', (el, data, event) => {
        if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
        const idx = Number(data.idx);
        const delta = Number(data.delta);
        if (!isNaN(idx) && !isNaN(delta)) moveRangedModifierOrder(idx, delta, event);
      });
      Actions.register('combat:attack-chain-roll', (el, data, _event) => {
        const idx = Number(data.idx);
        if (!isNaN(idx)) rollAttackChainItemByIndex(idx);
      });
      Actions.register('combat:full-attack-roll', (el, data, _event) => {
        const isCustom = data.custom === 'true';
        executeFullAttackRoll(isCustom);
      });
      Actions.register('combat:defense-pill-click', (el, data, _event) => {
        if (data.pillType === 'reaction_mode') {
          triggerReactiveLegoModeFromCockpit(data.entryId || '', data.modeId || '');
        } else if (data.featName && typeof showFeatDetail === 'function') {
          showFeatDetail(data.featName, null, 'ability');
        }
      });
      Actions.register('combat:buff-toggle', (el, data, _event) => {
        const idx = Number(data.buffIdx);
        if (!isNaN(idx)) toggleCombatBuffActive(idx);
      });
      Actions.register('combat:buff-pin', (el, data, event) => {
        if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
        if (data.buffId && typeof toggleBuffCombatPin === 'function') {
          toggleBuffCombatPin(data.buffId);
        }
      });
      Actions.register('combat:buff-remove', (el, data, _event) => {
        const idx = Number(data.buffIdx);
        if (!isNaN(idx)) {
          const targetB = Array.isArray(character?.buffs) ? character.buffs[idx] : null;
          if (targetB && targetB._outgoingOfferId && typeof sendCampaignBuffRevoke === 'function') {
            sendCampaignBuffRevoke(targetB._outgoingOfferId, targetB.name);
          }
          removeCombatBuff(idx);
        }
      });
      Actions.register('combat:skill-roll', (el, data, _event) => {
        if (data.skillName) rollCombatSkill(data.skillName);
      });
      Actions.register('combat:skill-unpin', (el, data, event) => {
        if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
        if (data.skillName) unpinCombatSkill(data.skillName);
      });
      Actions.register('combat:pin-touch-roll', (el, data, event) => {
        if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
        if (data.pinName) rollSpellTouchAttack(data.pinName);
      });
      Actions.register('combat:pin-ammo-select', (el, data, event) => {
        if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
        if (data.pinName) selectCombatAmmoPin(data.pinName, data.ammoVal || 'standard');
      });
      Actions.register('combat:pin-execute', (el, data, event) => {
        if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
        const idx = Number(data.idx);
        if (data.category && !isNaN(idx)) executePinAction(data.category, idx);
      });
      Actions.register('combat:pin-toggle', (el, data, event) => {
        if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
        const idx = Number(data.idx);
        if (data.category && !isNaN(idx)) toggleCombatPinActive(data.category, idx);
      });
      Actions.register('combat:pin-drawer-change', (el, data, event) => {
        if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
        if (data.pinName && el && typeof el.value === 'string') {
          changePinTargetDirect(data.pinName, el.value);
        }
      });
      Actions.register('combat:pin-move', (el, data, event) => {
        if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
        const idx = Number(data.idx);
        const delta = Number(data.delta);
        if (data.category && !isNaN(idx) && !isNaN(delta)) movePinItem(data.category, idx, delta);
      });
      Actions.register('combat:pin-card-click', (el, data, event) => {
        if (event && event.target && typeof event.target.closest === 'function') {
          if (event.target.closest('select, button, input')) return;
        }
        const idx = Number(data.idx);
        if (data.category && !isNaN(idx)) onPinCardClick(event, data.category, idx);
      });
      Actions.register('combat:pin-reorder-toggle', (el, data, _event) => {
        if (data.category) togglePinReorderMode(data.category);
      });
      Actions.register('combat:noop-stop', (el, data, event) => {
        if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
      });
      Actions.register('combat:set-spell-level-filter', (el, data, event) => {
        const lvl = data.level === 'all' ? 'all' : Number(data.level);
        setCombatSpellLevelFilter(lvl);
      });
      Actions.register('combat:switch-modal-slot-source', (el, data, event) => {
        if (data.sourceKey) switchModalSlotSource(data.sourceKey);
      });
      Actions.register('combat:modify-martial-readied-quota', (el, data, event) => {
        modifyMartialReadiedQuota(Number(data.delta) || 0);
      });
      Actions.register('combat:modify-martial-known-quota', (el, data, event) => {
        if (data.type) modifyMartialKnownQuota(data.type, Number(data.delta) || 0);
      });
      Actions.register('combat:recover-all-maneuvers-modal', (el, data, event) => {
        recoverAllManeuvers();
        renderSpellSlotsModalRows();
      });
      Actions.register('combat:toggle-maneuver-readied-modal', (el, data, event) => {
        if (data.name !== undefined) toggleManeuverReadiedInModal(data.name);
      });
      Actions.register('combat:modify-spells-known-quota', (el, data, event) => {
        modifySpellsKnownQuota(Number(data.level) || 0, Number(data.delta) || 0);
      });
      Actions.register('combat:unprepare-spell-level', (el, data, event) => {
        unprepareSpellForLevel(Number(data.level) || 0);
      });
      Actions.register('combat:open-prepared-picker-level', (el, data, event) => {
        openPreparedSpellPickerForLevel(Number(data.level) || 0);
      });
      Actions.register('combat:unprepare-divine-level', (el, data, event) => {
        unprepareDivineSpellForLevel(Number(data.level) || 0);
      });
      Actions.register('combat:open-divine-picker-level', (el, data, event) => {
        openDivineSpellPickerForLevel(Number(data.level) || 0);
      });
      Actions.register('combat:modify-spell-slot-used', (el, data, event) => {
        modifySpellSlotUsed(Number(data.level) || 0, Number(data.delta) || 0, data.sourceKey || 'spontaneous');
      });
      Actions.register('combat:revoke-spell-slot-level', (el, data, event) => {
        revokeSpellSlotLevel(Number(data.level) || 0, data.sourceKey || 'spontaneous');
      });
      Actions.register('combat:modify-spell-slot-daily', (el, data, event) => {
        modifySpellSlotDaily(Number(data.level) || 0, Number(data.delta) || 0, data.sourceKey || 'spontaneous');
      });
      Actions.register('combat:move-category-spell', (el, data, event) => {
        if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
        if (data.cat && data.spellName) {
          moveCategorySpellOrder(data.cat, data.spellName, Number(data.delta) || 0, event);
        }
      });
      Actions.register('combat:cast-cleric-spontaneous', (el, data, event) => {
        if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
        if (data.spellName !== undefined) {
          castClericSpontaneousConversion(data.spellName, Number(data.level) || 0, data.instanceId || '');
        }
      });
      Actions.register('combat:select-spell-direct', (el, data, event) => {
        if (data.spellName !== undefined) {
          selectCombatSpellDirect(data.spellName, data.sourceKey || 'spontaneous');
          // M2: Auto-clamp armed Heighten target level when switching to a higher-level spell
          const selSp = typeof getSelectedCombatSpell === 'function' ? getSelectedCombatSpell() : null;
          const armedH = Array.isArray(character?.tactical?.armedMetamagic)
            ? character.tactical.armedMetamagic.find(a => a && a.transform === 'heighten')
            : null;
          if (selSp && armedH && typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
            const maxSpellLvl = Number(typeof RuleEngine !== 'undefined' && RuleEngine.rulesets?.dnd35?.metamagicRules?.maxSpellLevel) || 9;
            const spLvl = Number(selSp.level) || 0;
            if (spLvl < maxSpellLvl && Number(armedH.heightenTo) <= spLvl) {
              CharStore.dispatch({
                type: 'combat/setArmedHeighten',
                payload: { id: armedH.id, heightenTo: spLvl + 1, baseLevel: spLvl },
                meta: { label: `Auto-clamp Heighten -> L${spLvl + 1}` }
              });
            }
          }
          if (typeof renderSpellTacticalModifiers === 'function') renderSpellTacticalModifiers();
          if (typeof recalculateCombatSpell === 'function') recalculateCombatSpell();
        }
      });
      Actions.register('combat:toggle-defensive-casting', (el, data, event) => {
        toggleDefensiveCastingModifier();
      });
      Actions.register('combat:roll-sr-check', (el, data, event) => {
        rollSpellResistanceCheck();
      });
      Actions.register('combat:roll-turn-undead', (el, data, event) => {
        if (typeof rollTurnUndeadCheck === 'function') {
          rollTurnUndeadCheck(data.poolId || 'undead', false);
        }
      });
      Actions.register('combat:activate-domain-power', (el, data, event) => {
        if (data.powerId && typeof activateClericDomainPower === 'function') {
          activateClericDomainPower(data.powerId);
        }
      });
      Actions.register('combat:trigger-divine-feat', (el, data, event) => {
        if (data.featKey) triggerDivineChannelingFeat(data.featKey);
      });
      Actions.register('combat:toggle-spell-cockpit-mod', (el, data, event) => {
        if (data.modId) toggleSpellCockpitModifier(data.modId, event);
      });
      Actions.register('combat:adjust-armed-heighten', (el, data, event) => {
        if (data.modId) adjustArmedHeightenLevel(data.modId, Number(data.delta || 0), event);
      });
      Actions.register('combat:confirm-spell-on-weapon', (el, data, event) => {
        if (data.weaponName !== undefined) confirmSpellCastOnWeapon(data.weaponName, data.weaponId || null);
      });
      Actions.register('combat:open-inventory-weapon-compendium', (el, data, event) => {
        toggleSrdSpotlight(false);
        if (typeof switchTab === 'function') switchTab('tab-inventory');
        if (typeof openCharacterCompendiumDrawer === 'function') openCharacterCompendiumDrawer('weapon');
      });
      Actions.register('combat:select-spotlight-weapon', (el, data, event) => {
        if (data.weaponId !== undefined) selectSrdSpotlightWeapon(data.weaponId);
      });
      Actions.register('combat:cast-daily-round-item', (el, data, event) => {
        if (data.encodedName) castDailyRoundItem(data.encodedName, data.slotKey || '');
      });
      Actions.register('combat:discharge-daily-round-item', (el, data, event) => {
        if (data.encodedName) dischargeDailyRoundItem(data.encodedName, data.slotKey || '');
      });
      Actions.register('combat:spend-slot-charge', (el, data, event) => {
        if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
        if (data.slotKey && typeof spendSlotCharge === 'function') {
          spendSlotCharge(data.slotKey, Number(data.amount) || 1);
        }
      });
      Actions.register('combat:restore-slot-charge', (el, data, event) => {
        if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
        if (data.slotKey && typeof restoreSlotCharge === 'function') {
          restoreSlotCharge(data.slotKey, Number(data.amount) || 1);
        }
      });
      Actions.register('combat:consume-cockpit-daily-item', (el, data, event) => {
        if (data.encodedName) consumeCockpitDailyItem(data.encodedName, data.slotKey || '');
      });
      Actions.register('combat:consume-cockpit-item', (el, data, event) => {
        if (data.encodedName) consumeCockpitItem(data.encodedName);
      });
      Actions.register('combat:open-companion-modal', (el, data, event) => {
        if (typeof openCompanionModal === 'function') openCompanionModal();
      });
      Actions.register('combat:select-companion', (el, data, event) => {
        if (!data || !data.compId) return;
        if (window.CharStore && typeof window.CharStore.dispatch === 'function') {
          if (!window.CharStore.getDoc()) window.CharStore._syncExternalCharacterRef(character);
          window.CharStore.dispatch({ type: 'companion/setActive', payload: { compId: data.compId } });
        } else if (character) {
          character.activeCompanionId = data.compId;
        }
        renderCockpitCompanionCard();
        if (typeof renderCoreFeatsAndSpecialAbilities === 'function') renderCoreFeatsAndSpecialAbilities();
        if (typeof renderCompanionGearView === 'function') renderCompanionGearView();
      });
      Actions.register('combat:adjust-companion-hp', (el, data, event) => {
        if (data.delta !== undefined) adjustCompanionHp(Number(data.delta) || 0);
      });
      Actions.register('combat:roll-companion-attack', (el, data, event) => {
        if (data.atkIdx !== undefined) rollCompanionAttack(Number(data.atkIdx));
      });
      Actions.register('combat:roll-companion-full-attack', (el, data, event) => {
        rollCompanionFullAttack();
      });
      Actions.register('combat:roll-companion-tactical', (el, data, event) => {
        if (data.tactical) rollCompanionTactical(data.tactical);
      });
      Actions.register('combat:roll-companion-check', (el, data, event) => {
        const comp = typeof getActiveCombatCompanion === 'function' ? getActiveCombatCompanion() : null;
        const compName = comp?.name || 'Companion';
        const label = String((data && data.label) || 'Check');
        const kind = String((data && data.kind) || 'check');
        const bonus = Number(data && data.bonus) || 0;
        const d20 = Math.floor(Math.random() * 20) + 1;
        const total = d20 + bonus;
        const icon = kind === 'init' ? '⚡' : (kind === 'save' ? '🛡️' : '🐾');
        const emitToast = () => {
          if (typeof showDiceTopToast === 'function') {
            const escName = typeof UI !== 'undefined' && typeof UI.escapeHtml === 'function' ? UI.escapeHtml(compName) : compName;
            const escLbl = typeof UI !== 'undefined' && typeof UI.escapeHtml === 'function' ? UI.escapeHtml(label) : label;
            showDiceTopToast({
              icon,
              title: `${escName} ${escLbl}`,
              breakdown: `d20: ${d20} ${bonus >= 0 ? '+ ' + bonus : '- ' + Math.abs(bonus)}`,
              total
            });
          }
        };
        if (window.Dice3D && typeof window.Dice3D.roll === 'function') {
          window.Dice3D.roll([{ type: 'd20', value: d20 }], emitToast);
        } else {
          emitToast();
        }
      });
      Actions.register('combat:open-wild-shape-modal', (el, data, event) => {
        openWildShapeModal();
      });
      Actions.register('combat:close-wild-shape-modal', (el, data, event) => {
        const modal = document.getElementById('wild-shape-picker-modal');
        if (modal) modal.classList.add('hidden');
      });
      Actions.register('combat:filter-wild-shape', (el, data, event) => {
        renderWildShapePickerList(el ? el.value : '');
      });
      Actions.register('combat:assume-wild-shape', (el, data, event) => {
        if (data && data.monsterId) assumeWildShapeForm(data.monsterId, data.monsterName || data.monsterId);
      });
      Actions.register('combat:revert-wild-shape', (el, data, event) => {
        revertWildShapeForm();
      });
      Actions.register('combat:roll-form-attack', (el, data, event) => {
        if (data && data.atkIdx !== undefined) rollWildShapeNaturalAttack(Number(data.atkIdx));
      });
      Actions.register('combat:apply-saved-profile', (el, data, event) => {
        if (data.profileId) applySavedProfile(data.profileId);
      });
      Actions.register('combat:delete-saved-profile', (el, data, event) => {
        if (data.profileId) deleteSavedProfile(data.profileId, event);
      });
      Actions.register('combat:unpin-modal-confirm', (el, data, event) => {
        if (typeof _currentPinModalUnpinAction === 'function') {
          _currentPinModalUnpinAction();
        }
      });
      Actions.register('combat:toggle-universal-pin', (el, data, event) => {
        if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
        toggleUniversalPin({
          name: data.pinName || '',
          type: data.pinType || 'Item',
          action: data.pinAction || 'Standard',
          desc: data.pinDesc || '',
          badge: data.pinBadge || ''
        });
      });
      Actions.register('combat:reroll-formula', (el, data, event) => {
        if (data.formula) {
          applyFormulaTemplate(data.formula);
          rollCustomFormula();
        }
      });
      Actions.register('combat:reset-formula-templates', (el, data, event) => {
        resetFormulaTemplates();
      });
      Actions.register('combat:apply-formula-template', (el, data, event) => {
        if (data.formula !== undefined) applyFormulaTemplate(data.formula);
      });
      Actions.register('combat:delete-formula-template', (el, data, event) => {
        if (data.tplIdx !== undefined) deleteFormulaTemplate(Number(data.tplIdx));
      });
      Actions.register('combat:exec-spotlight-item', (el, data, event) => {
        const idx = data.itemIdx !== undefined ? Number(data.itemIdx) : _spotlightTerminalActiveIndex;
        executeSpotlightTerminalItem(idx);
      });
      Actions.register('combat:exec-spotlight-feat-at-level', (el, data, event) => {
        if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
        if (data.itemIdx !== undefined) {
          executeSpotlightTerminalFeatAtLevel(Number(data.itemIdx), Number(data.level) || 1, data.slotMode || 'Regular Feat');
        }
      });
      Actions.register('combat:switch-offense-mode', (el, data, event) => {
        if (data.mode && typeof switchCombatOffenseMode === 'function') {
          switchCombatOffenseMode(data.mode);
        }
      });
      Actions.register('combat:switch-spell-cat', (el, data, event) => {
        if (data.cat && typeof switchCombatSpellCategory === 'function') {
          switchCombatSpellCategory(data.cat);
        }
      });
      Actions.register('combat:toggle-spell-reorder', (el, data, event) => {
        if (typeof toggleSpellReorderMode === 'function') toggleSpellReorderMode();
      });
      Actions.register('combat:open-save-profile-modal', (el, data, event) => {
        if (typeof openSaveProfileModal === 'function') openSaveProfileModal();
      });
      Actions.register('combat:die-click', (el, data, event) => {
        if (data.sides && typeof handleDieClick === 'function') {
          handleDieClick(Number(data.sides));
        }
      });
      Actions.register('combat:reset-dice-pool', (el, data, event) => {
        if (typeof resetDicePool === 'function') resetDicePool();
      });
      Actions.register('combat:roll-dice-pool', (el, data, event) => {
        if (typeof rollDicePool === 'function') rollDicePool();
      });
      Actions.register('combat:update-dice-pool', (el, data, event) => {
        if (typeof updateDicePoolDisplay === 'function') updateDicePoolDisplay();
      });
      Actions.register('combat:roll-custom-formula', (el, data, event) => {
        if (typeof rollCustomFormula === 'function') rollCustomFormula();
      });
      Actions.register('combat:save-formula-template', (el, data, event) => {
        if (typeof saveCurrentFormulaTemplate === 'function') saveCurrentFormulaTemplate();
      });
      Actions.register('combat:toggle-formula-help', (el, data, event) => {
        const box = document.getElementById('dice-formula-help-box');
        if (box) box.classList.toggle('hidden');
      });
      Actions.register('combat:clear-dice-history', (el, data, event) => {
        if (typeof clearDiceHistory === 'function') clearDiceHistory();
      });
      Actions.register('combat:toggle-dice-color-popover', (el, data, event) => {
        if (typeof toggleDiceColorPopover === 'function') toggleDiceColorPopover(event);
      });
      Actions.register('combat:select-dice-color', (el, data, event) => {
        const color = (data && data.color) || (el && el.value) || '#851316';
        const name = (data && data.colorName) || 'Custom Color';
        if (typeof selectDiceColor === 'function') selectDiceColor(color, name);
      });
      Actions.register('combat:select-dice-material', (el, data, event) => {
        if (el && el.value && typeof selectDiceMaterial === 'function') selectDiceMaterial(el.value);
      });
      Actions.register('combat:select-dice-edge-color', (el, data, event) => {
        if (el && el.value && window.Dice3D && typeof window.Dice3D.setEdgeColor === 'function') {
          window.Dice3D.setEdgeColor(el.value);
          syncDiceCustomPopoverUI();
          const cfg = typeof window.Dice3D.getConfig === 'function' ? window.Dice3D.getConfig() : null;
          updateDiceColorUI((cfg && cfg.bodyColor) || '#851316');
        }
      });
      Actions.register('combat:select-dice-text-color', (el, data, event) => {
        if (el && el.value && window.Dice3D && typeof window.Dice3D.setTextColor === 'function') {
          window.Dice3D.setTextColor(el.value);
          syncDiceCustomPopoverUI();
          const cfg = typeof window.Dice3D.getConfig === 'function' ? window.Dice3D.getConfig() : null;
          updateDiceColorUI((cfg && cfg.bodyColor) || '#851316');
        }
      });
      Actions.register('combat:select-dice-swirl-color', (el, data, event) => {
        if (el && el.value && window.Dice3D && typeof window.Dice3D.setSwirlColor === 'function') {
          window.Dice3D.setSwirlColor(el.value);
          syncDiceCustomPopoverUI();
        }
      });
      Actions.register('combat:toggle-dice-material-menu', (el, data, event) => {
        bindDiceMaterialDismiss();
        const menu = document.getElementById('calm-dice-material-menu');
        const btn = document.getElementById('calm-dice-material-btn');
        if (!menu) return;
        const willShow = menu.hasAttribute('hidden');
        if (willShow) menu.removeAttribute('hidden');
        else menu.setAttribute('hidden', '');
        if (btn) btn.setAttribute('aria-expanded', willShow ? 'true' : 'false');
      });
      Actions.register('combat:pick-dice-material', (el, data, event) => {
        const mat = data && data.material;
        if (mat && typeof selectDiceMaterial === 'function') selectDiceMaterial(mat);
        closeDiceMaterialMenu();
      });
      Actions.register('combat:dice-color-role', (el, data, event) => {
        const role = data && data.role;
        if (role && ['body', 'edge', 'text', 'swirl'].includes(role)) {
          if (_diceHexPanelOpen && _activeDiceColorRole === role) {
            _diceHexPanelOpen = false;
          } else {
            _activeDiceColorRole = role;
            _diceHexPanelOpen = true;
          }
          syncDiceCustomPopoverUI();
        }
      });
      Actions.register('combat:dice-picker-tab', (el, data, event) => {
        const tab = data && data.tab;
        if (tab === 'standard' || tab === 'custom') {
          _diceHexTab = tab;
          syncDiceCustomPopoverUI();
        }
      });
      Actions.register('combat:close-dice-hex-panel', (el, data, event) => {
        _diceHexPanelOpen = false;
        syncDiceCustomPopoverUI();
      });
      Actions.register('combat:dice-custom-color-input', (el, data, event) => {
        if (el && el.value) _applyRoleColorValue(el.value);
      });
      Actions.register('combat:apply-dice-custom-hex', (el, data, event) => {
        const inp = document.getElementById('calm-dice-hex-input');
        let val = inp ? String(inp.value || '').trim() : '';
        if (val && !val.startsWith('#')) val = `#${val}`;
        if (!_applyRoleColorValue(val) && typeof showToast === 'function') {
          showToast('Enter a valid hex color (e.g. #851316).', 'error');
        }
      });
      Actions.register('combat:pick-dice-palette-color', (el, data, event) => {
        const color = (data && data.color) || (el && el.getAttribute && el.getAttribute('data-color')) || '#851316';
        _applyRoleColorValue(color);
      });
      Actions.register('combat:spotlight-sample', (el, data, event) => {
        if (data && data.sample && typeof setSpotlightTerminalSample === 'function') {
          setSpotlightTerminalSample(data.sample);
        }
      });
      Actions.register('combat:close-spotlight-terminal', (el, data, event) => {
        if (typeof toggleSpotlightTerminal === 'function') toggleSpotlightTerminal(false);
      });
      // Backdrop click closes the terminal only when the overlay itself (not its panel) was clicked.
      Actions.register('combat:spotlight-terminal-backdrop', (el, data, event) => {
        if (event && event.target === el) toggleSpotlightTerminal(false);
      });
      Actions.register('combat:spotlight-terminal-input', (el, data, event) => {
        onSpotlightTerminalInput(el.value);
      });
      Actions.register('combat:spotlight-terminal-keydown', (el, data, event) => {
        onSpotlightTerminalKeydown(event);
      });
      Actions.register('combat:undo-terminal-action', (el, data, event) => {
        undoLastTerminalAction();
      });
      Actions.register('combat:custom-formula-keydown', (el, data, event) => {
        if (event && event.key === 'Enter' && !event.shiftKey) {
          event.preventDefault();
          rollCustomFormula();
        }
      });
      Actions.register('combat:hide-spell-tooltip', (el, data, event) => {
        hideSpellHoverTooltip();
      });
      Actions.register('combat:close-spell-tooltip', (el, data, event) => {
        hideSpellHoverTooltip();
        if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
      });
      Actions.register('combat:hide-modifier-tooltip', (el, data, event) => {
        hideCombatModifierHoverTooltip();
      });
      Actions.register('combat:close-modifier-tooltip', (el, data, event) => {
        hideCombatModifierHoverTooltip();
        if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
      });
      Actions.register('combat:next-round', (el, data, event) => {
        if (typeof advanceCombatRound === 'function') advanceCombatRound();
        else if (typeof window.advanceNextRound === 'function') window.advanceNextRound();
      });
      // Sprint E6 Actions (Timers, Morning Routines, Spell Matrix, Contingencies)
      Actions.register('e6:open-timer-modal', () => openAddCombatTimerModal());
      Actions.register('e6:open-routine-modal', () => openAddMorningRoutineModal());
      Actions.register('e6:open-matrix-modal', () => openSpellMatrixModal());
      Actions.register('e6:open-load-matrix-modal', () => openLoadMatrixSpellModal());
      Actions.register('e6:open-contingency-modal', () => openAddContingencyModal());
      Actions.register('e6:remove-timer', (el, data) => {
        if (!data || !data.timerId) return;
        CharStore.dispatch({ type: 'combat/removeTimer', payload: { id: data.timerId }, meta: { label: 'Remove Timer' } });
        renderAll({ skipRecompute: true });
      });
      Actions.register('e6:trigger-timer', (el, data) => {
        if (!data || !data.timerId) return;
        const timer = (character?.combatTimers || []).find(t => t && t.id === data.timerId);
        if (!timer) return;
        const finalize = (rollRes) => {
          CharStore.dispatch({
            type: 'combat/triggerTimer',
            payload: { id: timer.id, removeOnTrigger: timer.kind === 'delayed' },
            meta: { label: `Trigger Timer: ${timer.name}` }
          });
          renderAll({ skipRecompute: true });
          const rollPart = rollRes && rollRes.rollDesc ? `Roll: ${rollRes.rollDesc}` : (timer.formula || 'Effect triggered');
          showDiceTopToast({
            icon: timer.kind === 'delayed' ? '💥' : '⚡',
            title: `${UI.escapeHtml(timer.name)}${timer.kind === 'delayed' ? ' Detonated!' : ' Triggered!'}`,
            breakdown: `${UI.escapeHtml(rollPart)}${timer.damageType ? ' ' + UI.escapeHtml(timer.damageType) : ''}${timer.dc ? ` • Save DC ${timer.dc}` : ''}`,
            total: rollRes && rollRes.total ? String(rollRes.total) : 'Triggered'
          });
        };
        if (timer.formula && /\d*d\d+/i.test(timer.formula)) {
          rollDiceFormulaWith3D(timer.formula, finalize);
        } else {
          finalize(rollDiceFormulaSimple(timer.formula));
        }
      });
      Actions.register('e6:toggle-routine', (el, data) => {
        if (!data || !data.routineId) return;
        const r = (character?.spellcasting?.routines || []).find(x => x && x.id === data.routineId);
        if (!r) return;
        CharStore.dispatch({
          type: 'spells/updateRoutine',
          payload: { id: r.id, enabled: r.enabled === false },
          meta: { label: `Toggle Routine: ${r.spellName}` }
        });
        renderAll({ skipRecompute: true });
      });
      Actions.register('e6:remove-routine', (el, data) => {
        if (!data || !data.routineId) return;
        CharStore.dispatch({ type: 'spells/removeRoutine', payload: { id: data.routineId }, meta: { label: 'Remove Routine' } });
        renderAll({ skipRecompute: true });
      });
      Actions.register('e6:run-morning-routine', () => {
        const spellLookup = {};
        (character?.spellcasting?.routines || []).forEach(r => {
          if (!r || r.enabled === false) return;
          const found = (typeof RuleEngine !== 'undefined' && RuleEngine.getMasterDbEntry)
            ? (RuleEngine.getMasterDbEntry({ id: r.spellId, name: r.spellName }, 'Spell') || RuleEngine.getMasterDbEntry({ id: r.spellId, name: r.spellName }, 'Power'))
            : null;
          if (found) spellLookup[r.id] = found;
        });
        CharStore.dispatch({ type: 'spells/runMorningRoutine', payload: { spellLookup }, meta: { label: 'Run Morning Routine' } });
        const out = CharStore.getLastOutcome ? CharStore.getLastOutcome() : {};
        renderAll({ skipRecompute: true });
        const parts = [];
        if (Array.isArray(out.cast) && out.cast.length > 0) parts.push(`Cast: ${out.cast.map(c => UI.escapeHtml(c.name)).join(', ')}`);
        if (Array.isArray(out.skipped) && out.skipped.length > 0) parts.push(`Skipped: ${out.skipped.map(s => `${UI.escapeHtml(s.name)} (${UI.escapeHtml(s.reason)})`).join(', ')}`);
        showDiceTopToast({
          icon: '☀️',
          title: 'Morning Routine Complete',
          breakdown: parts.join(' • ') || 'No enabled routines.',
          total: `${(out.cast || []).length} Cast`
        });
      });
      Actions.register('e6:toggle-matrix-seq', (el, data) => {
        const mat = character?.spellcasting?.matrix;
        if (!mat || !data || !data.entryId) return;
        const cur = Array.isArray(mat.sequenceIds) ? mat.sequenceIds.slice() : [];
        const idx = cur.indexOf(data.entryId);
        if (idx >= 0) cur.splice(idx, 1);
        else if (cur.length < 2) cur.push(data.entryId);
        else { cur.shift(); cur.push(data.entryId); }
        CharStore.dispatch({ type: 'spells/setMatrixSequence', payload: { ids: cur }, meta: { label: 'Update Matrix Sequence' } });
        renderAll({ skipRecompute: true });
      });
      Actions.register('e6:release-matrix-spell', (el, data) => {
        if (!data || !data.entryId) return;
        CharStore.dispatch({ type: 'spells/releaseMatrix', payload: { entryId: data.entryId }, meta: { label: 'Release Matrix Spell' } });
        const out = CharStore.getLastOutcome ? CharStore.getLastOutcome() : null;
        if (!out || out.status !== 'matrix_released') {
          showDiceTopToast({ icon: '⚠️', title: 'Matrix Release Blocked', breakdown: (out && out.detail) || 'Swift action unavailable.', total: 'Blocked' });
          return;
        }
        renderAll({ skipRecompute: true });
        (out.released || []).forEach(sp => executeMatrixOrContingencySpellEffect(sp, 'Spell Matrix (Swift Action)'));
      });
      Actions.register('e6:release-matrix-seq', () => {
        CharStore.dispatch({ type: 'spells/releaseMatrix', payload: { releaseSequence: true }, meta: { label: 'Release Matrix Sequence' } });
        const out = CharStore.getLastOutcome ? CharStore.getLastOutcome() : null;
        if (!out || out.status !== 'matrix_released') {
          showDiceTopToast({ icon: '⚠️', title: 'Sequence Release Blocked', breakdown: (out && out.detail) || 'Swift action unavailable.', total: 'Blocked' });
          return;
        }
        renderAll({ skipRecompute: true });
        (out.released || []).forEach(sp => executeMatrixOrContingencySpellEffect(sp, 'Spell Matrix Sequence (Swift)'));
      });
      Actions.register('e6:edit-matrix-trigger', () => {
        const mat = character?.spellcasting?.matrix;
        if (!mat || !mat.allowAutoTrigger || typeof DnDUI === 'undefined' || typeof DnDUI.prompt !== 'function') return;
        DnDUI.prompt(
          'Specify trigger condition (must affect you, as Contingency):',
          mat.autoTriggerText || '',
          { title: 'Greater Spell Matrix Auto-Trigger' }
        ).then(val => {
          if (val === null || val === undefined) return;
          CharStore.dispatch({ type: 'spells/setMatrixTrigger', payload: { triggerText: val }, meta: { label: 'Set Matrix Auto-Trigger' } });
          renderAll({ skipRecompute: true });
        });
      });
      Actions.register('e6:fire-matrix-trigger', () => {
        const mat = character?.spellcasting?.matrix;
        if (!mat || !mat.allowAutoTrigger) return;
        const useSeq = Array.isArray(mat.sequenceIds) && mat.sequenceIds.length === 2;
        const firstActive = (mat.storedSpells || []).find(s => s && !s.released);
        if (!useSeq && !firstActive) return;
        CharStore.dispatch({
          type: 'spells/releaseMatrix',
          payload: useSeq ? { releaseSequence: true, isAutoTrigger: true } : { entryId: firstActive.id, isAutoTrigger: true },
          meta: { label: 'Fire Greater Matrix Trigger' }
        });
        const out = CharStore.getLastOutcome ? CharStore.getLastOutcome() : null;
        if (out && out.status === 'matrix_released') {
          renderAll({ skipRecompute: true });
          (out.released || []).forEach(sp => executeMatrixOrContingencySpellEffect(sp, 'Greater Spell Matrix (Auto-Trigger)'));
        }
      });
      Actions.register('e6:dismiss-matrix', () => {
        CharStore.dispatch({ type: 'spells/dismissMatrix', meta: { label: 'Dismiss Spell Matrix' } });
        renderAll({ skipRecompute: true });
        showDiceTopToast({ icon: '🔷', title: 'Spell Matrix Dismissed', breakdown: 'Matrix ended — backlash HP lock released.', total: 'Dismissed' });
      });
      Actions.register('e6:trigger-contingency', (el, data) => {
        if (!data || !data.ctgId) return;
        CharStore.dispatch({ type: 'spells/triggerContingency', payload: { id: data.ctgId }, meta: { label: 'Trigger Contingency' } });
        const out = CharStore.getLastOutcome ? CharStore.getLastOutcome() : null;
        if (out && out.status === 'contingency_triggered' && out.entry) {
          renderAll({ skipRecompute: true });
          executeMatrixOrContingencySpellEffect(out.entry, `Contingency Triggered (No Action — "${out.entry.triggerText || ''}")`);
        }
      });
      Actions.register('e6:remove-contingency', (el, data) => {
        if (!data || !data.ctgId) return;
        CharStore.dispatch({ type: 'spells/removeContingency', payload: { id: data.ctgId }, meta: { label: 'Remove Contingency' } });
        renderAll({ skipRecompute: true });
      });
      Actions.register('combat:toggle-action', (el, data, event) => {
        if (data && data.actionKey && typeof window.toggleActionEconomy === 'function') {
          window.toggleActionEconomy(data.actionKey);
        }
      });
      Actions.register('combat:toggle-panel', (el, data, event) => {
        if (data && data.panel && typeof toggleCockpitPanel === 'function') {
          toggleCockpitPanel(data.panel);
        }
      });
      Actions.register('combat:toggle-srd-spotlight', (el, data, event) => {
        if (typeof toggleSrdSpotlight === 'function') {
          const openArg = data && data.open === 'false' ? false : (data && data.open === 'true' ? true : undefined);
          toggleSrdSpotlight(openArg);
        }
      });
      Actions.register('combat:srd-spotlight-input', (el, data, event) => {
        if (typeof onSrdSpotlightInput === 'function') onSrdSpotlightInput(el ? el.value : '');
      });
      Actions.register('combat:clear-srd-spotlight', (el, data, event) => {
        if (typeof clearSrdSpotlightInput === 'function') clearSrdSpotlightInput();
      });
      Actions.register('combat:srd-spotlight-search', (el, data, event) => {
        if (typeof onSrdSpotlightInput === 'function') {
          const inp = document.getElementById('srd-spotlight-input');
          onSrdSpotlightInput(inp ? inp.value : '');
        }
      });
      Actions.register('combat:toggle-weapon-sets-editor', (el, data, event) => {
        if (typeof toggleWeaponSetsEditor === 'function') {
          const openArg = data && data.open === 'false' ? false : (data && data.open === 'true' ? true : undefined);
          toggleWeaponSetsEditor(openArg);
        }
      });
      Actions.register('combat:save-weapon-set', (el, data, event) => {
        if (data && data.setNum !== undefined && typeof saveWeaponSetConfig === 'function') {
          saveWeaponSetConfig(Number(data.setNum));
        }
      });
      Actions.register('combat:weapon-change', (el, data, event) => {
        if (typeof onWeaponChange === 'function') onWeaponChange();
      });
      Actions.register('combat:recalc-offense', (el, data, event) => {
        if (el && el.id === 'power-attack-val' && typeof CharStore !== 'undefined' && CharStore.dispatch) {
          CharStore.dispatch({
            type: 'combat/adjustPowerAttack',
            payload: { value: parseInt(el.value, 10) || 0 },
            label: 'Set Power Attack',
            meta: { label: 'Set Power Attack', cloudSync: false }
          });
          el.value = Number(character.tactical?.powerAttack) || 0;
        }
        if (typeof recalculateOffense === 'function') recalculateOffense();
      });
      Actions.register('combat:offhand-change', (el, data, event) => {
        if (typeof onOffHandChange === 'function') onOffHandChange();
      });
      Actions.register('combat:toggle-melee-reorder', (el, data, event) => {
        if (typeof toggleMeleeReorderMode === 'function') toggleMeleeReorderMode();
      });
      Actions.register('combat:power-attack', (el, data, event) => {
        if (data && data.delta !== undefined && typeof adjustPowerAttack === 'function') {
          adjustPowerAttack(Number(data.delta));
        }
      });
      Actions.register('combat:toggle-expand-melee-mods', (el, data, event) => {
        if (typeof toggleExpandModifiersGrid === 'function') toggleExpandModifiersGrid();
      });
      Actions.register('combat:toggle-ranged-reorder', (el, data, event) => {
        if (typeof toggleRangedReorderMode === 'function') toggleRangedReorderMode();
      });
      Actions.register('combat:ranged-arrow-change', (el, data, event) => {
        if (typeof onRangedArrowChange === 'function') onRangedArrowChange();
      });
      Actions.register('combat:toggle-expand-ranged-mods', (el, data, event) => {
        if (typeof toggleExpandRangedModifiersGrid === 'function') toggleExpandRangedModifiersGrid();
      });
      Actions.register('combat:initiate-spell-cast', (el, data, event) => {
        if (typeof initiateCombatSpellCast === 'function') initiateCombatSpellCast();
      });
      Actions.register('combat:toggle-spell-mods-expand', (el, data, event) => {
        if (typeof toggleSpellModifiersGridExpanded === 'function') toggleSpellModifiersGridExpanded();
      });
      Actions.register('combat:spell-select-change', (el, data, event) => {
        if (typeof onCombatSpellChange === 'function') onCombatSpellChange();
      });
      Actions.register('combat:open-add-buff', (el, data, event) => {
        if (typeof window.openAddBuffModal === 'function') window.openAddBuffModal();
      });
      Actions.register('combat:shield-block-reaction', (el, data, event) => {
        if (typeof triggerShieldBlockReaction === 'function') triggerShieldBlockReaction();
      });
      Actions.register('combat:roll-aoo', (el, data, event) => {
        if (typeof rollAttackOfOpportunity === 'function') rollAttackOfOpportunity();
      });
      Actions.register('combat:roll-skill', (el, data, event) => {
        if (data && data.skillName && typeof rollCombatSkill === 'function') {
          rollCombatSkill(data.skillName);
        }
      });
      Actions.register('combat:toggle-expand-combat-skills', (el, data, event) => {
        if (typeof toggleExpandCombatSkills === 'function') toggleExpandCombatSkills();
      });
      Actions.register('combat:combat-expertise', (el, data, event) => {
        if (data && data.delta !== undefined && typeof adjustCombatExpertise === 'function') {
          adjustCombatExpertise(Number(data.delta));
        }
      });
      Actions.register('combat:toggle-expand-defense-grid', (el, data, event) => {
        if (typeof toggleExpandDefenseGrid === 'function') toggleExpandDefenseGrid();
      });
      Actions.register('combat:dismiss-attack-result', (el, data, event) => {
        if (typeof dismissAttackResult === 'function') dismissAttackResult();
      });
      Actions.register('combat:set-buffs-view', (el, data, event) => {
        if (data && data.mode && typeof window.setBuffsViewMode === 'function') {
          window.setBuffsViewMode(data.mode);
        }
      });
    }

    let _combatHoverTooltipDelegatedBound = false;
    if (typeof document !== 'undefined' && !_combatHoverTooltipDelegatedBound) {
      _combatHoverTooltipDelegatedBound = true;
      let activeTooltipEl = null;
      let activeSpellHoverEl = null;
      document.addEventListener('mouseover', (e) => {
        if (!e.target || typeof e.target.closest !== 'function') return;
        const spellEl = e.target.closest('[data-spell-hover-name]');
        if (spellEl) {
          if (activeSpellHoverEl !== spellEl) {
            activeSpellHoverEl = spellEl;
            const sName = spellEl.getAttribute('data-spell-hover-name') || '';
            const sSrc = spellEl.getAttribute('data-spell-hover-source') || 'spontaneous';
            if (sName && typeof showSpellHoverTooltip === 'function') {
              showSpellHoverTooltip(e, sName, sSrc);
            }
          }
          return;
        }
        const el = e.target.closest('[data-combat-tooltip]');
        if (!el) return;
        if (activeTooltipEl === el) return;
        activeTooltipEl = el;
        const nameOrId = el.getAttribute('data-combat-tooltip') || '';
        const cat = el.getAttribute('data-tooltip-cat') || 'melee';
        if (nameOrId && typeof showCombatModifierHoverTooltip === 'function') {
          showCombatModifierHoverTooltip(e, nameOrId, cat);
        }
      });
      document.addEventListener('mouseout', (e) => {
        const related = e.relatedTarget;
        if (activeSpellHoverEl) {
          if (!related || !activeSpellHoverEl.contains(related)) {
            activeSpellHoverEl = null;
            if (typeof hideSpellHoverTooltip === 'function') {
              hideSpellHoverTooltip();
            }
          }
        }
        if (!activeTooltipEl) return;
        if (related && activeTooltipEl.contains(related)) return;
        activeTooltipEl = null;
        if (typeof hideCombatModifierHoverTooltip === 'function') {
          hideCombatModifierHoverTooltip();
        }
      });
      document.addEventListener('mousemove', (e) => {
        if (activeSpellHoverEl && typeof updateSpellHoverTooltipPos === 'function') {
          updateSpellHoverTooltipPos(e);
        }
        if (!activeTooltipEl) return;
        if (typeof updateCombatModifierHoverTooltipPos === 'function') {
          updateCombatModifierHoverTooltipPos(e);
        }
      });
    }

    if (window.CalmModals && typeof window.CalmModals.registerBridge === 'function') {
      window.CalmModals.registerBridge('combat', {
        getActiveFormView: () => getCombatActiveFormView(),
        assumeWildShape: (monsterId, monsterName) => assumeWildShapeForm(monsterId, monsterName),
        getAvailableSpellSlotSources: (onlyActive) => getAvailableSpellSlotSources(onlyActive),
        getSpellsKnownQuota: (lvl) => getSpellsKnownQuota(lvl),
        getInitiatorInfo: () => getInitiatorInfo(),
        getCurrentModalSlotSource: () => window.currentSpellSlotsModalSource || 'spontaneous',
        switchModalSlotSource: (k) => switchModalSlotSource(k)
      });
    }



