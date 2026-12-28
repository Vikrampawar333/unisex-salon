const express = require("express");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const waService = require("./whatsapp-service");

const app = express();
const PORT = process.env.PORT || 3000;
const BASE_PATH = (process.env.BASE_PATH || "").replace(/\/+$/, "");
const DATA_DIR = path.join(__dirname, "data");
const DB_PATH = path.join(DATA_DIR, "db.json");
const SESSIONS_PATH = path.join(DATA_DIR, "sessions.json");

app.use(express.json({ limit: "2mb" }));
if (BASE_PATH) {
  app.use((req, _res, next) => {
    if (req.url === BASE_PATH || req.url.startsWith(BASE_PATH + "/")) {
      req.url = req.url.slice(BASE_PATH.length) || "/";
    }
    next();
  });
}
app.use(express.static(__dirname));

app.get(["/admin", "/staff", "/portal"], (_req, res) => {
  res.sendFile(path.join(__dirname, "portal.html"));
});

const sessions = new Map();
const loginAttempts = new Map();
const otpStore = new Map();
const verifiedTokens = new Map();

const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_LOGIN_FAILS = 5;
const LOCKOUT_MS = 10 * 60 * 1000;

function hashPassword(plain) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(String(plain), salt, 64).toString("hex");
  return `scrypt$${salt}$${hash}`;
}

function verifyPassword(plain, stored) {
  if (!stored || !plain) return false;
  if (!String(stored).startsWith("scrypt$")) {
    return String(plain) === String(stored);
  }
  const parts = String(stored).split("$");
  if (parts.length !== 3) return false;
  const derived = crypto.scryptSync(String(plain), parts[1], 64);
  const expected = Buffer.from(parts[2], "hex");
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function loadSessions() {
  try {
    if (!fs.existsSync(SESSIONS_PATH)) return;
    const raw = JSON.parse(fs.readFileSync(SESSIONS_PATH, "utf8"));
    const now = Date.now();
    Object.entries(raw || {}).forEach(([tok, sess]) => {
      if (sess && sess.expiresAt > now) sessions.set(tok, sess);
    });
  } catch (_e) {}
}

function saveSessions() {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    const now = Date.now();
    const obj = {};
    for (const [tok, sess] of sessions.entries()) {
      if (sess.expiresAt > now) obj[tok] = sess;
      else sessions.delete(tok);
    }
    fs.writeFileSync(SESSIONS_PATH, JSON.stringify(obj, null, 2));
  } catch (_e) {}
}

loadSessions();

function normalizePhone(phone) {
  const digits = String(phone || "").replace(/[^0-9]/g, "");
  if (digits.length === 10) return "91" + digits;
  return digits;
}

function defaultData() {
  return {
    admin: {
      email: "admin@maisonelise.com",
      password: "admin123",
      name: "Salon Owner (Admin)"
    },
    services: [
      { id: "svc-cut", name: "Signature Haircut & Blowdry", duration_minutes: 45, price_inr: 1200, category: "Hair" },
      { id: "svc-men", name: "Classic Cut & Beard Styling", duration_minutes: 35, price_inr: 650, category: "Grooming" },
      { id: "svc-color", name: "Botanical Gloss & Colour", duration_minutes: 90, price_inr: 3400, category: "Colour" },
      { id: "svc-keratin", name: "Keratin & Smoothening Ritual", duration_minutes: 120, price_inr: 4500, category: "Hair" },
      { id: "svc-facial", name: "Calm Skin Ritual Facial", duration_minutes: 60, price_inr: 2600, category: "Skin" },
      { id: "svc-detan", name: "De-Tan & Charcoal Cleanup", duration_minutes: 40, price_inr: 1100, category: "Skin" },
      { id: "svc-spa", name: "Nourishing Scalp & Hair Spa", duration_minutes: 50, price_inr: 1800, category: "Ritual" },
      { id: "svc-combo", name: "Pune Glow & Grooming Combo", duration_minutes: 120, price_inr: 4999, category: "Packages" }
    ],
    staff: [
      {
        id: "stf-elise",
        name: "Élise Laurent",
        role: "Creative Director",
        email: "elise@maisonelise.com",
        password: "staff123",
        photo: "https://images.unsplash.com/photo-1580618672591-eb180b1a973f?auto=format&fit=crop&w=300&q=80",
        is_active: true,
        services: ["svc-cut", "svc-men", "svc-color", "svc-keratin", "svc-combo"]
      },
      {
        id: "stf-ananya",
        name: "Ananya Rao",
        role: "Senior Stylist",
        email: "ananya@maisonelise.com",
        password: "staff123",
        photo: "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=300&q=80",
        is_active: true,
        services: ["svc-cut", "svc-men", "svc-spa", "svc-keratin", "svc-combo"]
      },
      {
        id: "stf-meera",
        name: "Meera Nair",
        role: "Skin & Ritual Specialist",
        email: "meera@maisonelise.com",
        password: "staff123",
        photo: "https://images.unsplash.com/photo-1567532939604-b6b5b0db2604?auto=format&fit=crop&w=300&q=80",
        is_active: true,
        services: ["svc-facial", "svc-detan", "svc-spa", "svc-combo"]
      }
    ],
    appointments: [],
    notifications: []
  };
}

