/**
 * Joyful-Fermi D&D 3.5e — 9-Discipline Spellcasting, Tome of Battle, 5 Subsystems & Rule Crafter Hooks
 */
    // ====================================================
    // 9-DISCIPLINE TREE ARCHITECTURE & SPELLS COCKPIT
    // 1. Spontaneous | 2. Prepared | 3. Divine | 4. Martial
    // 5. Psionics | 6. Incarnum | 7. Pact Magic | 8. Shadow Magic | 9. Truenaming
    // ====================================================
    window._currentMagicDiscipline = window._currentMagicDiscipline || 'spontaneous';
    window._currentSpellsSubtab = window._currentSpellsSubtab || 'spells';
    window._spellCurrentFilterLevel = window._spellCurrentFilterLevel || 'all';
    window._currentSpellPickerType = window._currentSpellPickerType || 'Spell';

    let _disciplineDrawerOpen = false;
    let _subsysPickerState = null;

    const MAGIC_DISCIPLINES_META = [
      { key: 'spontaneous', icon: '🔮', label: 'Spontaneous', activeClass: 'disc-tab-spontaneous disc-tab-active', idleClass: 'disc-tab-spontaneous', badgeActive: 'bg-purple-950 text-purple-200 border-purple-700', badgeIdle: 'bg-slate-900 text-slate-400 border-slate-700' },
      { key: 'prepared', icon: '📖', label: 'Prepared', activeClass: 'disc-tab-prepared disc-tab-active', idleClass: 'disc-tab-prepared', badgeActive: 'bg-sky-950 text-sky-200 border-sky-700', badgeIdle: 'bg-slate-900 text-slate-400 border-slate-700' },
      { key: 'divine', icon: '✨', label: 'Divine Prayer', activeClass: 'disc-tab-divine disc-tab-active', idleClass: 'disc-tab-divine', badgeActive: 'bg-amber-950 text-amber-200 border-amber-700', badgeIdle: 'bg-slate-900 text-slate-400 border-slate-700' },
      { key: 'martial', icon: '⚔️', label: 'Martial Maneuvers', activeClass: 'disc-tab-martial disc-tab-active', idleClass: 'disc-tab-martial', badgeActive: 'bg-rose-950 text-rose-200 border-rose-700', badgeIdle: 'bg-slate-900 text-slate-400 border-slate-700' },
      { key: 'psionics', icon: '🧠', label: 'Psionics', activeClass: 'disc-tab-psionics disc-tab-active', idleClass: 'disc-tab-psionics', badgeActive: 'bg-cyan-950 text-cyan-200 border-cyan-700', badgeIdle: 'bg-slate-900 text-slate-400 border-slate-700' },
      { key: 'incarnum', icon: '💠', label: 'Soulmelds', activeClass: 'disc-tab-incarnum disc-tab-active', idleClass: 'disc-tab-incarnum', badgeActive: 'bg-emerald-950 text-emerald-200 border-emerald-700', badgeIdle: 'bg-slate-900 text-slate-400 border-slate-700' },
      { key: 'pact', icon: '🕯️', label: 'Pact Magic', activeClass: 'disc-tab-pact disc-tab-active', idleClass: 'disc-tab-pact', badgeActive: 'bg-purple-950 text-purple-200 border-purple-700', badgeIdle: 'bg-slate-900 text-slate-400 border-slate-700' },
      { key: 'shadow', icon: '🌑', label: 'Shadow Mysteries', activeClass: 'disc-tab-shadow disc-tab-active', idleClass: 'disc-tab-shadow', badgeActive: 'bg-indigo-950 text-indigo-200 border-indigo-700', badgeIdle: 'bg-slate-900 text-slate-400 border-slate-700' },
      { key: 'truenaming', icon: '📜', label: 'Truenaming', activeClass: 'disc-tab-truenaming disc-tab-active', idleClass: 'disc-tab-truenaming', badgeActive: 'bg-teal-950 text-teal-200 border-teal-700', badgeIdle: 'bg-slate-900 text-slate-400 border-slate-700' }
    ];

    const SUBSYSTEM_CLASS_MAP = {
      psionics: ['psion', 'psychic warrior', 'wilder', 'soulknife', 'lurk', 'ardent', 'divine mind', 'erudite', 'cerebremancer', 'elocater', 'metamind', 'psion uncarnate', 'psionic fist', 'pyrokineticist', 'slayer', 'thrallherd', 'war mind', 'anarchic initiate', 'ebon saint', 'flayerspawn psychic', 'illumine soul', 'soulbow', 'storm disciple', 'zerth cenobite'],
      incarnum: ['incarnate', 'soulborn', 'totemist', 'ironsoul forgemaster', 'necrocarnate', 'sapphire hierarch', 'soulcaster', 'totem rager', 'umbral disciple', 'witchborn binder', 'spinemeld warrior', 'incandescent champion', 'indigo trickster'],
      pact: ['binder', 'anima mage', 'knight of the sacred seal', 'tenebrous apostate', 'scion of dantrag', 'witch slayer'],
      shadow: ['shadowcaster', 'noctumancer', 'shadowblade', 'child of night', 'master of shadow'],
      truenaming: ['truenamer', 'bereft', 'brimstone speaker', 'fiendbinder', 'acolyte of the ego', 'disciple of the word']
    };

    const SUBSYSTEM_FEAT_MAP = {
      psionics: ['wild talent', 'hidden talent', 'psionic talent'],
      incarnum: ['shape soulmeld', 'open least chakra', 'open lesser chakra', 'open greater chakra', 'bonus essentia'],
      pact: ['bind vestige', 'improved bind vestige', 'practiced binder'],
      shadow: ['shadow cast', 'nocturnal caster', 'favored mystery'],
      truenaming: ['minor utterance of the evolving mind', 'utterance of the evolving mind', 'truespeak training']
    };

    function getCharacterSheetSnapshot() {
      const store = syncSpellsStore();
      if (store && typeof store.getSheet === 'function') {
        const sheet = store.getSheet();
        if (sheet) return sheet;
      }
      if (typeof RuleEngine !== 'undefined' && typeof RuleEngine.deriveSheet === 'function' && typeof character !== 'undefined' && character) {
        return RuleEngine.deriveSheet(character, { masterDb: (typeof masterDb !== 'undefined' && Array.isArray(masterDb)) ? masterDb : [] });
      }
      return null;
    }

    function collectCharacterClassAndFeatNames(char = character) {
      const classNames = [];
      const featNames = [];
      if (!char) return { classNames, featNames };
      const pushClass = (val) => {
        const s = String(val || '').toLowerCase().trim();
        if (s) classNames.push(s);
      };
      const pushFeat = (f) => {
        const s = String(typeof f === 'string' ? f : (f?.name || '')).toLowerCase().trim();
        if (s) featNames.push(s);
      };
      if (Array.isArray(char.levelProgression)) {
        char.levelProgression.filter(p => p && p.active !== false).forEach(p => {
          pushClass(p.className || p.class || p.name);
          if (Array.isArray(p.feats)) p.feats.forEach(pushFeat);
        });
      }
      if (Array.isArray(char.classes)) {
        char.classes.forEach(c => pushClass(typeof c === 'string' ? c : (c?.name || c?.className || c?.class)));
      } else if (typeof char.classes === 'string' && char.classes.trim()) {
        char.classes.split(/[\/,]/).forEach(pushClass);
      }
      if (typeof char.class === 'string' && char.class.trim()) pushClass(char.class);
      if (Array.isArray(char.classProgression)) {
        char.classProgression.forEach(cp => pushClass(cp?.className || cp?.name || cp?.class));
      }
      if (Array.isArray(char.feats)) char.feats.forEach(pushFeat);
      return { classNames, featNames };
    }

    function computeLocalTotalLevel(char = character) {
      if (!char) return 0;
      if (Array.isArray(char.levelProgression) && char.levelProgression.length > 0) {
        const activeRows = char.levelProgression.filter(p => p && p.active !== false && String(p.className || p.class || p.name || '').trim() !== '');
        if (activeRows.length > 0) return activeRows.length;
      }
      if (Array.isArray(char.classes) && char.classes.length > 0) {
        const sum = char.classes.reduce((acc, c) => acc + (typeof c === 'object' ? (Number(c?.level) || 1) : 1), 0);
        if (sum > 0) return sum;
      }
      if (typeof char.classes === 'string' && char.classes.trim() && !/no class/i.test(char.classes)) {
        const nums = [...char.classes.matchAll(/(\d+)/g)].map(m => Number(m[1]) || 0);
        if (nums.length > 0) return nums.reduce((a, b) => a + b, 0);
        return 1;
      }
      return Math.max(0, Number(char.level) || 0);
    }

    function syncSpellsStore() {
      const store = typeof window !== 'undefined' ? window.CharStore : null;
      if (store && typeof store.getDoc === 'function') {
        if (typeof character !== 'undefined' && character && store.getDoc() !== character && typeof store._syncExternalCharacterRef === 'function') {
          store._syncExternalCharacterRef(character);
        }
        return store;
      }
      return null;
    }

    function getSpellsView() {
      const store = syncSpellsStore();
      if (store && typeof store.getSheet === 'function') {
        const sheet = store.getSheet();
        if (sheet && sheet.spells && sheet.spells.casterStatsView) {
          return sheet.spells;
        }
      }
      if (typeof RuleEngine !== 'undefined' && typeof RuleEngine.deriveSpellsView === 'function' && typeof character !== 'undefined' && character) {
        return RuleEngine.deriveSpellsView(character, (typeof masterDb !== 'undefined' && Array.isArray(masterDb)) ? masterDb : []);
      }
      return null;
    }

    function countCharacterMartialFeats(char = character) {
      let martialStudyCount = 0;
      let martialStanceCount = 0;
      if (!char) return { martialStudyCount, martialStanceCount };
      const allFeatStrings = [];
      if (Array.isArray(char.feats)) {
        char.feats.forEach(f => allFeatStrings.push(typeof f === 'string' ? f : (f?.name || '')));
      }
      if (Array.isArray(char.levelProgression)) {
        char.levelProgression.filter(p => p && p.active !== false).forEach(p => {
          (p.feats || []).forEach(f => allFeatStrings.push(typeof f === 'string' ? f : (f?.name || '')));
        });
      }
      const seenStudy = new Set();
      const seenStance = new Set();
      allFeatStrings.forEach((raw, idx) => {
        const low = String(raw || '').toLowerCase();
        if (low.includes('martial study')) seenStudy.add(raw + ':' + idx);
        if (low.includes('martial stance')) seenStance.add(raw + ':' + idx);
      });
      // Deduplicate between top-level char.feats and levelProgression
      const progFeats = [];
      if (Array.isArray(char.levelProgression)) {
        char.levelProgression.filter(p => p && p.active !== false).forEach(p => {
          (p.feats || []).forEach(f => progFeats.push(String(typeof f === 'string' ? f : (f?.name || '')).toLowerCase()));
        });
      }
      if (progFeats.length > 0) {
        martialStudyCount = progFeats.filter(f => f.includes('martial study')).length;
        martialStanceCount = progFeats.filter(f => f.includes('martial stance')).length;
      } else {
        const topFeats = (char.feats || []).map(f => String(typeof f === 'string' ? f : (f?.name || '')).toLowerCase());
        martialStudyCount = topFeats.filter(f => f.includes('martial study')).length;
        martialStanceCount = topFeats.filter(f => f.includes('martial stance')).length;
      }
      return { martialStudyCount, martialStanceCount };
    }

    function checkCharacterMagicClasses() {
      const classNames = [];
      if (Array.isArray(character?.classes)) {
        character.classes.forEach(c => {
          if (c && c.name) classNames.push(String(c.name).toLowerCase().trim());
        });
      }
      if (typeof character?.classes === 'string' && character.classes) {
        classNames.push(character.classes.toLowerCase().trim());
      }
      if (typeof character?.class === 'string' && character.class) {
        classNames.push(character.class.toLowerCase().trim());
      }
      if (Array.isArray(character?.classProgression)) {
        character.classProgression.forEach(cp => {
          if (cp && cp.className) classNames.push(String(cp.className).toLowerCase().trim());
        });
      }
      if (Array.isArray(character?.levelProgression)) {
        character.levelProgression.forEach(lp => {
          if (lp && lp.className) classNames.push(String(lp.className).toLowerCase().trim());
        });
      }
      if (classNames.length === 0 && character?.spellcasting?.primaryClass) {
        classNames.push(String(character.spellcasting.primaryClass).toLowerCase().trim());
      }
      if (character?.isNpc && character?.spellcasting && (character.spellcasting.cl > 0 || (character.spellcasting.slots && character.spellcasting.slots.length > 0) || (character.spellcasting.knownSpells && character.spellcasting.knownSpells.length > 0) || (character.spells && character.spells.length > 0))) {
        const prim = (character.spellcasting.primaryClass || 'sorcerer').toLowerCase();
        classNames.push(prim);
      }
      
      const hasSpontaneousSlots = (character?.isNpc && Array.isArray(character?.spellcasting?.slots) && character.spellcasting.slots.some(s => (Number(s.daily) || 0) > 0))
        || (Array.isArray(character?.spellcasting?.slots) && character.spellcasting.slots.some(s => (Number(s.dmBonus) || 0) > 0))
        || (Array.isArray(character?.spellcasting?.knownSpells) && character.spellcasting.knownSpells.length > 0);
      const hasPreparedSlots = (Array.isArray(character?.spellcasting?.preparedSlots) && character.spellcasting.preparedSlots.some(s => (Number(s.dmBonus) || 0) > 0))
        || (Array.isArray(character?.spellcasting?.preparedSpells) && character.spellcasting.preparedSpells.length > 0);
      const hasDivineSlots = (Array.isArray(character?.spellcasting?.divineSlots) && character.spellcasting.divineSlots.some(s => (Number(s.dmBonus) || 0) > 0))
        || (Array.isArray(character?.spellcasting?.divineSpells) && character.spellcasting.divineSpells.length > 0);
      const { martialStudyCount, martialStanceCount } = countCharacterMartialFeats(character);
      const hasMartialDmBonus = ((Number(character?.tomeOfBattle?.dmReadiedBonus) || 0) > 0)
        || ((Number(character?.tomeOfBattle?.dmKnownBonus) || 0) > 0)
        || ((Number(character?.tomeOfBattle?.dmStanceBonus) || 0) > 0);
      const hasMartialSlots = martialStudyCount > 0 || martialStanceCount > 0 || hasMartialDmBonus
        || (character?.isNpc && Array.isArray(character?.tomeOfBattle?.maneuversKnown) && character.tomeOfBattle.maneuversKnown.length > 0);

      const isSpontBoon = isDisciplineHomebrew('spontaneous', character);
      const isPrepBoon = isDisciplineHomebrew('prepared', character);
      const isDivBoon = isDisciplineHomebrew('divine', character);
      const isMartialBoon = isDisciplineHomebrew('martial', character);

      const hasSpontaneous = classNames.some(c => classifyClassToMagicDiscipline(c) === 'spontaneous') || hasSpontaneousSlots || isSpontBoon;
      const hasPrepared = classNames.some(c => classifyClassToMagicDiscipline(c) === 'prepared') || hasPreparedSlots || isPrepBoon;
      const hasDivine = classNames.some(c => classifyClassToMagicDiscipline(c) === 'divine') || hasDivineSlots || isDivBoon;
      const hasMartial = classNames.some(c => classifyClassToMagicDiscipline(c) === 'martial') || hasMartialSlots || isMartialBoon;

      return { hasSpontaneous, hasPrepared, hasDivine, hasMartial };
    }

    // House-rule DM Boons stored explicitly in `char.settings` (excludes V3 Race/Template/Feat chassis grants)
    function getSettingsBoonDisciplines(char = character) {
      if (!char || !char.settings) return [];
      const valid = ['spontaneous', 'prepared', 'divine', 'martial', 'warlock'];
      if (Array.isArray(char.settings.boonDisciplines)) {
        const list = char.settings.boonDisciplines
          .map(d => String(d || '').toLowerCase().trim())
          .filter(d => valid.includes(d));
        if ((char.settings.warlockBoon === true || String(char.settings.clMode || '').includes('Warlock Boon')) && !list.includes('warlock')) {
          list.push('warlock');
        }
        return Array.from(new Set(list));
      }
      const clMode = char.settings.clMode || 'Class Level';
      const isWarlockBoon = clMode.includes('Warlock Boon') || char.settings.warlockBoon === true;
      const isHomebrewActive = (clMode === 'Character Level (Homebrew)') || isWarlockBoon;
      if (!isHomebrewActive) return [];

      const out = [];
      if (isWarlockBoon) out.push('warlock');
      const rawCasterType = String(char.settings.casterType || '').toLowerCase().trim();
      if (char.settings.casterTypeExplicit === true && valid.includes(rawCasterType)) {
        if (!out.includes(rawCasterType)) out.push(rawCasterType);
      } else if (clMode === 'Character Level (Homebrew)') {
        const discLvls = getMagicDisciplineClassLevels(char);
        const order = ['spontaneous', 'prepared', 'divine', 'martial'];
        let bestDisc = null;
        let maxLvl = 0;
        order.forEach(d => {
          if ((discLvls[d] || 0) > maxLvl) {
            maxLvl = discLvls[d];
            bestDisc = d;
          }
        });
        const fallback = valid.includes(rawCasterType) ? rawCasterType : (bestDisc || 'spontaneous');
        if (!out.includes(fallback)) out.push(fallback);
      }
      return Array.from(new Set(out));
    }

    function getCharacterBoonDisciplines(char = character) {
      if (!char) return [];
      const entryBoons = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getEntryCasterBoonDisciplines === 'function')
        ? RuleEngine.getEntryCasterBoonDisciplines(char)
        : [];
      return Array.from(new Set(getSettingsBoonDisciplines(char).concat(entryBoons)));
    }

    function isDisciplineHomebrew(disc, char = character) {
      const target = String(disc || '').toLowerCase().trim();
      if (!target) return false;
      const boons = getCharacterBoonDisciplines(char);
      if (target === 'spontaneous') {
        return boons.includes('spontaneous') || boons.includes('warlock');
      }
      if (target === 'warlock') {
        return boons.includes('warlock') || Boolean(char?.settings?.warlockBoon);
      }
      return boons.includes(target);
    }

    window.getCharacterBoonDisciplines = getCharacterBoonDisciplines;
    window.isDisciplineHomebrew = isDisciplineHomebrew;

    function classifyClassToMagicDiscipline(className) {
      if (typeof RuleEngine !== 'undefined' && typeof RuleEngine.classifyClassToMagicDiscipline === 'function') {
        return RuleEngine.classifyClassToMagicDiscipline(className, character);
      }
      const c = String(className || '').toLowerCase().trim();
      if (!c) return null;
      if (c.includes('dragonfire adept') || c.includes('warlock')) return 'spontaneous';
      if (['wizard', 'artificer', 'archivist', 'wu jen', "sha'ir", 'archmage', 'loremaster', 'incantatrix', 'red wizard', 'pale master', 'eldritch knight', 'arcane trickster', 'abjurant champion'].some(k => c.includes(k))) return 'prepared';
      if (['cleric', 'creric', 'druid', 'paladin', 'ranger', 'blackguard', 'spirit shaman', 'shugenja', 'healer', 'adept', 'priest', 'hierophant', 'contemplative', 'radiant servant', 'hospitaler', 'warpriest', 'divine oracle', 'church inquisitor'].some(k => c.includes(k))) return 'divine';
      if (['sorcerer', 'bard', 'assassin', 'hexblade', 'favored soul', 'warmage', 'duskblade', 'beguiler', 'dread necromancer', 'spellthief'].some(k => c.includes(k))) return 'spontaneous';
      if (['warblade', 'swordsage', 'crusader', 'bloodclaw master', 'deepstone sentinel', 'eternal blade', 'jade phoenix mage', 'master of nine', 'ruby knight vindicator', 'shadow sun ninja'].some(k => c.includes(k))) return 'martial';
      return null;
    }

    function getMagicDisciplineClassLevels(char = character) {
      const levels = { spontaneous: 0, prepared: 0, divine: 0, martial: 0 };
      if (!char) return levels;

      const totalLevels = () => (levels.spontaneous + levels.prepared + levels.divine + levels.martial);

      // 1. Active rows in levelProgression
      const allProg = Array.isArray(char.levelProgression) ? char.levelProgression.filter(Boolean) : [];
      const activeProg = allProg.filter(p => p.active !== false);
      activeProg.forEach(p => {
        const disc = classifyClassToMagicDiscipline(p.className || p.class || p.name);
        if (disc) levels[disc] += 1;
      });

      // 2. If active rows yielded 0 caster/martial levels, also check all rows in levelProgression / progression (e.g. planned levels)
      if (totalLevels() === 0 && allProg.length > 0) {
        allProg.forEach(p => {
          const disc = classifyClassToMagicDiscipline(p.className || p.class || p.name);
          if (disc) levels[disc] += 1;
        });
      }
      if (totalLevels() === 0 && Array.isArray(char.progression) && char.progression.length > 0) {
        char.progression.forEach(p => {
          const disc = classifyClassToMagicDiscipline(p?.className || p?.class || p?.name);
          if (disc) levels[disc] += 1;
        });
      }

      // 3. Fallback to classProgression, classes array/string, or primaryClass / class
      if (totalLevels() === 0 && Array.isArray(char.classProgression) && char.classProgression.length > 0) {
        char.classProgression.forEach(cp => {
          const disc = classifyClassToMagicDiscipline(cp?.className || cp?.name || cp?.class);
          if (disc) levels[disc] += (Number(cp?.level) || 1);
        });
      }
      if (totalLevels() === 0 && Array.isArray(char.classes) && char.classes.length > 0) {
        char.classes.forEach(c => {
          const name = typeof c === 'string' ? c : (c?.name || c?.className || c?.class || '');
          const lvl = (c && typeof c === 'object') ? (Number(c.level) || 1) : (Number(char.level) || 1);
          const disc = classifyClassToMagicDiscipline(name);
          if (disc) levels[disc] += lvl;
        });
      } else if (totalLevels() === 0 && typeof char.classes === 'string' && char.classes.trim()) {
        const parts = char.classes.split(/[\/,]/).map(s => s.trim()).filter(Boolean);
        parts.forEach(part => {
          const numMatch = part.match(/(\d+)/);
          const lvl = numMatch ? (parseInt(numMatch[1], 10) || 1) : (parts.length === 1 ? (Number(char.level) || 1) : 1);
          const disc = classifyClassToMagicDiscipline(part);
          if (disc) levels[disc] += lvl;
        });
      }
      if (totalLevels() === 0) {
        const fallbackDisc = classifyClassToMagicDiscipline(char.spellcasting?.primaryClass || char.class);
        if (fallbackDisc) levels[fallbackDisc] += (Number(char.spellcasting?.cl || char.level) || 1);
      }
      return levels;
    }

    function computeSubsystemContext(char = character) {
      const sheet = getCharacterSheetSnapshot();
      const totalLevel = (sheet && sheet.subsystems && typeof sheet.subsystems.totalLevel === 'number')
        ? sheet.subsystems.totalLevel
        : computeLocalTotalLevel(char);
      const owned = new Set(Array.isArray(sheet?.subsystems?.activeDisciplines) ? sheet.subsystems.activeDisciplines : []);
      const coreStatus = checkCharacterMagicClasses();
      if (coreStatus.hasSpontaneous) owned.add('spontaneous');
      if (coreStatus.hasPrepared) owned.add('prepared');
      if (coreStatus.hasDivine) owned.add('divine');
      if (coreStatus.hasMartial) owned.add('martial');

      const { classNames, featNames } = collectCharacterClassAndFeatNames(char);
      const boons = Array.isArray(char?.homebrewBoons) ? char.homebrewBoons.map(b => String(b?.discipline || b?.system || b?.name || '').toLowerCase()) : [];
      const raceLower = String(char?.race || '').toLowerCase();

      ['psionics', 'incarnum', 'pact', 'shadow', 'truenaming'].forEach(key => {
        const clsHits = SUBSYSTEM_CLASS_MAP[key] || [];
        const featHits = SUBSYSTEM_FEAT_MAP[key] || [];
        if (classNames.some(c => clsHits.some(k => c.includes(k)))) owned.add(key);
        if (featNames.some(f => featHits.some(k => f.includes(k)))) owned.add(key);
        if (boons.some(b => b.includes(key))) owned.add(key);
      });
      if (raceLower.includes('azurin') || raceLower.includes('duskling') || raceLower.includes('rilkan') || raceLower.includes('skarn')) {
        owned.add('incarnum');
      }
      if (raceLower.includes('synad') || raceLower.includes('elans') || raceLower === 'elan' || raceLower.includes('maenad') || raceLower.includes('xeph') || raceLower.includes('dromite') || raceLower.includes('kalashtar')) {
        owned.add('psionics');
      }
      if ((Array.isArray(char?.psionics?.powers) && char.psionics.powers.length > 0) || (Array.isArray(char?.powers) && char.powers.length > 0) || (Number(char?.psionics?.maxPP) || 0) > 0) owned.add('psionics');
      if ((Array.isArray(char?.incarnum?.soulmelds) && char.incarnum.soulmelds.length > 0) || (Array.isArray(char?.soulmelds) && char.soulmelds.length > 0)) owned.add('incarnum');
      if ((Array.isArray(char?.pactMagic?.vestiges) && char.pactMagic.vestiges.length > 0) || (Array.isArray(char?.vestiges) && char.vestiges.length > 0)) owned.add('pact');
      if ((Array.isArray(char?.shadowMagic?.mysteries) && char.shadowMagic.mysteries.length > 0) || (Array.isArray(char?.mysteries) && char.mysteries.length > 0)) owned.add('shadow');
      if ((Array.isArray(char?.truenaming?.utterances) && char.truenaming.utterances.length > 0) || (Array.isArray(char?.utterances) && char.utterances.length > 0)) owned.add('truenaming');

      const activeDisciplines = MAGIC_DISCIPLINES_META.map(m => m.key).filter(k => owned.has(k));
      return { totalLevel, activeDisciplines, sheet };
    }

    function resolvePreferredMagicDiscipline(char = character) {
      if (!char) return 'spontaneous';

      // Compute highest Caster / Martial Class Level first
      const levels = getMagicDisciplineClassLevels(char);
      const order = ['spontaneous', 'prepared', 'divine', 'martial'];
      let bestDisc = null;
      let maxLvl = 0;
      order.forEach(disc => {
        if ((levels[disc] || 0) > maxLvl) {
          maxLvl = levels[disc];
          bestDisc = disc;
        }
      });

      // 1. Homebrew Disciplines (Non-destructive: never overwrites user's casterType / boonDisciplines when a class is added)
      const boons = getCharacterBoonDisciplines(char);
      if (boons.length > 0) {
        const primaryBoon = boons[0] === 'warlock' ? 'spontaneous' : boons[0];
        if (!bestDisc || maxLvl === 0 || char.settings?.casterTypeExplicit === true) {
          if (['spontaneous', 'prepared', 'divine', 'martial'].includes(primaryBoon)) {
            return primaryBoon;
          }
        }
      }

      // 2. Highest Caster / Martial Class Level
      if (bestDisc && maxLvl > 0) return bestDisc;

      // 3. Check actual populated spells/maneuvers before generic slot fallbacks
      if ((Array.isArray(char.spellcasting?.divineSpells) && char.spellcasting.divineSpells.length > 0)
        || (Array.isArray(char.spellcasting?.divineSlots) && char.spellcasting.divineSlots.some(s => (Number(s.daily) || 0) > 0))) {
        return 'divine';
      }
      if ((Array.isArray(char.spellcasting?.preparedSpells) && char.spellcasting.preparedSpells.length > 0)
        || (Array.isArray(char.spellcasting?.preparedSlots) && char.spellcasting.preparedSlots.some(s => (Number(s.daily) || 0) > 0))) {
        return 'prepared';
      }
      if ((Array.isArray(char.tomeOfBattle?.readiedManeuvers) && char.tomeOfBattle.readiedManeuvers.length > 0)
        || (Array.isArray(char.tomeOfBattle?.maneuversKnown) && char.tomeOfBattle.maneuversKnown.length > 0)) {
        return 'martial';
      }

      // 4. Owned subsystem disciplines (Psionics / Incarnum / Pact / Shadow / Truenaming)
      const { activeDisciplines } = computeSubsystemContext(char);
      if (activeDisciplines.length > 0) {
        return activeDisciplines[0];
      }

      // 5. Fallback to any unlocked slots / flags
      const classesStatus = checkCharacterMagicClasses();
      if (classesStatus.hasDivine && !classesStatus.hasSpontaneous && !classesStatus.hasPrepared) return 'divine';
      if (classesStatus.hasPrepared && !classesStatus.hasSpontaneous) return 'prepared';
      if (classesStatus.hasMartial && !classesStatus.hasSpontaneous) return 'martial';
      if (classesStatus.hasSpontaneous) return 'spontaneous';
      if (classesStatus.hasPrepared) return 'prepared';
      if (classesStatus.hasDivine) return 'divine';
      if (classesStatus.hasMartial) return 'martial';
      return 'spontaneous';
    }

    function autoSelectMagicDisciplineTab(char = character, forceResolve = false) {
      const manualChoice = (!forceResolve)
        ? (window._userManualMagicDiscipline || char?._preferredMagicDiscipline || null)
        : null;
      const ctx = computeSubsystemContext(char);
      let preferred = manualChoice || resolvePreferredMagicDiscipline(char);
      if (!manualChoice && ctx.totalLevel >= 1 && ctx.activeDisciplines.length > 0 && !ctx.activeDisciplines.includes(preferred)) {
        preferred = ctx.activeDisciplines[0];
      }
      if (['spontaneous', 'prepared', 'divine'].includes(preferred)) {
        window.currentCompactSlotsSource = preferred;
      }
      window._isAutoSelectingMagicTab = true;
      try {
        switchMagicDisciplineTab(preferred);
      } finally {
        window._isAutoSelectingMagicTab = false;
      }
      return preferred;
    }

    function renderPreparedSpells() {
      const classesStatus = checkCharacterMagicClasses();
      if (typeof renderPreparedDisciplineView === 'function') renderPreparedDisciplineView(classesStatus.hasPrepared);
    }

    function renderDivineSpells() {
      const classesStatus = checkCharacterMagicClasses();
      if (typeof renderDivineDisciplineView === 'function') renderDivineDisciplineView(classesStatus.hasDivine);
    }

    function getDisciplineBadgeInfo(discKey, sheet, activeDisciplines) {
      const isOwned = activeDisciplines.includes(discKey);
      const sv = sheet?.spells || getSpellsView();
      if (discKey === 'spontaneous') {
        const slots = Array.isArray(sv?.slotsByLevelView?.spontaneousArray) ? sv.slotsByLevelView.spontaneousArray : (character?.spellcasting?.slots || []);
        const daily = slots.reduce((sum, s) => sum + (Number(s.daily) || 0), 0);
        const used = slots.reduce((sum, s) => sum + (Number(s.used) || 0), 0);
        const rem = Math.max(0, daily - used);
        return (isOwned || daily > 0) ? { text: `${rem} / ${daily}`, isOwned: true } : { text: 'No Class', isOwned: false };
      }
      if (discKey === 'prepared') {
        const slots = Array.isArray(sv?.slotsByLevelView?.preparedArray) ? sv.slotsByLevelView.preparedArray : (character?.spellcasting?.preparedSlots || []);
        const daily = slots.reduce((sum, s) => sum + (Number(s.daily) || 0), 0);
        const used = slots.reduce((sum, s) => sum + (Number(s.used) || 0), 0);
        const rem = Math.max(0, daily - used);
        return (isOwned || daily > 0) ? { text: `${rem} / ${daily}`, isOwned: true } : { text: 'No Class', isOwned: false };
      }
      if (discKey === 'divine') {
        const slots = Array.isArray(sv?.slotsByLevelView?.divineArray) ? sv.slotsByLevelView.divineArray : (character?.spellcasting?.divineSlots || []);
        const daily = slots.reduce((sum, s) => sum + (Number(s.daily) || 0), 0);
        const used = slots.reduce((sum, s) => sum + (Number(s.used) || 0), 0);
        const rem = Math.max(0, daily - used);
        return (isOwned || daily > 0) ? { text: `${rem} / ${daily}`, isOwned: true } : { text: 'No Class', isOwned: false };
      }
      if (discKey === 'martial') {
        const initInfo = getInitiatorInfo();
        const readied = character?.tomeOfBattle?.readiedManeuvers || [];
        const readyCount = readied.filter(m => !m.expended).length;
        const totalReadied = initInfo.maxReadied || 0;
        return (isOwned && initInfo.il > 0) ? { text: `${readyCount} / ${totalReadied}`, isOwned: true } : { text: 'No Class', isOwned: false };
      }
      const sub = getSubsystemSnapshot(discKey, character, sheet);
      if (discKey === 'psionics') {
        return (isOwned || sub.powers.length > 0 || sub.maxPP > 0)
          ? { text: `${sub.currentPP} / ${sub.maxPP} PP`, isOwned: true }
          : { text: 'No Class', isOwned: false };
      }
      if (discKey === 'incarnum') {
        return (isOwned || sub.soulmelds.length > 0 || sub.essentiaPool > 0)
          ? { text: `${sub.availableEssentia}/${sub.essentiaPool} Ess`, isOwned: true }
          : { text: 'No Class', isOwned: false };
      }
      if (discKey === 'pact') {
        return (isOwned || sub.vestiges.length > 0 || sub.effectiveBinderLevel > 0)
          ? { text: `${sub.vestiges.length}/${sub.maxVestiges || 1} Vest`, isOwned: true }
          : { text: 'No Class', isOwned: false };
      }
      if (discKey === 'shadow') {
        return (isOwned || sub.mysteries.length > 0 || sub.casterLevel > 0)
          ? { text: `${sub.mysteries.length} Myst`, isOwned: true }
          : { text: 'No Class', isOwned: false };
      }
      if (discKey === 'truenaming') {
        return (isOwned || sub.utterances.length > 0 || sub.truenamerLevel > 0)
          ? { text: `${sub.truespeakBonus >= 0 ? '+' : ''}${sub.truespeakBonus} TS`, isOwned: true }
          : { text: 'No Class', isOwned: false };
      }
      return { text: 'No Class', isOwned: false };
    }

    function buildDisciplineButtonHtml(meta, activeDisc, badgeInfo, extraClass = '') {
      const isActive = meta.key === activeDisc;
      const toneClass = isActive ? meta.activeClass : meta.idleClass;
      const badgeClass = isActive || badgeInfo.isOwned ? meta.badgeActive : meta.badgeIdle;
      const badgeIdAttr = ['spontaneous', 'prepared', 'divine', 'martial'].includes(meta.key)
        ? ` id="tab-${meta.key}-badge"`
        : ` id="tab-${meta.key}-badge"`;
      const esc = (typeof UI !== 'undefined' && UI.escapeHtml) ? UI.escapeHtml : (s) => String(s ?? '');
      return `
        <button type="button" id="magic-tab-btn-${meta.key}" data-action="spells:switch-discipline" data-tab="${meta.key}" class="discipline-tab-card ${extraClass} h-9 px-3 rounded-lg text-xs font-bold transition flex items-center justify-between gap-1.5 cursor-pointer whitespace-nowrap border ${toneClass}">
          <span class="flex items-center gap-1.5 min-w-0">
            <span class="text-sm shrink-0">${meta.icon}</span>
            <span class="truncate">${esc(meta.label)}</span>
          </span>
          <span${badgeIdAttr} class="text-[10px] px-1.5 py-0.5 rounded-full font-mono font-bold border shrink-0 ${badgeClass}">${esc(badgeInfo.text)}</span>
        </button>
      `;
    }

    function _isCalmSpellsOwned() {
      return Boolean(typeof window !== 'undefined' && window.Sheet && window.Sheet.regions && window.Sheet.regions.owns('spells'));
    }

    function _notifyCalmPrepRender() {
      if (typeof window !== 'undefined' && window.Sheet && window.Sheet.prep && typeof window.Sheet.prep.scheduleRender === 'function') {
        window.Sheet.prep.scheduleRender();
      }
    }

    function setActiveMagicDiscipline(discipline, opts = {}) {
      const validKeys = MAGIC_DISCIPLINES_META.map(m => m.key);
      const next = validKeys.includes(discipline) ? discipline : 'spontaneous';
      window._currentMagicDiscipline = next;
      if (opts.manual) {
        window._userManualMagicDiscipline = next;
        if (character) character._preferredMagicDiscipline = next;
      }
      if (['spontaneous', 'prepared', 'divine'].includes(next)) {
        window.currentCompactSlotsSource = next;
      }
      return next;
    }

    function renderDisciplineTopBar(char = character) {
      if (_isCalmSpellsOwned()) { _notifyCalmPrepRender(); return; }
      const tabsEl = document.getElementById('magic-discipline-tabs');
      const toggleWrap = document.getElementById('magic-discipline-drawer-toggle-wrap');
      const toggleBtn = document.getElementById('btn-toggle-discipline-drawer');
      const toggleLabel = document.getElementById('discipline-drawer-toggle-label');
      const toggleChevron = document.getElementById('discipline-drawer-toggle-chevron');
      const drawerEl = document.getElementById('magic-discipline-drawer');
      const drawerGrid = document.getElementById('magic-discipline-drawer-grid');
      if (!tabsEl) return;

      const activeDisc = window._currentMagicDiscipline || 'spontaneous';
      const { totalLevel, activeDisciplines, sheet } = computeSubsystemContext(char);
      const isDiscoveryMode = (totalLevel === 0);

      if (isDiscoveryMode) {
        tabsEl.className = 'discipline-discovery-grid flex-1 min-w-0';
        tabsEl.innerHTML = MAGIC_DISCIPLINES_META.map(meta => {
          const badge = getDisciplineBadgeInfo(meta.key, sheet, activeDisciplines);
          return buildDisciplineButtonHtml(meta, activeDisc, badge);
        }).join('');
        if (toggleWrap) toggleWrap.classList.add('hidden');
        if (drawerEl) drawerEl.classList.add('hidden');
        if (drawerGrid) drawerGrid.innerHTML = '';
        return;
      }

      const ownedMeta = MAGIC_DISCIPLINES_META.filter(m => activeDisciplines.includes(m.key));
      const otherMeta = MAGIC_DISCIPLINES_META.filter(m => !activeDisciplines.includes(m.key));

      if (ownedMeta.length === 0) {
        tabsEl.className = 'discipline-focused-row flex-1 min-w-0';
        const activeMeta = MAGIC_DISCIPLINES_META.find(m => m.key === activeDisc);
        tabsEl.innerHTML = `
          <div class="h-9 px-3 rounded-lg bg-slate-900/90 border border-slate-800 text-xs text-slate-300 flex items-center justify-between gap-2 min-w-0 flex-1">
            <span class="truncate">No Active Casting / Subsystem Classes</span>
            ${activeMeta ? `<span class="badge bg-indigo-950 text-indigo-300 border border-indigo-700/70 text-[10px] shrink-0">${activeMeta.icon} Preview: ${UI.escapeHtml(activeMeta.label)}</span>` : ''}
          </div>
        `;
      } else {
        tabsEl.className = 'discipline-focused-row flex-1 min-w-0';
        tabsEl.innerHTML = ownedMeta.map(meta => {
          const badge = getDisciplineBadgeInfo(meta.key, sheet, activeDisciplines);
          return buildDisciplineButtonHtml(meta, activeDisc, badge, 'discipline-focused-btn');
        }).join('');
      }

      if (otherMeta.length > 0 && toggleWrap && toggleBtn && drawerEl && drawerGrid) {
        toggleWrap.classList.remove('hidden');
        if (toggleLabel) {
          toggleLabel.textContent = ownedMeta.length === 0
            ? `Explore All 9 Disciplines (${otherMeta.length})`
            : `Other Disciplines (${otherMeta.length})`;
        }
        toggleBtn.setAttribute('aria-expanded', _disciplineDrawerOpen ? 'true' : 'false');
        if (toggleChevron) toggleChevron.textContent = _disciplineDrawerOpen ? '▴' : '▾';
        if (_disciplineDrawerOpen) {
          drawerEl.classList.remove('hidden');
          drawerGrid.innerHTML = otherMeta.map(meta => {
            const badge = getDisciplineBadgeInfo(meta.key, sheet, activeDisciplines);
            return buildDisciplineButtonHtml(meta, activeDisc, badge);
          }).join('');
        } else {
          drawerEl.classList.add('hidden');
          drawerGrid.innerHTML = '';
        }
      } else {
        if (toggleWrap) toggleWrap.classList.add('hidden');
        if (drawerEl) drawerEl.classList.add('hidden');
        if (drawerGrid) drawerGrid.innerHTML = '';
      }
    }

    function switchMagicDisciplineTab(discipline) {
      discipline = setActiveMagicDiscipline(discipline, { manual: !window._isAutoSelectingMagicTab });
      if (_isCalmSpellsOwned()) {
        _notifyCalmPrepRender();
        return;
      }
      const classesStatus = checkCharacterMagicClasses();

      const views = {
        spontaneous: document.getElementById('discipline-view-spontaneous'),
        prepared: document.getElementById('discipline-view-prepared'),
        divine: document.getElementById('discipline-view-divine'),
        martial: document.getElementById('discipline-view-martial'),
        psionics: document.getElementById('magic-panel-psionics'),
        incarnum: document.getElementById('magic-panel-incarnum'),
        pact: document.getElementById('magic-panel-pact'),
        shadow: document.getElementById('magic-panel-shadow'),
        truenaming: document.getElementById('magic-panel-truenaming')
      };

      // Show active view, hide others
      Object.keys(views).forEach(key => {
        if (views[key]) {
          if (key === discipline) views[key].classList.remove('hidden');
          else views[key].classList.add('hidden');
        }
      });

      renderDisciplineTopBar(character);

      // Unmount dynamic card lists of inactive disciplines so only the 1 active discipline lives in DOM
      const unmountIdsByDiscipline = {
        spontaneous: ['known-spells-tbody', 'spell-slots-container'],
        prepared: ['discipline-prepared-content'],
        divine: ['discipline-divine-content'],
        martial: ['maneuvers-container', 'maneuvers-library-tbody'],
        psionics: ['magic-panel-psionics'],
        incarnum: ['magic-panel-incarnum'],
        pact: ['magic-panel-pact'],
        shadow: ['magic-panel-shadow'],
        truenaming: ['magic-panel-truenaming']
      };
      Object.keys(unmountIdsByDiscipline).forEach(key => {
        if (key === discipline) return;
        unmountIdsByDiscipline[key].forEach(elId => {
          const el = document.getElementById(elId);
          if (el && el.innerHTML) el.innerHTML = '';
        });
      });

      // Render ONLY the active discipline subview
      if (discipline === 'spontaneous') {
        renderSpellSlots();
        renderKnownSpells();
      } else if (discipline === 'prepared') {
        renderPreparedDisciplineView(classesStatus.hasPrepared);
      } else if (discipline === 'divine') {
        renderDivineDisciplineView(classesStatus.hasDivine);
      } else if (discipline === 'martial') {
        renderManeuvers();
      } else if (typeof renderSubsystemPanel === 'function') {
        renderSubsystemPanel(discipline);
      }
    }

    function calculateWizardSlots(wizardLvl, intScore, existingSlots = []) {
      const prevSlots = Array.isArray(existingSlots) ? existingSlots : [];
      if (Number(wizardLvl) <= 0) return prevSlots.filter(s => (Number(s.daily) || 0) > 0);
      const lvl = Math.min(20, Math.max(1, Number(wizardLvl) || 1));
      const intMod = Math.floor(((Number(intScore) || 10) - 10) / 2);
      const wizDailyTable = [
        [],
        [3, 1],
        [4, 2],
        [4, 2, 1],
        [4, 3, 2],
        [4, 3, 2, 1],
        [4, 3, 3, 2],
        [4, 4, 3, 2, 1],
        [4, 4, 3, 3, 2],
        [4, 4, 4, 3, 2, 1],
        [4, 4, 4, 3, 3, 2],
        [4, 4, 4, 4, 3, 2, 1],
        [4, 4, 4, 4, 3, 3, 2],
        [4, 4, 4, 4, 4, 3, 2, 1],
        [4, 4, 4, 4, 4, 3, 3, 2],
        [4, 4, 4, 4, 4, 4, 3, 2, 1],
        [4, 4, 4, 4, 4, 4, 3, 3, 2],
        [4, 4, 4, 4, 4, 4, 4, 3, 2, 1],
        [4, 4, 4, 4, 4, 4, 4, 3, 3, 2],
        [4, 4, 4, 4, 4, 4, 4, 4, 3, 3],
        [4, 4, 4, 4, 4, 4, 4, 4, 4, 4]
      ];
      const baseDaily = wizDailyTable[lvl] || [3, 1];
      const result = baseDaily.map((base, spellLvl) => {
        const bonus = (spellLvl >= 1 && intMod >= spellLvl) ? Math.floor((intMod - spellLvl) / 4) + 1 : 0;
        const itemSlotBonus = Number(character?.bonusSpellSlotsByLevel?.[spellLvl]) || 0;
        const prev = prevSlots.find(s => Number(s.level) === spellLvl);
        const dmBonus = prev ? (Number(prev.dmBonus) || 0) : 0;
        const tempBonus = prev ? Math.max(0, Number(prev.tempBonus) || 0) : 0;
        const daily = Math.max(0, base + bonus + itemSlotBonus + dmBonus + tempBonus);
        return {
          level: spellLvl,
          daily,
          dmBonus,
          ...(tempBonus > 0 ? { tempBonus } : {}),
          used: prev ? Math.min(daily, Number(prev.used) || 0) : 0,
          known: daily
        };
      });
      // Retain custom unlocked higher-level slots
      prevSlots.forEach(prev => {
        if (prev && Number(prev.level) >= baseDaily.length) {
          result.push({
            level: Number(prev.level),
            daily: Number(prev.daily) || 0,
            dmBonus: Number(prev.dmBonus) || 0,
            used: Math.min(Number(prev.daily) || 0, Number(prev.used) || 0),
            known: Number(prev.daily) || 0
          });
        }
      });
      return result;
    }

    // ====================================================
    // ⚜️ CLERIC DOMAINS CATALOG ACCESSOR (D&D 3.5e RAW)
    // Sourced 100% dynamically from database/srd_domains.json via SrdCompendium
    // ====================================================
    function getClericDomainsCatalog() {
      const catalog = {};
      if (typeof window !== 'undefined' && window.SrdCompendium && typeof window.SrdCompendium.getAllDomains === 'function') {
        const loaded = window.SrdCompendium.getAllDomains();
        if (Array.isArray(loaded)) {
          loaded.forEach(d => {
            if (!d || !d.name) return;
            const v3Gp = d.grants?.grantedPower;
            const v3Spells = Array.isArray(d.grants?.spellLadder)
              ? d.grants.spellLadder.map(s => ({ level: s.level, id: s.refId || s.id, name: s.spell || s.name }))
              : (d.spells || []);
            catalog[d.name] = {
              id: d.id,
              name: d.name,
              grantedPower: v3Gp?.text || d.grantedPower?.description || d.text || d.description || '',
              classSkills: v3Gp?.classSkills || d.grantedPower?.classSkills || d.classSkills || [],
              grantedFeats: v3Gp?.grantedFeats || d.grantedPower?.grantedFeats || [],
              effects: d.effects || [],
              ruleFlags: d.ruleFlags || {},
              spells: v3Spells
            };
          });
        }
      }
      return catalog;
    }

    if (typeof window !== 'undefined') {
      try {
        Object.defineProperty(window, 'DND35_CLERIC_DOMAINS', {
          get() {
            return getClericDomainsCatalog();
          },
          configurable: true,
          enumerable: true
        });
      } catch (_) {
        window.DND35_CLERIC_DOMAINS = {};
      }
    }

    function hasClericDomainCapability(char = character) {
      if (!char) return false;
      if (typeof RuleEngine !== 'undefined' && typeof RuleEngine.hasDomainCapability === 'function') {
        return RuleEngine.hasDomainCapability(char, { allowLazyLoad: false });
      }
      if (Array.isArray(char.spellcasting?.domains) && char.spellcasting.domains.filter(Boolean).length > 0) {
        return true;
      }
      return false;
    }

    function getCharacterClericDomains(char = character) {
      if (!char) return [];
      if (Array.isArray(char.spellcasting?.domains) && char.spellcasting.domains.some(Boolean)) {
        return char.spellcasting.domains.filter(Boolean);
      }
      // Harvest from levelProgression specialAbilities or feats if present (pure read, no mutation)
      const harvested = [];
      (char.levelProgression || []).forEach(p => {
        if (!p || p.active === false) return;
        [...(p.specialAbilities || []), ...(p.feats || [])].forEach(str => {
          const m = String(str || '').match(/Domain:\s*([A-Za-z]+)/i);
          const hasDom = (window.SrdCompendium && typeof window.SrdCompendium.getDomain === 'function')
            ? Boolean(window.SrdCompendium.getDomain(m?.[1]))
            : Boolean(DND35_CLERIC_DOMAINS && DND35_CLERIC_DOMAINS[m?.[1]]);
          if (m && hasDom && !harvested.includes(m[1])) {
            harvested.push(m[1]);
          }
        });
      });
      if (harvested.length > 0) {
        return harvested.slice(0, 2);
      }
      return [];
    }
    window.getCharacterClericDomains = getCharacterClericDomains;
    window.hasClericDomainCapability = hasClericDomainCapability;

    // D&D 3.5e RAW Domain Eligibility Checker (Alignment Domain Rule & Deity Portfolio Rule — PHB p. 32)
    function checkClericDomainEligibility(domainName, char = character) {
      const dom = String(domainName || '').trim();
      const charAxes = (typeof parseAlignmentAxes === 'function') ? parseAlignmentAxes(char?.alignment) : null;
      const deityMeta = (typeof getCharacterDeityMeta === 'function') ? getCharacterDeityMeta(char) : null;

      // 1. Alignment Domain Rule (PHB p. 32: "A cleric can select an alignment domain only if his alignment matches that domain.")
      const alignReqMap = {
        Good:  { check: (a) => a.ge === 1,  label: 'Good (LG, NG, or CG)' },
        Evil:  { check: (a) => a.ge === -1, label: 'Evil (LE, NE, or CE)' },
        Law:   { check: (a) => a.lc === -1, label: 'Lawful (LG, LN, or LE)' },
        Chaos: { check: (a) => a.lc === 1,  label: 'Chaotic (CG, CN, or CE)' }
      };
      if (alignReqMap[dom] && charAxes && !charAxes.isAny) {
        if (!alignReqMap[dom].check(charAxes)) {
          return {
            eligible: false,
            alignmentBlocked: true,
            deityBlocked: false,
            inDeityPortfolio: Boolean(deityMeta?.domains?.some(d => d.toLowerCase() === dom.toLowerCase())),
            reason: `PHB p. 32 Alignment Domain Rule: The ${dom} domain requires a ${alignReqMap[dom].label} alignment (current: ${charAxes.label}).`
          };
        }
      }

      // 2. Deity Portfolio Rule (PHB p. 32)
      const hasSpecificDeity = Boolean(
        deityMeta &&
        deityMeta.found &&
        !deityMeta.isPhilosophical &&
        Array.isArray(deityMeta.domains) &&
        deityMeta.domains.length > 0 &&
        !deityMeta.domains.some(d => d.toLowerCase() === 'universal')
      );
      const inPortfolio = hasSpecificDeity
        ? deityMeta.domains.some(d => d.toLowerCase() === dom.toLowerCase())
        : true;

      if (hasSpecificDeity && !inPortfolio) {
        return {
          eligible: false,
          alignmentBlocked: false,
          deityBlocked: true,
          inDeityPortfolio: false,
          reason: `Not in ${deityMeta.name}'s portfolio (${deityMeta.domains.join(', ')}).`
        };
      }

      return {
        eligible: true,
        alignmentBlocked: false,
        deityBlocked: false,
        inDeityPortfolio: hasSpecificDeity ? inPortfolio : false,
        reason: hasSpecificDeity ? `Granted by ${deityMeta.name}` : 'Available Domain'
      };
    }

    // D&D 3.5e RAW Cleric Positive/Negative Energy Policy (Cure vs. Inflict — PHB p. 32–33)
    function resolveClericEnergyPolicy(char = character) {
      const charAxes = (typeof parseAlignmentAxes === 'function') ? parseAlignmentAxes(char?.alignment) : null;
      const deityMeta = (typeof getCharacterDeityMeta === 'function') ? getCharacterDeityMeta(char) : null;
      const deityAxes = (deityMeta && !deityMeta.isPhilosophical && typeof parseAlignmentAxes === 'function')
        ? parseAlignmentAxes(deityMeta.alignment)
        : null;

      if (charAxes && !charAxes.isAny) {
        if (charAxes.ge === 1) {
          return {
            forcedMode: 'cure',
            locked: true,
            reason: `Good Cleric (${charAxes.label}) must channel Positive Energy (Cure Wounds / Turn Undead) per PHB p. 32.`
          };
        }
        if (charAxes.ge === -1) {
          return {
            forcedMode: 'inflict',
            locked: true,
            reason: `Evil Cleric (${charAxes.label}) must channel Negative Energy (Inflict Wounds / Rebuke Undead) per PHB p. 32.`
          };
        }
      }

      if (deityAxes && !deityAxes.isAny) {
        if (deityAxes.ge === 1) {
          return {
            forcedMode: 'cure',
            locked: true,
            reason: `Neutral Cleric of a Good deity (${deityMeta.name}: ${deityAxes.label}) must channel Positive Energy (Cure Wounds) per PHB p. 32.`
          };
        }
        if (deityAxes.ge === -1) {
          return {
            forcedMode: 'inflict',
            locked: true,
            reason: `Neutral Cleric of an Evil deity (${deityMeta.name}: ${deityAxes.label}) must channel Negative Energy (Inflict Wounds) per PHB p. 32.`
          };
        }
      }

      return {
        forcedMode: null,
        locked: false,
        reason: 'Neutral Cleric of a Neutral deity (or Philosophical Faith) may choose between Positive (Cure) and Negative (Inflict) Energy.'
      };
    }

    window.checkClericDomainEligibility = checkClericDomainEligibility;
    window.resolveClericEnergyPolicy = resolveClericEnergyPolicy;

    function calculateDivineSlots(divineLvl, wisScore, existingSlots = []) {
      const prevSlots = Array.isArray(existingSlots) ? existingSlots : [];
      if (Number(divineLvl) <= 0) return prevSlots.filter(s => (Number(s.daily) || 0) > 0);
      const lvl = Math.min(20, Math.max(1, Number(divineLvl) || 1));
      const wisMod = Math.floor(((Number(wisScore) || 10) - 10) / 2);
      const hasDomainSlot = hasClericDomainCapability(character);

      // D&D 3.5e RAW Base Daily Slots (PHB Table 3-6 Cleric / Table 3-8 Druid, BEFORE +1 Domain Slot)
      const baseDivineTable = [
        [],
        [3, 1],
        [4, 2],
        [4, 2, 1],
        [5, 3, 2],
        [5, 3, 2, 1],
        [5, 3, 3, 2],
        [6, 4, 3, 2, 1],
        [6, 4, 3, 3, 2],
        [6, 4, 4, 3, 2, 1],
        [6, 4, 4, 3, 3, 2],
        [6, 5, 4, 4, 3, 2, 1],
        [6, 5, 4, 4, 3, 3, 2],
        [6, 5, 5, 4, 4, 3, 2, 1],
        [6, 5, 5, 4, 4, 3, 3, 2],
        [6, 5, 5, 5, 4, 4, 3, 2, 1],
        [6, 5, 5, 5, 4, 4, 3, 3, 2],
        [6, 5, 5, 5, 5, 4, 4, 3, 2, 1],
        [6, 5, 5, 5, 5, 4, 4, 3, 3, 2],
        [6, 5, 5, 5, 5, 4, 4, 4, 3, 3],
        [6, 5, 5, 5, 5, 5, 4, 4, 4, 4]
      ];
      const baseDaily = baseDivineTable[lvl] || [3, 1];
      const result = baseDaily.map((base, spellLvl) => {
        const bonus = (spellLvl >= 1 && wisMod >= spellLvl) ? Math.floor((wisMod - spellLvl) / 4) + 1 : 0;
        const prev = prevSlots.find(s => Number(s.level) === spellLvl);
        const dmBonus = prev ? (Number(prev.dmBonus) || 0) : 0;
        const tempBonus = prev ? Math.max(0, Number(prev.tempBonus) || 0) : 0;
        const regularDaily = Math.max(0, base + bonus + dmBonus + tempBonus);
        const domainDaily = (hasDomainSlot && spellLvl >= 1 && spellLvl <= 9) ? 1 : 0;
        const daily = regularDaily + domainDaily;
        const domainUsed = prev ? Math.min(domainDaily, Math.max(0, Number(prev.domainUsed) || 0)) : 0;
        const used = prev ? Math.min(daily, Math.max(domainUsed, Number(prev.used) || 0)) : 0;
        return {
          level: spellLvl,
          daily,
          regularDaily,
          domainDaily,
          domainUsed,
          dmBonus,
          ...(tempBonus > 0 ? { tempBonus } : {}),
          used,
          known: daily
        };
      });
      // Retain custom unlocked higher-level slots
      prevSlots.forEach(prev => {
        if (prev && Number(prev.level) >= baseDaily.length) {
          const dVal = Number(prev.daily) || 0;
          result.push({
            level: Number(prev.level),
            daily: dVal,
            regularDaily: Number(prev.regularDaily ?? dVal) || 0,
            domainDaily: Number(prev.domainDaily) || 0,
            domainUsed: Math.min(Number(prev.domainDaily) || 0, Number(prev.domainUsed) || 0),
            dmBonus: Number(prev.dmBonus) || 0,
            used: Math.min(dVal, Number(prev.used) || 0),
            known: dVal
          });
        }
      });
      return result;
    }
    function getPreparedCasterInfo() {
      const classesStatus = checkCharacterMagicClasses();
      const intVal = character?.stats?.INT?.value ?? character?.abilities?.int ?? 10;
      const intMod = character?.stats?.INT?.mod ?? Math.floor((intVal - 10) / 2);
      const clMode = character?.settings?.clMode || 'Class Level';
      const isPrepBoon = isDisciplineHomebrew('prepared', character);
      const prog = character?.levelProgression || [];
      const activeLevels = prog.filter(p => p.active !== false).length || Number(character?.level) || 0;
      const wizLvls = getMagicDisciplineClassLevels(character).prepared;
      
      let cl = 0;
      if (isPrepBoon) {
        cl = Math.max(wizLvls, activeLevels, 1);
      } else if (wizLvls > 0) {
        cl = wizLvls;
      } else if (classesStatus.hasPrepared) {
        cl = 1;
      }
      return { statKey: 'INT', statVal: intVal, statMod: intMod, cl, clMode: isPrepBoon ? 'Character Level (Homebrew)' : clMode, hasClass: classesStatus.hasPrepared, wizLvls, isPrepBoon };
    }

    function getDivineCasterInfo() {
      const svDiv = typeof getSpellsView === 'function' ? getSpellsView()?.casterStatsView?.divine : null;
      const classesStatus = checkCharacterMagicClasses();
      const baseWisVal = character?.stats?.WIS?.value ?? character?.abilities?.wis ?? 10;
      const clMode = character?.settings?.clMode || 'Class Level';
      const isDivBoon = isDisciplineHomebrew('divine', character);
      const prog = character?.levelProgression || [];
      const activeLevels = prog.filter(p => p.active !== false).length || Number(character?.level) || 0;
      const divLvls = getMagicDisciplineClassLevels(character).divine;
      
      let cl = 0;
      if (svDiv && typeof svDiv.cl === 'number') {
        cl = svDiv.cl;
      } else if (isDivBoon) {
        cl = Math.max(divLvls, activeLevels, 1);
      } else if (divLvls > 0) {
        cl = divLvls;
      } else if (classesStatus.hasDivine) {
        cl = 1;
      }

      // Madness Domain (srd_domains.json): For spellcasting (bonus spells and Save DCs), add Insanity score (Cleric Level / 2) to Wisdom
      const chosenDoms = typeof getCharacterClericDomains === 'function' ? getCharacterClericDomains(character) : [];
      const hasMadness = chosenDoms.some(d => String(d || '').toLowerCase() === 'madness');
      const insanityBonus = (hasMadness && (divLvls > 0 || cl > 0)) ? Math.max(1, Math.floor((divLvls || cl || 1) / 2)) : 0;
      const wisVal = baseWisVal + insanityBonus;
      const wisMod = Math.floor((wisVal - 10) / 2);

      return { statKey: 'WIS', statVal: wisVal, baseWisVal, insanityBonus, statMod: wisMod, cl, clMode: isDivBoon ? 'Character Level (Homebrew)' : clMode, hasClass: classesStatus.hasDivine, divLvls, isDivBoon };
    }

    function renderPreparedDisciplineView(hasPrepared) {
      if (_isCalmSpellsOwned()) { _notifyCalmPrepRender(); return; }
      if (!character) return;
      prefetchSpellPickerChunks();
      const container = document.getElementById('discipline-prepared-content');
      if (!container) return;

      const spellsView = getSpellsView();
      const { statKey, statVal, statMod, cl, clMode, hasClass, wizLvls } = getPreparedCasterInfo();
      let slots = spellsView?.slotsByLevelView?.preparedArray;
      if (!Array.isArray(slots)) {
        const rawSlots = Array.isArray(character.spellcasting?.preparedSlots) ? character.spellcasting.preparedSlots : [];
        if ((wizLvls > 0 || hasClass) && Number(cl) > 0) {
          slots = calculateWizardSlots(cl, statVal, rawSlots);
        } else {
          slots = rawSlots.filter(s => (Number(s.dmBonus) || 0) > 0);
        }
      }
      const spells = Array.isArray(character.spellcasting?.preparedSpells) ? character.spellcasting.preparedSpells : [];
      const ignoreAsf = character?.settings?.ignoreAsf !== false;
      const searchVal = (document.getElementById('prep-spell-filter-search')?.value || '').toLowerCase().trim();
      const schoolVal = document.getElementById('prep-spell-filter-school')?.value || 'all';
      const lvlFilter = window._prepSpellCurrentFilterLevel || 'all';

      // Build 4x3 Fixed Slot Matrix HTML (Levels 0-11) — Clickable Level Filter Cards (Phase P4 #6)
      let matrixHtml = '';
      for (let lvl = 0; lvl <= 11; lvl++) {
        const s = slots.find(item => Number(item.level) === lvl);
        const isUnlocked = Boolean(s && s.daily > 0);
        const remaining = isUnlocked ? (s.daily - s.used) : 0;
        const dc = getSpellDc(lvl, 'prepared');
        const lvlLabel = lvl === 0 ? '0 (Cantrip)' : (lvl >= 10 ? `Level ${lvl} (Epic)` : `Level ${lvl}`);
        const isCardSelected = isUnlocked && String(lvlFilter) === String(lvl);

        if (isUnlocked) {
          const cardStateCls = isCardSelected
            ? 'bg-sky-950/80 border-2 border-sky-400 ring-1 ring-sky-400/50 shadow-md'
            : (remaining <= 0
              ? 'bg-slate-950/70 border border-slate-800/80 hover:border-sky-500/70 opacity-70'
              : 'bg-slate-900/90 border border-sky-800/60 hover:border-sky-400');
          matrixHtml += `
            <button type="button" data-action="spells:prepared-filter-level" data-level="${lvl}" aria-pressed="${isCardSelected ? 'true' : 'false'}" class="${cardStateCls} flex items-center justify-between rounded-xl px-2 sm:px-3 py-2 shadow-sm transition w-full text-left cursor-pointer" title="${isCardSelected ? 'Click to show all levels' : `Filter prepared spells to ${lvlLabel}`}">
              <div class="flex flex-col min-w-0">
                <div class="flex items-center gap-1 sm:gap-1.5 flex-wrap">
                  <span class="font-extrabold text-white text-[11px] sm:text-xs truncate">${lvlLabel}</span>
                  <span class="text-[10px] font-mono px-1.5 py-0.5 rounded bg-sky-950/90 text-emerald-400 border border-sky-700/60 font-bold whitespace-nowrap" title="Save DC = 10 + ${lvl} + ${statKey}(+${statMod >= 0 ? '+' + statMod : statMod})">DC ${dc}</span>
                </div>
                <span class="text-[10px] text-sky-300 font-mono mt-0.5">${s.daily} Prepared Slots</span>
              </div>
              <div class="h-7 w-px bg-slate-800 mx-1 sm:mx-1.5 shrink-0"></div>
              <div class="flex flex-col items-end shrink-0">
                <span class="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">Slots Left</span>
                <span class="text-xs sm:text-sm font-black font-mono ${remaining > 0 ? 'text-emerald-400' : 'text-rose-500'} whitespace-nowrap">${remaining} / ${s.daily}</span>
              </div>
            </button>
          `;
        } else {
          const reqClText = lvl >= 10 ? 'Epic (CL 21+)' : `CL ${Math.max(1, lvl * 2 - 1)}+`;
          matrixHtml += `
            <div class="flex items-center justify-between bg-slate-950/50 border border-slate-800/70 rounded-xl px-2 sm:px-3 py-2 opacity-50 select-none transition w-full" title="${lvlLabel} locked (Requires ${reqClText})">
              <div class="flex flex-col min-w-0">
                <div class="flex items-center gap-1 sm:gap-1.5 flex-wrap">
                  <span class="font-bold text-slate-500 text-[11px] sm:text-xs truncate">${lvlLabel}</span>
                  <span class="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-900 text-slate-500 border border-slate-800 font-bold whitespace-nowrap">DC ${dc}</span>
                </div>
                <span class="text-[10px] text-slate-600 font-mono mt-0.5">🔒 Locked (${reqClText})</span>
              </div>
              <div class="h-7 w-px bg-slate-800/60 mx-1 sm:mx-1.5 shrink-0"></div>
              <div class="flex flex-col items-end shrink-0">
                <span class="text-[10px] text-slate-600 uppercase tracking-wider font-semibold">Slots Left</span>
                <span class="text-xs sm:text-sm font-black font-mono text-slate-600 whitespace-nowrap">🔒 0 / 0</span>
              </div>
            </div>
          `;
        }
      }

      const unlockedLevels = slots.filter(s => s.daily > 0).map(s => Number(s.level));
      const allLevels = Array.from(new Set([...unlockedLevels, ...spells.map(s => getPreparedSpellMetamagicInfo(s).effectiveSlotLevel)])).sort((a, b) => a - b);
      const isAllActive = String(lvlFilter) === 'all';
      const pillsHtml = `
        <button type="button" data-action="spells:prepared-filter-level" data-level="all" aria-pressed="${isAllActive ? 'true' : 'false'}" class="h-8 px-3 rounded-lg text-xs font-bold transition cursor-pointer border inline-flex items-center justify-center ${
          isAllActive ? 'bg-sky-700 text-white border-sky-400 shadow' : 'bg-slate-950 text-slate-300 hover:text-white border-slate-700'
        }">All Levels</button>
        ${!isAllActive ? `<span class="text-[11px] font-mono text-sky-300 px-2 py-1 rounded-lg bg-sky-950/60 border border-sky-700/60">Filtering: Level ${Number(lvlFilter)}</span>` : ''}
      `;

      const displayLevels = lvlFilter === 'all' ? allLevels : [Number(lvlFilter)];
      let rowsHtml = '';
      let totalRendered = 0;

      displayLevels.forEach(lvl => {
        const spellsAtLvl = [];
        spells.forEach((s, idx) => {
          const effLvl = getPreparedSpellMetamagicInfo(s).effectiveSlotLevel;
          if (effLvl === lvl) spellsAtLvl.push({ s, idx });
        });
        const dc = getSpellDc(lvl, 'prepared');
        const slotObj = slots.find(sl => Number(sl.level) === lvl);
        const remainingSlots = slotObj ? Math.max(0, (slotObj.daily || 0) - (slotObj.used || 0)) : 0;
        const totalDaily = slotObj ? (slotObj.daily || 0) : 0;
        const hasActiveSlot = remainingSlots > 0;
        const theme = getSpellLevelTheme(lvl);

        // Seviye Renk Geçiş Başlığı (Level Section Divider)
        if (lvlFilter === 'all') {
          rowsHtml += `
            <tr class="bg-gradient-to-r ${theme.headerGradient} border-y ${theme.border} text-xs font-black select-none">
              <td colspan="8" class="py-2 px-3">
                <div class="flex items-center justify-between gap-2">
                  <div class="flex items-center gap-2">
                    <span class="w-2.5 h-2.5 rounded-full ${theme.dot}"></span>
                    <span class="${theme.text} uppercase tracking-wider font-extrabold text-[11px]">${lvl === 0 ? 'Level 0 (Cantrips)' : `Level ${lvl} Prepared Spells`}</span>
                    <span class="text-[10px] text-slate-400 font-normal">DC ${dc}</span>
                  </div>
                  <div class="flex items-center gap-2 text-[10px]">
                    <span class="${hasActiveSlot ? theme.slotBadgeActive : 'bg-slate-900 text-rose-400 border border-rose-900/60'} px-2 py-0.5 rounded font-mono font-bold">
                      ${totalDaily > 0 ? (hasActiveSlot ? `⚡ ${remainingSlots}/${totalDaily} Slots Ready` : `0/${totalDaily} Slots (Expended)`) : '🔒 No Slots (0/0)'}
                    </span>
                  </div>
                </div>
              </td>
            </tr>
          `;
        }

        if (searchVal || schoolVal !== 'all') {
          spellsAtLvl.filter(({ s }) => {
            if (schoolVal !== 'all' && (s.school || '').toLowerCase() !== schoolVal.toLowerCase()) return false;
            if (searchVal) {
              const str = `${s.name || ''} ${s.benefit || ''} ${s.school || ''}`.toLowerCase();
              if (!str.includes(searchVal)) return false;
            }
            return true;
          }).forEach(({ s, idx }) => {
            totalRendered++;
            rowsHtml += buildPreparedRowHtml(s, idx, lvl, dc);
          });
        } else {
          const quota = slotObj ? slotObj.daily : spellsAtLvl.length;
          const totalRows = Math.max(quota, spellsAtLvl.length);
          for (let i = 0; i < totalRows; i++) {
            totalRendered++;
            if (i < spellsAtLvl.length) {
              rowsHtml += buildPreparedRowHtml(spellsAtLvl[i].s, spellsAtLvl[i].idx, lvl, dc);
            } else {
              rowsHtml += buildPreparedEmptyRowHtml(lvl, dc);
            }
          }
        }
      });

      function buildPreparedRowHtml(s, originalIdx, lvl, baseDc) {
        const mm = getPreparedSpellMetamagicInfo(s);
        const dc = getSpellRowSaveDc(s, mm.effectiveSpellLevel, 'prepared', originalIdx) || baseDc;
        const slotObj = slots.find(sl => Number(sl.level) === lvl);
        const remainingSlots = slotObj ? Math.max(0, (slotObj.daily || 0) - (slotObj.used || 0)) : 0;
        const hasActiveSlot = remainingSlots > 0;
        const theme = getSpellLevelTheme(lvl);
        const spellCl = getSpellEffectiveCl(s, cl);
        const dmgExpr = resolveSpellEffectiveFormula(s, spellCl);
        const mmBadgesHtml = buildMetamagicBadgesHtml(mm);
        const mmEditBtnHtml = buildMetamagicEditBtnHtml('prepared', s, originalIdx);
        const displayAction = mm.castAction || s.action || 'Standard Action';

        return `
          <tr class="transition border-l-4 ${theme.borderLeft} ${
            hasActiveSlot ? `hover:bg-slate-900/70 ${theme.rowBg}` : 'opacity-40 grayscale-[35%] bg-slate-950/60'
          }">
            <td class="py-2.5 px-3 text-center align-middle">
              <span class="badge ${theme.badge} text-[10px] font-bold font-mono px-2 py-0.5">${lvl}</span>
            </td>
            <td class="py-2.5 px-3 font-bold text-white align-middle">
              <div class="flex items-center gap-2 whitespace-nowrap flex-wrap">
                ${getUniversalPinButtonHtml({ name: s.name, type: 'Spell', action: displayAction, desc: s.benefit || '', badge: dmgExpr || '', damageDice: dmgExpr || '' })}
                <span>📖</span>
                <button type="button" data-action="entity:inspect" data-entity-kind="spell" data-entity-id="${UI.escapeAttr(s.id || s.baseEntryId || '')}" data-entity-name="${UI.escapeAttr(s.name || '')}" data-entity-index="${originalIdx}" data-discipline="prepared" class="text-left font-bold cursor-pointer hover:underline ${hasActiveSlot ? 'text-white hover:text-sky-200' : 'text-slate-400 hover:text-slate-200'}" title="Inspect / Edit in Rule Crafter">${UI.escapeHtml(s.name)}</button>
                ${buildSpellPresetChipHtml(s)}
                ${mmBadgesHtml}
                ${!hasActiveSlot ? `<span class="text-[10px] font-mono px-1.5 rounded bg-rose-950/90 text-rose-300 border border-rose-800/80 font-bold shrink-0">0 Slot</span>` : ''}
              </div>
            </td>
            <td class="py-2.5 px-3 text-slate-300">
              <span class="badge bg-sky-950/60 text-sky-300 border border-sky-800/80 text-[10px] font-semibold">${UI.escapeHtml((typeof RuleEngine !== 'undefined' && RuleEngine.getSpellMeta) ? RuleEngine.getSpellMeta(s, 'Universal').school : (s.school || s.spell?.school || 'Universal'))}</span>
            </td>
            <td class="py-2.5 px-3 text-center text-amber-300 text-[11px] whitespace-nowrap font-medium" title="${UI.escapeAttr(displayAction)}">${formatActionShort(displayAction)}</td>
            <td class="py-2.5 px-3 text-slate-300 text-[11px]">${UI.escapeHtml(s.range || '-')}</td>
            <td class="py-2.5 px-3 text-center">
              ${((typeof RuleEngine !== 'undefined' && RuleEngine.getSpellMeta) ? RuleEngine.getSpellMeta(s, 'Universal').hasSave : true)
                ? `<span class="badge bg-slate-900 text-emerald-300 border border-emerald-700/60 font-mono text-[11px] font-bold">DC ${dc}</span>`
                : `<span class="text-slate-500 font-mono text-[11px]" title="No Saving Throw">—</span>`}
            </td>
            <td class="py-2.5 px-3 text-slate-300 text-[11px]">${UI.escapeHtml(s.benefit || '-')}</td>
            <td class="py-2.5 px-3 text-right align-middle">
              <div class="flex items-center justify-end gap-2 w-full">
                ${dmgExpr ? `
                  <button data-action="spells:cast-prepared" data-idx="${originalIdx}" class="${
                    hasActiveSlot 
                      ? 'bg-amber-950/90 hover:bg-amber-800 text-amber-300 hover:text-white border-amber-600/80 cursor-pointer shadow' 
                      : 'opacity-50 cursor-not-allowed bg-slate-900 border-slate-800 text-slate-500'
                  } h-7 min-w-[115px] text-xs font-bold font-mono px-2.5 rounded-lg border transition inline-flex items-center justify-center gap-1.5 whitespace-nowrap" title="${
                    hasActiveSlot ? `Cast Spell & Roll Damage (${dmgExpr})` : '⚠️ No active spell slots remaining (0 Left)'
                  }">
                    ${getFormulaDiceIconSvg(dmgExpr, 'w-3.5 h-3.5 text-amber-400 shrink-0')}
                    <span>${dmgExpr}</span>
                  </button>
                ` : `
                  <button data-action="spells:cast-prepared" data-idx="${originalIdx}" class="${
                    hasActiveSlot 
                      ? 'bg-sky-900/70 hover:bg-sky-600 text-white border-sky-500 cursor-pointer shadow' 
                      : 'opacity-50 cursor-not-allowed bg-slate-900 border-slate-800 text-slate-500'
                  } h-7 min-w-[115px] text-xs font-bold px-2.5 rounded-lg border transition inline-flex items-center justify-center gap-1.5 whitespace-nowrap" title="${
                    hasActiveSlot ? 'Cast Spell (Spend Slot)' : '⚠️ No active spell slots remaining (0 Left)'
                  }">
                    <span>📖</span>
                    <span>Cast</span>
                  </button>
                `}
                ${mmEditBtnHtml}
                <button type="button" data-action="spells:open-row-menu" data-discipline="prepared" data-idx="${originalIdx}" class="w-6 h-6 inline-flex items-center justify-center rounded text-slate-400 hover:text-white hover:bg-slate-800 text-sm font-bold transition cursor-pointer shrink-0" title="Spell Options (Morning Routine, Remove)">
                  ⋯
                </button>
              </div>
            </td>
          </tr>
        `;
      }

      function buildPreparedEmptyRowHtml(lvl, dc) {
        const slotObj = slots.find(sl => Number(sl.level) === lvl);
        const remainingSlots = slotObj ? Math.max(0, (slotObj.daily || 0) - (slotObj.used || 0)) : 0;
        const hasActiveSlot = remainingSlots > 0;
        const theme = getSpellLevelTheme(lvl);

        return `
          <tr class="transition cursor-pointer group border-l-4 ${theme.borderLeft} ${
            hasActiveSlot ? 'hover:bg-sky-950/25 bg-slate-950/20' : 'opacity-40 grayscale-[35%] bg-slate-950/60'
          }" data-action="spells:open-prepared-picker" data-level="${lvl}">
            <td class="py-2.5 px-3 text-center align-middle">
              <span class="badge ${theme.badge} opacity-60 text-[10px] font-bold font-mono px-2 py-0.5">${lvl}</span>
            </td>
            <td class="py-2.5 px-3">
              <button type="button" data-action="spells:open-prepared-picker" data-level="${lvl}" class="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-300/80 group-hover:text-sky-100 cursor-pointer">
                <span class="w-4 h-4 rounded border border-dashed border-sky-500/70 bg-sky-950/60 flex items-center justify-center text-[10px] text-sky-300 group-hover:bg-sky-800 transition">+</span>
                <span class="italic">+ Prepare Spell (Empty Slot)</span>
              </button
            </td>
            <td class="py-2.5 px-3 text-slate-500 text-[10px] italic">-</td>
            <td class="py-2.5 px-3 text-slate-500 text-[10px] italic">-</td>
            <td class="py-2.5 px-3 text-slate-500 text-[10px] italic">-</td>
            <td class="py-2.5 px-3 text-center">
              <span class="badge bg-slate-900/60 text-slate-500 border border-slate-800/80 font-mono text-[10px]">DC ${dc}</span>
            </td>
            <td class="py-2.5 px-3 text-slate-500 text-[11px] italic">This prepared slot is empty. Click to prepare a ${lvl === 0 ? 'Level 0 (Cantrip)' : `Level ${lvl}`} spell.</td>
            <td class="py-2.5 px-3 text-right align-middle">
              <div class="flex items-center justify-end gap-2 w-full">
                <button type="button" data-action="spells:open-prepared-picker" data-level="${lvl}" class="h-7 min-w-[115px] bg-sky-950/80 hover:bg-sky-900 text-sky-300 hover:text-white border border-dashed border-sky-500/80 text-xs font-bold px-2.5 rounded-lg transition shadow-sm inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap" title="Prepare Level ${lvl} Spell">
                  <span>✨</span>
                  <span>+ Select Spell</span>
                </button>
                <span class="w-6 h-6 shrink-0 inline-block"></span>
              </div>
            </td>
          </tr>
        `;
      }

      container.innerHTML = `
        <div class="space-y-4">
          <!-- Caster Header Bar -->
          <div class="bg-gradient-to-r from-sky-950/70 via-slate-900 to-blue-950/50 border border-sky-600/40 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 shadow-md">
            <div class="flex items-center gap-2.5">
              <div class="w-9 h-9 rounded-lg bg-sky-900/70 border border-sky-500/60 flex items-center justify-center text-lg shadow-inner">
                📖
              </div>
              <div>
                <div class="flex flex-wrap items-center gap-2">
                  <h3 class="font-extrabold text-white text-sm md:text-base">Prepared Spellbook (Vancian)</h3>
                  <span class="badge bg-sky-950 text-sky-300 border border-sky-700 text-[10px] font-bold">Wizard</span>
                  <span class="badge bg-amber-950/90 text-amber-300 border border-amber-500/80 text-xs font-extrabold px-2.5 py-0.5 font-mono shadow-sm" title="Caster Level: ${cl} (${clMode})">CL: ${cl}</span>
                  ${!hasPrepared ? `<span class="badge bg-slate-800 text-slate-300 border border-slate-700 text-[10px]">Preview / Inactive Class</span>` : ''}
                </div>
                <p class="text-[11px] text-sky-300">Stat Mod: ${statMod >= 0 ? '+' + statMod : statMod} (${statKey}: ${statVal}) • Includes Base + 24h Gear Bonus • ${clMode}</p>
              </div>
            </div>
            <div class="flex items-center gap-2">
              <span class="h-8 px-2.5 rounded-lg ${ignoreAsf ? 'bg-emerald-950 text-emerald-300 border border-emerald-600' : 'bg-slate-800 text-slate-400 border border-slate-700'} text-xs font-bold inline-flex items-center">${ignoreAsf ? '🛡️ ASF: 0% (Homebrew)' : `🛡️ ASF: ${Number(character?.arcaneSpellFailure?.total) || 0}%`}</span>
              <button data-action="spells:restore-all-prepared" class="w-40 h-8 bg-sky-800 hover:bg-sky-700 text-white text-xs font-bold px-3 rounded-lg border border-sky-500/50 shadow transition inline-flex items-center justify-center gap-1.5 cursor-pointer">
                <span>✨</span>
                <span>Restore All Slots</span>
              </button>
            </div>
          </div>

          <!-- 4x3 Fixed Slot Matrix -->
          <div class="bg-slate-950/80 border border-sky-900/50 rounded-xl p-2.5 space-y-2 shadow">
            <div class="min-h-[24px] flex flex-wrap items-center justify-between gap-2 text-[11px] px-1">
              <span class="text-sky-300 font-bold uppercase tracking-wider flex items-center gap-1.5">
                <span>⚡</span>
                <span>Daily Prepared Slots (4×3 Vancian Matrix):</span>
              </span>
              <div class="flex items-center gap-2">
                <span class="text-slate-400 text-[10px] hidden sm:inline">Casting expends a prepared slot • DM bonus slots supported</span>
                <button type="button" data-action="spells:open-slots-modal" data-discipline="prepared" class="ui-btn-xs h-6 px-2.5 text-[10px] text-amber-400 hover:text-amber-200 font-bold inline-flex items-center gap-1 cursor-pointer bg-slate-900 hover:bg-slate-800 rounded-md border border-amber-900/50 transition" title="Slot Management &amp; DM Bonuses">
                  <span>⚙️</span>
                  <span>Slot &amp; DM Bonus Manager</span>
                </button>
              </div>
            </div>
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 w-full">
              ${matrixHtml}
            </div>
          </div>

          <!-- Search & Filters + Prepared Spells Table -->
          <div class="space-y-3">
            <div class="bg-slate-900/90 border border-slate-800 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3">
              <div class="flex flex-wrap items-center gap-2 flex-1 min-w-[280px]">
                <div class="relative flex-1 min-w-[180px]">
                  <input type="text" id="prep-spell-filter-search" value="${searchVal}" data-input-action="spells:prepared-filter-refresh" data-has-prepared="${Boolean(hasPrepared)}" placeholder="Search prepared spell name, school, or effect..." class="ui-input-md h-8 w-full bg-slate-950 text-white placeholder-slate-500 text-xs rounded-lg border border-slate-700 px-3 pl-8 focus:outline-none focus:border-sky-500">
                  <span class="absolute inset-y-0 left-2.5 flex items-center pointer-events-none text-slate-400 text-xs">🔍</span>
                </div>
                <select id="prep-spell-filter-school" data-change-action="spells:prepared-filter-refresh" data-has-prepared="${Boolean(hasPrepared)}" class="ui-input-md h-8 bg-slate-950 text-slate-300 text-xs rounded-lg border border-slate-700 px-2.5 focus:outline-none focus:border-sky-500 cursor-pointer">
                  <option value="all" ${schoolVal === 'all' ? 'selected' : ''}>All Schools</option>
                  <option value="Abjuration" ${schoolVal === 'Abjuration' ? 'selected' : ''}>Abjuration</option>
                  <option value="Conjuration" ${schoolVal === 'Conjuration' ? 'selected' : ''}>Conjuration</option>
                  <option value="Divination" ${schoolVal === 'Divination' ? 'selected' : ''}>Divination</option>
                  <option value="Enchantment" ${schoolVal === 'Enchantment' ? 'selected' : ''}>Enchantment</option>
                  <option value="Evocation" ${schoolVal === 'Evocation' ? 'selected' : ''}>Evocation</option>
                  <option value="Illusion" ${schoolVal === 'Illusion' ? 'selected' : ''}>Illusion</option>
                  <option value="Necromancy" ${schoolVal === 'Necromancy' ? 'selected' : ''}>Necromancy</option>
                  <option value="Transmutation" ${schoolVal === 'Transmutation' ? 'selected' : ''}>Transmutation</option>
                  <option value="Universal" ${schoolVal === 'Universal' ? 'selected' : ''}>Universal</option>
                </select>
              </div>
              <div class="flex flex-wrap items-center gap-1">
                ${pillsHtml}
              </div>
            </div>

            <!-- Sprint E5 Epic B: Wizard / Spellbook Pool -> 1-Step Prepare with Metamagic -->
            ${buildPreparedSpellbookPanelHtml(hasPrepared)}

            <div class="border border-slate-800 rounded-xl overflow-hidden bg-slate-950/40 shadow">
              <div class="bg-slate-900/80 px-4 py-2.5 text-xs font-bold text-sky-300 flex justify-between items-center border-b border-slate-800">
                <div class="flex items-center gap-2">
                  <span>📖</span>
                  <span class="uppercase tracking-wider">POOL: PREPARED SPELLS &amp; SPELLBOOK</span>
                </div>
                <span class="text-[11px] text-slate-400 font-normal">✨ Cast prepared spells or fill empty Vancian slots</span>
              </div>
              <div class="overflow-x-auto">
                <table class="w-full text-left text-xs">
                  <thead class="bg-slate-950 text-slate-400 text-[10px] uppercase font-bold border-b border-slate-800">
                    <tr>
                      <th class="py-2.5 px-3 w-12 text-center">Lvl</th>
                      <th class="py-2.5 px-3 min-w-[200px]">Spell Name</th>
                      <th class="py-2.5 px-3 w-28">School</th>
                      <th class="py-2.5 px-3 w-16 text-center">Action</th>
                      <th class="py-2.5 px-3 w-28">Range</th>
                      <th class="py-2.5 px-3 w-20 text-center">DC</th>
                      <th class="py-2.5 px-3">Effect & Description</th>
                      <th class="py-2.5 px-3 text-right pr-4 w-40">Actions</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-slate-800 font-medium">
                    ${totalRendered > 0 ? rowsHtml : `<tr><td colspan="8" class="py-8 text-center text-slate-400"><p class="text-xs">No spells match the current filters.</p></td></tr>`}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      `;
    }

    let _spellbookPanelOpen = true;
    let _spellbookTargetClassId = 'cls-wizard';
    let _spellPickerPoolOverride = null;

    function getActiveSpellbookClassId() {
      if (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getPreparedCasterClasses === 'function') {
        const sbCls = RuleEngine.getPreparedCasterClasses(character).find(c => c && c.knownSource === 'spellbook');
        if (sbCls && sbCls.classId) return sbCls.classId;
      }
      return 'cls-wizard';
    }

    function buildPreparedSpellbookPanelHtml(hasPrepared) {
      if (!character) return '';
      const prepClasses = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getPreparedCasterClasses === 'function')
        ? RuleEngine.getPreparedCasterClasses(character)
        : [];
      const sbClass = prepClasses.find(c => c && c.knownSource === 'spellbook') || null;
      const allSb = Array.isArray(character?.spellcasting?.spellbook) ? character.spellcasting.spellbook : [];
      if (!sbClass && allSb.length === 0 && !hasPrepared) return '';
      const classId = sbClass ? sbClass.classId : getActiveSpellbookClassId();
      const className = sbClass ? sbClass.className : 'Wizard';
      const sbEntries = allSb.filter(e => e && (!e.classId || e.classId === classId))
        .slice()
        .sort((a, b) => (Number(a.level) || 0) - (Number(b.level) || 0) || String(a.name || '').localeCompare(String(b.name || '')));
      const isOpen = _spellbookPanelOpen !== false;
      const srcLabelMap = { levelUp: 'Level Up', scribed: 'Scribed', scroll: 'Scroll', mastery: '⭐ Mastery' };
      const ownedMetaCount = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getOwnedMetamagicFeats === 'function')
        ? RuleEngine.getOwnedMetamagicFeats(character).length
        : 0;

      const bodyHtml = !isOpen ? '' : (sbEntries.length === 0
        ? `<div class="px-4 py-3 text-xs text-slate-400 flex flex-wrap items-center justify-between gap-2">
            <span>No spells recorded in ${UI.escapeHtml(className)}'s Spellbook yet. Scribe spells or add Level 0 Cantrips to prepare them directly with Metamagic.</span>
          </div>`
        : `<div class="divide-y divide-slate-800/80 max-h-64 overflow-y-auto">
            ${sbEntries.map(e => {
              const lvl = Math.max(0, Number(e.level) || 0);
              const eId = UI.escapeAttr(String(e.entryId || ''));
              const srcTxt = srcLabelMap[e.source] || 'Scribed';
              const metaBtn = ownedMetaCount > 0
                ? `<button type="button" data-action="spells:prepare-from-spellbook-meta" data-entry-id="${eId}" class="px-2 py-0.5 rounded bg-purple-950/80 hover:bg-purple-800 text-purple-200 border border-purple-700/70 text-[10px] font-bold cursor-pointer transition" title="Prepare with Metamagic (1-step)">✨ +Meta</button>`
                : '';
              return `
                <div class="px-3 py-1.5 flex items-center justify-between gap-2 hover:bg-slate-900/60 text-xs">
                  <div class="flex items-center gap-2 min-w-0">
                    <span class="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-sky-950/90 text-sky-300 border border-sky-800/70 shrink-0">L${lvl}</span>
                    <span class="font-bold text-slate-200 truncate">${UI.escapeHtml(e.name)}</span>
                    <span class="text-[10px] text-slate-400 hidden sm:inline truncate">${UI.escapeHtml(e.school || '')}</span>
                    <span class="text-[10px] font-mono px-1.5 py-0.5 rounded ${e.spellMastery ? 'bg-amber-950/80 text-amber-300 border border-amber-700/60' : 'bg-slate-900 text-slate-400 border border-slate-800'} shrink-0">${UI.escapeHtml(srcTxt)}</span>
                  </div>
                  <div class="flex items-center gap-1 shrink-0">
                    <button type="button" data-action="spells:prepare-from-spellbook" data-entry-id="${eId}" class="px-2 py-0.5 rounded bg-sky-950/80 hover:bg-sky-800 text-sky-200 border border-sky-700/70 text-[10px] font-bold cursor-pointer transition" title="Prepare this spell in a Level ${lvl} slot">+ Prep</button>
                    ${metaBtn}
                    <button type="button" data-action="spells:toggle-spell-mastery" data-entry-id="${eId}" class="w-6 h-5 inline-flex items-center justify-center rounded border ${e.spellMastery ? 'bg-amber-950/80 border-amber-600/70 text-amber-300' : 'bg-slate-900 border-slate-800 text-slate-500 hover:text-amber-300'} text-[10px] cursor-pointer transition" title="Toggle Spell Mastery (PHB p.100)">⭐</button>
                    <button type="button" data-action="spells:remove-from-spellbook" data-entry-id="${eId}" class="w-6 h-5 inline-flex items-center justify-center rounded border bg-slate-900 border-slate-800 text-slate-500 hover:text-rose-400 text-[10px] cursor-pointer transition" title="Remove from Spellbook">✕</button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>`);

      return `
        <div class="border border-sky-900/60 rounded-xl overflow-hidden bg-slate-950/60 shadow">
          <div class="bg-slate-900/90 px-3 py-2 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800">
            <button type="button" data-action="spells:toggle-spellbook-panel" class="flex items-center gap-2 text-xs font-bold text-sky-300 hover:text-white cursor-pointer">
              <span>${isOpen ? '▾' : '▸'}</span>
              <span>📖 ${UI.escapeHtml(className)} Spellbook</span>
              <span class="text-[10px] font-mono px-1.5 py-0.5 rounded bg-sky-950 text-sky-300 border border-sky-800/70">${sbEntries.length}</span>
            </button>
            <div class="flex items-center gap-1.5">
              <button type="button" data-action="spells:add-cantrips-spellbook" data-class-id="${UI.escapeAttr(classId)}" class="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-[10px] font-bold cursor-pointer transition" title="Add all non-prohibited Level 0 Cantrips to Spellbook (PHB p.57)">⚡ All L0 Cantrips</button>
              <button type="button" data-action="spells:open-spellbook-picker" data-class-id="${UI.escapeAttr(classId)}" class="px-2.5 py-1 rounded bg-sky-800 hover:bg-sky-700 text-white border border-sky-600/70 text-[10px] font-bold cursor-pointer transition">+ Scribe Spell</button>
            </div>
          </div>
          ${bodyHtml}
        </div>
      `;
    }

    function openSpellbookPicker(classId) {
      _spellbookTargetClassId = classId || getActiveSpellbookClassId();
      if (typeof openSpellManeuverPickerModal === 'function') {
        openSpellManeuverPickerModal('Spell', null, 'spellbook');
      }
    }

    async function addCoreCantripsToSpellbook(classId) {
      if (!character || typeof CharStore === 'undefined' || typeof CharStore.dispatch !== 'function') return;
      const cid = classId || getActiveSpellbookClassId();
      if (window.SrdCompendium && typeof window.SrdCompendium.ensureTypesLoaded === 'function') {
        try { await window.SrdCompendium.ensureTypesLoaded(['Spell']); } catch (_) {}
      }
      const allSpells = (window.SrdCompendium && typeof window.SrdCompendium.getByType === 'function')
        ? window.SrdCompendium.getByType('Spell')
        : [];
      const cantrips = allSpells.filter(it => {
        if (!it || !it.name) return false;
        const resolvedLvl = typeof resolveSpellLevelForPool === 'function' ? resolveSpellLevelForPool(it, 'prepared', 'auto') : null;
        return resolvedLvl !== null && Number(resolvedLvl) === 0;
      }).map(sp => ({
        id: sp.id,
        name: sp.name,
        level: 0,
        school: sp.school || 'Universal',
        action: sp.castingTime || sp.action || 'Standard Action',
        range: sp.range || '',
        duration: sp.duration || '',
        save: sp.save || sp.savingThrow || '',
        sr: sp.sr || sp.spellResistance || '',
        benefit: sp.shortDescription || sp.desc || sp.description || ''
      }));
      if (cantrips.length === 0) {
        if (typeof showDiceTopToast === 'function') {
          showDiceTopToast({ icon: '⚠️', title: 'Spell Compendium Unavailable', breakdown: 'Could not load Level 0 Wizard Cantrips.', total: '0' });
        }
        return;
      }
      CharStore.dispatch({
        type: 'spells/addToSpellbookBatch',
        payload: { classId: cid, source: 'levelUp', spellEntries: cantrips },
        meta: { label: 'Add All Level 0 Cantrips to Spellbook' }
      });
      const out = CharStore.getLastOutcome();
      const added = Number(out?.addedCount) || 0;
      renderAll({ skipRecompute: true });
      if (typeof showDiceTopToast === 'function') {
        showDiceTopToast({
          icon: '📖',
          title: added > 0 ? `Added ${added} Cantrips to Spellbook` : 'Cantrips Up to Date',
          breakdown: added > 0 ? 'All non-prohibited Level 0 Cantrips recorded (PHB p. 57).' : 'All eligible Level 0 Cantrips are already in your Spellbook.',
          total: `+${added}`
        });
      }
    }

    function prepareSpellFromSpellbook(entryId, metamagic = []) {
      if (!character || typeof CharStore === 'undefined' || typeof CharStore.dispatch !== 'function') return;
      const sb = (character?.spellcasting?.spellbook || []).find(e => e && e.entryId === entryId);
      if (!sb) return;
      CharStore.dispatch({
        type: 'spells/prepareSpell',
        payload: {
          discipline: 'prepared',
          classId: sb.classId || getActiveSpellbookClassId(),
          spellbookEntryId: sb.entryId,
          spellEntry: sb,
          metamagic: Array.isArray(metamagic) ? metamagic : []
        },
        meta: { label: `Prepare ${sb.name}` }
      });
      const out = CharStore.getLastOutcome();
      if (!out || out.status !== 'spell_prepared') {
        if (typeof showDiceTopToast === 'function') {
          showDiceTopToast({ icon: '⚠️', title: 'Cannot Prepare Spell', breakdown: out?.reason || out?.status || 'Preparation blocked.', total: 'Blocked' });
        }
        return;
      }
      renderAll({ skipRecompute: true });
      if (typeof showDiceTopToast === 'function') {
        showDiceTopToast({
          icon: '✨',
          title: `Prepared ${sb.name}`,
          breakdown: `Prepared in Level ${out.effectiveSlotLevel} slot${(out.metamagic || []).length ? ' with Metamagic' : ''}.`,
          total: `L${out.effectiveSlotLevel}`
        });
      }
    }

    function openPrepareFromSpellbookMetamagicModal(entryId) {
      const sb = (character?.spellcasting?.spellbook || []).find(e => e && e.entryId === entryId);
      if (!sb) return;
      openPreparedMetamagicModal('prepared', -1, '', { mode: 'prepare', spellbookEntry: sb });
    }

    function setPreparedFilterLevel(lvl) {
      window._prepSpellCurrentFilterLevel = (lvl !== 'all' && String(window._prepSpellCurrentFilterLevel) === String(lvl)) ? 'all' : lvl;
      const classesStatus = checkCharacterMagicClasses();
      renderPreparedDisciplineView(classesStatus.hasPrepared);
    }

    function openPreparedSpellPickerForLevel(lvl) {
      window._spellPickerTargetPool = 'prepared';
      openSpellManeuverPickerModal('Spell', lvl);
    }

    function deletePreparedSpell(idx) {
      if (!character?.spellcasting?.preparedSpells?.[idx]) return;
      const s = character.spellcasting.preparedSpells[idx];
      if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
        CharStore.dispatch({
          type: 'spells/removeSpell',
          payload: { discipline: 'prepared', index: idx },
          meta: { label: `Unprepare Spell (${s.name})` }
        });
        renderAll({ skipRecompute: true });
      } else {
        character.spellcasting.preparedSpells.splice(idx, 1);
        saveStateToStorage(true);
        renderAll();
      }
      showDiceTopToast({
        icon: '🗑️',
        title: 'Spell Unprepared',
        breakdown: `"${s.name}" removed. Prepared slot is now empty.`,
        total: 'Slot Empty'
      });
    }

    function getSpellCasterLevelBonusInfo(s) {
      if (!s || typeof RuleEngine === 'undefined' || typeof RuleEngine.getSpellCasterLevelBonus !== 'function') {
        return { bonus: 0, sources: [] };
      }
      return RuleEngine.getSpellCasterLevelBonus(s, character);
    }

    function getSpellEffectiveCl(s, baseCl = 6) {
      const rawCl = Math.max(1, Number(baseCl || s?.casterLevel || character?.level) || 6);
      if (!s || typeof RuleEngine === 'undefined' || typeof RuleEngine.getSpellEffectiveCasterLevel !== 'function') {
        return rawCl;
      }
      return RuleEngine.getSpellEffectiveCasterLevel(s, character, rawCl);
    }
    window.getSpellEffectiveCl = getSpellEffectiveCl;

    function resolveSpellEffectiveFormula(s, cl = 6) {
      if (!s) return null;
      const effCl = Math.max(1, Number(cl || s.casterLevel || character?.level) || 6);
      if (typeof RuleEngine !== 'undefined' && typeof RuleEngine.resolveSpellDynamicScaling === 'function') {
        const scaling = RuleEngine.resolveSpellDynamicScaling(s, effCl);
        if (scaling && scaling.diceFormula) {
          return String(scaling.diceFormula).trim();
        }
      }
      const rollBlk = (s.effects || []).find(e => e && e.type === 'roll' && (!e.kind || e.kind === 'Damage'));
      const v3Dice = rollBlk?.dice || (rollBlk?.count && rollBlk?.die ? `${rollBlk.count}${rollBlk.die}` : null);
      const direct = v3Dice || s.damageDice || s.dice || findDiceExpression(s.benefit || s.notes || s.description);
      if (direct) {
        const rawStr = String(direct).trim();
        if ((rawStr.includes('@') || /\b(min|max|floor|ceil)\s*\(/i.test(rawStr)) && typeof RuleEngine !== 'undefined' && typeof RuleEngine.evaluateFormula === 'function') {
          const evaluated = RuleEngine.evaluateFormula(rawStr, { cl: effCl, level: Number(character?.level) || effCl, critMult: 1 });
          if (evaluated && String(evaluated) !== '0') return String(evaluated).trim();
        }
        return rawStr;
      }
      const n = (s.name || '').toLowerCase().trim();
      if (n === 'heal' || n === 'mass heal') {
        const cap = n === 'mass heal' ? 250 : 150;
        return String(Math.min(cap, 10 * effCl));
      }
      if (n === 'cure minor wounds' || n === 'inflict minor wounds' || n === 'virtue') {
        return '1';
      }
      return null;
    }

    // Apply a Canonical V2 Spell Buff to `character.buffs` (Self, Chosen Energy, or Target Weapon) and recalculate character stats
    function applySpellBuffToCharacter(spellItem, cl = 1, options = {}) {
      if (!character || !spellItem) return null;
      const effCl = Math.max(1, Number(cl || spellItem.casterLevel || character.level) || 1);
      const chosenEnergy = options.chosenEnergy
        ? String(options.chosenEnergy).trim()
        : (spellItem.chosenOption || spellItem.choice || spellItem.chosenEnergy || null);
      const spellWithChoice = chosenEnergy ? { ...spellItem, chosenEnergy, choice: chosenEnergy, chosenOption: chosenEnergy } : spellItem;
      const buffSpec = (typeof RuleEngine !== 'undefined' && RuleEngine.resolveSpellBuffSpec)
        ? RuleEngine.resolveSpellBuffSpec(spellWithChoice, character, effCl)
        : null;
      if (!buffSpec || !buffSpec.isBuffSpell) return null;

      if (!Array.isArray(character.buffs)) character.buffs = [];

      const targetWeaponName = options.targetWeapon ? String(options.targetWeapon).trim() : null;
      const allBuffable = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getBuffableWeapons === 'function')
        ? RuleEngine.getBuffableWeapons(character)
        : (character.weapons || []);
      const wepObj = targetWeaponName ? allBuffable.find(w => w && w.name === targetWeaponName) : null;
      const buffObj = RuleEngine.buildBuffObject(buffSpec, {
        cl: effCl,
        spellItem,
        chosenEnergy,
        targetWeapon: targetWeaponName,
        weaponObj: wepObj
      });
      if (!buffObj) return null;

      const existingIdx = character.buffs.findIndex(b => {
        if (!b || !b.name) return false;
        const sameName = b.name.toLowerCase().trim() === buffObj.name.toLowerCase().trim();
        const sameWep = (b.targetWeapon || '') === (buffObj.targetWeapon || '');
        const sameEnergy = (b.chosenEnergy || '') === (buffObj.chosenEnergy || '');
        return sameName && sameWep && sameEnergy;
      });

      const prevBuff = existingIdx !== -1 ? character.buffs[existingIdx] : null;
      const prevDelta = (prevBuff && prevBuff.active)
        ? (Number.isFinite(Number(prevBuff._tempHpDelta)) ? Math.max(0, Number(prevBuff._tempHpDelta)) : (Number(prevBuff.grantedTempHp) || 0))
        : 0;

      // Apply flat or dice-rolled Temp HP (D&D 3.5e RAW: Temp HP does not stack, take max)
      let grantedTempHp = 0;
      if (!options.skipTempHp && character.hp) {
        if (buffSpec.evaluatedTempHp > 0) {
          grantedTempHp = buffSpec.evaluatedTempHp;
        } else if (buffSpec.tempHpFormula && typeof RuleEngine !== 'undefined' && RuleEngine.rollOrEvaluateTempHp) {
          const rolled = RuleEngine.rollOrEvaluateTempHp(buffSpec.tempHpFormula, { cl: effCl, level: Number(character.level) || 1, bab: Number(character.bab) || 0 });
          grantedTempHp = rolled.total || 0;
          if (grantedTempHp > 0) {
            buffObj.summary = String(buffObj.summary || '').replace(/\+\d*d\d+(?:\+\d+)?\s*Temp HP/i, `+${grantedTempHp} Temp HP (${rolled.rollDesc.split(' ➔ ')[0]})`);
            if (!buffObj.summary.includes('Temp HP')) {
              buffObj.summary = buffObj.summary ? `${buffObj.summary}, +${grantedTempHp} Temp HP` : `+${grantedTempHp} Temp HP`;
            }
          }
        }
        if (grantedTempHp > 0) {
          const curTempWithoutPrev = Math.max(0, (Number(character.hp.temp) || 0) - prevDelta);
          const nextTemp = Math.max(curTempWithoutPrev, grantedTempHp);
          buffObj.grantedTempHp = grantedTempHp;
          buffObj._tempHpDelta = Math.max(0, nextTemp - curTempWithoutPrev);
          buffObj._tempHpSynced = true;
          buffObj.ruleFlags = { ...(buffObj.ruleFlags || {}), tempHp: grantedTempHp };
          character.hp.temp = nextTemp;
          character.hp._lastPlayerChangeTs = Math.max(Date.now(), (Number(character.hp?._lastDmUpdateTs) || 0) + 100);
        }
      }

      if (prevBuff && prevBuff.pinnedToCombat) {
        buffObj.pinnedToCombat = true;
      }

      if (existingIdx !== -1) {
        character.buffs[existingIdx] = buffObj;
      } else {
        character.buffs.push(buffObj);
      }

      syncSpellsStore();
      renderAll();

      if (!options.silentToast) {
        const clBonusInfo = getSpellCasterLevelBonusInfo(spellWithChoice);
        const clLabel = (clBonusInfo.bonus !== 0 && clBonusInfo.sources.length > 0)
          ? `CL ${effCl} (${clBonusInfo.sources.join(', ')})`
          : `CL ${effCl}`;
        showDiceTopToast({
          icon: '🛡️',
          title: `${buffObj.name} ➔ ${targetWeaponName || 'Self'}`,
          breakdown: `${buffObj.summary} • ${clLabel} • Duration: ${buffSpec.durationText}`,
          total: grantedTempHp > 0 ? `+${grantedTempHp} Temp HP` : 'Buff Active'
        });
      }
      return buffObj;
    }
    window.applySpellBuffToCharacter = applySpellBuffToCharacter;

    function getEligibleBuffWeapons(buffSpec, weaponsList) {
      const filter = buffSpec?.sizeModifier?.targetFilter || null;
      if (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getBuffableWeapons === 'function' && character && (!weaponsList || weaponsList === character.weapons)) {
        return RuleEngine.getBuffableWeapons(character, filter);
      }
      const list = Array.isArray(weaponsList) ? weaponsList : [];
      return list.filter(w => {
        if (!w || !w.name || w.name === '-') return false;
        if (filter?.meleeOnly) {
          const isRanged = w.isRanged || w.grip === 'Ranged' || (Array.isArray(w.tags) && w.tags.some(t => String(t).toLowerCase() === 'ranged'));
          if (isRanged) return false;
        }
        if (Array.isArray(filter?.allowedDmgTypes) && filter.allowedDmgTypes.length > 0) {
          const pType = w.weapon?.damageType || w.weapon?.dmgType || w.dmgType || '';
          const dt = String(pType).toLowerCase();
          const tags = (w.tags || []).map(t => String(t).toLowerCase());
          const matchesType = filter.allowedDmgTypes.some(type => {
            const tLower = type.toLowerCase();
            return dt.includes(tLower) || tags.includes(tLower);
          });
          if (!matchesType) return false;
        }
        return true;
      });
    }

    function resolveSpecialSpellMeta(sp) {
      if (!sp) return null;
      const resolvedDb = (!sp.id && typeof RuleEngine !== 'undefined' && typeof RuleEngine.getMasterDbEntry === 'function')
        ? (RuleEngine.getMasterDbEntry({ name: sp.name }, 'Spell') || RuleEngine.getMasterDbEntry({ name: sp.name }, 'Power'))
        : null;
      const spId = String(sp.id || (resolvedDb && resolvedDb.id) || '').toLowerCase().trim();
      const matrixTierById = {
        'spl-lesser-spell-matrix': 'lesser',
        'spl-spell-matrix': 'standard',
        'spl-greater-spell-matrix': 'greater'
      };
      if (matrixTierById[spId]) return { kind: 'matrix', tier: matrixTierById[spId], spellId: spId };
      if (spId === 'spl-contingency' || spId === 'pwr-contingency-psionic') {
        return { kind: 'contingency', ctgKind: spId === 'pwr-contingency-psionic' ? 'psionic' : 'contingency', spellId: spId };
      }
      return null;
    }

    function buildSpellPresetChipHtml(sp) {
      const meta = resolveSpecialSpellMeta(sp);
      if (!meta) return '';
      const preset = character?.spellcasting?.spellPresets?.[meta.spellId];
      if (!preset || typeof preset !== 'object') return '';
      let summary = '';
      if (meta.kind === 'contingency' && (preset.triggerText || preset.spellName)) {
        const trig = String(preset.triggerText || '').trim();
        const comp = String(preset.spellName || '').trim();
        summary = `🔮 ${trig ? trig + ' → ' : ''}${comp || 'Contingency'}`;
      } else if (meta.kind === 'matrix' && Array.isArray(preset.storedSpells) && preset.storedSpells.length > 0) {
        summary = `🔷 ${preset.storedSpells.join(' + ')}`;
      }
      if (!summary) return '';
      return `<button type="button" data-action="spells:configure-preset" data-spell-id="${UI.escapeAttr(meta.spellId)}" data-kind="${UI.escapeAttr(meta.kind)}" data-tier="${UI.escapeAttr(meta.tier || '')}" data-ctg-kind="${UI.escapeAttr(meta.ctgKind || '')}" class="text-[10px] px-1.5 py-0.5 rounded bg-indigo-950/80 hover:bg-indigo-800/80 text-indigo-200 border border-indigo-700/70 font-semibold truncate transition cursor-pointer" style="max-width:220px" title="Click to edit saved preset">${UI.escapeHtml(summary)}</button>`;
    }

    function notifyIfActionOverused(castOut, sourceLabel = '') {
      const ao = castOut && castOut.actionOutcome;
      if (ao && ao.alreadySpent && typeof showDiceTopToast === 'function') {
        const roundNum = ao.round || Number(character?.encounterRound || character?.tactical?.round) || 1;
        showDiceTopToast({
          icon: '⚠️',
          title: 'Extra Action Used',
          breakdown: `${ao.spentLabel || 'Action'} was already spent in Round ${roundNum}${sourceLabel ? ' • ' + sourceLabel : ''}.`,
          total: 'Extra Action'
        }, { stack: true, toastId: 'action-economy-overuse-toast' });
      }
    }

    function buildBuffCancelAction(safeName, onCancel) {
      return {
        label: '✕ Cancel',
        className: 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-rose-950/90 hover:bg-rose-900 text-rose-200 border border-rose-700/70 transition cursor-pointer',
        onClick: () => {
          let refunded = false;
          if (typeof onCancel === 'function') {
            refunded = onCancel() !== false;
          }
          if (refunded) {
            showDiceTopToast({
              icon: '↩️',
              title: `${safeName} — Cancelled`,
              breakdown: 'Spell cast cancelled and slot refunded.',
              total: 'Refunded'
            });
          }
        }
      };
    }

    function openBuffTargetToaster(spellItem, buffSpec, effCl, opts = {}) {
      const slotLabel = opts.slotLabel || 'Spell Slot Expended';
      const icon = opts.icon || '✨';
      const chosenEnergy = opts.chosenEnergy || null;
      const partyTargets = (typeof getCampaignPartyTargets === 'function') ? getCampaignPartyTargets() : [];
      const capHint = buffSpec.maxTargetsPerCl ? ` • Max ${buffSpec.maxTargetsPerCl} targets` : '';
      const displayName = chosenEnergy ? `${buffSpec.name} (${chosenEnergy})` : buffSpec.name;
      const safeName = (typeof UI !== 'undefined' && UI.escapeHtml) ? UI.escapeHtml(displayName) : displayName;
      const safeSummary = (typeof UI !== 'undefined' && UI.escapeHtml) ? UI.escapeHtml(buffSpec.summaryText) : buffSpec.summaryText;
      const safeDur = (typeof UI !== 'undefined' && UI.escapeHtml) ? UI.escapeHtml(buffSpec.durationText) : buffSpec.durationText;
      const safeSlot = (typeof UI !== 'undefined' && UI.escapeHtml) ? UI.escapeHtml(slotLabel) : slotLabel;

      const sendToTargets = (ids, includeSelf, labelDesc) => {
        let offerId = null;
        if (ids.length > 0 && typeof sendCampaignBuffOffer === 'function') {
          const sent = sendCampaignBuffOffer(spellItem, ids, { cl: effCl, chosenEnergy });
          if (sent && sent.offer) offerId = sent.offer.offerId;
        }
        if (includeSelf) {
          const applied = applySpellBuffToCharacter(spellItem, effCl, { chosenEnergy, slotLabel, icon, silentToast: ids.length > 0 });
          if (applied && offerId) applied._outgoingOfferId = offerId;
        }
        if (ids.length > 0) {
          showDiceTopToast({
            icon: '📡',
            title: `${safeName} ➔ ${labelDesc}`,
            breakdown: `Sent live V3 buff (${safeSummary} • CL ${effCl} • ${safeDur}) • ${safeSlot}`,
            total: `📡 ${ids.length + (includeSelf ? 1 : 0)}`
          });
        }
      };

      const actions = [];
      if (buffSpec.targetMode === 'party') {
        if (partyTargets.length > 0) {
          const pcTargets = partyTargets.filter(p => !p.isNpc);
          const groupPool = pcTargets.length > 0 ? pcTargets : partyTargets;
          const cap = Number(buffSpec.maxTargetsPerCl) || 0;
          const allIdsSelf = cap > 0 ? groupPool.slice(0, Math.max(0, cap - 1)).map(p => p.charId) : groupPool.map(p => p.charId);
          const allIdsOnly = cap > 0 ? groupPool.slice(0, cap).map(p => p.charId) : groupPool.map(p => p.charId);
          actions.push({
            label: `🛡️ Self & All Allies (${allIdsSelf.length + 1})`,
            className: 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-700 hover:bg-emerald-600 text-white border border-emerald-400 transition shadow cursor-pointer',
            onClick: () => sendToTargets(allIdsSelf, true, `Self & ${allIdsSelf.length} Allies`)
          });
          actions.push({
            label: `📡 All Allies Only (${allIdsOnly.length})`,
            className: 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-indigo-700 hover:bg-indigo-600 text-white border border-indigo-400 transition shadow cursor-pointer',
            onClick: () => sendToTargets(allIdsOnly, false, `${allIdsOnly.length} Allies`)
          });
          partyTargets.slice(0, 6).forEach(p => {
            const pSafe = (typeof UI !== 'undefined' && UI.escapeHtml) ? UI.escapeHtml(p.name) : p.name;
            actions.push({
              label: `${p.online ? '🟢' : '📡'} ${pSafe}`,
              className: 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-slate-800 hover:bg-indigo-700 text-indigo-200 border border-indigo-500/60 transition cursor-pointer',
              onClick: () => sendToTargets([p.charId], false, pSafe)
            });
          });
        }
        actions.push({
          label: `🛡️ Self Only`,
          className: 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-900 hover:bg-emerald-800 text-emerald-100 border border-emerald-500/70 transition cursor-pointer',
          onClick: () => applySpellBuffToCharacter(spellItem, effCl, { chosenEnergy, slotLabel, icon })
        });
      } else {
        actions.push({
          label: `🛡️ Self (${safeSummary})`,
          className: 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-700 hover:bg-emerald-600 text-white border border-emerald-400 transition shadow cursor-pointer',
          onClick: () => applySpellBuffToCharacter(spellItem, effCl, { chosenEnergy, slotLabel, icon })
        });
        partyTargets.slice(0, 6).forEach(p => {
          const pSafe = (typeof UI !== 'undefined' && UI.escapeHtml) ? UI.escapeHtml(p.name) : p.name;
          actions.push({
            label: `${p.online ? '🟢' : '📡'} ${pSafe}`,
            className: 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-indigo-700 hover:bg-indigo-600 text-white border border-indigo-400 transition shadow cursor-pointer',
            onClick: () => sendToTargets([p.charId], false, pSafe)
          });
        });
      }

      actions.push({
        label: buffSpec.targetMode === 'party' ? '🤝 Other Allies (Slot Only)' : '🤝 Other Ally (Slot Only)',
        className: 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600 transition cursor-pointer',
        onClick: () => {
          showDiceTopToast({
            icon: '🤝',
            title: `${safeName} ➔ Ally`,
            breakdown: `Cast on Ally (${safeSummary} • ${safeDur}) • ${safeSlot}`,
            total: '-1 Slot'
          });
        }
      });

      actions.push(buildBuffCancelAction(safeName, opts.onCancel));

      showDiceTopToast({
        icon,
        title: `${safeName} — Select Target`,
        breakdown: `${safeSummary} • CL ${effCl} (${safeDur})${capHint} • ${safeSlot}`,
        total: 'Target?',
        actions
      });
    }

    // Handle casting of any Buff Spell (Personal auto-apply, Energy Type Picker, Single/Party Self vs Ally prompt, or Weapon Target prompt)
    function handleBuffSpellCast(spellItem, cl = 1, slotLabel = 'Spell Slot Expended', icon = '✨', opts = {}) {
      if (!character || !spellItem || typeof RuleEngine === 'undefined' || !RuleEngine.resolveSpellBuffSpec) {
        return false;
      }
      const effCl = Math.max(1, Number(cl || spellItem.casterLevel || character.level) || 1);
      const cancelFn = (opts && typeof opts.onCancel === 'function')
        ? opts.onCancel
        : ((opts && typeof opts.undoToCount === 'number' && typeof CharStore !== 'undefined' && typeof CharStore.getHistoryCounts === 'function' && typeof CharStore.undo === 'function')
          ? () => {
              const cur = CharStore.getHistoryCounts().undo;
              const steps = cur - opts.undoToCount;
              if (steps <= 0 || steps > 4) return false;
              for (let i = 0; i < steps; i++) {
                const isLast = i === steps - 1;
                CharStore.undo({ silent: true, skipRecompute: !isLast });
              }
              if (typeof updateActionEconomyUI === 'function') updateActionEconomyUI();
              if (typeof saveStateToStorage === 'function') saveStateToStorage(true);
              requestAnimationFrame(() => {
                if (typeof renderAll === 'function') renderAll({ skipRecompute: true });
              });
              return true;
            }
          : null);

      // Special Mechanic Spells: Spell Matrix (Lesser / Standard / Greater) & Contingency (immutable ID lookup)
      const specialMeta = resolveSpecialSpellMeta(spellItem);
      if (specialMeta && specialMeta.kind === 'matrix') {
        document.dispatchEvent(new CustomEvent('e6:open-modal', {
          detail: { kind: 'matrix', preset: { spellId: specialMeta.spellId, tier: specialMeta.tier, casterLevel: effCl, slotAlreadySpent: true, onCancel: cancelFn } }
        }));
        return true;
      }
      if (specialMeta && specialMeta.kind === 'contingency') {
        document.dispatchEvent(new CustomEvent('e6:open-modal', {
          detail: { kind: 'contingency', preset: { spellId: specialMeta.spellId, kind: specialMeta.ctgKind, casterLevel: effCl, onCancel: cancelFn } }
        }));
        return true;
      }

      const buffSpec = RuleEngine.resolveSpellBuffSpec(spellItem, character, effCl);
      if (!buffSpec || !buffSpec.isBuffSpell) return false;

      // If the spell rolls dice for Temp HP (e.g. Aid 1d8+CL, False Life 1d10+CL), let the dice roller run first;
      // applySpellTempHpToSelf will automatically apply the V2 buff modifiers when the player clicks Self!
      const dmgExpr = resolveSpellEffectiveFormula(spellItem, effCl);
      if (dmgExpr && /\d+d\d+/i.test(dmgExpr)) {
        return false;
      }

      const safeSpecName = (typeof UI !== 'undefined' && UI.escapeHtml) ? UI.escapeHtml(buffSpec.name) : buffSpec.name;

      const partyTargets = (typeof getCampaignPartyTargets === 'function') ? getCampaignPartyTargets() : [];

      // 0. Energy Choice Spells (Resist Energy, Protection from Energy, Energy Immunity, Mass versions)
      if (buffSpec.ruleFlags && buffSpec.ruleFlags.energyChoice) {
        const ENERGY_TYPES = [
          { type: 'Fire', icon: '🔥', cls: 'bg-orange-700 hover:bg-orange-600 text-white border-orange-400' },
          { type: 'Cold', icon: '❄️', cls: 'bg-sky-700 hover:bg-sky-600 text-white border-sky-400' },
          { type: 'Acid', icon: '🧪', cls: 'bg-emerald-700 hover:bg-emerald-600 text-white border-emerald-400' },
          { type: 'Electricity', icon: '⚡', cls: 'bg-amber-600 hover:bg-amber-500 text-white border-amber-300' },
          { type: 'Sonic', icon: '🔊', cls: 'bg-purple-700 hover:bg-purple-600 text-white border-purple-400' }
        ];
        let valSuffix = '';
        if (buffSpec.evaluatedEnergyRes > 0) valSuffix = ` ${buffSpec.evaluatedEnergyRes}`;
        else if (buffSpec.evaluatedProtectionPool > 0) valSuffix = ` (${buffSpec.evaluatedProtectionPool} HP)`;
        else if (buffSpec.ruleFlags.energyImmunity) valSuffix = ' (Immune)';

        const actions = ENERGY_TYPES.map(e => ({
          label: `${e.icon} ${e.type}${valSuffix}`,
          className: `px-2.5 py-1 rounded-lg text-[11px] font-bold border transition shadow cursor-pointer ${e.cls}`,
          onClick: () => {
            if (buffSpec.targetMode !== 'self' && partyTargets.length > 0) {
              openBuffTargetToaster(spellItem, buffSpec, effCl, { chosenEnergy: e.type, slotLabel, icon: e.icon, onCancel: cancelFn });
            } else {
              applySpellBuffToCharacter(spellItem, effCl, { chosenEnergy: e.type, slotLabel, icon: e.icon });
            }
          }
        }));

        if (buffSpec.targetMode !== 'self' && partyTargets.length === 0) {
          actions.push({
            label: '🤝 Ally Only (Slot Only)',
            className: 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600 transition cursor-pointer',
            onClick: () => {
              showDiceTopToast({
                icon: '🤝',
                title: `${safeSpecName} ➔ Ally`,
                breakdown: `Cast on Ally (${buffSpec.summaryText} • ${buffSpec.durationText}) • ${slotLabel}`,
                total: '-1 Slot'
              });
            }
          });
        }

        actions.push(buildBuffCancelAction(safeSpecName, cancelFn));

        showDiceTopToast({
          icon: '🛡️',
          title: `${safeSpecName} — Select Energy Type`,
          breakdown: `Choose energy type for Self${buffSpec.targetMode === 'party' ? ' & Party' : ''} • CL ${effCl} (${buffSpec.durationText}) • ${slotLabel}`,
          total: 'Energy?',
          actions
        });
        return true;
      }

      // 1. Weapon-Targeted Buff Spells (Greater Mighty Wallop, Mighty Wallop, Magic Weapon, Greater Magic Weapon, Keen Edge)
      if (buffSpec.targetMode === 'weapon') {
        const eligibleWeapons = getEligibleBuffWeapons(buffSpec, character.weapons || []);

        const actions = eligibleWeapons.map(wep => {
          let btnLabel = `⚔️ ${wep.name}`;
          if (buffSpec.sizeModifier?.targetType === 'weapon' && RuleEngine.stepDamageDice) {
            const oldDice = wep.weapon?.damageDice || wep.dice || '1d8';
            const steps = buffSpec.sizeModifier.scaling?.type === 'per_caster_level'
              ? Math.min(buffSpec.sizeModifier.scaling.maxSteps || 5, Math.floor(effCl / (buffSpec.sizeModifier.scaling.clDivisor || 4)))
              : (buffSpec.sizeModifier.scaling?.steps || 1);
            const newDice = RuleEngine.stepDamageDice(oldDice, steps);
            btnLabel = `⚔️ ${wep.name} (${oldDice} ➔ ${newDice})`;
          }
          return {
            label: btnLabel,
            className: 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-amber-700 hover:bg-amber-600 text-white border border-amber-400 transition shadow cursor-pointer',
            onClick: () => applySpellBuffToCharacter(spellItem, effCl, { targetWeapon: wep.name })
          };
        });

        partyTargets.slice(0, 6).forEach(p => {
          const pSafe = (typeof UI !== 'undefined' && UI.escapeHtml) ? UI.escapeHtml(p.name) : p.name;
          const bNameSafe = (typeof UI !== 'undefined' && UI.escapeHtml) ? UI.escapeHtml(buffSpec.name) : buffSpec.name;
          const bSumSafe = (typeof UI !== 'undefined' && UI.escapeHtml) ? UI.escapeHtml(buffSpec.summaryText) : buffSpec.summaryText;
          const slotSafe = (typeof UI !== 'undefined' && UI.escapeHtml) ? UI.escapeHtml(slotLabel) : slotLabel;
          actions.push({
            label: `📡 ${pSafe}'s Weapon`,
            className: 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-indigo-700 hover:bg-indigo-600 text-white border border-indigo-400 transition shadow cursor-pointer',
            onClick: () => {
              if (typeof sendCampaignBuffOffer === 'function') {
                sendCampaignBuffOffer(spellItem, [p.charId], { cl: effCl });
              }
              showDiceTopToast({
                icon: '📡',
                title: `${bNameSafe} ➔ ${pSafe}'s Weapon`,
                breakdown: `Sent live weapon buff (${bSumSafe} • CL ${effCl}) — ${pSafe} picks their weapon on Accept • ${slotSafe}`,
                total: '📡 Sent'
              });
            }
          });
        });

        actions.push({
          label: '🤝 Ally Weapon (Slot Only)',
          className: 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600 transition cursor-pointer',
          onClick: () => {
            showDiceTopToast({
              icon: '🤝',
              title: `${safeSpecName} (Ally's Weapon)`,
              breakdown: `Cast on ally's weapon (${buffSpec.summaryText}) • ${slotLabel}`,
              total: '-1 Slot'
            });
          }
        });

        actions.push(buildBuffCancelAction(safeSpecName, cancelFn));

        showDiceTopToast({
          icon: '⚔️',
          title: `${safeSpecName} — Select Weapon`,
          breakdown: eligibleWeapons.length > 0
            ? `${buffSpec.summaryText} • CL ${effCl} (${buffSpec.durationText}) • ${slotLabel}`
            : `No eligible personal weapon (${buffSpec.summaryText}) • Select Ally Weapon if casting on party member`,
          total: 'Target?',
          actions
        });
        return true;
      }

      // 2. Personal Range Buffs (Primal Senses, Primal Instinct, Divine Favor, Divine Power, Righteous Might, Shield, etc.)
      if (buffSpec.targetMode === 'self') {
        applySpellBuffToCharacter(spellItem, effCl, { slotLabel, icon });
        return true;
      }

      // 3. Touch / Single-Target or Party Buffs (Bull's Strength, Shield of Faith, Barkskin, Bless, Prayer, Haste, Mass Buffs, etc.)
      openBuffTargetToaster(spellItem, buffSpec, effCl, { slotLabel, icon, onCancel: cancelFn });
      return true;
    }
    window.handleBuffSpellCast = handleBuffSpellCast;

    function getDivineSpontaneousProfile(char = character) {
      const base = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.resolveDivineSpontaneousProfile === 'function')
        ? RuleEngine.resolveDivineSpontaneousProfile(char)
        : null;
      const energyPolicy = (typeof resolveClericEnergyPolicy === 'function') ? resolveClericEnergyPolicy(char) : null;
      if (base) {
        const forcedMode = energyPolicy && energyPolicy.forcedMode ? energyPolicy.forcedMode : null;
        if (forcedMode) {
          const energyChannel = forcedMode === 'inflict' ? 'negative' : 'positive';
          const clericConvType = base.hasDomainAcf ? 'domain' : forcedMode;
          const druidConvType = base.hasRejuvAcf ? 'rejuvenation' : 'sna';
          const allowedTypes = [];
          if (base.hasCleric) allowedTypes.push(clericConvType);
          if (base.hasDruid) allowedTypes.push(druidConvType);
          const conversionType = (base.conversionType === 'sna' || base.conversionType === 'rejuvenation')
            ? druidConvType
            : (base.hasCleric ? clericConvType : base.conversionType);
          return {
            ...base,
            energyChannel,
            isRebuke: energyChannel === 'negative',
            clericMode: forcedMode,
            clericConvType,
            druidConvType,
            allowedTypes,
            conversionType
          };
        }
        return base;
      }
      const mode = (energyPolicy && energyPolicy.forcedMode) || (char?.spellcasting?.clericSpontaneousMode === 'inflict' ? 'inflict' : 'cure');
      return {
        hasKnownClasses: false,
        hasCleric: false,
        hasDruid: false,
        energyChannel: mode === 'inflict' ? 'negative' : 'positive',
        isRebuke: mode === 'inflict',
        clericMode: mode,
        acf: 'default',
        hasDomainAcf: false,
        hasRejuvAcf: false,
        spontaneousDomain: null,
        canConvert: false,
        conversionType: null,
        allowedTypes: [],
        minLevel: 0,
        maxLevel: 9,
        allowDomainSlot: false
      };
    }

    function getDivineSpontaneousTargetInfo(lvl, cl = 6, conversionType = 'cure', opts = {}) {
      const type = String(conversionType || '').toLowerCase().trim();
      if (!type) return null;
      const baseCl = Math.max(1, Number(cl) || 6);
      const effCl = type === 'cure'
        ? getSpellEffectiveCl({ name: 'Cure Light Wounds', school: 'Conjuration', subschool: 'healing' }, baseCl)
        : baseCl;
      const resolvedOpts = { ...(opts || {}) };
      if (type === 'domain' && (!resolvedOpts.domainName || !Array.isArray(resolvedOpts.domainSpells))) {
        const profile = getDivineSpontaneousProfile(character);
        const chosenDoms = (typeof getCharacterClericDomains === 'function') ? getCharacterClericDomains(character) : [];
        const domName = resolvedOpts.domainName || profile.spontaneousDomain || chosenDoms[0] || '';
        const catalog = (typeof getClericDomainsCatalog === 'function') ? getClericDomainsCatalog() : {};
        const domObj = domName ? catalog[domName] : null;
        if (domName) resolvedOpts.domainName = domName;
        if (domObj && Array.isArray(domObj.spells)) resolvedOpts.domainSpells = domObj.spells;
      }
      const rs = (typeof RuleEngine !== 'undefined' && RuleEngine.rulesets && RuleEngine.rulesets.dnd35) || null;
      if (rs && typeof rs.resolveDivineSpontaneousTarget === 'function') {
        return rs.resolveDivineSpontaneousTarget(type, lvl, effCl, resolvedOpts);
      }
      return null;
    }

    function getClericSpontaneousSpellInfo(lvl, cl = 6, mode = 'cure', opts = {}) {
      const low = String(mode || 'cure').toLowerCase().trim();
      const normalized = ['inflict', 'sna', 'domain', 'rejuvenation'].includes(low) ? low : 'cure';
      return getDivineSpontaneousTargetInfo(lvl, cl, normalized, opts);
    }

    function openDivineSpontaneousConfigModal() {
      const existing = document.getElementById('divineSpontaneousConfigModal');
      if (existing) existing.remove();
      const profile = getDivineSpontaneousProfile(character);
      const energyPolicy = resolveClericEnergyPolicy(character);
      const chosenDomains = (typeof getCharacterClericDomains === 'function') ? getCharacterClericDomains(character) : [];
      const curClericAcf = profile.clericAcf || (profile.hasDomainAcf ? 'domain' : 'default');
      const curDruidAcf = profile.druidAcf || (profile.hasRejuvAcf ? 'rejuvenation' : 'default');
      const curDom = profile.spontaneousDomain || chosenDomains[0] || '';
      const curChannelPref = String(character?.spellcasting?.divineSpontaneousChannel || (profile.conversionType === 'sna' || profile.conversionType === 'rejuvenation' ? 'druid' : 'cleric')).toLowerCase();

      const modal = document.createElement('div');
      modal.id = 'divineSpontaneousConfigModal';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.setAttribute('data-calm-modal', '1');
      modal.className = 'fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4';
      modal.innerHTML = `
        <div class="calm-modal-card bg-slate-900 border border-amber-500/60 rounded-xl shadow-2xl w-full max-w-md overflow-hidden">
          <div class="calm-modal-head px-4 py-3 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
            <h3 class="calm-modal-title text-sm font-extrabold text-amber-300 flex items-center gap-2">
              <span>✨</span>
              <span>Divine Spontaneous Casting (3.5e RAW)</span>
            </h3>
            <button type="button" data-action="spells:close-spontaneous-config" class="calm-modal-close text-slate-400 hover:text-white text-sm font-bold px-2 py-0.5 rounded cursor-pointer">✕</button>
          </div>
          <div class="calm-modal-body p-4 space-y-3 text-xs text-slate-200">
            ${profile.hasCleric ? `
              <div class="space-y-2 p-3 rounded-lg bg-slate-950/80 border border-slate-800">
                <div class="font-bold text-amber-300">Cleric Spontaneous Casting</div>
                <label class="flex items-start gap-2 cursor-pointer">
                  <input type="radio" name="divine-spont-acf" value="default" ${curClericAcf !== 'domain' ? 'checked' : ''} class="mt-0.5">
                  <span><strong>Standard (PHB p. 32):</strong> Convert non-domain spells into <strong>${profile.clericMode === 'inflict' ? 'Inflict Wounds' : 'Cure Wounds'}</strong> (Level 0–9).</span>
                </label>
                ${!energyPolicy.locked ? (
                  character?.spellcasting?.energyChannelLocked
                    ? `<div class="pl-4 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300">
                        <span>🔒 <strong>Permanent Choice (PHB p. 32):</strong> ${profile.clericMode === 'inflict' ? 'Negative Energy (Inflict / Rebuke)' : 'Positive Energy (Cure / Turn)'}</span>
                        <button type="button" data-action="spells:dm-reset-neutral-energy" class="px-2 py-0.5 rounded bg-slate-800 hover:bg-rose-950 border border-slate-600 hover:border-rose-500 text-[10px] font-bold text-slate-300 hover:text-rose-200 cursor-pointer">DM Reset</button>
                      </div>`
                    : `<div class="pl-4 space-y-1.5">
                        <div class="text-[11px] text-amber-200/90">Neutral Cleric (PHB p. 32): Choose your permanent energy channel (cannot be reversed without DM Reset):</div>
                        <div class="flex flex-wrap gap-2">
                          <button type="button" data-action="spells:lock-neutral-energy" data-mode="cure" class="px-2.5 py-1 rounded ${profile.clericMode === 'cure' ? 'bg-emerald-950 border-emerald-500 text-emerald-200' : 'bg-slate-800 border-slate-600 text-slate-200'} hover:bg-emerald-900 border text-[11px] font-bold cursor-pointer">💚 Lock Positive (Cure / Turn)</button>
                          <button type="button" data-action="spells:lock-neutral-energy" data-mode="inflict" class="px-2.5 py-1 rounded ${profile.clericMode === 'inflict' ? 'bg-rose-950 border-rose-500 text-rose-200' : 'bg-slate-800 border-slate-600 text-slate-200'} hover:bg-rose-900 border text-[11px] font-bold cursor-pointer">💀 Lock Negative (Inflict / Rebuke)</button>
                        </div>
                      </div>`
                ) : `<div class="pl-4 text-[11px] text-slate-400">🔒 ${UI.escapeHtml(energyPolicy.reason)}</div>`}
                <label class="flex items-start gap-2 cursor-pointer pt-1">
                  <input type="radio" name="divine-spont-acf" value="domain" ${curClericAcf === 'domain' ? 'checked' : ''} class="mt-0.5">
                  <span><strong>Spontaneous Domain Casting (PHB II p. 37 ACF):</strong> Replaces Cure/Inflict conversion with your chosen Domain's spells (Level 1–9). Turn/Rebuke Undead is unchanged.</span>
                </label>
                <div class="pl-4">
                  <label class="block text-[11px] text-slate-400 mb-1">Spontaneous Domain:</label>
                  <select id="divine-spont-domain-select" class="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white">
                    ${chosenDomains.length > 0
                      ? chosenDomains.map(d => `<option value="${UI.escapeAttr(d)}" ${d === curDom ? 'selected' : ''}>${UI.escapeHtml(d)} Domain</option>`).join('')
                      : '<option value="">Select Cleric Domains first</option>'
                    }
                  </select>
                </div>
              </div>
            ` : ''}
            ${profile.hasDruid ? `
              <div class="space-y-2 p-3 rounded-lg bg-slate-950/80 border border-slate-800">
                <div class="font-bold text-emerald-300">Druid Spontaneous Casting</div>
                <label class="flex items-start gap-2 cursor-pointer">
                  <input type="radio" name="divine-spont-druid-acf" value="default" ${curDruidAcf !== 'rejuvenation' ? 'checked' : ''} class="mt-0.5">
                  <span><strong>Summon Nature's Ally (PHB p. 35):</strong> Convert prepared spells (Level 1–9) into <strong>Summon Nature's Ally I–IX</strong> (1 Round casting time).</span>
                </label>
                <label class="flex items-start gap-2 cursor-pointer pt-1">
                  <input type="radio" name="divine-spont-druid-acf" value="rejuvenation" ${curDruidAcf === 'rejuvenation' ? 'checked' : ''} class="mt-0.5">
                  <span><strong>Spontaneous Rejuvenation (PHB II p. 39 ACF):</strong> Replaces SNA; expend a Level 1–9 spell (Standard Action) to grant allies within 30 ft. <strong>Fast Healing = Spell Level</strong> for 3 rounds.</span>
                </label>
              </div>
            ` : ''}
            ${(profile.hasCleric && profile.hasDruid) ? `
              <div class="space-y-1 p-3 rounded-lg bg-slate-950/80 border border-slate-800">
                <div class="font-bold text-sky-300">Active Multiclass Conversion Channel</div>
                <select id="divine-spont-channel-select" class="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white">
                  <option value="cleric" ${curChannelPref === 'cleric' ? 'selected' : ''}>Cleric (${profile.hasDomainAcf ? 'Spontaneous Domain' : (profile.clericMode === 'inflict' ? 'Inflict Wounds' : 'Cure Wounds')})</option>
                  <option value="druid" ${curChannelPref === 'druid' ? 'selected' : ''}>Druid (${profile.hasRejuvAcf ? 'Spontaneous Rejuvenation' : "Summon Nature's Ally"})</option>
                </select>
              </div>
            ` : ''}
          </div>
          <div class="calm-modal-foot px-4 py-3 bg-slate-950 border-t border-slate-800 flex justify-end gap-2">
            <button type="button" data-action="spells:close-spontaneous-config" class="calm-modal-btn-secondary px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold cursor-pointer">Cancel</button>
            <button type="button" data-action="spells:apply-spontaneous-config" class="calm-modal-btn-primary px-3.5 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-600 text-white text-xs font-bold cursor-pointer">Save</button>
          </div>
        </div>
      `;
      document.body.appendChild(modal);
    }

    function applyDivineSpontaneousConfigModal() {
      const modal = document.getElementById('divineSpontaneousConfigModal');
      if (!modal) return;
      const profile = getDivineSpontaneousProfile(character);
      const clericRadio = modal.querySelector('input[name="divine-spont-acf"]:checked');
      const druidRadio = modal.querySelector('input[name="divine-spont-druid-acf"]:checked');
      const domSel = modal.querySelector('#divine-spont-domain-select');
      const chanSel = modal.querySelector('#divine-spont-channel-select');

      const clericAcf = (profile.hasCleric && clericRadio && clericRadio.value === 'domain') ? 'domain' : 'default';
      const druidAcf = (profile.hasDruid && druidRadio && druidRadio.value === 'rejuvenation') ? 'rejuvenation' : 'default';

      const payload = {
        clericAcf,
        druidAcf,
        spontaneousDomain: domSel ? domSel.value : undefined,
        divineSpontaneousChannel: chanSel ? chanSel.value : undefined
      };
      if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
        CharStore.dispatch({
          type: 'spells/setDivineSpontaneousConfig',
          payload,
          meta: { label: `Update Divine Spontaneous Casting (${clericAcf}/${druidAcf})` }
        });
      } else {
        if (!character.spellcasting) character.spellcasting = {};
        character.spellcasting.clericSpontaneousAcf = clericAcf;
        character.spellcasting.druidSpontaneousAcf = druidAcf;
        if (payload.spontaneousDomain !== undefined) character.spellcasting.spontaneousDomain = payload.spontaneousDomain;
        if (payload.divineSpontaneousChannel !== undefined) character.spellcasting.divineSpontaneousChannel = payload.divineSpontaneousChannel;
        saveStateToStorage(true);
      }
      modal.remove();
      renderAll();
    }

    function toggleClericSpontaneousMode() {
      const policy = resolveClericEnergyPolicy(character);
      if (policy.locked && policy.forcedMode) {
        if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
          CharStore.dispatch({
            type: 'spells/toggleClericSpontaneousMode',
            payload: { mode: policy.forcedMode },
            meta: { label: 'Cleric Energy Channel Locked' }
          });
        } else {
          if (!character.spellcasting) character.spellcasting = {};
          character.spellcasting.clericSpontaneousMode = policy.forcedMode;
          saveStateToStorage(true);
        }
        const classesStatus = checkCharacterMagicClasses();
        renderDivineDisciplineView(classesStatus.hasDivine);
        showDiceTopToast({
          icon: policy.forcedMode === 'cure' ? '💚' : '💀',
          title: 'Energy Channel Locked by Alignment / Deity',
          breakdown: policy.reason,
          total: policy.forcedMode === 'cure' ? 'Cure Only' : 'Inflict Only'
        });
        return;
      }
      const cur = character?.spellcasting?.clericSpontaneousMode || 'cure';
      const next = cur === 'cure' ? 'inflict' : 'cure';
      if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
        CharStore.dispatch({
          type: 'spells/toggleClericSpontaneousMode',
          payload: { mode: next },
          meta: { label: `Set Cleric Spontaneous Mode (${next})` }
        });
      } else {
        if (!character.spellcasting) character.spellcasting = {};
        character.spellcasting.clericSpontaneousMode = next;
        saveStateToStorage(true);
      }
      const classesStatus = checkCharacterMagicClasses();
      renderDivineDisciplineView(classesStatus.hasDivine);
      showDiceTopToast({
        icon: next === 'cure' ? '💚' : '💀',
        title: next === 'cure' ? 'Positive Energy (Cure Wounds)' : 'Negative Energy (Inflict Wounds)',
        breakdown: next === 'cure'
          ? 'Cleric spontaneous casting channel set to Cure Wounds (Positive Energy).'
          : 'Cleric spontaneous casting channel set to Inflict Wounds (Negative Energy).',
        total: next === 'cure' ? 'Cure' : 'Inflict'
      });
    }

    function castClericSpontaneousConversion(spellIdxOrName, fallbackLvl, instanceId = '') {
      const divList = character?.spellcasting?.divineSpells || [];
      let s = null;
      if (typeof spellIdxOrName === 'number') {
        s = divList[spellIdxOrName];
      } else if (typeof spellIdxOrName === 'string') {
        const cleanName = spellIdxOrName.toLowerCase().trim();
        const effLvlOf = (item) => (typeof getPreparedSpellMetamagicInfo === 'function')
          ? getPreparedSpellMetamagicInfo(item).effectiveSlotLevel
          : (Number(item?.level || 0) || 0);
        if (instanceId) {
          s = divList.find(item => item && item.instanceId && String(item.instanceId) === String(instanceId)) || null;
        }
        if (!s) {
          s = divList.find(item => item && !item.isDomainSpell && !item.isCast && !item.cast
            && (item.name || '').toLowerCase().trim() === cleanName
            && (fallbackLvl === undefined || effLvlOf(item) === Number(fallbackLvl) || Number(item.level || 0) === Number(fallbackLvl)))
            || divList.find(item => item && !item.isDomainSpell
              && (item.name || '').toLowerCase().trim() === cleanName
              && (fallbackLvl === undefined || effLvlOf(item) === Number(fallbackLvl) || Number(item.level || 0) === Number(fallbackLvl)))
            || { name: spellIdxOrName, level: Number(fallbackLvl) || 0, isDomainSpell: false };
        }
      }
      if (!s) return;
      if (s.isDomainSpell) {
        showDiceTopToast({
          icon: '⚜️',
          title: 'Domain Spell Restriction',
          breakdown: 'D&D 3.5e RAW (PHB p.32): Cleric Domain spells cannot be spontaneously converted into Cure or Inflict spells.',
          total: 'Not Allowed'
        });
        return;
      }
      const lvl = (typeof getPreparedSpellMetamagicInfo === 'function' && Array.isArray(s.metamagic) && s.metamagic.length > 0)
        ? getPreparedSpellMetamagicInfo(s).effectiveSlotLevel
        : (Number(s.level ?? fallbackLvl) || 0);
      const { cl } = getDivineCasterInfo();
      const spontProfile = getDivineSpontaneousProfile(character);
      if (!spontProfile || !spontProfile.canConvert || !spontProfile.conversionType) {
        showDiceTopToast({
          icon: '⚠️',
          title: 'Spontaneous Conversion Unavailable',
          breakdown: 'D&D 3.5e RAW: Only Clerics (Cure/Inflict) and Druids (Summon Nature\'s Ally) can spontaneously convert prepared divine spells.',
          total: 'Not Allowed'
        });
        return;
      }
      const convType = spontProfile.conversionType;
      if ((convType === 'sna' || convType === 'domain' || convType === 'rejuvenation') && lvl < 1) {
        const msg = convType === 'domain'
          ? 'D&D 3.5e RAW (PHB II p.37): 0-level orisons cannot be converted into Domain spells (minimum Level 1).'
          : (convType === 'rejuvenation'
            ? 'D&D 3.5e RAW (PHB II p.39): 0-level orisons cannot be expended for Spontaneous Rejuvenation (minimum Level 1).'
            : 'D&D 3.5e RAW (PHB p.35): Druids cannot convert 0-level orisons into Summon Nature\'s Ally (minimum Level 1 spell slot).');
        showDiceTopToast({
          icon: convType === 'domain' ? '⚜️' : (convType === 'rejuvenation' ? '🌿' : '🐺'),
          title: 'Orison Restriction',
          breakdown: msg,
          total: 'Not Allowed'
        });
        return;
      }
      const spont = getDivineSpontaneousTargetInfo(lvl, cl, convType);
      if (!spont) {
        if (convType === 'domain') {
          showDiceTopToast({
            icon: '⚜️',
            title: 'Select a Spontaneous Domain',
            breakdown: 'Choose your Cleric Domains and select a Spontaneous Domain in the Spontaneous Casting settings.',
            total: 'No Domain'
          });
        }
        return;
      }

      const spellsView = getSpellsView();
      const slot = spellsView?.slotsByLevelView?.divine?.[lvl] || character.spellcasting?.divineSlots?.find(sl => Number(sl.level) === lvl);
      const regDaily = slot ? (slot.regularDaily ?? Math.max(0, (slot.daily || 0) - (slot.domainDaily || 0))) : 0;
      const regUsed = slot ? Math.max(0, (slot.used || 0) - (slot.domainUsed || 0)) : 0;
      if (slot && regUsed < regDaily && slot.used < slot.daily) {
        const resolvedIdx = typeof spellIdxOrName === 'number' ? spellIdxOrName : divList.indexOf(s);
        const actionType = spont.actionType || 'standard';
        const rejuvBuffEntry = convType === 'rejuvenation'
          ? {
            id: 'buff-spontaneous-rejuvenation',
            name: 'Spontaneous Rejuvenation',
            source: 'Druid ACF (PHB II p.39)',
            durationText: '3 rounds (30 ft. aura)',
            durationRounds: 3,
            rounds: 3,
            active: true,
            effects: [{ type: 'defense', fastHealing: spont.fastHealing || lvl }]
          }
          : null;
        if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
          CharStore.dispatch({
            type: 'spells/castSpell',
            payload: {
              discipline: 'divineConversion',
              index: resolvedIdx,
              spellIndex: resolvedIdx,
              spellId: s.id,
              spellName: s.name,
              spellLevel: lvl,
              level: lvl,
              isDomain: Boolean(s.isDomainSpell),
              isDomainSpell: Boolean(s.isDomainSpell),
              isSpontaneousConversion: true,
              conversionType: convType,
              convSpellId: spont.id,
              convName: spont.name,
              actionType,
              actionLabel: spont.name,
              ...(rejuvBuffEntry ? { buffEntry: rejuvBuffEntry } : {})
            },
            meta: { label: `Spontaneous Conversion (${s.name} ➔ ${spont.name})` }
          });
          const out = CharStore.getLastOutcome();
          if (!out || out.status !== 'spell_cast') {
            showDiceTopToast({
              icon: '⚠️',
              title: 'Spontaneous Conversion Rejected',
              breakdown: `Unable to convert '${s.name}' (${out?.reason || out?.status || 'invalid_state'}).`,
              total: 'Blocked'
            });
            return;
          }
          if (typeof updateActionEconomyUI === 'function') updateActionEconomyUI();
        } else {
          const mutSlot = character.spellcasting?.divineSlots?.find(sl => Number(sl.level) === lvl);
          if (mutSlot) mutSlot.used++;
          saveStateToStorage(true);
          if (typeof consumeActionEconomy === 'function') consumeActionEconomy(actionType, spont.name);
        }
        renderAll();
        if (spont.effectType === 'summon' || spont.effectType === 'buff' || spont.effectType === 'domain_spell' || !spont.formula) {
          const detailSuffix = spont.effectType === 'buff'
            ? `30 ft. Aura • Fast Healing ${spont.fastHealing || lvl} for 3 rounds`
            : (spont.effectType === 'domain_spell'
              ? `${spont.domainName || 'Domain'} Domain • ${spont.castingTime || 'Standard Action'}`
              : `${spont.castingTime || '1 Round'} • Duration: ${spont.durationText || `${cl} rounds`}`);
          showDiceTopToast({
            icon: spont.icon || '✨',
            title: spont.name,
            breakdown: `${s.name} ➔ ${spont.name} (Level ${lvl} • -1 Slot • ${detailSuffix})`,
            total: spont.effectType === 'buff' ? `FH +${spont.fastHealing || lvl}` : `CL ${cl}`
          });
        } else {
          rollSpellOrManeuverFormula(
            spont.formula,
            `${s.name} ➔ ${spont.name} (Level ${lvl} • -1 Slot)`,
            { name: spont.name, effectType: spont.effectType }
          );
        }
      } else {
        showDiceTopToast({
          icon: '⚠️',
          title: 'No Regular Slots Remaining',
          breakdown: `No Level ${lvl} regular divine spell slots remaining!`,
          total: '0 Slots'
        });
      }
    }
    window.getClericSpontaneousSpellInfo = getClericSpontaneousSpellInfo;
    window.castClericSpontaneousConversion = castClericSpontaneousConversion;

    function castPreparedSpellDirectly(spellIdx) {
      const s = character?.spellcasting?.preparedSpells?.[spellIdx];
      if (!s) return;
      const name = s.name;
      const mm = getPreparedSpellMetamagicInfo(s);
      const lvl = mm.effectiveSlotLevel;
      const { cl: baseCl } = getPreparedCasterInfo();
      const cl = getSpellEffectiveCl(s, baseCl);
      const dmgExpr = resolveSpellEffectiveFormula(s, cl);
      const mmTag = mm.badges.length > 0 ? ` [${mm.badges.map(b => b.shortLabel).join(', ')}]` : '';
      const spellsView = getSpellsView();
      const slot = spellsView?.slotsByLevelView?.prepared?.[lvl] || character.spellcasting?.preparedSlots?.find(sl => Number(sl.level) === lvl);
      if (!slot || slot.used >= slot.daily) {
        showDiceTopToast({
          icon: '\u26A0\uFE0F',
          title: 'No Slots Remaining',
          breakdown: `No Level ${lvl} prepared spell slots remaining!`,
          total: '0 Slots'
        });
        return 'no_slots';
      }

      const mutSlot = character.spellcasting?.preparedSlots?.find(sl => Number(sl.level) === lvl) || slot;
      const preCast = getSpellPreCastOptions(s, cl, mutSlot, lvl, {
        discipline: 'prepared',
        spellIdx,
        level: lvl,
        isDomain: false
      });
      if (preCast && Array.isArray(preCast.options) && preCast.options.length > 0) {
        showSpellPreCastChoiceToast(preCast);
        return 'precast_choice';
      }

      if (slot && slot.used < slot.daily) {
        if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
          const undoBase = (typeof CharStore.getHistoryCounts === 'function') ? CharStore.getHistoryCounts().undo : null;
          CharStore.dispatch({
            type: 'spells/castSpell',
            payload: {
              discipline: 'prepared',
              index: spellIdx,
              spellIndex: spellIdx,
              instanceId: s.instanceId || undefined,
              spellId: s.id,
              spellName: name,
              spellLevel: lvl,
              level: lvl,
              markPreparedCast: true,
              actionType: { ...s, action: mm.castAction || s.action },
              actionLabel: `${name}${mmTag}`
            },
            meta: { label: `Cast Prepared Spell (${name}${mmTag})` }
          });
          const out = CharStore.getLastOutcome();
          if (!out || out.status !== 'spell_cast') return;
          if (typeof updateActionEconomyUI === 'function') updateActionEconomyUI();
          notifyIfActionOverused(out, `${name}${mmTag}`);
          if (handleBuffSpellCast(s, cl, `Level ${lvl} Prepared Slot Expended${mmTag}`, '📖', { undoToCount: undoBase })) {
            requestAnimationFrame(() => renderAll({ skipRecompute: true }));
            return;
          }
          renderAll({ skipRecompute: true });
        } else {
          if (mutSlot) mutSlot.used++;
          saveStateToStorage(true);
          if (typeof consumeActionEconomy === 'function') consumeActionEconomy({ ...s, action: mm.castAction || s.action }, name);
          renderAll();
          if (handleBuffSpellCast(s, cl, `Level ${lvl} Prepared Slot Expended${mmTag}`, '📖')) {
            return;
          }
        }
        if (dmgExpr) {
          rollSpellOrManeuverFormula(dmgExpr, `${name}${mmTag} (Level ${lvl} • -1 Slot)`, s);
        } else {
          showDiceTopToast({
            icon: '📖',
            title: `${name}${mmTag}`,
            breakdown: `Level ${lvl} Prepared Spell Slot Expended`,
            total: '-1 Slot',
          });
        }
      } else {
        showDiceTopToast({
          icon: '⚠️',
          title: 'No Slots Remaining',
          breakdown: `No Level ${lvl} prepared spell slots remaining!`,
          total: '0 Slots'
        });
      }
    }

    function restoreAllPreparedSlots() {
      if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
        CharStore.dispatch({
          type: 'spells/restoreAllSlots',
          payload: { discipline: 'prepared' },
          meta: { label: 'Restore Prepared Slots' }
        });
        renderAll({ skipRecompute: true });
      } else {
        (character?.spellcasting?.preparedSlots || []).forEach(s => s.used = 0);
        saveStateToStorage();
        renderAll();
      }
      showDiceTopToast({
        icon: '✨',
        title: 'Prepared Spell Slots',
        breakdown: 'All daily prepared spell slots refreshed',
        total: 'Restored'
      });
    }

    function renderDivineDisciplineView(hasDivine) {
      if (_isCalmSpellsOwned()) { _notifyCalmPrepRender(); return; }
      if (!character) return;
      prefetchSpellPickerChunks();
      const container = document.getElementById('discipline-divine-content');
      if (!container) return;

      const spellsView = getSpellsView();
      const { statKey, statVal, statMod, cl, clMode, hasClass, divLvls } = getDivineCasterInfo();
      const energyPolicy = resolveClericEnergyPolicy(character);
      const spontProfile = getDivineSpontaneousProfile(character);
      const spontMode = spontProfile.clericMode;
      const energyChannel = spontProfile.energyChannel;
      let slots = spellsView?.slotsByLevelView?.divineArray;
      if (!Array.isArray(slots)) {
        const rawSlots = Array.isArray(character.spellcasting?.divineSlots) ? character.spellcasting.divineSlots : [];
        if ((divLvls > 0 || hasClass) && Number(cl) > 0) {
          slots = calculateDivineSlots(cl, statVal, rawSlots);
        } else {
          slots = rawSlots.filter(s => (Number(s.dmBonus) || 0) > 0);
        }
      }
      const spells = Array.isArray(character.spellcasting?.divineSpells) ? character.spellcasting.divineSpells : [];
      const hasDomainCap = hasClericDomainCapability(character);
      const chosenDomains = getCharacterClericDomains(character);
      const searchVal = (document.getElementById('divine-spell-filter-search')?.value || '').toLowerCase().trim();
      const schoolVal = document.getElementById('divine-spell-filter-school')?.value || 'all';
      const lvlFilter = window._divineSpellCurrentFilterLevel || 'all';

      // Build 4x3 Fixed Slot Matrix HTML (Levels 0-11) — Clickable Level Filter Cards (Phase P4 #6)
      let matrixHtml = '';
      for (let lvl = 0; lvl <= 11; lvl++) {
        const s = slots.find(item => Number(item.level) === lvl);
        const isUnlocked = Boolean(s && s.daily > 0);
        const remaining = isUnlocked ? (s.daily - s.used) : 0;
        const dc = getSpellDc(lvl, 'divine');
        const lvlLabel = lvl === 0 ? '0 (Orison)' : (lvl >= 10 ? `Level ${lvl} (Epic)` : `Level ${lvl}`);
        const isCardSelected = isUnlocked && String(lvlFilter) === String(lvl);

        if (isUnlocked) {
          const domCount = Number(s.domainDaily) || 0;
          const regCount = s.regularDaily !== undefined ? Number(s.regularDaily) : Math.max(0, s.daily - domCount);
          const slotSubLabel = domCount > 0
            ? `${regCount} Cleric + ${domCount}⚜️ Domain`
            : `${s.daily} Divine Slots`;
          const cardStateCls = isCardSelected
            ? 'bg-amber-950/80 border-2 border-amber-400 ring-1 ring-amber-400/50 shadow-md'
            : 'bg-slate-900/90 border border-amber-800/60 hover:border-amber-400';
          matrixHtml += `
            <button type="button" data-action="spells:divine-filter-level" data-level="${lvl}" aria-pressed="${isCardSelected ? 'true' : 'false'}" class="flex items-center justify-between ${cardStateCls} rounded-xl px-3 py-2 shadow-sm transition w-full text-left cursor-pointer" title="${isCardSelected ? 'Click to show all levels' : `Filter divine spells to ${lvlLabel}`}">
              <div class="flex flex-col min-w-0">
                <div class="flex items-center gap-1.5 flex-wrap">
                  <span class="font-extrabold text-white text-xs whitespace-nowrap">${lvlLabel}</span>
                  <span class="text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-950/90 text-emerald-400 border border-amber-700/60 font-bold whitespace-nowrap" title="Save DC = 10 + ${lvl} + ${statKey}(+${statMod >= 0 ? '+' + statMod : statMod})">DC ${dc}</span>
                </div>
                <span class="text-[10px] text-amber-300 font-mono mt-0.5">${slotSubLabel}</span>
              </div>
              <div class="h-7 w-px bg-slate-800 mx-1.5 shrink-0"></div>
              <div class="flex flex-col items-end shrink-0">
                <span class="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">Slots Left</span>
                <span class="text-xs sm:text-sm font-black font-mono ${remaining > 0 ? 'text-emerald-400' : 'text-rose-500'} whitespace-nowrap">${remaining} / ${s.daily}</span>
              </div>
            </button>
          `;
        } else {
          const reqClText = lvl >= 10 ? 'Epic (CL 21+)' : `CL ${Math.max(1, lvl * 2 - 1)}+`;
          matrixHtml += `
            <div class="flex items-center justify-between bg-slate-950/50 border border-slate-800/70 rounded-xl px-3 py-2 opacity-50 select-none transition w-full" title="${lvlLabel} locked (Requires ${reqClText})">
              <div class="flex flex-col min-w-0">
                <div class="flex items-center gap-1.5 flex-wrap">
                  <span class="font-bold text-slate-500 text-xs whitespace-nowrap">${lvlLabel}</span>
                  <span class="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-900 text-slate-500 border border-slate-800 font-bold whitespace-nowrap">DC ${dc}</span>
                </div>
                <span class="text-[10px] text-slate-600 font-mono mt-0.5">🔒 Locked (${reqClText})</span>
              </div>
              <div class="h-7 w-px bg-slate-800/60 mx-1.5 shrink-0"></div>
              <div class="flex flex-col items-end shrink-0">
                <span class="text-[10px] text-slate-600 uppercase tracking-wider font-semibold">Slots Left</span>
                <span class="text-xs sm:text-sm font-black font-mono text-slate-600 whitespace-nowrap">🔒 0 / 0</span>
              </div>
            </div>
          `;
        }
      }

      const unlockedLevels = slots.filter(s => s.daily > 0).map(s => Number(s.level));
      const allLevels = Array.from(new Set([...unlockedLevels, ...spells.map(s => getPreparedSpellMetamagicInfo(s).effectiveSlotLevel)])).sort((a, b) => a - b);
      const isAllActive = String(lvlFilter) === 'all';
      const pillsHtml = `
        <button type="button" data-action="spells:divine-filter-level" data-level="all" aria-pressed="${isAllActive ? 'true' : 'false'}" class="h-8 px-3 rounded-lg text-xs font-bold transition cursor-pointer border inline-flex items-center justify-center ${
          isAllActive ? 'bg-amber-700 text-white border-amber-400 shadow' : 'bg-slate-950 text-slate-300 hover:text-white border-slate-700'
        }">All Levels</button>
        ${!isAllActive ? `<span class="text-[11px] font-mono text-amber-300 px-2 py-1 rounded-lg bg-amber-950/60 border border-amber-700/60">Filtering: Level ${Number(lvlFilter)}</span>` : ''}
      `;

      const displayLevels = lvlFilter === 'all' ? allLevels : [Number(lvlFilter)];
      let rowsHtml = '';
      let totalRendered = 0;

      displayLevels.forEach(lvl => {
        const spellsAtLvl = [];
        spells.forEach((s, idx) => {
          const effLvl = getPreparedSpellMetamagicInfo(s).effectiveSlotLevel;
          if (effLvl === lvl) spellsAtLvl.push({ s, idx });
        });
        const dc = getSpellDc(lvl, 'divine');
        const slotObj = slots.find(sl => Number(sl.level) === lvl);
        const remainingSlots = slotObj ? Math.max(0, (slotObj.daily || 0) - (slotObj.used || 0)) : 0;
        const totalDaily = slotObj ? (slotObj.daily || 0) : 0;
        const hasActiveSlot = remainingSlots > 0;
        const theme = getSpellLevelTheme(lvl);

        // Seviye Renk Geçiş Başlığı (Level Section Divider)
        if (lvlFilter === 'all') {
          rowsHtml += `
            <tr class="bg-gradient-to-r ${theme.headerGradient} border-y ${theme.border} text-xs font-black select-none">
              <td colspan="8" class="py-2 px-3">
                <div class="flex items-center justify-between gap-2">
                  <div class="flex items-center gap-2">
                    <span class="w-2.5 h-2.5 rounded-full ${theme.dot}"></span>
                    <span class="${theme.text} uppercase tracking-wider font-extrabold text-[11px]">${lvl === 0 ? 'Level 0 (Orisons)' : `Level ${lvl} Divine Spells`}</span>
                    <span class="text-[10px] text-slate-400 font-normal">DC ${dc}</span>
                  </div>
                  <div class="flex items-center gap-2 text-[10px]">
                    <span class="${hasActiveSlot ? theme.slotBadgeActive : 'bg-slate-900 text-rose-400 border border-rose-900/60'} px-2 py-0.5 rounded font-mono font-bold">
                      ${totalDaily > 0 ? (hasActiveSlot ? `⚡ ${remainingSlots}/${totalDaily} Slots Ready` : `0/${totalDaily} Slots (Expended)`) : '🔒 No Slots (0/0)'}
                    </span>
                  </div>
                </div>
              </td>
            </tr>
          `;
        }

        if (searchVal || schoolVal !== 'all') {
          spellsAtLvl.filter(({ s }) => {
            if (schoolVal !== 'all' && (s.school || '').toLowerCase() !== schoolVal.toLowerCase()) return false;
            if (searchVal) {
              const str = `${s.name || ''} ${s.benefit || ''} ${s.school || ''} ${s.domainSource || ''}`.toLowerCase();
              if (!str.includes(searchVal)) return false;
            }
            return true;
          }).forEach(({ s, idx }) => {
            totalRendered++;
            rowsHtml += buildDivineRowHtml(s, idx, lvl, dc);
          });
        } else {
          const slotObj = slots.find(sl => Number(sl.level) === lvl);
          const domQuota = slotObj ? (Number(slotObj.domainDaily) || 0) : 0;
          const regQuota = slotObj
            ? (slotObj.regularDaily !== undefined ? Number(slotObj.regularDaily) : Math.max(0, (slotObj.daily || 0) - domQuota))
            : spellsAtLvl.filter(x => !x.s.isDomainSpell).length;

          const regSpells = spellsAtLvl.filter(x => !x.s.isDomainSpell);
          const domSpells = spellsAtLvl.filter(x => x.s.isDomainSpell === true);

          const totalRegRows = Math.max(regQuota, regSpells.length);
          for (let i = 0; i < totalRegRows; i++) {
            totalRendered++;
            if (i < regSpells.length) {
              rowsHtml += buildDivineRowHtml(regSpells[i].s, regSpells[i].idx, lvl, dc);
            } else {
              rowsHtml += buildDivineEmptyRowHtml(lvl, dc);
            }
          }

          const totalDomRows = Math.max(domQuota, domSpells.length);
          for (let j = 0; j < totalDomRows; j++) {
            totalRendered++;
            if (j < domSpells.length) {
              rowsHtml += buildDivineRowHtml(domSpells[j].s, domSpells[j].idx, lvl, dc);
            } else {
              rowsHtml += buildDivineEmptyDomainRowHtml(lvl, dc);
            }
          }
        }
      });

      function buildDivineRowHtml(s, originalIdx, lvl, baseDc) {
        const mm = getPreparedSpellMetamagicInfo(s);
        const dc = getSpellRowSaveDc(s, mm.effectiveSpellLevel, 'divine', originalIdx) || baseDc;
        const mmBadgesHtml = buildMetamagicBadgesHtml(mm);
        const mmEditBtnHtml = buildMetamagicEditBtnHtml('divine', s, originalIdx);
        const displayAction = mm.castAction || s.action || 'Standard Action';
        const slotObj = slots.find(sl => Number(sl.level) === lvl);
        const isDom = Boolean(s.isDomainSpell);
        const domDaily = slotObj ? (Number(slotObj.domainDaily) || 0) : 0;
        const domUsed = slotObj ? (Number(slotObj.domainUsed) || 0) : 0;
        const regDaily = slotObj ? (slotObj.regularDaily !== undefined ? Number(slotObj.regularDaily) : Math.max(0, (slotObj.daily || 0) - domDaily)) : 0;
        const regUsed = slotObj ? Math.max(0, (slotObj.used || 0) - domUsed) : 0;

        const remainingSlots = isDom
          ? Math.max(0, domDaily - domUsed)
          : Math.max(0, regDaily - regUsed);
        const hasActiveSlot = remainingSlots > 0 && ((slotObj ? (slotObj.daily - slotObj.used) : 0) > 0);
        const theme = getSpellLevelTheme(lvl);
        const spellCl = getSpellEffectiveCl(s, cl);
        const clBonusInfo = getSpellCasterLevelBonusInfo(s);
        const dmgExpr = resolveSpellEffectiveFormula(s, spellCl);
        const convType = spontProfile.canConvert ? spontProfile.conversionType : null;
        const spontSlotLvl = mm.effectiveSlotLevel;
        const spontInfo = convType ? getDivineSpontaneousTargetInfo(spontSlotLvl, cl, convType) : null;
        const isAlreadyTarget = convType === 'sna'
          ? /^summon nature'?s ally\b/i.test((s.name || '').trim())
          : (convType === 'domain'
            ? Boolean(spontInfo && (s.name || '').toLowerCase().trim() === (spontInfo.name || '').toLowerCase().trim())
            : (convType === 'rejuvenation'
              ? false
              : (convType === 'inflict'
                ? /^(inflict|mass inflict)\b/i.test((s.name || '').trim())
                : /^(cure|mass cure)\b/i.test((s.name || '').trim()))));
        // D&D 3.5e RAW: Cleric Cure/Inflict or Domain ACF; Druid SNA or Rejuvenation ACF; Paladin/Ranger none
        const showSpontBtn = Boolean(spontProfile.canConvert && spontInfo && !isAlreadyTarget && !isDom);
        const spontColorCls = convType === 'inflict'
          ? 'bg-rose-950/90 hover:bg-rose-800 text-rose-300 hover:text-white border-rose-600/80 cursor-pointer shadow'
          : (convType === 'domain'
            ? 'bg-amber-950/90 hover:bg-amber-800 text-amber-300 hover:text-white border-amber-500/80 cursor-pointer shadow'
            : 'bg-emerald-950/90 hover:bg-emerald-800 text-emerald-300 hover:text-white border-emerald-600/80 cursor-pointer shadow');
        const spontIconHtml = spontInfo && spontInfo.formula
          ? getFormulaDiceIconSvg(spontInfo.formula, convType === 'inflict' ? 'w-3.5 h-3.5 text-rose-300 shrink-0' : 'w-3.5 h-3.5 text-emerald-300 shrink-0')
          : `<span>${spontInfo ? spontInfo.icon : '✨'}</span>`;
        const spontTitle = spontInfo
          ? (hasActiveSlot
            ? (convType === 'sna'
              ? `Druid Spontaneous Conversion (PHB p.35): Convert '${s.name}' (Level ${spontSlotLvl} slot) into '${spontInfo.name}' (${spontInfo.castingTime})`
              : (convType === 'rejuvenation'
                ? `Druid Spontaneous Rejuvenation (PHB II p.39): Expend '${s.name}' (Level ${spontSlotLvl} slot) for Fast Healing ${spontInfo.fastHealing} (3 rounds, 30 ft. aura)`
                : (convType === 'domain'
                  ? `Cleric Spontaneous Domain Casting (PHB II p.37): Convert '${s.name}' (Level ${spontSlotLvl} slot) into '${spontInfo.name}' (${spontInfo.domainName} Domain)`
                  : `Cleric Spontaneous Conversion (PHB p.32): Convert '${s.name}' (Level ${spontSlotLvl} slot) into '${spontInfo.name}' (${spontInfo.formula})`)))
            : '⚠️ No active spell slots remaining (0 Left)')
          : '';
        const spontBtnHtml = showSpontBtn ? `
          <button data-action="spells:cast-cleric-spontaneous" data-idx="${originalIdx}" class="${
            hasActiveSlot
              ? spontColorCls
              : 'opacity-50 cursor-not-allowed bg-slate-900 border-slate-800 text-slate-500'
          } h-7 text-[11px] font-bold font-mono px-2 rounded-lg border transition inline-flex items-center justify-center gap-1 whitespace-nowrap" title="${UI.escapeAttr(spontTitle)}">
            ${spontIconHtml}
            <span>${UI.escapeHtml(spontInfo.shortLabel)}</span>
          </button>
        ` : '';

        const domainBadgeHtml = isDom
          ? `<span class="badge bg-yellow-950/90 text-yellow-300 border border-yellow-500/80 text-[10px] font-bold px-1.5 py-0.5 shrink-0" title="Prepared in Dedicated Cleric Domain Slot (Cannot be converted to Cure/Inflict)">⚜️ ${s.domainSource ? s.domainSource + ' Domain' : 'Domain Slot'}</span>`
          : '';
        const clBoostBadgeHtml = clBonusInfo.bonus > 0
          ? `<span class="badge bg-teal-950/90 text-teal-300 border border-teal-500/70 text-[10px] font-bold font-mono px-1.5 py-0.5 shrink-0" title="Effective Caster Level ${spellCl} (${clBonusInfo.sources.join(', ')})">⚡ CL ${spellCl} (+${clBonusInfo.bonus})</span>`
          : '';

        return `
          <tr class="transition border-l-4 ${isDom ? 'border-l-yellow-400 bg-yellow-950/10' : theme.borderLeft} ${
            hasActiveSlot ? `hover:bg-slate-900/70 ${isDom ? 'bg-yellow-950/15' : theme.rowBg}` : 'opacity-40 grayscale-[35%] bg-slate-950/60'
          }">
            <td class="py-2.5 px-3 text-center align-middle">
              <span class="badge ${isDom ? 'bg-yellow-950 text-yellow-300 border-yellow-500/80' : theme.badge} text-[10px] font-bold font-mono px-2 py-0.5">${isDom ? `${lvl}⚜️` : lvl}</span>
            </td>
            <td class="py-2.5 px-3 font-bold text-white align-middle">
              <div class="flex items-center gap-2 whitespace-nowrap flex-wrap">
                ${getUniversalPinButtonHtml({ name: s.name, type: 'Spell', action: s.action || 'Standard Action', desc: s.benefit || '', badge: dmgExpr || '', damageDice: dmgExpr || '' })}
                <span>${isDom ? '⚜️' : '✨'}</span>
                <button type="button" data-action="entity:inspect" data-entity-kind="spell" data-entity-id="${UI.escapeAttr(s.id || s.baseEntryId || '')}" data-entity-name="${UI.escapeAttr(s.name || '')}" data-entity-index="${originalIdx}" data-discipline="divine" class="text-left font-bold cursor-pointer hover:underline ${hasActiveSlot ? 'text-white hover:text-amber-200' : 'text-slate-400 hover:text-slate-200'}" title="Inspect / Edit in Rule Crafter">${UI.escapeHtml(s.name)}</button>
                ${buildSpellPresetChipHtml(s)}
                ${domainBadgeHtml}
                ${clBoostBadgeHtml}
                ${mmBadgesHtml}
                ${!hasActiveSlot ? `<span class="text-[10px] font-mono px-1.5 rounded bg-rose-950/90 text-rose-300 border border-rose-800/80 font-bold shrink-0">0 Slot</span>` : ''}
              </div>
            </td>
            <td class="py-2.5 px-3 text-slate-300">
              <span class="badge bg-amber-950/60 text-amber-300 border border-amber-800/80 text-[10px] font-semibold">${UI.escapeHtml((typeof RuleEngine !== 'undefined' && RuleEngine.getSpellMeta) ? RuleEngine.getSpellMeta(s, 'Conjuration').school : (s.school || s.spell?.school || 'Conjuration'))}</span>
            </td>
            <td class="py-2.5 px-3 text-center text-amber-300 text-[11px] whitespace-nowrap font-medium" title="${UI.escapeAttr(displayAction)}">${formatActionShort(displayAction)}</td>
            <td class="py-2.5 px-3 text-slate-300 text-[11px]">${UI.escapeHtml(s.range || '-')}</td>
            <td class="py-2.5 px-3 text-center">
              ${((typeof RuleEngine !== 'undefined' && RuleEngine.getSpellMeta) ? RuleEngine.getSpellMeta(s, 'Conjuration').hasSave : true)
                ? `<span class="badge bg-slate-900 text-emerald-300 border border-emerald-700/60 font-mono text-[11px] font-bold">DC ${dc}</span>`
                : `<span class="text-slate-500 font-mono text-[11px]" title="No Saving Throw">—</span>`}
            </td>
            <td class="py-2.5 px-3 text-slate-300 text-[11px]">${UI.escapeHtml(s.benefit || '-')}</td>
            <td class="py-2.5 px-3 text-right align-middle">
              <div class="flex items-center justify-end gap-1.5 w-full">
                ${spontBtnHtml}
                ${dmgExpr ? `
                  <button data-action="spells:cast-divine" data-idx="${originalIdx}" class="${
                    hasActiveSlot 
                      ? 'bg-amber-950/90 hover:bg-amber-800 text-amber-300 hover:text-white border-amber-600/80 cursor-pointer shadow' 
                      : 'opacity-50 cursor-not-allowed bg-slate-900 border-slate-800 text-slate-500'
                  } h-7 min-w-[115px] text-xs font-bold font-mono px-2.5 rounded-lg border transition inline-flex items-center justify-center gap-1.5 whitespace-nowrap" title="${
                    hasActiveSlot ? `Cast Spell & Roll Dice (${dmgExpr})` : '⚠️ No active spell slots remaining (0 Left)'
                  }">
                    ${getFormulaDiceIconSvg(dmgExpr, 'w-3.5 h-3.5 text-amber-400 shrink-0')}
                    <span>${dmgExpr}</span>
                  </button>
                ` : `
                  <button data-action="spells:cast-divine" data-idx="${originalIdx}" class="${
                    hasActiveSlot 
                      ? 'bg-amber-900/70 hover:bg-amber-600 text-white border-amber-500 cursor-pointer shadow' 
                      : 'opacity-50 cursor-not-allowed bg-slate-900 border-slate-800 text-slate-500'
                  } h-7 min-w-[115px] text-xs font-bold px-2.5 rounded-lg border transition inline-flex items-center justify-center gap-1.5 whitespace-nowrap" title="${
                    hasActiveSlot ? 'Cast Spell (Spend Slot)' : '⚠️ No active spell slots remaining (0 Left)'
                  }">
                    <span>✨</span>
                    <span>Cast</span>
                  </button>
                `}
                ${mmEditBtnHtml}
                <button type="button" data-action="spells:open-row-menu" data-discipline="divine" data-idx="${originalIdx}" class="w-6 h-6 inline-flex items-center justify-center rounded text-slate-400 hover:text-white hover:bg-slate-800 text-sm font-bold transition cursor-pointer shrink-0" title="Spell Options (Morning Routine, Remove)">
                  ⋯
                </button>
              </div>
            </td>
          </tr>
        `;
      }

      function buildDivineEmptyRowHtml(lvl, dc) {
        const slotObj = slots.find(sl => Number(sl.level) === lvl);
        const domDaily = slotObj ? (Number(slotObj.domainDaily) || 0) : 0;
        const domUsed = slotObj ? (Number(slotObj.domainUsed) || 0) : 0;
        const regDaily = slotObj ? (slotObj.regularDaily !== undefined ? Number(slotObj.regularDaily) : Math.max(0, (slotObj.daily || 0) - domDaily)) : 0;
        const regUsed = slotObj ? Math.max(0, (slotObj.used || 0) - domUsed) : 0;
        const remainingSlots = Math.max(0, regDaily - regUsed);
        const hasActiveSlot = remainingSlots > 0;
        const theme = getSpellLevelTheme(lvl);

        return `
          <tr class="transition cursor-pointer group border-l-4 ${theme.borderLeft} ${
            hasActiveSlot ? 'hover:bg-amber-950/25 bg-slate-950/20' : 'opacity-40 grayscale-[35%] bg-slate-950/60'
          }" data-action="spells:open-divine-picker" data-level="${lvl}" data-domain="false">
            <td class="py-2.5 px-3 text-center align-middle">
              <span class="badge ${theme.badge} opacity-60 text-[10px] font-bold font-mono px-2 py-0.5">${lvl}</span>
            </td>
            <td class="py-2.5 px-3">
              <button type="button" data-action="spells:open-divine-picker" data-level="${lvl}" data-domain="false" class="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300/80 group-hover:text-amber-100 cursor-pointer">
                <span class="w-4 h-4 rounded border border-dashed border-amber-500/70 bg-amber-950/60 flex items-center justify-center text-[10px] text-amber-300 group-hover:bg-amber-800 transition">+</span>
                <span class="italic">+ Prepare Divine Spell (Empty Slot)</span>
              </button>
            </td>
            <td class="py-2.5 px-3 text-slate-500 text-[10px] italic">-</td>
            <td class="py-2.5 px-3 text-slate-500 text-[10px] italic">-</td>
            <td class="py-2.5 px-3 text-slate-500 text-[10px] italic">-</td>
            <td class="py-2.5 px-3 text-center">
              <span class="badge bg-slate-900/60 text-slate-500 border border-slate-800/80 font-mono text-[10px]">DC ${dc}</span>
            </td>
            <td class="py-2.5 px-3 text-slate-500 text-[11px] italic">Regular Cleric/Divine spell slot. Click to prepare a ${lvl === 0 ? 'Level 0 (Orison)' : `Level ${lvl}`} class spell.</td>
            <td class="py-2.5 px-3 text-right align-middle">
              <div class="flex items-center justify-end gap-2 w-full">
                <button type="button" data-action="spells:open-divine-picker" data-level="${lvl}" data-domain="false" class="h-7 min-w-[115px] bg-amber-950/80 hover:bg-amber-900 text-amber-300 hover:text-white border border-dashed border-amber-500/80 text-xs font-bold px-2.5 rounded-lg transition shadow-sm inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap" title="Prepare Level ${lvl} Divine Spell">
                  <span>✨</span>
                  <span>+ Select Spell</span>
                </button>
                <span class="w-6 h-6 shrink-0 inline-block"></span>
              </div>
            </td>
          </tr>
        `;
      }

      function buildDivineEmptyDomainRowHtml(lvl, dc) {
        const slotObj = slots.find(sl => Number(sl.level) === lvl);
        const domDaily = slotObj ? (Number(slotObj.domainDaily) || 0) : 0;
        const domUsed = slotObj ? (Number(slotObj.domainUsed) || 0) : 0;
        const hasActiveSlot = Math.max(0, domDaily - domUsed) > 0;
        const hasChosenDomains = chosenDomains.length > 0;
        // Domain names can come from custom entries: escape them once for the markup below.
        const safeDomains = chosenDomains.map(d => UI.escapeHtml(d));
        const domLabel = hasChosenDomains ? safeDomains.join(' / ') : 'Select Domains in Progression';

        return `
          <tr class="transition cursor-pointer group border-l-4 border-l-yellow-400 ${
            hasActiveSlot ? 'hover:bg-yellow-950/30 bg-yellow-950/10' : 'opacity-40 grayscale-[35%] bg-slate-950/60'
          }" data-action="spells:open-divine-domain-row" data-level="${lvl}" data-has-domains="${hasChosenDomains}">
            <td class="py-2.5 px-3 text-center align-middle">
              <span class="badge bg-yellow-950/90 text-yellow-300 border border-yellow-500/80 text-[10px] font-bold font-mono px-1.5 py-0.5">${lvl}⚜️</span>
            </td>
            <td class="py-2.5 px-3">
              <button type="button" data-action="spells:open-divine-domain-row" data-level="${lvl}" data-has-domains="${hasChosenDomains}" class="inline-flex items-center gap-1.5 text-xs font-bold text-yellow-300 group-hover:text-yellow-100 cursor-pointer">
                <span class="w-4 h-4 rounded border border-dashed border-yellow-400/80 bg-yellow-950/80 flex items-center justify-center text-[10px] text-yellow-300 group-hover:bg-yellow-800 transition">⚜️</span>
                <span class="italic">+ Prepare Domain Spell (${domLabel})</span>
              </button>
            </td>
            <td class="py-2.5 px-3">
              <span class="badge bg-yellow-950/70 text-yellow-300 border border-yellow-600/60 text-[10px] font-bold">⚜️ Domain Slot</span>
            </td>
            <td class="py-2.5 px-3 text-slate-500 text-[10px] italic">-</td>
            <td class="py-2.5 px-3 text-slate-500 text-[10px] italic">-</td>
            <td class="py-2.5 px-3 text-center">
              <span class="badge bg-slate-900/60 text-yellow-300/80 border border-yellow-800/60 font-mono text-[10px]">DC ${dc}</span>
            </td>
            <td class="py-2.5 px-3 text-yellow-200/80 text-[11px] italic">
              ${hasChosenDomains
                ? `Dedicated Level ${lvl} Domain Slot. Choose from your <strong>${safeDomains.join('</strong> or <strong>')}</strong> domain spells.`
                : `Dedicated Level ${lvl} Domain Slot. Click to select your <strong>2 Cleric Domains</strong> first (Level 1 Class Feature).`}
            </td>
            <td class="py-2.5 px-3 text-right align-middle">
              <div class="flex items-center justify-end gap-2 w-full">
                <button type="button" data-action="spells:open-divine-domain-row" data-level="${lvl}" data-has-domains="${hasChosenDomains}" class="h-7 min-w-[115px] bg-yellow-950/90 hover:bg-yellow-800 text-yellow-200 hover:text-white border border-dashed border-yellow-400/90 text-xs font-bold px-2.5 rounded-lg transition shadow-sm inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap" title="${hasChosenDomains ? `Prepare Level ${lvl} Domain Spell (${domLabel})` : 'Select Cleric Domains'}">
                  <span>⚜️</span>
                  <span>${hasChosenDomains ? '+ Domain Spell' : '+ Select Domains'}</span>
                </button>
                <span class="w-6 h-6 shrink-0 inline-block"></span>
              </div>
            </td>
          </tr>
        `;
      }

      // Build Cleric Turn/Rebuke Undead, Elemental Turning & Active Domain Granted Powers Strip
      const turnDomainInfo = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getTurnUndeadAndDomainPowers === 'function')
        ? RuleEngine.getTurnUndeadAndDomainPowers(character)
        : { hasTurnUndead: false, activeDomainPowers: [], elementalTurningPools: [] };
      const domainPowerUses = character.spellcasting?.domainPowerUses || {};
      const turnUsed = Math.max(0, Number(character.spellcasting?.turnUndeadUsed) || 0);
      const turnMax = turnDomainInfo.maxDailyTurns || 0;
      const turnRem = Math.max(0, turnMax - turnUsed);
      const isRebuke = energyChannel === 'negative';
      const turnTitle = isRebuke ? 'Rebuke / Command Undead' : 'Turn / Destroy Undead';
      const turnBonusTip = (turnDomainInfo.turningBonusSources || []).length > 0
        ? ` • Bonuses: ${turnDomainInfo.turningBonusSources.join(', ')}`
        : '';

      let domainPowersStripHtml = '';
      if (turnDomainInfo.hasTurnUndead || turnDomainInfo.elementalTurningPools.length > 0 || turnDomainInfo.activeDomainPowers.length > 0) {
        const turnBtnHtml = turnDomainInfo.hasTurnUndead ? `
          <button type="button" data-action="spells:roll-turn-undead" data-pool-id="undead" class="${
            turnRem > 0
              ? (isRebuke ? 'bg-rose-950/90 hover:bg-rose-800 text-rose-200 border-rose-500/80 shadow' : 'bg-sky-950/90 hover:bg-sky-800 text-sky-200 border-sky-500/80 shadow')
              : 'bg-slate-900 text-slate-500 border-slate-800 opacity-50 cursor-not-allowed'
          } h-8 px-2.5 rounded-lg border text-xs font-bold transition inline-flex items-center gap-1.5 cursor-pointer" title="${turnTitle} (PHB p. 159): Check ${turnDomainInfo.turningCheckFormula}, Turning Damage ${turnDomainInfo.turningDamageFormula} HD (Cleric Lvl ${turnDomainInfo.effectiveTurningLevel})${turnBonusTip}">
            <span>${isRebuke ? '💀' : '☀️'}</span>
            <span>${isRebuke ? 'Rebuke Undead' : 'Turn Undead'}</span>
            <span class="font-mono text-[10px] px-1.5 rounded bg-slate-950/80 border border-slate-700">${turnRem}/${turnMax}</span>
          </button>
        ` : '';

        const elemBtnsHtml = (turnDomainInfo.elementalTurningPools || []).map(ep => {
          const used = Math.max(0, Number(domainPowerUses[ep.id]) || 0);
          const rem = Math.max(0, ep.maxUses - used);
          return `
            <button type="button" data-action="spells:roll-turn-undead" data-pool-id="${ep.id}" class="${
              rem > 0
                ? 'bg-teal-950/90 text-teal-200 border-teal-500/80 shadow'
                : 'bg-slate-900 text-slate-500 border-slate-800 opacity-50 cursor-not-allowed'
            } h-8 px-2.5 rounded-lg border text-xs font-bold transition inline-flex items-center gap-1.5 cursor-pointer" title="${ep.domain} Domain Elemental Turning: Check ${turnDomainInfo.turningCheckFormula}, Damage ${turnDomainInfo.turningDamageFormula} HD">
              <span>${ep.icon}</span>
              <span>${UI.escapeHtml(ep.label)}</span>
              <span class="font-mono text-[10px] px-1.5 rounded bg-slate-950/80 border border-slate-700">${rem}/${ep.maxUses}</span>
            </button>
          `;
        }).join('');

        const activePowersBtnsHtml = (turnDomainInfo.activeDomainPowers || []).map(pw => {
          const used = Math.max(0, Number(domainPowerUses[pw.id]) || 0);
          const rem = Math.max(0, pw.maxUses - used);
          const unit = pw.unitLabel || '/day';
          return `
            <button type="button" data-action="spells:activate-domain-power" data-power-id="${pw.id}" class="${
              rem > 0
                ? 'bg-amber-950/90 hover:bg-amber-800 text-amber-200 border-amber-500/80 shadow'
                : 'bg-slate-900 text-slate-500 border-slate-800 opacity-50 cursor-not-allowed'
            } h-8 px-2.5 rounded-lg border text-xs font-bold transition inline-flex items-center gap-1.5 cursor-pointer" title="${pw.domain} Domain Granted Power (${pw.actionType}): ${UI.escapeAttr(pw.summary)}">
              <span>${pw.icon}</span>
              <span>${UI.escapeHtml(pw.name)}</span>
              <span class="font-mono text-[10px] px-1.5 rounded bg-slate-950/80 border border-slate-700">${rem}/${pw.maxUses}${unit === 'rds/day' ? ' rds' : ''}</span>
            </button>
          `;
        }).join('');

        domainPowersStripHtml = `
          <div class="bg-slate-950/85 border rounded-xl p-2.5 space-y-2 shadow">
            <div class="flex flex-wrap items-center justify-between gap-2 text-[11px] px-1">
              <span class="text-yellow-300 font-bold uppercase tracking-wider flex items-center gap-1.5">
                <span>⚜️</span>
                <span>Turn / Rebuke Undead &amp; Active Domain Granted Powers:</span>
              </span>
              <span class="text-slate-400 text-[10px] font-mono">Check: ${turnDomainInfo.turningCheckFormula} • Turning Damage: ${turnDomainInfo.turningDamageFormula} HD${turnDomainInfo.extraTurningUses > 0 ? ` • Extra Turning (+${turnDomainInfo.extraTurningUses})` : ''}</span>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              ${turnBtnHtml}
              ${elemBtnsHtml}
              ${activePowersBtnsHtml}
            </div>
          </div>
        `;
      }

      container.innerHTML = `
        <div class="space-y-4">
          <!-- Caster Header Bar -->
          <div class="bg-gradient-to-r from-amber-950/70 via-slate-900 to-yellow-950/40 border border-amber-600/40 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 shadow-md">
            <div class="flex items-center gap-2.5">
              <div class="w-9 h-9 rounded-lg bg-amber-900/70 border border-amber-500/60 flex items-center justify-center text-lg shadow-inner">
                ✨
              </div>
              <div>
                <div class="flex flex-wrap items-center gap-2">
                  <h3 class="font-extrabold text-white text-sm md:text-base">Divine Spells &amp; Prayers</h3>
                  <span class="badge bg-amber-950 text-amber-300 border border-amber-700 text-[10px] font-bold">Cleric / Druid</span>
                  <span class="badge bg-amber-950/90 text-amber-200 border border-amber-400/80 text-xs font-extrabold px-2.5 py-0.5 font-mono shadow-sm" title="Caster Level: ${cl} (${clMode})">CL: ${cl}</span>
                  ${hasDomainCap ? `
                    <button type="button" data-action="spells:open-domain-picker-modal" class="badge ${chosenDomains.length === 2 ? 'bg-yellow-950/90 text-yellow-200 border-yellow-500/80 hover:bg-yellow-900' : 'bg-yellow-950/90 text-yellow-300 border-dashed border-yellow-400 animate-pulse hover:bg-yellow-900'} text-[10px] font-bold px-2 py-0.5 cursor-pointer transition inline-flex items-center gap-1" title="Click to view or change your Cleric Domains (1st-Level Class Feature)">
                      <span>⚜️</span>
                      <span>${UI.escapeHtml(chosenDomains.length > 0 ? `Domains: ${chosenDomains.join(' & ')} (${chosenDomains.length}/2)` : '+ Select Cleric Domains (0/2)')}</span>
                    </button>
                  ` : ''}
                  ${!hasDivine ? `<span class="badge bg-slate-800 text-slate-300 border border-slate-700 text-[10px]">Preview / Inactive Class</span>` : ''}
                </div>
                <p class="text-[11px] text-amber-300">Stat Mod: ${statMod >= 0 ? '+' + statMod : statMod} (${statKey}: ${statVal}) • Full Divine Compendium &amp; Domain Bonus Included • ${clMode}</p>
              </div>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              ${(() => {
                if (!spontProfile || !spontProfile.canConvert) return '';
                const ct = spontProfile.conversionType;
                const badgeCfg = ct === 'domain'
                  ? {
                    cls: 'bg-amber-950 hover:bg-amber-900 text-amber-200 border-amber-500/80',
                    icon: '⚜️',
                    label: `Spontaneous: ${spontProfile.spontaneousDomain ? `${spontProfile.spontaneousDomain} Domain` : 'Domain (Select)'}`,
                    tip: 'Spontaneous Domain Casting (PHB II p.37 ACF) — Click to configure'
                  }
                  : (ct === 'rejuvenation'
                    ? {
                      cls: 'bg-emerald-950 hover:bg-emerald-900 text-emerald-300 border-emerald-500/80',
                      icon: '🌿',
                      label: 'Spontaneous: Rejuvenation',
                      tip: 'Spontaneous Rejuvenation (PHB II p.39 ACF) — Click to configure'
                    }
                    : (ct === 'sna'
                      ? {
                        cls: 'bg-emerald-950 hover:bg-emerald-900 text-emerald-300 border-emerald-500/80',
                        icon: '🐺',
                        label: "Spontaneous: Summon Nature's Ally",
                        tip: "D&D 3.5e RAW (PHB p.35): Druids convert prepared spells into Summon Nature's Ally — Click to configure ACF"
                      }
                      : {
                        cls: ct === 'inflict'
                          ? 'bg-rose-950 hover:bg-rose-900 text-rose-300 border-rose-500/80'
                          : 'bg-emerald-950 hover:bg-emerald-900 text-emerald-300 border-emerald-500/80',
                        icon: ct === 'inflict' ? '💀' : '💚',
                        label: `Spontaneous: ${ct === 'inflict' ? 'Inflict Wounds' : 'Cure Wounds'}${(energyPolicy.locked || character?.spellcasting?.energyChannelLocked) ? ' 🔒' : ''}`,
                        tip: `${energyPolicy.reason} — Click to configure`
                      }));
                return `<button type="button" data-action="spells:open-spontaneous-config" class="${badgeCfg.cls} h-8 px-3 border text-xs font-bold rounded-lg shadow transition inline-flex items-center justify-center gap-1.5 cursor-pointer" title="${UI.escapeAttr(badgeCfg.tip)}">
                  <span>${badgeCfg.icon}</span>
                  <span>${UI.escapeHtml(badgeCfg.label)}</span>
                </button>`;
              })()}
              <span class="h-8 px-2.5 rounded-lg bg-emerald-950 text-emerald-300 border border-emerald-600 text-xs font-bold inline-flex items-center">🛡️ ASF: 0%</span>
              <button data-action="spells:restore-all-divine" class="w-40 h-8 bg-amber-800 hover:bg-amber-700 text-white text-xs font-bold px-3 rounded-lg border border-amber-500/50 shadow transition inline-flex items-center justify-center gap-1.5 cursor-pointer">
                <span>✨</span>
                <span>Restore All Slots</span>
              </button>
            </div>
          </div>

          <!-- 4x3 Fixed Slot Matrix -->
          ${domainPowersStripHtml}
          <div class="bg-slate-950/80 border border-amber-900/50 rounded-xl p-2.5 space-y-2 shadow">
            <div class="min-h-[24px] flex flex-wrap items-center justify-between gap-2 text-[11px] px-1">
              <span class="text-amber-300 font-bold uppercase tracking-wider flex items-center gap-1.5">
                <span>⚡</span>
                <span>Daily Divine Spell Slots (4×3 Matrix):</span>
              </span>
              <div class="flex items-center gap-2">
                <span class="text-slate-400 text-[10px] hidden sm:inline">Casting expends a divine slot • DM bonus slots supported</span>
                <button type="button" data-action="spells:open-slots-modal" data-discipline="divine" class="ui-btn-xs h-6 px-2.5 text-[10px] text-amber-400 hover:text-amber-200 font-bold inline-flex items-center gap-1 cursor-pointer bg-slate-900 hover:bg-slate-800 rounded-md border border-amber-900/50 transition" title="Slot Management &amp; DM Bonuses">
                  <span>⚙️</span>
                  <span>Slot &amp; DM Bonus Manager</span>
                </button>
              </div>
            </div>
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 w-full">
              ${matrixHtml}
            </div>
          </div>

          <!-- Search & Filters + Divine Spells Table -->
          <div class="space-y-3">
            <div class="bg-slate-900/90 border border-slate-800 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3">
              <div class="flex flex-wrap items-center gap-2 flex-1 min-w-[280px]">
                <div class="relative flex-1 min-w-[180px]">
                  <input type="text" id="divine-spell-filter-search" value="${searchVal}" data-input-action="spells:divine-filter-refresh" data-has-divine="${Boolean(hasDivine)}" placeholder="Search divine spell name, school, or effect..." class="ui-input-md h-8 w-full bg-slate-950 text-white placeholder-slate-500 text-xs rounded-lg border border-slate-700 px-3 pl-8 focus:outline-none focus:border-amber-500">
                  <span class="absolute inset-y-0 left-2.5 flex items-center pointer-events-none text-slate-400 text-xs">🔍</span>
                </div>
                <select id="divine-spell-filter-school" data-change-action="spells:divine-filter-refresh" data-has-divine="${Boolean(hasDivine)}" class="ui-input-md h-8 bg-slate-950 text-slate-300 text-xs rounded-lg border border-slate-700 px-2.5 focus:outline-none focus:border-amber-500 cursor-pointer">
                  <option value="all" ${schoolVal === 'all' ? 'selected' : ''}>All Schools</option>
                  <option value="Abjuration" ${schoolVal === 'Abjuration' ? 'selected' : ''}>Abjuration</option>
                  <option value="Conjuration" ${schoolVal === 'Conjuration' ? 'selected' : ''}>Conjuration (Healing / Summoning)</option>
                  <option value="Divination" ${schoolVal === 'Divination' ? 'selected' : ''}>Divination</option>
                  <option value="Enchantment" ${schoolVal === 'Enchantment' ? 'selected' : ''}>Enchantment</option>
                  <option value="Evocation" ${schoolVal === 'Evocation' ? 'selected' : ''}>Evocation (Divine Wrath)</option>
                  <option value="Necromancy" ${schoolVal === 'Necromancy' ? 'selected' : ''}>Necromancy (Life / Death)</option>
                  <option value="Transmutation" ${schoolVal === 'Transmutation' ? 'selected' : ''}>Transmutation</option>
                </select>
              </div>
              <div class="flex flex-wrap items-center gap-1">
                ${pillsHtml}
              </div>
            </div>

            <div class="border border-slate-800 rounded-xl overflow-hidden bg-slate-950/40 shadow">
              <div class="bg-slate-900/80 px-4 py-2.5 text-xs font-bold text-amber-300 flex justify-between items-center border-b border-slate-800">
                <div class="flex items-center gap-2">
                  <span>✨</span>
                  <span class="uppercase tracking-wider">POOL: DAILY PREPARED DIVINE SPELLS</span>
                </div>
                <span class="text-[11px] text-slate-400 font-normal">✨ Cast directly or convert into ${spontMode === 'cure' ? '💚 Cure Wounds' : '💀 Inflict Wounds'}</span>
              </div>
              <div class="overflow-x-auto">
                <table class="w-full text-left text-xs">
                  <thead class="bg-slate-950 text-slate-400 text-[10px] uppercase font-bold border-b border-slate-800">
                    <tr>
                      <th class="py-2.5 px-3 w-12 text-center">Lvl</th>
                      <th class="py-2.5 px-3 min-w-[200px]">Spell Name</th>
                      <th class="py-2.5 px-3 w-28">School</th>
                      <th class="py-2.5 px-3 w-16 text-center">Action</th>
                      <th class="py-2.5 px-3 w-28">Range</th>
                      <th class="py-2.5 px-3 w-20 text-center">DC</th>
                      <th class="py-2.5 px-3">Effect & Description</th>
                      <th class="py-2.5 px-3 text-right pr-4 w-56">Actions</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-slate-800 font-medium">
                    ${totalRendered > 0 ? rowsHtml : `<tr><td colspan="8" class="py-8 text-center text-slate-400"><p class="text-xs">No divine spells match the current filters.</p></td></tr>`}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      `;
    }

    function setDivineFilterLevel(lvl) {
      window._divineSpellCurrentFilterLevel = (lvl !== 'all' && String(window._divineSpellCurrentFilterLevel) === String(lvl)) ? 'all' : lvl;
      const classesStatus = checkCharacterMagicClasses();
      renderDivineDisciplineView(classesStatus.hasDivine);
    }

    function openDivineSpellPickerForLevel(lvl, isDomainSlot = false) {
      window._spellPickerTargetPool = 'divine';
      window._spellPickerIsDomainSlot = Boolean(isDomainSlot);
      openSpellManeuverPickerModal('Spell', lvl);
    }

    function deleteDivineSpell(idx) {
      if (!character?.spellcasting?.divineSpells?.[idx]) return;
      const s = character.spellcasting.divineSpells[idx];
      if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
        CharStore.dispatch({
          type: 'spells/removeSpell',
          payload: { discipline: 'divine', index: idx },
          meta: { label: `Unprepare Divine Spell (${s.name})`, lightSpellRecompute: true }
        });
        renderAll({ skipRecompute: true });
      } else {
        character.spellcasting.divineSpells.splice(idx, 1);
        saveStateToStorage(true);
        renderAll();
      }
      showDiceTopToast({
        icon: '🗑️',
        title: 'Divine Spell Unprepared',
        breakdown: `"${s.name}" removed. ${s.isDomainSpell ? 'Domain' : 'Divine'} slot is now empty.`,
        total: 'Slot Empty'
      });
    }

    function castDivineSpellDirectly(spellIdx) {
      const s = character?.spellcasting?.divineSpells?.[spellIdx];
      if (!s) return;
      const name = s.name;
      const mm = getPreparedSpellMetamagicInfo(s);
      const lvl = mm.effectiveSlotLevel;
      const mmTag = mm.badges.length > 0 ? ` [${mm.badges.map(b => b.shortLabel).join(', ')}]` : '';
      const isDom = Boolean(s.isDomainSpell);
      const { cl: baseCl } = getDivineCasterInfo();
      const cl = getSpellEffectiveCl(s, baseCl);
      const dmgExpr = resolveSpellEffectiveFormula(s, cl);
      const spellsView = getSpellsView();
      const slot = spellsView?.slotsByLevelView?.divine?.[lvl] || character.spellcasting?.divineSlots?.find(sl => Number(sl.level) === lvl);
      const domDaily = slot ? (Number(slot.domainDaily) || 0) : 0;
      const domUsed = slot ? (Number(slot.domainUsed) || 0) : 0;
      const regDaily = slot ? (slot.regularDaily !== undefined ? Number(slot.regularDaily) : Math.max(0, (slot.daily || 0) - domDaily)) : 0;
      const regUsed = slot ? Math.max(0, (slot.used || 0) - domUsed) : 0;

      const canCast = slot && slot.used < slot.daily && (isDom ? domUsed < domDaily : regUsed < regDaily);
      if (!canCast) {
        showDiceTopToast({
          icon: '\u26A0\uFE0F',
          title: 'No Slots Remaining',
          breakdown: `No Level ${lvl} ${isDom ? 'Domain' : 'regular Divine'} spell slots remaining!`,
          total: '0 Slots'
        });
        return 'no_slots';
      }

      const mutSlot = character.spellcasting?.divineSlots?.find(sl => Number(sl.level) === lvl) || slot;
      const preCast = getSpellPreCastOptions(s, cl, mutSlot, lvl, {
        discipline: 'divine',
        spellIdx,
        level: lvl,
        isDomain: isDom
      });
      if (preCast && Array.isArray(preCast.options) && preCast.options.length > 0) {
        showSpellPreCastChoiceToast(preCast);
        return 'precast_choice';
      }

      const undoBase = (typeof CharStore !== 'undefined' && typeof CharStore.getHistoryCounts === 'function') ? CharStore.getHistoryCounts().undo : null;
      if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
        CharStore.dispatch({
          type: 'spells/castSpell',
          payload: {
            discipline: 'divine',
            index: spellIdx,
            spellIndex: spellIdx,
            instanceId: s.instanceId || undefined,
            spellId: s.id,
            spellName: name,
            spellLevel: lvl,
            level: lvl,
            isDomain: isDom,
            isDomainSpell: isDom,
            markPreparedCast: true,
            actionType: { ...s, action: mm.castAction || s.action },
            actionLabel: `${name}${mmTag}`
          },
          meta: { label: `Cast Divine Spell (${name}${mmTag})` }
        });
        const out = CharStore.getLastOutcome();
        if (!out || out.status !== 'spell_cast') return;
        if (typeof updateActionEconomyUI === 'function') updateActionEconomyUI();
        notifyIfActionOverused(out, `${name}${mmTag}`);
      } else {
        if (mutSlot) {
          mutSlot.used++;
          if (isDom) mutSlot.domainUsed = Math.min(domDaily, domUsed + 1);
        }
        saveStateToStorage(true);
        if (typeof consumeActionEconomy === 'function') consumeActionEconomy(s, name);
      }
      if (handleBuffSpellCast(s, cl, `Level ${lvl} ${isDom ? 'Domain' : 'Divine'} Slot Expended`, isDom ? '⚜️' : '✨', { undoToCount: undoBase })) {
        requestAnimationFrame(() => renderAll({ skipRecompute: true }));
        return;
      }
      renderAll({ skipRecompute: true });
      if (dmgExpr) {
        rollSpellOrManeuverFormula(dmgExpr, `${name} (Level ${lvl}${isDom ? ' Domain' : ''} • -1 Slot)`, s);
      } else {
        showDiceTopToast({
          icon: isDom ? '⚜️' : '✨',
          title: name,
          breakdown: `Level ${lvl} ${isDom ? 'Domain' : 'Divine'} Spell Slot Expended`,
          total: '-1 Slot',
        });
      }
    }

    function restoreAllDivineSlots() {
      if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
        CharStore.dispatch({
          type: 'spells/restoreAllSlots',
          payload: { discipline: 'divine' },
          meta: { label: 'Restore Divine Slots & Powers' }
        });
        renderAll({ skipRecompute: true });
      } else {
        (character?.spellcasting?.divineSlots || []).forEach(s => {
          s.used = 0;
          s.domainUsed = 0;
        });
        if (character?.spellcasting) {
          character.spellcasting.turnUndeadUsed = 0;
          character.spellcasting.domainPowerUses = {};
        }
        saveStateToStorage();
        renderAll();
      }
      showDiceTopToast({
        icon: '✨',
        title: 'Divine Slots & Domain Powers Restored',
        breakdown: 'All daily divine slots, domain slots, Turn Undead uses, and 1/day Domain powers refreshed.',
        total: 'Restored'
      });
    }

    // D&D 3.5e RAW Turn/Rebuke Undead & Elemental Turning Roller (PHB p. 159 + Glory/Sun/Extra Turning)
    function rollTurnUndeadCheck(poolId = 'undead', isGreaterTurning = false, skipSpend = false) {
      if (!character || typeof RuleEngine === 'undefined' || typeof RuleEngine.getTurnUndeadAndDomainPowers !== 'function') return;

      const info = RuleEngine.getTurnUndeadAndDomainPowers(character);
      const isRebuke = (typeof getDivineSpontaneousProfile === 'function')
        ? getDivineSpontaneousProfile(character).isRebuke
        : ((character.spellcasting?.energyChannel === 'negative') || (character.spellcasting?.clericSpontaneousMode === 'inflict'));
      let label = isRebuke ? 'Rebuke Undead' : 'Turn Undead';
      let maxUses = info.maxDailyTurns || 1;
      let used = Math.max(0, Number(character.spellcasting?.turnUndeadUsed) || 0);

      if (poolId !== 'undead') {
        const ep = (info.elementalTurningPools || []).find(p => p.id === poolId);
        if (!ep) return;
        label = `${ep.label} (${ep.domain} Domain)`;
        maxUses = ep.maxUses;
        used = Math.max(0, Number(character.spellcasting?.domainPowerUses?.[poolId]) || 0);
      }

      if (!skipSpend && used >= maxUses) {
        showDiceTopToast({
          icon: '⚠️',
          title: `No ${label} Uses Remaining`,
          breakdown: `All ${maxUses} daily uses of ${label} have been expended.`,
          total: '0 Left'
        });
        return;
      }

      if (!skipSpend) {
        if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
          CharStore.dispatch({
            type: 'spells/useTurnOrDomainPower',
            payload: {
              kind: poolId === 'undead' ? 'turn' : 'domain',
              id: poolId,
              poolId,
              isTurnUndead: poolId === 'undead',
              maxUses
            },
            meta: { label: `Use ${label}` }
          });
          const out = CharStore.getLastOutcome();
          if (!out || out.status !== 'power_used') return;
        } else {
          if (!character.spellcasting) character.spellcasting = {};
          if (!character.spellcasting.domainPowerUses) character.spellcasting.domainPowerUses = {};
          if (poolId === 'undead') {
            character.spellcasting.turnUndeadUsed = used + 1;
          } else {
            character.spellcasting.domainPowerUses[poolId] = used + 1;
          }
          saveStateToStorage(true);
        }
      }
      if (typeof consumeActionEconomy === 'function') consumeActionEconomy('standard', label);
      renderAll();

      // Roll Turning Check (1d20 + CHA + Glory + Knowledge Religion Synergy) & Turning Damage (2d6/3d6 + Cleric Lvl + CHA)
      const d20 = Math.floor(Math.random() * 20) + 1;
      const checkMod = info.chaMod + info.turningCheckBonus;
      const checkTotal = d20 + checkMod;

      // PHB Table 8-9: Turning Undead Max Hit Dice Affected
      let maxHdOffset = -4;
      if (checkTotal <= 0) maxHdOffset = -4;
      else if (checkTotal <= 3) maxHdOffset = -3;
      else if (checkTotal <= 6) maxHdOffset = -2;
      else if (checkTotal <= 9) maxHdOffset = -1;
      else if (checkTotal <= 12) maxHdOffset = 0;
      else if (checkTotal <= 15) maxHdOffset = 1;
      else if (checkTotal <= 18) maxHdOffset = 2;
      else if (checkTotal <= 21) maxHdOffset = 3;
      else maxHdOffset = 4;
      const maxHdAffected = Math.max(1, info.effectiveTurningLevel + maxHdOffset);

      const diceCount = 2 + (info.turningDamageDiceBonus || 0);
      let dmgRolls = [];
      let dmgDiceSum = 0;
      for (let i = 0; i < diceCount; i++) {
        const r = Math.floor(Math.random() * 6) + 1;
        dmgRolls.push(r);
        dmgDiceSum += r;
      }
      const totalHdTurned = Math.max(1, dmgDiceSum + info.effectiveTurningLevel + info.chaMod);
      const destroyThreshold = Math.floor(info.effectiveTurningLevel / 2);
      const greaterNote = isGreaterTurning
        ? ' • ☀️ GREATER TURNING: All turned undead are DESTROYED instead!'
        : (destroyThreshold >= 1 ? ` • Destroy/Command if ≤ ${destroyThreshold} HD` : '');
      const remainingAfter = skipSpend ? Math.max(0, maxUses - used) : Math.max(0, maxUses - used - 1);

      showDiceTopToast({
        icon: isGreaterTurning ? '☀️' : (isRebuke ? '💀' : '✨'),
        title: `${isGreaterTurning ? 'Greater Turning (Sun Domain)' : label} (${remainingAfter}/${maxUses} Left)`,
        breakdown: `Turning Check: 1d20(${d20}) ${checkMod >= 0 ? '+' : ''}${checkMod} = ${checkTotal} ➔ Max Creature HD: ${maxHdAffected} HD • Turning Damage: ${diceCount}d6([${dmgRolls.join('+')}])+${info.effectiveTurningLevel + info.chaMod} = ${totalHdTurned} Total HD${greaterNote}`,
        total: `${totalHdTurned} HD (Max ${maxHdAffected} HD)`
      });
    }
    window.rollTurnUndeadCheck = rollTurnUndeadCheck;

    // Activate 1/day Cleric Domain Granted Power (Strength, Protection, Destruction, Charm, Travel, Luck, Death/Repose, Sun, Nobility, Animal, Community)
    function activateClericDomainPower(powerId) {
      if (!character || typeof RuleEngine === 'undefined' || typeof RuleEngine.getTurnUndeadAndDomainPowers !== 'function') return;

      const info = RuleEngine.getTurnUndeadAndDomainPowers(character);
      const pw = (info.activeDomainPowers || []).find(p => p.id === powerId);
      if (!pw) return;

      const used = Math.max(0, Number(character.spellcasting?.domainPowerUses?.[pw.id]) || 0);
      if (used >= pw.maxUses) {
        showDiceTopToast({
          icon: '⚠️',
          title: `${pw.name} Expended`,
          breakdown: `No daily uses remaining for ${pw.name} (${pw.domain} Domain).`,
          total: '0 Left'
        });
        return;
      }

      if (pw.kind === 'greater_turning') {
        const turnUsedNow = Math.max(0, Number(character.spellcasting?.turnUndeadUsed) || 0);
        const maxTurnUses = info.maxDailyTurns || 1;
        if (turnUsedNow >= maxTurnUses) {
          showDiceTopToast({
            icon: '⚠️',
            title: 'No Turn Undead Uses Remaining',
            breakdown: 'Greater Turning requires an available daily Turn Undead attempt.',
            total: '0 Left'
          });
          return;
        }
        if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
          CharStore.dispatch({
            type: 'spells/useTurnOrDomainPower',
            payload: {
              kind: 'domain',
              id: pw.id,
              powerId: pw.id,
              maxUses: pw.maxUses,
              consumeTurnUndead: true,
              maxTurnUses: maxTurnUses
            },
            meta: { label: `Use ${pw.name}` }
          });
          const out = CharStore.getLastOutcome();
          if (!out || out.status !== 'power_used') return;
        } else {
          if (!character.spellcasting) character.spellcasting = {};
          if (!character.spellcasting.domainPowerUses) character.spellcasting.domainPowerUses = {};
          character.spellcasting.domainPowerUses[pw.id] = used + 1;
          character.spellcasting.turnUndeadUsed = turnUsedNow + 1;
          saveStateToStorage(true);
        }
        rollTurnUndeadCheck('undead', true, true);
        return;
      }

      if (typeof consumeActionEconomy === 'function') consumeActionEconomy(pw.actionType, pw.name);

      if (pw.kind === 'buff') {
        const buffObj = {
          id: pw.id,
          schemaVersion: 3,
          name: `${pw.name} (${pw.domain} Domain)`,
          active: true,
          source: 'Domain',
          casterLevel: info.domainCasterLvl,
          cl: info.domainCasterLvl,
          duration: pw.durationText,
          durationText: pw.durationText,
          initialDuration: pw.durationText,
          effects: Array.isArray(pw.effects) ? JSON.parse(JSON.stringify(pw.effects)) : [],
          ruleFlags: pw.ruleFlags ? JSON.parse(JSON.stringify(pw.ruleFlags)) : {},
          summary: pw.summary,
          description: `${pw.summary} (${pw.durationText})`
        };
        if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
          CharStore.dispatch({
            type: 'spells/useTurnOrDomainPower',
            payload: { kind: 'domain', id: pw.id, powerId: pw.id, maxUses: pw.maxUses, buffEntry: buffObj, buffPayload: buffObj },
            meta: { label: `Activate Domain Power (${pw.name})` }
          });
          const out = CharStore.getLastOutcome();
          if (!out || out.status !== 'power_used') return;
        } else {
          if (!character.spellcasting) character.spellcasting = {};
          if (!character.spellcasting.domainPowerUses) character.spellcasting.domainPowerUses = {};
          character.spellcasting.domainPowerUses[pw.id] = used + 1;
          if (!Array.isArray(character.buffs)) character.buffs = [];
          const existingIdx = character.buffs.findIndex(b => b && (b.id === pw.id || b.name === buffObj.name));
          if (existingIdx !== -1) character.buffs[existingIdx] = buffObj;
          else character.buffs.push(buffObj);
          saveStateToStorage(true);
        }
        renderAll({ skipRecompute: Boolean(typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') });
        showDiceTopToast({
          icon: pw.icon || '⚜️',
          title: `${pw.name} (${pw.domain} Domain) Activated`,
          breakdown: `${pw.summary} • Duration: ${pw.durationText} • ${pw.maxUses - used - 1}/${pw.maxUses} Left`,
          total: 'Buff Active'
        });
        return;
      }

      if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
        CharStore.dispatch({
          type: 'spells/useTurnOrDomainPower',
          payload: { kind: 'domain', id: pw.id, powerId: pw.id, maxUses: pw.maxUses },
          meta: { label: `Activate Domain Power (${pw.name})` }
        });
        const out = CharStore.getLastOutcome();
        if (!out || out.status !== 'power_used') return;
        renderAll({ skipRecompute: true });
      } else {
        if (!character.spellcasting) character.spellcasting = {};
        if (!character.spellcasting.domainPowerUses) character.spellcasting.domainPowerUses = {};
        character.spellcasting.domainPowerUses[pw.id] = used + 1;
        saveStateToStorage(true);
        renderAll();
      }

      if (pw.kind === 'roll' && pw.formula) {
        rollSpellOrManeuverFormula(
          pw.formula,
          `${pw.name} (${pw.domain} Domain • If Total ≥ Target Current HP, Target Dies)`,
          { name: pw.name, effectType: 'damage' }
        );
        return;
      }

      showDiceTopToast({
        icon: pw.icon || '⚜️',
        title: `${pw.name} (${pw.domain} Domain)`,
        breakdown: `${pw.summary} • ${pw.maxUses - used - 1}/${pw.maxUses} Left`,
        total: 'Activated'
      });
    }
    window.activateClericDomainPower = activateClericDomainPower;

    function getCasterInfo() {
      const classesStatus = checkCharacterMagicClasses();
      const isWarlockBoon = isDisciplineHomebrew('warlock', character);
      const isSpontBoon = isDisciplineHomebrew('spontaneous', character);
      const sorcLvls = getMagicDisciplineClassLevels(character).spontaneous;
      const defaultSpontClass = isWarlockBoon && sorcLvls === 0
        ? 'Warlock (Homebrew)'
        : (isSpontBoon && sorcLvls === 0 ? 'Sorcerer (Homebrew)' : 'Sorcerer');
      const primaryClass = character?.spellcasting?.primaryClass || (classesStatus.hasSpontaneous ? defaultSpontClass : (character?.isNpc ? 'Sorcerer' : ''));
      let statKey = 'CHA';
      if (['Wizard', 'Artificer'].includes(primaryClass)) statKey = 'INT';
      else if (['Cleric', 'Druid', 'Favored Soul'].includes(primaryClass)) statKey = 'WIS';
      else if (character?.spellcasting?.statName) statKey = character.spellcasting.statName;
      else if (character?.spellcasting?.ability) statKey = character.spellcasting.ability.toUpperCase();

      const statVal = character?.stats?.[statKey]?.value ?? character?.abilities?.[statKey.toLowerCase()] ?? 10;
      const statMod = character?.stats?.[statKey]?.mod ?? Math.floor((statVal - 10) / 2);
      const rawClMode = character?.settings?.clMode || 'Class Level';
      const clMode = isSpontBoon
        ? (isWarlockBoon ? 'Warlock Boon (CL = Char Lvl)' : 'Character Level (Homebrew)')
        : rawClMode;
      const prog = character?.levelProgression || [];
      const activeLevels = prog.filter(p => p.active !== false).length || Number(character?.level) || 0;
      
      let cl = 0;
      if (character?.isNpc && (character?.spellcasting?.cl !== undefined || character?.spellcasting?.caster_level !== undefined)) {
        cl = Number(character.spellcasting.cl ?? character.spellcasting.caster_level) || 0;
      } else if (isSpontBoon) {
        const rawCl = character?.spellcasting?.caster_level ?? character?.spellcasting?.cl ?? sorcLvls;
        cl = Math.max(Number(rawCl) || 1, sorcLvls, activeLevels, 1);
      } else if (sorcLvls > 0) {
        cl = sorcLvls;
      } else if (classesStatus.hasSpontaneous) {
        cl = 1;
      }

      const hasClass = classesStatus.hasSpontaneous || (character?.isNpc && Boolean(character?.spellcasting?.cl || character?.spellcasting?.slots?.length || character?.spellcasting?.knownSpells?.length || character?.spells?.length));

      return { primaryClass, statKey, statVal, statMod, cl, clMode, hasClass, sorcLvls, isSpontBoon };
    }

    function getSpellDc(spellLevel, discipline = 'spontaneous') {
      const lvl = Number(spellLevel) || 0;
      const disc = (discipline === 'prepared' || discipline === 'divine') ? discipline : 'spontaneous';
      const view = typeof getSpellsView === 'function' ? getSpellsView() : null;
      const base = Number(view?.casterStatsView?.[disc]?.baseSaveDc);
      if (Number.isFinite(base)) return base + lvl;
      const info = disc === 'prepared'
        ? (typeof getPreparedCasterInfo === 'function' ? getPreparedCasterInfo() : { statMod: 0 })
        : (disc === 'divine'
          ? (typeof getDivineCasterInfo === 'function' ? getDivineCasterInfo() : { statMod: 0 })
          : getCasterInfo());
      return 10 + lvl + (Number(info?.statMod) || 0);
    }

    function getPreparedSpellMetamagicInfo(spell) {
      if (typeof RuleEngine !== 'undefined' && typeof RuleEngine.resolveMetamagic === 'function') {
        return RuleEngine.resolveMetamagic(spell, character);
      }
      const baseLevel = Math.max(0, Number(spell?.level ?? 0) || 0);
      return {
        baseLevel,
        effectiveSlotLevel: baseLevel,
        effectiveSpellLevel: baseLevel,
        totalSlotAdj: 0,
        saveDcDelta: 0,
        castAction: spell?.action || 'Standard Action',
        damageMode: 'normal',
        badges: [],
        transforms: [],
        exceedsMaxLevel: false,
        hasDuplicateFeat: false,
        invalidReasons: [],
        isValid: true
      };
    }

    function buildMetamagicBadgesHtml(mm) {
      if (!mm || !Array.isArray(mm.badges) || mm.badges.length === 0) return '';
      const baseChip = mm.effectiveSlotLevel !== mm.baseLevel
        ? `<span class="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-900/90 text-slate-400 border border-slate-700/80 shrink-0" title="Original Base Spell Level ${mm.baseLevel}">Base L${mm.baseLevel}</span>`
        : '';
      const chips = mm.badges.map(b => {
        const cls = b.invalid
          ? 'bg-rose-950/90 text-rose-300 border-rose-700/80'
          : 'bg-purple-950/80 text-purple-200 border-purple-600/70';
        const tip = b.invalid
          ? `Invalid Metamagic: Character no longer owns ${b.shortLabel}`
          : `${b.badgeText}${b.transform === 'heighten' ? ' (Raises Save DC)' : ''}`;
        return `<span class="text-[10px] font-bold font-mono px-1.5 py-0.5 rounded border ${cls} shrink-0" title="${UI.escapeAttr(tip)}">✨ ${UI.escapeHtml(b.badgeText)}</span>`;
      }).join('');
      return `${baseChip}${chips}`;
    }

    function buildMetamagicEditBtnHtml(discipline, spell, idx) {
      const owned = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getOwnedMetamagicFeats === 'function')
        ? RuleEngine.getOwnedMetamagicFeats(character)
        : [];
      const hasAny = owned.length > 0 || (Array.isArray(spell?.metamagic) && spell.metamagic.length > 0);
      if (!hasAny) return '';
      const active = Array.isArray(spell?.metamagic) && spell.metamagic.length > 0;
      const cls = active
        ? 'text-purple-300 hover:text-purple-100 bg-purple-950/70 border-purple-600/70'
        : 'text-slate-400 hover:text-purple-300 bg-slate-900/70 border-slate-700/70';
      return `<button type="button" data-action="spells:edit-metamagic" data-discipline="${UI.escapeAttr(discipline)}" data-idx="${idx}" data-instance-id="${UI.escapeAttr(spell?.instanceId || '')}" class="w-6 h-6 inline-flex items-center justify-center rounded border text-xs transition cursor-pointer shrink-0 ${cls}" title="Configure Metamagic Feats">✨</button>`;
    }

    function openPreparedMetamagicModal(discipline, idx, instanceId = '', modalOpts = {}) {
      const disc = discipline === 'divine' ? 'divine' : 'prepared';
      const isPrepareMode = modalOpts && modalOpts.mode === 'prepare' && modalOpts.spellbookEntry;
      const list = disc === 'divine' ? (character?.spellcasting?.divineSpells || []) : (character?.spellcasting?.preparedSpells || []);
      let resolvedIdx = Number(idx);
      if (!isPrepareMode && instanceId) {
        const byId = list.findIndex(s => s && s.instanceId === instanceId);
        if (byId >= 0) resolvedIdx = byId;
      }
      const spell = isPrepareMode ? modalOpts.spellbookEntry : list[resolvedIdx];
      if (!spell) return;

      const ownedFeats = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getOwnedMetamagicFeats === 'function')
        ? RuleEngine.getOwnedMetamagicFeats(character)
        : [];
      const existingMap = new Map((!isPrepareMode && Array.isArray(spell.metamagic) ? spell.metamagic : []).map(m => [String(m.featId || m.id || ''), m]));
      const baseLevel = Math.max(0, Number(spell.level) || 0);

      const existing = document.getElementById('preparedMetamagicModal');
      if (existing) existing.remove();

      const overlay = document.createElement('div');
      overlay.id = 'preparedMetamagicModal';
      overlay.setAttribute('role', 'dialog');
      overlay.setAttribute('aria-modal', 'true');
      overlay.setAttribute('data-calm-modal', '1');
      overlay.className = 'fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4';
      overlay.dataset.mode = isPrepareMode ? 'prepare' : 'edit';
      overlay.dataset.discipline = disc;
      overlay.dataset.idx = String(resolvedIdx);
      overlay.dataset.instanceId = String(spell.instanceId || '');
      overlay.dataset.entryId = isPrepareMode ? String(spell.entryId || '') : '';

      const featRowsHtml = ownedFeats.length > 0
        ? ownedFeats.map(f => {
          const cur = existingMap.get(f.featId);
          const checked = Boolean(cur);
          const htVal = cur && cur.heightenTo ? Number(cur.heightenTo) : Math.min(9, baseLevel + 1);
          let heightenSelectHtml = '';
          if (f.variableSlot && baseLevel < 9) {
            const opts = [];
            for (let l = baseLevel + 1; l <= 9; l++) {
              opts.push(`<option value="${l}"${l === htVal ? ' selected' : ''}>Level ${l} (+${l - baseLevel} Slot, +${l - baseLevel} DC)</option>`);
            }
            heightenSelectHtml = `<select data-mm-heighten="${UI.escapeAttr(f.featId)}" data-action="spells:metamagic-modal-refresh" class="ml-2 bg-slate-950 border border-slate-700 rounded px-2 py-1 text-xs text-purple-200">${opts.join('')}</select>`;
          }
          const adjLabel = f.variableSlot ? 'Variable Slot' : `+${f.slotAdj} Slot`;
          return `
            <label class="flex items-center justify-between gap-2 p-2 rounded-lg bg-slate-900/80 border border-slate-800 hover:border-purple-500 cursor-pointer">
              <div class="flex items-center gap-2 min-w-0">
                <input type="checkbox" data-mm-feat="${UI.escapeAttr(f.featId)}" data-action="spells:metamagic-modal-refresh" ${checked ? 'checked' : ''} class="rounded border-slate-600 text-purple-300" />
                <span class="text-xs font-bold text-white truncate">${UI.escapeHtml(f.name)}</span>
                <span class="text-[10px] font-mono text-purple-300 shrink-0">(${UI.escapeHtml(adjLabel)})</span>
              </div>
              ${heightenSelectHtml}
            </label>
          `;
        }).join('')
        : `<p class="text-xs text-slate-400 py-3">No metamagic feats owned. Add metamagic feats (e.g. Empower Spell, Quicken Spell, Heighten Spell) in the Feats tab.</p>`;

      overlay.innerHTML = `
        <div class="calm-modal-card bg-dndCard border border-purple-700/60 rounded-xl shadow-2xl w-full max-w-md overflow-hidden">
          <div class="calm-modal-head px-4 py-3 border-b border-slate-800 flex items-center justify-between">
            <div>
              <h3 class="calm-modal-title text-sm font-bold text-white">✨ Metamagic — ${UI.escapeHtml(spell.name)}</h3>
              <p class="calm-modal-sub text-[11px] text-slate-400">Base Level ${baseLevel} • ${UI.escapeHtml(disc === 'divine' ? 'Divine' : 'Prepared')}</p>
            </div>
            <button type="button" data-action="spells:metamagic-modal-close" class="calm-modal-close text-slate-400 hover:text-white text-sm px-2 py-1 cursor-pointer">✕</button>
          </div>
          <div class="calm-modal-body p-4 space-y-2 max-h-72 overflow-y-auto">
            ${featRowsHtml}
          </div>
          <div id="preparedMetamagicPreview" class="px-4 py-2.5 bg-slate-950/80 border-t border-slate-800 text-xs font-mono text-slate-300"></div>
          <div class="calm-modal-foot px-4 py-3 border-t border-slate-800 flex items-center justify-end gap-2">
            <button type="button" data-action="spells:metamagic-modal-close" class="calm-modal-btn-secondary px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer">${ownedFeats.length > 0 ? 'Cancel' : 'Close'}</button>
            ${ownedFeats.length > 0 ? '<button type="button" data-action="spells:metamagic-modal-apply" class="calm-modal-btn-primary px-3 py-1.5 rounded-lg text-xs font-bold bg-purple-700 hover:bg-purple-600 text-white cursor-pointer">Apply Metamagic</button>' : ''}
          </div>
        </div>
      `;
      document.body.appendChild(overlay);
      refreshPreparedMetamagicModalPreview();
    }

    function collectPreparedMetamagicModalSelection() {
      const modal = document.getElementById('preparedMetamagicModal');
      if (!modal) return [];
      const selected = [];
      modal.querySelectorAll('input[data-mm-feat]:checked').forEach(inp => {
        const featId = inp.dataset.mmFeat;
        if (!featId) return;
        const item = { featId };
        const htSel = modal.querySelector(`select[data-mm-heighten="${CSS.escape(featId)}"]`);
        if (htSel) item.heightenTo = Number(htSel.value);
        selected.push(item);
      });
      return selected;
    }

    function refreshPreparedMetamagicModalPreview() {
      const modal = document.getElementById('preparedMetamagicModal');
      const prevEl = document.getElementById('preparedMetamagicPreview');
      if (!modal || !prevEl) return;
      const disc = modal.dataset.discipline === 'divine' ? 'divine' : 'prepared';
      const isPrepareMode = modal.dataset.mode === 'prepare';
      const spell = isPrepareMode
        ? (character?.spellcasting?.spellbook || []).find(e => e && e.entryId === modal.dataset.entryId)
        : (disc === 'divine' ? (character?.spellcasting?.divineSpells || []) : (character?.spellcasting?.preparedSpells || []))[Number(modal.dataset.idx)];
      if (!spell) return;
      const sel = collectPreparedMetamagicModalSelection();
      const mm = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.resolveMetamagic === 'function')
        ? RuleEngine.resolveMetamagic(spell, character, { metamagicOverride: sel })
        : null;
      if (!mm) return;
      const baseDc = getSpellDc(mm.baseLevel, disc);
      const effDc = getSpellDc(mm.effectiveSpellLevel, disc);
      const maxLvlCfg = Number(RuleEngine?.rulesets?.dnd35?.metamagicRules?.maxSpellLevel) || 9;
      const warn = mm.exceedsMaxLevel
        ? `<div class="text-rose-400 font-bold mt-1">⚠️ Slot Level ${mm.effectiveSlotLevel} exceeds Level ${maxLvlCfg} maximum!</div>`
        : '';
      prevEl.innerHTML = `Slot: <strong class="text-purple-300">L${mm.baseLevel} → L${mm.effectiveSlotLevel}</strong> • Save DC: <strong class="text-emerald-300">${baseDc}${effDc !== baseDc ? ` → ${effDc}` : ''}</strong> • Action: <strong class="text-amber-300">${UI.escapeHtml(mm.castAction)}</strong>${warn}`;
    }

    function applyPreparedMetamagicModal() {
      const modal = document.getElementById('preparedMetamagicModal');
      if (!modal) return;
      const disc = modal.dataset.discipline === 'divine' ? 'divine' : 'prepared';
      const isPrepareMode = modal.dataset.mode === 'prepare';
      const metamagic = collectPreparedMetamagicModalSelection();
      if (isPrepareMode) {
        const entryId = modal.dataset.entryId || '';
        modal.remove();
        prepareSpellFromSpellbook(entryId, metamagic);
        return;
      }
      const idx = Number(modal.dataset.idx);
      const instanceId = modal.dataset.instanceId || undefined;
      if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
        CharStore.dispatch({
          type: 'spells/setPreparedMetamagic',
          payload: { discipline: disc, index: idx, instanceId, metamagic },
          meta: { label: 'Update Prepared Spell Metamagic' }
        });
        const out = CharStore.getLastOutcome();
        if (!out || out.status !== 'metamagic_updated') {
          const msg = out?.reason || 'Cannot apply selected metamagic feats.';
          if (typeof showDiceTopToast === 'function') {
            showDiceTopToast({ icon: '⚠️', title: 'Metamagic Rejected', breakdown: msg, total: 'Blocked' });
          }
          return;
        }
        modal.remove();
        renderAll({ skipRecompute: true });
      }
    }

    function getSpellRowSaveDc(spell, spellLevel, discipline = 'spontaneous', spellIdx = -1) {
      const mm = getPreparedSpellMetamagicInfo(spell);
      const effSpellLvl = Number(mm?.effectiveSpellLevel ?? spell?.level ?? spellLevel) || 0;
      const disc = (discipline === 'prepared' || discipline === 'divine') ? discipline : 'spontaneous';
      const view = typeof getSpellsView === 'function' ? getSpellsView() : null;
      const listKey = disc === 'prepared' ? 'preparedSpells' : (disc === 'divine' ? 'divineSpells' : 'knownSpells');
      const viewList = view?.spellsByLevelView?.[listKey] || [];
      let enriched = null;
      if (spell?.instanceId) {
        enriched = viewList.find(s => s && s.instanceId === spell.instanceId);
      }
      if (!enriched && spellIdx >= 0 && viewList[spellIdx]) {
        enriched = viewList[spellIdx];
      }
      if (!enriched) {
        const nameKey = String(spell?.name || '').toLowerCase().trim();
        enriched = viewList.find(s => s
          && Number(s.level) === (Number(spell?.level) || 0)
          && String(s.name || '').toLowerCase().trim() === nameKey);
      }
      if (enriched && Number.isFinite(Number(enriched.saveDc))) return Number(enriched.saveDc);
      return getSpellDc(effSpellLvl, disc);
    }

    function getSpellLevelTheme(spellLevel) {
      const lvl = Number(spellLevel) || 0;
      switch (lvl) {
        case 0:
          return {
            text: 'text-teal-300',
            badge: 'bg-teal-950/90 text-teal-300 border-teal-700/80',
            borderLeft: 'border-l-teal-500',
            headerGradient: 'from-teal-950/80 via-slate-900/90 to-transparent',
            border: 'border-teal-500/40',
            dot: 'bg-teal-400 shadow-[0_0_8px_rgba(45,212,191,0.6)]',
            slotBadgeActive: 'bg-teal-950 text-teal-300 border border-teal-700/60',
            rowBg: 'bg-teal-950/10'
          };
        case 1:
          return {
            text: 'text-sky-300',
            badge: 'bg-sky-950/90 text-sky-300 border-sky-700/80',
            borderLeft: 'border-l-sky-500',
            headerGradient: 'from-sky-950/80 via-slate-900/90 to-transparent',
            border: 'border-sky-500/40',
            dot: 'bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.6)]',
            slotBadgeActive: 'bg-sky-950 text-sky-300 border border-sky-700/60',
            rowBg: 'bg-sky-950/10'
          };
        case 2:
          return {
            text: 'text-indigo-300',
            badge: 'bg-indigo-950/90 text-indigo-300 border-indigo-700/80',
            borderLeft: 'border-l-indigo-500',
            headerGradient: 'from-indigo-950/80 via-slate-900/90 to-transparent',
            border: 'border-indigo-500/40',
            dot: 'bg-indigo-400 shadow-[0_0_8px_rgba(129,140,248,0.6)]',
            slotBadgeActive: 'bg-indigo-950 text-indigo-300 border border-indigo-700/60',
            rowBg: 'bg-indigo-950/10'
          };
        case 3:
          return {
            text: 'text-purple-300',
            badge: 'bg-purple-950/90 text-purple-300 border-purple-700/80',
            borderLeft: 'border-l-purple-500',
            headerGradient: 'from-purple-950/80 via-slate-900/90 to-transparent',
            border: 'border-purple-500/40',
            dot: 'bg-purple-400 shadow-[0_0_8px_rgba(192,132,252,0.6)]',
            slotBadgeActive: 'bg-purple-950 text-purple-300 border border-purple-700/60',
            rowBg: 'bg-purple-950/10'
          };
        case 4:
          return {
            text: 'text-fuchsia-300',
            badge: 'bg-fuchsia-950/90 text-fuchsia-300 border-fuchsia-700/80',
            borderLeft: 'border-l-fuchsia-500',
            headerGradient: 'from-fuchsia-950/80 via-slate-900/90 to-transparent',
            border: 'border-fuchsia-500/40',
            dot: 'bg-fuchsia-400 shadow-[0_0_8px_rgba(232,121,249,0.6)]',
            slotBadgeActive: 'bg-fuchsia-950 text-fuchsia-300 border border-fuchsia-700/60',
            rowBg: 'bg-fuchsia-950/10'
          };
        case 5:
          return {
            text: 'text-rose-300',
            badge: 'bg-rose-950/90 text-rose-300 border-rose-700/80',
            borderLeft: 'border-l-rose-500',
            headerGradient: 'from-rose-950/80 via-slate-900/90 to-transparent',
            border: 'border-rose-500/40',
            dot: 'bg-rose-400 shadow-[0_0_8px_rgba(251,113,133,0.6)]',
            slotBadgeActive: 'bg-rose-950 text-rose-300 border border-rose-700/60',
            rowBg: 'bg-rose-950/10'
          };
        case 6:
          return {
            text: 'text-amber-300',
            badge: 'bg-amber-950/90 text-amber-300 border-amber-700/80',
            borderLeft: 'border-l-amber-500',
            headerGradient: 'from-amber-950/80 via-slate-900/90 to-transparent',
            border: 'border-amber-500/40',
            dot: 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.6)]',
            slotBadgeActive: 'bg-amber-950 text-amber-300 border border-amber-700/60',
            rowBg: 'bg-amber-950/10'
          };
        case 7:
          return {
            text: 'text-emerald-300',
            badge: 'bg-emerald-950/90 text-emerald-300 border-emerald-700/80',
            borderLeft: 'border-l-emerald-500',
            headerGradient: 'from-emerald-950/80 via-slate-900/90 to-transparent',
            border: 'border-emerald-500/40',
            dot: 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.6)]',
            slotBadgeActive: 'bg-emerald-950 text-emerald-300 border border-emerald-700/60',
            rowBg: 'bg-emerald-950/10'
          };
        case 8:
          return {
            text: 'text-cyan-300',
            badge: 'bg-cyan-950/90 text-cyan-300 border-cyan-700/80',
            borderLeft: 'border-l-cyan-500',
            headerGradient: 'from-cyan-950/80 via-slate-900/90 to-transparent',
            border: 'border-cyan-500/40',
            dot: 'bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.6)]',
            slotBadgeActive: 'bg-cyan-950 text-cyan-300 border border-cyan-700/60',
            rowBg: 'bg-cyan-950/10'
          };
        default:
          return {
            text: 'text-yellow-300',
            badge: 'bg-yellow-950/95 text-yellow-300 border-yellow-500/80 font-black',
            borderLeft: 'border-l-yellow-400',
            headerGradient: 'from-yellow-950/90 via-purple-950/60 to-transparent',
            border: 'border-yellow-500/40',
            dot: 'bg-yellow-400 shadow-[0_0_10px_rgba(250,204,21,0.8)]',
            slotBadgeActive: 'bg-yellow-950 text-yellow-300 border border-yellow-600/70',
            rowBg: 'bg-yellow-950/15'
          };
      }
    }

    function getInitiatorInfo() {
      const classesStatus = checkCharacterMagicClasses();
      const prog = character?.levelProgression || [];
      const activeRows = prog.filter(p => p.active !== false);
      let martialLvls = 0;
      let otherLvls = 0;
      let adeptClass = null;

      const MANEUVER_ADEPT_CLASSES = ['warblade', 'swordsage', 'crusader', 'bloodclaw master', 'deepstone sentinel', 'eternal blade', 'jade phoenix mage', 'master of nine', 'ruby knight vindicator', 'shadow sun ninja'];
      const _assignAdeptClass = (rawCls, lvlCount = 1) => {
        const c = String(rawCls || '').toLowerCase();
        if (!c || !MANEUVER_ADEPT_CLASSES.some(k => c.includes(k))) return false;
        martialLvls += lvlCount;
        if (c.includes('swordsage')) adeptClass = 'Swordsage';
        else if (c.includes('crusader') || c.includes('ruby knight')) adeptClass = 'Crusader';
        else if (c.includes('warblade')) adeptClass = 'Warblade';
        else if (!adeptClass) adeptClass = String(rawCls) || 'Martial Adept';
        return true;
      };
      if (activeRows.length > 0) {
        activeRows.forEach(p => {
          if (!_assignAdeptClass(p.className || p.class || '', 1)) otherLvls++;
        });
      } else if (character?.classLevels && typeof character.classLevels === 'object') {
        Object.entries(character.classLevels).forEach(([clsName, rawLvl]) => {
          const n = Math.max(0, Number(rawLvl) || 0);
          if (n > 0 && !_assignAdeptClass(clsName, n)) otherLvls += n;
        });
      }

      if (!adeptClass && typeof character?.classes === 'string') {
        const cStr = character.classes.toLowerCase();
        if (cStr.includes('swordsage')) adeptClass = 'Swordsage';
        else if (cStr.includes('crusader')) adeptClass = 'Crusader';
        else if (cStr.includes('warblade')) adeptClass = 'Warblade';
      }

      const { martialStudyCount, martialStanceCount } = countCharacterMartialFeats(character);
      const dmReadiedBonus = Number(character?.tomeOfBattle?.dmReadiedBonus) || 0;
      const dmKnownBonus = Number(character?.tomeOfBattle?.dmKnownBonus) || 0;
      const dmStanceBonus = Number(character?.tomeOfBattle?.dmStanceBonus) || 0;
      const hasMartialFeatOrBoon = martialStudyCount > 0 || martialStanceCount > 0 || dmReadiedBonus > 0 || dmKnownBonus > 0 || dmStanceBonus > 0;

      if (!adeptClass && !classesStatus.hasMartial && !hasMartialFeatOrBoon) {
        return {
          adeptClass: 'No Martial Adept Class',
          martialLvls: 0,
          otherLvls: activeRows.length,
          il: 0,
          maxManeuverLvl: 0,
          maxReadied: 0,
          maxKnownManeuvers: 0,
          maxKnownStances: 0,
          hasClass: false
        };
      }

      if (!adeptClass) {
        adeptClass = (martialStudyCount > 0 || martialStanceCount > 0) ? 'Martial Study / Stance' : 'Martial Adept (Homebrew)';
      }

      const isMartialBoon = isDisciplineHomebrew('martial', character);
      const activeCharLvl = activeRows.length || Number(character?.level) || 1;
      const computedIl = isMartialBoon
        ? Math.max(1, activeCharLvl)
        : (martialLvls > 0
          ? (martialLvls + Math.floor(otherLvls / 2))
          : Math.max(1, Math.floor(activeCharLvl / 2)));
      const storedIl = Number(character?.tomeOfBattle?.initiatorLevel) || 0;
      const il = character?.isNpc ? Math.max(storedIl, computedIl, 1) : Math.max(computedIl, 1);

      const rawMaxManeuverLvl = Math.min(9, Math.max(1, Math.ceil(il / 2)));
      const readiedList = character?.tomeOfBattle?.readiedManeuvers || [];

      let baseReadied = 0;
      let baseKnownManeuvers = 0;
      let baseKnownStances = 0;

      const effMartialLvls = (martialLvls > 0) ? martialLvls : (isMartialBoon ? il : 0);
      if (effMartialLvls > 0) {
        if (adeptClass === 'Swordsage') {
          baseKnownManeuvers = 5 + effMartialLvls;
          baseReadied = effMartialLvls >= 20 ? 10 : (effMartialLvls >= 18 ? 9 : (effMartialLvls >= 15 ? 8 : (effMartialLvls >= 12 ? 7 : (effMartialLvls >= 8 ? 6 : (effMartialLvls >= 4 ? 5 : 4)))));
          baseKnownStances = effMartialLvls >= 20 ? 6 : (effMartialLvls >= 14 ? 5 : (effMartialLvls >= 9 ? 4 : (effMartialLvls >= 5 ? 3 : (effMartialLvls >= 2 ? 2 : 1))));
        } else if (adeptClass === 'Crusader') {
          baseKnownManeuvers = 5 + Math.floor((effMartialLvls - 1) / 2);
          baseReadied = effMartialLvls >= 20 ? 7 : (effMartialLvls >= 10 ? 6 : 5);
          baseKnownStances = effMartialLvls >= 14 ? 4 : (effMartialLvls >= 8 ? 3 : (effMartialLvls >= 2 ? 2 : 1));
        } else {
          // Warblade & Default Martial Adept (ToB p. 21, Table 1-3: Lvl 1=3, Lvl 2=4, Lvl 3=5, Lvl 4=5, Lvl 5=6...)
          baseKnownManeuvers = effMartialLvls === 1 ? 3 : (3 + Math.ceil(effMartialLvls / 2));
          baseReadied = effMartialLvls >= 20 ? 7 : (effMartialLvls >= 15 ? 6 : (effMartialLvls >= 9 ? 5 : (effMartialLvls >= 4 ? 4 : 3)));
          baseKnownStances = effMartialLvls >= 16 ? 4 : (effMartialLvls >= 10 ? 3 : (effMartialLvls >= 4 ? 2 : 1));
        }
      }

      // D&D 3.5e Tome of Battle RAW (pp. 10, 16, 21, 39, 105-126): Progressive Level-by-Level Slot Ceilings
      const maneuverSlotCeilings = [];
      const stanceSlotCeilings = [];
      const swapLowestManeuverSlot = (newMaxLvl) => {
        if (maneuverSlotCeilings.length === 0) return;
        let minIdx = -1;
        let minVal = 99;
        for (let i = 0; i < maneuverSlotCeilings.length; i++) {
          if (maneuverSlotCeilings[i] < newMaxLvl && maneuverSlotCeilings[i] < minVal) {
            minVal = maneuverSlotCeilings[i];
            minIdx = i;
          }
        }
        if (minIdx >= 0) maneuverSlotCeilings[minIdx] = newMaxLvl;
      };

      let adeptIl = il;
      if (activeRows.length > 0 && martialLvls > 0) {
        let simMartial = 0;
        let simOther = 0;
        let simWb = 0;
        let simSs = 0;
        let simCr = 0;
        let simBcm = 0;
        let simDs = 0;
        let simEb = 0;
        let simJpm = 0;
        let simMon = 0;
        let simRkv = 0;
        let simSsn = 0;
        let simReadied = 0;
        let simClassManeuvers = 0;
        let simClassStances = 0;
        let lastManeuverGrantIl = 1;

        activeRows.forEach(p => {
          const c = (p.className || p.class || '').toLowerCase();
          const isM = MANEUVER_ADEPT_CLASSES.some(k => c.includes(k));
          if (isM) simMartial++;
          else simOther++;
          const stepIl = isMartialBoon ? (simMartial + simOther) : (simMartial > 0 ? (simMartial + Math.floor(simOther / 2)) : Math.max(1, Math.floor((simMartial + simOther) / 2)));
          const stepMaxLvl = Math.min(9, Math.max(1, Math.ceil(Math.max(1, stepIl) / 2)));

          if (isM) {
            lastManeuverGrantIl = stepIl;
            if (c.includes('swordsage')) {
              simSs++;
              if (simSs === 1) {
                for (let k = 0; k < 6; k++) maneuverSlotCeilings.push(stepMaxLvl);
                simClassManeuvers += 6;
                simReadied += 4;
              } else {
                maneuverSlotCeilings.push(stepMaxLvl);
                simClassManeuvers += 1;
                if ([4, 8, 12, 15, 18, 20].includes(simSs)) simReadied += 1;
              }
              if (simSs >= 4 && simSs % 2 === 0) swapLowestManeuverSlot(stepMaxLvl);
              if ([1, 2, 5, 9, 14, 20].includes(simSs)) {
                stanceSlotCeilings.push(stepMaxLvl);
                simClassStances += 1;
              }
            } else if (c.includes('crusader')) {
              simCr++;
              if (simCr === 1) {
                for (let k = 0; k < 5; k++) maneuverSlotCeilings.push(stepMaxLvl);
                simClassManeuvers += 5;
                simReadied += 5;
              } else {
                if (simCr >= 3 && simCr % 2 === 1) {
                  maneuverSlotCeilings.push(stepMaxLvl);
                  simClassManeuvers += 1;
                }
                if ([10, 20].includes(simCr)) simReadied += 1;
              }
              if (simCr >= 4 && simCr % 2 === 0) swapLowestManeuverSlot(stepMaxLvl);
              if ([1, 2, 8, 14].includes(simCr)) {
                stanceSlotCeilings.push(stepMaxLvl);
                simClassStances += 1;
              }
            } else if (c.includes('bloodclaw master')) {
              simBcm++;
              if (simBcm % 2 === 1) {
                maneuverSlotCeilings.push(stepMaxLvl);
                simClassManeuvers += 1;
              }
              if (simBcm === 3) simReadied += 1;
            } else if (c.includes('deepstone sentinel')) {
              simDs++;
              if (simDs % 2 === 1) {
                maneuverSlotCeilings.push(stepMaxLvl);
                simClassManeuvers += 1;
              }
              if (simDs === 3) simReadied += 1;
            } else if (c.includes('eternal blade')) {
              simEb++;
              if (simEb % 2 === 1) {
                maneuverSlotCeilings.push(stepMaxLvl);
                simClassManeuvers += 1;
              }
              if (simEb === 5) {
                stanceSlotCeilings.push(stepMaxLvl);
                simClassStances += 1;
              }
              if ([3, 6, 9].includes(simEb)) simReadied += 1;
            } else if (c.includes('jade phoenix mage')) {
              simJpm++;
              if (simJpm % 2 === 1) {
                maneuverSlotCeilings.push(stepMaxLvl);
                simClassManeuvers += 1;
              }
              if (simJpm === 5) {
                stanceSlotCeilings.push(stepMaxLvl);
                simClassStances += 1;
              }
              if ([3, 6, 9].includes(simJpm)) simReadied += 1;
            } else if (c.includes('master of nine')) {
              simMon++;
              const addM = (simMon % 2 === 1) ? 2 : 1;
              for (let k = 0; k < addM; k++) maneuverSlotCeilings.push(stepMaxLvl);
              simClassManeuvers += addM;
              if ([2, 4].includes(simMon)) {
                stanceSlotCeilings.push(stepMaxLvl);
                simClassStances += 1;
              }
              simReadied += 1;
            } else if (c.includes('ruby knight')) {
              simRkv++;
              if (simRkv % 2 === 0) {
                maneuverSlotCeilings.push(stepMaxLvl);
                simClassManeuvers += 1;
              }
              if ([5, 10].includes(simRkv)) {
                stanceSlotCeilings.push(stepMaxLvl);
                simClassStances += 1;
              }
              if ([3, 6, 9].includes(simRkv)) simReadied += 1;
            } else if (c.includes('shadow sun ninja')) {
              simSsn++;
              if (simSsn % 2 === 1) {
                maneuverSlotCeilings.push(stepMaxLvl);
                simClassManeuvers += 1;
              }
              if (simSsn === 5) {
                stanceSlotCeilings.push(stepMaxLvl);
                simClassStances += 1;
              }
              if ([3, 6, 9].includes(simSsn)) simReadied += 1;
            } else {
              simWb++;
              if (simWb === 1) {
                for (let k = 0; k < 3; k++) maneuverSlotCeilings.push(stepMaxLvl);
                simClassManeuvers += 3;
                simReadied += 3;
              } else {
                if (simWb === 2 || (simWb >= 3 && simWb % 2 === 1)) {
                  maneuverSlotCeilings.push(stepMaxLvl);
                  simClassManeuvers += 1;
                }
                if ([4, 9, 15, 20].includes(simWb)) simReadied += 1;
              }
              if (simWb >= 4 && simWb % 2 === 0) swapLowestManeuverSlot(stepMaxLvl);
              if ([1, 4, 10, 16].includes(simWb)) {
                stanceSlotCeilings.push(stepMaxLvl);
                simClassStances += 1;
              }
            }
          }

          if (Array.isArray(p.feats)) {
            p.feats.forEach(f => {
              const fLow = String(f || '').toLowerCase();
              if (fLow.includes('martial study')) {
                maneuverSlotCeilings.push(stepMaxLvl);
                lastManeuverGrantIl = Math.max(lastManeuverGrantIl, stepIl);
              }
              if (fLow.includes('martial stance')) {
                stanceSlotCeilings.push(stepMaxLvl);
                lastManeuverGrantIl = Math.max(lastManeuverGrantIl, stepIl);
              }
            });
          }
        });

        baseKnownManeuvers = simClassManeuvers;
        baseKnownStances = simClassStances;
        baseReadied = simReadied;
        adeptIl = lastManeuverGrantIl;
      } else if (effMartialLvls > 0) {
        for (let step = 1; step <= effMartialLvls; step++) {
          const stepMaxLvl = Math.min(9, Math.max(1, Math.ceil(step / 2)));
          if (adeptClass === 'Swordsage') {
            if (step === 1) { for (let k = 0; k < 6; k++) maneuverSlotCeilings.push(stepMaxLvl); }
            else maneuverSlotCeilings.push(stepMaxLvl);
            if (step >= 4 && step % 2 === 0) swapLowestManeuverSlot(stepMaxLvl);
            if ([1, 2, 5, 9, 14, 20].includes(step)) stanceSlotCeilings.push(stepMaxLvl);
          } else if (adeptClass === 'Crusader') {
            if (step === 1) { for (let k = 0; k < 5; k++) maneuverSlotCeilings.push(stepMaxLvl); }
            else if (step >= 3 && step % 2 === 1) maneuverSlotCeilings.push(stepMaxLvl);
            if (step >= 4 && step % 2 === 0) swapLowestManeuverSlot(stepMaxLvl);
            if ([1, 2, 8, 14].includes(step)) stanceSlotCeilings.push(stepMaxLvl);
          } else {
            if (step === 1) { for (let k = 0; k < 3; k++) maneuverSlotCeilings.push(stepMaxLvl); }
            else if (step === 2 || (step >= 3 && step % 2 === 1)) maneuverSlotCeilings.push(stepMaxLvl);
            if (step >= 4 && step % 2 === 0) swapLowestManeuverSlot(stepMaxLvl);
            if ([1, 4, 10, 16].includes(step)) stanceSlotCeilings.push(stepMaxLvl);
          }
        }
      }

      const maxKnownManeuvers = Math.max(0, baseKnownManeuvers + martialStudyCount + dmKnownBonus);
      const maxReadied = Math.max(0, baseReadied + (martialLvls === 0 && martialStudyCount > 0 ? 1 : 0) + dmReadiedBonus);
      const maxKnownStances = Math.max(0, baseKnownStances + martialStanceCount + dmStanceBonus);
      const discSet = new Set();
      const addDiscs = (arr) => arr.forEach(d => discSet.add(d));
      activeRows.forEach(p => {
        const c = (p.className || p.class || '').toLowerCase();
        if (c.includes('crusader')) addDiscs(['Devoted Spirit', 'Stone Dragon', 'White Raven']);
        if (c.includes('swordsage')) addDiscs(['Desert Wind', 'Diamond Mind', 'Setting Sun', 'Shadow Hand', 'Stone Dragon', 'Tiger Claw']);
        if (c.includes('warblade')) addDiscs(['Diamond Mind', 'Iron Heart', 'Stone Dragon', 'Tiger Claw', 'White Raven']);
        if (c.includes('bloodclaw master')) addDiscs(['Tiger Claw']);
        if (c.includes('deepstone sentinel')) addDiscs(['Stone Dragon']);
        if (c.includes('eternal blade')) addDiscs(['Devoted Spirit', 'Diamond Mind', 'Iron Heart', 'White Raven']);
        if (c.includes('jade phoenix mage')) addDiscs(['Desert Wind', 'Devoted Spirit']);
        if (c.includes('master of nine')) addDiscs(['Desert Wind', 'Devoted Spirit', 'Diamond Mind', 'Iron Heart', 'Setting Sun', 'Shadow Hand', 'Stone Dragon', 'Tiger Claw', 'White Raven']);
        if (c.includes('ruby knight')) addDiscs(['Devoted Spirit', 'Shadow Hand', 'Stone Dragon', 'White Raven']);
        if (c.includes('shadow sun ninja')) addDiscs(['Setting Sun', 'Shadow Hand']);
      });
      const classDisciplines = discSet.size > 0
        ? Array.from(discSet)
        : (adeptClass === 'Crusader'
          ? ['Devoted Spirit', 'Stone Dragon', 'White Raven']
          : (adeptClass === 'Swordsage'
            ? ['Desert Wind', 'Diamond Mind', 'Setting Sun', 'Shadow Hand', 'Stone Dragon', 'Tiger Claw']
            : (adeptClass === 'Warblade'
              ? ['Diamond Mind', 'Iron Heart', 'Stone Dragon', 'Tiger Claw', 'White Raven']
              : ['Desert Wind', 'Devoted Spirit', 'Diamond Mind', 'Iron Heart', 'Setting Sun', 'Shadow Hand', 'Stone Dragon', 'Tiger Claw', 'White Raven'])));

      while (maneuverSlotCeilings.length < maxKnownManeuvers) {
        maneuverSlotCeilings.push(rawMaxManeuverLvl);
      }
      if (maneuverSlotCeilings.length > maxKnownManeuvers) {
        maneuverSlotCeilings.sort((a, b) => a - b);
        maneuverSlotCeilings.splice(0, maneuverSlotCeilings.length - maxKnownManeuvers);
      }
      maneuverSlotCeilings.sort((a, b) => a - b);

      while (stanceSlotCeilings.length < maxKnownStances) {
        stanceSlotCeilings.push(rawMaxManeuverLvl);
      }
      if (stanceSlotCeilings.length > maxKnownStances) {
        stanceSlotCeilings.sort((a, b) => a - b);
        stanceSlotCeilings.splice(0, stanceSlotCeilings.length - maxKnownStances);
      }
      stanceSlotCeilings.sort((a, b) => a - b);

      const maxManeuverLvl = maneuverSlotCeilings.length > 0
        ? Math.max(...maneuverSlotCeilings)
        : rawMaxManeuverLvl;
      const maxStanceLvl = stanceSlotCeilings.length > 0
        ? Math.max(...stanceSlotCeilings)
        : maxManeuverLvl;

      return {
        il,
        adeptIl,
        maxManeuverLvl,
        maxStanceLvl,
        maneuverSlotCeilings,
        stanceSlotCeilings,
        readiedCount: readiedList.length,
        maxReadied,
        baseReadied,
        dmReadiedBonus,
        maxKnownManeuvers,
        baseKnownManeuvers,
        dmKnownBonus,
        maxKnownStances,
        baseKnownStances,
        dmStanceBonus,
        adeptClass,
        classDisciplines,
        martialLvls,
        otherLvls,
        martialStudyCount,
        martialStanceCount,
        isMartialBoon,
        hasClass: true
      };
    }

    function computeRemainingMartialSlotCeilings(knownItems, slotCeilings) {
      const avail = Array.isArray(slotCeilings) ? [...slotCeilings].sort((a, b) => a - b) : [];
      const knownLvls = Array.isArray(knownItems)
        ? knownItems.map(x => Number(x?.level) || 1).sort((a, b) => a - b)
        : [];
      knownLvls.forEach(lvl => {
        const idx = avail.findIndex(c => c >= lvl);
        if (idx >= 0) {
          avail.splice(idx, 1);
        } else if (avail.length > 0) {
          avail.pop();
        }
      });
      return avail;
    }

    function checkMartialDisciplinePrereq(item, charObj = character) {
      const rawPrereq = String(item?.prereq || '').trim();
      if (!rawPrereq || rawPrereq.toLowerCase() === 'none' || rawPrereq === '0') {
        return { met: true, reqCount: 0, discipline: '', currentCount: 0 };
      }
      const m = rawPrereq.match(/^(\d+)\s+(.+)$/);
      if (!m) {
        return { met: true, reqCount: 0, discipline: rawPrereq, currentCount: 0 };
      }
      const reqCount = Number(m[1]) || 0;
      const disc = m[2].replace(/\s*maneuvers?$/i, '').trim();
      const discLow = disc.toLowerCase();
      const itemNameLow = String(item?.name || '').toLowerCase().trim();
      const knownM = (charObj?.tomeOfBattle?.maneuversKnown || []).filter(
        x => String(x?.discipline || '').toLowerCase().trim() === discLow && String(x?.name || '').toLowerCase().trim() !== itemNameLow
      ).length;
      const knownS = (charObj?.tomeOfBattle?.stancesKnown || []).filter(
        x => String(x?.discipline || '').toLowerCase().trim() === discLow && String(x?.name || '').toLowerCase().trim() !== itemNameLow
      ).length;
      const currentCount = knownM + knownS;
      return {
        met: currentCount >= reqCount,
        reqCount,
        discipline: disc,
        currentCount
      };
    }

    function renderSpellsCockpit() {
      if (_isCalmSpellsOwned()) { _notifyCalmPrepRender(); return; }
      const { primaryClass, statKey, statVal, statMod, cl, clMode, hasClass: hasSpontaneous, sorcLvls, isSpontBoon } = getCasterInfo();
      const classesStatus = checkCharacterMagicClasses();
      const spellsView = getSpellsView();

      let spontSlots = spellsView?.slotsByLevelView?.spontaneousArray;
      if (!Array.isArray(spontSlots)) {
        const curSlots = Array.isArray(character?.spellcasting?.slots) ? character.spellcasting.slots : [];
        if (character?.isNpc && character.spellSlots && typeof character.spellSlots === 'object') {
          spontSlots = [];
          for (let lvl = 0; lvl <= 9; lvl++) {
            const daily = Number(character.spellSlots[lvl]) || 0;
            if (daily > 0 || lvl === 0) {
              const found = curSlots.find(s => Number(s.level) === lvl);
              spontSlots.push({
                level: lvl,
                daily: daily,
                used: found ? Math.min(found.used || 0, daily) : 0
              });
            }
          }
        } else if (typeof calculateSorcererSlots === 'function') {
          spontSlots = ((sorcLvls > 0 || isSpontBoon) && cl > 0)
            ? calculateSorcererSlots(cl, statVal, curSlots)
            : curSlots.filter(s => (Number(s.dmBonus) || 0) > 0);
        } else {
          spontSlots = curSlots;
        }
      }

      // Top archetype badges (Sadeleştirilmiş Kalan / Toplam Sayaçları)
      const spontBadge = document.getElementById('tab-spontaneous-badge');
      if (spontBadge) {
        const slots = spontSlots;
        const totalDaily = slots.reduce((sum, s) => sum + (Number(s.daily) || 0), 0);
        const totalUsed = slots.reduce((sum, s) => sum + (Number(s.used) || 0), 0);
        const totalRemaining = Math.max(0, totalDaily - totalUsed);
        if ((!hasSpontaneous || cl <= 0) && totalDaily === 0) {
          spontBadge.textContent = 'No Class';
          spontBadge.className = 'bg-slate-900 text-slate-400 text-[10px] px-1.5 py-0.5 rounded-full font-mono border border-slate-700 shrink-0';
          spontBadge.title = 'No spontaneous spellcasting class';
        } else {
          spontBadge.textContent = `${totalRemaining} / ${totalDaily}`;
          spontBadge.className = 'bg-purple-950/80 text-purple-200 text-[10px] px-1.5 py-0.5 rounded-full font-mono font-bold border border-purple-600/60 shrink-0';
          spontBadge.title = `Daily Slots Remaining: ${totalRemaining} / ${totalDaily}`;
        }
      }

      const prepInfo = getPreparedCasterInfo();
      let pSlots = spellsView?.slotsByLevelView?.preparedArray;
      if (!Array.isArray(pSlots)) {
        const curPrep = Array.isArray(character?.spellcasting?.preparedSlots) ? character.spellcasting.preparedSlots : [];
        pSlots = ((prepInfo.wizLvls > 0 || prepInfo.hasClass) && prepInfo.cl > 0)
          ? calculateWizardSlots(prepInfo.cl, prepInfo.statVal, curPrep)
          : curPrep.filter(s => (Number(s.dmBonus) || 0) > 0);
      }
      const prepBadge = document.getElementById('tab-prepared-badge');
      if (prepBadge) {
        const pDaily = pSlots.reduce((sum, s) => sum + (Number(s.daily) || 0), 0);
        const pUsed = pSlots.reduce((sum, s) => sum + (Number(s.used) || 0), 0);
        const pRem = Math.max(0, pDaily - pUsed);
        if ((!classesStatus.hasPrepared || prepInfo.cl <= 0) && pDaily === 0) {
          prepBadge.textContent = 'No Class';
          prepBadge.className = 'bg-slate-900 text-slate-400 text-[10px] px-1.5 py-0.5 rounded-full font-mono border border-slate-700 shrink-0';
        } else {
          prepBadge.textContent = `${pRem} / ${pDaily}`;
          prepBadge.className = 'bg-sky-950 text-sky-200 text-[10px] px-1.5 py-0.5 rounded-full font-mono font-bold border border-sky-600/60 shrink-0';
        }
      }

      const divInfo = getDivineCasterInfo();
      let dSlots = spellsView?.slotsByLevelView?.divineArray;
      if (!Array.isArray(dSlots)) {
        const curDiv = Array.isArray(character?.spellcasting?.divineSlots) ? character.spellcasting.divineSlots : [];
        dSlots = ((divInfo.divLvls > 0 || divInfo.hasClass) && divInfo.cl > 0)
          ? calculateDivineSlots(divInfo.cl, divInfo.statVal, curDiv)
          : curDiv.filter(s => (Number(s.dmBonus) || 0) > 0);
      }
      const divineBadge = document.getElementById('tab-divine-badge');
      if (divineBadge) {
        const dDaily = dSlots.reduce((sum, s) => sum + (Number(s.daily) || 0), 0);
        const dUsed = dSlots.reduce((sum, s) => sum + (Number(s.used) || 0), 0);
        const dRem = Math.max(0, dDaily - dUsed);
        if ((!classesStatus.hasDivine || divInfo.cl <= 0) && dDaily === 0) {
          divineBadge.textContent = 'No Class';
          divineBadge.className = 'bg-slate-900 text-slate-400 text-[10px] px-1.5 py-0.5 rounded-full font-mono border border-slate-700 shrink-0';
        } else {
          divineBadge.textContent = `${dRem} / ${dDaily}`;
          divineBadge.className = 'bg-amber-950 text-amber-200 text-[10px] px-1.5 py-0.5 rounded-full font-mono font-bold border border-amber-600/60 shrink-0';
        }
      }

      const initInfo = getInitiatorInfo();
      const readiedList = character?.tomeOfBattle?.readiedManeuvers || [];
      const readyManeuvers = readiedList.filter(m => !m.expended).length;
      const totalReadied = initInfo.maxReadied || 0;
      const martialBadge = document.getElementById('tab-martial-badge');
      if (martialBadge) {
        if (!classesStatus.hasMartial || initInfo.il <= 0) {
          martialBadge.textContent = 'No Class';
          martialBadge.className = 'bg-slate-900 text-slate-400 text-[10px] px-1.5 py-0.5 rounded-full font-mono border border-slate-700 shrink-0';
          martialBadge.title = 'No martial adept class';
        } else {
          martialBadge.textContent = `${readyManeuvers} / ${totalReadied}`;
          martialBadge.className = 'bg-rose-950/80 text-rose-200 text-[10px] px-1.5 py-0.5 rounded-full font-mono font-bold border border-rose-600/60 shrink-0';
          martialBadge.title = `Readied Maneuvers: ${readyManeuvers} / ${totalReadied}`;
        }
      }

      const curActiveDisc = window._currentMagicDiscipline || 'spontaneous';
      if (curActiveDisc === 'prepared') {
        try { renderPreparedDisciplineView(classesStatus.hasPrepared || pSlots.some(s => (Number(s.daily) || 0) > 0)); } catch (e) { console.error('renderPreparedDisciplineView error:', e); }
      } else if (curActiveDisc === 'divine') {
        try { renderDivineDisciplineView(classesStatus.hasDivine || dSlots.some(s => (Number(s.daily) || 0) > 0)); } catch (e) { console.error('renderDivineDisciplineView error:', e); }
      }
      try { renderCasterBoonUI(); } catch (e) { console.error('renderCasterBoonUI error:', e); }
      try { renderDisciplineTopBar(character); } catch (e) { console.error('renderDisciplineTopBar error:', e); }

      const titleEl = document.getElementById('spells-cockpit-class-title');
      if (titleEl) titleEl.textContent = 'Spontaneous Spells & Invocations';

      const typeBadge = document.getElementById('spells-cockpit-type-badge');
      if (typeBadge) {
        typeBadge.textContent = hasSpontaneous ? (primaryClass || 'Sorcerer') : 'No Class';
      }

      const clBadge = document.getElementById('spells-cockpit-cl-badge');
      if (clBadge) {
        clBadge.textContent = hasSpontaneous ? `CL: ${cl}` : 'CL: 0';
        clBadge.title = hasSpontaneous ? `Caster Level: ${cl} (${clMode})` : 'No spellcasting class';
      }

      const subEl = document.getElementById('spells-hud-subtitle');
      if (subEl) {
        subEl.textContent = hasSpontaneous 
          ? `Stat Mod: +${statMod} (${statKey}: ${statVal}) • Includes Base + 24h Gear Bonus • ${clMode}`
          : 'No spellcasting class selected';
      }

      const asfBadge = document.getElementById('spells-hud-asf-badge');
      if (asfBadge) {
        const ignoreAsf = character?.settings?.ignoreAsf !== false;
        asfBadge.textContent = ignoreAsf ? '🛡️ ASF: 0% (Homebrew)' : `🛡️ ASF: ${Number(character?.arcaneSpellFailure?.total) || 0}%`;
        asfBadge.className = ignoreAsf
          ? 'h-8 px-2.5 rounded-lg bg-emerald-950 text-emerald-300 border border-emerald-600 text-xs font-bold inline-flex items-center'
          : 'h-8 px-2.5 rounded-lg bg-slate-800 text-slate-400 border border-slate-700 text-xs font-bold inline-flex items-center';
      }

      // Martial Adept Header Info
      const adeptBadgeEl = document.getElementById('maneuvers-adept-badge');
      if (adeptBadgeEl) {
        adeptBadgeEl.textContent = initInfo.adeptClass || 'Warblade';
      }
      const ilBadgeEl = document.getElementById('maneuvers-il-badge');
      if (ilBadgeEl) {
        const effIl = initInfo.adeptIl || initInfo.il;
        ilBadgeEl.textContent = `IL: ${effIl}`;
        ilBadgeEl.title = `Adept Initiator Level: ${effIl} (Total IL: ${initInfo.il} • ${initInfo.martialLvls} Martial + ⌊${initInfo.otherLvls} Other / 2⌋)`;
      }
      const maxLvlBadgeEl = document.getElementById('maneuvers-maxlvl-badge');
      if (maxLvlBadgeEl) {
        maxLvlBadgeEl.textContent = `Max: Level ${initInfo.maxManeuverLvl}`;
      }
      const adeptSubEl = document.getElementById('maneuvers-hud-subtitle');
      if (adeptSubEl) {
        const effIl = initInfo.adeptIl || initInfo.il;
        adeptSubEl.textContent = `Tome of Battle: ${initInfo.martialLvls} ${initInfo.adeptClass}${initInfo.otherLvls > 0 ? ` (+${initInfo.otherLvls} Non-Adept)` : ''} • Adept IL ${effIl} (Max Lvl ${initInfo.maxManeuverLvl}) • Known Quota: ${initInfo.maxKnownManeuvers} Maneuvers, ${initInfo.maxKnownStances} Stances`;
      }
      const quotaBadge = document.getElementById('readied-quota-badge');
      if (quotaBadge) {
        quotaBadge.textContent = `${readyManeuvers} / ${initInfo.maxReadied} Readied`;
      }
      const readiedCounter = document.getElementById('readied-maneuvers-counter');
      if (readiedCounter) {
        readiedCounter.textContent = `${readyManeuvers} / ${totalReadied} Readied`;
      }
      const knownManeuversBadge = document.getElementById('known-maneuvers-quota-badge');
      if (knownManeuversBadge) {
        const curKnownM = (character?.tomeOfBattle?.maneuversKnown || []).length;
        knownManeuversBadge.textContent = `${curKnownM} / ${initInfo.maxKnownManeuvers || 0} Maneuvers`;
      }
      const knownStancesBadge = document.getElementById('known-stances-quota-badge');
      if (knownStancesBadge) {
        const curKnownS = (character?.tomeOfBattle?.stancesKnown || []).length;
        knownStancesBadge.textContent = `${curKnownS} / ${initInfo.maxKnownStances || 0} Stances`;
      }

      // Populate Active Stance Select Box
      const stanceSelect = document.getElementById('active-stance-select');
      if (stanceSelect) {
        const stances = character?.tomeOfBattle?.stancesKnown || [];
        const curStance = character?.activeStance || 'None';
        stanceSelect.innerHTML = '';

        stances.forEach(st => {
          const opt = document.createElement('option');
          opt.value = st.name;
          opt.textContent = `${st.name} (${st.discipline} ${st.level || 1})`;
          if (st.name === curStance) opt.selected = true;
          stanceSelect.appendChild(opt);
        });

        const noneOpt = document.createElement('option');
        noneOpt.value = 'None';
        noneOpt.textContent = stances.length > 0 ? 'None (No Active Stance)' : 'None (Add Stances to Known Pool First)';
        if (curStance === 'None' || !stances.some(st => st.name === curStance)) noneOpt.selected = true;
        stanceSelect.appendChild(noneOpt);
      }

      const activeStanceObj = (character?.tomeOfBattle?.stancesKnown || []).find(st => st.name === character?.activeStance);
      const stanceBenefitEl = document.getElementById('active-stance-benefit-display');
      if (stanceBenefitEl) {
        if (activeStanceObj) {
          stanceBenefitEl.textContent = activeStanceObj.benefit || 'Active Stance Benefit';
        } else if ((character?.tomeOfBattle?.stancesKnown || []).length === 0) {
          stanceBenefitEl.textContent = 'No stances in Known Pool yet — learn a stance in Pool: Maneuvers & Stances Known below, then enter it.';
        } else {
          stanceBenefitEl.textContent = 'No martial stance currently active — select a known stance from the dropdown or click Enter Stance in your pool below.';
        }
      }

      const stanceDiscBadge = document.getElementById('active-stance-discipline-badge');
      if (stanceDiscBadge) {
        stanceDiscBadge.textContent = activeStanceObj ? activeStanceObj.discipline : 'None';
      }
    }

    // Daily Spell Slots (Kompakt Kapsül Şeridi - Asla taşmaz veya şişmez)
    function switchCompactSlotsSource(sourceKey) {
      window.currentCompactSlotsSource = sourceKey;
      renderSpellSlots();
    }

    function renderSpellSlots() {
      if (_isCalmSpellsOwned()) { _notifyCalmPrepRender(); return; }
      renderSpellsCockpit();
      if (typeof renderSpellSlotsStrip === 'function') renderSpellSlotsStrip();

      const container = document.getElementById('compact-spell-slots-grid');
      if (!container) return;
      container.innerHTML = '';


      const sources = getAvailableSpellSlotSources().filter(s => s.key !== 'martial');

      // Spontaneous panel's Slot Battery always displays Spontaneous slots
      const activeSource = (sources.length > 0)
        ? (sources.find(s => s.key === 'spontaneous') || sources[0])
        : null;
      if (!activeSource) return;

      const slots = activeSource.slots;
      const { statKey, statMod } = (activeSource.key === 'divine' ? getDivineCasterInfo() : (activeSource.key === 'prepared' ? getPreparedCasterInfo() : getCasterInfo()));

      for (let lvl = 0; lvl <= 11; lvl++) {
        const s = slots.find(item => Number(item.level) === lvl);
        const daily = s ? (Number(s.daily) || 0) : 0;
        const used = s ? (Number(s.used) || 0) : 0;
        const remaining = Math.max(0, daily - used);
        const isUnlocked = daily > 0;
        const dc = getSpellDc(lvl, activeSource.key);
        const lvlLabel = lvl === 0 ? '0 (Cantrip)' : (lvl >= 10 ? `Level ${lvl} (Epic)` : `Level ${lvl}`);
        const div = document.createElement('div');

        if (isUnlocked) {
          const isDepleted = remaining <= 0;
          const curSpontFilter = window._spellCurrentFilterLevel || 'all';
          const isCardSelected = activeSource.key === 'spontaneous' && String(curSpontFilter) === String(lvl);
          div.setAttribute('data-action', 'spells:spont-filter-level');
          div.setAttribute('data-level', String(lvl));
          div.setAttribute('role', 'button');
          div.setAttribute('tabindex', '0');
          div.setAttribute('aria-pressed', isCardSelected ? 'true' : 'false');
          div.className = `flex items-center justify-between cursor-pointer ${
            isCardSelected
              ? 'bg-purple-950/80 border-2 border-purple-400 ring-1 ring-purple-400/50 shadow-md'
              : (isDepleted
                ? 'bg-slate-950/70 border border-slate-800/80 hover:border-purple-500/70 opacity-70'
                : (activeSource.key === 'prepared' ? 'bg-slate-900/90 border border-sky-800/60 hover:border-sky-400' : (activeSource.key === 'divine' ? 'bg-slate-900/90 border border-amber-800/60 hover:border-amber-400' : 'bg-slate-900/90 border border-purple-800/60 hover:border-purple-400')))
          } rounded-xl px-2 sm:px-3 py-2 shadow-sm transition w-full`;
          div.title = isCardSelected ? 'Click to show all levels' : (isDepleted ? `Filter to ${lvlLabel} (all slots expended)` : `Filter spells to ${lvlLabel}`);

          let knownSubtitle = '';
          if (activeSource.key === 'spontaneous') {
            const currentKnown = (character.spellcasting?.knownSpells || []).filter(sp => Number(sp.level) === lvl).length;
            const quota = s.known !== undefined ? s.known : getSpellsKnownQuota(lvl);
            knownSubtitle = `<span class="text-[10px] text-purple-300 font-mono mt-0.5">${currentKnown}/${quota} Known</span>`;
          } else if (activeSource.key === 'prepared') {
            const currentPrep = (character.spellcasting?.preparedSpells || []).filter(sp => Number(sp.level) === lvl).length;
            knownSubtitle = `<span class="text-[10px] text-sky-300 font-mono mt-0.5">${currentPrep}/${daily} Prepared</span>`;
          } else {
            const currentDiv = (character.spellcasting?.divineSpells || []).filter(sp => Number(sp.level) === lvl).length;
            knownSubtitle = `<span class="text-[10px] text-amber-300 font-mono mt-0.5">${currentDiv}/${daily} Prepared</span>`;
          }

          const dcBadgeClass = activeSource.key === 'prepared' 
            ? 'bg-sky-950/90 text-emerald-400 border border-sky-700/60' 
            : (activeSource.key === 'divine' 
                ? 'bg-amber-950/90 text-emerald-400 border border-amber-700/60' 
                : 'bg-purple-950/90 text-emerald-400 border border-purple-700/60');

          div.innerHTML = `
            <div class="flex flex-col min-w-0">
              <div class="flex items-center gap-1 sm:gap-1.5 flex-wrap">
                <span class="font-extrabold text-white text-[11px] sm:text-xs truncate">${lvlLabel}</span>
                <span class="text-[10px] font-mono px-1.5 py-0.5 rounded ${dcBadgeClass} font-bold whitespace-nowrap" title="Save DC = 10 + ${lvl} + ${statKey}(${statMod >= 0 ? '+' + statMod : statMod})">DC ${dc}</span>
              </div>
              ${knownSubtitle}
            </div>

            <div class="h-7 w-px bg-slate-800 mx-1 sm:mx-1.5 shrink-0"></div>

            <div class="flex flex-col items-end shrink-0">
              <span class="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">Slots Left</span>
              <span class="text-xs sm:text-sm font-black font-mono ${remaining > 0 ? 'text-emerald-400' : 'text-rose-500'} whitespace-nowrap">${remaining} / ${daily}</span>
            </div>
          `;
        } else {
          const isSpont = activeSource.key === 'spontaneous';
          const reqClText = lvl >= 10 ? 'Epic (CL 21+)' : (lvl <= 1 ? 'CL 1+' : (isSpont ? `CL ${lvl * 2}+` : `CL ${lvl * 2 - 1}+`));
          div.className = 'flex items-center justify-between bg-slate-950/50 border border-slate-800/70 rounded-xl px-2 sm:px-3 py-2 opacity-50 select-none transition w-full';
          div.title = `${lvlLabel} locked (Requires ${reqClText})`;
          div.innerHTML = `
            <div class="flex flex-col min-w-0">
              <div class="flex items-center gap-1 sm:gap-1.5 flex-wrap">
                <span class="font-bold text-slate-500 text-[11px] sm:text-xs truncate">${lvlLabel}</span>
                <span class="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-900 text-slate-500 border border-slate-800 font-bold whitespace-nowrap">DC ${dc}</span>
              </div>
              <span class="text-[10px] text-slate-600 font-mono mt-0.5">🔒 Locked (${reqClText})</span>
            </div>

            <div class="h-7 w-px bg-slate-800/60 mx-1 sm:mx-1.5 shrink-0"></div>

            <div class="flex flex-col items-end shrink-0">
              <span class="text-[10px] text-slate-600 uppercase tracking-wider font-semibold">Slots Left</span>
              <span class="text-xs sm:text-sm font-black font-mono text-slate-600 whitespace-nowrap">🔒 0 / 0</span>
            </div>
          `;
        }

        container.appendChild(div);
      }
    }

    function restoreAllSpellSlots() {
      if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
        CharStore.dispatch({
          type: 'spells/restoreAllSlots',
          payload: { discipline: 'all' },
          meta: { label: 'Restore All Spell Slots' }
        });
      } else {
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
        if (character) character.lastModified = new Date().toISOString();
        saveStateToStorage(true);
      }
      renderSpellSlots();
      showDiceTopToast({
        icon: '✨',
        title: 'Spell Slots',
        breakdown: 'All daily spell slots, domain slots, and domain powers refreshed and restored',
        total: 'Restored'
      });
    }

    // Helper: Find damage dice in string
    function findDiceExpression(text) {
      if (!text) return null;
      const m = text.match(/\b(\d+d\d+(?:\s*[+-]\s*\d+)?)\b/i);
      return m ? m[1].replace(/\s+/g, '') : null;
    }

    // Helper: Sanitize Turkish mojibake strings and corrupt characters
    function sanitizeMojibakeString(str) {
      if (typeof str !== 'string') return str;
      return str
        .replace(/\u00E2\u2020\u00B3/g, '\u21B3')
        .replace(/\u00E2\u2020\u2019/g, '\u2794')
        .replace(/\u00C4\u00B0/g, '\u0130')
        .replace(/\u00C4\u00B1/g, '\u0131')
        .replace(/\u00C5\u0178/g, '\u015F')
        .replace(/\u00C5\u017D/g, '\u015E')
        .replace(/\u00C3\u00A7/g, '\u00E7')
        .replace(/\u00C3\u2021/g, '\u00C7')
        .replace(/\u00C3\u00B6/g, '\u00F6')
        .replace(/\u00C3\u2013/g, '\u00D6')
        .replace(/\u00C3\u00BC/g, '\u00FC')
        .replace(/\u00C3\u0153/g, '\u00DC')
        .replace(/\u00C4\u017F/g, '\u011F')
        .replace(/\u00C4\u017D/g, '\u011E');
    }

    // Helper: Check if a Master DB entry is a Child row (parent !== '-' or starts with '\u21B3')
    function isMasterDbChildEntry(item) {
      if (!item) return false;
      if (item.isChild) return true;
      const p = sanitizeMojibakeString(String(item.parent || '')).trim();
      if (p && p !== '-') return true;
      const n = sanitizeMojibakeString(String(item.name || '')).trim();
      return n.startsWith('\u21B3') || n.startsWith('\u2794') || n.startsWith('\u2192') || n.startsWith('>');
    }

    // Helper: Extract clean parent spell/maneuver name from item object or roll title
    function extractCleanParentSpellName(itemOrTitle) {
      if (!itemOrTitle) return '';
      if (typeof itemOrTitle === 'object') {
        if (isMasterDbChildEntry(itemOrTitle) && itemOrTitle.parent && itemOrTitle.parent !== '-') {
          return sanitizeMojibakeString(String(itemOrTitle.parent)).replace(/^[\u21B3\u2794\u2192>\s]+/, '').trim();
        }
        const raw = sanitizeMojibakeString(String(itemOrTitle.name || itemOrTitle.title || '')).trim();
        if (raw) {
          const arrowParts = raw.replace(/^[\u21B3\u2794\u2192>\s]+/, '').split(/[\u2794\u2192â”]/);
          const candidate = arrowParts[0]
            .trim();
          return candidate;
        }
      }
      const str = sanitizeMojibakeString(String(itemOrTitle)).replace(/^[\u21B3\u2794\u2192>\s]+/, '');
      const parts = str.split(/[\u2794\u2192â”]/);
      return parts[0]
        .trim();
    }

    // Helper: Retrieve linked Child entries from Master DB for a Parent spell/maneuver
    function getSpellOrManeuverChildren(itemOrTitle) {
      const parentName = extractCleanParentSpellName(itemOrTitle);
      if (!parentName) return [];
      const allDb = Array.isArray(masterDb) ? masterDb : [];
      let list = [];
      if (typeof RuleMaster !== 'undefined' && typeof RuleMaster.getChildrenForEntry === 'function') {
        list = RuleMaster.getChildrenForEntry({ name: parentName }, allDb);
      } else {
        const pLower = parentName.toLowerCase();
        list = allDb.filter(other => {
          if (!other || !other.name) return false;
          const otherParent = sanitizeMojibakeString(String(other.parent || '')).toLowerCase().trim();
          if (otherParent && otherParent !== '-' && otherParent === pLower) return true;
          const otherName = sanitizeMojibakeString(String(other.name || '')).toLowerCase().trim();
          if (otherName.startsWith('\u21B3') || otherName.startsWith('>')) {
            const afterArrow = otherName.replace(/^[\u21B3\u2794\u2192>\s]+/, '').trim();
            if (afterArrow.startsWith(pLower)) return true;
          }
          return false;
        });
      }
      // Deduplicate children by sanitized name
      const seen = new Set();
      return (list || []).filter(c => {
        if (!c || !c.name) return false;
        const cleanName = sanitizeMojibakeString(String(c.name)).replace(/^[\u21B3\u2794\u2192>\s]+/, '').toLowerCase().trim();
        if (seen.has(cleanName)) return false;
        seen.add(cleanName);
        return true;
      });
    }
    // Helper: Extract short variant label for a Child entry
    function getShortChildVariantTitle(child, parentName) {
      if (!child) return 'Sub-Effect';
      let raw = String(child.name || '').replace(/^↳\s*/, '').trim();
      const pClean = String(parentName || child.parent || '').replace(/^↳\s*/, '').trim();
      if (pClean && raw.toLowerCase().startsWith(pClean.toLowerCase())) {
        raw = raw.slice(pClean.length).trim();
      }
      raw = raw.replace(/^[:\-–—]\s*/, '').replace(/^\((.*)\)$/, '$1').trim();
      return raw || String(child.name || 'Sub-Effect').replace(/^↳\s*/, '').trim();
    }

    // Classify spell or maneuver effect for Option A interactive HP / Temp HP actions
    function classifySpellOrManeuverEffect(itemOrTitle) {
      if (!itemOrTitle) return 'damage';
      if (typeof itemOrTitle === 'object' && itemOrTitle.effectType) {
        return itemOrTitle.effectType;
      }
      const rawName = (typeof itemOrTitle === 'string' ? itemOrTitle : (itemOrTitle.name || itemOrTitle.title || '')).toLowerCase().trim();
      const rawDesc = (typeof itemOrTitle === 'object' ? (itemOrTitle.benefit || itemOrTitle.notes || itemOrTitle.description || '') : '').toLowerCase().trim();

      // Explicit Undead override: Inflict spells heal undead
      if (rawName.includes('inflict') && rawName.includes('undead')) {
        return 'heal';
      }

      // 1. Vampiric / Life Drain (Deals damage AND grants Temp HP / Heal)
      if (
        rawName.includes('vampiric') ||
        rawName.includes('consumptive field') ||
        rawDesc.includes('damage as temp hp') ||
        rawDesc.includes('equal to the damage')
      ) {
        return 'vampiric';
      }

      // 2. Blood Sacrifice (Blade of Blood: Sacrifice 5 HP for +2d6)
      if (rawName.includes('blade of blood')) {
        return 'blood_sacrifice';
      }

      // 3. Direct Healing (Cure Wounds, Heal, Close Wounds, Devoted Spirit strikes)
      if (
        rawName.includes('cure ') ||
        rawName === 'heal' ||
        rawName.startsWith('heal ') ||
        rawName.includes('mass heal') ||
        rawName.includes('close wounds') ||
        rawName.includes('faith healing') ||
        rawName.includes('panacea') ||
        rawName.includes("crusader's strike") ||
        rawName.includes('crusader strike') ||
        rawName.includes('revitalizing strike') ||
        rawName.includes('rallying strike') ||
        rawName.includes('strike of righteous vitality') ||
        rawName.includes('martial spirit') ||
        rawDesc.includes('cures ') ||
        rawDesc.includes('heals ')
      ) {
        return 'heal';
      }

      // 4. Temporary HP (False Life, Aid, Virtue, Heroes' Feast)
      if (
        rawName.includes('false life') ||
        rawName === 'aid' ||
        rawName.startsWith('aid ') ||
        rawName.includes('virtue') ||
        rawDesc.includes('temporary hp') ||
        rawDesc.includes('temporary hit points') ||
        rawDesc.includes('temp hp')
      ) {
        return 'temp_hp';
      }

      return 'damage';
    }

    // ====================================================
    // PRE-CAST 5-SECOND CHOICE TOAST & VARIANT SELECTOR
    // ====================================================
    let _spellPreCastCountdownInterval = null;
    let _spellPreCastTimeout = null;

    function clearSpellPreCastChoice() {
      if (_spellPreCastCountdownInterval) {
        clearInterval(_spellPreCastCountdownInterval);
        _spellPreCastCountdownInterval = null;
      }
      if (_spellPreCastTimeout) {
        clearTimeout(_spellPreCastTimeout);
        _spellPreCastTimeout = null;
      }
      const existing = document.getElementById('spell-precast-choice-toast');
      if (existing) {
        existing.classList.remove('translate-y-0', 'opacity-100');
        existing.classList.add('-translate-y-8', 'opacity-0');
        setTimeout(() => existing.remove(), 250);
      }
    }

    function showSpellPreCastChoiceToast(data) {
      if (!data || !Array.isArray(data.options) || data.options.length === 0) return;
      clearSpellPreCastChoice();

      const { spell, slot, lvl, cl, options } = data;
      const spellName = spell.name || 'Spell';
      const slotLabel = lvl === 0 ? 'Level 0 (Cantrip)' : `Level ${lvl} Slot`;

      let container = document.getElementById('dice-top-toast-container');
      if (!container) {
        container = document.createElement('div');
        container.id = 'dice-top-toast-container';
        container.className = 'fixed top-4 left-1/2 -translate-x-1/2 z-[10000] flex flex-col items-center gap-2 pointer-events-none transition-all duration-300 max-w-[94vw] sm:max-w-md w-max';
        document.body.appendChild(container);
      } else {
        container.classList.add('gap-2');
      }

      // Remove unpinned toasts
      const items = container.querySelectorAll('.dice-toast-item');
      items.forEach(it => {
        if (it._dismissTimer) clearTimeout(it._dismissTimer);
        it.remove();
      });

      const toast = document.createElement('div');
      toast.id = 'spell-precast-choice-toast';
      toast.className = 'dice-toast-item pointer-events-auto transform -translate-y-8 opacity-0 transition-all duration-300 ease-out border-2 border-amber-500/80 rounded-2xl p-3.5 sm:p-4 backdrop-blur-md flex flex-col gap-2.5 text-white max-w-[94vw] sm:max-w-md w-full select-none shadow-[0_0_30px_rgba(245,158,11,0.25)]';

      let btnsHtml = '';
      options.forEach((opt, idx) => {
        btnsHtml += `
          <button type="button" data-opt-idx="${idx}" class="${opt.className || 'px-2.5 py-1.5 rounded-lg text-xs font-bold bg-amber-950 hover:bg-amber-800 text-amber-200 border border-amber-500/80 transition cursor-pointer shadow inline-flex items-center gap-1'}">
            ${UI.escapeHtml(opt.label)}
          </button>
        `;
      });
      btnsHtml += `
        <button type="button" id="spell-precast-cancel-btn" class="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-600 transition cursor-pointer">
          \u274C Cancel
        </button>
      `;

      toast.innerHTML = `
        <div class="flex items-center justify-between gap-2 border-b border-slate-700/80 pb-2">
          <div class="flex items-center gap-2 min-w-0">
            <span class="text-xl shrink-0">\uD83D\uDD2E</span>
            <div class="min-w-0">
              <div class="text-sm font-black text-amber-300 truncate">${spellName}</div>
              <div class="text-[11px] text-slate-400 font-medium">${slotLabel} \u2022 Select Option</div>
            </div>
          </div>
          <span id="spell-precast-countdown-badge" class="px-2.5 py-0.5 rounded-full text-xs font-black bg-amber-500/20 text-amber-300 border border-amber-400/60 shrink-0 font-mono animate-pulse">
            ⏳ 30s
          </span>
        </div>
        <div class="text-[11px] text-slate-300">
          Please select the spell variant or sacrifice option (waiting 30s).
        </div>
        <div id="spell-precast-btns-bar" class="flex flex-wrap items-center gap-1.5 pt-1">
          ${btnsHtml}
        </div>
        <div class="w-full bg-slate-800 rounded-full h-1 overflow-hidden mt-0.5">
          <div id="spell-precast-progress" class="bg-amber-400 h-full transition-all duration-1000 ease-linear rounded-full" style="width: 100%;"></div>
        </div>
      `;

      container.appendChild(toast);

      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          toast.classList.remove('-translate-y-8', 'opacity-0');
          toast.classList.add('translate-y-0', 'opacity-100');
        });
      });

      // Bind button events
      const btnsBar = toast.querySelector('#spell-precast-btns-bar');
      if (btnsBar) {
        options.forEach((opt, idx) => {
          const btn = btnsBar.querySelector(`[data-opt-idx="${idx}"]`);
          if (btn) {
            btn.addEventListener('click', (e) => {
              e.stopPropagation();
              clearSpellPreCastChoice();
              if (typeof consumeActionEconomy === 'function') {
                consumeActionEconomy(data?.spellItem || 'standard', spellName);
              }
              if (typeof opt.execute === 'function') {
                opt.execute();
              }
            });
          }
        });
        const cancelBtn = btnsBar.querySelector('#spell-precast-cancel-btn');
        if (cancelBtn) {
          cancelBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            clearSpellPreCastChoice();
          });
        }
      }

      // 30-second countdown timer
      let secondsLeft = 30;
      const totalSeconds = 30;
      const badge = toast.querySelector('#spell-precast-countdown-badge');
      const progress = toast.querySelector('#spell-precast-progress');

      _spellPreCastCountdownInterval = setInterval(() => {
        secondsLeft--;
        if (badge) badge.textContent = `⏳ ${secondsLeft}s`;
        if (progress) progress.style.width = `${(secondsLeft / totalSeconds) * 100}%`;

        if (secondsLeft <= 0) {
          clearSpellPreCastChoice();
          // Notify user: spell aborted, slot NOT spent
          showDiceTopToast({
            icon: '⏳',
            title: `${spellName} Cancelled`,
            breakdown: 'No selection made within 30 seconds • Spell slot was not expended.',
            total: 'Cancelled'
          });
        }
      }, 1000);

      // Sayfada boşa / toast dışına tıklandığında büyüyü iptal et ve slotu harcama
      setTimeout(() => {
        const onOutsidePrecastClick = (e) => {
          const el = document.getElementById('spell-precast-choice-toast');
          if (!el) {
            document.removeEventListener('click', onOutsidePrecastClick);
            return;
          }
          if (e.target.closest('#spell-precast-choice-toast')) return;
          document.removeEventListener('click', onOutsidePrecastClick);
          clearSpellPreCastChoice();
          showDiceTopToast({
            icon: 'ℹ️',
            title: `${spellName} Cancelled`,
            breakdown: 'Dismissed • Spell slot was not expended.',
            total: 'Cancelled'
          }, { autoDismiss: true, dismissMs: 3000 });
        };
        document.addEventListener('click', onOutsidePrecastClick);
      }, 60);
    }

    function getSpellPreCastOptions(spellItem, cl, slotRef, lvl, castCtx = null) {
      if (!spellItem) return null;
      if (isMasterDbChildEntry(spellItem)) return null;

      const rawName = String(spellItem.name || '').trim();
      const pName = extractCleanParentSpellName(spellItem);
      const children = getSpellOrManeuverChildren(pName);
      const effType = classifySpellOrManeuverEffect(spellItem);

      const isBloodSacrifice = effType === 'blood_sacrifice' || /feda|blade of blood/i.test(rawName) || Number(spellItem.selfHpCost) > 0;
      const hasChildren = Array.isArray(children) && children.length > 0;

      if (!isBloodSacrifice && !hasChildren) {
        return null;
      }

      const dispatchPreCastChoice = (hpCost = 0, variantLabel = '') => {
        const disc = (castCtx && castCtx.discipline) || 'spontaneous';
        const sIdx = castCtx && castCtx.spellIdx !== undefined ? castCtx.spellIdx : undefined;
        const isDom = Boolean(castCtx && castCtx.isDomain);
        if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
          CharStore.dispatch({
            type: 'spells/castSpell',
            payload: {
              discipline: disc,
              index: sIdx,
              spellIndex: sIdx,
              spellId: spellItem.id,
              spellName: pName,
              spellLevel: lvl,
              level: lvl,
              isDomain: isDom,
              isDomainSpell: isDom,
              markPreparedCast: true,
              selfHpCost: hpCost > 0 ? hpCost : 0,
              actionType: spellItem,
              actionLabel: pName
            },
            meta: { label: variantLabel ? `Cast ${pName} (${variantLabel})` : `Cast ${pName}` }
          });
          const out = CharStore.getLastOutcome();
          if (!out || out.status !== 'spell_cast') return false;
          if (typeof updateActionEconomyUI === 'function') updateActionEconomyUI();
        } else if (slotRef && slotRef.used < slotRef.daily) {
          slotRef.used++;
          if (hpCost > 0 && character?.hp) {
            character.hp.current = Math.max(-10, (Number(character.hp.current) || 0) - hpCost);
          }
          saveStateToStorage(true);
          if (typeof consumeActionEconomy === 'function') consumeActionEconomy(spellItem, pName);
        } else {
          return false;
        }
        renderAll();
        return true;
      };

      const options = [];

      if (hasChildren) {
        children.forEach(child => {
          const childDice = resolveSpellEffectiveFormula(child, cl);
          const shortTitle = getShortChildVariantTitle(child, pName);
          const childEff = classifySpellOrManeuverEffect(child);
          const hpCost = Number(child.selfHpCost) || (/feda/i.test(child.name || '') ? 5 : 0);

          let btnClass = 'px-2.5 py-1.5 rounded-lg text-xs font-bold transition shadow cursor-pointer inline-flex items-center gap-1 ';
          if (hpCost > 0 || childEff === 'blood_sacrifice_roll') {
            btnClass += 'bg-rose-900/90 hover:bg-rose-700 text-rose-100 border border-rose-400';
          } else if (childEff === 'heal') {
            btnClass += 'bg-emerald-900/90 hover:bg-emerald-700 text-emerald-100 border border-emerald-400';
          } else {
            btnClass += 'bg-amber-950/90 hover:bg-amber-800 text-amber-200 border border-amber-500/80';
          }

          let label = child.childButtonLabel || (childDice ? `${shortTitle} (${childDice})` : shortTitle);
          if (hpCost > 0 && !label.includes('HP')) {
            label = `\uD83E\uDE78 -${hpCost} HP Sacrifice: ${label}`;
          }

          options.push({
            label,
            className: btnClass,
            execute: () => {
              if (!dispatchPreCastChoice(hpCost, shortTitle)) return;
              if (childDice) {
                rollSpellOrManeuverFormula(
                  childDice,
                  `${pName} \u2794 ${shortTitle}${hpCost > 0 ? ` (\u2022 -${hpCost} HP Sacrifice)` : ''}`,
                  child,
                  { name: pName }
                );
              } else {
                showDiceTopToast({
                  icon: '\u26A1',
                  title: `${pName} \u2794 ${shortTitle}`,
                  breakdown: child.benefit || child.description || 'Sub-effect applied',
                  total: child.shortResult || 'Special Effect'
                });
              }
            }
          });
        });

        // Add standard/normal variant if parent formula is distinct and not represented
        const parentDice = resolveSpellEffectiveFormula(spellItem, cl);
        const hasMatchingChildDice = options.some(o => parentDice && o.label.includes(parentDice));
        if (parentDice && !hasMatchingChildDice && !/blade of blood/i.test(pName)) {
          options.unshift({
            label: `\u2600\uFE0F Standard (${parentDice})`,
            className: 'px-2.5 py-1.5 rounded-lg text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600 transition cursor-pointer',
            execute: () => {
              if (!dispatchPreCastChoice(0, 'Standard')) return;
              rollSpellOrManeuverFormula(
                parentDice,
                `${pName} (Level ${lvl} \u2022 -1 Slot)`,
                spellItem
              );
            }
          });
        }
      } else if (isBloodSacrifice) {
        options.push(
          {
            label: '\uD83E\uDE78 Sacrifice 5 HP (3d6)',
            className: 'px-2.5 py-1.5 rounded-lg text-xs font-bold bg-rose-800 hover:bg-rose-700 text-rose-100 border border-rose-400 transition shadow cursor-pointer',
            execute: () => {
              if (!dispatchPreCastChoice(5, '5 HP Sacrifice')) return;
              rollSpellOrManeuverFormula(
                '3d6',
                `${pName} \u2794 5 HP Sacrifice (3d6 Damage)`,
                { name: `${pName} (5 HP Sacrifice)`, dice: '3d6', effectType: 'damage' },
                { name: pName }
              );
            }
          },
          {
            label: '\u2694\uFE0F No Sacrifice (1d6)',
            className: 'px-2.5 py-1.5 rounded-lg text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600 transition cursor-pointer',
            execute: () => {
              if (!dispatchPreCastChoice(0, 'No Sacrifice')) return;
              rollSpellOrManeuverFormula(
                '1d6',
                `${pName} \u2794 No Sacrifice (1d6 Damage)`,
                { name: `${pName} (No Sacrifice)`, dice: '1d6', effectType: 'damage' },
                { name: pName }
              );
            }
          }
        );
      }

      return {
        spell: spellItem,
        slot: slotRef,
        lvl,
        cl,
        options
      };
    }
    function buildOptionAToastActions(effectType, amount, cleanSourceName) {
      const val = Math.max(0, Number(amount) || 0);
      if (val <= 0) return [];
      const labelName = (cleanSourceName || 'Spell').replace(/\s*\(.*?\)\s*/g, '').trim();

      if (effectType === 'heal') {
        return [
          {
            label: `💚 Self (+${val} HP)`,
            className: 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-700 hover:bg-emerald-600 text-white border border-emerald-400 transition shadow cursor-pointer',
            onClick: () => applySpellHealToSelf(val, labelName)
          },
          {
            label: '🤝 Ally / Target',
            className: 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600 transition cursor-pointer',
            onClick: () => {
              const t = document.getElementById('dice-top-toast');
              if (t) t.remove();
            }
          }
        ];
      }

      if (effectType === 'vampiric') {
        return [
          {
            label: `🛡️ +${val} Temp HP (RAW)`,
            className: 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-cyan-800 hover:bg-cyan-700 text-cyan-100 border border-cyan-400 transition shadow cursor-pointer',
            onClick: () => applySpellTempHpToSelf(val, labelName)
          },
          {
            label: `💚 +${val} Real HP`,
            className: 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-800 hover:bg-emerald-700 text-emerald-100 border border-emerald-500 transition shadow cursor-pointer',
            onClick: () => applySpellHealToSelf(val, labelName)
          }
        ];
      }

      if (effectType === 'temp_hp') {
        const tempActions = [
          {
            label: `🛡️ Self (+${val} Temp HP)`,
            className: 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-cyan-800 hover:bg-cyan-700 text-cyan-100 border border-cyan-400 transition shadow cursor-pointer',
            onClick: () => applySpellTempHpToSelf(val, labelName)
          }
        ];
        const partyTargets = (typeof getCampaignPartyTargets === 'function') ? getCampaignPartyTargets() : [];
        if (partyTargets.length > 0 && spellObj && typeof sendCampaignBuffOffer === 'function') {
          const { cl } = typeof getCasterInfo === 'function' ? getCasterInfo() : { cl: Number(character?.level) || 1 };
          partyTargets.slice(0, 5).forEach(p => {
            const pSafe = (typeof UI !== 'undefined' && UI.escapeHtml) ? UI.escapeHtml(p.name) : p.name;
            const lblSafe = (typeof UI !== 'undefined' && UI.escapeHtml) ? UI.escapeHtml(labelName) : labelName;
            tempActions.push({
              label: `📡 ${pSafe} (+${val} Temp HP)`,
              className: 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-indigo-700 hover:bg-indigo-600 text-white border border-indigo-400 transition shadow cursor-pointer',
              onClick: () => {
                sendCampaignBuffOffer(spellObj, [p.charId], { cl, grantedTempHp: val });
                showDiceTopToast({
                  icon: '📡',
                  title: `${lblSafe} ➔ ${pSafe}`,
                  breakdown: `Sent +${val} Temp HP & buff to ${pSafe}`,
                  total: `+${val}`
                });
              }
            });
          });
        }
        tempActions.push({
          label: '🤝 Ally / Skip',
          className: 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600 transition cursor-pointer',
          onClick: () => {
            const t = document.getElementById('dice-top-toast');
            if (t) t.remove();
          }
        });
        return tempActions;
      }

      return [];
    }

    // Build Toast action buttons for all Child entries linked to the Parent in Master DB
    function buildChildVariantToastActions(currentItem, rootParentItem = null) {
      const parentRef = rootParentItem || currentItem;
      const parentName = extractCleanParentSpellName(parentRef);
      if (!parentName) return [];
      const children = getSpellOrManeuverChildren(parentName);
      if (!children || children.length === 0) return [];

      const { cl } = typeof getCasterInfo === 'function' ? getCasterInfo() : { cl: 6 };
      const currentNameLower = (typeof currentItem === 'object' && currentItem?.name ? currentItem.name : '').toLowerCase().trim();

      return children.map(child => {
        const childDice = resolveSpellEffectiveFormula(child, cl);
        const shortTitle = getShortChildVariantTitle(child, parentName);
        const isCurrent = currentNameLower && currentNameLower === (child.name || '').toLowerCase().trim();
        const effType = classifySpellOrManeuverEffect(child);

        let btnClass = 'px-2.5 py-1 rounded-lg text-[11px] font-bold transition shadow cursor-pointer inline-flex items-center gap-1 ';
        if (isCurrent) {
          btnClass += 'bg-amber-600 text-slate-950 border border-amber-300 ring-1 ring-amber-300';
        } else if (effType === 'blood_sacrifice_roll' || child.selfHpCost) {
          btnClass += 'bg-rose-900/90 hover:bg-rose-700 text-rose-100 border border-rose-400/80';
        } else if (effType === 'heal') {
          btnClass += 'bg-emerald-900/90 hover:bg-emerald-700 text-emerald-100 border border-emerald-500/80';
        } else if (effType === 'duration' || effType === 'status') {
          btnClass += 'bg-purple-900/90 hover:bg-purple-700 text-purple-100 border border-purple-400/80';
        } else {
          btnClass += 'bg-amber-950/90 hover:bg-amber-800 text-amber-200 hover:text-white border border-amber-500/80';
        }

        const displayText = child.childButtonLabel || (childDice ? `${shortTitle} (${childDice})` : shortTitle);
        const labelHtml = childDice
          ? `${getFormulaDiceIconSvg(childDice, 'w-3.5 h-3.5 text-amber-300 shrink-0')}<span>${displayText}</span>`
          : `<span>${displayText}</span>`;

        return {
          label: labelHtml,
          className: btnClass,
          onClick: () => executeChildSpellOrManeuverVariant(child, parentName)
        };
      });
    }

    // Execute a Child entry from the Toast without spending an additional spell slot
    function executeChildSpellOrManeuverVariant(child, parentName) {
      if (!child) return;
      const pName = parentName || extractCleanParentSpellName(child) || 'Spell';
      const shortTitle = getShortChildVariantTitle(child, pName);
      const { cl } = typeof getCasterInfo === 'function' ? getCasterInfo() : { cl: 6 };
      const childDice = resolveSpellEffectiveFormula(child, cl);

      // Handle self HP sacrifice if required by Child (e.g. Blade of Blood -5 HP -> 3d6)
      let sacrificeNote = '';
      const hpCost = Number(child.selfHpCost) || 0;
      if (hpCost > 0 && character?.hp) {
        applySpellSelfDamage(hpCost, child.name || pName, false);
        sacrificeNote = ` • -${hpCost} HP Sacrifice (${character.hp.current}/${character.hp.max} HP)`;
      }

      if (childDice) {
        rollSpellOrManeuverFormula(
          childDice,
          `${pName} ➔ ${shortTitle}${sacrificeNote}`,
          child,
          { name: pName }
        );
      } else {
        const childActions = buildChildVariantToastActions(child, { name: pName });
        showDiceTopToast({
          icon: '⚡',
          title: `${pName} ➔ ${shortTitle}`,
          breakdown: child.benefit || child.description || 'Sub-effect applied',
          total: child.shortResult || 'Special Effect',
          actions: childActions
        });
      }
    }

    // Direct dice roller for spells and maneuvers (supports both XdY+Z and flat numbers like '1' or '60')
    function rollSpellOrManeuverFormula(expr, title, sourceItem = null, rootParentItem = null) {
      if (!expr) return;
      const clean = String(expr).trim();
      const effectType = classifySpellOrManeuverEffect(sourceItem || title);
      const unitLabel = (sourceItem && typeof sourceItem === 'object' && sourceItem.unitLabel) ? sourceItem.unitLabel : '';

      // Flat number case (e.g. Cure Minor Wounds = '1', Heal = '60')
      if (/^\d+$/.test(clean)) {
        const flatVal = parseInt(clean, 10) || 0;
        const actions = buildOptionAToastActions(effectType, flatVal, (sourceItem && sourceItem.name) || title);
        const toastIcon = getFormulaDiceIconSvg(clean, effectType === 'heal' ? 'w-6 h-6 text-emerald-400' : (effectType === 'vampiric' ? 'w-6 h-6 text-rose-400' : (effectType === 'temp_hp' ? 'w-6 h-6 text-cyan-400' : 'w-6 h-6 text-amber-400')));
        addDiceHistoryEntry({
          icon: toastIcon,
          title: `${title}`,
          formula: `${flatVal}`,
          breakdown: `Fixed Effect: ${flatVal}`,
          total: flatVal,
          isCrit: false,
          critInfo: ''
        });
        showDiceTopToast({
          icon: toastIcon,
          title: title || 'Spell Effect',
          breakdown: effectType === 'heal' ? `Healing Amount: +${flatVal} HP` : (sourceItem?.benefit || `Effect Value: ${flatVal}`),
          total: effectType === 'heal' ? `+${flatVal}` : (unitLabel ? `${flatVal} ${unitLabel}` : flatVal),
          actions
        }, { replaceId: 'dice-roll-active-toast' });
        if (window.Sheet && window.Sheet.results && typeof window.Sheet.results.publish === 'function') {
          window.Sheet.results.publish({
            kind: effectType === 'heal' ? 'heal' : 'spell',
            title: title || 'Spell Effect',
            summary: effectType === 'heal' ? `+${flatVal} HP` : `${flatVal}${unitLabel ? ' ' + unitLabel : ''}`,
            total: String(flatVal),
            formula: `${flatVal}`,
            breakdown: `Fixed Effect: ${flatVal}`
          });
        }
        return flatVal;
      }

      const match = clean.match(/^(\d+)d(\d+)(?:\s*([+-])\s*(\d+))?$/i);
      if (!match) {
        showToast(`Dice formula: ${expr}`, 'info', { wrap: true });
        return;
      }
      const count = parseInt(match[1], 10);
      const sides = parseInt(match[2], 10);
      const sign = match[3] || '+';
      const mod = match[4] ? parseInt(match[4], 10) * (sign === '-' ? -1 : 1) : 0;

      const mmInfo = (sourceItem && Array.isArray(sourceItem.metamagic) && sourceItem.metamagic.length > 0 && typeof RuleEngine !== 'undefined' && typeof RuleEngine.resolveMetamagic === 'function')
        ? RuleEngine.resolveMetamagic(sourceItem, character)
        : null;
      const mmDmgMode = mmInfo ? mmInfo.damageMode : 'normal';
      const isMaximizeSpell = mmDmgMode === 'maximize' || mmDmgMode === 'maximize_and_empower';
      const isEmpowerSpell = mmDmgMode === 'empower' || mmDmgMode === 'maximize_and_empower';
      const forceMaxDice = Boolean(isMaximizeSpell && !isEmpowerSpell);

      const dice3dList = [];
      const rolls = [];
      let sumOfDice = 0;
      for (let i = 0; i < count; i++) {
        const r = forceMaxDice ? sides : (Math.floor(Math.random() * sides) + 1);
        rolls.push(r);
        sumOfDice += r;
        if (dice3dList.length < 6) {
          dice3dList.push({ type: 'd' + sides, value: r });
        }
      }

      let grandTotal = sumOfDice + mod;
      let breakdownStr = `${count}d${sides} [${rolls.join(', ')}]`;
      if (mod !== 0) breakdownStr += ` ${mod >= 0 ? '+' : '-'} ${Math.abs(mod)}`;
      if (isMaximizeSpell && isEmpowerSpell) {
        const maxVal = count * sides + mod;
        const empBonus = Math.floor((sumOfDice + mod) * 0.5);
        grandTotal = maxVal + empBonus;
        breakdownStr = `Max (${maxVal}) + Empower (+${empBonus} from [${rolls.join(', ')}])`;
      } else if (isMaximizeSpell) {
        grandTotal = count * sides + mod;
        breakdownStr = `Maximized ${count}d${sides} [${rolls.join(', ')}]${mod !== 0 ? ` ${mod >= 0 ? '+' : '-'} ${Math.abs(mod)}` : ''}`;
      } else if (isEmpowerSpell) {
        const baseTot = sumOfDice + mod;
        grandTotal = Math.floor(baseTot * 1.5);
        breakdownStr += ` = ${baseTot} × 1.5`;
      }
      if (unitLabel) breakdownStr += ` • ${unitLabel}`;

      const onDone = () => {
        const actions = buildOptionAToastActions(effectType, grandTotal, (sourceItem && sourceItem.name) || title);
        const toastIcon = getFormulaDiceIconSvg(
          clean,
          effectType === 'heal'
            ? 'w-6 h-6 text-emerald-400'
            : (effectType === 'vampiric'
              ? 'w-6 h-6 text-rose-400'
              : (effectType === 'temp_hp'
                ? 'w-6 h-6 text-cyan-400'
                : 'w-6 h-6 text-amber-400'))
        );

        addDiceHistoryEntry({
          icon: getFormulaDiceIconSvg(clean, 'w-5 h-5 text-amber-400'),
          title: `${title} (${clean})`,
          formula: clean,
          breakdown: breakdownStr,
          total: grandTotal,
          isCrit: false,
          critInfo: ''
        });
        showDiceTopToast({
          icon: toastIcon,
          title: title || 'Dice Roll',
          breakdown: breakdownStr,
          total: effectType === 'heal' ? `+${grandTotal}` : (unitLabel ? `${grandTotal} ${unitLabel}` : grandTotal),
          actions
        }, { replaceId: 'dice-roll-active-toast' });
        if (window.Sheet && window.Sheet.results && typeof window.Sheet.results.publish === 'function') {
          window.Sheet.results.publish({
            kind: effectType === 'heal' ? 'heal' : 'spell',
            title: title || 'Dice Roll',
            summary: effectType === 'heal' ? `+${grandTotal} HP` : `${grandTotal}${unitLabel ? ' ' + unitLabel : ''}`,
            total: String(grandTotal),
            formula: clean,
            breakdown: breakdownStr
          });
        }
      };

      if (window.Dice3D && typeof Dice3D.roll === 'function' && dice3dList.length > 0) {
        showDiceTopToast({
          icon: getFormulaDiceIconSvg(clean, 'w-6 h-6 text-amber-400') || '⚡',
          title: title || 'Dice Roll',
          breakdown: `Rolling dice... [${clean}]`,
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

    // Tome of Battle Maneuvers & Stances
    function renderManeuvers() {
      if (_isCalmSpellsOwned()) { _notifyCalmPrepRender(); return; }
      renderSpellsCockpit();

      const tob = character?.tomeOfBattle || {};
      const readiedList = Array.isArray(tob.readiedManeuvers) ? tob.readiedManeuvers : [];
      const stancesList = Array.isArray(tob.stancesKnown) ? tob.stancesKnown : [];
      const maneuversList = Array.isArray(tob.maneuversKnown) ? tob.maneuversKnown : readiedList;

      const classesStatus = checkCharacterMagicClasses();
      const initInfo = getInitiatorInfo();

      if (!classesStatus.hasMartial) {
        const container = document.getElementById('maneuvers-container');
        if (container) {
          container.innerHTML = `
            <div class="col-span-full py-8 text-center text-slate-500 text-xs italic bg-slate-950/40 rounded-xl border border-dashed border-slate-800 space-y-2">
              <span class="text-2xl block">⚔️</span>
              <p>This character does not have a Martial Adept class (Warblade, Swordsage, Crusader).</p>
            </div>
          `;
        }
        const libTbody = document.getElementById('maneuvers-library-tbody');
        if (libTbody) {
          libTbody.innerHTML = `<tr><td colspan="7" class="py-8 text-center text-slate-500 text-xs italic bg-slate-950/40">This character does not have a Martial Adept class.</td></tr>`;
        }
        const stanceSelect = document.getElementById('active-stance-select');
        if (stanceSelect) stanceSelect.innerHTML = `<option value="">-- No Stance --</option>`;
        const stanceDiscBadge = document.getElementById('active-stance-discipline-badge');
        if (stanceDiscBadge) stanceDiscBadge.textContent = 'No Stance';
        const stanceBenefitEl = document.getElementById('active-stance-benefit-display');
        if (stanceBenefitEl) stanceBenefitEl.textContent = 'No active stance selected';
        return;
      }

      const maxReadied = initInfo.maxReadied || 3;
      const maxKnownManeuvers = initInfo.maxKnownManeuvers || 3;
      const maxKnownStances = initInfo.maxKnownStances || 1;

      // 1. Readied Maneuvers Deck Cards (Fixed slot count = maxReadied)
      const container = document.getElementById('maneuvers-container');
      if (container) {
        container.innerHTML = '';

        const readied = readiedList;
        const totalCards = Math.max(maxReadied, readied.length);

        for (let slotIdx = 0; slotIdx < totalCards; slotIdx++) {
          const m = readied[slotIdx];
          const div = document.createElement('div');

          if (m) {
            const dmgExpr = (() => {
              const blk = (m.effects || []).find(e => e && e.type === 'roll' && (!e.kind || e.kind === 'Damage'));
              return blk?.dice || (blk?.count && blk?.die ? `${blk.count}${blk.die}` : null) || m.damageDice || findDiceExpression(m.notes || m.benefit);
            })();
            div.className = `p-3.5 rounded-xl border flex flex-col justify-between transition-all shadow-md ${
              m.expended 
                ? 'bg-slate-950/70 border-slate-800 opacity-60' 
                : 'bg-gradient-to-br from-slate-900 to-rose-950/40 border-rose-500/50 hover:border-rose-400'
            }`;

            div.innerHTML = `
              <div class="space-y-1.5 mb-3">
                <div class="flex items-center justify-between gap-1">
                  <span class="badge ${m.expended ? 'bg-slate-800 text-slate-400 border-slate-700' : 'bg-rose-950 text-rose-300 border-rose-700'} text-[10px] font-bold">
                    ${m.discipline || 'Iron Heart'} ${m.level || 1}
                  </span>
                  <span class="badge ${m.expended ? 'bg-rose-950/80 text-rose-400 border-rose-800' : 'bg-emerald-950/80 text-emerald-300 border-emerald-700'} text-[10px] font-bold">
                    ${m.expended ? '🔄 Expended' : '⚡ Ready'}
                  </span>
                </div>
                <button type="button" data-action="entity:inspect" data-entity-kind="maneuver" data-entity-id="${UI.escapeAttr(m.id || m.baseEntryId || '')}" data-entity-name="${UI.escapeAttr(m.name || '')}" data-entity-index="${slotIdx}" data-discipline="martial" class="text-left text-xs font-black cursor-pointer hover:underline ${m.expended ? 'line-through text-slate-400 hover:text-slate-200' : 'text-white hover:text-rose-200'}" title="Inspect / Edit in Rule Crafter">${UI.escapeHtml(m.name)}</button>
                <div class="text-[10px] text-amber-300 font-semibold">${m.action || 'Standard Action'}</div>
                <p class="text-[11px] text-slate-300 line-clamp-2">${UI.escapeHtml(m.notes || m.benefit || '-')}</p>
              </div>

              <div class="pt-2 border-t border-slate-800/80 flex items-center justify-end gap-2">
                ${m.expended ? `
                  <button data-action="spells:use-or-recover-maneuver" data-idx="${slotIdx}" class="flex-1 text-xs font-bold py-1 px-2.5 rounded-lg border transition shadow flex items-center justify-center gap-1.5 cursor-pointer bg-emerald-950 hover:bg-emerald-900 text-emerald-300 border-emerald-700" title="Recover Maneuver">
                    <span>🔄</span>
                    <span>Recover</span>
                  </button>
                ` : (dmgExpr ? `
                  <button data-action="spells:use-or-recover-maneuver" data-idx="${slotIdx}" class="flex-1 bg-amber-950/90 hover:bg-amber-800 text-amber-300 hover:text-white border border-amber-600/80 text-xs font-bold font-mono py-1 px-2.5 rounded-lg transition shadow flex items-center justify-center gap-1.5 cursor-pointer" title="Execute Maneuver & Roll Damage (${dmgExpr})">
                    ${getFormulaDiceIconSvg(dmgExpr, 'w-3.5 h-3.5 text-amber-400 shrink-0')}
                    <span>${dmgExpr}</span>
                  </button>
                ` : `
                  <button data-action="spells:use-or-recover-maneuver" data-idx="${slotIdx}" class="flex-1 bg-rose-950 hover:bg-rose-800 text-rose-200 hover:text-white border border-rose-600 text-xs font-bold py-1 px-2.5 rounded-lg transition shadow flex items-center justify-center gap-1.5 cursor-pointer" title="Execute Maneuver (Expend)">
                    <span>⚡</span>
                    <span>Use</span>
                  </button>
                `)}

                <button data-action="spells:toggle-maneuver-readied" data-name="${escape(m.name)}" class="w-6 h-6 inline-flex items-center justify-center bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-rose-400 text-xs rounded-lg border border-slate-700 transition cursor-pointer shrink-0" title="Unready Maneuver (Leaves Empty Slot)">
                  ✕
                </button>
              </div>
            `;
          } else {
            div.className = 'p-3.5 rounded-xl border border-dashed border-rose-500/40 bg-slate-950/40 hover:bg-rose-950/20 flex flex-col justify-between transition-all cursor-pointer group';
            div.setAttribute('data-action', 'spells:open-ready-maneuver-modal');
            div.setAttribute('data-slot-idx', String(slotIdx));
            div.innerHTML = `
              <div class="space-y-1.5 mb-3">
                <div class="flex items-center justify-between gap-1">
                  <span class="badge bg-slate-900 text-slate-500 border border-slate-800 text-[10px] font-bold">Readied Slot #${slotIdx + 1}</span>
                  <span class="badge bg-slate-900 text-rose-300/70 border border-rose-900/50 text-[10px]">Empty Slot</span>
                </div>
                <h4 class="text-xs font-bold text-rose-300/80 group-hover:text-rose-200 italic">+ Ready Maneuver for Combat</h4>
                <p class="text-[11px] text-slate-500">Equip a known maneuver from your Pool: Maneuvers &amp; Stances Known into this readied slot.</p>
              </div>
              <div class="pt-2 border-t border-slate-800/60 flex items-center justify-end">
                <button type="button" data-action="spells:open-ready-maneuver-modal" data-slot-idx="${slotIdx}" class="w-full bg-rose-950/70 hover:bg-rose-900 text-rose-300 hover:text-white border border-dashed border-rose-500/60 text-xs font-bold py-1 px-2.5 rounded-lg transition flex items-center justify-center gap-1 cursor-pointer">
                  <span>⚡</span>
                  <span>+ Ready from Known Pool</span>
                </button>
              </div>
            `;
          }
          container.appendChild(div);
        }
      }

      // Render Type Filter Pills
      const typeFilter = window._maneuverCurrentTypeFilter || 'all';
      const pillsEl = document.getElementById('maneuver-type-filter-pills');
      if (pillsEl) {
        const types = [
          { key: 'all', label: 'All' },
          { key: 'maneuver', label: '⚔️ Maneuvers' },
          { key: 'stance', label: '🥋 Stances' }
        ];
        pillsEl.innerHTML = types.map(t => `
          <button type="button" data-action="spells:maneuver-type-filter" data-type-key="${t.key}" class="h-8 px-2.5 rounded-lg text-xs font-bold transition cursor-pointer border inline-flex items-center justify-center ${
            typeFilter === t.key ? 'bg-rose-800 text-white border-rose-500 shadow' : 'bg-slate-950 text-slate-400 hover:text-white border-slate-800'
          }">${UI.escapeHtml(t.label)}</button>
        `).join('');
      }

      // 2. Maneuvers & Stances Library Table (Fixed quota rows + Right-aligned actions)
      const libTbody = document.getElementById('maneuvers-library-tbody');
      if (libTbody) {
        libTbody.innerHTML = '';
        const searchVal = (document.getElementById('maneuver-filter-search')?.value || '').toLowerCase().trim();
        const discVal = document.getElementById('maneuver-filter-discipline')?.value || 'all';
        const readiedNames = readiedList.map(m => (m.name || '').toLowerCase().trim());

        const maneuvers = maneuversList;
        const stances = stancesList;

        const renderManeuverLibRow = (m) => {
          const isReadied = readiedNames.includes((m.name || '').toLowerCase().trim());
          const dmgExpr = (() => {
            const blk = (m.effects || []).find(e => e && e.type === 'roll' && (!e.kind || e.kind === 'Damage'));
            return blk?.dice || (blk?.count && blk?.die ? `${blk.count}${blk.die}` : null) || m.damageDice || findDiceExpression(m.notes || m.benefit);
          })();
          const mLvl = Number(m.level) || 1;
          const isOverLevel = mLvl > initInfo.maxManeuverLvl;
          const theme = getSpellLevelTheme(mLvl);

          const tr = document.createElement('tr');
          tr.className = `transition border-l-4 ${theme.borderLeft} ${
            isOverLevel 
              ? 'opacity-40 grayscale-[35%] bg-slate-950/60' 
              : `hover:bg-slate-900/60 ${theme.rowBg}`
          }`;
          tr.innerHTML = `
            <td class="py-2.5 px-3 text-center align-middle">
              <span class="badge ${theme.badge} text-[10px] font-bold font-mono px-2 py-0.5">${mLvl}</span>
            </td>
            <td class="py-2.5 px-3 font-bold text-white align-middle">
              <div class="flex items-center gap-2 whitespace-nowrap">
                <span>⚔️</span>
                <button type="button" data-action="entity:inspect" data-entity-kind="maneuver" data-entity-id="${UI.escapeAttr(m.id || m.baseEntryId || '')}" data-entity-name="${UI.escapeAttr(m.name || '')}" data-discipline="martial" class="text-left font-bold cursor-pointer hover:underline ${isOverLevel ? 'text-slate-400 hover:text-slate-200' : 'text-white hover:text-rose-200'}" title="Inspect / Edit in Rule Crafter">${UI.escapeHtml(m.name)}</button>
                ${isOverLevel ? `<span class="text-[10px] font-mono px-1.5 rounded bg-rose-950/90 text-rose-300 border border-rose-800/80 font-bold shrink-0">IL Too Low (Max: ${initInfo.maxManeuverLvl})</span>` : ''}
              </div>
            </td>
            <td class="py-2.5 px-3 text-slate-300">
              <span class="badge bg-rose-950/60 text-rose-300 border border-rose-800/80 text-[10px] font-semibold">${m.discipline || 'Iron Heart'}</span>
            </td>
            <td class="py-2.5 px-3 text-center text-amber-300 text-[11px] whitespace-nowrap font-medium" title="${m.action || 'Standard Action'}">${formatActionShort(m.action)}</td>
            <td class="py-2.5 px-3 text-slate-300 text-[11px]">${UI.escapeHtml(m.notes || m.benefit || '-')}</td>
            <td class="py-2.5 px-3 text-right align-middle">
              <div class="flex items-center justify-end gap-2 w-full">
                ${dmgExpr ? `
                  <button data-action="spells:roll-formula" data-expr="${dmgExpr}" data-title="${escape(`${m.name} Damage`)}" class="h-7 bg-amber-950/90 hover:bg-amber-800 text-amber-300 hover:text-white text-xs font-bold font-mono px-2 rounded-lg border border-amber-600/80 shadow transition inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap" title="Roll Damage Dice (${dmgExpr})">
                    ${getFormulaDiceIconSvg(dmgExpr, 'w-3.5 h-3.5 text-amber-400 shrink-0')}
                    <span>${dmgExpr}</span>
                  </button>
                ` : ''}
                ${isReadied ? `
                  <button data-action="spells:toggle-maneuver-readied" data-name="${escape(m.name)}" class="h-7 min-w-[115px] bg-emerald-950/80 hover:bg-emerald-900 text-emerald-300 border border-emerald-700 text-xs font-bold px-2.5 rounded-lg transition shadow inline-flex items-center justify-center cursor-pointer whitespace-nowrap">
                    ✓ Readied
                  </button>
                ` : `
                  <button data-action="spells:toggle-maneuver-readied" data-name="${escape(m.name)}" ${readiedList.length >= maxReadied ? 'disabled' : ''} class="h-7 min-w-[115px] bg-slate-800 hover:bg-rose-900 disabled:opacity-40 text-slate-300 hover:text-white border border-slate-700 hover:border-rose-600 text-xs font-bold px-2.5 rounded-lg transition shadow inline-flex items-center justify-center cursor-pointer whitespace-nowrap">
                    + Ready
                  </button>
                `}
                <button data-action="spells:delete-maneuver" data-name="${escape(m.name)}" data-stance="false" class="w-6 h-6 inline-flex items-center justify-center text-slate-500 hover:text-rose-400 text-xs transition cursor-pointer shrink-0" title="Remove Maneuver (Leaves Empty Slot)">
                  🗑️
                </button>
              </div>
            </td>
          `;
          libTbody.appendChild(tr);
        };

        const renderEmptyManeuverLibRow = (slotNum, slotCeiling = initInfo.maxManeuverLvl) => {
          const tr = document.createElement('tr');
          tr.className = 'hover:bg-rose-950/20 transition cursor-pointer group bg-slate-950/20';
          tr.setAttribute('data-action', 'spells:open-maneuver-picker');
          tr.setAttribute('data-picker-type', 'Maneuver');
          tr.innerHTML = `
            <td class="py-2.5 px-3 text-rose-400/60 font-bold font-mono text-center" title="Tome of Battle RAW Slot Ceiling: Up to Level ${slotCeiling}">≤${slotCeiling}</td>
            <td class="py-2.5 px-3">
              <button type="button" data-action="spells:open-maneuver-picker" data-picker-type="Maneuver" class="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-300/80 group-hover:text-rose-100 cursor-pointer">
                <span class="w-4 h-4 rounded border border-dashed border-rose-500/70 bg-rose-950/60 flex items-center justify-center text-[10px] text-rose-300 group-hover:bg-rose-800 transition">+</span>
                <span class="italic">+ Select Maneuver (Empty Slot #${slotNum} • Max Lvl ${slotCeiling})</span>
              </button>
            </td>
            <td class="py-2.5 px-3 text-slate-500 text-[10px] italic">-</td>
            <td class="py-2.5 px-3 text-slate-500 text-[10px] italic">Maneuver</td>
            <td class="py-2.5 px-3 text-slate-500 text-[11px] italic">This maneuver slot is empty. Click to learn a maneuver up to Level ${slotCeiling} (Tome of Battle progression).</td>
            <td class="py-2.5 px-3 text-right align-middle">
              <div class="flex items-center justify-end gap-2 w-full">
                <button type="button" data-action="spells:open-maneuver-picker" data-picker-type="Maneuver" class="h-7 min-w-[115px] bg-rose-950/80 hover:bg-rose-900 text-rose-300 hover:text-white border border-dashed border-rose-500/80 text-xs font-bold px-2.5 rounded-lg transition shadow-sm inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap">
                  <span>⚔️</span>
                  <span>+ Select Maneuver</span>
                </button>
                <span class="w-6 h-6 shrink-0 inline-block"></span>
              </div>
            </td>
          `;
          libTbody.appendChild(tr);
        };

        const renderStanceLibRow = (st) => {
          const isActive = (character.activeStance || '').toLowerCase().trim() === (st.name || '').toLowerCase().trim();
          const dmgExpr = (() => {
            const blk = (st.effects || []).find(e => e && e.type === 'roll' && (!e.kind || e.kind === 'Damage'));
            return blk?.dice || (blk?.count && blk?.die ? `${blk.count}${blk.die}` : null) || st.damageDice || findDiceExpression(st.benefit);
          })();
          const tr = document.createElement('tr');
          tr.className = 'hover:bg-slate-900/60 transition bg-slate-950/30';
          tr.innerHTML = `
            <td class="py-2.5 px-3 text-teal-400 font-bold font-mono text-center">${st.level || 1}</td>
            <td class="py-2.5 px-3 font-bold text-teal-300 align-middle">
              <div class="flex items-center gap-2 whitespace-nowrap">
                <span>🥋</span>
                <button type="button" data-action="entity:inspect" data-entity-kind="maneuver" data-entity-id="${UI.escapeAttr(st.id || st.baseEntryId || '')}" data-entity-name="${UI.escapeAttr(st.name || '')}" data-discipline="martial" class="text-left font-bold text-teal-300 hover:text-white cursor-pointer hover:underline" title="Inspect / Edit in Rule Crafter">${UI.escapeHtml(st.name)}</button>
              </div>
            </td>
            <td class="py-2.5 px-3 text-slate-300">
              <span class="badge bg-teal-950/60 text-teal-300 border border-teal-800/80 text-[10px] font-semibold">${st.discipline || 'Iron Heart'}</span>
            </td>
            <td class="py-2.5 px-3 text-center text-teal-300 text-[11px] whitespace-nowrap font-medium" title="Stance • Swift Action">Stance • Swift</td>
            <td class="py-2.5 px-3 text-slate-300 text-[11px]">${UI.escapeHtml(st.benefit || '-')}</td>
            <td class="py-2.5 px-3 text-right align-middle">
              <div class="flex items-center justify-end gap-2 w-full">
                ${dmgExpr ? `
                  <button data-action="spells:roll-formula" data-expr="${dmgExpr}" data-title="${escape(`${st.name} Damage`)}" class="h-7 bg-amber-950/90 hover:bg-amber-800 text-amber-300 hover:text-white text-xs font-bold font-mono px-2 rounded-lg border border-amber-600/80 shadow transition inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap" title="Roll Stance Damage (${dmgExpr})">
                    ${getFormulaDiceIconSvg(dmgExpr, 'w-3.5 h-3.5 text-amber-400 shrink-0')}
                    <span>${dmgExpr}</span>
                  </button>
                ` : ''}
                ${isActive ? `
                  <button data-action="spells:select-stance" data-name="None" class="h-7 min-w-[115px] rounded-lg bg-teal-950 hover:bg-rose-950 text-teal-300 hover:text-rose-300 border border-teal-600 hover:border-rose-600 text-xs font-bold px-2.5 transition shadow inline-flex items-center justify-center cursor-pointer whitespace-nowrap" title="Click to exit active stance">
                    ✓ Active Stance
                  </button>
                ` : `
                  <button data-action="spells:select-stance" data-name="${escape(st.name)}" class="h-7 min-w-[115px] bg-slate-800 hover:bg-teal-900 text-teal-300 border border-slate-700 hover:border-teal-600 text-xs font-bold px-2.5 rounded-lg transition shadow inline-flex items-center justify-center cursor-pointer whitespace-nowrap">
                    Enter Stance
                  </button>
                `}
                <button data-action="spells:delete-maneuver" data-name="${escape(st.name)}" data-stance="true" class="w-6 h-6 inline-flex items-center justify-center text-slate-500 hover:text-rose-400 text-xs transition cursor-pointer shrink-0" title="Remove Stance (Leaves Empty Slot)">
                  🗑️
                </button>
              </div>
            </td>
          `;
          libTbody.appendChild(tr);
        };

        const renderEmptyStanceLibRow = (slotNum, slotCeiling = initInfo.maxManeuverLvl) => {
          const tr = document.createElement('tr');
          tr.className = 'hover:bg-teal-950/20 transition cursor-pointer group bg-slate-950/20';
          tr.setAttribute('data-action', 'spells:open-maneuver-picker');
          tr.setAttribute('data-picker-type', 'Stance');
          tr.innerHTML = `
            <td class="py-2.5 px-3 text-teal-400/60 font-bold font-mono text-center" title="Tome of Battle RAW Stance Slot Ceiling: Up to Level ${slotCeiling}">≤${slotCeiling}</td>
            <td class="py-2.5 px-3">
              <button type="button" data-action="spells:open-maneuver-picker" data-picker-type="Stance" class="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-300/80 group-hover:text-teal-100 cursor-pointer">
                <span class="w-4 h-4 rounded border border-dashed border-teal-500/70 bg-teal-950/60 flex items-center justify-center text-[10px] text-teal-300 group-hover:bg-teal-800 transition">+</span>
                <span class="italic">+ Select Stance (Empty Stance Slot #${slotNum} • Max Lvl ${slotCeiling})</span>
              </button>
            </td>
            <td class="py-2.5 px-3 text-slate-500 text-[10px] italic">-</td>
            <td class="py-2.5 px-3 text-teal-500/70 text-[10px] italic">Stance</td>
            <td class="py-2.5 px-3 text-slate-500 text-[11px] italic">This stance slot is empty. Click to learn a martial stance up to Level ${slotCeiling} (Tome of Battle progression).</td>
            <td class="py-2.5 px-3 text-right align-middle">
              <div class="flex items-center justify-end gap-2 w-full">
                <button type="button" data-action="spells:open-maneuver-picker" data-picker-type="Stance" class="h-7 min-w-[115px] bg-teal-950/80 hover:bg-teal-900 text-teal-300 hover:text-white border border-dashed border-teal-500/80 text-xs font-bold px-2.5 rounded-lg transition shadow-sm inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap">
                  <span>🥋</span>
                  <span>+ Select Stance</span>
                </button>
                <span class="w-6 h-6 shrink-0 inline-block"></span>
              </div>
            </td>
          `;
          libTbody.appendChild(tr);
        };

        const isFiltering = Boolean(searchVal || discVal !== 'all');
        const remainingManeuverCeilings = computeRemainingMartialSlotCeilings(maneuvers, initInfo.maneuverSlotCeilings);
        const remainingStanceCeilings = computeRemainingMartialSlotCeilings(stances, initInfo.stanceSlotCeilings);

        if (typeFilter === 'all' || typeFilter === 'maneuver') {
          if (isFiltering) {
            maneuvers.filter(m => {
              if (discVal !== 'all' && (m.discipline || '').toLowerCase() !== discVal.toLowerCase()) return false;
              if (searchVal) {
                const str = `${m.name || ''} ${m.discipline || ''} ${m.notes || ''} ${m.benefit || ''}`.toLowerCase();
                if (!str.includes(searchVal)) return false;
              }
              return true;
            }).forEach(m => renderManeuverLibRow(m));
          } else {
            const totalMRows = Math.max(maxKnownManeuvers, maneuvers.length);
            let emptyIdx = 0;
            for (let i = 0; i < totalMRows; i++) {
              if (i < maneuvers.length) {
                renderManeuverLibRow(maneuvers[i]);
              } else {
                const slotCeiling = remainingManeuverCeilings[emptyIdx] ?? initInfo.maxManeuverLvl;
                emptyIdx++;
                renderEmptyManeuverLibRow(i + 1, slotCeiling);
              }
            }
          }
        }

        if (typeFilter === 'all' || typeFilter === 'stance') {
          if (isFiltering) {
            stances.filter(st => {
              if (discVal !== 'all' && (st.discipline || '').toLowerCase() !== discVal.toLowerCase()) return false;
              if (searchVal) {
                const str = `${st.name || ''} ${st.discipline || ''} ${st.benefit || ''}`.toLowerCase();
                if (!str.includes(searchVal)) return false;
              }
              return true;
            }).forEach(st => renderStanceLibRow(st));
          } else {
            const totalSRows = Math.max(maxKnownStances, stances.length);
            let emptySIdx = 0;
            for (let i = 0; i < totalSRows; i++) {
              if (i < stances.length) {
                renderStanceLibRow(stances[i]);
              } else {
                const slotCeiling = remainingStanceCeilings[emptySIdx] ?? initInfo.maxManeuverLvl;
                emptySIdx++;
                renderEmptyStanceLibRow(i + 1, slotCeiling);
              }
            }
          }
        }

        if (libTbody.children.length === 0) {
          libTbody.innerHTML = `<tr><td colspan="6" class="py-8 text-center text-slate-500 text-xs italic bg-slate-950/40">No matching maneuvers or stances found in your known pool.</td></tr>`;
        }
      }
    }

    function setManeuverTypeFilter(typeKey) {
      window._maneuverCurrentTypeFilter = typeKey;
      renderManeuvers();
    }

    function openManeuverPickerModal(type = 'Maneuver', preselectLevel = 'all') {
      window._spellPickerTargetPool = 'martial';
      openSpellManeuverPickerModal(type, preselectLevel !== undefined && preselectLevel !== null ? preselectLevel : 'all');
    }

    function openReadyManeuverFromPoolModal(slotIdx = 0) {
      if (window.CalmModals && window.CalmModals.isCalmActive()) {
        window.CalmModals.openReadyManeuverModal(slotIdx);
        return;
      }
      let modal = document.getElementById('maneuver-ready-pool-modal');
      if (!modal) {
        modal = document.createElement('div');
        modal.id = 'maneuver-ready-pool-modal';
        modal.setAttribute('role', 'dialog');
        modal.setAttribute('aria-modal', 'true');
        modal.setAttribute('data-calm-modal', '1');
        modal.className = 'fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4 overflow-y-auto hidden';
        modal.addEventListener('click', (e) => {
          if (e.target === modal) closeReadyManeuverFromPoolModal();
        });
        document.body.appendChild(modal);
      } else {
        modal.setAttribute('role', 'dialog');
        modal.setAttribute('aria-modal', 'true');
        modal.setAttribute('data-calm-modal', '1');
      }

      const initInfo = getInitiatorInfo();
      const maxReadied = initInfo.maxReadied || 3;
      const readied = character?.tomeOfBattle?.readiedManeuvers || [];
      const readiedNames = readied.map(m => (m.name || '').toLowerCase().trim());
      const known = (character?.tomeOfBattle?.maneuversKnown || []).slice().sort((a, b) => {
        const lA = Number(a.level) || 1;
        const lB = Number(b.level) || 1;
        if (lA !== lB) return lA - lB;
        return String(a.name || '').localeCompare(String(b.name || ''));
      });
      const unreadied = known.filter(m => !readiedNames.includes((m.name || '').toLowerCase().trim()));

      let bodyHtml = '';
      if (unreadied.length === 0) {
        bodyHtml = `
          <div class="py-6 text-center space-y-3">
            <div class="text-3xl">📚</div>
            <p class="text-xs text-slate-300 font-bold">
              ${known.length === 0
                ? 'No maneuvers found in your Maneuvers &amp; Stances Known Pool yet.'
                : 'All maneuvers in your Known Pool are already readied in your combat deck.'}
            </p>
            <p class="text-[11px] text-slate-400">
              First learn maneuvers into your <strong>Pool: Maneuvers &amp; Stances Known</strong>, then ready them into your active combat slots.
            </p>
            <div class="pt-2 flex flex-wrap items-center justify-center gap-2">
              <button type="button" data-action="spells:learn-maneuver-from-ready-modal" class="calm-modal-btn-primary px-3.5 py-2 bg-rose-700 hover:bg-rose-600 text-white rounded-lg text-xs font-bold transition shadow border border-rose-500 cursor-pointer inline-flex items-center gap-1.5">
                <span>⚔️</span>
                <span>+ Learn New Maneuver to Known Pool (${known.length}/${initInfo.maxKnownManeuvers || 0})</span>
              </button>
            </div>
          </div>
        `;
      } else {
        bodyHtml = unreadied.map(m => {
          const dmgExpr = (() => {
            const blk = (m.effects || []).find(e => e && e.type === 'roll' && (!e.kind || e.kind === 'Damage'));
            return blk?.dice || (blk?.count && blk?.die ? `${blk.count}${blk.die}` : null) || m.damageDice || findDiceExpression(m.notes || m.benefit);
          })();
          const mLvl = Number(m.level) || 1;
          return `
            <div class="p-3 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-800 hover:border-rose-500/60 transition flex items-center justify-between gap-3">
              <div class="min-w-0 flex-1 space-y-1">
                <div class="flex items-center gap-2 flex-wrap">
                  <span class="badge bg-rose-950 text-rose-300 border border-rose-700 text-[10px] font-bold font-mono">Lvl ${mLvl}</span>
                  <span class="text-xs font-extrabold text-white">${UI.escapeHtml(m.name)}</span>
                  <span class="badge bg-slate-950 text-rose-300 border text-[10px] font-semibold">${m.discipline || 'Iron Heart'}</span>
                  <span class="text-[10px] text-amber-300 font-semibold">${m.action || 'Standard Action'}</span>
                  ${dmgExpr ? `<span class="badge bg-amber-950/90 text-amber-300 border border-amber-700/70 text-[10px] font-mono font-bold">${dmgExpr}</span>` : ''}
                </div>
                <div class="text-[11px] text-slate-300 line-clamp-2">${UI.escapeHtml(m.notes || m.benefit || '-')}</div>
              </div>
              <div class="shrink-0">
                <button type="button" data-action="spells:ready-maneuver-from-modal" data-name="${escape(m.name)}" class="px-3 py-1.5 bg-rose-700 hover:bg-rose-600 text-white rounded-lg text-xs font-bold border border-rose-500 transition shadow flex items-center gap-1 cursor-pointer whitespace-nowrap">
                  <span>⚡</span>
                  <span>Ready</span>
                </button>
              </div>
            </div>
          `;
        }).join('');
      }

      modal.innerHTML = `
        <div class="calm-modal-card bg-slate-950 border border-rose-500/70 rounded-2xl max-w-xl w-full shadow-2xl overflow-hidden flex flex-col">
          <div class="calm-modal-head bg-slate-950 px-4 py-3 border-b border-slate-800 flex items-center justify-between gap-3">
            <div class="flex items-center gap-2.5">
              <div class="w-8 h-8 rounded-lg bg-slate-900 border border-slate-700 flex items-center justify-center text-base">⚡</div>
              <div>
                <h3 class="calm-modal-title text-xs md:text-sm font-extrabold text-white">Ready Maneuver: Slot #${slotIdx + 1}</h3>
                <p class="calm-modal-sub text-[11px] text-slate-400">Select from your Known Maneuver Pool (${readied.length} / ${maxReadied} Readied)</p>
              </div>
            </div>
            <button type="button" data-action="spells:close-ready-maneuver-modal" class="calm-modal-close w-7 h-7 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white border border-slate-700 flex items-center justify-center text-xs cursor-pointer">✕</button>
          </div>
          <div class="calm-modal-body p-4 space-y-2.5 overflow-y-auto flex-1">
            ${bodyHtml}
          </div>
          <div class="calm-modal-foot bg-slate-900/90 px-4 py-2.5 border-t border-slate-800 flex items-center ${unreadied.length > 0 ? 'justify-between' : 'justify-end'} gap-2">
            ${unreadied.length > 0 ? `<button type="button" data-action="spells:learn-maneuver-from-ready-modal" class="calm-modal-btn-secondary px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-rose-950 text-rose-300 hover:text-white border border-rose-800/60 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"><span>📚</span><span>+ Learn New Maneuver to Pool (${known.length}/${initInfo.maxKnownManeuvers || 0})</span></button>` : ''}
            <button type="button" data-action="spells:close-ready-maneuver-modal" class="calm-modal-btn-secondary px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 text-xs font-bold transition cursor-pointer">Close</button>
          </div>
        </div>
      `;

      modal.classList.remove('hidden');
    }

    function closeReadyManeuverFromPoolModal() {
      const modal = document.getElementById('maneuver-ready-pool-modal');
      if (modal) modal.classList.add('hidden');
    }

    function readyKnownManeuverFromModal(escapedName) {
      toggleManeuverReadied(escapedName);
      closeReadyManeuverFromPoolModal();
    }

    function useOrRecoverManeuver(idx) {
      const m = character?.tomeOfBattle?.readiedManeuvers?.[idx];
      if (!m) return;
      const wasExpended = Boolean(m.expended);
      const mName = m.name;
      const mDiscipline = m.discipline;
      const dmgExpr = (() => {
        const blk = (m.effects || []).find(e => e && e.type === 'roll' && (!e.kind || e.kind === 'Damage'));
        return blk?.dice || (blk?.count && blk?.die ? `${blk.count}${blk.die}` : null) || m.damageDice || findDiceExpression(m.notes || m.benefit);
      })();
      const isCalmSpellsOwned = _isCalmSpellsOwned();

      // Strike maneuvers execute through the active weapon attack chain (rolling weapon attack + weapon damage + strike bonus & expending atomically).
      const hydratedManeuver = (typeof window !== 'undefined' && window.SrdCompendium && !m.subType)
        ? ((m.id && window.SrdCompendium.getById && window.SrdCompendium.getById(m.id))
          || (m.name && window.SrdCompendium.getByName && window.SrdCompendium.getByName(m.name)))
        : null;
      const typeBlob = `${m.subType || ''} ${m.type || ''} ${m.category || ''} ${hydratedManeuver?.subType || ''} ${hydratedManeuver?.spell?.subType || ''}`;
      const isStrike = !wasExpended && /strike/i.test(typeBlob);
      if (isStrike && typeof rollAttackChainItemByIndex === 'function' && typeof computeCombatAttackChain === 'function') {
        if (character.tactical?.totalDefense) {
          rollAttackChainItemByIndex(0);
          return;
        }
        const chain = computeCombatAttackChain(character);
        if (Array.isArray(chain) && chain.length > 0) {
          if (!Array.isArray(character.tacticalRiders)) character.tacticalRiders = [];
          const mLow = String(mName || '').toLowerCase();
          let rider = character.tacticalRiders.find(r => r && r.source === 'Maneuver' && String(r.name || '').toLowerCase() === mLow);
          let pushedTemp = false;
          if (!rider) {
            rider = {
              id: `maneuver-strike-${idx}`,
              name: mName,
              source: 'Maneuver',
              active: true,
              _tempStrike: true,
              dice: dmgExpr || '',
              dmgType: 'Strike',
              effects: dmgExpr ? [{ type: 'roll', kind: 'Damage', dice: dmgExpr }] : []
            };
            character.tacticalRiders.push(rider);
            pushedTemp = true;
          } else {
            rider.active = true;
          }
          try {
            rollAttackChainItemByIndex(0);
          } finally {
            if (pushedTemp) {
              character.tacticalRiders = character.tacticalRiders.filter(r => r && !r._tempStrike);
            }
          }
          return;
        }
      }

      if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
        CharStore.dispatch({
          type: 'spells/expendOrRecoverManeuver',
          payload: { slotIdx: idx, index: idx, name: mName, mode: wasExpended ? 'recover' : 'expend' },
          meta: {
            label: wasExpended ? `Recover Maneuver (${mName})` : `Execute Maneuver (${mName})`,
            lightSpellRecompute: true,
            cloudSync: false
          }
        });
        const out = CharStore.getLastOutcome();
        if (!out || out.status === 'not_found') return;
      } else {
        m.expended = !wasExpended;
        saveStateToStorage(false);
      }
      if (wasExpended) {
        if (!isCalmSpellsOwned) renderManeuvers();
        showDiceTopToast({
          icon: '🔄',
          title: mName,
          breakdown: 'Maneuver recovered and ready for use',
          total: 'Ready'
        });
      } else {
        if (typeof consumeActionEconomy === 'function') consumeActionEconomy(m, mName);
        if (!isCalmSpellsOwned) renderManeuvers();
        if (dmgExpr) {
          rollSpellOrManeuverFormula(dmgExpr, `${mName} (Maneuver Executed)`, m);
        } else {
          showDiceTopToast({
            icon: '⚡',
            title: mName,
            breakdown: `${mDiscipline || 'Martial'} maneuver executed`,
            total: 'Expended',
          });
        }
      }
    }

    function toggleManeuverReadied(escapedName) {
      const name = unescape(escapedName);
      const cleanName = (name || '').toLowerCase().trim();
      const readied = character?.tomeOfBattle?.readiedManeuvers || [];
      const existingIdx = readied.findIndex(m => (m.name || '').toLowerCase().trim() === cleanName);
      const { maxReadied } = getInitiatorInfo();

      if (existingIdx >= 0) {
        if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
          CharStore.dispatch({
            type: 'spells/toggleManeuverReadied',
            payload: { name, maxReadied },
            meta: { label: `Unready Maneuver (${name})` }
          });
        } else {
          readied.splice(existingIdx, 1);
          saveStateToStorage(true);
        }
        showDiceTopToast({
          icon: '⚔️',
          title: 'Maneuver Unreadied',
          breakdown: `"${name}" unreadied from active deck (Slot left empty)`,
          total: '-1 Readied'
        });
      } else {
        if (readied.length >= maxReadied) {
          showToast(`Your maximum readied maneuver quota is full (${maxReadied}/${maxReadied}). Unready a maneuver first.`, 'error', { wrap: true });
          return;
        }
        const knownItem = (character?.tomeOfBattle?.maneuversKnown || []).find(m => (m.name || '').toLowerCase().trim() === cleanName);
        if (knownItem) {
          if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
            CharStore.dispatch({
              type: 'spells/toggleManeuverReadied',
              payload: { name, maxReadied },
              meta: { label: `Ready Maneuver (${name})` }
            });
          } else {
            readied.push({ ...knownItem, expended: false });
            saveStateToStorage(true);
          }
          showDiceTopToast({
            icon: '⚡',
            title: 'Maneuver Readied',
            breakdown: `"${name}" readied into your active combat deck`,
            total: '+1 Readied'
          });
        }
      }

      if (typeof syncAutomatedCombatPins === 'function') syncAutomatedCombatPins(character);
      renderManeuvers();
    }

    function recoverAllManeuvers() {
      if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
        CharStore.dispatch({
          type: 'spells/expendOrRecoverManeuver',
          payload: { recoverAll: true, mode: 'recoverAll' },
          meta: { label: 'Recover All Maneuvers', lightSpellRecompute: true, cloudSync: false }
        });
      } else {
        (character?.tomeOfBattle?.readiedManeuvers || []).forEach(m => m.expended = false);
        if (character) character.lastModified = new Date().toISOString();
        saveStateToStorage(false);
      }
      if (typeof consumeActionEconomy === 'function') consumeActionEconomy('swift', 'Recover Maneuvers');
      if (!_isCalmSpellsOwned()) {
        renderManeuvers();
      }
      showDiceTopToast({
        icon: '⚔️',
        title: 'Maneuvers Recovered',
        breakdown: 'All Tome of Battle maneuvers recovered (Swift Action Recover)',
        total: 'Recovered'
      });
    }

    function onStanceChange() {
      const selectEl = document.getElementById('active-stance-select');
      const nextStance = selectEl ? selectEl.value : (character?.activeStance || 'None');
      if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
        CharStore.dispatch({
          type: 'spells/selectStance',
          payload: { name: nextStance },
          meta: { label: `Change Stance (${nextStance})` }
        });
      } else {
        character.activeStance = nextStance;
        saveStateToStorage();
      }
      if (nextStance && nextStance !== 'None' && typeof consumeActionEconomy === 'function') {
        consumeActionEconomy('swift', `Stance: ${nextStance}`);
      }
      if (typeof syncAutomatedCombatPins === 'function') syncAutomatedCombatPins(character);
      recalculateOffense();
      renderSpellsCockpit();
      renderManeuvers();
    }

    function selectStanceDirectly(escapedName) {
      const name = unescape(escapedName);
      if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
        CharStore.dispatch({
          type: 'spells/selectStance',
          payload: { name },
          meta: { label: (!name || name === 'None') ? 'Exit Stance' : `Enter Stance (${name})` }
        });
      } else {
        character.activeStance = name;
        saveStateToStorage();
      }
      if (name && name !== 'None' && typeof consumeActionEconomy === 'function') {
        consumeActionEconomy('swift', `Stance: ${name}`);
      }
      if (!(typeof window !== 'undefined' && window.Sheet && window.Sheet.regions && window.Sheet.regions.owns('combat'))) {
        if (typeof syncAutomatedCombatPins === 'function') syncAutomatedCombatPins(character);
        recalculateOffense();
      }
      renderSpellsCockpit();
      renderManeuvers();
      showDiceTopToast({
        icon: '🥋',
        title: (!name || name === 'None') ? 'Stance Exited' : 'Stance Changed',
        breakdown: (!name || name === 'None') ? 'Exited active martial stance (No stance active)' : `"${name}" is now your active martial stance`,
        total: (!name || name === 'None') ? 'None' : 'Active'
      });
    }

    function deleteManeuverFromLibrary(escapedName, isStance) {
      const name = unescape(escapedName);
      const cleanName = (name || '').toLowerCase().trim();

      if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
        CharStore.dispatch({
          type: 'spells/removeManeuverOrStance',
          payload: { name, isStance: Boolean(isStance) },
          meta: { label: `Remove ${isStance ? 'Stance' : 'Maneuver'} (${name})` }
        });
      } else {
        if (isStance) {
          const idx = (character.tomeOfBattle?.stancesKnown || []).findIndex(st => (st.name || '').toLowerCase().trim() === cleanName);
          if (idx >= 0) {
            character.tomeOfBattle.stancesKnown.splice(idx, 1);
            if (character.activeStance === name) character.activeStance = 'None';
          }
        } else {
          const idx = (character.tomeOfBattle?.maneuversKnown || []).findIndex(m => (m.name || '').toLowerCase().trim() === cleanName);
          if (idx >= 0) {
            character.tomeOfBattle.maneuversKnown.splice(idx, 1);
          }
          const rIdx = (character.tomeOfBattle?.readiedManeuvers || []).findIndex(m => (m.name || '').toLowerCase().trim() === cleanName);
          if (rIdx >= 0) {
            character.tomeOfBattle.readiedManeuvers.splice(rIdx, 1);
          }
        }
        saveStateToStorage(true);
      }

      if (typeof syncAutomatedCombatPins === 'function') syncAutomatedCombatPins(character);
      renderManeuvers();
      showDiceTopToast({
        icon: '🗑️',
        title: 'Ability Removed',
        breakdown: `"${name}" removed. Slot left empty.`,
        total: 'Slot Empty'
      });
    }

    function getSpellsKnownQuota(lvl) {
      const numLvl = Number(lvl) || 0;
      const knownCount = (character?.spellcasting?.knownSpells || []).filter(s => Number(s.level || 0) === numLvl).length;
      const { cl, hasClass, primaryClass } = getCasterInfo();
      const spellsView = getSpellsView();
      const slot = spellsView?.slotsByLevelView?.spontaneous?.[numLvl] || character?.spellcasting?.slots?.find(s => Number(s.level) === numLvl);

      if (!hasClass || Number(cl) <= 0) {
        if (slot && (Number(slot.dmBonus) || 0) > 0) {
          return Math.max(Number(slot.dmBonus) || 0, knownCount);
        }
        return Math.max(0, knownCount);
      }

      if (slot && typeof slot.known === 'number' && slot.known > 0) {
        return slot.known;
      }
      if (slot && Number(slot.daily) > 0) {
        return Math.max(1, Number(slot.daily) || 1);
      }

      const casterLvl = Math.min(20, Math.max(1, Number(cl) || 1));

      const sorcKnownTable = [
        [],
        [4, 2],
        [5, 2],
        [5, 3],
        [6, 3, 1],
        [6, 4, 2],
        [7, 4, 2, 1],
        [7, 5, 3, 2],
        [8, 5, 3, 2, 1],
        [8, 5, 4, 3, 2],
        [9, 5, 4, 3, 2, 1],
        [9, 5, 5, 3, 2, 2],
        [9, 5, 5, 4, 3, 2, 1],
        [9, 5, 5, 4, 3, 2, 2],
        [9, 5, 5, 4, 4, 3, 2, 1],
        [9, 5, 5, 4, 4, 3, 2, 2],
        [9, 5, 5, 4, 4, 3, 3, 2, 1],
        [9, 5, 5, 4, 4, 3, 3, 2, 2],
        [9, 5, 5, 4, 4, 3, 3, 3, 2, 1],
        [9, 5, 5, 4, 4, 3, 3, 3, 3, 2],
        [9, 5, 5, 4, 4, 3, 3, 3, 3, 3]
      ];

      const bardKnownTable = [
        [],
        [4],
        [5, 2],
        [6, 3],
        [6, 3, 2],
        [6, 4, 3],
        [6, 4, 3],
        [6, 4, 4, 2],
        [6, 4, 4, 3],
        [6, 4, 4, 3],
        [6, 4, 4, 4, 2],
        [6, 4, 4, 4, 3],
        [6, 4, 4, 4, 3],
        [6, 4, 4, 4, 4, 2],
        [6, 4, 4, 4, 4, 3],
        [6, 4, 4, 4, 4, 3],
        [6, 4, 4, 4, 4, 4, 2],
        [6, 4, 4, 4, 4, 4, 3],
        [6, 4, 4, 4, 4, 4, 3],
        [6, 4, 4, 4, 4, 4, 4],
        [6, 4, 4, 4, 4, 4, 4]
      ];

      const cls = (primaryClass || '').toLowerCase();
      const table = cls.includes('bard') ? bardKnownTable : sorcKnownTable;
      const row = table[casterLvl];
      if (row && typeof row[numLvl] === 'number') {
        return row[numLvl];
      }

      return Math.max(0, knownCount);
    }

    // Spells granted at will by an entry's `grants` (grantType "spell_at_will", e.g. homebrew). They carry no
    // math, so they are listed as records with their description: a named spell (targetId) resolves to the DB /
    // SRD entry when one exists, else it keeps the granting entry's text; a filter grant ("a 1st-level Abjuration
    // spell you know") is listed as that choice with the granting entry's benefit line.
    function getGrantedAtWillSpellRecords(charObj) {
      const grants = (charObj && charObj.grantedCapabilities && Array.isArray(charObj.grantedCapabilities.spellsAtWill))
        ? charObj.grantedCapabilities.spellsAtWill : [];
      if (!grants.length) return [];
      // The granting entry may live only on the character (a boon in specialAbilities carries its full record),
      // so the character's own lists are searched as well as the DBs.
      const asList = (v) => (Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []);
      const pools = [
        asList(charObj.customDb),
        (typeof masterDb !== 'undefined') ? asList(masterDb) : [],
        asList(charObj.specialAbilities), asList(charObj.feats), asList(charObj.legoEntries), asList(charObj.classFeatures)
      ];
      const findById = (id) => {
        const full = String(id || '').toLowerCase();
        const short = full.split(':').pop();
        let first = null;
        for (const pool of pools) {
          const hit = pool.find(e => e && e.id && (String(e.id).toLowerCase() === full || String(e.id).toLowerCase().split(':').pop() === short));
          if (!hit) continue;
          // A bare reference ({ id, name }) only names the entry; keep looking for the full record.
          if (hit.description || hit.benefit || hit.summary) return hit;
          if (!first) first = hit;
        }
        return first;
      };
      const ordinal = (n) => (n === 0 ? '0-level' : n === 1 ? '1st-level' : n === 2 ? '2nd-level' : n === 3 ? '3rd-level' : `${n}th-level`);
      const benefitLine = (desc, label) => {
        const text = String(desc || '');
        if (!label) return text;
        const line = text.split(/\r?\n/).find(l => l.toLowerCase().includes(String(label).toLowerCase()));
        return line ? line.replace(/^[^A-Za-z]*/, '') : text;
      };
      const seen = new Set();
      const out = [];
      grants.forEach(g => {
        if (!g) return;
        const src = findById(g.source);
        const srcName = (src && src.name) || String(g.source || '').split(':').pop();
        const srcDesc = src ? (src.description || src.benefit || '') : '';
        let rec;
        if (g.targetId) {
          const humanName = String(g.targetId).split(':').pop().replace(/[_-]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
          const spell = findById(g.targetId)
            || (typeof findMasterItem === 'function' ? findMasterItem(humanName) : null);
          rec = {
            key: `${g.source}|${g.targetId}`,
            name: (spell && spell.name) || humanName,
            school: (spell && spell.school) || '',
            level: spell && spell.level !== undefined && spell.level !== null && spell.level !== '' ? String(spell.level) : '',
            desc: (spell && (spell.description || spell.benefit || spell.summary)) || srcDesc,
            inDb: Boolean(spell)
          };
        } else if (g.filter && (g.filter.school || g.filter.level !== undefined)) {
          const lvl = Number(g.filter.level);
          const school = g.filter.school || '';
          rec = {
            key: `${g.source}|${school}|${g.filter.level}`,
            name: `${Number.isFinite(lvl) ? ordinal(lvl) + ' ' : ''}${school ? school + ' ' : ''}spell of your choice`.replace(/^./, c => c.toUpperCase()),
            school,
            level: Number.isFinite(lvl) ? String(lvl) : '',
            desc: benefitLine(srcDesc, g.sourceLabel),
            inDb: false,
            isChoice: true
          };
        } else {
          return;
        }
        if (seen.has(rec.key)) return;
        seen.add(rec.key);
        rec.source = srcName;
        out.push(rec);
      });
      return out;
    }

    function renderGrantedAtWillSpells() {
      if (_isCalmSpellsOwned()) { _notifyCalmPrepRender(); return; }
      const host = document.getElementById('granted-at-will-spells');
      if (!host) return;
      const recs = getGrantedAtWillSpellRecords(character);
      if (!recs.length) {
        host.classList.add('hidden');
        host.innerHTML = '';
        return;
      }
      const esc = (v) => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
      host.classList.remove('hidden');
      host.innerHTML = `
        <div class="border border-slate-800 rounded-xl overflow-hidden bg-slate-950/40 shadow">
          <div class="bg-slate-900/80 px-4 py-2.5 text-xs font-bold text-amber-300 flex justify-between items-center border-b border-slate-800">
            <div class="flex items-center gap-2">
              <span>✨</span>
              <span class="uppercase tracking-wider">At Will (Granted)</span>
            </div>
            <span class="text-[11px] text-slate-400 font-normal">No slot used • from homebrew and granting abilities</span>
          </div>
          <div class="divide-y divide-slate-800">
            ${recs.map(r => `
              <div class="px-4 py-2.5 text-xs">
                <div class="flex flex-wrap items-center gap-2">
                  <button type="button" data-action="entity:inspect" data-entity-kind="spell" data-entity-id="${UI.escapeAttr(r.id || '')}" data-entity-name="${UI.escapeAttr(r.name || '')}" data-discipline="spontaneous" class="text-left font-bold text-white hover:text-purple-200 cursor-pointer hover:underline" title="Inspect / Edit in Rule Crafter">🔮 ${esc(r.name)}</button>
                  ${r.level !== '' && !r.isChoice ? `<span class="badge bg-slate-900 text-slate-300 border border-slate-700 text-[10px] font-mono">Lvl ${esc(r.level)}</span>` : ''}
                  ${r.school ? `<span class="badge bg-purple-950/60 text-purple-300 border border-purple-800/80 text-[10px] font-semibold">${esc(r.school)}</span>` : ''}
                  <span class="badge bg-amber-950/90 text-amber-300 border border-amber-600/80 text-[10px] font-bold">At Will</span>
                  <span class="text-[10px] text-slate-400">Source: ${esc(r.source)}</span>
                </div>
                ${r.desc ? `<p class="text-[11px] text-slate-300 mt-1 whitespace-pre-line">${esc(r.desc)}</p>` : ''}
              </div>
            `).join('')}
          </div>
        </div>
      `;
    }

    // Known Spells
    function renderKnownSpells() {
      if (_isCalmSpellsOwned()) { _notifyCalmPrepRender(); return; }
      prefetchSpellPickerChunks();
      renderSpellsCockpit();

      const tbody = document.getElementById('known-spells-tbody');
      if (!tbody) return;
      tbody.innerHTML = '';

      const searchVal = (document.getElementById('spell-filter-search')?.value || '').toLowerCase().trim();
      const schoolVal = document.getElementById('spell-filter-school')?.value || 'all';
      const lvlFilter = window._spellCurrentFilterLevel || 'all';

      const spellsView = getSpellsView();
      const spontSlotsArr = spellsView?.slotsByLevelView?.spontaneousArray || (Array.isArray(character?.spellcasting?.slots) ? character.spellcasting.slots : []);
      let spells = Array.isArray(character?.spellcasting?.knownSpells) ? character.spellcasting.knownSpells : [];
      if (spells.length === 0 && Array.isArray(character?.spells) && character.spells.length > 0) {
        spells = character.spells;
      }

      const { cl: spontCl, hasClass: hasSpontClass } = getCasterInfo();
      const slotLevels = spontSlotsArr
        .filter(s => (Number(s.daily) || 0) > 0 || (Number(s.dmBonus) || 0) > 0)
        .map(s => Number(s.level));
      const knownLevels = spells.map(s => Number(s.level));
      const allLevelsSet = new Set([...slotLevels, ...knownLevels]);
      if (allLevelsSet.size === 0 && hasSpontClass && spontCl > 0) {
        const maxSpontLvl = Math.min(9, Math.floor(spontCl / 2) + 1);
        for (let i = 0; i <= maxSpontLvl; i++) {
          if (getSpellsKnownQuota(i) > 0) allLevelsSet.add(i);
        }
      }
      const allLevels = Array.from(allLevelsSet).sort((a, b) => a - b);

      const pillsContainer = document.getElementById('spell-level-filter-pills');
      if (pillsContainer) {
        const isAllActive = String(lvlFilter) === 'all';
        pillsContainer.innerHTML = `
          <button type="button" data-action="spells:spont-filter-level" data-level="all" aria-pressed="${isAllActive ? 'true' : 'false'}" class="h-8 px-3 rounded-lg text-xs font-bold transition cursor-pointer border inline-flex items-center justify-center ${
            isAllActive
              ? 'bg-purple-800 text-white border-purple-500 shadow'
              : 'bg-slate-950 text-slate-300 hover:text-white border-slate-700'
          }">All Levels</button>
          ${!isAllActive ? `<span class="text-[11px] font-mono text-purple-300 px-2 py-1 rounded-lg bg-purple-950/60 border border-purple-700/60">Filtering: Level ${Number(lvlFilter)}</span>` : ''}
        `;
      }

      const displayLevels = lvlFilter === 'all' ? allLevels : [Number(lvlFilter)];
      let totalRendered = 0;

      displayLevels.forEach(lvl => {
        const spellsAtLvl = [];
        spells.forEach((s, idx) => {
          if (Number(s.level || 0) === lvl) {
            spellsAtLvl.push({ s, idx });
          }
        });

        const slotObj = spontSlotsArr.find(sl => Number(sl.level) === lvl);
        const remainingSlots = slotObj ? Math.max(0, (slotObj.daily || 0) - (slotObj.used || 0)) : 0;
        const totalDaily = slotObj ? (slotObj.daily || 0) : 0;
        const hasActiveSlot = remainingSlots > 0;
        const theme = getSpellLevelTheme(lvl);
        const dc = getSpellDc(lvl);

        // Seviye Renk Geçiş Başlığı (Level Section Divider)
        if (lvlFilter === 'all') {
          const divTr = document.createElement('tr');
          divTr.className = `bg-gradient-to-r ${theme.headerGradient} border-y ${theme.border} text-xs font-black select-none`;
          divTr.innerHTML = `
            <td colspan="8" class="py-2 px-3">
              <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-2">
                  <span class="w-2.5 h-2.5 rounded-full ${theme.dot}"></span>
                  <span class="${theme.text} uppercase tracking-wider font-extrabold text-[11px]">${lvl === 0 ? 'Level 0 (Cantrips)' : `Level ${lvl} Spells`}</span>
                  <span class="text-[10px] text-slate-400 font-normal">DC ${dc}</span>
                </div>
                <div class="flex items-center gap-2 text-[10px]">
                  <span class="${hasActiveSlot ? theme.slotBadgeActive : 'bg-slate-900 text-rose-400 border border-rose-900/60'} px-2 py-0.5 rounded font-mono font-bold">
                    ${totalDaily > 0 ? (hasActiveSlot ? `⚡ ${remainingSlots}/${totalDaily} Slots Ready` : `0/${totalDaily} Slots (Expended)`) : '🔒 No Slots (0/0)'}
                  </span>
                </div>
              </div>
            </td>
          `;
          tbody.appendChild(divTr);
        }

        if (searchVal || schoolVal !== 'all') {
          const matching = spellsAtLvl.filter(({ s }) => {
            if (schoolVal !== 'all') {
              if ((s.school || '').toLowerCase() !== schoolVal.toLowerCase()) return false;
            }
            if (searchVal) {
              const name = (s.name || '').toLowerCase();
              const benefit = (s.benefit || '').toLowerCase();
              const school = (s.school || '').toLowerCase();
              if (!name.includes(searchVal) && !benefit.includes(searchVal) && !school.includes(searchVal)) return false;
            }
            return true;
          });

          matching.forEach(({ s, idx }) => {
            totalRendered++;
            renderSpellRow(s, idx, lvl);
          });
        } else {
          const quota = getSpellsKnownQuota(lvl);
          const totalRows = Math.max(quota, spellsAtLvl.length);

          for (let slotIdx = 0; slotIdx < totalRows; slotIdx++) {
            totalRendered++;
            if (slotIdx < spellsAtLvl.length) {
              const { s, idx } = spellsAtLvl[slotIdx];
              renderSpellRow(s, idx, lvl);
            } else {
              renderEmptySpellSlotRow(lvl, slotIdx + 1);
            }
          }
        }
      });

      if (totalRendered === 0) {
        const emptyMsg = (!hasSpontClass && spontCl <= 0)
          ? 'No spontaneous spellcasting class levels (Sorcerer, Bard, Warlock, etc.). Select your active spellcasting discipline tab above.'
          : 'No spells match the current filters.';
        tbody.innerHTML = `
          <tr>
            <td colspan="8" class="py-8 text-center text-slate-400">
              <div class="text-2xl mb-1">📜</div>
              <p class="text-xs">${emptyMsg}</p>
            </td>
          </tr>
        `;
      }

      function renderSpellRow(s, originalIdx, lvl) {
        const dc = getSpellRowSaveDc(s, lvl, 'spontaneous');
        const spellCl = getSpellEffectiveCl(s, spontCl);
        const dmgExpr = resolveSpellEffectiveFormula(s, spellCl);
        const slotObj = spontSlotsArr.find(sl => Number(sl.level) === lvl);
        const remainingSlots = slotObj ? Math.max(0, (slotObj.daily || 0) - (slotObj.used || 0)) : 0;
        const hasActiveSlot = remainingSlots > 0;
        const theme = getSpellLevelTheme(lvl);

        const dbItem = typeof findMasterItem === 'function' ? findMasterItem(s.name) : null;
        const attackType = s.attackType || dbItem?.attackType || '';
        const isTouchAttack = (attackType === 'ranged_touch' || attackType === 'melee_touch');
        const isRangedTouch = attackType === 'ranged_touch';
        const bab = Number(character.bab) || 0;
        const dexMod = (typeof RuleEngine !== 'undefined' && RuleEngine.getAbilityMod) ? RuleEngine.getAbilityMod(character.abilities?.dex || 10) : Math.floor(((character?.abilities?.dex || 10) - 10) / 2);
        const strMod = (typeof RuleEngine !== 'undefined' && RuleEngine.getAbilityMod) ? RuleEngine.getAbilityMod(character.abilities?.str || 10) : Math.floor(((character?.abilities?.str || 10) - 10) / 2);
        // Same attack pipeline as weapons: buffs, conditions, Point Blank Shot, Weapon Focus (ray), RAW stacking.
        const touchAtkBonus = (isTouchAttack && typeof RuleEngine !== 'undefined' && typeof RuleEngine.evaluateTouchAttack === 'function')
          ? RuleEngine.evaluateTouchAttack(character, { attackKind: isRangedTouch ? 'ranged-touch' : 'melee-touch', name: s.name }).total
          : (isRangedTouch ? (bab + dexMod) : (bab + strMod));

        const tr = document.createElement('tr');
        tr.className = `transition border-l-4 ${theme.borderLeft} ${
          hasActiveSlot ? `hover:bg-slate-900/70 ${theme.rowBg}` : 'opacity-40 grayscale-[35%] bg-slate-950/60'
        }`;
        tr.innerHTML = `
          <td class="py-2.5 px-3 text-center align-middle">
            <span class="badge ${theme.badge} text-[10px] font-bold font-mono px-2 py-0.5">${lvl === 0 ? '0' : lvl}</span>
          </td>
          <td class="py-2.5 px-3 font-bold text-white align-middle">
            <div class="flex items-center gap-2 whitespace-nowrap">
              ${getUniversalPinButtonHtml({ name: s.name, type: 'Spell', action: s.action || 'Standard', desc: s.benefit || '', badge: dmgExpr || '', damageDice: dmgExpr || '' })}
              <span>🔮</span>
              <button type="button" data-action="entity:inspect" data-entity-kind="spell" data-entity-id="${UI.escapeAttr(s.id || s.baseEntryId || '')}" data-entity-name="${UI.escapeAttr(s.name || '')}" data-entity-index="${originalIdx}" data-discipline="spontaneous" class="text-left font-bold cursor-pointer hover:underline ${hasActiveSlot ? 'text-white hover:text-purple-200' : 'text-slate-400 hover:text-slate-200'}" title="Inspect / Edit in Rule Crafter">${UI.escapeHtml(s.name)}</button>
              ${buildSpellPresetChipHtml(s)}
              ${!hasActiveSlot ? `<span class="text-[10px] font-mono px-1.5 rounded bg-rose-950/90 text-rose-300 border border-rose-800/80 font-bold shrink-0">0 Slot</span>` : ''}
            </div>
          </td>
          <td class="py-2.5 px-3 text-slate-300">
            <span class="badge bg-purple-950/60 text-purple-300 border border-purple-800/80 text-[10px] font-semibold">${UI.escapeHtml((typeof RuleEngine !== 'undefined' && RuleEngine.getSpellMeta) ? RuleEngine.getSpellMeta(s, 'Universal').school : (s.school || s.spell?.school || 'Universal'))}</span>
            </td>
          <td class="py-2.5 px-3 text-center text-amber-300 text-[11px] whitespace-nowrap font-medium" title="${s.action || 'Standard Action'}">${formatActionShort(s.action)}</td>
          <td class="py-2.5 px-3 text-slate-300 text-[11px]">${UI.escapeHtml(s.range || '-')}</td>
          <td class="py-2.5 px-3 text-center">
            ${((typeof RuleEngine !== 'undefined' && RuleEngine.getSpellMeta) ? RuleEngine.getSpellMeta(s, 'Universal').hasSave : true)
              ? `<span class="badge bg-slate-900 text-emerald-300 border border-emerald-700/60 font-mono text-[11px] font-bold">DC ${dc}</span>`
              : `<span class="text-slate-500 font-mono text-[11px]" title="No Saving Throw">—</span>`}
          </td>
          <td class="py-2.5 px-3 text-slate-300 text-[11px]">${UI.escapeHtml(s.benefit || '-')}</td>
          <td class="py-2.5 px-3 text-right align-middle">
            <div class="flex items-center justify-end gap-2 w-full">
              ${isTouchAttack ? `
                <button type="button" data-action="spells:roll-touch-attack" data-idx="${originalIdx}" class="h-7 bg-amber-950/90 hover:bg-amber-800 text-amber-300 hover:text-white border border-amber-600/80 text-xs font-bold font-mono px-2 rounded-lg transition inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap shadow" title="Roll ${isRangedTouch ? 'Ranged' : 'Melee'} Touch Attack (BAB + ${isRangedTouch ? 'DEX' : 'STR'})">
                  <span>⚡</span>
                  <span>Touch ${touchAtkBonus >= 0 ? '+' : ''}${touchAtkBonus}</span>
                </button>
              ` : ''}
              ${dmgExpr ? `
                <button data-action="spells:cast-spontaneous" data-idx="${originalIdx}" class="${
                  hasActiveSlot 
                    ? 'bg-amber-950/90 hover:bg-amber-800 text-amber-300 hover:text-white border-amber-600/80 cursor-pointer shadow' 
                    : 'opacity-50 cursor-not-allowed bg-slate-900 border-slate-800 text-slate-500'
                } h-7 min-w-[115px] text-xs font-bold font-mono px-2.5 rounded-lg border transition inline-flex items-center justify-center gap-1.5 whitespace-nowrap" title="${
                  hasActiveSlot ? `Cast Spell & Roll Damage (${dmgExpr})` : '⚠️ No active spell slots remaining (0 Left)'
                }">
                  ${getFormulaDiceIconSvg(dmgExpr, 'w-3.5 h-3.5 text-amber-400 shrink-0')}
                  <span>${dmgExpr}</span>
                </button>
              ` : `
                <button data-action="spells:cast-spontaneous" data-idx="${originalIdx}" class="${
                  hasActiveSlot 
                    ? 'bg-purple-900/70 hover:bg-purple-600 text-white border-purple-500 cursor-pointer shadow' 
                    : 'opacity-50 cursor-not-allowed bg-slate-900 border-slate-800 text-slate-500'
                  } h-7 min-w-[115px] text-xs font-bold px-2.5 rounded-lg border transition inline-flex items-center justify-center gap-1.5 whitespace-nowrap" title="${
                    hasActiveSlot ? 'Cast Spell (Spend Slot)' : '⚠️ No active spell slots remaining (0 Left)'
                  }">
                    <span>🔮</span>
                    <span>Cast</span>
                  </button>
              `}
              <button type="button" data-action="spells:open-row-menu" data-discipline="spontaneous" data-idx="${originalIdx}" class="w-6 h-6 inline-flex items-center justify-center rounded text-slate-400 hover:text-white hover:bg-slate-800 text-sm font-bold transition cursor-pointer shrink-0" title="Spell Options (Morning Routine, Remove)">
                ⋯
              </button>
            </div>
          </td>
        `;
        tbody.appendChild(tr);
      }

      function renderEmptySpellSlotRow(lvl, slotNumber) {
        const dc = getSpellDc(lvl);
        const slotObj = spontSlotsArr.find(sl => Number(sl.level) === lvl);
        const remainingSlots = slotObj ? Math.max(0, (slotObj.daily || 0) - (slotObj.used || 0)) : 0;
        const hasActiveSlot = remainingSlots > 0;
        const theme = getSpellLevelTheme(lvl);

        const tr = document.createElement('tr');
        tr.className = `transition cursor-pointer group border-l-4 ${theme.borderLeft} ${
          hasActiveSlot ? 'hover:bg-purple-950/25 bg-slate-950/20' : 'opacity-40 grayscale-[35%] bg-slate-950/60'
        }`;
        tr.setAttribute('data-action', 'spells:open-spont-picker');
        tr.setAttribute('data-level', String(lvl));
        tr.innerHTML = `
          <td class="py-2.5 px-3 text-center align-middle">
            <span class="badge ${theme.badge} opacity-60 text-[10px] font-bold font-mono px-2 py-0.5">${lvl === 0 ? '0' : lvl}</span>
          </td>
          <td class="py-2.5 px-3">
            <button type="button" data-action="spells:open-spont-picker" data-level="${lvl}" class="inline-flex items-center gap-1.5 text-xs font-semibold text-purple-300/80 group-hover:text-purple-100 cursor-pointer">
              <span class="w-4 h-4 rounded border border-dashed border-purple-500/70 bg-purple-950/60 flex items-center justify-center text-[10px] text-purple-300 group-hover:bg-purple-800 transition">+</span>
              <span class="italic">+ Select Spell (Empty Slot)</span>
            </button>
          </td>
          <td class="py-2.5 px-3 text-slate-500 text-[10px] italic">-</td>
          <td class="py-2.5 px-3 text-slate-500 text-[10px] italic">-</td>
          <td class="py-2.5 px-3 text-slate-500 text-[10px] italic">-</td>
          <td class="py-2.5 px-3 text-center">
            <span class="badge bg-slate-900/60 text-slate-500 border border-slate-800/80 font-mono text-[10px]">DC ${dc}</span>
          </td>
          <td class="py-2.5 px-3 text-slate-500 text-[11px] italic">This spell slot is empty. Click to learn a ${lvl === 0 ? 'Level 0 (Cantrip)' : `Level ${lvl}`} spell.</td>
          <td class="py-2.5 px-3 text-right align-middle">
            <div class="flex items-center justify-end gap-2 w-full">
              <button type="button" data-action="spells:open-spont-picker" data-level="${lvl}" class="h-7 min-w-[115px] bg-purple-950/80 hover:bg-purple-900 text-purple-300 hover:text-white border border-dashed border-purple-500/80 text-xs font-bold px-2.5 rounded-lg transition shadow-sm inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap" title="Select Level ${lvl} Spell">
                <span>🔮</span>
                <span>+ Select Spell</span>
              </button>
              <span class="w-6 h-6 shrink-0 inline-block"></span>
            </div>
          </td>
        `;
        tbody.appendChild(tr);
      }
    }

    function setSpellFilterLevel(lvl) {
      window._spellCurrentFilterLevel = (lvl !== 'all' && String(window._spellCurrentFilterLevel) === String(lvl)) ? 'all' : lvl;
      renderCompactSpellSlots();
      renderKnownSpells();
    }

    function deleteKnownSpell(idx) {
      if (!character?.spellcasting?.knownSpells?.[idx]) return;
      const s = character.spellcasting.knownSpells[idx];
      if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
        CharStore.dispatch({
          type: 'spells/removeSpell',
          payload: { discipline: 'spontaneous', index: idx },
          meta: { label: `Remove Known Spell (${s.name})` }
        });
        renderAll({ skipRecompute: true });
      } else {
        character.spellcasting.knownSpells.splice(idx, 1);
        saveStateToStorage(true);
        renderAll();
      }
      showDiceTopToast({
        icon: '🗑️',
        title: 'Spell Removed',
        breakdown: `"${s.name}" removed. Slot left empty.`,
        total: 'Slot Empty'
      });
    }

    function peekSpellCast(discipline, spellIdx) {
      const sc = character && character.spellcasting;
      if (!sc) return null;
      const disc = String(discipline || 'spontaneous').toLowerCase();
      const list = disc === 'prepared' ? sc.preparedSpells : (disc === 'divine' ? sc.divineSpells : sc.knownSpells);
      const s = Array.isArray(list) ? list[spellIdx] : null;
      if (!s) return null;
      const lvl = Number(s.level) || 0;
      const isDom = disc === 'divine' && Boolean(s.isDomainSpell);
      const info = disc === 'prepared' ? getPreparedCasterInfo() : (disc === 'divine' ? getDivineCasterInfo() : getCasterInfo());
      const cl = getSpellEffectiveCl(s, info && info.cl);
      const spellsView = getSpellsView();
      const slot = spellsView?.slotsByLevelView?.[disc]?.[lvl]
        || (disc === 'prepared' ? sc.preparedSlots : (disc === 'divine' ? sc.divineSlots : sc.slots))?.find(sl => Number(sl.level) === lvl);
      let slotsLeft = 0;
      let daily = 0;
      if (slot) {
        daily = Number(slot.daily) || 0;
        if (disc === 'divine') {
          const domDaily = Number(slot.domainDaily) || 0;
          const domUsed = Number(slot.domainUsed) || 0;
          const regDaily = slot.regularDaily !== undefined ? Number(slot.regularDaily) : Math.max(0, daily - domDaily);
          const regUsed = Math.max(0, (Number(slot.used) || 0) - domUsed);
          slotsLeft = isDom ? Math.max(0, domDaily - domUsed) : Math.max(0, regDaily - regUsed);
        } else {
          slotsLeft = Math.max(0, daily - (Number(slot.used) || 0));
        }
      }
      const dcRow = spellsView?.saveDcByDiscipline?.[disc]?.[lvl] ?? spellsView?.dcByLevel?.[lvl] ?? null;
      const dc = typeof dcRow === 'number' ? dcRow : (info && info.baseDc ? info.baseDc + lvl : null);
      const preCast = slot && slotsLeft > 0
        ? getSpellPreCastOptions(s, cl, slot, lvl, { discipline: disc, spellIdx, level: lvl, isDomain: isDom })
        : null;
      const options = preCast && Array.isArray(preCast.options) ? preCast.options : [];
      return {
        ok: true,
        discipline: disc,
        spellIdx,
        name: s.name,
        level: lvl,
        cl,
        dc,
        slotsLeft,
        daily,
        needsChoice: options.length > 0,
        options
      };
    }
    if (typeof CharStore !== 'undefined' && CharStore) {
      CharStore.peekSpellCast = peekSpellCast;
    }

    function castSpellDirectly(spellIdx) {
      const s = character?.spellcasting?.knownSpells?.[spellIdx];
      if (!s) return 'not_found';
      const name = s.name;
      const lvl = Number(s.level) || 0;
      const { cl: baseCl } = getCasterInfo();
      const cl = getSpellEffectiveCl(s, baseCl);
      const dmgExpr = resolveSpellEffectiveFormula(s, cl);

      const spellsView = getSpellsView();
      const slot = spellsView?.slotsByLevelView?.spontaneous?.[lvl] || character.spellcasting?.slots?.find(sl => Number(sl.level) === lvl);
      if (!slot || slot.used >= slot.daily) {
        showDiceTopToast({
          icon: '\u26A0\uFE0F',
          title: 'No Slots Remaining',
          breakdown: `No Level ${lvl} spell slots remaining!`,
          total: '0 Slots'
        });
        return 'no_slots';
      }

      const mutSlot = character.spellcasting?.slots?.find(sl => Number(sl.level) === lvl) || slot;
      const preCast = getSpellPreCastOptions(s, cl, mutSlot, lvl, {
        discipline: 'spontaneous',
        spellIdx,
        level: lvl,
        isDomain: false
      });
      if (preCast && Array.isArray(preCast.options) && preCast.options.length > 0) {
        showSpellPreCastChoiceToast(preCast);
        return 'precast_choice';
      }

      if (slot && slot.used < slot.daily) {
        const undoBase = (typeof CharStore !== 'undefined' && typeof CharStore.getHistoryCounts === 'function') ? CharStore.getHistoryCounts().undo : null;
        if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
          CharStore.dispatch({
            type: 'spells/castSpell',
            payload: {
              discipline: 'spontaneous',
              index: spellIdx,
              spellIndex: spellIdx,
              spellId: s.id,
              spellName: name,
              spellLevel: lvl,
              level: lvl,
              actionType: s,
              actionLabel: name
            },
            meta: { label: `Cast Spontaneous Spell (${name})` }
          });
          const out = CharStore.getLastOutcome();
          if (!out || out.status !== 'spell_cast') return;
          if (typeof updateActionEconomyUI === 'function') updateActionEconomyUI();
          notifyIfActionOverused(out, name);
          if (handleBuffSpellCast(s, cl, `Level ${lvl} Spontaneous Slot Expended`, '🔮', { undoToCount: undoBase })) {
            requestAnimationFrame(() => renderAll({ skipRecompute: true }));
            return;
          }
          renderAll({ skipRecompute: true });
        } else {
          if (mutSlot) mutSlot.used++;
          saveStateToStorage(true);
          if (typeof consumeActionEconomy === 'function') consumeActionEconomy(s, name);
          if (handleBuffSpellCast(s, cl, `Level ${lvl} Spontaneous Slot Expended`, '🔮')) {
            requestAnimationFrame(() => renderAll());
            return;
          }
          renderAll();
        }

        const dbItem = typeof findMasterItem === 'function' ? findMasterItem(name) : null;
        const attackType = s.attackType || dbItem?.attackType || '';
        const isTouchAttack = (attackType === 'ranged_touch' || attackType === 'melee_touch');

        if (isTouchAttack) {
          rollSpellTouchAttack(s);
        } else if (dmgExpr) {
          rollSpellOrManeuverFormula(dmgExpr, `${name} (Level ${lvl} • -1 Slot)`, s);
        } else {
          showDiceTopToast({
            icon: '🔮',
            title: name,
            breakdown: `Level ${lvl} Spell Slot Expended`,
            total: `-1 Slot`,
          });
        }
      } else {
        showDiceTopToast({
          icon: '⚠️',
          title: 'No Slots Remaining',
          breakdown: `No Level ${lvl} spell slots remaining!`,
          total: '0 Slots'
        });
      }
    }

    // ====================================================
    // MODAL: ADD SPELL / MANEUVER / STANCE PICKER LOGIC
    // ====================================================
    let _spellPickerMetamagic = [];
    let _spellPickerAddMenuAnchor = null;

    function closeSpellPickerAddMenu() {
      const menu = document.getElementById('spell-picker-add-mm-menu');
      if (menu) menu.classList.add('hidden');
      _spellPickerAddMenuAnchor = null;
    }

    function getPickerSlotCountForLevel(targetPool, lvl, effectiveSource) {
      const sv = typeof getSpellsView === 'function' ? getSpellsView() : null;
      const isDomainTarget = targetPool === 'divine' && Boolean(window._spellPickerIsDomainSlot || effectiveSource === 'char_domains' || effectiveSource === 'domain');
      const cap = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getSlotCapacity === 'function')
        ? RuleEngine.getSlotCapacity(sv, targetPool, lvl, { character, hasDomainCap: hasClericDomainCapability(character) })
        : { daily: 0, regularDaily: 0, domainDaily: 0 };
      if (targetPool === 'prepared') {
        const cur = (character.spellcasting?.preparedSpells || []).filter(s => getPreparedSpellMetamagicInfo(s).effectiveSlotLevel === lvl).length;
        return { cur, max: cap.daily, isDomain: false };
      }
      if (isDomainTarget) {
        const cur = (character.spellcasting?.divineSpells || []).filter(s => getPreparedSpellMetamagicInfo(s).effectiveSlotLevel === lvl && s.isDomainSpell).length;
        return { cur, max: cap.domainDaily, isDomain: true };
      }
      const cur = (character.spellcasting?.divineSpells || []).filter(s => getPreparedSpellMetamagicInfo(s).effectiveSlotLevel === lvl && !s.isDomainSpell).length;
      return { cur, max: cap.regularDaily, isDomain: false };
    }

    function toggleSpellPickerAddMenu(anchorEl, escapedName) {
      if (!anchorEl) { addMasterDbItemToCharacter(escapedName, []); return; }
      if (_spellPickerAddMenuAnchor === anchorEl) { closeSpellPickerAddMenu(); return; }

      const type = window._currentSpellPickerType || 'Spell';
      const targetPool = window._spellPickerTargetPool || 'spontaneous';
      const ownedMm = (type === 'Spell' && (targetPool === 'prepared' || targetPool === 'divine') && typeof RuleEngine !== 'undefined' && typeof RuleEngine.getOwnedMetamagicFeats === 'function')
        ? (RuleEngine.getOwnedMetamagicFeats(character) || [])
        : [];
      if (ownedMm.length === 0) {
        addMasterDbItemToCharacter(escapedName, []);
        return;
      }

      const name = unescape(escapedName);
      const allDb = getCombinedSpellManeuverCatalog();
      let item = allDb.find(m => (m.name || '').toLowerCase().trim() === name.toLowerCase().trim());
      if (!item && window.SrdCompendium && typeof window.SrdCompendium.getByName === 'function') {
        item = window.SrdCompendium.getByName(name);
      }
      if (!item) { addMasterDbItemToCharacter(escapedName, []); return; }

      const activeFilterSource = document.getElementById('spell-picker-source-filter')?.value || 'auto';
      const effectiveSource = activeFilterSource === 'auto' ? resolveAutoSpellFilterSource(targetPool) : activeFilterSource;
      const baseLvlVal = resolveSpellLevelForPool(item, targetPool, effectiveSource);
      const baseLvl = baseLvlVal !== null && baseLvlVal !== undefined ? Number(baseLvlVal) : 1;
      const maxSpellLvl = Number(RuleEngine?.rulesets?.dnd35?.metamagicRules?.maxSpellLevel) || 9;

      let menu = document.getElementById('spell-picker-add-mm-menu');
      if (!menu) {
        menu = document.createElement('div');
        menu.id = 'spell-picker-add-mm-menu';
        menu.setAttribute('role', 'menu');
        menu.className = 'hidden fixed bg-slate-950/95 border border-slate-700 rounded-lg shadow-2xl py-1 text-xs';
        menu.style.zIndex = '9500';
        menu.style.minWidth = '230px';
        document.body.appendChild(menu);
        document.addEventListener('click', ev => {
          if (!_spellPickerAddMenuAnchor) return;
          if (ev.target.closest('[data-action="spells:add-picker-item"]')) return;
          if (ev.target.closest('#spell-picker-add-mm-menu')) return;
          closeSpellPickerAddMenu();
        });
        document.addEventListener('keydown', ev => { if (ev.key === 'Escape') closeSpellPickerAddMenu(); });
        window.addEventListener('scroll', closeSpellPickerAddMenu, true);
        window.addEventListener('resize', closeSpellPickerAddMenu);
      }

      const baseSlot = getPickerSlotCountForLevel(targetPool, baseLvl, effectiveSource);
      const baseFull = baseSlot.max <= 0 || baseSlot.cur >= baseSlot.max;
      const rows = [];
      rows.push(`
        <button type="button" role="menuitem" data-action="spells:add-picker-with-mm" data-name="${UI.escapeAttr(escapedName)}" data-feat-id="" ${baseFull ? 'disabled' : ''} class="w-full flex items-center justify-between gap-2 px-3 py-1.5 text-left font-semibold ${baseFull ? 'text-slate-500 opacity-50 cursor-not-allowed' : 'text-emerald-300 hover:bg-slate-800 cursor-pointer'} transition">
          <span class="flex items-center gap-2"><span>➕</span><span>Normal (Lvl ${baseLvl})</span></span>
          <span class="font-mono text-[10px] text-slate-400">${baseSlot.cur}/${baseSlot.max}</span>
        </button>
      `);
      rows.push('<div class="my-1 border-t border-slate-800"></div>');

      ownedMm.forEach(f => {
        const adj = (f.variableSlot || f.isHeighten) ? 1 : (Number(f.slotAdj ?? f.levelAdjustment) || 0);
        const effLvl = baseLvl + adj;
        const overMax = effLvl > maxSpellLvl;
        const slotInfo = overMax ? { cur: 0, max: 0 } : getPickerSlotCountForLevel(targetPool, effLvl, effectiveSource);
        const isDisabled = overMax || slotInfo.max <= 0 || slotInfo.cur >= slotInfo.max;
        const rightMeta = overMax ? `Lvl ${effLvl} > ${maxSpellLvl}` : `Lvl ${effLvl} · ${slotInfo.cur}/${slotInfo.max}`;
        rows.push(`
          <button type="button" role="menuitem" data-action="spells:add-picker-with-mm" data-name="${UI.escapeAttr(escapedName)}" data-feat-id="${UI.escapeAttr(f.featId)}" ${isDisabled ? 'disabled' : ''} class="w-full flex items-center justify-between gap-2 px-3 py-1.5 text-left font-semibold ${isDisabled ? 'text-slate-500 opacity-50 cursor-not-allowed' : 'text-purple-300 hover:bg-slate-800 cursor-pointer'} transition">
            <span class="flex items-center gap-1.5 truncate"><span>✨</span><span class="truncate">${UI.escapeHtml(f.name)} (+${adj})</span></span>
            <span class="font-mono text-[10px] text-slate-400 shrink-0">${rightMeta}</span>
          </button>
        `);
      });

      menu.innerHTML = rows.join('');
      menu.classList.remove('hidden');
      const r = anchorEl.getBoundingClientRect();
      const w = menu.offsetWidth, h = menu.offsetHeight;
      const left = Math.max(8, Math.min(r.right - w, window.innerWidth - w - 8));
      const top = (r.bottom + 4 + h > window.innerHeight - 8) ? Math.max(8, r.top - h - 4) : r.bottom + 4;
      menu.style.left = `${left}px`;
      menu.style.top = `${top}px`;
      _spellPickerAddMenuAnchor = anchorEl;
    }

    let _spellChunksPrefetched = false;
    function prefetchSpellPickerChunks() {
      if (_spellChunksPrefetched) return;
      if (!window.SrdCompendium || typeof window.SrdCompendium.ensureTypesLoaded !== 'function') return;
      _spellChunksPrefetched = true;
      const run = () => {
        window.SrdCompendium.ensureTypesLoaded(['Spell']).then((arrived) => {
          if (arrived && arrived.length) _spellCatalogCacheKey = '';
        }).catch(() => {});
      };
      if (typeof requestIdleCallback === 'function') {
        requestIdleCallback(run, { timeout: 600 });
      } else {
        setTimeout(run, 120);
      }
    }

    function openSpellManeuverPickerModal(initialType = 'Spell', preselectLevel = null, poolOverride = null) {
      if (window.CalmModals && window.CalmModals.isCalmActive()) {
        window.CalmModals.openSpellManeuverPicker(initialType, preselectLevel, poolOverride);
        return;
      }
      closeSpellPickerAddMenu();
      _spellPickerPoolOverride = poolOverride || null;
      _spellPickerMetamagic = [];
      if (!window._spellPickerTargetPool && window._currentMagicDiscipline && ['spontaneous', 'prepared', 'divine'].includes(window._currentMagicDiscipline)) {
        window._spellPickerTargetPool = window._currentMagicDiscipline;
      }
      window._spellPickerModalMode = (initialType === 'Maneuver' || initialType === 'Stance') ? 'martial' : 'spell';
      setSpellPickerType(initialType, true);
      const sourceSelect = document.getElementById('spell-picker-source-filter');
      if (sourceSelect) {
        if (initialType === 'Spell' && window._spellPickerTargetPool === 'divine' && window._spellPickerIsDomainSlot) {
          const chosenDomains = typeof getCharacterClericDomains === 'function' ? getCharacterClericDomains(character) : [];
          sourceSelect.value = chosenDomains.length > 0 ? 'char_domains' : 'domain';
        } else {
          sourceSelect.value = 'auto';
        }
      }
      if (preselectLevel !== null && preselectLevel !== undefined) {
        const levelSelect = document.getElementById('spell-picker-level-filter');
        if (levelSelect) {
          levelSelect.value = String(preselectLevel);
        }
        const searchInput = document.getElementById('spell-picker-search');
        if (searchInput) {
          searchInput.value = '';
        }
      }
      const modal = document.getElementById('spell-maneuver-modal');
      if (modal) modal.classList.remove('hidden');

      const neededTypes = initialType === 'Spell' ? ['Spell'] : ['Maneuver', 'Stance'];
      renderSpellPickerResults();

      if (window.SrdCompendium && typeof window.SrdCompendium.ensureTypesLoaded === 'function') {
        window.SrdCompendium.ensureTypesLoaded(neededTypes).then((arrived) => {
          if (arrived.length) {
            _spellCatalogCacheKey = '';
            renderSpellPickerResults();
          }
        }).catch(() => {});
      }
    }

    function openSpellPickerForSpecificLevel(lvl) {
      window._spellPickerTargetPool = 'spontaneous';
      window._spellPickerIsDomainSlot = false;
      openSpellManeuverPickerModal('Spell', lvl);
    }

    function closeSpellManeuverPickerModal() {
      closeSpellPickerAddMenu();
      if (window.CalmModals && typeof window.CalmModals.close === 'function') {
        window.CalmModals.close('calm-modal-learn');
      }
      const modal = document.getElementById('spell-maneuver-modal');
      if (modal) modal.classList.add('hidden');
      window._spellPickerIsDomainSlot = false;
      _spellPickerPoolOverride = null;
      _spellPickerMetamagic = [];
    }

    function getSpellPickerCategoryPalette(type = null, targetPool = null, effectiveSource = null) {
      const t = type || window._currentSpellPickerType || 'Spell';
      const pool = targetPool || window._spellPickerTargetPool || 'spontaneous';
      const src = effectiveSource || (document.getElementById('spell-picker-source-filter')?.value || 'auto');

      if (t === 'Maneuver' || t === 'Stance') {
        return {
          key: 'martial',
          icon: t === 'Maneuver' ? '\u2694\uFE0F' : '\uD83E\uDD4B',
          modalBorder: 'border-rose-500/80',
          headerIconBox: 'bg-rose-950/80 border-rose-600/50 text-rose-300',
          rawBadge: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
          activeTab: 'bg-rose-800 text-white border-rose-500 shadow',
          focusBorder: 'focus:border-rose-500',
          lvlBadge: 'bg-rose-950 text-rose-300 border-rose-700',
          addBtn: 'bg-rose-700 hover:bg-rose-600 text-white border-rose-500',
          aiBtn: 'bg-rose-900/60 hover:bg-rose-700 text-rose-200 hover:text-white border-rose-600/50',
          cmdWell: 'ui-spotlight-rose border-rose-400/75',
          cmdIconBadge: 'bg-rose-600 text-white',
          cmdSelect: 'border-rose-500/40 text-rose-200',
          cmdLookupBtn: 'bg-rose-600 hover:bg-rose-500 text-white border-rose-400/60'
        };
      }

      if (pool === 'prepared') {
        return {
          key: 'prepared',
          icon: '\uD83D\uDCD6',
          modalBorder: 'border-cyan-500/80',
          headerIconBox: 'bg-cyan-950/80 border-cyan-600/50 text-cyan-300',
          rawBadge: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40',
          activeTab: 'bg-cyan-800 text-white border-cyan-500 shadow',
          focusBorder: 'focus:border-cyan-500',
          lvlBadge: 'bg-cyan-950 text-cyan-300 border-cyan-700',
          addBtn: 'bg-cyan-700 hover:bg-cyan-600 text-white border-cyan-500',
          aiBtn: 'bg-cyan-900/60 hover:bg-cyan-700 text-cyan-200 hover:text-white border-cyan-600/50',
          cmdWell: 'ui-spotlight-cyan border-cyan-400/75',
          cmdIconBadge: 'bg-cyan-600 text-white',
          cmdSelect: 'border-cyan-500/40 text-cyan-200',
          cmdLookupBtn: 'bg-cyan-600 hover:bg-cyan-500 text-white border-cyan-400/60'
        };
      }

      if (pool === 'divine') {
        const isDomain = Boolean(window._spellPickerIsDomainSlot || src === 'char_domains' || src === 'domain');
        if (isDomain) {
          return {
            key: 'divine_domain',
            icon: '\u269C\uFE0F',
            modalBorder: 'border-yellow-500/80',
            headerIconBox: 'bg-yellow-950/80 border-yellow-500/60 text-yellow-300',
            rawBadge: 'bg-yellow-500/20 text-yellow-300 border-yellow-500/40',
            activeTab: 'bg-yellow-700 text-white border-yellow-400 shadow',
            focusBorder: 'focus:border-yellow-500',
            lvlBadge: 'bg-yellow-950 text-yellow-300 border-yellow-600',
            addBtn: 'bg-yellow-600 hover:bg-yellow-500 text-slate-950 font-extrabold border-yellow-400',
            aiBtn: 'bg-yellow-900/60 hover:bg-yellow-700 text-yellow-200 hover:text-white border-yellow-600/50',
            cmdWell: 'ui-spotlight-amber border-amber-400/75',
            cmdIconBadge: 'bg-amber-500 text-slate-950',
            cmdSelect: 'border-amber-500/40 text-amber-200',
            cmdLookupBtn: 'bg-amber-500 hover:bg-amber-400 text-slate-950 font-black border-amber-400/60'
          };
        }
        return {
          key: 'divine',
          icon: '\u2728',
          modalBorder: 'border-amber-500/80',
          headerIconBox: 'bg-amber-950/80 border-amber-600/50 text-amber-300',
          rawBadge: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
          activeTab: 'bg-amber-800 text-white border-amber-500 shadow',
          focusBorder: 'focus:border-amber-500',
          lvlBadge: 'bg-amber-950 text-amber-300 border-amber-700',
          addBtn: 'bg-amber-700 hover:bg-amber-600 text-white border-amber-500',
          aiBtn: 'bg-amber-900/60 hover:bg-amber-700 text-amber-200 hover:text-white border-amber-600/50',
          cmdWell: 'ui-spotlight-amber border-amber-400/75',
          cmdIconBadge: 'bg-amber-500 text-slate-950',
          cmdSelect: 'border-amber-500/40 text-amber-200',
          cmdLookupBtn: 'bg-amber-500 hover:bg-amber-400 text-slate-950 font-black border-amber-400/60'
        };
      }

      return {
        key: 'spontaneous',
        icon: '\uD83D\uDD2E',
        modalBorder: 'border-purple-500/80',
        headerIconBox: 'bg-purple-950/80 border-purple-600/50 text-purple-300',
        rawBadge: 'bg-purple-500/20 text-purple-300 border-purple-500/40',
        activeTab: 'bg-purple-800 text-white border-purple-500 shadow',
        focusBorder: 'focus:border-purple-500',
        lvlBadge: 'bg-purple-950 text-purple-300 border-purple-700',
        addBtn: 'bg-purple-700 hover:bg-purple-600 text-white border-purple-500',
        aiBtn: 'bg-purple-900/60 hover:bg-purple-700 text-purple-200 hover:text-white border-purple-600/50',
        cmdWell: 'ui-spotlight-purple border-purple-400/75',
        cmdIconBadge: 'bg-purple-600 text-white',
        cmdSelect: 'border-purple-500/40 text-purple-200',
        cmdLookupBtn: 'bg-purple-600 hover:bg-purple-500 text-white border-purple-400/60'
      };
    }

    function applySpellPickerModalTheme(palette) {
      if (!palette) return;
      const type = window._currentSpellPickerType || 'Spell';
      const isCalm = document.documentElement.getAttribute('data-sheet-shell') === 'calm';
      const pickerModal = document.getElementById('spell-maneuver-modal');
      if (pickerModal) {
        if (isCalm) pickerModal.setAttribute('data-calm-modal', '1');
        else pickerModal.removeAttribute('data-calm-modal');
      }

      const modalCard = document.getElementById('spell-picker-modal-card');
      if (modalCard) {
        modalCard.className = isCalm
          ? 'calm-modal-card bg-dndCard border rounded-2xl max-w-2xl w-full shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col'
          : `bg-dndCard border ${palette.modalBorder} rounded-2xl max-w-2xl w-full shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col`;
      }

      const headerIcon = document.getElementById('spell-picker-header-icon');
      if (headerIcon) {
        headerIcon.textContent = palette.icon;
        headerIcon.className = isCalm
          ? 'w-8 h-8 rounded-lg border flex items-center justify-center text-lg'
          : `w-8 h-8 rounded-lg ${palette.headerIconBox} border flex items-center justify-center text-lg shadow-inner`;
      }

      const rawBadge = document.getElementById('spell-picker-raw-badge');
      if (rawBadge) {
        rawBadge.className = isCalm
          ? 'text-[10px] font-semibold border px-2 py-0.5 rounded-full'
          : `text-[10px] font-semibold ${palette.rawBadge} border px-2 py-0.5 rounded-full`;
      }

      const titleTextEl = document.getElementById('spell-picker-modal-title-text');
      if (titleTextEl) {
        if (type === 'Maneuver' || type === 'Stance') {
          titleTextEl.textContent = 'Add Martial Maneuver or Stance';
        } else if (palette.key === 'divine_domain') {
          titleTextEl.textContent = 'Prepare Cleric Domain Spell';
        } else if (palette.key === 'divine') {
          titleTextEl.textContent = 'Prepare Divine Spell';
        } else if (palette.key === 'prepared') {
          titleTextEl.textContent = isCalm
            ? (_spellPickerPoolOverride === 'spellbook' ? 'Scribe to Spellbook' : 'Prepare Spell')
            : 'Add Prepared / Spellbook Spell';
        } else {
          titleTextEl.textContent = 'Add Spontaneous Spell';
        }
      }

      const modalMode = window._spellPickerModalMode || (type === 'Spell' ? 'spell' : 'martial');
      ['Spell', 'Maneuver', 'Stance'].forEach(t => {
        const btn = document.getElementById(`spell-picker-tab-${t.toLowerCase()}`);
        if (btn) {
          if (modalMode === 'spell' && t !== 'Spell') {
            btn.style.display = 'none';
          } else if (modalMode === 'martial' && t === 'Spell') {
            btn.style.display = 'none';
          } else {
            btn.style.display = '';
          }
          if (t === type) {
            btn.className = `px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${palette.activeTab}`;
          } else {
            btn.className = 'px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer bg-slate-800 text-slate-300 border-slate-700 hover:text-white';
          }
        }
      });

      const spellTabBtn = document.getElementById('spell-picker-tab-spell');
      if (spellTabBtn) {
        spellTabBtn.innerHTML = `${type === 'Spell' ? palette.icon : '\uD83D\uDD2E'} Spell`;
        if (spellTabBtn.parentElement) {
          spellTabBtn.parentElement.style.display = (isCalm && modalMode === 'spell') ? 'none' : '';
        }
      }

      const cmdBar = document.getElementById('spell-picker-command-bar');
      if (cmdBar) {
        cmdBar.className = isCalm
          ? 'rounded-xl p-1.5 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 border'
          : `ui-spotlight-well ${palette.cmdWell || 'ui-spotlight-purple border-purple-400/75'} rounded-xl p-1.5 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 border`;
      }

      const cmdIconBadge = document.getElementById('spell-picker-icon-badge');
      if (cmdIconBadge) {
        cmdIconBadge.className = isCalm
          ? 'w-8 h-8 rounded-lg font-black flex items-center justify-center text-sm shrink-0'
          : `w-8 h-8 rounded-lg ${palette.cmdIconBadge || 'bg-purple-600 text-white'} font-black flex items-center justify-center text-sm shrink-0 shadow`;
      }

      ['spell-picker-source-filter', 'spell-picker-level-filter'].forEach(id => {
        const el = document.getElementById(id);
        if (el) {
          el.className = isCalm
            ? 'h-8 border rounded-lg px-2 text-xs font-semibold focus:outline-none cursor-pointer'
            : `h-8 bg-slate-950/95 border ${palette.cmdSelect || 'border-purple-500/40 text-purple-200'} rounded-lg px-2 text-xs font-semibold focus:outline-none cursor-pointer`;
        }
      });

      const cmdLookupBtn = document.getElementById('spell-picker-ai-lookup-btn');
      if (cmdLookupBtn) {
        cmdLookupBtn.style.display = isCalm ? 'none' : '';
        if (!isCalm) {
          cmdLookupBtn.className = `h-8 px-3 rounded-lg ${palette.cmdLookupBtn || 'bg-purple-600 hover:bg-purple-500 text-white border-purple-400/60'} border font-bold text-xs flex items-center gap-1.5 shrink-0 shadow transition cursor-pointer`;
        }
      }

      const aiBtn = document.getElementById('spell-picker-ai-btn');
      if (aiBtn) {
        const wizIco = (window.RuleMaster && typeof window.RuleMaster.getWizardIconSvg === 'function')
          ? window.RuleMaster.getWizardIconSvg('rm-wiz-ico')
          : '🧙';
        aiBtn.className = isCalm
          ? 'calm-modal-btn-secondary px-2.5 py-1 rounded-lg border font-bold transition flex items-center gap-1 cursor-pointer'
          : `${palette.aiBtn} px-2.5 py-1 rounded-lg border font-bold transition flex items-center gap-1 cursor-pointer`;
        aiBtn.innerHTML = `${wizIco}<span>Craft with Rule Master</span>`;
      }

      const srcAutoOpt = document.querySelector('#spell-picker-source-filter option[value="auto"]');
      if (srcAutoOpt) {
        srcAutoOpt.textContent = isCalm ? '🎯 Auto (Class)' : '🎯 Auto (Match Character Class)';
      }
    }

    function setSpellPickerType(type, skipRender = false) {
      window._currentSpellPickerType = type;
      const palette = getSpellPickerCategoryPalette(type);
      applySpellPickerModalTheme(palette);

      const sourceFilter = document.getElementById('spell-picker-source-filter');
      if (sourceFilter) {
        sourceFilter.style.display = 'block';
        if (type === 'Spell') {
          if (sourceFilter.dataset.mode !== 'spell') {
            sourceFilter.dataset.mode = 'spell';
            const isCalmOpt = document.documentElement.getAttribute('data-sheet-shell') === 'calm';
            sourceFilter.innerHTML = `
              <option value="auto">${isCalmOpt ? '🎯 Auto (Class)' : '🎯 Auto (Match Character Class)'}</option>
              <option value="cleric">✝️ Cleric Spells</option>
              <option value="char_domains">⚜️ My Selected Domains</option>
              <option value="domain">⚜️ All Cleric Domains</option>
              <option value="druid">🌿 Druid Spells</option>
              <option value="paladin">🛡️ Paladin Spells</option>
              <option value="ranger">🏹 Ranger Spells</option>
              <option value="divine">🔮 All Divine Classes</option>
              <option value="sor_wiz">⚡ Sorcerer / Wizard</option>
              <option value="bard">🎵 Bard Spells</option>
              <option value="arcane">✨ All Arcane Classes</option>
              <option value="epic">🌟 Epic Spells (Lv 10)</option>
              <option value="all">🌐 All Spells (Unfiltered)</option>
            `;
            sourceFilter.value = 'auto';
          }
        } else {
          if (sourceFilter.dataset.mode !== 'martial') {
            sourceFilter.dataset.mode = 'martial';
            sourceFilter.innerHTML = `
              <option value="all">⚔️ All 9 Disciplines</option>
              <option value="class">🥋 Class Disciplines Only</option>
              <option value="Desert Wind">🔥 Desert Wind</option>
              <option value="Devoted Spirit">🛡️ Devoted Spirit</option>
              <option value="Diamond Mind">💎 Diamond Mind</option>
              <option value="Iron Heart">⚔️ Iron Heart</option>
              <option value="Setting Sun">🌅 Setting Sun</option>
              <option value="Shadow Hand">🌑 Shadow Hand</option>
              <option value="Stone Dragon">⛰️ Stone Dragon</option>
              <option value="Tiger Claw">🐾 Tiger Claw</option>
              <option value="White Raven">🦅 White Raven</option>
            `;
            const initInfoForFilter = getInitiatorInfo();
            sourceFilter.value = (initInfoForFilter && Array.isArray(initInfoForFilter.classDisciplines) && initInfoForFilter.classDisciplines.length > 0) ? 'class' : 'all';
          }
        }
      }

      const levelFilterEl = document.getElementById('spell-picker-level-filter');
      if (levelFilterEl) {
        const wantMode = type === 'Spell' ? 'spell' : 'martial';
        if (levelFilterEl.dataset.mode !== wantMode) {
          const prevVal = levelFilterEl.value;
          levelFilterEl.dataset.mode = wantMode;
          const optsHtml = ['<option value="all">All Levels</option>'];
          const minL = wantMode === 'spell' ? 0 : 1;
          for (let lv = minL; lv <= 9; lv++) {
            optsHtml.push(`<option value="${lv}">Level ${lv}</option>`);
          }
          if (wantMode === 'spell') {
            optsHtml.push('<option value="10">Level 10 (Epic)</option>');
          }
          levelFilterEl.innerHTML = optsHtml.join('');
          if (Array.from(levelFilterEl.options).some(o => o.value === prevVal)) {
            levelFilterEl.value = prevVal;
          } else {
            levelFilterEl.value = 'all';
          }
        }
      }

      if (!skipRender) renderSpellPickerResults();
    }

    function stripSpellHtml(str) {
      if (!str) return '';
      return String(str)
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    }

    function formatSrdSpellAction(item) {
      if (!item) return '1 Standard Action';
      const raw = String(item.action || item.castingTime || '').trim();
      if (!raw) return '1 Standard Action';
      const ct = raw.toLowerCase().replace(/\s+/g, ' ').trim();
      if ((item.epic || item.isEpic) && ct === 'round' && item.delivery?.action) {
        const dAct = String(item.delivery.action).toLowerCase().trim();
        if (dAct === 'standard') return '1 Standard Action';
      }
      if (ct === 'standard' || ct === 'standard action' || ct === '1 standard action') return '1 Standard Action';
      if (ct === 'swift' || ct === 'swift action' || ct === '1 swift action') return '1 Swift Action';
      if (ct === 'immediate' || ct === 'immediate action' || ct === '1 immediate action') return '1 Immediate Action';
      if (ct === 'move' || ct === 'move action' || ct === '1 move action') return '1 Move Action';
      if (ct === 'free' || ct === 'free action' || ct === '1 free action') return 'Free Action';
      if (ct === 'round' || ct === '1 round') return '1 Round';
      if (ct === 'full round' || ct === '1 full round' || ct === 'full-round' || ct === '1 full-round action' || ct === 'full-round action') return '1 Full-Round Action';
      if (ct === 'minute' || ct === '1 minute') return '1 Minute';
      if (ct === 'hour' || ct === '1 hour') return '1 Hour';
      if (ct === 'day' || ct === '1 day') return '1 Day';
      return raw.replace(/(^|[\s\-])([a-z])/g, (_, pre, ch) => pre + ch.toUpperCase());
    }

    function formatSrdSpellRange(item) {
      if (!item) return 'Close';
      const r = String(item.range || '').trim();
      if (!r) return 'Close';
      const low = r.toLowerCase();
      if (low === 'touch') return 'Touch';
      if (low === 'personal') return 'Personal';
      if (low === 'close') return 'Close';
      if (low === 'medium') return 'Medium';
      if (low === 'long') return 'Long';
      if (low === 'unlimited') return 'Unlimited';
      if (low === 'ft' && item.area) return String(item.area).trim();
      return r;
    }

    // Record types the spell / maneuver picker lists; the chunks holding them are found through the index.
    const SPELL_PICKER_TYPES = ['Spell', 'Maneuver', 'Stance'];

    let _spellCatalogCacheKey = '';
    let _spellCatalogCacheList = [];
    const _spellTraditionCache = new WeakMap();

    function getCombinedSpellManeuverCatalog() {
      const mLen = Array.isArray(masterDb) ? masterDb.length : 0;
      const srdLoaded = (window.SrdCompendium && typeof window.SrdCompendium.getAllLoaded === 'function')
        ? window.SrdCompendium.getAllLoaded(['Spell', 'Maneuver', 'Stance'])
        : [];
      const cacheKey = `${mLen}:${srdLoaded.length}`;
      if (_spellCatalogCacheKey === cacheKey && _spellCatalogCacheList.length > 0) {
        return _spellCatalogCacheList;
      }
      const seen = new Set();
      const combined = [];
      const addList = (arr) => {
        if (!Array.isArray(arr)) return;
        for (let i = 0; i < arr.length; i++) {
          const item = arr[i];
          if (!item || !item.name) continue;
          const key = `${String(item.type || item.category || 'spell').toLowerCase()}:${String(item.name).toLowerCase().trim()}`;
          if (seen.has(key)) continue;
          seen.add(key);
          combined.push(item);
        }
      };
      addList(Array.isArray(masterDb) ? masterDb : []);
      if (typeof RuleEngine !== 'undefined' && Array.isArray(RuleEngine.SPLATBOOK_BUFF_SPELLS)) {
        addList(RuleEngine.SPLATBOOK_BUFF_SPELLS);
      }
      addList(srdLoaded);
      _spellCatalogCacheKey = cacheKey;
      _spellCatalogCacheList = combined;
      return combined;
    }

    function getSpellTraditionAndLevels(item) {
      if (item && typeof item === 'object' && _spellTraditionCache.has(item)) {
        return _spellTraditionCache.get(item);
      }
      const divineLvls = [];
      const domainLvls = [];
      const arcanePrepLvls = [];
      const arcaneSpontLvls = [];
      const psionicLvls = [];

      const clsMap = (item && item.learnedAt && item.learnedAt.class && typeof item.learnedAt.class === 'object')
        ? item.learnedAt.class
        : {};
      const domMap = (item && item.learnedAt && item.learnedAt.domain && typeof item.learnedAt.domain === 'object')
        ? item.learnedAt.domain
        : {};

      let clericLvl = (clsMap.Cleric !== undefined && !isNaN(Number(clsMap.Cleric))) ? Number(clsMap.Cleric) : null;
      let druidLvl = (clsMap.Druid !== undefined && !isNaN(Number(clsMap.Druid))) ? Number(clsMap.Druid) : null;
      let paladinLvl = (clsMap.Paladin !== undefined && !isNaN(Number(clsMap.Paladin))) ? Number(clsMap.Paladin) : null;
      let rangerLvl = (clsMap.Ranger !== undefined && !isNaN(Number(clsMap.Ranger))) ? Number(clsMap.Ranger) : null;
      let wizardLvl = (clsMap.Wizard !== undefined && !isNaN(Number(clsMap.Wizard))) ? Number(clsMap.Wizard) : null;
      let sorcererLvl = (clsMap.Sorcerer !== undefined && !isNaN(Number(clsMap.Sorcerer))) ? Number(clsMap.Sorcerer) : null;
      let bardLvl = (clsMap.Bard !== undefined && !isNaN(Number(clsMap.Bard))) ? Number(clsMap.Bard) : null;

      const divinePriority = ['Cleric', 'Druid', 'Paladin', 'Ranger', 'Blackguard', 'Healer', 'Adept', 'Shugenja', 'Spirit Shaman', 'Favored Soul', 'Archivist'];
      divinePriority.forEach(k => {
        if (clsMap[k] !== undefined && clsMap[k] !== null && !isNaN(Number(clsMap[k]))) {
          divineLvls.push(Number(clsMap[k]));
        }
      });
      Object.keys(clsMap).forEach(k => {
        const low = k.toLowerCase().trim();
        const val = Number(clsMap[k]);
        if (isNaN(val)) return;
        if (['cleric', 'druid', 'paladin', 'ranger', 'blackguard', 'healer', 'adept', 'shugenja', 'spirit shaman', 'favored soul', 'archivist'].some(d => low.includes(d))) {
          if (!divineLvls.includes(val)) divineLvls.push(val);
          if (low.includes('cleric') && clericLvl === null) clericLvl = val;
          if (low.includes('druid') && druidLvl === null) druidLvl = val;
          if (low.includes('paladin') && paladinLvl === null) paladinLvl = val;
          if (low.includes('ranger') && rangerLvl === null) rangerLvl = val;
        } else if (['wizard', 'wu jen', 'wu-jen', 'artificer', 'assassin'].some(a => low.includes(a))) {
          arcanePrepLvls.push(val);
          if (low.includes('wizard') && wizardLvl === null) wizardLvl = val;
        } else if (['sorcerer', 'bard', 'warmage', 'beguiler', 'duskblade', 'dread necromancer', 'warlock', 'hexblade', 'spellthief'].some(a => low.includes(a))) {
          arcaneSpontLvls.push(val);
          if (low.includes('sorcerer') && sorcererLvl === null) sorcererLvl = val;
          if (low.includes('bard') && bardLvl === null) bardLvl = val;
        } else if (['psion', 'wilder', 'psychic warrior', 'nomad', 'shaper', 'seer', 'telepath', 'egoist', 'kineticist'].some(p => low.includes(p))) {
          psionicLvls.push(val);
        }
      });

      Object.values(domMap).forEach(v => {
        const num = Number(v);
        if (!isNaN(num)) domainLvls.push(num);
      });

      const tags = Array.isArray(item?.tags) ? item.tags.map(t => String(t).toLowerCase().trim()) : [];
      const extraClassText = `${item?.classes || ''} ${item?.class || ''} ${item?.sourceClass || ''} ${item?.spellClass || ''}`.toLowerCase();
      let epicLvl = (clsMap.Epic !== undefined && !isNaN(Number(clsMap.Epic)))
        ? Number(clsMap.Epic)
        : ((clsMap.epic !== undefined && !isNaN(Number(clsMap.epic))) ? Number(clsMap.epic) : null);
      const isEpic = Boolean(item?.epic || item?.isEpic || Number(item?.level) === 10 || epicLvl !== null || tags.includes('epic'));
      if (isEpic && epicLvl === null) epicLvl = 10;

      const hasExplicitLearnedAt = Object.keys(clsMap).length > 0 || Object.keys(domMap).length > 0;

      const hasArcaneTag = !hasExplicitLearnedAt && !isEpic && (
        tags.some(t => ['arcane', 'sorcerer', 'wizard', 'bard', 'wu-jen', 'beguiler', 'duskblade', 'warmage', 'warlock'].includes(t))
        || ['arcane', 'sorcerer', 'wizard', 'bard', 'warlock', 'warmage', 'beguiler', 'duskblade'].some(k => extraClassText.includes(k))
      );
      const hasDivineTag = !hasExplicitLearnedAt && !isEpic && (
        tags.some(t => ['divine', 'cleric', 'druid', 'paladin', 'ranger', 'healer', 'archivist', 'favored soul'].includes(t))
        || ['divine', 'cleric', 'druid', 'paladin', 'ranger', 'healer', 'archivist', 'favored soul'].some(k => extraClassText.includes(k))
      );

      if (!hasExplicitLearnedAt && !isEpic) {
        const fallbackLvl = (item?.level !== undefined && item?.level !== null && !isNaN(Number(item.level))) ? Number(item.level) : 1;
        if (extraClassText.includes('cleric') || tags.includes('cleric')) clericLvl = fallbackLvl;
        if (extraClassText.includes('druid') || tags.includes('druid')) druidLvl = fallbackLvl;
        if (extraClassText.includes('paladin') || tags.includes('paladin')) paladinLvl = fallbackLvl;
        if (extraClassText.includes('ranger') || tags.includes('ranger')) rangerLvl = fallbackLvl;
        if (extraClassText.includes('wizard') || tags.includes('wizard')) wizardLvl = fallbackLvl;
        if (extraClassText.includes('sorcerer') || tags.includes('sorcerer')) sorcererLvl = fallbackLvl;
        if (extraClassText.includes('bard') || tags.includes('bard')) bardLvl = fallbackLvl;
      }

      const isArcane = arcanePrepLvls.length > 0 || arcaneSpontLvls.length > 0 || hasArcaneTag;
      const isDivine = divineLvls.length > 0 || hasDivineTag;
      const isDomain = domainLvls.length > 0;
      const isPsionicOnly = psionicLvls.length > 0 && !isArcane && !isDivine && !isDomain && !isEpic;
      const hasAnyTradition = isArcane || isDivine || isDomain || isPsionicOnly || isEpic;

      const result = {
        isArcane,
        isDivine,
        isDomain,
        isEpic,
        isPsionicOnly,
        hasAnyTradition,
        clericLvl,
        druidLvl,
        paladinLvl,
        rangerLvl,
        wizardLvl,
        sorcererLvl,
        bardLvl,
        epicLvl,
        divineLvls,
        domainLvls,
        arcanePrepLvls,
        arcaneSpontLvls,
        clsMap,
        domMap
      };
      if (item && typeof item === 'object') _spellTraditionCache.set(item, result);
      return result;
    }

    function resolveAutoSpellFilterSource(targetPool = 'spontaneous') {
      const rawNames = [];
      if (Array.isArray(character?.levelProgression)) {
        character.levelProgression.filter(p => p && p.active !== false).forEach(p => {
          if (p.className || p.class) rawNames.push(String(p.className || p.class).toLowerCase().trim());
        });
      }
      if (rawNames.length === 0 && Array.isArray(character?.classProgression)) {
        character.classProgression.forEach(cp => {
          if (cp?.className || cp?.name) rawNames.push(String(cp.className || cp.name).toLowerCase().trim());
        });
      }
      if (rawNames.length === 0 && typeof character?.classes === 'string' && character.classes) {
        character.classes.split(/[\/,]/).forEach(s => rawNames.push(s.toLowerCase().trim()));
      }
      if (rawNames.length === 0 && typeof character?.class === 'string' && character.class) {
        rawNames.push(character.class.toLowerCase().trim());
      }

      if (targetPool === 'divine') {
        const hasCleric = rawNames.some(c => ['cleric', 'creric', 'priest', 'favored soul', 'radiant servant', 'hierophant', 'contemplative', 'church inquisitor', 'warpriest', 'divine oracle'].some(k => c.includes(k)));
        const hasDruid = rawNames.some(c => ['druid', 'spirit shaman'].some(k => c.includes(k)));
        const hasPaladin = rawNames.some(c => ['paladin', 'hospitaler', 'blackguard'].some(k => c.includes(k)));
        const hasRanger = rawNames.some(c => ['ranger'].some(k => c.includes(k)));
        const matched = [
          hasCleric ? 'cleric' : null,
          hasDruid ? 'druid' : null,
          hasPaladin ? 'paladin' : null,
          hasRanger ? 'ranger' : null
        ].filter(Boolean);
        if (matched.length === 1) return matched[0];
        return 'divine';
      }

      if (targetPool === 'prepared') {
        return 'sor_wiz';
      }

      if (targetPool === 'spontaneous') {
        const hasBard = rawNames.some(c => ['bard'].some(k => c.includes(k)));
        const hasSorc = rawNames.some(c => ['sorcerer', 'warmage', 'duskblade', 'beguiler', 'dread necromancer', 'spellthief'].some(k => c.includes(k)));
        if (hasBard && !hasSorc) return 'bard';
        return 'sor_wiz';
      }

      return 'all';
    }

    function resolveSpellLevelForPool(item, targetPool = 'spontaneous', effectiveSource = 'auto') {
      if (!item) return null;
      const info = getSpellTraditionAndLevels(item);
      const src = effectiveSource === 'auto' ? resolveAutoSpellFilterSource(targetPool) : effectiveSource;

      if (src === 'cleric') {
        if (info.clericLvl !== null) return info.clericLvl;
      } else if (src === 'char_domains') {
        const chosen = typeof getCharacterClericDomains === 'function' ? getCharacterClericDomains(character) : [];
        for (const d of chosen) {
          if (info.domMap && info.domMap[d] !== undefined && !isNaN(Number(info.domMap[d]))) {
            return Number(info.domMap[d]);
          }
        }
        if (info.domainLvls.length > 0) return info.domainLvls[0];
      } else if (src === 'druid') {
        if (info.druidLvl !== null) return info.druidLvl;
      } else if (src === 'paladin') {
        if (info.paladinLvl !== null) return info.paladinLvl;
      } else if (src === 'ranger') {
        if (info.rangerLvl !== null) return info.rangerLvl;
      } else if (src === 'domain') {
        const chosen = typeof getCharacterClericDomains === 'function' ? getCharacterClericDomains(character) : [];
        for (const d of chosen) {
          if (info.domMap && info.domMap[d] !== undefined && !isNaN(Number(info.domMap[d]))) {
            return Number(info.domMap[d]);
          }
        }
        if (info.domainLvls.length > 0) return info.domainLvls[0];
      } else if (src === 'bard') {
        if (info.bardLvl !== null) return info.bardLvl;
      } else if (src === 'sor_wiz') {
        if (targetPool === 'prepared' && info.wizardLvl !== null) return info.wizardLvl;
        if (info.sorcererLvl !== null) return info.sorcererLvl;
        if (info.wizardLvl !== null) return info.wizardLvl;
      } else if (src === 'epic') {
        if (info.epicLvl !== null) return info.epicLvl;
      } else if (src === 'divine' || targetPool === 'divine') {
        if (info.clericLvl !== null) return info.clericLvl;
        if (info.druidLvl !== null) return info.druidLvl;
        if (info.paladinLvl !== null) return info.paladinLvl;
        if (info.rangerLvl !== null) return info.rangerLvl;
        if (info.divineLvls.length > 0) return info.divineLvls[0];
      } else if (src === 'arcane' || targetPool === 'prepared' || targetPool === 'spontaneous') {
        if (targetPool === 'prepared' && info.wizardLvl !== null) return info.wizardLvl;
        if (info.sorcererLvl !== null) return info.sorcererLvl;
        if (info.wizardLvl !== null) return info.wizardLvl;
        if (info.bardLvl !== null) return info.bardLvl;
        if (info.arcanePrepLvls.length > 0) return info.arcanePrepLvls[0];
        if (info.arcaneSpontLvls.length > 0) return info.arcaneSpontLvls[0];
      }

      if (info.isEpic) return info.epicLvl !== null ? info.epicLvl : 10;
      if (!info.hasAnyTradition && item.level !== undefined && item.level !== null) return Number(item.level);
      if (src === 'all' && item.level !== undefined && item.level !== null) return Number(item.level);
      if (Array.isArray(item.tags) && item.tags.some(t => String(t).toLowerCase() === 'cantrip' || String(t).toLowerCase() === 'orison')) return 0;
      return null;
    }

    function formatSpellClassLevelsSummary(item) {
      const info = getSpellTraditionAndLevels(item);
      const parts = [];
      if (info.isEpic) {
        parts.push(item?.isRitual ? 'Epic 10 (Ritual)' : 'Epic 10');
      }
      if (info.wizardLvl !== null && info.sorcererLvl !== null && info.wizardLvl === info.sorcererLvl) {
        parts.push(`Sor/Wiz ${info.wizardLvl}`);
      } else {
        if (info.wizardLvl !== null) parts.push(`Wiz ${info.wizardLvl}`);
        if (info.sorcererLvl !== null) parts.push(`Sor ${info.sorcererLvl}`);
      }
      if (info.clericLvl !== null) parts.push(`Clr ${info.clericLvl}`);
      if (info.druidLvl !== null) parts.push(`Drd ${info.druidLvl}`);
      if (info.bardLvl !== null) parts.push(`Brd ${info.bardLvl}`);
      if (info.paladinLvl !== null) parts.push(`Pal ${info.paladinLvl}`);
      if (info.rangerLvl !== null) parts.push(`Rgr ${info.rangerLvl}`);
      const domEntries = Object.entries(info.domMap || {});
      if (domEntries.length > 0) {
        const domStr = domEntries.slice(0, 2).map(([d, l]) => `${d} ${l}`).join(', ');
        parts.push(`Domain: ${domStr}${domEntries.length > 2 ? '…' : ''}`);
      }
      return parts.join(' • ');
    }

    // Helper: Determine if spell matches the target pool / class filter
    function isSpellMatchingTargetSource(item, effectiveSource) {
      if (!item) return false;
      const info = getSpellTraditionAndLevels(item);
      if (info.isPsionicOnly) return false;
      if (effectiveSource === 'all') return true;
      if (effectiveSource === 'epic') return Boolean(info.isEpic);

      // Custom spells in Master DB with no explicit class/tradition metadata match by default
      if (!info.hasAnyTradition) return true;
      if (info.isEpic) return false;

      switch (effectiveSource) {
        case 'cleric':
          return info.clericLvl !== null;
        case 'char_domains': {
          const chosen = typeof getCharacterClericDomains === 'function' ? getCharacterClericDomains(character) : [];
          if (chosen.length > 0) {
            return chosen.some(d => info.domMap && info.domMap[d] !== undefined);
          }
          return info.isDomain;
        }
        case 'druid':
          return info.druidLvl !== null;
        case 'paladin':
          return info.paladinLvl !== null;
        case 'ranger':
          return info.rangerLvl !== null;
        case 'domain':
          return info.isDomain;
        case 'divine':
          return info.isDivine;
        case 'sor_wiz':
          return info.wizardLvl !== null || info.sorcererLvl !== null || (!Object.keys(info.clsMap).length && info.isArcane);
        case 'bard':
          return info.bardLvl !== null;
        case 'arcane':
          return info.isArcane;
        default:
          return true;
      }
    }

    // Returns the records the list shows (all matches, not only the first 60), so a caller can tell whether a
    // record it just added is visible under the current filters.
    function renderSpellPickerResults() {
      const container = document.getElementById('spell-picker-results-container');
      if (!container) return [];

      const type = window._currentSpellPickerType || 'Spell';
      const neededPickerTypes = type === 'Spell' ? ['Spell'] : ['Maneuver', 'Stance'];
      if (window.SrdCompendium && typeof window.SrdCompendium.ensureTypesLoaded === 'function') {
        window.SrdCompendium.ensureTypesLoaded(neededPickerTypes).then((arrived) => {
          if (arrived.length) {
            _spellCatalogCacheKey = '';
            renderSpellPickerResults();
          }
        }).catch(() => {});
      }
      const targetPool = _spellPickerPoolOverride === 'spellbook' ? 'prepared' : (window._spellPickerTargetPool || 'spontaneous');
      const query = (document.getElementById('spell-picker-search')?.value || '').toLowerCase().trim();
      const levelFilter = document.getElementById('spell-picker-level-filter')?.value || 'all';
      const sourceFilterSelect = document.getElementById('spell-picker-source-filter');
      const selectedSource = sourceFilterSelect ? sourceFilterSelect.value : 'auto';

      // Determine effectiveSource based on target pool and character class
      let effectiveSource = selectedSource;
      if (selectedSource === 'auto') {
        effectiveSource = resolveAutoSpellFilterSource(targetPool);
      }

      const pickerPalette = getSpellPickerCategoryPalette(type, targetPool, effectiveSource);
      applySpellPickerModalTheme(pickerPalette);

      const initInfo = (type === 'Maneuver' || type === 'Stance') ? getInitiatorInfo() : null;

      // Update target hint banner
      const targetHint = document.getElementById('spell-picker-target-hint');
      if (targetHint) {
        if (type === 'Spell') {
          let poolLabel = '\uD83D\uDD2E Spontaneous Known Spells (Sorcerer / Bard)';
          let badgeColor = 'text-purple-300 bg-purple-950/80 border-purple-800';
          if (_spellPickerPoolOverride === 'spellbook') {
            poolLabel = '\uD83D\uDCD8 Spellbook (Scribe Known Spell)';
            badgeColor = 'text-cyan-300 bg-cyan-950/80 border-cyan-800';
          } else if (targetPool === 'prepared') {
            poolLabel = '\uD83D\uDCD6 Prepared Spells (Daily Slot)';
            badgeColor = 'text-cyan-300 bg-cyan-950/80 border-cyan-800';
          } else if (targetPool === 'divine') {
            if (window._spellPickerIsDomainSlot || effectiveSource === 'char_domains' || effectiveSource === 'domain') {
              poolLabel = '\u269C\uFE0F Domain Spell Slot (Cleric Domain)';
              badgeColor = 'text-yellow-300 bg-amber-950/90 border-yellow-600';
            } else {
              poolLabel = '\uD83D\uDD2E Divine Spells (Cleric / Druid / Divine)';
              badgeColor = 'text-amber-300 bg-amber-950/80 border-amber-800';
            }
          }

          const chosenDoms = typeof getCharacterClericDomains === 'function' ? getCharacterClericDomains(character) : [];
          const charDomainLabel = chosenDoms.length > 0
            ? `\u269C\uFE0F Domains: ${chosenDoms.join(' & ')}`
            : '\u269C\uFE0F My Selected Domains (None selected yet)';

          const filterLabels = {
            cleric: { label: '\u271D\uFE0F Cleric Spells', color: 'text-amber-300 border-amber-700 bg-amber-950/60' },
            char_domains: { label: charDomainLabel, color: 'text-yellow-300 border-yellow-600 bg-amber-950/80' },
            druid: { label: '\uD83C\uDF3F Druid Spells', color: 'text-emerald-300 border-emerald-700 bg-emerald-950/60' },
            paladin: { label: '\uD83D\uDEE1\uFE0F Paladin Spells', color: 'text-sky-300 border-sky-700 bg-sky-950/60' },
            ranger: { label: '\uD83C\uDFF9 Ranger Spells', color: 'text-teal-300 border-teal-700 bg-teal-950/60' },
            domain: { label: '\u269C\uFE0F All Cleric Domains', color: 'text-yellow-300 border-yellow-700 bg-yellow-950/60' },
            divine: { label: '\uD83D\uDD2E All Divine Classes', color: 'text-amber-300 border-amber-700 bg-amber-950/60' },
            sor_wiz: { label: '\u26A1 Sorcerer / Wizard', color: 'text-purple-300 border-purple-700 bg-purple-950/60' },
            bard: { label: '\uD83C\uDFB5 Bard Spells', color: 'text-pink-300 border-pink-700 bg-pink-950/60' },
            arcane: { label: '\u2728 All Arcane Classes', color: 'text-purple-300 border-purple-700 bg-purple-950/60' },
            epic: { label: '\uD83C\uDF1F Epic Spells (Lv 10)', color: 'text-fuchsia-300 border-fuchsia-700 bg-fuchsia-950/60' },
            all: { label: '\uD83C\uDF10 All (Unfiltered)', color: 'text-slate-300 border-slate-700 bg-slate-900' }
          };
          const fMeta = filterLabels[effectiveSource] || filterLabels.all;
          const filterBadge = fMeta.label;
          const filterColor = fMeta.color;

          targetHint.innerHTML = `
            <div class="flex items-center gap-1.5">
              <span class="text-slate-400 text-[10px]">Target:</span>
              <span class="font-bold border px-1.5 py-0.5 rounded text-[10px] ${badgeColor}">${poolLabel}</span>
            </div>
            <div class="flex items-center gap-1.5">
              <span class="text-slate-400 text-[10px]">Active Filter:</span>
              <span class="font-bold border px-1.5 py-0.5 rounded text-[10px] ${filterColor}">${filterBadge}</span>
            </div>
          `;
          targetHint.style.display = 'flex';
        } else if (initInfo) {
          const discLabel = selectedSource === 'class'
            ? `\uD83E\uDD4B ${initInfo.adeptClass} Disciplines`
            : (selectedSource && selectedSource !== 'all' && selectedSource !== 'auto' ? `\u2694\uFE0F ${selectedSource}` : '\u2694\uFE0F All 9 Sublime Way Disciplines');
          const remCeilings = type === 'Stance'
            ? computeRemainingMartialSlotCeilings(character.tomeOfBattle?.stancesKnown || [], initInfo.stanceSlotCeilings)
            : computeRemainingMartialSlotCeilings(character.tomeOfBattle?.maneuversKnown || [], initInfo.maneuverSlotCeilings);
          const ceilingCounts = {};
          remCeilings.forEach(c => { ceilingCounts[c] = (ceilingCounts[c] || 0) + 1; });
          const slotsSummary = Object.keys(ceilingCounts).length > 0
            ? Object.entries(ceilingCounts).map(([lvl, cnt]) => `&le;${lvl} (${cnt})`).join(', ')
            : 'All Slots Filled';
          const adeptSummary = initInfo.hasClass
            ? `${initInfo.adeptClass} &bull; IL ${initInfo.il} (Max Lvl ${initInfo.maxManeuverLvl})`
            : `🔒 No Martial Adept Class / Feat (0 Quota)`;
          targetHint.innerHTML = `
            <div class="flex items-center gap-1.5">
              <span class="text-slate-400 text-[10px]">Martial Adept:</span>
              <span class="font-bold border px-1.5 py-0.5 rounded text-[10px] text-rose-300 bg-rose-950/80 border-rose-800">${adeptSummary}</span>
            </div>
            <div class="flex items-center gap-1.5">
              <span class="text-slate-400 text-[10px]">Open ${type} Slots:</span>
              <span class="font-bold border px-1.5 py-0.5 rounded text-[10px] text-teal-300 bg-teal-950/70 border-teal-800" title="Tome of Battle RAW per-level slot ceilings">${slotsSummary}</span>
            </div>
            <div class="flex items-center gap-1.5">
              <span class="text-slate-400 text-[10px]">Discipline:</span>
              <span class="font-bold border px-1.5 py-0.5 rounded text-[10px] text-amber-300 bg-amber-950/60 border-amber-700">${discLabel}</span>
            </div>
          `;
          targetHint.style.display = 'flex';
        } else {
          targetHint.style.display = 'none';
        }
      }

      const allDb = getCombinedSpellManeuverCatalog();

      const matches = allDb.filter(item => {
        if (isMasterDbChildEntry(item)) return false;
        const itemType = (item.type || '').toLowerCase();
        const itemCat = (item.category || '').toLowerCase();

        let isTypeMatch = false;
        if (type === 'Spell') {
          isTypeMatch = itemType.includes('spell') || itemCat.includes('spell');
          if (isTypeMatch && !isSpellMatchingTargetSource(item, effectiveSource)) {
            return false;
          }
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
            ? resolveSpellLevelForPool(item, targetPool, effectiveSource)
            : (item.level !== undefined ? Number(item.level) : null);
          if (String(itemLvl ?? '') !== String(levelFilter)) return false;
        }

        if (query) {
          const name = (item.name || '').toLowerCase();
          const school = (item.school || item.category || item.discipline || '').toLowerCase();
          const subT = (item.subType || '').toLowerCase();
          const desc = (item.benefit || item.shortDescription || item.description || item.desc || '').toLowerCase();
          if (!name.includes(query) && !school.includes(query) && !subT.includes(query) && !desc.includes(query)) return false;
        }

        return true;
      });

      matches.sort((a, b) => {
        const lvlA = type === 'Spell' ? (resolveSpellLevelForPool(a, targetPool, effectiveSource) ?? 99) : (Number(a.level) || 0);
        const lvlB = type === 'Spell' ? (resolveSpellLevelForPool(b, targetPool, effectiveSource) ?? 99) : (Number(b.level) || 0);
        if (lvlA !== lvlB) return lvlA - lvlB;
        return String(a.name || '').localeCompare(String(b.name || ''));
      });

      container.innerHTML = '';
      if (matches.length === 0) {
        container.innerHTML = `
          <div class="p-6 text-center text-slate-400 space-y-2">
            <div class="text-3xl">&#x1F50D;</div>
            <p class="text-xs">No matching ${type === 'Spell' ? 'spell' : (type === 'Maneuver' ? 'maneuver' : 'stance')} found in Master DB.</p>
            <p class="text-[11px] text-slate-500">Click the <strong>Craft with Rule Master</strong> button below to fetch it directly from the 3.5e rulebooks.</p>
          </div>
        `;
        return matches;
      }

      const isCalmPicker = document.documentElement.getAttribute('data-sheet-shell') === 'calm';
      const totalMatches = matches.length;
      const displayMatches = (!query && totalMatches > 60) ? matches.slice(0, 60) : matches;

      displayMatches.forEach(item => {
        const cleanName = (item.name || '').toLowerCase().trim();
        let alreadyKnown = false;
        const pickerMmActive = (type === 'Spell' && (targetPool === 'prepared' || targetPool === 'divine') && _spellPickerMetamagic.length > 0)
          ? _spellPickerMetamagic
          : [];

        if (type === 'Spell') {
          const targetArr = targetPool === 'prepared'
            ? (character.spellcasting?.preparedSpells || [])
            : (targetPool === 'divine' ? (character.spellcasting?.divineSpells || []) : (character.spellcasting?.knownSpells || []));
          if (targetPool === 'divine' || targetPool === 'prepared') {
            // Prepared / Divine casters can prepare multiple copies or metamagic variants of the same spell (PHB p.178)
            alreadyKnown = false;
          } else {
            alreadyKnown = targetArr.some(s => (s.name || '').toLowerCase().trim() === cleanName);
          }
        } else if (type === 'Maneuver') {
          alreadyKnown = (character.tomeOfBattle?.maneuversKnown || []).some(m => (m.name || '').toLowerCase().trim() === cleanName);
        } else if (type === 'Stance') {
          alreadyKnown = (character.tomeOfBattle?.stancesKnown || []).some(st => (st.name || '').toLowerCase().trim() === cleanName);
        }

        const itemLvlDisplay = type === 'Spell'
          ? resolveSpellLevelForPool(item, targetPool, effectiveSource)
          : (item.level !== undefined ? item.level : null);

        let isLevelFull = false;
        let isMartialLocked = false;
        let martialLockText = '';
        let martialLockTitle = '';
        let countText = '';
        let pickerEffLvl = itemLvlDisplay !== null ? Number(itemLvlDisplay) : 0;
        let pickerMmBlocked = false;
        if (type === 'Spell') {
          const isEpicSpellRow = Boolean(item.epic || item.isEpic);
          if (isEpicSpellRow) {
            isMartialLocked = true;
            martialLockText = '🔒 Epic Slot (ELH)';
            martialLockTitle = 'D&D 3.5e RAW (ELH p.55): Epic spells require the Epic Spellcasting feat and use daily Epic Spell Slots (floor(Knowledge ranks / 10)), not Lv 0-9 spell slots.';
          } else {
            const baseNumLvl = itemLvlDisplay !== null ? Number(itemLvlDisplay) : 0;
            if (pickerMmActive.length > 0 && typeof RuleEngine !== 'undefined' && typeof RuleEngine.resolveMetamagic === 'function') {
              const mmRes = RuleEngine.resolveMetamagic({ level: baseNumLvl, baseLevel: baseNumLvl }, character, { metamagicOverride: pickerMmActive });
              pickerEffLvl = Number(mmRes.effectiveSlotLevel);
              const maxAllowedLvl = Number(RuleEngine?.rulesets?.dnd35?.metamagicRules?.maxSpellLevel) || 9;
              if (pickerEffLvl > maxAllowedLvl) pickerMmBlocked = true;
            } else {
              pickerEffLvl = baseNumLvl;
            }
            const numLvl = pickerEffLvl;
            if (targetPool === 'spontaneous') {
              const quota = getSpellsKnownQuota(numLvl);
              const curCount = (character.spellcasting?.knownSpells || []).filter(s => Number(s.level) === numLvl).length;
              isLevelFull = curCount >= quota;
              countText = `${curCount}/${quota}`;
            } else if (targetPool === 'prepared') {
              const sv = typeof getSpellsView === 'function' ? getSpellsView() : null;
              const cap = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getSlotCapacity === 'function')
                ? RuleEngine.getSlotCapacity(sv, 'prepared', numLvl, { character })
                : { daily: 0 };
              const maxPrep = cap.daily;
              const curCount = (character.spellcasting?.preparedSpells || []).filter(s => getPreparedSpellMetamagicInfo(s).effectiveSlotLevel === numLvl).length;
              isLevelFull = pickerMmBlocked || maxPrep <= 0 || curCount >= maxPrep;
              countText = pickerMmBlocked ? `L${numLvl}>9` : `${curCount}/${maxPrep}${pickerMmActive.length > 0 ? ` · L${numLvl}` : ''}`;
            } else if (targetPool === 'divine') {
              const sv = typeof getSpellsView === 'function' ? getSpellsView() : null;
              const cap = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getSlotCapacity === 'function')
                ? RuleEngine.getSlotCapacity(sv, 'divine', numLvl, { character, hasDomainCap: hasClericDomainCapability(character) })
                : { regularDaily: 0, domainDaily: 0 };
              const isDomainTarget = Boolean(window._spellPickerIsDomainSlot || effectiveSource === 'char_domains' || effectiveSource === 'domain');
              if (isDomainTarget) {
                const maxDom = cap.domainDaily;
                const curDom = (character.spellcasting?.divineSpells || []).filter(s => getPreparedSpellMetamagicInfo(s).effectiveSlotLevel === numLvl && s.isDomainSpell).length;
                isLevelFull = pickerMmBlocked || maxDom <= 0 || curDom >= maxDom;
                countText = pickerMmBlocked ? `L${numLvl}>9` : `${curDom}/${maxDom} Domain${pickerMmActive.length > 0 ? ` · L${numLvl}` : ''}`;
              } else {
                const maxReg = cap.regularDaily;
                const curReg = (character.spellcasting?.divineSpells || []).filter(s => getPreparedSpellMetamagicInfo(s).effectiveSlotLevel === numLvl && !s.isDomainSpell).length;
                isLevelFull = pickerMmBlocked || maxReg <= 0 || curReg >= maxReg;
                countText = pickerMmBlocked ? `L${numLvl}>9` : `${curReg}/${maxReg}${pickerMmActive.length > 0 ? ` · L${numLvl}` : ''}`;
              }
            }
          }
        } else if (type === 'Maneuver' || type === 'Stance') {
          const mLvl = Number(item.level) || 1;
          const knownList = type === 'Maneuver'
            ? (character.tomeOfBattle?.maneuversKnown || [])
            : (character.tomeOfBattle?.stancesKnown || []);
          const curKnown = knownList.length;
          const maxQuota = type === 'Maneuver'
            ? (initInfo?.maxKnownManeuvers || 0)
            : (initInfo?.maxKnownStances || 0);
          const slotCeilings = type === 'Maneuver'
            ? (initInfo?.maneuverSlotCeilings || [])
            : (initInfo?.stanceSlotCeilings || []);
          const remCeilings = computeRemainingMartialSlotCeilings(knownList, slotCeilings);
          const maxSlotCeiling = slotCeilings.length > 0 ? Math.max(...slotCeilings) : (initInfo?.maxManeuverLvl || 0);
          const maxOpenSlotCeiling = remCeilings.length > 0 ? Math.max(...remCeilings) : 0;
          const itemDisc = String(item.discipline || item.school || '').trim();
          const hasClassDisc = !initInfo?.classDisciplines || initInfo.classDisciplines.length === 0 || initInfo.classDisciplines.some(d => d.toLowerCase() === itemDisc.toLowerCase());
          const canCrossDiscipline = (type === 'Maneuver' ? (initInfo?.martialStudyCount || 0) > 0 : (initInfo?.martialStanceCount || 0) > 0) || Boolean(initInfo?.isMartialBoon) || (type === 'Maneuver' ? (initInfo?.dmKnownBonus || 0) > 0 : (initInfo?.dmStanceBonus || 0) > 0);
          const prereqCheck = checkMartialDisciplinePrereq(item, character);

          countText = `${curKnown}/${maxQuota}`;
          if (!initInfo || !initInfo.hasClass || maxQuota <= 0) {
            isMartialLocked = true;
            martialLockText = '🔒 No Martial Class';
            martialLockTitle = `Requires a Martial Adept class (Crusader, Swordsage, Warblade) or the ${type === 'Maneuver' ? 'Martial Study' : 'Martial Stance'} feat.`;
          } else if (!hasClassDisc && !canCrossDiscipline) {
            isMartialLocked = true;
            martialLockText = `🔒 Non-Class Disc.`;
            martialLockTitle = `D&D 3.5e RAW (ToB): ${itemDisc} is not a class discipline for ${initInfo.adeptClass} (${initInfo.classDisciplines.join(', ')}). Requires the ${type === 'Maneuver' ? 'Martial Study' : 'Martial Stance'} feat.`;
          } else if (mLvl > (initInfo.maxManeuverLvl || 0)) {
            isMartialLocked = true;
            martialLockText = `🔒 Req IL ${mLvl * 2 - 1}+`;
            martialLockTitle = `Level ${mLvl} ${type} requires Initiator Level ${mLvl * 2 - 1}+ (current IL: ${initInfo.il}, Max Lvl: ${initInfo.maxManeuverLvl}).`;
          } else if (mLvl > maxSlotCeiling) {
            isMartialLocked = true;
            martialLockText = `🔒 Slot Max Lvl ${maxSlotCeiling}`;
            martialLockTitle = `D&D 3.5e RAW (ToB): Your highest ${type.toLowerCase()} slot was gained at an Initiator Level that caps it at Level ${maxSlotCeiling} (stances cannot be swapped at even levels).`;
          } else if (!prereqCheck.met) {
            isMartialLocked = true;
            martialLockText = `🔒 Prereq: ${prereqCheck.reqCount} ${prereqCheck.discipline} (${prereqCheck.currentCount}/${prereqCheck.reqCount})`;
            martialLockTitle = `D&D 3.5e RAW (ToB p. 44): Requires knowing at least ${prereqCheck.reqCount} ${prereqCheck.discipline} maneuver(s) or stance(s). You currently know ${prereqCheck.currentCount}.`;
          } else if (curKnown >= maxQuota) {
            isLevelFull = true;
          } else if (mLvl > maxOpenSlotCeiling) {
            isMartialLocked = true;
            martialLockText = `🚫 Lvl ${mLvl} Slot Full (Max Open ≤${maxOpenSlotCeiling})`;
            martialLockTitle = `D&D 3.5e RAW (ToB): Your higher-level ${type.toLowerCase()} slots are already filled. Remaining open slots only accept up to Level ${maxOpenSlotCeiling}.`;
          }
        }

        let actionHtml = '';
        if (alreadyKnown) {
          actionHtml = isCalmPicker
            ? `<span class="calm-picker-state-pill is-added">✓ Added</span>`
            : `<span class="text-[11px] text-emerald-400 font-bold px-2.5 py-1 bg-emerald-950/60 border border-emerald-700 rounded-lg inline-flex items-center gap-1">✓ Added</span>`;
        } else if (isMartialLocked) {
          actionHtml = isCalmPicker
            ? `<span class="calm-picker-state-pill is-locked" title="${UI.escapeAttr(martialLockTitle)}">${UI.escapeHtml(martialLockText)}</span>`
            : `<span class="text-[11px] text-slate-400 font-bold px-2 py-1 bg-slate-900 border border-slate-700 rounded-lg inline-flex items-center gap-1 cursor-not-allowed" title="${UI.escapeAttr(martialLockTitle)}">${UI.escapeHtml(martialLockText)}</span>`;
        } else if (isLevelFull) {
          actionHtml = isCalmPicker
            ? `<span class="calm-picker-state-pill is-full" title="Quota (${UI.escapeAttr(countText)}) is full. Cannot add more.">🚫 Full (${UI.escapeHtml(countText)})</span>`
            : `<span class="text-[11px] text-amber-400 font-bold px-2 py-1 bg-amber-950/60 border border-amber-800 rounded-lg inline-flex items-center gap-1" title="Quota (${UI.escapeAttr(countText)}) is full. Cannot add more.">&#x1F6AB; Full (${UI.escapeHtml(countText)})</span>`;
        } else if (isCalmPicker) {
          actionHtml = `
            <button type="button" data-action="spells:add-picker-item" data-name="${escape(item.name)}" class="calm-picker-add-btn" title="${countText ? 'Current / Max Slots: ' + UI.escapeAttr(countText) : ''}">
              <span>+ Add</span>
              ${countText ? `<span class="calm-picker-add-cnt calm-num">(${UI.escapeHtml(countText)})</span>` : ''}
            </button>
          `;
        } else {
          actionHtml = `
            <button type="button" data-action="spells:add-picker-item" data-name="${escape(item.name)}" class="${pickerPalette.addBtn} font-bold text-xs px-3 py-1.5 rounded-lg border shadow transition flex items-center gap-1 cursor-pointer" title="${countText ? 'Current / Max Slots: ' + countText : ''}">
              <span>+ Add</span>
              ${countText ? `<span class="text-[10px] opacity-80 font-mono">(${countText})</span>` : ''}
            </button>
          `;
        }

        const schoolDisplay = (type === 'Spell'
          ? (item.school || (item.category && item.category.toLowerCase() !== 'spell' ? item.category : ''))
          : (item.discipline || item.school || '')) || item.type || '-';
        const spellClassSummary = type === 'Spell' ? formatSpellClassLevelsSummary(item) : '';
        const actionDisplay = formatSrdSpellAction(item);
        const summaryDisplay = item.benefit || item.shortDescription || stripSpellHtml(item.description || item.desc || item.text) || item.notes || 'No summary.';
        const ch = getSpellOrManeuverChildren(item);
        const isEpicEntry = Boolean(item.epic || item.isEpic || Number(itemLvlDisplay) === 10);
        const lvlPillText = isEpicEntry
          ? 'EPIC'
          : (itemLvlDisplay !== null ? `L${itemLvlDisplay}` : 'L?');

        const card = document.createElement('div');
        if (isCalmPicker) {
          card.className = 'calm-picker-row';
          const metaParts = [
            spellClassSummary ? `<span class="calm-picker-chip">${UI.escapeHtml(spellClassSummary)}</span>` : '',
            (type !== 'Spell' && item.subType) ? `<span class="calm-picker-chip">${UI.escapeHtml(item.subType)}</span>` : '',
            item.isRitual ? `<span class="calm-picker-chip is-ritual">Ritual</span>` : '',
            actionDisplay ? `<span class="calm-picker-act">${UI.escapeHtml(actionDisplay)}</span>` : '',
            (type !== 'Spell' && item.prereq && item.prereq !== 'None' && item.prereq !== '0') ? `<span class="calm-picker-prereq">Prereq: ${UI.escapeHtml(item.prereq)}</span>` : '',
            ch.length > 0 ? `<span class="calm-picker-sub" title="Sub-effects: ${ch.map(c => UI.escapeAttr((c.name || '').replace(/^↳\s*/, ''))).join(' &bull; ')}">+${ch.length} sub</span>` : '',
            item.source ? `<span class="calm-picker-src">${UI.escapeHtml(item.source)}</span>` : ''
          ].filter(Boolean).join('');
          card.innerHTML = `
            <div class="calm-picker-main">
              <div class="calm-picker-head">
                <span class="calm-picker-lvl calm-num${isEpicEntry ? ' is-epic' : ''}">${UI.escapeHtml(lvlPillText)}</span>
                <h4 class="calm-picker-title">${UI.escapeHtml(item.name)}</h4>
                <span class="calm-picker-school">${UI.escapeHtml(schoolDisplay)}</span>
              </div>
              <p class="calm-picker-summary">${UI.escapeHtml(summaryDisplay)}</p>
              ${metaParts ? `<div class="calm-picker-meta">${metaParts}</div>` : ''}
            </div>
            <div class="calm-picker-cta">
              ${actionHtml}
            </div>
          `;
        } else {
          const classLvlBadge = spellClassSummary
            ? `<span class="text-[10px] text-sky-300/90 font-mono bg-slate-900/90 border border-slate-700/80 px-1.5 py-0.5 rounded">${UI.escapeHtml(spellClassSummary)}</span>`
            : '';
          const subTypeBadge = (type !== 'Spell' && item.subType)
            ? `<span class="badge bg-slate-800 text-cyan-300 border border-slate-700 text-[10px] font-bold">${UI.escapeHtml(item.subType)}</span>`
            : '';
          const prereqBadge = (type !== 'Spell' && item.prereq && item.prereq !== 'None' && item.prereq !== '0')
            ? `<span class="text-[10px] text-rose-300/90 font-semibold" title="Tome of Battle Prerequisite">Prereq: ${UI.escapeHtml(item.prereq)}</span>`
            : '';
          const sourceBadge = item.source
            ? `<span class="text-[10px] text-slate-500 font-mono">${UI.escapeHtml(item.source)}</span>`
            : '';
          card.className = 'pt-2.5 pb-2.5 flex items-start justify-between gap-3';
          card.innerHTML = `
            <div class="space-y-1 flex-1">
              <div class="flex items-center gap-2 flex-wrap">
                <span class="badge ${pickerPalette.lvlBadge} text-[10px] font-bold">
                  ${itemLvlDisplay !== null ? 'Level ' + itemLvlDisplay : 'Lvl ?'}
                </span>
                <h4 class="font-extrabold text-white text-xs">${UI.escapeHtml(item.name)}</h4>
                <span class="text-[10px] text-slate-400">(${UI.escapeHtml(schoolDisplay)})</span>
                ${classLvlBadge}
                ${subTypeBadge}
                ${actionDisplay ? `<span class="text-[10px] text-amber-300">${UI.escapeHtml(actionDisplay)}</span>` : ''}
                ${prereqBadge}
                ${sourceBadge}
                ${ch.length > 0
                  ? `<span class="badge bg-amber-950/80 text-amber-300 border border-amber-700/70 text-[10px] font-bold" title="Sub-effects triggered on roll: ${ch.map(c => UI.escapeAttr((c.name || '').replace(/^↳\s*/, ''))).join(' &bull; ')}">&#x1F517; +${ch.length} Sub-Effects</span>`
                  : ''}
              </div>
              <p class="text-[11px] text-slate-300 line-clamp-2">${UI.escapeHtml(summaryDisplay)}</p>
            </div>
            <div class="shrink-0">
              ${actionHtml}
            </div>
          `;
        }
        container.appendChild(card);
      });

      if (!query && totalMatches > 60) {
        const foot = document.createElement('div');
        foot.className = 'p-3 text-center text-xs text-slate-400 bg-slate-900/60 border border-slate-800 rounded-xl my-2 font-mono';
        foot.textContent = `Showing top 60 of ${totalMatches} entries — use search or filters above to narrow results`;
        container.appendChild(foot);
      }
      return matches;
    }

    function addMasterDbItemToCharacter(escapedName, metamagicOverride = null) {
      const name = unescape(escapedName);
      const allDb = getCombinedSpellManeuverCatalog();
      let item = allDb.find(m => (m.name || '').toLowerCase().trim() === name.toLowerCase().trim());
      if (!item && window.SrdCompendium && typeof window.SrdCompendium.getByName === 'function') {
        item = window.SrdCompendium.getByName(name);
      }
      if (!item) return;

      const type = window._currentSpellPickerType || 'Spell';
      const targetPool = _spellPickerPoolOverride || window._spellPickerTargetPool || 'spontaneous';

      if (type === 'Spell') {
        if (item.epic || item.isEpic) {
          const escEpName = typeof UI !== 'undefined' && typeof UI.escapeHtml === 'function' ? UI.escapeHtml(item.name || 'Epic Spell') : (item.name || 'Epic Spell');
          showDiceTopToast({
            icon: '🌟',
            title: 'Epic Spell (ELH)',
            breakdown: `${escEpName} uses the daily Epic Spell Slots resource (via Epic Spellcasting feat) rather than Lv 0-9 spell slots.`,
            total: 'ELH Slot'
          });
          return;
        }
        if (!character.spellcasting) character.spellcasting = {};
        if (targetPool === 'spellbook') {
          const activeFilterSource = document.getElementById('calm-learn-source-filter')?.value || document.getElementById('spell-picker-source-filter')?.value || 'auto';
          const resolvedLvlVal = resolveSpellLevelForPool(item, 'prepared', activeFilterSource);
          if (resolvedLvlVal === null || resolvedLvlVal === undefined || !Number.isFinite(Number(resolvedLvlVal))) {
            showDiceTopToast({ icon: '⚠️', title: 'Not on Spellbook Class List', breakdown: `${item.name} is not an eligible arcane spell for this spellbook.`, total: 'Blocked' });
            return;
          }
          const resolvedLvl = Math.max(0, Number(resolvedLvlVal));
          const cid = _spellbookTargetClassId || getActiveSpellbookClassId();
          if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
            CharStore.dispatch({
              type: 'spells/addToSpellbook',
              payload: {
                classId: cid,
                source: 'scribed',
                spellEntry: {
                  id: item.id,
                  name: item.name,
                  level: resolvedLvl,
                  school: item.school || 'Universal',
                  action: item.castingTime || item.action || 'Standard Action',
                  range: item.range || '',
                  duration: item.duration || '',
                  save: item.save || item.savingThrow || '',
                  sr: item.sr || item.spellResistance || '',
                  dice: item.dice || '',
                  benefit: item.shortDescription || item.desc || item.description || ''
                }
              },
              meta: { label: `Scribe ${item.name}` }
            });
            const out = CharStore.getLastOutcome();
            if (out?.status === 'prohibited_school') {
              showDiceTopToast({ icon: '🚫', title: 'Prohibited School', breakdown: `${item.name} (${item.school}) belongs to a prohibited school!`, total: 'Blocked' });
              return;
            }
            if (out?.status === 'already_exists') {
              showDiceTopToast({ icon: '📖', title: 'Already in Spellbook', breakdown: `${item.name} is already recorded in your Spellbook.`, total: 'Exists' });
              return;
            }
            if (out?.status === 'spellbook_added') {
              showDiceTopToast({ icon: '📖', title: `Scribed ${item.name}`, breakdown: `Added to Spellbook (Level ${resolvedLvl}).`, total: `L${resolvedLvl}` });
              renderAll({ skipRecompute: true });
            }
          }
          return;
        }
        const poolKey = targetPool === 'prepared' ? 'preparedSpells' : (targetPool === 'divine' ? 'divineSpells' : 'knownSpells');
        if (!Array.isArray(character.spellcasting[poolKey])) character.spellcasting[poolKey] = [];

        const activeFilterSource = document.getElementById('calm-learn-source-filter')?.value || document.getElementById('spell-picker-source-filter')?.value || 'auto';
        const resolvedLvlVal = resolveSpellLevelForPool(item, targetPool, activeFilterSource);
        const baseResolvedLvl = resolvedLvlVal !== null && resolvedLvlVal !== undefined ? Number(resolvedLvlVal) : 1;
        const srcMm = Array.isArray(metamagicOverride) ? metamagicOverride : _spellPickerMetamagic;
        const appliedMm = ((targetPool === 'prepared' || targetPool === 'divine') && Array.isArray(srcMm) && srcMm.length > 0)
          ? JSON.parse(JSON.stringify(srcMm))
          : [];
        let resolvedLvl = baseResolvedLvl;
        if (appliedMm.length > 0 && typeof RuleEngine !== 'undefined' && typeof RuleEngine.resolveMetamagic === 'function') {
          const mmInfo = RuleEngine.resolveMetamagic({ level: baseResolvedLvl, baseLevel: baseResolvedLvl }, character, { metamagicOverride: appliedMm });
          resolvedLvl = Number(mmInfo.effectiveSlotLevel);
          const maxSpellLvl = Number(RuleEngine?.rulesets?.dnd35?.metamagicRules?.maxSpellLevel) || 9;
          if (resolvedLvl > maxSpellLvl) {
            showDiceTopToast({
              icon: '⚠️',
              title: 'Metamagic Level Exceeded',
              breakdown: `${item.name} with selected metamagic requires a Level ${resolvedLvl} slot (max ${maxSpellLvl}).`,
              total: `L${resolvedLvl}`
            });
            return;
          }
        }

        // Strict: Check if effective level has reached maximum slot/known quota (Phase P1 canonical RuleEngine.getSlotCapacity)
        if (targetPool === 'spontaneous') {
          const quota = getSpellsKnownQuota(resolvedLvl);
          const currentSpells = character.spellcasting.knownSpells.filter(s => Number(s.level) === resolvedLvl);
          if (currentSpells.length >= quota) {
            showDiceTopToast({
              icon: '⚠️',
              title: 'Slot Full',
              breakdown: `Spells Known quota (${quota}) for Level ${resolvedLvl} is full! Cannot add more spells.`,
              total: `${currentSpells.length}/${quota}`
            });
            return;
          }
        } else if (targetPool === 'prepared') {
          const sv = typeof getSpellsView === 'function' ? getSpellsView() : null;
          const cap = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getSlotCapacity === 'function')
            ? RuleEngine.getSlotCapacity(sv, 'prepared', resolvedLvl, { character })
            : { daily: 0 };
          const maxPrep = cap.daily;
          const currentPrep = character.spellcasting.preparedSpells.filter(s => getPreparedSpellMetamagicInfo(s).effectiveSlotLevel === resolvedLvl);
          if (currentPrep.length >= maxPrep) {
            showDiceTopToast({
              icon: '⚠️',
              title: 'Slot Full',
              breakdown: `Prepared slot capacity (${maxPrep}) for Level ${resolvedLvl} is full!`,
              total: `${currentPrep.length}/${maxPrep}`
            });
            return;
          }
        } else if (targetPool === 'divine') {
          const sv = typeof getSpellsView === 'function' ? getSpellsView() : null;
          const cap = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getSlotCapacity === 'function')
            ? RuleEngine.getSlotCapacity(sv, 'divine', resolvedLvl, { character, hasDomainCap: hasClericDomainCapability(character) })
            : { regularDaily: 0, domainDaily: 0 };
          const isDomainTarget = Boolean(window._spellPickerIsDomainSlot || activeFilterSource === 'char_domains' || activeFilterSource === 'domain');
          if (isDomainTarget) {
            const maxDom = cap.domainDaily;
            const currentDom = character.spellcasting.divineSpells.filter(s => getPreparedSpellMetamagicInfo(s).effectiveSlotLevel === resolvedLvl && s.isDomainSpell);
            if (currentDom.length >= maxDom) {
              showDiceTopToast({
                icon: '⚜️',
                title: 'Domain Slot Full',
                breakdown: `Domain slot capacity (${maxDom}) for Level ${resolvedLvl} is already filled!`,
                total: `${currentDom.length}/${maxDom}`
              });
              return;
            }
          } else {
            const maxReg = cap.regularDaily;
            const currentReg = character.spellcasting.divineSpells.filter(s => getPreparedSpellMetamagicInfo(s).effectiveSlotLevel === resolvedLvl && !s.isDomainSpell);
            if (currentReg.length >= maxReg) {
              showDiceTopToast({
                icon: '⚠️',
                title: 'Slot Full',
                breakdown: `Regular Divine slot capacity (${maxReg}) for Level ${resolvedLvl} is full!`,
                total: `${currentReg.length}/${maxReg}`
              });
              return;
            }
          }
        }

        const v3SourceItem = (item.schemaVersion !== 3 && window.SchemaMigrator && typeof window.SchemaMigrator.migrateEntryToV3 === 'function')
          ? window.SchemaMigrator.migrateEntryToV3(item)
          : item;
        const spellEffects = Array.isArray(v3SourceItem.effects) ? JSON.parse(JSON.stringify(v3SourceItem.effects)) : [];
        const spellRollEf = spellEffects.find(e => e && e.type === 'roll' && (!e.kind || String(e.kind).toLowerCase() === 'damage'));
        const v3SpellDice = spellRollEf ? (spellRollEf.dice || ((spellRollEf.count || 1) + (spellRollEf.die || 'd6'))) : '';
        const cleanBenefit = item.benefit || item.shortDescription || stripSpellHtml(item.description || item.desc) || '';
        const schoolName = item.school || (item.category && item.category.toLowerCase() !== 'spell' ? item.category : 'Universal');
        const rangeText = formatSrdSpellRange(item);
        const actionText = formatSrdSpellAction(item);
        const autoDice = v3SpellDice || item.damageDice || item.dice || findDiceExpression(cleanBenefit) || '';

        const isDomainAdded = targetPool === 'divine' && Boolean(window._spellPickerIsDomainSlot || activeFilterSource === 'char_domains' || activeFilterSource === 'domain');
        let matchedDomainName = '';
        if (isDomainAdded) {
          const info = getSpellTraditionAndLevels(item);
          const chosenDoms = typeof getCharacterClericDomains === 'function' ? getCharacterClericDomains(character) : [];
          matchedDomainName = chosenDoms.find(d => info.domMap && info.domMap[d] !== undefined) || Object.keys(info.domMap || {})[0] || chosenDoms[0] || 'Domain';
        }

        const newSpellEntry = {
          id: item.id || ('spl_' + String(item.name || '').toLowerCase().replace(/[^a-z0-9]+/g, '_')),
          schemaVersion: 3,
          blueprint: 'spell',
          name: item.name,
          level: resolvedLvl,
          baseLevel: baseResolvedLvl,
          metamagic: appliedMm,
          school: schoolName,
          subschool: item.subschool || '',
          descriptors: item.descriptors || '',
          tags: Array.isArray(item.tags) ? [...item.tags] : [],
          benefit: cleanBenefit,
          range: rangeText,
          target: item.target || item.area || '',
          duration: item.duration || '',
          action: actionText,
          damageDice: autoDice,
          effects: spellEffects,
          ruleFlags: item.ruleFlags ? JSON.parse(JSON.stringify(item.ruleFlags)) : {}
        };
        if (item.sizeModifier) {
          newSpellEntry.sizeModifier = JSON.parse(JSON.stringify(item.sizeModifier));
        }
        if (item.tempHpFormula) {
          newSpellEntry.tempHpFormula = item.tempHpFormula;
        }
        if (item.buffTargetMode) {
          newSpellEntry.buffTargetMode = item.buffTargetMode;
        }
        if (isDomainAdded) {
          newSpellEntry.isDomainSpell = true;
          newSpellEntry.domainSource = matchedDomainName;
        }

        if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
          CharStore.dispatch({
            type: 'spells/addSpell',
            payload: { pool: targetPool, spellEntry: newSpellEntry, isDomainSpell: isDomainAdded },
            meta: { label: isDomainAdded ? `Prepare Domain Spell: ${item.name}` : `Add Spell: ${item.name}`, lightSpellRecompute: true }
          });
          // Fast targeted refresh of only the active spell pool while picker modal is open (avoids 7-tab full DOM redraw lag)
          const clsStatus = typeof checkCharacterMagicClasses === 'function' ? checkCharacterMagicClasses() : {};
          if (targetPool === 'divine' && typeof renderDivineDisciplineView === 'function') {
            renderDivineDisciplineView(clsStatus.hasDivine);
          } else if (targetPool === 'prepared' && typeof renderPreparedDisciplineView === 'function') {
            renderPreparedDisciplineView(clsStatus.hasPrepared);
          } else if (typeof renderKnownSpells === 'function') {
            renderKnownSpells();
          }
          if (typeof renderCombatCategorySpells === 'function') {
            requestAnimationFrame(() => { try { renderCombatCategorySpells(); } catch (_) {} });
          }
        } else {
          character.spellcasting[poolKey].push(newSpellEntry);
          saveStateToStorage(true);
          renderAll();
        }
        renderSpellPickerResults();
        showDiceTopToast({
          icon: isDomainAdded ? '⚜️' : (targetPool === 'prepared' ? '📖' : (targetPool === 'divine' ? '✨' : '🔮')),
          title: isDomainAdded ? 'Domain Spell Prepared' : 'Spell Added',
          breakdown: isDomainAdded ? `"${item.name}" prepared in your Level ${resolvedLvl} ${matchedDomainName} Domain slot` : `"${item.name}" added to your spell pool`,
          total: isDomainAdded ? `${matchedDomainName} ${resolvedLvl}` : '+1 Spell'
        });
      } else if (type === 'Maneuver') {
        const initInfo = getInitiatorInfo();
        const mLvl = item.level !== undefined ? Number(item.level) : 1;
        if (!initInfo || !initInfo.hasClass || (initInfo.maxKnownManeuvers || 0) <= 0) {
          showDiceTopToast({
            icon: '🔒',
            title: 'Martial Adept Required',
            breakdown: 'D&D 3.5e RAW (ToB p. 29): Requires a Martial Adept class (Crusader, Swordsage, Warblade) or the Martial Study feat to learn maneuvers.',
            total: 'Locked'
          });
          return;
        }
        const itemDisc = String(item.discipline || item.school || 'Iron Heart').trim();
        const hasClassDisc = !initInfo.classDisciplines || initInfo.classDisciplines.length === 0 || initInfo.classDisciplines.some(d => d.toLowerCase() === itemDisc.toLowerCase());
        const canCrossDisc = (initInfo.martialStudyCount || 0) > 0 || Boolean(initInfo.isMartialBoon) || (initInfo.dmKnownBonus || 0) > 0;
        if (!hasClassDisc && !canCrossDisc) {
          showDiceTopToast({
            icon: '🔒',
            title: 'Prerequisites Not Met',
            breakdown: `D&D 3.5e RAW (ToB): ${itemDisc} is not a class discipline for ${initInfo.adeptClass} (${initInfo.classDisciplines.join(', ')}). Requires the Martial Study feat.`,
            total: 'Non-Class'
          });
          return;
        }
        if (mLvl > (initInfo.maxManeuverLvl || 0)) {
          showDiceTopToast({
            icon: '🔒',
            title: 'Initiator Level Too Low',
            breakdown: `Level ${mLvl} maneuvers require Initiator Level ${mLvl * 2 - 1}+ (current IL: ${initInfo.il}).`,
            total: `Max Lvl ${initInfo.maxManeuverLvl}`
          });
          return;
        }
        const prereqCheck = checkMartialDisciplinePrereq(item, character);
        if (!prereqCheck.met) {
          showDiceTopToast({
            icon: '🔒',
            title: 'Prerequisites Not Met',
            breakdown: `D&D 3.5e RAW (ToB p. 44): "${item.name}" requires ${prereqCheck.reqCount} ${prereqCheck.discipline} maneuver(s) or stance(s) known (currently ${prereqCheck.currentCount}/${prereqCheck.reqCount}).`,
            total: `${prereqCheck.currentCount}/${prereqCheck.reqCount} ${prereqCheck.discipline}`
          });
          return;
        }
        if (!character.tomeOfBattle) character.tomeOfBattle = {};
        if (!Array.isArray(character.tomeOfBattle.maneuversKnown)) character.tomeOfBattle.maneuversKnown = [];
        if (!Array.isArray(character.tomeOfBattle.readiedManeuvers)) character.tomeOfBattle.readiedManeuvers = [];

        if (character.tomeOfBattle.maneuversKnown.length >= initInfo.maxKnownManeuvers) {
          showDiceTopToast({
            icon: '⚠️',
            title: 'Maneuver Quota Full',
            breakdown: `Maneuvers Known quota (${initInfo.maxKnownManeuvers}) is full!`,
            total: `${character.tomeOfBattle.maneuversKnown.length}/${initInfo.maxKnownManeuvers}`
          });
          return;
        }
        const remMCeilings = computeRemainingMartialSlotCeilings(character.tomeOfBattle.maneuversKnown, initInfo.maneuverSlotCeilings);
        const maxOpenMCeiling = remMCeilings.length > 0 ? Math.max(...remMCeilings) : (initInfo.maxManeuverLvl || 0);
        if (mLvl > maxOpenMCeiling) {
          showDiceTopToast({
            icon: '🚫',
            title: `Level ${mLvl} Maneuver Slot Full`,
            breakdown: `D&D 3.5e RAW (ToB): Your higher-level maneuver progression slots are already filled. Remaining open slots only accept up to Level ${maxOpenMCeiling}.`,
            total: `Max Open ≤${maxOpenMCeiling}`
          });
          return;
        }

        const exists = character.tomeOfBattle.maneuversKnown.some(m => (m.name || '').toLowerCase().trim() === name.toLowerCase().trim());
        if (exists) {
          showToast('This maneuver is already in your known maneuvers pool.', 'error', { wrap: true });
          return;
        }

        const v3ManeuverSrc = (item.schemaVersion !== 3 && window.SchemaMigrator && typeof window.SchemaMigrator.migrateEntryToV3 === 'function')
          ? window.SchemaMigrator.migrateEntryToV3(item)
          : item;
        const maneuverEffects = Array.isArray(v3ManeuverSrc.effects) ? JSON.parse(JSON.stringify(v3ManeuverSrc.effects)) : [];
        const maneuverRollEf = maneuverEffects.find(e => e && e.type === 'roll' && (!e.kind || String(e.kind).toLowerCase() === 'damage'));
        const v3ManeuverDice = (maneuverRollEf && (maneuverRollEf.dice || ((maneuverRollEf.count || 1) + (maneuverRollEf.die || 'd6')))) || item.damageDice || undefined;
        const newManeuver = {
          id: item.id || ('tob_maneuver_' + String(item.name || '').toLowerCase().replace(/[^a-z0-9]+/g, '_')),
          schemaVersion: 3,
          blueprint: 'spell',
          name: item.name,
          level: mLvl,
          discipline: item.discipline || item.school || 'Iron Heart',
          subType: item.subType || 'Strike',
          action: item.action || 'Standard',
          prereq: item.prereq || 'None',
          source: item.source || 'ToB',
          range: item.range || 'Melee Attack',
          save: item.save || 'None',
          damageDice: v3ManeuverDice,
          effects: maneuverEffects,
          ruleFlags: Array.isArray(item.ruleFlags) ? [...item.ruleFlags] : [],
          tacticalBadges: Array.isArray(item.tacticalBadges) ? [...item.tacticalBadges] : [],
          notes: item.benefit || item.shortDescription || stripSpellHtml(item.description || item.desc) || '',
          expended: false
        };

        if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
          CharStore.dispatch({
            type: 'spells/addManeuverOrStance',
            payload: { itemType: 'Maneuver', entry: newManeuver },
            meta: { label: `Learn Maneuver: ${item.name}` }
          });
          renderAll({ skipRecompute: true });
        } else {
          character.tomeOfBattle.maneuversKnown.push(newManeuver);
          saveStateToStorage(true);
          renderAll();
        }
        renderSpellPickerResults();
        showDiceTopToast({
          icon: '⚔️',
          title: 'Maneuver Added to Known Pool',
          breakdown: `"${item.name}" (${newManeuver.discipline} ${newManeuver.level}) added to Pool: Maneuvers & Stances Known — click + Ready to add it to your combat deck`,
          total: '+1 Known'
        });
      } else if (type === 'Stance') {
        const initInfo = getInitiatorInfo();
        const sLvl = item.level !== undefined ? Number(item.level) : 1;
        if (!initInfo || !initInfo.hasClass || (initInfo.maxKnownStances || 0) <= 0) {
          showDiceTopToast({
            icon: '🔒',
            title: 'Martial Adept Required',
            breakdown: 'D&D 3.5e RAW (ToB p. 30): Requires a Martial Adept class (Crusader, Swordsage, Warblade) or the Martial Stance feat to learn stances.',
            total: 'Locked'
          });
          return;
        }
        const itemDisc = String(item.discipline || item.school || 'Iron Heart').trim();
        const hasClassDisc = !initInfo.classDisciplines || initInfo.classDisciplines.length === 0 || initInfo.classDisciplines.some(d => d.toLowerCase() === itemDisc.toLowerCase());
        const canCrossDisc = (initInfo.martialStanceCount || 0) > 0 || Boolean(initInfo.isMartialBoon) || (initInfo.dmStanceBonus || 0) > 0;
        if (!hasClassDisc && !canCrossDisc) {
          showDiceTopToast({
            icon: '🔒',
            title: 'Prerequisites Not Met',
            breakdown: `D&D 3.5e RAW (ToB): ${itemDisc} is not a class discipline for ${initInfo.adeptClass} (${initInfo.classDisciplines.join(', ')}). Requires the Martial Stance feat.`,
            total: 'Non-Class'
          });
          return;
        }
        if (sLvl > (initInfo.maxManeuverLvl || 0)) {
          showDiceTopToast({
            icon: '🔒',
            title: 'Initiator Level Too Low',
            breakdown: `Level ${sLvl} stances require Initiator Level ${sLvl * 2 - 1}+ (current IL: ${initInfo.il}).`,
            total: `Max Lvl ${initInfo.maxManeuverLvl}`
          });
          return;
        }
        const prereqCheck = checkMartialDisciplinePrereq(item, character);
        if (!prereqCheck.met) {
          showDiceTopToast({
            icon: '🔒',
            title: 'Prerequisites Not Met',
            breakdown: `D&D 3.5e RAW (ToB p. 44): "${item.name}" requires ${prereqCheck.reqCount} ${prereqCheck.discipline} maneuver(s) or stance(s) known (currently ${prereqCheck.currentCount}/${prereqCheck.reqCount}).`,
            total: `${prereqCheck.currentCount}/${prereqCheck.reqCount} ${prereqCheck.discipline}`
          });
          return;
        }
        if (!character.tomeOfBattle) character.tomeOfBattle = {};
        if (!Array.isArray(character.tomeOfBattle.stancesKnown)) character.tomeOfBattle.stancesKnown = [];

        if (character.tomeOfBattle.stancesKnown.length >= initInfo.maxKnownStances) {
          showDiceTopToast({
            icon: '⚠️',
            title: 'Stance Quota Full',
            breakdown: `Stances Known quota (${initInfo.maxKnownStances}) is full!`,
            total: `${character.tomeOfBattle.stancesKnown.length}/${initInfo.maxKnownStances}`
          });
          return;
        }
        const remSCeilings = computeRemainingMartialSlotCeilings(character.tomeOfBattle.stancesKnown, initInfo.stanceSlotCeilings);
        const maxOpenSCeiling = remSCeilings.length > 0 ? Math.max(...remSCeilings) : (initInfo.maxManeuverLvl || 0);
        if (sLvl > maxOpenSCeiling) {
          showDiceTopToast({
            icon: '🚫',
            title: `Stance Slot Capped at Level ${maxOpenSCeiling}`,
            breakdown: `D&D 3.5e RAW (ToB): Stances are learned only at specific class levels and cannot be swapped at even levels. Your open stance slot accepts up to Level ${maxOpenSCeiling}.`,
            total: `Max Open ≤${maxOpenSCeiling}`
          });
          return;
        }

        const exists = character.tomeOfBattle.stancesKnown.some(st => (st.name || '').toLowerCase().trim() === name.toLowerCase().trim());
        if (exists) {
          showToast('This stance is already in your known stances list.', 'error', { wrap: true });
          return;
        }

        const v3StanceSrc = (item.schemaVersion !== 3 && window.SchemaMigrator && typeof window.SchemaMigrator.migrateEntryToV3 === 'function')
          ? window.SchemaMigrator.migrateEntryToV3(item)
          : item;
        const stanceEffects = Array.isArray(v3StanceSrc.effects) ? JSON.parse(JSON.stringify(v3StanceSrc.effects)) : [];
        const stanceRollEf = stanceEffects.find(e => e && e.type === 'roll' && (!e.kind || String(e.kind).toLowerCase() === 'damage'));
        const v3StanceDice = (stanceRollEf && (stanceRollEf.dice || ((stanceRollEf.count || 1) + (stanceRollEf.die || 'd6')))) || item.damageDice || undefined;
        const newStance = {
          id: item.id || ('tob_stance_' + String(item.name || '').toLowerCase().replace(/[^a-z0-9]+/g, '_')),
          schemaVersion: 3,
          blueprint: 'spell',
          name: item.name,
          level: item.level !== undefined ? Number(item.level) : 1,
          discipline: item.discipline || item.school || 'Iron Heart',
          prereq: item.prereq || 'None',
          source: item.source || 'ToB',
          damageDice: v3StanceDice,
          effects: stanceEffects,
          ruleFlags: Array.isArray(item.ruleFlags) ? [...item.ruleFlags] : [],
          tacticalBadges: Array.isArray(item.tacticalBadges) ? [...item.tacticalBadges] : [],
          benefit: item.benefit || item.shortDescription || stripSpellHtml(item.description || item.desc) || ''
        };
        if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
          CharStore.dispatch({
            type: 'spells/addManeuverOrStance',
            payload: { itemType: 'Stance', entry: newStance },
            meta: { label: `Learn Stance: ${item.name}` }
          });
          renderAll({ skipRecompute: true });
        } else {
          character.tomeOfBattle.stancesKnown.push(newStance);
          saveStateToStorage(true);
          renderAll();
        }
        renderSpellPickerResults();
        showDiceTopToast({
          icon: '🥋',
          title: 'Stance Learned',
          breakdown: `"${item.name}" (${item.discipline || 'Iron Heart'} ${item.level || 1}) added to your known stances`,
          total: '+1 Stance'
        });
      }
    }

    // A record just fetched by Rule Master must be visible. The picker is often filtered (the slot's level when
    // opened from an empty slot, the class source, the record type), and the fetched record can fall outside it,
    // e.g. a 3rd-level spell fetched from a level 0 slot. Widen only the filters that hide it, redraw, and return a
    // note saying what changed ('' when it was visible).
    function revealFetchedPickerEntries(entries, pickerType) {
      if (window.CalmModals && typeof window.CalmModals.isOpen === 'function' && window.CalmModals.isOpen('calm-modal-learn')) {
        window.CalmModals.refreshLearnModal(entries);
        return '';
      }
      const wanted = (Array.isArray(entries) ? entries : []).filter(e => e && e.name);
      const shown = renderSpellPickerResults();
      const isShown = (e) => shown.some(m => String(m.name || '').toLowerCase() === String(e.name).toLowerCase());
      const target = wanted.find(e => !isShown(e));
      if (!target) return '';
      const notes = [];
      const eType = String(target.type || '').toLowerCase();
      const typeKey = eType.includes('stance') ? 'Stance' : (eType.includes('maneuver') ? 'Maneuver' : (eType.includes('spell') ? 'Spell' : null));
      if (typeKey && typeKey !== pickerType) {
        setSpellPickerType(typeKey);
        notes.push(`It is a ${typeKey.toLowerCase()}, so the list now shows ${typeKey.toLowerCase()}s.`);
      }
      const levelSel = document.getElementById('spell-picker-level-filter');
      if (levelSel && levelSel.value !== 'all') {
        const pool = window._spellPickerTargetPool || 'spontaneous';
        const srcSel = document.getElementById('spell-picker-source-filter');
        const src = srcSel && srcSel.value !== 'auto' ? srcSel.value : resolveAutoSpellFilterSource(pool);
        const lvl = typeKey === 'Spell' || (!typeKey && pickerType === 'Spell')
          ? resolveSpellLevelForPool(target, pool, src)
          : (target.level !== undefined ? Number(target.level) : null);
        const hasOpt = lvl !== null && lvl !== undefined && [...levelSel.options].some(o => o.value === String(lvl));
        levelSel.value = hasOpt ? String(lvl) : 'all';
        notes.push(hasOpt ? `It is level ${lvl}, so the list now shows level ${lvl}.` : 'The level filter was cleared to show it.');
      }
      if (!isShown(target) || notes.length) {
        let after = renderSpellPickerResults();
        const srcSel = document.getElementById('spell-picker-source-filter');
        if (!after.some(m => String(m.name || '').toLowerCase() === String(target.name).toLowerCase()) && srcSel && srcSel.value !== 'all') {
          srcSel.value = [...srcSel.options].some(o => o.value === 'all') ? 'all' : srcSel.value;
          notes.push('Its class list does not match this filter, so all classes are shown.');
          after = renderSpellPickerResults();
        }
      }
      return notes.join(' ');
    }

    async function triggerSpellPickerAiSearch(overrideQuery = null) {
      const calmLearnOpen = Boolean(window.CalmModals && typeof window.CalmModals.isOpen === 'function' && window.CalmModals.isOpen('calm-modal-learn'));
      const q = String((overrideQuery !== null && overrideQuery !== undefined ? overrideQuery : (calmLearnOpen ? document.getElementById('calm-learn-search')?.value : document.getElementById('spell-picker-search')?.value)) || '').trim();
      const type = window._currentSpellPickerType || 'Spell';
      if (!q) {
        showToast('Please enter a spell or maneuver name to search.', 'error', { wrap: true });
        return;
      }

      const resultsBox = calmLearnOpen
        ? document.querySelector('#calm-modal-learn [data-calm-modal-slot="body"]')
        : document.getElementById('spell-picker-results-container');
      if (!resultsBox) return;

      // Layer 1 Deterministic Fast-Path (0 Tokens, <0.3 ms) before requiring Gemini API Key
      if (q.length >= 8 && typeof RuleEngine !== 'undefined' && typeof RuleEngine.scribeRuleText === 'function') {
        const bpHint = type === 'Spell' ? 'spell' : 'feat';
        const customPrefix = type === 'Spell' ? 'spl-custom' : (type === 'Stance' ? 'stnc-custom' : 'mnv-custom');
        const tempSlug = q.split(/[,:]/)[0].toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 32) || 'scribed';
        const sRes = RuleEngine.scribeRuleText(q, {
          blueprint: bpHint,
          type,
          id: `${customPrefix}-${tempSlug}-${Date.now().toString(36)}`
        });
        if (sRes && sRes.hasRealMech && sRes.coverage === 'full' && sRes.entry) {
          const entry = sRes.entry;
          entry.type = type;
          entry.category = type;
          const catalog = getCombinedSpellManeuverCatalog();
          const existingMatch = catalog.find(m =>
            (m.name || '').toLowerCase().trim() === (entry.name || '').toLowerCase().trim()
            && String(m.type || '').toLowerCase().includes(type.toLowerCase())
          );
          if (existingMatch) {
            const relaxNote = revealFetchedPickerEntries([existingMatch], type);
            const escName = typeof UI !== 'undefined' && typeof UI.escapeHtml === 'function' ? UI.escapeHtml(existingMatch.name) : existingMatch.name;
            const escNote = relaxNote ? ' ' + (typeof UI !== 'undefined' && typeof UI.escapeHtml === 'function' ? UI.escapeHtml(relaxNote) : relaxNote) : '';
            showDiceTopToast({
              icon: '📖',
              title: 'Found in Catalog',
              breakdown: `"${escName}" already exists in the catalog!${escNote}`,
              total: 'Revealed'
            });
            return;
          }
          if (type === 'Spell') {
            const lvlSel = document.getElementById('spell-picker-level-filter')?.value || 'all';
            const pickedLvl = /^\d+$/.test(lvlSel) ? Math.max(0, Math.min(9, Number(lvlSel))) : 1;
            entry.level = pickedLvl;
            if (!entry.learnedAt || typeof entry.learnedAt !== 'object') entry.learnedAt = { class: {}, domain: {} };
            else {
              entry.learnedAt.class = entry.learnedAt.class || {};
              entry.learnedAt.domain = entry.learnedAt.domain || {};
            }
          } else {
            const lvlSel = document.getElementById('spell-picker-level-filter')?.value || 'all';
            entry.level = /^\d+$/.test(lvlSel) ? Math.max(1, Math.min(9, Number(lvlSel))) : 1;
            const srcSel = document.getElementById('spell-picker-source-filter')?.value || '';
            if (srcSel && !['all', 'auto', 'class'].includes(srcSel)) entry.discipline = srcSel;
          }
          masterDb.push(entry);
          _spellCatalogCacheKey = '';
          saveStateToStorage();
          const relaxNote = revealFetchedPickerEntries([entry], type);
          const escName = typeof UI !== 'undefined' && typeof UI.escapeHtml === 'function' ? UI.escapeHtml(entry.name) : entry.name;
          const escNote = relaxNote ? ' ' + (typeof UI !== 'undefined' && typeof UI.escapeHtml === 'function' ? UI.escapeHtml(relaxNote) : relaxNote) : '';
          showDiceTopToast({
            icon: '⚡',
            title: 'Scribed (0 Tokens)',
            breakdown: `"${escName}" parsed deterministically into V3 blocks!${escNote}`,
            total: 'V3 Scribed'
          });
          return;
        }
      }

      const apiKey = typeof RuleMaster !== 'undefined' ? RuleMaster.getApiKey() : (localStorage.getItem('gemini_api_key') || '');
      if (!apiKey) {
        showToast('Please configure a valid Google Gemini API key in Settings ⚙️ (top right) to search with Rule Master.', 'error', { wrap: true });
        if (typeof openSettingsModal === 'function') openSettingsModal();
        return;
      }

      const safeQ = (typeof UI !== 'undefined' && typeof UI.escapeHtml === 'function') ? UI.escapeHtml(q) : q;
      const safeType = (typeof UI !== 'undefined' && typeof UI.escapeHtml === 'function') ? UI.escapeHtml(type) : type;
      if (calmLearnOpen) {
        resultsBox.innerHTML = `
          <div class="calm-modal-scroll">
            <div class="calm-m-empty">
              <div class="calm-m-empty-ico">✨</div>
              <p class="calm-m-empty-title">Rule Master crafting D&amp;D 3.5e RAW data…</p>
              <p id="spell-picker-ai-status" class="calm-m-empty-sub">"${safeQ}" (${safeType}) — scanning official sourcebooks…</p>
            </div>
          </div>
        `;
      } else {
        resultsBox.innerHTML = `
          <div class="p-5 bg-slate-950/90 border border-purple-500/50 rounded-xl text-center space-y-2.5 shadow-2xl">
            <div class="inline-block w-7 h-7 border-2 border-purple-400 border-t-transparent rounded-full animate-spin"></div>
            <div class="text-xs font-bold text-purple-200">✨ Rule Master crafting D&D 3.5e RAW data...</div>
            <div id="spell-picker-ai-status" class="text-[11px] text-slate-400 font-mono">
              "${safeQ}" (${safeType}) ➔ Scanning official D&D 3.5e sourcebooks...
            </div>
          </div>
        `;
      }

      const statusEl = document.getElementById('spell-picker-ai-status');

      try {
        let rows = null;
        if (typeof RuleMaster !== 'undefined' && typeof RuleMaster.fetchSingleAiRuleRows === 'function') {
          rows = await RuleMaster.fetchSingleAiRuleRows(q, type, apiKey, statusEl);
        } else {
          throw new Error('RuleMaster engine is not ready.');
        }

        if (!rows || !rows.length) {
          throw new Error(`No official rule entry found for "${q}".`);
        }

        const entries = RuleMaster.convertRowsToEntries(rows);
        entries.forEach(entry => {
          const exists = masterDb.some(m => (m.name || '').toLowerCase() === (entry.name || '').toLowerCase());
          if (!exists) {
            masterDb.push(entry);
          }
        });

        saveStateToStorage();
        const relaxNote = revealFetchedPickerEntries(entries, type);
        showDiceTopToast({
          icon: '✨',
          title: 'Rule Master',
          breakdown: `"${q}" found and saved to Master DB!${relaxNote ? ' ' + relaxNote : ''}`,
          total: '+1 Entry'
        });
      } catch (err) {
        const safeErrMsg = (typeof UI !== 'undefined' && typeof UI.escapeHtml === 'function')
          ? UI.escapeHtml(err.message || 'Could not fetch entry.')
          : String(err.message || 'Could not fetch entry.');
        if (calmLearnOpen) {
          resultsBox.innerHTML = `
            <div class="calm-modal-scroll">
              <div class="calm-m-empty">
                <div class="calm-m-empty-ico">⚠️</div>
                <p class="calm-m-empty-title">Rule Master Lookup Error</p>
                <p class="calm-m-empty-sub">${safeErrMsg}</p>
                <button type="button" data-action="spells:picker-results-refresh" class="calm-m-btn">← Back to List</button>
              </div>
            </div>
          `;
        } else {
          resultsBox.innerHTML = `
            <div class="p-4 bg-rose-950/60 border border-rose-600 rounded-xl text-center space-y-2">
              <div class="text-rose-400 font-bold text-xs">⚠️ Rule Master Lookup Error</div>
              <p class="text-[11px] text-slate-300">${safeErrMsg}</p>
              <button type="button" data-action="spells:picker-results-refresh" class="mt-2 text-xs bg-slate-800 hover:bg-slate-700 text-white font-bold py-1 px-3 rounded-lg border border-slate-700">Back to List</button>
            </div>
          `;
        }
      }
    }

    // 14 Official Body Slot Definitions matching GSheet (Madde 6 & 8)
    const BODY_SLOT_DEFS = [
      { key: 'head', name: 'Head', trName: 'Head / Headband / Helm', icon: '👑', allowed: ['Head', 'Wondrous Item'] },
      { key: 'eyes', name: 'Eyes', trName: 'Eyes / Goggles / Lenses', icon: '👁️', allowed: ['Eyes', 'Wondrous Item'] },
      { key: 'neck', name: 'Neck', trName: 'Neck / Amulet / Periapt', icon: '📿', allowed: ['Neck', 'Wondrous Item'] },
      { key: 'shoulders', name: 'Shoulders', trName: 'Shoulders / Cloak / Cape', icon: '🧥', allowed: ['Shoulders', 'Wondrous Item'] },
      { key: 'armor', name: 'Armor', trName: 'Body Armor / Robe', icon: '🛡️', allowed: ['Armor'] },
      { key: 'torso', name: 'Torso', trName: 'Torso / Shirt / Vest', icon: '🦺', allowed: ['Torso'] },
      { key: 'belt', name: 'Belt', trName: 'Belt / Girdle / Waist', icon: '🪢', allowed: ['Belt', 'Wondrous Item'] },
      { key: 'bracers', name: 'Bracers', trName: 'Arms / Bracers / Wrists', icon: '🦾', allowed: ['Bracers', 'Wondrous Item'] },
      { key: 'gloves', name: 'Gloves', trName: 'Hands / Gloves / Gauntlets', icon: '🧤', allowed: ['Gloves', 'Wondrous Item'] },
      { key: 'ring1', name: 'Ring 1', trName: 'Left Ring', icon: '💍', allowed: ['Ring'] },
      { key: 'ring2', name: 'Ring 2', trName: 'Right Ring', icon: '💍', allowed: ['Ring'] },
      { key: 'boots', name: 'Boots', trName: 'Feet / Boots / Shoes', icon: '👢', allowed: ['Boots', 'Wondrous Item'] },
      { key: 'mainHand', name: 'Main Hand', trName: 'Main Hand / Primary Weapon', icon: '⚔️', allowed: ['Weapon'] },
      { key: 'offHand', name: 'Off-Hand/Shield', trName: 'Off-Hand / Shield', icon: '🛡️', allowed: ['Weapon', 'Shield'] }
    ];

    // Helper: Match and resolve base items against official Core D&D 3.5e Catalog (O(1) Memoized)
    let _baseItemLookupCache = new Map();
    let _baseItemLookupCatalogVer = -1;
    let _sortedEquipmentCandidatesCache = null;

    function findBaseItemInSrdCore(rawName) {
      if (!rawName || typeof rawName !== 'string') return null;
      const catalog = (window.SrdCompendium && typeof window.SrdCompendium.getAllLoaded === 'function')
        ? window.SrdCompendium.getAllLoaded()
        : [];
      if (!Array.isArray(catalog) || catalog.length === 0) return null;

      const curVer = window._srdCatalogVersion || catalog.length;
      if (_baseItemLookupCatalogVer !== curVer) {
        _baseItemLookupCache.clear();
        _sortedEquipmentCandidatesCache = null;
        _baseItemLookupCatalogVer = curVer;
      }

      const rawKey = rawName.trim().toLowerCase();
      if (_baseItemLookupCache.has(rawKey)) {
        return _baseItemLookupCache.get(rawKey);
      }

      // 1. Clean Enhancement & Material prefixes/suffixes
      let cleaned = rawKey
        .replace(/\+\d+/g, '')
        .replace(/\b(?:masterwork|mwk|flaming|frost|shock|shocking|keen|holy|unholy|vicious|defending|anarchic|axiomatic|speed|vorpal|ghost touch|wounding|bane|throwing|returning|spell resistance \d+|fortification|slick|shadow|silent moves|glamered)\b/gi, '')
        .replace(/\b(?:adamantine|mithral|mithril|alchemical silver|silver|cold iron|darkwood|dragonhide)\b/gi, '')
        .replace(/[\(\)\[\],]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

      if (!cleaned) {
        _baseItemLookupCache.set(rawKey, null);
        return null;
      }

      // 2. O(1) Exact Match via SrdCompendium or fallback
      if (window.SrdCompendium && typeof window.SrdCompendium.getByName === 'function') {
        const directHit = window.SrdCompendium.getByName(cleaned, 'Weapon')
          || window.SrdCompendium.getByName(cleaned, 'Armor')
          || window.SrdCompendium.getByName(cleaned, 'Shield')
          || window.SrdCompendium.getByName(cleaned);
        if (directHit && (directHit.name || '').toLowerCase() === cleaned) {
          _baseItemLookupCache.set(rawKey, directHit);
          return directHit;
        }
      } else {
        const exact = catalog.find(c => (c.name || '').toLowerCase() === cleaned);
        if (exact) {
          _baseItemLookupCache.set(rawKey, exact);
          return exact;
        }
      }

      // 3. Pre-sorted equipment-only longest substring match (excludes 1,113 spells & 452 feats)
      if (!_sortedEquipmentCandidatesCache) {
        const equipTypes = new Set(['weapon', 'armor', 'shield', 'equipment', 'wondrous', 'ring', 'rod', 'staff', 'wand', 'potion', 'scroll']);
        _sortedEquipmentCandidatesCache = catalog
          .filter(c => c && c.name && equipTypes.has(String(c.type || c.category || '').toLowerCase()))
          .map(c => ({ item: c, lowerName: c.name.toLowerCase(), len: c.name.length }))
          .sort((a, b) => b.len - a.len);
      }

      for (let i = 0; i < _sortedEquipmentCandidatesCache.length; i++) {
        const entry = _sortedEquipmentCandidatesCache[i];
        const cName = entry.lowerName;
        if (cleaned === cName || cleaned.endsWith(' ' + cName) || cleaned.startsWith(cName + ' ') || cleaned.includes(' ' + cName + ' ') || cleaned.includes(cName)) {
          _baseItemLookupCache.set(rawKey, entry.item);
          return entry.item;
        }
      }

      _baseItemLookupCache.set(rawKey, null);
      return null;
    }

    // D&D 3.5e RAW Inventory & Slot Validators (Master DB as Single Source of Truth)
    function isConsumableOrSlotless(item) {
      if (!item) return false;
      const baseMatch = typeof findBaseItemInSrdCore === 'function' ? findBaseItemInSrdCore(item.name) : null;
      if (baseMatch && ['weapon', 'armor', 'shield'].includes((baseMatch.type || '').toLowerCase())) {
        return false;
      }
      if (typeof RuleEngine !== 'undefined' && typeof RuleEngine.isConsumableOrSlotlessItem === 'function') {
        return RuleEngine.isConsumableOrSlotlessItem(item, typeof masterDb !== 'undefined' ? masterDb : null);
      }
      const cat = (item.category || '').toLowerCase().trim();
      const slot = (item.slot || '').toLowerCase().trim();
      const name = (item.name || '').toLowerCase().trim();
      if (cat === 'weapon' || cat === 'armor' || cat === 'shield') return false;
      if (['main hand', 'off hand', 'off-hand', 'two-handed', 'both hands', 'armor', 'shield', 'off-hand/shield'].includes(slot)) return false;
      if (['consumable', 'scroll', 'potion', 'wand'].includes(cat) || slot === 'consumable') return true;
      return /^(?:scroll|potion|wand|elixir|oil) of\b/.test(name);
    }

    function getValidSlotForItem(item) {
      if (!item || isConsumableOrSlotless(item)) return null;

      // 0. Resolve base item slot via SrdCompendium
      const baseMatch = typeof findBaseItemInSrdCore === 'function' ? findBaseItemInSrdCore(item.name) : null;
      if (baseMatch) {
        const bType = (baseMatch.type || '').toLowerCase();
        const bSlot = (baseMatch.slot || '').toLowerCase();
        if (bType === 'weapon' || bSlot.includes('main hand') || bSlot.includes('two-hand')) return 'mainHand';
        if (bType === 'shield' || bSlot.includes('shield') || bSlot.includes('off-hand')) return 'offHand';
        if (bType === 'armor' || bSlot === 'armor') return 'armor';
      }

      let rawSlot = (item.slot || '').toLowerCase().trim();
      let rawType = (item.category || '').toLowerCase().trim();

      // 1. Consult Master DB first
      if (typeof masterDb !== 'undefined' && Array.isArray(masterDb)) {
        const cleanName = (item.masterDbName || item.name || '').toLowerCase().trim();
        const m = masterDb.find(e => (e.name || '').toLowerCase().trim() === cleanName);
        if (m) {
          if (m.slot && m.slot !== 'None' && m.slot !== 'Slotless' && m.slot !== '-') {
            rawSlot = m.slot.toLowerCase().trim();
          }
          if (m.type) {
            rawType = m.type.toLowerCase().trim();
          }
        }
      }

      // 2. Weapons & Shields
      if (rawType.includes('weapon') || rawSlot.includes('main hand') || rawSlot.includes('two-hand') || rawSlot.includes('both hands')) {
        return 'mainHand';
      }
      if (rawType.includes('shield') || rawSlot.includes('shield') || rawSlot.includes('off-hand')) {
        return 'offHand';
      }

      // 3. Official 12 Worn Slots
      if (rawSlot.includes('head') || rawSlot.includes('helm') || rawType === 'head') return 'head';
      if (rawSlot.includes('eyes') || rawSlot.includes('face') || rawSlot.includes('goggles') || rawType === 'eyes') return 'eyes';
      if (rawSlot.includes('neck') || rawSlot.includes('throat') || rawSlot.includes('amulet') || rawSlot.includes('periapt') || rawType === 'neck') return 'neck';
      if (rawSlot.includes('shoulder') || rawSlot.includes('cloak') || rawSlot.includes('cape') || rawType === 'shoulders') return 'shoulders';
      if (rawSlot === 'armor' || rawSlot.includes('body armor') || rawType === 'armor') return 'armor';
      if (rawSlot === 'torso' || rawSlot.includes('vest') || rawSlot.includes('shirt') || rawType === 'torso') return 'torso';
      if (rawSlot.includes('belt') || rawSlot.includes('waist') || rawType === 'belt') return 'belt';
      if (rawSlot.includes('bracer') || rawSlot.includes('arm') || rawType === 'bracers') return 'bracers';
      if (rawSlot.includes('glove') || rawSlot.includes('gauntlet') || rawSlot.includes('hand') || rawType === 'gloves') return 'gloves';
      if (rawSlot.includes('ring') || rawType.includes('ring')) return 'ring1';
      if (rawSlot.includes('boot') || rawSlot.includes('feet') || rawType === 'boots') return 'boots';

      // 4. Fallback based on specific item names (e.g. if categorized generically as 'Wondrous Item')
      const nameLower = (item.name || '').toLowerCase();
      if (nameLower.includes('cloak') || nameLower.includes('cape') || nameLower.includes('mantle')) return 'shoulders';
      if (nameLower.includes('boot') || nameLower.includes('shoes') || nameLower.includes('slippers')) return 'boots';
      if (nameLower.includes('helm') || nameLower.includes('circlet') || nameLower.includes('hat') || nameLower.includes('crown') || nameLower.includes('headband')) return 'head';
      if (nameLower.includes('goggles') || nameLower.includes('lenses') || nameLower.includes('glasses') || nameLower.includes('mask')) return 'eyes';
      if (nameLower.includes('amulet') || nameLower.includes('necklace') || nameLower.includes('periapt') || nameLower.includes('medallion') || nameLower.includes('collar')) return 'neck';
      if (nameLower.includes('belt') || nameLower.includes('girdle') || nameLower.includes('sash')) return 'belt';
      if (nameLower.includes('bracers') || nameLower.includes('armbands')) return 'bracers';
      if (nameLower.includes('gauntlets') || nameLower.includes('gloves')) return 'gloves';
      if (nameLower.includes('vest') || nameLower.includes('shirt') || nameLower.includes('vestment') || nameLower.includes('tunic')) return 'torso';
      if (nameLower.includes('ring')) return 'ring1';

      return null;
    }

    function sanitizeBodySlots(charObj) {
      if (!charObj || !charObj.bodySlots) return false;
      let fixed = false;
      Object.keys(charObj.bodySlots).forEach(slotKey => {
        const slot = charObj.bodySlots[slotKey];
        if (slot && slot.name && slot.name !== '-') {
          if (isConsumableOrSlotless(slot)) {
            console.warn(`[3.5e Rule Audit] Invalid equipped item '${slot.name}' (${slotKey}) unequipped and moved to backpack.`);
            if (!Array.isArray(charObj.gearPool)) charObj.gearPool = [];
            const existsInPool = charObj.gearPool.some(p => (p.name || '').toLowerCase().trim() === (slot.name || '').toLowerCase().trim());
            if (!existsInPool) {
              charObj.gearPool.push({
                id: Date.now() + Math.floor(Math.random() * 1000),
                name: slot.name,
                masterDbName: slot.masterDbName || slot.name,
                category: 'Consumable',
                slot: 'Consumable',
                qty: 1,
                weight: Number(slot.weight) || 0,
                cost: Number(slot.cost) || 0,
                desc: slot.desc || '',
                isBelt: true,
                isEquipped: false
              });
            } else {
              const pItem = charObj.gearPool.find(p => (p.name || '').toLowerCase().trim() === (slot.name || '').toLowerCase().trim());
              if (pItem) pItem.isEquipped = false;
            }
            charObj.bodySlots[slotKey] = { name: '-', active: false, weight: 0, cost: 0, desc: '' };
            fixed = true;
          }
        }
      });
      return fixed;
    }

    // Abilities Grid & Bio Summary
    function renderAbilities() {
      if (!character) return;

      // Bio summary
      if (document.getElementById('core-name')) document.getElementById('core-name').textContent = character.name || 'Unnamed Hero';
      if (document.getElementById('core-race')) document.getElementById('core-race').textContent = character.race || 'No Race Selected';
      if (document.getElementById('core-classes')) document.getElementById('core-classes').textContent = (character.classes || 'No Class Selected') + ` • Level ${character.level || 1}`;
      if (document.getElementById('core-speed')) document.getElementById('core-speed').textContent = (character.effectiveSpeed ?? character.baseSpeed ?? 30) + ' ft';

      // Ability scores
      const container = document.getElementById('abilities-grid');
      if (container) {
        container.innerHTML = '';

        const stats = [
          { key: 'str', label: 'STR' },
          { key: 'dex', label: 'DEX' },
          { key: 'con', label: 'CON' },
          { key: 'int', label: 'INT' },
          { key: 'wis', label: 'WIS' },
          { key: 'cha', label: 'CHA' }
        ];

        stats.forEach(s => {
          const isNonability = Boolean(character.abilityNonabilities?.[s.key] || character.abilities?.[s.key] === null);
          const score = isNonability ? null : (Number(character.abilities?.[s.key]) || 10);
          const base = isNonability ? null : (Number(character.baseAbilities?.[s.key]) || score);
          const bonusDiff = isNonability ? 0 : (score - base);
          const mod = isNonability
            ? 0
            : ((typeof RuleEngine !== 'undefined' && RuleEngine.getAbilityMod)
              ? RuleEngine.getAbilityMod(score)
              : Math.floor((score - 10) / 2));

          const sourcesList = isNonability ? [] : (Array.isArray(character.abilitySources?.[s.key]) ? character.abilitySources[s.key] : []);
          const sourceText = sourcesList
            .filter(src => src && (src.source || src.name))
            .map(src => {
              const srcName = src.source || src.name || 'Bonus';
              const val = src.val !== undefined ? src.val : (src.value !== undefined ? src.value : 0);
              return `${srcName} (${val >= 0 ? '+' + val : val})`;
            })
            .join(', ');

          const div = document.createElement('div');
          div.className = 'bg-slate-900 border border-slate-700 rounded-xl p-2 sm:p-2.5 flex flex-col justify-between shadow-sm';
          if (isNonability) div.title = 'Nonability (no score; modifier +0)';
          else if (sourceText) div.title = `Bonus Sources: ${sourceText}`;
          div.innerHTML = `
            <div class="flex items-center justify-between">
              <span class="text-[10px] font-bold text-slate-400 uppercase">${UI.escapeHtml(s.label)}</span>
              ${bonusDiff !== 0 ? `<span class="text-[10px] font-mono px-1 rounded ${bonusDiff > 0 ? 'bg-emerald-950 text-emerald-400 border border-emerald-800' : 'bg-rose-950 text-rose-400 border border-rose-800'}">${bonusDiff > 0 ? '+' + bonusDiff : bonusDiff}</span>` : ''}
            </div>
            <div class="text-xl sm:text-2xl font-black text-amber-400 font-mono my-0.5">${isNonability ? '—' : score}</div>
            <div class="flex items-center justify-between text-xs font-mono">
              <span class="${isNonability ? 'text-slate-500' : (mod >= 0 ? 'text-emerald-400' : 'text-rose-400')} font-bold">${isNonability ? '—' : ((mod >= 0 ? '+' : '') + mod)}</span>
              ${isNonability ? `<span class="text-[10px] text-slate-500 font-sans">Nonability</span>` : (bonusDiff !== 0 ? `<span class="text-[10px] text-slate-500 font-sans">Taban: ${base}</span>` : '')}
            </div>
            ${sourceText ? `<div class="text-[10px] text-emerald-400/90 truncate mt-1 pt-1 border-t border-slate-800" title="${UI.escapeAttr(sourceText)}">✨ ${UI.escapeHtml(sourceText)}</div>` : ''}
          `;
          container.appendChild(div);
        });
      }

    }

    let currentViewedFeatName = null;
    let isFeatPickerForLevelUp = false;

    function getAllWarlockInvocations() {
      const map = new Map();
      if (typeof window !== 'undefined' && window.SrdCompendium && typeof window.SrdCompendium.getAllLoaded === 'function') {
        window.SrdCompendium.getAllLoaded().filter(i => i && (i.category === 'Warlock Invocation' || (i.type === 'Special Ability' && i.category === 'Warlock Invocation'))).forEach(inv => {
          map.set((inv.name || '').toLowerCase(), {
            ...inv,
            prereq: inv.prerequisites || inv.prereq || (`Warlock Level ${inv.minLevel || 1}`),
            benefit: inv.shortDescription || inv.benefit || inv.description || ''
          });
        });
      }
      if (typeof masterDb !== 'undefined' && Array.isArray(masterDb)) {
        masterDb.filter(i => i && (i.category === 'Warlock Invocation' || (i.type === 'Special Ability' && i.category === 'Warlock Invocation'))).forEach(inv => {
          const k = (inv.name || '').toLowerCase();
          if (k && !map.has(k)) {
            map.set(k, inv);
          }
        });
      }
      return Array.from(map.values());
    }

    function isWarlockInvocationLevel(level) {
      const l = Number(level);
      return [1, 2, 4, 6, 8, 10, 11, 13, 16, 18, 20].includes(l);
    }

    function getWarlockMaxTierForLevel(level) {
      const l = Number(level);
      if (l >= 16) return 'Dark';
      if (l >= 11) return 'Greater';
      if (l >= 6) return 'Lesser';
      return 'Least';
    }

    function isWarlockEnabledForLevel(levelIdx = null) {
      if (!character) return false;
      // 1. Check if Warlock Boon is active via settings, casterType or character boons
      const clMode = character.settings?.clMode || '';
      const cType = character.settings?.casterType || '';
      const hasWarlockBoon = character.settings?.warlockBoon === true || 
        cType === 'warlock' ||
        clMode.includes('Warlock Boon') ||
        (character.boons && character.boons.some(b => String(b.name || b).toLowerCase().includes('warlock')));
      if (hasWarlockBoon) return true;

      // 2. Check if Warlock class level was taken
      const prog = character.levelProgression || [];
      if (levelIdx !== null && levelIdx !== undefined && levelIdx >= 0 && levelIdx < prog.length) {
        // If checking a specific level row in progression, check if Warlock was taken at or before this level
        for (let i = 0; i <= levelIdx; i++) {
          if ((prog[i]?.className || '').toLowerCase() === 'warlock') return true;
        }
        return false;
      }

      // Check if character has taken any Warlock level in progression or classes
      const hasWarlockProg = prog.some(p => (p.className || '').toLowerCase() === 'warlock');
      const hasWarlockClass = typeof character.classes === 'string' 
        ? character.classes.toLowerCase().includes('warlock') 
        : (Array.isArray(character.classes) && character.classes.some(c => (typeof c === 'string' ? c : (c?.name || '')).toLowerCase() === 'warlock'));
      return Boolean(hasWarlockProg || hasWarlockClass);
    }

    function updateQuickFeatCategoryWarlockState(levelIdx = null) {
      const opt = document.getElementById('quick-feat-opt-warlock') || document.querySelector('#quick-feat-category option[value="Warlock Invocation"]');
      if (!opt) return;

      const isAllowed = isWarlockEnabledForLevel(levelIdx);
      if (isAllowed) {
        opt.disabled = false;
        opt.textContent = "🔮 Warlock Invocation";
        opt.title = "Warlock Invocations";
      } else {
        opt.disabled = true;
        opt.textContent = "🔮 Warlock Invocation (Locked: Requires Warlock Level or Boon)";
        opt.title = "Requires at least 1 Warlock class level or the 'Warlock Boon' CL rule.";
      }
    }

    function isLevelQualifiesForFeat(level, mode) {
      const m = String(mode || '');
      if (m.startsWith('Every 2 Levels')) {
        return (Number(level) % 2 === 1);
      } else if (m.startsWith('Every 4 Levels')) {
        return level === 1 || (level % 4 === 0);
      } else if (m.startsWith('All Free / Custom')) {
        return true;
      } else {
        // Standard 3.5e (1, 3, 6, 9, 12, 15, 18)
        return level === 1 || (level % 3 === 0);
      }
    }

    function calculateSorcererSlots(sorcererLvl, chaScore, existingSlots = null) {
      const prevSlots = Array.isArray(existingSlots) ? existingSlots : (Array.isArray(character?.spellcasting?.slots) ? character.spellcasting.slots : []);
      if (character?.isNpc && prevSlots.length > 0) {
        return prevSlots;
      }
      if (Number(sorcererLvl) <= 0) {
        if (character?.isNpc && Array.isArray(character?.spellcasting?.slots) && character.spellcasting.slots.length > 0) {
          return character.spellcasting.slots;
        }
        return prevSlots.filter(s => (Number(s.daily) || 0) > 0);
      }
      const clampedLvl = Math.min(20, Math.max(1, Number(sorcererLvl) || 1));
      const chaMod = Math.floor(((Number(chaScore) || 10) - 10) / 2);
      const basePerLvl = {
        1:  [5, 3],
        2:  [6, 4],
        3:  [6, 5],
        4:  [6, 6, 3],
        5:  [6, 6, 4],
        6:  [6, 6, 5, 3],
        7:  [6, 6, 6, 4],
        8:  [6, 6, 6, 5, 3],
        9:  [6, 6, 6, 6, 4],
        10: [6, 6, 6, 6, 5, 3],
        11: [6, 6, 6, 6, 6, 4],
        12: [6, 6, 6, 6, 6, 5, 3],
        13: [6, 6, 6, 6, 6, 6, 4],
        14: [6, 6, 6, 6, 6, 6, 5, 3],
        15: [6, 6, 6, 6, 6, 6, 6, 4],
        16: [6, 6, 6, 6, 6, 6, 6, 5, 3],
        17: [6, 6, 6, 6, 6, 6, 6, 6, 4],
        18: [6, 6, 6, 6, 6, 6, 6, 6, 5, 3],
        19: [6, 6, 6, 6, 6, 6, 6, 6, 6, 4],
        20: [6, 6, 6, 6, 6, 6, 6, 6, 6, 6]
      };
      const knownPerLvl = {
        1:  [4, 2],
        2:  [5, 2],
        3:  [5, 3],
        4:  [6, 3, 1],
        5:  [6, 4, 2],
        6:  [7, 4, 2, 1],
        7:  [7, 5, 3, 2],
        8:  [8, 5, 3, 2, 1],
        9:  [8, 5, 4, 3, 2],
        10: [9, 5, 4, 3, 2, 1],
        11: [9, 5, 5, 3, 2, 2],
        12: [9, 5, 5, 4, 3, 2, 1],
        13: [9, 5, 5, 4, 3, 2, 2],
        14: [9, 5, 5, 4, 4, 3, 2, 1],
        15: [9, 5, 5, 4, 4, 3, 2, 2],
        16: [9, 5, 5, 4, 4, 3, 3, 2, 1],
        17: [9, 5, 5, 4, 4, 3, 3, 2, 2],
        18: [9, 5, 5, 4, 4, 3, 3, 3, 2, 1],
        19: [9, 5, 5, 4, 4, 3, 3, 3, 3, 2],
        20: [9, 5, 5, 4, 4, 3, 3, 3, 3, 3]
      };
      const base = basePerLvl[clampedLvl] || [6, 6, 4];
      const knownArr = knownPerLvl[clampedLvl] || [6, 4, 2];
      const names = ['Cantrip', '1st Level', '2nd Level', '3rd Level', '4th Level', '5th Level', '6th Level', '7th Level', '8th Level', '9th Level'];
      const result = base.map((dailyBase, spellLvl) => {
        let bonus = 0;
        if (spellLvl > 0 && chaMod >= spellLvl) {
          bonus = 1 + Math.floor((chaMod - spellLvl) / 4);
        }
        const prev = prevSlots.find(s => Number(s.level) === spellLvl);
        const dmBonus = prev ? (Number(prev.dmBonus) || 0) : 0;
        const tempBonus = prev ? Math.max(0, Number(prev.tempBonus) || 0) : 0;
        const knownBonus = prev ? (Number(prev.knownBonus) || 0) : 0;
        const dailyTotal = Math.max(0, dailyBase + bonus + dmBonus + tempBonus);
        const usedVal = prev ? Math.min(dailyTotal, Math.max(0, Number(prev.used) || 0)) : 0;
        const baseKnown = knownArr[spellLvl] ?? (spellLvl === 0 ? 4 : 1);
        const knownTotal = Math.max(0, baseKnown + knownBonus);
        return {
          level: spellLvl,
          name: names[spellLvl] || `Level ${spellLvl}`,
          known: knownTotal,
          knownBonus: knownBonus,
          daily: dailyTotal,
          dmBonus: dmBonus,
          ...(tempBonus > 0 ? { tempBonus } : {}),
          used: usedVal
        };
      });
      // Retain custom unlocked higher-level slots
      if (Array.isArray(prevSlots)) {
        prevSlots.forEach(prev => {
          if (prev && Number(prev.level) >= base.length) {
            result.push({
              level: Number(prev.level),
              name: names[prev.level] || `Level ${prev.level}`,
              known: Number(prev.known) || Number(prev.daily) || 0,
              knownBonus: Number(prev.knownBonus) || 0,
              daily: Number(prev.daily) || 0,
              dmBonus: Number(prev.dmBonus) || 0,
              used: Math.min(Number(prev.daily) || 0, Number(prev.used) || 0)
            });
          }
        });
      }
      return result;
    }
    function applyFeatModeSetting(val) {
      if (!character) return;
      if (!character.settings) character.settings = {};
      const norm = String(val || '').startsWith('Every 2 Levels')
        ? 'Every 2 Levels (1, 3, 5, 7, 9, 11, 13, 15, 17, 19)'
        : (val || 'Standard 3.5e (1, 3, 6, 9, 12, 15, 18)');
      character.settings.featMode = norm;
      const sel = document.getElementById('setting-feat-mode');
      if (sel) sel.value = norm;
      saveStateToStorage(true);
      renderLevelProgression();
    }

    function onSettingFeatModeChange() {
      const sel = document.getElementById('setting-feat-mode');
      if (sel) applyFeatModeSetting(sel.value);
    }

    function applyCasterLevelRule() {
      if (!character) return;
      if (character.isNpc) {
        // Monster/NPC CL and slots are protected from progression table resets
        if (character.spellcasting && (character.spellcasting.cl !== undefined || character.spellcasting.caster_level !== undefined)) {
          const rawCl = Number(character.spellcasting.cl ?? character.spellcasting.caster_level) || 0;
          character.spellcasting.cl = rawCl;
          if (!Array.isArray(character.spellcasting.slots) || character.spellcasting.slots.length === 0) {
            const statKey = character.spellcasting.statName || character.spellcasting.ability?.toUpperCase() || 'CHA';
            const chaVal = character.stats?.[statKey]?.value ?? character.abilities?.[statKey.toLowerCase()] ?? 10;
            character.spellcasting.slots = calculateSorcererSlots(rawCl, chaVal, character.spellcasting.slots);
          }
        }
        return;
      }
      if (!character.settings) character.settings = {};
      const prog = character.levelProgression || [];
      const activeLevels = prog.filter(p => p.active !== false).length || Number(character.level) || 6;
      const discLvls = getMagicDisciplineClassLevels(character);
      const sorcLvls = discLvls.spontaneous || 0;
      const martialLvls = discLvls.martial || 0;
      const otherLvls = Math.max(0, activeLevels - martialLvls);

      const isSpontBoon = isDisciplineHomebrew('spontaneous', character);
      const isMartialBoon = isDisciplineHomebrew('martial', character);

      if (character.spellcasting) {
        if (isSpontBoon) {
          character.spellcasting.cl = Math.max(sorcLvls, activeLevels, 1);
        } else {
          character.spellcasting.cl = sorcLvls;
        }
        const chaVal = character.stats?.CHA?.value ?? character.abilities?.cha ?? 22;
        if ((sorcLvls > 0 || isSpontBoon) && character.spellcasting.cl > 0) {
          character.spellcasting.slots = calculateSorcererSlots(character.spellcasting.cl, chaVal, character.spellcasting.slots);
        } else {
          character.spellcasting.slots = (character.spellcasting.slots || []).filter(s => (Number(s.dmBonus) || 0) > 0);
        }
      }

      if (character.tomeOfBattle) {
        if (isMartialBoon) {
          character.tomeOfBattle.initiatorLevel = Math.max(1, activeLevels);
        } else {
          character.tomeOfBattle.initiatorLevel = Math.max(1, martialLvls + Math.floor(otherLvls / 2));
        }
      }
    }

    function renderCasterBoonUI() {
      if (!character) return;
      const settingsBoons = getSettingsBoonDisciplines(character);
      const entrySources = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getEntryCasterBoonSources === 'function')
        ? RuleEngine.getEntryCasterBoonSources(character)
        : [];
      const discLvls = getMagicDisciplineClassLevels(character);
      const prog = character.levelProgression || [];
      const activeLevels = prog.filter(p => p.active !== false).length || Number(character.level) || 1;
      const hasWarlockClass = prog.some(p => p && p.active !== false && String(p.className || '').toLowerCase().includes('warlock'))
        || String(character.classes || '').toLowerCase().includes('warlock');

      const DISCIPLINES = [
        { key: 'spontaneous', icon: '🔮', label: 'Spontaneous', short: 'Spontaneous', color: 'purple', classLvl: discLvls.spontaneous || 0 },
        { key: 'prepared', icon: '📖', label: 'Prepared (Vancian)', short: 'Prepared', color: 'sky', classLvl: discLvls.prepared || 0 },
        { key: 'divine', icon: '✨', label: 'Divine Prayer', short: 'Divine', color: 'amber', classLvl: discLvls.divine || 0 },
        { key: 'martial', icon: '⚔️', label: 'Martial Maneuvers', short: 'Martial', color: 'rose', classLvl: discLvls.martial || 0 },
        { key: 'warlock', icon: '👁️', label: 'Warlock Invocations', short: 'Warlock', color: 'indigo', classLvl: hasWarlockClass ? activeLevels : 0 }
      ];

      // 1. Settings Modal Multi-Discipline Toggle Bar (#setting-boon-disciplines-bar)
      const settingsBar = document.getElementById('setting-boon-disciplines-bar');
      if (settingsBar) {
        settingsBar.innerHTML = DISCIPLINES.map(d => {
          const isBoon = settingsBoons.includes(d.key);
          const entrySrc = entrySources.find(s => s.disc === d.key) || null;
          const isEntryOnly = Boolean(entrySrc && !isBoon);
          const hasClass = d.classLvl > 0;
          const activeClass = isEntryOnly
            ? 'bg-cyan-950/60 border-cyan-500/70 text-cyan-100 cursor-default'
            : (isBoon
              ? 'bg-purple-950/90 border-purple-400 text-white shadow-md ring-1 ring-purple-400/50 cursor-pointer active:scale-95'
              : (hasClass
                ? 'bg-emerald-950/50 border-emerald-600/60 text-emerald-200 hover:border-purple-400 cursor-pointer active:scale-95'
                : 'bg-slate-950/90 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-600 cursor-pointer active:scale-95'));
          const statusBadge = isEntryOnly
            ? `<span class="text-[10px] font-mono font-bold px-1.5 rounded bg-cyan-900/90 text-cyan-200 border border-cyan-500/70">🧬 ${UI.escapeHtml(entrySrc.sourceKind)}: ${UI.escapeHtml(entrySrc.sourceName)} (CL ${activeLevels})</span>`
            : (isBoon && hasClass
              ? `<span class="text-[10px] font-mono font-bold px-1.5 rounded bg-purple-600 text-white">🌟 Boon + Class (CL ${activeLevels})</span>`
              : (isBoon
                ? `<span class="text-[10px] font-mono font-bold px-1.5 rounded bg-purple-600 text-white">🌟 DM Boon (CL ${activeLevels})</span>`
                : (hasClass
                  ? `<span class="text-[10px] font-mono font-bold px-1.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-600/50">Class Lvl ${d.classLvl}</span>`
                  : `<span class="text-[10px] font-mono px-1.5 rounded bg-slate-900 text-slate-500 border border-slate-800">+ Add Boon</span>`)));
          const titleText = isEntryOnly
            ? `Granted by ${entrySrc.sourceKind}: ${entrySrc.sourceName} (V3 Caster Chassis). Edit the ${entrySrc.sourceKind.toLowerCase()} in Rule Crafter to modify.`
            : `Click to toggle ${d.label} as a DM Boon (CL = Character Level ${activeLevels}) without overwriting your class disciplines`;

          return `
            <button type="button" data-action="spells:toggle-homebrew" data-discipline="${d.key}" class="p-2 rounded-xl border text-left transition flex items-center justify-between gap-2 ${activeClass}" title="${UI.escapeAttr(titleText)}">
              <span class="flex items-center gap-1.5 text-[11px] font-bold truncate">
                <span>${d.icon}</span>
                <span class="truncate">${UI.escapeHtml(d.label)}</span>
              </span>
              ${statusBadge}
            </button>
          `;
        }).join('');
      }

      // 2. Level Up / Plan & Edit Level / Plan Modal Multi-Caster & Homebrew Bars
      ['lvlup-boon-disciplines-bar', 'change-class-boon-disciplines-bar'].forEach(barId => {
        const modalBar = document.getElementById(barId);
        if (!modalBar) return;
        modalBar.innerHTML = DISCIPLINES.map(d => {
          const isBoon = settingsBoons.includes(d.key);
          const entrySrc = entrySources.find(s => s.disc === d.key) || null;
          const isEntryOnly = Boolean(entrySrc && !isBoon);
          const hasClass = d.classLvl > 0;
          const chipCls = isEntryOnly
            ? 'bg-cyan-950/60 border-cyan-500/70 text-cyan-100 cursor-default'
            : (isBoon
              ? 'bg-gradient-to-r from-purple-700 to-indigo-700 border-purple-400 text-white shadow-sm ring-1 ring-purple-400/50 cursor-pointer active:scale-95'
              : (hasClass
                ? 'bg-emerald-950/70 border-emerald-600/60 text-emerald-200 hover:border-purple-400 cursor-pointer active:scale-95'
                : 'bg-slate-950/90 border-slate-800 text-slate-400 hover:text-white hover:border-slate-600 cursor-pointer active:scale-95'));
          const stateText = isEntryOnly
            ? `🧬 ${entrySrc.sourceKind} (CL ${activeLevels})`
            : (isBoon
              ? `🌟 Boon (CL ${activeLevels})`
              : (hasClass ? `Class Lvl ${d.classLvl}` : `+ Boon`));
          const titleText = isEntryOnly
            ? `Granted by ${entrySrc.sourceKind}: ${entrySrc.sourceName} (V3 Caster Chassis).`
            : `Click to toggle ${d.label} DM Boon (CL = Character Level ${activeLevels}) without overwriting your class disciplines`;
          return `
            <button type="button" data-action="spells:toggle-homebrew" data-discipline="${d.key}" class="px-2.5 py-1.5 rounded-lg border text-[10px] font-bold transition inline-flex items-center justify-between gap-1.5 ${chipCls}" title="${UI.escapeAttr(titleText)}">
              <span class="flex items-center gap-1 truncate">
                <span>${d.icon}</span>
                <span>${d.short}</span>
              </span>
              <span class="font-mono text-[10px] px-1.5 rounded shrink-0">${UI.escapeHtml(stateText)}</span>
            </button>
          `;
        }).join('');
      });
    }
    window.renderCasterBoonUI = renderCasterBoonUI;

    function toggleDisciplineHomebrew(disc) {
      if (!character) return;
      const target = String(disc || '').toLowerCase().trim();
      const valid = ['spontaneous', 'prepared', 'divine', 'martial', 'warlock'];
      if (!valid.includes(target)) return;

      const currentBoons = getSettingsBoonDisciplines(character);
      const wasActive = currentBoons.includes(target);
      const entrySources = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getEntryCasterBoonSources === 'function')
        ? RuleEngine.getEntryCasterBoonSources(character)
        : [];
      const entrySrc = entrySources.find(s => s.disc === target);
      if (entrySrc && !wasActive) {
        if (typeof showToast === 'function') {
          showToast(`${entrySrc.sourceKind} "${entrySrc.sourceName}" already grants this casting discipline via V3 Caster Chassis. Edit it in Rule Crafter to change.`, 'info', { wrap: true });
        }
        return;
      }
      const autoDisc = resolvePreferredMagicDiscipline(character) || 'spontaneous';

      if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
        CharStore.dispatch({
          type: 'spells/toggleHomebrew',
          payload: { discipline: target, fallbackDiscipline: autoDisc },
          meta: { label: `${!wasActive ? 'Enable' : 'Disable'} Homebrew (${target})` }
        });
      } else {
        if (!character.settings) character.settings = {};
        const nextBoons = wasActive ? currentBoons.filter(d => d !== target) : [...currentBoons, target];
        character.settings.boonDisciplines = nextBoons;
        character.settings.warlockBoon = nextBoons.includes('warlock');
        if (nextBoons.length > 0) {
          character.settings.casterTypeExplicit = true;
          if (!wasActive) {
            character.settings.casterType = target;
          } else if (!nextBoons.includes(character.settings.casterType)) {
            character.settings.casterType = nextBoons[0];
          }
          if (nextBoons.length === 1 && nextBoons[0] === 'warlock') {
            character.settings.clMode = 'Warlock Boon (Invocations & Eldritch Blast)';
          } else {
            character.settings.clMode = 'Character Level (Homebrew)';
          }
        } else {
          character.settings.casterTypeExplicit = false;
          character.settings.clMode = 'Class Level';
          character.settings.casterType = autoDisc;
        }
        saveStateToStorage(true);
      }

      const clSel = document.getElementById('setting-cl-mode');
      if (clSel) clSel.value = character.settings?.clMode || 'Class Level';
      const typeSel = document.getElementById('setting-caster-type');
      if (typeSel && typeSel.querySelector(`option[value="${character.settings?.casterType}"]`)) {
        typeSel.value = character.settings.casterType;
      }

      updateCasterTypeUIState();
      applyCasterLevelRule();

      const tabTarget = target === 'warlock' ? 'spontaneous' : target;
      if (!wasActive && ['spontaneous', 'prepared', 'divine', 'martial'].includes(tabTarget)) {
        window._userManualMagicDiscipline = tabTarget;
        character._preferredMagicDiscipline = tabTarget;
        switchMagicDisciplineTab(tabTarget);
      } else {
        autoSelectMagicDisciplineTab(character, true);
      }

      if (typeof updateQuickFeatCategoryWarlockState === 'function') {
        updateQuickFeatCategoryWarlockState();
      }
      if (typeof updateLevelUpCasterProgVisibility === 'function') {
        const curLvlupClass = document.getElementById('lvlup-class-select')?.value || '';
        if (curLvlupClass) updateLevelUpCasterProgVisibility(curLvlupClass);
      }
      renderSpellsCockpit();
      renderSpellSlots();
      renderKnownSpells();
      renderManeuvers();
      renderLevelProgression();

      if (typeof showDiceTopToast === 'function') {
        const labels = {
          spontaneous: 'Spontaneous Arcane',
          prepared: 'Prepared Arcane',
          divine: 'Divine Prayer',
          martial: 'Martial Maneuvers (IL)',
          warlock: 'Warlock Invocations'
        };
        const prog = character.levelProgression || [];
        const activeLevels = prog.filter(p => p.active !== false).length || Number(character.level) || 1;
        showDiceTopToast({
          icon: !wasActive ? '🌟' : 'ℹ️',
          title: `${labels[target] || target}: ${!wasActive ? 'Homebrew Enabled' : 'Homebrew Removed'}`,
          breakdown: !wasActive
            ? `Active at CL = Character Level (${activeLevels}) alongside your class disciplines.`
            : `Reverted ${labels[target] || target} to strict RAW class level progression.`,
          total: !wasActive ? `CL ${activeLevels}` : 'RAW Class Lvl'
        });
      }
    }
    window.toggleDisciplineHomebrew = toggleDisciplineHomebrew;

    function updateCasterTypeUIState() {
      const clModeSel = document.getElementById('setting-cl-mode');
      const casterTypeSel = document.getElementById('setting-caster-type');
      const casterTypeWrapper = document.getElementById('setting-caster-type-wrapper');
      renderCasterBoonUI();
      // Single Source of Truth: hide redundant single-discipline override dropdown;
      // multi-discipline DM Boons are managed in #setting-boon-disciplines-bar below.
      if (casterTypeWrapper) {
        casterTypeWrapper.classList.add('hidden');
      }
      if (clModeSel && clModeSel.parentElement) {
        clModeSel.parentElement.classList.add('sm:col-span-2');
      }
      if (!clModeSel || !casterTypeSel) return;
      const boons = getSettingsBoonDisciplines(character);
      const boonSelectVal = (character?.settings?.casterTypeExplicit === true && character?.settings?.casterType)
        ? character.settings.casterType
        : (boons[0] || resolvePreferredMagicDiscipline(character) || character?.settings?.casterType || 'spontaneous');
      if (boonSelectVal && casterTypeSel.querySelector(`option[value="${boonSelectVal}"]`)) {
        casterTypeSel.value = boonSelectVal;
      }
    }
    function applyClModeSetting(val) {
      if (!character || !val) return;
      if (!character.settings) character.settings = {};
      const normVal = (val === 'Character Level (DM Boon)') ? 'Character Level (Homebrew)' : String(val);
      character.settings.clMode = normVal;
      const sel = document.getElementById('setting-cl-mode');
      if (sel) sel.value = normVal;
      const isWarlock = normVal.includes('Warlock Boon');
      character.settings.warlockBoon = isWarlock;
      const typeSel = document.getElementById('setting-caster-type');

      if (isWarlock) {
        character.settings.casterType = 'warlock';
        character.settings.casterTypeExplicit = true;
        const boons = getSettingsBoonDisciplines(character);
        if (!boons.includes('warlock')) boons.push('warlock');
        character.settings.boonDisciplines = boons;
        if (typeSel) typeSel.value = 'warlock';
      } else if (normVal === 'Character Level (Homebrew)') {
        const chosenType = (typeSel && typeSel.value) ? typeSel.value : (character.settings.casterType || 'spontaneous');
        const normType = chosenType === 'warlock' ? 'spontaneous' : chosenType;
        character.settings.casterType = normType;
        character.settings.casterTypeExplicit = true;
        const boons = getSettingsBoonDisciplines(character).filter(d => d !== 'warlock');
        if (!boons.includes(normType)) boons.push(normType);
        character.settings.boonDisciplines = boons;
        if (typeSel) typeSel.value = normType;
      } else {
        // Class Level (Strict RAW) or Custom
        character.settings.boonDisciplines = [];
        character.settings.casterTypeExplicit = false;
        const autoDisc = resolvePreferredMagicDiscipline(character) || 'spontaneous';
        character.settings.casterType = autoDisc;
        if (typeSel) typeSel.value = autoDisc;
      }

      window._userManualMagicDiscipline = null;
      delete character._preferredMagicDiscipline;
      updateCasterTypeUIState();
      applyCasterLevelRule();
      autoSelectMagicDisciplineTab(character, true);
      saveStateToStorage(true);
      if (typeof updateQuickFeatCategoryWarlockState === 'function') {
        updateQuickFeatCategoryWarlockState();
      }
      renderSpellsCockpit();
      renderSpellSlots();
      renderKnownSpells();
      renderManeuvers();
      renderLevelProgression();
    }

    function onSettingClModeChange() {
      const sel = document.getElementById('setting-cl-mode');
      if (sel) applyClModeSetting(sel.value);
    }

    function applyCasterTypeSetting(val) {
      if (!character || !val) return;
      if (!character.settings) character.settings = {};
      const cType = String(val);
      character.settings.casterType = cType;
      character.settings.casterTypeExplicit = true;
      const sel = document.getElementById('setting-caster-type');
      if (sel) sel.value = cType;

      const boons = getSettingsBoonDisciplines(character);
      if (!boons.includes(cType)) {
        boons.push(cType);
      }
      character.settings.boonDisciplines = boons;

      const clSel = document.getElementById('setting-cl-mode');
      const curClMode = String(character.settings.clMode || (clSel ? clSel.value : '') || 'Class Level');
      if (cType === 'warlock') {
        character.settings.warlockBoon = true;
        if (!curClMode.includes('Warlock Boon') && boons.length === 1) {
          character.settings.clMode = 'Warlock Boon (Invocations & Eldritch Blast)';
          if (clSel) clSel.value = character.settings.clMode;
        }
      } else {
        if (curClMode.includes('Warlock Boon') || curClMode === 'Class Level') {
          character.settings.clMode = 'Character Level (Homebrew)';
          if (clSel) clSel.value = character.settings.clMode;
        }
        character.settings.warlockBoon = boons.includes('warlock');
      }

      window._userManualMagicDiscipline = null;
      delete character._preferredMagicDiscipline;
      updateCasterTypeUIState();
      applyCasterLevelRule();
      autoSelectMagicDisciplineTab(character, true);
      saveStateToStorage(true);
      if (typeof updateQuickFeatCategoryWarlockState === 'function') {
        updateQuickFeatCategoryWarlockState();
      }
      renderSpellsCockpit();
      renderSpellSlots();
      renderKnownSpells();
      renderManeuvers();
      renderLevelProgression();
    }

    function onSettingCasterTypeChange() {
      const sel = document.getElementById('setting-caster-type');
      if (sel) applyCasterTypeSetting(sel.value);
    }

    function applyIgnoreAsfSetting(val) {
      if (!character) return;
      if (!character.settings) character.settings = {};
      character.settings.ignoreAsf = Boolean(val);
      const chk = document.getElementById('setting-ignore-asf');
      if (chk) chk.checked = character.settings.ignoreAsf;
      saveStateToStorage(true);
      renderSpellSlots();
    }

    function onSettingIgnoreAsfChange() {
      const chk = document.getElementById('setting-ignore-asf');
      if (chk) applyIgnoreAsfSetting(chk.checked);
    }

    function applyBabSaveSystemSetting(val) {
      if (!character || !val) return;
      if (!character.settings) character.settings = {};
      character.settings.babSaveSystem = val;
      const sel = document.getElementById('setting-bab-save-system');
      if (sel) sel.value = val;
      recalculateCharacterClassSummary();
      saveStateToStorage(true);
      renderLevelProgression();
      renderAll();
    }

    function onSettingBabSaveSystemChange() {
      const sel = document.getElementById('setting-bab-save-system');
      if (sel) applyBabSaveSystemSetting(sel.value);
    }

    function sanitizeLevelProgressionActiveGaps() {
      if (!character || !Array.isArray(character.levelProgression)) return;
      const prog = character.levelProgression;
      let foundInactive = false;
      prog.forEach((p, idx) => {
        if (idx === 0) {
          p.active = true;
          return;
        }
        if (p.active === false) {
          foundInactive = true;
        } else if (foundInactive) {
          p.active = false;
        }
      });
    }

    function pruneOrphanedLevelAbilitiesAndFeats(char, removedRowItems = null) {
      if (!char || !Array.isArray(char.levelProgression) || char.levelProgression.length === 0) return false;
      const stripTag = (str) => String(str || '').replace(/^[🌟🎖️⚔️⚠️🔮💪🧬✨⚜️\s]+(\[.*?\])?\s*/, '').trim();
      const activeRows = char.levelProgression.filter(p => p && p.active !== false);

      let changed = false;
      const allDefs = (typeof getAvailableClassDefs === 'function')
        ? getAvailableClassDefs()
        : ((typeof RuleEngine !== 'undefined' && RuleEngine.DND35_CLASS_DEFS) ? RuleEngine.DND35_CLASS_DEFS : {});
      const classReplacesSneak = (clsName) => {
        const raw = String(clsName || '').trim();
        if (!raw) return false;
        if (raw.toLowerCase().includes('adventurer')) return true;
        const def = allDefs && (allDefs[raw] || Object.values(allDefs).find(d => d && String(d.name || '').toLowerCase() === raw.toLowerCase()));
        return Boolean(def && Array.isArray(def.replaces) && def.replaces.includes('cab-sneak-attack'));
      };

      // 1. Build active class counts (lowercased class name -> active level count)
      const activeClassCounts = {};
      activeRows.forEach(r => {
        const cn = String(r.className || '').trim().toLowerCase();
        if (cn) activeClassCounts[cn] = (activeClassCounts[cn] || 0) + 1;
        // Strip any mistakenly stamped Sneak Attack from variant rows that replace it (e.g. Rogue (Adventurer Variant))
        if (classReplacesSneak(r.className)) {
          ['specialAbilities', 'classFeatures'].forEach(arrKey => {
            if (Array.isArray(r[arrKey])) {
              const before = r[arrKey].length;
              r[arrKey] = r[arrKey].filter(item => {
                const n = stripTag(typeof item === 'string' ? item : (item?.name || '')).toLowerCase();
                return !/^sneak\s*attack\b/i.test(n);
              });
              if (r[arrKey].length !== before) changed = true;
            }
          });
        }
      });

      // 2. Collect all feat/ability names present on active levelProgression rows
      const activeRowEntryNames = new Set();
      activeRows.forEach(r => {
        [...(r.feats || []), ...(r.specialAbilities || []), ...(r.classFeatures || [])].forEach(item => {
          const n = stripTag(typeof item === 'string' ? item : (item?.name || '')).toLowerCase();
          if (n) {
            activeRowEntryNames.add(n);
            activeRowEntryNames.add(n.replace(/\s*\+\d+d\d+.*$/, '').trim());
          }
        });
      });

      // Also collect auto class features granted by active classes at or below their active level count
      if (allDefs && typeof allDefs === 'object') {
        Object.entries(allDefs).forEach(([cName, cDef]) => {
          const activeCnt = activeClassCounts[String(cName).toLowerCase()] || 0;
          if (activeCnt > 0 && cDef && cDef.features) {
            for (let lvl = 1; lvl <= activeCnt; lvl++) {
              const fList = cDef.features[lvl] || cDef.features[String(lvl)] || [];
              if (Array.isArray(fList)) {
                fList.forEach(f => {
                  const fn = stripTag(typeof f === 'string' ? f : (f?.name || '')).toLowerCase();
                  if (fn) {
                    activeRowEntryNames.add(fn);
                    activeRowEntryNames.add(fn.replace(/\s*\+\d+d\d+.*$/, '').trim());
                  }
                });
              }
            }
          }
        });
      }

      // 3. Collect explicit removed items from a deleted/deactivated/changed level row
      const explicitRemovedSet = new Set();
      if (removedRowItems) {
        [...(removedRowItems.feats || []), ...(removedRowItems.specialAbilities || []), ...(removedRowItems.classFeatures || [])].forEach(item => {
          const n = stripTag(typeof item === 'string' ? item : (item?.name || '')).toLowerCase();
          if (n && !activeRowEntryNames.has(n)) {
            explicitRemovedSet.add(n);
            explicitRemovedSet.add(n.replace(/\s*\+\d+d\d+.*$/, '').trim());
          }
        });
      }

      const sneakClasses = ['rogue', 'ninja', 'assassin', 'scout', 'arcane trickster', 'blackguard', 'nightsong enfiltrator', 'unseen seer', 'spellwarp sniper', 'daggerspell mage', 'daggerspell shaper', 'shadowbane stalker'];
      const hasActiveSneakClass = Object.keys(activeClassCounts).some(cn => {
        if (classReplacesSneak(cn)) return false;
        return sneakClasses.some(sc => cn.includes(sc));
      });

      const isOrphanedClassSource = (srcStr, benefitStr) => {
        const s = String(srcStr || '').trim();
        const b = String(benefitStr || '').trim();
        const srcMatch = s.match(/^([A-Za-z][A-Za-z\s'()-]+?)\s+Level\s+(\d+)$/i);
        if (srcMatch) {
          const cls = srcMatch[1].trim().toLowerCase();
          const reqLvl = parseInt(srcMatch[2], 10) || 1;
          if (cls !== 'character' && cls !== 'level' && !cls.includes('campaign') && !cls.includes('boon')) {
            if ((activeClassCounts[cls] || 0) < reqLvl) return true;
          }
        }
        const benMatch = b.match(/Class feature automatically gained at\s+(.+?)\s+Level\s+(\d+)/i);
        if (benMatch) {
          const cls = benMatch[1].trim().toLowerCase();
          const reqLvl = parseInt(benMatch[2], 10) || 1;
          if ((activeClassCounts[cls] || 0) < reqLvl) return true;
        }
        return false;
      };

      if (Array.isArray(char.specialAbilities)) {
        const beforeLen = char.specialAbilities.length;
        char.specialAbilities = char.specialAbilities.filter(a => {
          if (!a) return false;
          const rawName = typeof a === 'string' ? a : (a.name || '');
          const clean = stripTag(rawName).toLowerCase();
          const baseClean = clean.replace(/\s*\+\d+d\d+.*$/, '').trim();
          const src = typeof a === 'object' ? (a.source || '') : '';
          const cat = typeof a === 'object' ? (a.category || a.type || '') : '';
          const ben = typeof a === 'object' ? (a.benefit || a.desc || '') : '';

          if (explicitRemovedSet.has(clean) || (baseClean && explicitRemovedSet.has(baseClean))) return false;
          if (isOrphanedClassSource(src, ben) && !activeRowEntryNames.has(clean)) return false;
          if ((cat === 'Class Feature' || /^Class feature (?:automatically )?gained/i.test(ben)) && !activeRowEntryNames.has(clean) && !activeRowEntryNames.has(baseClean)) {
            return false;
          }
          if ((clean === 'sneak attack' || baseClean === 'sneak attack' || clean === 'trapfinding') && !hasActiveSneakClass && !activeRowEntryNames.has(clean) && !activeRowEntryNames.has(baseClean)) {
            const isBoonOrRacial = /boon|grant|racial|race/i.test(cat) || /boon|grant|racial|race/i.test(src);
            if (!isBoonOrRacial) return false;
          }
          return true;
        });
        if (char.specialAbilities.length !== beforeLen) changed = true;
      }

      if (Array.isArray(char.feats)) {
        const beforeLen = char.feats.length;
        char.feats = char.feats.filter(f => {
          if (!f) return false;
          const rawName = typeof f === 'string' ? f : (f.name || '');
          const clean = stripTag(rawName).toLowerCase();
          const baseClean = clean.replace(/\s*\+\d+d\d+.*$/, '').trim();
          const src = typeof f === 'object' ? (f.source || '') : '';
          const cat = typeof f === 'object' ? (f.category || f.type || '') : '';
          const ben = typeof f === 'object' ? (f.benefit || f.desc || '') : '';

          if (explicitRemovedSet.has(clean) || (baseClean && explicitRemovedSet.has(baseClean))) return false;
          if (isOrphanedClassSource(src, ben) && !activeRowEntryNames.has(clean)) return false;
          if ((clean === 'sneak attack' || baseClean === 'sneak attack') && !hasActiveSneakClass && !activeRowEntryNames.has(clean) && !activeRowEntryNames.has(baseClean)) {
            const isBoonOrRacial = /boon|grant|racial|race/i.test(cat) || /boon|grant|racial|race/i.test(src);
            if (!isBoonOrRacial) return false;
          }
          return true;
        });
        if (char.feats.length !== beforeLen) changed = true;
      }

      // Also clean up orphaned Sneak Attack from tacticalRiders & combatPins if character no longer has Sneak Attack
      if (!hasActiveSneakClass && !activeRowEntryNames.has('sneak attack')) {
        const stillHasSa = [...(char.specialAbilities || []), ...(char.feats || [])].some(x => {
          const n = stripTag(typeof x === 'string' ? x : (x?.name || '')).toLowerCase();
          return n.includes('sneak attack');
        });
        if (!stillHasSa) {
          if (Array.isArray(char.tacticalRiders)) {
            const prevModLen = char.tacticalRiders.length;
            char.tacticalRiders = char.tacticalRiders.filter(m => !m || !String(m.name || '').toLowerCase().includes('sneak attack'));
            if (char.tacticalRiders.length !== prevModLen) changed = true;
          }
          if (char.combatPins && typeof char.combatPins === 'object') {
            Object.keys(char.combatPins).forEach(drawerKey => {
              if (Array.isArray(char.combatPins[drawerKey])) {
                const prevPinLen = char.combatPins[drawerKey].length;
                char.combatPins[drawerKey] = char.combatPins[drawerKey].filter(p => !p || !String(p.name || '').toLowerCase().includes('sneak attack'));
                if (char.combatPins[drawerKey].length !== prevPinLen) changed = true;
              }
            });
          }
        }
      }

      if (changed && typeof saveStateToStorage === 'function') {
        saveStateToStorage(false);
      }
      return changed;
    }
    window.pruneOrphanedLevelAbilitiesAndFeats = pruneOrphanedLevelAbilitiesAndFeats;

    function recalculateCharacterClassSummary() {
      if (!character) return;
      sanitizeLevelProgressionActiveGaps();
      pruneOrphanedLevelAbilitiesAndFeats(character);
      const prog = character.levelProgression || [];

      // D&D 3.5e RAW: 1. Seviye her zaman sınıfının tam (maksimum) can zarını alır (PHB s. 22)
      if (prog.length > 0 && prog[0]) {
        const firstClass = prog[0].className;
        const allDefs = (typeof getAvailableClassDefs === 'function') ? getAvailableClassDefs() : {};
        const firstDef = allDefs[firstClass] || ((typeof DND35_CLASS_DEFS !== 'undefined') ? DND35_CLASS_DEFS[firstClass] : null);
        if (firstDef && firstDef.hd && Number(prog[0].hpGain) !== Number(firstDef.hd)) {
          const diff = Number(firstDef.hd) - (Number(prog[0].hpGain) || 0);
          prog[0].hpGain = firstDef.hd;
          prog[0].hd = `d${firstDef.hd}`;
          if (character.hp) {
            const sumHp = prog.filter(p => p.active !== false).reduce((acc, p) => acc + (Number(p.hpGain) || 0), 0);
            if (sumHp > 0) {
              character.hp.baseMax = sumHp;
              character.hp.max = sumHp + (Number(character.hp.conBonusHp) || 0);
              if (prog[0].active !== false && diff > 0) {
                character.hp.current = (Number(character.hp.current) || 0) + diff;
              }
            }
          }
          saveStateToStorage(false);
        }
      }

      const sys = character.settings?.babSaveSystem || 'standard';
      const isHuman = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getRaceTraits === 'function')
        ? RuleEngine.getRaceTraits(character).humanBonusSkillPoints
        : (character.race || '').toLowerCase().includes('human');
      const intMod = (typeof RuleEngine !== 'undefined' && RuleEngine.getAbilityMod)
        ? RuleEngine.getAbilityMod(character.abilities?.int || 10)
        : Math.floor(((character.abilities?.int || 10) - 10) / 2);

      const summary = (typeof RuleEngine !== 'undefined' && RuleEngine.calculateProgression)
        ? RuleEngine.calculateProgression(prog, { system: sys, isHuman, intMod })
        : null;

      if (summary) {
        character.level = summary.activeLevels || 1;
        const classParts = Object.entries(summary.classCounts || {}).map(([c, count]) => `${c} ${count}`);
        if (classParts.length > 0) {
          character.classes = classParts.join(' / ');
        }

        character.bab = summary.baseBab || 0;

        if (!character.baseSaves) character.baseSaves = {};
        character.baseSaves.fort = summary.baseSaves.fort || 0;
        character.baseSaves.ref = summary.baseSaves.ref || 0;
        character.baseSaves.will = summary.baseSaves.will || 0;

        // Ensure each row in levelProgression has accurate cumulative BAB & Saves per D&D 3.5e RAW
        prog.forEach((lvl, idx) => {
          const rowSlice = prog.slice(0, idx + 1).map(p => ({ ...p, active: true }));
          const rowSummary = RuleEngine.calculateProgression(rowSlice, { system: sys, isHuman, intMod });
          if (rowSummary) {
            lvl.bab = rowSummary.baseBab;
            lvl.fort = rowSummary.baseSaves.fort;
            lvl.ref = rowSummary.baseSaves.ref;
            lvl.will = rowSummary.baseSaves.will;
          }
        });

        let toughnessCount = 0;
        (character.feats || []).forEach(f => {
          const fn = String(typeof f === 'string' ? f : (f?.name || '')).replace(/^[🌟🎖️⚔️⚠️🔮💪🧬✨⚜️\s]+(\[.*?\])?\s*/, '').toLowerCase().trim();
          if (fn === 'toughness') toughnessCount++;
        });

        const conMod = (typeof RuleEngine !== 'undefined' && RuleEngine.getAbilityMod)
          ? RuleEngine.getAbilityMod(character.abilities?.con || 14)
          : Math.floor(((character.abilities?.con || 14) - 10) / 2);

        if (character.hp) {
          const oldMax = Number(character.hp.max) || 44;
          const oldCurrent = (character.hp.current !== undefined && character.hp.current !== null)
            ? Number(character.hp.current)
            : null;

          // 1. Permanently sanitize legacy base HP for initial 6 levels (must sum to at least 32)
          const prog = character.levelProgression || [];
          if (prog.length >= 6) {
            const sumFirst6 = prog.slice(0, 6).reduce((acc, p) => acc + (Number(p.hpGain) || 0), 0);
            if (sumFirst6 === 23) {
              if (prog[0]) prog[0].hpGain = 4;
              if (prog[1]) prog[1].hpGain = 4;
              if (prog[2]) prog[2].hpGain = 4;
              if (prog[3]) prog[3].hpGain = 4;
              if (prog[4]) prog[4].hpGain = 4;
              if (prog[5]) prog[5].hpGain = 12;
              if (summary) {
                summary.baseHp = prog.filter(p => p.active !== false).reduce((acc, p) => acc + (Number(p.hpGain) || 0), 0);
              }
            }
          }

          const baseProgHp = (summary && summary.baseHp) ? summary.baseHp : 32;
          character.hp.baseMax = baseProgHp + (toughnessCount * 3);
          character.hp.conBonusHp = character.level * conMod;
          const bonusFeatHp = Number(character.hp.bonusFeatHp) || 0;
          const flawHpPenalty = Number(character.hp.flawHpPenalty) || 0;
          const debuffHpPenalty = Number(character.hp.debuffHpPenalty) || 0;

          let calculatedMax = Math.max(1, character.hp.baseMax + character.hp.conBonusHp + bonusFeatHp - flawHpPenalty - debuffHpPenalty);
          character.hp.max = calculatedMax;

          // Strict User Rule: "o anki hp sabit kalsın" (Current HP must remain constant unless at full health!)
          if (oldCurrent === null || isNaN(oldCurrent) || oldCurrent === oldMax) {
            character.hp.current = character.hp.max;
          } else {
            // Keep current HP exactly what it was, clamped only to new max HP if exceeded
            character.hp.current = Math.min(oldCurrent, character.hp.max);
          }
        }

        const sorcLvls = summary.classCounts ? (summary.classCounts['Sorcerer'] || 0) : 0;
        if (sorcLvls > 0 && typeof calculateSorcererSlots === 'function') {
          if (!character.spellcasting) character.spellcasting = {};
          if (character.settings?.clMode === 'Character Level (Homebrew)') {
            character.spellcasting.cl = character.level;
          } else {
            character.spellcasting.cl = sorcLvls;
          }
          const chaVal = character.stats?.CHA?.value ?? character.abilities?.cha ?? 22;
          character.spellcasting.slots = calculateSorcererSlots(sorcLvls, chaVal, character.spellcasting.slots);
        }
      }
      if (typeof RuleEngine !== 'undefined' && RuleEngine.recalculateCharacter) {
        try {
          RuleEngine.recalculateCharacter(character, (typeof masterDb !== 'undefined' ? masterDb : []));
        } catch (e) { reportError('char_spells:recalculateCharacterClassSummary', e); }
      }
      if (typeof autoSyncCharacterClassSkills === 'function') {
        autoSyncCharacterClassSkills(character);
      }
    }

    // D&D 3.5e Localized Class Name Aliases
    const DND35_CLASS_ALIASES = {
      "fighter": "Fighter",
      "barbarian": "Barbarian",
      "rogue": "Rogue",
      "wizard": "Wizard",
      "sorcerer": "Sorcerer",
      "cleric": "Cleric",
      "paladin": "Paladin",
      "ranger": "Ranger",
      "monk": "Monk",
      "bard": "Bard",
      "druid": "Druid",
      "warblade": "Warblade",
      "crusader": "Crusader",
      "swordsage": "Swordsage",
      "duskblade": "Duskblade",
      "warlock": "Warlock",
      "abjurant champion": "Abjurant Champion",
      "eldritch knight": "Eldritch Knight",
      "bloodstorm blade": "Bloodstorm Blade",
      "arcane archer": "Arcane Archer",
      "assassin": "Assassin",
      "shadowdancer": "Shadowdancer",
      "dragon disciple": "Dragon Disciple",
      "mystic theurge": "Mystic Theurge",
      "dervish": "Dervish",
      "spellsword": "Spellsword",
      "jade phoenix mage": "Jade Phoenix Mage"
    };

    // Helper: Determine official class skills set for a character's combined classes (RAW Multiclass Rule)
    function getCharacterClassSkillsSet(char) {
      const classSkills = new Set();
      if (!char) return classSkills;

      const rawNames = new Set();
      if (Array.isArray(char.levelProgression)) {
        char.levelProgression.forEach(lp => {
          if (lp && lp.className) rawNames.add(String(lp.className).trim());
          else if (lp && lp.class) rawNames.add(String(lp.class).trim());
        });
      }

      const classStr = String(char.classes || char.class || '');
      classStr.split(/[\/\,\+\&\|]/).forEach(part => {
        const cleaned = part.replace(/\d+/g, '').trim();
        if (cleaned) rawNames.add(cleaned);
      });

      const classDefs = (typeof getAvailableClassDefs === 'function')
        ? getAvailableClassDefs()
        : ((typeof DND35_CLASS_DEFS !== 'undefined') ? DND35_CLASS_DEFS : DND35_BASE_CLASS_DEFS);

      rawNames.forEach(raw => {
        const lower = raw.toLowerCase();
        const canonical = DND35_CLASS_ALIASES[lower] || Object.keys(classDefs).find(k => k.toLowerCase() === lower) || raw;
        const def = classDefs[canonical] || (typeof RuleEngine !== 'undefined' && RuleEngine.getClassDef ? RuleEngine.getClassDef(canonical) : null);
        if (def && Array.isArray(def.classSkills)) {
          const kbAliases = {
            knowledge_architecture: 'k_arch',
            knowledge_dungeoneering: 'k_dungeon',
            knowledge_geography: 'k_geo',
            knowledge_nobility: 'k_nobility'
          };
          def.classSkills.forEach(sk => {
            classSkills.add(sk);
            if (kbAliases[sk]) classSkills.add(kbAliases[sk]);
            else if (typeof sk === 'string' && sk.startsWith('knowledge_')) classSkills.add('k_' + sk.slice(10));
          });
        }
      });

      // Add Cleric Domain granted class skills (Trickery, Travel, Knowledge, Animal, Plant, Weather)
      if (typeof getCharacterClericDomains === 'function') {
        const chosenDomains = getCharacterClericDomains(char);
        chosenDomains.forEach(domName => {
          const domDef = (window.SrdCompendium && typeof window.SrdCompendium.getDomain === 'function')
            ? window.SrdCompendium.getDomain(domName)
            : (typeof DND35_CLERIC_DOMAINS === 'object' ? DND35_CLERIC_DOMAINS[domName] : null);
          const skills = domDef?.grants?.grantedPower?.classSkills || domDef?.grantedPower?.classSkills || domDef?.classSkills || [];
          if (Array.isArray(skills)) {
            skills.forEach(sk => classSkills.add(sk));
          }
        });
      }

      return classSkills;
    }

    // Helper: Auto-sync official class skills
    function autoSyncCharacterClassSkills(char, forceAll = false) {
      if (!char) return;
      const classSkillsSet = getCharacterClassSkillsSet(char);
      if (classSkillsSet.size === 0) return;

      if (!Array.isArray(char.skills)) ensureAllSkills(char);

      char.skills.forEach(sk => {
        if (classSkillsSet.has(sk.key)) {
          sk.isClass = true;
        } else if (forceAll) {
          sk.isClass = false;
        }
      });
      char._classSkillsInitialized = true;
    }

    // D&D 3.5e Class Progression Reference Table & Dynamic Class System (Hydrated from database/srd_classes_races.json via SrdCompendium)
    const DND35_BASE_CLASS_DEFS = {};

    let DND35_CLASS_DEFS = { ...DND35_BASE_CLASS_DEFS };
    if (typeof RuleEngine !== 'undefined' && RuleEngine.DND35_CLASS_DEFS) {
      Object.assign(DND35_CLASS_DEFS, RuleEngine.DND35_CLASS_DEFS);
    }

    let _cachedAvailableClassDefs = null;
    let _cachedAvailableClassDefsKey = '';

    function getAvailableClassDefs(forceRefresh = false) {
      const srdLoaded = (typeof SrdCompendium !== 'undefined' && typeof SrdCompendium.getAllClasses === 'function')
        ? (SrdCompendium.getAllClasses()?.length || 0)
        : 0;
      const customLen = Array.isArray(character?.customClasses) ? character.customClasses.length : 0;
      const customEntriesLen = (character?.customEntries && typeof character.customEntries === 'object') ? Object.keys(character.customEntries).length : 0;
      const dbLen = Array.isArray(masterDb) ? masterDb.length : 0;
      const cacheKey = `${srdLoaded}_${window._srdCatalogVersion || 0}_${customLen}_${customEntriesLen}_${dbLen}_${window._customClassCacheVer || 0}`;
      if (!forceRefresh && _cachedAvailableClassDefs && _cachedAvailableClassDefsKey === cacheKey) {
        return _cachedAvailableClassDefs;
      }

      const normClass = (c, prev, fallbackName) => {
        if (typeof RuleEngine !== 'undefined' && typeof RuleEngine.normalizeV3ClassDef === 'function') {
          return RuleEngine.normalizeV3ClassDef(c, prev, fallbackName);
        }
        return Object.assign({}, prev || {}, c);
      };

      const all = {};
      Object.assign(all, DND35_BASE_CLASS_DEFS);
      if (typeof RuleEngine !== 'undefined' && RuleEngine.DND35_CLASS_DEFS) {
        // RuleEngine.getClassDef also caches each class under its lower-case name; those lookup aliases are not classes.
        const engineKeys = Object.keys(RuleEngine.DND35_CLASS_DEFS);
        const displayKeysLower = new Set(engineKeys.filter(k => k !== k.toLowerCase()).map(k => k.toLowerCase()));
        engineKeys.forEach(k => {
          if (k === k.toLowerCase() && displayKeysLower.has(k)) return;
          all[k] = Object.assign({}, RuleEngine.DND35_CLASS_DEFS[k], all[k]);
        });
      }

      // Hydrate Canonical V3 Base & Prestige Classes from SrdCompendium (database/srd_classes_races.json)
      if (typeof SrdCompendium !== 'undefined' && typeof SrdCompendium.getAllClasses === 'function') {
        const srdClasses = SrdCompendium.getAllClasses() || [];
        srdClasses.forEach(c => {
          if (!c || !c.name) return;
          // Skip NPC classes in main PC Level-Up Wizard unless already present
          if (/\(npc\)/i.test(c.name) && !all[c.name]) return;
          all[c.name] = normClass(c, all[c.name] || {}, c.name);
        });
      }

      // Offline-only fallback for UA Variant Base Classes when SrdCompendium is not loaded (srdLoaded === 0)
      if (srdLoaded === 0 && all['Rogue'] && !all['Rogue (Adventurer Variant)']) {
        const baseRogue = all['Rogue'];
        const advFeatures = {};
        const bFeatLvls = [1, 3, 5, 7, 9, 11, 13, 15, 17, 19];
        for (let lvl = 1; lvl <= 20; lvl++) {
          const rawList = Array.isArray(baseRogue.features?.[lvl]) ? baseRogue.features[lvl] : [];
          const filtered = rawList
            .filter(f => !/sneak\s*attack/i.test(typeof f === 'string' ? f : (f?.name || '')))
            .map(f => typeof f === 'string' ? { name: f, category: 'Special Ability', type: 'Ex', summary: f } : Object.assign({}, f));
          if (bFeatLvls.includes(lvl)) {
            filtered.unshift({
              name: 'Fighter Bonus Feat',
              category: 'Bonus Feat',
              type: 'Ex',
              summary: 'Select a Fighter Bonus Feat (in place of Sneak Attack, Unearthed Arcana p.58)'
            });
          }
          if (filtered.length > 0) advFeatures[lvl] = filtered;
        }
        all['Rogue (Adventurer Variant)'] = Object.assign({}, baseRogue, {
          id: 'cls-rogue-adventurer-variant',
          name: 'Rogue (Adventurer Variant)',
          features: advFeatures,
          bonusFeatLevels: bFeatLvls,
          replaces: ['cab-sneak-attack'],
          variantOf: 'Rogue',
          role: 'Variant Base Class • Martial Feat Rogue (Trades Sneak Attack for Fighter Bonus Feats)',
          source: 'Unearthed Arcana p.58',
          description: 'Martial / Adventurer Rogue variant (Unearthed Arcana p. 58). Gives up Sneak Attack progression (+1d6 at 1st, 3rd, 5th..19th level) to gain a Fighter Bonus Feat at each of those levels (1st, 3rd, 5th, 7th, 9th, 11th, 13th, 15th, 17th, and 19th), while retaining d6 HD, 8+INT skill points, Trapfinding, Evasion, Uncanny Dodge, and Rogue Special Abilities.',
          type: 'Base Class',
          isPrestige: false
        });
      }

      if (srdLoaded === 0 && all['Fighter'] && !all['Fighter (Thug Variant)']) {
        const baseFighter = all['Fighter'];
        const thugFeatures = {};
        for (let lvl = 2; lvl <= 20; lvl += 2) {
          thugFeatures[lvl] = [{ name: 'Fighter Bonus Feat', category: 'Bonus Feat', type: 'Ex', summary: 'Bonus combat feat from Fighter bonus feat list' }];
        }
        all['Fighter (Thug Variant)'] = Object.assign({}, baseFighter, {
          id: 'cls_fighter_thug_ua',
          name: 'Fighter (Thug Variant)',
          skills: 4,
          classSkills: Array.from(new Set([...(baseFighter.classSkills || []), 'bluff', 'gather_information', 'knowledge_local', 'sleight_of_hand'])),
          features: thugFeatures,
          bonusFeatLevels: [2, 4, 6, 8, 10, 12, 14, 16, 18, 20],
          role: 'Variant Base Class • Urban Brawler (4+INT Skills, Urban Class Skills)',
          source: 'Unearthed Arcana p.51',
          description: 'Thug Fighter variant (Unearthed Arcana p. 51). Gains 4+INT skill points per level and adds Bluff, Gather Information, Knowledge (local), and Sleight of Hand as class skills, trading away heavy armor/shield proficiency and the 1st-level Fighter bonus feat.',
          type: 'Base Class',
          isPrestige: false
        });
      }

      if (srdLoaded === 0 && all['Cleric'] && !all['Cleric (Cloistered Cleric)']) {
        const baseCleric = all['Cleric'];
        const cloisteredFeatures = JSON.parse(JSON.stringify(baseCleric.features || {}));
        if (!Array.isArray(cloisteredFeatures[1])) cloisteredFeatures[1] = [];
        cloisteredFeatures[1].push(
          { name: 'Lore (Ex)', category: 'Special Ability', type: 'Ex', summary: 'Functions like Bardic Knowledge (Cleric level + INT modifier)' },
          { name: 'Bonus Domain: Knowledge', category: 'Special Ability', type: 'Ex', summary: 'Gains the Knowledge domain as a bonus third Cleric domain' }
        );
        all['Cleric (Cloistered Cleric)'] = Object.assign({}, baseCleric, {
          id: 'cls_cleric_cloistered_ua',
          name: 'Cleric (Cloistered Cleric)',
          hd: 6,
          bab: 0.5,
          skills: 6,
          features: cloisteredFeatures,
          role: 'Variant Base Class • Divine Scholar (d6 HD, 6+INT Skills, Lore & Bonus Knowledge Domain)',
          source: 'Unearthed Arcana p.50',
          description: 'Cloistered Cleric variant (Unearthed Arcana p. 50). Uses d6 Hit Die and Poor BAB (1/2), but gains 6+INT skill points per level, all Knowledge skills as class skills, the Lore ability (as Bardic Knowledge), and the Knowledge domain as a bonus third domain.',
          type: 'Base Class',
          isPrestige: false
        });
      }

      // Auto-purge any bogus placeholder classes ("Non-Existent Class", "Unknown", "Null") from character.customClasses & masterDb
      const isBogusClassName = (n) => !n || /^(null|none|unknown|non-existent|nonexistent|invalid|n\/a)/i.test(String(n).trim());
      if (Array.isArray(character?.customClasses)) {
        character.customClasses = character.customClasses.filter(c => c && !isBogusClassName(c.name));
        character.customClasses.forEach(c => {
          if (c && c.name) {
            const baseExisting = all[c.name] || {};
            const mergedFeatures = Object.assign({}, baseExisting.features || {});
            if (c.features && typeof c.features === 'object') {
              Object.entries(c.features).forEach(([k, v]) => {
                if (Array.isArray(v) && v.length > 0) mergedFeatures[k] = v;
              });
            }
            all[c.name] = {
              hd: Number(c.hd) || baseExisting.hd || 8,
              bab: Number(c.bab) || baseExisting.bab || 0.75,
              fort: c.fort || baseExisting.fort || 'poor',
              ref: c.ref || baseExisting.ref || 'poor',
              will: c.will || baseExisting.will || 'poor',
              skills: Number(c.skills) || baseExisting.skills || 2,
              maxLevel: Number(c.maxLevel) || baseExisting.maxLevel || (c.type === 'Prestige Class' ? 10 : 20),
              classSkills: Array.isArray(c.classSkills) && c.classSkills.length > 0 ? c.classSkills : (baseExisting.classSkills || []),
              features: mergedFeatures,
              bonusFeatLevels: (Array.isArray(c.bonusFeatLevels) && c.bonusFeatLevels.length > 0) ? c.bonusFeatLevels : (baseExisting.bonusFeatLevels || []),
              bonusFeatContract: c.bonusFeatContract || baseExisting.bonusFeatContract || null,
              prerequisites: (Array.isArray(c.prerequisites) && c.prerequisites.length > 0) ? c.prerequisites : (baseExisting.prerequisites || []),
              description: c.description || c.desc || baseExisting.description || '',
              role: c.role || baseExisting.role || '',
              source: c.source || baseExisting.source || 'Custom / Variant',
              type: c.type || baseExisting.type || 'Custom Class',
              isCustom: !baseExisting.id
            };
          }
        });
      }

      if (Array.isArray(masterDb)) {
        for (let i = masterDb.length - 1; i >= 0; i--) {
          const m = masterDb[i];
          if (m && (m.blueprint === 'class' || m.type === 'Class' || m.category === 'Class' || m.type === 'Prestige Class') && isBogusClassName(m.name)) {
            masterDb.splice(i, 1);
          }
        }
        masterDb.filter(m => m && (m.blueprint === 'class' || m.type === 'Class' || m.category === 'Class' || m.type === 'Prestige Class') && !isBogusClassName(m.name)).forEach(c => {
          if (c && c.name) {
            const isSnap = Boolean(c._snapshot) && c.type === 'Class';
            if (isSnap && all[c.name]) return;
            const existing = all[c.name] || null;
            if (!existing || c._crafterOverride || c.blueprint === 'class') {
              all[c.name] = Object.assign(normClass(c, existing || {}, c.name), {
                isCustom: !isSnap,
              });
            }
          }
        });
      }

      // Overlay character-scoped Rule Crafter V3 Class overrides (`character.customEntries`)
      if (character && character.customEntries && typeof character.customEntries === 'object' && !Array.isArray(character.customEntries)) {
        Object.values(character.customEntries).forEach(ce => {
          if (!ce || isBogusClassName(ce.name)) return;
          if (ce.blueprint === 'class' || ce.type === 'Class' || ce.type === 'Prestige Class' || String(ce.id || '').startsWith('cls-')) {
            const matchKey = all[ce.name]
              ? ce.name
              : (Object.keys(all).find(k => all[k] && ce.id && all[k].id === ce.id) || ce.name);
            const normalized = normClass(ce, all[matchKey] || {}, ce.name);
            normalized.isCustom = true;
            all[ce.name] = normalized;
          }
        });
      }

      Object.keys(all).forEach(k => {
        if (all[k] && typeof all[k] === 'object') {
          all[k]._v2Hydrated = true;
        }
      });

      Object.assign(DND35_CLASS_DEFS, all);
      if (typeof RuleEngine !== 'undefined' && RuleEngine.DND35_CLASS_DEFS) {
        Object.assign(RuleEngine.DND35_CLASS_DEFS, all);
      }

      _cachedAvailableClassDefs = all;
      _cachedAvailableClassDefsKey = cacheKey;

      return all;
    }

    function syncCustomClassesToRuleEngine() {
      window._customClassCacheVer = (window._customClassCacheVer || 0) + 1;
      const all = getAvailableClassDefs(true);
      Object.assign(DND35_CLASS_DEFS, all);
      if (typeof RuleEngine !== 'undefined' && RuleEngine.DND35_CLASS_DEFS) {
        Object.assign(RuleEngine.DND35_CLASS_DEFS, all);
      }
    }

    function populateLevelUpClassSelect(selectedClass = null) {
      const select = document.getElementById('lvlup-class-select');
      if (!select) return;

      if (typeof ensureClassSplatChunks === 'function') ensureClassSplatChunks();
      const allDefs = getAvailableClassDefs();
      const defaultClass = (character.classes?.split(' ')[0]) || (character.levelProgression?.[0]?.className) || 'Fighter';
      let currentVal = selectedClass || select.value || defaultClass;

      const isClassAtCap = (name) => {
        if (!name || typeof getPickerClassLevelCap !== 'function') return false;
        const matchKey = allDefs[name]
          ? name
          : Object.keys(allDefs).find(k => k.toLowerCase() === String(name).toLowerCase());
        return Boolean(matchKey && getPickerClassLevelCap(matchKey, allDefs[matchKey]).atCap);
      };

      if (isClassAtCap(currentVal)) {
        const progRows = Array.isArray(character?.levelProgression) ? character.levelProgression : [];
        let fallbackClass = '';
        for (let i = progRows.length - 1; i >= 0; i--) {
          const rowCls = progRows[i]?.className;
          if (rowCls && !isClassAtCap(rowCls)) {
            fallbackClass = rowCls;
            break;
          }
        }
        if (!fallbackClass) {
          fallbackClass = (!isClassAtCap('Fighter') && allDefs['Fighter'])
            ? 'Fighter'
            : (Object.keys(allDefs).sort((a, b) => a.localeCompare(b)).find(k => allDefs[k]?.type !== 'Prestige Class' && !isClassAtCap(k))
              || Object.keys(allDefs).sort((a, b) => a.localeCompare(b)).find(k => !isClassAtCap(k))
              || '');
        }
        currentVal = fallbackClass;
      }

      select.innerHTML = '';

      const baseGroup = document.createElement('optgroup');
      baseGroup.label = "Base Classes";

      const prestigeGroup = document.createElement('optgroup');
      prestigeGroup.label = "Prestige Classes";

      const customGroup = document.createElement('optgroup');
      customGroup.label = "Custom & Splatbook Classes (Master DB)";

      Object.keys(allDefs).sort((a, b) => a.localeCompare(b)).forEach(cName => {
        const def = allDefs[cName];
        if (typeof isClassHiddenByEdition === 'function' && isClassHiddenByEdition(cName, def) && cName.toLowerCase() !== String(currentVal).toLowerCase()) return;
        const opt = document.createElement('option');
        opt.value = cName;

        const hdText = `d${def.hd} HD`;
        const babText = def.bab === 1.0 ? 'Full BAB (+1)' : (def.bab === 0.75 ? '3/4 BAB' : '1/2 BAB');
        const goodSaves = [];
        if (def.fort === 'good') goodSaves.push('Fort');
        if (def.ref === 'good') goodSaves.push('Ref');
        if (def.will === 'good') goodSaves.push('Will');
        const saveText = goodSaves.length === 3 ? 'All Good Saves' : (goodSaves.length > 0 ? `Good: ${goodSaves.join('/')}` : 'Poor Saves');
        const skillText = `${def.skills || 2}+INT Skills`;

        opt.textContent = `${cName} (${hdText} • ${babText} • ${saveText} • ${skillText})`;

        const atCap = typeof getPickerClassLevelCap === 'function' && getPickerClassLevelCap(cName, def).atCap;
        if (atCap) {
          opt.disabled = true;
        } else if (currentVal && cName.toLowerCase() === currentVal.toLowerCase()) {
          opt.selected = true;
        }

        if (def.isCustom) {
          customGroup.appendChild(opt);
        } else if (def.type === 'Prestige Class') {
          prestigeGroup.appendChild(opt);
        } else {
          baseGroup.appendChild(opt);
        }
      });

      select.appendChild(baseGroup);
      if (prestigeGroup.children.length > 0) {
        select.appendChild(prestigeGroup);
      }
      if (customGroup.children.length > 0) {
        select.appendChild(customGroup);
      }
    }

    let _customClassClonedSkills = [];
    let _editingClassMasterDbIndex = -1;
    let _editingClassOriginalName = '';

    function ensureCustomClassStudioDom() {
      const modal = document.getElementById('create-custom-class-modal');
      if (!modal) return;
      modal.style.zIndex = '10090';
      if (modal.dataset.studioUpgraded === 'true') return;
      modal.dataset.studioUpgraded = 'true';

      const card = modal.querySelector('.bg-dndCard');
      if (card) {
        card.style.maxWidth = '680px';
      }

      const nameInput = document.getElementById('custom-class-name');
      const nameBlock = nameInput ? nameInput.parentElement : null;
      if (nameBlock) {
        const templateBar = document.createElement('div');
        templateBar.className = 'bg-slate-950/90 border border-indigo-500/40 rounded-xl p-2.5 space-y-2 mb-2';
        templateBar.innerHTML = `
          <div class="flex items-center justify-between gap-2 flex-wrap">
            <label class="text-[10px] font-bold text-indigo-300 uppercase tracking-wider flex items-center gap-1">
              <span>📋</span>
              <span>Clone / Load from Existing Class Template</span>
            </label>
            <button type="button" data-action="spells:custom-class-rogue-preset" class="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-950/90 hover:bg-amber-900 text-amber-300 border border-amber-500/50 transition cursor-pointer" title="Load Rogue template with Fighter Bonus Feats at levels 1, 3, 5..19 in place of Sneak Attack">
              ⚡ Preset: Rogue (Adventurer / Feat Variant)
            </button>
          </div>
          <div class="flex items-center gap-2">
            <select id="custom-class-template-select" data-change-action="spells:custom-class-template-change" class="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-emerald-300 font-bold">
              <option value="">-- Start from Blank Custom Class --</option>
            </select>
            <button type="button" data-action="spells:custom-class-load-template" class="hover:bg-indigo-600 text-white font-bold text-[11px] px-3 py-1.5 rounded-lg border border-indigo-400/40 transition cursor-pointer">
              Load Template
            </button>
          </div>
          <div class="grid grid-cols-2 gap-2 pt-1">
            <div>
              <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">Class Category</label>
              <select id="custom-class-type" data-change-action="spells:custom-class-type-change" class="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1 text-xs text-purple-300 font-bold">
                <option value="Base Class" selected>🛡️ Base / Variant Class</option>
                <option value="Prestige Class">👑 Prestige Class</option>
              </select>
            </div>
            <div>
              <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">Max Class Level</label>
              <select id="custom-class-max-level" data-change-action="spells:custom-class-max-level-change" class="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1 text-xs text-amber-300 font-bold">
                <option value="20" selected>20 Levels (Standard Base)</option>
                <option value="10">10 Levels (Prestige)</option>
                <option value="5">5 Levels (Short Prestige)</option>
              </select>
            </div>
          </div>
        `;
        nameBlock.parentElement.insertBefore(templateBar, nameBlock);
      }

      const notesInput = document.getElementById('custom-class-notes');
      const notesBlock = notesInput ? notesInput.parentElement : null;
      if (notesBlock) {
        const levelEditorBox = document.createElement('div');
        levelEditorBox.className = 'space-y-1.5 pt-1';
        levelEditorBox.innerHTML = `
          <div class="flex items-center justify-between">
            <label class="block text-[10px] font-bold text-emerald-300 uppercase tracking-wider">
              📊 Level-by-Level Class Features &amp; Bonus Feat Slots
            </label>
            <span class="text-[10px] text-slate-400">Check <b class="text-amber-300">⚔️ Bonus Feat</b> on levels that grant a selectable bonus feat</span>
          </div>
          <div class="border border-slate-800 rounded-xl overflow-hidden bg-slate-950/90" style="max-height: 230px; overflow-y: auto;">
            <table class="w-full text-left border-collapse text-[11px]">
              <thead>
                <tr class="bg-slate-900 text-[10px] text-slate-400 uppercase border-b border-slate-800 sticky top-0 z-10">
                  <th class="py-1.5 px-2 text-center" style="width: 48px;">Lvl</th>
                  <th class="py-1.5 px-2 text-center" style="width: 110px;">⚔️ Bonus Feat</th>
                  <th class="py-1.5 px-2">Class Features Gained (comma-separated)</th>
                </tr>
              </thead>
              <tbody id="custom-class-level-editor-tbody" class="divide-y divide-slate-800/60"></tbody>
            </table>
          </div>
        `;
        notesBlock.style.display = 'none';
        notesBlock.parentElement.insertBefore(levelEditorBox, notesBlock);
      }
    }

    function populateCustomClassTemplateDropdown(selectedTemplate = '') {
      const sel = document.getElementById('custom-class-template-select');
      if (!sel) return;
      const allDefs = getAvailableClassDefs();
      sel.innerHTML = '<option value="">-- Start from Blank Custom Class --</option>';
      Object.keys(allDefs).sort((a, b) => a.localeCompare(b)).forEach(cName => {
        const opt = document.createElement('option');
        opt.value = cName;
        opt.textContent = `${cName} (d${allDefs[cName].hd} • ${allDefs[cName].source || '3.5e'})`;
        if (selectedTemplate && cName.toLowerCase() === selectedTemplate.toLowerCase()) {
          opt.selected = true;
        }
        sel.appendChild(opt);
      });
    }

    function renderCustomClassLevelEditorRows(featuresMap = {}, bonusFeatLevels = []) {
      const tbody = document.getElementById('custom-class-level-editor-tbody');
      if (!tbody) return;
      const maxLvl = parseInt(document.getElementById('custom-class-max-level')?.value) || 20;
      const bSet = new Set((bonusFeatLevels || []).map(Number));

      let html = '';
      for (let lvl = 1; lvl <= maxLvl; lvl++) {
        const rawFeats = Array.isArray(featuresMap?.[lvl]) ? featuresMap[lvl] : [];
        const featNames = rawFeats
          .map(f => typeof f === 'string' ? f : (f?.name || ''))
          .filter(Boolean)
          .join(', ');
        const safeVal = featNames.replace(/"/g, '&quot;');
        const isChecked = bSet.has(lvl) ? 'checked' : '';
        html += `
          <tr class="hover:bg-slate-900/60">
            <td class="py-1 px-2 text-center font-mono font-bold text-amber-300">${lvl}</td>
            <td class="py-1 px-2 text-center">
              <label class="inline-flex items-center gap-1 cursor-pointer text-[10px] text-slate-300">
                <input type="checkbox" id="custom-class-bfeat-lvl-${lvl}" ${isChecked} class="rounded text-amber-500">
                <span>Bonus Feat</span>
              </label>
            </td>
            <td class="py-1 px-2">
              <input type="text" id="custom-class-feat-lvl-${lvl}" value="${safeVal}" placeholder="e.g. Trapfinding, Evasion, Uncanny Dodge..." class="w-full bg-slate-900/90 border border-slate-800 focus:border-emerald-500 rounded px-2 py-1 text-[11px] text-slate-200">
            </td>
          </tr>
        `;
      }
      tbody.innerHTML = html;
    }

    function onCustomClassMaxLevelChange() {
      const typeSel = document.getElementById('custom-class-type');
      const maxSel = document.getElementById('custom-class-max-level');
      if (typeSel && maxSel) {
        maxSel.value = typeSel.value === 'Prestige Class' ? '10' : '20';
      }
      renderCustomClassLevelEditorRows();
    }

    function loadClassTemplateIntoCustomModal(templateName, isEditingExisting = false) {
      ensureCustomClassStudioDom();
      const tName = (templateName || '').trim();
      if (!tName) {
        _customClassClonedSkills = [];
        renderCustomClassLevelEditorRows({}, []);
        return;
      }
      const allDefs = getAvailableClassDefs();
      const def = allDefs[tName];
      if (!def) return;

      _customClassClonedSkills = Array.isArray(def.classSkills) ? [...def.classSkills] : [];
      const nameInput = document.getElementById('custom-class-name');
      if (nameInput) {
        nameInput.value = isEditingExisting ? tName : (def.isCustom ? tName : `${tName} (Variant)`);
      }
      const typeSel = document.getElementById('custom-class-type');
      if (typeSel) {
        typeSel.value = def.type === 'Prestige Class' ? 'Prestige Class' : 'Base Class';
      }
      const maxSel = document.getElementById('custom-class-max-level');
      if (maxSel) {
        const mLvl = Number(def.maxLevel) || (def.type === 'Prestige Class' ? 10 : 20);
        maxSel.value = [5, 10, 20].includes(mLvl) ? String(mLvl) : '20';
      }
      const hdInput = document.getElementById('custom-class-hd');
      if (hdInput) hdInput.value = String(def.hd || 8);
      const babInput = document.getElementById('custom-class-bab');
      if (babInput) {
        const bNum = Number(def.bab);
        babInput.value = bNum >= 1 ? '1.0' : (bNum >= 0.7 ? '0.75' : (bNum > 0 ? '0.5' : '0.75'));
      }
      const fortInput = document.getElementById('custom-class-good-fort');
      if (fortInput) fortInput.checked = (def.fort === 'good');
      const refInput = document.getElementById('custom-class-good-ref');
      if (refInput) refInput.checked = (def.ref === 'good');
      const willInput = document.getElementById('custom-class-good-will');
      if (willInput) willInput.checked = (def.will === 'good');
      const skillsInput = document.getElementById('custom-class-skills');
      if (skillsInput) skillsInput.value = String(def.skills || 2);
      const sourceInput = document.getElementById('custom-class-source');
      if (sourceInput) sourceInput.value = isEditingExisting ? (def.source || 'Custom / Variant') : `Variant of ${tName} (${def.source || '3.5e'})`;

      renderCustomClassLevelEditorRows(def.features || {}, def.bonusFeatLevels || []);
    }

    function applyAdventurerRoguePreset() {
      ensureCustomClassStudioDom();
      populateCustomClassTemplateDropdown('Rogue (Adventurer Variant)');
      loadClassTemplateIntoCustomModal('Rogue (Adventurer Variant)', true);
      const nameInput = document.getElementById('custom-class-name');
      if (nameInput) nameInput.value = 'Rogue (Adventurer Variant)';
    }

    function openCreateCustomClassModal(templateClassName = null, isEditingExisting = false, rawEntryObj = null, editMasterDbIdx = -1) {
      const modal = document.getElementById('create-custom-class-modal');
      if (!modal) return;
      ensureCustomClassStudioDom();
      _editingClassMasterDbIndex = (typeof editMasterDbIdx === 'number' && editMasterDbIdx >= 0) ? editMasterDbIdx : -1;
      _editingClassOriginalName = (isEditingExisting && (rawEntryObj?.name || templateClassName)) ? String(rawEntryObj?.name || templateClassName).trim() : '';

      populateCustomClassTemplateDropdown(templateClassName || rawEntryObj?.name || '');

      if (templateClassName && getAvailableClassDefs()[templateClassName]) {
        loadClassTemplateIntoCustomModal(templateClassName, isEditingExisting);
      } else if (rawEntryObj && typeof rawEntryObj === 'object') {
        _customClassClonedSkills = Array.isArray(rawEntryObj.classSkills) ? [...rawEntryObj.classSkills] : [];
        const nameInput = document.getElementById('custom-class-name');
        if (nameInput) nameInput.value = rawEntryObj.name || '';
        const typeSel = document.getElementById('custom-class-type');
        const cType = rawEntryObj.classType || (String(rawEntryObj.type || '').toLowerCase().includes('prestige') ? 'Prestige Class' : 'Base Class');
        if (typeSel) typeSel.value = cType;
        const maxSel = document.getElementById('custom-class-max-level');
        const mLvl = Number(rawEntryObj.maxLevel) || (cType === 'Prestige Class' ? 10 : 20);
        if (maxSel) maxSel.value = [5, 10, 20].includes(mLvl) ? String(mLvl) : '20';
        const hdNum = Number(String(rawEntryObj.hd || rawEntryObj.hitDie || 8).replace(/\D/g, '')) || 8;
        const hdInput = document.getElementById('custom-class-hd');
        if (hdInput) hdInput.value = String(hdNum);
        const babVal = Number(rawEntryObj.bab) || (String(rawEntryObj.bab || '').toLowerCase() === 'good' || String(rawEntryObj.bab || '').toLowerCase() === 'full' ? 1.0 : (String(rawEntryObj.bab || '').toLowerCase() === 'poor' ? 0.5 : 0.75));
        const babInput = document.getElementById('custom-class-bab');
        if (babInput) babInput.value = babVal >= 1 ? '1.0' : (babVal >= 0.7 ? '0.75' : '0.5');
        const fortInput = document.getElementById('custom-class-good-fort');
        if (fortInput) fortInput.checked = String(rawEntryObj.fort || '').toLowerCase() === 'good';
        const refInput = document.getElementById('custom-class-good-ref');
        if (refInput) refInput.checked = String(rawEntryObj.ref || '').toLowerCase() === 'good';
        const willInput = document.getElementById('custom-class-good-will');
        if (willInput) willInput.checked = String(rawEntryObj.will || '').toLowerCase() === 'good';
        const skillsInput = document.getElementById('custom-class-skills');
        if (skillsInput) skillsInput.value = String(rawEntryObj.skills || rawEntryObj.skillPoints || 2);
        const sourceInput = document.getElementById('custom-class-source');
        if (sourceInput) sourceInput.value = rawEntryObj.source || 'Custom / Variant';
        renderCustomClassLevelEditorRows(rawEntryObj.features || {}, rawEntryObj.bonusFeatLevels || []);
      } else {
        _customClassClonedSkills = [];
        const nameInput = document.getElementById('custom-class-name');
        if (nameInput) nameInput.value = '';
        const typeSel = document.getElementById('custom-class-type');
        if (typeSel) typeSel.value = 'Base Class';
        const maxSel = document.getElementById('custom-class-max-level');
        if (maxSel) maxSel.value = '20';
        const hdInput = document.getElementById('custom-class-hd');
        if (hdInput) hdInput.value = '8';
        const babInput = document.getElementById('custom-class-bab');
        if (babInput) babInput.value = '0.75';
        const fortInput = document.getElementById('custom-class-good-fort');
        if (fortInput) fortInput.checked = false;
        const refInput = document.getElementById('custom-class-good-ref');
        if (refInput) refInput.checked = false;
        const willInput = document.getElementById('custom-class-good-will');
        if (willInput) willInput.checked = false;
        const skillsInput = document.getElementById('custom-class-skills');
        if (skillsInput) skillsInput.value = '2';
        const sourceInput = document.getElementById('custom-class-source');
        if (sourceInput) sourceInput.value = 'Custom / Variant';
        const notesInput = document.getElementById('custom-class-notes');
        if (notesInput) notesInput.value = '';
        renderCustomClassLevelEditorRows({}, []);
      }
      modal.classList.remove('hidden');
    }

    function closeCreateCustomClassModal() {
      const modal = document.getElementById('create-custom-class-modal');
      if (modal) modal.classList.add('hidden');
      _editingClassMasterDbIndex = -1;
      _editingClassOriginalName = '';
    }

    function deleteCustomClass(className) {
      const clean = String(className || '').trim().toLowerCase();
      if (!clean) return;
      if (Array.isArray(character?.customClasses)) {
        character.customClasses = character.customClasses.filter(c => (c?.name || '').toLowerCase() !== clean);
      }
      if (Array.isArray(masterDb)) {
        for (let i = masterDb.length - 1; i >= 0; i--) {
          const m = masterDb[i];
          if (m && (m.name || '').toLowerCase() === clean && (m.type === 'Class' || m.category === 'Class' || m.type === 'Prestige Class' || m.type === 'Base Class')) {
            masterDb.splice(i, 1);
          }
        }
      }
      if (typeof DND35_CLASS_DEFS !== 'undefined') delete DND35_CLASS_DEFS[className];
      if (typeof RuleEngine !== 'undefined' && RuleEngine.DND35_CLASS_DEFS) delete RuleEngine.DND35_CLASS_DEFS[className];
      syncCustomClassesToRuleEngine();
      saveStateToStorage(true);
      populateLevelUpClassSelect();
      if (typeof filterLevelUpClassSearch === 'function') filterLevelUpClassSearch();
      if (typeof filterChangeClassSearch === 'function') filterChangeClassSearch();
      if (window.RuleMaster && typeof window.RuleMaster.renderTable === 'function') {
        window.RuleMaster.renderTable();
      }
      if (typeof showToast === 'function') {
        showToast(`🗑️ Deleted custom class "${className}".`, 'info');
      }
    }

    function saveNewCustomClass() {
      const nameInput = document.getElementById('custom-class-name');
      const rawName = (nameInput?.value || '').trim();
      if (!rawName) {
        showToast('Please enter a valid class name.', 'error', { wrap: true });
        nameInput?.focus();
        return;
      }
      const name = (typeof RuleMaster !== 'undefined' && typeof RuleMaster.standardizeName === 'function')
        ? RuleMaster.standardizeName(rawName, 'Class')
        : rawName;
      if (nameInput) nameInput.value = name;

      const classType = document.getElementById('custom-class-type')?.value || 'Base Class';
      const maxLevel = parseInt(document.getElementById('custom-class-max-level')?.value) || (classType === 'Prestige Class' ? 10 : 20);
      const hd = parseInt(document.getElementById('custom-class-hd')?.value) || 8;
      const bab = parseFloat(document.getElementById('custom-class-bab')?.value) || 0.75;
      const fort = document.getElementById('custom-class-good-fort')?.checked ? 'good' : 'poor';
      const ref = document.getElementById('custom-class-good-ref')?.checked ? 'good' : 'poor';
      const will = document.getElementById('custom-class-good-will')?.checked ? 'good' : 'poor';
      const skills = parseInt(document.getElementById('custom-class-skills')?.value) || 2;
      const source = (document.getElementById('custom-class-source')?.value || '').trim() || 'Custom / Variant';
      const notes = (document.getElementById('custom-class-notes')?.value || '').trim();

      const features = {};
      const bonusFeatLevels = [];
      const summaryFeatureNames = [];
      for (let lvl = 1; lvl <= maxLevel; lvl++) {
        const bChk = document.getElementById(`custom-class-bfeat-lvl-${lvl}`);
        const fInp = document.getElementById(`custom-class-feat-lvl-${lvl}`);
        const rawText = (fInp?.value || '').trim();
        const levelList = rawText
          ? rawText.split(',').map(s => s.trim()).filter(Boolean).map(s => {
              const stdFeatName = (typeof RuleMaster !== 'undefined' && typeof RuleMaster.standardizeName === 'function')
                ? RuleMaster.standardizeName(s, 'Special Ability')
                : s;
              return {
                name: stdFeatName,
                category: /bonus\s*feat/i.test(stdFeatName) ? 'Bonus Feat' : 'Special Ability',
                type: 'Ex',
                summary: stdFeatName
              };
            })
          : [];
        if (bChk && bChk.checked) {
          bonusFeatLevels.push(lvl);
          if (!levelList.some(item => /bonus\s*feat/i.test(item.name))) {
            levelList.unshift({
              name: 'Bonus Feat',
              category: 'Bonus Feat',
              type: 'Ex',
              summary: 'Selectable Class Bonus Feat'
            });
          }
        }
        if (levelList.length > 0) {
          features[lvl] = levelList;
          if (summaryFeatureNames.length < 6) {
            summaryFeatureNames.push(`L${lvl}: ${levelList.map(x => x.name).join(', ')}`);
          }
        }
      }
      if (Object.keys(features).length === 0 && notes) {
        features[1] = [{ name: notes, category: 'Special Ability', type: 'Ex', summary: notes }];
      }

      const featureSummaryText = summaryFeatureNames.length > 0
        ? summaryFeatureNames.join(' • ')
        : (notes || `${name} (${classType}, d${hd} HD, ${skills}+INT skills, ${source})`);

      const newClassDef = {
        name,
        type: classType,
        maxLevel,
        hd,
        bab,
        fort,
        ref,
        will,
        skills,
        classSkills: Array.isArray(_customClassClonedSkills) ? [..._customClassClonedSkills] : [],
        source,
        description: featureSummaryText,
        isCustom: true,
        bonusFeatLevels,
        features
      };

      if (!Array.isArray(character.customClasses)) {
        character.customClasses = [];
      }

      const origLower = (_editingClassOriginalName || '').toLowerCase();
      const existingIdx = character.customClasses.findIndex(c => {
        const cn = (c?.name || '').toLowerCase();
        return cn === name.toLowerCase() || (origLower && cn === origLower);
      });
      if (existingIdx >= 0) {
        character.customClasses[existingIdx] = newClassDef;
      } else {
        character.customClasses.push(newClassDef);
      }

      if (Array.isArray(masterDb)) {
        const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
        const dbPayload = {
          schemaVersion: 3,
          blueprint: 'class',
          id: `cls_${slug}`,
          name,
          type: 'Class',
          classType,
          category: 'Class',
          slot: 'None',
          maxLevel,
          hd,
          bab,
          fort,
          ref,
          will,
          skills,
          classSkills: newClassDef.classSkills,
          bonusFeatLevels,
          features,
          source,
          benefit: featureSummaryText,
          description: featureSummaryText,
          desc: featureSummaryText,
          effects: []
        };
        const targetDbIdx = (_editingClassMasterDbIndex >= 0 && masterDb[_editingClassMasterDbIndex])
          ? _editingClassMasterDbIndex
          : masterDb.findIndex(m => m && ((m.name || '').toLowerCase() === name.toLowerCase() || (origLower && (m.name || '').toLowerCase() === origLower)) && (m.type === 'Class' || m.category === 'Class' || m.type === 'Prestige Class' || m.type === 'Base Class'));
        if (targetDbIdx >= 0) {
          masterDb[targetDbIdx] = Object.assign(masterDb[targetDbIdx], dbPayload);
        } else {
          masterDb.push(dbPayload);
        }
      }

      syncCustomClassesToRuleEngine();
      saveStateToStorage(true);
      closeCreateCustomClassModal();

      populateLevelUpClassSelect(name);
      onLevelUpClassChange();
      if (typeof filterLevelUpClassSearch === 'function') {
        filterLevelUpClassSearch();
      }
      if (typeof filterChangeClassSearch === 'function') {
        filterChangeClassSearch();
      }
      if (window.RuleMaster && typeof window.RuleMaster.renderTable === 'function') {
        window.RuleMaster.renderTable();
      }

      const changeModal = document.getElementById('change-level-class-modal');
      if (changeModal && !changeModal.classList.contains('hidden') && currentChangeClassLevelIndex !== null) {
        openChangeLevelClassModal(currentChangeClassLevelIndex);
      }

      if (typeof showToast === 'function') {
        showToast(`Class "${name}" saved to Master DB & Class List!`, 'success');
      } else {
        alert(`✅ Class "${name}" defined and added to Master DB & Class List!`);
      }
    }

    window.openCreateCustomClassModal = openCreateCustomClassModal;
    window.loadClassTemplateIntoCustomModal = loadClassTemplateIntoCustomModal;
    window.applyAdventurerRoguePreset = applyAdventurerRoguePreset;
    window.onCustomClassMaxLevelChange = onCustomClassMaxLevelChange;
    window.renderCustomClassLevelEditorRows = renderCustomClassLevelEditorRows;
    window.deleteCustomClass = deleteCustomClass;

    // Feat Detail Popover Modal & Pin Synchronization
    let currentFeatSourceLevelIndex = null;
    let currentFeatSourceType = 'feat'; // 'feat' or 'ability'
    let activeQuickLevelIndex = null;
    let isFeatPickerForQuickLevel = false;
    window.currentViewedFeatItem = null;

    // Returns an interactive active/passive toggle badge in the top-right corner if the feat/ability is pinned
    function getFeatPinCornerBadgeHtml(featName) {
      if (!character || !character.combatPins || !featName) return '';
      const cleanTarget = String(featName).replace(/^[🌟🎖️⚔️⚠️🔮💪🧬✨\s]+(\[.*?\])?\s*/, '').trim().toLowerCase();

      let foundCategory = null;
      let foundPin = null;
      ['offense_melee', 'offense_ranged', 'offense_spell', 'spell_control', 'spell_support', 'defense', 'offense'].forEach(cat => {
        const list = character.combatPins[cat] || [];
        const match = list.find(p => {
          const pName = (p.name || '').toLowerCase().trim();
          const pClean = pName.replace(/^[🌟🎖️⚔️⚠️🔮💪🧬✨\s]+(\[.*?\])?\s*/, '').trim();
          return pName === cleanTarget || pClean === cleanTarget;
        });
        if (match) {
          foundCategory = cat;
          foundPin = match;
        }
      });

      if (!foundCategory || !foundPin) return '';

      const isActive = Boolean(foundPin.active);
      const safeTarget = escape(cleanTarget);

      if (isActive) {
        return `<span data-action="spells:toggle-feat-pin" data-target="${safeTarget}" class="absolute top-0.5 right-0.5 inline-flex items-center gap-1 px-1.5 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white font-black text-[10px] border border-emerald-300 shadow-[0_0_8px_rgba(16,185,129,0.85)] pointer-events-auto z-10 cursor-pointer transition active:scale-95" title="📌 Combat Mode: ACTIVE (+Bonus applied). Click to deactivate!"><span class="text-[10px]">✓</span><span>Active</span></span>`;
      } else {
        return `<span data-action="spells:toggle-feat-pin" data-target="${safeTarget}" class="absolute top-0.5 right-0.5 inline-flex items-center gap-0.5 px-1.5 rounded-full bg-slate-900/90 hover:bg-slate-800 text-slate-400 hover:text-white font-bold text-[10px] border border-slate-700 shadow pointer-events-auto z-10 cursor-pointer transition active:scale-95" title="📌 Combat Mode: INACTIVE. Click to activate!"><span class="text-[10px]">⚪</span><span>Inactive</span></span>`;
      }
    }

    function updateFeatModalPinButton() {
      const btn = document.getElementById('feat-modal-pin-btn');
      const icon = document.getElementById('feat-modal-pin-icon');
      const label = document.getElementById('feat-modal-pin-label');
      const toggleBtn = document.getElementById('feat-modal-toggle-btn');
      if (!btn || !window.currentViewedFeatItem) return;

      const item = window.currentViewedFeatItem;
      const cleanTarget = String(item.name).replace(/^[🌟🎖️⚔️⚠️🔮💪🧬✨\s]+(\[.*?\])?\s*/, '').trim().toLowerCase();

      let foundCategory = null;
      let foundPin = null;
      ['offense_melee', 'offense_ranged', 'offense_spell', 'spell_control', 'spell_support', 'defense', 'offense'].forEach(cat => {
        const list = character?.combatPins?.[cat] || [];
        const match = list.find(p => {
          const pName = (p.name || '').toLowerCase().trim();
          const pClean = pName.replace(/^[🌟🎖️⚔️⚠️🔮💪🧬✨\s]+(\[.*?\])?\s*/, '').trim();
          return pName === cleanTarget || pClean === cleanTarget;
        });
        if (match) {
          foundCategory = cat;
          foundPin = match;
        }
      });

      const filledPinSvg = `<svg class="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24"><path d="M16 3a1 1 0 0 1 .117 1.993L16 5v4.586l1.707 1.707a1 1 0 0 1 .286.602L18 12a1 1 0 0 1-.883.993L17 13h-4v7a1 1 0 0 1-1.993.117L11 20v-7H7a1 1 0 0 1-.993-.883L6 12a1 1 0 0 1 .206-.602L7.914 9.68l.086-.094V5a1 1 0 0 1-.117-1.993L8 3h8z"/></svg>`;
      const outlinePinSvg = `<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="17" x2="12" y2="22"></line><path d="M5 17h14v-1.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6h1a2 2 0 0 0 0-4H8a2 2 0 0 0 0 4h1v4.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24Z"></path></svg>`;

      if (foundCategory && foundPin) {
        if (foundCategory === 'offense') {
          btn.className = 'h-8 px-3 rounded-lg border text-xs font-bold transition inline-flex items-center justify-center gap-1.5 cursor-pointer bg-rose-950/90 text-rose-300 border-rose-500/80 shadow-[0_0_8px_rgba(244,63,94,0.45)] hover:bg-rose-900';
          btn.title = `📌 Combat Cockpit: Pinned to OFFENSE Drawer (${item.name}) - Click to unpin`;
          if (icon) icon.innerHTML = filledPinSvg;
          if (label) label.textContent = '📌 Pinned to Offense';
        } else if (foundCategory === 'defense') {
          btn.className = 'h-8 px-3 rounded-lg border text-xs font-bold transition inline-flex items-center justify-center gap-1.5 cursor-pointer bg-indigo-950/90 text-indigo-300 border-indigo-500/80 shadow-[0_0_8px_rgba(99,102,241,0.45)] hover:bg-indigo-900';
          btn.title = `📌 Combat Cockpit: Pinned to DEFENSE Drawer (${item.name}) - Click to unpin`;
          if (icon) icon.innerHTML = filledPinSvg;
          if (label) label.textContent = '📌 Pinned to Defense';
        }

        // Active/Passive toggle button in modal
        if (toggleBtn) {
          toggleBtn.classList.remove('hidden');
          if (foundPin.active) {
            toggleBtn.className = 'h-8 px-3 rounded-lg border text-xs font-bold transition inline-flex items-center justify-center gap-1.5 cursor-pointer bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.7)]';
            toggleBtn.innerHTML = '<span>✓</span><span>Active in Combat</span>';
            toggleBtn.title = 'Ability is active in combat and applying its bonuses. Click to deactivate.';
          } else {
            toggleBtn.className = 'h-8 px-3 rounded-lg border text-xs font-bold transition inline-flex items-center justify-center gap-1.5 cursor-pointer bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white border-slate-700/80 hover:border-slate-500';
            toggleBtn.innerHTML = '<span>⚪</span><span>Inactive in Combat</span>';
            toggleBtn.title = 'Ability is pinned but currently inactive. Click to activate in combat.';
          }
        }
      } else {
        btn.className = 'h-8 px-3 rounded-lg border text-xs font-bold transition inline-flex items-center justify-center gap-1.5 cursor-pointer bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white border-slate-700/80 hover:border-slate-500';
        btn.title = `📌 Pin to Combat Cockpit (${item.name})`;
        if (icon) icon.innerHTML = outlinePinSvg;
        if (label) label.textContent = '📌 Pin to Combat';
        if (toggleBtn) toggleBtn.classList.add('hidden');
      }
    }

    function toggleCurrentFeatModalPin() {
      if (!window.currentViewedFeatItem) return;
      toggleUniversalPin(window.currentViewedFeatItem);
      updateFeatModalPinButton();
    }

    function toggleCurrentFeatModalActive() {
      if (!window.currentViewedFeatItem) return;
      toggleFeatPinActiveState(window.currentViewedFeatItem.name);
      updateFeatModalPinButton();
    }

    // ====================================================
    // D&D 3.5e RAW Mundane Base Weapon Filter & Resolver (PHB p.102 & p.113)
    // Feats like Weapon Focus, Improved Critical, and Weapon Proficiency apply ONLY
    // to base weapon types, never specific magic weapons, relics, or (+1..+4) bow variants.
    // ====================================================
    function isBaseMundaneWeaponEntry(w) {
      if (!w) return false;
      if (typeof w === 'string') {
        const s = w.trim();
        if (!s) return false;
        if (/\[relic\]/i.test(s)) return false;
        if (/\(\+\d+\)/.test(s)) return false;
        if (/^\+\d+/.test(s)) return false;
        if (/^(bow of |chain of |chromatic rod|crystal echoblade|cudgel that never|axe of |mace of |sword of |staff of |rod of |dagger of )/i.test(s)) {
          return false;
        }
        return true;
      }
      const name = String(w.name || '').trim();
      if (!name) return false;
      if (/\[relic\]/i.test(name)) return false;
      if (w.isRelic || w.relic) return false;
      if (/\(\+\d+\)/.test(name)) return false;
      if (/^\+\d+/.test(name)) return false;
      if (w.enhancementBonus && Number(w.enhancementBonus) > 0) return false;
      if (w.isMagic === true || w.magic === true) return false;
      if (w.baseItemId && String(w.baseItemId).trim() !== '' && w.baseItemId !== w.id) return false;
      const cat = String(w.category || '').toLowerCase().trim();
      const subcat = String(w.subcategory || '').toLowerCase().trim();
      if (cat === 'specific weapon' || cat === 'specific magic weapon' || cat === 'wondrous' || cat === 'relic' || cat === 'artifact') return false;
      if (subcat === 'specific weapon' || subcat === 'relic' || subcat === 'artifact') return false;
      if (typeof w.cost === 'number' && w.cost >= 1000) return false;
      return true;
    }
    window.isBaseMundaneWeaponEntry = isBaseMundaneWeaponEntry;

    function resolveBaseWeaponName(w) {
      if (!w) return '';
      if (typeof w === 'string') w = { name: w };
      if (w.baseItemId && window.SrdCompendium && typeof window.SrdCompendium.getById === 'function') {
        const b = window.SrdCompendium.getById(w.baseItemId);
        if (b && b.name) return b.name;
      }
      if (w.baseItemId && typeof masterDb !== 'undefined' && Array.isArray(masterDb)) {
        const b = masterDb.find(i => i.id === w.baseItemId);
        if (b && b.name) return b.name;
      }
      if (w.baseType) return w.baseType;
      if (w.baseWeapon) return w.baseWeapon;

      let s = String(w.name || '').trim();
      if (!s) return '';
      s = s.replace(/\[.*?\]/g, '').trim();
      s = s.replace(/\(.*?\)/g, '').trim();
      s = s.replace(/^[↳\s*•\-]+/, '').trim();
      s = s.replace(/^\+\d+\s+/, '').trim();
      s = s.replace(/\s+\+\d+$/, '').trim();

      const knownBases = (typeof getSrdWeaponNames === 'function') ? getSrdWeaponNames() : [];
      if (knownBases.length > 0) {
        const lowerS = s.toLowerCase();
        const exact = knownBases.find(b => b.toLowerCase() === lowerS);
        if (exact) return exact;
        const sortedBases = [...knownBases].sort((a, b) => b.length - a.length);
        for (const base of sortedBases) {
          const lowerBase = base.toLowerCase();
          if (lowerS.endsWith(lowerBase) || lowerS === lowerBase) return base;
        }
      }
      s = s.replace(/^(masterwork|mwk|adamantine|mithral|cold iron|alchemical silver|silver|darkwood|keen|flaming|frost|shock|ghost touch|holy|unholy|vicious|speed|defending|anarchic|axiomatic|disrupting|wounding|bane|throwing|returning|merciful|spell storing)\s+/i, '').trim();
      return s;
    }
    window.resolveBaseWeaponName = resolveBaseWeaponName;

    const DND35_RAW_SPECIAL_WEAPON_TARGETS = [
      'Unarmed Strike', 'Grapple', 'Ray',
      'Bite', 'Claw', 'Slam', 'Gore', 'Tail Slap', 'Wing', 'Tentacle', 'Talon', 'Sting'
    ];

    // D&D 3.5e Standard SRD Weapons Dynamic Helper (Sourced from window.SrdCompendium, customDb & masterDb)
    function getSrdWeaponNames(filterMode = 'all') {
      const set = new Set();
      const mode = String(filterMode || 'all').toLowerCase();
      if (mode === 'natural') {
        ['Unarmed Strike', 'Bite', 'Claw', 'Slam', 'Gore', 'Tail Slap', 'Wing', 'Tentacle', 'Talon', 'Sting'].forEach(n => set.add(n));
        return Array.from(set).sort((a, b) => a.localeCompare(b));
      }
      if (mode === 'crossbow') {
        ['Hand Crossbow', 'Light Crossbow', 'Heavy Crossbow', 'Repeating Light Crossbow', 'Repeating Heavy Crossbow'].forEach(n => set.add(n));
      }
      if (mode === 'all') {
        DND35_RAW_SPECIAL_WEAPON_TARGETS.forEach(n => set.add(n));
      }
      const addWeaponEntry = (w) => {
        if (!w || !isBaseMundaneWeaponEntry(w)) return;
        const cat = String(w.weapon?.category || w.category || '').toLowerCase();
        const sub = String(w.subcategory || w.proficiency || w.weaponType || '').toLowerCase();
        const nm = String(w.name || '').replace(/^[↳\s*•\-]+/, '').replace(/\[.*?\]/g, '').replace(/\(.*?\)/g, '').trim();
        if (!nm) return;
        if (mode === 'exotic' && !(cat === 'exotic' || sub.includes('exotic'))) return;
        if (mode === 'martial' && !(cat === 'martial' || sub.includes('martial'))) return;
        if (mode === 'crossbow' && !/crossbow/i.test(nm)) return;
        set.add(nm);
      };
      const weapons = (window.SrdCompendium && typeof window.SrdCompendium.getByType === 'function')
        ? window.SrdCompendium.getByType('Weapon')
        : [];
      weapons.forEach(addWeaponEntry);
      if (typeof character !== 'undefined' && Array.isArray(character?.customDb)) {
        character.customDb.filter(i => i && (i.type === 'Weapon' || i.category === 'Weapon')).forEach(addWeaponEntry);
      }
      if (typeof masterDb !== 'undefined' && Array.isArray(masterDb)) {
        masterDb.filter(i => i && (i.type === 'Weapon' || i.category === 'Weapon')).forEach(addWeaponEntry);
      }
      if (mode === 'exotic' && set.size === 0) {
        ['Bastard Sword', 'Dwarven Waraxe', 'Spiked Chain', 'Whip', 'Dire Flail', 'Two-Bladed Sword', 'Orc Double Axe', 'Gnome Hooked Hammer', 'Dwarven Urgrosh', 'Hand Crossbow', 'Repeating Light Crossbow', 'Repeating Heavy Crossbow', 'Bolas', 'Net', 'Shuriken', 'Kama', 'Kukri', 'Nunchaku', 'Sai', 'Siangham'].forEach(n => set.add(n));
      }
      if (mode === 'martial' && set.size === 0) {
        ['Battleaxe', 'Falchion', 'Flail', 'Glaive', 'Greataxe', 'Greatclub', 'Greatsword', 'Guisarme', 'Halberd', 'Handaxe', 'Heavy Flail', 'Heavy Pick', 'Lance', 'Light Hammer', 'Light Pick', 'Longbow', 'Longspear', 'Longsword', 'Ranseur', 'Rapier', 'Scimitar', 'Scythe', 'Short Sword', 'Shortbow', 'Trident', 'Warhammer'].forEach(n => set.add(n));
      }
      return Array.from(set).sort((a, b) => a.localeCompare(b));
    }
    window.getSrdWeaponNames = getSrdWeaponNames;

    function ensureSrdChoiceChunksLoaded(types, onArrived) {
      if (typeof window === 'undefined' || !window.SrdCompendium || typeof window.SrdCompendium.ensureTypesLoaded !== 'function') return;
      window.SrdCompendium.ensureTypesLoaded(types).then((arrived) => {
        if (arrived && arrived.length > 0 && typeof onArrived === 'function') {
          onArrived(arrived);
        }
      }).catch(() => {});
    }
    if (typeof UI === 'object' && UI) UI.ensureSrdChoiceChunksLoaded = ensureSrdChoiceChunksLoaded;

    const DND35_SPELL_SCHOOLS = [
      "Abjuration", "Conjuration", "Divination", "Enchantment", 
      "Evocation", "Illusion", "Necromancy", "Transmutation"
    ];
    const DND35_ENERGY_TYPES = ["Acid", "Cold", "Electricity", "Fire", "Sonic"];
    const DND35_ABILITY_KEYS = ["STR", "DEX", "CON", "INT", "WIS", "CHA"];
    const DND35_SHIELD_TYPES = ["Buckler", "Light Wooden Shield", "Light Steel Shield", "Heavy Wooden Shield", "Heavy Steel Shield", "Tower Shield"];
    const DND35_ARMOR_TYPES = ["Breastplate", "Chainmail", "Hide", "Scale Mail", "Splint Mail", "Banded Mail", "Half-Plate", "Full Plate"];

    function lookupChoiceSourceEntry(rawNameOrEntry) {
      if (rawNameOrEntry && typeof rawNameOrEntry === 'object') return rawNameOrEntry;
      const raw = String(rawNameOrEntry || '').replace(/^[🌟🎖️⚔️⚠️🔮💪🧬✨⚜️\s]+(\[.*?\])?\s*/, '').trim();
      if (!raw) return null;
      const base = raw.replace(/\(.*?\)/g, '').trim();
      const rawLow = raw.toLowerCase();
      const baseLow = base.toLowerCase();
      if (window.SrdCompendium && typeof window.SrdCompendium.getByName === 'function') {
        const hit = window.SrdCompendium.getByName(base, 'Feat')
          || window.SrdCompendium.getByName(base, 'Trait')
          || window.SrdCompendium.getByName(base, 'Flaw')
          || window.SrdCompendium.getByName(base)
          || window.SrdCompendium.getByName(raw);
        if (hit) return hit;
      }
      if (typeof getCombinedFeatCatalog === 'function') {
        const cat = getCombinedFeatCatalog(true);
        const fHit = cat.find(f => f && ((f.name || '').toLowerCase().trim() === baseLow || (f.name || '').toLowerCase().trim() === rawLow));
        if (fHit) return fHit;
      }
      if (typeof findTraitOptionByName === 'function') {
        const tHit = findTraitOptionByName(base) || findTraitOptionByName(raw);
        if (tHit) return tHit;
      }
      const pools = [
        ...(typeof character !== 'undefined' && Array.isArray(character?.customDb) ? character.customDb : []),
        ...(typeof masterDb !== 'undefined' && Array.isArray(masterDb) ? masterDb : [])
      ];
      return pools.find(m => m && ((m.name || '').toLowerCase().trim() === baseLow || (m.name || '').toLowerCase().trim() === rawLow)) || null;
    }

    function resolveV3ChoiceConfig(featTitleOrEntry, fallbackCurrentTarget = '') {
      const entryObj = (featTitleOrEntry && typeof featTitleOrEntry === 'object') ? featTitleOrEntry : null;
      const rawTitle = String(entryObj ? (entryObj.name || '') : (featTitleOrEntry || ''))
        .replace(/^[🌟🎖️⚔️⚠️🔮💪🧬✨⚜️\s]+(\[.*?\])?\s*/, '')
        .trim();
      if (!rawTitle) return null;

      const parenMatch = rawTitle.match(/\(([^)]+)\)\s*$/);
      const extractedParen = (parenMatch && parenMatch[1] && !/^(?:ex|su|sp|na|3\.0e|no weapon.*|no spell.*|not set|none)$/i.test(parenMatch[1].trim()))
        ? parenMatch[1].trim()
        : '';
      const baseName = rawTitle
        .replace(/\s*\((?:no weapon selected|no weapon set|no spell school selected|not set|none)\)\s*$/i, '')
        .replace(/\(([^)]+)\)\s*$/, (m, g1) => /^(?:ex|su|sp|na|3\.0e)$/i.test(g1.trim()) ? m : '')
        .trim();
      const lower = baseName.toLowerCase();
      const srcEntry = entryObj || lookupChoiceSourceEntry(baseName);
      const chDef = (srcEntry && Array.isArray(srcEntry.choices) && srcEntry.choices.length > 0) ? srcEntry.choices[0] : null;
      const chId = String(chDef?.id || '').toLowerCase();
      const chKey = String(chDef?.key || '').toLowerCase();
      const currentTarget = extractedParen
        || (entryObj && (entryObj.chosenOption || entryObj.choice || entryObj.targetWeapon || ''))
        || fallbackCurrentTarget
        || '';

      const collectSkillOptions = (specCraftKnowProfOnly = false) => {
        const skSet = new Set();
        if (typeof character !== 'undefined' && Array.isArray(character?.skills)) {
          character.skills.forEach(sk => {
            const nm = String(sk?.name || '').trim();
            if (!nm) return;
            if (specCraftKnowProfOnly && !/^(craft|knowledge|profession)\b/i.test(nm)) return;
            skSet.add(nm);
          });
        }
        (Array.isArray(chDef?.options) ? chDef.options : []).forEach(o => {
          const nm = String(o || '').trim();
          if (!nm) return;
          if (specCraftKnowProfOnly && !/^(craft|knowledge|profession)\b/i.test(nm)) return;
          skSet.add(nm);
        });
        if (skSet.size === 0) {
          ['Appraise', 'Balance', 'Bluff', 'Climb', 'Concentration', 'Craft', 'Decipher Script', 'Diplomacy', 'Disable Device', 'Disguise', 'Escape Artist', 'Forgery', 'Gather Information', 'Handle Animal', 'Heal', 'Hide', 'Intimidate', 'Jump', 'Knowledge', 'Listen', 'Move Silently', 'Open Lock', 'Perform', 'Profession', 'Ride', 'Search', 'Sense Motive', 'Sleight of Hand', 'Spellcraft', 'Spot', 'Survival', 'Swim', 'Tumble', 'Use Magic Device', 'Use Rope']
            .filter(nm => !specCraftKnowProfOnly || /^(craft|knowledge|profession)\b/i.test(nm))
            .forEach(nm => skSet.add(nm));
        }
        return Array.from(skSet).sort((a, b) => a.localeCompare(b));
      };

      // 1. Weapon-targeted feats (Exotic / Martial / Crossbow / Natural / All Base Weapons)
      if (/^exotic weapon proficiency$/i.test(lower) || chId === 'ch-exotic-weapon') {
        return {
          baseName, currentTarget, kind: 'weapon', weaponMode: 'exotic', isSpotlightWeapon: true,
          icon: '🗡️', label: 'Exotic Weapon', title: 'Spotlight: Select Exotic Weapon',
          placeholder: '-- Select an Exotic Weapon --',
          helpText: 'Eliminates the -4 nonproficiency penalty when wielding this exotic weapon.',
          options: getSrdWeaponNames('exotic')
        };
      }
      if (/^martial weapon proficiency$/i.test(lower) || chId === 'ch-martial-weapon') {
        return {
          baseName, currentTarget, kind: 'weapon', weaponMode: 'martial', isSpotlightWeapon: true,
          icon: '⚔️', label: 'Martial Weapon', title: 'Spotlight: Select Martial Weapon',
          placeholder: '-- Select a Martial Weapon --',
          helpText: 'Eliminates the -4 nonproficiency penalty when wielding this martial weapon.',
          options: getSrdWeaponNames('martial')
        };
      }
      if (/^rapid reload$/i.test(lower) || chId === 'ch-crossbow') {
        return {
          baseName, currentTarget, kind: 'weapon', weaponMode: 'crossbow', isSpotlightWeapon: true,
          icon: '🏹', label: 'Crossbow Type', title: 'Spotlight: Select Crossbow Type',
          placeholder: '-- Select a Crossbow --',
          helpText: 'Reduces reload time for the selected type of crossbow.',
          options: getSrdWeaponNames('crossbow')
        };
      }
      if (/^improved natural attack$/i.test(lower) || chId === 'ch-natural-weapon') {
        return {
          baseName, currentTarget, kind: 'weapon', weaponMode: 'natural', isSpotlightWeapon: true,
          icon: '🐾', label: 'Natural Weapon', title: 'Spotlight: Select Natural Weapon',
          placeholder: '-- Select a Natural Weapon --',
          helpText: 'Increases the damage dice of the selected natural weapon by one size step.',
          options: getSrdWeaponNames('natural')
        };
      }
      if (/^(weapon focus|greater weapon focus|epic weapon focus|weapon specialization|greater weapon specialization|epic weapon specialization|chosen weapon specialization|improved critical|power critical|weapon supremacy)$/i.test(lower) || chId === 'ch-weapon' || chKey === 'weapon') {
        return {
          baseName, currentTarget, kind: 'weapon', weaponMode: 'all', isSpotlightWeapon: true,
          icon: '⚔️', label: 'Target Weapon', title: 'Spotlight: Select Target Weapon',
          placeholder: '-- Select a Weapon --',
          helpText: 'Rule Engine automatically applies the feat bonus when wielding this weapon.',
          options: getSrdWeaponNames('all')
        };
      }

      // 2. Spell School feats & traits (`Spell Focus`, `Greater Spell Focus`, `Epic Spell Focus`, `Spellgifted`)
      if (/^(spell focus|greater spell focus|epic spell focus|spellgifted)$/i.test(lower) || chId === 'ch-school' || chKey === 'school') {
        return {
          baseName, currentTarget, kind: 'spell_school', isSpotlightWeapon: false,
          icon: '🔮', label: 'Spell School', title: 'Select Target Spell School',
          placeholder: '-- Select a Spell School --',
          helpText: 'Applies the school-specific DC or Caster Level modifier when casting spells of this school.',
          options: (Array.isArray(chDef?.options) && chDef.options.length > 0) ? chDef.options.slice() : DND35_SPELL_SCHOOLS.slice()
        };
      }

      // 3. Craft/Knowledge/Profession Specialized trait (`ch-spec-skill`) & General Skill feats/traits (`Skill Focus`, `Illiterate`, `Inattentive`)
      if (/^specialized$/i.test(lower) || chId === 'ch-spec-skill') {
        return {
          baseName, currentTarget, kind: 'skill', isSpotlightWeapon: false,
          icon: '🎯', label: 'Specialized Skill', title: 'Select Craft, Knowledge, or Profession Skill',
          placeholder: '-- Select a Specialized Skill --',
          helpText: 'Applies the trait bonus to the chosen Craft, Knowledge, or Profession skill.',
          options: collectSkillOptions(true)
        };
      }
      if (/^(skill focus|epic skill focus|illiterate|inattentive)$/i.test(lower) || chId === 'ch-skill' || chKey === 'skill') {
        return {
          baseName, currentTarget, kind: 'skill', isSpotlightWeapon: false,
          icon: '🎯', label: 'Target Skill', title: 'Select Target Skill',
          placeholder: '-- Select a Skill --',
          helpText: 'Rule Engine automatically applies the skill bonus to checks with the selected skill.',
          options: collectSkillOptions(false)
        };
      }

      // 4. Energy Type feats (`Energy Resistance`, `Energy Substitution`, `Privileged Energy`)
      if (/^(energy resistance|energy substitution|privileged energy)$/i.test(lower) || chId === 'ch-energy' || chKey === 'energy') {
        return {
          baseName, currentTarget, kind: 'energy', isSpotlightWeapon: false,
          icon: '⚡', label: 'Energy Type', title: 'Select Energy Type',
          placeholder: '-- Select an Energy Type --',
          helpText: 'Applies resistance or metamagic energy substitution for the chosen energy type.',
          options: (Array.isArray(chDef?.options) && chDef.options.length > 0) ? chDef.options.slice() : DND35_ENERGY_TYPES.slice()
        };
      }

      // 5. Ability Score flaws & feats (`Pathetic`, etc.)
      if (/^pathetic$/i.test(lower) || chId === 'ch-ability' || chKey === 'ability') {
        return {
          baseName, currentTarget, kind: 'ability', isSpotlightWeapon: false,
          icon: '🧬', label: 'Ability Score', title: 'Select Target Ability Score',
          placeholder: '-- Select an Ability Score --',
          helpText: 'Applies the modifier directly to the chosen ability score.',
          options: (Array.isArray(chDef?.options) && chDef.options.length > 0) ? chDef.options.slice() : DND35_ABILITY_KEYS.slice()
        };
      }

      // 6. Shield Type (`Shield Specialization`)
      if (/^shield specialization$/i.test(lower) || chId === 'ch-shield-type' || chKey === 'shieldtype') {
        const shSet = new Set(Array.isArray(chDef?.options) && chDef.options.length > 0 ? chDef.options : DND35_SHIELD_TYPES);
        if (window.SrdCompendium && typeof window.SrdCompendium.getByType === 'function') {
          window.SrdCompendium.getByType('Shield').forEach(sh => {
            if (sh && sh.name && !sh.enhancementBonus && !sh.isMagic && !/^mi-|-mic-/i.test(sh.id || '')) shSet.add(sh.name);
          });
        }
        return {
          baseName, currentTarget, kind: 'shield', isSpotlightWeapon: false,
          icon: '🛡️', label: 'Shield Type', title: 'Select Target Shield Type',
          placeholder: '-- Select a Shield Type --',
          helpText: 'Grants +1 Shield AC bonus when wielding the chosen type of shield.',
          options: Array.from(shSet)
        };
      }

      // 7. Armor Type (`Armor Specialization`)
      if (/^armor specialization$/i.test(lower) || chId === 'ch-armor' || chKey === 'armortype') {
        const armSet = new Set(Array.isArray(chDef?.options) && chDef.options.length > 0 ? chDef.options : DND35_ARMOR_TYPES);
        if (window.SrdCompendium && typeof window.SrdCompendium.getByType === 'function') {
          window.SrdCompendium.getByType('Armor').forEach(ar => {
            const aCat = String(ar?.armor?.armorType || ar?.category || '').toLowerCase();
            if (ar && ar.name && (aCat.includes('medium') || aCat.includes('heavy')) && !ar.enhancementBonus && !ar.isMagic && !/^mi-|-mic-/i.test(ar.id || '')) {
              armSet.add(ar.name);
            }
          });
        }
        return {
          baseName, currentTarget, kind: 'armor', isSpotlightWeapon: false,
          icon: '🛡️', label: 'Armor Type', title: 'Select Medium or Heavy Armor Type',
          placeholder: '-- Select an Armor Type --',
          helpText: 'Grants DR 2/- while wearing the chosen type of medium or heavy armor.',
          options: Array.from(armSet)
        };
      }

      // 8. Generic V3 `choices[]` contract (any custom Rule Crafter / Compendium entry with `choices[0].options`)
      if (chDef && Array.isArray(chDef.options) && chDef.options.length > 0) {
        const lbl = chDef.label || 'Chosen Option';
        return {
          baseName, currentTarget, kind: 'generic', isSpotlightWeapon: false,
          icon: '✨', label: lbl, title: `Select ${lbl}`,
          placeholder: `-- Select ${lbl} --`,
          helpText: 'Rule Engine applies this selection to @Choice blocks on this entry.',
          options: chDef.options.slice()
        };
      }

      return null;
    }
    if (typeof UI === 'object' && UI) UI.resolveV3ChoiceConfig = resolveV3ChoiceConfig;

    window.currentFeatTargetConfig = null;

    function renderFeatModalTargetSpotlightResults(filterText = '', currentTarget = '') {
      const resultsEl = document.getElementById('feat-modal-target-spotlight-results');
      const badgeContainer = document.getElementById('feat-modal-target-active-badge-container');
      if (!resultsEl) return;

      const q = String(filterText || '').toLowerCase().trim();
      const resolveFn = (typeof resolveBaseWeaponName === 'function')
        ? resolveBaseWeaponName
        : (window.resolveBaseWeaponName || (w => (w.name || '').replace(/\+\d+/g, '').replace(/\(.*?\)/g, '').trim()));
      const metaFn = (typeof getWeaponDisplayMeta === 'function')
        ? getWeaponDisplayMeta
        : (window.getWeaponDisplayMeta || (() => ''));

      const weaponMode = window.currentFeatTargetConfig?.weaponMode || 'all';
      const allWeapons = (typeof getSrdWeaponNames === 'function') ? getSrdWeaponNames(weaponMode) : [];
      const charWeps = (character.weapons || []).map(w => resolveFn(w)).filter(Boolean);
      const equippedWeapons = [...new Set(charWeps.filter(cw => allWeapons.some(aw => aw.toLowerCase() === cw.toLowerCase())))];
      const compendiumWeapons = allWeapons.filter(aw => !equippedWeapons.some(ew => ew.toLowerCase() === aw.toLowerCase()));

      const filteredEquipped = q ? equippedWeapons.filter(w => w.toLowerCase().includes(q)) : equippedWeapons;
      const filteredCompendium = q ? compendiumWeapons.filter(w => w.toLowerCase().includes(q)) : compendiumWeapons;

      if (badgeContainer) {
        if (currentTarget) {
          const meta = metaFn(currentTarget);
          badgeContainer.innerHTML = `
            <div class="flex items-center justify-between px-2.5 py-1.5 bg-amber-950/70 border border-amber-600/70 rounded-lg text-xs text-amber-200 shadow-sm">
              <div class="flex items-center gap-1.5 min-w-0">
                <span class="text-amber-400 font-bold text-[10px] uppercase tracking-wide">Selected:</span>
                <span class="font-extrabold text-white truncate">${UI.escapeHtml(currentTarget)}</span>
                ${meta ? `<span class="text-[10px] px-1.5 rounded bg-amber-900/80 text-amber-300 font-mono">${UI.escapeHtml(meta)}</span>` : ''}
              </div>
              <button type="button" data-action="spells:clear-feat-target-weapon" class="text-[10px] text-amber-400 hover:text-white underline cursor-pointer ml-2 shrink-0">Change</button>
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
          const meta = metaFn(w);
          const safeW = encodeURIComponent(w);
          html += `
            <button type="button" data-action="spells:select-feat-target-weapon" data-weapon="${UI.escapeAttr(safeW)}" class="w-full text-left p-1.5 rounded-lg ${isSel ? 'bg-amber-950/90 border border-amber-500 text-amber-200' : 'bg-slate-900/50 hover:bg-amber-950/40 border border-transparent text-slate-200'} transition flex items-center justify-between gap-2 group cursor-pointer active:scale-[0.99]">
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
        const compHeader = weaponMode === 'exotic'
          ? '🗡️ D&D 3.5e Exotic Weapon Compendium'
          : (weaponMode === 'martial'
              ? '⚔️ D&D 3.5e Martial Weapon Compendium'
              : (weaponMode === 'crossbow'
                  ? '🏹 D&D 3.5e Crossbows'
                  : (weaponMode === 'natural' ? '🐾 D&D 3.5e Natural Weapons' : '📚 All D&D 3.5e Base Weapons')));
        html += `
          <div class="px-2 py-1 text-[10px] font-bold text-purple-300 uppercase tracking-wider flex items-center justify-between bg-slate-900/90 rounded mt-1">
            <span>${compHeader}</span>
            <span class="text-slate-400 font-mono">${filteredCompendium.length}</span>
          </div>
        `;
        filteredCompendium.forEach(w => {
          const isSel = (currentTarget || '').toLowerCase() === w.toLowerCase();
          const meta = metaFn(w);
          const safeW = encodeURIComponent(w);
          html += `
            <button type="button" data-action="spells:select-feat-target-weapon" data-weapon="${UI.escapeAttr(safeW)}" class="w-full text-left p-1.5 rounded-lg ${isSel ? 'bg-amber-950/90 border border-amber-500 text-amber-200' : 'bg-slate-900/50 hover:bg-purple-950/40 border border-transparent hover:border-purple-600/50 text-slate-200'} transition flex items-center justify-between gap-2 group cursor-pointer active:scale-[0.99]">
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
    window.renderFeatModalTargetSpotlightResults = renderFeatModalTargetSpotlightResults;

    window.selectFeatModalTargetWeapon = function(wName) {
      const select = document.getElementById('feat-modal-target-select');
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
      const clearBtn = document.getElementById('feat-modal-target-spotlight-clear-btn');
      if (clearBtn) clearBtn.classList.toggle('hidden', !wName);

      onFeatTargetSelectChanged();

      const searchInput = document.getElementById('feat-modal-target-spotlight-input');
      renderFeatModalTargetSpotlightResults(searchInput ? searchInput.value : '', wName);
    };

    window.clearFeatModalTargetSelection = function() {
      window.selectFeatModalTargetWeapon('');
      const searchInput = document.getElementById('feat-modal-target-spotlight-input');
      if (searchInput) {
        searchInput.value = '';
        searchInput.focus();
      }
    };

    function setupFeatTargetSelector(featTitle) {
      const container = document.getElementById('feat-modal-target-container');
      const select = document.getElementById('feat-modal-target-select');
      const titleEl = document.getElementById('feat-modal-target-title');
      const iconEl = document.getElementById('feat-modal-target-icon');
      const helpEl = document.getElementById('feat-modal-target-help');
      if (!container || !select) return;

      window.currentFeatTargetConfig = null;
      if (!featTitle) {
        container.classList.add('hidden');
        return;
      }

      const cfg = resolveV3ChoiceConfig(window.currentViewedFeatItem || featTitle);
      if (!cfg) {
        container.classList.add('hidden');
        ensureSrdChoiceChunksLoaded(['Feat', 'Trait', 'Flaw'], () => {
          if (currentViewedFeatName) setupFeatTargetSelector(currentViewedFeatName);
        });
        return;
      }

      const { baseName, currentTarget } = cfg;
      window.currentFeatTargetConfig = {
        baseName,
        currentTarget,
        type: cfg.kind,
        weaponMode: cfg.weaponMode || 'all'
      };

      select.innerHTML = '';
      select.setAttribute('data-change-action', 'spells:feat-target-select-change');

      let spotlightWrapper = document.getElementById('feat-modal-target-spotlight-wrapper');

      if (cfg.isSpotlightWeapon) {
        if (titleEl) titleEl.textContent = cfg.title;
        if (iconEl) iconEl.textContent = cfg.icon;
        if (helpEl) helpEl.textContent = cfg.helpText;

        select.style.display = 'none';
        select.classList.add('hidden');

        const defOpt = document.createElement('option');
        defOpt.value = '';
        defOpt.textContent = cfg.placeholder;
        select.appendChild(defOpt);

        cfg.options.forEach(w => {
          const opt = document.createElement('option');
          opt.value = w;
          opt.textContent = w;
          if (currentTarget.toLowerCase() === w.toLowerCase()) opt.selected = true;
          select.appendChild(opt);
        });
        select.value = currentTarget;

        if (!spotlightWrapper) {
          spotlightWrapper = document.createElement('div');
          spotlightWrapper.id = 'feat-modal-target-spotlight-wrapper';
          spotlightWrapper.className = 'space-y-2 mt-1.5';
          container.appendChild(spotlightWrapper);
        }
        spotlightWrapper.style.display = 'block';

        spotlightWrapper.innerHTML = `
          <div class="relative flex items-center">
            <span class="absolute left-2.5 text-slate-400 text-xs pointer-events-none">🔍</span>
            <input type="text" id="feat-modal-target-spotlight-input"
              placeholder="Type weapon name (e.g. Longsword, Greatsword, Scimitar)..."
              class="w-full bg-slate-950 border border-amber-500/70 focus:border-amber-400 rounded-lg pl-8 pr-7 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-amber-400 font-medium transition"
              autocomplete="off">
            <button type="button" id="feat-modal-target-spotlight-clear-btn" data-action="spells:clear-feat-target-weapon" class="absolute right-2 text-slate-400 hover:text-white text-xs font-bold transition cursor-pointer ${currentTarget ? '' : 'hidden'}" title="Clear selection">&times;</button>
          </div>
          <div id="feat-modal-target-active-badge-container"></div>
          <div id="feat-modal-target-spotlight-results" class="max-h-52 overflow-y-auto space-y-1 p-1 bg-slate-950/70 border border-slate-800 rounded-lg custom-scroll text-xs"></div>
        `;

        const searchInput = document.getElementById('feat-modal-target-spotlight-input');
        if (searchInput) {
          searchInput.addEventListener('input', (e) => {
            renderFeatModalTargetSpotlightResults(e.target.value, select.value);
          });
          searchInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              const firstBtn = document.querySelector('#feat-modal-target-spotlight-results button');
              if (firstBtn) firstBtn.click();
            }
          });
        }

        renderFeatModalTargetSpotlightResults('', currentTarget);
        ensureSrdChoiceChunksLoaded(['Weapon'], () => {
          if (currentViewedFeatName) setupFeatTargetSelector(currentViewedFeatName);
        });
      } else {
        // Non-weapon choice entries (Spell Focus, Skill Focus, Shield/Armor Spec, Energy, Ability, Traits/Flaws, Generic choices[])
        select.style.display = '';
        select.classList.remove('hidden');
        if (spotlightWrapper) spotlightWrapper.style.display = 'none';

        if (titleEl) titleEl.textContent = cfg.title;
        if (iconEl) iconEl.textContent = cfg.icon;
        if (helpEl) helpEl.textContent = cfg.helpText;

        const defOpt = document.createElement('option');
        defOpt.value = '';
        defOpt.textContent = cfg.placeholder;
        select.appendChild(defOpt);

        cfg.options.forEach(optVal => {
          const opt = document.createElement('option');
          opt.value = optVal;
          opt.textContent = optVal;
          if (currentTarget.toLowerCase() === String(optVal).toLowerCase()) opt.selected = true;
          select.appendChild(opt);
        });
        if (currentTarget && !Array.from(select.options).some(o => o.value.toLowerCase() === currentTarget.toLowerCase())) {
          const curOpt = document.createElement('option');
          curOpt.value = currentTarget;
          curOpt.textContent = currentTarget;
          curOpt.selected = true;
          select.appendChild(curOpt);
        }

        if (cfg.kind === 'shield' || cfg.kind === 'armor') {
          ensureSrdChoiceChunksLoaded(['Shield', 'Armor'], () => {
            if (currentViewedFeatName) setupFeatTargetSelector(currentViewedFeatName);
          });
        }
      }

      container.classList.remove('hidden');
    }

    function onFeatTargetSelectChanged() {
      const select = document.getElementById('feat-modal-target-select');
      if (!select || !window.currentFeatTargetConfig || !currentViewedFeatName) return;

      const newTarget = select.value.trim();
      const baseName = window.currentFeatTargetConfig.baseName;
      const oldFullName = currentViewedFeatName;
      const newFullName = newTarget ? `${baseName} (${newTarget})` : baseName;

      if (oldFullName === newFullName) return;

      const oldClean = String(oldFullName).replace(/^[🌟🎖️⚔️⚠️🔮💪🧬✨\s]+(\[.*?\])?\s*/, '').trim().toLowerCase();
      const baseClean = String(baseName).toLowerCase();

      // 1. Update in Level Progression if viewing from a specific level row
      if (currentFeatSourceLevelIndex !== null && character.levelProgression && character.levelProgression[currentFeatSourceLevelIndex]) {
        const row = character.levelProgression[currentFeatSourceLevelIndex];
        if (Array.isArray(row.feats)) {
          for (let i = 0; i < row.feats.length; i++) {
            const f = row.feats[i];
            const rawStr = String(typeof f === 'string' ? f : (f?.name || ''));
            const str = rawStr.replace(/^[🌟🎖️⚔️⚠️🔮💪🧬✨\s]+(\[.*?\])?\s*/, '').trim().toLowerCase();
            if (str === oldClean || str.startsWith(baseClean)) {
              const prefixMatch = rawStr.match(/^([🌟🎖️⚔️⚠️🔮💪🧬✨\s]+(\[.*?\])?\s*)/);
              const prefix = prefixMatch ? prefixMatch[1] : '';
              const updatedName = `${prefix}${newFullName}`;
              if (typeof f === 'string') {
                row.feats[i] = updatedName;
              } else if (f && typeof f === 'object') {
                f.name = updatedName;
              }
              break;
            }
          }
        }
        if (Array.isArray(row.specialAbilities)) {
          for (let i = 0; i < row.specialAbilities.length; i++) {
            const a = row.specialAbilities[i];
            const rawStr = String(typeof a === 'string' ? a : (a?.name || ''));
            const str = rawStr.replace(/^[🌟🎖️⚔️⚠️🔮💪🧬✨\s]+(\[.*?\])?\s*/, '').trim().toLowerCase();
            if (str === oldClean || str.startsWith(baseClean)) {
              const prefixMatch = rawStr.match(/^([🌟🎖️⚔️⚠️🔮💪🧬✨\s]+(\[.*?\])?\s*)/);
              const prefix = prefixMatch ? prefixMatch[1] : '';
              const updatedName = `${prefix}${newFullName}`;
              if (typeof a === 'string') {
                row.specialAbilities[i] = updatedName;
              } else if (a && typeof a === 'object') {
                a.name = updatedName;
              }
              break;
            }
          }
        }
      }

      // 2. Update in character.feats array
      if (Array.isArray(character.feats)) {
        for (let i = 0; i < character.feats.length; i++) {
          const f = character.feats[i];
          const rawStr = String(typeof f === 'string' ? f : (f?.name || ''));
          const str = rawStr.replace(/^[🌟🎖️⚔️⚠️🔮💪🧬✨\s]+(\[.*?\])?\s*/, '').trim().toLowerCase();
          if (str === oldClean || str.startsWith(baseClean)) {
            if (typeof f === 'string') {
              character.feats[i] = newFullName;
            } else if (f && typeof f === 'object') {
              f.name = newFullName;
              f.choice = newTarget;
              f.chosenOption = newTarget;
              if (Array.isArray(f.choices) && f.choices[0]) f.choices[0].value = newTarget;
            }
            break;
          }
        }
      }
      if (Array.isArray(character.specialAbilities)) {
        for (let i = 0; i < character.specialAbilities.length; i++) {
          const a = character.specialAbilities[i];
          const rawStr = String(typeof a === 'string' ? a : (a?.name || ''));
          const str = rawStr.replace(/^[🌟🎖️⚔️⚠️🔮💪🧬✨\s]+(\[.*?\])?\s*/, '').trim().toLowerCase();
          if (str === oldClean || str.startsWith(baseClean)) {
            if (typeof a === 'string') {
              character.specialAbilities[i] = newFullName;
            } else if (a && typeof a === 'object') {
              a.name = newFullName;
              a.choice = newTarget;
              a.chosenOption = newTarget;
              if (Array.isArray(a.choices) && a.choices[0]) a.choices[0].value = newTarget;
            }
            break;
          }
        }
      }

      // 3. Update in combatPins if pinned
      ['offense_melee', 'offense_ranged', 'offense_spell', 'spell_control', 'spell_support', 'defense', 'offense'].forEach(cat => {
        (character.combatPins?.[cat] || []).forEach(p => {
          const pClean = String(p.name).replace(/^[🌟🎖️⚔️⚠️🔮💪🧬✨\s]+(\[.*?\])?\s*/, '').trim().toLowerCase();
          if (pClean === oldClean || pClean.startsWith(baseClean)) {
            p.name = newFullName;
          }
        });
      });

      // 4. Update modal state
      currentViewedFeatName = newFullName;
      window.currentFeatTargetConfig.currentTarget = newTarget;
      document.getElementById('feat-modal-title').textContent = newFullName;
      if (window.currentViewedFeatItem) {
        window.currentViewedFeatItem.name = newFullName;
      }
      updateFeatModalPinButton();

      saveStateToStorage(true);
      renderAll();

      showDiceTopToast({
        icon: '🎯',
        title: `${baseName} Updated`,
        breakdown: newTarget ? `Selected Target: ${newTarget}` : 'Target cleared.',
        total: newTarget || 'Standard'
      });
    }

    function rollAbilityTacticalDice(formula, label, mode = 'damage', actionType = '') {
      const cleanFormula = String(formula || '').trim();
      if (!cleanFormula) return;
      if (mode === 'damage' && typeof consumeActionEconomy === 'function') {
        consumeActionEconomy(actionType || 'standard', label || 'Ability Roll');
      }
      if (typeof parseAndRollDiceFormula !== 'function') {
        if (typeof executeStandardCustomFormula === 'function') executeStandardCustomFormula(cleanFormula);
        return;
      }
      const parsed = parseAndRollDiceFormula(cleanFormula);
      if (!parsed) return;

      const breakdownParts = parsed.diceGroups.map(g => `${g.notation}: [${g.rolls.join(', ')}]`);
      if (parsed.modifiers.length > 0) {
        const modSum = parsed.modifiers.reduce((a, b) => a + b, 0);
        if (modSum !== 0) breakdownParts.push(`${modSum >= 0 ? '+' : ''}${modSum}`);
      }
      const breakdownStr = breakdownParts.join(' • ');
      const rollTitle = label || `Ability Roll (${cleanFormula})`;
      const isRecharge = mode === 'recharge';
      const totalLabel = isRecharge ? `${parsed.grandTotal} ${parsed.grandTotal === 1 ? 'round' : 'rounds'}` : parsed.grandTotal;

      const dice3dList = [];
      parsed.diceGroups.forEach(g => {
        if ([4, 6, 8, 10, 12, 20, 100].includes(g.sides)) {
          g.rolls.forEach(r => {
            if (dice3dList.length < 6) dice3dList.push({ type: 'd' + g.sides, value: r });
          });
        }
      });

      const onDone = () => {
        if (typeof addDiceHistoryEntry === 'function') {
          addDiceHistoryEntry({
            title: rollTitle,
            formula: cleanFormula,
            breakdown: isRecharge ? `${breakdownStr} • Ready in ${totalLabel}` : breakdownStr,
            total: parsed.grandTotal,
            isCrit: false,
            critDamage: null,
            critInfo: isRecharge ? `• ⏳ Cooldown: ${totalLabel}` : ''
          });
        } else if (typeof showDiceTopToast === 'function') {
          showDiceTopToast({
            icon: isRecharge ? '⏳' : (typeof getFormulaDiceIconSvg === 'function' ? (getFormulaDiceIconSvg(cleanFormula, 'w-6 h-6 text-amber-400') || '⚔️') : '⚔️'),
            title: rollTitle,
            breakdown: isRecharge ? `${breakdownStr} • Ready in ${totalLabel}` : breakdownStr,
            total: totalLabel
          });
        }
      };

      if (window.Dice3D && typeof Dice3D.roll === 'function' && dice3dList.length > 0) {
        if (typeof showDiceTopToast === 'function') {
          showDiceTopToast({
            icon: isRecharge ? '⏳' : (typeof getFormulaDiceIconSvg === 'function' ? (getFormulaDiceIconSvg(cleanFormula, 'w-6 h-6 text-amber-400') || '⚔️') : '⚔️'),
            title: rollTitle,
            breakdown: `Rolling ${cleanFormula}...`,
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
    window.rollAbilityTacticalDice = rollAbilityTacticalDice;

    function showFeatDetail(featName, levelIndex = null, sourceCategory = 'feat', explicitFeatId = null) {
      const modal = document.getElementById('feat-detail-modal');
      if (!modal) return;
      currentViewedFeatName = featName;
      currentFeatSourceLevelIndex = (levelIndex !== null && levelIndex !== undefined) ? Number(levelIndex) : null;
      currentFeatSourceType = sourceCategory || 'feat';

      const cleanName = String(featName).replace(/^[🌟🎖️⚔️⚠️🔮💪🧬✨\s]+(\[.*?\])?\s*/, '').trim();
      const baseFeatName = cleanName.replace(/\s*\([^)]*\)$/, '').trim();
      const stripExSuSp = (s) => String(s || '').replace(/\s*\((?:Ex|Su|Sp)\)\s*$/i, '').trim().toLowerCase();

      // Resolve immutable class-feature ID from levelProgression row when not explicitly provided
      let rowFeatureId = explicitFeatId ? String(explicitFeatId).trim() : null;
      let rowFeatureObj = null;
      if (currentFeatSourceLevelIndex !== null && Array.isArray(character?.levelProgression) && character.levelProgression[currentFeatSourceLevelIndex]) {
        const row = character.levelProgression[currentFeatSourceLevelIndex];
        const clsName = row.className || '';
        if (clsName && typeof RuleEngine !== 'undefined' && typeof RuleEngine.getClassLevelFeatures === 'function') {
          let clsLvl = 0;
          for (let i = 0; i <= currentFeatSourceLevelIndex; i++) {
            const p = character.levelProgression[i];
            if (p && p.active !== false && String(p.className || '').toLowerCase().trim() === clsName.toLowerCase().trim()) clsLvl++;
          }
          const cFeats = RuleEngine.getClassLevelFeatures(clsName, Math.max(1, clsLvl));
          const fos = Array.isArray(cFeats?.featureObjects) ? cFeats.featureObjects : [];
          rowFeatureObj = fos.find(fo => fo && (
            (rowFeatureId && String(fo.id || '').toLowerCase() === rowFeatureId.toLowerCase()) ||
            String(fo.name || '').toLowerCase().trim() === cleanName.toLowerCase() ||
            stripExSuSp(fo.name) === stripExSuSp(cleanName)
          )) || null;
          if (!rowFeatureId && rowFeatureObj && rowFeatureObj.id) rowFeatureId = String(rowFeatureObj.id).trim();
        }
      }

      const fFromChar = (character.feats || []).find(f => {
        const n = typeof f === 'string' ? f : f.name;
        return n.toLowerCase() === featName.toLowerCase() || n.toLowerCase() === cleanName.toLowerCase();
      });
      const aFromChar = (character.specialAbilities || []).find(a => {
        const n = typeof a === 'string' ? a : a.name;
        return n.toLowerCase() === featName.toLowerCase() || n.toLowerCase() === cleanName.toLowerCase();
      });
      const fFromDb = (masterDb || []).find(m => {
        const n = m.name || '';
        return n.toLowerCase() === featName.toLowerCase() || n.toLowerCase() === cleanName.toLowerCase() || n.toLowerCase() === baseFeatName.toLowerCase();
      });
      const fFromComp = (typeof window !== 'undefined' && window.SrdCompendium && typeof window.SrdCompendium.getByName === 'function')
        ? (window.SrdCompendium.getByName(featName, 'Feat') || window.SrdCompendium.getByName(cleanName, 'Feat') || window.SrdCompendium.getByName(baseFeatName, 'Feat'))
        : null;
      let cabFromComp = null;
      if (typeof window !== 'undefined' && window.SrdCompendium) {
        const candidateId = rowFeatureId || (fFromChar && fFromChar.id) || (aFromChar && aFromChar.id) || (fFromDb && fFromDb.id) || null;
        if (candidateId && typeof window.SrdCompendium.getById === 'function') {
          const byId = window.SrdCompendium.getById(candidateId);
          if (byId && (byId.type === 'ClassAbility' || String(byId.id || '').startsWith('cab-'))) cabFromComp = byId;
        }
        if (!cabFromComp && typeof window.SrdCompendium.getByName === 'function') {
          cabFromComp = window.SrdCompendium.getByName(featName, 'ClassAbility')
            || window.SrdCompendium.getByName(cleanName, 'ClassAbility')
            || window.SrdCompendium.getByName(baseFeatName, 'ClassAbility');
        }
        if (!cabFromComp && typeof window.SrdCompendium.getAllLoaded === 'function') {
          const cleanBase = stripExSuSp(cleanName);
          const allCabs = window.SrdCompendium.getAllLoaded('ClassAbility') || [];
          cabFromComp = allCabs.find(c => {
            if (!c || !c.name) return false;
            const cn = c.name.toLowerCase().trim();
            return cn === cleanName.toLowerCase() || stripExSuSp(cn) === cleanBase;
          }) || null;
        }
      }
      let studioEntry = null;
      if (typeof CharStore !== 'undefined' && CharStore.StudioBridge && typeof CharStore.StudioBridge.resolveEntity === 'function') {
        try {
          studioEntry = CharStore.StudioBridge.resolveEntity(rowFeatureId || (fFromChar && fFromChar.id) || (aFromChar && aFromChar.id) || cleanName) || null;
        } catch (_) { studioEntry = null; }
      }
      const customEntry = Array.isArray(character?.customEntries)
        ? character.customEntries.find(e => e && (
            (e.id && ((fFromChar && e.id === fFromChar.id) || (aFromChar && e.id === aFromChar.id)))
            || String(e.name || '').toLowerCase() === cleanName.toLowerCase()
            || stripExSuSp(e.name) === stripExSuSp(cleanName)
          ))
        : null;
      const title = cleanName || featName;
      let source = 'D&D 3.5e Core Rules';
      let category = (sourceCategory === 'ability') ? 'Special Ability' : 'Feat / Ability';
      let benefit = 'This feat or special ability modifies your character rules.';
      let notes = '';

      if (cabFromComp) {
        source = cabFromComp.source || source;
        category = cabFromComp.category || 'Class Ability';
        benefit = cabFromComp.shortDescription || cabFromComp.benefit || cabFromComp.description || (cabFromComp.text && cabFromComp.text.summary) || benefit;
      }
      if (fFromComp) {
        source = fFromComp.source || source;
        category = fFromComp.category || category;
        benefit = fFromComp.shortDescription || fFromComp.benefit || fFromComp.description || benefit;
        if (fFromComp.prerequisites && fFromComp.prerequisites !== '-') notes = `Prerequisite: ${fFromComp.prerequisites}`;
      }
      if (studioEntry) {
        source = studioEntry.source || source;
        category = studioEntry.category || category;
        benefit = studioEntry.shortDescription || studioEntry.benefit || studioEntry.description || (studioEntry.text && studioEntry.text.summary) || benefit;
      }
      if (customEntry) {
        source = customEntry.source || source;
        category = customEntry.category || category;
        benefit = customEntry.shortDescription || customEntry.benefit || customEntry.description || (customEntry.text && customEntry.text.summary) || benefit;
      }

      if (fFromChar && typeof fFromChar === 'object') {
        source = fFromChar.source || source;
        category = fFromChar.category || category;
        benefit = fFromChar.benefit || fFromChar.desc || benefit;
      } else if (aFromChar && typeof aFromChar === 'object') {
        source = aFromChar.source || source;
        category = aFromChar.category || 'Special Ability';
        benefit = aFromChar.benefit || aFromChar.desc || benefit;
      }

      if (fFromDb) {
        source = fFromDb.source || (fFromDb.sourceBook ? `${fFromDb.sourceBook} p. ${fFromDb.sourcePage || '-'}` : source);
        category = fFromDb.type || category;
        benefit = fFromDb.benefit || fFromDb.description || benefit;
        notes = fFromDb.notes || (fFromDb.prereq && fFromDb.prereq !== '-' ? `Prerequisite: ${fFromDb.prereq}` : notes);
      }

      // Also resolve class feature summaries from getAvailableClassDefs()
      if (typeof getAvailableClassDefs === 'function') {
        const allClassDefs = getAvailableClassDefs();
        const lowerClean = cleanName.toLowerCase();
        for (const [cName, cDef] of Object.entries(allClassDefs)) {
          if (cDef && cDef.features) {
            for (const [cLvl, fList] of Object.entries(cDef.features)) {
              if (!Array.isArray(fList)) continue;
              const match = fList.find(f => {
                const n = (typeof f === 'string' ? f : (f?.name || '')).toLowerCase().trim();
                return n === lowerClean || n.includes(lowerClean) || lowerClean.includes(n);
              });
              if (match) {
                source = cDef.source ? `${cDef.source} (${cName} Level ${cLvl})` : `${cName} Level ${cLvl}`;
                category = (typeof match === 'object' && match.category) ? match.category : 'Class Feature';
                if (typeof match === 'object' && match.summary) {
                  benefit = match.summary;
                }
                break;
              }
            }
          }
        }
      }

      document.getElementById('feat-modal-title').textContent = title;
      document.getElementById('feat-modal-source').textContent = '📚 ' + source;
      document.getElementById('feat-modal-category').textContent = category;
      const benefitEl = document.getElementById('feat-modal-benefit');
      if (benefitEl) benefitEl.textContent = benefit;

      // Merge V3 tactical ability fields (effects, save, dcFormula, range, recharge, rechargeDice)
      let mergedEntry = Object.assign(
        {},
        (typeof cabFromComp === 'object' && cabFromComp) ? cabFromComp : {},
        (typeof fFromComp === 'object' && fFromComp) ? fFromComp : {},
        (typeof studioEntry === 'object' && studioEntry) ? studioEntry : {},
        (typeof customEntry === 'object' && customEntry) ? customEntry : {},
        (typeof fFromChar === 'object' && fFromChar) ? fFromChar : {},
        (typeof aFromChar === 'object' && aFromChar) ? aFromChar : {},
        (typeof fFromDb === 'object' && fFromDb) ? fFromDb : {}
      );
      if (mergedEntry.schemaVersion !== 3 && typeof window !== 'undefined' && window.SchemaMigrator && typeof window.SchemaMigrator.migrateEntryToV3 === 'function') {
        mergedEntry = window.SchemaMigrator.migrateEntryToV3(mergedEntry);
      }
      const getMergedRollEffects = (ent) => (Array.isArray(ent?.effects) ? ent.effects : []).filter(e => e && e.type === 'roll' && (!e.kind || String(e.kind).toLowerCase() === 'damage'));
      if (!mergedEntry.dcFormula && !mergedEntry.recharge && getMergedRollEffects(mergedEntry).length === 0) {
        if (typeof window !== 'undefined' && window.RuleMaster && typeof window.RuleMaster.parseStructuredAbilityStatBlock === 'function') {
          const parsedOnFly = window.RuleMaster.parseStructuredAbilityStatBlock(title, benefit, category);
          if (parsedOnFly) {
            const migratedParsed = (typeof window.SchemaMigrator?.migrateEntryToV3 === 'function')
              ? window.SchemaMigrator.migrateEntryToV3(parsedOnFly)
              : parsedOnFly;
            mergedEntry = Object.assign({}, migratedParsed, mergedEntry);
            if (!Array.isArray(mergedEntry.effects) || mergedEntry.effects.length === 0) {
              mergedEntry.effects = Array.isArray(migratedParsed.effects) ? migratedParsed.effects : [];
            }
          }
        }
      }

      let tacticalEl = document.getElementById('feat-modal-tactical-actions');
      if (!tacticalEl && benefitEl && benefitEl.parentNode) {
        tacticalEl = document.createElement('div');
        tacticalEl.id = 'feat-modal-tactical-actions';
        tacticalEl.className = 'mt-3 pt-2.5 border-t border-slate-800/80 space-y-2 hidden';
        benefitEl.parentNode.insertBefore(tacticalEl, benefitEl.nextSibling);
      }

      if (tacticalEl) {
        const rollEffects = getMergedRollEffects(mergedEntry);
        const hasDmg = rollEffects.length > 0;
        const hasSave = Boolean(mergedEntry.save || mergedEntry.dcFormula);
        const hasRange = Boolean(mergedEntry.range);
        const hasRecharge = Boolean(mergedEntry.recharge || mergedEntry.rechargeDice);
        const hasV3Effects = Array.isArray(mergedEntry.effects) && mergedEntry.effects.length > 0;

        if (hasDmg || hasSave || hasRange || hasRecharge || hasV3Effects) {
          const escHtml = (typeof UI !== 'undefined' && typeof UI.escapeHtml === 'function') ? UI.escapeHtml : safeEscapeHtml;
          const badgesHtml = [];
          if (hasV3Effects) {
            const v3TargetMap = {
              'ac.total': 'AC', 'ac.touch': 'Touch AC', 'ac.flatFooted': 'Flat-Footed AC',
              'ac.armor': 'Armor AC', 'ac.shield': 'Shield AC', 'ac.shieldBonus': 'Shield AC',
              'ac.natural': 'Natural Armor AC', 'ac.deflection': 'Deflection AC', 'ac.dodge': 'Dodge AC',
              'save.all': 'All Saves', 'save.fort': 'Fortitude Save', 'save.ref': 'Reflex Save', 'save.will': 'Will Save',
              'atk.all': 'Attack Rolls', 'atk.melee': 'Melee Attack', 'atk.ranged': 'Ranged Attack',
              'dmg.all': 'Damage', 'dmg.melee': 'Melee Damage', 'initiative': 'Initiative', 'grapple': 'Grapple'
            };
            const v3CondMap = {
              notFlatFooted: 'When Not Flat-Footed',
              wieldingChosenShield: 'When Wielding Chosen Shield',
              wieldingChosenWeapon: 'When Wielding Chosen Weapon',
              wieldingTwoWeapons: 'When Two-Weapon / Double Weapon Fighting',
              vsAoOFromMovement: 'vs. AoO from Movement'
            };
            const v3FlagMap = {
              babEqualsLevel: 'BAB Equals Character Level',
              shieldToTouchAc: 'Shield Bonus Applies to Touch AC',
              conToWillSave: 'Use CON Modifier for Will Saves',
              weaponFinesse: 'Weapon Finesse (DEX to Melee Attack)',
              shadowBlade: 'Shadow Blade (+DEX to Shadow Hand Damage)',
              monkeyGrip: 'Monkey Grip (Wield Larger Weapons at -2)',
              tacticalSlider: 'Enable Tactical Combat Slider'
            };
            const humanizeV3Formula = (rawF) => {
              let s = String(rawF || '').trim();
              if (/^min\(\s*@([a-z]+)Level\s*,\s*max\(\s*0\s*,\s*@([a-z]{3})Mod\s*\)\s*\)$/i.test(s)) {
                const m = s.match(/^min\(\s*@([a-z]+)Level\s*,\s*max\(\s*0\s*,\s*@([a-z]{3})Mod\s*\)\s*\)$/i);
                const clsCap = m[1].charAt(0).toUpperCase() + m[1].slice(1);
                return `+${m[2].toUpperCase()} (max ${clsCap} Lvl)`;
              }
              if (/^max\(\s*0\s*,\s*@([a-z]{3})Mod\s*\)$/i.test(s)) {
                const m = s.match(/^max\(\s*0\s*,\s*@([a-z]{3})Mod\s*\)$/i);
                return `+${m[1].toUpperCase()} Mod`;
              }
              s = s.replace(/@([a-z]{3})Mod\b/gi, (_, ab) => ab.toUpperCase())
                   .replace(/@([a-z]+)Level\b/gi, (_, cl) => `${cl.charAt(0).toUpperCase() + cl.slice(1)} Lvl`)
                   .replace(/@cl\b/gi, 'CL')
                   .replace(/@level\b/gi, 'Lvl');
              return /^[+-]/.test(s) ? s : `+${s}`;
            };
            const formatV3Leaf = (ef) => {
              if (!ef || typeof ef !== 'object') return '';
              if (ef.summary) return String(ef.summary);
              if (ef.type === 'stat') {
                const tgts = (Array.isArray(ef.targets) ? ef.targets : (ef.target ? [ef.target] : []))
                  .map(t => v3TargetMap[t] || t).join(', ');
                let valStr = '';
                if (ef.formula) {
                  valStr = humanizeV3Formula(ef.formula);
                } else if (ef.value !== undefined && ef.value !== null) {
                  const n = Number(ef.value);
                  valStr = isNaN(n) ? String(ef.value) : `${n >= 0 ? '+' : ''}${n}`;
                }
                const bt = (ef.btype || ef.bonusType || '').trim();
                const btStr = (bt && bt.toLowerCase() !== 'untyped') ? ` ${bt}` : '';
                const condStr = (typeof ef.condition === 'string' && ef.condition.trim()) ? ` (${ef.condition.trim()})` : '';
                return `${valStr}${btStr} → ${tgts || 'Stat'}${condStr}`.trim();
              }
              if (ef.type === 'effect') {
                const fk = ef.flag || ef.ruleFlag;
                if (fk) return v3FlagMap[fk] || fk;
                return ef.text || ef.effectKind || 'Rule Effect';
              }
              if (ef.type === 'defense') return ef.mode ? `${ef.mode}${ef.what ? ': ' + ef.what : ''}${ef.value ? ' ' + ef.value : ''}` : 'Defense';
              if (ef.type === 'roll') return `${ef.count || 1}${ef.die || 'd6'} ${ef.dmgType || 'Damage'}`.trim();
              if (ef.type === 'attack') return ef.text || ef.attackMode || 'Attack Mod';
              return ef.text || ef.type || '';
            };
            const formatV3Block = (ef) => {
              if (!ef || typeof ef !== 'object') return [];
              if (ef.type === 'when' && Array.isArray(ef.branches)) {
                const out = [];
                ef.branches.forEach(br => {
                  if (!br) return;
                  const rawCond = br.when || br.condition || br.condText || br.condKind || '';
                  const condKey = (typeof rawCond === 'string') ? rawCond : (rawCond.condition || rawCond.flag || '');
                  const condLbl = v3CondMap[br.condText] || v3CondMap[condKey] || v3CondMap[br.condKind] || br.condText || condKey || 'Conditional';
                  const kids = Array.isArray(br.effects || br.kids) ? (br.effects || br.kids) : [];
                  const kidTexts = kids.map(formatV3Leaf).filter(Boolean);
                  if (kidTexts.length > 0) {
                    kidTexts.forEach(kt => out.push({ icon: /shield|ac/i.test(kt + condLbl) ? '🛡️' : '⚡', text: `${condLbl}: ${kt}` }));
                  } else if (condLbl) {
                    out.push({ icon: '⚡', text: condLbl });
                  }
                });
                return out;
              }
              const leaf = formatV3Leaf(ef);
              if (!leaf) return [];
              return [{ icon: /shield|ac|defense/i.test(leaf) ? '🛡️' : '✨', text: leaf }];
            };
            mergedEntry.effects.forEach(ef => {
              formatV3Block(ef).forEach(pill => {
                badgesHtml.push(`<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-950/80 text-emerald-200 border border-emerald-700/60">${pill.icon} ${escHtml(pill.text)}</span>`);
              });
            });
          }
          if (hasSave) {
            const dcEval = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.evaluateAbilitySaveDc === 'function')
              ? RuleEngine.evaluateAbilitySaveDc(Object.assign({}, mergedEntry, { benefit }), typeof character !== 'undefined' ? character : null)
              : null;
            const saveLabel = mergedEntry.save || 'Saving Throw';
            if (dcEval) {
              badgesHtml.push(`<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-amber-950/80 text-amber-200 border border-amber-700/60">🛡️ Save: ${safeEscapeHtml(saveLabel)} — <strong class="text-amber-300 font-mono">DC ${dcEval.dc}</strong> <span class="text-[10px] text-amber-400/80 font-mono">[${safeEscapeHtml(dcEval.breakdown)}]</span></span>`);
            } else {
              badgesHtml.push(`<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-amber-950/80 text-amber-200 border border-amber-700/60">🛡️ Save: ${safeEscapeHtml(saveLabel)}</span>`);
            }
          }
          if (hasRange) {
            badgesHtml.push(`<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-sky-950/80 text-sky-200 border border-sky-700/60">📏 Range: ${safeEscapeHtml(mergedEntry.range)}</span>`);
          }
          if (hasRecharge) {
            badgesHtml.push(`<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-purple-950/80 text-purple-200 border border-purple-700/60">⏳ Recharge: ${safeEscapeHtml(mergedEntry.recharge || (mergedEntry.rechargeDice + ' rounds'))}</span>`);
          }

          const buttonsHtml = [];
          const safeAction = String(
            (fFromDb && (fFromDb.action || fFromDb.actionType)) ||
            mergedEntry.action ||
            mergedEntry.actionType ||
            'standard'
          );
          if (hasDmg) {
            rollEffects.forEach(dp => {
              const dpDice = dp && (dp.dice || (dp.count && dp.die ? `${dp.count}${dp.die}` : (dp.die ? `1${dp.die}` : '')));
              if (!dpDice) return;
              const bonusNum = Number(dp.bonus || 0);
              const formula = `${dpDice}${bonusNum ? (bonusNum > 0 ? '+' + bonusNum : bonusNum) : ''}`;
              const dmgType = dp.dmgType || dp.damageType || dp.typeLabel || 'Damage';
              const safeFormula = escape(formula);
              const safeLabel = escape(`${title} (${dmgType} Damage)`);
              buttonsHtml.push(`
                <button type="button" data-action="spells:roll-ability-tactical-dice" data-formula="${safeFormula}" data-label="${safeLabel}" data-mode="damage" data-action-type="${escape(safeAction)}" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-rose-950/90 hover:bg-rose-800 text-rose-100 border border-rose-600/70 shadow transition active:scale-95 cursor-pointer">
                  <span>⚔️</span>
                  <span>Roll ${safeEscapeHtml(formula)} ${safeEscapeHtml(dmgType)}</span>
                </button>
              `);
            });
          }
          if (mergedEntry.rechargeDice) {
            const safeRFormula = escape(String(mergedEntry.rechargeDice));
            const safeRLabel = escape(`${title} — Recharge Cooldown`);
            buttonsHtml.push(`
              <button type="button" data-action="spells:roll-ability-tactical-dice" data-formula="${safeRFormula}" data-label="${safeRLabel}" data-mode="recharge" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-indigo-950/90 border border-indigo-600/70 shadow transition active:scale-95 cursor-pointer">
                <span>⏳</span>
                <span>Roll Recharge (${safeEscapeHtml(mergedEntry.rechargeDice)} rounds)</span>
              </button>
            `);
          }

          tacticalEl.innerHTML = `
            ${badgesHtml.length > 0 ? `<div class="flex flex-wrap gap-1.5">${badgesHtml.join('')}</div>` : ''}
            ${buttonsHtml.length > 0 ? `<div class="flex flex-wrap gap-2 pt-1">${buttonsHtml.join('')}</div>` : ''}
          `;
          tacticalEl.classList.remove('hidden');
        } else {
          tacticalEl.innerHTML = '';
          tacticalEl.classList.add('hidden');
        }
      }
      
      const notesContainer = document.getElementById('feat-modal-notes-container');
      if (notes) {
        notesContainer.classList.remove('hidden');
        document.getElementById('feat-modal-notes').textContent = notes;
      } else {
        notesContainer.classList.add('hidden');
      }

      const lvlSourceBadge = document.getElementById('feat-modal-level-source');
      const btnRemoveText = document.getElementById('btn-remove-feat-text');
      if (currentFeatSourceLevelIndex !== null && character.levelProgression && character.levelProgression[currentFeatSourceLevelIndex]) {
        const row = character.levelProgression[currentFeatSourceLevelIndex];
        if (lvlSourceBadge) {
          lvlSourceBadge.textContent = `Level ${row.level || (currentFeatSourceLevelIndex + 1)} (${row.className || 'Class'}) Record`;
          lvlSourceBadge.classList.remove('hidden');
        }
        if (btnRemoveText) {
          btnRemoveText.textContent = 'Remove from This Level';
        }
      } else {
        if (lvlSourceBadge) lvlSourceBadge.classList.add('hidden');
        if (btnRemoveText) btnRemoveText.textContent = 'Remove from Character';
      }

      // Resolve canonical ID & check character.customEntries Copy-on-Write override
      const resolvedFeatId = fFromDb?.id || fFromComp?.id || cabFromComp?.id
        || (fFromChar && typeof fFromChar === 'object' ? fFromChar.id : null)
        || (aFromChar && typeof aFromChar === 'object' ? aFromChar.id : null)
        || ('feat-' + cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''));
      const customEntries = character?.customEntries && typeof character.customEntries === 'object' ? character.customEntries : null;
      const overrideKey = (resolvedFeatId && customEntries && customEntries[resolvedFeatId]) ? resolvedFeatId : null;
      let featCustomKind = null;
      if (overrideKey) {
        const featBridge = window.CharStore && window.CharStore.StudioBridge;
        const featRes = (featBridge && typeof featBridge.resolveEntity === 'function')
          ? featBridge.resolveEntity({ kind: 'feat', id: overrideKey, name: cleanName })
          : null;
        featCustomKind = featRes ? featRes.customKind : 'override';
      }
      const isFeatOverridden = featCustomKind === 'override' || featCustomKind === 'homebrew';
      if (isFeatOverridden) {
        const ov = customEntries[overrideKey];
        if (ov.benefit || ov.description || ov.shortDescription) {
          benefit = ov.benefit || ov.description || ov.shortDescription;
          const benefitEl = document.getElementById('feat-modal-benefit');
          if (benefitEl) benefitEl.textContent = benefit;
        }
        if (ov.source) {
          source = ov.source;
          const sourceEl = document.getElementById('feat-modal-source');
          if (sourceEl) sourceEl.textContent = source;
        }
      }

      // Configure Pin button state for this viewed feat
      window.currentViewedFeatItem = {
        id: overrideKey || resolvedFeatId,
        name: title,
        type: category || 'Feat',
        action: 'Standard',
        desc: benefit,
        badge: category || 'Feat',
        levelIndex: currentFeatSourceLevelIndex,
        sourceCategory: currentFeatSourceType
      };
      updateFeatModalPinButton();

      // Inject Rule Crafter footer actions into #feat-detail-modal footer
      const removeFeatBtn = document.getElementById('btn-remove-feat-from-char');
      const featFooterEl = removeFeatBtn ? removeFeatBtn.parentElement : null;
      if (featFooterEl) {
        featFooterEl.classList.add('flex-wrap', 'gap-2');
        let crafterWrap = document.getElementById('feat-crafter-footer-actions');
        if (!crafterWrap) {
          crafterWrap = document.createElement('div');
          crafterWrap.id = 'feat-crafter-footer-actions';
          crafterWrap.className = 'flex flex-wrap items-center gap-1.5';
          crafterWrap.innerHTML = `
            <button id="btn-crafter-edit-feat" type="button" data-action="crafter:edit-viewed-feat" class="h-8 px-2.5 rounded-lg bg-indigo-950 hover:bg-indigo-600 text-indigo-200 hover:text-white border border-indigo-500/70 text-xs font-bold transition inline-flex items-center gap-1 cursor-pointer">
              <span>⚒️</span>
              <span>Edit in Rule Crafter</span>
            </button>
            <button id="btn-crafter-reset-feat" type="button" data-action="crafter:reset-viewed-feat" class="hidden h-8 px-2.5 rounded-lg bg-amber-950 hover:bg-amber-800 text-amber-200 hover:text-white border border-amber-600/70 text-xs font-bold transition inline-flex items-center gap-1 cursor-pointer">
              <span>↺</span>
              <span>Reset to Official SRD</span>
            </button>
          `;
          featFooterEl.insertBefore(crafterWrap, featFooterEl.lastElementChild || null);
        }
        const resetCrafterBtn = document.getElementById('btn-crafter-reset-feat');
        if (resetCrafterBtn) {
          const resetLabelEl = resetCrafterBtn.lastElementChild;
          if (resetLabelEl) resetLabelEl.textContent = featCustomKind === 'homebrew' ? 'Delete Homebrew' : 'Reset to Official SRD';
          if (isFeatOverridden) resetCrafterBtn.classList.remove('hidden');
          else resetCrafterBtn.classList.add('hidden');
        }
      }

      // Setup dynamic target configuration (Weapon Focus, Spell Focus, Skill Focus)
      setupFeatTargetSelector(title);

      modal.classList.remove('hidden');
    }

    function closeFeatDetailModal() {
      const modal = document.getElementById('feat-detail-modal');
      if (modal) modal.classList.add('hidden');
      currentViewedFeatName = null;
      currentFeatSourceLevelIndex = null;
      window.currentViewedFeatItem = null;
      window.currentFeatTargetConfig = null;
    }

    async function removeCurrentViewedFeat() {
      if (!currentViewedFeatName) return;
      const target = currentViewedFeatName.toLowerCase().trim();
      const cleanTarget = target.replace(/^[🌟🎖️⚔️⚠️🔮💪🧬✨\s]+(\[.*?\])?\s*/, '').trim();

      if (currentFeatSourceLevelIndex !== null && character.levelProgression && character.levelProgression[currentFeatSourceLevelIndex]) {
        const sourceLevelIndex = currentFeatSourceLevelIndex;
        const row = character.levelProgression[currentFeatSourceLevelIndex];
        if (!(await DnDUI.confirm(`Are you sure you want to remove "${cleanTarget || currentViewedFeatName}" from Level ${row.level || (currentFeatSourceLevelIndex + 1)}?`, { tone: 'danger' }))) return;
        // The level row may have been replaced while the dialog was open; only edit the row the player confirmed.
        if (!character.levelProgression || character.levelProgression[sourceLevelIndex] !== row) return;

        if (Array.isArray(row.feats)) {
          row.feats = row.feats.filter(f => {
            const s = String(typeof f === 'string' ? f : f.name).replace(/^[🌟🎖️⚔️⚠️🔮💪🧬✨\s]+(\[.*?\])?\s*/, '').toLowerCase().trim();
            return s !== cleanTarget && s !== target;
          });
        }
        if (Array.isArray(row.specialAbilities)) {
          row.specialAbilities = row.specialAbilities.filter(a => {
            const s = String(typeof a === 'string' ? a : a.name).replace(/^[🌟🎖️⚔️⚠️🔮💪🧬✨\s]+(\[.*?\])?\s*/, '').toLowerCase().trim();
            return s !== cleanTarget && s !== target;
          });
          if (row.specialAbilities.length === 0) {
            row._abilitiesManuallyCleared = true;
          }
        }

        const stillInAnyLevel = (character.levelProgression || []).some(r => {
          const inF = (r.feats || []).some(f => String(typeof f === 'string' ? f : f.name).replace(/^[🌟🎖️⚔️⚠️🔮💪🧬✨\s]+(\[.*?\])?\s*/, '').toLowerCase().trim() === cleanTarget);
          const inA = (r.specialAbilities || []).some(a => String(typeof a === 'string' ? a : a.name).replace(/^[🌟🎖️⚔️⚠️🔮💪🧬✨\s]+(\[.*?\])?\s*/, '').toLowerCase().trim() === cleanTarget);
          return inF || inA;
        });

        if (!stillInAnyLevel) {
          if (Array.isArray(character.feats)) {
            character.feats = character.feats.filter(f => {
              const s = String(typeof f === 'string' ? f : f.name).replace(/^[🌟🎖️⚔️⚠️🔮💪🧬✨\s]+(\[.*?\])?\s*/, '').toLowerCase().trim();
              return s !== cleanTarget && s !== target;
            });
          }
          if (Array.isArray(character.specialAbilities)) {
            character.specialAbilities = character.specialAbilities.filter(a => {
              const s = String(typeof a === 'string' ? a : a.name).replace(/^[🌟🎖️⚔️⚠️🔮💪🧬✨\s]+(\[.*?\])?\s*/, '').toLowerCase().trim();
              return s !== cleanTarget && s !== target;
            });
          }
        }

        closeFeatDetailModal();
        recalculateCharacterClassSummary();
        saveStateToStorage(true);
        renderLevelProgression();
        renderAll();
        return;
      }

      if (!(await DnDUI.confirm(`Are you sure you want to remove "${cleanTarget || currentViewedFeatName}" from your character?`, { tone: 'danger' }))) return;
      if (Array.isArray(character.feats)) {
        character.feats = character.feats.filter(f => {
          const s = String(typeof f === 'string' ? f : f.name).replace(/^[🌟🎖️⚔️⚠️🔮💪🧬✨\s]+(\[.*?\])?\s*/, '').toLowerCase().trim();
          return s !== cleanTarget && s !== target;
        });
      }
      if (Array.isArray(character.specialAbilities)) {
        character.specialAbilities = character.specialAbilities.filter(a => {
          const s = String(typeof a === 'string' ? a : a.name).replace(/^[🌟🎖️⚔️⚠️🔮💪🧬✨\s]+(\[.*?\])?\s*/, '').toLowerCase().trim();
          return s !== cleanTarget && s !== target;
        });
      }
      closeFeatDetailModal();
      recalculateCharacterClassSummary();
      saveStateToStorage(true);
      renderLevelProgression();
      renderAll();
    }

    // =========================================================================
    // 5 SUBSYSTEM COCKPITS (Psionics, Incarnum, Pact Magic, Shadow, Truenaming)
    // =========================================================================
    const SUBSYSTEM_PICKER_META = {
      psionics: { srdType: 'Power', title: 'Psionic Powers Compendium', btnLabel: '+ Add Power', icon: '🧠', badgeClass: 'bg-cyan-950 text-cyan-300 border-cyan-700', borderClass: 'border-cyan-500/60' },
      incarnum: { srdType: 'Soulmeld', title: 'Incarnum Soulmelds Compendium', btnLabel: '+ Shape Soulmeld', icon: '💠', badgeClass: 'bg-emerald-950 text-emerald-300 border-emerald-700', borderClass: 'border-emerald-500/60' },
      pact: { srdType: 'Vestige', title: 'Tome of Magic Vestiges Compendium', btnLabel: '+ Bind Vestige', icon: '🕯️', badgeClass: 'bg-purple-950 text-purple-300 border-purple-700', borderClass: 'border-purple-500/60' },
      shadow: { srdType: 'Mystery', title: 'Shadow Magic Mysteries Compendium', btnLabel: '+ Learn Mystery', icon: '🌑', badgeClass: 'bg-indigo-950 text-indigo-300 border-indigo-700', borderClass: 'border-indigo-500/60' },
      truenaming: { srdType: 'Utterance', title: 'Truenaming Utterances Compendium', btnLabel: '+ Learn Utterance', icon: '📜', badgeClass: 'bg-teal-950 text-teal-300 border-teal-700', borderClass: 'border-teal-500/60' }
    };

    const CHAKRA_BIND_SLOTS = ['None', 'Crown', 'Feet', 'Hands', 'Arms', 'Brow', 'Shoulders', 'Throat', 'Waist', 'Heart', 'Soul', 'Totem'];

    function countClassLevelsMatching(char, keywords) {
      if (!char || !Array.isArray(keywords) || keywords.length === 0) return 0;
      let count = 0;
      if (Array.isArray(char.levelProgression) && char.levelProgression.length > 0) {
        char.levelProgression.filter(p => p && p.active !== false).forEach(p => {
          const cn = String(p.className || p.class || p.name || '').toLowerCase();
          if (keywords.some(k => cn.includes(k))) count += 1;
        });
      }
      if (count === 0 && Array.isArray(char.classes)) {
        char.classes.forEach(c => {
          const cn = String(typeof c === 'string' ? c : (c?.name || c?.className || '')).toLowerCase();
          if (keywords.some(k => cn.includes(k))) count += (typeof c === 'object' ? (Number(c.level) || 1) : 1);
        });
      }
      return count;
    }

    function getSkillTotalByName(char, targetName) {
      const target = String(targetName || '').toLowerCase();
      const skills = Array.isArray(char?.skills) ? char.skills : [];
      const row = skills.find(s => String(s?.name || '').toLowerCase() === target);
      if (!row) return 0;
      if (typeof row.total === 'number') return row.total;
      const ranks = Number(row.ranks) || 0;
      const misc = Number(row.misc) || 0;
      const statKey = String(row.stat || 'int').toLowerCase();
      const score = Number(char?.abilities?.[statKey]) || 10;
      const mod = Math.floor((score - 10) / 2);
      return ranks + mod + misc;
    }

    function getSubsystemSnapshot(discipline, char = character, sheet = null) {
      const s = sheet || getCharacterSheetSnapshot();
      const fromEngine = s?.subsystems?.[discipline];
      const totalLevel = (s?.subsystems && typeof s.subsystems.totalLevel === 'number')
        ? s.subsystems.totalLevel
        : computeLocalTotalLevel(char);
      const { featNames } = collectCharacterClassAndFeatNames(char);

      if (discipline === 'psionics') {
        const rawPsi = char?.psionics || {};
        const powers = Array.isArray(rawPsi.powers) ? rawPsi.powers : (Array.isArray(char?.powers) ? char.powers : []);
        const mlClassLvls = countClassLevelsMatching(char, SUBSYSTEM_CLASS_MAP.psionics);
        const hasTalentFeat = featNames.some(f => f.includes('wild talent') || f.includes('hidden talent') || f.includes('psionic talent'));
        const ml = fromEngine?.manifesterLevel ?? (mlClassLvls > 0 ? mlClassLvls : (hasTalentFeat ? 1 : 0));
        const ppTable = [0, 2, 6, 11, 17, 25, 35, 46, 58, 72, 88, 106, 126, 147, 170, 195, 221, 250, 280, 311, 343];
        const basePP = fromEngine?.basePP ?? (mlClassLvls > 0 ? (ppTable[Math.min(20, mlClassLvls)] || 0) : (hasTalentFeat ? 2 : 0));
        const intMod = Math.floor(((Number(char?.abilities?.int) || 10) - 10) / 2);
        const bonusPP = fromEngine?.bonusPP ?? (ml >= 1 && intMod > 0 ? Math.floor((intMod * ml) / 2) : 0);
        const maxPP = fromEngine?.maxPP ?? Math.max(Number(rawPsi.maxPP) || 0, basePP + bonusPP);
        const currentPP = rawPsi.currentPP !== undefined ? Math.max(0, Math.min(maxPP, Number(rawPsi.currentPP) || 0)) : (fromEngine?.currentPP ?? maxPP);
        return { manifesterLevel: ml, basePP, bonusPP, maxPP, currentPP, powers };
      }

      if (discipline === 'incarnum') {
        const rawInc = char?.incarnum || {};
        const soulmelds = Array.isArray(rawInc.soulmelds) ? rawInc.soulmelds : (Array.isArray(char?.soulmelds) ? char.soulmelds : []);
        const meldLvls = countClassLevelsMatching(char, SUBSYSTEM_CLASS_MAP.incarnum);
        const meldshaperLevel = fromEngine?.meldshaperLevel ?? meldLvls;
        const essentiaCapacity = fromEngine?.essentiaCapacity ?? (totalLevel >= 18 ? 4 : totalLevel >= 12 ? 3 : totalLevel >= 6 ? 2 : 1);
        const bonusEssentiaCount = featNames.filter(f => f.includes('bonus essentia')).length;
        const isAzurin = String(char?.race || '').toLowerCase().includes('azurin');
        const fallbackPool = meldLvls + (isAzurin ? 1 : 0) + (bonusEssentiaCount * (meldLvls > 0 ? 2 : 1));
        const essentiaPool = fromEngine?.essentiaPool ?? Math.max(Number(rawInc.essentiaPool) || 0, fallbackPool);
        const investedEssentia = fromEngine?.investedEssentia ?? soulmelds.reduce((sum, sm) => sum + (Number(sm?.investedEssentia) || 0), 0);
        const availableEssentia = fromEngine?.availableEssentia ?? Math.max(0, essentiaPool - investedEssentia);
        const maxSoulmelds = fromEngine?.maxSoulmelds ?? (meldLvls > 0 ? Math.min(9, 2 + Math.floor(meldLvls / 3)) : (featNames.filter(f => f.includes('shape soulmeld')).length));
        const openChakraCount = featNames.filter(f => f.includes('open least chakra') || f.includes('open lesser chakra') || f.includes('open greater chakra')).length;
        const maxChakraBinds = fromEngine?.maxChakraBinds ?? ((meldLvls >= 2 ? 1 + Math.floor((meldLvls - 2) / 4) : 0) + openChakraCount);
        return { meldshaperLevel, essentiaPool, essentiaCapacity, investedEssentia, availableEssentia, maxSoulmelds, maxChakraBinds, soulmelds };
      }

      if (discipline === 'pact') {
        const rawPact = char?.pactMagic || {};
        const vestiges = Array.isArray(rawPact.vestiges) ? rawPact.vestiges : (Array.isArray(char?.vestiges) ? char.vestiges : []);
        const binderLvls = countClassLevelsMatching(char, SUBSYSTEM_CLASS_MAP.pact);
        const hasBindFeat = featNames.some(f => f.includes('bind vestige'));
        const ebl = fromEngine?.effectiveBinderLevel ?? (binderLvls > 0 ? binderLvls : (hasBindFeat ? Math.max(1, Math.floor(totalLevel / 2)) : 0));
        const maxVestiges = fromEngine?.maxVestiges ?? (ebl >= 20 ? 4 : ebl >= 14 ? 3 : ebl >= 8 ? 2 : ((ebl >= 1 || hasBindFeat) ? 1 : 0));
        const maxVestigeLevel = fromEngine?.maxVestigeLevel ?? (ebl >= 17 ? 8 : ebl >= 15 ? 7 : ebl >= 12 ? 6 : ebl >= 10 ? 5 : ebl >= 7 ? 4 : ebl >= 5 ? 3 : ebl >= 3 ? 2 : (ebl >= 1 ? 1 : 0));
        return { binderLevel: binderLvls, effectiveBinderLevel: ebl, maxVestiges, maxVestigeLevel, vestiges };
      }

      if (discipline === 'shadow') {
        const rawShadow = char?.shadowMagic || {};
        const rawMysteries = Array.isArray(rawShadow.mysteries) ? rawShadow.mysteries : (Array.isArray(char?.mysteries) ? char.mysteries : []);
        const engineMysteries = Array.isArray(fromEngine?.mysteries) ? fromEngine.mysteries : [];
        const mysteries = rawMysteries.map((m, idx) => {
          const engM = engineMysteries[idx];
          if (!m || typeof m !== 'object' || !engM) return m;
          return Object.assign({}, m, {
            tier: engM.tier || m.tier,
            castType: engM.castType || m.castType || 'Spell',
            isAtWill: Boolean(engM.isAtWill),
            dailyMax: Number(engM.dailyMax ?? engM.usesPerDay ?? m.dailyMax) || 1
          });
        });
        const casterLevel = fromEngine?.casterLevel ?? countClassLevelsMatching(char, SUBSYSTEM_CLASS_MAP.shadow);
        return { casterLevel, mysteries };
      }

      if (discipline === 'truenaming') {
        const rawTn = char?.truenaming || {};
        const utterances = Array.isArray(rawTn.utterances) ? rawTn.utterances : (Array.isArray(char?.utterances) ? char.utterances : []);
        const truenamerLevel = fromEngine?.truenamerLevel ?? countClassLevelsMatching(char, SUBSYSTEM_CLASS_MAP.truenaming);
        const truespeakBonus = fromEngine?.truespeakBonus ?? getSkillTotalByName(char, 'Truespeak');
        return { truenamerLevel, truespeakBonus, utterances };
      }

      return {};
    }

    function getSubsystemEntriesFromCompendium(srdType) {
      const byKey = new Map();
      const pushRec = (rec) => {
        if (!rec || !rec.name) return;
        const typeStr = String(rec.type || '').toLowerCase();
        if (typeStr !== srdType.toLowerCase()) return;
        const key = String(rec.id || rec.name).toLowerCase();
        if (!byKey.has(key)) byKey.set(key, rec);
      };
      if (typeof masterDb !== 'undefined' && Array.isArray(masterDb)) {
        masterDb.forEach(pushRec);
      }
      if (typeof window !== 'undefined' && window.SrdCompendium && typeof window.SrdCompendium.getByType === 'function') {
        window.SrdCompendium.getByType(srdType).forEach(pushRec);
      }
      return Array.from(byKey.values());
    }

    function renderSubsysPickerDrawerHtml(discipline) {
      if (!_subsysPickerState || _subsysPickerState.discipline !== discipline) return '';
      const meta = SUBSYSTEM_PICKER_META[discipline];
      if (!meta) return '';

      if (typeof window !== 'undefined' && window.SrdCompendium && typeof window.SrdCompendium.ensureTypesLoaded === 'function') {
        window.SrdCompendium.ensureTypesLoaded([meta.srdType]).then((arrived) => {
          if (arrived && arrived.length > 0 && window._currentMagicDiscipline === discipline && _subsysPickerState?.discipline === discipline) {
            renderSubsystemPanel(discipline);
          }
        }).catch(() => {});
      }

      const query = String(_subsysPickerState.query || '').toLowerCase().trim();
      const levelFilter = String(_subsysPickerState.levelFilter || 'all');
      const allEntries = getSubsystemEntriesFromCompendium(meta.srdType);
      const filtered = allEntries.filter(item => {
        const lvlVal = item.level ?? item.spell?.level ?? item.spell?.vestigeLvl ?? item.spell?.maneuverLvl ?? '';
        if (levelFilter !== 'all' && String(lvlVal) !== levelFilter) return false;
        if (!query) return true;
        const hay = `${item.name || ''} ${item.shortDescription || ''} ${item.description || ''} ${item.spell?.discipline || ''} ${item.spell?.mysteryTier || ''} ${item.spell?.lexicon || ''} ${item.spell?.chakraSlots || ''}`.toLowerCase();
        return hay.includes(query);
      }).sort((a, b) => {
        const la = Number(a.level ?? a.spell?.level ?? a.spell?.vestigeLvl ?? a.spell?.maneuverLvl ?? 0);
        const lb = Number(b.level ?? b.spell?.level ?? b.spell?.vestigeLvl ?? b.spell?.maneuverLvl ?? 0);
        if (la !== lb) return la - lb;
        return String(a.name || '').localeCompare(String(b.name || ''));
      });
      const shown = filtered.slice(0, 40);

      const rowsHtml = shown.length > 0 ? shown.map(item => {
        const lvl = item.level ?? item.spell?.level ?? item.spell?.vestigeLvl ?? item.spell?.maneuverLvl;
        const subTag = item.spell?.discipline || item.spell?.chakraSlots || item.spell?.mysteryTier || item.spell?.lexicon || '';
        const summary = item.shortDescription || item.benefit || '';
        return `
          <div class="p-2.5 rounded-lg bg-slate-900/90 border border-slate-800 flex items-center justify-between gap-2">
            <div class="min-w-0 flex-1 space-y-0.5">
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="font-bold text-xs text-white truncate">${UI.escapeHtml(item.name)}</span>
                ${lvl !== undefined && lvl !== null && lvl !== '' ? `<span class="badge ${meta.badgeClass} text-[10px] font-mono">Lvl ${Number(lvl)}</span>` : ''}
                ${subTag ? `<span class="badge bg-slate-800 text-slate-300 border border-slate-700 text-[10px]">${UI.escapeHtml(subTag)}</span>` : ''}
              </div>
              <p class="text-[11px] text-slate-400 truncate">${UI.escapeHtml(summary || 'SRD 3.5e entry')}</p>
            </div>
            <button type="button" data-action="spells:subsys-picker-add" data-discipline="${discipline}" data-entry-id="${UI.escapeAttr(item.id || '')}" data-entry-name="${UI.escapeAttr(item.name || '')}" class="ui-btn-xs h-7 px-2.5 rounded-lg bg-emerald-950 hover:bg-emerald-800 text-emerald-200 border border-emerald-600/70 shrink-0">+ Add</button>
          </div>
        `;
      }).join('') : `
        <div class="p-4 text-center text-xs text-slate-400">
          ${allEntries.length === 0 ? `Loading ${UI.escapeHtml(meta.srdType)} compendium...` : `No matching ${UI.escapeHtml(meta.srdType)} found.`}
        </div>
      `;

      return `
        <div class="bg-slate-950 border ${meta.borderClass} rounded-xl p-3 space-y-2.5 shadow-lg">
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
            <div class="flex items-center gap-2 min-w-0">
              <span>${meta.icon}</span>
              <span class="text-xs font-extrabold text-white truncate">${UI.escapeHtml(meta.title)}</span>
              <span class="badge bg-slate-900 text-slate-400 border border-slate-700 text-[10px] font-mono">${filtered.length}</span>
            </div>
            <button type="button" data-action="spells:subsys-close-picker" data-discipline="${discipline}" class="ui-btn-xs h-6 px-2 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700">✕ Close</button>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <input type="text" id="subsys-picker-search-${discipline}" value="${UI.escapeAttr(_subsysPickerState.query || '')}" data-input-action="spells:subsys-picker-search" data-discipline="${discipline}" placeholder="Search ${UI.escapeAttr(meta.srdType.toLowerCase())} name or effect..." class="ui-input-sm h-8 flex-1 min-w-[180px] bg-slate-900 text-white placeholder-slate-500 text-xs rounded-lg border border-slate-700 px-3 focus:outline-none">
            <select id="subsys-picker-level-${discipline}" data-change-action="spells:subsys-picker-level" data-discipline="${discipline}" class="ui-input-sm h-8 bg-slate-900 text-slate-200 text-xs rounded-lg border border-slate-700 px-2.5 cursor-pointer">
              <option value="all" ${levelFilter === 'all' ? 'selected' : ''}>All Levels</option>
              ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(l => `<option value="${l}" ${levelFilter === String(l) ? 'selected' : ''}>Level ${l}</option>`).join('')}
            </select>
          </div>
          <div class="space-y-1.5 max-h-72 overflow-y-auto pr-1">
            ${rowsHtml}
          </div>
        </div>
      `;
    }

    function ensureSubsystemBucket(discipline) {
      if (!character || typeof character !== 'object') return null;
      if (discipline === 'psionics') {
        if (!character.psionics || typeof character.psionics !== 'object') character.psionics = {};
        if (!Array.isArray(character.psionics.powers)) {
          character.psionics.powers = Array.isArray(character.powers) ? [...character.powers] : [];
        }
        return character.psionics;
      }
      if (discipline === 'incarnum') {
        if (!character.incarnum || typeof character.incarnum !== 'object') character.incarnum = {};
        if (!Array.isArray(character.incarnum.soulmelds)) {
          character.incarnum.soulmelds = Array.isArray(character.soulmelds) ? [...character.soulmelds] : [];
        }
        return character.incarnum;
      }
      if (discipline === 'pact') {
        if (!character.pactMagic || typeof character.pactMagic !== 'object') character.pactMagic = {};
        if (!Array.isArray(character.pactMagic.vestiges)) {
          character.pactMagic.vestiges = Array.isArray(character.vestiges) ? [...character.vestiges] : [];
        }
        return character.pactMagic;
      }
      if (discipline === 'shadow') {
        if (!character.shadowMagic || typeof character.shadowMagic !== 'object') character.shadowMagic = {};
        if (!Array.isArray(character.shadowMagic.mysteries)) {
          character.shadowMagic.mysteries = Array.isArray(character.mysteries) ? [...character.mysteries] : [];
        }
        return character.shadowMagic;
      }
      if (discipline === 'truenaming') {
        if (!character.truenaming || typeof character.truenaming !== 'object') character.truenaming = {};
        if (!Array.isArray(character.truenaming.utterances)) {
          character.truenaming.utterances = Array.isArray(character.utterances) ? [...character.utterances] : [];
        }
        return character.truenaming;
      }
      return null;
    }

    function patchSubsystemCockpitDOM(discipline) {
      if (typeof saveStateToStorage === 'function') saveStateToStorage(true);
      renderSubsystemPanel(discipline);
      renderDisciplineTopBar(character);
      if (typeof renderHUD === 'function') renderHUD({ skipRecompute: true });
      if (typeof renderAbilities === 'function') renderAbilities();
    }

    function _hasSubsysPassiveBuffEffects(entry) {
      if (!entry || typeof entry !== 'object') return false;
      let effs = Array.isArray(entry.effects) ? entry.effects : [];
      if (effs.length === 0 && entry.id && typeof window !== 'undefined' && window.SrdCompendium && typeof window.SrdCompendium.getById === 'function') {
        const srd = window.SrdCompendium.getById(entry.id);
        if (srd && Array.isArray(srd.effects)) effs = srd.effects;
      }
      return effs.some(e => {
        const k = e && (e.type || e.kind);
        return k === 'stat' || k === 'defense' || k === 'effect';
      });
    }

    function _dispatchSubsysAction(payload) {
      if (typeof window !== 'undefined' && window.CharStore && typeof window.CharStore.dispatch === 'function') {
        const res = window.CharStore.dispatch({ type: 'spells/subsysAction', payload });
        if (typeof window.CharStore.getDoc === 'function') {
          const nextDoc = window.CharStore.getDoc();
          if (nextDoc) character = nextDoc;
        }
        return res;
      }
      return null;
    }

    function renderSubsystemPanel(discipline) {
      if (_isCalmSpellsOwned()) { _notifyCalmPrepRender(); return; }
      const panelEl = document.getElementById(`magic-panel-${discipline}`);
      if (!panelEl) return;

      const sheet = getCharacterSheetSnapshot();
      const snap = getSubsystemSnapshot(discipline, character, sheet);
      const pickerHtml = renderSubsysPickerDrawerHtml(discipline);

      if (discipline === 'psionics') {
        const ml = snap.manifesterLevel || 0;
        const maxPP = snap.maxPP || 0;
        const curPP = snap.currentPP || 0;
        const pct = maxPP > 0 ? Math.max(0, Math.min(100, Math.round((curPP / maxPP) * 100))) : 0;
        const cardsHtml = snap.powers.length > 0 ? snap.powers.map((p, idx) => {
          const baseCost = Math.max(1, Number(p.ppCost ?? p.spell?.ppCost ?? ((Number(p.level) || 1) * 2 - 1)) || 1);
          const srdPwr = (window.SrdCompendium && typeof window.SrdCompendium.getById === 'function' && p.id) ? window.SrdCompendium.getById(p.id) : null;
          const isAugmentable = p.augmentable !== undefined ? Boolean(p.augmentable) : (srdPwr?.spell?.augmentable !== undefined ? Boolean(srdPwr.spell.augmentable) : true);
          const maxAugment = isAugmentable ? Math.max(0, ml - baseCost) : 0;
          const augPP = isAugmentable ? Math.max(0, Math.min(maxAugment, Number(p.augmentPP) || 0)) : 0;
          const totalCost = baseCost + augPP;
          const descText = p.shortDescription || p.benefit || p.description || 'Psionic power.';
          const pDisc = p.discipline || p.spell?.discipline || 'Psionics';
          const pChoices = (Array.isArray(p.choices) && p.choices.length > 0) ? p.choices : (Array.isArray(srdPwr?.choices) ? srdPwr.choices : []);
          const pCh0 = pChoices[0];
          const curPwrChoice = p.chosenOption || p.choice || (Array.isArray(pCh0?.options) ? pCh0.options[0] : '') || '';
          const pChoiceHtml = (pCh0 && Array.isArray(pCh0.options) && pCh0.options.length > 0) ? `
            <div class="flex items-center justify-between gap-2 pt-1">
              <span class="text-[10px] text-cyan-300 font-bold shrink-0">${UI.escapeHtml(pCh0.label || 'Choice')}:</span>
              <select data-change-action="spells:subsys-power-choice" data-idx="${idx}" class="ui-input-sm h-6 bg-slate-950 border border-cyan-700/60 rounded px-1.5 text-[11px] text-white font-bold cursor-pointer">
                ${pCh0.options.map(opt => `<option value="${UI.escapeAttr(opt)}" ${String(curPwrChoice).toLowerCase() === String(opt).toLowerCase() ? 'selected' : ''}>${UI.escapeHtml(opt)}</option>`).join('')}
              </select>
            </div>
          ` : '';
          return `
            <div class="discipline-tab-card bg-slate-900/90 border border-cyan-500/40 rounded-xl p-3 flex flex-col justify-between gap-2.5 shadow-sm">
              <div class="space-y-1.5 min-w-0">
                <div class="flex items-center justify-between gap-2">
                  <span class="badge bg-cyan-950 text-cyan-300 border border-cyan-700 text-[10px] font-mono">Lvl ${Number(p.level) || 1} • ${UI.escapeHtml(pDisc)}</span>
                  <div class="flex items-center gap-1">
                    <button type="button" data-action="spells:subsys-toggle-active" data-discipline="psionics" data-idx="${idx}" class="badge ${p.active ? 'bg-emerald-950 text-emerald-300 border-emerald-600' : 'bg-slate-950 text-slate-400 border-slate-700'} border text-[10px] font-mono cursor-pointer" title="Toggle active effect on character sheet">${p.active ? '⚡ Active' : '○ Off'}</button>
                    <span class="badge bg-slate-950 text-cyan-200 border border-slate-700 text-[10px] font-mono">${totalCost} PP</span>
                  </div>
                </div>
                <button type="button" data-action="entity:inspect" data-entity-kind="power" data-entity-id="${UI.escapeAttr(p.id || p.baseEntryId || '')}" data-entity-name="${UI.escapeAttr(p.name || '')}" data-entity-index="${idx}" data-discipline="psionics" class="text-left text-xs font-extrabold text-white hover:text-white cursor-pointer hover:underline block truncate max-w-full" title="Inspect / Edit in Rule Crafter">${UI.escapeHtml(p.name || 'Unnamed Power')}</button>
                <p class="text-[11px] text-slate-300 line-clamp-2">${UI.escapeHtml(descText)}</p>
                ${pChoiceHtml}
              </div>
              <div class="pt-2 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <div class="flex items-center gap-1">
                  <span class="text-[10px] text-slate-400 font-bold">Augment:</span>
                  <button type="button" data-action="spells:subsys-power-augment" data-idx="${idx}" data-delta="-1" ${!isAugmentable || augPP <= 0 ? 'disabled' : ''} class="ui-btn-icon-sm bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700">-</button>
                  <span class="text-[11px] font-mono font-bold text-cyan-300 px-1.5">+${augPP} PP</span>
                  <button type="button" data-action="spells:subsys-power-augment" data-idx="${idx}" data-delta="1" ${!isAugmentable || augPP >= maxAugment ? 'disabled' : ''} class="ui-btn-icon-sm bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700">+</button>
                </div>
                <button type="button" data-action="spells:subsys-manifest-power" data-idx="${idx}" class="ui-btn-sm h-7 px-3 rounded-lg bg-cyan-800 hover:bg-cyan-700 text-white border border-cyan-500/60 text-xs font-bold">🧠 Manifest (${totalCost} PP)</button>
              </div>
            </div>
          `;
        }).join('') : `
          <div class="col-span-full py-8 text-center text-slate-400 text-xs bg-slate-950/50 rounded-xl border border-dashed border-slate-800 space-y-2">
            <div class="text-2xl">🧠</div>
            <p>No psionic powers known yet. Click <strong>+ Add Power</strong> above to query the Psionics Compendium.</p>
          </div>
        `;

        panelEl.innerHTML = `
          <div class="bg-slate-900 border border-cyan-500/50 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 shadow-md" style="background: linear-gradient(90deg, rgba(8,51,68,0.65), rgba(15,23,42,0.95), rgba(19,78,74,0.45));">
            <div class="flex items-center gap-2.5 min-w-0">
              <div class="w-9 h-9 rounded-lg bg-cyan-950 border border-cyan-500/60 flex items-center justify-center text-lg shrink-0">🧠</div>
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-2">
                  <h3 class="font-extrabold text-white text-sm md:text-base">Psionics &amp; Power Points</h3>
                  <span class="badge bg-cyan-950 text-cyan-300 border border-cyan-700 text-[10px] font-mono">ML ${ml}</span>
                  <span class="badge bg-slate-900 text-cyan-200 border border-slate-700 text-[10px] font-mono">${curPP} / ${maxPP} PP</span>
                </div>
                <p class="text-[11px] text-cyan-300">Base PP: ${snap.basePP} • Bonus PP: +${snap.bonusPP} • Augment cap: ${ml} PP</p>
              </div>
            </div>
            <div class="flex flex-wrap items-center gap-1.5">
              <button type="button" data-action="spells:subsys-pp-delta" data-delta="-1" class="ui-btn-sm h-8 px-2.5 bg-slate-900 hover:bg-slate-800 text-cyan-200 border border-slate-700">-1 PP</button>
              <button type="button" data-action="spells:subsys-pp-delta" data-delta="1" class="ui-btn-sm h-8 px-2.5 bg-slate-900 hover:bg-slate-800 text-cyan-200 border border-slate-700">+1 PP</button>
              <button type="button" data-action="spells:subsys-pp-delta" data-delta="restore" class="ui-btn-sm h-8 px-2.5 bg-cyan-950 hover:bg-cyan-600 text-cyan-200 border border-cyan-500/60">✨ Rest PP</button>
              <button type="button" data-action="spells:subsys-open-picker" data-discipline="psionics" class="ui-btn-sm h-8 px-3 bg-cyan-700 hover:bg-cyan-600 text-white border border-cyan-400/60">+ Add Power</button>
            </div>
          </div>
          <div class="bg-slate-950/80 border border-slate-800 rounded-xl p-2.5 space-y-1.5">
            <div class="flex items-center justify-between text-[11px]">
              <span class="text-cyan-300 font-bold">Power Point Reserve</span>
              <span class="font-mono font-bold text-white">${curPP} / ${maxPP} PP (${pct}%)</span>
            </div>
            <div class="w-full h-2.5 bg-slate-900 rounded-full overflow-hidden border border-slate-800">
              <div class="h-full transition-all" style="width: ${pct}%; background: linear-gradient(90deg, #0891b2, #2dd4bf);"></div>
            </div>
          </div>
          ${pickerHtml}
          <div class="subsys-cards-grid">${cardsHtml}</div>
        `;
        return;
      }

      if (discipline === 'incarnum') {
        const cardsHtml = snap.soulmelds.length > 0 ? snap.soulmelds.map((sm, idx) => {
          const invested = Number(sm.investedEssentia ?? sm.essentia ?? sm.invested) || 0;
          const boundChakra = sm.boundChakra || 'None';
          const dbSm = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getMasterDbEntry === 'function')
            ? RuleEngine.getMasterDbEntry(sm.id || sm.baseEntryId || sm.name, 'Soulmeld')
            : null;
          const rawSlotsText = sm.chakraSlots || sm.spell?.chakraSlots || dbSm?.chakraSlots || dbSm?.spell?.chakraSlots || 'All';
          const slotsText = Array.isArray(rawSlotsText) ? rawSlotsText.join(', ') : String(rawSlotsText);
          const parsedLegal = Array.isArray(rawSlotsText)
            ? rawSlotsText.map(s => String(s).trim().toLowerCase()).filter(Boolean)
            : String(rawSlotsText).split(/[,/|;]+/).map(s => s.trim().toLowerCase()).filter(Boolean);
          const legalChakraOptions = (parsedLegal.length > 0 && !parsedLegal.includes('all'))
            ? CHAKRA_BIND_SLOTS.filter(slot => slot === 'None' || parsedLegal.includes(slot.toLowerCase()) || slot === boundChakra)
            : CHAKRA_BIND_SLOTS;
          const descText = sm.shortDescription || sm.benefit || sm.description || 'Incarnum soulmeld.';
          return `
            <div class="discipline-tab-card bg-slate-900/90 border border-emerald-500/40 rounded-xl p-3 flex flex-col justify-between gap-2.5 shadow-sm">
              <div class="space-y-1.5 min-w-0">
                <div class="flex items-center justify-between gap-2">
                  <span class="badge bg-emerald-950 text-emerald-300 border border-emerald-700 text-[10px]">Chakras: ${UI.escapeHtml(slotsText)}</span>
                  <span class="badge bg-slate-950 text-sky-300 border border-slate-700 text-[10px] font-mono">Essentia: ${invested} / ${snap.essentiaCapacity}</span>
                </div>
                <button type="button" data-action="entity:inspect" data-entity-kind="soulmeld" data-entity-id="${UI.escapeAttr(sm.id || sm.baseEntryId || '')}" data-entity-name="${UI.escapeAttr(sm.name || '')}" data-entity-index="${idx}" data-discipline="incarnum" class="text-left text-xs font-extrabold text-white hover:text-emerald-200 cursor-pointer hover:underline block truncate max-w-full" title="Inspect / Edit in Rule Crafter">${UI.escapeHtml(sm.name || 'Unnamed Soulmeld')}</button>
                <p class="text-[11px] text-slate-300 line-clamp-2">${UI.escapeHtml(descText)}</p>
              </div>
              <div class="pt-2 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <div class="flex items-center gap-1">
                  <span class="text-[10px] text-slate-400 font-bold">Invest:</span>
                  <button type="button" data-action="spells:subsys-essentia-delta" data-idx="${idx}" data-delta="-1" class="ui-btn-icon-sm bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700">-</button>
                  <span class="text-xs font-mono font-bold text-emerald-300 px-1.5">${invested}</span>
                  <button type="button" data-action="spells:subsys-essentia-delta" data-idx="${idx}" data-delta="1" class="ui-btn-icon-sm bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700">+</button>
                </div>
                <label class="flex items-center gap-1.5 text-[10px] text-slate-400">
                  <span class="font-bold">Bind:</span>
                  <select data-change-action="spells:subsys-chakra-bind" data-idx="${idx}" class="ui-input-sm h-7 bg-slate-950 border border-slate-700 rounded-md px-2 text-xs text-sky-300 font-bold cursor-pointer">
                    ${legalChakraOptions.map(slot => `<option value="${slot}" ${boundChakra === slot ? 'selected' : ''}>${slot}</option>`).join('')}
                  </select>
                </label>
              </div>
            </div>
          `;
        }).join('') : `
          <div class="col-span-full py-8 text-center text-slate-400 text-xs bg-slate-950/50 rounded-xl border border-dashed border-slate-800 space-y-2">
            <div class="text-2xl">💠</div>
            <p>No soulmelds shaped yet. Click <strong>+ Shape Soulmeld</strong> above to browse Magic of Incarnum.</p>
          </div>
        `;

        panelEl.innerHTML = `
          <div class="bg-slate-900 border border-emerald-500/50 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 shadow-md" style="background: linear-gradient(90deg, rgba(2,44,34,0.65), rgba(15,23,42,0.95), rgba(19,78,74,0.45));">
            <div class="flex items-center gap-2.5 min-w-0">
              <div class="w-9 h-9 rounded-lg bg-emerald-950 border border-emerald-500/60 flex items-center justify-center text-lg shrink-0">💠</div>
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-2">
                  <h3 class="font-extrabold text-white text-sm md:text-base">Incarnum &amp; Soulmelds</h3>
                  <span class="badge bg-emerald-950 text-emerald-300 border border-emerald-700 text-[10px] font-mono">Available: ${snap.availableEssentia} / ${snap.essentiaPool} Essentia</span>
                  <span class="badge bg-sky-950 text-sky-300 border border-sky-700 text-[10px] font-mono">Max Capacity: ${snap.essentiaCapacity}</span>
                </div>
                <p class="text-[11px] text-emerald-300">Meldshaper Level: ${snap.meldshaperLevel} • Shaped: ${snap.soulmelds.length}/${snap.maxSoulmelds} • Chakra Binds: ${snap.soulmelds.filter(s => s.boundChakra && s.boundChakra !== 'None').length}/${snap.maxChakraBinds}</p>
              </div>
            </div>
            <button type="button" data-action="spells:subsys-open-picker" data-discipline="incarnum" class="ui-btn-sm h-8 px-3 bg-emerald-700 hover:bg-emerald-600 text-white border border-emerald-400/60">+ Shape Soulmeld</button>
          </div>
          ${pickerHtml}
          <div class="subsys-cards-grid">${cardsHtml}</div>
        `;
        return;
      }

      if (discipline === 'pact') {
        const cardsHtml = snap.vestiges.length > 0 ? snap.vestiges.map((v, idx) => {
          const vLvl = Number(v.vestigeLevel ?? v.spell?.vestigeLvl ?? 1) || 1;
          const dc = Number(v.bindingDc ?? v.spell?.bindingDc ?? 15) || 15;
          const isPoor = v.pactQuality === 'poor';
          const showSign = Boolean(v.showSign || isPoor);
          const cd = Math.max(0, Number(v.cooldownRounds) || 0);
          const signText = v.vestigeSign || v.spell?.vestigeSign || 'Manifests vestige physical sign.';
          const infText = v.vestigeInfluence || v.spell?.vestigeInfluence || 'Requires obedience to vestige influence.';
          const descText = v.shortDescription || v.benefit || v.description || 'Bound vestige.';
          return `
            <div class="discipline-tab-card bg-slate-900/90 border border-purple-500/40 rounded-xl p-3 flex flex-col justify-between gap-2.5 shadow-sm">
              <div class="space-y-1.5 min-w-0">
                <div class="flex items-center justify-between gap-2">
                  <span class="badge bg-purple-950 text-purple-300 border border-purple-700 text-[10px] font-mono">Vestige Lvl ${vLvl} • DC ${dc}</span>
                  <span class="badge ${isPoor ? 'bg-amber-950 text-amber-300 border-amber-700' : 'bg-emerald-950 text-emerald-300 border-emerald-700'} text-[10px]">${isPoor ? 'Poor Pact (Sign + Influence)' : (showSign ? 'Good Pact (Show Sign)' : 'Good Pact')}</span>
                </div>
                <button type="button" data-action="entity:inspect" data-entity-kind="vestige" data-entity-id="${UI.escapeAttr(v.id || v.baseEntryId || '')}" data-entity-name="${UI.escapeAttr(v.name || '')}" data-entity-index="${idx}" data-discipline="pact" class="text-left text-xs font-extrabold text-white hover:text-purple-200 cursor-pointer hover:underline block truncate max-w-full" title="Inspect / Edit in Rule Crafter">${UI.escapeHtml(v.name || 'Unnamed Vestige')}</button>
                <p class="text-[11px] text-slate-300 line-clamp-2">${UI.escapeHtml(descText)}</p>
                ${showSign ? `<div class="text-[10px] bg-slate-950/90 border border-slate-800 rounded-lg p-2 text-amber-200/90 space-y-0.5"><div><strong>Sign:</strong> ${UI.escapeHtml(signText)}</div>${isPoor ? `<div><strong>Influence:</strong> ${UI.escapeHtml(infText)}</div>` : ''}</div>` : ''}
              </div>
              <div class="pt-2 border-t border-slate-800 flex flex-wrap items-center justify-between gap-1.5">
                <button type="button" data-action="spells:subsys-binding-check" data-idx="${idx}" class="ui-btn-xs h-7 px-2.5 bg-purple-800 hover:bg-purple-700 text-white border border-purple-500/60">🕯️ Binding Check (1d20)</button>
                <button type="button" data-action="spells:subsys-toggle-pact" data-idx="${idx}" class="ui-btn-xs h-7 px-2 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700">${isPoor ? 'Switch Good Pact' : 'Poor Pact / Sign'}</button>
                <div class="flex items-center gap-1">
                  <button type="button" data-action="spells:subsys-vestige-cooldown" data-idx="${idx}" data-op="${cd > 0 ? 'tick' : 'trigger'}" class="ui-btn-xs h-7 px-2 ${cd > 0 ? 'bg-rose-950 text-rose-200 border-rose-700' : 'bg-slate-800 text-slate-200 border-slate-700'} border">${cd > 0 ? `⏳ ${cd} Rd (-1)` : '⚡ 5-Rd Cooldown'}</button>
                  ${cd > 0 ? `<button type="button" data-action="spells:subsys-vestige-cooldown" data-idx="${idx}" data-op="reset" class="ui-btn-icon-sm bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-slate-700" title="Reset Cooldown">↺</button>` : ''}
                </div>
              </div>
            </div>
          `;
        }).join('') : `
          <div class="col-span-full py-8 text-center text-slate-400 text-xs bg-slate-950/50 rounded-xl border border-dashed border-slate-800 space-y-2">
            <div class="text-2xl">🕯️</div>
            <p>No vestiges bound today. Click <strong>+ Bind Vestige</strong> above to select from Tome of Magic.</p>
          </div>
        `;

        panelEl.innerHTML = `
          <div class="bg-gradient-to-r from-purple-950/70 via-slate-900 to-rose-950/40 border border-purple-600/40 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 shadow-md">
            <div class="flex items-center gap-2.5 min-w-0">
              <div class="w-9 h-9 rounded-lg bg-purple-900/70 border border-purple-500/60 flex items-center justify-center text-lg shrink-0">🕯️</div>
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-2">
                  <h3 class="font-extrabold text-white text-sm md:text-base">Pact Magic &amp; Bound Vestiges</h3>
                  <span class="badge bg-purple-950 text-purple-300 border border-purple-700 text-[10px] font-mono">EBL ${snap.effectiveBinderLevel}</span>
                  <span class="badge bg-slate-900 text-purple-200 border border-slate-700 text-[10px] font-mono">Vestiges: ${snap.vestiges.length} / ${snap.maxVestiges}</span>
                </div>
                <p class="text-[11px] text-purple-300">Max Vestige Level: ${snap.maxVestigeLevel} • 5-round cooldown tracking &amp; binding checks</p>
              </div>
            </div>
            <button type="button" data-action="spells:subsys-open-picker" data-discipline="pact" class="ui-btn-sm h-8 px-3 bg-purple-700 hover:bg-purple-600 text-white border border-purple-400/60">+ Bind Vestige</button>
          </div>
          ${pickerHtml}
          <div class="subsys-cards-grid">${cardsHtml}</div>
        `;
        return;
      }

      if (discipline === 'shadow') {
        const tierOrder = ['Fundamental', 'Apprentice', 'Initiate', 'Master'];
        const sortedMysteries = snap.mysteries.map((m, idx) => ({ m, idx })).sort((a, b) => {
          const ta = tierOrder.indexOf(a.m.tier || a.m.mysteryTier || a.m.spell?.mysteryTier || 'Apprentice');
          const tb = tierOrder.indexOf(b.m.tier || b.m.mysteryTier || b.m.spell?.mysteryTier || 'Apprentice');
          return (ta === -1 ? 99 : ta) - (tb === -1 ? 99 : tb);
        });
        const cardsHtml = sortedMysteries.length > 0 ? sortedMysteries.map(({ m, idx }) => {
          const tier = m.tier || m.mysteryTier || m.spell?.mysteryTier || 'Apprentice';
          const castType = m.castType || (tier === 'Fundamental' ? 'Su' : 'Spell');
          const isAtWill = Boolean(m.isAtWill);
          const dailyMax = Math.max(1, Number(m.dailyMax) || (tier === 'Fundamental' ? 3 : 1));
          const usesLeft = isAtWill ? dailyMax : (m.usesLeft !== undefined ? Math.max(0, Math.min(dailyMax, Number(m.usesLeft) || 0)) : dailyMax);
          const mLvl = Number(m.level ?? m.spell?.maneuverLvl ?? 1) || 1;
          const descText = m.shortDescription || m.benefit || m.description || 'Shadow mystery.';
          return `
            <div class="discipline-tab-card bg-slate-900/90 border border-indigo-500/40 rounded-xl p-3 flex flex-col justify-between gap-2.5 shadow-sm">
              <div class="space-y-1.5 min-w-0">
                <div class="flex items-center justify-between gap-2">
                  <span class="badge bg-indigo-950 text-indigo-300 border border-indigo-700 text-[10px]">${UI.escapeHtml(tier)} • ${UI.escapeHtml(castType)} • Lvl ${mLvl}</span>
                  <div class="flex items-center gap-1">
                    <button type="button" data-action="spells:subsys-toggle-active" data-discipline="shadow" data-idx="${idx}" class="badge ${m.active ? 'bg-emerald-950 text-emerald-300 border-emerald-600' : 'bg-slate-950 text-slate-400 border-slate-700'} border text-[10px] font-mono cursor-pointer" title="Toggle active effect on character sheet">${m.active ? '⚡ Active' : '○ Off'}</button>
                    <span class="badge ${isAtWill || usesLeft > 0 ? 'bg-slate-950 text-indigo-200 border-slate-700' : 'bg-rose-950 text-rose-300 border-rose-800'} text-[10px] font-mono">${isAtWill ? 'At Will' : `${usesLeft} / ${dailyMax} Uses`}</span>
                  </div>
                </div>
                <button type="button" data-action="entity:inspect" data-entity-kind="mystery" data-entity-id="${UI.escapeAttr(m.id || m.baseEntryId || '')}" data-entity-name="${UI.escapeAttr(m.name || '')}" data-entity-index="${idx}" data-discipline="shadow" class="text-left text-xs font-extrabold text-white hover:text-indigo-200 cursor-pointer hover:underline block truncate max-w-full" title="Inspect / Edit in Rule Crafter">${UI.escapeHtml(m.name || 'Unnamed Mystery')}</button>
                <p class="text-[11px] text-slate-300 line-clamp-2">${UI.escapeHtml(descText)}</p>
              </div>
              <div class="pt-2 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <div class="flex items-center gap-1">
                  <button type="button" data-action="spells:subsys-mystery-uses-delta" data-idx="${idx}" data-delta="-1" class="ui-btn-icon-sm bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700">-</button>
                  <span class="text-[11px] font-mono font-bold text-indigo-300 px-1">${usesLeft}/${dailyMax}</span>
                  <button type="button" data-action="spells:subsys-mystery-uses-delta" data-idx="${idx}" data-delta="1" class="ui-btn-icon-sm bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700">+</button>
                </div>
                <button type="button" data-action="spells:subsys-cast-mystery" data-idx="${idx}" ${usesLeft <= 0 ? 'disabled' : ''} class="ui-btn-sm h-7 px-3 rounded-lg ${usesLeft > 0 ? 'bg-indigo-600 hover:bg-indigo-500 text-white border-indigo-500/60' : 'bg-slate-900 text-slate-500 border-slate-800 cursor-not-allowed'} border text-xs font-bold">🌑 Cast Mystery</button>
              </div>
            </div>
          `;
        }).join('') : `
          <div class="col-span-full py-8 text-center text-slate-400 text-xs bg-slate-950/50 rounded-xl border border-dashed border-slate-800 space-y-2">
            <div class="text-2xl">🌑</div>
            <p>No shadow mysteries learned yet. Click <strong>+ Learn Mystery</strong> above to browse Tome of Magic.</p>
          </div>
        `;

        panelEl.innerHTML = `
          <div class="bg-slate-900 border border-indigo-500/40 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 shadow-md" style="background: linear-gradient(90deg, rgba(15,23,42,0.95), rgba(30,27,75,0.65), rgba(15,23,42,0.95));">
            <div class="flex items-center gap-2.5 min-w-0">
              <div class="w-9 h-9 rounded-lg bg-indigo-950 border border-indigo-500/60 flex items-center justify-center text-lg shrink-0">🌑</div>
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-2">
                  <h3 class="font-extrabold text-white text-sm md:text-base">Shadow Magic &amp; Mysteries</h3>
                  <span class="badge bg-indigo-950 text-indigo-300 border border-indigo-700 text-[10px] font-mono">CL ${snap.casterLevel}</span>
                  <span class="badge bg-slate-900 text-indigo-200 border border-slate-700 text-[10px] font-mono">${snap.mysteries.length} Known</span>
                </div>
                <p class="text-[11px] text-indigo-300">Fundamental (Su) • Apprentice (Spell → Sp → Su) • Initiate (Spell → Sp) • Master (Spell)</p>
              </div>
            </div>
            <div class="flex flex-wrap items-center gap-1.5">
              <button type="button" data-action="spells:subsys-restore-mysteries" class="ui-btn-sm h-8 px-2.5 bg-slate-900 hover:bg-slate-800 text-indigo-200 border border-slate-700">✨ Restore Uses</button>
              <button type="button" data-action="spells:subsys-open-picker" data-discipline="shadow" class="ui-btn-sm h-8 px-3 bg-indigo-600 hover:bg-indigo-500 text-white border border-indigo-400/60">+ Learn Mystery</button>
            </div>
          </div>
          ${pickerHtml}
          <div class="subsys-cards-grid">${cardsHtml}</div>
        `;
        return;
      }

      if (discipline === 'truenaming') {
        const tsBonus = snap.truespeakBonus || 0;
        const defaultBucketCR = Math.max(1, Number(character?.truenaming?.targetCR) || 1);
        const cardsHtml = snap.utterances.length > 0 ? snap.utterances.map((u, idx) => {
          const dbU = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getMasterDbEntry === 'function')
            ? RuleEngine.getMasterDbEntry(u.id || u.baseEntryId || u.name, 'Utterance')
            : null;
          const lexicon = String(u.lexicon || u.spell?.lexicon || dbU?.lexicon || dbU?.spell?.lexicon || 'Evolving Mind');
          const uLvl = Math.max(1, Number(u.level ?? u.spell?.maneuverLvl ?? dbU?.spell?.maneuverLvl ?? 1) || 1);
          const isCraftedTool = /crafted\s*tool/i.test(lexicon);
          const isPerfectedMap = /perfected\s*map/i.test(lexicon);
          const targetCR = isCraftedTool
            ? Math.max(0, Number(u.targetCR ?? 0) || 0)
            : Math.max(1, Number(u.targetCR ?? defaultBucketCR) || 1);
          const castsToday = Math.max(0, Number(u.castsToday) || 0);
          const lawDc = Number.isFinite(Number(u.lawOfResistanceDC))
            ? Number(u.lawOfResistanceDC)
            : (isPerfectedMap
              ? (25 + (2 * uLvl) + (2 * castsToday))
              : (isCraftedTool
                ? ((targetCR > 0 ? (15 + (2 * targetCR)) : 25) + (2 * castsToday))
                : (15 + (2 * targetCR) + (2 * castsToday))));
          const descText = u.shortDescription || dbU?.shortDescription || u.benefit || u.description || 'Truename utterance.';
          const targetInputHtml = isPerfectedMap
            ? `<span class="text-[10px] text-slate-400 font-bold">Location • Lvl ${uLvl}</span>`
            : `<label class="flex items-center gap-1.5 text-[10px] text-slate-400">
                  <span class="font-bold">${isCraftedTool ? 'Item CL:' : 'Target CR:'}</span>
                  <input type="number" min="${isCraftedTool ? '0' : '1'}" max="40" value="${targetCR}" data-change-action="spells:subsys-truespeak-cr" data-idx="${idx}" class="ui-input-sm h-7 w-14 bg-slate-950 border border-slate-700 rounded-md px-2 text-xs text-white font-mono text-center">
                </label>`;
          return `
            <div class="discipline-tab-card bg-slate-900/90 border border-teal-500/40 rounded-xl p-3 flex flex-col justify-between gap-2.5 shadow-sm">
              <div class="space-y-1.5 min-w-0">
                <div class="flex items-center justify-between gap-2">
                  <span class="badge bg-teal-950 text-teal-300 border border-teal-700 text-[10px]">${UI.escapeHtml(lexicon)} • Lvl ${uLvl}</span>
                  <div class="flex items-center gap-1">
                    <button type="button" data-action="spells:subsys-toggle-active" data-discipline="truenaming" data-idx="${idx}" class="badge ${u.active ? 'bg-emerald-950 text-emerald-300 border-emerald-600' : 'bg-slate-950 text-slate-400 border-slate-700'} border text-[10px] font-mono cursor-pointer" title="Toggle active effect on character sheet">${u.active ? '⚡ Active' : '○ Off'}</button>
                    <span class="badge bg-slate-950 text-amber-300 border border-amber-700/70 text-[10px] font-mono">Law DC ${lawDc} (+${castsToday * 2})</span>
                  </div>
                </div>
                <button type="button" data-action="entity:inspect" data-entity-kind="utterance" data-entity-id="${UI.escapeAttr(u.id || u.baseEntryId || '')}" data-entity-name="${UI.escapeAttr(u.name || '')}" data-entity-index="${idx}" data-discipline="truenaming" class="text-left text-xs font-extrabold text-white hover:text-white cursor-pointer hover:underline block truncate max-w-full" title="Inspect / Edit in Rule Crafter">${UI.escapeHtml(u.name || 'Unnamed Utterance')}</button>
                <p class="text-[11px] text-slate-300 line-clamp-2">${UI.escapeHtml(descText)}</p>
              </div>
              <div class="pt-2 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2">
                ${targetInputHtml}
                <button type="button" data-action="spells:subsys-speak-utterance" data-idx="${idx}" class="ui-btn-sm h-7 px-3 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white border border-emerald-500/60 text-xs font-bold">📜 Speak Utterance (DC ${lawDc})</button>
              </div>
            </div>
          `;
        }).join('') : `
          <div class="col-span-full py-8 text-center text-slate-400 text-xs bg-slate-950/50 rounded-xl border border-dashed border-slate-800 space-y-2">
            <div class="text-2xl">📜</div>
            <p>No utterances learned yet. Click <strong>+ Learn Utterance</strong> above to browse Tome of Magic.</p>
          </div>
        `;

        panelEl.innerHTML = `
          <div class="bg-slate-900 border border-teal-500/60 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 shadow-md" style="background: linear-gradient(90deg, rgba(19,78,74,0.65), rgba(15,23,42,0.95), rgba(2,44,34,0.45));">
            <div class="flex items-center gap-2.5 min-w-0">
              <div class="w-9 h-9 rounded-lg bg-teal-950 border border-teal-500/60 flex items-center justify-center text-lg shrink-0">📜</div>
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-2">
                  <h3 class="font-extrabold text-white text-sm md:text-base">Truenaming &amp; Law of Resistance</h3>
                  <span class="badge bg-teal-950 text-teal-300 border border-teal-700 text-[10px] font-mono">Truespeak ${tsBonus >= 0 ? '+' : ''}${tsBonus}</span>
                  <span class="badge bg-slate-900 text-teal-200 border border-slate-700 text-[10px] font-mono">Lvl ${snap.truenamerLevel}</span>
                </div>
                <p class="text-[11px] text-teal-300">Law of Resistance DC = 15 + 2×CR + 2×Successes Today</p>
              </div>
            </div>
            <div class="flex flex-wrap items-center gap-1.5">
              <button type="button" data-action="spells:subsys-reset-truenaming" class="ui-btn-sm h-8 px-2.5 bg-slate-900 hover:bg-slate-800 text-amber-300 border border-slate-700">↺ Reset Daily DCs</button>
              <button type="button" data-action="spells:subsys-open-picker" data-discipline="truenaming" class="ui-btn-sm h-8 px-3 bg-emerald-700 hover:bg-emerald-600 text-white border border-emerald-500/60">+ Learn Utterance</button>
            </div>
          </div>
          ${pickerHtml}
          <div class="subsys-cards-grid">${cardsHtml}</div>
        `;
      }
    }

    // =========================================================================
    // PHASE R5: Delegated Event Handlers (`spells:*`)
    // Parameter order strictly `(el, data, event)` per `UI.Actions` contract
    // =========================================================================
    (function registerSpellsDelegatedActions() {
      const Actions = window.Actions || (window.UI && window.UI.Actions);
      if (!Actions || typeof Actions.register !== 'function') return;

      Actions.register('spells:toggle-discipline-drawer', (el, data, event) => {
        _disciplineDrawerOpen = !_disciplineDrawerOpen;
        renderDisciplineTopBar(character);
      });
      Actions.register('spells:subsys-open-picker', (el, data) => {
        const disc = data.discipline || window._currentMagicDiscipline;
        if (!SUBSYSTEM_PICKER_META[disc]) return;
        if (window.CalmModals && window.CalmModals.isCalmActive()) {
          window.CalmModals.openSubsysPickerModal(disc);
          return;
        }
        _subsysPickerState = (_subsysPickerState && _subsysPickerState.discipline === disc)
          ? null
          : { discipline: disc, query: '', levelFilter: 'all' };
        renderSubsystemPanel(disc);
      });
      Actions.register('spells:subsys-close-picker', (el, data) => {
        const disc = data.discipline || window._currentMagicDiscipline;
        _subsysPickerState = null;
        renderSubsystemPanel(disc);
      });
      Actions.register('spells:subsys-picker-search', (el, data) => {
        const disc = data.discipline || _subsysPickerState?.discipline;
        if (!disc) return;
        if (!_subsysPickerState) _subsysPickerState = { discipline: disc, query: '', levelFilter: 'all' };
        _subsysPickerState.query = el ? el.value : '';
        renderSubsystemPanel(disc);
        const inp = document.getElementById(`subsys-picker-search-${disc}`);
        if (inp) {
          inp.focus();
          const len = inp.value.length;
          if (typeof inp.setSelectionRange === 'function') inp.setSelectionRange(len, len);
        }
      });
      Actions.register('spells:subsys-picker-level', (el, data) => {
        const disc = data.discipline || _subsysPickerState?.discipline;
        if (!disc) return;
        if (!_subsysPickerState) _subsysPickerState = { discipline: disc, query: '', levelFilter: 'all' };
        _subsysPickerState.levelFilter = el ? el.value : 'all';
        renderSubsystemPanel(disc);
      });
      Actions.register('spells:subsys-toggle-active', (el, data) => {
        const disc = String(data.discipline || '').toLowerCase();
        const idx = Number(data.idx);
        if (!disc || !Number.isInteger(idx)) return;
        _dispatchSubsysAction({ discipline: disc, op: 'toggleActive', idx });
        patchSubsystemCockpitDOM(disc);
      });
      Actions.register('spells:subsys-remove', (el, data) => {
        const disc = String(data.discipline || '').toLowerCase();
        const idx = Number(data.idx);
        if (!disc || !Number.isInteger(idx)) return;
        _dispatchSubsysAction({ discipline: disc, op: 'remove', idx });
        patchSubsystemCockpitDOM(disc);
      });
      Actions.register('spells:subsys-picker-add', (el, data) => {
        const disc = data.discipline;
        const meta = SUBSYSTEM_PICKER_META[disc];
        if (!meta) return;
        const all = getSubsystemEntriesFromCompendium(meta.srdType);
        const found = all.find(it => (data.entryId && it.id === data.entryId) || (data.entryName && String(it.name || '').toLowerCase() === String(data.entryName).toLowerCase()));
        if (!found) return;
        const v3Snap = {
          ...(Array.isArray(found.effects) && found.effects.length > 0 ? { effects: JSON.parse(JSON.stringify(found.effects)) } : {}),
          ...(Array.isArray(found.modes) && found.modes.length > 0 ? { modes: JSON.parse(JSON.stringify(found.modes)) } : {}),
          ...(Array.isArray(found.powers) && found.powers.length > 0 ? { powers: JSON.parse(JSON.stringify(found.powers)) } : {})
        };
        const defCh = (Array.isArray(found.choices) && found.choices[0] && Array.isArray(found.choices[0].options))
          ? (found.choices[0].options[0] || '')
          : '';
        const choiceSnap = (Array.isArray(found.choices) && found.choices.length > 0)
          ? { choices: JSON.parse(JSON.stringify(found.choices)), choice: defCh, chosenOption: defCh }
          : {};
        let entry = null;
        if (disc === 'psionics') {
          entry = {
            id: found.id || '',
            name: found.name,
            level: Number(found.level ?? found.spell?.level ?? 1) || 1,
            discipline: found.spell?.discipline || 'Psionics',
            ppCost: Number(found.spell?.ppCost ?? ((Number(found.level || 1) * 2) - 1)) || 1,
            augmentable: found.spell?.augmentable !== false,
            augmentPP: 0,
            active: false,
            ...choiceSnap,
            ...v3Snap,
            shortDescription: found.shortDescription || '',
            benefit: found.shortDescription || found.description || ''
          };
        } else if (disc === 'incarnum') {
          entry = {
            id: found.id || '',
            name: found.name,
            investedEssentia: 0,
            essentia: 0,
            boundChakra: 'None',
            chakraSlots: found.spell?.chakraSlots || 'All',
            ...choiceSnap,
            ...v3Snap,
            shortDescription: found.shortDescription || '',
            benefit: found.shortDescription || found.description || ''
          };
        } else if (disc === 'pact') {
          entry = {
            id: found.id || '',
            name: found.name,
            vestigeLevel: Number(found.spell?.vestigeLvl ?? found.level ?? 1) || 1,
            bindingDc: Number(found.spell?.bindingDc ?? 15) || 15,
            pactQuality: 'good',
            showSign: false,
            cooldownRounds: 0,
            vestigeSign: found.spell?.vestigeSign || '',
            vestigeInfluence: found.spell?.vestigeInfluence || '',
            ...choiceSnap,
            ...v3Snap,
            shortDescription: found.shortDescription || '',
            benefit: found.shortDescription || found.description || ''
          };
        } else if (disc === 'shadow') {
          const tier = found.spell?.mysteryTier || 'Apprentice';
          const dailyMax = tier === 'Fundamental' ? 3 : 1;
          entry = {
            id: found.id || '',
            name: found.name,
            tier,
            level: Number(found.spell?.maneuverLvl ?? found.level ?? 1) || 1,
            dailyMax,
            usesLeft: dailyMax,
            active: false,
            ...choiceSnap,
            ...v3Snap,
            shortDescription: found.shortDescription || '',
            benefit: found.shortDescription || found.description || ''
          };
        } else if (disc === 'truenaming') {
          entry = {
            id: found.id || '',
            name: found.name,
            lexicon: found.spell?.lexicon || 'Evolving Mind',
            level: Number(found.spell?.maneuverLvl ?? found.level ?? 1) || 1,
            targetCR: 1,
            castsToday: 0,
            active: false,
            ...choiceSnap,
            ...v3Snap,
            shortDescription: found.shortDescription || '',
            benefit: found.shortDescription || found.description || ''
          };
        }
        if (!entry) return;
        const snap = getSubsystemSnapshot(disc, character);
        const addPayload = { discipline: disc, op: 'add', entry };
        if (disc === 'incarnum' && snap.maxSoulmelds !== undefined) addPayload.maxSoulmelds = snap.maxSoulmelds;
        if (disc === 'pact') {
          if (snap.maxVestiges !== undefined) addPayload.maxVestiges = snap.maxVestiges;
          if (snap.maxVestigeLevel !== undefined) addPayload.maxVestigeLevel = snap.maxVestigeLevel;
        }
        _dispatchSubsysAction(addPayload);
        const outcome = (window.CharStore && typeof window.CharStore.getLastOutcome === 'function') ? window.CharStore.getLastOutcome() : null;
        if (outcome && (outcome.status === 'cap_exceeded' || outcome.status === 'duplicate_entry')) {
          if (typeof showDiceTopToast === 'function') {
            const msg = outcome.status === 'duplicate_entry'
              ? `${found.name} is already added.`
              : (outcome.reason === 'maxVestigeLevel'
                ? `Vestige level ${outcome.vestigeLevel} exceeds your max (${outcome.maxVestigeLevel}).`
                : `Limit reached (${outcome.reason}: ${outcome.cap}).`);
            showDiceTopToast({ icon: '⚠️', title: found.name, breakdown: msg, total: 'Blocked' });
          }
          return;
        }
        patchSubsystemCockpitDOM(disc);
        if (typeof showDiceTopToast === 'function') {
          showDiceTopToast({ icon: meta.icon, title: found.name, breakdown: `Added to ${meta.title}`, total: 'Added' });
        }
      });
      Actions.register('spells:subsys-pp-delta', (el, data) => {
        const snap = getSubsystemSnapshot('psionics', character);
        _dispatchSubsysAction({
          discipline: 'psionics',
          op: 'ppDelta',
          delta: data.delta === 'restore' ? 'restore' : (Number(data.delta) || 0),
          maxPP: snap.maxPP || 0,
          currentPP: snap.currentPP || 0
        });
        patchSubsystemCockpitDOM('psionics');
      });
      Actions.register('spells:subsys-power-augment', (el, data) => {
        const idx = Number(data.idx);
        const snap = getSubsystemSnapshot('psionics', character);
        const p = snap.powers[idx];
        if (!p) return;
        const baseCost = Math.max(1, Number(p.ppCost ?? ((Number(p.level) || 1) * 2 - 1)) || 1);
        const maxAug = Math.max(0, (snap.manifesterLevel || 0) - baseCost);
        _dispatchSubsysAction({ discipline: 'psionics', op: 'powerAugment', idx, delta: Number(data.delta) || 0, maxAug });
        patchSubsystemCockpitDOM('psionics');
      });
      Actions.register('spells:subsys-power-choice', (el, data) => {
        const idx = Number(data.idx);
        if (!el || !Number.isInteger(idx)) return;
        _dispatchSubsysAction({ discipline: 'psionics', op: 'powerChoice', idx, value: String(el.value || '').trim() });
        patchSubsystemCockpitDOM('psionics');
      });
      Actions.register('spells:subsys-manifest-power', (el, data) => {
        const idx = Number(data.idx);
        const snap = getSubsystemSnapshot('psionics', character);
        const p = snap.powers[idx];
        if (!p) return;
        const baseCost = Math.max(1, Number(p.ppCost ?? ((Number(p.level) || 1) * 2 - 1)) || 1);
        const augPP = Math.max(0, Math.min(Math.max(0, (snap.manifesterLevel || 0) - baseCost), Number(p.augmentPP) || 0));
        const totalCost = baseCost + augPP;
        if (snap.currentPP < totalCost) {
          if (typeof showDiceTopToast === 'function') {
            showDiceTopToast({ icon: '⚠️', title: p.name, breakdown: `Insufficient Power Points (Need ${totalCost} PP, Have ${snap.currentPP} PP)`, total: '0 PP' });
          }
          return;
        }
        const shouldActivate = _hasSubsysPassiveBuffEffects(p);
        _dispatchSubsysAction({
          discipline: 'psionics',
          op: 'manifestPower',
          idx,
          totalCost,
          maxPP: snap.maxPP || 0,
          currentPP: snap.currentPP || 0,
          activate: shouldActivate
        });
        patchSubsystemCockpitDOM('psionics');
        if (typeof showDiceTopToast === 'function') {
          showDiceTopToast({ icon: '🧠', title: p.name, breakdown: `Manifested (${baseCost} Base + ${augPP} Augment)${shouldActivate ? ' • Active' : ''}`, total: `-${totalCost} PP` });
        }
      });
      Actions.register('spells:subsys-essentia-delta', (el, data) => {
        const idx = Number(data.idx);
        const snap = getSubsystemSnapshot('incarnum', character);
        const sm = snap.soulmelds[idx];
        if (!sm) return;
        const cur = Number(sm.investedEssentia ?? sm.essentia ?? sm.invested) || 0;
        const cap = Math.min(snap.essentiaCapacity || 1, cur + (snap.availableEssentia || 0));
        _dispatchSubsysAction({ discipline: 'incarnum', op: 'essentiaDelta', idx, delta: Number(data.delta) || 0, cap });
        patchSubsystemCockpitDOM('incarnum');
      });
      Actions.register('spells:subsys-chakra-bind', (el, data) => {
        const idx = Number(data.idx);
        if (!el || !Number.isInteger(idx)) return;
        const snap = getSubsystemSnapshot('incarnum', character);
        _dispatchSubsysAction({ discipline: 'incarnum', op: 'chakraBind', idx, slot: el.value || 'None', maxChakraBinds: snap.maxChakraBinds });
        const outcome = (window.CharStore && typeof window.CharStore.getLastOutcome === 'function') ? window.CharStore.getLastOutcome() : null;
        if (outcome && (outcome.status === 'illegal_chakra_slot' || outcome.status === 'chakra_slot_occupied' || outcome.status === 'cap_exceeded')) {
          if (typeof showDiceTopToast === 'function') {
            const reasonTxt = outcome.status === 'illegal_chakra_slot'
              ? `Slot "${outcome.slot}" is not legal for this soulmeld.`
              : (outcome.status === 'chakra_slot_occupied'
                ? `Chakra "${outcome.slot}" already has a bound soulmeld.`
                : `Max Chakra Binds (${outcome.cap}) reached.`);
            showDiceTopToast({ icon: '⚠️', title: 'Chakra Bind Blocked', breakdown: reasonTxt, total: 'Blocked' });
          }
        }
        patchSubsystemCockpitDOM('incarnum');
      });
      Actions.register('spells:subsys-binding-check', (el, data) => {
        const idx = Number(data.idx);
        const snap = getSubsystemSnapshot('pact', character);
        const v = snap.vestiges[idx];
        if (!v) return;
        const chaMod = Math.floor(((Number(character?.abilities?.cha) || 10) - 10) / 2);
        const d20 = Math.floor(Math.random() * 20) + 1;
        const mod = (snap.effectiveBinderLevel || 0) + chaMod;
        const total = d20 + mod;
        const dc = Number(v.bindingDc) || 15;
        const success = total >= dc;
        _dispatchSubsysAction({ discipline: 'pact', op: 'bindingCheck', idx, pactQuality: success ? 'good' : 'poor', showSign: !success });
        patchSubsystemCockpitDOM('pact');
        if (typeof showDiceTopToast === 'function') {
          showDiceTopToast({
            icon: '🕯️',
            title: `${v.name} Binding Check`,
            breakdown: `1d20 (${d20}) + EBL/CHA (${mod >= 0 ? '+' + mod : mod}) vs DC ${dc} • ${success ? 'Good Pact' : 'Poor Pact (Show Sign)'}`,
            total: String(total)
          });
        }
      });
      Actions.register('spells:subsys-toggle-pact', (el, data) => {
        const idx = Number(data.idx);
        if (!Number.isInteger(idx)) return;
        _dispatchSubsysAction({ discipline: 'pact', op: 'togglePact', idx });
        patchSubsystemCockpitDOM('pact');
      });
      Actions.register('spells:subsys-vestige-cooldown', (el, data) => {
        const idx = Number(data.idx);
        if (!Number.isInteger(idx)) return;
        _dispatchSubsysAction({ discipline: 'pact', op: 'vestigeCooldown', idx, mode: data.op || 'tick' });
        patchSubsystemCockpitDOM('pact');
      });
      Actions.register('spells:subsys-mystery-uses-delta', (el, data) => {
        const idx = Number(data.idx);
        if (!Number.isInteger(idx)) return;
        _dispatchSubsysAction({ discipline: 'shadow', op: 'mysteryUsesDelta', idx, delta: Number(data.delta) || 0 });
        patchSubsystemCockpitDOM('shadow');
      });
      Actions.register('spells:subsys-cast-mystery', (el, data) => {
        const idx = Number(data.idx);
        const snap = getSubsystemSnapshot('shadow', character);
        const m = snap.mysteries[idx];
        if (!m) return;
        const maxU = Math.max(1, Number(m.dailyMax) || 1);
        const curU = m.usesLeft !== undefined ? Number(m.usesLeft) : maxU;
        if (curU <= 0) return;
        const shouldActivate = _hasSubsysPassiveBuffEffects(m);
        _dispatchSubsysAction({ discipline: 'shadow', op: 'castMystery', idx, activate: shouldActivate });
        patchSubsystemCockpitDOM('shadow');
        if (typeof showDiceTopToast === 'function') {
          showDiceTopToast({ icon: '🌑', title: m.name, breakdown: `Mystery cast (${curU - 1}/${maxU} remaining)${shouldActivate ? ' • Active' : ''}`, total: '-1 Use' });
        }
      });
      Actions.register('spells:subsys-restore-mysteries', (el, data, event) => {
        _dispatchSubsysAction({ discipline: 'shadow', op: 'restoreMysteries' });
        patchSubsystemCockpitDOM('shadow');
      });
      Actions.register('spells:subsys-truespeak-cr', (el, data) => {
        const idx = Number(data.idx);
        if (!el || !Number.isInteger(idx)) return;
        const parsedCr = Number(el.value);
        _dispatchSubsysAction({ discipline: 'truenaming', op: 'truespeakCr', idx, targetCR: Number.isFinite(parsedCr) ? parsedCr : 1 });
        patchSubsystemCockpitDOM('truenaming');
      });
      Actions.register('spells:subsys-speak-utterance', (el, data) => {
        const idx = Number(data.idx);
        const snap = getSubsystemSnapshot('truenaming', character);
        const u = snap.utterances[idx];
        if (!u) return;
        const dbU = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getMasterDbEntry === 'function')
          ? RuleEngine.getMasterDbEntry(u.id || u.baseEntryId || u.name, 'Utterance')
          : null;
        const lexicon = String(u.lexicon || u.spell?.lexicon || dbU?.lexicon || dbU?.spell?.lexicon || 'Evolving Mind');
        const uLvl = Math.max(1, Number(u.level ?? u.spell?.maneuverLvl ?? dbU?.spell?.maneuverLvl ?? 1) || 1);
        const isCraftedTool = /crafted\s*tool/i.test(lexicon);
        const isPerfectedMap = /perfected\s*map/i.test(lexicon);
        const defaultBucketCR = Math.max(1, Number(character?.truenaming?.targetCR) || 1);
        const targetCR = isCraftedTool
          ? Math.max(0, Number(u.targetCR ?? 0) || 0)
          : Math.max(1, Number(u.targetCR ?? defaultBucketCR) || 1);
        const castsToday = Math.max(0, Number(u.castsToday) || 0);
        const dc = Number.isFinite(Number(u.lawOfResistanceDC))
          ? Number(u.lawOfResistanceDC)
          : (isPerfectedMap
            ? (25 + (2 * uLvl) + (2 * castsToday))
            : (isCraftedTool
              ? ((targetCR > 0 ? (15 + (2 * targetCR)) : 25) + (2 * castsToday))
              : (15 + (2 * targetCR) + (2 * castsToday))));
        const d20 = Math.floor(Math.random() * 20) + 1;
        const bonus = snap.truespeakBonus || 0;
        const total = d20 + bonus;
        const success = total >= dc;
        const shouldActivate = success && _hasSubsysPassiveBuffEffects(u);
        _dispatchSubsysAction({ discipline: 'truenaming', op: 'speakUtterance', idx, success, activate: shouldActivate });
        patchSubsystemCockpitDOM('truenaming');
        if (typeof showDiceTopToast === 'function') {
          showDiceTopToast({
            icon: '📜',
            title: `${u.name} (Truespeak)`,
            breakdown: `1d20 (${d20}) ${bonus >= 0 ? '+' : ''}${bonus} vs Law DC ${dc} • ${success ? `SUCCESS (Next DC ${dc + 2})${shouldActivate ? ' • Active' : ''}` : 'FAILED (DC unchanged)'}`,
            total: String(total)
          });
        }
      });
      Actions.register('spells:subsys-reset-truenaming', (el, data, event) => {
        _dispatchSubsysAction({ discipline: 'truenaming', op: 'resetTruenaming' });
        patchSubsystemCockpitDOM('truenaming');
      });

      Actions.register('spells:prepared-filter-level', (el, data, event) => {
        const lvl = data.level === 'all' ? 'all' : Number(data.level);
        setPreparedFilterLevel(lvl);
      });
      Actions.register('spells:cast-prepared', (el, data, event) => {
        castPreparedSpellDirectly(Number(data.idx));
      });
      Actions.register('spells:delete-prepared', (el, data, event) => {
        deletePreparedSpell(Number(data.idx));
      });
      Actions.register('spells:edit-metamagic', (el, data, event) => {
        openPreparedMetamagicModal(data.discipline || 'prepared', Number(data.idx), data.instanceId || '');
      });
      Actions.register('spells:metamagic-modal-refresh', (el, data, event) => {
        refreshPreparedMetamagicModalPreview();
      });
      Actions.register('spells:metamagic-modal-apply', (el, data, event) => {
        applyPreparedMetamagicModal();
      });
      Actions.register('spells:metamagic-modal-close', (el, data, event) => {
        const m = document.getElementById('preparedMetamagicModal');
        if (m) m.remove();
      });
      Actions.register('spells:open-prepared-picker', (el, data, event) => {
        openPreparedSpellPickerForLevel(Number(data.level));
      });
      Actions.register('spells:open-spellbook-picker', (el, data, event) => {
        openSpellbookPicker(data.classId || '');
      });
      Actions.register('spells:toggle-spellbook-panel', (el, data, event) => {
        _spellbookPanelOpen = _spellbookPanelOpen === false;
        const classesStatus = checkCharacterMagicClasses();
        renderPreparedDisciplineView(classesStatus.hasPrepared);
      });
      Actions.register('spells:add-cantrips-spellbook', (el, data, event) => {
        addCoreCantripsToSpellbook(data.classId || '');
      });
      Actions.register('spells:prepare-from-spellbook', (el, data, event) => {
        if (data.entryId) prepareSpellFromSpellbook(data.entryId, []);
      });
      Actions.register('spells:prepare-from-spellbook-meta', (el, data, event) => {
        if (data.entryId) openPrepareFromSpellbookMetamagicModal(data.entryId);
      });
      Actions.register('spells:toggle-spell-mastery', (el, data, event) => {
        if (data.entryId && typeof CharStore !== 'undefined') {
          CharStore.dispatch({ type: 'spells/toggleSpellMastery', payload: { entryId: data.entryId }, meta: { label: 'Toggle Spell Mastery' } });
          renderAll({ skipRecompute: true });
        }
      });
      Actions.register('spells:remove-from-spellbook', (el, data, event) => {
        if (data.entryId && typeof CharStore !== 'undefined') {
          CharStore.dispatch({ type: 'spells/removeFromSpellbook', payload: { entryId: data.entryId }, meta: { label: 'Remove Spellbook Entry' } });
          renderAll({ skipRecompute: true });
        }
      });
      Actions.register('spells:open-spontaneous-config', (el, data, event) => {
        openDivineSpontaneousConfigModal();
      });
      Actions.register('spells:apply-spontaneous-config', (el, data, event) => {
        applyDivineSpontaneousConfigModal();
      });
      Actions.register('spells:close-spontaneous-config', (el, data, event) => {
        const m = document.getElementById('divineSpontaneousConfigModal');
        if (m) m.remove();
      });
      Actions.register('spells:lock-neutral-energy', (el, data, event) => {
        const chosen = data.mode === 'inflict' ? 'inflict' : 'cure';
        let didLock = true;
        if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
          CharStore.dispatch({
            type: 'spells/toggleClericSpontaneousMode',
            payload: { mode: chosen, lockPermanent: true },
            meta: { label: `Lock Cleric Energy Channel (${chosen})` }
          });
          const out = CharStore.getLastOutcome();
          didLock = Boolean(out && out.status === 'cleric_spont_mode_updated');
        } else {
          if (!character.spellcasting) character.spellcasting = {};
          character.spellcasting.clericSpontaneousMode = chosen;
          character.spellcasting.energyChannel = chosen === 'inflict' ? 'negative' : 'positive';
          character.spellcasting.energyChannelLocked = true;
          saveStateToStorage(true);
        }
        renderAll();
        openDivineSpontaneousConfigModal();
        if (didLock) {
          showDiceTopToast({
            icon: chosen === 'inflict' ? '💀' : '💚',
            title: 'Energy Channel Permanently Locked (PHB p. 32)',
            breakdown: chosen === 'inflict'
              ? 'Neutral Cleric permanently chose Negative Energy (Inflict Wounds / Rebuke Undead).'
              : 'Neutral Cleric permanently chose Positive Energy (Cure Wounds / Turn Undead).',
            total: chosen === 'inflict' ? 'Inflict 🔒' : 'Cure 🔒'
          });
        }
      });
      Actions.register('spells:dm-reset-neutral-energy', async (el, data, event) => {
        const confirmed = (typeof DnDUI !== 'undefined' && typeof DnDUI.confirm === 'function')
          ? await DnDUI.confirm({
            title: 'DM Override — Unlock Energy Channel',
            message: 'D&D 3.5e RAW (PHB p. 32) states a Neutral Cleric\'s Positive/Negative Energy choice is permanent. Unlock it with DM Override?',
            confirmText: 'Unlock (DM Override)',
            cancelText: 'Cancel'
          })
          : false;
        if (!confirmed) return;
        if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
          CharStore.dispatch({
            type: 'spells/toggleClericSpontaneousMode',
            payload: { unlock: true, dmOverride: true },
            meta: { label: 'DM Override: Unlock Cleric Energy Channel' }
          });
        } else if (character.spellcasting) {
          character.spellcasting.energyChannelLocked = false;
          saveStateToStorage(true);
        }
        renderAll();
        openDivineSpontaneousConfigModal();
      });
      Actions.register('spells:restore-all-prepared', (el, data, event) => {
        restoreAllPreparedSlots();
      });
      Actions.register('spells:open-slots-modal', (el, data, event) => {
        openSpellSlotsModal(undefined, data.discipline || data.source || window.currentCompactSlotsSource || undefined);
      });
      Actions.register('spells:prepared-filter-refresh', (el, data, event) => {
        renderPreparedDisciplineView(data.hasPrepared === 'true');
      });
      Actions.register('spells:divine-filter-level', (el, data, event) => {
        const lvl = data.level === 'all' ? 'all' : Number(data.level);
        setDivineFilterLevel(lvl);
      });
      Actions.register('spells:cast-cleric-spontaneous', (el, data, event) => {
        castClericSpontaneousConversion(Number(data.idx));
      });
      Actions.register('spells:cast-divine', (el, data, event) => {
        castDivineSpellDirectly(Number(data.idx));
      });
      Actions.register('spells:delete-divine', (el, data, event) => {
        deleteDivineSpell(Number(data.idx));
      });
      Actions.register('spells:open-divine-picker', (el, data, event) => {
        openDivineSpellPickerForLevel(Number(data.level), data.domain === 'true');
      });
      Actions.register('spells:open-divine-domain-row', (el, data, event) => {
        const lvl = Number(data.level);
        if (data.hasDomains === 'true') {
          openDivineSpellPickerForLevel(lvl, true);
        } else if (typeof openClericDomainPickerModal === 'function') {
          openClericDomainPickerModal(0, 0);
        } else {
          openDivineSpellPickerForLevel(lvl, true);
        }
      });
      Actions.register('spells:roll-turn-undead', (el, data, event) => {
        rollTurnUndeadCheck(data.poolId || 'undead', false);
      });
      Actions.register('spells:activate-domain-power', (el, data, event) => {
        activateClericDomainPower(data.powerId || '');
      });
      Actions.register('spells:open-domain-picker-modal', (el, data, event) => {
        if (typeof openClericDomainPickerModal === 'function') {
          openClericDomainPickerModal(0, 0);
        }
      });
      Actions.register('spells:toggle-cleric-spontaneous', (el, data, event) => {
        toggleClericSpontaneousMode();
      });
      Actions.register('spells:restore-all-divine', (el, data, event) => {
        restoreAllDivineSlots();
      });
      Actions.register('spells:divine-filter-refresh', (el, data, event) => {
        renderDivineDisciplineView(data.hasDivine === 'true');
      });
      Actions.register('spells:switch-compact-source', (el, data, event) => {
        switchCompactSlotsSource(data.source || 'spontaneous');
      });
      Actions.register('spells:use-or-recover-maneuver', (el, data, event) => {
        useOrRecoverManeuver(Number(data.idx));
      });
      Actions.register('spells:toggle-maneuver-readied', (el, data, event) => {
        toggleManeuverReadied(data.name || '');
      });
      Actions.register('spells:open-ready-maneuver-modal', (el, data, event) => {
        openReadyManeuverFromPoolModal(Number(data.slotIdx) || 0);
      });
      Actions.register('spells:maneuver-type-filter', (el, data, event) => {
        setManeuverTypeFilter(data.typeKey || 'all');
      });
      Actions.register('spells:roll-formula', (el, data, event) => {
        rollSpellOrManeuverFormula(data.expr || '', unescape(data.title || ''));
      });
      Actions.register('spells:delete-maneuver', (el, data, event) => {
        deleteManeuverFromLibrary(data.name || '', data.stance === 'true');
      });
      Actions.register('spells:open-maneuver-picker', (el, data, event) => {
        openManeuverPickerModal(data.pickerType || 'Maneuver', data.level !== undefined ? data.level : 'all');
      });
      Actions.register('spells:select-stance', (el, data, event) => {
        selectStanceDirectly(data.name || '');
      });
      Actions.register('spells:learn-maneuver-from-ready-modal', (el, data, event) => {
        closeReadyManeuverFromPoolModal();
        openManeuverPickerModal('Maneuver');
      });
      Actions.register('spells:ready-maneuver-from-modal', (el, data, event) => {
        readyKnownManeuverFromModal(data.name || '');
      });
      Actions.register('spells:close-ready-maneuver-modal', (el, data, event) => {
        closeReadyManeuverFromPoolModal();
      });
      Actions.register('spells:spont-filter-level', (el, data, event) => {
        const lvl = data.level === 'all' ? 'all' : Number(data.level);
        setSpellFilterLevel(lvl);
      });
      Actions.register('spells:roll-touch-attack', (el, data, event) => {
        rollSpellTouchAttack(Number(data.idx));
      });
      Actions.register('spells:cast-spontaneous', (el, data, event) => {
        castSpellDirectly(Number(data.idx));
      });
      Actions.register('spells:delete-known', (el, data, event) => {
        deleteKnownSpell(Number(data.idx));
      });
      Actions.register('spells:open-row-menu', (el, data, event) => {
        if (event) event.stopPropagation();
        const existing = document.getElementById('spell-row-options-menu');
        const sameAnchor = existing && existing._anchorEl === el;
        if (existing) existing.remove();
        if (sameAnchor || !el || !character) return;

        const discipline = String(data.discipline || 'spontaneous');
        const idx = Number(data.idx);
        const list = discipline === 'prepared'
          ? (character.spellcasting?.preparedSpells || [])
          : (discipline === 'divine' ? (character.spellcasting?.divineSpells || []) : (character.spellcasting?.knownSpells || character.spellcasting?.spellsKnown || []));
        const sp = list[idx];
        if (!sp) return;

        const spName = String(sp.name || '').trim();
        const spLvl = Number(sp.effectiveSlotLevel ?? sp.slotLevel ?? sp.level) || 0;
        const routines = Array.isArray(character.spellcasting?.routines) ? character.spellcasting.routines : [];
        const existingRoutine = routines.find(r => r && String(r.spellName || r.name || '').toLowerCase() === spName.toLowerCase());
        const specialMeta = resolveSpecialSpellMeta(sp);
        const delAction = discipline === 'prepared' ? 'spells:delete-prepared' : (discipline === 'divine' ? 'spells:delete-divine' : 'spells:delete-known');

        const menu = document.createElement('div');
        menu.id = 'spell-row-options-menu';
        menu._anchorEl = el;
        menu.className = 'fixed z-50 rounded-xl bg-slate-900 border border-slate-700 shadow-2xl p-1 text-xs text-slate-200';
        menu.style.minWidth = '185px';
        menu.style.zIndex = '9999';
        menu.innerHTML = `
          ${specialMeta ? `
          <button type="button" data-menu-preset="1" class="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-indigo-900 text-indigo-200 font-bold flex items-center gap-2 transition cursor-pointer">
            <span>⚙️</span>
            <span>Configure Preset</span>
          </button>` : ''}
          <button type="button" data-menu-routine="1" class="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-amber-950/70 text-amber-200 font-bold flex items-center gap-2 transition cursor-pointer">
            <span>☀️</span>
            <span>${existingRoutine ? 'Remove from Routine' : 'Add to Morning Routine'}</span>
          </button>
          <button type="button" data-action="${delAction}" data-idx="${idx}" data-menu-close="1" class="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-rose-900 text-rose-300 font-bold flex items-center gap-2 transition cursor-pointer">
            <span>🗑️</span>
            <span>Remove Spell</span>
          </button>
        `;
        document.body.appendChild(menu);

        const rect = el.getBoundingClientRect();
        const menuW = menu.offsetWidth || 190;
        const menuH = menu.offsetHeight || 74;
        const left = Math.max(8, Math.min(window.innerWidth - menuW - 8, rect.right - menuW));
        const top = (rect.bottom + menuH + 8 <= window.innerHeight) ? (rect.bottom + 4) : Math.max(8, rect.top - menuH - 4);
        menu.style.left = `${left}px`;
        menu.style.top = `${top}px`;

        const cleanup = () => {
          if (menu.parentNode) menu.remove();
          document.removeEventListener('click', onDocClick);
          document.removeEventListener('keydown', onKey);
        };
        const onDocClick = (ev) => {
          if (!menu.contains(ev.target) && ev.target !== el) cleanup();
        };
        const onKey = (ev) => {
          if (ev.key === 'Escape') cleanup();
        };
        menu.querySelector('[data-menu-preset]')?.addEventListener('click', (ev) => {
          ev.stopPropagation();
          cleanup();
          if (specialMeta) {
            document.dispatchEvent(new CustomEvent('e6:open-modal', {
              detail: {
                kind: specialMeta.kind,
                preset: { spellId: specialMeta.spellId, tier: specialMeta.tier, kind: specialMeta.ctgKind, configureOnly: true }
              }
            }));
          }
        });
        menu.querySelector('[data-menu-routine]')?.addEventListener('click', (ev) => {
          ev.stopPropagation();
          cleanup();
          if (existingRoutine && typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
            CharStore.dispatch({
              type: 'spells/removeRoutine',
              payload: { id: existingRoutine.id },
              meta: { label: `Remove Morning Routine: ${spName}` }
            });
            if (typeof renderAll === 'function') renderAll({ skipRecompute: true });
          } else {
            document.dispatchEvent(new CustomEvent('e6:open-modal', {
              detail: { kind: 'routine', preset: { spellName: spName, discipline, slotLevel: spLvl } }
            }));
          }
        });
        menu.querySelector('[data-menu-close]')?.addEventListener('click', () => cleanup());
        setTimeout(() => {
          document.addEventListener('click', onDocClick);
          document.addEventListener('keydown', onKey);
        }, 0);
      });
      Actions.register('spells:configure-preset', (el, data, event) => {
        if (event) event.stopPropagation();
        const kind = String(data.kind || '');
        if (!kind) return;
        document.dispatchEvent(new CustomEvent('e6:open-modal', {
          detail: {
            kind,
            preset: { spellId: data.spellId || '', tier: data.tier || '', kind: data.ctgKind || '', configureOnly: true }
          }
        }));
      });
      Actions.register('spells:open-spont-picker', (el, data, event) => {
        openSpellPickerForSpecificLevel(Number(data.level));
      });
      Actions.register('spells:add-picker-item', (el, data, event) => {
        toggleSpellPickerAddMenu(el, data.name || '');
      });
      Actions.register('spells:add-picker-with-mm', (el, data, event) => {
        closeSpellPickerAddMenu();
        const featId = String(data.featId || '').trim();
        let mm = [];
        if (featId && typeof RuleEngine !== 'undefined' && typeof RuleEngine.getOwnedMetamagicFeats === 'function') {
          const def = (RuleEngine.getOwnedMetamagicFeats(character) || []).find(f => f.featId === featId);
          if (def) {
            const entry = { featId: def.featId, name: def.name };
            if (def.variableSlot || def.isHeighten) entry.heightenDelta = 1;
            mm = [entry];
          }
        }
        addMasterDbItemToCharacter(data.name || '', mm);
      });
      Actions.register('spells:picker-results-refresh', (el, data, event) => {
        if (window.CalmModals && typeof window.CalmModals.isOpen === 'function' && window.CalmModals.isOpen('calm-modal-learn')) {
          window.CalmModals.refreshLearnModal();
          return;
        }
        renderSpellPickerResults();
      });
      Actions.register('spells:toggle-homebrew', (el, data, event) => {
        toggleDisciplineHomebrew(data.discipline || '');
      });
      Actions.register('spells:custom-class-rogue-preset', (el, data, event) => {
        applyAdventurerRoguePreset();
      });
      Actions.register('spells:custom-class-template-change', (el, data, event) => {
        loadClassTemplateIntoCustomModal(el ? el.value : '');
      });
      Actions.register('spells:custom-class-load-template', (el, data, event) => {
        loadClassTemplateIntoCustomModal(document.getElementById('custom-class-template-select')?.value || '');
      });
      Actions.register('spells:custom-class-type-change', (el, data, event) => {
        onCustomClassMaxLevelChange();
      });
      Actions.register('spells:custom-class-max-level-change', (el, data, event) => {
        renderCustomClassLevelEditorRows();
      });
      Actions.register('spells:toggle-feat-pin', (el, data, event) => {
        if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
        toggleFeatPinActiveState(unescape(data.target || ''));
      });
      Actions.register('spells:clear-feat-target-weapon', (el, data, event) => {
        if (typeof window.clearFeatModalTargetSelection === 'function') window.clearFeatModalTargetSelection();
      });
      Actions.register('spells:select-feat-target-weapon', (el, data, event) => {
        if (typeof window.selectFeatModalTargetWeapon === 'function') {
          let decoded = data.weapon || '';
          try { decoded = decodeURIComponent(decoded); } catch (_) { decoded = unescape(decoded); }
          window.selectFeatModalTargetWeapon(decoded);
        }
      });
      Actions.register('spells:feat-target-select-change', (el, data, event) => {
        onFeatTargetSelectChanged();
      });
      Actions.register('spells:roll-ability-tactical-dice', (el, data, event) => {
        rollAbilityTacticalDice(
          unescape(data.formula || ''),
          unescape(data.label || ''),
          data.mode || 'damage',
          data.actionType ? unescape(data.actionType) : undefined
        );
      });
      Actions.register('spells:switch-discipline', (el, data, event) => {
        if (data && data.tab && typeof switchMagicDisciplineTab === 'function') {
          switchMagicDisciplineTab(data.tab);
        }
      });
      Actions.register('spells:restore-all', (el, data, event) => {
        if (typeof restoreAllSpellSlots === 'function') restoreAllSpellSlots();
      });
      Actions.register('spells:render-known-spells', (el, data, event) => {
        if (typeof renderKnownSpells === 'function') renderKnownSpells();
      });
      Actions.register('maneuver:recover-all', (el, data, event) => {
        if (typeof recoverAllManeuvers === 'function') recoverAllManeuvers();
      });
      Actions.register('maneuver:stance-change', (el, data, event) => {
        if (typeof onStanceChange === 'function') onStanceChange();
      });
      Actions.register('maneuver:render-maneuvers', (el, data, event) => {
        if (typeof renderManeuvers === 'function') renderManeuvers();
      });
      Actions.register('maneuver:open-picker', (el, data, event) => {
        if (typeof openManeuverPickerModal === 'function') {
          openManeuverPickerModal((data && data.type) || 'Maneuver');
        }
      });
      Actions.register('spells:trigger-picker-rm', (el, data, event) => {
        if (typeof triggerSpellPickerAiSearch === 'function') {
          triggerSpellPickerAiSearch();
        }
      });

      if (window.CalmModals && typeof window.CalmModals.registerBridge === 'function') {
        window.CalmModals.registerBridge('spells', {
          getRawPoolOverride: () => _spellPickerPoolOverride,
          setPoolOverride: (v) => { _spellPickerPoolOverride = v || null; },
          getMetamagic: () => Array.isArray(_spellPickerMetamagic) ? _spellPickerMetamagic : [],
          setMetamagic: (arr) => { _spellPickerMetamagic = Array.isArray(arr) ? arr : []; },
          resetCatalogCache: () => { _spellCatalogCacheKey = ''; },
          getCombinedCatalog: () => getCombinedSpellManeuverCatalog(),
          isChildEntry: (it) => isMasterDbChildEntry(it),
          isMatchingSource: (it, src) => isSpellMatchingTargetSource(it, src),
          resolveAutoSource: (pool) => resolveAutoSpellFilterSource(pool),
          resolveLevel: (it, pool, src) => resolveSpellLevelForPool(it, pool, src),
          formatClassLevels: (it) => formatSpellClassLevelsSummary(it),
          formatAction: (it) => formatSrdSpellAction(it),
          stripHtml: (s) => stripSpellHtml(s),
          getChildren: (it) => getSpellOrManeuverChildren(it),
          getInitiatorInfo: () => getInitiatorInfo(),
          checkDisciplinePrereq: (it, ch) => checkMartialDisciplinePrereq(it, ch),
          computeRemainingCeilings: (known, ceilings) => computeRemainingMartialSlotCeilings(known, ceilings),
          getKnownQuota: (lvl) => getSpellsKnownQuota(lvl),
          getPrepMmInfo: (sp) => getPreparedSpellMetamagicInfo(sp),
          getDomains: (ch) => (typeof getCharacterClericDomains === 'function' ? getCharacterClericDomains(ch) : []),
          hasDomainCap: (ch) => (typeof hasClericDomainCapability === 'function' ? hasClericDomainCapability(ch) : false),
          getSpellsView: () => (typeof getSpellsView === 'function' ? getSpellsView() : null),
          addPickerItem: (escapedName, mmOverride) => addMasterDbItemToCharacter(escapedName, mmOverride),
          readyManeuver: (escapedName) => readyKnownManeuverFromModal(escapedName),
          triggerAiSearch: (q) => triggerSpellPickerAiSearch(q),
          getSubsystemMeta: (disc) => SUBSYSTEM_PICKER_META[disc] || null,
          getSubsystemEntries: (srdType) => getSubsystemEntriesFromCompendium(srdType),
          getSpellbookClassId: () => (typeof getActiveSpellbookClassId === 'function' ? getActiveSpellbookClassId() : '')
        });
      }
    })();


