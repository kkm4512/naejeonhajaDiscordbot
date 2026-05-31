const { SlashCommandBuilder } = require("discord.js");
const db = require("../db");

function fmtScore(n) {
  return Number(n).toFixed(2);
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName("mvp")
    .setDescription("모든 저장된 전적에서 누적 MVP(킬+어시/데스 지표)를 반환합니다.")
    .addStringOption(opt => opt.setName("mode").setDescription("모드로 필터링 (전체, 협곡, 칼바람)").addChoices(
      { name: "전체", value: "ALL" },
      { name: "협곡 (CLASSIC)", value: "CLASSIC" },
      { name: "칼바람 (KIWI)", value: "KIWI" }
    ).setRequired(false)),


  async execute(interaction) {
    await interaction.deferReply();
    const mode = interaction.options.getString('mode') || 'ALL';
    const modeVal = mode === 'ALL' ? null : mode;

    const topAll = await db.getMVPAcrossAll(modeVal);
    if (!topAll) return interaction.editReply({ content: "❌ 저장된 전적이 없습니다." });
    const modeLabel = modeVal ? (modeVal === 'CLASSIC' ? '협곡' : '칼바람') : '전체';
    return interaction.editReply({ content: `🏅 **${modeLabel} 누적 MVP**: **${topAll.summoner}** — K/D/A: ${topAll.kills}/${topAll.deaths}/${topAll.assists} (score ${fmtScore(topAll.score)} , 총 ${topAll.games} 게임)` });
  }
};