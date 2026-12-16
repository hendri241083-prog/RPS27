
/****************************************************
 * UT PARTS MOBILE
 * FULL BACKEND SCRIPT
 * DATABASE + REGISTER + LOGIN + ADMIN APPROVAL
 * ROLE ADMIN / USER-PAMA
 * USER SECTION
 * DASHBOARD PER PENGGUNA
 * REQUEST SUPPLY
 * MONITORING REQUEST
 * CEK STOCK
 * TRACKING PROSES
 * REPORT SUPPLY
 * DOCUMENT SCAN
 * PROFILE + GOOGLE DRIVE STORAGE
 ****************************************************/

const CONFIG = {
  DATABASE_ID: "1nxRgKnJsWvdMFGcBqvrN2JOLJA0bXlEm4lLyHK6Qr5w",
  SESSION_DAYS: 7,
  MIN_PASSWORD_LENGTH: 8
};

const REQUEST_SUPPLY_CONFIG = {
  SPREADSHEET_ID: "1pNRYXT72zR8TVWw40r26Ag9p7BDvGD8HzW09cKpE6QU",
  SHEET_NAME: "Request plan",
  START_COLUMN: 2
};

const REQUEST_SUPPLY_HEADERS = [
  "Req By",
  "No Reservasi",
  "Req Date",
  "Time",
  "Request Supply",
  "Unit",
  "Pengiriman Reguler",
  "Keterangan Tambahan"
];

const USER_SECTIONS = [
  "TRACK PC",
  "BIG DIGGER",
  "WHEEL",
  "SSE",
  "SM",
  "TYRE",
  "RECOM"
];

const HEADERS = {
  USERS: [
    "USER_ID", "NRP", "NAMA", "PASSWORD_HASH",
    "PASSWORD_SALT", "NOMOR_HP", "ROLE", "STATUS",
    "CREATED_AT", "LAST_LOGIN"
  ],
  SESSIONS: [
    "TOKEN_HASH", "USER_ID", "EXPIRES_AT", "CREATED_AT"
  ],
  REQUEST_ORDER: [
    "REQUEST_ID", "REQ_NAME", "CUSTOMER_ID", "NO_ORDER",
    "REQ_DATE", "TIME", "SUPPLY_TO", "UNIT", "REMARKS",
    "STATUS", "CREATED_AT"
  ],
  TRACKING_SUPPLY: [
    "TRACKING_ID", "REQUEST_ID", "NO_ORDER", "STATUS",
    "ETA", "UPDATED_BY", "UPDATED_AT"
  ],
  STOCK: [
    "STOCK_ID", "PARTS_NUMBER", "DESCRIPTION", "LOCATION",
    "QTY_AVAILABLE", "UOM", "UPDATED_AT"
  ],
  ACTIVITY_LOG: [
    "LOG_ID", "USER_ID", "ACTIVITY", "DESCRIPTION", "CREATED_AT"
  ],
  NOTIFICATIONS: [
    "NOTIFICATION_ID", "USER_ID", "TITLE",
    "MESSAGE", "STATUS", "CREATED_AT"
  ],
  USER_SECTION: [
    "USER_ID", "NRP", "NAMA", "SECTION",
    "ASSIGNED_AT", "ASSIGNED_BY"
  ]
};

/****************************************************
 * MONITORING REQUEST
 ****************************************************/

const MONITORING_CONFIG = {
  SPREADSHEET_ID: "1pNRYXT72zR8TVWw40r26Ag9p7BDvGD8HzW09cKpE6QU",
  SHEET_NAME: "MONITORING",
  HEADER_ROW: 1
};

/****************************************************
 * SUMBER DATA CEK STOCK / TRACKING / REPORT
 ****************************************************/

const PARTS_DATA_CONFIG = {
  STOCK: {
    SPREADSHEET_ID: "1wijsebXLv8OaRgq5U6q6F8g4ftnWdy45E6UiHjIG8A0",
    SHEET_NAME: "Sheet 1",
    WIDTH: 9,
    SEARCH_COLUMN: 0,
    DOCUMENT_COLUMNS: [],
    ACCESS_RSV: false
  },
  TRACKING: {
    SPREADSHEET_ID: "1pNRYXT72zR8TVWw40r26Ag9p7BDvGD8HzW09cKpE6QU",
    SHEET_NAME: "MONITORING",
    WIDTH: 32,
    SEARCH_COLUMN: 0,
    DOCUMENT_COLUMNS: [27, 28, 29, 30, 31],
    ACCESS_RSV: true
  },
  REPORT: {
    SPREADSHEET_ID: "1pNRYXT72zR8TVWw40r26Ag9p7BDvGD8HzW09cKpE6QU",
    SHEET_NAME: "Report Supply",
    WIDTH: 17,
    SEARCH_COLUMN: 0,
    DOCUMENT_COLUMNS: [11, 12, 13, 14, 15, 16],
    ACCESS_RSV: true
  }
};

var PROFILE_CONFIG = {
  FOLDER_NAME: "UT PARTS MOBILE - FOTO PROFIL",
  FOLDER_PROPERTY: "UT_PARTS_PROFILE_FOLDER_ID",
  MAX_PHOTO_BYTES: 10 * 1024 * 1024
};

/****************************************************
 * DATABASE
 ****************************************************/

function db() {
  return SpreadsheetApp.openById(CONFIG.DATABASE_ID);
}

function sheet(name) {
  const sh = db().getSheetByName(name);
  if (!sh) throw new Error("Sheet tidak ditemukan: " + name);
  return sh;
}

function setupDatabase() {
  const ss = db();

  Object.keys(HEADERS).forEach(function(name) {
    let sh = ss.getSheetByName(name);

    if (!sh) sh = ss.insertSheet(name);

    if (sh.getLastRow() === 0) {
      sh.getRange(1, 1, 1, HEADERS[name].length)
        .setValues([HEADERS[name]]);
      sh.setFrozenRows(1);
    }
  });

  ensureProfileHeaders_();

  return "DATABASE BERHASIL DIPERIKSA";
}

/****************************************************
 * UTILITIES
 ****************************************************/

function now() {
  return new Date();
}

function uuid() {
  return Utilities.getUuid();
}

function normalizeNRP(nrp) {
  return String(nrp || "").trim();
}

function normalizeUserName_(name) {
  return String(name || "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, " ");
}

function normalizeReservasi_(value) {
  return String(value || "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "");
}

function normalizeMonitoringText_(value) {
  return String(value || "")
    .trim()
    .toUpperCase()
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ");
}

function hashPassword(password, salt) {
  const bytes = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    salt + ":" + password,
    Utilities.Charset.UTF_8
  );

  return bytes.map(function(b) {
    const v = (b + 256) % 256;
    return ("0" + v.toString(16)).slice(-2);
  }).join("");
}

function hashToken(token) {
  return hashPassword(token, "UT_PARTS_SESSION");
}

function response(success, message, data) {
  return {
    success: success,
    message: message,
    data: data === undefined ? null : data
  };
}

function logActivity(userId, activity, description) {
  sheet("ACTIVITY_LOG").appendRow([
    uuid(), userId, activity, description, now()
  ]);
}

/****************************************************
 * NOTIFIKASI APLIKASI
 * Admin menerima notifikasi transaksi seluruh pengguna.
 * User hanya menerima notifikasi yang ditujukan kepadanya.
 ****************************************************/
function createNotification_(userId, title, message) {
  if (!userId) return;

  sheet("NOTIFICATIONS").appendRow([
    uuid(),
    String(userId),
    String(title || "Informasi RPS"),
    String(message || ""),
    "UNREAD",
    now()
  ]);
}

function notifyAdmins_(title, message) {
  const values = sheet("USERS").getDataRange().getValues();
  const sent = {};

  for (let i = 1; i < values.length; i++) {
    const userId = String(values[i][0] || "").trim();
    const role = String(values[i][6] || "").trim().toUpperCase();
    const status = String(values[i][7] || "").trim().toUpperCase();

    if (userId && role === "ADMIN" && status === "ACTIVE" && !sent[userId]) {
      createNotification_(userId, title, message);
      sent[userId] = true;
    }
  }
}

function getMyNotifications(token) {
  try {
    const user = getActiveUser(token);
    if (!user) return response(false, "Sesi tidak valid. Silakan login kembali.");

    const values = sheet("NOTIFICATIONS").getDataRange().getValues();
    const notifications = [];

    for (let i = values.length - 1; i >= 1; i--) {
      const row = values[i];
      if (String(row[1] || "") !== String(user.userId)) continue;

      const createdAt = row[5] instanceof Date
        ? Utilities.formatDate(row[5], Session.getScriptTimeZone(), "dd/MM/yyyy HH:mm")
        : String(row[5] || "");

      notifications.push({
        id: String(row[0] || ""),
        title: String(row[2] || "Informasi RPS"),
        message: String(row[3] || ""),
        status: String(row[4] || "UNREAD").toUpperCase(),
        createdAt: createdAt
      });

    }

    const unreadCount = notifications.filter(function(item) {
      return item.status !== "READ";
    }).length;

    return response(true, "Notifikasi berhasil dimuat.", {
      notifications: notifications,
      unreadCount: unreadCount
    });
  } catch (err) {
    return response(false, "Gagal memuat notifikasi: " + err.message);
  }
}

function markMyNotificationRead(token, notificationId) {
  try {
    const user = getActiveUser(token);
    if (!user) return response(false, "Sesi tidak valid. Silakan login kembali.");

    const id = String(notificationId || "").trim();
    if (!id) return response(false, "ID notifikasi tidak valid.");

    const sh = sheet("NOTIFICATIONS");
    const lastRow = sh.getLastRow();
    if (lastRow < 2) return response(false, "Notifikasi tidak ditemukan.");

    const values = sh.getRange(2, 1, lastRow - 1, HEADERS.NOTIFICATIONS.length).getValues();
    for (let i = 0; i < values.length; i++) {
      const row = values[i];
      if (String(row[0] || "") === id && String(row[1] || "") === String(user.userId)) {
        sh.getRange(i + 2, 5).setValue("READ");
        return response(true, "Pesan telah ditandai sudah dibaca.", {id: id, status: "READ"});
      }
    }

    return response(false, "Notifikasi tidak ditemukan atau bukan milik akun ini.");
  } catch (err) {
    return response(false, "Gagal menandai notifikasi: " + err.message);
  }
}

function markMyNotificationsRead(token) {
  try {
    const user = getActiveUser(token);
    if (!user) return response(false, "Sesi tidak valid. Silakan login kembali.");

    const sh = sheet("NOTIFICATIONS");
    const lastRow = sh.getLastRow();
    if (lastRow < 2) return response(true, "Tidak ada notifikasi.");

    const values = sh.getRange(2, 1, lastRow - 1, HEADERS.NOTIFICATIONS.length).getValues();
    let changed = 0;

    for (let i = 0; i < values.length; i++) {
      if (
        String(values[i][1] || "") === String(user.userId) &&
        String(values[i][4] || "").toUpperCase() !== "READ"
      ) {
        sh.getRange(i + 2, 5).setValue("READ");
        changed++;
      }
    }

    return response(true, "Notifikasi telah dibaca.", {updated: changed});
  } catch (err) {
    return response(false, "Gagal memperbarui notifikasi: " + err.message);
  }
}

/****************************************************
 * HELPER SHEET
 ****************************************************/

function findDataSheet_(ss, sheetName) {
  if (!ss || !sheetName) return null;

  function normalizeName(value) {
    return String(value || "")
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "");
  }

  const targetName = normalizeName(sheetName);
  const sheets = ss.getSheets();

  for (let i = 0; i < sheets.length; i++) {
    if (normalizeName(sheets[i].getName()) === targetName) {
      return sheets[i];
    }
  }

  return null;
}

function getAvailableSheetNames_(ss) {
  return ss.getSheets().map(function(sh) {
    return sh.getName();
  }).join(", ");
}

/****************************************************
 * USER SECTION
 ****************************************************/

function ensureUserSectionSheet_() {
  const ss = db();
  let sh = ss.getSheetByName("USER_SECTION");

  if (!sh) {
    sh = ss.insertSheet("USER_SECTION");
    sh.getRange(1, 1, 1, HEADERS.USER_SECTION.length)
      .setValues([HEADERS.USER_SECTION]);
    sh.setFrozenRows(1);
  }

  return sh;
}

function getUserSection_(userId) {
  const sh = ensureUserSectionSheet_();
  const lastRow = sh.getLastRow();
  if (lastRow < 2) return "";

  // Cari berdasarkan USER_ID dan ambil hanya kolom SECTION pada baris terkait.
  const hit = sh.getRange(2, 1, lastRow - 1, 1)
    .createTextFinder(String(userId))
    .matchEntireCell(true)
    .matchCase(true)
    .findNext();
  return hit ? String(sh.getRange(hit.getRow(), 4).getValue() || "") : "";
}

function normalizeRpsRole_(role) {
  return normalizeMonitoringText_(role).replace(/[-_]+/g, " ").trim();
}

// Hak akses menu untuk role baru. USER-PAMA tetap memakai aturan lama,
// kecuali Proses COP yang secara khusus hanya ADMIN dan COP.
function rpsRoleCanAccessMenu_(user, menuKey) {
  if (!user) return false;
  const role = normalizeRpsRole_(user.role);
  const key = String(menuKey || "").trim().toUpperCase();
  if (role === "ADMIN") return true;
  // Pembatasan eksplisit: role WHS UT tidak mendapat empat menu COP/Request.
  if (role === "WHS UT" && ["REQUEST_SUPPLY", "PROSES_COP", "COP_MONITORING", "REPORTING_SUPPLY", "CEK_STOCK"].indexOf(key) >= 0) return false;
  if (key === "PESAN" || key === "MESSAGE" || key === "NOTIFICATIONS") return true;
  if (key === "PROSES_COP" || key === "COP_MONITORING") return role === "COP";
  if (role === "USER PAMA") return ["REQUEST_SUPPLY", "CEK_STOCK", "TRACKING_PROSES", "REPORTING_SUPPLY_WHS", "PESAN"].indexOf(key) >= 0;
  const access = {
    "COP": ["REQUEST_SUPPLY", "CEK_STOCK", "TRACKING_PROSES", "DOC_BAST_POSTING", "ARSIP_SCAN_DOC", "REPORTING_SUPPLY", "PROSES_COP", "PESAN", "MONITORING_REQUEST"],
    "PSC": ["CEK_STOCK", "TRACKING_PROSES", "DOC_BAST_POSTING", "ARSIP_SCAN_DOC", "PESAN", "MONITORING_REQUEST"],
    "PDH": ["CEK_STOCK", "TRACKING_PROSES", "DOC_BAST_POSTING", "ARSIP_SCAN_DOC", "REPORTING_SUPPLY_WHS", "PESAN", "MONITORING_REQUEST"],
    "WHS UT": ["ARSIP_SCAN_DOC", "DOC_SCAN_WHS", "BAST_FOR_CUSTOMER", "REPORTING_SUPPLY_WHS", "PESAN", "MONITORING_REQUEST"]
  };
  return !!(access[role] && access[role].indexOf(key) >= 0);
}

function requireRpsMenuAccess_(user, menuKey) {
  return rpsRoleCanAccessMenu_(user, menuKey);
}

function getUserSectionList() {
  return USER_SECTIONS.slice();
}

function userCanAccessSection_(user, section) {
  if (!user) return false;
  if (user.role === "ADMIN") return true;

  return String(user.section || "").toUpperCase() ===
    String(section || "").trim().toUpperCase();
}

function checkSectionAccess(token, section) {
  const user = getActiveUser(token);

  if (!user) {
    return response(false, "Sesi tidak valid. Silakan login kembali.");
  }

  if (user.role === "ADMIN") {
    return response(true, "Admin memiliki akses seluruh section.", {
      role: user.role,
      section: "ALL"
    });
  }

  if (!user.section) {
    return response(false, "Akun Anda belum mendapatkan section dari Admin.");
  }

  if (!userCanAccessSection_(user, section)) {
    return response(false, "Akses ditolak. Section akun Anda adalah " + user.section);
  }

  return response(true, "Akses section diizinkan.", {
    role: user.role,
    section: user.section
  });
}

/****************************************************
 * REGISTER
 ****************************************************/

