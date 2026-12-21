package obd

import (
	"encoding/binary"
	"errors"
	"fmt"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/cardiag/cardiag/internal/models"
)

// Requester sends one OBD request and returns the adapter's raw reply.
// *elm327.Manager implements it.
type Requester interface {
	SendOBD(cmd string) (string, error)
}

// attempts is how many times a read request is sent before giving up. Cheap
// ELM327 clones (especially over WiFi) now and then drop a reply or answer
// NO DATA to a request the ECU normally answers; one retry recovers these.
const attempts = 2

// retryDelay is the pause before a retry. A var so tests can zero it.
var retryDelay = 50 * time.Millisecond

// supportedReload is how long to wait before asking again for the supported-PID
// bitmap after the vehicle didn't answer (e.g. the ignition was off).
const supportedReload = 10 * time.Second

// Client wraps an ELM327 Manager and provides high-level OBD operations.
type Client struct {
	mgr Requester

	mu           sync.Mutex
	supported    map[uint8]bool // Mode 01 PIDs the vehicle reports; nil = not known yet
	supportedMax uint8          // highest PID the bitmap covers; above it support is unknown
	supportedAt  time.Time      // last attempt to load the bitmap
}

// NewClient creates a new OBD client.
func NewClient(mgr Requester) *Client {
	return &Client{mgr: mgr}
}

// query sends cmd until valid(reply) holds, at most `attempts` times.
func (c *Client) query(cmd string, valid func(string) bool) (string, error) {
	var resp string
	var err error
	for i := 0; i < attempts; i++ {
		if i > 0 {
			time.Sleep(retryDelay)
		}
		resp, err = c.mgr.SendOBD(cmd)
		if err == nil && valid(resp) {
			return resp, nil
		}
	}
	if err != nil {
		return resp, err
	}
	return resp, fmt.Errorf("%s: no valid reply after %d attempts: %q", cmd, attempts, strings.TrimSpace(resp))
}

// ReadPID reads a Mode 01 PID and returns a PIDReading.
func (c *Client) ReadPID(pid uint8) (models.PIDReading, error) {
	def, ok := LookupPID(pid)
	if !ok {
		return models.PIDReading{}, fmt.Errorf("unknown PID 0x%02X", pid)
	}
	if !c.isSupported(pid) {
		return models.PIDReading{}, fmt.Errorf("PID 0x%02X not supported by this vehicle", pid)
	}

	var data []byte
	_, err := c.query(fmt.Sprintf("01%02X", pid), func(r string) bool {
		d, e := extractDataBytes(r, 0x41, pid)
		data = d
		return e == nil
	})
	if err != nil {
		return models.PIDReading{}, err
	}

	return reading(def, data), nil
}

