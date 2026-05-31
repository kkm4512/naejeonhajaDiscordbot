const path = require("path");
const fs = require("fs");
const db = require("../db");

async function main() {
  const reportPath = process.argv[2] || path.join(__dirname, "..", "report_7965951717.json");
  if (!fs.existsSync(reportPath)) {
    console.error("Report file not found:", reportPath);
    process.exit(1);
  }

  const raw = fs.readFileSync(reportPath, "utf8");
  const report = JSON.parse(raw);
  const gameId = report.overview && report.overview.gameId;
  if (!gameId) {
    console.error("Could not determine gameId from report");
    process.exit(1);
  }

  await db.insertReport(gameId, report);
  console.log(`Inserted/updated report for game ${gameId}`);
  process.exit(0);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
