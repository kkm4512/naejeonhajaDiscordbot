const { SlashCommandBuilder, ModalBuilder, ActionRowBuilder, TextInputBuilder, TextInputStyle, EmbedBuilder } = require('discord.js');
const db = require('../db');
const { getChampionNameById } = require('../champion');

async function buildGameEmbed(gameId) {
  const report = await db.getReportByGameId(gameId);
  if (!report) return null;

  const bansRaw = report.overview?.banSummary || '없음';
  let bans = '없음';
  if (bansRaw && typeof bansRaw === 'object') {
    const allIds = Object.values(bansRaw).flat().map(b =>
      (typeof b === 'object' && b !== null && 'championId' in b) ? b.championId : b
    );
    const names = await Promise.all(allIds.map(id => getChampionNameById(id)));
    bans = names.length ? names.join(', ') : '없음';
  } else if (typeof bansRaw === 'string') {
    bans = bansRaw;
  }

  const playedChampsIds = (report.stats || []).map(s => s.championId).filter(Boolean);
  const playedChampsNames = await Promise.all(playedChampsIds.map(id => getChampionNameById(id)));
  const winTeamId = (report.stats || []).find(s => s.win)?.teamId;
  const loseTeamId = winTeamId === 100 ? 200 : 100;
  const winPlayers = (report.stats || []).filter(s => s.teamId === winTeamId && s.win).map(s => s.summoner);
  const losePlayers = (report.stats || []).filter(s => s.teamId === loseTeamId && !s.win).map(s => s.summoner);

  return new EmbedBuilder()
    .setTitle(`내전 게임 기록: ${gameId}`)
    .addFields(
      { name: '밴 챔피언', value: bans, inline: false },
      { name: '플레이 챔피언', value: playedChampsNames.join(', ') || '없음', inline: false },
      { name: '승리팀', value: winPlayers.join(', ') || '없음', inline: true },
      { name: '패배팀', value: losePlayers.join(', ') || '없음', inline: true }
    );
}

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

    try {
      await submitted.deferReply();
    } catch {
      return;
    }

    const gameId = submitted.fields.getTextInputValue('game_id_input');
    const embed = await buildGameEmbed(gameId);

    if (!embed) {
      await submitted.editReply({ content: `❌ 게임 ID(${gameId})의 기록을 찾을 수 없습니다.` });
      return;
    }

    await submitted.editReply({ embeds: [embed] });
  }
};
