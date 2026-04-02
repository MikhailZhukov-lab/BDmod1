window.App = window.App || {};
window.App.shared = window.App.shared || {};

(function registerSharedUtils(App) {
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

  function buildEvaluationKey(alternativeId, criterionId) {
    return `${alternativeId}:${criterionId}`;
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

  function nextId(items) {
    return items.length ? Math.max(...items.map((item) => item.id)) + 1 : 1;
  }

  App.shared.clamp = clamp;
  App.shared.escapeHtml = escapeHtml;
  App.shared.formatNumber = formatNumber;
  App.shared.formatScore = formatScore;
  App.shared.buildEvaluationKey = buildEvaluationKey;
  App.shared.buildEvaluationMap = buildEvaluationMap;
  App.shared.nextId = nextId;
})(window.App);
