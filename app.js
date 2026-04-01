const API_STATE_URL = "/api/state";
const DEFAULT_STRATEGY = "additive";

const seedState = {
  alternatives: [
    {
      id: 1,
      name: "Транс-Логістик",
      description: "Надійний міжнародний перевізник",
      createdAt: "2026-03-19 10:00",
    },
    {
      id: 2,
      name: "Швидка Доставка",
      description: "Експрес-доставка невеликих вантажів",
      createdAt: "2026-03-19 10:05",
    },
    {
      id: 3,
      name: "Еко-Транс",
      description: "Бюджетний регіональний перевізник",
      createdAt: "2026-03-19 10:10",
    },
  ],
  criteria: [
    {
      id: 1,
      name: "Вартість",
      type: "minimize",
      weight: 0.4,
      description: "Загальна вартість перевезення",
    },
    {
      id: 2,
      name: "Надійність",
      type: "maximize",
      weight: 0.35,
      description: "Стабільність і якість виконання доставки",
    },
    {
      id: 3,
      name: "Терміни",
      type: "minimize",
      weight: 0.25,
      description: "Час доставки у днях",
    },
  ],
  evaluations: [
    { alternativeId: 1, criterionId: 1, value: 4500 },
    { alternativeId: 1, criterionId: 2, value: 98 },
    { alternativeId: 1, criterionId: 3, value: 5 },
    { alternativeId: 2, criterionId: 1, value: 6200 },
    { alternativeId: 2, criterionId: 2, value: 99 },
    { alternativeId: 2, criterionId: 3, value: 2 },
    { alternativeId: 3, criterionId: 1, value: 3100 },
    { alternativeId: 3, criterionId: 2, value: 85 },
    { alternativeId: 3, criterionId: 3, value: 8 },
  ],
  analyticsStrategy: DEFAULT_STRATEGY,
};

class EvaluationStrategy {
  constructor(id, label, formula, description) {
    this.id = id;
    this.label = label;
    this.formula = formula;
    this.description = description;
  }

  evaluate() {
    throw new Error("Strategy evaluate() must be implemented.");
  }
}

class AdditiveStrategy extends EvaluationStrategy {
  constructor() {
    super(
      "additive",
      "Адитивна згортка",
      "Q(Ai) = Σ Wj * Xij",
      "Підсумовує внесок кожного критерію з урахуванням ваги.",
    );
  }

  evaluate(entries) {
    return entries.reduce(
      (sum, entry) => sum + entry.criterion.weight * entry.normalizedValue,
      0,
    );
  }
}

class MultiplicativeStrategy extends EvaluationStrategy {
  constructor() {
    super(
      "multiplicative",
      "Мультиплікативна згортка",
      "Q(Ai) = Π Xij ^ Wj",
      "Підсилює вплив слабких місць, бо низький показник зменшує весь добуток.",
    );
  }

  evaluate(entries) {
    return entries.reduce(
      (product, entry) =>
        product * Math.pow(clamp(entry.normalizedValue, 0, 1), entry.criterion.weight),
      1,
    );
  }
}

class CautiousStrategy extends EvaluationStrategy {
  constructor() {
    super(
      "cautious",
      "Обережна стратегія",
      "Q(Ai) = min(Wj * Xij)",
      "Орієнтується на найслабший зважений критерій для кожної альтернативи.",
    );
  }

  evaluate(entries) {
    return Math.min(...entries.map((entry) => entry.criterion.weight * entry.normalizedValue));
  }
}

class DecisionAnalysisContext {
  constructor(strategies, defaultStrategyId) {
    this.strategies = new Map(strategies.map((strategy) => [strategy.id, strategy]));
    this.activeStrategy = this.strategies.get(defaultStrategyId) || strategies[0];
  }

  setStrategy(strategyId) {
    if (this.strategies.has(strategyId)) {
      this.activeStrategy = this.strategies.get(strategyId);
    }
    return this.activeStrategy;
  }

  getActiveStrategy() {
    return this.activeStrategy;
  }

  getStrategies() {
    return Array.from(this.strategies.values());
  }

  evaluate(entries) {
    return this.activeStrategy.evaluate(entries);
  }
}

const analyticsEngine = new DecisionAnalysisContext(
  [
    new AdditiveStrategy(),
    new MultiplicativeStrategy(),
    new CautiousStrategy(),
  ],
  DEFAULT_STRATEGY,
);

