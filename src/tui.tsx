import type { RGBA, ScrollBoxRenderable } from '@opentui/core';
import { Plugin, usePlugin } from '@opencode/plugin/tui';
import { createEffect, createMemo, createSignal, For, on, onCleanup, Show } from 'solid-js';
import { fetchSummary, fetchTimeseries } from './api.ts';
import { buildChart, type Tone } from './chart.ts';
import {
  availableWindows,
  cleanText,
  cycle,
  DASHBOARD_URL,
  defaultSliceForProvider,
  describeSync,
  errorText,
  findSummary,
  formatDelta,
  formatUsd,
  HARNESS_LABELS,
  normalizeSlice,
  parseCollectorStatus,
  parsePreviewResponse,
  PROVIDER_LABELS,
  PROVIDERS,
  relativeTime,
  severityLabel,
  severityTone,
  tierLabel,
  tiersForProvider,
  TIME_RANGES,
  type CollectorStatus,
  type DashboardSummary,
  type PreviewResult,
  type Slice,
  type TimeRange,
  type TimeseriesPoint,
  type TimeseriesResponse,
} from './core.ts';
import { QuotaNerfRpc } from './rpc.ts';

const PANEL = 'quotanerf.dashboard';
const REFRESH_MS = 5 * 60_000;
const CLOCK_MS = 10_000;

function describePreview(preview: PreviewResult): string {
  if (preview.payload_count === 0) return 'Nothing is waiting to be sent. Nothing was uploaded.';
  const rows = preview.payloads.slice(0, 8).map((payload) => {
    const parts = [payload.provider, payload.plan_tier, payload.window_type, payload.model, payload.reasoning_effort];
    const usage = [
      payload.delta_pct === null ? null : `${payload.delta_pct}% of quota`,
      payload.turns === null ? null : `${payload.turns} turns`,
    ];
    return `- ${[...parts, ...usage].filter((part) => part !== null).join(' · ')}`;
  });
  const more = preview.payload_count - rows.length;
  if (more > 0) rows.push(`…and ${more} more`);
  return cleanText(['Waiting to be sent (nothing was uploaded):', ...rows].join('\n'));
}

