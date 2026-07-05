// Package services provides high-level diagnostic services.
package services

import (
	"github.com/cardiag/cardiag/internal/database"
	"github.com/cardiag/cardiag/internal/models"
	"github.com/cardiag/cardiag/internal/protocol/obd"
)

// DiagService handles DTC read and clear operations.
type DiagService struct {
	client *obd.Client
	dtcDB  *database.DTCDB
}

// NewDiagService creates a DiagService.
func NewDiagService(client *obd.Client, dtcDB *database.DTCDB) *DiagService {
	return &DiagService{client: client, dtcDB: dtcDB}
}

// ReadAllDTCs reads stored, pending, and permanent DTCs and enriches them
// with descriptions from the local DTC database.
func (s *DiagService) ReadAllDTCs() ([]models.DTC, error) {
	var all []models.DTC

	stored, err := s.client.ReadStoredDTCs()
	if err == nil {
		all = append(all, stored...)
	}

	pending, err := s.client.ReadPendingDTCs()
	if err == nil {
		all = append(all, pending...)
	}

	permanent, err := s.client.ReadPermanentDTCs()
	if err == nil {
		all = append(all, permanent...)
	}

	// Deduplicate by code+status and enrich with descriptions.
	seen := make(map[string]bool)
	var result []models.DTC
	for _, dtc := range all {
		key := dtc.Code + string(dtc.Status)
		if seen[key] {
			continue
		}
		seen[key] = true

		if s.dtcDB != nil {
			desc, err := s.dtcDB.LookupDescription(dtc.Code)
			if err == nil && desc != "" {
				dtc.Description = desc
			}
		}
		if dtc.Description == "" {
			dtc.Description = "No description available"
		}

		result = append(result, dtc)
	}

	if result == nil {
		result = []models.DTC{}
	}
	return result, nil
}

// ClearDTCs sends Mode 04 to clear stored DTCs.
func (s *DiagService) ClearDTCs() error {
	return s.client.ClearDTCs()
}