function registerUser(data) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);

  try {
    data = data || {};

    const nrp = normalizeNRP(data.nrp);
    const nama = String(data.nama || "").trim();
    const password = String(data.password || "");
    const nomorHp = String(data.nomorHp || "").trim();

    const role = String(data.role || "").trim().toUpperCase();
    const section = String(data.section || "").trim().toUpperCase();

    if (!nrp || !nama || !password || !nomorHp) {
      return response(false, "Semua data wajib diisi.");
    }

    if (password.length < CONFIG.MIN_PASSWORD_LENGTH) {
      return response(false, "Password minimal 8 karakter.");
    }

    if (!["ADMIN", "USER-PAMA", "COP", "PSC", "PDH", "WHS UT"].includes(role)) {
      return response(false, "Silakan pilih Role yang valid.");
    }

    if (role === "USER-PAMA") {
      if (!section) return response(false, "Silakan pilih Section.");

      if (USER_SECTIONS.indexOf(section) === -1) {
        return response(false, "Section yang dipilih tidak valid.");
      }
    }

    const finalSection = role === "USER-PAMA" ? section : "";
    const sh = sheet("USERS");
    const values = sh.getDataRange().getValues();

    for (let i = 1; i < values.length; i++) {
      if (normalizeNRP(values[i][1]) === nrp) {
        return response(false, "NRP sudah terdaftar.");
      }
    }

    const userId = uuid();
    const salt = uuid();

    sh.appendRow([
      userId, nrp, nama,
      hashPassword(password, salt),
      salt, nomorHp, role, "PENDING", now(), ""
    ]);

    if (role === "USER-PAMA") {
      ensureUserSectionSheet_().appendRow([
        userId, nrp, nama, finalSection, now(), "REGISTER"
      ]);
    }

    logActivity(
      userId,
      "REGISTER",
      "Pendaftaran Role " + role +
      (finalSection ? " Section " + finalSection : "") +
      " menunggu persetujuan Admin."
    );
    notifyAdmins_("Pendaftaran Akun Baru", "Pendaftaran " + nama + " (" + nrp + ") menunggu persetujuan Admin.");

    return response(
      true,
      "Pendaftaran berhasil. Role: " + role +
      (finalSection ? " | Section: " + finalSection : "") +
      ". Silakan tunggu persetujuan Admin."
    );

  } catch (err) {
    return response(false, err.message);
  } finally {
    lock.releaseLock();
  }
}

/****************************************************
 * LOGIN
 ****************************************************/

function loginUser(data) {
  data = data || {};

  const nrp = normalizeNRP(data.nrp);
  const password = String(data.password || "");

  if (!nrp || !password) {
    return response(false, "NRP dan password wajib diisi.");
  }

  const sh = sheet("USERS");
  const values = sh.getDataRange().getValues();

  for (let i = 1; i < values.length; i++) {
    const row = values[i];

    if (normalizeNRP(row[1]) !== nrp) continue;

    const passwordHash = hashPassword(password, String(row[4]));

    if (passwordHash !== String(row[3])) {
      return response(false, "NRP atau password salah.");
    }

    if (String(row[7]).toUpperCase() === "PENDING") {
      return response(false, "Akun Anda masih menunggu persetujuan Admin.");
    }

    if (String(row[7]).toUpperCase() !== "ACTIVE") {
      return response(false, "Akun tidak aktif. Hubungi Admin.");
    }

    const user = getUserById(row[0]);

    if (!user) return response(false, "Data pengguna tidak ditemukan.");

    if (user.role === "USER-PAMA" && !user.section) {
      return response(false, "Akun sudah aktif tetapi belum mendapatkan section. Hubungi Admin.");
    }

    const token = uuid() + uuid();
    const expires = new Date();
    expires.setDate(expires.getDate() + CONFIG.SESSION_DAYS);

    sheet("SESSIONS").appendRow([
      hashToken(token), row[0], expires, now()
    ]);

    sh.getRange(i + 1, 10).setValue(now());
    logActivity(row[0], "LOGIN", "Login berhasil.");

    return response(true, "Login berhasil.", {
      token: token,
      user: user
    });
  }

  return response(false, "NRP atau password salah.");
}

/****************************************************
 * SESSION
 ****************************************************/

function getSession(token) {
  if (!token) return null;

  // Cari hanya pada kolom TOKEN_HASH; jangan membaca seluruh tabel sesi.
  const sh = sheet("SESSIONS");
  const lastRow = sh.getLastRow();
  if (lastRow < 2) return null;
  const tokenHash = hashToken(token);
  const hit = sh.getRange(2, 1, lastRow - 1, 1)
    .createTextFinder(tokenHash)
    .matchEntireCell(true)
    .matchCase(true)
    .findNext();

  if (!hit) return null;

  const row = sh.getRange(hit.getRow(), 1, 1, 4).getValues()[0];
  const expiry = new Date(row[2]).getTime();
  if (!expiry || expiry < Date.now()) return null;

  return { userId: row[1] };
}

function getUserById(userId) {
  if (!userId) return null;

  // Baca satu baris pengguna yang cocok, bukan seluruh sheet USERS.
  const sh = sheet("USERS");
  const lastRow = sh.getLastRow();
  if (lastRow < 2) return null;

  const hit = sh.getRange(2, 1, lastRow - 1, 1)
    .createTextFinder(String(userId))
    .matchEntireCell(true)
    .matchCase(true)
    .findNext();
  if (!hit) return null;

  const row = sh.getRange(hit.getRow(), 1, 1, 10).getValues()[0];
  if (String(row[0]) !== String(userId)) return null;

  return {
    userId: row[0],
    nrp: row[1],
    nama: row[2],
    nomorHp: row[5],
    role: row[6],
    status: row[7],
    section: getUserSection_(row[0])
  };
}

function getActiveUser(token) {
  const session = getSession(token);
  if (!session) return null;

  const user = getUserById(session.userId);
  if (!user || String(user.status).toUpperCase() !== "ACTIVE") return null;

  return user;
}


/****************************************************
 * RPS SLIDESHOW - SUMBER GAMBAR GOOGLE DRIVE
 * Folder Drive: RPS_SLIDESHOW
 * File gambar diurutkan berdasarkan nama file.
 ****************************************************/
function getRpsSlideshowImages(token) {
  try {
    const user = getActiveUser(token);
    if (!user) {
      return response(false, "Sesi tidak valid. Silakan login kembali.", []);
    }

    const folderName = "RPS_SLIDESHOW";
    const folders = DriveApp.getFoldersByName(folderName);

    if (!folders.hasNext()) {
      return response(true, "Folder RPS_SLIDESHOW belum dibuat.", []);
    }

    const folder = folders.next();
    const files = folder.getFiles();
    const allowedMimeTypes = {
      "image/jpeg": true,
      "image/png": true,
      "image/gif": true,
      "image/webp": true
    };
    const images = [];

    while (files.hasNext()) {
      const file = files.next();
      const mimeType = String(file.getMimeType() || "").toLowerCase();
      if (!allowedMimeTypes[mimeType]) continue;

      images.push({
        id: file.getId(),
        name: file.getName(),
        mimeType: mimeType,
        url: "https://drive.google.com/uc?export=view&id=" + encodeURIComponent(file.getId())
      });

      if (images.length >= 40) break;
    }

    images.sort(function(a, b) {
      return a.name.localeCompare(b.name, "id", {numeric: true, sensitivity: "base"});
    });

    return response(true, "Slideshow berhasil dimuat dari Google Drive.", images);
  } catch (err) {
    return response(false, "Gagal memuat slideshow Drive: " + (err.message || err), []);
  }
}

/****************************************************
 * ADMIN - APPROVAL
 ****************************************************/

function adminPending(token) {
  try {
    const admin = getActiveUser(token);

    if (!admin || String(admin.role || "").trim().toUpperCase() !== "ADMIN") {
      return response(false, "Akses ditolak. Sesi Admin tidak valid atau sudah berakhir.", []);
    }

    const sh = sheet("USERS");
    const lastRow = sh.getLastRow();

    if (lastRow < 2) {
      return response(true, "Belum ada akun yang menunggu persetujuan.", []);
    }

    const values = sh.getRange(2, 1, lastRow - 1, HEADERS.USERS.length).getValues();
    const pending = [];

    for (let i = 0; i < values.length; i++) {
      const row = values[i];
      const status = String(row[7] || "").trim().toUpperCase();

      if (status !== "PENDING") continue;

      const userId = String(row[0] || "").trim();

      pending.push({
        userId: userId,
        nrp: String(row[1] || ""),
        nama: String(row[2] || ""),
        nomorHp: String(row[5] || ""),
        role: String(row[6] || ""),
        section: userId ? getUserSection_(userId) : "",
        status: status,
        createdAt: row[8] instanceof Date
          ? Utilities.formatDate(row[8], Session.getScriptTimeZone(), "dd/MM/yyyy HH:mm:ss")
          : String(row[8] || "")
      });
    }

    return response(
      true,
      pending.length ? "Daftar pendaftar berhasil diambil." : "Belum ada akun yang menunggu persetujuan.",
      pending
    );

  } catch (err) {
    console.error("adminPending error: " + (err && err.stack ? err.stack : err));
    return response(false, "Gagal mengambil daftar Admin Approval: " + err.message, []);
  }
}

function adminUpdateUser(token, data) {
  const admin = getActiveUser(token);

  if (!admin || admin.role !== "ADMIN") {
    return response(false, "Akses ditolak.");
  }

  data = data || {};

  const userId = String(data.userId || "").trim();
  const status = String(data.status || "").toUpperCase();

  if (!userId || !["ACTIVE", "REJECTED"].includes(status)) {
    return response(false, "Data persetujuan tidak valid.");
  }

  const sh = sheet("USERS");
  const values = sh.getDataRange().getValues();

  for (let i = 1; i < values.length; i++) {
    const row = values[i];

    if (String(row[0]) === userId && String(row[7]).toUpperCase() === "PENDING") {
      const role = String(row[6] || "").toUpperCase();
      const section = getUserSection_(userId);

      if (!["ADMIN", "USER-PAMA", "COP", "PSC", "PDH", "WHS UT"].includes(role)) {
        return response(false, "Role akun tidak valid.");
      }

      if (status === "ACTIVE" && role === "USER-PAMA" && USER_SECTIONS.indexOf(section) === -1) {
        return response(false, "Akun USER-PAMA belum memiliki Section yang valid.");
      }

      sh.getRange(i + 1, 8).setValue(status);

      logActivity(
        admin.userId,
        "APPROVAL",
        "Akun " + row[1] + " | Role: " + role +
        (section ? " | Section: " + section : "") +
        " | Status: " + status
      );
      createNotification_(userId, "Status Akun Diperbarui", status === "ACTIVE"
        ? "Akun Anda telah disetujui Admin dan sekarang aktif."
        : "Pendaftaran akun Anda belum disetujui. Silakan hubungi Admin.");
      notifyAdmins_("Persetujuan Akun", "Admin memproses akun " + row[1] + " menjadi " + status + ".");

      return response(true, "Akun " + row[1] + " berhasil diubah menjadi " + status);
    }
  }

  return response(false, "Akun tidak ditemukan atau sudah diproses.");
}

/****************************************************
 * ADMIN - DAFTAR USER DAN SECTION
 ****************************************************/

function adminListUsers(token) {
  const admin = getActiveUser(token);

  if (!admin || admin.role !== "ADMIN") {
    return response(false, "Akses ditolak.");
  }

  const values = sheet("USERS").getDataRange().getValues();
  const users = [];

  for (let i = 1; i < values.length; i++) {
    const row = values[i];

    if (row[6] === "USER-PAMA" && row[7] !== "REJECTED") {
      users.push({
        userId: row[0],
        nrp: row[1],
        nama: row[2],
        role: row[6],
        status: row[7],
        section: getUserSection_(row[0])
      });
    }
  }

  return response(true, "Daftar user berhasil dimuat.", {
    users: users,
    sections: getUserSectionList()
  });
}

function adminSetUserSection(token, data) {
  const admin = getActiveUser(token);

  if (!admin || admin.role !== "ADMIN") {
    return response(false, "Akses ditolak.");
  }

  data = data || {};

  const userId = String(data.userId || "").trim();
  const section = String(data.section || "").trim().toUpperCase();

  if (!userId) return response(false, "User ID tidak ditemukan.");

  if (USER_SECTIONS.indexOf(section) === -1) {
    return response(false, "Section tidak valid.");
  }

  const user = getUserById(userId);

  if (!user || user.role !== "USER-PAMA") {
    return response(false, "User USER-PAMA tidak ditemukan.");
  }

  const sh = ensureUserSectionSheet_();
  const values = sh.getDataRange().getValues();

  let foundRow = 0;

  for (let i = values.length - 1; i >= 1; i--) {
    if (String(values[i][0]) === userId) {
      if (!foundRow) foundRow = i + 1;
      else sh.deleteRow(i + 1);
    }
  }

  const record = [
    user.userId, user.nrp, user.nama,
    section, now(), admin.nama
  ];

  if (foundRow) {
    sh.getRange(foundRow, 1, 1, record.length).setValues([record]);
  } else {
    sh.appendRow(record);
  }

  logActivity(admin.userId, "ASSIGN SECTION", user.nama + " ditetapkan ke section " + section);
  createNotification_(userId, "Section Diperbarui", "Admin menetapkan akun Anda ke section " + section + ".");
  notifyAdmins_("Perubahan Section", user.nama + " ditetapkan ke section " + section + ".");

  return response(true, "Section " + section + " berhasil diberikan kepada " + user.nama);
}

/****************************************************
 * ADMIN - UBAH ROLE
 ****************************************************/

function adminUpdateRole(token, data) {
  const admin = getActiveUser(token);

  if (!admin || admin.role !== "ADMIN") {
    return response(false, "Akses ditolak.");
  }

  data = data || {};

  const userId = String(data.userId || "").trim();
  const role = String(data.role || "").trim().toUpperCase();

  if (!userId || !["ADMIN", "USER-PAMA", "COP", "PSC", "PDH", "WHS UT"].includes(role)) {
    return response(false, "Role tidak valid.");
  }

  const sh = sheet("USERS");
  const values = sh.getDataRange().getValues();

  for (let i = 1; i < values.length; i++) {
    if (String(values[i][0]) === userId) {
      if (String(values[i][6]) === "ADMIN" && userId === admin.userId) {
        return response(false, "Admin tidak dapat mengubah role akunnya sendiri.");
      }

      sh.getRange(i + 1, 7).setValue(role);

      if (role === "ADMIN") removeUserSection_(userId);
      logActivity(admin.userId, "CHANGE ROLE", "Role " + values[i][1] + " diubah menjadi " + role);      createNotification_(userId, "Role Akun Diperbarui", "Role akun Anda sekarang " + role + ".");
      notifyAdmins_("Perubahan Role", "Role akun " + values[i][1] + " diubah menjadi " + role + ".");

      return response(true, "Role berhasil diubah menjadi " + role);
    }
  }

  return response(false, "User tidak ditemukan.");
}

function removeUserSection_(userId) {
  const sh = ensureUserSectionSheet_();
  const values = sh.getDataRange().getValues();

  for (let i = values.length - 1; i >= 1; i--) {
    if (String(values[i][0]) === String(userId)) {
      sh.deleteRow(i + 1);
    }
  }
}

/****************************************************
 * LOGOUT DAN PROFIL
 ****************************************************/

function logoutUser(token) {
  const session = getSession(token);

  if (!session) return response(true, "Sesi sudah tidak aktif.");

  const sh = sheet("SESSIONS");
  const values = sh.getDataRange().getValues();
  const tokenHash = hashToken(token);

  for (let i = 1; i < values.length; i++) {
    if (String(values[i][0]) === tokenHash) {
      sh.deleteRow(i + 1);
      break;
    }
  }

  logActivity(session.userId, "LOGOUT", "Logout berhasil.");
  return response(true, "Logout berhasil.");
}

function getMyProfile(token) {
  try {
    const user = getActiveUser(token);

    if (!user) {
      return response(false, "Sesi tidak valid atau sudah berakhir.");
    }

    const sh = sheet("USERS");
    const columns = ensureProfileHeaders_();
    const values = sh.getDataRange().getValues();

    for (let i = 1; i < values.length; i++) {
      if (String(values[i][0]) === String(user.userId)) {
        return response(true, "Profil berhasil diambil.", {
          userId: user.userId,
          nrp: user.nrp,
          nama: user.nama,
          nomorHp: user.nomorHp,
          email: values[i][columns.EMAIL - 1] || "",
          fotoProfil: "",
          role: user.role,
          status: user.status,
          section: user.section
        });
      }
    }

    return response(false, "Data pengguna tidak ditemukan.");

  } catch (err) {
    return response(false, err.message);
  }
}

/****************************************************
 * ADMIN PERTAMA
 ****************************************************/

