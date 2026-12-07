import { HistoricalH2HMatch } from "./h2h.js";
import { SlateMatch } from "./scanner.js";

const BASE_URL = "https://api.football-data.org/v4";
const H2H_PRECHECK_MIN_WIN_PROB = 55;

interface ApiMatch {
  id: number;
  utcDate?: string;
  status: string;
  competition: { code: string; name: string };
  homeTeam: { id: number; name: string };
  awayTeam: { id: number; name: string };
  score: {
    fullTime: { home: number | null; away: number | null };
  };
}

interface Head2HResponse {
  aggregates?: {
    numberOfMatches?: number;
    totalGoals?: number;
  };
  matches?: ApiMatch[];
}

interface StandingRow {
  team: { id: number; name: string };
  playedGames: number;
  goalsFor: number;
  goalsAgainst: number;
}

interface StandingsResponse {
  standings: Array<{
    type: string;
    table: StandingRow[];
  }>;
}

interface LeagueBaseline {
  avgHomeGoals: number;
  avgAwayGoals: number;
  homeStats: Map<number, { played: number; attackAvg: number; defenseAvg: number }>;
  awayStats: Map<number, { played: number; attackAvg: number; defenseAvg: number }>;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchJson<T>(endpoint: string, apiKey: string): Promise<T> {
  const response = await fetch(`${BASE_URL}${endpoint}`, {
    headers: { "X-Auth-Token": apiKey },
  });

  if (!response.ok) {
    const bodyText = await response.text().catch(() => "");
    throw new Error(
      `API error ${response.status} on ${endpoint}${response.statusText ? ` (${response.statusText})` : ""}${bodyText ? `: ${bodyText}` : ""}`
    );
  }

  return (await response.json()) as T;
}

async function getLeagueBaseline(
  competitionCode: string,
  apiKey: string
): Promise<LeagueBaseline | null> {
  let data: StandingsResponse;
  try {
    data = await fetchJson<StandingsResponse>(
      `/competitions/${competitionCode}/standings`,
      apiKey
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (message.includes("API error 404")) {
      console.warn(`Skipping ${competitionCode}: no standings table available (404).`);
      return null;
    }
    throw err;
  }

  const homeTable = data.standings.find((s) => s.type === "HOME")?.table ?? [];
  const awayTable = data.standings.find((s) => s.type === "AWAY")?.table ?? [];
  const totalTable = data.standings.find((s) => s.type === "TOTAL")?.table ?? [];

  const homeStats = new Map<number, { played: number; attackAvg: number; defenseAvg: number }>();
  const awayStats = new Map<number, { played: number; attackAvg: number; defenseAvg: number }>();

  if (homeTable.length > 0 && awayTable.length > 0) {
    let totalHomeGoals = 0;
    let totalHomeGames = 0;

    for (const row of homeTable) {
      if (row.playedGames > 0) {
        homeStats.set(row.team.id, {
          played: row.playedGames,
          attackAvg: row.goalsFor / row.playedGames,
          defenseAvg: row.goalsAgainst / row.playedGames,
        });
        totalHomeGoals += row.goalsFor;
        totalHomeGames += row.playedGames;
      }
    }

    let totalAwayGoals = 0;
    let totalAwayGames = 0;

    for (const row of awayTable) {
      if (row.playedGames > 0) {
        awayStats.set(row.team.id, {
          played: row.playedGames,
          attackAvg: row.goalsFor / row.playedGames,
          defenseAvg: row.goalsAgainst / row.playedGames,
        });
        totalAwayGoals += row.goalsFor;
        totalAwayGames += row.playedGames;
      }
    }

    return {
      avgHomeGoals: totalHomeGames > 0 ? totalHomeGoals / totalHomeGames : 1.5,
      avgAwayGoals: totalAwayGames > 0 ? totalAwayGoals / totalAwayGames : 1.2,
      homeStats,
      awayStats,
    };
  }

  if (totalTable.length === 0) {
    console.warn(`Skipping ${competitionCode}: no TOTAL standings table found.`);
    return null;
  }

  let leagueGoals = 0;
  let leagueTeamGames = 0;

  for (const row of totalTable) {
    if (row.playedGames > 0) {
      const avgFor = row.goalsFor / row.playedGames;
      const avgAgainst = row.goalsAgainst / row.playedGames;

      homeStats.set(row.team.id, {
        played: row.playedGames,
        attackAvg: avgFor * 1.12,
        defenseAvg: avgAgainst * 0.88,
      });

      awayStats.set(row.team.id, {
        played: row.playedGames,
        attackAvg: avgFor * 0.88,
        defenseAvg: avgAgainst * 1.12,
      });

      leagueGoals += row.goalsFor;
      leagueTeamGames += row.playedGames;
    }
  }

  const avgGoalsPerTeamGame = leagueTeamGames > 0 ? leagueGoals / leagueTeamGames : 1.35;

  return {
    avgHomeGoals: avgGoalsPerTeamGame * 1.12,
    avgAwayGoals: avgGoalsPerTeamGame * 0.88,
    homeStats,
    awayStats,
  };
}

async function getH2HMeetings(
  matchId: number,
  apiKey: string,
  fallbackDateIso: string
): Promise<HistoricalH2HMatch[]> {
  let data: Head2HResponse;
  try {
    data = await fetchJson<Head2HResponse>(
      `/matches/${matchId}/head2head?limit=10`,
      apiKey
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (message.includes("API error 404")) {
      return [];
    }
    throw err;
  }

  const completed: HistoricalH2HMatch[] = [];

  for (const m of data.matches ?? []) {
    const homeGoals = m.score?.fullTime?.home;
    const awayGoals = m.score?.fullTime?.away;
    const notUpcoming =
      m.status !== "SCHEDULED" &&
      m.status !== "TIMED" &&
      m.status !== "POSTPONED";

    if (
      notUpcoming &&
      typeof homeGoals === "number" &&
      typeof awayGoals === "number" &&
      m.homeTeam?.name &&
      m.awayTeam?.name
    ) {
      completed.push({
        date: m.utcDate ? m.utcDate.slice(0, 10) : fallbackDateIso,
        homeTeam: m.homeTeam.name,
        awayTeam: m.awayTeam.name,
        homeGoals,
        awayGoals,
      });
    }
  }

  return completed;
}

function poissonPmf(k: number, lambda: number): number {
  let logProb = -lambda + k * Math.log(Math.max(lambda, 1e-6));
  for (let i = 2; i <= k; i++) {
    logProb -= Math.log(i);
  }
  return Math.exp(logProb);
}

function getSeasonFormPeakWinProb(
  baseline: LeagueBaseline,
  homeStats: { played: number; attackAvg: number; defenseAvg: number },
  awayStats: { played: number; attackAvg: number; defenseAvg: number }
): number {
  const homeAttackStrength = homeStats.attackAvg / Math.max(baseline.avgHomeGoals, 0.2);
  const awayDefenseWeakness = awayStats.defenseAvg / Math.max(baseline.avgHomeGoals, 0.2);
  const awayAttackStrength = awayStats.attackAvg / Math.max(baseline.avgAwayGoals, 0.2);
  const homeDefenseWeakness = homeStats.defenseAvg / Math.max(baseline.avgAwayGoals, 0.2);

  const lambdaHome = Math.max(0.15, baseline.avgHomeGoals * homeAttackStrength * awayDefenseWeakness);
  const lambdaAway = Math.max(0.15, baseline.avgAwayGoals * awayAttackStrength * homeDefenseWeakness);

  const maxGoals = 8;
  let homeWinProb = 0;
  let awayWinProb = 0;

  for (let h = 0; h <= maxGoals; h++) {
    const pHome = poissonPmf(h, lambdaHome);
    for (let a = 0; a <= maxGoals; a++) {
      const prob = pHome * poissonPmf(a, lambdaAway);
      if (h > a) homeWinProb += prob;
      else if (a > h) awayWinProb += prob;
    }
  }

  return Math.max(homeWinProb, awayWinProb) * 100;
}

export async function fetchLiveSlate(
  dateIso: string,
  apiKey: string,
  requestDelayMs: number = 6500
): Promise<SlateMatch[]> {
  const fixturesData = await fetchJson<{ matches: ApiMatch[] }>(
    `/matches?date=${dateIso}`,
    apiKey
  );

  const scheduled = (fixturesData.matches ?? []).filter(
    (m) => m.status === "SCHEDULED" || m.status === "TIMED"
  );

  console.log(`Found ${scheduled.length} scheduled/timed fixtures on ${dateIso}.`);

  const leagueCache = new Map<string, LeagueBaseline | null>();
  const slate: SlateMatch[] = [];
  const referenceDate = new Date(`${dateIso}T00:00:00Z`);

  for (let i = 0; i < scheduled.length; i++) {
    const match = scheduled[i];
    const progress = `[${i + 1}/${scheduled.length}]`;
    const compCode = match.competition.code;

    if (!leagueCache.has(compCode)) {
      console.log(`${progress} Fetching standings baseline for ${compCode}...`);
      await sleep(requestDelayMs);
      const baseline = await getLeagueBaseline(compCode, apiKey);
      leagueCache.set(compCode, baseline);
    }

    const baseline = leagueCache.get(compCode);
    if (!baseline) {
      continue;
    }

    const homeTeamStats = baseline.homeStats.get(match.homeTeam.id);
    const awayTeamStats = baseline.awayStats.get(match.awayTeam.id);

    if (!homeTeamStats || !awayTeamStats) {
      console.log(
        `${progress} Skipping ${match.homeTeam.name} vs ${match.awayTeam.name} (${compCode}): missing team standings.`
      );
      continue;
    }

    const peakSeasonWinProb = getSeasonFormPeakWinProb(
      baseline,
      homeTeamStats,
      awayTeamStats
    );

    let h2hMeetings: HistoricalH2HMatch[] = [];

    if (peakSeasonWinProb >= H2H_PRECHECK_MIN_WIN_PROB) {
      console.log(
        `${progress} ${match.homeTeam.name} vs ${match.awayTeam.name} (${compCode}) — season peak ${peakSeasonWinProb.toFixed(1)}%, fetching H2H...`
      );
      await sleep(requestDelayMs);
      h2hMeetings = await getH2HMeetings(match.id, apiKey, dateIso);
      console.log(`${progress} Found ${h2hMeetings.length} completed H2H meetings.`);
    } else {
      console.log(
        `${progress} ${match.homeTeam.name} vs ${match.awayTeam.name} (${compCode}) — season peak ${peakSeasonWinProb.toFixed(1)}% < ${H2H_PRECHECK_MIN_WIN_PROB}%, skipping H2H.`
      );
    }

    slate.push({
      id: String(match.id),
      league: match.competition.name,
      homeTeam: match.homeTeam.name,
      awayTeam: match.awayTeam.name,
      leagueAvgHomeGoals: Number(baseline.avgHomeGoals.toFixed(3)),
      leagueAvgAwayGoals: Number(baseline.avgAwayGoals.toFixed(3)),
      homeAttackAvg: Number(homeTeamStats.attackAvg.toFixed(3)),
      homeDefenseAvg: Number(homeTeamStats.defenseAvg.toFixed(3)),
      awayAttackAvg: Number(awayTeamStats.attackAvg.toFixed(3)),
      awayDefenseAvg: Number(awayTeamStats.defenseAvg.toFixed(3)),
      h2hMeetings,
      referenceDate,
      gamesPlayedHome: homeTeamStats.played,
      gamesPlayedAway: awayTeamStats.played,
    });
  }

  return slate;
}

