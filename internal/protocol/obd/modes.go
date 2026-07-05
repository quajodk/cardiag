package obd

import (
	"fmt"
	"strconv"
	"strings"
	"time"
	"unicode"

	"github.com/cardiag/cardiag/internal/elm327"
	"github.com/cardiag/cardiag/internal/models"
)

// Client wraps an ELM327 Manager and provides high-level OBD operations.
type Client struct {
	mgr *elm327.Manager
}

// NewClient creates a new OBD client.
func NewClient(mgr *elm327.Manager) *Client {
	return &Client{mgr: mgr}
}

// ReadPID reads a Mode 01 PID and returns a PIDReading.
func (c *Client) ReadPID(pid uint8) (models.PIDReading, error) {
	def, ok := LookupPID(pid)
	if !ok {
		return models.PIDReading{}, fmt.Errorf("unknown PID 0x%02X", pid)
	}

	cmd := fmt.Sprintf("01%02X", pid)
	resp, err := c.mgr.SendOBD(cmd)
	if err != nil {
		return models.PIDReading{}, err
	}

	data, err := extractDataBytes(resp, 0x41, pid)
	if err != nil {
		return models.PIDReading{}, err
	}

	value := def.Decode(data)
	return models.PIDReading{
		PID:       pid,
		Name:      def.Name,
		Value:     value,
		Unit:      def.Unit,
		RawBytes:  data,
		Timestamp: time.Now(),
	}, nil
}

// ReadPIDByName reads a PID specified by its hex string name (e.g. "0C" for RPM).
func (c *Client) ReadPIDByName(hexPID string) (models.PIDReading, error) {
	hexPID = strings.TrimSpace(strings.ToUpper(hexPID))
	v, err := strconv.ParseUint(hexPID, 16, 8)
	if err != nil {
		return models.PIDReading{}, fmt.Errorf("invalid PID hex %q: %w", hexPID, err)
	}
	return c.ReadPID(uint8(v))
}

// ReadStoredDTCs reads Mode 03 (stored DTCs).
func (c *Client) ReadStoredDTCs() ([]models.DTC, error) {
	resp, err := c.mgr.SendOBD("03")
	if err != nil {
		return nil, err
	}
	return ParseDTCResponse(resp, models.DTCStatusStored), nil
}

// ReadPendingDTCs reads Mode 07 (pending DTCs).
func (c *Client) ReadPendingDTCs() ([]models.DTC, error) {
	resp, err := c.mgr.SendOBD("07")
	if err != nil {
		return nil, err
	}
	return ParseDTCResponse(resp, models.DTCStatusPending), nil
}

// ReadPermanentDTCs reads Mode 0A (permanent DTCs).
func (c *Client) ReadPermanentDTCs() ([]models.DTC, error) {
	resp, err := c.mgr.SendOBD("0A")
	if err != nil {
		return nil, err
	}
	return ParseDTCResponse(resp, models.DTCStatusPermanent), nil
}

// ClearDTCs sends Mode 04 to clear stored DTCs.
func (c *Client) ClearDTCs() error {
	resp, err := c.mgr.SendOBD("04")
	if err != nil {
		return err
	}
	if strings.Contains(resp, "44") || strings.Contains(resp, "OK") {
		return nil
	}
	if strings.Contains(strings.ToUpper(resp), "NO DATA") ||
		strings.Contains(strings.ToUpper(resp), "ERROR") {
		return fmt.Errorf("clear DTCs failed: %s", strings.TrimSpace(resp))
	}
	return nil
}

// ReadVIN reads the VIN via Mode 09 PID 02 and reassembles multi-frame response.
func (c *Client) ReadVIN() (string, error) {
	resp, err := c.mgr.SendOBD("0902")
	if err != nil {
		return "", err
	}
	return extractVIN(resp), nil
}

// ─── Response parsing helpers ─────────────────────────────────────────────────

// extractDataBytes parses an ELM327 response and returns the data bytes
// that follow the service response byte and PID echo.
//
// Example response line: "7E8 04 41 0C 1A F8"
// serviceResp = 0x41, pid = 0x0C → returns [0x1A, 0xF8]
func extractDataBytes(response string, serviceResp, pid uint8) ([]byte, error) {
	lines := splitLines(response)
	for _, line := range lines {
		hexBytes := parseHexLine(line)
		for i, b := range hexBytes {
			if b == serviceResp && i+1 < len(hexBytes) && hexBytes[i+1] == pid {
				return hexBytes[i+2:], nil
			}
		}
	}
	return nil, fmt.Errorf("no valid response for PID 0x%02X in: %q", pid, response)
}

// extractVIN reassembles VIN bytes from multi-frame Mode 09 response.
// ELM327 returns something like:
//
//	010\r
//	0: 49 02 01 31 47 31
//	1: 4A 43 35 34 34 34
//	2: 52 37 32 35 32 33
func extractVIN(response string) string {
	lines := splitLines(response)
	var vinBytes []byte
	inData := false

	for _, line := range lines {
		hexBytes := parseHexLine(line)
		// Look for the 0x49 0x02 marker (Mode 09 PID 02 response)
		for i, b := range hexBytes {
			if b == 0x49 && i+1 < len(hexBytes) && hexBytes[i+1] == 0x02 {
				// Skip 0x49 0x02 and optionally the message count byte
				start := i + 2
				if start < len(hexBytes) && hexBytes[start] == 0x01 {
					start++
				}
				vinBytes = append(vinBytes, hexBytes[start:]...)
				inData = true
				break
			}
		}
		if inData && len(hexBytes) > 0 && !containsServiceByte(hexBytes, 0x49) {
			// Continuation frames — strip the frame index prefix if present
			vinBytes = append(vinBytes, hexBytes...)
		}
	}

	// Filter to printable ASCII
	var vin strings.Builder
	for _, b := range vinBytes {
		if b >= 0x20 && b <= 0x7E && unicode.IsPrint(rune(b)) {
			vin.WriteByte(b)
		}
	}
	result := vin.String()
	if len(result) > 17 {
		result = result[:17]
	}
	return result
}

func containsServiceByte(data []byte, b byte) bool {
	for _, v := range data {
		if v == b {
			return true
		}
	}
	return false
}

// splitLines splits the ELM327 response into individual non-empty lines.
func splitLines(response string) []string {
	raw := strings.Split(response, "\r")
	var out []string
	for _, l := range raw {
		l = strings.TrimSpace(l)
		if l == "" || l == ">" {
			continue
		}
		out = append(out, l)
	}
	return out
}

// parseHexLine parses a line of space-separated hex bytes, skipping non-hex tokens
// (like "7E8" CAN headers or frame indices like "0:").
func parseHexLine(line string) []byte {
	fields := strings.Fields(line)
	var out []byte
	for _, f := range fields {
		// Strip trailing colons (frame index markers like "0:")
		f = strings.TrimSuffix(f, ":")
		if len(f) == 0 || len(f) > 2 {
			continue
		}
		v, err := strconv.ParseUint(f, 16, 8)
		if err != nil {
			continue
		}
		out = append(out, byte(v))
	}
	return out
}
