package services

import (
	"sync"
	"time"

	"github.com/cardiag/cardiag/internal/protocol/obd"
)

// LiveDataService streams live OBD PID data at a fixed interval.
type LiveDataService struct {
	client   *obd.Client
	mu       sync.Mutex
	stopCh   chan struct{}
	running  bool
}

// NewLiveDataService creates a LiveDataService.
func NewLiveDataService(client *obd.Client) *LiveDataService {
	return &LiveDataService{client: client}
}

// Start begins streaming. The callback is called every 500ms with the latest PID map.
func (s *LiveDataService) Start(pids []string, callback func(map[string]interface{})) {
	s.mu.Lock()
	defer s.mu.Unlock()

	if s.running {
		// Stop previous goroutine before starting a new one.
		close(s.stopCh)
	}

	s.stopCh = make(chan struct{})
	s.running = true

	go func() {
		ticker := time.NewTicker(500 * time.Millisecond)
		defer ticker.Stop()

		for {
			select {
			case <-s.stopCh:
				return
			case <-ticker.C:
				data := make(map[string]interface{})
				for _, pidHex := range pids {
					reading, err := s.client.ReadPIDByName(pidHex)
					if err == nil {
						data[reading.Name] = reading.Value
					}
				}
				callback(data)
			}
		}
	}()
}

// Stop halts the streaming goroutine.
func (s *LiveDataService) Stop() {
	s.mu.Lock()
	defer s.mu.Unlock()

	if s.running {
		close(s.stopCh)
		s.running = false
	}
}