const state = createEmptyState();
let saveQueue = Promise.resolve();

const alternativeForm = document.querySelector("#alternative-form");
const criterionForm = document.querySelector("#criterion-form");
const evaluationForm = document.querySelector("#evaluation-form");
const analyticsForm = document.querySelector("#analytics-form");
const seedButton = document.querySelector("#seed-btn");
const resetButton = document.querySelector("#reset-btn");
const alternativeSubmitButton = document.querySelector("#alternative-submit-btn");
const alternativeCancelButton = document.querySelector("#alternative-cancel-btn");
const criterionSubmitButton = document.querySelector("#criterion-submit-btn");
const criterionCancelButton = document.querySelector("#criterion-cancel-btn");

alternativeForm.addEventListener("submit", handleAlternativeSubmit);
criterionForm.addEventListener("submit", handleCriterionSubmit);
evaluationForm.addEventListener("submit", handleEvaluationSubmit);
analyticsForm.addEventListener("submit", handleAnalyticsSubmit);
seedButton.addEventListener("click", handleSeed);
resetButton.addEventListener("click", handleReset);
alternativeCancelButton.addEventListener("click", resetAlternativeForm);
criterionCancelButton.addEventListener("click", resetCriterionForm);

init();

async function init() {
  try {
    replaceState(await fetchState());
  } catch (error) {
    console.error("Не вдалося завантажити стан з SQLite:", error);
    replaceState(structuredClone(seedState));

    try {
      await persistStateSnapshot(serializeState());
    } catch (persistError) {
      console.error("Не вдалося ініціалізувати SQLite тестовими даними:", persistError);
    }
  }

  render();
}

function render() {
  analyticsEngine.setStrategy(state.analyticsStrategy);
  renderStats();
  renderAlternatives();
  renderCriteria();
  renderSelects();
  renderScoresTable();
  renderMatrix();
  renderAnalytics();
}

function renderStats() {
  document.querySelector("#alt-count").textContent = state.alternatives.length;
  document.querySelector("#criteria-count").textContent = state.criteria.length;
  document.querySelector("#scores-count").textContent = state.evaluations.length;
  document.querySelector("#weights-sum").textContent = formatNumber(getWeightSum(state.criteria));
}

function renderAlternatives() {
  const container = document.querySelector("#alternatives-list");
  if (!state.alternatives.length) {
    container.innerHTML = emptyMessage("Підрядники ще не додані.");
    return;
  }

  container.innerHTML = state.alternatives
    .map((alternative) => {
      const scoreCount = state.evaluations.filter(
        (entry) => entry.alternativeId === alternative.id,
      ).length;

      return `
        <article class="entity-card">
          <div>
            <h3>${escapeHtml(alternative.name)}</h3>
            <p class="entity-meta">${escapeHtml(alternative.description || "Опис не вказано.")}</p>
          </div>
          <div class="entity-footer">
            <span class="pill">ID ${alternative.id}</span>
            <span>${scoreCount} оцінок</span>
          </div>
          <div class="actions-row">
            <button type="button" class="inline-btn" data-action="edit-alternative" data-id="${alternative.id}">
              Редагувати
            </button>
            <button type="button" class="danger-btn" data-action="delete-alternative" data-id="${alternative.id}">
              Видалити
            </button>
          </div>
        </article>
      `;
    })
    .join("");
}

function renderCriteria() {
  const container = document.querySelector("#criteria-list");
  if (!state.criteria.length) {
    container.innerHTML = emptyMessage("Критерії ще не додані.");
    return;
  }

  container.innerHTML = state.criteria
    .map(
      (criterion) => `
        <article class="entity-card">
          <div>
            <h3>${escapeHtml(criterion.name)}</h3>
            <p class="entity-meta">${escapeHtml(criterion.description || "Опис не вказано.")}</p>
          </div>
          <div class="criterion-tags">
            <span class="pill">${criterion.type}</span>
            <span class="pill">w = ${formatNumber(criterion.weight)}</span>
            <span class="pill">ID ${criterion.id}</span>
          </div>
          <div class="actions-row">
            <button type="button" class="inline-btn" data-action="edit-criterion" data-id="${criterion.id}">
              Редагувати
            </button>
            <button type="button" class="danger-btn" data-action="delete-criterion" data-id="${criterion.id}">
              Видалити
            </button>
          </div>
        </article>
      `,
    )
    .join("");
}

