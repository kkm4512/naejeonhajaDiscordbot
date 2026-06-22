const { SlashCommandBuilder, ModalBuilder, ActionRowBuilder, TextInputBuilder, TextInputStyle, EmbedBuilder } = require('discord.js');
const db = require('../db');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('내전조회')
    .setDescription('게임 ID를 입력하여 내전 결과를 조회합니다.'),

  async execute(interaction) {
    const modal = new ModalBuilder()
      .setCustomId('match_query_modal')
      .setTitle('내전 조회')
      .addComponents(
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('game_id_input')
            .setLabel('게임 ID')
            .setStyle(TextInputStyle.Short)
            .setRequired(true)
        )
      );

    await interaction.showModal(modal);

    const submitted = await interaction.awaitModalSubmit({ time: 5 * 60 * 1000 }).catch(() => null);
    if (!submitted) return;

    await submitted.deferReply();

    try {
      const snap = await db.db.collection('games').get();
      if (snap.empty) return submitted.editReply('최근 내전 기록이 없습니다.');

      const gameDocs = snap.docs
        .filter(d => d.data().status === 'completed')
        .sort((a, b) => Number(b.id) - Number(a.id))
        .slice(0, 10);

      if (gameDocs.length === 0) return submitted.editReply('최근 내전 기록이 없습니다.');

      const embeds = gameDocs.map(doc => buildGameEmbed(doc.id, doc.data()));
      await submitted.editReply({ content: `최근 내전 ${embeds.length}게임`, embeds });
    } catch (err) {
      console.error('[내전조회] error:', err);
      await submitted.editReply('❌ 내전 기록 조회 중 오류가 발생했습니다.');
    }
  }
};

function buildGameEmbed(gameId, game) {
  let mode = game.gameMode || 'unknown';
  if (mode === 'KIWI') mode = '칼바람';
  else if (mode === 'CLASSIC') mode = '협곡';

  const duration = game.gameDuration
    ? `${Math.floor(game.gameDuration / 60)}분 ${game.gameDuration % 60}초`
    : '-';
  const date = game.gameCreationDate
    ? new Date(game.gameCreationDate).toLocaleString('ko-KR')
    : '-';
  const winPlayers = (game.winTeamSummoners || []).join(', ') || '없음';
  const losePlayers = (game.loseTeamSummoners || []).join(', ') || '없음';
  const total = (game.winTeamSummoners?.length || 0) + (game.loseTeamSummoners?.length || 0);

  return new EmbedBuilder()
    .setTitle(`내전 기록: ${gameId}`)
    .setColor(0x00b0f4)
    .addFields(
      { name: '모드', value: mode, inline: true },
      { name: '소요', value: duration, inline: true },
      { name: '참가자', value: String(total), inline: true },
      { name: '날짜', value: date, inline: false },
      { name: '🏆 승리팀', value: winPlayers, inline: false },
      { name: '💀 패배팀', value: losePlayers, inline: false },
    );
}

module.exports.buildGameEmbed = buildGameEmbed;
