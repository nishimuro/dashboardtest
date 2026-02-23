Chart.defaults.color = '#7d8590';
Chart.defaults.borderColor = '#30363d';
Chart.defaults.font.family = "'IBM Plex Mono', monospace";
Chart.defaults.font.size = 11;

const commonTooltip = {
  backgroundColor: '#1c2128',
  borderColor: '#30363d',
  borderWidth: 1,
  padding: 12,
};

// ─── グラフ設定ファクトリ（日付範囲対応） ───
function makeChartConfig(type, dates, barDs, lineDs, polarL, polarD, polarC, bubbleDs) {
  const target = dates.map(() => TARGET_RATE);

  switch (type) {
    case 'bar':
      return {
        type: 'bar',
        data: {
          labels: dates,
          datasets: [
            { type:'line', label:'目標歩留まり', data: target,
              borderColor:'rgba(56,189,248,0.9)', borderWidth:2,
              borderDash:[6,4], pointRadius:0, fill:false, tension:0, order:0 },
            ...barDs.map(ds => ({ ...ds, type:'bar', order:1 }))
          ],
        },
        options: {
          responsive:true, maintainAspectRatio:false,
          animation:{ duration:400 },
          interaction:{ mode:'index', intersect:false },
          plugins:{
            legend:{ position:'top', align:'end', labels:{ boxWidth:12, usePointStyle:true, padding:16 }},
            tooltip:{ ...commonTooltip, callbacks:{ label: ctx => {
              const val = ctx.parsed.y;
              if (val === null) return null;
              const diff = (val - TARGET_RATE).toFixed(1);
              return ` ${ctx.dataset.label}: ${val}%  (目標比 ${diff>=0?'+':''}${diff}%)`;
            }}},
          },
          scales:{
            x:{ grid:{ display:false }, ticks:{ maxRotation:45 }},
            y:{ min:0, max:100, ticks:{ stepSize:10, callback: v => v+'%' }},
          },
        },
      };

    case 'line':
      return {
        type:'line',
        data:{ labels:dates, datasets: lineDs },
        options:{
          responsive:true, maintainAspectRatio:false,
          animation:{ duration:400 },
          interaction:{ mode:'index', intersect:false },
          plugins:{
            legend:{ position:'top', align:'end', labels:{ boxWidth:12, usePointStyle:true, padding:16 }},
            tooltip:{ ...commonTooltip, callbacks:{ label: ctx => {
              const val = ctx.parsed.y;
              if (val === null) return null;
              const diff = (val - TARGET_RATE).toFixed(1);
              return ` ${ctx.dataset.label}: ${val}%  (目標比 ${diff>=0?'+':''}${diff}%)`;
            }}},
          },
          scales:{
            x:{ grid:{ display:false }, ticks:{ maxRotation:45 }},
            y:{ min:0, max:100, ticks:{ stepSize:10, callback: v => v+'%' }},
          },
        },
      };

    case 'polar': {
      const filteredData   = polarL.map((label, i) => activeProcesses.has(label) ? polarD[i] : 0);
      const filteredColors = polarL.map((label, i) => activeProcesses.has(label) ? polarC[i] : 'rgba(0,0,0,0)');
      const filteredBorder = polarL.map((label, i) => activeProcesses.has(label) ? polarC[i].replace('0.75','1') : 'rgba(0,0,0,0)');
      return {
        type:'polarArea',
        data:{
          labels: polarL,
          datasets:[{ data: filteredData, backgroundColor: filteredColors, borderColor: filteredBorder, borderWidth:1.5 }],
        },
        options:{
          responsive:true, maintainAspectRatio:false,
          animation:{ duration:400 },
          plugins:{
            legend:{ position:'bottom', labels:{ boxWidth:12, usePointStyle:true, padding:16 }},
            tooltip:{ ...commonTooltip, callbacks:{
              label: ctx => activeProcesses.has(ctx.label) ? ` ${ctx.label}: ${ctx.parsed.r.toFixed(1)}%` : null
            }},
          },
          scales:{
            r:{ min:0, max:120, ticks:{ stepSize:30, callback: v=>v+'%', backdropColor:'transparent' }, grid:{ color:'#30363d' }},
          },
        },
      };
    }

    case 'bubble': {
      let hoveredIdx = null;
      const rowHighlight = {
        id:'rowHighlight',
        beforeDatasetsDraw(chart) {
          const { ctx, chartArea, scales } = chart;
          if (hoveredIdx === null) return;
          const yScale = scales.y;
          const rowH = yScale.getPixelForValue(0) - yScale.getPixelForValue(1);
          const cy   = yScale.getPixelForValue(hoveredIdx);
          ctx.save();
          ctx.fillStyle = 'rgba(255,255,255,0.04)';
          ctx.fillRect(chartArea.left, cy - rowH/2, chartArea.width, rowH);
          ctx.restore();
        },
      };
      const bubbleLabel = {
        id:'bubbleLabel',
        afterDatasetsDraw(chart) {
          const ctx = chart.ctx;
          chart.data.datasets.forEach((ds, i) => {
            const meta = chart.getDatasetMeta(i);
            if (!meta.visible) return;
            meta.data.forEach((pt, j) => {
              const raw = ds.data[j];
              if (raw._diff === undefined) return;
              const sign = raw._diff >= 0 ? '+' : '';
              ctx.save();
              ctx.fillStyle = '#fff';
              ctx.font = "bold 10px 'IBM Plex Mono', monospace";
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(`${sign}${raw._diff}%`, pt.x, pt.y);
              ctx.restore();
            });
          });
        },
      };
      return {
        type:'bubble',
        data:{ datasets: bubbleDs },
        plugins:[rowHighlight, bubbleLabel],
        options:{
          responsive:true, maintainAspectRatio:false,
          animation:{ duration:400 },
          onHover:(event, elements, chart) => {
            const { chartArea, scales } = chart;
            if (event.x >= chartArea.left && event.x <= chartArea.right &&
                event.y >= chartArea.top  && event.y <= chartArea.bottom) {
              const yVal = scales.y.getValueForPixel(event.y);
              const idx  = Math.floor(yVal + 0.5);
              hoveredIdx = (idx >= 0 && idx < PROCESSES.length) ? idx : null;
            } else {
              hoveredIdx = null;
            }
            chart.draw();
          },
          plugins:{
            legend:{ position:'top', align:'end', labels:{ boxWidth:12, usePointStyle:true, padding:16 }},
            tooltip:{ ...commonTooltip, callbacks:{
              title:() => '',
              label: ctx => {
                const d = ctx.raw;
                const sign = d._diff >= 0 ? '+' : '';
                return [` 📅 ${d._date}`, ` ⚙️  ${d._process}`, ` 🔧 ${d._measure}`,
                  ` 📈 施策前: ${d._before}% → 施策後: ${d._after}%`, ` 💡 効果: ${sign}${d._diff}%`];
              },
            }},
          },
          scales:{
            x:{ min:-0.5, max: dates.length - 0.5,
              ticks:{ stepSize:1, callback: v => dates[Math.round(v)] ?? '', maxRotation:45, autoSkip:false },
              grid:{ display:false },
              title:{ display:true, text:'日付', color:'#7d8590' }},
            y:{ min:-0.5, max: PROCESSES.length - 0.5,
              ticks:{ stepSize:1, callback: v => PROCESSES[Math.round(v-0.5)] ?? '', autoSkip:false },
              afterBuildTicks: axis => { axis.ticks = PROCESSES.map((_,i) => ({ value: i+0.5 })); },
              grid:{ color:'#21262d' },
              title:{ display:true, text:'工程', color:'#7d8590' }},
          },
        },
      };
    }

    default: return null;
  }
}

