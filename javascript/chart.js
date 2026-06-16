import { db, ref, onValue } from "./firebase.js";

/* ===== WARNA ===== */
const C_BLUE  = "#378ADD";
const C_AMBER = "#BA7517";
const C_GREEN = "#639922";
const C_BLUE_FILL  = "rgba(55,138,221,0.08)";
const C_GREEN_FILL = "rgba(99,153,34,0.10)";

/* ===== REALTIME CHART ===== */
const rtLabels = [];
const rtSuhu   = [];
const rtArus   = [];

export const realtimeChart = new Chart(
  document.getElementById("realtimeChart"),
  {
    type: "line",
    data: {
      labels: rtLabels,
      datasets: [
        {
          label: "Suhu (°C)",
          data: rtSuhu,
          borderColor: C_BLUE,
          backgroundColor: C_BLUE_FILL,
          borderWidth: 2,
          pointRadius: 0,
          fill: true,
          tension: 0.4,
          yAxisID: "y"
        },
        {
          label: "Arus (A)",
          data: rtArus,
          borderColor: C_AMBER,
          backgroundColor: "transparent",
          borderWidth: 2,
          pointRadius: 0,
          fill: false,
          tension: 0.4,
          borderDash: [5, 3],
          yAxisID: "y1"
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { display: false },
        y: {
          position: "left",
          ticks: { font: { size: 11 }, color: C_BLUE, callback: v => v.toFixed(1) + "°" },
          grid: { color: "rgba(128,128,128,0.08)" }
        },
        y1: {
          position: "right",
          ticks: { font: { size: 11 }, color: C_AMBER, callback: v => v.toFixed(1) + "A" },
          grid: { display: false }
        }
      }
    }
  }
);

export function pushRealtime(suhu, arus) {
  rtSuhu.push(suhu);
  rtArus.push(+arus.toFixed(2));
  rtLabels.push("");
  if (rtSuhu.length > 20) { rtSuhu.shift(); rtArus.shift(); rtLabels.shift(); }
  realtimeChart.update("none");
}

/* ===== HISTORY CHART ===== */
export const historyChart = new Chart(
  document.getElementById("historyChart"),
  {
    type: "bar",
    data: {
      labels: [],
      datasets: [
        {
          label: "Avg suhu (°C)",
          data: [],
          backgroundColor: "rgba(55,138,221,0.70)",
          borderColor: "#185FA5",
          borderWidth: 1,
          borderRadius: 3,
          yAxisID: "y",
          order: 2
        },
        {
          label: "Avg arus (A)",
          data: [],
          backgroundColor: "rgba(186,117,23,0.65)",
          borderColor: "#854F0B",
          borderWidth: 1,
          borderRadius: 3,
          yAxisID: "y1",
          order: 2
        },
        {
          label: "Hemat listrik (%)",
          data: [],
          type: "line",
          borderColor: C_GREEN,
          backgroundColor: C_GREEN_FILL,
          borderWidth: 2,
          pointRadius: 4,
          pointBackgroundColor: C_GREEN,
          fill: true,
          tension: 0.4,
          yAxisID: "y2",
          order: 1
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: {
          ticks: { font: { size: 11 }, color: "rgba(128,128,128,0.8)", autoSkip: false, maxRotation: 45 },
          grid: { display: false }
        },
        y: {
          position: "left",
          ticks: { font: { size: 11 }, color: C_BLUE, callback: v => v.toFixed(1) + "°" },
          grid: { color: "rgba(128,128,128,0.08)" }
        },
        y1: {
          position: "right",
          ticks: { font: { size: 11 }, color: C_AMBER, callback: v => v.toFixed(1) + "A" },
          grid: { display: false }
        },
        y2: {
          position: "right",
          min: 0,
          max: 35,
          offset: true,
          ticks: { font: { size: 11 }, color: C_GREEN, callback: v => v + "%" },
          grid: { display: false }
        }
      }
    }
  }
);

/* ===== HELPER ===== */
function getWeek(date) {
  const first = new Date(date.getFullYear(), 0, 1);
  return Math.ceil((((date - first) / 86400000) + first.getDay() + 1) / 7);
}

function avg(arr) { return arr.reduce((a, b) => a + b, 0) / arr.length; }

function aggregate(arr, tab) {
  const suhuBuckets = {}, arusBuckets = {}, hematBuckets = {};
  arr.forEach(d => {
    const date = new Date(d.time);
    let key;
    if (tab === "daily")   key = date.toLocaleDateString("id-ID", { day: "2-digit", month: "short" });
    if (tab === "weekly")  key = date.getFullYear() + "-W" + String(getWeek(date)).padStart(2, "0");
    if (tab === "monthly") key = date.toLocaleDateString("id-ID", { month: "short", year: "numeric" });

    if (!suhuBuckets[key])  { suhuBuckets[key] = []; arusBuckets[key] = []; hematBuckets[key] = []; }
    suhuBuckets[key].push(d.suhu);
    arusBuckets[key].push(d.arus || 0);
    /* Hemat: estimasi berdasarkan apakah AC mati saat suhu <28 (auto mode berhasil hemat) */
    const hemat = (!d.ac && d.suhu < 28) ? 20 : (d.ac && d.suhu > 28) ? 8 : 14;
    hematBuckets[key].push(hemat);
  });
  return { suhuBuckets, arusBuckets, hematBuckets };
}

export function renderHistory(arr, tab) {
  if (!arr || arr.length === 0) return;
  const { suhuBuckets, arusBuckets, hematBuckets } = aggregate(arr, tab);
  historyChart.data.labels                 = Object.keys(suhuBuckets);
  historyChart.data.datasets[0].data      = Object.values(suhuBuckets).map(v => +avg(v).toFixed(2));
  historyChart.data.datasets[1].data      = Object.values(arusBuckets).map(v => +avg(v).toFixed(2));
  historyChart.data.datasets[2].data      = Object.values(hematBuckets).map(v => +avg(v).toFixed(1));
  historyChart.update();
}

/* ===== FIREBASE LISTENER HISTORY ===== */
let currentTab = "daily";
let cachedArr  = [];

onValue(ref(db, "smartac/log"), snap => {
  const raw = snap.val();
  if (!raw) return;
  cachedArr = Object.values(raw);
  renderHistory(cachedArr, currentTab);
});

export function setTab(tab) {
  currentTab = tab;
  renderHistory(cachedArr, tab);
}