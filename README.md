# Tarkam Kilat 1v1 — Garuda Muda vs Macan Jalanan
[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/Banudwi/tarkam-kilat/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/Banudwi/tarkam-kilat/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

90 detik, 1 lawan 1, di bawah lampu sorot: **Garuda Muda (#10, merah)** melawan **Macan Jalanan (#9, biru)**. Tahan tendangan untuk mengisi tenaga (380–720 px/detik), sprint pakai stamina, dan rebut **Bola Emas tiap 25 detik — gol bernilai 2**. Seri di 00:00 → **Golden Goal**: gol berikutnya menang.

**Terukur:** 90 detik per laga · 5 state AI (kickoff, kejar, serang, bertahan, jaga gawang) · bola naik sumbu-z saat tendangan keras · confetti ≤150 partikel · canvas 960×540, DPR maks 2× · tanpa request jaringan · suara WebAudio saja. Tes: sim aturan 21/21, browser 26/26 (Playwright), FPS 60/60 desktop (1280×720) dan 60/60 mobile (390×844), first paint ~850 ms, 0 console error.

## Main

```sh
node serve.ts
# buka http://localhost:8080
```

Kontrol: **WASD / panah** gerak · tahan **Spasi** atau klik mouse untuk tendang (lepas = tendang ke arah mouse) · **Shift** lari cepat (menguras stamina) · **P** jeda · **M** suara · **R** ulang · **H** bantuan · **Enter** mulai. Di HP: geser untuk gerak, tombol TENDANG di layar.

## Aturan

- Gol: titik tengah bola melewati garis gawang di dalam mulut gawang (y 254–330). Kena tiang memantul; dinding atas-bawah memantul.
- Kickoff setelah gol untuk tim yang kebobolan; jam berhenti saat perayaan gol dan jeda.
- Bola Emas: aktif 10 detik dari tiap 25 detik; gol saat aktif bernilai 2 poin.
- AI makin cepat setiap kamu cetak gol (+14 px/detik per gol).
- Skor terbaik tersimpan di `localStorage`.

## Struktur

```
game/index.html        halaman + overlay menu/jeda/bantuan/hasil
game/src/config.js     semua angka tuning + palet (satu tempat)
game/src/input.js      keyboard/mouse/sentuh, one-shot pointerdown
game/src/main.js       boot + loop 1/60 dtk + layar + ?shot=
game/src/world.js      aturan, skor, jam, kickoff, stamina, statistik
game/src/ai.js         AI 5 state + autopilot pemain (untuk ?shot)
game/src/ball.js       fisika bola + sumbu-z + jejak
game/src/players.js    gambar pemain vektor 44 px + animasi
game/src/render.js     prerender stadion + gambar tiap frame
game/src/hud.js        papan skor TV, jam, banner GOL!
game/src/audio.js      suara WebAudio (tendang/peluit/klik/sorakan)
game/src/goldenBall.js jadwal bola emas + nilai gol ×2
game/src/shots.js      adegan screenshot dari aturan nyata
game/src/random.js     RNG seed (mulberry32)
```

Screenshot (`screenshots/`, render asli dari kode game): `1-play.jpg` tengah laga, `2-golden.jpg` gol bola emas, `3-end.jpg` full time. Dibuat dengan `shots.json` + Playwright.

## Batasan (jujur)

- AI hanya 1 lawan (tidak ada tim 11 lawan 11); tidak ada tendangan bebas/penalti.
- Suara disintesis WebAudio — tanpa musik latar dan tanpa rekaman.
- Game 2D Canvas; tidak ada mode multipemain.

## Lisensi

MIT — lihat [LICENSE](LICENSE).
