(() => {
  'use strict';

  // --- Mobile Navigation ---
  const navToggle = document.getElementById('navToggle');
  const navLinks = document.getElementById('navLinks');
  if (navToggle && navLinks) {
    navToggle.addEventListener('click', () => {
      navLinks.classList.toggle('open');
    });
    navLinks.querySelectorAll('a').forEach((a) => {
      a.addEventListener('click', () => navLinks.classList.remove('open'));
    });
  }

  // --- Hero Visual Switcher ---
  const vTabs = document.querySelectorAll('.v-tab');
  const heroPreviewImg = document.getElementById('heroPreviewImg');
  const heroImgCaption = document.getElementById('heroImgCaption');
  vTabs.forEach((btn) => {
    btn.addEventListener('click', () => {
      vTabs.forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      heroPreviewImg.src = btn.dataset.img;
      heroPreviewImg.alt = `FloodWater — ${btn.textContent.trim()}`;
      heroImgCaption.textContent = btn.dataset.caption;
    });
  });

  // --- Hardware Section Tabs ---
  const tabBtns = document.querySelectorAll('.tab-btn');
  const tabPanels = document.querySelectorAll('.tab-panel');
  tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      tabBtns.forEach((b) => b.classList.remove('active'));
      tabPanels.forEach((p) => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(btn.dataset.tab).classList.add('active');
    });
  });

  // --- Image Lightbox ---
  const lightbox = document.getElementById('lightbox');
  const lightboxImg = document.getElementById('lightboxImg');
  const lightboxCaption = document.getElementById('lightboxCaption');
  const lightboxClose = document.getElementById('lightboxClose');

  document.querySelectorAll('.zoomable').forEach((img) => {
    img.addEventListener('click', () => {
      lightboxImg.src = img.src;
      lightboxCaption.textContent = img.alt || '';
      lightbox.classList.add('open');
      lightbox.setAttribute('aria-hidden', 'false');
    });
  });

  function closeLightbox() {
    lightbox.classList.remove('open');
    lightbox.setAttribute('aria-hidden', 'true');
  }

  lightboxClose.addEventListener('click', closeLightbox);
  lightbox.addEventListener('click', (e) => {
    if (e.target === lightbox) closeLightbox();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeLightbox();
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
    } else {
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

  // Preset buttons
  presetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      presetBtns.forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      sliderH.value = btn.dataset.h;
      sliderV.value = btn.dataset.v;
      sliderRain.value = btn.dataset.rain;
      toggleErr.checked = btn.dataset.err === 'true';
      updateLogicAndTelemetry();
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
      pill.classList.toggle('active', parseInt(pill.dataset.page, 10) === state.tftPage);
    });
  }

  btnBootPage.addEventListener('click', () => setTftPage(state.tftPage + 1));
  tftPills.forEach((pill) => {
    pill.addEventListener('click', () => setTftPage(parseInt(pill.dataset.page, 10)));
  });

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
    requestAnimationFrame(animateSimulator);
  }

  updateLogicAndTelemetry();
  requestAnimationFrame(animateSimulator);

  // =========================================================================
  // CALIBRATION CHART (Table 3 Experimental Results)
  // =========================================================================
  const calCanvas = document.getElementById('calibrationChart');
  if (calCanvas) {
    const ctx = calCanvas.getContext('2d');
    const W = calCanvas.width;
    const H = calCanvas.height;

    const data = [
      { ruler: 2.0, station: 2.31, err: '+0,31' },
      { ruler: 4.0, station: 4.18, err: '−0,18' },
      { ruler: 6.0, station: 6.24, err: '+0,24' },
      { ruler: 8.0, station: 8.12, err: '−0,12' },
      { ruler: 10.0, station: 10.09, err: '+0,09' },
      { ruler: 12.0, station: 11.85, err: '−0,15' }
    ];

    const padL = 48;
    const padR = 24;
    const padT = 32;
    const padB = 46;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const maxY = 14;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);

    // Horizontal grid lines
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

    // Bars
    const groupW = plotW / data.length;
    const barW = 22;

    data.forEach((d, i) => {
      const gx = padL + i * groupW + groupW / 2;

      // Ruler bar
      const h1 = (d.ruler / maxY) * plotH;
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(gx - barW - 2, padT + plotH - h1, barW, h1);

      // Station bar
      const h2 = (d.station / maxY) * plotH;
      ctx.fillStyle = '#06b6d4';
      ctx.fillRect(gx + 2, padT + plotH - h2, barW, h2);

      // Value label above station bar
      ctx.fillStyle = '#0f172a';
      ctx.font = '700 10px "JetBrains Mono", monospace';
      ctx.fillText(d.station.toFixed(2).replace('.', ','), gx - 4, padT + plotH - h2 - 6);

      // X-axis label
      ctx.fillStyle = '#334155';
      ctx.font = '600 11px "Be Vietnam Pro", sans-serif';
      ctx.fillText(`Mức ${d.ruler}cm`, gx - 24, H - 18);
    });

    // Legend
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
})();
