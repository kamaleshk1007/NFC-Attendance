'use strict';

(function () {
  const NFC = window.NFCAttendance;
  if (!NFC) return;

  const insecureButton = document.getElementById('markInsecureFromDemo');
  const secureButton = document.getElementById('markSecureFromDemo');
  const writeButton = document.getElementById('writeBtn');
  const writeRoll = document.getElementById('writeRoll');

  if (insecureButton) {
    insecureButton.addEventListener('click', async () => {
      // Body { rollNumber } is built FRESH per tap from writable card data.
      await NFC.triggerCardAction('/api/demo/normal/mark', 'demoInsecureResult');
    });
  }

  if (secureButton) {
    secureButton.addEventListener('click', async () => {
      // Body { uid } is built FRESH per tap from hardware UID.
      await NFC.triggerCardAction('/api/attendance/mark', 'demoSecureResult');
    });
  }

  if (writeButton) {
    writeButton.addEventListener('click', async () => {
      const roll = writeRoll ? writeRoll.value.trim() : '';
      if (!roll || !window.lastNFCUid) return;
      await NFC.writeTextToTag(roll, 'demoInsecureResult');
    });
  }
})();