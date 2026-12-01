# PF-Preprocessor (Payroll & PF Challan Pre-Processor)

A simple, local-office web tool that prepares your monthly **PF / ESIC & Payroll** Excel file for import into payroll software — saving hours of manual copy-pasting and preventing costly statutory mistakes.

It runs on **one Windows computer** in your office and can be opened in any web browser (Chrome, Edge) by up to **8 team members** on the same office network (Wi-Fi / LAN).

---

## Why This Tool Exists (In Simple Terms)

Every month, HR / Payroll consultants deal with two mismatched files:
1. **Your Software's Base Excel File (`.xls` or `.xlsx`)** — Lists all registered employees with their Employee Code, Name (often in Aadhaar order like `CHETAN RAJENDRABHAI GOHIL`), PF No, and ESI No, with blank wage columns waiting to be filled.
2. **The Client's Monthly Payroll File (`.xlsx`, `.xls`, `.csv`, or `.pdf`)** — Often comes in a completely different format:
   - Names written surname-first (`GOHIL CHETAN RAJENDRA`) or missing suffixes (`-bhai`, `-ben`, `-kumar`).
   - Yearly workbooks with multiple monthly tabs (`Jun'26`, `Jul'26`, ..., `Oct'26`).
   - Confusing column labels like `"PF"` when the numbers inside are actually **PF Wages** (`16500`, `25000`), or only PF deduction amounts (`1800`).
   - Ex-employees still sitting in your software's master file even though they left the company months ago.

**PF-Preprocessor** automatically reads both files, cleans and matches everyone safely, runs a compliance audit, lets your staff double-check anything uncertain on one screen, and exports a clean `.xlsx` ready to upload into your payroll software.

---

## Key Features Explained Plainly

### 1. Understands Indian Names Correctly (Zero Surname-Only Mistakes)
- **Aadhaar vs. Surname-First:** Automatically matches `CHETAN RAJENDRABHAI GOHIL` with `GOHIL CHETAN RAJENDRA`.
- **Handles Regional Suffixes & Spellings:** Normalizes `-bhai`, `-ben`, `-bahen`, `-kumar`, `-sinh` (e.g., `KAPILABEN` matches `KAPILA`) and minor spelling differences (`GEETA` / `GITA`, `POONAM` / `PUNAM`).
- **Compound Split Names:** Matches `RAJKISHAN` ↔ `RAJ KISHANSINH` and `MOHAMMAD FARHAN` ↔ `MOHAMMADFARHAN ABDULMAJID SHAIKH`.
- **Never Matches Strangers Sharing a Surname:** Surnames like `Patel`, `Shah`, `Makwana`, `Parmar`, or `Vasava` are shared by many employees. **If only the surname matches and the first name differs, the match is strictly rejected (`0%`)**.
- **Flags Family / Ambiguous Cases in Yellow:** If a surname matches along with a husband/father middle name (`PATEL ANAMIKA KAMLESH` vs `KAMLESH CHUNILAL PATEL`), or the same first name has a different father's name (`PATEL RAKESH BACHUBHAI` vs `RAKESH BHAILALBHAI PATEL`), it pauses for your human confirmation.

### 2. Smart Context Understanding (`PF` vs `PF Wage` & `ESIC` vs `ESI Wage`)
Instead of blindly trusting misleading headers like `"PF"` or `"ESIC"`, the parser looks at **each number compared to `Basic` and `Gross` salary**:
- **Example A (PF Wage):** If `Basic = 16,500` and `"PF" = 16,500` (or `15,000` / `25,000` cap), it recognizes this is already **PF Wage** (`EXTRACTED`) — it will **not** wrongly divide by 12%.
- **Example B (PF Deduction):** If `Gross = 25,000` and `"PF" = 1,800` (≈ 12% of Basic/Gross), it knows this is a **PF Deduction** and automatically derives PF Wage as `round(1800 / 0.12) = 15,000` (`DERIVED`).
- **Example C (ESIC Check):** Recognizes `ESIC = 16,500` as **ESI Wage** (`0.75%` ≈ ₹124 employee contribution) vs `ESIC = 90` as **ESIC Deduction**, and flags if someone earns over `₹21,000` Gross yet still has an ESIC wage entered.
- **No Made-Up Zeros:** Missing fields are left blank, never filled with `0`.

### 3. Smart Multi-Month & Legacy File Handling
- **Multi-Tab Excel Workbooks:** If a client sends an annual file with tabs like `Jun'26`, `Jul'26`, `Aug'26`, `Sept'26`, `Oct'26`, it automatically picks the **latest month (`Oct'26`)** instead of mixing old months.
- **Ignores Footer Totals & UAN Notes:** Strips `"Total"` rows, resignation comment rows (`"Resign On ..."`), and bottom UAN/Marital Status notes (even capturing those 12-digit UAN numbers cleanly onto the employee record).
- **Supports Old `.xls` & Special PDFs:** Opens legacy Excel 97–2003 (`.xls`) base files and even extracts font-encoded PDF PF statements cleanly.

### 4. Auto-Cleans Ex-Employees on Export
- Your software's master file often keeps employees who no longer work at the client's company.
- During export, any base-file employee who is **not present in this month's client file** is automatically **removed from the exported Excel**, leaving only active staff who worked that month.
- **Row 1 metadata** (`Attandence For Month...`), **Row 2 headers**, and extra trailing columns (Department, PF No, ESI No) are preserved **100% untouched** — only Columns **E (`Pay Days`)**, **F (`PF Wage`)**, **G (`ESI Wage`)**, and **H (`Gross Wage`)** are populated.

