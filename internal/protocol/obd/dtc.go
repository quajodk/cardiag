package obd

import (
	"fmt"

	"github.com/cardiag/cardiag/internal/models"
)

// ParseDTCBytes converts a pair of raw DTC bytes into a models.DTC.
//
// DTC encoding (SAE J2012 / ISO 15031-6):
//
//	Byte 1 high nibble → category bits (2 bits) + first digit (2 bits)
//	Byte 1 low nibble  → second digit
//	Byte 2 high nibble → third digit
//	Byte 2 low nibble  → fourth digit
func ParseDTCBytes(b1, b2 byte) models.DTC {
	category := (b1 & 0xC0) >> 6 // top 2 bits
	d1 := (b1 & 0x30) >> 4       // next 2 bits → "0"–"3"
	d2 := b1 & 0x0F
	d3 := (b2 & 0xF0) >> 4
	d4 := b2 & 0x0F

	var prefix string
	var cat models.DTCCategory
	switch category {
	case 0:
		prefix = "P"
		cat = models.DTCCategoryPowertrain
	case 1:
		prefix = "P" // manufacturer specific powertrain
		cat = models.DTCCategoryPowertrain
	case 2:
		prefix = "B"
		cat = models.DTCCategoryBody
	case 3:
		prefix = "C"
		cat = models.DTCCategoryChassis
	default:
		prefix = "U"
		cat = models.DTCCategoryNetwork
	}

	code := fmt.Sprintf("%s%X%X%X%X", prefix, d1, d2, d3, d4)
	return models.DTC{
		Code:     code,
		Category: cat,
	}
}

// ParseDTCResponse parses a Mode 03/07/0A response string into a slice of DTCs.
// ELM327 response example (with headers on):
//
//	"7E8 06 43 02 01 23 04 56"
//	"7E8 02 43 00"   (no DTCs)
func ParseDTCResponse(response string, status models.DTCStatus) []models.DTC {
	lines := splitLines(response)
	var dtcs []models.DTC

	for _, line := range lines {
		hexBytes := parseHexLine(line)
		if len(hexBytes) < 2 {
			continue
		}

		// Find service response byte 0x43 (Mode 03), 0x47 (07), 0x4A (0A)
		startIdx := -1
		for i, b := range hexBytes {
			if b == 0x43 || b == 0x47 || b == 0x4A {
				startIdx = i + 1
				break
			}
		}
		if startIdx < 0 {
			continue
		}

		data := hexBytes[startIdx:]
		for i := 0; i+1 < len(data); i += 2 {
			b1, b2 := data[i], data[i+1]
			if b1 == 0x00 && b2 == 0x00 {
				continue // padding
			}
			dtc := ParseDTCBytes(b1, b2)
			dtc.Status = status
			dtcs = append(dtcs, dtc)
		}
	}
	return dtcs
}
