#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');

function deepEqual(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

function makeSandbox() {
  let saveCalls = 0;
  let lastCloudSync = null;
  const ctx = {
    window: null,
    globalThis: null,
    console,
    Date, Math, JSON, RegExp, Object, Array, String, Number, Boolean, Set, Map, Promise, Error,
    setTimeout, clearTimeout,
    saveStateToStorage(cloudSync) {
      saveCalls++;
      lastCloudSync = cloudSync;
    },
    getSaveCount: () => saveCalls,
    resetSaveCount: () => { saveCalls = 0; lastCloudSync = null; },
    getLastCloudSync: () => lastCloudSync
  };
  ctx.window = ctx;
  ctx.globalThis = ctx;

  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'rulesets', 'dnd35.js'), 'utf8'), ctx);
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'rule_engine.js'), 'utf8'), ctx);
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'char_store.js'), 'utf8'), ctx);
  return ctx;
}

function makeTestChar() {
  return {
    id: 'char-store-test-1',
    name: 'Store Test Hero',
    race: 'Human',
    size: 'Medium',
    level: 5,
    bab: 5,
    baseAbilities: { str: 16, dex: 14, con: 14, int: 10, wis: 12, cha: 10 },
    abilities: { str: 16, dex: 14, con: 14, int: 10, wis: 12, cha: 10 },
    hp: { current: 40, max: 50, temp: 5 },
    tactical: {
      powerAttack: 0,
      combatExpertise: 0,
      fightingDefensively: false,
      totalDefense: false,
      charge: false,
      flanking: false
    },
    buffs: [
      { id: 'buff-haste', name: 'Haste', active: false, duration: 5, effects: [{ type: 'stat', mode: 'flat', targets: ['ac.dodge'], value: 1, btype: 'Dodge' }] }
    ],
    customDb: [{ id: 'custom-sentinel', name: 'Sentinel Entry', schemaVersion: 3, effects: [] }],
    activeWeapon: 'Longsword',
    weapons: [
      {
        id: 'wep-longsword-1',
        name: 'Longsword',
        damage: '1d8',
        damageDice: '1d8',
        handedness: 'One-Handed',
        modes: [{ id: 'mode-flaming', name: 'Flaming', effects: [{ type: 'roll', kind: 'Damage', dice: '1d6', dmgType: 'Fire' }] }]
      }
    ],
    inventory: [],
    feats: [
      { id: 'feat-power-attack', name: 'Power Attack' },
      { id: 'feat-combat-expertise', name: 'Combat Expertise' }
    ],
    levels: [{ className: 'Fighter' }, { className: 'Fighter' }, { className: 'Fighter' }, { className: 'Fighter' }, { className: 'Fighter' }]
  };
}

