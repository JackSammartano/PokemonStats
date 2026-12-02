import assert from 'node:assert/strict'
import { test } from 'node:test'
import { REGULATION_ROSTER, REGULATION_MEGA_EVOLUTIONS as MEGA_EVOLUTIONS } from './regulation.js'
import { getMegaAction, toggleMegaEvolution } from './megaEvolution.js'
import { createTeamWorkspace, getWorkspaceBuild, readTeamWorkspace, updateWorkspaceBuild } from './teamWorkspace.js'

const byId = new Map(REGULATION_ROSTER.map((entry) => [entry.showdownId, entry]))
const megaId = byId.has('garchompmegaz') ? 'garchompmegaz' : 'garchompmega'
const megaName = byId.get(megaId).displayName
const megaItem = MEGA_EVOLUTIONS.find((entry) => entry.megaId === megaId).itemId
const nameOf = (id) => byId.get(id).displayName
const workspaceFor = (id, item, side = 'attacker') => {
  const name = nameOf(id)
  const workspace = createTeamWorkspace()
  workspace.teams[side] = [name, 'Ditto']
  workspace.builds[`${side}:${name}`] = { item, nature: 'jolly', ability: id === 'garchomp' ? 'rough-skin' : '', abilityName: 'Rough Skin', gender: 'F', level: 50, sps: { hp: 10, spe: 32 }, boosts: { spe: 1 }, burned: true }
  workspace.moveSets[`${side}:${name}`] = ['earthquake', 'dragon-claw', '', 'protect']
  return workspace
}

test('every verified Mega has a correct stone action and a return to its exact base', () => {
  const megaIds = MEGA_EVOLUTIONS.map(({ megaId }) => megaId)
  assert.deepEqual(new Set(megaIds), new Set(REGULATION_ROSTER.filter(({ category }) => category === 'mega').map(({ showdownId }) => showdownId)))
  for (const link of MEGA_EVOLUTIONS) {
    assert.equal(getMegaAction(byId.get(link.baseId), { item: link.itemId }).targetId, link.megaId)
    const mega = byId.get(link.megaId)
    const multipleOrigins = MEGA_EVOLUTIONS.some(({ megaId, baseId }) => megaId === link.megaId && baseId !== link.baseId)
    assert.equal(getMegaAction(mega, { item: '' })?.targetId ?? null, multipleOrigins ? null : link.baseId)
    assert.equal(getMegaAction(mega, { megaBaseId: link.baseId }).targetId, link.baseId)
    const initial = workspaceFor(link.baseId, link.itemId)
    const evolved = toggleMegaEvolution(initial, 'attacker', nameOf(link.baseId))
    assert.equal(evolved.teams.attacker[0], nameOf(link.megaId))
    assert.equal(toggleMegaEvolution(evolved, 'attacker', nameOf(link.megaId)).teams.attacker[0], nameOf(link.baseId))
  }
})

test('stone selects the exact X/Y/Z form and does not work on unrelated Pokemon', () => {
  assert.equal(getMegaAction(byId.get('charizard'), { item: 'charizardite-x' }).targetId, 'charizardmegax')
  assert.equal(getMegaAction(byId.get('charizard'), { item: 'charizardite-y' }).targetId, 'charizardmegay')
  assert.equal(getMegaAction(byId.get('garchomp'), { item: 'garchompite' }).targetId, 'garchompmega')
  assert.equal(getMegaAction(byId.get('garchomp'), { item: 'garchompite-z' })?.targetId ?? null, byId.has('garchompmegaz') ? 'garchompmegaz' : null)
  assert.equal(getMegaAction(byId.get('garchomp'), { item: 'charizardite-x' }), null)
  assert.equal(getMegaAction(byId.get('garchomp'), { item: 'leftovers' }), null)
  assert.equal(getMegaAction(byId.get('ditto'), { item: 'garchompite-z' }), null)
})