function createFirstAdmin(nrp, nama, password, nomorHp) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);

  try {
    const sh = sheet("USERS");
    const values = sh.getDataRange().getValues();

    for (let i = 1; i < values.length; i++) {
      if (normalizeNRP(values[i][1]) === normalizeNRP(nrp)) {
        throw new Error("NRP sudah terdaftar.");
      }

      if (values[i][6] === "ADMIN" && values[i][7] === "ACTIVE") {
        throw new Error("Admin aktif sudah tersedia.");
      }
    }

    if (String(password).length < CONFIG.MIN_PASSWORD_LENGTH) {
      throw new Error("Password minimal 8 karakter.");
    }

    const salt = uuid();

    sh.appendRow([
      uuid(), normalizeNRP(nrp), String(nama).trim(),
      hashPassword(String(password), salt),
      salt, String(nomorHp).trim(),
      "ADMIN", "ACTIVE", now(), ""
    ]);

    return "ADMIN BERHASIL DIBUAT";
  } finally {
    lock.releaseLock();
  }
}

function buatAdminPertama() {
  throw new Error("Admin sudah dibuat sebelumnya. Fungsi ini tidak perlu dijalankan lagi.");
}

function resetPasswordAdmin(passwordBaru) {
  const NRP_ADMIN = "702180058";
  passwordBaru = String(passwordBaru || "");

  if (passwordBaru.length < CONFIG.MIN_PASSWORD_LENGTH) {
    throw new Error("Password minimal 8 karakter.");
  }

  const sh = sheet("USERS");
  const values = sh.getDataRange().getValues();

  for (let i = 1; i < values.length; i++) {
    const row = values[i];

    if (
      normalizeNRP(row[1]) === NRP_ADMIN &&
      row[6] === "ADMIN" &&
      row[7] === "ACTIVE"
    ) {
      const saltBaru = uuid();

      sh.getRange(i + 1, 4, 1, 2).setValues([[
        hashPassword(passwordBaru, saltBaru),
        saltBaru
      ]]);

      return "PASSWORD ADMIN BERHASIL DIRESET";
    }
  }

  throw new Error("Admin aktif tidak ditemukan.");
}

/****************************************************
 * DASHBOARD PER PENGGUNA
 ****************************************************/

function getRequestStatusGroup_(status) {
  const s = String(status || "")
    .trim()
    .toUpperCase()
    .replace(/[_-]/g, " ")
    .replace(/\s+/g, " ");

  if (["REQUEST MASUK", "NEW", "PENDING"].includes(s)) return "MASUK";
  if (["PROSES", "PROCESS", "IN PROGRESS", "ON PROCESS"].includes(s)) return "PROSES";
  if (["CLOSE", "CLOSED", "SELESAI", "COMPLETED"].includes(s)) return "CLOSE";

  return "LAINNYA";
}

function getMyRequestData_(user) {
  const values = sheet("REQUEST_ORDER").getDataRange().getValues();
  if (values.length < 2) return [];

  const headers = values[0].map(function(h) {
    return String(h).trim().toUpperCase();
  });

  const col = {};
  headers.forEach(function(h, i) {
    col[h] = i;
  });

  ["REQUEST_ID", "CUSTOMER_ID", "NO_ORDER", "STATUS"].forEach(function(h) {
    if (col[h] === undefined) {
      throw new Error("Kolom " + h + " tidak ditemukan di REQUEST_ORDER.");
    }
  });

  const results = [];

  for (let i = 1; i < values.length; i++) {
    const row = values[i];

    if (String(row[col.CUSTOMER_ID]).trim() !== String(user.userId).trim()) {
      continue;
    }

    const status = String(row[col.STATUS] || "").trim();
    const group = getRequestStatusGroup_(status);

    let reqDate = col.REQ_DATE !== undefined ? row[col.REQ_DATE] : "";
    if (reqDate instanceof Date && !isNaN(reqDate.getTime())) {
      reqDate = Utilities.formatDate(reqDate, Session.getScriptTimeZone(), "dd/MM/yyyy");
    }

    let createdAt = col.CREATED_AT !== undefined ? row[col.CREATED_AT] : "";
    if (createdAt instanceof Date && !isNaN(createdAt.getTime())) {
      createdAt = Utilities.formatDate(createdAt, Session.getScriptTimeZone(), "dd/MM/yyyy HH:mm");
    }

    results.push({
      requestId: String(row[col.REQUEST_ID] || ""),
      noOrder: String(row[col.NO_ORDER] || ""),
      reqName: col.REQ_NAME !== undefined ? String(row[col.REQ_NAME] || "") : "",
      reqDate: String(reqDate || ""),
      time: col.TIME !== undefined ? String(row[col.TIME] || "") : "",
      supplyTo: col.SUPPLY_TO !== undefined ? String(row[col.SUPPLY_TO] || "") : "",
      unit: col.UNIT !== undefined ? String(row[col.UNIT] || "") : "",
      remarks: col.REMARKS !== undefined ? String(row[col.REMARKS] || "") : "",
      status: status,
      statusGroup: group,
      createdAt: String(createdAt || "")
    });
  }

  results.reverse();
  return results;
}

function getMyDashboard(token) {
  try {
    const user = getActiveUser(token);
    if (!user) return response(false, "Sesi tidak valid atau sudah berakhir.");

    const requests = getMyRequestData_(user);

    const summary = {
      requestMasuk: 0,
      proses: 0,
      close: 0,
      total: requests.length
    };

    requests.forEach(function(item) {
      if (item.statusGroup === "MASUK") summary.requestMasuk++;
      else if (item.statusGroup === "PROSES") summary.proses++;
      else if (item.statusGroup === "CLOSE") summary.close++;
    });

    return response(true, "Dashboard berhasil dimuat.", summary);
  } catch (err) {
    return response(false, err.message);
  }
}

function getMyRequests(token, category) {
  try {
    const user = getActiveUser(token);
    if (!user) return response(false, "Sesi tidak valid atau sudah berakhir.");

    const selected = String(category || "").toUpperCase();

    if (!["MASUK", "PROSES", "CLOSE"].includes(selected)) {
      return response(false, "Kategori request tidak valid.");
    }

    const requests = getMyRequestData_(user).filter(function(item) {
      return item.statusGroup === selected;
    });

    return response(true, "Daftar request berhasil dimuat.", requests);
  } catch (err) {
    return response(false, err.message);
  }
}

/****************************************************
 * REQUEST SUPPLY
 ****************************************************/

function getRequestSupplySheet_() {
  const ss = SpreadsheetApp.openById(REQUEST_SUPPLY_CONFIG.SPREADSHEET_ID);
  const sh = ss.getSheetByName(REQUEST_SUPPLY_CONFIG.SHEET_NAME);

  if (!sh) throw new Error("Sheet Request Plan tidak ditemukan.");

  const startCol = REQUEST_SUPPLY_CONFIG.START_COLUMN;

  const headers = sh.getRange(
    1, startCol, 1, REQUEST_SUPPLY_HEADERS.length
  ).getDisplayValues()[0].map(function(h) {
    return String(h).trim();
  });

  for (let i = 0; i < REQUEST_SUPPLY_HEADERS.length; i++) {
    if (headers[i] !== REQUEST_SUPPLY_HEADERS[i]) {
      throw new Error(
        "Header Request Plan tidak sesuai pada kolom " +
        (startCol + i) + ". Seharusnya: " + REQUEST_SUPPLY_HEADERS[i]
      );
    }
  }

  return sh;
}

function getRequestSupplyDropdownOptions(token) {
  try {
    const user = getActiveUser(token);

    if (!user) return response(false, "Sesi tidak valid. Silakan login kembali.");
    if (!requireRpsMenuAccess_(user, "REQUEST_SUPPLY")) {
      return response(false, "Role Anda tidak memiliki akses Request Supply.");
    }

    const sh = getRequestSupplySheet_();
    const startCol = REQUEST_SUPPLY_CONFIG.START_COLUMN;
    const lastRow = sh.getLastRow();
    const options = {
      requestSupply: [],
      pengirimanReguler: []
    };

    if (lastRow < 2) {
      return response(true, "Pilihan Request Supply berhasil dimuat.", options);
    }

    const rows = sh.getRange(
      2, startCol, lastRow - 1, REQUEST_SUPPLY_HEADERS.length
    ).getDisplayValues();

    const requestSupplySet = Object.create(null);
    const pengirimanRegulerSet = Object.create(null);

    rows.forEach(function(row) {
      const requestSupply = String(row[4] || "").trim();
      const pengirimanReguler = String(row[6] || "").trim();

      if (requestSupply && !requestSupplySet[requestSupply]) {
        requestSupplySet[requestSupply] = true;
        options.requestSupply.push(requestSupply);
      }

      if (pengirimanReguler && !pengirimanRegulerSet[pengirimanReguler]) {
        pengirimanRegulerSet[pengirimanReguler] = true;
        options.pengirimanReguler.push(pengirimanReguler);
      }
    });

    return response(true, "Pilihan Request Supply berhasil dimuat.", options);
  } catch (err) {
    return response(false, err.message);
  }
}

function submitRequestSupply(token, data) {
  const lock = LockService.getScriptLock();

  try {
    const user = getActiveUser(token);

    if (!user) return response(false, "Sesi tidak valid. Silakan login kembali.");
    if (!requireRpsMenuAccess_(user, "REQUEST_SUPPLY")) return response(false, "Role Anda tidak memiliki akses Request Supply.");
    if (!data) return response(false, "Data Request Supply kosong.");

    const noReservasi = String(data.noReservasi || "").trim();
    const requestSupply = String(data.requestSupply || "").trim();
    const unit = String(data.unit || "").trim();
    const pengirimanReguler = String(data.pengirimanReguler || "").trim();
    const keteranganTambahan = String(data.keteranganTambahan || "").trim();

    if (!noReservasi) return response(false, "No Reservasi wajib diisi.");
    if (!requestSupply) return response(false, "Request Supply wajib diisi.");
    if (!unit) return response(false, "Unit wajib diisi.");

    lock.waitLock(30000);

    const sh = getRequestSupplySheet_();
    const startCol = REQUEST_SUPPLY_CONFIG.START_COLUMN;
    const waktu = new Date();

    const tanggal = new Date(
      waktu.getFullYear(), waktu.getMonth(), waktu.getDate()
    );

    const jam = Utilities.formatDate(waktu, Session.getScriptTimeZone(), "HH:mm:ss");
    const nextRow = Math.max(2, sh.getLastRow() + 1);

    sh.getRange(nextRow, startCol, 1, REQUEST_SUPPLY_HEADERS.length).setValues([[
      user.nama,
      noReservasi,
      tanggal,
      jam,
      requestSupply,
      unit,
      pengirimanReguler,
      keteranganTambahan
    ]]);

    sh.getRange(nextRow, 4).setNumberFormat("dd/MM/yyyy");
    sh.getRange(nextRow, 5).setNumberFormat("@");

    SpreadsheetApp.flush();

    logActivity(user.userId, "REQUEST SUPPLY", "Request Supply berhasil dikirim. No Reservasi: " + noReservasi);
    const requestNotice = "Request Supply baru dari " + user.nama + " | No Reservasi: " + noReservasi;
    notifyAdmins_("Request Supply Baru", requestNotice);
    createNotification_(user.userId, "Request Supply Terkirim", "Pengajuan No Reservasi " + noReservasi + " berhasil diterima sistem.");

    return response(true, "Request Supply berhasil dikirim.", {
      nama: user.nama,
      noReservasi: noReservasi,
      tanggal: Utilities.formatDate(tanggal, Session.getScriptTimeZone(), "dd/MM/yyyy"),
      jam: jam,
      row: nextRow
    });

  } catch (err) {
    return response(false, err.message);
  } finally {
    if (lock.hasLock()) lock.releaseLock();
  }
}

/****************************************************
 * FILTER RSV BERDASARKAN REQUEST PLAN
 ****************************************************/

function getOwnedReservasiSet_(user) {
  const sh = getRequestSupplySheet_();
  const lastRow = sh.getLastRow();
  const owned = {};

  if (lastRow < 2) return owned;

  const values = sh.getRange(
    2, REQUEST_SUPPLY_CONFIG.START_COLUMN, lastRow - 1, 2
  ).getDisplayValues();

  const currentUserName = normalizeUserName_(user.nama);

  values.forEach(function(row) {
    const reqBy = normalizeUserName_(row[0]);
    const noReservasi = normalizeReservasi_(row[1]);

    if (noReservasi && reqBy === currentUserName) {
      owned[noReservasi] = true;
    }
  });

  return owned;
}

/****************************************************
 * MONITORING REQUEST
 *
 * Sheet: MONITORING
 * Kolom: No Reservasi, Req By, Status 2
 *
 * USER-PAMA:
 * Hanya melihat order miliknya sendiri.
 *
 * ADMIN:
 * Melihat seluruh USER-PAMA aktif dan rekap
 * jumlah order per user.
 ****************************************************/

/****************************************************
 * MONITORING REQUEST - A / P / T / U
 * A = REQUEST MASUK | P = PROSES | T = STATUS | U = KET
 * Header Req By dan No Reservasi dipakai untuk hak akses.
 ****************************************************/
function getMyStatusMonitoring(token) {
  try {
    const user = getActiveUser(token);
    if (!user) return response(false, "Sesi login tidak valid. Silakan login kembali.");

    // Otorisasi backend mengikuti daftar menu resmi.
    // USER-PAMA tidak memiliki akses MONITORING_REQUEST.
    if (!requireRpsMenuAccess_(user, "MONITORING_REQUEST")) {
      return response(false, "Role Anda tidak memiliki akses Monitoring Request.");
    }
    const ss = SpreadsheetApp.openById(MONITORING_CONFIG.SPREADSHEET_ID);
    const sh = ss.getSheetByName(MONITORING_CONFIG.SHEET_NAME);
    if (!sh) return response(false, "Sheet MONITORING tidak ditemukan.");

    const lastRow = sh.getLastRow();
    const lastCol = Math.max(sh.getLastColumn(), 21);
    const summary = {total: 0, proses: 0, status: 0, ket: 0};

    if (lastRow <= MONITORING_CONFIG.HEADER_ROW) {
      return response(true, "Belum ada data Monitoring.", {
        nama: user.nama, role: user.role,
        accessScope: "ALL_RSV",
        countUnit: "UNIQUE_RSV", summary: summary,
        totalRequest: 0, totalRsv: 0, statuses: [], users: [], rows: []
      });
    }

    const data = sh.getRange(
      MONITORING_CONFIG.HEADER_ROW, 1,
      lastRow - MONITORING_CONFIG.HEADER_ROW + 1, lastCol
    ).getDisplayValues();

    const headers = data[0].map(normalizeMonitoringText_);
    const colReservasi = headers.indexOf("NO RESERVASI");
    const colReqBy = headers.indexOf("REQ BY");

    if (colReservasi < 0) return response(false, "Header No Reservasi tidak ditemukan.");
    if (colReqBy < 0) return response(false, "Header Req By tidak ditemukan.");

    const groups = Object.create(null);
    const statusCounts = Object.create(null);
    const userCounts = Object.create(null);

    // Gabungkan seluruh baris material dengan RSV yang sama.
    // ADMIN: semua nama/RSV. USER-PAMA: hanya Req By sesuai nama login.
    for (let i = 1; i < data.length; i++) {
      const r = data[i];
      const requestMasuk = String(r[0] || "").trim(); // A
      const reservasi = String(r[colReservasi] || "").trim();
      const reqByRaw = String(r[colReqBy] || "").trim();
      const reqByName = normalizeUserName_(reqByRaw);

      // Tanpa nomor RSV tidak dapat dihitung sebagai satu RSV.
      if (!reservasi || !requestMasuk) continue;


      const rsvKey = normalizeReservasi_(reservasi);
      if (!rsvKey) continue;

      if (!groups[rsvKey]) {
        groups[rsvKey] = {
          noReservasi: reservasi,
          reqByNames: Object.create(null),
          requestMasuk: [],
          proses: [],
          status: [],
          ket: [],
          materialRows: 0
        };
      }

      const g = groups[rsvKey];
      g.materialRows++;
      if (reqByRaw) g.reqByNames[reqByName] = reqByRaw;
      if (requestMasuk && g.requestMasuk.indexOf(requestMasuk) < 0) g.requestMasuk.push(requestMasuk);

      const proses = String(r[15] || "").trim(); // P
      const status = String(r[19] || "").trim(); // T
      const ket = String(r[20] || "").trim();    // U

      if (proses && g.proses.indexOf(proses) < 0) g.proses.push(proses);
      if (status && g.status.indexOf(status) < 0) g.status.push(status);
      if (ket && g.ket.indexOf(ket) < 0) g.ket.push(ket);
    }

    const rows = Object.keys(groups).map(function(key) {
      const g = groups[key];
      const ownerNames = Object.keys(g.reqByNames).map(function(n) { return g.reqByNames[n]; });
      const row = {
        noReservasi: g.noReservasi,
        reqBy: ownerNames.join(", "),
        requestMasuk: g.requestMasuk.join(" | "),
        proses: g.proses.join(" | "),
        status: g.status.join(" | "),
        ket: g.ket.join(" | "),
        jumlahBarisMaterial: g.materialRows
      };

      // Setiap RSV hanya dihitung satu kali pada setiap kartu.
      summary.total++;
      if (g.proses.length) summary.proses++;
      if (g.status.length) {
        summary.status++;
        g.status.forEach(function(s) {
          const k = normalizeMonitoringText_(s);
          statusCounts[k] = statusCounts[k] || {status: s, jumlah: 0};
          // Status yang sama pada banyak baris material dalam satu RSV dihitung sekali.
          if (!statusCounts[k]._rsv) statusCounts[k]._rsv = Object.create(null);
          if (!statusCounts[k]._rsv[key]) {
            statusCounts[k]._rsv[key] = true;
            statusCounts[k].jumlah++;
          }
        });
      }
      if (g.ket.length) summary.ket++;

      ownerNames.forEach(function(nama) {
        const ownerKey = normalizeUserName_(nama);
        if (!userCounts[ownerKey]) userCounts[ownerKey] = {nama: nama, totalRequest: 0, _rsv: Object.create(null)};
        if (!userCounts[ownerKey]._rsv[key]) {
          userCounts[ownerKey]._rsv[key] = true;
          userCounts[ownerKey].totalRequest++;
        }
      });

      return row;
    });

    const users = Object.keys(userCounts).map(function(k) {
      return {nama: userCounts[k].nama, totalRequest: userCounts[k].totalRequest};
    });
    users.sort(function(a, b) { return a.nama.localeCompare(b.nama); });

    const statuses = Object.keys(statusCounts).map(function(k) {
      return {status: statusCounts[k].status, jumlah: statusCounts[k].jumlah};
    });

    return response(true, "Monitoring Request berhasil dimuat. Setiap RSV dihitung satu kali.", {
      nama: user.nama,
      role: user.role,
      accessScope: "ALL_RSV",
      countUnit: "UNIQUE_RSV",
      summary: summary,
      totalRequest: summary.total,
      totalRsv: summary.total,
      totalUserTerdata: users.length,
      statuses: statuses,
      users: users,
      rows: rows
    });
  } catch (err) {
    console.error("getMyStatusMonitoring error: " + (err.stack || err.message));
    return response(false, "Gagal memuat Monitoring Request: " + err.message);
  }
}

