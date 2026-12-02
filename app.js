(() => {
  const SUPABASE_URL = 'https://unjozrnaiigkyinqckod.supabase.co';
  const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_yGyToOs_ZkP__W-NSKe6rw_pF0HGc5j';
  const cloudSessionKey = 'polaris-operations-supabase-session';
  const pointPositionsByDepth = {
  27: [
    [4, 50], [12, 12], [12, 31], [12, 50], [12, 69], [12, 88],
    [25, 12], [25, 31], [25, 50], [25, 69], [25, 88],
    [39, 10], [39, 32], [39, 50], [39, 68], [39, 90],
    [51, 10], [51, 32], [51, 50], [51, 68], [51, 90],
    [75, 12], [75, 31], [75, 50], [75, 69], [75, 88], [96, 50]
  ],
  17: [
    [7.67, 13.07], [7.67, 49.93], [7.67, 87.47], [17.08, 74.55], [17.08, 27.47], [31.67, 50.07],
    [40.44, 74.55], [40.44, 27.47], [49.85, 49.8], [59.03, 74.55], [59.03, 27.47], [67.39, 49.8],
    [81.68, 74.55], [82.56, 27.47], [91.39, 13.07], [91.39, 49.93], [91.39, 87.33]
  ],
  29: [
    [7.4, 11], [7.4, 49.6], [7.4, 84.8], [18.5, 90.5], [17.4, 76.1], [21.4, 62.8], [17.4, 49.6], [21.4, 38.1], [17.4, 25.3], [18.5, 5.4],
    [38.1, 5.4], [38.1, 49.6], [38.1, 90.5], [50.1, 90.5], [50.1, 49.6], [50.1, 5.4], [62.8, 5.4], [62.8, 49.6], [62.8, 90.5],
    [81.3, 90.5], [82.2, 76], [78.4, 62.8], [82.2, 49.6], [78.4, 35], [82.2, 23.7], [82.2, 5.4], [93.5, 15.9], [93.5, 49.6], [92.4, 82.6]
  ],
  37: [
    // Point 1 starts at the left-side mid point; the photographed labels continue around each lane.
    [3.3, 50], [5, 20], [5, 35], [6, 50], [5, 65], [5, 80],
    [15, 18], [15, 35], [15, 50], [15, 65], [15, 80],
    [27, 15], [27, 34], [27, 50], [27, 67], [27, 84],
    [39, 10], [39, 34], [39, 50], [39, 67], [39, 92],
    [51, 11], [51, 34], [51, 50], [51, 67], [51, 92],
    [72, 8], [72, 31], [72, 50], [72, 72], [72, 98],
    [90, 9], [90, 31], [90, 50], [90, 73], [90, 93], [95, 50]
  ]};
  // Rink names are mapped from star_center_rink_names.csv by StarCenter location.
  const rinkNamesByLocation = {
    Euless: ['Lehtinen Rink', 'Zubov Rink'],
    'Farmers Branch': ['Tom Gaglardi Rink', 'Bob Gainey Rink'],
    Mansfield: ['Darian Hatcher Rink', 'Brenden Morrow Rink'],
    McKinney: ['North Rink', 'South Rink'],
    Plano: ['US Rink', 'World Rink'],
    Richardson: ['Red Rink', 'Blue Rink'],
    Frisco: ['Stars Rink', 'Arena Rink'],
    Northlake: ['Montini Rink', 'Joe Nieuwendyk Rink'],
    'Valley Ranch': ['Norman Green Rink', 'Ken Hitchcock Rink']
  };
  const $ = (id) => document.getElementById(id);
  const selectedDepthCount = () => Number($('depth-select').value.match(/^\d+/)?.[0] || 29);
  let pointPositions = pointPositionsByDepth[29];
  let cloudSession = readCloudSession();
  let savedChecks = [];
  let currentSavedCheckId = null;
  let currentSavedCheckSubmittedAt = null;

  function readCloudSession() {
    try { return JSON.parse(localStorage.getItem(cloudSessionKey) || 'null'); } catch { return null; }
  }

  function setCloudSession(session) {
    cloudSession = session;
    if (session?.access_token) localStorage.setItem(cloudSessionKey, JSON.stringify(session));
    else localStorage.removeItem(cloudSessionKey);
    updateCloudPanel();
  }

  function updateCloudPanel() {
    const signedIn = Boolean(cloudSession?.access_token);
    $('cloud-signin').hidden = signedIn;
    $('cloud-account').hidden = !signedIn;
    if (signedIn) $('cloud-account-email').textContent = cloudSession.user?.email || 'Signed in';
  }

  function setCloudStatus(message, state = '') {
    const status = $('cloud-status');
    status.textContent = message;
    status.dataset.state = state;
  }

  async function authRequest(path, payload) {
    const response = await fetch(`${SUPABASE_URL}/auth/v1/${path}`, {
      method: 'POST',
      headers: { apikey: SUPABASE_PUBLISHABLE_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.msg || data.message || data.error_description || data.error || 'Authentication request failed.');
    return data;
  }

  async function refreshCloudSession() {
    if (!cloudSession?.refresh_token) return false;
    try {
      const refreshed = await authRequest('token?grant_type=refresh_token', { refresh_token: cloudSession.refresh_token });
      setCloudSession(refreshed);
      return true;
    } catch {
      setCloudSession(null);
      return false;
    }
  }

  async function cloudRequest(path, options = {}, retry = true) {
    if (!cloudSession?.access_token) throw new Error('Sign in to use cloud check storage.');
    const response = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
      ...options,
      headers: {
        apikey: SUPABASE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${cloudSession.access_token}`,
        'Content-Type': 'application/json',
        ...(options.headers || {})
      }
    });
    if (response.status === 401 && retry && await refreshCloudSession()) return cloudRequest(path, options, false);
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.message || data.details || data.hint || 'Cloud request failed.');
    return data;
  }

  async function loadSavedChecks() {
    const params = new URLSearchParams({ select: 'id,location,rink_name,depth_count,submitted_at,readings', order: 'submitted_at.desc' });
    savedChecks = await cloudRequest(`ice_depth_checks?${params}`);
    const select = $('saved-check-select');
    select.replaceChildren(new Option('Choose a saved check', ''));
    savedChecks.forEach(check => {
      const date = new Date(check.submitted_at).toLocaleString();
      select.add(new Option(`${check.location} · ${check.rink_name} · ${check.depth_count}-Point · ${date}`, check.id));
    });
    $('load-saved-check').disabled = savedChecks.length === 0;
    renderHistorySeries();
  }

  let historyRecords = [];
  let historyPlayTimer = null;
  let historyView = 'flat';
  let terrainDragStart = null;
  const samplePointCount = pointPositionsByDepth[27].length;
  const sampleHistoryKey = 'sample|Northlake|Montini Rink|27';
  function makeSampleHistory() {
    let seed = 27272026;
    const random = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    const today = new Date();
    today.setHours(10, 0, 0, 0);
    return Array.from({ length: 30 }, (_, frame) => {
      const readings = {};
      const outlierCount = frame < 21 ? 3 : 2; // 81 of 810 readings (10%) fall just outside the 1.00–1.50 in band.
      const outlierPoints = new Set(Array.from({ length: outlierCount }, (_, j) => (frame * 7 + j * 9) % samplePointCount + 1));
      for (let point = 1; point <= samplePointCount; point++) {
        const slowWave = Math.sin((frame / 29) * Math.PI * 2 + point * .42) * .055;
        const localWave = Math.sin(frame * .53 + point * 1.7) * .025;
        if (outlierPoints.has(point)) {
          const outsideLow = (frame + point) % 2 === 0;
          readings[point] = (outsideLow ? .82 + random() * .16 : 1.52 + random() * .16).toFixed(2);
        } else {
          const base = 1.10 + ((point * 13) % 35) / 100;
          readings[point] = Math.max(1.01, Math.min(1.49, base + slowWave + localWave)).toFixed(2);
        }
      }
      const submitted = new Date(today);
      submitted.setDate(today.getDate() - (29 - frame));
      return { id: `sample-27-v2-${frame + 1}`, location: 'Northlake', rink_name: 'Montini Rink', depth_count: samplePointCount, submitted_at: submitted.toISOString(), readings, is_sample: true };
    });
  }
  const sampleHistory = makeSampleHistory();
  function renderHistorySeries() {
    const select = $('history-series');
    const previous = select.value;
    const groups = new Map();
    savedChecks.forEach(check => {
      const key = `${check.location}|${check.rink_name}|${check.depth_count}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(check);
    });
    groups.set(sampleHistoryKey, sampleHistory);
    select.replaceChildren(new Option('Choose a saved series', ''));
    [...groups.entries()].forEach(([key, checks]) => {
      const sorted = checks.slice().sort((a, b) => new Date(a.submitted_at) - new Date(b.submitted_at));
      const first = new Date(sorted[0].submitted_at).toLocaleDateString();
      const last = new Date(sorted[sorted.length - 1].submitted_at).toLocaleDateString();
      const sampleTag = key === sampleHistoryKey ? 'SAMPLE DATA · ' : '';
      select.add(new Option(`${sampleTag}${sorted[0].location} · ${sorted[0].rink_name} · ${sorted[0].depth_count}-Point · ${sorted.length} checks (${first}${first === last ? '' : `–${last}`})`, key));
    });
    if ([...select.options].some(option => option.value === previous)) select.value = previous;
    if (!cloudSession?.access_token) $('history-status').textContent = 'A 30-check sample timeline is ready to explore. Sign in on the New check page to view your saved readings.';
    else if (!savedChecks.length) $('history-status').textContent = 'No submitted checks yet. Explore the sample timeline or submit checks to build your own.';
    else $('history-status').textContent = `${savedChecks.length} saved ${savedChecks.length === 1 ? 'check' : 'checks'} available, plus a 30-check sample. Series with matching rink and depth count can be compared over time.`;
    if (select.value) select.dispatchEvent(new Event('change'));
    else {
      $('history-map-wrap').hidden = true;
      $('history-empty').hidden = false;
    }
  }

  function stopHistoryPlayback() {
    if (historyPlayTimer) window.clearInterval(historyPlayTimer);
    historyPlayTimer = null;
    const button = $('play-timeline');
    button.textContent = '▶ Play timeline';
    button.setAttribute('aria-pressed', 'false');
  }

  function showHistoryFrame() {
    if (!historyRecords.length) return;
    const index = Number($('history-slider').value);
    const record = historyRecords[index];
    const date = new Date(record.submitted_at);
    $('timeline-current').textContent = `Check ${index + 1} of ${historyRecords.length}`;
    $('timeline-start').textContent = new Date(historyRecords[0].submitted_at).toLocaleDateString();
    $('timeline-end').textContent = new Date(historyRecords[historyRecords.length - 1].submitted_at).toLocaleDateString();
    $('history-date').textContent = `${date.toLocaleString()} · ${Object.keys(record.readings || {}).length} of ${record.depth_count} points measured`;
    $('timeline-reading-count').textContent = `${record.location} · ${record.rink_name} · ${record.depth_count} points`;
    const nums = historyRecords.flatMap(item => Object.values(item.readings || {}).map(Number).filter(Number.isFinite));
    let min = Math.min(...nums), max = Math.max(...nums);
    if (!nums.length) { min = 0; max = 1; }
    if (max === min) max = min + 1;
    const count = Number(record.depth_count);
    const positions = pointPositionsByDepth[count] || [];
    const values = record.readings || {};
    $('history-heat-points').innerHTML = positions.map(([x, y], pointIndex) => {
      const point = pointIndex + 1;
      const val = values[point] == null ? null : Number(values[point]);
      const ratio = val == null ? 0 : Math.max(0, Math.min(1, (val - min) / (max - min)));
      const hue = 210 - ratio * 195;
      const color = val == null ? '#dfe5e1' : `hsl(${hue} 78% 58%)`;
      return `<span class="heat-point${val == null ? ' unmeasured' : ''}" style="left:${x}%;top:${y}%;--heat-color:${color}" title="Point ${point}: ${val == null ? 'No reading' : `${val} in`}">${val == null ? '—' : val}</span>`;
    }).join('');
    if (historyView === 'terrain') drawTerrainMap(record);
  }

  function drawTerrainMap(record) {
    const canvas = $('terrain-canvas');
    const width = Math.max(360, canvas.clientWidth || 1100);
    const height = width * 640 / 1100;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const positions = pointPositionsByDepth[Number(record.depth_count)] || [];
    const samples = positions.map(([px, py], i) => ({ x: px * 16, y: py * 6.9, value: Number(record.readings?.[i + 1]) })).filter(p => Number.isFinite(p.value));
    const seriesValues = historyRecords.flatMap(check => Object.values(check.readings || {}).map(Number).filter(Number.isFinite));
    const min = Math.min(...seriesValues), max = Math.max(...seriesValues);
    const spread = Math.max(.01, max - min);
    const measureAt = (x, y) => {
      let weighted = 0, weights = 0;
      for (const p of samples) {
        const dx = (x - p.x) / 1.55, dy = y - p.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < 1) return p.value;
        const w = 1 / Math.pow(d2, 1.45);
        weighted += w * p.value; weights += w;
      }
      return weights ? weighted / weights : min;
    };
    const heightAt = (x, y) => Math.max(0, measureAt(x, y) - min) * Number($('terrain-relief').value);
    const angle = Number($('terrain-angle').value) * Math.PI / 180;
    const cos = Math.cos(angle), sin = Math.sin(angle), pitch = .46;
    const rotate = (x, y) => { const dx = x - 800, dy = (y - 345) * 2; return { u: dx * cos - dy * sin, v: dx * sin + dy * cos }; };
    const corners = [[38,28],[1562,28],[1562,662],[38,662]].map(([x,y]) => rotate(x,y));
    const minU = Math.min(...corners.map(p=>p.u)), maxU = Math.max(...corners.map(p=>p.u));
    const minV = Math.min(...corners.map(p=>p.v)), maxV = Math.max(...corners.map(p=>p.v));
    const scale = Math.min((width - 128) / (maxU - minU), (height - 128) / ((maxV - minV) * pitch));
    const project = (x, y, z = 0) => {
      const {u,v} = rotate(x,y);
      return { x: width / 2 + (u - (minU + maxU) / 2) * scale, y: height / 2 + 10 + (v - (minV + maxV) / 2) * scale * pitch - z };
    };
    const colorAt = value => {
      const ratio = Math.max(0, Math.min(1, (value - min) / spread));
      return `hsl(${210 - ratio * 195} 76% ${51 + ratio * 5}%)`;
    };
    const insideRink = (x, y) => {
      const cx = Math.max(228, Math.min(1372, x));
      const cy = Math.max(218, Math.min(472, y));
      return (x - cx) ** 2 + (y - cy) ** 2 <= 190 ** 2;
    };
    const drawWorldPath = (coords, close = false, stroke = '#62776a', lineWidth = 2) => {
      if (!coords.length) return;
      ctx.beginPath();
      coords.forEach(([x, y], i) => {
        const p = project(x, y, heightAt(x, y) + .6);
        if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
      });
      if (close) ctx.closePath();
      ctx.strokeStyle = stroke; ctx.lineWidth = lineWidth; ctx.stroke();
    };

    // Draw an interpolated surface, with vertical relief exaggerated so subtle depth changes read clearly.
    const step = 42;
    for (let y = 28; y < 662; y += step) {
      for (let x = 38; x < 1562; x += step) {
        const cx = x + step / 2, cy = y + step / 2;
        if (!insideRink(cx, cy)) continue;
        const corners = [[x, y], [x + step, y], [x + step, y + step], [x, y + step]];
        const centerValue = measureAt(cx, cy);
        ctx.beginPath();
        corners.forEach(([px, py], i) => {
          const p = project(px, py, heightAt(px, py));
          if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
        });
        ctx.closePath();
        ctx.fillStyle = colorAt(centerValue);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.lineWidth = .65; ctx.stroke();
      }
    }

    const outline = [];
    const arc = (cx, cy, start, end) => { for (let a = start; a <= end; a += 6) { const rad = a * Math.PI / 180; outline.push([cx + 190 * Math.cos(rad), cy + 190 * Math.sin(rad)]); } };
    outline.push([228, 28], [1372, 28]); arc(1372, 218, -90, 0); outline.push([1562, 472]); arc(1372, 472, 0, 90); outline.push([228, 662]); arc(228, 472, 90, 180); outline.push([38, 218]); arc(228, 218, 180, 270);
    drawWorldPath(outline, true, '#24382b', 3);

    const verticalLine = (x, y1, y2, color) => drawWorldPath(Array.from({ length: 36 }, (_, i) => [x, y1 + (y2 - y1) * i / 35]), false, color, 1.5);
    verticalLine(800, 28, 662, 'rgba(255,255,255,.78)');
    verticalLine(590, 28, 662, 'rgba(255,255,255,.68)');
    verticalLine(1010, 28, 662, 'rgba(255,255,255,.68)');
    verticalLine(150, 28, 662, 'rgba(40,55,45,.45)');
    verticalLine(1450, 28, 662, 'rgba(40,55,45,.45)');
    const drawCircle = (cx, cy, radius, color) => drawWorldPath(Array.from({ length: 91 }, (_, i) => { const a = i * Math.PI * 2 / 90; return [cx + radius * Math.cos(a), cy + radius * Math.sin(a)]; }), true, color, 1.3);
    drawCircle(800, 345, 112, 'rgba(255,255,255,.8)');
    [[290,190],[1310,190],[290,500],[1310,500]].forEach(([x,y]) => drawCircle(x,y,94,'rgba(255,255,255,.74)'));

    samples.forEach((point, i) => {
      const z = heightAt(point.x, point.y);
      const foot = project(point.x, point.y, 0), tip = project(point.x, point.y, z);
      const hue = 210 - Math.max(0, Math.min(1, (point.value - min) / spread)) * 195;
      ctx.beginPath(); ctx.moveTo(foot.x, foot.y); ctx.lineTo(tip.x, tip.y);
      ctx.strokeStyle = 'rgba(27,45,33,.52)'; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.beginPath(); ctx.arc(tip.x, tip.y, 8, 0, Math.PI * 2);
      ctx.fillStyle = `hsl(${hue} 78% 48%)`; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
      ctx.font = '700 10px Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(255,255,255,.92)'; ctx.strokeText(point.value.toFixed(2), tip.x, tip.y - 14);
      ctx.fillStyle = '#16281c'; ctx.fillText(point.value.toFixed(2), tip.x, tip.y - 14);
    });
  }

  function setHistoryView(mode) {
    historyView = mode;
    const terrain = mode === 'terrain';
    $('history-flat-map').hidden = terrain;
    $('history-terrain-map').hidden = !terrain;
    $('terrain-controls').hidden = !terrain;
    $('history-flat-view').classList.toggle('is-active', !terrain);
    $('history-terrain-view').classList.toggle('is-active', terrain);
    $('history-flat-view').setAttribute('aria-pressed', String(!terrain));
    $('history-terrain-view').setAttribute('aria-pressed', String(terrain));
    if (terrain && historyRecords.length) requestAnimationFrame(() => drawTerrainMap(historyRecords[Number($('history-slider').value)]));
  }

  function updateTerrainControlLabels() {
    $('terrain-angle-output').textContent = `${$('terrain-angle').value}°`;
    $('terrain-relief-output').textContent = `${$('terrain-relief').value} px/in`;
  }

  function selectHistorySeries() {
    stopHistoryPlayback();
    const key = $('history-series').value;
    historyRecords = !key ? [] : key === sampleHistoryKey ? sampleHistory : savedChecks.filter(check => `${check.location}|${check.rink_name}|${check.depth_count}` === key).sort((a, b) => new Date(a.submitted_at) - new Date(b.submitted_at));
    if (!historyRecords.length) {
      $('history-map-wrap').hidden = true;
      $('history-empty').hidden = false;
      return;
    }
    const first = historyRecords[0];
    $('history-map-title').textContent = `${first.location} · ${first.rink_name} · ${first.depth_count}-point depth map`;
    $('history-map-wrap').hidden = false;
    $('history-empty').hidden = true;
    const slider = $('history-slider');
    slider.min = '0'; slider.max = String(historyRecords.length - 1); slider.step = '1'; slider.value = '0';
    $('play-timeline').disabled = historyRecords.length < 2;
    showHistoryFrame();
  }

  function setPage(page) {
    const history = page === 'history';
    $('setup').hidden = history;
    $('rink-stage').hidden = history || !$('rink-stage').classList.contains('is-active');
    $('submit-row').hidden = history || !active || !checkIsComplete();
    $('history-page').hidden = !history;
    $('nav-new-check').classList.toggle('is-active', !history);
    $('nav-history').classList.toggle('is-active', history);
    $('nav-new-check').setAttribute('aria-current', history ? 'false' : 'page');
    $('nav-history').setAttribute('aria-current', history ? 'page' : 'false');
    if (history) window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function saveCheckToCloud() {
    if (currentSavedCheckId) return currentSavedCheckId;
    if (!cloudSession?.access_token) return null;
    const rows = await cloudRequest('ice_depth_checks', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({
        location: $('asset-select').value,
        rink_name: $('pad-select').value,
        depth_count: selectedDepthCount(),
        unit: 'in',
        readings
      })
    });
    currentSavedCheckId = rows[0]?.id || null;
    currentSavedCheckSubmittedAt = rows[0]?.submitted_at || null;
    await loadSavedChecks();
    return currentSavedCheckId;
  }

  async function signInOrSignUp(mode) {
    const email = $('cloud-email').value.trim();
    const password = $('cloud-password').value;
    if (!email || password.length < 8) {
      setCloudStatus('Enter your email and a password with at least 8 characters.', 'error');
      return;
    }
    const button = mode === 'signup' ? $('cloud-sign-up') : $('cloud-sign-in');
    button.disabled = true;
    setCloudStatus(mode === 'signup' ? 'Creating your account…' : 'Signing in…');
    try {
      const session = await authRequest(mode === 'signup' ? 'signup' : 'token?grant_type=password', { email, password });
      if (session.access_token) {
        setCloudSession(session);
        await loadSavedChecks();
        setCloudStatus('Signed in. Submitted checks are saved to your account.', 'success');
      } else {
        setCloudStatus('Check your email to confirm your account, then sign in.', 'success');
      }
    } catch (error) {
      setCloudStatus(error.message, 'error');
    } finally {
      button.disabled = false;
    }
  }

  async function signOut() {
    try {
      await fetch(`${SUPABASE_URL}/auth/v1/logout`, {
        method: 'POST',
        headers: { apikey: SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${cloudSession?.access_token || ''}` }
      });
    } catch {
      // Local sign-out still clears this browser's saved session if the network is unavailable.
    } finally {
      setCloudSession(null);
      savedChecks = [];
      $('saved-check-select').replaceChildren(new Option('No saved checks yet', ''));
      $('load-saved-check').disabled = true;
      renderHistorySeries();
      setCloudStatus('Signed out. Browser drafts remain saved on this device.');
    }
  }

  updateCloudPanel();
  renderHistorySeries();
  const markerLayer = $('markers');
  const editor = $('point-editor');
  const viewport = document.querySelector('.rink-viewport');
  const legacyReadingsKey = 'polaris-ice-depth-readings';
  let readings = {};
  let selectedPoint = null;
  let active = false;
  let toastTimer;

  function readingsStorageKey() {
    return `polaris-ice-depth-readings:${encodeURIComponent($('asset-select').value)}:${encodeURIComponent($('pad-select').value)}:${selectedDepthCount()}`;
  }

  function loadReadings() {
    const key = readingsStorageKey();
    const saved = localStorage.getItem(key);
    if (saved) {
      try { return JSON.parse(saved) || {}; } catch { return {}; }
    }
    // Keep readings from the original single-check prototype available for the default rink.
    if (selectedDepthCount() === 29 && $('asset-select').value === 'Euless' && $('pad-select').value === 'Lehtinen Rink') {
      try { return JSON.parse(localStorage.getItem(legacyReadingsKey) || '{}'); } catch { return {}; }
    }
    return {};
  }

  function storeReadings() {
    localStorage.setItem(readingsStorageKey(), JSON.stringify(readings));
  }

  function updateRinks() {
    const location = $('asset-select').value;
    const rinkSelect = $('pad-select');
    const rinkNames = rinkNamesByLocation[location] || [];
    rinkSelect.replaceChildren(...rinkNames.map(name => new Option(name, name)));
    updateRinkLabel();
  }

  function updateRinkLabel() {
    const rinkName = $('pad-select').value;
    document.querySelector('.rink-label').textContent = rinkName.toUpperCase();
    document.querySelector('.rink-art').setAttribute('aria-label', `${rinkName} diagram`);
    $('selected-rink-caption').textContent = rinkName.toUpperCase();
    $('selected-location-caption').textContent = $('asset-select').value.toUpperCase();
    $('selected-depth-caption').textContent = `${selectedDepthCount()} POINTS`;
    $('point-count-note').textContent = `${selectedDepthCount()} measurement points`;
  }

  function updateDepthLayout() {
    pointPositions = pointPositionsByDepth[selectedDepthCount()];
    updateRinkLabel();
    readings = loadReadings();
    renderMarkers();
  }

  function setSelectionLocked(locked) {
    $('asset-select').disabled = locked;
    $('pad-select').disabled = locked;
    $('depth-select').disabled = locked;
  }

  $('asset-select').addEventListener('change', updateRinks);
  $('pad-select').addEventListener('change', updateRinkLabel);
  $('depth-select').addEventListener('change', updateDepthLayout);
  updateRinks();

  const mobileViewport = window.matchMedia('(max-width: 780px)');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const heroPoints = [...document.querySelectorAll('.hero-point')];
  const pointTimers = new Map();

  function scheduleDotMove(point, delay) {
    pointTimers.set(point, window.setTimeout(() => {
      pointTimers.delete(point);
      if (!mobileViewport.matches || reducedMotion.matches) return;
      const angle = Math.random() * Math.PI * 2;
      point.style.left = `${50 + 43 * Math.cos(angle)}%`;
      point.style.top = `${50 + 31 * Math.sin(angle)}%`;
      scheduleDotMove(point, 7000 + Math.random() * 4000);
    }, delay));
  }

  function stopDotMotion() {
    pointTimers.forEach(timer => window.clearTimeout(timer));
    pointTimers.clear();
    heroPoints.forEach(point => {
      point.style.removeProperty('left');
      point.style.removeProperty('top');
    });
  }

  function syncDotMotion() {
    stopDotMotion();
    if (mobileViewport.matches && !reducedMotion.matches) {
      heroPoints.forEach((point, index) => scheduleDotMove(point, 600 + index * 700));
    }
  }

  mobileViewport.addEventListener('change', syncDotMotion);
  reducedMotion.addEventListener('change', syncDotMotion);
  syncDotMotion();

  function renderMarkers() {
    markerLayer.innerHTML = pointPositions.map(([x, y], index) => {
      const point = index + 1;
      const value = readings[point];
      return `<button class="marker${value != null ? ' has-reading' : ''}${point === selectedPoint ? ' selected' : ''}" data-point="${point}" style="left:${x}%;top:${y}%" aria-label="Point ${point}${value != null ? `, ${value} inches` : ', no reading'}">${value != null ? `<span class="value">${value}</span>` : point}</button>`;
    }).join('');
    markerLayer.querySelectorAll('[data-point]').forEach(button => button.addEventListener('click', () => openPoint(Number(button.dataset.point))));
    updateSubmitButton();
  }

  function checkIsComplete() {
    return pointPositions.every((_, index) => readings[index + 1] != null);
  }

  function updateSubmitButton() {
    const submitRow = $('submit-row');
    if (!submitRow) return;
    $('submit-summary').textContent = `All ${selectedDepthCount()} points have readings.`;
    submitRow.hidden = !active || !checkIsComplete();
  }

  function openPoint(point) {
    if (!active) return;
    selectedPoint = point;
    $('editor-point').textContent = `#${point}`;
    $('reading-input').value = readings[point] ?? '';
    editor.hidden = false;
    renderMarkers();
    positionEditor(point);
    $('reading-input').focus({ preventScroll: true });
  }

  function positionEditor(point) {
    const [x, y] = pointPositions[point - 1];
    const bounds = viewport.getBoundingClientRect();
    const width = editor.offsetWidth;
    const height = editor.offsetHeight;
    const targetX = bounds.width * x / 100;
    const targetY = bounds.height * y / 100;
    const gap = 17;
    const candidates = [
      { side: 'right', left: targetX + gap, top: targetY - height / 2 },
      { side: 'left', left: targetX - width - gap, top: targetY - height / 2 },
      { side: 'below', left: targetX - width / 2, top: targetY + gap },
      { side: 'above', left: targetX - width / 2, top: targetY - height - gap }
    ];
    const fits = candidate => candidate.left >= 8 && candidate.top >= 8 &&
      candidate.left + width <= bounds.width - 8 && candidate.top + height <= bounds.height - 8;
    const preferred = x < 50 ? candidates[0] : candidates[1];
    const placement = fits(preferred) ? preferred : candidates.find(fits) || preferred;
    const left = Math.max(8, Math.min(bounds.width - width - 8, placement.left));
    const top = Math.max(8, Math.min(bounds.height - height - 8, placement.top));
    editor.dataset.side = placement.side;
    editor.style.left = `${left}px`;
    editor.style.top = `${top}px`;
    editor.style.setProperty('--arrow-offset', `${Math.max(16, Math.min((placement.side === 'above' || placement.side === 'below' ? width : height) - 16,
      placement.side === 'above' || placement.side === 'below' ? targetX - left : targetY - top))}px`);
  }

  function nextUnfilledPoint(afterPoint = 0) {
    for (let point = afterPoint + 1; point <= pointPositions.length; point++) {
      if (readings[point] == null) return point;
    }
    for (let point = 1; point <= afterPoint; point++) {
      if (readings[point] == null) return point;
    }
    return null;
  }

  function closeEditor() {
    $('point-editor').hidden = true;
    selectedPoint = null;
    renderMarkers();
  }

  function showToast(message) {
    const toast = $('toast');
    toast.textContent = message;
    toast.classList.add('visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('visible'), 2300);
  }

  function saveReading() {
    const raw = $('reading-input').value.trim();
    if (raw === '' || !Number.isFinite(Number(raw)) || Number(raw) < 0) {
      $('reading-input').focus();
      showToast('Enter a valid ice depth first.');
      return;
    }
    const point = selectedPoint;
    readings[point] = Number(raw).toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
    currentSavedCheckId = null;
    currentSavedCheckSubmittedAt = null;
    storeReadings();
    const chime = $('reading-chime');
    chime.currentTime = 0;
    chime.play().catch(() => {});
    const nextPoint = nextUnfilledPoint(point);
    if (nextPoint != null) {
      openPoint(nextPoint);
      showToast(`Reading saved for point ${point}. Next: point ${nextPoint}.`);
    } else {
      closeEditor();
      showToast('All point readings are complete.');
    }
  }

  function startCheck() {
    active = true;
    setSelectionLocked(true);
    $('rink-stage').classList.add('is-active');
    $('start-button').textContent = 'Complete';
    $('start-button').classList.add('complete-mode');
    renderMarkers();
    const firstPoint = nextUnfilledPoint();
    if (firstPoint != null) openPoint(firstPoint);
    else updateSubmitButton();
    $('rink-stage').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function resetCheck() {
    if (active && Object.keys(readings).length && !window.confirm('Reset this ice check and clear its saved readings?')) return;
    active = false;
    setSelectionLocked(false);
    readings = {};
    currentSavedCheckId = null;
    currentSavedCheckSubmittedAt = null;
    selectedPoint = null;
    localStorage.removeItem(readingsStorageKey());
    if (selectedDepthCount() === 29 && $('asset-select').value === 'Euless' && $('pad-select').value === 'Lehtinen Rink') localStorage.removeItem(legacyReadingsKey);
    $('rink-stage').classList.remove('is-active');
    $('start-button').textContent = 'Start';
    $('start-button').classList.remove('complete-mode');
    closeEditor();
    showToast('Ice check reset.');
  }

  $('start-button').addEventListener('click', () => {
    if (!active) {
      readings = loadReadings();
      currentSavedCheckId = null;
      currentSavedCheckSubmittedAt = null;
      startCheck();
      return;
    }
    closeEditor();
    active = false;
    setSelectionLocked(false);
    $('start-button').textContent = 'Start';
    $('start-button').classList.remove('complete-mode');
    updateSubmitButton();
    showToast('Ice check completed.');
  });
  $('reset-button').addEventListener('click', resetCheck);
  $('save-reading').addEventListener('click', saveReading);
  $('clear-reading').addEventListener('click', () => {
    delete readings[selectedPoint];
    currentSavedCheckId = null;
    currentSavedCheckSubmittedAt = null;
    storeReadings();
    closeEditor();
  });
  $('cloud-sign-in').addEventListener('click', () => signInOrSignUp('signin'));
  $('cloud-sign-up').addEventListener('click', () => signInOrSignUp('signup'));
  $('cloud-sign-out').addEventListener('click', signOut);
  $('nav-new-check').addEventListener('click', () => setPage('new'));
  $('nav-history').addEventListener('click', () => setPage('history'));
  $('history-series').addEventListener('change', selectHistorySeries);
  $('history-slider').addEventListener('input', showHistoryFrame);
  $('history-flat-view').addEventListener('click', () => setHistoryView('flat'));
  $('history-terrain-view').addEventListener('click', () => setHistoryView('terrain'));
  $('terrain-angle').addEventListener('input', () => {
    updateTerrainControlLabels();
    if (historyRecords.length && historyView === 'terrain') drawTerrainMap(historyRecords[Number($('history-slider').value)]);
  });
  $('terrain-relief').addEventListener('input', () => {
    updateTerrainControlLabels();
    if (historyRecords.length && historyView === 'terrain') drawTerrainMap(historyRecords[Number($('history-slider').value)]);
  });
  const terrainCanvas = $('terrain-canvas');
  terrainCanvas.addEventListener('pointerdown', event => {
    terrainDragStart = { x: event.clientX, angle: Number($('terrain-angle').value) };
    terrainCanvas.setPointerCapture(event.pointerId);
  });
  terrainCanvas.addEventListener('pointermove', event => {
    if (!terrainDragStart) return;
    const angle = (terrainDragStart.angle + (event.clientX - terrainDragStart.x) * .55 + 3600) % 360;
    $('terrain-angle').value = String(Math.round(angle));
    updateTerrainControlLabels();
    if (historyRecords.length && historyView === 'terrain') drawTerrainMap(historyRecords[Number($('history-slider').value)]);
  });
  terrainCanvas.addEventListener('pointerup', () => { terrainDragStart = null; });
  terrainCanvas.addEventListener('pointercancel', () => { terrainDragStart = null; });
  updateTerrainControlLabels();
  window.addEventListener('resize', () => {
    if (historyView === 'terrain' && historyRecords.length && !$('history-page').hidden) drawTerrainMap(historyRecords[Number($('history-slider').value)]);
  });
  $('play-timeline').addEventListener('click', () => {
    if (historyPlayTimer) { stopHistoryPlayback(); return; }
    if (Number($('history-slider').value) >= historyRecords.length - 1) $('history-slider').value = '0';
    $('play-timeline').textContent = 'Ⅱ Pause timeline';
    $('play-timeline').setAttribute('aria-pressed', 'true');
    historyPlayTimer = window.setInterval(() => {
      const slider = $('history-slider');
      if (Number(slider.value) >= Number(slider.max)) { stopHistoryPlayback(); return; }
      slider.value = String(Number(slider.value) + 1);
      showHistoryFrame();
    }, 1100);
  });
  $('saved-check-select').addEventListener('change', () => {
    $('load-saved-check').disabled = !$('saved-check-select').value;
  });
  $('load-saved-check').addEventListener('click', () => {
    const record = savedChecks.find(check => check.id === $('saved-check-select').value);
    if (!record) return;
    $('asset-select').value = record.location;
    updateRinks();
    $('pad-select').value = record.rink_name;
    $('depth-select').value = `${record.depth_count}-Point`;
    updateDepthLayout();
    updateRinkLabel();
    readings = record.readings || {};
    storeReadings();
    currentSavedCheckId = record.id;
    currentSavedCheckSubmittedAt = record.submitted_at;
    selectedPoint = null;
    editor.hidden = true;
    active = true;
    setSelectionLocked(true);
    $('rink-stage').classList.add('is-active');
    $('start-button').textContent = 'Complete';
    $('start-button').classList.add('complete-mode');
    renderMarkers();
    $('rink-stage').scrollIntoView({ behavior: 'smooth', block: 'start' });
    showToast('Saved check reopened. Submit it again to recreate the PDF.');
  });

  $('submit-check').addEventListener('click', async () => {
    if (!checkIsComplete()) return;
    let savedMessage = 'Not signed in; this PDF will be saved locally only.';
    if (cloudSession?.access_token) {
      try {
        await saveCheckToCloud();
        savedMessage = 'Saved to your Operations App account.';
        setCloudStatus('Submitted check saved to your account. You can reopen it below.', 'success');
      } catch (error) {
        savedMessage = `Cloud save failed: ${error.message}`;
        setCloudStatus(savedMessage, 'error');
      }
    } else {
      setCloudStatus('Sign in to save this check to your account. The PDF can still be created.');
    }
    const report = $('print-report');
    report.replaceChildren();
    const heading = document.createElement('h1');
    heading.textContent = `${selectedDepthCount()}-Point Ice Depth Check`;
    const details = document.createElement('p');
    details.className = 'report-details';
    const submittedAt = currentSavedCheckSubmittedAt ? new Date(currentSavedCheckSubmittedAt) : new Date();
    details.textContent = `${$('asset-select').value} · ${$('pad-select').value} · ${submittedAt.toLocaleString()} · ${selectedDepthCount()} points · Inches · ${savedMessage}`;
    const sourceSvg = document.querySelector('.rink-art');
    const reportSvg = sourceSvg.cloneNode(true);
    reportSvg.classList.add('report-rink-art');
    reportSvg.setAttribute('role', 'img');
    reportSvg.setAttribute('aria-label', `Rink map showing all ${selectedDepthCount()} ice depth readings`);
    const labels = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    labels.setAttribute('class', 'report-markers');
    pointPositions.forEach(([x, y], index) => {
      const point = index + 1;
      const cx = 1600 * x / 100;
      const cy = 690 * y / 100;
      const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      group.setAttribute('class', 'report-marker');
      const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      circle.setAttribute('cx', cx);
      circle.setAttribute('cy', cy);
      circle.setAttribute('r', '28');
      const pointLabel = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      pointLabel.setAttribute('x', cx);
      pointLabel.setAttribute('y', cy - 5);
      pointLabel.setAttribute('class', 'report-point-number');
      pointLabel.textContent = String(point);
      const valueLabel = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      valueLabel.setAttribute('x', cx);
      valueLabel.setAttribute('y', cy + 18);
      valueLabel.setAttribute('class', 'report-point-value');
      valueLabel.textContent = readings[point];
      group.append(circle, pointLabel, valueLabel);
      labels.append(group);
    });
    reportSvg.append(labels);
    const readingList = document.createElement('ol');
    readingList.className = 'report-reading-list';
    pointPositions.forEach((_, index) => {
      const point = index + 1;
      const item = document.createElement('li');
      item.textContent = `Point ${point}: ${readings[point]} in`;
      readingList.append(item);
    });
    report.append(heading, details, reportSvg, readingList);
    report.hidden = false;
    window.print();
    window.setTimeout(() => {
      report.hidden = true;
      showToast(savedMessage.startsWith('Saved') ? 'Check saved. The PDF is ready.' : 'PDF ready. Sign in to save this check to your account.');
    }, 1000);
  });
  $('reading-input').addEventListener('keydown', event => {
    if (event.key === 'Enter') saveReading();
    if (event.key === 'Escape') closeEditor();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !$('point-editor').hidden) closeEditor();
  });

  window.addEventListener('resize', () => {
    if (!editor.hidden && selectedPoint != null) positionEditor(selectedPoint);
  });

  if (cloudSession?.access_token) {
    loadSavedChecks()
      .then(() => setCloudStatus('Signed in. Submitted checks are saved to your account.', 'success'))
      .catch(error => setCloudStatus(`Cloud history unavailable: ${error.message}`, 'error'));
  }

  renderMarkers();
})();
