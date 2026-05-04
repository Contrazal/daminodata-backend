const express = require("express");
const router = express.Router();
const jwt = require("jsonwebtoken");
const { sequelize } = require("../config/database");
const User = require("../models/User");
const { authMiddleware } = require("../middleware/auth"); // ← AJOUTE CETTE LIGNE

// Inscription
router.post("/register", async (req, res) => {
  try {
    const { email, password, firstName, lastName, company, phone } = req.body;

    // Vérifier si l'utilisateur existe
    const existingUser = await User.findOne({ where: { email } });
    if (existingUser) {
      return res.status(400).json({ message: "Cet email est déjà utilisé" });
    }

    // Créer l'utilisateur
    const user = await User.create({
      email,
      password,
      firstName,
      lastName,
      company,
      phone,
      subscriptionStatus: "trial",
      subscriptionEndDate: new Date(+new Date() + 7 * 24 * 60 * 60 * 1000), // 7 jours
    });

    const { sendWelcomeEmail } = require("../services/email.service");
    // Après avoir créé l'utilisateur
    try {
      await sendWelcomeEmail(user);
    } catch (err) {
      console.error("Erreur envoi email:", err.message);
    }

    // Générer token JWT
    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: "30d" },
    );

    res.status(201).json({
      message: "Inscription réussie",
      token,
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
        subscriptionStatus: user.subscriptionStatus,
        subscriptionEndDate: user.subscriptionEndDate,
        credits: user.credits,
      },
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Erreur lors de l'inscription" });
  }
});

// Connexion
router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ where: { email } });
    if (!user) {
      return res
        .status(401)
        .json({ message: "Email ou mot de passe incorrect" });
    }

    const isValidPassword = await user.validatePassword(password);
    if (!isValidPassword) {
      return res
        .status(401)
        .json({ message: "Email ou mot de passe incorrect" });
    }

    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: "30d" },
    );

    res.json({
      message: "Connexion réussie",
      token,
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
        subscriptionStatus: user.subscriptionStatus,
        subscriptionEndDate: user.subscriptionEndDate,
        credits: user.credits,
      },
    });
  } catch (error) {
    res.status(500).json({ message: "Erreur lors de la connexion" });
  }
});

// Vérifier token
router.get("/verify", async (req, res) => {
  try {
    const token = req.header("Authorization")?.replace("Bearer ", "");
    if (!token) {
      return res.status(401).json({ valid: false });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findByPk(decoded.id);

    if (!user) {
      return res.status(401).json({ valid: false });
    }

    res.json({
      valid: true,
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        subscriptionStatus: user.subscriptionStatus,
        credits: user.credits,
      },
    });
  } catch (error) {
    res.status(401).json({ valid: false });
  }
});

// Récupérer les infos de l'utilisateur connecté
router.get("/me", authMiddleware, async (req, res) => {
  try {
    const user = await User.findByPk(req.user.id, {
      attributes: { exclude: ["password"] },
    });
    res.json(user);
  } catch (error) {
    res.status(500).json({ message: "Erreur lors de la récupération" });
  }
});

module.exports = router;
