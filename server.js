const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const morgan = require("morgan");
const dotenv = require("dotenv");
const rateLimit = require("express-rate-limit");

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware de sécurité (sans body parsing pour l'instant)
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
  }),
);
app.use(
  cors({
    origin: ["http://localhost:3000", "http://192.168.1.195:3000"],
    credentials: true,
  }),
);

// ⚠️ IMPORTANT : Le webhook DOIT être AVANT express.json()
app.post(
  "/api/payment/webhook",
  express.raw({ type: "application/json" }),
  (req, res) => {
    // Délégation à la route payment
    require("./src/routes/payment.routes")(req, res);
  },
);

// Middleware normal
app.use(express.json());
app.use(morgan("dev"));

// Rate limiting - Augmente la limite pour le développement
const limiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 500, // 500 requêtes par minute (au lieu de 100)
  message: "Trop de requêtes, veuillez réessayer plus tard",
  skip: (req) => req.path === "/api/health", // Ignore les health checks
});
app.use("/api/", limiter);

// Route de test (DOIT être AVANT les autres routes)
app.get("/api/health", (req, res) => {
  res.json({
    status: "OK",
    timestamp: new Date(),
    uptime: process.uptime(),
    message: "API Daminodata opérationnelle",
  });
});

// ROUTES API
app.use("/api/auth", require("./src/routes/auth.routes"));
app.use("/api/companies", require("./src/routes/companies.routes"));
app.use("/api/contacts", require("./src/routes/contacts.routes"));
app.use("/api/subscription", require("./src/routes/subscription.routes"));
app.use("/api/admin", require("./src/routes/admin.routes"));
app.use("/api/dashboard", require("./src/routes/dashboard.routes"));
app.use("/api/payment", require("./src/routes/payment.routes"));

// Route 404 pour les routes non trouvées
app.use((req, res) => {
  res.status(404).json({
    message: `Route ${req.method} ${req.originalUrl} non trouvée`,
    availableRoutes: [
      "GET /api/health",
      "POST /api/auth/register",
      "POST /api/auth/login",
      "GET /api/auth/verify",
      "GET /api/companies/search",
      "GET /api/contacts/search",
      "POST /api/payment/create-checkout-session",
      "POST /api/payment/webhook",
    ],
  });
});

// Middleware d'erreur global
app.use((err, req, res, next) => {
  console.error("❌ Erreur serveur:", err.stack);
  res.status(500).json({
    message: "Erreur interne du serveur",
    error:
      process.env.NODE_ENV === "development"
        ? err.message
        : "Une erreur est survenue",
  });
});

// Initialisation de la base de données
const { sequelize, testConnection } = require("./src/config/database");
const User = require("./src/models/User");
const Company = require("./src/models/Company");
const Contact = require("./src/models/Contact");
const UserActivity = require("./src/models/UserActivity");
const Subscription = require("./src/models/Subscription"); // ⬅️ AJOUTER CETTE LIGNE

testConnection();
sequelize
  .sync({ alter: true })
  .then(() => console.log("✅ Modèles synchronisés avec PostgreSQL"))
  .catch((err) => console.error("❌ Erreur synchronisation:", err.message));

app.listen(PORT, () => {
  console.log(`🚀 Serveur démarré sur http://localhost:${PORT}`);
  console.log(`📡 Route de test: http://localhost:${PORT}/api/health`);
});
