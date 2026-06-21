const admin = require('firebase-admin');
admin.initializeApp({
  credential: admin.credential.cert({
    projectId: process.env.FIREBASE_PROJECT_ID,
    clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
    privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/^"|"$/g, '').replace(/\\n/g, '\n'),
  }),
});
const db = admin.firestore();
const COLLECTION = 'games';

// 게임 목록 + 전체 플레이어를 2번의 쿼리로 가져오는 내부 헬퍼
async function _fetchAll(gameMode = null) {
  const [gamesSnap, playersSnap] = await Promise.all([
    db.collection(COLLECTION).get(),
    db.collectionGroup('players').get(),
  ]);

  const gameMap = new Map();
  gamesSnap.forEach(d => {
    const g = d.data();
    if (g.status === 'completed') gameMap.set(String(g.gameId), g);
  });

  const players = [];
  playersSnap.forEach(pd => {
    const p = pd.data();
    if (p.kills === undefined) return; // 탈주 게임 플레이어 제외
    const game = gameMap.get(String(p.gameId));
    if (!game) return;
    if (gameMode && game.gameMode !== gameMode) return;
    players.push({ ...p, _game: game });
  });

  return { gameMap, players };
}

async function insertReport(gameId, reportObj) {
  await db.collection(COLLECTION).doc(String(gameId)).set(reportObj);
}

async function getReportByGameId(gameId) {
  const doc = await db.collection(COLLECTION).doc(String(gameId)).get();
  if (!doc.exists) return null;
  const game = doc.data();
  const playersSnap = await db.collection(COLLECTION).doc(String(gameId)).collection('players').get();
  const stats = playersSnap.docs.map(pd => pd.data()).filter(p => p.kills !== undefined);
  return { ...game, stats };
}

async function getTopKiller(gameId) {
  return getTopStat(gameId, 'kills');
}

async function getTopStat(gameId, statKey) {
  const report = await getReportByGameId(gameId);
  if (!report) return null;
  let top = null;
  for (const p of (report.stats || [])) {
    const val = Number(p[statKey] || 0);
    if (!top || val > top.value) top = { summoner: p.summoner, value: val };
  }
  return top;
}

async function getTopStatAcrossAll(statKey, gameMode = null) {
  const { players } = await _fetchAll(gameMode);
  const totals = new Map();
  for (const p of players) {
    if (!p.summoner) continue;
    totals.set(p.summoner, (totals.get(p.summoner) || 0) + Number(p[statKey] || 0));
  }
  if (totals.size === 0) return null;
  const games = new Set(players.map(p => p.gameId)).size;
  let top = null;
  for (const [summoner, value] of totals.entries()) {
    if (!top || value > top.value) top = { summoner, value };
  }
  top.games = games;
  return top;
}

async function getTopNStatAcrossAll(statKey, n = 3, gameMode = null) {
  const { players } = await _fetchAll(gameMode);
  const totals = new Map();
  for (const p of players) {
    if (!p.summoner) continue;
    totals.set(p.summoner, (totals.get(p.summoner) || 0) + Number(p[statKey] || 0));
  }
  if (totals.size === 0) return [];
  const games = new Set(players.map(p => p.gameId)).size;
  return Array.from(totals.entries())
    .map(([summoner, value]) => ({ summoner, value, games }))
    .sort((a, b) => b.value - a.value)
    .slice(0, n);
}

async function getMVP(gameId) {
  const report = await getReportByGameId(gameId);
  if (!report) return null;
  let top = null;
  for (const p of (report.stats || [])) {
    const kills = Number(p.kills || 0);
    const deaths = Number(p.deaths || 0);
    const assists = Number(p.assists || 0);
    const score = (kills + assists) / Math.max(1, deaths);
    if (!top || score > top.score) {
      top = { summoner: p.summoner, kills, deaths, assists, score };
    }
  }
  return top;
}

