const { Router } = require('express');
const { authMiddleware } = require('../middleware/auth.middleware');
const userModel = require('../models/user.model');
const accountModel = require('../models/account.model');

const accountV2Routes = Router();

// Additive v2 endpoint: resolve recipient email to { accountId, holderName } only
accountV2Routes.get('/lookup', authMiddleware, async (req, res) => {
    try {
        const rawEmail = req.query.email;
        if (!rawEmail || !String(rawEmail).trim()) {
            return res.status(400).json({ message: 'Email query parameter is required.' });
        }

        const email = String(rawEmail).trim().toLowerCase();
        if (!/^\S+@\S+\.\S+$/.test(email)) {
            return res.status(400).json({ message: 'Please provide a valid email address.' });
        }

        const user = await userModel.findOne({ email }).select('_id name').lean();
        if (!user) {
            return res.status(404).json({ message: 'No recipient found with that email address.' });
        }

        const activeAccount = await accountModel
            .findOne({ user: user._id, status: 'ACTIVE' })
            .select('_id')
            .lean();

        if (!activeAccount) {
            const anyAccount = await accountModel.exists({ user: user._id });
            if (!anyAccount) {
                return res.status(404).json({
                    message: 'Recipient does not have an account yet.'
                });
            }
            return res.status(400).json({
                message: 'Recipient account is not currently ACTIVE.'
            });
        }

        return res.status(200).json({
            accountId: activeAccount._id,
            holderName: user.name
        });
    } catch (error) {
        return res.status(500).json({
            message: 'Failed to look up recipient account.',
            error: error.message
        });
    }
});

// Additive v2 guard: enforce single account per user (409 Conflict if one already exists)
accountV2Routes.post('/', authMiddleware, async (req, res, next) => {
    try {
        const existing = await accountModel.exists({ user: req.user._id });
        if (existing) {
            return res.status(409).json({
                message: 'You already have a primary account.'
            });
        }
        return next();
    } catch (error) {
        return res.status(500).json({
            message: 'Failed to check existing accounts.',
            error: error.message
        });
    }
});

module.exports = accountV2Routes;
