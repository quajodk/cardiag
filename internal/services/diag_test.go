package services

import (
	"strings"
	"testing"

	"github.com/cardiag/cardiag/internal/protocol/obd"
)

// scripted answers each OBD command with a fixed reply ("NO DATA" if unset).
type scripted map[string]string

func (s scripted) SendOBD(cmd string) (string, error) {
	if r, ok := s[cmd]; ok {
		return r, nil
	}
	return "NO DATA\r\r>", nil
}

func TestReadAllDTCsKeepsPartialResults(t *testing.T) {
	ecu := scripted{
		"03": "7E8 04 43 01 05 00 00 00 00 \r\r>", // P0500
		// "07" never answers
		"0A": "7E8 04 4A 01 01 13 00 00 00 \r\r>", // P0113
	}
	svc := NewDiagService(obd.NewClient(ecu), nil)

	dtcs, err := svc.ReadAllDTCs()
	if err == nil || !strings.Contains(err.Error(), "pending (07)") {
		t.Fatalf("err = %v, want it to name the failed pending read", err)
	}
	var got []string
	for _, d := range dtcs {
		got = append(got, d.Code+"/"+string(d.Status))
	}
	if strings.Join(got, " ") != "P0500/stored P0113/permanent" {
		t.Fatalf("got %v", got)
	}
}
