package obd

import (
	"reflect"
	"strings"
	"testing"
)

// flakyECU answers each command from a scripted queue; an empty queue (or a
// command never scripted) answers NO DATA, like an ECU that ignores it.
type flakyECU struct {
	replies map[string][]string
	sent    []string
}

func (f *flakyECU) SendOBD(cmd string) (string, error) {
	f.sent = append(f.sent, cmd)
	q := f.replies[cmd]
	if len(q) == 0 {
		return "NO DATA\r\r>", nil
	}
	f.replies[cmd] = q[1:]
	return q[0], nil
}

func (f *flakyECU) count(cmd string) int {
	n := 0
	for _, s := range f.sent {
		if s == cmd {
			n++
		}
	}
	return n
}

func newFlaky(replies map[string][]string) (*Client, *flakyECU) {
	retryDelay = 0
	f := &flakyECU{replies: replies}
	return NewClient(f), f
}

const noData = "NO DATA\r\r>"

func TestDTCReadRetriesDroppedReply(t *testing.T) {
	c, f := newFlaky(map[string][]string{"03": {noData, corollaMode03}})
	dtcs, err := c.ReadStoredDTCs()
	if err != nil {
		t.Fatal(err)
	}
	want := []string{"P0031", "P0037", "P0102", "P0113", "P0500"}
	if got := codes(dtcs); !reflect.DeepEqual(got, want) {
		t.Fatalf("got %v, want %v", got, want)
	}
	if f.count("03") != 2 {
		t.Fatalf("sent 03 %d times, want 2", f.count("03"))
	}
}

func TestDTCReadNoCodesIsNotRetried(t *testing.T) {
	c, f := newFlaky(map[string][]string{"07": {"7E8 02 47 00 \r\r>"}})
	dtcs, err := c.ReadPendingDTCs()
	if err != nil || len(dtcs) != 0 {
		t.Fatalf("got %v, %v; want no codes, no error", dtcs, err)
	}
	if f.count("07") != 1 {
		t.Fatalf("sent 07 %d times, want 1", f.count("07"))
	}
}

func TestDTCReadFailsAfterRetries(t *testing.T) {
	c, f := newFlaky(map[string][]string{})
	if _, err := c.ReadPermanentDTCs(); err == nil || !strings.Contains(err.Error(), "NO DATA") {
		t.Fatalf("err = %v, want a NO DATA error", err)
	}
	if f.count("0A") != attempts {
		t.Fatalf("sent 0A %d times, want %d", f.count("0A"), attempts)
	}
}

func TestReadPIDUsesSupportBitmapAndRetries(t *testing.T) {
	c, f := newFlaky(map[string][]string{
		"0100": {noData, corolla0100}, // bitmap itself needs a retry
		// "0120" left unscripted: no answer, so PIDs above 0x20 are "unknown"
		"010C": {noData, "7E8 04 41 0C 0E EC 00 00 00 \r\r>"},
	})

	r, err := c.ReadPID(0x0C)
	if err != nil || r.Value != 955 {
		t.Fatalf("rpm = %v, %v; want 955", r.Value, err)
	}
	if f.count("010C") != 2 {
		t.Fatalf("sent 010C %d times, want 2", f.count("010C"))
	}

	// MAP (0x0B) is absent from the Corolla's 0100 bitmap: no request is sent.
	if _, err := c.ReadPID(0x0B); err == nil || !strings.Contains(err.Error(), "not supported") {
		t.Fatalf("err = %v, want not supported", err)
	}
	if f.count("010B") != 0 {
		t.Fatalf("sent 010B %d times, want 0", f.count("010B"))
	}

	// Fuel level (0x2F) lies above the known range: still tried (and retried).
	if _, err := c.ReadPID(0x2F); err == nil {
		t.Fatal("want an error for unanswered 012F")
	}
	if f.count("012F") != attempts {
		t.Fatalf("sent 012F %d times, want %d", f.count("012F"), attempts)
	}

	// The bitmap is loaded once, not per reading.
	if f.count("0100") != 2 || f.count("0120") != attempts {
		t.Fatalf("bitmap requests: 0100=%d 0120=%d", f.count("0100"), f.count("0120"))
	}
}

func TestReadPIDWithoutBitmapStillWorks(t *testing.T) {
	// Some adapters/ECUs never answer 0100; readings must still be attempted.
	c, _ := newFlaky(map[string][]string{"0105": {"7E8 03 41 05 89 00 00 00 00 \r\r>"}})
	r, err := c.ReadPID(0x05)
	if err != nil || r.Value != 97 {
		t.Fatalf("coolant = %v, %v; want 97", r.Value, err)
	}
}

func TestReadVINRetriesTruncatedReply(t *testing.T) {
	truncated := "7E8 10 14 49 02 01 31 4D 38 \r7E8 21 47 44 4D 39 41 58 4B \r\r>"
	c, f := newFlaky(map[string][]string{"0902": {truncated, corollaVIN}})
	vin, err := c.ReadVIN()
	if err != nil || vin != "1M8GDM9AXKP042788" {
		t.Fatalf("vin = %q, %v", vin, err)
	}
	if f.count("0902") != 2 {
		t.Fatalf("sent 0902 %d times, want 2", f.count("0902"))
	}
}

func TestClearDTCsIsNeverRetried(t *testing.T) {
	c, f := newFlaky(map[string][]string{})
	_ = c.ClearDTCs()
	if f.count("04") != 1 {
		t.Fatalf("sent 04 %d times, want 1", f.count("04"))
	}
}
