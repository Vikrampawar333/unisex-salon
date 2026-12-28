(function () {
  "use strict";

  const config = window.SALON_CONFIG || {};
  const i18n = window.PUNE_I18N;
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
  let bookingInFlight = false;
  let currentQueue = [];
  let visibleQueueCount = 20;
  let queueRequest = 0;
  let lastBooking = null;
  let lastQueueMeta = null;
  let selectedServiceCat = "all";

  function t(key, vars) {
    return i18n ? i18n.t(key, vars) : key;
  }

  function svcName(name) {
    return i18n ? i18n.translateService(name) : name;
  }

  function catName(cat) {
    return i18n ? i18n.translateCategory(cat) : cat;
  }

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
    const locale = i18n ? i18n.localeTag() : "en-IN";
    return new Date(parts[0], parts[1] - 1, parts[2], 12).toLocaleDateString(locale, options);
  }

  function timeLabel(timestamp) {
    const locale = i18n ? i18n.localeTag() : "en-IN";
    return new Intl.DateTimeFormat(locale, {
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
      { label: t("modal.today"), value: today },
      { label: t("modal.tomorrow"), value: addDays(today, 1) },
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
    if (dur) pills.push(t("modal.durPill", { min: dur }));
    if (service.price_inr != null) pills.push("₹" + Number(service.price_inr).toLocaleString("en-IN"));
    if (service.category) pills.push(catName(service.category));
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
    addOption(serviceSelect, "", t("modal.chooseSvc"));
    catalog.services.forEach(function (service) {
      addOption(serviceSelect, service.id, svcName(service.name) + " · ₹" + Number(service.price_inr).toLocaleString("en-IN"));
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
      queue.textContent = qCount === 0 ? t("modal.availNow") : t("modal.waiting", { count: qCount, min: wMin });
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
    addOption(stylistSelect, "any", t("modal.anySty"));
    const matchingStaff = catalog.staff.filter(function (staff) {
      return staff.is_active !== false && staff.services.some(function (service) { return service.service_id === serviceId; });
    });
    matchingStaff.forEach(function (staff) {
      addOption(stylistSelect, staff.id, staff.name);
    });
    stylistSelect.value = matchingStaff.some(function (s) { return s.id === previousValue; }) ? previousValue : "any";
    renderBookingStaffCards(matchingStaff);
  }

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
      btn.textContent = cat === "all" ? t("svc.all") : catName(cat);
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
      if (sq && (service.name + " " + svcName(service.name) + " " + cat + " " + catName(cat)).toLowerCase().indexOf(sq) === -1) return false;
      return true;
    });

    if (countEl) {
      countEl.textContent = t("svc.showingCount", { shown: filtered.length, total: catalog.services.length });
    }

    grid.replaceChildren();
    if (!filtered.length) {
      grid.innerHTML = '<div style="grid-column:1/-1;padding:28px;text-align:center;color:var(--muted);">' + t("svc.noMatch") + '</div>';
      return;
    }
    filtered.forEach(function (service) {
      const card = document.createElement("article");
      card.className = "service-card";
      const dur = service.default_duration_minutes || service.duration_minutes || 45;
      const cat = catName(service.category || "Salon");
      const displayTitle = svcName(service.name);

      const top = document.createElement("div");
      const tag = document.createElement("span");
      tag.className = "service-tag";
      tag.textContent = cat;
      const h3 = document.createElement("h3");
      h3.textContent = displayTitle;
      const desc = document.createElement("p");
      desc.textContent = t("svc.cardDesc");
      top.append(tag, h3, desc);

      const bottom = document.createElement("div");
      const meta = document.createElement("div");
      meta.className = "service-meta";
      const durSpan = document.createElement("span");
      durSpan.textContent = t("svc.fromMin", { min: dur });
      const priceStrong = document.createElement("strong");
      priceStrong.textContent = "₹" + Number(service.price_inr).toLocaleString("en-IN");
      meta.append(durSpan, priceStrong);

      const btn = document.createElement("button");
      btn.className = "button";
      btn.style.cssText = "width:100%;margin-top:14px;";
      btn.type = "button";
      btn.textContent = t("svc.bookBtn");
      btn.addEventListener("click", function () { openBooking(service.name); });

      bottom.append(meta, btn);
      card.append(top, bottom);
      grid.appendChild(card);
    });
  }

  function updateSetupStatusText() {
    if (catalog.services.length === 0 || catalog.staff.length === 0) {
      setStatus(bookingSetupStatus, t("modal.noStaffSvc"), true);
    } else {
      setStatus(bookingSetupStatus, t("modal.connected"), false);
    }
  }

  function renderTeamShowcase() {
    const grid = document.getElementById("team-grid");
    if (!grid) return;
    grid.replaceChildren();
    const activeStaff = (catalog.staff || []).filter(function (st) { return st.is_active !== false; });
    activeStaff.forEach(function (st) {
      const card = document.createElement("article");
      card.className = "team-card";
      if (st.photo) {
        const img = document.createElement("img");
        img.className = "team-avatar";
        img.src = st.photo;
        img.alt = st.name;
        card.appendChild(img);
      } else {
        const fb = document.createElement("div");
        fb.className = "team-avatar-fallback";
        fb.textContent = (st.name || "S").slice(0, 2).toUpperCase();
        card.appendChild(fb);
      }
      const name = document.createElement("h3");
      name.textContent = st.name;
      const role = document.createElement("span");
      role.className = "team-role";
      role.textContent = st.role || "Stylist";
      const status = document.createElement("span");
      status.className = "team-status";
      const qCount = st.queue_count || 0;
      const wMin = st.wait_minutes || 0;
      status.textContent = qCount === 0 ? t("modal.availNow") : t("modal.waiting", { count: qCount, min: wMin });

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "button";
      btn.style.width = "100%";
      btn.textContent = t("team.bookBtn", { name: st.name.split(" ")[0] });
      btn.addEventListener("click", function () {
        openBooking();
        const firstMatching = catalog.services.find(function (svc) {
          return (st.services || []).some(function (x) { return x.service_id === svc.id; });
        });
        if (firstMatching) {
          serviceSelect.value = firstMatching.id;
          fillStylistSelect();
          stylistSelect.value = st.id;
          fillStylistSelect();
          updateServiceMeta();
          refreshNextSlot();
        }
      });

      card.append(name, role, status, btn);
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
    renderTeamShowcase();
    updateSetupStatusText();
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
    bookingInFlight = false;
    bookingSubmit.textContent = t("modal.submit");
    // Scroll Progress Bar + Reveal Animations
  const scrollBar = document.getElementById("scroll-progress");
  window.addEventListener("scroll", function () {
    if (!scrollBar) return;
    const h = document.documentElement;
    const max = h.scrollHeight - h.clientHeight;
    scrollBar.style.width = (max > 0 ? Math.min(100, (h.scrollTop / max) * 100) : 0) + "%";
  }, { passive: true });

  if ("IntersectionObserver" in window) {
    const revObs = new IntersectionObserver(function (entries) {
      entries.forEach(function (ent) {
        if (ent.isIntersecting) {
          ent.target.classList.add("is-in");
          revObs.unobserve(ent.target);
        }
      });
    }, { threshold: 0.01 });
    document.querySelectorAll(".reveal").forEach(function (el) { revObs.observe(el); });
  } else {
    document.querySelectorAll(".reveal").forEach(function (el) { el.classList.add("is-in"); });
  }

  // Auto-Rotating Studio Gallery Carousel + Lightbox
  (function initStudioCarousel() {
    const shell = document.getElementById("studio-carousel");
    const track = document.getElementById("studio-carousel-track");
    const dotsBox = document.getElementById("studio-carousel-dots");
    const prevBtn = document.getElementById("gal-prev");
    const nextBtn = document.getElementById("gal-next");
    if (!shell || !track) return;

    const slides = Array.from(track.children);
    let index = 0;
    let timer = null;

    function visibleCount() {
      return window.innerWidth <= 960 ? 2 : 4;
    }

    function maxIndex() {
      return Math.max(0, slides.length - visibleCount());
    }

    function renderDots() {
      if (!dotsBox) return;
      const total = maxIndex() + 1;
      dotsBox.replaceChildren();
      for (let i = 0; i < total; i++) {
        const d = document.createElement("button");
        d.type = "button";
        d.className = "carousel-dot" + (i === index ? " is-active" : "");
        d.setAttribute("aria-label", "Slide " + (i + 1));
        d.addEventListener("click", function () { goTo(i); });
        dotsBox.appendChild(d);
      }
    }

    function goTo(nextIdx) {
      const mx = maxIndex();
      index = nextIdx > mx ? 0 : (nextIdx < 0 ? mx : nextIdx);
      const slideW = slides[0] ? slides[0].getBoundingClientRect().width + 18 : 0;
      track.style.transform = "translate3d(" + (-index * slideW) + "px, 0, 0)";
      renderDots();
    }

    function startAuto() {
      if (timer) window.clearInterval(timer);
      timer = window.setInterval(function () { goTo(index + 1); }, 2800);
    }

    function stopAuto() {
      if (timer) { window.clearInterval(timer); timer = null; }
    }

    if (prevBtn) prevBtn.addEventListener("click", function () { goTo(index - 1); startAuto(); });
    if (nextBtn) nextBtn.addEventListener("click", function () { goTo(index + 1); startAuto(); });
    shell.addEventListener("mouseenter", stopAuto);
    shell.addEventListener("mouseleave", startAuto);
    window.addEventListener("resize", function () { goTo(index); });

    // Lightbox click
    const lb = document.getElementById("studio-lightbox");
    const lbImg = document.getElementById("lightbox-img");
    const lbTitle = document.getElementById("lightbox-title");
    const lbClose = document.getElementById("lightbox-close");
    const lbBook = document.getElementById("lightbox-book");
    slides.forEach(function (sl) {
      sl.addEventListener("click", function () {
        const img = sl.querySelector("img");
        const cap = sl.querySelector(".gallery-cap");
        if (lb && lbImg && img) {
          lbImg.src = img.src;
          if (lbTitle && cap) lbTitle.textContent = cap.textContent;
          lb.classList.add("is-open");
          lb.setAttribute("aria-hidden", "false");
          stopAuto();
        }
      });
    });
    function closeLb() {
      if (!lb) return;
      lb.classList.remove("is-open");
      lb.setAttribute("aria-hidden", "true");
      startAuto();
    }
    if (lbClose) lbClose.addEventListener("click", closeLb);
    if (lb) lb.addEventListener("click", function (e) { if (e.target === lb) closeLb(); });
    if (lbBook) lbBook.addEventListener("click", function () { closeLb(); openBooking(); });

    renderDots();
    startAuto();
  }());

  // Interactive Before / After Comparison Slider
  (function initBeforeAfter() {
    const range = document.getElementById("ba-range");
    const wrap = document.getElementById("ba-after-wrap");
    const divider = document.getElementById("ba-divider");
    if (!range || !wrap || !divider) return;
    function sync(val) {
      wrap.style.width = val + "%";
      divider.style.left = val + "%";
    }
    range.addEventListener("input", function () { sync(range.value); });
    sync(range.value);
  }());

  configureDates();
    fillServiceSelect(serviceName);
    fillStylistSelect();
    updateServiceMeta();
    slotPreview.classList.remove("is-available", "is-unavailable");
    slotPreview.textContent = t("modal.slotPrompt");
    bookingSubmit.disabled = catalog.services.length === 0 || catalog.staff.length === 0;
    document.querySelector("#booking-backdrop .modal-close").focus();
    if (serviceSelect.value) refreshNextSlot();
  }

  function closeBackdrop(backdrop) {
    if (backdrop === bookingBackdrop && bookingInFlight) {
      showToast(t("modal.finishing"));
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
      slotPreview.textContent = t("modal.slotPrompt");
      return;
    }
    bookingSubmit.disabled = true;
    slotPreview.classList.remove("is-available", "is-unavailable");
    slotPreview.textContent = t("modal.checkingSlot");
    try {
      const slot = await callRpc("get_next_available_slot", {
        p_date: appointmentDate.value,
        p_service_id: serviceSelect.value,
        p_staff_id: stylistSelect.value === "any" ? null : stylistSelect.value
      });
      if (requestId !== nextSlotRequest) return;
      if (!slot) {
        slotPreview.classList.add("is-unavailable");
        slotPreview.textContent = t("modal.noSlot");
        return;
      }
      slotPreview.classList.add("is-available");
      slotPreview.textContent = t("modal.slotFound", {
        time: timeLabel(slot.starts_at),
        staff: slot.staff_name,
        finish: finishTimeLabel(slot.starts_at, slot.duration_minutes),
        min: slot.duration_minutes
      });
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
    caption.textContent = t("modal.ticketCaption");
    ticket.appendChild(caption);

    const summary = document.getElementById("booking-summary");
    summary.textContent = t("modal.summaryLine", {
      service: svcName(booking.service_name),
      date: dateLabel(salonDateKey(new Date(booking.starts_at)), { weekday: "long", day: "numeric", month: "long" }),
      time: timeLabel(booking.starts_at),
      finish: finishTimeLabel(booking.starts_at, booking.duration_minutes),
      staff: booking.staff_name,
      min: booking.duration_minutes,
      code: booking.booking_code ? t("modal.bookingCode", { code: booking.booking_code }) : ""
    });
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
    bookingSubmit.textContent = t("modal.confirming");
    try {
      const result = await callRpc("create_booking", {
        p_date: appointmentDate.value,
        p_service_id: serviceSelect.value,
        p_staff_id: stylistSelect.value === "any" ? null : stylistSelect.value,
        p_customer_name: guestName,
        p_customer_phone: guestPhone
      });
      if (!result || !result.token || !result.starts_at) {
        throw new Error(t("modal.incomplete"));
      }
      showBookingConfirmation(result);
      loadCatalog().catch(function () {});
      loadQueue().catch(function () {});
    } catch (error) {
      setStatus(bookingSetupStatus, errorMessage(error), true);
      bookingSubmit.disabled = false;
    } finally {
      bookingInFlight = false;
      bookingSubmit.textContent = t("modal.submit");
    }
  }

  function statusLabel(status) {
    return t("status." + status);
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
        empty.textContent = t("queue.noMatch");
        const clearBtn = document.createElement("button");
        clearBtn.type = "button";
        clearBtn.className = "staff-small-button";
        clearBtn.style.marginLeft = "10px";
        clearBtn.textContent = t("queue.clearFilters");
        clearBtn.addEventListener("click", function () {
          if (queueSearch) queueSearch.value = "";
          if (queueStatusFilter) queueStatusFilter.value = "all";
          renderQueue();
        });
        empty.appendChild(clearBtn);
      } else {
        empty.textContent = t("queue.emptyDay");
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
      status.className = "queue-status st-" + appointment.status;
      status.textContent = statusLabel(appointment.status);
      row.append(ticket, time, staff, status);
      queueList.appendChild(row);
    });

    if (filteredQueue.length > visibleQueueCount) {
      const more = document.createElement("button");
      more.type = "button";
      more.className = "staff-small-button queue-more";
      more.textContent = t("queue.showMore");
      more.addEventListener("click", function () { visibleQueueCount += 20; renderQueue(); });
      queueList.appendChild(more);
    }
  }

  function updateQueueSummaryText() {
    if (!lastQueueMeta) return;
    queueSummary.innerHTML = '<span class="live-dot"></span><span></span>';
    queueSummary.lastElementChild.textContent = t("queue.summary", {
      booked: lastQueueMeta.booked_count,
      next: lastQueueMeta.next_token
    });
  }

  async function loadQueue() {
    const requestId = ++queueRequest;
    queueSummary.innerHTML = '<span class="live-dot"></span><span></span>';
    queueSummary.lastElementChild.textContent = t("queue.refreshing");
    try {
      const data = await callRpc("get_public_queue", { p_date: queueDate.value });
      if (requestId !== queueRequest) return;
      currentQueue = Array.isArray(data.appointments) ? data.appointments : [];
      visibleQueueCount = 20;
      lastQueueMeta = { booked_count: data.booked_count, next_token: data.next_token };
      updateQueueSummaryText();
      renderQueue();
    } catch (error) {
      if (requestId !== queueRequest) return;
      queueSummary.textContent = t("queue.err", { err: errorMessage(error) });
    }
  }

  const DEFAULT_REVIEWS = [
    { name: "Rohan Deshmukh", area: "Koregaon Park, Pune", service: "Signature Haircut & Blowdry", stars: 5, quoteKey: "rev.q1" },
    { name: "Sneha Joshi", area: "Baner, Pune", service: "Botanical Gloss & Colour", stars: 5, quoteKey: "rev.q2" },
    { name: "Amit Kulkarni", area: "Kothrud, Pune", service: "Nourishing Scalp & Hair Spa", stars: 5, quoteKey: "rev.q3" },
    { name: "Pooja Gokhale", area: "Viman Nagar, Pune", service: "Calm Skin Ritual Facial", stars: 5, quoteKey: "rev.q4" },
    { name: "Siddharth Bhosale", area: "Aundh, Pune", service: "Classic Cut & Beard Styling", stars: 5, quoteKey: "rev.q5" },
    { name: "Tanvi Deshpande", area: "Wakad, Pune", service: "Pune Glow & Grooming Combo", stars: 5, quoteKey: "rev.q6" }
  ];

  function loadCustomReviews() {
    try {
      const list = JSON.parse(localStorage.getItem("pune_salon_reviews") || "[]");
      return Array.isArray(list) ? list : [];
    } catch (_e) { return []; }
  }

  function renderReviews() {
    const grid = document.getElementById("reviews-grid");
    if (!grid) return;
    const custom = loadCustomReviews();
    const all = custom.concat(DEFAULT_REVIEWS);
    const badge = document.getElementById("review-count-badge");
    if (badge) badge.textContent = t("rev.totalCount", { count: 348 + custom.length });

    grid.replaceChildren();
    all.forEach(function (rv) {
      const card = document.createElement("article");
      card.className = "review-card";

      const head = document.createElement("div");
      head.className = "review-head";
      const user = document.createElement("div");
      user.className = "review-user";
      const av = document.createElement("div");
      av.className = "review-avatar";
      av.textContent = (rv.name || "P").split(" ").map(function (w) { return w[0]; }).join("").slice(0, 2).toUpperCase();
      const author = document.createElement("div");
      author.className = "review-author";
      const strong = document.createElement("strong");
      strong.textContent = rv.name;
      const small = document.createElement("small");
      small.textContent = rv.area;
      author.append(strong, small);
      user.append(av, author);

      const ver = document.createElement("span");
      ver.className = "review-verified";
      ver.textContent = t("rev.verified");
      head.append(user, ver);

      const stars = document.createElement("div");
      stars.className = "review-stars";
      const n = Math.max(1, Math.min(5, Number(rv.stars) || 5));
      stars.textContent = "★★★★★".slice(0, n) + "☆☆☆☆☆".slice(0, 5 - n);

      const p = document.createElement("p");
      p.textContent = rv.quoteKey ? t(rv.quoteKey) : ('"' + rv.text + '"');

      const pill = document.createElement("span");
      pill.className = "review-service-pill";
      pill.textContent = svcName(rv.service);

      card.append(head, stars, p, pill);
      grid.appendChild(card);
    });
  }

  function applyLanguage() {
    if (i18n) i18n.applyDomTranslations(document);
    const footerEl = document.getElementById("footer-copy-text");
    if (footerEl) {
      footerEl.textContent = t("footer.copy", { year: String(new Date().getFullYear()) });
    }
    fillServiceSelect(bookingBackdrop.classList.contains("is-open") ? pendingServiceName : null);
    fillStylistSelect();
    renderQuickDatePills();
    updateServiceMeta();
    updateServiceCards();
    renderTeamShowcase();
    renderReviews();
    updateSetupStatusText();
    updateQueueSummaryText();
    renderQueue();
    if (bookingBackdrop.classList.contains("is-open") && serviceSelect.value) {
      refreshNextSlot();
    }
  }

  document.querySelectorAll("[data-lang-btn]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      if (!i18n) return;
      i18n.setLang(btn.getAttribute("data-lang-btn"));
      applyLanguage();
    });
  });

  document.querySelectorAll("[data-open-booking]").forEach(function (button) {
    button.addEventListener("click", function () { openBooking(); });
  });
  document.querySelectorAll("[data-book-service]").forEach(function (button) {
    button.addEventListener("click", function (e) {
      e.preventDefault();
      openBooking(button.dataset.bookService);
    });
  });

  const revForm = document.getElementById("review-form");
  const toggleRevBtn = document.getElementById("toggle-review-form");
  const cancelRevBtn = document.getElementById("cancel-review-form");
  if (toggleRevBtn && revForm) {
    toggleRevBtn.addEventListener("click", function () { revForm.hidden = !revForm.hidden; });
  }
  if (cancelRevBtn && revForm) {
    cancelRevBtn.addEventListener("click", function () { revForm.hidden = true; });
  }
  if (revForm) {
    revForm.addEventListener("submit", function (e) {
      e.preventDefault();
      const custom = loadCustomReviews();
      custom.unshift({
        name: document.getElementById("rev-name").value.trim(),
        area: document.getElementById("rev-area").value.trim(),
        service: document.getElementById("rev-service").value.trim(),
        stars: Number(document.getElementById("rev-stars").value) || 5,
        text: document.getElementById("rev-text").value.trim()
      });
      try { localStorage.setItem("pune_salon_reviews", JSON.stringify(custom.slice(0, 12))); } catch (_err) {}
      revForm.reset();
      revForm.hidden = true;
      renderReviews();
      showToast(t("rev.posted"));
    });
  }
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
      showToast(t("modal.cancelled", { token: lastBooking.token }));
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

  // Scroll Progress Bar + Reveal Animations
  const scrollBar = document.getElementById("scroll-progress");
  window.addEventListener("scroll", function () {
    if (!scrollBar) return;
    const h = document.documentElement;
    const max = h.scrollHeight - h.clientHeight;
    scrollBar.style.width = (max > 0 ? Math.min(100, (h.scrollTop / max) * 100) : 0) + "%";
  }, { passive: true });

  if ("IntersectionObserver" in window) {
    const revObs = new IntersectionObserver(function (entries) {
      entries.forEach(function (ent) {
        if (ent.isIntersecting) {
          ent.target.classList.add("is-in");
          revObs.unobserve(ent.target);
        }
      });
    }, { threshold: 0.01 });
    document.querySelectorAll(".reveal").forEach(function (el) { revObs.observe(el); });
  } else {
    document.querySelectorAll(".reveal").forEach(function (el) { el.classList.add("is-in"); });
  }

  // Auto-Rotating Studio Gallery Carousel + Lightbox
  (function initStudioCarousel() {
    const shell = document.getElementById("studio-carousel");
    const track = document.getElementById("studio-carousel-track");
    const dotsBox = document.getElementById("studio-carousel-dots");
    const prevBtn = document.getElementById("gal-prev");
    const nextBtn = document.getElementById("gal-next");
    if (!shell || !track) return;

    const slides = Array.from(track.children);
    let index = 0;
    let timer = null;

    function visibleCount() {
      return window.innerWidth <= 960 ? 2 : 4;
    }

    function maxIndex() {
      return Math.max(0, slides.length - visibleCount());
    }

    function renderDots() {
      if (!dotsBox) return;
      const total = maxIndex() + 1;
      dotsBox.replaceChildren();
      for (let i = 0; i < total; i++) {
        const d = document.createElement("button");
        d.type = "button";
        d.className = "carousel-dot" + (i === index ? " is-active" : "");
        d.setAttribute("aria-label", "Slide " + (i + 1));
        d.addEventListener("click", function () { goTo(i); });
        dotsBox.appendChild(d);
      }
    }

    function goTo(nextIdx) {
      const mx = maxIndex();
      index = nextIdx > mx ? 0 : (nextIdx < 0 ? mx : nextIdx);
      const slideW = slides[0] ? slides[0].getBoundingClientRect().width + 18 : 0;
      track.style.transform = "translate3d(" + (-index * slideW) + "px, 0, 0)";
      renderDots();
    }

    function startAuto() {
      if (timer) window.clearInterval(timer);
      timer = window.setInterval(function () { goTo(index + 1); }, 2800);
    }

    function stopAuto() {
      if (timer) { window.clearInterval(timer); timer = null; }
    }

    if (prevBtn) prevBtn.addEventListener("click", function () { goTo(index - 1); startAuto(); });
    if (nextBtn) nextBtn.addEventListener("click", function () { goTo(index + 1); startAuto(); });
    shell.addEventListener("mouseenter", stopAuto);
    shell.addEventListener("mouseleave", startAuto);
    window.addEventListener("resize", function () { goTo(index); });

    // Lightbox click
    const lb = document.getElementById("studio-lightbox");
    const lbImg = document.getElementById("lightbox-img");
    const lbTitle = document.getElementById("lightbox-title");
    const lbClose = document.getElementById("lightbox-close");
    const lbBook = document.getElementById("lightbox-book");
    slides.forEach(function (sl) {
      sl.addEventListener("click", function () {
        const img = sl.querySelector("img");
        const cap = sl.querySelector(".gallery-cap");
        if (lb && lbImg && img) {
          lbImg.src = img.src;
          if (lbTitle && cap) lbTitle.textContent = cap.textContent;
          lb.classList.add("is-open");
          lb.setAttribute("aria-hidden", "false");
          stopAuto();
        }
      });
    });
    function closeLb() {
      if (!lb) return;
      lb.classList.remove("is-open");
      lb.setAttribute("aria-hidden", "true");
      startAuto();
    }
    if (lbClose) lbClose.addEventListener("click", closeLb);
    if (lb) lb.addEventListener("click", function (e) { if (e.target === lb) closeLb(); });
    if (lbBook) lbBook.addEventListener("click", function () { closeLb(); openBooking(); });

    renderDots();
    startAuto();
  }());

  // Interactive Before / After Comparison Slider
  (function initBeforeAfter() {
    const range = document.getElementById("ba-range");
    const wrap = document.getElementById("ba-after-wrap");
    const divider = document.getElementById("ba-divider");
    if (!range || !wrap || !divider) return;
    function sync(val) {
      wrap.style.width = val + "%";
      divider.style.left = val + "%";
    }
    range.addEventListener("input", function () { sync(range.value); });
    sync(range.value);
  }());

  configureDates();
  applyLanguage();
  loadCatalog().catch(function (error) {
    setStatus(bookingSetupStatus, "Could not load live booking: " + errorMessage(error), true);
  });
  loadQueue();
  window.setInterval(function () { loadQueue(); }, 30000);
}());
