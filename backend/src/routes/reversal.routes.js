const { Router } = require('express');
const { authSystemUserMiddleware } = require('../middleware/auth.middleware');
const reversalController = require('../controller/reversal.controller');

const reversalRoutes = Router();

reversalRoutes.post('/:id/reverse', authSystemUserMiddleware, reversalController.reverseTransaction);

module.exports = reversalRoutes;
