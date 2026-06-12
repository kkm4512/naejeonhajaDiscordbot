const { SlashCommandBuilder } = require('discord.js');
const https = require('https');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('이수빈살려내기')
    .setDescription('헬스 체크 API 상태를 확인합니다.'),
  async execute(interaction) {
    try {
      await interaction.deferReply();

      const response = await new Promise((resolve, reject) => {
        https.get('https://naejeonhajadiscordbot.onrender.com/health', (res) => {
          let data = '';
          res.on('data', chunk => data += chunk);
          res.on('end', () => {
            try {
              resolve({ status: res.statusCode, body: JSON.parse(data) });
            } catch (e) {
              resolve({ status: res.statusCode, body: data });
            }
          });
        }).on('error', reject);
      });

      const statusEmoji = response.status === 200 ? '✅' : '❌';
      const content = `${statusEmoji} Health Check: ${JSON.stringify(response.body)}\n상태 코드: ${response.status}`;

      await interaction.editReply({ content });
    } catch (error) {
      await interaction.editReply({
        content: `❌ API 요청 실패: ${error.message}`
      });
    }
  }
};