function runCharStoreTests() {
  const startMs = Date.now();
  let passed = 0;
  const failures = [];
  const check = (cond, msg) => { if (cond) passed++; else failures.push(msg); };

  const ctx = makeSandbox();
  const Store = ctx.CharStore;

  // 1. Setup & hud/adjustHp Temp HP non-stacking + damage order
  Store.replaceDoc(makeTestChar(), { skipHistory: true, persist: false });
  Store.clearHistory();
  ctx.resetSaveCount();

  Store.dispatch({ type: 'hud/adjustHp', payload: { mode: 'temp', amount: 12 } });
  check(Store.getDoc().hp.temp === 12, 'hud/adjustHp temp 5 -> 12 must raise temp HP to 12');

  Store.dispatch({ type: 'hud/adjustHp', payload: { mode: 'temp', amount: 5 } });
  check(Store.getDoc().hp.temp === 12, 'hud/adjustHp temp 12 -> 5 must keep higher 12 (3.5e non-stacking RAW)');

  Store.dispatch({ type: 'hud/adjustHp', payload: { mode: 'damage', amount: 15 } });
  check(Store.getDoc().hp.temp === 0 && Store.getDoc().hp.current === 37,
    'hud/adjustHp damage 15 with 12 temp must absorb 12 temp and deduct 3 from current (40 -> 37)');

  // 2. Transactions: 3 dispatches -> 1 undo frame, nested keeps outer label, single deferred save, undo blocked in tx
  Store.replaceDoc(makeTestChar(), { skipHistory: true, persist: false });
  Store.clearHistory();
  ctx.resetSaveCount();

  const verBefore = Store.getDocVersion();
  Store.beginTransaction('Outer Turn');
  check(Store.isInTransaction() === true, 'isInTransaction must be true inside beginTransaction');
  Store.dispatch({ type: 'combat/toggleTacticalMod', payload: { key: 'charge' } });
  Store.beginTransaction('Inner Step');
  Store.dispatch({ type: 'combat/adjustPowerAttack', payload: { value: 3 } });
  Store.dispatch({ type: 'hud/adjustHp', payload: { mode: 'damage', amount: 7 } });
  // Undo inside transaction must be ignored
  Store.dispatch({ type: 'history/undo' });
  Store.endTransaction();
  const txOut = Store.endTransaction();

  check(txOut.committed === true && txOut.changed === true && txOut.label === 'Outer Turn',
    'nested transaction must commit with outer label');
  check(Store.isInTransaction() === false, 'isInTransaction must be false after outermost endTransaction');
  check(Store.getHistoryCounts().undo === 1, `3 dispatches in transaction must create exactly 1 undo frame (got ${Store.getHistoryCounts().undo})`);
  check(ctx.getSaveCount() === 1, `transaction must defer saveStateToStorage and flush once at end (got ${ctx.getSaveCount()})`);
  check(Store.getDocVersion() > verBefore, 'docVersion must increment on mutations');
  check(Store.getDoc().tactical.charge === true && Store.getDoc().tactical.powerAttack === 3 && Store.getDoc().hp.current === 38,
    'all 3 mutations must be applied after transaction commit');

  // Single undo must revert all 3 mutations at once
  Store.undo();
  check(Store.getDoc().tactical.charge === false && Store.getDoc().tactical.powerAttack === 0 && Store.getDoc().hp.current === 40 && Store.getDoc().hp.temp === 5,
    'single undo() must revert entire 3-dispatch transaction atomically');

  // 3. Transaction rollback on error (atomic, no undo entry pushed)
  Store.clearHistory();
  ctx.resetSaveCount();
  let caughtErr = false;
  try {
    Store.beginTransaction('Failing Chain');
    Store.dispatch({ type: 'combat/toggleTacticalMod', payload: { key: 'flanking' } });
    throw new Error('simulated_boom');
  } catch (e) {
    caughtErr = true;
    Store.endTransaction({ rollback: true });
  }
  check(caughtErr && Store.getDoc().tactical.flanking === false, 'rollback must restore pre-transaction state');
  check(Store.getHistoryCounts().undo === 0, 'rollback must not push an undo entry');
  check(ctx.getSaveCount() === 0, 'rollback must not trigger saveStateToStorage');

  // 4. previewDispatch purity & diffs across whitelisted actions
  Store.replaceDoc(makeTestChar(), { skipHistory: true, persist: false });
  Store.clearHistory();
  ctx.resetSaveCount();
  Store.dispatch({ type: 'hud/adjustHp', payload: { mode: 'heal', amount: 2 }, meta: { skipHistory: true, persist: false } });
  const sentinelOutcome = Store.getLastOutcome();
  const docBeforeJson = JSON.stringify(Store.getDoc());
  const customDbBeforeJson = JSON.stringify(Store.getDoc().customDb);
  const undoBefore = Store.getHistoryCounts().undo;

  const previewCases = [
    { type: 'hud/adjustHp', payload: { mode: 'damage', amount: 10 } },
    { type: 'combat/toggleTacticalMod', payload: { key: 'charge' } },
    { type: 'combat/adjustPowerAttack', payload: { value: 9 } }, // should warn capped at BAB +5
    { type: 'combat/toggleBuff', payload: { index: 0 } },
    { type: 'combat/addBuff', payload: { id: 'buff-aid', name: 'Aid', active: true, tempHp: 10, effects: [] } },
    { type: 'progression/adjustAbility', payload: { statKey: 'str', delta: 2 } },
    [
      { type: 'combat/toggleTacticalMod', payload: { key: 'charge' } },
      { type: 'combat/adjustPowerAttack', payload: { value: 3 } }
    ]
  ];

  for (const act of previewCases) {
    const pv = Store.previewDispatch(act);
    check(pv.ok === true && Array.isArray(pv.diffs) && pv.diffs.length > 0,
      `previewDispatch must return ok:true with non-empty diffs for ${Array.isArray(act) ? 'chain' : act.type}`);
  }
  const paCapPv = Store.previewDispatch({ type: 'combat/adjustPowerAttack', payload: { value: 9 } });
  check(paCapPv.warnings.some((w) => /Capped at BAB/i.test(w)), 'previewDispatch must warn when Power Attack exceeds BAB');

  const abortPv = Store.previewDispatch({ type: 'combat/toggleBuff', payload: { index: 99 } });
  check(abortPv.ok === false && abortPv.aborted === 'not_found', 'previewDispatch must report aborted status cleanly');

  check(JSON.stringify(Store.getDoc()) === docBeforeJson, 'previewDispatch must NEVER mutate _state.doc');
  check(JSON.stringify(Store.getDoc().customDb) === customDbBeforeJson, 'previewDispatch must NEVER mutate customDb');
  check(Store.getHistoryCounts().undo === undoBefore, 'previewDispatch must NEVER mutate undo stack');
  check(ctx.getSaveCount() === 0, 'previewDispatch must NEVER call saveStateToStorage');
  check(deepEqual(Store.getLastOutcome(), sentinelOutcome), 'previewDispatch must preserve getLastOutcome()');

  // 5. S2-pre/S2: getTacticalLimits (PA/CE feat gating), weaponId selectWeaponMode, offense projector
  const noFeatChar = makeTestChar();
  noFeatChar.feats = [];
  Store.replaceDoc(noFeatChar, { skipHistory: true, persist: false });
  const limitsNoFeat = ctx.DnD35Ruleset.getTacticalLimits(Store.getDoc());
  check(limitsNoFeat.powerAttackMax === 0 && limitsNoFeat.combatExpertiseMax === 0,
    'getTacticalLimits must lock PA & CE to 0 when character lacks the feats');
  Store.dispatch({ type: 'combat/adjustPowerAttack', payload: { value: 3 } });
  check(Store.getDoc().tactical.powerAttack === 0 && Store.getLastOutcome().featRequired === 'Power Attack',
    'combat/adjustPowerAttack must clamp to 0 and report featRequired when Power Attack feat is absent');
  const pvNoFeat = Store.previewDispatch({ type: 'combat/adjustCombatExpertise', payload: { value: 2 } });
  check(pvNoFeat.warnings.some((w) => /Combat Expertise feat required/i.test(w)),
    'previewDispatch must warn when Combat Expertise feat is absent');

  // weaponId match on combat/selectWeaponMode
  Store.dispatch({ type: 'combat/selectWeaponMode', payload: { weaponId: 'wep-longsword-1', weaponName: 'WrongName', modeId: 'mode-flaming' } });
  check(Store.getDoc().weapons[0].activeModeId === 'mode-flaming' && Store.getDoc().activeModes['wep-longsword-1'] === 'mode-flaming',
    'combat/selectWeaponMode must resolve weapon by immutable weaponId before weaponName');

  // 6. P0 Subsystems (S1-S5): spells/subsysAction atomic 1-step Undo/Redo + hud/longRest reset
  const subsysChar = makeTestChar();
  subsysChar.psionics = {
    currentPP: 35,
    maxPP: 35,
    powers: [{ id: 'pwr-inertial-armor', name: 'Inertial Armor', level: 1, ppCost: 1, augmentPP: 0, active: false }]
  };
  subsysChar.incarnum = {
    soulmelds: [{ id: 'sm-bluesteel-bracers', name: 'Bluesteel Bracers', investedEssentia: 0, essentia: 0, boundChakra: 'None' }]
  };
  subsysChar.pactMagic = {
    vestiges: [{ id: 'vst-naberius', name: 'Naberius', vestigeLevel: 1, bindingDc: 15, pactQuality: 'good', cooldownRounds: 5 }]
  };
  subsysChar.shadowMagic = {
    mysteries: [{ id: 'mys-carpet-of-shadow', name: 'Carpet of Shadow', tier: 'Apprentice', level: 1, dailyMax: 1, usesLeft: 1, active: false }]
  };
  subsysChar.truenaming = {
    utterances: [{ id: 'utt-knights-puissance', name: "Knight's Puissance", lexicon: 'Evolving Mind', level: 1, targetCR: 3, castsToday: 0, active: false }]
  };
  Store.replaceDoc(subsysChar, { skipHistory: true, persist: false });
  Store.clearHistory();

  // S3 & S5: Manifest power with activate:true + 1-step Undo/Redo
  Store.dispatch({ type: 'spells/subsysAction', payload: { discipline: 'psionics', op: 'manifestPower', idx: 0, totalCost: 5, maxPP: 35, currentPP: 35, activate: true } });
  check(Store.getDoc().psionics.currentPP === 30 && Store.getDoc().psionics.powers[0].active === true,
    'S3/S5: manifestPower must spend PP and activate buff power atomically');
  Store.undo();
  check(Store.getDoc().psionics.currentPP === 35 && Store.getDoc().psionics.powers[0].active === false,
    'S5: Ctrl+Z Undo after manifestPower must restore PP and active:false in 1 step');
  Store.redo();
  check(Store.getDoc().psionics.currentPP === 30 && Store.getDoc().psionics.powers[0].active === true,
    'S5: Ctrl+Y Redo after manifestPower must re-apply PP spend and active:true');

  // S1 & S5: essentiaDelta syncs both investedEssentia & essentia + Undo
  Store.dispatch({ type: 'spells/subsysAction', payload: { discipline: 'incarnum', op: 'essentiaDelta', idx: 0, delta: 2, cap: 2 } });
  check(Store.getDoc().incarnum.soulmelds[0].investedEssentia === 2 && Store.getDoc().incarnum.soulmelds[0].essentia === 2,
    'S1/S5: essentiaDelta must keep investedEssentia and essentia in sync');
  Store.undo();
  check(Store.getDoc().incarnum.soulmelds[0].investedEssentia === 0 && Store.getDoc().incarnum.soulmelds[0].essentia === 0,
    'S5: Ctrl+Z Undo after essentiaDelta must restore 0');

  // Cast mystery & speak utterance -> S2 Long Rest resets all 5 subsystems
  Store.dispatch({ type: 'spells/subsysAction', payload: { discipline: 'shadow', op: 'castMystery', idx: 0, activate: true } });
  Store.dispatch({ type: 'spells/subsysAction', payload: { discipline: 'truenaming', op: 'speakUtterance', idx: 0, success: true, activate: true } });
  check(Store.getDoc().shadowMagic.mysteries[0].usesLeft === 0 && Store.getDoc().shadowMagic.mysteries[0].active === true,
    'S3: castMystery must decrement usesLeft and set active:true');
  check(Store.getDoc().truenaming.utterances[0].castsToday === 1 && Store.getDoc().truenaming.utterances[0].active === true,
    'S3: speakUtterance on success must increment castsToday and set active:true');

  Store.dispatch({ type: 'hud/longRest', payload: {} });
  const afterRest = Store.getDoc();
  check(
    afterRest.psionics.currentPP === 35 &&
    afterRest.psionics.powers[0].active === false &&
    afterRest.shadowMagic.mysteries[0].usesLeft === 1 &&
    afterRest.shadowMagic.mysteries[0].active === false &&
    afterRest.truenaming.utterances[0].castsToday === 0 &&
    afterRest.truenaming.utterances[0].active === false &&
    afterRest.pactMagic.vestiges[0].cooldownRounds === 0,
    'S2: hud/longRest must restore PP, mystery usesLeft, truenaming castsToday, vestige cooldownRounds, and clear temporary active flags'
  );

  // 7. P1 Subsystems (S7, S8, S11): caps, legal chakra slots, occupancy, remove+Undo, resolveEntity nested buckets
  // S7: maxSoulmelds cap & duplicate guard
  Store.dispatch({
    type: 'spells/subsysAction',
    payload: { discipline: 'incarnum', op: 'add', maxSoulmelds: 1, entry: { id: 'sm-wormtail-belt', name: 'Wormtail Belt', chakraSlots: 'Waist, Totem' } }
  });
  check(Store.getLastOutcome().status === 'cap_exceeded' && Store.getLastOutcome().reason === 'maxSoulmelds' && Store.getDoc().incarnum.soulmelds.length === 1,
    'S7: add must enforce maxSoulmelds cap');
  Store.dispatch({
    type: 'spells/subsysAction',
    payload: { discipline: 'incarnum', op: 'add', maxSoulmelds: 4, entry: { id: 'sm-bluesteel-bracers', name: 'Bluesteel Bracers', chakraSlots: 'Arms' } }
  });
  check(Store.getLastOutcome().status === 'duplicate_entry' && Store.getDoc().incarnum.soulmelds.length === 1,
    'S7: add must block duplicate soulmeld');
  // S7: Pact maxVestiges & maxVestigeLevel caps
  Store.dispatch({
    type: 'spells/subsysAction',
    payload: { discipline: 'pact', op: 'add', maxVestiges: 2, maxVestigeLevel: 3, entry: { id: 'vst-agares', name: 'Agares', vestigeLevel: 4, bindingDc: 22 } }
  });
  check(Store.getLastOutcome().status === 'cap_exceeded' && Store.getLastOutcome().reason === 'maxVestigeLevel',
    'S7: add must block vestige above maxVestigeLevel');

  // S8: legal chakra slot, maxChakraBinds, and single-meld-per-chakra occupancy
  Store.getDoc().incarnum.soulmelds[0].chakraSlots = 'Arms';
  Store.dispatch({
    type: 'spells/subsysAction',
    payload: { discipline: 'incarnum', op: 'chakraBind', idx: 0, slot: 'Crown', maxChakraBinds: 2 }
  });
  check(Store.getLastOutcome().status === 'illegal_chakra_slot' && Store.getDoc().incarnum.soulmelds[0].boundChakra === 'None',
    'S8: chakraBind must reject illegal chakra slot');
  Store.dispatch({
    type: 'spells/subsysAction',
    payload: { discipline: 'incarnum', op: 'chakraBind', idx: 0, slot: 'Arms', maxChakraBinds: 2 }
  });
  check(Store.getLastOutcome().status === 'chakra_bound' && Store.getDoc().incarnum.soulmelds[0].boundChakra === 'Arms',
    'S8: chakraBind must allow legal chakra slot');
  Store.dispatch({
    type: 'spells/subsysAction',
    payload: { discipline: 'incarnum', op: 'add', maxSoulmelds: 4, entry: { id: 'sm-lammasu-mantle', name: 'Lammasu Mantle', chakraSlots: 'Arms, Shoulders' } }
  });
  Store.dispatch({
    type: 'spells/subsysAction',
    payload: { discipline: 'incarnum', op: 'chakraBind', idx: 1, slot: 'Arms', maxChakraBinds: 2 }
  });
  check(Store.getLastOutcome().status === 'chakra_slot_occupied',
    'S8: chakraBind must block two soulmelds on the same chakra');

  // S11: StudioBridge.resolveEntity must find instances inside nested subsystem buckets
  const resPower = Store.StudioBridge.resolveEntity({ kind: 'power', id: 'pwr-inertial-armor', index: 0 });
  const resMeld = Store.StudioBridge.resolveEntity({ kind: 'soulmeld', id: 'sm-bluesteel-bracers', index: 0 });
  check(Boolean(resPower && resPower.entry && resPower.entry.id === 'pwr-inertial-armor' && resPower.sourceLocation === 'psionics'),
    'S11: StudioBridge.resolveEntity must resolve character instance inside doc.psionics.powers');
  check(Boolean(resMeld && resMeld.entry && resMeld.entry.boundChakra === 'Arms' && resMeld.sourceLocation === 'incarnum'),
    'S11: StudioBridge.resolveEntity must resolve character instance inside doc.incarnum.soulmelds');

  // Remove + 1-step Undo
  Store.dispatch({ type: 'spells/subsysAction', payload: { discipline: 'pact', op: 'remove', idx: 0 } });
  check(Store.getDoc().pactMagic.vestiges.length === 0, 'S7: op=remove must expel vestige');
  Store.undo();
  check(Store.getDoc().pactMagic.vestiges.length === 1, 'S7: Ctrl+Z Undo after op=remove must restore vestige');

  // Sprint E2.0: combat/acceptIncomingBuff, RAW higher-CL guard, clean replace, Temp HP max & delta removal
  Store.replaceDoc({
    name: 'Valeros',
    level: 5,
    hp: { current: 40, max: 40, temp: 5 },
    buffs: [
      { id: 'spl-bless', baseSpellId: 'spl-bless', name: 'Bless', active: true, casterLevel: 8, rounds: 80, effects: [], staleTag: 'legacy' }
    ]
  });
  const e2UndoBefore = Store.getHistoryCounts().undo;
  const conflictRes = Store.dispatch({
    type: 'combat/acceptIncomingBuff',
    payload: {
      buff: {
        id: 'spl-bless',
        baseSpellId: 'spl-bless',
        name: 'Bless',
        casterLevel: 5,
        rounds: 50,
        effects: [{ type: 'stat', target: 'attack', value: 1, bonusType: 'morale' }],
        origin: { external: true, fromCharId: 'c-cleric', fromCharName: 'Kyra', offerId: 'off_bless_5' }
      }
    }
  });
  check(Store.getLastOutcome()?.status === 'lower_cl_conflict', 'E2.0: lower CL incoming buff must abort with lower_cl_conflict');
  check(Store.getHistoryCounts().undo === e2UndoBefore, 'E2.0: lower_cl_conflict must NOT push Undo snapshot');
  check(Store.getDoc().buffs[0].casterLevel === 8, 'E2.0: existing higher-CL buff must remain intact');

  // forceReplace replaces cleanly (no staleTag)
  Store.dispatch({
    type: 'combat/acceptIncomingBuff',
    payload: {
      forceReplace: true,
      buff: {
        id: 'spl-bless',
        baseSpellId: 'spl-bless',
        name: 'Bless',
        casterLevel: 5,
        rounds: 50,
        effects: [{ type: 'stat', target: 'attack', value: 1, bonusType: 'morale' }],
        origin: { external: true, fromCharId: 'c-cleric', fromCharName: 'Kyra', offerId: 'off_bless_5' }
      }
    }
  });
  check(Store.getLastOutcome()?.status === 'buff_accepted' && Store.getLastOutcome()?.replaced === true, 'E2.0: forceReplace must accept & replace');
  check(Store.getDoc().buffs[0].staleTag === undefined, 'E2.0: replace must NOT merge stale fields');
  check(Store.getDoc().buffs[0].origin?.fromCharName === 'Kyra', 'E2.0: external origin preserved');

  // Temp HP non-stacking (base 5 + Aid 12 => max 12, delta = 7; removing Aid subtracts only 7 => 5)
  Store.dispatch({
    type: 'combat/acceptIncomingBuff',
    payload: {
      buff: {
        id: 'spl-aid',
        baseSpellId: 'spl-aid',
        name: 'Aid',
        casterLevel: 7,
        rounds: 70,
        grantedTempHp: 12,
        effects: [{ type: 'stat', target: 'attack', value: 1, bonusType: 'morale' }],
        origin: { external: true, fromCharId: 'c-cleric', fromCharName: 'Kyra', offerId: 'off_aid_12' }
      }
    }
  });
  check(Store.getDoc().hp.temp === 12, 'E2.0: Temp HP must take RAW max(5, 12) = 12 (non-stacking)');
  const aidIdx = Store.getDoc().buffs.findIndex(b => b && b.name === 'Aid');
  check(Store.getDoc().buffs[aidIdx]._tempHpDelta === 7, 'E2.0: Aid _tempHpDelta must record exact 7 HP contribution');
  Store.dispatch({ type: 'combat/removeBuff', payload: { index: aidIdx } });
  check(Store.getDoc().hp.temp === 5, 'E2.0: removing Aid must subtract only its 7 HP contribution, restoring 5');
  Store.undo();
  check(Store.getDoc().hp.temp === 12 && Store.getDoc().buffs.some(b => b.name === 'Aid'), 'E2.0: Undo restores Aid & Temp HP');

  // P1 #5: advanceRound expiry must subtract _tempHpDelta cleanly
  Store.replaceDoc({
    name: 'Valeros',
    level: 5,
    hp: { current: 40, max: 40, temp: 5 },
    buffs: []
  });
  Store.dispatch({
    type: 'combat/acceptIncomingBuff',
    payload: {
      buff: {
        id: 'spl-aid',
        baseSpellId: 'spl-aid',
        name: 'Aid',
        casterLevel: 7,
        rounds: 1,
        grantedTempHp: 12,
        effects: [],
        origin: { external: true, fromCharId: 'c-cleric', fromCharName: 'Kyra', offerId: 'off_aid_exp' }
      }
    }
  });
  check(Store.getDoc().hp.temp === 12, 'E2 P1#5: Aid sets temp HP to 12');
  Store.dispatch({ type: 'combat/advanceRound' });
  check(Store.getDoc().buffs[0].active === false && Store.getDoc().hp.temp === 5, 'E2 P1#5: expiring Aid on advanceRound must subtract its 7 HP delta (12 -> 5)');

  // =========================================================================
  // SPRINT E6: Combat Timers, Morning Routines, Spell Matrix & Contingencies
  // =========================================================================
  // E6.1: Periodic DoT/HoT timer + Delayed detonation + legacy periodicHpEffects absorption + 1-step Undo
  Store.replaceDoc({
    name: 'Mialee',
    level: 12,
    hp: { current: 50, max: 60, temp: 0 },
    tactical: { round: 1 },
    encounterRound: 1,
    buffs: [],
    periodicHpEffects: [{ name: 'Acid Burn', type: 'damage', amount: '3', roundsLeft: 2 }],
    spellcasting: {
      slots: [
        { level: 0, daily: 4, used: 0 },
        { level: 1, daily: 4, used: 0 },
        { level: 2, daily: 4, used: 0 },
        { level: 3, daily: 4, used: 0 },
        { level: 4, daily: 4, used: 0 },
        { level: 5, daily: 2, used: 0 },
        { level: 6, daily: 2, used: 0 },
        { level: 7, daily: 2, used: 0 }
      ],
      preparedSlots: [],
      divineSlots: [],
      preparedSpells: [],
      divineSpells: []
    }
  });
  Store.dispatch({
    type: 'combat/addTimer',
    payload: { id: 'tmr_dbf', name: 'Delayed Blast Fireball', kind: 'delayed', durationRounds: 2, formula: '12d6', dc: 23 }
  });
  check(Store.getDoc().combatTimers.some(t => t.id === 'tmr_dbf'), 'E6.1: Delayed timer added');
  check(Store.getDoc().combatTimers.some(t => t.name === 'Acid Burn') && Store.getDoc().periodicHpEffects.length === 0, 'E6.1: Legacy periodicHpEffects absorbed into combatTimers');
  Store.dispatch({ type: 'combat/advanceRound', payload: { tickRolls: {} } });
  check(Store.getDoc().hp.current === 47, 'E6.1: Periodic DoT ticked -3 HP on advanceRound (50 -> 47)');
  Store.dispatch({ type: 'combat/advanceRound', payload: { tickRolls: {} } });
  const dbfOut = Store.getLastOutcome();
  check(dbfOut && Array.isArray(dbfOut.timerTriggers) && dbfOut.timerTriggers.some(t => t.id === 'tmr_dbf'), 'E6.1: Delayed Blast Fireball detonates on endRound');
  check(!Store.getDoc().combatTimers.some(t => t.id === 'tmr_dbf'), 'E6.1: Detonated delayed timer removed');
  Store.undo();
  check(Store.getDoc().hp.current === 47 && Store.getDoc().combatTimers.some(t => t.id === 'tmr_dbf'), 'E6.1: Undo restores timer & HP atomically');

  // E6.1: Morning Routine auto-cast on Long Rest (1-step Undo)
  Store.dispatch({
    type: 'spells/addRoutine',
    payload: {
      id: 'rtn_primal',
      spellId: 'spl-primal-senses',
      spellName: 'Primal Senses',
      discipline: 'spontaneous',
      slotLevel: 4,
      effectiveSlotLevel: 4,
      autoCastOnLongRest: true,
      enabled: true
    }
  });
  Store.dispatch({
    type: 'hud/longRest',
    payload: { isFullHeal: true, runMorningRoutine: true }
  });
  const lrOut = Store.getLastOutcome();
  check(lrOut && lrOut.morningRoutine && lrOut.morningRoutine.cast.length === 1 && lrOut.morningRoutine.cast[0].name === 'Primal Senses', 'E6.1: Morning Routine auto-casts Primal Senses after Long Rest');
  check(Store.getDoc().spellcasting.slots.find(s => s.level === 4).used === 1, 'E6.1: Morning Routine consumes 1 spontaneous Lvl 4 slot after Long Rest refresh');
  Store.undo();
  check(Store.getDoc().spellcasting.slots.find(s => s.level === 4).used === 0, 'E6.1: Single Undo reverts Long Rest + Morning Routine atomically');

  // E6.2: Spell Matrix backlash heal lock, Quicken/level eligibility, Swift Action sequence release & unlock
  Store.dispatch({
    type: 'spells/openMatrix',
    payload: { tier: 'standard', discipline: 'spontaneous', casterLevel: 14, backlashDamage: 8 }
  });
  check(Store.getDoc().spellcasting.matrix && Store.getDoc().spellcasting.matrix.lockedDamage === 8, 'E6.2: Standard Spell Matrix opened with 8 locked backlash damage');
  const hpAfterMatrix = Store.getDoc().hp.current;
  Store.dispatch({ type: 'hud/adjustHp', payload: { mode: 'heal', amount: 50 } });
  check(Store.getDoc().hp.current === 52, 'E6.2: Healing is strictly capped at maxHp(60) - lockedDamage(8) = 52 while matrix is active');

  Store.dispatch({
    type: 'spells/loadMatrixSpell',
    payload: { spellName: 'Fireball', level: 4, effectiveSlotLevel: 4, castingTime: '1 standard action', discipline: 'spontaneous' }
  });
  check(Store.getLastOutcome().status === 'ineligible_spell', 'E6.2: Rejects >3rd-level spell for Spell Matrix');

  Store.dispatch({
    type: 'spells/loadMatrixSpell',
    payload: { spellName: 'Summon Monster III', level: 3, effectiveSlotLevel: 3, castingTime: '1 round', discipline: 'spontaneous' }
  });
  check(Store.getLastOutcome().status === 'ineligible_spell', 'E6.2: Rejects 1-round (non-Quicken-eligible) spell for Spell Matrix');

  Store.dispatch({
    type: 'spells/loadMatrixSpell',
    payload: { spellName: 'Summon Monster I', level: 1, effectiveSlotLevel: 1, castingTime: 'round', discipline: 'spontaneous' }
  });
  check(Store.getLastOutcome().status === 'ineligible_spell', 'E6.2 P1#5a: Rejects bare V3 "round" castingTime token for Spell Matrix');

  Store.dispatch({
    type: 'spells/loadMatrixSpell',
    payload: { id: 'ms_1', spellName: 'Shield', level: 1, effectiveSlotLevel: 1, castingTime: '1 standard action', discipline: 'spontaneous' }
  });
  Store.dispatch({
    type: 'spells/loadMatrixSpell',
    payload: { id: 'ms_2', spellName: 'Magic Missile', level: 1, effectiveSlotLevel: 1, castingTime: '1 standard action', discipline: 'spontaneous' }
  });
  // P1 #1: Sequence must retain partial 1st click before 2nd click completes the pair
  Store.dispatch({ type: 'spells/setMatrixSequence', payload: { ids: ['ms_1'] } });
  check(Store.getDoc().spellcasting.matrix.sequenceIds.length === 1 && Store.getDoc().spellcasting.matrix.sequenceIds[0] === 'ms_1', 'E6.2 P1#1: Sequence retains 1st clicked spell ID');
  Store.dispatch({ type: 'spells/setMatrixSequence', payload: { ids: ['ms_1', 'ms_2'] } });
  check(Store.getDoc().spellcasting.matrix.sequenceIds.length === 2, 'E6.2 P1#1: Sequence completes 2-spell link on 2nd click');
  Store.dispatch({ type: 'spells/releaseMatrix', payload: { releaseSequence: true } });
  const relOut = Store.getLastOutcome();
  check(relOut.status === 'matrix_released' && relOut.released.length === 2 && relOut.matrixClosed === true, 'E6.2: Sequence releases 2 spells in 1 Swift Action and closes matrix');
  check(Store.getDoc().tactical.spentActions.swift === true, 'E6.2: Matrix release spends Swift Action');
  Store.dispatch({ type: 'hud/adjustHp', payload: { mode: 'heal', amount: 50 } });
  check(Store.getDoc().hp.current === 60, 'E6.2: Once matrix closes, backlash HP lock releases and healing reaches full 60 HP');

  // E6.3: Contingency floor(CL/3) cap, replacement, Long Rest day countdown, no-action trigger & Craft Contingent HD cap
  Store.dispatch({
    type: 'spells/addContingency',
    payload: { kind: 'contingency', spellName: 'Teleport', spellLevel: 5, casterLevel: 12, triggerText: 'If below 10 HP' }
  });
  check(Store.getLastOutcome().status === 'companion_level_exceeded', 'E6.3: Rejects Lvl 5 companion at CL 12 (max floor(12/3) = 4)');

  Store.dispatch({
    type: 'spells/addContingency',
    payload: { id: 'ctg_1', kind: 'contingency', spellName: 'Dimension Door', spellLevel: 4, casterLevel: 12, triggerText: 'If grappled' }
  });
  check(Store.getLastOutcome().status === 'contingency_added' && Store.getDoc().spellcasting.contingencies.length === 1, 'E6.3: Adds valid Lvl 4 Contingency at CL 12');

  Store.dispatch({
    type: 'spells/addContingency',
    payload: { id: 'ctg_2', kind: 'psionic', spellName: 'Time Hop', spellLevel: 3, casterLevel: 12, triggerText: 'If paralyzed' }
  });
  check(Store.getDoc().spellcasting.contingencies.length === 1 && Store.getDoc().spellcasting.contingencies[0].id === 'ctg_2', 'E6.3: Second Contingency dispels/replaces first under transparency');

  Store.dispatch({ type: 'hud/longRest', payload: { isFullHeal: true, runMorningRoutine: false } });
  check(Store.getDoc().spellcasting.contingencies.length === 1 && Store.getDoc().spellcasting.contingencies[0].daysRemaining === 11, 'E6.3: Contingency survives Long Rest and decrements daysRemaining (12 -> 11)');

  // Spend all actions first, then trigger Contingency — must succeed with zero action economy check!
  Store.getDoc().tactical.spentActions = { standard: true, move: true, swift: true, immediate: true };
  Store.dispatch({ type: 'spells/triggerContingency', payload: { id: 'ctg_2' } });
  check(Store.getLastOutcome().status === 'contingency_triggered' && Store.getDoc().spellcasting.contingencies.length === 0, 'E6.3: Contingency triggers with NO action required even when all actions are spent');

  // Craft Contingent Spell persists across Long Rest
  Store.dispatch({
    type: 'spells/addContingency',
    payload: { id: 'ctg_craft_1', kind: 'crafted', spellName: 'Heal', spellLevel: 6, casterLevel: 11, triggerText: 'If HP <= 0' }
  });
  Store.dispatch({ type: 'hud/longRest', payload: { isFullHeal: true, runMorningRoutine: false } });
  check(Store.getDoc().spellcasting.contingencies.some(c => c.id === 'ctg_craft_1'), 'E6.3: Crafted Contingent Spell persists across Long Rests without day decay');

  // Claude Code P1 regression: Short Rest resets round -> 1 and must rebase surviving combatTimers against prevRound
  Store.replaceDoc({
    name: 'Mialee',
    level: 12,
    hp: { current: 40, max: 60, temp: 0 },
    tactical: { round: 15 },
    encounterRound: 15,
    buffs: [],
    combatTimers: []
  });
  Store.dispatch({
    type: 'combat/addTimer',
    payload: { id: 'tmr_perm_hot', name: 'Fast Healing 3', kind: 'periodic', intervalRounds: 1, durationRounds: null, hpEffect: 'heal', formula: '3' }
  });
  Store.dispatch({
    type: 'combat/addTimer',
    payload: { id: 'tmr_long_sust', name: 'Call Lightning', kind: 'sustained', durationRounds: 200 }
  });
  Store.dispatch({
    type: 'combat/addTimer',
    payload: { id: 'tmr_short_dbf', name: 'Delayed Blast Fireball', kind: 'delayed', durationRounds: 5, formula: '10d6' }
  });
  Store.dispatch({ type: 'hud/shortRest', payload: { minutes: 10 } }); // 100 rounds
  const srOut = Store.getLastOutcome();
  const permHotAfter = Store.getDoc().combatTimers.find(t => t.id === 'tmr_perm_hot');
  const longSustAfter = Store.getDoc().combatTimers.find(t => t.id === 'tmr_long_sust');
  check(permHotAfter && permHotAfter.nextTickRound === 2, 'E6 P1 (Claude Code): Permanent HoT added on round 15 rebases nextTickRound to 2 after Short Rest');
  check(longSustAfter && longSustAfter.endRound === 101, 'E6 P1 (Claude Code): 200-round timer after 100-round Short Rest rebases endRound to 101 (100 rounds left)');
  check(!Store.getDoc().combatTimers.some(t => t.id === 'tmr_short_dbf') && Array.isArray(srOut.e6TimerTriggers) && srOut.e6TimerTriggers.some(t => t.id === 'tmr_short_dbf'), 'E6 P1 (Claude Code): Delayed timer expiring during Short Rest records detonation trigger');
  Store.dispatch({ type: 'combat/advanceRound' });
  check(Store.getDoc().hp.current === 43, 'E6 P1 (Claude Code): Rebased permanent HoT ticks immediately on Round 2 after Short Rest (40 -> 43)');

  // --- DM Parallel Round Sync & EndEncounter Timer Rebase Tests ---
  Store.replaceDoc(Object.assign(makeTestChar(), {
    hp: { current: 50, max: 50, temp: 0 },
    tactical: { round: 6, encounterEpoch: 1 },
    encounterRound: 6,
    combatTimers: [
      { id: 'tmr_rebase', name: 'Haste Aura', kind: 'sustained', endRound: 8 },
      { id: 'tmr_expired', name: 'Old Grease', kind: 'sustained', endRound: 5 }
    ],
    buffs: [
      { id: 'b_bless', name: 'Bless', active: true, durationRounds: 4, rounds: 4, effects: [] }
    ]
  }), { skipHistory: true, persist: false });
  Store.dispatch({ type: 'combat/endEncounter', payload: { epoch: 2 } });
  const eeOut1 = Store.getLastOutcome();
  const rebasedTimer = (Store.getDoc().combatTimers || []).find(t => t.id === 'tmr_rebase');
  check(eeOut1 && eeOut1.status === 'encounter_ended' && Store.getDoc().tactical.round === 1, 'RoundSync: endEncounter resets round to 1 and sets epoch 2');
  check(rebasedTimer && rebasedTimer.endRound === 3, 'RoundSync: endEncounter at Rd 6 rebases endRound 8 timer to 3 (was bugged when prevRound read after round=1)');
  check(!(Store.getDoc().combatTimers || []).some(t => t.id === 'tmr_expired'), 'RoundSync: endEncounter expires timer with endRound 5 when prevRound was 6');

  // Epoch idempotency guard on endEncounter + stale epoch guard on advanceToRoundOnDoc
  Store.dispatch({ type: 'combat/endEncounter', payload: { epoch: 2 } });
  check(Store.getLastOutcome()?.status === 'already_ended', 'RoundSync: repeating endEncounter with same epoch is idempotent');
  Store.dispatch({ type: 'combat/advanceRound', payload: { targetRound: 3, epoch: 1 } });
  check(Store.getLastOutcome()?.status === 'stale_epoch' && Store.getDoc().tactical.round === 1, 'RoundSync: stale epoch advanceToRound is ignored');

  // Idempotent targetRound when char is already at or past target
  Store.dispatch({ type: 'combat/advanceRound', payload: { targetRound: 3, epoch: 2 } }); // 1 -> 3 (2 steps, Bless 4 -> 2)
  check(Store.getLastOutcome()?.stepsApplied === 2 && Store.getDoc().tactical.round === 3 && Store.getDoc().buffs[0].durationRounds === 2, 'RoundSync: targetRound 3 from Rd 1 ticks 2 steps (Bless 4 -> 2)');
  Store.dispatch({ type: 'combat/advanceRound', payload: { targetRound: 3, epoch: 2 } }); // already Rd 3
  check(Store.getLastOutcome()?.stepsApplied === 0 && Store.getLastOutcome()?.status === 'already_at_round' && Store.getDoc().buffs[0].durationRounds === 2, 'RoundSync: idempotent targetRound 3 at Rd 3 does not double-tick buff');

  // Snap mode & direct RuleEngine.combatRound round-trip (Hub offline path parity)
  const snapDoc = Object.assign(makeTestChar(), { tactical: { round: 1 }, encounterRound: 1, buffs: [{ id: 'b_haste', name: 'Haste', active: true, durationRounds: 5, rounds: 5 }] });
  const snapRes = ctx.RuleEngine.combatRound.advanceToRoundOnDoc(snapDoc, 5, { mode: 'snap', epoch: 3 });
  check(snapRes.status === 'round_snapped' && snapDoc.tactical.round === 5 && snapDoc.buffs[0].durationRounds === 5, 'RoundSync: snap mode aligns round to 5 without decrementing buff duration');

  const offDoc = Object.assign(makeTestChar(), { hp: { current: 50, max: 50, temp: 0 }, tactical: { round: 2 }, encounterRound: 2, buffs: [{ id: 'b_shield', name: 'Shield', active: true, durationRounds: 4, rounds: 4 }] });
  const offRes = ctx.RuleEngine.combatRound.advanceToRoundOnDoc(offDoc, 4, { epoch: 2 });
  check(offRes.status === 'round_advanced' && offRes.stepsApplied === 2 && offDoc.tactical.round === 4 && offDoc.buffs[0].durationRounds === 2, 'RoundSync: RuleEngine.combatRound direct offline path matches CharStore math');

  const elapsedMs = Date.now() - startMs;
  if (failures.length > 0) {
    throw new Error(`CharStore Test Gate failed (${failures.length} failure(s)):\n  - ${failures.join('\n  - ')}`);
  }
  return { passed, elapsedMs };
}

module.exports = { runCharStoreTests };

if (require.main === module) {
  try {
    const res = runCharStoreTests();
    console.log(`✅ CharStore Test Gate: ${res.passed}/${res.passed} checks passed in ${res.elapsedMs}ms.`);
  } catch (err) {
    console.error(`❌ ${err.message}`);
    process.exit(1);
  }
}
