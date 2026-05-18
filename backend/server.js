const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const { connectDB, closeDB } = require('./config/db');
const infrastructureRoutes = require('./routes/infrastructureRoutes');

dotenv.config();

const app = express();

app.use(cors());
app.use(express.json());

app.use('/api/infrastructure', infrastructureRoutes);

app.get('/', (req, res) => {
    res.json({ message: 'The Pulse API - Neo4j-backed infrastructure network' });
});

const PORT = process.env.PORT || 5000;

const start = async () => {
    await connectDB();
    app.listen(PORT, () => {
        console.log(`Server running on port ${PORT}`);
    });
};

process.on('SIGINT', async () => {
    await closeDB();
    process.exit(0);
});

process.on('SIGTERM', async () => {
    await closeDB();
    process.exit(0);
});

start();
