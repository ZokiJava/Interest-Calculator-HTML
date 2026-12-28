/**
 * 实时汇率引擎（静态网页直连免 Key API + localStorage 缓存 + 离线兜底 + 自定义汇差支持）
 */
(function (root) {
  const KB = (root.KBTools = root.KBTools || {});

  function getFxConfig() {
    return (root.CALCULATOR_DATA && root.CALCULATOR_DATA.fxConfig) || {};
  }

  const state = {
    rates: {}, // 以 USD = 1 为基准
    updatedAt: null,
    source: "离线默认参考",
    status: "fallback", // live | cache | fallback | loading
    error: null,
    listeners: []
  };

  function initFallback() {
    const cfg = getFxConfig();
    state.rates = Object.assign({ USD: 1 }, cfg.fallbackRates || {
      USD: 1, CNY: 6.7, HKD: 7.78, MOP: 8.01, SGD: 1.29, GBP: 0.75, EUR: 0.87, JPY: 148, AUD: 1.48, CAD: 1.36
    });
    state.source = cfg.fallbackRatesDate || "离线默认参考";
    state.status = "fallback";
    state.updatedAt = null;
  }

  function loadCache() {
    const cfg = getFxConfig();
    if (!cfg.cacheKey) return null;
    try {
      const raw = root.localStorage.getItem(cfg.cacheKey);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && parsed.rates && parsed.rates.CNY && parsed.rates.HKD) {
        return parsed;
      }
    } catch (e) {}
    return null;
  }

  function saveCache(payload) {
    const cfg = getFxConfig();
    if (!cfg.cacheKey) return;
    try {
      root.localStorage.setItem(cfg.cacheKey, JSON.stringify(payload));
    } catch (e) {}
  }

  function notify() {
    state.listeners.forEach(function (fn) {
      try {
        fn(getState());
      } catch (e) {}
    });
  }

  function getState() {
    return {
      rates: Object.assign({}, state.rates),
      updatedAt: state.updatedAt,
      source: state.source,
      status: state.status,
      error: state.error
    };
  }

  function subscribe(fn) {
    if (typeof fn === "function") {
      state.listeners.push(fn);
    }
    return function () {
      state.listeners = state.listeners.filter(function (item) {
        return item !== fn;
      });
    };
  }

  function getRate(from, to) {
    const f = String(from || "USD").toUpperCase();
    const t = String(to || "CNY").toUpperCase();
    if (f === t) return 1;
    const rf = Number(state.rates[f]);
    const rt = Number(state.rates[t]);
    if (!rf || !rt || !Number.isFinite(rf) || !Number.isFinite(rt)) return 1;
    return rt / rf;
  }

  function convert(amount, from, to) {
    const n = Number(amount);
    if (!Number.isFinite(n)) return 0;
    return n * getRate(from, to);
  }

  function fetchWithTimeout(url, timeoutMs) {
    if (typeof AbortController !== "undefined") {
      const controller = new AbortController();
      const timer = setTimeout(function () {
        controller.abort();
      }, timeoutMs);
      return fetch(url, { signal: controller.signal }).finally(function () {
        clearTimeout(timer);
      });
    }
    return fetch(url);
  }

  async function refresh(force) {
    const cfg = getFxConfig();
    const ttl = cfg.ttlMs || 3600000;
    const cached = loadCache();

    if (!force && cached && cached.fetchedAt && Date.now() - cached.fetchedAt < ttl) {
      state.rates = Object.assign({}, state.rates, cached.rates, { USD: 1 });
      state.updatedAt = cached.updatedAt || cached.fetchedAt;
      state.source = cached.source || "本地缓存";
      state.status = "cache";
      state.error = null;
      notify();
      return true;
    }

    state.status = "loading";
    state.error = null;
    notify();

    const endpoints = cfg.endpoints || [];
    for (let i = 0; i < endpoints.length; i++) {
      const ep = endpoints[i];
      try {
        const res = await fetchWithTimeout(ep.url, 6500);
        if (!res.ok) continue;
        const json = await res.json();
        const parsed = ep.parse(json);
        if (parsed && parsed.rates && parsed.rates.CNY && parsed.rates.HKD) {
          const merged = Object.assign({}, state.rates, parsed.rates, { USD: 1 });
          state.rates = merged;
          state.updatedAt = parsed.updatedAt || Date.now();
          state.source = parsed.source || ep.name;
          state.status = "live";
          state.error = null;
          saveCache({
            rates: merged,
            updatedAt: state.updatedAt,
            fetchedAt: Date.now(),
            source: state.source
          });
          notify();
          return true;
        }
      } catch (err) {
        // 尝试下一个备用节点
      }
    }

    // 所有在线接口失败：优先保留已有缓存，否则保留兜底默认汇率
    if (cached && cached.rates) {
      state.rates = Object.assign({}, state.rates, cached.rates, { USD: 1 });
      state.updatedAt = cached.updatedAt || cached.fetchedAt;
      state.source = (cached.source || "缓存汇率") + "（离线缓存）";
      state.status = "cache";
    } else {
      initFallback();
    }
    state.error = "未能获取最新在线汇率，已使用参考汇率";
    notify();
    return false;
  }

  function init() {
    initFallback();
    const cached = loadCache();
    if (cached && cached.rates) {
      state.rates = Object.assign({}, state.rates, cached.rates, { USD: 1 });
      state.updatedAt = cached.updatedAt || cached.fetchedAt;
      state.source = cached.source || "缓存汇率";
      state.status = "cache";
    }
    // 异步静默更新（若缓存过期则立即拉取）
    setTimeout(function () {
      refresh(false);
    }, 60);
  }

  KB.fx = {
    init: init,
    refresh: refresh,
    getRate: getRate,
    convert: convert,
    getState: getState,
    subscribe: subscribe
  };
})(window);
