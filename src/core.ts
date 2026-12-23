export const API_BASE = 'https://quotanerf.micr.dev';
export const DASHBOARD_URL = 'https://quotanerf.micr.dev/';

export type Provider = 'codex' | 'claude' | 'antigravity';
export type WindowType = '5h' | '7d';
export type TimeRange = '7d' | '30d' | '90d';
export type AlertSeverity = 'normal' | 'watching' | 'community_quorum';
export type HarnessSource = 'cli' | 'data_only' | 'not_detected' | 'broken';

export const PROVIDERS: readonly Provider[] = ['codex', 'claude', 'antigravity'];
export const WINDOW_TYPES: readonly WindowType[] = ['5h', '7d'];
export const TIME_RANGES: readonly TimeRange[] = ['7d', '30d', '90d'];

export const PROVIDER_LABELS: Record<Provider, string> = {
  codex: 'Codex',
  claude: 'Claude Code',
  antigravity: 'Antigravity',
};

const TIER_CATALOG: ReadonlyArray<{ readonly tier: string; readonly provider: Provider; readonly label: string }> = [
  { tier: 'plus_20', provider: 'codex', label: 'Codex Plus ($20)' },
  { tier: 'pro_100', provider: 'codex', label: 'Codex Pro ($100)' },
  { tier: 'pro_200', provider: 'codex', label: 'Codex Pro ($200)' },
  { tier: 'pro_500', provider: 'codex', label: 'Codex Pro ($500)' },
  { tier: 'claude_pro_20', provider: 'claude', label: 'Claude Pro ($20)' },
  { tier: 'claude_max_100', provider: 'claude', label: 'Claude Max ($100)' },
  { tier: 'claude_max_200', provider: 'claude', label: 'Claude Ultra ($200)' },
  { tier: 'claude_team_standard', provider: 'claude', label: 'Claude Team Standard ($30)' },
  { tier: 'claude_team_premium', provider: 'claude', label: 'Claude Team Premium ($150)' },
  { tier: 'google_ai_pro_20', provider: 'antigravity', label: 'Google AI Pro ($20)' },
  { tier: 'google_ai_ultra_100', provider: 'antigravity', label: 'Google AI Ultra ($100)' },
  { tier: 'google_ai_ultra_200', provider: 'antigravity', label: 'Google AI Ultra ($200)' },
];

const TIER_LABELS: Record<string, string> = Object.fromEntries(TIER_CATALOG.map((entry) => [entry.tier, entry.label]));

export function tierLabel(tier: string): string {
  return TIER_LABELS[tier] ?? cleanText(tier.replaceAll('_', ' '), 40);
}

export interface ProviderTierSummary {
  provider: Provider;
  plan_tier: string;
  window_type: WindowType;
  delta_vs_yesterday_pct: number | null;
  latest_community_q25_usd: number | null;
  latest_community_q50_usd: number | null;
  ci95_low_usd: number | null;
  ci95_high_usd: number | null;
  iqr_p25_usd: number | null;
  iqr_p75_usd: number | null;
  baseline_7d_usd: number | null;
  delta_vs_7d_pct: number | null;
  matched_delta_pct: number | null;
  unique_contributors_7d: number;
  accepted_bursts_7d: number;
  alert_severity: AlertSeverity;
  updated_at: string;
}

export interface NerfAlert {
  id: string;
  provider: Provider;
  plan_tier: string;
  window_type: WindowType;
  severity: AlertSeverity;
  detected_at: string;
  baseline_7d_usd: number | null;
  current_6h_usd: number | null;
  change_pct: number | null;
  shifted_contributors: number;
  total_contributors: number;
  matched_delta_pct: number | null;
  summary: string;
}

export interface ProviderActivity {
  provider: Provider;
  received: number;
  quota_only: number;
  accepted: number;
  latest: string;
}

export interface DashboardSummary {
  generated_at: string;
  pricing_version: string;
  summaries: ProviderTierSummary[];
  active_alerts: NerfAlert[];
  activity_24h: ProviderActivity[];
}

export interface TimeseriesPoint {
  bucket_utc: string;
  community_q20_usd: number | null;
  community_q25_usd: number | null;
  community_q30_usd: number | null;
  community_q50_usd: number | null;
  ci95_low_usd: number | null;
  ci95_high_usd: number | null;
  iqr_p25_usd: number | null;
  iqr_p75_usd: number | null;
  unique_contributors: number;
  burst_count: number;
  median_output_per_turn: number | null;
  median_reasoning_per_turn: number | null;
}

