import { readLocalFile } from './local-store';
import { STATIC_SITE } from './site';
import type { DuelClip, Findings, Insights, Match, Overview, Report, Terrain, Utility } from './types';

const REPLAY_ID = /^[0-9a-f]{32}$/;
const DUEL_ID = /^[a-z0-9-]{1,64}$/;

export class LoadError extends Error {}

const STILL_PROCESSING = 'That replay is still being processed. Reload in a moment.';

async function json<T>(url: string): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url);
  } catch {
    throw new LoadError('Could not reach the server. Check that it is running.');
  }
  if (response.status === 404) throw new LoadError(STATIC_SITE
    ? "That match isn't here. A match you analyzed opens only in the browser you used."
    : 'That replay was not found. It may have expired.');
  if (response.status === 409) throw new LoadError(STILL_PROCESSING);
  if (!response.ok) throw new LoadError(`The server answered ${response.status} ${response.statusText}.`);
  return response.json() as Promise<T>;
}

export function isReplayId(value: string | null): value is string {
  return value !== null && REPLAY_ID.test(value);
}

export function isDuelId(value: string | null): value is string {
  return value !== null && DUEL_ID.test(value);
}

/** Where a replay's results are: the server's API, or the files published with the static site. */
export function replayBase(replayId: string, staticSite = STATIC_SITE): string {
  if (!isReplayId(replayId)) throw new LoadError('That is not a valid replay link.');
  return staticSite ? `/replays/${replayId}/` : `/api/replays/${replayId}/`;
}

export async function loadMatch(replayId: string): Promise<Match> {
  const url = `${replayBase(replayId)}match.json`;
  const local = await readLocalFile<Match>(replayId, 'match.json');
  if (local) return local;
  try {
    return await json<Match>(url);
  } catch (error) {
    // 409 means "not done": say whether it failed or is still running.
    if (STATIC_SITE || !(error instanceof LoadError) || error.message !== STILL_PROCESSING) throw error;
    const status = await json<{ status: string; error?: string | null }>(`/api/replays/${replayId}`).catch(() => null);
    if (status?.status === 'failed') {
      const reason = (status.error || 'unknown error').replace(/[.\s]+$/, '');
      throw new LoadError(`This replay could not be analysed: ${reason}. Try uploading it again.`);
    }
    throw error;
  }
}

/** Load the whole-match overview named by match.json, if there is one. */
export function loadOverview(replayId: string, path: string): Promise<Overview> {
  return loadInside<Overview>(replayId, path);
}

/** Load the rows behind the analysis pages, named by match.json. */
export function loadInsights(replayId: string, path: string): Promise<Insights> {
  return loadInside<Insights>(replayId, path);
}

/** Load the scoreboard, round events and insights, named by match.json. */
export function loadReport(replayId: string, path: string): Promise<Report> {
  return loadInside<Report>(replayId, path);
}

/** Load what each player could have done better, moment by moment, named by match.json. */
export function loadFindings(replayId: string, path: string): Promise<Findings> {
  return loadInside<Findings>(replayId, path);
}

/** Load what abilities put on the map, named by match.json. */
export function loadUtility(replayId: string, path: string): Promise<Utility> {
  return loadInside<Utility>(replayId, path);
}

/** Load the floor heights for the stand-in 3D map, named by match.json. */
export function loadTerrain(replayId: string, path: string): Promise<Terrain> {
  return loadInside<Terrain>(replayId, path);
}

/** Load one duel's clip. The path comes from match.json and must stay inside this replay's folder. */
export function loadClip(replayId: string, clipPath: string): Promise<DuelClip> {
  return loadInside<DuelClip>(replayId, clipPath);
}

/** Every result file but match.json comes through here: from this device if it's here, else fetched. */
async function loadInside<T>(replayId: string, path: string): Promise<T> {
  const base = new URL(replayBase(replayId), window.location.origin);
  const url = new URL(path, base);
  if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname)) {
    throw new LoadError('The replay points at a file outside its folder.');
  }
  const local = await readLocalFile<T>(replayId, url.pathname.slice(base.pathname.length));
  if (local) return local;
  return json<T>(url.href);
}

/** The duel to open first: the one asked for, whoever is in it, else the most important one of `player`'s. */
export function pickDuel(match: Pick<Match, 'duels'>, wanted: string | null, player: string | null = null): Match['duels'][number] | undefined {
  if (isDuelId(wanted)) {
    const found = match.duels.find(d => d.duel_id === wanted);
    if (found) return found;
  }
  return match.duels.filter(d => !player || d.subject_id === player || d.opponent_id === player).sort((a, b) => b.importance - a.importance || a.start_ms - b.start_ms)[0];
}
