
/* =====================================================
   UT PARTS MOBILE
   GITHUB PAGES - GOOGLE APPS SCRIPT API BRIDGE
   ===================================================== */

(function () {
  "use strict";

  const GAS_API_URL =
    "https://script.google.com/macros/s/AKfycbz9AWeHvOwoUJOtY5YUDnHeAn7Ws4MnIk7qqMBxVIDCmkdHE5QTWN2jH1Cofakx0w0MnA/exec";

  const TIMEOUT = 45000;

  if (!window.google) window.google = {};
  if (!window.google.script) window.google.script = {};

  function parseResponse(result) {
    if (typeof result !== "string") return result;

    try {
      return JSON.parse(result);
    } catch (e) {
      return result;
    }
  }

  function createRunner(successHandler, failureHandler) {
    return new Proxy({}, {
      get: function (target, property) {

        if (property === "withSuccessHandler") {
          return function (callback) {
            return createRunner(
              callback,
              failureHandler
            );
          };
        }

        if (property === "withFailureHandler") {
          return function (callback) {
            return createRunner(
              successHandler,
              callback
            );
          };
        }

        if (property === "withUserObject") {
          return function () {
            return createRunner(
              successHandler,
              failureHandler
            );
          };
        }

        if (typeof property !== "string") {
          return undefined;
        }

        return function () {
          const args = Array.from(arguments);

          const callbackName =
            "utPartsCallback_" +
            Date.now() + "_" +
            Math.random().toString(36).substring(2);

          const payload = {
            method: property,
            args: args
          };

          const url =
            GAS_API_URL +
            "?api=1" +
            "&callback=" +
            encodeURIComponent(callbackName) +
            "&payload=" +
            encodeURIComponent(JSON.stringify(payload));

          if (url.length > 1800) {
            const error = new Error(
              "Data terlalu besar untuk JSONP. " +
              "Upload foto memerlukan endpoint bertahap pada Code.gs."
            );

            if (failureHandler) {
              failureHandler(error);
            } else {
              console.error(error);
            }

            return;
          }

          const script = document.createElement("script");

          let selesai = false;

          function bersihkan() {
            if (selesai) return;

            selesai = true;

            clearTimeout(timer);

            try {
              delete window[callbackName];
            } catch (e) {
              window[callbackName] = undefined;
            }

            if (script.parentNode) {
              script.parentNode.removeChild(script);
            }
          }

          function gagal(error) {
            bersihkan();

            if (failureHandler) {
              failureHandler(error);
            } else {
              console.error(error);
            }
          }

          window[callbackName] = function (result) {
            bersihkan();

            const data = parseResponse(result);

            if (
              data &&
              typeof data === "object" &&
              data.success === false
            ) {
              const error = new Error(
                data.message ||
                data.error ||
                "Permintaan gagal."
              );

              if (failureHandler) {
                failureHandler(error);
              } else if (successHandler) {
                successHandler(data);
              }

              return;
            }

            if (successHandler) {
              successHandler(data);
            }
          };

          script.onerror = function () {
            gagal(new Error(
              "Gagal terhubung ke Google Apps Script. " +
              "Periksa URL deployment dan izin akses Web App."
            ));
          };

          const timer = setTimeout(function () {
            gagal(new Error(
              "Server tidak merespons. Silakan coba kembali."
            ));
          }, TIMEOUT);

          script.src = url;

          document.head.appendChild(script);
        };
      }
    });
  }

  window.google.script.run = createRunner(null, null);

})();
