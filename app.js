const state = {
  all: [],
  filtered: [],
  index: 0,
  selected: null,
  answered: {},
  revealMode: false,
  practiceActive: false,
  practiceEndsAt: null,
  practiceAnswers: {},
  practiceQuestionIds: [],
  reviewAnswers: {},
  practiceTimer: null,
  sessionMode: "study"
};

const els = {
  setFilter: document.querySelector("#setFilter"),
  domainFilter: document.querySelector("#domainFilter"),
  questionLimit: document.querySelector("#questionLimit"),
  timeLimit: document.querySelector("#timeLimit"),
  startPracticeButton: document.querySelector("#startPracticeButton"),
  reviewWrongButton: document.querySelector("#reviewWrongButton"),
  wrongReviewCount: document.querySelector("#wrongReviewCount"),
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
  remainingCount: document.querySelector("#remainingCount"),
  practiceStatus: document.querySelector("#practiceStatus"),
  practiceStatusText: document.querySelector("#practiceStatusText"),
  timerText: document.querySelector("#timerText"),
  finishPracticeButton: document.querySelector("#finishPracticeButton"),
  progressLabel: document.querySelector("#progressLabel")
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
    updateReviewWrongCount();
    renderQuestionList();
    renderQuestion();
    if (state.practiceActive) {
      if (state.practiceEndsAt <= Date.now()) finishPractice();
      else startPracticeTimer();
    }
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
  els.questionLimit.max = state.all.length;
}

function applyFilters() {
  if (state.practiceActive) return;
  state.filtered = getFilterQuestions();
  state.index = 0;
  state.selected = null;
  state.revealMode = false;
  state.sessionMode = "study";
  state.reviewAnswers = {};
  updatePracticeControls();
  renderQuestionList();
  renderQuestion();
}

function getFilterQuestions() {
  const set = els.setFilter.value;
  const domain = els.domainFilter.value;
  return state.all.filter(question =>
    (set === "all" || question.set === set) &&
    (domain === "all" || question.domain.id === domain)
  );
}

function renderQuestionList() {
  els.questionList.innerHTML = "";
  state.filtered.forEach((q, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = index + 1;
    button.title = `Câu ${index + 1}: ${q.domain.name}`;
    if (index === state.index) button.classList.add("active");
    const inPractice = state.sessionMode === "practice" && state.practiceQuestionIds.includes(q.id);
    const result = state.sessionMode === "review"
      ? state.reviewAnswers[q.id]?.result
      : inPractice ? state.practiceAnswers[q.id]?.result : state.answered[q.id]?.result;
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
  const inPractice = state.sessionMode === "practice" && state.practiceQuestionIds.includes(q.id);
  const saved = state.sessionMode === "review"
    ? state.reviewAnswers[q.id]
    : inPractice ? state.practiceAnswers[q.id] : state.answered[q.id];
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
    button.className = "option btn text-start";
    button.dataset.key = option.key;
    button.innerHTML = `<span class="option-key">${option.key}</span><span>${escapeHtml(option.text)}</span>`;

    if (state.selected === option.key) button.classList.add("selected");
    if (!state.practiceActive && (state.revealMode || saved?.result)) {
      const correctKeys = q.answer || [];
      if (correctKeys.includes(option.key)) button.classList.add("correct");
      if (state.selected === option.key && !correctKeys.includes(option.key)) button.classList.add("wrong");
      button.disabled = true;
    } else {
      button.addEventListener("click", () => selectOption(option.key));
    }
    els.options.appendChild(button);
  });

  if (!state.practiceActive && (state.revealMode || saved?.result)) {
    showFeedback(q, saved?.result || "revealed");
  }

  els.prevButton.disabled = state.index === 0;
  els.nextButton.disabled = state.index === state.filtered.length - 1;
  els.revealButton.disabled = state.practiceActive || state.revealMode;
  els.practiceStatus.hidden = !state.practiceActive;
  if (!state.practiceActive && state.sessionMode === "practice" && state.practiceQuestionIds.length) {
    els.practiceStatus.hidden = false;
    els.practiceStatus.classList.add("completed");
    els.practiceStatusText.textContent = "ĐÃ HOÀN THÀNH PRACTICE";
    els.timerText.textContent = "✓";
    els.finishPracticeButton.hidden = true;
  } else {
    els.practiceStatus.classList.remove("completed");
    if (state.practiceActive) els.practiceStatusText.textContent = "PRACTICE ĐANG DIỄN RA";
    els.finishPracticeButton.hidden = false;
  }
  updatePracticeControls();
  renderQuestionList();
}