function Dashboard(props: { width: number; close: () => void }) {
  const context = usePlugin();
  const theme = () => context.theme;
  const [saved, save] = context.storage.store<{ slice: Slice | null; range: TimeRange }>('selection', {
    initial: { slice: null, range: '30d' },
  });
  const [summary, setSummary] = createSignal<DashboardSummary>();
  const [summaryError, setSummaryError] = createSignal<string>();
  const [series, setSeries] = createSignal<TimeseriesResponse>();
  const [seriesError, setSeriesError] = createSignal<string>();
  const [status, setStatus] = createSignal<CollectorStatus>();
  const [busy, setBusy] = createSignal<string>();
  const [output, setOutput] = createSignal<{ text: string; failed: boolean }>();
  const [reload, setReload] = createSignal(0);
  const [now, setNow] = createSignal(Date.now());
  const closed = new AbortController();
  onCleanup(() => closed.abort());

  const slice = createMemo<Slice | null>(
    () => {
      const data = summary();
      if (!data) return null;
      const wanted = saved.slice && normalizeSlice(data, { ...saved.slice });
      return (
        wanted ??
        PROVIDERS.map((provider) => defaultSliceForProvider(data, provider)).find((found) => found !== null) ??
        null
      );
    },
    null,
    { equals: (a, b) => JSON.stringify(a) === JSON.stringify(b) },
  );
  const row = createMemo(() => {
    const data = summary();
    const selected = slice();
    return data && selected ? findSummary(data, selected) : null;
  });
  // Room for the padding on both sides, plus the scrollbar that appears when the content does not fit.
  const inner = () => Math.max(20, props.width - 6);

  const refresh = async () => {
    try {
      const data = await fetchSummary(closed.signal);
      setNow(Date.now());
      setSummary(data);
      setSummaryError(undefined);
      setReload((value) => value + 1);
    } catch (error) {
      if (!closed.signal.aborted) setSummaryError(errorText(error));
    }
  };
  void refresh();
  const timer = setInterval(() => void refresh(), REFRESH_MS);
  // Keeps the shown ages honest, also when updates fail and the data on screen gets old.
  const clock = setInterval(() => setNow(Date.now()), CLOCK_MS);
  onCleanup(() => {
    clearInterval(timer);
    clearInterval(clock);
  });

  createEffect(
    on([slice, () => saved.range, reload], ([selected, range]) => {
      if (!selected) return;
      const request = new AbortController();
      onCleanup(() => request.abort());
      const shown = series();
      if (
        shown &&
        (shown.provider !== selected.provider ||
          shown.plan_tier !== selected.tier ||
          shown.window_type !== selected.window ||
          shown.range !== range)
      ) {
        setSeries(undefined);
      }
      fetchTimeseries(selected, range, request.signal).then(
        (data) => {
          if (request.signal.aborted) return;
          setSeries(data);
          setSeriesError(undefined);
        },
        (error) => {
          if (!request.signal.aborted) setSeriesError(errorText(error));
        },
      );
    }),
  );

  const chart = createMemo(() => {
    const data = series();
    return data ? buildChart(data.points, row()?.baseline_7d_usd ?? null, inner(), 10) : null;
  });

  const latest = (value: (point: TimeseriesPoint) => number | null) =>
    series()
      ?.points.map(value)
      .findLast((found) => found !== null);

  const choose = (next: Slice | null) => {
    if (next)
      void save((draft) => {
        draft.slice = { ...next };
      });
  };
  const nextProvider = () => {
    const data = summary();
    const selected = slice();
    if (!data || !selected) return;
    const present = PROVIDERS.filter((provider) => tiersForProvider(data, provider).length > 0);
    choose(defaultSliceForProvider(data, cycle(present, selected.provider)));
  };
  const nextTier = () => {
    const data = summary();
    const selected = slice();
    if (data && selected)
      choose(
        normalizeSlice(data, { ...selected, tier: cycle(tiersForProvider(data, selected.provider), selected.tier) }),
      );
  };
  const nextWindow = () => {
    const data = summary();
    const selected = slice();
    if (data && selected)
      choose({ ...selected, window: cycle(availableWindows(data, selected.provider, selected.tier), selected.window) });
  };
  const nextRange = () =>
    void save((draft) => {
      draft.range = cycle(TIME_RANGES, draft.range);
    });

  const rpc = context.client.rpc(QuotaNerfRpc);
  const target = () => ({ location: context.location ?? context.data.location.default() });
  const loadStatus = async () => setStatus(parseCollectorStatus(await rpc.status({}, target())));
  /** Runs one collector command at a time and shows its result under the chart. */
  const run = async (label: string, action: () => Promise<string | undefined>) => {
    if (busy()) return;
    setBusy(label);
    setOutput(undefined);
    try {
      const text = await action();
      if (text) setOutput({ text: cleanText(text), failed: false });
    } catch (error) {
      setOutput({ text: errorText(error), failed: true });
    } finally {
      setBusy(undefined);
    }
  };
  /** Refreshes the status even when the command failed: enabling can succeed and still report a problem. */
  const change = (action: () => Promise<string>) => async () => {
    try {
      return await action();
    } finally {
      await loadStatus().catch(() => setStatus(undefined));
    }
  };

  const enable = async () => {
    const confirmed = await context.ui.dialog.confirm({
      title: 'Share anonymous usage with QuotaNerf?',
      message:
        'This runs "quotanerf share enable" on the machine that hosts OpenCode. Every 15 minutes it sends your plan, model, token counts, ' +
        'percentage of quota used, session times and a random install ID to quotanerf.micr.dev. It also adds a reader to the Claude Code status line. ' +
        'It does not send prompts, code, file names or credentials.',
      label: { confirm: 'Share', cancel: 'Cancel' },
    });
    if (!confirmed) return;
    const updates = await context.ui.dialog.select({
      title: 'Let the collector update itself?',
      options: [
        { title: 'No', value: false, description: 'Stay on the installed version' },
        { title: 'Yes', value: true, description: 'Check daily for signed updates' },
      ],
    });
    if (updates === undefined) return;
    await run(
      'Turning sharing on…',
      change(async () => {
        await rpc.enable({ updates }, target());
        return 'Sharing is on.';
      }),
    );
  };

  const openCollector = async () => {
    if (busy()) return;
    if (!status()) {
      await run('Checking the collector… the first time can take a minute', async () => {
        await loadStatus();
        return undefined;
      });
    }
    const current = status();
    if (!current || closed.signal.aborted) return;
    const action = await context.ui.dialog.select({
      title: `QuotaNerf collector: sharing is ${current.sharing_enabled ? 'on' : 'off'}`,
      options: [
        { title: 'Preview reports', value: 'preview', description: 'Shows them, sends nothing' },
        ...(current.sharing_enabled
          ? [
              { title: 'Sync now', value: 'sync', description: 'Send waiting reports' },
              { title: 'Pause sharing', value: 'disable', description: 'Stop sending reports' },
            ]
          : [{ title: 'Start sharing…', value: 'enable', description: 'Help the community spot cuts' }]),
        { title: 'Check status again', value: 'status' },
      ],
    });
    if (action === 'preview') {
      await run('Preparing the preview…', async () =>
        describePreview(parsePreviewResponse(await rpc.preview({}, target()))),
      );
    }
    if (action === 'sync')
      await run(
        'Syncing…',
        change(async () => describeSync(await rpc.sync({}, target()))),
      );
    if (action === 'disable')
      await run(
        'Pausing sharing…',
        change(async () => {
          await rpc.disable({}, target());
          return 'Sharing is paused.';
        }),
      );
    if (action === 'enable') await enable();
    if (action === 'status')
      await run('Checking the collector…', async () => {
        await loadStatus();
        return undefined;
      });
  };

  let scroll: ScrollBoxRenderable | undefined;
  context.keymap.layer(() => ({
    priority: 10,
    commands: [
      { bind: 'p', title: 'Next provider', group: 'QuotaNerf', run: nextProvider },
      { bind: 't', title: 'Next plan', group: 'QuotaNerf', run: nextTier },
      { bind: 'w', title: 'Next quota window', group: 'QuotaNerf', run: nextWindow },
      { bind: 'r', title: 'Next time range', group: 'QuotaNerf', run: nextRange },
      { bind: 'u', title: 'Update data', group: 'QuotaNerf', run: () => void refresh() },
      { bind: 'c', title: 'Collector', group: 'QuotaNerf', run: () => void openCollector() },
      { bind: 'up', title: 'Scroll up', group: 'QuotaNerf', run: () => scroll?.scrollBy(-2) },
      { bind: 'down', title: 'Scroll down', group: 'QuotaNerf', run: () => scroll?.scrollBy(2) },
      { bind: 'escape', title: 'Close', group: 'QuotaNerf', run: () => props.close() },
    ],
  }));

  const ink = (kind: Tone): RGBA =>
    ({
      q25: theme().text.feedback.info.base,
      q50: theme().text.feedback.success.base,
      baseline: theme().text.feedback.warning.base,
      axis: theme().text.faint,
      blank: theme().text.faint,
    })[kind];
  const deltaColor = (value: number | null) =>
    value === null || Math.abs(value) < 1
      ? theme().text.muted
      : value < 0
        ? theme().text.feedback.error.base
        : theme().text.feedback.success.base;
  const Key = (item: { name: string; label: string }) => (
    <text fg={theme().text.muted}>
      <span style={{ fg: theme().text.base }}>{item.name}</span> {item.label}
    </text>
  );

  return (
    <box flexDirection="column" width="100%" height="100%" paddingLeft={2} paddingRight={2} paddingTop={1}>
      <box flexDirection="row" justifyContent="space-between" flexShrink={0}>
        <text fg={theme().text.base}>
          <b>QuotaNerf</b>
        </text>
        <text fg={theme().text.faint}>
          {summary()?.generated_at ? `data from ${relativeTime(summary()!.generated_at, now())}` : ''}
        </text>
      </box>
      <scrollbox
        flexGrow={1}
        marginTop={1}
        verticalScrollbarOptions={{
          trackOptions: { backgroundColor: theme().background.base, foregroundColor: theme().scrollbar.base },
        }}
        ref={(element) => {
          scroll = element;
        }}
      >
        <Show when={summaryError()}>
          <text fg={theme().text.feedback.error.base}>{summaryError()} Press u to try again.</text>
        </Show>
        <Show when={!summary() && !summaryError()}>
          <text fg={theme().text.muted}>Loading community data…</text>
        </Show>
        <Show when={summary() && !slice()}>
          <text fg={theme().text.muted}>QuotaNerf has no community data yet.</text>
        </Show>

        <For each={summary()?.active_alerts ?? []}>
          {(alert) => (
            <text fg={theme().text.feedback[severityTone(alert.severity)].base}>
              ! {tierLabel(alert.plan_tier)} {alert.window_type}: {alert.summary}
            </text>
          )}
        </For>

        <Show when={slice()}>
          {(selected) => (
            <box flexDirection="column">
              <text fg={theme().text.muted}>
                {PROVIDER_LABELS[selected().provider]} ·{' '}
                <span style={{ fg: theme().text.base }}>{tierLabel(selected().tier)}</span> · {selected().window} window
                · last {saved.range}
              </text>
              <box flexDirection="row" flexWrap="wrap" columnGap={2} marginTop={1}>
                <text fg={theme().text.base}>
                  <b>{formatUsd(row()?.latest_community_q25_usd)}</b>
                </text>
                <Show
                  when={row()?.baseline_7d_usd != null}
                  fallback={<text fg={theme().text.muted}>no 7-day baseline yet</text>}
                >
                  <text fg={deltaColor(row()?.delta_vs_7d_pct ?? null)}>
                    {formatDelta(row()?.delta_vs_7d_pct)} vs 7-day baseline ({formatUsd(row()?.baseline_7d_usd)})
                  </text>
                </Show>
                <text fg={theme().text.feedback[severityTone(row()?.alert_severity ?? 'normal')].base}>
                  {severityLabel(row()?.alert_severity ?? 'normal')}
                </text>
              </box>
              <text fg={theme().text.muted}>
                API value of one full {selected().window} window, from {row()?.unique_contributors_7d ?? 0} contributors
                in 7 days
              </text>

              <box flexDirection="column" marginTop={1}>
                <Show when={seriesError()}>
                  <text fg={theme().text.feedback.error.base}>{seriesError()} Press u to try again.</text>
                </Show>
                <Show
                  when={chart()}
                  fallback={
                    <text fg={theme().text.muted}>
                      {seriesError() ? '' : series() ? 'Not enough data to draw a chart.' : 'Loading chart…'}
                    </text>
                  }
                >
                  {(drawn) => (
                    <>
                      <For each={drawn().rows}>
                        {(segments) => (
                          <text wrapMode="none">
                            <For each={segments}>
                              {(segment) => <span style={{ fg: ink(segment.tone) }}>{segment.text}</span>}
                            </For>
                          </text>
                        )}
                      </For>
                      <text wrapMode="none" fg={ink('axis')}>
                        {drawn().xAxis}
                      </text>
                      <box flexDirection="row" flexWrap="wrap" columnGap={2}>
                        <text fg={ink('q25')}>
                          ━ cautious (Q25) {formatUsd(latest((point) => point.community_q25_usd))}
                        </text>
                        <text fg={ink('q50')}>
                          ━ median (Q50) {formatUsd(latest((point) => point.community_q50_usd))}
                        </text>
                        <Show when={row()?.baseline_7d_usd != null}>
                          <text fg={ink('baseline')}>┄ 7-day baseline</text>
                        </Show>
                      </box>
                    </>
                  )}
                </Show>
              </box>

              <box flexDirection="column" marginTop={1}>
                <text fg={theme().text.muted} wrapMode="none">
                  {'Plan'.padEnd(Math.max(16, inner() - 29))}
                  {'Win'.padEnd(5)}
                  {'Value'.padStart(11)}
                  {'7d'.padStart(9)}
                </text>
                <For each={summary()!.summaries}>
                  {(item) => {
                    const current = () =>
                      item.provider === selected().provider &&
                      item.plan_tier === selected().tier &&
                      item.window_type === selected().window;
                    const width = () => Math.max(16, inner() - 29);
                    return (
                      <text
                        wrapMode="none"
                        fg={current() ? theme().text.base : theme().text.muted}
                        onMouseUp={() =>
                          choose({ provider: item.provider, tier: item.plan_tier, window: item.window_type })
                        }
                      >
                        {`${current() ? '› ' : '  '}${tierLabel(item.plan_tier)}`.slice(0, width() - 1).padEnd(width())}
                        {item.window_type.padEnd(5)}
                        {formatUsd(item.latest_community_q25_usd).padStart(11)}
                        <span style={{ fg: deltaColor(item.delta_vs_7d_pct) }}>
                          {formatDelta(item.delta_vs_7d_pct).padStart(9)}
                        </span>
                      </text>
                    );
                  }}
                </For>
              </box>
            </box>
          )}
        </Show>

        <box flexDirection="column" marginTop={1}>
          <Show
            when={status()}
            fallback={
              <Show when={!busy() && !output()}>
                <text fg={theme().text.muted}>Press c to check or control the local collector.</text>
              </Show>
            }
          >
            {(current) => (
              <>
                <text fg={theme().text.base}>
                  Local collector: sharing is {current().sharing_enabled ? 'on' : 'off'}
                  <span style={{ fg: theme().text.muted }}>
                    {' '}
                    · last check {relativeTime(current().collection?.last_check_at, now())}
                  </span>
                </text>
                <For each={PROVIDERS}>
                  {(provider) => (
                    <text fg={theme().text.muted}>
                      {' '}
                      {PROVIDER_LABELS[provider]}: {HARNESS_LABELS[current().harnesses[provider] ?? 'not_detected']}
                    </text>
                  )}
                </For>
              </>
            )}
          </Show>
          <Show when={busy()}>
            <text fg={theme().text.feedback.info.base}>{busy()}</text>
          </Show>
          <Show when={output()}>
            {(result) => (
              <text fg={result().failed ? theme().text.feedback.error.base : theme().text.base}>{result().text}</text>
            )}
          </Show>
        </box>
        <text fg={theme().text.faint} marginTop={1}>
          Unofficial plugin. Data and collector by QuotaNerf (Microck and contributors):{' '}
          <a href={DASHBOARD_URL}>{DASHBOARD_URL}</a>
        </text>
      </scrollbox>
      <box flexDirection="row" flexWrap="wrap" columnGap={2} flexShrink={0} paddingTop={1} paddingBottom={1}>
        <Key name="p" label="provider" />
        <Key name="t" label="plan" />
        <Key name="w" label="window" />
        <Key name="r" label="range" />
        <Key name="u" label="update" />
        <Key name="c" label="collector" />
        <Key name="esc" label="close" />
      </box>
    </box>
  );
}

