import {
  API_BASE,
  parseSummaryResponse,
  parseTimeseriesResponse,
  type DashboardSummary,
  type Slice,
  type TimeRange,
  type TimeseriesResponse,
} from './core.ts';

const TIMEOUT_MS = 15_000;

async function getJson(path: string, signal?: AbortSignal): Promise<unknown> {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  try {
    const response = await fetch(`${API_BASE}${path}`, {
      headers: { accept: 'application/json' },
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    if (!response.ok) throw new Error(`QuotaNerf answered HTTP ${response.status}.`);
    return await response.json();
  } catch (error) {
    if (timeout.aborted) throw new Error('QuotaNerf took too long to answer.');
    if (error instanceof SyntaxError) throw new Error('QuotaNerf sent a response this plugin could not read.');
    if (error instanceof TypeError) throw new Error('Could not reach quotanerf.micr.dev.');
    throw error;
  }
}

export async function fetchSummary(signal?: AbortSignal): Promise<DashboardSummary> {
  return parseSummaryResponse(await getJson('/api/v1/dashboard/summary', signal));
}

export async function fetchTimeseries(
  slice: Slice,
  range: TimeRange,
  signal?: AbortSignal,
): Promise<TimeseriesResponse> {
  const query = new URLSearchParams({
    provider: slice.provider,
    plan_tier: slice.tier,
    window_type: slice.window,
    range,
  });
  return parseTimeseriesResponse(await getJson(`/api/v1/dashboard/timeseries?${query}`, signal));
}
