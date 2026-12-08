/* RPSmobile27 - Google Apps Script JSONP bridge for GitHub Pages
 * Load this file before the main application script.
 * It preserves existing calls such as:
 * google.script.run.withSuccessHandler(...).withFailureHandler(...).loginUser(data)
 */
(function () {
  "use strict";

  const GAS_API_URL =
    "https://script.google.com/macros/s/AKfycbz9AWeHvOwoUJOtY5YUDnHeAn7Ws4MnIk7qqMBxVIDCmkdHE5QTWN2jH1Cofakx0w0MnA/exec";

  if (!window.google) window.google = {};
  if (!window.google.script) window.google.script = {};

  let successHandler = null;
  let failureHandler = null;

  const runner = new Proxy({}, {
    get: function (_target, methodName) {
      if (methodName === "withSuccessHandler") {
        return function (callback) {
          successHandler = callback;
          return runner;
        };
      }

      if (methodName === "withFailureHandler") {
        return function (callback) {
          failureHandler = callback;
          return runner;
        };
      }

      return function () {
        const args = Array.prototype.slice.call(arguments);
        const onSuccess = successHandler;
        const onFailure = failureHandler;

        successHandler = null;
        failureHandler = null;

        const callbackName =
          "rpsCallback_" + Date.now() + "_" +
          Math.random().toString(36).slice(2);

        const script = document.createElement("script");
        let completed = false;

        function cleanup() {
          if (completed) return;
          completed = true;
          try {
            delete window[callbackName];
          } catch (_error) {
            window[callbackName] = undefined;
          }
          if (script.parentNode) {
            script.parentNode.removeChild(script);
          }
        }

        window[callbackName] = function (result) {
          cleanup();
          if (typeof onSuccess === "function") onSuccess(result);
        };

        script.onerror = function () {
          cleanup();
          const error = new Error(
            "Gagal menghubungi backend Apps Script. Periksa URL deployment dan API backend."
          );
          if (typeof onFailure === "function") {
            onFailure(error);
          } else {
            console.error(error);
          }
        };

        const payload = {
          method: String(methodName),
          args: args
        };

        script.src = GAS_API_URL +
          "?api=1" +
          "&callback=" + encodeURIComponent(callbackName) +
          "&payload=" + encodeURIComponent(JSON.stringify(payload));

        document.head.appendChild(script);
      };
    }
  });

  window.google.script.run = runner;
})();
