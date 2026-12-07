// NFC Attendance shared helpers — plain JS, no build step.
'use strict';

(function () {
  // --- API base ---
  let API_BASE = '';
  const urlParams = new URLSearchParams(location.search);
  if (urlParams.has('api')) API_BASE = urlParams.get('api');
  if (!API_BASE) API_BASE = window.location.origin;

  // Latest UID read from the card (latest tap)
  window.lastNFCUid = null;
  // Pending action: which API + which result box. Body is built FRESH per tap.
  window.pendingAction = null;

  // --- Web NFC state ---
  const supportsNFC = typeof NDEFReader !== 'undefined';
  const isSecureContext = Boolean(window.isSecureContext);
  const isSecure = location.protocol === 'https:' ||
    location.hostname === 'localhost' ||
    location.hostname === '127.0.0.1';

  let nfcReader = null;
  let isScanning = false;
  let lastFetchErrorMessage = '';

  function el(id) { return document.getElementById(id); }

  function checkAPIBase() {
    const apiNotice = el('apiNotice');
    if (apiNotice) {
      if (!API_BASE) {
        apiNotice.textContent = 'API URL not set. Add ?api=http://127.0.0.1:15004 to the URL or edit shared.js';
        apiNotice.style.display = 'block';
      } else {
        apiNotice.style.display = 'none';
      }
    }
  }

  // --- Result box helper ---
  function showResultOnScreen(elementId, status, message) {
    const target = el(elementId);
    if (!target) return;
    target.textContent = message;
    const statusClasses = ['accepted', 'duplicate', 'unknown', 'message', 'error'];
    target.classList.remove(...statusClasses);
    const baseClass = target.classList.contains('demo-result') ? 'demo-result' : 'result';
    target.classList.add(baseClass);
    if (status) target.classList.add(status.toLowerCase());
    target.style.display = 'block';
  }

  function clearResult(elementId) {
    const target = el(elementId);
    if (!target) return;
    target.textContent = '';
    target.style.display = 'none';
  }

  // --- Scanning hint ---
  function showScanningHint(show) {
    const hint = el('scanningHint');
    if (hint) {
      if (show) hint.textContent = 'Hold the card on the back of the phone...';
      hint.style.display = show ? 'block' : 'none';
    }
  }

  // --- NFC notice banner ---
  function showNFCNotice() {
    const notice = el('nfcNotice');
    if (!notice) return;
    if (!supportsNFC || !window.isSecureContext) {
      notice.style.display = 'block';
      if (!supportsNFC) notice.textContent = 'Web NFC not available. Needs Chrome on Android and a trusted/secure address.';
      else notice.textContent = 'This page needs Chrome on Android and HTTPS (or localhost) for NFC.';
    } else {
      notice.style.display = 'none';
    }
  }

  function showNFCError(msg, resultEl) {
    const notice = el('nfcNotice');
    if (notice) {
      notice.textContent = msg;
      notice.style.display = 'block';
    }
    const target = resultEl || (window.pendingAction && window.pendingAction.resultEl);
    if (target) showResultOnScreen(target, 'error', msg);
    showScanningHint(false);
  }

  function showAPIError(msg) {
    const apiNotice = el('apiNotice');
    if (apiNotice) {
      apiNotice.textContent = msg;
      apiNotice.style.display = 'block';
    }
  }

  // --- HTTP helper: returns { httpStatus, body } for any response; null only for real network error. ---
  async function post(path, body) {
    if (!API_BASE) {
      const msg = 'API URL not set. Add ?api=http://127.0.0.1:15004 to the URL or edit shared.js';
      showAPIError(msg);
      lastFetchErrorMessage = msg;
      return null;
    }
    lastFetchErrorMessage = '';
    try {
      const res = await fetch(API_BASE + path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      let respBody = null;
      try { respBody = await res.json(); } catch (e) { respBody = null; }
      return { httpStatus: res.status, body: respBody };
    } catch (e) {
      const msg = e && e.message ? e.message : String(e);
      showAPIError('Backend fetch error: ' + msg);
      lastFetchErrorMessage = msg;
      return null;
    }
  }

  async function getJSON(path) {
    if (!API_BASE) {
      const msg = 'API URL not set. Add ?api=http://127.0.0.1:15004 to the URL or edit shared.js';
      showAPIError(msg);
      lastFetchErrorMessage = msg;
      return null;
    }
    lastFetchErrorMessage = '';
    try {
      const res = await fetch(API_BASE + path, { method: 'GET' });
      let respBody = null;
      try { respBody = await res.json(); } catch (e) { respBody = null; }
      return { httpStatus: res.status, body: respBody };
    } catch (e) {
      const msg = e && e.message ? e.message : String(e);
      showAPIError('Backend fetch error: ' + msg);
      lastFetchErrorMessage = msg;
      return null;
    }
  }

  function serverMessage(body) {
    if (body == null) return '';
    if (typeof body === 'string') return body;
    return body.message || body.error || body.detail || body.msg || '';
  }

  function renderAPIResponse(resultElName, resp) {
    const resultEl = el(resultElName);
    if (!resultEl) return;

    if (!resp) {
      showResultOnScreen(resultElName, 'error', 'no response' + (lastFetchErrorMessage ? ' — ' + lastFetchErrorMessage : ''));
      return;
    }

    const httpStatus = resp.httpStatus;
    const respBody = resp.body;
    const msg = serverMessage(respBody);
    const bodyStatus = respBody && respBody.status ? respBody.status : '';
    const ok = httpStatus >= 200 && httpStatus < 300;

    const headParts = ['HTTP ' + httpStatus];
    if (bodyStatus) headParts.push(bodyStatus);
    const head = headParts.join(' ');
    const displayMsg = msg ? head + ' — ' + msg : head;

    let cls = 'message';
    if (!ok) cls = 'error';
    else if (bodyStatus === 'ACCEPTED') cls = 'accepted';
    else if (bodyStatus === 'DUPLICATE') cls = 'duplicate';
    else if (bodyStatus === 'UNKNOWN') cls = 'unknown';
    else if (ok) cls = 'accepted';

    showResultOnScreen(resultElName, cls, displayMsg);
  }

  // --- NDEF reading ---
  function readFirstNDEFText(records) {
    if (!records || records.length === 0) return '';
    for (const record of records) {
      if (record.recordType === 'text') {
        if (typeof record.data === 'string') return record.data;
        if (record.data) {
          const textDecoder = new TextDecoder(record.encoding || 'utf-8');
          return textDecoder.decode(record.data);
        }
        return '';
      }
    }
    return '';
  }

  // --- NFC scanning + pending action runner ---
  async function startScanning(apiPath, resultEl) {
    if (!('NDEFReader' in window)) {
      showNFCError('Web NFC not available. Needs Chrome on Android.', resultEl);
      return false;
    }
    if (!isSecure) {
      showNFCError('This page needs HTTPS or localhost for NFC.', resultEl);
      return false;
    }
    if (isScanning) {
      showScanningHint(true);
      return true;
    }

    try {
      isScanning = true;
      showScanningHint(true);

      if (nfcReader) {
        try { await nfcReader.cancelScan(); } catch (e) {}
      }
      nfcReader = new NDEFReader();
      await nfcReader.scan();

      nfcReader.onreading = async (event) => {
        // Fresh UID for THIS tap — never reuse an old UID.
        const tappedUid = event.serialNumber.replace(/[^0-9A-Fa-f]/g, '').toUpperCase();
        window.lastNFCUid = tappedUid;

        const rollFromCard = readFirstNDEFText(event.ndefMessage ? event.ndefMessage.records : []);

        const uidDisplay = el('lastNFCUid');
        if (uidDisplay) {
          uidDisplay.textContent = 'Last UID: ' + tappedUid + (rollFromCard ? ' | Card data: ' + rollFromCard : '');
        }

        const logEl = el('nfcLog');
        if (logEl) {
          logEl.textContent = 'tapped UID ' + tappedUid + ', waiting for pending action...';
          logEl.style.display = 'block';
        }

        showScanningHint(false);

        const action = window.pendingAction;
        window.pendingAction = null; // clear it

        if (!action) {
          if (logEl) {
            logEl.textContent = 'tapped UID ' + tappedUid + ', no action pending';
            logEl.style.display = 'block';
          }
          return;
        }

        const { api, resultEl: resultElName } = action;

        // Build request body FRESH from this tap.
        let postBody;
        if (api === '/api/cards/authorize') {
          const rollInput = el('authRoll');
          const roll = rollInput ? rollInput.value.trim() : '';
          postBody = { uid: tappedUid, rollNumber: roll };
        } else if (api === '/api/attendance/mark') {
          postBody = { uid: tappedUid };
        } else if (api === '/api/demo/normal/mark') {
          postBody = { rollNumber: rollFromCard || '' };
        } else {
          postBody = { uid: tappedUid };
        }

        if (logEl) {
          logEl.textContent = 'tapped UID ' + tappedUid + ', calling ' + api + ', waiting for response...';
          logEl.style.display = 'block';
        }

        const resp = await post(api, postBody);

        if (!resp) {
          if (logEl) {
            logEl.textContent = 'tapped UID ' + tappedUid + ', calling ' + api + ', no response';
            logEl.style.display = 'block';
          }
          showResultOnScreen(resultElName, 'error', 'no response' + (lastFetchErrorMessage ? ' — ' + lastFetchErrorMessage : ''));
          return;
        }

        if (logEl) {
          logEl.textContent = 'tapped UID ' + tappedUid + ', calling ' + api + ', got status ' + resp.httpStatus;
          logEl.style.display = 'block';
        }

        renderAPIResponse(resultElName, resp);
      };

      nfcReader.onreadingerror = (e) => {
        const action = window.pendingAction;
        window.pendingAction = null;
        showScanningHint(false);
        const msg = 'Could not read that tag. Try again: ' + e.message;
        // Keep scanning active; only clear this attempt's pending action.
        showResultOnScreen(action ? action.resultEl : resultEl, 'error', msg);
        const notice = el('nfcNotice');
        if (notice) { notice.textContent = msg; notice.style.display = 'block'; }
      };
      return true;
    } catch (e) {
      isScanning = false;
      showScanningHint(false);
      window.pendingAction = null;
      showNFCError('NFC error: ' + e.message, resultEl);
      return false;
    }
  }

  // Button helper: set pending action + show prompt + start scanning.
  async function triggerCardAction(api, resultEl) {
    window.pendingAction = { api, resultEl };
    showResultOnScreen(resultEl, 'message', 'Hold the card on the back of the phone...');
    showScanningHint(true);
    return startScanning(api, resultEl);
  }

  async function writeTextToTag(roll, resultElName) {
    const resultEl = resultElName || 'demoInsecureResult';
    try {
      if (!nfcReader) {
        showResultOnScreen(resultEl, 'error', 'NFC reader not active. Tap a button first.');
        return;
      }
      await nfcReader.write({ records: [{ recordType: 'text', data: roll }] });
      showResultOnScreen(resultEl, 'accepted', 'Wrote roll number to tag.');
    } catch (e) {
      const errMsg = 'Could not write to tag: ' + (e.message || e.name);
      showResultOnScreen(resultEl, 'error', errMsg + '. ' +
        'Writing NDEF data requires an NDEF-writable tag (e.g. NTAG213, NTAG215, NTAG216). ' +
        'MIFARE Classic 1K/4K cards do not support NDEF writing via the Web NFC API.');
    }
  }

  // Init
  checkAPIBase();
  showNFCNotice();

  window.NFCAttendance = {
    API_BASE,
    supportsNFC,
    isSecureContext,
    isSecure,
    post,
    getJSON,
    showResultOnScreen,
    clearResult,
    showScanningHint,
    showNFCError,
    showAPIError,
    showNFCNotice,
    serverMessage,
    renderAPIResponse,
    readFirstNDEFText,
    startScanning,
    triggerCardAction,
    writeTextToTag,
    checkAPIBase,
    getNFCReader: () => nfcReader,
    isScanning: () => isScanning
  };
})();