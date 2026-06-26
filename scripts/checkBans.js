require('dotenv').config();
const db = require('../db');

async function main() {
  const gameId = process.argv[2];
  if (!gameId) {
    // 모든 게임의 teamBans 상태 확인
    const snap = await db.db.collection('games').where('status', '==', 'completed').get();
    if (snap.empty) { console.log('게임 없음'); process.exit(0); }
    const sorted = snap.docs.sort((a, b) => Number(b.id) - Number(a.id));
    console.log(`총 ${sorted.length}개 게임:`);
    for (const doc of sorted.slice(0, 5)) {
      const data = doc.data();
      const banKeys = data.teamBans ? Object.keys(data.teamBans) : [];
      console.log(`  gameId=${doc.id} | gameMode=${data.gameMode} | teamBans키=${JSON.stringify(banKeys)}`);
    }
  } else {
    const doc = await db.db.collection('games').doc(String(gameId)).get();
    if (!doc.exists) { console.log('게임 없음'); process.exit(0); }
    const data = doc.data();
    console.log('gameId:', gameId);
    console.log('gameMode:', data.gameMode);
    console.log('게임 문서 전체 키:', Object.keys(data));
    console.log('teamBans:', JSON.stringify(data.teamBans, null, 2));
  }
  process.exit(0);
}

main().catch(err => { console.error(err); process.exit(1); });
