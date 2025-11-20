# DFD Generator Pro

Converts structured system descriptions into Data Flow Diagrams (DFD) and Draw.io XML using Gemini AI, with an interactive D3 visualization.

- Live dev server: `http://localhost:3000/`
- Language: TypeScript + React (Vite)
- Visualization: D3 force simulation
- AI: Gemini via `@google/genai`

---

## File Structure

```
c:\Priyansh\3rdyear\DFDGen
├─ components/
│  └─ DFDGraph.tsx              # D3 visualization of the DFD graph
├─ services/
│  └─ geminiService.ts          # Gemini prompt + schema + response parsing/sanitization
├─ App.tsx                      # Main UI, state, and orchestration
├─ index.tsx                    # React entry point, mounts <App/>
├─ index.html                   # HTML shell, Tailwind CDN, fonts, import map
├─ index.css                    # Global theme, typography, focus styles
├─ types.ts                     # Shared types for inputs, features, D3 nodes/links
├─ constants.ts                 # Default example input + model name
├─ vite.config.ts               # Vite server config, env injection, alias
├─ tsconfig.json                # TS compiler settings
├─ package.json                 # Scripts and dependencies
├─ package-lock.json            # Lockfile
├─ metadata.json                # App metadata (name/description)
├─ .gitignore                   # Git ignore rules (env files, build outputs)
├─ dfd_parser.py                # Optional Python CLI to build DFD + Draw.io
└─ .env.local                   # Local environment (GEMINI_API_KEY) — not committed
```

---

## Components & Modules

### `App.tsx`
- Purpose: Main application UI
- Functionality:
  - Accepts structured JSON describing users, features, data stores, etc.
  - Calls `generateDFD` to obtain DFD features and Draw.io XML (`services/geminiService.ts:55`).
  - Renders results in three tabs: Visual Graph, Features JSON, Draw.io XML.
- Key references:
  - Generate: `App.tsx:31-51`
  - Tabs and panels: `App.tsx:300-343, 345-399`
  - Error/reporting: `App.tsx:280-285`
  - Accessibility: roles/ARIA applied across modal, tabs, radio group
- Dependencies: React, Lucide icons, Tailwind (CDN), local CSS, D3 graph component.
- Config: Uses `DEFAULT_INPUT` (`constants.ts:3-14`), level selector (`context` vs `level-1`).

### `components/DFDGraph.tsx`
- Purpose: Render the DFD as an interactive graph using D3.
- Functionality:
  - Builds nodes for external entities, processes, and data stores.
  - Parses `data_flows` to create directional links with optional labels.
  - Uses D3 force simulation with lane alignment for readability.
- Key references:
  - Node/link creation: `components/DFDGraph.tsx:72-127`
  - Force simulation: `components/DFDGraph.tsx:188-197`
  - Drag/hover interactions: `components/DFDGraph.tsx:239-260, 262-319`
- Dependencies: D3 v7.
- Config: Lane positions and collision/charge/link forces for stable layout.

### `services/geminiService.ts`
- Purpose: AI service layer to generate DFD features and XML.
- Functionality:
  - Builds a strict prompt with anti-hallucination rules and graph syntax guidance.
  - Requests JSON output conforming to a strict schema (`Type.OBJECT`).
  - Sanitizes `data_flows` to a consistent format for graph parsing.
- Key references:
  - Client init: `services/geminiService.ts:5`
  - Prompt/spec: `services/geminiService.ts:55-109`
  - Schema enforcement: `services/geminiService.ts:111-147`
  - Sanitization: `services/geminiService.ts:11-53`
- Dependencies: `@google/genai`, `constants.ts` for model name.
- Config: Reads API key from `process.env.API_KEY` (mapped by Vite, see config below).

### `types.ts`
- Purpose: Shared type definitions for compile-time safety.
- Key types:
  - `SystemInput` (`types.ts:5-14`)
  - `DFDFeatures` (`types.ts:21-29`)
  - `ParsedResponse` (`types.ts:31-34`)
  - `D3Node`, `D3Link` (`types.ts:36-52`)

