const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/database");

const Contact = sequelize.define(
  "Contact",
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    firstName: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    lastName: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    jobTitle: {
      type: DataTypes.STRING,
    },
    department: {
      type: DataTypes.STRING,
    },
    email: {
      type: DataTypes.STRING,
      validate: {
        isEmail: true,
      },
    },
    phone: {
      type: DataTypes.STRING,
    },
    linkedIn: {
      type: DataTypes.STRING,
    },
    location: {
      type: DataTypes.STRING,
    },
    decisionLevel: {
      type: DataTypes.ENUM(
        "C-Level",
        "Director",
        "Manager",
        "Influencer",
        "Other",
      ),
      defaultValue: "Other",
    },
    consentGiven: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      comment: "Consentement pour prospection",
    },
    consentDate: {
      type: DataTypes.DATE,
    },
    consentSource: {
      type: DataTypes.STRING,
      comment: "LinkedIn, Website, Email, etc.",
    },
    companyId: {
      type: DataTypes.UUID,
      references: {
        model: "Companies",
        key: "id",
      },
    },
    lastVerified: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    timestamps: true,
  },
);

module.exports = Contact;
