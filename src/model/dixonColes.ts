export interface FixtureInput {
  league: string;
  homeTeam: string;
  awayTeam: string;
  homeAttack: number;
  homeDefense: number;
  awayAttack: number;
  awayDefense: number;
  leagueAvgGoals: number;
  h2hWeight: number;
  sampleMatches: number;
  marketOdds?: {
    home: number;
    draw: number;
    away: number;
  };
}

export type PickStatus = "QUALIFIED" | "DRAW_TRAP" | "NO_VALUE";

export interface EvaluatedPick {
  league: string;
  fixture: string;
  pick: string;
  winPct: number;
  drawPct: number;
  xg: string;
  h2hWeight: string;
  edgePct: number;
  kellyStakePct: number;
  status: PickStatus;
  confidence: number;
}

function poissonPmf(k: number, lambda: number): number {
  let factorial = 1;
  for (let i = 2; i <= k; i++) factorial *= i;
  return (Math.pow(lambda, k) * Math.exp(-lambda)) / factorial;
}

function dixonColesTau(x: number, y: number, lambda: number, mu: number, rho: number): number {
  if (x === 0 && y === 0) return Math.max(0, 1 - lambda * mu * rho);
  if (x === 0 && y === 1) return Math.max(0, 1 + lambda * rho);
  if (x === 1 && y === 0) return Math.max(0, 1 + mu * rho);
  if (x === 1 && y === 1) return Math.max(0, 1 - rho);
  return 1;
}

// Empirical-Bayes shrinkage toward league mean (1.0) to tame small-sample noise
function shrinkRating(rawRating: number, sampleMatches: number, priorMatches = 6): number {
  const n = Math.max(0, sampleMatches);
  return (n * rawRating + priorMatches * 1.0) / (n + priorMatches);
}

// Log-odds (logit) Bayesian blend between model probability and vig-free market probability
function blendLogOdds(modelProb: number, marketProb: number, modelWeight = 0.45): number {
  const clamp = (p: number) => Math.min(0.995, Math.max(0.005, p));
  const m = clamp(modelProb);
  const mk = clamp(marketProb);

  const logitModel = Math.log(m / (1 - m));
  const logitMarket = Math.log(mk / (1 - mk));
  const blendedLogit = modelWeight * logitModel + (1 - modelWeight) * logitMarket;

  return 1 / (1 + Math.exp(-blendedLogit));
}

function applyRiskRules(
  rawWinPct: number,
  drawPct: number,
  homeXg: number,
  awayXg: number,
  odds?: { home: number; draw: number; away: number },
  pickHome = true
): { calibratedWinPct: number; edgePct: number; kellyStakePct: number; status: PickStatus } {
  const xgDiff = Math.abs(homeXg - awayXg);
  const drawTrap = drawPct >= 26.5 || rawWinPct / Math.max(drawPct, 1) < 2.1 || xgDiff < 0.45;

  let calibratedWinPct = rawWinPct;
  let edgePct = 0;
  let kellyStakePct = 0;

  if (odds && odds.home > 1 && odds.draw > 1 && odds.away > 1) {
    const invSum = 1 / odds.home + 1 / odds.draw + 1 / odds.away;
    const rawPickedOdds = pickHome ? odds.home : odds.away;
    const fairImpliedProb = (1 / rawPickedOdds) / invSum;
    const fairImpliedPct = fairImpliedProb * 100;

    // Blend Poisson model with vig-free market odds in log-odds space
    const blendedProb = blendLogOdds(rawWinPct / 100, fairImpliedProb, 0.45);
    calibratedWinPct = Number((blendedProb * 100).toFixed(1));
    edgePct = Number((calibratedWinPct - fairImpliedPct).toFixed(1));

    const p = blendedProb;
    const q = 1 - p;
    const b = rawPickedOdds - 1;
    const fullKelly = (b * p - q) / b;
    kellyStakePct = fullKelly > 0 ? Number((fullKelly * 0.25 * 100).toFixed(2)) : 0;
  }

  let status: PickStatus = "QUALIFIED";
  if (edgePct <= 0 || kellyStakePct <= 0) status = "NO_VALUE";
  else if (drawTrap) status = "DRAW_TRAP";

  return { calibratedWinPct, edgePct, kellyStakePct, status };
}

export function evaluateFixture(
  input: FixtureInput,
  homeAdvantage = 1.14,
  rho = -0.06,
  maxGoals = 7
): EvaluatedPick {
  const hAtt = shrinkRating(input.homeAttack, input.sampleMatches);
  const hDef = shrinkRating(input.homeDefense, input.sampleMatches);
  const aAtt = shrinkRating(input.awayAttack, input.sampleMatches);
  const aDef = shrinkRating(input.awayDefense, input.sampleMatches);

  const baseHomeXg = hAtt * aDef * input.leagueAvgGoals * homeAdvantage;
  const baseAwayXg = aAtt * hDef * input.leagueAvgGoals;

  const h2hNudge = 1 + (input.h2hWeight - 0.5) * 0.12;
  const homeXg = Math.max(0.2, baseHomeXg * h2hNudge);
  const awayXg = Math.max(0.2, baseAwayXg / h2hNudge);

  let homeWin = 0;
  let draw = 0;
  let awayWin = 0;

  for (let h = 0; h <= maxGoals; h++) {
    const pHome = poissonPmf(h, homeXg);
    for (let a = 0; a <= maxGoals; a++) {
      const pAway = poissonPmf(a, awayXg);
      const tau = dixonColesTau(h, a, homeXg, awayXg, rho);
      const p = pHome * pAway * tau;

      if (h > a) homeWin += p;
      else if (h === a) draw += p;
      else awayWin += p;
    }
  }

  const total = homeWin + draw + awayWin || 1;
  const homePct = (homeWin / total) * 100;
  const drawPct = Number(((draw / total) * 100).toFixed(1));
  const awayPct = (awayWin / total) * 100;

  const pickHome = homePct >= awayPct;
  const pick = pickHome ? input.homeTeam : input.awayTeam;
  const rawWinPct = Number((pickHome ? homePct : awayPct).toFixed(1));

  const { calibratedWinPct, edgePct, kellyStakePct, status } = applyRiskRules(
    rawWinPct,
    drawPct,
    homeXg,
    awayXg,
    input.marketOdds,
    pickHome
  );

  const effectiveStake = status === "QUALIFIED" ? kellyStakePct : 0;
  const sampleFactor = Math.min(1, Math.max(0.65, input.sampleMatches / 12));
  const statusPenalty = status === "QUALIFIED" ? 1 : 0.78;
  const rawScore = calibratedWinPct * 1.05 + Math.max(0, edgePct) * 1.5 - drawPct * 0.25;
  const confidence = Math.max(0, Math.min(99, Math.round(rawScore * sampleFactor * statusPenalty)));

  return {
    league: input.league,
    fixture: `${input.homeTeam} vs ${input.awayTeam}`,
    pick,
    winPct: calibratedWinPct,
    drawPct,
    xg: `${homeXg.toFixed(2)} - ${awayXg.toFixed(2)}`,
    h2hWeight: input.h2hWeight.toFixed(2),
    edgePct,
    kellyStakePct: effectiveStake,
    status,
    confidence
  };
}
