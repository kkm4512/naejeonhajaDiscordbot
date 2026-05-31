const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const db = require('../db');

// Firestore: users/{userId} 문서에 { money } 저장
async function getUserData(userId) {
  const ref = db.db.collection('users').doc(userId);
  const doc = await ref.get();
  if (!doc.exists) return { money: 0 };
  return doc.data();
}
async function setUserMoney(userId, money) {
  const ref = db.db.collection('users').doc(userId);
  await ref.set({ money }, { merge: true });
}

function rollDice() {
  return Math.floor(Math.random() * 6) + 1;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('도박하기')
    .setDescription('주사위 2개씩 굴려서 돈을 걸고 승부!')
    .addIntegerOption(opt =>
      opt.setName('금액').setDescription('베팅할 금액 (최소 1,000원)').setRequired(true)
    ),
  async execute(interaction) {
    const userId = interaction.user.id;
    const user = await getUserData(userId);
    let money = user.money || 0;
    let bet = interaction.options.getInteger('금액');

    // 버튼 클릭 이벤트 처리
    if (interaction.isButton && interaction.customId === 'bet_allin') {
      bet = money;
    }

    if (bet < 1000) {
      return interaction.reply({ content: '최소 1,000원 이상 베팅해야 합니다.', ephemeral: true });
    }
    if (money < bet) {
      return interaction.reply({ content: '잔액이 부족합니다.', ephemeral: true });
    }

    // 컴퓨터 주사위
    const bot1 = rollDice();
    const bot2 = rollDice();
    const botSum = bot1 + bot2;
    // 유저 주사위
    const user1 = rollDice();
    const user2 = rollDice();
    const userSum = user1 + user2;
    let resultMsg = `🎲 컴퓨터: ${bot1} + ${bot2} = ${botSum}\n🎲 ${interaction.user.username}: ${user1} + ${user2} = ${userSum}\n`;
    if (userSum > botSum) {
      money += bet;
      if (money > 999999999999) money = 999999999999;
      resultMsg += `\n이겼습니다! +${bet.toLocaleString()}원 (잔액: ${money.toLocaleString()}원)`;
    } else if (userSum < botSum) {
      money -= bet;
      resultMsg += `\n졌습니다... -${bet.toLocaleString()}원 (잔액: ${money.toLocaleString()}원)`;
    } else {
      resultMsg += '\n비겼습니다! 베팅금 반환.';
    }
    await setUserMoney(userId, money);

    // 전액걸기 버튼 생성
    if (!interaction.isButton) {
      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId('bet_allin')
          .setLabel('전액걸기')
          .setStyle(ButtonStyle.Danger)
      );
      return interaction.reply({ content: resultMsg + '\n\n💸 [전액걸기] 버튼을 누르면 보유 금액 전체로 즉시 도박합니다.', components: [row] });
    } else {
      return interaction.reply({ content: resultMsg });
    }
  }
};
