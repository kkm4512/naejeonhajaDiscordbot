// 경마결과확인 커맨드: 매일 오후 9시에 결과 공개, 당첨자에게 배당금 지급
const { db } = require('../db');
const { SlashCommandBuilder } = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('경마결과확인')
    .setDescription('오늘의 경마 결과를 확인하고, 당첨자에게 배당금을 지급합니다.'),
  async execute(interaction) {

    const now = new Date();
    const userId = interaction.user.id;
    // 기준 시간대: 오늘 21시 ~ 내일 20시59분
    // 21시 이전이면 기준 날짜는 어제, 21시 이후면 오늘
    let baseDate = new Date(now);
    if (now.getHours() < 21) {
      baseDate.setDate(baseDate.getDate() - 1);
    }
    const baseDateStr = baseDate.toISOString().slice(0, 10);
    // 확인 가능 시간 체크 (오늘 21시 ~ 내일 20:59)
    const start = new Date(baseDateStr + 'T21:00:00');
    const end = new Date(start);
    end.setDate(end.getDate() + 1);
    end.setHours(20, 59, 59, 999);
    if (now < start || now > end) {
      return interaction.reply('경마 결과는 매일 오후 9시부터 다음날 오후 8시 59분까지 확인할 수 있습니다.');
    }

    // 결과 확정 및 우승마 선정
    const horseNames = [
      '오늘은이길까말',
      '내말좀들어봐말',
      '말로하자좀말',
      '자신감없는말',
      '가는말이고우면오는말이고운말'
    ];
    let winningHorse;
    const resultDoc = await db.collection('horse_result').doc(baseDateStr).get();
    if (resultDoc.exists && resultDoc.data().is_confirmed) {
      winningHorse = resultDoc.data().winning_horse;
    } else {
      winningHorse = horseNames[Math.floor(Math.random() * horseNames.length)];
      await db.collection('horse_result').doc(baseDateStr).set({
        result_date: baseDateStr,
        winning_horse: winningHorse,
        result_time: now.toTimeString().slice(0,8),
        is_confirmed: true
      });
    }

    // 기준 날짜의 배팅 내역 확인
    const betDocId = `${userId}_${baseDateStr}`;
    const betDoc = await db.collection('horse_bet').doc(betDocId).get();
    if (!betDoc.exists) {
      // 참여하지 않은 경우에도 결과는 보여줌
      return interaction.reply(`오늘의 우승마는 **${winningHorse}** 입니다!\n아쉽게도 오늘은 경마에 참여하지 않으셨네요. 내일은 꼭 도전해보세요!`);
    }
    const bet = betDoc.data();

    // 배팅 성공/실패 처리
    if (bet.horse_name === winningHorse) {
      // 성공: 배팅금액 x5 지급
      const userRef = db.collection('users').doc(userId);
      const user = await userRef.get();
      const payout = bet.bet_amount * 5;
      await userRef.update({ money: (user.data().money || 0) + payout });
      return interaction.reply(`축하드립니다! <@${userId}>님이 배팅한 말이 1등(**${winningHorse}**)을 했습니다!\n배팅금액 ${bet.bet_amount.toLocaleString()} x 2 = ${payout.toLocaleString()}원이 성공적으로 입금되었습니다.`);
    } else {
      // 실패: 배팅금액 돌려주지 않음
      return interaction.reply(`오늘의 우승마는 **${winningHorse}** 입니다!\n<@${userId}>님이 배팅한 말(${bet.horse_name})이 아쉽게도 1등하지 못하였습니다. 다음 기회를 노려보세요!`);
    }
  },
};
