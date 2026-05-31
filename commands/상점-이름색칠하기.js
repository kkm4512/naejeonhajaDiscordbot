const { SlashCommandBuilder } = require('discord.js');
const db = require('../db');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('상점-이름색칠하기')
        .setDescription('만원을 소모해 원하는 색상으로 이름을 칠합니다!')
        .addStringOption(option =>
            option.setName('색상')
                .setDescription('HEX 코드로 입력 (예: #FF0000)')
                .setRequired(true)),
    async execute(interaction) {
        const userId = interaction.user.id;
        const color = interaction.options.getString('색상');
        // HEX 코드 유효성 검사
        if (!/^#[0-9A-Fa-f]{6}$/.test(color)) {
            return interaction.reply({ content: '올바른 HEX 색상 코드를 입력해주세요! (예: #FF0000)', ephemeral: true });
        }
        // DB에서 유저 정보 조회
        const user = await db.getUser(userId);
        if (!user) {
            return interaction.reply({ content: '먼저 계좌를 만들어주세요!', ephemeral: true });
        }
        if (user.money < 10000) {
            return interaction.reply({ content: '잔액이 부족합니다! (필요: 10,000원)', ephemeral: true });
        }
        // money 차감 (updateUserMoney는 증감식이므로 -10000 전달)
        await db.updateUserMoney(userId, -10000);
        // 역할 색상 변경
        let role = interaction.guild.roles.cache.find(r => r.name === `color-${userId}`);
        if (!role) {
            role = await interaction.guild.roles.create({
                name: `color-${userId}`,
                color: color,
                reason: '이름 색상 변경 상점',
            });
        } else {
            await role.setColor(color);
        }
        // 역할 부여
        await interaction.member.roles.add(role);
        return interaction.reply({ content: `이름 색상이 ${color}로 변경되었습니다! (10,000원 차감)`, ephemeral: false });
    },
};
