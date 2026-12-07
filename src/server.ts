import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { evaluateFixture, FixtureInput } from "./model/dixonColes.js";
import { TODAY_CANDIDATE_FIXTURES } from "./data/fixtures.js";

const PORT = Number(process.env.PORT || 3000);
const PUBLIC_DIR = path.resolve(process.cwd(), "public");
const API_KEY = process.env.FOOTBALL_DATA_API_KEY || "";
const MAX_PICKS = 5;

interface FootballDataMatch {
  competition?: { name?: string };
  homeTeam?: { name?: string };
  awayTeam?: { name?: string };
}

async function loadFixturesForDate(dateStr: string): Promise<{ fixtures: FixtureInput[]; source: string }> {
  if (!API_KEY) {
    return { fixtures: TODAY_CANDIDATE_FIXTURES, source: "fallback-seed" };
  }

  try {
    const url = `https://api.football-data.org/v4/matches?dateFrom=${encodeURIComponent(dateStr)}&dateTo=${encodeURIComponent(dateStr)}`;
    const response = await fetch(url, {
      headers: { "X-Auth-Token": API_KEY }
    });

    if (!response.ok) {
      return { fixtures: TODAY_CANDIDATE_FIXTURES, source: `fallback-http-${response.status}` };
    }

    const payload = (await response.json()) as { matches?: FootballDataMatch[] };
    const matches = Array.isArray(payload.matches) ? payload.matches : [];
    if (!matches.length) {
      return { fixtures: TODAY_CANDIDATE_FIXTURES, source: "fallback-empty" };
    }

    const mapped: FixtureInput[] = matches
      .filter((m) => m.homeTeam?.name && m.awayTeam?.name)
      .map((m) => ({
        league: m.competition?.name || "Football League",
        homeTeam: m.homeTeam!.name!,
        awayTeam: m.awayTeam!.name!,
        homeAttack: 1.08,
        homeDefense: 0.96,
        awayAttack: 0.96,
        awayDefense: 1.06,
        leagueAvgGoals: 1.30,
        h2hWeight: 0.60,
        sampleMatches: 10
      }));

    return mapped.length
      ? { fixtures: mapped, source: "football-data.org" }
      : { fixtures: TODAY_CANDIDATE_FIXTURES, source: "fallback-mapped-empty" };
  } catch {
    return { fixtures: TODAY_CANDIDATE_FIXTURES, source: "fallback-network-error" };
  }
}

function serveStaticFile(filePath: string, res: http.ServerResponse): void {
  const ext = path.extname(filePath).toLowerCase();
  const contentTypes: Record<string, string> = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8"
  };

  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Not found");
      return;
    }
    res.writeHead(200, { "Content-Type": contentTypes[ext] || "application/octet-stream" });
    res.end(content);
  });
}

const server = http.createServer(async (req, res) => {
  const requestUrl = new URL(req.url || "/", `http://${req.headers.host || `localhost:${PORT}`}`);

  if (requestUrl.pathname === "/api/picks") {
    const dateParam = requestUrl.searchParams.get("date") || new Date().toISOString().split("T")[0];
    const minConfParam = Number(requestUrl.searchParams.get("minConf") || 0);
    const minConf = Number.isFinite(minConfParam) ? minConfParam : 0;

    const { fixtures, source } = await loadFixturesForDate(dateParam);
    const totalScanned = fixtures.length;

    const baselineTopFiveFixtures = new Set(
      fixtures.slice(0, MAX_PICKS).map((f) => `${f.homeTeam} vs ${f.awayTeam}`)
    );

    const evaluatedAll = fixtures
      .map((fixture) => evaluateFixture(fixture))
      .sort((a, b) => {
        const statusRank = (s: string) => (s === "QUALIFIED" ? 2 : s === "DRAW_TRAP" ? 1 : 0);
        const rankDiff = statusRank(b.status) - statusRank(a.status);
        if (rankDiff !== 0) return rankDiff;
        if (b.confidence !== a.confidence) return b.confidence - a.confidence;
        return b.winPct - a.winPct;
      });

    const slicedTopFive = evaluatedAll.slice(0, MAX_PICKS);
    const replacedCount = slicedTopFive.filter(
      (pick) => !baselineTopFiveFixtures.has(pick.fixture)
    ).length;

    const picks = slicedTopFive.filter((item) => item.confidence >= minConf);

    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
    res.end(
      JSON.stringify({
        date: dateParam,
        source,
        totalScanned,
        replacedCount,
        picks
      })
    );
    return;
  }

  const relativePath = requestUrl.pathname === "/" ? "index.html" : requestUrl.pathname.replace(/^\/+/, "");
  const resolvedPath = path.resolve(PUBLIC_DIR, relativePath);

  if (!resolvedPath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Forbidden");
    return;
  }

  serveStaticFile(resolvedPath, res);
});

server.listen(PORT, () => {
  console.log(`Match Scanner server running at http://localhost:${PORT}`);
});
