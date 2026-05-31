// 경마하기 커맨드: 하루 1회만 배팅 가능, 배팅 금액과 말을 선택
const { db } = require('../db');
const { SlashCommandBuilder } = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('경마하기')
    .setDescription('경마에 배팅합니다. 하루 1회만 가능.')
    .addStringOption(option =>
      option.setName('말이름')
        .setDescription('배팅할 말을 선택하세요')
        .setRequired(true)
        .addChoices(
          { name: '오늘은이길까말', value: '오늘은이길까말' },
          { name: '내말좀들어봐말', value: '내말좀들어봐말' },
          { name: '말로하자좀말', value: '말로하자좀말' },
          { name: '자신감없는말', value: '자신감없는말' },
          { name: '가는말이고우면오는말이고운말', value: '가는말이고우면오는말이고운말' }
        )
    )
    .addIntegerOption(option =>
      option.setName('금액').setDescription('배팅 금액').setRequired(true)),
  async execute(interaction) {
    const userId = interaction.user.id;
    const now = new Date();
    const today = now.toISOString().slice(0, 10);
    const horseName = interaction.options.getString('말이름');
    const betAmount = interaction.options.getInteger('금액');

    // 배팅 가능 시간: 오늘 00:00~20:59
    if (now.getHours() > 20 || (now.getHours() === 20 && now.getMinutes() > 59)) {
      return interaction.reply('경마 배팅은 오늘 21시 이전까지만 가능합니다. (00:00~20:59)');
    }

    if (!horseName || !betAmount || betAmount <= 0) {
      return interaction.reply('말과 배팅 금액을 올바르게 입력하세요.');
    }

    // 하루 1회 제한: horse_bet/{userId}_{today}
    const betDocId = `${userId}_${today}`;
    const betDoc = await db.collection('horse_bet').doc(betDocId).get();
    if (betDoc.exists) {
      return interaction.reply('오늘은 이미 경마에 배팅하셨습니다!');
    }

    // 유저의 용돈(잔액) 확인: users/{userId}
    const userDoc = await db.collection('users').doc(userId).get();
    if (!userDoc.exists || userDoc.data().money < betAmount) {
      return interaction.reply('배팅할 만큼의 용돈이 부족합니다.');
    }

    // 배팅 금액 차감
    await db.collection('users').doc(userId).update({
      money: userDoc.data().money - betAmount
    });
    // 배팅 정보 저장
    await db.collection('horse_bet').doc(betDocId).set({
      user_id: userId,
      bet_date: today,
      horse_name: horseName,
      bet_amount: betAmount,
      created_at: new Date()
    });

    return interaction.reply(`경마 배팅 완료! [${horseName}]에 ${betAmount}원 배팅하셨습니다.`);
  },
};