export interface TimeseriesResponse {
  provider: Provider;
  plan_tier: string;
  window_type: WindowType;
  range: TimeRange;
  generated_at: string;
  points: TimeseriesPoint[];
}

export interface CollectorProviderHealth {
  status: string;
  plan: string | null;
  last_quota_at: string | null;
  last_upload_at: string | null;
  latest_uploaded_usage_at: string | null;
  queued: number;
}

export interface CollectorStatus {
  sharing_enabled: boolean;
  auto_updates: boolean;
  api_base_url: string;
  has_signing_key: boolean;
  proxy: { enabled: boolean } | null;
  collection: {
    last_check_at: string | null;
    check_overdue: boolean;
    providers: Record<string, CollectorProviderHealth>;
  } | null;
  harnesses: Partial<Record<Provider, HarnessSource>>;
  harness_notices: Partial<Record<Provider, string>>;
  plan_tiers: Record<string, string>;
  scheduler_installed: boolean;
}

export interface PreviewPayload {
  provider: string | null;
  plan_tier: string | null;
  window_type: string | null;
  model: string | null;
  reasoning_effort: string | null;
  delta_pct: number | null;
  turns: number | null;
  start_ts: string | null;
  end_ts: string | null;
}

export interface PreviewResult {
  dry_run: true;
  sharing_enabled: boolean;
  endpoint: string | null;
  payload_count: number;
  payloads: PreviewPayload[];
}

export interface Slice {
  provider: Provider;
  tier: string;
  window: WindowType;
}

type Rec = Record<string, unknown>;

const isRecord = (value: unknown): value is Rec => value !== null && typeof value === 'object' && !Array.isArray(value);
const isProvider = (value: unknown): value is Provider =>
  value === 'codex' || value === 'claude' || value === 'antigravity';
const isWindow = (value: unknown): value is WindowType => value === '5h' || value === '7d';
const isRange = (value: unknown): value is TimeRange => value === '7d' || value === '30d' || value === '90d';
const num = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null);
const str = (value: unknown): string | null => (typeof value === 'string' ? cleanText(value, 500) || null : null);
const count = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.trunc(value)) : 0;

function severityOf(value: unknown): AlertSeverity {
  return value === 'watching' || value === 'community_quorum' ? value : 'normal';
}

function parseSummaryRow(raw: unknown): ProviderTierSummary | null {
  if (!isRecord(raw) || !isProvider(raw.provider) || !isWindow(raw.window_type)) return null;
  const planTier = str(raw.plan_tier);
  if (!planTier) return null;
  return {
    provider: raw.provider,
    plan_tier: planTier,
    window_type: raw.window_type,
    delta_vs_yesterday_pct: num(raw.delta_vs_yesterday_pct),
    latest_community_q25_usd: num(raw.latest_community_q25_usd),
    latest_community_q50_usd: num(raw.latest_community_q50_usd),
    ci95_low_usd: num(raw.ci95_low_usd),
    ci95_high_usd: num(raw.ci95_high_usd),
    iqr_p25_usd: num(raw.iqr_p25_usd),
    iqr_p75_usd: num(raw.iqr_p75_usd),
    baseline_7d_usd: num(raw.baseline_7d_usd),
    delta_vs_7d_pct: num(raw.delta_vs_7d_pct),
    matched_delta_pct: num(raw.matched_delta_pct),
    unique_contributors_7d: count(raw.unique_contributors_7d),
    accepted_bursts_7d: count(raw.accepted_bursts_7d),
    alert_severity: severityOf(raw.alert_severity),
    updated_at: str(raw.updated_at) ?? '',
  };
}

function parseAlert(raw: unknown): NerfAlert | null {
  if (!isRecord(raw) || !isProvider(raw.provider) || !isWindow(raw.window_type)) return null;
  const id = str(raw.id);
  const planTier = str(raw.plan_tier);
  const summary = str(raw.summary);
  if (!id || !planTier || !summary) return null;
  return {
    id,
    provider: raw.provider,
    plan_tier: planTier,
    window_type: raw.window_type,
    severity: severityOf(raw.severity),
    detected_at: str(raw.detected_at) ?? '',
    baseline_7d_usd: num(raw.baseline_7d_usd),
    current_6h_usd: num(raw.current_6h_usd),
    change_pct: num(raw.change_pct),
    shifted_contributors: count(raw.shifted_contributors),
    total_contributors: count(raw.total_contributors),
    matched_delta_pct: num(raw.matched_delta_pct),
    summary,
  };
}

