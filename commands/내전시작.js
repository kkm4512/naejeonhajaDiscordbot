const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle, EmbedBuilder, InteractionType } = require('discord.js');
const db = require('../db');
const { getChampionNameById } = require('../champion');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('내전시작')
    .setDescription('여러 게임의 내전 기록을 순차적으로 추가/종료하는 인터랙션을 시작합니다.'),

  async execute(interaction) {
    // 최초 reply: 내전추가 버튼 + 내전종료 버튼
    const addBtn = new ButtonBuilder().setCustomId('add_game_btn').setLabel('내전추가').setStyle(ButtonStyle.Primary);
    const endBtn = new ButtonBuilder().setCustomId('end_btn').setLabel('내전종료').setStyle(ButtonStyle.Danger);
    const row = new ActionRowBuilder().addComponents(addBtn, endBtn);
    await interaction.reply({ content: '내전 기록을 시작합니다. 게임을 추가하려면 [내전추가]를 누르세요.', components: [row] });

    // 상태: 추가된 게임 정보들
    const gameSummaries = [];
    let ended = false;

    // Collector: 버튼 클릭 처리
    const collector = interaction.channel.createMessageComponentCollector({
      filter: i => i.user.id === interaction.user.id,
      time: null // 무제한
    });


    // Modal submit 핸들러 (collector가 살아있는 동안만 등록)
    const modalHandler = async (modalInt) => {
      if (modalInt.type !== InteractionType.ModalSubmit) return;
      if (modalInt.customId !== 'add_game_modal') return;
      if (modalInt.user.id !== interaction.user.id) return;
      if (ended) return;
      try {
        const gameId = modalInt.fields.getTextInputValue('game_id_input');
        const report = await db.getReportByGameId(gameId);
        if (!report) {
          await modalInt.reply({ content: `❌ 해당 게임 ID(${gameId})의 기록을 찾을 수 없습니다.`, ephemeral: true });
          return;
        }
        // 정보 추출
        const bansRaw = report.overview?.banSummary || '없음';
        let bans = '없음';
        if (bansRaw && typeof bansRaw === 'object') {
          const allIds = Object.values(bansRaw).flat().map(b => (typeof b === 'object' && b !== null && 'championId' in b) ? b.championId : b);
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
        const embed = new EmbedBuilder()
          .setTitle(`내전 게임 기록: ${gameId}`)
          .addFields(
            { name: '밴 챔피언', value: bans, inline: false },
            { name: '플레이 챔피언', value: playedChampsNames.join(', ') || '없음', inline: false },
            { name: '승리팀', value: winPlayers.join(', ') || '없음', inline: true },
            { name: '패배팀', value: losePlayers.join(', ') || '없음', inline: true }
          );
        gameSummaries.push(embed);
        const addBtn = new ButtonBuilder().setCustomId('add_game_btn').setLabel('내전추가').setStyle(ButtonStyle.Primary);
        const endBtn = new ButtonBuilder().setCustomId('end_btn').setLabel('내전종료').setStyle(ButtonStyle.Danger);
        const row = new ActionRowBuilder().addComponents(addBtn, endBtn);
        await modalInt.reply({ content: `게임 ${gameId} 기록이 추가되었습니다.`, embeds: gameSummaries, components: ended ? [] : [row] });
      } catch (err) {
        console.error('[내전시작] 모달 처리 오류:', err);
        if (!modalInt.replied && !modalInt.deferred) {
          await modalInt.reply({ content: `❌ 처리 중 오류: ${err?.message || err}`, ephemeral: true }).catch(() => {});
        }
      }
    };

    collector.on('collect', async i => {
      try {
        if (i.customId === 'add_game_btn' && !ended) {
          const modal = new ModalBuilder().setCustomId('add_game_modal').setTitle('내전 게임 추가');
          const gameIdInput = new TextInputBuilder()
            .setCustomId('game_id_input')
            .setLabel('게임 ID')
            .setStyle(TextInputStyle.Short)
            .setRequired(true);
          modal.addComponents(new ActionRowBuilder().addComponents(gameIdInput));
          await i.showModal(modal);
        } else if (i.customId === 'end_btn') {
          ended = true;
          await i.update({ content: '내전 기록이 종료되었습니다.', embeds: gameSummaries, components: [] });
          collector.stop();
        }
      } catch (err) {
        console.error('[내전시작] 버튼 처리 오류:', err);
        if (!i.replied && !i.deferred) {
          await i.reply({ content: '❌ 처리 중 오류가 발생했습니다.', ephemeral: true }).catch(() => {});
        }
      }
    });

    collector.on('end', () => {
      ended = true;
      interaction.client.removeListener('interactionCreate', modalHandler);
    });

    // collector가 살아있는 동안만 modal submit 핸들러 유지
    interaction.client.on('interactionCreate', modalHandler);
  }
};
