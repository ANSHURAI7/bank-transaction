const mongoose = require('mongoose');
const transactionModel = require('../models/transaction.model');
const ledgerModel = require('../models/ledger.model');

async function reverseTransaction(req, res) {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({ message: 'Invalid transaction ID.' });
    }

    const session = await mongoose.startSession();
    try {
        session.startTransaction();

        const originalTransaction = await transactionModel.findById(id).session(session);
        if (!originalTransaction) {
            await session.abortTransaction();
            return res.status(404).json({ message: 'Transaction not found.' });
        }

        if (originalTransaction.status !== 'COMPLETED') {
            await session.abortTransaction();
            return res.status(400).json({
                message: `Only COMPLETED transactions can be reversed. Current status is ${originalTransaction.status}.`
            });
        }

        const updatedOriginal = await transactionModel.findOneAndUpdate(
            { _id: originalTransaction._id, status: 'COMPLETED' },
            { status: 'REVERSED' },
            { new: true, session }
        );

        if (!updatedOriginal) {
            await session.abortTransaction();
            return res.status(409).json({
                message: 'Transaction could not be reversed because it is no longer COMPLETED.'
            });
        }

        const [reversalTransaction] = await transactionModel.create(
            [
                {
                    fromAccount: originalTransaction.toAccount,
                    toAccount: originalTransaction.fromAccount,
                    amount: originalTransaction.amount,
                    idempotencyKey: `reversal:${originalTransaction._id}`,
                    status: 'COMPLETED'
                }
            ],
            { session }
        );

        // Append-only double-entry reversal: insert opposite DEBIT/CREDIT rows
        // without modifying or deleting any existing ledger entries.
        await ledgerModel.create(
            [
                {
                    account: originalTransaction.toAccount,
                    amount: originalTransaction.amount,
                    type: 'DEBIT',
                    transaction: reversalTransaction._id
                },
                {
                    account: originalTransaction.fromAccount,
                    amount: originalTransaction.amount,
                    type: 'CREDIT',
                    transaction: reversalTransaction._id
                }
            ],
            { session, ordered: true }
        );

        await session.commitTransaction();

        return res.status(201).json({
            message: 'Transaction reversed successfully.',
            originalTransaction: updatedOriginal,
            reversalTransaction
        });
    } catch (error) {
        if (session.inTransaction()) {
            await session.abortTransaction();
        }
        if (error && error.code === 11000) {
            return res.status(409).json({
                message: 'Transaction has already been reversed.',
                error: error.message
            });
        }
        return res.status(500).json({
            message: 'Failed to reverse transaction.',
            error: error.message
        });
    } finally {
        await session.endSession();
    }
}

module.exports = { reverseTransaction };
