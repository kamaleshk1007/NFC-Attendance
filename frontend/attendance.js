'use strict';

(function () {
  const NFC = window.NFCAttendance;
  const button = document.getElementById('markBtn');
  if (!button || !NFC) return;

  button.addEventListener('click', async () => {
    // Pending action = API + result box; body { uid } is built FRESH per tap.
    await NFC.triggerCardAction('/api/attendance/mark', 'markResult');
  });
})();