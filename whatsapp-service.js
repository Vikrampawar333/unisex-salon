const fs = require("fs");
const path = require("path");
const QRCode = require("qrcode");
const {
  default: makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion
} = require("@whiskeysockets/baileys");

const AUTH_DIR = path.join(__dirname, "data", "wa_auth");

let sock = null;
let status = "disconnected";
let qrDataUrl = null;
let connectedNumber = null;
let lastError = null;
let startingPromise = null;

function getWhatsAppStatus() {
  return { status, qrDataUrl, connectedNumber, lastError };
}

async function startWhatsApp() {
  if (status === "connected" && sock) return getWhatsAppStatus();
  if (startingPromise) return startingPromise;

  startingPromise = (async () => {
    try {
      lastError = null;
      status = "connecting";
      qrDataUrl = null;
      if (!fs.existsSync(AUTH_DIR)) fs.mkdirSync(AUTH_DIR, { recursive: true });

      const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
      let version;
      try {
        const latest = await fetchLatestBaileysVersion();
        version = latest.version;
      } catch (_e) {
        version = undefined;
      }

      const silentLogger = {
        level: "silent",
        trace: () => {},
        debug: () => {},
        info: () => {},
        warn: () => {},
        error: () => {},
        fatal: () => {},
        child: () => silentLogger
      };

      sock = makeWASocket({
        version,
        auth: state,
        printQRInTerminal: false,
        logger: silentLogger,
        browser: ["Maison Elise Salon", "Chrome", "120.0"]
      });

      sock.ev.on("creds.update", saveCreds);

      sock.ev.on("connection.update", async (update) => {
        const { connection, lastDisconnect, qr } = update;
        if (qr) {
          status = "qr";
          qrDataUrl = await QRCode.toDataURL(qr, { width: 260, margin: 2 });
        }
        if (connection === "open") {
          status = "connected";
          qrDataUrl = null;
          const rawId = (sock && sock.user && sock.user.id) || "";
          connectedNumber = rawId.split(":")[0].split("@")[0] || "Connected";
          lastError = null;
        }
        if (connection === "close") {
          const code = lastDisconnect && lastDisconnect.error && lastDisconnect.error.output
            ? lastDisconnect.error.output.statusCode
            : null;
          const loggedOut = code === DisconnectReason.loggedOut;
          sock = null;
          qrDataUrl = null;
          connectedNumber = null;
          if (loggedOut) {
            status = "disconnected";
            fs.rmSync(AUTH_DIR, { recursive: true, force: true });
          } else {
            status = "connecting";
            setTimeout(() => {
              startWhatsApp().catch(() => {});
            }, 2500);
          }
        }
      });

      return getWhatsAppStatus();
    } catch (err) {
      status = "disconnected";
      lastError = err.message;
      throw err;
    } finally {
      startingPromise = null;
    }
  })();

  return startingPromise;
}

async function disconnectWhatsApp() {
  try {
    if (sock) {
      await sock.logout().catch(() => {});
      sock = null;
    }
  } finally {
    status = "disconnected";
    qrDataUrl = null;
    connectedNumber = null;
    lastError = null;
    fs.rmSync(AUTH_DIR, { recursive: true, force: true });
  }
  return getWhatsAppStatus();
}

async function sendWhatsAppText(phoneDigits, message) {
  if (status !== "connected" || !sock) {
    throw new Error("WhatsApp is not connected.");
  }
  const jid = `${phoneDigits}@s.whatsapp.net`;
  await sock.sendMessage(jid, { text: message });
  return true;
}

function initIfSaved() {
  if (fs.existsSync(path.join(AUTH_DIR, "creds.json"))) {
    startWhatsApp().catch(() => {});
  }
}

module.exports = {
  startWhatsApp,
  disconnectWhatsApp,
  getWhatsAppStatus,
  sendWhatsAppText,
  initIfSaved
};
