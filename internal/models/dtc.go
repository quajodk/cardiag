package models

import "time"

// DTCStatus represents the status of a diagnostic trouble code.
type DTCStatus string

const (
	DTCStatusStored    DTCStatus = "stored"
	DTCStatusPending   DTCStatus = "pending"
	DTCStatusPermanent DTCStatus = "permanent"
)

// DTCCategory classifies a DTC by system.
type DTCCategory string

const (
	DTCCategoryPowertrain DTCCategory = "Powertrain"
	DTCCategoryBody       DTCCategory = "Body"
	DTCCategoryChassis    DTCCategory = "Chassis"
	DTCCategoryNetwork    DTCCategory = "Network"
)

// DTC represents a single Diagnostic Trouble Code.
type DTC struct {
	Code        string      `json:"code"`
	Category    DTCCategory `json:"category"`
	Description string      `json:"description"`
	Status      DTCStatus   `json:"status"`
	FirstSeen   time.Time   `json:"firstSeen"`
}
