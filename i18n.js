(function () {
  "use strict";

  const LANG_KEY = "pune_salon_lang";
  const SUPPORTED = ["en", "hi", "mr"];

  const SERVICE_NAMES = {
    "Signature Haircut & Blowdry": {
      hi: "सिग्नेचर हेयरकट और ब्लोड्राई",
      mr: "सिग्नेचर हेअरकट आणि ब्लोड्राय"
    },
    "Botanical Gloss & Colour": {
      hi: "बोटैनिकल ग्लॉस और हेयर कलर",
      mr: "बोटॅनिकल ग्लॉस आणि हेअर कलर"
    },
    "Calm Skin Ritual Facial": {
      hi: "काम स्किन रिचुअल फेशियल",
      mr: "काम स्किन रिच्युअल फेशियल"
    },
    "Nourishing Scalp & Hair Spa": {
      hi: "नरिशिंग स्कैल्प और हेयर स्पा",
      mr: "नरिशिंग स्कॅल्प आणि हेअर स्पा"
    }
  };

  const CATEGORY_NAMES = {
    Hair: { en: "Hair", hi: "हेयर", mr: "हेअर" },
    Colour: { en: "Colour", hi: "कलर", mr: "कलर" },
    Skin: { en: "Skin", hi: "स्किन", mr: "स्किन" },
    Ritual: { en: "Ritual", hi: "रिचुअल", mr: "स्पा / केअर" },
    Salon: { en: "Salon", hi: "सलून", mr: "सलून" }
  };

  const DICT = {
    en: {
      // Navigation & Brand
      "brand.name": "Pune Studio",
      "brand.sub": "Unisex Salon • Koregaon Park",
      "nav.home": "Home",
      "nav.services": "Services",
      "nav.how": "How It Works",
      "nav.queue": "Live Queue",
      "nav.contact": "Visit Pune",
      "nav.book": "Book Visit",
      "aria.home": "Pune Studio Home",
      "aria.theme": "Toggle dark mode",
      "aria.menu": "Open navigation",

      // Hero
      "hero.badge": "Pune's Smart Unisex Salon • Koregaon Park & Baner",
      "hero.title": "Zero Waiting. Just Your Best Look in Pune.",
      "hero.lead": "Check live Pune stylist availability, see exact waiting minutes from home, and get an instant WhatsApp queue ticket before you step out.",
      "hero.cta": "Book Your Visit",
      "hero.queueCta": "View Live Queue →",
      "hero.stat1Num": "0 min",
      "hero.stat1Lbl": "Lobby Wait",
      "hero.stat2Num": "Live",
      "hero.stat2Lbl": "Stylist Slots",
      "hero.stat3Num": "WhatsApp",
      "hero.stat3Lbl": "Turn Alerts",
      "hero.areas": "Serving Pune: Koregaon Park · Baner · Kothrud · Viman Nagar · FC Road",
      "hero.floatTitle": "Skip the waiting room",
      "hero.floatSub": "Track live stylist slots across Pune before arriving",
      "hero.floatBtn": "Book Now",
      "hero.imgAlt": "Pune Unisex Salon interior",

      // Services
      "svc.eyebrow": "Pune Rate Card & Menu",
      "svc.title": "Curated Salon Services",
      "svc.sub": "Transparent ₹ pricing and live stylist durations updated directly from our Pune studio.",
      "svc.all": "All",
      "svc.searchLbl": "Search Services",
      "svc.searchPh": "Search haircut, facial, spa, colour…",
      "svc.showingAll": "Showing all services",
      "svc.showingCount": "Showing {shown} of {total}",
      "svc.noMatch": "No services match your search.",
      "svc.cardDesc": "Tailored Pune studio care with live stylist availability and exact arrival timing.",
      "svc.fromMin": "From {min} min",
      "svc.bookBtn": "Book This Service ↗",

      // Steps
      "steps.eyebrow": "Simple 3-Step Flow",
      "steps.title": "How Pune Live Booking Works",
      "steps.sub": "Built for busy Pune schedules — book in 20 seconds without any login or app download.",
      "step1.title": "Choose Service & Active Stylist",
      "step1.desc": "See active stylists with their photo, live queue count, and waiting time before selecting.",
      "step2.title": "Get Your Exact Arrival Time",
      "step2.desc": "We calculate your exact arrival & finish time from service duration and live chair availability.",
      "step3.title": "Track Live & Get WhatsApp Alert",
      "step3.desc": "Watch the live Pune queue board anytime and get an automatic WhatsApp alert on your turn.",

      // Queue
      "queue.eyebrow": "Real-Time Pune Board",
      "queue.title": "Live Appointment Queue",
      "queue.sub": "Search by ticket number or stylist, or filter by status. Auto-updates every 30 seconds.",
      "queue.dateLbl": "Date",
      "queue.searchPh": "Search ticket # or stylist…",
      "queue.allStatuses": "All statuses",
      "queue.connecting": "Connecting to live queue…",
      "queue.refreshing": "Refreshing live queue…",
      "queue.summary": "{booked} tickets · next #{next}",
      "queue.err": "Could not load live queue: {err}",
      "queue.colTicket": "Ticket",
      "queue.colArrival": "Arrival",
      "queue.colStylist": "Stylist",
      "queue.colStatus": "Status",
      "queue.loading": "Loading live queue…",
      "queue.noMatch": "No tickets match your current search or filter.",
      "queue.clearFilters": "Clear filters",
      "queue.emptyDay": "No appointments booked for this day yet. You could be the first.",
      "queue.showMore": "Show more tickets",
      "queue.privacy": "Guest names and phone numbers are kept private on this public board.",

      // Visit & Footer
      "visit.eyebrow": "Visit Our Pune Studio",
      "visit.title": "Pune Studio — Koregaon Park",
      "visit.addr": "Lane 7, Koregaon Park, Pune, Maharashtra 411001",
      "visit.hours": "Open Tuesday – Sunday · 10:00 AM to 9:00 PM",
      "visit.areas": "Easy access from Kalyani Nagar, Viman Nagar, Camp & Baner",
      "visit.ctaText": "Ready for your next appointment or want to check live stylist wait times?",
      "visit.bookBtn": "Book Visit",
      "visit.queueBtn": "View Live Queue",
      "footer.copy": "© {year} Pune Studio Unisex Salon. All rights reserved.",
      "footer.book": "Book Appointment ↗",

      // Booking Modal
      "modal.eyebrow": "Book Your Visit",
      "modal.title": "Reserve your Pune slot",
      "modal.sub": "Select a service and an active stylist to see your exact arrival time.",
      "modal.step1": "1. Choose a service",
      "modal.step2": "2. Choose an active stylist",
      "modal.step3": "3. Choose a day",
      "modal.loadingSvc": "Loading services…",
      "modal.loadingSty": "Loading stylists…",
      "modal.chooseSvc": "Choose a service",
      "modal.anySty": "Any available stylist",
      "modal.availNow": "Available now",
      "modal.waiting": "{count} waiting · ~{min}m",
      "modal.durPill": "Duration: {min} min",
      "modal.today": "Today",
      "modal.tomorrow": "Tomorrow",
      "modal.slotPrompt": "Choose a service and day to check the next available time.",
      "modal.checkingSlot": "Checking live stylist availability…",
      "modal.noSlot": "No appointment is available for this choice. Try another day or select any available stylist.",
      "modal.slotFound": "Arrive at {time} with {staff} · estimated finish {finish} ({min} minutes). Checked again on confirm.",
      "modal.nameLbl": "Your name",
      "modal.namePh": "e.g. Aarav Kulkarni",
      "modal.phoneLbl": "WhatsApp / Phone",
      "modal.phonePh": "+919876543210",
      "modal.submit": "Confirm my appointment ↗",
      "modal.confirming": "Confirming your appointment…",
      "modal.note": "Ticket number and arrival time are assigned from live stylist availability.",
      "modal.noStaffSvc": "No active stylists or services available right now.",
      "modal.connected": "Live availability connected. Choose a stylist or let us find the earliest one.",
      "modal.finishing": "Finishing your booking. Please wait a moment.",
      "modal.incomplete": "The booking service returned an incomplete confirmation.",
      "modal.confEyebrow": "Confirmed",
      "modal.confTitle": "You're all booked!",
      "modal.confSub": "Show this ticket number when you arrive at our Pune studio.",
      "modal.ticketCaption": "Your ticket number",
      "modal.summaryLine": "{service} · {date} · arrive {time} · expected finish {finish} · {staff} · {min} min{code}",
      "modal.bookingCode": " · Booking code {code}",
      "modal.done": "Done",
      "modal.reschedule": "Reschedule",
      "modal.cancel": "Cancel appointment",
      "modal.cancelled": "Ticket #{token} cancelled.",

      // Statuses
      "status.booked": "Booked",
      "status.arrived": "Arrived",
      "status.in_service": "In service",
      "status.completed": "Complete",
      "status.cancelled": "Cancelled",
      "status.completedAdmin": "Completed",

      // Portal (Admin & Staff)
      "p.login.eyebrow": "Pune Salon Software",
      "p.login.eyebrowAdmin": "Pune Salon Owner",
      "p.login.eyebrowStaff": "Stylist Workspace",
      "p.login.title": "Team Sign In",
      "p.login.titleAdmin": "Admin Panel Sign In",
      "p.login.titleStaff": "Staff Panel Sign In",
      "p.login.sub": "Sign in with your Admin or Staff account to manage Pune bookings and live queue.",
      "p.login.subAdmin": "Authorized salon administrator access only.",
      "p.login.subStaff": "Sign in with your salon staff credentials.",
      "p.login.email": "Email",
      "p.login.password": "Password",
      "p.login.btn": "Sign In →",
      "p.login.signingIn": "Signing in…",
      "p.login.signedOut": "You are signed out.",
      "p.login.backSite": "← Go to Customer Website",

      "p.brand.title": "Pune Studio",
      "p.brand.sub": "Salon Control Center",
      "p.nav.overview": "Dashboard",
      "p.nav.appointments": "Appointments",
      "p.nav.customers": "Customers",
      "p.nav.staff": "Stylists (Staff)",
      "p.nav.services": "Services",
      "p.nav.notifications": "Notifications",
      "p.nav.whatsapp": "WhatsApp OTP",
      "p.nav.admins": "Admin Accounts",
      "p.nav.openSite": "Open Customer Site ↗",
      "p.nav.signOut": "Sign Out",

      "p.top.liveSync": "Live Sync (10s)",
      "p.top.sound": "Sound Alerts",
      "p.top.searchPh": "Search customer, stylist, service…",
      "p.top.refresh": "↻ Refresh",
      "p.top.refreshed": "Refreshed.",

      "p.qa.label": "Quick Actions:",
      "p.qa.walkin": "+ Walk-in Booking",
      "p.qa.addStaff": "+ Add Staff",
      "p.qa.addSvc": "+ Add Service",
      "p.qa.waLive": "WhatsApp: Live ✓",
      "p.qa.waDemo": "WhatsApp: Demo Mode",

      "p.card.revChart": "Last 7 Days Revenue & Bookings",
      "p.card.topSvc": "Top Performing Services",
      "p.card.todayQueue": "Today's Live Queue",
      "p.card.viewAll": "View All ↗",
      "p.card.daySchedule": "Day Schedule (By Stylist)",
      "p.card.staffPerf": "Staff Performance Today",
      "p.card.allAppts": "All Appointments & Walk-in Desk",
      "p.card.custDir": "Customer Directory",
      "p.card.addStaff": "Add New Staff Member",
      "p.card.currStaff": "Current Staff & Permissions",
      "p.card.currStaffHint": "(Click any staff member for history & work report)",
      "p.card.addSvc": "Add New Service",
      "p.card.allSvcs": "All Salon Services",
      "p.card.liveNotifs": "Live Booking Notifications",
      "p.card.waQrTitle": "1. Free Personal WhatsApp (QR Scan)",
      "p.card.waQrSub": "Scan the QR code once with your Pune salon's WhatsApp (Linked Devices) for automatic free notifications.",
      "p.card.waQrBtn": "Connect WhatsApp (Show QR)",
      "p.card.waQrDisc": "Disconnect WhatsApp",
      "p.card.waMetaTitle": "2. Or Meta WhatsApp Cloud API (Optional)",
      "p.card.addAdmin": "Add New Admin (Co-Owner / Manager)",
      "p.card.activeAdmins": "Active Admin Accounts",

      "p.walkin.title": "+ Quick Walk-in / Desk Booking",
      "p.walkin.namePh": "Customer name",
      "p.walkin.phonePh": "Phone number",
      "p.walkin.btn": "Add Walk-in Booking",
      "p.walkin.slotPrompt": "Select service & date to check slot…",
      "p.walkin.anySty": "Any active stylist",
      "p.walkin.noSlot": "No active stylist available for this choice.",
      "p.walkin.nextSlot": "Next Slot: {time} with {staff} ({min} min)",

      "p.kpi.todayRev": "Today's Revenue",
      "p.kpi.monthRev": "This Month",
      "p.kpi.totalRev": "Total Revenue",
      "p.kpi.pendingToday": "Pending Today",
      "p.kpi.completion": "Completion Rate",
      "p.kpi.totalCust": "Total Customers",
      "p.kpi.activeStaff": "Active Staff",

      "p.staff.welcome": "Welcome, {name}",
      "p.staff.workspace": "Staff Workspace",
      "p.staff.sub": "{role} · Personal live queue & notifications",
      "p.staff.activeToggle": "Active on website",
      "p.staff.queueTitle": "Your Appointment Queue",
      "p.staff.searchPh": "Search guest…",
      "p.staff.all": "All",
      "p.staff.waiting": "Waiting",
      "p.staff.inService": "In service",
      "p.staff.completed": "Completed",
      "p.staff.noAppts": "No upcoming appointments assigned to you.",
      "p.staff.noMatch": "No appointments match your filter.",
      "p.staff.notePh": "Add note (formula, preference…)",
      "p.staff.save": "Save",
      "p.staff.completeBtn": "Complete ✓",
      "p.staff.waitingArrived": "Waiting / Arrived"
    },

    hi: {
      // Navigation & Brand
      "brand.name": "पुणे स्टूडियो",
      "brand.sub": "यूनिसेक्स सलून • कोरेगांव पार्क",
      "nav.home": "होम",
      "nav.services": "सेवाएं",
      "nav.how": "कैसे काम करता है",
      "nav.queue": "लाइव कतार",
      "nav.contact": "पुणे पता",
      "nav.book": "बुक करें",
      "aria.home": "पुणे स्टूडियो होम",
      "aria.theme": "डार्क मोड बदलें",
      "aria.menu": "मेन्यू खोलें",

      // Hero
      "hero.badge": "पुणे का स्मार्ट यूनिसेक्स सलून • कोरेगांव पार्क और बाणेर",
      "hero.title": "जीरो वेटिंग। पुणे में आपका बेस्ट लुक।",
      "hero.lead": "घर से निकलने से पहले पुणे के सक्रिय स्टाइलिस्ट देखें, सटीक वेटिंग समय जानें, और तुरंत WhatsApp कतार टिकट पाएं।",
      "hero.cta": "अपॉइंटमेंट बुक करें",
      "hero.queueCta": "लाइव कतार देखें →",
      "hero.stat1Num": "0 मिनट",
      "hero.stat1Lbl": "लॉबी प्रतीक्षा",
      "hero.stat2Num": "लाइव",
      "hero.stat2Lbl": "स्टाइलिस्ट स्लॉट",
      "hero.stat3Num": "WhatsApp",
      "hero.stat3Lbl": "बारी अलर्ट",
      "hero.areas": "पुणे सेवा क्षेत्र: कोरेगांव पार्क · बाणेर · कोथरूड · विमान नगर · एफसी रोड",
      "hero.floatTitle": "वेटिंग रूम से बचें",
      "hero.floatSub": "आने से पहले लाइव स्टाइलिस्ट स्लॉट ट्रैक करें",
      "hero.floatBtn": "अभी बुक करें",
      "hero.imgAlt": "पुणे यूनिसेक्स सलून इंटीरियर",

      // Services
      "svc.eyebrow": "पुणे रेट कार्ड और मेन्यू",
      "svc.title": "चुनिंदा सलून सेवाएं",
      "svc.sub": "हमारे पुणे स्टूडियो से सीधे अपडेट की गई पारदर्शी ₹ कीमतें और लाइव समय।",
      "svc.all": "सभी",
      "svc.searchLbl": "सेवाएं खोजें",
      "svc.searchPh": "हेयरकट, फेशियल, स्पा, कलर खोजें…",
      "svc.showingAll": "सभी सेवाएं दिख रही हैं",
      "svc.showingCount": "{total} में से {shown} दिख रही हैं",
      "svc.noMatch": "आपकी खोज से कोई सेवा मेल नहीं खाती।",
      "svc.cardDesc": "लाइव स्टाइलिस्ट उपलब्धता और सटीक आगमन समय के साथ खास पुणे स्टूडियो सेवा।",
      "svc.fromMin": "{min} मिनट से",
      "svc.bookBtn": "यह सेवा बुक करें ↗",

      // Steps
      "steps.eyebrow": "आसान 3-स्टेप प्रक्रिया",
      "steps.title": "पुणे लाइव बुकिंग कैसे काम करती है",
      "steps.sub": "व्यस्त पुणे दिनचर्या के लिए — बिना लॉगिन या ऐप डाउनलोड किए 20 सेकंड में बुक करें।",
      "step1.title": "सेवा और सक्रिय स्टाइलिस्ट चुनें",
      "step1.desc": "चुनने से पहले स्टाइलिस्ट की फोटो, वर्तमान कतार और प्रतीक्षा समय देखें।",
      "step2.title": "अपना सटीक आने का समय जानें",
      "step2.desc": "सेवा के समय और स्टाइलिस्ट के लाइव शेड्यूल से आपका सटीक समय अपने आप तय होता है।",
      "step3.title": "लाइव ट्रैक करें और WhatsApp अलर्ट पाएं",
      "step3.desc": "कभी भी लाइव कतार बोर्ड देखें और अपनी बारी आने पर WhatsApp सूचना पाएं।",

      // Queue
      "queue.eyebrow": "रियल-टाइम पुणे बोर्ड",
      "queue.title": "लाइव अपॉइंटमेंट कतार",
      "queue.sub": "टिकट नंबर या स्टाइलिस्ट से खोजें, या स्थिति से फ़िल्टर करें। हर 30 सेकंड में अपडेट।",
      "queue.dateLbl": "तारीख",
      "queue.searchPh": "टिकट # या स्टाइलिस्ट खोजें…",
      "queue.allStatuses": "सभी स्थितियां",
      "queue.connecting": "लाइव कतार से जुड़ रहा है…",
      "queue.refreshing": "लाइव कतार रिफ्रेश हो रही है…",
      "queue.summary": "{booked} टिकट · अगला नंबर #{next}",
      "queue.err": "लाइव कतार लोड नहीं हो सकी: {err}",
      "queue.colTicket": "टिकट",
      "queue.colArrival": "आगमन",
      "queue.colStylist": "स्टाइलिस्ट",
      "queue.colStatus": "स्थिति",
      "queue.loading": "लाइव कतार लोड हो रही है…",
      "queue.noMatch": "आपकी खोज या फ़िल्टर से कोई टिकट नहीं मिला।",
      "queue.clearFilters": "फ़िल्टर हटाएं",
      "queue.emptyDay": "इस दिन के लिए अभी कोई बुकिंग नहीं है। आप पहले ग्राहक बन सकते हैं।",
      "queue.showMore": "और टिकट देखें",
      "queue.privacy": "इस सार्वजनिक बोर्ड पर ग्राहकों के नाम और फोन नंबर गोपनीय रखे जाते हैं।",

      // Visit & Footer
      "visit.eyebrow": "हमारे पुणे स्टूडियो आएं",
      "visit.title": "पुणे स्टूडियो — कोरेगांव पार्क",
      "visit.addr": "लेन 7, कोरेगांव पार्क, पुणे, महाराष्ट्र 411001",
      "visit.hours": "मंगलवार – रविवार खुला · सुबह 10:00 से रात 9:00 तक",
      "visit.areas": "कल्याणी नगर, विमान नगर, कैंप और बाणेर से आसान पहुंच",
      "visit.ctaText": "अपनी अगली विज़िट बुक करने या स्टाइलिस्ट उपलब्धता देखने के लिए तैयार हैं?",
      "visit.bookBtn": "विज़िट बुक करें",
      "visit.queueBtn": "लाइव कतार देखें",
      "footer.copy": "© {year} पुणे स्टूडियो यूनिसेक्स सलून। सर्वाधिकार सुरक्षित।",
      "footer.book": "अपॉइंटमेंट बुक करें ↗",

      // Booking Modal
      "modal.eyebrow": "विज़िट बुक करें",
      "modal.title": "अपना पुणे स्लॉट बुक करें",
      "modal.sub": "सटीक आने का समय जानने के लिए सेवा और सक्रिय स्टाइलिस्ट चुनें।",
      "modal.step1": "1. सेवा चुनें",
      "modal.step2": "2. सक्रिय स्टाइलिस्ट चुनें",
      "modal.step3": "3. दिन चुनें",
      "modal.loadingSvc": "सेवाएं लोड हो रही हैं…",
      "modal.loadingSty": "स्टाइलिस्ट लोड हो रहे हैं…",
      "modal.chooseSvc": "सेवा चुनें",
      "modal.anySty": "कोई भी उपलब्ध स्टाइलिस्ट",
      "modal.availNow": "अभी उपलब्ध",
      "modal.waiting": "{count} प्रतीक्षा में · ~{min}मि",
      "modal.durPill": "समय: {min} मिनट",
      "modal.today": "आज",
      "modal.tomorrow": "कल",
      "modal.slotPrompt": "अगला उपलब्ध समय देखने के लिए सेवा और दिन चुनें।",
      "modal.checkingSlot": "लाइव स्टाइलिस्ट उपलब्धता जांची जा रही है…",
      "modal.noSlot": "इस विकल्प के लिए कोई स्लॉट उपलब्ध नहीं है। दूसरा दिन या कोई भी उपलब्ध स्टाइलिस्ट चुनें।",
      "modal.slotFound": "{time} बजे {staff} के साथ आएं · अनुमानित समाप्ति {finish} ({min} मिनट)। कन्फर्म करने पर फिर से जांचा जाएगा।",
      "modal.nameLbl": "आपका नाम",
      "modal.namePh": "जैसे आरव कुलकर्णी",
      "modal.phoneLbl": "WhatsApp / फोन नंबर",
      "modal.phonePh": "+919876543210",
      "modal.submit": "अपॉइंटमेंट कन्फर्म करें ↗",
      "modal.confirming": "आपका अपॉइंटमेंट कन्फर्म हो रहा है…",
      "modal.note": "टिकट नंबर और आगमन समय लाइव स्टाइलिस्ट उपलब्धता के आधार पर दिया जाता है।",
      "modal.noStaffSvc": "अभी कोई सक्रिय स्टाइलिस्ट या सेवा उपलब्ध नहीं है।",
      "modal.connected": "लाइव उपलब्धता जुड़ी है। स्टाइलिस्ट चुनें या हमें सबसे पहला स्लॉट खोजने दें।",
      "modal.finishing": "आपकी बुकिंग पूरी हो रही है। कृपया एक पल प्रतीक्षा करें।",
      "modal.incomplete": "बुकिंग सेवा से अधूरी जानकारी मिली।",
      "modal.confEyebrow": "कन्फर्म",
      "modal.confTitle": "आपकी बुकिंग पक्की हो गई!",
      "modal.confSub": "हमारे पुणे स्टूडियो पहुंचने पर यह टिकट नंबर दिखाएं।",
      "modal.ticketCaption": "आपका टिकट नंबर",
      "modal.summaryLine": "{service} · {date} · आगमन {time} · अनुमानित समाप्ति {finish} · {staff} · {min} मिनट{code}",
      "modal.bookingCode": " · बुकिंग कोड {code}",
      "modal.done": "हो गया",
      "modal.reschedule": "समय बदलें",
      "modal.cancel": "अपॉइंटमेंट रद्द करें",
      "modal.cancelled": "टिकट #{token} रद्द कर दिया गया।",

      // Statuses
      "status.booked": "बुक किया गया",
      "status.arrived": "पहुंच गए",
      "status.in_service": "सेवा जारी",
      "status.completed": "पूर्ण",
      "status.cancelled": "रद्द",
      "status.completedAdmin": "पूर्ण",

      // Portal (Admin & Staff)
      "p.login.eyebrow": "पुणे सलून सॉफ्टवेयर",
      "p.login.eyebrowAdmin": "पुणे सलून ओनर",
      "p.login.eyebrowStaff": "स्टाइलिस्ट कार्यक्षेत्र",
      "p.login.title": "टीम साइन इन",
      "p.login.titleAdmin": "एडमिन पैनल साइन इन",
      "p.login.titleStaff": "स्टाफ पैनल साइन इन",
      "p.login.sub": "पुणे बुकिंग और लाइव कतार संभालने के लिए एडमिन या स्टाफ खाते से साइन इन करें।",
      "p.login.subAdmin": "केवल अधिकृत सलून एडमिनिस्ट्रेटर प्रवेश।",
      "p.login.subStaff": "अपने सलून स्टाफ लॉगिन विवरण से साइन इन करें।",
      "p.login.email": "ईमेल",
      "p.login.password": "पासवर्ड",
      "p.login.btn": "साइन इन करें →",
      "p.login.signingIn": "साइन इन हो रहा है…",
      "p.login.signedOut": "आप साइन आउट हो गए हैं।",
      "p.login.backSite": "← ग्राहक वेबसाइट पर जाएं",

      "p.brand.title": "पुणे स्टूडियो",
      "p.brand.sub": "सलून कंट्रोल सेंटर",
      "p.nav.overview": "डैशबोर्ड",
      "p.nav.appointments": "अपॉइंटमेंट्स",
      "p.nav.customers": "ग्राहक",
      "p.nav.staff": "स्टाइलिस्ट (स्टाफ)",
      "p.nav.services": "सेवाएं",
      "p.nav.notifications": "सूचनाएं",
      "p.nav.whatsapp": "WhatsApp OTP",
      "p.nav.admins": "एडमिन खाते",
      "p.nav.openSite": "ग्राहक साइट खोलें ↗",
      "p.nav.signOut": "साइन आउट",

      "p.top.liveSync": "लाइव सिंक (10s)",
      "p.top.sound": "साउंड अलर्ट",
      "p.top.searchPh": "ग्राहक, स्टाइलिस्ट, सेवा खोजें…",
      "p.top.refresh": "↻ रिफ्रेश",
      "p.top.refreshed": "रिफ्रेश हो गया।",

      "p.qa.label": "त्वरित कार्य:",
      "p.qa.walkin": "+ वॉक-इन बुकिंग",
      "p.qa.addStaff": "+ स्टाफ जोड़ें",
      "p.qa.addSvc": "+ सेवा जोड़ें",
      "p.qa.waLive": "WhatsApp: लाइव ✓",
      "p.qa.waDemo": "WhatsApp: डेमो मोड",

      "p.card.revChart": "पिछले 7 दिनों की कमाई और बुकिंग",
      "p.card.topSvc": "सबसे लोकप्रिय सेवाएं",
      "p.card.todayQueue": "आज की लाइव कतार",
      "p.card.viewAll": "सभी देखें ↗",
      "p.card.daySchedule": "दिन का शेड्यूल (स्टाइलिस्ट अनुसार)",
      "p.card.staffPerf": "आज का स्टाफ प्रदर्शन",
      "p.card.allAppts": "सभी अपॉइंटमेंट्स और वॉक-इन डेस्क",
      "p.card.custDir": "ग्राहक डायरेक्टरी",
      "p.card.addStaff": "नया स्टाफ सदस्य जोड़ें",
      "p.card.currStaff": "वर्तमान स्टाफ और अनुमतियां",
      "p.card.currStaffHint": "(इतिहास और कार्य रिपोर्ट के लिए किसी भी स्टाफ पर क्लिक करें)",
      "p.card.addSvc": "नई सेवा जोड़ें",
      "p.card.allSvcs": "सभी सलून सेवाएं",
      "p.card.liveNotifs": "लाइव बुकिंग सूचनाएं",
      "p.card.waQrTitle": "1. मुफ़्त पर्सनल WhatsApp (QR स्कैन)",
      "p.card.waQrSub": "ऑटोमैटिक मुफ़्त सूचनाओं के लिए अपने पुणे सलून के WhatsApp (Linked Devices) से एक बार QR स्कैन करें।",
      "p.card.waQrBtn": "WhatsApp जोड़ें (QR दिखाएं)",
      "p.card.waQrDisc": "WhatsApp डिस्कनेक्ट करें",
      "p.card.waMetaTitle": "2. या Meta WhatsApp Cloud API (वैकल्पिक)",
      "p.card.addAdmin": "नया एडमिन जोड़ें (सह-मालिक / मैनेजर)",
      "p.card.activeAdmins": "सक्रिय एडमिन खाते",

      "p.walkin.title": "+ त्वरित वॉक-इन / डेस्क बुकिंग",
      "p.walkin.namePh": "ग्राहक का नाम",
      "p.walkin.phonePh": "फोन नंबर",
      "p.walkin.btn": "वॉक-इन बुकिंग जोड़ें",
      "p.walkin.slotPrompt": "स्लॉट देखने के लिए सेवा और तारीख चुनें…",
      "p.walkin.anySty": "कोई भी सक्रिय स्टाइलिस्ट",
      "p.walkin.noSlot": "इस विकल्प के लिए कोई सक्रिय स्टाइलिस्ट उपलब्ध नहीं है।",
      "p.walkin.nextSlot": "अगला स्लॉट: {time} ({staff} · {min} मिनट)",

      "p.kpi.todayRev": "आज की कमाई",
      "p.kpi.monthRev": "इस महीने",
      "p.kpi.totalRev": "कुल कमाई",
      "p.kpi.pendingToday": "आज शेष",
      "p.kpi.completion": "पूर्णता दर",
      "p.kpi.totalCust": "कुल ग्राहक",
      "p.kpi.activeStaff": "सक्रिय स्टाफ",

      "p.staff.welcome": "स्वागत है, {name}",
      "p.staff.workspace": "स्टाफ कार्यक्षेत्र",
      "p.staff.sub": "{role} · व्यक्तिगत लाइव कतार और सूचनाएं",
      "p.staff.activeToggle": "वेबसाइट पर सक्रिय",
      "p.staff.queueTitle": "आपकी अपॉइंटमेंट कतार",
      "p.staff.searchPh": "ग्राहक खोजें…",
      "p.staff.all": "सभी",
      "p.staff.waiting": "प्रतीक्षारत",
      "p.staff.inService": "सेवा जारी",
      "p.staff.completed": "पूर्ण",
      "p.staff.noAppts": "आपके लिए कोई आगामी अपॉइंटमेंट नहीं है।",
      "p.staff.noMatch": "फ़िल्टर से कोई अपॉइंटमेंट नहीं मिला।",
      "p.staff.notePh": "नोट जोड़ें (फ़ॉर्मूला, पसंद…)",
      "p.staff.save": "सेव",
      "p.staff.completeBtn": "पूर्ण ✓",
      "p.staff.waitingArrived": "प्रतीक्षारत / पहुंचे"
    },

    mr: {
      // Navigation & Brand
      "brand.name": "पुणे स्टुडिओ",
      "brand.sub": "युनिसेक्स सलून • कोरेगाव पार्क",
      "nav.home": "मुख्यपृष्ठ",
      "nav.services": "सेवा",
      "nav.how": "कसे चालते",
      "nav.queue": "लाईव्ह रांग",
      "nav.contact": "पुणे पत्ता",
      "nav.book": "बुक करा",
      "aria.home": "पुणे स्टुडिओ मुख्यपृष्ठ",
      "aria.theme": "डार्क मोड बदला",
      "aria.menu": "मेनू उघडा",

      // Hero
      "hero.badge": "पुण्यातील स्मार्ट युनिसेक्स सलून • कोरेगाव पार्क आणि बाणेर",
      "hero.title": "प्रतीक्षा शून्य. पुण्यात तुमचा सर्वोत्तम लूक.",
      "hero.lead": "घरून निघण्यापूर्वी पुण्यातील सक्रिय स्टायलिस्ट पहा, अचूक प्रतीक्षा वेळ तपासा आणि त्वरित WhatsApp रांग तिकीट मिळवा.",
      "hero.cta": "अपॉइंटमेंट बुक करा",
      "hero.queueCta": "लाईव्ह रांग पहा →",
      "hero.stat1Num": "0 मिनिटे",
      "hero.stat1Lbl": "वेटिंग रूम वेळ",
      "hero.stat2Num": "लाईव्ह",
      "hero.stat2Lbl": "स्टायलिस्ट स्लॉट",
      "hero.stat3Num": "WhatsApp",
      "hero.stat3Lbl": "नंबर अलर्ट",
      "hero.areas": "पुणे सेवा क्षेत्र: कोरेगाव पार्क · बाणेर · कोथरूड · विमान नगर · एफसी रोड",
      "hero.floatTitle": "वेटिंग रूम टाळा",
      "hero.floatSub": "येण्यापूर्वी लाईव्ह स्टायलिस्ट स्लॉट तपासा",
      "hero.floatBtn": "आत्ताच बुक करा",
      "hero.imgAlt": "पुणे युनिसेक्स सलून इंटिरिअर",

      // Services
      "svc.eyebrow": "पुणे दरपत्रक आणि मेनू",
      "svc.title": "निवडक सलून सेवा",
      "svc.sub": "आमच्या पुणे स्टुडिओमधून थेट अपडेट केलेले पारदर्शक ₹ दर आणि लाईव्ह कालावधी.",
      "svc.all": "सर्व",
      "svc.searchLbl": "सेवा शोधा",
      "svc.searchPh": "हेअरकट, फेशियल, स्पा, कलर शोधा…",
      "svc.showingAll": "सर्व सेवा दिसत आहेत",
      "svc.showingCount": "{total} पैकी {shown} दिसत आहेत",
      "svc.noMatch": "तुमच्या शोधाशी जुळणारी सेवा नाही.",
      "svc.cardDesc": "लाईव्ह स्टायलिस्ट उपलब्धता आणि अचूक वेळेसह खास पुणे स्टुडिओ सेवा.",
      "svc.fromMin": "{min} मिनिटांपासून",
      "svc.bookBtn": "ही सेवा बुक करा ↗",

      // Steps
      "steps.eyebrow": "सोपी 3-पायऱ्यांची पद्धत",
      "steps.title": "पुणे लाईव्ह बुकिंग कसे चालते",
      "steps.sub": "व्यस्त पुणेकरांसाठी — कोणतेही लॉगिन किंवा अ‍ॅप डाउनलोड न करता 20 सेकंदात बुक करा.",
      "step1.title": "सेवा आणि सक्रिय स्टायलिस्ट निवडा",
      "step1.desc": "निवडण्यापूर्वी स्टायलिस्टचा फोटो, सध्याची रांग आणि प्रतीक्षा वेळ पहा.",
      "step2.title": "तुमची अचूक येण्याची वेळ मिळवा",
      "step2.desc": "सेवेचा कालावधी आणि स्टायलिस्टच्या लाईव्ह वेळापत्रकावरून तुमची वेळ आपोआप ठरते.",
      "step3.title": "लाईव्ह पहा आणि WhatsApp अलर्ट मिळवा",
      "step3.desc": "लाईव्ह रांग कधीही तपासा आणि तुमचा नंबर आल्यावर WhatsApp मेसेज मिळवा.",

      // Queue
      "queue.eyebrow": "रिअल-टाइम पुणे बोर्ड",
      "queue.title": "लाईव्ह अपॉइंटमेंट रांग",
      "queue.sub": "तिकीट नंबर किंवा स्टायलिस्टनुसार शोधा, किंवा स्थितीनुसार फिल्टर करा. दर 30 सेकंदांनी अपडेट.",
      "queue.dateLbl": "तारीख",
      "queue.searchPh": "तिकीट # किंवा स्टायलिस्ट शोधा…",
      "queue.allStatuses": "सर्व स्थिती",
      "queue.connecting": "लाईव्ह रांगेशी जोडत आहे…",
      "queue.refreshing": "लाईव्ह रांग रिफ्रेश होत आहे…",
      "queue.summary": "{booked} तिकिटे · पुढचा नंबर #{next}",
      "queue.err": "लाईव्ह रांग लोड होऊ शकली नाही: {err}",
      "queue.colTicket": "तिकीट",
      "queue.colArrival": "वेळ",
      "queue.colStylist": "स्टायलिस्ट",
      "queue.colStatus": "स्थिती",
      "queue.loading": "लाईव्ह रांग लोड होत आहे…",
      "queue.noMatch": "तुमच्या शोधाशी किंवा फिल्टरशी जुळणारे तिकीट नाही.",
      "queue.clearFilters": "फिल्टर काढा",
      "queue.emptyDay": "या दिवसासाठी अद्याप कोणतीही बुकिंग नाही. तुम्ही पहिले ग्राहक होऊ शकता.",
      "queue.showMore": "अजून तिकिटे पहा",
      "queue.privacy": "या सार्वजनिक बोर्डवर ग्राहकांची नावे आणि फोन नंबर गोपनीय ठेवले जातात.",

      // Visit & Footer
      "visit.eyebrow": "आमच्या पुणे स्टुडिओला भेट द्या",
      "visit.title": "पुणे स्टुडिओ — कोरेगाव पार्क",
      "visit.addr": "लेन 7, कोरेगाव पार्क, पुणे, महाराष्ट्र 411001",
      "visit.hours": "मंगळवार – रविवार सुरू · सकाळी 10:00 ते रात्री 9:00",
      "visit.areas": "कल्याणी नगर, विमान नगर, कॅम्प आणि बाणेरपासून सोयीस्कर",
      "visit.ctaText": "पुढील अपॉइंटमेंट बुक करायची आहे किंवा स्टायलिस्टची वेळ तपासायची आहे का?",
      "visit.bookBtn": "भेट बुक करा",
      "visit.queueBtn": "लाईव्ह रांग पहा",
      "footer.copy": "© {year} पुणे स्टुडिओ युनिसेक्स सलून. सर्व हक्क राखीव.",
      "footer.book": "अपॉइंटमेंट बुक करा ↗",

      // Booking Modal
      "modal.eyebrow": "भेट बुक करा",
      "modal.title": "तुमचा पुणे स्लॉट आरक्षित करा",
      "modal.sub": "अचूक येण्याची वेळ पाहण्यासाठी सेवा आणि सक्रिय स्टायलिस्ट निवडा.",
      "modal.step1": "1. सेवा निवडा",
      "modal.step2": "2. सक्रिय स्टायलिस्ट निवडा",
      "modal.step3": "3. दिवस निवडा",
      "modal.loadingSvc": "सेवा लोड होत आहेत…",
      "modal.loadingSty": "स्टायलिस्ट लोड होत आहेत…",
      "modal.chooseSvc": "सेवा निवडा",
      "modal.anySty": "कोणताही उपलब्ध स्टायलिस्ट",
      "modal.availNow": "आत्ता उपलब्ध",
      "modal.waiting": "{count} प्रतीक्षेत · ~{min}मि",
      "modal.durPill": "कालावधी: {min} मिनिटे",
      "modal.today": "आज",
      "modal.tomorrow": "उद्या",
      "modal.slotPrompt": "पुढील उपलब्ध वेळ तपासण्यासाठी सेवा आणि दिवस निवडा.",
      "modal.checkingSlot": "लाईव्ह स्टायलिस्ट उपलब्धता तपासत आहे…",
      "modal.noSlot": "या निवडीसाठी वेळ उपलब्ध नाही. दुसरा दिवस किंवा कोणताही उपलब्ध स्टायलिस्ट निवडा.",
      "modal.slotFound": "{time} वाजता {staff} सोबत या · अंदाजे पूर्ण वेळ {finish} ({min} मिनिटे). कन्फर्म करताना पुन्हा तपासले जाईल.",
      "modal.nameLbl": "तुमचे नाव",
      "modal.namePh": "उदा. आरव कुलकर्णी",
      "modal.phoneLbl": "WhatsApp / फोन नंबर",
      "modal.phonePh": "+919876543210",
      "modal.submit": "माझी अपॉइंटमेंट कन्फर्म करा ↗",
      "modal.confirming": "तुमची अपॉइंटमेंट कन्फर्म होत आहे…",
      "modal.note": "तिकीट नंबर आणि येण्याची वेळ लाईव्ह स्टायलिस्ट उपलब्धतेवरून दिली जाते.",
      "modal.noStaffSvc": "सध्या कोणताही सक्रिय स्टायलिस्ट किंवा सेवा उपलब्ध नाही.",
      "modal.connected": "लाईव्ह उपलब्धता जोडली आहे. स्टायलिस्ट निवडा किंवा सर्वात लवकरचा स्लॉट शोधू द्या.",
      "modal.finishing": "तुमची बुकिंग पूर्ण होत आहे. कृपया एक क्षण थांबा.",
      "modal.incomplete": "बुकिंग सेवेकडून अपूर्ण माहिती मिळाली.",
      "modal.confEyebrow": "कन्फर्म झाले",
      "modal.confTitle": "तुमची बुकिंग पक्की झाली!",
      "modal.confSub": "आमच्या पुणे स्टुडिओमध्ये आल्यावर हा तिकीट नंबर दाखवा.",
      "modal.ticketCaption": "तुमचा तिकीट नंबर",
      "modal.summaryLine": "{service} · {date} · आगमन {time} · अंदाजे समाप्ती {finish} · {staff} · {min} मिनिटे{code}",
      "modal.bookingCode": " · बुकिंग कोड {code}",
      "modal.done": "पूर्ण झाले",
      "modal.reschedule": "वेळ बदला",
      "modal.cancel": "अपॉइंटमेंट रद्द करा",
      "modal.cancelled": "तिकीट #{token} रद्द केले.",

      // Statuses
      "status.booked": "बुक केले",
      "status.arrived": "पोहोचले",
      "status.in_service": "सेवा सुरू",
      "status.completed": "पूर्ण",
      "status.cancelled": "रद्द",
      "status.completedAdmin": "पूर्ण",

      // Portal (Admin & Staff)
      "p.login.eyebrow": "पुणे सलून सॉफ्टवेअर",
      "p.login.eyebrowAdmin": "पुणे सलून मालक",
      "p.login.eyebrowStaff": "स्टायलिस्ट कार्यक्षेत्र",
      "p.login.title": "टीम साइन इन",
      "p.login.titleAdmin": "अ‍ॅडमिन पॅनेल साइन इन",
      "p.login.titleStaff": "स्टाफ पॅनेल साइन इन",
      "p.login.sub": "पुणे बुकिंग आणि लाईव्ह रांग व्यवस्थापित करण्यासाठी अ‍ॅडमिन किंवा स्टाफ खात्याने साइन इन करा.",
      "p.login.subAdmin": "फक्त अधिकृत सलून प्रशासक प्रवेश.",
      "p.login.subStaff": "तुमच्या सलून स्टाफ लॉगिन तपशीलासह साइन इन करा.",
      "p.login.email": "ईमेल",
      "p.login.password": "पासवर्ड",
      "p.login.btn": "साइन इन करा →",
      "p.login.signingIn": "साइन इन होत आहे…",
      "p.login.signedOut": "तुम्ही साइन आउट झाले आहात.",
      "p.login.backSite": "← ग्राहक वेबसाइटवर जा",

      "p.brand.title": "पुणे स्टुडिओ",
      "p.brand.sub": "सलून कंट्रोल सेंटर",
      "p.nav.overview": "डॅशबोर्ड",
      "p.nav.appointments": "अपॉइंटमेंट्स",
      "p.nav.customers": "ग्राहक",
      "p.nav.staff": "स्टायलिस्ट (स्टाफ)",
      "p.nav.services": "सेवा",
      "p.nav.notifications": "सूचना",
      "p.nav.whatsapp": "WhatsApp OTP",
      "p.nav.admins": "अ‍ॅडमिन खाती",
      "p.nav.openSite": "ग्राहक साइट उघडा ↗",
      "p.nav.signOut": "साइन आउट",

      "p.top.liveSync": "लाईव्ह सिंक (10s)",
      "p.top.sound": "ध्वनी अलर्ट",
      "p.top.searchPh": "ग्राहक, स्टायलिस्ट, सेवा शोधा…",
      "p.top.refresh": "↻ रिफ्रेश",
      "p.top.refreshed": "रिफ्रेश झाले.",

      "p.qa.label": "त्वरित क्रिया:",
      "p.qa.walkin": "+ वॉक-इन बुकिंग",
      "p.qa.addStaff": "+ स्टाफ जोडा",
      "p.qa.addSvc": "+ सेवा जोडा",
      "p.qa.waLive": "WhatsApp: लाईव्ह ✓",
      "p.qa.waDemo": "WhatsApp: डेमो मोड",

      "p.card.revChart": "मागील 7 दिवसांची कमाई आणि बुकिंग",
      "p.card.topSvc": "सर्वाधिक लोकप्रिय सेवा",
      "p.card.todayQueue": "आजची लाईव्ह रांग",
      "p.card.viewAll": "सर्व पहा ↗",
      "p.card.daySchedule": "दिवसाचे वेळापत्रक (स्टायलिस्टनुसार)",
      "p.card.staffPerf": "आजची स्टाफ कामगिरी",
      "p.card.allAppts": "सर्व अपॉइंटमेंट्स आणि वॉक-इन डेस्क",
      "p.card.custDir": "ग्राहक निर्देशिका",
      "p.card.addStaff": "नवीन स्टाफ सदस्य जोडा",
      "p.card.currStaff": "सध्याचा स्टाफ आणि परवानग्या",
      "p.card.currStaffHint": "(इतिहास आणि कामाचा अहवाल पाहण्यासाठी कोणत्याही स्टाफवर क्लिक करा)",
      "p.card.addSvc": "नवीन सेवा जोडा",
      "p.card.allSvcs": "सर्व सलून सेवा",
      "p.card.liveNotifs": "लाईव्ह बुकिंग सूचना",
      "p.card.waQrTitle": "1. मोफत वैयक्तिक WhatsApp (QR स्कॅन)",
      "p.card.waQrSub": "स्वयंचलित मोफत सूचनांसाठी तुमच्या पुणे सलूनच्या WhatsApp (Linked Devices) ने एकदा QR स्कॅन करा.",
      "p.card.waQrBtn": "WhatsApp जोडा (QR दाखवा)",
      "p.card.waQrDisc": "WhatsApp डिस्कनेक्ट करा",
      "p.card.waMetaTitle": "2. किंवा Meta WhatsApp Cloud API (पर्यायी)",
      "p.card.addAdmin": "नवीन अ‍ॅडमिन जोडा (सह-मालक / व्यवस्थापक)",
      "p.card.activeAdmins": "सक्रिय अ‍ॅडमिन खाती",

      "p.walkin.title": "+ त्वरित वॉक-इन / डेस्क बुकिंग",
      "p.walkin.namePh": "ग्राहकाचे नाव",
      "p.walkin.phonePh": "फोन नंबर",
      "p.walkin.btn": "वॉक-इन बुकिंग जोडा",
      "p.walkin.slotPrompt": "स्लॉट तपासण्यासाठी सेवा आणि तारीख निवडा…",
      "p.walkin.anySty": "कोणताही सक्रिय स्टायलिस्ट",
      "p.walkin.noSlot": "या निवडीसाठी कोणताही सक्रिय स्टायलिस्ट उपलब्ध नाही.",
      "p.walkin.nextSlot": "पुढील स्लॉट: {time} ({staff} · {min} मिनिटे)",

      "p.kpi.todayRev": "आजची कमाई",
      "p.kpi.monthRev": "या महिन्यात",
      "p.kpi.totalRev": "एकूण कमाई",
      "p.kpi.pendingToday": "आज बाकी",
      "p.kpi.completion": "पूर्णता दर",
      "p.kpi.totalCust": "एकूण ग्राहक",
      "p.kpi.activeStaff": "सक्रिय स्टाफ",

      "p.staff.welcome": "स्वागत आहे, {name}",
      "p.staff.workspace": "स्टाफ कार्यक्षेत्र",
      "p.staff.sub": "{role} · वैयक्तिक लाईव्ह रांग आणि सूचना",
      "p.staff.activeToggle": "वेबसाइटवर सक्रिय",
      "p.staff.queueTitle": "तुमची अपॉइंटमेंट रांग",
      "p.staff.searchPh": "ग्राहक शोधा…",
      "p.staff.all": "सर्व",
      "p.staff.waiting": "प्रतीक्षेत",
      "p.staff.inService": "सेवा सुरू",
      "p.staff.completed": "पूर्ण",
      "p.staff.noAppts": "तुमच्यासाठी पुढील अपॉइंटमेंट नाही.",
      "p.staff.noMatch": "फिल्टरशी जुळणारी अपॉइंटमेंट नाही.",
      "p.staff.notePh": "नोंद जोडा (फॉर्म्युला, पसंती…)",
      "p.staff.save": "सेव्ह",
      "p.staff.completeBtn": "पूर्ण ✓",
      "p.staff.waitingArrived": "प्रतीक्षेत / पोहोचले"
    }
  };

  function getLang() {
    try {
      const saved = localStorage.getItem(LANG_KEY);
      if (saved && SUPPORTED.indexOf(saved) !== -1) return saved;
    } catch (_e) {}
    return "en";
  }

  function setLang(lang) {
    if (SUPPORTED.indexOf(lang) === -1) lang = "en";
    try { localStorage.setItem(LANG_KEY, lang); } catch (_e) {}
    document.documentElement.setAttribute("lang", lang);
    return lang;
  }

  function t(key, vars) {
    const lang = getLang();
    const table = DICT[lang] || DICT.en;
    let str = table[key] != null ? table[key] : (DICT.en[key] != null ? DICT.en[key] : key);
    if (vars) {
      Object.keys(vars).forEach(function (k) {
        str = str.replace(new RegExp("\\{" + k + "\\}", "g"), String(vars[k]));
      });
    }
    return str;
  }

  function translateService(name) {
    const lang = getLang();
    if (lang === "en" || !name) return name || "";
    const entry = SERVICE_NAMES[name];
    return (entry && entry[lang]) ? entry[lang] : name;
  }

  function translateCategory(cat) {
    const lang = getLang();
    const clean = (cat || "Salon").trim();
    const entry = CATEGORY_NAMES[clean];
    return (entry && entry[lang]) ? entry[lang] : clean;
  }

  function applyDomTranslations(root) {
    const scope = root || document;
    const lang = getLang();
    document.documentElement.setAttribute("lang", lang);

    scope.querySelectorAll("[data-i18n]").forEach(function (el) {
      el.textContent = t(el.getAttribute("data-i18n"));
    });
    scope.querySelectorAll("[data-i18n-placeholder]").forEach(function (el) {
      el.setAttribute("placeholder", t(el.getAttribute("data-i18n-placeholder")));
    });
    scope.querySelectorAll("[data-i18n-aria]").forEach(function (el) {
      el.setAttribute("aria-label", t(el.getAttribute("data-i18n-aria")));
    });
    scope.querySelectorAll("[data-i18n-alt]").forEach(function (el) {
      el.setAttribute("alt", t(el.getAttribute("data-i18n-alt")));
    });
    scope.querySelectorAll("[data-lang-btn]").forEach(function (btn) {
      const active = btn.getAttribute("data-lang-btn") === lang;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
  }

  window.PUNE_I18N = {
    getLang: getLang,
    setLang: setLang,
    t: t,
    translateService: translateService,
    translateCategory: translateCategory,
    applyDomTranslations: applyDomTranslations,
    localeTag: function () {
      const l = getLang();
      return l === "mr" ? "mr-IN" : (l === "hi" ? "hi-IN" : "en-IN");
    }
  };
}());
