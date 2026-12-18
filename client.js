window.__ModuleLoader__.load({
  id: 'dsh-win-sysmon',
  factory(require) {
    const React = require('react');
    const { createElement: h, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } = React;
    const ns = 'dsh-win-sysmon';
    const endpoint = `/_${ns}/v1/snapshot`;
    const buttonMetricKey = `${ns}.button-metric`;
    const refreshIntervalKey = `${ns}.refresh-interval-ms`;
    const buttonMetrics = ['cpu', 'memory', 'disk', 'tx', 'rx', 'gpu', 'icon'];
    const normalizeMetric = value => buttonMetrics.includes(value) ? value : 'cpu';
    const defaultInterval = '2500';
    const intervalLabels = { 2500: 'seconds2_5', 5000: 'seconds5', 10000: 'seconds10' };
    const normalizeInterval = value => Object.hasOwn(intervalLabels, value) ? value : defaultInterval;
    const dictionaries = {
      en: {
        title: 'System monitor', cpu: 'CPU', memory: 'Memory', disk: 'System drive',
        tx: 'Network TX', rx: 'Network RX', gpu: 'GPU', free: 'Free',
        loading: 'Collecting Windows system metrics…',
        unavailable: 'Could not read system metrics. Retrying…',
        forbidden: 'System metrics are only available to the DSH host owner.',
        unsupported: 'System monitor is only available on Windows.',
        warming: 'CPU and network need a second sample.',
        partial: '— means no current reading.',
        missing: 'Not available',
        buttonMetric: 'Show on button', buttonMemory: 'Memory used', buttonDisk: 'Free space on system drive',
        icon: 'Icon only', memoryShort: 'RAM', diskShort: 'Free',
        wideOnly: 'Expand the sidebar to see the reading on the button.',
        refreshInterval: 'Refresh interval', seconds2_5: '2.5 seconds (default)',
        seconds5: '5 seconds', seconds10: '10 seconds',
        refreshHelp: 'Wait this long after each reading. This tab stops requesting readings while hidden.',
        saveFailed: 'Applied on this page, but could not be saved in this browser.',
      },
      zh: {
        title: '系统监控', cpu: 'CPU', memory: '内存', disk: '系统盘',
        tx: '网络 TX', rx: '网络 RX', gpu: '显卡', free: '剩余',
        loading: '正在采集 Windows 系统数据…',
        unavailable: '暂时无法读取系统数据，正在重试…',
        forbidden: '仅 DSH 主机所有者可查看系统监控数据。',
        unsupported: '系统监控目前仅支持 Windows。',
        warming: 'CPU 和网络速率需等待第二次采样。',
        partial: '— 表示暂无当前读数。',
        missing: '暂无读数',
        buttonMetric: '按钮显示', buttonMemory: '内存已用', buttonDisk: '系统盘剩余空间',
        icon: '仅图标', memoryShort: '内存', diskShort: '剩余',
        wideOnly: '展开侧栏后，按钮上才会显示读数。',
        refreshInterval: '刷新间隔', seconds2_5: '2.5 秒（默认）', seconds5: '5 秒', seconds10: '10 秒',
        refreshHelp: '每轮采集结束后等待所选时长。此标签页不可见时暂停请求。',
        saveFailed: '已在当前页面生效，但未能在此浏览器中保存。',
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
      .dsh-win-sysmon-brief { min-width:0; overflow:hidden; }
      .dsh-win-sysmon-panel {
        position:fixed; inset:auto; margin:0; box-sizing:border-box;
        width:min(276px, calc(100vw - 16px)); max-height:calc(100vh - 16px); overflow:auto;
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
      .dsh-win-sysmon-picker .dsh-win-sysmon-note { margin:0; }
      .dsh-win-sysmon-picker label { color:var(--dsw-alias-label-secondary); }
      .dsh-win-sysmon-picker select {
        width:100%; min-width:0; padding:4px 6px; border:1px solid var(--dsw-alias-border-l2); border-radius:6px;
        background:var(--dsw-alias-bg-overlay); color:var(--dsw-alias-label-primary); font:inherit;
      }
      .dsh-win-sysmon-picker select:focus-visible { outline:2px solid currentColor; outline-offset:1px; }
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

    function usePreference(doc, key, normalize) {
      const view = doc.defaultView;
      function read() {
        try { return normalize(view.localStorage.getItem(key)); }
        catch { return normalize(null); }
      }
      const [choice, setChoice] = useState(read);
      const [saveFailed, setSaveFailed] = useState(false);
      useEffect(() => {
        function sync(event) {
          if (event.key !== key && event.key !== null) return;
          try { if (event.storageArea !== view.localStorage) return; }
          catch { return; }
          setChoice(read());
          setSaveFailed(false);
        }
        setChoice(read());
        setSaveFailed(false);
        view.addEventListener('storage', sync);
        return () => view.removeEventListener('storage', sync);
      }, [view, key, normalize]);
      function select(value) {
        const normalized = normalize(value);
        setChoice(normalized);
        try {
          view.localStorage.setItem(key, normalized);
          setSaveFailed(false);
        } catch {
          setSaveFailed(true);
        }
      }
      return { choice, select, saveFailed };
    }

    function useSnapshot(doc, enabled, intervalMs) {
      const [value, setValue] = useState({ phase: 'loading' });
      const changeInterval = useRef(null);
      useEffect(() => {
        if (!enabled) return;
        const view = doc.defaultView;
        const now = () => view.performance.now();
        let active = true, controller, timer, next;
        let interval = Number(defaultInterval);
        function stop() {
          clearTimeout(timer);
          next = undefined;
          controller?.abort();
          controller = undefined;
        }
        // Retiming a pending read keeps the last completion as its starting point.
        function schedule() {
          clearTimeout(timer);
          if (!next || doc.hidden) return;
          const delay = next.retry ? Math.max(interval, 5_000) : interval;
          timer = setTimeout(refresh, Math.max(0, next.completedAt + delay - now()));
        }
        changeInterval.current = value => {
          interval = value;
          schedule();
        };
        async function refresh() {
          if (!active || doc.hidden || controller) return;
          next = undefined;
          const local = new AbortController();
          controller = local;
          const deadline = setTimeout(() => local.abort(), 9_000);
          let repeat = true, retry = false;
          try {
            const response = await view.fetch(endpoint, {
              signal: local.signal, credentials: 'same-origin', cache: 'no-store',
            });
            if (response.status === 401 || response.status === 403) {
              if (active && controller === local) setValue({ phase: 'forbidden' });
              repeat = false;
              return;
            }
            if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) throw new Error();
            const data = await response.json();
            if (typeof data?.supported !== 'boolean') throw new Error();
            if (active && controller === local) setValue({ phase: 'ready', data });
            if (!data.supported) repeat = false;
          } catch {
            if (active && controller === local) setValue({ phase: 'error' });
            retry = true;
          } finally {
            clearTimeout(deadline);
            if (controller === local) {
              controller = undefined;
              if (active && !doc.hidden && repeat) {
                next = { completedAt: now(), retry };
                schedule();
              }
            }
          }
        }
        function onVisibility() {
          stop();
          if (!doc.hidden) refresh();
        }
        doc.addEventListener('visibilitychange', onVisibility);
        refresh();
        return () => {
          active = false;
          changeInterval.current = null;
          stop();
          doc.removeEventListener('visibilitychange', onVisibility);
        };
      }, [doc, enabled]);
      useEffect(() => { changeInterval.current?.(intervalMs); }, [doc, enabled, intervalMs]);
      return value;
    }

    function Icon() {
      return h('svg', {
        viewBox: '0 0 24 24', width: 16, height: 16, fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round',
        'aria-hidden': true,
      }, h('rect', { x: 3, y: 5, width: 18, height: 14, rx: 3 }),
      h('path', { d: 'M6 12h3l2-4 2 8 2-4h3' }));
    }

    function Monitor({ wide, locale }) {
      const panelId = useId();
      const anchor = useRef(null), panel = useRef(null), briefRef = useRef(null);
      const [doc, setDoc] = useState(document);
      const [open, setOpen] = useState(false);
      const supportedBrowser = typeof doc.defaultView?.HTMLElement.prototype.showPopover === 'function';
      const metric = usePreference(doc, buttonMetricKey, normalizeMetric);
      const interval = usePreference(doc, refreshIntervalKey, normalizeInterval);
      const { phase, data } = useSnapshot(doc, supportedBrowser, Number(interval.choice));
      const { choice } = metric;
      useSyncExternalStore(
        React.useCallback(cb => locale.subscribe(cb), [locale]),
        React.useCallback(() => locale.getSnapshot(), [locale]),
      );
      const t = locale.bind(ns);
      const cpu = percent(data?.cpuPct);

      useEffect(() => {
        if (anchor.current) setDoc(anchor.current.ownerDocument);
      }, []);

      useEffect(() => {
        const el = panel.current, button = anchor.current;
        if (!el || !button) return;
        const view = button.ownerDocument.defaultView;
        function position() {
          const box = button.getBoundingClientRect();
          const width = Math.min(276, view.innerWidth - 16);
          el.style.left = `${Math.max(8, Math.min(box.left, view.innerWidth - width - 8))}px`;
          el.style.bottom = `${Math.max(8, view.innerHeight - box.top + 6)}px`;
          el.style.maxHeight = `${Math.max(60, box.top - 14)}px`;
        }
        function onToggle(event) {
          const shown = event.newState === 'open';
          setOpen(shown);
          if (shown) position();
        }
        button.addEventListener('click', position);
        el.addEventListener('toggle', onToggle);
        view.addEventListener('resize', position);
        return () => {
          button.removeEventListener('click', position);
          el.removeEventListener('toggle', onToggle);
          view.removeEventListener('resize', position);
        };
      }, []);

      const diskLabel = data?.disk?.drive ? `${t('disk')} (${data.disk.drive})` : t('disk');
      const total = data?.memory?.totalBytes, used = data?.memory?.usedBytes;
      const memory = Number.isFinite(used) && Number.isFinite(total) && total > 0
        ? `${format(used / 2 ** 30, 1)} / ${format(total / 2 ** 30, 1)} GB` : null;
      const free = storage(data?.disk?.freeBytes);
      const tx = rate(data?.network?.txBps), rx = rate(data?.network?.rxBps), gpu = percent(data?.gpuPct);
      const rows = [
        [t('cpu'), cpu], [t('memory'), memory], [diskLabel, free && `${t('free')} ${free}`],
        [t('tx'), tx], [t('rx'), rx], [t('gpu'), gpu],
      ];
      const options = {
        cpu: t('cpu'), memory: t('buttonMemory'), disk: t('buttonDisk'),
        tx: t('tx'), rx: t('rx'), gpu: t('gpu'), icon: t('icon'),
      };
      const selected = {
        cpu: [t('cpu'), cpu], memory: [t('memoryShort'), storage(used)],
        disk: [t('diskShort'), free], tx: ['TX', tx], rx: ['RX', rx], gpu: ['GPU', gpu],
      }[choice];
      const brief = wide && selected ? `${selected[0]} ${selected[1]?.replace(' ', '') ?? '—'}` : null;
      useLayoutEffect(() => {
        const el = briefRef.current;
        if (!el) return;
        function fit() { el.style.visibility = el.scrollWidth > el.clientWidth ? 'hidden' : ''; }
        fit();
        const observer = new el.ownerDocument.defaultView.ResizeObserver(fit);
        observer.observe(el);
        return () => observer.disconnect();
      }, [brief]);
      let note = { error: t('unavailable'), loading: t('loading'), forbidden: t('forbidden') }[phase];
      if (data?.supported === false) note = t('unsupported');
      const description = selected && `${options[choice]} ${selected[1] ?? t('missing')}`;
      const buttonLabel = description ? `${t('title')} · ${description}` : t('title');

      if (!supportedBrowser) return null;
      return h(React.Fragment, null,
        h('style', null, styles),
        h('button', {
          type: 'button', ref: anchor, className: 'dsh-win-sysmon-button', popovertarget: panelId,
          'aria-controls': panelId, 'aria-expanded': open, 'aria-label': t('title'),
          'aria-description': description || undefined, title: buttonLabel,
        }, h(Icon), brief && h('span', { ref: briefRef, className: 'dsh-win-sysmon-brief', 'aria-hidden': true }, brief)),
        h('section', {
          id: panelId, ref: panel, popover: 'auto', className: 'dsh-win-sysmon-panel',
          'aria-labelledby': `${panelId}-title`,
        }, h('h2', { id: `${panelId}-title` }, t('title')),
        note ? h('p', { className: 'dsh-win-sysmon-note', role: 'status' }, note)
          : h(React.Fragment, null,
            h('dl', null, rows.map(([label, value]) => h('div', { key: label, className: 'dsh-win-sysmon-row' },
              h('dt', null, label), h('dd', { 'aria-label': value ?? t('missing') }, value ?? '—')))),
            data?.warming && h('p', { className: 'dsh-win-sysmon-note' }, t('warming')),
            rows.some(([, value]) => value === null) && h('p', { className: 'dsh-win-sysmon-note' }, t('partial'))),
        h('div', { className: 'dsh-win-sysmon-settings' },
          h('div', { className: 'dsh-win-sysmon-picker' },
            h('label', { htmlFor: `${panelId}-metric` }, t('buttonMetric')),
            h('select', {
              id: `${panelId}-metric`, value: choice, onChange: event => metric.select(event.currentTarget.value),
              'aria-describedby': !wide ? `${panelId}-wide-only` : undefined,
            },
              buttonMetrics.map(key => h('option', { key, value: key }, options[key]))),
            !wide && h('p', { id: `${panelId}-wide-only`, className: 'dsh-win-sysmon-note' }, t('wideOnly'))),
          h('div', { className: 'dsh-win-sysmon-picker' },
            h('label', { htmlFor: `${panelId}-interval` }, t('refreshInterval')),
            h('select', {
              id: `${panelId}-interval`, value: interval.choice, onChange: event => interval.select(event.currentTarget.value),
              'aria-describedby': `${panelId}-interval-help`,
            }, Object.entries(intervalLabels).map(([key, label]) => h('option', { key, value: key }, t(label)))),
            h('p', { id: `${panelId}-interval-help`, className: 'dsh-win-sysmon-note' }, t('refreshHelp')))),
        h('div', { role: 'status' },
          (metric.saveFailed || interval.saveFailed) && h('p', { className: 'dsh-win-sysmon-note' }, t('saveFailed')))),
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
        }, props => h(Monitor, { wide: props.wide, locale: ctx.locale })));
      },
    };
  },
});
