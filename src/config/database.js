const { Sequelize } = require("sequelize");
const dotenv = require("dotenv");

dotenv.config();

const sequelize = new Sequelize(
  process.env.DB_NAME,
  process.env.DB_USER,
  process.env.DB_PASSWORD,
  {
    host: process.env.DB_HOST,
    port: process.env.DB_PORT,
    dialect: "postgres",
    logging: false, // Désactiver les logs SQL
    pool: {
      max: 10,
      min: 0,
      acquire: 30000,
      idle: 10000,
    },
  },
);

const testConnection = async () => {
  try {
    await sequelize.authenticate();
    console.log("✅ Base de données connectée");
  } catch (error) {
    console.error("❌ Erreur de connexion:", error);
  }
};

module.exports = { sequelize, testConnection };