// ─── スロット管理 ───
const slotInstances = { main:null, sub1:null, sub2:null };
const slotCurrent   = { main:'bar', sub1:'line', sub2:'polar' };
const slotRanges    = {
  main: { l:0, r: DATES.length - 1 },
  sub1: { l:0, r: DATES.length - 1 },
  sub2: { l:0, r: DATES.length - 1 },
};
const chartLabels = {
  bar:'工程別 歩留まり推移（棒チャート）',
  line:'日次歩留まり推移（折れ線グラフ）',
  polar:'工程別 目標達成率（ポーラー）',
  bubble:'施策効果バブルチャート',
};

// 工程フィルター状態
let activeProcesses = new Set(PROCESSES);

// 日付範囲でデータを切り出す
function sliceData(l, r) {
  const dates   = DATES.slice(l, r + 1);
  const barDs   = BAR_DATASETS.map(ds => ({ ...ds, data: ds.data.slice(l, r+1) }));
  const lineDs  = LINE_DATASETS.map(ds => ({ ...ds, data: ds.data.slice(l, r+1) }));
  // ポーラーは最新日（r）のデータを使用
  const polarL  = [...POLAR_LABELS];
  const polarD  = [...POLAR_DATA];
  const polarC  = [...POLAR_COLORS];
  // バブルは日付範囲内のみ
  const bubbleDs = BUBBLE_DATASETS.map(ds => ({
    ...ds,
    data: ds.data.filter(d => {
      const idx = DATES.indexOf(d._date);
      return idx >= l && idx <= r;
    }).map(d => ({ ...d, x: DATES.indexOf(d._date) - l })),
  }));
  return { dates, barDs, lineDs, polarL, polarD, polarC, bubbleDs };
}

