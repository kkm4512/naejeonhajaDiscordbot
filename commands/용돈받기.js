const { SlashCommandBuilder } = require('discord.js');
const db = require('../db');

const ALLOWANCE_AMOUNT = 50000;


// Firestore: users/{userId} 문서에 { balance, lastAllowanceDate } 저장
async function getUserData(userId) {
  const ref = db.db.collection('users').doc(userId);
  const doc = await ref.get();
  if (!doc.exists) return { money: 0, lastAllowanceDate: null };
  const data = doc.data();
  if (data.money === undefined) data.money = 0;
  return data;
}

async function setUserData(userId, data) {
  const ref = db.db.collection('users').doc(userId);
  await ref.set(data, { merge: true });
}

function getTodayDateString() {
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return now.toISOString().slice(0, 10); // yyyy-mm-dd
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('용돈받기')
    .setDescription('하루에 한 번 50,000원을 받습니다.'),
  async execute(interaction) {
    const userId = interaction.user.id;
    const today = getTodayDateString();
    const user = await getUserData(userId);
    if (user.lastAllowanceDate === today) {
      return interaction.reply({ content: `⏳ 이미 오늘(00시 기준) 용돈을 받았습니다!`, ephemeral: true });
    }
    const newMoney = (user.money || 0) + ALLOWANCE_AMOUNT;
    if (newMoney > 999999999999) {
      return interaction.reply({ content: `❌ 최대 소지금을 초과할 수 없습니다. (MAX: 999,999,999,999)`, ephemeral: true });
    }
    await setUserData(userId, { money: newMoney, lastAllowanceDate: today });
    return interaction.reply({ content: `💸 용돈 ${ALLOWANCE_AMOUNT.toLocaleString()}원을 받았습니다! 현재 잔액: ${newMoney.toLocaleString()}원` });
  }
};
