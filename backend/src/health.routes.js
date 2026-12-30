const { Router } = require('express');
const mongoose = require('mongoose');

const healthRoutes = Router();

const READY_STATE_LABELS = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting'
};

healthRoutes.get('/health', (req, res) => {
    const readyState = mongoose.connection.readyState;
    const isHealthy = readyState === 1;

    return res.status(isHealthy ? 200 : 503).json({
        status: isHealthy ? 'ok' : 'degraded',
        readyState,
        dbState: READY_STATE_LABELS[readyState] || 'unknown'
    });
});

module.exports = healthRoutes;
