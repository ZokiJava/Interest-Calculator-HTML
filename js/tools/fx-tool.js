/**
 * 工具 2：币种汇率换算 & 银行汇差损耗测算
 * - 实时联网汇率（自动备用 API + 离线兜底）
 * - 一键互换、双向实时输入换算
 * - 自定义银行/平台成交汇率对比，精确计算点差 % 与汇差损耗成本
 * - 多币种速览看板 & 常用交叉汇率矩阵
 */
(function (root) {
  const KB = (root.KBTools = root.KBTools || {});
  const U = KB.utils;

  const state = {
    amount: 10000,
    from: "HKD",
    to: "CNY",
    customRate: "", // 用户填写的实际银行/换汇平台汇率 (1 from = X to)
    transferFee: 0 // 固定电汇/手续费（以 from 计价）
  };

  function el(id) {
    return document.getElementById(id);
  }

  function renderStatus() {
    const fxState = KB.fx.getState();
    const dot = el("fx_statusDot");
    const badge = el("fx_statusBadge");
    const text = el("fx_statusText");
    const refreshBtn = el("fx_refreshBtn");

    dot.className = "fx-dot";
    if (fxState.status === "live") {
      dot.classList.add("is-live");
      badge.className = "badge badge-success";
      badge.textContent = "实时参考汇率";
    } else if (fxState.status === "cache") {
      dot.classList.add("is-cache");
      badge.className = "badge badge-primary";
      badge.textContent = "缓存汇率";
    } else if (fxState.status === "loading") {
      badge.className = "badge badge-muted";
      badge.textContent = "正在更新...";
    } else {
      dot.classList.add("is-fallback");
      badge.className = "badge badge-amber";
      badge.textContent = "离线默认参考";
    }

    const timePart = fxState.updatedAt ? "更新于 " + U.formatDateTime(fxState.updatedAt) : "联网后自动拉取最新汇率";
    text.textContent = "来源：" + fxState.source + " · " + timePart;
    if (refreshBtn) {
      refreshBtn.disabled = fxState.status === "loading";
    }
  }

  function render(source) {
    renderStatus();
    const midRate = KB.fx.getRate(state.from, state.to);
    const invRate = midRate > 0 ? 1 / midRate : 0;

    // 同步双向金额框（避免覆盖当前正在输入的框）
    if (source !== "fromInput") {
      el("fx_fromAmount").value = U.formatRate(state.amount, 2);
    }
    const targetAmount = state.amount * midRate;
    if (source !== "toInput") {
      el("fx_toAmount").value = U.formatRate(targetAmount, U.getCurrencyMeta(state.to).decimals);
    }

    el("fx_midPairText").textContent =
      "1 " + state.from + " = " + U.formatFxRate(midRate) + " " + state.to;
    el("fx_invPairText").textContent =
      "1 " + state.to + " = " + U.formatFxRate(invRate) + " " + state.from;

    el("fx_feeUnit").textContent = state.from;
    el("fx_customRateHint").textContent =
      "留空则默认按中间价 " + U.formatFxRate(midRate) + " 测算";

    // 汇差损耗分析
    const customNum = parseFloat(state.customRate);
    const actualRate = Number.isFinite(customNum) && customNum > 0 ? customNum : midRate;
    const feeInFrom = Math.max(0, U.parseNum(state.transferFee, 0));
    const effectiveFrom = Math.max(0, state.amount - feeInFrom);
    const actualReceived = effectiveFrom * actualRate;
    const spreadLossInTo = targetAmount - actualReceived;
    const spreadPct = targetAmount > 0 ? (spreadLossInTo / targetAmount) * 100 : 0;
    const rateSpreadPct = midRate > 0 ? ((midRate - actualRate) / midRate) * 100 : 0;
    const realAllInRate = state.amount > 0 ? actualReceived / state.amount : actualRate;

    el("fx_actualReceive").textContent = U.formatMoney(actualReceived, state.to);
    el("fx_actualRateSub").textContent =
      "含费综合汇率 1 " + state.from + " = " + U.formatFxRate(realAllInRate) + " " + state.to;

    el("fx_spreadCost").textContent = U.formatMoney(Math.abs(spreadLossInTo), state.to, {
      signed: false
    });
    const spreadEl = el("fx_spreadCost");
    if (spreadLossInTo > 0.005) {
      spreadEl.className = "kpi-value is-danger";
      el("fx_spreadPct").textContent =
        "综合损耗 " + U.formatPct(spreadPct, 3) + "（汇率点差 " + U.formatPct(rateSpreadPct, 3) + "）";
    } else if (spreadLossInTo < -0.005) {
      spreadEl.className = "kpi-value is-success";
      spreadEl.textContent = "+" + U.formatMoney(Math.abs(spreadLossInTo), state.to);
      el("fx_spreadPct").textContent = "优于参考中间价 " + U.formatPct(Math.abs(spreadPct), 3);
    } else {
      spreadEl.className = "kpi-value";
      spreadEl.textContent = U.formatMoney(0, state.to);
      el("fx_spreadPct").textContent = "零汇差 · 按参考中间价换算";
    }

    el("fx_lossInFrom").textContent = U.formatMoney(
      midRate > 0 ? spreadLossInTo / midRate : 0,
      state.from
    );
    el("fx_feeDisplay").textContent = "含固定手续费 " + U.formatMoney(feeInFrom, state.from);

    // 100 / 1000 / 10000 速查条
    const quickAmounts = [100, 1000, 10000, 100000];
    el("fx_quickTable").innerHTML = quickAmounts
      .map(function (amt) {
        return (
          "<tr>" +
          "<td><strong>" + U.escapeHtml(U.formatMoney(amt, state.from, { decimals: 0 })) + "</strong></td>" +
          "<td>" + U.escapeHtml(U.formatMoney(amt * midRate, state.to)) + "</td>" +
          "<td>" + U.escapeHtml(U.formatMoney(amt * actualRate, state.to)) + "</td>" +
          '<td style="color:' + (actualRate < midRate ? "var(--danger)" : "var(--text-muted)") + '">' +
          U.escapeHtml(U.formatMoney(amt * (actualRate - midRate), state.to, { signed: true })) +
          "</td></tr>"
        );
      })
      .join("");

    renderBoard();
    renderMatrix();
  }

  function renderBoard() {
    const grid = el("fx_boardGrid");
    const currencies = U.getConfig().currencies || [];
    grid.innerHTML = currencies
      .map(function (c) {
        const rate = KB.fx.getRate(state.from, c.code);
        const val = state.amount * rate;
        const isTarget = c.code === state.to;
        return (
          '<button type="button" class="fx-board-item' + (isTarget ? " active" : "") + '" data-fx-pick="' +
          U.escapeHtml(c.code) + '">' +
          '<div class="fx-board-head"><span>' + c.flag + " " + U.escapeHtml(c.code) +
          '</span><span style="color:var(--text-faint)">' + U.escapeHtml(c.name) + "</span></div>" +
          '<div class="fx-board-amount">' + U.escapeHtml(U.formatMoney(val, c.code)) + "</div>" +
          '<div class="fx-board-rate">1 ' + U.escapeHtml(state.from) + " = " +
          U.escapeHtml(U.formatFxRate(rate)) + " " + U.escapeHtml(c.code) + "</div></button>"
        );
      })
      .join("");

    grid.querySelectorAll("[data-fx-pick]").forEach(function (item) {
      item.addEventListener("click", function () {
        const picked = item.getAttribute("data-fx-pick");
        if (picked && picked !== state.from) {
          state.to = picked;
          el("fx_toCurrency").value = picked;
          state.customRate = "";
          el("fx_customRate").value = "";
          render();
        }
      });
    });
  }

  function renderMatrix() {
    const codes = ["CNY", "HKD", "USD", "MOP", "SGD", "GBP", "EUR", "JPY"];
    const thead = el("fx_matrixHead");
    const tbody = el("fx_matrixBody");

    thead.innerHTML =
      "<tr><th>1 单位 ↓ 兑换 →</th>" +
      codes
        .map(function (c) {
          const m = U.getCurrencyMeta(c);
          return "<th>" + m.flag + " " + c + "</th>";
        })
        .join("") +
      "</tr>";

    tbody.innerHTML = codes
      .map(function (rowCode) {
        const rm = U.getCurrencyMeta(rowCode);
        const cells = codes
          .map(function (colCode) {
            if (rowCode === colCode) {
              return '<td class="is-diag">—</td>';
            }
            const rate = KB.fx.getRate(rowCode, colCode);
            return "<td>" + U.escapeHtml(U.formatFxRate(rate)) + "</td>";
          })
          .join("");
        return (
          "<tr><td><strong>" + rm.flag + " " + rowCode + "</strong></td>" + cells + "</tr>"
        );
      })
      .join("");
  }

  function getShareParams() {
    return {
      from: state.from,
      to: state.to,
      amount: state.amount
    };
  }

  function init(queryParams) {
    state.from = (queryParams.from || "HKD").toUpperCase();
    state.to = (queryParams.to || "CNY").toUpperCase();
    state.amount = Math.max(0, U.parseNum(queryParams.amount, 10000));

    U.populateCurrencySelect(el("fx_fromCurrency"), state.from, true);
    U.populateCurrencySelect(el("fx_toCurrency"), state.to, true);

    el("fx_fromCurrency").addEventListener("change", function (e) {
      state.from = e.target.value;
      state.customRate = "";
      el("fx_customRate").value = "";
      render();
    });
    el("fx_toCurrency").addEventListener("change", function (e) {
      state.to = e.target.value;
      state.customRate = "";
      el("fx_customRate").value = "";
      render();
    });
    el("fx_fromAmount").addEventListener("input", function (e) {
      state.amount = Math.max(0, U.parseNum(e.target.value, 0));
      render("fromInput");
    });
    el("fx_toAmount").addEventListener("input", function (e) {
      const targetVal = Math.max(0, U.parseNum(e.target.value, 0));
      const rate = KB.fx.getRate(state.from, state.to);
      state.amount = rate > 0 ? targetVal / rate : 0;
      render("toInput");
    });
    el("fx_swapBtn").addEventListener("click", function () {
      const tmp = state.from;
      state.from = state.to;
      state.to = tmp;
      el("fx_fromCurrency").value = state.from;
      el("fx_toCurrency").value = state.to;
      state.customRate = "";
      el("fx_customRate").value = "";
      render();
    });

    el("fx_customRate").addEventListener("input", function (e) {
      state.customRate = e.target.value;
      render();
    });
    el("fx_resetRateBtn").addEventListener("click", function () {
      state.customRate = "";
      el("fx_customRate").value = "";
      state.transferFee = 0;
      el("fx_transferFee").value = "0";
      render();
    });
    el("fx_transferFee").addEventListener("input", function (e) {
      state.transferFee = Math.max(0, U.parseNum(e.target.value, 0));
      render();
    });

    el("fx_refreshBtn").addEventListener("click", function () {
      KB.fx.refresh(true).then(function (ok) {
        U.toast(ok ? "已更新至最新参考汇率" : "在线接口暂不可用，继续使用参考汇率");
      });
    });

    document.querySelectorAll("[data-fx-pair]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const parts = btn.getAttribute("data-fx-pair").split("-");
        if (parts.length === 2) {
          state.from = parts[0];
          state.to = parts[1];
          el("fx_fromCurrency").value = state.from;
          el("fx_toCurrency").value = state.to;
          state.customRate = "";
          el("fx_customRate").value = "";
          render();
        }
      });
    });

    document.querySelectorAll("[data-fx-amount]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.amount = Number(btn.getAttribute("data-fx-amount"));
        render();
      });
    });

    KB.fx.subscribe(function () {
      render();
    });
    render();
  }

  KB.tools = KB.tools || {};
  KB.tools.fx = {
    init: init,
    render: render,
    getShareParams: getShareParams
  };
})(window);