// reading decodes data for def.
func reading(def PIDDef, data []byte) models.PIDReading {
	r := models.PIDReading{
		PID:       def.PID,
		Name:      def.Name,
		Value:     def.Decode(data),
		Unit:      def.Unit,
		RawBytes:  data,
		Timestamp: time.Now(),
	}
	if def.Describe != nil {
		r.Text = def.Describe(data)
	}
	return r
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

// isSupported reports whether the vehicle lists pid in its supported-PID
// bitmaps (0100, 0120, ...). When that isn't known, it answers true so the
// request is still tried.
func (c *Client) isSupported(pid uint8) bool {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.supported == nil && time.Since(c.supportedAt) >= supportedReload {
		c.supportedAt = time.Now()
		c.supported, c.supportedMax = c.loadSupported()
	}
	if c.supported == nil || pid > c.supportedMax {
		return true
	}
	return c.supported[pid]
}

// loadSupported reads the Mode 01 supported-PID bitmaps (0100, 0120, ...).
func (c *Client) loadSupported() (map[uint8]bool, uint8) {
	return readBitmaps(func(base uint8) ([]byte, error) {
		var data []byte
		_, err := c.query(fmt.Sprintf("01%02X", base), func(r string) bool {
			d, e := extractDataBytes(r, 0x41, base)
			data = d
			return e == nil && len(d) >= 4
		})
		return data, err
	})
}

// readBitmaps reads supported-PID bitmaps with read, which returns the data
// bytes for bitmap PID base (0x00, 0x20, ...). It returns the PIDs found and
// the highest PID the bitmaps cover (nil, 0 when the first bitmap got no answer).
func readBitmaps(read func(base uint8) ([]byte, error)) (map[uint8]bool, uint8) {
	var m map[uint8]bool
	for base := 0x00; base <= 0xC0; base += 0x20 {
		data, err := read(uint8(base))
		if err != nil {
			return m, uint8(base) // PIDs up to base are known; above is unknown
		}
		if m == nil {
			m = map[uint8]bool{}
		}
		bits := binary.BigEndian.Uint32(data[:4])
		for i := 0; i < 32; i++ {
			if bits&(1<<(31-i)) != 0 {
				m[uint8(base+i+1)] = true
			}
		}
		if !m[uint8(base+0x20)] { // next range not supported: the map is complete
			return m, 0xFF
		}
	}
	return m, 0xFF
}

// ReadStoredDTCs reads Mode 03 (stored DTCs).
func (c *Client) ReadStoredDTCs() ([]models.DTC, error) {
	return c.readDTCs("03", 0x43, models.DTCStatusStored)
}

// ReadPendingDTCs reads Mode 07 (pending DTCs).
func (c *Client) ReadPendingDTCs() ([]models.DTC, error) {
	return c.readDTCs("07", 0x47, models.DTCStatusPending)
}

// ReadPermanentDTCs reads Mode 0A (permanent DTCs).
func (c *Client) ReadPermanentDTCs() ([]models.DTC, error) {
	return c.readDTCs("0A", 0x4A, models.DTCStatusPermanent)
}

// readDTCs sends a DTC request, retrying when no ECU answered. A car with no
// codes still answers (e.g. "43 00" on CAN), so a reply without the service
// byte means the reply was lost, not that the list is empty.
func (c *Client) readDTCs(mode string, svc byte, status models.DTCStatus) ([]models.DTC, error) {
	resp, err := c.query(mode, func(r string) bool { return hasService(r, svc) })
	if err != nil {
		return nil, err
	}
	return ParseDTCResponse(resp, status), nil
}

// freezeFrameNo is the freeze frame that generic OBD-II reads. Engine computers
// that keep more than one snapshot expose only this one through mode 02.
const freezeFrameNo = 0x00

// ReadFreezeFrame reads the freeze frame (mode 02): the code that triggered the
// snapshot, then every PID stored in it that this package can decode. When no
// snapshot is stored it returns an empty FreezeFrame and no error. Readings
// that fail are left out and reported in the error alongside the rest.
func (c *Client) ReadFreezeFrame() (models.FreezeFrame, error) {
	ff := models.FreezeFrame{Readings: []models.PIDReading{}}

	// PID 02 holds the code that caused the snapshot; 00 00 means none stored.
	dtc, err := c.readFreeze(0x02, 2)
	if err != nil {
		return ff, fmt.Errorf("freeze frame DTC: %w", err)
	}
	if dtc[0] == 0 && dtc[1] == 0 {
		return ff, nil
	}
	ff.DTC = ParseDTCBytes(dtc[0], dtc[1]).Code

	supported, covered := readBitmaps(func(base uint8) ([]byte, error) {
		return c.readFreeze(base, 4)
	})
	pids := make([]int, 0, len(pidDefs))
	for pid := range pidDefs {
		pids = append(pids, int(pid))
	}
	sort.Ints(pids)

	var errs []error
	for _, p := range pids {
		pid := uint8(p)
		if supported != nil && pid <= covered && !supported[pid] {
			continue // the vehicle didn't store it
		}
		data, err := c.readFreeze(pid, 1)
		if err != nil {
			errs = append(errs, err)
			continue
		}
		ff.Readings = append(ff.Readings, reading(pidDefs[pid], data))
	}
	return ff, errors.Join(errs...)
}

// readFreeze reads pid from the freeze frame, retrying until the reply holds
// at least need data bytes.
func (c *Client) readFreeze(pid uint8, need int) ([]byte, error) {
	var data []byte
	_, err := c.query(fmt.Sprintf("02%02X%02X", pid, freezeFrameNo), func(r string) bool {
		d, e := extractFreezeBytes(r, pid, freezeFrameNo)
		data = d
		return e == nil && len(d) >= need
	})
	return data, err
}

// ClearDTCs sends Mode 04 to clear stored DTCs. It is never retried.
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
	resp, err := c.query("0902", func(r string) bool { return len(extractVIN(r)) == 17 })
	return extractVIN(resp), err
}
