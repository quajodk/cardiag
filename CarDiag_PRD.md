# Product Requirements Document  
## CarDiag — Professional Open-Source Car Diagnostic Tool

**Version:** 1.0  
**Date:** 2026-06-04  
**Author:** Product Research (AI-assisted)  
**Stack:** Go (backend) · React + TypeScript + Vite (frontend) · Wails v2 (desktop shell)  
**Target Platforms:** macOS (Apple Silicon + Intel), Windows 10/11  

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Problem Statement & Opportunity](#2-problem-statement--opportunity)
3. [Goals & Non-Goals](#3-goals--non-goals)
4. [User Personas](#4-user-personas)
5. [Research Findings](#5-research-findings)
6. [System Architecture](#6-system-architecture)
7. [Adapter & Transport Layer](#7-adapter--transport-layer)
8. [Protocol Engine](#8-protocol-engine)
9. [Feature Specifications](#9-feature-specifications)
10. [UI/UX Requirements](#10-uiux-requirements)
11. [Data Models](#11-data-models)
12. [Technology Stack & Key Libraries](#12-technology-stack--key-libraries)
13. [Security & Safety](#13-security--safety)
14. [Project Structure](#14-project-structure)
15. [Implementation Roadmap](#15-implementation-roadmap)
16. [Open-Source References](#16-open-source-references)

---

## 1. Executive Summary

**CarDiag** is a professional-grade, open-source vehicle diagnostic application built for car enthusiasts and professional technicians. It runs natively on macOS and Windows as a single desktop binary produced by Wails v2 (Go + React/TypeScript/Vite). It communicates with vehicles through every common OBD-II adapter — USB cables, Bluetooth Classic (SPP/RFCOMM), Bluetooth Low Energy (BLE), and Wi-Fi — and implements the full stack of automotive diagnostic protocols from raw ELM327 AT commands up through ISO 14229 UDS, enabling the same capabilities found in commercial tools like Launch X431 and Autel MaxiSys.

---

## 2. Problem Statement & Opportunity

Professional diagnostic tools (Launch, Autel, Snap-on) cost $500–$10,000 and are closed, proprietary ecosystems. Cheap generic OBD-II apps (Torque, OBD Fusion) read basic PIDs but cannot perform bi-directional tests, ECU coding, IMMO key programming, or module-level functions. The open-source landscape (pyobd, ddt4all, obdium) covers partial functionality but is fragmented, Python-based with UI limitations, or Rust-only.

**The gap:** A single, performant, modern desktop application that covers the full diagnostic feature set — including advanced functions like ECU flashing, key programming, and OEM-specific coding — built on a developer-friendly, cross-compiled Go + React stack.

---

## 3. Goals & Non-Goals

### Goals (v1.0)
- Connect to any ELM327-compatible adapter via USB serial, Bluetooth SPP, BLE, or Wi-Fi TCP
- Support J2534 PassThru adapters (professional-grade USB interfaces)
- Full OBD-II mode coverage: Modes 01–0A (live data, freeze frames, DTCs, I/M readiness, VIN, calibration)
- UDS (ISO 14229) implementation: all standard services (0x10–0x3E)
- Read, clear, and describe DTCs across all ECUs (not just Powertrain)
- Bi-directional / active tests (turn components on/off under ECU control)
- ECU identification, variant coding, and parameter adaptation
- Key programming / IMMO functions via OBD and direct ECU access
- Live data dashboard with configurable gauges, graphs, and data logging
- VIN decoding (NHTSA VPIC offline database)
- CAN bus sniffer mode
- Cross-platform single-binary distribution via Wails v2

### Goals (v1.5 — post-initial)
- ECU firmware flashing (OTA programming via UDS service 0x34/0x36/0x37)
- OEM-specific protocols: BMW ISTA D, Mercedes XENTRY (as plugin modules)
- DoIP (ISO 13400 — Ethernet diagnostics for modern vehicles)
- Mobile companion app (React Native)

### Non-Goals
- Cloud sync / telemetry (privacy-first, fully offline)
- Direct hardware manufacturing
- Support for pre-OBD2 vehicles (pre-1996 US / pre-2001 EU) in v1.0

---

## 4. User Personas

**Persona A — The Enthusiast (Primary)**  
Daily driver + weekend project car. Wants to read/clear codes, monitor live data, perform resets (oil service, throttle body adaptation, steering angle), and occasionally program a spare key. Currently uses a $30 ELM327 dongle with Torque on Android but frustrated by limitations.

**Persona B — The Independent Mechanic**  
Small shop owner. Needs dealer-level functions without dealer pricing. Performs ECU coding, module replacements, TPMS relearns, and key programming. Currently uses a Launch X431 but wants open software they can extend for their specific makes.

**Persona C — The Developer / Researcher**  
Automotive software developer or security researcher. Needs CAN bus sniffing, raw UDS access, ECU protocol reverse-engineering. Wants a Go/TypeScript codebase they can fork and extend.

---

## 5. Research Findings

### 5.1 OBD-II Protocol Landscape

All OBD-II compliant vehicles (US 1996+, EU 2001+) use one of five physical/data-link protocols:

| Protocol | Physical | Speed | Common Vehicles |
|---|---|---|---|
| SAE J1850 PWM | Single-wire | 41.6 kbaud | Ford (pre-2008) |
| SAE J1850 VPW | Single-wire | 10.4 kbaud | GM (pre-2008) |
| ISO 9141-2 | K-Line | 10.4 kbaud | European/Asian 2000–2004 |
| ISO 14230-4 (KWP2000) | K-Line | 10.4 kbaud | European/Asian 2000–2008 |
| ISO 15765-4 (CAN) | CAN bus | 250/500 kbaud | All US 2008+, EU 2008+ |

**ELM327** is the de-facto bridge chip — it speaks all five protocols on the vehicle side and presents a simple AT-command serial interface on the host side. All common Bluetooth and Wi-Fi OBD dongles are ELM327-based (or STN/OBDLink clones with superset AT commands).

### 5.2 ELM327 AT Command Interface

The ELM327 communicates at baud rates from 9600 to 2,000,000 bps over serial (USB, Bluetooth SPP, Wi-Fi TCP). Key initialization sequence:

```
ATZ        → reset
ATE0       → echo off
ATL0       → linefeeds off
ATH1       → headers on (show ECU address bytes)
ATSP 0     → auto-detect protocol
ATAT 1     → adaptive timing
```

After initialization, raw OBD messages are sent as hex ASCII strings (e.g., `0101` = service 01, PID 01). The adapter returns hex responses that the application decodes.

### 5.3 J2534 PassThru

SAE J2534 is an EPA-mandated API (since MY2004 powertrain ECUs) that provides OEM-neutral ECU reprogramming. J2534 hardware acts as a transparent gateway — the PC sends raw protocol frames directly. This enables:
- ECU firmware updates using OEM software
- Access to protocols beyond ELM327 capabilities (CAN-FD, DoIP, FlexRay)
- Full bi-directional low-level access

J2534 drivers are Windows-only DLLs. On macOS, SocketCAN-based adapters or proprietary APIs (Kvaser, Peak) fill this role. The application should abstract this behind a common interface.

### 5.4 UDS (Unified Diagnostic Services — ISO 14229)

UDS is the dominant ECU diagnostic protocol on CAN (and increasingly Ethernet). All modern ECUs expose UDS services. Key services used in professional diagnostics:

| Service ID | Name | Use |
|---|---|---|
| 0x10 | DiagnosticSessionControl | Open extended / programming session |
| 0x11 | ECUReset | Hard/soft reset |
| 0x14 | ClearDiagnosticInfo | Clear DTCs |
| 0x19 | ReadDTCInformation | Read all DTC status/snapshots |
| 0x22 | ReadDataByIdentifier | Read ECU parameters by DID |
| 0x27 | SecurityAccess | Unlock ECU (seed/key) |
| 0x28 | CommunicationControl | Suppress/enable network messages |
| 0x2E | WriteDataByIdentifier | Write ECU parameters (coding) |
| 0x2F | InputOutputControlByIdentifier | Bi-directional actuator control |
| 0x31 | RoutineControl | Run ECU routines (key learn, injector coding) |
| 0x34 | RequestDownload | Begin ECU flash |
| 0x36 | TransferData | Stream firmware blocks |
| 0x37 | RequestTransferExit | End flash |
| 0x3E | TesterPresent | Keep session alive |

### 5.5 Key Programming (IMMO)

Modern immobilizer systems use cryptographic pairing between the transponder key and the Body Control Module (BCM) or dedicated IMMO ECU. Approaches by generation:

**Gen 1 (1995–2005) — Fixed codes:** PIN stored in EEPROM. Unlock ECU, write new key ID. Often accessible via OBD diagnostic routines.

**Gen 2 (2005–2015) — Rolling codes / crypto:** Requires OBD-level seed/key authentication (UDS 0x27) + vendor-specific routine (0x31) to add a new key. PIN code may be derived from VIN via OEM algorithm or read from EEPROM dump.

**Gen 3 (2015+) — PKI / OEM-server:** Requires OEM authorization token from manufacturer server (Mercedes SCN coding, BMW CAS). Software must call OEM API or use pre-obtained tokens.

**What CarDiag implements in v1.0:**
- Gen 1 and Gen 2 key learning via UDS 0x27 + 0x31 for supported makes
- PIN code extraction via OBD diagnostic routines (where legally accessible)
- Key presence verification and slot management (list registered keys, delete key)

### 5.6 Open-Source Project Analysis

**ddt4all (Python/PyQt5)** — Most mature open-source tool. Key learnings:
- ECU database stored as ZIP-compressed XML/JSON files — good approach for OEM parameter definitions
- Device abstraction layer with per-adapter AT command sequences
- Plugin system for vehicle-specific routines (great pattern to copy)
- Weakness: Python performance limits real-time data; Qt UI feels dated

**obdium (Rust/Tauri)** — Modern architecture, great UI (web-based frontend with Tauri). Key learnings:
- Clean separation: backend crate handles serial + protocol; frontend is vanilla JS/HTML
- NHTSA VPIC SQLite database for offline VIN decoding — use same approach
- Weakness: Limited to ELM327 + basic OBD modes, no UDS/advanced functions

**pyobd (Python)** — Simple ELM327 wrapper. Useful as protocol reference only.

### 5.7 Adapter Market (Supported Hardware Targets)

| Adapter | Interface | Protocol Support | Price Range |
|---|---|---|---|
| Generic ELM327 clone | USB / BT / Wi-Fi | OBD-II only (may be buggy) | $5–20 |
| OBDLink SX/EX | USB | OBD-II + STN enhanced | $30–80 |
| OBDLink MX+ | Bluetooth | OBD-II + STN + BLE | $100 |
| Vlinker FS | USB / BT | OBD-II + STN | $30–60 |
| VGate iCar Pro | BT / Wi-Fi | OBD-II + STN | $30–50 |
| J2534 devices (various) | USB | Full protocol passthrough | $150–500 |
| Kvaser Leaf | USB | SocketCAN / CAN-FD | $200–400 |

---

## 6. System Architecture

```
┌─────────────────────────────────────────────────────────┐
│                    Wails v2 Desktop Shell                │
│  ┌──────────────────────┐  ┌───────────────────────────┐ │
│  │   React/TS/Vite UI   │  │     Go Backend Process    │ │
│  │                      │◄─►│                           │ │
│  │  ┌──────────────────┐│  │  ┌─────────────────────┐  │ │
│  │  │   Dashboard      ││  │  │   Wails Bridge (IPC)│  │ │
│  │  │   DTC Panel      ││  │  └────────┬────────────┘  │ │
│  │  │   Live Data      ││  │           │               │ │
│  │  │   ECU Coding     ││  │  ┌────────▼────────────┐  │ │
│  │  │   Key Program    ││  │  │   Service Layer      │  │ │
│  │  │   CAN Sniffer    ││  │  │  DiagService         │  │ │
│  │  │   Settings       ││  │  │  LiveDataService     │  │ │
│  │  └──────────────────┘│  │  │  ECUCodingService    │  │ │
│  └──────────────────────┘  │  │  KeyProgramService   │  │ │
│                             │  │  CanSnifferService   │  │ │
│                             │  └────────┬────────────┘  │ │
│                             │           │               │ │
│                             │  ┌────────▼────────────┐  │ │
│                             │  │   Protocol Engine   │  │ │
│                             │  │  OBD-II Mode 01-0A  │  │ │
│                             │  │  UDS ISO 14229      │  │ │
│                             │  │  KWP2000            │  │ │
│                             │  │  ISO-TP (15765-2)   │  │ │
│                             │  └────────┬────────────┘  │ │
│                             │           │               │ │
│                             │  ┌────────▼────────────┐  │ │
│                             │  │  Transport Layer     │  │ │
│                             │  │  ELM327Manager       │  │ │
│                             │  │  J2534Manager        │  │ │
│                             │  │  SocketCANManager    │  │ │
│                             │  └────────┬────────────┘  │ │
│                             │           │               │ │
│                             │  ┌────────▼────────────┐  │ │
│                             │  │  Connection Layer    │  │ │
│                             │  │  USB Serial          │  │ │
│                             │  │  Bluetooth SPP       │  │ │
│                             │  │  BLE                 │  │ │
│                             │  │  Wi-Fi TCP           │  │ │
│                             │  └─────────────────────┘  │ │
│                             └───────────────────────────┘ │
└─────────────────────────────────────────────────────────┘
         │                          │
   OBD-II Port               Vehicle ECUs
```

### 6.1 IPC Boundary (Wails)

Wails exposes Go methods to the TypeScript frontend via auto-generated bindings. The frontend never touches serial ports or protocol state directly. All communication goes through typed Wails method calls, and the Go backend emits Wails events for streaming data (live PIDs, sniffer frames).

```go
// Example exported Wails methods
func (a *App) GetConnectedAdapters() []AdapterInfo
func (a *App) Connect(adapterID string) error
func (a *App) ReadLivePIDs(pids []uint8) <-chan PIDReading
func (a *App) ReadDTCs(ecuAddr uint8) ([]DTC, error)
func (a *App) ClearDTCs(ecuAddr uint8) error
func (a *App) RunBiDirectionalTest(ecuAddr uint8, testID uint16) (TestResult, error)
func (a *App) WriteECUParameter(ecuAddr uint8, did uint16, value []byte) error
func (a *App) StartKeyProgrammingSession(make string, model string, year int) (*KeySession, error)
func (a *App) StartCANSniffer() error
func (a *App) StopCANSniffer()
```

---

## 7. Adapter & Transport Layer

### 7.1 Connection Abstraction Interface

```go
// transport/adapter.go
type Adapter interface {
    Open() error
    Close() error
    Send(data []byte) error
    Receive() ([]byte, error)
    SetTimeout(d time.Duration)
    Info() AdapterInfo
}

type AdapterInfo struct {
    ID          string       // unique device ID
    Name        string       // human-readable name
    Type        AdapterType  // ELM327, J2534, SocketCAN
    Transport   Transport    // USB, Bluetooth, BLE, WiFi
    Port        string       // COM3, /dev/tty.usbserial, etc.
    VID         uint16       // USB vendor ID
    PID         uint16       // USB product ID
    FirmwareVer string
}
```

### 7.2 USB Serial

Use `go.bug.st/serial` for cross-platform serial port access. Port enumeration via `go.bug.st/serial/enumerator` returns USB VID/PID for fingerprinting known adapters.

Auto-detection sequence:
1. List all serial ports
2. Filter by known OBD VID/PIDs (ELM327 clone: CP210x 0x10C4/0xEA60, CH340 0x1A86/0x7523, FTDI 0x0403/0x6001)
3. Attempt `ATZ` + `ATI` at common baud rates (38400, 115200, 9600, 57600)
4. Parse ATI response to identify adapter type (ELM327 v1.5, STN1170, OBDLink, etc.)

### 7.3 Bluetooth Classic (SPP/RFCOMM)

On **macOS**: Use `exec.Command` to invoke `rfcomm` or communicate via `/dev/tty.DeviceName-SPP` after pairing. Alternatively use the `tinygo.org/x/bluetooth` package or the OS Bluetooth stack to enumerate paired devices and establish RFCOMM connections, then wrap as a serial interface.

On **Windows**: Paired Bluetooth SPP devices appear as COM ports (e.g., COM5). The USB serial abstraction handles these transparently.

**Implementation approach:** When the user pairs their Bluetooth OBD adapter in the OS, it appears as a virtual COM port. CarDiag enumerates these alongside USB ports. No custom BT stack needed for SPP.

### 7.4 Bluetooth Low Energy (BLE)

Newer adapters (OBDLink MX+, Viecar) use BLE with proprietary GATT service UUIDs for data transfer. Use `tinygo.org/x/bluetooth` or `github.com/go-ble/ble` for BLE scanning and characteristic read/write/notify.

Known GATT UUIDs:
- OBDLink MX+ service: `FFF0`, TX char: `FFF1`, RX char: `FFF2`
- Generic ELM327 BLE: service `E7810A71-73AE-499D-8C15-FAA9AEF0C3F2`

### 7.5 Wi-Fi TCP

ELM327 Wi-Fi adapters broadcast as an access point at `192.168.0.10:35000` (default). User enters IP:port. Connect via `net.DialTCP`. Wrap connection in the Adapter interface.

### 7.6 J2534 PassThru

J2534 devices expose a vendor DLL on Windows. Use `syscall.LoadDLL` to dynamically load the registered DLL (registry key: `HKLM\SOFTWARE\PassThruSupport.04.04`). Implement the J2534 API calls:
- `PassThruOpen`, `PassThruClose`
- `PassThruConnect`, `PassThruDisconnect`
- `PassThruReadMsgs`, `PassThruWriteMsgs`
- `PassThruStartMsgFilter`

On macOS, map this to Kvaser CANlib or Peak PCAN via cgo bridge (optional, v1.5).

### 7.7 ELM327 Manager

The ELM327Manager wraps any Adapter and provides a higher-level AT command interface:

```go
type ELM327Manager struct {
    adapter     Adapter
    protocol    Protocol
    ecuHeaders  map[uint8]bool
    mu          sync.Mutex
}

func (m *ELM327Manager) Init() error
func (m *ELM327Manager) AutoDetectProtocol() (Protocol, error)
func (m *ELM327Manager) SetHeader(addr uint8) error
func (m *ELM327Manager) SendRaw(cmd string) (string, error)
func (m *ELM327Manager) SendOBD(service, pid uint8) ([]byte, error)
func (m *ELM327Manager) ScanECUs() ([]uint8, error)  // try 0x7E0–0x7EF
```

---

## 8. Protocol Engine

### 8.1 ISO-TP (ISO 15765-2)

Before UDS messages, raw CAN frames need ISO-TP framing (segmentation/reassembly for messages >7 bytes). Implement the full ISO-TP state machine:
- Single Frame (SF): data ≤ 7 bytes
- First Frame (FF) + Consecutive Frames (CF): data > 7 bytes
- Flow Control (FC): receiver-driven pacing

```go
// protocol/isotp.go
type ISOTPSession struct {
    txAddr uint32
    rxAddr uint32
    adapter Adapter
}
func (s *ISOTPSession) Send(data []byte) error
func (s *ISOTPSession) Receive() ([]byte, error)
```

### 8.2 OBD-II Mode Handler

Implement all 10 OBD-II service modes:

```go
type OBDService interface {
    Request(service uint8, pid uint8) ([]byte, error)
}

// Mode 01 — Live PIDs
type Mode01Handler struct{ session OBDService }
func (h *Mode01Handler) ReadPID(pid uint8) (PIDReading, error)
func (h *Mode01Handler) ReadSupportedPIDs() []uint8

// Mode 03 — Stored DTCs
type Mode03Handler struct{ session OBDService }
func (h *Mode03Handler) ReadDTCs() ([]DTC, error)

// Mode 04 — Clear DTCs
// Mode 07 — Pending DTCs  
// Mode 0A — Permanent DTCs
// Mode 09 — Vehicle Info (VIN, calibration IDs, CVNs)
// etc.
```

Standard PIDs to support in Mode 01 (priority list):

| PID | Name | Formula |
|---|---|---|
| 0x05 | Engine Coolant Temp | A - 40 (°C) |
| 0x0C | Engine RPM | (256A+B)/4 |
| 0x0D | Vehicle Speed | A (km/h) |
| 0x0F | Intake Air Temp | A - 40 (°C) |
| 0x10 | MAF Air Flow | (256A+B)/100 (g/s) |
| 0x11 | Throttle Position | A*100/255 (%) |
| 0x2F | Fuel Tank Level | A*100/255 (%) |
| 0x42 | Control Module Voltage | (256A+B)/1000 (V) |
| 0x46 | Ambient Air Temp | A - 40 (°C) |
| 0x5C | Engine Oil Temp | A - 40 (°C) |
| ... | 100+ standard PIDs | ... |

### 8.3 UDS Engine (ISO 14229)

Full UDS client implementation:

```go
// protocol/uds/client.go
type UDSClient struct {
    transport ISOTPSession
    session   SessionType  // Default, Extended, Programming
}

func (c *UDSClient) DiagnosticSessionControl(sessionType uint8) error
func (c *UDSClient) ECUReset(resetType uint8) error
func (c *UDSClient) SecurityAccess(level uint8, keyFunc SecurityKeyFunc) error
func (c *UDSClient) ReadDTCByStatusMask(mask uint8) ([]UDSDiagCode, error)
func (c *UDSClient) ClearDiagnosticInformation(groupOfDTC uint32) error
func (c *UDSClient) ReadDataByIdentifier(did uint16) ([]byte, error)
func (c *UDSClient) WriteDataByIdentifier(did uint16, data []byte) error
func (c *UDSClient) IOControlByIdentifier(did uint16, param IOControlParam) error
func (c *UDSClient) RoutineControl(routineType uint8, id uint16, optionRecord []byte) ([]byte, error)
func (c *UDSClient) RequestDownload(addr uint32, size uint32) error
func (c *UDSClient) TransferData(blockSeq uint8, data []byte) error
func (c *UDSClient) RequestTransferExit() error
func (c *UDSClient) TesterPresent() error
```

Security Access (0x27) uses a seed/key algorithm. Algorithms are OEM-specific and ship as plugin modules (Go plugin files or embedded Lua scripts).

### 8.4 DTC Database

DTCs follow the format `P0123` (Powertrain), `B0123` (Body), `C0123` (Chassis), `U0123` (Network). The application bundles a SQLite database of DTC descriptions compiled from:
- ISO 15031-6 (standardized OBD DTCs)
- SAE J2012 DTC catalog
- Community-contributed OEM-specific codes

```go
type DTC struct {
    Code        string    // "P0301"
    Category    string    // "Powertrain"
    Description string    // "Cylinder 1 Misfire Detected"
    PossibleCauses []string
    Status      DTCStatus // stored, pending, permanent
    OccurrenceCount int
    FreezeFrame []PIDReading
}
```

### 8.5 ECU Scanner

Automatic multi-ECU scan:

```go
func (s *ECUScanner) ScanAllECUs() []ECUInfo {
    // Try UDS addresses 0x7E0 (engine), 0x7E1 (TCM), 0x7E4 (TPMS),
    // 0x760 (instrument), 0x7A0 (BCM), etc.
    // For each responding ECU: read ECU ID (DID 0xF187, 0xF18A, 0xF189, 0xF190)
}
```

---

## 9. Feature Specifications

### 9.1 Connection Manager

**Purpose:** Discover, connect, and manage adapter lifecycle.

Requirements:
- Auto-scan all USB serial ports on startup + on-demand rescan
- Show Bluetooth-paired devices that appear as serial ports
- Manual IP:port entry for Wi-Fi adapters
- BLE device scanner for BLE-capable adapters
- Show adapter name, firmware version, connection status
- Protocol auto-detect with manual override (dropdown with all ELM327 protocols 1–C)
- Connection health indicator (response time, error rate)
- Persistent connection profiles (save adapter settings per adapter ID)

### 9.2 Vehicle Profile

On successful connection:
- Auto-read VIN via OBD Mode 09 PID 02
- Decode VIN offline using bundled NHTSA VPIC SQLite database
- Display: Year, Make, Model, Trim, Engine, Transmission, Body type
- Allow manual override / custom profile
- Store history of connected vehicles

### 9.3 DTC Diagnostics

**Full System Scan:**
- Scan all reachable ECUs (engine, transmission, ABS, airbag, BCM, TPMS, etc.)
- Show DTC count per ECU module
- Display each DTC: code, description, status (stored/pending/permanent), occurrence count
- Freeze frame data for each DTC (snapshot of PIDs when fault triggered)
- Possible causes and repair tips (from bundled database)
- Clear DTCs per module or all at once
- Print/export DTC report as PDF or CSV

**DTC Filtering:** by category (P/B/C/U), by status, by ECU module

### 9.4 Live Data Dashboard

**Gauge Panel:**
- User-configurable dashboard with drag-and-drop gauge widgets
- Widget types: analog gauge, digital readout, bar graph, line graph, text
- Persistent layout saved per vehicle profile
- Up to 20 simultaneous PIDs
- Sampling rate: adaptive (100ms minimum, 500ms default)
- Units: metric / imperial toggle

**Graph Panel:**
- Time-series line charts for selected PIDs
- Adjustable time window (10s, 30s, 1min, 5min, custom)
- Multi-axis support (overlay RPM + throttle, etc.)
- Pan and zoom

**Data Logging:**
- Record all active PIDs to CSV/JSON with timestamps
- Trigger-based recording (e.g., record when RPM > 4000)
- Playback recorded sessions

### 9.5 I/M Readiness (Emissions)

- Display all OBD readiness monitor statuses (Mode 01 PID 01 + Mode 06)
- Monitors: Catalyst, Heated Catalyst, Evaporative System, Secondary Air, O2 Sensor, O2 Sensor Heater, EGR, Misfire, Fuel System, Components
- Color-coded: Ready (green), Not Ready (red), N/A (gray)
- Drive cycle status for CAN vehicles (Mode 06 test results)

### 9.6 ECU Information

- ECU hardware/software version numbers (UDS DIDs 0xF186–0xF195)
- Calibration ID and fingerprint
- VIN stored in ECU vs. chassis VIN comparison
- ECU variant coding read (as hex + decoded if database entry exists)
- ECU coding write (expert mode, with confirmation dialog and backup)

### 9.7 Bi-Directional / Active Tests

- Component list populated from ECU database (JSON plugin files per make/model/ECU)
- Examples: fuel pump relay ON/OFF, injector balance test, fan clutch control, EGR actuator sweep, throttle body initialization, ABS pump test
- Safety interlocks: vehicle speed = 0 check before actuator tests
- Test results displayed with pass/fail criteria

### 9.8 Adaptations & Service Resets

Standard service functions available via UDS RoutineControl:
- Engine oil reset
- Throttle body / idle adaptation
- Steering angle sensor calibration
- Transmission adaptation reset
- Battery / charging system registration (BMW, VW/Audi)
- TPMS sensor registration
- Injector coding (Diesel)
- DPF regeneration force
- Bleed brake system (electric brake booster)

### 9.9 Key Programming (IMMO)

**Phase 1 (v1.0) — OBD-accessible IMMO:**

Flow:
1. Select vehicle make/model/year to load IMMO plugin
2. Read current key count and key slots from BCM/IMMO ECU
3. Initiate security access (seed/key, UDS 0x27)
4. Execute key-learn routine (UDS RoutineControl 0x31)
5. Prompt user to insert new blank transponder key within timeout
6. Confirm key learned and test start

Supported makes in v1.0 (where OBD-level IMMO is publicly documented):
- VAG (VW/Audi/Seat/Skoda) pre-2012 via diagnostic login
- Renault via UDS routines
- Generic J1979 IMMO where available

**Plugin architecture:** Each make/model IMMO procedure is a Go plugin (`immo_vag.so`, `immo_renault.so`) loaded at runtime, or embedded as JSON procedure descriptors that drive the UDS client.

### 9.10 CAN Bus Sniffer

- Raw CAN frame capture (requires J2534 or SocketCAN adapter; ELM327 monitor mode `ATMA`)
- Frame display: timestamp, CAN ID (hex), DLC, data bytes (hex + ASCII)
- Filters: by CAN ID range, by data pattern
- Decode known CAN IDs using DBC files (import .dbc format)
- Record to .blf (Binary Log File) or .csv
- Statistics: frame rate, bus load, error frames

### 9.11 VIN Decoder

- Offline NHTSA VPIC SQLite database (bundled, ~50MB compressed)
- Manual VIN entry or auto-populated from vehicle connection
- Display: WMI (manufacturer), model year, plant, body style, engine, restraint systems, GVWR, etc.
- Checksum validation (digit 9)

### 9.12 Settings & Configuration

- Adapter management (add, remove, configure, test)
- Unit preferences (metric/imperial)
- Theme (light/dark)
- Language (en, es, fr, de, ru — i18n with react-i18next)
- Expert mode toggle (enables write operations, coding, flashing)
- Plugin manager (list, enable, disable, update plugins)
- Log level configuration
- Application log viewer

---

## 10. UI/UX Requirements

### 10.1 Design Principles

- **Dark-first design:** Automotive diagnostic tools are used in workshops and garages. Dark theme is default with light mode available.
- **Dense information:** Professional users prefer data-dense layouts over whitespace-heavy consumer UX.
- **Clear hierarchy:** Normal → Expert mode gates destructive operations behind an explicit toggle with warning.
- **Real-time responsiveness:** Live data panels must not lag. Use React state + Wails events for streaming updates, never polling from the UI.

### 10.2 Navigation Structure

```
App Shell (sidebar nav)
├── Connect              ← adapter discovery & connection
├── Dashboard            ← vehicle overview + quick status
├── Diagnostics
│   ├── Full Scan
│   ├── DTC List
│   └── Freeze Frame
├── Live Data
│   ├── Gauges
│   ├── Graphs
│   └── Data Logger
├── Active Tests
│   ├── Bi-Directional
│   ├── Adaptations
│   └── Service Resets
├── ECU Functions
│   ├── ECU Info
│   ├── ECU Coding
│   └── Key Programming
├── CAN Sniffer
├── VIN Decoder
└── Settings
    ├── Adapters
    ├── Preferences
    └── Plugins
```

### 10.3 Key UI Components

- **ConnectionBar:** persistent top/bottom bar showing adapter name, protocol, vehicle name, connection uptime
- **StatusPill:** colored indicator (connecting/connected/error) in connection bar
- **GaugeWidget:** SVG-based analog/digital gauge, configurable range/unit/color thresholds
- **LiveChart:** Recharts or Chart.js line chart with ring buffer (last N seconds)
- **DTCCard:** expandable card showing code, severity badge, description, freeze frame
- **ECUModuleTree:** tree view of all discovered ECUs with DTC count badges
- **HexViewer:** hex + ASCII dump for raw ECU response inspection
- **ConfirmModal:** two-step confirmation for any write/coding operation
- **PluginList:** card grid of installed plugins with enable/disable toggle

### 10.4 Technology

- **Framework:** React 18 + TypeScript
- **Build:** Vite 5
- **Styling:** Tailwind CSS v3 (utility-first, easy dark mode)
- **Charts:** Recharts (React-native charts) or Chart.js
- **Icons:** Lucide React
- **State management:** Zustand (lightweight, no Redux boilerplate)
- **i18n:** react-i18next
- **Forms:** React Hook Form

---

## 11. Data Models

### Go Types

```go
// models/vehicle.go
type Vehicle struct {
    VIN         string
    Year        int
    Make        string
    Model       string
    Trim        string
    EngineCode  string
    FuelType    FuelType
    ECUs        []ECUInfo
    Profile     VehicleProfile
}

// models/ecu.go
type ECUInfo struct {
    Address     uint8
    Name        string      // "Engine", "BCM", "ABS", etc.
    HWVersion   string
    SWVersion   string
    PartNumber  string
    CalibrationID string
    DTCCount    int
}

// models/dtc.go
type DTC struct {
    Code            string
    RawCode         uint32
    Category        DTCCategory  // Powertrain, Body, Chassis, Network
    Status          uint8        // ISO 14229 status byte
    Description     string
    PossibleCauses  []string
    FreezeFrame     []PIDReading
    FirstSeen       time.Time
    OccurrenceCount int
    ECUAddress      uint8
}

// models/pid.go
type PIDReading struct {
    PID         uint8
    Name        string
    Value       float64
    Unit        string
    RawBytes    []byte
    Timestamp   time.Time
}

// models/session.go
type LogSession struct {
    ID          string
    Vehicle     Vehicle
    StartTime   time.Time
    EndTime     time.Time
    Readings    []TimestampedPIDSet
    FilePath    string
}
```

---

## 12. Technology Stack & Key Libraries

### Backend (Go)

| Purpose | Library | Notes |
|---|---|---|
| Desktop shell / IPC | `github.com/wailsapp/wails/v2` | Core framework |
| Serial port | `go.bug.st/serial` | USB + BT SPP virtual COM |
| Port enumeration | `go.bug.st/serial/enumerator` | VID/PID fingerprinting |
| BLE | `tinygo.org/x/bluetooth` | BLE GATT for OBDLink MX+ etc. |
| CAN bus | `github.com/angelodlfrtr/go-can` | SocketCAN + serial transports |
| SQLite | `modernc.org/sqlite` | Pure Go, no CGO — DTC + VPIC DB |
| Logging | `go.uber.org/zap` | Structured logging |
| Config | `github.com/spf13/viper` | YAML/JSON config |
| JSON | `encoding/json` (stdlib) | |
| CSV | `encoding/csv` (stdlib) | |
| Sync primitives | `sync`, `golang.org/x/sync` | |

### Frontend (TypeScript)

| Purpose | Library |
|---|---|
| Framework | React 18 |
| Build | Vite 5 |
| Styling | Tailwind CSS v3 |
| State | Zustand |
| Charts | Recharts |
| Icons | Lucide React |
| i18n | react-i18next |
| Forms | React Hook Form |
| Wails bindings | Auto-generated by Wails |

### Build & Distribution

| Target | Method |
|---|---|
| macOS (arm64 + amd64) | `wails build -platform darwin/universal` |
| Windows (amd64) | `wails build -platform windows/amd64` |
| App signing (macOS) | Apple Developer certificate |
| Windows installer | NSIS (via Wails) |
| macOS .app | DMG via `create-dmg` |

---

## 13. Security & Safety

### Safety Interlocks

- All write operations (ECU coding, parameter write, key programming) require Expert Mode to be enabled
- Write operations show a two-step confirmation dialog: "This will modify ECU data. This cannot be undone. Are you sure?"
- Vehicle speed must be verified as 0 before bi-directional actuator tests that could affect vehicle control (brakes, steering, throttle)
- ECU flashing requires ignition voltage > 12.5V (read from OBD PID 0x42) to prevent mid-flash power loss
- Backup of current ECU coding is automatically saved before any write operation

### Application Security

- No network connectivity required (fully offline)
- No telemetry or data collection
- Plugin files verified against SHA256 checksums in a local manifest
- J2534 DLL loading restricted to registry-listed paths only (no arbitrary DLL injection)

### Legal Disclaimer

The application includes a persistent disclaimer: key programming and ECU coding features are intended for use on vehicles the user owns or has explicit authorization to service. The software does not circumvent theft-protection mechanisms for vehicles the user does not own.

---

## 14. Project Structure

```
cardiag/
├── main.go                    # Wails app entry point
├── app.go                     # Wails App struct, exported methods
├── wails.json                 # Wails config
├── go.mod
├── go.sum
│
├── internal/
│   ├── transport/
│   │   ├── adapter.go         # Adapter interface
│   │   ├── serial.go          # USB serial implementation
│   │   ├── bluetooth.go       # BT SPP (virtual COM)
│   │   ├── ble.go             # BLE GATT implementation
│   │   ├── wifi.go            # TCP socket implementation
│   │   ├── j2534.go           # J2534 PassThru (Windows)
│   │   └── scanner.go         # Adapter discovery
│   │
│   ├── elm327/
│   │   ├── manager.go         # AT command manager
│   │   ├── commands.go        # AT command constants
│   │   ├── protocol.go        # Protocol detection/selection
│   │   └── devices.go         # Known device fingerprints
│   │
│   ├── protocol/
│   │   ├── isotp/
│   │   │   └── isotp.go       # ISO 15765-2 transport
│   │   ├── obd/
│   │   │   ├── modes.go       # OBD service mode handlers
│   │   │   ├── pids.go        # PID definitions + decoders
│   │   │   └── dtc.go         # DTC parsing
│   │   ├── uds/
│   │   │   ├── client.go      # UDS client
│   │   │   ├── services.go    # Service implementations
│   │   │   └── security.go    # Security access (seed/key)
│   │   └── kwp2000/
│   │       └── client.go      # KWP2000 client (legacy vehicles)
│   │
│   ├── services/
│   │   ├── diag.go            # DiagnosticService (DTC scan)
│   │   ├── livedata.go        # LiveDataService (PID streaming)
│   │   ├── ecu.go             # ECUService (info, coding)
│   │   ├── keyprogram.go      # KeyProgrammingService
│   │   ├── sniffer.go         # CANSnifferService
│   │   └── vehicle.go         # VehicleProfileService (VIN)
│   │
│   ├── models/
│   │   ├── vehicle.go
│   │   ├── ecu.go
│   │   ├── dtc.go
│   │   ├── pid.go
│   │   └── session.go
│   │
│   ├── database/
│   │   ├── db.go              # SQLite connection pool
│   │   ├── dtc_db.go          # DTC lookup
│   │   ├── vpic_db.go         # VIN/VPIC lookup
│   │   └── ecu_db.go          # ECU parameter database
│   │
│   └── plugins/
│       ├── loader.go          # Plugin discovery + loading
│       ├── immo/              # IMMO procedure plugins
│       │   ├── vag.go
│       │   └── renault.go
│       └── bidir/             # Bi-directional test plugins
│           └── generic.go
│
├── assets/
│   ├── dtc.db                 # DTC descriptions SQLite
│   ├── vpic.db                # NHTSA VPIC SQLite
│   └── ecu/                   # ECU JSON parameter databases
│       ├── vag/
│       ├── bmw/
│       └── generic/
│
└── frontend/
    ├── index.html
    ├── vite.config.ts
    ├── tailwind.config.js
    ├── tsconfig.json
    ├── package.json
    └── src/
        ├── main.tsx
        ├── App.tsx
        ├── store/              # Zustand stores
        │   ├── connection.ts
        │   ├── vehicle.ts
        │   ├── livedata.ts
        │   └── dtc.ts
        ├── pages/
        │   ├── Connect.tsx
        │   ├── Dashboard.tsx
        │   ├── Diagnostics.tsx
        │   ├── LiveData.tsx
        │   ├── ActiveTests.tsx
        │   ├── ECUFunctions.tsx
        │   ├── CANSniffer.tsx
        │   ├── VINDecoder.tsx
        │   └── Settings.tsx
        ├── components/
        │   ├── layout/
        │   │   ├── Sidebar.tsx
        │   │   └── ConnectionBar.tsx
        │   ├── gauges/
        │   │   ├── AnalogGauge.tsx
        │   │   └── DigitalReadout.tsx
        │   ├── charts/
        │   │   └── LiveChart.tsx
        │   ├── dtc/
        │   │   ├── DTCCard.tsx
        │   │   └── ECUModuleTree.tsx
        │   └── common/
        │       ├── HexViewer.tsx
        │       ├── ConfirmModal.tsx
        │       └── StatusPill.tsx
        ├── wailsjs/            # Auto-generated Wails bindings
        │   ├── go/
        │   └── runtime/
        └── i18n/
            ├── en.json
            ├── es.json
            └── de.json
```

---

## 15. Implementation Roadmap

### Phase 1 — Foundation (Weeks 1–4)

**Goal:** Working adapter connection + live OBD data on real hardware

- [ ] Project scaffold: Wails v2 + React/TS/Vite template
- [ ] USB serial adapter discovery and connection (go.bug.st/serial)
- [ ] ELM327 AT command manager (init, protocol detection, raw send/receive)
- [ ] OBD Mode 01: live PID reading (20 most common PIDs)
- [ ] OBD Mode 03/04/07/0A: DTC read and clear
- [ ] Basic React UI: Connect page, simple live data display, DTC list
- [ ] VIN read (Mode 09) + offline NHTSA VPIC decode
- [ ] SQLite DTC description database

**Deliverable:** App connects to ELM327 USB adapter, shows live data, reads/clears codes, decodes VIN.

### Phase 2 — Multi-Transport + Full OBD (Weeks 5–8)

- [ ] Bluetooth SPP support (virtual COM detection and handling)
- [ ] BLE adapter support (OBDLink MX+ GATT profile)
- [ ] Wi-Fi TCP adapter support
- [ ] Complete OBD-II Mode 01 PID library (100+ PIDs with formulas)
- [ ] Mode 02 freeze frame data
- [ ] Mode 06 on-board monitor results
- [ ] I/M Readiness monitor display
- [ ] Live data dashboard with configurable gauge widgets
- [ ] Time-series graphs with pan/zoom
- [ ] Data logging to CSV/JSON

**Deliverable:** Full multi-transport support; complete OBD-II feature parity with tools like OBD Fusion.

### Phase 3 — UDS + Multi-ECU (Weeks 9–14)

- [ ] ISO-TP (ISO 15765-2) framing layer
- [ ] UDS client: services 0x10, 0x11, 0x14, 0x19, 0x22, 0x27, 0x2E, 0x2F, 0x31, 0x3E
- [ ] Multi-ECU scanner (auto-discover all responding ECUs by address)
- [ ] DTC scan across all ECUs (not just powertrain)
- [ ] ECU identification (hardware/software version DIDs)
- [ ] ECU coding read (DID 0xF18A variant)
- [ ] Bi-directional test framework (generic IOCTL via 0x2F)
- [ ] Service reset routines (oil reset, steering angle, TPMS)
- [ ] KWP2000 client for legacy vehicles

**Deliverable:** Full-system scan across all ECUs; basic ECU coding read; service resets.

### Phase 4 — Advanced Functions (Weeks 15–20)

- [ ] ECU coding write (expert mode)
- [ ] Adaptation value read/write
- [ ] Key programming framework + VAG IMMO plugin (Gen 1/2)
- [ ] Renault IMMO plugin
- [ ] Plugin architecture (loader, manifest, versioning)
- [ ] CAN bus sniffer (ELM327 ATMA + J2534 passthrough)
- [ ] DBC file import for CAN frame decoding
- [ ] J2534 PassThru adapter support (Windows)
- [ ] Full settings UI (adapter profiles, expert mode, plugin manager)

**Deliverable:** Professional-grade tool with ECU coding, key programming, CAN sniffing.

### Phase 5 — Polish & Distribution (Weeks 21–24)

- [ ] macOS code signing + notarization
- [ ] Windows NSIS installer
- [ ] Comprehensive error handling and user-facing error messages
- [ ] Onboarding wizard (first-run adapter setup)
- [ ] i18n: Spanish, French, German translations
- [ ] Dark/light theme polish
- [ ] Performance profiling (live data goroutine optimization)
- [ ] Unit tests: protocol layer (ISO-TP, OBD decoders, UDS client)
- [ ] Integration tests: mock ELM327 serial responder
- [ ] GitHub Actions CI/CD pipeline
- [ ] Documentation site (README, user guide, plugin development guide)

---

## 16. Open-Source References

These projects were studied during research and inform CarDiag's architecture:

| Project | Language | Key Learnings |
|---|---|---|
| [ddt4all](https://github.com/cedricp/ddt4all) | Python/PyQt5 | ECU JSON database format, device abstraction, plugin architecture, adapter device table |
| [obdium](https://github.com/provrb/obdium) | Rust/Tauri | Frontend/backend separation pattern, NHTSA VPIC SQLite approach, clean OBD response decoder |
| [pyobd](https://github.com/barracuda-fsh/pyobd) | Python | Simple ELM327 init sequence reference |
| [elmobd](https://github.com/rzetterberg/elmobd) | Go | Go-native ELM327 serial communication patterns |
| [go-can](https://github.com/angelodlfrtr/go-can) | Go | CAN bus transport abstraction in Go |
| [open-mechanic](https://github.com/speed785/open-mechanic) | Various | Community feature wishlist reference |

**DTC Database Sources:**
- ISO 15031-6 standardized OBD DTC catalog
- SAE J2012 DTC classification
- NHTSA VPIC API database (offline SQLite conversion)

**Protocol Specifications:**
- ELM327 datasheet (Elm Electronics)
- ISO 14229-1:2020 (UDS)
- ISO 15765-2 (ISO-TP)
- ISO 15765-4 (OBD on CAN)
- SAE J1979 (OBD-II services)
- SAE J2534 (PassThru API)

---

*This PRD is the authoritative product specification for CarDiag v1.0. Implementation should follow the phased roadmap. All architectural decisions should reference this document. Questions about scope or design intent should be resolved by consulting sections 3 (Goals) and 9 (Feature Specifications).*
