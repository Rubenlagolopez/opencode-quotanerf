import assert from 'node:assert/strict';
import test, { afterEach, mock } from 'node:test';
import { fetchSummary, fetchTimeseries } from '../src/api.ts';

const answer = (reply: () => Response | Promise<Response>) => mock.method(globalThis, 'fetch', async () => reply());
afterEach(() => mock.restoreAll());

test('each way a request can fail has a readable reason', async () => {
  answer(() => new Response('{}', { status: 503 }));
  await assert.rejects(fetchSummary(), /HTTP 503/);
  answer(() => new Response('<html>maintenance'));
  await assert.rejects(fetchSummary(), /could not read/);
  answer(() => Response.json({ hello: 'world' }));
  await assert.rejects(fetchSummary(), /Unexpected response/);
  answer(() => Promise.reject(new TypeError('fetch failed')));
  await assert.rejects(fetchSummary(), /Could not reach/);
});

test('the chart request names the plan, window and range', async () => {
  const call = answer(() => Response.json({ provider: 'codex', window_type: '5h', points: [] }));
  await fetchTimeseries({ provider: 'codex', tier: 'plus_20', window: '5h' }, '90d');
  const url = new URL(String((call.mock.calls[0]!.arguments as unknown[])[0]));
  assert.equal(url.pathname, '/api/v1/dashboard/timeseries');
  assert.deepEqual(Object.fromEntries(url.searchParams), {
    provider: 'codex',
    plan_tier: 'plus_20',
    window_type: '5h',
    range: '90d',
  });
});
