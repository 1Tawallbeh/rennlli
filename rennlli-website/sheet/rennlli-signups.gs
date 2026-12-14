/**
 * Rennlli: register-interest signups -> Google Sheet.
 *
 * Setup (once, about 3 minutes):
 *  1. Create a new Google Sheet (e.g. "Rennlli signups").
 *  2. Extensions -> Apps Script. Delete what is there, paste this whole file, Save.
 *  3. Deploy -> New deployment -> type "Web app".
 *       Execute as: Me      Who has access: Anyone
 *     Deploy, approve the permissions, and copy the Web app URL (ends in /exec).
 *  4. Give that URL to whoever manages the site; it goes into Vercel as SHEET_WEBHOOK_URL.
 *
 * The site sends one JSON object per signup. The same email signing up again updates its row,
 * and an unsubscribe updates the Status column of that row. Deleting a subscriber from the private admin page
 * sends { action: 'delete', email } and removes their row (older copies of this script mark it unsubscribed instead).
 *
 * Updating this script later: Deploy -> Manage deployments -> edit (pencil) -> Version: New version -> Deploy.
 * That keeps the same Web app URL.
 */
var SHEET_NAME = 'Signups';
var HEADERS = ['التاريخ · Date', 'الاسم · Name', 'الإيميل · Email', 'البطاقة · Card', 'جرّب · Tried', 'اللغة · Language', 'المصدر · Source', 'الحالة · Status'];
var STATUS = { subscribed: 'مشترك · Subscribed', unsubscribed: 'ألغى الاشتراك · Unsubscribed' };
var CARD = { digital: 'الرقمية · Digital', classic: 'الكلاسيكية · Classic', both: 'الاثنتين · Both' };

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var d = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var email = String(d.email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json_({ ok: false, error: 'email' });

    var sh = sheet_();
    if (d.action === 'delete') {
      var n = sh.getLastRow();
      if (n > 1) {
        var all = sh.getRange(2, 3, n - 1, 1).getValues();
        for (var j = all.length - 1; j >= 0; j--) if (String(all[j][0]).toLowerCase() === email) sh.deleteRow(j + 2);
      }
      return json_({ ok: true, deleted: true });
    }
    if (sh.getRange(1, 8).getValue() === '') sh.getRange(1, 8).setValue(HEADERS[7]).setFontWeight('bold'); // sheets made before the Status column
    var row = [
      d.createdAt ? new Date(d.createdAt) : new Date(),
      safe_(d.name),
      safe_(email),
      CARD[d.card] || CARD.both,
      (d.tried || []).map(function (t) { return t === 'digital' ? 'الرقمية' : t === 'classic' ? 'الكلاسيكية' : ''; }).filter(String).join('، '),
      d.lang === 'en' ? 'English' : 'العربية',
      safe_(d.source),
      STATUS[d.status] || STATUS.subscribed
    ];

    var last = sh.getLastRow();
    if (last > 1) {
      var emails = sh.getRange(2, 3, last - 1, 1).getValues();
      for (var i = 0; i < emails.length; i++) {
        if (String(emails[i][0]).toLowerCase() === email) {
          sh.getRange(i + 2, 1, 1, row.length).setValues([row]);
          return json_({ ok: true, updated: true });
        }
      }
    }
    sh.appendRow(row);
    return json_({ ok: true });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function doGet() {
  return json_({ ok: true, service: 'rennlli-signups' });
}

function sheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAME, 0);
    sh.appendRow(HEADERS);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
    sh.setRightToLeft(true);
    sh.getRange('A:A').setNumberFormat('yyyy-mm-dd hh:mm');
  }
  return sh;
}

// stop "=", "+", "-", "@" at the start of a value from being read as a formula
function safe_(v) {
  v = String(v == null ? '' : v).slice(0, 254);
  return /^[=+\-@]/.test(v) ? "'" + v : v;
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
