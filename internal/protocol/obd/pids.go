// Package obd implements OBD-II service mode handlers.
package obd

import "fmt"

// PIDDef describes a single Mode 01 PID.
type PIDDef struct {
	PID     uint8
	Name    string
	Unit    string
	MinVal  float64
	MaxVal  float64
	Decode  func(data []byte) float64
	// Describe, when set, turns a status-type PID into text (e.g. fuel system
	// status), where the number alone means little.
	Describe func(data []byte) string
}

// pidDefs is the registry of supported PIDs. Mode 01 reads them live; mode 02
// reads the same PIDs, with the same encoding, from the freeze frame.
var pidDefs = map[uint8]PIDDef{
	0x03: {
		PID: 0x03, Name: "fuelSystemStatus", Unit: "",
		MinVal: 0, MaxVal: 255,
		Decode: func(d []byte) float64 {
			if len(d) < 1 { return 0 }
			return float64(d[0])
		},
		Describe: func(d []byte) string {
			if len(d) < 1 { return "" }
			return fuelSystemStatus(d[0])
		},
	},
	0x04: {
		PID: 0x04, Name: "engineLoad", Unit: "%",
		MinVal: 0, MaxVal: 100,
		Decode: func(d []byte) float64 {
			if len(d) < 1 { return 0 }
			return float64(d[0]) * 100.0 / 255.0
		},
	},
	0x05: {
		PID: 0x05, Name: "coolantTemp", Unit: "°C",
		MinVal: -40, MaxVal: 215,
		Decode: func(d []byte) float64 {
			if len(d) < 1 { return 0 }
			return float64(d[0]) - 40
		},
	},
	0x06: {
		PID: 0x06, Name: "shortFuelTrim1", Unit: "%",
		MinVal: -100, MaxVal: 99.2,
		Decode: fuelTrim,
	},
	0x07: {
		PID: 0x07, Name: "longFuelTrim1", Unit: "%",
		MinVal: -100, MaxVal: 99.2,
		Decode: fuelTrim,
	},
	0x0B: {
		PID: 0x0B, Name: "map", Unit: "kPa",
		MinVal: 0, MaxVal: 255,
		Decode: func(d []byte) float64 {
			if len(d) < 1 { return 0 }
			return float64(d[0])
		},
	},
	0x0C: {
		PID: 0x0C, Name: "rpm", Unit: "RPM",
		MinVal: 0, MaxVal: 16383.75,
		Decode: func(d []byte) float64 {
			if len(d) < 2 { return 0 }
			return (float64(d[0])*256 + float64(d[1])) / 4.0
		},
	},
	0x0D: {
		PID: 0x0D, Name: "speed", Unit: "km/h",
		MinVal: 0, MaxVal: 255,
		Decode: func(d []byte) float64 {
			if len(d) < 1 { return 0 }
			return float64(d[0])
		},
	},
	0x0E: {
		PID: 0x0E, Name: "timingAdvance", Unit: "°",
		MinVal: -64, MaxVal: 63.5,
		Decode: func(d []byte) float64 {
			if len(d) < 1 { return 0 }
			return float64(d[0])/2 - 64
		},
	},
	0x0F: {
		PID: 0x0F, Name: "intakeTemp", Unit: "°C",
		MinVal: -40, MaxVal: 215,
		Decode: func(d []byte) float64 {
			if len(d) < 1 { return 0 }
			return float64(d[0]) - 40
		},
	},
	0x10: {
		PID: 0x10, Name: "maf", Unit: "g/s",
		MinVal: 0, MaxVal: 655.35,
		Decode: func(d []byte) float64 {
			if len(d) < 2 { return 0 }
			return (float64(d[0])*256 + float64(d[1])) / 100.0
		},
	},
	0x11: {
		PID: 0x11, Name: "throttle", Unit: "%",
		MinVal: 0, MaxVal: 100,
		Decode: func(d []byte) float64 {
			if len(d) < 1 { return 0 }
			return float64(d[0]) * 100.0 / 255.0
		},
	},
	0x1F: {
		PID: 0x1F, Name: "runTime", Unit: "s",
		MinVal: 0, MaxVal: 65535,
		Decode: word,
	},
	0x21: {
		PID: 0x21, Name: "distanceWithMIL", Unit: "km",
		MinVal: 0, MaxVal: 65535,
		Decode: word,
	},
	0x2F: {
		PID: 0x2F, Name: "fuelLevel", Unit: "%",
		MinVal: 0, MaxVal: 100,
		Decode: func(d []byte) float64 {
			if len(d) < 1 { return 0 }
			return float64(d[0]) * 100.0 / 255.0
		},
	},
	0x31: {
		PID: 0x31, Name: "distanceSinceClear", Unit: "km",
		MinVal: 0, MaxVal: 65535,
		Decode: word,
	},
	0x42: {
		PID: 0x42, Name: "batteryVoltage", Unit: "V",
		MinVal: 0, MaxVal: 65.535,
		Decode: func(d []byte) float64 {
			if len(d) < 2 { return 0 }
			return (float64(d[0])*256 + float64(d[1])) / 1000.0
		},
	},
	0x46: {
		PID: 0x46, Name: "ambientTemp", Unit: "°C",
		MinVal: -40, MaxVal: 215,
		Decode: func(d []byte) float64 {
			if len(d) < 1 { return 0 }
			return float64(d[0]) - 40
		},
	},
}

// LookupPID returns the PIDDef for the given PID byte, and whether it exists.
func LookupPID(pid uint8) (PIDDef, bool) {
	def, ok := pidDefs[pid]
	return def, ok
}

// fuelTrim decodes PIDs 06–09: (A−128)×100/128 percent.
func fuelTrim(d []byte) float64 {
	if len(d) < 1 {
		return 0
	}
	return (float64(d[0]) - 128) * 100 / 128
}

// word decodes a plain 16-bit count, 256A+B (seconds, km).
func word(d []byte) float64 {
	if len(d) < 2 {
		return 0
	}
	return float64(d[0])*256 + float64(d[1])
}

// fuelSystemStatus describes PID 03 byte A (fuel system 1), SAE J1979.
func fuelSystemStatus(b byte) string {
	switch b {
	case 0x00:
		return "Off"
	case 0x01:
		return "Open loop: engine not yet warm"
	case 0x02:
		return "Closed loop: using oxygen sensor"
	case 0x04:
		return "Open loop: engine load or deceleration"
	case 0x08:
		return "Open loop: system fault"
	case 0x10:
		return "Closed loop: oxygen sensor fault"
	}
	return fmt.Sprintf("Unknown (0x%02X)", b)
}
