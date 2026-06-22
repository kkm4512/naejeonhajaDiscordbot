const { SlashCommandBuilder } = require('discord.js');
const { getChampionNameById } = require('../champion');
const db = require('../db');

async function getTopBansAndPicks(mode) {
    const [gamesSnap, playersSnap] = await Promise.all([
        db.db.collection('games').where('status', '==', 'completed').get(),
        db.db.collectionGroup('players').get(),
    ]);
    if (gamesSnap.empty) return { bans: [], picks: [] };

    const banCounts = {};
    const pickCounts = {};

    // 게임ID -> gameMode 맵
    const gameModeMap = new Map();
    gamesSnap.forEach(doc => gameModeMap.set(doc.id, doc.data().gameMode));

    // 밴 집계
    gamesSnap.forEach(doc => {
        const data = doc.data();
        if (mode && data.gameMode !== mode) return;
        const teamBans = data.teamBans;
        if (!teamBans || typeof teamBans !== 'object') return;
        const bans = [...(teamBans['100'] || []), ...(teamBans['200'] || [])];
        bans.forEach(b => {
            const champId = typeof b === 'object' && b !== null && 'championId' in b ? b.championId : b;
            if (champId) banCounts[champId] = (banCounts[champId] || 0) + 1;
        });
    });

    // 픽 집계 (players 서브컬렉션)
    playersSnap.forEach(doc => {
        const p = doc.data();
        if (p.kills === undefined) return; // 탈주자 제외
        if (mode && gameModeMap.get(String(p.gameId)) !== mode) return;
        if (p.championId) pickCounts[p.championId] = (pickCounts[p.championId] || 0) + 1;
    });

    const topBans = Object.entries(banCounts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([championId, count]) => ({ championId, count }));
    const topPicks = Object.entries(pickCounts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([championId, count]) => ({ championId, count }));
    return { bans: topBans, picks: topPicks };
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('최고픽')
        .setDescription('게임에서 가장 많이 밴/픽된 챔피언 TOP3를 보여줍니다.')
        .addStringOption(opt => opt.setName('mode').setDescription('모드로 필터 (협곡, 칼바람)').addChoices(
            { name: '협곡 (CLASSIC)', value: 'CLASSIC' },
            { name: '칼바람 (KIWI)', value: 'KIWI' }
        ).setRequired(false)),
    async execute(interaction) {
        const mode = interaction.options.getString('mode');
        const { bans, picks } = await getTopBansAndPicks(mode);
        // 챔피언 이름 변환
        const banNames = await Promise.all(bans.map(b => getChampionNameById(b.championId)));
        const pickNames = await Promise.all(picks.map(p => getChampionNameById(p.championId)));
        let msg = `🏆 **최고 밴 TOP3**\n`;
        bans.forEach((b, i) => {
            msg += `#${i+1} ${banNames[i]} (${b.count}회)\n`;
        });
        msg += `\n🏆 **최고 픽 TOP3**\n`;
        picks.forEach((p, i) => {
            msg += `#${i+1} ${pickNames[i]} (${p.count}회)\n`;
        });
        await interaction.reply({ content: msg });
    },
};
