const mongoose = require('mongoose');
const transactionModel = require('../models/transaction.model');
const ledgerModel = require('../models/ledger.model');
const emailService = require('../services/email.service');
const accountModel = require('../models/account.model');
async function createTransaction(req, res){
    const { fromAccount , toAccount, amount, idempotencyKey } = req.body;
    if (!fromAccount || !toAccount || !amount || !idempotencyKey) {
        return res.status(400).json({ message: "From account, to account, amount, and idempotency key are required." });
    }
    const fromUserAccount = await accountModel.findOne({
        _id: fromAccount,
    })
    const toUserAccount = await accountModel.findOne({
        _id: toAccount,
    })
    if (!fromUserAccount || !toUserAccount) {
        return res.status(404).json({ message: "One or both accounts not found." });
    }

const isTransactionAlreadyExists = await transactionModel.findOne({ 
    idempotencyKey:idempotencyKey });
    if (isTransactionAlreadyExists) {
        if (isTransactionAlreadyExists.status === "COMPLETED") {
            return res.status(200).json({ message: "Transaction already completed.", transaction: isTransactionAlreadyExists });
        }
        if (isTransactionAlreadyExists.status === "PENDING") {
            return res.status(202).json({ message: "Transaction is still pending." });
        }
        if (isTransactionAlreadyExists.status === "FAILED") {
            return res.status(400).json({ message: "Transaction has failed previously.please retry." });
        }
        if (isTransactionAlreadyExists.status === "REVERSED") {
            return res.status(400).json({ message: "Transaction has been reversed previously.please retry." });
        }


        if(fromUserAccount.status!=="ACTIVE" || toUserAccount.status!=="ACTIVE"){
            return res.status(400).json({ message: "Both accounts must be active." });
        }
    }
    const balance = await fromUserAccount.getBalance();
    if (balance < amount) {
        return res.status(400).json({ message: `Insufficient balance in the from account.Current balance is ${balance}. Requested amount is ${amount}.` });
    } 
    let transaction;
    try {
    const session = await mongoose.startSession();
    session.startTransaction();
             transaction=(await transactionModel.create([{
                fromAccount,
                toAccount,
                amount,
                idempotencyKey,
                status: "PENDING"
            }], { session }))[0];
    const debitLedgerEntry = await ledgerModel.create([{
        account: fromAccount,
        amount: amount,
        type: "DEBIT",
        transaction: transaction._id
    }], { session });
     await (()=> { return new Promise((resolve) => setTimeout(resolve, 15*1000))})();
    const creditLedgerEntry = await ledgerModel.create([{
        account: toAccount,
        amount: amount,
        type: "CREDIT",
        transaction: transaction._id
    }], { session });
    await transactionModel.findOneAndUpdate({ _id: transaction._id }, { status: "COMPLETED" }, { session });
    
    await session.commitTransaction();
    session.endSession();
} catch (error) {
    return res.status(400).json({ message: "Transaction is pending due to some issue.please retry after sometime.", error: error.message });
}
    await emailService.sendTransactionEmail(
        req.user.email, req.user.name,amount, fromUserAccount._id, toUserAccount._id, transaction._id
    );
    return res.status(201).json({ message: "Transaction completed successfully.", transaction: transaction });
}
async function createInitialFundsTransaction(req, res){
    const { toAccount, amount, idempotencyKey } = req.body;
    if (!toAccount || !amount || !idempotencyKey) {
        return res.status(400).json({ message: "To account, amount, and idempotency key are required." });
    }
    const toUserAccount = await accountModel.findOne({
        _id: toAccount,
    })
    if (!toUserAccount) {
        return res.status(404).json({ message: "To account not found." });
    }
    const fromUserAccount = await accountModel.findOne({
        
        user: req.user._id
    })
    if (!fromUserAccount) {
        return res.status(404).json({ message: "System user account not found." });
    }
    const session = await mongoose.startSession();
    session.startTransaction();
    const transaction=new  transactionModel({
        fromAccount: fromUserAccount._id,
        toAccount,
        amount,
        idempotencyKey,
        status: "PENDING"
    } );

    const debitLedgerEntry = await ledgerModel.create([{
        account: fromUserAccount._id,
        amount: amount,
        type: "DEBIT",
        transaction: transaction._id
    }], { session });
   
    const creditLedgerEntry = await ledgerModel.create([{
        account: toAccount,
        amount: amount,
        type: "CREDIT",
        transaction: transaction._id}], { session });
        transaction.status = "COMPLETED";
        await transaction.save({ session });
        await session.commitTransaction();
        session.endSession();
        return res.status(201).json({ message: "Initial funds transaction completed successfully.", transaction: transaction });
}
module.exports = {
    createTransaction,createInitialFundsTransaction
};