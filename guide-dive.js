"use strict";

window.guideDive = (() => {
  const width = 840;
  const height = 356;
  const sectors = ["#7deeee", "#91e6bb", "#c0e49c", "#efd093", "#f0a896", "#dca8dc", "#b3bcff"];
  const points = sectors.flatMap((color, band) => Array.from({ length: 12 }, (_, slot) => {
    const column = band % 2 ? 11 - slot : slot;
    return { x: 170 + column * 45, y: 86 + band * 32 + 6 * Math.sin(column * 0.85 + band), color };
  }));
  const sediment = Array.from({ length: 95 }, (_, index) => ({
    x: (index * 169.19) % width, y: (index * index * 83.73) % height, size: index % 8 ? 1 : 2
  }));

  function ellipse(ctx, x, y, rx, ry, fill, stroke) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.stroke();
    }
  }

  function glow(ctx, x, y, radius, color) {
    const light = ctx.createRadialGradient(x, y, 0, x, y, radius);
    light.addColorStop(0, color + "86");
    light.addColorStop(1, color + "00");
    ctx.fillStyle = light;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }

  function trench(ctx, depth, amplitude, color) {
    ctx.beginPath();
    ctx.moveTo(0, height);
    for (let x = 0; x <= width; x += 12) {
      const edge = Math.pow(Math.abs(x - width / 2) / (width / 2), 2);
      const y = depth - edge * amplitude + 12 * Math.sin(x * 0.021) + 5 * Math.sin(x * 0.075);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(width, height);
    ctx.fillStyle = color;
    ctx.fill();
  }

  function drawSubmersible(ctx, x, y, target, time) {
    const drift = Math.sin(time * 2.4) * 2;
    ctx.save();
    ctx.translate(x, y + drift);
    const beam = ctx.createLinearGradient(12, 0, target.x - x + 26, target.y - y + 8);
    beam.addColorStop(0, "#ffeab48f");
    beam.addColorStop(1, "#63dce900");
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(9, 0);
    ctx.lineTo(target.x - x + 40, target.y - y - 19);
    ctx.lineTo(target.x - x + 40, target.y - y + 19);
    ctx.fill();
    ellipse(ctx, -12, 3, 10, 5, "#4a655e", "#152633");
    ellipse(ctx, 0, 2, 13, 8, "#e4ae67", "#613d36");
    ellipse(ctx, 2, 0, 6, 6, "#b6ecde", "#643c36");
    ellipse(ctx, 3, -2, 2, 1.5, "#f2ffec");
    ellipse(ctx, 12, 3, 3, 2, "#ffefb8");
    ctx.restore();
  }

  function draw(ctx, selected, completed, fraction, time, burst) {
    const done = new Set(completed);
    const charted = done.size === points.length;
    const water = ctx.createLinearGradient(0, 0, 0, height);
    water.addColorStop(0, "#103d52");
    water.addColorStop(0.45, "#0a253a");
    water.addColorStop(1, "#081022");
    ctx.fillStyle = water;
    ctx.fillRect(0, 0, width, height);
    glow(ctx, 490 + Math.sin(time * 0.34) * 22, 3, 260, "#297d97");
    trench(ctx, 360, 240, "#0b2b3d");
    trench(ctx, 385, 195, "#0a2031");
    trench(ctx, 421, 223, "#071725");

    ctx.fillStyle = "#aae7e65c";
    for (const speck of sediment) {
      ctx.fillRect((speck.x + time * 5 * speck.size) % width, (speck.y + height - (time * 2 % height)) % height,
        speck.size, speck.size);
    }

    ctx.lineWidth = 1;
    for (const side of [-1, 1]) {
      for (let stem = 0; stem < 9; stem += 1) {
        const x = 420 + side * (275 + 12 * stem);
        const length = 29 + stem * 3 + 13 * Math.sin(stem * 2);
        ctx.beginPath();
        ctx.moveTo(x, height);
        ctx.quadraticCurveTo(x + side * 8, height - length * 0.5,
          x + Math.sin(time * 1.2 + stem) * 12, height - length);
        ctx.strokeStyle = stem % 2 ? "#29615b95" : "#45847570";
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
    ctx.lineWidth = 1;

    for (const [index, point] of points.entries()) {
      const prior = points[index - 1];
      const lit = done.has(index + 1);
      if (prior) {
        ctx.beginPath();
        ctx.moveTo(prior.x, prior.y);
        ctx.lineTo(point.x, point.y);
        ctx.strokeStyle = lit && done.has(index) ? point.color + "c0" : "#7cbbcf34";
        ctx.stroke();
      }
      if (lit) glow(ctx, point.x, point.y, charted ? 17 : 11, point.color);
      ellipse(ctx, point.x, point.y, lit ? 3.4 : 2, lit ? 3.4 : 2, lit ? point.color : "#416477");
    }

    const target = points[selected - 1];
    if (target) {
      const prior = points[selected - 2] ?? { x: target.x - 47, y: target.y - 19 };
      const reach = burst === null ? fraction : 1;
      const x = prior.x + (target.x - prior.x) * reach;
      const y = prior.y + (target.y - prior.y) * reach;
      glow(ctx, target.x, target.y, 23, target.color);
      const ping = burst ?? (time * 0.75) % 1;
      ellipse(ctx, target.x, target.y, 5 + 19 * ping, 5 + 19 * ping, null, target.color + "86");
      drawSubmersible(ctx, x, y - 12, target, time);
      if (burst !== null) {
        ctx.globalAlpha = 1 - burst;
        ellipse(ctx, target.x, target.y, 7 + burst * 42, 7 + burst * 42, null, "#fff7c3");
        ctx.globalAlpha = 1;
      }
    } else if (charted) {
      glow(ctx, 420, 65, 110, "#8afced");
      drawSubmersible(ctx, 420, 58, { x: 430, y: 121 }, time);
    }

    ctx.fillStyle = "#daeceb";
    ctx.font = "15px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText(charted ? "The Sunken Chart is mapped" : "Sector " + (Math.floor((selected - 1) / 12) + 1) +
      " of 7  ·  Page " + selected + " of 84  ·  " + done.size + " beacons lit", width / 2, 332);
  }

  return { draw };
})();
