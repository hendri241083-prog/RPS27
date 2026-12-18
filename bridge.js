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

        if (property === "uploadBastCustomerScanPhotoChunks") {
          return function () {
            const args = Array.from(arguments);
            const token = String(args[0] || "");
            const keyReservasi = String(args[1] || "");
            const scanSlot = Number(args[2]);
            const dataUrl = String(args[3] || "");
            const match = dataUrl.match(/^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/i);

            if (!match) {
              if (failureHandler) failureHandler(new Error("Format foto tidak valid."));
              return;
            }

            const base64 = match[2];
            const chunkSize = 600000;
            const totalChunks = Math.ceil(base64.length / chunkSize);
            if (!totalChunks || totalChunks > 120) {
              if (failureHandler) failureHandler(new Error("Ukuran foto melebihi batas 10 MB."));
              return;
            }

            const uploadId = "bast_" + Date.now().toString(36) + "_" +
              Math.random().toString(36).slice(2, 12);

            function postData(data) {
              return fetch(GAS_API_URL, {
                method: "POST",
                mode: "no-cors",
                cache: "no-store",
                headers: { "Content-Type": "text/plain;charset=UTF-8" },
                body: JSON.stringify(data)
              });
            }

            function cekHasilUpload(attempt) {
              createRunner(function (result) {
                if (result && result.success) {
                  if (successHandler) successHandler(result);
                  return;
                }

                const message = String(result && result.message || "");
                const masihProses = /belum selesai diproses|belum tersedia|upload belum selesai/i.test(message);
                if (masihProses && attempt < 60) {
                  setTimeout(function () { cekHasilUpload(attempt + 1); }, 700);
                  return;
                }

                const error = new Error(message || "Upload foto gagal diproses.");
                if (failureHandler) failureHandler(error);
                else console.error(error);
              }, function (error) {
                if (attempt < 60) {
                  setTimeout(function () { cekHasilUpload(attempt + 1); }, 700);
                } else if (failureHandler) {
                  failureHandler(error);
                } else {
                  console.error(error);
                }
              }).getBastPhotoUploadStatus(token, uploadId);
            }

            (async function () {
              for (let index = 0; index < totalChunks; index++) {
                const chunk = base64.slice(index * chunkSize, (index + 1) * chunkSize);
                await postData({
                  action: "bast_photo_chunk",
                  token: token,
                  uploadId: uploadId,
                  chunkIndex: index,
                  totalChunks: totalChunks,
                  chunk: chunk
                });
              }

              await postData({
                action: "bast_photo_finalize",
                token: token,
                uploadId: uploadId,
                keyReservasi: keyReservasi,
                scanSlot: scanSlot,
                totalChunks: totalChunks
              });

              setTimeout(function () { cekHasilUpload(0); }, 700);
            })().catch(function (error) {
              if (failureHandler) failureHandler(error);
              else console.error(error);
            });
          };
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

            // Semua respons dari server, termasuk success:false,
            // adalah respons aplikasi dan harus diteruskan ke successHandler.
            // failureHandler hanya untuk gangguan jaringan, script, atau timeout.
            if (successHandler) {
              successHandler(data);
            }
          };

          // Android WebView kadang gagal pada pemuatan pertama endpoint
          // Apps Script yang melakukan redirect ContentService. Coba ulang
          // dengan URL cache-busting sebelum menyatakan koneksi gagal.
          let retryCount = 0;
          const maxRetries = 2;

          function muatUlangScript() {
            script.async = true;
            script.src = retryCount === 0
              ? url
              : url + "&_rps_retry=" + retryCount;
          }

          script.onerror = function () {
            if (selesai) return;

            if (retryCount < maxRetries) {
              retryCount++;
              setTimeout(function () {
                if (!selesai) muatUlangScript();
              }, 500 * retryCount);
              return;
            }

            gagal(new Error(
              "APK gagal memuat layanan Google Apps Script setelah " +
              (maxRetries + 1) + " percobaan. Periksa koneksi internet " +
              "atau akses Web App."
            ));
          };

          const timer = setTimeout(function () {
            gagal(new Error(
              "Server tidak merespons setelah " +
              (maxRetries + 1) + " percobaan. Silakan coba kembali."
            ));
          }, TIMEOUT * (maxRetries + 1));

          muatUlangScript();
          document.head.appendChild(script);
        };
      }
    });
  }

  window.google.script.run = createRunner(null, null);

})();
