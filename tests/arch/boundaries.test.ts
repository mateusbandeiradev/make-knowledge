import { describe, expect, it } from 'vitest'
import {
  exportedValueNames,
  identifiersOf,
  importsOf,
  productionFiles,
  propertyAccessesOf,
  resolveRelative,
  sourceFiles,
  type ImportRecord,
} from './support/imports.ts'

type Rule = {
  name: string
  files: () => string[]
  violationsIn: (file: string) => string[]
}

const importViolations =
  (isForbidden: (record: ImportRecord, file: string) => boolean) => (file: string) =>
    importsOf(file)
      .filter((record) => isForbidden(record, file))
      .map((record) => `import '${record.source}'`)

const isPackage = (source: string, name: string) => source === name || source.startsWith(`${name}/`)

const resolvesInto = (file: string, source: string, directory: string) =>
  resolveRelative(file, source)?.startsWith(directory) ?? false

const under = (prefixes: string[]) => (file: string) =>
  prefixes.some((prefix) => file.startsWith(prefix))

// Files allowed to read process.env: configuration loading and process entry points.
const readsEnvironmentByDesign = under([
  'packages/core/src/config/',
  'packages/core/src/db/run-migrations.ts',
  'apps/api/src/index.ts',
  'apps/api/src/cli/',
])

const databaseValueNames = new Set(sourceFiles('packages/core/src/db').flatMap(exportedValueNames))

const rules = {
  coreDoesNotImportApps: {
    name: 'packages/core does not import from apps',
    files: () => sourceFiles('packages/core/src'),
    violationsIn: importViolations(
      ({ source }, file) =>
        /^@make-knowledge\/(api|worker|web)(\/|$)/.test(source) ||
        resolvesInto(file, source, 'apps/'),
    ),
  },
  noValueImportFromApi: {
    name: 'no production code imports values from the api app',
    files: () => productionFiles().filter((file) => !file.startsWith('apps/api/')),
    violationsIn: importViolations(
      ({ source, typeOnly }, file) =>
        !typeOnly &&
        (isPackage(source, '@make-knowledge/api') || resolvesInto(file, source, 'apps/api/')),
    ),
  },
  domainDoesNotImportHono: {
    name: 'domain services, schemas and ports do not import hono',
    files: () =>
      ['services', 'schemas', 'ports'].flatMap((folder) =>
        sourceFiles(`packages/core/src/${folder}`),
      ),
    violationsIn: importViolations(
      ({ source }) => isPackage(source, 'hono') || source.startsWith('@hono/'),
    ),
  },
  schemasImportOnlyZod: {
    name: 'schemas import only zod and other schemas',
    files: () => sourceFiles('packages/core/src/schemas'),
    violationsIn: importViolations(
      ({ source }, file) =>
        !isPackage(source, 'zod') && !resolvesInto(file, source, 'packages/core/src/schemas/'),
    ),
  },
  routesDoNotImportDatabase: {
    name: 'routes do not import the database client or schema',
    files: () => sourceFiles('apps/api/src/routes'),
    violationsIn: importViolations(
      ({ source, typeOnly, names }, file) =>
        isPackage(source, 'drizzle-orm') ||
        isPackage(source, 'pg') ||
        resolvesInto(file, source, 'packages/core/src/db/') ||
        (!typeOnly &&
          source === '@make-knowledge/core' &&
          names.some((name) => databaseValueNames.has(name))),
    ),
  },
  productionDoesNotImportTesting: {
    name: 'production code does not import the testing entry point or vitest',
    files: () => productionFiles().filter((file) => !file.startsWith('packages/core/src/testing/')),
    violationsIn: importViolations(
      ({ source }, file) =>
        isPackage(source, '@make-knowledge/core/testing') ||
        isPackage(source, 'vitest') ||
        resolvesInto(file, source, 'packages/core/src/testing/'),
    ),
  },
  cryptoOnlyInAdapters: {
    name: 'otpauth and crypto.argon2 appear only inside adapters',
    files: () =>
      productionFiles().filter((file) => !file.startsWith('packages/core/src/adapters/')),
    violationsIn: (file) => [
      ...importViolations(
        ({ source, names }) =>
          isPackage(source, 'otpauth') ||
          ((source === 'node:crypto' || source === 'crypto') &&
            names.some((name) => name === 'argon2' || name === 'argon2Sync')),
      )(file),
      ...propertyAccessesOf(file)
        .filter((access) => /\.argon2(Sync)?$/.test(access))
        .map((access) => `uses '${access}'`),
    ],
  },
  noArgon2Sync: {
    name: 'production code never calls argon2Sync',
    files: productionFiles,
    violationsIn: (file) =>
      identifiersOf(file).includes('argon2Sync') ? ["uses 'argon2Sync'"] : [],
  },
  environmentReadInConfigOnly: {
    name: 'process.env is read only in config, entry points and tool configuration',
    files: () => productionFiles().filter((file) => !readsEnvironmentByDesign(file)),
    violationsIn: (file) =>
      propertyAccessesOf(file)
        .filter((access) => access === 'process.env')
        .map((access) => `reads '${access}'`),
  },
} satisfies Record<string, Rule>

/** One line per violation: the file, what it does and the rule it breaks. */
function violationsOf(rule: Rule): string[] {
  return rule
    .files()
    .flatMap((file) => rule.violationsIn(file).map((what) => `${file}: ${what} -- ${rule.name}`))
}

describe('architecture boundaries', () => {
  it('packages/core does not import from apps', () => {
    expect(violationsOf(rules.coreDoesNotImportApps)).toEqual([])
  })

  it('no production code imports values from the api app', () => {
    expect(violationsOf(rules.noValueImportFromApi)).toEqual([])
  })

  it('domain services, schemas and ports do not import hono', () => {
    expect(violationsOf(rules.domainDoesNotImportHono)).toEqual([])
  })

  it('schemas import only zod and other schemas', () => {
    expect(violationsOf(rules.schemasImportOnlyZod)).toEqual([])
  })

  it('routes do not import the database client or schema', () => {
    expect(violationsOf(rules.routesDoNotImportDatabase)).toEqual([])
  })

  it('production code does not import the testing entry point or vitest', () => {
    expect(violationsOf(rules.productionDoesNotImportTesting)).toEqual([])
  })

  it('otpauth and crypto.argon2 appear only inside adapters', () => {
    expect(violationsOf(rules.cryptoOnlyInAdapters)).toEqual([])
  })

  it('production code never calls argon2Sync', () => {
    expect(violationsOf(rules.noArgon2Sync)).toEqual([])
  })

  it('process.env is read only in config, entry points and tool configuration', () => {
    expect(violationsOf(rules.environmentReadInConfigOnly)).toEqual([])
  })

  it('every rule examines at least one file', () => {
    const empty = Object.values(rules)
      .filter((rule) => rule.files().length === 0)
      .map((rule) => rule.name)

    expect(empty).toEqual([])
    expect(databaseValueNames.size).toBeGreaterThan(0)
  })
})