function readDb() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_PATH)) {
    const initial = defaultData();
    fs.writeFileSync(DB_PATH, JSON.stringify(initial, null, 2));
    return initial;
  }
  const db = JSON.parse(fs.readFileSync(DB_PATH, "utf8"));
  if (!db.admin) db.admin = defaultData().admin;
  if (!Array.isArray(db.admins) || db.admins.length === 0) {
    db.admins = [{ id: "adm-main", name: db.admin.name, email: db.admin.email, password: db.admin.password }];
  }
  let migrated = false;
  db.admins.forEach((a) => {
    if (a.password && !String(a.password).startsWith("scrypt$")) {
      a.password = hashPassword(a.password);
      migrated = true;
    }
  });
  db.staff.forEach((s) => {
    if (s.password && !String(s.password).startsWith("scrypt$")) {
      s.password = hashPassword(s.password);
      migrated = true;
    }
  });
  if (!db.notifications) db.notifications = [];
  if (migrated) writeDb(db);
  return db;
}

function writeDb(db) {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2));
}

function salonTodayKey() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date());
  const v = {};
  parts.forEach((p) => { v[p.type] = p.value; });
  return `${v.year}-${v.month}-${v.day}`;
}

function formatTime(isoString) {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "numeric",
    minute: "2-digit",
    hour12: true
  }).format(new Date(isoString));
}

function requireAuth(role, strictRole) {
  return (req, res, next) => {
    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : null;
    const session = token ? sessions.get(token) : null;
    if (!session || session.expiresAt <= Date.now()) {
      if (token && session) { sessions.delete(token); saveSessions(); }
      return res.status(401).json({ error: "Please sign in first." });
    }
    if (role && session.role !== role && (strictRole || session.role !== "admin")) {
      return res.status(403).json({ error: "Permission denied." });
    }
    req.session = session;
    req.authToken = token;
    next();
  };
}

function computeNextSlot(db, dateKey, serviceId, staffId) {
  const service = db.services.find((s) => s.id === serviceId);
  if (!service) return null;

  const candidates = db.staff.filter(
    (st) => st.is_active !== false && st.services.includes(serviceId) && (!staffId || st.id === staffId)
  );
  if (candidates.length === 0) return null;

  const openHour = 10;
  const closeHour = 21;
  const now = new Date();

  let best = null;
  for (const member of candidates) {
    const dayAppointments = db.appointments
      .filter((a) => a.date === dateKey && a.staff_id === member.id && a.status !== "cancelled" && a.status !== "completed")
      .sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at));

    let cursor = new Date(`${dateKey}T${String(openHour).padStart(2, "0")}:00:00+05:30`);
    if (cursor < now) {
      const rounded = new Date(Math.ceil(now.getTime() / (5 * 60000)) * (5 * 60000));
      if (rounded > cursor) cursor = rounded;
    }

    for (const appt of dayAppointments) {
      const apptStart = new Date(appt.starts_at);
      const apptEnd = new Date(apptStart.getTime() + appt.duration_minutes * 60000);
      const proposedEnd = new Date(cursor.getTime() + service.duration_minutes * 60000);
      if (proposedEnd <= apptStart) break;
      if (cursor < apptEnd) cursor = apptEnd;
    }

    const closing = new Date(`${dateKey}T${String(closeHour).padStart(2, "0")}:00:00+05:30`);
    const end = new Date(cursor.getTime() + service.duration_minutes * 60000);
    if (end <= closing && (!best || cursor < new Date(best.starts_at))) {
      best = {
        starts_at: cursor.toISOString(),
        staff_id: member.id,
        staff_name: member.name,
        duration_minutes: service.duration_minutes,
        queue_count: dayAppointments.length
      };
    }
  }
  return best;
}

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, service: "maison-elise-api" });
});

