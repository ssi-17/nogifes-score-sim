const STORAGE_KEY_STATE = "nogifes_sim_state_v9";
const STORAGE_KEY_PRESETS = "nogifes_sim_presets_v9";
const STORAGE_KEY_CARD_MASTER = "nogifes_card_master_v9";
const STORAGE_KEY_SKILL_MASTER = "nogifes_skill_master_v9";
const STORAGE_KEY_COLLAPSE = "nogifes_ui_collapse_v9";
const GAS_WEB_APP_URL = "https://script.google.com/macros/s/AKfycbxVNhyTbDHAApx2ehfH9ZoxlS39jGe1TysBLSIN0jqcC8-dvyJg2UFxXEoRkEZGeIMopQ/exec";
const CARD_COUNT = 5;

const EMPTY_SKILL = {
  id: "",
  name: "スキルなし",
  requiredNotes: 0,
  activeNotes: 0,
  scoreRate: 0,
  comboBonus: 0,
  comboThreshold: 0,
  splitDirection: 0,
};

const EMPTY_CARD = {
  cardId: "",
  attribute: "",
  type: "",
  gp: "",
  skillId: "",
};

const DEFAULTS = {
  notes: 750,
  leaderGpBoost: "",
  cards: Array.from({ length: CARD_COUNT }, () => ({ ...EMPTY_CARD })),
};

const SKILL_SIZE_RANK = {
  XS: 0,
  S: 1,
  M: 2,
  L: 3,
  XL: 4,
};

const CARD_ATTRIBUTE_RANK = {
  sun: 1,
  star: 2,
  moon: 3,
};

const CARD_ATTRIBUTE_GROUPS = [
  { key: "sun", label: "太陽" },
  { key: "star", label: "星" },
  { key: "moon", label: "月" },
  { key: "", label: "未選択" },
];

const els = {
  form: document.getElementById("calc-form"),
  notes: document.getElementById("notes"),
  leaderGpBoost: document.getElementById("leaderGpBoost"),
  cardsContainer: document.getElementById("cards-container"),
  totalGp: document.getElementById("total-gp"),
  totalActiveNotes: document.getElementById("total-active-notes"),
  totalScore: document.getElementById("total-score"),
  barBase: document.getElementById("bar-base"),
  barCombo: document.getElementById("bar-combo"),
  barSkill: document.getElementById("bar-skill"),
  baseScore: document.getElementById("base-score"),
  comboScore: document.getElementById("combo-score"),
  skillScore: document.getElementById("skill-score"),
  cardContributions: document.getElementById("card-contributions"),
  savePreset: document.getElementById("save-preset"),
  resetBtn: document.getElementById("reset-btn"),
  presetList: document.getElementById("preset-list"),
  // スキルマスタ（8項目）
  skillPanel: document.getElementById("skill-section-panel"),
  skillFormToggle: document.getElementById("skill-form-toggle"),
  skillFormCollapse: document.getElementById("skill-form-collapse"),
  skillForm: document.getElementById("skill-master-form"),
  skillId: document.getElementById("skill-master-id"),
  skillName: document.getElementById("skill-master-name"),
  skillRequiredNotes: document.getElementById("skill-master-required-notes"),
  skillActiveNotes: document.getElementById("skill-master-active-notes"),
  skillScoreRate: document.getElementById("skill-master-score-rate"),
  skillComboBonus: document.getElementById("skill-master-combo-bonus"),
  skillComboThreshold: document.getElementById("skill-master-combo-threshold"),
  skillSplitDirection: document.getElementById("skill-master-split-direction"),
  skillReset: document.getElementById("skill-master-reset"),
  skillSync: document.getElementById("skill-master-sync"),
  skillStatus: document.getElementById("skill-master-status"),
  skillList: document.getElementById("skill-master-list"),
  // カードマスタ
  masterPanel: document.getElementById("master-section-panel"),
  masterFormToggle: document.getElementById("master-form-toggle"),
  masterFormCollapse: document.getElementById("master-form-collapse"),
  masterForm: document.getElementById("master-card-form"),
  masterId: document.getElementById("master-card-id"),
  masterName: document.getElementById("master-card-name"),
  masterAttribute: document.getElementById("master-card-attribute"),
  masterType: document.getElementById("master-card-type"),
  masterGp: document.getElementById("master-card-gp"),
  masterSkillId: document.getElementById("master-card-skill-id"),
  masterReset: document.getElementById("master-card-reset"),
  masterSync: document.getElementById("master-card-sync"),
  masterStatus: document.getElementById("master-card-status"),
  masterList: document.getElementById("master-card-list"),
};

let skillMaster = [];
let cardMaster = [];
let syncingAction = null;
let busyTargetId = "";

const collapseState = loadCollapseState();

const syncMeta = {
  cards: { state: "info", count: 0, lastSyncedAt: "" },
  skills: { state: "info", count: 0, lastSyncedAt: "" },
};

function loadCollapseState() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY_COLLAPSE) || "{}");
    return {
      skills: parsed?.skills && typeof parsed.skills === "object" ? parsed.skills : {},
      cards: parsed?.cards && typeof parsed.cards === "object" ? parsed.cards : {},
      skillFormCollapsed: Boolean(parsed?.skillFormCollapsed),
      masterFormCollapsed: Boolean(parsed?.masterFormCollapsed),
    };
  } catch {
    return { skills: {}, cards: {}, skillFormCollapsed: false, masterFormCollapsed: false };
  }
}

function saveCollapseState() {
  localStorage.setItem(STORAGE_KEY_COLLAPSE, JSON.stringify(collapseState));
}

function applyFormCollapseState(target) {
  const isSkill = target === "skill";
  const collapsed = isSkill ? Boolean(collapseState.skillFormCollapsed) : Boolean(collapseState.masterFormCollapsed);
  const panel = isSkill ? els.skillPanel : els.masterPanel;
  const container = isSkill ? els.skillFormCollapse : els.masterFormCollapse;
  const button = isSkill ? els.skillFormToggle : els.masterFormToggle;

  if (panel) panel.classList.toggle("is-collapsed", collapsed);
  if (container) container.classList.toggle("is-collapsed", collapsed);
  if (button) button.setAttribute("aria-expanded", String(!collapsed));
}

