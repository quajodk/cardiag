package database

import (
	"database/sql"
	"fmt"
	"os"
	"path/filepath"
)

const dtcSeedSQL = `
CREATE TABLE IF NOT EXISTS dtc (
    code        TEXT PRIMARY KEY,
    description TEXT NOT NULL,
    category    TEXT NOT NULL DEFAULT 'Powertrain'
);

INSERT OR IGNORE INTO dtc (code, description, category) VALUES
-- MAF / Air metering (P0100–P0199)
('P0100','Mass Air Flow Circuit Malfunction','Powertrain'),
('P0101','Mass Air Flow Circuit Range/Performance','Powertrain'),
('P0102','Mass Air Flow Circuit Low Input','Powertrain'),
('P0103','Mass Air Flow Circuit High Input','Powertrain'),
('P0104','Mass Air Flow Circuit Intermittent','Powertrain'),
('P0105','Manifold Absolute Pressure/Barometric Pressure Circuit','Powertrain'),
('P0106','MAP/Barometric Pressure Range/Performance','Powertrain'),
('P0107','MAP/Barometric Pressure Low Input','Powertrain'),
('P0108','MAP/Barometric Pressure High Input','Powertrain'),
('P0110','Intake Air Temperature Circuit Malfunction','Powertrain'),
('P0111','Intake Air Temperature Circuit Range/Performance','Powertrain'),
('P0112','Intake Air Temperature Circuit Low Input','Powertrain'),
('P0113','Intake Air Temperature Circuit High Input','Powertrain'),
('P0115','Engine Coolant Temperature Circuit Malfunction','Powertrain'),
('P0116','Engine Coolant Temperature Circuit Range/Performance','Powertrain'),
('P0117','Engine Coolant Temperature Circuit Low Input','Powertrain'),
('P0118','Engine Coolant Temperature Circuit High Input','Powertrain'),
('P0120','Throttle Position Sensor A Circuit Malfunction','Powertrain'),
('P0121','Throttle Position Sensor A Range/Performance','Powertrain'),
('P0122','Throttle Position Sensor A Low Input','Powertrain'),
('P0123','Throttle Position Sensor A High Input','Powertrain'),
('P0130','O2 Sensor Circuit Malfunction (Bank 1 Sensor 1)','Powertrain'),
('P0131','O2 Sensor Circuit Low Voltage (Bank 1 Sensor 1)','Powertrain'),
('P0132','O2 Sensor Circuit High Voltage (Bank 1 Sensor 1)','Powertrain'),
('P0133','O2 Sensor Circuit Slow Response (Bank 1 Sensor 1)','Powertrain'),
('P0171','System Too Lean (Bank 1)','Powertrain'),
('P0172','System Too Rich (Bank 1)','Powertrain'),
('P0174','System Too Lean (Bank 2)','Powertrain'),
('P0175','System Too Rich (Bank 2)','Powertrain'),
-- Fuel injectors (P0200–P0299)
('P0200','Injector Circuit Malfunction','Powertrain'),
('P0201','Injector Circuit Malfunction - Cylinder 1','Powertrain'),
('P0202','Injector Circuit Malfunction - Cylinder 2','Powertrain'),
('P0203','Injector Circuit Malfunction - Cylinder 3','Powertrain'),
('P0204','Injector Circuit Malfunction - Cylinder 4','Powertrain'),
('P0205','Injector Circuit Malfunction - Cylinder 5','Powertrain'),
('P0206','Injector Circuit Malfunction - Cylinder 6','Powertrain'),
('P0207','Injector Circuit Malfunction - Cylinder 7','Powertrain'),
('P0208','Injector Circuit Malfunction - Cylinder 8','Powertrain'),
('P0230','Fuel Pump Primary Circuit Malfunction','Powertrain'),
('P0231','Fuel Pump Secondary Circuit Low','Powertrain'),
('P0232','Fuel Pump Secondary Circuit High','Powertrain'),
('P0261','Cylinder 1 Injector Circuit Low','Powertrain'),
('P0262','Cylinder 1 Injector Circuit High','Powertrain'),
('P0264','Cylinder 2 Injector Circuit Low','Powertrain'),
('P0265','Cylinder 2 Injector Circuit High','Powertrain'),
-- Misfire (P0300–P0399)
('P0300','Random/Multiple Cylinder Misfire Detected','Powertrain'),
('P0301','Cylinder 1 Misfire Detected','Powertrain'),
('P0302','Cylinder 2 Misfire Detected','Powertrain'),
('P0303','Cylinder 3 Misfire Detected','Powertrain'),
('P0304','Cylinder 4 Misfire Detected','Powertrain'),
('P0305','Cylinder 5 Misfire Detected','Powertrain'),
('P0306','Cylinder 6 Misfire Detected','Powertrain'),
('P0307','Cylinder 7 Misfire Detected','Powertrain'),
('P0308','Cylinder 8 Misfire Detected','Powertrain'),
('P0320','Ignition/Distributor Engine Speed Input Circuit Malfunction','Powertrain'),
('P0325','Knock Sensor 1 Circuit Malfunction (Bank 1 or Single Sensor)','Powertrain'),
('P0330','Knock Sensor 2 Circuit Malfunction (Bank 2)','Powertrain'),
('P0335','Crankshaft Position Sensor A Circuit Malfunction','Powertrain'),
('P0336','Crankshaft Position Sensor A Circuit Range/Performance','Powertrain'),
('P0340','Camshaft Position Sensor A Circuit Malfunction (Bank 1)','Powertrain'),
('P0341','Camshaft Position Sensor A Range/Performance (Bank 1)','Powertrain'),
-- EGR (P0400–P0499)
('P0400','Exhaust Gas Recirculation Flow Malfunction','Powertrain'),
('P0401','Exhaust Gas Recirculation Insufficient Flow Detected','Powertrain'),
('P0402','Exhaust Gas Recirculation Excessive Flow Detected','Powertrain'),
('P0403','Exhaust Gas Recirculation Circuit Malfunction','Powertrain'),
('P0404','Exhaust Gas Recirculation Circuit Range/Performance','Powertrain'),
('P0405','Exhaust Gas Recirculation Sensor A Circuit Low','Powertrain'),
('P0406','Exhaust Gas Recirculation Sensor A Circuit High','Powertrain'),
('P0410','Secondary Air Injection System Malfunction','Powertrain'),
('P0420','Catalyst System Efficiency Below Threshold (Bank 1)','Powertrain'),
('P0421','Warm Up Catalyst Efficiency Below Threshold (Bank 1)','Powertrain'),
('P0430','Catalyst System Efficiency Below Threshold (Bank 2)','Powertrain'),
('P0440','Evaporative Emission Control System Malfunction','Powertrain'),
('P0441','Evaporative Emission Control System Incorrect Purge Flow','Powertrain'),
('P0442','Evaporative Emission Control System Leak Detected (Small Leak)','Powertrain'),
('P0443','Evaporative Emission Control System Purge Control Valve Circuit Malfunction','Powertrain'),
('P0446','Evaporative Emission Control System Vent Control Circuit Malfunction','Powertrain'),
('P0450','Evaporative Emission Control System Pressure Sensor Malfunction','Powertrain'),
('P0455','Evaporative Emission Control System Leak Detected (Gross Leak)','Powertrain'),
('P0456','Evaporative Emission Control System Leak Detected (Very Small Leak)','Powertrain'),
-- Speed sensors (P0500–P0599)
('P0500','Vehicle Speed Sensor Malfunction','Powertrain'),
('P0501','Vehicle Speed Sensor Range/Performance','Powertrain'),
('P0502','Vehicle Speed Sensor Low Input','Powertrain'),
('P0503','Vehicle Speed Sensor Intermittent/Erratic/High','Powertrain'),
('P0505','Idle Air Control System Malfunction','Powertrain'),
('P0506','Idle Air Control System RPM Lower Than Expected','Powertrain'),
('P0507','Idle Air Control System RPM Higher Than Expected','Powertrain'),
('P0520','Engine Oil Pressure Sensor/Switch Malfunction','Powertrain'),
('P0521','Engine Oil Pressure Sensor/Switch Range/Performance','Powertrain'),
('P0522','Engine Oil Pressure Sensor/Switch Low Voltage','Powertrain'),
('P0523','Engine Oil Pressure Sensor/Switch High Voltage','Powertrain'),
('P0530','A/C Refrigerant Pressure Sensor Circuit Malfunction','Powertrain'),
('P0560','System Voltage Malfunction','Powertrain'),
('P0562','System Voltage Low','Powertrain'),
('P0563','System Voltage High','Powertrain'),
('P0571','Cruise Control/Brake Switch A Circuit Malfunction','Powertrain'),
('P0600','Serial Communication Link Malfunction','Powertrain'),
('P0601','Internal Control Module Memory Check Sum Error','Powertrain'),
('P0602','Control Module Programming Error','Powertrain'),
('P0603','Internal Control Module Keep Alive Memory (KAM) Error','Powertrain'),
('P0604','Internal Control Module Random Access Memory (RAM) Error','Powertrain'),
('P0605','Internal Control Module Read Only Memory (ROM) Error','Powertrain'),
('P0606','PCM Processor Fault','Powertrain'),
('P0700','Transmission Control System Malfunction','Powertrain'),
('P0715','Input/Turbine Speed Sensor Circuit Malfunction','Powertrain'),
('P0720','Output Speed Sensor Circuit Malfunction','Powertrain'),
('P0730','Incorrect Gear Ratio','Powertrain'),
('P0740','Torque Converter Clutch Circuit Malfunction','Powertrain'),
('P0750','Shift Solenoid A Malfunction','Powertrain'),
('P0755','Shift Solenoid B Malfunction','Powertrain'),
('P0760','Shift Solenoid C Malfunction','Powertrain'),
('P0765','Shift Solenoid D Malfunction','Powertrain'),
('P0770','Shift Solenoid E Malfunction','Powertrain');
`

// DTCDB wraps a SQLite database for DTC lookups.
type DTCDB struct {
	db *sql.DB
}

// NewDTCDB opens (or creates) the DTC SQLite database.
// The database is stored in the user config directory.
func NewDTCDB() (*DTCDB, error) {
	configDir, err := os.UserConfigDir()
	if err != nil {
		configDir = os.TempDir()
	}
	dbPath := filepath.Join(configDir, "cardiag", "dtc.db")

	db, err := openOrCreate(dbPath, dtcSeedSQL)
	if err != nil {
		return nil, fmt.Errorf("open DTC db: %w", err)
	}

	return &DTCDB{db: db}, nil
}

// LookupDescription returns the description for a DTC code (e.g. "P0301").
func (d *DTCDB) LookupDescription(code string) (string, error) {
	var desc string
	err := d.db.QueryRow("SELECT description FROM dtc WHERE code = ?", code).Scan(&desc)
	if err == sql.ErrNoRows {
		return "", nil
	}
	return desc, err
}

// Close closes the database.
func (d *DTCDB) Close() error {
	return d.db.Close()
}