function renderSelects() {
  const alternativeSelect = document.querySelector("#evaluation-alternative");
  const criterionSelect = document.querySelector("#evaluation-criterion");
  const strategySelect = document.querySelector("#analytics-strategy");

  alternativeSelect.innerHTML = buildOptions(
    state.alternatives,
    "Оберіть підрядника",
    (item) => item.name,
  );
  criterionSelect.innerHTML = buildOptions(
    state.criteria,
    "Оберіть критерій",
    (item) => `${item.name} (${item.type}, w=${formatNumber(item.weight)})`,
  );
  strategySelect.innerHTML = analyticsEngine
    .getStrategies()
    .map(
      (strategy) => `
        <option value="${strategy.id}" ${strategy.id === state.analyticsStrategy ? "selected" : ""}>
          ${escapeHtml(strategy.label)}
        </option>
      `,
    )
    .join("");
}

function renderScoresTable() {
  const wrapper = document.querySelector("#scores-table-wrapper");
  if (!state.evaluations.length) {
    wrapper.innerHTML = emptyMessage("Оцінки ще не внесені.");
    return;
  }

  const rows = state.evaluations
    .map((evaluation) => {
      const alternative = state.alternatives.find((item) => item.id === evaluation.alternativeId);
      const criterion = state.criteria.find((item) => item.id === evaluation.criterionId);
      if (!alternative || !criterion) {
        return "";
      }

      return `
        <tr>
          <td>${escapeHtml(alternative.name)}</td>
          <td>${escapeHtml(criterion.name)}</td>
          <td class="mono">${formatNumber(evaluation.value)}</td>
          <td class="mono">${formatNumber(criterion.weight)}</td>
          <td>
            <button type="button" class="inline-btn" data-action="delete-score" data-alt="${evaluation.alternativeId}" data-criterion="${evaluation.criterionId}">
              Видалити
            </button>
          </td>
        </tr>
      `;
    })
    .filter(Boolean)
    .join("");

  wrapper.innerHTML = `
    <table>
      <thead>
        <tr>
          <th>Підрядник</th>
          <th>Критерій</th>
          <th>Значення</th>
          <th>Вага</th>
          <th>Дія</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
  `;
}

function renderMatrix() {
  const wrapper = document.querySelector("#matrix-wrapper");
  if (!state.alternatives.length || !state.criteria.length) {
    wrapper.innerHTML = emptyMessage("Для побудови матриці потрібні підрядники і критерії.");
    return;
  }

  const evaluationMap = buildEvaluationMap(state.evaluations);
  const headCells = state.criteria
    .map(
      (criterion) => `
        <th>
          <div class="criterion-head">
            <strong>${escapeHtml(criterion.name)}</strong>
            <span class="mono">${criterion.type}</span>
            <span class="mono">w = ${formatNumber(criterion.weight)}</span>
          </div>
        </th>
      `,
    )
    .join("");

  const rows = state.alternatives
    .map((alternative) => {
      const valueCells = state.criteria
        .map((criterion) => {
          const evaluation = evaluationMap.get(buildEvaluationKey(alternative.id, criterion.id));
          return `<td class="mono">${evaluation ? formatNumber(evaluation.value) : "—"}</td>`;
        })
        .join("");

      return `
        <tr>
          <td>${escapeHtml(alternative.name)}</td>
          ${valueCells}
        </tr>
      `;
    })
    .join("");

  wrapper.innerHTML = `
    <table>
      <thead>
        <tr>
          <th>Альтернатива</th>
          ${headCells}
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
  `;
}

