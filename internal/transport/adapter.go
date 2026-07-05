// Package transport provides the serial/network adapter abstraction for CarDiag.
package transport

import "time"

// Adapter is the common interface for all OBD connection transports.
type Adapter interface {
	// Open establishes the connection.
	Open() error
	// Close tears down the connection.
	Close() error
	// Send writes raw bytes to the adapter.
	Send(data []byte) error
	// Receive reads a response up to the prompt character ('>').
	Receive() ([]byte, error)
	// SetTimeout configures the read timeout.
	SetTimeout(d time.Duration)
}
