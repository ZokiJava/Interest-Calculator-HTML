/**
 * 轻量级高分屏响应式 Canvas 图表引擎
 * 零外部依赖，支持：
 *  - renderLineChart: 多系列曲线 / 渐变面积图 / 虚线对照 / 十字准星悬浮提示
 *  - renderBarChart: 水平对比柱状图（适用于方案对比与构成分析）
 */
(function (root) {
  const KB = (root.KBTools = root.KBTools || {});

  function cssVar(name, fallback) {
    const val = getComputedStyle(document.documentElement)
      .getPropertyValue(name)
      .trim();
    return val || fallback;
  }

  function ensureTooltip(container) {
    let tip = container.querySelector(".chart-tooltip");
    if (!tip) {
      tip = document.createElement("div");
      tip.className = "chart-tooltip";
      container.appendChild(tip);
    }
    return tip;
  }

  function setupCanvas(canvas) {
    const rect = canvas.getBoundingClientRect();
    const width = rect.width;
    const height = rect.height;
    if (width <= 10 || height <= 10) return null;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    return { ctx: ctx, width: width, height: height };
  }

  /**
   * 渲染多系列折线 / 面积图
   * options = {
   *   labels: string[],
   *   series: [{ name, values: number[], color, dashed, fillAlpha, width }],
   *   formatY: (val) => string,
   *   formatTooltipValue: (val, seriesItem) => string,
   *   formatTooltipTitle: (index, label) => string,
   *   includeZeroMin: boolean
   * }
   */
  function renderLineChart(canvasId, options) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const container = canvas.parentElement;
    const labels = options.labels || [];
    const series = (options.series || []).filter(function (s) {
      return s.values && s.values.length > 0;
    });

    // 保存最新数据给悬浮事件与 resize 使用
    canvas._chartOpts = options;

    const setup = setupCanvas(canvas);
    if (!setup || labels.length === 0 || series.length === 0) return;

    const ctx = setup.ctx;
    const width = setup.width;
    const height = setup.height;

    const gridColor = cssVar("--chart-grid", "#e8edf5");
    const axisColor = cssVar("--chart-axis", "#64748b");
    const fontFamily = cssVar("--font-sans", "sans-serif");

    let allVals = [];
    series.forEach(function (s) {
      s.values.forEach(function (v) {
        if (Number.isFinite(v)) allVals.push(v);
      });
    });
    if (allVals.length === 0) return;

    let minVal = Math.min.apply(null, allVals);
    let maxVal = Math.max.apply(null, allVals);

    if (options.includeZeroMin) {
      minVal = Math.min(0, minVal);
    }

    if (Math.abs(maxVal - minVal) < 1e-9) {
      const pad = Math.max(Math.abs(maxVal) * 0.05, 10);
      minVal = Math.max(0, minVal - pad);
      maxVal = maxVal + pad;
    } else {
      const rangePad = (maxVal - minVal) * 0.08;
      if (!options.includeZeroMin) {
        minVal = Math.max(0, minVal - rangePad * 0.45);
      }
      maxVal = maxVal + rangePad;
    }

    const formatY =
      options.formatY ||
      function (v) {
        return v.toFixed(0);
      };
    const ySpan = maxVal - minVal;

    ctx.font = "11.5px " + fontFamily;
    let maxLabelW = 0;
    for (let i = 0; i <= 4; i++) {
      const v = maxVal - (ySpan * i) / 4;
      const w = ctx.measureText(formatY(v, ySpan)).width;
      if (w > maxLabelW) maxLabelW = w;
    }

    const padding = {
      left: Math.max(58, Math.ceil(maxLabelW + 14)),
      right: 18,
      top: 16,
      bottom: 34
    };
    const chartW = Math.max(40, width - padding.left - padding.right);
    const chartH = Math.max(40, height - padding.top - padding.bottom);
    const n = labels.length;

    function xFor(idx) {
      if (n <= 1) return padding.left + chartW / 2;
      return padding.left + (chartW * idx) / (n - 1);
    }

    function yFor(val) {
      return padding.top + chartH * ((maxVal - val) / (maxVal - minVal || 1));
    }

    // 水平网格与 Y 轴刻度
    ctx.lineWidth = 1;
    ctx.font = "11.5px " + fontFamily;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    for (let i = 0; i <= 4; i++) {
      const y = padding.top + (chartH * i) / 4;
      ctx.strokeStyle = gridColor;
      ctx.beginPath();
      ctx.moveTo(padding.left, y);
      ctx.lineTo(width - padding.right, y);
      ctx.stroke();

      const val = maxVal - (ySpan * i) / 4;
      ctx.fillStyle = axisColor;
      ctx.fillText(formatY(val, ySpan), padding.left - 8, y);
    }

    // X 轴标签（窄点集完整展示，宽点集均匀抽稀避免重叠）
    const maxTicks = width < 420 ? 5 : width < 680 ? 6 : 8;
    const tickIndices = [];
    if (n <= maxTicks) {
      for (let i = 0; i < n; i++) tickIndices.push(i);
    } else {
      for (let t = 0; t < maxTicks; t++) {
        tickIndices.push(Math.round((t * (n - 1)) / (maxTicks - 1)));
      }
    }
    ctx.fillStyle = axisColor;
    ctx.textBaseline = "top";
    tickIndices.forEach(function (idx, pos) {
      const x = xFor(idx);
      ctx.textAlign =
        pos === 0 ? "left" : pos === tickIndices.length - 1 ? "right" : "center";
      ctx.fillText(String(labels[idx]), x, padding.top + chartH + 10);
    });

    // 绘制系列（先面积填充再线条）
    series.forEach(function (s) {
      if (s.fillAlpha && s.fillAlpha > 0) {
        const grad = ctx.createLinearGradient(0, padding.top, 0, padding.top + chartH);
        grad.addColorStop(0, hexToRgba(s.color, s.fillAlpha));
        grad.addColorStop(1, hexToRgba(s.color, 0.01));
        ctx.beginPath();
        s.values.forEach(function (val, idx) {
          const x = xFor(idx);
          const y = yFor(val);
          if (idx === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.lineTo(xFor(s.values.length - 1), padding.top + chartH);
        ctx.lineTo(xFor(0), padding.top + chartH);
        ctx.closePath();
        ctx.fillStyle = grad;
        ctx.fill();
      }
    });

    series.forEach(function (s) {
      ctx.save();
      ctx.beginPath();
      if (s.dashed) {
        ctx.setLineDash([6, 4]);
      }
      s.values.forEach(function (val, idx) {
        const x = xFor(idx);
        const y = yFor(val);
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.width || 2.5;
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.stroke();
      ctx.restore();
    });

    // 悬浮高亮十字线
    const hoverIdx = canvas._hoverIdx;
    if (hoverIdx !== undefined && hoverIdx !== null && hoverIdx >= 0 && hoverIdx < n) {
      const hx = xFor(hoverIdx);
      ctx.save();
      ctx.strokeStyle = axisColor;
      ctx.globalAlpha = 0.45;
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(hx, padding.top);
      ctx.lineTo(hx, padding.top + chartH);
      ctx.stroke();
      ctx.restore();

      series.forEach(function (s) {
        const val = s.values[hoverIdx];
        if (!Number.isFinite(val)) return;
        const hy = yFor(val);
        ctx.beginPath();
        ctx.arc(hx, hy, 4.5, 0, Math.PI * 2);
        ctx.fillStyle = s.color;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = cssVar("--surface", "#fff");
        ctx.stroke();
      });
    }

    // 绑定一次交互事件
    if (!canvas._boundHover) {
      canvas._boundHover = true;
      const tip = ensureTooltip(container);

      function handleMove(clientX, clientY) {
        const opts = canvas._chartOpts;
        if (!opts || !opts.labels || opts.labels.length === 0) return;
        const rect = canvas.getBoundingClientRect();
        const relX = clientX - rect.left;
        const pLeft = canvas._padding ? canvas._padding.left : 60;
        const pRight = canvas._padding ? canvas._padding.right : 18;
        const cw = Math.max(40, rect.width - pLeft - pRight);
        const count = opts.labels.length;
        const ratio = Math.max(0, Math.min(1, (relX - pLeft) / cw));
        const idx = count <= 1 ? 0 : Math.round(ratio * (count - 1));

        canvas._hoverIdx = idx;
        renderLineChart(canvasId, opts);

        const titleText = opts.formatTooltipTitle
          ? opts.formatTooltipTitle(idx, opts.labels[idx])
          : String(opts.labels[idx]);
        const rowsHtml = opts.series
          .filter(function (s) {
            return s.values && Number.isFinite(s.values[idx]);
          })
          .map(function (s) {
            const valText = opts.formatTooltipValue
              ? opts.formatTooltipValue(s.values[idx], s, idx)
              : String(s.values[idx]);
            return (
              '<div class="chart-tooltip-row">' +
              '<span><span style="display:inline-block;width:7px;height:7px;border-radius:2px;margin-right:6px;background:' +
              s.color +
              '"></span>' +
              KB.utils.escapeHtml(s.name) +
              "</span>" +
              "<strong>" +
              KB.utils.escapeHtml(valText) +
              "</strong></div>"
            );
          })
          .join("");

        tip.innerHTML =
          '<div class="chart-tooltip-title">' +
          KB.utils.escapeHtml(titleText) +
          "</div>" +
          rowsHtml;

        const pointX =
          pLeft + (count <= 1 ? cw / 2 : (cw * idx) / (count - 1));
        const clampedX = Math.max(92, Math.min(rect.width - 92, pointX));
        const pointY = Math.max(66, Math.min(rect.height - 20, clientY - rect.top));
        tip.style.left = clampedX + "px";
        tip.style.top = pointY + "px";
        tip.classList.add("visible");
      }

      function hideTip() {
        canvas._hoverIdx = null;
        tip.classList.remove("visible");
        if (canvas._chartOpts) {
          renderLineChart(canvasId, canvas._chartOpts);
        }
      }

      canvas.addEventListener("mousemove", function (e) {
        handleMove(e.clientX, e.clientY);
      });
      canvas.addEventListener("mouseleave", hideTip);
      canvas.addEventListener(
        "touchmove",
        function (e) {
          if (e.touches && e.touches[0]) {
            handleMove(e.touches[0].clientX, e.touches[0].clientY);
          }
        },
        { passive: true }
      );
      canvas.addEventListener("touchend", hideTip);
    }

    canvas._padding = padding;
  }

  /**
   * 渲染水平对比柱状图
   * options = {
   *   items: [{ label, value, valueText, color, badge }],
   *   maxVal?: number
   * }
   */
  function renderBarChart(canvasId, options) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const items = options.items || [];
    canvas._barOpts = options;
    if (items.length === 0) return;

    const hasSub = items.some(function (it) { return Boolean(it.subText); });
    const rowH = hasSub ? 64 : 46;
    const desiredH = Math.max(180, items.length * rowH + 18);
    if (canvas.parentElement && canvas.parentElement.classList.contains("chart-wrap")) {
      canvas.parentElement.style.height = desiredH + "px";
    }

    const setup = setupCanvas(canvas);
    if (!setup) return;

    const ctx = setup.ctx;
    const width = setup.width;
    const height = setup.height;
    const fontFamily = cssVar("--font-sans", "sans-serif");
    const textColor = cssVar("--text", "#0f172a");
    const mutedColor = cssVar("--text-muted", "#64748b");
    const trackColor = cssVar("--surface-muted", "#f1f5f9");

    const values = items.map(function (it) {
      return Math.max(0, Number(it.value) || 0);
    });
    const maxVal = options.maxVal || Math.max.apply(null, values.concat([1]));

    const padX = 12;
    const actualRowH = Math.max(rowH, Math.floor((height - 16) / items.length));

    items.forEach(function (item, idx) {
      const top = 8 + idx * actualRowH;
      const barY = top + 24;
      const barH = 13;
      const barW = Math.max(60, width - padX * 2);

      // 标题行
      ctx.font = "600 13px " + fontFamily;
      ctx.fillStyle = textColor;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText(item.label, padX, top + 3);

      // 右侧数值
      ctx.font = "700 13px " + fontFamily;
      ctx.fillStyle = item.color || cssVar("--primary", "#2563eb");
      ctx.textAlign = "right";
      ctx.fillText(item.valueText || String(item.value), width - padX, top + 3);

      // 背景轨道
      roundRect(ctx, padX, barY, barW, barH, barH / 2);
      ctx.fillStyle = trackColor;
      ctx.fill();

      // 数据条
      const ratio = Math.max(0, Math.min(1, (Math.max(0, item.value) || 0) / maxVal));
      const fillW = ratio > 0 ? Math.max(barH, barW * ratio) : 0;
      if (fillW > 0) {
        roundRect(ctx, padX, barY, fillW, barH, barH / 2);
        ctx.fillStyle = item.color || cssVar("--primary", "#2563eb");
        ctx.fill();
      }

      if (item.subText) {
        ctx.font = "11.5px " + fontFamily;
        ctx.fillStyle = mutedColor;
        ctx.textAlign = "left";
        ctx.fillText(item.subText, padX, barY + barH + 7);
      }
    });
  }

  function roundRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  function hexToRgba(hex, alpha) {
    if (!hex || hex[0] !== "#") return hex;
    let c = hex.slice(1);
    if (c.length === 3) {
      c = c[0] + c[0] + c[1] + c[1] + c[2] + c[2];
    }
    const num = parseInt(c, 16);
    const r = (num >> 16) & 255;
    const g = (num >> 8) & 255;
    const b = num & 255;
    return "rgba(" + r + "," + g + "," + b + "," + alpha + ")";
  }

  KB.charts = {
    renderLineChart: renderLineChart,
    renderBarChart: renderBarChart
  };
})(window);
