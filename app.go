package main

import (
	"context"
	"fmt"
	"sync"
	"time"

	"github.com/cardiag/cardiag/internal/database"
	"github.com/cardiag/cardiag/internal/elm327"
	"github.com/cardiag/cardiag/internal/models"
	"github.com/cardiag/cardiag/internal/protocol/obd"
	"github.com/cardiag/cardiag/internal/services"
	"github.com/cardiag/cardiag/internal/transport"
	"github.com/wailsapp/wails/v2/pkg/runtime"
	"go.uber.org/zap"
)

// App is the main Wails application struct.
type App struct {
	ctx context.Context

	mu             sync.Mutex
	adapter        transport.Adapter
	manager        *elm327.Manager
	obdClient      *obd.Client
	diagService    *services.DiagService
	liveDataService *services.LiveDataService
	dtcDB          *database.DTCDB

	connectionStatus models.ConnectionStatus
	logger           *zap.Logger
}

// NewApp creates a new App.
func NewApp() *App {
	logger, _ := zap.NewProduction()
	return &App{
		logger:           logger,
		connectionStatus: models.ConnectionStatus{Connected: false},
	}
}

func (a *App) startup(ctx context.Context) {
	a.ctx = ctx

	// Initialize DTC database
	dtcDB, err := database.NewDTCDB()
	if err != nil {
		a.logger.Error("failed to open DTC database", zap.Error(err))
	} else {
		a.dtcDB = dtcDB
	}

	a.logger.Info("CarDiag started")
}

func (a *App) shutdown(ctx context.Context) {
	a.mu.Lock()
	defer a.mu.Unlock()

	if a.liveDataService != nil {
		a.liveDataService.Stop()
	}
	if a.manager != nil {
		_ = a.manager.Close()
	}
	if a.dtcDB != nil {
		_ = a.dtcDB.Close()
	}
	a.logger.Info("CarDiag shutdown")
	_ = a.logger.Sync()
}

// ─── IPC Methods ──────────────────────────────────────────────────────────────

// GetAvailableAdapters returns a list of detected OBD adapters on serial ports.
func (a *App) GetAvailableAdapters() []models.AdapterInfo {
	// WiFi adapters first: when one answers, it is almost certainly the OBD dongle.
	adapters := transport.ScanWiFiAdapters()
	serial, err := transport.ScanAdapters()
	if err != nil {
		a.logger.Error("adapter scan failed", zap.Error(err))
	}
	adapters = append(adapters, serial...)
	if adapters == nil {
		adapters = []models.AdapterInfo{}
	}
	return adapters
}

// Connect opens the serial port, initialises the ELM327, and probes the protocol.
func (a *App) Connect(port string, baudRate int) error {
	a.mu.Lock()
	defer a.mu.Unlock()

	if a.manager != nil {
		_ = a.manager.Close()
		a.manager = nil
		a.adapter = nil
	}

	if baudRate <= 0 {
		baudRate = 38400
	}

	var ad transport.Adapter
	if addr, ok := transport.ParseTCPPort(port); ok {
		tcp, err := transport.NewTCPAdapter(addr)
		if err != nil {
			return fmt.Errorf("connect WiFi adapter: %w", err)
		}
		ad = tcp
		baudRate = 0
	} else {
		ser, err := transport.NewSerialAdapter(port, baudRate)
		if err != nil {
			return fmt.Errorf("open serial port: %w", err)
		}
		ad = ser
	}
	a.adapter = ad

	mgr := elm327.NewManager(ad, a.logger)
	if err := mgr.Init(); err != nil {
		_ = ad.Close()
		return fmt.Errorf("ELM327 init: %w", err)
	}
	a.manager = mgr

	proto, err := mgr.DetectProtocol()
	if err != nil {
		a.logger.Warn("protocol detection failed", zap.Error(err))
		proto = "AUTO"
	}

	a.obdClient = obd.NewClient(mgr)
	a.diagService = services.NewDiagService(a.obdClient, a.dtcDB)
	a.liveDataService = services.NewLiveDataService(a.obdClient)

	version := mgr.FirmwareVersion()
	a.connectionStatus = models.ConnectionStatus{
		Connected:    true,
		Port:         port,
		BaudRate:     baudRate,
		Protocol:     proto,
		FirmwareVer:  version,
		ConnectedAt:  time.Now(),
	}

	a.logger.Info("connected", zap.String("port", port), zap.String("protocol", proto))
	return nil
}

