import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { build } from 'esbuild';

const require = createRequire(import.meta.url);
const bundled = await build({ entryPoints: ['components/ReportManager.tsx'], bundle: true, platform: 'node', format: 'cjs', packages: 'external', write: false });
const react = require('react');
let hookIndex = 0;
const mockedRequire = name => name === 'react' ? {
  ...react,
  useState: () => [[ '2026-12', '2026-12', 'ALL' ][hookIndex++], () => {}],
  useMemo: fn => fn()
} : require(name);
const module = { exports: {} };
new Function('require', 'module', 'exports', bundled.outputFiles[0].text)(mockedRequire, module, module.exports);
const data = { inventory: [], quotations: [], employees: [], saleOrders: [], events: [{
  id: 'e', name: 'School <visit>', client: 'Client', location: 'Son La', status: 'COMPLETED', startDate: '2026-12-01', endDate: '2026-12-01', items: [], studentCount: 50,
  houseOperation: { studentCount: 123 }, otherRevenues: [{ id: 'r', description: 'Bus tickets <extra>', amount: 777000 }], expenses: [{ id: 'x', category: 'FUEL', description: 'Fuel receipt', amount: 111000 }]
}] };
function nodes(node) {
  if (!node || typeof node !== 'object') return [];
  return [node, ...react.Children.toArray(node.props?.children).flatMap(nodes)];
}
function button(tree, label) {
  return nodes(tree).find(node => node.type === 'button' && react.Children.toArray(node.props.children).some(child => typeof child === 'string' && child.trim() === label));
}

test('actual print and CSV handlers include updated students, extra revenue, itemized costs and matching totals', async () => {
  hookIndex = 0;
  const tree = module.exports.ReportManager({ appState: data });
  let html = '';
  let csvBlob;
  const oldWindow = globalThis.window, oldDocument = globalThis.document;
  const oldCreate = URL.createObjectURL, oldRevoke = URL.revokeObjectURL;
  try {
    globalThis.window = { open: () => ({ document: { write: text => { html = text; }, close() {} } }) };
    globalThis.document = { createElement: () => ({ click() {} }), querySelector: () => null, baseURI: 'http://localhost/' };
    URL.createObjectURL = blob => { csvBlob = blob; return 'blob:test'; };
    URL.revokeObjectURL = () => {};
    button(tree, 'In').props.onClick();
    button(tree, 'CSV').props.onClick();
    const csv = await csvBlob.text();
    for (const value of ['777.000', '111.000', '666.000', '123', 'Bus tickets &lt;extra&gt;', 'Fuel receipt']) assert.ok(html.includes(value), value);
    for (const value of ['777000', '111000', '666000', '123', 'Bus tickets <extra>', 'Fuel receipt']) assert.ok(csv.includes(value), value);
    assert.ok(!html.includes('School <visit>'));
    const eventHeader = csv.split('\n').find(line => line.startsWith('"Tên sự kiện"'));
    const eventLine = csv.split('\n').find(line => line.startsWith('"School <visit>","Client"'));
    assert.equal(eventHeader.split(',').length, eventLine.split(',').length);
    assert.equal((html.match(/<th>Tên<\/th>[\s\S]*?<\/tr>/)?.[0].match(/<th>/g) || []).length, 11);
  } finally {
    globalThis.window = oldWindow; globalThis.document = oldDocument;
    URL.createObjectURL = oldCreate; URL.revokeObjectURL = oldRevoke;
  }
});
