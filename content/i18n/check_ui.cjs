// Every phrase in tr()/trx() must have a translation with the same arguments. Run from accent-lab/: node ../content/i18n/check_ui.cjs [ru|es|…]
const ts = require(process.cwd() + '/node_modules/typescript'), fs = require('fs'), path = require('path');
const L = process.argv[2] || 'ru';
const RU = eval('(' + fs.readFileSync(`src/i18n/${L}.ts`, 'utf8').replace(/^[\s\S]*?= \{/, '{').replace(/;\nexport[\s\S]*$/, '') + ')');
const keys = new Set();
(function walk(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f);
  if (fs.statSync(p).isDirectory()) { walk(p); continue; } if (!/\.tsx?$/.test(f) || p.includes('i18n')) continue;
  const sf = ts.createSourceFile(p, fs.readFileSync(p, 'utf8'), ts.ScriptTarget.Latest, true, /x$/.test(p) ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  (function v(n) { if (ts.isCallExpression(n) && /^trx?$/.test(n.expression.getText())) (function g(a) { if (ts.isStringLiteral(a)) keys.add(a.text); else if (ts.isConditionalExpression(a)) { g(a.whenTrue); g(a.whenFalse); } })(n.arguments[0]); ts.forEachChild(n, v); })(sf); } })('src');
const args = s => [...new Set([...s.matchAll(/\{(\d)(?:#[^}]*)?\}/g)].map(m => m[1]))].sort().join();
const bad = [...keys].filter(k => !RU[k] || (args(k) !== args(RU[k]) && k !== 'days'));
for (const k of Object.keys(eval('(' + fs.readFileSync('src/i18n/ru.ts', 'utf8').replace(/^[\s\S]*?= \{/, '{').replace(/;\nexport[\s\S]*$/, '') + ')'))) if (!RU[k]) bad.push(k); // topics, parts of speech and other phrases that are not written in tr()
console.log(L, keys.size, 'phrases,', bad.length, 'problems', bad); process.exit(bad.length ? 1 : 0);