function Page() {
  const context = usePlugin();
  const [width, setWidth] = createSignal(context.renderer.width);
  const resize = (value: number) => setWidth(value);
  context.renderer.on('resize', resize);
  onCleanup(() => context.renderer.off('resize', resize));
  return <Dashboard width={width()} close={() => context.ui.router.navigate({ type: 'home' })} />;
}

export default Plugin.define({
  id: 'quotanerf',
  setup(context) {
    const removePage = context.ui.router.register({ name: 'dashboard', render: () => <Page /> });
    const removePanel = context.ui.slot({
      append: 'session.panel',
      render: (panel) => (
        <Show when={panel.name === PANEL}>
          <Dashboard width={panel.width} close={panel.close} />
        </Show>
      ),
    });
    context.keymap.layer(() => ({
      mode: 'global',
      commands: [
        {
          id: 'quotanerf.open',
          title: 'QuotaNerf: community quota tracker',
          group: 'QuotaNerf',
          palette: true,
          slash: { name: 'quotanerf' },
          run: () => {
            // The panel only exists inside a session; everywhere else, use a full page.
            if (!context.ui.panel.open(PANEL)) context.ui.router.navigate({ type: 'plugin', name: 'dashboard' });
          },
        },
      ],
    }));
    return () => {
      removePage();
      removePanel();
    };
  },
});