function selectOption(key) {
  state.selected = key;
  const q = state.filtered[state.index];
  if (state.practiceActive) {
    state.practiceAnswers[q.id] = { selected: key, result: null, revealed: false };
    persistSession();
    renderQuestion();
    return;
  }
  const result = q.answer.includes(key) ? "correct" : "wrong";
  state.answered[q.id] = { selected: key, result, revealed: false };
  if (state.sessionMode === "review") {
    state.reviewAnswers[q.id] = state.answered[q.id];
  }
  persistSession();
  updateReviewWrongCount();
  renderQuestion();
}

function revealAnswer() {
  const q = state.filtered[state.index];
  state.revealMode = true;
  const saved = state.sessionMode === "review"
    ? state.reviewAnswers[q.id]
    : state.answered[q.id];
  const revealedAnswer = {
    selected: state.selected,
    result: saved?.result || null,
    revealed: true
  };
  if (state.sessionMode === "review") state.reviewAnswers[q.id] = revealedAnswer;
  else state.answered[q.id] = revealedAnswer;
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
  if (state.practiceActive) persistSession();
  renderQuestion();
}

function updateProgress() {
  let attempted = 0;
  let correct = 0;
  let wrong = 0;

  const answers = state.sessionMode === "practice"
    ? state.practiceAnswers
    : state.sessionMode === "review" ? state.reviewAnswers : state.answered;
  state.filtered.forEach(q => {
    const answer = answers[q.id];
    const result = answer?.result;
    if (answer?.selected || result) attempted++;
    if (result === "correct") correct++;
    if (result === "wrong") wrong++;
  });

  els.progressLabel.textContent = state.sessionMode === "practice"
    ? "Tiến độ practice"
    : state.sessionMode === "review" ? "Tiến độ ôn câu sai" : "Tiến độ phiên làm bài";
  els.progressText.textContent = `${attempted}/${state.filtered.length}`;
  const progressPercent = state.filtered.length ? attempted / state.filtered.length * 100 : 0;
  els.progressBar.style.width = `${progressPercent}%`;
  els.progressBar.parentElement.setAttribute("aria-valuenow", Math.round(progressPercent));
  els.correctCount.textContent = correct;
  els.wrongCount.textContent = wrong;
  els.remainingCount.textContent = state.filtered.length - attempted;
}

function shuffleQuestions() {
  if (state.practiceActive) return;
  const copy = [...state.filtered];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  state.filtered = copy;
  state.index = 0;
  state.selected = null;
  state.revealMode = false;
  state.sessionMode = "study";
  state.practiceQuestionIds = [];
  updatePracticeControls();
  renderQuestionList();
  renderQuestion();
}

function startPractice() {
  const sourceQuestions = getFilterQuestions();
  if (!sourceQuestions.length) return;
  if (!els.questionLimit.checkValidity()) {
    els.questionLimit.reportValidity();
    return;
  }
  if (!els.timeLimit.checkValidity()) {
    els.timeLimit.reportValidity();
    return;
  }

  const count = Math.min(Math.floor(Number(els.questionLimit.value)), sourceQuestions.length);
  const minutes = Math.floor(Number(els.timeLimit.value));
  if (count < 1 || minutes < 1) return;

  const questions = [...sourceQuestions];
  for (let i = questions.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [questions[i], questions[j]] = [questions[j], questions[i]];
  }
  state.filtered = questions.slice(0, count);
  state.practiceQuestionIds = state.filtered.map(question => question.id);
  state.practiceAnswers = {};
  state.reviewAnswers = {};
  state.index = 0;
  state.selected = null;
  state.revealMode = false;
  state.practiceActive = true;
  state.practiceEndsAt = Date.now() + minutes * 60_000;
  state.sessionMode = "practice";
  els.questionLimit.value = count;
  stopPracticeTimer();
  updatePracticeControls();
  renderQuestionList();
  renderQuestion();
  persistSession();
  startPracticeTimer();
}

function reviewWrongAnswers() {
  if (state.practiceActive) return;
  const wrongQuestions = state.all.filter(question => state.answered[question.id]?.result === "wrong");
  if (!wrongQuestions.length) return;
  stopPracticeTimer();
  state.filtered = wrongQuestions;
  state.index = 0;
  state.selected = null;
  state.revealMode = false;
  state.practiceQuestionIds = [];
  state.practiceAnswers = {};
  state.reviewAnswers = Object.fromEntries(
    wrongQuestions.map(question => [question.id, { selected: null, result: null, revealed: false }])
  );
  state.sessionMode = "review";
  updatePracticeControls();
  renderQuestionList();
  renderQuestion();
}