function setFormCollapsed(target, collapsed) {
  if (target === "skill") collapseState.skillFormCollapsed = Boolean(collapsed);
  else collapseState.masterFormCollapsed = Boolean(collapsed);
  saveCollapseState();
  applyFormCollapseState(target);
}

function setGroupCollapsed(scope, key, collapsed) {
  collapseState[scope][key] = Boolean(collapsed);
  saveCollapseState();
}

function formatTimeNow() {
  return new Date().toLocaleTimeString("ja-JP", { hour12: false });
}

function formatScopedStatus(scope, message, state) {
  const meta = syncMeta[scope];
  const parts = [`[${scope === "cards" ? "cards" : "skills"}] ${message}`];
  if (state === "info" && meta.lastSyncedAt) {
    parts.push(`最終同期 ${meta.lastSyncedAt}`);
  } else if (meta.lastSyncedAt) {
    parts.push(`前回成功 ${meta.lastSyncedAt}`);
  } else {
    parts.push("未同期");
  }
  return parts.join(" / ");
}

function setSkillStatus(message, state = "info", { includeMeta = true } = {}) {
  if (!els.skillStatus) return;
  els.skillStatus.textContent = includeMeta ? formatScopedStatus("skills", message, state) : message;
  els.skillStatus.dataset.state = state;
}

function setMasterStatus(message, state = "info", { includeMeta = true } = {}) {
  if (!els.masterStatus) return;
  els.masterStatus.textContent = includeMeta ? formatScopedStatus("cards", message, state) : message;
  els.masterStatus.dataset.state = state;
}

function getMasterSubmitButton() {
  return els.masterForm?.querySelector('button[type="submit"]') || null;
}

function getSkillSubmitButton() {
  return els.skillForm?.querySelector('button[type="submit"]') || null;
}

function applyBusyState() {
  const isBusy = syncingAction !== null;
  const cardSubmitBtn = getMasterSubmitButton();
  const skillSubmitBtn = getSkillSubmitButton();

  if (els.masterForm) els.masterForm.setAttribute("aria-busy", String(isBusy));
  if (els.skillForm) els.skillForm.setAttribute("aria-busy", String(isBusy));

  [els.masterSync, els.skillSync].forEach((btn) => {
    if (!btn) return;
    btn.disabled = isBusy;
    btn.dataset.busy = String(syncingAction === "sync");
    btn.textContent = syncingAction === "sync" ? "再同期中..." : "シート再同期";
  });

  if (cardSubmitBtn) {
    cardSubmitBtn.disabled = isBusy;
    cardSubmitBtn.dataset.busy = String(syncingAction === "save");
    cardSubmitBtn.textContent = syncingAction === "save" ? "保存中..." : "シートに保存";
  }
  if (els.masterReset) els.masterReset.disabled = isBusy;

  if (skillSubmitBtn) {
    skillSubmitBtn.disabled = isBusy;
    skillSubmitBtn.dataset.busy = String(syncingAction === "skill-save");
    skillSubmitBtn.textContent = syncingAction === "skill-save" ? "保存中..." : "スキルを保存";
  }
  if (els.skillReset) els.skillReset.disabled = isBusy;

  if (els.masterList) {
    els.masterList.querySelectorAll('button[data-action="delete"]').forEach((btn) => {
      const isTargetDelete = syncingAction === "delete" && btn.dataset.cardId === busyTargetId;
      btn.disabled = isBusy;
      btn.dataset.busy = String(isTargetDelete);
      btn.textContent = isTargetDelete ? "削除中..." : "削除";
    });
  }

  if (els.skillList) {
    els.skillList.querySelectorAll('button[data-action="skill-delete"]').forEach((btn) => {
      const isTargetDelete = syncingAction === "skill-delete" && btn.dataset.skillId === busyTargetId;
      btn.disabled = isBusy;
      btn.dataset.busy = String(isTargetDelete);
      btn.textContent = isTargetDelete ? "削除中..." : "削除";
    });
  }
}

async function runSyncTask(action, { targetId = "", statusTarget = "card", statusText, fn }) {
  if (syncingAction) return null;
  syncingAction = action;
  busyTargetId = targetId;
  if (statusTarget === "skill") setSkillStatus(statusText, "busy", { includeMeta: false });
  else setMasterStatus(statusText, "busy", { includeMeta: false });
  applyBusyState();
  try {
    return await fn();
  } finally {
    syncingAction = null;
    busyTargetId = "";
    applyBusyState();
  }
}

function attributeLabel(attribute) {
  if (attribute === "sun") return "太陽";
  if (attribute === "star") return "星";
  if (attribute === "moon") return "月";
  return "-";
}

function typeLabel(type) {
  if (type === "rhythm") return "リズム";
  if (type === "melody") return "メロディ";
  if (type === "harmony") return "ハーモニー";
  if (type === "groove") return "グルーヴ";
  if (type === "beat") return "ビート";
  return "-";
}

function getSortedCardMaster() {
  return [...cardMaster].sort((a, b) => {
    const rankA = CARD_ATTRIBUTE_RANK[String(a?.attribute || "").trim()] ?? 4;
    const rankB = CARD_ATTRIBUTE_RANK[String(b?.attribute || "").trim()] ?? 4;
    if (rankA !== rankB) return rankA - rankB;

    const nameA = String(a?.name || "").trim();
    const nameB = String(b?.name || "").trim();
    const nameCmp = nameA.localeCompare(nameB, "ja", {
      sensitivity: "base",
      numeric: true,
    });
    if (nameCmp !== 0) return nameCmp;

    return String(a?.id || "").localeCompare(String(b?.id || ""));
  });
}

function normalizeSkillRecord(raw) {
  const dir = Number(raw?.splitDirection);
  return {
    id: String(raw?.id || "").trim(),
    name: String(raw?.name || "").trim(),
    requiredNotes: Math.max(0, Number(raw?.requiredNotes) || 0),
    activeNotes: Math.max(0, Number(raw?.activeNotes) || 0),
    scoreRate: Math.max(0, Number(raw?.scoreRate) || 0),
    comboBonus: Math.max(0, Number(raw?.comboBonus) || 0),
    comboThreshold: Math.max(0, Number(raw?.comboThreshold) || 0),
    splitDirection: dir === 1 || dir === 2 ? dir : 0,
  };
}

