const express = require("express");
const router = express.Router();
const { authMiddleware } = require("../middleware/auth");
const { sequelize } = require("../config/database");
const Contact = require("../models/Contact");
const Company = require("../models/Company");
const UserActivity = require("../models/UserActivity");
const { Op } = require("sequelize");

// Rechercher des contacts
router.get("/search", authMiddleware, async (req, res) => {
  try {
    const {
      keyword,
      jobTitle,
      department,
      decisionLevel,
      province,
      page = 1,
      limit = 20,
    } = req.query;

    const where = {};
    const include = [];

    if (keyword) {
      where[Op.or] = [
        { firstName: { [Op.iLike]: `%${keyword}%` } },
        { lastName: { [Op.iLike]: `%${keyword}%` } },
        { jobTitle: { [Op.iLike]: `%${keyword}%` } },
      ];
    }

    if (jobTitle) {
      where.jobTitle = { [Op.iLike]: `%${jobTitle}%` };
    }

    if (department) {
      where.department = department;
    }

    if (decisionLevel) {
      where.decisionLevel = decisionLevel;
    }

    if (province) {
      include.push({
        model: Company,
        where: { province },
      });
    }

    const offset = (page - 1) * limit;

    const { count, rows } = await Contact.findAndCountAll({
      where,
      include,
      limit: parseInt(limit),
      offset,
      order: [["lastName", "ASC"]],
    });

    await UserActivity.create({
      userId: req.user.id,
      activityType: "search",
      details: { type: "contact", filters: req.query },
      creditsUsed: 0,
    });

    res.json({
      total: count,
      page: parseInt(page),
      totalPages: Math.ceil(count / limit),
      contacts: rows,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Erreur lors de la recherche" });
  }
});

// Détails d'un contact
router.get("/:id", authMiddleware, async (req, res) => {
  try {
    const contact = await Contact.findByPk(req.params.id, {
      include: [Company],
    });

    if (!contact) {
      return res.status(404).json({ message: "Contact non trouvé" });
    }

    // Vérifier si le contact a consenti à la prospection
    if (!contact.consentGiven) {
      return res.status(403).json({
        message: "Ce contact n'a pas consenti à la prospection commerciale",
        canView: true, // On peut voir mais pas exporter
        contact: {
          firstName: contact.firstName,
          lastName: contact.lastName,
          jobTitle: contact.jobTitle,
          company: contact.Company?.legalName,
        },
      });
    }

    res.json(contact);
  } catch (error) {
    res.status(500).json({ message: "Erreur lors de la récupération" });
  }
});

module.exports = router;
