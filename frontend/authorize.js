'use strict';

(function () {
  const NFC = window.NFCAttendance;
  const button = document.getElementById('authBtn');
  if (!button || !NFC) return;

  button.addEventListener('click', async () => {
    // Pending action = API + result box. UID + rollNumber are read FRESH per tap.
    await NFC.triggerCardAction('/api/cards/authorize', 'authResult');
  });
})();