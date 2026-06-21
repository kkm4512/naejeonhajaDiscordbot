const { SlashCommandBuilder } = require("discord.js");
const db = require("../db");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("승률")
    .setDescription("특정 소환사 또는 전체에서 승률을 조회합니다. (name 또는 min_games 옵션)")
    .addStringOption(opt => opt.setName("소환사").setDescription("조회할 소환사 이름").setRequired(false))
    .addIntegerOption(opt => opt.setName("min_games").setDescription("누적 계산 시 최소 게임 수(기본 1)").setRequired(false))
    .addStringOption(opt => opt.setName('mode').setDescription('모드로 필터 (전체, 협곡, 칼바람)').addChoices(
      { name: '전체', value: 'ALL' },
      { name: '협곡 (CLASSIC)', value: 'CLASSIC' },
      { name: '칼바람 (KIWI)', value: 'KIWI' }
    ).setRequired(false)),

  async execute(interaction) {
    await interaction.deferReply();
    const summoner = interaction.options.getString("소환사");
    const mode = interaction.options.getString('mode') || 'ALL';
    const modeVal = mode === 'ALL' ? null : mode;

    if (summoner) {
      const r = await db.getWinRateForSummoner(summoner, modeVal);
      if (!r) return interaction.editReply({ content: `❌ '${summoner}'에 대한 전적이 없습니다.` });
      return interaction.editReply({ content: `📊 **${r.summoner}** — 승 ${r.wins} / 총 ${r.games} → **${(r.rate * 100).toFixed(1)}%**` });
    }

    const totalCustomGames = await db.getCustomGameCount();
    const minGames = Math.ceil(totalCustomGames / 3);

    const arr = await db.getTopNWinRateAcrossAll(3, minGames, modeVal);
    if (arr.length === 0) return interaction.editReply({ content: `❌ 최소 ${minGames} 게임 이상인 플레이어가 없습니다.` });

    const modeLabel = modeVal ? (modeVal === 'CLASSIC' ? '협곡' : '칼바람') : '전체';
    const msg = arr.map((item, idx) => `#${idx+1} **${item.summoner}** — 승 ${item.wins} / 총 ${item.games} → **${(item.rate * 100).toFixed(1)}%**`).join('\n');
    return interaction.editReply({ content: `🏆 **${modeLabel} 최고 승률 TOP 3** (min ${minGames} games)\n${msg}` });
  }
};
