/**
 * ============================================================================
 * JOYFUL-FERMI D&D 3.5e — DECLARATIVE UI PRIMITIVES & ACTION ROUTER (R2)
 * ============================================================================
 * Provides:
 *   1. `UI.html` / `UI.raw` / `UI.render`: Auto-escaped tagged template
 *      engine preventing XSS and eliminating string-concatenation breakage.
 *   2. Reusable primitives (`UI.Badge`, `UI.Button`, `UI.Card`,
 *      `UI.SectionHeader`, `UI.EmptyState`).
 *   3. `Actions`: Document-level delegated event router (`data-action="..."`,
 *      `data-change-action="..."`, `data-input-action="..."`,
 *      `data-submit-action="..."`, `data-keydown-action="..."`,
 *      `data-keyup-action="..."`) replacing inline event attributes.
 * ============================================================================
 */
(function (root) {
  'use strict';

  function escapeHtml(val) {
    if (val === null || val === undefined || val === false) return '';
    return String(val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function escapeAttr(val) {
    if (val === null || val === undefined || val === false) return '';
    return String(val)
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\n/g, '&#10;')
      .replace(/\r/g, '&#13;');
  }

  /**
   * Escapes a value for a quoted JavaScript string inside an inline handler attribute, as in
   * `fn('${UI.escapeJsString(name)}')`. Every character outside a small safe set
   * becomes a `\uXXXX` escape, so the result holds no quote, backslash, angle bracket or
   * ampersand: neither the HTML attribute parser nor the JS string parser can be broken out of,
   * and the handler receives the original text.
   */
  function escapeJsString(val) {
    if (val === null || val === undefined || val === false) return '';
    return String(val).replace(/[^A-Za-z0-9 _.,:;!?()\[\]@#%^*+=|~\/-]/g, ch => '\\u' + ch.charCodeAt(0).toString(16).padStart(4, '0'));
  }

  function raw(str) {
    const out = (str === null || str === undefined || str === false) ? '' : String(str);
    return {
      __uiRaw: true,
      value: out,
      toString() {
        return out;
      }
    };
  }

  function renderInterpolatedValue(val) {
    if (val === null || val === undefined || val === false) return '';
    if (Array.isArray(val)) {
      let joined = '';
      for (let i = 0; i < val.length; i++) {
        joined += renderInterpolatedValue(val[i]);
      }
      return joined;
    }
    if (typeof val === 'object' && val.__uiRaw === true) {
      return String(val.value ?? '');
    }
    return escapeHtml(val);
  }

  function html(strings, ...values) {
    if (!Array.isArray(strings)) {
      return raw(escapeHtml(strings));
    }
    let out = '';
    for (let i = 0; i < strings.length; i++) {
      out += strings[i];
      if (i < values.length) {
        out += renderInterpolatedValue(values[i]);
      }
    }
    return raw(out);
  }

  function render(container, tpl) {
    if (!container) return '';
    const htmlStr = (tpl && typeof tpl === 'object' && tpl.__uiRaw === true)
      ? String(tpl.value ?? '')
      : renderInterpolatedValue(tpl);
    container.innerHTML = htmlStr;
    return htmlStr;
  }

  function toKebabCase(key) {
    return String(key || '')
      .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
      .replace(/_/g, '-')
      .toLowerCase();
  }

  function renderDatasetAttrs(dataset) {
    if (!dataset || typeof dataset !== 'object') return raw('');
    const parts = [];
    for (const [k, v] of Object.entries(dataset)) {
      if (v === undefined || v === null || v === false) continue;
      const attrName = k.startsWith('data-') ? k : `data-${toKebabCase(k)}`;
      parts.push(`${attrName}="${escapeAttr(v)}"`);
    }
    return raw(parts.length > 0 ? ' ' + parts.join(' ') : '');
  }

  const BADGE_VARIANTS = {
    slate: 'bg-slate-800 text-slate-300 border border-slate-600',
    emerald: 'bg-emerald-950 text-emerald-300 border border-emerald-700',
    healing: 'bg-emerald-950 text-emerald-300 border border-emerald-700',
    rose: 'bg-rose-950 text-rose-300 border border-rose-700',
    damage: 'bg-rose-950 text-rose-300 border border-rose-700',
    purple: 'bg-purple-950 text-purple-300 border border-purple-700',
    sky: 'bg-sky-950 text-sky-300 border border-sky-700',
    amber: 'bg-amber-950 text-amber-300 border border-amber-700',
    indigo: 'bg-indigo-950 text-indigo-300 border border-indigo-700'
  };

  const BUTTON_VARIANTS = {
    slate: 'bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white border-slate-600',
    emerald: 'bg-emerald-600/30 hover:bg-emerald-600 text-emerald-300 hover:text-white border-emerald-500/40',
    rose: 'bg-rose-600/30 hover:bg-rose-600 text-rose-300 hover:text-white border-rose-500/40',
    purple: 'bg-purple-600/30 hover:bg-purple-600 text-purple-300 hover:text-white border-purple-500/40',
    sky: 'bg-sky-600/30 hover:bg-sky-600 text-sky-300 hover:text-white border-sky-500/40',
    amber: 'bg-amber-600/30 hover:bg-amber-600 text-amber-300 hover:text-white border-amber-500/40',
    indigo: 'bg-indigo-600/30 hover:bg-indigo-600 text-indigo-300 hover:text-white border-indigo-500/40'
  };

  function Badge(opts = {}) {
    const {
      text = '',
      variant = 'slate',
      size = 'xs',
      className = '',
      mono = false
    } = opts;
    const vClass = BADGE_VARIANTS[variant] || variant || BADGE_VARIANTS.slate;
    const sizeClass = size === 'sm' ? 'text-[10px] px-1.5 py-0.2' : 'text-[10px] px-1.5 py-0.2';
    const monoClass = mono ? 'font-mono' : '';
    const classes = ['badge', vClass, sizeClass, monoClass, className].filter(Boolean).join(' ');
    return html`<span class="${classes}">${text}</span>`;
  }

  function Button(opts = {}) {
    const {
      label = '',
      icon = '',
      tier = 'sm',
      variant = 'slate',
      action = '',
      dataset = {},
      disabled = false,
      title = '',
      className = ''
    } = opts;
    const tierClass = tier === 'md'
      ? 'ui-btn-md'
      : (tier === 'xs' ? 'ui-btn-xs' : (tier === 'icon-sm' ? 'ui-btn-icon-sm' : 'ui-btn-sm'));
    const vClass = BUTTON_VARIANTS[variant] || variant || BUTTON_VARIANTS.slate;
    const classes = [
      tierClass,
      'shrink-0 whitespace-nowrap inline-flex items-center justify-center gap-1.5 border font-bold transition disabled:opacity-30 disabled:cursor-not-allowed',
      vClass,
      className
    ].filter(Boolean).join(' ');

    const mergedDataset = Object.assign({}, dataset);
    if (action) mergedDataset.action = action;
    const dataAttrs = renderDatasetAttrs(mergedDataset);
    const disabledAttr = disabled ? raw(' disabled') : raw('');
    const titleAttr = title ? raw(` title="${escapeAttr(title)}"`) : raw('');

    return html`<button type="button" class="${classes}"${dataAttrs}${disabledAttr}${titleAttr}>${icon ? html`<span>${icon}</span>` : ''}${label ? html`<span>${label}</span>` : ''}</button>`;
  }

  function Card(opts = {}) {
    const {
      body = '',
      borderClass = 'border-slate-700',
      className = '',
      dataset = {}
    } = opts;
    const classes = [
      'bg-slate-900/90 border p-3 rounded-xl transition shadow-sm',
      borderClass,
      className
    ].filter(Boolean).join(' ');
    const dataAttrs = renderDatasetAttrs(dataset);
    return html`<div class="${classes}"${dataAttrs}>${body}</div>`;
  }

  function SectionHeader(opts = {}) {
    const {
      icon = '',
      title = '',
      count = null,
      badgeClass = 'bg-slate-800 text-slate-300 border-slate-600',
      rightContent = ''
    } = opts;
    return html`
      <div class="flex items-center justify-between border-b border-slate-800/80 pb-1 pt-1.5">
        <div class="flex items-center gap-1.5 text-xs font-bold text-slate-200">
          ${icon ? html`<span>${icon}</span>` : ''}
          <span>${title}</span>
          ${count !== null && count !== undefined ? html`<span class="badge ${badgeClass} text-[10px] ml-1 px-1.5 py-0.2">${count}</span>` : ''}
        </div>
        ${rightContent ? html`<div>${rightContent}</div>` : ''}
      </div>
    `;
  }

  /**
   * Shared Attack Rotation tile strip renderer (Phase P5 #11).
   * Used by both Character Attack Rotation and Companion & Mount Combat so strikes + Full Attack
   * share identical visual grammar and responsive layout.
   */
  function renderAttackRotationHtml(strikes, opts = {}) {
    const list = Array.isArray(strikes) ? strikes : [];
    const isLocked = Boolean(opts.locked);
    const fullAction = opts.fullAction || '';
    const fullIcon = opts.fullIcon || '⚔️';
    const fullDataset = opts.fullDataset || {};
    const totalBtns = list.length + (fullAction ? 1 : 0);
    const btnBasisClass = (totalBtns >= 4) ? 'basis-[calc(25%-5px)] flex-1 min-w-[58px]' : 'flex-1 min-w-[58px]';

    const buttonsHtml = list.map((item) => {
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
      const ds = Object.assign({}, item.dataset || {});
      if (item.action) ds.action = item.action;
      const attrs = renderDatasetAttrs(ds).toString();
      const bVal = Number(item.bonus) || 0;
      const titleAttr = item.title ? ` title="${escapeAttr(item.title)}"` : '';
      return `
        <button type="button"${attrs}${titleAttr} class="${btnBasisClass} min-h-[58px] py-1 px-1.5 ${bgClass} active:scale-95 border ${isLocked ? 'border-slate-800 opacity-50 cursor-not-allowed' : colorBorder + ' cursor-pointer'} rounded-lg flex flex-col items-center justify-center text-center font-mono transition shadow group shrink-0">
          <div class="text-[10px] uppercase tracking-wider ${subtitleColor} font-sans font-bold truncate leading-tight">${escapeHtml(item.label || 'Strike')}</div>
          <div class="text-xs sm:text-sm md:text-base font-black ${textColor} font-mono leading-tight my-0.5">${bVal >= 0 ? '+' : ''}${bVal}</div>
          <div class="text-[10px] font-sans text-slate-400 group-hover:text-slate-300 font-bold truncate leading-tight">${escapeHtml(item.subtitle || '')}</div>
        </button>
      `;
    }).join('');

    let fullBtnHtml = '';
    if (fullAction) {
      const fDs = Object.assign({ action: fullAction }, fullDataset);
      const fAttrs = renderDatasetAttrs(fDs).toString();
      fullBtnHtml = `
        <button type="button"${fAttrs} class="${btnBasisClass} min-h-[58px] py-1 px-1.5 bg-gradient-to-r from-red-600 via-rose-600 to-red-700 hover:from-red-500 hover:to-rose-600 active:scale-95 text-white rounded-lg shadow-md border border-red-400/50 flex flex-col items-center justify-center transition cursor-pointer text-center shrink-0 group">
          <div class="text-[10px] uppercase tracking-wider text-red-100/90 font-sans font-bold truncate flex items-center justify-center gap-0.5 leading-tight">
            <span>${fullIcon}</span>
            <span class="truncate">Full</span>
          </div>
          <div class="text-xs sm:text-sm md:text-base font-black text-white font-mono leading-tight my-0.5 truncate">Attack</div>
          <div class="text-[10px] font-sans text-red-200/90 font-bold truncate leading-tight">Full Round</div>
        </button>
      `;
    }

    return `<div class="flex flex-wrap gap-1.5 w-full">${buttonsHtml}${fullBtnHtml}</div>`;
  }

  function EmptyState(opts = {}) {
    const {
      text = 'No items found.',
      className = ''
    } = opts;
    const classes = [
      'text-center text-slate-500 italic py-4 bg-slate-900/50 rounded-xl border border-slate-800',
      className
    ].filter(Boolean).join(' ');
    return html`<div class="${classes}">${text}</div>`;
  }

  const CONSUMABLE_GROUPS = [
    {
      key: 'healing',
      title: '💖 HEALING ITEMS & POTIONS',
      icon: '💖',
      badgeText: 'Healing',
      badgeBg: 'bg-emerald-950 text-emerald-300 border-emerald-700',
      cardBorder: 'border-emerald-500/40 hover:border-emerald-400',
      btnBg: 'bg-emerald-600/30 hover:bg-emerald-600 text-emerald-300 hover:text-white border-emerald-500/40',
      btnIcon: '💖',
      btnText: 'Drink / Use'
    },
    {
      key: 'wand_damage',
      title: '⚡ WANDS & OFFENSIVE ITEMS',
      icon: '⚡',
      badgeText: 'Wand / Damage',
      badgeBg: 'bg-rose-950 text-rose-300 border-rose-700',
      cardBorder: 'border-rose-500/40 hover:border-rose-400',
      btnBg: 'bg-rose-600/30 hover:bg-rose-600 text-rose-300 hover:text-white border-rose-500/40',
      btnIcon: '⚡',
      btnText: 'Activate'
    },
    {
      key: 'buff',
      title: '🧪 BUFF, CONDITION & UTILITY POTIONS',
      icon: '🧪',
      badgeText: 'Buff',
      badgeBg: 'bg-purple-950 text-purple-300 border-purple-700',
      cardBorder: 'border-purple-500/40 hover:border-purple-400',
      btnBg: 'bg-purple-600/30 hover:bg-purple-600 text-purple-300 hover:text-white border-purple-500/40',
      btnIcon: '🧪',
      btnText: 'Use'
    },
    {
      key: 'daily_charge',
      title: '💍 DAILY CHARGED MAGIC ITEMS (X/DAY)',
      icon: '💍',
      badgeText: 'Daily Charge',
      badgeBg: 'bg-sky-950 text-sky-300 border-sky-700',
      cardBorder: 'border-sky-500/40 hover:border-sky-400',
      btnBg: 'bg-sky-600/30 hover:bg-sky-600 text-sky-300 hover:text-white border-sky-500/40',
      btnIcon: '💍',
      btnText: 'Use'
    },
    {
      key: 'other',
      title: '📦 OTHER CONSUMABLES',
      icon: '📦',
      badgeText: 'Consumable',
      badgeBg: 'bg-slate-800 text-slate-300 border-slate-600',
      cardBorder: 'border-slate-700 hover:border-slate-500',
      btnBg: 'bg-amber-600/30 hover:bg-amber-600 text-amber-300 hover:text-white border-amber-500/40',
      btnIcon: '📦',
      btnText: 'Use'
    }
  ];

  function renderConsumablesView(container, consumablesGrouped) {
    const cg = (consumablesGrouped && consumablesGrouped.inventory && consumablesGrouped.inventory.consumablesGrouped)
      ? consumablesGrouped.inventory.consumablesGrouped
      : (consumablesGrouped || { allItems: [], byGroup: {} });
    const allItems = Array.isArray(cg.allItems) ? cg.allItems : [];

    if (allItems.length === 0) {
      const emptyTpl = EmptyState({ text: 'No consumables or charged items found on belt or in bag.' });
      return container ? render(container, emptyTpl) : emptyTpl.toString();
    }

    const sectionsTpl = CONSUMABLE_GROUPS.map(group => {
      const items = (cg.byGroup && Array.isArray(cg.byGroup[group.key])) ? cg.byGroup[group.key] : [];
      if (items.length === 0) return '';

      const cardsTpl = items.map(item => {
        const isDaily = item.isDaily !== undefined
          ? Boolean(item.isDaily)
          : Boolean(item.dailyCharges && typeof item.dailyCharges.max === 'number');
        const isExhausted = item.isExhausted !== undefined
          ? Boolean(item.isExhausted)
          : (isDaily ? (item.dailyCharges.current <= 0) : (item.qty <= 0));

        const chargeTpl = isDaily
          ? html`Daily Left: <strong class="${item.dailyCharges.current > 0 ? 'text-sky-300' : 'text-rose-400'}">${item.dailyCharges.current} / ${item.dailyCharges.max}</strong>`
          : html`Qty / Charges: <strong class="${item.qty > 0 ? 'text-white' : 'text-rose-400'}">${item.qty}</strong>`;

        let tagBadgeTpl = '';
        if (item.tagBadge && item.tagBadge.text) {
          const tbClass = item.tagBadge.variant === 'damage'
            ? 'bg-rose-950 text-rose-300 border border-rose-700'
            : 'bg-emerald-950 text-emerald-300 border border-emerald-700';
          tagBadgeTpl = html`<span class="badge ${tbClass} text-[10px] font-mono">${item.tagBadge.text}</span>`;
        }

        const targetId = item.sourceType === 'pool'
          ? String(item.poolId ?? '')
          : (item.sourceType === 'slot' ? String(item.slotKey ?? '') : String(item.idx ?? ''));

        const displayDesc = item.shortEffect || item.effect || '';
        const fullDesc = item.fullEffect || item.effect || '';
        const descTpl = (fullDesc && fullDesc !== displayDesc)
          ? html`<span class="ui-desc-tip-trigger" tabindex="0" data-desc-tip="${fullDesc}">${displayDesc}</span>`
          : html`<span>${displayDesc}</span>`;

        return html`
          <div class="bg-slate-900/90 border ${group.cardBorder} p-3 rounded-xl flex items-center justify-between gap-3 transition shadow-sm ${isExhausted ? 'opacity-60' : ''}">
            <div class="min-w-0 flex-1">
              <div class="text-xs font-bold text-white flex items-center gap-1.5 flex-wrap">
                <span>${item.name}</span>
                <span class="badge ${group.badgeBg} text-[10px] font-bold px-1.5 py-0.2">${group.badgeText}</span>
                ${item.isBelt ? html`<span class="badge bg-amber-950 text-amber-300 border border-amber-700 text-[10px]">On Belt</span>` : ''}
                ${item.fromSlot ? html`<span class="badge bg-sky-950 text-sky-300 border border-sky-700 text-[10px]">Equipped</span>` : ''}
                ${tagBadgeTpl}
              </div>
              <div class="text-[10px] text-slate-300 break-words mt-1 flex items-center gap-2 flex-wrap">
                ${descTpl}
                <span class="border-l border-slate-700 pl-2 font-mono text-[11px]">${chargeTpl}</span>
              </div>
            </div>
            <button type="button" data-action="consumable:use" data-source-type="${item.sourceType}" data-id="${targetId}" ${isExhausted ? raw('disabled') : ''} class="shrink-0 whitespace-nowrap inline-flex items-center justify-center gap-1.5 ${group.btnBg} disabled:opacity-30 disabled:cursor-not-allowed border text-xs font-bold px-3 py-1.5 rounded-lg transition self-center">
              <span>${group.btnIcon}</span>
              <span>${isExhausted ? 'Depleted' : group.btnText}</span>
            </button>
          </div>
        `;
      });

      return html`
        <div class="space-y-2">
          ${SectionHeader({
            icon: group.icon,
            title: group.title,
            count: items.length,
            badgeClass: group.badgeBg
          })}
          <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            ${cardsTpl}
          </div>
        </div>
      `;
    });

    const fullTpl = html`${sectionsTpl}`;
    return container ? render(container, fullTpl) : fullTpl.toString();
  }

  // =========================================================================
  // UNIVERSAL ENTITY INSPECTOR & RULE CRAFTER CAPSULE (?embed=1)
  // Zero idle DOM overhead: modals and <iframe> are created on open and destroyed on close.
  // =========================================================================
  let _activeInspectorSpec = null;
  let _activeInspectorResolved = null;
  let _crafterCleanup = null;

  function _syncDnDUI() {
    if (typeof root !== 'undefined' && root.DnDUI && typeof root.DnDUI === 'object') {
      root.DnDUI.openEntityInspector = openEntityInspector;
      root.DnDUI.openRuleCrafter = openRuleCrafter;
    }
  }

  function _isSmallViewport() {
    return typeof window !== 'undefined' && window.innerWidth < 640;
  }

  const _INSPECTOR_TARGET_LABELS = {
    str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma',
    'ability.str': 'Strength', 'ability.dex': 'Dexterity', 'ability.con': 'Constitution', 'ability.int': 'Intelligence', 'ability.wis': 'Wisdom', 'ability.cha': 'Charisma',
    ac: 'AC (All)', 'ac.all': 'AC (All)', 'ac.total': 'AC (All)', 'ac.touch': 'Touch AC', 'ac.flatfooted': 'Flat-Footed AC',
    'ac.armor': 'Armor Bonus', 'ac.shield': 'Shield Bonus', 'ac.natural': 'Natural Armor', 'ac.deflection': 'Deflection AC', 'ac.dodge': 'Dodge AC',
    attack: 'Attack Rolls (All)', 'attack.all': 'Attack Rolls (All)', 'atk.all': 'Attack Rolls (All)',
    'attack.melee': 'Melee Attack', 'atk.melee': 'Melee Attack', 'attack.ranged': 'Ranged Attack', 'atk.ranged': 'Ranged Attack',
    damage: 'Damage (All)', 'damage.all': 'Damage (All)', 'dmg.all': 'Damage (All)', 'damage.melee': 'Melee Damage', 'dmg.melee': 'Melee Damage',
    'save.all': 'All Saving Throws', 'saves.all': 'All Saving Throws', 'save.fort': 'Fortitude', 'save.ref': 'Reflex', 'save.will': 'Will',
    'skill.all': 'All Skills', 'skills.all': 'All Skills', initiative: 'Initiative', init: 'Initiative',
    'speed.land': 'Land Speed', speed: 'Land Speed', 'hp.temp': 'Temporary HP', grapple: 'Grapple'
  };

  function _humanizeInspectorTarget(t) {
    const raw = String(t || '').trim();
    if (!raw) return 'Stat';
    const low = raw.toLowerCase();
    if (_INSPECTOR_TARGET_LABELS[low]) return _INSPECTOR_TARGET_LABELS[low];
    const sk = raw.match(/^skill\.(.+)$/i);
    if (sk) return sk[1].replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
    return raw;
  }

  function _cleanInspectorHtml(raw) {
    return String(raw || '')
      .replace(/<\s*br\s*\/?>/gi, '\n')
      .replace(/<\s*\/p\s*>/gi, '\n\n')
      .replace(/<\s*\/li\s*>/gi, '\n')
      .replace(/<\s*li[^>]*>/gi, '• ')
      .replace(/<\s*hr\s*\/?>/gi, '\n')
      .replace(/<[^>]*>/g, '')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;/gi, "'")
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n[ \t]+/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  function _formatBlockChipText(eff) {
    if (!eff || typeof eff !== 'object') return '';
    if (eff.summary) return String(eff.summary);
    const t = String(eff.type || 'effect');
    if (t === 'stat') {
      const tgt = Array.isArray(eff.targets) ? eff.targets.map(_humanizeInspectorTarget).join(', ') : _humanizeInspectorTarget(eff.target || 'stat');
      const val = eff.mode === 'formula' ? (eff.formula || '0') : ((Number(eff.value) >= 0 ? '+' : '') + (eff.value !== undefined ? eff.value : 0));
      const btRaw = eff.btype || eff.bonusType || '';
      const btype = btRaw && btRaw.toLowerCase() !== 'untyped' ? ` ${btRaw.charAt(0).toUpperCase() + btRaw.slice(1)}` : '';
      return `${val}${btype} → ${tgt}`;
    }
    if (t === 'roll') {
      if (eff.kind === 'Temp HP') {
        if (eff.scaling === 'perCL') {
          const base = eff.die === 'flat' ? (Number(eff.count) > 0 ? `${eff.count} + ` : '') : `${eff.count || 1}${eff.die} + `;
          return `Temp HP: ${base}${eff.amount || 1}/CL (max +${eff.max || 20})`;
        }
        return `Temp HP: ${eff.die === 'flat' ? (eff.count || 0) : `${eff.count || 1}${eff.die || 'd6'}`}`;
      }
      const dice = eff.die === 'flat' ? String(eff.count || 0) : `${eff.count || 1}${eff.die || 'd6'}`;
      return `${eff.kind || 'Damage'} ${dice}${eff.dmgType ? ' ' + eff.dmgType : ''}`;
    }
    if (t === 'defense') {
      if (eff.mode && eff.what) return `${eff.mode}: ${eff.what}`;
      return `Defense: ${eff.defKind || eff.what || eff.sense || eff.state || 'Trait'}`;
    }
    if (t === 'when') {
      return `When / While (${Array.isArray(eff.branches) ? eff.branches.length : 1} branch)`;
    }
    if (t === 'resource') {
      return `@${eff.varKey || eff.name || 'resource'}`;
    }
    if (t === 'carrier') {
      return `Carrier: ${eff.carrierMode || 'channel'}`;
    }
    if (t === 'attack') {
      return `Attack: ${eff.rider || eff.natural || eff.weaponMod || 'Extra Attack'}`;
    }
    return eff.label || eff.name || eff.spell || `Rule: ${t}`;
  }

  function _collectRuleBlockSummaries(entry) {
    const chips = [];
    if (!entry || typeof entry !== 'object') return chips;
    if (Array.isArray(entry.effects)) {
      entry.effects.forEach((ef) => {
        const txt = _formatBlockChipText(ef);
        if (txt) chips.push(txt);
      });
    }
    if (entry.ruleFlags && typeof entry.ruleFlags === 'object') {
      if (entry.ruleFlags.immuneFear && !chips.some((c) => /fear/i.test(c))) chips.push('Immunity: Fear');
      if (entry.ruleFlags.immuneMindAffecting && !chips.some((c) => /mind-affecting/i.test(c))) chips.push('Immunity: Mind-Affecting');
      if (entry.ruleFlags.freedomOfMovement) chips.push('Freedom of Movement');
      if (entry.ruleFlags.extraAttackFullAttack) chips.push('+1 Extra Attack (Full Attack)');
    }
    if (entry.tempHpFormula && !chips.some((c) => /temp hp/i.test(c))) {
      chips.push(`Temp HP: ${entry.tempHpFormula}`);
    }
    return chips;
  }

  function _collectStatChips(entry, kind) {
    const stats = [];
    if (!entry || typeof entry !== 'object') return stats;
    const capWord = (s) => { const str = String(s || '').trim(); return str ? str.charAt(0).toUpperCase() + str.slice(1) : ''; };
    const addStat = (label, val) => {
      if (val === undefined || val === null || val === '') return;
      stats.push({ label, val: String(val) });
    };
    const isSpellLike = ['spell', 'maneuver', 'psionic', 'psionics', 'incarnum', 'pactmagic', 'shadowmagic', 'truenaming'].includes(kind) || entry.type === 'Spell' || Boolean(entry.learnedAt);
    if (entry.damage) addStat('Damage', entry.damage);
    if (entry.crit) addStat('Crit', entry.crit);
    else if (entry.weapon && entry.weapon.critMultiplier) {
      const low = entry.weapon.effectiveCritRange || entry.weapon.baseCritRange || 20;
      addStat('Crit', `${low < 20 ? low + '-20' : '20'}/x${entry.weapon.critMultiplier}`);
    }
    const schoolVal = (entry.spell && entry.spell.school) || entry.school || (isSpellLike && entry.category ? entry.category : '');
    if (schoolVal) {
      const sub = entry.subschool ? ` (${capWord(entry.subschool)})` : '';
      const descList = Array.isArray(entry.descriptors) ? entry.descriptors.join(', ') : (entry.spell && Array.isArray(entry.spell.descriptors) ? entry.spell.descriptors.join(', ') : (entry.descriptors || ''));
      const desc = descList ? ` [${descList}]` : '';
      addStat('School', `${schoolVal}${sub}${desc}`);
    }
    if (entry.discipline || (entry.spell && entry.spell.discipline)) addStat('Discipline', entry.discipline || entry.spell.discipline);
    if (entry.learnedAt && entry.learnedAt.class && Object.keys(entry.learnedAt.class).length) {
      const abbr = { Wizard: 'Sor/Wiz', Sorcerer: 'Sor/Wiz', Cleric: 'Clr', Druid: 'Drd', Bard: 'Brd', Paladin: 'Pal', Ranger: 'Rgr' };
      const seen = {};
      const parts = [];
      Object.keys(entry.learnedAt.class).forEach((c) => {
        const a = abbr[c] || c;
        if (seen[a] === undefined) { seen[a] = true; parts.push(`${a} ${entry.learnedAt.class[c]}`); }
      });
      addStat('Level', parts.join(', '));
    } else if (entry.spell && Array.isArray(entry.spell.classLevels) && entry.spell.classLevels.length) {
      addStat('Level', entry.spell.classLevels.map((c) => `${c.class} ${c.level}`).join(', '));
    } else if (entry.level !== undefined) {
      addStat('Level', entry.level);
    }
    if (entry.ppCost !== undefined || entry.powerPointsCost) addStat('PP Cost', entry.ppCost !== undefined ? entry.ppCost : entry.powerPointsCost);
    if (entry.castingTime || (entry.delivery && entry.delivery.action)) addStat('Action', capWord(entry.castingTime || entry.delivery.action));
    if (entry.range || (entry.delivery && entry.delivery.range)) addStat('Range', capWord(entry.range || entry.delivery.range));
    else if (entry.weapon && entry.weapon.rangeIncrement) addStat('Range', `${entry.weapon.rangeIncrement} ft.`);
    if (entry.target || entry.area || (entry.delivery && entry.delivery.area)) addStat('Target / Area', entry.area || entry.target || entry.delivery.area);
    if (entry.duration || (entry.lifecycle && entry.lifecycle.durationText)) addStat('Duration', entry.duration || entry.lifecycle.durationText);
    const saveVal = entry.save || entry.savingThrow || (entry.delivery && entry.delivery.save && entry.delivery.save.type ? `${entry.delivery.save.type} ${(entry.delivery.save.effect || '').toLowerCase()}`.trim() : '');
    if (saveVal && !/^none$/i.test(saveVal)) addStat('Save', saveVal);
    const srVal = entry.sr === true ? 'Yes' : (entry.sr === false ? 'No' : (entry.spellResistance || (entry.delivery && entry.delivery.spellResistance) || ''));
    if (srVal) addStat('SR', srVal);
    if (entry.armorBonus !== undefined) addStat('Armor Bonus', `+${entry.armorBonus}`);
    else if (entry.armor && entry.armor.armorBonus !== undefined) addStat('Armor Bonus', `+${entry.armor.armorBonus}`);
    if (entry.maxDex !== undefined && entry.maxDex !== null) addStat('Max Dex', `+${entry.maxDex}`);
    if (entry.acp !== undefined) addStat('ACP', entry.acp);
    if (entry.asf !== undefined) addStat('ASF', `${entry.asf}%`);
    const slotVal = (entry.item && entry.item.slot) || entry.slot;
    if (slotVal && String(slotVal).toLowerCase() !== 'none') addStat('Slot', slotVal);
    const priceVal = entry.priceGp !== undefined ? entry.priceGp : (entry.gpValue !== undefined ? entry.gpValue : (entry.cost !== undefined ? entry.cost : (entry.item && entry.item.price)));
    if (priceVal !== undefined && priceVal !== null && priceVal !== '') addStat('Value', `${priceVal} gp`);
    const prereq = entry.prereq || (entry.prerequisites && entry.prerequisites.text);
    if (prereq && prereq !== '-') addStat('Prerequisites', prereq);
    if (kind === 'class' && entry.hd) addStat('Hit Die', `d${entry.hd}`);
    if (kind === 'race' && entry.size) addStat('Size', entry.size);
    return stats;
  }

  function _kindSupportsReplace(kind) {
    const k = String(kind || '').toLowerCase();
    if (['weapon', 'item', 'armor', 'shield', 'feat', 'race', 'template', 'spell', 'maneuver', 'psionic', 'psionics', 'incarnum', 'pactmagic', 'shadowmagic', 'truenaming'].includes(k)) {
      return typeof root.openCompendiumDrawer === 'function'
        || typeof root.openEquipmentSlotModal === 'function'
        || typeof root.openWeaponSetModal === 'function';
    }
    return false;
  }

  function _kindSupportsRemove(kind) {
    const k = String(kind || '').toLowerCase();
    return ['weapon', 'item', 'armor', 'shield', 'feat', 'boon', 'template', 'spell', 'maneuver', 'psionic', 'psionics', 'incarnum', 'pactmagic', 'shadowmagic', 'truenaming', 'class'].includes(k);
  }

  function closeEntityInspector() {
    if (typeof document === 'undefined') return;
    const modal = document.getElementById('entity-inspector-modal');
    if (modal) modal.remove();
    _activeInspectorSpec = null;
    _activeInspectorResolved = null;
  }

  function closeRuleCrafter() {
    if (typeof _crafterCleanup === 'function') {
      const fn = _crafterCleanup;
      _crafterCleanup = null;
      try { fn(); } catch (_) {}
    }
    if (typeof document !== 'undefined') {
      if (document.documentElement) {
        document.documentElement.removeAttribute('data-crafter-open');
      }
      const modal = document.getElementById('rule-crafter-modal');
      if (modal) {
        const iframe = modal.querySelector('iframe');
        if (iframe) {
          try { iframe.src = 'about:blank'; } catch (_) {}
          iframe.remove();
        }
        modal.remove();
      }
    }
  }

  // The character's own entries for the Rule Crafter pickers (homebrew, Crafter overrides, campaign packs);
  // unmodified SRD snapshot copies are core data and stay out.
  function collectCrafterHomebrew() {
    const doc = (root.CharStore && typeof root.CharStore.getDoc === 'function' && root.CharStore.getDoc()) || root.character || null;
    if (!doc) return [];
    const SC = root.SrdCompendium;
    const seen = new Set();
    const out = [];
    const add = (e) => {
      if (!e || typeof e !== 'object' || !e.name) return;
      const id = String(e.id || e.name);
      if (seen.has(id)) return;
      seen.add(id);
      const abil = String(e.abilityType || '').trim();
      out.push({
        id,
        name: String(e.name),
        type: e.type || '',
        blueprint: e.blueprint || '',
        kindLabel: e.type || e.blueprint || 'Homebrew',
        abilityType: /^(su|sp|ex)/i.test(abil) ? abil.slice(0, 2).charAt(0).toUpperCase() + abil.slice(1, 2).toLowerCase() : 'Ex',
        desc: String(e.shortDescription || e.text || e.benefit || e.description || ''),
        level: e.level,
        learnedAt: e.learnedAt,
        category: e.category,
        prereq: typeof e.prereq === 'string' ? e.prereq : '',
        source: e.source || 'Homebrew'
      });
    };
    if (doc.customEntries && typeof doc.customEntries === 'object' && !Array.isArray(doc.customEntries)) {
      Object.values(doc.customEntries).forEach(add);
    }
    (Array.isArray(doc.customDb) ? doc.customDb : []).forEach((e) => {
      const isSnapshot = e && e._snapshot && e._snapshot.origin === 'srd-snapshot';
      if (isSnapshot && !(SC && typeof SC.isUserCustomizedEntry === 'function' && SC.isUserCustomizedEntry(e))) return;
      add(e);
    });
    return out;
  }

  function openRuleCrafter(opts) {
    if (typeof document === 'undefined' || !document.body) return null;
    const options = opts || {};
    closeRuleCrafter();

    const isCalmDesktop = () => Boolean(
      (typeof window !== 'undefined' && window.Sheet?.shell?.isCalmLayout)
        ? window.Sheet.shell.isCalmLayout()
        : (typeof document !== 'undefined' && document.documentElement && document.documentElement.getAttribute('data-sheet-shell') === 'calm')
    );

    const modal = document.createElement('div');
    modal.id = 'rule-crafter-modal';
    modal.className = 'fixed inset-0 flex justify-center bg-slate-950/85 backdrop-blur-sm';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', 'Rule Crafter');

    const panel = document.createElement('div');
    panel.className = 'w-full bg-slate-900 border border-amber-500/40 shadow-2xl overflow-hidden flex flex-col';

    const wsHeader = document.createElement('div');
    wsHeader.className = 'calm-crafter-ws-bar';
    wsHeader.innerHTML = `
      <div class="calm-crafter-ws-title">
        <span>⚒️ Rule Crafter Workspace</span>
        <span class="calm-crafter-ws-hint">Rule Master persona stays live below</span>
      </div>
      <button type="button" class="calm-m-btn" data-action="crafter:close-workspace">← Back to Sheet</button>
    `;

    const applyResponsiveShell = () => {
      const calmWs = isCalmDesktop();
      const small = _isSmallViewport();
      if (calmWs) {
        if (document.documentElement) document.documentElement.setAttribute('data-crafter-open', '1');
        modal.className = 'calm-crafter-workspace';
        modal.setAttribute('data-crafter-workspace', 'calm');
        modal.setAttribute('role', 'region');
        modal.setAttribute('aria-modal', 'false');
        modal.style.zIndex = '42';
        modal.style.alignItems = '';
        modal.style.padding = '';
        wsHeader.hidden = false;
        panel.className = 'calm-crafter-ws-panel';
        panel.style.maxWidth = '';
        panel.style.width = '';
        panel.style.height = '';
        panel.style.maxHeight = '';
        panel.style.borderRadius = '';
      } else {
        if (document.documentElement) document.documentElement.removeAttribute('data-crafter-open');
        modal.className = 'fixed inset-0 flex justify-center bg-slate-950/85 backdrop-blur-sm';
        modal.removeAttribute('data-crafter-workspace');
        modal.setAttribute('role', 'dialog');
        modal.setAttribute('aria-modal', 'true');
        modal.style.zIndex = '10050';
        modal.style.alignItems = small ? 'flex-end' : 'center';
        modal.style.padding = small ? '0' : '12px';
        wsHeader.hidden = true;
        panel.className = 'w-full bg-slate-900 border border-amber-500/40 shadow-2xl overflow-hidden flex flex-col';
        panel.style.maxWidth = '1220px';
        panel.style.width = '100%';
        panel.style.height = small ? '94vh' : '90vh';
        panel.style.maxHeight = '94vh';
        panel.style.borderRadius = small ? '16px 16px 0 0' : '16px';
      }
    };

    const iframe = document.createElement('iframe');
    iframe.id = 'rule-crafter-iframe';
    iframe.src = 'forge_sandbox.html?embed=1&v=' + Date.now();
    iframe.title = 'Rule Crafter';
    iframe.setAttribute('style', 'width:100%;height:100%;border:0;background:#0a0f1d;display:block;flex:1 1 auto;');
    panel.appendChild(wsHeader);
    panel.appendChild(iframe);
    modal.appendChild(panel);
    document.body.appendChild(modal);
    applyResponsiveShell();

    const onMessage = (event) => {
      if (!event || !event.data || typeof event.data !== 'object') return;
      if (iframe.contentWindow && event.source !== iframe.contentWindow) return;
      if (typeof window !== 'undefined' && window.location && window.location.origin && window.location.origin !== 'null' && event.origin && event.origin !== window.location.origin) return;
      const msg = event.data;
      if (msg.type === 'crafter:ready') {
        if (iframe.contentWindow) {
          const bridge = root.CharStore && root.CharStore.StudioBridge;
          const rawEntry = options.rawEntry || ((options.entry && options.entry.schemaVersion !== 3) ? options.entry : null);
          let payloadEntry = options.entry || null;
          const kindStr = options.kind || (options.context && options.context.kind);
          if (payloadEntry && payloadEntry.schemaVersion !== 3 && bridge && typeof bridge.toV3CrafterDraft === 'function') {
            payloadEntry = bridge.toV3CrafterDraft(payloadEntry, kindStr);
          }
          iframe.contentWindow.postMessage({
            type: 'crafter:loadEntry',
            rawEntry: rawEntry,
            entry: payloadEntry,
            homebrew: collectCrafterHomebrew(),
            context: Object.assign({
              kind: kindStr || null,
              blueprint: options.blueprint || (options.context && options.context.blueprint) || null,
              initialPrompt: options.initialPrompt || (options.context && options.context.initialPrompt) || '',
              allowCharacterScope: options.allowCharacterScope !== false,
              originalId: options.originalId || (payloadEntry && payloadEntry.id) || null
            }, options.context || {})
          }, '*');
        }
      } else if (msg.type === 'crafter:saveEntry') {
        if (typeof options.onSave === 'function') {
          options.onSave(msg);
        } else if (root.CharStore && root.CharStore.StudioBridge && typeof root.CharStore.StudioBridge.saveFromCrafter === 'function') {
          root.CharStore.StudioBridge.saveFromCrafter(msg.entry, {
            saveScope: msg.saveScope,
            originalId: msg.originalId || options.originalId || null,
            context: Object.assign({}, options.context || {}, msg.context || {})
          });
        }
        const reopenSpec = _activeInspectorSpec ? Object.assign({}, _activeInspectorSpec) : null;
        closeRuleCrafter();
        if (reopenSpec && document.getElementById('entity-inspector-modal')) {
          openEntityInspector(reopenSpec);
        }
      } else if (msg.type === 'crafter:close') {
        if (msg.reason === 'escape' && modal.getAttribute('data-crafter-workspace') === 'calm') return;
        closeRuleCrafter();
        if (typeof options.onClose === 'function') options.onClose();
      }
    };

    const handleModalKeyDown = (event) => {
      if (!event || event.key !== 'Escape' || event.defaultPrevented) return;
      if (modal.getAttribute('data-crafter-workspace') === 'calm') return;
      const t = event.target;
      if (t && typeof t.closest === 'function' && t.closest('#rm-assist-quickbar, #rm-assist-panel, .calm-modal-backdrop, .calm-popover')) return;
      closeRuleCrafter();
      if (typeof options.onClose === 'function') options.onClose();
    };

    const onBackdropClick = (event) => {
      if (modal.getAttribute('data-crafter-workspace') === 'calm') return;
      if (event && event.target === modal) {
        closeRuleCrafter();
        if (typeof options.onClose === 'function') options.onClose();
      }
    };

    const onResize = () => applyResponsiveShell();

    window.addEventListener('message', onMessage);
    window.addEventListener('keydown', handleModalKeyDown);
    window.addEventListener('resize', onResize);
    modal.addEventListener('click', onBackdropClick);

    _crafterCleanup = () => {
      window.removeEventListener('message', onMessage);
      window.removeEventListener('keydown', handleModalKeyDown);
      window.removeEventListener('resize', onResize);
      modal.removeEventListener('click', onBackdropClick);
    };
    return modal;
  }

  function openEntityInspector(spec) {
    if (typeof document === 'undefined' || !document.body) return null;
    _syncDnDUI();
    const query = typeof spec === 'string' ? { name: spec } : Object.assign({}, spec || {});
    const bridge = root.CharStore && root.CharStore.StudioBridge;
    const resolved = (bridge && typeof bridge.resolveEntity === 'function')
      ? bridge.resolveEntity(query)
      : {
        entry: query.entry || { id: query.id || '', name: query.name || 'Entry', type: query.kind || 'Feature' },
        resolvedId: query.id || null,
        kind: query.kind || null,
        isCustomOverride: false,
        customKind: null,
        hasSrdBase: false
      };

    if (!resolved || !resolved.entry) return null;
    const entry = resolved.entry;
    const kind = String(resolved.kind || query.kind || entry.type || 'feature').toLowerCase();

    closeEntityInspector();
    _activeInspectorSpec = query;
    _activeInspectorResolved = resolved;

    const kindLabelMap = {
      weapon: 'Weapon',
      item: 'Equipment / Item',
      armor: 'Armor',
      shield: 'Shield',
      feat: 'Feat',
      boon: 'Homebrew',
      spell: 'Spell',
      maneuver: 'Maneuver',
      psionic: 'Psionic Power',
      psionics: 'Psionic Power',
      incarnum: 'Soulmeld',
      pactmagic: 'Vestige',
      shadowmagic: 'Mystery',
      truenaming: 'Utterance',
      class: 'Class',
      race: 'Race',
      domain: 'Domain',
      deity: 'Deity',
      template: 'Template'
    };
    const kindLabel = kindLabelMap[kind] || (entry.type || 'Entity');
    const sourceText = entry.source || (resolved.sourceLocation === 'srd' ? 'Official SRD' : 'Character Sheet');
    const gpDesc = (entry.grants && entry.grants.grantedPower && entry.grants.grantedPower.text) || (entry.grantedPower && entry.grantedPower.description) || '';
    const rawBodyDesc = entry.benefit || entry.description || entry.text || gpDesc || entry.summary || entry.shortDescription || entry.notes || '';
    const bodyDesc = _cleanInspectorHtml(rawBodyDesc) || 'No official rule text recorded for this entry.';
    const statChips = _collectStatChips(entry, kind);
    const blockChips = _collectRuleBlockSummaries(entry);
    const showReplace = _kindSupportsReplace(kind);
    const showRemove = _kindSupportsRemove(kind);

    const modal = document.createElement('div');
    modal.id = 'entity-inspector-modal';
    modal.className = 'fixed inset-0 flex justify-center bg-slate-950/80 backdrop-blur-sm';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', entry.name || 'Entity Inspector');

    const small = _isSmallViewport();
    modal.style.zIndex = '10040';
    modal.style.alignItems = small ? 'flex-end' : 'center';
    modal.style.padding = small ? '0' : '16px';

    const panelRadius = small ? '16px 16px 0 0' : '16px';
    modal.innerHTML = `<div class="w-full max-w-lg bg-slate-900 border border-slate-700 shadow-2xl overflow-hidden flex flex-col" style="max-height:90vh;border-radius:${panelRadius};">
      <div class="p-4 border-b border-slate-800 bg-slate-950/70 flex items-start justify-between gap-3">
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-2 flex-wrap">
            <h3 class="text-base font-bold text-white leading-tight break-words">${escapeHtml(entry.name || query.name || 'Entity')}</h3>
            ${resolved.customKind === 'override' ? '<span class="px-2 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-500/50 text-[10px] font-bold">⚒️ Crafted Override</span>' : (resolved.customKind === 'homebrew' ? '<span class="px-2 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-500/50 text-[10px] font-bold">⚒️ Homebrew</span>' : '')}
          </div>
          <div class="mt-1 flex items-center gap-1.5 flex-wrap text-[11px] text-slate-400">
            <span class="px-2 py-0.5 rounded bg-slate-800 text-slate-200 border border-slate-700 font-semibold">${escapeHtml(kindLabel)}</span>
            <span class="text-slate-400">• ${escapeHtml(sourceText)}</span>
          </div>
        </div>
        <button type="button" data-action="entity:close-inspector" class="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-xs font-bold cursor-pointer shrink-0" aria-label="Close">✕</button>
      </div>
      <div class="p-4 overflow-y-auto space-y-3 text-xs text-slate-200" style="min-height:0;">
        <div class="bg-slate-950/60 border border-slate-800 rounded-lg p-3 leading-relaxed text-slate-200 break-words" style="white-space:pre-wrap;">${escapeHtml(bodyDesc)}</div>
        ${statChips.length ? `<div class="flex flex-wrap gap-1.5">${statChips.map((s) => `<div class="px-2 py-1 rounded bg-slate-800/90 border border-slate-700 text-[11px]"><span class="text-slate-400">${escapeHtml(s.label)}:</span> <span class="text-white font-semibold">${escapeHtml(s.val)}</span></div>`).join('')}</div>` : ''}
        ${blockChips.length ? `<div><div class="text-[10px] font-bold uppercase tracking-wider text-amber-300 mb-1.5">Active Rule Blocks</div><div class="flex flex-wrap gap-1.5">${blockChips.map((b) => `<span class="px-2 py-0.5 rounded bg-amber-950/60 text-amber-200 border border-amber-500/40 text-[10px] font-mono">${escapeHtml(b)}</span>`).join('')}</div></div>` : ''}
      </div>
      <div class="p-3 border-t border-slate-800 bg-slate-950/80 flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap items-center gap-1.5">
          <button type="button" data-action="entity:edit-crafter" class="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-slate-950 font-bold text-xs cursor-pointer shadow-sm">⚒️ Edit in Rule Crafter</button>
          ${resolved.customKind === 'override' ? '<button type="button" data-action="entity:reset-srd" class="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-200 border border-amber-500/40 font-semibold text-xs cursor-pointer">↺ Reset to Official SRD</button>' : (resolved.customKind === 'homebrew' ? '<button type="button" data-action="entity:reset-srd" class="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-rose-200 border border-rose-500/40 font-semibold text-xs cursor-pointer">🗑️ Delete Homebrew</button>' : '')}
        </div>
        <div class="flex flex-wrap items-center gap-1.5">
          ${showReplace ? '<button type="button" data-action="entity:replace" class="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-semibold text-xs cursor-pointer">🔄 Replace</button>' : ''}
          ${showRemove ? '<button type="button" data-action="entity:remove" class="px-2.5 py-1.5 rounded-lg bg-rose-950/80 hover:bg-rose-900 text-rose-200 border border-rose-700/60 font-semibold text-xs cursor-pointer">🗑️ Remove</button>' : ''}
        </div>
      </div>
    </div>`;

    modal.addEventListener('click', (event) => {
      if (event.target === modal) closeEntityInspector();
    });
    document.body.appendChild(modal);
    return modal;
  }

  function _removeEntityFromCharacter(spec, resolved) {
    const doc = (root.CharStore && typeof root.CharStore.getDoc === 'function' && root.CharStore.getDoc()) || root.character;
    if (!doc) return false;
    const kind = String((spec && spec.kind) || (resolved && resolved.kind) || '').toLowerCase();
    const targetName = String((resolved && resolved.entry && resolved.entry.name) || (spec && spec.name) || '').trim().toLowerCase();
    const targetId = (resolved && resolved.resolvedId) || (spec && spec.id) || null;
    const matches = (item) => {
      if (!item) return false;
      if (typeof item === 'string') {
        const clean = item.replace(/^\[Homebrew\]\s*/i, '').replace(/^Homebrew:\s*/i, '').trim().toLowerCase();
        return targetName && (item.trim().toLowerCase() === targetName || clean === targetName);
      }
      if (targetId && (item.id === targetId || item.customEntryId === targetId)) return true;
      if (targetName && item.name && item.name.trim().toLowerCase() === targetName) return true;
      return false;
    };

    let changed = false;
    if (spec && spec.slotKey && doc.bodySlots && doc.bodySlots[spec.slotKey]) {
      doc.bodySlots[spec.slotKey] = null;
      changed = true;
    }
    if (kind === 'weapon' && Array.isArray(doc.weaponSets) && targetName) {
      doc.weaponSets.forEach((ws) => {
        if (ws && String(ws.mainWeapon || '').trim().toLowerCase() === targetName) {
          ws.mainWeapon = '';
          changed = true;
        }
      });
    }
    if (kind === 'boon' && Array.isArray(doc.levelProgression) && spec && spec.levelIndex !== undefined && spec.levelIndex !== null) {
      const lp = doc.levelProgression[Number(spec.levelIndex)];
      if (lp) {
        ['otherBonuses', 'bonusFeats', 'specials'].forEach((k) => {
          if (Array.isArray(lp[k])) {
            const next = lp[k].filter((x) => !matches(x));
            if (next.length !== lp[k].length) { lp[k] = next; changed = true; }
          }
        });
      }
    }
    if (kind === 'class' && Array.isArray(doc.levelProgression) && spec && spec.levelIndex !== undefined && spec.levelIndex !== null) {
      const idx = Number(spec.levelIndex);
      if (doc.levelProgression[idx]) {
        doc.levelProgression.splice(idx, 1);
        changed = true;
      }
    }
    const listMap = {
      weapon: ['weapons'],
      item: ['gearPool', 'inventory'],
      armor: ['gearPool', 'inventory'],
      shield: ['gearPool', 'inventory'],
      feat: ['feats'],
      boon: ['homebrewBoons', 'feats'],
      template: ['templates'],
      spell: ['spells', 'knownSpells', 'preparedSpells'],
      maneuver: ['maneuvers', 'spells'],
      psionic: ['psionics'],
      psionics: ['psionics'],
      incarnum: ['incarnum'],
      pactmagic: ['pactMagic'],
      shadowmagic: ['shadowMagic'],
      truenaming: ['truenaming']
    };
    (listMap[kind] || []).forEach((arrKey) => {
      if (!Array.isArray(doc[arrKey])) return;
      const next = doc[arrKey].filter((item) => !matches(item));
      if (next.length !== doc[arrKey].length) {
        doc[arrKey] = next;
        changed = true;
      }
    });

    if (changed) {
      if (root.CharStore && typeof root.CharStore.recompute === 'function') {
        root.CharStore.recompute('crafter');
      }
      if (typeof root.saveStateToStorage === 'function') root.saveStateToStorage(true);
      if (typeof root.renderAll === 'function') root.renderAll();
    }
    return changed;
  }

  function _registerCrafterActionsOnce() {
    if (Actions.has('entity:inspect')) return;

    Actions.register('entity:inspect', (el, dataset, event) => {
      if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
      const spec = {
        kind: dataset.entityKind || dataset.kind || 'feat',
        id: dataset.entityId || undefined,
        name: dataset.entityName || undefined,
        slotKey: dataset.slotKey || undefined,
        discipline: dataset.discipline || undefined,
        levelIndex: dataset.levelIndex !== undefined && dataset.levelIndex !== '' ? Number(dataset.levelIndex) : undefined,
        index: dataset.index !== undefined && dataset.index !== ''
          ? Number(dataset.index)
          : (dataset.entityIndex !== undefined && dataset.entityIndex !== '' ? Number(dataset.entityIndex) : undefined)
      };
      openEntityInspector(spec);
    });

    Actions.register('entity:close-inspector', () => {
      closeEntityInspector();
    });

    Actions.register('crafter:close-workspace', () => {
      closeRuleCrafter();
    });

    Actions.register('calm-modal:close', (el, dataset) => {
      if (dataset && dataset.modalId) calmModalClose(dataset.modalId);
      else calmModalCloseTop();
    });

    Actions.register('entity:edit-crafter', () => {
      const resolved = _activeInspectorResolved;
      const spec = _activeInspectorSpec || {};
      if (!resolved || !resolved.entry) return;
      const bridge = root.CharStore && root.CharStore.StudioBridge;
      const draft = (bridge && typeof bridge.toV3CrafterDraft === 'function')
        ? bridge.toV3CrafterDraft(resolved.entry, resolved.kind || spec.kind)
        : resolved.entry;
      openRuleCrafter({
        rawEntry: (resolved.entry && resolved.entry.schemaVersion !== 3) ? resolved.entry : null,
        entry: draft,
        kind: resolved.kind || spec.kind,
        originalId: resolved.resolvedId || (resolved.entry && resolved.entry.id) || null,
        allowCharacterScope: true,
        context: {
          allowCharacterScope: true,
          kind: resolved.kind || spec.kind,
          originalName: resolved.entry.name || spec.name || '',
          slotKey: spec.slotKey,
          levelIndex: spec.levelIndex,
          index: spec.index
        }
      });
    });

    Actions.register('entity:reset-srd', async () => {
      const resolved = _activeInspectorResolved;
      if (!resolved || !resolved.resolvedId) return;
      const name = (resolved.entry && resolved.entry.name) || 'this entry';
      const dndUi = root.DnDUI;
      const isHomebrew = resolved.customKind === 'homebrew';
      let ok = true;
      if (dndUi && typeof dndUi.confirm === 'function') {
        ok = await dndUi.confirm(isHomebrew
          ? `Delete homebrew entry "${name}"? This removes it from this character and cannot be undone.`
          : `Restore "${name}" to Official SRD Rules? Any character-local Rule Crafter edits for this entry will be removed.`, isHomebrew ? {
          title: 'Delete Homebrew',
          confirmLabel: 'Delete Homebrew',
          cancelLabel: 'Cancel'
        } : {
          title: 'Reset to Official SRD',
          confirmLabel: 'Restore Official SRD',
          cancelLabel: 'Cancel'
        });
      }
      if (!ok) return;
      const bridge = root.CharStore && root.CharStore.StudioBridge;
      if (bridge && typeof bridge.resetCustomEntry === 'function') {
        bridge.resetCustomEntry(resolved.resolvedId, { homebrew: isHomebrew });
      }
      if (_activeInspectorSpec) {
        openEntityInspector(_activeInspectorSpec);
      } else {
        closeEntityInspector();
      }
    });

    Actions.register('entity:replace', () => {
      const spec = _activeInspectorSpec || {};
      const kind = String(spec.kind || (_activeInspectorResolved && _activeInspectorResolved.kind) || '').toLowerCase();
      closeEntityInspector();
      if (spec.slotKey && typeof root.openEquipmentSlotModal === 'function') {
        root.openEquipmentSlotModal(spec.slotKey);
        return;
      }
      if (kind === 'weapon' && typeof root.openWeaponSetModal === 'function') {
        root.openWeaponSetModal(spec.index || 1);
        return;
      }
      if (typeof root.openCompendiumDrawer === 'function') {
        const typeMap = { feat: 'Feat', spell: 'Spell', weapon: 'Weapon', item: 'Magic Item', armor: 'Armor', shield: 'Armor', race: 'Race', template: 'Template', class: 'Class' };
        root.openCompendiumDrawer(typeMap[kind] || 'All');
      }
    });

    Actions.register('entity:remove', async () => {
      const resolved = _activeInspectorResolved;
      const spec = _activeInspectorSpec || {};
      const name = (resolved && resolved.entry && resolved.entry.name) || spec.name || 'this entry';
      const doc = (root.CharStore && typeof root.CharStore.getDoc === 'function' && root.CharStore.getDoc()) || root.character;
      const isPlayMode = Boolean(doc && doc.uiMode === 'play');
      const promptMsg = isPlayMode
        ? `Play Mode Active: Removing "${name}" during play may change live combat stats, HP, or prerequisites. Remove anyway?`
        : `Remove "${name}" from this character?`;
      const dndUi = root.DnDUI;
      let ok = true;
      if (dndUi && typeof dndUi.confirm === 'function') {
        ok = await dndUi.confirm(promptMsg, {
          title: isPlayMode ? 'Play Mode Removal Warning' : 'Remove Entry',
          confirmLabel: 'Remove',
          cancelLabel: 'Cancel',
          tone: 'danger'
        });
      }
      if (!ok) return;
      _removeEntityFromCharacter(spec, resolved);
      closeEntityInspector();
    });

    Actions.register('crafter:open', (el, dataset) => {
      const bridge = root.CharStore && root.CharStore.StudioBridge;
      let entry = null;
      let rawEntry = null;
      if ((dataset.entityId || dataset.entityName) && bridge && typeof bridge.resolveEntity === 'function') {
        const res = bridge.resolveEntity({ kind: dataset.entityKind || dataset.kind, id: dataset.entityId, name: dataset.entityName });
        if (res && res.entry) {
          if (res.entry.schemaVersion !== 3) rawEntry = res.entry;
          entry = bridge.toV3CrafterDraft(res.entry, dataset.entityKind || dataset.kind);
        }
      }
      openRuleCrafter({
        rawEntry,
        entry,
        kind: dataset.entityKind || dataset.kind || 'feat',
        originalId: dataset.entityId || (entry && entry.id) || null,
        allowCharacterScope: dataset.allowCharacterScope !== 'false',
        context: {
          allowCharacterScope: dataset.allowCharacterScope !== 'false',
          kind: dataset.entityKind || dataset.kind || 'feat'
        }
      });
    });

    Actions.register('crafter:edit-viewed-feat', () => {
      const viewed = root.currentViewedFeatItem;
      const name = (viewed && viewed.name) || root.currentViewedFeatName || '';
      if (!name) return;
      const bridge = root.CharStore && root.CharStore.StudioBridge;
      const res = bridge && typeof bridge.resolveEntity === 'function'
        ? bridge.resolveEntity({ kind: 'feat', name })
        : { entry: { name, benefit: (viewed && viewed.desc) || '' }, resolvedId: null };
      if (typeof root.closeFeatDetailModal === 'function') root.closeFeatDetailModal();
      const draft = bridge && typeof bridge.toV3CrafterDraft === 'function'
        ? bridge.toV3CrafterDraft(res.entry, 'feat')
        : res.entry;
      openRuleCrafter({
        rawEntry: (res.entry && res.entry.schemaVersion !== 3) ? res.entry : null,
        entry: draft,
        kind: 'feat',
        originalId: res.resolvedId || (draft && draft.id) || null,
        allowCharacterScope: true,
        context: { allowCharacterScope: true, kind: 'feat', originalName: name }
      });
    });

    Actions.register('crafter:reset-viewed-feat', async () => {
      const viewed = root.currentViewedFeatItem;
      const name = (viewed && viewed.name) || root.currentViewedFeatName || '';
      if (!name) return;
      const bridge = root.CharStore && root.CharStore.StudioBridge;
      if (bridge && typeof bridge.resolveEntity === 'function' && typeof bridge.resetCustomEntry === 'function') {
        const res = bridge.resolveEntity({ kind: 'feat', id: viewed && viewed.id ? viewed.id : undefined, name });
        if (res && res.resolvedId) {
          const isHomebrew = res.customKind === 'homebrew';
          if (isHomebrew && root.DnDUI && typeof root.DnDUI.confirm === 'function') {
            const ok = await root.DnDUI.confirm(`Delete homebrew entry "${name}"? This removes it from this character and cannot be undone.`, {
              title: 'Delete Homebrew',
              confirmLabel: 'Delete Homebrew',
              cancelLabel: 'Cancel'
            });
            if (!ok) return;
          }
          bridge.resetCustomEntry(res.resolvedId, { homebrew: isHomebrew });
        }
      }
      if (typeof root.closeFeatDetailModal === 'function') root.closeFeatDetailModal();
    });
  }

  // ==========================================================================
  // SHARED 4-LENS CALM PRIMITIVES (`UI.Calm`) — Phase 3 Unified Core
  // ==========================================================================
  const _calmHydrateCache = new Map();

  function _calmNormalizeKey(s) {
    return String(s || '').toLowerCase().trim();
  }

  function _calmPickEntryMatch(list, idRef, nameRef) {
    if (!Array.isArray(list) || list.length === 0) return null;
    if (idRef) {
      const byId = list.find(x => x && (x.id === idRef || x.baseEntryId === idRef));
      if (byId) return byId;
    }
    if (nameRef) {
      const byName = list.find(x => x && _calmNormalizeKey(x.name) === nameRef);
      if (byName) return byName;
    }
    return null;
  }

  function calmHydrateEntry(entry, doc, kindHint = 'Spell') {
    if (!entry || typeof entry !== 'object') return entry || {};
    const d = doc || (root.CharStore && typeof root.CharStore.getDoc === 'function' ? root.CharStore.getDoc() : null) || root.character || null;
    const idRef = String(entry.baseEntryId || entry.id || '').trim();
    const nameKey = _calmNormalizeKey(entry.name);
    if (!idRef && !nameKey) return entry;

    const customCnt = d && d.customEntries && typeof d.customEntries === 'object' ? Object.keys(d.customEntries).length : 0;
    const dbCnt = d && Array.isArray(d.customDb) ? d.customDb.length : 0;
    const storeRev = (root.CharStore && typeof root.CharStore.getDocVersion === 'function')
      ? root.CharStore.getDocVersion()
      : (root.CharStore && typeof root.CharStore.getState === 'function' ? (root.CharStore.getState()?.rev || 0) : 0);
    const modStamp = storeRev === 0 ? (d?.lastModified || '') : '';
    const cacheKey = `${d?.id || 'doc'}|${storeRev}|${modStamp}|${customCnt}|${dbCnt}|${kindHint}|${idRef}|${nameKey}`;

    let base = _calmHydrateCache.get(cacheKey);
    if (base === undefined) {
      base = null;
      // 1. Copy-on-Write customEntries (object map)
      if (d && d.customEntries && typeof d.customEntries === 'object' && !Array.isArray(d.customEntries)) {
        base = (idRef && d.customEntries[idRef]) || null;
        if (!base) {
          base = _calmPickEntryMatch(Object.values(d.customEntries), idRef, nameKey);
        }
      }
      // 2. Character customDb / Campaign-synced snapshots
      if (!base && d && Array.isArray(d.customDb)) {
        base = _calmPickEntryMatch(d.customDb, idRef, nameKey);
      }
      // 3. Loaded Compendium / Engine master lookup
      if (!base && root.RuleEngine && typeof root.RuleEngine.getMasterDbEntry === 'function') {
        base = root.RuleEngine.getMasterDbEntry(idRef || entry.name, kindHint) ||
          root.RuleEngine.getMasterDbEntry(entry.name, kindHint);
      }
      if (!base && root.SrdCompendium) {
        if (idRef && typeof root.SrdCompendium.getById === 'function') {
          base = root.SrdCompendium.getById(idRef);
        }
        if (!base && nameKey && typeof root.SrdCompendium.findByName === 'function') {
          base = root.SrdCompendium.findByName(entry.name, kindHint);
        }
      }
      if (_calmHydrateCache.size > 400) _calmHydrateCache.clear();
      _calmHydrateCache.set(cacheKey, base || null);
    }

    if (!base || typeof base !== 'object') return entry;

    // Preserve instance-specific overrides while hydrating missing static SRD/V3 metadata (never mutate saved doc)
    const merged = Object.assign({}, base, entry);
    if ((!Array.isArray(entry.effects) || entry.effects.length === 0) && Array.isArray(base.effects) && base.effects.length > 0) {
      merged.effects = base.effects;
    }
    if (!entry.spell && base.spell) merged.spell = base.spell;
    if (!entry.learnedAt && base.learnedAt) merged.learnedAt = base.learnedAt;
    if (!entry.delivery && base.delivery) merged.delivery = base.delivery;
    if (!entry.lifecycle && base.lifecycle) merged.lifecycle = base.lifecycle;
    if ((!Array.isArray(entry.components) || entry.components.length === 0) && base.components) merged.components = base.components;
    ['school', 'subschool', 'descriptors', 'castingTime', 'action', 'range', 'area', 'target', 'effect', 'duration', 'durationText', 'save', 'savingThrow', 'shortDescription', 'benefit', 'description', 'text'].forEach(k => {
      if ((entry[k] === undefined || entry[k] === null || entry[k] === '') && base[k] !== undefined && base[k] !== null && base[k] !== '') {
        merged[k] = base[k];
      }
    });
    if (entry.sr === undefined && entry.spellResistance === undefined) {
      if (base.sr !== undefined) merged.sr = base.sr;
      if (base.spellResistance !== undefined) merged.spellResistance = base.spellResistance;
    }
    return merged;
  }

  function _calmEvalRollDice(expr, cl) {
    if (expr === undefined || expr === null) return '';
    const s = String(expr).trim();
    if (!s) return '';
    if ((s.includes('@') || /\b(?:min|max|floor|ceil)\s*\(/i.test(s)) && root.RuleEngine && typeof root.RuleEngine.evaluateFormula === 'function') {
      const ev = root.RuleEngine.evaluateFormula(s, { cl, level: cl, critMult: 1 });
      if (ev !== undefined && ev !== null && String(ev).trim() && String(ev).trim() !== '0') {
        return String(ev).trim().replace(/\s+/g, '');
      }
    }
    return s;
  }

  function _calmHumanStatTarget(t) {
    const rawT = String(t || '').trim();
    if (!rawT) return 'Stat';
    const map = {
      'str': 'STR', 'dex': 'DEX', 'con': 'CON', 'int': 'INT', 'wis': 'WIS', 'cha': 'CHA',
      'ability.str': 'STR', 'ability.dex': 'DEX', 'ability.con': 'CON',
      'ability.int': 'INT', 'ability.wis': 'WIS', 'ability.cha': 'CHA',
      'atk.all': 'Attack', 'atk.melee': 'Melee Atk', 'atk.ranged': 'Ranged Atk', 'atk.touch': 'Touch Atk',
      'attack.all': 'Attack', 'attack.weapon': 'Attack', 'attack.melee': 'Melee Atk', 'attack.ranged': 'Ranged Atk', 'attack.touch': 'Touch Atk',
      'dmg.all': 'Damage', 'dmg.melee': 'Melee Dmg', 'dmg.ranged': 'Ranged Dmg',
      'damage.all': 'Damage', 'damage.weapon': 'Damage', 'damage.melee': 'Melee Dmg', 'damage.ranged': 'Ranged Dmg',
      'ac.all': 'AC', 'ac.total': 'AC', 'ac.natural': 'Nat AC', 'ac.deflection': 'Defl AC', 'ac.armor': 'Armor AC',
      'ac.shield': 'Shield AC', 'ac.dodge': 'Dodge AC', 'ac.insight': 'Insight AC', 'ac.sacred': 'Sacred AC',
      'save.all': 'Saves', 'save.fort': 'Fort', 'save.ref': 'Ref', 'save.will': 'Will',
      'saves.all': 'Saves', 'saves.fort': 'Fort', 'saves.ref': 'Ref', 'saves.will': 'Will',
      'speed.land': 'Speed', 'speed.fly': 'Fly Speed', 'init': 'Init', 'initiative': 'Init',
      'grapple': 'Grapple', 'casterlevel': 'CL', 'skills.all': 'Skills',
      'cmd.all': 'CMD', 'cmb.all': 'CMB',
      'cmd.bullrushtripdisarmoverrun': 'CMD (Bull Rush/Trip/Disarm/Overrun)'
    };
    const low = rawT.toLowerCase();
    if (map[low]) return map[low];
    const _humanWords = (s) => String(s || '')
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .replace(/[._-]+/g, ' ')
      .trim()
      .replace(/\b\w/g, ch => ch.toUpperCase());
    if (low.startsWith('skill.')) return _humanWords(rawT.slice(6));
    if (low.startsWith('resist.')) return `Resist ${_humanWords(rawT.slice(7))}`;
    if (low.startsWith('cmd.')) return `CMD (${_humanWords(rawT.slice(4))})`;
    if (low.startsWith('cmb.')) return `CMB (${_humanWords(rawT.slice(4))})`;
    return _humanWords(rawT);
  }

  function _calmShortBonusType(bt) {
    const s = String(bt || '').trim();
    if (!s || /^untyped$/i.test(s)) return '';
    const m = {
      enhancement: 'Enh', deflection: 'Defl', natural: 'Nat', resistance: 'Res',
      competence: 'Comp', circumstance: 'Circ', insight: 'Ins', morale: 'Morale',
      luck: 'Luck', sacred: 'Sacred', profane: 'Profane', dodge: 'Dodge',
      alchemical: 'Alch', armor: 'Armor', shield: 'Shield', size: 'Size', haste: 'Haste'
    };
    return m[s.toLowerCase()] || s;
  }

  function _calmSwitchLabel(flag) {
    const map = {
      freedomOfMovement: 'Freedom of Movement',
      extraAttackFullAttack: '+1 Extra Attack',
      seeInvisibility: 'See Invisibility',
      trueSeeing: 'True Seeing',
      uncannyDodge: 'Uncanny Dodge',
      keen: 'Keen (2× Crit)',
      noAutoFailFortSaveOnNat1: 'No Nat-1 Fort Fail',
      shieldToTouchAc: 'Shield → Touch AC',
      naturalSpell: 'Natural Spell',
      ignoreArmorSpeedPenalty: 'Ignore Armor Speed',
      oneHandedOffHandAsLight: 'Off-Hand as Light',
      powerAttackPenaltyToAc: 'Heedless Charge',
      babEqualsLevel: 'BAB = Level'
    };
    return map[flag] || '';
  }

  function calmSummarizeBlocks(entry, ctx = {}) {
    const h = calmHydrateEntry(entry, ctx.doc, ctx.kind || 'Spell');
    const cl = Math.max(1, Number(ctx.cl) || 1);
    const effects = Array.isArray(h.effects) ? h.effects : [];

    const bucketRoll = [];
    const bucketDelivery = [];
    const statGroups = new Map();
    const bucketDefense = [];
    const bucketCond = [];
    const bucketMeta = [];
    const seen = new Set();

    const pushUnique = (arr, val) => {
      const txt = String(val || '').replace(/\s+/g, ' ').trim();
      if (!txt) return;
      const key = txt.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      arr.push(txt);
    };

    // Inspect CL dynamic scaling once for projectile counts (e.g. Scorching Ray / Magic Missile)
    const scaling = (root.RuleEngine && typeof root.RuleEngine.resolveSpellDynamicScaling === 'function')
      ? root.RuleEngine.resolveSpellDynamicScaling(h, cl)
      : null;

    effects.forEach(ef => {
      if (!ef || typeof ef !== 'object') return;
      const t = String(ef.type || '').toLowerCase();
      // Never emit internal mechanical plumbing blocks on the player sub-line
      if (t === 'when' || t === 'resource' || t === 'carrier' || t === 'table') return;

      if (t === 'roll') {
        const kind = String(ef.kind || 'Damage');
        const dmgType = ef.dmgType ? ` ${ef.dmgType}` : '';
        const evalScaledAmount = () => {
          if (ef.formula) return _calmEvalRollDice(ef.formula, cl);
          const raw = (Number(ef.amount) || 1) * cl;
          const cap = (ef.max !== undefined && ef.max !== null && Number.isFinite(Number(ef.max)) && Number(ef.max) > 0)
            ? Number(ef.max)
            : null;
          return cap !== null ? Math.min(cap, raw) : raw;
        };
        if (/temp\s*hp/i.test(kind)) {
          let amt = '';
          if (ef.dice) {
            amt = _calmEvalRollDice(ef.dice, cl);
          } else if (ef.scaling === 'perCL') {
            const per = evalScaledAmount();
            const dieStr = ef.die && ef.die !== 'flat' ? `${ef.count || 1}${ef.die}+` : '';
            amt = `${dieStr}${per}`;
          } else {
            amt = _calmEvalRollDice(ef.die === 'flat' ? (ef.count ?? 0) : `${ef.count || 1}${ef.die || 'd6'}`, cl);
          }
          pushUnique(bucketRoll, `Temp HP ${amt}`);
          return;
        }
        if (/heal/i.test(kind)) {
          let dice = '';
          if (ef.dice) {
            dice = _calmEvalRollDice(ef.dice, cl);
          } else if (ef.scaling === 'perCL') {
            const scaled = evalScaledAmount();
            if (ef.die === 'flat') dice = String(scaled);
            else if (Number(ef.count) > 0) dice = `${ef.count}${ef.die || 'd8'}+${scaled}`;
            else dice = `${scaled}${ef.die || 'd8'}`;
          } else {
            dice = _calmEvalRollDice(ef.die === 'flat' ? (ef.count ?? 0) : `${ef.count || 1}${ef.die || 'd8'}`, cl);
          }
          pushUnique(bucketRoll, `Heal ${dice}`);
          return;
        }
        let dice = '';
        if (ef.dice) {
          dice = _calmEvalRollDice(ef.dice, cl);
        } else if (scaling && scaling.diceFormula) {
          dice = scaling.diceFormula;
        } else {
          const engFormula = (ef.scaling === 'perCL' && typeof root.resolveSpellEffectiveFormula === 'function')
            ? root.resolveSpellEffectiveFormula(h, cl)
            : '';
          if (engFormula) {
            dice = String(engFormula);
          } else if (ef.die === 'flat') {
            dice = String(ef.count ?? ef.value ?? 0);
          } else if (ef.scaling === 'perCL') {
            const scaled = evalScaledAmount();
            dice = (Number(ef.count) > 0 && ef.bonusPerCl)
              ? `${ef.count}${ef.die || 'd6'}+${scaled}`
              : `${scaled}${ef.die || 'd6'}`;
          } else {
            dice = `${Number(ef.count) || 1}${ef.die || 'd6'}`;
          }
        }
        const projPrefix = (scaling && scaling.projectiles > 1) ? `${scaling.projectiles}× ` : '';
        pushUnique(bucketRoll, `${projPrefix}${dice}${dmgType}`);
        return;
      }

      if (t === 'attack') {
        if (ef.attackMode === 'extra' || ef.extraKind === 'extraFull') {
          pushUnique(bucketCond, `+${Number(ef.count) || 1} Extra Attack`);
          return;
        }
        const deliv = String(ef.attackKind || ef.attack || ef.delivery || ef.mode || '').trim();
        if (/ranged.?touch/i.test(deliv)) pushUnique(bucketDelivery, 'Ranged Touch');
        else if (/melee.?touch/i.test(deliv)) pushUnique(bucketDelivery, 'Melee Touch');
        else if (ef.rider || ef.natural || ef.weaponMod) pushUnique(bucketDelivery, String(ef.rider || ef.natural || ef.weaponMod));
        return;
      }

      if (t === 'stat') {
        if (ef.mode === 'replaceStat' || ef.swapTarget) {
          const fromS = String(ef.fromStat || '').toUpperCase();
          const toS = String(ef.toStat || '').toUpperCase();
          const tgt = _calmHumanStatTarget(ef.swapTarget || (Array.isArray(ef.targets) ? ef.targets[0] : 'Stat'));
          if (fromS && toS) pushUnique(bucketCond, `${toS} → ${tgt}`);
          return;
        }
        const targets = Array.isArray(ef.targets) ? ef.targets : (ef.target ? [ef.target] : []);
        if (targets.length === 0) return;
        let valNum = null;
        let valStr = '';
        if (ef.mode === 'formula' || (typeof ef.formula === 'string' && ef.formula.trim())) {
          const ev = _calmEvalRollDice(ef.formula, cl);
          const n = Number(ev);
          if (Number.isFinite(n)) {
            valNum = n;
            valStr = `${n >= 0 ? '+' : ''}${n}`;
          } else {
            valStr = String(ev);
          }
        } else {
          valNum = Number(ef.value ?? ef.val ?? 0);
          valStr = Number.isFinite(valNum) ? `${valNum >= 0 ? '+' : ''}${valNum}` : String(ef.value || 0);
        }
        const btype = _calmShortBonusType(ef.btype || ef.bonusType);
        targets.forEach(rawT => {
          if (String(rawT).toLowerCase() === 'speed.land') {
            pushUnique(bucketCond, `${valStr} ft Speed`);
            return;
          }
          const grpKey = `${valStr}|${btype}`;
          if (!statGroups.has(grpKey)) statGroups.set(grpKey, []);
          const lbl = _calmHumanStatTarget(rawT);
          const list = statGroups.get(grpKey);
          if (!list.includes(lbl)) list.push(lbl);
        });
        return;
      }

      if (t === 'defense') {
        const dKind = String(ef.defType || ef.mode || ef.defKind || ef.kind || '').toLowerCase();
        const val = ef.formula ? _calmEvalRollDice(ef.formula, cl) : (ef.val ?? ef.value ?? '');
        if (/immune|immunity/.test(dKind)) {
          pushUnique(bucketDefense, `Immune: ${ef.immuneTo || ef.what || ef.element || ef.target || 'Effect'}`);
        } else if (/resist/.test(dKind)) {
          const elem = ef.element || ef.what || h.chosenEnergy || ef.target || 'Energy';
          pushUnique(bucketDefense, `Resist ${elem}${val ? ` ${val}` : ''}`);
        } else if (dKind === 'dr') {
          pushUnique(bucketDefense, `DR ${val || 5}/${ef.bypass || ef.drType || '—'}`);
        } else if (dKind === 'sr' || dKind === 'spell resistance') {
          pushUnique(bucketDefense, `SR ${val}`);
        } else if (/fast/.test(dKind)) {
          pushUnique(bucketDefense, `Fast Heal ${val}`);
        } else if (/conceal/.test(dKind)) {
          pushUnique(bucketDefense, `Concealment ${val || 20}%`);
        } else if (/fortif/.test(dKind)) {
          pushUnique(bucketDefense, `Fortification ${val || 25}%`);
        } else if (ef.what) {
          pushUnique(bucketDefense, String(ef.what));
        }
        return;
      }

      if (t === 'effect') {
        const flag = String(ef.flag || '').trim();
        if (flag === 'unlockSpellMatrix' || flag === 'unlockContingency') return;
        const ek = String(ef.effectKind || '').toLowerCase();
        if (ek === 'ruleswitch' || flag) {
          const lbl = _calmSwitchLabel(flag);
          if (lbl) pushUnique(bucketCond, lbl);
          return;
        }
        if (ek === 'sense') {
          const sn = ef.sense || ef.target || 'Sense';
          const rng = ef.range || ef.value || ef.val || '';
          pushUnique(bucketCond, `${sn}${rng ? ` ${rng} ft.` : ''}`);
          return;
        }
        if (ek === 'movement') {
          const mv = ef.movement || ef.mode || ef.target || 'Move';
          const spd = ef.speed || ef.value || ef.val || '';
          pushUnique(bucketCond, `${mv}${spd ? ` ${spd} ft.` : ''}`);
          return;
        }
        if (ek === 'condition' && (ef.condition || ef.label)) {
          pushUnique(bucketCond, String(ef.condition || ef.label));
          return;
        }
        if (ef.label && String(ef.label).length <= 32) {
          pushUnique(bucketCond, String(ef.label));
        }
      }
    });

    // Delivery fallback from canonical spell delivery/params (without emitting Range/Save/Duration)
    const atkKind = h.delivery?.attack || ctx.params?.attackType || '';
    if (atkKind && !/none/i.test(String(atkKind))) {
      if (/ranged.?touch/i.test(String(atkKind))) pushUnique(bucketDelivery, 'Ranged Touch');
      else if (/melee.?touch/i.test(String(atkKind))) pushUnique(bucketDelivery, 'Melee Touch');
    }

    const bucketStat = [];
    statGroups.forEach((tgts, key) => {
      const [valStr, btype] = key.split('|');
      const head = btype ? `${valStr} ${btype}` : valStr;
      pushUnique(bucketStat, `${head}: ${tgts.join(', ')}`);
    });

    const mechChips = [...bucketRoll, ...bucketDelivery, ...bucketStat, ...bucketDefense, ...bucketCond];

    // Append concise tactical delivery metadata (Area, Save, Range) only when the spell has mechanical chips,
    // so pure narrative spells (e.g. Teleport) preserve their description summary.
    if (mechChips.length > 0) {
      const rawArea = String(h.area || h.delivery?.area || '').trim();
      if (rawArea && !/^(none|—|-)$/i.test(rawArea)) {
        const compactArea = rawArea
          .replace(/-radius\s+/gi, ' ')
          .replace(/\s+radius\s+/gi, ' ')
          .replace(/cone-shaped\s+burst/gi, 'cone')
          .replace(/\s+/g, ' ')
          .trim();
        if (compactArea) pushUnique(bucketMeta, compactArea.length > 24 ? `${compactArea.slice(0, 21)}…` : compactArea);
      }
      const rawSave = String(h.save || h.delivery?.save || '').trim();
      if (rawSave && !/^(none|no|—|-)$/i.test(rawSave)) {
        const compactSave = rawSave
          .replace(/\bReflex\b/gi, 'Ref')
          .replace(/\bFortitude\b/gi, 'Fort')
          .replace(/\bnegates\b/gi, 'neg')
          .replace(/\bdisbelieves\b/gi, 'disbelief')
          .replace(/\s*;.*$/, '')
          .replace(/\s+/g, ' ')
          .trim();
        if (compactSave && !/^none$/i.test(compactSave)) {
          pushUnique(bucketMeta, compactSave.length > 20 ? `${compactSave.slice(0, 17)}…` : compactSave);
        }
      }
      const rawRange = String(h.range || h.delivery?.range || '').trim();
      if (rawRange && !/^(none|—|-)$/i.test(rawRange)) {
        let compactRange = '';
        if (/^long\b/i.test(rawRange)) compactRange = 'Long';
        else if (/^medium\b/i.test(rawRange)) compactRange = 'Medium';
        else if (/^close\b/i.test(rawRange)) compactRange = 'Close';
        else if (/^touch\b/i.test(rawRange)) compactRange = 'Touch';
        else if (/^personal\b/i.test(rawRange)) compactRange = 'Personal';
        else if (/^\d+\s*ft\.?$/i.test(rawRange)) compactRange = rawRange;
        if (compactRange) pushUnique(bucketMeta, compactRange);
      }
    }

    const fullChips = mechChips.length > 0 ? [...mechChips, ...bucketMeta] : [];

    let text = '';
    if (fullChips.length > 0) {
      const picked = [];
      let len = 0;
      for (let i = 0; i < fullChips.length && picked.length < 4; i++) {
        const seg = fullChips[i];
        const nextLen = picked.length === 0 ? seg.length : (len + 3 + seg.length);
        if (picked.length > 0 && nextLen > 74) break;
        picked.push(seg);
        len = nextLen;
      }
      const rem = fullChips.length - picked.length;
      text = picked.join(' · ') + (rem > 0 ? ` · +${rem} more` : '');
    } else {
      const rawDesc = String(h.shortDescription || h.benefit || h.summary || ctx.params?.school || h.school || h.spell?.school || '').trim().replace(/\s+/g, ' ');
      text = rawDesc.length > 76 ? `${rawDesc.slice(0, 73)}…` : rawDesc;
    }

    return { text, fullChips };
  }

  function calmFormatActionLabel(raw) {
    const s = String(raw || '').trim();
    if (!s) return 'Standard';
    if (/swift/i.test(s)) return 'Swift';
    if (/immediate/i.test(s)) return 'Immediate';
    if (/free/i.test(s)) return 'Free';
    if (/full[- ]?round/i.test(s)) return 'Full-Round';
    if (/move/i.test(s)) return 'Move';
    if (/standard/i.test(s)) return 'Standard';
    if (/^1?\s*round$/i.test(s)) return '1 Round';
    if (/^1?\s*min/i.test(s)) return '1 Min';
    const trimmed = s.replace(/\s*action$/i, '').trim();
    return trimmed.length > 14 ? `${trimmed.slice(0, 13)}…` : (trimmed || 'Standard');
  }

  function _calmFormatCastingTime(raw) {
    const s = String(raw || '').trim();
    if (!s) return '1 standard action';
    if (/^1?\s*standard(\s+action)?$/i.test(s)) return '1 standard action';
    if (/^1?\s*swift(\s+action)?$/i.test(s)) return '1 swift action';
    if (/^1?\s*immediate(\s+action)?$/i.test(s)) return '1 immediate action';
    if (/^1?\s*full[- ]*round(\s+action)?$/i.test(s)) return '1 full-round action';
    if (/^1?\s*free(\s+action)?$/i.test(s)) return '1 free action';
    if (/^1?\s*round$/i.test(s)) return '1 round';
    if (/^1?\s*minute$/i.test(s)) return '1 minute';
    return s;
  }

  function _calmFormatSpellRange(rawRange, cl, isEnlarged) {
    const s = String(rawRange || '').trim();
    if (!s) return '';
    const mult = isEnlarged ? 2 : 1;
    const low = s.toLowerCase();
    if (low === 'personal') return 'Personal';
    if (low === 'touch') return 'Touch';
    if (low === 'close' || /^close\b/.test(low)) {
      const ft = (25 + Math.floor(cl / 2) * 5) * mult;
      return `Close (${ft.toLocaleString('en-US')} ft.)`;
    }
    if (low === 'medium' || /^medium\b/.test(low)) {
      const ft = (100 + cl * 10) * mult;
      return `Medium (${ft.toLocaleString('en-US')} ft.)`;
    }
    if (low === 'long' || /^long\b/.test(low)) {
      const ft = (400 + cl * 40) * mult;
      return `Long (${ft.toLocaleString('en-US')} ft.)`;
    }
    return s;
  }

  function _calmFormatSpellLevels(h, sp, preferredClass) {
    const abbr = {
      Wizard: 'Sor/Wiz', Sorcerer: 'Sor/Wiz', Cleric: 'Clr', Druid: 'Drd',
      Bard: 'Brd', Paladin: 'Pal', Ranger: 'Rgr', Assassin: 'Asn', Blackguard: 'Blk'
    };
    const clsMap = (h.learnedAt && h.learnedAt.class && typeof h.learnedAt.class === 'object') ? h.learnedAt.class : null;
    const domMap = (h.learnedAt && h.learnedAt.domain && typeof h.learnedAt.domain === 'object') ? h.learnedAt.domain : null;
    const arrLevels = Array.isArray(h.spell?.classLevels) ? h.spell.classLevels : [];

    const parts = [];
    const seen = new Set();
    const pushLvl = (clsName, lvlVal) => {
      const lbl = abbr[clsName] || clsName;
      const key = `${lbl} ${lvlVal}`;
      if (seen.has(key)) return;
      seen.add(key);
      parts.push({ key, isPref: Boolean(preferredClass && _calmNormalizeKey(clsName) === _calmNormalizeKey(preferredClass)) });
    };

    if (clsMap && Object.keys(clsMap).length > 0) {
      Object.entries(clsMap).forEach(([c, l]) => pushLvl(c, l));
    } else if (arrLevels.length > 0) {
      arrLevels.forEach(it => { if (it && it.class) pushLvl(it.class, it.level ?? sp.level ?? 0); });
    }
    if (domMap) {
      Object.entries(domMap).forEach(([d, l]) => pushLvl(d, l));
    }
    parts.sort((a, b) => (a.isPref === b.isPref ? 0 : (a.isPref ? -1 : 1)));
    if (parts.length > 0) return parts.map(p => p.key).join(', ');
    if (sp && sp.level !== undefined) return String(sp.level);
    return '';
  }

  function calmBuildSpellInfoPopoverHtml(sp, ctx = {}) {
    const doc = ctx.doc || (root.CharStore && typeof root.CharStore.getDoc === 'function' ? root.CharStore.getDoc() : null) || root.character || null;
    const h = calmHydrateEntry(sp, doc, 'Spell');
    const cl = Math.max(1, Number(ctx.cl) || 1);
    const meta = (root.RuleEngine && typeof root.RuleEngine.getSpellMeta === 'function')
      ? root.RuleEngine.getSpellMeta(h, 'Universal')
      : { school: h.spell?.school || h.school || 'Universal', save: h.save || h.savingThrow || 'None', hasSave: true };

    const sub = h.subschool ? ` (${String(h.subschool).trim()})` : '';
    const rawDescs = Array.isArray(h.spell?.descriptors) && h.spell.descriptors.length > 0
      ? h.spell.descriptors
      : (Array.isArray(h.descriptors) ? h.descriptors : (h.descriptors ? String(h.descriptors).split(/\s*,\s*/).filter(Boolean) : []));
    const descBracket = rawDescs.length > 0 ? ` [${rawDescs.map(d => String(d).trim()).join(', ')}]` : '';
    const schoolSubtitle = `${meta.school}${sub}${descBracket}`;

    const levelStr = _calmFormatSpellLevels(h, sp, ctx.preferredClass);
    const mm = ctx.mm || null;
    const baseSlotLvl = Number(sp?.level) || 0;
    const hasDiffSlot = Boolean(mm && mm.effectiveSlotLevel !== undefined && Number(mm.effectiveSlotLevel) !== baseSlotLvl);
    const mmNames = (mm && Array.isArray(mm.badges) && mm.badges.length > 0)
      ? mm.badges.map(b => b.short || b.name || '').filter(Boolean).join(', ')
      : (Array.isArray(mm?.transforms) && mm.transforms.length > 0 ? mm.transforms.join(', ') : '');

    const rawComp = Array.isArray(h.components) ? h.components : (Array.isArray(h.spell?.components) ? h.spell.components : null);
    const compStr = rawComp ? rawComp.join(', ') : (h.components ? String(h.components) : '');
    const castTime = _calmFormatCastingTime(mm?.castAction || h.delivery?.castingTime || h.castingTime || h.action);
    const rangeStr = _calmFormatSpellRange(h.range || h.delivery?.range || ctx.params?.range || '', cl, Boolean(mm?.transforms?.includes('enlarge')));
    const areaVal = String(h.area || h.delivery?.area || '').trim();
    const rawTargetVal = String(h.target || h.delivery?.target || '').trim();
    const targetVal = (rawTargetVal && areaVal && _calmNormalizeKey(rawTargetVal) === _calmNormalizeKey(areaVal)) ? '' : rawTargetVal;
    const effectVal = String(h.effect || '').trim();
    const durRaw = String(h.lifecycle?.durationText || h.durationText || h.duration || '').trim();
    const isExtend = Boolean(mm?.transforms?.includes('extend'));
    const durVal = durRaw ? (isExtend && !/instant|permanent|concentration/i.test(durRaw) ? `${durRaw} (Extended ×2)` : durRaw) : '';

    const rawSave = String(meta.save || h.save || h.savingThrow || '').trim();
    const saveVal = rawSave
      ? `${rawSave}${meta.hasSave && ctx.dc ? ` (DC ${ctx.dc})` : ''}`
      : 'None';

    let srVal = '';
    const srRaw = h.sr !== undefined ? h.sr : (h.spellResistance !== undefined ? h.spellResistance : h.delivery?.spellResistance);
    if (srRaw === true) srVal = 'Yes';
    else if (srRaw === false) srVal = 'No';
    else if (srRaw !== undefined && srRaw !== null && String(srRaw).trim()) srVal = String(srRaw).trim();

    const rows = [
      levelStr ? { label: 'Level', value: levelStr } : null,
      hasDiffSlot ? { label: 'Prepared Slot', value: `Level ${mm.effectiveSlotLevel}${mmNames ? ` (${mmNames})` : ''}` } : null,
      compStr ? { label: 'Components', value: compStr } : null,
      castTime ? { label: 'Casting Time', value: castTime } : null,
      rangeStr ? { label: 'Range', value: rangeStr } : null,
      areaVal ? { label: 'Area', value: areaVal } : null,
      targetVal ? { label: 'Target', value: targetVal } : null,
      effectVal ? { label: 'Effect', value: effectVal } : null,
      durVal ? { label: 'Duration', value: durVal } : null,
      saveVal ? { label: 'Saving Throw', value: saveVal } : null,
      srVal ? { label: 'Spell Resistance', value: srVal } : null
    ].filter(Boolean);

    const sum = calmSummarizeBlocks(h, { doc, cl, params: ctx.params });
    const desc = String(h.text || h.description || h.benefit || h.shortDescription || h.summary || 'No description available.').trim();

    const blocksHtml = sum.fullChips.length > 0
      ? `<div class="calm-pop-blocks">${sum.fullChips.map(c => `<span class="calm-pop-block-chip">${escapeHtml(c)}</span>`).join('')}</div>`
      : '';

    const footerHtml = ctx.showCrafterLink
      ? `
        <div class="calm-pop-footer">
          <span class="calm-pop-scope-note">Editing for this character</span>
          <button type="button" class="calm-tool-btn" data-action="crafter:open" data-entity-kind="${escapeAttr(ctx.crafterKind || 'spell')}" data-entity-id="${escapeAttr(h.id || sp?.baseEntryId || '')}" data-entity-name="${escapeAttr(h.name || sp?.name || '')}" ${ctx.index !== undefined ? `data-entity-index="${escapeAttr(ctx.index)}"` : ''} ${ctx.discipline ? `data-discipline="${escapeAttr(ctx.discipline)}"` : ''}>🛠️ Open in Rule Crafter</button>
        </div>
      `
      : '';

    return `
      <div class="calm-pop-subtitle">${escapeHtml(schoolSubtitle)}</div>
      <div class="calm-pop-meta-grid">
        ${rows.map(r => `<span class="calm-pop-meta-lbl">${escapeHtml(r.label)}</span><span class="calm-pop-meta-val">${escapeHtml(r.value)}</span>`).join('')}
      </div>
      ${blocksHtml}
      <div class="calm-pop-desc">${escapeHtml(desc)}</div>
      ${footerHtml}
    `;
  }

  function calmBuildLevelHeadHtml(opts = {}) {
    const title = String(opts.title || 'Lv 0');
    const dcText = String(opts.dcText || '');
    const pills = Array.isArray(opts.slotPills) ? opts.slotPills : [];
    const rightHtml = String(opts.rightHtml || '');
    return `
      <div class="calm-play-lvl-head">
        <div class="calm-lvl-head-left">
          <span class="calm-lvl-title">${escapeHtml(title)}</span>
          ${dcText ? `<span class="calm-lvl-dc calm-num">${escapeHtml(dcText)}</span>` : ''}
        </div>
        <div class="calm-lvl-slots">${pills.join('')}${rightHtml}</div>
      </div>
    `;
  }

  function calmBuildSpellRowHtml(opts = {}) {
    const classes = ['calm-play-row', 'calm-row-clean'];
    if (opts.selected) classes.push('selected');
    if (opts.spent) classes.push('spent');
    const inlineActionHtml = String(opts.inlineActionHtml || '').trim();
    if (inlineActionHtml) classes.push('has-inline-act');

    const serializeData = (obj) => {
      if (!obj || typeof obj !== 'object') return '';
      return Object.entries(obj)
        .filter(([, v]) => v !== undefined && v !== null && v !== '')
        .map(([k, v]) => `data-${toKebabCase(k)}="${escapeAttr(v)}"`)
        .join(' ');
    };

    const rowDataStr = serializeData(opts.rowData);
    const castDataStr = serializeData(opts.castData);
    const moreDataStr = serializeData(opts.moreData);

    const tagsHtml = (Array.isArray(opts.tags) ? opts.tags : [])
      .filter(t => t && t.label)
      .map(t => `<span class="${escapeAttr(t.cls || 'calm-src-tag')}">${escapeHtml(t.label)}</span>`)
      .join('');

    const rowActionAttr = opts.rowAction ? `data-action="${escapeAttr(opts.rowAction)}"` : '';
    const ctaHtml = opts.ctaHtml
      ? String(opts.ctaHtml)
      : `<button type="button" class="calm-cast-btn ${escapeAttr(opts.castClass || 'calm-cast-support')} calm-rollable" data-action="${escapeAttr(opts.castAction || 'play:cast-spell')}" ${castDataStr} ${opts.disabled ? 'disabled' : ''}>${escapeHtml(opts.castLabel || 'Cast')}</button>`;
    const moreHtml = opts.moreAction
      ? `<button type="button" class="calm-row-more" data-action="${escapeAttr(opts.moreAction)}" ${moreDataStr} title="${escapeAttr(opts.moreTitle || 'More options')}" aria-label="${escapeAttr(opts.moreTitle || 'More options')}">⋯</button>`
      : `<span class="calm-row-more-spacer"></span>`;

    return `
      <div class="${escapeAttr(classes.join(' '))}" ${rowActionAttr} ${rowDataStr}>
        <div class="calm-play-row-main">
          <div class="calm-play-row-top">
            <span class="calm-row-name">${escapeHtml(opts.name || 'Spell')}</span>
            ${tagsHtml}
          </div>
          <div class="calm-row-sub">${escapeHtml(opts.summary || '')}</div>
        </div>
        <span class="calm-row-tag">${escapeHtml(opts.metaTag || '')}</span>
        ${inlineActionHtml}
        ${ctaHtml}
        ${moreHtml}
      </div>
    `;
  }

  function calmNormalizeLayout(raw, defaultOrder = [], opts = {}) {
    const orderSrc = Array.isArray(raw && raw.order) ? raw.order : [];
    const allowUnknown = Boolean(opts.allowUnknown);
    const seen = new Set();
    const order = [];
    orderSrc.forEach(id => {
      if ((allowUnknown || defaultOrder.includes(id)) && !seen.has(id)) {
        seen.add(id);
        order.push(id);
      }
    });
    defaultOrder.forEach(id => {
      if (!seen.has(id)) {
        seen.add(id);
        order.push(id);
      }
    });
    const rawSpans = (raw && raw.spans && typeof raw.spans === 'object') ? raw.spans : {};
    const spans = {};
    const rawHidden = Array.isArray(raw && raw.hidden) ? raw.hidden : [];
    const hidden = [];
    order.forEach(id => {
      spans[id] = rawSpans[id] === 'half' ? 'half' : 'full';
      if (rawHidden.includes(id)) hidden.push(id);
    });
    const preview = Array.isArray(raw && raw.preview) ? raw.preview.filter(Boolean) : [];
    return { order, spans, hidden, preview };
  }

  function calmLoadLayout(storageKey, doc, defaultOrder = [], opts = {}) {
    const charKey = String(doc?.id || doc?.name || 'default').trim() || 'default';
    try {
      if (typeof localStorage !== 'undefined') {
        const raw = localStorage.getItem(storageKey);
        if (raw) {
          const map = JSON.parse(raw);
          if (map && typeof map === 'object') {
            return calmNormalizeLayout(map[charKey], defaultOrder, opts);
          }
        }
      }
    } catch (err) {
      if (typeof root.reportError === 'function') root.reportError('UI.Calm:loadLayout', err);
    }
    return calmNormalizeLayout(null, defaultOrder, opts);
  }

  function calmSaveLayout(storageKey, doc, cfg, defaultOrder = [], opts = {}) {
    const charKey = String(doc?.id || doc?.name || 'default').trim() || 'default';
    try {
      if (typeof localStorage !== 'undefined') {
        const raw = localStorage.getItem(storageKey);
        const map = (raw ? JSON.parse(raw) : null) || {};
        const nextMap = (map && typeof map === 'object') ? map : {};
        nextMap[charKey] = calmNormalizeLayout(cfg, defaultOrder, opts);
        localStorage.setItem(storageKey, JSON.stringify(nextMap));
      }
    } catch (err) {
      if (typeof root.reportError === 'function') root.reportError('UI.Calm:saveLayout', err);
    }
  }

  function calmBuildLayoutPopoverHtml(opts = {}) {
    const order = Array.isArray(opts.visibleOrder) ? opts.visibleOrder : [];
    const spans = opts.spans || {};
    const hiddenSet = new Set(Array.isArray(opts.hidden) ? opts.hidden : []);
    const cardMeta = opts.cardMeta || {};
    const prefix = String(opts.prefix || 'play');
    const allowHide = Boolean(opts.allowHide);
    const halfDisabled = Boolean(opts.disableHalf);

    const rowsHtml = order.map((id, idx) => {
      const meta = cardMeta[id] || { icon: '▫️', label: id };
      const isHidden = hiddenSet.has(id);
      const span = spans[id] === 'half' ? 'half' : 'full';
      return `
        <div class="calm-layout-row${isHidden ? ' is-hidden' : ''}" draggable="true" data-layout-card-id="${escapeAttr(id)}">
          <span class="calm-layout-handle" aria-hidden="true" title="Drag to reorder">⋮⋮</span>
          <span class="calm-layout-label">${meta.icon || ''} ${escapeHtml(meta.short || meta.label)}</span>
          ${allowHide ? `<button type="button" class="calm-layout-vis-btn${isHidden ? '' : ' active'}" data-action="${escapeAttr(`${prefix}:layout-toggle`)}" data-card-id="${escapeAttr(id)}" title="${isHidden ? 'Show card' : 'Hide card'}" aria-label="${isHidden ? 'Show card' : 'Hide card'}" aria-pressed="${isHidden ? 'false' : 'true'}">${isHidden ? '✕' : '👁'}</button>` : ''}
          <div class="calm-layout-move-group">
            <button type="button" class="calm-layout-move-btn" data-action="${escapeAttr(`${prefix}:layout-move`)}" data-card-id="${escapeAttr(id)}" data-dir="-1" ${idx === 0 ? 'disabled' : ''} title="Move up">↑</button>
            <button type="button" class="calm-layout-move-btn" data-action="${escapeAttr(`${prefix}:layout-move`)}" data-card-id="${escapeAttr(id)}" data-dir="1" ${idx === order.length - 1 ? 'disabled' : ''} title="Move down">↓</button>
          </div>
          <div class="calm-layout-span-seg" role="group" aria-label="${escapeAttr(meta.label)} width">
            <button type="button" class="calm-layout-span-btn${span === 'full' ? ' active' : ''}" data-action="${escapeAttr(`${prefix}:layout-span`)}" data-card-id="${escapeAttr(id)}" data-span="full">Full</button>
            <button type="button" class="calm-layout-span-btn${span === 'half' ? ' active' : ''}" data-action="${escapeAttr(`${prefix}:layout-span`)}" data-card-id="${escapeAttr(id)}" data-span="half" ${halfDisabled ? 'disabled title="Container too narrow for Half"' : ''}>Half</button>
          </div>
        </div>
      `;
    }).join('');

    const extras = Array.isArray(opts.previewItems) ? opts.previewItems : [];
    const extrasHtml = extras.length > 0
      ? `
        <div class="calm-layout-section-head">Other Disciplines (Preview Only)</div>
        <div class="calm-layout-preview-grid">
          ${extras.map(p => `
            <button type="button" class="calm-tool-btn calm-tool-btn-sm${p.active ? ' active' : ''}" data-action="${escapeAttr(`${prefix}:layout-preview`)}" data-card-id="${escapeAttr(p.id)}" aria-pressed="${p.active ? 'true' : 'false'}">
              <span>${p.icon || ''}</span><span>${escapeHtml(p.label)}</span>
            </button>
          `).join('')}
        </div>
      `
      : '';

    return `
      <div class="calm-layout-list">${rowsHtml}</div>
      ${extrasHtml}
      <div class="calm-layout-footer">
        <button type="button" class="calm-tool-btn" data-action="${escapeAttr(`${prefix}:layout-reset`)}">↺ Reset Default</button>
      </div>
    `;
  }

  /**
   * Single canonical renderer for inline `@Choice` <select> (Skill / Energy / Alignment / etc.)
   * shared across Classic (`variant: 'classic'`) and Calm (`variant: 'calm'`).
   */
  function calmRenderItemChoiceSelect(itemObj, locationKind, refKey, opts = {}) {
    if (!itemObj || typeof itemObj !== 'object') return '';
    const doc = opts.doc || (typeof window !== 'undefined' ? window.character : null);
    let chArr = Array.isArray(itemObj.choices) && itemObj.choices.length > 0 ? itemObj.choices : null;
    if (!chArr && typeof window !== 'undefined' && window.SrdCompendium && typeof window.SrdCompendium.getById === 'function') {
      const baseRec = (itemObj.baseItemId && window.SrdCompendium.getById(itemObj.baseItemId))
        || (itemObj.id && window.SrdCompendium.getById(itemObj.id))
        || (itemObj.masterDbName && typeof window.SrdCompendium.getByName === 'function' ? window.SrdCompendium.getByName(itemObj.masterDbName) : null);
      if (baseRec && Array.isArray(baseRec.choices) && baseRec.choices.length > 0) chArr = baseRec.choices;
    }
    const ch0 = chArr && chArr[0];
    if (!ch0 || !Array.isArray(ch0.options) || ch0.options.length === 0) return '';
    let optionsList = ch0.options.slice();
    if (ch0.key === 'skill' && doc && Array.isArray(doc.skills) && doc.skills.length > 0) {
      const skSet = new Set(optionsList);
      doc.skills.forEach(sk => { if (sk && sk.name) skSet.add(sk.name); });
      optionsList = Array.from(skSet).sort((a, b) => a.localeCompare(b));
    }
    const selKey = String(ch0.key || 'choice');
    const curVal = String(
      itemObj.chosenOption
      || itemObj.choice
      || ch0.value
      || (itemObj.chosenChoices && typeof itemObj.chosenChoices === 'object' ? itemObj.chosenChoices[selKey] : '')
      || (itemObj.choiceSelections && typeof itemObj.choiceSelections === 'object' ? itemObj.choiceSelections[selKey] : '')
      || ''
    ).trim();

    if (opts.variant === 'classic') {
      return `
        <div class="inline-flex items-center gap-1 mt-0.5" data-action="inventory:noop-stop">
          <span class="text-[10px] font-bold text-amber-300">${escapeHtml(ch0.label || 'Choice')}:</span>
          <select data-change-action="inventory:set-item-choice" data-loc="${escapeAttr(locationKind)}" data-ref="${escapeAttr(refKey)}" class="h-5 bg-slate-950 border border-amber-600/60 rounded px-1.5 text-[10px] text-white font-bold cursor-pointer focus:outline-none">
            <option value="">-- Select --</option>
            ${optionsList.map(o => `<option value="${escapeAttr(o)}" ${curVal.toLowerCase() === String(o).toLowerCase() ? 'selected' : ''}>${escapeHtml(o)}</option>`).join('')}
          </select>
        </div>
      `;
    }

    return `<select class="calm-mini-select" data-change-action="inventory:set-item-choice" data-loc="${escapeAttr(locationKind)}" data-ref="${escapeAttr(refKey)}" aria-label="${escapeAttr(ch0.label || 'Choice')}">
      <option value="">— ${escapeHtml(ch0.label || 'Select')} —</option>
      ${optionsList.map(o => `<option value="${escapeAttr(o)}"${curVal.toLowerCase() === String(o).toLowerCase() ? ' selected' : ''}>${escapeHtml(o)}</option>`).join('')}
    </select>`;
  }

  /**
   * Shared fixed-position Calm popover controller mounted directly on `document.body`
   * (avoids `container-type: inline-size` containing-block clipping) with capture-phase
   * outside-click dismissal, topmost-first Escape stack, and viewport repositioning.
   */
  const _calmPopoverInstances = new Map();
  const _calmPopoverStack = [];
  const _calmModalStack = [];
  const _calmModalCallbacks = new Map();
  let _calmGlobalPopListenersBound = false;
  let _calmPopRepoRaf = 0;

  function _ensureCalmGlobalPopListeners() {
    if (_calmGlobalPopListenersBound || typeof document === 'undefined') return;
    _calmGlobalPopListenersBound = true;

    document.addEventListener('keydown', (ev) => {
      if (!ev || ev.key !== 'Escape') return;
      for (let i = _calmPopoverStack.length - 1; i >= 0; i--) {
        const inst = _calmPopoverStack[i];
        if (inst && inst.isOpen()) {
          inst.close();
          ev.stopImmediatePropagation();
          return;
        }
      }
      if (calmModalCloseTop()) {
        ev.stopImmediatePropagation();
        return;
      }
    });

    const scheduleReposition = () => {
      if (_calmPopRepoRaf || _calmPopoverStack.length === 0) return;
      const raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (fn => setTimeout(fn, 0));
      _calmPopRepoRaf = raf(() => {
        _calmPopRepoRaf = 0;
        _calmPopoverStack.forEach(inst => {
          if (inst && inst.isOpen()) inst.reposition();
        });
      });
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('resize', scheduleReposition, { passive: true });
      window.addEventListener('scroll', scheduleReposition, { passive: true, capture: true });
    }
  }

  function calmCreatePopover(config = {}) {
    const id = String(config.id || 'calm-popover');
    if (_calmPopoverInstances.has(id)) return _calmPopoverInstances.get(id);
    const ariaLabel = String(config.ariaLabel || 'Details');
    const closeAction = String(config.closeAction || 'calm:close-popover');
    const extraClass = String(config.className || '').trim();
    const onClose = typeof config.onClose === 'function' ? config.onClose : null;
    let _kind = '';
    let _anchorEl = null;
    let _widthPx = 330;
    let _showSeq = 0;
    let _listenersBound = false;

    function getEl() {
      if (typeof document === 'undefined') return null;
      let pop = document.getElementById(id);
      if (!pop && document.body) {
        pop = document.createElement('div');
        pop.id = id;
        pop.className = extraClass ? `calm-popover ${extraClass}` : 'calm-popover';
        pop.setAttribute('role', 'dialog');
        pop.setAttribute('aria-label', ariaLabel);
        pop.hidden = true;
        document.body.appendChild(pop);
      }
      return pop;
    }

    function _removeFromStack() {
      const idx = _calmPopoverStack.indexOf(api);
      if (idx >= 0) _calmPopoverStack.splice(idx, 1);
    }

    function close() {
      _kind = '';
      _anchorEl = null;
      _removeFromStack();
      const pop = getEl();
      if (pop) {
        pop.hidden = true;
        if (extraClass) {
          extraClass.split(/\s+/).filter(Boolean).forEach(cls => {
            if (!pop.classList.contains(cls)) pop.classList.add(cls);
          });
        }
        if (onClose) onClose(pop);
      }
    }

    function isOpen() {
      const pop = getEl();
      return Boolean(pop && !pop.hidden);
    }

    function isOpenKind(kind) {
      return isOpen() && Boolean(_kind && _kind === String(kind || ''));
    }

    function reposition() {
      const pop = getEl();
      if (!pop || pop.hidden || typeof window === 'undefined') return;
      const effW = Math.min(_widthPx, Math.max(220, window.innerWidth - 24));
      pop.style.width = `${effW}px`;
      if (_anchorEl && _anchorEl.isConnected && typeof _anchorEl.getBoundingClientRect === 'function') {
        const rect = _anchorEl.getBoundingClientRect();
        const popRect = pop.getBoundingClientRect();
        const pw = popRect.width || effW;
        const ph = popRect.height || 260;
        const left = Math.min(window.innerWidth - pw - 12, Math.max(12, rect.left + rect.width / 2 - pw / 2));
        const top = rect.bottom + ph + 14 <= window.innerHeight
          ? rect.bottom + 6
          : Math.max(58, rect.top - ph - 6);
        pop.style.left = `${Math.round(left)}px`;
        pop.style.top = `${Math.round(top)}px`;
      }
    }

    function _ensureListeners() {
      _ensureCalmGlobalPopListeners();
      if (_listenersBound || typeof document === 'undefined') return;
      _listenersBound = true;
      // Capture phase runs BEFORE bubble-phase Actions routing, avoiding same-click self-closure races.
      document.addEventListener('click', (ev) => {
        const pop = getEl();
        if (!pop || pop.hidden) return;
        const target = ev && ev.target && typeof ev.target.closest === 'function' ? ev.target : null;
        if (target && (target.closest(`#${id}`) || (!target.isConnected && target.closest('.calm-pop-body, .calm-pop-head')))) {
          if (target.closest('.calm-pop-menu-btn, .calm-pop-footer .calm-tool-btn') && !target.closest('[data-keep-open]')) {
            const seqBefore = _showSeq;
            setTimeout(() => {
              if (_showSeq === seqBefore) close();
            }, 0);
          }
          return;
        }
        const toggleEl = target ? target.closest('[data-calm-pop-toggle]') : null;
        if (toggleEl) {
          const toggleKind = String(toggleEl.getAttribute('data-calm-pop-toggle') || '');
          if (toggleKind && toggleKind === _kind) return;
          close();
          return;
        }
        if (target && !target.isConnected) {
          return;
        }
        close();
      }, true);
    }

    function show(anchorEl, title, bodyHtml, widthPx = 330, kind = 'info') {
      _ensureListeners();
      const pop = getEl();
      if (!pop) return;
      _showSeq++;
      _kind = String(kind || 'info');
      _anchorEl = anchorEl || null;
      _widthPx = Number(widthPx) || 330;
      if (typeof document !== 'undefined' && document.body && pop.parentNode !== document.body) {
        document.body.appendChild(pop);
      }
      pop.innerHTML = `
        <div class="calm-pop-head">
          <span class="calm-pop-title">${escapeHtml(title)}</span>
          <button type="button" class="calm-pop-close" data-action="${escapeAttr(closeAction)}" aria-label="Close">✕</button>
        </div>
        <div class="calm-pop-body">${bodyHtml}</div>
      `;
      pop.hidden = false;
      _removeFromStack();
      _calmPopoverStack.push(api);
      reposition();
    }

    const api = { getEl, isOpen, isOpenKind, show, close, reposition };
    _calmPopoverInstances.set(id, api);
    return api;
  }

  /**
   * Canonical Option A Calm Modal System (`UI.Calm.Modal`):
   * Single-column list + inline detail expand, 3 fixed size tiers (`lg`, `md`, `sm`),
   * automatic <=767px Mobile Bottom Sheet adaptation, and surgical slot updates so
   * toolbar search focus stays preserved while filtering.
   */
  function calmModalIsOpen(id) {
    if (typeof document === 'undefined' || !id) return false;
    const el = document.getElementById(String(id));
    return Boolean(el && !el.hidden && el.isConnected);
  }

  function calmModalClose(id) {
    if (typeof document === 'undefined' || !id) return false;
    const modalId = String(id);
    const idx = _calmModalStack.lastIndexOf(modalId);
    if (idx >= 0) _calmModalStack.splice(idx, 1);
    const el = document.getElementById(modalId);
    const wasOpen = Boolean(el && !el.hidden);
    if (el) {
      el.hidden = true;
      el.remove();
    }
    const cb = _calmModalCallbacks.get(modalId);
    _calmModalCallbacks.delete(modalId);
    if (wasOpen && typeof cb === 'function') {
      try { cb(modalId); } catch (_) {}
    }
    return wasOpen;
  }

  function calmModalCloseTop() {
    for (let i = _calmModalStack.length - 1; i >= 0; i--) {
      const id = _calmModalStack[i];
      if (calmModalIsOpen(id)) return calmModalClose(id);
    }
    return false;
  }

  function calmModalCloseAll() {
    const ids = _calmModalStack.slice().reverse();
    ids.forEach(id => calmModalClose(id));
  }

  function calmModalOpen(opts = {}) {
    if (typeof document === 'undefined' || !document.body) return null;
    _ensureCalmGlobalPopListeners();
    const id = String(opts.id || 'calm-modal-dialog');
    const size = ['sm', 'md', 'lg'].includes(opts.size) ? opts.size : 'lg';
    const icon = String(opts.icon || '');
    const title = String(opts.title || 'Modal');
    const badge = String(opts.badge || '');
    const ariaLabel = String(opts.ariaLabel || title);
    const toolbarHtml = String(opts.toolbarHtml || '');
    const bodyHtml = String(opts.bodyHtml || '');
    const footerLeftHtml = String(opts.footerLeftHtml || '');
    const footerRightHtml = String(opts.footerRightHtml || '');

    if (typeof opts.onClose === 'function') {
      _calmModalCallbacks.set(id, opts.onClose);
    } else {
      _calmModalCallbacks.delete(id);
    }

    let backdrop = document.getElementById(id);
    if (!backdrop) {
      backdrop = document.createElement('div');
      backdrop.id = id;
      backdrop.className = 'calm-modal-backdrop';
      backdrop.setAttribute('role', 'dialog');
      backdrop.setAttribute('aria-modal', 'true');
      backdrop.setAttribute('data-calm-modal-v2', '1');
      backdrop.addEventListener('click', (ev) => {
        if (ev && ev.target === backdrop) {
          calmModalClose(id);
        }
      });
      document.body.appendChild(backdrop);
    } else if (backdrop.parentNode !== document.body) {
      document.body.appendChild(backdrop);
    }

    backdrop.setAttribute('aria-label', ariaLabel);
    backdrop.hidden = false;

    const pillHtml = badge
      ? `<span class="calm-modal-pill calm-num" data-calm-modal-slot="badge">${escapeHtml(badge)}</span>`
      : `<span class="calm-modal-pill calm-num" data-calm-modal-slot="badge" hidden></span>`;

    backdrop.innerHTML = `
      <section class="calm-modal-shell calm-modal-${size}">
        <div class="calm-modal-drag-handle" aria-hidden="true"><span></span></div>
        <header class="calm-modal-head">
          <div class="calm-modal-head-left">
            ${icon ? `<span class="calm-modal-ico" data-calm-modal-slot="icon">${escapeHtml(icon)}</span>` : `<span class="calm-modal-ico" data-calm-modal-slot="icon" hidden></span>`}
            <h3 class="calm-modal-title" data-calm-modal-slot="title">${escapeHtml(title)}</h3>
            ${pillHtml}
          </div>
          <button type="button" class="calm-modal-close" data-action="calm-modal:close" data-modal-id="${escapeAttr(id)}" title="Close" aria-label="Close">✕</button>
        </header>
        <div class="calm-modal-toolbar" data-calm-modal-slot="toolbar"${toolbarHtml ? '' : ' hidden'}>${toolbarHtml}</div>
        <div class="calm-modal-body" data-calm-modal-slot="body">${bodyHtml}</div>
        <footer class="calm-modal-foot" data-calm-modal-slot="footer">
          <div class="calm-modal-foot-left" data-calm-modal-slot="footer-left">${footerLeftHtml}</div>
          <div class="calm-modal-foot-right" data-calm-modal-slot="footer-right">${footerRightHtml}</div>
        </footer>
      </section>
    `;

    const existingIdx = _calmModalStack.indexOf(id);
    if (existingIdx >= 0) _calmModalStack.splice(existingIdx, 1);
    _calmModalStack.push(id);
    return backdrop;
  }

  function calmModalUpdate(id, patch = {}) {
    if (typeof document === 'undefined' || !id) return false;
    const backdrop = document.getElementById(String(id));
    if (!backdrop) return false;

    if (patch.title !== undefined) {
      const el = backdrop.querySelector('[data-calm-modal-slot="title"]');
      if (el) el.textContent = String(patch.title || '');
    }
    if (patch.icon !== undefined) {
      const el = backdrop.querySelector('[data-calm-modal-slot="icon"]');
      if (el) {
        const txt = String(patch.icon || '');
        el.textContent = txt;
        el.hidden = !txt;
      }
    }
    if (patch.badge !== undefined) {
      const el = backdrop.querySelector('[data-calm-modal-slot="badge"]');
      if (el) {
        const txt = String(patch.badge || '');
        el.textContent = txt;
        el.hidden = !txt;
      }
    }
    if (patch.toolbarHtml !== undefined) {
      const el = backdrop.querySelector('[data-calm-modal-slot="toolbar"]');
      if (el) {
        const h = String(patch.toolbarHtml || '');
        el.innerHTML = h;
        el.hidden = !h;
      }
    }
    if (patch.bodyHtml !== undefined) {
      const el = backdrop.querySelector('[data-calm-modal-slot="body"]');
      if (el) el.innerHTML = String(patch.bodyHtml || '');
    }
    if (patch.footerLeftHtml !== undefined) {
      const el = backdrop.querySelector('[data-calm-modal-slot="footer-left"]');
      if (el) el.innerHTML = String(patch.footerLeftHtml || '');
    }
    if (patch.footerRightHtml !== undefined) {
      const el = backdrop.querySelector('[data-calm-modal-slot="footer-right"]');
      if (el) el.innerHTML = String(patch.footerRightHtml || '');
    }
    return true;
  }

  function calmModalBuildRowHtml(cfg = {}) {
    const idAttr = cfg.id ? ` data-entry-id="${escapeAttr(cfg.id)}"` : '';
    const extraAttrs = cfg.extraAttrs ? ` ${cfg.extraAttrs}` : '';
    const rowAction = cfg.rowAction ? ` data-action="${escapeAttr(cfg.rowAction)}"` : '';
    const expanded = Boolean(cfg.expanded && cfg.detailHtml);
    const metaHtml = cfg.meta ? `<span class="calm-m-row-meta">${cfg.meta}</span>` : '';
    const subHtml = cfg.summary ? `<div class="calm-m-row-sub">${escapeHtml(cfg.summary)}</div>` : '';
    const ctaHtml = cfg.actionHtml ? `<div class="calm-m-row-cta">${cfg.actionHtml}</div>` : '';
    const detailHtml = expanded ? `<div class="calm-m-inline-detail">${cfg.detailHtml}</div>` : '';

    return `
      <div class="calm-m-row${expanded ? ' is-expanded' : ''}"${idAttr}>
        <div class="calm-m-row-head"${rowAction}${idAttr}${extraAttrs}${cfg.rowAction ? ' role="button" tabindex="0"' : ''}>
          <div class="calm-m-row-main">
            <div class="calm-m-row-top">
              <span class="calm-m-row-title">${escapeHtml(cfg.title || '')}</span>
              ${metaHtml}
            </div>
            ${subHtml}
          </div>
          ${ctaHtml}
        </div>
        ${detailHtml}
      </div>
    `;
  }

  function calmModalBuildEntryDetailHtml(entry, kind = 'item', extraStats = []) {
    if (!entry || typeof entry !== 'object') return '';
    const doc = (root.CharStore && typeof root.CharStore.getDoc === 'function' ? root.CharStore.getDoc() : null) || root.character || null;
    const hydrated = calmHydrateEntry(entry, doc, kind);
    const statList = Array.isArray(extraStats) && extraStats.length > 0
      ? extraStats
      : _collectStatChips(hydrated, kind).slice(0, 6);
    const statLineHtml = statList.length > 0
      ? `<div class="calm-m-stat-line">${statList.map(st => `<span><strong>${escapeHtml(st.label)}:</strong> ${escapeHtml(st.val)}</span>`).join('')}</div>`
      : '';

    const blocks = _collectRuleBlockSummaries(hydrated);
    const blocksHtml = blocks.length > 0
      ? `<div class="calm-v3-chips">${blocks.map(b => `<span class="calm-v3-chip">${escapeHtml(b)}</span>`).join('')}</div>`
      : '';

    const rawDesc = hydrated.description || hydrated.benefit || hydrated.text || hydrated.desc || hydrated.notes || hydrated.shortDescription || '';
    const cleanDesc = _cleanInspectorHtml(rawDesc);
    const descHtml = cleanDesc ? `<p class="calm-m-desc-text">${escapeHtml(cleanDesc)}</p>` : '';

    return [statLineHtml, blocksHtml, descHtml].filter(Boolean).join('');
  }

  const UI = {
    escapeHtml,
    escapeAttr,
    escapeJsString,
    raw,
    html,
    render,
    Badge,
    Button,
    Card,
    SectionHeader,
    EmptyState,
    CONSUMABLE_GROUPS,
    renderConsumablesView,
    renderAttackRotationHtml,
    openEntityInspector,
    closeEntityInspector,
    openRuleCrafter,
    closeRuleCrafter,
    Calm: {
      hydrateEntry: calmHydrateEntry,
      summarizeBlocks: calmSummarizeBlocks,
      formatActionLabel: calmFormatActionLabel,
      buildSpellInfoPopoverHtml: calmBuildSpellInfoPopoverHtml,
      buildLevelHeadHtml: calmBuildLevelHeadHtml,
      buildSpellRowHtml: calmBuildSpellRowHtml,
      createPopover: calmCreatePopover,
      renderItemChoiceSelect: calmRenderItemChoiceSelect,
      Modal: {
        open: calmModalOpen,
        update: calmModalUpdate,
        close: calmModalClose,
        closeAll: calmModalCloseAll,
        isOpen: calmModalIsOpen,
        buildRowHtml: calmModalBuildRowHtml,
        buildEntryDetailHtml: calmModalBuildEntryDetailHtml
      },
      Layout: {
        normalize: calmNormalizeLayout,
        load: calmLoadLayout,
        save: calmSaveLayout,
        buildPopoverHtml: calmBuildLayoutPopoverHtml
      }
    }
  };

  // ==========================================================================
  // DELEGATED ACTION ROUTER (`Actions`)
  // ==========================================================================
  const _handlers = new Map();
  let _initialized = false;

  function register(actionName, handlerFn) {
    if (!actionName || typeof handlerFn !== 'function') return;
    _handlers.set(String(actionName), handlerFn);
  }

  function dispatchElement(el, event, attrKey = 'action') {
    if (!el) return undefined;
    const dataset = el.dataset || {};
    const actionName = dataset[attrKey] || (typeof el.getAttribute === 'function' ? el.getAttribute(`data-${toKebabCase(attrKey)}`) : null);
    if (!actionName) return undefined;
    const handler = _handlers.get(actionName);
    if (typeof handler !== 'function') return undefined;
    return handler(el, dataset, event);
  }

  function invoke(actionName, dataset = {}, mockEvent = null) {
    const handler = _handlers.get(String(actionName));
    if (typeof handler !== 'function') {
      throw new Error(`Unregistered UI action: ${actionName}`);
    }
    const mockEl = {
      value: dataset && dataset.value !== undefined ? String(dataset.value) : '',
      dataset: Object.assign({}, dataset),
      getAttribute(attr) {
        if (attr && attr.startsWith('data-')) {
          const camel = attr.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
          return this.dataset[camel];
        }
        return undefined;
      }
    };
    return handler(mockEl, mockEl.dataset, mockEvent || { type: 'invoke', preventDefault() {}, stopPropagation() {} });
  }

  function init(rootDoc) {
    const doc = rootDoc || (typeof document !== 'undefined' ? document : null);
    if (!doc || typeof doc.addEventListener !== 'function') return;
    _syncDnDUI();
    _registerCrafterActionsOnce();
    if (_initialized && doc === (typeof document !== 'undefined' ? document : null)) return;
    if (doc === (typeof document !== 'undefined' ? document : null)) {
      _initialized = true;
    }

    doc.addEventListener('click', (event) => {
      const target = event.target && typeof event.target.closest === 'function'
        ? event.target.closest('[data-action]')
        : null;
      if (!target || target.disabled) return;
      dispatchElement(target, event, 'action');
    });

    doc.addEventListener('change', (event) => {
      const target = event.target && typeof event.target.closest === 'function'
        ? event.target.closest('[data-change-action]')
        : null;
      if (!target || target.disabled) return;
      dispatchElement(target, event, 'changeAction');
    });

    doc.addEventListener('input', (event) => {
      const target = event.target && typeof event.target.closest === 'function'
        ? event.target.closest('[data-input-action]')
        : null;
      if (!target || target.disabled) return;
      dispatchElement(target, event, 'inputAction');
    });

    doc.addEventListener('keydown', (event) => {
      const target = event.target && typeof event.target.closest === 'function'
        ? event.target.closest('[data-keydown-action]')
        : null;
      if (!target || target.disabled) return;
      dispatchElement(target, event, 'keydownAction');
    });

    doc.addEventListener('keyup', (event) => {
      const target = event.target && typeof event.target.closest === 'function'
        ? event.target.closest('[data-keyup-action]')
        : null;
      if (!target || target.disabled) return;
      dispatchElement(target, event, 'keyupAction');
    });

    doc.addEventListener('submit', (event) => {
      const target = event.target && typeof event.target.closest === 'function'
        ? event.target.closest('[data-submit-action]')
        : null;
      if (!target) return;
      event.preventDefault();
      dispatchElement(target, event, 'submitAction');
    });
  }

  const Actions = {
    register,
    dispatchElement,
    invoke,
    init,
    has(actionName) {
      return _handlers.has(String(actionName));
    }
  };

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => init(document));
    } else {
      init(document);
    }
  }

  if (typeof window !== 'undefined') {
    window.UI = UI;
    window.Actions = Actions;
  }
  if (typeof global !== 'undefined') {
    global.UI = UI;
    global.Actions = Actions;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { UI, Actions };
  }
})(typeof window !== 'undefined' ? window : globalThis);
