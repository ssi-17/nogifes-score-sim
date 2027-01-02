const STORAGE_KEY_STATE = "nogifes_sim_state_v5";
const STORAGE_KEY_PRESETS = "nogifes_sim_presets_v5";
const STORAGE_KEY_CARD_MASTER = "nogifes_card_master_v5";
const GAS_WEB_APP_URL = "https://script.google.com/macros/s/AKfycbz0YP_8lUW7qNRzp_3tM-QGl4kl5qC5etK4wK5dX9IrrZAvc2jBkzLIyDldKQNwIZpmGw/exec";
const CARD_COUNT = 5;

const EMPTY_CARD = {
  cardId: "",
  attribute: "",
  type: "",
  gp: "",
  skillType: "none",
  requiredNotes: "",
  activeNotes: "",
  effect: "",
};

const DEFAULTS = {
  notes: 750,
  leaderGpBoost: "",
  cards: Array.from({ length: CARD_COUNT }, () => ({ ...EMPTY_CARD })),
};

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
  // カードマスター登録・管理用（HTML側に存在する場合のみバインド）
  masterForm: document.getElementById("master-card-form"),
  masterId: document.getElementById("master-card-id"),
  masterName: document.getElementById("master-card-name"),
  masterAttribute: document.getElementById("master-card-attribute"),
  masterType: document.getElementById("master-card-type"),
  masterGp: document.getElementById("master-card-gp"),
  masterSkillType: document.getElementById("master-card-skill-type"),
  masterRequiredNotes: document.getElementById("master-card-required-notes"),
  masterActiveNotes: document.getElementById("master-card-active-notes"),
  masterEffect: document.getElementById("master-card-effect"),
  masterReset: document.getElementById("master-card-reset"),
  masterSync: document.getElementById("master-card-sync"),
  masterStatus: document.getElementById("master-card-status"),
  masterList: document.getElementById("master-card-list"),
};

let cardMaster = [];
let syncingAction = null; // "sync" | "save" | "delete" | null
let busyCardId = "";

function getMasterSubmitButton() {
  return els.masterForm?.querySelector('button[type="submit"]') || null;
}

function setMasterStatus(message, state = "info") {
  if (!els.masterStatus) return;
  els.masterStatus.textContent = message;
  els.masterStatus.dataset.state = state; // "info" | "busy" | "error"
}

function applyMasterBusyState() {
  const isBusy = syncingAction !== null;
  const submitBtn = getMasterSubmitButton();

  if (els.masterForm) {
    els.masterForm.setAttribute("aria-busy", String(isBusy));
  }

  if (els.masterSync) {
    els.masterSync.disabled = isBusy;
    els.masterSync.dataset.busy = String(syncingAction === "sync");
    els.masterSync.textContent = syncingAction === "sync" ? "再同期中..." : "シート再同期";
  }

  if (submitBtn) {
    submitBtn.disabled = isBusy;
    submitBtn.dataset.busy = String(syncingAction === "save");
    submitBtn.textContent = syncingAction === "save" ? "保存中..." : "シートに保存";
  }

  if (els.masterReset) {
    els.masterReset.disabled = isBusy;
  }

  if (els.masterList) {
    els.masterList.querySelectorAll("button").forEach((btn) => {
      const isTargetDelete =
        syncingAction === "delete" &&
        btn.dataset.action === "delete" &&
        btn.dataset.cardId === busyCardId;
      btn.disabled = isBusy;
      btn.dataset.busy = String(isTargetDelete);
      if (btn.dataset.action === "delete") {
        btn.textContent = isTargetDelete ? "削除中..." : "削除";
      }
    });
  }
}