function renderAnalytics() {
  const feedback = document.querySelector("#analytics-feedback");
  const results = document.querySelector("#analytics-results");
  const badge = document.querySelector("#analytics-status-badge");
  const strategy = analyticsEngine.setStrategy(state.analyticsStrategy);
  const analytics = buildAnalyticsViewModel();

  badge.textContent = strategy.label;

  if (analytics.status === "empty") {
    feedback.innerHTML = analyticsInfoCard(
      "Щоб оцінити альтернативи, додайте хоча б одного підрядника та один критерій.",
      strategy,
    );
    results.innerHTML = emptyMessage("Аналітика стане доступною після заповнення базових сутностей.");
    return;
  }

  if (analytics.status === "invalid-weights") {
    feedback.innerHTML = analyticsInfoCard(
      "Сума ваг критеріїв дорівнює 0. Вкажіть хоча б одну вагу більше нуля.",
      strategy,
    );
    results.innerHTML = emptyMessage("Оцінювання неможливе без ненульових ваг.");
    return;
  }

  if (analytics.status === "incomplete") {
    const preview = analytics.missing
      .slice(0, 4)
      .map(
        (entry) =>
          `${escapeHtml(entry.alternative.name)} → ${escapeHtml(entry.criterion.name)}`,
      )
      .join("<br>");

    feedback.innerHTML = analyticsInfoCard(
      `Матриця оцінювання ще не повна. Відсутні ${analytics.missing.length} оцінок.<br>${preview}`,
      strategy,
    );
    results.innerHTML = emptyMessage("Заповніть усі комірки матриці, щоб отримати рейтинг альтернатив.");
    return;
  }

  const best = analytics.results[0];
  feedback.innerHTML = `
    <div class="analytics-summary-card">
      <div>
        <p class="section-kicker">Обрана стратегія</p>
        <h3>${escapeHtml(strategy.label)}</h3>
        <p class="entity-meta">${escapeHtml(strategy.description)}</p>
      </div>
      <div class="summary-metrics">
        <span class="pill">${escapeHtml(strategy.formula)}</span>
        <span class="pill">Σ ваг = ${formatNumber(analytics.weightSum)}</span>
        <span class="pill">Нормалізація min-max</span>
      </div>
      <p class="analytics-lead">
        Найкраща альтернатива: <strong>${escapeHtml(best.alternative.name)}</strong>
        зі значенням <strong>${formatScore(best.score)}</strong>.
      </p>
    </div>
  `;

  const maxScore = Math.max(...analytics.results.map((item) => item.score), 0);
  const rankingItems = analytics.results
    .map((item, index) => {
      const width = maxScore > 0 ? (item.score / maxScore) * 100 : 0;
      const breakdown = item.entries
        .map(
          (entry) => `
            <span class="mini-pill">
              ${escapeHtml(entry.criterion.name)}: x=${formatScore(entry.normalizedValue)}, w*x=${formatScore(entry.weightedValue)}
            </span>
          `,
        )
        .join("");

      return `
        <article class="ranking-item ${index === 0 ? "ranking-item--top" : ""}">
          <div class="ranking-head">
            <div>
              <span class="ranking-place">#${index + 1}</span>
              <h3>${escapeHtml(item.alternative.name)}</h3>
            </div>
            <strong class="ranking-score">${formatScore(item.score)}</strong>
          </div>
          <p class="entity-meta">${escapeHtml(item.alternative.description || "Опис не вказано.")}</p>
          <div class="mini-pill-row">${breakdown}</div>
          <div class="bar-track" aria-hidden="true">
            <div class="bar-fill" style="width: ${width.toFixed(2)}%"></div>
          </div>
        </article>
      `;
    })
    .join("");

  const barRows = analytics.results
    .map((item) => {
      const width = maxScore > 0 ? (item.score / maxScore) * 100 : 0;
      return `
        <div class="chart-row">
          <div class="chart-label">
            <strong>${escapeHtml(item.alternative.name)}</strong>
            <span class="mono">${formatScore(item.score)}</span>
          </div>
          <div class="chart-bar">
            <div class="chart-bar-fill" style="width: ${width.toFixed(2)}%"></div>
          </div>
        </div>
      `;
    })
    .join("");

  results.innerHTML = `
    <div class="analytics-grid">
      <div class="analytics-block">
        <div class="section-head compact-head">
          <div>
            <p class="section-kicker">Рейтинг</p>
            <h3>Відсортований список альтернатив</h3>
          </div>
        </div>
        <div class="ranking-list">${rankingItems}</div>
      </div>
      <div class="analytics-block">
        <div class="section-head compact-head">
          <div>
            <p class="section-kicker">Bar Diagram</p>
            <h3>Порівняння оцінок</h3>
          </div>
        </div>
        <div class="bar-chart">${barRows}</div>
      </div>
    </div>
  `;
}

