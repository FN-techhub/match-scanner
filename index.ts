import { fetchLiveSlate } from "./apiAdapter.js";
import { SlateMatch, scanTopDailyWinners } from "./scanner.js";

const referenceDate = new Date("2026-11-27");

const sampleSlate: SlateMatch[] = [
  {
    id: "M01",
    league: "Premier League",
    homeTeam: "Man City",
    awayTeam: "Burnley",
    leagueAvgHomeGoals: 1.55,
    leagueAvgAwayGoals: 1.25,
    homeAttackAvg: 2.45,
    homeDefenseAvg: 0.72,
    awayAttackAvg: 0.85,
    awayDefenseAvg: 1.95,
    referenceDate,
    h2hMeetings: [
      { date: "2026-08-22", homeTeam: "Burnley", awayTeam: "Man City", homeGoals: 0, awayGoals: 3 },
      { date: "2026-01-31", homeTeam: "Man City", awayTeam: "Burnley", homeGoals: 3, awayGoals: 1 },
      { date: "2025-08-11", homeTeam: "Burnley", awayTeam: "Man City", homeGoals: 0, awayGoals: 3 },
      { date: "2024-03-18", homeTeam: "Man City", awayTeam: "Burnley", homeGoals: 6, awayGoals: 0 },
    ],
    gamesPlayedHome: 12,
    gamesPlayedAway: 12,
  },
  {
    id: "M02",
    league: "La Liga",
    homeTeam: "Real Madrid",
    awayTeam: "Alaves",
    leagueAvgHomeGoals: 1.48,
    leagueAvgAwayGoals: 1.12,
    homeAttackAvg: 2.3,
    homeDefenseAvg: 0.68,
    awayAttackAvg: 0.8,
    awayDefenseAvg: 1.75,
    referenceDate,
    h2hMeetings: [
      { date: "2026-09-24", homeTeam: "Real Madrid", awayTeam: "Alaves", homeGoals: 3, awayGoals: 2 },
      { date: "2026-05-14", homeTeam: "Real Madrid", awayTeam: "Alaves", homeGoals: 5, awayGoals: 0 },
      { date: "2025-12-21", homeTeam: "Alaves", awayTeam: "Real Madrid", homeGoals: 0, awayGoals: 1 },
    ],
    gamesPlayedHome: 13,
    gamesPlayedAway: 13,
  },
  {
    id: "M03",
    league: "Bundesliga",
    homeTeam: "Bayern Munich",
    awayTeam: "Bochum",
    leagueAvgHomeGoals: 1.72,
    leagueAvgAwayGoals: 1.38,
    homeAttackAvg: 2.85,
    homeDefenseAvg: 0.85,
    awayAttackAvg: 0.95,
    awayDefenseAvg: 2.25,
    referenceDate,
    h2hMeetings: [
      { date: "2026-10-27", homeTeam: "Bochum", awayTeam: "Bayern Munich", homeGoals: 0, awayGoals: 5 },
      { date: "2026-02-18", homeTeam: "Bochum", awayTeam: "Bayern Munich", homeGoals: 3, awayGoals: 2 },
      { date: "2025-09-23", homeTeam: "Bayern Munich", awayTeam: "Bochum", homeGoals: 7, awayGoals: 0 },
    ],
    gamesPlayedHome: 11,
    gamesPlayedAway: 11,
  },
  {
    id: "M04",
    league: "Serie A",
    homeTeam: "Inter Milan",
    awayTeam: "Empoli",
    leagueAvgHomeGoals: 1.45,
    leagueAvgAwayGoals: 1.15,
    homeAttackAvg: 2.2,
    homeDefenseAvg: 0.65,
    awayAttackAvg: 0.78,
    awayDefenseAvg: 1.65,
    referenceDate,
    h2hMeetings: [
      { date: "2026-10-30", homeTeam: "Empoli", awayTeam: "Inter Milan", homeGoals: 0, awayGoals: 3 },
      { date: "2026-04-01", homeTeam: "Inter Milan", awayTeam: "Empoli", homeGoals: 2, awayGoals: 0 },
      { date: "2025-09-24", homeTeam: "Empoli", awayTeam: "Inter Milan", homeGoals: 0, awayGoals: 1 },
    ],
    gamesPlayedHome: 12,
    gamesPlayedAway: 12,
  },
  {
    id: "M05",
    league: "Ligue 1",
    homeTeam: "PSG",
    awayTeam: "Angers",
    leagueAvgHomeGoals: 1.5,
    leagueAvgAwayGoals: 1.2,
    homeAttackAvg: 2.4,
    homeDefenseAvg: 0.75,
    awayAttackAvg: 0.82,
    awayDefenseAvg: 1.85,
    referenceDate,
    h2hMeetings: [
      { date: "2026-11-09", homeTeam: "Angers", awayTeam: "PSG", homeGoals: 2, awayGoals: 4 },
      { date: "2024-04-21", homeTeam: "Angers", awayTeam: "PSG", homeGoals: 1, awayGoals: 2 },
    ],
    gamesPlayedHome: 11,
    gamesPlayedAway: 11,
  },
  {
    id: "M06",
    league: "Eredivisie",
    homeTeam: "PSV",
    awayTeam: "Almere City",
    leagueAvgHomeGoals: 1.68,
    leagueAvgAwayGoals: 1.32,
    homeAttackAvg: 2.75,
    homeDefenseAvg: 0.7,
    awayAttackAvg: 0.88,
    awayDefenseAvg: 2.1,
    referenceDate,
    h2hMeetings: [],
    gamesPlayedHome: 12,
    gamesPlayedAway: 12,
  },
  {
    id: "M07",
    league: "Primeira Liga",
    homeTeam: "Sporting CP",
    awayTeam: "Farense",
    leagueAvgHomeGoals: 1.52,
    leagueAvgAwayGoals: 1.18,
    homeAttackAvg: 2.45,
    homeDefenseAvg: 0.62,
    awayAttackAvg: 0.75,
    awayDefenseAvg: 1.8,
    referenceDate,
    h2hMeetings: [
      { date: "2026-08-23", homeTeam: "Farense", awayTeam: "Sporting CP", homeGoals: 0, awayGoals: 5 },
      { date: "2026-03-03", homeTeam: "Sporting CP", awayTeam: "Farense", homeGoals: 3, awayGoals: 2 },
    ],
    gamesPlayedHome: 11,
    gamesPlayedAway: 11,
  },
  {
    id: "M08",
    league: "Scottish Prem",
    homeTeam: "Celtic",
    awayTeam: "Ross County",
    leagueAvgHomeGoals: 1.58,
    leagueAvgAwayGoals: 1.22,
    homeAttackAvg: 2.6,
    homeDefenseAvg: 0.6,
    awayAttackAvg: 0.72,
    awayDefenseAvg: 1.9,
    referenceDate,
    h2hMeetings: [
      { date: "2026-10-06", homeTeam: "Ross County", awayTeam: "Celtic", homeGoals: 1, awayGoals: 2 },
      { date: "2026-01-27", homeTeam: "Celtic", awayTeam: "Ross County", homeGoals: 1, awayGoals: 0 },
      { date: "2025-11-04", homeTeam: "Ross County", awayTeam: "Celtic", homeGoals: 0, awayGoals: 3 },
    ],
    gamesPlayedHome: 12,
    gamesPlayedAway: 12,
  },
  {
    id: "M09",
    league: "Premier League",
    homeTeam: "Southampton",
    awayTeam: "Arsenal",
    leagueAvgHomeGoals: 1.55,
    leagueAvgAwayGoals: 1.25,
    homeAttackAvg: 0.9,
    homeDefenseAvg: 1.85,
    awayAttackAvg: 2.1,
    awayDefenseAvg: 0.78,
    referenceDate,
    h2hMeetings: [
      { date: "2026-10-05", homeTeam: "Arsenal", awayTeam: "Southampton", homeGoals: 3, awayGoals: 1 },
      { date: "2024-04-21", homeTeam: "Arsenal", awayTeam: "Southampton", homeGoals: 3, awayGoals: 3 },
    ],
    gamesPlayedHome: 12,
    gamesPlayedAway: 12,
  },
  {
    id: "M10",
    league: "La Liga",
    homeTeam: "Valladolid",
    awayTeam: "Barcelona",
    leagueAvgHomeGoals: 1.48,
    leagueAvgAwayGoals: 1.12,
    homeAttackAvg: 0.85,
    homeDefenseAvg: 1.8,
    awayAttackAvg: 2.15,
    awayDefenseAvg: 0.82,
    referenceDate,
    h2hMeetings: [
      { date: "2026-08-31", homeTeam: "Barcelona", awayTeam: "Valladolid", homeGoals: 7, awayGoals: 0 },
      { date: "2024-05-23", homeTeam: "Valladolid", awayTeam: "Barcelona", homeGoals: 3, awayGoals: 1 },
    ],
    gamesPlayedHome: 13,
    gamesPlayedAway: 13,
  },
  {
    id: "M11",
    league: "Premier League",
    homeTeam: "Liverpool",
    awayTeam: "Wolves",
    leagueAvgHomeGoals: 1.55,
    leagueAvgAwayGoals: 1.25,
    homeAttackAvg: 2.25,
    homeDefenseAvg: 0.75,
    awayAttackAvg: 0.92,
    awayDefenseAvg: 1.72,
    referenceDate,
    h2hMeetings: [
      { date: "2026-09-28", homeTeam: "Wolves", awayTeam: "Liverpool", homeGoals: 1, awayGoals: 2 },
      { date: "2026-05-19", homeTeam: "Liverpool", awayTeam: "Wolves", homeGoals: 2, awayGoals: 0 },
    ],
    gamesPlayedHome: 12,
    gamesPlayedAway: 12,
  },
  {
    id: "M12",
    league: "Premier League",
    homeTeam: "Chelsea",
    awayTeam: "Newcastle",
    leagueAvgHomeGoals: 1.55,
    leagueAvgAwayGoals: 1.25,
    homeAttackAvg: 1.65,
    homeDefenseAvg: 1.2,
    awayAttackAvg: 1.45,
    awayDefenseAvg: 1.25,
    referenceDate,
    h2hMeetings: [
      { date: "2026-10-27", homeTeam: "Chelsea", awayTeam: "Newcastle", homeGoals: 2, awayGoals: 1 },
    ],
    gamesPlayedHome: 12,
    gamesPlayedAway: 12,
  },
  {
    id: "M13",
    league: "Cup Tie",
    homeTeam: "Benfica",
    awayTeam: "Estoril",
    leagueAvgHomeGoals: 1.52,
    leagueAvgAwayGoals: 1.18,
    homeAttackAvg: 2.5,
    homeDefenseAvg: 0.65,
    awayAttackAvg: 0.7,
    awayDefenseAvg: 1.85,
    referenceDate,
    h2hMeetings: [],
    gamesPlayedHome: 4,
    gamesPlayedAway: 4,
  },
];

