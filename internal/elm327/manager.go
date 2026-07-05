package elm327

import (
	"fmt"
	"strings"
	"sync"
	"time"

	"github.com/cardiag/cardiag/internal/transport"
	"go.uber.org/zap"
)

// Manager wraps a transport.Adapter and provides ELM327 AT command semantics.
type Manager struct {
	adapter     transport.Adapter
	mu          sync.Mutex
	firmwareVer string
	protocol    string
	logger      *zap.Logger
}

// NewManager creates a Manager around the given adapter.
func NewManager(adapter transport.Adapter, logger *zap.Logger) *Manager {
	return &Manager{
		adapter: adapter,
		logger:  logger,
	}
}

// Init runs the ELM327 initialization sequence.
func (m *Manager) Init() error {
	m.mu.Lock()
	defer m.mu.Unlock()

	// Reset — ELM327 may take up to 1 second to respond.
	if err := m.sendRaw(CmdReset); err != nil {
		return fmt.Errorf("ATZ: %w", err)
	}
	time.Sleep(1200 * time.Millisecond)
	// Drain any leftover reset banner.
	_, _ = m.adapter.Receive()

	sequence := []struct {
		cmd  string
		desc string
	}{
		{CmdEchoOff, "ATE0"},
		{CmdLineFeedsOff, "ATL0"},
		{CmdHeadersOn, "ATH1"},
		{CmdAllowLong, "ATAL"},
		{CmdAutoProtocol, "ATSP0"},
		{CmdAdaptiveTiming, "ATAT1"},
	}

	for _, s := range sequence {
		resp, err := m.sendAndReceive(s.cmd)
		if err != nil {
			return fmt.Errorf("%s: %w", s.desc, err)
		}
		m.logger.Debug("init", zap.String("cmd", s.desc), zap.String("resp", resp))
	}

	// Get firmware version.
	ver, err := m.sendAndReceive(CmdGetVersion)
	if err == nil {
		m.firmwareVer = cleanResponse(ver)
	}

	return nil
}

// DetectProtocol sends ATDP and returns the protocol string.
func (m *Manager) DetectProtocol() (string, error) {
	m.mu.Lock()
	defer m.mu.Unlock()

	resp, err := m.sendAndReceive(CmdGetProtocol)
	if err != nil {
		return "", err
	}
	proto := cleanResponse(resp)
	m.protocol = proto
	return proto, nil
}

// SendOBD sends an OBD command (e.g. "010C") and returns the raw response bytes
// after stripping the ELM327 prompt and echo.
func (m *Manager) SendOBD(cmd string) (string, error) {
	m.mu.Lock()
	defer m.mu.Unlock()

	return m.sendAndReceive(cmd + "\r")
}

// FirmwareVersion returns the ATI version string.
func (m *Manager) FirmwareVersion() string {
	return m.firmwareVer
}

// Close closes the underlying adapter.
func (m *Manager) Close() error {
	m.mu.Lock()
	defer m.mu.Unlock()
	return m.adapter.Close()
}

// ─── internal helpers ─────────────────────────────────────────────────────────

func (m *Manager) sendRaw(cmd string) error {
	return m.adapter.Send([]byte(cmd))
}

func (m *Manager) sendAndReceive(cmd string) (string, error) {
	if err := m.adapter.Send([]byte(cmd)); err != nil {
		return "", fmt.Errorf("send: %w", err)
	}
	raw, err := m.adapter.Receive()
	if err != nil {
		return "", fmt.Errorf("receive: %w", err)
	}
	return string(raw), nil
}

// cleanResponse strips prompt chars, whitespace, and echo.
func cleanResponse(s string) string {
	s = strings.ReplaceAll(s, "\r", " ")
	s = strings.ReplaceAll(s, "\n", " ")
	s = strings.ReplaceAll(s, ">", "")
	return strings.TrimSpace(s)
}
