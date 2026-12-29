(function () {
  var retriedKey = 'tg_boot_recover_once';
  function recoverHard() {
    try {
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker
          .getRegistrations()
          .then(function (regs) {
            regs.forEach(function (r) {
              r.unregister();
            });
          })
          .catch(function () {});
      }
      if ('caches' in window) {
        caches
          .keys()
          .then(function (keys) {
            return Promise.all(
              keys.map(function (k) {
                return caches.delete(k);
              })
            );
          })
          .finally(function () {
            window.location.reload();
          });
        return;
      }
    } catch (e) {}
    window.location.reload();
  }
  function showFallback() {
    if (window.__tgBooted) return;
    var msg = document.getElementById('tg-splash-msg');
    var btn = document.getElementById('tg-splash-retry');
    if (msg) {
      msg.textContent = 'Phiên bản cũ đang kẹt bộ nhớ đệm. Bấm nút bên dưới để tải bản mới nhé!';
    }
    if (btn) {
      btn.style.display = 'inline-block';
      btn.onclick = recoverHard;
    }
  }
  window.addEventListener(
    'error',
    function (e) {
      if (window.__tgBooted) return;
      var target = e && e.target;
      if (target && (target.tagName === 'SCRIPT' || target.tagName === 'LINK')) {
        if (!sessionStorage.getItem(retriedKey)) {
          sessionStorage.setItem(retriedKey, '1');
          recoverHard();
        } else {
          showFallback();
        }
      }
    },
    true
  );
  setTimeout(function () {
    if (window.__tgBooted) {
      try {
        sessionStorage.removeItem(retriedKey);
      } catch (e) {}
      return;
    }
    showFallback();
  }, 8000);
})();