function normalizeSizeToken(rawToken) {
  const half = String(rawToken || "")
    .trim()
    .replace(/[ＳＭＬＸ]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .toUpperCase();
  if (half === "XL" || half === "L" || half === "M" || half === "S" || half === "XS") {
    return half;
  }
  return "";
}

function parseSkillSortKey(skill) {
  const rawName = String(skill?.name || "").trim();
  const match = rawName.match(
    /^(.*?)(?:[\s\-_]*[（(]\s*(XL|XS|L|M|S|ＸＬ|ＸＳ|Ｌ|Ｍ|Ｓ)\s*[）)]|[\s\-_]+(XL|XS|L|M|S|ＸＬ|ＸＳ|Ｌ|Ｍ|Ｓ)|(XL|XS|L|M|S|ＸＬ|ＸＳ|Ｌ|Ｍ|Ｓ))$/i
  );

  let baseName = rawName;
  let sizeToken = "";
  if (match) {
    const candidateBase = String(match[1] || "").trim();
    const candidateSize = normalizeSizeToken(match[2] || match[3] || match[4] || "");
    if (candidateBase && candidateSize) {
      baseName = candidateBase;
      sizeToken = candidateSize;
    }
  }

  return {
    baseName,
    sizeRank: sizeToken ? SKILL_SIZE_RANK[sizeToken] : 5,
    rawName,
    id: String(skill?.id || ""),
  };
}

function getSortedSkillMaster() {
  return [...skillMaster].sort((a, b) => {
    const ka = parseSkillSortKey(a);
    const kb = parseSkillSortKey(b);
    const baseCmp = ka.baseName.localeCompare(kb.baseName, "ja", {
      sensitivity: "base",
      numeric: true,
    });
    if (baseCmp !== 0) return baseCmp;
    if (ka.sizeRank !== kb.sizeRank) return ka.sizeRank - kb.sizeRank;
    const rawCmp = ka.rawName.localeCompare(kb.rawName, "ja", { numeric: true });
    if (rawCmp !== 0) return rawCmp;
    return ka.id.localeCompare(kb.id);
  });
}

function skillSummaryMeta(skill) {
  const rate = Number(skill?.scoreRate) || 0;
  const combo = Number(skill?.comboBonus) || 0;
  const threshold = Number(skill?.comboThreshold) || 0;
  const dir = Number(skill?.splitDirection) || 0;

  if (threshold > 0 && dir === 1) return { badgeClass: "split", short: `分岐1(${threshold}c)` };
  if (threshold > 0 && dir === 2) return { badgeClass: "split", short: `分岐2(${threshold}c)` };
  if (rate > 0 && combo === 0) return { badgeClass: "rate", short: `UP ${rate}%` };
  if (combo > 0 && rate === 0) return { badgeClass: "combo", short: `補正 ${combo}pt` };
  if (rate > 0 || combo > 0) return { badgeClass: "rate", short: `UP ${rate}% / ${combo}pt` };
  return { badgeClass: "none", short: "なし" };
}

function findSkillById(skillId) {
  if (!skillId) return EMPTY_SKILL;
  return skillMaster.find((s) => s.id === skillId) || EMPTY_SKILL;
}

function loadCachedSkillMaster() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY_SKILL_MASTER) || "[]");
    skillMaster = Array.isArray(parsed)
      ? parsed.map(normalizeSkillRecord).filter((s) => s.id && s.name)
      : [];
  } catch {
    skillMaster = [];
  }
  return skillMaster;
}

function saveSkillMaster() {
  localStorage.setItem(STORAGE_KEY_SKILL_MASTER, JSON.stringify(skillMaster));
}

function renderSkillSelects() {
  const sortedSkills = getSortedSkillMaster();

  if (els.masterSkillId) {
    const prev = els.masterSkillId.value;
    els.masterSkillId.innerHTML = '<option value="">スキルなし</option>';
    sortedSkills.forEach((s) => {
      const opt = document.createElement("option");
      opt.value = s.id;
      opt.textContent = `${s.name}（${skillSummaryMeta(s).short}）`;
      els.masterSkillId.appendChild(opt);
    });
    els.masterSkillId.value = skillMaster.some((s) => s.id === prev) ? prev : "";
  }

  const slotSelects = els.cardsContainer.querySelectorAll('select[data-field="skillId"]');
  slotSelects.forEach((select) => {
    const prev = select.value;
    select.innerHTML = '<option value="">スキルなし</option>';
    sortedSkills.forEach((s) => {
      const opt = document.createElement("option");
      opt.value = s.id;
      opt.textContent = `${s.name}（${skillSummaryMeta(s).short}）`;
      select.appendChild(opt);
    });
    select.value = skillMaster.some((s) => s.id === prev) ? prev : "";
  });
}

function createCollapsibleGroup({ scope, key, title, count, attr = "", items, buildItem }) {
  const isCollapsed = Boolean(collapseState[scope]?.[key]);
  const section = document.createElement("section");
  section.className = isCollapsed ? "master-group is-collapsed" : "master-group";
  if (attr) section.dataset.attr = attr;

  const toggleBtn = document.createElement("button");
  toggleBtn.type = "button";
  toggleBtn.className = "master-group-toggle";
  toggleBtn.setAttribute("aria-expanded", String(!isCollapsed));
  toggleBtn.innerHTML = `
    <span class="master-group-toggle-left">
      <span class="master-group-caret" aria-hidden="true">▼</span>
      <span>${title}</span>
    </span>
    <span class="master-group-count">${count}件</span>
  `;

  const ul = document.createElement("ul");
  ul.className = "master-group-list";
  items.forEach((item) => ul.appendChild(buildItem(item)));

  toggleBtn.addEventListener("click", () => {
    const nextCollapsed = !section.classList.contains("is-collapsed");
    section.classList.toggle("is-collapsed", nextCollapsed);
    toggleBtn.setAttribute("aria-expanded", String(!nextCollapsed));
    setGroupCollapsed(scope, key, nextCollapsed);
  });

  section.append(toggleBtn, ul);
  return section;
}

