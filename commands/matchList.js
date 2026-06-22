const { SlashCommandBuilder, ModalBuilder, ActionRowBuilder, TextInputBuilder, TextInputStyle, EmbedBuilder } = require('discord.js');
const db = require('../db');
const { getChampionNameById } = require('../champion');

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
      const gameId = submitted.fields.getTextInputValue('game_id_input');
      const report = await db.getReportByGameId(gameId);
      if (!report) {
        return submitted.editReply(`❌ 해당 게임 ID(${gameId})의 기록을 찾을 수 없습니다.`);
      }

      const teamBans = report.teamBans;
      let bans = '없음';
      if (teamBans && typeof teamBans === 'object' && Object.keys(teamBans).length > 0) {
        const allBanIds = Object.values(teamBans)
          .flat()
          .sort((a, b) => a.pickTurn - b.pickTurn)
          .map(b => b.championId)
          .filter(Boolean);
        const names = await Promise.all(allBanIds.map(id => getChampionNameById(id)));
        bans = names.filter(Boolean).join(', ') || '없음';
      }

      const playedChampsIds = (report.stats || []).map(s => s.championId).filter(Boolean);
      const playedChampsNames = await Promise.all(playedChampsIds.map(id => getChampionNameById(id)));

      const winTeamId = (report.stats || []).find(s => s.win)?.teamId;
      const loseTeamId = winTeamId === 100 ? 200 : 100;
      const winPlayers = (report.stats || []).filter(s => s.teamId === winTeamId && s.win).map(s => s.summoner);
      const losePlayers = (report.stats || []).filter(s => s.teamId === loseTeamId && !s.win).map(s => s.summoner);

      const embed = new EmbedBuilder()
        .setTitle(`내전 게임 기록: ${gameId}`)
        .setColor(0x00b0f4)
        .addFields(
          { name: '밴 챔피언', value: bans, inline: false },
          { name: '플레이 챔피언', value: playedChampsNames.join(', ') || '없음', inline: false },
          { name: '🏆 승리팀', value: winPlayers.join(', ') || '없음', inline: true },
          { name: '💀 패배팀', value: losePlayers.join(', ') || '없음', inline: true }
        );

      await submitted.editReply({ embeds: [embed] });
    } catch (err) {
      console.error('[내전조회] error:', err);
      await submitted.editReply('❌ 내전 기록 조회 중 오류가 발생했습니다.');
    }
  }
};
