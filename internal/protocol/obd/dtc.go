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

	// Top two bits select the system (SAE J2012): 00 P, 01 C, 10 B, 11 U.
	// "Manufacturer specific" is the first digit (d1), not the category.
	var prefix string
	var cat models.DTCCategory
	switch category {
	case 0:
		prefix = "P"
		cat = models.DTCCategoryPowertrain
	case 1:
		prefix = "C"
		cat = models.DTCCategoryChassis
	case 2:
		prefix = "B"
		cat = models.DTCCategoryBody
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
//
// On CAN the payload is <service> <count> <DTC pairs...>, possibly split over
// several ISO-TP frames:
//
//	"7E8 10 0C 43 05 00 31 00 37"
//	"7E8 21 01 02 01 13 05 00 00"   → P0031 P0037 P0102 P0113 P0500
//	"7E8 02 43 00"                  → no DTCs
//
// Legacy protocols have no count byte: <service> <DTC pairs...> per line.
func ParseDTCResponse(response string, status models.DTCStatus) []models.DTC {
	var dtcs []models.DTC
	for _, m := range parseMessages(response) {
		var pairs []byte
		if m.can {
			if len(m.data) < 2 || !isDTCService(m.data[0]) {
				continue
			}
			pairs = m.data[2:]
			if n := 2 * int(m.data[1]); n < len(pairs) {
				pairs = pairs[:n]
			}
		} else {
			start := -1
			for i, b := range m.data {
				if isDTCService(b) {
					start = i + 1
					break
				}
			}
			if start < 0 {
				continue
			}
			pairs = m.data[start:]
		}

		for i := 0; i+1 < len(pairs); i += 2 {
			b1, b2 := pairs[i], pairs[i+1]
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

func isDTCService(b byte) bool { return b == 0x43 || b == 0x47 || b == 0x4A }
