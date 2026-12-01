// ── EMBER CORE · rendering ─────────────────────────────────────────────────
// Everything the player sees: background, Core, hostiles, the Warden, the
// HUD and the title / pause / game-over overlays, on a 1280×480 canvas.
//
// This file only reads the world — no game logic lives here. Every frame
// is a pure function of (world state, game time): wobbles, flickers and
// shakes come from sin/cos of `state.time`, never from Math.random, so the
// same world state always renders the same frame.

import { CHAIN_WINDOW, COLORS, COMBO_STEP, CORE, ENEMIES, PLAYER, POWERUP_STYLE, VIEW } from './config.js';
import { chainBonusFor, comboMultiplier } from './world.js';

// One font family for the whole game, in a few weights and sizes.
function textFont(weight, size) {
  return `${weight} ${size}px "Trebuchet MS", "Segoe UI", Arial, sans-serif`;
}

// A heart outline, centred on (x, y) at scale `s`.
function heartOutline(ctx, x, y, s) {
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.9);
  ctx.bezierCurveTo(x - s * 1.2, y, x - s * 0.55, y - s, x, y - s * 0.35);
  ctx.bezierCurveTo(x + s * 0.55, y - s, x + s * 1.2, y, x, y + s * 0.9);
  ctx.closePath();
}

// ── Backdrop ───────────────────────────────────────────────────────────────

