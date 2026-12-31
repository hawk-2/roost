/**
 * A build with VITE_STATIC_SITE=1 is the public site: it shows results published by
 * scripts/build_site.py, with icons, minimaps and map meshes but no server. Visitors' own replays
 * are analysed in their browser and stay there (libs/match/local-analysis.ts).
 */
export const STATIC_SITE = import.meta.env.VITE_STATIC_SITE === '1';

export const PRODUCT = 'eVal';

/** Riot's required notice for fan projects. */
export const RIOT_NOTICE =
  "eVal isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games and all associated properties are trademarks or registered trademarks of Riot Games, Inc.";

export const INDEX_URL = '/replays/index.json';

export interface TeamScore { team: string; wins: number }
export interface PublishedMatch { id: string; map: string | null; rounds: number; teams: TeamScore[] }

const ID = /^[0-9a-f]{32}$/;
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

/** The published matches in index.json, skipping anything malformed. */
export function publishedMatches(index: unknown): PublishedMatch[] {
  if (!isObject(index) || !Array.isArray(index.matches)) return [];
  return index.matches.flatMap((entry): PublishedMatch[] => {
    if (!isObject(entry) || typeof entry.id !== 'string' || !ID.test(entry.id)) return [];
    const teams = Array.isArray(entry.teams)
      ? entry.teams.filter((t): t is TeamScore => isObject(t) && typeof t.team === 'string' && typeof t.wins === 'number')
      : [];
    return [{
      id: entry.id,
      map: typeof entry.map === 'string' ? entry.map : null,
      rounds: typeof entry.rounds === 'number' ? entry.rounds : 0,
      teams,
    }];
  });
}

export function matchLabel(match: PublishedMatch): string {
  const score = match.teams.map(t => `${t.team} ${t.wins}`).join(', ');
  const rounds = `${match.rounds} round${match.rounds === 1 ? '' : 's'}`;
  return `${match.map ?? 'Unknown map'}: ${score ? `${score}, ` : ''}${rounds}`;
}
