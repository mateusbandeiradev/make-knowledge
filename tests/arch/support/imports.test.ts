import { describe, expect, it } from 'vitest'
import { importsOfSource } from './imports.ts'

describe('importsOfSource', () => {
  it('extracts static, type-only, re-export and dynamic imports', () => {
    const source = `
      import 'side-effect'
      import value from 'default-module'
      import * as everything from 'namespace-module'
      import { named, other as renamed } from 'named-module'
      import { type InlineType } from 'inline-type-module'
      import type { OnlyType } from 'type-module'
      import {
        multi,
        line,
      } from 'multi-line-module'
      export { reexported } from 're-export-module'
      export type { ReexportedType } from 'type-re-export-module'
      export * from 'star-module'
      const lazy = () => import('dynamic-module')
      // import { commented } from 'commented-module'
      const text = "import { fake } from 'string-module'"
    `

    const imports = importsOfSource(source, 'example.ts')

    expect(imports).toEqual([
      { source: 'side-effect', typeOnly: false, kind: 'import', names: [] },
      { source: 'default-module', typeOnly: false, kind: 'import', names: ['default'] },
      { source: 'namespace-module', typeOnly: false, kind: 'import', names: ['*'] },
      { source: 'named-module', typeOnly: false, kind: 'import', names: ['named', 'other'] },
      // An inline `type` still loads the module at run time under verbatimModuleSyntax.
      { source: 'inline-type-module', typeOnly: false, kind: 'import', names: ['InlineType'] },
      { source: 'type-module', typeOnly: true, kind: 'import', names: ['OnlyType'] },
      { source: 'multi-line-module', typeOnly: false, kind: 'import', names: ['multi', 'line'] },
      { source: 're-export-module', typeOnly: false, kind: 'export', names: ['reexported'] },
      {
        source: 'type-re-export-module',
        typeOnly: true,
        kind: 'export',
        names: ['ReexportedType'],
      },
      { source: 'star-module', typeOnly: false, kind: 'export', names: ['*'] },
      { source: 'dynamic-module', typeOnly: false, kind: 'dynamic', names: ['*'] },
    ])
  })
})
