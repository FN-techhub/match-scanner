export interface HistoricalH2HMatch {
  date: string;           // ISO date string, e.g., "2026-04-12"
  homeTeam: string;
  awayTeam: string;
  homeGoals: number;
  awayGoals: number;
}

export interface DecayedH2HResult {
  h2hHomeGoalsAvg: number;
  h2hAwayGoalsAvg: number;
  matchesUsed: number;
  effectiveSampleWeight: number;
}

const MS_PER_DAY = 1000 * 60 * 60 * 24;

export function calculateDecayedH2H(
  meetings: HistoricalH2HMatch[],
  upcomingHomeTeam: string,
  upcomingAwayTeam: string,
  referenceDate: Date = new Date(),
  halfLifeDays: number = 365
): DecayedH2HResult | null {
  if (meetings.length === 0) {
    return null;
  }

  const decayLambda = Math.LN2 / halfLifeDays;
  let weightedHomeGoals = 0;
  let weightedAwayGoals = 0;
  let totalWeight = 0;
  let validCount = 0;

  for (const meeting of meetings) {
    const meetingTime = new Date(meeting.date).getTime();
    if (Number.isNaN(meetingTime)) {
      continue;
    }

    const daysAgo = Math.max(0, (referenceDate.getTime() - meetingTime) / MS_PER_DAY);
    const weight = Math.exp(-decayLambda * daysAgo);

    let goalsForUpcomingHome = 0;
    let goalsForUpcomingAway = 0;

    if (
      meeting.homeTeam === upcomingHomeTeam &&
      meeting.awayTeam === upcomingAwayTeam
    ) {
      goalsForUpcomingHome = meeting.homeGoals;
      goalsForUpcomingAway = meeting.awayGoals;
    } else if (
      meeting.homeTeam === upcomingAwayTeam &&
      meeting.awayTeam === upcomingHomeTeam
    ) {
      goalsForUpcomingHome = meeting.awayGoals;
      goalsForUpcomingAway = meeting.homeGoals;
    } else {
      continue;
    }

    weightedHomeGoals += goalsForUpcomingHome * weight;
    weightedAwayGoals += goalsForUpcomingAway * weight;
    totalWeight += weight;
    validCount += 1;
  }

  if (validCount === 0 || totalWeight === 0) {
    return null;
  }

  return {
    h2hHomeGoalsAvg: Number((weightedHomeGoals / totalWeight).toFixed(3)),
    h2hAwayGoalsAvg: Number((weightedAwayGoals / totalWeight).toFixed(3)),
    matchesUsed: validCount,
    effectiveSampleWeight: Number(totalWeight.toFixed(3)),
  };
}
