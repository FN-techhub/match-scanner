import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { fetchLiveSlate } from "./apiAdapter.js";
import { scanTopDailyWinners, RankedPick } from "./scanner.js";

try {
  process.loadEnvFile();
} catch {
  // .env is optional if FOOTBALL_DATA_API_KEY is set in the shell
}

export interface DashboardPickRow {
  Rank: number;
  League: string;
  Fixture: string;
  Pick: string;
  "Win %": string;
  "Draw %": string;
  xG: string;
  "H2H Wt": string;
  Confidence: number;
}

function formatPickRows(picks: RankedPick[]): DashboardPickRow[] {
  return picks.map((p) => {
    const pickLabel = p.pickedWinner
      ? p.side
        ? `${p.pickedWinner} (${p.side})`
        : p.pickedWinner
      : "—";

    const winVal =
      typeof p.winProbability === "number"
        ? `${p.winProbability.toFixed(2)}%`
        : "—";

    const drawVal =
      typeof p.drawProbability === "number"
        ? `${p.drawProbability.toFixed(2)}%`
        : "—";

    const xgVal =
      typeof p.expectedHomeGoals === "number" && typeof p.expectedAwayGoals === "number"
        ? `${p.expectedHomeGoals.toFixed(2)} - ${p.expectedAwayGoals.toFixed(2)}`
        : "—";

    const h2hWtStr =
      typeof p.appliedH2hWeight === "number"
        ? `${p.appliedH2hWeight}%`
        : "0%";
    const h2hCount =
      typeof p.h2hMatchesUsed === "number" ? p.h2hMatchesUsed : 0;

    const confNum =
      typeof p.confidenceScore === "number"
        ? Number(p.confidenceScore.toFixed(2))
        : 0;

    return {
      Rank: p.rank,
      League: p.league,
      Fixture: p.fixture,
      Pick: pickLabel,
      "Win %": winVal,
      "Draw %": drawVal,
      xG: xgVal,
      "H2H Wt": `${h2hWtStr} (${h2hCount})`,
      Confidence: confNum,
    };
  });
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const scanCache = new Map<string, DashboardPickRow[]>();

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://localhost:${PORT}`);

  if (url.pathname === "/api/picks") {
    const date = url.searchParams.get("date") ?? new Date().toISOString().slice(0, 10);
    const apiKey = process.env.FOOTBALL_DATA_API_KEY?.trim();

    if (!apiKey) {
      res.writeHead(400, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "FOOTBALL_DATA_API_KEY is not set in environment or .env." }));
      return;
    }

    try {
      if (!scanCache.has(date)) {
        const slate = await fetchLiveSlate(date, apiKey);
        const ranked = scanTopDailyWinners(slate);
        scanCache.set(date, formatPickRows(ranked));
      }

      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ date, picks: scanCache.get(date) }));
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      res.writeHead(500, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: message }));
    }
    return;
  }

  const htmlPath = path.join(__dirname, "public", "index.html");
  fs.readFile(htmlPath, (err, content) => {
    if (err) {
      res.writeHead(500, { "Content-Type": "text/plain" });
      res.end("Failed to load public/index.html");
      return;
    }
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(content);
  });
});

server.listen(PORT, () => {
  console.log(`Match Scanner GUI running at http://localhost:${PORT}`);
});