function updateReviewWrongCount() {
  const count = state.all.filter(question => state.answered[question.id]?.result === "wrong").length;
  els.wrongReviewCount.textContent = count;
  els.reviewWrongButton.disabled = count === 0 || state.practiceActive;
}

function updatePracticeControls() {
  const disabled = state.practiceActive;
  els.setFilter.disabled = disabled;
  els.domainFilter.disabled = disabled;
  els.questionLimit.disabled = disabled;
  els.timeLimit.disabled = disabled;
  els.startPracticeButton.disabled = disabled || !state.filtered.length;
  els.shuffleButton.disabled = disabled || !state.filtered.length;
  els.reviewWrongButton.disabled = disabled ||
    !state.all.some(question => state.answered[question.id]?.result === "wrong");
  els.questionLimit.max = Math.max(1, state.all.length);
}

function startPracticeTimer() {
  stopPracticeTimer();
  const update = () => {
    const remaining = Math.max(0, Math.ceil((state.practiceEndsAt - Date.now()) / 1000));
    const minutes = Math.floor(remaining / 60);
    const seconds = remaining % 60;
    els.timerText.textContent = `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
    if (remaining === 0) finishPractice();
  };
  update();
  if (state.practiceActive) state.practiceTimer = setInterval(update, 1000);
}

function stopPracticeTimer() {
  if (state.practiceTimer) clearInterval(state.practiceTimer);
  state.practiceTimer = null;
}

function finishPractice() {
  if (!state.practiceActive) return;
  stopPracticeTimer();
  state.practiceQuestionIds.forEach(id => {
    const question = state.all.find(item => item.id === id);
    const answer = state.practiceAnswers[id];
    if (!question || !answer?.selected) return;
    const result = question.answer.includes(answer.selected) ? "correct" : "wrong";
    state.practiceAnswers[id] = { ...answer, result, revealed: false };
    state.answered[id] = { ...answer, result, revealed: false };
  });
  state.practiceActive = false;
  state.practiceEndsAt = null;
  persistSession();
  updateReviewWrongCount();
  renderQuestion();
}

function persistSession() {
  localStorage.setItem("ccaof-progress", JSON.stringify(state.answered));
  if (state.practiceActive) {
    localStorage.setItem("ccaof-practice", JSON.stringify({
      ids: state.practiceQuestionIds,
      endsAt: state.practiceEndsAt,
      index: state.index,
      answers: state.practiceAnswers
    }));
  } else {
    localStorage.removeItem("ccaof-practice");
  }
}

function restoreSession() {
  try {
    state.answered = JSON.parse(localStorage.getItem("ccaof-progress") || "{}");
  } catch {
    state.answered = {};
  }
  try {
    const savedPractice = JSON.parse(localStorage.getItem("ccaof-practice") || "null");
    if (savedPractice?.ids?.length && Number.isFinite(savedPractice.endsAt)) {
      const byId = new Map(state.all.map(question => [question.id, question]));
      state.practiceQuestionIds = savedPractice.ids.filter(id => byId.has(id));
      if (state.practiceQuestionIds.length) {
        state.filtered = state.practiceQuestionIds.map(id => byId.get(id));
        state.practiceEndsAt = savedPractice.endsAt;
        state.practiceAnswers = savedPractice.answers || {};
        state.index = Math.max(0, Math.min(savedPractice.index || 0, state.filtered.length - 1));
        state.practiceActive = true;
        state.sessionMode = "practice";
      }
    }
  } catch {
    localStorage.removeItem("ccaof-practice");
  }
  if (localStorage.getItem("ccaof-theme") === "dark") document.body.classList.add("dark");
}

function resetProgress() {
  if (!confirm("Xóa toàn bộ tiến độ và kết quả đã lưu?")) return;
  stopPracticeTimer();
  state.answered = {};
  state.practiceAnswers = {};
  state.practiceQuestionIds = [];
  state.reviewAnswers = {};
  state.practiceActive = false;
  state.practiceEndsAt = null;
  state.sessionMode = "study";
  localStorage.removeItem("ccaof-progress");
  localStorage.removeItem("ccaof-practice");
  state.index = 0;
  state.selected = null;
  state.revealMode = false;
  updateReviewWrongCount();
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
els.startPracticeButton.addEventListener("click", startPractice);
els.reviewWrongButton.addEventListener("click", reviewWrongAnswers);
els.finishPracticeButton.addEventListener("click", finishPractice);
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
