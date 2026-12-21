package models

import "time"

// PIDReading holds a single decoded OBD PID value.
type PIDReading struct {
	PID       uint8     `json:"pid"`
	Name      string    `json:"name"`
	Value     float64   `json:"value"`
	Unit      string    `json:"unit"`
	Text      string    `json:"text,omitempty"` // set for status-type PIDs, e.g. fuel system status
	RawBytes  []byte    `json:"rawBytes"`
	Timestamp time.Time `json:"timestamp"`
}
