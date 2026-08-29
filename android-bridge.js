/*
 * android-bridge.js
 * ------------------
 * Sketch3D triggers every export/save (PNG, SVG, JSON, GLB, OBJ, USDA, USDZ) by creating
 * an <a download> element pointing at a blob: or data: URL and calling .click() on it.
 * That "fake link click" trick is how browsers save files, but a plain Android WebView
 * has no download UI behind blob:/data: URLs, so those clicks would silently do nothing.
 *
 * This file patches HTMLAnchorElement.click() so that, when it sees a download with a
 * blob: or data: href, it reads the bytes itself and hands them to the native
 * `AndroidSaver` JavaScript interface (registered by MainActivity) to be written to the
 * device's Downloads folder. Everything else (regular links, if any) behaves exactly as
 * before.
 *
 * If the page is ever opened outside the wrapper app (e.g. a normal desktop browser),
 * `window.AndroidSaver` won't exist and this file quietly does nothing, so behaviour
 * there is unchanged.
 */
(function () {
  'use strict';

  if (typeof window.AndroidSaver === 'undefined') return; // not running inside the app

  function base64FromDataUrl(href) {
    var comma = href.indexOf(',');
    if (comma === -1) return null;
    var meta = href.substring(5, comma); // e.g. "image/png;base64"
    var body = href.substring(comma + 1);
    var mime = (meta.split(';')[0] || 'application/octet-stream');
    if (meta.indexOf('base64') !== -1) {
      return { base64: body, mime: mime };
    }
    // Rare case: a non-base64 data: URL. Re-encode it so the native side always
    // receives base64.
    try {
      var decoded = decodeURIComponent(body);
      var b64 = btoa(unescape(encodeURIComponent(decoded)));
      return { base64: b64, mime: mime };
    } catch (e) {
      return null;
    }
  }

  function blobUrlToBase64(href) {
    return fetch(href)
      .then(function (r) { return r.blob(); })
      .then(function (blob) {
        return new Promise(function (resolve, reject) {
          var reader = new FileReader();
          reader.onloadend = function () {
            var result = reader.result || '';
            var comma = result.indexOf(',');
            resolve({
              base64: comma !== -1 ? result.substring(comma + 1) : '',
              mime: blob.type || 'application/octet-stream'
            });
          };
          reader.onerror = reject;
          reader.readAsDataURL(blob);
        });
      });
  }

  function handleDownload(href, filename) {
    var isData = href.indexOf('data:') === 0;
    var isBlob = href.indexOf('blob:') === 0;
    if (isData) {
      var parsed = base64FromDataUrl(href);
      if (parsed) {
        window.AndroidSaver.saveFile(parsed.base64, filename, parsed.mime);
      }
    } else if (isBlob) {
      blobUrlToBase64(href)
        .then(function (parsed) {
          window.AndroidSaver.saveFile(parsed.base64, filename, parsed.mime);
        })
        .catch(function (err) {
          console.error('Sketch3D: could not read blob for "' + filename + '"', err);
        });
    }
  }

  var originalClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    var href = this.getAttribute('href') || '';
    var download = this.getAttribute('download');
    var isDownloadable = download !== null && (href.indexOf('blob:') === 0 || href.indexOf('data:') === 0);
    if (isDownloadable) {
      handleDownload(href, download || 'sketch3d');
      return;
    }
    return originalClick.call(this);
  };
})();
