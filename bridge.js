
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
            const originalName = String(args[4] || "");
            const match = dataUrl.match(/^data:image\/(?:jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/i);
            if (!match) {
              if (failureHandler) failureHandler(new Error("Format foto tidak valid."));
              return;
            }
            const base64 = match[1];
            const chunkSize = 320000;
            const totalChunks = Math.ceil(base64.length / chunkSize);
            const uploadId = "bast_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 12);
            const sendPost = function (body) {
              return fetch(GAS_API_URL, {
                method: "POST", mode: "no-cors", cache: "no-store",
                headers: { "Content-Type": "text/plain;charset=UTF-8" },
                body: JSON.stringify(body)
              });
            };
            (async function () {
              for (let i = 0; i < totalChunks; i++) {
                await sendPost({
                  action: "bast_photo_chunk", token: token, uploadId: uploadId,
                  chunkIndex: i, totalChunks: totalChunks,
                  chunk: base64.slice(i * chunkSize, (i + 1) * chunkSize)
                });
              }
              await sendPost({
                action: "bast_photo_finalize", token: token, uploadId: uploadId,
                keyReservasi: keyReservasi, scanSlot: scanSlot,
                totalChunks: totalChunks, originalName: originalName
              });

              // POST memakai no-cors: hasil final dibaca melalui endpoint status.
              // Beri waktu GAS menyelesaikan proses Drive, lalu polling sampai selesai.
              const checkStatus = function (attempt) {
                createRunner(function (result) {
                  if (result && result.success) {
                    if (successHandler) successHandler(result);
                    return;
                  }
                  const message = String(result && result.message || "");
                  const stillProcessing = /belum selesai diproses/i.test(message);
                  if (stillProcessing && attempt < 40) {
                    setTimeout(function () { checkStatus(attempt + 1); }, 1200);
                    return;
                  }
                  const error = new Error(message || "Upload foto gagal diproses.");
                  if (failureHandler) failureHandler(error);
                  else console.error(error);
                }, function (error) {
                  if (attempt < 40) {
                    setTimeout(function () { checkStatus(attempt + 1); }, 1200);
                  } else if (failureHandler) {
                    failureHandler(error);
                  } else {
                    console.error(error);
                  }
                }).getBastPhotoUploadStatus(token, uploadId);
              };
              setTimeout(function () { checkStatus(0); }, 1200);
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