// Public catalog with active staff queue stats for customer booking
app.get("/api/catalog", (req, res) => {
  const db = readDb();
  const dateKey = req.query.date || salonTodayKey();
  const staff = db.staff.map((st) => {
    const activeQueue = db.appointments.filter(
      (a) => a.date === dateKey && a.staff_id === st.id && a.status !== "cancelled" && a.status !== "completed"
    );
    const waitMinutes = activeQueue.reduce((sum, a) => sum + (a.duration_minutes || 0), 0);
    return {
      id: st.id,
      name: st.name,
      role: st.role,
      photo: st.photo || "",
      is_active: st.is_active !== false,
      queue_count: activeQueue.length,
      wait_minutes: waitMinutes,
      services: st.services.map((sid) => ({ service_id: sid }))
    };
  });
  res.json({ services: db.services, staff });
});

app.get("/api/next-slot", (req, res) => {
  const { date, serviceId, staffId } = req.query;
  if (!date || !serviceId) {
    return res.status(400).json({ error: "date and serviceId are required" });
  }
  const db = readDb();
  const slot = computeNextSlot(db, date, serviceId, staffId === "any" ? null : staffId);
  res.json({ slot });
});

app.post("/api/otp/send", async (req, res) => {
  const { phone, name } = req.body || {};
  const cleanPhone = normalizePhone(phone);
  if (cleanPhone.length < 10) {
    return res.status(400).json({ error: "Please enter a valid WhatsApp phone number." });
  }
  const code = String(crypto.randomInt(100000, 999999));
  otpStore.set(cleanPhone, { code, expiresAt: Date.now() + 5 * 60000 });

  const db = readDb();
  const waMessage = `Hello ${String(name || "Guest").trim()}, your Maison Élise booking verification OTP is ${code}. Valid for 5 minutes.`;

  if (waService.getWhatsAppStatus().status === "connected") {
    try {
      await waService.sendWhatsAppText(cleanPhone, waMessage);
      return res.json({ ok: true, mode: "whatsapp_qr", phone: cleanPhone });
    } catch (err) {
      return res.status(502).json({ error: "Could not send WhatsApp OTP: " + err.message });
    }
  }

  const waToken = (db.whatsapp && db.whatsapp.token) || process.env.WHATSAPP_TOKEN;
  const waPhoneId = (db.whatsapp && db.whatsapp.phone_id) || process.env.WHATSAPP_PHONE_ID;

  if (waToken && waPhoneId) {
    try {
      const apiRes = await fetch(`https://graph.facebook.com/v20.0/${waPhoneId}/messages`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${waToken}`
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to: cleanPhone,
          type: "text",
          text: { body: waMessage }
        })
      });
      if (!apiRes.ok) {
        const errBody = await apiRes.text();
        return res.status(502).json({ error: "WhatsApp API error: " + errBody });
      }
      return res.json({ ok: true, mode: "whatsapp_cloud", phone: cleanPhone });
    } catch (err) {
      return res.status(502).json({ error: "Could not send WhatsApp OTP: " + err.message });
    }
  }

  res.json({
    ok: true,
    mode: "demo",
    phone: cleanPhone,
    demoOtp: code,
    whatsappUrl: `https://wa.me/${cleanPhone}?text=${encodeURIComponent(waMessage)}`
  });
});

app.post("/api/otp/verify", (req, res) => {
  const { phone, code } = req.body || {};
  const cleanPhone = normalizePhone(phone);
  const record = otpStore.get(cleanPhone);
  if (!record || Date.now() > record.expiresAt) {
    otpStore.delete(cleanPhone);
    return res.status(400).json({ error: "OTP expired or not requested. Please request a new OTP." });
  }
  if (String(code || "").trim() !== record.code) {
    return res.status(400).json({ error: "Invalid OTP. Please check and try again." });
  }
  otpStore.delete(cleanPhone);
  const verificationToken = crypto.randomUUID();
  verifiedTokens.set(verificationToken, { phone: cleanPhone, expiresAt: Date.now() + 10 * 60000 });
  res.json({ ok: true, verificationToken });
});

app.post("/api/book", (req, res) => {
  const { date, serviceId, staffId, guestName, guestPhone } = req.body || {};
  if (!date || !serviceId || !guestName || !guestPhone) {
    return res.status(400).json({ error: "Missing required booking fields." });
  }
  const cleanPhone = normalizePhone(guestPhone);
  const db = readDb();
  const service = db.services.find((s) => s.id === serviceId);
  if (!service) return res.status(404).json({ error: "Service not found." });

  const slot = computeNextSlot(db, date, serviceId, staffId === "any" ? null : staffId);
  if (!slot) {
    return res.status(409).json({ error: "No active stylist is available for this choice." });
  }

  const dayAppts = db.appointments.filter((a) => a.date === date);
  const token = dayAppts.length + 1;
  const appointment = {
    id: crypto.randomUUID(),
    token,
    date,
    service_id: service.id,
    service_name: service.name,
    price_inr: service.price_inr || 0,
    duration_minutes: service.duration_minutes,
    staff_id: slot.staff_id,
    staff_name: slot.staff_name,
    starts_at: slot.starts_at,
    guest_name: String(guestName).trim(),
    guest_phone: String(guestPhone).trim(),
    status: "booked",
    created_at: new Date().toISOString()
  };

  db.appointments.push(appointment);
  db.notifications.unshift({
    id: crypto.randomUUID(),
    staff_id: appointment.staff_id,
    message: `New booking #${appointment.token}: ${appointment.guest_name} for ${appointment.service_name} at ${formatTime(appointment.starts_at)}`,
    created_at: new Date().toISOString(),
    read: false
  });
  writeDb(db);

  if (waService.getWhatsAppStatus().status === "connected" && cleanPhone) {
    const confirmMsg = `Hello ${appointment.guest_name}, your Maison Élise appointment is confirmed! Ticket #${appointment.token} · ${appointment.service_name} with ${appointment.staff_name} at ${formatTime(appointment.starts_at)}.`;
    waService.sendWhatsAppText(cleanPhone, confirmMsg).catch(() => {});
  }

  res.status(201).json({
    appointment_id: appointment.id,
    booking_code: "EL-" + appointment.id.slice(0, 4).toUpperCase(),
    token: appointment.token,
    service_name: appointment.service_name,
    price_inr: appointment.price_inr,
    staff_name: appointment.staff_name,
    starts_at: appointment.starts_at,
    duration_minutes: appointment.duration_minutes
  });
});

app.post("/api/appointments/:id/cancel", (req, res) => {
  const db = readDb();
  const appt = db.appointments.find((a) => a.id === req.params.id);
  if (!appt) return res.status(404).json({ error: "Appointment not found." });
  appt.status = "cancelled";
  writeDb(db);
  res.json({ ok: true, id: appt.id, status: appt.status });
});

app.get("/api/queue", (req, res) => {
  const date = req.query.date || salonTodayKey();
  const db = readDb();
  const dayAppts = db.appointments
    .filter((a) => a.date === date)
    .sort((a, b) => a.token - b.token);

  res.json({
    booked_count: dayAppts.filter((a) => a.status !== "cancelled").length,
    next_token: dayAppts.length + 1,
    appointments: dayAppts.map((a) => ({
      token: a.token,
      time: formatTime(a.starts_at),
      staff_name: a.staff_name,
      status: a.status
    }))
  });
});

// Unified Auth for Admin & Staff (Rate-Limited + Scrypt Hashed + Expiring Sessions)
app.post("/api/auth/login", (req, res) => {
  const clientIp = req.ip || req.socket.remoteAddress || "unknown";
  const attempt = loginAttempts.get(clientIp);
  if (attempt && attempt.lockedUntil > Date.now()) {
    const mins = Math.ceil((attempt.lockedUntil - Date.now()) / 60000);
    return res.status(429).json({ error: `Too many failed attempts. Please try again in ${mins} minute(s).` });
  }

  const { email, password, expectedRole } = req.body || {};
  const db = readDb();
  const cleanEmail = String(email || "").trim().toLowerCase();

  const envEmail = process.env.ADMIN_EMAIL ? process.env.ADMIN_EMAIL.toLowerCase() : null;
  const envPass = process.env.ADMIN_PASSWORD || null;
  const matchedAdmin = (envEmail && envPass && cleanEmail === envEmail && password === envPass)
    ? { id: "adm-env", name: "Salon Owner (Admin)", email: envEmail }
    : db.admins.find((a) => (a.email || "").toLowerCase() === cleanEmail && verifyPassword(password, a.password));

  if (matchedAdmin) {
    if (expectedRole && expectedRole !== "admin") {
      return res.status(403).json({ error: "This is an Admin account. Please sign in from the Admin Panel." });
    }
    loginAttempts.delete(clientIp);
    const token = crypto.randomUUID();
    const sess = { role: "admin", id: matchedAdmin.id, name: matchedAdmin.name, email: matchedAdmin.email, expiresAt: Date.now() + SESSION_TTL_MS };
    sessions.set(token, sess);
    saveSessions();
    return res.json({ token, role: "admin", user: { id: matchedAdmin.id, name: matchedAdmin.name, email: matchedAdmin.email } });
  }

  const staffMember = db.staff.find(
    (s) => (s.email || "").toLowerCase() === cleanEmail && verifyPassword(password, s.password)
  );
  if (staffMember) {
    if (expectedRole && expectedRole !== "staff") {
      return res.status(403).json({ error: "This is a Staff account. Please sign in from the Staff Panel." });
    }
    loginAttempts.delete(clientIp);
    const token = crypto.randomUUID();
    const sess = { role: "staff", id: staffMember.id, name: staffMember.name, email: staffMember.email, expiresAt: Date.now() + SESSION_TTL_MS };
    sessions.set(token, sess);
    saveSessions();
    return res.json({
      token,
      role: "staff",
      user: { id: staffMember.id, name: staffMember.name, role: staffMember.role, email: staffMember.email, is_active: staffMember.is_active !== false }
    });
  }

  const cur = (attempt && attempt.lockedUntil > 0 && attempt.lockedUntil <= Date.now())
    ? { count: 0, lockedUntil: 0 }
    : (attempt || { count: 0, lockedUntil: 0 });
  cur.count += 1;
  if (cur.count >= MAX_LOGIN_FAILS) {
    cur.lockedUntil = Date.now() + LOCKOUT_MS;
    cur.count = 0;
  }
  loginAttempts.set(clientIp, cur);
  res.status(401).json({ error: "Invalid email or password." });
});

app.post("/api/auth/logout", (req, res) => {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (token && sessions.has(token)) {
    sessions.delete(token);
    saveSessions();
  }
  res.json({ ok: true });
});

// Staff Dashboard (strictly isolated to the signed-in staff member)
app.get("/api/staff/dashboard", requireAuth("staff", true), (req, res) => {
  const db = readDb();
  const staffId = req.session.id;
  const member = db.staff.find((s) => s.id === staffId);
  if (!member) return res.status(404).json({ error: "Staff profile not found." });

  const today = salonTodayKey();
  const appointments = db.appointments
    .filter((a) => a.staff_id === staffId && a.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date) || a.token - b.token);

  const notifications = db.notifications
    .filter((n) => n.staff_id === staffId)
    .slice(0, 15);

  const todayRevenue = appointments
    .filter((a) => a.date === today && a.status === "completed")
    .reduce((sum, a) => sum + (a.price_inr || 0), 0);

  res.json({
    staff: { id: member.id, name: member.name, role: member.role, photo: member.photo, is_active: member.is_active !== false },
    revenue_today: todayRevenue,
    appointments,
    notifications
  });
});

