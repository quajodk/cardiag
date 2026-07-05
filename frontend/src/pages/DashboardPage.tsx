import React, { useEffect, useRef } from "react";
import { Activity, Play, Square } from "lucide-react";
import {
  StartLiveData,
  StopLiveData,
  ReadVIN,
  GetConnectionStatus,
} from "../wailsjs/go/main/App";
import { EventsOn } from "../wailsjs/runtime/runtime";
import { useLiveDataStore } from "../store/livedata";
import { useConnectionStore } from "../store/connection";
import DataCard from "../components/DataCard";

const DEFAULT_PIDS = [
  "0C",
  "0D",
  "05",
  "11",
  "42",
  "04",
  "0F",
  "2F",
  "0B",
  "10",
];

export default function DashboardPage() {
  const { data, isStreaming, updateData, setStreaming } = useLiveDataStore();
  const { setStatus } = useConnectionStore();
  const unsubRef = useRef<(() => void) | null>(null);

  async function startStream() {
    try {
      await StartLiveData(DEFAULT_PIDS);
      setStreaming(true);
      const unsub = EventsOn("live-data", (incoming: any) => {
        updateData(incoming);
      });
      unsubRef.current = unsub;
    } catch (e) {
      console.error("StartLiveData failed", e);
    }
  }

  async function stopStream() {
    try {
      await StopLiveData();
    } catch (_) {}
    setStreaming(false);
    if (unsubRef.current) {
      unsubRef.current();
      unsubRef.current = null;
    }
  }

  async function readVIN() {
    try {
      const vin = await ReadVIN();
      if (vin) {
        const s = await GetConnectionStatus();
        setStatus({ ...s, vin });
      }
    } catch (_) {}
  }

  useEffect(() => {
    readVIN();
    return () => {
      if (unsubRef.current) unsubRef.current();
    };
  }, []);

  return (
    <div className="p-6 flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white mb-1">Live Dashboard</h1>
          <p className="text-sm text-muted">
            Real-time vehicle data from your OBD-II port.
          </p>
        </div>
        <div className="flex gap-2">
          {!isStreaming ? (
            <button
              onClick={startStream}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-accent hover:bg-accent-hover text-white text-sm font-medium transition-colors"
            >
              <Play size={14} />
              Start Live Data
            </button>
          ) : (
            <button
              onClick={stopStream}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-medium transition-colors"
            >
              <Square size={14} />
              Stop
            </button>
          )}
        </div>
      </div>

      {isStreaming && (
        <div className="flex items-center gap-2 text-xs text-green-400">
          <Activity size={12} className="animate-pulse" />
          Streaming live data…
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
        <DataCard
          label="Engine RPM"
          value={data.rpm}
          unit="RPM"
          min={0}
          max={8000}
          decimals={0}
          color="blue"
        />
        <DataCard
          label="Vehicle Speed"
          value={data.speed}
          unit="km/h"
          min={0}
          max={250}
          decimals={0}
        />
        <DataCard
          label="Coolant Temp"
          value={data.coolantTemp}
          unit="°C"
          min={-40}
          max={130}
          decimals={1}
          color={
            data.coolantTemp !== undefined && data.coolantTemp > 105
              ? "red"
              : data.coolantTemp !== undefined && data.coolantTemp > 90
                ? "yellow"
                : "green"
          }
        />
        <DataCard
          label="Throttle Position"
          value={data.throttle}
          unit="%"
          min={0}
          max={100}
          decimals={1}
          color="yellow"
        />
        <DataCard
          label="Battery Voltage"
          value={data.batteryVoltage}
          unit="V"
          min={10}
          max={15}
          decimals={2}
          color={
            data.batteryVoltage !== undefined && data.batteryVoltage < 11.5
              ? "red"
              : "green"
          }
        />
        <DataCard
          label="Engine Load"
          value={data.engineLoad}
          unit="%"
          min={0}
          max={100}
          decimals={1}
        />
        <DataCard
          label="Intake Air Temp"
          value={data.intakeTemp}
          unit="°C"
          min={-40}
          max={80}
          decimals={1}
        />
        <DataCard
          label="Fuel Level"
          value={data.fuelLevel}
          unit="%"
          min={0}
          max={100}
          decimals={1}
          color={
            data.fuelLevel !== undefined && data.fuelLevel < 15
              ? "red"
              : "default"
          }
        />
        <DataCard
          label="MAP"
          value={data.map}
          unit="kPa"
          min={0}
          max={255}
          decimals={1}
        />
        <DataCard
          label="MAF"
          value={data.maf}
          unit="g/s"
          min={0}
          max={100}
          decimals={2}
        />
      </div>
    </div>
  );
}
