// The source is parsed, not evaluated. Supported TSX is deliberately narrow.
// This validation is defence in depth for creator-owned/reviewed code, not an
// isolation guarantee for intentionally hostile JavaScript.
import ts from 'typescript';
import fs from 'node:fs';

const approvedImports = {
  react: new Set(['FC', 'CSSProperties', 'Fragment']),
  remotion: new Set(['AbsoluteFill', 'Sequence', 'useCurrentFrame', 'useVideoConfig',
    'interpolate', 'spring', 'Easing']),
};
const tags = new Set(['AbsoluteFill', 'Sequence', 'Fragment', 'React.Fragment', 'div', 'span', 'p',
  'h1', 'h2', 'h3', 'svg', 'g', 'rect', 'circle', 'ellipse', 'line', 'polygon',
  'polyline', 'path', 'text', 'tspan', 'defs', 'linearGradient', 'radialGradient', 'stop']);
const directCalls = new Set(['useCurrentFrame', 'useVideoConfig', 'interpolate', 'spring']);
const memberCalls = new Set(['Math.sin', 'Math.cos', 'Math.tan', 'Math.abs', 'Math.round', 'Math.floor',
  'Math.ceil', 'Math.max', 'Math.min', 'Math.pow', 'Math.sqrt', 'Easing.in', 'Easing.out',
  'Easing.inOut', 'Easing.linear', 'Easing.quad', 'Easing.cubic', 'Easing.bezier', 'Easing.sin']);
const properties = new Set(['width','height','fps','durationInFrames','PI','E','linear','quad','cubic',
  'in','out','inOut','bezier','sin','cos','tan','abs','round','floor','ceil','max','min','pow','sqrt']);
const blockedNames = new Set(['constructor','prototype','__proto__','eval','Function','fetch','window',
  'document','globalThis','global','process','require','module','exports','navigator','location',
  'XMLHttpRequest','WebSocket','EventSource','Worker','SharedWorker','localStorage','sessionStorage',
  'indexedDB','crypto','setTimeout','setInterval','postMessage','importScripts','URL','URLSearchParams',
  'Audio','Video','Img','OffthreadVideo','staticFile','useEffect','useLayoutEffect','useRef']);
const K = ts.SyntaxKind;
const allowed = new Set([
  K.SourceFile,K.ImportDeclaration,K.ImportClause,K.NamedImports,K.ImportSpecifier,
  K.VariableStatement,K.VariableDeclarationList,K.VariableDeclaration,K.Identifier,
  K.ArrowFunction,K.Block,K.ReturnStatement,K.ParenthesizedExpression,K.BinaryExpression,
  K.PrefixUnaryExpression,K.ConditionalExpression,K.CallExpression,K.PropertyAccessExpression,
  K.ObjectLiteralExpression,K.PropertyAssignment,K.ShorthandPropertyAssignment,
  K.ArrayLiteralExpression,K.StringLiteral,K.NumericLiteral,K.TrueKeyword,K.FalseKeyword,K.NullKeyword,
  K.TemplateExpression,K.TemplateHead,K.TemplateSpan,K.TemplateMiddle,K.TemplateTail,K.NoSubstitutionTemplateLiteral,
  K.JsxElement,K.JsxOpeningElement,K.JsxClosingElement,K.JsxSelfClosingElement,K.JsxAttributes,
  K.JsxAttribute,K.JsxExpression,K.JsxText,K.JsxFragment,K.JsxOpeningFragment,K.JsxClosingFragment,
  K.TypeReference,K.QualifiedName,K.ObjectBindingPattern,K.BindingElement,K.TypeLiteral,K.PropertySignature,
  K.EndOfFileToken,K.ExportKeyword,K.ConstKeyword,K.StringKeyword,K.NumberKeyword,K.BooleanKeyword,
  K.EqualsGreaterThanToken,K.QuestionToken,K.ColonToken,
]);
const op = new Set([K.PlusToken,K.MinusToken,K.AsteriskToken,K.SlashToken,K.PercentToken,
  K.AsteriskAsteriskToken,K.LessThanToken,K.LessThanEqualsToken,K.GreaterThanToken,K.GreaterThanEqualsToken,
  K.EqualsEqualsEqualsToken,K.ExclamationEqualsEqualsToken,K.AmpersandAmpersandToken,
  K.BarBarToken,K.QuestionQuestionToken]);
