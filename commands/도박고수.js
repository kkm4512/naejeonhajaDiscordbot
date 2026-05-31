const { SlashCommandBuilder } = require('discord.js');
const db = require('../db');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('도박고수')
    .setDescription('돈이 제일 많은 상위 3명을 보여줍니다.'),
  async execute(interaction) {
    // Firestore users 컬렉션에서 money, balance 필드 모두 고려
    const snap = await db.db.collection('users').get();
    if (snap.empty) {
      return interaction.reply({ content: '유저 데이터가 없습니다.' });
    }
    // 각 유저의 money, balance 중 큰 값 사용
    const users = [];
    snap.forEach(doc => {
      const data = doc.data();
      const money = Number(data.money || 0);
      const balance = Number(data.balance || 0);
      const maxMoney = Math.max(money, balance);
      // username이 있으면 username만, 없으면 '알수없음'
      users.push({ money: maxMoney, username: data.username || '알수없음' });
    });
    users.sort((a, b) => b.money - a.money);
    const top3 = users.slice(0, 3);
    if (top3.length === 0 || top3.every(u => u.money === 0)) {
      return interaction.reply({ content: '상위 유저가 없습니다.' });
    }
    let msg = '💎 도박고수 TOP 3 💎\n';
    const rankNames = ['챌린저', '그랜드마스터', '마스터'];
    top3.forEach((u, i) => {
      msg += `#${i + 1} ${rankNames[i]} - ${u.money.toLocaleString()}원\n`;
    });
    return interaction.reply({ content: msg });
  }
};
