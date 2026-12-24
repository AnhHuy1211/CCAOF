const state = {
  all: [],
  filtered: [],
  index: 0,
  selected: null,
  answered: {},
  revealMode: false
};

const els = {
  setFilter: document.querySelector("#setFilter"),
  domainFilter: document.querySelector("#domainFilter"),
  shuffleButton: document.querySelector("#shuffleButton"),
  resetButton: document.querySelector("#resetButton"),
  themeButton: document.querySelector("#themeButton"),
  questionJump: document.querySelector("#questionJump"),
  questionList: document.querySelector("#questionList"),
  questionCard: document.querySelector("#questionCard"),
  loading: document.querySelector("#loading"),
  questionNumber: document.querySelector("#questionNumber"),
  questionSet: document.querySelector("#questionSet"),
  questionDomain: document.querySelector("#questionDomain"),
  caseBlock: document.querySelector("#caseBlock"),
  caseText: document.querySelector("#caseText"),
  stemText: document.querySelector("#stemText"),
  options: document.querySelector("#options"),
  feedback: document.querySelector("#feedback"),
  prevButton: document.querySelector("#prevButton"),
  revealButton: document.querySelector("#revealButton"),
  resetButtonBottom: document.querySelector("#resetButtonBottom"),
  nextButton: document.querySelector("#nextButton"),
  progressText: document.querySelector("#progressText"),
  progressBar: document.querySelector("#progressBar"),
  correctCount: document.querySelector("#correctCount"),
  wrongCount: document.querySelector("#wrongCount"),
  remainingCount: document.querySelector("#remainingCount")
};

async function loadQuestions() {
  try {
    const response = await fetch("CCAO-F-all-questions.json");
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    state.all = data.questions;
    state.filtered = [...state.all];
    restoreSession();
    setupFilters();
    renderQuestionList();
    renderQuestion();
  } catch (error) {
    els.loading.innerHTML = `
      Không thể tải CCAO-F-all-questions.json.<br>
      Hãy chạy trang bằng máy chủ local, ví dụ: <code>python -m http.server 5500</code><br>
      Hoặc mở bằng VS Code Live Server.
    `;
  }
}

function setupFilters() {
  const sets = [...new Map(state.all.map(q => [q.set, q.set])).keys()].sort();
  const domains = [...new Map(state.all.map(q => [q.domain.id, q.domain])).values()];

  sets.forEach(set => {
    const count = state.all.filter(q => q.set === set).length;
    els.setFilter.add(new Option(`${set.replace("set-", "Set ")} — ${count} câu`, set));
  });

  domains.forEach(domain => {
    els.domainFilter.add(new Option(domain.name, domain.id));
  });

  els.setFilter.addEventListener("change", applyFilters);
  els.domainFilter.addEventListener("change", applyFilters);
}

function applyFilters() {
  const set = els.setFilter.value;
  const domain = els.domainFilter.value;
  state.filtered = state.all.filter(q =>
    (set === "all" || q.set === set) &&
    (domain === "all" || q.domain.id === domain)
  );
  state.index = 0;
  state.selected = null;
  state.revealMode = false;
  renderQuestionList();
  renderQuestion();
}

function renderQuestionList() {
  els.questionList.innerHTML = "";
  state.filtered.forEach((q, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = index + 1;
    button.title = `Câu ${index + 1}: ${q.domain.name}`;
    if (index === state.index) button.classList.add("active");
    const result = state.answered[q.id]?.result;
    if (result === "correct") button.classList.add("correct");
    if (result === "wrong") button.classList.add("wrong");
    button.addEventListener("click", () => goTo(index));
    els.questionList.appendChild(button);
  });
  updateProgress();
}

function renderQuestion() {
  if (!state.filtered.length) {
    els.loading.textContent = "Không có câu hỏi phù hợp.";
    els.loading.hidden = false;
    els.questionCard.hidden = true;
    return;
  }

  els.loading.hidden = true;
  els.questionCard.hidden = false;
  const q = state.filtered[state.index];
  const saved = state.answered[q.id];
  state.selected = saved?.selected || null;
  state.revealMode = saved?.revealed || false;

  els.questionNumber.textContent = `Câu ${state.index + 1} / ${state.filtered.length}`;
  els.questionSet.textContent = q.set.replace("set-", "Set ");
  els.questionDomain.textContent = q.domain.name;

  if (q.case?.text) {
    els.caseBlock.hidden = false;
    els.caseText.textContent = q.case.text;
  } else {
    els.caseBlock.hidden = true;
  }

  els.stemText.textContent = q.stem;
  els.options.innerHTML = "";
  els.feedback.hidden = true;
  els.feedback.className = "feedback";

  q.options.forEach(option => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "option";
    button.dataset.key = option.key;
    button.innerHTML = `<span class="option-key">${option.key}</span><span>${escapeHtml(option.text)}</span>`;

    if (state.selected === option.key) button.classList.add("selected");
    if (state.revealMode || saved?.result) {
      const correctKeys = q.answer || [];
      if (correctKeys.includes(option.key)) button.classList.add("correct");
      if (state.selected === option.key && !correctKeys.includes(option.key)) button.classList.add("wrong");
      button.disabled = true;
    } else {
      button.addEventListener("click", () => selectOption(option.key));
    }
    els.options.appendChild(button);
  });

  if (state.revealMode || saved?.result) {
    showFeedback(q, saved?.result || "revealed");
  }

  els.prevButton.disabled = state.index === 0;
  els.nextButton.disabled = state.index === state.filtered.length - 1;
  els.revealButton.disabled = state.revealMode;
  renderQuestionList();
}

