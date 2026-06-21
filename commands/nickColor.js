const { SlashCommandBuilder } = require("discord.js");

// 미리 정의된 색상 이름
const PRESET_COLORS = {
  "빨강": "#FF0000",
  "빨간색": "#FF0000",
  "주황": "#FFA500",
  "주황색": "#FFA500",
  "노랑": "#FFFF00",
  "노란색": "#FFFF00",
  "초록": "#00FF00",
  "초록색": "#00FF00",
  "파랑": "#0000FF",
  "파란색": "#0000FF",
  "남색": "#4B0082",
  "남색색": "#4B0082",
  "보라": "#9400D3",
  "보라색": "#9400D3",
  "핑크": "#FF1493",
  "핑크색": "#FF1493",
  "하얀": "#FFFFFF",
  "하얀색": "#FFFFFF",
  "검정": "#000000",
  "검은색": "#000000",
  "회색": "#808080",
  "갈색": "#A52A2A",
  "청록": "#00CED1",
  "골드": "#FFD700",
  "금색": "#FFD700",
  "연두": "#ADFF2F",
  "라임": "#00FF00"
};

function isValidHexColor(color) {
  return /^#[0-9A-F]{6}$/i.test(color);
}

function hexToDecimal(hex) {
  return parseInt(hex.replace("#", ""), 16);
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName("nickcolor")
    .setDescription("당신의 닉네임 색깔을 변경합니다.")
    .addStringOption(opt =>
      opt
        .setName("색상")
        .setDescription("색상 이름(빨강, 파랑 등) 또는 HEX 코드(#FF0000)")
        .setRequired(true)
        .setAutocomplete(true)
    ),

  async autocomplete(interaction) {
    const focusedValue = interaction.options.getFocused(true).value.toLowerCase();
    const colorNames = Object.keys(PRESET_COLORS);
    
    const filtered = colorNames
      .filter(name => name.toLowerCase().includes(focusedValue))
      .slice(0, 25); // Discord는 최대 25개까지만 지원

    await interaction.respond(
      filtered.map(name => ({
        name: name,
        value: PRESET_COLORS[name]
      }))
    );
  },

  async execute(interaction) {
    await interaction.deferReply();

    try {
      const colorInput = interaction.options.getString("색상").toUpperCase();
      const member = interaction.member;
      const guild = interaction.guild;

      // 색상 입력 값 검증
      let hexColor;
      if (isValidHexColor(colorInput)) {
        hexColor = colorInput;
      } else if (PRESET_COLORS[colorInput]) {
        hexColor = PRESET_COLORS[colorInput];
      } else {
        return interaction.editReply({
          content: `❌ 올바르지 않은 색상입니다. HEX 코드(#RRGGBB) 또는 미리 정의된 색상을 사용하세요.\n\n**미리 정의된 색상**: ${Object.keys(PRESET_COLORS).join(", ")}`
        });
      }

      // 권한 확인
      if (!guild.members.me.permissions.has("ManageRoles")) {
        return interaction.editReply({
          content: "❌ 봇이 역할을 관리할 권한이 없습니다."
        });
      }

      // 기존 색상 역할 제거 (colorRole-로 시작하는 모든 역할)
      const existingColorRoles = member.roles.cache.filter(role =>
        role.name.startsWith("colorRole-")
      );

      for (const [, role] of existingColorRoles) {
        try {
          await member.roles.remove(role);
        } catch (err) {
          console.error("역할 제거 실패:", err);
        }
      }

      // 같은 색상의 역할이 이미 존재하는지 확인
      const roleName = `colorRole-${hexColor}`;
      let colorRole = guild.roles.cache.find(role => role.name === roleName);

      // 역할이 없으면 생성
      if (!colorRole) {
        try {
          colorRole = await guild.roles.create({
            name: roleName,
            color: hexToDecimal(hexColor),
            reason: `사용자가 요청한 닉네임 색상: ${hexColor}`
          });
        } catch (err) {
          console.error("역할 생성 실패:", err);
          return interaction.editReply({
            content: `❌ 역할 생성 중 오류가 발생했습니다: ${err.message}`
          });
        }
      }

      // 색상 역할 할당
      try {
        await member.roles.add(colorRole);
      } catch (err) {
        console.error("역할 할당 실패:", err);
        return interaction.editReply({
          content: `❌ 역할 할당 중 오류가 발생했습니다: ${err.message}`
        });
      }

      return interaction.editReply({
        content: `✅ 닉네임 색깔이 변경되었습니다! 새로운 색상: \`${hexColor}\``
      });
    } catch (err) {
      console.error("[nickColor Error]", err);
      return interaction.editReply({
        content: `❌ 오류가 발생했습니다: ${err.message}`
      });
    }
  }
};