/****************************************************
 * LIVE NOTIFICATION MONITORING REQUEST
 * Snapshot berada di database aplikasi. Data sheet sumber
 * MONITORING tidak diubah dan tidak dihapus.
 ****************************************************/
function ensureMonitoringSnapshot_() {
  const ss=db();
  let sh=ss.getSheetByName("MONITORING_SNAPSHOT");
  if (!sh) {
    sh=ss.insertSheet("MONITORING_SNAPSHOT");
    sh.getRange(1,1,1,6).setValues([["REQUEST_KEY","FINGERPRINT","REQ_BY","NO_RESERVASI","UPDATED_AT","LAST_EVENT"]]);
    sh.setFrozenRows(1);
  }
  return sh;
}

function notifyMonitoringOwner_(reqByValue, title, message) {
  const targetName = normalizeUserName_(reqByValue);
  const targetNrp = normalizeNRP(reqByValue).toUpperCase();
  if (!targetName && !targetNrp) return 0;

  const users = sheet("USERS").getDataRange().getValues();
  let sent = 0;
  for (let i = 1; i < users.length; i++) {
    const userId = String(users[i][0] || "").trim();
    const userNrp = normalizeNRP(users[i][1]).toUpperCase();
    const userName = normalizeUserName_(users[i][2]);
    const role = normalizeMonitoringText_(users[i][6]);
    const status = normalizeMonitoringText_(users[i][7]);

    const ownerMatches =
      (targetName && userName === targetName) ||
      (targetNrp && userNrp === targetNrp);

    if (userId && ownerMatches && role === "USER PAMA" && status === "ACTIVE") {
      createNotification_(userId, title, message);
      sent++;
    }
  }
  return sent;
}

function ensureMonitoringEventLog_() {
  const ss = db();
  let sh = ss.getSheetByName("MONITORING_NOTIFICATION_EVENTS");
  if (!sh) {
    sh = ss.insertSheet("MONITORING_NOTIFICATION_EVENTS");
    sh.getRange(1, 1, 1, 7).setValues([[
      "EVENT_KEY", "REQUEST_KEY", "STAGE", "EVENT_VALUE",
      "REQ_BY", "NO_RESERVASI", "CREATED_AT"
    ]]);
    sh.setFrozenRows(1);
  }
  return sh;
}

function syncMonitoringNotifications(token) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) {
    return response(true, "Sinkronisasi monitoring sedang berjalan.", {
      checked: 0, notified: 0
    });
  }

  try {
    const user = getActiveUser(token);
    if (!user) return response(false, "Sesi login tidak valid. Silakan login kembali.");

    // Sinkronisasi notifikasi Monitoring hanya untuk role yang memiliki
    // akses menu MONITORING_REQUEST. USER-PAMA tidak termasuk.
    if (!requireRpsMenuAccess_(user, "MONITORING_REQUEST")) {
      return response(false, "Role Anda tidak memiliki akses Monitoring Request.");
    }

    const source = SpreadsheetApp.openById(MONITORING_CONFIG.SPREADSHEET_ID)
      .getSheetByName(MONITORING_CONFIG.SHEET_NAME);
    if (!source) return response(false, "Sheet MONITORING tidak ditemukan.");

    const lastRow = source.getLastRow();
    if (lastRow <= MONITORING_CONFIG.HEADER_ROW) {
      return response(true, "Belum ada data untuk disinkronkan.", {
        checked: 0, notified: 0
      });
    }

    // Pastikan kolom V ikut terbaca.
    const lastCol = Math.max(source.getLastColumn(), 22);
    const values = source.getRange(
      MONITORING_CONFIG.HEADER_ROW, 1,
      lastRow - MONITORING_CONFIG.HEADER_ROW + 1, lastCol
    ).getDisplayValues();

    const headers = values[0].map(normalizeMonitoringText_);
    const colReservasi = headers.indexOf("NO RESERVASI");
    const colReqBy = headers.indexOf("REQ BY");
    if (colReservasi < 0 || colReqBy < 0) {
      return response(false,
        "Header Req By atau No Reservasi tidak ditemukan pada sheet MONITORING.");
    }

    const eventSheet = ensureMonitoringEventLog_();
    const eventLastRow = eventSheet.getLastRow();
    const oldEvents = eventLastRow > 1
      ? eventSheet.getRange(2, 1, eventLastRow - 1, 7).getDisplayValues()
      : [];

    const knownEvents = Object.create(null);
    let initialized = false;
    oldEvents.forEach(function(r) {
      const key = String(r[0] || "");
      if (key === "__MONITORING_EVENT_LOG_INIT__") initialized = true;
      else if (key) knownEvents[key] = true;
    });

    // Bentuk satu kumpulan per pemilik + RSV + tanggal Request Masuk (kolom V).
    const requests = Object.create(null);
    let checked = 0;

    for (let i = 1; i < values.length; i++) {
      const row = values[i];
      const requestMasuk = String(row[0] || "").trim(); // A: tanda RSV masuk
      const prosesQ = String(row[16] || "").trim();     // Q: keterangan proses
      const siapT = String(row[19] || "").trim();       // T: keterangan siap
      const reqBy = String(row[colReqBy] || "").trim();
      const reservasi = String(row[colReservasi] || "").trim();
      const requestDate = String(row[21] || "").trim(); // V: tanggal Request Masuk

      if (!requestMasuk || !reqBy || !reservasi || !requestDate) continue;

      checked++;
      const ownerKey = normalizeUserName_(reqBy);
      const rsvKey = normalizeReservasi_(reservasi);
      const dateKey = String(requestDate).trim().toUpperCase().replace(/\s+/g, " ");
      const requestKey = ownerKey + "|" + rsvKey + "|" + dateKey;

      if (!requests[requestKey]) {
        requests[requestKey] = {
          requestKey: requestKey,
          reqBy: reqBy,
          reservasi: reservasi,
          requestDate: requestDate,
          hasRequest: false,
          qValues: Object.create(null),
          tValues: Object.create(null)
        };
      }

      const item = requests[requestKey];
      item.hasRequest = true;
      if (prosesQ) item.qValues[prosesQ] = true;
      if (siapT) item.tValues[siapT] = true;
    }

    // Pada sinkronisasi pertama, simpan baseline data yang sudah ada.
    // Ini mencegah notifikasi massal untuk RSV lama setelah script diperbarui.
    const pending = [];
    Object.keys(requests).forEach(function(requestKey) {
      const item = requests[requestKey];
      const events = [];

      if (item.hasRequest) {
        events.push({
          stage: "A",
          title: "RSV MASUK",
          value: "Request baru masuk."
        });
      }

      Object.keys(item.qValues).forEach(function(value) {
        events.push({
          stage: "Q",
          title: "RSV DIPROSES",
          value: value
        });
      });

      Object.keys(item.tValues).forEach(function(value) {
        events.push({
          stage: "T",
          title: "RSV SUDAH DISIAPKAN",
          value: value
        });
      });

      events.forEach(function(ev) {
        const valueKey = ev.stage === "A"
          ? "REQUEST_IN"
          : normalizeMonitoringText_(ev.value);
        const eventKey = requestKey + "|" + ev.stage + "|" + valueKey;

        if (!initialized) {
          knownEvents[eventKey] = true;
          return;
        }

        if (knownEvents[eventKey]) return;

        pending.push({
          eventKey: eventKey,
          requestKey: requestKey,
          reqBy: item.reqBy,
          reservasi: item.reservasi,
          requestDate: item.requestDate,
          title: ev.title,
          stage: ev.stage,
          value: ev.value
        });

        // Cegah duplikasi bila ada beberapa baris material dengan nilai sama.
        knownEvents[eventKey] = true;
      });
    });

    if (!initialized) {
      const baselineRows = [];
      Object.keys(knownEvents).forEach(function(eventKey) {
        const parts = eventKey.split("|");
        baselineRows.push([
          eventKey,
          parts.slice(0, 3).join("|"),
          parts.length > 3 ? parts[3] : "",
          parts.slice(4).join("|"),
          "", "", now()
        ]);
      });
      baselineRows.push([
        "__MONITORING_EVENT_LOG_INIT__", "", "", "", "", "", now()
      ]);
      if (baselineRows.length) {
        eventSheet.getRange(2, 1, baselineRows.length, 7).setValues(baselineRows);
      }
      return response(true,
        "Baseline notifikasi berhasil dibuat. Data lama tidak dikirim ulang; perubahan baru akan diberitahukan.",
        {checked: checked, notified: 0, initialized: true});
    }

    let notified = 0;
    const newLogRows = [];

    pending.forEach(function(ev) {
      const detail = ev.stage === "A"
        ? "Request baru terdeteksi pada kolom A."
        : ev.value;

      const message =
        "No RSV: " + ev.reservasi +
        "\nRequest Masuk: " + ev.requestDate +
        "\nReq By: " + ev.reqBy +
        "\n\n" + ev.title + ":\n" + detail;

      // Notifikasi dikirim kepada pemilik RSV dan seluruh Admin aktif.
      notifyMonitoringOwner_(ev.reqBy, ev.title, message);
      notifyAdmins_(ev.title, message);
      notified++;

      newLogRows.push([
        ev.eventKey, ev.requestKey, ev.stage, ev.value,
        ev.reqBy, ev.reservasi, now()
      ]);
    });

    // Catat event yang telah diproses agar polling 30 detik tidak mengulangnya.
    if (newLogRows.length) {
      eventSheet.getRange(
        eventSheet.getLastRow() + 1, 1, newLogRows.length, 7
      ).setValues(newLogRows);
    }

    return response(true, "Sinkronisasi notifikasi Monitoring selesai.", {
      checked: checked,
      detectedEvents: pending.length,
      notified: notified
    });

  } catch (err) {
    console.error("syncMonitoringNotifications error: " +
      (err.stack || err.message));
    return response(false, "Gagal sinkronisasi notifikasi: " + err.message);
  } finally {
    lock.releaseLock();
  }
}

/****************************************************
 * DOCUMENT SCAN - CARI FILE GAMBAR DI GOOGLE DRIVE
 ****************************************************/

