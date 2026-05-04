const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/database");

const Company = sequelize.define(
  "Company",
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    legalName: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    tradeName: {
      type: DataTypes.STRING,
    },
    businessNumber: {
      type: DataTypes.STRING,
      unique: true,
      comment: "NEQ ou BN (Canada)",
    },
    legalStatus: {
      type: DataTypes.STRING,
      comment: "Corporation, Société, etc.",
    },
    incorporationDate: {
      type: DataTypes.DATE,
    },
    address: {
      type: DataTypes.TEXT,
    },
    city: {
      type: DataTypes.STRING,
    },
    province: {
      type: DataTypes.STRING,
      comment: "QC, ON, BC, etc.",
    },
    postalCode: {
      type: DataTypes.STRING,
    },
    industryCode: {
      type: DataTypes.STRING,
      comment: "Code NAICS",
    },
    industryName: {
      type: DataTypes.STRING,
    },
    employeeCount: {
      type: DataTypes.INTEGER,
    },
    employeeRange: {
      type: DataTypes.STRING,
      comment: "1-10, 11-50, 51-200, 201-500, 500+",
    },
    revenue: {
      type: DataTypes.DECIMAL(15, 2),
      comment: "Chiffre d'affaires estimé",
    },
    revenueRange: {
      type: DataTypes.STRING,
      comment: "<1M, 1-5M, 5-20M, 20-100M, 100M+",
    },
    capital: {
      type: DataTypes.DECIMAL(15, 2),
    },
    website: {
      type: DataTypes.STRING,
    },
    socialMedia: {
      type: DataTypes.JSONB,
      defaultValue: {
        linkedin: null,
        twitter: null,
        facebook: null,
      },
    },
    dataCompletenessScore: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      comment: "Score sur 100",
    },
    lastUpdated: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    timestamps: true,
  },
);

// Méthode pour calculer le score de complétude
Company.prototype.calculateCompletenessScore = function () {
  let score = 0;
  if (this.legalName) score += 10;
  if (this.businessNumber) score += 15;
  if (this.address) score += 10;
  if (this.industryCode) score += 10;
  if (this.employeeCount) score += 10;
  if (this.revenue) score += 15;
  if (this.website) score += 10;
  if (this.socialMedia?.linkedin) score += 10;
  if (this.incorporationDate) score += 5;
  if (this.capital) score += 5;
  return score;
};

module.exports = Company;
