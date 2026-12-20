// Package services provides high-level diagnostic services.
package services

import (
	"errors"
	"fmt"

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
	var errs []error

	// Each read already retries once; a mode that still fails is reported
	// rather than silently treated as "no codes".
	reads := []struct {
		name string
		read func() ([]models.DTC, error)
	}{
		{"stored (03)", s.client.ReadStoredDTCs},
		{"pending (07)", s.client.ReadPendingDTCs},
		{"permanent (0A)", s.client.ReadPermanentDTCs},
	}
	for _, r := range reads {
		dtcs, err := r.read()
		if err != nil {
			errs = append(errs, fmt.Errorf("%s: %w", r.name, err))
			continue
		}
		all = append(all, dtcs...)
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
	// The codes that were read are returned even when another mode failed.
	return result, errors.Join(errs...)
}

// ReadFreezeFrame reads the freeze frame and adds the triggering code's
// description. Partial results come back with the error, as in ReadAllDTCs.
func (s *DiagService) ReadFreezeFrame() (models.FreezeFrame, error) {
	ff, err := s.client.ReadFreezeFrame()
	if ff.DTC != "" && s.dtcDB != nil {
		if desc, e := s.dtcDB.LookupDescription(ff.DTC); e == nil && desc != "" {
			ff.Description = desc
		}
	}
	return ff, err
}

// ClearDTCs sends Mode 04 to clear stored DTCs.
func (s *DiagService) ClearDTCs() error {
	return s.client.ClearDTCs()
}