### `constants.ts`
- Purpose: Default example input and model selector.
- References:
  - `DEFAULT_INPUT` sample (`constants.ts:3-14`)
  - `GEMINI_MODEL` (`constants.ts:16`)

### `index.tsx`
- Purpose: App bootstrap.
- Functionality: Creates root and renders `<App />` into `#root` (`index.tsx:1-15`).

### `index.html`
- Purpose: HTML shell.
- Functionality:
  - Loads Tailwind CDN and Inter font.
  - Provides import map entries compatible with AI Studio environments.
  - Mount point: `<div id="root"></div>` and `src="/index.tsx"`.

### `index.css`
- Purpose: Global styling and theme variables (dark theme, focus-visible, buttons, tabs, custom scrollbar).
- Used by: Entire app for consistent visuals and accessibility.

### `vite.config.ts`
- Purpose: Vite configuration (dev server, env injection, alias, React plugin).
- Key references:
  - Server: `port: 3000`, `host: 0.0.0.0` (`vite.config.ts:8-11`).
  - Env mapping: `process.env.API_KEY` and `process.env.GEMINI_API_KEY` from `GEMINI_API_KEY` (`vite.config.ts:14-16`).
  - Alias `@` → project root (`vite.config.ts:17-21`).

### `tsconfig.json`
- Purpose: TypeScript compiler settings.
- Highlights:
  - Target ES2022, JSX runtime `react-jsx` (`tsconfig.json:3, 20`).
  - Bundler module resolution, isolated modules, path alias (`tsconfig.json:16-25`).

### `package.json`
- Scripts: `dev`, `build`, `preview` (`package.json:6-10`).
- Dependencies: React 19, D3 7, `@google/genai`, Lucide icons (`package.json:11-17`).
- Dev deps: Vite 6, TS 5.8, React plugin (`package.json:18-23`).

### `metadata.json`
- Purpose: App metadata (name, description).

### `dfd_parser.py` (Optional CLI)
- Purpose: Build DFD JSON and Draw.io XML offline via Python.
- Flow:
  - Normalizes a canonical spec, infers tags, selects candidates via semantic scoring.
  - Optional Gemini scoring; fallback similarity via transformers/token overlap.
  - Outputs JSON and writes `dfd_output.drawio` for diagrams.net import.
- Key references:
  - Fallback similarity: `dfd_parser.py:49-79`
  - LLM scoring init: `dfd_parser.py:91-113`
  - Candidate selection: `dfd_parser.py:397-455`
  - Flow building: `dfd_parser.py:459-497`
  - Draw.io render: `dfd_parser.py:518-727`

---

## Configuration

### Environment Variables
- Create `.env.local` at repo root:

```
GEMINI_API_KEY=YOUR_REAL_KEY
```

- Vite maps `GEMINI_API_KEY` → `process.env.API_KEY` for the web client (`vite.config.ts:14-16`).

### Vite Dev Server
- Port `3000`, host `0.0.0.0` to allow LAN access.
- React plugin enabled.

### TypeScript
- ES2022, DOM libs, JSX runtime, bundler resolution.

---

## Usage

### Prerequisites
- Node.js (LTS recommended)
- NPM

### Install & Run

```bash
npm install
echo GEMINI_API_KEY=YOUR_REAL_KEY > .env.local
npm run dev
# open http://localhost:3000/
```

### Generate a DFD
1. Paste a structured JSON describing your system in the left panel.
2. Choose a DFD Level:
   - `Context` (single System + external entities)
   - `Level 1` (processes, stores, boundaries)
3. Click “Generate DFD”.
4. Explore outputs:
   - Visual Graph: interactive D3 with lanes and hover highlights.
   - Features JSON: copy the generated schema.
   - Draw.io XML: download/copy for diagrams.net.

Example input shape (see `types.ts:5-14` for full definition):

