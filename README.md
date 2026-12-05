# VitalCare — Next.js Full-Stack Health Care & Medicine Delivery

A unified **Next.js (App Router)** full-stack healthcare routine, nutrition planner, automated daily food & prescription email agent, and real-time medicine e-commerce & delivery platform with four role-based portals (**Patient**, **Medical Store Owner**, **Delivery Driver**, and **Admin**).

## Project Structure

```
Health/
├── package.json             # Next.js 14 + Socket.IO + Nodemailer + Tailwind CSS
├── next.config.mjs          # Next.js configuration
├── server.mjs               # Next.js HTTP + Socket.IO + Autonomous Daily Email Scheduler
├── data/vitalcare.db        # SQLite database (auto-initialized & seeded)
├── uploads/prescriptions/   # Uploaded Rx files served via /api/uploads/prescriptions/*
└── src/
    ├── lib/                 # db.js, auth.js, socket.js, emailAgent.js, healthData.js, seed.mjs
    ├── context/             # AuthContext, CartContext, SocketContext
    ├── components/          # AppShell, ProtectedRoute, StatusBadge, OrderTrackingView
    └── app/                 # Next.js App Router pages & /api/** route handlers
```

## Demo Accounts (Password: `password123`)

| Role | Email | Dashboard |
| --- | --- | --- |
| Patient / User | `patient@vitalcare.com` | `/dashboard` |
| Medical Store Owner | `pharmacy@vitalcare.com` | `/pharmacy` |
| Delivery Driver | `driver@vitalcare.com` | `/driver` |
| Admin | `admin@vitalcare.com` | `/admin` |

## Setup & Run Locally

```powershell
npm install
npm run seed
npm run dev
```
Open **http://localhost:3000** in your browser.

## Medicine Reference

Open **Medicine Reference** from the Medicine Store or HormoneHer. The reference
snapshot is separate from pharmacy inventory, stock and checkout. It combines
India’s National List of Essential Medicines 2022 with active U.S. human
prescription and OTC product listings from the FDA’s NDC Directory.

Search by brand, generic name or U.S. product NDC. The **With package image**
filter shows DailyMed manufacturer packaging images matched to a specific
package NDC. India’s generic entries do not specify a brand or package. NDC
listing does not establish FDA approval or local availability.

To refresh the reference snapshot, download the [FDA NDC text archive](https://www.accessdata.fda.gov/cder/ndctext.zip)
and the [India NLEM 2022 PDF](https://www.who.int/publications/m/item/india--national-list-of-essential-medicines-2022-(english)).
Run `python scripts/import-medicine-reference.py --fda path/to/ndctext.zip --india path/to/india-2022.pdf`
with `pdfplumber` and `Pillow` installed. The importer verifies DailyMed image
associations by exact package code and writes a separate read-only catalog
snapshot for the app. Restart VitalCare after adding new public images.

## HormoneHer prototype

Open **http://localhost:3000/hormoneher.html** or choose **HormoneHer screening**
from VitalCare. The prototype runs in a single HTML file with bundled Chart.js.
It uses the existing VitalCare server to serve the page. It has no account flow
and stores its records and appointment requests in the browser under
`hormoneher.v1`.

### Try the demo

1. Open **Talk About Your Health**. Agree to the speech service and choose
   **Start voice conversation**. Wait for each spoken question to finish, then
   answer aloud. Say **Yes** to confirm the answer the agent repeats or **No**
   to answer again. The emergency questions come first. After the spoken
   review, say **Yes** to create the report. Touch controls are available if you
   need to correct an answer or switch input methods.
2. Open **Follow-up list** to try the fictional records, mark a test or a visit,
   and open a health report. Use **Lab tracker** for dated results and the TSH chart.
3. Open **Share with a doctor** to preview a report. Choose a fictional facility,
   then print or explicitly consent and open the device share sheet. Only use
   fictional records when exercising the demo.
4. Open **Doctor Appointment** to review and save a draft or a local request.
   Edit or cancel it on the same device. Local requests do not reach a provider.
5. Open **Doctor Appointment** and **HormoneHer Guide** from the bottom-right
   panel. Try the language menu and educational page. Reset Demo
   Data restores the three fictional records and clears local appointment requests
   after confirmation. VitalCare data uses separate storage.

A confirmed emergency answer keeps the urgent call links on the screening page.
After arranging urgent care, open **Add patient details for the doctor** to prepare
an optional handoff. It stays in memory while the screen is open. Review the details,
identify your care team and give consent before sharing or copying. Choose your
verified recipient in the device’s sharing app. HormoneHer cannot confirm delivery.

### Privacy and integration boundaries

- Records are visible to people using the same browser profile and can disappear
  when browser storage is cleared. This is not secure medical record storage.
- The browser speech service may process audio online. HormoneHer records no
  audio. Recognized text enters a saved report only when the user opts to retain
  it. Keyword matching and the emergency phrase check can miss or misunderstand
  words. Confirm every emergency answer and review every suggestion.
- When served by VitalCare on localhost or HTTPS, Chrome can run the bundled
  multilingual Whisper model over WebAssembly. The speech worker fetches its
  files from VitalCare and processes microphone audio on the device. It does
  not upload audio or transcripts. The first start can take longer while the
  browser loads about 62 MB of model and runtime assets.
- On a fresh copy of the project, prepare the voice assets from the workspace
  with `./scripts/setup-hormoneher-speech.ps1`, then start VitalCare. The
  installer needs internet access. Keep VitalCare running during a conversation
  so the browser can load the files. The downloaded standalone HTML cannot
  load the bundled worker on its own and uses browser speech support when available.
- **Download offline app** saves the interface and chart code. The downloaded
  file does not carry records from the hosted page. Local file storage and speech
  support vary by browser.
- Device Share hands the report to a user-selected app when supported. A
  successful handoff cannot confirm that a clinician received or read it.
  Electronic delivery requires a suitable backend, authentication, access
  control, explicit consent, secure transport and a confirmed delivery mechanism.
- A real appointment service would require a verified provider directory,
  availability and a provider confirmation. The prototype never books an
  appointment. The guide and lab explanation use local, predefined responses.
- The educational summaries link to their sources and are marked as drafts.
  Qualified health professionals should review both the content and the demo
  referral rules before real-world use.
