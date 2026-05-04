const express = require("express");
const router = express.Router();
const { authMiddleware, adminMiddleware } = require("../middleware/auth");
const User = require("../models/User");
const Company = require("../models/Company");
const Contact = require("../models/Contact");
const UserActivity = require("../models/UserActivity");
const { sequelize } = require("../config/database");

// Statistiques avancées
router.get(
  "/advanced-stats",
  authMiddleware,
  adminMiddleware,
  async (req, res) => {
    try {
      const totalUsers = await User.count();
      const activeSubscriptions = await User.count({
        where: { subscriptionStatus: "active" },
      });
      const trialUsers = await User.count({
        where: { subscriptionStatus: "trial" },
      });
      const expiredUsers = await User.count({
        where: { subscriptionStatus: "expired" },
      });

      const totalCompanies = await Company.count();
      const totalContacts = await Contact.count();
      const totalSearches = await UserActivity.count({
        where: { activityType: "search" },
      });
      const totalExports = await UserActivity.count({
        where: { activityType: "export" },
      });

      const recentActivities = await UserActivity.findAll({
        limit: 10,
        order: [["createdAt", "DESC"]],
        include: [
          { model: User, attributes: ["email", "firstName", "lastName"] },
        ],
      });

      res.json({
        users: { totalUsers, activeSubscriptions, trialUsers, expiredUsers },
        data: { totalCompanies, totalContacts, totalSearches, totalExports },
        recentActivities,
      });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  },
);

// Statistiques RENA
router.get("/rena-stats", authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const stats = await sequelize.query(
      `
      SELECT 
        "legalStatusCategory", 
        COUNT(*) as total,
        COUNT(*) * 100.0 / (SELECT COUNT(*) FROM "Companies" WHERE "legalStatus" = 'Non admissible') as percentage
      FROM "Companies" 
      WHERE "legalStatus" = 'Non admissible'
      GROUP BY "legalStatusCategory"
      ORDER BY total DESC
    `,
      { type: sequelize.QueryTypes.SELECT },
    );

    const infractions = await sequelize.query(
      `
      SELECT 
        SUBSTRING("legalStatusReason" FROM 1 FOR 50) as reason,
        COUNT(*) as total
      FROM "Companies" 
      WHERE "legalStatus" = 'Non admissible' AND "legalStatusReason" IS NOT NULL
      GROUP BY reason
      ORDER BY total DESC
      LIMIT 10
    `,
      { type: sequelize.QueryTypes.SELECT },
    );

    res.json({ stats, infractions });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Liste des utilisateurs
router.get("/users", authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const users = await User.findAll({
      attributes: { exclude: ["password"] },
      order: [["createdAt", "DESC"]],
    });
    res.json(users);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Modifier un utilisateur
router.put("/users/:id", authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { role, subscriptionStatus, credits } = req.body;
    const user = await User.findByPk(req.params.id);
    if (!user)
      return res.status(404).json({ message: "Utilisateur non trouvé" });

    if (role) user.role = role;
    if (subscriptionStatus) user.subscriptionStatus = subscriptionStatus;
    if (credits !== undefined) user.credits = credits;
    await user.save();

    res.json({
      message: "Utilisateur mis à jour",
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        subscriptionStatus: user.subscriptionStatus,
        credits: user.credits,
      },
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Récupérere les alertes de statut
router.get("/alerts", authMiddleware, adminMiddleware, async (req, res) => {
  const alerts = await sequelize.query(
    `
    SELECT a.*, c."legalName", c.businessNumber
    FROM "StatusAlerts" a
    JOIN "Companies" c ON a."companyId" = c.id
    WHERE a."isRead" = false
    ORDER BY a."alertDate" DESC
  `,
    { type: sequelize.QueryTypes.SELECT },
  );
  res.json(alerts);
});

// Export des données
router.post("/export", authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { entityType } = req.body;
    let data, filename;

    switch (entityType) {
      case "users":
        data = await User.findAll({ attributes: { exclude: ["password"] } });
        filename = "users_export.csv";
        break;
      case "companies":
        data = await Company.findAll({ limit: 10000 });
        filename = "companies_export.csv";
        break;
      case "activities":
        data = await UserActivity.findAll({
          limit: 10000,
          include: [{ model: User, attributes: ["email"] }],
        });
        filename = "activities_export.csv";
        break;
      default:
        return res.status(400).json({ message: "Type invalide" });
    }

    if (!data || data.length === 0) {
      return res.json({ csv: "", message: "Aucune donnée à exporter" });
    }

    const headers = Object.keys(data[0].dataValues || data[0]);
    let csv = headers.join(",") + "\n";

    data.forEach((item) => {
      const row = headers
        .map((header) => {
          let value = item[header];
          if (value && typeof value === "object") value = JSON.stringify(value);
          if (value && value.toString().includes(",")) value = `"${value}"`;
          return value || "";
        })
        .join(",");
      csv += row + "\n";
    });

    res.json({ csv, filename });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

module.exports = router;
