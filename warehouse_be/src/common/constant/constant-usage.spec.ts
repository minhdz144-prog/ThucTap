import { readdirSync, readFileSync } from 'fs';
import { relative, resolve } from 'path';
import * as ts from 'typescript';
import {
  ALLOCATION_STRATEGY,
  AUTH_STRATEGY,
  BARCODE_FORMAT,
  LEDGER_TRANSACTION_TYPE,
  LOCATION_PURPOSE,
  LOCATION_TYPE,
  MOVEMENT_DIRECTION,
  MOVEMENT_KIND,
  MOVEMENT_TYPE,
  PERMISSION_CODES,
  PRISMA_ERROR,
  REFERENCE_TYPE,
  RETURN_EVENT,
  RETURN_METADATA,
  ROLE_CODE,
  STATUS,
  SWAGGER_CONFIG,
  TOKEN_TYPE,
  VALIDATION_PATTERN,
  WAREHOUSE_SCOPE_MODE,
  ExpiryRiskFilter,
  ReturnDisposition,
  ShortageAction,
} from '.';

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = resolve(directory, entry.name);
    if (entry.isDirectory()) {
      return path === __dirname ? [] : sourceFiles(path);
    }
    return entry.isFile() && path.endsWith('.ts') && !path.endsWith('.spec.ts')
      ? [path]
      : [];
  });
}

describe('shared backend constants', () => {
  it('imports catalog values instead of redeclaring domain literals or enums', () => {
    const sourceRoot = resolve(__dirname, '../..');
    const catalog = new Set<string>([
      ...[
        STATUS,
        LOCATION_TYPE,
        LOCATION_PURPOSE,
        MOVEMENT_KIND,
        MOVEMENT_TYPE,
        MOVEMENT_DIRECTION,
        REFERENCE_TYPE,
        ROLE_CODE,
        BARCODE_FORMAT,
        ALLOCATION_STRATEGY,
        LEDGER_TRANSACTION_TYPE,
        RETURN_EVENT,
        TOKEN_TYPE,
        AUTH_STRATEGY,
        WAREHOUSE_SCOPE_MODE,
        PRISMA_ERROR,
        ExpiryRiskFilter,
        ReturnDisposition,
        ShortageAction,
      ].flatMap(Object.values),
      ...PERMISSION_CODES,
      RETURN_METADATA.KIND,
      SWAGGER_CONFIG.SECURITY_SCHEME,
    ]);
    const violations: string[] = [];
    for (const path of sourceFiles(sourceRoot)) {
      const ast = ts.createSourceFile(
        path,
        readFileSync(path, 'utf8'),
        ts.ScriptTarget.Latest,
        true,
      );
      const visit = (node: ts.Node) => {
        if (
          (ts.isStringLiteral(node) && catalog.has(node.text)) ||
          ts.isEnumDeclaration(node)
        ) {
          const line =
            ast.getLineAndCharacterOfPosition(node.getStart(ast)).line + 1;
          violations.push(
            `${relative(sourceRoot, path)}:${line}: ${node.getText(ast)}`,
          );
        }
        ts.forEachChild(node, visit);
      };
      visit(ast);
    }
    expect(violations).toEqual([]);
  });

  it('uses reusable validation patterns without stateful regex flags', () => {
    for (const pattern of Object.values(VALIDATION_PATTERN)) {
      expect(pattern.global).toBe(false);
      expect(pattern.sticky).toBe(false);
    }
  });
});
