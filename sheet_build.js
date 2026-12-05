/**
 * ============================================================================
 * Joyful-Fermi D&D 3.5e — Calm Build Lens (`sheet_build.js`, Phase 3 Stage 3)
 * Owns `#tab-core` & `#tab-defense` on Calm Desktop (`>= 1024px`) via
 * `Sheet.regions.claim('core', 'sheet_build')`.
 *
 * Architecture:
 *  - Top Command Bar (`Search` | `+ Level Up` · `⚙ Rules` · `⚙️ Layout`).
 *  - Contextual Next Steps Strip (auto-hides when 0 pending choices remain).
 *  - Card 1 (`identity`): Collapsible Identity & Base Stats Drawer (auto-open on
 *    fresh Level 1 characters, collapsed 1-line summary on established characters).
 *  - Card 2 (`progression`): Level Progression roadmap with stacked horizontal
 *    bands (Class Features, Feats, Bonus & Ability), V3 Rule Blocks, inline stats.
 *  - Card 3 (`skills`): Airy 2-Column Skills Matrix with `★` Class Star,
 *    locked 0-rank trained-only indicator, rank steppers, d20 roll & pin.
 *  - ZERO `window.<name> =` globals (`Sheet.build` only).
 *  - ZERO inline `on*=` attributes (`Actions.register` delegation only).
 *  - ZERO `U+1F3B2` die emoji (uses `getDiceIconSvg` / polyhedral SVG).
 * ============================================================================
 */