function buildAnalyticsViewModel() {
  if (!state.alternatives.length || !state.criteria.length) {
    return { status: "empty" };
  }

  const weightSum = getWeightSum(state.criteria);
  if (weightSum <= 0) {
    return { status: "invalid-weights" };
  }

  const evaluationMap = buildEvaluationMap(state.evaluations);
  const missing = [];

  for (const alternative of state.alternatives) {
    for (const criterion of state.criteria) {
      if (!evaluationMap.has(buildEvaluationKey(alternative.id, criterion.id))) {
        missing.push({ alternative, criterion });
      }
    }
  }

  if (missing.length) {
    return { status: "incomplete", missing };
  }

  const criterionStats = new Map(
    state.criteria.map((criterion) => {
      const values = state.alternatives.map((alternative) => {
        const evaluation = evaluationMap.get(buildEvaluationKey(alternative.id, criterion.id));
        return evaluation.value;
      });

      return [
        criterion.id,
        {
          min: Math.min(...values),
          max: Math.max(...values),
        },
      ];
    }),
  );

  const results = state.alternatives
    .map((alternative) => {
      const entries = state.criteria.map((criterion) => {
        const evaluation = evaluationMap.get(buildEvaluationKey(alternative.id, criterion.id));
        const stats = criterionStats.get(criterion.id);
        const normalizedValue = normalizeValue(
          evaluation.value,
          criterion.type,
          stats.min,
          stats.max,
        );

        return {
          criterion,
          rawValue: evaluation.value,
          normalizedValue,
          weightedValue: criterion.weight * normalizedValue,
        };
      });

      return {
        alternative,
        entries,
        score: analyticsEngine.evaluate(entries),
      };
    })
    .sort((left, right) => {
      if (right.score !== left.score) {
        return right.score - left.score;
      }
      return left.alternative.name.localeCompare(right.alternative.name, "uk-UA");
    });

  return {
    status: "ready",
    weightSum,
    results,
  };
}

async function handleAlternativeSubmit(event) {
  event.preventDefault();
  const formData = new FormData(event.currentTarget);
  const name = String(formData.get("name") || "").trim();
  const description = String(formData.get("description") || "").trim();
  const id = Number(formData.get("id"));

  if (!name) {
    return;
  }

  if (id) {
    const alternative = state.alternatives.find((item) => item.id === id);
    if (alternative) {
      alternative.name = name;
      alternative.description = description;
    }
  } else {
    state.alternatives.push({
      id: nextId(state.alternatives),
      name,
      description,
      createdAt: new Date().toLocaleString("uk-UA"),
    });
  }

  resetAlternativeForm();
  await commitState();
}

async function handleCriterionSubmit(event) {
  event.preventDefault();
  const formData = new FormData(event.currentTarget);
  const name = String(formData.get("name") || "").trim();
  const type = String(formData.get("type") || "minimize");
  const description = String(formData.get("description") || "").trim();
  const weight = Number(formData.get("weight"));
  const id = Number(formData.get("id"));

  if (!name || !["maximize", "minimize"].includes(type)) {
    return;
  }

  if (!Number.isFinite(weight) || weight < 0 || weight > 1) {
    window.alert("Вага критерію має бути в межах від 0 до 1.");
    return;
  }

  if (id) {
    const criterion = state.criteria.find((item) => item.id === id);
    if (criterion) {
      criterion.name = name;
      criterion.type = type;
      criterion.description = description;
      criterion.weight = weight;
    }
  } else {
    state.criteria.push({
      id: nextId(state.criteria),
      name,
      type,
      weight,
      description,
    });
  }

  resetCriterionForm();
  await commitState();
}

async function handleEvaluationSubmit(event) {
  event.preventDefault();
  const formData = new FormData(event.currentTarget);
  const alternativeId = Number(formData.get("alternativeId"));
  const criterionId = Number(formData.get("criterionId"));
  const value = Number(formData.get("value"));

  if (!alternativeId || !criterionId || Number.isNaN(value)) {
    return;
  }

  const existing = state.evaluations.find(
    (entry) =>
      entry.alternativeId === alternativeId &&
      entry.criterionId === criterionId,
  );

  if (existing) {
    existing.value = value;
  } else {
    state.evaluations.push({ alternativeId, criterionId, value });
  }

  event.currentTarget.reset();
  await commitState();
}

async function handleAnalyticsSubmit(event) {
  event.preventDefault();
  const formData = new FormData(event.currentTarget);
  state.analyticsStrategy = resolveStrategyId(formData.get("strategy"));
  await commitState();
}

async function handleSeed() {
  replaceState(structuredClone(seedState));
  await commitState();
}

