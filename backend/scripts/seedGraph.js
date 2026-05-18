const dotenv = require('dotenv');
const { connectDB, closeDB, getSession } = require('../config/db');

dotenv.config();

const GRID_SIZE = Number(process.env.GRID_SIZE || 4);

const intersectionId = (row, column) => `I-${row + 1}-${column + 1}`;
const roadId = (fromId, toId) => `R-${fromId}-${toId}`;

const buildIntersections = () => {
    const intersections = [];

    for (let row = 0; row < GRID_SIZE; row += 1) {
        for (let column = 0; column < GRID_SIZE; column += 1) {
            intersections.push({
                id: intersectionId(row, column),
                name: `Intersection ${row + 1}-${column + 1}`,
                row,
                column,
                isStation: row === 0 && column === 0
            });
        }
    }

    return intersections;
};

const buildRoads = () => {
    const roads = [];

    for (let row = 0; row < GRID_SIZE; row += 1) {
        for (let column = 0; column < GRID_SIZE; column += 1) {
            const fromId = intersectionId(row, column);
            const baseTraffic = ((row * GRID_SIZE + column) % 5) + 1;
            const isNarrow = (row + column) % 3 === 0;

            if (column < GRID_SIZE - 1) {
                const toId = intersectionId(row, column + 1);
                roads.push({
                    id: roadId(fromId, toId),
                    fromId,
                    toId,
                    distance: 1,
                    traffic_level: baseTraffic,
                    is_narrow: isNarrow
                });
                roads.push({
                    id: roadId(toId, fromId),
                    fromId: toId,
                    toId: fromId,
                    distance: 1,
                    traffic_level: baseTraffic,
                    is_narrow: isNarrow
                });
            }

            if (row < GRID_SIZE - 1) {
                const toId = intersectionId(row + 1, column);
                roads.push({
                    id: roadId(fromId, toId),
                    fromId,
                    toId,
                    distance: 1.2,
                    traffic_level: (baseTraffic % 5) + 1,
                    is_narrow: !isNarrow
                });
                roads.push({
                    id: roadId(toId, fromId),
                    fromId: toId,
                    toId: fromId,
                    distance: 1.2,
                    traffic_level: (baseTraffic % 5) + 1,
                    is_narrow: !isNarrow
                });
            }
        }
    }

    return roads;
};

const seedGraph = async () => {
    await connectDB();
    const session = getSession();

    try {
        const intersections = buildIntersections();
        const roads = buildRoads();

        // Emergency routing data is inherently connected: intersections only become useful when roads link them.
        // That makes Neo4j a better fit than a relational model because path traversal is the primary query, not a join-heavy afterthought.
        for (const intersection of intersections) {
            await session.run(
                `MERGE (node:Intersection {id: $id})
                 SET node.name = $name,
                     node.row = $row,
                     node.column = $column,
                     node.isStation = $isStation,
                     node.updatedAt = $now,
                     node.createdAt = coalesce(node.createdAt, $now)`,
                {
                    ...intersection,
                    now: new Date().toISOString()
                }
            );
        }

        for (const road of roads) {
            await session.run(
                `MATCH (from:Intersection {id: $fromId})
                 MATCH (to:Intersection {id: $toId})
                 MERGE (from)-[rel:ROAD {id: $id}]->(to)
                 SET rel.distance = $distance,
                     rel.traffic_level = $traffic_level,
                     rel.is_narrow = $is_narrow,
                     rel.updatedAt = $now,
                     rel.createdAt = coalesce(rel.createdAt, $now)`,
                {
                    ...road,
                    now: new Date().toISOString()
                }
            );
        }

        console.log(`Seeded ${intersections.length} intersections and ${roads.length} roads`);
    } finally {
        await session.close();
        await closeDB();
    }
};

seedGraph().catch((error) => {
    console.error(error);
    process.exit(1);
});