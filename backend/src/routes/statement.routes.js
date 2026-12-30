const { Router } = require('express');
const { authMiddleware } = require('../middleware/auth.middleware');
const statementController = require('../controller/statement.controller');

const statementRoutes = Router();

statementRoutes.get('/', authMiddleware, statementController.getTransactions);
statementRoutes.get('/:id/receipt', authMiddleware, statementController.getTransactionReceipt);
statementRoutes.get('/:id', authMiddleware, statementController.getTransactionById);

module.exports = statementRoutes;