// Disconnect closes the active connection.
func (a *App) Disconnect() error {
	a.mu.Lock()
	defer a.mu.Unlock()

	if a.liveDataService != nil {
		a.liveDataService.Stop()
		a.liveDataService = nil
	}
	if a.manager != nil {
		err := a.manager.Close()
		a.manager = nil
		a.adapter = nil
		a.obdClient = nil
		a.diagService = nil
		a.connectionStatus = models.ConnectionStatus{Connected: false}
		return err
	}
	a.connectionStatus = models.ConnectionStatus{Connected: false}
	return nil
}

// GetConnectionStatus returns the current connection state.
func (a *App) GetConnectionStatus() models.ConnectionStatus {
	a.mu.Lock()
	defer a.mu.Unlock()
	return a.connectionStatus
}

// ReadLivePIDs reads the given PID hex strings and returns a map of name → value.
func (a *App) ReadLivePIDs(pids []string) map[string]interface{} {
	a.mu.Lock()
	client := a.obdClient
	a.mu.Unlock()

	result := make(map[string]interface{})
	if client == nil {
		return result
	}

	for _, pidHex := range pids {
		reading, err := client.ReadPIDByName(pidHex)
		if err != nil {
			a.logger.Debug("PID read error", zap.String("pid", pidHex), zap.Error(err))
			continue
		}
		result[reading.Name] = reading.Value
	}
	return result
}

// StartLiveData begins streaming live PID data every 500ms via Wails events.
func (a *App) StartLiveData(pids []string) error {
	a.mu.Lock()
	svc := a.liveDataService
	a.mu.Unlock()

	if svc == nil {
		return fmt.Errorf("not connected")
	}

	svc.Start(pids, func(data map[string]interface{}) {
		runtime.EventsEmit(a.ctx, "live-data", data)
	})
	return nil
}

// StopLiveData stops the live data streaming goroutine.
func (a *App) StopLiveData() {
	a.mu.Lock()
	svc := a.liveDataService
	a.mu.Unlock()

	if svc != nil {
		svc.Stop()
	}
}

// ReadDTCs returns stored, pending, and permanent DTCs.
func (a *App) ReadDTCs() []models.DTC {
	a.mu.Lock()
	svc := a.diagService
	a.mu.Unlock()

	if svc == nil {
		return []models.DTC{}
	}

	dtcs, err := svc.ReadAllDTCs()
	if err != nil {
		// Keep whatever was read; only the failed modes are missing.
		a.logger.Error("ReadDTCs incomplete", zap.Error(err))
	}
	if dtcs == nil {
		dtcs = []models.DTC{}
	}
	return dtcs
}

// ReadFreezeFrame returns the snapshot of engine data stored when a fault code
// set. Readings that could be read are returned even if some failed; an error
// comes back only when the snapshot couldn't be read at all.
func (a *App) ReadFreezeFrame() (models.FreezeFrame, error) {
	a.mu.Lock()
	svc := a.diagService
	a.mu.Unlock()

	empty := models.FreezeFrame{Readings: []models.PIDReading{}}
	if svc == nil {
		return empty, fmt.Errorf("not connected")
	}

	ff, err := svc.ReadFreezeFrame()
	if err != nil {
		a.logger.Error("ReadFreezeFrame incomplete", zap.Error(err))
		if ff.DTC == "" {
			return empty, err
		}
	}
	if ff.Readings == nil {
		ff.Readings = []models.PIDReading{}
	}
	return ff, nil
}

// ClearDTCs sends Mode 04 to clear stored DTCs.
func (a *App) ClearDTCs() error {
	a.mu.Lock()
	svc := a.diagService
	a.mu.Unlock()

	if svc == nil {
		return fmt.Errorf("not connected")
	}
	return svc.ClearDTCs()
}

// ReadVIN reads the vehicle VIN via OBD Mode 09 PID 02.
func (a *App) ReadVIN() string {
	a.mu.Lock()
	client := a.obdClient
	a.mu.Unlock()

	if client == nil {
		return ""
	}

	vin, err := client.ReadVIN()
	if err != nil {
		a.logger.Error("ReadVIN failed", zap.Error(err))
		return ""
	}
	return vin
}
