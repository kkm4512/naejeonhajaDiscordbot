// index.js
require("dotenv").config();

// 모든 console 출력에 현재 시간 자동 prefix
['log', 'warn', 'error', 'info'].forEach(method => {
  const orig = console[method].bind(console);
  console[method] = (...args) => {
    const ts = new Date().toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', hour12: false });
    orig(`[${ts}]`, ...args);
  };
});
const {
  Client,
  GatewayIntentBits,
  Collection
} = require("discord.js");
const fs = require("fs");
const path = require("path");

// ----------------------------
// 클라이언트 선언
// ----------------------------
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ]
});

client.matchCache = new Map();

// ----------------------------
// 슬래시 명령어 로드 (실행용)
// ----------------------------
client.commands = new Collection();

// 동적으로 commands 폴더에서 명령어 로드
{
  const commandsPath = path.join(__dirname, "commands");
  const commandFiles = fs.existsSync(commandsPath)
    ? fs.readdirSync(commandsPath).filter(file => file.endsWith(".js"))
    : [];

  for (const file of commandFiles) {
    try {
      const cmd = require(path.join(commandsPath, file));
      if (cmd && cmd.data && cmd.execute) {
        client.commands.set(cmd.data.name, cmd);
      }
    } catch (err) {
      console.warn("Failed to load command file", file, err?.message || err);
    }
  }
}

// ----------------------------
// Ready
// ----------------------------
client.once("ready", async () => {
  console.log(`🤖 로그인 성공! ${client.user.tag}`);
  console.log(
    "📌 로드된 명령어:",
    [...client.commands.keys()].join(", ")
  );

  // 게임 저장 완료 트리거 감시 → 지정 채널에 자동 포스팅
  const notifyChannelId = process.env.DISCORD_NOTIFY_CHANNEL_ID;
  if (!notifyChannelId) {
    console.warn("[Discord] DISCORD_NOTIFY_CHANNEL_ID 미설정 — 자동 포스팅 비활성화");
    return;
  }

  const { buildGameEmbed } = require('./commands/matchList');
  const { db: firestore } = require('./db');

  firestore.collection('game_triggers')
    .where('processed', '==', false)
    .onSnapshot(async (snap) => {
      for (const change of snap.docChanges()) {
        if (change.type !== 'added') continue;
        const { gameId } = change.doc.data();
        try {
          const gameDoc = await firestore.collection('games').doc(String(gameId)).get();
          if (!gameDoc.exists) continue;

          const channel = await client.channels.fetch(notifyChannelId);
          if (!channel) continue;

          const embed = buildGameEmbed(String(gameId), gameDoc.data());
          await channel.send({ content: '🎮 내전 결과', embeds: [embed] });
          await change.doc.ref.update({ processed: true });
        } catch (err) {
          console.error(`[Discord] 자동 포스팅 실패 (gameId=${gameId}):`, err);
        }
      }
    });

  console.log(`[Discord] 게임 트리거 감시 시작 → 채널 ${notifyChannelId}`);
});

// ----------------------------
// 슬래시 명령어 처리
// ----------------------------
client.on("interactionCreate", async (interaction) => {
  // interactionCreate 이벤트가 트리거됨을 항상 로그로 남김
  console.log('[interactionCreate] type:', interaction.type, 'isButton:', interaction.isButton?.(), 'customId:', interaction.customId, 'commandName:', interaction.commandName);

  // Autocomplete 처리
  if (interaction.isAutocomplete()) {
    const command = client.commands.get(interaction.commandName);
    if (!command) {
      console.warn("❓ Autocomplete 명령어 없음:", interaction.commandName);
      return;
    }
    if (typeof command.autocomplete === 'function') {
      try {
        await command.autocomplete(interaction);
      } catch (err) {
        console.error('[Autocomplete Error]', err);
      }
    }
    return;
  }

  // 버튼 클릭 처리
  if (interaction.isButton && interaction.isButton()) {
    console.log('[interactionCreate] 버튼 customId:', interaction.customId);
    return;
  }

  // 슬래시 명령어 처리
  if (!interaction.isChatInputCommand()) return;

  const command = client.commands.get(interaction.commandName);
  if (!command) {
    console.warn("❓ 알 수 없는 명령어:", interaction.commandName);
    return;
  }

  try {
    await command.execute(interaction);
  } catch (err) {
    console.error(err);
    if (!interaction.replied && !interaction.deferred) {
      await interaction.reply({
        content: "❌ 명령어 실행 중 오류가 발생했습니다.",
        flags: 64
      });
    }
  }
});

// ----------------------------
// 전역 에러 안전망 (서버 크래시 방지)
// ----------------------------
process.on('unhandledRejection', (err) => {
  console.error('[UnhandledRejection]', err);
});
process.on('uncaughtException', (err) => {
  console.error('[UncaughtException]', err);
});

// ----------------------------
// 로그인
// ----------------------------
client.login(process.env.TOKEN);

