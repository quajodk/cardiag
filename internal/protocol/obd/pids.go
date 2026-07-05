// Package obd implements OBD-II service mode handlers.
package obd

// PIDDef describes a single Mode 01 PID.
type PIDDef struct {
	PID     uint8
	Name    string
	Unit    string
	MinVal  float64
	MaxVal  float64
	Decode  func(data []byte) float64
}

// pidDefs is the registry of supported Mode 01 PIDs.
var pidDefs = map[uint8]PIDDef{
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
	0x2F: {
		PID: 0x2F, Name: "fuelLevel", Unit: "%",
		MinVal: 0, MaxVal: 100,
		Decode: func(d []byte) float64 {
			if len(d) < 1 { return 0 }
			return float64(d[0]) * 100.0 / 255.0
		},
	},
	0x42: {
		PID: 0x42, Name: "batteryVoltage", Unit: "V",
		MinVal: 0, MaxVal: 65.535,
		Decode: func(d []byte) float64 {
			if len(d) < 2 { return 0 }
			return (float64(d[0])*256 + float64(d[1])) / 1000.0
		},
	},
}

// LookupPID returns the PIDDef for the given PID byte, and whether it exists.
func LookupPID(pid uint8) (PIDDef, bool) {
	def, ok := pidDefs[pid]
	return def, ok
}
