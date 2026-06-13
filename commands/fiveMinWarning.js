const { SlashCommandBuilder } = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('시작5분전')
    .setDescription('내전 및 자랭 채널에서 이모지 누른 사람 모두를 태그하여 5분 전 알림을 보냅니다.'),
  async execute(interaction) {
    // 채널의 진짜 맨 위(가장 예전) 메시지 찾기
    const channel = interaction.channel;
    let lastMsg = null;
    let fetched;
    while (true) {
      fetched = await channel.messages.fetch({ limit: 100, before: lastMsg ? lastMsg.id : undefined });
      if (fetched.size === 0) break;
      lastMsg = Array.from(fetched.values()).pop();
    }
    const oldestMsg = lastMsg;
    if (!oldestMsg) {
      return interaction.reply({ content: '채널에 메시지가 없습니다.', ephemeral: true });
    }

    // 리액션 캐시 강제 갱신
    await oldestMsg.fetch();

    if (oldestMsg.reactions.cache.size === 0) {
      return interaction.reply({ content: '채널의 맨 위 메시지에 이모지가 달려 있지 않습니다.', ephemeral: true });
    }

    // 맨 위 메시지의 모든 리액션의 유저 모으기
    const userSet = new Set();
    for (const reaction of oldestMsg.reactions.cache.values()) {
      const users = await reaction.users.fetch();
      users.forEach(user => {
        if (!user.bot) userSet.add(`<@${user.id}>`);
      });
    }
    if (userSet.size === 0) {
      return interaction.reply({ content: '이모지를 누른 유저가 없습니다.', ephemeral: true });
    }
    const mentionStr = Array.from(userSet).join(' ');
    await interaction.reply({ content: `시작 5분 전입니다! ${mentionStr}` });
  },
};
