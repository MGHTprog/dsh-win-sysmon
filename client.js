window.__ModuleLoader__.load({
  id: 'dsh-win-sysmon',
  factory(require) {
    const React = require('react');
    const { createElement: h, useEffect, useId, useRef, useState, useSyncExternalStore } = React;
    const ns = 'dsh-win-sysmon';
    const endpoint = `/_${ns}/v1/snapshot`;
    const buttonMetricKey = `${ns}.button-metric`;
    const refreshIntervalKey = `${ns}.refresh-interval-ms`;
    const layoutKey = `${ns}.layout-v1`;
    const metricIds = ['cpu', 'memory', 'disk', 'tx', 'rx', 'gpu', 'uptime', 'battery'];
    const detailIds = ['cpu', 'memory', 'disk', 'network', 'gpu', 'power', 'processes'];
    const stylesByMetric = ['number', 'bar', 'line'];
    const defaultInterval = '2500';
    const intervalLabels = { 2500: 'seconds2_5', 5000: 'seconds5', 10000: 'seconds10' };
    const normalizeInterval = value => Object.hasOwn(intervalLabels, value) ? value : defaultInterval;
    const dictionaries = {
      en: {
        title: 'System monitor', cpu: 'CPU', memory: 'Memory', disk: 'System drive',
        tx: 'Network TX', rx: 'Network RX', gpu: 'GPU',
        loading: 'Collecting Windows system metrics…',
        unavailable: 'Could not read system metrics. Retrying…',
        forbidden: 'System metrics are only available to the DSH host owner.',
        unsupported: 'System monitor is only available on Windows.',
        warming: 'CPU and network need a second sample.',
        partial: '— means no current reading.',
        missing: 'Not available',
        memoryShort: 'RAM', diskShort: 'Free',
        refreshInterval: 'Refresh interval', seconds2_5: '2.5 seconds (default)',
        seconds5: '5 seconds', seconds10: '10 seconds',
        refreshHelp: 'Wait this long after each reading. This tab stops requesting readings while hidden.',
        saveFailed: 'Applied on this page, but could not be saved in this browser.',
        layout: 'Customize layout', done: 'Done', reset: 'Restore defaults', position: 'Position',
        footer: 'Left sidebar footer', header: 'Conversation header',
        headerHelp: 'Falls back to the sidebar when the conversation header is unavailable.',
        briefItems: 'Always visible', detailItems: 'Details panel', preview: 'Preview',
        up: 'Move up', down: 'Move down', number: 'Number', bar: 'Bar', line: 'Trend',
        uptime: 'Uptime', battery: 'Battery', network: 'Network', power: 'Power', processes: 'Top processes',
        physicalMemory: 'Physical memory (used / total)', available: 'Available RAM',
        commit: 'Memory commit (used / limit)', virtualMemory: 'Virtual memory (used / total)',
        virtualAvailable: 'Available virtual memory', cache: 'Cache', pages: 'Pages/s',
        pageFiles: 'Page files (used / allocated)', pageFilePeak: 'Peak', noPageFiles: 'No active page files',
        cores: 'Logical processors', volumes: 'Volumes', physicalDisks: 'Physical disks',
        cpuClock: 'Estimated CPU speed',
        read: 'Read', write: 'Write', active: 'Active',
        dedicated: 'Dedicated VRAM used', shared: 'Shared GPU memory used',
        charging: 'Charging', pluggedIn: 'Plugged in', onBattery: 'On battery', remaining: 'Remaining',
        cpuTop: 'By CPU', memoryTop: 'By memory', trend: 'Recent samples',
        hours: 'h', minutes: 'm', noDetails: 'No sections selected.',
        allInterfaces: 'All active network adapters', interfacesHelp: 'Choose adapters to include in the total. Per-adapter details stay visible.',
        panelHelp: 'Content changes are saved immediately. Position changes when you select Done.',
      },
      zh: {
        title: '系统监控', cpu: 'CPU', memory: '内存', disk: '系统盘',
        tx: '网络 TX', rx: '网络 RX', gpu: '显卡',
        loading: '正在采集 Windows 系统数据…',
        unavailable: '暂时无法读取系统数据，正在重试…',
        forbidden: '仅 DSH 主机所有者可查看系统监控数据。',
        unsupported: '系统监控目前仅支持 Windows。',
        warming: 'CPU 和网络速率需等待第二次采样。',
        partial: '— 表示暂无当前读数。',
        missing: '暂无读数',
        memoryShort: '内存', diskShort: '剩余',
        refreshInterval: '刷新间隔', seconds2_5: '2.5 秒（默认）', seconds5: '5 秒', seconds10: '10 秒',
        refreshHelp: '每轮采集结束后等待所选时长。此标签页不可见时暂停请求。',
        saveFailed: '已在当前页面生效，但未能在此浏览器中保存。',
        layout: '自定义布局', done: '完成', reset: '恢复默认', position: '显示位置',
        footer: '左侧栏底部', header: '会话右上角', headerHelp: '会话右上角不可用时，自动回到左侧栏。',
        briefItems: '常驻显示', detailItems: '详情面板', preview: '预览',
        up: '上移', down: '下移', number: '数字', bar: '进度条', line: '趋势',
        uptime: '运行时长', battery: '电池', network: '网络', power: '电源', processes: '进程排行',
        physicalMemory: '物理内存（已用 / 总量）', available: '可用物理内存',
        commit: '内存提交（已提交 / 上限）', virtualMemory: '虚拟内存（已用 / 总量）',
        virtualAvailable: '可用虚拟内存', cache: '缓存', pages: '页/秒',
        pageFiles: '页面文件（已用 / 已分配）', pageFilePeak: '峰值', noPageFiles: '无活动页面文件',
        cores: '逻辑处理器', volumes: '卷', physicalDisks: '物理磁盘',
        cpuClock: 'CPU 频率（估算）',
        read: '读', write: '写', active: '活动率',
        dedicated: '独立显存已用', shared: '共享显存已用',
        charging: '充电中', pluggedIn: '已接电源', onBattery: '使用电池', remaining: '预计剩余',
        cpuTop: '按 CPU', memoryTop: '按内存', trend: '近期采样',
        hours: ' 小时', minutes: ' 分钟', noDetails: '没有选择详情模块。',
        allInterfaces: '所有活动网卡', interfacesHelp: '选择计入汇总的网卡；详情仍可查看每张网卡。',
        panelHelp: '内容设置即时保存，显示位置在点「完成」后切换。',
      },
    };
    const styles = `
      .dsh-win-sysmon-button {
        display:inline-flex; align-items:center; justify-content:center; gap:3px; flex:0 1 auto;
        min-width:28px; max-width:100%; height:28px; padding:0 4px; border:0; border-radius:6px;
        background:transparent; color:var(--dsw-alias-label-secondary); cursor:pointer;
        font:inherit; font-size:11px; font-variant-numeric:tabular-nums; white-space:nowrap;
      }
      .dsh-win-sysmon-button:hover, .dsh-win-sysmon-button[aria-expanded=true] {
        background:var(--dsw-alias-bg-overlay); color:var(--dsw-alias-label-primary);
      }
      .dsh-win-sysmon-button:focus-visible { outline:2px solid currentColor; outline-offset:-2px; }
      .dsh-win-sysmon-button svg { flex:none; }
      .dsh-win-sysmon-brief { display:flex; gap:6px; min-width:0; overflow:hidden; align-items:center; }
      .dsh-win-sysmon-chip { flex:none; display:inline-flex; align-items:center; gap:3px; }
      .dsh-win-sysmon-chip + .dsh-win-sysmon-chip { padding-inline-start:6px; border-inline-start:1px solid var(--dsw-alias-border-l2); }
      .dsh-win-sysmon-chip svg { color:var(--dsw-alias-label-primary); }
      .dsh-win-sysmon-high {
        color:#c62a3e; color:light-dark(#c62a3e, #ff747f);
      }
      .dsh-win-sysmon-chip.dsh-win-sysmon-high svg { color:inherit; }
      .dsh-win-sysmon-preview { display:flex; flex-wrap:wrap; gap:6px; font-size:11px; }
      .dsh-win-sysmon-panel {
        position:fixed; inset:auto; margin:0; box-sizing:border-box;
        width:min(396px, calc(100vw - 16px)); max-height:calc(100vh - 16px); overflow:auto; overscroll-behavior:contain;
        padding:12px 14px; border:1px solid var(--dsw-alias-border-l2); border-radius:10px;
        background:var(--dsw-alias-bg-overlay); color:var(--dsw-alias-label-primary);
        font:inherit; font-size:13px; line-height:1.45; scrollbar-width:thin;
      }
      .dsh-win-sysmon-panel h2 { margin:0 0 8px; font-size:14px; font-weight:600; }
      .dsh-win-sysmon-panel dl { margin:0; }
      .dsh-win-sysmon-row { display:grid; grid-template-columns:minmax(0, 1fr) auto; gap:8px; padding:3px 0; }
      .dsh-win-sysmon-row dt, .dsh-win-sysmon-note { color:var(--dsw-alias-label-secondary); }
      .dsh-win-sysmon-row dd { margin:0; text-align:end; font-variant-numeric:tabular-nums; }
      .dsh-win-sysmon-note { margin:8px 0 0; font-size:12px; }
      .dsh-win-sysmon-settings { display:grid; gap:10px; margin-top:12px; padding-top:8px; border-top:1px solid var(--dsw-alias-border-l2); }
      .dsh-win-sysmon-picker { display:grid; gap:4px; }
      .dsh-win-sysmon-picker label { color:var(--dsw-alias-label-secondary); }
      .dsh-win-sysmon-picker select {
        width:100%; min-width:0; padding:4px 6px; border:1px solid var(--dsw-alias-border-l2); border-radius:6px;
        background:var(--dsw-alias-bg-overlay); color:var(--dsw-alias-label-primary); font:inherit;
      }
      .dsh-win-sysmon-picker select:focus-visible { outline:2px solid currentColor; outline-offset:1px; }
      .dsh-win-sysmon-section { margin-block:6px; border-bottom:1px solid var(--dsw-alias-border-l2); padding-block:4px; }
      .dsh-win-sysmon-section summary { cursor:pointer; font-weight:600; }
      .dsh-win-sysmon-row dt,.dsh-win-sysmon-row dd { overflow-wrap:anywhere; }
      .dsh-win-sysmon-subtitle { font-size:12px; margin:6px 0 0; }
      .dsh-win-sysmon-controls { display:flex; gap:6px; flex-wrap:wrap; }
      .dsh-win-sysmon-controls button,.dsh-win-sysmon-edit-row button {
        background:transparent; color:inherit; border:1px solid var(--dsw-alias-border-l2); border-radius:5px;
        padding:3px 6px; font:inherit; cursor:pointer;
      }
      .dsh-win-sysmon-edit-row button:disabled { opacity:.45; cursor:default; }
      .dsh-win-sysmon-edit { display:grid; gap:8px; }
      .dsh-win-sysmon-edit-actions { position:sticky; top:0; z-index:1; padding:4px 0; background:var(--dsw-alias-bg-overlay); }
      .dsh-win-sysmon-edit fieldset { margin:0; padding:4px 6px; min-width:0; border:1px solid var(--dsw-alias-border-l2); }
      .dsh-win-sysmon-edit-row { display:grid; grid-template-columns:minmax(0,1fr) 76px auto auto; gap:4px; padding-block:3px; align-items:center; }
      .dsh-win-sysmon-edit-row label { display:flex; align-items:center; gap:4px; overflow-wrap:anywhere; }
      .dsh-win-sysmon-edit-row input { margin:0; flex:none; }
      .dsh-win-sysmon-edit-row select { width:100%; min-width:0; color:inherit; background:var(--dsw-alias-bg-overlay); font:inherit; }
    `;

    const percent = value => Number.isFinite(value) ? `${Math.round(value)}%` : null;
    const format = (value, digits) => new Intl.NumberFormat(undefined, {
      maximumFractionDigits: digits,
    }).format(value);
    function storage(bytes) {
      if (!Number.isFinite(bytes)) return null;
      if (bytes >= 2 ** 40) return `${format(bytes / 2 ** 40, 1)} TB`;
      if (bytes >= 2 ** 30) return `${format(bytes / 2 ** 30, 1)} GB`;
      return `${format(bytes / 2 ** 20, 1)} MB`;
    }
    function rate(bytes) {
      if (!Number.isFinite(bytes)) return null;
      if (bytes < 1_000) return `${format(bytes, 0)} B/s`;
      if (bytes < 1_000_000) return `${format(bytes / 1_000, 1)} KB/s`;
      if (bytes < 1_000_000_000) return `${format(bytes / 1_000_000, 1)} MB/s`;
      return `${format(bytes / 1_000_000_000, 1)} GB/s`;
    }

    function normalizeLayout(value, legacyMetric, legacyInterval) {
      const defaultBrief = legacyMetric === 'icon' ? [] : metricIds.includes(legacyMetric)
        ? [legacyMetric] : ['cpu', 'memory', 'rx'];
      function items(saved, ids, defaults, format) {
        const seen = new Set(), result = [];
        for (const item of Array.isArray(saved) ? saved.slice(0, 64) : []) {
          if (!ids.includes(item?.id) || seen.has(item.id)) continue;
          seen.add(item.id);
          result.push({ id: item.id, enabled: item.enabled === true,
            ...(format && { style: item.id !== 'uptime' && stylesByMetric.includes(item.style) ? item.style : 'number' }) });
        }
        for (const id of [...defaults, ...ids]) {
          if (seen.has(id)) continue;
          seen.add(id);
          result.push({ id, enabled: defaults.includes(id), ...(format && { style: 'number' }) });
        }
        return result;
      }
      return {
        position: value?.position === 'header' ? 'header' : 'footer',
        interval: normalizeInterval(value?.interval ?? legacyInterval),
        interfaces: Array.isArray(value?.interfaces) ? [...new Set(value.interfaces.slice(0, 128).filter(id =>
          typeof id === 'string' && id.length > 0 && id.length <= 160))] : null,
        brief: items(value?.brief, metricIds, defaultBrief, true),
        details: items(value?.details, detailIds, detailIds, false),
      };
    }

    const ratio = (value, total) => Number.isFinite(value) && Number.isFinite(total) && total > 0
      ? 100 * value / total : null;
    const highMemoryUsage = 90;
    const usageClass = pct => pct >= highMemoryUsage ? 'dsh-win-sysmon-high' : undefined;
    function selectedNetwork(data, filters) {
      if (!filters) return data?.network;
      const selected = list(data?.networkInterfaces).filter(nic => filters.includes(nic.id)
        && Number.isFinite(nic.txBps) && Number.isFinite(nic.rxBps));
      return selected.length ? selected.reduce((total, nic) => ({ txBps: total.txBps + nic.txBps, rxBps: total.rxBps + nic.rxBps }),
        { txBps: 0, rxBps: 0 }) : null;
    }
    function trendValues(data) {
      return { cpu: data?.cpuPct, memory: ratio(data?.memory?.usedBytes, data?.memory?.totalBytes),
        disk: ratio(data?.disk?.freeBytes, data?.disk?.totalBytes), tx: data?.network?.txBps, rx: data?.network?.rxBps,
        gpu: data?.gpuPct, uptime: data?.uptimeSeconds, battery: data?.battery?.percent };
    }

    // Reused by both slots: one request stream, layout, and in-memory history per document.
    const stores = new WeakMap();
    function storeFor(doc) {
      if (stores.has(doc)) return stores.get(doc);
      const view = doc.defaultView;
      const listeners = new Set(), headers = new Set();
      const now = () => view.performance.now();
      let controller, timer, next;
      function readLayout() {
        try {
          const storage = view.localStorage;
          let saved;
          try { saved = JSON.parse(storage.getItem(layoutKey)); } catch { /* recover old settings */ }
          return normalizeLayout(saved, storage.getItem(buttonMetricKey), storage.getItem(refreshIntervalKey));
        } catch { return normalizeLayout(); }
      }
      let state = { layout: readLayout(), phase: 'loading', data: null, history: [], header: null, saveFailed: false };
      function update(fields) {
        state = { ...state, ...fields };
        for (const listener of listeners) listener();
      }
      function updateLayout(layout, saveFailed) {
        const networkChanged = JSON.stringify(state.layout.interfaces) !== JSON.stringify(layout.interfaces);
        update({ layout, saveFailed, ...(networkChanged && { history: state.history.map(({ at, values }) =>
          ({ at, values: { ...values, tx: null, rx: null } })) }) });
      }
      function stop() {
        clearTimeout(timer);
        next = undefined;
        controller?.abort();
        controller = undefined;
      }
      function schedule() {
        clearTimeout(timer);
        if (!next || doc.hidden || !listeners.size) return;
        const delay = Math.max(Number(state.layout.interval), next.retry ? 5_000 : 0);
        timer = setTimeout(refresh, Math.max(0, next.completedAt + delay - now()));
      }
      async function refresh() {
        if (!listeners.size || doc.hidden || controller) return;
        next = undefined;
        const local = new AbortController();
        controller = local;
        const deadline = setTimeout(() => local.abort(), 9_000);
        let repeat = true, retry = false;
        try {
          const response = await view.fetch(endpoint, {
            signal: local.signal, credentials: 'same-origin', cache: 'no-store',
          });
          if (controller !== local) return;
          if (response.status === 401 || response.status === 403) {
            update({ phase: 'forbidden', data: null, history: [] });
            repeat = false;
            return;
          }
          if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) throw new Error();
          const data = await response.json();
          if (typeof data?.supported !== 'boolean') throw new Error();
          if (controller !== local) return;
          const at = Number.isFinite(data.sampledAtMs) ? data.sampledAtMs : Date.now();
          let history = state.history;
          if (!data.supported) history = [];
          else if (history.at(-1)?.at !== at) {
            const previous = history.at(-1);
            if (previous && at < previous.at) history = [];
            else if (previous && at - previous.at > 24_000) history = [...history, { at: previous.at + 1, values: {} }];
            history = [...history.filter(sample => sample.at >= at - 600_000).slice(-119),
              { at, values: trendValues({ ...data, network: selectedNetwork(data, state.layout.interfaces) }) }];
          }
          update({ phase: 'ready', data, history });
          repeat = data.supported;
        } catch {
          if (controller === local) update({ phase: 'error', data: null });
          retry = true;
        } finally {
          clearTimeout(deadline);
          if (controller === local) {
            controller = undefined;
            if (repeat) {
              next = { completedAt: now(), retry };
              schedule();
            }
          }
        }
      }
      function onVisibility() {
        stop();
        if (!doc.hidden && state.phase !== 'forbidden' && state.data?.supported !== false) refresh();
      }
      function sync(event) {
        if (![layoutKey, buttonMetricKey, refreshIntervalKey, null].includes(event.key)) return;
        try { if (event.storageArea !== view.localStorage) return; } catch { return; }
        updateLayout(readLayout(), false);
        schedule();
      }
      const store = {
        snapshot: () => state,
        subscribe(listener) {
          listeners.add(listener);
          if (listeners.size === 1) {
            doc.addEventListener('visibilitychange', onVisibility);
            view.addEventListener('storage', sync);
            if (!state.saveFailed) update({ layout: readLayout() });
            refresh();
          }
          return () => {
            listeners.delete(listener);
            if (!listeners.size) {
              stop();
              doc.removeEventListener('visibilitychange', onVisibility);
              view.removeEventListener('storage', sync);
            }
          };
        },
        setLayout(edit) {
          const layout = normalizeLayout(edit(state.layout));
          let saveFailed = false;
          try { view.localStorage.setItem(layoutKey, JSON.stringify(layout)); } catch { saveFailed = true; }
          updateLayout(layout, saveFailed);
          schedule();
        },
        addHeader(token) {
          headers.add(token);
          if (headers.size === 1) update({ header: token });
          return () => {
            headers.delete(token);
            if (state.header === token) update({ header: headers.values().next().value ?? null });
          };
        },
      };
      stores.set(doc, store);
      return store;
    }

    function Icon() {
      return h('svg', {
        viewBox: '0 0 24 24', width: 16, height: 16, fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round',
        'aria-hidden': true,
      }, h('rect', { x: 3, y: 5, width: 18, height: 14, rx: 3 }),
      h('path', { d: 'M6 12h3l2-4 2 8 2-4h3' }));
    }

    const shorten = value => value?.replace(/\s(?=(?:[KMGT]?B|[KMGT]?B\/s)\b)/, '') ?? '—';
    const join = (...parts) => parts.filter(part => part != null && part !== '').join(' · ') || null;
    const duration = (value, t) => !Number.isFinite(value) || value < 0 ? null
      : `${Math.floor(value / 3_600)}${t('hours')} ${Math.floor(value / 60) % 60}${t('minutes')}`;
    function ram(data) {
      return ratio(data?.memory?.usedBytes, data?.memory?.totalBytes);
    }
    function readings(data, t) {
      return {
        cpu: [t('cpu'), percent(data?.cpuPct)], memory: [t('memoryShort'), percent(ram(data))],
        disk: [t('diskShort'), shorten(storage(data?.disk?.freeBytes))],
        tx: ['↑', shorten(rate(data?.network?.txBps))], rx: ['↓', shorten(rate(data?.network?.rxBps))],
        gpu: ['GPU', percent(data?.gpuPct)], uptime: [t('uptime'), duration(data?.uptimeSeconds, t)],
        battery: [t('battery'), percent(data?.battery?.percent)],
      };
    }

    const percentIds = ['cpu', 'memory', 'disk', 'gpu', 'battery'];
    function Chart({ id, history, width, height }) {
      const max = percentIds.includes(id) ? 100 : Math.max(1, ...history.map(({ values }) => values[id]).filter(Number.isFinite));
      const span = history.at(-1)?.at - history[0]?.at || 1;
      let drawing = false, path = '', count = 0;
      for (const { at, values } of history) {
        const value = values[id];
        if (!Number.isFinite(value)) { drawing = false; continue; }
        const x = 1 + (width - 2) * (at - history[0].at) / span;
        const y = height - 1 - (height - 2) * Math.min(1, Math.max(0, value / max));
        path += `${drawing ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`;
        drawing = true;
        count++;
      }
      return count > 1 && path.includes('L') ? h('svg', {
        width, height, viewBox: `0 0 ${width} ${height}`, 'aria-hidden': true,
      }, h('path', { d: path, stroke: 'currentColor', strokeWidth: 1.25, fill: 'none' })) : null;
    }
    function Chips({ entries, data, history, t, preview = false, briefRef }) {
      const values = readings(data, t);
      const raw = trendValues(data);
      return h('span', { className: preview ? 'dsh-win-sysmon-preview' : 'dsh-win-sysmon-brief', ref: briefRef,
        'aria-hidden': preview ? undefined : true }, ...entries.filter(item => item.enabled).map(({ id, style }) => {
        const [label, value] = values[id];
        let graphic = null;
        if (style === 'line' && Number.isFinite(raw[id])) {
          graphic = h(Chart, { id, history, width: 23, height: 13 });
        } else if (style === 'bar' && Number.isFinite(raw[id])) {
          const max = percentIds.includes(id) ? 100 : Math.max(1, raw[id], ...history.map(s => s.values[id]).filter(Number.isFinite));
          graphic = h('svg', { width: 18, height: 7, viewBox: '0 0 18 7', 'aria-hidden': true },
            h('rect', { y: 2, width: 18, height: 3, rx: 1, fill: 'currentColor', opacity: .22 }),
            h('rect', { y: 2, width: 18 * Math.min(1, Math.max(0, raw[id] / max)), height: 3, rx: 1, fill: 'currentColor' }));
        }
        const alert = id === 'memory' ? usageClass(raw[id]) : undefined;
        return h('span', { key: id, className: alert ? `dsh-win-sysmon-chip ${alert}` : 'dsh-win-sysmon-chip' },
          `${label} ${value ?? '—'}`, graphic);
      }));
    }
    const list = value => Array.isArray(value) ? value : [];
    function Rows({ rows }) {
      return h('dl', null, ...rows.map(([label, value, pct], i) => h('div', { key: i, className: 'dsh-win-sysmon-row' },
        h('dt', null, label), h('dd', { className: usageClass(pct) }, value ?? '—'))));
    }
    function Subsection({ title, rows }) {
      return rows?.length ? h(React.Fragment, null,
        title && h('h3', { className: 'dsh-win-sysmon-subtitle' }, title), h(Rows, { rows })) : null;
    }
    function Sections({ entries, data, history, t }) {
      const m = data.memory, d = data.disk, n = data.network, b = data.battery;
      const pair = (a, b) => a != null && b != null ? `${a} / ${b}` : a ?? b;
      const memoryRow = (label, used, total, extra) => {
        const pct = ratio(used, total);
        const amounts = used == null && total == null ? null : `${storage(used) ?? '—'} / ${storage(total) ?? '—'}`;
        return [label, join(amounts, Number.isFinite(pct) ? `${format(pct, 1)}%` : null, extra), pct];
      };
      const physicalRow = memoryRow(t('physicalMemory'), m?.usedBytes, m?.totalBytes);
      const v = data.virtualMemory;
      const pageFileRows = !Array.isArray(data.pageFiles) ? [[t('missing'), null]]
        : !data.pageFiles.length ? [[t('noPageFiles'), null]]
        : data.pageFiles.map(file => memoryRow(file.path, file.usedBytes, file.allocatedBytes,
          `${t('pageFilePeak')}: ${storage(file.peakBytes) ?? '—'}`));
      const cpuRows = list(data.cpuCores).map(({ id, pct }) => [`CPU ${id}`, percent(pct)]);
      const procRows = (key, formatter) => list(data.processes?.[key]).map(p => [
        `${p.name || '—'} (${p.pid})`, formatter(p),
      ]);
      const parts = {
        cpu: [t('cpu'), percent(data.cpuPct), 'cpu', [[t('uptime'), duration(data.uptimeSeconds, t)],
          [t('cpuClock'), Number.isFinite(data.cpuEstimatedMHz) ? `${format(data.cpuEstimatedMHz / 1000, 2)} GHz` : null]],
          [[t('cores'), cpuRows]]],
        memory: [t('memory'), physicalRow[1], 'memory', [
          physicalRow,
          [t('available'), storage(m?.availableBytes ?? m?.totalBytes - m?.usedBytes)],
          memoryRow(t('commit'), m?.commitBytes, m?.commitLimitBytes),
          memoryRow(t('virtualMemory'), v?.usedBytes, v?.totalBytes),
          [t('virtualAvailable'), storage(v?.availableBytes)],
          [t('cache'), storage(m?.cacheBytes)], [t('pages'), Number.isFinite(m?.pagesPerSecond) ? format(m.pagesPerSecond, 1) : null],
        ], [[t('pageFiles'), pageFileRows]]],
        disk: [t('disk'), storage(d?.freeBytes), 'disk', [[d?.drive ?? t('disk'), pair(storage(d?.freeBytes), storage(d?.totalBytes))]], [
          [t('volumes'), list(data.volumes).map(v => [join(v.drive, v.label) || v.id, pair(storage(v.freeBytes), storage(v.totalBytes))])],
          [t('physicalDisks'), list(data.diskActivity).map(v => [v.name ?? v.id,
            join(Number.isFinite(v.readBps) && `${t('read')} ${rate(v.readBps)}` || null,
              Number.isFinite(v.writeBps) && `${t('write')} ${rate(v.writeBps)}` || null,
              percent(v.activePct) && `${t('active')} ${percent(v.activePct)}`,
              Number.isFinite(v.readIops) && Number.isFinite(v.writeIops) ? `${format(v.readIops, 1)}/${format(v.writeIops, 1)} IOPS` : null)])],
        ]],
        network: [t('network'), join(rate(n?.rxBps) && `↓ ${rate(n.rxBps)}`, rate(n?.txBps) && `↑ ${rate(n.txBps)}`), 'rx', [
          [t('rx'), rate(n?.rxBps)], [t('tx'), rate(n?.txBps)],
        ], [[null, list(data.networkInterfaces).map(v => [v.name || v.id,
          join(rate(v.rxBps) && `↓ ${rate(v.rxBps)}`, rate(v.txBps) && `↑ ${rate(v.txBps)}`)])]]],
        gpu: [t('gpu'), percent(data.gpuPct), 'gpu', [[t('gpu'), percent(data.gpuPct)]], list(data.gpuAdapters).map(g => [
          join(g.name, percent(g.pct)) ?? g.id, [
            [t('dedicated'), storage(g.dedicatedBytes)], [t('shared'), storage(g.sharedBytes)],
            ...list(g.engines).map(e => [`${e.type || t('gpu')} #${e.id}`, percent(e.pct)]),
          ],
        ])],
        power: [t('power'), percent(b?.percent), 'battery', [[t('battery'), join(percent(b?.percent),
          b?.charging ? t('charging') : b?.acOnline === true ? t('pluggedIn') : b?.acOnline === false ? t('onBattery') : null)],
        [t('remaining'), duration(b?.remainingSeconds, t)]]],
        processes: [t('processes'), null, null, data.processes ? [] : [[t('missing'), null]], [
          [t('cpuTop'), procRows('cpu', p => percent(p.cpuPct))],
          [t('memoryTop'), procRows('memory', p => storage(p.memoryBytes))],
        ]],
      };
      const enabled = entries.filter(item => item.enabled);
      return enabled.length ? enabled.map(({ id }) => {
        const [title, brief, graph, rows, subsections] = parts[id];
        const chart = graph && history.length > 1 ? h(Chart, { id: graph, history, width: 164, height: 29 }) : null;
        return h('details', { key: id, className: 'dsh-win-sysmon-section' },
          h('summary', { className: id === 'memory' ? usageClass(physicalRow[2]) : undefined }, join(title, brief)),
          h(Subsection, { rows }),
          ...(subsections ?? []).map(([title, rows], i) => h(Subsection, { key: i, title, rows })),
          chart && h('div', { title: t('trend') }, chart),
          id === 'network' && history.length > 1 && h('div', { title: t('tx') },
            h(Chart, { id: 'tx', history, width: 164, height: 29 })));
      }) : h('p', { className: 'dsh-win-sysmon-note' }, t('noDetails'));
    }

    function LayoutEditor({ layout, data, history, store, t, panelId, onDone }) {
      const drag = useRef(null);
      const label = (group, id) => group === 'details' && id === 'disk' ? t('volumes') : t(id);
      function change(group, id, fields) {
        store.setLayout(current => ({ ...current, [group]: current[group].map(item => item.id === id ? { ...item, ...fields } : item) }));
      }
      function move(group, from, to) {
        if (from === to) return;
        store.setLayout(current => {
          const items = [...current[group]], i = items.findIndex(item => item.id === from), j = items.findIndex(item => item.id === to);
          if (i < 0 || j < 0) return current;
          items.splice(j, 0, ...items.splice(i, 1));
          return { ...current, [group]: items };
        });
      }
      function fieldset(group, title) {
        const items = layout[group];
        return h('fieldset', null, h('legend', null, t(title)), ...items.map((item, i) => {
          const name = label(group, item.id);
          return h('div', { key: item.id, className: 'dsh-win-sysmon-edit-row',
            onDragOver: event => { if (drag.current?.group === group) event.preventDefault(); },
            onDrop: event => {
              if (drag.current?.group !== group) return;
              event.preventDefault(); move(group, drag.current.id, item.id); drag.current = null;
            },
          }, h('label', null, h('input', { type: 'checkbox', checked: item.enabled,
            onChange: event => change(group, item.id, { enabled: event.currentTarget.checked }) }), name),
          group === 'brief' ? h('select', { 'aria-label': `${name} · ${t('preview')}`, value: item.style, disabled: item.id === 'uptime',
            onChange: event => change(group, item.id, { style: event.currentTarget.value }) },
          ...stylesByMetric.map(style => h('option', { key: style, value: style }, t(style)))) : h('span'),
          h('button', { type: 'button', disabled: i === 0, 'aria-label': `${t('up')} · ${name}`,
            draggable: i !== 0,
            onDragStart: event => { drag.current = { group, id: item.id }; event.dataTransfer.setData('text/plain', name); },
            onDragEnd: () => { drag.current = null; }, onClick: () => move(group, item.id, items[i - 1]?.id) }, '↑'),
          h('button', { type: 'button', disabled: i === items.length - 1, 'aria-label': `${t('down')} · ${name}`,
            draggable: i === 0,
            onDragStart: event => { drag.current = { group, id: item.id }; event.dataTransfer.setData('text/plain', name); },
            onDragEnd: () => { drag.current = null; }, onClick: () => move(group, item.id, items[i + 1]?.id) }, '↓'));
        }));
      }
      const [position, setPosition] = useState(layout.position);
      const interfaces = new Map(list(data?.networkInterfaces).map(nic => [nic.id, nic.name || nic.id]));
      for (const id of layout.interfaces ?? []) if (!interfaces.has(id)) interfaces.set(id, id);
      return h('div', { className: 'dsh-win-sysmon-edit' },
        h('div', { className: 'dsh-win-sysmon-controls dsh-win-sysmon-edit-actions' },
          h('button', { type: 'button', onClick: () => { store.setLayout(old => ({ ...old, position })); onDone(); } }, t('done')),
          h('button', { type: 'button', onClick: () => { store.setLayout(old => ({ ...normalizeLayout(), position: old.position })); setPosition('footer'); } }, t('reset'))),
        h('p', { className: 'dsh-win-sysmon-note' }, t('panelHelp')),
        h('div', { className: 'dsh-win-sysmon-picker' }, h('label', { htmlFor: `${panelId}-position` }, t('position')),
          h('select', { id: `${panelId}-position`, value: position, 'aria-describedby': `${panelId}-position-help`,
            onChange: event => setPosition(event.currentTarget.value) },
          ...['footer', 'header'].map(pos => h('option', { key: pos, value: pos }, t(pos)))),
          h('p', { id: `${panelId}-position-help`, className: 'dsh-win-sysmon-note' }, t('headerHelp'))),
        h('div', null, h('strong', null, `${t('preview')} `), h(Icon),
          h(Chips, { entries: layout.brief, data, history, t, preview: true })),
        fieldset('brief', 'briefItems'), fieldset('details', 'detailItems'),
        interfaces.size > 0 && h('fieldset', null, h('legend', null, t('network')),
          h('p', { className: 'dsh-win-sysmon-note' }, t('interfacesHelp')),
          h('label', { className: 'dsh-win-sysmon-picker' }, h('span', null, h('input', {
            type: 'checkbox', checked: layout.interfaces === null,
            onChange: event => store.setLayout(old => ({ ...old,
              interfaces: event.currentTarget.checked ? null : [...interfaces.keys()],
            })),
          }), t('allInterfaces'))),
          layout.interfaces !== null && [...interfaces].map(([id, name]) => h('label', { key: id, className: 'dsh-win-sysmon-picker' },
            h('span', null, h('input', { type: 'checkbox', checked: layout.interfaces.includes(id),
              onChange: event => store.setLayout(old => ({ ...old, interfaces: event.currentTarget.checked
                ? [...(old.interfaces ?? []), id] : (old.interfaces ?? []).filter(value => value !== id) })),
            }), name)))),
        h('div', { className: 'dsh-win-sysmon-picker' }, h('label', { htmlFor: `${panelId}-interval` }, t('refreshInterval')),
          h('select', { id: `${panelId}-interval`, value: layout.interval, 'aria-describedby': `${panelId}-interval-help`,
            onChange: event => store.setLayout(old => ({ ...old, interval: event.currentTarget.value })) },
          ...Object.entries(intervalLabels).map(([key, value]) => h('option', { key, value: key }, t(value)))),
          h('p', { id: `${panelId}-interval-help`, className: 'dsh-win-sysmon-note' }, t('refreshHelp'))));
    }

    function Monitor({ wide, locale, position: seat }) {
      const panelId = useId();
      const marker = useRef(null), token = useRef({});
      const [doc, setDoc] = useState(document);
      useEffect(() => { if (marker.current) setDoc(marker.current.ownerDocument); }, []);
      const store = storeFor(doc);
      const supported = typeof doc.defaultView?.HTMLElement.prototype.showPopover === 'function';
      useEffect(() => seat === 'header' && supported ? store.addHeader(token.current) : undefined, [store, seat, supported]);
      const state = useSyncExternalStore(supported ? store.subscribe : subscribeNever, store.snapshot);
      const header = state.layout.position === 'header' ? state.header : null;
      const chosen = header ? seat === 'header' && header === token.current : seat === 'footer';
      return h(React.Fragment, null, h('span', { hidden: true, ref: marker }),
        supported && chosen && h(Widget, { wide, locale, seat, state, store, panelId }));
    }
    const subscribeNever = () => () => {};

    function Widget({ wide, locale, seat, state, store, panelId }) {
      const anchor = useRef(null), panel = useRef(null), briefRef = useRef(null);
      const [open, setOpen] = useState(false);
      const [editing, setEditing] = useState(false);
      const { layout, phase, history, saveFailed } = state;
      const data = state.data && { ...state.data, network: selectedNetwork(state.data, layout.interfaces) };
      useSyncExternalStore(
        React.useCallback(cb => locale.subscribe(cb), [locale]),
        React.useCallback(() => locale.getSnapshot(), [locale]),
      );
      const t = locale.bind(ns);

      useEffect(() => {
        const el = panel.current, button = anchor.current;
        if (!el || !button) return;
        const view = button.ownerDocument.defaultView;
        function position() {
          const box = button.getBoundingClientRect();
          const width = Math.min(396, view.innerWidth - 16);
          const above = box.top - 14, below = view.innerHeight - box.bottom - 14;
          const up = seat === 'footer' ? above >= Math.min(below, 260) : below < Math.min(above, 260);
          el.style.left = `${Math.max(8, Math.min(seat === 'header' ? box.right - width : box.left, view.innerWidth - width - 8))}px`;
          el.style.bottom = up ? `${Math.max(8, view.innerHeight - box.top + 6)}px` : 'auto';
          el.style.top = up ? 'auto' : `${Math.max(8, box.bottom + 6)}px`;
          el.style.maxHeight = `${Math.max(1, up ? above : below)}px`;
        }
        function onToggle(event) {
          const shown = event.newState === 'open';
          setOpen(shown);
          if (shown) position();
          else setEditing(false);
        }
        button.addEventListener('click', position);
        el.addEventListener('toggle', onToggle);
        view.addEventListener('resize', position);
        return () => {
          button.removeEventListener('click', position);
          el.removeEventListener('toggle', onToggle);
          view.removeEventListener('resize', position);
        };
      }, [seat]);

      const brief = wide && layout.brief.some(item => item.enabled);
      useEffect(() => {
        const el = briefRef.current;
        if (!el) return;
        const view = el.ownerDocument.defaultView;
        // Keep full chips in order; once one doesn't fit, all lower priorities are hidden.
        function fit() {
          const outer = el.getBoundingClientRect();
          let clipped = false;
          for (const chip of el.children) {
            const box = chip.getBoundingClientRect();
            clipped ||= box.right > outer.right + .5 || box.left < outer.left - .5;
            chip.style.visibility = clipped ? 'hidden' : '';
          }
        }
        fit();
        if (typeof view.ResizeObserver !== 'function') return;
        const observer = new view.ResizeObserver(fit);
        observer.observe(el);
        for (const chip of el.children) observer.observe(chip);
        return () => observer.disconnect();
      }, [brief, layout.brief]);
      let note = { error: t('unavailable'), loading: t('loading'), forbidden: t('forbidden') }[phase];
      if (data?.supported === false) note = t('unsupported');
      const values = readings(data, t);
      const description = join(...layout.brief.filter(item => item.enabled).map(({ id }) =>
        `${id === 'tx' || id === 'rx' ? t(id) : values[id][0]} ${values[id][1] ?? t('missing')}`));
      const buttonLabel = description ? `${t('title')} · ${description}` : t('title');

      return h(React.Fragment, null,
        h('style', null, styles),
        h('button', {
          type: 'button', ref: anchor, className: 'dsh-win-sysmon-button', popovertarget: panelId,
          'aria-controls': panelId, 'aria-expanded': open, 'aria-label': t('title'),
          'aria-description': description || undefined, title: buttonLabel, 'data-position': seat,
        }, h(Icon), brief && h(Chips, { entries: layout.brief, data, history, t, briefRef })),
        h('section', {
          id: panelId, ref: panel, popover: 'auto', className: 'dsh-win-sysmon-panel',
          'aria-labelledby': `${panelId}-title`,
        }, h('h2', { id: `${panelId}-title` }, t('title')),
        editing ? h(LayoutEditor, { layout, data, history, store, t, panelId, onDone: () => setEditing(false) })
          : h(React.Fragment, null,
            note ? h('p', { className: 'dsh-win-sysmon-note', role: 'status' }, note)
              : open && data?.supported && h(React.Fragment, null,
                h(Sections, { entries: layout.details, data, history, t }),
                data.warming && h('p', { className: 'dsh-win-sysmon-note' }, t('warming')),
                h('p', { className: 'dsh-win-sysmon-note' }, t('partial'))),
            phase !== 'forbidden' && h('div', { className: 'dsh-win-sysmon-controls dsh-win-sysmon-settings' },
              h('button', { type: 'button', onClick: () => setEditing(true) }, t('layout')))),
        h('div', { role: 'status' }, saveFailed && h('p', { className: 'dsh-win-sysmon-note' }, t('saveFailed')))),
      );
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        for (const [lang, entries] of Object.entries(dictionaries)) {
          ctx.effect(() => ctx.locale.register(ns, lang, entries));
        }
        ctx.slots.inject('sidebar.footer.action', () => ctx.slots.register({
          name: 'sidebar.footer.action', id: ns, order: 8,
        }, props => h(Monitor, { wide: props.wide, locale: ctx.locale, position: 'footer' })));
        ctx.slots.inject('conversation.session.header.utilities', () => ctx.slots.register({
          name: 'conversation.session.header.utilities', id: ns, order: 8,
        }, () => h(Monitor, { wide: true, locale: ctx.locale, position: 'header' })));
      },
    };
  },
});