app.post("/api/staff/appointments/:id/note", requireAuth("staff"), (req, res) => {
  const db = readDb();
  const appt = db.appointments.find((a) => a.id === req.params.id);
  if (!appt) return res.status(404).json({ error: "Appointment not found." });
  if (req.session.role !== "admin" && appt.staff_id !== req.session.id) {
    return res.status(403).json({ error: "Not your appointment." });
  }
  appt.note = String((req.body && req.body.note) || "").trim();
  writeDb(db);
  res.json({ ok: true, note: appt.note });
});

app.post("/api/staff/toggle-active", requireAuth("staff", true), (req, res) => {
  const db = readDb();
  const member = db.staff.find((s) => s.id === req.session.id);
  if (!member) return res.status(404).json({ error: "Staff not found." });
  member.is_active = Boolean(req.body.is_active);
  writeDb(db);
  res.json({ ok: true, is_active: member.is_active });
});

app.post("/api/staff/appointments/:id/status", requireAuth("staff"), async (req, res) => {
  const { status } = req.body || {};
  const db = readDb();
  const appt = db.appointments.find((a) => a.id === req.params.id);
  if (!appt) return res.status(404).json({ error: "Appointment not found." });
  if (req.session.role !== "admin" && appt.staff_id !== req.session.id) {
    return res.status(403).json({ error: "Not your appointment." });
  }
  appt.status = status;
  writeDb(db);

  let nextCustomerWhatsapp = null;
  if (status === "completed") {
    const nextAppt = db.appointments
      .filter((a) => a.date === appt.date && a.staff_id === appt.staff_id && (a.status === "booked" || a.status === "arrived"))
      .sort((a, b) => a.token - b.token)[0];
    if (nextAppt) {
      const cleanPhone = normalizePhone(nextAppt.guest_phone);
      const msg = `Hello ${nextAppt.guest_name}, your Maison Élise appointment (Ticket #${nextAppt.token} for ${nextAppt.service_name} with ${nextAppt.staff_name}) is ready now! Please come to the salon.`;
      let autoSent = false;
      if (waService.getWhatsAppStatus().status === "connected" && cleanPhone) {
        try {
          await waService.sendWhatsAppText(cleanPhone, msg);
          autoSent = true;
        } catch (_e) {}
      }
      nextCustomerWhatsapp = {
        guest_name: nextAppt.guest_name,
        guest_phone: nextAppt.guest_phone,
        token: nextAppt.token,
        autoSent,
        message: msg,
        whatsapp_url: `https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`
      };
    }
  }

  res.json({ ok: true, appointment: appt, nextCustomerWhatsapp });
});

