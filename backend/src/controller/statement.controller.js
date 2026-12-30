const mongoose = require('mongoose');
const accountModel = require('../models/account.model');
const transactionModel = require('../models/transaction.model');

const VALID_STATUSES = ['PENDING', 'COMPLETED', 'FAILED', 'REVERSED'];
const VALID_TYPES = ['DEBIT', 'CREDIT'];

async function getUserAccountIds(userId) {
    const accounts = await accountModel.find({ user: userId }).select('_id').lean();
    return accounts.map((acc) => acc._id);
}

async function findAuthorizedTransaction(transactionId, userId) {
    if (!mongoose.Types.ObjectId.isValid(transactionId)) {
        return { errorStatus: 400, errorMessage: 'Invalid transaction ID.' };
    }

    const transaction = await transactionModel.findById(transactionId).lean();
    if (!transaction) {
        return { errorStatus: 404, errorMessage: 'Transaction not found.' };
    }

    const accountIds = await getUserAccountIds(userId);
    const ownedSet = new Set(accountIds.map((id) => String(id)));

    const ownsFrom = ownedSet.has(String(transaction.fromAccount));
    const ownsTo = ownedSet.has(String(transaction.toAccount));

    if (!ownsFrom && !ownsTo) {
        return {
            errorStatus: 403,
            errorMessage: 'Forbidden access. You do not own either account in this transaction.'
        };
    }

    return { transaction };
}

async function getTransactions(req, res) {
    try {
        const rawPage = req.query.page !== undefined ? Number(req.query.page) : 1;
        const rawLimit = req.query.limit !== undefined ? Number(req.query.limit) : 20;

        if (!Number.isInteger(rawPage) || rawPage < 1) {
            return res.status(400).json({ message: 'page must be a positive integer.' });
        }
        if (!Number.isInteger(rawLimit) || rawLimit < 1 || rawLimit > 100) {
            return res.status(400).json({ message: 'limit must be an integer between 1 and 100.' });
        }

        const page = rawPage;
        const limit = rawLimit;
        const skip = (page - 1) * limit;

        const { status, type, startDate, endDate } = req.query;

        const accountIds = await getUserAccountIds(req.user._id);
        if (accountIds.length === 0) {
            return res.status(200).json({
                transactions: [],
                pagination: {
                    page,
                    limit,
                    total: 0,
                    totalPages: 0
                }
            });
        }

        const filter = {};

        if (type !== undefined) {
            const normalizedType = String(type).toUpperCase();
            if (!VALID_TYPES.includes(normalizedType)) {
                return res.status(400).json({
                    message: 'type must be either DEBIT or CREDIT.'
                });
            }
            if (normalizedType === 'DEBIT') {
                filter.fromAccount = { $in: accountIds };
            } else {
                filter.toAccount = { $in: accountIds };
            }
        } else {
            filter.$or = [
                { fromAccount: { $in: accountIds } },
                { toAccount: { $in: accountIds } }
            ];
        }

        if (status !== undefined) {
            const normalizedStatus = String(status).toUpperCase();
            if (!VALID_STATUSES.includes(normalizedStatus)) {
                return res.status(400).json({
                    message: 'status must be one of PENDING, COMPLETED, FAILED, or REVERSED.'
                });
            }
            filter.status = normalizedStatus;
        }

        if (startDate !== undefined || endDate !== undefined) {
            const createdAtFilter = {};
            if (startDate !== undefined) {
                const parsedStart = new Date(startDate);
                if (Number.isNaN(parsedStart.getTime())) {
                    return res.status(400).json({ message: 'Invalid startDate.' });
                }
                createdAtFilter.$gte = parsedStart;
            }
            if (endDate !== undefined) {
                const parsedEnd = new Date(endDate);
                if (Number.isNaN(parsedEnd.getTime())) {
                    return res.status(400).json({ message: 'Invalid endDate.' });
                }
                createdAtFilter.$lte = parsedEnd;
            }
            if (
                createdAtFilter.$gte &&
                createdAtFilter.$lte &&
                createdAtFilter.$gte > createdAtFilter.$lte
            ) {
                return res.status(400).json({
                    message: 'startDate must be earlier than or equal to endDate.'
                });
            }
            filter.createdAt = createdAtFilter;
        }

        const ownedSet = new Set(accountIds.map((id) => String(id)));

        const [rows, total] = await Promise.all([
            transactionModel.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
            transactionModel.countDocuments(filter)
        ]);

        const transactions = rows.map((tx) => {
            const isFromOwned = ownedSet.has(String(tx.fromAccount));
            const isToOwned = ownedSet.has(String(tx.toAccount));
            let entryType = 'CREDIT';
            if (isFromOwned && isToOwned) {
                entryType = 'INTERNAL';
            } else if (isFromOwned) {
                entryType = 'DEBIT';
            }
            return {
                ...tx,
                type: entryType
            };
        });

        return res.status(200).json({
            transactions,
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit)
            }
        });
    } catch (error) {
        return res.status(500).json({
            message: 'Failed to retrieve transactions.',
            error: error.message
        });
    }
}

async function getTransactionById(req, res) {
    try {
        const result = await findAuthorizedTransaction(req.params.id, req.user._id);
        if (result.errorStatus) {
            return res.status(result.errorStatus).json({ message: result.errorMessage });
        }

        return res.status(200).json({ transaction: result.transaction });
    } catch (error) {
        return res.status(500).json({
            message: 'Failed to retrieve transaction.',
            error: error.message
        });
    }
}

async function getTransactionReceipt(req, res) {
    try {
        const result = await findAuthorizedTransaction(req.params.id, req.user._id);
        if (result.errorStatus) {
            return res.status(result.errorStatus).json({ message: result.errorMessage });
        }

        const tx = result.transaction;
        return res.status(200).json({
            transactionId: tx._id,
            fromAccount: tx.fromAccount,
            toAccount: tx.toAccount,
            amount: tx.amount,
            currency: 'INR',
            status: tx.status,
            createdAt: tx.createdAt
        });
    } catch (error) {
        return res.status(500).json({
            message: 'Failed to retrieve transaction receipt.',
            error: error.message
        });
    }
}

module.exports = {
    getTransactions,
    getTransactionById,
    getTransactionReceipt
};
