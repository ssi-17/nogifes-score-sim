const STORAGE_KEY_STATE = "nogifes_sim_state_v5";
const STORAGE_KEY_PRESETS = "nogifes_sim_presets_v5";
const CARD_COUNT = 5;

const EMPTY_CARD = {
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
};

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
      <div class="card-fields">
        <label>GP<input type="number" data-idx="${i}" data-field="gp" min="0" step="100" placeholder="例: 18000" /></label>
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
        <label>効果（% / pt）<input type="number" data-idx="${i}" data-field="effect" min="0" step="1" placeholder="例: 30 / 300" /></label>
      </div>
    `;
    els.cardsContainer.appendChild(row);
  }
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
    const gpRaw = els.cardsContainer.querySelector(`[data-idx="${i}"][data-field="gp"]`).value;
    const skillType = els.cardsContainer.querySelector(`[data-idx="${i}"][data-field="skillType"]`).value;
    const reqRaw = els.cardsContainer.querySelector(`[data-idx="${i}"][data-field="requiredNotes"]`).value;
    const actRaw = els.cardsContainer.querySelector(`[data-idx="${i}"][data-field="activeNotes"]`).value;
    const effRaw = els.cardsContainer.querySelector(`[data-idx="${i}"][data-field="effect"]`).value;
    cards.push({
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

buildCardInputs();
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