(function (root) {
  'use strict';

  const STORAGE_BUILD_LAYOUT_KEY = 'dnd35_calm_build_layout_v1';
  const STORAGE_BUILD_COLLAPSED_KEY = 'dnd35_calm_build_collapsed_v1';

  const CARD_DEFS = [
    { key: 'identity',    icon: '📜', label: 'Identity & Base Stats',  short: 'Identity',    tone: 'accent' },
    { key: 'progression', icon: '📈', label: 'Level Progression',      short: 'Progression', tone: 'cyan' },
    { key: 'skills',      icon: '🎯', label: 'Skills Matrix',          short: 'Skills',      tone: 'emerald' }
  ];
  const DEFAULT_BUILD_ORDER = CARD_DEFS.map(c => c.key);
  const DEFAULT_HIDDEN_CARDS = [];
  const CARD_META = {};
  CARD_DEFS.forEach(c => { CARD_META[c.key] = c; });

  const STAT_META = [
    { key: 'str', code: 'STR', name: 'Strength' },
    { key: 'dex', code: 'DEX', name: 'Dexterity' },
    { key: 'con', code: 'CON', name: 'Constitution' },
    { key: 'int', code: 'INT', name: 'Intelligence' },
    { key: 'wis', code: 'WIS', name: 'Wisdom' },
    { key: 'cha', code: 'CHA', name: 'Charisma' }
  ];
  const ALIGNMENTS = [
    'Lawful Good', 'Neutral Good', 'Chaotic Good',
    'Lawful Neutral', 'True Neutral', 'Chaotic Neutral',
    'Lawful Evil', 'Neutral Evil', 'Chaotic Evil'
  ];
  const ALIGN_CODES = {
    'Lawful Good': 'LG', 'Neutral Good': 'NG', 'Chaotic Good': 'CG',
    'Lawful Neutral': 'LN', 'True Neutral': 'N', 'Chaotic Neutral': 'CN',
    'Lawful Evil': 'LE', 'Neutral Evil': 'NE', 'Chaotic Evil': 'CE'
  };
  const SIZES = [
    { name: 'Fine', mod: '+8 AC/Atk · +16 Hide' },
    { name: 'Diminutive', mod: '+4 AC/Atk · +12 Hide' },
    { name: 'Tiny', mod: '+2 AC/Atk · +8 Hide' },
    { name: 'Small', mod: '+1 AC/Atk · +4 Hide' },
    { name: 'Medium', mod: '+0 AC/Atk · +0 Hide' },
    { name: 'Large', mod: '-1 AC/Atk · -4 Hide' },
    { name: 'Huge', mod: '-2 AC/Atk · -8 Hide' },
    { name: 'Gargantuan', mod: '-4 AC/Atk · -12 Hide' },
    { name: 'Colossal', mod: '-8 AC/Atk · -16 Hide' }
  ];
  const GENDERS = ['Male', 'Female', 'Non-Binary', 'Unspecified'];

  const D20_SVG_FALLBACK = '<svg width="14" height="14" viewBox="0 0 100 100" fill="none" aria-hidden="true"><polygon points="50,4 90,27 90,73 50,96 10,73 10,27" fill="currentColor" fill-opacity="0.14" stroke="currentColor" stroke-width="6" stroke-linejoin="round"/><polygon points="28,33 72,33 50,73" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="5" stroke-linejoin="round"/><text x="50" y="58" text-anchor="middle" fill="currentColor" font-size="24" font-weight="900" font-family="system-ui,sans-serif">20</text></svg>';
  const EYE_OPEN_SVG = '<svg class="calm-eye-ico" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>';
  const EYE_OFF_SVG = '<svg class="calm-eye-ico" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>';

  const _dirtyCards = new Set(['command', 'nextSteps', ...DEFAULT_BUILD_ORDER]);
  let _rafId = 0;
  let _booted = false;
  let _layoutPopoverAnchor = null;

  const _state = {
    charSig: '',
    search: '',
    showPlanned: true,
    skillFilter: 'class',     // 'all' | 'class' | 'trained'
    skillStatFilter: 'all',   // 'all' | 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha'
    collapsed: {}
  };

  try {
    if (typeof localStorage !== 'undefined') {
      const savedCol = localStorage.getItem(STORAGE_BUILD_COLLAPSED_KEY);
      if (savedCol) {
        const parsed = JSON.parse(savedCol);
        if (parsed && typeof parsed === 'object') Object.assign(_state.collapsed, parsed);
      }
      const sf = localStorage.getItem('dnd35_skill_filter');
      if (sf && ['all', 'class', 'trained'].includes(sf)) _state.skillFilter = sf;
      const ssf = localStorage.getItem('dnd35_skill_stat_filter');
      if (ssf) _state.skillStatFilter = String(ssf).toLowerCase();
    }
  } catch (err) {
    if (typeof root.reportError === 'function') root.reportError('sheet_build:loadPrefs', err);
  }

  function _saveCollapsed() {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_BUILD_COLLAPSED_KEY, JSON.stringify(_state.collapsed));
      }
    } catch (err) {
      if (typeof root.reportError === 'function') root.reportError('sheet_build:saveCollapsed', err);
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

  function _getBridge(name) {
    if (root.CalmModals && typeof root.CalmModals.getBridge === 'function') {
      return root.CalmModals.getBridge(name);
    }
    return null;
  }

  function _getDoc() {
    if (root.CharStore && typeof root.CharStore.getDoc === 'function') {
      const d = root.CharStore.getDoc();
      if (d) return d;
    }
    return root.character || null;
  }

  function _getDerived(doc) {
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
    if (doc && root.RuleEngine && typeof root.RuleEngine.deriveSheet === 'function') {
      return root.RuleEngine.deriveSheet(doc, Array.isArray(root.masterDb) ? root.masterDb : []);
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

  function _isBuildLensActive() {
    if (typeof document === 'undefined' || !document.documentElement) return false;
    if (document.documentElement.dataset.calmLens === 'build') return true;
    const tab = document.getElementById('tab-core');
    return Boolean(tab && !tab.classList.contains('hidden'));
  }

  function _syncOwnership() {
    if (!root.Sheet || !root.Sheet.regions) return false;
    const isCalm = _isCalmDesktop();
    const wasOwned = root.Sheet.regions.owns('core');
    if (isCalm) {
      root.Sheet.regions.claim('core', 'sheet_build');
      root.Sheet.regions.claim('defense', 'sheet_build');
      if (typeof document !== 'undefined' && document.documentElement) {
        document.documentElement.dataset.calmBuildOwned = '1';
      }
    } else {
      root.Sheet.regions.release('core', 'sheet_build');
      root.Sheet.regions.release('defense', 'sheet_build');
      if (typeof document !== 'undefined' && document.documentElement) {
        delete document.documentElement.dataset.calmBuildOwned;
      }
      if (wasOwned) {
        const mount = typeof document !== 'undefined' ? document.getElementById('calm-build-root') : null;
        if (mount) mount.innerHTML = '';
        _dirtyCards.add('command');
        _dirtyCards.add('nextSteps');
        DEFAULT_BUILD_ORDER.forEach(id => _dirtyCards.add(id));
        _closePopover();
        try {
          if (typeof root.renderLevelProgression === 'function') root.renderLevelProgression();
          if (typeof root.renderSkills === 'function') root.renderSkills();
        } catch (err) {
          if (typeof root.reportError === 'function') root.reportError('sheet_build:releaseSync', err);
        }
      }
    }
    return isCalm;
  }

  function _getCharSignature(doc) {
    if (!doc) return '';
    return doc.id ? String(doc.id) : String(doc.name || '');
  }

  function _getCardLayout(doc) {
    if (root.UI && root.UI.Calm && root.UI.Calm.Layout) {
      const cfg = root.UI.Calm.Layout.load(STORAGE_BUILD_LAYOUT_KEY, doc, DEFAULT_BUILD_ORDER);
      if (Array.isArray(cfg.order)) cfg.order = cfg.order.filter(id => id !== 'ledger');
      if (Array.isArray(cfg.hidden)) cfg.hidden = cfg.hidden.filter(id => id !== 'ledger');
      if (Array.isArray(cfg.preview)) cfg.preview = cfg.preview.filter(id => id !== 'ledger');
      if (cfg.spans && typeof cfg.spans === 'object') delete cfg.spans.ledger;
      return cfg;
    }
    return { order: DEFAULT_BUILD_ORDER.slice(), spans: {}, hidden: DEFAULT_HIDDEN_CARDS.slice(), preview: [] };
  }

  function _saveCardLayout(doc, cfg) {
    if (root.UI && root.UI.Calm && root.UI.Calm.Layout) {
      root.UI.Calm.Layout.save(STORAGE_BUILD_LAYOUT_KEY, doc, cfg, DEFAULT_BUILD_ORDER);
    }
  }

  function _stripPrefix(raw) {
    return String(raw || '')
      .replace(/^[🌟🎖️⚔️⚠️🔮💪🧬✨⚜️\s]+(\[.*?\])?\s*/i, '')
      .replace(/^Homebrew:\s*/i, '')
      .replace(/^Flaw:\s*/i, '')
      .trim();
  }

  function _formatClassDisplay(rawName) {
    const raw = String(rawName || 'Class').trim();
    const m = raw.match(/^(.+?)\s*\(([^)]+)\)\s*$/);
    if (!m) return { main: raw, sub: '' };
    const cleanSub = m[2].replace(/\s*\bvariant\b/gi, '').replace(/\s{2,}/g, ' ').trim();
    return { main: m[1].trim(), sub: cleanSub };
  }

  function _formatClassShort(rawName) {
    const p = _formatClassDisplay(rawName);
    return p.sub ? `${p.main} (${p.sub})` : p.main;
  }

  function _isClericClass(className, doc) {
    const raw = String(className || '').trim();
    if (!raw) return false;
    const def = (root.RuleEngine && typeof root.RuleEngine.getClassDef === 'function')
      ? root.RuleEngine.getClassDef(raw, doc, { allowLazyLoad: false })
      : null;
    const cid = String(def?.id || '').toLowerCase().trim();
    const baseId = String(def?.baseClassId || '').toLowerCase().trim();
    const replaces = Array.isArray(def?.replaces) ? def.replaces.map(x => String(x).toLowerCase()) : [];
    if (cid === 'cls-cleric' || baseId === 'cls-cleric' || cid.startsWith('cls-cleric-') || cid === 'cls-cloistered-cleric') return true;
    if (replaces.includes('cls-cleric')) return true;
    return /\bcleric\b/i.test(raw) && !/paladin|favored/i.test(raw);
  }

  function _getActiveTemplateNames(doc) {
    const rawArr = Array.isArray(doc?.templates) ? doc.templates.filter(Boolean) : [];
    if (rawArr.length === 0) return [];
    if (root.RuleEngine && typeof root.RuleEngine.getCharacterActiveTemplateEntries === 'function') {
      const entries = root.RuleEngine.getCharacterActiveTemplateEntries(doc) || [];
      if (entries.length >= rawArr.length) {
        return entries.map(e => e && e.name).filter(Boolean);
      }
    }
    const hb = _getBridge('hud');
    return rawArr.map(t => {
      const key = typeof t === 'object' ? (t.id || t.name || '') : String(t);
      const resolved = hb && typeof hb.resolveTemplate === 'function' ? hb.resolveTemplate(key) : null;
      return (resolved && resolved.name) || (typeof t === 'object' && t.name) || key;
    }).filter(Boolean);
  }

  function _formatRacialGainLabel(rawName) {
    const clean = _stripPrefix(rawName);
    const m = clean.match(/^([+-]\d+)\s+(?:([A-Za-z][A-Za-z ]*?)\s+)?→\s*(.+?)(?:\s*\(scales\))?$/i);
    if (!m) return clean.replace(/\s*\(scales\)\s*$/i, '').trim();
    const signed = m[1];
    const rawType = (m[2] || '').trim();
    let target = m[3].trim();
    if (target.includes(',')) {
      const abbr = { Strength: 'STR', Dexterity: 'DEX', Constitution: 'CON', Intelligence: 'INT', Wisdom: 'WIS', Charisma: 'CHA' };
      target = target.split(',').map(p => abbr[p.trim()] || p.trim()).join(', ');
    }
    const showType = rawType && !/^untyped$/i.test(rawType) && rawType.toLowerCase() !== target.toLowerCase();
    return `${target} ${signed}${showType ? ` (${rawType})` : ''}`;
  }

  function _cleanDesc(raw) {
    return String(raw || '')
      .replace(/<img[^>]*>/gi, '')
      .replace(/<[^>]*>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function _abilityMod(score) {
    if (root.RuleEngine && typeof root.RuleEngine.getAbilityMod === 'function') {
      return root.RuleEngine.getAbilityMod(Number(score) || 10);
    }
    return Math.floor(((Number(score) || 10) - 10) / 2);
  }

  // ---------------------------------------------------------------------------
  // Popovers (`#calm-build-popover` via shared UI.Calm.createPopover)
  // ---------------------------------------------------------------------------
  const _popover = root.UI && root.UI.Calm && typeof root.UI.Calm.createPopover === 'function'
    ? root.UI.Calm.createPopover({ id: 'calm-build-popover', ariaLabel: 'Build details', closeAction: 'build:close-popover' })
    : null;

  function _closePopover() {
    if (_popover) _popover.close();
  }

  function _isPopoverOpenKind(kind) {
    return _popover ? _popover.isOpenKind(kind) : false;
  }

  function _showPopover(anchorEl, title, bodyHtml, widthPx = 350, kind = 'info') {
    if (_popover) _popover.show(anchorEl, title, bodyHtml, widthPx, kind);
  }

  let _renderLookupMemo = null;

  function _resolveCatalogEntry(rawName, kindHint, doc) {
    const clean = _stripPrefix(rawName);
    const low = clean.toLowerCase();
    if (!low) return null;
    const memoKey = `${kindHint || 'feat'}|${low}`;
    if (_renderLookupMemo && _renderLookupMemo.results.has(memoKey)) {
      return _renderLookupMemo.results.get(memoKey);
    }

    const remember = (val) => {
      if (_renderLookupMemo) _renderLookupMemo.results.set(memoKey, val || null);
      return val || null;
    };

    const stripParen = low.replace(/\s*\([^)]*\)\s*/g, '').trim();
    const stripEx = low.replace(/\s*\((?:ex|su|sp|na)\)\s*$/i, '').trim();

    // 1. Character arrays first (preserve character-scoped V3 custom/choice data)
    const charPool = [
      ...(Array.isArray(doc?.feats) ? doc.feats : []),
      ...(Array.isArray(doc?.specialAbilities) ? doc.specialAbilities : [])
    ];
    for (const item of charPool) {
      if (!item || typeof item !== 'object' || !item.name) continue;
      const n = item.name.toLowerCase().trim();
      if (n === low || n === stripEx || n === stripParen) return remember(item);
    }

    // 2. SrdCompendium by name/type (indexed once per render when active)
    const C = root.SrdCompendium;
    if (C && typeof C.getAllLoaded === 'function') {
      const poolKey = kindHint === 'class' ? 'class' : (kindHint === 'ability' ? 'ability' : 'feat');
      let idxMap = _renderLookupMemo ? _renderLookupMemo.srdMaps.get(poolKey) : null;
      if (!idxMap) {
        const types = kindHint === 'class'
          ? ['Class']
          : (kindHint === 'ability' ? ['ClassAbility', 'Feat', 'Power', 'Spell'] : ['Feat', 'ClassAbility', 'Flaw', 'Trait', 'SkillTrick']);
        const loaded = C.getAllLoaded(types) || [];
        if (_renderLookupMemo) {
          idxMap = new Map();
          loaded.forEach(e => {
            if (!e || !e.name) return;
            const n = e.name.toLowerCase().trim();
            const nEx = n.replace(/\s*\((?:ex|su|sp|na)\)\s*$/i, '').trim();
            if (!idxMap.has(n)) idxMap.set(n, e);
            if (nEx && !idxMap.has(nEx)) idxMap.set(nEx, e);
          });
          _renderLookupMemo.srdMaps.set(poolKey, idxMap);
        } else {
          for (const e of loaded) {
            if (!e || !e.name) continue;
            const n = e.name.toLowerCase().trim();
            const nEx = n.replace(/\s*\((?:ex|su|sp|na)\)\s*$/i, '').trim();
            if (n === low || n === stripEx || nEx === stripEx || n === stripParen) return remember(e);
          }
        }
      }
      if (idxMap) {
        const hit = idxMap.get(low) || idxMap.get(stripEx) || idxMap.get(stripParen);
        if (hit) return remember(hit);
      }
    }

    // 3. Progression catalog fallback
    const pb = _getBridge('progression');
    if (pb && typeof pb.getCombinedFeatCatalog === 'function' && kindHint !== 'class') {
      let featMap = _renderLookupMemo ? _renderLookupMemo.featMap : null;
      if (!featMap) {
        const cat = pb.getCombinedFeatCatalog(true) || [];
        if (_renderLookupMemo) {
          featMap = new Map();
          cat.forEach(f => {
            if (!f || !f.name) return;
            const n = f.name.toLowerCase().trim();
            if (!featMap.has(n)) featMap.set(n, f);
          });
          _renderLookupMemo.featMap = featMap;
        } else {
          const hit = cat.find(f => f && f.name && (f.name.toLowerCase().trim() === low || f.name.toLowerCase().trim() === stripParen));
          if (hit) return remember(hit);
        }
      }
      if (featMap) {
        const hit = featMap.get(low) || featMap.get(stripParen);
        if (hit) return remember(hit);
      }
    }

    if (Array.isArray(root.masterDb)) {
      const m = root.masterDb.find(x => x && x.name && (x.name.toLowerCase().trim() === low || x.name.toLowerCase().trim() === stripEx));
      if (m) return remember(m);
    }
    return remember(null);
  }

  function _extractV3RuleBlocks(entry, doc) {
    if (!entry || typeof entry !== 'object') return [];
    const hydrated = (root.UI && root.UI.Calm && typeof root.UI.Calm.hydrateEntry === 'function')
      ? (root.UI.Calm.hydrateEntry(entry, doc, entry.type || 'Feat') || entry)
      : entry;
    const rows = [];

    const fmtWhen = (w) => {
      if (!w) return '';
      if (typeof w === 'string') return w;
      if (typeof w === 'object') return w.label || w.condition || w.when || JSON.stringify(w);
      return String(w);
    };

    const effects = Array.isArray(hydrated.effects) ? hydrated.effects : [];
    effects.slice(0, 6).forEach(ef => {
      if (!ef || typeof ef !== 'object') return;
      const condTxt = ef.when ? fmtWhen(ef.when) : '';
      const isCond = Boolean(condTxt || ef.condition);
      const t = String(ef.type || 'effect').toLowerCase();
      let label = ef.label || ef.summary || ef.text || '';
      if (!label && root.RuleEngine && typeof root.RuleEngine.describeEffectBlock === 'function') {
        label = root.RuleEngine.describeEffectBlock(ef, { level: doc?.level || 1, hd: doc?.level || 1, cl: doc?.level || 1 });
      }
      if (!label) {
        if (t === 'stat') {
          const tgts = Array.isArray(ef.targets) ? ef.targets.join(', ') : (ef.target || 'Stat');
          label = `${_fmtSigned(ef.value ?? 0)} ${ef.btype || ef.bonusType || ''} → ${tgts}`.replace(/\s+/g, ' ').trim();
        } else if (t === 'defense') {
          label = `${ef.mode || 'Defense'}: ${ef.what || ef.value || ''}`.trim();
        } else if (t === 'roll') {
          label = `${ef.kind || 'Roll'}: ${ef.count || 1}${ef.die || 'd6'}${ef.flat ? _fmtSigned(ef.flat) : ''} ${ef.dmgType || ''}`.trim();
        } else if (t === 'attack') {
          label = `${ef.name || ef.weaponName || 'Attack'} ${ef.damage || ef.dice || ''}`.trim();
        } else if (t === 'resource') {
          label = `${ef.name || 'Uses'}: ${ef.max ?? ef.value ?? '—'} / ${ef.reset || ef.cadence || ef.per || 'day'}`;
        }
      }
      if (label) {
        rows.push({
          kind: t === 'stat' ? 'Stat' : (t === 'defense' ? 'Defense' : (t === 'roll' ? 'Roll' : (t === 'attack' ? 'Attack' : (t === 'resource' ? 'Resource' : 'Effect')))),
          cond: isCond,
          text: condTxt ? `${label} (${condTxt})` : label
        });
      }
    });

    const modes = Array.isArray(hydrated.modes) ? hydrated.modes : [];
    modes.slice(0, 3).forEach(m => {
      if (!m) return;
      const mName = m.name || m.label || 'Mode';
      const mDesc = m.summary || m.description || '';
      rows.push({ kind: 'Mode', cond: true, text: mDesc ? `${mName}: ${mDesc}` : mName });
    });

    if (rows.length === 0 && root.UI && root.UI.Calm && typeof root.UI.Calm.summarizeBlocks === 'function') {
      const sum = root.UI.Calm.summarizeBlocks(hydrated, { doc, kind: hydrated.type || 'Feat' });
      if (sum && sum.text && sum.text !== 'See details' && sum.text !== 'Mechanical rule entry.') {
        rows.push({ kind: 'Rule', cond: Boolean(sum.hasConditional), text: sum.text });
      }
    }
    return rows;
  }

  function _openEntityInfoPopover(anchorEl, rawName, opts = {}) {
    const doc = _getDoc();
    const cleanName = _stripPrefix(rawName);
    const kindHint = opts.kindHint || 'feat';
    let entry = _resolveCatalogEntry(cleanName, kindHint, doc);
    if (!entry && opts.sourceName) {
      const hb = _getBridge('hud');
      const src = String(opts.sourceName).trim();
      entry = (hb && typeof hb.resolveTemplate === 'function' ? hb.resolveTemplate(src) : null)
        || (hb && typeof hb.resolveRace === 'function' ? hb.resolveRace(src) : null);
      if (!entry && root.SrdCompendium && typeof root.SrdCompendium.getAllLoaded === 'function') {
        entry = (root.SrdCompendium.getAllLoaded(['Template', 'Race']) || []).find(e => e && e.name && e.name.toLowerCase().trim() === src.toLowerCase()) || null;
      }
    }
    const hydrated = entry && root.UI && root.UI.Calm && typeof root.UI.Calm.hydrateEntry === 'function'
      ? (root.UI.Calm.hydrateEntry(entry, doc, entry.type || kindHint) || entry)
      : entry;

    const blocks = _extractV3RuleBlocks(hydrated, doc);
    const blocksHtml = blocks.length > 0
      ? `
        <div class="calm-build-v3-box">
          <div class="calm-build-v3-head">V3 Rule Blocks</div>
          ${blocks.map(b => `
            <div class="calm-build-v3-row">
              <span class="calm-build-v3-badge${b.cond ? ' is-cond' : ''}">${_escHtml(b.kind)}</span>
              <span>${_escHtml(b.text)}</span>
            </div>
          `).join('')}
        </div>
      `
      : '';

    const source = hydrated?.source || (opts.levelIdx >= 0 ? `Level ${(doc?.levelProgression?.[opts.levelIdx]?.level) || (opts.levelIdx + 1)}` : 'Character');
    const typeLabel = hydrated?.category || hydrated?.type || (kindHint === 'ability' ? 'Class Feature' : (kindHint === 'class' ? 'Class' : 'Feat'));
    const prereqStr = hydrated?.prereq && hydrated.prereq !== '-' ? hydrated.prereq : '';
    const desc = _cleanDesc(hydrated?.benefit || hydrated?.shortDescription || hydrated?.description || hydrated?.desc || hydrated?.text?.summary || '') || 'Open in Rule Crafter to inspect or customize V3 effects.';

    const crafterKind = kindHint === 'ability' ? 'ability' : (kindHint === 'class' ? 'class' : (opts.isBoon ? 'boon' : 'feat'));
    const canRemove = Number.isInteger(opts.levelIdx) && opts.levelIdx >= 0 && opts.removable !== false;

    const bodyHtml = `
      <div class="calm-pop-subtitle">${_escHtml(typeLabel)} · ${_escHtml(source)}${prereqStr ? ` · Prereq: ${_escHtml(prereqStr)}` : ''}</div>
      ${blocksHtml}
      <div class="calm-pop-desc">${_escHtml(desc)}</div>
      <div class="calm-pop-footer">
        <button type="button" class="calm-tool-btn" data-action="build:open-crafter" data-entity-kind="${_escAttr(crafterKind)}" data-entity-name="${_escAttr(cleanName)}" data-entity-id="${_escAttr(hydrated?.id || '')}">🛠️ Open in Rule Crafter</button>
        ${canRemove ? `<button type="button" class="calm-tool-btn calm-btn-danger" data-action="build:remove-level-entry" data-level-idx="${_escAttr(opts.levelIdx)}" data-feat-name="${_escAttr(cleanName)}" data-is-ability="${opts.isAbility ? '1' : '0'}">Remove</button>` : ''}
      </div>
    `;
    _showPopover(anchorEl, cleanName, bodyHtml, 360, 'entity');
  }

  function _openStatPickerPopover(anchorEl, levelIdx) {
    const doc = _getDoc();
    const prog = Array.isArray(doc?.levelProgression) ? doc.levelProgression : [];
    const row = prog[levelIdx];
    if (!row) return;
    const pb = _getBridge('progression');
    const cur = pb && typeof pb.getLevelStatIncrease === 'function' ? pb.getLevelStatIncrease(row) : (row.statIncreased || null);

    const gridHtml = STAT_META.map(sm => {
      const score = Number(doc?.abilities?.[sm.key]) || 10;
      const isAct = cur === sm.key;
      return `
        <button type="button" class="calm-tool-btn${isAct ? ' is-active' : ''}" data-action="build:set-level-stat" data-level-idx="${_escAttr(levelIdx)}" data-stat-key="${_escAttr(sm.key)}">
          <strong>${_escHtml(sm.code)}</strong>
          <span class="calm-num">${_escHtml(score)} → ${_escHtml(isAct ? score : score + 1)}</span>
        </button>
      `;
    }).join('');

    const body = `
      <div class="calm-pop-subtitle">Level ${_escHtml(row.level || levelIdx + 1)} (${_escHtml(_formatClassShort(row.className || 'Class'))}) · Permanent +1</div>
      <div class="calm-build-stat-pop-grid">${gridHtml}</div>
      ${cur ? `<div class="calm-pop-footer"><button type="button" class="calm-tool-btn calm-btn-danger" data-action="build:set-level-stat" data-level-idx="${_escAttr(levelIdx)}" data-stat-key="">Clear Ability Increase</button></div>` : ''}
    `;
    _showPopover(anchorEl, '💪 Ability Score Increase', body, 320, 'stat');
  }

  function _openRowMenuPopover(anchorEl, levelIdx) {
    const doc = _getDoc();
    const prog = Array.isArray(doc?.levelProgression) ? doc.levelProgression : [];
    const row = prog[levelIdx];
    if (!row) return;
    const isActive = row.active !== false;
    const items = [
      `<button type="button" class="calm-pop-menu-btn" data-action="progression:open-quick-feat-picker" data-level-idx="${_escAttr(levelIdx)}"><span>➕ Add Feat / Ability</span></button>`,
      `<button type="button" class="calm-pop-menu-btn" data-action="progression:open-change-level-class" data-level-idx="${_escAttr(levelIdx)}"><span>✏️ Edit Class &amp; HP</span></button>`,
      levelIdx > 0 && isActive
        ? `<button type="button" class="calm-pop-menu-btn" data-action="build:reroll-level-hp" data-level-idx="${_escAttr(levelIdx)}"><span>💚 Reroll HP</span></button>`
        : '',
      levelIdx > 0
        ? `<button type="button" class="calm-pop-menu-btn" data-action="build:toggle-level-active" data-level-idx="${_escAttr(levelIdx)}"><span>🔄 ${isActive ? 'Move to Planned' : 'Activate Level'}</span></button>`
        : '',
      levelIdx > 0
        ? `<button type="button" class="calm-pop-menu-btn calm-btn-danger" data-action="build:delete-level-row" data-level-idx="${_escAttr(levelIdx)}"><span>🗑️ Delete Level</span></button>`
        : ''
    ].filter(Boolean).join('');
    _showPopover(anchorEl, `Level ${row.level || levelIdx + 1} · ${_formatClassShort(row.className || 'Class')}`, `<div class="calm-pop-menu-list">${items}</div>`, 230, 'rowMenu');
  }

  function _openRulesPopover(anchorEl) {
    const doc = _getDoc();
    const s = doc?.settings || {};
    const featMode = s.featMode || 'Standard 3.5e (1, 3, 6, 9, 12, 15, 18)';
    const babSys = s.babSaveSystem || 'standard';
    const isMerged = s.mergeSkills !== false;
    const body = `
      <div class="calm-build-rules-form">
        <label class="calm-build-field">
          <span>Feat Cadence</span>
          <select class="calm-build-select" data-change-action="build:set-rule" data-setting="featMode">
            <option value="Standard 3.5e (1, 3, 6, 9, 12, 15, 18)"${featMode.startsWith('Standard') ? ' selected' : ''}>Standard 3.5e (1, 3, 6, 9, 12, 15, 18)</option>
            <option value="Every 2 Levels (1, 3, 5, 7, 9, 11, 13, 15, 17, 19)"${featMode.startsWith('Every 2') ? ' selected' : ''}>Every 2 Levels (Pathfinder / High)</option>
            <option value="Every 4 Levels (1, 4, 8, 12, 16, 20)"${featMode.startsWith('Every 4') ? ' selected' : ''}>Every 4 Levels</option>
            <option value="All Free (1–20)"${featMode.startsWith('All Free') ? ' selected' : ''}>Every Level (1–20)</option>
          </select>
        </label>
        <label class="calm-build-field">
          <span>BAB &amp; Base Saves</span>
          <select class="calm-build-select" data-change-action="build:set-rule" data-setting="babSaveSystem">
            <option value="standard"${babSys === 'standard' ? ' selected' : ''}>Standard 3.5e Multiclassing</option>
            <option value="fractional"${babSys === 'fractional' ? ' selected' : ''}>Unearthed Arcana Fractional</option>
          </select>
        </label>
        <label class="calm-build-check">
          <input type="checkbox" ${isMerged ? 'checked' : ''} data-change-action="build:set-rule" data-setting="mergeSkills" />
          <span>Consolidate Skills (Stealth, Perception, Athletics)</span>
        </label>
      </div>
      <div class="calm-pop-footer">
        <button type="button" class="calm-tool-btn" data-action="progression:open-skill-consolidation">🔗 Configure Skill Groups</button>
        <button type="button" class="calm-tool-btn" data-action="build:open-full-settings">⚙️ All Settings</button>
      </div>
    `;
    _showPopover(anchorEl, '⚙ Progression Rules', body, 336, 'rules');
  }

  function _openAlignmentPopover(anchorEl) {
    const doc = _getDoc();
    const cur = String(doc?.alignment || 'True Neutral').trim();
    const cells = ALIGNMENTS.map(a => {
      const code = ALIGN_CODES[a] || a;
      const shortLbl = a === 'True Neutral' ? 'True Neutral' : a;
      const isAct = cur.toLowerCase() === a.toLowerCase() || (a === 'True Neutral' && cur.toLowerCase() === 'neutral');
      return `
        <button type="button" class="calm-align-cell${isAct ? ' is-active' : ''}" data-action="build:set-id-value" data-field="alignment" data-val="${_escAttr(a)}" title="${_escAttr(a)}">
          <strong>${_escHtml(code)}</strong>
          <span>${_escHtml(shortLbl)}</span>
        </button>
      `;
    }).join('');
    _showPopover(anchorEl, '⚖️ Alignment Matrix', `<div class="calm-align-grid">${cells}</div>`, 316, 'alignment');
  }

  function _openSizePopover(anchorEl) {
    const doc = _getDoc();
    const cur = String(doc?.size || 'Medium').trim().toLowerCase();
    const items = SIZES.map(sz => {
      const isAct = sz.name.toLowerCase() === cur;
      return `
        <button type="button" class="calm-pop-menu-btn${isAct ? ' is-active' : ''}" data-action="build:set-id-value" data-field="size" data-val="${_escAttr(sz.name)}">
          <span>${isAct ? '✓ ' : ''}${_escHtml(sz.name)}</span>
          <span class="calm-size-mod calm-num">${_escHtml(sz.mod)}</span>
        </button>
      `;
    }).join('');
    _showPopover(anchorEl, '📏 Creature Size', `<div class="calm-pop-menu-list">${items}</div>`, 290, 'size');
  }

  function _openGenderPopover(anchorEl) {
    const doc = _getDoc();
    const cur = String(doc?.gender || '').trim();
    const items = GENDERS.map(g => {
      const val = g === 'Unspecified' ? '' : g;
      const isAct = cur.toLowerCase() === val.toLowerCase();
      return `<button type="button" class="calm-pop-menu-btn${isAct ? ' is-active' : ''}" data-action="build:set-id-value" data-field="gender" data-val="${_escAttr(val)}"><span>${isAct ? '✓ ' : ''}${_escHtml(g)}</span></button>`;
    }).join('');
    const customRow = `
      <div class="calm-pop-custom-row">
        <input type="text" id="calm-pop-custom-gender" class="calm-build-input" placeholder="Custom gender…" value="${_escAttr(cur)}" />
        <button type="button" class="calm-tool-btn" data-action="build:id-custom-apply" data-field="gender" data-input-id="calm-pop-custom-gender">Apply</button>
      </div>
    `;
    _showPopover(anchorEl, '🪪 Gender', `<div class="calm-pop-menu-list">${items}</div>${customRow}`, 250, 'gender');
  }

  let _deityQuery = '';
  function _renderDeityListHtml(curDeity) {
    const hb = _getBridge('hud');
    const all = hb && typeof hb.getAllDeities === 'function' ? hb.getAllDeities() : [];
    const q = _deityQuery.trim().toLowerCase();
    const filtered = all.filter(d => {
      if (!d || !d.name) return false;
      if (!q) return true;
      const hay = `${d.name} ${d.title || ''} ${d.alignment || ''} ${(d.domains || []).join(' ')} ${d.portfolio || ''}`.toLowerCase();
      return hay.includes(q);
    }).slice(0, 40);
    const noneAct = !curDeity || /^(none|philosophy)$/i.test(curDeity);
    const noneBtn = !q ? `
      <button type="button" class="calm-deity-item${noneAct ? ' is-active' : ''}" data-action="build:set-id-value" data-field="deity" data-val="">
        <div class="calm-deity-top"><span>🕯️ None / Philosophy</span><span class="calm-deity-align">Any</span></div>
        <div class="calm-deity-meta">Secular devotion, ideal, or no patron deity</div>
      </button>
    ` : '';
    const rows = filtered.map(d => {
      const isAct = curDeity.toLowerCase() === String(d.name).toLowerCase();
      const doms = Array.isArray(d.domains) && d.domains.length ? d.domains.slice(0, 4).join(', ') : (d.portfolio || d.title || '');
      return `
        <button type="button" class="calm-deity-item${isAct ? ' is-active' : ''}" data-action="build:set-id-value" data-field="deity" data-val="${_escAttr(d.name)}">
          <div class="calm-deity-top"><span>${_escHtml(d.icon || '⚜️')} ${_escHtml(d.name)}</span><span class="calm-deity-align">${_escHtml(d.alignment || 'Any')}</span></div>
          ${doms ? `<div class="calm-deity-meta">${_escHtml(doms)}</div>` : ''}
        </button>
      `;
    }).join('');
    return noneBtn + (rows || '<div class="calm-muted">No matching deities. Apply custom below.</div>');
  }

  function _openDeityPopover(anchorEl, resetQuery = true) {
    if (resetQuery) _deityQuery = '';
    const doc = _getDoc();
    const cur = String(doc?.deity || '').trim();
    const body = `
      <input type="search" id="calm-pop-deity-search" class="calm-search-input" placeholder="Search Pelor, Heironeous, Wee Jas, domains…" value="${_escAttr(_deityQuery)}" data-input-action="build:deity-search" />
      <div id="calm-pop-deity-list" class="calm-deity-list">${_renderDeityListHtml(cur)}</div>
      <div class="calm-pop-custom-row">
        <input type="text" id="calm-pop-custom-deity" class="calm-build-input" placeholder="Custom deity / patron…" value="${_escAttr(cur)}" />
        <button type="button" class="calm-tool-btn" data-action="build:id-custom-apply" data-field="deity" data-input-id="calm-pop-custom-deity">Apply</button>
      </div>
    `;
    _showPopover(anchorEl, '⚜️ Deity &amp; Patron', body, 356, 'deity');
  }

  function _openSkillBreakdownPopover(anchorEl, item, doc) {
    const abMod = _abilityMod(doc?.abilities?.[item.stat] || 10);
    const total = item.ranks + abMod + item.misc + item.acpVal + item.buffMod;
    const sitRows = Array.isArray(item.situational) && item.situational.length > 0
      ? `<div class="calm-pop-desc"><strong>✦ Situational:</strong> ${item.situational.map(s => `${_fmtSigned(s.val)} (${_escHtml(s.condition)} · ${_escHtml(s.source)})`).join(' · ')}</div>`
      : '';
    const body = `
      <div class="calm-pop-subtitle">${item.isClass ? '★ Class Skill (1 pt/rank)' : 'Cross-Class (2 pts/rank)'}${item.untrained === false ? ' · Requires ≥1 rank to roll' : ''}</div>
      <div class="calm-pop-meta-grid calm-num">
        <span class="calm-pop-meta-lbl">Ranks</span><span class="calm-pop-meta-val">${_escHtml(item.ranks)} (max ${_escHtml(item.maxRank)})</span>
        <span class="calm-pop-meta-lbl">${_escHtml(String(item.stat || 'int').toUpperCase())}</span><span class="calm-pop-meta-val">${_escHtml(_fmtSigned(abMod))}</span>
        <span class="calm-pop-meta-lbl">Item / Buffs</span><span class="calm-pop-meta-val">${_escHtml(_fmtSigned(item.buffMod + item.misc))}</span>
        <span class="calm-pop-meta-lbl">Armor Check Penalty${item.key === 'swim' && item.acpVal !== 0 ? ' (×2 Swim)' : ''}</span><span class="calm-pop-meta-val">${_escHtml(item.acpVal)}</span>
        <span class="calm-pop-meta-lbl"><strong>Total Check</strong></span><span class="calm-pop-meta-val"><strong>${_escHtml(_fmtSigned(total))}</strong></span>
      </div>
      ${item.subtitle ? `<div class="calm-pop-desc">Consolidated: ${_escHtml(item.subtitle)}</div>` : ''}
      ${item.buffBreakdown && item.buffBreakdown.length ? `<div class="calm-pop-desc">Sources: ${_escHtml(item.buffBreakdown.join(' · '))}</div>` : ''}
      ${sitRows}
    `;
    _showPopover(anchorEl, `🎯 ${item.name}`, body, 336, 'skillMath');
  }

  function _openSkillSparkPopover(anchorEl, item) {
    const sit = Array.isArray(item?.situational) ? item.situational : [];
    const body = sit.length > 0
      ? `<div class="calm-spark-pop-text">${sit.map(s => `<div><strong>${_escHtml(_fmtSigned(s.val))}</strong> (${_escHtml(s.type || 'untyped')}) — ${_escHtml(s.condition)} <span class="calm-muted">· ${_escHtml(s.source)}</span></div>`).join('')}</div>`
      : '<div class="calm-spark-pop-text">No situational modifiers.</div>';
    _showPopover(anchorEl, `✦ ${item?.name || 'Skill'} Situational`, body, 330, 'spark');
  }

  function _refreshLayoutPopover(doc, anchorEl) {
    const anchor = anchorEl || _layoutPopoverAnchor || document.querySelector('[data-action="build:layout-menu"]');
    if (!anchor) return;
    _layoutPopoverAnchor = anchor;
    const cfg = _getCardLayout(doc);
    const grid = document.getElementById('calm-build-cards-grid');
    const disableHalf = Boolean(grid && grid.clientWidth > 0 && grid.clientWidth < 860);
    const html = (root.UI && root.UI.Calm && root.UI.Calm.Layout)
      ? root.UI.Calm.Layout.buildPopoverHtml({
          prefix: 'build',
          visibleOrder: cfg.order,
          spans: cfg.spans,
          hidden: cfg.hidden,
          cardMeta: CARD_META,
          allowHide: true,
          disableHalf
        })
      : '';
    _showPopover(anchor, '⚙️ Build Layout', html, 336, 'layout');
  }

  // ---------------------------------------------------------------------------
  // Command Bar & Next Steps
  // ---------------------------------------------------------------------------
  function _renderCommandBarHtml() {
    return `
      <div class="calm-turn-bar calm-build-command-bar">
        <div class="calm-build-cmd-search">
          <input type="search" id="calm-build-search" class="calm-search-input calm-build-global-search" placeholder="Search levels, classes, feats, features, skills…" value="${_escAttr(_state.search)}" data-input-action="build:search" aria-label="Search build" />
        </div>
        <div class="calm-build-cmd-right">
          <button type="button" class="calm-tool-btn calm-build-lvlup-btn" data-action="hud:open-level-up-modal" title="Add active or planned character level">⬆️ + Level Up</button>
          <button type="button" class="calm-tool-btn" data-action="build:rules-menu" title="Table &amp; House Rules (HP, Feats, BAB, Skills, Casting, Combat)">⚙ Rules</button>
          <button type="button" class="calm-utility-btn calm-layout-trigger" data-action="build:layout-menu" data-calm-pop-toggle="layout" title="Customize Build layout">⚙️ Layout</button>
        </div>
      </div>
    `;
  }

  function _computeNextSteps(doc) {
    if (!doc) return [];
    const pb = _getBridge('progression');
    const steps = [];
    const prog = Array.isArray(doc.levelProgression) ? doc.levelProgression : [];
    const nameStr = String(doc.name || '').trim();
    if (prog.length <= 1 && (!nameStr || /^(new adventurer|unnamed|loading)/i.test(nameStr))) {
      steps.push({ label: 'Set Identity & Base Stats', action: 'build:open-identity' });
    }

    const featMode = doc.settings?.featMode || 'Standard 3.5e (1, 3, 6, 9, 12, 15, 18)';
    const racialHd = (root.RuleEngine && typeof root.RuleEngine.getCharacterRacialHd === 'function')
      ? root.RuleEngine.getCharacterRacialHd(doc)
      : 0;
    prog.forEach((lvl, idx) => {
      if (!lvl) return;
      const lvlNum = Number(lvl.level) || (idx + 1);
      const totalHdAtRow = racialHd + lvlNum;
      const feats = Array.isArray(lvl.feats) ? lvl.feats : [];

      let classLevelSoFar = 0;
      for (let i = 0; i <= idx; i++) {
        if (prog[i] && prog[i].className === lvl.className) classLevelSoFar++;
      }
      const classFeats = (root.RuleEngine && typeof root.RuleEngine.getClassLevelFeatures === 'function')
        ? root.RuleEngine.getClassLevelFeatures(lvl.className, classLevelSoFar)
        : { hasBonusFeat: false };

      // Regular feat check
      const qualifiesReg = pb && typeof pb.isLevelQualifiesForFeat === 'function'
        ? pb.isLevelQualifiesForFeat(totalHdAtRow, featMode)
        : (totalHdAtRow === 1 || totalHdAtRow % 3 === 0);
      const regularFeats = feats.filter(f => {
        const s = String(f);
        if (s.includes('+1 Stat') || s.includes('Stat:')) return false;
        if (s.includes('[Bonus]') || s.includes('[Extra Bonus]') || s.includes('Bonus')) return false;
        if (s.includes('[Racial]') || s.includes('[Extra Racial]') || s.includes('[Flaw') || s.includes('[Trait]') || s.includes('[Skill Trick]') || s.includes('[Invocation]') || s.includes('[Homebrew]')) return false;
        return !(pb && pb.isFlawFeatString && pb.isFlawFeatString(s));
      });
      if (qualifiesReg && !regularFeats.some(f => !String(f).includes('[Extra]'))) {
        steps.push({ label: `Pick Feat (Lv ${lvlNum}${lvl.active === false ? ' Plan' : ''})`, action: 'progression:open-quick-feat-picker', levelIdx: idx, category: 'Regular Feat', locked: 'true' });
      }

      // Class bonus feat check
      const classBonusFeats = feats.filter(f => String(f).includes('[Bonus]') || String(f).includes('[Extra Bonus]') || (String(f).includes('Bonus') && !String(f).includes('[Flaw Bonus]') && !String(f).includes('[Human Bonus]')));
      if (classFeats.hasBonusFeat && !classBonusFeats.some(f => !String(f).includes('[Extra'))) {
        steps.push({ label: `Pick ${_formatClassShort(lvl.className)} Bonus Feat`, action: 'progression:open-quick-feat-picker', levelIdx: idx, category: 'Class Bonus Feat', locked: 'true' });
      }

      // Human racial bonus feat
      if (lvlNum === 1 && pb && typeof pb.raceFeatBonus1 === 'function' && pb.raceFeatBonus1(doc)) {
        if (!feats.some(f => String(f).includes('[Racial]'))) {
          steps.push({ label: 'Pick Human Bonus Feat', action: 'progression:open-quick-feat-picker', levelIdx: idx, category: 'Racial Trait', locked: 'true' });
        }
      }

      // Cleric domains
      if (_isClericClass(lvl.className, doc) && classLevelSoFar === 1) {
        const chosen = pb && typeof pb.getCharacterClericDomains === 'function'
          ? pb.getCharacterClericDomains(doc)
          : (Array.isArray(doc?.spellcasting?.domains) ? doc.spellcasting.domains.filter(Boolean) : []);
        for (let d = 0; d < 2; d++) {
          if (!chosen[d]) {
            steps.push({ label: `Pick Cleric Domain (${d + 1}/2)`, action: 'progression:open-cleric-domain-picker', levelIdx: idx, slotIdx: d });
          }
        }
      }

      // Ability Score Increase every 4 levels
      const statInc = pb && typeof pb.getLevelStatIncrease === 'function' ? pb.getLevelStatIncrease(lvl) : lvl.statIncreased;
      if (totalHdAtRow % 4 === 0 && !statInc) {
        steps.push({ label: `Pick Lv ${lvlNum} Ability Increase`, action: 'build:open-stat-popover', levelIdx: idx });
      }
    });

    if (pb && typeof pb.calculateTotalSkillPoints === 'function' && typeof pb.calculateSpentSkillPoints === 'function') {
      const totalPts = pb.calculateTotalSkillPoints(doc);
      const spentPts = pb.calculateSpentSkillPoints(doc, doc.settings?.mergeSkills !== false);
      const rem = totalPts - spentPts;
      if (rem > 0) {
        steps.push({ label: `Spend ${rem} Skill Pts`, action: 'build:focus-skills' });
      }
    }

    if (pb && typeof pb.isCharacterCompanionEligible === 'function' && pb.isCharacterCompanionEligible(doc)) {
      const list = typeof pb.getCharacterCompanionsList === 'function' ? pb.getCharacterCompanionsList(doc) : [];
      if (!list.some(c => c && c.baseMonsterId)) {
        steps.push({ label: 'Bind Companion', action: 'progression:open-companion-modal' });
      }
    }
    return steps.slice(0, 8);
  }

  function _renderNextStepsHtml(doc) {
    const steps = _computeNextSteps(doc);
    if (steps.length === 0) return '';
    return `
      <div class="calm-build-next-steps">
        <span class="calm-build-next-title"><span class="calm-spark-inline">✦</span> Next Steps (${steps.length})</span>
        <div class="calm-build-next-chips">
          ${steps.map((s, i) => `
            <button type="button" class="calm-next-chip" data-action="${_escAttr(s.action)}"${s.levelIdx !== undefined ? ` data-level-idx="${_escAttr(s.levelIdx)}"` : ''}${s.category ? ` data-category="${_escAttr(s.category)}"` : ''}${s.locked ? ` data-locked="${_escAttr(s.locked)}"` : ''}${s.slotIdx !== undefined ? ` data-slot-idx="${_escAttr(s.slotIdx)}"` : ''}>
              <span class="calm-next-num">${i + 1}</span>
              <span>${_escHtml(s.label)}</span>
            </button>
          `).join('')}
        </div>
      </div>
    `;
  }

  // ---------------------------------------------------------------------------
  // Card 1: Identity & Base Stats Drawer
  // ---------------------------------------------------------------------------
  function _renderIdentityCard(doc, isFirst) {
    const isCollapsed = Boolean(_state.collapsed.identity);
    const colLbl = isFirst ? (isCollapsed ? 'Expand ▾' : 'Collapse ▴') : (isCollapsed ? '▾' : '▴');
    const hb = _getBridge('hud');
    const tplNames = _getActiveTemplateNames(doc);
    const tplLabel = tplNames.length > 0 ? ` · 🧬 ${tplNames.join(', ')}` : '';
    const summaryLine = `${doc.name || 'Unnamed'} · ${doc.race || 'Human'}${tplLabel} · ${doc.alignment || 'Neutral'} · ${doc.deity || 'None'} · ${doc.size || 'Medium'}`;

    let bodyHtml = '';
    if (!isCollapsed) {
      const abiHtml = STAT_META.map(sm => {
        const rolledVal = hb && typeof hb.getRolledBaseAbility === 'function'
          ? hb.getRolledBaseAbility(sm.key)
          : (hb && typeof hb.getBaseAbility === 'function'
            ? hb.getBaseAbility(sm.key)
            : (Number(doc.baseAbilities?.[sm.key] ?? doc.abilities?.[sm.key]) || 10));
        const lvInc = hb && typeof hb.getLevelAbilityIncrease === 'function'
          ? hb.getLevelAbilityIncrease(sm.key)
          : 0;
        const totalVal = Number(doc.abilities?.[sm.key]) || (rolledVal + lvInc);
        const baseMod = _abilityMod(rolledVal);
        const totalMod = _abilityMod(totalVal);
        const lvChipHtml = lvInc > 0
          ? `<span class="calm-build-abi-lv calm-num" title="Level-up ability increases">+${_escHtml(lvInc)} Lv</span>`
          : '';
        const modTitle = `Base ${rolledVal} (${_fmtSigned(baseMod)})${lvInc > 0 ? ` + ${lvInc} Lv` : ''} · Total ${totalVal} (${_fmtSigned(totalMod)})`;
        return `
          <div class="calm-build-abi-row">
            <div class="calm-build-abi-name">
              <div class="calm-build-abi-head-row">
                <span class="calm-build-abi-code">${_escHtml(sm.code)}</span>
                ${lvChipHtml}
              </div>
              <span class="calm-build-abi-full">${_escHtml(sm.name)}</span>
            </div>
            <div class="calm-build-stepper">
              <button type="button" class="calm-step-btn" data-action="build:abi-delta" data-stat-key="${_escAttr(sm.key)}" data-delta="-1" aria-label="Decrease ${_escAttr(sm.name)}">−</button>
              <input type="number" inputmode="numeric" min="1" max="45" step="1" class="calm-step-val calm-step-input calm-num" value="${_escAttr(rolledVal)}" data-change-action="build:abi-set" data-stat-key="${_escAttr(sm.key)}" aria-label="${_escAttr(sm.name)} base score" />
              <button type="button" class="calm-step-btn" data-action="build:abi-delta" data-stat-key="${_escAttr(sm.key)}" data-delta="1" aria-label="Increase ${_escAttr(sm.name)}">+</button>
            </div>
            <span class="calm-build-abi-mod calm-num" title="${_escAttr(modTitle)}">${_escHtml(_fmtSigned(baseMod))}</span>
          </div>
        `;
      }).join('');

      bodyHtml = `
        <div class="calm-build-card-body">
          <div class="calm-build-id-grid">
            <div class="calm-build-id-fields">
              <label class="calm-build-field">
                <span>Character Name</span>
                <input type="text" class="calm-build-input" value="${_escAttr(doc.name || '')}" data-change-action="build:id-field" data-field="name" />
              </label>
              <div class="calm-build-field">
                <span>Race &amp; Templates</span>
                <button type="button" class="calm-build-picker-btn" data-action="hud:open-profile-edit" data-profile-tab="identity" title="Open Race &amp; Template Selector">
                  <span class="truncate">${_escHtml(doc.race || 'Human')}${_escHtml(tplLabel)}</span>
                  <span class="calm-muted">Change ▾</span>
                </button>
              </div>
              <div class="calm-build-field">
                <span>Alignment</span>
                <button type="button" class="calm-build-picker-btn" data-action="build:open-align-pop" data-calm-pop-toggle="alignment" title="Open 3x3 Alignment Matrix">
                  <span class="truncate">${_escHtml(doc.alignment || 'True Neutral')}</span>
                  <span class="calm-muted">3×3 ▾</span>
                </button>
              </div>
              <div class="calm-build-field">
                <span>Deity</span>
                <button type="button" class="calm-build-picker-btn" data-action="build:open-deity-pop" data-calm-pop-toggle="deity" title="Select Deity or Patron">
                  <span class="truncate">${_escHtml(doc.deity || 'None / Philosophy')}</span>
                  <span class="calm-muted">Select ▾</span>
                </button>
              </div>
              <div class="calm-build-field">
                <span>Size</span>
                <button type="button" class="calm-build-picker-btn" data-action="build:open-size-pop" data-calm-pop-toggle="size" title="Select Creature Size">
                  <span class="truncate">${_escHtml(doc.size || 'Medium')}</span>
                  <span class="calm-muted">▾</span>
                </button>
              </div>
              <div class="calm-build-field">
                <span>Gender</span>
                <button type="button" class="calm-build-picker-btn" data-action="build:open-gender-pop" data-calm-pop-toggle="gender" title="Select Gender">
                  <span class="truncate">${_escHtml(doc.gender || 'Unspecified')}</span>
                  <span class="calm-muted">▾</span>
                </button>
              </div>
              <label class="calm-build-field">
                <span>Age</span>
                <input type="text" class="calm-build-input" value="${_escAttr(doc.age ?? '')}" placeholder="24" data-change-action="build:id-field" data-field="age" />
              </label>
              <label class="calm-build-field">
                <span>Height</span>
                <input type="text" class="calm-build-input" value="${_escAttr(doc.height || '')}" placeholder="178 cm" data-change-action="build:id-field" data-field="height" />
              </label>
              <label class="calm-build-field">
                <span>Weight</span>
                <input type="text" class="calm-build-input" value="${_escAttr(doc.weight || '')}" placeholder="72 kg" data-change-action="build:id-field" data-field="weight" />
              </label>
            </div>

            <div class="calm-build-abi-box">
              <div class="calm-build-abi-head">
                <span>Base Ability Scores</span>
                <button type="button" class="calm-tool-btn" data-action="hud:open-profile-edit" data-profile-tab="abilities">⚡ Point Buy / Roll</button>
              </div>
              <div class="calm-build-abi-grid">${abiHtml}</div>
            </div>
          </div>
        </div>
      `;
    }

    return `
      <section class="calm-stacked-card calm-prep-card tone-accent">
        <div class="calm-prep-card-head">
          <div class="calm-prep-head-left">
            <span class="calm-card-title">📜 Identity &amp; Base Stats</span>
            <span class="calm-build-id-summary">${_escHtml(summaryLine)}</span>
          </div>
          <div class="calm-prep-head-right">
            <button type="button" class="calm-collapse-btn" data-action="build:toggle-collapse" data-card="identity" aria-expanded="${isCollapsed ? 'false' : 'true'}">${_escHtml(colLbl)}</button>
          </div>
        </div>
        ${bodyHtml}
      </section>
    `;
  }

  // ---------------------------------------------------------------------------
  // Card 2: Level Progression (Stacked Horizontal Bands)
  // ---------------------------------------------------------------------------
  function _hasConditionalTag(rawName, doc) {
    const clean = _stripPrefix(rawName);
    const entry = _resolveCatalogEntry(clean, 'feat', doc);
    if (!entry) return false;
    if (Array.isArray(entry.modes) && entry.modes.length > 0) return true;
    if (Array.isArray(entry.effects) && entry.effects.some(ef => ef && (ef.when || ef.condition))) return true;
    return false;
  }

  function _renderCompanionStripHtml(doc) {
    const pb = _getBridge('progression');
    const activeComp = (root.CharStore && typeof root.CharStore.getActiveCompanion === 'function')
      ? root.CharStore.getActiveCompanion(doc)
      : (Array.isArray(doc?.companions) ? doc.companions.find(c => c && c.baseMonsterId) : null);
    const hasComp = Boolean(activeComp && activeComp.baseMonsterId);
    const isEligible = pb && typeof pb.isCharacterCompanionEligible === 'function'
      ? pb.isCharacterCompanionEligible(doc)
      : false;

    if (!hasComp && !isEligible) return '';
    if (hasComp) {
      const stats = (root.RuleEngine && typeof root.RuleEngine.calculateCompanionStats === 'function')
        ? root.RuleEngine.calculateCompanionStats(doc, activeComp)
        : null;
      const metaText = stats
        ? `${stats.baseName || activeComp.baseMonsterId} · ${stats.totalHd} HD · HP ${stats.hp?.current ?? 0}/${stats.hp?.max ?? 0} · AC ${stats.ac?.total ?? 10} · BAB +${stats.bab ?? 0}`
        : activeComp.baseMonsterId;
      return `
        <div class="calm-build-comp-strip">
          <div class="calm-build-comp-left">
            <span>🐾</span>
            <strong>${_escHtml(stats?.customName || activeComp.name || 'Companion')}</strong>
            <span class="calm-num calm-muted">${_escHtml(metaText)}</span>
          </div>
          <div class="calm-build-comp-actions">
            <button type="button" class="calm-tool-btn" data-action="progression:open-companion-modal" data-tab="feats">🎖️ Feats</button>
            <button type="button" class="calm-tool-btn" data-action="progression:open-companion-modal" data-tab="skills">🎯 Skills</button>
            <button type="button" class="calm-tool-btn" data-action="progression:open-companion-modal" data-tab="overview">⚙️ Manage</button>
          </div>
        </div>
      `;
    }
    return `
      <div class="calm-build-comp-strip is-pending">
        <div class="calm-build-comp-left">
          <span>🐾</span>
          <strong>Companion / Familiar / Mount Available</strong>
          <span class="calm-muted">Character is eligible to bind a companion</span>
        </div>
        <button type="button" class="calm-tool-btn" data-action="progression:open-companion-modal" data-tab="overview">➕ Select Companion</button>
      </div>
    `;
  }

  function _renderProgressionCard(doc, isFirst) {
    const isCollapsed = Boolean(_state.collapsed.progression);
    const colLbl = isFirst ? (isCollapsed ? 'Expand ▾' : 'Collapse ▴') : (isCollapsed ? '▾' : '▴');
    const prog = Array.isArray(doc.levelProgression) ? doc.levelProgression : [];
    const pb = _getBridge('progression');
    const sys = doc.settings?.babSaveSystem || 'standard';
    const isHuman = pb && typeof pb.raceSkillBonus === 'function' ? pb.raceSkillBonus(doc) : 0;
    const intMod = _abilityMod(doc.abilities?.int || 10);
    const conMod = _abilityMod(doc.abilities?.con || 10);
    const featMode = doc.settings?.featMode || 'Standard 3.5e (1, 3, 6, 9, 12, 15, 18)';
    const racialHd = (root.RuleEngine && typeof root.RuleEngine.getCharacterRacialHd === 'function')
      ? root.RuleEngine.getCharacterRacialHd(doc)
      : 0;

    const summary = (root.RuleEngine && typeof root.RuleEngine.calculateProgression === 'function')
      ? root.RuleEngine.calculateProgression(prog, { system: sys, isHuman, intMod, character: doc, racialHitDice: racialHd })
      : { activeLevels: prog.filter(p => p && p.active !== false).length, plannedLevels: prog.length, baseBab: 0, baseSaves: { fort: 0, ref: 0, will: 0 }, totalSkillPoints: 0 };

    const racialGainsByLevel = {};
    if (root.RuleEngine && typeof root.RuleEngine.getRaceTemplateLevelGains === 'function') {
      root.RuleEngine.getRaceTemplateLevelGains(doc).forEach(g => {
        (racialGainsByLevel[g.level] = racialGainsByLevel[g.level] || []).push(g);
      });
    }

    const q = _state.search.trim().toLowerCase();

    const _pillSpanClass = (dispText, hasSpark = false) => {
      const stripped = String(dispText || '').replace(/\uFE0F/g, '');
      const emojiExtra = /^[🐾⚜💪]/.test(stripped) ? 1 : 0;
      const effLen = [...stripped].length + emojiExtra + (hasSpark ? 2 : 0);
      if (effLen > 56) return ' is-xwide';
      if (effLen > 26) return ' is-wide';
      return '';
    };

    const makePill = (rawLabel, tone, lvlIdx, kindHint, isAbility, removable = true, displayOverride = '', sourceName = '') => {
      const clean = _stripPrefix(rawLabel);
      const disp = displayOverride || clean;
      const cond = _hasConditionalTag(clean, doc) || (sourceName ? _hasConditionalTag(sourceName, doc) : false);
      const spanCls = _pillSpanClass(disp, cond);
      return `
        <button type="button" class="calm-prog-pill ${tone}${spanCls}" title="${_escAttr(disp)}" data-action="build:entity-info" data-name="${_escAttr(clean)}" data-level-idx="${_escAttr(lvlIdx)}" data-kind-hint="${_escAttr(kindHint)}" data-is-ability="${isAbility ? '1' : '0'}" data-removable="${removable ? '1' : '0'}"${sourceName ? ` data-source-name="${_escAttr(sourceName)}"` : ''}>
          <span class="calm-prog-pill-left"><span class="calm-prog-dot"></span><span>${_escHtml(disp)}</span></span>
          ${cond ? '<span class="calm-spark-inline" title="Conditional V3 rule">✦</span>' : ''}
        </button>
      `;
    };

    let bodyHtml = '';
    if (!isCollapsed) {
      const rowsHtml = prog.map((lvl, idx) => {
        if (!lvl) return '';
        const isActive = lvl.active !== false;
        if (!_state.showPlanned && !isActive) return '';
        const lvlNum = Number(lvl.level) || (idx + 1);
        let classLevelSoFar = 0;
        for (let i = 0; i <= idx; i++) {
          if (prog[i] && prog[i].className === lvl.className) classLevelSoFar++;
        }
        const classFeats = (root.RuleEngine && typeof root.RuleEngine.getClassLevelFeatures === 'function')
          ? root.RuleEngine.getClassLevelFeatures(lvl.className, classLevelSoFar)
          : { features: [], hasBonusFeat: false };

        const effAbilities = (Array.isArray(lvl.specialAbilities) && lvl.specialAbilities.length > 0)
          ? lvl.specialAbilities
          : ((!lvl._abilitiesManuallyCleared && Array.isArray(classFeats.features)) ? classFeats.features : []);

        const rowFeats = Array.isArray(lvl.feats) ? lvl.feats : [];
        const regularFeats = [];
        const classBonusFeats = [];
        const otherBonusFeats = [];
        const flawsAtLevel = [];
        const flawBonusAtLevel = [];

        rowFeats.forEach(fStr => {
          const str = String(fStr);
          if (str.includes('+1 Stat') || str.includes('Stat:')) return;
          if (str.includes('[Flaw Bonus]')) { otherBonusFeats.push(str); flawBonusAtLevel.push(str); }
          else if (pb && pb.isFlawFeatString && pb.isFlawFeatString(str)) { otherBonusFeats.push(str); flawsAtLevel.push(str); }
          else if (str.includes('[Bonus]') || str.includes('[Extra Bonus]') || (str.includes('Bonus') && !str.includes('[Human Bonus]'))) { classBonusFeats.push(str); }
          else if (str.includes('[Racial]') || str.includes('[Extra Racial]') || str.includes('[Trait]') || str.includes('[Skill Trick]') || str.includes('[Invocation]') || str.includes('[Extra Invocation]') || str.includes('[Homebrew]') || str.includes('Boon') || str.includes('DM Grant')) { otherBonusFeats.push(str); }
          else { regularFeats.push(str); }
        });

        const racialAtRow = racialGainsByLevel[lvlNum] || [];

        if (q) {
          const hay = [
            lvl.className,
            ...effAbilities,
            ...rowFeats,
            ...racialAtRow.map(g => `${g.name} ${g.source}`)
          ].join(' ').toLowerCase();
          if (!hay.includes(q)) return '';
        }

        // Cumulative BAB & Saves up to this level
        const rowSlice = prog.slice(0, idx + 1).map(p => ({ ...p, active: true }));
        const rowSum = (root.RuleEngine && typeof root.RuleEngine.calculateProgression === 'function')
          ? root.RuleEngine.calculateProgression(rowSlice, { system: sys, isHuman, intMod, character: doc, racialHitDice: racialHd })
          : null;
        const rBab = rowSum ? rowSum.baseBab : (lvl.bab || 0);
        const rFort = rowSum ? rowSum.baseSaves.fort : (lvl.fort || 0);
        const rRef = rowSum ? rowSum.baseSaves.ref : (lvl.ref || 0);
        const rWill = rowSum ? rowSum.baseSaves.will : (lvl.will || 0);

        // Col 1: Class Features + Class Bonus Feats + Cleric Domains + Pending Class Bonus
        const colFeatures = [];
        effAbilities.forEach(a => {
          const cleanA = _stripPrefix(a);
          if (/^(domains\s*\(2\)|domain:)/i.test(cleanA) || /^⚜️\s*Domain:/i.test(String(a))) return;
          if (/^(animal companion|summon familiar|familiar|special mount|fiendish servant)\b/i.test(cleanA)) {
            const compLbl = `🐾 ${cleanA}`;
            colFeatures.push(`<button type="button" class="calm-prog-pill tone-racial${_pillSpanClass(compLbl, false)}" title="${_escAttr(compLbl)}" data-action="progression:open-companion-modal" data-tab="overview"><span class="calm-prog-pill-left"><span class="calm-prog-dot"></span><span>${_escHtml(compLbl)}</span></span></button>`);
            return;
          }
          colFeatures.push(makePill(a, 'tone-feature', idx, 'ability', true, true));
        });
        classBonusFeats.forEach(f => colFeatures.push(makePill(f, 'tone-classbonus', idx, 'feat', false, true)));
        if (_isClericClass(lvl.className, doc) && classLevelSoFar === 1) {
          const domains = pb && typeof pb.getCharacterClericDomains === 'function' ? pb.getCharacterClericDomains(doc) : (doc?.spellcasting?.domains || []);
          for (let dSlot = 0; dSlot < 2; dSlot++) {
            const dn = domains[dSlot];
            if (dn) {
              const domLbl = `⚜️ Domain: ${dn}`;
              colFeatures.push(`<button type="button" class="calm-prog-pill tone-classbonus${_pillSpanClass(domLbl, false)}" title="${_escAttr(domLbl)}" data-action="progression:open-cleric-domain-picker" data-level-idx="${_escAttr(idx)}" data-slot-idx="${_escAttr(dSlot)}"><span class="calm-prog-pill-left"><span class="calm-prog-dot"></span><span>${_escHtml(domLbl)}</span></span></button>`);
            } else {
              const domPendLbl = `+ Select Domain (${dSlot + 1}/2)`;
              colFeatures.push(`<button type="button" class="calm-prog-pill is-pending${_pillSpanClass(domPendLbl, false)}" title="${_escAttr(domPendLbl)}" data-action="progression:open-cleric-domain-picker" data-level-idx="${_escAttr(idx)}" data-slot-idx="${_escAttr(dSlot)}"><span class="calm-prog-pill-left"><span class="calm-prog-dot"></span><span>${_escHtml(domPendLbl)}</span></span></button>`);
            }
          }
        }
        if (classFeats.hasBonusFeat && !classBonusFeats.some(f => !String(f).includes('[Extra'))) {
          const cbLbl = `+ ${_formatClassShort(lvl.className)} Bonus Feat`;
          colFeatures.push(`<button type="button" class="calm-prog-pill is-pending${_pillSpanClass(cbLbl, false)}" title="${_escAttr(cbLbl)}" data-action="progression:open-quick-feat-picker" data-level-idx="${_escAttr(idx)}" data-category="Class Bonus Feat" data-locked="true"><span class="calm-prog-pill-left"><span class="calm-prog-dot"></span><span>${_escHtml(cbLbl)}</span></span></button>`);
        }

        // Col 2: Regular Feats + Pending Feat
        const totalHdAtRow = racialHd + lvlNum;
        const colFeats = regularFeats.map(f => makePill(f, 'tone-feat', idx, 'feat', false, true));
        const qualReg = pb && typeof pb.isLevelQualifiesForFeat === 'function' ? pb.isLevelQualifiesForFeat(totalHdAtRow, featMode) : (totalHdAtRow === 1 || totalHdAtRow % 3 === 0);
        if (qualReg && !regularFeats.some(f => !String(f).includes('[Extra]'))) {
          const rfLbl = '+ Select Feat';
          colFeats.push(`<button type="button" class="calm-prog-pill is-pending${_pillSpanClass(rfLbl, false)}" title="${_escAttr(rfLbl)}" data-action="progression:open-quick-feat-picker" data-level-idx="${_escAttr(idx)}" data-category="Regular Feat" data-locked="true"><span class="calm-prog-pill-left"><span class="calm-prog-dot"></span><span>${_escHtml(rfLbl)}</span></span></button>`);
        }

        // Col 3: Ability Increase + Racial/Template/Flaw/Invocation/Homebrew
        const colBonus = [];
        const statKey = pb && typeof pb.getLevelStatIncrease === 'function' ? pb.getLevelStatIncrease(lvl) : lvl.statIncreased;
        if (statKey) {
          const stLbl = `💪 Ability Increase: ${String(statKey).toUpperCase()}`;
          colBonus.push(`<button type="button" class="calm-prog-pill tone-stat${_pillSpanClass(stLbl, false)}" title="${_escAttr(stLbl)}" data-action="build:open-stat-popover" data-level-idx="${_escAttr(idx)}"><span class="calm-prog-pill-left"><span class="calm-prog-dot"></span><span>${_escHtml(stLbl)}</span></span></button>`);
        } else if (totalHdAtRow % 4 === 0) {
          const stPendLbl = '+ Ability Increase (+1)';
          colBonus.push(`<button type="button" class="calm-prog-pill is-pending${_pillSpanClass(stPendLbl, false)}" title="${_escAttr(stPendLbl)}" data-action="build:open-stat-popover" data-level-idx="${_escAttr(idx)}"><span class="calm-prog-pill-left"><span class="calm-prog-dot"></span><span>${_escHtml(stPendLbl)}</span></span></button>`);
        }
        otherBonusFeats.forEach(b => {
          const isFlaw = pb && pb.isFlawFeatString && pb.isFlawFeatString(b) && !String(b).includes('[Flaw Bonus]');
          const tone = isFlaw ? 'tone-flaw' : (String(b).includes('[Flaw Bonus]') ? 'tone-feat' : 'tone-racial');
          colBonus.push(makePill(b, tone, idx, 'feat', false, true));
        });
        racialAtRow.forEach(g => {
          colBonus.push(makePill(g.name, 'tone-racial', idx, g.kind === 'power' ? 'ability' : 'feat', g.kind === 'power', false, _formatRacialGainLabel(g.name), g.source || ''));
        });
        if (lvlNum === 1 && pb && typeof pb.raceFeatBonus1 === 'function' && pb.raceFeatBonus1(doc) && !otherBonusFeats.some(f => String(f).includes('[Racial]'))) {
          const humLbl = '+ Human Bonus Feat';
          colBonus.push(`<button type="button" class="calm-prog-pill is-pending${_pillSpanClass(humLbl, false)}" title="${_escAttr(humLbl)}" data-action="progression:open-quick-feat-picker" data-level-idx="${_escAttr(idx)}" data-category="Racial Trait" data-locked="true"><span class="calm-prog-pill-left"><span class="calm-prog-dot"></span><span>${_escHtml(humLbl)}</span></span></button>`);
        }
        const unfilledFlaw = Math.max(0, flawsAtLevel.length - flawBonusAtLevel.length);
        for (let fb = 0; fb < unfilledFlaw; fb++) {
          const flLbl = '+ Flaw Bonus Feat';
          colBonus.push(`<button type="button" class="calm-prog-pill is-pending${_pillSpanClass(flLbl, false)}" title="${_escAttr(flLbl)}" data-action="progression:open-quick-feat-picker" data-level-idx="${_escAttr(idx)}" data-category="Flaw Bonus Feat" data-locked="true"><span class="calm-prog-pill-left"><span class="calm-prog-dot"></span><span>${_escHtml(flLbl)}</span></span></button>`);
        }

        const canToggleActive = idx > 0;
        const clsFmt = _formatClassDisplay(lvl.className || 'Class');
        const bands = [];
        if (colFeatures.length > 0) {
          bands.push(`<div class="calm-lvl-band"><span class="calm-lvl-band-lbl">Class Features</span><div class="calm-lvl-band-pills">${colFeatures.join('')}</div></div>`);
        }
        if (colFeats.length > 0) {
          bands.push(`<div class="calm-lvl-band"><span class="calm-lvl-band-lbl">Feats</span><div class="calm-lvl-band-pills">${colFeats.join('')}</div></div>`);
        }
        if (colBonus.length > 0) {
          bands.push(`<div class="calm-lvl-band"><span class="calm-lvl-band-lbl">Bonus &amp; Ability</span><div class="calm-lvl-band-pills">${colBonus.join('')}</div></div>`);
        }
        return `
          <div class="calm-lvl-row${isActive ? '' : ' is-planned'}">
            <div class="calm-lvl-gutter">
              <span class="calm-lvl-num calm-num">${_escHtml(lvlNum)}</span>
            </div>
            <div class="calm-lvl-main">
              <div class="calm-lvl-meta">
                <div class="calm-lvl-meta-left">
                  <button type="button" class="calm-lvl-status ${isActive ? 'is-active' : 'is-plan'}" data-action="build:toggle-level-active" data-level-idx="${_escAttr(idx)}" ${canToggleActive ? '' : 'disabled'} title="${canToggleActive ? 'Toggle Active vs Planned level' : 'Level 1 is always active'}">
                    <span>${isActive ? '✓' : '○'}</span><span>${isActive ? 'ACTIVE' : 'PLAN'}</span>
                  </button>
                  <button type="button" class="calm-lvl-class-btn" data-action="build:entity-info" data-name="${_escAttr(lvl.className || 'Class')}" data-level-idx="${_escAttr(idx)}" data-kind-hint="class" data-removable="0">
                    <span>${_escHtml(clsFmt.main)}-${_escHtml(classLevelSoFar)}</span>
                    ${clsFmt.sub ? `<span class="calm-lvl-class-sub">(${_escHtml(clsFmt.sub)})</span>` : ''}
                  </button>
                </div>
                <div class="calm-lvl-meta-right">
                  <div class="calm-lvl-metrics calm-num">
                    <span class="calm-muted"><small>HD</small> ${_escHtml(lvl.hd || 'd8')}</span>
                    ${(!isActive && (lvl.hpPending || Number(lvl.hpGain) <= 0))
                      ? `<span class="calm-hp-cell calm-muted" title="HP resolves per Table Rules when activated"><small>HP</small> on activation</span>`
                      : `<span class="calm-hp-cell" title="HD +${_escHtml(lvl.hpGain || 0)} · CON ${_escHtml(_fmtSigned(conMod))}"><small>HP</small> +${_escHtml(lvl.hpGain || 0)}</span>`}
                    <span class="calm-bab-cell"><small>BAB</small> +${_escHtml(rBab)}</span>
                    <span class="calm-lvl-saves" title="Base Fortitude / Reflex / Will"><small>Fort</small> +${_escHtml(rFort)} · <small>Ref</small> +${_escHtml(rRef)} · <small>Will</small> +${_escHtml(rWill)}</span>
                    <span class="calm-pts-cell">${_escHtml(lvl.skillPts || 0)} <small>Skill Pts</small></span>
                  </div>
                  <button type="button" class="calm-row-more-btn" data-action="build:row-menu" data-level-idx="${_escAttr(idx)}" aria-haspopup="menu" title="Level actions">⋯</button>
                </div>
              </div>
              ${bands.length > 0 ? `<div class="calm-lvl-bands">${bands.join('')}</div>` : ''}
            </div>
          </div>
        `;
      }).filter(Boolean).join('');

      const compHtml = _renderCompanionStripHtml(doc);
      bodyHtml = `
        <div class="calm-build-card-body no-pad">
          <div class="calm-lvl-list">
            ${rowsHtml || '<div class="calm-empty-cell">No level rows match the current filter.</div>'}
          </div>
          ${compHtml ? `<div class="calm-build-comp-wrap">${compHtml}</div>` : ''}
          <div class="calm-lvl-footer">
            <div class="calm-source-legend">
              <span class="calm-legend-item"><span class="calm-legend-dot is-cyan"></span>Class Feature</span>
              <span class="calm-legend-item"><span class="calm-legend-dot is-violet"></span>Class Bonus Feat</span>
              <span class="calm-legend-item"><span class="calm-legend-dot is-emerald"></span>Feat</span>
              <span class="calm-legend-item"><span class="calm-legend-dot is-ochre"></span>Racial / Template</span>
              <span class="calm-legend-item"><span class="calm-legend-dot is-crimson"></span>Flaw</span>
              <span class="calm-legend-item"><span class="calm-legend-dot is-accent"></span>Ability Increase</span>
            </div>
            <button type="button" class="calm-tool-btn calm-build-lvlup-btn" data-action="hud:open-level-up-modal">➕ Add Level</button>
          </div>
        </div>
      `;
    }

    const activeCount = summary.activeLevels || prog.filter(p => p && p.active !== false).length;
    const plannedCount = Math.max(0, prog.length - activeCount);
    const npcTag = doc.isNpc ? '<span class="calm-prep-vital">NPC Statblock</span>' : '';
    const planToggleLabel = _state.showPlanned
      ? `${EYE_OFF_SVG}<span>Hide Plan</span>`
      : `${EYE_OPEN_SVG}<span>Show Plan</span>`;

    const headTitle = `Active Level ${activeCount}${plannedCount > 0 ? ` · ${plannedCount} Planned (${activeCount + plannedCount} Total)` : ''}`;

    return `
      <section class="calm-stacked-card calm-prep-card tone-cyan">
        <div class="calm-prep-card-head">
          <div class="calm-prep-head-left">
            <span class="calm-card-title">📈 Level Progression</span>
            <span class="calm-lvl-head-badge calm-num" title="${_escAttr(headTitle)}">
              <span class="calm-lvl-hb-active"><small class="calm-lvl-hb-lbl">LV</small><strong class="calm-lvl-hb-val">${_escHtml(activeCount)}</strong></span>
              ${plannedCount > 0 ? `<span class="calm-lvl-hb-plan${_state.showPlanned ? '' : ' is-muted'}">+${_escHtml(plannedCount)} Planned</span>` : ''}
            </span>
            <div class="calm-lvl-metrics calm-build-head-metrics calm-num">
              <span class="calm-bab-cell"><small>BAB</small> ${_escHtml(_fmtSigned(summary.baseBab || 0))}</span>
              <span class="calm-lvl-saves" title="Base Fortitude / Reflex / Will"><small>Fort</small> +${_escHtml(summary.baseSaves?.fort ?? 0)} · <small>Ref</small> +${_escHtml(summary.baseSaves?.ref ?? 0)} · <small>Will</small> +${_escHtml(summary.baseSaves?.will ?? 0)}</span>
            </div>
            ${npcTag}
          </div>
          <div class="calm-prep-head-right">
            ${plannedCount > 0 ? `<button type="button" class="calm-tool-btn calm-tool-btn-sm calm-eye-btn" data-action="build:toggle-planned" aria-pressed="${_state.showPlanned ? 'true' : 'false'}">${planToggleLabel}</button>` : ''}
            <button type="button" class="calm-collapse-btn" data-action="build:toggle-collapse" data-card="progression" aria-expanded="${isCollapsed ? 'false' : 'true'}">${_escHtml(colLbl)}</button>
          </div>
        </div>
        ${bodyHtml}
      </section>
    `;
  }

  // ---------------------------------------------------------------------------
  // Card 3: Airy 2-Column Skills Matrix
  // ---------------------------------------------------------------------------
  function _collectSkillsView(doc, derived) {
    const pb = _getBridge('progression');
    if (pb && typeof pb.ensureAllSkills === 'function') pb.ensureAllSkills(doc);
    const isMerged = doc?.settings?.mergeSkills !== false;
    const totalPts = pb && typeof pb.calculateTotalSkillPoints === 'function' ? pb.calculateTotalSkillPoints(doc) : 0;
    const spentPts = pb && typeof pb.calculateSpentSkillPoints === 'function' ? pb.calculateSpentSkillPoints(doc, isMerged) : 0;
    const remainingPts = totalPts - spentPts;
    const charLevel = Number(doc?.level) || 1;
    const maxClassRank = charLevel + 3;
    const maxCrossRank = Math.floor((charLevel + 3) / 2 * 10) / 10;

    const conGroups = pb && typeof pb.getConsolidatedSkillGroups === 'function' ? pb.getConsolidatedSkillGroups() : [];
    const coreSkills = pb && typeof pb.getCoreSkills === 'function' ? pb.getCoreSkills() : [];
    const coreMap = new Map(coreSkills.map(c => [c.key, c]));

    const items = [];
    if (isMerged && conGroups.length > 0) {
      const handled = new Set();
      conGroups.forEach(cg => {
        const comps = (doc?.skills || []).filter(s => (cg.components || []).includes(s.key));
        (cg.components || []).forEach(k => handled.add(k));
        const ranks = Math.max(0, ...comps.map(s => Number(s.ranks) || 0));
        const isClass = comps.some(s => s.isClass);
        const misc = Math.max(0, ...comps.map(s => Number(s.misc) || 0));
        const untrained = comps.length > 0 ? comps.some(s => s.untrained !== false) : true;
        items.push({
          key: cg.key,
          name: cg.name,
          subtitle: cg.compLabels || (cg.components || []).join(' + '),
          stat: cg.stat || 'dex',
          ranks,
          isClass,
          acp: Boolean(cg.acp),
          misc,
          untrained
        });
      });
      (doc?.skills || []).forEach(sk => {
        if (handled.has(sk.key)) return;
        const cMeta = coreMap.get(sk.key);
        items.push({
          key: sk.key,
          name: sk.name,
          subtitle: '',
          stat: sk.stat || 'int',
          ranks: Number(sk.ranks) || 0,
          isClass: Boolean(sk.isClass),
          acp: Boolean(sk.acp),
          misc: Number(sk.misc) || 0,
          untrained: sk.untrained !== undefined ? Boolean(sk.untrained) : (cMeta ? cMeta.untrained !== false : true)
        });
      });
    } else {
      (doc?.skills || []).forEach(sk => {
        const cMeta = coreMap.get(sk.key);
        items.push({
          key: sk.key,
          name: sk.name,
          subtitle: '',
          stat: sk.stat || 'int',
          ranks: Number(sk.ranks) || 0,
          isClass: Boolean(sk.isClass),
          acp: Boolean(sk.acp),
          misc: Number(sk.misc) || 0,
          untrained: sk.untrained !== undefined ? Boolean(sk.untrained) : (cMeta ? cMeta.untrained !== false : true)
        });
      });
    }

    const q = _state.search.trim().toLowerCase();
    const filtered = items.filter(it => {
      if (_state.skillFilter === 'class' && !it.isClass) return false;
      if (_state.skillFilter === 'trained' && it.ranks <= 0) return false;
      if (_state.skillStatFilter !== 'all' && String(it.stat || '').toLowerCase() !== _state.skillStatFilter) return false;
      if (q && !it.name.toLowerCase().includes(q) && !String(it.subtitle || '').toLowerCase().includes(q)) return false;
      return true;
    }).sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));

    const preMap = derived && derived.skillsBonusMap ? derived.skillsBonusMap : null;
    let localCtx = null;
    const pinnedSet = new Set(
      (Array.isArray(doc?.combatPins?.combat_skills) ? doc.combatPins.combat_skills : [])
        .map(p => String(p?.name || '').toLowerCase().trim())
        .filter(Boolean)
    );

    const enriched = filtered.map(it => {
      const abMod = _abilityMod(doc?.abilities?.[it.stat] || 10);
      const acpVal = (root.RuleEngine && typeof root.RuleEngine.computeSkillAcp === 'function')
        ? root.RuleEngine.computeSkillAcp(it, doc)
        : (it.acp ? Math.min(0, Number(doc?.acBreakdown?.acp) || 0) : 0);
      const evalObj = (preMap && preMap[it.key])
        ? preMap[it.key]
        : ((root.RuleEngine && typeof root.RuleEngine.evaluateSkillBonus === 'function')
            ? root.RuleEngine.evaluateSkillBonus(doc, it.key, it.name, it.stat, localCtx || (localCtx = (root.RuleEngine._harvestSkillBonusSources ? root.RuleEngine._harvestSkillBonusSources(doc) : null)))
            : { total: Number(doc?.buffSkillBonus) || 0, breakdown: [] });
      const buffMod = Number(evalObj?.total) || 0;
      const tempBuffMod = Number(evalObj?.buffTotal) || 0;
      const situational = Array.isArray(evalObj?.situational) ? evalObj.situational : [];
      const total = it.ranks + abMod + it.misc + acpVal + buffMod;
      const maxRank = it.isClass ? maxClassRank : maxCrossRank;
      const isPinned = pinnedSet.has(String(it.name || '').toLowerCase().trim());
      return {
        ...it,
        abMod,
        acpVal,
        buffMod,
        tempBuffMod,
        situational,
        buffBreakdown: Array.isArray(evalObj?.breakdown) ? evalObj.breakdown : [],
        total,
        maxRank,
        isPinned
      };
    });

    return {
      isMerged,
      totalPts,
      spentPts,
      remainingPts,
      maxClassRank,
      maxCrossRank,
      items: enriched
    };
  }

  function _renderSkillsCard(doc, derived, isFirst) {
    const view = _collectSkillsView(doc, derived);
    const isCollapsed = Boolean(_state.collapsed.skills);
    const colLbl = isFirst ? (isCollapsed ? 'Expand ▾' : 'Collapse ▴') : (isCollapsed ? '▾' : '▴');
    const remTone = view.remainingPts < 0 ? 'is-over' : (view.remainingPts > 0 ? 'is-avail' : 'is-done');
    const d20Icon = typeof root.getDiceIconSvg === 'function' ? root.getDiceIconSvg('20', 'calm-d20-ico') : D20_SVG_FALLBACK;

    let bodyHtml = '';
    if (!isCollapsed) {
      const cellsHtml = view.items.map(it => {
        const locked = (it.untrained === false && it.ranks <= 0);
        const overCap = it.ranks > it.maxRank;
        const bdown = `Ranks ${it.ranks}/${it.maxRank} + ${String(it.stat).toUpperCase()} ${_fmtSigned(it.abMod)}${it.misc + it.buffMod ? ` + Bonus ${_fmtSigned(it.misc + it.buffMod)}` : ''}${it.acpVal ? ` + ACP ${it.acpVal}` : ''}`;
        const tempBadge = it.tempBuffMod > 0
          ? `<span class="calm-delta-up calm-num" title="Active temporary buff bonus">↑${_escHtml(it.tempBuffMod)}</span>`
          : (it.tempBuffMod < 0 ? `<span class="calm-delta-dn calm-num" title="Active debuff / penalty">↓${_escHtml(Math.abs(it.tempBuffMod))}</span>` : '');
        const sitBadge = it.situational && it.situational.length > 0
          ? `<button type="button" class="calm-spark" data-action="build:skill-spark" data-skill-key="${_escAttr(it.key)}" title="Situational skill bonus reminder">✦${it.situational.length > 1 ? _escHtml(it.situational.length) : ''}</button>`
          : '';
        const badgesHtml = (tempBadge || sitBadge) ? `<span class="calm-skill-badges">${tempBadge}${sitBadge}</span>` : '';
        return `
          <div class="calm-skill-cell">
            <div class="calm-skill-left">
              <button type="button" class="calm-skill-star${it.isClass ? ' is-class' : ''}" data-action="build:skill-toggle-class" data-skill-key="${_escAttr(it.key)}" title="${it.isClass ? 'Class Skill (1 pt/rank)' : 'Cross-Class (2 pts/rank)'}">${it.isClass ? '★' : '☆'}</button>
              <button type="button" class="calm-skill-name" data-action="build:skill-info" data-skill-key="${_escAttr(it.key)}" title="${_escAttr(bdown)}">${_escHtml(it.name)}</button>
              ${badgesHtml}
            </div>
            <div class="calm-skill-right">
              <span class="calm-skill-stat calm-num">${_escHtml(String(it.stat || 'int').toUpperCase())}</span>
              <div class="calm-build-stepper is-compact">
                <button type="button" class="calm-step-btn" data-action="build:skill-delta" data-skill-key="${_escAttr(it.key)}" data-delta="-1" aria-label="Decrease ${_escAttr(it.name)}">−</button>
                <input type="number" inputmode="decimal" min="0" max="${_escAttr(it.maxRank)}" step="${it.isClass ? '1' : '0.5'}" class="calm-step-val calm-step-input calm-num${overCap ? ' is-over' : ''}" value="${_escAttr(it.ranks)}" data-change-action="build:skill-set" data-skill-key="${_escAttr(it.key)}" aria-label="${_escAttr(it.name)} ranks" />
                <button type="button" class="calm-step-btn" data-action="build:skill-delta" data-skill-key="${_escAttr(it.key)}" data-delta="1" aria-label="Increase ${_escAttr(it.name)}">+</button>
              </div>
              ${locked
                ? `<button type="button" class="calm-skill-roll is-locked calm-num" data-action="build:skill-locked" data-skill-name="${_escAttr(it.name)}" title="Trained Only — put at least 1 rank to roll">🔒 —</button>`
                : `<button type="button" class="calm-skill-roll calm-rollable calm-num" data-action="inventory:roll-skill" data-skill-name="${_escAttr(it.name)}" data-total="${_escAttr(it.total)}" data-subtitle="${_escAttr(it.subtitle || '')}" title="${_escAttr(bdown)}"><span class="calm-roll-ico-hover" aria-hidden="true">${d20Icon}</span><span>${_escHtml(_fmtSigned(it.total))}</span></button>`
              }
              <button type="button" class="calm-skill-pin${it.isPinned ? ' is-pinned' : ''}" data-action="combat:toggle-universal-pin" data-pin-name="${_escAttr(it.name)}" data-pin-type="Skill" data-pin-action="Check" data-pin-desc="${_escAttr(`${it.name} skill check (${_fmtSigned(it.total)})`)}" data-pin-badge="${_escAttr(`${_fmtSigned(it.total)} Check`)}" title="${it.isPinned ? 'Pinned to Play Lens — click to unpin' : 'Pin to Play Lens'}">📌</button>
            </div>
          </div>
        `;
      }).join('');

      bodyHtml = `
        <div class="calm-build-card-body no-pad">
          <div class="calm-build-skills-bar">
            <div class="calm-build-skills-bar-left">
              <div class="calm-seg-track">
                <button type="button" class="calm-seg-btn${_state.skillFilter === 'all' ? ' active' : ''}" data-action="build:skill-filter" data-filter="all">All</button>
                <button type="button" class="calm-seg-btn${_state.skillFilter === 'class' ? ' active' : ''}" data-action="build:skill-filter" data-filter="class">★ Class</button>
                <button type="button" class="calm-seg-btn${_state.skillFilter === 'trained' ? ' active' : ''}" data-action="build:skill-filter" data-filter="trained">Rank &gt; 0</button>
              </div>
              <select class="calm-build-select is-sm" data-change-action="build:skill-stat-filter" aria-label="Ability filter">
                <option value="all"${_state.skillStatFilter === 'all' ? ' selected' : ''}>All Stats</option>
                ${STAT_META.map(sm => `<option value="${_escAttr(sm.key)}"${_state.skillStatFilter === sm.key ? ' selected' : ''}>${_escHtml(sm.code)}</option>`).join('')}
              </select>
            </div>
            <div class="calm-build-skills-bar-right">
              <span class="calm-muted calm-num">Max: Class ${_escHtml(view.maxClassRank)} · Cross ${_escHtml(view.maxCrossRank)}</span>
              <button type="button" class="calm-tool-btn" data-action="prog:sync-class-skills">⭐ Sync Class</button>
              <button type="button" class="calm-tool-btn" data-action="prog:open-custom-skill-modal">+ Custom</button>
              <button type="button" class="calm-tool-btn" data-action="progression:open-skill-consolidation" title="Configure Consolidated Skills">${view.isMerged ? '🔗 Consolidated' : '46 RAW'}</button>
            </div>
          </div>
          <div class="calm-build-skills-grid">${cellsHtml || '<div class="calm-empty-note">No skills match the active filter.</div>'}</div>
        </div>
      `;
    }

    return `
      <section class="calm-stacked-card calm-prep-card tone-emerald" id="calm-build-skills-card">
        <div class="calm-prep-card-head">
          <div class="calm-prep-head-left">
            <span class="calm-card-title">🎯 Skills Matrix</span>
            <span class="calm-prep-vital calm-num">${_escHtml(view.items.length)}</span>
          </div>
          <div class="calm-prep-head-right">
            <span class="calm-prep-vital calm-num">Spent ${_escHtml(view.spentPts)} / ${_escHtml(view.totalPts)}</span>
            <span class="calm-prep-vital calm-num calm-skill-rem ${remTone}">${view.remainingPts < 0 ? `Over +${Math.abs(view.remainingPts)}` : `Remaining ${view.remainingPts} Pts`}</span>
            <button type="button" class="calm-collapse-btn" data-action="build:toggle-collapse" data-card="skills" aria-expanded="${isCollapsed ? 'false' : 'true'}">${_escHtml(colLbl)}</button>
          </div>
        </div>
        ${bodyHtml}
      </section>
    `;
  }

  // ---------------------------------------------------------------------------
  // Persistent Shell & Granular Render
  // ---------------------------------------------------------------------------
  function _ensureBuildShell(mount) {
    let commandSlot = mount.querySelector('#calm-build-command-slot');
    let nextSlot = mount.querySelector('#calm-build-next-slot');
    let cardsGrid = mount.querySelector('#calm-build-cards-grid');
    if (commandSlot && nextSlot && cardsGrid) {
      const cardSlots = {};
      DEFAULT_BUILD_ORDER.forEach(id => { cardSlots[id] = cardsGrid.querySelector(`#calm-build-card-slot-${id}`); });
      const emptySlot = cardsGrid.querySelector('#calm-build-empty-slot');
      return { commandSlot, nextSlot, cardsGrid, cardSlots, emptySlot };
    }

    mount.innerHTML = [
      '<div id="calm-build-command-slot"></div>',
      '<div id="calm-build-next-slot"></div>',
      '<div id="calm-build-cards-grid" class="calm-build-cards-grid">',
      ...DEFAULT_BUILD_ORDER.map(id => `<div id="calm-build-card-slot-${id}" class="calm-card-slot"></div>`),
      '<div id="calm-build-empty-slot" class="calm-card-slot"></div>',
      '</div>'
    ].join('');

    commandSlot = mount.querySelector('#calm-build-command-slot');
    nextSlot = mount.querySelector('#calm-build-next-slot');
    cardsGrid = mount.querySelector('#calm-build-cards-grid');
    const cardSlots = {};
    DEFAULT_BUILD_ORDER.forEach(id => { cardSlots[id] = cardsGrid.querySelector(`#calm-build-card-slot-${id}`); });
    const emptySlot = cardsGrid.querySelector('#calm-build-empty-slot');
    return { commandSlot, nextSlot, cardsGrid, cardSlots, emptySlot };
  }

  function _applyCardLayout(doc, shell) {
    const cfg = _getCardLayout(doc);
    const hiddenSet = new Set(Array.isArray(cfg.hidden) ? cfg.hidden : []);
    const visList = cfg.order.filter(id => !hiddenSet.has(id));

    cfg.order.forEach(id => {
      const slot = shell.cardSlots[id];
      if (!slot) return;
      const isVis = !hiddenSet.has(id);
      slot.hidden = !isVis;
      slot.classList.toggle('calm-span-half', isVis && cfg.spans[id] === 'half');
      if (isVis) shell.cardsGrid.appendChild(slot);
    });
    shell.emptySlot.hidden = visList.length > 0;
    if (visList.length === 0) {
      shell.emptySlot.innerHTML = `
        <div class="calm-stacked-card calm-prep-card">
          <div class="calm-empty-note" style="padding:18px;text-align:center;">
            All Build cards are currently hidden via ⚙️ Layout. Click <strong>⚙️ Layout</strong> above to restore cards.
          </div>
        </div>
      `;
    }
    return visList;
  }

  function _withFocusRestore(ids, fn) {
    const active = typeof document !== 'undefined' ? document.activeElement : null;
    const activeId = active && active.id && ids.includes(active.id) ? active.id : null;
    const selStart = activeId && typeof active.selectionStart === 'number' ? active.selectionStart : null;
    const selEnd = activeId && typeof active.selectionEnd === 'number' ? active.selectionEnd : null;
    fn();
    if (activeId) {
      const next = document.getElementById(activeId);
      if (next) {
        next.focus();
        if (selStart !== null && selEnd !== null && typeof next.setSelectionRange === 'function') {
          try {
            next.setSelectionRange(selStart, selEnd);
          } catch (err) {
            if (typeof root.reportError === 'function') root.reportError('sheet_build:restoreSelection', err);
          }
        }
      }
    }
  }

  function _renderCardById(cardId, doc, derived, isFirst) {
    if (cardId === 'identity') return _renderIdentityCard(doc, isFirst);
    if (cardId === 'progression') return _renderProgressionCard(doc, isFirst);
    if (cardId === 'skills') return _renderSkillsCard(doc, derived, isFirst);
    return '';
  }

  function render(onlySlots) {
    if (typeof document === 'undefined') return;
    const mount = document.getElementById('calm-build-root');
    if (!mount) return;
    if (!_syncOwnership()) return;

    if (Array.isArray(onlySlots) && onlySlots.length > 0) {
      onlySlots.forEach(s => _dirtyCards.add(s));
    } else {
      _dirtyCards.add('command');
      _dirtyCards.add('nextSteps');
      DEFAULT_BUILD_ORDER.forEach(id => _dirtyCards.add(id));
    }
    if (!_isBuildLensActive()) return;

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
      // Auto-expand Identity drawer for brand-new Lv 1 characters, collapsed otherwise unless saved
      if (_state.collapsed.identity === undefined) {
        const progLen = Array.isArray(doc.levelProgression) ? doc.levelProgression.length : 0;
        const isFresh = progLen <= 1 && (!doc.name || /^(new (adventurer|hero)|unnamed|loading)/i.test(String(doc.name)));
        _state.collapsed.identity = !isFresh;
      }
      _dirtyCards.add('command');
      _dirtyCards.add('nextSteps');
      DEFAULT_BUILD_ORDER.forEach(id => _dirtyCards.add(id));
    }

    const derived = _getDerived(doc);
    const shell = _ensureBuildShell(mount);
    const visList = _applyCardLayout(doc, shell);
    const firstId = visList[0] || null;

    _renderLookupMemo = { results: new Map(), srdMaps: new Map(), featMap: null };
    try {
      if (_dirtyCards.has('command') && shell.commandSlot) {
        _withFocusRestore(['calm-build-search'], () => {
          shell.commandSlot.innerHTML = _renderCommandBarHtml();
        });
        _dirtyCards.delete('command');
      }

      if (_dirtyCards.has('nextSteps') && shell.nextSlot) {
        const nextHtml = _renderNextStepsHtml(doc);
        shell.nextSlot.innerHTML = nextHtml;
        shell.nextSlot.hidden = !nextHtml;
        _dirtyCards.delete('nextSteps');
      }

      visList.forEach(id => {
        if (!_dirtyCards.has(id)) return;
        const slot = shell.cardSlots[id];
        if (!slot) return;
        slot.innerHTML = _renderCardById(id, doc, derived, id === firstId);
        _dirtyCards.delete(id);
      });
    } finally {
      _renderLookupMemo = null;
    }

    if (savedScrollY !== null && typeof window !== 'undefined' && typeof window.scrollTo === 'function' && Math.abs(window.scrollY - savedScrollY) > 2) {
      window.scrollTo(window.scrollX || 0, savedScrollY);
    }
  }

  function scheduleRender(opts) {
    const list = Array.isArray(opts) ? opts : (opts && Array.isArray(opts.dirty) ? opts.dirty : null);
    if (list && list.length > 0) {
      list.forEach(s => _dirtyCards.add(s));
    } else {
      _dirtyCards.add('command');
      _dirtyCards.add('nextSteps');
      DEFAULT_BUILD_ORDER.forEach(id => _dirtyCards.add(id));
    }
    if (_rafId) return;
    const raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (fn => setTimeout(fn, 0));
    _rafId = raf(() => {
      _rafId = 0;
      const pending = Array.from(_dirtyCards);
      render(pending.length > 0 ? pending : null);
    });
  }

  // ---------------------------------------------------------------------------
  // Delegated Actions (`build:*`)
  // ---------------------------------------------------------------------------
  function _registerActions() {
    if (!root.Actions || typeof root.Actions.register !== 'function') return;

    root.Actions.register('build:close-popover', () => _closePopover());

    root.Actions.register('build:search', (el) => {
      _state.search = el ? String(el.value || '') : '';
      render(['progression', 'skills']);
    });

    root.Actions.register('build:toggle-collapse', (_el, data) => {
      const card = data && data.card;
      if (!card || !DEFAULT_BUILD_ORDER.includes(card)) return;
      _state.collapsed[card] = !_state.collapsed[card];
      _saveCollapsed();
      render([card]);
    });

    root.Actions.register('build:open-identity', () => {
      const doc = _getDoc();
      if (doc) {
        const cfg = _getCardLayout(doc);
        if (Array.isArray(cfg.hidden) && cfg.hidden.includes('identity')) {
          cfg.hidden = cfg.hidden.filter(k => k !== 'identity');
          _saveCardLayout(doc, cfg);
        }
      }
      _state.collapsed.identity = false;
      _saveCollapsed();
      render(['identity']);
    });

    root.Actions.register('build:id-field', (el, data) => {
      const field = data && data.field;
      const hb = _getBridge('hud');
      if (hb && typeof hb.updateIdentityField === 'function' && field && el) {
        hb.updateIdentityField(field, el.value);
        scheduleRender();
      }
    });

    root.Actions.register('build:abi-delta', (_el, data) => {
      const statKey = data && data.statKey;
      const delta = Number(data && data.delta) || 0;
      const hb = _getBridge('hud');
      if (hb && typeof hb.adjustBaseAbility === 'function' && statKey && delta) {
        hb.adjustBaseAbility(statKey, delta);
        scheduleRender();
      }
    });

    root.Actions.register('build:abi-set', (el, data) => {
      const statKey = data && data.statKey;
      const hb = _getBridge('hud');
      if (hb && typeof hb.setRolledBaseAbility === 'function' && statKey && el) {
        hb.setRolledBaseAbility(statKey, el.value);
        scheduleRender(['identity', 'skills', 'nextSteps']);
      }
    });

    root.Actions.register('build:toggle-planned', () => {
      _state.showPlanned = !_state.showPlanned;
      render(['progression']);
    });

    root.Actions.register('build:entity-info', (el, data) => {
      const name = (data && data.name) || '';
      if (!name) return;
      _openEntityInfoPopover(el, name, {
        levelIdx: data.levelIdx !== undefined ? Number(data.levelIdx) : -1,
        kindHint: data.kindHint || 'feat',
        isAbility: data.isAbility === '1',
        removable: data.removable !== '0',
        sourceName: data.sourceName || ''
      });
    });

    root.Actions.register('build:open-crafter', (_el, data, ev) => {
      _closePopover();
      if (root.Actions.has('entity:inspect')) {
        root.Actions.invoke('entity:inspect', {
          entityKind: data?.entityKind || 'feat',
          entityName: data?.entityName || '',
          entityId: data?.entityId || ''
        }, ev);
      }
    });

    root.Actions.register('build:remove-level-entry', (_el, data) => {
      const pb = _getBridge('progression');
      const idx = Number(data && data.levelIdx);
      const featName = data && data.featName;
      const isAbility = data && data.isAbility === '1';
      _closePopover();
      if (pb && typeof pb.removeFeatFromLevel === 'function' && featName) {
        pb.removeFeatFromLevel(idx, featName, isAbility);
        scheduleRender();
      }
    });

    root.Actions.register('build:open-stat-popover', (el, data) => {
      _openStatPickerPopover(el, Number(data && data.levelIdx) || 0);
    });

    root.Actions.register('build:set-level-stat', (_el, data) => {
      const pb = _getBridge('progression');
      const idx = Number(data && data.levelIdx) || 0;
      const statKey = (data && data.statKey) ? String(data.statKey) : null;
      _closePopover();
      if (pb && typeof pb.selectStatForLevel === 'function') {
        pb.selectStatForLevel(idx, statKey);
        scheduleRender();
      }
    });

    root.Actions.register('build:row-menu', (el, data) => {
      _openRowMenuPopover(el, Number(data && data.levelIdx) || 0);
    });

    root.Actions.register('build:toggle-level-active', (_el, data) => {
      const pb = _getBridge('progression');
      _closePopover();
      if (pb && typeof pb.toggleLevelActive === 'function') {
        pb.toggleLevelActive(Number(data && data.levelIdx) || 0);
        scheduleRender();
      }
    });

    root.Actions.register('build:delete-level-row', (_el, data) => {
      const pb = _getBridge('progression');
      _closePopover();
      if (pb && typeof pb.deleteLevelRow === 'function') {
        pb.deleteLevelRow(Number(data && data.levelIdx) || 0);
        scheduleRender();
      }
    });

    root.Actions.register('build:reroll-level-hp', (_el, data) => {
      const pb = _getBridge('progression');
      _closePopover();
      if (pb && typeof pb.rerollLevelHp === 'function') {
        pb.rerollLevelHp(Number(data && data.levelIdx) || 0);
        scheduleRender();
      }
    });

    root.Actions.register('build:skill-filter', (_el, data) => {
      _state.skillFilter = (data && data.filter) || 'class';
      try { localStorage.setItem('dnd35_skill_filter', _state.skillFilter); } catch (err) {
        if (typeof root.reportError === 'function') root.reportError('sheet_build:skillFilter', err);
      }
      render(['skills']);
    });

    root.Actions.register('build:skill-stat-filter', (el) => {
      _state.skillStatFilter = el ? String(el.value || 'all').toLowerCase() : 'all';
      try { localStorage.setItem('dnd35_skill_stat_filter', _state.skillStatFilter); } catch (err) {
        if (typeof root.reportError === 'function') root.reportError('sheet_build:skillStatFilter', err);
      }
      render(['skills']);
    });

    root.Actions.register('build:skill-toggle-class', (_el, data) => {
      const pb = _getBridge('progression');
      if (pb && typeof pb.toggleSkillClass === 'function' && data?.skillKey) {
        pb.toggleSkillClass(data.skillKey);
        scheduleRender(['skills', 'nextSteps']);
      }
    });

    root.Actions.register('build:skill-delta', (_el, data) => {
      const pb = _getBridge('progression');
      if (pb && typeof pb.adjustSkillRank === 'function' && data?.skillKey) {
        pb.adjustSkillRank(data.skillKey, Number(data.delta) || 0);
        scheduleRender(['skills', 'nextSteps']);
      }
    });

    root.Actions.register('build:skill-set', (el, data) => {
      const pb = _getBridge('progression');
      if (pb && typeof pb.setSkillRank === 'function' && data?.skillKey && el) {
        pb.setSkillRank(data.skillKey, el.value);
        scheduleRender(['skills', 'nextSteps']);
      }
    });

    root.Actions.register('build:skill-spark', (el, data, ev) => {
      if (ev) ev.stopPropagation();
      const doc = _getDoc();
      const view = _collectSkillsView(doc, _getDerived(doc));
      const item = view.items.find(s => s.key === data?.skillKey);
      if (item) _openSkillSparkPopover(el, item);
    });

    root.Actions.register('build:skill-info', (el, data) => {
      const doc = _getDoc();
      const view = _collectSkillsView(doc, _getDerived(doc));
      const item = view.items.find(s => s.key === data?.skillKey);
      if (item) _openSkillBreakdownPopover(el, item, doc);
    });

    root.Actions.register('build:skill-locked', (_el, data) => {
      if (typeof root.showToast === 'function') {
        root.showToast(`${data?.skillName || 'Skill'} is Trained Only — add at least 1 rank to attempt.`, 'info');
      }
    });

    root.Actions.register('build:focus-skills', () => {
      const el = document.getElementById('calm-build-skills-card');
      if (el && typeof el.scrollIntoView === 'function') el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    root.Actions.register('build:rules-menu', (el) => {
      _closePopover();
      if (root.CalmModals && typeof root.CalmModals.openTableRulesModal === 'function') {
        root.CalmModals.openTableRulesModal();
        return;
      }
      if (_isPopoverOpenKind('rules')) { _closePopover(); return; }
      _openRulesPopover(el);
    });

    root.Actions.register('build:set-rule', (el, data) => {
      const hb = _getBridge('hud');
      const key = data && data.setting;
      if (!hb || typeof hb.applySetting !== 'function' || !key || !el) return;
      const val = el.type === 'checkbox' ? Boolean(el.checked) : el.value;
      hb.applySetting(key, val);
      scheduleRender();
    });

    root.Actions.register('build:open-full-settings', () => {
      _closePopover();
      const hb = _getBridge('hud');
      if (hb && typeof hb.openSettingsModal === 'function') hb.openSettingsModal();
    });

    root.Actions.register('build:layout-menu', (el) => {
      if (_isPopoverOpenKind('layout')) { _closePopover(); return; }
      const doc = _getDoc();
      if (doc) _refreshLayoutPopover(doc, el);
    });

    root.Actions.register('build:layout-move', (_el, data) => {
      const doc = _getDoc();
      const cardId = data && data.cardId;
      const dir = Number(data && data.dir) || 0;
      if (!doc || !cardId || !dir) return;
      const cfg = _getCardLayout(doc);
      const pos = cfg.order.indexOf(cardId);
      const nextPos = pos + (dir < 0 ? -1 : 1);
      if (pos < 0 || nextPos < 0 || nextPos >= cfg.order.length) return;
      [cfg.order[pos], cfg.order[nextPos]] = [cfg.order[nextPos], cfg.order[pos]];
      _saveCardLayout(doc, cfg);
      render(DEFAULT_BUILD_ORDER);
      _refreshLayoutPopover(doc, null);
    });

    root.Actions.register('build:layout-span', (_el, data) => {
      const doc = _getDoc();
      const cardId = data && data.cardId;
      const span = (data && data.span) === 'half' ? 'half' : 'full';
      if (!doc || !DEFAULT_BUILD_ORDER.includes(cardId)) return;
      const cfg = _getCardLayout(doc);
      cfg.spans[cardId] = span;
      _saveCardLayout(doc, cfg);
      render([cardId]);
      _refreshLayoutPopover(doc, null);
    });

    root.Actions.register('build:layout-toggle', (_el, data) => {
      const doc = _getDoc();
      const cardId = data && data.cardId;
      if (!doc || !DEFAULT_BUILD_ORDER.includes(cardId)) return;
      const cfg = _getCardLayout(doc);
      const hid = new Set(cfg.hidden || []);
      if (hid.has(cardId)) hid.delete(cardId);
      else hid.add(cardId);
      cfg.hidden = Array.from(hid);
      _saveCardLayout(doc, cfg);
      render([cardId]);
      _refreshLayoutPopover(doc, null);
    });

    root.Actions.register('build:layout-reset', () => {
      const doc = _getDoc();
      if (!doc) return;
      _saveCardLayout(doc, { order: DEFAULT_BUILD_ORDER.slice(), spans: {}, hidden: DEFAULT_HIDDEN_CARDS.slice(), preview: [] });
      render(DEFAULT_BUILD_ORDER);
      _refreshLayoutPopover(doc, null);
    });

    root.Actions.register('build:open-align-pop', (el) => {
      if (_isPopoverOpenKind('alignment')) { _closePopover(); return; }
      _openAlignmentPopover(el);
    });
    root.Actions.register('build:open-size-pop', (el) => {
      if (_isPopoverOpenKind('size')) { _closePopover(); return; }
      _openSizePopover(el);
    });
    root.Actions.register('build:open-gender-pop', (el) => {
      if (_isPopoverOpenKind('gender')) { _closePopover(); return; }
      _openGenderPopover(el);
    });
    root.Actions.register('build:open-deity-pop', (el) => {
      if (_isPopoverOpenKind('deity')) { _closePopover(); return; }
      _openDeityPopover(el, true);
    });
    root.Actions.register('build:deity-search', (el) => {
      _deityQuery = el ? el.value : '';
      const list = document.getElementById('calm-pop-deity-list');
      if (list) list.innerHTML = _renderDeityListHtml(String(_getDoc()?.deity || '').trim());
    });
    root.Actions.register('build:set-id-value', (_el, data) => {
      const hb = _getBridge('hud');
      if (!hb || typeof hb.updateIdentityField !== 'function' || !data?.field) return;
      hb.updateIdentityField(data.field, data.val !== undefined ? data.val : '');
      _closePopover();
      scheduleRender(['identity']);
    });
    root.Actions.register('build:id-custom-apply', (_el, data) => {
      const hb = _getBridge('hud');
      const inp = data?.inputId ? document.getElementById(data.inputId) : null;
      if (!hb || typeof hb.updateIdentityField !== 'function' || !data?.field || !inp) return;
      hb.updateIdentityField(data.field, inp.value.trim());
      _closePopover();
      scheduleRender(['identity']);
    });
  }

  function _init() {
    if (_booted) return;
    _booted = true;
    _syncOwnership();
    _registerActions();

    if (root.Sheet && root.Sheet.regions) {
      root.Sheet.regions.register('calm.build', {
        slices: ['progression', 'skills', 'abilities', 'profile', 'companions', 'defense', 'saves', 'effects', '*'],
        render: (payload) => {
          const sl = Array.isArray(payload && payload.slices) ? payload.slices : ['*'];
          if (sl.includes('*') || sl.some(s => ['progression', 'skills', 'abilities', 'profile', 'companions', 'defense', 'saves', 'effects'].includes(s))) {
            scheduleRender();
          }
        }
      });
    }

    if (typeof document !== 'undefined') {
      let _dragCardId = null;
      document.addEventListener('dragstart', (ev) => {
        const row = ev.target && ev.target.closest ? ev.target.closest('#calm-build-popover .calm-layout-row[data-layout-card-id]') : null;
        if (!row) return;
        _dragCardId = row.getAttribute('data-layout-card-id');
        row.classList.add('is-dragging');
        if (ev.dataTransfer) {
          ev.dataTransfer.effectAllowed = 'move';
          try { ev.dataTransfer.setData('text/plain', _dragCardId || ''); } catch (err) {
            if (typeof root.reportError === 'function') root.reportError('sheet_build:dragStart', err);
          }
        }
      });
      document.addEventListener('dragover', (ev) => {
        if (!_dragCardId) return;
        const row = ev.target && ev.target.closest ? ev.target.closest('#calm-build-popover .calm-layout-row[data-layout-card-id]') : null;
        if (!row) return;
        ev.preventDefault();
        row.classList.add('is-drop-target');
      });
      document.addEventListener('dragleave', (ev) => {
        const row = ev.target && ev.target.closest ? ev.target.closest('#calm-build-popover .calm-layout-row[data-layout-card-id]') : null;
        if (row) row.classList.remove('is-drop-target');
      });
      document.addEventListener('dragend', () => {
        _dragCardId = null;
        document.querySelectorAll('#calm-build-popover .calm-layout-row').forEach(r => r.classList.remove('is-dragging', 'is-drop-target'));
      });
      document.addEventListener('drop', (ev) => {
        const row = ev.target && ev.target.closest ? ev.target.closest('#calm-build-popover .calm-layout-row[data-layout-card-id]') : null;
        if (!row || !_dragCardId) return;
        ev.preventDefault();
        const targetId = row.getAttribute('data-layout-card-id');
        const srcId = _dragCardId;
        _dragCardId = null;
        document.querySelectorAll('#calm-build-popover .calm-layout-row').forEach(r => r.classList.remove('is-dragging', 'is-drop-target'));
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
        _refreshLayoutPopover(doc, null);
      });
    }

    if (typeof window !== 'undefined') {
      window.addEventListener('resize', () => {
        _syncOwnership();
        if (_isBuildLensActive()) scheduleRender();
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

  const buildApi = {
    render,
    scheduleRender,
    syncOwnership: _syncOwnership
  };

  if (root && root.Sheet) {
    root.Sheet.build = buildApi;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = buildApi;
  }
})(typeof window !== 'undefined' ? window : globalThis);
