const jwt = require("jsonwebtoken");
const { sequelize } = require("../config/database");
const User = require("../models/User");

const authMiddleware = async (req, res, next) => {
  try {
    const token = req.header("Authorization")?.replace("Bearer ", "");

    if (!token) {
      throw new Error();
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findByPk(decoded.id);

    if (!user) {
      throw new Error();
    }

    // Vérifier si l'abonnement est actif
    if (
      user.subscriptionStatus !== "active" &&
      user.subscriptionStatus !== "trial"
    ) {
      return res.status(403).json({
        message: "Abonnement expiré. Veuillez renouveler votre abonnement.",
        code: "SUBSCRIPTION_EXPIRED",
      });
    }

    req.user = user;
    req.token = token;
    next();
  } catch (error) {
    res.status(401).json({ message: "Veuillez vous authentifier" });
  }
};

const adminMiddleware = async (req, res, next) => {
  if (req.user.role !== "admin") {
    return res.status(403).json({ message: "Accès administrateur requis" });
  }
  next();
};

module.exports = { authMiddleware, adminMiddleware };