function createSkillListItem(skill) {
  const li = document.createElement("li");
  li.className = "master-item";

  const meta = skillSummaryMeta(skill);
  const dirLabel =
    Number(skill.splitDirection) === 1
      ? "UP→pt"
      : Number(skill.splitDirection) === 2
        ? "pt→UP"
        : "分岐なし";

  const main = document.createElement("div");
  main.className = "master-item-main";

  const head = document.createElement("div");
  head.className = "master-item-head";

  const title = document.createElement("span");
  title.className = "master-item-title";
  title.textContent = skill.name;

  const badge = document.createElement("span");
  badge.className = `master-item-tag ${meta.badgeClass}`;
  badge.textContent = meta.short;

  head.append(title, badge);

  const sub = document.createElement("div");
  sub.className = "master-item-meta";
  sub.textContent = `${skill.requiredNotes}/${skill.activeNotes}ノーツ・UP ${skill.scoreRate}%・pt ${skill.comboBonus}・分岐 ${skill.comboThreshold}c (${dirLabel})`;

  main.append(head, sub);

  const actions = document.createElement("div");
  actions.className = "preset-actions";

  const editBtn = document.createElement("button");
  editBtn.type = "button";
  editBtn.className = "secondary";
  editBtn.textContent = "編集";
  editBtn.addEventListener("click", () => {
    if (syncingAction || !els.skillForm) return;
    setFormCollapsed("skill", false);
    if (els.skillId) els.skillId.value = skill.id;
    if (els.skillName) els.skillName.value = skill.name;
    if (els.skillRequiredNotes) els.skillRequiredNotes.value = skill.requiredNotes ?? "";
    if (els.skillActiveNotes) els.skillActiveNotes.value = skill.activeNotes ?? "";
    if (els.skillScoreRate) els.skillScoreRate.value = skill.scoreRate ?? "";
    if (els.skillComboBonus) els.skillComboBonus.value = skill.comboBonus ?? "";
    if (els.skillComboThreshold) els.skillComboThreshold.value = skill.comboThreshold ?? "";
    if (els.skillSplitDirection) els.skillSplitDirection.value = String(skill.splitDirection ?? 0);
    els.skillName?.focus();
    setSkillStatus(`「${skill.name}」を編集中`, "info");
  });

  const delBtn = document.createElement("button");
  delBtn.type = "button";
  delBtn.className = "danger";
  delBtn.dataset.action = "skill-delete";
  delBtn.dataset.skillId = skill.id;
  delBtn.textContent = "削除";
  delBtn.addEventListener("click", async () => {
    if (syncingAction) return;
    if (!window.confirm(`スキル「${skill.name}」をスプレッドシートから削除しますか？`)) return;
    try {
      await runSyncTask("skill-delete", {
        targetId: skill.id,
        statusTarget: "skill",
        statusText: `スキル「${skill.name}」をシートから削除中...`,
        fn: async () => {
          await deleteSkillMasterRequest(skill.id);
          await fetchAllMastersInternal();
          render();
          syncMeta.skills = { ...syncMeta.skills, count: skillMaster.length, lastSyncedAt: formatTimeNow() };
          setSkillStatus(`スキル「${skill.name}」を削除しました。`, "info");
        },
      });
    } catch (err) {
      setSkillStatus(`スキル削除に失敗しました: ${err.message}`, "error");
    }
  });

  actions.append(editBtn, delBtn);
  li.append(main, actions);
  return li;
}

function renderSkillList() {
  if (!els.skillList) return;
  els.skillList.innerHTML = "";
  if (skillMaster.length === 0) {
    els.skillList.innerHTML = '<div class="contrib-meta">登録されたスキルはありません。</div>';
    return;
  }

  const sortedSkills = getSortedSkillMaster();
  const groups = [];
  const groupMap = new Map();

  sortedSkills.forEach((skill) => {
    const key = parseSkillSortKey(skill).baseName;
    if (!groupMap.has(key)) {
      const bucket = { key, items: [] };
      groupMap.set(key, bucket);
      groups.push(bucket);
    }
    groupMap.get(key).items.push(skill);
  });

  groups.forEach((group) => {
    els.skillList.appendChild(
      createCollapsibleGroup({
        scope: "skills",
        key: group.key,
        title: group.key,
        count: group.items.length,
        items: group.items,
        buildItem: createSkillListItem,
      })
    );
  });

  applyBusyState();
}

function buildCardInputs() {
  els.cardsContainer.innerHTML = "";
  for (let i = 0; i < CARD_COUNT; i++) {
    const row = document.createElement("div");
    row.className = "card-row";
    row.dataset.skill = "none";
    row.innerHTML = `
      <div class="card-head">
        <span class="card-title">カード ${i + 1}</span>
        <span class="skill-badge none" data-badge="${i}">なし</span>
      </div>
      <div class="card-master-pick">
        <label>
          登録カードから選択
          <select data-idx="${i}" data-field="cardId">
            <option value="">手入力 / 未選択</option>
          </select>
        </label>
      </div>
      <div class="card-fields">
        <label>
          属性
          <select data-idx="${i}" data-field="attribute">
            <option value="">未選択</option>
            <option value="sun">太陽</option>
            <option value="star">星</option>
            <option value="moon">月</option>
          </select>
        </label>
        <label>
          タイプ
          <select data-idx="${i}" data-field="type">
            <option value="">未選択</option>
            <option value="rhythm">リズム</option>
            <option value="melody">メロディ</option>
            <option value="harmony">ハーモニー</option>
            <option value="groove">グルーヴ</option>
            <option value="beat">ビート</option>
          </select>
        </label>
        <label>GP<input type="number" data-idx="${i}" data-field="gp" min="0" step="any" placeholder="例: 18000" /></label>
        <label>
          紐づけスキル
          <select data-idx="${i}" data-field="skillId">
            <option value="">スキルなし</option>
          </select>
        </label>
      </div>
    `;
    els.cardsContainer.appendChild(row);
  }
}

function renderMasterSelects() {
  const sortedCards = getSortedCardMaster();
  const selects = els.cardsContainer.querySelectorAll('select[data-field="cardId"]');
  selects.forEach((select) => {
    const currentVal = select.value;
    select.innerHTML = '<option value="">手入力 / 未選択</option>';
    sortedCards.forEach((card) => {
      const opt = document.createElement("option");
      opt.value = card.id;
      const skill = findSkillById(card.skillId);
      opt.textContent = `${card.name}（${attributeLabel(card.attribute)}/${typeLabel(card.type)}・GP ${Number(card.gp || 0).toLocaleString("ja-JP")}・${skill.name}）`;
      select.appendChild(opt);
    });
    select.value = currentVal && cardMaster.some((c) => c.id === currentVal) ? currentVal : "";
  });
}

