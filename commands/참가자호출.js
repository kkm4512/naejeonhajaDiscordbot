const { SlashCommandBuilder } = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('참가자호출')
    .setDescription('이모지 단 사람 모두를 태그하며 원하는 메시지를 보냅니다.')
    .addStringOption(option =>
      option.setName('메시지')
        .setDescription('보낼 메시지')
        .setRequired(true)
    ),
  async execute(interaction) {
    const channel = interaction.channel;
    // 채널의 진짜 맨 위(가장 예전) 메시지 찾기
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
    const customMsg = interaction.options.getString('메시지');
    await interaction.reply({ content: `${customMsg} ${mentionStr}` });
  },
};
