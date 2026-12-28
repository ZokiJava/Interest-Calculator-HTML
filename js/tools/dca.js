/**
 * 工具 4：定投复利计算器 (DCA)
 * 支持初始本金、每周/双周/每月定投、管理费损耗、通胀折算真实购买力、敏感性对比与 CSV 导出
 */
(function (root) {
  const KB = (root.KBTools = root.KBTools || {});
  const U = KB.utils;
  const F = KB.finance;

  const state = {
    currency: "USD",
    convertTo: "CNY",
    initial: 10000,
    contribution: 500,
    periodsPerYear: 12,
    years: 15,
    annualRate: 8,
    feeRate: 0.1,
    inflationRate: 2.5,
    lastYearly: []
  };

  function el(id) {
    return document.getElementById(id);
  }

  function render() {
    const cur = state.currency;
    const sym = U.getCurrencyMeta(cur).symbol;
    document.querySelectorAll(".d-cur-sym").forEach(function (n) {
      n.textContent = sym;
    });

    const r = F.calcDca(state);
    state.lastYearly = r.yearly;
    const showFx = cur !== state.convertTo;
    const fxRate = KB.fx.getRate(cur, state.convertTo);

    el("d_balance").textContent = U.formatMoney(r.balance, cur);
    el("d_balanceFx").textContent = showFx
      ? "≈ " + U.formatMoney(r.balance * fxRate, state.convertTo) + " " + state.convertTo
      : "扣除费率后净年化 " + U.formatPct(r.netAnnualRate, 2);

    el("d_totalProfit").textContent = U.formatMoney(r.totalProfit, cur, { signed: true });
    el("d_returnPct").textContent =
      "总回报 " + U.formatPct(r.totalReturnPct, 1) + " · 收益占比 " + U.formatPct(r.profitSharePct, 1);

    el("d_totalInvested").textContent = U.formatMoney(r.totalInvested, cur);
    el("d_periodsSub").textContent = "累计投入 " + r.totalPeriods + " 期";

    el("d_realBalance").textContent = U.formatMoney(r.realBalance, cur);
    el("d_realBalanceSub").textContent = "按 " + U.formatRate(state.inflationRate, 2) + "% 年通胀折算";

    el("d_annualPassive").textContent = U.formatMoney(r.balance * 0.04, cur);
    el("d_monthlyPassive").textContent = "4%法则 ≈ " + U.formatMoney((r.balance * 0.04) / 12, cur) + "/月";

    // 图表
    const labels = ["0年"].concat(
      r.yearly.map(function (y) {
        return y.year + "年";
      })
    );
    const series = [
      {
        name: "期末总资产（名义）",
        values: [state.initial].concat(r.yearly.map(function (y) { return y.balance; })),
        color: "#2563eb",
        fillAlpha: 0.16,
        width: 2.8
      },
      {
        name: "累计投入本金",
        values: [state.initial].concat(r.yearly.map(function (y) { return y.totalInvested; })),
        color: "#94a3b8",
        fillAlpha: 0.08,
        dashed: true,
        width: 2
      }
    ];
    if (state.inflationRate > 0) {
      series.splice(1, 0, {
        name: "真实购买力（扣通胀）",
        values: [state.initial].concat(r.yearly.map(function (y) { return y.realValue; })),
        color: "#10b981",
        width: 2.2
      });
    }

    KB.charts.renderLineChart("d_chart", {
      labels: labels,
      series: series,
      includeZeroMin: true,
      formatY: function (v) {
        return U.formatCompactMoney(v, cur);
      },
      formatTooltipTitle: function (idx, label) {
        return "第 " + label;
      },
      formatTooltipValue: function (val) {
        return U.formatMoney(val, cur) + (showFx ? " (≈" + U.formatMoney(val * fxRate, state.convertTo) + ")" : "");
      }
    });

    // 收益率敏感性对比
    const deltas = [-3, -1, 0, 2, 4];
    el("d_sensitivityBody").innerHTML = deltas
      .map(function (delta) {
        const rate = Math.max(-10, state.annualRate + delta);
        const sim = F.calcDca(Object.assign({}, state, { annualRate: rate }));
        return (
          '<tr class="' + (delta === 0 ? "is-highlight" : "") + '">' +
          "<td>" + U.formatPct(rate, 1) + (delta === 0 ? "（当前）" : "") + "</td>" +
          "<td>" + U.escapeHtml(U.formatMoney(sim.totalProfit, cur, { signed: true })) + "</td>" +
          "<td><strong>" + U.escapeHtml(U.formatMoney(sim.balance, cur)) + "</strong></td>" +
          (showFx ? "<td>" + U.escapeHtml(U.formatMoney(sim.balance * fxRate, state.convertTo)) + "</td>" : "") +
          "</tr>"
        );
      })
      .join("");
    el("d_sensFxTh").style.display = showFx ? "" : "none";
    el("d_sensFxTh").textContent = "折合 " + state.convertTo;

    // 年度明细表
    el("d_detailBody").innerHTML = r.yearly
      .map(function (y) {
        return (
          "<tr>" +
          "<td>第 " + y.year + " 年</td>" +
          "<td>" + U.escapeHtml(U.formatMoney(y.totalInvested, cur)) + "</td>" +
          '<td style="color:var(--success)">' + U.escapeHtml(U.formatMoney(y.yearProfit, cur, { signed: true })) + "</td>" +
          '<td style="color:var(--primary)">' + U.escapeHtml(U.formatMoney(y.totalProfit, cur, { signed: true })) + "</td>" +
          "<td><strong>" + U.escapeHtml(U.formatMoney(y.balance, cur)) + "</strong></td>" +
          "</tr>"
        );
      })
      .join("");
  }

  function init() {
    U.populateCurrencySelect(el("d_currency"), state.currency, true);
    U.populateCurrencySelect(el("d_convertTo"), state.convertTo, false);
    el("d_initial").value = state.initial;
    el("d_contribution").value = state.contribution;
    el("d_freq").value = String(state.periodsPerYear);
    el("d_years").value = state.years;
    el("d_annualRate").value = state.annualRate;
    el("d_feeRate").value = state.feeRate;
    el("d_inflationRate").value = state.inflationRate;

    const bind = function (id, key, minV, maxV) {
      el(id).addEventListener("input", function (e) {
        let v = Math.max(minV, U.parseNum(e.target.value, minV));
        if (maxV !== undefined) v = Math.min(maxV, v);
        state[key] = v;
        render();
      });
    };

    el("d_currency").addEventListener("change", function (e) { state.currency = e.target.value; render(); });
    el("d_convertTo").addEventListener("change", function (e) { state.convertTo = e.target.value; render(); });
    el("d_freq").addEventListener("change", function (e) { state.periodsPerYear = Number(e.target.value); render(); });
    bind("d_initial", "initial", 0);
    bind("d_contribution", "contribution", 0);
    bind("d_years", "years", 1, 60);
    bind("d_annualRate", "annualRate", -20, 100);
    bind("d_feeRate", "feeRate", 0, 10);
    bind("d_inflationRate", "inflationRate", 0, 30);

    el("d_exportCsv").addEventListener("click", function () {
      const headers = ["年份", "累计投入(" + state.currency + ")", "当年收益", "累计收益", "期末总资产", "通胀折算真实值"];
      const rows = state.lastYearly.map(function (y) {
        return [y.year, y.totalInvested.toFixed(2), y.yearProfit.toFixed(2), y.totalProfit.toFixed(2), y.balance.toFixed(2), y.realValue.toFixed(2)];
      });
      U.exportCsv("定投复利明细_" + state.currency + "_" + state.years + "年.csv", headers, rows);
    });

    KB.fx.subscribe(render);
    render();
  }

  KB.tools = KB.tools || {};
  KB.tools.dca = {
    init: init,
    render: render
  };
})(window);
