import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import test from 'node:test'
import md from '../src/data/regulations/md.js'
import mc from '../src/data/regulations/mc.js'
import verified from './data/verified-learnsets-md.json' with { type: 'json' }

// Load the candidate through the production modules without changing the configured regulation.
registerHooks({
  resolve(specifier, context, nextResolve) {
    const source = specifier.endsWith('/activeRegulation.js') ? specifier.replace('/activeRegulation.js', '/regulations/md.js') : specifier
    return nextResolve(source, context)
  },
})

const { parseShowdownTeam } = await import('../src/lib/showdownImport.js')
const { calculateChampionsDamage } = await import('../src/lib/damage/championsDamage.js')
const { CHAMPIONS_MOVES } = await import('../src/lib/damage/championsData.js')
const { calculateMoveRows, createDamageBuild, createOptimizerContext } = await import('../src/lib/damage/championsMatchup.js')
const { getOptimizerBaseline, getOptimizerStatDependencies } = await import('../src/lib/damage/championsOptimizer.js')
const { getCoverage } = await import('./check-regulation.mjs')

const names = { hp: 'hp', atk: 'attack', def: 'defense', spa: 'special-attack', spd: 'special-defense', spe: 'speed' }
function catalogPokemon(id) {
  const species = md.roster.find(({ showdownId }) => showdownId === id)
  return { ...species, stats: Object.entries(species.baseStats).map(([stat, value]) => ({ name: names[stat], value })) }
}

const stats = { hp: 200, atk: 100, def: 100, spa: 100, spd: 100, spe: 100 }
const combatant = (options = {}) => ({ stats, types: ['normal'], ...options })
const calculate = (move, attacker, defender, field = {}) => calculateChampionsDamage({
  move: CHAMPIONS_MOVES[move], attacker: combatant(attacker), defender: combatant(defender), field,
})

test('M-D Showdown imports resolve Battle Bond and preserve ordinary Greninja', () => {
  const bond = parseShowdownTeam('Nickname (Greninja) (M) @ Greninjite\nAbility: Battle Bond\n- Protect')
  assert.equal(bond.members[0].name, 'Greninja Bond')
  assert.equal(bond.members[0].build.ability, 'battle-bond')
  assert.equal(bond.members[0].build.gender, 'M')
  assert.equal(parseShowdownTeam('Greninja\nAbility: Protean').members[0].name, 'Greninja')
  assert.equal(parseShowdownTeam('Greninja-Bond').members[0].build.ability, 'battle-bond')
  assert.throws(() => parseShowdownTeam('Greninja-Bond\nAbility: Protean'), /soltanto Battle Bond/)
})

test('M-D Rock Slide uses matching mechanical and displayed flinch odds', () => {
  assert.equal(md.moves['rock-slide'].secondaries[0].chance, 20)
  assert.match(md.moves['rock-slide'].presentation.shortDesc, /^20% chance/)
})

test('M-D reproduces the pinned server validator results for both forms', () => {
  const { unverifiedLearnsets, missingMoves, unclassifiedAbilities, changedAbilities, unclassifiedItems, changedItems } = getCoverage(md)
  assert.equal(verified.commit, md.source.commit)
  assert.equal(verified.format, md.source.format)
  assert.deepEqual(unverifiedLearnsets, [])
  assert.deepEqual([...missingMoves, ...unclassifiedAbilities, ...changedAbilities, ...unclassifiedItems, ...changedItems], [])
  for (const [id, accepted] of Object.entries(verified.learnsets)) {
    assert.deepEqual(md.learnsets[id].map((move) => move.replaceAll('-', '')).sort(), accepted)
  }
  assert.deepEqual(md.learnsets.tatsugiristretchymega, md.learnsets.tatsugiristretchy)
  assert.ok(md.learnsets.tatsugiri.includes('triple-axel'))
  assert.ok(!md.learnsets.tatsugiristretchy.includes('triple-axel'))
  assert.ok(md.learnsets.greninjabond.includes('counter') && md.learnsets.greninjabond.includes('pound'))
  for (const move of ['dive', 'flip-turn', 'skitter-smack']) {
    assert.ok(md.learnsets.greninja.includes(move))
    assert.ok(!md.learnsets.greninjabond.includes(move))
  }
})

test('M-D contains all 34 Pokémon and move pairs announced for the December patch', () => {
  const additions = {
    'psych-up': ['alakazam', 'starmie', 'mrmime', 'mawile', 'altaria', 'castform', 'absol', 'roserade', 'weavile', 'rotom', 'rotomheat', 'rotomwash', 'rotomfrost', 'rotomfan', 'rotommow', 'liepard', 'musharna', 'audino', 'cofagrigus', 'slurpuff', 'drampa', 'annihilape'],
    'slack-off': ['emboar'], roost: ['beedrill', 'hydreigon'], tailwind: ['emolga'], 'wonder-room': ['umbreon'],
    'play-rough': ['vaporeon', 'jolteon', 'flareon', 'espeon', 'umbreon', 'leafeon', 'glaceon'],
  }
  for (const [move, species] of Object.entries(additions)) for (const id of species) {
    assert.ok(md.learnsets[id].includes(move), `${id} must learn ${move} in M-D`)
    assert.ok(!mc.learnsets[id].includes(move), `${id} must not learn ${move} in the historical M-C snapshot`)
  }
})

