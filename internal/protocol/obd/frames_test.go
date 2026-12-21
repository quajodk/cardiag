package obd

import (
	"bytes"
	"reflect"
	"testing"

	"github.com/cardiag/cardiag/internal/models"
)

// Raw replies captured from a 2015 Toyota Corolla (CAN 11/500) through a WiFi
// ELM327 v1.5 clone on 2026-12-20. Each one carries the clone's stale tail after
// the first '>' — bytes left over from the earlier, longer VIN reply.
//
// The car's real VIN has been replaced with the standard example VIN
// 1M8GDM9AXKP042788 (same frame layout), including in the stale tails.
const (
	corollaMode03 = "7E8 10 0C 43 05 00 31 00 37 \r7E8 21 01 02 01 13 05 00 00 \r\r>8 22 50 30 34 32 37 38 38 \r\r>"
	corollaMode07 = "7E8 10 0A 47 04 00 31 00 37 \r7E8 21 05 00 22 37 00 00 00 \r\r>8 22 50 30 34 32 37 38 38 \r\r>"
	corollaMode0A = "7E8 10 0A 4A 04 00 37 01 13 \r7E8 21 01 38 05 00 00 00 00 \r\r>8 22 50 30 34 32 37 38 38 \r\r>"
	corolla0100   = "SEARCHING...\r7E8 06 41 00 BE 1F A8 13 \r\r>"
	// VIN reply: one ISO-TP message over three frames; 0x21/0x22 are sequence bytes.
	corollaVIN = "7E8 10 14 49 02 01 31 4D 38 \r7E8 21 47 44 4D 39 41 58 4B \r7E8 22 50 30 34 32 37 38 38 \r\r>"
)

func codes(dtcs []models.DTC) []string {
	var out []string
	for _, d := range dtcs {
		out = append(out, d.Code)
	}
	return out
}

func TestParseDTCResponse(t *testing.T) {
	tests := []struct {
		name string
		raw  string
		want []string
	}{
		{"corolla mode 03 multi-frame", corollaMode03, []string{"P0031", "P0037", "P0102", "P0113", "P0500"}},
		{"corolla mode 07 multi-frame", corollaMode07, []string{"P0031", "P0037", "P0500", "P2237"}},
		{"corolla mode 0A multi-frame", corollaMode0A, []string{"P0037", "P0113", "P0138", "P0500"}},
		{"CAN no codes", "7E8 02 43 00 \r\r>", nil},
		{"CAN single frame, padding ignored by count", "7E8 04 43 01 01 33 00 00 00 \r\r>", []string{"P0133"}},
		{"two ECUs", "7E9 02 43 00 \r7E8 04 43 01 C1 23 00 00 00 \r\r>", []string{"U0123"}},
		{"CAN 29-bit header", "18 DA F1 10 04 43 01 01 33 00 00 00 \r\r>", []string{"P0133"}},
		{"legacy line, no count byte", "43 01 33 00 00 00 00\r\r>", []string{"P0133"}},
		{"no data", "NO DATA\r\r>", nil},
		{"lost consecutive frame is dropped", "7E8 10 0C 43 05 00 31 00 37 \r7E8 22 01 02 01 13 05 00 00 \r\r>", nil},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got := codes(ParseDTCResponse(tt.raw, models.DTCStatusStored))
			if !reflect.DeepEqual(got, tt.want) {
				t.Fatalf("got %v, want %v", got, tt.want)
			}
		})
	}
}

func TestParseDTCBytesCategory(t *testing.T) {
	tests := []struct {
		b1, b2 byte
		code   string
		cat    models.DTCCategory
	}{
		{0x01, 0x33, "P0133", models.DTCCategoryPowertrain},
		{0x12, 0x34, "P1234", models.DTCCategoryPowertrain},
		{0x22, 0x37, "P2237", models.DTCCategoryPowertrain},
		{0x41, 0x23, "C0123", models.DTCCategoryChassis},
		{0x81, 0x23, "B0123", models.DTCCategoryBody},
		{0xC1, 0x23, "U0123", models.DTCCategoryNetwork},
	}
	for _, tt := range tests {
		got := ParseDTCBytes(tt.b1, tt.b2)
		if got.Code != tt.code || got.Category != tt.cat {
			t.Errorf("%02X %02X: got %s/%s, want %s/%s", tt.b1, tt.b2, got.Code, got.Category, tt.code, tt.cat)
		}
	}
}

func TestExtractVIN(t *testing.T) {
	tests := []struct {
		name string
		raw  string
		want string
	}{
		{"corolla CAN multi-frame", corollaVIN, "1M8GDM9AXKP042788"},
		{"CAN headers off, indexed lines",
			"014\r0: 49 02 01 31 47 31\r1: 4A 43 35 34 34 34 52\r2: 37 32 35 32 33 36 37\r\r>",
			"1G1JC5444R7252367"},
		{"legacy J1850, out of order, checksums",
			"48 6B 10 49 02 02 44 34 47 50 AA\r48 6B 10 49 02 01 00 00 00 31 AA\r" +
				"48 6B 10 49 02 03 32 34 52 34 AA\r48 6B 10 49 02 04 35 42 31 32 AA\r" +
				"48 6B 10 49 02 05 33 34 35 36 AA\r\r>",
			"1D4GP24R45B123456"},
		{"no data", "NO DATA\r\r>", ""},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := extractVIN(tt.raw); got != tt.want {
				t.Fatalf("got %q, want %q", got, tt.want)
			}
		})
	}
}

func TestExtractDataBytes(t *testing.T) {
	tests := []struct {
		name string
		raw  string
		pid  uint8
		want []byte
	}{
		{"supported PIDs after SEARCHING", corolla0100, 0x00, []byte{0xBE, 0x1F, 0xA8, 0x13}},
		{"CAN length drops padding", "7E8 04 41 0C 0E EC 00 00 00 \r\r>", 0x0C, []byte{0x0E, 0xEC}},
		{"stale tail after prompt ignored", "7E8 03 41 0D 00 \r\r>8 22 50 30 34 32 37 38 38 \r\r>", 0x0D, []byte{0x00}},
		{"headers off", "41 0C 1A F8 \r\r>", 0x0C, []byte{0x1A, 0xF8}},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got, err := extractDataBytes(tt.raw, 0x41, tt.pid)
			if err != nil {
				t.Fatal(err)
			}
			if !bytes.Equal(got, tt.want) {
				t.Fatalf("got % X, want % X", got, tt.want)
			}
		})
	}

	if _, err := extractDataBytes("NO DATA\r\r>", 0x41, 0x2F); err == nil {
		t.Fatal("NO DATA should be an error")
	}
	// The Corolla's idle RPM reading decodes to ~955 rpm.
	d, _ := extractDataBytes("7E8 04 41 0C 0E EC 00 00 00 \r\r>", 0x41, 0x0C)
	def, _ := LookupPID(0x0C)
	if rpm := def.Decode(d); rpm != 955 {
		t.Fatalf("rpm = %v, want 955", rpm)
	}
}