// Admin Dashboard & CRUD
app.get("/api/admin/overview", requireAuth("admin"), (_req, res) => {
  const db = readDb();
  const today = salonTodayKey();
  const allAppts = db.appointments.slice().sort((a, b) => b.date.localeCompare(a.date) || b.token - a.token);
  const todayAppts = db.appointments.filter((a) => a.date === today && a.status !== "cancelled");
  const completedAppts = todayAppts.filter((a) => a.status === "completed");
  const totalRevenueToday = completedAppts.reduce((sum, a) => sum + (a.price_inr || 0), 0);
  const totalRevenueAll = db.appointments
    .filter((a) => a.status === "completed")
    .reduce((sum, a) => sum + (a.price_inr || 0), 0);

  const customerMap = new Map();
  allAppts.forEach((a) => {
    const key = (a.guest_phone || a.guest_name || "unknown").trim();
    const existing = customerMap.get(key) || {
      name: a.guest_name,
      phone: a.guest_phone,
      stylists: [],
      services: [],
      visits: 0,
      completed_visits: 0,
      total_spent: 0,
      last_visit: a.date
    };
    if (a.staff_name && !existing.stylists.includes(a.staff_name)) {
      existing.stylists.push(a.staff_name);
    }
    if (a.service_name && !existing.services.includes(a.service_name)) {
      existing.services.push(a.service_name);
    }
    existing.visits += 1;
    if (a.status === "completed") {
      existing.completed_visits += 1;
      existing.total_spent += a.price_inr || 0;
    }
    if (a.date > existing.last_visit) existing.last_visit = a.date;
    customerMap.set(key, existing);
  });

  const staffStats = db.staff.map((st) => {
    const stAppts = todayAppts.filter((a) => a.staff_id === st.id);
    const stCompleted = stAppts.filter((a) => a.status === "completed");
    return {
      id: st.id,
      name: st.name,
      role: st.role,
      email: st.email,
      photo: st.photo,
      is_active: st.is_active !== false,
      services: st.services,
      total_today: stAppts.length,
      completed_today: stCompleted.length,
      revenue_today: stCompleted.reduce((sum, a) => sum + (a.price_inr || 0), 0)
    };
  });

  const dailyChart = [];
  for (let i = 6; i >= 0; i--) {
    const dt = new Date(Date.now() - i * 86400000);
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit"
    }).formatToParts(dt);
    const pv = {};
    parts.forEach((p) => { pv[p.type] = p.value; });
    const key = `${pv.year}-${pv.month}-${pv.day}`;
    const dayList = db.appointments.filter((a) => a.date === key && a.status !== "cancelled");
    const rev = dayList.filter((a) => a.status === "completed").reduce((s, a) => s + (a.price_inr || 0), 0);
    dailyChart.push({ date: key, label: key.slice(5), bookings: dayList.length, revenue: rev });
  }

  const monthPrefix = today.slice(0, 7);
  const monthRevenue = db.appointments
    .filter((a) => a.status === "completed" && String(a.date || "").startsWith(monthPrefix))
    .reduce((sum, a) => sum + (a.price_inr || 0), 0);
  const pendingToday = todayAppts.filter((a) => a.status === "booked" || a.status === "arrived" || a.status === "in_service").length;
  const nonCancelledAll = db.appointments.filter((a) => a.status !== "cancelled");
  const completionRate = nonCancelledAll.length
    ? Math.round((db.appointments.filter((a) => a.status === "completed").length / nonCancelledAll.length) * 100)
    : 0;

  const todayAllWithCancelled = db.appointments.filter((a) => a.date === today);
  const statusCounts = {
    booked: todayAllWithCancelled.filter((a) => a.status === "booked").length,
    arrived: todayAllWithCancelled.filter((a) => a.status === "arrived").length,
    in_service: todayAllWithCancelled.filter((a) => a.status === "in_service").length,
    completed: todayAllWithCancelled.filter((a) => a.status === "completed").length,
    cancelled: todayAllWithCancelled.filter((a) => a.status === "cancelled").length
  };

  const svcTotals = {};
  nonCancelledAll.forEach((a) => {
    if (!svcTotals[a.service_name]) svcTotals[a.service_name] = { name: a.service_name, bookings: 0, revenue: 0 };
    svcTotals[a.service_name].bookings += 1;
    if (a.status === "completed") svcTotals[a.service_name].revenue += (a.price_inr || 0);
  });
  const topServices = Object.values(svcTotals)
    .sort((a, b) => b.bookings - a.bookings || b.revenue - a.revenue)
    .slice(0, 5);

  res.json({
    services: db.services,
    staff: staffStats,
    admins: db.admins.map((a) => ({ id: a.id, name: a.name, email: a.email })),
    appointments: todayAppts.sort((a, b) => a.token - b.token).map((a) => Object.assign({}, a, { time: formatTime(a.starts_at) })),
    all_appointments: allAppts.map((a) => Object.assign({}, a, { time: formatTime(a.starts_at) })),
    customers: Array.from(customerMap.values()),
    notifications: db.notifications.slice(0, 20),
    daily_chart: dailyChart,
    top_services: topServices,
    status_counts: statusCounts,
    summary: {
      total_bookings_today: todayAppts.length,
      completed_today: completedAppts.length,
      pending_today: pendingToday,
      revenue_today: totalRevenueToday,
      month_revenue: monthRevenue,
      total_revenue_all: totalRevenueAll,
      completion_rate: completionRate,
      total_customers: customerMap.size,
      active_staff_count: db.staff.filter((s) => s.is_active !== false).length
    },
    whatsapp_configured: Boolean(waService.getWhatsAppStatus().status === "connected" || (db.whatsapp && db.whatsapp.token && db.whatsapp.phone_id) || (process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_ID)),
    whatsapp_phone_id: (db.whatsapp && db.whatsapp.phone_id) || "",
    whatsapp_qr: waService.getWhatsAppStatus()
  });
});