### 5. Pre-Download Safety Audit Gate
Before you download the final Excel, an **Independent Audit Check** scores the sheet (`0–100`) and catches:
- **Critical Blockers (Download Blocked Until Fixed):**
  - `Pay Days` < 0 or > 31
  - `PF Wage > Gross Wage` or `ESI Wage > Gross Wage`
  - PF account number mismatch between Base and Client files
  - Low/incompatible name match confirmed accidentally
- **Compliance Warnings:**
  - `Gross > ₹21,000` with numeric ESIC Wage (*"ESIC should be NA"*)
  - `PF Wage > ₹15,000` statutory cap notice
  - Mismatch between reported PF/ESIC deduction and wages
- Optional **AI Forensic Check** (using Google Gemini when `GEMINI_API_KEY` is provided) double-checks human decisions and messy unstructured PDFs/sheets.

---

## Step-by-Step Guide to Using the App

1. **Select or Configure Client (Optional):** Go to **Client Settings** in the top menu to set a custom PF rate (default `12%` / `0.12`) or ESI rate (default `0.75%` / `0.0075`).
2. **Upload Files:** On the Home screen, drop in:
   - **Base Excel** (from your payroll software: `.xlsx` or `.xls`)
   - **Client Payroll File** (`.xlsx`, `.xls`, `.csv`, or `.pdf`)
3. **Review the Grid:**
   - **Green (`PF Match`) / Blue (`Name Match`):** Auto-confirmed high-confidence matches.
   - **Yellow (`Review`):** Needs a quick human look — click **Confirm** (✓) or **Reject** (✗).
   - **Editable Cells:** Fix any `Pay Days`, `PF Wage`, `ESI Wage`, or `Gross Wage` directly in the table, then click **Save Review**.
   - **Hover over `EXTRACTED` / `DERIVED` badges** to see why the system classified that figure.
4. **Run Independent Audit:** Click **Independent AI & Rule Audit** in the bottom bar to review any warnings or critical errors.
5. **Download Final Excel:** Click **Download Updated Base Excel (.xlsx)** — ready to import directly into your payroll software.

---

## Setup & Running on Windows

### What You Need Installed (Once on Host PC)
- **Python 3.11 or newer** — [Download Python](https://www.python.org/downloads/) *(tick "Add Python to PATH" during install)*
- **Node.js 18 or newer** — [Download Node.js](https://nodejs.org/) *(only required once to build the web interface)*
- *(Optional)* **Gemini API Key** — [Get a free/paid key from Google AI Studio](https://aistudio.google.com/apikey) if you want AI fallback for unstructured scanned/messy files and forensic audit commentary. **Spreadsheets and structured PDFs work completely offline even without an API key.**

### Easiest Way to Start (Double-Click)
1. *(Optional)* Set your Gemini key in Command Prompt if using AI features:
   ```cmd
   set GEMINI_API_KEY=your_api_key_here
   ```
2. Double-click **`start.bat`** (or run `start.bat` in Command Prompt).
   - It automatically creates a Python virtual environment, installs backend packages, builds the React frontend if needed, and starts the app on port `8000`.
3. Open in browser:
   - **On the Host PC:** `http://localhost:8000`
   - **On Other Office PCs (same Wi-Fi/LAN):** `http://<HOST_PC_IP>:8000` *(run `ipconfig` on the host PC to find its IPv4 address)*

### Allow Office PCs Through Windows Firewall (Run Once as Administrator)
```cmd
netsh advfirewall firewall add rule name="PF-Preprocessor" dir=in action=allow protocol=TCP localport=8000
```

### Running Tests (Optional)
```cmd
cd backend
venv\Scripts\python.exe -m tests.test_pipeline
venv\Scripts\python.exe -m tests.test_audit
venv\Scripts\python.exe -m tests.test_api
```

---

## Project Structure

```text
PF-Preprocessor/
├── start.bat                  # One-click Windows launcher
├── README.md                  # User guide & documentation
├── .gitignore                 # Protects private payroll data, DBs, and build artifacts
├── backend/                   # FastAPI Python server (API + Static Frontend Host)
│   ├── main.py                # Server entry point (port 8000)
│   ├── config.py              # App settings & default statutory rates
│   ├── database.py            # Local SQLite database (clients & sessions)
│   ├── requirements.txt       # Python dependencies
│   ├── models/schemas.py      # Data models
│   ├── routers/               # API routes: upload, processing, review, export, clients
│   ├── services/              # Core logic:
│   │   ├── file_parser.py           # Reads .xlsx & legacy .xls base templates
│   │   ├── deterministic_extractor.py # Parses Excel, CSV & CID-encoded PDFs + latest-month picker
│   │   ├── payroll_classifier.py    # Classifies PF/ESIC Wage vs Deduction from amounts
│   │   ├── gemini_extractor.py      # Gemini AI extraction & column verification
│   │   ├── indian_name_matcher.py   # Strict Aadhaar vs Surname-first Indian name matching
│   │   ├── matching_engine.py       # 3-tier matching & PF wage derivation
│   │   ├── audit_service.py         # Statutory compliance & AI forensic audit gate
│   │   └── excel_writer.py          # Writes active rows & cleans inactive employees
│   └── tests/                 # Automated pipeline, audit & API integration tests
└── frontend/                  # React + TypeScript + Tailwind CSS v4 web interface
    ├── package.json
    └── src/
        ├── api/client.ts      # Backend API connector
        ├── pages/             # Dashboard, Processing & Review Grid, Client Settings
        └── components/        # Upload zone, Summary cards, Editable grid, Audit modal
```
