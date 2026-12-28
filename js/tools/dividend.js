/**
 * 工具 7：真实年化与股息税后测算
 * 子标签 A：真实收益率 / CAGR 复合年化 / 亏损回本涨幅与盈利安全垫
 * 子标签 B：港美股 / 港股通 / A股 股息预扣税后现金流测算（含实时币种汇率换算）
 */
(function (root) {
  const KB = (root.KBTools = root.KBTools || {});
  const U = KB.utils;
  const F = KB.finance;

  const state = {
    tab: "roi", // roi | div
    roi: {
      currency: "USD",
      convertTo: "CNY",
      cost: 10000,
      value: 12800,
      extraIncome: 320,
      fees: 25,
      days: 420
    },
    div: {
      currency: "USD",
      convertTo: "CNY",
      holdingValue: 50000,
      yieldPct: 4.5,
      taxPct: 10, // 美股 W-8BEN 非居民常见 10%
      feePerYear: 10,
      freq: 4
    }
  };

  function el(id) {
    return document.getElementById(id);
  }

  function syncTabs() {
    el("x_tabRoi").classList.toggle("active", state.tab === "roi");
    el("x_tabDiv").classList.toggle("active", state.tab === "div");
    el("x_paneRoi").classList.toggle("active", state.tab === "roi");
    el("x_paneDiv").classList.toggle("active", state.tab === "div");
  }

  function renderRoi() {
    const s = state.roi;
    const cur = s.currency;
    const sym = U.getCurrencyMeta(cur).symbol;
    document.querySelectorAll(".xr-cur-sym").forEach(function (n) { n.textContent = sym; });

    const r = F.calcRoi(s);
    const showFx = cur !== s.convertTo;
    const fxRate = KB.fx.getRate(cur, s.convertTo);

    el("xr_profit").textContent = U.formatMoney(r.profit, cur, { signed: true });
    el("xr_profitSub").textContent = showFx
      ? "≈ " + U.formatMoney(r.profit * fxRate, s.convertTo, { signed: true }) + " " + s.convertTo
      : "扣除费用 " + U.formatMoney(r.fees, cur) + " 后净收益";

    el("xr_cagr").textContent = U.formatPct(r.cagrPct, 2);
    el("xr_cagrSub").textContent =
      "总回报 " + U.formatPct(r.totalReturnPct, 2) + " · 简单年化 " + U.formatPct(r.simpleAnnualPct, 2);

    el("xr_netEnd").textContent = U.formatMoney(r.netEnd, cur);
    el("xr_netEndSub").textContent = showFx
      ? "≈ " + U.formatMoney(r.netEnd * fxRate, s.convertTo)
      : "含分红/返现";

    el("xr_rule72").textContent = r.rule72Years ? r.rule72Years.toFixed(1) + " 年" : "—";
    el("xr_rule72Sub").textContent = r.rule72Years ? "按当前 CAGR 翻倍所需" : "需正收益";

    if (r.profit < 0) {
      el("xr_breakLabel").textContent = "回本所需涨幅";
      el("xr_breakVal").textContent = "+" + U.formatPct(r.recoverGainPct, 2);
      el("xr_breakVal").className = "kpi-value is-danger";
      el("xr_breakSub").textContent = "需再赚 " + U.formatMoney(Math.abs(r.profit), cur);
    } else {
      el("xr_breakLabel").textContent = "盈利安全垫";
      el("xr_breakVal").textContent = "-" + U.formatPct(r.maxDrawdownToEvenPct, 2);
      el("xr_breakVal").className = "kpi-value is-success";
      el("xr_breakSub").textContent = "最大回撤不亏本幅度";
    }

    el("xr_simpleAnnual").textContent = U.formatPct(r.simpleAnnualPct, 2);
    el("xr_daysSub").textContent = "持有 " + r.days + " 天（约 " + (r.days / 365).toFixed(2) + " 年）";

    // 常见亏损回本对照表
    const drawdowns = [10, 20, 30, 40, 50, 70];
    el("xr_drawdownBody").innerHTML = drawdowns
      .map(function (dd) {
        const gain = (dd / (100 - dd)) * 100;
        return (
          "<tr>" +
          '<td style="color:var(--danger)">-' + dd + "%</td>" +
          '<td style="color:var(--success)"><strong>+' + gain.toFixed(1) + "%</strong></td>" +
          "<td>" + (100 / (100 - dd)).toFixed(2) + "×</td>" +
          "</tr>"
        );
      })
      .join("");
  }

  function renderDiv() {
    const s = state.div;
    const cur = s.currency;
    const sym = U.getCurrencyMeta(cur).symbol;
    document.querySelectorAll(".xd-cur-sym").forEach(function (n) { n.textContent = sym; });

    const r = F.calcDividend(s);
    const showFx = cur !== s.convertTo;
    const fxRate = KB.fx.getRate(cur, s.convertTo);

    el("xd_annualNet").textContent = U.formatMoney(r.annualNet, cur);
    el("xd_annualNetFx").textContent = showFx
      ? "≈ " + U.formatMoney(r.annualNet * fxRate, s.convertTo) + " / 年"
      : "税后实际年度股息现金流";

    el("xd_afterTaxYield").textContent = U.formatPct(r.afterTaxYieldPct, 2);
    el("xd_afterTaxSub").textContent =
      "税前 " + U.formatPct(s.yieldPct, 2) + " · 预扣税 " + U.formatRate(s.taxPct, 2) + "%";

    el("xd_monthlyNet").textContent = U.formatMoney(r.monthlyEquivalent, cur);
    el("xd_monthlyFx").textContent = showFx
      ? "≈ " + U.formatMoney(r.monthlyEquivalent * fxRate, s.convertTo) + " / 月"
      : "折合每月被动现金流";

    el("xd_perPayout").textContent = U.formatMoney(r.perPayoutNet, cur);
    el("xd_freqSub").textContent = "每年派息 " + s.freq + " 次";

    el("xd_annualGross").textContent = U.formatMoney(r.annualGross, cur);
    el("xd_taxSub").textContent = "预扣税 -" + U.formatMoney(r.annualTax, cur);

    el("xd_totalDrag").textContent = U.formatMoney(r.annualTax + s.feePerYear, cur);
    el("xd_feeSub").textContent = "税负 + 手续费合计损耗";

    // 股息构成条
    const denom = Math.max(0.0001, r.annualGross);
    el("xd_segNet").style.width = Math.max(0, (r.annualNet / denom) * 100).toFixed(1) + "%";
    el("xd_segTax").style.width = Math.max(0, (r.annualTax / denom) * 100).toFixed(1) + "%";
    el("xd_segFee").style.width = Math.max(0, (Math.min(s.feePerYear, r.annualGross) / denom) * 100).toFixed(1) + "%";

    el("xd_legNet").textContent = "到手净股息 " + U.formatMoney(r.annualNet, cur);
    el("xd_legTax").textContent = "预扣股息税 " + U.formatMoney(r.annualTax, cur);
    el("xd_legFee").textContent = "平台/托管费 " + U.formatMoney(s.feePerYear, cur);
  }

  function render() {
    syncTabs();
    renderRoi();
    renderDiv();
  }

  function init() {
    U.populateCurrencySelect(el("xr_currency"), state.roi.currency, true);
    U.populateCurrencySelect(el("xr_convertTo"), state.roi.convertTo, false);
    U.populateCurrencySelect(el("xd_currency"), state.div.currency, true);
    U.populateCurrencySelect(el("xd_convertTo"), state.div.convertTo, false);

    el("x_tabRoi").addEventListener("click", function () { state.tab = "roi"; render(); });
    el("x_tabDiv").addEventListener("click", function () { state.tab = "div"; render(); });

    // ROI 绑定
    el("xr_cost").value = state.roi.cost;
    el("xr_value").value = state.roi.value;
    el("xr_extraIncome").value = state.roi.extraIncome;
    el("xr_fees").value = state.roi.fees;
    el("xr_days").value = state.roi.days;

    el("xr_currency").addEventListener("change", function (e) { state.roi.currency = e.target.value; renderRoi(); });
    el("xr_convertTo").addEventListener("change", function (e) { state.roi.convertTo = e.target.value; renderRoi(); });
    ["cost", "value", "extraIncome", "fees", "days"].forEach(function (k) {
      el("xr_" + k).addEventListener("input", function (e) {
        state.roi[k] = Math.max(k === "days" || k === "cost" ? 1 : 0, U.parseNum(e.target.value, 0));
        renderRoi();
      });
    });

    // 股息绑定
    el("xd_holdingValue").value = state.div.holdingValue;
    el("xd_yieldPct").value = state.div.yieldPct;
    el("xd_taxPct").value = state.div.taxPct;
    el("xd_feePerYear").value = state.div.feePerYear;
    el("xd_freq").value = String(state.div.freq);

    el("xd_currency").addEventListener("change", function (e) { state.div.currency = e.target.value; renderDiv(); });
    el("xd_convertTo").addEventListener("change", function (e) { state.div.convertTo = e.target.value; renderDiv(); });
    el("xd_freq").addEventListener("change", function (e) { state.div.freq = Number(e.target.value); renderDiv(); });
    ["holdingValue", "yieldPct", "taxPct", "feePerYear"].forEach(function (k) {
      el("xd_" + k).addEventListener("input", function (e) {
        state.div[k] = Math.max(0, U.parseNum(e.target.value, 0));
        renderDiv();
      });
    });

    document.querySelectorAll("[data-tax-preset]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.div.taxPct = Number(btn.getAttribute("data-tax-preset"));
        el("xd_taxPct").value = state.div.taxPct;
        renderDiv();
      });
    });

    KB.fx.subscribe(render);
    render();
  }

  KB.tools = KB.tools || {};
  KB.tools.dividend = {
    init: init,
    render: render
  };
})(window);
