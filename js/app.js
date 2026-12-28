/**
 * 应用引导模块：主题切换、标签路由、顶部实时汇率条、分享链接、Embed 模式与窗口缩放重绘
 */
(function (root) {
  const KB = (root.KBTools = root.KBTools || {});
  const U = KB.utils;

  const VALID_TOOLS = ["yield", "payconnect", "fx", "bonus", "dca", "goal", "compare", "dividend"];
  const TOOL_SEO = {
    yield: {
      title: "本金收益计算器 — KirinBonus 投资计算工具箱",
      desc: "年化收益率与每日收益率实时双向换算，支持 365/360 基准、单利复利对比曲线、实时汇率折合及明细表 CSV 导出。"
    },
    payconnect: {
      title: "跨境支付通内地银行换港币比价榜 — KirinBonus 投资计算工具箱",
      desc: "实时聚合农行、招行、中行、建行、工行官方外汇牌价，按现汇卖出价排序对比跨境支付通换港币与美元哪家最划算。"
    },
    fx: {
      title: "多币种实时汇率换算与汇差损耗 — KirinBonus 投资计算工具箱",
      desc: "覆盖港币、美元、人民币、澳门元等 10 种常用货币实时换算，支持银行实际成交价点差与电汇手续费损耗测算。"
    },
    bonus: {
      title: "加息券与迎新综合年化计算器 — KirinBonus 投资计算工具箱",
      desc: "精确还原限额限时加息券、迎新现金返现与电汇磨损费后的真实综合年化 APR/APY。"
    },
    dca: {
      title: "定投复利计算器 — KirinBonus 投资计算工具箱",
      desc: "支持周/双周/月定投、管理费扣除、通胀真实购买力折算、4%法则被动收入与敏感性对比。"
    },
    goal: {
      title: "投资目标反推计算器 — KirinBonus 投资计算工具箱",
      desc: "已知目标金额，一键反推每月需定投金额、所需年限或所需年化收益率，含 72 法则翻倍参考。"
    },
    compare: {
      title: "跨币种投资方案对比 — KirinBonus 投资计算工具箱",
      desc: "同时对比港币、美元、人民币等最多 3 个不同期限与返现的理财方案，按实时汇率统一折算选出最优方案。"
    },
    dividend: {
      title: "真实年化与股息税后测算 — KirinBonus 投资计算工具箱",
      desc: "实盘复合年化 CAGR 与亏损回本涨幅计算，以及港股、美股 W-8BEN、港股通股息预扣税后现金流测算。"
    }
  };
  let activeTool = "yield";
  const initialized = {};

  function applyBrand() {
    const cfg = U.getConfig();
    const brand = cfg.brand || {};
    const siteLink = document.getElementById("headerSiteLink");
    if (siteLink && brand.siteUrl) {
      siteLink.href = brand.siteUrl;
      const span = siteLink.querySelector(".btn-label-hide-sm");
      if (span && brand.siteLabel) span.textContent = brand.siteLabel;
    }
    const footerNote = document.getElementById("footerNote");
    if (footerNote && brand.footerNote) {
      footerNote.textContent = brand.footerNote;
    }
  }

  function initTheme() {
    const saved = (function () {
      try { return root.localStorage.getItem("kb_theme"); } catch (e) { return null; }
    })();
    const prefersDark =
      root.matchMedia && root.matchMedia("(prefers-color-scheme: dark)").matches;
    const theme = saved || (prefersDark ? "dark" : "light");
    setTheme(theme, false);

    document.getElementById("themeToggleBtn").addEventListener("click", function () {
      const current = document.documentElement.getAttribute("data-theme") || "light";
      setTheme(current === "dark" ? "light" : "dark", true);
    });
  }

  function setTheme(theme, persist) {
    document.documentElement.setAttribute("data-theme", theme);
    const sun = document.getElementById("iconSun");
    const moon = document.getElementById("iconMoon");
    if (sun && moon) {
      sun.style.display = theme === "dark" ? "block" : "none";
      moon.style.display = theme === "dark" ? "none" : "block";
    }
    if (persist) {
      try { root.localStorage.setItem("kb_theme", theme); } catch (e) {}
    }
    // 重新绘制当前激活工具的 Canvas 图表以适配暗/亮主题颜色
    if (KB.tools && KB.tools[activeTool] && typeof KB.tools[activeTool].render === "function") {
      requestAnimationFrame(function () {
        KB.tools[activeTool].render();
      });
    }
  }

  function updateHeaderTicker() {
    const fxState = KB.fx.getState();
    const dot = document.getElementById("headerFxDot");
    const hkdEl = document.getElementById("tickerHkdCny");
    const usdEl = document.getElementById("tickerUsdCny");
    const usdHkdEl = document.getElementById("tickerUsdHkd");

    if (dot) {
      dot.className = "fx-dot";
      if (fxState.status === "live") dot.classList.add("is-live");
      else if (fxState.status === "cache") dot.classList.add("is-cache");
      else if (fxState.status === "fallback") dot.classList.add("is-fallback");
    }
    if (hkdEl) hkdEl.textContent = "1 HKD ≈ " + U.formatFxRate(KB.fx.getRate("HKD", "CNY")) + " CNY";
    if (usdEl) usdEl.textContent = "1 USD ≈ " + U.formatFxRate(KB.fx.getRate("USD", "CNY")) + " CNY";
    if (usdHkdEl) usdHkdEl.textContent = "1 USD ≈ " + U.formatFxRate(KB.fx.getRate("USD", "HKD")) + " HKD";
  }

  function switchTool(toolId, queryParams, pushUrl) {
    if (VALID_TOOLS.indexOf(toolId) === -1) toolId = "yield";
    activeTool = toolId;

    document.querySelectorAll(".tool-tab").forEach(function (btn) {
      const isAct = btn.getAttribute("data-tool") === toolId;
      btn.classList.toggle("active", isAct);
      btn.setAttribute("aria-selected", isAct ? "true" : "false");
    });

    document.querySelectorAll(".tool-panel").forEach(function (panel) {
      panel.classList.toggle("active", panel.id === "panel-" + toolId);
    });

    // 懒初始化并在显示后重绘图表（避免隐藏容器宽高为 0）
    if (!initialized[toolId] && KB.tools[toolId]) {
      initialized[toolId] = true;
      KB.tools[toolId].init(queryParams || {});
    } else if (KB.tools[toolId] && typeof KB.tools[toolId].render === "function") {
      requestAnimationFrame(function () {
        KB.tools[toolId].render();
      });
    }

    if (pushUrl) {
      U.updateQueryParams({ tool: toolId });
    }

    const seo = TOOL_SEO[toolId];
    if (seo) {
      document.title = seo.title;
      const descMeta = document.querySelector('meta[name="description"]');
      if (descMeta) descMeta.setAttribute("content", seo.desc);
    }
  }

  function initShareButton() {
    const btn = document.getElementById("shareLinkBtn");
    if (!btn) return;
    btn.addEventListener("click", function () {
      try {
        const url = new URL(window.location.href);
        url.search = "";
        url.searchParams.set("tool", activeTool);
        const mod = KB.tools[activeTool];
        if (mod && typeof mod.getShareParams === "function") {
          const params = mod.getShareParams();
          Object.keys(params).forEach(function (k) {
            url.searchParams.set(k, String(params[k]));
          });
        }
        U.copyText(url.toString(), "已复制当前测算直达链接，可分享或外链引用");
      } catch (e) {
        U.copyText(window.location.href, "已复制当前页面链接");
      }
    });
  }

  function boot() {
    const params = U.readQueryParams();
    if (params.embed === "1" || params.embed === "true") {
      document.body.classList.add("is-embed");
    }

    applyBrand();
    initTheme();
    initShareButton();

    // 初始化 FX 引擎并订阅顶部行情条
    KB.fx.subscribe(updateHeaderTicker);
    KB.fx.init();
    updateHeaderTicker();

    // 顶部汇率条点击直达汇率工具
    const ticker = document.getElementById("headerFxTicker");
    if (ticker) {
      ticker.addEventListener("click", function () {
        switchTool("fx", {}, true);
      });
    }

    // 绑定导航按钮 & 页脚快捷按钮
    document.querySelectorAll("[data-tool]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        switchTool(btn.getAttribute("data-tool"), {}, true);
        if (window.scrollY > 180) {
          window.scrollTo({ top: 0, behavior: "smooth" });
        }
      });
    });

    // 激活初始工具
    const initialTool = params.tool && VALID_TOOLS.indexOf(params.tool) !== -1
      ? params.tool
      : "yield";
    switchTool(initialTool, params, false);

    // 防抖 Resize 重绘图表
    let resizeTimer = null;
    window.addEventListener("resize", function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () {
        const mod = KB.tools[activeTool];
        if (mod && typeof mod.render === "function") {
          mod.render();
        }
      }, 120);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})(window);