function paintBackdrop(ctx, state) {
  const wash = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  wash.addColorStop(0, COLORS.bgTop);
  wash.addColorStop(1, COLORS.bgBottom);
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);

  // Three fixed nebula blobs, so the field never looks flat.
  const nebulae = [
    { x: 180, y: 90, r: 190, tint: 'rgba(94, 53, 177, 0.20)' },
    { x: 1080, y: 380, r: 210, tint: 'rgba(194, 24, 91, 0.14)' },
    { x: 640, y: 240, r: 260, tint: 'rgba(255, 122, 60, 0.07)' },
  ];
  for (const blob of nebulae) {
    const glow = ctx.createRadialGradient(blob.x, blob.y, 0, blob.x, blob.y, blob.r);
    glow.addColorStop(0, blob.tint);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(blob.x - blob.r, blob.y - blob.r, blob.r * 2, blob.r * 2);
  }

  // Stars, each twinkling on its own phase.
  for (const star of state.stars) {
    ctx.globalAlpha = 0.35 + 0.65 * Math.abs(Math.sin(state.time * star.speed + star.phase));
    ctx.fillStyle = '#dfe6ff';
    ctx.fillRect(star.x, star.y, star.r, star.r);
  }
  ctx.globalAlpha = 1;

  // Drifting ember motes.
  for (const mote of state.motes) {
    ctx.globalAlpha = 0.25 + 0.45 * Math.abs(Math.sin(state.time * 1.3 + mote.phase));
    ctx.fillStyle = '#ffb347';
    ctx.beginPath();
    ctx.arc(mote.x, mote.y, mote.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// ── The Core ───────────────────────────────────────────────────────────────

function paintCore(ctx, state) {
  const pulse = 1 + Math.sin(state.time * 2.4) * 0.06;
  const radius = CORE.r * pulse;

  // Warm halo.
  const halo = ctx.createRadialGradient(CORE.x, CORE.y, 0, CORE.x, CORE.y, radius * 4.2);
  halo.addColorStop(0, 'rgba(255, 179, 71, 0.5)');
  halo.addColorStop(0.45, 'rgba(255, 122, 60, 0.16)');
  halo.addColorStop(1, 'rgba(255, 122, 60, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(CORE.x - radius * 4.2, CORE.y - radius * 4.2, radius * 8.4, radius * 8.4);

  // Two rings: one steady, one breathing.
  ctx.strokeStyle = 'rgba(255, 179, 71, 0.75)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(CORE.x, CORE.y, radius + 9, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 179, 71, 0.25)';
  ctx.beginPath();
  ctx.arc(CORE.x, CORE.y, radius + 16 + Math.sin(state.time * 1.7) * 3, 0, Math.PI * 2);
  ctx.stroke();

  // The ember itself, hot in the middle and cooling at the edge.
  const ember = ctx.createRadialGradient(CORE.x - 6, CORE.y - 8, 2, CORE.x, CORE.y, radius);
  ember.addColorStop(0, COLORS.coreHot);
  ember.addColorStop(0.55, COLORS.core);
  ember.addColorStop(1, '#e65100');
  ctx.fillStyle = ember;
  ctx.beginPath();
  ctx.arc(CORE.x, CORE.y, radius, 0, Math.PI * 2);
  ctx.fill();

  // Inner flame, flickering with time.
  const flicker = 1 + Math.sin(state.time * 6.1) * 0.15;
  ctx.fillStyle = 'rgba(255, 243, 196, 0.9)';
  ctx.beginPath();
  ctx.ellipse(CORE.x, CORE.y - 2, 7 * flicker, 11 * flicker, 0, 0, Math.PI * 2);
  ctx.fill();
}

// ── Hostiles ───────────────────────────────────────────────────────────────

// One hostile, drawn in its own shape. Darts point at the Core, flares
// spin, cinders rock gently, bulwarks turn slowly. A hit flashes white.
function paintHostile(ctx, kind, x, y, r, time, seed, hitFlash) {
  const def = ENEMIES[kind];
  ctx.save();
  ctx.translate(x, y);
  if (kind === 'dart') ctx.rotate(Math.atan2(CORE.y - y, CORE.x - x));
  else if (kind === 'flare') ctx.rotate(time * 2 + seed);
  else if (kind === 'cinder') ctx.rotate(Math.sin(time * 1.4 + seed) * 0.35);

  const main = hitFlash > 0 ? '#ffffff' : def.color;
  const shade = def.dark;

  if (def.shape === 'rock') {
    // A jagged seven-sided rock with a bright heart.
    ctx.fillStyle = shade;
    ctx.beginPath();
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * Math.PI * 2 + seed;
      const rr = r * (0.8 + 0.28 * Math.abs(Math.sin(seed * 3 + i * 2.1)));
      if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = main;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath();
    ctx.arc(-r * 0.25, -r * 0.3, r * 0.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (def.shape === 'dart') {
    // A swept arrowhead: dark outline, bright core.
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.moveTo(r * 1.25, 0);
    ctx.lineTo(-r * 0.9, -r * 0.85);
    ctx.lineTo(-r * 0.45, 0);
    ctx.lineTo(-r * 0.9, r * 0.85);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = main;
    ctx.beginPath();
    ctx.moveTo(r * 0.95, 0);
    ctx.lineTo(-r * 0.6, -r * 0.55);
    ctx.lineTo(-r * 0.3, 0);
    ctx.lineTo(-r * 0.6, r * 0.55);
    ctx.closePath();
    ctx.fill();
  } else if (def.shape === 'split') {
    // A splitter: two lobes pulling apart, a bright crack down the seam.
    // The lobes breathe apart as the ember throbs, hinting it will break.
    const lobeGap = r * 0.10 + Math.abs(Math.sin(time * 2.6 + seed)) * r * 0.08;
    const lobe = r * 0.72;
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.arc(-lobeGap, 0, lobe, 0, Math.PI * 2);
    ctx.arc(lobeGap, 0, lobe, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = main;
    ctx.beginPath();
    ctx.arc(-lobeGap, 0, lobe * 0.78, 0, Math.PI * 2);
    ctx.arc(lobeGap, 0, lobe * 0.78, 0, Math.PI * 2);
    ctx.fill();
    // The glowing seam between the lobes.
    ctx.strokeStyle = '#fff3c4';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -lobe * 0.7);
    ctx.lineTo(0, lobe * 0.7);
    ctx.stroke();
    // One ember eye in each lobe.
    ctx.fillStyle = '#fffde7';
    ctx.beginPath();
    ctx.arc(-lobeGap, -lobe * 0.2, r * 0.12, 0, Math.PI * 2);
    ctx.arc(lobeGap, -lobe * 0.2, r * 0.12, 0, Math.PI * 2);
    ctx.fill();
  } else if (def.shape === 'splinter') {
    // A splinter: a slim amber shard, pointing at the Core like a dart.
    // It turns with its own heading, so it reads as a fragment flying
    // off the splitter it hatched from rather than a second dart.
    ctx.rotate(Math.atan2(CORE.y - y, CORE.x - x));
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.moveTo(r * 1.5, 0);
    ctx.lineTo(-r * 0.8, -r * 0.7);
    ctx.lineTo(-r * 0.4, 0);
    ctx.lineTo(-r * 0.8, r * 0.7);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = main;
    ctx.beginPath();
    ctx.moveTo(r * 1.15, 0);
    ctx.lineTo(-r * 0.55, -r * 0.42);
    ctx.lineTo(-r * 0.25, 0);
    ctx.lineTo(-r * 0.55, r * 0.42);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fffde7';
    ctx.beginPath();
    ctx.arc(r * 0.3, 0, r * 0.18, 0, Math.PI * 2);
    ctx.fill();
  } else if (def.shape === 'hex') {
    // A rotating hexagon; a pale eye in the middle.
    ctx.fillStyle = shade;
    ctx.beginPath();
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2 + time * 0.4;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = main;
    ctx.beginPath();
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2 + time * 0.4;
      if (i === 0) ctx.moveTo(Math.cos(a) * r * 0.66, Math.sin(a) * r * 0.66);
      else ctx.lineTo(Math.cos(a) * r * 0.66, Math.sin(a) * r * 0.66);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#efe6ff';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.22, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Flare: a glowing four-point star.
    ctx.shadowColor = '#ffd54a';
    ctx.shadowBlur = 14;
    ctx.fillStyle = main;
    ctx.beginPath();
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      const rr = i % 2 === 0 ? r * 1.25 : r * 0.42;
      if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#fffde7';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// ── The Warden ─────────────────────────────────────────────────────────────

function paintWarden(ctx, state) {
  const ship = state.player;
  // Blink while phasing after a bump.
  if (ship.invuln > 0 && Math.floor(state.time * 14) % 2 === 0) return;

  ctx.save();
  ctx.translate(ship.x, ship.y);
  ctx.rotate(ship.aim);

  // Thruster flame. Its flicker is a pure function of game time, so a
  // frame is reproducible from the world state alone (no Math.random
  // anywhere in the render path).
  ctx.fillStyle = 'rgba(77, 208, 225, 0.35)';
  ctx.beginPath();
  ctx.moveTo(-10, -5);
  ctx.lineTo(-23 - 3 * Math.sin(state.time * 43 + 1.3), 0);
  ctx.lineTo(-10, 5);
  ctx.closePath();
  ctx.fill();

  // Hull: a swept dart, dark outline with a bright core and a lit cockpit.
  ctx.fillStyle = COLORS.playerDark;
  ctx.beginPath();
  ctx.moveTo(17, 0);
  ctx.lineTo(-11, -10);
  ctx.lineTo(-6, 0);
  ctx.lineTo(-11, 10);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = COLORS.player;
  ctx.beginPath();
  ctx.moveTo(14, 0);
  ctx.lineTo(-8, -7);
  ctx.lineTo(-4, 0);
  ctx.lineTo(-8, 7);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#e0f7fa';
  ctx.beginPath();
  ctx.arc(4, 0, 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // A breathing ring while Surge (rapid fire) is live.
  if (ship.surge > 0) {
    ctx.strokeStyle = 'rgba(77, 208, 225, 0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ship.x, ship.y, PLAYER.r + 8 + Math.sin(state.time * 8) * 2, 0, Math.PI * 2);
    ctx.stroke();
  }
}

// ── HUD ────────────────────────────────────────────────────────────────────

function paintHud(ctx, state) {
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  // Shields, top-left: a row of five hearts, filled up to the current count.
  ctx.fillStyle = COLORS.dim;
  ctx.font = textFont('bold', 12);
  ctx.fillText('S H I E L D S', 20, 24);
  for (let i = 0; i < 5; i += 1) {
    const x = 28 + i * 26;
    const y = 38;
    if (i < state.shields) {
      ctx.fillStyle = i === 0 && state.shields === 1 ? '#ff5252' : '#ff7043';
      heartOutline(ctx, x, y, 9);
      ctx.fill();
    } else {
      ctx.strokeStyle = 'rgba(154, 163, 192, 0.5)';
      ctx.lineWidth = 1.5;
      heartOutline(ctx, x, y, 9);
      ctx.stroke();
    }
  }

  // Score, top-centre, zero-padded to six digits.
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.dim;
  ctx.font = textFont('bold', 12);
  ctx.fillText('S C O R E', VIEW.w / 2, 24);
  ctx.fillStyle = COLORS.text;
  ctx.font = textFont('bold', 32);
  ctx.fillText(String(state.score).padStart(6, '0'), VIEW.w / 2, 56);

  // Combo meter under the score, with a progress bar to the next step.
  const mult = comboMultiplier(state);
  if (state.combo >= 2) {
    ctx.fillStyle = mult >= 3 ? '#ffd54a' : '#ffcc80';
    ctx.font = textFont('bold', 15);
    ctx.fillText(`COMBO x${mult}  (${state.combo})`, VIEW.w / 2, 78);
    const barWidth = 110;
    // Progress toward the next multiplier step (COMBO_STEP combo per step).
    const progress = (state.combo % COMBO_STEP) / COMBO_STEP;
    ctx.fillStyle = 'rgba(154, 163, 192, 0.35)';
    ctx.fillRect(VIEW.w / 2 - barWidth / 2, 86, barWidth, 5);
    ctx.fillStyle = '#ffd54a';
    ctx.fillRect(VIEW.w / 2 - barWidth / 2, 86, barWidth * progress, 5);
  }

  // Surge countdown, under the combo meter.
  if (state.player.surge > 0) {
    ctx.fillStyle = '#4dd0e1';
    ctx.font = textFont('bold', 14);
    ctx.fillText(`SURGE ${state.player.surge.toFixed(1)}s`, VIEW.w / 2, 102);
  }

  // Kill chain, under the surge line: the link count, a bar draining
  // over the window, and the bonus the next chained kill would pay.
  // It only shows while a chain is live, so a cold start stays clean.
  // The colour warms up once the chain reaches milestone territory.
  if (state.chain >= 2 && state.chainTimer > 0) {
    const chainBonus = chainBonusFor(state.chain + 1);
    ctx.fillStyle = state.chain >= 5 ? '#ffd54a' : '#ffab91';
    ctx.font = textFont('bold', 14);
    ctx.fillText(`CHAIN x${state.chain}  +${chainBonus} NEXT`, VIEW.w / 2, 122);
    const barWidth = 90;
    const fraction = Math.max(0, Math.min(1, state.chainTimer / CHAIN_WINDOW));
    ctx.fillStyle = 'rgba(154, 163, 192, 0.35)';
    ctx.fillRect(VIEW.w / 2 - barWidth / 2, 129, barWidth, 4);
    ctx.fillStyle = '#ff8a65';
    ctx.fillRect(VIEW.w / 2 - barWidth / 2, 129, barWidth * fraction, 4);
  }

  // Wave, top-right, with the hostiles still to come.
  ctx.textAlign = 'right';
  ctx.fillStyle = COLORS.dim;
  ctx.font = textFont('bold', 12);
  ctx.fillText('W A V E', VIEW.w - 20, 24);
  ctx.fillStyle = COLORS.text;
  ctx.font = textFont('bold', 28);
  ctx.fillText(String(state.wave), VIEW.w - 20, 54);
  ctx.fillStyle = COLORS.dim;
  ctx.font = textFont('bold', 12);
  const remaining = state.enemies.length + state.toSpawn;
  ctx.fillText(`HOSTILES ${remaining}`, VIEW.w - 20, 74);

  // Bottom-right key hint.
  ctx.fillStyle = 'rgba(154, 163, 192, 0.55)';
  ctx.font = textFont('normal', 11);
  ctx.fillText('P PAUSE  ·  M MUTE', VIEW.w - 16, VIEW.h - 14);
  ctx.textAlign = 'left';
}

// ── Banners and overlays ───────────────────────────────────────────────────

function paintBanner(ctx, state) {
  if (!state.banner) return;
  const banner = state.banner;
  // Fade in fast, hold, then fade out over the last 0.6s.
  const alpha = Math.min(1, banner.t / 0.6, (banner.dur - banner.t) / 0.25 + 0.4);
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.text;
  ctx.font = textFont('bold', 44);
  ctx.shadowColor = 'rgba(255, 179, 71, 0.8)';
  ctx.shadowBlur = 24;
  ctx.fillText(banner.text, VIEW.w / 2, 150);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffcc80';
  ctx.font = textFont('bold', 17);
  ctx.fillText(banner.sub, VIEW.w / 2, 178);
  ctx.restore();
}

function paintTitle(ctx, state) {
  // Drifters orbit the Core behind the panel.
  for (const drifter of state.drifters) {
    const angle = drifter.angle + state.time * drifter.speed;
    const x = CORE.x + Math.cos(angle) * drifter.orbit;
    const y = CORE.y + Math.sin(angle) * drifter.orbit * 0.62;
    paintHostile(ctx, drifter.kind, x, y, ENEMIES[drifter.kind].r * 0.9, state.time, drifter.angle, 0);
  }

  ctx.fillStyle = 'rgba(5, 7, 18, 0.55)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.textAlign = 'center';

  ctx.fillStyle = COLORS.core;
  ctx.font = textFont('bold', 72);
  ctx.shadowColor = 'rgba(255, 122, 60, 0.9)';
  ctx.shadowBlur = 34;
  ctx.fillText('EMBER CORE', VIEW.w / 2, 132);
  ctx.shadowBlur = 0;

  ctx.fillStyle = '#ffe0b2';
  ctx.font = textFont('bold', 20);
  ctx.fillText('DEFEND THE LAST SPARK', VIEW.w / 2, 168);

  ctx.fillStyle = COLORS.text;
  ctx.font = textFont('normal', 17);
  ctx.fillText('Cinders hunt the Core at the heart of the arena. Fly the Warden, burn them down,', VIEW.w / 2, 216);
  ctx.fillText('catch the falling embers — and do not let a single one touch the light.', VIEW.w / 2, 240);

  ctx.fillStyle = COLORS.dim;
  ctx.font = textFont('normal', 16);
  ctx.fillText('WASD / ARROWS — FLY      MOUSE — AIM      CLICK / SPACE — FIRE', VIEW.w / 2, 288);
  ctx.fillText('P — PAUSE      M — MUTE      R — RESTART', VIEW.w / 2, 312);

  const blink = 0.65 + 0.35 * Math.sin(state.time * 4);
  ctx.globalAlpha = blink;
  ctx.fillStyle = '#ffd54a';
  ctx.font = textFont('bold', 22);
  ctx.fillText('CLICK OR PRESS ENTER TO PLAY', VIEW.w / 2, 366);
  ctx.globalAlpha = 1;

  if (state.best > 0) {
    ctx.fillStyle = COLORS.dim;
    ctx.font = textFont('bold', 15);
    ctx.fillText(`BEST  ${state.best}`, VIEW.w / 2, 404);
  }
}

function paintGameOver(ctx, state) {
  ctx.fillStyle = 'rgba(5, 7, 18, 0.62)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.textAlign = 'center';

  ctx.fillStyle = '#ff5252';
  ctx.font = textFont('bold', 46);
  ctx.shadowColor = 'rgba(255, 82, 82, 0.7)';
  ctx.shadowBlur = 26;
  ctx.fillText('THE LIGHT GOES OUT', VIEW.w / 2, 118);
  ctx.shadowBlur = 0;

  ctx.fillStyle = COLORS.dim;
  ctx.font = textFont('bold', 16);
  ctx.fillText('G A M E   O V E R', VIEW.w / 2, 150);

  ctx.fillStyle = COLORS.dim;
  ctx.font = textFont('bold', 13);
  ctx.fillText('F I N A L   S C O R E', VIEW.w / 2, 198);
  ctx.fillStyle = COLORS.text;
  ctx.font = textFont('bold', 64);
  ctx.fillText(String(state.score), VIEW.w / 2, 262);

  ctx.fillStyle = '#ffcc80';
  ctx.font = textFont('bold', 19);
  ctx.fillText(`WAVE ${state.wave}   ·   ${state.kills} KILLS   ·   BEST ${state.best}`, VIEW.w / 2, 306);
  // The run's best streak, when the player ever chained one together.
  if (state.bestChain >= 2) {
    ctx.fillStyle = '#ffab91';
    ctx.font = textFont('bold', 16);
    ctx.fillText(`BEST CHAIN  x${state.bestChain}`, VIEW.w / 2, 334);
  }

  const blink = 0.65 + 0.35 * Math.sin(state.time * 4);
  ctx.globalAlpha = blink;
  ctx.fillStyle = '#ffd54a';
  ctx.font = textFont('bold', 21);
  ctx.fillText('PRESS R OR ENTER — INSTANT RESTART', VIEW.w / 2, 362);
  ctx.globalAlpha = 1;
}

function paintPaused(ctx) {
  ctx.fillStyle = 'rgba(5, 7, 18, 0.6)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.text;
  ctx.font = textFont('bold', 40);
  ctx.fillText('PAUSED', VIEW.w / 2, 220);
  ctx.fillStyle = COLORS.dim;
  ctx.font = textFont('normal', 17);
  ctx.fillText('Press P to resume', VIEW.w / 2, 252);
}

// ── Pickups, bullets, particles ────────────────────────────────────────────

function paintPickups(ctx, state) {
  for (const shard of state.shards) {
    // A dying shard blinks as its life runs out.
    const visible = shard.life < 1
      ? (Math.floor(state.time * 10) % 2 === 0 ? 0.35 : 1)
      : 1;
    ctx.globalAlpha = visible;
    ctx.fillStyle = '#ffd54a';
    ctx.shadowColor = '#ffd54a';
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(shard.x, shard.y, shard.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#fffde7';
    ctx.beginPath();
    ctx.arc(shard.x, shard.y, shard.r * 0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  for (const item of state.powerups) {
    const style = POWERUP_STYLE[item.type];
    const visible = item.life < 2
      ? (Math.floor(state.time * 8) % 2 === 0 ? 0.4 : 1)
      : 1;
    ctx.globalAlpha = visible;
    ctx.fillStyle = style.color;
    ctx.shadowColor = style.color;
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.arc(item.x, item.y, item.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    // First letter inside the orb, full name underneath it.
    ctx.fillStyle = '#0b1026';
    ctx.font = textFont('bold', 11);
    ctx.textAlign = 'center';
    ctx.fillText(style.label[0], item.x, item.y + 4);
    ctx.globalAlpha = 1;
    ctx.fillStyle = style.color;
    ctx.font = textFont('bold', 11);
    ctx.fillText(style.label, item.x, item.y - item.r - 7);
  }
}

function paintBullets(ctx, state) {
  for (const shot of state.bullets) {
    ctx.fillStyle = '#ffe082';
    ctx.shadowColor = '#ffb347';
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(shot.x, shot.y, shot.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  }
}

function paintEffects(ctx, state) {
  for (const spark of state.particles) {
    ctx.globalAlpha = Math.max(0, spark.life / spark.maxLife);
    ctx.fillStyle = spark.color;
    ctx.fillRect(spark.x - spark.size / 2, spark.y - spark.size / 2, spark.size, spark.size);
  }
  ctx.globalAlpha = 1;

  ctx.textAlign = 'center';
  for (const label of state.floaters) {
    ctx.globalAlpha = Math.max(0, label.life / label.maxLife);
    ctx.fillStyle = label.color;
    ctx.font = textFont('bold', label.size);
    ctx.fillText(label.text, label.x, label.y);
  }
  ctx.globalAlpha = 1;
}

// ── Frame ──────────────────────────────────────────────────────────────────

/** Draw one frame of the game. */
export function drawGame(ctx, state) {
  ctx.save();

  // Deterministic screen shake: a pure function of game time, so the same
  // world state always renders the same frame.
  if (state.shake > 0.2) {
    ctx.translate(
      Math.sin(state.time * 127.1) * state.shake * 0.5,
      Math.cos(state.time * 149.7) * state.shake * 0.5,
    );
  }

  paintBackdrop(ctx, state);
  paintCore(ctx, state);

  if (state.screen === 'title') {
    paintTitle(ctx, state);
    ctx.restore();
    return;
  }

  paintPickups(ctx, state);
  for (const foe of state.enemies) {
    paintHostile(ctx, foe.kind, foe.x, foe.y, foe.r, state.time, foe.seed, foe.hitFlash);
    // Bulwarks show a health bar once damaged.
    if (foe.maxHp > 1 && foe.hp < foe.maxHp) {
      ctx.fillStyle = 'rgba(154, 163, 192, 0.4)';
      ctx.fillRect(foe.x - 16, foe.y - foe.r - 10, 32, 4);
      ctx.fillStyle = ENEMIES[foe.kind].color;
      ctx.fillRect(foe.x - 16, foe.y - foe.r - 10, 32 * (foe.hp / foe.maxHp), 4);
    }
  }
  paintBullets(ctx, state);
  paintWarden(ctx, state);
  paintEffects(ctx, state);

  paintHud(ctx, state);
  paintBanner(ctx, state);

  // Core-hit flash: a red vignette closing in from the edges, fading out.
  if (state.flash > 0) {
    const vignette = ctx.createRadialGradient(CORE.x, CORE.y, 60, CORE.x, CORE.y, 520);
    vignette.addColorStop(0, 'rgba(255, 82, 82, 0)');
    vignette.addColorStop(1, `rgba(255, 82, 82, ${state.flash * 0.5})`);
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  }

  if (state.screen === 'over') paintGameOver(ctx, state);
  else if (state.screen === 'paused') paintPaused(ctx);
  ctx.restore();
}
