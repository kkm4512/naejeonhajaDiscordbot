// 유저 정보(users 컬렉션) 관리 함수 추가
async function getUser(userId) {
  const doc = await db.collection('users').doc(String(userId)).get();
  if (!doc.exists) return null;
  return doc.data();
}

const MAX_MONEY = 999999999999;

async function updateUserMoney(userId, amount) {
  const ref = db.collection('users').doc(String(userId));
  await db.runTransaction(async t => {
    const doc = await t.get(ref);
    if (!doc.exists) throw new Error('User not found');
    const data = doc.data();
    const newMoney = (data.money || 0) + amount;
    if (newMoney < 0) throw new Error('잔액 부족');
    if (newMoney > MAX_MONEY) throw new Error('최대 소지금을 초과할 수 없습니다 (MAX: 999,999,999,999)');
    t.update(ref, { money: newMoney });
  });
}

async function updateUserStock(userId, symbol, amount, price = null) {
  const ref = db.collection('users').doc(String(userId));
  await db.runTransaction(async t => {
    const doc = await t.get(ref);
    if (!doc.exists) throw new Error('User not found');
    const data = doc.data();
    const stocks = data.stocks || {};
    const stocksDetail = data.stocks_detail || {};
    
    const oldAmount = stocks[symbol] || 0;
    const newAmount = oldAmount + amount;
    if (newAmount < 0) throw new Error('보유 주식 부족');
    
    stocks[symbol] = newAmount;
    
    // 평균단가 계산 (매수일 때만)
    if (price && amount > 0) {
      const detail = stocksDetail[symbol] || { avgPrice: price };
      const baseAvg = detail.avgPrice || price; // 기존 avg가 없으면 현재가로 초기화
      const totalCost = (baseAvg * oldAmount) + (price * amount);
      detail.avgPrice = Math.round(totalCost / newAmount);
      stocksDetail[symbol] = detail;
    }
    
    // 전량 매도 시 평균단가 삭제
    if (newAmount === 0 && stocksDetail[symbol]) {
      delete stocksDetail[symbol];
    }
    
    t.update(ref, { stocks, stocks_detail: stocksDetail });
  });
}

// 상장폐지 시 모든 유저의 해당 주식 삭제
async function clearStockForAllUsers(symbol) {
  const usersSnap = await db.collection('users').get();
  const batch = db.batch();
  
  usersSnap.forEach(doc => {
    const data = doc.data();
    if (data.stocks && data.stocks[symbol]) {
      const newStocks = { ...data.stocks };
      delete newStocks[symbol];
      batch.update(doc.ref, { stocks: newStocks });
    }
  });
  
  await batch.commit();
  console.log(`✅ 모든 유저의 ${symbol} 주식 삭제 완료`);
}

// 전체 주식 데이터 조회 (stocks 컬렉션)
async function getAllStocks() {
  const snap = await db.collection('stocks').get();
  const result = {};
  snap.forEach(doc => {
    result[doc.id] = doc.data();
  });
  return result;
}

// 여러 주식 데이터 저장 (merge)
async function setStockDataBulk(stockObj) {
  const batch = db.batch();
  const col = db.collection('stocks');
  for (const [symbol, data] of Object.entries(stockObj)) {
    batch.set(col.doc(symbol), data, { merge: true });
  }
  await batch.commit();
}

// 상위 N명 통계 반환
async function getTopNStatAcrossAll(statKey, n = 3, gameMode = null) {
  const snap = await db.collection('reports').get();
  if (snap.empty) return [];
  const totals = new Map();
  let games = 0;
  snap.forEach(doc => {
    const report = doc.data();
    if (gameMode && report?.overview?.gameMode !== gameMode) return;
    const stats = report.stats || [];
    if (stats.length === 0) return;
    games++;
    for (const p of stats) {
      const name = p.summoner;
      const val = Number(p[statKey] || 0);
      if (!name) continue;
      totals.set(name, (totals.get(name) || 0) + val);
    }
  });
  if (totals.size === 0) return [];
  // 내림차순 정렬 후 상위 n명
  const sorted = Array.from(totals.entries())
    .map(([summoner, value]) => ({ summoner, value, games }))
    .sort((a, b) => b.value - a.value)
    .slice(0, n);
  return sorted;
}
// 전체 내전(커스텀 게임) 기록 개수 반환
async function getCustomGameCount() {
  const snap = await db.collection('reports').get();
  if (snap.empty) return 0;
  let count = 0;
  snap.forEach(doc => {
    const report = doc.data();
    if (report?.overview?.gameType === 'CUSTOM_GAME') count++;
  });
  return count;
}

// Firestore 기반 DB 유틸
const admin = require('firebase-admin');
admin.initializeApp({
  credential: admin.credential.cert({
    projectId: process.env.FIREBASE_PROJECT_ID,
    clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
    privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/^"|"$/g, '').replace(/\\n/g, '\n'),
  }),
});
const db = admin.firestore();

// reports 컬렉션 CRUD
async function insertReport(gameId, reportObj) {
  await db.collection('reports').doc(String(gameId)).set(reportObj);
}

async function getReportByGameId(gameId) {
  const doc = await db.collection('reports').doc(String(gameId)).get();
  return doc.exists ? doc.data() : null;
}


async function getTopKiller(gameId) {
  return getTopStat(gameId, "kills");
}