function normalizeDriveFileName_(name) {
  return String(name || "")
    .trim()
    .replace(/\\/g, "/")
    .split("/").pop()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

/**
 * Cari file gambar berdasarkan path relatif, termasuk seluruh subfolder.
 * Contoh nilai sheet: MONITORING_Images/1819.DOCUMENT SCAN.023010.jpg
 */
function resolveDriveImagePath_(filePath) {
  try {
    const path = String(filePath || "").trim();
    if (!path || !/\.(jpg|jpeg|png|gif|webp|bmp)$/i.test(path)) return "";

    const parts = path.replace(/\\/g, "/").split("/").filter(Boolean);
    const fileName = parts.pop();
    const rootFolderName = parts.length ? parts[0] : "MONITORING_Images";
    if (!fileName) return "";

    const cache = CacheService.getScriptCache();
    const cacheKey = "driveimg_v2_" + hashPassword(path, "UT_PARTS_IMAGE");
    const cached = cache.get(cacheKey);
    if (cached) return cached;

    const expectedName = normalizeDriveFileName_(fileName);
    const roots = DriveApp.getFoldersByName(rootFolderName);
    const queue = [];
    while (roots.hasNext()) queue.push({folder: roots.next(), depth: 0});

    // Cari nama file di folder akar dan seluruh subfolder (maksimum 15 tingkat).
    while (queue.length) {
      const item = queue.shift();
      const folder = item.folder;
      const files = folder.getFiles();
      while (files.hasNext()) {
        const file = files.next();
        if (normalizeDriveFileName_(file.getName()) === expectedName &&
            String(file.getMimeType() || "").indexOf("image/") === 0) {
          const url = "https://drive.google.com/thumbnail?id=" +
            encodeURIComponent(file.getId()) + "&sz=w1200";
          cache.put(cacheKey, url, 21600);
          return url;
        }
      }

      if (item.depth < 15) {
        const children = folder.getFolders();
        while (children.hasNext()) {
          queue.push({folder: children.next(), depth: item.depth + 1});
        }
      }
    }

    console.warn("File gambar tidak ditemukan. Path: " + path);
    return "";
  } catch (err) {
    console.error("Gagal mencari gambar Drive: " + (err.stack || err.message));
    return "";
  }
}

function getCellUrl_(richText, formula, displayValue) {
  let url = "";

  try {
    if (richText) {
      url = richText.getLinkUrl() || "";

      if (!url && richText.getRuns) {
        const runs = richText.getRuns();

        for (let i = 0; i < runs.length; i++) {
          const link = runs[i].getLinkUrl();
          if (link) {            url = link;
            break;
          }
        }
      }
    }
  } catch (err) {
    url = "";
  }

  if (!url && formula) {
    const match = String(formula).match(/HYPERLINK\s*\(\s*"([^"]+)"/i);
    if (match) url = match[1];
  }

  const textValue = String(displayValue || "").trim();

  if (!url && /^https?:\/\/\S+$/i.test(textValue)) {
    url = textValue;
  }

  if (
    !url &&
    textValue.indexOf("/") !== -1 &&
    /\.(jpg|jpeg|png|gif|webp|bmp)$/i.test(textValue)
  ) {
    url = resolveDriveImagePath_(textValue);
  }

  return url;
}

/****************************************************
 * MESIN PENCARIAN DATA
 ****************************************************/

function searchPartsData_(token, config, keyword, menuKey) {
  try {
    const user = getActiveUser(token);

    if (!user) {
      return response(false, "Sesi login tidak valid. Silakan login kembali.");
    }

    if (user.role === "USER-PAMA" && !user.section) {
      return response(false, "Akun belum mendapatkan section dari Admin.");
    }
    if (menuKey && !requireRpsMenuAccess_(user, menuKey)) {
      return response(false, "Role Anda tidak memiliki akses ke menu ini.");
    }

    const searchText = String(keyword || "").trim();

    if (!searchText) {
      return response(false, "Masukkan kata kunci pencarian.");
    }

    let ownedReservasi = null;

    if (config.ACCESS_RSV && normalizeRpsRole_(user.role) === "USER PAMA") {
      ownedReservasi = getOwnedReservasiSet_(user);
    }

    const ss = SpreadsheetApp.openById(config.SPREADSHEET_ID);
    const sh = findDataSheet_(ss, config.SHEET_NAME);

    if (!sh) {
      return response(
        false,
        "Sheet " + config.SHEET_NAME +
        " tidak ditemukan. Sheet tersedia: " +
        getAvailableSheetNames_(ss)
      );
    }

    const lastRow = sh.getLastRow();

    if (lastRow < 2) {
      return response(true, "Belum ada data.", {
        headers: [],
        rows: [],
        count: 0
      });
    }

    const width = Math.min(
      Number(config.WIDTH || sh.getLastColumn()),
      sh.getMaxColumns()
    );

    if (width < 1) {
      return response(false, "Kolom data tidak tersedia.");
    }

    const headers = sh.getRange(1, 1, 1, width).getDisplayValues()[0];

    if (
      config.SEARCH_COLUMN < 0 ||
      config.SEARCH_COLUMN >= width
    ) {
      return response(false, "Kolom pencarian tidak valid.");
    }

    const results = [];
    const key = searchText.toUpperCase();
    const searchRange = sh.getRange(2, config.SEARCH_COLUMN + 1, lastRow - 1, 1);
    const foundCells = searchRange.createTextFinder(searchText)
      .matchCase(false)
      .matchEntireCell(false)
      .useRegularExpression(false)
      .findAll();
    const docColumns = config.DOCUMENT_COLUMNS || [];
    const hasDocuments = docColumns.length > 0;
    let docStartColumn = 0;
    let docWidth = 0;
    if (hasDocuments) {
      docStartColumn = Math.min.apply(null, docColumns) + 1;
      const docEndColumn = Math.max.apply(null, docColumns) + 1;
      docWidth = docEndColumn - docStartColumn + 1;
    }

    // TextFinder menelusuri hanya kolom kunci. Baris lengkap dan metadata
    // dokumen baru dibaca untuk hasil yang cocok, bukan seluruh sheet per batch.
    foundCells.forEach(function(cell) {
      const rowNumber = cell.getRow();
      const searchValue = String(cell.getDisplayValue() || "").trim();
      if (config.ACCESS_RSV && ownedReservasi !== null) {
        const normalizedRsv = normalizeReservasi_(searchValue);
        if (!ownedReservasi[normalizedRsv]) return;
      }
      const rowValues = sh.getRange(rowNumber, 1, 1, width).getDisplayValues()[0];
      const rowLinks = new Array(width).fill("");
      if (hasDocuments) {
        const documentRange = sh.getRange(rowNumber, docStartColumn, 1, docWidth);
        const richDocuments = documentRange.getRichTextValues()[0];
        const formulaDocuments = documentRange.getFormulas()[0];
        docColumns.forEach(function(c) {
          const documentIndex = c + 1 - docStartColumn;
          if (documentIndex < 0 || documentIndex >= docWidth) return;
          rowLinks[c] = getCellUrl_(
            richDocuments[documentIndex],
            formulaDocuments[documentIndex],
            rowValues[c]
          );
        });
      }
      results.push({values: rowValues, links: rowLinks});
    });

    try {
      logActivity(
        user.userId,
        "DATA SEARCH",
        "Pencarian " + config.SHEET_NAME + ": " + searchText
      );
    } catch (logError) {
      console.error("Gagal mencatat aktivitas: " + logError.message);
    }

    return response(
      true,
      results.length ? "Data ditemukan." : "Data tidak ditemukan.",
      {
        headers: headers,
        rows: results,
        count: results.length
      }
    );

  } catch (err) {
    return response(false, err.message);
  }
}

/****************************************************
 * CEK STOCK
 ****************************************************/


/****************************************************
 * LIMA MENU DATA TAMBAHAN UT PARTS MOBILE
 ****************************************************/
const CUSTOM_MENU_DATA_CONFIG = {
  DOC_BAST_POSTING:{SPREADSHEET_ID:"1pNRYXT72zR8TVWw40r26Ag9p7BDvGD8HzW09cKpE6QU",SHEET_NAME:"Report Supply",SEARCH_HEADER:"Key RSV",OUTPUT_HEADERS:null,DOCUMENT_HEADER:null,ACCESS_RSV:true},
  ARSIP_SCAN_DOC:{SPREADSHEET_ID:"1DAeAP1j5psKhaW2ZpZLJ8eGBtP0fB0but39fFp44R4I",SHEET_NAME:"ARSIP RSV OTOMATIS",SEARCH_HEADER:"NOMOR RSV",OUTPUT_HEADERS:null,DOCUMENT_HEADER:null,ACCESS_RSV:true},
  DOC_SCAN_WHS:{SPREADSHEET_ID:"1pNRYXT72zR8TVWw40r26Ag9p7BDvGD8HzW09cKpE6QU",SHEET_NAME:"MONITORING",SEARCH_HEADER:"No Reservasi",OUTPUT_HEADERS:["DOCUMENT SCAN","DOCUMENT SCAN","DOCUMENT SCAN","DOCUMENT SCAN","DOCUMENT SCAN"],DOCUMENT_HEADER:"DOCUMENT SCAN",ACCESS_RSV:true},
  BAST_FOR_CUSTOMER:{SPREADSHEET_ID:"1pNRYXT72zR8TVWw40r26Ag9p7BDvGD8HzW09cKpE6QU",SHEET_NAME:"MONITORING",SEARCH_HEADER:"Key Reservasi",SEARCH_COLUMN:0,OUTPUT_HEADERS:["Key Reservasi","DOC diterima","Status Doc","PDC Name","Date","Time","Status 2","Status 1","Request Date","Unit","Diterima","Status Supply","Tanggal","STATUS RSV","DOCUMENT SCAN","DOCUMENT SCAN","DOCUMENT SCAN","DOCUMENT SCAN"],DOCUMENT_HEADER:"DOCUMENT SCAN",ACCESS_RSV:false},
  REPORTING_SUPPLY_WHS:{SPREADSHEET_ID:"1kwSpWmBJ3FxCpf3Nn4Sqqg0knfP_2uO0NMgMQWQ20NM",SHEET_NAME:"Recotan WHS New",SEARCH_HEADER:"key",OUTPUT_HEADERS:["key","UNIT","DO","TO","MATERIAL","QTY","TANGGAL DO","TANGGAL KIRIM","PENGIRIM","PLANT","SM","REMARK","NO FILE"],DOCUMENT_HEADER:"NO FILE",ACCESS_RSV:false}
};

function searchCustomMenuData(token, menuKey, keyword) {
  try {
    const user = getActiveUser(token);
    if (!user) return response(false, "Sesi login tidak valid. Silakan login kembali.");
    if (user.role === "USER-PAMA" && !user.section) {
      return response(false, "Akun belum mendapatkan section dari Admin.");
    }

    const normalizedMenuKey = String(menuKey || "").trim().toUpperCase();
    const cfg = CUSTOM_MENU_DATA_CONFIG[normalizedMenuKey];
    if (!cfg) return response(false, "Konfigurasi menu tidak ditemukan.");
    if (!requireRpsMenuAccess_(user, normalizedMenuKey)) return response(false, "Role Anda tidak memiliki akses ke menu ini.");

    const term = String(keyword || "").trim();
    if (!term) return response(false, "Masukkan kata kunci pencarian.");

    const ss = SpreadsheetApp.openById(cfg.SPREADSHEET_ID);
    const sh = findDataSheet_(ss, cfg.SHEET_NAME);
    if (!sh) {
      return response(false, "Sheet " + cfg.SHEET_NAME + " tidak ditemukan. Sheet tersedia: " + getAvailableSheetNames_(ss));
    }

    const lastRow = sh.getLastRow();
    const lastCol = sh.getLastColumn();
    if (lastRow < 2 || lastCol < 1) {
      return response(true, "Belum ada data.", {headers: [], rows: [], count: 0, documentColumns: []});
    }

    const sourceHeaders = sh.getRange(1, 1, 1, lastCol).getDisplayValues()[0];
    const indexOfHeader = function(name, occurrence) {
      let seen = 0;
      for (let i = 0; i < sourceHeaders.length; i++) {
        if (String(sourceHeaders[i] || "").trim().toUpperCase() === String(name || "").trim().toUpperCase()) {
          if (seen === (occurrence || 0)) return i;
          seen++;
        }
      }
      return -1;
    };

    // BAST FOR CUSTOMER secara khusus mencari KEY pada kolom A.
    const searchIndex = Number.isInteger(cfg.SEARCH_COLUMN) ? cfg.SEARCH_COLUMN : indexOfHeader(cfg.SEARCH_HEADER, 0);
    if (searchIndex < 0 || searchIndex >= lastCol) {
      return response(false, "Kolom pencarian '" + cfg.SEARCH_HEADER + "' tidak tersedia.");
    }

    let owned = null;
    if (cfg.ACCESS_RSV && normalizeRpsRole_(user.role) === "USER PAMA") owned = getOwnedReservasiSet_(user);

    const headers = cfg.OUTPUT_HEADERS || sourceHeaders;
    const occurrences = {};
    const sourceIndexes = [];
    headers.forEach(function(header) {
      const key = String(header || "").trim().toUpperCase();
      const occurrence = occurrences[key] || 0;
      if (normalizedMenuKey === "BAST_FOR_CUSTOMER" && key === "KEY RESERVASI") { sourceIndexes.push(0); }
      else if (normalizedMenuKey === "BAST_FOR_CUSTOMER" && key === "DOCUMENT SCAN") {
        const bastScanSourceColumns = [27, 28, 29, 31]; // AB, AC, AD, AF
        sourceIndexes.push(bastScanSourceColumns[occurrence] === undefined ? -1 : bastScanSourceColumns[occurrence]);
      } else { sourceIndexes.push(indexOfHeader(header, occurrence)); }
      occurrences[key] = occurrence + 1;
    });
    const missing = headers.filter(function(header, i) { return sourceIndexes[i] < 0; });
    if (missing.length) return response(false, "Header kolom tidak ditemukan: " + missing.join(", "));

    const documentColumns = [];
    headers.forEach(function(header, i) {
      if (cfg.DOCUMENT_HEADER && String(header).trim().toUpperCase() === cfg.DOCUMENT_HEADER.toUpperCase()) {
        documentColumns.push(i);
      } else if (!cfg.DOCUMENT_HEADER && /DOCUMENT|SCAN|FILE|DOC/i.test(String(header || ""))) {
        documentColumns.push(i);
      }
    });

    // Pencarian BAST dioptimalkan untuk satu Key Reservasi:
    // 1) cari kecocokan penuh pada kolom A;
    // 2) baca hanya baris yang ditemukan, bukan seluruh MONITORING;
    // 3) baca rich-text/link foto hanya pada baris hasil.
    // Menu lain tetap memakai alur pencarian lama agar tidak berubah.
    const isBastSearch = normalizedMenuKey === "BAST_FOR_CUSTOMER";
    const searchRange = sh.getRange(2, searchIndex + 1, lastRow - 1, 1);
    let finder = searchRange.createTextFinder(term)
      .matchCase(false)
      .matchEntireCell(isBastSearch)
      .useRegularExpression(false);
    let foundCells = finder.findAll();

    const rows = [];
    let minDocCol = 0;
    let maxDocCol = -1;
    if (documentColumns.length) {
      const sourceDocIndexes = documentColumns.map(function(outputIndex) { return sourceIndexes[outputIndex]; });
      minDocCol = Math.min.apply(null, sourceDocIndexes) + 1;
      maxDocCol = Math.max.apply(null, sourceDocIndexes) + 1;
    }

    if (isBastSearch) {
      foundCells.forEach(function(cell) {
        const rowNumber = cell.getRow();
        const searchValue = String(cell.getDisplayValue() || "").trim();
        if (owned !== null && !owned[normalizeReservasi_(searchValue)]) return;

        // Hanya satu baris yang dibaca untuk setiap Key Reservasi yang cocok.
        const sourceRow = sh.getRange(rowNumber, 1, 1, lastCol).getDisplayValues()[0];
        const values = sourceIndexes.map(function(index) { return sourceRow[index]; });
        const links = new Array(headers.length).fill("");
        if (documentColumns.length) {
          const docWidth = maxDocCol - minDocCol + 1;
          const docRange = sh.getRange(rowNumber, minDocCol, 1, docWidth);
          const richDocs = docRange.getRichTextValues()[0];
          const formulaDocs = docRange.getFormulas()[0];
          documentColumns.forEach(function(outputIndex) {
            const sourceIndex = sourceIndexes[outputIndex];
            const docOffset = sourceIndex + 1 - minDocCol;
            links[outputIndex] = getCellUrl_(richDocs[docOffset], formulaDocs[docOffset], sourceRow[sourceIndex]);
          });
        }
        rows.push({values: values, links: links});
      });
    } else {
      // Alur lama dipertahankan untuk menu selain BAST.
      const allRows = sh.getRange(2, 1, lastRow - 1, lastCol).getDisplayValues();
      let richDocsAll = [];
      let formulaDocsAll = [];
      if (documentColumns.length) {
        const docRangeAll = sh.getRange(2, minDocCol, lastRow - 1, maxDocCol - minDocCol + 1);
        richDocsAll = docRangeAll.getRichTextValues();
        formulaDocsAll = docRangeAll.getFormulas();
      }
      foundCells.forEach(function(cell) {
        const rowNumber = cell.getRow();
        const rowOffset = rowNumber - 2;
        const searchValue = String(cell.getDisplayValue() || "").trim();
        if (owned !== null && !owned[normalizeReservasi_(searchValue)]) return;
        const sourceRow = allRows[rowOffset];
        const values = sourceIndexes.map(function(index) { return sourceRow[index]; });
        const links = new Array(headers.length).fill("");
        if (documentColumns.length) {
          documentColumns.forEach(function(outputIndex) {
            const sourceIndex = sourceIndexes[outputIndex];
            const docOffset = sourceIndex + 1 - minDocCol;
            links[outputIndex] = getCellUrl_(richDocsAll[rowOffset][docOffset], formulaDocsAll[rowOffset][docOffset], sourceRow[sourceIndex]);
          });
        }
        rows.push({values: values, links: links});
      });
    }

    try {
      logActivity(user.userId, "DATA SEARCH", "Pencarian " + menuKey + ": " + term);
    } catch (logError) {
      console.error("Gagal mencatat aktivitas pencarian: " + logError.message);
    }

    let status2Options = [];
    if (normalizedMenuKey === "BAST_FOR_CUSTOMER") {
      const status2Index = indexOfHeader("Status 2", 0);
      if (status2Index >= 0 && lastRow >= 2) {
        status2Options = getBastStatus2OptionsCached_(sh, status2Index, lastRow);
      }
    }

    return response(true, rows.length ? "Data ditemukan." : "Data tidak ditemukan.", {
      headers: headers,
      rows: rows,
      count: rows.length,
      documentColumns: documentColumns,
      status2Options: status2Options
    });
  } catch (err) {
    console.error("searchCustomMenuData error: " + (err.stack || err.message));
    return response(false, err.message || String(err));
  }
}




/****************************************************
 * BAST CUSTOMER - SCAN FOTO 1-5
 * Foto disimpan di Google Drive; setiap slot mengganti
 * hanya kolom DOCUMENT SCAN yang dipilih.
 ****************************************************/
var BAST_SCAN_CONFIG_ = {
  FOLDER_NAME: "UT PARTS MOBILE - BAST CUSTOMER SCAN FOTO",
  FOLDER_PROPERTY: "UT_PARTS_BAST_SCAN_FOLDER_ID",
  MAX_PHOTO_BYTES: 10 * 1024 * 1024
};

function getBastScanFolder_() {
  var props = PropertiesService.getScriptProperties();
  var savedId = props.getProperty(BAST_SCAN_CONFIG_.FOLDER_PROPERTY);
  if (savedId) {
    try { return DriveApp.getFolderById(savedId); }
    catch (e) { props.deleteProperty(BAST_SCAN_CONFIG_.FOLDER_PROPERTY); }
  }
  var folders = DriveApp.getFoldersByName(BAST_SCAN_CONFIG_.FOLDER_NAME);
  var folder = folders.hasNext() ? folders.next() : DriveApp.createFolder(BAST_SCAN_CONFIG_.FOLDER_NAME);
  props.setProperty(BAST_SCAN_CONFIG_.FOLDER_PROPERTY, folder.getId());
  return folder;
}

/** Folder sementara untuk menerima potongan foto BAST dari GitHub Pages. */
function getBastPhotoTempFolder_() {
  var parent = getBastScanFolder_();
  var folders = parent.getFoldersByName("TEMP_UPLOAD_CHUNKS");
  return folders.hasNext() ? folders.next() : parent.createFolder("TEMP_UPLOAD_CHUNKS");
}

/** Menerima satu potongan Base64 melalui POST (bukan URL JSONP). */
function receiveBastPhotoChunk_(data) {
  var token = String(data.token || "");
  var user = getActiveUser(token);
  if (!user) return response(false, "Sesi login tidak valid. Silakan login kembali.");
  if (!requireRpsMenuAccess_(user, "BAST_FOR_CUSTOMER")) return response(false, "Akses BAST for Customer tidak diizinkan.");
  var uploadId = String(data.uploadId || "");
  var index = Number(data.chunkIndex);
  var total = Number(data.totalChunks);
  var chunk = String(data.chunk || "");
  if (!/^[a-zA-Z0-9_-]{12,80}$/.test(uploadId)) return response(false, "ID upload tidak valid.");
  if (!Number.isInteger(index) || !Number.isInteger(total) || total < 1 || total > 120 || index < 0 || index >= total) return response(false, "Urutan potongan foto tidak valid.");
  if (!chunk || chunk.length > 850000 || !/^[A-Za-z0-9+/=]+$/.test(chunk)) return response(false, "Potongan foto tidak valid.");
  var folder = getBastPhotoTempFolder_();
  var name = uploadId + "_" + ("000" + index).slice(-3) + ".txt";
  var old = folder.getFilesByName(name);
  while (old.hasNext()) old.next().setTrashed(true);
  folder.createFile(name, chunk, MimeType.PLAIN_TEXT);
  return response(true, "Potongan " + (index + 1) + "/" + total + " diterima.");
}

/** Menyatukan semua potongan, menyimpan foto final, dan memperbarui kolom DOCUMENT SCAN. */
function finalizeBastPhotoUpload_(data) {
  var token = String(data.token || "");
  var user = getActiveUser(token);
  if (!user) return response(false, "Sesi login tidak valid. Silakan login kembali.");
  if (!requireRpsMenuAccess_(user, "BAST_FOR_CUSTOMER")) return response(false, "Akses BAST for Customer tidak diizinkan.");
  var uploadId = String(data.uploadId || "");
  var key = String(data.keyReservasi || "").trim();
  var slot = Number(data.scanSlot);
  var total = Number(data.totalChunks);
  var cache = CacheService.getScriptCache();
  var statusKey = "BAST_PHOTO_STATUS_" + uploadId;
  try {
    if (!/^[a-zA-Z0-9_-]{12,80}$/.test(uploadId)) throw new Error("ID upload tidak valid.");
    if (!key) throw new Error("Key Reservasi wajib diisi.");
    if (!Number.isInteger(slot) || slot < 1 || slot > 4) throw new Error("Slot foto tidak valid.");
    if (!Number.isInteger(total) || total < 1 || total > 120) throw new Error("Jumlah potongan foto tidak valid.");

    var folder = getBastPhotoTempFolder_();
    var chunks = new Array(total);

    // Tunggu file potongan benar-benar terlihat di Drive sebelum digabungkan.
    // POST no-cors dapat selesai di sisi browser sebelum file Drive langsung terbaca.
    var missing = [];
    var maxChecks = 10;
    for (var check = 0; check < maxChecks; check++) {
      missing = [];
      for (var i = 0; i < total; i++) {
        var chunkName = uploadId + "_" + ("000" + i).slice(-3) + ".txt";
        var chunkFiles = folder.getFilesByName(chunkName);
        if (chunkFiles.hasNext()) chunks[i] = chunkFiles.next();
        else missing.push(i + 1);
      }
      if (!missing.length) break;
      if (check < maxChecks - 1) Utilities.sleep(400);
    }
    if (missing.length) {
      throw new Error("Potongan foto belum lengkap setelah menunggu Drive (bagian " + missing.join(", ") + "). Silakan ulangi simpan foto Slot " + slot + ".");
    }

    var base64 = "";
    for (var j = 0; j < total; j++) base64 += chunks[j].getBlob().getDataAsString("UTF-8");
    if (base64.length > 14 * 1024 * 1024) throw new Error("Ukuran foto maksimal 10 MB.");
    var bytes = Utilities.base64Decode(base64);
    if (bytes.length > BAST_SCAN_CONFIG_.MAX_PHOTO_BYTES) throw new Error("Ukuran foto maksimal 10 MB.");

    var cfg = CUSTOM_MENU_DATA_CONFIG.BAST_FOR_CUSTOMER;
    var sh = findDataSheet_(SpreadsheetApp.openById(cfg.SPREADSHEET_ID), cfg.SHEET_NAME);
    if (!sh) throw new Error("Sheet MONITORING tidak ditemukan.");
    var scanCols = [28, 29, 30, 32]; // AB, AC, AD, AF
    var found = sh.getRange(2, 1, Math.max(sh.getLastRow() - 1, 1), 1).createTextFinder(key).matchCase(false).matchEntireCell(true).useRegularExpression(false).findNext();
    if (!found) throw new Error("Key Reservasi " + key + " tidak ditemukan.");

    var safeKey = key.replace(/[^a-zA-Z0-9_-]/g, "_");
    var blob = Utilities.newBlob(bytes, "image/jpeg", "BAST_" + safeKey + "_SCAN_FOTO_" + slot + "_" + new Date().getTime() + ".jpg");
    var file = getBastScanFolder_().createFile(blob);
    var targetCell = sh.getRange(found.getRow(), scanCols[slot - 1]);
    targetCell.setValue(file.getUrl());
    SpreadsheetApp.flush();
    if (String(targetCell.getValue() || "") !== file.getUrl()) {
      throw new Error("Foto sudah masuk Drive, tetapi pencatatan URL pada MONITORING gagal. Silakan ulangi simpan Slot " + slot + ".");
    }
    try { logActivity(user.userId, "BAST CUSTOMER SCAN FOTO", "Upload/ganti SCAN FOTO " + slot + " untuk " + key); } catch (logErr) {}
    var result = response(true, "Foto Slot " + slot + " berhasil disimpan ke Drive dan tercatat pada MONITORING.", {slot: slot, url: file.getUrl(), fileId: file.getId(), row: found.getRow()});
    cache.put(statusKey, JSON.stringify(result), 21600);
    chunks.forEach(function(cf) { try { cf.setTrashed(true); } catch (delErr) {} });
    return result;
  } catch (err) {
    var failed = response(false, err.message || String(err));
    cache.put(statusKey, JSON.stringify(failed), 21600);
    return failed;
  }
}

/** Status hasil upload agar klien dapat mengambil hasil POST yang bersifat no-cors. */
function getBastPhotoUploadStatus(token, uploadId) {
  var user = getActiveUser(token);
  if (!user) return response(false, "Sesi login tidak valid. Silakan login kembali.");
  if (!requireRpsMenuAccess_(user, "BAST_FOR_CUSTOMER")) return response(false, "Akses BAST for Customer tidak diizinkan.");
  var id = String(uploadId || "");
  if (!/^[a-zA-Z0-9_-]{12,80}$/.test(id)) return response(false, "ID upload tidak valid.");
  var saved = CacheService.getScriptCache().get("BAST_PHOTO_STATUS_" + id);
  return saved ? JSON.parse(saved) : response(false, "Upload belum selesai diproses. Silakan coba kembali.");
}

/** Upload/ganti foto pada satu slot BAST Customer. */
function saveBastCustomerScanPhoto(token, keyReservasi, scanSlot, dataUrl, originalName) {
  var lock = LockService.getScriptLock();
  try {
    var user = getActiveUser(token);
    if (!user) return response(false, "Sesi login tidak valid. Silakan login kembali.");
    if (!requireRpsMenuAccess_(user, "BAST_FOR_CUSTOMER")) return response(false, "Akses BAST for Customer tidak diizinkan.");
    var key = String(keyReservasi || "").trim();
    var slot = Number(scanSlot);
    if (!key) return response(false, "Key Reservasi wajib diisi.");
    if (!Number.isInteger(slot) || slot < 1 || slot > 4) return response(false, "Slot foto tidak valid.");
    var input = String(dataUrl || "").trim();
    var match = input.match(/^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/i);
    if (!match) return response(false, "File harus berupa foto JPG, PNG, atau WEBP.");
    if (match[2].length > 14 * 1024 * 1024) return response(false, "Ukuran foto maksimal 10 MB.");
    var bytes = Utilities.base64Decode(match[2]);
    if (bytes.length > BAST_SCAN_CONFIG_.MAX_PHOTO_BYTES) return response(false, "Ukuran foto maksimal 10 MB.");
    if (!lock.tryLock(15000)) return response(false, "Data sedang diproses. Coba kembali.");

    var cfg = CUSTOM_MENU_DATA_CONFIG.BAST_FOR_CUSTOMER;
    var sh = findDataSheet_(SpreadsheetApp.openById(cfg.SPREADSHEET_ID), cfg.SHEET_NAME);
    if (!sh) return response(false, "Sheet MONITORING tidak ditemukan.");
    var scanCols = [28, 29, 30, 32]; // AB, AC, AD, AF
    var found = sh.getRange(2, 1, Math.max(sh.getLastRow() - 1, 1), 1)
      .createTextFinder(key).matchCase(false).matchEntireCell(true).useRegularExpression(false).findNext();
    if (!found) return response(false, "Key Reservasi " + key + " tidak ditemukan.");

    var mime = "image/" + (match[1].toLowerCase() === "jpg" ? "jpeg" : match[1].toLowerCase());
    var ext = mime === "image/jpeg" ? "jpg" : (mime === "image/png" ? "png" : "webp");
    var safeKey = key.replace(/[^a-zA-Z0-9_-]/g, "_");
    var blob = Utilities.newBlob(bytes, mime, "BAST_" + safeKey + "_SCAN_FOTO_" + slot + "_" + new Date().getTime() + "." + ext);
    var file = getBastScanFolder_().createFile(blob);
    // Jangan hapus foto lama: histori tetap tersimpan di Drive.
    sh.getRange(found.getRow(), scanCols[slot - 1]).setValue(file.getUrl());
    try { logActivity(user.userId, "BAST CUSTOMER SCAN FOTO", "Upload/ganti SCAN FOTO " + slot + " untuk " + key); } catch (e) {}
    return response(true, "SCAN FOTO " + slot + " berhasil disimpan.", {slot: slot, url: file.getUrl(), fileId: file.getId()});
  } catch (err) {
    console.error("saveBastCustomerScanPhoto error: " + (err.stack || err.message));
    return response(false, err.message || String(err));
  } finally {
    try { lock.releaseLock(); } catch (e) {}
  }
}

/**
 * Kompatibilitas BAST:
 * - Apps Script memanggil fungsi ini melalui google.script.run.
 * - GitHub Pages memakai bridge.js yang menangani nama fungsi ini
 *   dengan upload bertahap melalui doPost.
 * Foto disimpan satu per satu agar tidak dikirim sebagai payload JSONP.
 */
function uploadBastCustomerScanPhotoChunks(token, keyReservasi, scanSlot, dataUrl, originalName) {
  return saveBastCustomerScanPhoto(token, keyReservasi, scanSlot, dataUrl, originalName);
}

/** Endpoint satu-kali-kirim untuk foto BAST: menghindari pembuatan banyak file potongan di Drive. */
function saveBastCustomerScanPhotoPost_(data) {
  var uploadId = String(data.uploadId || "");
  if (!/^[a-zA-Z0-9_-]{12,80}$/.test(uploadId)) {
    return response(false, "ID upload foto tidak valid.");
  }
  var cache = CacheService.getScriptCache();
  var statusKey = "BAST_PHOTO_STATUS_" + uploadId;
  try {
    var result = saveBastCustomerScanPhoto(
      data.token,
      data.keyReservasi,
      data.scanSlot,
      data.dataUrl,
      data.originalName || ""
    );
    cache.put(statusKey, JSON.stringify(result), 21600);
    return response(true, "Permintaan foto diterima dan diproses.");
  } catch (err) {
    var failed = response(false, err.message || String(err));
    cache.put(statusKey, JSON.stringify(failed), 21600);
    return failed;
  }
}

/** Simpan BAST Customer beserta seluruh foto dalam satu aksi simpan. */
function saveBastCustomerData(token, keyReservasi, unusedPdcName, status2, photos) {
  const lock = LockService.getScriptLock();
  try {
    const user = getActiveUser(token);
    if (!user) return response(false, "Sesi login tidak valid. Silakan login kembali.");
    if (!requireRpsMenuAccess_(user, "BAST_FOR_CUSTOMER")) return response(false, "Akses BAST for Customer hanya tersedia untuk ADMIN dan WHS UT.");

    const key = String(keyReservasi || "").trim();
    const selectedStatus2 = String(status2 || "").trim();
    const pdcName = String(user.nama || "").trim();
    photos = Array.isArray(photos) ? photos : [];
    if (!key) return response(false, "Key Reservasi wajib diisi.");
    if (!pdcName) return response(false, "Nama pengguna login tidak ditemukan.");
    if (!selectedStatus2) return response(false, "STATUS 2 wajib dipilih.");
    if (photos.length > 4) return response(false, "Maksimal 4 foto dokumentasi.");
    if (!lock.tryLock(15000)) return response(false, "Data sedang diproses pengguna lain. Coba kembali.");

    const cfg = CUSTOM_MENU_DATA_CONFIG.BAST_FOR_CUSTOMER;
    const ss = SpreadsheetApp.openById(cfg.SPREADSHEET_ID);
    const sh = findDataSheet_(ss, cfg.SHEET_NAME);
    if (!sh) return response(false, "Sheet MONITORING tidak ditemukan.");

    const lastCol = sh.getLastColumn();
    const headers = sh.getRange(1, 1, 1, lastCol).getDisplayValues()[0];
    const findCol = function(name) {
      return headers.findIndex(function(h) {
        return String(h || "").trim().toUpperCase() === name.toUpperCase();
      });
    };
    const pdcCol = findCol("PDC Name");
    const dateCol = findCol("Date");
    const timeCol = findCol("Time");
    const status2Col = findCol("Status 2");
    if ([pdcCol, dateCol, timeCol, status2Col].some(function(i) { return i < 0; })) {
      return response(false, "Kolom PDC Name, Date, Time, atau Status 2 tidak ditemukan di MONITORING.");
    }

    const lastRow = sh.getLastRow();
    if (lastRow < 2) return response(false, "Data Key Reservasi tidak ditemukan.");
    const found = sh.getRange(2, 1, lastRow - 1, 1)
      .createTextFinder(key).matchCase(false).matchEntireCell(true).useRegularExpression(false).findNext();
    if (!found) return response(false, "Key Reservasi " + key + " tidak ditemukan.");

    const row = found.getRow();
    const existing = sh.getRange(row, 1, 1, lastCol).getDisplayValues()[0];
    const alreadySaved = [existing[pdcCol], existing[dateCol], existing[timeCol], existing[status2Col]]
      .some(function(value) { return String(value || "").trim() !== ""; });
    if (alreadySaved) return response(false, "Data BAST untuk reservasi ini sudah pernah disimpan. Data hanya dapat dilihat dan tidak bisa diubah.");

    const existingStatus2 = sh.getRange(2, status2Col + 1, lastRow - 1, 1)
      .getDisplayValues().map(function(r) { return r[0]; });
    const allowedStatus2 = getCopEnumOptionsFromSheet_(sh, status2Col, lastRow, existingStatus2);
    if (allowedStatus2.indexOf(selectedStatus2) === -1) {
      return response(false, "Pilihan STATUS 2 tidak valid. Silakan muat ulang data dan pilih opsi yang tersedia.");
    }

    const scanCols = [28, 29, 30, 32]; // AB, AC, AD, AF

    // Validasi seluruh foto terlebih dahulu sebelum membuat file di Drive.
    const preparedPhotos = photos.map(function(photo) {
      photo = photo || {};
      const slot = Number(photo.slot);
      if (!Number.isInteger(slot) || slot < 1 || slot > 4) throw new Error("Nomor slot foto tidak valid.");
      const input = String(photo.dataUrl || "").trim();
      const match = input.match(/^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/i);
      if (!match) throw new Error("Foto pada slot " + slot + " tidak valid. Gunakan JPG, PNG, atau WEBP.");
      if (match[2].length > 14 * 1024 * 1024) throw new Error("Ukuran foto maksimal 10 MB.");
      const bytes = Utilities.base64Decode(match[2]);
      if (bytes.length > BAST_SCAN_CONFIG_.MAX_PHOTO_BYTES) throw new Error("Ukuran foto maksimal 10 MB.");
      const mime = "image/" + (match[1].toLowerCase() === "jpg" ? "jpeg" : match[1].toLowerCase());
      const ext = mime === "image/jpeg" ? "jpg" : (mime === "image/png" ? "png" : "webp");
      return {slot: slot, bytes: bytes, mime: mime, ext: ext};
    });

    const tz = Session.getScriptTimeZone() || "Asia/Jakarta";
    const timestamp = new Date();
    const dateText = Utilities.formatDate(timestamp, tz, "dd/MM/yyyy");
    const timeText = Utilities.formatDate(timestamp, tz, "HH:mm:ss");
    const safeKey = key.replace(/[^a-zA-Z0-9_-]/g, "_");
    const createdFiles = [];
    const photoUrls = {};

    // Simpan foto yang dipilih sebagai bagian dari satu proses tombol SIMPAN.
    preparedPhotos.forEach(function(photo) {
      const blob = Utilities.newBlob(photo.bytes, photo.mime,
        "BAST_" + safeKey + "_SCAN_FOTO_" + photo.slot + "_" + timestamp.getTime() + "." + photo.ext);
      const file = getBastScanFolder_().createFile(blob);
      createdFiles.push(file);
      photoUrls[photo.slot] = file.getUrl();
    });

    // Tulis data utama dan URL foto setelah seluruh file berhasil dibuat.
    // Pastikan penulisan sesuai posisi header, tanpa mengasumsikan kolom bersebelahan.
    sh.getRange(row, pdcCol + 1).setValue(pdcName);
    sh.getRange(row, dateCol + 1).setValue(dateText);
    sh.getRange(row, timeCol + 1).setValue(timeText);
    sh.getRange(row, status2Col + 1).setValue(selectedStatus2);
    Object.keys(photoUrls).forEach(function(slot) {
      sh.getRange(row, scanCols[Number(slot) - 1]).setValue(photoUrls[slot]);
    });

    try { logActivity(user.userId, "BAST CUSTOMER", "Simpan data dan dokumentasi BAST untuk Key Reservasi: " + key); } catch (e) {}
    return response(true, "Data dan foto BAST berhasil disimpan.", {
      keyReservasi: key, pdcName: pdcName, date: dateText, time: timeText,
      status2: selectedStatus2, photoCount: preparedPhotos.length
    });
  } catch (err) {
    console.error("saveBastCustomerData error: " + (err.stack || err.message));
    return response(false, err.message || String(err));
  } finally {
    try { lock.releaseLock(); } catch (e) {}
  }
}

/****************************************************
 * PROSES COP
 * Membaca sheet MONITORING yang sudah digunakan.
 * Tidak membuat sheet atau data monitoring baru.
 * Kolom yang dapat diedit dibatasi pada kewenangan COP.
 ****************************************************/
const COP_EDITABLE_HEADERS_ = [
  "COP", "RSV Print TO UT", "Ket", "Total Item", "DO", "Day Shift", "DOC diterima"
];
const COP_ENUM_HEADERS_ = ["COP", "RSV Print TO UT", "Ket"];

/**
 * Ambil pilihan dropdown dari aturan validasi data spreadsheet.
 * Jika suatu kolom tidak memiliki aturan dropdown, gunakan pilihan unik
 * dari nilai yang sudah tercatat pada kolom tersebut.
 */
function getCopEnumOptionsFromSheet_(sh, colIndex, lastRow, existingValues) {
  const optionMap = {};
  let hasValidationList = false;

  if (lastRow >= 2 && colIndex >= 0) {
    const validations = sh.getRange(2, colIndex + 1, lastRow - 1, 1).getDataValidations();
    validations.forEach(function(row) {
      const rule = row && row[0];
      if (!rule) return;
      const criteria = rule.getCriteriaType();
      const args = rule.getCriteriaValues() || [];

      if (criteria === SpreadsheetApp.DataValidationCriteria.VALUE_IN_LIST && args[0]) {
        hasValidationList = true;
        args[0].forEach(function(value) {
          const text = String(value == null ? "" : value).trim();
          if (text) optionMap[text] = true;
        });
      } else if (criteria === SpreadsheetApp.DataValidationCriteria.VALUE_IN_RANGE && args[0]) {
        hasValidationList = true;
        args[0].getDisplayValues().forEach(function(values) {
          values.forEach(function(value) {
            const text = String(value == null ? "" : value).trim();
            if (text) optionMap[text] = true;
          });
        });
      }
    });
  }

  // Nilai yang telah digunakan tetap disertakan agar data lama tidak hilang dari pilihan.
  (existingValues || []).forEach(function(value) {
    const text = String(value == null ? "" : value).trim();
    if (text) optionMap[text] = true;
  });

  return Object.keys(optionMap).sort(function(a, b) { return a.localeCompare(b); });
}


/**
 * BAST: cache dropdown STATUS 2 supaya setiap pencarian tidak membaca
 * aturan validasi dan ribuan baris kolom STATUS 2 berulang kali.
 * Cache hanya memengaruhi daftar pilihan, bukan data hasil pencarian.
 */
function getBastStatus2OptionsCached_(sh, colIndex, lastRow) {
  const cache = CacheService.getScriptCache();
  const cacheKey = "BAST_STATUS2_OPTIONS_V2_" + sh.getSheetId() + "_" + (colIndex + 1);
  try {
    const cached = cache.get(cacheKey);
    if (cached) return JSON.parse(cached);
  } catch (e) {}

  const options = {};
  let hasValidationList = false;
  // Aturan dropdown biasanya diterapkan seragam pada kolom; cukup periksa sel pertama.
  const rule = sh.getRange(2, colIndex + 1).getDataValidation();
  if (rule) {
    const criteria = rule.getCriteriaType();
    const args = rule.getCriteriaValues() || [];
    if (criteria === SpreadsheetApp.DataValidationCriteria.VALUE_IN_LIST && args[0]) {
      hasValidationList = true;
      args[0].forEach(function(value) {
        const text = String(value == null ? "" : value).trim();
        if (text) options[text] = true;
      });
    } else if (criteria === SpreadsheetApp.DataValidationCriteria.VALUE_IN_RANGE && args[0]) {
      hasValidationList = true;
      args[0].getDisplayValues().forEach(function(row) {
        row.forEach(function(value) {
          const text = String(value == null ? "" : value).trim();
          if (text) options[text] = true;
        });
      });
    }
  }

  // Fallback hanya bila tidak ada dropdown; hasilnya disimpan di cache.
  if (!hasValidationList && lastRow >= 2) {
    sh.getRange(2, colIndex + 1, lastRow - 1, 1).getDisplayValues().forEach(function(row) {
      const text = String(row[0] == null ? "" : row[0]).trim();
      if (text) options[text] = true;
    });
  }

  const result = Object.keys(options).sort(function(a, b) { return a.localeCompare(b); });
  try { cache.put(cacheKey, JSON.stringify(result), 600); } catch (e) {}
  return result;
}

function getCopMonitoringData(token) {
  try {
    const user = getActiveUser(token);
    if (!user) return response(false, "Sesi login tidak valid. Silakan login kembali.");

    const role = normalizeRpsRole_(user.role);
    if (role !== "ADMIN" && role !== "COP") {
      return response(false, "Akses Proses COP hanya tersedia untuk ADMIN dan COP.");
    }

    const ss = SpreadsheetApp.openById(MONITORING_CONFIG.SPREADSHEET_ID);
    const sh = findDataSheet_(ss, MONITORING_CONFIG.SHEET_NAME);
    if (!sh) return response(false, "Sheet MONITORING tidak ditemukan.");

    const lastRow = sh.getLastRow();
    const lastCol = sh.getLastColumn();
    if (lastRow < 2 || lastCol < 1) {
      return response(true, "Belum ada data Monitoring.", {
        headers: [], rows: [], editableHeaders: COP_EDITABLE_HEADERS_
      });
    }

    const headers = sh.getRange(1, 1, 1, lastCol).getDisplayValues()[0];
    const normalized = headers.map(normalizeMonitoringText_);
    const rsvCol = normalized.indexOf("NO RESERVASI");
    if (rsvCol < 0) {
      return response(false, "Kolom No Reservasi tidak ditemukan pada MONITORING.");
    }

    // Tampilkan seluruh baris pada sheet MONITORING untuk role yang diizinkan.
    // Tidak membatasi 500 baris dan tidak memfilter berdasarkan Req By.
    const data = sh.getRange(2, 1, lastRow - 1, lastCol).getDisplayValues();
    const rows = [];
    const enumColumnValues = {};
    COP_ENUM_HEADERS_.forEach(function(header) {
      const col = normalized.indexOf(normalizeMonitoringText_(header));
      enumColumnValues[header] = [];
      if (col >= 0) {
        data.forEach(function(values) {
          enumColumnValues[header].push(values[col]);
        });
      }
    });

    for (let i = 0; i < data.length; i++) {
      const values = data[i];
      // Abaikan baris yang benar-benar kosong, tetapi jangan membatasi jumlah data.
      if (!values.some(function(value) { return String(value == null ? "" : value).trim() !== ""; })) continue;
      rows.push({ rowNumber: i + 2, values: values });
    }

    const enumOptions = {};
    COP_ENUM_HEADERS_.forEach(function(header) {
      const col = normalized.indexOf(normalizeMonitoringText_(header));
      enumOptions[header] = col >= 0
        ? getCopEnumOptionsFromSheet_(sh, col, lastRow, enumColumnValues[header])
        : [];
    });

    return response(true, "Tabel Monitoring Proses COP berhasil dimuat.", {
      headers: headers,
      rows: rows,
      editableHeaders: COP_EDITABLE_HEADERS_,
      enumOptions: enumOptions,
      accessScope: "ALL_MONITORING_ROWS"
    });
  } catch (err) {
    console.error("getCopMonitoringData error: " + (err.stack || err.message));
    return response(false, "Gagal memuat Proses COP: " + err.message);
  }
}

function saveCopMonitoringRow(token, rowNumber, changes) {
  const lock = LockService.getScriptLock();
  try {
    const user = getActiveUser(token);
    if (!user) return response(false, "Sesi login tidak valid. Silakan login kembali.");

    const role = normalizeRpsRole_(user.role);
    if (role !== "ADMIN" && role !== "COP") {
      return response(false, "Akses edit Proses COP hanya tersedia untuk ADMIN dan COP.");
    }

    const row = Number(rowNumber);
    if (!Number.isInteger(row) || row < 2) return response(false, "Nomor baris tidak valid.");
    if (!changes || typeof changes !== "object" || Array.isArray(changes)) {
      return response(false, "Perubahan data tidak valid.");
    }
    if (!lock.tryLock(10000)) return response(false, "Data sedang diproses. Silakan coba kembali.");

    const ss = SpreadsheetApp.openById(MONITORING_CONFIG.SPREADSHEET_ID);
    const sh = findDataSheet_(ss, MONITORING_CONFIG.SHEET_NAME);
    if (!sh) return response(false, "Sheet MONITORING tidak ditemukan.");
    const lastRow = sh.getLastRow();
    const lastCol = sh.getLastColumn();
    if (row > lastRow) return response(false, "Baris Monitoring tidak ditemukan.");

    const headers = sh.getRange(1, 1, 1, lastCol).getDisplayValues()[0];
    const normalized = headers.map(normalizeMonitoringText_);
    // Hanya ADMIN dan COP yang dapat memproses seluruh baris Monitoring.
    // Pengamanan tetap dibatasi pada daftar kolom COP dan kolom berformula.
    const formulas = sh.getRange(row, 1, 1, lastCol).getFormulas()[0];
    const allowed = {};
    COP_EDITABLE_HEADERS_.forEach(function(h) { allowed[normalizeMonitoringText_(h)] = true; });

    const keys = Object.keys(changes);
    if (!keys.length) return response(false, "Tidak ada perubahan untuk disimpan.");
    let updated = 0;
    let processChanged = false;
    keys.forEach(function(key) {
      const normalizedKey = normalizeMonitoringText_(key);
      if (!allowed[normalizedKey]) throw new Error("Kolom tidak termasuk kewenangan COP: " + key);
      const col = normalized.indexOf(normalizedKey);
      if (col < 0) throw new Error("Kolom " + key + " tidak tersedia pada MONITORING.");
      // RSV Print TO UT memang harus dapat diedit, termasuk bila sel sebelumnya berisi formula.
      if (formulas[col] && normalizedKey !== "RSV PRINT TO UT") throw new Error("Kolom " + key + " berisi rumus dan tidak dapat diedit.");
      const value = String(changes[key] == null ? "" : changes[key]).trim();
      if (COP_ENUM_HEADERS_.some(function(enumHeader) { return normalizeMonitoringText_(enumHeader) === normalizedKey; }) && value) {
        const options = getCopEnumOptionsFromSheet_(
          sh,
          col,
          lastRow,
          sh.getRange(2, col + 1, Math.max(lastRow - 1, 1), 1).getDisplayValues().map(function(r) { return r[0]; })
        );
        if (options.indexOf(value) < 0) {
          throw new Error("Pilihan " + key + " tidak sesuai dengan daftar pilihan pada spreadsheet.");
        }
      }
      sh.getRange(row, col + 1).setValue(value);
      processChanged = true;
      updated++;
    });

    // Tanggal dan jam proses diisi otomatis oleh server saat baris diproses.
    // Status RSV tidak disentuh karena merupakan kolom rumus pada sheet.
    if (processChanged) {
      const dateCol = normalized.indexOf("PROSES DATE");
      const timeCol = normalized.indexOf("PROSES TIME");
      const now = new Date();
      if (dateCol >= 0) {
        sh.getRange(row, dateCol + 1).setValue(now).setNumberFormat("dd/MM/yyyy");
        updated++;
      }
      if (timeCol >= 0) {
        sh.getRange(row, timeCol + 1).setValue(now).setNumberFormat("HH:mm:ss");
        updated++;
      }
    }

    try {
      logActivity(user.userId, "PROSES COP", "Memperbarui " + updated + " kolom pada baris Monitoring " + row + ".");
    } catch (logError) {}
    return response(true, "Perubahan Proses COP berhasil disimpan.", { rowNumber: row, updated: updated, processDateTimeAuto: processChanged });
  } catch (err) {
    console.error("saveCopMonitoringRow error: " + (err.stack || err.message));
    return response(false, "Gagal menyimpan Proses COP: " + err.message);
  } finally {
    try { lock.releaseLock(); } catch (e) {}
  }
}

function searchStock(token, kodePN) {
  return searchPartsData_(token, PARTS_DATA_CONFIG.STOCK, kodePN, "CEK_STOCK");
}

/****************************************************
 * TRACKING PROSES
 ****************************************************/

function searchTracking(token, noReservasi) {
  return searchPartsData_(token, PARTS_DATA_CONFIG.TRACKING, noReservasi, "TRACKING_PROSES");
}

/****************************************************
 * REPORT SUPPLY
 ****************************************************/

function searchReportSupply(token, rsv) {
  return searchPartsData_(token, PARTS_DATA_CONFIG.REPORT, rsv, "REPORTING_SUPPLY");
}

/****************************************************
 * API ROUTER - POST
 ****************************************************/

function doPost(e) {
  try {
    const data = JSON.parse(
      (e && e.postData && e.postData.contents) || "{}"
    );

    const action = String(data.action || "").trim();
    let result;

    switch (action) {
      case "register":
        result = registerUser(data);
        break;

      case "login":
        result = loginUser(data);
        break;

      case "admin_pending":
        result = adminPending(data.token);        break;

      case "admin_update":
        result = adminUpdateUser(data.token, data);
        break;

      case "admin_list_users":
        result = adminListUsers(data.token);
        break;

      case "admin_set_section":
        result = adminSetUserSection(data.token, data);
        break;

      case "admin_update_role":
        result = adminUpdateRole(data.token, data);
        break;

      case "section_access":
        result = checkSectionAccess(data.token, data.section);
        break;

      case "logout":
        result = logoutUser(data.token);
        break;

      case "me":        result = getMyProfile(data.token);
        break;

      case "save_profile":
        result = saveMyProfile(data.token, data);
        break;

      case "save_profile_photo":
        result = saveMyProfilePhoto(
          data.token,
          data.photo || data.base64 || ""
        );
        break;

      case "get_profile_photo":
        result = getMyProfilePhoto(data.token);
        break;

      case "request_supply":
        result = submitRequestSupply(data.token, data);
        break;

      case "dashboard":
        result = getMyDashboard(data.token);
        break;

      case "my_requests":
        result = getMyRequests(data.token, data.category);
        break;

      case "monitoring":
        result = getMyStatusMonitoring(data.token);
        break;

      case "notifications":
        result = getMyNotifications(data.token);
        break;

      case "notifications_read":
        result = markMyNotificationsRead(data.token);
        break;

      case "cop_monitoring":
        result = getCopMonitoringData(data.token);
        break;

      case "cop_monitoring_save":
        result = saveCopMonitoringRow(data.token, data.rowNumber, data.changes);
        break;

      case "search_stock":
        result = searchStock(data.token, data.keyword);
        break;

      case "search_tracking":
        result = searchTracking(data.token, data.keyword);
        break;

      case "search_report":
        result = searchReportSupply(data.token, data.keyword);
        break;

      case "search_custom_menu":
        result = searchCustomMenuData(data.token, data.menuKey, data.keyword);
        break;

      case "bast_photo_single":
        result = saveBastCustomerScanPhotoPost_(data);
        break;

      case "bast_photo_chunk":
        result = receiveBastPhotoChunk_(data);
        break;

      case "bast_photo_finalize":
        result = finalizeBastPhotoUpload_(data);
        break;

      case "save_bast_customer":
        result = saveBastCustomerData(
          data.token,
          data.keyReservasi,
          data.pdcName,
          data.status2,
          data.photos
        );
        break;

      default:
        result = response(false, "Action tidak dikenal: " + action);
        break;
    }

    return ContentService
      .createTextOutput(JSON.stringify(result))
      .setMimeType(ContentService.MimeType.JSON);

  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({
        success: false,
        message: err.message || String(err)
      }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

/****************************************************
 * WEB APP + JSONP BRIDGE UNTUK GITHUB PAGES
 ****************************************************/

function doGet(e) {
  e = e || {};
  var params = e.parameter || {};

  if (params.api !== "1") {
    return HtmlService
      .createHtmlOutputFromFile("index")
      .setTitle("REQUEST PARTS SUPPLY")
      .addMetaTag("viewport", "width=device-width, initial-scale=1");
  }

  var callback = String(params.callback || "");

  if (!/^[a-zA-Z_$][0-9a-zA-Z_$]*$/.test(callback)) {
    return ContentService
      .createTextOutput("/* Invalid JSONP callback */")
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }

  try {
    var payload = JSON.parse(params.payload || "{}");
    var method = String(payload.method || "");
    var args = Array.isArray(payload.args) ? payload.args : [];

    var result;
    var token = args[0] || "";
    var data = args[1] || {};

    switch (method) {
      case "registerUser":
        result = registerUser(args[0] || {});
        break;

      case "loginUser":
        result = loginUser(args[0] || {});
        break;

      case "adminPending":
        result = adminPending(token);
        break;

      case "adminUpdateUser":
        result = adminUpdateUser(
          token,
          Object.assign({}, data, {token: token})
        );
        break;

      case "adminListUsers":
        result = adminListUsers(token);
        break;

      case "adminSetUserSection":
        result = adminSetUserSection(
          token,
          Object.assign({}, data, {token: token})
        );
        break;

      case "adminUpdateRole":
        result = adminUpdateRole(
          token,
          Object.assign({}, data, {token: token})
        );
        break;

      case "checkSectionAccess":
        result = checkSectionAccess(token, args[1]);
        break;

      case "logoutUser":
        result = logoutUser(token);
        break;

      case "getMyProfile":
        result = getMyProfile(token);
        break;

      // REQUEST SUPPLY - memuat pilihan dropdown dari sheet Request plan.
      case "getRequestSupplyDropdownOptions":
        result = getRequestSupplyDropdownOptions(token);
        break;

      case "submitRequestSupply":
        result = submitRequestSupply(token, data);
        break;

      case "getMyDashboard":
        result = getMyDashboard(token);
        break;

      case "getMyRequests":
        result = getMyRequests(token, args[1]);
        break;

      case "getMyStatusMonitoring":
        result = getMyStatusMonitoring(token);
        break;

      case "syncMonitoringNotifications":
        result = syncMonitoringNotifications(token);
        break;

      case "getMyNotifications":
        result = getMyNotifications(token);
        break;

      case "markMyNotificationsRead":
        result = markMyNotificationsRead(token);
        break;

      // Menandai satu notifikasi tertentu sebagai sudah dibaca.
      // Dipanggil oleh tombol "PESAN SUDAH DIBACA" pada popup mobile.
      case "markMyNotificationRead":
        result = markMyNotificationRead(token, args[1]);
        break;

      // PROSES COP - baca dan simpan data pada sheet MONITORING.
      case "getCopMonitoringData":
        result = getCopMonitoringData(token);
        break;

      case "saveCopMonitoringRow":
        result = saveCopMonitoringRow(token, args[1], args[2]);
        break;

      case "searchStock":
        result = searchStock(token, args[1]);
        break;

      case "searchTracking":
        result = searchTracking(token, args[1]);
        break;

      case "searchReportSupply":
        result = searchReportSupply(token, args[1]);
        break;
      case "searchCustomMenuData":
        result = searchCustomMenuData(token, args[1], args[2]);
        break;

      case "saveBastCustomerData":
        result = saveBastCustomerData(token, args[1], args[2], args[3], args[4]);
        break;

      case "getBastPhotoUploadStatus":
        result = getBastPhotoUploadStatus(token, args[1]);
        break;

      case "save_bast_customer":
        result = saveBastCustomerData(
          data.token || token,
          data.keyReservasi,
          data.pdcName,
          data.status2,
          data.photos
        );
        break;

      case "saveMyProfile":
        result = saveMyProfile(token, args[1] || {});
        break;

      case "saveMyProfilePhoto":
        result = saveMyProfilePhoto(token, args[1] || "");
        break;

      case "getMyProfilePhoto":
        result = getMyProfilePhoto(token);
        break;

      case "save_profile":
        result = saveMyProfile(data.token || token, data);
        break;

      case "save_profile_photo":
        result = saveMyProfilePhoto(
          data.token || token,
          data.photo || data.base64 || ""
        );
        break;

      case "get_profile_photo":
        result = getMyProfilePhoto(data.token || token);
        break;

      default:
        result = response(false, "Method tidak dikenal: " + method);
    }

    return ContentService
      .createTextOutput(callback + "(" + JSON.stringify(result) + ");")
      .setMimeType(ContentService.MimeType.JAVASCRIPT);

  } catch (err) {
    var errorResult = response(
      false,
      err && err.message ? err.message : String(err)
    );

    return ContentService
      .createTextOutput(callback + "(" + JSON.stringify(errorResult) + ");")
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
}

/****************************************************
 * TEST DOCUMENT SCAN DRIVE
 ****************************************************/

function testDocumentScanDrive() {
  const folderName = "MONITORING_Images";
  const fileName = "1819.DOCUMENT SCAN.023010.jpg";
  const target = normalizeDriveFileName_(fileName);
  const roots = DriveApp.getFoldersByName(folderName);
  if (!roots.hasNext()) {
    Logger.log("HASIL: FOLDER TIDAK DITEMUKAN");
    return;
  }

  const queue = [];
  while (roots.hasNext()) queue.push({folder: roots.next(), depth: 0});
  let found = 0;
  while (queue.length) {
    const item = queue.shift();
    const folder = item.folder;
    Logger.log("MEMERIKSA FOLDER: " + folder.getName());
    const files = folder.getFiles();
    while (files.hasNext()) {
      const file = files.next();
      if (normalizeDriveFileName_(file.getName()) === target) {
        found++;
        Logger.log("STATUS: FILE DITEMUKAN");
        Logger.log("NAMA FILE: " + file.getName());
        Logger.log("FILE ID: " + file.getId());
        Logger.log("MIME TYPE: " + file.getMimeType());
        Logger.log("URL: https://drive.google.com/thumbnail?id=" + file.getId() + "&sz=w1200");
      }
    }
    if (item.depth < 15) {
      const children = folder.getFolders();
      while (children.hasNext()) queue.push({folder: children.next(), depth: item.depth + 1});
    }
  }
  Logger.log(found ? "TOTAL FILE DITEMUKAN: " + found : "FOLDER ADA, FILE TIDAK DITEMUKAN DI SELURUH SUBFOLDER");
}

/****************************************************
 * PROFILE MANAGEMENT
 * GOOGLE DRIVE AUTO FOLDER
 * PERMANENT PROFILE STORAGE
 ****************************************************/

function ensureProfileHeaders_() {
  const sh = sheet("USERS");
  let lastCol = Math.max(sh.getLastColumn(), 1);

  let headers = sh.getRange(1, 1, 1, lastCol)
    .getDisplayValues()[0]
    .map(function(v) {
      return String(v || "").trim().toUpperCase();
    });

  ["EMAIL", "FOTO_PROFIL_ID"].forEach(function(name) {
    if (headers.indexOf(name) === -1) {
      lastCol++;
      sh.getRange(1, lastCol).setValue(name);
      headers.push(name);
    }
  });

  const map = {};

  headers.forEach(function(name, index) {
    map[name] = index + 1;
  });

  return map;
}

function getProfileFolder_() {
  const props = PropertiesService.getScriptProperties();
  const savedId = props.getProperty(PROFILE_CONFIG.FOLDER_PROPERTY);

  if (savedId) {
    try {
      return DriveApp.getFolderById(savedId);
    } catch (err) {
      props.deleteProperty(PROFILE_CONFIG.FOLDER_PROPERTY);
    }
  }

  const folders = DriveApp.getFoldersByName(PROFILE_CONFIG.FOLDER_NAME);
  let folder;

  if (folders.hasNext()) {
    folder = folders.next();
  } else {
    folder = DriveApp.createFolder(PROFILE_CONFIG.FOLDER_NAME);
  }

  props.setProperty(PROFILE_CONFIG.FOLDER_PROPERTY, folder.getId());

  return folder;
}

function setupProfileStorage() {
  const folder = getProfileFolder_();
  ensureProfileHeaders_();

  return {
    success: true,
    message: "Penyimpanan profil siap digunakan.",
    folderName: folder.getName(),
    folderId: folder.getId()
  };
}

/****************************************************
 * SIMPAN PROFIL
 ****************************************************/

function saveMyProfile(token, data) {
  const lock = LockService.getScriptLock();

  try {
    const user = getActiveUser(token);

    if (!user) {
      return response(false, "Sesi tidak valid. Silakan login kembali.");
    }

    data = data || {};

    const nama = String(data.nama || "").trim();
    const nomorHp = String(data.nomorHp || "").trim();
    const email = String(data.email || "").trim();

    if (!nama) return response(false, "Nama wajib diisi.");
    if (!nomorHp) return response(false, "Nomor telepon wajib diisi.");
    if (nama.length > 80) return response(false, "Nama maksimal 80 karakter.");
    if (nomorHp.length > 25) return response(false, "Nomor telepon maksimal 25 karakter.");

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return response(false, "Format email tidak valid.");
    }

    lock.waitLock(30000);

    const sh = sheet("USERS");
    const columns = ensureProfileHeaders_();
    const values = sh.getDataRange().getValues();

    let rowNumber = 0;

    for (let i = 1; i < values.length; i++) {
      if (String(values[i][0]) === String(user.userId)) {
        rowNumber = i + 1;
        break;
      }
    }

    if (!rowNumber) {
      return response(false, "Data pengguna tidak ditemukan.");
    }

    sh.getRange(rowNumber, 3).setValue(nama);
    sh.getRange(rowNumber, 6).setValue(nomorHp);
    sh.getRange(rowNumber, columns.EMAIL).setValue(email);

    const sectionSheet = ensureUserSectionSheet_();
    const sectionValues = sectionSheet.getDataRange().getValues();

    for (let i = 1; i < sectionValues.length; i++) {
      if (String(sectionValues[i][0]) === String(user.userId)) {
        sectionSheet.getRange(i + 1, 3).setValue(nama);
      }
    }

    logActivity(
      user.userId,
      "UPDATE PROFILE",
      "Nama, nomor telepon, dan email diperbarui."
    );

    return response(true, "Profil berhasil disimpan.", {
      nama: nama,
      nrp: user.nrp,
      nomorHp: nomorHp,
      email: email,
      role: user.role,
      section: user.section
    });

  } catch (err) {
    return response(false, err.message);
  } finally {
    if (lock.hasLock()) lock.releaseLock();
  }
}

/****************************************************
 * SIMPAN FOTO PROFIL JPG / JPEG
 ****************************************************/

function saveMyProfilePhoto(token, base64Data) {
  const lock = LockService.getScriptLock();

  try {
    const user = getActiveUser(token);

    if (!user) {
      return response(false, "Sesi tidak valid. Silakan login kembali.");
    }

    // Terima Data URL langsung maupun objek dari versi frontend sebelumnya.
    // Bentuk objek yang didukung: { dataUrl }, { base64 }, atau { photo }.
    const input = String(
      typeof base64Data === "string"
        ? base64Data
        : (base64Data && (base64Data.dataUrl || base64Data.base64 || base64Data.photo)) || ""
    ).trim();

    // Menerima image/jpeg maupun image/jpg.
    const match = input.match(
      /^data:image\/(?:jpeg|jpg);base64,([A-Za-z0-9+/=]+)$/i
    );

    if (!match) {
      return response(false, "Gunakan foto JPG/JPEG.");
    }

    const encoded = match[1];

    if (encoded.length > 14 * 1024 * 1024) {
      return response(false, "Ukuran foto maksimal 10 MB.");
    }

    const bytes = Utilities.base64Decode(encoded);

    if (bytes.length > PROFILE_CONFIG.MAX_PHOTO_BYTES) {
      return response(false, "Ukuran foto maksimal 10 MB.");
    }

    lock.waitLock(30000);

    const sh = sheet("USERS");
    const columns = ensureProfileHeaders_();
    const values = sh.getDataRange().getValues();

    let rowNumber = 0;
    let oldFileId = "";

    for (let i = 1; i < values.length; i++) {
      if (String(values[i][0]) === String(user.userId)) {
        rowNumber = i + 1;
        oldFileId = String(
          values[i][columns.FOTO_PROFIL_ID - 1] || ""
        );
        break;
      }
    }

    if (!rowNumber) {
      return response(false, "Data pengguna tidak ditemukan.");
    }

    const folder = getProfileFolder_();

    const blob = Utilities.newBlob(
      bytes,
      "image/jpeg",
      "PROFILE_" + user.userId + ".jpg"
    );

    const file = folder.createFile(blob);

    sh.getRange(rowNumber, columns.FOTO_PROFIL_ID)
      .setValue(file.getId());

    if (oldFileId && oldFileId !== file.getId()) {
      try {
        DriveApp.getFileById(oldFileId).setTrashed(true);
      } catch (deleteError) {
        console.error(deleteError.message);
      }
    }

    logActivity(
      user.userId,
      "UPDATE PROFILE PHOTO",
      "Foto profil berhasil diperbarui."
    );

    return response(true, "Foto profil berhasil disimpan.", {
      fileId: file.getId()
    });

  } catch (err) {
    return response(false, err.message);
  } finally {
    if (lock.hasLock()) lock.releaseLock();
  }
}

/****************************************************
 * AMBIL FOTO PROFIL
 ****************************************************/

function getMyProfilePhoto(token) {
  try {
    const user = getActiveUser(token);

    if (!user) {
      return response(false, "Sesi tidak valid.");
    }

    const sh = sheet("USERS");
    const columns = ensureProfileHeaders_();
    const values = sh.getDataRange().getValues();

    let fileId = "";

    for (let i = 1; i < values.length; i++) {
      if (String(values[i][0]) === String(user.userId)) {
        fileId = String(
          values[i][columns.FOTO_PROFIL_ID - 1] || ""
        );
        break;
      }
    }

    if (!fileId) {
      return response(true, "Foto profil belum tersedia.", {
        fotoProfil: ""
      });
    }

    const file = DriveApp.getFileById(fileId);

    if (file.isTrashed()) {
      return response(true, "Foto profil tidak tersedia.", {
        fotoProfil: ""
      });
    }

    const blob = file.getBlob();

    if (blob.getContentType().indexOf("image/") !== 0) {
      return response(false, "Format foto tidak sesuai.");
    }

    const base64 = Utilities.base64Encode(blob.getBytes());

    return response(true, "Foto profil berhasil dimuat.", {
      fotoProfil: "data:image/jpeg;base64," + base64
    });

  } catch (err) {
    return response(false, err.message);
  }
}
function testDriveCreateFilePermission() {
  try {
    const folder = getProfileFolder_();

    const testFile = folder.createFile(
      "RPS_PERMISSION_TEST.txt",
      "TEST DRIVE PERMISSION",
      MimeType.PLAIN_TEXT
    );

    const fileId = testFile.getId();

    testFile.setTrashed(true);

    Logger.log("BERHASIL: Izin Drive createFile tersedia. ID: " + fileId);

    return "BERHASIL";
  } catch (error) {
    Logger.log("GAGAL: " + error.message);
    throw error;
  }
}