function applyMasterCardToSlot(slotIndex, cardId) {
  const found = cardMaster.find((c) => c.id === cardId);
  if (!found) return;

  const setVal = (field, val) => {
    const el = els.cardsContainer.querySelector(`[data-idx="${slotIndex}"][data-field="${field}"]`);
    if (el) el.value = val;
  };

  setVal("attribute", found.attribute || "");
  setVal("type", found.type || "");
  setVal("gp", found.gp === 0 || found.gp == null ? "" : found.gp);
  setVal("skillId", found.skillId || "");
  render();
}

function createMasterCardItem(card) {
  const skill = findSkillById(card.skillId);
  const attr = String(card?.attribute || "").trim();
  const li = document.createElement("li");
  li.className = "master-item";
  li.dataset.attr = attr === "sun" || attr === "star" || attr === "moon" ? attr : "";

  const main = document.createElement("div");
  main.className = "master-item-main";

  const head = document.createElement("div");
  head.className = "master-item-head";

  const title = document.createElement("span");
  title.className = "master-item-title";
  title.textContent = card.name;

  const gpTag = document.createElement("span");
  gpTag.className = "master-item-tag none";
  gpTag.textContent = `GP ${Number(card.gp || 0).toLocaleString("ja-JP")}`;

  head.append(title, gpTag);

  const sub = document.createElement("div");
  sub.className = "master-item-meta";
  sub.textContent = `${attributeLabel(card.attribute)} / ${typeLabel(card.type)}・スキル: ${skill.name}`;

  main.append(head, sub);

  const actions = document.createElement("div");
  actions.className = "preset-actions";

  const editBtn = document.createElement("button");
  editBtn.type = "button";
  editBtn.className = "secondary";
  editBtn.dataset.action = "edit";
  editBtn.dataset.cardId = card.id;
  editBtn.textContent = "編集";
  editBtn.addEventListener("click", () => {
    if (syncingAction || !els.masterForm) return;
    setFormCollapsed("master", false);
    if (els.masterId) els.masterId.value = card.id;
    if (els.masterName) els.masterName.value = card.name;
    if (els.masterAttribute) els.masterAttribute.value = card.attribute || "";
    if (els.masterType) els.masterType.value = card.type || "";
    if (els.masterGp) els.masterGp.value = card.gp ?? "";
    if (els.masterSkillId) els.masterSkillId.value = card.skillId || "";
    els.masterName?.focus();
    setMasterStatus(`「${card.name}」を編集中`, "info");
  });

  const delBtn = document.createElement("button");
  delBtn.type = "button";
  delBtn.className = "danger";
  delBtn.dataset.action = "delete";
  delBtn.dataset.cardId = card.id;
  delBtn.textContent = "削除";
  delBtn.addEventListener("click", async () => {
    if (syncingAction) return;
    if (!window.confirm(`「${card.name}」をスプレッドシートから削除しますか？`)) return;
    try {
      await runSyncTask("delete", {
        targetId: card.id,
        statusTarget: "card",
        statusText: `「${card.name}」をスプレッドシートから削除中...`,
        fn: async () => {
          await deleteCardMasterRequest(card.id);
          await fetchAllMastersInternal();
          syncMeta.cards = { ...syncMeta.cards, count: cardMaster.length, lastSyncedAt: formatTimeNow() };
          setMasterStatus(`「${card.name}」を削除しました。`, "info");
        },
      });
    } catch (err) {
      setMasterStatus(`削除に失敗しました: ${err.message}`, "error");
    }
  });

  actions.append(editBtn, delBtn);
  li.append(main, actions);
  return li;
}

function renderMasterList() {
  if (!els.masterList) return;
  els.masterList.innerHTML = "";
  if (cardMaster.length === 0) {
    els.masterList.innerHTML = '<div class="contrib-meta">登録されたカードはありません。</div>';
    return;
  }

  const sortedCards = getSortedCardMaster();
  const buckets = { sun: [], star: [], moon: [], "": [] };
  sortedCards.forEach((card) => {
    const attr = String(card?.attribute || "").trim();
    if (attr === "sun" || attr === "star" || attr === "moon") buckets[attr].push(card);
    else buckets[""].push(card);
  });

  CARD_ATTRIBUTE_GROUPS.forEach((group) => {
    const items = buckets[group.key];
    if (!items || items.length === 0) return;

    els.masterList.appendChild(
      createCollapsibleGroup({
        scope: "cards",
        key: group.key || "none",
        title: group.label,
        count: items.length,
        attr: group.key,
        items,
        buildItem: createMasterCardItem,
      })
    );
  });

  applyBusyState();
}

function loadCachedCardMaster() {
  try {
    const cached = JSON.parse(localStorage.getItem(STORAGE_KEY_CARD_MASTER) || "[]");
    cardMaster = Array.isArray(cached) ? cached : [];
  } catch {
    cardMaster = [];
  }
  return cardMaster;
}

async function fetchAllMastersInternal() {
  try {
    const res = await fetch(GAS_WEB_APP_URL, { method: "GET", cache: "no-store" });
    const data = await res.json();

    if (!data || !data.ok || !Array.isArray(data.cards)) {
      throw new Error(data?.error || "カード一覧の取得に失敗しました");
    }
    cardMaster = data.cards;
    localStorage.setItem(STORAGE_KEY_CARD_MASTER, JSON.stringify(cardMaster));

    let skillsWarning = "";
    const rawSkills = data?.skills ?? data?.data?.skills;
    if (Array.isArray(rawSkills)) {
      skillMaster = rawSkills.map(normalizeSkillRecord).filter((s) => s.id && s.name);
      saveSkillMaster();
    } else {
      loadCachedSkillMaster();
      skillsWarning = "GAS 応答に skills 配列が含まれません";
    }

    renderSkillSelects();
    renderSkillList();
    renderMasterSelects();
    renderMasterList();
    return {
      ok: true,
      error: "",
      skillsWarning,
      skillsCount: skillMaster.length,
      cardsCount: cardMaster.length,
    };
  } catch (err) {
    loadCachedCardMaster();
    loadCachedSkillMaster();
    renderSkillSelects();
    renderSkillList();
    renderMasterSelects();
    renderMasterList();
    return { ok: false, error: err.message, skillsWarning: "" };
  }
}

