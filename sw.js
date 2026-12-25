// https://t.me/abuse_xlx
var pendingNames = {};

chrome.downloads.onDeterminingFilename.addListener(function (item, suggest) {
  var want = pendingNames[item.url];
  if (want) {
    delete pendingNames[item.url];
    suggest({ filename: want, conflictAction: 'overwrite' });
  }
});

chrome.runtime.onMessage.addListener(function (msg, sender, cb) {
  if (!msg || !msg.__otterDl) return;
  try {
    if (msg.filename) pendingNames[msg.url] = msg.filename;
    chrome.downloads.download({
      url: msg.url,
      filename: msg.filename || undefined,
      saveAs: false,
      conflictAction: 'overwrite'
    }, function (id) {
      cb({ ok: typeof id === 'number' });
    });
  } catch (e) {
    cb({ ok: false });
  }
  return true;
});