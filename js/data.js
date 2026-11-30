/* =========================================================
 * 職業與定位資料 + 素材路徑（集中管理）
 * 要更換圖示，只需修改 ASSET_BASE 或各項 icon 檔名。
 * ========================================================= */
(function (root) {
  'use strict';

  var ASSET_BASE = 'assets/icons/';

  // 定位（role）。group 用於 4 人本的「DPS」合併判斷。
  var ROLES = {
    tank:   { id: 'tank',   name: '坦克',     short: 'TANK',   group: 'tank',   color: '#6f9bd1', soft: '#e4edf8',  icon: 'role/TankRole.png' },
    healer: { id: 'healer', name: '治療',     short: 'HEALER', group: 'healer', color: '#79a985', soft: '#e5f0e7',  icon: 'role/HealerRole.png' },
    melee:  { id: 'melee',  name: '近戰輸出', short: 'MELEE',  group: 'dps',    color: '#d4878d', soft: '#f8e5e6',   icon: 'role/DPSRole.png' },
    ranged: { id: 'ranged', name: '物理遠程', short: 'RANGED', group: 'dps',    color: '#cfa15a', soft: '#f7eedb',  icon: 'role/DPSRole.png' },
    caster: { id: 'caster', name: '魔法遠程', short: 'CASTER', group: 'dps',    color: '#9d88c7', soft: '#ece6f5', icon: 'role/DPSRole.png' }
  };
  var ROLE_ORDER = ['tank', 'healer', 'melee', 'ranged', 'caster'];
  var DPS_ROLES = ['melee', 'ranged', 'caster'];

  var JOBS = [
    { id: 'PLD', name: '騎士',     en: 'Paladin',     role: 'tank',   icon: 'job/Paladin.png' },
    { id: 'WAR', name: '戰士',     en: 'Warrior',     role: 'tank',   icon: 'job/Warrior.png' },
    { id: 'DRK', name: '暗黑騎士', en: 'Dark Knight', role: 'tank',   icon: 'job/DarkKnight.png' },
    { id: 'GNB', name: '絕槍戰士', en: 'Gunbreaker',  role: 'tank',   icon: 'job/Gunbreaker.png' },

    { id: 'WHM', name: '白魔',     en: 'White Mage',  role: 'healer', icon: 'job/WhiteMage.png' },
    { id: 'SCH', name: '學者',     en: 'Scholar',     role: 'healer', icon: 'job/Scholar.png' },
    { id: 'AST', name: '占星術師', en: 'Astrologian', role: 'healer', icon: 'job/Astrologian.png' },
    { id: 'SGE', name: '賢者',     en: 'Sage',        role: 'healer', icon: 'job/Sage.png' },

    { id: 'MNK', name: '武僧',     en: 'Monk',        role: 'melee',  icon: 'job/Monk.png' },
    { id: 'DRG', name: '龍騎士',   en: 'Dragoon',     role: 'melee',  icon: 'job/Dragoon.png' },
    { id: 'NIN', name: '忍者',     en: 'Ninja',       role: 'melee',  icon: 'job/Ninja.png' },
    { id: 'SAM', name: '武士',     en: 'Samurai',     role: 'melee',  icon: 'job/Samurai.png' },
    { id: 'RPR', name: '鐮刀',     en: 'Reaper',      role: 'melee',  icon: 'job/Reaper.png' },
    { id: 'VPR', name: '蝰蛇',     en: 'Viper',       role: 'melee',  icon: 'job/Viper.png' },

    { id: 'BRD', name: '吟遊詩人', en: 'Bard',        role: 'ranged', icon: 'job/Bard.png' },
    { id: 'MCH', name: '機工士',   en: 'Machinist',   role: 'ranged', icon: 'job/Machinist.png' },
    { id: 'DNC', name: '舞者',     en: 'Dancer',      role: 'ranged', icon: 'job/Dancer.png' },

    { id: 'BLM', name: '黑魔道士', en: 'Black Mage',  role: 'caster', icon: 'job/BlackMage.png' },
    { id: 'SMN', name: '召喚士',   en: 'Summoner',    role: 'caster', icon: 'job/Summoner.png' },
    { id: 'RDM', name: '赤魔道士', en: 'Red Mage',    role: 'caster', icon: 'job/RedMage.png' },
    { id: 'PCT', name: '繪靈法師', en: 'Pictomancer', role: 'caster', icon: 'job/Pictomancer.png' }
  ];

  var JOB_MAP = {};
  JOBS.forEach(function (j) { JOB_MAP[j.id] = j; });

  function iconUrl(path) { return ASSET_BASE + path; }

  root.FF = root.FF || {};
  root.FF.data = {
    ASSET_BASE: ASSET_BASE,
    ROLES: ROLES,
    ROLE_ORDER: ROLE_ORDER,
    DPS_ROLES: DPS_ROLES,
    JOBS: JOBS,
    JOB_MAP: JOB_MAP,
    jobIcon: function (jobId) { return iconUrl(JOB_MAP[jobId].icon); },
    roleIcon: function (roleId) { return iconUrl(ROLES[roleId].icon); },
    jobsByRole: function (roleId) { return JOBS.filter(function (j) { return j.role === roleId; }); }
  };
})(typeof window !== 'undefined' ? window : globalThis);
