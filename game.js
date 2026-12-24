(() => {
  "use strict";

  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const bestLabel = document.getElementById("best-score");
  const scoreLabel = document.getElementById("current-score");
  const soundButton = document.getElementById("sound-button");
  const pauseButton = document.getElementById("pause-button");
  const restartButton = document.getElementById("restart-button");

  const H = 640;
  let W = 480;
  let groundY = 570;
  function resizeGameCanvas() {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    W = H * (rect.width / rect.height);
    groundY = H * 0.89;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    bird.x = W * 0.28;
  }
  const bird = { x: 132, y: 285, vy: 0, rotation: 0, wing: 0 };
  window.addEventListener("resize", resizeGameCanvas);
  if ("ResizeObserver" in window) new ResizeObserver(resizeGameCanvas).observe(canvas);
  requestAnimationFrame(resizeGameCanvas);
  const settings = { gravity: 0.34, flap: -6.15, pipeSpeed: 5.8, gap: 166, pipeWidth: 76, spawnEvery: 94 };
  let state = "ready";
  let score = 0;
  let best = Number(localStorage.getItem("skyHopperBest") || 0);
  let pipes = [];
  let particles = [];
  let frame = 0;
  let worldOffset = 0;
  let soundOn = true;
  let audioContext = null;
  let lastTime = 0;
  let accumulator = 0;
  const STEP = 1000 / 60;

  bestLabel.textContent = best;
  scoreLabel.textContent = score;
  pauseButton.disabled = true;

  function audio() {
    if (!soundOn) return null;
    try {
      if (!audioContext) audioContext = new (window.AudioContext || window.webkitAudioContext)();
      if (audioContext.state === "suspended") audioContext.resume();
      return audioContext;
    } catch (_) { return null; }
  }

  function tone(freq, duration, type = "sine", volume = 0.045, endFreq = freq) {
    const ac = audio();
    if (!ac) return;
    const oscillator = ac.createOscillator();
    const gain = ac.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(freq, ac.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, endFreq), ac.currentTime + duration);
    gain.gain.setValueAtTime(volume, ac.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + duration);
    oscillator.connect(gain);
    gain.connect(ac.destination);
    oscillator.start();
    oscillator.stop(ac.currentTime + duration);
  }

  function flap() {
    bird.vy = settings.flap;
    bird.rotation = -0.35;
    bird.wing = 1;
    tone(520, 0.09, "sine", 0.035, 760);
    for (let i = 0; i < 4; i++) particles.push({ x: bird.x - 15, y: bird.y + 7, vx: -Math.random() * 1.7 - 0.5, vy: Math.random() * 2 - 1, life: 22, color: "#ffffff", size: 3 + Math.random() * 3 });
  }

  function startGame() {
    score = 0;
    pipes = [];
    particles = [];
    bird.y = H * 0.445;
    bird.vy = 0;
    bird.rotation = 0;
    frame = 0;
    state = "playing";
    scoreLabel.textContent = score;
    pauseButton.disabled = false;
    pauseButton.innerHTML = 'Ⅱ <span>Pause</span>';
    // Give the bird a clear runway and a wider, guaranteed-safe opening gap.
    // The first gap is wider than normal so the automatic starting flap cannot
    // send the bird straight into either pipe before the player can react.
    addPipe(bird.x + 260, true);
    flap();
  }

  function handleInput(event) {
    if (event && event.type === "keydown") {
      if (event.code !== "Space" && event.code !== "Enter" && event.code !== "ArrowUp" && event.code !== "KeyW") return;
      event.preventDefault();
      if (event.repeat) return;
    }
    if (state === "ready" || state === "over") startGame();
    else if (state === "paused") {
      state = "playing";
      pauseButton.innerHTML = 'Ⅱ <span>Pause</span>';
    } else if (state === "playing") flap();
  }

  canvas.addEventListener("pointerdown", handleInput);
  window.addEventListener("keydown", handleInput);
  soundButton.addEventListener("click", () => {
    soundOn = !soundOn;
    soundButton.textContent = soundOn ? "♫" : "♪";
    soundButton.setAttribute("aria-label", soundOn ? "Mute sound" : "Enable sound");
    soundButton.title = soundOn ? "Mute sound" : "Enable sound";
    if (soundOn) tone(660, 0.08);
  });

  pauseButton.addEventListener("click", () => {
    if (state === "playing") {
      state = "paused";
      pauseButton.innerHTML = '▶ <span>Resume</span>';
    } else if (state === "paused") {
      state = "playing";
      pauseButton.innerHTML = 'Ⅱ <span>Pause</span>';
    }
  });

  restartButton.addEventListener("click", () => startGame());

  function addPipe(x, first = false) {
    const margin = 88;
    const gap = first ? 240 : Math.max(135, settings.gap - Math.floor(score / 8) * 3);
    // Make the opening obstacle both close and fair: center its gap around
    // the bird’s starting flight height instead of choosing a random height.
    const openingTop = bird.y - gap / 2;
    const topHeight = first
      ? Math.max(margin, Math.min(groundY - gap - margin, openingTop))
      : margin + Math.random() * (groundY - gap - margin * 2);
    pipes.push({ x, top: topHeight, gap, passed: false });
  }

  function endGame() {
    if (state !== "playing") return;
    state = "over";
    pauseButton.disabled = true;
    pauseButton.innerHTML = 'Ⅱ <span>Pause</span>';
    tone(240, 0.22, "triangle", 0.06, 95);
    for (let i = 0; i < 18; i++) {
      const a = Math.random() * Math.PI * 2;
      const speed = 1 + Math.random() * 3;
      particles.push({ x: bird.x, y: bird.y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, life: 35 + Math.random() * 15, color: ["#fff0a6", "#ffffff", "#ffbf86"][i % 3], size: 3 + Math.random() * 4 });
    }
    if (score > best) {
      best = score;
      localStorage.setItem("skyHopperBest", String(best));
      bestLabel.textContent = best;
    }
  }

  function update() {
    frame++;
    worldOffset = (worldOffset + (state === "playing" ? settings.pipeSpeed : state === "paused" ? 0 : 0.65)) % W;
    bird.wing += 0.22;

    if (state === "ready") {
      bird.y = H * 0.445 + Math.sin(frame * 0.055) * 9;
      bird.rotation = Math.sin(frame * 0.055) * 0.045;
    } else if (state === "playing") {
      bird.vy += settings.gravity;
      bird.y += bird.vy;
      bird.rotation = Math.min(1.15, Math.max(-0.48, bird.vy * 0.085));

      // Use one compact, fixed spacing for every obstacle throughout the run.
      const pipeSpacing = 270;
      const lastPipe = pipes[pipes.length - 1];
      if (lastPipe && lastPipe.x <= W - pipeSpacing) {
        addPipe(lastPipe.x + pipeSpacing);
      }
      for (const pipe of pipes) {
        pipe.x -= settings.pipeSpeed + Math.min(1.3, score * 0.025);
        if (!pipe.passed && pipe.x + settings.pipeWidth < bird.x) {
          pipe.passed = true;
          score++;
          scoreLabel.textContent = score;
          tone(790, 0.12, "sine", 0.04, 1050);
        }
        const bx = bird.x, by = bird.y, r = 15;
        const withinX = bx + r > pipe.x && bx - r < pipe.x + settings.pipeWidth;
        if (withinX && (by - r < pipe.top || by + r > pipe.top + pipe.gap)) endGame();
      }
      pipes = pipes.filter(p => p.x + settings.pipeWidth > -10);
      if (bird.y + 15 >= groundY || bird.y - 15 <= 0) endGame();
    } else if (state === "over") {
      bird.vy += 0.38;
      bird.y = Math.min(groundY - 16, bird.y + bird.vy);
      bird.rotation = Math.min(1.35, bird.rotation + 0.035);
    }

    particles = particles.filter(p => p.life > 0);
    for (const p of particles) {
      p.x += p.vx; p.y += p.vy; p.vy += 0.035; p.life--;
    }
  }

  function roundedRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
  }

  function cloud(x, y, scale = 1) {
    ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale);
    ctx.fillStyle = "rgba(255,255,255,.82)";
    ctx.beginPath();
    ctx.arc(0, 8, 17, Math.PI * .5, Math.PI * 1.5);
    ctx.arc(19, -2, 20, Math.PI, Math.PI * 1.9);
    ctx.arc(42, 7, 15, Math.PI * 1.15, Math.PI * .15);
    ctx.lineTo(0, 23); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  function drawBackground() {
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, "#71d7f3"); sky.addColorStop(0.68, "#c1f1f7"); sky.addColorStop(1, "#e7f8dc");
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "rgba(255,244,181,.85)"; ctx.beginPath(); ctx.arc(W * .82, 92, 37, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.2)"; ctx.beginPath(); ctx.arc(W * .82, 92, 49, 0, Math.PI * 2); ctx.fill();
    // Wrap clouds smoothly across the full landscape instead of letting negative
    // modulo values make them jump or bunch up at the left edge.
    const cloudTrack = W + 150;
    const wrapCloud = (start, speed) => ((start - worldOffset * speed) % cloudTrack + cloudTrack) % cloudTrack - 55;
    cloud(wrapCloud(W * .14, .23), 120, .9);
    cloud(wrapCloud(W * .58, .18), 215, .72);
    cloud(wrapCloud(W * .82, .15), 65, .55);

    ctx.fillStyle = "#a9e6b7";
    ctx.beginPath(); ctx.moveTo(0, H * .72); ctx.quadraticCurveTo(W * .22, H * .55, W * .43, H * .72); ctx.quadraticCurveTo(W * .72, H * .53, W, H * .70); ctx.lineTo(W, groundY); ctx.lineTo(0, groundY); ctx.fill();
    ctx.fillStyle = "#83d6a1";
    ctx.beginPath(); ctx.moveTo(0, H * .78); ctx.quadraticCurveTo(W * .25, H * .64, W * .5, H * .78); ctx.quadraticCurveTo(W * .77, H * .64, W, H * .77); ctx.lineTo(W, groundY); ctx.lineTo(0, groundY); ctx.fill();
  }

  function drawPipe(pipe) {
    const x = pipe.x, w = settings.pipeWidth, top = pipe.top, bottomY = top + pipe.gap;
    const gradient = ctx.createLinearGradient(x, 0, x + w, 0);
    gradient.addColorStop(0, "#299765");
    gradient.addColorStop(.22, "#70d88e");
    gradient.addColorStop(1, "#25895e");

    // Upper shaft is clipped above the cap: no stray horizontal seam or line.
    ctx.save();
    ctx.beginPath();
    ctx.rect(x + 5, 0, w - 10, Math.max(0, top - 23));
    ctx.clip();
    ctx.fillStyle = gradient;
    ctx.fillRect(x + 5, 0, w - 10, top);
    ctx.strokeStyle = "#23895f";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x + 5, 0); ctx.lineTo(x + 5, top);
    ctx.moveTo(x + w - 5, 0); ctx.lineTo(x + w - 5, top);
    ctx.stroke();
    ctx.restore();

    // Cap is drawn last so its outline cleanly covers the shaft join.
    roundedRect(x, top - 23, w, 25, 7);
    ctx.fillStyle = "#55c982"; ctx.fill();
    ctx.strokeStyle = "#23895f"; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,.24)";
    ctx.fillRect(x + 12, 7, 7, Math.max(0, top - 32));

    // Lower shaft and cap use the same clean, layered construction.
    const lowerHeight = Math.max(0, groundY - bottomY - 23);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x + 5, bottomY + 25, w - 10, lowerHeight);
    ctx.clip();
    ctx.fillStyle = gradient;
    ctx.fillRect(x + 5, bottomY + 25, w - 10, lowerHeight + 3);
    ctx.strokeStyle = "#23895f"; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x + 5, bottomY + 25); ctx.lineTo(x + 5, groundY);
    ctx.moveTo(x + w - 5, bottomY + 25); ctx.lineTo(x + w - 5, groundY);
    ctx.stroke();
    ctx.restore();

    roundedRect(x, bottomY, w, 25, 7);
    ctx.fillStyle = "#55c982"; ctx.fill();
    ctx.strokeStyle = "#23895f"; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,.24)";
    ctx.fillRect(x + 12, bottomY + 31, 7, Math.max(0, groundY - bottomY - 36));
  }

  function drawGround() {
    ctx.fillStyle = "#f4d78c"; ctx.fillRect(0, groundY, W, H - groundY);
    ctx.fillStyle = "#8edb83"; ctx.fillRect(0, groundY, W, 13);
    ctx.fillStyle = "#6bc977"; ctx.fillRect(0, groundY, W, 5);
    ctx.strokeStyle = "rgba(191,145,68,.22)"; ctx.lineWidth = 2;
    for (let x = -(worldOffset % 34); x < W; x += 34) {
      ctx.beginPath(); ctx.moveTo(x, groundY + 25); ctx.lineTo(x - 12, groundY + 34); ctx.stroke();
    }
  }

  function drawBird() {
    ctx.save(); ctx.translate(bird.x, bird.y); ctx.rotate(bird.rotation);
    // Tail feathers
    ctx.fillStyle = "#f4a94f"; ctx.beginPath(); ctx.moveTo(-17, 2); ctx.lineTo(-31, -6); ctx.lineTo(-28, 7); ctx.lineTo(-18, 10); ctx.fill();
    // Body
    const body = ctx.createLinearGradient(-15, -18, 17, 19);
    body.addColorStop(0, "#ffe58b"); body.addColorStop(1, "#ffb94f");
    ctx.fillStyle = body; ctx.strokeStyle = "#d9903e"; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.ellipse(0, 0, 20, 16, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    // Wing
    ctx.save(); ctx.rotate(Math.sin(bird.wing) * .35);
    ctx.fillStyle = "#f5a947"; ctx.strokeStyle = "#d9903e"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(-5, 5, 10, 7, -.3, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.restore();
    // Eye
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(9, -7, 6.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#31475a"; ctx.beginPath(); ctx.arc(11, -7, 2.8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(12, -8, 1, 0, Math.PI * 2); ctx.fill();
    // Beak
    ctx.fillStyle = "#ff8758"; ctx.strokeStyle = "#d86d4a"; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(29, 4); ctx.lineTo(16, 9); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  function drawParticles() {
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life / 35);
      ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawPill(text, x, y, width) {
    roundedRect(x - width / 2, y - 17, width, 34, 17);
    ctx.fillStyle = "rgba(255,255,255,.82)"; ctx.fill();
    ctx.fillStyle = "#4b8194"; ctx.font = "900 12px Nunito, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(text, x, y);
  }

  function drawOverlay() {
    if (state === "playing") return;

    ctx.fillStyle = "rgba(34,83,105,.13)"; ctx.fillRect(0, 0, W, groundY);
    if (state === "paused") {
      drawPill("TAKE A BREATHER", W / 2, 250, 180);
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.font = "900 39px Nunito, sans-serif";
      ctx.fillStyle = "#fff"; ctx.fillText("Paused", W / 2, 305);
      drawPill("TAP OR PRESS SPACE TO RESUME", W / 2, 370, 270);
    } else if (state === "ready") {
      drawPill("YOUR LITTLE ADVENTURE", W / 2, 170, 210);
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.font = "900 39px Nunito, sans-serif"; ctx.lineWidth = 5; ctx.strokeStyle = "rgba(44,116,137,.16)";
      ctx.strokeText("Sky Hopper", W / 2, 230);
      ctx.fillStyle = "#fff"; ctx.fillText("Sky Hopper", W / 2, 230);
      drawPill("TAP OR PRESS SPACE TO START", W / 2, 385, 260);
      ctx.fillStyle = "rgba(48,105,125,.75)"; ctx.font = "800 13px Nunito, sans-serif";
      ctx.fillText("FLAP YOUR WINGS AND DODGE THE PIPES", W / 2, 425);
    } else if (state === "over") {
      const panelW = Math.min(370, W * .82);
      const panelX = (W - panelW) / 2;
      roundedRect(panelX, 170, panelW, 285, 24);
      ctx.fillStyle = "rgba(255,255,255,.96)"; ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,.9)"; ctx.lineWidth = 3; ctx.stroke();
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillStyle = "#f0a34a"; ctx.font = "900 15px Nunito, sans-serif"; ctx.fillText("WHOOPS! NICE TRY", W / 2, 210);
      ctx.fillStyle = "#31566b"; ctx.font = "900 37px Nunito, sans-serif"; ctx.fillText("Game over", W / 2, 258);
      ctx.fillStyle = "#7e9baa"; ctx.font = "800 13px Nunito, sans-serif"; ctx.fillText("YOUR SCORE", W / 2 - 75, 315); ctx.fillText("BEST", W / 2 + 75, 315);
      ctx.fillStyle = "#3d9eb7"; ctx.font = "900 32px Nunito, sans-serif"; ctx.fillText(String(score), W / 2 - 75, 350); ctx.fillText(String(best), W / 2 + 75, 350);
      const playW = Math.min(230, panelW * .72);
      roundedRect(W / 2 - playW / 2, 385, playW, 50, 25); ctx.fillStyle = "#ffb94f"; ctx.fill();
      ctx.fillStyle = "#694c28"; ctx.font = "900 14px Nunito, sans-serif"; ctx.fillText("PLAY AGAIN  ↻", W / 2, 410);
    }
  }

  function render() {
    drawBackground();
    for (const pipe of pipes) drawPipe(pipe);
    drawGround();
    drawParticles();
    drawBird();
    drawOverlay();
  }

  function loop(timestamp) {
    if (!lastTime) lastTime = timestamp;
    const delta = Math.min(100, timestamp - lastTime);
    lastTime = timestamp;
    accumulator += delta;
    while (accumulator >= STEP) {
      update();
      accumulator -= STEP;
    }
    render();
    requestAnimationFrame(loop);
  }

  document.addEventListener("visibilitychange", () => {
    if (document.hidden && state === "playing") {
      state = "paused";
      pauseButton.innerHTML = '▶ <span>Resume</span>';
    }
  });

  requestAnimationFrame(loop);
})();