async function fetchAllMasters() {
  const result = await runSyncTask("sync", {
    statusTarget: "card",
    statusText: "スプレッドシートと同期中...",
    fn: async () => {
      setSkillStatus("スプレッドシートと同期中...", "busy", { includeMeta: false });
      return fetchAllMastersInternal();
    },
  });
  if (!result) return;

  if (result.ok) {
    const syncedAt = formatTimeNow();
    syncMeta.cards = { state: "info", count: result.cardsCount, lastSyncedAt: syncedAt };
    setMasterStatus(`同期完了（${result.cardsCount}件）`, "info");

    if (result.skillsWarning) {
      syncMeta.skills = { ...syncMeta.skills, state: "error", count: result.skillsCount };
      setSkillStatus(`${result.skillsWarning}・キャッシュ ${result.skillsCount}件`, "error");
    } else {
      syncMeta.skills = { state: "info", count: result.skillsCount, lastSyncedAt: syncedAt };
      setSkillStatus(`同期完了（${result.skillsCount}件）`, "info");
    }
    render();
  } else {
    syncMeta.cards = { ...syncMeta.cards, state: "error" };
    syncMeta.skills = { ...syncMeta.skills, state: "error" };
    setMasterStatus(`取得失敗（キャッシュ表示中）: ${result.error}`, "error");
    setSkillStatus(`取得失敗（キャッシュ表示中）: ${result.error}`, "error");
  }
}

async function upsertCardMasterRequest(card) {
  const res = await fetch(GAS_WEB_APP_URL, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ action: "upsert", card }),
  });
  const data = await res.json();
  if (!data.ok) throw new Error(data.error || "登録に失敗しました");
  return data.card;
}

async function deleteCardMasterRequest(id) {
  const res = await fetch(GAS_WEB_APP_URL, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ action: "delete", id }),
  });
  const data = await res.json();
  if (!data.ok) throw new Error(data.error || "削除に失敗しました");
}

async function upsertSkillMasterRequest(skill) {
  const res = await fetch(GAS_WEB_APP_URL, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ action: "upsertSkill", skill }),
  });
  const data = await res.json();
  if (!data.ok) throw new Error(data.error || "スキル登録に失敗しました");
  return data.skill;
}

async function deleteSkillMasterRequest(id) {
  const res = await fetch(GAS_WEB_APP_URL, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ action: "deleteSkill", id }),
  });
  const data = await res.json();
  if (!data.ok) throw new Error(data.error || "スキル削除に失敗しました");
}

function syncCardStyles(state) {
  state.cards.forEach((c, i) => {
    const skill = findSkillById(c.skillId);
    const meta = skillSummaryMeta(skill);
    const row = els.cardsContainer.children[i];
    const badge = row?.querySelector(`[data-badge="${i}"]`);
    if (row) row.dataset.skill = meta.badgeClass;
    if (badge) {
      badge.textContent = skill.id ? `${skill.name}（${meta.short}）` : "なし";
      badge.className = `skill-badge ${meta.badgeClass}`;
    }
  });
}

function readState() {
  const cards = [];
  for (let i = 0; i < CARD_COUNT; i++) {
    const gpRaw = els.cardsContainer.querySelector(`[data-idx="${i}"][data-field="gp"]`).value;
    cards.push({
      cardId: els.cardsContainer.querySelector(`[data-idx="${i}"][data-field="cardId"]`)?.value || "",
      attribute: els.cardsContainer.querySelector(`[data-idx="${i}"][data-field="attribute"]`)?.value || "",
      type: els.cardsContainer.querySelector(`[data-idx="${i}"][data-field="type"]`)?.value || "",
      gp: gpRaw === "" ? "" : Math.max(0, Number(gpRaw) || 0),
      skillId: els.cardsContainer.querySelector(`[data-idx="${i}"][data-field="skillId"]`)?.value || "",
    });
  }
  const boostRaw = els.leaderGpBoost.value;
  return {
    notes: Math.max(1, Math.min(10000, Number(els.notes.value) || 1)),
    leaderGpBoost: boostRaw === "" ? "" : Math.max(0, Number(boostRaw) || 0),
    cards,
  };
}

function writeState(state) {
  els.notes.value = state.notes ?? 750;
  els.leaderGpBoost.value = state.leaderGpBoost === 0 || state.leaderGpBoost === "" ? "" : state.leaderGpBoost;

  for (let i = 0; i < CARD_COUNT; i++) {
    const c = state.cards[i] || EMPTY_CARD;
    const cardIdSelect = els.cardsContainer.querySelector(`[data-idx="${i}"][data-field="cardId"]`);
    if (cardIdSelect) {
      cardIdSelect.value = cardMaster.some((m) => m.id === (c.cardId || "")) ? c.cardId : "";
    }
    const attrSelect = els.cardsContainer.querySelector(`[data-idx="${i}"][data-field="attribute"]`);
    if (attrSelect) attrSelect.value = c.attribute ?? "";
    const typeSelect = els.cardsContainer.querySelector(`[data-idx="${i}"][data-field="type"]`);
    if (typeSelect) typeSelect.value = c.type ?? "";
    els.cardsContainer.querySelector(`[data-idx="${i}"][data-field="gp"]`).value =
      c.gp === 0 || c.gp === "" || c.gp == null ? "" : c.gp;
    const skillSelect = els.cardsContainer.querySelector(`[data-idx="${i}"][data-field="skillId"]`);
    if (skillSelect) {
      skillSelect.value = skillMaster.some((s) => s.id === (c.skillId || "")) ? c.skillId : "";
    }
  }
}

function getActiveNoteFlags(notes, requiredNotes, activeNotes) {
  const flags = new Uint8Array(notes);
  if (requiredNotes <= 0 || activeNotes <= 0) return flags;
  for (let trigger = requiredNotes; trigger < notes; trigger += requiredNotes) {
    const end = Math.min(notes, trigger + activeNotes);
    for (let i = trigger; i < end; i++) flags[i] = 1;
  }
  return flags;
}

function countTriggers(notes, requiredNotes, activeNotes) {
  if (requiredNotes <= 0 || activeNotes <= 0) return 0;
  let count = 0;
  for (let trigger = requiredNotes; trigger < notes; trigger += requiredNotes) count++;
  return count;
}

