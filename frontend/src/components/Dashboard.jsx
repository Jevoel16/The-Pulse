import React, { useEffect, useState } from 'react';
import { MapContainer, TileLayer, CircleMarker, Polyline, Popup } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { endpoints } from '../lib/api';

const ILIGAN_CENTER = [8.2280, 124.2450];

const statusColor = (s) => (s === 'Green' ? '#10b981' : '#ef4444');

const fetchJson = async (url, options = {}) => {
  const response = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    },
    ...options
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.message || 'Request failed');
  }
  return data;
};

// Fix Leaflet's default icon paths for Vite bundling
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: new URL('leaflet/dist/images/marker-icon-2x.png', import.meta.url).href,
  iconUrl: new URL('leaflet/dist/images/marker-icon.png', import.meta.url).href,
  shadowUrl: new URL('leaflet/dist/images/marker-shadow.png', import.meta.url).href
});

export default function Dashboard() {
  const [nodes, setNodes] = useState([]);
  const [links, setLinks] = useState([]);
  const [selectedNodeId, setSelectedNodeId] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Fetch graph data on mount
  const loadGraph = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchJson(endpoints.graph);
      setNodes(data.nodes || []);
      setLinks(data.links || []);
    } catch (err) {
      setError(err.message);
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadGraph();
  }, []);

  // Kill node: trigger stress test with 'kill' action
  const handleKillNode = async () => {
    if (!selectedNodeId) {
      setError('Please select a node');
      return;
    }
    try {
      const data = await fetchJson(endpoints.stressTest, {
        method: 'POST',
        body: JSON.stringify({ id: selectedNodeId, action: 'kill' })
      });
      setNodes(data.nodes || []);
      setLinks(data.links || []);
    } catch (err) {
      setError(err.message);
    }
  };

  // Restore node: trigger stress test with 'restore' action
  const handleRestore = async () => {
    if (!selectedNodeId) {
      setError('Please select a node');
      return;
    }
    try {
      const data = await fetchJson(endpoints.stressTest, {
        method: 'POST',
        body: JSON.stringify({ id: selectedNodeId, action: 'restore' })
      });
      setNodes(data.nodes || []);
      setLinks(data.links || []);
    } catch (err) {
      setError(err.message);
    }
  };

  const selectedNode = nodes.find((n) => n.id === selectedNodeId) || null;
  const nodeById = (id) => nodes.find((n) => n.id === id) || null;

  // Helper to determine link styling based on throughput
  const getLinkColor = (link) => {
    const throughput = link.throughput || 50;
    if (throughput < 30) return { color: '#ff9800', dashArray: '5, 5' };
    return { color: '#3b82f6', weight: 2 };
  };

  return (
    <div className="flex gap-6">
      {/* Map Container */}
      <div className="flex-1 rounded-lg overflow-hidden border border-white/10 shadow-lg">
        <MapContainer center={ILIGAN_CENTER} zoom={13} style={{ height: '72vh', width: '100%' }}>
          <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />

          {/* Render nodes as CircleMarkers */}
          {nodes.map((n) => (
            <CircleMarker
              key={n.id}
              center={[Number(n.lat), Number(n.long)]}
              radius={8}
              pathOptions={{
                fillColor: statusColor(n.status),
                color: statusColor(n.status),
                weight: 2,
                opacity: 1,
                fillOpacity: 0.8
              }}
            >
              <Popup>
                <div className="text-sm">
                  <strong>{n.name}</strong>
                  <div>Type: {n.type}</div>
                  <div>Status: {n.status}</div>
                  <div>Lat: {n.lat}, Long: {n.long}</div>
                </div>
              </Popup>
            </CircleMarker>
          ))}

          {/* Render relationships as Polylines */}
          {links.map((link, idx) => {
            const a = nodeById(link.source);
            const b = nodeById(link.target);
            if (!a || !b) return null;
            const style = getLinkColor(link);
            return (
              <Polyline
                key={`${link.source}-${link.target}-${idx}`}
                positions={[[Number(a.lat), Number(a.long)], [Number(b.lat), Number(b.long)]]}
                pathOptions={style}
              />
            );
          })}
        </MapContainer>
      </div>

      {/* Sidebar Controls */}
      <aside className="w-80 space-y-4">
        {/* Stress Test Simulator */}
        <div className="rounded-lg border border-white/10 bg-slate-900/70 p-5 backdrop-blur">
          <h3 className="font-semibold text-white mb-2">Stress Test Simulator</h3>
          <p className="text-xs text-slate-300 mb-3">Select a node and trigger a cascading failure simulation.</p>

          <select
            value={selectedNodeId}
            onChange={(e) => setSelectedNodeId(e.target.value)}
            className="w-full rounded-lg border border-white/10 bg-slate-800/60 text-white p-2 text-sm mb-3 focus:border-cyan-400/50 outline-none"
          >
            <option value="">-- Select Node --</option>
            {nodes.map((n) => (
              <option key={n.id} value={n.id}>
                {n.name} ({n.type})
              </option>
            ))}
          </select>

          <div className="flex gap-2 mb-2">
            <button
              onClick={handleKillNode}
              disabled={!selectedNodeId || loading}
              className="flex-1 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white px-3 py-2 text-sm font-medium transition"
            >
              Kill Node
            </button>
            <button
              onClick={handleRestore}
              disabled={!selectedNodeId || loading}
              className="flex-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white px-3 py-2 text-sm font-medium transition"
            >
              Restore
            </button>
          </div>

          <button
            onClick={loadGraph}
            disabled={loading}
            className="w-full rounded-lg bg-cyan-600 hover:bg-cyan-700 disabled:opacity-50 text-white px-3 py-2 text-sm font-medium transition"
          >
            Refresh Graph
          </button>

          {loading && <p className="text-xs text-cyan-300 mt-2">Loading...</p>}
          {error && <p className="text-xs text-red-400 mt-2">{error}</p>}
        </div>

        {/* Network Stats */}
        <div className="rounded-lg border border-white/10 bg-slate-900/70 p-5 backdrop-blur">
          <h3 className="font-semibold text-white mb-3">Network Stats</h3>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-400">Total Nodes:</span>
              <span className="text-white font-mono">{nodes.length}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Total Links:</span>
              <span className="text-white font-mono">{links.length}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Operational:</span>
              <span className="text-emerald-400 font-mono">{nodes.filter((n) => n.status === 'Green').length}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Failed:</span>
              <span className="text-red-400 font-mono">{nodes.filter((n) => n.status === 'Red').length}</span>
            </div>
          </div>
        </div>

        {/* Node Details */}
        {selectedNode && (
          <div className="rounded-lg border border-white/10 bg-slate-900/70 p-5 backdrop-blur">
            <h3 className="font-semibold text-white mb-3">Node Details</h3>
            <div className="space-y-2 text-sm">
              <div>
                <span className="text-slate-400">Name:</span>
                <div className="text-white">{selectedNode.name}</div>
              </div>
              <div>
                <span className="text-slate-400">Type:</span>
                <div className="text-white">{selectedNode.type}</div>
              </div>
              <div>
                <span className="text-slate-400">Status:</span>
                <div className={selectedNode.status === 'Green' ? 'text-emerald-400' : 'text-red-400'}>
                  {selectedNode.status}
                </div>
              </div>
              <div>
                <span className="text-slate-400">Coordinates:</span>
                <div className="text-white font-mono text-xs">{selectedNode.lat}, {selectedNode.long}</div>
              </div>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}

