export function getRegulationHistory(regulations, activeId) {
  const history = []
  const seen = new Set([activeId])
  const active = regulations[activeId]
  let current = active

  while (current?.previousRegulation !== undefined) {
    const previousId = current.previousRegulation
    if (typeof previousId !== 'string' || !Object.hasOwn(regulations, previousId) || seen.has(previousId)) {
      throw new Error(`Invalid previous regulation: ${previousId} in history for ${activeId}`)
    }
    current = regulations[previousId]
    if (current?.mechanics !== active.mechanics) {
      throw new Error(`Incompatible previous regulation: ${previousId} in history for ${activeId}`)
    }
    seen.add(previousId)
    history.push(current)
  }

  return history
}
