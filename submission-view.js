/* Replace the existing admin detail panel renderer with a transient, standalone
   document. The document exists only in the administrator's browser tab; nothing
   is written to storage or sent to a PDF service. */
(() => {
  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);

  const hasValue = value => value !== '' && value !== false && value != null &&
    (!Array.isArray(value) || value.length > 0);

  function formatValue(value) {
    if (Array.isArray(value)) return value.join(', ');
    if (value === true) return 'Agreed';
    return String(value);
  }

  function renderSubmission(record, receiptUrl) {
    const formData = record.form_data || {};
    const knownFields = new Set();
    const sections = FORM_SECTIONS.map(section => {
      const rows = section.fields.flatMap(([key, label]) => {
        if (key === 'receipt') return [];
        knownFields.add(key);
        const value = formData[key];
        if (!hasValue(value)) return [];
        return [`<div class="field"><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(formatValue(value))}</dd></div>`];
      });
      return rows.length ? `<section class="group"><h2>${escapeHtml(section.title)}</h2><dl>${rows.join('')}</dl></section>` : '';
    }).join('');

    const otherRows = Object.entries(formData).flatMap(([key, value]) => {
      if (knownFields.has(key) || !hasValue(value)) return [];
      const label = key.replace(/([A-Z])/g, ' $1').replace(/^./, char => char.toUpperCase());
      return [`<div class="field"><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(formatValue(value))}</dd></div>`];
    });
    const otherSection = otherRows.length
      ? `<section class="group"><h2>Additional information</h2><dl>${otherRows.join('')}</dl></section>` : '';
    const receiptSection = record.receipt_path
      ? `<section class="group receipt"><h2>School fee receipt</h2><p><a href="${escapeHtml(receiptUrl || '#')}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">${receiptUrl ? 'Open uploaded receipt (temporary secure link)' : 'Receipt link unavailable'}</a></p><p class="note">This private link expires after five minutes. The receipt is not embedded in this page.</p></section>`
      : `<section class="group receipt"><h2>School fee receipt</h2><p>Not uploaded</p></section>`;
    const name = record.student_name || [formData.givenName, formData.surname].filter(Boolean).join(' ') || record.student_id || 'Student submission';
    const updated = record.updated_at ? new Date(record.updated_at).toLocaleString() : '';
    const signatureSection = `<section class="group signatures"><h2>Signatures</h2><p class="signature-note">To be completed in person. By signing, the parties confirm the information provided in this registration.</p><div class="signature-grid">
      <div class="signature"><span class="signature-line"></span><strong>Parent / guardian</strong><small>Name: ______________________________</small><small>Date: __________________</small></div>
      <div class="signature"><span class="signature-line"></span><strong>School signatory</strong><small>Name / title: ________________________</small><small>Date: __________________</small></div>
    </div></section>`;

    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(name)} — Student submission</title><style>
      :root{color-scheme:light;--maroon:#681d35;--gold:#d5a33e;--ink:#25232a;--muted:#625e63;--rule:#e5e0dc;--soft:#f7f5f2}
      *{box-sizing:border-box}
      body{margin:0;background:#eeeae6;color:var(--ink);font:15px/1.45 Arial,Helvetica,sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}
      .toolbar{width:min(100% - 32px,1080px);margin:22px auto 14px;display:flex;justify-content:space-between;align-items:center;gap:12px}
      .toolbar a{color:var(--maroon);font-weight:600;text-decoration:none}.toolbar a:hover{text-decoration:underline}
      .toolbar button{border:0;border-radius:6px;padding:11px 17px;background:var(--maroon);color:#fff;font:600 14px Arial,sans-serif;cursor:pointer}
      .sheet{width:min(100% - 32px,1080px);min-height:calc(100vh - 90px);margin:0 auto 30px;padding:42px 48px;background:#fff;box-shadow:0 3px 20px #211a1a14}
      .heading{position:relative;padding:0 0 20px 18px;margin:0 0 22px;border-bottom:2px solid var(--gold)}
      .heading:before{content:"";position:absolute;left:0;top:2px;bottom:20px;width:5px;border-radius:3px;background:var(--maroon)}
      .school{color:var(--maroon);font-size:11px;font-weight:700;letter-spacing:.11em;text-transform:uppercase}
      .heading h1{margin:6px 0 7px;font:700 29px/1.18 Georgia,"Times New Roman",serif;color:#29232a}
      .record-meta{display:flex;flex-wrap:wrap;gap:5px 24px;color:var(--muted);font-size:12px}.record-meta strong{color:var(--ink)}
      .group{margin:0 0 20px;break-inside:avoid;page-break-inside:avoid}
      .group h2{margin:0 0 10px;padding:0 0 6px;border-bottom:1px solid var(--rule);color:var(--maroon);font:700 15px/1.25 Georgia,"Times New Roman",serif;letter-spacing:.01em}
      .group dl{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:28px;row-gap:0;margin:0}
      .field{min-width:0;padding:7px 0 8px;border-bottom:1px solid #efedeb;break-inside:avoid;page-break-inside:avoid}
      .field dt{margin:0 0 2px;color:var(--muted);font-size:10px;font-weight:700;letter-spacing:.035em;text-transform:uppercase}
      .field dd{margin:0;color:var(--ink);font-size:13px;overflow-wrap:anywhere;white-space:pre-wrap}
      .receipt p{margin:7px 0}.receipt a{color:var(--maroon);overflow-wrap:anywhere}.note,.signature-note{color:var(--muted);font-size:11px}
      .signature-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:44px;margin:24px 4px 4px}
      .signature{display:flex;flex-direction:column;gap:5px;font-size:12px}.signature-line{height:27px;border-bottom:1px solid #38343a;margin-bottom:3px}.signature small{font-size:11px;color:var(--muted)}
      .footer{margin-top:24px;padding-top:10px;border-top:1px solid var(--rule);color:var(--muted);font-size:10px}
      .empty{color:var(--muted)}
      @media(max-width:680px){.sheet{padding:28px 22px}.heading h1{font-size:25px}.group dl{grid-template-columns:1fr}.signature-grid{gap:26px}}
      @page{size:A4 portrait;margin:13mm}
      @media print{
        body{background:#fff;font-size:10pt}
        .toolbar{display:none!important}
        .sheet{width:auto;min-height:0;margin:0;padding:0;box-shadow:none}
        .heading{margin-bottom:16px;padding-bottom:14px}.heading:before{bottom:14px}.heading h1{font-size:23pt}
        .record-meta{font-size:9pt}.group{margin-bottom:14px}.group h2{font-size:12pt;margin-bottom:7px}
        .group dl{grid-template-columns:repeat(2,minmax(0,1fr));column-gap:22px}
        .field{padding:5px 0 6px}.field dt{font-size:8pt}.field dd{font-size:10pt}
        .signature-grid{gap:36px;margin-top:18px}.signature{font-size:10pt}.signature small{font-size:9pt}
        .footer{margin-top:16px}
        a{color:inherit;text-decoration:none}
      }
    </style></head><body><div class="toolbar"><a href="javascript:window.close()">← Close submission</a><button type="button" onclick="window.print()">Print / Save as PDF</button></div><main class="sheet"><header class="heading"><div class="school">Marianville Secondary School · Confidential student record</div><h1>${escapeHtml(name)}</h1><div class="record-meta"><span><strong>Student ID:</strong> ${escapeHtml(record.student_id || '—')}</span>${updated ? `<span><strong>Last updated:</strong> ${escapeHtml(updated)}</span>` : ''}</div></header>${sections || '<p class="empty">No submission details have been entered.</p>'}${otherSection}${receiptSection}${signatureSection}<footer class="footer">Confidential — for authorized school staff only.</footer></main></body></html>`;
  }

  window.viewRecord = async record => {
    // Open synchronously from the administrator's click so popup blockers allow it.
    const page = window.open('', '_blank');
    if (!page) {
      alert('Allow pop-ups for this site to open the submission in a new tab.');
      return;
    }
    page.document.open();
    page.document.write('<!doctype html><title>Loading submission…</title><p style="font:16px Arial,sans-serif;padding:24px">Loading secure student submission…</p>');
    page.document.close();
    page.opener = null;

    let receiptUrl = '';
    try {
      if (record.receipt_path) {
        const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(record.receipt_path, 300);
        if (!error) receiptUrl = data?.signedUrl || '';
      }
      if (page.closed) return;
      page.document.open();
      page.document.write(renderSubmission(record, receiptUrl));
      page.document.close();
      page.focus();
    } catch (error) {
      console.error('Could not open student submission', error);
      if (!page.closed) {
        page.document.open();
        page.document.write('<!doctype html><title>Submission unavailable</title><p style="font:16px Arial,sans-serif;padding:24px">Could not open this submission. Close this tab and try again.</p>');
        page.document.close();
      }
    }
  };
})();
