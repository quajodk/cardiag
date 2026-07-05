package models

import "time"

// AdapterInfo describes a discovered OBD adapter.
type AdapterInfo struct {
	Port        string `json:"port"`
	Name        string `json:"name"`
	VID         string `json:"vid"`
	PID         string `json:"pid"`
	IsKnownOBD  bool   `json:"isKnownOBD"`
}

// ConnectionStatus holds the current connection state.
type ConnectionStatus struct {
	Connected   bool      `json:"connected"`
	Port        string    `json:"port"`
	BaudRate    int       `json:"baudRate"`
	Protocol    string    `json:"protocol"`
	FirmwareVer string    `json:"firmwareVer"`
	VIN         string    `json:"vin"`
	ConnectedAt time.Time `json:"connectedAt"`
}