test('shared Meowstic stone preserves gender-specific form and Floette preserves Eternal base', () => {
  assert.equal(getMegaAction(byId.get('meowstic'), { item: 'meowsticite' }).targetId, 'meowsticmmega')
  assert.equal(getMegaAction(byId.get('meowsticf'), { item: 'meowsticite' }).targetId, 'meowsticfmega')
  assert.equal(getMegaAction(byId.get('meowsticfmega'), {}).targetId, 'meowsticf')
  assert.equal(getMegaAction(byId.get('floettemega'), {}).targetId, 'floetteeternal')
})

test('Mega round trip preserves slot, current build edits and all four moves while restoring base ability', () => {
  const initial = workspaceFor('garchomp', megaItem)
  const snapshot = structuredClone(initial)
  const mega = toggleMegaEvolution(initial, 'attacker', 'Garchomp')
  assert.deepEqual(initial, snapshot)
  assert.deepEqual(mega.teams.attacker, [megaName, 'Ditto'])
  const build = getWorkspaceBuild(mega.builds, 'attacker', megaName)
  assert.equal(build.ability, megaId === 'garchompmegaz' ? 'levitate' : 'sand-force')
  assert.equal(build.item, megaItem)
  assert.equal(build.sps.spe, 32)
  assert.equal(build.boosts.spe, 1)
  assert.equal(build.burned, true)
  assert.equal(build.gender, 'F')
  assert.deepEqual(mega.moveSets[`attacker:${megaName}`], ['earthquake', 'dragon-claw', '', 'protect'])
  const edited = { ...mega, builds: updateWorkspaceBuild(mega.builds, 'attacker', megaName, { nature: 'timid', sps: { spe: 31 } }), moveSets: { ...mega.moveSets, [`attacker:${megaName}`]: ['draco-meteor', 'dragon-pulse', '', 'protect'] } }
  const restored = readTeamWorkspace({ getItem: () => JSON.stringify(edited) })
  const base = toggleMegaEvolution(restored, 'attacker', megaName)
  assert.deepEqual(base.teams.attacker, ['Garchomp', 'Ditto'])
  const baseBuild = getWorkspaceBuild(base.builds, 'attacker', 'Garchomp')
  assert.equal(baseBuild.ability, 'rough-skin')
  assert.equal(baseBuild.nature, 'timid')
  assert.equal(baseBuild.sps.spe, 31)
  assert.deepEqual(base.moveSets['attacker:Garchomp'], edited.moveSets[`attacker:${megaName}`])
})

test('opponent changes are isolated and duplicate destinations cannot merge two members', () => {
  const initial = workspaceFor('garchomp', megaItem, 'defender')
  initial.teams.attacker = ['Garchomp']
  const next = toggleMegaEvolution(initial, 'defender', 'Garchomp')
  assert.deepEqual(next.teams.attacker, ['Garchomp'])
  assert.deepEqual(next.teams.defender, [megaName, 'Ditto'])
  const duplicate = workspaceFor('garchomp', megaItem)
  duplicate.teams.attacker.push(megaName)
  assert.equal(getMegaAction(byId.get('garchomp'), { item: megaItem }, duplicate.teams.attacker).disabled, true)
  assert.equal(toggleMegaEvolution(duplicate, 'attacker', 'Garchomp'), duplicate)
  assert.equal(toggleMegaEvolution(duplicate, 'attacker', megaName), duplicate)
  assert.equal(toggleMegaEvolution(initial, 'attacker', 'Ditto'), initial)
})

test('an imported Mega can revert without a previously saved base build', () => {
  const initial = workspaceFor(megaId, megaItem)
  const reverted = toggleMegaEvolution(initial, 'attacker', megaName)
  assert.equal(getWorkspaceBuild(reverted.builds, 'attacker', 'Garchomp').ability, 'sand-veil')
  assert.equal(reverted.teams.attacker[0], 'Garchomp')
})
