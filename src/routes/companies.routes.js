const express = require("express");
const router = express.Router();
const { authMiddleware } = require("../middleware/auth");
const { sequelize } = require("../config/database");
const Company = require("../models/Company");
const UserActivity = require("../models/UserActivity");
const { Op } = require("sequelize");

// Route de test pour la carte (sans auth - temporaire)
router.get("/map-test", async (req, res) => {
  try {
    console.log("📍 Route map-test appelée");

    const results = await sequelize.query(
      `
      SELECT id, "legalName", city, province, "industryName", 
             "geoLocation"->>'latitude' as latitude, 
             "geoLocation"->>'longitude' as longitude 
      FROM "Companies" 
      WHERE "geoLocation" IS NOT NULL 
      LIMIT 500
    `,
      { type: sequelize.QueryTypes.SELECT },
    );

    const valid = results.filter((c) => c.latitude && c.longitude);
    console.log(`📍 ${valid.length} entreprises trouvées`);
    res.json(valid);
  } catch (error) {
    console.error("❌ Erreur:", error.message);
    res.status(500).json({ error: error.message });
  }
});

// Rechercher des entreprises avec filtres
router.get("/search", authMiddleware, async (req, res) => {
  try {
    const {
      keyword,
      province,
      industry,
      employeeMin,
      employeeMax,
      revenueMin,
      revenueMax,
      postalCode, // ← AJOUTE CETTE LIGNE
      radius, // ← AJOUTE CETTE LIGNE (pour recherche par rayon)
      legalStatus, // ← DOIT ÊTRE PRÉSENT
      page = 1,
      limit = 20,
    } = req.query;

    // Construire les filtres
    const where = {};

    if (keyword) {
      where[Op.or] = [
        { legalName: { [Op.iLike]: `%${keyword}%` } },
        { tradeName: { [Op.iLike]: `%${keyword}%` } },
      ];
    }

    if (province) {
      where.province = province;
    }

    if (industry) {
      where.industryCode = industry;
    }

    if (employeeMin || employeeMax) {
      where.employeeCount = {};
      if (employeeMin) where.employeeCount[Op.gte] = parseInt(employeeMin);
      if (employeeMax) where.employeeCount[Op.lte] = parseInt(employeeMax);
    }

    if (revenueMin || revenueMax) {
      where.revenue = {};
      if (revenueMin) where.revenue[Op.gte] = parseFloat(revenueMin);
      if (revenueMax) where.revenue[Op.lte] = parseFloat(revenueMax);
    }

    // Ajoute le filtre code postal
    if (postalCode) {
      where.postalCode = { [Op.iLike]: `${postalCode}%` };
    }

    // Ajoute le filtre legalStatus (RENA)
    if (legalStatus) {
      console.log("🔍 Filtre legalStatus:", legalStatus);
      if (legalStatus === "non_admissible") {
        where.legalStatus = "Non admissible";
      } else if (legalStatus === "admissible") {
        where.legalStatus = { [Op.ne]: "Non admissible" };
      }
    }

    // Ajoute la recherche par rayon (si implémentée plus tard)
    if (radius && latitude && longitude) {
      // Recherche par géolocalisation (à venir)
    }

    const offset = (page - 1) * limit;

    const { count, rows } = await Company.findAndCountAll({
      where,
      limit: parseInt(limit),
      offset,
      order: [["legalName", "ASC"]],
    });

    // Logger l'activité de recherche
    await UserActivity.create({
      userId: req.user.id,
      activityType: "search",
      details: req.query,
      creditsUsed: 1,
    });

    // Déduire 1 crédit par recherche
    // req.user.credits -= 1;
    // await req.user.save();

    res.json({
      total: count,
      page: parseInt(page),
      totalPages: Math.ceil(count / limit),
      companies: rows,
      creditsRemaining: req.user.credits,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Erreur lors de la recherche" });
  }
});

// Détails d'une entreprise
router.get("/:id", authMiddleware, async (req, res) => {
  try {
    const company = await Company.findByPk(req.params.id);

    if (!company) {
      return res.status(404).json({ message: "Entreprise non trouvée" });
    }

    await UserActivity.create({
      userId: req.user.id,
      activityType: "view_company",
      details: { companyId: company.id, companyName: company.legalName },
      creditsUsed: 0,
    });

    res.json(company);
  } catch (error) {
    res.status(500).json({ message: "Erreur lors de la récupération" });
  }
});

// Exporter CSV (consomme des crédits)
router.post("/export", authMiddleware, async (req, res) => {
  try {
    const { companyIds } = req.body;
    const exportCost = companyIds.length;

    if (req.user.credits < exportCost) {
      return res.status(403).json({
        message: "Crédits insuffisants. Veuillez acheter plus de crédits.",
        creditsNeeded: exportCost,
        creditsAvailable: req.user.credits,
      });
    }

    const companies = await Company.findAll({
      where: { id: companyIds },
    });

    // Générer CSV
    let csv =
      "Nom légal,Nom commercial,NEQ,Province,Secteur,Employés,Revenue,Site web\n";
    companies.forEach((company) => {
      csv += `"${company.legalName}","${company.tradeName || ""}","${company.businessNumber || ""}","${company.province || ""}","${company.industryName || ""}","${company.employeeCount || ""}","${company.revenue || ""}","${company.website || ""}"\n`;
    });

    // Déduire les crédits
    req.user.credits -= exportCost;
    await req.user.save();

    // await UserActivity.create({
    // userId: req.user.id,
    // activityType: "export",
    // details: { count: companyIds.length },
    //creditsUsed: exportCost,
    // });

    res.json({
      csv,
      creditsRemaining: req.user.credits,
    });
  } catch (error) {
    res.status(500).json({ message: "Erreur lors de l'export" });
  }
});

// Autocomplétion des noms d'entreprises
router.get("/autocomplete", authMiddleware, async (req, res) => {
  try {
    const { q, limit = 10 } = req.query;

    if (!q || q.length < 2) {
      return res.json([]);
    }

    const companies = await Company.findAll({
      where: {
        legalName: { [Op.iLike]: `${q}%` },
      },
      attributes: ["id", "legalName", "city", "province"],
      limit: parseInt(limit),
      order: [["legalName", "ASC"]],
    });

    res.json(companies);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Récupérer les entreprises géolocalisées pour la carte
router.get("/geolocated", authMiddleware, async (req, res) => {
  try {
    const { limit = 1000, province } = req.query;

    console.log("📍 Route geolocated appelée");

    // Requête simple avec sequelize
    const where = {};
    where.geoLocation = { [Op.ne]: null };

    if (province) {
      where.province = province;
    }

    const companies = await Company.findAll({
      where,
      attributes: [
        "id",
        "legalName",
        "city",
        "province",
        "industryName",
        "geoLocation",
      ],
      limit: parseInt(limit),
      order: [["legalName", "ASC"]],
    });

    console.log(`📍 ${companies.length} entreprises trouvées`);

    // Transformer les données
    const result = companies
      .map((c) => {
        let lat = null,
          lng = null;
        if (c.geoLocation) {
          lat = c.geoLocation.latitude;
          lng = c.geoLocation.longitude;
        }
        return {
          id: c.id,
          legalName: c.legalName,
          city: c.city,
          province: c.province,
          industryName: c.industryName,
          latitude: lat,
          longitude: lng,
        };
      })
      .filter((c) => c.latitude && c.longitude);

    console.log(`📍 ${result.length} entreprises formatées`);
    res.json(result);
  } catch (error) {
    console.error("❌ Erreur:", error);
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
