window.App = window.App || {};
window.App.ui = window.App.ui || {};

(function registerRenderer(App) {
  const { escapeHtml, formatNumber, formatScore, buildEvaluationMap, buildEvaluationKey } =
    App.shared;

  function createRenderer({ store, analyticsService }) {
    const refs = {
      alternativeForm: document.querySelector("#alternative-form"),
      criterionForm: document.querySelector("#criterion-form"),
      evaluationForm: document.querySelector("#evaluation-form"),
      analyticsForm: document.querySelector("#analytics-form"),
      seedButton: document.querySelector("#seed-btn"),
      resetButton: document.querySelector("#reset-btn"),
      alternativeSubmitButton: document.querySelector("#alternative-submit-btn"),
      alternativeCancelButton: document.querySelector("#alternative-cancel-btn"),
      criterionSubmitButton: document.querySelector("#criterion-submit-btn"),
      criterionCancelButton: document.querySelector("#criterion-cancel-btn"),
      alternativeList: document.querySelector("#alternatives-list"),
      criteriaList: document.querySelector("#criteria-list"),
      evaluationAlternative: document.querySelector("#evaluation-alternative"),
      evaluationCriterion: document.querySelector("#evaluation-criterion"),
      analyticsStrategy: document.querySelector("#analytics-strategy"),
      scoresWrapper: document.querySelector("#scores-table-wrapper"),
      matrixWrapper: document.querySelector("#matrix-wrapper"),
      analyticsFeedback: document.querySelector("#analytics-feedback"),
      analyticsResults: document.querySelector("#analytics-results"),
      analyticsStatusBadge: document.querySelector("#analytics-status-badge"),
      altCount: document.querySelector("#alt-count"),
      criteriaCount: document.querySelector("#criteria-count"),
      scoresCount: document.querySelector("#scores-count"),
      weightsSum: document.querySelector("#weights-sum"),
    };

    function bindEvents(handlers) {
      refs.alternativeForm.addEventListener("submit", handlers.onAlternativeSubmit);
      refs.criterionForm.addEventListener("submit", handlers.onCriterionSubmit);
      refs.evaluationForm.addEventListener("submit", handlers.onEvaluationSubmit);
      refs.analyticsForm.addEventListener("submit", handlers.onAnalyticsSubmit);
      refs.seedButton.addEventListener("click", handlers.onSeed);
      refs.resetButton.addEventListener("click", handlers.onReset);
      refs.alternativeCancelButton.addEventListener("click", handlers.onAlternativeCancel);
      refs.criterionCancelButton.addEventListener("click", handlers.onCriterionCancel);
      document.addEventListener("click", handlers.onActionClick);
    }

    function render() {
      renderStats();
      renderAlternatives();
      renderCriteria();
      renderSelects();
      renderScoresTable();
      renderMatrix();
      renderAnalytics();
    }

    function renderStats() {
      const { state } = store;
      refs.altCount.textContent = state.alternatives.length;
      refs.criteriaCount.textContent = state.criteria.length;
      refs.scoresCount.textContent = state.evaluations.length;
      refs.weightsSum.textContent = formatNumber(analyticsService.getWeightSum(state.criteria));
    }

    function renderAlternatives() {
      const { state } = store;

      if (!state.alternatives.length) {
        refs.alternativeList.innerHTML = emptyMessage("Підрядники ще не додані.");
        return;
      }

      refs.alternativeList.innerHTML = state.alternatives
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
      const { state } = store;

      if (!state.criteria.length) {
        refs.criteriaList.innerHTML = emptyMessage("Критерії ще не додані.");
        return;
      }

      refs.criteriaList.innerHTML = state.criteria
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
      const { state } = store;

      refs.evaluationAlternative.innerHTML = buildOptions(
        state.alternatives,
        "Оберіть підрядника",
        (item) => item.name,
      );
      refs.evaluationCriterion.innerHTML = buildOptions(
        state.criteria,
        "Оберіть критерій",
        (item) => `${item.name} (${item.type}, w=${formatNumber(item.weight)})`,
      );
      refs.analyticsStrategy.innerHTML = analyticsService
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
      const { state } = store;

      if (!state.evaluations.length) {
        refs.scoresWrapper.innerHTML = emptyMessage("Оцінки ще не внесені.");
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

      refs.scoresWrapper.innerHTML = `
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
      const { state } = store;

      if (!state.alternatives.length || !state.criteria.length) {
        refs.matrixWrapper.innerHTML = emptyMessage(
          "Для побудови матриці потрібні підрядники і критерії.",
        );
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

      refs.matrixWrapper.innerHTML = `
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
      const { state } = store;
      const strategy = analyticsService.getStrategy(state.analyticsStrategy);
      const analytics = analyticsService.buildAnalyticsViewModel(state);

      refs.analyticsStatusBadge.textContent = strategy.label;

      if (analytics.status === "empty") {
        refs.analyticsFeedback.innerHTML = analyticsInfoCard(
          "Щоб оцінити альтернативи, додайте хоча б одного підрядника та один критерій.",
          strategy,
          state.criteria,
        );
        refs.analyticsResults.innerHTML = emptyMessage(
          "Аналітика стане доступною після заповнення базових сутностей.",
        );
        return;
      }

      if (analytics.status === "invalid-weights") {
        refs.analyticsFeedback.innerHTML = analyticsInfoCard(
          "Сума ваг критеріїв дорівнює 0. Вкажіть хоча б одну вагу більше нуля.",
          strategy,
          state.criteria,
        );
        refs.analyticsResults.innerHTML = emptyMessage(
          "Оцінювання неможливе без ненульових ваг.",
        );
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

        refs.analyticsFeedback.innerHTML = analyticsInfoCard(
          `Матриця оцінювання ще не повна. Відсутні ${analytics.missing.length} оцінок.<br>${preview}`,
          strategy,
          state.criteria,
        );
        refs.analyticsResults.innerHTML = emptyMessage(
          "Заповніть усі комірки матриці, щоб отримати рейтинг альтернатив.",
        );
        return;
      }

      const best = analytics.results[0];
      refs.analyticsFeedback.innerHTML = `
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

      refs.analyticsResults.innerHTML = `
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

    function fillAlternativeForm(alternative) {
      refs.alternativeForm.elements.id.value = String(alternative.id);
      refs.alternativeForm.elements.name.value = alternative.name;
      refs.alternativeForm.elements.description.value = alternative.description || "";
      refs.alternativeSubmitButton.textContent = "Зберегти зміни";
      refs.alternativeCancelButton.classList.remove("hidden");
      refs.alternativeForm.scrollIntoView({ behavior: "smooth", block: "center" });
    }

    function fillCriterionForm(criterion) {
      refs.criterionForm.elements.id.value = String(criterion.id);
      refs.criterionForm.elements.name.value = criterion.name;
      refs.criterionForm.elements.type.value = criterion.type;
      refs.criterionForm.elements.weight.value = String(criterion.weight);
      refs.criterionForm.elements.description.value = criterion.description || "";
      refs.criterionSubmitButton.textContent = "Зберегти зміни";
      refs.criterionCancelButton.classList.remove("hidden");
      refs.criterionForm.scrollIntoView({ behavior: "smooth", block: "center" });
    }

    function resetAlternativeForm() {
      refs.alternativeForm.reset();
      refs.alternativeForm.elements.id.value = "";
      refs.alternativeSubmitButton.textContent = "Додати підрядника";
      refs.alternativeCancelButton.classList.add("hidden");
    }

    function resetCriterionForm() {
      refs.criterionForm.reset();
      refs.criterionForm.elements.id.value = "";
      refs.criterionForm.elements.weight.value = "0.5";
      refs.criterionSubmitButton.textContent = "Додати критерій";
      refs.criterionCancelButton.classList.add("hidden");
    }

    return {
      refs,
      bindEvents,
      render,
      fillAlternativeForm,
      fillCriterionForm,
      resetAlternativeForm,
      resetCriterionForm,
    };
  }

  function buildOptions(items, placeholder, getLabel) {
    const options = [`<option value="">${escapeHtml(placeholder)}</option>`];

    for (const item of items) {
      options.push(`<option value="${item.id}">${escapeHtml(getLabel(item))}</option>`);
    }

    return options.join("");
  }

  function emptyMessage(message) {
    return `<div class="empty-message"><p>${escapeHtml(message)}</p></div>`;
  }

  function analyticsInfoCard(message, strategy, criteria) {
    return `
      <div class="analytics-summary-card">
        <div>
          <p class="section-kicker">Обрана стратегія</p>
          <h3>${escapeHtml(strategy.label)}</h3>
          <p class="entity-meta">${escapeHtml(strategy.description)}</p>
        </div>
        <div class="summary-metrics">
          <span class="pill">${escapeHtml(strategy.formula)}</span>
          <span class="pill">Σ ваг = ${formatNumber(criteria.reduce((sum, item) => sum + item.weight, 0))}</span>
        </div>
        <p class="analytics-lead">${message}</p>
      </div>
    `;
  }

  App.ui.createRenderer = createRenderer;
})(window.App);
