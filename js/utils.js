/**
 * 通用工具函数：数值解析、货币格式化、CSV 导出、Toast、URL 参数同步
 */
(function (root) {
  const KB = (root.KBTools = root.KBTools || {});

  function getConfig() {
    return root.CALCULATOR_DATA || {};
  }

  function getCurrencyMeta(code) {
    const list = getConfig().currencies || [];
    const upper = String(code || "CNY").toUpperCase();
    return (
      list.find(function (c) {
        return c.code === upper;
      }) || { code: upper, name: upper, symbol: upper + " ", flag: "", decimals: 2 }
    );
  }

  function parseNum(value, fallback) {
    if (fallback === undefined) fallback = 0;
    const n = parseFloat(value);
    return Number.isFinite(n) ? n : fallback;
  }

  function clamp(value, min, max) {
    if (!Number.isFinite(value)) return min;
    return Math.min(max, Math.max(min, value));
  }

  function formatNumber(value, decimals) {
    if (decimals === undefined) decimals = 2;
    if (!Number.isFinite(value)) return "0";
    return value.toLocaleString("zh-CN", {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals
    });
  }

  function formatMoney(value, code, opts) {
    opts = opts || {};
    const meta = getCurrencyMeta(code);
    const decimals = opts.decimals !== undefined ? opts.decimals : meta.decimals;
    const num = Number.isFinite(value) ? value : 0;
    const sign = opts.signed && num > 0 ? "+" : num < 0 ? "-" : "";
    const absText = Math.abs(num).toLocaleString("zh-CN", {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals
    });
    const symbol = opts.noSymbol ? "" : meta.symbol;
    return sign + symbol + absText;
  }

  function formatCompactMoney(value, code) {
    const meta = getCurrencyMeta(code);
    const abs = Math.abs(value);
    const sign = value < 0 ? "-" : "";
    if (abs >= 1e8) return sign + meta.symbol + (abs / 1e8).toFixed(2) + "亿";
    if (abs >= 1e4) return sign + meta.symbol + (abs / 1e4).toFixed(abs >= 1e6 ? 1 : 2) + "万";
    return sign + meta.symbol + abs.toFixed(meta.decimals === 0 ? 0 : 2);
  }

  function formatRate(value, maxDecimals) {
    if (maxDecimals === undefined) maxDecimals = 8;
    if (!Number.isFinite(value)) return "0";
    return String(Number(value.toFixed(maxDecimals)));
  }

  function formatPct(value, decimals) {
    if (decimals === undefined) decimals = 2;
    if (!Number.isFinite(value)) return "0.00%";
    return value.toFixed(decimals) + "%";
  }

  function formatFxRate(rate) {
    if (!Number.isFinite(rate) || rate <= 0) return "--";
    if (rate >= 100) return rate.toFixed(2);
    if (rate >= 10) return rate.toFixed(3);
    if (rate >= 1) return rate.toFixed(4);
    if (rate >= 0.01) return rate.toFixed(5);
    return rate.toFixed(6);
  }

  function formatDateTime(ts) {
    if (!ts) return "未知";
    try {
      const d = new Date(ts);
      if (isNaN(d.getTime())) return "未知";
      const pad = function (n) {
        return String(n).padStart(2, "0");
      };
      return (
        d.getFullYear() +
        "-" +
        pad(d.getMonth() + 1) +
        "-" +
        pad(d.getDate()) +
        " " +
        pad(d.getHours()) +
        ":" +
        pad(d.getMinutes())
      );
    } catch (e) {
      return "未知";
    }
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function populateCurrencySelect(selectEl, selectedCode, includeName) {
    if (!selectEl) return;
    const list = getConfig().currencies || [];
    selectEl.innerHTML = list
      .map(function (c) {
        const label = includeName ? c.code + " · " + c.name : c.code;
        return (
          '<option value="' +
          escapeHtml(c.code) +
          '"' +
          (c.code === selectedCode ? " selected" : "") +
          ">" +
          escapeHtml(label) +
          "</option>"
        );
      })
      .join("");
  }

  function exportCsv(filename, headers, rows) {
    const csvCell = function (val) {
      const s = String(val === undefined || val === null ? "" : val);
      if (/[",\n\r]/.test(s)) {
        return '"' + s.replace(/"/g, '""') + '"';
      }
      return s;
    };
    const lines = [headers.map(csvCell).join(",")].concat(
      rows.map(function (r) {
        return r.map(csvCell).join(",");
      })
    );
    // 加 UTF-8 BOM 方便 Excel 直接打开不乱码
    const blob = new Blob(["\uFEFF" + lines.join("\r\n")], {
      type: "text/csv;charset=utf-8;"
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 500);
    toast("已导出 CSV 明细表");
  }

  function copyText(text, successMsg) {
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard
        .writeText(text)
        .then(function () {
          toast(successMsg || "已复制到剪贴板");
        })
        .catch(function () {
          fallbackCopy(text, successMsg);
        });
    } else {
      fallbackCopy(text, successMsg);
    }
  }

  function fallbackCopy(text, successMsg) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.left = "-9999px";
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    try {
      document.execCommand("copy");
      toast(successMsg || "已复制到剪贴板");
    } catch (e) {
      toast("复制失败，请手动复制");
    }
    document.body.removeChild(ta);
  }

  function toast(message, duration) {
    if (duration === undefined) duration = 2200;
    let container = document.getElementById("toastContainer");
    if (!container) {
      container = document.createElement("div");
      container.id = "toastContainer";
      container.className = "toast-container";
      document.body.appendChild(container);
    }
    const el = document.createElement("div");
    el.className = "toast";
    el.textContent = message;
    container.appendChild(el);
    requestAnimationFrame(function () {
      el.classList.add("show");
    });
    setTimeout(function () {
      el.classList.remove("show");
      setTimeout(function () {
        if (el.parentNode) el.parentNode.removeChild(el);
      }, 260);
    }, duration);
  }

  function readQueryParams() {
    const params = {};
    try {
      const sp = new URLSearchParams(window.location.search);
      sp.forEach(function (v, k) {
        params[k] = v;
      });
    } catch (e) {}
    return params;
  }

  function updateQueryParams(obj) {
    try {
      const url = new URL(window.location.href);
      Object.keys(obj).forEach(function (k) {
        if (obj[k] === null || obj[k] === undefined || obj[k] === "") {
          url.searchParams.delete(k);
        } else {
          url.searchParams.set(k, String(obj[k]));
        }
      });
      window.history.replaceState({}, "", url.toString());
    } catch (e) {
      // file:// 或旧环境忽略
    }
  }

  KB.utils = {
    getConfig: getConfig,
    getCurrencyMeta: getCurrencyMeta,
    parseNum: parseNum,
    clamp: clamp,
    formatNumber: formatNumber,
    formatMoney: formatMoney,
    formatCompactMoney: formatCompactMoney,
    formatRate: formatRate,
    formatPct: formatPct,
    formatFxRate: formatFxRate,
    formatDateTime: formatDateTime,
    escapeHtml: escapeHtml,
    populateCurrencySelect: populateCurrencySelect,
    exportCsv: exportCsv,
    copyText: copyText,
    toast: toast,
    readQueryParams: readQueryParams,
    updateQueryParams: updateQueryParams
  };
})(window);