```json
{
  "users": ["Customers", "Vendors"],
  "systempurpose": "Online grocery ordering and delivery system",
  "keyfeatures": "Login, Search Products, View Cart, Checkout and Pay, Track Order",
  "hostingenvironment": "AWS Cloud (EC2, RDS)",
  "sensitivedata": "Customer Name, Address, Credit Card Numbers, Order History",
  "thirdpartyservices": ["Stripe", "Google SSO", "Twilio"],
  "accessmethods": ["Web Browser", "Mobile App"],
  "cybercontrols": ["Encryption at rest", "WAF", "MFA"]
}
```

### Draw.io Integration
- Download XML in the “Draw.io XML” tab, then:
  - Open https://draw.io → File → Import → File (for the downloaded XML), or
  - Extras → Edit Diagram… and paste the XML.

### Python CLI (Optional)

```bash
python dfd_parser.py
# Paste canonical JSON spec or press Enter to use the grocery example
```

Optional dependencies (for enhanced similarity scoring):

```bash
pip install google-generativeai sentence-transformers scikit-learn numpy
```

Output:
- Prints DFD JSON and saves `dfd_output.drawio` in the repo root.

---

## Key Functionalities

### Feature Representation

The application produces a canonical JSON representation of the DFD under the "Features JSON" tab. This JSON (often referred to as `feature.json`) captures the system’s external entities, processes, data stores, trust boundaries, data flows, deployment notes, and sensitive data.

<img src="img/DFDFeature.png" alt="Features JSON view" width="850" />

_Figure: Features JSON view with copy action_

#### JSON Structure
- Top-level shape is `ParsedResponse` with a `dfd_features` object and `drawio_xml` string.
- `dfd_features` includes:
  - `external_entities`: actors or external systems
  - `processes`: major operations inside the application
  - `data_stores`: databases or storage systems
  - `data_flows`: normalized strings like `Source -> Target : Label`
  - `trust_boundaries`: named boundaries with component lists
  - `deployment`: freeform summary
  - `piidata`: list of sensitive data items

#### Example (`feature.json`)

```json
{
  "dfd_features": {
    "external_entities": ["Customers", "Vendors", "Stripe"],
    "processes": ["Login", "Search Products", "Checkout and Pay", "Track Order"],
    "data_stores": [
      "User Accounts Database",
      "Order Database",
      "Product Database",
      "Payment Database"
    ],
    "data_flows": [
      "Customers -> Login : Credentials",
      "Login -> User Accounts Database : Query",
      "Customers -> Search Products : Query",
      "Search Products -> Product Database : Read"
    ],
    "trust_boundaries": [
      { "name": "External", "components": ["Customers", "Vendors", "Stripe"] },
      { "name": "Application", "components": ["Login", "Search Products", "Checkout and Pay"] },
      { "name": "Trusted/Data", "components": [
        "User Accounts Database",
        "Order Database",
        "Product Database",
        "Payment Database"
      ] }
    ],
    "deployment": "AWS Cloud (EC2, RDS)",
    "piidata": ["Customer Name", "Address", "Credit Card Numbers"]
  },
  "drawio_xml": "<mxfile>...omitted...</mxfile>"
}
```

---

### File Download Functionality

The "Draw.io XML" tab provides the downloadable `.drawio` file content. You can either download the file or copy the XML.

<img src="img/DFD_XML.png" alt="Draw.io XML output and download controls" width="850" />

_Figure: Draw.io XML view with download and copy actions_

#### Supported Formats and Versions
- Formats: `.drawio` (native diagrams.net file), `.xml` (importable XML).
- Compatibility: Tested with the web version of diagrams.net (draw.io) and desktop clients that accept `.drawio` and XML import.

#### Instructions
- Download: Click "Download File" in the XML tab to save `dfd-model.drawio` locally.
- Import into diagrams.net:
  - File → Import → File (choose the downloaded `.drawio`), or
  - Extras → Edit Diagram… (paste the XML text).

---

### Visual Representation

The "Visual Graph" tab renders the DFD using D3 with lane-aligned nodes (Entities left, Processes center, Data Stores right). Links are directional, and labels appear near connected edges.

<img src="img/DFDOutput.png" alt="Interactive D3 visualization of DFD" width="850" />

