import type { BirthdayConfig } from '../types/birthday';
import { validateConfig } from './validation';

export class ConfigError extends Error {
  readonly details: string[];

  constructor(details: string[]) {
    super(details.join(' '));
    this.name = 'ConfigError';
    this.details = details;
  }
}

/** Resolves a site path against the deploy base so sub-folder hosting also works. */
export function assetUrl(path: string, base: string = import.meta.env.BASE_URL): string {
  if (/^https?:/i.test(path)) return path;
  return `${base.replace(/\/$/, '')}/${path.replace(/^\//, '')}`;
}

export async function loadConfig(signal?: AbortSignal): Promise<BirthdayConfig> {
  let response: Response;
  try {
    response = await fetch(assetUrl('/data/birthday.json'), {
      cache: 'no-store',
      ...(signal ? { signal } : {}),
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ConfigError(['data/birthday.json could not be downloaded.']);
  }

  const body = response.ok ? (await response.text()).replace(/^\uFEFF/, '') : '';
  // Some hosts answer a missing file with the home page instead of a 404.
  if (!response.ok || body.trimStart().startsWith('<')) {
    throw new ConfigError(['data/birthday.json was not found on the server.']);
  }

  let raw: unknown;
  try {
    raw = JSON.parse(body);
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'unknown syntax error';
    throw new ConfigError([`birthday.json is not valid JSON: ${reason}`]);
  }

  const result = validateConfig(raw);
  if (!result.ok) throw new ConfigError(result.errors);
  if (result.warnings.length > 0) console.warn('birthday.json:', result.warnings.join(' '));
  return result.config;
}
