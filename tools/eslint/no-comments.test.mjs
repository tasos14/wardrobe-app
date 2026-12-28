import { ESLint, RuleTester } from 'eslint';
import tseslint from 'typescript-eslint';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { noComments } from './no-comments.mjs';

RuleTester.describe = describe;
RuleTester.it = it;

const ruleTester = new RuleTester({
  languageOptions: {
    parser: tseslint.parser,
    parserOptions: { ecmaFeatures: { jsx: true } },
  },
});

const environment = (runner) => `@${runner}-environment`;

const reported = (messageId) => [{ messageId }];

ruleTester.run('no-comments', noComments, {
  valid: [
    'const a = 1;',
    "const url = 'https://example.com/path';",
    "const text = '// not a comment';",
    "const text = '/* not a comment */';",
    'const text = `// ${"/** nor this */"}`;',
    'const pattern = /\\/\\*.*\\*\\//;',
    { code: 'const a = <p>// shown as text</p>;', filename: 'a.tsx' },
    { code: 'const a = <a href="https://example.com">x</a>;', filename: 'a.tsx' },
    '#!/usr/bin/env node\nconst a = 1;',
    "// @ts-expect-error\nconst a: number = 'x';",
    "// @ts-expect-error: the library types are wrong\nconst a: number = 'x';",
    "/* @ts-expect-error */\nconst a: number = 'x';",
    { code: 'const a = <p>\n{/* @ts-expect-error */}\n<b x={1} />\n</p>;', filename: 'a.tsx' },
    '/// <reference types="node" />',
    '/// <reference path="./types.d.ts" />',
    '/// <reference lib="dom" />',
    `// ${environment('vitest')} jsdom`,
    `/**\n * ${environment('vitest')} jsdom\n */`,
    `// ${environment('jest')} node`,
    `/** ${environment('jest')} jsdom */`,
    { code: '// anything', filename: 'expo-env.d.ts' },
    { code: '// anything', filename: 'apps/mobile/.expo/types/router.d.ts' },
    { code: '// anything', filename: 'apps/api/dist/server.js' },
    { code: '// anything', filename: 'apps/mobile/android/build/bundle.js' },
    { code: '// anything', filename: 'apps/mobile/ios/build/bundle.js' },
    { code: '// anything', filename: 'packages/shared/src/schema.generated.ts' },
  ],
  invalid: [
    { code: '// a line comment', errors: reported('line') },
    { code: 'const a = 1; // trailing', errors: reported('line') },
    { code: '/* a block comment */', errors: reported('block') },
    { code: 'const a = /* inline */ 1;', errors: reported('block') },
    { code: '/** a doc comment */\nconst a = 1;', errors: reported('doc') },
    { code: 'const a = <p>{/* jsx */}</p>;', filename: 'a.tsx', errors: reported('jsx') },
    { code: 'const a = <p>{\n// jsx\n}</p>;', filename: 'a.tsx', errors: reported('jsx') },
    { code: 'const a = <p>{1 /* jsx */}</p>;', filename: 'a.tsx', errors: reported('jsx') },
    { code: '// eslint-disable-next-line\nconst a = 1;', errors: reported('line') },
    { code: '// @ts-ignore\nconst a = 1;', errors: reported('line') },
    { code: '// @ts-nocheck', errors: reported('line') },
    { code: '// see @ts-expect-error', errors: reported('line') },
    { code: '// @ts-expect-errors', errors: reported('line') },
    { code: '/*\n@ts-expect-error\nextra prose\n*/', errors: reported('block') },
    {
      code: `/** ${environment('jest')} jsdom\n * extra prose\n */`,
      errors: reported('doc'),
    },
    { code: '// <reference types="node" />', errors: reported('line') },
    { code: '/// <reference types="node" /> and prose', errors: reported('line') },
    { code: '// anything', filename: 'apps/api/src/generated.ts', errors: reported('line') },
    { code: '// anything', filename: 'apps/api/src/distance.ts', errors: reported('line') },
  ],
});

const root = fileURLToPath(new URL('../..', import.meta.url));

const lint = async (code, filePath) => {
  const eslint = new ESLint({ cwd: root });
  const [result] = await eslint.lintText(code, { filePath });
  return result.messages.filter((message) => message.ruleId === 'local/no-comments');
};

describe('repository ESLint configuration', () => {
  it.each([
    'apps/api/src/a.ts',
    'apps/api/src/a.test.ts',
    'apps/api/vitest.config.ts',
    'apps/mobile/src/app/a.tsx',
    'apps/mobile/src/__tests__/a-test.tsx',
    'apps/mobile/babel.config.js',
    'apps/mobile/jest.config.cjs',
    'packages/shared/src/a.ts',
    'tools/eslint/a.mjs',
    'eslint.config.mjs',
  ])('reports comments as errors in %s', async (filePath) => {
    const messages = await lint('// a comment\n', filePath);
    expect(messages.map((message) => message.severity)).toEqual([2]);
  });

  it.each([
    '/* eslint-disable */\n// a comment\n',
    '/* eslint-disable local/no-comments */\n// a comment\n',
    '/* eslint local/no-comments: off */\n// a comment\n',
    'const a = 1; // eslint-disable-line\n',
    '// eslint-disable-next-line local/no-comments\nconst a = 1; // a comment\n',
  ])('ignores inline configuration in %j', async (code) => {
    const messages = await lint(code, 'apps/api/src/a.ts');
    expect(messages.length).toBeGreaterThan(0);
  });
});
