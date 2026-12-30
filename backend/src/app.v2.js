const express = require('express');
const cookieParser = require('cookie-parser');

const authRouter = require('./routes/auth.routes');
const accountV2Routes = require('./routes/account.v2.routes');
const accountRouter = require('./routes/account.routes');
const transactionRoutes = require('./routes/transaction.routes');
const statementRoutes = require('./routes/statement.routes');
const reversalRoutes = require('./routes/reversal.routes');
const healthRoutes = require('./health.routes');

const { authMiddleware } = require('./middleware/auth.middleware');
const { transferGuards } = require('./middleware/transferGuards.middleware');
const transactionController = require('./controller/transaction.controller');

const app = express();

app.use(express.json());
app.use(cookieParser());

// Health check
app.use('/', healthRoutes);

// Existing routers (with additive v2 account lookup & single-account guard)
app.use('/api/auth', authRouter);
app.use('/api/accounts', accountV2Routes);
app.use('/api/accounts', accountRouter);

// Guarded wrapper route for transfer creation (must precede transactionRoutes)
app.post(
    '/api/transactions',
    authMiddleware,
    transferGuards,
    transactionController.createTransaction
);

// Additive statement, receipt, and reversal routes
app.use('/api/transactions', statementRoutes);
app.use('/api/transactions', reversalRoutes);

// Existing transaction routes (preserves /api/transactions/system/initial-funds)
app.use('/api/transactions', transactionRoutes);

module.exports = app;
