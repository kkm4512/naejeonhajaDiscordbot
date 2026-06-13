const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle, EmbedBuilder } = require('discord.js');
const db = require('../db');
const { getChampionNameById } = require('../champion');

function makeRow() {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('add_game_btn').setLabel('내전추가').setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId('end_btn').setLabel('내전종료').setStyle(ButtonStyle.Danger)
  );
}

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
    .setName('내전시작')
    .setDescription('여러 게임의 내전 기록을 순차적으로 추가/종료하는 인터랙션을 시작합니다.'),

  async execute(interaction) {
    await interaction.reply({
      content: '내전 기록을 시작합니다. 게임을 추가하려면 [내전추가]를 누르세요.',
      components: [makeRow()]
    });

    const gameSummaries = [];

    const collector = interaction.channel.createMessageComponentCollector({
      filter: i => i.user.id === interaction.user.id,
    });

    collector.on('collect', async i => {
      try {
        if (i.customId === 'add_game_btn') {
          // 모달 표시
          const modal = new ModalBuilder()
            .setCustomId('add_game_modal')
            .setTitle('내전 게임 추가')
            .addComponents(
              new ActionRowBuilder().addComponents(
                new TextInputBuilder()
                  .setCustomId('game_id_input')
                  .setLabel('게임 ID')
                  .setStyle(TextInputStyle.Short)
                  .setRequired(true)
              )
            );
          await i.showModal(modal);

          // 모달 제출을 이 버튼 상호작용에서 직접 기다림 (전역 리스너 불필요)
          const submitted = await i.awaitModalSubmit({ time: 5 * 60 * 1000 }).catch(() => null);
          if (!submitted) return; // 5분 내 미제출 시 무시

          await submitted.deferReply();

          const gameId = submitted.fields.getTextInputValue('game_id_input');
          const embed = await buildGameEmbed(gameId);
          if (!embed) {
            await submitted.editReply({ content: `❌ 게임 ID(${gameId})의 기록을 찾을 수 없습니다.` });
            return;
          }

          gameSummaries.push(embed);
          await submitted.editReply({
            content: `게임 ${gameId} 기록이 추가되었습니다.`,
            embeds: gameSummaries,
            components: [makeRow()]
          });

        } else if (i.customId === 'end_btn') {
          collector.stop();
          await i.update({ content: '내전 기록이 종료되었습니다.', embeds: gameSummaries, components: [] });
        }
      } catch (err) {
        console.error('[내전시작] 오류:', err);
        if (!i.replied && !i.deferred) {
          await i.reply({ content: '❌ 처리 중 오류가 발생했습니다.', ephemeral: true }).catch(() => {});
        }
      }
    });
  }
};
