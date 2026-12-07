import { MatchInput, PredictionResult, predictMatch } from "./predictor.js";

export interface SlateMatch extends MatchInput {
  gamesPlayedHome: number;
  gamesPlayedAway: number;
}

export interface ScannerConfig {
  minGamesPlayed: number;
  minWinProbability: number;
  topN: number;
}

export interface RankedPick extends PredictionResult {
  rank: number;
  league: string;
}

export const DEFAULT_SCANNER_CONFIG: ScannerConfig = {
  minGamesPlayed: 6,
  minWinProbability: 65,
  topN: 10,
};

export function scanTopDailyWinners(
  matches: SlateMatch[],
  config: ScannerConfig = DEFAULT_SCANNER_CONFIG
): RankedPick[] {
  const qualified: RankedPick[] = [];

  for (const match of matches) {
    if (
      match.gamesPlayedHome < config.minGamesPlayed ||
      match.gamesPlayedAway < config.minGamesPlayed
    ) {
      continue;
    }

    const prediction = predictMatch(match);

    if (prediction.winProbability < config.minWinProbability) {
      continue;
    }

    qualified.push({
      ...prediction,
      rank: 0,
      league: match.league,
    });
  }

  qualified.sort((a, b) => b.confidenceScore - a.confidenceScore);

  return qualified.slice(0, config.topN).map((pick, index) => ({
    ...pick,
    rank: index + 1,
  }));
}
