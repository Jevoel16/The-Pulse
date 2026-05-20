import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MapContainer, TileLayer, CircleMarker, Polyline, Popup } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { endpoints, fetchJson } from '../lib/api';
import { normalizeCoordinates, normalizePolylineSegment } from '../lib/coordinates';

const ILIGAN_CENTER = [8.228, 124.2452];
const ILIGAN_ZOOM = 13;

const statusColor = (status) => (status === 'Green' ? '#10b981' : '#ef4444');
const routeHighlightColor = '#22d3ee';

const ELECTRICAL_SECTOR_OPTIONS = ['Generation', 'Substation', 'Transformer', 'Consumer Grid'];
const ELECTRICAL_COLORS = ['#00f2fe', '#f39c12', '#9b59b6', '#2ecc71'];

const infrastructureTypeOptions = ELECTRICAL_SECTOR_OPTIONS;

const routeKey = (source, target) => `${source}::${target}`;

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: new URL('leaflet/dist/images/marker-icon-2x.png', import.meta.url).href,
  iconUrl: new URL('leaflet/dist/images/marker-icon.png', import.meta.url).href,
  shadowUrl: new URL('leaflet/dist/images/marker-shadow.png', import.meta.url).href
});

export default function Dashboard({ authUser, onLogout, onRequestSignIn, theme }) {
  const [nodes, setNodes] = useState([]);
  const [relationships, setRelationships] = useState([]);
  const [selectedNodeId, setSelectedNodeId] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedType, setSelectedType] = useState('All');
  const [assetSearchQuery, setAssetSearchQuery] = useState('');
  const [selectedTypeFilter, setSelectedTypeFilter] = useState('All');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState('All');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [backupLoading, setBackupLoading] = useState(false);
  const [error, setError] = useState('');
  const [managementOpen, setManagementOpen] = useState(false);
  const [isApprovalModalOpen, setIsApprovalModalOpen] = useState(false);
  const [pendingEngineers, setPendingEngineers] = useState([]);
  const [approvalLoading, setApprovalLoading] = useState(false);
  const [approvingEngineerId, setApprovingEngineerId] = useState('');
  const [approvalError, setApprovalError] = useState('');
  const [isMaximized, setIsMaximized] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [editingId, setEditingId] = useState('');
  const [isDashboardOpen, setIsDashboardOpen] = useState(false);
  const [systemLogs, setSystemLogs] = useState([]);
  const [selectedImpactNodeId, setSelectedImpactNodeId] = useState('');
  const [impactResult, setImpactResult] = useState(null);
  const [impactLoading, setImpactLoading] = useState(false);
  const [gridCapacityValue, setGridCapacityValue] = useState(75);
  const formRef = useRef(null);
  const itemsPerPage = 5;
  const role = authUser?.role || 'Public';
  const isAdmin = role === 'Admin';
  const isEngineer = role === 'Utility Engineer';
  const isPublic = !authUser;
  const [assetForm, setAssetForm] = useState({
    id: '',
    name: '',
    type: '',
    lat: '',
    long: '',
    status: 'Green'
  });

  const loadGraph = async () => {
    setLoading(true);
    setError('');

    try {
      const data = await fetchJson(endpoints.graph);
      setNodes(data.nodes || []);
      setRelationships(data.relationships || []);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadGraph();
  }, []);

  useEffect(() => {
    setCurrentPage(1);
  }, [assetSearchQuery, selectedTypeFilter, selectedStatusFilter]);

  const handleAnalyzeBlackoutImpact = async () => {
    if (!selectedImpactNodeId) {
      setError('Please select an offline or damaged grid node.');
      return;
    }

    setImpactLoading(true);
    setError('');

    try {
      const data = await fetchJson(`${endpoints.gridImpact}/${encodeURIComponent(selectedImpactNodeId)}`, {
        method: 'GET'
      });

      setImpactResult(data);
    } catch (requestError) {
      setImpactResult(null);
      setError(requestError.message);
    } finally {
      setImpactLoading(false);
    }
  };

  useEffect(() => {
    if (!isEngineer) {
      return undefined;
    }

    const timeout = window.setTimeout(async () => {
      try {
        await fetchJson(endpoints.connection, {
          method: 'POST',
          body: JSON.stringify({ throughput: gridCapacityValue })
        });
        await loadGraph();
      } catch (requestError) {
        setError(requestError.message);
      }
    }, 250);

    return () => window.clearTimeout(timeout);
  }, [gridCapacityValue, isEngineer]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const matchesNode = (node) => {
    const queryMatch = !normalizedQuery
      || [node.id, node.name, node.type, node.status]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(normalizedQuery));
    const typeMatch = selectedType === 'All' || node.type === selectedType;
    return queryMatch && typeMatch;
  };

  const highlightedNodeIds = useMemo(
    () => new Set(nodes.filter(matchesNode).map((node) => node.id)),
    [nodes, normalizedQuery, selectedType]
  );

  const impactedNodeIds = useMemo(
    () => new Set(impactResult?.affectedNodeIds || []),
    [impactResult]
  );

  const nodeTypeOptions = useMemo(() => ['All', ...ELECTRICAL_SECTOR_OPTIONS], []);

  const selectedNode = nodes.find((node) => node.id === selectedNodeId) || null;

  const nodeById = (id) => nodes.find((node) => node.id === id) || null;

  const handleStressAction = async (action) => {
    if (action === 'kill' && !selectedNodeId) {
      setError('Please select a node first.');
      return;
    }

    try {
      if (action === 'kill') {
        await fetchJson(endpoints.simulate, {
          method: 'POST',
          body: JSON.stringify({ nodeId: selectedNodeId })
        });
      } else {
        await fetchJson(endpoints.reset, {
          method: 'POST'
        });
      }

      const selectedNodeObj = nodes.find((n) => n.id === selectedNodeId);
      const timestamp = new Date().toLocaleTimeString();
      const message = action === 'kill'
        ? `MAINTENANCE SHUTDOWN: ${selectedNodeObj?.name} taken offline. Recalculating cross-sector utility dependencies...`
        : `MAINTENANCE COMPLETE: ${selectedNodeObj?.name} restored to operational status. Revalidating cross-sector utility dependencies...`;

      setSystemLogs((prev) => [{ timestamp, message, type: action }, ...prev.slice(0, 9)]);
      await loadGraph();
    } catch (requestError) {
      setError(requestError.message);
    }
  };

  const handleDownloadBackup = async () => {
    setBackupLoading(true);
    setError('');

    try {
      const response = await fetch(endpoints.backup);
      if (!response.ok) throw new Error(`Backup request failed: ${response.status}`);
      const textData = await response.text();

      const blob = new Blob([textData], { type: 'text/plain' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'the-pulse-backup.cql';
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (requestError) {
      setError(requestError.message || 'Failed to download backup');
    } finally {
      setBackupLoading(false);
    }
  };

  const loadPendingEngineers = async () => {
    setApprovalLoading(true);
    setApprovalError('');

    try {
      const data = await fetchJson(endpoints.adminPendingEngineers);
      setPendingEngineers(Array.isArray(data.pendingEngineers) ? data.pendingEngineers : []);
    } catch (requestError) {
      setApprovalError(requestError.message);
    } finally {
      setApprovalLoading(false);
    }
  };

  const handleApproveEngineer = async (engineerId) => {
    if (!engineerId) {
      return;
    }

    setApprovingEngineerId(engineerId);
    setApprovalError('');

    try {
      await fetchJson(`${endpoints.adminApproveEngineer}/${encodeURIComponent(engineerId)}`, {
        method: 'POST'
      });

      setPendingEngineers((current) => current.filter(
        (engineer) => engineer.id !== engineerId && engineer.employeeId !== engineerId
      ));
      await loadPendingEngineers();
    } catch (requestError) {
      setApprovalError(requestError.message);
    } finally {
      setApprovingEngineerId('');
    }
  };

  useEffect(() => {
    if (isApprovalModalOpen && isAdmin) {
      loadPendingEngineers();
    }
  }, [isApprovalModalOpen, isAdmin]);

  const openCreateDrawer = () => {
    setEditingId('');
    setCurrentPage(1);
    setAssetForm({ id: '', name: '', type: '', lat: '', long: '', status: 'Green' });
    setManagementOpen(true);
  };

  const handleEditAsset = (node) => {
    setEditingId(node.id);
    setAssetForm({
      id: node.id,
      name: node.name || '',
      type: node.type || '',
      lat: node.lat ?? '',
      long: node.long ?? '',
      status: node.status || 'Green'
    });
    setManagementOpen(true);
    requestAnimationFrame(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const handleAssetSubmit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');

    const payload = {
      name: assetForm.name,
      type: assetForm.type,
      lat: Number(assetForm.lat),
      long: Number(assetForm.long),
      status: assetForm.status
    };

    if (assetForm.id.trim()) {
      payload.id = assetForm.id.trim();
    }

    try {
      if (editingId) {
        await fetchJson(`${endpoints.infrastructure}/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(payload)
        });
      } else {
        await fetchJson(endpoints.infrastructure, {
          method: 'POST',
          body: JSON.stringify(payload)
        });
      }

      await loadGraph();
      setManagementOpen(false);
      setEditingId('');
      setAssetForm({ id: '', name: '', type: '', lat: '', long: '', status: 'Green' });
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAsset = async (id) => {
    if (!window.confirm('Flag this asset for maintenance and remove its dependencies?')) {
      return;
    }

    try {
      await fetchJson(`${endpoints.infrastructure}/${id}`, { method: 'DELETE' });
      await loadGraph();

      if (selectedNodeId === id) {
        setSelectedNodeId('');
      }

      if (editingId === id) {
        setEditingId('');
        setAssetForm({ id: '', name: '', type: '', lat: '', long: '', status: 'Green' });
      }
    } catch (requestError) {
      setError(requestError.message);
    }
  };

  const totalAssets = nodes;
  const searchedAssets = totalAssets.filter((asset) => {
    const query = assetSearchQuery.trim().toLowerCase();

    if (!query) {
      return true;
    }

    return String(asset.name || '').toLowerCase().includes(query)
      || String(asset.id || '').toLowerCase().includes(query);
  });

  const filteredAssets = searchedAssets.filter((asset) => {
    const matchesType = selectedTypeFilter === 'All' || asset.type === selectedTypeFilter;
    const matchesStatus = selectedStatusFilter === 'All' || asset.status === selectedStatusFilter;
    return matchesType && matchesStatus;
  });

  const totalPages = Math.max(1, Math.ceil(filteredAssets.length / itemsPerPage));
  const safePage = Math.min(currentPage, totalPages);
  const indexOfLastItem = safePage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentRecords = filteredAssets.slice(indexOfFirstItem, indexOfLastItem);
  const showingFrom = filteredAssets.length === 0 ? 0 : indexOfFirstItem + 1;
  const showingTo = Math.min(indexOfLastItem, filteredAssets.length);

  useEffect(() => {
    if (currentPage !== safePage) {
      setCurrentPage(safePage);
    }
  }, [currentPage, safePage]);

  return (
    <div className="grid gap-6 transition-colors duration-300 xl:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="space-y-4">
        <section className="rounded-[2rem] border border-slate-200 bg-white/90 p-4 shadow-[0_20px_70px_rgba(15,23,42,0.08)] backdrop-blur transition-colors duration-300 dark:border-white/10 dark:bg-slate-950/70 dark:shadow-[0_20px_90px_rgba(2,6,23,0.45)]">
          <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Interactive infrastructure map</h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">Filter nodes by keyword or asset type without losing network context.</p>
            </div>

            <div className="flex w-full flex-col gap-4 items-end md:flex-row">
              <div className="w-full min-w-0 flex-1">
                <label className="mb-1 block text-xs uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">Search</label>
                <input
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder="Search by name, id, type, or status"
                  className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition-colors duration-300 focus:border-cyan-400/60 dark:border-white/10 dark:bg-slate-900/80 dark:text-white"
                />
              </div>

              <div className="w-full min-w-0 md:w-56">
                <label className="mb-1 block text-xs uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">Type</label>
                <select
                  value={selectedType}
                  onChange={(event) => setSelectedType(event.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition-colors duration-300 focus:border-cyan-400/60 dark:border-white/10 dark:bg-slate-900/80 dark:text-white"
                >
                  {nodeTypeOptions.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="overflow-hidden rounded-[1.5rem] border border-slate-200 transition-colors duration-300 dark:border-white/10">
            <MapContainer center={ILIGAN_CENTER} zoom={ILIGAN_ZOOM} style={{ height: '72vh', width: '100%' }} attributionControl>
              <TileLayer
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
              />

              {nodes && Array.isArray(nodes) && nodes.length > 0 && nodes.map((node) => {
                try {
                  const position = normalizeCoordinates(node);
                  const isHighlighted = highlightedNodeIds.has(node.id);

                  return (
                    <CircleMarker
                      key={node.id}
                      center={position}
                      radius={8}
                      pathOptions={{
                        fillColor: statusColor(node.status),
                        color: statusColor(node.status),
                        weight: 2,
                        opacity: isHighlighted ? 1 : 0.1,
                        fillOpacity: isHighlighted ? 0.8 : 0.05
                      }}
                      eventHandlers={{ click: () => setSelectedNodeId(node.id) }}
                    >
                      <Popup>
                        <div className="text-sm">
                          <strong>{node.name}</strong>
                          <div>Type: {node.type}</div>
                          <div>Status: {node.status}</div>
                          <div>Lat: {position[0].toFixed(4)}, Long: {position[1].toFixed(4)}</div>
                        </div>
                      </Popup>
                    </CircleMarker>
                  );
                } catch (mapError) {
                  console.warn(`Skipping node ${node.id}:`, mapError.message);
                  return null;
                }
              })}

              {relationships && Array.isArray(relationships) && relationships.length > 0 && relationships.map((rel, index) => {
                const source = nodes.find((node) => node.id === rel.source);
                const target = nodes.find((node) => node.id === rel.target);

                if (!source || !target) {
                  return null;
                }

                try {
                  const positions = normalizePolylineSegment(source, target);
                  const linkHighlighted = highlightedNodeIds.has(source.id) || highlightedNodeIds.has(target.id) || impactedNodeIds.has(source.id) || impactedNodeIds.has(target.id);

                  return (
                    <Polyline
                      key={`${rel.source}-${rel.target}-${index}`}
                      positions={positions}
                      pathOptions={{
                        color: impactedNodeIds.has(source.id) || impactedNodeIds.has(target.id)
                          ? '#ef4444'
                          : rel.throughput < 30
                            ? '#f97316'
                            : '#38bdf8',
                        weight: linkHighlighted ? 3 : 1,
                        opacity: linkHighlighted ? 0.8 : 0.05,
                        dashArray: impactedNodeIds.has(source.id) || impactedNodeIds.has(target.id) ? '5, 5' : rel.throughput < 30 ? '5, 5' : undefined
                      }}
                    />
                  );
                } catch (mapError) {
                  console.warn(`Skipping polyline ${rel.source} -> ${rel.target}:`, mapError.message);
                  return null;
                }
              })}
            </MapContainer>
          </div>
        </section>
      </div>

      <aside className="space-y-4">
        {isPublic ? (
          <section className="rounded-[2rem] border border-slate-200 bg-white/90 p-5 backdrop-blur transition-colors duration-300 dark:border-white/10 dark:bg-slate-950/70">
            <div className="flex items-start justify-between gap-3">
              <div>
                  <h3 className="text-lg font-semibold text-slate-900 dark:text-white">Municipal Operations Portal</h3>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                    Read-only access for municipal operators, with downstream blackout analysis and map inspection.
                </p>
              </div>
              <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-700 transition-colors duration-300 dark:border-white/10 dark:bg-white/5 dark:text-slate-300">
                Public
              </span>
            </div>

            <div className="mt-4 space-y-4">
              <div className="space-y-3 rounded-2xl border border-cyan-200 bg-cyan-50 p-4 transition-colors duration-300 dark:border-cyan-400/20 dark:bg-cyan-400/10">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-[0.18em] text-cyan-800 dark:text-cyan-100">
                    SELECT OFFLINE / DAMAGED GRID NODE
                  </label>
                  <select
                    value={selectedImpactNodeId}
                    onChange={(event) => {
                      setSelectedImpactNodeId(event.target.value);
                      setImpactResult(null);
                    }}
                    className="w-full rounded-xl border border-cyan-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition-colors duration-300 focus:border-cyan-400/60 dark:border-white/10 dark:bg-slate-900/80 dark:text-white"
                  >
                    <option value="">Choose compromised grid node</option>
                    {nodes.map((node) => (
                      <option key={node.id} value={node.id}>
                        {node.name} ({node.type})
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={handleAnalyzeBlackoutImpact}
                  disabled={impactLoading}
                  className="w-full rounded-xl bg-cyan-500 px-4 py-3 text-sm font-semibold text-slate-950 transition-colors duration-300 hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {impactLoading ? 'Analyzing...' : 'Analyze Downstream Blackout Impact'}
                </button>

                <div className="rounded-xl border border-cyan-200 bg-white/70 p-3 text-xs text-cyan-900 transition-colors duration-300 dark:border-white/10 dark:bg-slate-900/60 dark:text-cyan-50">
                  {impactResult && Array.isArray(impactResult.affectedNodeNames) ? (
                    <>
                      <p className="font-semibold uppercase tracking-[0.18em]">PROJECTED GRID OUTAGE AREA</p>
                      <ul className="mt-2 space-y-1 text-[11px] leading-5">
                        {impactResult.affectedNodeNames.length > 0 ? (
                          impactResult.affectedNodeNames.map((nodeName, index) => (
                            <li key={`${nodeName}-${index}`}>{nodeName}</li>
                          ))
                        ) : (
                          <li>No downstream customer grids interrupted.</li>
                        )}
                      </ul>
                      <p className="mt-3 text-[11px] font-semibold opacity-80">
                        Total Interrupted Grids: {impactResult.totalInterruptedGrids}
                      </p>
                    </>
                  ) : (
                    <p>Choose one compromised node and analyze its downstream blackout impact.</p>
                  )}
                </div>
              </div>
            </div>
          </section>
        ) : null}

        {!isPublic ? (
        <section className="rounded-[2rem] border border-slate-200 bg-white/90 p-5 backdrop-blur transition-colors duration-300 dark:border-white/10 dark:bg-slate-950/70">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                {isAdmin ? 'Administrative Tools' : 'Engineer Tools'}
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                {isAdmin 
                  ? 'Full master access to all features and operations.'
                  : 'Monitor infrastructure and adjust throughput settings.'}
              </p>
            </div>
            <span className="rounded-full border border-cyan-200 bg-cyan-50 px-3 py-1 text-xs font-semibold text-cyan-800 transition-colors duration-300 dark:border-cyan-400/20 dark:bg-cyan-400/10 dark:text-cyan-100">
              {role}
            </span>
          </div>

          <div className="mt-4 space-y-3">
            {isAdmin && (
              <>
                <button
                  onClick={openCreateDrawer}
                  className="w-full rounded-xl bg-cyan-500 px-4 py-3 text-sm font-semibold text-slate-950 transition-colors duration-300 hover:bg-cyan-400"
                >
                  Manage Municipal Assets
                </button>
                <button
                  onClick={() => setIsDashboardOpen(true)}
                  className="w-full rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 px-4 py-3 text-sm font-semibold text-white transition-colors duration-300 hover:from-purple-500 hover:to-indigo-500"
                >
                  Open Dashboard
                </button>
                <button
                  onClick={() => setIsApprovalModalOpen(true)}
                  className="w-full rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-4 py-3 text-sm font-semibold text-white transition-colors duration-300 hover:from-amber-400 hover:to-orange-400"
                >
                  Manage User Approvals
                </button>
                <button
                  onClick={handleDownloadBackup}
                  disabled={backupLoading}
                  className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-900 transition-colors duration-300 hover:border-cyan-400/40 hover:bg-slate-100 disabled:opacity-50 dark:border-white/10 dark:bg-slate-900/80 dark:text-white dark:hover:bg-slate-800"
                >
                  {backupLoading ? 'Preparing Backup...' : 'Download Database Backup'}
                </button>
              </>
            )}
            
            {isEngineer && (
              <>
                <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 transition-colors duration-300 dark:border-blue-400/20 dark:bg-blue-400/10">
                  <label className="mb-2 block text-xs font-semibold uppercase tracking-[0.18em] text-blue-800 dark:text-blue-200">
                    Grid Load Balancing Coefficient
                  </label>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={gridCapacityValue}
                    onChange={(event) => setGridCapacityValue(Number(event.target.value))}
                    className="w-full h-2 bg-blue-200 dark:bg-blue-800 rounded-lg appearance-none cursor-pointer"
                  />
                  <p className="mt-2 text-xs text-blue-700 dark:text-blue-300">
                    Dynamically throttle active city grid throughput capacities, simulate transformer load distribution, and adjust power flow constraints across mapped Iligan substations in real-time.
                  </p>
                </div>
                <button
                  onClick={() => setIsDashboardOpen(true)}
                  className="w-full rounded-xl bg-gradient-to-r from-blue-500 to-cyan-500 px-4 py-3 text-sm font-semibold text-white transition-colors duration-300 hover:from-blue-400 hover:to-cyan-400"
                >
                  View Infrastructure Dependencies
                </button>
              </>
            )}

            {!isAdmin && !isEngineer && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700 transition-colors duration-300 dark:border-white/10 dark:bg-white/5 dark:text-slate-300">
                Engineer Tools are available only after sign-in.
              </div>
            )}
          </div>
        </section>
        ) : null}

        <section className="rounded-[2rem] border border-slate-200 bg-white/90 p-5 backdrop-blur transition-colors duration-300 dark:border-white/10 dark:bg-slate-950/70">
          <h3 className="text-lg font-semibold text-slate-900 dark:text-white">Node details</h3>
          {selectedNode ? (
            <div className="mt-4 space-y-3 text-sm">
              <div>
                <p className="text-slate-500 dark:text-slate-400">Name</p>
                <p className="text-slate-900 dark:text-white">{selectedNode.name}</p>
              </div>
              <div>
                <p className="text-slate-500 dark:text-slate-400">Type</p>
                <p className="text-slate-900 dark:text-white">{selectedNode.type}</p>
              </div>
              <div>
                <p className="text-slate-500 dark:text-slate-400">Status</p>
                <p className={selectedNode.status === 'Green' ? 'text-emerald-500' : 'text-red-500'}>{selectedNode.status}</p>
              </div>
              <div>
                <p className="text-slate-500 dark:text-slate-400">Coordinates</p>
                <p className="font-mono text-xs text-slate-900 dark:text-white">
                  {selectedNode.lat}, {selectedNode.long}
                </p>
              </div>
            </div>
          ) : (
            <p className="mt-4 text-sm text-slate-600 dark:text-slate-400">Select a marker to inspect the asset.</p>
          )}
        </section>

        {isAdmin && (
          <section className="rounded-[2rem] border border-slate-200 bg-white/90 p-5 backdrop-blur transition-colors duration-300 dark:border-white/10 dark:bg-slate-950/70">
            <h3 className="text-lg font-semibold text-slate-900 dark:text-white">Simulated Maintenance Impact Center</h3>
            <div className="mt-4 space-y-3">
              <select
                value={selectedNodeId}
                onChange={(event) => setSelectedNodeId(event.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition-colors duration-300 dark:border-white/10 dark:bg-slate-900/80 dark:text-white"
              >
                <option value="">Select node</option>
                {nodes.map((node) => (
                  <option key={node.id} value={node.id}>
                    {node.name} ({node.type})
                  </option>
                ))}
              </select>

              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => handleStressAction('kill')}
                  disabled={!selectedNodeId || loading}
                  className="rounded-xl bg-red-600 px-4 py-3 text-sm font-semibold text-white transition-colors duration-300 hover:bg-red-500 disabled:opacity-50"
                >
                  Simulate Outage / Maintenance Window
                </button>
                <button
                  onClick={() => handleStressAction('restore')}
                  disabled={!selectedNodeId || loading}
                  className="rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white transition-colors duration-300 hover:bg-emerald-500 disabled:opacity-50"
                >
                  Restore
                </button>
              </div>

              <button
                onClick={loadGraph}
                disabled={loading}
                className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-900 transition-colors duration-300 hover:border-cyan-400/40 hover:bg-slate-100 disabled:opacity-50 dark:border-white/10 dark:bg-slate-900/80 dark:text-white dark:hover:bg-slate-800"
              >
                {loading ? 'Refreshing...' : 'Refresh Graph'}
              </button>
            </div>
          </section>
        )}

        {error ? (
          <section className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 transition-colors duration-300 dark:border-red-400/20 dark:bg-red-500/10 dark:text-red-200">
            {error}
          </section>
        ) : null}
      </aside>

      {isDashboardOpen ? (
        <FullScreenDashboard
          nodes={nodes}
          relationships={relationships}
          systemLogs={systemLogs}
          theme={theme}
          onClose={() => setIsDashboardOpen(false)}
        />
      ) : null}

      {managementOpen && isAdmin ? (
        <div className={isMaximized ? 'fixed inset-0 z-50 m-0 h-screen w-screen overflow-y-auto rounded-none bg-slate-50 text-slate-900 transition-colors duration-300 dark:bg-slate-950 dark:text-slate-100' : 'fixed inset-0 z-[60] flex justify-end bg-slate-950/70 backdrop-blur-sm'}>
          <div className={isMaximized ? 'w-full min-h-screen bg-slate-50 p-6 text-slate-900 transition-colors duration-300 dark:bg-slate-950 dark:text-slate-100' : 'flex h-full w-full max-w-3xl flex-col overflow-y-auto border-l border-slate-200 bg-white p-6 text-slate-900 shadow-[0_30px_140px_rgba(2,6,23,0.12)] transition-colors duration-300 dark:border-white/10 dark:bg-slate-950 dark:text-slate-100 dark:shadow-[0_30px_140px_rgba(2,6,23,0.75)]'}>
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-2xl font-semibold text-slate-900 dark:text-white">Municipal Asset Administration</h3>
                <p className="text-sm text-slate-600 dark:text-slate-400">Register, update, or retire municipal infrastructure nodes.</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setIsMaximized((current) => !current)}
                  className="rounded-full border border-cyan-200 bg-cyan-50 px-3 py-2 text-sm text-cyan-800 transition-colors duration-300 hover:bg-cyan-100 dark:border-cyan-400/20 dark:bg-cyan-400/10 dark:text-cyan-100 dark:hover:bg-cyan-400/20"
                >
                  {isMaximized ? '[⤡] Minimize' : '[⤢] Maximize'}
                </button>
                <button
                  onClick={() => setManagementOpen(false)}
                  className="rounded-full border border-slate-200 px-3 py-2 text-sm text-slate-700 transition-colors duration-300 hover:bg-slate-100 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/5"
                >
                  Close
                </button>
              </div>
            </div>

            <form ref={formRef} onSubmit={handleAssetSubmit} className="mt-6 grid gap-4 rounded-[1.5rem] border border-slate-200 bg-slate-50 p-5 transition-colors duration-300 md:grid-cols-2 dark:border-white/10 dark:bg-white/5">
              <div>
                <label className="mb-1 block text-xs uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">Grid Asset ID</label>
                <input
                  value={assetForm.id}
                  onChange={(event) => setAssetForm((current) => ({ ...current, id: event.target.value }))}
                  placeholder="SUB-PALA-001"
                  className="w-full rounded-xl border border-slate-300 bg-slate-100 px-4 py-3 text-slate-900 outline-none transition-colors duration-300 focus:bg-white focus:ring-2 focus:ring-cyan-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-800"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">Grid Node Label</label>
                <input
                  value={assetForm.name}
                  onChange={(event) => setAssetForm((current) => ({ ...current, name: event.target.value }))}
                  placeholder="Generation Node Alpha"
                  className="w-full rounded-xl border border-slate-300 bg-slate-100 px-4 py-3 text-slate-900 outline-none transition-colors duration-300 focus:bg-white focus:ring-2 focus:ring-cyan-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-800"
                />
              </div>
              <div className="flex w-full justify-start">
                <div className="w-full max-w-xs md:max-w-sm">
                  <label className="mb-1 block text-xs uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">Electrical Grid Classification</label>
                  <select
                    value={assetForm.type}
                    onChange={(event) => setAssetForm((current) => ({ ...current, type: event.target.value }))}
                    className="w-full max-w-xs md:max-w-sm rounded-xl border border-slate-300 bg-slate-100 px-4 py-3 text-slate-900 outline-none transition-colors duration-300 focus:bg-white focus:ring-2 focus:ring-cyan-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-800"
                  >
                    <option value="" disabled>Choose grid classification</option>
                    {infrastructureTypeOptions.map((type) => (
                      <option key={type} value={type}>
                        {type}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">Status</label>
                <select
                  value={assetForm.status}
                  onChange={(event) => setAssetForm((current) => ({ ...current, status: event.target.value }))}
                  className="w-full rounded-xl border border-slate-300 bg-slate-100 px-4 py-3 text-slate-900 outline-none transition-colors duration-300 focus:bg-white focus:ring-2 focus:ring-cyan-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-800"
                >
                  <option value="Green">Green</option>
                  <option value="Red">Red</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">Latitude</label>
                <input
                  value={assetForm.lat}
                  onChange={(event) => setAssetForm((current) => ({ ...current, lat: event.target.value }))}
                  placeholder="8.2280"
                  className="w-full rounded-xl border border-slate-300 bg-slate-100 px-4 py-3 text-slate-900 outline-none transition-colors duration-300 focus:bg-white focus:ring-2 focus:ring-cyan-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-800"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">Longitude</label>
                <input
                  value={assetForm.long}
                  onChange={(event) => setAssetForm((current) => ({ ...current, long: event.target.value }))}
                  placeholder="124.2452"
                  className="w-full rounded-xl border border-slate-300 bg-slate-100 px-4 py-3 text-slate-900 outline-none transition-colors duration-300 focus:bg-white focus:ring-2 focus:ring-cyan-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-800"
                />
              </div>

              <div className="md:col-span-2 flex flex-wrap gap-3">
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-cyan-500 px-4 py-3 text-sm font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:opacity-50"
                >
                  {saving ? 'Saving...' : editingId ? 'Update Asset' : 'Register Infrastructure Node'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingId('');
                    setAssetForm({ id: '', name: '', type: '', lat: '', long: '', status: 'Green' });
                  }}
                  className="rounded-xl border border-white/10 px-4 py-3 text-sm font-semibold text-white transition hover:bg-white/5"
                >
                  Reset Form
                </button>
              </div>
            </form>

            <div className="mt-6 rounded-[1.5rem] border border-slate-200 bg-slate-50 p-5 transition-colors duration-300 dark:border-white/10 dark:bg-white/5">
              <div className="mb-4 flex items-center justify-between gap-3">
                <h4 className="text-lg font-semibold text-slate-900 dark:text-white">Current assets</h4>
                <span className="text-sm text-slate-600 dark:text-slate-400">{filteredAssets.length} records</span>
              </div>

              <div className="mb-4 grid gap-3 lg:grid-cols-[1.5fr_1fr_1fr]">
                <div>
                  <label className="mb-1 block text-xs uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">Search Assets</label>
                  <input
                    value={assetSearchQuery}
                    onChange={(event) => setAssetSearchQuery(event.target.value)}
                    placeholder="Search assets by name or ID..."
                    className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition-colors duration-300 focus:border-cyan-400/60 dark:border-white/10 dark:bg-slate-900/80 dark:text-white"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">Filter by Type</label>
                  <select
                    value={selectedTypeFilter}
                    onChange={(event) => setSelectedTypeFilter(event.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition-colors duration-300 focus:border-cyan-400/60 dark:border-white/10 dark:bg-slate-900/80 dark:text-white"
                  >
                    <option value="All">All Types</option>
                    {ELECTRICAL_SECTOR_OPTIONS.map((type) => (
                      <option key={type} value={type}>
                        {type}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">Filter by Status</label>
                  <select
                    value={selectedStatusFilter}
                    onChange={(event) => setSelectedStatusFilter(event.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition-colors duration-300 focus:border-cyan-400/60 dark:border-white/10 dark:bg-slate-900/80 dark:text-white"
                  >
                    <option value="All">All Statuses</option>
                    <option value="Green">Green (Operational)</option>
                    <option value="Red">Red (Maintenance Hold)</option>
                  </select>
                </div>
              </div>

              <div className="space-y-3">
                {currentRecords.map((node) => (
                  <div key={node.id} className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 transition-colors duration-300 md:flex-row md:items-center md:justify-between dark:border-white/10 dark:bg-slate-950/70">
                    <div className="min-w-0">
                      <p className="truncate whitespace-nowrap font-semibold text-slate-900 dark:text-white">{node.name}</p>
                      <p className="truncate whitespace-nowrap text-sm text-slate-600 dark:text-slate-400">
                        {node.id} · {node.type} · {node.status}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleEditAsset(node)}
                        className="rounded-xl border border-cyan-200 bg-cyan-50 px-3 py-2 text-sm font-semibold text-cyan-800 transition-colors duration-300 hover:bg-cyan-100 dark:border-cyan-400/20 dark:bg-cyan-400/10 dark:text-cyan-100 dark:hover:bg-cyan-400/20"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteAsset(node.id)}
                        className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-700 transition-colors duration-300 hover:bg-red-100 dark:border-red-400/20 dark:bg-red-500/10 dark:text-red-100 dark:hover:bg-red-500/20"
                      >
                        Flag Asset Maintenance
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-4 flex flex-col gap-3 border-t border-slate-200 pt-4 sm:flex-row sm:items-center sm:justify-between dark:border-white/10">
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  Showing {showingFrom}-{showingTo} of {filteredAssets.length} records
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
                    disabled={safePage <= 1}
                    className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-800 transition-colors duration-300 hover:bg-slate-100 disabled:opacity-50 dark:border-white/10 dark:text-white dark:hover:bg-white/5"
                  >
                    Previous
                  </button>
                  <span className="text-sm text-slate-600 dark:text-slate-400">Page {safePage} of {totalPages}</span>
                  <button
                    type="button"
                    onClick={() => setCurrentPage((page) => Math.min(totalPages, page + 1))}
                    disabled={safePage >= totalPages}
                    className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-800 transition-colors duration-300 hover:bg-slate-100 disabled:opacity-50 dark:border-white/10 dark:text-white dark:hover:bg-white/5"
                  >
                    Next
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {isApprovalModalOpen && isAdmin ? (
        <div className="fixed inset-0 z-[70] flex justify-end bg-slate-950/70 backdrop-blur-sm">
          <div className="flex h-full w-full max-w-2xl flex-col overflow-y-auto border-l border-slate-200 bg-white p-6 text-slate-900 shadow-[0_30px_140px_rgba(2,6,23,0.12)] transition-colors duration-300 dark:border-white/10 dark:bg-slate-950 dark:text-slate-100 dark:shadow-[0_30px_140px_rgba(2,6,23,0.75)]">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-2xl font-semibold text-slate-900 dark:text-white">Approval Manager</h3>
                <p className="text-sm text-slate-600 dark:text-slate-400">Review and activate pending Utility Engineer accounts.</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={loadPendingEngineers}
                  disabled={approvalLoading}
                  className="rounded-full border border-cyan-200 bg-cyan-50 px-3 py-2 text-sm text-cyan-800 transition-colors duration-300 hover:bg-cyan-100 disabled:opacity-60 dark:border-cyan-400/20 dark:bg-cyan-400/10 dark:text-cyan-100 dark:hover:bg-cyan-400/20"
                >
                  {approvalLoading ? 'Syncing...' : 'Sync'}
                </button>
                <button
                  onClick={() => setIsApprovalModalOpen(false)}
                  className="rounded-full border border-slate-200 px-3 py-2 text-sm text-slate-700 transition-colors duration-300 hover:bg-slate-100 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/5"
                >
                  Close
                </button>
              </div>
            </div>

            <div className="mt-6 rounded-[1.5rem] border border-slate-200 bg-slate-50 p-5 transition-colors duration-300 dark:border-white/10 dark:bg-white/5">
              {approvalError ? (
                <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 transition-colors duration-300 dark:border-red-400/20 dark:bg-red-500/10 dark:text-red-200">
                  {approvalError}
                </div>
              ) : null}

              {approvalLoading ? (
                <p className="text-sm text-slate-600 dark:text-slate-400">Loading pending engineer approvals...</p>
              ) : pendingEngineers.length === 0 ? (
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800 transition-colors duration-300 dark:border-emerald-400/20 dark:bg-emerald-500/10 dark:text-emerald-200">
                  No pending engineer approvals remaining
                </div>
              ) : (
                <div className="space-y-3">
                  {pendingEngineers.map((engineer) => {
                    const engineerKey = engineer.employeeId || engineer.id;
                    return (
                      <div key={engineerKey} className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 transition-colors duration-300 md:flex-row md:items-center md:justify-between dark:border-white/10 dark:bg-slate-950/70">
                        <div>
                          <p className="font-semibold text-slate-900 dark:text-white">{engineer.name}</p>
                          <p className="text-sm text-slate-600 dark:text-slate-400">Employee ID: {engineer.employeeId || engineer.id}</p>
                          <p className="text-sm text-slate-600 dark:text-slate-400">Specialization: {engineer.specialization || 'General'}</p>
                        </div>
                        <button
                          type="button"
                          disabled={approvingEngineerId === engineerKey}
                          onClick={() => handleApproveEngineer(engineerKey)}
                          className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition-colors duration-300 hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {approvingEngineerId === engineerKey ? 'Approving...' : 'Approve Worker'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function FullScreenDashboard({ nodes, relationships, systemLogs, onClose, theme }) {
  const isDarkMode = theme === 'dark';
  const redCount = nodes.filter((node) => node.status === 'Red').length;
  const totalNodes = nodes.length;
  const operationalEfficiency = totalNodes === 0 ? 0 : Math.round(((totalNodes - redCount) / totalNodes) * 100);

  const assetTypeBreakdown = nodes.reduce((accumulator, node) => {
    const type = ELECTRICAL_SECTOR_OPTIONS.includes(node.type) ? node.type : null;

    if (!type) {
      return accumulator;
    }

    accumulator[type] = (accumulator[type] || 0) + 1;
    return accumulator;
  }, {});

  const assetTypeData = ELECTRICAL_SECTOR_OPTIONS
    .map((type, index) => ({
      name: type,
      value: assetTypeBreakdown[type] || 0,
      color: ELECTRICAL_COLORS[index]
    }))
    .filter((entry) => entry.value > 0);

  const relationshipsWithThroughput = relationships.filter((relationship) => Number.isFinite(Number(relationship.throughput)));
  const averageThroughput = relationshipsWithThroughput.length > 0
    ? Math.round(
      relationshipsWithThroughput.reduce((sum, relationship) => sum + Number(relationship.throughput), 0) / relationshipsWithThroughput.length
    )
    : 0;

  const throughputStatus = averageThroughput >= 70
    ? '✓ Optimal'
    : averageThroughput >= 40
      ? '⚠ Moderate'
      : '✗ Critical';

  const throughputTone = averageThroughput >= 70 ? 'emerald' : averageThroughput >= 40 ? 'amber' : 'red';
  const shellClass = 'bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors duration-300';
  const panelClass = 'border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900';
  const mutedTextClass = 'text-slate-500 dark:text-slate-400';
  const strongTextClass = isDarkMode ? 'text-white' : 'text-slate-900';

  const renderTooltip = ({ active, payload }) => {
    if (!active || !payload?.length) {
      return null;
    }

    const item = payload[0];

    return (
      <div className={`rounded-xl border px-3 py-2 text-sm shadow-lg ${isDarkMode ? 'border-white/10 bg-slate-900 text-slate-100' : 'border-slate-200 bg-white text-slate-900'}`}>
        <p className="font-semibold">{item.name}</p>
        <p>{item.value} assets</p>
      </div>
    );
  };

  return (
    <div className={`fixed inset-0 z-50 flex h-screen w-screen flex-col overflow-y-auto p-8 ${shellClass}`}>
      <div className="mb-8 flex items-center justify-between gap-4">
        <div>
          <h1 className={`text-4xl font-bold ${strongTextClass}`}>Data Visualization Dashboard</h1>
          <p className={`mt-2 text-sm ${mutedTextClass}`}>Real-time municipal digital twin analytics and system monitoring</p>
        </div>
        <button
          onClick={onClose}
          className="rounded-full border border-purple-200 bg-purple-50 px-6 py-3 text-sm font-semibold text-purple-800 transition-colors duration-300 hover:bg-purple-100 dark:border-purple-400/20 dark:bg-purple-400/10 dark:text-purple-100 dark:hover:bg-purple-400/20"
        >
          Close Dashboard
        </button>
      </div>

      <div className="space-y-8 pb-12">
        <section className="grid gap-6 lg:grid-cols-3">
          <div className={`rounded-2xl p-8 shadow-lg transition-colors duration-300 ${panelClass}`}>
            <div className="mb-4 flex items-center justify-between">
              <h3 className={`text-sm font-semibold uppercase tracking-widest ${mutedTextClass}`}>Total Monitored Municipal Assets</h3>
              <svg className="h-6 w-6 text-blue-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
              </svg>
            </div>
            <p className={`mb-2 text-5xl font-bold ${strongTextClass}`}>{totalNodes}</p>
            <p className={`text-sm ${mutedTextClass}`}>Nodes tracked across Iligan City</p>
            <div className="mt-4 h-1 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              <div className="h-full bg-blue-500" style={{ width: '100%' }} />
            </div>
          </div>

          <div className={`rounded-2xl p-8 shadow-lg transition-colors duration-300 ${panelClass}`}>
            <div className="mb-4 flex items-center justify-between">
              <h3 className={`text-sm font-semibold uppercase tracking-widest ${mutedTextClass}`}>Active Maintenance Outages</h3>
              <svg className="h-6 w-6 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4v2m0 4v2M6.73 5.27l1.414 1.414m2.828-2.828l1.414 1.414m5.656 0l1.414-1.414m2.828 2.828l1.414-1.414m-13.071 13.071l-1.414-1.414m2.828 2.828l-1.414-1.414m5.656 0l-1.414 1.414m2.828-2.828l-1.414 1.414" />
              </svg>
            </div>
            <p className="mb-2 text-5xl font-bold text-red-600 dark:text-red-400">{redCount}</p>
            <p className={`text-sm ${mutedTextClass}`}>Infrastructure nodes in maintenance hold</p>
            <div className="mt-4 h-1 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              <div className="h-full bg-red-500" style={{ width: `${totalNodes === 0 ? 0 : (redCount / totalNodes) * 100}%` }} />
            </div>
          </div>

          <div className={`rounded-2xl p-8 shadow-lg transition-colors duration-300 ${panelClass}`}>
            <div className="mb-4 flex items-center justify-between">
              <h3 className={`text-sm font-semibold uppercase tracking-widest ${mutedTextClass}`}>Overall Grid Operational Efficiency</h3>
              <svg className="h-6 w-6 text-emerald-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <p className="mb-2 text-5xl font-bold text-emerald-600 dark:text-emerald-400">{operationalEfficiency}%</p>
            <p className={`text-sm ${mutedTextClass}`}>Real-time balance of operational electrical grid connections across monitored nodes.</p>
            <div className="mt-4 h-1 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              <div className="h-full bg-emerald-500" style={{ width: `${operationalEfficiency}%` }} />
            </div>
          </div>
        </section>

        <section className={`rounded-2xl p-8 shadow-lg transition-colors duration-300 ${panelClass}`}>
          <div className="mb-6 flex items-start justify-between gap-4">
            <div>
              <h2 className={`text-2xl font-bold ${strongTextClass}`}>Electrical Grid Classification Distribution</h2>
              <p className={`mt-2 text-sm ${mutedTextClass}`}>Interactive distribution of monitored electrical grid sectors across the current graph.</p>
            </div>
            <span className={`rounded-full border px-3 py-1 text-xs font-semibold ${isDarkMode ? 'border-white/10 bg-white/5 text-slate-100' : 'border-slate-200 bg-slate-50 text-slate-700'}`}>
              Recharts Pie
            </span>
          </div>

          {assetTypeData.length > 0 ? (
            <div className="mx-auto flex h-[360px] w-full max-w-3xl items-center justify-center">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={assetTypeData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={78}
                    outerRadius={122}
                    paddingAngle={3}
                    labelLine={false}
                    label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                  >
                    {assetTypeData.map((entry, index) => (
                      <Cell
                        key={entry.name}
                        fill={ELECTRICAL_COLORS[index % ELECTRICAL_COLORS.length]}
                        stroke={isDarkMode ? '#0f172a' : '#ffffff'}
                        strokeWidth={2}
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    content={renderTooltip}
                    contentStyle={{
                      backgroundColor: isDarkMode ? '#0f172a' : '#ffffff',
                      border: `1px solid ${isDarkMode ? 'rgba(255,255,255,0.1)' : '#e2e8f0'}`,
                      borderRadius: '0.75rem',
                      color: isDarkMode ? '#f8fafc' : '#0f172a'
                    }}
                    labelStyle={{ color: isDarkMode ? '#f8fafc' : '#0f172a' }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className={`text-sm ${mutedTextClass}`}>No infrastructure data available</p>
          )}
        </section>

        <section className="grid gap-6 lg:grid-cols-2">
          <div className={`rounded-2xl border p-8 shadow-lg transition-colors duration-300 ${panelClass}`}>
            <h2 className={`mb-6 text-2xl font-bold ${strongTextClass}`}>Systemic Interdependency Cohesion</h2>
            <div className="flex flex-col items-center justify-center space-y-6">
              <svg className="h-40 w-40" viewBox="0 0 100 100">
                <circle cx="50" cy="50" r="45" fill="none" stroke="currentColor" strokeWidth="8" className="text-slate-300 dark:text-slate-700" />
                <circle
                  cx="50"
                  cy="50"
                  r="45"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="8"
                  strokeDasharray={`${(averageThroughput / 100) * 283} 283`}
                  strokeDashoffset="0"
                  className={throughputTone === 'emerald' ? 'text-emerald-500' : throughputTone === 'amber' ? 'text-amber-500' : 'text-red-500'}
                  strokeLinecap="round"
                  style={{
                    transform: 'rotate(-90deg)',
                    transformOrigin: '50px 50px',
                    transition: 'stroke-dasharray 0.5s ease'
                  }}
                />
                <text x="50" y="45" textAnchor="middle" className={`text-2xl font-bold fill-current ${strongTextClass}`}>
                  {averageThroughput}%
                </text>
                <text x="50" y="60" textAnchor="middle" className={`text-xs fill-current ${mutedTextClass}`}>
                  Throughput
                </text>
              </svg>
              <div className={`text-center text-sm ${mutedTextClass}`}>
                <p>Average relationship throughput across {relationshipsWithThroughput.length} active power links</p>
                <p className={`mt-2 font-semibold ${strongTextClass}`}>
                  {throughputStatus}
                </p>
              </div>
            </div>
          </div>

          <div className={`rounded-2xl border p-8 shadow-lg transition-colors duration-300 ${panelClass}`}>
            <h2 className={`mb-6 text-2xl font-bold ${strongTextClass}`}>Simulated Impact Log Feed</h2>
            <div className="max-h-96 space-y-3 overflow-y-auto">
              {systemLogs.length > 0 ? (
                systemLogs.map((log, idx) => (
                  <div
                    key={idx}
                    className={`rounded border-l-4 px-4 py-2 transition-colors duration-300 ${
                      log.type === 'kill'
                        ? 'border-red-500 bg-red-50 dark:bg-red-500/10'
                        : 'border-emerald-500 bg-emerald-50 dark:bg-emerald-500/10'
                    }`}
                  >
                    <div className="mb-1 flex items-center justify-between">
                      <span className={`text-xs font-semibold uppercase tracking-widest ${
                        log.type === 'kill'
                          ? 'text-red-700 dark:text-red-300'
                          : 'text-emerald-700 dark:text-emerald-300'
                      }`}>
                        {log.type === 'kill' ? '🟠 Maintenance Hold' : '🟢 Restored'}
                      </span>
                      <span className={`text-xs ${mutedTextClass}`}>{log.timestamp}</span>
                    </div>
                    <p className={`text-sm ${strongTextClass}`}>{log.message}</p>
                  </div>
                ))
              ) : (
                <p className={`text-sm ${mutedTextClass}`}>No system activity yet. Use the maintenance impact center to trigger events.</p>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}