export function parseSummaryResponse(input: unknown): DashboardSummary {
  if (!isRecord(input) || !Array.isArray(input.summaries)) throw new Error('Unexpected response from QuotaNerf.');
  const summaries = input.summaries.map(parseSummaryRow).filter((row): row is ProviderTierSummary => row !== null);
  const activeAlerts = Array.isArray(input.active_alerts)
    ? input.active_alerts.map(parseAlert).filter((alert): alert is NerfAlert => alert !== null)
    : [];
  const activity = Array.isArray(input.activity_24h)
    ? input.activity_24h.flatMap((raw): ProviderActivity[] => {
        if (!isRecord(raw) || !isProvider(raw.provider)) return [];
        return [
          {
            provider: raw.provider,
            received: count(raw.received),
            quota_only: count(raw.quota_only),
            accepted: count(raw.accepted),
            latest: str(raw.latest) ?? '',
          },
        ];
      })
    : [];
  return {
    generated_at: str(input.generated_at) ?? '',
    pricing_version: str(input.pricing_version) ?? '',
    summaries,
    active_alerts: activeAlerts,
    activity_24h: activity,
  };
}

function parsePoint(raw: unknown): TimeseriesPoint | null {
  if (!isRecord(raw)) return null;
  const bucket = str(raw.bucket_utc);
  if (!bucket || Number.isNaN(Date.parse(bucket))) return null;
  return {
    bucket_utc: bucket,
    community_q20_usd: num(raw.community_q20_usd),
    community_q25_usd: num(raw.community_q25_usd),
    community_q30_usd: num(raw.community_q30_usd),
    community_q50_usd: num(raw.community_q50_usd),
    ci95_low_usd: num(raw.ci95_low_usd),
    ci95_high_usd: num(raw.ci95_high_usd),
    iqr_p25_usd: num(raw.iqr_p25_usd),
    iqr_p75_usd: num(raw.iqr_p75_usd),
    unique_contributors: count(raw.unique_contributors),
    burst_count: count(raw.burst_count),
    median_output_per_turn: num(raw.median_output_per_turn),
    median_reasoning_per_turn: num(raw.median_reasoning_per_turn),
  };
}

export function parseTimeseriesResponse(input: unknown): TimeseriesResponse {
  if (!isRecord(input) || !Array.isArray(input.points) || !isProvider(input.provider) || !isWindow(input.window_type)) {
    throw new Error('Unexpected response from QuotaNerf.');
  }
  const points = input.points.map(parsePoint).filter((point): point is TimeseriesPoint => point !== null);
  return {
    provider: input.provider,
    plan_tier: str(input.plan_tier) ?? '',
    window_type: input.window_type,
    range: isRange(input.range) ? input.range : '30d',
    generated_at: str(input.generated_at) ?? '',
    points,
  };
}

export function parseCollectorStatus(input: unknown): CollectorStatus {
  if (!isRecord(input)) throw new Error('Unexpected response from the QuotaNerf collector.');
  const harnesses: Partial<Record<Provider, HarnessSource>> = {};
  const rawHarnesses = isRecord(input.harnesses) ? input.harnesses : {};
  for (const provider of PROVIDERS) {
    const value = rawHarnesses[provider];
    if (value === 'cli' || value === 'data_only' || value === 'not_detected' || value === 'broken')
      harnesses[provider] = value;
  }
  const notices: Partial<Record<Provider, string>> = {};
  const rawNotices = isRecord(input.harness_notices) ? input.harness_notices : {};
  for (const provider of PROVIDERS) {
    const value = str(rawNotices[provider]);
    if (value) notices[provider] = value;
  }
  const planTiers: Record<string, string> = {};
  if (isRecord(input.plan_tiers)) {
    for (const [key, value] of Object.entries(input.plan_tiers)) {
      const tier = str(value);
      if (tier) planTiers[key] = tier;
    }
  }
  let collection: CollectorStatus['collection'] = null;
  if (isRecord(input.collection)) {
    const providers: Record<string, CollectorProviderHealth> = {};
    if (isRecord(input.collection.providers)) {
      for (const [key, value] of Object.entries(input.collection.providers)) {
        if (!isRecord(value)) continue;
        providers[key] = {
          status: str(value.status) ?? '',
          plan: str(value.plan),
          last_quota_at: str(value.last_quota_at),
          last_upload_at: str(value.last_upload_at),
          latest_uploaded_usage_at: str(value.latest_uploaded_usage_at),
          queued: count(value.queued),
        };
      }
    }
    collection = {
      last_check_at: str(input.collection.last_check_at),
      check_overdue: input.collection.check_overdue === true,
      providers,
    };
  }
  const proxy = isRecord(input.proxy) ? { enabled: input.proxy.enabled === true } : null;
  return {
    sharing_enabled: input.sharing_enabled === true,
    auto_updates: input.auto_updates !== false,
    api_base_url: str(input.api_base_url) ?? API_BASE,
    has_signing_key: input.has_signing_key === true,
    proxy,
    collection,
    harnesses,
    harness_notices: notices,
    plan_tiers: planTiers,
    scheduler_installed: input.scheduler_installed === true,
  };
}

