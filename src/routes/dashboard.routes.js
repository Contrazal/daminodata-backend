const express = require("express");
const router = express.Router();
const { authMiddleware } = require("../middleware/auth");
const UserActivity = require("../models/UserActivity");
const { sequelize } = require("../config/database");

// Statistiques du tableau de bord
router.get("/stats", authMiddleware, async (req, res) => {
  try {
    const searchesCount = await UserActivity.count({
      where: { userId: req.user.id, activityType: "search" },
    });

    const companiesViewed = await UserActivity.count({
      where: { userId: req.user.id, activityType: "view_company" },
    });

    const contactsExported = await UserActivity.count({
      where: { userId: req.user.id, activityType: "export" },
    });

    const creditsUsed = await UserActivity.sum("creditsUsed", {
      where: { userId: req.user.id },
    });

    res.json({
      searchesCount,
      companiesViewed,
      contactsExported,
      creditsUsed: creditsUsed || 0,
    });
  } catch (error) {
    console.error(error);
    res
      .status(500)
      .json({ message: "Erreur lors de la récupération des stats" });
  }
});

// Activités récentes
router.get("/activities", authMiddleware, async (req, res) => {
  try {
    const activities = await UserActivity.findAll({
      where: { userId: req.user.id },
      order: [["createdAt", "DESC"]],
      limit: 10,
    });

    const formattedActivities = activities.map((activity) => ({
      type: activity.activityType,
      description: getActivityDescription(activity),
      date: activity.createdAt,
    }));

    res.json(formattedActivities);
  } catch (error) {
    res
      .status(500)
      .json({ message: "Erreur lors de la récupération des activités" });
  }
});

function getActivityDescription(activity) {
  switch (activity.activityType) {
    case "search":
      return `Recherche effectuée`;
    case "view_company":
      return `Consultation d'une entreprise`;
    case "view_contact":
      return `Consultation d'un contact`;
    case "export":
      return `Export de ${activity.details?.count || 0} contacts`;
    case "login":
      return `Connexion à votre compte`;
    default:
      return `Activité`;
  }
}

module.exports = router;