function selectOption(key) {
  state.selected = key;
  const q = state.filtered[state.index];
  const result = q.answer.includes(key) ? "correct" : "wrong";
  state.answered[q.id] = { selected: key, result, revealed: false };
  persistSession();
  renderQuestion();
}

function revealAnswer() {
  const q = state.filtered[state.index];
  state.revealMode = true;
  state.answered[q.id] = {
    selected: state.selected,
    result: state.answered[q.id]?.result || null,
    revealed: true
  };
  persistSession();
  renderQuestion();
}

function showFeedback(q, result) {
  const correctKeys = q.answer || [];
  const isCorrect = result === "correct";
  els.feedback.hidden = false;
  els.feedback.className = `feedback ${isCorrect ? "correct" : result === "wrong" ? "wrong" : ""}`;

  if (result === "revealed") {
    els.feedback.innerHTML = `<h3>Đáp án: ${correctKeys.join(", ")}</h3>${explanationHtml(q)}`;
  } else if (isCorrect) {
    els.feedback.innerHTML = `<h3>Chính xác</h3><p>Đáp án: ${correctKeys.join(", ")}</p>${explanationHtml(q)}`;
  } else {
    els.feedback.innerHTML = `<h3>Chưa chính xác</h3><p>Đáp án đúng: ${correctKeys.join(", ")}</p>${explanationHtml(q)}`;
  }
}

function explanationHtml(q) {
  const ex = q.explanation;
  if (!ex) return "";
  return `
    ${ex.topic ? `<p><strong>Chủ đề:</strong> ${escapeHtml(ex.topic)}</p>` : ""}
    ${ex.whyCorrect ? `<p><strong>Vì sao đúng:</strong> ${escapeHtml(ex.whyCorrect)}</p>` : ""}
    ${ex.mnemonic ? `<p><strong>Mẹo nhớ:</strong> ${escapeHtml(ex.mnemonic)}</p>` : ""}
  `;
}

function goTo(index) {
  state.index = Math.max(0, Math.min(index, state.filtered.length - 1));
  state.selected = null;
  state.revealMode = false;
  renderQuestion();
}

function updateProgress() {
  let attempted = 0;
  let correct = 0;
  let wrong = 0;

  state.filtered.forEach(q => {
    const result = state.answered[q.id]?.result;
    if (result) attempted++;
    if (result === "correct") correct++;
    if (result === "wrong") wrong++;
  });

  els.progressText.textContent = `${attempted}/${state.filtered.length}`;
  els.progressBar.style.width = `${state.filtered.length ? attempted / state.filtered.length * 100 : 0}%`;
  els.correctCount.textContent = correct;
  els.wrongCount.textContent = wrong;
  els.remainingCount.textContent = state.filtered.length - attempted;
}

function shuffleQuestions() {
  const copy = [...state.filtered];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  state.filtered = copy;
  state.index = 0;
  state.selected = null;
  state.revealMode = false;
  renderQuestionList();
  renderQuestion();
}

function persistSession() {
  localStorage.setItem("ccaof-progress", JSON.stringify(state.answered));
}

function restoreSession() {
  try {
    state.answered = JSON.parse(localStorage.getItem("ccaof-progress") || "{}");
  } catch {
    state.answered = {};
  }
  if (localStorage.getItem("ccaof-theme") === "dark") document.body.classList.add("dark");
}

function resetProgress() {
  if (!confirm("Xóa toàn bộ tiến độ và kết quả đã lưu?")) return;
  state.answered = {};
  localStorage.removeItem("ccaof-progress");
  state.index = 0;
  state.selected = null;
  state.revealMode = false;
  renderQuestionList();
  renderQuestion();
}

function toggleTheme() {
  document.body.classList.toggle("dark");
  localStorage.setItem("ccaof-theme", document.body.classList.contains("dark") ? "dark" : "light");
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

els.prevButton.addEventListener("click", () => goTo(state.index - 1));
els.nextButton.addEventListener("click", () => goTo(state.index + 1));
els.revealButton.addEventListener("click", revealAnswer);
els.resetButtonBottom.addEventListener("click", resetProgress);
els.shuffleButton.addEventListener("click", shuffleQuestions);
els.resetButton.addEventListener("click", resetProgress);
els.themeButton.addEventListener("click", toggleTheme);
els.questionJump.addEventListener("keydown", event => {
  if (event.key === "Enter") {
    const value = Number(els.questionJump.value);
    if (value >= 1) goTo(value - 1);
  }
});

document.addEventListener("keydown", event => {
  if (event.target.matches("input, select")) return;
  if (event.key === "ArrowLeft") goTo(state.index - 1);
  if (event.key === "ArrowRight") goTo(state.index + 1);
});

loadQuestions();
