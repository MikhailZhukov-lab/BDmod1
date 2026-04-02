window.App = window.App || {};

(function bootstrap(App) {
  const { API_STATE_URL, DEFAULT_STRATEGY, seedState } = App.data.config;
  const analyticsService = App.services.createAnalyticsService(DEFAULT_STRATEGY);
  const store = App.data.createStore(DEFAULT_STRATEGY);
  const repository = App.data.createStateRepository({
    apiUrl: API_STATE_URL,
    defaultStrategy: DEFAULT_STRATEGY,
    resolveStrategyId: analyticsService.resolveStrategyId,
  });
  const renderer = App.ui.createRenderer({
    store,
    analyticsService,
  });
  const controller = App.controllers.createAppController({
    store,
    repository,
    renderer,
    seedState,
    defaultStrategy: DEFAULT_STRATEGY,
    resolveStrategyId: analyticsService.resolveStrategyId,
  });

  controller.init();
})(window.App);
