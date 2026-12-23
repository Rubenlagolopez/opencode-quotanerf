import assert from 'node:assert/strict';
import test from 'node:test';
import { bucketize, buildChart } from '../src/chart.ts';
import { createCollector, describeFailure, parseJsonOutput, type ExecResult } from '../src/collector.ts';
import {
  cleanText,
  cycle,
  describeSync,
  errorText,
  normalizeSlice,
  parseSummaryResponse,
  type TimeseriesPoint,
} from '../src/core.ts';

const result = (over: Partial<ExecResult>): ExecResult => ({
  ok: true,
  exitCode: 0,
  timedOut: false,
  missing: false,
  stdout: '',
  stderr: '',
  ...over,
});
const point = (hour: number, q25: number | null, q50: number | null) =>
  ({
    bucket_utc: new Date(Date.UTC(2026, 11, 1, hour)).toISOString(),
    community_q25_usd: q25,
    community_q50_usd: q50,
  }) as TimeseriesPoint;

test('terminal escape sequences and control characters are removed', () => {
  assert.equal(cleanText('\u001b[31mred\u001b[0m \u001b]0;title\u0007ok\u0007\r'), 'red ok');
  const summary = parseSummaryResponse({
    summaries: [],
    active_alerts: [{ id: 'a', provider: 'codex', plan_tier: 'plus_20', window_type: '5h', summary: '\u001b[2Jdrop' }],
  });
  assert.equal(summary.active_alerts[0]?.summary, 'drop');
});

test('invalid rows are skipped and a bad response throws', () => {
  const row = { provider: 'codex', plan_tier: 'plus_20', window_type: '5h' };
  assert.equal(parseSummaryResponse({ summaries: [row, null, { provider: 'x' }] }).summaries.length, 1);
  assert.throws(() => parseSummaryResponse({ error: 'no' }));
});

test('an unknown plan falls back to one that has data', () => {
  const summary = parseSummaryResponse({
    summaries: [{ provider: 'claude', plan_tier: 'claude_pro_20', window_type: '7d', unique_contributors_7d: 2 }],
  });
  assert.deepEqual(normalizeSlice(summary, { provider: 'claude', tier: '', window: '5h' }), {
    provider: 'claude',
    tier: 'claude_pro_20',
    window: '7d',
  });
  assert.equal(normalizeSlice(summary, { provider: 'codex', tier: '', window: '5h' }), null);
});

test('buckets average, and tell missing samples from missing values', () => {
  const samples = [
    { ts: 0, value: 2 },
    { ts: 0, value: 4 },
    { ts: 2, value: null },
    { ts: 3, value: 9 },
  ];
  assert.deepEqual(bucketize(samples, 4, 0, 3), [3, undefined, null, 9]);
});

test('every chart row has exactly the requested width', () => {
  const points = Array.from({ length: 200 }, (_, i) => point(i, i % 17 === 0 ? null : 20 + Math.sin(i / 9) * 8, 15));
  const chart = buildChart(points, 22, 60, 10)!;
  assert.equal(chart.rows.length, 10);
  for (const row of chart.rows) assert.equal(row.map((run) => run.text).join('').length, 60);
  assert.equal(chart.xAxis.length, 60);
  assert.deepEqual(
    new Set(chart.rows.flat().map((run) => run.tone)),
    new Set(['axis', 'blank', 'q25', 'q50', 'baseline']),
  );
});

test('a rising series is drawn from bottom left to top right', () => {
  const chart = buildChart(
    Array.from({ length: 50 }, (_, i) => point(i, i, null)),
    null,
    47,
    8,
  )!;
  const lines = chart.rows.map((row) =>
    row
      .map((run) => run.text)
      .join('')
      .slice(7),
  );
  assert.ok(lines.at(-1)!.search(/\S/) < lines[0]!.search(/\S/));
});

test('one report, equal values, no data and tiny sizes are handled', () => {
  assert.ok(buildChart([point(0, 5, 5)], null, 40, 5));
  assert.ok(buildChart([point(0, 0, 0), point(1, 0, 0)], 0, 40, 5));
  assert.equal(buildChart([], 4, 40, 5), null);
  assert.equal(buildChart([point(0, null, null)], 4, 40, 5), null);
  assert.equal(buildChart([point(0, 5, 5)], null, 12, 5), null);
});

test('each control runs one fixed command', async () => {
  const calls: string[] = [];
  const collector = createCollector(async (args) => {
    calls.push(args.join(' '));
    return result({ stdout: '{}' });
  });
  await collector.status();
  await collector.preview();
  await collector.sync();
  await collector.enable(false);
  await collector.enable(true);
  await collector.disable();
  assert.deepEqual(calls, [
    'share status',
    '--dry-run',
    'sync --json',
    'share enable --updates off',
    'share enable --updates on',
    'share disable',
  ]);
});

test('the preview drops install ids and signatures', async () => {
  const stdout = JSON.stringify({
    payload_count: 1,
    payloads: [{ provider: 'codex', installation_id: 'secret-id', signature: 'secret-sig' }],
  });
  const preview = await createCollector(async () => result({ stdout })).preview();
  assert.equal(preview.payloads[0]?.provider, 'codex');
  assert.ok(!JSON.stringify(preview).includes('secret'));
});

test('failures are explained and never look like success', async () => {
  assert.match(describeFailure(result({ ok: false, missing: true })), /Node\.js/);
  assert.match(describeFailure(result({ ok: false, timedOut: true })), /60 seconds/);
  assert.equal(describeFailure(result({ ok: false, stderr: 'npm warn old\nreal problem\n' })), 'real problem');
  await assert.rejects(createCollector(async () => result({ ok: false, exitCode: 2 })).disable(), /code 2/);
  assert.deepEqual(parseJsonOutput('notice {x}\n{"a":1}'.slice(11)), { a: 1 });
  assert.throws(() => parseJsonOutput('not json'));
});

test('sync results become one clear sentence', () => {
  assert.match(describeSync({ skipped: 'busy' }), /already running/);
  assert.match(describeSync({ uploaded: true, accepted: 2 }), /2 accepted/);
  assert.match(describeSync({ sharing_enabled: false, payload_count: 3 }), /nothing was uploaded \(3 waiting\)/);
  assert.match(describeSync({}), /No new reports/);
});

test('cycle wraps around and survives an unknown value', () => {
  assert.equal(cycle(['a', 'b'], 'b'), 'a');
  assert.equal(cycle(['a', 'b'], 'x'), 'a');
  assert.equal(cycle([], 'x'), 'x');
});

test('the reason is shown for errors, plugin call failures and unknown values', () => {
  assert.equal(errorText(new Error('broken')), 'broken');
  assert.equal(errorText({ type: 'failed', message: 'simulated upload failure' }), 'simulated upload failure');
  assert.match(errorText({ type: 'rpc.unavailable', message: 'RPC is unavailable: quotanerf' }), /opencode\.json/);
  assert.equal(errorText({}), 'Something went wrong.');
  assert.equal(errorText(undefined), 'Something went wrong.');
});
