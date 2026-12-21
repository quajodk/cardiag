# CarDiag

Professional open-source car diagnostic desktop application.
Built with Go + React/TypeScript + Wails v2.

## Features (Phase 1)

- USB serial OBD-II adapter discovery (ELM327 clones: CP210x, CH340, FTDI, PL2303)
- ELM327 AT command manager with full init sequence
- OBD Mode 01 live data: RPM, Speed, Coolant Temp, Intake Temp, Throttle, Fuel Level, Battery Voltage, Engine Load, MAP, MAF
- OBD Mode 03/07/0A: stored, pending, and permanent DTC read
- OBD Mode 04: clear DTCs
- OBD Mode 09 PID 02: VIN read
- SQLite DTC description database (80+ P-codes seeded)
- Dark-theme React UI: Connect page, Dashboard with live data cards, Diagnostics page
- Zustand state management
- Wails IPC bridge

## Prerequisites

- **Go 1.21+** — https://go.dev/dl/
- **Node.js 22.12+** (22.x, 24.x or 26+) — https://nodejs.org/
- **Wails v2 CLI** — `go install github.com/wailsapp/wails/v2/cmd/wails@latest`
- **Platform dependencies:**
  - macOS: Xcode Command Line Tools (`xcode-select --install`)
  - Windows: WebView2 Runtime (pre-installed on Win11, download for Win10)

## Setup

```bash
# 1. Clone / enter the project
cd cardiag

# 2. Download Go dependencies
go mod tidy

# 3. Install frontend dependencies
cd frontend && npm install && cd ..

# 4. Run in development mode (hot-reload)
wails dev

# 5. Build production binary
wails build
```

The built binary will be in `build/bin/`.

## Project Structure

```
cardiag/
├── main.go                        # Wails entry point
├── app.go                         # IPC methods exposed to frontend
├── wails.json                     # Wails config
├── go.mod
├── internal/
│   ├── transport/
│   │   ├── adapter.go             # Adapter interface
│   │   └── serial.go              # Serial port + adapter discovery
│   ├── elm327/
│   │   ├── commands.go            # AT command constants
│   │   └── manager.go             # ELM327 init, send/receive
│   ├── protocol/obd/
│   │   ├── pids.go                # PID definitions and decoders
│   │   ├── modes.go               # OBD client (Mode 01, 03, 04, 07, 0A, 09)
│   │   └── dtc.go                 # DTC byte parsing
│   ├── services/
│   │   ├── diag.go                # DiagService: DTC read + clear
│   │   └── livedata.go            # LiveDataService: 500ms streaming
│   ├── models/                    # Shared Go types
│   └── database/
│       ├── db.go                  # SQLite helpers
│       └── dtc_db.go              # DTC lookup (seeded with 80+ codes)
├── assets/
│   └── dtc_seed.sql               # Reference DTC seed SQL
└── frontend/
    ├── src/
    │   ├── store/                 # Zustand stores (connection, livedata, dtc)
    │   ├── pages/                 # ConnectPage, DashboardPage, DiagnosticsPage
    │   ├── components/            # Sidebar, ConnectionBar, DataCard, DTCCard
    │   └── wailsjs/               # Hand-written Wails JS bindings + runtime shim
    └── ...
```

## Connecting an Adapter

1. Plug in your USB OBD-II adapter (ELM327 clone)
2. Launch CarDiag
3. Go to the **Connect** page — your adapter should appear with the "OBD" badge
4. Select it, choose baud rate (38400 default), click **Connect**
5. Navigate to **Dashboard** and click **Start Live Data**
6. Navigate to **Diagnostics** and click **Scan for DTCs**

## Supported Adapters

Any ELM327-compatible adapter using:
- **CP210x** USB bridge (VID 10C4, PID EA60)
- **CH340/CH341** USB bridge (VID 1A86, PID 7523)
- **FTDI FT232** (VID 0403, PID 6001 / 6015)
- **PL2303** (VID 067B, PID 2303)

Bluetooth SPP adapters also work — pair them in your OS first; they appear as virtual COM ports.

## Building

```bash
# macOS universal binary
wails build -platform darwin/universal

# Windows 64-bit
wails build -platform windows/amd64
```

## License

MIT License. See LICENSE file.