app.get("/api/admin/whatsapp/status", requireAuth("admin"), (_req, res) => {
  res.json(waService.getWhatsAppStatus());
});

app.post("/api/admin/whatsapp/connect", requireAuth("admin"), async (_req, res) => {
  try {
    const st = await waService.startWhatsApp();
    res.json(st);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/admin/whatsapp/disconnect", requireAuth("admin"), async (_req, res) => {
  const st = await waService.disconnectWhatsApp();
  res.json(st);
});

app.post("/api/admin/whatsapp", requireAuth("admin"), (req, res) => {
  const { phone_id, token } = req.body || {};
  const db = readDb();
  db.whatsapp = {
    phone_id: String(phone_id || "").trim(),
    token: String(token || "").trim()
  };
  writeDb(db);
  res.json({ ok: true, configured: Boolean(db.whatsapp.phone_id && db.whatsapp.token) });
});

app.post("/api/admin/services", requireAuth("admin"), (req, res) => {
  const { name, duration_minutes, price_inr, category } = req.body || {};
  if (!name || !duration_minutes || price_inr == null) {
    return res.status(400).json({ error: "Name, duration, and price are required." });
  }
  const db = readDb();
  const service = {
    id: "svc-" + crypto.randomUUID().slice(0, 8),
    name: String(name).trim(),
    duration_minutes: Number(duration_minutes),
    price_inr: Number(price_inr),
    category: String(category || "General").trim()
  };
  db.services.push(service);
  writeDb(db);
  res.status(201).json({ service });
});

app.put("/api/admin/services/:id", requireAuth("admin"), (req, res) => {
  const db = readDb();
  const svc = db.services.find((s) => s.id === req.params.id);
  if (!svc) return res.status(404).json({ error: "Service not found." });
  const { name, duration_minutes, price_inr, category } = req.body || {};
  if (name) svc.name = String(name).trim();
  if (category) svc.category = String(category).trim();
  if (duration_minutes != null) svc.duration_minutes = Number(duration_minutes);
  if (price_inr != null) svc.price_inr = Number(price_inr);
  writeDb(db);
  res.json({ ok: true, service: svc });
});

app.delete("/api/admin/services/:id", requireAuth("admin"), (req, res) => {
  const db = readDb();
  db.services = db.services.filter((s) => s.id !== req.params.id);
  writeDb(db);
  res.json({ ok: true });
});

app.get("/api/admin/staff/:id/history", requireAuth("admin"), (req, res) => {
  const db = readDb();
  const member = db.staff.find((s) => s.id === req.params.id);
  if (!member) return res.status(404).json({ error: "Staff not found." });

  const fromDate = req.query.from ? String(req.query.from).trim() : "";
  const toDate = req.query.to ? String(req.query.to).trim() : "";
  const today = salonTodayKey();

  const appts = db.appointments
    .filter((a) => a.staff_id === member.id)
    .filter((a) => (!fromDate || a.date >= fromDate) && (!toDate || a.date <= toDate))
    .sort((a, b) => b.date.localeCompare(a.date) || b.token - a.token)
    .map((a) => Object.assign({}, a, { time: formatTime(a.starts_at) }));

  const completed = appts.filter((a) => a.status === "completed");
  const cancelled = appts.filter((a) => a.status === "cancelled");
  const todayCompleted = completed.filter((a) => a.date === today);
  const totalRevenue = completed.reduce((sum, a) => sum + (a.price_inr || 0), 0);
  const totalMinutes = completed.reduce((sum, a) => sum + (a.duration_minutes || 0), 0);

  const serviceBreakdown = {};
  appts.forEach((a) => {
    if (a.status === "cancelled") return;
    if (!serviceBreakdown[a.service_name]) {
      serviceBreakdown[a.service_name] = { count: 0, revenue: 0 };
    }
    serviceBreakdown[a.service_name].count += 1;
    if (a.status === "completed") serviceBreakdown[a.service_name].revenue += (a.price_inr || 0);
  });

  res.json({
    staff: {
      id: member.id,
      name: member.name,
      role: member.role,
      email: member.email,
      photo: member.photo || "",
      is_active: member.is_active !== false
    },
    range: { from: fromDate || null, to: toDate || null },
    stats: {
      total_bookings: appts.length,
      completed_count: completed.length,
      cancelled_count: cancelled.length,
      total_revenue: totalRevenue,
      today_revenue: todayCompleted.reduce((sum, a) => sum + (a.price_inr || 0), 0),
      total_minutes_worked: totalMinutes,
      avg_ticket: completed.length ? Math.round(totalRevenue / completed.length) : 0
    },
    service_breakdown: Object.entries(serviceBreakdown).map(([name, info]) => ({
      name,
      count: info.count,
      revenue: info.revenue
    })),
    appointments: appts
  });
});

app.delete("/api/admin/staff/:id", requireAuth("admin"), (req, res) => {
  const db = readDb();
  db.staff = db.staff.filter((s) => s.id !== req.params.id);
  writeDb(db);
  res.json({ ok: true });
});

app.post("/api/admin/admins", requireAuth("admin"), (req, res) => {
  const { name, email, password } = req.body || {};
  if (!name || !email || !password) {
    return res.status(400).json({ error: "Name, email, and password are required." });
  }
  const db = readDb();
  const cleanEmail = String(email).trim().toLowerCase();
  if (
    db.admins.some((a) => (a.email || "").toLowerCase() === cleanEmail) ||
    db.staff.some((s) => (s.email || "").toLowerCase() === cleanEmail)
  ) {
    return res.status(409).json({ error: "An account with this email already exists." });
  }
  const newAdmin = {
    id: "adm-" + crypto.randomUUID().slice(0, 8),
    name: String(name).trim(),
    email: cleanEmail,
    password: hashPassword(password)
  };
  db.admins.push(newAdmin);
  writeDb(db);
  res.status(201).json({ admin: { id: newAdmin.id, name: newAdmin.name, email: newAdmin.email } });
});

app.delete("/api/admin/admins/:id", requireAuth("admin"), (req, res) => {
  const db = readDb();
  if (db.admins.length <= 1) {
    return res.status(400).json({ error: "At least one Admin account must remain." });
  }
  db.admins = db.admins.filter((a) => a.id !== req.params.id);
  writeDb(db);
  res.json({ ok: true });
});

app.post("/api/admin/staff", requireAuth("admin"), (req, res) => {
  const { name, role, email, password, photo, services } = req.body || {};
  if (!name || !email || !password) {
    return res.status(400).json({ error: "Name, email, and password are required." });
  }
  const db = readDb();
  if (db.staff.some((s) => (s.email || "").toLowerCase() === String(email).trim().toLowerCase())) {
    return res.status(409).json({ error: "A staff account with this email already exists." });
  }
  const member = {
    id: "stf-" + crypto.randomUUID().slice(0, 8),
    name: String(name).trim(),
    role: String(role || "Stylist").trim(),
    email: String(email).trim().toLowerCase(),
    password: hashPassword(password),
    photo: String(photo || "").trim(),
    is_active: true,
    services: Array.isArray(services) ? services : []
  };
  db.staff.push(member);
  writeDb(db);
  res.status(201).json({ staff: { id: member.id, name: member.name, role: member.role, email: member.email, photo: member.photo, is_active: member.is_active, services: member.services } });
});

app.post("/api/admin/staff/:id/toggle", requireAuth("admin"), (req, res) => {
  const db = readDb();
  const member = db.staff.find((s) => s.id === req.params.id);
  if (!member) return res.status(404).json({ error: "Staff not found." });
  member.is_active = Boolean(req.body.is_active);
  writeDb(db);
  res.json({ ok: true, is_active: member.is_active });
});

app.listen(PORT, () => {
  console.log(`Maison Élise server running at http://localhost:${PORT}`);
  waService.initIfSaved();
});
