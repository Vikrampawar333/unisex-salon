(function () {
  "use strict";

  const config = window.SALON_CONFIG || {};
  const serviceSelect = document.getElementById("service-select");
  const stylistSelect = document.getElementById("stylist-select");
  const appointmentDate = document.getElementById("appointment-date");
  const bookingForm = document.getElementById("booking-form");
  const bookingBackdrop = document.getElementById("booking-backdrop");
  const bookingFormView = document.getElementById("booking-form-view");
  const bookingSuccess = document.getElementById("booking-success");
  const bookingSetupStatus = document.getElementById("booking-setup-status");
  const slotPreview = document.getElementById("booking-slot-preview");
  const serviceMeta = document.getElementById("booking-service-meta");
  const quickDatePills = document.getElementById("quick-date-pills");
  const bookingSubmit = document.getElementById("booking-submit");
  const queueDate = document.getElementById("queue-board-date");
  const queueSearch = document.getElementById("queue-search");
  const queueStatusFilter = document.getElementById("queue-status-filter");
  const queueSummary = document.getElementById("queue-summary");
  const queueList = document.getElementById("queue-list");

  let supabaseClient = null;
  let catalog = { services: [], staff: [] };
  let previousFocus = null;
  let pendingServiceName = null;
  let nextSlotRequest = 0;
  let pendingRequestId = null;
  let bookingInFlight = false;
  let currentQueue = [];
  let visibleQueueCount = 20;
  let queueRequest = 0;
  let lastBooking = null;

  function salonDateKey(date) {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit"
    }).formatToParts(date);
    const values = {};
    parts.forEach(function (part) { values[part.type] = part.value; });
    return values.year + "-" + values.month + "-" + values.day;
  }

  function addDays(dateKey, days) {
    const parts = dateKey.split("-").map(Number);
    return new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + days)).toISOString().slice(0, 10);
  }

  function dateLabel(dateKey, options) {
    const parts = dateKey.split("-").map(Number);
    return new Date(parts[0], parts[1] - 1, parts[2], 12).toLocaleDateString("en-IN", options);
  }

  function timeLabel(timestamp) {
    return new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit", hour12: true
    }).format(new Date(timestamp));
  }

  function finishTimeLabel(start, durationMinutes) {
    return timeLabel(new Date(new Date(start).getTime() + durationMinutes * 60000));
  }

  function setStatus(element, message, isError) {
    element.textContent = message;
    element.classList.toggle("is-error", Boolean(isError));
    element.classList.toggle("site-error", Boolean(isError));
  }

  function showToast(message, isError) {
    const toast = document.getElementById("site-toast");
    toast.textContent = message;
    toast.classList.toggle("site-error", Boolean(isError));
    toast.classList.add("is-visible");
    window.clearTimeout(showToast.timeoutId);
    showToast.timeoutId = window.setTimeout(function () {
      toast.classList.remove("is-visible", "site-error");
    }, 4200);
  }

  function errorMessage(error) {
    if (error && typeof error.message === "string" && error.message.trim()) return error.message;
    return "Something went wrong. Please try again.";
  }

  async function callApi(path, options) {
    const response = await fetch(path, Object.assign({
      headers: { "Content-Type": "application/json" }
    }, options || {}));
    const data = await response.json().catch(function () { return {}; });
    if (!response.ok) throw new Error(data.error || "Request failed (" + response.status + ")");
    return data;
  }

  async function callRpc(name, args) {
    if (supabaseClient) {
      const result = await supabaseClient.rpc(name, args);
      if (result.error) throw result.error;
      return result.data;
    }
    if (name === "get_booking_catalog") {
      const dateParam = appointmentDate && appointmentDate.value ? "?date=" + encodeURIComponent(appointmentDate.value) : "";
      return callApi("api/catalog" + dateParam);
    }
    if (name === "get_next_available_slot") {
      const params = new URLSearchParams({
        date: args.p_date,
        serviceId: args.p_service_id,
        staffId: args.p_staff_id || "any"
      });
      const res = await callApi("api/next-slot?" + params.toString());
      return res.slot;
    }
    if (name === "book_appointment" || name === "create_booking") {
      return callApi("api/book", {
        method: "POST",
        body: JSON.stringify({
          date: args.p_date,
          serviceId: args.p_service_id,
          staffId: args.p_staff_id || "any",
          guestName: args.p_guest_name || args.p_customer_name,
          guestPhone: args.p_guest_phone || args.p_customer_phone
        })
      });
    }
    if (name === "get_public_queue") return callApi("api/queue?date=" + encodeURIComponent(args.p_date));
    if (name === "cancel_appointment") {
      return callApi("api/appointments/" + encodeURIComponent(args.p_appointment_id) + "/cancel", { method: "POST" });
    }
    throw new Error("Unsupported operation: " + name);
  }

  function renderQuickDatePills() {
    if (!quickDatePills) return;
    const today = salonDateKey(new Date());
    const options = [
      { label: "Today", value: today },
      { label: "Tomorrow", value: addDays(today, 1) },
      { label: dateLabel(addDays(today, 2), { weekday: "short", day: "numeric", month: "short" }), value: addDays(today, 2) }
    ];
    quickDatePills.replaceChildren();
    options.forEach(function (opt) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "quick-date-pill" + (appointmentDate.value === opt.value ? " is-active" : "");
      btn.textContent = opt.label;
      btn.addEventListener("click", function () {
        appointmentDate.value = opt.value;
        renderQuickDatePills();
        loadCatalog().catch(function () {});
        refreshNextSlot();
      });
      quickDatePills.appendChild(btn);
    });
  }

  function updateServiceMeta() {
    if (!serviceMeta) return;
    const service = catalog.services.find(function (item) { return item.id === serviceSelect.value; });
    if (!service) {
      serviceMeta.hidden = true;
      serviceMeta.replaceChildren();
      return;
    }
    serviceMeta.replaceChildren();
    const pills = [];
    const dur = service.duration_minutes || service.default_duration_minutes;
    if (dur) pills.push("Duration: " + dur + " min");
    if (service.price_inr != null) pills.push("₹" + Number(service.price_inr).toLocaleString("en-IN"));
    if (service.category) pills.push(service.category);
    if (pills.length === 0) { serviceMeta.hidden = true; return; }
    pills.forEach(function (text) {
      const span = document.createElement("span");
      span.className = "service-meta-pill";
      span.textContent = text;
      serviceMeta.appendChild(span);
    });
    serviceMeta.hidden = false;
  }

  function configureDates() {
    const today = salonDateKey(new Date());
    const lastDate = addDays(today, 60);
    appointmentDate.min = today;
    appointmentDate.max = lastDate;
    appointmentDate.value = today;
    queueDate.min = today;
    queueDate.max = lastDate;
    queueDate.value = today;
    renderQuickDatePills();
  }

  function addOption(select, value, label) {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = label;
    select.appendChild(option);
  }

  function fillServiceSelect(preferredName) {
    const previousValue = serviceSelect.value;
    serviceSelect.replaceChildren();
    addOption(serviceSelect, "", "Choose a service");
    catalog.services.forEach(function (service) {
      addOption(serviceSelect, service.id, service.name + " · ₹" + Number(service.price_inr).toLocaleString("en-IN"));
    });
    const preferred = catalog.services.find(function (service) { return service.name === preferredName; });
    const stillAvailable = catalog.services.some(function (service) { return service.id === previousValue; });
    serviceSelect.value = preferred ? preferred.id : (stillAvailable ? previousValue : "");
  }

  function renderBookingStaffCards(matchingStaff) {
    const container = document.getElementById("booking-staff-cards");
    if (!container) return;
    container.replaceChildren();
    if (!matchingStaff || matchingStaff.length === 0) return;
    matchingStaff.forEach(function (staff) {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "staff-pick-card" + (stylistSelect.value === staff.id ? " is-selected" : "");
      if (staff.photo) {
        const img = document.createElement("img");
        img.className = "staff-pick-avatar";
        img.src = staff.photo;
        img.alt = staff.name;
        card.appendChild(img);
      }
      const name = document.createElement("span");
      name.className = "staff-pick-name";
      name.textContent = staff.name;
      const role = document.createElement("span");
      role.className = "staff-pick-role";
      role.textContent = staff.role || "Stylist";
      const queue = document.createElement("span");
      queue.className = "staff-pick-queue";
      const qCount = staff.queue_count || 0;
      const wMin = staff.wait_minutes || 0;
      queue.textContent = qCount === 0 ? "Available now" : (qCount + " waiting · ~" + wMin + "m");
      card.append(name, role, queue);
      card.addEventListener("click", function () {
        stylistSelect.value = staff.id;
        renderBookingStaffCards(matchingStaff);
        refreshNextSlot();
      });
      container.appendChild(card);
    });
  }

  function fillStylistSelect() {
    const previousValue = stylistSelect.value;
    const serviceId = serviceSelect.value;
    stylistSelect.replaceChildren();
    addOption(stylistSelect, "any", "Any available stylist");
    const matchingStaff = catalog.staff.filter(function (staff) {
      return staff.is_active !== false && staff.services.some(function (service) { return service.service_id === serviceId; });
    });
    matchingStaff.forEach(function (staff) {
      addOption(stylistSelect, staff.id, staff.name);
    });
    stylistSelect.value = matchingStaff.some(function (s) { return s.id === previousValue; }) ? previousValue : "any";
    renderBookingStaffCards(matchingStaff);
  }

  let selectedServiceCat = "all";

  function renderServiceCategoryTabs() {
    const tabsEl = document.getElementById("service-cat-tabs");
    if (!tabsEl) return;
    const cats = ["all"];
    catalog.services.forEach(function (s) {
      const c = (s.category || "Salon").trim();
      if (cats.indexOf(c) === -1) cats.push(c);
    });
    if (cats.indexOf(selectedServiceCat) === -1) selectedServiceCat = "all";
    tabsEl.replaceChildren();
    cats.forEach(function (cat) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "cat-tab" + (selectedServiceCat === cat ? " is-active" : "");
      btn.textContent = cat === "all" ? "All" : cat;
      btn.addEventListener("click", function () {
        selectedServiceCat = cat;
        renderServiceCategoryTabs();
        updateServiceCards();
      });
      tabsEl.appendChild(btn);
    });
  }

  function updateServiceCards() {
    renderServiceCategoryTabs();
    const grid = document.querySelector(".service-grid");
    if (!grid) return;
    const searchEl = document.getElementById("service-search");
    const countEl = document.getElementById("service-count-label");
    const sq = searchEl ? searchEl.value.trim().toLowerCase() : "";

    const filtered = catalog.services.filter(function (service) {
      const cat = (service.category || "Salon").trim();
      if (selectedServiceCat !== "all" && cat !== selectedServiceCat) return false;
      if (sq && (service.name + " " + cat).toLowerCase().indexOf(sq) === -1) return false;
      return true;
    });

    if (countEl) {
      countEl.textContent = "Showing " + filtered.length + " of " + catalog.services.length;
    }

    grid.replaceChildren();
    if (!filtered.length) {
      grid.innerHTML = '<div style="grid-column:1/-1;padding:24px;text-align:center;color:var(--muted);">No services match your search.</div>';
      return;
    }
    filtered.forEach(function (service) {
      const card = document.createElement("article");
      card.className = "service-card";
      const dur = service.default_duration_minutes || service.duration_minutes || 45;
      const cat = service.category || "Salon";
      card.innerHTML =
        '<div><span class="service-tag">' + cat + '</span><h3>' + service.name + '</h3>' +
        '<p>Tailored salon care with live stylist availability and exact arrival timing.</p></div>' +
        '<div><div class="service-meta"><span>From ' + dur + ' minutes</span><strong>₹' + Number(service.price_inr).toLocaleString("en-IN") + '</strong></div>' +
        '<button class="button" style="width:100%;margin-top:14px;" type="button" data-book-service="' + service.name.replace(/"/g, "&quot;") + '">Book This Service ↗</button></div>';
      card.querySelector("[data-book-service]").addEventListener("click", function () {
        openBooking(service.name);
      });
      grid.appendChild(card);
    });
  }

  async function loadCatalog() {
    const data = await callRpc("get_booking_catalog");
    if (!data || !Array.isArray(data.services) || !Array.isArray(data.staff)) {
      throw new Error("The booking catalog response is incomplete.");
    }
    catalog = data;
    fillServiceSelect(bookingBackdrop.classList.contains("is-open") ? pendingServiceName : null);
    fillStylistSelect();
    updateServiceCards();
    if (catalog.services.length === 0 || catalog.staff.length === 0) {
      setStatus(bookingSetupStatus, "No active stylists or services available right now.", true);
    } else {
      setStatus(bookingSetupStatus, "Live availability connected. Choose a stylist or let us find the earliest one.", false);
    }
    if (bookingBackdrop.classList.contains("is-open") && serviceSelect.value) refreshNextSlot();
  }

  function openBooking(serviceName) {
    previousFocus = document.activeElement;
    pendingServiceName = serviceName || null;
    bookingForm.reset();
    bookingFormView.style.display = "block";
    bookingSuccess.classList.remove("is-visible");
    bookingBackdrop.classList.add("is-open");
    bookingBackdrop.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    pendingRequestId = null;
    bookingInFlight = false;
    bookingSubmit.innerHTML = 'Confirm my appointment <span aria-hidden="true">↗</span>';
    configureDates();
    fillServiceSelect(serviceName);
    fillStylistSelect();
    updateServiceMeta();
    slotPreview.textContent = "Choose a service and day to check the next available time.";
    bookingSubmit.disabled = catalog.services.length === 0 || catalog.staff.length === 0;
    document.querySelector("#booking-backdrop .modal-close").focus();
    if (serviceSelect.value) refreshNextSlot();
  }

  function closeBackdrop(backdrop) {
    if (backdrop === bookingBackdrop && bookingInFlight) {
      showToast("Finishing your booking. Please wait a moment.");
      return;
    }
    backdrop.classList.remove("is-open");
    backdrop.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
    if (backdrop === bookingBackdrop) pendingServiceName = null;
    if (previousFocus && typeof previousFocus.focus === "function") previousFocus.focus();
  }

  async function refreshNextSlot() {
    const requestId = ++nextSlotRequest;
    if (!serviceSelect.value || !appointmentDate.value) {
      bookingSubmit.disabled = true;
      slotPreview.classList.remove("is-available", "is-unavailable");
      slotPreview.textContent = "Choose a service and day to check the next available time.";
      return;
    }
    bookingSubmit.disabled = true;
    slotPreview.classList.remove("is-available", "is-unavailable");
    slotPreview.textContent = "Checking live stylist availability…";
    try {
      const slot = await callRpc("get_next_available_slot", {
        p_date: appointmentDate.value,
        p_service_id: serviceSelect.value,
        p_staff_id: stylistSelect.value === "any" ? null : stylistSelect.value
      });
      if (requestId !== nextSlotRequest) return;
      if (!slot) {
        slotPreview.classList.add("is-unavailable");
        slotPreview.textContent = "No appointment is available for this choice. Try another day or select any available stylist.";
        return;
      }
      slotPreview.classList.add("is-available");
      slotPreview.textContent = "Arrive at " + timeLabel(slot.starts_at) + " with " + slot.staff_name +
        " · estimated finish " + finishTimeLabel(slot.starts_at, slot.duration_minutes) +
        " (" + slot.duration_minutes + " minutes). Time is checked again when you confirm.";
      bookingSubmit.disabled = false;
    } catch (error) {
      if (requestId !== nextSlotRequest) return;
      slotPreview.classList.add("is-unavailable");
      slotPreview.textContent = errorMessage(error);
      bookingSubmit.disabled = true;
    }
  }

  function showBookingConfirmation(booking) {
    lastBooking = {
      id: booking.appointment_id || booking.id || null,
      token: booking.token,
      serviceId: serviceSelect.value,
      stylistId: stylistSelect.value,
      name: document.getElementById("guest-name").value,
      phone: document.getElementById("guest-phone").value
    };
    const ticket = document.getElementById("ticket-number");
    ticket.replaceChildren();
    ticket.appendChild(document.createTextNode("#" + booking.token));
    const caption = document.createElement("small");
    caption.textContent = "Your ticket number";
    ticket.appendChild(caption);

    const summary = document.getElementById("booking-summary");
    summary.textContent = booking.service_name + " · " +
      dateLabel(salonDateKey(new Date(booking.starts_at)), { weekday: "long", day: "numeric", month: "long" }) +
      " · arrive " + timeLabel(booking.starts_at) + " · expected finish " +
      finishTimeLabel(booking.starts_at, booking.duration_minutes) + " · " + booking.staff_name +
      " · " + booking.duration_minutes + " minutes" +
      (booking.booking_code ? " · Booking code " + booking.booking_code : "");
    bookingFormView.style.display = "none";
    bookingSuccess.classList.add("is-visible");
    document.getElementById("booking-done").focus();
  }

  async function submitBooking(event) {
    event.preventDefault();
    if (!bookingForm.reportValidity()) return;
    const guestName = document.getElementById("guest-name").value.trim();
    const guestPhone = document.getElementById("guest-phone").value.trim();

    bookingSubmit.disabled = true;
    bookingInFlight = true;
    bookingSubmit.textContent = "Confirming your appointment…";
    try {
      const result = await callRpc("create_booking", {
        p_date: appointmentDate.value,
        p_service_id: serviceSelect.value,
        p_staff_id: stylistSelect.value === "any" ? null : stylistSelect.value,
        p_customer_name: guestName,
        p_customer_phone: guestPhone
      });
      if (!result || !result.token || !result.starts_at) {
        throw new Error("The booking service returned an incomplete confirmation.");
      }
      showBookingConfirmation(result);
      loadCatalog().catch(function () {});
      loadQueue().catch(function () {});
    } catch (error) {
      setStatus(bookingSetupStatus, errorMessage(error), true);
      bookingSubmit.disabled = false;
    } finally {
      bookingInFlight = false;
      bookingSubmit.innerHTML = 'Confirm my appointment <span aria-hidden="true">↗</span>';
    }
  }

  function statusLabel(status) {
    return { booked: "Booked", arrived: "Arrived", in_service: "In service", completed: "Complete", cancelled: "Cancelled" }[status] || status;
  }

  function renderQueue() {
    queueList.replaceChildren();
    const query = queueSearch ? queueSearch.value.trim().toLowerCase() : "";
    const statusFilter = queueStatusFilter ? queueStatusFilter.value : "all";
    const filteredQueue = currentQueue.filter(function (appointment) {
      if (statusFilter !== "all" && appointment.status !== statusFilter) return false;
      if (query) {
        const tokenMatch = ("#" + appointment.token).toLowerCase().includes(query) || String(appointment.token).includes(query);
        const staffMatch = (appointment.staff_name || "").toLowerCase().includes(query);
        if (!tokenMatch && !staffMatch) return false;
      }
      return true;
    });

    if (filteredQueue.length === 0) {
      const empty = document.createElement("div");
      empty.className = "queue-empty";
      if (currentQueue.length > 0 && (query || statusFilter !== "all")) {
        empty.textContent = "No tickets match your current search or filter.";
        const clearBtn = document.createElement("button");
        clearBtn.type = "button";
        clearBtn.className = "staff-small-button";
        clearBtn.style.marginLeft = "10px";
        clearBtn.textContent = "Clear filters";
        clearBtn.addEventListener("click", function () {
          if (queueSearch) queueSearch.value = "";
          if (queueStatusFilter) queueStatusFilter.value = "all";
          renderQueue();
        });
        empty.appendChild(clearBtn);
      } else {
        empty.textContent = "No appointments booked for this day yet. You could be the first.";
      }
      queueList.appendChild(empty);
      return;
    }

    filteredQueue.slice(0, visibleQueueCount).forEach(function (appointment) {
      const row = document.createElement("div");
      row.className = "queue-row";
      const ticket = document.createElement("strong");
      ticket.textContent = "#" + appointment.token;
      const time = document.createElement("span");
      time.textContent = appointment.time;
      const staff = document.createElement("span");
      staff.textContent = appointment.staff_name;
      const status = document.createElement("span");
      status.className = "queue-status";
      status.textContent = statusLabel(appointment.status);
      row.append(ticket, time, staff, status);
      queueList.appendChild(row);
    });

    if (filteredQueue.length > visibleQueueCount) {
      const more = document.createElement("button");
      more.type = "button";
      more.className = "staff-small-button queue-more";
      more.textContent = "Show more tickets";
      more.addEventListener("click", function () { visibleQueueCount += 20; renderQueue(); });
      queueList.appendChild(more);
    }
  }

  async function loadQueue() {
    const requestId = ++queueRequest;
    queueSummary.textContent = "Refreshing live queue…";
    try {
      const data = await callRpc("get_public_queue", { p_date: queueDate.value });
      if (requestId !== queueRequest) return;
      currentQueue = Array.isArray(data.appointments) ? data.appointments : [];
      visibleQueueCount = 20;
      queueSummary.textContent = data.booked_count + " tickets · next number #" + data.next_token;
      renderQueue();
    } catch (error) {
      if (requestId !== queueRequest) return;
      queueSummary.textContent = "Could not load live queue: " + errorMessage(error);
    }
  }

  document.querySelectorAll("[data-open-booking]").forEach(function (button) {
    button.addEventListener("click", function () { openBooking(); });
  });
  document.querySelectorAll("[data-book-service]").forEach(function (button) {
    button.addEventListener("click", function () { openBooking(button.dataset.bookService); });
  });
  document.querySelector("#booking-backdrop .modal-close").addEventListener("click", function () { closeBackdrop(bookingBackdrop); });
  bookingBackdrop.addEventListener("click", function (event) {
    if (event.target === bookingBackdrop) closeBackdrop(bookingBackdrop);
  });
  document.getElementById("booking-done").addEventListener("click", function () { closeBackdrop(bookingBackdrop); });
  document.getElementById("booking-reschedule").addEventListener("click", function () {
    bookingSuccess.classList.remove("is-visible");
    bookingFormView.style.display = "block";
    if (lastBooking) {
      if (lastBooking.serviceId) serviceSelect.value = lastBooking.serviceId;
      fillStylistSelect();
      if (lastBooking.stylistId) stylistSelect.value = lastBooking.stylistId;
      if (lastBooking.name) document.getElementById("guest-name").value = lastBooking.name;
      if (lastBooking.phone) document.getElementById("guest-phone").value = lastBooking.phone;
    }
    fillStylistSelect();
    updateServiceMeta();
    refreshNextSlot();
  });
  document.getElementById("booking-cancel").addEventListener("click", async function () {
    if (!lastBooking || !lastBooking.id) { closeBackdrop(bookingBackdrop); return; }
    try {
      await callRpc("cancel_appointment", { p_appointment_id: lastBooking.id });
      showToast("Ticket #" + lastBooking.token + " cancelled.");
      closeBackdrop(bookingBackdrop);
      loadQueue().catch(function () {});
    } catch (error) {
      showToast(errorMessage(error), true);
    }
  });
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && bookingBackdrop.classList.contains("is-open")) closeBackdrop(bookingBackdrop);
  });

  serviceSelect.addEventListener("change", function () { fillStylistSelect(); updateServiceMeta(); refreshNextSlot(); });
  stylistSelect.addEventListener("change", function () { fillStylistSelect(); refreshNextSlot(); });
  appointmentDate.addEventListener("change", function () { renderQuickDatePills(); loadCatalog().catch(function () {}); refreshNextSlot(); });
  if (queueSearch) queueSearch.addEventListener("input", renderQueue);
  if (queueStatusFilter) queueStatusFilter.addEventListener("change", renderQueue);
  const serviceSearch = document.getElementById("service-search");
  if (serviceSearch) serviceSearch.addEventListener("input", updateServiceCards);
  const themeToggle = document.getElementById("theme-toggle");
  if (themeToggle) {
    try {
      if (localStorage.getItem("maison_elise_theme") === "dark") {
        document.documentElement.setAttribute("data-theme", "dark");
        themeToggle.textContent = "☀️";
      }
    } catch (_e) {}
    themeToggle.addEventListener("click", function () {
      const isDark = document.documentElement.getAttribute("data-theme") === "dark";
      if (isDark) {
        document.documentElement.removeAttribute("data-theme");
        themeToggle.textContent = "🌙";
        try { localStorage.setItem("maison_elise_theme", "light"); } catch (_e) {}
      } else {
        document.documentElement.setAttribute("data-theme", "dark");
        themeToggle.textContent = "☀️";
        try { localStorage.setItem("maison_elise_theme", "dark"); } catch (_e) {}
      }
    });
  }
  bookingForm.addEventListener("submit", submitBooking);
  queueDate.addEventListener("change", loadQueue);
  document.getElementById("copyright-year").textContent = String(new Date().getFullYear());

  const menuToggle = document.querySelector(".menu-toggle");
  const nav = document.getElementById("site-nav");
  menuToggle.addEventListener("click", function () {
    const isOpen = menuToggle.getAttribute("aria-expanded") === "true";
    menuToggle.setAttribute("aria-expanded", String(!isOpen));
    nav.classList.toggle("is-open", !isOpen);
  });
  nav.querySelectorAll("a").forEach(function (link) {
    link.addEventListener("click", function () {
      nav.classList.remove("is-open");
      menuToggle.setAttribute("aria-expanded", "false");
    });
  });

  configureDates();
  loadCatalog().catch(function (error) {
    setStatus(bookingSetupStatus, "Could not load live booking: " + errorMessage(error), true);
  });
  loadQueue();
  window.setInterval(function () { loadQueue(); }, 30000);
}());
