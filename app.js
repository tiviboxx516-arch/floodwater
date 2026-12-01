(() => {
  'use strict';

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Helper for ARIA tablists with Left/Right keyboard navigation
  function setupTablist(buttons, onSelect) {
    const arr = Array.from(buttons);
    arr.forEach((btn, idx) => {
      btn.addEventListener('click', () => onSelect(btn));
      btn.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        e.preventDefault();
        const nextIdx = e.key === 'ArrowRight'
          ? (idx + 1) % arr.length
          : (idx - 1 + arr.length) % arr.length;
        arr[nextIdx].focus();
        onSelect(arr[nextIdx]);
      });
    });
  }

  // --- Mobile Navigation ---
  const navToggle = document.getElementById('navToggle');
  const navLinks = document.getElementById('navLinks');
  function setMobileMenu(open) {
    if (!navToggle || !navLinks) return;
    navLinks.classList.toggle('open', open);
    navToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    navToggle.setAttribute('aria-label', open ? 'Đóng menu điều hướng' : 'Mở menu điều hướng');
  }
  if (navToggle && navLinks) {
    navToggle.addEventListener('click', () => {
      setMobileMenu(!navLinks.classList.contains('open'));
    });
    navLinks.querySelectorAll('a').forEach((a) => {
      a.addEventListener('click', () => setMobileMenu(false));
    });
  }

  // --- Hero Visual Switcher ---
  const vTabs = document.querySelectorAll('.v-tab');
  const heroPreviewImg = document.getElementById('heroPreviewImg');
  const heroImgCaption = document.getElementById('heroImgCaption');
  setupTablist(vTabs, (btn) => {
    vTabs.forEach((b) => {
      b.classList.remove('active');
      b.setAttribute('aria-selected', 'false');
    });
    btn.classList.add('active');
    btn.setAttribute('aria-selected', 'true');
    heroPreviewImg.src = btn.dataset.img;
    heroPreviewImg.alt = `FloodWater — ${btn.textContent.trim()}`;
    heroImgCaption.textContent = btn.dataset.caption;
  });

  // --- Hardware Section Tabs ---
  const tabBtns = document.querySelectorAll('.tab-btn');
  const tabPanels = document.querySelectorAll('.tab-panel');
  setupTablist(tabBtns, (btn) => {
    tabBtns.forEach((b) => {
      b.classList.remove('active');
      b.setAttribute('aria-selected', 'false');
    });
    tabPanels.forEach((p) => p.classList.remove('active'));
    btn.classList.add('active');
    btn.setAttribute('aria-selected', 'true');
    const targetPanel = document.getElementById(btn.dataset.tab);
    targetPanel.classList.add('active');
    targetPanel.querySelectorAll('.reveal-target').forEach((el) => el.classList.add('is-visible'));
  });

  // --- Image Lightbox (Accessible Dialog + Keyboard Support) ---
  const lightbox = document.getElementById('lightbox');
  const lightboxImg = document.getElementById('lightboxImg');
  const lightboxCaption = document.getElementById('lightboxCaption');
  const lightboxClose = document.getElementById('lightboxClose');
  let lastFocusedEl = null;

  function openLightbox(img) {
    lastFocusedEl = document.activeElement;
    lightboxImg.src = img.src;
    lightboxImg.alt = img.alt || '';
    lightboxCaption.textContent = img.alt || '';
    lightbox.classList.add('open');
    lightbox.setAttribute('aria-hidden', 'false');
    lightboxClose.focus();
  }

  document.querySelectorAll('.zoomable').forEach((img) => {
    img.setAttribute('tabindex', '0');
    img.setAttribute('role', 'button');
    img.setAttribute('aria-label', `Phóng to ảnh: ${img.alt || 'Minh họa'}`);
    img.addEventListener('click', () => openLightbox(img));
    img.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openLightbox(img);
      }
    });
  });

  function closeLightbox() {
    if (!lightbox.classList.contains('open')) return;
    lightbox.classList.remove('open');
    lightbox.setAttribute('aria-hidden', 'true');
    if (lastFocusedEl && typeof lastFocusedEl.focus === 'function') {
      lastFocusedEl.focus();
    }
  }

  lightboxClose.addEventListener('click', closeLightbox);
  lightbox.addEventListener('click', (e) => {
    if (e.target === lightbox) closeLightbox();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeLightbox();
      if (navLinks && navLinks.classList.contains('open')) {
        setMobileMenu(false);
        navToggle.focus();
      }
    }
  });

  // =========================================================================
  // INTERACTIVE FLOODWATER SIMULATOR & ST7789 TFT DISPLAY
  // =========================================================================
  const H_MOUNT = 16.0; // EMPTY_DISTANCE_CM = 16.0 cm
  const sliderH = document.getElementById('sliderH');
  const sliderV = document.getElementById('sliderV');
  const sliderRain = document.getElementById('sliderRain');
  const toggleErr = document.getElementById('toggleSensorErr');

  const valH = document.getElementById('valH');
  const valV = document.getElementById('valV');
  const valRain = document.getElementById('valRain');

  const mathDist = document.getElementById('mathDist');
  const mathEcho = document.getElementById('mathEcho');
  const mathTime = document.getElementById('mathTime');
  const mathTimeNote = document.getElementById('mathTimeNote');
  const simRelayState = document.getElementById('simRelayState');
  const simRelayRule = document.getElementById('simRelayRule');
  const simWetState = document.getElementById('simWetState');
  const simRainRaw = document.getElementById('simRainRaw');
  const simAlertBadge = document.getElementById('simAlertBadge');
  const simJsonOutput = document.getElementById('simJsonOutput');

  const tankCanvas = document.getElementById('tankCanvas');
  const tankCtx = tankCanvas.getContext('2d');
  const tftCanvas = document.getElementById('tftCanvas');
  const tftCtx = tftCanvas.getContext('2d');

  const btnBootPage = document.getElementById('btnBootPage');
  const tftPageLabel = document.getElementById('tftPageLabel');
  const tftPills = document.querySelectorAll('.tft-pill');
  const presetBtns = document.querySelectorAll('.preset-btn');

  const state = {
    h: 1.2,
    v: 0.0,
    rain: 5,
    sensorErr: false,
    relayOn: false,
    wetOn: false,
    tftPage: 0,
    uptime: 48,
    history: [0.8, 0.9, 1.0, 1.0, 1.1, 1.1, 1.2, 1.2, 1.1, 1.2, 1.2, 1.2],
    tick: 0
  };

  function fmtComma(num, decimals = 2) {
    return num.toFixed(decimals).replace('.', ',');
  }

  function getAlertInfo(h, err) {
    if (err) {
      return { label: 'LỖI SRF05', color: '#ef4444', bg: 'rgba(239,68,68,0.22)', border: 'rgba(239,68,68,0.5)' };
    }
    if (h < 2.0) {
      return { label: 'AN TOÀN', color: '#10b981', bg: 'rgba(16,185,129,0.2)', border: 'rgba(16,185,129,0.45)' };
    }
    if (h < 3.5) {
      return { label: 'THEO DÕI', color: '#eab308', bg: 'rgba(234,179,8,0.2)', border: 'rgba(234,179,8,0.45)' };
    }
    if (h < 5.0) {
      return { label: 'CẢNH BÁO', color: '#f97316', bg: 'rgba(249,115,22,0.22)', border: 'rgba(249,115,22,0.5)' };
    }
    return { label: 'NGUY HIỂM', color: '#ef4444', bg: 'rgba(239,68,68,0.25)', border: 'rgba(239,68,68,0.55)' };
  }

  function updateLogicAndTelemetry() {
    state.h = parseFloat(sliderH.value);
    state.v = parseFloat(sliderV.value);
    state.rain = parseInt(sliderRain.value, 10);
    state.sensorErr = toggleErr.checked;

    // Relay hysteresis: ON >= 2.8, OFF <= 0.2, OFF when sensor fails
    if (state.sensorErr) {
      state.relayOn = false;
    } else if (state.h >= 2.8) {
      state.relayOn = true;
    } else if (state.h <= 0.2) {
      state.relayOn = false;
    }

    // Rain hysteresis: ON >= 20%, OFF <= 12%
    if (state.rain >= 20) {
      state.wetOn = true;
    } else if (state.rain <= 12) {
      state.wetOn = false;
    }

    // Labels
    valH.textContent = `${fmtComma(state.h, 2)} cm`;
    const vSign = state.v > 0 ? '+' : '';
    valV.textContent = `${vSign}${fmtComma(state.v, 2)} cm/phút`;
    valRain.textContent = `${state.rain} %`;

    const alert = getAlertInfo(state.h, state.sensorErr);
    simAlertBadge.textContent = alert.label;
    simAlertBadge.style.color = alert.color;
    simAlertBadge.style.background = alert.bg;
    simAlertBadge.style.borderColor = alert.border;

    // Distance & Echo
    if (state.sensorErr) {
      mathDist.textContent = 'TIMEOUT';
      mathDist.style.color = '#ef4444';
      mathEcho.textContent = 't_echo > 45.000 µs (Lỗi)';
      simAlertBadge.classList.remove('signal-glitch');
      void simAlertBadge.offsetWidth;
      simAlertBadge.classList.add('signal-glitch');
    } else {
      simAlertBadge.classList.remove('signal-glitch');
      const d = Math.max(0, H_MOUNT - state.h);
      const tEcho = Math.round((2 * d) / 0.0343);
      mathDist.textContent = `${fmtComma(d, 2)} cm`;
      mathDist.style.color = '#ffffff';
      mathEcho.textContent = `t_echo = ${tEcho.toLocaleString('vi-VN')} µs`;
    }

    // Time to danger (5.0 cm)
    if (state.sensorErr) {
      mathTime.textContent = 'Không xác định';
      mathTimeNote.textContent = 'Cảm biến lỗi — ngừng ngoại suy';
    } else if (state.h >= 5.0) {
      mathTime.textContent = 'ĐÃ VƯỢT NGƯỠNG';
      mathTimeNote.textContent = 'Mực nước ≥ 5,0 cm (Nguy hiểm)';
    } else if (state.v > 0.05) {
      const mins = (5.0 - state.h) / state.v;
      mathTime.textContent = mins < 1 ? `~${Math.round(mins * 60)} giây` : `~${fmtComma(mins, 1)} phút`;
      mathTimeNote.textContent = 'Ước tính tham khảo (ngoại suy tuyến tính)';
    } else if (state.v < -0.05) {
      mathTime.textContent = 'Đang rút';
      mathTimeNote.textContent = 'v < 0: mực nước đang giảm';
    } else {
      mathTime.textContent = 'Ổn định';
      mathTimeNote.textContent = 'T = (h_ngưỡng − h)/v khi v > 0';
    }

    // Relay status
    if (state.sensorErr) {
      simRelayState.textContent = 'TẮT AN TOÀN';
      simRelayState.style.color = '#ef4444';
      simRelayRule.textContent = 'RELAY_ON_WHEN_SENSOR_FAIL = false';
    } else if (state.relayOn) {
      simRelayState.textContent = 'ĐANG BẬT (ON)';
      simRelayState.style.color = '#38bdf8';
      simRelayRule.textContent = 'Đã xác nhận 2 mẫu · Bơm đang xả';
    } else {
      simRelayState.textContent = 'TẮT (OFF)';
      simRelayState.style.color = '#94a3b8';
      simRelayRule.textContent = 'Bật ≥ 2,8 cm · Tắt ≤ 0,2 cm';
    }

    // Rain status
    const rainDryRaw = 4090;
    const rainRaw = Math.round(rainDryRaw - (state.rain * 600) / 100);
    simWetState.textContent = state.wetOn ? 'ĐANG MƯA' : 'KHÔ RÁO';
    simWetState.style.color = state.wetOn ? '#38bdf8' : '#34d399';
    simRainRaw.textContent = `ADC ≈ ${rainRaw.toLocaleString('vi-VN')} (mốc khô ${rainDryRaw})`;

    // Push to mini history
    state.history.push(state.h);
    if (state.history.length > 36) state.history.shift();

    // Update 12-field MQTT JSON
    const payload = {
      st: 'Trạm La Minh Khánh',
      cm: state.sensorErr ? null : Number(state.h.toFixed(2)),
      ok: !state.sensorErr,
      rain: state.rain,
      rainRaw,
      rainDryRaw,
      wet: state.wetOn,
      relay: state.relayOn,
      rssi: -43,
      up: state.uptime,
      ip: '192.168.1.2',
      th: [2.0, 3.5, 5.0]
    };
    simJsonOutput.textContent = JSON.stringify(payload, null, 2);
  }

  // Preset buttons + micro telemetry scramble
  function scrambleText(el, finalText) {
    if (!el || prefersReducedMotion) return;
    const chars = '0123456789CM';
    let frame = 0;
    const total = 8;
    const timer = setInterval(() => {
      frame++;
      if (frame >= total) {
        el.textContent = finalText;
        clearInterval(timer);
        return;
      }
      el.textContent = finalText
        .split('')
        .map((c, idx) => (/[0-9]/.test(c) && idx >= frame % 3 ? chars[Math.floor(Math.random() * 10)] : c))
        .join('');
    }, 26);
  }

  presetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      presetBtns.forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      sliderH.value = btn.dataset.h;
      sliderV.value = btn.dataset.v;
      sliderRain.value = btn.dataset.rain;
      toggleErr.checked = btn.dataset.err === 'true';
      updateLogicAndTelemetry();
      scrambleText(mathDist, mathDist.textContent);
    });
  });

  [sliderH, sliderV, sliderRain, toggleErr].forEach((el) => {
    el.addEventListener('input', () => {
      presetBtns.forEach((b) => b.classList.remove('active'));
      updateLogicAndTelemetry();
    });
  });

  // TFT Page Switching
  function setTftPage(p) {
    state.tftPage = p % 4;
    if (tftPageLabel) {
      tftPageLabel.textContent = `Nút BOOT (Trang ${state.tftPage + 1}/4)`;
    }
    tftPills.forEach((pill) => {
      const isActive = parseInt(pill.dataset.page, 10) === state.tftPage;
      pill.classList.toggle('active', isActive);
      pill.setAttribute('aria-selected', isActive ? 'true' : 'false');
    });
    if (prefersReducedMotion) drawTFT();
  }

  btnBootPage.addEventListener('click', () => setTftPage(state.tftPage + 1));
  setupTablist(tftPills, (pill) => setTftPage(parseInt(pill.dataset.page, 10)));

  // Draw Tank Canvas Animation
  function drawTank(timeMs) {
    const w = tankCanvas.width;
    const h = tankCanvas.height;
    const ctx = tankCtx;
    ctx.clearRect(0, 0, w, h);

    // Background sky/lab
    ctx.fillStyle = '#07131f';
    ctx.fillRect(0, 0, w, h);

    const tankX = 92;
    const tankY = 58;
    const tankW = 240;
    const tankH = 200; // represents 16.0 cm

    // Rain animation if rain > 10%
    if (state.rain > 10) {
      const count = Math.floor(state.rain / 4);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
      ctx.lineWidth = 1.4;
      for (let i = 0; i < count; i++) {
        const rx = ((i * 53 + timeMs * 0.12) % (w - 30)) + 15;
        const ry = ((i * 37 + timeMs * 0.35) % (h - 20)) + 10;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 3, ry + 11);
        ctx.stroke();
      }
    }

    // Mounting bracket + SRF05 Sensor at top of tank
    ctx.fillStyle = '#334155';
    ctx.fillRect(tankX + tankW / 2 - 42, 16, 84, 18);
    // Ultrasonic transducers
    ctx.fillStyle = '#94a3b8';
    ctx.beginPath();
    ctx.arc(tankX + tankW / 2 - 20, 36, 9, 0, Math.PI * 2);
    ctx.arc(tankX + tankW / 2 + 20, 36, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 10px "JetBrains Mono", monospace';
    ctx.fillText('SRF05 (H = 16,0 cm)', tankX + tankW / 2 - 58, 12);

    // Tank border
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(tankX, tankY, tankW, tankH);

    // Water height inside tank
    const alert = getAlertInfo(state.h, state.sensorErr);
    const ratio = Math.min(1, Math.max(0, state.h / H_MOUNT));
    const waterPx = ratio * tankH;
    const waterTopY = tankY + tankH - waterPx;

    // Animated water body
    ctx.save();
    ctx.beginPath();
    ctx.rect(tankX + 2, tankY + 2, tankW - 4, tankH - 4);
    ctx.clip();

    if (waterPx > 1) {
      ctx.beginPath();
      ctx.moveTo(tankX, tankY + tankH);
      for (let x = 0; x <= tankW; x += 6) {
        const wave = Math.sin(x * 0.05 + timeMs * 0.005) * 2.4;
        ctx.lineTo(tankX + x, waterTopY + wave);
      }
      ctx.lineTo(tankX + tankW, tankY + tankH);
      ctx.closePath();

      const grad = ctx.createLinearGradient(0, waterTopY, 0, tankY + tankH);
      grad.addColorStop(0, state.sensorErr ? 'rgba(239,68,68,0.65)' : `${alert.color}cc`);
      grad.addColorStop(1, 'rgba(6, 78, 117, 0.85)');
      ctx.fillStyle = grad;
      ctx.fill();
    }
    ctx.restore();

    // Ultrasonic pulse arcs
    if (!state.sensorErr) {
      const pulsePhase = (timeMs % 1000) / 1000;
      const py = 46 + pulsePhase * Math.max(18, waterTopY - 52);
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.65)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(tankX + tankW / 2, py, 14, Math.PI * 0.2, Math.PI * 0.8);
      ctx.stroke();

      // Distance bracket line d
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.45)';
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(tankX + tankW / 2, 46);
      ctx.lineTo(tankX + tankW / 2, waterTopY);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#e2e8f0';
      ctx.font = '600 10px "JetBrains Mono", monospace';
      const d = Math.max(0, H_MOUNT - state.h);
      ctx.fillText(`d=${fmtComma(d, 1)}cm`, tankX + tankW / 2 + 8, (46 + waterTopY) / 2);
    } else {
      ctx.fillStyle = '#ef4444';
      ctx.font = '700 12px "JetBrains Mono", monospace';
      ctx.fillText('✕ ECHO TIMEOUT', tankX + tankW / 2 - 52, 115);
    }

    // Ruler scale on left of tank
    const marks = [
      { cm: 2.0, col: '#10b981', lbl: '2,0' },
      { cm: 3.5, col: '#eab308', lbl: '3,5' },
      { cm: 5.0, col: '#ef4444', lbl: '5,0' },
      { cm: 10.0, col: '#64748b', lbl: '10' },
      { cm: 16.0, col: '#94a3b8', lbl: '16' }
    ];
    marks.forEach((m) => {
      const my = tankY + tankH - (m.cm / H_MOUNT) * tankH;
      ctx.strokeStyle = m.col;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(tankX - 10, my);
      ctx.lineTo(tankX + tankW, my);
      ctx.stroke();

      ctx.fillStyle = m.col;
      ctx.font = '600 10px "JetBrains Mono", monospace';
      ctx.fillText(m.lbl, tankX - 36, my + 3);
    });

    // FC-37 Rain Sensor + Pump Indicator on right
    const rx = 354;
    ctx.fillStyle = '#0f2537';
    ctx.strokeStyle = state.wetOn ? '#38bdf8' : '#334155';
    ctx.lineWidth = 1.5;
    ctx.fillRect(rx, 66, 92, 76);
    ctx.strokeRect(rx, 66, 92, 76);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 10px "Be Vietnam Pro", sans-serif';
    ctx.fillText('CẢM BIẾN MƯA', rx + 8, 84);
    ctx.fillStyle = state.wetOn ? '#38bdf8' : '#10b981';
    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.fillText(`${state.rain}%`, rx + 8, 108);
    ctx.font = '600 10px "Be Vietnam Pro", sans-serif';
    ctx.fillText(state.wetOn ? 'ĐANG MƯA' : 'KHÔ RÁO', rx + 8, 128);

    // Pump Relay box
    ctx.fillStyle = '#0f2537';
    ctx.strokeStyle = state.relayOn ? '#38bdf8' : '#334155';
    ctx.fillRect(rx, 162, 92, 76);
    ctx.strokeRect(rx, 162, 92, 76);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 10px "Be Vietnam Pro", sans-serif';
    ctx.fillText('BƠM RELAY', rx + 8, 180);
    ctx.fillStyle = state.relayOn ? '#38bdf8' : '#64748b';
    ctx.font = '700 14px "JetBrains Mono", monospace';
    ctx.fillText(state.relayOn ? 'BẬT (ON)' : 'TẮT', rx + 8, 206);
    ctx.font = '500 9px "JetBrains Mono", monospace';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('GPIO27', rx + 8, 224);
  }

  // Draw Authentic 320x172 ST7789 TFT Screen
  function drawTFT() {
    const ctx = tftCtx;
    const W = 320;
    const H = 172;
    ctx.fillStyle = '#08121c';
    ctx.fillRect(0, 0, W, H);

    const alert = getAlertInfo(state.h, state.sensorErr);

    // Top Header Bar
    ctx.fillStyle = '#0f2133';
    ctx.fillRect(0, 0, W, 24);
    ctx.fillStyle = '#38bdf8';
    ctx.font = '700 10px "JetBrains Mono", monospace';
    ctx.fillText('FLOODWATER · LMK', 8, 15);
    ctx.fillStyle = alert.color;
    ctx.fillText(alert.label, 232, 15);

    if (state.tftPage === 0) {
      // Page 1: Tổng quan
      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 10px "Be Vietnam Pro", sans-serif';
      ctx.fillText('MỰC NƯỚC HIỆN TẠI', 12, 44);

      ctx.fillStyle = state.sensorErr ? '#ef4444' : '#ffffff';
      ctx.font = '700 34px "JetBrains Mono", monospace';
      ctx.fillText(state.sensorErr ? 'ERR' : `${fmtComma(state.h, 2)}`, 12, 84);
      ctx.font = '600 14px "JetBrains Mono", monospace';
      ctx.fillStyle = '#94a3b8';
      ctx.fillText(state.sensorErr ? 'SRF05' : 'cm', 122, 84);

      // Trend arrow
      ctx.fillStyle = state.v > 0.05 ? '#f97316' : state.v < -0.05 ? '#38bdf8' : '#10b981';
      ctx.font = '600 11px "Be Vietnam Pro", sans-serif';
      const trendTxt = state.v > 0.05 ? `▲ Dâng +${fmtComma(state.v, 1)} cm/ph` : state.v < -0.05 ? `▼ Rút ${fmtComma(state.v, 1)} cm/ph` : '● Ổn định';
      ctx.fillText(trendTxt, 12, 108);

      // Bottom cards
      ctx.fillStyle = '#102438';
      ctx.fillRect(10, 122, 145, 40);
      ctx.fillRect(165, 122, 145, 40);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 9px "Be Vietnam Pro", sans-serif';
      ctx.fillText('MƯA (FC-37)', 18, 136);
      ctx.fillText('BƠM (GPIO27)', 173, 136);
      ctx.fillStyle = state.wetOn ? '#38bdf8' : '#10b981';
      ctx.font = '700 12px "JetBrains Mono", monospace';
      ctx.fillText(`${state.rain}% ${state.wetOn ? 'MƯA' : 'KHÔ'}`, 18, 154);
      ctx.fillStyle = state.relayOn ? '#38bdf8' : '#94a3b8';
      ctx.fillText(state.relayOn ? 'ON (XẢ)' : 'OFF', 173, 154);
    } else if (state.tftPage === 1) {
      // Page 2: Cảm biến & Đồ thị lịch sử
      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 10px "Be Vietnam Pro", sans-serif';
      ctx.fillText('LỊCH SỬ MỰC NƯỚC & CẢM BIẾN', 12, 42);

      // Sparkline box
      ctx.fillStyle = '#050d15';
      ctx.fillRect(12, 50, 296, 72);
      ctx.strokeStyle = '#1e3a5f';
      ctx.strokeRect(12, 50, 296, 72);

      // Danger line 5.0 cm (saturated at 6.0 cm)
      const dangerY = 122 - (5.0 / 6.0) * 72;
      ctx.strokeStyle = 'rgba(239,68,68,0.55)';
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(12, dangerY);
      ctx.lineTo(308, dangerY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Draw history curve
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 2;
      ctx.beginPath();
      state.history.forEach((val, idx) => {
        const px = 14 + (idx / Math.max(1, state.history.length - 1)) * 292;
        const clamped = Math.min(6.0, Math.max(0, val));
        const py = 120 - (clamped / 6.0) * 68;
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();

      ctx.fillStyle = '#cbd5e1';
      ctx.font = '600 10px "JetBrains Mono", monospace';
      const d = Math.max(0, H_MOUNT - state.h);
      ctx.fillText(state.sensorErr ? 'd=ERR' : `d=${fmtComma(d, 1)}cm`, 12, 146);
      ctx.fillText(`Mưa: ${state.rain}%`, 120, 146);
      ctx.fillText('α=0.60', 240, 146);
    } else if (state.tftPage === 2) {
      // Page 3: Điều khiển Relay
      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 10px "Be Vietnam Pro", sans-serif';
      ctx.fillText('ĐIỀU KHIỂN RELAY / BƠM (GPIO27)', 12, 42);

      ctx.fillStyle = state.relayOn ? 'rgba(56,189,248,0.2)' : 'rgba(100,116,139,0.2)';
      ctx.fillRect(12, 54, 296, 48);
      ctx.fillStyle = state.relayOn ? '#38bdf8' : '#cbd5e1';
      ctx.font = '700 18px "JetBrains Mono", monospace';
      ctx.fillText(state.sensorErr ? 'OFF (AN TOÀN)' : state.relayOn ? 'RELAY: ON' : 'RELAY: OFF', 24, 84);

      ctx.fillStyle = '#cbd5e1';
      ctx.font = '500 10px "JetBrains Mono", monospace';
      ctx.fillText('Ngưỡng bật : h >= 2,8 cm (2 mẫu)', 12, 124);
      ctx.fillText('Ngưỡng tắt : h <= 0,2 cm (2 mẫu)', 12, 142);
      ctx.fillText('Lỗi SRF05  : Mặc định OFF', 12, 160);
    } else {
      // Page 4: Kết nối
      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 10px "Be Vietnam Pro", sans-serif';
      ctx.fillText('TRẠNG THÁI MẠNG & MQTT (CORE 0)', 12, 42);

      ctx.fillStyle = '#10b981';
      ctx.font = '600 11px "JetBrains Mono", monospace';
      ctx.fillText('Wi-Fi: Đã kết nối (-43 dBm)', 12, 66);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillText('IP STA: 192.168.1.2', 12, 86);
      ctx.fillText('Portal: LMK-TramNuoc (192.168.4.1)', 12, 106);
      ctx.fillStyle = '#38bdf8';
      ctx.fillText('MQTT  : broker.hivemq.com:1883', 12, 126);
      ctx.fillStyle = '#94a3b8';
      ctx.fillText(`Uptime: ${state.uptime}s · QoS 0 · Retain`, 12, 146);
    }

    // Page dots bottom right
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i === state.tftPage ? '#22d3ee' : '#334155';
      ctx.beginPath();
      ctx.arc(274 + i * 10, 162, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function animateSimulator(ts) {
    state.tick++;
    if (state.tick % 60 === 0) {
      state.uptime += 1;
    }
    drawTank(ts);
    drawTFT();
    if (!prefersReducedMotion) {
      requestAnimationFrame(animateSimulator);
    }
  }

  updateLogicAndTelemetry();
  if (prefersReducedMotion) {
    drawTank(0);
    drawTFT();
    [sliderH, sliderV, sliderRain, toggleErr].forEach((el) => {
      el.addEventListener('input', () => {
        drawTank(0);
        drawTFT();
      });
    });
    presetBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        drawTank(0);
        drawTFT();
      });
    });
  } else {
    requestAnimationFrame(animateSimulator);
  }

  // =========================================================================
  // CALIBRATION CHART (Table 3 Experimental Results - Animated Bar Growth)
  // =========================================================================
  const calCanvas = document.getElementById('calibrationChart');
  if (calCanvas) {
    const ctx = calCanvas.getContext('2d');
    const W = calCanvas.width;
    const H = calCanvas.height;

    const data = [
      { ruler: 2.0, station: 2.31 },
      { ruler: 4.0, station: 4.18 },
      { ruler: 6.0, station: 6.24 },
      { ruler: 8.0, station: 8.12 },
      { ruler: 10.0, station: 10.09 },
      { ruler: 12.0, station: 11.85 }
    ];

    const padL = 48;
    const padR = 24;
    const padT = 32;
    const padB = 46;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const maxY = 14;
    const groupW = plotW / data.length;
    const barW = 22;

    function drawCalibrationFrame(progress) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, W, H);

      ctx.font = '500 11px "JetBrains Mono", monospace';
      for (let y = 0; y <= 14; y += 2) {
        const py = padT + plotH - (y / maxY) * plotH;
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(padL, py);
        ctx.lineTo(W - padR, py);
        ctx.stroke();

        ctx.fillStyle = '#64748b';
        ctx.fillText(`${y} cm`, 6, py + 4);
      }

      data.forEach((d, i) => {
        const gx = padL + i * groupW + groupW / 2;
        const barProg = Math.min(1, Math.max(0, (progress - i * 0.06) / 0.64));
        const eased = 1 - Math.pow(1 - barProg, 3);

        const h1 = (d.ruler / maxY) * plotH * eased;
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(gx - barW - 2, padT + plotH - h1, barW, h1);

        const h2 = (d.station / maxY) * plotH * eased;
        ctx.fillStyle = '#06b6d4';
        ctx.fillRect(gx + 2, padT + plotH - h2, barW, h2);

        if (barProg > 0.75) {
          ctx.fillStyle = '#0f172a';
          ctx.font = '700 10px "JetBrains Mono", monospace';
          ctx.fillText(d.station.toFixed(2).replace('.', ','), gx - 4, padT + plotH - h2 - 6);
        }

        ctx.fillStyle = '#334155';
        ctx.font = '600 11px "Be Vietnam Pro", sans-serif';
        ctx.fillText(`Mức ${d.ruler}cm`, gx - 24, H - 18);
      });

      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(padL, 8, 12, 12);
      ctx.fillStyle = '#334155';
      ctx.font = '600 11px "Be Vietnam Pro", sans-serif';
      ctx.fillText('Thước đối chứng', padL + 18, 18);

      ctx.fillStyle = '#06b6d4';
      ctx.fillRect(padL + 145, 8, 12, 12);
      ctx.fillStyle = '#334155';
      ctx.fillText('Trạm đo FloodWater (TB 20 mẫu)', padL + 163, 18);
    }

    if (prefersReducedMotion || !('IntersectionObserver' in window)) {
      drawCalibrationFrame(1);
    } else {
      drawCalibrationFrame(0);
      let calStarted = false;
      const calIo = new IntersectionObserver((entries) => {
        if (entries[0].isIntersecting && !calStarted) {
          calStarted = true;
          const t0 = performance.now();
          const dur = 850;
          function tick(now) {
            const p = Math.min(1, (now - t0) / dur);
            drawCalibrationFrame(p);
            if (p < 1) requestAnimationFrame(tick);
          }
          requestAnimationFrame(tick);
          calIo.disconnect();
        }
      }, { threshold: 0.25 });
      calIo.observe(calCanvas);
    }
  }

  // =========================================================================
  // INTERACTIVE HERO SONAR & AQUATIC PARTICLE FIELD
  // =========================================================================
  function initHeroSonar() {
    const canvas = document.getElementById('heroSonarCanvas');
    if (!canvas || prefersReducedMotion) return;
    const ctx = canvas.getContext('2d');
    const heroEl = canvas.closest('.hero');
    let cw = 0;
    let ch = 0;
    let isHeroVisible = true;
    const pointerRipples = [];

    function resizeSonar() {
      if (!heroEl) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      cw = heroEl.clientWidth;
      ch = heroEl.clientHeight;
      canvas.width = Math.floor(cw * dpr);
      canvas.height = Math.floor(ch * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    resizeSonar();
    window.addEventListener('resize', resizeSonar, { passive: true });

    const particles = Array.from({ length: 34 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: 1 + Math.random() * 2,
      vy: 0.0004 + Math.random() * 0.0008,
      vx: (Math.random() - 0.5) * 0.0003,
      a: 0.15 + Math.random() * 0.35
    }));

    if (heroEl && window.matchMedia('(pointer: fine)').matches) {
      let lastRipple = 0;
      heroEl.addEventListener('pointermove', (e) => {
        const now = performance.now();
        if (now - lastRipple < 140) return;
        lastRipple = now;
        const rect = heroEl.getBoundingClientRect();
        pointerRipples.push({
          x: e.clientX - rect.left,
          y: e.clientY - rect.top,
          r: 6,
          alpha: 0.35
        });
        if (pointerRipples.length > 8) pointerRipples.shift();
      });
    }

    if ('IntersectionObserver' in window && heroEl) {
      const heroIo = new IntersectionObserver((entries) => {
        isHeroVisible = entries[0].isIntersecting;
      }, { threshold: 0.02 });
      heroIo.observe(heroEl);
    }

    function renderSonar(ts) {
      if (isHeroVisible && cw > 0 && ch > 0) {
        ctx.clearRect(0, 0, cw, ch);

        // Ambient ultrasonic sonar rings emanating near Hero right visual
        const ox = cw * 0.72;
        const oy = ch * 0.48;
        for (let k = 0; k < 3; k++) {
          const phase = ((ts * 0.00028 + k / 3) % 1);
          const rad = 30 + phase * Math.min(cw, 460);
          const alpha = (1 - phase) * 0.16;
          ctx.strokeStyle = `rgba(34, 211, 238, ${alpha.toFixed(3)})`;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(ox, oy, rad, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Rising aquatic micro-particles
        particles.forEach((p) => {
          p.y -= p.vy;
          p.x += p.vx;
          if (p.y < -0.02) {
            p.y = 1.02;
            p.x = Math.random();
          }
          ctx.fillStyle = `rgba(125, 211, 252, ${p.a})`;
          ctx.beginPath();
          ctx.arc(p.x * cw, p.y * ch, p.r, 0, Math.PI * 2);
          ctx.fill();
        });

        // Interactive cursor ripples
        for (let i = pointerRipples.length - 1; i >= 0; i--) {
          const rp = pointerRipples[i];
          rp.r += 1.6;
          rp.alpha *= 0.95;
          if (rp.alpha < 0.02) {
            pointerRipples.splice(i, 1);
            continue;
          }
          ctx.strokeStyle = `rgba(52, 211, 153, ${rp.alpha.toFixed(3)})`;
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      requestAnimationFrame(renderSonar);
    }
    requestAnimationFrame(renderSonar);
  }

  // =========================================================================
  // STABLE NATIVE MOTION & SCROLL CHOREOGRAPHY (Zero Scroll-Jack, 60 FPS)
  // =========================================================================
  function splitTextWithIndices() {
    document.querySelectorAll('[data-split], [data-blur-reveal]').forEach((el) => {
      const mode = el.dataset.split === 'chars' ? 'chars' : 'words';
      let indexCounter = 0;
      const walk = (node) => {
        if (node.nodeType === Node.TEXT_NODE) {
          const text = node.textContent;
          if (!text.trim()) return;
          const frag = document.createDocumentFragment();
          const tokens = text.split(/(\s+)/);
          tokens.forEach((tok) => {
            if (/^\s+$/.test(tok)) {
              frag.appendChild(document.createTextNode(tok));
              return;
            }
            if (mode === 'chars') {
              const wordWrap = document.createElement('span');
              wordWrap.className = 'split-word-mask';
              Array.from(tok).forEach((ch) => {
                const charSpan = document.createElement('span');
                charSpan.className = 'split-char-inner';
                charSpan.style.setProperty('--i', String(indexCounter++));
                charSpan.textContent = ch;
                wordWrap.appendChild(charSpan);
              });
              frag.appendChild(wordWrap);
            } else {
              const mask = document.createElement('span');
              mask.className = 'split-word-mask';
              const inner = document.createElement('span');
              inner.className = 'split-word-inner';
              inner.style.setProperty('--i', String(indexCounter++));
              inner.textContent = tok;
              mask.appendChild(inner);
              frag.appendChild(mask);
            }
          });
          node.parentNode.replaceChild(frag, node);
        } else if (node.nodeType === Node.ELEMENT_NODE) {
          Array.from(node.childNodes).forEach(walk);
        }
      };
      walk(el);
    });
  }

  function initMotionSystem() {
    splitTextWithIndices();
    initHeroSonar();

    const progressEl = document.getElementById('scrollProgress');
    const navbarEl = document.querySelector('.navbar');
    const scrollRingBtn = document.getElementById('scrollRingBtn');
    const scrollRingCircle = document.getElementById('scrollRingCircle');
    const heroGlow1 = document.querySelector('.hero-glow-1');
    const heroGlow2 = document.querySelector('.hero-glow-2');
    const footerMonumental = document.querySelector('.footer-monumental');
    const RING_CIRC = 119.38;

    // Interactive Pointer Spotlight on Dark Telemetry & Feature Cards
    const spotlightTargets = document.querySelectorAll(
      '.sw-card, .team-card, .tft-bezel-card, .math-telemetry-card, .sim-panel, .story-stage-card'
    );
    spotlightTargets.forEach((card) => {
      card.classList.add('spotlight-card');
      card.addEventListener('pointermove', (e) => {
        const rect = card.getBoundingClientRect();
        card.style.setProperty('--mx', `${e.clientX - rect.left}px`);
        card.style.setProperty('--my', `${e.clientY - rect.top}px`);
      });
    });

    // Split thesis text for smooth word-by-word reading reveal
    document.querySelectorAll('[data-word-scrub="true"]').forEach((el) => {
      const words = el.textContent.trim().split(/\s+/);
      el.innerHTML = words.map((w) => `<span class="scrub-word">${w}</span>`).join(' ');
    });
    const scrubWords = Array.from(document.querySelectorAll('.thesis-scrub-text .scrub-word'));
    const thesisBlock = document.querySelector('.thesis-block');

    // Connected Telemetry Scene (#kinetic-story)
    const storySection = document.getElementById('kinetic-story');
    const stageCards = storySection ? Array.from(storySection.querySelectorAll('.story-stage-card')) : [];
    const stepDots = storySection ? Array.from(storySection.querySelectorAll('.sp-step')) : [];
    const storyCycleCounter = document.getElementById('storyCycleCounter');
    const tetherPath = document.getElementById('tetherPath');
    const tetherStartYs = [42, 118, 198, 274];
    let currentStage = 0;
    let userLockedStage = false;

    function activateStoryStage(idx) {
      if (idx < 0 || idx >= stageCards.length) return;
      currentStage = idx;
      stageCards.forEach((c, i) => c.classList.toggle('is-active', i === idx));
      stepDots.forEach((d, i) => {
        const active = i === idx;
        d.classList.toggle('active', active);
        d.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      if (storyCycleCounter) {
        storyCycleCounter.innerHTML = `GIAI ĐOẠN <strong>0${idx + 1}</strong>/04`;
      }
      if (tetherPath) {
        const sy = tetherStartYs[idx] || 42;
        tetherPath.setAttribute('d', `M 0,${sy} C 34,${sy} 26,160 60,160`);
      }
    }

    setupTablist(stepDots, (dot) => {
      userLockedStage = true;
      activateStoryStage(parseInt(dot.dataset.step || '0', 10));
    });
    activateStoryStage(0);

    // Smooth Scroll-to-Top button
    if (scrollRingBtn) {
      scrollRingBtn.addEventListener('click', () => {
        window.scrollTo({ top: 0, behavior: prefersReducedMotion ? 'auto' : 'smooth' });
      });
    }

    // Scroll-linked updates throttled via rAF
    let scrollRafPending = false;
    function onScrollUpdate() {
      scrollRafPending = false;
      const scrollTop = window.scrollY || window.pageYOffset || 0;
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
      const ratio = maxScroll > 0 ? Math.min(1, Math.max(0, scrollTop / maxScroll)) : 0;

      if (progressEl) {
        progressEl.style.width = `${(ratio * 100).toFixed(2)}%`;
      }
      if (navbarEl) {
        navbarEl.classList.toggle('is-scrolled', scrollTop > 40);
      }
      if (scrollRingBtn && scrollRingCircle) {
        scrollRingBtn.classList.toggle('is-visible', scrollTop > 360);
        scrollRingCircle.style.strokeDashoffset = String(RING_CIRC * (1 - ratio));
      }

      if (!prefersReducedMotion) {
        // Gentle Hero glow parallax
        if (heroGlow1 && scrollTop < 900) {
          heroGlow1.style.transform = `translate3d(0, ${(scrollTop * 0.14).toFixed(1)}px, 0)`;
        }
        if (heroGlow2 && scrollTop < 900) {
          heroGlow2.style.transform = `translate3d(0, ${(-scrollTop * 0.1).toFixed(1)}px, 0)`;
        }

        // Dynamic letter-spacing breathing on footer monumental wordmark
        if (footerMonumental && ratio > 0.78) {
          const fp = Math.min(1, (ratio - 0.78) / 0.22);
          footerMonumental.style.setProperty('--footer-ls', `${(-0.04 + fp * 0.045).toFixed(4)}em`);
        }

        // Word-by-word opacity scrub in Section 01
        if (thesisBlock && scrubWords.length) {
          const rect = thesisBlock.getBoundingClientRect();
          const vh = window.innerHeight || 800;
          const startY = vh * 0.88;
          const endY = vh * 0.25;
          const p = Math.min(1, Math.max(0, (startY - rect.top) / Math.max(1, startY - endY)));
          const litCount = Math.round(p * scrubWords.length);
          scrubWords.forEach((w, idx) => {
            w.style.opacity = idx < litCount ? '1' : '0.28';
          });
        }

        // Gentle scroll-synced stage progression in #kinetic-story on desktop
        if (!userLockedStage && storySection && window.innerWidth >= 993) {
          const sRect = storySection.getBoundingClientRect();
          const vh = window.innerHeight || 800;
          if (sRect.top < vh * 0.75 && sRect.bottom > vh * 0.25) {
            const prog = Math.min(0.99, Math.max(0, (vh * 0.75 - sRect.top) / (sRect.height + vh * 0.3)));
            const targetIdx = Math.min(stageCards.length - 1, Math.floor(prog * stageCards.length));
            if (targetIdx !== currentStage) {
              activateStoryStage(targetIdx);
            }
          }
        }
      }
    }

    window.addEventListener('scroll', () => {
      if (!scrollRafPending) {
        scrollRafPending = true;
        requestAnimationFrame(onScrollUpdate);
      }
    }, { passive: true });
    onScrollUpdate();

    // Count-Up Helper
    function animateCountUp(el) {
      if (el.dataset.counted === '1') return;
      el.dataset.counted = '1';
      if (prefersReducedMotion) return;
      const target = parseFloat(el.dataset.target || '0');
      const decimals = parseInt(el.dataset.decimals || '2', 10);
      const suffix = el.dataset.suffix || '';
      const duration = 850;
      const start = performance.now();
      function step(now) {
        const t = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - t, 3);
        el.textContent = `${(target * eased).toFixed(decimals).replace('.', ',')}${suffix}`;
        if (t < 1) requestAnimationFrame(step);
      }
      requestAnimationFrame(step);
    }

    // Assign Staggered Delays to Sibling Cascades
    [
      '.layers-stack .layer-item',
      '.innovations-editorial-list .inno-row',
      '.software-showcase .sw-card',
      '.proto-timeline .proto-card',
      '.team-grid .team-card',
      '.honesty-grid .honesty-box'
    ].forEach((sel) => {
      document.querySelectorAll(sel).forEach((el, idx) => {
        el.style.setProperty('--stagger', `${Math.min(idx, 6) * 65}ms`);
      });
    });

    // Bulletproof IntersectionObserver Reveals (never hides content on reduced motion or jump)
    const revealTargets = document.querySelectorAll(
      '.section-header, .problem-card, .architecture-panel, .layer-item, .inno-row, .filter-pipeline-card, .sim-panel, .tft-bezel-card, .math-telemetry-card, .sw-card, .proto-card, .chart-card, .table-card, .cost-card, .honesty-box, .team-card'
    );

    if (!prefersReducedMotion && 'IntersectionObserver' in window) {
      revealTargets.forEach((el) => el.classList.add('reveal-target'));
      const io = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            io.unobserve(entry.target);
          }
        });
      }, { threshold: 0.05, rootMargin: '0px 0px -24px 0px' });

      revealTargets.forEach((el) => io.observe(el));

      // Reveal immediately if user clicks an anchor link
      document.querySelectorAll('a[href^="#"]').forEach((link) => {
        link.addEventListener('click', () => {
          revealTargets.forEach((el) => el.classList.add('is-visible'));
        });
      });

      const countEls = document.querySelectorAll('.count-up');
      const countIo = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            animateCountUp(entry.target);
            countIo.unobserve(entry.target);
          }
        });
      }, { threshold: 0.2 });
      countEls.forEach((el) => countIo.observe(el));
    } else {
      scrubWords.forEach((w) => { w.style.opacity = '1'; });
    }
  }

  initMotionSystem();
})();
