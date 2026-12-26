(function () {
  "use strict";

  const SESSION_KEY = "maison_elise_session";
  const i18n = window.PUNE_I18N;
  let authSession = null;
  let currentAdminTab = "overview";
  function t(key, vars) { return i18n ? i18n.t(key, vars) : key; }
  try {
    authSession = JSON.parse(localStorage.getItem(SESSION_KEY) || "null");
  } catch (_e) {
    authSession = null;
  }

  let lastAdminData = null;
  let lastStaffData = null;
  let selectedHistStaffId = null;
  let lastStaffHistData = null;
  let syncTimer = null;
  let waPollTimer = null;
  let lastNotifCount = null;

  const routePath = window.location.pathname.replace(/\/+$/, "").toLowerCase();
  const portalMode = routePath.endsWith("/admin") ? "admin" : (routePath.endsWith("/staff") ? "staff" : "auto");

  function setSession(sess) {
    authSession = sess || null;
    try {
      if (sess) localStorage.setItem(SESSION_KEY, JSON.stringify(sess));
      else localStorage.removeItem(SESSION_KEY);
    } catch (_e) {}
  }

  function showToast(msg, isError) {
    const el = document.getElementById("portal-toast");
    el.textContent = msg;
    el.classList.toggle("is-error", Boolean(isError));
    el.classList.add("is-visible");
    window.clearTimeout(showToast.tid);
    showToast.tid = window.setTimeout(function () {
      el.classList.remove("is-visible", "is-error");
    }, 3800);
  }

  function playChime() {
    try {
      const soundToggle = document.getElementById("admin-sound-toggle");
      if (soundToggle && !soundToggle.checked) return;
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(1175, ctx.currentTime + 0.14);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.36);
    } catch (_e) {}
  }

  function salonDateKey(date) {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit"
    }).formatToParts(date);
    const v = {};
    parts.forEach(function (p) { v[p.type] = p.value; });
    return v.year + "-" + v.month + "-" + v.day;
  }

  function addDays(dateKey, days) {
    const p = dateKey.split("-").map(Number);
    return new Date(Date.UTC(p[0], p[1] - 1, p[2] + days)).toISOString().slice(0, 10);
  }

  function timeLabel(iso) {
    const locale = i18n ? i18n.localeTag() : "en-IN";
    return new Intl.DateTimeFormat(locale, {
      timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit", hour12: true
    }).format(new Date(iso));
  }

  function statusLabel(st) {
    return t("status." + st);
  }

  async function api(path, opts) {
    const headers = Object.assign({ "Content-Type": "application/json" }, (opts && opts.headers) || {});
    if (authSession && authSession.token) headers.Authorization = "Bearer " + authSession.token;
    const res = await fetch(path, Object.assign({}, opts || {}, { headers }));
    const data = await res.json().catch(function () { return {}; });
    if (!res.ok) {
      if (res.status === 401 && path !== "api/auth/login") {
        setSession(null);
        showLoginView();
      }
      throw new Error(data.error || "Request failed (" + res.status + ")");
    }
    return data;
  }

  function showLoginView() {
    if (syncTimer) { window.clearInterval(syncTimer); syncTimer = null; }
    lastNotifCount = null;
    document.getElementById("portal-login-view").hidden = false;
    document.getElementById("admin-view").hidden = true;
    document.getElementById("staff-view").hidden = true;

    const eyebrow = document.getElementById("portal-eyebrow");
    const title = document.getElementById("portal-title");
    const sub = document.getElementById("portal-subtitle");
    if (portalMode === "admin") {
      eyebrow.textContent = t("p.login.eyebrowAdmin");
      title.textContent = t("p.login.titleAdmin");
      sub.textContent = t("p.login.subAdmin");
    } else if (portalMode === "staff") {
      eyebrow.textContent = t("p.login.eyebrowStaff");
      title.textContent = t("p.login.titleStaff");
      sub.textContent = t("p.login.subStaff");
    } else {
      eyebrow.textContent = t("p.login.eyebrow");
      title.textContent = t("p.login.title");
      sub.textContent = t("p.login.sub");
    }
  }

  function startAutoSync() {
    if (syncTimer) window.clearInterval(syncTimer);
    syncTimer = window.setInterval(function () {
      if (!authSession) return;
      if (authSession.role === "admin") loadAdminDashboard(true).catch(function () {});
      else if (authSession.role === "staff") loadStaffDashboard(true).catch(function () {});
    }, 10000);
  }

  // ---------------- ADMIN RENDERING ----------------
  function renderWaQrState(st) {
    const badge = document.getElementById("wa-qr-badge");
    const connectBtn = document.getElementById("wa-qr-connect-btn");
    const disconnectBtn = document.getElementById("wa-qr-disconnect-btn");
    const qrBox = document.getElementById("wa-qr-box");
    const qrImg = document.getElementById("wa-qr-img");
    const sideBadge = document.getElementById("abadge-wa");
    if (!badge) return;

    if (st.status === "connected") {
      badge.textContent = "Connected: +" + (st.connectedNumber || "WhatsApp");
      if (sideBadge) sideBadge.textContent = "Live";
      connectBtn.hidden = true;
      disconnectBtn.hidden = false;
      qrBox.hidden = true;
      if (waPollTimer) { window.clearInterval(waPollTimer); waPollTimer = null; }
    } else if (st.status === "qr" && st.qrDataUrl) {
      badge.textContent = "Scan QR Code";
      connectBtn.hidden = false;
      disconnectBtn.hidden = true;
      qrImg.src = st.qrDataUrl;
      qrBox.hidden = false;
    } else if (st.status === "connecting") {
      badge.textContent = "Generating QR…";
      connectBtn.hidden = false;
      disconnectBtn.hidden = true;
    } else {
      badge.textContent = "Disconnected";
      connectBtn.hidden = false;
      disconnectBtn.hidden = true;
      qrBox.hidden = true;
    }
  }

  function renderAdminSections() {
    const data = lastAdminData;
    if (!data) return;
    const q = (document.getElementById("admin-search").value || "").trim().toLowerCase();

    document.getElementById("abadge-today").textContent = data.summary.total_bookings_today;
    document.getElementById("abadge-appts").textContent = (data.all_appointments || []).length;
    document.getElementById("abadge-customers").textContent = data.summary.total_customers || 0;
    document.getElementById("abadge-staff").textContent = data.staff.length;
    document.getElementById("abadge-services").textContent = data.services.length;
    document.getElementById("abadge-notifs").textContent = (data.notifications || []).length;
    document.getElementById("abadge-wa").textContent = data.whatsapp_configured ? "Live" : "Demo";
    document.getElementById("abadge-admins").textContent = (data.admins || []).length;

    const waPhoneInput = document.getElementById("wa-phone-id");
    if (waPhoneInput && !waPhoneInput.value && data.whatsapp_phone_id) waPhoneInput.value = data.whatsapp_phone_id;
    if (data.whatsapp_qr) renderWaQrState(data.whatsapp_qr);

    const waPill = document.getElementById("dash-wa-pill");
    if (waPill) {
      waPill.textContent = data.whatsapp_configured ? t("p.qa.waLive") : t("p.qa.waDemo");
    }

    const statusPillsEl = document.getElementById("admin-status-pills");
    if (statusPillsEl) {
      statusPillsEl.replaceChildren();
      const sc = data.status_counts || {};
      [
        { label: statusLabel("booked"), count: sc.booked || 0 },
        { label: statusLabel("arrived"), count: sc.arrived || 0 },
        { label: statusLabel("in_service"), count: sc.in_service || 0 },
        { label: t("status.completedAdmin"), count: sc.completed || 0 }
      ].forEach(function (item) {
        const pill = document.createElement("span");
        pill.className = "pill";
        pill.textContent = item.label + ": " + item.count;
        statusPillsEl.appendChild(pill);
      });
    }

    const statGrid = document.getElementById("admin-stat-grid");
    statGrid.replaceChildren();
    [
      { label: t("p.kpi.todayRev"), value: "₹" + Number(data.summary.revenue_today || 0).toLocaleString("en-IN") },
      { label: t("p.kpi.monthRev"), value: "₹" + Number(data.summary.month_revenue || 0).toLocaleString("en-IN") },
      { label: t("p.kpi.totalRev"), value: "₹" + Number(data.summary.total_revenue_all || 0).toLocaleString("en-IN") },
      { label: t("p.kpi.pendingToday"), value: data.summary.pending_today || 0 },
      { label: t("p.kpi.completion"), value: (data.summary.completion_rate || 0) + "%" },
      { label: t("p.kpi.totalCust"), value: data.summary.total_customers || 0 },
      { label: t("p.kpi.activeStaff"), value: data.summary.active_staff_count || 0 }
    ].forEach(function (st) {
      const card = document.createElement("div");
      card.className = "stat-card";
      const val = document.createElement("strong");
      val.textContent = String(st.value);
      const lbl = document.createElement("span");
      lbl.textContent = st.label;
      card.append(val, lbl);
      statGrid.appendChild(card);
    });

    const topSvcEl = document.getElementById("admin-top-services");
    if (topSvcEl) {
      topSvcEl.replaceChildren();
      const topList = data.top_services || [];
      if (topList.length === 0) {
        topSvcEl.innerHTML = "<small style='color:var(--muted);'>No service bookings recorded yet.</small>";
      } else {
        const maxBookings = Math.max.apply(null, topList.map(function (s) { return s.bookings || 0; }).concat([1]));
        topList.forEach(function (s) {
          const row = document.createElement("div");
          row.className = "svc-bar-row";
          const pct = Math.round((s.bookings / maxBookings) * 100);
          row.innerHTML =
            "<div class='svc-bar-head'><span>" + s.name + "</span><span>" + s.bookings + " bookings · ₹" + Number(s.revenue || 0).toLocaleString("en-IN") + "</span></div>" +
            "<div class='svc-bar-track'><div class='svc-bar-fill' style='width:" + pct + "%'></div></div>";
          topSvcEl.appendChild(row);
        });
      }
    }

    const dashQueueEl = document.getElementById("admin-dash-upcoming");
    if (dashQueueEl) {
      dashQueueEl.replaceChildren();
      const activeToday = (data.appointments || []).filter(function (a) {
        return a.status !== "completed" && a.status !== "cancelled";
      }).slice(0, 6);
      if (activeToday.length === 0) {
        dashQueueEl.innerHTML = "<p style='color:var(--muted);font-size:13.5px;margin:0;'>No pending appointments in today's queue.</p>";
      } else {
        activeToday.forEach(function (a) {
          const row = document.createElement("div");
          row.className = "staff-row";
          const info = document.createElement("span");
          info.innerHTML = "<strong>#" + a.token + " " + a.guest_name + "</strong><small>" + a.service_name + " · " + a.staff_name + " · " + a.time + "</small>";
          const doneBtn = document.createElement("button");
          doneBtn.type = "button";
          doneBtn.className = "button";
          doneBtn.style.cssText = "padding:6px 12px;font-size:12px;";
          doneBtn.textContent = t("p.staff.completeBtn");
          doneBtn.addEventListener("click", async function () {
            const res = await api("api/staff/appointments/" + encodeURIComponent(a.id) + "/status", {
              method: "POST",
              body: JSON.stringify({ status: "completed" })
            });
            if (res.nextCustomerWhatsapp) {
              document.getElementById("admin-wa-text").textContent =
                (res.nextCustomerWhatsapp.autoSent ? "WhatsApp sent to next customer: " : "Next customer: ") +
                res.nextCustomerWhatsapp.guest_name + " (Ticket #" + res.nextCustomerWhatsapp.token + ")";
              document.getElementById("admin-wa-link").href = res.nextCustomerWhatsapp.whatsapp_url;
              document.getElementById("admin-wa-banner").hidden = false;
            }
            showToast("Ticket #" + a.token + " completed.");
            await loadAdminDashboard();
          });
          row.append(info, doneBtn);
          dashQueueEl.appendChild(row);
        });
      }
    }

    const chartEl = document.getElementById("admin-revenue-chart");
    chartEl.replaceChildren();
    const chartData = data.daily_chart || [];
    const maxVal = Math.max.apply(null, chartData.map(function (c) { return c.revenue || 0; }).concat([100]));
    chartData.forEach(function (day) {
      const col = document.createElement("div");
      col.className = "mini-bar-col";
      const val = document.createElement("span");
      val.className = "mini-bar-val";
      val.textContent = day.revenue ? ("₹" + day.revenue) : (day.bookings ? day.bookings + "b" : "0");
      const bar = document.createElement("div");
      bar.className = "mini-bar";
      bar.style.height = Math.max(8, Math.round((day.revenue / maxVal) * 74)) + "%";
      bar.title = day.date + ": " + day.bookings + " bookings, ₹" + day.revenue;
      const lbl = document.createElement("span");
      lbl.className = "mini-bar-label";
      lbl.textContent = day.label;
      col.append(val, bar, lbl);
      chartEl.appendChild(col);
    });

    const walkinSvc = document.getElementById("walkin-service");
    const walkinStaff = document.getElementById("walkin-staff");
    const prevSvc = walkinSvc.value;
    walkinSvc.replaceChildren();
    data.services.forEach(function (s) {
      const opt = document.createElement("option");
      opt.value = s.id;
      opt.textContent = s.name + " · ₹" + s.price_inr;
      walkinSvc.appendChild(opt);
    });
    if (prevSvc) walkinSvc.value = prevSvc;

    const prevStf = walkinStaff.value;
    walkinStaff.replaceChildren();
    const anyOpt = document.createElement("option");
    anyOpt.value = "any";
    anyOpt.textContent = t("p.walkin.anySty");
    walkinStaff.appendChild(anyOpt);
    data.staff.filter(function (st) { return st.is_active; }).forEach(function (st) {
      const opt = document.createElement("option");
      opt.value = st.id;
      opt.textContent = st.name;
      walkinStaff.appendChild(opt);
    });
    const walkinDate = document.getElementById("walkin-date");
    if (walkinDate && !walkinDate.value) walkinDate.value = salonDateKey(new Date());
    refreshWalkinStaffOptions();
    refreshWalkinSlot();

    const daySchedule = document.getElementById("admin-day-schedule");
    daySchedule.replaceChildren();
    data.staff.forEach(function (st) {
      const col = document.createElement("div");
      col.className = "stylist-col";
      const head = document.createElement("div");
      head.className = "stylist-col-head";
      head.textContent = st.name;
      col.appendChild(head);
      const stAppts = (data.appointments || []).filter(function (a) { return a.staff_id === st.id; });
      if (stAppts.length === 0) {
        const emp = document.createElement("small");
        emp.style.color = "var(--muted)";
        emp.textContent = "No bookings today";
        col.appendChild(emp);
      } else {
        stAppts.forEach(function (a) {
          const blk = document.createElement("div");
          blk.className = "slot-block";
          blk.innerHTML = "<strong>" + a.service_name + "</strong><small>#" + a.token + " · " + a.guest_name + " · " + a.time + "</small>";
          col.appendChild(blk);
        });
      }
      daySchedule.appendChild(col);
    });

    const staffStats = document.getElementById("admin-staff-stats");
    staffStats.replaceChildren();
    data.staff.forEach(function (st) {
      const row = document.createElement("div");
      row.className = "staff-row";
      row.innerHTML = "<strong>" + st.name + "</strong><span>" + st.completed_today + " / " + st.total_today + " customers</span><span><strong>₹" + Number(st.revenue_today || 0).toLocaleString("en-IN") + "</strong></span>";
      staffStats.appendChild(row);
    });

    const apptDateFilter = (document.getElementById("admin-appt-date-filter").value || "").trim();
    const apptFilter = document.getElementById("admin-appt-status-filter").value;
    const apptsBody = document.getElementById("admin-appts-body");
    apptsBody.replaceChildren();
    const filteredAppts = (data.all_appointments || [])
      .filter(function (a) { return !apptDateFilter || a.date === apptDateFilter; })
      .filter(function (a) { return apptFilter === "all" || a.status === apptFilter; })
      .filter(function (a) { return !q || (a.guest_name + a.staff_name + a.service_name + "#" + a.token).toLowerCase().includes(q); });

    if (filteredAppts.length === 0) {
      apptsBody.innerHTML = "<tr><td colspan='7' style='text-align:center;color:var(--muted);padding:18px;'>No appointments match the selected filters.</td></tr>";
    }
    filteredAppts.forEach(function (a) {
        const tr = document.createElement("tr");
        tr.innerHTML =
          "<td><strong>#" + a.token + "</strong></td>" +
          "<td>" + a.date + "<br><small style='color:var(--muted)'>" + a.time + "</small></td>" +
          "<td>" + a.guest_name + "<br><small style='color:var(--muted)'>" + a.guest_phone + "</small></td>" +
          "<td>" + a.service_name + "</td>" +
          "<td>" + a.staff_name + "</td>" +
          "<td>₹" + Number(a.price_inr || 0).toLocaleString("en-IN") + "</td>" +
          "<td></td>";
        const sel = document.createElement("select");
        sel.className = "select-field";
        sel.style.cssText = "width:auto;padding:5px 8px;";
        ["booked", "arrived", "in_service", "completed", "cancelled"].forEach(function (st) {
          const o = document.createElement("option");
          o.value = st;
          o.textContent = statusLabel(st);
          sel.appendChild(o);
        });
        sel.value = a.status;
        sel.addEventListener("change", async function () {
          const res = await api("api/staff/appointments/" + encodeURIComponent(a.id) + "/status", {
            method: "POST",
            body: JSON.stringify({ status: sel.value })
          });
          if (res.nextCustomerWhatsapp) {
            document.getElementById("admin-wa-text").textContent =
              (res.nextCustomerWhatsapp.autoSent ? "WhatsApp sent to next customer: " : "Next customer: ") +
              res.nextCustomerWhatsapp.guest_name + " (Ticket #" + res.nextCustomerWhatsapp.token + ")";
            document.getElementById("admin-wa-link").href = res.nextCustomerWhatsapp.whatsapp_url;
            document.getElementById("admin-wa-banner").hidden = false;
          }
          await loadAdminDashboard();
        });
        tr.lastElementChild.appendChild(sel);
        apptsBody.appendChild(tr);
      });

    const custBody = document.getElementById("admin-customers-body");
    custBody.replaceChildren();
    (data.customers || [])
      .filter(function (c) { return !q || (c.name + c.phone + (c.stylists || []).join(" ") + (c.services || []).join(" ")).toLowerCase().includes(q); })
      .forEach(function (c) {
        const tr = document.createElement("tr");
        const stList = (c.stylists && c.stylists.length) ? c.stylists.join(", ") : "—";
        const svcList = (c.services && c.services.length) ? c.services.join(", ") : "—";
        tr.innerHTML =
          "<td><strong>" + c.name + "</strong></td><td>" + c.phone + "</td><td><span class='pill pill-accent'>" + stList + "</span></td><td>" + svcList + "</td><td>" + c.visits +
          "</td><td>" + c.completed_visits + "</td><td><strong>₹" + Number(c.total_spent || 0).toLocaleString("en-IN") + "</strong></td><td>" + c.last_visit + "</td>";
        custBody.appendChild(tr);
      });

    const svcBoxes = document.getElementById("new-staff-services");
    svcBoxes.replaceChildren();
    data.services.forEach(function (svc) {
      const lbl = document.createElement("label");
      lbl.style.cssText = "display:inline-flex;align-items:center;gap:4px;font-size:12.5px;";
      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.value = svc.id;
      cb.checked = true;
      lbl.append(cb, document.createTextNode(svc.name));
      svcBoxes.appendChild(lbl);
    });

    const staffList = document.getElementById("admin-staff-list");
    staffList.replaceChildren();
    data.staff
      .filter(function (st) { return !q || (st.name + st.email + st.role).toLowerCase().includes(q); })
      .forEach(function (st) {
        const row = document.createElement("div");
        row.className = "staff-row";
        const info = document.createElement("span");
        info.style.cursor = "pointer";
        info.innerHTML = "<strong>" + st.name + "</strong> <small>(" + st.email + " · " + st.role + ")</small>";
        info.addEventListener("click", function () { openAdminStaffHistory(st.id).catch(function (e) { showToast(e.message, true); }); });

        const histBtn = document.createElement("button");
        histBtn.type = "button";
        histBtn.className = "small-btn";
        histBtn.textContent = "History & Report";
        histBtn.addEventListener("click", function () { openAdminStaffHistory(st.id).catch(function (e) { showToast(e.message, true); }); });

        const toggleBtn = document.createElement("button");
        toggleBtn.type = "button";
        toggleBtn.className = "small-btn";
        toggleBtn.textContent = st.is_active ? "Active (Disable)" : "Inactive (Enable)";
        toggleBtn.addEventListener("click", async function () {
          await api("api/admin/staff/" + encodeURIComponent(st.id) + "/toggle", {
            method: "POST",
            body: JSON.stringify({ is_active: !st.is_active })
          });
          await loadAdminDashboard();
        });

        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "small-btn danger-ghost";
        delBtn.textContent = "Remove";
        delBtn.addEventListener("click", async function () {
          await api("api/admin/staff/" + encodeURIComponent(st.id), { method: "DELETE" });
          showToast("Staff removed.");
          await loadAdminDashboard();
        });

        const wrap = document.createElement("div");
        wrap.style.cssText = "display:flex;gap:6px;flex-wrap:wrap;";
        wrap.append(histBtn, toggleBtn, delBtn);
        row.append(info, wrap);
        staffList.appendChild(row);
      });

    const svcList = document.getElementById("admin-service-list");
    svcList.replaceChildren();
    data.services
      .filter(function (svc) { return !q || (svc.name + svc.category).toLowerCase().includes(q); })
      .forEach(function (svc) {
        const row = document.createElement("div");
        row.className = "staff-row";
        const info = document.createElement("span");
        info.textContent = svc.name + " · " + svc.category + " · ₹" + svc.price_inr + " · " + svc.duration_minutes + " min";
        const editBtn = document.createElement("button");
        editBtn.type = "button";
        editBtn.className = "small-btn";
        editBtn.textContent = "Edit ₹/min";
        editBtn.addEventListener("click", async function () {
          const newPrice = window.prompt("New price (₹) for " + svc.name + ":", String(svc.price_inr));
          if (newPrice === null) return;
          const newDur = window.prompt("New duration (minutes) for " + svc.name + ":", String(svc.duration_minutes));
          if (newDur === null) return;
          await api("api/admin/services/" + encodeURIComponent(svc.id), {
            method: "PUT",
            body: JSON.stringify({ price_inr: Number(newPrice), duration_minutes: Number(newDur) })
          });
          showToast("Service updated.");
          await loadAdminDashboard();
        });
        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "small-btn danger-ghost";
        delBtn.textContent = "Delete";
        delBtn.addEventListener("click", async function () {
          await api("api/admin/services/" + encodeURIComponent(svc.id), { method: "DELETE" });
          await loadAdminDashboard();
        });
        const wrap = document.createElement("div");
        wrap.style.cssText = "display:flex;gap:6px;";
        wrap.append(editBtn, delBtn);
        row.append(info, wrap);
        svcList.appendChild(row);
      });

    const notifsList = document.getElementById("admin-notifs-list");
    notifsList.replaceChildren();
    if (!data.notifications || data.notifications.length === 0) {
      const emp = document.createElement("div");
      emp.className = "notif-item";
      emp.textContent = "No booking notifications yet.";
      notifsList.appendChild(emp);
    } else {
      data.notifications.forEach(function (n) {
        const item = document.createElement("div");
        item.className = "notif-item";
        item.textContent = n.message;
        notifsList.appendChild(item);
      });
    }

    const adminsList = document.getElementById("admin-admins-list");
    adminsList.replaceChildren();
    (data.admins || []).forEach(function (adm) {
      const row = document.createElement("div");
      row.className = "staff-row";
      const info = document.createElement("span");
      info.innerHTML = "<strong>" + adm.name + "</strong> <small>(" + adm.email + ")</small>";
      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "small-btn danger-ghost";
      delBtn.textContent = "Remove";
      delBtn.disabled = (data.admins || []).length <= 1;
      delBtn.addEventListener("click", async function () {
        try {
          await api("api/admin/admins/" + encodeURIComponent(adm.id), { method: "DELETE" });
          showToast("Admin removed.");
          await loadAdminDashboard();
        } catch (err) {
          showToast(err.message, true);
        }
      });
      row.append(info, delBtn);
      adminsList.appendChild(row);
    });
  }

  async function openAdminStaffHistory(staffId, fromDate, toDate) {
    selectedHistStaffId = staffId;
    const fromInput = document.getElementById("staff-hist-from");
    const toInput = document.getElementById("staff-hist-to");
    const fromVal = fromDate !== undefined ? fromDate : fromInput.value;
    const toVal = toDate !== undefined ? toDate : toInput.value;
    if (fromDate !== undefined) fromInput.value = fromDate;
    if (toDate !== undefined) toInput.value = toDate;

    const params = new URLSearchParams();
    if (fromVal) params.set("from", fromVal);
    if (toVal) params.set("to", toVal);
    const qs = params.toString() ? "?" + params.toString() : "";

    const res = await api("api/admin/staff/" + encodeURIComponent(staffId) + "/history" + qs);
    lastStaffHistData = res;
    const panel = document.getElementById("admin-staff-history-panel");
    const photo = document.getElementById("staff-hist-photo");
    if (res.staff.photo) { photo.src = res.staff.photo; photo.hidden = false; } else { photo.hidden = true; }

    const rangeText = (fromVal || toVal) ? (" · Report: " + (fromVal || "Start") + " to " + (toVal || "Today")) : " · All Time";
    document.getElementById("staff-hist-name").textContent = res.staff.name;
    document.getElementById("staff-hist-meta").textContent =
      (res.staff.role || "Stylist") + " · " + res.staff.email + " · " + (res.staff.is_active ? "Active" : "Inactive") + rangeText;

    const statsEl = document.getElementById("staff-hist-stats");
    statsEl.replaceChildren();
    const hrs = Math.floor((res.stats.total_minutes_worked || 0) / 60);
    const mins = (res.stats.total_minutes_worked || 0) % 60;
    [
      { label: "Total Bookings", value: res.stats.total_bookings },
      { label: "Completed", value: res.stats.completed_count },
      { label: "Cancelled", value: res.stats.cancelled_count },
      { label: "Report Revenue", value: "₹" + Number(res.stats.total_revenue || 0).toLocaleString("en-IN") },
      { label: "Work Time", value: hrs + "h " + mins + "m" },
      { label: "Avg Ticket", value: "₹" + Number(res.stats.avg_ticket || 0).toLocaleString("en-IN") }
    ].forEach(function (st) {
      const card = document.createElement("div");
      card.className = "stat-card";
      card.innerHTML = "<strong>" + st.value + "</strong><span>" + st.label + "</span>";
      statsEl.appendChild(card);
    });

    const svcsEl = document.getElementById("staff-hist-services");
    svcsEl.replaceChildren();
    (res.service_breakdown || []).forEach(function (sb) {
      const pill = document.createElement("span");
      pill.className = "pill pill-accent";
      pill.textContent = sb.name + " × " + sb.count + (sb.revenue ? " (₹" + Number(sb.revenue).toLocaleString("en-IN") + ")" : "");
      svcsEl.appendChild(pill);
    });

    const tbody = document.getElementById("staff-hist-body");
    tbody.replaceChildren();
    if (!res.appointments || res.appointments.length === 0) {
      tbody.innerHTML = "<tr><td colspan='7' style='text-align:center;color:var(--muted);padding:16px;'>No appointments in this date range.</td></tr>";
    } else {
      res.appointments.forEach(function (a) {
        const tr = document.createElement("tr");
        tr.innerHTML =
          "<td><strong>#" + a.token + "</strong></td>" +
          "<td>" + a.date + "<br><small style='color:var(--muted)'>" + a.time + "</small></td>" +
          "<td>" + a.guest_name + "<br><small style='color:var(--muted)'>" + a.guest_phone + "</small></td>" +
          "<td>" + a.service_name + "</td>" +
          "<td>₹" + Number(a.price_inr || 0).toLocaleString("en-IN") + "</td>" +
          "<td><span class='pill'>" + statusLabel(a.status) + "</span></td>" +
          "<td>" + (a.note ? a.note : "<small style='color:var(--muted)'>—</small>") + "</td>";
        tbody.appendChild(tr);
      });
    }
    panel.hidden = false;
    panel.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  async function loadAdminDashboard(silent) {
    const data = await api("api/admin/overview");
    const count = (data.notifications || []).length;
    if (silent && lastNotifCount !== null && count > lastNotifCount) {
      playChime();
      showToast("New booking received: " + data.notifications[0].message);
    }
    lastNotifCount = count;
    lastAdminData = data;
    document.getElementById("portal-login-view").hidden = true;
    document.getElementById("staff-view").hidden = true;
    document.getElementById("admin-view").hidden = false;
    renderAdminSections();
    startAutoSync();
  }

  // ---------------- STAFF RENDERING ----------------
  function renderStaffAppointments() {
    if (!lastStaffData) return;
    const list = document.getElementById("staff-appointments");
    list.replaceChildren();
    const sq = (document.getElementById("staff-appt-search").value || "").trim().toLowerCase();
    const sf = document.getElementById("staff-appt-filter").value;

    const filtered = (lastStaffData.appointments || []).filter(function (a) {
      if (sf === "waiting" && a.status !== "booked" && a.status !== "arrived") return false;
      if (sf !== "all" && sf !== "waiting" && a.status !== sf) return false;
      if (sq && !((a.guest_name || "") + (a.service_name || "") + "#" + a.token).toLowerCase().includes(sq)) return false;
      return true;
    });

    if (!filtered.length) {
      list.innerHTML = "<div style='padding:20px;text-align:center;color:var(--muted);'>" +
        ((lastStaffData.appointments || []).length ? t("p.staff.noMatch") : t("p.staff.noAppts")) + "</div>";
      return;
    }

    filtered.forEach(function (a) {
      const row = document.createElement("div");
      row.className = "staff-appointment-row";
      const token = document.createElement("strong");
      token.textContent = "#" + a.token;
      const guest = document.createElement("span");
      guest.textContent = a.guest_name;
      const phone = document.createElement("small");
      phone.textContent = a.guest_phone;
      guest.appendChild(phone);

      const details = document.createElement("span");
      details.textContent = a.service_name;
      const sub = document.createElement("small");
      sub.textContent = a.date + " · " + timeLabel(a.starts_at) + " · " + a.duration_minutes + " min";
      details.appendChild(sub);

      const noteRow = document.createElement("div");
      noteRow.className = "staff-note-row";
      const noteInput = document.createElement("input");
      noteInput.type = "text";
      noteInput.className = "staff-note-input";
      noteInput.placeholder = t("p.staff.notePh");
      noteInput.value = a.note || "";
      const saveNoteBtn = document.createElement("button");
      saveNoteBtn.type = "button";
      saveNoteBtn.className = "small-btn";
      saveNoteBtn.style.padding = "4px 10px";
      saveNoteBtn.textContent = t("p.staff.save");
      saveNoteBtn.addEventListener("click", async function () {
        await api("api/staff/appointments/" + encodeURIComponent(a.id) + "/note", {
          method: "POST",
          body: JSON.stringify({ note: noteInput.value })
        });
        a.note = noteInput.value;
        showToast("Note saved for #" + a.token);
      });
      noteRow.append(noteInput, saveNoteBtn);
      details.appendChild(noteRow);

      const actions = document.createElement("div");
      actions.className = "staff-appt-actions";
      const sel = document.createElement("select");
      sel.className = "select-field";
      sel.style.cssText = "width:auto;padding:6px 8px;";
      ["booked", "arrived", "in_service", "completed", "cancelled"].forEach(function (st) {
        const o = document.createElement("option");
        o.value = st;
        o.textContent = statusLabel(st);
        sel.appendChild(o);
      });
      sel.value = a.status;

      async function updateStatus(nextStatus) {
        const res = await api("api/staff/appointments/" + encodeURIComponent(a.id) + "/status", {
          method: "POST",
          body: JSON.stringify({ status: nextStatus })
        });
        if (res.nextCustomerWhatsapp) {
          document.getElementById("whatsapp-notify-text").textContent =
            (res.nextCustomerWhatsapp.autoSent ? "WhatsApp sent to next customer: " : "Next customer: ") +
            res.nextCustomerWhatsapp.guest_name + " (Ticket #" + res.nextCustomerWhatsapp.token + ")";
          document.getElementById("whatsapp-notify-link").href = res.nextCustomerWhatsapp.whatsapp_url;
          document.getElementById("whatsapp-notify-bar").hidden = false;
        }
        showToast("Ticket #" + a.token + " updated.");
        await loadStaffDashboard();
      }

      sel.addEventListener("change", function () { updateStatus(sel.value); });
      actions.appendChild(sel);
      if (a.status !== "completed" && a.status !== "cancelled") {
        const doneBtn = document.createElement("button");
        doneBtn.type = "button";
        doneBtn.className = "button";
        doneBtn.style.padding = "7px 14px";
        doneBtn.textContent = t("p.staff.completeBtn");
        doneBtn.addEventListener("click", function () { updateStatus("completed"); });
        actions.appendChild(doneBtn);
      }

      row.append(token, guest, details, actions);
      list.appendChild(row);
    });
  }

  async function loadStaffDashboard(silent) {
    const data = await api("api/staff/dashboard");
    const count = (data.notifications || []).length;
    if (silent && lastNotifCount !== null && count > lastNotifCount) {
      playChime();
      showToast("New booking assigned: " + data.notifications[0].message);
    }
    lastNotifCount = count;
    lastStaffData = data;

    document.getElementById("portal-login-view").hidden = true;
    document.getElementById("admin-view").hidden = true;
    document.getElementById("staff-view").hidden = false;
    document.getElementById("staff-welcome").textContent = t("p.staff.welcome", { name: data.staff.name });
    document.getElementById("staff-role-subtitle").textContent = t("p.staff.sub", { role: data.staff.role || "Stylist" });
    document.getElementById("staff-active-toggle").checked = data.staff.is_active !== false;

    const appts = data.appointments || [];
    const statsEl = document.getElementById("staff-stat-grid");
    statsEl.replaceChildren();
    [
      { label: t("p.staff.waitingArrived"), value: appts.filter(function (a) { return a.status === "booked" || a.status === "arrived"; }).length },
      { label: t("p.staff.inService"), value: appts.filter(function (a) { return a.status === "in_service"; }).length },
      { label: t("p.staff.completed"), value: appts.filter(function (a) { return a.status === "completed"; }).length },
      { label: t("p.kpi.todayRev"), value: "₹" + Number(data.revenue_today || 0).toLocaleString("en-IN") }
    ].forEach(function (st) {
      const card = document.createElement("div");
      card.className = "stat-card";
      card.innerHTML = "<strong>" + st.value + "</strong><span>" + st.label + "</span>";
      statsEl.appendChild(card);
    });

    const notifBox = document.getElementById("staff-notifications");
    notifBox.replaceChildren();
    if (!data.notifications || data.notifications.length === 0) {
      notifBox.innerHTML = "<div class='notif-item'>No booking notifications yet.</div>";
    } else {
      data.notifications.forEach(function (n) {
        const item = document.createElement("div");
        item.className = "notif-item";
        item.textContent = n.message;
        notifBox.appendChild(item);
      });
    }

    renderStaffAppointments();
    startAutoSync();
  }

  // ---------------- EVENT LISTENERS ----------------
  document.getElementById("portal-login-form").addEventListener("submit", async function (e) {
    e.preventDefault();
    const statusEl = document.getElementById("login-status");
    statusEl.classList.remove("is-error");
    statusEl.textContent = t("p.login.signingIn");
    try {
      const payload = {
        email: document.getElementById("login-email").value.trim(),
        password: document.getElementById("login-password").value
      };
      if (portalMode !== "auto") payload.expectedRole = portalMode;
      const res = await api("api/auth/login", { method: "POST", body: JSON.stringify(payload) });
      setSession(res);
      if (res.role === "admin") await loadAdminDashboard();
      else await loadStaffDashboard();
    } catch (err) {
      statusEl.classList.add("is-error");
      statusEl.textContent = err.message;
    }
  });

  async function signOut() {
    await api("api/auth/logout", { method: "POST" }).catch(function () {});
    setSession(null);
    showLoginView();
    document.getElementById("login-status").textContent = t("p.login.signedOut");
  }
  document.getElementById("admin-sign-out").addEventListener("click", signOut);
  document.getElementById("staff-sign-out").addEventListener("click", signOut);

  document.getElementById("admin-refresh-btn").addEventListener("click", function () {
    loadAdminDashboard().then(function () { showToast(t("p.top.refreshed")); });
  });
  document.getElementById("staff-refresh-btn").addEventListener("click", function () {
    loadStaffDashboard().then(function () { showToast(t("p.top.refreshed")); });
  });

  function switchAdminTab(target) {
    currentAdminTab = target;
    document.querySelectorAll("[data-admin-tab]").forEach(function (b) {
      b.classList.toggle("is-active", b.dataset.adminTab === target);
    });
    const titleKeys = {
      overview: "p.nav.overview", appointments: "p.nav.appointments", customers: "p.nav.customers",
      staff: "p.nav.staff", services: "p.nav.services", notifications: "p.nav.notifications",
      whatsapp: "p.nav.whatsapp", admins: "p.nav.admins"
    };
    document.getElementById("admin-section-title").textContent = t(titleKeys[target] || "p.nav.overview");
    ["overview", "appointments", "customers", "staff", "services", "notifications", "whatsapp", "admins"].forEach(function (sec) {
      document.getElementById("admin-tab-" + sec).hidden = target !== sec;
    });
  }

  document.querySelectorAll("[data-admin-tab]").forEach(function (btn) {
    btn.addEventListener("click", function () { switchAdminTab(btn.dataset.adminTab); });
  });
  document.querySelectorAll("[data-jump-tab]").forEach(function (btn) {
    btn.addEventListener("click", function () { switchAdminTab(btn.dataset.jumpTab); });
  });

  function refreshWalkinStaffOptions() {
    if (!lastAdminData) return;
    const svcId = document.getElementById("walkin-service").value;
    const walkinStaff = document.getElementById("walkin-staff");
    const prev = walkinStaff.value;
    walkinStaff.replaceChildren();
    const anyOpt = document.createElement("option");
    anyOpt.value = "any";
    anyOpt.textContent = t("p.walkin.anySty");
    walkinStaff.appendChild(anyOpt);
    (lastAdminData.staff || [])
      .filter(function (st) { return st.is_active && (!svcId || (st.services || []).indexOf(svcId) !== -1); })
      .forEach(function (st) {
        const opt = document.createElement("option");
        opt.value = st.id;
        opt.textContent = st.name;
        walkinStaff.appendChild(opt);
      });
    if (Array.from(walkinStaff.options).some(function (o) { return o.value === prev; })) walkinStaff.value = prev;
  }

  async function refreshWalkinSlot() {
    const svcId = document.getElementById("walkin-service").value;
    const staffId = document.getElementById("walkin-staff").value || "any";
    const dateVal = document.getElementById("walkin-date").value;
    const preview = document.getElementById("walkin-slot-preview");
    if (!svcId || !dateVal) { preview.textContent = t("p.walkin.slotPrompt"); return; }
    try {
      const qs = new URLSearchParams({ date: dateVal, serviceId: svcId, staffId: staffId }).toString();
      const res = await api("api/next-slot?" + qs);
      if (!res.slot) {
        preview.style.color = "var(--danger)";
        preview.textContent = t("p.walkin.noSlot");
      } else {
        preview.style.color = "var(--primary)";
        preview.textContent = t("p.walkin.nextSlot", { time: timeLabel(res.slot.starts_at), staff: res.slot.staff_name, min: res.slot.duration_minutes });
      }
    } catch (e) {
      preview.textContent = e.message;
    }
  }

  document.getElementById("admin-search").addEventListener("input", renderAdminSections);
  document.getElementById("admin-appt-status-filter").addEventListener("change", renderAdminSections);
  document.getElementById("admin-appt-date-filter").addEventListener("change", renderAdminSections);
  document.getElementById("admin-appt-date-clear").addEventListener("click", function () {
    document.getElementById("admin-appt-date-filter").value = "";
    renderAdminSections();
  });
  document.getElementById("walkin-service").addEventListener("change", function () { refreshWalkinStaffOptions(); refreshWalkinSlot(); });
  document.getElementById("walkin-staff").addEventListener("change", refreshWalkinSlot);
  document.getElementById("walkin-date").addEventListener("change", refreshWalkinSlot);
  document.getElementById("staff-appt-search").addEventListener("input", renderStaffAppointments);
  document.getElementById("staff-appt-filter").addEventListener("change", renderStaffAppointments);

  document.getElementById("staff-active-toggle").addEventListener("change", async function (e) {
    await api("api/staff/toggle-active", { method: "POST", body: JSON.stringify({ is_active: e.target.checked }) });
    showToast(e.target.checked ? "You are now Active on the customer website." : "You are now marked Inactive.");
  });

  document.getElementById("admin-export-csv").addEventListener("click", function () {
    if (!lastAdminData || !lastAdminData.all_appointments || !lastAdminData.all_appointments.length) {
      showToast("No appointments to export yet."); return;
    }
    const header = ["Ticket", "Date", "Time", "Customer", "Phone", "Service", "Stylist", "Price_INR", "Status"];
    const rows = lastAdminData.all_appointments.map(function (a) {
      return [a.token, a.date, a.time, a.guest_name, a.guest_phone, a.service_name, a.staff_name, a.price_inr, a.status]
        .map(function (v) { return '"' + String(v || "").replace(/"/g, '""') + '"'; }).join(",");
    });
    const blob = new Blob([[header.join(",")].concat(rows).join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url; link.download = "maison-elise-appointments.csv"; link.click();
    URL.revokeObjectURL(url);
  });

  document.getElementById("admin-walkin-form").addEventListener("submit", async function (e) {
    e.preventDefault();
    try {
      const res = await api("api/book", {
        method: "POST",
        body: JSON.stringify({
          date: document.getElementById("walkin-date").value || salonDateKey(new Date()),
          serviceId: document.getElementById("walkin-service").value,
          staffId: document.getElementById("walkin-staff").value || "any",
          guestName: document.getElementById("walkin-name").value.trim(),
          guestPhone: document.getElementById("walkin-phone").value.trim()
        })
      });
      e.target.reset();
      showToast("Walk-in Ticket #" + res.token + " booked with " + res.staff_name);
      await loadAdminDashboard();
    } catch (err) {
      showToast(err.message, true);
    }
  });

  document.getElementById("admin-add-staff-form").addEventListener("submit", async function (e) {
    e.preventDefault();
    const checked = Array.from(document.querySelectorAll("#new-staff-services input:checked")).map(function (c) { return c.value; });
    try {
      await api("api/admin/staff", {
        method: "POST",
        body: JSON.stringify({
          name: document.getElementById("new-staff-name").value,
          role: document.getElementById("new-staff-role").value,
          email: document.getElementById("new-staff-email").value,
          password: document.getElementById("new-staff-password").value,
          photo: document.getElementById("new-staff-photo").value,
          services: checked
        })
      });
      e.target.reset();
      showToast("Staff account created.");
      await loadAdminDashboard();
    } catch (err) { showToast(err.message, true); }
  });

  document.getElementById("admin-add-service-form").addEventListener("submit", async function (e) {
    e.preventDefault();
    await api("api/admin/services", {
      method: "POST",
      body: JSON.stringify({
        name: document.getElementById("new-svc-name").value,
        category: document.getElementById("new-svc-category").value,
        price_inr: Number(document.getElementById("new-svc-price").value),
        duration_minutes: Number(document.getElementById("new-svc-duration").value)
      })
    });
    e.target.reset();
    showToast("Service added.");
    await loadAdminDashboard();
  });

  document.getElementById("admin-add-admin-form").addEventListener("submit", async function (e) {
    e.preventDefault();
    try {
      await api("api/admin/admins", {
        method: "POST",
        body: JSON.stringify({
          name: document.getElementById("new-admin-name").value,
          email: document.getElementById("new-admin-email").value,
          password: document.getElementById("new-admin-password").value
        })
      });
      e.target.reset();
      showToast("New Admin account created.");
      await loadAdminDashboard();
    } catch (err) { showToast(err.message, true); }
  });

  document.getElementById("staff-hist-close").addEventListener("click", function () {
    document.getElementById("admin-staff-history-panel").hidden = true;
  });
  document.getElementById("staff-hist-apply").addEventListener("click", function () {
    if (!selectedHistStaffId) return;
    document.querySelectorAll("[data-hist-range]").forEach(function (b) { b.classList.remove("is-active"); });
    openAdminStaffHistory(selectedHistStaffId).catch(function (err) { showToast(err.message, true); });
  });
  document.querySelectorAll("[data-hist-range]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      if (!selectedHistStaffId) return;
      document.querySelectorAll("[data-hist-range]").forEach(function (b) { b.classList.remove("is-active"); });
      btn.classList.add("is-active");
      const today = salonDateKey(new Date());
      const m = btn.dataset.histRange;
      let from = "", to = "";
      if (m === "today") { from = today; to = today; }
      else if (m === "7days") { from = addDays(today, -6); to = today; }
      else if (m === "month") { from = today.slice(0, 8) + "01"; to = today; }
      openAdminStaffHistory(selectedHistStaffId, from, to).catch(function (err) { showToast(err.message, true); });
    });
  });
  document.getElementById("staff-hist-csv").addEventListener("click", function () {
    const r = lastStaffHistData;
    if (!r) return;
    const rangeLabel = (r.range && (r.range.from || r.range.to)) ? ((r.range.from || "Start") + " to " + (r.range.to || "Today")) : "All Time";
    const lines = [
      ["Staff Work Report", r.staff.name, r.staff.role, rangeLabel],
      ["Total Bookings", r.stats.total_bookings, "Completed", r.stats.completed_count, "Cancelled", r.stats.cancelled_count, "Revenue_INR", r.stats.total_revenue],
      [],
      ["Ticket", "Date", "Time", "Customer", "Phone", "Service", "Duration_Min", "Price_INR", "Status", "Note"]
    ];
    (r.appointments || []).forEach(function (a) {
      lines.push([a.token, a.date, a.time, a.guest_name, a.guest_phone, a.service_name, a.duration_minutes, a.price_inr, a.status, a.note || ""]);
    });
    const csv = lines.map(function (row) {
      return row.map(function (v) { return '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"'; }).join(",");
    }).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url; link.download = (r.staff.name || "staff").toLowerCase().replace(/[^a-z0-9]+/g, "-") + "-work-report.csv"; link.click();
    URL.revokeObjectURL(url);
  });
  document.getElementById("staff-hist-print").addEventListener("click", function () {
    const r = lastStaffHistData;
    if (!r) return;
    const rangeLabel = (r.range && (r.range.from || r.range.to)) ? ((r.range.from || "Start") + " to " + (r.range.to || "Today")) : "All Time";
    const win = window.open("", "_blank", "width=900,height=700");
    if (!win) { showToast("Please allow popups to print.", true); return; }
    const rowsHtml = (r.appointments || []).map(function (a) {
      return "<tr><td>#" + a.token + "</td><td>" + a.date + " " + a.time + "</td><td>" + a.guest_name + " (" + a.guest_phone + ")</td><td>" + a.service_name + "</td><td>₹" + (a.price_inr || 0) + "</td><td>" + statusLabel(a.status) + "</td><td>" + (a.note || "-") + "</td></tr>";
    }).join("");
    win.document.write("<html><head><title>" + r.staff.name + " - Work Report</title><style>body{font-family:Arial,sans-serif;padding:28px;}table{width:100%;border-collapse:collapse;font-size:13px;}th,td{border-bottom:1px solid #ddd;padding:8px;text-align:left;}.kpis{display:flex;gap:14px;flex-wrap:wrap;margin:16px 0;}.kpi{padding:10px 14px;border:1px solid #ddd;border-radius:8px;}</style></head><body><h1>Maison Élise — Staff Work Report</h1><p><strong>" + r.staff.name + "</strong> (" + r.staff.role + ") · " + rangeLabel + "</p><div class='kpis'><div class='kpi'><strong>" + r.stats.total_bookings + "</strong><br>Total</div><div class='kpi'><strong>" + r.stats.completed_count + "</strong><br>Completed</div><div class='kpi'><strong>₹" + Number(r.stats.total_revenue || 0).toLocaleString("en-IN") + "</strong><br>Revenue</div></div><table><thead><tr><th>Ticket</th><th>Date & Time</th><th>Customer</th><th>Service</th><th>Price</th><th>Status</th><th>Note</th></tr></thead><tbody>" + (rowsHtml || "<tr><td colspan='7'>No appointments.</td></tr>") + "</tbody></table><script>window.print();<\/script></body></html>");
    win.document.close();
  });

  document.getElementById("wa-qr-connect-btn").addEventListener("click", async function () {
    const st = await api("api/admin/whatsapp/connect", { method: "POST" });
    renderWaQrState(st);
    if (waPollTimer) window.clearInterval(waPollTimer);
    waPollTimer = window.setInterval(async function () {
      try {
        const cur = await api("api/admin/whatsapp/status");
        renderWaQrState(cur);
        if (cur.status === "connected" || cur.status === "disconnected") {
          window.clearInterval(waPollTimer); waPollTimer = null;
          if (cur.status === "connected") showToast("WhatsApp connected!");
        }
      } catch (_e) { window.clearInterval(waPollTimer); waPollTimer = null; }
    }, 2000);
  });
  document.getElementById("wa-qr-disconnect-btn").addEventListener("click", async function () {
    const st = await api("api/admin/whatsapp/disconnect", { method: "POST" });
    renderWaQrState(st);
    showToast("WhatsApp disconnected.");
  });
  document.getElementById("admin-whatsapp-form").addEventListener("submit", async function (e) {
    e.preventDefault();
    const res = await api("api/admin/whatsapp", {
      method: "POST",
      body: JSON.stringify({
        phone_id: document.getElementById("wa-phone-id").value,
        token: document.getElementById("wa-access-token").value
      })
    });
    showToast(res.configured ? "Live WhatsApp Cloud API enabled!" : "WhatsApp API cleared.");
    await loadAdminDashboard();
  });

  function applyPortalLanguage() {
    if (i18n) i18n.applyDomTranslations(document);
    if (!document.getElementById("portal-login-view").hidden) showLoginView();
    if (lastAdminData && !document.getElementById("admin-view").hidden) {
      switchAdminTab(currentAdminTab);
      renderAdminSections();
      refreshWalkinSlot();
    }
    if (lastStaffData && !document.getElementById("staff-view").hidden) {
      document.getElementById("staff-welcome").textContent = t("p.staff.welcome", { name: lastStaffData.staff.name });
      document.getElementById("staff-role-subtitle").textContent = t("p.staff.sub", { role: lastStaffData.staff.role || "Stylist" });
      renderStaffAppointments();
    }
  }

  document.querySelectorAll("[data-lang-btn]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      if (!i18n) return;
      i18n.setLang(btn.getAttribute("data-lang-btn"));
      applyPortalLanguage();
    });
  });

  // Boot
  applyPortalLanguage();
  if (authSession && authSession.token && (portalMode === "auto" || authSession.role === portalMode)) {
    if (authSession.role === "admin") loadAdminDashboard().catch(function () { showLoginView(); });
    else if (authSession.role === "staff") loadStaffDashboard().catch(function () { showLoginView(); });
    else showLoginView();
  } else {
    showLoginView();
  }
}());