async function main() {
  const apiKey = process.env.FOOTBALL_DATA_API_KEY?.trim();
  const targetDate = process.argv[2] ?? new Date().toISOString().slice(0, 10);

  let slate: SlateMatch[] = [];

  if (apiKey) {
    console.log(`\nFetching live fixtures for ${targetDate} from football-data.org...`);
    slate = await fetchLiveSlate(targetDate, apiKey);
    console.log(`Loaded ${slate.length} eligible league fixtures.`);
  } else {
    console.log("\nNo FOOTBALL_DATA_API_KEY detected. Running with built-in sample slate...");
    slate = sampleSlate;
  }

  const top10 = scanTopDailyWinners(slate);

  if (top10.length === 0) {
    console.log("\nNo fixtures met the qualification criteria (min 6 games played & >= 65% win probability).\n");
    return;
  }

  console.log(`\n=== TOP ${top10.length} DAILY STRAIGHT WINNERS (${targetDate}) ===\n`);
  console.table(
    top10.map((p) => ({
      Rank: p.rank,
      League: p.league,
      Fixture: p.fixture,
      Pick: `${p.pickedWinner} (${p.side})`,
      "Win %": `${p.winProbability}%`,
      "Draw %": `${p.drawProbability}%`,
      xG: `${p.expectedHomeGoals} - ${p.expectedAwayGoals}`,
      "H2H Wt": `${p.appliedH2hWeight}% (${p.h2hMatchesUsed})`,
      Confidence: p.confidenceScore,
    }))
  );
}

main().catch((err) => {
  console.error("\nScanner failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
