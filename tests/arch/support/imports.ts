import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

export const repositoryRoot = resolve(fileURLToPath(new URL('../../../', import.meta.url)))

export type ImportRecord = {
  source: string
  // Only `import type` / `export type`: an inline `type` modifier still loads the module.
  typeOnly: boolean
  kind: 'import' | 'export' | 'dynamic'
  // Imported names; 'default' for a default import, '*' for a namespace or a dynamic import.
  names: string[]
}

const toPosix = (path: string) => path.split(sep).join('/')

/** Repository-relative paths of the TypeScript files under a repository-relative directory. */
export function sourceFiles(directory: string): string[] {
  const absolute = join(repositoryRoot, directory)
  if (!existsSync(absolute)) return []
  return readdirSync(absolute, { recursive: true, encoding: 'utf8' })
    .map((entry) => join(absolute, entry))
    .filter((path) => /\.tsx?$/.test(path) && !path.endsWith('.d.ts') && statSync(path).isFile())
    .map((path) => toPosix(relative(repositoryRoot, path)))
    .sort()
}

/** Production source files of every workspace package: each `apps/*\/src` and `packages/*\/src`. */
export function productionFiles(): string[] {
  return ['apps', 'packages'].flatMap((group) => {
    const groupPath = join(repositoryRoot, group)
    if (!existsSync(groupPath)) return []
    return readdirSync(groupPath).flatMap((name) => sourceFiles(`${group}/${name}/src`))
  })
}

function parse(text: string, fileName: string): ts.SourceFile {
  return ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
}

const readSource = (file: string) => parse(readFileSync(join(repositoryRoot, file), 'utf8'), file)

function namesOfImportClause(clause: ts.ImportClause | undefined): string[] {
  if (!clause) return []
  const names = clause.name ? ['default'] : []
  const bindings = clause.namedBindings
  if (bindings && ts.isNamespaceImport(bindings)) names.push('*')
  if (bindings && ts.isNamedImports(bindings)) {
    for (const element of bindings.elements) {
      names.push((element.propertyName ?? element.name).text)
    }
  }
  return names
}

function collectImports(sourceFile: ts.SourceFile): ImportRecord[] {
  const records: ImportRecord[] = []
  const visit = (node: ts.Node) => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      records.push({
        source: node.moduleSpecifier.text,
        typeOnly: node.importClause?.isTypeOnly ?? false,
        kind: 'import',
        names: namesOfImportClause(node.importClause),
      })
    } else if (
      ts.isExportDeclaration(node) &&
      node.moduleSpecifier &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      const clause = node.exportClause
      records.push({
        source: node.moduleSpecifier.text,
        typeOnly: node.isTypeOnly,
        kind: 'export',
        names:
          clause && ts.isNamedExports(clause)
            ? clause.elements.map((element) => (element.propertyName ?? element.name).text)
            : ['*'],
      })
    } else if (
      ts.isCallExpression(node) &&
      node.expression.kind === ts.SyntaxKind.ImportKeyword &&
      node.arguments[0] &&
      ts.isStringLiteralLike(node.arguments[0])
    ) {
      records.push({
        source: node.arguments[0].text,
        typeOnly: false,
        kind: 'dynamic',
        names: ['*'],
      })
    }
    ts.forEachChild(node, visit)
  }
  visit(sourceFile)
  return records
}

export function importsOfSource(text: string, fileName: string): ImportRecord[] {
  return collectImports(parse(text, fileName))
}

export function importsOf(file: string): ImportRecord[] {
  return collectImports(readSource(file))
}

/** Repository-relative target of a relative specifier, or null for a package specifier. */
export function resolveRelative(file: string, source: string): string | null {
  if (!source.startsWith('.')) return null
  return toPosix(relative(repositoryRoot, resolve(repositoryRoot, dirname(file), source)))
}

/** Property accesses written in the file, as `object.property` (e.g. `process.env`, `crypto.argon2`). */
export function propertyAccessesOf(file: string): string[] {
  const accesses: string[] = []
  const visit = (node: ts.Node) => {
    if (ts.isPropertyAccessExpression(node)) {
      accesses.push(`${node.expression.getText()}.${node.name.text}`)
    }
    ts.forEachChild(node, visit)
  }
  visit(readSource(file))
  return accesses
}

/** Every identifier written in the file. */
export function identifiersOf(file: string): string[] {
  const identifiers: string[] = []
  const visit = (node: ts.Node) => {
    if (ts.isIdentifier(node)) identifiers.push(node.text)
    ts.forEachChild(node, visit)
  }
  visit(readSource(file))
  return identifiers
}

/** Names a file exports as values (types are left out). */
export function exportedValueNames(file: string): string[] {
  const names: string[] = []
  for (const statement of readSource(file).statements) {
    const exported = ts.canHaveModifiers(statement)
      ? ts.getModifiers(statement)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)
      : false
    if (exported && ts.isVariableStatement(statement)) {
      for (const declaration of statement.declarationList.declarations) {
        if (ts.isIdentifier(declaration.name)) names.push(declaration.name.text)
      }
    } else if (
      exported &&
      (ts.isFunctionDeclaration(statement) || ts.isClassDeclaration(statement))
    ) {
      if (statement.name) names.push(statement.name.text)
    } else if (ts.isExportDeclaration(statement) && !statement.isTypeOnly) {
      const clause = statement.exportClause
      if (clause && ts.isNamedExports(clause)) {
        for (const element of clause.elements) {
          if (!element.isTypeOnly) names.push(element.name.text)
        }
      }
    }
  }
  return names
}
