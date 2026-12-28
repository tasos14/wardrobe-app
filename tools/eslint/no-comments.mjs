import path from 'node:path';

const generatedFiles = [
  /(^|\/)expo-env\.d\.ts$/,
  /\.generated\.[cm]?[jt]sx?$/,
  /(^|\/)\.expo\//,
  /(^|\/)dist\//,
  /^apps\/mobile\/(android|ios)\//,
];

const tsExpectError = /^\s*@ts-expect-error(?=$|\s|:)[^\n]*$/;
const testEnvironment = /^@(vitest|jest)-environment\s+[\w./-]+$/;
const tripleSlashReference = /^\/\s*<reference\s+(types|path|lib)=("[^"]*"|'[^']*')\s*\/>\s*$/;

const stripDocStars = (value) =>
  value
    .split('\n')
    .map((line) => line.replace(/^\s*\*?/, '').trim())
    .filter(Boolean)
    .join('\n');

const isAllowedDirective = ({ type, value }) =>
  tsExpectError.test(value) ||
  testEnvironment.test(stripDocStars(value)) ||
  (type === 'Line' && tripleSlashReference.test(value));

const isGenerated = ({ cwd, physicalFilename }) => {
  const relativePath = path.relative(cwd, physicalFilename).split(path.sep).join('/');
  return generatedFiles.some((pattern) => pattern.test(relativePath));
};

const isInsideJsxBraces = (sourceCode, comment) => {
  const node = sourceCode.getNodeByRangeIndex(comment.range[0]);
  return node?.type === 'JSXExpressionContainer' || node?.type === 'JSXEmptyExpression';
};

const kindOf = (sourceCode, comment) => {
  if (isInsideJsxBraces(sourceCode, comment)) return 'jsx';
  if (comment.type === 'Line') return 'line';
  return comment.value.startsWith('*') ? 'doc' : 'block';
};

export const noComments = {
  meta: {
    type: 'problem',
    docs: { description: 'Disallow code comments except tool directives' },
    schema: [],
    messages: {
      line: 'Line comments are not allowed.',
      block: 'Block comments are not allowed.',
      doc: 'Doc comments are not allowed.',
      jsx: 'JSX comments are not allowed.',
    },
  },
  create(context) {
    if (isGenerated(context)) return {};
    const { sourceCode } = context;
    return {
      Program() {
        for (const comment of sourceCode.getAllComments()) {
          if (comment.type === 'Shebang' || isAllowedDirective(comment)) continue;
          context.report({ loc: comment.loc, messageId: kindOf(sourceCode, comment) });
        }
      },
    };
  },
};
