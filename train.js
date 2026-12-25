"use strict";

window.trainScene = (() => {
  const initialYaw = -1.04;
  let yaw = initialYaw;
  let pitch = -.04;
  let redraw = () => {};
  let dragging = null;
  let locked = false;
  let attached = null;
  let lookFrame = 0;
  const engines = new WeakMap();
  const tileLength = 84;
  const trackSpeed = 33;

  function rotate(dx, dy) {
    yaw = Math.max(-1.72, Math.min(1.02, yaw + dx));
    pitch = Math.max(-.56, Math.min(.65, pitch + dy));
    if (!lookFrame) {
      lookFrame = requestAnimationFrame(() => {
        lookFrame = 0;
        if (attached?.isConnected) redraw();
      });
    }
  }

  document.addEventListener("mousemove", (event) => {
    if (locked) rotate(event.movementX * .0034, event.movementY * .0034);
    else if (dragging) {
      rotate((event.clientX - dragging.x) * .007, (event.clientY - dragging.y) * .007);
      dragging = { x: event.clientX, y: event.clientY };
    }
  });
  window.addEventListener("mouseup", () => { dragging = null; });
  window.addEventListener("blur", () => { dragging = null; });
  document.addEventListener("pointerlockchange", () => {
    const wasLocked = locked;
    locked = document.pointerLockElement === attached;
    dragging = null;
    if (wasLocked && !locked && attached?.isConnected) {
      document.dispatchEvent(new Event("train-look-released"));
    }
  });

  function attach(canvas, paint) {
    attached = canvas;
    redraw = paint;
    canvas.addEventListener("mousedown", (event) => {
      if (event.button !== 0 || locked || document.body.hasAttribute("data-menu-open")) return;
      dragging = { x: event.clientX, y: event.clientY };
    });
    canvas.addEventListener("click", () => {
      if (locked || document.body.hasAttribute("data-menu-open")) return;
      try {
        canvas.requestPointerLock?.()?.catch(() => {});
      } catch { /* Drag to look remains available. */ }
    });
    const display = document.createElement("div");
    display.className = "train-display";
    display.innerHTML = '<small>CROWN EXPRESS &nbsp; / &nbsp; CROWN STATION</small><strong></strong><i></i>';
    canvas.after(display);
    const hint = document.createElement("div");
    hint.className = "train-hint";
    hint.textContent = "Click the carriage to look around";
    canvas.after(hint);
    canvas.addEventListener("mousedown", () => { hint.hidden = true; }, { once: true });
    engines.set(canvas, { display, renderer: makeRenderer(canvas) });
  }

  function makeRenderer(canvas) {
    const gl = canvas.getContext("webgl", { alpha: false, antialias: true });
    if (!gl) return null;
    const program = gl.createProgram();
    const compile = (type, source) => {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      return shader;
    };
    gl.attachShader(program, compile(gl.VERTEX_SHADER, `
      attribute vec3 aPosition;
      attribute vec3 aColor;
      uniform vec2 uYaw;
      uniform vec2 uPitch;
      uniform float uAspect;
      uniform float uSway;
      uniform float uShift;
      varying vec3 vColor;
      varying float vDepth;
      void main() {
        vec3 p = aPosition - vec3(-0.95, 1.29 + uSway, 0.38);
        p.z += uShift;
        float x = uYaw.x * p.x - uYaw.y * p.z;
        float z = uYaw.y * p.x + uYaw.x * p.z;
        float y = uPitch.x * p.y + uPitch.y * z;
        float d = uPitch.x * z - uPitch.y * p.y;
        gl_Position = vec4(x * 1.20 / uAspect, y * 1.20, d * 1.0005 - 0.075, d);
        vColor = aColor;
        vDepth = d;
      }`));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, `
      precision mediump float;
      uniform vec3 uSky;
      uniform vec3 uLight;
      varying vec3 vColor;
      varying float vDepth;
      void main() {
        float fog = clamp((vDepth - 12.0) / 115.0, 0.0, 0.83);
        gl_FragColor = vec4(mix(vColor * uLight, uSky, fog), 1.0);
      }`));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
    const vertex = gl.getAttribLocation(program, "aPosition");
    const color = gl.getAttribLocation(program, "aColor");
    const yawAt = gl.getUniformLocation(program, "uYaw");
    const pitchAt = gl.getUniformLocation(program, "uPitch");
    const aspectAt = gl.getUniformLocation(program, "uAspect");
    const swayAt = gl.getUniformLocation(program, "uSway");
    const shiftAt = gl.getUniformLocation(program, "uShift");
    const skyAt = gl.getUniformLocation(program, "uSky");
    const lightAt = gl.getUniformLocation(program, "uLight");
    const daylight = [
      [[.58, .69, .74], [1, 1, 1]],
      [[.83, .41, .32], [1.09, .73, .61]],
      [[.032, .050, .12], [.18, .25, .43]],
      [[.76, .44, .47], [.91, .69, .78]],
      [[.58, .69, .74], [1, 1, 1]]
    ];
    function bufferMesh(vertices) {
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.STATIC_DRAW);
      return { buffer, count: vertices.length / 6 };
    }
    const interior = bufferMesh(buildCarriage());
    const horizon = bufferMesh(buildVista());
    const trackside = bufferMesh(buildTrackTile());
    const station = bufferMesh(buildStation());
    gl.enable(gl.DEPTH_TEST);
    let travel = 0;
    let lastTime = null;
    let wasMoving = false;
    return (fraction, time, moving) => {
      if (gl.isContextLost()) return;
      if (moving && wasMoving && lastTime !== null) {
        travel = (travel + Math.min(.1, Math.max(0, (time - lastTime) / 1000)) * trackSpeed) % tileLength;
      }
      lastTime = time;
      wasMoving = moving;
      gl.viewport(0, 0, canvas.width, canvas.height);
      const hour = Math.max(0, Math.min(4, fraction * 4));
      const index = Math.min(3, Math.floor(hour));
      const blend = hour - index;
      const eased = blend * blend * (3 - 2 * blend);
      const [sky, light] = daylight[index].map((color, channel) =>
        color.map((value, component) => value + (daylight[index + 1][channel][component] - value) * eased));
      gl.clearColor(...sky, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(program);
      gl.uniform2f(yawAt, Math.cos(yaw), Math.sin(yaw));
      gl.uniform2f(pitchAt, Math.cos(pitch), Math.sin(pitch));
      gl.uniform1f(aspectAt, canvas.width / canvas.height);
      gl.uniform1f(swayAt, moving ? .012 * Math.sin(time / 480) : 0);
      gl.uniform3f(skyAt, ...sky);
      gl.uniform3f(lightAt, ...light);
      const drawMesh = ({ buffer, count }, shift = 0) => {
        gl.uniform1f(shiftAt, shift);
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.enableVertexAttribArray(vertex);
        gl.enableVertexAttribArray(color);
        gl.vertexAttribPointer(vertex, 3, gl.FLOAT, false, 24, 0);
        gl.vertexAttribPointer(color, 3, gl.FLOAT, false, 24, 12);
        gl.drawArrays(gl.TRIANGLES, 0, count);
      };
      drawMesh(horizon);
      for (let tile = -1; tile <= 2; tile += 1) drawMesh(trackside, tile * tileLength - travel);
      if (fraction > .86) drawMesh(station, 28 - (fraction - .86) * 200);
      gl.uniform3f(lightAt, 1, .96, .90);
      drawMesh(interior);
    };
  }

  function mesh() {
    const vertices = [];
    const tint = (color, amount) => color.map((channel) => Math.min(1, channel * amount));
    const tri = (a, b, c, color) => {
      for (const vertex of [a, b, c]) vertices.push(...vertex, ...color);
    };
    const quad = (a, b, c, d, color) => {
      tri(a, b, c, color);
      tri(a, c, d, color);
    };
    function box(x, y, z, w, h, depth, color) {
      const a = [x, y, z], b = [x+w, y, z], c = [x+w, y+h, z], d = [x, y+h, z];
      const e = [x, y, z+depth], f = [x+w, y, z+depth], g = [x+w, y+h, z+depth], k = [x, y+h, z+depth];
      quad(a,b,c,d,tint(color,.91)); quad(e,f,g,k,color); quad(a,e,k,d,tint(color,.72));
      quad(b,f,g,c,tint(color,.81)); quad(d,c,g,k,tint(color,1.15)); quad(a,b,f,e,tint(color,.65));
    }
    function cylinder(x, y, z, radius, height, color, topRadius = radius) {
      for (let segment = 0; segment < 12; segment += 1) {
        const a = segment * Math.PI / 6;
        const b = a + Math.PI / 6;
        const ax = Math.cos(a), az = Math.sin(a), bx = Math.cos(b), bz = Math.sin(b);
        const topA = [x+topRadius*ax,y+height,z+topRadius*az];
        const topB = [x+topRadius*bx,y+height,z+topRadius*bz];
        quad([x+radius*ax,y,z+radius*az],[x+radius*bx,y,z+radius*bz],topB,topA,tint(color,.78+.22*Math.cos(a)));
        tri([x,y+height,z],topA,topB,tint(color,1.12));
      }
    }
    return { vertices, box, tri, quad, cylinder };
  }

  function buildCarriage() {
    const { vertices, box, cylinder } = mesh();
    const walnut = [.39,.235,.18];
    const brass = [.72,.54,.32];
    const velvet = [.16,.34,.36];
    const cream = [.67,.58,.46];
    const ivory = [.79,.76,.63];
    const dark = [.17,.15,.19];
    box(-1.68,-.11,-9,3.36,.11,21,[.29,.23,.23]);
    box(-1.68,2.48,-9,3.36,.16,21,cream);
    box(-.30,.001,-9,.60,.015,21,[.48,.24,.24]);
    for (let z=-9; z<12; z+=.27) {
      box(-1.59,.002,z,1.23,.006,.012,dark);
      box(.36,.002,z,1.23,.006,.012,dark);
    }
    for (const side of [-1,1]) {
      const x = side < 0 ? -1.69 : 1.58;
      box(x,0,-9,.11,.83,21,walnut);
      box(x,1.99,-9,.11,.50,21,cream);
      box(x,.80,-9,.14,.065,21,brass);
      box(x,1.98,-9,.14,.055,21,brass);
      for (let z=-8.6; z<12; z+=2.70) {
        box(x,.83,z,.11,1.16,.46,walnut);
        box(x,.82,z+.46,.12,1.20,.043,brass);
        box(x,.82,z+2.64,.12,1.20,.045,brass);
        box(x,.86,z+1.55,.06,1.13,.024,brass);
        box(x,.08,z+.03,.13,.62,.37,[.48,.29,.22]);
      }
    }

    function seat(cx, z, facing) {
      const dz = facing > 0 ? 0 : .47;
      box(cx-.48,.34,z,.96,.23,.60,velvet);
      box(cx-.49,.56,z+dz,.98,.89,.16,velvet);
      box(cx-.36,1.22,z+dz-.009,.72,.19,.18,ivory);
      box(cx-.52,.62,z+.12,.055,.075,.48,walnut);
      box(cx+.47,.62,z+.12,.055,.075,.48,walnut);
      for (const x of [cx-.32,cx+.32]) box(x,.03,z+.14,.067,.34,.07,dark);
      for (let stripe=0; stripe<10; stripe+=1) {
        box(cx-.41+stripe*.088,.66,z+dz+.161,.013,.53,.006,[.21,.42,.42]);
        box(cx-.41+stripe*.088,.66,z+dz-.006,.013,.53,.006,[.21,.42,.42]);
      }
    }
    for (let z=-7.6; z<11; z+=2.7) {
      if (Math.abs(z-.5) > .4) seat(-1.02,z,1);
      seat(1.02,z,1);
      seat(1.02,z+1.43,-1);
      if (Math.abs(z-1.9) > .35) seat(-1.02,z+1.43,-1);
      box(-.61,2.33,z,.18,.035,1.2,brass);
      box(-.60,2.30,z+.1,.16,.045,1.0,[.98,.83,.57]);
    }
    seat(-1.02,-.33,1);
    seat(-1.02,1.75,-1);
    box(-1.60,.73,.87,.94,.064,.63,[.60,.40,.27]);
    box(-1.60,.70,.86,.95,.032,.65,brass);
    box(-1.51,.15,1.12,.065,.58,.065,walnut);
    box(-1.38,.796,1.09,.32,.009,.21,[.83,.78,.65]);
    for (let line=0; line<5; line+=1) box(-1.34,.806,1.12+line*.029,.21-line*.015,.002,.005,[.35,.30,.28]);
    cylinder(-.90,.798,1.17,.108,.012,ivory);
    cylinder(-.90,.81,1.17,.055,.101,[.69,.64,.51],.074);
    cylinder(-.90,.91,1.17,.058,.002,[.29,.18,.13]);
    for (const z of [-8.99,11.91]) {
      box(-1.67,0,z,3.34,2.48,.09,walnut);
      box(-.42,.13,z+.10,.84,2.15,.022,brass);
      box(-.39,.16,z+.13,.78,2.08,.026,dark);
      box(-.24,1.18,z+.16,.48,.89,.028,[.34,.43,.48]);
    }
    return vertices;
  }

  function noise(value) {
    const hash = Math.sin(value * 38.45 + 1.8) * 43758.54;
    return hash - Math.floor(hash);
  }

  function buildVista() {
    const { vertices, box, quad } = mesh();
    box(-155, -1.37, -150, 310, .09, 300, [.35,.42,.36]);
    for (const side of [-1, 1]) {
      for (let ridge = 0; ridge < 3; ridge += 1) {
        const x = side * (29 + ridge * 24);
        const tile = 11 + ridge * 9;
        for (let index = -13; index < 14; index += 1) {
          const z = index * tile;
          const a = 2 + noise(index + ridge * 90) * (6 + ridge * 7);
          const b = 2 + noise(index + 1 + ridge * 90) * (6 + ridge * 7);
          quad([x,-1.29,z], [x,a,z], [x,b,z+tile], [x,-1.29,z+tile],
            [.37+ridge*.047,.45+ridge*.047,.44+ridge*.063]);
          quad([side*(Math.abs(x)-15),-1.29,z], [x,a,z], [x,b,z+tile], [side*(Math.abs(x)-15),-1.29,z+tile],
            [.33+ridge*.049,.41+ridge*.049,.37+ridge*.067]);
        }
      }
    }
    for (const x of [-.64,.56]) box(x,-1.12,-120,.075,.085,240,[.58,.54,.49]);
    return vertices;
  }

  function buildTrackTile() {
    const { vertices, box, tri } = mesh();
    for (const side of [-1, 1]) {
      for (let index = 0; index < 23; index += 1) {
        const z = 2.5 + index * 3.5;
        const seed = index + side * 23;
        const x = side * (4.8 + noise(seed) * 19);
        const h = 1.4 + noise(seed + 2) * 4;
        box(x-.08,-1.3,z-.08,.16,h*.62,.16,[.25,.22,.17]);
        for (let layer = 0; layer < 3; layer += 1) {
          const y = -.96 + h * (.18 + layer * .22);
          const r = h * (.25-layer*.046);
          const tip = [x,y+h*.51,z];
          tri([x-r,y,z-r], [x+r,y,z-r], tip, [.20,.34,.30]);
          tri([x-r,y,z+r], [x+r,y,z+r], tip, [.23,.38,.32]);
          tri([x-r,y,z-r], [x-r,y,z+r], tip, [.27,.40,.32]);
          tri([x+r,y,z-r], [x+r,y,z+r], tip, [.17,.29,.26]);
        }
      }
      for (let post = 0; post < 7; post += 1) {
        const z = 5 + post * 12;
        box(side*2.7,-1.24,z,.09,1.58,.11,[.42,.38,.29]);
        box(side*2.7-.04,.12,z-.03,.17,.17,.17,[.83,.78,.59]);
      }
    }
    const sleeperCount = 70;
    for (let sleeper = 0; sleeper < sleeperCount; sleeper += 1) {
      box(-1.18,-1.24,sleeper*tileLength/sleeperCount,2.36,.08,.21,[.31,.25,.22]);
    }
    return vertices;
  }

  function buildStation() {
    const { vertices, box, cylinder } = mesh();
    box(-5.8,-1.29,-9,3.78,.66,31,[.56,.50,.42]);
    box(-2.22,-.64,-9,.18,.07,31,[.83,.67,.43]);
    box(-9.4,-.64,0,3.68,3.0,13,[.64,.42,.29]);
    box(-9.67,2.29,-.24,4.25,.18,13.48,[.34,.25,.28]);
    for (let door = 0; door < 4; door += 1) box(-5.71,-.60,1+door*3,.027,1.95,1.1,[.30,.32,.34]);
    for (let post = 0; post < 5; post += 1) cylinder(-2.9,-.63,-3+post*3.8,.085,2.91,[.32,.27,.24]);
    box(-5.94,2.25,-3.4,3.27,.14,16.2,[.45,.34,.29]);
    return vertices;
  }

  function draw({ canvas }, fraction, now, motion, finished) {
    const engine = engines.get(canvas);
    if (!engine) return;
    const cssPixels = Math.max(1, canvas.clientWidth * canvas.clientHeight);
    const ratio = Math.min(devicePixelRatio || 1, Math.sqrt(1600000 / cssPixels));
    const width = Math.max(1, Math.round(canvas.clientWidth * ratio));
    const height = Math.max(1, Math.round(canvas.clientHeight * ratio));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    engine.renderer?.(fraction, now, motion && !finished && fraction < 1);
    const remaining = Math.max(0, (1 - fraction) * 120);
    const distance = Math.max(.1, remaining).toFixed(1).replace(/.0$/, "");
    const status = finished ? "Arrived" : remaining ? distance + " km remaining" : "At the platform";
    const label = engine.display.querySelector("strong");
    if (label.textContent !== status) label.textContent = status;
    engine.display.style.setProperty("--route-progress", (fraction * 100) + "%");
    const description = "First-person Crown Express carriage. " + status + ".";
    if (canvas.getAttribute("aria-label") !== description) canvas.setAttribute("aria-label", description);
    if (!engine.renderer) canvas.classList.add("train-no-webgl");
  }

  return {
    attach, draw, turn: (angle) => rotate(angle, 0),
    center() { yaw = initialYaw; pitch = -.04; }
  };
})();
