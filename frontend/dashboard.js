'use strict';

(function () {
  const NFC = window.NFCAttendance;
  const status = document.getElementById('status');
  if (!status || !NFC) return;

  if (NFC.supportsNFC && NFC.isSecureContext) {
    status.textContent = 'Ready. Choose an action, then hold a card on the back of the phone.';
  } else if (!NFC.supportsNFC) {
    status.textContent = 'Web NFC is not available. Use Chrome on Android on a secure HTTPS page.';
  } else {
    status.textContent = 'This page is not a secure context. Use HTTPS or localhost.';
  }
})();