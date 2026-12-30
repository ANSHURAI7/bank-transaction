const userModel = require('../models/user.model');
const tokenBlackListModel=require('../models/blacklist.model')
const jwt = require('jsonwebtoken');

async function authMiddleware(req, res, next) {
    const token = req.cookies.token || req.headers.authorization?.split(" ")[1];
    if (!token) {
        return res.status(401).json({ message: "Unauthorized access. Token is missing." });
    }
    const isBlacklisted= await tokenBlackListModel.findOne({ token})
    if(isBlacklisted){
        return res.status(401).json({
            message:"Unauthorized access. Token is invalid"
        })
    }
    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        
        const user = await userModel.findById(decoded.id);
        req.user = user;
        return next();
    } catch (error) {
        return res.status(401).json({ message: "Unauthorized access. Invalid token." });
    }
}
async function authSystemUserMiddleware(req, res, next) {
    const token = req.cookies.token || req.headers.authorization?.split(" ")[1];
    if (!token) {
        return res.status(401).json({ message: "Unauthorized access. Token is missing." });
        
    
    }
     const isBlacklisted= await tokenBlackListModel.findOne({ token})
    if(isBlacklisted){
        return res.status(401).json({
            message:"Unauthorized access. Token is invalid"
        })
    }
    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        const user = await userModel.findById(decoded.id).select('+systemUser');
        if(!user.systemUser){
            return res.status(403).json({ message: "Forbidden access. User is not a system user." });
        }
        req.user = user;
        return next();
    } catch (error) {
        return res.status(401).json({ message: "Unauthorized access. Invalid token." });
    }
}
module.exports = {authMiddleware,authSystemUserMiddleware};