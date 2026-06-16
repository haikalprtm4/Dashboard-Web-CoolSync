import { db, ref, onValue } from "./firebase.js";
import { pushRealtime, setTab } from "./chart.js";

/* ===== TEMA LIGHT / NIGHT ===== */
let isDark = false;

window.toggleTheme = function () {
  isDark = !isDark;
  document.body.classList.toggle("dark", isDark);
  document.getElementById("themeIcon").textContent = isDark ? "☀️" : "🌙";
  document.getElementById("themeTxt").textContent  = isDark ? "Light" : "Night";
};

/* ===== TAB HISTORIS ===== */
window.switchTab = function (tab, btn) {
  document.querySelectorAll(".tab").forEach(b => b.classList.remove("active"));
  btn.classList.add("active");
  setTab(tab);
};

/* ===== KONTROL AC → FIREBASE ===== */
window.control = function (mode, btn) {
  document.querySelectorAll(".cbtn").forEach(b => b.classList.remove("active"));
  btn.classList.add("active");

  const manual = mode !== "auto";
  const ac     = mode === "on";

  fetch("https://smart-ac-alpha-tech-default-rtdb.firebaseio.com/smartac.json", {
    method: "PATCH",
    body: JSON.stringify({ ac, manual })
  });

  document.getElementById("modeLabel").textContent   = mode.toUpperCase();
  document.getElementById("manualLabel").textContent = manual ? "Ya" : "Tidak";
};

/* ===== ANIMASI ANGKA ===== */
function animateValue(id, from, to, duration = 500) {
  const el    = document.getElementById(id);
  const range = to - from;
  let start   = null;

  function step(ts) {
    if (!start) start = ts;
    const prog = Math.min((ts - start) / duration, 1);
    el.textContent = (from + range * prog).toFixed(2);
    if (prog < 1) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}

/* ===== HITUNG HEMAT ESTIMASI ===== */
function hitungHemat(suhu, acOn, manual) {
  if (!manual && !acOn && suhu < 28) return Math.round(15 + Math.random() * 10);
  if (!manual && acOn && suhu > 28)  return Math.round(8  + Math.random() * 8);
  return Math.round(5 + Math.random() * 5);
}

/* ===== NOTIFIKASI ===== */
function setNotif(type, msg) {
  const nb = document.getElementById("notifBox");
  nb.className = "notif " + type;
  document.getElementById("notif").textContent = msg;
}

/* ===== LAST VALUES ===== */
let lastSuhu = 0;
let lastArus = 0;

/* ===== FIREBASE LISTENER UTAMA ===== */
onValue(ref(db, "smartac"), snap => {
  const d = snap.val();
  if (!d) return;

  /* Koneksi berhasil */
  document.getElementById("connDot").classList.add("live");
  document.getElementById("connText").textContent = "Terhubung";

  const suhu   = d.suhu  != null ? +d.suhu  : 0;
  const arus   = d.arus  != null ? +d.arus  : 0;
  const gerak  = d.gerak;
  const acOn   = d.ac;
  const manual = d.manual;

  /* Animasi nilai */
  animateValue("suhu", lastSuhu, suhu);
  animateValue("arus", lastArus, arus);
  lastSuhu = suhu;
  lastArus = arus;

  /* Gerakan */
  document.getElementById("gerak").textContent = gerak ? "Ada orang" : "Kosong";

  /* Status AC */
  const elAC = document.getElementById("acStatus");
  elAC.textContent = acOn ? "Menyala" : "Mati";
  elAC.className   = acOn ? "mc-val green" : "mc-val blue";

  /* Waktu */
  document.getElementById("waktu").textContent =
    new Date().toLocaleTimeString("id-ID");

  /* Mode label */
  document.getElementById("modeLabel").textContent   = manual ? "MANUAL" : "AUTO";
  document.getElementById("manualLabel").textContent = manual ? "Ya" : "Tidak";

  /* Hemat listrik */
  const hemat = hitungHemat(suhu, acOn, manual);
  const elH   = document.getElementById("hemat");
  elH.textContent = hemat + "%";
  elH.className   = hemat > 15 ? "mc-val green" : "mc-val";
  document.getElementById("hematBar").style.width = Math.min(hemat, 100) + "%";

  /* Prediksi AI */
  let predTxt, predRule, notifType, notifMsg;
  if (suhu > 28 && gerak) {
    predTxt  = "AC sebaiknya NYALA";
    predRule = "Suhu > 28°C dan ada gerakan terdeteksi";
    notifType = "danger";
    notifMsg  = "Suhu panas dan ada orang — AC dinyalakan otomatis.";
  } else if (suhu < 25) {
    predTxt  = "AC sebaiknya MATI";
    predRule = "Suhu < 25°C, ruangan sudah sejuk";
    notifType = "ok";
    notifMsg  = "Suhu ruangan sudah sejuk, AC dimatikan otomatis.";
  } else if (!gerak) {
    predTxt  = "Ruangan kosong";
    predRule = "Tidak ada gerakan — pertimbangkan hemat daya";
    notifType = "ok";
    notifMsg  = "Tidak ada orang terdeteksi, AC dapat dimatikan untuk hemat energi.";
  } else {
    predTxt  = "Suhu normal, pantau terus";
    predRule = "Suhu antara 25–28°C, kondisi stabil";
    notifType = "warn";
    notifMsg  = "Suhu mendekati batas — sistem memantau secara otomatis.";
  }

  document.getElementById("prediksi").textContent    = predTxt;
  document.getElementById("prediksiRule").textContent = predRule;
  setNotif(notifType, notifMsg);

  /* Push ke grafik realtime */
  pushRealtime(suhu, arus);
});