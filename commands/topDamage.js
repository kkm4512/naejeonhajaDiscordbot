const { SlashCommandBuilder } = require("discord.js");
const db = require("../db");

function fmt(n) { return Number(n).toLocaleString("ko-KR"); }

module.exports = {
  data: new SlashCommandBuilder()
    .setName("최대데미지")
    .setDescription("모든 저장된 전적에서 누적 최고 데미지를 기록한 사람을 반환합니다.")
    .addStringOption(opt => opt.setName('mode').setDescription('모드로 필터 (전체, 협곡, 칼바람)').addChoices(
      { name: '전체', value: 'ALL' },
      { name: '협곡 (CLASSIC)', value: 'CLASSIC' },
      { name: '칼바람 (KIWI)', value: 'KIWI' }
    ).setRequired(false)),


  async execute(interaction) {
    await interaction.deferReply();
    const mode = interaction.options.getString('mode') || 'ALL';
    const modeVal = mode === 'ALL' ? null : mode;

    const topList = await db.getTopNStatAcrossAll("totalDamageDealtToChampions", 3, modeVal);
    if (!topList || topList.length === 0) return interaction.editReply({ content: "❌ 저장된 전적이 없습니다." });
    const modeLabel = modeVal ? (modeVal === 'CLASSIC' ? '협곡' : '칼바람') : '전체';
    const msg = topList.map((item, idx) => `#${idx+1} **${item.summoner}** — **${fmt(item.value)}** 데미지`).join('\n');
    return interaction.editReply({ content: `🔥 **${modeLabel} 누적 최고 데미지 TOP 3** (총 ${topList[0].games} 게임)\n${msg}` });
  }
};