async function getMVPAcrossAll(gameMode = null) {
  const { players } = await _fetchAll(gameMode);
  const totals = new Map();
  const gamesCountMap = new Map();
  for (const p of players) {
    if (!p.summoner) continue;
    const cur = totals.get(p.summoner) || { kills: 0, deaths: 0, assists: 0 };
    cur.kills += Number(p.kills || 0);
    cur.deaths += Number(p.deaths || 0);
    cur.assists += Number(p.assists || 0);
    totals.set(p.summoner, cur);
    gamesCountMap.set(p.summoner, (gamesCountMap.get(p.summoner) || 0) + 1);
  }
  if (totals.size === 0) return null;
  const games = new Set(players.map(p => p.gameId)).size;
  const minGames = Math.ceil(games / 3);
  let top = null;
  for (const [summoner, t] of totals.entries()) {
    if ((gamesCountMap.get(summoner) || 0) < minGames) continue;
    const score = (t.kills + t.assists) / Math.max(1, t.deaths);
    if (!top || score > top.score) {
      top = { summoner, kills: t.kills, deaths: t.deaths, assists: t.assists, score };
    }
  }
  if (top) top.games = games;
  return top;
}

async function getWinRateForSummoner(summoner, gameMode = null) {
  if (!summoner) return null;
  const gamesSnap = await db.collection(COLLECTION)
    .where('summoners', 'array-contains', summoner)
    .get();
  if (gamesSnap.empty) return null;
  let wins = 0, games = 0;
  for (const gameDoc of gamesSnap.docs) {
    const game = gameDoc.data();
    if (game.status !== 'completed') continue;
    if (gameMode && game.gameMode !== gameMode) continue;
    const playerSnap = await gameDoc.ref.collection('players')
      .where('summoner', '==', summoner).limit(1).get();
    if (playerSnap.empty) continue;
    games++;
    if (playerSnap.docs[0].data().win) wins++;
  }
  if (games === 0) return null;
  return { summoner, wins, games, rate: wins / games };
}

async function getTopWinRateAcrossAll(minGames = 1, gameMode = null) {
  const { players } = await _fetchAll(gameMode);
  const statsMap = new Map();
  for (const p of players) {
    if (!p.summoner) continue;
    const cur = statsMap.get(p.summoner) || { wins: 0, games: 0 };
    cur.games += 1;
    if (p.win) cur.wins += 1;
    statsMap.set(p.summoner, cur);
  }
  let top = null;
  for (const [summoner, cur] of statsMap.entries()) {
    if (cur.games < minGames) continue;
    const rate = cur.wins / cur.games;
    if (!top || rate > top.rate) top = { summoner, wins: cur.wins, games: cur.games, rate };
  }
  return top;
}

async function getTopNWinRateAcrossAll(n = 3, minGames = 1, gameMode = null) {
  const { players } = await _fetchAll(gameMode);
  const statsMap = new Map();
  for (const p of players) {
    if (!p.summoner) continue;
    const cur = statsMap.get(p.summoner) || { wins: 0, games: 0 };
    cur.games += 1;
    if (p.win) cur.wins += 1;
    statsMap.set(p.summoner, cur);
  }
  return Array.from(statsMap.entries())
    .filter(([, cur]) => cur.games >= minGames)
    .map(([summoner, cur]) => ({ summoner, wins: cur.wins, games: cur.games, rate: cur.wins / cur.games }))
    .sort((a, b) => b.rate - a.rate)
    .slice(0, n);
}

async function getLatestGameId() {
  const snap = await db.collection(COLLECTION).where('status', '==', 'completed').get();
  if (snap.empty) return null;
  const sorted = snap.docs.sort((a, b) => Number(b.id) - Number(a.id));
  return sorted[0]?.id || null;
}

async function getTopKillerAcrossAll(gameMode = null) {
  return getTopStatAcrossAll('kills', gameMode);
}

async function getCustomGameCount() {
  const snap = await db.collection(COLLECTION).where('status', '==', 'completed').get();
  return snap.size;
}

module.exports = {
  insertReport,
  getReportByGameId,
  getTopKiller,
  getTopStat,
  getTopStatAcrossAll,
  getTopNStatAcrossAll,
  getMVP,
  getMVPAcrossAll,
  getWinRateForSummoner,
  getTopWinRateAcrossAll,
  getTopNWinRateAcrossAll,
  getLatestGameId,
  getTopKillerAcrossAll,
  getCustomGameCount,
  db,
};