function fail(sf, node, message) {
  const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
  throw new Error(`Line ${line}: ${message}`);
}
export function validateSource(source) {
  if (typeof source !== 'string' || !source.length || source.length > 100000) throw new Error('Paste up to 100,000 characters of a reviewed Visual TSX component.');
  const sf = ts.createSourceFile('Visual.tsx', source, ts.ScriptTarget.ES2022, true, ts.ScriptKind.TSX);
  if (sf.parseDiagnostics.length) {
    const d = sf.parseDiagnostics[0];
    throw new Error('Invalid TSX: ' + ts.flattenDiagnosticMessageText(d.messageText, ' '));
  }
  const declared = new Set(['Math','React','undefined']);
  let visual = null;
  for (const st of sf.statements) {
    if (ts.isImportDeclaration(st)) {
      if (!ts.isStringLiteral(st.moduleSpecifier) || !approvedImports[st.moduleSpecifier.text])
        fail(sf, st, 'Only React and Remotion visual imports are supported.');
      const clause = st.importClause;
      if (!clause) fail(sf, st, 'Side-effect imports are not allowed.');
      if (clause.name) {
        if (st.moduleSpecifier.text !== 'react' || clause.name.text !== 'React') fail(sf, st, 'Use the default name React only.');
        declared.add('React');
      }
      if (clause.namedBindings) {
        if (!ts.isNamedImports(clause.namedBindings)) fail(sf, st, 'Namespace imports are not supported.');
        for (const el of clause.namedBindings.elements) {
          if (el.propertyName || !approvedImports[st.moduleSpecifier.text].has(el.name.text))
            fail(sf, el, 'Unsupported import or alias; use the documented visual imports.');
          declared.add(el.name.text);
        }
      }
      continue;
    }
    if (!ts.isVariableStatement(st) || !st.modifiers?.some(x => x.kind === K.ExportKeyword) ||
        !(st.declarationList.flags & ts.NodeFlags.Const) || st.declarationList.declarations.length !== 1)
      fail(sf, st, 'Use a single exported const Visual arrow component after imports.');
    const d = st.declarationList.declarations[0];
    if (visual || d.name.getText(sf) !== 'Visual' || !d.initializer || !ts.isArrowFunction(d.initializer) ||
        d.initializer.parameters.length)
      fail(sf, d, 'Export const Visual = () => { ... } with no parameters.');
    visual = d.initializer;
    declared.add('Visual');
  }
  if (!visual) throw new Error('Missing export const Visual = () => ...;');
  function collect(node) {
    if (ts.isVariableDeclaration(node)) {
      const name = node.name;
      if (ts.isIdentifier(name)) declared.add(name.text);
      else if (ts.isObjectBindingPattern(name)) {
        for (const e of name.elements) {
          if (e.dotDotDotToken || e.initializer || !ts.isIdentifier(e.name)) fail(sf,e,'Use simple destructuring.');
          declared.add(e.name.text);
        }
      } else fail(sf,node,'Use simple const declarations.');
    }
    ts.forEachChild(node, collect);
  }
  collect(sf);
  let nodes = 0;
  function inspect(node) {
    if (++nodes > 7000) fail(sf,node,'Component is too complex.');
    const parent=node.parent;
    if (ts.isIdentifier(node)) {
      const name=node.text;
      if (blockedNames.has(name)) fail(sf,node,'Unsupported or unsafe name: '+name);
      const prop = parent && (
        (ts.isPropertyAssignment(parent) && parent.name===node) ||
        (ts.isPropertyAccessExpression(parent) && parent.name===node) ||
        (ts.isJsxAttribute(parent) && parent.name===node) ||
        (ts.isJsxOpeningElement(parent) && parent.tagName===node) ||
        (ts.isJsxClosingElement(parent) && parent.tagName===node) ||
        (ts.isJsxSelfClosingElement(parent) && parent.tagName===node) ||
        (ts.isQualifiedName(parent) && parent.right===node) ||
        (ts.isBindingElement(parent)&&parent.propertyName===node));
      if (!prop && !declared.has(name)) fail(sf,node,'Undeclared or unsupported name: '+name);
    }
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) ||
        node.kind === K.TemplateHead || node.kind === K.TemplateMiddle || node.kind === K.TemplateTail) {
      if (/(?:https?:|file:|javascript:|data:|blob:|url\s*\(|@import|\\\\)/i.test(node.text))
        fail(sf,node,'Remote, file and executable URL values are not supported.');
    }
    if (ts.isNumericLiteral(node) && Math.abs(Number(node.text))>1000000) fail(sf,node,'Numeric literal exceeds visual bounds.');
    if (ts.isArrowFunction(node) && node !== visual) fail(sf,node,'Nested callbacks and functions are not supported in this component format.');
    if (ts.isVariableDeclarationList(node) && !(node.flags & ts.NodeFlags.Const)) fail(sf,node,'Use immutable const declarations.');
    if (ts.isBinaryExpression(node) && !op.has(node.operatorToken.kind)) fail(sf,node,'Only arithmetic, comparison and logical operators are supported.');
    if (ts.isPrefixUnaryExpression(node) && ![K.PlusToken,K.MinusToken,K.ExclamationToken].includes(node.operator))
      fail(sf,node,'Unsupported unary operator.');
    if (ts.isCallExpression(node)) {
      const target=node.expression.getText(sf);
      if (!directCalls.has(target) && !memberCalls.has(target)) fail(sf,node,'Unsupported function call: '+target);
    }
    if (ts.isPropertyAccessExpression(node)) {
      if (!properties.has(node.name.text) && node.getText(sf)!=='React.Fragment')
        fail(sf,node,'Unsupported property access.');
    }
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node) || ts.isJsxClosingElement(node)) {
      if (!tags.has(node.tagName.getText(sf))) fail(sf,node,'Only built-in visual JSX/SVG tags are supported.');
    }
    if (ts.isJsxAttribute(node)) {
      const name=node.name.getText(sf);
      if (/^(?:on|src|href|xlink|dangerously|ref$|action|form|contentEditable)/i.test(name))
        fail(sf,node,'Event, media, HTML injection and external resource attributes are not supported.');
    }
    if (ts.isPropertyAssignment(node)) {
      const name=node.name.getText(sf).replace(/^['"]|['"]$/g,'');
      if (blockedNames.has(name) || /^(?:backgroundImage|cursor|maskImage|listStyleImage|src|url|behavior)$/i.test(name))
        fail(sf,node,'Unsupported object property.');
    }
    // Only approved syntax, plus already-validated binary operator tokens.
    if (!allowed.has(node.kind) && !(parent && ts.isBinaryExpression(parent) && parent.operatorToken === node && op.has(node.kind)))
      fail(sf,node,'Unsupported TSX syntax: '+ts.SyntaxKind[node.kind]);
    ts.forEachChild(node,inspect);
  }
  inspect(sf);
  return true;
}

if (process.argv[2] === '--validate') {
  try {
    validateSource(fs.readFileSync(0,'utf8'));
    process.stdout.write('OK\n');
  } catch (err) {
    process.stderr.write(String(err.message).slice(0,600)+'\n');
    process.exitCode=1;
  }
}
