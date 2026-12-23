import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8');
const high = 'dsh-win-sysmon-high';

function renderMemory(data) {
  const state = { phase: 'ready', data: { supported: true, ...data }, history: [],
    layout: { position: 'footer', brief: [{ id: 'memory', enabled: true, style: 'bar' }],
      details: [{ id: 'memory', enabled: true }] } };
  let slot, usedOpenState = false;
  const document = { defaultView: { HTMLElement: class { showPopover() {} } } };
  const React = {
    Fragment: Symbol(), createElement: (type, props, ...children) => ({ type, props, children }),
    useCallback: fn => fn, useEffect() {}, useId: () => 'monitor', useRef: current => ({ current }),
    useState: value => [value === false && !usedOpenState ? (usedOpenState = true) : value],
    useSyncExternalStore: () => state,
  };
  runInNewContext(source, { document, window: { __ModuleLoader__: { load({ factory }) {
    factory(() => React).apply({
      effect() {}, locale: { bind: () => key => key },
      slots: { inject: (name, mount) => { if (name === 'sidebar.footer.action') mount(); },
        register: (_entry, component) => { slot = component; } },
    });
  } } } });
  function elements(node) {
    if (Array.isArray(node)) return node.flatMap(elements);
    if (!node?.type) return [];
    if (typeof node.type === 'function') return elements(node.type(node.props));
    return [node, ...node.children.flatMap(elements)];
  }
  return elements(slot({ wide: true }));
}

test('memory readings turn red from 90% and clear when normal or unavailable', () => {
  const fixture = {
    memory: { usedBytes: 90, totalBytes: 100, commitBytes: 179, commitLimitBytes: 200 },
    virtualMemory: { usedBytes: 180, totalBytes: 200 },
    pageFiles: [
      { path: 'C:\\pagefile.sys', usedBytes: 91, allocatedBytes: 100 },
      { path: 'D:\\pagefile.sys', usedBytes: 42, allocatedBytes: null },
      { path: 'E:\\pagefile.sys', usedBytes: 1, allocatedBytes: 0 },
    ],
  };
  const alerts = data => renderMemory(data).filter(node => node.props?.className?.split(' ').includes(high));
  const raised = alerts(fixture);
  assert.deepEqual(raised.map(node => node.type), ['span', 'summary', 'dd', 'dd', 'dd']);
  assert.deepEqual(raised.filter(node => node.type === 'dd').map(node => node.children[0].match(/\d+%/)[0]),
    ['90%', '90%', '91%']);
  assert.equal(alerts({ memory: { usedBytes: 89, totalBytes: 100 } }).length, 0);
  assert.equal(alerts({}).length, 0);
});