async function getTopStat(gameId, statKey) {
  const report = await getReportByGameId(gameId);
  if (!report) return null;
  const stats = report.stats || [];
  let top = null;
  for (const p of stats) {
    const val = Number(p[statKey] || 0);
    if (!top || val > top.value) {
      top = { summoner: p.summoner, value: val };
    }
  }
  return top;
}


async function getTopStatAcrossAll(statKey, gameMode = null) {
  const snap = await db.collection('reports').get();
  if (snap.empty) return null;
  const totals = new Map();
  let games = 0;
  snap.forEach(doc => {
    const report = doc.data();
    if (gameMode && report?.overview?.gameMode !== gameMode) return;
    const stats = report.stats || [];
    if (stats.length === 0) return;
    games++;
    for (const p of stats) {
      const name = p.summoner;
      const val = Number(p[statKey] || 0);
      if (!name) continue;
      totals.set(name, (totals.get(name) || 0) + val);
    }
  });
  if (totals.size === 0) return null;
  let top = null;
  for (const [summoner, value] of totals.entries()) {
    if (!top || value > top.value) {
      top = { summoner, value };
    }
  }
  top.games = games;
  return top;
}


async function getMVP(gameId) {
  const report = await getReportByGameId(gameId);
  if (!report) return null;
  const stats = report.stats || [];
  let top = null;
  for (const p of stats) {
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
  const snap = await db.collection('reports').get();
  if (snap.empty) return null;
  const totals = new Map();
  const gamesCountMap = new Map();
  let games = 0;
  snap.forEach(doc => {
    const report = doc.data();
    if (gameMode && report?.overview?.gameMode !== gameMode) return;
    const stats = report.stats || [];
    if (stats.length === 0) return;
    games++;
    for (const p of stats) {
      const name = p.summoner;
      if (!name) continue;
      const cur = totals.get(name) || { kills: 0, deaths: 0, assists: 0 };
      cur.kills += Number(p.kills || 0);
      cur.deaths += Number(p.deaths || 0);
      cur.assists += Number(p.assists || 0);
      totals.set(name, cur);
      // 각 플레이어의 게임 수 집계
      const g = gamesCountMap.get(name) || 0;
      gamesCountMap.set(name, g + 1);
    }
  });
  if (totals.size === 0) return null;
  // 전체 내전 게임의 3분의 1 이상 플레이한 사람만 후보
  const minGames = Math.ceil(games / 3);
  let top = null;
  for (const [summoner, t] of totals.entries()) {
    const playedGames = gamesCountMap.get(summoner) || 0;
    if (playedGames < minGames) continue;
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
  const snap = await db.collection('reports').get();
  if (snap.empty) return null;
  let wins = 0;
  let games = 0;
  snap.forEach(doc => {
    const report = doc.data();
    if (gameMode && report?.overview?.gameMode !== gameMode) return;
    const stats = report.stats || [];
    for (const p of stats) {
      if (p.summoner === summoner) {
        games++;
        if (p.win) wins++;
      }
    }
  });
  if (games === 0) return null;
  return { summoner, wins, games, rate: wins / games };
}


async function getTopWinRateAcrossAll(minGames = 1, gameMode = null) {
  const snap = await db.collection('reports').get();
  if (snap.empty) return null;
  const statsMap = new Map();
  snap.forEach(doc => {
    const report = doc.data();
    if (gameMode && report?.overview?.gameMode !== gameMode) return;
    for (const p of (report.stats || [])) {
      const name = p.summoner;
      if (!name) continue;
      const cur = statsMap.get(name) || { wins: 0, games: 0 };
      cur.games += 1;
      if (p.win) cur.wins += 1;
      statsMap.set(name, cur);
    }
  });
  let top = null;
  for (const [summoner, cur] of statsMap.entries()) {
    if (cur.games < minGames) continue;
    const rate = cur.wins / cur.games;
    if (!top || rate > top.rate) {
      top = { summoner, wins: cur.wins, games: cur.games, rate };
    }
  }
  return top;
}


async function getLatestGameId() {
  const snap = await db.collection('reports').orderBy('overview.gameCreationDate', 'desc').limit(1).get();
  if (snap.empty) return null;
  const doc = snap.docs[0];
  return doc ? doc.id : null;
}


async function getTopKillerAcrossAll(gameMode = null) {
  const snap = await db.collection('reports').get();
  if (snap.empty) return null;
  const totals = new Map();
  let games = 0;
  snap.forEach(doc => {
    const report = doc.data();
    if (gameMode && report?.overview?.gameMode !== gameMode) return;
    const stats = report.stats || [];
    if (stats.length === 0) return;
    games++;
    for (const p of stats) {
      const name = p.summoner;
      const k = Number(p.kills || 0);
      if (!name) continue;
      totals.set(name, (totals.get(name) || 0) + k);
    }
  });
  if (totals.size === 0) return null;
  let top = null;
  for (const [summoner, kills] of totals.entries()) {
    if (!top || kills > top.kills) {
      top = { summoner, kills };
    }
  }
  top.games = games;
  return top;
}

module.exports = {
  getUser,
  updateUserMoney,
  updateUserStock,
  clearStockForAllUsers,
  getAllStocks,
  setStockDataBulk,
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
  getLatestGameId,
  getTopKillerAcrossAll,
  getCustomGameCount,
  db,
};
