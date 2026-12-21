package transport

import (
	"bytes"
	"fmt"
	"net"
	"strings"
	"time"

	"github.com/cardiag/cardiag/internal/models"
)

// TCPScheme prefixes adapter "ports" that are reached over WiFi instead of a
// serial device, e.g. "tcp://192.168.0.10:35000".
const TCPScheme = "tcp://"

// wifiCandidates are the default addresses used by common WiFi ELM327 clones.
// Most (including the "WIFI_OBDII" ESP8266 boards) serve on 192.168.0.10:35000.
var wifiCandidates = []string{
	"192.168.0.10:35000",
	"192.168.0.123:35000",
}

// TCPAdapter talks to a WiFi ELM327 adapter over a raw TCP socket.
type TCPAdapter struct {
	addr    string
	timeout time.Duration
	conn    net.Conn
}

// NewTCPAdapter dials the adapter at addr ("host:port").
func NewTCPAdapter(addr string) (*TCPAdapter, error) {
	a := &TCPAdapter{addr: addr, timeout: 5 * time.Second}
	if err := a.Open(); err != nil {
		return nil, err
	}
	return a, nil
}

func (a *TCPAdapter) Open() error {
	conn, err := net.DialTimeout("tcp", a.addr, 5*time.Second)
	if err != nil {
		return fmt.Errorf("tcp dial %s: %w", a.addr, err)
	}
	a.conn = conn
	return nil
}

func (a *TCPAdapter) Close() error {
	if a.conn != nil {
		return a.conn.Close()
	}
	return nil
}

func (a *TCPAdapter) Send(data []byte) error {
	a.drain()
	_ = a.conn.SetWriteDeadline(time.Now().Add(a.timeout))
	_, err := a.conn.Write(data)
	return err
}

// Receive reads until the ELM327 prompt '>' arrives or the timeout expires.
func (a *TCPAdapter) Receive() ([]byte, error) {
	var buf bytes.Buffer
	chunk := make([]byte, 256)
	_ = a.conn.SetReadDeadline(time.Now().Add(a.timeout))
	for {
		n, err := a.conn.Read(chunk)
		if n > 0 {
			buf.Write(chunk[:n])
			if bytes.IndexByte(chunk[:n], '>') >= 0 {
				break
			}
		}
		if err != nil {
			break
		}
	}
	out := buf.Bytes()
	// Cheap WiFi clones re-send stale bytes from an earlier, longer reply after
	// the prompt. Nothing valid follows '>', so cut there.
	if i := bytes.IndexByte(out, '>'); i >= 0 {
		out = out[:i+1]
	}
	return out, nil
}

// drain discards bytes already waiting on the socket (such as a stale tail that
// arrived after the last prompt) so they can't be read as the next reply.
func (a *TCPAdapter) drain() {
	_ = a.conn.SetReadDeadline(time.Now().Add(15 * time.Millisecond))
	junk := make([]byte, 256)
	for {
		n, err := a.conn.Read(junk)
		if n == 0 || err != nil {
			return
		}
	}
}

func (a *TCPAdapter) SetTimeout(d time.Duration) { a.timeout = d }

// ParseTCPPort reports whether port names a WiFi adapter and returns its host:port.
func ParseTCPPort(port string) (string, bool) {
	if strings.HasPrefix(port, TCPScheme) {
		return strings.TrimPrefix(port, TCPScheme), true
	}
	return "", false
}

// ScanWiFiAdapters returns the default WiFi ELM327 addresses that accept a
// TCP connection. The Mac must already be joined to the adapter's network.
func ScanWiFiAdapters() []models.AdapterInfo {
	var found []models.AdapterInfo
	for _, addr := range wifiCandidates {
		conn, err := net.DialTimeout("tcp", addr, 600*time.Millisecond)
		if err != nil {
			continue
		}
		_ = conn.Close()
		found = append(found, models.AdapterInfo{
			Port:       TCPScheme + addr,
			Name:       "WiFi ELM327 (" + addr + ")",
			IsKnownOBD: true,
		})
	}
	return found
}
