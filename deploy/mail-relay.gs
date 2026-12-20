// KANUNG email relay: a Google Apps Script that runs inside the shop's Gmail account (kanung0@gmail.com).
// The shop sends each email here over HTTPS, and this script sends it from that Gmail. Used on free hosting that blocks
// Gmail's normal sending ports (see DEPLOY-FREE.md, step 4).
//
// The secret is NOT written here. Set it in Apps Script: Project Settings > Script Properties > add
// RELAY_SECRET with a long random value, and put the same value in Render as MAIL_RELAY_SECRET.

function doPost(e) {
  var secret = PropertiesService.getScriptProperties().getProperty("RELAY_SECRET");
  var data;
  try {
    data = JSON.parse(e.postData.contents);
  } catch (err) {
    return reply({ ok: false, error: "bad request" });
  }
  if (!secret || data.secret !== secret) return reply({ ok: false, error: "wrong secret" });
  if (!data.to || !data.to.length || !data.subject) return reply({ ok: false, error: "missing to or subject" });

  var options = { name: "KANUNG" };
  if (data.html) options.htmlBody = data.html;
  GmailApp.sendEmail(data.to.join(","), data.subject, data.text || "", options);
  return reply({ ok: true });
}

function reply(body) {
  return ContentService.createTextOutput(JSON.stringify(body)).setMimeType(ContentService.MimeType.JSON);
}