_Figure: Interactive D3 graph showing lanes and flows_

#### Interactions
- Zoom: Scroll to zoom the canvas.
- Drag: Drag nodes to pin positions.
- Hover: Hover a node to highlight its connected nodes, edges, and labels.

#### Visualization Options
- Level selector: Switch between "Context" and "Level 1" modeling for different granularity.
- Tabs: Quickly switch between Graph, JSON, and XML views.

#### Supported Browsers and Devices
- Modern desktop browsers (Chrome, Edge, Firefox, Safari) are recommended.
- Mobile devices are supported for basic interactions; complex graphs may perform better on desktop.

---

## Technical Specifications & Architecture

### High-Level Architecture

```
User → React App (App.tsx)
  ├─ Input JSON (textarea)
  ├─ Select DFD Level
  └─ Generate
       ↓
Gemini Service (services/geminiService.ts)
  ├─ Strict prompt + schema
  ├─ JSON result (features + XML)
  └─ Flow sanitization
       ↓
Types (types.ts)
  ├─ SystemInput / DFDFeatures / ParsedResponse
       ↓
Graph (components/DFDGraph.tsx)
  ├─ Lane-aligned nodes
  ├─ Labeled links
  └─ Zoom/drag/hover
       ↓
Outputs
  ├─ Visual Graph
  ├─ Features JSON
  └─ Draw.io XML
```

### Feature Schema
- The service returns `ParsedResponse` with:
  - `dfd_features`: `external_entities`, `processes`, `data_stores`, `data_flows`, `trust_boundaries`, `deployment`, `piidata` (`types.ts:21-29`).
  - `drawio_xml`: a full XML string for diagrams.net (`types.ts:31-34`).

### Visualization Details
- D3 force layout with lane alignment:
  - Entities (left), Processes (center), Stores (right) x-forces.
  - Link distance/strength, collision radius, and charge tuned (`components/DFDGraph.tsx:188-197`).
  - Hover highlights connected nodes/links; labels fade in around selected edges (`components/DFDGraph.tsx:262-297`).

### AI Prompting & Validation
- Strict prompt and anti-hallucination guardrails to keep outputs aligned with the input (`services/geminiService.ts:80-91`).
- `responseSchema` ensures model formats JSON correctly (`services/geminiService.ts:111-147`).
- Flow sanitization enforces `Source -> Target : Label` or `Source -> Target` (`services/geminiService.ts:11-53`).

---

## Security & Privacy
- Secrets: Place `GEMINI_API_KEY` in `.env.local` (git-ignored). Do not commit keys.
- Client-side key exposure: In dev, env is injected to the web client. For production, proxy requests server-side to keep keys private.
- Anti-hallucination: The prompt disallows inventing users, services, or features not present in input.

---

## Performance
- Efficient D3 layout with lane forces to reduce jitter.
- Minimal DOM updates with transitions for label opacity and stroke.
- Suggestions:
  - Cache identical requests.
  - Debounce generate actions.
  - Consider server-side rendering of XML for large diagrams.

---

## Testing & Debugging
- Manual validation:
  - Use default input from `constants.ts` and verify all three tabs.
  - Check D3 interactions (zoom, drag, hover highlights).
- Debugging:
  - Gemini errors surface in UI (`App.tsx:280-285`) and console (`services/geminiService.ts:159-162`).
  - Validate env injection (`vite.config.ts:14-16`) if API calls fail.

---

## Important Notes & Warnings
- Do not commit `.env.local` or any secrets; `.gitignore` already excludes them (`.gitignore:14`).
- In production, avoid exposing API keys to the browser; use a backend proxy.
- Model outputs depend on input quality; follow the schema guide in the app.
- Draw.io XML fidelity may vary with very large graphs; adjust layout or manually tweak in diagrams.net.

---

## Scripts

```bash
# Start dev server
npm run dev

# Build production bundle
npm run build

# Preview build locally
npm run preview
```

---

## License
No license specified. Add one if you plan to distribute or open-source this project.