/**
 * 工具 5：目标反推计算器
 * 支持三种反推模式：每月需投入 / 所需年限 / 所需年化收益率（含 72 法则参考与实时汇率折算）
 */
(function (root) {
  const KB = (root.KBTools = root.KBTools || {});
  const U = KB.utils;
  const F = KB.finance;

  const state = {
    subMode: "monthly", // monthly | years | rate
    currency: "HKD",
    convertTo: "CNY",
    target: 1000000,
    initial: 100000,
    monthly: 5000,
    years: 10,
    annualRate: 6
  };

  function el(id) {
    return document.getElementById(id);
  }

  function syncFieldVisibility() {
    el("g_modeMonthly").classList.toggle("active", state.subMode === "monthly");
    el("g_modeYears").classList.toggle("active", state.subMode === "years");
    el("g_modeRate").classList.toggle("active", state.subMode === "rate");

    el("g_monthlyField").style.display = state.subMode === "monthly" ? "none" : "flex";
    el("g_yearsField").style.display = state.subMode === "years" ? "none" : "flex";
    el("g_rateField").style.display = state.subMode === "rate" ? "none" : "flex";
  }

  function render() {
    syncFieldVisibility();
    const cur = state.currency;
    const sym = U.getCurrencyMeta(cur).symbol;
    document.querySelectorAll(".g-cur-sym").forEach(function (n) {
      n.textContent = sym;
    });

    const showFx = cur !== state.convertTo;
    const fxRate = KB.fx.getRate(cur, state.convertTo);
    const r = F.solveGoal(state);

    const progressPct = state.target > 0 ? Math.min(100, (state.initial / state.target) * 100) : 0;
    el("g_progressFill").style.width = progressPct.toFixed(1) + "%";
    el("g_progressText").textContent = "初始资金已完成目标的 " + progressPct.toFixed(1) + "%";

    if (state.subMode === "monthly") {
      el("g_heroLabel").textContent = "达成目标每月需定投";
      el("g_heroValue").textContent = r.alreadyReached
        ? U.formatMoney(0, cur)
        : U.formatMoney(r.requiredMonthly, cur);
      el("g_heroSub").textContent = r.alreadyReached
        ? "当前本金复利增长已可自然超过目标！"
        : showFx
        ? "≈ " + U.formatMoney(r.requiredMonthly * fxRate, state.convertTo) + " / 月"
        : "约合每日 " + U.formatMoney(r.requiredMonthly / 30, cur);
    } else if (state.subMode === "years") {
      el("g_heroLabel").textContent = "预计达成目标所需时间";
      if (!r.reached) {
        el("g_heroValue").textContent = "超过 100 年";
        el("g_heroSub").textContent = "建议提高每月定投金额或预期收益率";
      } else {
        const y = Math.floor(r.neededMonths / 12);
        const m = r.neededMonths % 12;
        el("g_heroValue").textContent =
          (y > 0 ? y + " 年 " : "") + m + " 个月";
        el("g_heroSub").textContent =
          "共 " + r.neededMonths + " 期" +
          (r.rule72 ? " · 72法则本金翻倍约 " + r.rule72.toFixed(1) + " 年" : "");
      }
    } else {
      el("g_heroLabel").textContent = "达成目标所需年化收益率";
      if (!r.solvable) {
        el("g_heroValue").textContent = "> 200%";
        el("g_heroSub").textContent = "当前条件难以仅靠收益率达成，建议拉长周期或增加本金";
      } else {
        el("g_heroValue").textContent = U.formatPct(Math.max(0, r.requiredRate), 2);
        el("g_heroSub").textContent =
          r.requiredRate <= 0
            ? "仅靠储蓄投入即可达成目标，无需投资收益"
            : r.rule72
            ? "72法则参考：该年化约 " + r.rule72.toFixed(1) + " 年翻倍"
            : "";
      }
    }

    el("g_heroTargetVal").textContent = U.formatMoney(state.target, cur);
    el("g_heroTargetSub").textContent = showFx
      ? "≈ " + U.formatMoney(state.target * fxRate, state.convertTo) + " " + state.convertTo
      : "目标金额";

    el("g_totalInvested").textContent = U.formatMoney(r.totalInvested, cur);
    el("g_totalInvestedSub").textContent = showFx
      ? "≈ " + U.formatMoney(r.totalInvested * fxRate, state.convertTo)
      : "累计投入本金";

    el("g_totalProfit").textContent = U.formatMoney(Math.max(0, r.totalProfit), cur, { signed: true });
    const profitRatio = state.target > 0 ? (Math.max(0, r.totalProfit) / state.target) * 100 : 0;
    el("g_totalProfitSub").textContent = "复利收益占目标 " + profitRatio.toFixed(1) + "%";

    const rule72Rate = state.subMode === "rate" ? r.requiredRate : state.annualRate;
    el("g_rule72").textContent =
      rule72Rate > 0 ? (72 / rule72Rate).toFixed(1) + " 年" : "—";
    el("g_rule72Sub").textContent =
      rule72Rate > 0 ? "按 " + U.formatPct(rule72Rate, 2) + " 估算翻倍周期" : "需正收益";

    // 图表
    const yearly = r.yearly || [];
    if (yearly.length > 0) {
      const labels = ["起点"].concat(yearly.map(function (item) { return item.year + "年"; }));
      KB.charts.renderLineChart("g_chart", {
        labels: labels,
        series: [
          {
            name: "资产增长轨迹",
            values: [state.initial].concat(yearly.map(function (item) { return item.balance; })),
            color: "#2563eb",
            fillAlpha: 0.16,
            width: 2.8
          },
          {
            name: "累计投入",
            values: [state.initial].concat(yearly.map(function (item) { return item.totalInvested; })),
            color: "#94a3b8",
            dashed: true,
            width: 2
          },
          {
            name: "目标金额",
            values: labels.map(function () { return state.target; }),
            color: "#f59e0b",
            dashed: true,
            width: 1.8
          }
        ],
        includeZeroMin: true,
        formatY: function (v) { return U.formatCompactMoney(v, cur); },
        formatTooltipTitle: function (idx, label) { return idx === 0 ? "起点" : "第 " + label; },
        formatTooltipValue: function (val) { return U.formatMoney(val, cur); }
      });
    }
  }

  function init() {
    U.populateCurrencySelect(el("g_currency"), state.currency, true);
    U.populateCurrencySelect(el("g_convertTo"), state.convertTo, false);
    el("g_target").value = state.target;
    el("g_initial").value = state.initial;
    el("g_monthly").value = state.monthly;
    el("g_years").value = state.years;
    el("g_annualRate").value = state.annualRate;

    el("g_modeMonthly").addEventListener("click", function () { state.subMode = "monthly"; render(); });
    el("g_modeYears").addEventListener("click", function () { state.subMode = "years"; render(); });
    el("g_modeRate").addEventListener("click", function () { state.subMode = "rate"; render(); });

    el("g_currency").addEventListener("change", function (e) { state.currency = e.target.value; render(); });
    el("g_convertTo").addEventListener("change", function (e) { state.convertTo = e.target.value; render(); });

    const bind = function (id, key, minV, maxV) {
      el(id).addEventListener("input", function (e) {
        let v = Math.max(minV, U.parseNum(e.target.value, minV));
        if (maxV !== undefined) v = Math.min(maxV, v);
        state[key] = v;
        render();
      });
    };
    bind("g_target", "target", 1);
    bind("g_initial", "initial", 0);
    bind("g_monthly", "monthly", 0);
    bind("g_years", "years", 0.5, 60);
    bind("g_annualRate", "annualRate", -20, 100);

    KB.fx.subscribe(render);
    render();
  }

  KB.tools = KB.tools || {};
  KB.tools.goal = {
    init: init,
    render: render
  };
})(window);