async function handleReset() {
  const shouldReset = window.confirm("Очистити всі підрядники, критерії та оцінки?");
  if (!shouldReset) {
    return;
  }

  replaceState({
    alternatives: [],
    criteria: [],
    evaluations: [],
    analyticsStrategy: DEFAULT_STRATEGY,
  });
  await commitState();
}

document.addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) {
    return;
  }

  const action = button.dataset.action;

  if (action === "delete-alternative") {
    const id = Number(button.dataset.id);
    state.alternatives = state.alternatives.filter((item) => item.id !== id);
    state.evaluations = state.evaluations.filter((item) => item.alternativeId !== id);
    await commitState();
  }

  if (action === "edit-alternative") {
    const id = Number(button.dataset.id);
    const alternative = state.alternatives.find((item) => item.id === id);
    if (!alternative) {
      return;
    }

    alternativeForm.elements.id.value = String(alternative.id);
    alternativeForm.elements.name.value = alternative.name;
    alternativeForm.elements.description.value = alternative.description || "";
    alternativeSubmitButton.textContent = "Зберегти зміни";
    alternativeCancelButton.classList.remove("hidden");
    alternativeForm.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  if (action === "delete-criterion") {
    const id = Number(button.dataset.id);
    state.criteria = state.criteria.filter((item) => item.id !== id);
    state.evaluations = state.evaluations.filter((item) => item.criterionId !== id);
    await commitState();
  }

  if (action === "edit-criterion") {
    const id = Number(button.dataset.id);
    const criterion = state.criteria.find((item) => item.id === id);
    if (!criterion) {
      return;
    }

    criterionForm.elements.id.value = String(criterion.id);
    criterionForm.elements.name.value = criterion.name;
    criterionForm.elements.type.value = criterion.type;
    criterionForm.elements.weight.value = String(criterion.weight);
    criterionForm.elements.description.value = criterion.description || "";
    criterionSubmitButton.textContent = "Зберегти зміни";
    criterionCancelButton.classList.remove("hidden");
    criterionForm.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  if (action === "delete-score") {
    const alternativeId = Number(button.dataset.alt);
    const criterionId = Number(button.dataset.criterion);
    state.evaluations = state.evaluations.filter(
      (item) =>
        !(item.alternativeId === alternativeId && item.criterionId === criterionId),
    );
    await commitState();
  }
});

async function commitState() {
  render();

  try {
    const persistedState = await queuePersist();
    replaceState(persistedState);
    render();
  } catch (error) {
    console.error("Не вдалося зберегти стан у SQLite:", error);
    window.alert("Не вдалося зберегти зміни у SQLite. Перевірте, чи запущений локальний сервер.");
  }
}

function queuePersist() {
  const snapshot = serializeState();
  saveQueue = saveQueue
    .catch(() => undefined)
    .then(() => persistStateSnapshot(snapshot));
  return saveQueue;
}

