const mongoose = require('mongoose');
const accountModel = require('../models/account.model');

async function transferGuards(req, res, next) {
    try {
        const { fromAccount, toAccount, amount } = req.body || {};

        if (!fromAccount || !toAccount || amount === undefined || amount === null) {
            return res.status(400).json({
                message: 'fromAccount, toAccount, and amount are required.'
            });
        }

        if (
            !mongoose.Types.ObjectId.isValid(fromAccount) ||
            !mongoose.Types.ObjectId.isValid(toAccount)
        ) {
            return res.status(400).json({
                message: 'fromAccount and toAccount must be valid ObjectIds.'
            });
        }

        if (String(fromAccount) === String(toAccount)) {
            return res.status(400).json({
                message: 'fromAccount and toAccount must be different accounts.'
            });
        }

        const numericAmount = Number(amount);
        if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
            return res.status(400).json({
                message: 'amount must be a finite number greater than 0.'
            });
        }

        const [fromUserAccount, toUserAccount] = await Promise.all([
            accountModel.findById(fromAccount),
            accountModel.findById(toAccount)
        ]);

        if (!fromUserAccount || !toUserAccount) {
            return res.status(404).json({
                message: 'One or both accounts not found.'
            });
        }

        if (!req.user || !req.user._id) {
            return res.status(401).json({
                message: 'Unauthorized access. User context is missing.'
            });
        }

        if (
            !req.user.systemUser &&
            String(fromUserAccount.user) !== String(req.user._id)
        ) {
            return res.status(403).json({
                message: 'Forbidden access. fromAccount does not belong to the authenticated user.'
            });
        }

        if (fromUserAccount.status !== 'ACTIVE' || toUserAccount.status !== 'ACTIVE') {
            return res.status(400).json({
                message: 'Both accounts must have status ACTIVE.'
            });
        }

        // Prevent normal transfers from overdrawing below ₹0.
        // System funding accounts (req.user.systemUser) are exempt.
        if (!req.user.systemUser) {
            const currentBalance = await fromUserAccount.getBalance();
            if (currentBalance < numericAmount) {
                return res.status(400).json({
                    message: `Insufficient balance. Current balance is ₹${currentBalance}, requested amount is ₹${numericAmount}.`
                });
            }
        }

        return next();
    } catch (error) {
        return res.status(500).json({
            message: 'Failed to validate transfer preconditions.',
            error: error.message
        });
    }
}

module.exports = { transferGuards };
