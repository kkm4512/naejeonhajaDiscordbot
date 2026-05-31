// index.js
require("dotenv").config();
const {
  Client,
  GatewayIntentBits,
  Collection
} = require("discord.js");
const fs = require("fs");
const path = require("path");
const http = require("http");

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
client.once("ready", () => {
  console.log(`🤖 로그인 성공! ${client.user.tag}`);
  console.log(
    "📌 로드된 명령어:",
    [...client.commands.keys()].join(", ")
  );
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
    // 도박하기 전액걸기
    if (interaction.customId === 'bet_allin') {
      const gambleCmd = client.commands.get('도박하기');
      if (gambleCmd && typeof gambleCmd.handleAllIn === 'function') {
        try {
          await gambleCmd.handleAllIn(interaction);
        } catch (err) {
          console.error(err);
          if (!interaction.replied && !interaction.deferred) {
            await interaction.reply({
              content: "❌ 전액걸기 실행 중 오류가 발생했습니다.",
              flags: 64
            }).catch(() => {});
          }
        }
      }
      return;
    }
    // 버튼이지만 위 조건에 해당 안 됨
    console.log('[interactionCreate] 버튼이지만 customId 미일치:', interaction.customId);
    return;
  }
  // 버튼이 아닌 경우
  console.log('[interactionCreate] 버튼이 아님, type:', interaction.type);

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

// 버튼 처리: (이전 내전 기록 버튼 핸들러는 관련 명령 삭제로 제거됨)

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
// 헬스체크 HTTP 서버
// ----------------------------
http.createServer((req, res) => {
  if (req.url === '/health' && req.method === 'GET') {
    const ready = client.isReady();
    res.writeHead(ready ? 200 : 503, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: ready ? 'ok' : 'not_ready' }));
  } else {
    res.writeHead(404);
    res.end();
  }
}).listen(3000, () => console.log('[health] http://localhost:3000/health'));

// ----------------------------
// 로그인
// ----------------------------
client.login(process.env.TOKEN);

