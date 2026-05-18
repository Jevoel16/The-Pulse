const neo4j = require('neo4j-driver');

let driver;

const ensureSchema = async (session) => {
    await session.run(
        `CREATE CONSTRAINT intersection_id_unique IF NOT EXISTS
         FOR (intersection:Intersection)
         REQUIRE intersection.id IS UNIQUE`
    );
};

const connectDB = async () => {
    try {
        const uri = process.env.NEO4J_URI;
        const user = process.env.NEO4J_USER;
        const password = process.env.NEO4J_PASSWORD;

        if (!uri || !user || !password) {
            throw new Error('Missing Neo4j environment variables. Check backend/.env');
        }

        driver = neo4j.driver(uri, neo4j.auth.basic(user, password));
        await driver.verifyConnectivity();

        const session = getSession();
        try {
            await ensureSchema(session);
        } finally {
            await session.close();
        }

        const serverInfo = await driver.getServerInfo();
        console.log(`Neo4j connected at ${serverInfo.address}`);
    } catch (error) {
        console.error(`Neo4j connection failed: ${error.message}`);
        process.exit(1);
    }
};

const closeDB = async () => {
    if (driver) {
        await driver.close();
        driver = undefined;
    }
};

const getDriver = () => driver;

const getSession = () => {
    if (!driver) {
        throw new Error('Neo4j driver has not been initialised');
    }

    return driver.session({
        database: process.env.NEO4J_DATABASE || 'neo4j'
    });
};

module.exports = { connectDB, closeDB, getDriver, getSession };
