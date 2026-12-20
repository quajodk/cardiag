package models

// FreezeFrame is the snapshot of engine data the engine computer stored when a
// fault code set (OBD-II mode 02, frame 0). Most engine computers keep only one
// snapshot, normally for the first code that set; clearing codes erases it.
type FreezeFrame struct {
	// DTC is the code that triggered the snapshot; empty when none is stored.
	DTC         string       `json:"dtc"`
	Description string       `json:"description"`
	Readings    []PIDReading `json:"readings"`
}
