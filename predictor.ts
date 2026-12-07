import { HistoricalH2HMatch, calculateDecayedH2H } from "./h2h.js";

export interface MatchInput {
  id: string;
  league: string;
  homeTeam: string;
  awayTeam: string;
  leagueAvgHomeGoals: number;
  leagueAvgAwayGoals: number;
  homeAttackAvg: number;
  homeDefenseAvg: number;
  awayAttackAvg: number;
  awayDefenseAvg: number;
  h2hMeetings: HistoricalH2HMatch[];
  maxH2hWeight?: number;
  referenceDate?: Date;
}

export interface PredictionResult {
  matchId: string;
  fixture: string;
  pickedWinner: string;
  side: "HOME" | "AWAY";
  winProbability: number;
  drawProbability: number;
  lossProbability: number;
  expectedHomeGoals: number;
  expectedAwayGoals: number;
  appliedH2hWeight: number;
  h2hMatchesUsed: number;
  confidenceScore: number;
}

function factorial(n: number): number {
  if (n <= 1) return 1;
  let result = 1;
  for (let i = 2; i <= n; i++) {
    result *= i;
  }
  return result;
}

function poissonProbability(k: number, lambda: number): number {
  return (Math.pow(lambda, k) * Math.exp(-lambda)) / factorial(k);
}

function dixonColesAdjustment(
  homeGoals: number,
  awayGoals: number,
  lambdaHome: number,
  lambdaAway: number,
  rho: number = -0.13
): number {
  if (homeGoals === 0 && awayGoals === 0) {
    return 1 - lambdaHome * lambdaAway * rho;
  }
  if (homeGoals === 0 && awayGoals === 1) {
    return 1 + lambdaHome * rho;
  }
  if (homeGoals === 1 && awayGoals === 0) {
    return 1 + lambdaAway * rho;
  }
  if (homeGoals === 1 && awayGoals === 1) {
    return 1 - rho;
  }
  return 1;
}

export function predictMatch(match: MatchInput): PredictionResult {
  const homeAttackStrength = match.homeAttackAvg / match.leagueAvgHomeGoals;
  const homeDefenseWeakness = match.homeDefenseAvg / match.leagueAvgAwayGoals;
  const awayAttackStrength = match.awayAttackAvg / match.leagueAvgAwayGoals;
  const awayDefenseWeakness = match.awayDefenseAvg / match.leagueAvgHomeGoals;

  const formLambdaHome = homeAttackStrength * awayDefenseWeakness * match.leagueAvgHomeGoals;
  const formLambdaAway = awayAttackStrength * homeDefenseWeakness * match.leagueAvgAwayGoals;

  const decayedH2H = calculateDecayedH2H(
    match.h2hMeetings,
    match.homeTeam,
    match.awayTeam,
    match.referenceDate ?? new Date()
  );

  const maxWeight = match.maxH2hWeight ?? 0.25;
  let effectiveH2hWeight = 0;
  let h2hHomeAvg = formLambdaHome;
  let h2hAwayAvg = formLambdaAway;
  let h2hMatchesUsed = 0;

  if (decayedH2H !== null) {
    // Scale weight by data freshness: reaches full maxWeight when effectiveSampleWeight >= 2.0
    const freshnessFactor = Math.min(1, decayedH2H.effectiveSampleWeight / 2);
    effectiveH2hWeight = maxWeight * freshnessFactor;
    h2hHomeAvg = decayedH2H.h2hHomeGoalsAvg;
    h2hAwayAvg = decayedH2H.h2hAwayGoalsAvg;
    h2hMatchesUsed = decayedH2H.matchesUsed;
  }

  const lambdaHome =
    formLambdaHome * (1 - effectiveH2hWeight) + h2hHomeAvg * effectiveH2hWeight;
  const lambdaAway =
    formLambdaAway * (1 - effectiveH2hWeight) + h2hAwayAvg * effectiveH2hWeight;

  let homeWinProb = 0;
  let drawProb = 0;
  let awayWinProb = 0;

  for (let h = 0; h <= 6; h++) {
    for (let a = 0; a <= 6; a++) {
      const pHome = poissonProbability(h, lambdaHome);
      const pAway = poissonProbability(a, lambdaAway);
      const correction = dixonColesAdjustment(h, a, lambdaHome, lambdaAway);
      const scorelineProb = pHome * pAway * correction;

      if (h > a) homeWinProb += scorelineProb;
      else if (h === a) drawProb += scorelineProb;
      else awayWinProb += scorelineProb;
    }
  }

  const totalProb = homeWinProb + drawProb + awayWinProb;
  homeWinProb /= totalProb;
  drawProb /= totalProb;
  awayWinProb /= totalProb;

  const isHomeFavorite = homeWinProb >= awayWinProb;
  const winProb = isHomeFavorite ? homeWinProb : awayWinProb;
  const lossProb = isHomeFavorite ? awayWinProb : homeWinProb;

  const confidenceScore = Number(((winProb - drawProb * 0.5) * 100).toFixed(2));

  return {
    matchId: match.id,
    fixture: `${match.homeTeam} vs ${match.awayTeam}`,
    pickedWinner: isHomeFavorite ? match.homeTeam : match.awayTeam,
    side: isHomeFavorite ? "HOME" : "AWAY",
    winProbability: Number((winProb * 100).toFixed(2)),
    drawProbability: Number((drawProb * 100).toFixed(2)),
    lossProbability: Number((lossProb * 100).toFixed(2)),
    expectedHomeGoals: Number(lambdaHome.toFixed(2)),
    expectedAwayGoals: Number(lambdaAway.toFixed(2)),
    appliedH2hWeight: Number((effectiveH2hWeight * 100).toFixed(1)),
    h2hMatchesUsed,
    confidenceScore,
  };
}
