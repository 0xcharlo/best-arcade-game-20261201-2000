// EMBER CORE — everything the player sees. One job: draw the state the
// world owns — background, Core, hostiles, the Warden, the HUD and the
// title / pause / game-over overlays — on a 1280x480 canvas. No game logic
// lives here; it only reads.
import { COLORS, CORE, ENEMIES, PLAYER, POWERUP_STYLE, VIEW } from './config.js';
import { comboMultiplier } from './world.js';

function font(weight, size) {
  return `${weight} ${size}px "Trebuchet MS", "Segoe UI", Arial, sans-serif`;
}

function heartPath(ctx, x, y, s) {
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.9);
  ctx.bezierCurveTo(x - s * 1.2, y, x - s * 0.55, y - s, x, y - s * 0.35);
  ctx.bezierCurveTo(x + s * 0.55, y - s, x + s * 1.2, y, x, y + s * 0.9);
  ctx.closePath();
}

function drawBackground(ctx, state) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  g.addColorStop(0, COLORS.bgTop);
  g.addColorStop(1, COLORS.bgBottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  // Nebula blobs, fixed in place.
  const blobs = [
    { x: 180, y: 90, r: 190, c: 'rgba(94, 53, 177, 0.20)' },
    { x: 1080, y: 380, r: 210, c: 'rgba(194, 24, 91, 0.14)' },
    { x: 640, y: 240, r: 260, c: 'rgba(255, 122, 60, 0.07)' },
  ];
  for (const b of blobs) {
    const rg = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
    rg.addColorStop(0, b.c);
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(b.x - b.r, b.y - b.r, b.r * 2, b.r * 2);
  }
  // Stars, twinkling on their own phase.
  for (const s of state.stars) {
    const a = 0.35 + 0.65 * Math.abs(Math.sin(state.time * s.speed + s.phase));
    ctx.globalAlpha = a;
    ctx.fillStyle = '#dfe6ff';
    ctx.fillRect(s.x, s.y, s.r, s.r);
  }
  ctx.globalAlpha = 1;
  // Drifting ember motes.
  for (const m of state.motes) {
    const a = 0.25 + 0.45 * Math.abs(Math.sin(state.time * 1.3 + m.phase));
    ctx.globalAlpha = a;
    ctx.fillStyle = '#ffb347';
    ctx.beginPath();
    ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawCore(ctx, state) {
  const pulse = 1 + Math.sin(state.time * 2.4) * 0.06;
  const r = CORE.r * pulse;
  const glow = ctx.createRadialGradient(CORE.x, CORE.y, 0, CORE.x, CORE.y, r * 4.2);
  glow.addColorStop(0, 'rgba(255, 179, 71, 0.5)');
  glow.addColorStop(0.45, 'rgba(255, 122, 60, 0.16)');
  glow.addColorStop(1, 'rgba(255, 122, 60, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(CORE.x - r * 4.2, CORE.y - r * 4.2, r * 8.4, r * 8.4);
  // Outer ring.
  ctx.strokeStyle = 'rgba(255, 179, 71, 0.75)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(CORE.x, CORE.y, r + 9, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 179, 71, 0.25)';
  ctx.beginPath();
  ctx.arc(CORE.x, CORE.y, r + 16 + Math.sin(state.time * 1.7) * 3, 0, Math.PI * 2);
  ctx.stroke();
  // The ember itself.
  const body = ctx.createRadialGradient(CORE.x - 6, CORE.y - 8, 2, CORE.x, CORE.y, r);
  body.addColorStop(0, COLORS.coreHot);
  body.addColorStop(0.55, COLORS.core);
  body.addColorStop(1, '#e65100');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(CORE.x, CORE.y, r, 0, Math.PI * 2);
  ctx.fill();
  // Inner flame flicker.
  ctx.fillStyle = 'rgba(255, 243, 196, 0.9)';
  ctx.beginPath();
  const fl = 1 + Math.sin(state.time * 6.1) * 0.15;
  ctx.ellipse(CORE.x, CORE.y - 2, 7 * fl, 11 * fl, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawEnemyShape(ctx, kind, x, y, r, time, seed, hitFlash) {
  const def = ENEMIES[kind];
  ctx.save();
  ctx.translate(x, y);
  if (kind === 'dart') ctx.rotate(Math.atan2(CORE.y - y, CORE.x - x));
  else if (kind === 'flare') ctx.rotate(time * 2 + seed);
  else if (kind === 'cinder') ctx.rotate(Math.sin(time * 1.4 + seed) * 0.35);
  const body = hitFlash > 0 ? '#ffffff' : def.color;
  const dark = def.dark;
  if (def.shape === 'rock') {
    ctx.fillStyle = dark;
    ctx.beginPath();
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * Math.PI * 2 + seed;
      const rr = r * (0.8 + 0.28 * Math.abs(Math.sin(seed * 3 + i * 2.1)));
      if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath();
    ctx.arc(-r * 0.25, -r * 0.3, r * 0.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (def.shape === 'dart') {
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.moveTo(r * 1.25, 0);
    ctx.lineTo(-r * 0.9, -r * 0.85);
    ctx.lineTo(-r * 0.45, 0);
    ctx.lineTo(-r * 0.9, r * 0.85);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(r * 0.95, 0);
    ctx.lineTo(-r * 0.6, -r * 0.55);
    ctx.lineTo(-r * 0.3, 0);
    ctx.lineTo(-r * 0.6, r * 0.55);
    ctx.closePath();
    ctx.fill();
  } else if (def.shape === 'hex') {
    ctx.fillStyle = dark;
    ctx.beginPath();
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2 + time * 0.4;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = body;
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
    // flare: four-point star, glowing gold.
    ctx.shadowColor = '#ffd54a';
    ctx.shadowBlur = 14;
    ctx.fillStyle = body;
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

function drawPlayer(ctx, state) {
  const p = state.player;
  if (p.invuln > 0 && Math.floor(state.time * 14) % 2 === 0) return; // blink while phasing
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.aim);
  // Thruster glow. Its flicker is a pure function of game time, so a frame
  // is reproducible from the world state alone (no Math.random in the
  // render path).
  ctx.fillStyle = 'rgba(77, 208, 225, 0.35)';
  ctx.beginPath();
  ctx.moveTo(-10, -5);
  ctx.lineTo(-23 - 3 * Math.sin(state.time * 43 + 1.3), 0);
  ctx.lineTo(-10, 5);
  ctx.closePath();
  ctx.fill();
  // Hull: a swept dart.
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
  // Surge ring.
  if (p.surge > 0) {
    ctx.strokeStyle = 'rgba(77, 208, 225, 0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER.r + 8 + Math.sin(state.time * 8) * 2, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawHud(ctx, state) {
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  // Shields, top-left.
  ctx.fillStyle = COLORS.dim;
  ctx.font = font('bold', 12);
  ctx.fillText('S H I E L D S', 20, 24);
  for (let i = 0; i < 5; i += 1) {
    const x = 28 + i * 26;
    const y = 38;
    if (i < state.shields) {
      ctx.fillStyle = i === 0 && state.shields === 1 ? '#ff5252' : '#ff7043';
      heartPath(ctx, x, y, 9);
      ctx.fill();
    } else {
      ctx.strokeStyle = 'rgba(154, 163, 192, 0.5)';
      ctx.lineWidth = 1.5;
      heartPath(ctx, x, y, 9);
      ctx.stroke();
    }
  }
  // Score, top-centre.
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.dim;
  ctx.font = font('bold', 12);
  ctx.fillText('S C O R E', VIEW.w / 2, 24);
  ctx.fillStyle = COLORS.text;
  ctx.font = font('bold', 32);
  ctx.fillText(String(state.score).padStart(6, '0'), VIEW.w / 2, 56);
  // Combo under the score.
  const mult = comboMultiplier(state);
  if (state.combo >= 2) {
    ctx.fillStyle = mult >= 3 ? '#ffd54a' : '#ffcc80';
    ctx.font = font('bold', 15);
    ctx.fillText(`COMBO x${mult}  (${state.combo})`, VIEW.w / 2, 78);
    const w = 110;
    const progress = (state.combo % 8) / 8;
    ctx.fillStyle = 'rgba(154, 163, 192, 0.35)';
    ctx.fillRect(VIEW.w / 2 - w / 2, 86, w, 5);
    ctx.fillStyle = '#ffd54a';
    ctx.fillRect(VIEW.w / 2 - w / 2, 86, w * progress, 5);
  }
  if (state.player.surge > 0) {
    ctx.fillStyle = '#4dd0e1';
    ctx.font = font('bold', 14);
    ctx.fillText(`SURGE ${state.player.surge.toFixed(1)}s`, VIEW.w / 2, 102);
  }
  // Wave, top-right.
  ctx.textAlign = 'right';
  ctx.fillStyle = COLORS.dim;
  ctx.font = font('bold', 12);
  ctx.fillText('W A V E', VIEW.w - 20, 24);
  ctx.fillStyle = COLORS.text;
  ctx.font = font('bold', 28);
  ctx.fillText(String(state.wave), VIEW.w - 20, 54);
  ctx.fillStyle = COLORS.dim;
  ctx.font = font('bold', 12);
  const hostiles = state.enemies.length + state.toSpawn;
  ctx.fillText(`HOSTILES ${hostiles}`, VIEW.w - 20, 74);
  // Bottom-right hint.
  ctx.fillStyle = 'rgba(154, 163, 192, 0.55)';
  ctx.font = font('normal', 11);
  ctx.fillText('P PAUSE  ·  M MUTE', VIEW.w - 16, VIEW.h - 14);
  ctx.textAlign = 'left';
}

function drawBanner(ctx, state) {
  if (!state.banner) return;
  const b = state.banner;
  const alpha = Math.min(1, b.t / 0.6, (b.dur - b.t) / 0.25 + 0.4);
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.text;
  ctx.font = font('bold', 44);
  ctx.shadowColor = 'rgba(255, 179, 71, 0.8)';
  ctx.shadowBlur = 24;
  ctx.fillText(b.text, VIEW.w / 2, 150);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffcc80';
  ctx.font = font('bold', 17);
  ctx.fillText(b.sub, VIEW.w / 2, 178);
  ctx.restore();
}

function drawTitle(ctx, state) {
  // Drifters orbit the Core behind the panel.
  for (const d of state.drifters) {
    const a = d.angle + state.time * d.speed;
    const x = CORE.x + Math.cos(a) * d.orbit;
    const y = CORE.y + Math.sin(a) * d.orbit * 0.62;
    drawEnemyShape(ctx, d.kind, x, y, ENEMIES[d.kind].r * 0.9, state.time, d.angle, 0);
  }
  ctx.fillStyle = 'rgba(5, 7, 18, 0.55)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.core;
  ctx.font = font('bold', 72);
  ctx.shadowColor = 'rgba(255, 122, 60, 0.9)';
  ctx.shadowBlur = 34;
  ctx.fillText('EMBER CORE', VIEW.w / 2, 132);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffe0b2';
  ctx.font = font('bold', 20);
  ctx.fillText('DEFEND THE LAST SPARK', VIEW.w / 2, 168);
  ctx.fillStyle = COLORS.text;
  ctx.font = font('normal', 17);
  ctx.fillText('Cinders hunt the Core at the heart of the arena. Fly the Warden, burn them down,', VIEW.w / 2, 216);
  ctx.fillText('catch the falling embers — and do not let a single one touch the light.', VIEW.w / 2, 240);
  ctx.fillStyle = COLORS.dim;
  ctx.font = font('normal', 16);
  ctx.fillText('WASD / ARROWS — FLY      MOUSE — AIM      CLICK / SPACE — FIRE', VIEW.w / 2, 288);
  ctx.fillText('P — PAUSE      M — MUTE      R — RESTART', VIEW.w / 2, 312);
  const blink = 0.65 + 0.35 * Math.sin(state.time * 4);
  ctx.globalAlpha = blink;
  ctx.fillStyle = '#ffd54a';
  ctx.font = font('bold', 22);
  ctx.fillText('CLICK OR PRESS ENTER TO PLAY', VIEW.w / 2, 366);
  ctx.globalAlpha = 1;
  if (state.best > 0) {
    ctx.fillStyle = COLORS.dim;
    ctx.font = font('bold', 15);
    ctx.fillText(`BEST  ${state.best}`, VIEW.w / 2, 404);
  }
}

function drawGameOver(ctx, state) {
  ctx.fillStyle = 'rgba(5, 7, 18, 0.62)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff5252';
  ctx.font = font('bold', 46);
  ctx.shadowColor = 'rgba(255, 82, 82, 0.7)';
  ctx.shadowBlur = 26;
  ctx.fillText('THE LIGHT GOES OUT', VIEW.w / 2, 118);
  ctx.shadowBlur = 0;
  ctx.fillStyle = COLORS.dim;
  ctx.font = font('bold', 16);
  ctx.fillText('G A M E   O V E R', VIEW.w / 2, 150);
  ctx.fillStyle = COLORS.dim;
  ctx.font = font('bold', 13);
  ctx.fillText('F I N A L   S C O R E', VIEW.w / 2, 198);
  ctx.fillStyle = COLORS.text;
  ctx.font = font('bold', 64);
  ctx.fillText(String(state.score), VIEW.w / 2, 262);
  ctx.fillStyle = '#ffcc80';
  ctx.font = font('bold', 19);
  ctx.fillText(`WAVE ${state.wave}   ·   ${state.kills} KILLS   ·   BEST ${state.best}`, VIEW.w / 2, 306);
  const blink = 0.65 + 0.35 * Math.sin(state.time * 4);
  ctx.globalAlpha = blink;
  ctx.fillStyle = '#ffd54a';
  ctx.font = font('bold', 21);
  ctx.fillText('PRESS R OR ENTER — INSTANT RESTART', VIEW.w / 2, 362);
  ctx.globalAlpha = 1;
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(5, 7, 18, 0.6)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.text;
  ctx.font = font('bold', 40);
  ctx.fillText('PAUSED', VIEW.w / 2, 220);
  ctx.fillStyle = COLORS.dim;
  ctx.font = font('normal', 17);
  ctx.fillText('Press P to resume', VIEW.w / 2, 252);
}

/** Draw one frame of the game. */
export function drawGame(ctx, state) {
  ctx.save();
  if (state.shake > 0.2) {
    // Deterministic shake: a pure function of game time, so the same world
    // state always renders the same frame.
    ctx.translate(
      Math.sin(state.time * 127.1) * state.shake * 0.5,
      Math.cos(state.time * 149.7) * state.shake * 0.5,
    );
  }
  drawBackground(ctx, state);
  drawCore(ctx, state);

  if (state.screen === 'title') {
    drawTitle(ctx, state);
    ctx.restore();
    return;
  }

  for (const s of state.shards) {
    const blink = s.life < 1 ? (Math.floor(state.time * 10) % 2 === 0 ? 0.35 : 1) : 1;
    ctx.globalAlpha = blink;
    ctx.fillStyle = '#ffd54a';
    ctx.shadowColor = '#ffd54a';
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#fffde7';
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r * 0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  for (const u of state.powerups) {
    const style = POWERUP_STYLE[u.type];
    const blink = u.life < 2 ? (Math.floor(state.time * 8) % 2 === 0 ? 0.4 : 1) : 1;
    ctx.globalAlpha = blink;
    ctx.fillStyle = style.color;
    ctx.shadowColor = style.color;
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.arc(u.x, u.y, u.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#0b1026';
    ctx.font = font('bold', 11);
    ctx.textAlign = 'center';
    ctx.fillText(style.label[0], u.x, u.y + 4);
    ctx.globalAlpha = 1;
    ctx.fillStyle = style.color;
    ctx.font = font('bold', 11);
    ctx.fillText(style.label, u.x, u.y - u.r - 7);
  }
  for (const e of state.enemies) {
    drawEnemyShape(ctx, e.kind, e.x, e.y, e.r, state.time, e.seed, e.hitFlash);
    if (e.maxHp > 1 && e.hp < e.maxHp) {
      ctx.fillStyle = 'rgba(154, 163, 192, 0.4)';
      ctx.fillRect(e.x - 16, e.y - e.r - 10, 32, 4);
      ctx.fillStyle = '#b388ff';
      ctx.fillRect(e.x - 16, e.y - e.r - 10, 32 * (e.hp / e.maxHp), 4);
    }
  }
  for (const b of state.bullets) {
    ctx.fillStyle = '#ffe082';
    ctx.shadowColor = '#ffb347';
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  }
  drawPlayer(ctx, state);
  for (const pt of state.particles) {
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = pt.color;
    ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  for (const f of state.floaters) {
    ctx.globalAlpha = Math.max(0, f.life / f.maxLife);
    ctx.fillStyle = f.color;
    ctx.font = font('bold', f.size);
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;

  drawHud(ctx, state);
  drawBanner(ctx, state);

  // Core-hit flash: a red vignette that fades.
  if (state.flash > 0) {
    const g = ctx.createRadialGradient(CORE.x, CORE.y, 60, CORE.x, CORE.y, 520);
    g.addColorStop(0, 'rgba(255, 82, 82, 0)');
    g.addColorStop(1, `rgba(255, 82, 82, ${state.flash * 0.5})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  }

  if (state.screen === 'over') drawGameOver(ctx, state);
  else if (state.screen === 'paused') drawPaused(ctx);
  ctx.restore();
}
