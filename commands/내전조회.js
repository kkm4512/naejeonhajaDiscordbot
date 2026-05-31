const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const db = require('../db');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('내전조회')
    .setDescription('최근 내전(커스텀 게임) 10개를 조회합니다.'),

  async execute(interaction) {
    await interaction.deferReply();
    try {
      // game_id(doc.id) 기준 내림차순으로 전체에서 CUSTOM_GAME만 추출, 상위 10개만 사용
      const snap = await db.db.collection('reports')
        .orderBy('__name__', 'desc')
        .limit(30) // 넉넉히 가져와서 필터링
        .get();
      if (snap.empty) {
        return interaction.editReply('최근 내전 기록이 없습니다.');
      }
      const embeds = [];
      let count = 0;
      snap.forEach(doc => {
        if (count >= 10) return;
        const report = doc.data();
        if (report?.overview?.gameType !== 'CUSTOM_GAME') return;
        const gameId = doc.id;
        // 모드 한글 변환
        let mode = report?.overview?.gameMode || 'unknown';
        if (mode === 'KIWI') mode = '칼바람';
        else if (mode === 'CLASSIC') mode = '협곡';
        const duration = report?.overview?.gameDuration ? `${Math.round(report.overview.gameDuration / 60)}m` : 'unknown';
        const players = (report.stats || []).length;
        // const topKill = (report.stats || []).slice().sort((a, b) => (b.kills || 0) - (a.kills || 0))[0];
        // const topName = topKill ? `${topKill.summoner} (${topKill.kills} kills)` : 'N/A';
        const created = report?.overview?.gameCreationDate ? new Date(report.overview.gameCreationDate).toLocaleString() : 'unknown';
        // 승리팀/패배팀 및 소환사 목록
        let winTeamId = null;
        let loseTeamId = null;
        const stats = report.stats || [];
        const winPlayerObj = stats.find(s => s.win);
        if (winPlayerObj) {
          winTeamId = winPlayerObj.teamId;
          loseTeamId = winTeamId === 100 ? 200 : 100;
        }
        const winPlayers = stats.filter(s => s.teamId === winTeamId && s.win).map(s => s.summoner).join(', ') || '없음';
        const losePlayers = stats.filter(s => s.teamId === loseTeamId && !s.win).map(s => s.summoner).join(', ') || '없음';
        embeds.push(
          new EmbedBuilder()
            .setTitle(`내전 기록: ${gameId}`)
            .addFields(
              { name: '모드', value: mode, inline: true },
              { name: '소요', value: duration, inline: true },
              { name: '참가자', value: String(players), inline: true },
              { name: '날짜', value: created, inline: false },
              { name: '승리팀', value: winPlayers, inline: false },
              { name: '패배팀', value: losePlayers, inline: false }
            )
        );
        count++;
      });
      if (embeds.length === 0) {
        return interaction.editReply('최근 내전 기록이 없습니다.');
      }
      await interaction.editReply({ content: `최근 내전 10개`, embeds });
    } catch (err) {
      console.error('[내전조회] error:', err);
      await interaction.editReply('❌ 내전 기록 조회 중 오류가 발생했습니다.');
    }
  }
};
