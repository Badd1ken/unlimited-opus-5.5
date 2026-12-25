// https://t.me/abuse_xlx
(function () {
  if (window.__otterBridgeInstalled) return;
  window.__otterBridgeInstalled = true;

  window.addEventListener('message', function (e) {
    var d = e.data;
    if (!d) return;
    if (d.__otterDl !== true) return;
    var ack = function (ok) {
      try { window.postMessage({ __otterDlAck: true, id: d.id, ok: !!ok }, '*'); } catch (err) {}
    };
    var direct = function () {
      if (typeof chrome !== 'undefined' && chrome.downloads && chrome.downloads.download) {
        try {
          chrome.downloads.download({
            url: d.url,
            filename: d.filename || undefined,
            saveAs: false,
            conflictAction: 'overwrite'
          }, function (id) { ack(typeof id === 'number'); });
          return true;
        } catch (err) {}
      }
      return false;
    };
    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
      try {
        chrome.runtime.sendMessage({ __otterDl: true, url: d.url, filename: d.filename }, function (r) {
          if (r && r.ok) ack(true);
          else if (!direct()) ack(false);
        });
        return;
      } catch (err) {}
    }
    if (!direct()) ack(false);
  });
})();