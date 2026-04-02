window.App = window.App || {};
window.App.controllers = window.App.controllers || {};

(function registerAppController(App) {
  function createAppController({
    store,
    repository,
    renderer,
    seedState,
    defaultStrategy,
    resolveStrategyId,
  }) {
    let saveQueue = Promise.resolve();

    renderer.bindEvents({
      onAlternativeSubmit: handleAlternativeSubmit,
      onCriterionSubmit: handleCriterionSubmit,
      onEvaluationSubmit: handleEvaluationSubmit,
      onAnalyticsSubmit: handleAnalyticsSubmit,
      onSeed: handleSeed,
      onReset: handleReset,
      onAlternativeCancel: renderer.resetAlternativeForm,
      onCriterionCancel: renderer.resetCriterionForm,
      onActionClick: handleActionClick,
    });

    return {
      init,
    };

    async function init() {
      try {
        store.replace(await repository.fetchState());
      } catch (error) {
        console.error("Не вдалося завантажити стан з SQLite:", error);
        store.replace(structuredClone(seedState));

        try {
          await repository.persistStateSnapshot(store.serialize());
        } catch (persistError) {
          console.error("Не вдалося ініціалізувати SQLite тестовими даними:", persistError);
        }
      }

      renderer.render();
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

      store.addOrUpdateAlternative({
        id,
        name,
        description,
        createdAt: new Date().toLocaleString("uk-UA"),
      });

      renderer.resetAlternativeForm();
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

      store.addOrUpdateCriterion({
        id,
        name,
        type,
        weight,
        description,
      });

      renderer.resetCriterionForm();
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

      store.addOrUpdateEvaluation({
        alternativeId,
        criterionId,
        value,
      });

      event.currentTarget.reset();
      await commitState();
    }

    async function handleAnalyticsSubmit(event) {
      event.preventDefault();
      const formData = new FormData(event.currentTarget);
      store.setAnalyticsStrategy(resolveStrategyId(formData.get("strategy")));
      await commitState();
    }

    async function handleSeed() {
      store.replace(structuredClone(seedState));
      await commitState();
    }

    async function handleReset() {
      const shouldReset = window.confirm(
        "Очистити всі підрядники, критерії та оцінки?",
      );

      if (!shouldReset) {
        return;
      }

      store.clear();
      store.setAnalyticsStrategy(defaultStrategy);
      await commitState();
    }

    async function handleActionClick(event) {
      const button = event.target.closest("button[data-action]");

      if (!button) {
        return;
      }

      const action = button.dataset.action;

      if (action === "delete-alternative") {
        store.removeAlternative(Number(button.dataset.id));
        await commitState();
        return;
      }

      if (action === "edit-alternative") {
        const alternative = store.state.alternatives.find(
          (item) => item.id === Number(button.dataset.id),
        );

        if (alternative) {
          renderer.fillAlternativeForm(alternative);
        }
        return;
      }

      if (action === "delete-criterion") {
        store.removeCriterion(Number(button.dataset.id));
        await commitState();
        return;
      }

      if (action === "edit-criterion") {
        const criterion = store.state.criteria.find(
          (item) => item.id === Number(button.dataset.id),
        );

        if (criterion) {
          renderer.fillCriterionForm(criterion);
        }
        return;
      }

      if (action === "delete-score") {
        store.removeEvaluation(
          Number(button.dataset.alt),
          Number(button.dataset.criterion),
        );
        await commitState();
      }
    }

    async function commitState() {
      renderer.render();

      try {
        const persistedState = await queuePersist();
        store.replace(persistedState);
        renderer.render();
      } catch (error) {
        console.error("Не вдалося зберегти стан у SQLite:", error);
        window.alert(
          "Не вдалося зберегти зміни у SQLite. Перевірте, чи запущений локальний сервер.",
        );
      }
    }

    function queuePersist() {
      const snapshot = store.serialize();
      saveQueue = saveQueue
        .catch(() => undefined)
        .then(() => repository.persistStateSnapshot(snapshot));
      return saveQueue;
    }
  }

  App.controllers.createAppController = createAppController;
})(window.App);
