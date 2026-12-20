package obd

import (
	"math"
	"strings"
	"testing"

	"github.com/cardiag/cardiag/internal/models"
)

// Mode 02 replies in the Corolla's format (CAN 11/500, headers on). These are
// built by hand, not captured: the reply is 42 <PID> <frame> <data>.
//
// The bitmap marks PIDs 02–07, 0C, 0D, 0F, 10 and 11 as stored, and not 20, so
// nothing above 0x20 is stored either.
var freezeReplies = map[string][]string{
	"020200": {"7E8 05 42 02 00 01 13 00 00 \r\r>"},                                // P0113 caused it
	"020000": {"7E8 07 42 00 00 7E 1B 80 00 \r\r>8 22 50 30 34 32 37 38 38 \r\r>"}, // with the clone's stale tail
	"020300": {"7E8 05 42 03 00 08 00 00 00 \r\r>"},                                // open loop: system fault
	"020400": {"7E8 04 42 04 00 4D 00 00 00 \r\r>"},
	"020500": {"7E8 04 42 05 00 87 00 00 00 \r\r>"},
	"020600": {"7E8 04 42 06 00 80 00 00 00 \r\r>"},
	"020700": {"7E8 04 42 07 00 85 00 00 00 \r\r>"},
	"020C00": {noData, "7E8 05 42 0C 00 0E EC 00 00 \r\r>"}, // dropped once
	"020D00": {"7E8 04 42 0D 00 00 00 00 00 \r\r>"},
	"020F00": {"7E8 04 42 0F 00 70 00 00 00 \r\r>"},
	"021000": {"7E8 05 42 10 00 01 2C 00 00 \r\r>"},
	"021100": {"7E8 04 42 11 00 2C 00 00 00 \r\r>"},
}

func copyReplies(m map[string][]string) map[string][]string {
	out := make(map[string][]string, len(m))
	for k, v := range m {
		out[k] = append([]string(nil), v...)
	}
	return out
}

func byName(ff models.FreezeFrame) map[string]models.PIDReading {
	out := map[string]models.PIDReading{}
	for _, r := range ff.Readings {
		out[r.Name] = r
	}
	return out
}

func TestReadFreezeFrame(t *testing.T) {
	c, f := newFlaky(copyReplies(freezeReplies))
	ff, err := c.ReadFreezeFrame()
	if err != nil {
		t.Fatal(err)
	}
	if ff.DTC != "P0113" {
		t.Fatalf("DTC = %q, want P0113", ff.DTC)
	}
	if len(ff.Readings) != 10 {
		t.Fatalf("got %d readings, want 10: %+v", len(ff.Readings), ff.Readings)
	}

	got := byName(ff)
	for name, want := range map[string]float64{
		"rpm": 955, "coolantTemp": 95, "intakeTemp": 72, "maf": 3,
		"speed": 0, "shortFuelTrim1": 0, "longFuelTrim1": 3.90625,
	} {
		if r, ok := got[name]; !ok || math.Abs(r.Value-want) > 1e-9 {
			t.Errorf("%s = %v (present %v), want %v", name, r.Value, ok, want)
		}
	}
	if s := got["fuelSystemStatus"].Text; s != "Open loop: system fault" {
		t.Errorf("fuel system = %q", s)
	}

	if f.count("020C00") != 2 {
		t.Errorf("sent 020C00 %d times, want 2 (one retry)", f.count("020C00"))
	}
	// Not in the bitmap: never asked for.
	for _, cmd := range []string{"020E00", "021F00", "024200"} {
		if f.count(cmd) != 0 {
			t.Errorf("sent %s %d times, want 0", cmd, f.count(cmd))
		}
	}
}

func TestReadFreezeFrameNoneStored(t *testing.T) {
	c, f := newFlaky(map[string][]string{"020200": {"7E8 05 42 02 00 00 00 00 00 \r\r>"}})
	ff, err := c.ReadFreezeFrame()
	if err != nil || ff.DTC != "" || len(ff.Readings) != 0 {
		t.Fatalf("got %+v, %v; want an empty frame, no error", ff, err)
	}
	if len(f.sent) != 1 {
		t.Fatalf("sent %v, want only 020200", f.sent)
	}
}

func TestReadFreezeFrameWithoutBitmap(t *testing.T) {
	// No answer to 020000: every known PID is tried, and what was read is kept.
	replies := copyReplies(freezeReplies)
	delete(replies, "020000")
	c, f := newFlaky(replies)
	ff, err := c.ReadFreezeFrame()
	if ff.DTC != "P0113" || len(ff.Readings) != 10 {
		t.Fatalf("got DTC %q with %d readings, want P0113 with 10", ff.DTC, len(ff.Readings))
	}
	if err == nil || !strings.Contains(err.Error(), "020E00") {
		t.Fatalf("err = %v, want the unanswered PIDs reported", err)
	}
	if f.count("020E00") != attempts {
		t.Fatalf("sent 020E00 %d times, want %d", f.count("020E00"), attempts)
	}
}

func TestReadFreezeFrameDTCUnanswered(t *testing.T) {
	c, _ := newFlaky(map[string][]string{})
	if _, err := c.ReadFreezeFrame(); err == nil {
		t.Fatal("want an error when 020200 gets no answer")
	}
}

func TestExtractFreezeBytes(t *testing.T) {
	d, err := extractFreezeBytes("7E8 05 42 0C 00 0E EC 00 00 \r\r>", 0x0C, 0)
	if err != nil || len(d) < 2 || d[0] != 0x0E || d[1] != 0xEC {
		t.Fatalf("got %X, %v", d, err)
	}
	// A reply for another frame, or a live (41) reply, is not this frame's data.
	for _, raw := range []string{"7E8 05 42 0C 01 0E EC \r\r>", "7E8 04 41 0C 0E EC \r\r>"} {
		if _, err := extractFreezeBytes(raw, 0x0C, 0); err == nil {
			t.Errorf("%q: want an error", raw)
		}
	}
}
