export interface WatchlistTeam {
  id: number;
  name: string;
  code: string;
}

export const WATCHLIST_TEAMS: readonly WatchlistTeam[] = [
  { id: 57, name: "Arsenal FC", code: "ARS" },
  { id: 65, name: "Manchester City FC", code: "MCI" },
  { id: 64, name: "Liverpool FC", code: "LIV" },
  { id: 86, name: "Real Madrid CF", code: "RMA" },
  { id: 81, name: "FC Barcelona", code: "BAR" },
] as const;

export const WATCHLIST_IDS = new Set<number>(
  WATCHLIST_TEAMS.map((team) => team.id)
);

export function isWatchlistMatch(homeTeamId: number, awayTeamId: number): boolean {
  return WATCHLIST_IDS.has(homeTeamId) || WATCHLIST_IDS.has(awayTeamId);
}