async function runMasterTask(action, { cardId = "", statusText, fn }) {
  if (syncingAction) return null;
  syncingAction = action;
  busyCardId = cardId;
  setMasterStatus(statusText, "busy");
  applyMasterBusyState();

  try {
    return await fn();
  } finally {
    syncingAction = null;
    busyCardId = "";
    applyMasterBusyState();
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

function skillMeta(skillType) {
  if (skillType === "score_rate") return { label: "スコアUP（%）", badgeClass: "rate", short: "割合UP" };
  if (skillType === "combo_fixed") return { label: "コンボ補正（pt）", badgeClass: "combo", short: "固定補正" };
  return { label: "なし", badgeClass: "none", short: "なし" };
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
          スキル種別
          <select data-idx="${i}" data-field="skillType">
            <option value="none">なし</option>
            <option value="score_rate">スコアUP（%）</option>
            <option value="combo_fixed">コンボ補正（pt）</option>
          </select>
        </label>
        <label>必要ノーツ数<input type="number" data-idx="${i}" data-field="requiredNotes" min="0" step="1" placeholder="例: 50" /></label>
        <label>発動ノーツ数<input type="number" data-idx="${i}" data-field="activeNotes" min="0" step="1" placeholder="例: 25" /></label>
        <label>効果（% / pt）<input type="number" data-idx="${i}" data-field="effect" min="0" step="any" placeholder="例: 30 / 300" /></label>
      </div>
    `;
    els.cardsContainer.appendChild(row);
  }
}

function renderMasterSelects() {
  const selects = els.cardsContainer.querySelectorAll('select[data-field="cardId"]');
  selects.forEach((select) => {
    const currentVal = select.value;
    select.innerHTML = '<option value="">手入力 / 未選択</option>';
    cardMaster.forEach((card) => {
      const opt = document.createElement("option");
      opt.value = card.id;
      const attrText = attributeLabel(card.attribute);
      const typeText = typeLabel(card.type);
      opt.textContent = `${card.name}（${attrText}/${typeText}・GP ${Number(card.gp || 0).toLocaleString("ja-JP")}）`;
      select.appendChild(opt);
    });
    if (currentVal && cardMaster.some((c) => c.id === currentVal)) {
      select.value = currentVal;
    } else {
      select.value = "";
    }
  });
}

function applyMasterCardToSlot(slotIndex, cardId) {
  const found = cardMaster.find((c) => c.id === cardId);
  if (!found) return;

  const normalizeField = (val) => (val === 0 || val === "" || val == null ? "" : val);
  const setVal = (field, val) => {
    const el = els.cardsContainer.querySelector(`[data-idx="${slotIndex}"][data-field="${field}"]`);
    if (el) el.value = val;
  };

  setVal("attribute", found.attribute || "");
  setVal("type", found.type || "");
  setVal("gp", normalizeField(found.gp));
  setVal("skillType", found.skillType || "none");
  setVal("requiredNotes", normalizeField(found.requiredNotes));
  setVal("activeNotes", normalizeField(found.activeNotes));
  setVal("effect", normalizeField(found.effect));
  render();
}

function renderMasterList() {
  if (!els.masterList) return;
  els.masterList.innerHTML = "";
  if (cardMaster.length === 0) {
    els.masterList.innerHTML = '<li class="contrib-meta">登録されたカードはありません。</li>';
    return;
  }

  cardMaster.forEach((card) => {
    const meta = skillMeta(card.skillType);
    const li = document.createElement("li");
    li.className = "preset-item";

    const info = document.createElement("span");
    info.textContent = `${card.name}（${attributeLabel(card.attribute)} / ${typeLabel(card.type)} / GP ${Number(card.gp || 0).toLocaleString("ja-JP")} / ${meta.short}）`;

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
      if (els.masterId) els.masterId.value = card.id;
      if (els.masterName) els.masterName.value = card.name;
      if (els.masterAttribute) els.masterAttribute.value = card.attribute || "";
      if (els.masterType) els.masterType.value = card.type || "";
      if (els.masterGp) els.masterGp.value = card.gp ?? "";
      if (els.masterSkillType) els.masterSkillType.value = card.skillType || "none";
      if (els.masterRequiredNotes) els.masterRequiredNotes.value = card.requiredNotes ?? "";
      if (els.masterActiveNotes) els.masterActiveNotes.value = card.activeNotes ?? "";
      if (els.masterEffect) els.masterEffect.value = card.effect ?? "";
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
      const ok = window.confirm(`「${card.name}」をスプレッドシートから削除しますか？`);
      if (!ok) return;

      try {
        await runMasterTask("delete", {
          cardId: card.id,
          statusText: `「${card.name}」をスプレッドシートから削除中...`,
          fn: async () => {
            await deleteCardMasterRequest(card.id);
            await fetchCardMasterInternal();
            setMasterStatus(`「${card.name}」を削除しました。`, "info");
          },
        });
      } catch (err) {
        setMasterStatus(`削除に失敗しました: ${err.message}`, "error");
      }
    });

    actions.append(editBtn, delBtn);
    li.append(info, actions);
    els.masterList.appendChild(li);
  });

  applyMasterBusyState();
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

async function fetchCardMasterInternal() {
  try {
    const res = await fetch(GAS_WEB_APP_URL, { method: "GET", cache: "no-store" });
    const data = await res.json();
    if (!data.ok || !Array.isArray(data.cards)) {
      throw new Error(data.error || "カード一覧の取得に失敗しました");
    }
    cardMaster = data.cards;
    localStorage.setItem(STORAGE_KEY_CARD_MASTER, JSON.stringify(cardMaster));
    renderMasterSelects();
    renderMasterList();
    return { ok: true, error: "" };
  } catch (err) {
    loadCachedCardMaster();
    renderMasterSelects();
    renderMasterList();
    return { ok: false, error: err.message };
  }
}

async function fetchCardMaster() {
  const result = await runMasterTask("sync", {
    statusText: "スプレッドシートと同期中...",
    fn: fetchCardMasterInternal,
  });
  if (!result) return cardMaster;
  if (result.ok) {
    setMasterStatus(`スプレッドシート同期完了（${cardMaster.length}件）`, "info");
  } else {
    setMasterStatus(`オフライン/キャッシュ表示中: ${result.error}`, "error");
  }
  return cardMaster;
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

function syncCardStyles(state) {
  state.cards.forEach((c, i) => {
    const row = els.cardsContainer.children[i];
    const badge = row?.querySelector(`[data-badge="${i}"]`);
    const meta = skillMeta(c.skillType);
    if (row) row.dataset.skill = c.skillType;
    if (badge) {
      badge.textContent = meta.label;
      badge.className = `skill-badge ${meta.badgeClass}`;
    }
  });
}

function readState() {
  const cards = [];
  for (let i = 0; i < CARD_COUNT; i++) {
    const cardId = els.cardsContainer.querySelector(`[data-idx="${i}"][data-field="cardId"]`)?.value || "";
    const attribute = els.cardsContainer.querySelector(`[data-idx="${i}"][data-field="attribute"]`)?.value || "";
    const type = els.cardsContainer.querySelector(`[data-idx="${i}"][data-field="type"]`)?.value || "";
    const gpRaw = els.cardsContainer.querySelector(`[data-idx="${i}"][data-field="gp"]`).value;
    const skillType = els.cardsContainer.querySelector(`[data-idx="${i}"][data-field="skillType"]`).value;
    const reqRaw = els.cardsContainer.querySelector(`[data-idx="${i}"][data-field="requiredNotes"]`).value;
    const actRaw = els.cardsContainer.querySelector(`[data-idx="${i}"][data-field="activeNotes"]`).value;
    const effRaw = els.cardsContainer.querySelector(`[data-idx="${i}"][data-field="effect"]`).value;
    cards.push({
      cardId,
      attribute,
      type,
      gp: gpRaw === "" ? "" : Math.max(0, Number(gpRaw) || 0),
      skillType,
      requiredNotes: reqRaw === "" ? "" : Math.max(0, Number(reqRaw) || 0),
      activeNotes: actRaw === "" ? "" : Math.max(0, Number(actRaw) || 0),
      effect: effRaw === "" ? "" : Math.max(0, Number(effRaw) || 0),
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
    const normalizeField = (val) => (val === 0 || val === "" || val == null ? "" : val);
    const cardIdSelect = els.cardsContainer.querySelector(`[data-idx="${i}"][data-field="cardId"]`);
    if (cardIdSelect) {
      const nextId = c.cardId || "";
      cardIdSelect.value = cardMaster.some((m) => m.id === nextId) ? nextId : "";
    }
    const attrSelect = els.cardsContainer.querySelector(`[data-idx="${i}"][data-field="attribute"]`);
    if (attrSelect) attrSelect.value = c.attribute ?? "";
    const typeSelect = els.cardsContainer.querySelector(`[data-idx="${i}"][data-field="type"]`);
    if (typeSelect) typeSelect.value = c.type ?? "";
    els.cardsContainer.querySelector(`[data-idx="${i}"][data-field="gp"]`).value = normalizeField(c.gp);
    els.cardsContainer.querySelector(`[data-idx="${i}"][data-field="skillType"]`).value = c.skillType ?? "none";
    els.cardsContainer.querySelector(`[data-idx="${i}"][data-field="requiredNotes"]`).value = normalizeField(c.requiredNotes);
    els.cardsContainer.querySelector(`[data-idx="${i}"][data-field="activeNotes"]`).value = normalizeField(c.activeNotes);
    els.cardsContainer.querySelector(`[data-idx="${i}"][data-field="effect"]`).value = normalizeField(c.effect);
  }
}

function getActiveNoteFlags(notes, requiredNotes, activeNotes) {
  const flags = new Uint8Array(notes);
  if (requiredNotes <= 0 || activeNotes <= 0) return flags;

  for (let trigger = requiredNotes; trigger < notes; trigger += requiredNotes) {
    const start = trigger;
    const end = Math.min(notes, start + activeNotes);
    for (let i = start; i < end; i++) {
      flags[i] = 1;
    }
  }
  return flags;
}

function countTriggers(notes, requiredNotes, activeNotes) {
  if (requiredNotes <= 0 || activeNotes <= 0) return 0;
  let count = 0;
  for (let trigger = requiredNotes; trigger < notes; trigger += requiredNotes) {
    count++;
  }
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
  const cardFlags = state.cards.map((c) => {
    const req = Math.max(0, Number(c.requiredNotes) || 0);
    const act = Math.max(0, Number(c.activeNotes) || 0);
    return c.skillType === "none" ? new Uint8Array(n) : getActiveNoteFlags(n, req, act);
  });

  const cardStats = state.cards.map((c, idx) => {
    const flags = cardFlags[idx];
    const req = Math.max(0, Number(c.requiredNotes) || 0);
    const act = Math.max(0, Number(c.activeNotes) || 0);
    const eff = Math.max(0, Number(c.effect) || 0);
    let activeCount = 0;
    const triggers = c.skillType === "none" ? 0 : countTriggers(n, req, act);

    if (c.skillType !== "none" && req > 0 && act > 0) {
      for (let i = 0; i < n; i++) {
        if (!flags[i]) continue;
        activeCount++;
        if (c.skillType === "combo_fixed") comboPerNote[i] += eff;
        else if (c.skillType === "score_rate") rateSumPerNote[i] += eff;
      }
    }
    return { index: idx + 1, skillType: c.skillType, triggers, activeCount, effect: eff, add: 0 };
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
    if (totalRate <= 0) continue;
    for (let idx = 0; idx < CARD_COUNT; idx++) {
      const c = state.cards[idx];
      const eff = Math.max(0, Number(c.effect) || 0);
      if (c.skillType === "score_rate" && cardFlags[idx][i]) {
        cardStats[idx].add += noteSkillGain[i] * (eff / totalRate);
      }
    }
  }

  state.cards.forEach((c, idx) => {
    const eff = Math.max(0, Number(c.effect) || 0);
    if (c.skillType === "combo_fixed") cardStats[idx].add = cardStats[idx].activeCount * eff;
  });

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
    const meta = skillMeta(item.skillType);
    const li = document.createElement("li");
    li.className = "contrib-item";
    li.innerHTML = `
      <span><strong>カード${item.index}</strong> <span class="contrib-meta">(${meta.short} / ${item.triggers}回・${item.activeCount}ノーツ)</span></span>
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
        skillType: els.masterSkillType?.value || "none",
        requiredNotes: Math.max(0, Number(els.masterRequiredNotes?.value) || 0),
        activeNotes: Math.max(0, Number(els.masterActiveNotes?.value) || 0),
        effect: Math.max(0, Number(els.masterEffect?.value) || 0),
      };

      try {
        await runMasterTask("save", {
          statusText: "スプレッドシートへ保存中...",
          fn: async () => {
            await upsertCardMasterRequest(card);
            await fetchCardMasterInternal();
            if (els.masterId) els.masterId.value = "";
            els.masterForm.reset();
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
      await fetchCardMaster();
    });
  }
}

buildCardInputs();
bindMasterEvents();

els.cardsContainer.addEventListener("change", (e) => {
  const target = e.target;
  if (!(target instanceof HTMLSelectElement)) return;
  if (target.dataset.field === "cardId") {
    const slotIndex = Number(target.dataset.idx);
    if (target.value) {
      applyMasterCardToSlot(slotIndex, target.value);
    }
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
fetchCardMaster();