// フィルター適用
function applyFilter() {
  Object.entries(slotInstances).forEach(([slotId, chart]) => {
    if (!chart) return;
    const type = slotCurrent[slotId];

    if (type === 'bar' || type === 'line') {
      chart.data.datasets.forEach(ds => {
        if (ds.label === '目標歩留まり') return;
        ds.hidden = !activeProcesses.has(ds.label);
      });
      chart.update('none');

    } else if (type === 'polar') {
      // データを直接書き換えて更新
      const ds = chart.data.datasets[0];
      chart.data.labels.forEach((label, i) => {
        ds.data[i] = activeProcesses.has(label) ? POLAR_DATA[i] : 0;
        ds.backgroundColor[i] = activeProcesses.has(label)
          ? POLAR_COLORS[i] : 'rgba(0,0,0,0)';
        ds.borderColor[i] = activeProcesses.has(label)
          ? POLAR_COLORS[i].replace('0.75','1') : 'rgba(0,0,0,0)';
      });
      chart.update('none');
    }
  });

  document.querySelectorAll('.kpi-card[data-process]').forEach(card => {
    card.classList.toggle('hidden', !activeProcesses.has(card.dataset.process));
  });

  const allBtn = document.querySelector('[data-process="__all__"]');
  if (allBtn) allBtn.classList.toggle('active', activeProcesses.size === PROCESSES.length);

  document.querySelectorAll('.filter-btn[data-process]').forEach(btn => {
    const p = btn.dataset.process;
    if (p !== '__all__') btn.classList.toggle('active', activeProcesses.has(p));
  });
}

// スロット描画
function renderSlot(slotId, chartType) {
  if (slotInstances[slotId]) {
    slotInstances[slotId].destroy();
    slotInstances[slotId] = null;
  }
  const { l, r } = slotRanges[slotId];
  const { dates, barDs, lineDs, polarL, polarD, polarC, bubbleDs } = sliceData(l, r);
  const config = makeChartConfig(chartType, dates, barDs, lineDs, polarL, polarD, polarC, bubbleDs);
  if (!config) return;

  const canvasId = slotId === 'main' ? 'mainChart' : slotId === 'sub1' ? 'sub1Chart' : 'sub2Chart';
  slotInstances[slotId] = new Chart(document.getElementById(canvasId), config);
  slotCurrent[slotId] = chartType;

  if (slotId === 'main') {
    const titleEl = document.getElementById('mainTitle');
    if (titleEl) titleEl.textContent = chartLabels[chartType] || '';
  }
  applyFilter();
}

