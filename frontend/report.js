'use strict';

(function () {
  const NFC = window.NFCAttendance;
  const dateInput = document.getElementById('reportDate');
  const refreshButton = document.getElementById('refreshReport');
  const tableWrap = document.getElementById('reportTableWrap');
  const statusEl = document.getElementById('reportStatus');
  if (!NFC || !dateInput || !refreshButton || !tableWrap || !statusEl) return;

  function localDateString(d) {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return year + '-' + month + '-' + day;
  }

  function setStatus(status, message) { NFC.showResultOnScreen('reportStatus', status, message); }

  function cell(text, tagName) {
    const c = document.createElement(tagName || 'td');
    c.textContent = text == null ? '' : String(text);
    return c;
  }

  function renderTable(rows) {
    tableWrap.textContent = '';
    if (!Array.isArray(rows) || rows.length === 0) {
      const p = document.createElement('p');
      p.className = 'muted';
      p.textContent = 'No rows returned.';
      tableWrap.appendChild(p);
      return;
    }

    const table = document.createElement('table');
    table.className = 'report-table';

    const thead = document.createElement('thead');
    const headRow = document.createElement('tr');
    ['Roll', 'UID', 'Present', 'Taps', 'First tap'].forEach((h) => headRow.appendChild(cell(h, 'th')));
    thead.appendChild(headRow);

    const tbody = document.createElement('tbody');
    for (const row of rows) {
      const tr = document.createElement('tr');
      tr.appendChild(cell(row.studentId));
      tr.appendChild(cell(row.uid));
      tr.appendChild(cell(row.present ? 'Yes' : 'No'));
      tr.appendChild(cell(row.taps || 0));
      tr.appendChild(cell(row.firstTapLocal || '—'));
      tbody.appendChild(tr);
    }

    table.appendChild(thead);
    table.appendChild(tbody);
    tableWrap.appendChild(table);
  }

  async function fetchReport() {
    const date = dateInput.value || localDateString(new Date());
    const query = '?date=' + encodeURIComponent(date);
    setStatus('message', 'Loading...');

    const resp = await NFC.getJSON('/api/report' + query);
    if (!resp) {
      setStatus('error', 'no response');
      tableWrap.textContent = '';
      return;
    }

    const httpStatus = resp.httpStatus;
    const ok = httpStatus >= 200 && httpStatus < 300;
    const body = resp.body;
    const serverMsg = NFC.serverMessage(body);
    const head = 'HTTP ' + httpStatus;
    const displayMsg = serverMsg ? head + ' — ' + serverMsg : head;

    if (!ok) {
      setStatus('error', displayMsg);
      tableWrap.textContent = '';
      return;
    }

    const rows = Array.isArray(body) ? body : [];
    const presentCount = rows.filter((r) => r.present).length;
    setStatus('accepted', head + ' — ' + presentCount + ' present / ' + rows.length + ' total');
    renderTable(rows);
  }

  refreshButton.addEventListener('click', fetchReport);
  dateInput.addEventListener('change', fetchReport);

  dateInput.value = localDateString(new Date());
  fetchReport();
})();