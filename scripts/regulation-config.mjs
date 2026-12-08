import { readFile } from 'node:fs/promises'
import { getRegulationHistory } from '../src/lib/regulationHistory.js'

export const root = new URL('../', import.meta.url)
export const configPath = new URL('config/regulations.json', root)

export async function readRegulationConfig(id) {
  const config = JSON.parse(await readFile(configPath, 'utf8'))
  const selected = id ?? config.active
  const regulation = config.regulations[selected]
  if (!/^[a-z][a-z0-9-]*$/.test(selected) || !regulation) throw new Error(`Unknown regulation: ${selected}`)
  for (const regulationId of Object.keys(config.regulations)) getRegulationHistory(config.regulations, regulationId)
  if (!/^[a-f0-9]{40}$/.test(regulation.commit)) throw new Error('A full pinned Showdown commit is required')
  if (regulation.mechanics !== 'champions') throw new Error(`Unsupported mechanics: ${regulation.mechanics}`)
  for (const mod of [...regulation.parents, regulation.mod]) {
    if (!/^[a-z0-9]+$/.test(mod)) throw new Error(`Invalid mod: ${mod}`)
  }
  if (!Array.isArray(regulation.excludedTags)) throw new Error('Explicit excludedTags are required')
  if (regulation.requireModLearnsets !== undefined && (!Array.isArray(regulation.requireModLearnsets)
    || regulation.requireModLearnsets.some((id) => typeof id !== 'string' || !/^[a-z0-9]+$/.test(id))
    || new Set(regulation.requireModLearnsets).size !== regulation.requireModLearnsets.length)) throw new Error('Invalid requireModLearnsets')
  const gameRegulation = { id: selected, ...regulation }
  // History is used for navigation and is independent of the Showdown snapshot.
  delete gameRegulation.previousRegulation
  return { config, regulation: gameRegulation }
}
