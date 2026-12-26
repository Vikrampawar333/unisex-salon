# Chatbot Structure Setup

The booking UI uses Supabase for shared appointments, daily ticket numbers, staff accounts, and the public anonymous queue. Until a project is connected, the page will not pretend to accept a booking.

## 1. Create the database

1. Create a Supabase project.
2. Open **SQL Editor** and run [`supabase/schema.sql`](./supabase/schema.sql).
3. Keep the project timezone in mind: appointment hours are currently interpreted as **Asia/Kolkata**, with a default operating window of **8:00 AM–1:00 AM**.

## 2. Connect the website

Edit [`supabase-config.js`](./supabase-config.js) with the project URL and the **publishable/anon key** from Supabase project settings:

```js
window.SALON_CONFIG = {
  supabaseUrl: "https://YOUR-PROJECT.supabase.co",
  supabaseAnonKey: "YOUR-PUBLISHABLE-OR-ANON-KEY"
};
```

Only use the publishable/anon key in the website. Never put a `service_role` key in browser code.

Deploy `index.html`, `app.js`, and `supabase-config.js` together on an HTTPS static host. For local testing, serve the folder over HTTP instead of opening the HTML file directly.

## 3. Add team staff

1. In Supabase, open **Authentication → Users** and invite each specialist by email.
2. In **SQL Editor**, promote the invited user to staff. Replace the email and name:

```sql
update public.profiles
set role = 'staff', display_name = 'Specialist Name'
where user_id = (
  select id from auth.users where email = 'specialist@example.com'
);
```

The database creates a default 8:00 AM–1:00 AM schedule every day and seeds the current service estimates for a new staff profile. Have each specialist sign in to the **Staff portal** on the website to adjust their schedule and service durations.

## Booking behavior

- Customers choose a service, date, and specialist (or “any available”).
- The system assigns the earliest available appointment using that specialist's configured duration and working hours.
- Daily ticket numbers are unique, assigned atomically, and restart on each local date.
- The confirmation shows the ticket, exact arrival time, specialist, and a booking code.
- The public queue shows ticket numbers, times, specialist names, and status only; it never exposes customer names or phone numbers.
- Staff can view their own appointments and update statuses from the staff portal.
- WhatsApp/SMS notifications are not configured; live updates appear on the website.
- Before opening the anonymous booking form to heavy public traffic, add a phone-OTP or CAPTCHA/rate-limit layer to reduce spam.

The current demonstration services seed example prices and durations. Update them in the database to match your workspace before accepting real customers. To add or remove a service, update `public.services` and ensure each specialist has an active duration for it in the staff portal.
