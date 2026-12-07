// NFC Attendance Frontend — plain JS, no build step
// API base URL — change for production / Render etc.
const API_BASE = 'http://10.0.2.2:15005';
// const API_BASE = 'https://your-deployed-url/api';

// Check Web NFC + HTTPS availability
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

// Helper POST
async function post(path, body) {
  const res = await fetch(API_BASE + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  return res.ok ? await res.json() : null;
}

// --- Authorize ---
document.getElementById('authBtn').addEventListener('click', async () => {
  const roll = document.getElementById('authRoll').value.trim();
  if (!roll) { alert('Enter a roll number'); return; }
  const data = await post('/api/cards/authorize', { uid: '', rollNumber: roll });
  if (!data) { document.getElementById('authResult').textContent = 'Server error'; return; }
  showResult('authResult', data.status || 'error', data.message || '');
});

// --- Mark Attendance ---
document.getElementById('markBtn').addEventListener('click', async () => {
  const uid = window.lastNFCUid;
  if (!uid) { alert('No card tapped yet'); return; }
  const data = await post('/api/attendance/mark', { uid });
  if (!data) { document.getElementById('markResult').textContent = 'Server error'; return; }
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

// --- Flaw Demo helpers ---
document.getElementById('markSecureFromDemo').addEventListener('click', async () => {
  if (!window.lastNFCUid) { alert('Tap a card first'); return; }
  const data = await post('/api/attendance/mark', { uid: window.lastNFCUid });
  if (!data) { document.getElementById('demoSecureResult').textContent = 'Server error'; return; }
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

document.getElementById('markInsecureFromDemo').addEventListener('click', async () => {
  if (!window.lastNFCUid) { alert('Tap a card first'); return; }
  const roll = document.getElementById('writeRoll').value.trim() || window.lastNFCUid;
  const data = await post('/api/demo/normal/mark', { rollNumber: roll });
  if (!data) { document.getElementById('demoInsecureResult').textContent = 'Server error'; return; }
  document.getElementById('demoInsecureResult').textContent = 'ACCEPTED — ' + (data.message || '');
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

document.getElementById('writeBtn').addEventListener('click', async () => {
  const roll = document.getElementById('writeRoll').value.trim();
  if (!roll || !window.lastNFCUid) return;
  if (!('NDEFWriter' in window)) {
    document.getElementById('demoInsecureResult').textContent = 'NDEF write not supported in this browser';
    return;
  }
  try {
    const writer = new NDEFWriter();
    await writer.write({ data: roll, mimeType: 'text/plain' });
    document.getElementById('demoInsecureResult').textContent = 'Wrote roll number to tag.';
  } catch (e) {
    document.getElementById('demoInsecureResult').textContent = 'Could not write to tag: ' + e.message;
  }
});

// Initialize
if (supportsNFC && isSecure) {
  // NFC init would be called from the HTML's script onload
}