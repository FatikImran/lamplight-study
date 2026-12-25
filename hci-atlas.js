"use strict";

window.hciAtlas = (() => {
  const cx = 420;
  const cy = 177;
  const turn = Math.PI * 2;
  const colors = ["#ffd79b", "#8ee4ea", "#e1aaff", "#ffada0"];
  const rings = [43, 70, 99, 130];
  const stars = rings.flatMap((radius, ring) => Array.from({ length: 6 }, (_, index) => {
    const angle = (index + ring / 4) * turn / 6 - Math.PI / 2;
    return { x: cx + Math.cos(angle) * radius, y: cy + Math.sin(angle) * radius, color: colors[ring] };
  }));
  const dust = Array.from({ length: 150 }, (_, index) => ({
    x: (index * 137.38) % 840, y: (index * index * 17.971) % 356, size: index % 9 ? 0.7 : 1.4
  }));

  function glow(ctx, x, y, radius, color, strength) {
    const light = ctx.createRadialGradient(x, y, 0, x, y, radius);
    light.addColorStop(0, color);
    light.addColorStop(1, color + "00");
    ctx.globalAlpha = strength;
    ctx.fillStyle = light;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    ctx.globalAlpha = 1;
  }

  function circle(ctx, x, y, radius, fill, stroke) {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, turn);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.stroke();
    }
  }

  function line(ctx, x, y, endX, endY, color) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(endX, endY);
    ctx.strokeStyle = color;
    ctx.stroke();
  }

  function draw(ctx, selected, completed, fraction, time, celebration) {
    const done = new Set(completed);
    const allLit = done.size === stars.length;
    ctx.fillStyle = "#090d21";
    ctx.fillRect(0, 0, 840, 356);
    glow(ctx, cx - 108, 190, 270, "#2e427d", 0.75);
    glow(ctx, cx + 130, 119, 220, "#522760", 0.55);
    glow(ctx, cx, cy, 145, "#356e83", done.size / stars.length * 0.42);
    for (const [index, speck] of dust.entries()) {
      ctx.globalAlpha = 0.27 + 0.16 * Math.sin(time * 1.5 + index);
      ctx.fillStyle = index % 3 ? "#d0dff7" : "#ffc5ad";
      ctx.fillRect(speck.x, speck.y, speck.size, speck.size);
    }
    ctx.globalAlpha = 1;

    ctx.lineWidth = 1;
    circle(ctx, cx, cy, 149, "#11172d90", "#728aae70");
    circle(ctx, cx, cy, 142, null, "#d0af784f");
    for (let index = 0; index < 72; index += 1) {
      const angle = index * turn / 72;
      const radius = index % 6 ? 145 : 142;
      line(ctx, cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius,
        cx + Math.cos(angle) * 149, cy + Math.sin(angle) * 149, "#e4c99b75");
    }
    for (const radius of rings) circle(ctx, cx, cy, radius, null, "#9eb6e239");

    for (const [index, star] of stars.entries()) {
      const neighbor = index % 6 === 5 ? index - 5 : index + 1;
      if (done.has(index + 1) && done.has(neighbor + 1)) {
        line(ctx, star.x, star.y, stars[neighbor].x, stars[neighbor].y, star.color + "94");
      }
      if (allLit && index >= 6) line(ctx, star.x, star.y, stars[index - 6].x, stars[index - 6].y, "#bbdcea49");
    }

    const target = stars[selected - 1];
    if (target) {
      const reach = celebration === null ? fraction : 1;
      const px = cx + (target.x - cx) * reach;
      const py = cy + (target.y - cy) * reach;
      line(ctx, cx, cy, target.x, target.y, target.color + "42");
      ctx.lineWidth = 2;
      line(ctx, cx, cy, px, py, target.color);
      glow(ctx, px, py, 16, target.color, 0.62);
      ctx.lineWidth = 1;
    }

    for (const [index, star] of stars.entries()) {
      const lit = done.has(index + 1);
      const active = index + 1 === selected;
      if (lit) glow(ctx, star.x, star.y, 20, star.color, 0.48);
      if (active) circle(ctx, star.x, star.y, 11 + 1.5 * Math.sin(time * 4), null, star.color);
      circle(ctx, star.x, star.y, lit ? 3.3 : 2.5, lit ? "#fff6df" : "#354862", lit ? star.color : "#91a4c28c");
      if (active && !lit) {
        ctx.fillStyle = "#fff1df";
        ctx.font = "10px Georgia, serif";
        ctx.textAlign = "center";
        ctx.fillText(String(selected).padStart(2, "0"), star.x, star.y + 23);
      }
    }

    const orbit = time * 0.54;
    glow(ctx, cx, cy, 29 + done.size * 0.55, "#9ae9ef", 0.56);
    circle(ctx, cx, cy, 16, "#1c304a", "#6bc2d7");
    circle(ctx, cx + Math.cos(orbit) * 16, cy + Math.sin(orbit) * 16, 2, "#ffda9d");
    circle(ctx, cx, cy, 5, "#e2fdff");

    if (celebration !== null) {
      const burst = target ?? { x: cx, y: cy, color: "#ffe0a4" };
      ctx.globalAlpha = 1 - celebration;
      circle(ctx, burst.x, burst.y, 7 + celebration * (allLit ? 145 : 35), null, burst.color);
      for (let index = 0; index < 12; index += 1) {
        const angle = index * turn / 12;
        const radius = 8 + celebration * (32 + index % 4 * 6);
        circle(ctx, burst.x + Math.cos(angle) * radius, burst.y + Math.sin(angle) * radius, 1.3, burst.color);
      }
      ctx.globalAlpha = 1;
    }
  }

  return { draw };
})();
