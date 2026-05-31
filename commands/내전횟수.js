const { SlashCommandBuilder } = require('discord.js');
const db = require('../db');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('내전횟수')
    .setDescription('지금까지 기록된 내전(커스텀 게임) 총 횟수를 보여줍니다.'),

  async execute(interaction) {
    await interaction.deferReply();
    try {
      const count = await db.getCustomGameCount();
      await interaction.editReply(`지금까지 기록된 내전(커스텀 게임) 수: **${count}회**`);
    } catch (err) {
      console.error('[내전횟수] error:', err);
      await interaction.editReply('❌ 내전 횟수 조회 중 오류가 발생했습니다.');
    }
  }
};
