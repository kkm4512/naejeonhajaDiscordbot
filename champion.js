// champion.js — Data Dragon에서 챔피언 ID ↔ 이름 매핑 유틸
const axios = require('axios');

let champIdToName = null;
let lastVersion = null;

async function fetchLatestVersion() {
  const res = await axios.get('https://ddragon.leagueoflegends.com/api/versions.json');
  return res.data[0]; // 최신 버전
}

async function fetchChampionData(version) {
  const url = `https://ddragon.leagueoflegends.com/cdn/${version}/data/ko_KR/champion.json`;
  const res = await axios.get(url);
  return res.data.data;
}

async function ensureChampionMap() {
  if (champIdToName) return champIdToName;
  const version = await fetchLatestVersion();
  if (lastVersion === version && champIdToName) return champIdToName;
  const data = await fetchChampionData(version);
  champIdToName = {};
  for (const champKey in data) {
    const champ = data[champKey];
    champIdToName[champ.key] = champ.name; // key: 숫자(문자열), name: 한글명
  }
  lastVersion = version;
  return champIdToName;
}

// champId: 숫자 또는 문자열
async function getChampionNameById(champId) {
  const map = await ensureChampionMap();
  return map[String(champId)] || `챔피언#${champId}`;
}

module.exports = { getChampionNameById, ensureChampionMap };
