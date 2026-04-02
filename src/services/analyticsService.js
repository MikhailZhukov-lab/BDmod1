window.App = window.App || {};
window.App.services = window.App.services || {};

(function registerAnalyticsService(App) {
  const { clamp, buildEvaluationKey, buildEvaluationMap } = App.shared;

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
        "Підсумовує внесок кожного критерію з урахуванням його ваги.",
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
        "Сильніше штрафує слабкі місця, бо низьке значення зменшує весь добуток.",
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
      this.defaultStrategy =
        this.strategies.get(defaultStrategyId) || strategies[0];
    }

    getStrategies() {
      return Array.from(this.strategies.values());
    }

    resolve(strategyId) {
      return this.strategies.get(strategyId) || this.defaultStrategy;
    }

    evaluate(strategyId, entries) {
      return this.resolve(strategyId).evaluate(entries);
    }
  }

  function createAnalyticsService(defaultStrategyId) {
    const context = new DecisionAnalysisContext(
      [
        new AdditiveStrategy(),
        new MultiplicativeStrategy(),
        new CautiousStrategy(),
      ],
      defaultStrategyId,
    );

    function resolveStrategyId(strategyId) {
      return context.resolve(String(strategyId || defaultStrategyId)).id;
    }

    function getWeightSum(criteria) {
      return criteria.reduce((sum, criterion) => sum + criterion.weight, 0);
    }

    function buildAnalyticsViewModel(state) {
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

      const strategyId = resolveStrategyId(state.analyticsStrategy);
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
            score: context.evaluate(strategyId, entries),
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

    return {
      getStrategies() {
        return context.getStrategies();
      },

      getStrategy(strategyId) {
        return context.resolve(strategyId);
      },

      resolveStrategyId,
      getWeightSum,
      buildAnalyticsViewModel,
    };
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

  App.services.createAnalyticsService = createAnalyticsService;
})(window.App);