// ─── スライダー初期化 ───
function initSlider(slotId) {
  const prefix = slotId === 'main' ? 'main' : slotId === 'sub1' ? 'sub1' : 'sub2';
  const sliderL    = document.getElementById(`${prefix}SliderL`);
  const sliderR    = document.getElementById(`${prefix}SliderR`);
  const labelStart = document.getElementById(`${prefix}SliderStart`);
  const labelEnd   = document.getElementById(`${prefix}SliderEnd`);

  const max = DATES.length - 1;
  sliderL.max = max;
  sliderR.max = max;
  sliderL.value = 0;
  sliderR.value = max;

  // トラックの色付け用要素を挿入
  const rangeWrap = sliderL.parentElement;
  const track = document.createElement('div');
  track.className = 'range-track';
  const fill = document.createElement('div');
  fill.className = 'range-track-fill';
  rangeWrap.insertBefore(track, sliderL);
  rangeWrap.insertBefore(fill, sliderL);

  function updateSlider() {
    let l = parseInt(sliderL.value);
    let r = parseInt(sliderR.value);
    if (l > r) { [l, r] = [r, l]; }

    const pL = (l / max) * 100;
    const pR = (r / max) * 100;
    fill.style.left  = pL + '%';
    fill.style.width = (pR - pL) + '%';

    labelStart.textContent = DATES[l] || '';
    labelEnd.textContent   = DATES[r] || '';
    slotRanges[slotId] = { l, r };
    renderSlot(slotId, slotCurrent[slotId]);
  }

  sliderL.addEventListener('input', updateSlider);
  sliderR.addEventListener('input', updateSlider);

  // 初期表示
  labelStart.textContent = DATES[0] || '';
  labelEnd.textContent   = DATES[max] || '';
  const fillInit = document.querySelector(`#${prefix}SliderL`).parentElement.querySelector('.range-track-fill');
  if (fillInit) { fillInit.style.left = '0%'; fillInit.style.width = '100%'; }
}

// ─── 初期描画 ───
renderSlot('main', 'bar');
renderSlot('sub1', 'line');
renderSlot('sub2', 'polar');
initSlider('main');
initSlider('sub1');
initSlider('sub2');

// ─── スロットボタン ───
document.querySelectorAll('.slot-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const slotId    = btn.dataset.slot;
    const chartType = btn.dataset.chart;
    if (slotCurrent[slotId] === chartType) return;
    document.querySelectorAll(`.slot-btn[data-slot="${slotId}"]`).forEach(b => {
      b.classList.toggle('active', b === btn);
    });
    renderSlot(slotId, chartType);
  });
});

// ─── 工程フィルターボタン ───
document.getElementById('filterButtons').addEventListener('click', e => {
  const btn = e.target.closest('.filter-btn');
  if (!btn) return;
  const process = btn.dataset.process;
  if (process === '__all__') {
    activeProcesses = new Set(PROCESSES);
    document.querySelectorAll('.filter-btn[data-process]').forEach(b => {
      if (b.dataset.process !== '__all__') b.classList.add('active');
    });
  } else {
    if (activeProcesses.has(process)) {
      if (activeProcesses.size === 1) return;
      activeProcesses.delete(process);
      btn.classList.remove('active');
    } else {
      activeProcesses.add(process);
      btn.classList.add('active');
    }
  }
  applyFilter();
});

// ─── KPIバーアニメーション ───
document.querySelectorAll('.kpi-bar-fill').forEach(el => {
  const w = el.style.width;
  el.style.width = '0%';
  setTimeout(() => { el.style.width = w; }, 200);
});

// ─── サイドバー開閉 ───
document.getElementById('sidebarToggle').addEventListener('click', () => {
  document.getElementById('sidebar').classList.toggle('collapsed');
});