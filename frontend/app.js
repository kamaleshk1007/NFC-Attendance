// NFC Attendance Frontend — plain JS, no build step

// --- API BASE CONFIG ---
// Default placeholder — show "Set API URL" until ?api= is given or the constant is edited.
// Local backend port is 15004. For Render/cloud deployment, edit this constant to your HTTPS URL.
let API_BASE = '';
const urlParams = new URLSearchParams(location.search);
if (urlParams.has('api')) {
  API_BASE = urlParams.get('api');
}

// Display "Set API URL" message if API_BASE is still empty
function checkAPIBase() {
  const apiNotice = document.getElementById('apiNotice');
  if (apiNotice) {
    if (!API_BASE) {
      apiNotice.textContent = 'API URL not set. Add ?api=http://127.0.0.1:15004 to the URL or edit the constant in app.js';
      apiNotice.style.display = 'block';
    } else {
      apiNotice.style.display = 'none';
    }
  }
}
checkAPIBase();

// --- Web NFC ---
const supportsNFC = typeof NDEFReader !== 'undefined';
const isSecure = location.protocol === 'https:' ||
  location.hostname === 'localhost' ||
  location.hostname === '127.0.0.1';

const notice = document.getElementById('nfcNotice');
if (!supportsNFC || !isSecure) {
  notice.style.display = 'block';
  if (!supportsNFC) notice.textContent = 'Web NFC not available. Needs Chrome on Android and a trusted/secure address.';
  else notice.textContent = 'This page needs Chrome on Android and HTTPS (or localhost) for NFC.';
}

// Latest UID read from the card (latest tap)
window.lastNFCUid = null;

// --- NFC Scanning ---
// Scanning starts only from a user gesture (button click), not on page load.
// The NDEFReader scans when the user taps a card against the back of the phone.

let nfcReader = null;

async function startScanning() {
  if (!('NDEFReader' in window)) {
    showNFCError('Web NFC not available. Needs Chrome on Android.');
    return;
  }
  if (!isSecure) {
    showNFCError('This page needs HTTPS or localhost for NFC.');
    return;
  }
  try {
    // Destroy any existing reader
    if (nfcReader) {
      try { await nfcReader.cancelScan(); } catch(e) {}
    }
    nfcReader = new NDEFReader();
    await nfcReader.scan();

    nfcReader.onreading = async (event) => {
      // serialNumber is available even if the tag has no NDEF data
      window.lastNFCUid = event.serialNumber.replace(/[^0-9A-Fa-f]/g, '').toUpperCase();

      // Try to read the roll number from the first NDEF record (text or mime type)
      let rollFromCard = '';
      if (event.ndefMessage && event.ndefMessage.records && event.ndefMessage.records.length > 0) {
        for (const record of event.ndefMessage.records) {
          if (record.dataType === 'text' || record.dataType === 'undefined') {
            rollFromCard = record.data;
            break;
          }
          if (record.dataType === 'unknown' && record.mimeType) {
            const textDecoder = new TextDecoder();
            rollFromCard = textDecoder.decode(record.data);
            break;
          }
        }
      }

      // Display read UID and optional roll number
      const demoInsecureResult = document.getElementById('demoInsecureResult');
      if (demoInsecureResult) {
        demoInsecureResult.textContent = 'UID: ' + window.lastNFCUid + (rollFromCard ? ' | Roll: ' + rollFromCard : '');
        demoInsecureResult.style.display = 'block';
      }
      const demoSecureResult = document.getElementById('demoSecureResult');
      if (demoSecureResult) {
        demoSecureResult.textContent = 'Secure UID: ' + window.lastNFCUid;
        demoSecureResult.style.display = 'block';
      }
    };

    nfcReader.onreadingerror = (e) => {
      showNFCError('Could not read that tag. Try again: ' + e.message);
    };

    // Hide any previous "set API URL" notice when NFC is ready
    checkAPIBase();
  } catch (e) {
    showNFCError('NFC error: ' + e.message);
  }
}

function showNFCError(msg) {
  const notice = document.getElementById('nfcNotice');
  if (notice) {
    notice.textContent = msg;
    notice.style.display = 'block';
  }
  const demoInsecureResult = document.getElementById('demoInsecureResult');
  if (demoInsecureResult) {
    demoInsecureResult.textContent = '';
    demoInsecureResult.style.display = 'none';
  }
  const demoSecureResult = document.getElementById('demoSecureResult');
  if (demoSecureResult) {
    demoSecureResult.textContent = '';
    demoSecureResult.style.display = 'none';
  }
  window.lastNFCUid = null;
}

// Initialize: do NOT auto-start scanning on page load.
// Scanning starts only when the user clicks "Tap to scan".