async function fetchState() {
  const response = await fetch(API_STATE_URL, {
    headers: {
      Accept: "application/json",
    },
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  return sanitizeStatePayload(await response.json());
}

async function persistStateSnapshot(snapshot) {
  const response = await fetch(API_STATE_URL, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(snapshot),
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  return sanitizeStatePayload(await response.json());
}

function serializeState() {
  return {
    alternatives: state.alternatives.map((item) => ({
      id: item.id,
      name: item.name,
      description: item.description,
      createdAt: item.createdAt,
    })),
    criteria: state.criteria.map((item) => ({
      id: item.id,
      name: item.name,
      type: item.type,
      weight: item.weight,
      description: item.description,
    })),
    evaluations: state.evaluations.map((item) => ({
      alternativeId: item.alternativeId,
      criterionId: item.criterionId,
      value: item.value,
    })),
    analyticsStrategy: state.analyticsStrategy,
  };
}

function sanitizeStatePayload(payload) {
  return {
    alternatives: Array.isArray(payload?.alternatives)
      ? payload.alternatives.map(sanitizeAlternative).filter((item) => item.id && item.name)
      : [],
    criteria: sanitizeCriteria(Array.isArray(payload?.criteria) ? payload.criteria : []),
    evaluations: Array.isArray(payload?.evaluations)
      ? payload.evaluations.map(sanitizeEvaluation).filter(Boolean)
      : [],
    analyticsStrategy: resolveStrategyId(payload?.analyticsStrategy),
  };
}

function createEmptyState() {
  return {
    alternatives: [],
    criteria: [],
    evaluations: [],
    analyticsStrategy: DEFAULT_STRATEGY,
  };
}

function buildOptions(items, placeholder, getLabel) {
  const options = [`<option value="">${escapeHtml(placeholder)}</option>`];

  for (const item of items) {
    options.push(
      `<option value="${item.id}">${escapeHtml(getLabel(item))}</option>`,
    );
  }

  return options.join("");
}

function resetAlternativeForm() {
  alternativeForm.reset();
  alternativeForm.elements.id.value = "";
  alternativeSubmitButton.textContent = "Додати підрядника";
  alternativeCancelButton.classList.add("hidden");
}

function resetCriterionForm() {
  criterionForm.reset();
  criterionForm.elements.id.value = "";
  criterionForm.elements.weight.value = "0.5";
  criterionSubmitButton.textContent = "Додати критерій";
  criterionCancelButton.classList.add("hidden");
}

function emptyMessage(message) {
  return `<div class="empty-message"><p>${escapeHtml(message)}</p></div>`;
}

function analyticsInfoCard(message, strategy) {
  return `
    <div class="analytics-summary-card">
      <div>
        <p class="section-kicker">Обрана стратегія</p>
        <h3>${escapeHtml(strategy.label)}</h3>
        <p class="entity-meta">${escapeHtml(strategy.description)}</p>
      </div>
      <div class="summary-metrics">
        <span class="pill">${escapeHtml(strategy.formula)}</span>
        <span class="pill">Σ ваг = ${formatNumber(getWeightSum(state.criteria))}</span>
      </div>
      <p class="analytics-lead">${message}</p>
    </div>
  `;
}

function sanitizeAlternative(item) {
  return {
    id: Number(item.id),
    name: String(item.name || "").trim(),
    description: String(item.description || "").trim(),
    createdAt: item.createdAt || "",
  };
}

function sanitizeCriteria(criteria) {
  const fallbackWeight = criteria.length ? 1 / criteria.length : 0;
  return criteria
    .map((item) => ({
      id: Number(item.id),
      name: String(item.name || "").trim(),
      type: item.type === "maximize" ? "maximize" : "minimize",
      weight: normalizeWeight(item.weight, fallbackWeight),
      description: String(item.description || "").trim(),
    }))
    .filter((criterion) => criterion.id && criterion.name);
}

function sanitizeEvaluation(item) {
  const alternativeId = Number(item.alternativeId);
  const criterionId = Number(item.criterionId);
  const value = Number(item.value);

  if (!alternativeId || !criterionId || !Number.isFinite(value)) {
    return null;
  }

  return { alternativeId, criterionId, value };
}

function normalizeWeight(value, fallback) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) {
    return fallback;
  }
  return clamp(numeric, 0, 1);
}

function normalizeValue(value, type, min, max) {
  if (max === min) {
    return 1;
  }

  if (type === "maximize") {
    return clamp((value - min) / (max - min), 0, 1);
  }

  return clamp((max - value) / (max - min), 0, 1);
}

function getWeightSum(criteria) {
  return criteria.reduce((sum, criterion) => sum + criterion.weight, 0);
}

function buildEvaluationMap(evaluations) {
  const map = new Map();
  for (const evaluation of evaluations) {
    map.set(
      buildEvaluationKey(evaluation.alternativeId, evaluation.criterionId),
      evaluation,
    );
  }
  return map;
}

function buildEvaluationKey(alternativeId, criterionId) {
  return `${alternativeId}:${criterionId}`;
}

function nextId(items) {
  return items.length ? Math.max(...items.map((item) => item.id)) + 1 : 1;
}

function replaceState(nextState) {
  state.alternatives = nextState.alternatives;
  state.criteria = nextState.criteria;
  state.evaluations = nextState.evaluations;
  state.analyticsStrategy = resolveStrategyId(nextState.analyticsStrategy);
}

function resolveStrategyId(strategyId) {
  const raw = String(strategyId || DEFAULT_STRATEGY);
  return analyticsEngine.getStrategies().some((strategy) => strategy.id === raw)
    ? raw
    : DEFAULT_STRATEGY;
}

function formatNumber(value) {
  return new Intl.NumberFormat("uk-UA", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(value);
}

function formatScore(value) {
  return new Intl.NumberFormat("uk-UA", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 4,
  }).format(value);
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}
