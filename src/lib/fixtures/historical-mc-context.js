import { registerHooks } from 'node:module'

// Node runs each test file in isolation. Keep M-C provider cases independent
// of the regulation selected by the build being verified.
registerHooks({
  resolve(specifier, context, nextResolve) {
    const source = specifier.endsWith('/activeRegulation.js') ? specifier.replace('/activeRegulation.js', '/regulations/mc.js') : specifier
    return nextResolve(source, context)
  },
})