// --- Helper POST to backend ---
async function post(path, body) {
  if (!API_BASE) {
    showAPIError('API URL not set. Add ?api=http://127.0.0.1:15004 to the URL or edit app.js');
    return null;
  }
  try {
    const res = await fetch(API_BASE + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    return res.ok ? await res.json() : null;
  } catch (e) {
    showAPIError('Backend fetch error: ' + e.message);
    return null;
  }
}

function showAPIError(msg) {
  const apiNotice = document.getElementById('apiNotice');
  if (apiNotice) {
    apiNotice.textContent = msg;
    apiNotice.style.display = 'block';
  }
}

// --- Authorize Section ---
document.getElementById('authBtn').addEventListener('click', async () => {
  const uid = window.lastNFCUid;
  let roll = document.getElementById('authRoll').value.trim();

  if (!roll && uid) {
    roll = '';
  }
  if (!roll && !uid) {
    alert('Enter a roll number or tap a card first');
    return;
  }
  const data = await post('/api/cards/authorize', { uid: uid || '', rollNumber: roll });
  if (!data) return;
  showResult('authResult', data.status || 'error', data.message || '');
});

// --- Mark Attendance Section ---
document.getElementById('markBtn').addEventListener('click', async () => {
  const uid = window.lastNFCUid;
  if (!uid) { alert('No card tapped yet'); return; }
  const data = await post('/api/attendance/mark', { uid });
  if (!data) return;
  const status = data.status;
  if (status === 'ACCEPTED') {
    document.getElementById('markResult').textContent = `Attendance marked for ${data.rollNumber || 'student'}.`;
    document.getElementById('markResult').className = 'result accepted';
  } else if (status === 'DUPLICATE') {
    document.getElementById('markResult').textContent = 'Duplicate tap ignored (within 60s).';
    document.getElementById('markResult').className = 'result duplicate';
  } else if (status === 'UNKNOWN') {
    document.getElementById('markResult').textContent = 'Unknown card. Authorize it first.';
    document.getElementById('markResult').className = 'result unknown';
  } else {
    document.getElementById('markResult').textContent = 'Unexpected response.';
    document.getElementById('markResult').className = 'result message';
  }
  document.getElementById('markResult').style.display = 'block';
});

// --- Flaw Demo Section ---

// Secure: hardware UID only
document.getElementById('markSecureFromDemo').addEventListener('click', async () => {
  if (!window.lastNFCUid) { alert('Tap a card first'); return; }
  const data = await post('/api/attendance/mark', { uid: window.lastNFCUid });
  if (!data) return;
  const status = data.status;
  if (status === 'ACCEPTED') {
    document.getElementById('demoSecureResult').textContent = `Secure: attendance marked for ${data.rollNumber || 'student'}.`;
    document.getElementById('demoSecureResult').className = 'result accepted';
  } else if (status === 'DUPLICATE') {
    document.getElementById('demoSecureResult').textContent = 'Secure: Duplicate tap ignored (within 60s).';
    document.getElementById('demoSecureResult').className = 'result duplicate';
  } else if (status === 'UNKNOWN') {
    document.getElementById('demoSecureResult').textContent = 'Secure: Unknown card UID.';
    document.getElementById('demoSecureResult').className = 'result unknown';
  }
  document.getElementById('demoSecureResult').style.display = 'block';
});

// Insecure: trusts the roll number from the card's writable data
document.getElementById('markInsecureFromDemo').addEventListener('click', async () => {
  if (!window.lastNFCUid) { alert('Tap a card first'); return; }
  const rollFromCard = document.getElementById('demoInsecureResult') ?
    document.getElementById('demoInsecureResult').textContent.match(/Roll:\s*(.+)/)?.[1] || '' : '';
  const roll = rollFromCard || window.lastNFCUid;
  const data = await post('/api/demo/normal/mark', { rollNumber: roll });
  if (!data) return;
  const insecureMsg = 'ACCEPTED — ' + (data.message || '') + ' **Insecure: roll number from card data, not verified against hardware UID**';
  document.getElementById('demoInsecureResult').textContent = insecureMsg;
  document.getElementById('demoInsecureResult').className = 'result accepted';

  // Show secure side-by-side
  const udata = await post('/api/attendance/mark', { uid: window.lastNFCUid });
  if (udata) {
    const sstatus = udata.status;
    if (sstatus === 'ACCEPTED') {
      document.getElementById('demoSecureResult').textContent = `Secure: attendance marked for ${udata.rollNumber || 'student'}.`;
    } else if (sstatus === 'DUPLICATE') {
      document.getElementById('demoSecureResult').textContent = 'Secure: Duplicate tap ignored (within 60s).';
    } else if (sstatus === 'UNKNOWN') {
      document.getElementById('demoSecureResult').textContent = 'Secure: Unknown card UID.';
    }
    document.getElementById('demoSecureResult').className = 'result ' + sstatus.toLowerCase();
  }
  document.getElementById('demoSecureResult').style.display = 'block';
});

// --- Write to Tag Button ---
document.getElementById('writeBtn').addEventListener('click', async () => {
  const roll = document.getElementById('writeRoll').value.trim();
  if (!roll || !window.lastNFCUid) return;

  // Use NDEFReader.write() to attempt writing text to the tag.
  // This will fail on MIFARE Classic cards (which don't support NDEF writing)
  // and on tags that are not NDEF-writable (e.g. NTAG213 without formatting).
  // Catch the error and show a clear on-screen message.
  try {
    if (!nfcReader) {
      showNFCError('NFC reader not active. Tap "Tap to scan" first.');
      return;
    }
    await nfcReader.write({ records: [{ recordType: 'text', data: roll }] });
    document.getElementById('demoInsecureResult').textContent = 'Wrote roll number to tag.';
  } catch (e) {
    // Comprehensive error message for the common cases:
    // - MIFARE Classic: not NDEF-writable
    // - Tag too small / not formatted: generic error
    // - Permission denied / not secure: context error
    const errMsg = 'Could not write to tag: ' + (e.message || e.name);
    document.getElementById('demoInsecureResult').textContent = errMsg + '. ' +
      'Writing NDEF data requires an NDEF-writable tag (e.g. NTAG213, NTAG215, NTAG216). ' +
      'MIFARE Classic 1K/4K cards do not support NDEF writing via the Web NFC API.';
  }
});

// --- Helper: show result in a given element ---
function showResult(elementId, status, message) {
  const el = document.getElementById(elementId);
  if (!el) return;
  el.textContent = message || '';
  el.className = 'result ' + (status ? status.toLowerCase() : '');
  el.style.display = 'block';
}