function computeTotalGp(state) {
  const boost = Math.max(0, Number(state.leaderGpBoost) || 0);
  return (state.cards || []).reduce((sum, c) => {
    const baseGp = Math.max(0, Number(c.gp) || 0);
    return sum + Math.ceil((baseGp * (100 + boost)) / 100);
  }, 0);
}

function calculateScore(state) {
  const n = Math.max(1, Number(state.notes) || 1);
  const totalGp = computeTotalGp(state);
  const baseTotalRaw = totalGp * n * 0.015;
  const basePerNote = baseTotalRaw / n;

  const comboPerNote = new Float64Array(n);
  const rateSumPerNote = new Float64Array(n);
  const slotSkills = state.cards.map((c) => findSkillById(c.skillId));

  const cardFlags = slotSkills.map((s) =>
    getActiveNoteFlags(n, Math.max(0, Number(s.requiredNotes) || 0), Math.max(0, Number(s.activeNotes) || 0))
  );

  const cardRatePerNote = state.cards.map(() => new Float64Array(n));
  const cardComboPerNote = state.cards.map(() => new Float64Array(n));

  const cardStats = state.cards.map((c, idx) => {
    const s = slotSkills[idx];
    const flags = cardFlags[idx];
    const req = Math.max(0, Number(s.requiredNotes) || 0);
    const act = Math.max(0, Number(s.activeNotes) || 0);
    const rate = Math.max(0, Number(s.scoreRate) || 0);
    const combo = Math.max(0, Number(s.comboBonus) || 0);
    const threshold = Math.max(0, Number(s.comboThreshold) || 0);
    const dir = Number(s.splitDirection) || 0;

    let activeCount = 0;
    const triggers = countTriggers(n, req, act);

    if (req > 0 && act > 0) {
      for (let i = 0; i < n; i++) {
        if (!flags[i]) continue;
        activeCount++;
        const currentCombo = i + 1;

        let applyRate = rate;
        let applyCombo = combo;
        if (threshold > 0 && (dir === 1 || dir === 2)) {
          const isBefore = currentCombo < threshold;
          if (dir === 1) {
            applyRate = isBefore ? rate : 0;
            applyCombo = isBefore ? 0 : combo;
          } else {
            applyRate = isBefore ? 0 : rate;
            applyCombo = isBefore ? combo : 0;
          }
        }

        if (applyRate > 0) {
          rateSumPerNote[i] += applyRate;
          cardRatePerNote[idx][i] = applyRate;
        }
        if (applyCombo > 0) {
          comboPerNote[i] += applyCombo;
          cardComboPerNote[idx][i] = applyCombo;
        }
      }
    }
    return { index: idx + 1, skill: s, triggers, activeCount, add: 0 };
  });

  let comboScoreRaw = 0;
  let skillScoreRaw = 0;
  let unionActiveNotes = 0;
  const noteSkillGain = new Float64Array(n);

  for (let i = 0; i < n; i++) {
    const comboGain = comboPerNote[i];
    const skillGain = (basePerNote + comboGain) * (rateSumPerNote[i] / 100);
    comboScoreRaw += comboGain;
    skillScoreRaw += skillGain;
    noteSkillGain[i] = skillGain;
    if (comboGain > 0 || rateSumPerNote[i] > 0) unionActiveNotes++;
  }

  for (let i = 0; i < n; i++) {
    const totalRate = rateSumPerNote[i];
    for (let idx = 0; idx < CARD_COUNT; idx++) {
      cardStats[idx].add += cardComboPerNote[idx][i];
      if (totalRate > 0 && cardRatePerNote[idx][i] > 0) {
        cardStats[idx].add += noteSkillGain[i] * (cardRatePerNote[idx][i] / totalRate);
      }
    }
  }

  const baseScore = Math.round(baseTotalRaw);
  const comboScore = Math.round(comboScoreRaw);
  const skillScore = Math.round(skillScoreRaw);

  return {
    totalGp,
    totalActiveNotes: unionActiveNotes,
    baseScore,
    comboScore,
    skillScore,
    totalScore: baseScore + comboScore + skillScore,
    contributions: cardStats,
  };
}

function render() {
  const state = readState();
  syncCardStyles(state);
  const res = calculateScore(state);

  els.totalGp.textContent = res.totalGp.toLocaleString("ja-JP");
  els.totalActiveNotes.textContent = res.totalActiveNotes.toLocaleString("ja-JP");
  els.baseScore.textContent = res.baseScore.toLocaleString("ja-JP");
  els.comboScore.textContent = res.comboScore.toLocaleString("ja-JP");
  els.skillScore.textContent = res.skillScore.toLocaleString("ja-JP");
  els.totalScore.textContent = res.totalScore.toLocaleString("ja-JP");

  const sum = Math.max(1, res.totalScore);
  els.barBase.style.width = `${(res.baseScore / sum) * 100}%`;
  els.barCombo.style.width = `${(res.comboScore / sum) * 100}%`;
  els.barSkill.style.width = `${(res.skillScore / sum) * 100}%`;

  els.cardContributions.innerHTML = "";
  res.contributions.forEach((item) => {
    const meta = skillSummaryMeta(item.skill);
    const li = document.createElement("li");
    li.className = "contrib-item";
    li.innerHTML = `
      <span><strong>カード${item.index}</strong> <span class="contrib-meta">(${item.skill.name} / ${meta.short} / ${item.triggers}回・${item.activeCount}ノーツ)</span></span>
      <span class="contrib-gain">+${Math.round(item.add).toLocaleString("ja-JP")}</span>
    `;
    els.cardContributions.appendChild(li);
  });

  localStorage.setItem(STORAGE_KEY_STATE, JSON.stringify(state));
}

function loadPresets() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY_PRESETS) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function savePresets(presets) {
  localStorage.setItem(STORAGE_KEY_PRESETS, JSON.stringify(presets.slice(0, 15)));
}