export function parsePreviewResponse(input: unknown): PreviewResult {
  if (!isRecord(input) || !Array.isArray(input.payloads))
    throw new Error('Unexpected response from the QuotaNerf collector.');
  const payloads = input.payloads.filter(isRecord).map((raw): PreviewPayload => ({
    provider: str(raw.provider),
    plan_tier: str(raw.plan_tier),
    window_type: str(raw.window_type),
    model: str(raw.model),
    reasoning_effort: str(raw.reasoning_effort),
    delta_pct: num(raw.delta_pct),
    turns: num(raw.turns),
    start_ts: str(raw.start_ts),
    end_ts: str(raw.end_ts),
  }));
  return {
    dry_run: true,
    sharing_enabled: input.sharing_enabled === true,
    endpoint: str(input.endpoint),
    payload_count: count(input.payload_count),
    payloads,
  };
}

export function formatUsd(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const sign = value < 0 ? '-' : '';
  return `${sign}$${Math.abs(value).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatAxisUsd(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 10_000) return `$${Math.round(abs / 1000)}k`;
  if (abs >= 1000) return `$${(abs / 1000).toFixed(1)}k`;
  if (abs >= 10) return `$${Math.round(abs)}`;
  if (abs === 0 || Number.isInteger(abs)) return `$${abs}`;
  return `$${abs.toFixed(1)}`;
}

export function formatDelta(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return `${value > 0 ? '+' : ''}${value.toFixed(1)}%`;
}

export function formatCount(value: number): string {
  return value.toLocaleString('en-US');
}

export function relativeTime(iso: string | null | undefined, nowMs: number = Date.now()): string {
  if (!iso) return 'never';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '—';
  const diff = nowMs - ms;
  if (diff <= 0) return 'just now';
  const seconds = Math.floor(diff / 1000);
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days <= 60) return `${days}d ago`;
  return new Date(ms).toISOString().slice(0, 10);
}

export const HARNESS_LABELS: Record<HarnessSource, string> = {
  cli: 'CLI detected',
  broken: 'CLI failed to start',
  data_only: 'Local data only',
  not_detected: 'Not detected',
};

export function severityLabel(severity: AlertSeverity | string): string {
  if (severity === 'community_quorum') return 'Nerf quorum';
  if (severity === 'watching') return 'Watching shift';
  return 'Stable';
}

export function severityTone(severity: AlertSeverity | string): 'success' | 'warning' | 'error' {
  if (severity === 'community_quorum') return 'error';
  if (severity === 'watching') return 'warning';
  return 'success';
}

export function rowsForProvider(summary: DashboardSummary, provider: Provider): ProviderTierSummary[] {
  return summary.summaries.filter((row) => row.provider === provider);
}

export function findSummary(
  summary: DashboardSummary,
  slice: Pick<Slice, 'provider' | 'tier' | 'window'>,
): ProviderTierSummary | null {
  return (
    summary.summaries.find(
      (row) => row.provider === slice.provider && row.plan_tier === slice.tier && row.window_type === slice.window,
    ) ?? null
  );
}

export function availableWindows(summary: DashboardSummary, provider: Provider, tier: string): WindowType[] {
  return WINDOW_TYPES.filter((window) =>
    summary.summaries.some((row) => row.provider === provider && row.plan_tier === tier && row.window_type === window),
  );
}

export function tiersForProvider(summary: DashboardSummary, provider: Provider): string[] {
  const present = new Set(rowsForProvider(summary, provider).map((row) => row.plan_tier));
  const ordered = TIER_CATALOG.filter((entry) => entry.provider === provider && present.has(entry.tier)).map(
    (entry) => entry.tier,
  );
  for (const tier of present) {
    if (!ordered.includes(tier)) ordered.push(tier);
  }
  return ordered;
}

export function tierOptions(
  summary: DashboardSummary,
  provider: Provider,
): Array<{ id: string; label: string; hint: string }> {
  return tiersForProvider(summary, provider).map((tier) => ({
    id: tier,
    label: tierLabel(tier),
    hint: availableWindows(summary, provider, tier).join(' · '),
  }));
}

export function defaultSliceForProvider(summary: DashboardSummary, provider: Provider): Slice | null {
  const rows = rowsForProvider(summary, provider);
  if (rows.length === 0) return null;
  let best: { tier: string; contributors: number; bursts: number; has5h: boolean } | null = null;
  for (const tier of tiersForProvider(summary, provider)) {
    const tierRows = rows.filter((row) => row.plan_tier === tier);
    const contributors = Math.max(...tierRows.map((row) => row.unique_contributors_7d));
    const bursts = tierRows.reduce((total, row) => total + row.accepted_bursts_7d, 0);
    const has5h = tierRows.some((row) => row.window_type === '5h');
    const better =
      best === null ||
      contributors > best.contributors ||
      (contributors === best.contributors && bursts > best.bursts) ||
      (contributors === best.contributors && bursts === best.bursts && has5h && !best.has5h);
    if (better) best = { tier, contributors, bursts, has5h };
  }
  if (!best) return null;
  const windows = availableWindows(summary, provider, best.tier);
  if (windows.length === 0) return null;
  return { provider, tier: best.tier, window: windows.includes('5h') ? '5h' : windows[0]! };
}

export function normalizeSlice(summary: DashboardSummary, candidate: Slice): Slice | null {
  const windows = availableWindows(summary, candidate.provider, candidate.tier);
  if (windows.length > 0) {
    const window = windows.includes(candidate.window) ? candidate.window : windows.includes('5h') ? '5h' : windows[0]!;
    return { provider: candidate.provider, tier: candidate.tier, window };
  }
  return defaultSliceForProvider(summary, candidate.provider);
}

const ANSI = /\u001b(?:\[[0-?]*[ -/]*[@-~]|\][^\u0007\u001b]*(?:\u0007|\u001b\\)?|[@-_])/g;
const CONTROL = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g;

/** Removes escape sequences, so text from the network or a child process cannot control the terminal. */
export function cleanText(text: string, limit = 2000): string {
  const plain = text.replace(ANSI, '').replaceAll('\t', '  ').replace(CONTROL, '').trim();
  return plain.length > limit ? `${plain.slice(0, limit)}…` : plain;
}

/** Turns a sync result into one sentence. */
export function describeSync(input: unknown): string {
  const result = isRecord(input) ? input : {};
  const waiting = `${count(result.payload_count)} waiting`;
  if (result.skipped === 'busy') return 'Another sync is already running. Try again shortly.';
  if (result.uploaded === true) {
    return `Upload finished: ${count(result.accepted)} accepted, ${count(result.diagnostics)} diagnostic, ${count(result.excluded)} excluded.`;
  }
  if (result.sharing_enabled === false) return `Sharing is paused, so nothing was uploaded (${waiting}).`;
  return `No new reports to upload (${waiting}).`;
}

/** The value after `current`, wrapping around. */
export function cycle<Value>(values: readonly Value[], current: Value): Value {
  return values[(values.indexOf(current) + 1) % values.length] ?? current;
}

/** Reads the reason from any thrown value. OpenCode rejects plugin calls with plain `{ type, message }` objects. */
export function errorText(error: unknown): string {
  if (isRecord(error) && error.type === 'rpc.unavailable') {
    return 'The collector controls are not running on the OpenCode server. Add this plugin to opencode.json there, or try again if OpenCode just started.';
  }
  const reason = error instanceof Error || isRecord(error) ? error.message : error;
  return (typeof reason === 'string' && cleanText(reason, 400)) || 'Something went wrong.';
}
