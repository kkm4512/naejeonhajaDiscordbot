const { SlashCommandBuilder } = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('내전사이트')
    .setDescription('내전 전적 조회 사이트를 안내합니다.'),

  async execute(interaction) {
    await interaction.reply('내전 전적 조회 사이트\nhttps://naejeon-gg-f.vercel.app/');
  }
};
