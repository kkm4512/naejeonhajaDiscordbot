const { SlashCommandBuilder } = require('discord.js');
const db = require('../db');

// Firestore: users/{userId} 문서에 { money } 저장
async function getUserData(userId) {
  const ref = db.db.collection('users').doc(userId);
  const doc = await ref.get();
  if (!doc.exists) return { money: 0 };
  return doc.data();
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('용돈확인')
    .setDescription('현재 내 잔액을 확인합니다.'),
  async execute(interaction) {
    const userId = interaction.user.id;
    const user = await getUserData(userId);
    const money = user.money || 0;
    return interaction.reply({ content: `💰 현재 용돈: ${money.toLocaleString()}원` });
  }
};
