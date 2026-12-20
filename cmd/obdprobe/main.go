// Command obdprobe runs CarDiag's connect → DTC → live-data path without the UI,
// printing raw adapter replies. Useful for checking a new adapter on the bench.
//
//	go run ./cmd/obdprobe -port tcp://192.168.0.10:35000
//	go run ./cmd/obdprobe -port /dev/cu.usbserial-0001 -baud 38400
package main

import (
	"flag"
	"fmt"
	"net"
	"os"
	"strings"
	"time"

	"github.com/cardiag/cardiag/internal/database"
	"github.com/cardiag/cardiag/internal/elm327"
	"github.com/cardiag/cardiag/internal/protocol/obd"
	"github.com/cardiag/cardiag/internal/services"
	"github.com/cardiag/cardiag/internal/transport"
	"go.uber.org/zap"
)

func main() {
	port := flag.String("port", "tcp://192.168.0.10:35000", "adapter: tcp://host:port or a serial device")
	baud := flag.Int("baud", 38400, "serial baud rate")
	samples := flag.Int("samples", 3, "live-data passes to read")
	scan := flag.Bool("scan", false, "first run the app's WiFi discovery (opens and closes an extra connection)")
	dial := flag.String("dial", "", "only open a TCP connection to host:port and report (checks macOS Local Network access)")
	flag.Parse()

	if *dial != "" {
		conn, err := net.DialTimeout("tcp", *dial, 5*time.Second)
		if err != nil {
			fail("dial "+*dial, err)
		}
		_ = conn.Close()
		fmt.Printf("== dial %s: ok\n", *dial)
		return
	}

	if *scan {
		// Same discovery the app's Rescan button runs for WiFi adapters.
		fmt.Printf("== WiFi scan (app Rescan): %+v\n", transport.ScanWiFiAdapters())
	}

	var ad transport.Adapter
	var err error
	if addr, ok := transport.ParseTCPPort(*port); ok {
		ad, err = transport.NewTCPAdapter(addr)
	} else {
		ad, err = transport.NewSerialAdapter(*port, *baud)
	}
	if err != nil {
		fail("open adapter", err)
	}
	fmt.Printf("== opened %s\n", *port)

	// Raw handshake before the app's init sequence, to see exactly what the adapter says.
	for _, cmd := range []string{"\r", "ATI\r"} {
		_ = ad.Send([]byte(cmd))
		r, _ := ad.Receive()
		fmt.Printf("== raw %q -> %q\n", cmd, r)
	}

	mgr := elm327.NewManager(ad, zap.NewNop())
	defer mgr.Close()
	if err := mgr.Init(); err != nil {
		fail("ELM327 init", err)
	}
	fmt.Printf("== firmware (ATI): %q\n", mgr.FirmwareVersion())

	// 0100 forces the ELM327 to search for the vehicle's protocol.
	raw, err := mgr.SendOBD("0100")
	fmt.Printf("== 0100 (supported PIDs) raw: %q err=%v\n", raw, err)
	proto, _ := mgr.DetectProtocol()
	fmt.Printf("== protocol (ATDP): %q\n", proto)
	if !strings.Contains(strings.ReplaceAll(raw, " ", ""), "4100") {
		fmt.Println("!! the car's ECU did not answer 0100 — is the ignition ON? Skipping DTC and live reads.")
		return
	}

	counter := &countingRequester{r: mgr}
	client := obd.NewClient(counter)

	rawVIN, _ := mgr.SendOBD("0902")
	fmt.Printf("== 0902 (VIN) raw: %q\n", rawVIN)
	vin, err := client.ReadVIN()
	fmt.Printf("== VIN: %q err=%v\n", vin, err)

	for _, mode := range []string{"03", "07", "0A"} {
		r, err := mgr.SendOBD(mode)
		fmt.Printf("== mode %s raw: %q err=%v\n", mode, r, err)
	}

	dtcDB, err := database.NewDTCDB()
	if err != nil {
		fmt.Printf("   (DTC description DB unavailable: %v)\n", err)
	}
	diag := services.NewDiagService(client, dtcDB)
	dtcs, err := diag.ReadAllDTCs()
	if err != nil {
		fmt.Printf("== DTC read error: %v\n", err)
	}
	fmt.Printf("== DTCs found: %d\n", len(dtcs))
	for _, d := range dtcs {
		fmt.Printf("   %s [%s] %s\n", d.Code, d.Status, d.Description)
	}

	for _, cmd := range []string{"020200", "020000"} {
		r, err := mgr.SendOBD(cmd)
		fmt.Printf("== freeze %s raw: %q err=%v\n", cmd, r, err)
	}
	ff, err := diag.ReadFreezeFrame()
	if err != nil {
		fmt.Printf("== freeze frame read error: %v\n", err)
	}
	fmt.Printf("== freeze frame: DTC=%q %s, %d readings\n", ff.DTC, ff.Description, len(ff.Readings))
	for _, r := range ff.Readings {
		if r.Text != "" {
			fmt.Printf("   %-20s %s\n", r.Name, r.Text)
			continue
		}
		fmt.Printf("   %-20s %.2f %s\n", r.Name, r.Value, r.Unit)
	}

	pids := []string{"0C", "0D", "05", "0F", "11", "04", "0B", "10", "2F", "42"}
	for i := 0; i < *samples; i++ {
		var parts []string
		for _, p := range pids {
			r, err := client.ReadPIDByName(p)
			if err != nil {
				parts = append(parts, fmt.Sprintf("%s=n/a", p))
				continue
			}
			parts = append(parts, fmt.Sprintf("%s=%.1f%s", r.Name, r.Value, r.Unit))
		}
		fmt.Printf("== live #%d: %s\n", i+1, strings.Join(parts, "  "))
		time.Sleep(300 * time.Millisecond)
	}
	fmt.Printf("== client requests: %d, NO DATA/empty replies: %d %v\n", counter.sent, len(counter.dropped), counter.dropped)
}

// countingRequester counts requests and dropped replies so the retry rate shows.
type countingRequester struct {
	r       obd.Requester
	sent    int
	dropped []string
}

func (c *countingRequester) SendOBD(cmd string) (string, error) {
	c.sent++
	resp, err := c.r.SendOBD(cmd)
	t := strings.TrimSpace(strings.TrimRight(resp, ">"))
	if err != nil || t == "" || strings.Contains(t, "NO DATA") {
		c.dropped = append(c.dropped, cmd)
	}
	return resp, err
}

func fail(what string, err error) {
	fmt.Fprintf(os.Stderr, "!! %s: %v\n", what, err)
	os.Exit(1)
}
