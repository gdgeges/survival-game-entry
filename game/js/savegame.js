"use strict";
/* ================================================================
   Twilight Grove 3D — savegame.js
   The grove remembers you between visits. Every finished run is
   folded into a small record kept in the browser's local
   storage — best score, best nights survived, lifetime wolves
   driven off, runs played — and the start and end screens show
   it back. Storage can be unavailable (private windows, file
   permissions), so every touch of it is wrapped: the game plays
   exactly the same with no memory at all.
   ================================================================ */

const RECORD_KEY = "twilight-grove-records";
const records = { bestScore: 0, bestNights: 0, totalKills: 0, runs: 0 };

function loadRecords() {
  try {
    const raw = localStorage.getItem(RECORD_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw);
    for (const k of Object.keys(records)) {
      if (typeof saved[k] === "number" && saved[k] >= 0) records[k] = Math.floor(saved[k]);
    }
  } catch (e) { /* no storage, no record — the run still counts here */ }
}
function storeRecords() {
  try { localStorage.setItem(RECORD_KEY, JSON.stringify(records)); }
  catch (e) { /* as above */ }
}
function recordsLine() {
  if (!records.runs) return "";
  return "Your grove record — best score " + records.bestScore +
         " · best nights " + records.bestNights +
         " · wolves driven off, all time " + records.totalKills +
         " · runs " + records.runs;
}

// Called once by gameOver (main.js): folds the finished run into
// the record, saves it, and returns the line the end screen adds.
function recordRun(finalState) {
  records.runs++;
  records.bestScore = Math.max(records.bestScore, finalState.score);
  records.bestNights = Math.max(records.bestNights, finalState.nightsDone);
  records.totalKills += finalState.kills;
  storeRecords();
  return recordsLine();
}

loadRecords();
{
  const el = document.getElementById("recordLine");
  if (el) el.textContent = recordsLine();
}