test('M-D HP-dependent attacks use the correct side and optimizer dependencies', () => {
  assert.equal(calculate('dragon-energy', { currentHp: 100 }, {}).move.basePower, 75)
  assert.equal(calculate('crush-grip', {}, { currentHp: 100 }).move.basePower, 60)
  assert.equal(calculate('crush-grip', {}, { currentHp: 1 }).move.basePower, 1)
  const attacker = catalogPokemon('regidrago'), defender = catalogPokemon('dondozo')
  const field = { gameType: 'Singles' }
  const attackingBuild = { ...createDamageBuild(), ability: 'dragon-s-maw', currentHp: 100 }
  const defendingBuild = createDamageBuild()
  const [row] = calculateMoveRows(attacker, defender, attackingBuild, defendingBuild, ['dragon-energy'], field)
  const context = createOptimizerContext(attacker, defender, attackingBuild, defendingBuild, row.move, field)
  assert.ok(getOptimizerStatDependencies(context).attacker.includes('hp'))
  assert.deepEqual(getOptimizerBaseline(context).damage, row.result.damage)
})

test('M-D Commander changes Order Up damage and excludes an unavailable Tatsugiri from the optimizer', () => {
  const attacker = catalogPokemon('dondozo'), defender = catalogPokemon('regigigas')
  const field = { gameType: 'Doubles' }
  const disabled = createDamageBuild()
  const enabled = { ...disabled, commanded: true }
  const [base] = calculateMoveRows(attacker, defender, disabled, disabled, ['order-up'], field)
  const [boosted] = calculateMoveRows(attacker, defender, enabled, disabled, ['order-up'], field)
  assert.ok(boosted.result.min > base.result.min)
  assert.deepEqual(boosted.result.effectiveAttacker.boosts, { atk: 2, def: 2, spa: 2, spd: 2, spe: 2, accuracy: 0, evasion: 0 })
  const context = createOptimizerContext(attacker, defender, enabled, disabled, boosted.move, field)
  assert.deepEqual(getOptimizerBaseline(context).damage, boosted.result.damage)

  const tatsugiri = catalogPokemon('tatsugiri')
  const commanding = { ...disabled, ability: 'commander', commanding: true }
  const [blocked] = calculateMoveRows(attacker, tatsugiri, disabled, commanding, ['order-up'], field)
  assert.match(blocked.reason, /Seleziona Dondozo/)
  assert.equal(createOptimizerContext(attacker, tatsugiri, disabled, commanding, boosted.move, field), null)
})

test('M-D Flash Fire persists on a matching Mega as a distinct scenario', () => {
  const mega = { showdownId: 'heatranmega', ability: 'water-compaction' }
  const target = { types: ['grass'] }
  const neutral = calculate('magma-storm', mega, target)
  assert.ok(calculate('magma-storm', { ...mega, fireBoost: true }, target).min > neutral.min)
  assert.equal(calculate('magma-storm', { ...mega, fireBoost: true, showdownId: 'dondozo' }, target).min, neutral.min)
})

test('M-D Stalwart bypasses Substitute and an eligible Storm Drain ally', () => {
  const target = { substituteActive: true }
  assert.equal(calculate('dragon-claw', {}, target).max, 0)
  assert.equal(calculate('dragon-claw', { ability: 'stalwart' }, target).max, calculate('dragon-claw', {}, {}).max)
  assert.ok(calculate('bullet-seed', { stats: { ...stats, atk: 250 } }, target).max > 0)
  const redirected = { gameType: 'Doubles', defenderSide: { isStormDrain: true } }
  assert.equal(calculate('liquidation', {}, {}, redirected).max, 0)
  assert.ok(calculate('liquidation', { ability: 'stalwart' }, {}, redirected).max > 0)
  assert.equal(calculate('liquidation', { ability: 'stalwart' }, { ability: 'storm-drain' }, redirected).max, 0)
})

test('M-D entry scenarios use Download, Costar and held-item effects explicitly', () => {
  const field = { gameType: 'Doubles' }
  const download = { ability: 'download', downloadStat: 'atk' }
  assert.throws(() => calculate('dragon-claw', { ability: 'download' }, {}, field), /Download/)
  const copied = calculate('dragon-claw', download, { item: 'mirror-herb' }, field)
  assert.equal(copied.effectiveAttacker.boosts.atk, 1)
  assert.equal(copied.effectiveDefender.boosts.atk, 1)
  assert.equal(copied.effectiveDefender.item, '')
  const costar = calculate('dragon-claw', { ability: 'costar', 'costar-atk': 3 }, { item: 'mirror-herb' }, field)
  assert.equal(costar.effectiveAttacker.boosts.atk, 3)
  assert.equal(costar.effectiveDefender.item, 'mirror-herb')
  const orb = calculate('dragon-claw', { ability: 'hyper-cutter', item: 'adrenaline-orb' }, { ability: 'intimidate' }, field)
  assert.equal(orb.effectiveAttacker.boosts.spe, 1)
  assert.equal(orb.effectiveAttacker.item, '')
})