function renderPresets() {
  const presets = loadPresets();
  els.presetList.innerHTML = "";
  if (presets.length === 0) {
    els.presetList.innerHTML = '<li class="contrib-meta">保存された編成はありません。</li>';
    return;
  }
  presets.forEach((preset, idx) => {
    const totalGp = computeTotalGp(preset.state);
    const li = document.createElement("li");
    li.className = "preset-item";

    const span = document.createElement("span");
    span.textContent = `${preset.name}（総GP ${totalGp.toLocaleString("ja-JP")}）`;

    const actions = document.createElement("div");
    actions.className = "preset-actions";

    const loadBtn = document.createElement("button");
    loadBtn.type = "button";
    loadBtn.className = "secondary";
    loadBtn.textContent = "読込";
    loadBtn.addEventListener("click", () => {
      writeState(preset.state);
      render();
    });

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "danger";
    delBtn.textContent = "削除";
    delBtn.addEventListener("click", () => {
      const next = loadPresets().filter((_, i) => i !== idx);
      savePresets(next);
      renderPresets();
    });

    actions.append(loadBtn, delBtn);
    li.append(span, actions);
    els.presetList.appendChild(li);
  });
}

function bindCollapseControls() {
  applyFormCollapseState("skill");
  applyFormCollapseState("master");

  els.skillFormToggle?.addEventListener("click", () => {
    setFormCollapsed("skill", !collapseState.skillFormCollapsed);
  });
  els.masterFormToggle?.addEventListener("click", () => {
    setFormCollapsed("master", !collapseState.masterFormCollapsed);
  });
}

function bindSkillEvents() {
  if (els.skillForm) {
    els.skillForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (syncingAction) return;

      const name = String(els.skillName?.value || "").trim();
      if (!name) {
        setSkillStatus("スキル名を入力してください。", "error");
        return;
      }

      const num = (el) => Math.max(0, Number(el?.value) || 0);
      const dirRaw = Number(els.skillSplitDirection?.value || 0);
      const skill = normalizeSkillRecord({
        id: String(els.skillId?.value || "").trim(),
        name,
        requiredNotes: num(els.skillRequiredNotes),
        activeNotes: num(els.skillActiveNotes),
        scoreRate: num(els.skillScoreRate),
        comboBonus: num(els.skillComboBonus),
        comboThreshold: num(els.skillComboThreshold),
        splitDirection: dirRaw === 1 || dirRaw === 2 ? dirRaw : 0,
      });

      try {
        await runSyncTask("skill-save", {
          statusTarget: "skill",
          statusText: "スプレッドシート（skills）へ保存中...",
          fn: async () => {
            await upsertSkillMasterRequest(skill);
            await fetchAllMastersInternal();
            if (els.skillId) els.skillId.value = "";
            els.skillForm.reset();
            render();
            syncMeta.skills = { ...syncMeta.skills, count: skillMaster.length, lastSyncedAt: formatTimeNow() };
            setSkillStatus(`スキル「${name}」を保存しました。`, "info");
          },
        });
      } catch (err) {
        setSkillStatus(`スキル保存に失敗しました: ${err.message}`, "error");
      }
    });
  }

  if (els.skillReset) {
    els.skillReset.addEventListener("click", () => {
      if (syncingAction) return;
      if (els.skillId) els.skillId.value = "";
      els.skillForm?.reset();
      setSkillStatus("入力をクリアしました。", "info");
    });
  }

  if (els.skillSync) {
    els.skillSync.addEventListener("click", async () => {
      await fetchAllMasters();
    });
  }
}

function bindMasterEvents() {
  if (els.masterForm) {
    els.masterForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (syncingAction) return;

      const name = String(els.masterName?.value || "").trim();
      if (!name) {
        setMasterStatus("カード名を入力してください。", "error");
        return;
      }

      const card = {
        id: String(els.masterId?.value || "").trim(),
        name,
        attribute: els.masterAttribute?.value || "",
        type: els.masterType?.value || "",
        gp: Math.max(0, Number(els.masterGp?.value) || 0),
        skillId: els.masterSkillId?.value || "",
      };

      try {
        await runSyncTask("save", {
          statusTarget: "card",
          statusText: "スプレッドシート（cards）へ保存中...",
          fn: async () => {
            await upsertCardMasterRequest(card);
            await fetchAllMastersInternal();
            if (els.masterId) els.masterId.value = "";
            els.masterForm.reset();
            syncMeta.cards = { ...syncMeta.cards, count: cardMaster.length, lastSyncedAt: formatTimeNow() };
            setMasterStatus(`「${name}」を登録しました。`, "info");
          },
        });
      } catch (err) {
        setMasterStatus(`登録に失敗しました: ${err.message}`, "error");
      }
    });
  }

  if (els.masterReset) {
    els.masterReset.addEventListener("click", () => {
      if (syncingAction) return;
      if (els.masterId) els.masterId.value = "";
      els.masterForm?.reset();
      setMasterStatus("入力をクリアしました。", "info");
    });
  }

  if (els.masterSync) {
    els.masterSync.addEventListener("click", async () => {
      await fetchAllMasters();
    });
  }
}

loadCachedSkillMaster();
buildCardInputs();
renderSkillSelects();
renderSkillList();
bindCollapseControls();
bindSkillEvents();
bindMasterEvents();

els.cardsContainer.addEventListener("change", (e) => {
  const target = e.target;
  if (!(target instanceof HTMLSelectElement)) return;
  if (target.dataset.field === "cardId") {
    const slotIndex = Number(target.dataset.idx);
    if (target.value) applyMasterCardToSlot(slotIndex, target.value);
  } else if (target.dataset.field === "skillId") {
    render();
  }
});

els.form.addEventListener("input", render);
els.form.addEventListener("change", render);

els.savePreset.addEventListener("click", () => {
  const name = window.prompt("編成名を入力してください", "5枚編成A");
  if (!name || !name.trim()) return;
  const presets = loadPresets();
  presets.unshift({ name: name.trim(), state: readState() });
  savePresets(presets);
  renderPresets();
});

els.resetBtn.addEventListener("click", () => {
  writeState(DEFAULTS);
  render();
});

loadCachedCardMaster();
renderMasterSelects();
renderMasterList();

try {
  const saved = JSON.parse(localStorage.getItem(STORAGE_KEY_STATE) || "null");
  writeState({
    ...DEFAULTS,
    ...(saved && typeof saved === "object" ? saved : {}),
    cards: Array.isArray(saved?.cards) && saved.cards.length === CARD_COUNT ? saved.cards : DEFAULTS.cards,
  });
} catch {
  writeState(DEFAULTS);
}

render();
renderPresets();
fetchAllMasters();