require("dotenv").config();
const { REST, Routes } = require("discord.js");
const fs = require("fs");
const path = require("path");

const rest = new REST({ version: "10" }).setToken(process.env.TOKEN);

async function deleteGlobalCommands() {
  try {
    console.log("🟥 [1/3] 전역(Global) 슬래시 명령어 삭제 중...");

    await rest.put(
      Routes.applicationCommands(process.env.CLIENT_ID),
      { body: [] }
    );

    console.log("🟩 전역(Global) 슬래시 명령어 삭제 완료!");
  } catch (err) {
    console.error("❌ 전역 명령어 삭제 실패:", err);
  }
}

async function deleteGuildCommands() {
  try {
    console.log("🟥 [2/3] 길드(Guild) 슬래시 명령어 삭제 중...");

    await rest.put(
      Routes.applicationGuildCommands(process.env.CLIENT_ID, process.env.GUILD_ID),
      { body: [] }
    );

    console.log("🟩 길드(Guild) 슬래시 명령어 삭제 완료!");
  } catch (err) {
    console.error("❌ 길드 명령어 삭제 실패:", err);
  }
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function registerCommands() {
  try {
    console.log("🟦 [3/3] 새로운 슬래시 명령어 등록 중...");

    const commands = [];
    const commandsPath = path.join(__dirname, "commands");
    const commandFiles = fs.readdirSync(commandsPath).filter(file => file.endsWith(".js"));
    console.log(`[DEBUG] commands 폴더 내 파일:`, commandFiles);

    for (const file of commandFiles) {
      const filePath = path.join(commandsPath, file);
      // require cache 삭제 (명령어 수정시 최신 반영)
      delete require.cache[require.resolve(filePath)];
      try {
        const command = require(filePath);
        if (command.data) {
          commands.push(command.data.toJSON());
          console.log(`[DEBUG] 등록 준비: ${file}`);
        } else {
          console.warn(`[WARN] data 필드 없음: ${file}`);
        }
      } catch (e) {
        console.error(`[ERROR] ${file} require 실패:`, e);
      }
    }
    console.log(`[DEBUG] 등록할 명령어 개수: ${commands.length}`);

    // 등록 전 1초 대기 (rate limit 방지)
    await sleep(1000);

    try {
      const response = await rest.put(
        Routes.applicationGuildCommands(process.env.CLIENT_ID, process.env.GUILD_ID),
        { body: commands }
      );
      console.log('[DEBUG] Discord 응답:', response);
      console.log("🟩 슬래시 명령어 등록 완료!");
    } catch (err) {
      console.error("❌ 명령어 등록 실패:", err);
      if (err.stack) console.error(err.stack);
      if (err.rawError) console.error('[DEBUG] Discord API 오류:', err.rawError);
      throw err;
    }
  } catch (err) {
    console.error("❌ 명령어 등록 실패:", err);
    if (err.stack) console.error(err.stack);
  }
}

(async () => {
  try {
    console.log("🚀 디스코드 명령어 전체 재배포 시작...\n");

    await deleteGlobalCommands();
    await sleep(1000);
    await deleteGuildCommands();
    await sleep(1000);
    await registerCommands();

    console.log("\n🎉 모든 작업이 성공적으로 완료되었습니다!");
    setTimeout(() => process.exit(0), 500);
  } catch (err) {
    console.error("[FATAL] 전체 배포 중 오류 발생:", err);
    if (err && err.stack) console.error(err.stack);
    setTimeout(() => process.exit(1), 1000);
  }
})();
