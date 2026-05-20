/**
 * Coordinate Normalization Utility
 * 
 * Handles conversion of coordinate data from various sources (Neo4j, GeoJSON, etc.)
 * to Leaflet's strict [Latitude, Longitude] format.
 * 
 * Neo4j and GeoJSON may output coordinates as [Longitude, Latitude] (X, Y),
 * while Leaflet requires [Latitude, Longitude] (Y, X).
 */

/**
 * Normalize a coordinate object to Leaflet format [Latitude, Longitude]
 * 
 * Accepts multiple property naming conventions:
 * - lat/long, latitude/longitude (standard)
 * - y/x (Neo4j spatial format)
 * - coordinates (array format)
 * 
 * @param {Object|Array} node - Infrastructure node object or coordinate array
 * @returns {[number, number]} [Latitude, Longitude] array for Leaflet
 * @throws {Error} If valid coordinates cannot be extracted
 */
export function normalizeCoordinates(node) {
  if (!node) {
    throw new Error('Node object is required for coordinate normalization');
  }

  let latitude, longitude;

  // Handle array format [lat, long] or [long, lat]
  if (Array.isArray(node)) {
    // Assume array is already in correct format or detect based on range
    if (node.length >= 2) {
      latitude = parseFloat(node[0]);
      longitude = parseFloat(node[1]);
    }
  } else {
    // Try multiple property naming conventions in order of preference
    latitude = 
      parseFloat(node.lat ?? 
      node.latitude ?? 
      node.y ?? 
      null);

    longitude = 
      parseFloat(node.long ?? 
      node.longitude ?? 
      node.x ?? 
      null);

    // Fallback: check for coordinates array property
    if ((isNaN(latitude) || isNaN(longitude)) && node.coordinates && Array.isArray(node.coordinates)) {
      const coords = node.coordinates;
      if (coords.length >= 2) {
        latitude = parseFloat(coords[0]);
        longitude = parseFloat(coords[1]);
      }
    }
  }

  // Validate extracted values
  if (isNaN(latitude) || isNaN(longitude)) {
    throw new Error(
      `Cannot extract valid coordinates from node: ${JSON.stringify(node)}`
    );
  }

  // Validate WGS84 coordinate ranges
  if (latitude < -90 || latitude > 90) {
    throw new Error(
      `Invalid latitude ${latitude}. Must be between -90 and 90.`
    );
  }

  if (longitude < -180 || longitude > 180) {
    throw new Error(
      `Invalid longitude ${longitude}. Must be between -180 and 180.`
    );
  }

  return [latitude, longitude];
}

/**
 * Batch normalize an array of nodes
 * 
 * @param {Array} nodes - Array of node objects
 * @param {boolean} skipErrors - If true, skip nodes with invalid coordinates
 * @returns {Array} Array of [latitude, longitude] tuples
 */
export function normalizeCoordinatesBatch(nodes, skipErrors = true) {
  if (!Array.isArray(nodes)) {
    return [];
  }

  return nodes
    .map((node) => {
      try {
        return normalizeCoordinates(node);
      } catch (err) {
        if (!skipErrors) {
          throw err;
        }
        console.warn(`Skipping node due to coordinate error:`, err.message);
        return null;
      }
    })
    .filter((coord) => coord !== null);
}

/**
 * Get Leaflet-formatted center and bounds for a set of nodes
 * 
 * @param {Array} nodes - Array of infrastructure nodes
 * @returns {Object} { center: [lat, long], bounds: [[minLat, minLong], [maxLat, maxLong]] }
 */
export function getBoundsFromNodes(nodes) {
  if (!nodes || nodes.length === 0) {
    return { center: [8.2280, 124.2452], bounds: null };
  }

  const coordinates = normalizeCoordinatesBatch(nodes, true);

  if (coordinates.length === 0) {
    return { center: [8.2280, 124.2452], bounds: null };
  }

  const lats = coordinates.map((c) => c[0]);
  const longs = coordinates.map((c) => c[1]);

  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLong = Math.min(...longs);
  const maxLong = Math.max(...longs);

  const centerLat = (minLat + maxLat) / 2;
  const centerLong = (minLong + maxLong) / 2;

  return {
    center: [centerLat, centerLong],
    bounds: [
      [minLat, minLong],
      [maxLat, maxLong]
    ]
  };
}

/**
 * Polyline segment normalizer
 * Converts relationship endpoints to Leaflet-compatible coordinates
 * 
 * @param {Object} source - Source infrastructure node
 * @param {Object} target - Target infrastructure node
 * @returns {Array} [[sourceLat, sourceLong], [targetLat, targetLong]]
 */
export function normalizePolylineSegment(source, target) {
  const sourceCoords = normalizeCoordinates(source);
  const targetCoords = normalizeCoordinates(target);
  return [sourceCoords, targetCoords];
}
