package transport

import (
	"bytes"
	"fmt"
	"strings"
	"time"

	"github.com/cardiag/cardiag/internal/models"
	"go.bug.st/serial"
	"go.bug.st/serial/enumerator"
)

// knownOBDDevices maps USB VID:PID pairs to human-readable chip names.
// These are the most common ELM327 clone USB-serial bridge chips.
var knownOBDDevices = map[string]string{
	"10C4:EA60": "CP210x (ELM327 clone)",
	"1A86:7523": "CH340 (ELM327 clone)",
	"0403:6001": "FTDI FT232 (ELM327 clone)",
	"0403:6015": "FTDI FT230X",
	"067B:2303": "PL2303 (ELM327 clone)",
	"067B:23A3": "PL2303 GC",
	"0403:6014": "FTDI FT232H",
}

// SerialAdapter wraps go.bug.st/serial into the Adapter interface.
type SerialAdapter struct {
	port     string
	baudRate int
	timeout  time.Duration
	sp       serial.Port
}

// NewSerialAdapter creates a new serial adapter and opens the port.
func NewSerialAdapter(port string, baudRate int) (*SerialAdapter, error) {
	a := &SerialAdapter{
		port:     port,
		baudRate: baudRate,
		timeout:  2 * time.Second,
	}
	if err := a.Open(); err != nil {
		return nil, err
	}
	return a, nil
}

func (a *SerialAdapter) Open() error {
	mode := &serial.Mode{
		BaudRate: a.baudRate,
		DataBits: 8,
		Parity:   serial.NoParity,
		StopBits: serial.OneStopBit,
	}
	sp, err := serial.Open(a.port, mode)
	if err != nil {
		return fmt.Errorf("serial open %s: %w", a.port, err)
	}
	if err := sp.SetReadTimeout(a.timeout); err != nil {
		_ = sp.Close()
		return err
	}
	a.sp = sp
	return nil
}

func (a *SerialAdapter) Close() error {
	if a.sp != nil {
		return a.sp.Close()
	}
	return nil
}

func (a *SerialAdapter) Send(data []byte) error {
	_, err := a.sp.Write(data)
	return err
}

// Receive reads bytes until the ELM327 prompt character '>' is seen.
func (a *SerialAdapter) Receive() ([]byte, error) {
	var buf bytes.Buffer
	single := make([]byte, 1)
	deadline := time.Now().Add(a.timeout)

	for time.Now().Before(deadline) {
		n, err := a.sp.Read(single)
		if n > 0 {
			buf.WriteByte(single[0])
			if single[0] == '>' {
				break
			}
		}
		if err != nil {
			break
		}
	}
	return buf.Bytes(), nil
}

func (a *SerialAdapter) SetTimeout(d time.Duration) {
	a.timeout = d
	if a.sp != nil {
		_ = a.sp.SetReadTimeout(d)
	}
}

// ScanAdapters enumerates serial ports and identifies known OBD adapters by VID/PID.
func ScanAdapters() ([]models.AdapterInfo, error) {
	ports, err := enumerator.GetDetailedPortsList()
	if err != nil {
		return nil, fmt.Errorf("enumerate ports: %w", err)
	}

	var adapters []models.AdapterInfo
	for _, p := range ports {
		info := models.AdapterInfo{
			Port: p.Name,
		}

		if p.IsUSB {
			vid := strings.ToUpper(p.VID)
			pid := strings.ToUpper(p.PID)
			info.VID = vid
			info.PID = pid
			key := fmt.Sprintf("%s:%s", vid, pid)
			if chipName, ok := knownOBDDevices[key]; ok {
				info.Name = chipName
				info.IsKnownOBD = true
			} else {
				info.Name = fmt.Sprintf("USB Serial (%s:%s)", vid, pid)
				info.IsKnownOBD = false
			}
		} else {
			info.Name = p.Name
		}

		adapters = append(adapters, info)
	}

	if adapters == nil {
		adapters = []models.AdapterInfo{}
	}
	return adapters, nil
}
