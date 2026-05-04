const express = require("express");
const router = express.Router();
const { authMiddleware, adminMiddleware } = require("../middleware/auth");
const User = require("../models/User");

// Obtenir les détails de l'abonnement
router.get("/my-subscription", authMiddleware, async (req, res) => {
  try {
    const user = await User.findByPk(req.user.id, {
      attributes: [
        "id",
        "email",
        "subscriptionStatus",
        "subscriptionEndDate",
        "credits",
        "role",
      ],
    });

    const daysLeft = Math.ceil(
      (new Date(user.subscriptionEndDate) - new Date()) / (1000 * 60 * 60 * 24),
    );

    res.json({
      status: user.subscriptionStatus,
      endDate: user.subscriptionEndDate,
      daysLeft: daysLeft > 0 ? daysLeft : 0,
      credits: user.credits,
      isActive:
        user.subscriptionStatus === "active" ||
        user.subscriptionStatus === "trial",
    });
  } catch (error) {
    res.status(500).json({ message: "Erreur lors de la récupération" });
  }
});

// Renouveler l'abonnement (simulation pour test)
router.post("/renew", authMiddleware, async (req, res) => {
  try {
    req.user.subscriptionStatus = "active";
    req.user.subscriptionEndDate = new Date(
      +new Date() + 365 * 24 * 60 * 60 * 1000,
    ); // 1 an
    req.user.credits += 1000; // Ajouter 1000 crédits
    await req.user.save();

    res.json({
      message: "Abonnement renouvelé avec succès",
      subscriptionEndDate: req.user.subscriptionEndDate,
      credits: req.user.credits,
    });
  } catch (error) {
    res.status(500).json({ message: "Erreur lors du renouvellement" });
  }
});

// Acheter des crédits
router.post("/buy-credits", authMiddleware, async (req, res) => {
  try {
    const { credits } = req.body;

    if (!credits || credits <= 0) {
      return res.status(400).json({ message: "Nombre de crédits invalide" });
    }

    // Simuler un paiement (à connecter avec Stripe plus tard)
    req.user.credits += credits;
    await req.user.save();

    res.json({
      message: `${credits} crédits ajoutés`,
      creditsRemaining: req.user.credits,
    });
  } catch (error) {
    res.status(500).json({ message: "Erreur lors de l'achat" });
  }
});

module.exports = router;
