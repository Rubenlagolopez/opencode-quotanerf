import { execFile } from 'node:child_process';
import { homedir } from 'node:os';
import { cleanText } from './core.ts';

const COMMAND_TIMEOUT_MS = 60_000;
const MAX_OUTPUT_BYTES = 4 * 1024 * 1024;

export interface ExecResult {
  ok: boolean;
  exitCode: number | null;
  timedOut: boolean;
  missing: boolean;
  stdout: string;
  stderr: string;
}
export type Runner = (args: readonly string[], signal?: AbortSignal) => Promise<ExecResult>;

export class CollectorError extends Error {}

type Rec = Record<string, unknown>;
const isRecord = (value: unknown): value is Rec => value !== null && typeof value === 'object' && !Array.isArray(value);

/** Runs the published `quotanerf` CLI. Every caller below passes a fixed argument list. */
export const runQuotanerf: Runner = (args, signal) =>
  new Promise((resolve) => {
    const windows = process.platform === 'win32';
    execFile(
      windows ? 'npx.cmd' : 'npx',
      ['--yes', 'quotanerf', ...args],
      {
        // Not the project folder: npx would prefer a `quotanerf` binary or .npmrc found there.
        cwd: homedir(),
        timeout: COMMAND_TIMEOUT_MS,
        maxBuffer: MAX_OUTPUT_BYTES,
        windowsHide: true,
        // Node refuses to start .cmd files without a shell. Safe here because no argument is user input.
        shell: windows,
        signal,
        env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0', npm_config_update_notifier: 'false' },
      },
      (error, stdout, stderr) => {
        const failure = error as (Error & { code?: string | number | null; killed?: boolean }) | null;
        resolve({
          ok: !failure,
          exitCode: failure ? (typeof failure.code === 'number' ? failure.code : null) : 0,
          timedOut: failure?.killed === true,
          missing: failure?.code === 'ENOENT',
          stdout: String(stdout ?? ''),
          stderr: String(stderr ?? ''),
        });
      },
    );
  });

function firstMeaningfulLine(text: string): string | null {
  for (const line of cleanText(text, 20_000).split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || /^npm (warn|notice|error)/i.test(trimmed) || trimmed.startsWith('> ')) continue;
    return trimmed.slice(0, 400);
  }
  return null;
}

export function describeFailure(result: ExecResult): string {
  if (result.timedOut) return `quotanerf did not answer within ${COMMAND_TIMEOUT_MS / 1000} seconds. Try again.`;
  if (result.missing) return 'npx was not found on the OpenCode server. Install Node.js to use the collector.';
  return (
    firstMeaningfulLine(result.stderr) ??
    firstMeaningfulLine(result.stdout) ??
    `quotanerf exited with code ${result.exitCode ?? 'unknown'}.`
  );
}

/** The CLI may print notices around its JSON, so fall back to the outermost object. */
export function parseJsonOutput(text: string): Rec {
  const candidates = [text.trim(), text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)];
  for (const candidate of candidates) {
    try {
      const parsed: unknown = JSON.parse(candidate);
      if (isRecord(parsed)) return parsed;
    } catch {
      // Try the next candidate.
    }
  }
  throw new CollectorError('quotanerf returned output that was not JSON.');
}

async function run(runner: Runner, args: readonly string[], signal?: AbortSignal): Promise<string> {
  const result = await runner(args, signal);
  if (!result.ok) throw new CollectorError(describeFailure(result));
  return result.stdout;
}

const text = (value: unknown) => (typeof value === 'string' ? cleanText(value, 200) : null);
const number = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : null);

export function createCollector(runner: Runner = runQuotanerf) {
  return {
    status: async (signal?: AbortSignal) => parseJsonOutput(await run(runner, ['share', 'status'], signal)),

    preview: async (signal?: AbortSignal) => {
      const parsed = parseJsonOutput(await run(runner, ['--dry-run'], signal));
      const payloads = Array.isArray(parsed.payloads) ? parsed.payloads.filter(isRecord) : [];
      return {
        sharing_enabled: parsed.sharing_enabled === true,
        endpoint: text(parsed.endpoint),
        payload_count: number(parsed.payload_count) ?? payloads.length,
        payloads: payloads.slice(0, 50).map((raw) => ({
          provider: text(raw.provider),
          plan_tier: text(raw.plan_tier),
          window_type: text(raw.window_type),
          model: text(raw.model),
          reasoning_effort: text(raw.reasoning_effort),
          delta_pct: number(raw.delta_pct),
          turns: number(raw.turns),
          start_ts: text(raw.start_ts),
          end_ts: text(raw.end_ts),
        })),
      };
    },

    // Uploads and sharing changes take no signal: stopping them halfway could leave the setup half done.
    sync: async () => {
      const parsed = parseJsonOutput(await run(runner, ['sync', '--json']));
      return {
        uploaded: parsed.uploaded === true,
        skipped: text(parsed.skipped),
        sharing_enabled: typeof parsed.sharing_enabled === 'boolean' ? parsed.sharing_enabled : null,
        payload_count: number(parsed.payload_count),
        accepted: number(parsed.accepted),
        diagnostics: number(parsed.diagnostics),
        excluded: number(parsed.excluded),
      };
    },

    enable: async (updates: boolean) => ({
      output: cleanText(await run(runner, ['share', 'enable', '--updates', updates ? 'on' : 'off'])),
    }),

    disable: async () => ({ output: cleanText(await run(runner, ['share', 'disable'])) }),
  };
}
