const { SlashCommandBuilder } = require('discord.js');
const db = require('../db');

// Firestore: users/{userId} 문서에 { balance } 저장
async function getUserData(userId) {
  const ref = db.db.collection('users').doc(userId);
  const doc = await ref.get();
  if (!doc.exists) return { money: 0 };
  const data = doc.data();
  if (data.money === undefined) data.money = 0;
  return data;
}
async function setUserData(userId, data) {
  const ref = db.db.collection('users').doc(userId);
  await ref.set(data, { merge: true });
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('용돈주기')
    .setDescription('다른 유저에게 돈을 보냅니다.')
    .addUserOption(opt => opt.setName('받는사람').setDescription('돈을 받을 유저').setRequired(true))
    .addIntegerOption(opt => opt.setName('금액').setDescription('보낼 금액').setRequired(true)),
  async execute(interaction) {
    const fromId = interaction.user.id;
    const toUser = interaction.options.getUser('받는사람');
    const amount = interaction.options.getInteger('금액');
    if (!toUser || toUser.bot) {
      return interaction.reply({ content: '올바른 유저를 선택하세요.', ephemeral: true });
    }
    if (amount <= 0) {
      return interaction.reply({ content: '금액은 1원 이상이어야 합니다.', ephemeral: true });
    }
    const fromData = await getUserData(fromId);
    if ((fromData.money || 0) < amount) {
      return interaction.reply({ content: '잔액이 부족합니다.', ephemeral: true });
    }
    const toData = await getUserData(toUser.id);
    const newToMoney = (toData.money || 0) + amount;
    if (newToMoney > 999999999999) {
      return interaction.reply({ content: '받는 사람의 최대 소지금을 초과할 수 없습니다. (MAX: 999,999,999,999)', ephemeral: true });
    }
    await setUserData(fromId, { money: (fromData.money || 0) - amount });
    await setUserData(toUser.id, { money: newToMoney });
    return interaction.reply({ content: `💸 ${toUser.username}님에게 ${amount.toLocaleString()}원을 보냈습니다!` });
  }
};
